mod auto_start;
mod commands;
mod config;
mod keyboard_hook;
mod overlay;
mod passwords;
mod presets;
mod process_detector;
mod state;
mod tray;

use state::AppState;
use std::sync::atomic::Ordering;
use std::time::Duration;
use tauri::{Emitter, Manager, WindowEvent};

fn is_startup_launch(args: &[String]) -> bool {
    args.iter()
        .any(|a| a.trim().trim_matches('"') == "--startup")
}

pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    if args.iter().any(|a| a.trim() == "--self-test") {
        match keyboard_hook::run_self_test() {
            Ok(count) => {
                println!("SELFTEST PASS {}", count);
                std::process::exit(0);
            }
            Err(err) => {
                eprintln!("SELFTEST FAIL {}", err);
                std::process::exit(3);
            }
        }
    }
    let started_as_startup = is_startup_launch(&args);

    auto_start::remove_legacy_run_registrations();
    let mut cfg = config::load_config();
    if cfg.auto_start && !started_as_startup {
        if auto_start::enable_auto_start().is_err() {
            cfg.auto_start = false;
            config::save_config(&cfg);
        }
    } else if cfg.auto_start && !auto_start::is_auto_start_enabled() {
        cfg.auto_start = false;
        config::save_config(&cfg);
    }

    let app_state = AppState::new(cfg);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if is_startup_launch(&argv) {
                return;
            }
            tray::show_main_window(app);
        }))
        .manage(app_state.clone())
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::get_config,
            commands::get_hook_status,
            commands::get_detector_status,
            commands::get_running_processes,
            commands::get_all_presets,
            commands::apply_preset,
            commands::create_user_preset,
            commands::update_user_preset,
            commands::delete_user_preset,
            commands::set_blocked_keys,
            commands::set_blocked_combos,
            commands::capture_key_input,
            commands::cancel_key_capture,
            commands::set_input_dialog_active,
            commands::toggle_auto_mode,
            commands::toggle_global_mode,
            commands::toggle_auto_start,
            commands::set_close_to_tray,
            commands::set_delta_tools_enabled,
            commands::set_favorite_gun_codes,
            commands::set_overlay_enabled,
            commands::set_overlay_always_on_top,
            commands::set_overlay_show_status,
            commands::set_overlay_position,
            commands::set_overlay_appearance,
            commands::set_overlay_content_mode,
            commands::start_overlay_positioning,
            commands::finish_overlay_positioning,
            commands::overlay_ready,
            commands::export_config,
            commands::import_config,
            commands::open_external_link,
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            let state = app.state::<AppState>().inner().clone();

            let _ = tray::setup_tray(&handle, &state);

            if !started_as_startup {
                tray::show_main_window(&handle);
            }

            // 创建桌面悬浮窗（如果用户启用了它）
            overlay::create_overlay_window(&handle, &state);

            // 初始化钩子与进程检测状态（auto 模式启动时立即执行一次进程快照）
            let initial_cfg = state.snapshot_config();
            if initial_cfg.auto_mode {
                state.detector.set_detecting(true);
                let _ = state.detector.check_once();
            }
            state.update_hook_state(&handle);
            let _ = passwords::write_gamebar_widget_state(
                &initial_cfg,
                &state.overlay_context(&initial_cfg),
            );

            // 后台进程检测线程（ToolHelp32 内存快照，零外部子进程）
            let det_app = handle.clone();
            let det_state = state.clone();
            std::thread::Builder::new()
                .name("keycontrol-process-detector".to_string())
                .spawn(move || loop {
                    if det_state.snapshot_config().auto_mode {
                        let (exited, detected) = det_state.detector.check_once();
                        if let Some(ex) = exited {
                            let _ = det_app.emit("game-exited", ex);
                            det_state.update_hook_state(&det_app);
                        }
                        if let Some(proc_name) = detected {
                            let _ = det_app.emit("game-detected", proc_name);
                            det_state.update_hook_state(&det_app);
                        }
                    }
                    std::thread::sleep(Duration::from_millis(2500));
                })
                .ok();

            // 后台每日密码同步线程（无条件运行，持续供 Game Bar 小组件读取）
            let pwd_app = handle.clone();
            let pwd_state = state.clone();
            std::thread::Builder::new()
                .name("keycontrol-passwords-sync".to_string())
                .spawn(move || loop {
                    let entries = passwords::request_daily_passwords();
                    let has_entries = !entries.is_empty();
                    let data = {
                        let mut guard = pwd_state.config.lock().unwrap();
                        let next = passwords::build_passwords_data(
                            guard.daily_passwords.as_ref(),
                            entries,
                        );
                        if has_entries {
                            guard.daily_passwords = Some(next.clone());
                            config::save_config(&guard);
                        }
                        next
                    };
                    let cfg_now = pwd_state.snapshot_config();
                    let ctx_now = pwd_state.overlay_context(&cfg_now);
                    let _ = passwords::write_gamebar_widget_state(&cfg_now, &ctx_now);
                    let _ = pwd_app.emit("daily-passwords", &data);

                    let poll_secs = if has_entries { 3600 } else { 600 };
                    let sleep_secs = poll_secs.min(passwords::secs_until_next_midnight());
                    std::thread::sleep(Duration::from_secs(sleep_secs));
                })
                .ok();

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    let state = window.state::<AppState>();
                    let quitting = state.is_quitting.load(Ordering::SeqCst);
                    let close_to_tray = state.snapshot_config().close_to_tray;
                    if !quitting && close_to_tray {
                        api.prevent_close();
                        let _ = window.hide();
                    } else {
                        keyboard_hook::uninstall_hook();
                        keyboard_hook::shutdown_hook_thread();
                    }
                }
                WindowEvent::Resized(_) => {
                    let state = window.state::<AppState>();
                    if window.is_minimized().unwrap_or(false)
                        && state.snapshot_config().minimize_to_tray
                    {
                        let _ = window.hide();
                    }
                }
                _ => {}
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building KeyControl")
        .run(|_app, event| {
            if let tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit = event {
                keyboard_hook::uninstall_hook();
                keyboard_hook::shutdown_hook_thread();
            }
        });
}
