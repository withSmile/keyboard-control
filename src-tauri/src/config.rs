use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;

pub const PASSWORD_MAPS: &[&str] = &[
    "零号大坝",
    "长弓溪谷",
    "巴克什",
    "航天基地",
    "潮汐监狱",
    "AZ3",
];

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ComboModifiers {
    #[serde(default)]
    pub ctrl: bool,
    #[serde(default)]
    pub alt: bool,
    #[serde(default)]
    pub shift: bool,
    #[serde(default)]
    pub win: bool,
}

impl ComboModifiers {
    pub fn any(&self) -> bool {
        self.ctrl || self.alt || self.shift || self.win
    }

    pub fn to_mask(&self) -> u8 {
        let mut mask = 0u8;
        if self.ctrl {
            mask |= 1;
        }
        if self.alt {
            mask |= 2;
        }
        if self.shift {
            mask |= 4;
        }
        if self.win {
            mask |= 8;
        }
        mask
    }

    #[allow(dead_code)]
    pub fn from_mask(mask: u8) -> Self {
        Self {
            ctrl: (mask & 1) != 0,
            alt: (mask & 2) != 0,
            shift: (mask & 4) != 0,
            win: (mask & 8) != 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BlockedCombo {
    #[serde(default)]
    pub modifiers: ComboModifiers,
    pub key: u32,
    #[serde(default)]
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayAppearance {
    #[serde(default = "default_lightness")]
    pub lightness: u8,
    #[serde(default = "default_opacity")]
    pub opacity: u8,
}

fn default_lightness() -> u8 {
    27
}
fn default_opacity() -> u8 {
    78
}
fn default_true() -> bool {
    true
}
fn default_mode() -> String {
    "off".to_string()
}
fn default_overlay_content_mode() -> String {
    "auto".to_string()
}
fn default_preset_icon() -> String {
    "◆".to_string()
}

impl Default for OverlayAppearance {
    fn default() -> Self {
        Self {
            lightness: default_lightness(),
            opacity: default_opacity(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayPosition {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PasswordEntry {
    pub map_name: String,
    pub secret: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyPasswordsData {
    pub date: String,
    #[serde(default)]
    pub entries: Vec<PasswordEntry>,
    pub updated_at: Option<i64>,
    #[serde(default)]
    pub stale: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PresetDto {
    pub id: String,
    pub name: String,
    #[serde(default = "default_preset_icon")]
    pub icon: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub process_names: Vec<String>,
    #[serde(default)]
    pub blocked_keys: Vec<u32>,
    #[serde(default)]
    pub blocked_combos: Vec<BlockedCombo>,
    #[serde(default)]
    pub recommended: bool,
    #[serde(default)]
    pub is_user: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserPreset {
    pub id: String,
    pub name: String,
    #[serde(default = "default_preset_icon")]
    pub icon: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub process_names: Vec<String>,
    #[serde(default)]
    pub blocked_keys: Vec<u32>,
    #[serde(default)]
    pub blocked_combos: Vec<BlockedCombo>,
    #[serde(default)]
    pub recommended: bool,
    #[serde(default = "default_true")]
    pub is_user: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    #[serde(default = "default_blocked_keys")]
    pub blocked_keys: Vec<u32>,
    #[serde(default)]
    pub blocked_combos: Vec<BlockedCombo>,
    #[serde(default = "default_mode")]
    pub interception_mode: String,
    #[serde(default)]
    pub auto_mode: bool,
    #[serde(default)]
    pub auto_start: bool,
    #[serde(default)]
    pub global_mode: bool,
    #[serde(default)]
    pub current_preset: Option<String>,
    #[serde(default)]
    pub draft_source_preset: Option<String>,
    #[serde(default)]
    pub user_presets: Vec<UserPreset>,
    #[serde(default = "default_true")]
    pub minimize_to_tray: bool,
    #[serde(default = "default_true")]
    pub close_to_tray: bool,
    #[serde(default = "default_true")]
    pub delta_tools_enabled: bool,
    #[serde(default = "default_true")]
    pub overlay_enabled: bool,
    #[serde(default = "default_true")]
    pub overlay_always_on_top: bool,
    #[serde(default = "default_true")]
    pub overlay_show_status: bool,
    #[serde(default)]
    pub overlay_position: Option<OverlayPosition>,
    #[serde(default)]
    pub overlay_appearance: OverlayAppearance,
    #[serde(default = "default_overlay_content_mode")]
    pub overlay_content_mode: String,
    #[serde(default)]
    pub favorite_gun_codes: Vec<String>,
    #[serde(default)]
    pub daily_passwords: Option<DailyPasswordsData>,
}

fn default_blocked_keys() -> Vec<u32> {
    vec![0x5B, 0x5C]
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            blocked_keys: default_blocked_keys(),
            blocked_combos: Vec::new(),
            interception_mode: "off".to_string(),
            auto_mode: false,
            auto_start: false,
            global_mode: false,
            current_preset: Some("win_only".to_string()),
            draft_source_preset: None,
            user_presets: Vec::new(),
            minimize_to_tray: true,
            close_to_tray: true,
            delta_tools_enabled: true,
            overlay_enabled: true,
            overlay_always_on_top: true,
            overlay_show_status: true,
            overlay_position: None,
            overlay_appearance: OverlayAppearance::default(),
            overlay_content_mode: "auto".to_string(),
            favorite_gun_codes: Vec::new(),
            daily_passwords: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectorStatus {
    pub detecting: bool,
    pub current_process: Option<String>,
    pub target_processes: Vec<String>,
    pub last_error: Option<String>,
}

impl Default for DetectorStatus {
    fn default() -> Self {
        Self {
            detecting: false,
            current_process: None,
            target_processes: Vec::new(),
            last_error: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayContext {
    pub mode: String,
    pub show_passwords: bool,
    pub reason: String,
    pub detected_process: String,
    pub delta_tools_enabled: bool,
    pub show_status: bool,
    pub interception_mode: String,
    pub hook_active: bool,
    pub preset_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HookStatus {
    pub active: bool,
    pub blocked_keys: Vec<u32>,
    pub blocked_combos: Vec<BlockedCombo>,
    pub last_hook_error: Option<String>,
    pub helper_pid: Option<u32>,
    pub needs_restart: bool,
}

/// 获取与 Electron 版完全兼容的配置文件路径：%APPDATA%\keyboard-control\config.json
pub fn get_config_path() -> PathBuf {
    let appdata = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    appdata.join("keyboard-control").join("config.json")
}

pub fn load_config() -> AppConfig {
    let path = get_config_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(mut value) = serde_json::from_str::<serde_json::Value>(&raw) {
            // 兼容旧版配置中的 enabled 字段
            let legacy_enabled = value
                .get("enabled")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            if let Some(obj) = value.as_object_mut() {
                obj.remove("enabled");
            }
            if let Ok(mut cfg) = serde_json::from_value::<AppConfig>(value) {
                if legacy_enabled && !cfg.global_mode {
                    cfg.interception_mode = "on".to_string();
                    cfg.auto_mode = false;
                    cfg.global_mode = true;
                }
                let _ = normalize_interception_mode(&mut cfg);
                cfg.overlay_appearance = normalize_overlay_appearance(&cfg.overlay_appearance);
                cfg.overlay_content_mode =
                    normalize_overlay_content_mode(&cfg.overlay_content_mode).to_string();
                return cfg;
            }
        }
    }
    AppConfig::default()
}

pub fn save_config(config: &AppConfig) {
    let path = get_config_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(config) {
        let _ = fs::write(&path, json);
    }
}

/// 规范化拦截模式，确保 `interception_mode`、`auto_mode`、`global_mode` 三者严格一致
pub fn normalize_interception_mode(config: &mut AppConfig) -> bool {
    let mode = match config.interception_mode.as_str() {
        "off" | "on" | "auto" => config.interception_mode.clone(),
        _ if config.global_mode => "on".to_string(),
        _ => "off".to_string(),
    };
    let auto_mode = mode == "auto";
    let global_mode = mode == "on";
    let changed = config.interception_mode != mode
        || config.auto_mode != auto_mode
        || config.global_mode != global_mode;
    config.interception_mode = mode;
    config.auto_mode = auto_mode;
    config.global_mode = global_mode;
    changed
}

/// 判断当前是否应该激活底层键盘钩子
pub fn should_activate_hook(
    mode: &str,
    input_dialog_active: bool,
    game_running: bool,
    has_blocking: bool,
) -> bool {
    if input_dialog_active || !has_blocking {
        return false;
    }
    match mode {
        "on" => true,
        "auto" => game_running,
        _ => false,
    }
}

pub fn clean_preset_text(value: &str, max_chars: usize) -> String {
    value.trim().chars().take(max_chars).collect()
}

pub fn clean_process_names(raw_items: &[String]) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for raw in raw_items {
        for part in raw.split(|c| matches!(c, ',' | '，' | ';' | '；' | '\n' | '\r')) {
            let trimmed = part.trim();
            if trimmed.is_empty() {
                continue;
            }
            // 取文件名部分，兼容传入完整路径
            let base = trimmed
                .rsplit(['\\', '/'])
                .next()
                .unwrap_or(trimmed)
                .chars()
                .take(80)
                .collect::<String>();
            if base.is_empty() {
                continue;
            }
            let lower = base.to_lowercase();
            if seen.insert(lower) {
                out.push(base);
                if out.len() >= 10 {
                    return out;
                }
            }
        }
    }
    out
}

pub fn normalize_overlay_appearance(value: &OverlayAppearance) -> OverlayAppearance {
    OverlayAppearance {
        lightness: value.lightness.clamp(8, 52),
        opacity: value.opacity.clamp(35, 95),
    }
}

pub fn normalize_overlay_content_mode(value: &str) -> &'static str {
    match value {
        "clock" => "clock",
        "delta" => "delta",
        _ => "auto",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_interception_mode() {
        let mut cfg = AppConfig {
            interception_mode: "invalid".to_string(),
            auto_mode: true,
            global_mode: false,
            ..Default::default()
        };
        assert!(normalize_interception_mode(&mut cfg));
        assert_eq!(cfg.interception_mode, "off");
        assert!(!cfg.auto_mode);
        assert!(!cfg.global_mode);

        let mut cfg2 = AppConfig {
            interception_mode: "auto".to_string(),
            auto_mode: true,
            global_mode: false,
            ..Default::default()
        };
        assert!(!normalize_interception_mode(&mut cfg2));
    }

    #[test]
    fn test_should_activate_hook() {
        assert!(!should_activate_hook("auto", false, false, true));
        assert!(should_activate_hook("auto", false, true, true));
        assert!(!should_activate_hook("off", false, true, true));
        assert!(should_activate_hook("on", false, false, true));
        assert!(!should_activate_hook("on", true, false, true));
        assert!(!should_activate_hook("on", false, false, false));
    }

    #[test]
    fn test_clean_process_names() {
        let raw = vec!["C:\\Games\\cs2.exe, CS2.exe；r5apex.exe".to_string()];
        assert_eq!(clean_process_names(&raw), vec!["cs2.exe", "r5apex.exe"]);
    }
}
