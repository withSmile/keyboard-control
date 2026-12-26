use crate::config;
use crate::keyboard_hook;
use crate::overlay;
use crate::presets;
use crate::state::AppState;
use std::sync::atomic::Ordering;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

pub const TRAY_ID: &str = "keycontrol-tray";

pub fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

pub fn build_tray_menu(app: &AppHandle, state: &AppState) -> tauri::Result<Menu<tauri::Wry>> {
    let cfg = state.snapshot_config();
    let (status_label, preset_name) = state.tray_status_summary();
    let current_mode = if cfg.global_mode {
        "on"
    } else if cfg.auto_mode {
        "auto"
    } else {
        "off"
    };

    let status_item = MenuItem::with_id(
        app,
        "status",
        format!("状态：{} · {}", status_label, preset_name),
        false,
        None::<&str>,
    )?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let mode_on = CheckMenuItem::with_id(
        app,
        "mode:on",
        "开启拦截",
        true,
        current_mode == "on",
        None::<&str>,
    )?;
    let mode_auto = CheckMenuItem::with_id(
        app,
        "mode:auto",
        "游戏运行时",
        true,
        current_mode == "auto",
        None::<&str>,
    )?;
    let mode_off = CheckMenuItem::with_id(
        app,
        "mode:off",
        "关闭拦截",
        true,
        current_mode == "off",
        None::<&str>,
    )?;
    let sep2 = PredefinedMenuItem::separator(app)?;

    // 预设子菜单
    let preset_menu = Submenu::new(app, "快速切换预设", true)?;
    let user_presets = presets::get_user_presets(&cfg);
    if !user_presets.is_empty() {
        for p in &user_presets {
            let item = CheckMenuItem::with_id(
                app,
                format!("preset:{}", p.id),
                &p.name,
                true,
                cfg.current_preset.as_deref() == Some(&p.id),
                None::<&str>,
            )?;
            preset_menu.append(&item)?;
        }
        preset_menu.append(&PredefinedMenuItem::separator(app)?)?;
    }
    for p in presets::get_system_presets() {
        let item = CheckMenuItem::with_id(
            app,
            format!("preset:{}", p.id),
            &p.name,
            true,
            cfg.current_preset.as_deref() == Some(&p.id),
            None::<&str>,
        )?;
        preset_menu.append(&item)?;
    }

    let overlay_toggle = CheckMenuItem::with_id(
        app,
        "toggle:overlay",
        "桌面悬浮窗",
        true,
        cfg.overlay_enabled,
        None::<&str>,
    )?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let show_item = MenuItem::with_id(app, "action:show", "显示主窗口", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "action:quit", "退出键控", true, None::<&str>)?;

    Menu::with_items(
        app,
        &[
            &status_item,
            &sep1,
            &mode_on,
            &mode_auto,
            &mode_off,
            &sep2,
            &preset_menu,
            &overlay_toggle,
            &sep3,
            &show_item,
            &quit_item,
        ],
    )
}

pub fn rebuild_tray_menu(app: &AppHandle) {
    let Some(state) = app.try_state::<AppState>() else {
        return;
    };
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };
    if let Ok(menu) = build_tray_menu(app, &state) {
        let _ = tray.set_menu(Some(menu));
    }
    let (status_label, preset_name) = state.tray_status_summary();
    let _ = tray.set_tooltip(Some(format!(
        "键控 · {}（{}）｜右键可切换模式或彻底退出",
        status_label, preset_name
    )));
}

pub fn setup_tray(app: &AppHandle, state: &AppState) -> tauri::Result<()> {
    let menu = build_tray_menu(app, state)?;
    let (status_label, preset_name) = state.tray_status_summary();

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .tooltip(format!(
            "键控 · {}（{}）｜右键可切换模式或彻底退出",
            status_label, preset_name
        ))
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            let Some(state) = app.try_state::<AppState>() else {
                return;
            };
            if let Some(mode) = id.strip_prefix("mode:") {
                state.apply_interception_mode(app, mode);
                state.notify_renderer_state_synced(app);
            } else if let Some(preset_id) = id.strip_prefix("preset:") {
                let mut cfg = state.snapshot_config();
                if let Some(preset) = presets::get_preset_by_id(Some(preset_id), &cfg) {
                    cfg.current_preset = Some(preset.id.clone());
                    cfg.draft_source_preset = None;
                    cfg.blocked_keys = preset.blocked_keys.clone();
                    cfg.blocked_combos = preset.blocked_combos.clone();
                    {
                        let mut guard = state.config.lock().unwrap();
                        *guard = cfg.clone();
                        config::save_config(&guard);
                    }
                    keyboard_hook::set_blocked_keys(&cfg.blocked_keys);
                    keyboard_hook::set_blocked_combos(&cfg.blocked_combos);
                    state.refresh_auto_mode_state(app);
                    rebuild_tray_menu(app);
                    state.notify_renderer_state_synced(app);
                }
            } else if id == "toggle:overlay" {
                let cfg = {
                    let mut guard = state.config.lock().unwrap();
                    guard.overlay_enabled = !guard.overlay_enabled;
                    config::save_config(&guard);
                    guard.clone()
                };
                overlay::apply_overlay_enabled(app, &state, &cfg);
                rebuild_tray_menu(app);
                state.notify_renderer_state_synced(app);
            } else if id == "action:show" {
                show_main_window(app);
            } else if id == "action:quit" {
                state.is_quitting.store(true, Ordering::SeqCst);
                keyboard_hook::uninstall_hook();
                keyboard_hook::shutdown_hook_thread();
                app.exit(0);
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("main") {
                    if win.is_visible().unwrap_or(false) {
                        let _ = win.hide();
                    } else {
                        show_main_window(app);
                    }
                }
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let _ = builder.build(app)?;
    Ok(())
}
