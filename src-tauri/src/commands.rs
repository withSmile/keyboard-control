use crate::auto_start;
use crate::config::{self, BlockedCombo, OverlayAppearance, UserPreset};
use crate::keyboard_hook;
use crate::overlay;
use crate::presets;
use crate::process_detector;
use crate::state::AppState;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::sync::atomic::Ordering;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PresetPayload {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
    pub process_names: Option<Value>,
    #[serde(default)]
    pub use_current_rules: bool,
}

fn parse_process_names_value(val: Option<&Value>) -> Vec<String> {
    match val {
        Some(Value::Array(arr)) => {
            let items: Vec<String> = arr
                .iter()
                .filter_map(|v| v.as_str().map(|s| s.to_string()))
                .collect();
            config::clean_process_names(&items)
        }
        Some(Value::String(s)) => config::clean_process_names(&[s.clone()]),
        _ => Vec::new(),
    }
}

#[tauri::command]
pub fn get_app_info(app: AppHandle) -> Value {
    json!({
        "name": "键控",
        "version": app.package_info().version.to_string(),
        "platform": "win32"
    })
}

#[tauri::command]
pub fn get_config(app: AppHandle, state: State<'_, AppState>) -> Value {
    let registered_auto_start = auto_start::is_auto_start_enabled();
    let cfg = {
        let mut guard = state.config.lock().unwrap();
        if guard.auto_start != registered_auto_start {
            guard.auto_start = registered_auto_start;
            config::save_config(&guard);
        }
        guard.clone()
    };
    let overlay_ctx = state.overlay_context(&cfg);
    json!({
        "appVersion": app.package_info().version.to_string(),
        "blockedKeys": cfg.blocked_keys,
        "blockedCombos": cfg.blocked_combos,
        "autoMode": cfg.auto_mode,
        "autoStart": registered_auto_start,
        "globalMode": cfg.global_mode,
        "currentPreset": cfg.current_preset,
        "draftSourcePreset": cfg.draft_source_preset,
        "minimizeToTray": cfg.minimize_to_tray,
        "closeToTray": cfg.close_to_tray,
        "deltaToolsEnabled": cfg.delta_tools_enabled,
        "overlayEnabled": cfg.overlay_enabled,
        "overlayAlwaysOnTop": cfg.overlay_always_on_top,
        "overlayShowStatus": cfg.overlay_show_status,
        "overlayAppearance": cfg.overlay_appearance,
        "overlayContentMode": cfg.overlay_content_mode,
        "overlayContext": overlay_ctx,
        "favoriteGunCodes": cfg.favorite_gun_codes,
        "hookActive": keyboard_hook::is_hook_active(),
        "detectorStatus": state.detector.status()
    })
}

#[tauri::command]
pub fn get_hook_status() -> Value {
    serde_json::to_value(keyboard_hook::get_hook_status()).unwrap_or(json!({ "active": false }))
}

#[tauri::command]
pub fn get_detector_status(state: State<'_, AppState>) -> Value {
    serde_json::to_value(state.detector.status()).unwrap_or(json!({}))
}

#[tauri::command]
pub async fn get_running_processes() -> Value {
    match process_detector::get_all_running_processes() {
        Ok(processes) => {
            let filtered = process_detector::filter_selectable_processes(&processes);
            json!({
                "success": true,
                "processes": processes,
                "filteredProcesses": filtered
            })
        }
        Err(err) => json!({
            "success": false,
            "error": err,
            "processes": [],
            "filteredProcesses": []
        }),
    }
}

#[tauri::command]
pub fn get_all_presets(state: State<'_, AppState>) -> Value {
    let cfg = state.snapshot_config();
    serde_json::to_value(presets::get_all_presets(&cfg)).unwrap_or(json!([]))
}

