use crate::config::{AppConfig, BlockedCombo, ComboModifiers, PresetDto};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

const SYSTEM_PRESETS_JSON: &str = include_str!("../data/presets.json");
const KEYCODES_JSON: &str = include_str!("../data/keycodes.json");

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawKeyCode {
    vk_code: u32,
    name: String,
}

fn key_name_map() -> &'static HashMap<u32, String> {
    static MAP: OnceLock<HashMap<u32, String>> = OnceLock::new();
    MAP.get_or_init(|| {
        let items: Vec<RawKeyCode> = serde_json::from_str(KEYCODES_JSON).unwrap_or_default();
        items.into_iter().map(|k| (k.vk_code, k.name)).collect()
    })
}

pub fn get_key_name(vk_code: u32) -> String {
    key_name_map()
        .get(&vk_code)
        .cloned()
        .unwrap_or_else(|| format!("VK({})", vk_code))
}

pub fn format_combo_name(modifiers: &ComboModifiers, key: u32) -> String {
    let mut parts = Vec::new();
    if modifiers.ctrl {
        parts.push("Ctrl".to_string());
    }
    if modifiers.alt {
        parts.push("Alt".to_string());
    }
    if modifiers.shift {
        parts.push("Shift".to_string());
    }
    if modifiers.win {
        parts.push("Win".to_string());
    }
    parts.push(get_key_name(key));
    parts.join(" + ")
}

pub fn normalize_blocked_combos(combos: &[BlockedCombo]) -> Vec<BlockedCombo> {
    let mut seen = HashSet::new();
    let mut result = Vec::new();
    for item in combos {
        if item.key < 1 || item.key > 255 || !item.modifiers.any() {
            continue;
        }
        let sig = (item.modifiers.to_mask(), item.key);
        if !seen.insert(sig) {
            continue;
        }
        result.push(BlockedCombo {
            modifiers: item.modifiers.clone(),
            key: item.key,
            name: format_combo_name(&item.modifiers, item.key),
        });
    }
    result
}

pub fn get_system_presets() -> Vec<PresetDto> {
    static PRESETS: OnceLock<Vec<PresetDto>> = OnceLock::new();
    PRESETS
        .get_or_init(|| {
            let mut list: Vec<PresetDto> =
                serde_json::from_str(SYSTEM_PRESETS_JSON).unwrap_or_default();
            for p in &mut list {
                p.is_user = false;
            }
            list
        })
        .clone()
}

pub fn get_user_presets(config: &AppConfig) -> Vec<PresetDto> {
    config
        .user_presets
        .iter()
        .map(|p| PresetDto {
            id: p.id.clone(),
            name: p.name.clone(),
            icon: if p.icon.is_empty() {
                "◆".to_string()
            } else {
                p.icon.clone()
            },
            category: "user".to_string(),
            description: p.description.clone(),
            process_names: crate::config::clean_process_names(&p.process_names),
            blocked_keys: p.blocked_keys.clone(),
            blocked_combos: p.blocked_combos.clone(),
            recommended: false,
            is_user: true,
        })
        .collect()
}

pub fn get_all_presets(config: &AppConfig) -> Vec<PresetDto> {
    let mut all = get_system_presets();
    all.extend(get_user_presets(config));
    all
}

pub fn get_preset_by_id(preset_id: Option<&str>, config: &AppConfig) -> Option<PresetDto> {
    let id = preset_id?;
    get_all_presets(config).into_iter().find(|p| p.id == id)
}

pub fn is_delta_preset(config: &AppConfig) -> bool {
    let id = config
        .current_preset
        .as_deref()
        .or(config.draft_source_preset.as_deref());
    if id == Some("delta_force") {
        return true;
    }
    if let Some(preset) = get_preset_by_id(id, config) {
        return preset.process_names.iter().any(|name| {
            let lower = name.to_lowercase();
            lower == "deltaforceclient-win64-shipping.exe" || lower == "delta_force_launcher.exe"
        });
    }
    false
}
