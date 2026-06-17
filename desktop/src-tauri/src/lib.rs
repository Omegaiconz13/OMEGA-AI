// AI Trading Copilot — Tauri lib
//
// On app startup, launches the Python MT5 sidecar as a side process
// (bundled as a resource), then opens the Next.js app in a native window.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|_app| {
            // TODO: spawn the bundled Python sidecar here on Windows builds
            // Use std::process::Command to launch mt5-sidecar/main.py
            // (bundled as a resource via tauri.conf.json resources field)
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