#[tauri::command]
pub fn apply_preset(app: AppHandle, state: State<'_, AppState>, preset_id: String) -> Value {
    let cfg_snapshot = state.snapshot_config();
    let Some(preset) = presets::get_preset_by_id(Some(&preset_id), &cfg_snapshot) else {
        return json!({ "success": false, "error": "预设不存在" });
    };
    {
        let mut guard = state.config.lock().unwrap();
        guard.current_preset = Some(preset.id.clone());
        guard.draft_source_preset = None;
        guard.blocked_keys = preset.blocked_keys.clone();
        guard.blocked_combos = preset.blocked_combos.clone();
        config::save_config(&guard);
    }
    keyboard_hook::set_blocked_keys(&preset.blocked_keys);
    keyboard_hook::set_blocked_combos(&preset.blocked_combos);
    state.refresh_auto_mode_state(&app);
    crate::tray::rebuild_tray_menu(&app);

    json!({
        "success": true,
        "keys": preset.blocked_keys,
        "combos": preset.blocked_combos,
        "hookActive": keyboard_hook::is_hook_active(),
        "detectorStatus": state.detector.status(),
        "preset": preset
    })
}

#[tauri::command]
pub fn create_user_preset(
    app: AppHandle,
    state: State<'_, AppState>,
    payload: PresetPayload,
) -> Value {
    let name = config::clean_preset_text(&payload.name, 40);
    if name.is_empty() {
        return json!({ "success": false, "error": "请输入预设名称" });
    }
    let description = config::clean_preset_text(&payload.description, 120);
    let process_names = parse_process_names_value(payload.process_names.as_ref());

    let (preset, keys, combos, all_presets) = {
        let mut guard = state.config.lock().unwrap();
        let keys = if payload.use_current_rules {
            guard.blocked_keys.clone()
        } else {
            Vec::new()
        };
        let combos = if payload.use_current_rules {
            guard.blocked_combos.clone()
        } else {
            Vec::new()
        };
        let preset = UserPreset {
            id: format!("user_{}", uuid::Uuid::new_v4()),
            name,
            icon: "◆".to_string(),
            description: if description.is_empty() {
                "用户自定义按键屏蔽配置".to_string()
            } else {
                description
            },
            process_names,
            blocked_keys: keys.clone(),
            blocked_combos: combos.clone(),
            recommended: false,
            is_user: true,
        };
        guard.user_presets.push(preset.clone());
        guard.current_preset = Some(preset.id.clone());
        guard.draft_source_preset = None;
        guard.blocked_keys = keys.clone();
        guard.blocked_combos = combos.clone();
        config::save_config(&guard);
        (preset, keys, combos, presets::get_all_presets(&guard))
    };

    keyboard_hook::set_blocked_keys(&keys);
    keyboard_hook::set_blocked_combos(&combos);
    state.refresh_auto_mode_state(&app);
    crate::tray::rebuild_tray_menu(&app);

    json!({
        "success": true,
        "preset": preset,
        "keys": keys,
        "combos": combos,
        "presets": all_presets,
        "detectorStatus": state.detector.status(),
        "hookActive": keyboard_hook::is_hook_active()
    })
}

#[tauri::command]
pub fn update_user_preset(
    app: AppHandle,
    state: State<'_, AppState>,
    preset_id: String,
    payload: PresetPayload,
) -> Value {
    let name = config::clean_preset_text(&payload.name, 40);
    if name.is_empty() {
        return json!({ "success": false, "error": "请输入预设名称" });
    }
    let description = config::clean_preset_text(&payload.description, 120);

    let result = {
        let mut guard = state.config.lock().unwrap();
        let current_keys = guard.blocked_keys.clone();
        let current_combos = guard.blocked_combos.clone();
        let Some(idx) = guard.user_presets.iter().position(|p| p.id == preset_id) else {
            return json!({ "success": false, "error": "用户预设不存在" });
        };
        let proc_names = if payload.process_names.is_some() {
            parse_process_names_value(payload.process_names.as_ref())
        } else {
            config::clean_process_names(&guard.user_presets[idx].process_names)
        };
        let updated = &mut guard.user_presets[idx];
        updated.name = name;
        updated.description = if description.is_empty() {
            "用户自定义按键屏蔽配置".to_string()
        } else {
            description
        };
        updated.process_names = proc_names;
        if payload.use_current_rules {
            updated.blocked_keys = current_keys;
            updated.blocked_combos = current_combos;
        }
        updated.is_user = true;
        let updated_clone = updated.clone();
        if payload.use_current_rules {
            guard.current_preset = Some(preset_id.clone());
            guard.draft_source_preset = None;
        }
        config::save_config(&guard);
        (updated_clone, presets::get_all_presets(&guard))
    };

    state.refresh_auto_mode_state(&app);
    crate::tray::rebuild_tray_menu(&app);

    json!({
        "success": true,
        "preset": result.0,
        "presets": result.1,
        "detectorStatus": state.detector.status(),
        "hookActive": keyboard_hook::is_hook_active()
    })
}

