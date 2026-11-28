pub mod commands;
pub mod errors;
pub mod settings;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            settings::settings_get,
            settings::settings_set,
            commands::journal::journal_read_day,
            commands::journal::journal_write_day,
            commands::journal::journal_ensure_day,
            commands::journal::journal_list_days,
            commands::journal::journal_normalize_layout,
            commands::journal::journal_pick_folder,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
