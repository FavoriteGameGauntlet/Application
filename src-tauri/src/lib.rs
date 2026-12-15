mod aspect_ratio;
mod credentials;
mod http;
mod session_recovery_trace;
mod timer_sound;
mod wheel_sound;

use tauri::Manager;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            let _ = app
                .get_webview_window("main")
                .expect("no main window")
                .set_focus();
        }));
    }

    builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            app.manage(http::Http::new(app.handle())?);

            #[cfg(windows)]
            aspect_ratio::install(&app.get_webview_window("main").expect("no main window"))?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            aspect_ratio::set_aspect_ratio,
            http::http_request,
            credentials::save_credentials,
            credentials::forget_credentials,
            credentials::restore_session,
            timer_sound::timer_sound_save,
            timer_sound::timer_sound_read,
            timer_sound::timer_sound_clear,
            wheel_sound::wheel_sound_read,
            wheel_sound::wheel_sound_save,
            wheel_sound::wheel_sound_clear
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
