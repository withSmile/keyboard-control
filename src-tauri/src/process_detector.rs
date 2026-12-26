use crate::config::DetectorStatus;
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};

const SYSTEM_PROCESS_EXCLUSIONS: &[&str] = &[
    "svchost.exe",
    "csrss.exe",
    "smss.exe",
    "wininit.exe",
    "winlogon.exe",
    "services.exe",
    "lsass.exe",
    "dwm.exe",
    "conhost.exe",
    "fontdrvhost.exe",
    "taskhostw.exe",
    "tasklist.exe",
    "runtimebroker.exe",
    "searchhost.exe",
    "searchapp.exe",
    "searchindexer.exe",
    "sihost.exe",
    "ctfmon.exe",
    "shellexperiencehost.exe",
    "startmenuexperiencehost.exe",
    "applicationframehost.exe",
    "explorer.exe",
    "dllhost.exe",
    "wmiprvse.exe",
    "audiodg.exe",
    "spoolsv.exe",
    "systemsettings.exe",
    "textinputhost.exe",
    "widgetservice.exe",
    "widgets.exe",
    "smartscreen.exe",
    "securityhealthservice.exe",
    "securityhealthsystray.exe",
    "msmpeng.exe",
    "nissrv.exe",
    "aggregatorhost.exe",
    "memory compression",
    "keyboardhookhost.exe",
    "electron.exe",
    "keycontrol.exe",
    "哨兵.exe",
    "键控.exe",
];

/// 解析 `tasklist /FO CSV /NH` 输出中的可执行文件名（仅保留 .exe）
pub fn parse_tasklist_csv(output: &str) -> Vec<String> {
    let mut unique: HashMap<String, String> = HashMap::new();
    for line in output.lines() {
        let trimmed = line.trim();
        if !trimmed.starts_with('"') {
            continue;
        }
        let rest = &trimmed[1..];
        let mut name = String::new();
        let mut chars = rest.chars().peekable();
        while let Some(ch) = chars.next() {
            if ch == '"' {
                if chars.peek() == Some(&'"') {
                    name.push('"');
                    let _ = chars.next();
                } else {
                    break;
                }
            } else {
                name.push(ch);
            }
        }
        let clean = name.trim().to_string();
        let lower = clean.to_lowercase();
        if lower.ends_with(".exe") && !unique.contains_key(&lower) {
            unique.insert(lower, clean);
        }
    }
    let mut list: Vec<String> = unique.into_values().collect();
    list.sort_by_key(|a| a.to_lowercase());
    list
}

#[cfg(windows)]
fn query_tasklist_fallback() -> Result<Vec<String>, String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let output = Command::new("tasklist.exe")
        .args(["/FO", "CSV", "/NH"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("tasklist 兜底调用失败: {}", e))?;
    if !output.status.success() {
        return Err(format!("tasklist 返回非零状态: {}", output.status));
    }
    let text = String::from_utf8_lossy(&output.stdout);
    Ok(parse_tasklist_csv(&text))
}

/// 使用 Windows ToolHelp32 内存快照毫秒级枚举进程名；失败或为空时自动降级到隐藏 tasklist 兜底
#[cfg(windows)]
pub fn get_all_running_processes() -> Result<Vec<String>, String> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    let snapshot_result = unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snapshot == INVALID_HANDLE_VALUE {
            Err("无法创建系统进程快照".to_string())
        } else {
            let mut entry: PROCESSENTRY32W = std::mem::zeroed();
            entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;

            let mut unique: HashMap<String, String> = HashMap::new();
            if Process32FirstW(snapshot, &mut entry) != 0 {
                loop {
                    let len = entry
                        .szExeFile
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(entry.szExeFile.len());
                    let name = String::from_utf16_lossy(&entry.szExeFile[..len])
                        .trim()
                        .to_string();
                    let lower = name.to_lowercase();
                    if lower.ends_with(".exe") && !unique.contains_key(&lower) {
                        unique.insert(lower, name);
                    }
                    if Process32NextW(snapshot, &mut entry) == 0 {
                        break;
                    }
                }
            }
            CloseHandle(snapshot);

            let mut list: Vec<String> = unique.into_values().collect();
            list.sort_by_key(|a| a.to_lowercase());
            Ok(list)
        }
    };

    match snapshot_result {
        Ok(list) if !list.is_empty() => Ok(list),
        Ok(_) | Err(_) => query_tasklist_fallback().or(snapshot_result),
    }
}

#[cfg(not(windows))]
pub fn get_all_running_processes() -> Result<Vec<String>, String> {
    Ok(Vec::new())
}