#[tauri::command]
pub fn delete_user_preset(
    app: AppHandle,
    state: State<'_, AppState>,
    preset_id: String,
) -> Value {
    let snapshot = {
        let mut guard = state.config.lock().unwrap();
        let Some(idx) = guard.user_presets.iter().position(|p| p.id == preset_id) else {
            return json!({ "success": false, "error": "用户预设不存在" });
        };
        guard.user_presets.remove(idx);
        let deleted_active = guard.current_preset.as_deref() == Some(&preset_id)
            || guard.draft_source_preset.as_deref() == Some(&preset_id);
        if deleted_active {
            if let Some(fallback) = presets::get_preset_by_id(Some("win_only"), &guard) {
                guard.current_preset = Some(fallback.id);
                guard.draft_source_preset = None;
                guard.blocked_keys = fallback.blocked_keys;
                guard.blocked_combos = fallback.blocked_combos;
            }
        }
        config::save_config(&guard);
        guard.clone()
    };

    keyboard_hook::set_blocked_keys(&snapshot.blocked_keys);
    keyboard_hook::set_blocked_combos(&snapshot.blocked_combos);
    state.refresh_auto_mode_state(&app);
    crate::tray::rebuild_tray_menu(&app);

    json!({
        "success": true,
        "presets": presets::get_all_presets(&snapshot),
        "currentPreset": snapshot.current_preset,
        "draftSourcePreset": snapshot.draft_source_preset,
        "keys": snapshot.blocked_keys,
        "combos": snapshot.blocked_combos,
        "detectorStatus": state.detector.status(),
        "hookActive": keyboard_hook::is_hook_active()
    })
}

#[tauri::command]
pub fn set_blocked_keys(
    app: AppHandle,
    state: State<'_, AppState>,
    keys: Vec<u32>,
    draft_source_preset: Option<String>,
) -> Value {
    {
        let mut guard = state.config.lock().unwrap();
        let valid_draft = draft_source_preset
            .as_deref()
            .filter(|id| presets::get_preset_by_id(Some(id), &guard).is_some())
            .map(|s| s.to_string());
        guard.blocked_keys = keys.clone();
        guard.current_preset = None;
        guard.draft_source_preset = valid_draft;
        config::save_config(&guard);
    }
    keyboard_hook::set_blocked_keys(&keys);
    state.refresh_auto_mode_state(&app);
    json!({ "success": true, "hookActive": keyboard_hook::is_hook_active() })
}

#[tauri::command]
pub fn set_blocked_combos(
    app: AppHandle,
    state: State<'_, AppState>,
    combos: Vec<BlockedCombo>,
    draft_source_preset: Option<String>,
) -> Value {
    let normalized = presets::normalize_blocked_combos(&combos);
    {
        let mut guard = state.config.lock().unwrap();
        let valid_draft = draft_source_preset
            .as_deref()
            .filter(|id| presets::get_preset_by_id(Some(id), &guard).is_some())
            .map(|s| s.to_string());
        guard.blocked_combos = normalized.clone();
        guard.current_preset = None;
        guard.draft_source_preset = valid_draft;
        config::save_config(&guard);
    }
    keyboard_hook::set_blocked_combos(&normalized);
    state.refresh_auto_mode_state(&app);
    json!({
        "success": true,
        "combos": normalized,
        "hookActive": keyboard_hook::is_hook_active()
    })
}

#[tauri::command]
pub async fn capture_key_input(kind: String) -> Value {
    tauri::async_runtime::spawn_blocking(move || keyboard_hook::capture_key_input(&kind))
        .await
        .unwrap_or_else(|e| json!({ "success": false, "error": e.to_string() }))
}

