use crate::config::{BlockedCombo, HookStatus};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, AtomicUsize, Ordering};
use std::sync::{mpsc, Mutex, OnceLock};
use std::thread;
use std::time::Duration;

#[cfg(windows)]
use std::cell::RefCell;
#[cfg(windows)]
use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
#[cfg(windows)]
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
#[cfg(windows)]
use windows_sys::Win32::System::Threading::GetCurrentThreadId;
#[cfg(windows)]
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, keybd_event, KEYEVENTF_KEYUP, VK_CONTROL, VK_F23, VK_F24, VK_LCONTROL,
    VK_LMENU, VK_LSHIFT, VK_LWIN, VK_MENU, VK_RCONTROL, VK_RMENU, VK_RSHIFT, VK_RWIN, VK_SHIFT,
};
#[cfg(windows)]
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetMessageW, PeekMessageW, PostThreadMessageW,
    SetWindowsHookExW, TranslateMessage, UnhookWindowsHookEx, HC_ACTION, HHOOK, KBDLLHOOKSTRUCT,
    LLKHF_ALTDOWN, MSG, PM_NOREMOVE, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN,
    WM_SYSKEYUP, WM_USER,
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
#[cfg(windows)]
const WM_APP_SYNC_RULES: u32 = WM_USER + 104;

#[derive(Default)]
struct HookSharedData {
    blocked_keys: HashSet<u32>,
    blocked_combos: Vec<(u8, u32)>,
    raw_combos: Vec<BlockedCombo>,
    capture_mode: Option<String>, // "single" | "combo"
    capture_tx: Option<mpsc::Sender<(u8, u32)>>,
    last_error: Option<String>,
}

/// 钩子线程独占状态：热路径完全无需跨线程 Mutex，避免触发 Windows LowLevelHooksTimeout 静默摘钩
#[cfg(windows)]
#[derive(Default)]
struct LocalHookState {
    synced_version: u64,
    blocked_keys: HashSet<u32>,
    blocked_combos: Vec<(u8, u32)>,
    pressed_modifiers: HashSet<u32>,
    suppressed_until_up: HashSet<u32>,
}

#[cfg(windows)]
impl LocalHookState {
    fn sync_from_shared(&mut self) {
        let ver = RULES_VERSION.load(Ordering::Acquire);
        if ver == self.synced_version {
            return;
        }
        if let Ok(data) = shared().try_lock() {
            self.blocked_keys = data.blocked_keys.clone();
            self.blocked_combos = data.blocked_combos.clone();
            self.synced_version = ver;
        }
    }

    fn force_sync_from_shared(&mut self) {
        let ver = RULES_VERSION.load(Ordering::Acquire);
        if let Ok(data) = shared().lock() {
            self.blocked_keys = data.blocked_keys.clone();
            self.blocked_combos = data.blocked_combos.clone();
            self.synced_version = ver;
        }
    }

    fn reset_transient(&mut self) {
        self.pressed_modifiers.clear();
        self.suppressed_until_up.clear();
    }
}

#[cfg(windows)]
thread_local! {
    static LOCAL_STATE: RefCell<LocalHookState> = RefCell::new(LocalHookState::default());
}

static SHARED: OnceLock<Mutex<HookSharedData>> = OnceLock::new();
static HOOK_OP_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static HOOK_ACTIVE: AtomicBool = AtomicBool::new(false);
static CAPTURE_ACTIVE: AtomicBool = AtomicBool::new(false);
static THREAD_ID: AtomicU32 = AtomicU32::new(0);
static THREAD_STARTED: AtomicBool = AtomicBool::new(false);
static HOOK_HANDLE: AtomicUsize = AtomicUsize::new(0);
static RULES_VERSION: AtomicU64 = AtomicU64::new(1);
static BLOCKED_EVENT_COUNT: AtomicU64 = AtomicU64::new(0);
static READY_TX: OnceLock<Mutex<Option<mpsc::Sender<bool>>>> = OnceLock::new();

fn shared() -> &'static Mutex<HookSharedData> {
    SHARED.get_or_init(|| Mutex::new(HookSharedData::default()))
}

fn op_lock() -> &'static Mutex<()> {
    HOOK_OP_LOCK.get_or_init(|| Mutex::new(()))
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
                | VK_SHIFT
                | VK_LCONTROL
                | VK_RCONTROL
                | VK_CONTROL
                | VK_LMENU
                | VK_RMENU
                | VK_MENU
                | VK_LWIN
                | VK_RWIN
        )
    }
    #[cfg(not(windows))]
    {
        matches!(vk, 0xA0..=0xA5 | 0x5B | 0x5C | 0x10..=0x12)
    }
}

