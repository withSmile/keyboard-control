use crate::config::{BlockedCombo, HookStatus};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{mpsc, Mutex, OnceLock};
use std::thread;
use std::time::Duration;

#[cfg(windows)]
use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
#[cfg(windows)]
use windows_sys::Win32::System::Threading::GetCurrentThreadId;
#[cfg(windows)]
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    VK_LCONTROL, VK_LMENU, VK_LSHIFT, VK_LWIN, VK_RCONTROL, VK_RMENU, VK_RSHIFT, VK_RWIN,
};
#[cfg(windows)]
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetMessageW, PostThreadMessageW, SetWindowsHookExW,
    TranslateMessage, UnhookWindowsHookEx, HC_ACTION, HHOOK, KBDLLHOOKSTRUCT, MSG, WH_KEYBOARD_LL,
    WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP, WM_USER,
};

const MOD_CTRL: u8 = 1;
const MOD_ALT: u8 = 2;
const MOD_SHIFT: u8 = 4;
const MOD_WIN: u8 = 8;

#[cfg(windows)]
const WM_APP_INSTALL: u32 = WM_USER + 101;
#[cfg(windows)]
const WM_APP_UNINSTALL: u32 = WM_USER + 102;
#[cfg(windows)]
const WM_APP_QUIT: u32 = WM_USER + 103;

#[derive(Default)]
struct HookSharedData {
    blocked_keys: HashSet<u32>,
    blocked_combos: Vec<(u8, u32)>,
    raw_combos: Vec<BlockedCombo>,
    pressed_modifiers: HashSet<u32>,
    suppressed_until_up: HashSet<u32>,
    capture_mode: Option<String>, // "single" | "combo"
    capture_tx: Option<mpsc::Sender<(u8, u32)>>,
    last_error: Option<String>,
}

static SHARED: OnceLock<Mutex<HookSharedData>> = OnceLock::new();
static HOOK_ACTIVE: AtomicBool = AtomicBool::new(false);
static THREAD_ID: AtomicU32 = AtomicU32::new(0);
static THREAD_STARTED: AtomicBool = AtomicBool::new(false);
static HOOK_HANDLE: OnceLock<Mutex<usize>> = OnceLock::new();
static READY_TX: OnceLock<Mutex<Option<mpsc::Sender<bool>>>> = OnceLock::new();

fn shared() -> &'static Mutex<HookSharedData> {
    SHARED.get_or_init(|| Mutex::new(HookSharedData::default()))
}

fn hook_handle_store() -> &'static Mutex<usize> {
    HOOK_HANDLE.get_or_init(|| Mutex::new(0))
}

fn ready_tx_store() -> &'static Mutex<Option<mpsc::Sender<bool>>> {
    READY_TX.get_or_init(|| Mutex::new(None))
}

fn is_modifier(vk: u32) -> bool {
    #[cfg(windows)]
    {
        matches!(
            vk as u16,
            VK_LSHIFT
                | VK_RSHIFT
                | VK_LCONTROL
                | VK_RCONTROL
                | VK_LMENU
                | VK_RMENU
                | VK_LWIN
                | VK_RWIN
        )
    }
    #[cfg(not(windows))]
    {
        matches!(vk, 0xA0..=0xA5 | 0x5B | 0x5C | 0x10..=0x12)
    }
}

fn current_modifier_mask(pressed: &HashSet<u32>) -> u8 {
    let mut mask = 0u8;
    if pressed.contains(&0xA2) || pressed.contains(&0xA3) {
        mask |= MOD_CTRL;
    }
    if pressed.contains(&0xA4) || pressed.contains(&0xA5) {
        mask |= MOD_ALT;
    }
    if pressed.contains(&0xA0) || pressed.contains(&0xA1) {
        mask |= MOD_SHIFT;
    }
    if pressed.contains(&0x5B) || pressed.contains(&0x5C) {
        mask |= MOD_WIN;
    }
    mask
}

