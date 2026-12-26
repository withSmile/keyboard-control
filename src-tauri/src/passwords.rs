use crate::config::{
    AppConfig, DailyPasswordsData, OverlayContext, PasswordEntry, PASSWORD_MAPS,
};
use chrono::{Datelike, Local, Timelike};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

/// 使用 Windows 原生 WinHTTP 发起 HTTPS GET 请求（零额外 TLS 依赖，体积零膨胀）
#[cfg(windows)]
fn http_get_https(host: &str, path: &str, user_agent: &str) -> Result<String, String> {
    use windows_sys::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpReadData, WinHttpReceiveResponse, WinHttpSendRequest,
        WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_FLAG_SECURE,
    };

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    unsafe {
        let ua = wide(user_agent);
        let session = WinHttpOpen(
            ua.as_ptr(),
            WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
            std::ptr::null(),
            std::ptr::null(),
            0,
        );
        if session.is_null() {
            return Err("WinHttpOpen failed".to_string());
        }
        WinHttpSetTimeouts(session, 8000, 8000, 8000, 8000);

        let host_w = wide(host);
        let connect = WinHttpConnect(session, host_w.as_ptr(), 443, 0);
        if connect.is_null() {
            WinHttpCloseHandle(session);
            return Err("WinHttpConnect failed".to_string());
        }

        let verb = wide("GET");
        let path_w = wide(path);
        let request = WinHttpOpenRequest(
            connect,
            verb.as_ptr(),
            path_w.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            std::ptr::null(),
            WINHTTP_FLAG_SECURE,
        );
        if request.is_null() {
            WinHttpCloseHandle(connect);
            WinHttpCloseHandle(session);
            return Err("WinHttpOpenRequest failed".to_string());
        }

        let sent = WinHttpSendRequest(request, std::ptr::null(), 0, std::ptr::null(), 0, 0, 0);
        if sent == 0 || WinHttpReceiveResponse(request, std::ptr::null_mut()) == 0 {
            WinHttpCloseHandle(request);
            WinHttpCloseHandle(connect);
            WinHttpCloseHandle(session);
            return Err("WinHTTP request failed".to_string());
        }

        let mut bytes = Vec::new();
        loop {
            let mut available = 0u32;
            if WinHttpQueryDataAvailable(request, &mut available) == 0 || available == 0 {
                break;
            }
            let mut buf = vec![0u8; available as usize];
            let mut read = 0u32;
            if WinHttpReadData(request, buf.as_mut_ptr() as *mut _, available, &mut read) == 0
                || read == 0
            {
                break;
            }
            bytes.extend_from_slice(&buf[..read as usize]);
            if bytes.len() > 512 * 1024 {
                break;
            }
        }

        WinHttpCloseHandle(request);
        WinHttpCloseHandle(connect);
        WinHttpCloseHandle(session);
        Ok(String::from_utf8_lossy(&bytes).to_string())
    }
}

#[cfg(not(windows))]
fn http_get_https(_host: &str, _path: &str, _user_agent: &str) -> Result<String, String> {
    Err("Not supported on non-Windows".to_string())
}

pub fn local_date_key() -> String {
    let now = Local::now();
    format!("{:04}-{:02}-{:02}", now.year(), now.month(), now.day())
}

/// 计算距离下一个零点过 5 秒的秒数，保证每日密码准点刷新
pub fn secs_until_next_midnight() -> u64 {
    let now = Local::now();
    let elapsed = (now.hour() * 3600 + now.minute() * 60 + now.second()) as i64;
    let remaining = 24 * 3600 + 5 - elapsed;
    remaining.max(10) as u64
}

fn is_four_digits(s: &str) -> bool {
    s.len() == 4 && s.bytes().all(|b| b.is_ascii_digit())
}

pub fn extract_password_entries(value: &Value) -> Vec<PasswordEntry> {
    let mut found: HashMap<String, String> = HashMap::new();

    fn visit(node: &Value, found: &mut HashMap<String, String>) {
        match node {
            Value::Array(arr) => {
                for item in arr {
                    visit(item, found);
                }
            }
            Value::Object(map) => {
                let map_name = ["mapName", "map", "name"]
                    .iter()
                    .find_map(|k| map.get(*k).and_then(|v| v.as_str()))
                    .unwrap_or("")
                    .trim();
                let secret = ["secret", "password", "code", "pwd"]
                    .iter()
                    .find_map(|k| map.get(*k).and_then(|v| v.as_str()))
                    .unwrap_or("")
                    .trim();
                if PASSWORD_MAPS.contains(&map_name) && is_four_digits(secret) {
                    found.insert(map_name.to_string(), secret.to_string());
                }
                for val in map.values() {
                    visit(val, found);
                }
            }
            _ => {}
        }
    }

    visit(value, &mut found);
    PASSWORD_MAPS
        .iter()
        .filter_map(|&map_name| {
            found.get(map_name).map(|secret| PasswordEntry {
                map_name: map_name.to_string(),
                secret: secret.clone(),
            })
        })
        .collect()
}

