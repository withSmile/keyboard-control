use crate::config::{
    self, AppConfig, OverlayAppearance, OverlayContext, OverlayPosition,
};
use crate::keyboard_hook;
use crate::passwords;
use crate::presets;
use crate::process_detector::ProcessDetector;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone)]
pub struct AppState {
    pub config: Arc<Mutex<AppConfig>>,
    pub detector: ProcessDetector,
    pub input_dialog_active: Arc<AtomicBool>,
    pub overlay_edit_mode: Arc<AtomicBool>,
    pub is_quitting: Arc<AtomicBool>,
}

impl AppState {
    pub fn new(mut cfg: AppConfig) -> Self {
        // 启动时校验当前预设是否有效，无效则回退到默认内置预设
        let selected_ok = presets::get_preset_by_id(cfg.current_preset.as_deref(), &cfg).is_some();
        let draft_ok =
            presets::get_preset_by_id(cfg.draft_source_preset.as_deref(), &cfg).is_some();
        let mut migrated = false;
        if !selected_ok && !draft_ok {
            if let Some(default_preset) = presets::get_system_presets().into_iter().next() {
                cfg.current_preset = Some(default_preset.id);
                cfg.draft_source_preset = None;
                cfg.blocked_keys = default_preset.blocked_keys;
                cfg.blocked_combos = default_preset.blocked_combos;
                migrated = true;
            }
        } else {
            if !selected_ok && cfg.current_preset.is_some() {
                cfg.current_preset = None;
                migrated = true;
            }
            if !draft_ok && cfg.draft_source_preset.is_some() {
                cfg.draft_source_preset = None;
                migrated = true;
            }
        }
        if migrated {
            config::save_config(&cfg);
        }

        keyboard_hook::set_blocked_keys(&cfg.blocked_keys);
        keyboard_hook::set_blocked_combos(&cfg.blocked_combos);

        let detector = ProcessDetector::default();
        let target_preset_id = cfg
            .current_preset
            .as_deref()
            .or(cfg.draft_source_preset.as_deref());
        let targets = presets::get_preset_by_id(target_preset_id, &cfg)
            .map(|p| p.process_names)
            .unwrap_or_default();
        let _ = detector.set_targets(&targets);

        Self {
            config: Arc::new(Mutex::new(cfg)),
            detector,
            input_dialog_active: Arc::new(AtomicBool::new(false)),
            overlay_edit_mode: Arc::new(AtomicBool::new(false)),
            is_quitting: Arc::new(AtomicBool::new(false)),
        }
    }

    pub fn snapshot_config(&self) -> AppConfig {
        self.config.lock().unwrap().clone()
    }

    #[allow(dead_code)]
    pub fn save_current_config(&self, cfg: &AppConfig) {
        config::save_config(cfg);
        let ctx = self.overlay_context(cfg);
        let _ = passwords::write_gamebar_widget_state(cfg, &ctx);
    }

    pub fn overlay_context(&self, cfg: &AppConfig) -> OverlayContext {
        let delta_tools_enabled = cfg.delta_tools_enabled;
        let show_status = cfg.overlay_show_status;
        let mode = config::normalize_overlay_content_mode(&cfg.overlay_content_mode).to_string();
        let detected_process = self.detector.status().current_process.unwrap_or_default();
        let delta_detected = detected_process == "deltaforceclient-win64-shipping.exe";
        let delta_selected = presets::is_delta_preset(cfg);
        let show_passwords = delta_tools_enabled
            && (mode == "delta" || (mode == "auto" && (delta_detected || delta_selected)));
        let reason = if !delta_tools_enabled {
            "extension-disabled"
        } else if mode == "delta" {
            "manual"
        } else if mode == "clock" {
            "clock-only"
        } else if delta_detected {
            "game-detected"
        } else if delta_selected {
            "delta-preset"
        } else {
            "other-preset"
        }
        .to_string();
        let interception_mode = if cfg.global_mode {
            "on"
        } else if cfg.auto_mode {
            "auto"
        } else {
            "off"
        }
        .to_string();
        let preset_name = presets::get_preset_by_id(
            cfg.current_preset
                .as_deref()
                .or(cfg.draft_source_preset.as_deref()),
            cfg,
        )
        .map(|p| p.name)
        .unwrap_or_else(|| "自定义规则".to_string());

        OverlayContext {
            mode,
            show_passwords,
            reason,
            detected_process,
            delta_tools_enabled,
            show_status,
            interception_mode,
            hook_active: keyboard_hook::is_hook_active(),
            preset_name,
        }
    }

    pub fn update_auto_mode_targets(&self) -> Vec<String> {
        let cfg = self.snapshot_config();
        let preset_id = cfg
            .current_preset
            .as_deref()
            .or(cfg.draft_source_preset.as_deref());
        let targets = presets::get_preset_by_id(preset_id, &cfg)
            .map(|p| config::clean_process_names(&p.process_names))
            .unwrap_or_default();
        let _ = self.detector.set_targets(&targets);
        targets
    }

    pub fn update_hook_state(&self, app: &AppHandle) {
        self.update_hook_state_with_reinstall(app, false);
    }

