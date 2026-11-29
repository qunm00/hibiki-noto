use tauri::AppHandle;
use tauri_plugin_updater::UpdaterExt;

/// Check the update endpoint and install a newer release in place.
///
/// Returns `None` when this version is the newest one. Returns the new version
/// when it installed one, and the caller restarts. The plugin verifies the
/// minisign signature over the download against the public key in
/// `tauri.conf.json` before it writes anything.
#[tauri::command]
pub async fn update_check_and_install(app: AppHandle) -> Result<Option<String>, String> {
    let updater = app.updater().map_err(|error| error.to_string())?;
    let Some(update) = updater.check().await.map_err(|error| error.to_string())? else {
        return Ok(None);
    };
    let version = update.version.clone();
    update
        .download_and_install(|_chunk: usize, _total: Option<u64>| {}, || {})
        .await
        .map_err(|error| error.to_string())?;
    Ok(Some(version))
}

/// Replace the running process with the build that was just installed.
///
/// The return type is `()` even though `app.restart()` never returns: the
/// command macro wants a type it can serialize, and a `!` trips it.
#[tauri::command]
pub fn app_restart(app: AppHandle) {
    app.restart()
}