fn tracked_modifier_mask(pressed: &HashSet<u32>) -> u8 {
    let mut mask = 0u8;
    if pressed.contains(&0x11) || pressed.contains(&0xA2) || pressed.contains(&0xA3) {
        mask |= MOD_CTRL;
    }
    if pressed.contains(&0x12) || pressed.contains(&0xA4) || pressed.contains(&0xA5) {
        mask |= MOD_ALT;
    }
    if pressed.contains(&0x10) || pressed.contains(&0xA0) || pressed.contains(&0xA1) {
        mask |= MOD_SHIFT;
    }
    if pressed.contains(&0x5B) || pressed.contains(&0x5C) {
        mask |= MOD_WIN;
    }
    mask
}

/// 综合线程内修饰键记录、GetAsyncKeyState 与 LLKHF_ALTDOWN 计算实时修饰键掩码。
/// 若某组修饰键本身被单键拦截，则只信线程内追踪（被钩子吞掉的键不会更新异步按键状态）。
#[cfg(windows)]
unsafe fn effective_modifier_mask(
    flags: u32,
    pressed: &HashSet<u32>,
    blocked_keys: &HashSet<u32>,
) -> u8 {
    let tracked = tracked_modifier_mask(pressed);
    let mut mask = 0u8;

    let ctrl_blocked = blocked_keys.contains(&(VK_CONTROL as u32))
        || blocked_keys.contains(&(VK_LCONTROL as u32))
        || blocked_keys.contains(&(VK_RCONTROL as u32));
    if (tracked & MOD_CTRL) != 0
        || (!ctrl_blocked && GetAsyncKeyState(VK_CONTROL as i32) < 0)
    {
        mask |= MOD_CTRL;
    }

    let alt_blocked = blocked_keys.contains(&(VK_MENU as u32))
        || blocked_keys.contains(&(VK_LMENU as u32))
        || blocked_keys.contains(&(VK_RMENU as u32));
    if (tracked & MOD_ALT) != 0
        || (flags & LLKHF_ALTDOWN) != 0
        || (!alt_blocked && GetAsyncKeyState(VK_MENU as i32) < 0)
    {
        mask |= MOD_ALT;
    }

    let shift_blocked = blocked_keys.contains(&(VK_SHIFT as u32))
        || blocked_keys.contains(&(VK_LSHIFT as u32))
        || blocked_keys.contains(&(VK_RSHIFT as u32));
    if (tracked & MOD_SHIFT) != 0
        || (!shift_blocked && GetAsyncKeyState(VK_SHIFT as i32) < 0)
    {
        mask |= MOD_SHIFT;
    }

    let win_blocked = blocked_keys.contains(&(VK_LWIN as u32))
        || blocked_keys.contains(&(VK_RWIN as u32));
    if (tracked & MOD_WIN) != 0
        || (!win_blocked
            && (GetAsyncKeyState(VK_LWIN as i32) < 0 || GetAsyncKeyState(VK_RWIN as i32) < 0))
    {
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
    let hhook = HOOK_HANDLE.load(Ordering::Relaxed) as HHOOK;
    if code < HC_ACTION as i32 {
        return CallNextHookEx(hhook, code, wparam, lparam);
    }

    let msg = wparam as u32;
    let is_down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
    let is_up = msg == WM_KEYUP || msg == WM_SYSKEYUP;
    if !is_down && !is_up {
        return CallNextHookEx(hhook, code, wparam, lparam);
    }

    let kb = &*(lparam as *const KBDLLHOOKSTRUCT);
    let vk = kb.vkCode;
    let flags = kb.flags;

    let should_block = LOCAL_STATE.with(|cell| {
        let mut local = cell.borrow_mut();
        local.sync_from_shared();

        if is_modifier(vk) {
            if is_down {
                local.pressed_modifiers.insert(vk);
            } else {
                local.pressed_modifiers.remove(&vk);
            }
        }

        // 仅在主动录入按键时才尝试读取 capture_tx，常规拦截热路径零 Mutex 锁
        if CAPTURE_ACTIVE.load(Ordering::Acquire) {
            if let Ok(mut data) = shared().try_lock() {
                if let Some(kind) = data.capture_mode.clone() {
                    if is_down && (kind == "single" || !is_modifier(vk)) {
                        let mask = if kind == "combo" {
                            effective_modifier_mask(flags, &local.pressed_modifiers, &HashSet::new())
                        } else {
                            0
                        };
                        data.capture_mode = None;
                        CAPTURE_ACTIVE.store(false, Ordering::Release);
                        if let Some(tx) = data.capture_tx.take() {
                            let _ = tx.send((mask, vk));
                        }
                    }
                    return true;
                }
            }
        }

        // 常规单键拦截
        if local.blocked_keys.contains(&vk) {
            true
        } else if is_down {
            if local.blocked_combos.is_empty() {
                false
            } else {
                let mask =
                    effective_modifier_mask(flags, &local.pressed_modifiers, &local.blocked_keys);
                if local.blocked_combos.iter().any(|&(m, k)| m == mask && k == vk) {
                    local.suppressed_until_up.insert(vk);
                    true
                } else {
                    false
                }
            }
        } else {
            local.suppressed_until_up.remove(&vk)
        }
    });

    if should_block {
        BLOCKED_EVENT_COUNT.fetch_add(1, Ordering::Relaxed);
        1
    } else {
        CallNextHookEx(hhook, code, wparam, lparam)
    }
}

#[cfg(windows)]
fn notify_ready(ok: bool) {
    if let Ok(mut slot) = ready_tx_store().lock() {
        if let Some(tx) = slot.take() {
            let _ = tx.send(ok);
        }
    }
}

#[cfg(windows)]
fn uninstall_current_hook() {
    let handle = HOOK_HANDLE.swap(0, Ordering::SeqCst);
    if handle != 0 {
        unsafe {
            UnhookWindowsHookEx(handle as HHOOK);
        }
    }
    HOOK_ACTIVE.store(false, Ordering::SeqCst);
}

#[cfg(windows)]
fn ensure_hook_thread() {
    if THREAD_STARTED.load(Ordering::SeqCst) && THREAD_ID.load(Ordering::SeqCst) != 0 {
        return;
    }

    let (init_tx, init_rx) = mpsc::channel::<u32>();
    let spawned = thread::Builder::new()
        .name("keycontrol-ll-hook".to_string())
        .spawn(move || unsafe {
            let tid = GetCurrentThreadId();
            let mut msg: MSG = std::mem::zeroed();
            // 先调用 PeekMessageW 强制创建线程消息队列，再对外公布 tid，彻底消除 PostThreadMessageW 竞态
            PeekMessageW(&mut msg, std::ptr::null_mut(), WM_USER, WM_USER, PM_NOREMOVE);
            THREAD_ID.store(tid, Ordering::SeqCst);
            THREAD_STARTED.store(true, Ordering::SeqCst);
            let _ = init_tx.send(tid);

            loop {
                let ret = GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0);
                if ret <= 0 {
                    break;
                }
                match msg.message {
                    WM_APP_SYNC_RULES => {
                        LOCAL_STATE.with(|cell| cell.borrow_mut().force_sync_from_shared());
                    }
                    WM_APP_INSTALL => {
                        // 先卸旧再挂新，确保钩子始终位于 Windows 钩子链最顶端
                        uninstall_current_hook();
                        LOCAL_STATE.with(|cell| {
                            let mut local = cell.borrow_mut();
                            local.reset_transient();
                            local.force_sync_from_shared();
                        });
                        let hmod = GetModuleHandleW(std::ptr::null());
                        let handle = SetWindowsHookExW(
                            WH_KEYBOARD_LL,
                            Some(low_level_keyboard_proc),
                            hmod,
                            0,
                        );
                        if !handle.is_null() {
                            HOOK_HANDLE.store(handle as usize, Ordering::SeqCst);
                            HOOK_ACTIVE.store(true, Ordering::SeqCst);
                            if let Ok(mut data) = shared().lock() {
                                data.last_error = None;
                            }
                            notify_ready(true);
                        } else {
                            let err_code = std::io::Error::last_os_error().raw_os_error().unwrap_or(0);
                            HOOK_ACTIVE.store(false, Ordering::SeqCst);
                            if let Ok(mut data) = shared().lock() {
                                data.last_error = Some(format!(
                                    "安装低级键盘钩子失败（错误码 {}），请确认管理员权限",
                                    err_code
                                ));
                            }
                            notify_ready(false);
                        }
                    }
                    WM_APP_UNINSTALL => {
                        uninstall_current_hook();
                        LOCAL_STATE.with(|cell| cell.borrow_mut().reset_transient());
                        notify_ready(true);
                    }
                    WM_APP_QUIT => {
                        uninstall_current_hook();
                        LOCAL_STATE.with(|cell| cell.borrow_mut().reset_transient());
                        break;
                    }
                    _ => {
                        TranslateMessage(&msg);
                        DispatchMessageW(&msg);
                    }
                }
            }

            uninstall_current_hook();
            THREAD_ID.store(0, Ordering::SeqCst);
            THREAD_STARTED.store(false, Ordering::SeqCst);
        });

    if spawned.is_ok() {
        let _ = init_rx.recv_timeout(Duration::from_secs(2));
    }
}