#[tauri::command]
pub fn cancel_key_capture() -> bool {
    keyboard_hook::cancel_key_capture();
    true
}

#[tauri::command]
pub fn set_input_dialog_active(app: AppHandle, state: State<'_, AppState>, active: bool) -> Value {
    state.input_dialog_active.store(active, Ordering::SeqCst);
    if active {
        keyboard_hook::cancel_key_capture();
    }
    state.update_hook_state(&app);
    json!({ "success": true, "hookActive": keyboard_hook::is_hook_active() })
}

#[tauri::command]
pub fn toggle_auto_mode(app: AppHandle, state: State<'_, AppState>, enabled: bool) -> Value {
    state.apply_interception_mode(&app, if enabled { "auto" } else { "off" })
}

#[tauri::command]
pub fn toggle_global_mode(app: AppHandle, state: State<'_, AppState>, enabled: bool) -> Value {
    state.apply_interception_mode(&app, if enabled { "on" } else { "off" })
}

#[tauri::command]
pub fn toggle_auto_start(state: State<'_, AppState>, enabled: bool) -> Value {
    let result = if enabled {
        auto_start::enable_auto_start()
    } else {
        auto_start::disable_auto_start()
    };
    match result {
        Ok(actual) => {
            let mut guard = state.config.lock().unwrap();
            guard.auto_start = actual;
            config::save_config(&guard);
            json!({ "success": true, "autoStart": actual })
        }
        Err(err) => {
            let actual = auto_start::is_auto_start_enabled();
            let mut guard = state.config.lock().unwrap();
            guard.auto_start = actual;
            config::save_config(&guard);
            json!({ "success": false, "autoStart": actual, "error": err })
        }
    }
}

#[tauri::command]
pub fn set_close_to_tray(state: State<'_, AppState>, enabled: bool) -> Value {
    let mut guard = state.config.lock().unwrap();
    guard.close_to_tray = enabled;
    config::save_config(&guard);
    json!({ "closeToTray": enabled })
}

#[tauri::command]
pub fn set_delta_tools_enabled(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> Value {
    let cfg = {
        let mut guard = state.config.lock().unwrap();
        guard.delta_tools_enabled = enabled;
        config::save_config(&guard);
        guard.clone()
    };
    state.push_overlay_context(&app);
    crate::tray::rebuild_tray_menu(&app);
    json!({
        "deltaToolsEnabled": enabled,
        "overlayContext": state.overlay_context(&cfg)
    })
}

#[tauri::command]
pub fn set_favorite_gun_codes(state: State<'_, AppState>, ids: Vec<String>) -> Value {
    let mut seen = HashSet::new();
    let cleaned: Vec<String> = ids
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty() && seen.insert(s.clone()))
        .collect();
    let mut guard = state.config.lock().unwrap();
    guard.favorite_gun_codes = cleaned.clone();
    config::save_config(&guard);
    json!({ "favoriteGunCodes": cleaned })
}

#[tauri::command]
pub fn set_overlay_enabled(app: AppHandle, state: State<'_, AppState>, enabled: bool) -> Value {
    let cfg = {
        let mut guard = state.config.lock().unwrap();
        guard.overlay_enabled = enabled;
        config::save_config(&guard);
        guard.clone()
    };
    overlay::apply_overlay_enabled(&app, &state, &cfg);
    crate::tray::rebuild_tray_menu(&app);
    json!({ "enabled": enabled })
}

