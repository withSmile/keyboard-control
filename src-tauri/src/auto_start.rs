use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

// 保留原有计划任务名称，确保老版本升级时不会出现重复启动项
pub const TASK_NAME: &str = "SentinelAssistant_AutoStart";

fn run_hidden(program: &str, args: &[&str]) -> Result<String, String> {
    let mut cmd = Command::new(program);
    cmd.args(args);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let output = cmd.output().map_err(|e| e.to_string())?;
    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
    } else {
        let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let out = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Err(if err.is_empty() { out } else { err })
    }
}

pub fn remove_legacy_run_registrations() {
    let run_key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    for name in ["electron.app.Electron", "SentinelAssistant"] {
        let Ok(value) = run_hidden("reg.exe", &["query", run_key, "/v", name]) else {
            continue;
        };
        let lower = value.to_lowercase();
        let should_delete = if name == "SentinelAssistant" {
            lower.contains("sentinelassistant") || lower.contains("哨兵助手.exe")
        } else {
            lower.contains("\\keyboard-control\\") || lower.contains("\\trae_key\\")
        };
        if should_delete {
            let _ = run_hidden("reg.exe", &["delete", run_key, "/v", name, "/f"]);
        }
    }
}

pub fn is_auto_start_enabled() -> bool {
    run_hidden("schtasks.exe", &["/Query", "/TN", TASK_NAME]).is_ok()
}

pub fn enable_auto_start() -> Result<bool, String> {
    remove_legacy_run_registrations();
    let exe_path = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = exe_path.to_string_lossy();
    if exe_str.is_empty() || exe_str.contains('"') {
        return Err("无法确定安全的程序启动路径".to_string());
    }
    let task_cmd = format!("\"{}\" --startup", exe_str);
    run_hidden(
        "schtasks.exe",
        &[
            "/Create", "/TN", TASK_NAME, "/TR", &task_cmd, "/SC", "ONLOGON", "/RL", "HIGHEST",
            "/IT", "/DELAY", "0000:10", "/F",
        ],
    )?;
    if !is_auto_start_enabled() {
        return Err("任务计划创建后未能通过系统校验".to_string());
    }
    Ok(true)
}

pub fn disable_auto_start() -> Result<bool, String> {
    remove_legacy_run_registrations();
    if !is_auto_start_enabled() {
        return Ok(false);
    }
    run_hidden("schtasks.exe", &["/Delete", "/TN", TASK_NAME, "/F"])?;
    Ok(false)
}
