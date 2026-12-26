fn main() {
    #[cfg(target_os = "windows")]
    {
        let is_release = std::env::var("PROFILE").as_deref() == Ok("release");
        let attrs = if is_release {
            let windows = tauri_build::WindowsAttributes::new()
                .app_manifest(include_str!("app.manifest"));
            tauri_build::Attributes::new().windows_attributes(windows)
        } else {
            tauri_build::Attributes::new()
        };
        tauri_build::try_build(attrs).expect("failed to run tauri-build");
    }

    #[cfg(not(target_os = "windows"))]
    {
        tauri_build::build();
    }
}