#[tauri::command]
pub fn set_overlay_always_on_top(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> Value {
    {
        let mut guard = state.config.lock().unwrap();
        guard.overlay_always_on_top = enabled;
        config::save_config(&guard);
    }
    overlay::set_overlay_topmost(&app, enabled);
    json!({ "alwaysOnTop": enabled })
}

#[tauri::command]
pub fn set_overlay_show_status(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> Value {
    let cfg = {
        let mut guard = state.config.lock().unwrap();
        guard.overlay_show_status = enabled;
        config::save_config(&guard);
        guard.clone()
    };
    state.push_overlay_context(&app);
    json!({
        "overlayShowStatus": enabled,
        "overlayContext": state.overlay_context(&cfg)
    })
}

#[tauri::command]
pub fn set_overlay_position(app: AppHandle, position: String) -> Value {
    let allowed = [
        "top-left",
        "top-center",
        "top-right",
        "bottom-left",
        "bottom-center",
        "bottom-right",
    ];
    if !allowed.contains(&position.as_str()) {
        return json!({ "success": false });
    }
    json!({ "success": overlay::position_overlay_preset(&app, &position) })
}

#[tauri::command]
pub fn set_overlay_appearance(
    app: AppHandle,
    state: State<'_, AppState>,
    appearance: OverlayAppearance,
) -> Value {
    let normalized = config::normalize_overlay_appearance(&appearance);
    let cfg = {
        let mut guard = state.config.lock().unwrap();
        guard.overlay_appearance = normalized.clone();
        config::save_config(&guard);
        guard.clone()
    };
    state.push_overlay_appearance(&app, &normalized);
    let _ = crate::passwords::write_gamebar_widget_state(&cfg, &state.overlay_context(&cfg));
    serde_json::to_value(normalized).unwrap_or(json!({}))
}

#[tauri::command]
pub fn set_overlay_content_mode(app: AppHandle, state: State<'_, AppState>, mode: String) -> Value {
    let normalized = config::normalize_overlay_content_mode(&mode).to_string();
    let cfg = {
        let mut guard = state.config.lock().unwrap();
        guard.overlay_content_mode = normalized;
        config::save_config(&guard);
        guard.clone()
    };
    state.push_overlay_context(&app);
    serde_json::to_value(state.overlay_context(&cfg)).unwrap_or(json!({}))
}

#[tauri::command]
pub fn start_overlay_positioning(app: AppHandle, state: State<'_, AppState>) -> Value {
    json!({ "success": overlay::set_overlay_edit_mode(&app, &state, true) })
}

#[tauri::command]
pub fn finish_overlay_positioning(app: AppHandle, state: State<'_, AppState>) -> Value {
    json!({ "success": overlay::set_overlay_edit_mode(&app, &state, false) })
}

#[tauri::command]
pub fn overlay_ready(app: AppHandle, state: State<'_, AppState>) -> bool {
    overlay::push_initial_overlay_state(&app, &state);
    true
}

#[tauri::command]
pub async fn export_config(app: AppHandle) -> Result<Value, String> {
    let result = tauri::async_runtime::spawn_blocking(move || {
        use tauri::Manager;
        let state = app.state::<AppState>();
        let default_name = format!("键控配置_{}.json", crate::passwords::local_date_key());
        let file_path = app
            .dialog()
            .file()
            .set_title("导出配置")
            .set_file_name(&default_name)
            .add_filter("JSON 配置文件", &["json"])
            .blocking_save_file();

        let Some(file_path) = file_path else {
            return json!({ "success": false, "canceled": true });
        };
        let Some(path) = file_path.into_path().ok() else {
            return json!({ "success": false, "error": "无法解析保存路径" });
        };

        let cfg = state.snapshot_config();
        let export_data = json!({
            "version": 1,
            "exportedAt": chrono::Utc::now().to_rfc3339(),
            "blockedKeys": cfg.blocked_keys,
            "blockedCombos": cfg.blocked_combos,
            "userPresets": cfg.user_presets,
            "settings": {
                "autoStart": cfg.auto_start,
                "minimizeToTray": cfg.minimize_to_tray,
                "closeToTray": cfg.close_to_tray,
                "deltaToolsEnabled": cfg.delta_tools_enabled,
                "overlayShowStatus": cfg.overlay_show_status
            },
            "favoriteGunCodes": cfg.favorite_gun_codes
        });

        match serde_json::to_string_pretty(&export_data)
            .map_err(|e| e.to_string())
            .and_then(|s| fs::write(&path, s).map_err(|e| e.to_string()))
        {
            Ok(()) => json!({ "success": true, "filePath": path.to_string_lossy() }),
            Err(err) => json!({ "success": false, "error": err }),
        }
    })
    .await
    .map_err(|e| e.to_string())?;
    Ok(result)
}

#[tauri::command]
pub async fn import_config(app: AppHandle) -> Result<Value, String> {
    let result = tauri::async_runtime::spawn_blocking(move || {
        use tauri::Manager;
        let state = app.state::<AppState>();
        let file_path = app
            .dialog()
            .file()
            .set_title("导入配置")
            .add_filter("JSON 配置文件", &["json"])
            .blocking_pick_file();

        let Some(file_path) = file_path else {
            return json!({ "success": false, "canceled": true });
        };
        let Some(path) = file_path.into_path().ok() else {
            return json!({ "success": false, "error": "无法解析文件路径" });
        };
        let Ok(raw) = fs::read_to_string(&path) else {
            return json!({ "success": false, "error": "读取配置文件失败" });
        };
        let Ok(data) = serde_json::from_str::<Value>(&raw) else {
            return json!({ "success": false, "error": "配置文件格式无效" });
        };

        let mut imported = 0usize;
        let cfg = {
            let mut guard = state.config.lock().unwrap();
            if let Some(arr) = data.get("blockedKeys").and_then(|v| v.as_array()) {
                guard.blocked_keys = arr
                    .iter()
                    .filter_map(|v| v.as_u64().map(|n| n as u32))
                    .collect();
                imported += 1;
            }
            if let Some(val) = data.get("blockedCombos") {
                if let Ok(combos) = serde_json::from_value::<Vec<BlockedCombo>>(val.clone()) {
                    guard.blocked_combos = presets::normalize_blocked_combos(&combos);
                    imported += 1;
                }
            }
            if let Some(val) = data.get("userPresets") {
                if let Ok(mut list) = serde_json::from_value::<Vec<UserPreset>>(val.clone()) {
                    for p in &mut list {
                        if p.id.is_empty() {
                            p.id = format!("user_{}", uuid::Uuid::new_v4());
                        }
                        p.is_user = true;
                    }
                    guard.user_presets = list;
                    imported += 1;
                }
            }
            if let Some(settings) = data.get("settings").and_then(|v| v.as_object()) {
                if let Some(v) = settings.get("minimizeToTray").and_then(|v| v.as_bool()) {
                    guard.minimize_to_tray = v;
                }
                if let Some(v) = settings.get("closeToTray").and_then(|v| v.as_bool()) {
                    guard.close_to_tray = v;
                }
                if let Some(v) = settings.get("deltaToolsEnabled").and_then(|v| v.as_bool()) {
                    guard.delta_tools_enabled = v;
                }
                if let Some(v) = settings.get("overlayShowStatus").and_then(|v| v.as_bool()) {
                    guard.overlay_show_status = v;
                }
                imported += 1;
            }
            if let Some(arr) = data.get("favoriteGunCodes").and_then(|v| v.as_array()) {
                let mut seen = HashSet::new();
                guard.favorite_gun_codes = arr
                    .iter()
                    .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
                    .filter(|s| !s.is_empty() && seen.insert(s.clone()))
                    .collect();
                imported += 1;
            }
            config::save_config(&guard);
            guard.clone()
        };

        keyboard_hook::set_blocked_keys(&cfg.blocked_keys);
        keyboard_hook::set_blocked_combos(&cfg.blocked_combos);
        state.refresh_auto_mode_state(&app);
        crate::tray::rebuild_tray_menu(&app);

        json!({
            "success": true,
            "imported": imported,
            "config": cfg
        })
    })
    .await
    .map_err(|e| e.to_string())?;
    Ok(result)
}

/// 仅允许 http/https 协议，通过系统默认浏览器安全打开外链
#[tauri::command]
pub fn open_external_link(url: String) -> Value {
    let raw = url.trim();
    if !(raw.starts_with("https://") || raw.starts_with("http://")) {
        return json!({ "success": false, "error": "仅支持 http(s) 协议的外链" });
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Shell::ShellExecuteW;
        use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let op: Vec<u16> = "open\0".encode_utf16().collect();
        let target: Vec<u16> = raw.encode_utf16().chain(std::iter::once(0)).collect();
        let res = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                op.as_ptr(),
                target.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        };
        json!({ "success": (res as isize) > 32, "url": raw })
    }
    #[cfg(not(windows))]
    {
        json!({ "success": false, "error": "当前平台不支持" })
    }
}
