// 阻止 Windows Release 版弹出控制台窗口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    keycontrol_lib::run();
}