#[cfg(windows)]
unsafe extern "system" fn low_level_keyboard_proc(
    code: i32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if code < HC_ACTION as i32 {
        return CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam);
    }

    let msg = wparam as u32;
    let is_down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
    let is_up = msg == WM_KEYUP || msg == WM_SYSKEYUP;
    if !is_down && !is_up {
        return CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam);
    }

    let kb = &*(lparam as *const KBDLLHOOKSTRUCT);
    let vk = kb.vkCode;

    let should_block = if let Ok(mut data) = shared().lock() {
        if is_modifier(vk) {
            if is_down {
                data.pressed_modifiers.insert(vk);
            } else {
                data.pressed_modifiers.remove(&vk);
            }
        }

        // 捕获模式优先处理
        if let Some(kind) = data.capture_mode.clone() {
            if is_down && (kind == "single" || !is_modifier(vk)) {
                let mask = if kind == "combo" {
                    current_modifier_mask(&data.pressed_modifiers)
                } else {
                    0
                };
                data.capture_mode = None;
                if let Some(tx) = data.capture_tx.take() {
                    let _ = tx.send((mask, vk));
                }
            }
            return 1;
        }

        // 常规单键拦截
        if data.blocked_keys.contains(&vk) {
            true
        } else if is_down {
            let mask = current_modifier_mask(&data.pressed_modifiers);
            if data.blocked_combos.iter().any(|&(m, k)| m == mask && k == vk) {
                data.suppressed_until_up.insert(vk);
                true
            } else {
                false
            }
        } else {
            data.suppressed_until_up.remove(&vk)
        }
    } else {
        false
    };

    if should_block {
        1
    } else {
        CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
    }
}

#[cfg(windows)]
fn ensure_hook_thread() {
    if THREAD_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }

    let (init_tx, init_rx) = mpsc::channel::<u32>();
    thread::Builder::new()
        .name("keycontrol-ll-hook".to_string())
        .spawn(move || unsafe {
            let tid = GetCurrentThreadId();
            THREAD_ID.store(tid, Ordering::SeqCst);
            let mut msg: MSG = std::mem::zeroed();
            // 强制创建线程消息队列，确保后续 PostThreadMessageW 立即可达
            let _ = init_tx.send(tid);

            loop {
                let ret = GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0);
                if ret <= 0 {
                    break;
                }
                match msg.message {
                    WM_APP_INSTALL => {
                        let current = *hook_handle_store().lock().unwrap();
                        if current != 0 {
                            HOOK_ACTIVE.store(true, Ordering::SeqCst);
                            if let Some(tx) = ready_tx_store().lock().unwrap().take() {
                                let _ = tx.send(true);
                            }
                            continue;
                        }
                        if let Ok(mut data) = shared().lock() {
                            data.pressed_modifiers.clear();
                            data.suppressed_until_up.clear();
                        }
                        let handle = SetWindowsHookExW(
                            WH_KEYBOARD_LL,
                            Some(low_level_keyboard_proc),
                            std::ptr::null_mut(),
                            0,
                        );
                        if !handle.is_null() {
                            *hook_handle_store().lock().unwrap() = handle as usize;
                            HOOK_ACTIVE.store(true, Ordering::SeqCst);
                            if let Ok(mut data) = shared().lock() {
                                data.last_error = None;
                            }
                            if let Some(tx) = ready_tx_store().lock().unwrap().take() {
                                let _ = tx.send(true);
                            }
                        } else {
                            HOOK_ACTIVE.store(false, Ordering::SeqCst);
                            if let Ok(mut data) = shared().lock() {
                                data.last_error = Some("安装低级键盘钩子失败，请确认管理员权限".to_string());
                            }
                            if let Some(tx) = ready_tx_store().lock().unwrap().take() {
                                let _ = tx.send(false);
                            }
                        }
                    }
                    WM_APP_UNINSTALL => {
                        let handle = {
                            let mut slot = hook_handle_store().lock().unwrap();
                            let h = *slot;
                            *slot = 0;
                            h
                        };
                        if handle != 0 {
                            UnhookWindowsHookEx(handle as HHOOK);
                        }
                        HOOK_ACTIVE.store(false, Ordering::SeqCst);
                        if let Ok(mut data) = shared().lock() {
                            data.pressed_modifiers.clear();
                            data.suppressed_until_up.clear();
                        }
                        if let Some(tx) = ready_tx_store().lock().unwrap().take() {
                            let _ = tx.send(true);
                        }
                    }
                    WM_APP_QUIT => {
                        let handle = {
                            let mut slot = hook_handle_store().lock().unwrap();
                            let h = *slot;
                            *slot = 0;
                            h
                        };
                        if handle != 0 {
                            UnhookWindowsHookEx(handle as HHOOK);
                        }
                        HOOK_ACTIVE.store(false, Ordering::SeqCst);
                        break;
                    }
                    _ => {
                        TranslateMessage(&msg);
                        DispatchMessageW(&msg);
                    }
                }
            }
        })
        .expect("failed to spawn keyboard hook thread");

    let _ = init_rx.recv_timeout(Duration::from_secs(2));
    // 给消息队列创建留极短缓冲
    thread::sleep(Duration::from_millis(15));
}