/// 非 JSON 纯文本响应兜底解析（兼容接口格式变更）
pub fn extract_passwords_from_text(text: &str) -> Vec<PasswordEntry> {
    let now = Local::now();
    // 若文本中显式标注更新日期且非当日，则跳过
    if let Some(marker_idx) = text.find("更新日期") {
        let rest = &text[marker_idx..];
        let digits: String = rest
            .chars()
            .skip_while(|c| !c.is_ascii_digit())
            .take(12)
            .collect();
        let nums: Vec<u32> = digits
            .split(|c: char| !c.is_ascii_digit())
            .filter_map(|p| p.parse::<u32>().ok())
            .collect();
        if nums.len() >= 2 && (nums[0] != now.month() || nums[1] != now.day()) {
            return Vec::new();
        }
    }

    let mut entries = Vec::new();
    for &map_name in PASSWORD_MAPS {
        let Some(idx) = text.find(map_name) else {
            continue;
        };
        let tail: String = text[idx..].chars().take(80).collect();
        if let Some(secret) = find_first_four_digits(&tail) {
            entries.push(PasswordEntry {
                map_name: map_name.to_string(),
                secret,
            });
        }
    }
    entries
}

fn find_first_four_digits(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut i = 0;
    while i + 4 <= bytes.len() {
        let prev_is_digit = i > 0 && bytes[i - 1].is_ascii_digit();
        let next_is_digit = i + 4 < bytes.len() && bytes[i + 4].is_ascii_digit();
        if !prev_is_digit
            && !next_is_digit
            && bytes[i..i + 4].iter().all(|b| b.is_ascii_digit())
        {
            return Some(s[i..i + 4].to_string());
        }
        i += 1;
    }
    None
}

pub fn request_daily_passwords() -> Vec<PasswordEntry> {
    let Ok(text) = http_get_https(
        "huodong2.4399.com",
        "/gameboxtools/sjzmrmm/api/password.php",
        "KeyControl-Overlay/2.0",
    ) else {
        return Vec::new();
    };
    let today = local_date_key();
    if let Ok(parsed) = serde_json::from_str::<Value>(&text) {
        if let Some(date) = parsed.get("date").and_then(|v| v.as_str()) {
            if date != today {
                return Vec::new();
            }
        }
        return extract_password_entries(&parsed);
    }
    extract_passwords_from_text(&text)
}

pub fn find_gamebar_widget_state_path() -> Option<PathBuf> {
    let local_appdata = std::env::var_os("LOCALAPPDATA")?;
    let packages_dir = PathBuf::from(local_appdata).join("Packages");
    let entries = fs::read_dir(packages_dir).ok()?;
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if entry.path().is_dir() && name.starts_with("KeyboardControl.GameBarWidget_") {
            return Some(entry.path().join("LocalState").join("widget-state.json"));
        }
    }
    None
}

/// 原子写入 widget-state.json，持续同步 Xbox Game Bar「今日密码」小组件
pub fn write_gamebar_widget_state(config: &AppConfig, context: &OverlayContext) -> bool {
    let Some(state_path) = find_gamebar_widget_state_path() else {
        return false;
    };
    if let Some(parent) = state_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let payload = serde_json::json!({
        "version": 1,
        "updatedAt": Local::now().timestamp_millis(),
        "context": context,
        "appearance": config.overlay_appearance,
        "dailyPasswords": config.daily_passwords
    });
    let Ok(json) = serde_json::to_string(&payload) else {
        return false;
    };
    let tmp_path = state_path.with_extension("json.tmp");
    if fs::write(&tmp_path, json).is_ok() {
        return fs::rename(&tmp_path, &state_path).is_ok();
    }
    false
}

pub fn build_passwords_data(
    existing: Option<&DailyPasswordsData>,
    entries: Vec<PasswordEntry>,
) -> DailyPasswordsData {
    let today = local_date_key();
    if !entries.is_empty() {
        DailyPasswordsData {
            date: today,
            entries,
            updated_at: Some(Local::now().timestamp_millis()),
            stale: false,
        }
    } else if let Some(prev) = existing {
        if prev.date == today && !prev.entries.is_empty() {
            let mut stale = prev.clone();
            stale.stale = true;
            return stale;
        }
        DailyPasswordsData {
            date: today,
            entries: Vec::new(),
            updated_at: None,
            stale: false,
        }
    } else {
        DailyPasswordsData {
            date: today,
            entries: Vec::new(),
            updated_at: None,
            stale: false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_password_entries() {
        let sample: Value = serde_json::json!({
            "date": "2026-12-26",
            "data": [
                { "mapName": "零号大坝", "secret": "1234" },
                { "mapName": "巴克什", "password": "5678" },
                { "mapName": "无效地图", "secret": "9999" },
                { "mapName": "航天基地", "code": "abc" }
            ]
        });
        let entries = extract_password_entries(&sample);
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].map_name, "零号大坝");
        assert_eq!(entries[0].secret, "1234");
        assert_eq!(entries[1].map_name, "巴克什");
        assert_eq!(entries[1].secret, "5678");
    }

    #[test]
    fn test_extract_passwords_from_text() {
        let now = Local::now();
        let text = format!(
            "更新日期：{}月{}日 零号大坝: 2468 | 长弓溪谷 1357 | 巴克什 12345 9753",
            now.month(),
            now.day()
        );
        let entries = extract_passwords_from_text(&text);
        assert_eq!(entries.len(), 3);
        assert_eq!(entries[0].map_name, "零号大坝");
        assert_eq!(entries[0].secret, "2468");
        assert_eq!(entries[1].map_name, "长弓溪谷");
        assert_eq!(entries[1].secret, "1357");
        assert_eq!(entries[2].map_name, "巴克什");
        assert_eq!(entries[2].secret, "9753");
    }
}
