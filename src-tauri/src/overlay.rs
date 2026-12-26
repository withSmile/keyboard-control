use crate::config::{AppConfig, OverlayPosition};
use crate::state::AppState;
use std::sync::atomic::Ordering;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};

const OVERLAY_WIDTH: f64 = 410.0;
const OVERLAY_HEIGHT_CLOCK: f64 = 72.0;
const OVERLAY_HEIGHT_PASSWORDS: f64 = 170.0;
const OVERLAY_EDIT_EXTRA: f64 = 32.0;

pub fn create_overlay_window(app: &AppHandle, state: &AppState) {
    let cfg = state.snapshot_config();
    if !cfg.overlay_enabled {
        return;
    }
    if app.get_webview_window("overlay").is_some() {
        return;
    }

    let ctx = state.overlay_context(&cfg);
    let height = if ctx.show_passwords {
        OVERLAY_HEIGHT_PASSWORDS
    } else {
        OVERLAY_HEIGHT_CLOCK
    };

    let builder = WebviewWindowBuilder::new(
        app,
        "overlay",
        WebviewUrl::App("overlay.html".into()),
    )
    .title("悬浮时钟")
    .inner_size(OVERLAY_WIDTH, height)
    .decorations(false)
    .transparent(true)
    .resizable(false)
    .skip_taskbar(true)
    .always_on_top(cfg.overlay_always_on_top)
    .shadow(false)
    .focused(false)
    .visible(true);

    if let Ok(win) = builder.build() {
        // 统一按物理像素恢复位置并做显示器边界限位，避免高分屏 DPI 偏移
        if let Some(pos) = &cfg.overlay_position {
            apply_clamped_physical_position(app, &win, pos.x, pos.y);
        } else {
            position_overlay_preset(app, "top-right");
        }
        let _ = win.set_ignore_cursor_events(true);

        let state_clone = state.clone();
        win.on_window_event(move |event| {
            if let WindowEvent::Moved(PhysicalPosition { x, y }) = event {
                // 过滤 Windows 最小化/离屏瞬态异常负坐标
                if *x > -10000 && *y > -10000 {
                    state_clone.update_overlay_position(OverlayPosition { x: *x, y: *y });
                }
            }
        });

        // 兜底推送一次（主路径已由 overlay_ready 主动拉取，避免冷启动漏状态）
        let app_clone = app.clone();
        let state_for_push = state.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(600));
            push_initial_overlay_state(&app_clone, &state_for_push);
        });
    }
}

/// 向悬浮窗推送当前外观、上下文、编辑态及缓存密码
pub fn push_initial_overlay_state(app: &AppHandle, state: &AppState) {
    let latest = state.snapshot_config();
    state.push_overlay_appearance(app, &latest.overlay_appearance);
    state.push_overlay_context(app);
    let _ = app.emit("overlay-edit-mode", state.overlay_edit_mode.load(Ordering::SeqCst));
    if let Some(data) = &latest.daily_passwords {
        let _ = app.emit("daily-passwords", data);
    }
}

fn apply_clamped_physical_position(
    app: &AppHandle,
    win: &tauri::WebviewWindow,
    saved_x: i32,
    saved_y: i32,
) {
    let win_size = win
        .outer_size()
        .map(|s| (s.width as i32, s.height as i32))
        .unwrap_or((OVERLAY_WIDTH as i32, OVERLAY_HEIGHT_CLOCK as i32));

    let monitors = app.available_monitors().unwrap_or_default();
    let matched = monitors.into_iter().find(|m| {
        let p = m.position();
        let s = m.size();
        saved_x < p.x + s.width as i32
            && saved_x + win_size.0 > p.x
            && saved_y < p.y + s.height as i32
            && saved_y + win_size.1 > p.y
    });

    let target = matched.or_else(|| app.primary_monitor().ok().flatten());
    if let Some(mon) = target {
        let p = mon.position();
        let s = mon.size();
        let max_x = (p.x + s.width as i32 - win_size.0).max(p.x);
        let max_y = (p.y + s.height as i32 - win_size.1).max(p.y);
        let clamped_x = saved_x.clamp(p.x, max_x);
        let clamped_y = saved_y.clamp(p.y, max_y);
        let _ = win.set_position(PhysicalPosition::new(clamped_x, clamped_y));
    } else {
        position_overlay_preset(app, "top-right");
    }
}

pub fn destroy_overlay_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.close();
    }
}

pub fn set_overlay_topmost(app: &AppHandle, enabled: bool) {
    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.set_always_on_top(enabled);
    }
}

pub fn resize_for_context(app: &AppHandle, show_passwords: bool, edit_mode: bool) {
    let Some(win) = app.get_webview_window("overlay") else {
        return;
    };
    let target_h = (if show_passwords {
        OVERLAY_HEIGHT_PASSWORDS
    } else {
        OVERLAY_HEIGHT_CLOCK
    }) + if edit_mode { OVERLAY_EDIT_EXTRA } else { 0.0 };
    let _ = win.set_size(LogicalSize::new(OVERLAY_WIDTH, target_h));
}

pub fn set_overlay_edit_mode(app: &AppHandle, state: &AppState, enabled: bool) -> bool {
    if enabled && app.get_webview_window("overlay").is_none() {
        create_overlay_window(app, state);
    }
    let Some(win) = app.get_webview_window("overlay") else {
        return false;
    };
    state.overlay_edit_mode.store(enabled, Ordering::SeqCst);
    let _ = win.set_ignore_cursor_events(!enabled);
    let cfg = state.snapshot_config();
    let ctx = state.overlay_context(&cfg);
    resize_for_context(app, ctx.show_passwords, enabled);
    if enabled {
        let _ = win.set_always_on_top(true);
    } else {
        let _ = win.set_always_on_top(cfg.overlay_always_on_top);
    }
    let _ = app.emit("overlay-edit-mode", enabled);
    true
}

pub fn position_overlay_preset(app: &AppHandle, position: &str) -> bool {
    let Some(win) = app.get_webview_window("overlay") else {
        return false;
    };
    let monitor = win
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return false;
    };
    let scale = monitor.scale_factor();
    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let area_x = mon_pos.x as f64 / scale;
    let area_y = mon_pos.y as f64 / scale;
    let area_w = mon_size.width as f64 / scale;
    let area_h = mon_size.height as f64 / scale;

    let win_size = win
        .outer_size()
        .map(|s| (s.width as f64 / scale, s.height as f64 / scale))
        .unwrap_or((OVERLAY_WIDTH, OVERLAY_HEIGHT_CLOCK));
    let margin = 24.0;
    let taskbar_pad = 48.0;

    let x = if position.ends_with("left") {
        area_x + margin
    } else if position.ends_with("right") {
        area_x + area_w - win_size.0 - margin
    } else {
        area_x + (area_w - win_size.0) / 2.0
    };
    let y = if position.starts_with("top") {
        area_y + margin
    } else {
        area_y + area_h - win_size.1 - margin - taskbar_pad
    };

    let _ = win.set_position(LogicalPosition::new(x, y));
    true
}

pub fn apply_overlay_enabled(app: &AppHandle, state: &AppState, cfg: &AppConfig) {
    if cfg.overlay_enabled {
        create_overlay_window(app, state);
    } else {
        // 仅销毁桌面悬浮窗，绝不中断后台每日密码轮询（供 Xbox Game Bar 小组件持续同步）
        destroy_overlay_window(app);
    }
}