/// 过滤常见 Windows 系统后台进程与自身进程，保留适合绑定为游戏目标的程序
pub fn filter_selectable_processes(processes: &[String]) -> Vec<String> {
    let exclusions: HashSet<&str> = SYSTEM_PROCESS_EXCLUSIONS.iter().copied().collect();
    let mut unique: HashMap<String, String> = HashMap::new();
    for item in processes {
        let clean = item.trim();
        let lower = clean.to_lowercase();
        if !lower.ends_with(".exe") || exclusions.contains(lower.as_str()) {
            continue;
        }
        unique.entry(lower).or_insert_with(|| clean.to_string());
    }
    let mut result: Vec<String> = unique.into_values().collect();
    result.sort_by_key(|a| a.to_lowercase());
    result
}

/// 精确匹配目标进程名（不区分大小写）
pub fn find_matching_process(running: &[String], targets: &[String]) -> Option<String> {
    let running_set: HashSet<String> = running.iter().map(|s| s.trim().to_lowercase()).collect();
    targets
        .iter()
        .map(|s| s.trim().to_lowercase())
        .find(|t| !t.is_empty() && running_set.contains(t))
}

#[derive(Default)]
struct DetectorInner {
    detecting: bool,
    current_process: Option<String>,
    target_processes: Vec<String>,
    last_error: Option<String>,
}

#[derive(Clone, Default)]
pub struct ProcessDetector {
    inner: Arc<Mutex<DetectorInner>>,
}

impl ProcessDetector {
    pub fn set_targets(&self, targets: &[String]) -> Option<String> {
        let normalized: Vec<String> = targets
            .iter()
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty())
            .collect();
        let mut inner = self.inner.lock().unwrap();
        inner.target_processes = normalized;
        if let Some(current) = inner.current_process.clone() {
            if !inner.target_processes.contains(&current) {
                inner.current_process = None;
                return Some(current);
            }
        }
        None
    }

    pub fn set_detecting(&self, active: bool) {
        let mut inner = self.inner.lock().unwrap();
        inner.detecting = active;
        if !active {
            inner.current_process = None;
            inner.last_error = None;
        }
    }

    pub fn is_game_running(&self) -> bool {
        let inner = self.inner.lock().unwrap();
        inner.detecting && inner.current_process.is_some()
    }

    pub fn status(&self) -> DetectorStatus {
        let inner = self.inner.lock().unwrap();
        DetectorStatus {
            detecting: inner.detecting,
            current_process: inner.current_process.clone(),
            target_processes: inner.target_processes.clone(),
            last_error: inner.last_error.clone(),
        }
    }

    /// 执行一次进程快照检测，返回 (新退出的进程, 新进入的进程)
    pub fn check_once(&self) -> (Option<String>, Option<String>) {
        let (detecting, targets, prev) = {
            let inner = self.inner.lock().unwrap();
            (
                inner.detecting,
                inner.target_processes.clone(),
                inner.current_process.clone(),
            )
        };
        if !detecting {
            return (None, None);
        }
        if targets.is_empty() {
            let mut inner = self.inner.lock().unwrap();
            inner.last_error = None;
            let exited = inner.current_process.take();
            return (exited, None);
        }

        match get_all_running_processes() {
            Ok(running) => {
                let found = find_matching_process(&running, &targets);
                let mut inner = self.inner.lock().unwrap();
                inner.last_error = None;
                if found != prev {
                    inner.current_process = found.clone();
                    (prev, found)
                } else {
                    (None, None)
                }
            }
            Err(err) => {
                let mut inner = self.inner.lock().unwrap();
                inner.last_error = Some(err);
                let exited = inner.current_process.take();
                (exited, None)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_filter_selectable_processes() {
        let raw = vec![
            "svchost.exe".to_string(),
            "Explorer.exe".to_string(),
            "cs2.exe".to_string(),
            "CS2.exe".to_string(),
            "键控.exe".to_string(),
            "哨兵.exe".to_string(),
            "VALORANT-Win64-Shipping.exe".to_string(),
        ];
        assert_eq!(
            filter_selectable_processes(&raw),
            vec!["cs2.exe", "VALORANT-Win64-Shipping.exe"]
        );
    }

    #[test]
    fn test_find_matching_process_exact() {
        let running = vec![
            "delta_force_launcher.exe".to_string(),
            "DeltaForceClient-Win64-Shipping.exe".to_string(),
        ];
        let targets = vec!["deltaforceclient-win64-shipping.exe".to_string()];
        assert_eq!(
            find_matching_process(&running, &targets).as_deref(),
            Some("deltaforceclient-win64-shipping.exe")
        );
        let miss = vec!["DeltaForceClient-Win64-Shipping-helper.exe".to_string()];
        assert_eq!(find_matching_process(&miss, &targets), None);
    }

    #[test]
    fn test_parse_tasklist_csv() {
        let sample = "\"game.exe\",\"123\",\"Console\",\"1\",\"10,000 K\"\r\nINFO: no tasks\r\n\"Helper.exe\",\"456\"\r\n\"GAME.EXE\",\"789\"";
        assert_eq!(parse_tasklist_csv(sample), vec!["game.exe", "Helper.exe"]);
    }
}