pub fn set_blocked_keys(keys: &[u32]) {
    if let Ok(mut data) = shared().lock() {
        data.blocked_keys = keys.iter().copied().collect();
    }
}

pub fn set_blocked_combos(combos: &[BlockedCombo]) {
    if let Ok(mut data) = shared().lock() {
        data.raw_combos = combos.to_vec();
        data.blocked_combos = combos
            .iter()
            .filter(|c| c.modifiers.any() && c.key >= 1 && c.key <= 255)
            .map(|c| (c.modifiers.to_mask(), c.key))
            .collect();
    }
}

pub fn is_hook_active() -> bool {
    HOOK_ACTIVE.load(Ordering::SeqCst)
}

pub fn get_hook_status() -> HookStatus {
    let (keys, combos, last_err) = if let Ok(data) = shared().lock() {
        let mut keys: Vec<u32> = data.blocked_keys.iter().copied().collect();
        keys.sort_unstable();
        (keys, data.raw_combos.clone(), data.last_error.clone())
    } else {
        (Vec::new(), Vec::new(), None)
    };
    HookStatus {
        active: is_hook_active(),
        blocked_keys: keys,
        blocked_combos: combos,
        last_hook_error: last_err,
        helper_pid: None, // 纯 Rust 原生内建钩子，无外部子进程
        needs_restart: false,
    }
}

pub fn install_hook() -> bool {
    #[cfg(windows)]
    {
        ensure_hook_thread();
        if HOOK_ACTIVE.load(Ordering::SeqCst) {
            return true;
        }
        let tid = THREAD_ID.load(Ordering::SeqCst);
        if tid == 0 {
            return false;
        }
        let (tx, rx) = mpsc::channel();
        *ready_tx_store().lock().unwrap() = Some(tx);
        unsafe {
            PostThreadMessageW(tid, WM_APP_INSTALL, 0, 0);
        }
        rx.recv_timeout(Duration::from_secs(3)).unwrap_or(false)
    }
    #[cfg(not(windows))]
    {
        false
    }
}

pub fn uninstall_hook() {
    #[cfg(windows)]
    {
        if !THREAD_STARTED.load(Ordering::SeqCst) {
            return;
        }
        let tid = THREAD_ID.load(Ordering::SeqCst);
        if tid == 0 {
            return;
        }
        let (tx, rx) = mpsc::channel();
        *ready_tx_store().lock().unwrap() = Some(tx);
        unsafe {
            PostThreadMessageW(tid, WM_APP_UNINSTALL, 0, 0);
        }
        let _ = rx.recv_timeout(Duration::from_secs(2));
    }
}

pub fn shutdown_hook_thread() {
    #[cfg(windows)]
    {
        let tid = THREAD_ID.load(Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                PostThreadMessageW(tid, WM_APP_QUIT, 0, 0);
            }
        }
    }
}

/// 启动临时按键捕获（支持单键与组合键），在独立线程等待最多 20 秒
pub fn capture_key_input(kind: &str) -> serde_json::Value {
    #[cfg(windows)]
    {
        if kind != "single" && kind != "combo" {
            return serde_json::json!({ "success": false, "error": "无效的按键录入类型" });
        }
        ensure_hook_thread();
        let was_active = HOOK_ACTIVE.load(Ordering::SeqCst);
        if !was_active && !install_hook() {
            return serde_json::json!({ "success": false, "error": "无法安装临时按键监听钩子" });
        }

        let (tx, rx) = mpsc::channel();
        if let Ok(mut data) = shared().lock() {
            data.pressed_modifiers.clear();
            data.capture_mode = Some(kind.to_string());
            data.capture_tx = Some(tx);
        }

        let outcome = rx.recv_timeout(Duration::from_secs(20));

        if let Ok(mut data) = shared().lock() {
            data.capture_mode = None;
            data.capture_tx = None;
        }
        if !was_active {
            uninstall_hook();
        }

        match outcome {
            Ok((modifiers, key)) => {
                if key == 0 {
                    serde_json::json!({ "success": false, "cancelled": true })
                } else {
                    serde_json::json!({
                        "success": true,
                        "modifiers": modifiers,
                        "key": key
                    })
                }
            }
            Err(_) => serde_json::json!({ "success": false, "error": "按键录入超时，请重试" }),
        }
    }
    #[cfg(not(windows))]
    {
        let _ = kind;
        serde_json::json!({ "success": false, "error": "按键录入仅支持 Windows" })
    }
}

pub fn cancel_key_capture() {
    if let Ok(mut data) = shared().lock() {
        data.capture_mode = None;
        if let Some(tx) = data.capture_tx.take() {
            let _ = tx.send((0, 0));
        }
    }
}