    pub fn update_hook_state_with_reinstall(&self, app: &AppHandle, force_reinstall: bool) {
        let cfg = self.snapshot_config();
        let has_blocking = !cfg.blocked_keys.is_empty() || !cfg.blocked_combos.is_empty();
        let mode = if cfg.global_mode {
            "on"
        } else if cfg.auto_mode {
            "auto"
        } else {
            "off"
        };
        let should_active = config::should_activate_hook(
            mode,
            self.input_dialog_active.load(Ordering::SeqCst),
            self.detector.is_game_running(),
            has_blocking,
        );

        keyboard_hook::set_blocked_keys(&cfg.blocked_keys);
        keyboard_hook::set_blocked_combos(&cfg.blocked_combos);

        if should_active && (force_reinstall || !keyboard_hook::is_hook_active()) {
            let _ = keyboard_hook::reinstall_hook();
        } else if !should_active && keyboard_hook::is_hook_active() {
            keyboard_hook::uninstall_hook();
        }

        let _ = app.emit("hook-status-changed", keyboard_hook::get_hook_status());
        self.push_overlay_context(app);
        crate::tray::rebuild_tray_menu(app);
    }

    pub fn refresh_auto_mode_state(&self, app: &AppHandle) {
        self.update_auto_mode_targets();
        let is_auto = self.snapshot_config().auto_mode;
        if is_auto {
            self.detector.set_detecting(true);
            let (exited, detected) = self.detector.check_once();
            if exited.is_some() {
                let _ = app.emit("game-exited", exited.unwrap_or_default());
            }
            if let Some(proc_name) = detected {
                let _ = app.emit("game-detected", proc_name);
            }
        }
        self.update_hook_state(app);
    }

    pub fn apply_interception_mode(&self, app: &AppHandle, mode: &str) -> serde_json::Value {
        let normalized = match mode {
            "on" | "auto" | "off" => mode,
            _ => "off",
        };
        {
            let mut cfg = self.config.lock().unwrap();
            cfg.interception_mode = normalized.to_string();
            cfg.auto_mode = normalized == "auto";
            cfg.global_mode = normalized == "on";
            config::save_config(&cfg);
        }

        let mut force_reinstall = normalized == "on";
        if normalized == "auto" {
            self.update_auto_mode_targets();
            self.detector.set_detecting(true);
            let (_exited, detected) = self.detector.check_once();
            if detected.is_some() {
                force_reinstall = true;
            }
        } else {
            self.detector.set_detecting(false);
        }

        self.update_hook_state_with_reinstall(app, force_reinstall);
        let cfg = self.snapshot_config();
        let _ = passwords::write_gamebar_widget_state(&cfg, &self.overlay_context(&cfg));

        serde_json::json!({
            "success": true,
            "mode": normalized,
            "autoMode": cfg.auto_mode,
            "globalMode": cfg.global_mode,
            "hookActive": keyboard_hook::is_hook_active(),
            "detectorStatus": self.detector.status()
        })
    }

    pub fn build_renderer_snapshot(&self) -> serde_json::Value {
        let cfg = self.snapshot_config();
        let overlay_ctx = self.overlay_context(&cfg);
        serde_json::json!({
            "blockedKeys": cfg.blocked_keys,
            "blockedCombos": cfg.blocked_combos,
            "autoMode": cfg.auto_mode,
            "globalMode": cfg.global_mode,
            "currentPreset": cfg.current_preset,
            "draftSourcePreset": cfg.draft_source_preset,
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
            "detectorStatus": self.detector.status(),
            "presets": presets::get_all_presets(&cfg)
        })
    }

    pub fn notify_renderer_state_synced(&self, app: &AppHandle) {
        let snapshot = self.build_renderer_snapshot();
        if let Some(main_win) = app.get_webview_window("main") {
            let _ = main_win.emit("state-synced", snapshot);
        }
    }

    pub fn push_overlay_context(&self, app: &AppHandle) {
        let cfg = self.snapshot_config();
        let ctx = self.overlay_context(&cfg);
        let _ = passwords::write_gamebar_widget_state(&cfg, &ctx);
        let _ = app.emit("overlay-context", &ctx);
        crate::overlay::resize_for_context(
            app,
            ctx.show_passwords,
            self.overlay_edit_mode.load(Ordering::SeqCst),
        );
    }

    pub fn push_overlay_appearance(&self, app: &AppHandle, appearance: &OverlayAppearance) {
        let _ = app.emit("overlay-appearance", appearance);
    }

    pub fn update_overlay_position(&self, pos: OverlayPosition) {
        let mut cfg = self.config.lock().unwrap();
        cfg.overlay_position = Some(pos);
        config::save_config(&cfg);
    }

    pub fn tray_status_summary(&self) -> (String, String) {
        let cfg = self.snapshot_config();
        let preset_name = presets::get_preset_by_id(
            cfg.current_preset
                .as_deref()
                .or(cfg.draft_source_preset.as_deref()),
            &cfg,
        )
        .map(|p| p.name)
        .unwrap_or_else(|| "自定义规则".to_string());
        let hook_active = keyboard_hook::is_hook_active();
        let detector = self.detector.status();
        let has_blocking = !cfg.blocked_keys.is_empty() || !cfg.blocked_combos.is_empty();

        let status = if cfg.global_mode && hook_active && has_blocking {
            "拦截已开启"
        } else if cfg.auto_mode && hook_active && has_blocking {
            "游戏中拦截"
        } else if cfg.auto_mode && detector.current_process.is_some() {
            "钩子未启动"
        } else if cfg.auto_mode && detector.last_error.is_some() {
            "检测失败"
        } else if cfg.auto_mode {
            "等待游戏运行"
        } else if cfg.global_mode && !hook_active {
            "钩子未启动"
        } else if cfg.global_mode {
            "未配置按键"
        } else {
            "拦截已关闭"
        };
        (status.to_string(), preset_name)
    }
}