#[cfg(windows)]
fn notify_rules_changed() {
    let tid = THREAD_ID.load(Ordering::SeqCst);
    if tid != 0 && THREAD_STARTED.load(Ordering::SeqCst) {
        unsafe {
            PostThreadMessageW(tid, WM_APP_SYNC_RULES, 0, 0);
        }
    }
}

pub fn set_blocked_keys(keys: &[u32]) {
    if let Ok(mut data) = shared().lock() {
        data.blocked_keys = keys.iter().copied().collect();
    }
    RULES_VERSION.fetch_add(1, Ordering::Release);
    #[cfg(windows)]
    notify_rules_changed();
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
    RULES_VERSION.fetch_add(1, Ordering::Release);
    #[cfg(windows)]
    notify_rules_changed();
}

pub fn is_hook_active() -> bool {
    HOOK_ACTIVE.load(Ordering::SeqCst) && HOOK_HANDLE.load(Ordering::SeqCst) != 0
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

#[cfg(windows)]
fn install_hook_inner(force_reinstall: bool) -> bool {
    let _guard = op_lock().lock().unwrap();
    ensure_hook_thread();
    if !force_reinstall && is_hook_active() {
        return true;
    }
    let tid = THREAD_ID.load(Ordering::SeqCst);
    if tid == 0 {
        return false;
    }
    let (tx, rx) = mpsc::channel();
    *ready_tx_store().lock().unwrap() = Some(tx);
    let posted = unsafe { PostThreadMessageW(tid, WM_APP_INSTALL, 0, 0) };
    if posted == 0 {
        *ready_tx_store().lock().unwrap() = None;
        return false;
    }
    rx.recv_timeout(Duration::from_secs(3)).unwrap_or(false)
}

pub fn install_hook() -> bool {
    #[cfg(windows)]
    {
        install_hook_inner(false)
    }
    #[cfg(not(windows))]
    {
        false
    }
}

/// 强制重新挂载钩子，确保其位于 Windows 钩子链最顶端
pub fn reinstall_hook() -> bool {
    #[cfg(windows)]
    {
        install_hook_inner(true)
    }
    #[cfg(not(windows))]
    {
        false
    }
}

pub fn uninstall_hook() {
    #[cfg(windows)]
    {
        let _guard = op_lock().lock().unwrap();
        if !THREAD_STARTED.load(Ordering::SeqCst) {
            return;
        }
        let tid = THREAD_ID.load(Ordering::SeqCst);
        if tid == 0 {
            return;
        }
        let (tx, rx) = mpsc::channel();
        *ready_tx_store().lock().unwrap() = Some(tx);
        let posted = unsafe { PostThreadMessageW(tid, WM_APP_UNINSTALL, 0, 0) };
        if posted == 0 {
            *ready_tx_store().lock().unwrap() = None;
            uninstall_current_hook();
            return;
        }
        let _ = rx.recv_timeout(Duration::from_secs(2));
    }
}

pub fn shutdown_hook_thread() {
    #[cfg(windows)]
    {
        let _guard = op_lock().lock().unwrap();
        let tid = THREAD_ID.load(Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                PostThreadMessageW(tid, WM_APP_QUIT, 0, 0);
            }
        }
        uninstall_current_hook();
    }
}

/// 启动临时按键捕获（支持单键与组合键），在独立线程等待最多 20 秒
pub fn capture_key_input(kind: &str) -> serde_json::Value {
    #[cfg(windows)]
    {
        if kind != "single" && kind != "combo" {
            return serde_json::json!({ "success": false, "error": "无效的按键录入类型" });
        }
        let was_active = is_hook_active();
        if !was_active && !install_hook() {
            return serde_json::json!({ "success": false, "error": "无法安装临时按键监听钩子" });
        }

        let (tx, rx) = mpsc::channel();
        if let Ok(mut data) = shared().lock() {
            data.capture_mode = Some(kind.to_string());
            data.capture_tx = Some(tx);
        }
        CAPTURE_ACTIVE.store(true, Ordering::Release);

        let outcome = rx.recv_timeout(Duration::from_secs(20));

        CAPTURE_ACTIVE.store(false, Ordering::Release);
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
    CAPTURE_ACTIVE.store(false, Ordering::Release);
    if let Ok(mut data) = shared().lock() {
        data.capture_mode = None;
        if let Some(tx) = data.capture_tx.take() {
            let _ = tx.send((0, 0));
        }
    }
}

/// 真实 Windows WH_KEYBOARD_LL 自检：使用无副作用的 VK_F24 单键与 Ctrl+VK_F23 组合键验证拦截
pub fn run_self_test() -> Result<u64, String> {
    #[cfg(windows)]
    {
        use crate::config::ComboModifiers;

        let was_active = is_hook_active();
        let (old_keys, old_combos) = if let Ok(data) = shared().lock() {
            (
                data.blocked_keys.iter().copied().collect::<Vec<u32>>(),
                data.raw_combos.clone(),
            )
        } else {
            (Vec::new(), Vec::new())
        };

        let combo = BlockedCombo {
            modifiers: ComboModifiers {
                ctrl: true,
                alt: false,
                shift: false,
                win: false,
            },
            key: VK_F23 as u32,
            name: "Ctrl + F23".to_string(),
        };

        let before = BLOCKED_EVENT_COUNT.load(Ordering::SeqCst);
        set_blocked_keys(&[VK_F24 as u32]);
        set_blocked_combos(&[combo]);

        if !reinstall_hook() {
            set_blocked_keys(&old_keys);
            set_blocked_combos(&old_combos);
            if !was_active {
                uninstall_hook();
            }
            return Err("无法安装低级键盘钩子".to_string());
        }

        unsafe {
            // 测试单键拦截：VK_F24 按下 + 抬起（预期 2 次拦截）
            keybd_event(VK_F24 as u8, 0, 0, 0);
            keybd_event(VK_F24 as u8, 0, KEYEVENTF_KEYUP, 0);
            thread::sleep(Duration::from_millis(60));

            // 测试组合键拦截：Ctrl + VK_F23 按下 + 抬起（预期 2 次拦截）
            keybd_event(VK_LCONTROL as u8, 0, 0, 0);
            thread::sleep(Duration::from_millis(20));
            keybd_event(VK_F23 as u8, 0, 0, 0);
            keybd_event(VK_F23 as u8, 0, KEYEVENTF_KEYUP, 0);
            thread::sleep(Duration::from_millis(20));
            keybd_event(VK_LCONTROL as u8, 0, KEYEVENTF_KEYUP, 0);
        }

        thread::sleep(Duration::from_millis(200));
        let blocked = BLOCKED_EVENT_COUNT.load(Ordering::SeqCst).saturating_sub(before);

        set_blocked_keys(&old_keys);
        set_blocked_combos(&old_combos);
        if was_active {
            let _ = reinstall_hook();
        } else {
            uninstall_hook();
        }

        if blocked >= 4 {
            Ok(blocked)
        } else {
            Err(format!("预期至少拦截 4 次按键事件，实际仅拦截 {} 次", blocked))
        }
    }
    #[cfg(not(windows))]
    {
        Err("仅支持 Windows".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tracked_modifier_mask() {
        let mut set = HashSet::new();
        assert_eq!(tracked_modifier_mask(&set), 0);
        set.insert(0x11); // VK_CONTROL
        assert_eq!(tracked_modifier_mask(&set), MOD_CTRL);
        set.insert(0xA4); // VK_LMENU
        set.insert(0xA1); // VK_RSHIFT
        set.insert(0x5B); // VK_LWIN
        assert_eq!(
            tracked_modifier_mask(&set),
            MOD_CTRL | MOD_ALT | MOD_SHIFT | MOD_WIN
        );
    }

    #[cfg(windows)]
    #[test]
    #[ignore = "需桌面前台为非管理员窗口（UIPI 会拦截非提权 keybd_event），可运行 cargo test -- --ignored 或 keycontrol.exe --self-test 执行"]
    fn test_live_hook_blocks_single_and_combo() {
        let blocked = run_self_test().expect("real WH_KEYBOARD_LL hook self-test should pass");
        println!("SELFTEST PASS {}", blocked);
        assert!(blocked >= 4);
    }
}
