//! Settings stored as `settings.json` in the app config directory.
//!
//! The file layer (`load_settings_file` / `save_settings_file`) is pure and
//! unit-tested. The `AppHandle` layer resolves the path and delegates.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::errors::CommandError;

/// The file name inside the app config directory.
pub const SETTINGS_FILE: &str = "settings.json";

/// User-configurable behavior: the journal folder and the two timers.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub journal_dir: Option<String>,
    pub debounce_ms: u64,
    pub idle_ms: u64,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            journal_dir: None,
            debounce_ms: 1000,
            idle_ms: 300_000,
        }
    }
}

/// Reads the settings file. A missing or broken file gives the defaults.
pub fn load_settings_file(path: &Path) -> Settings {
    let Ok(text) = std::fs::read_to_string(path) else {
        return Settings::default();
    };
    serde_json::from_str(&text).unwrap_or_default()
}

/// Writes the settings file atomically: a temp file, then a rename.
pub fn save_settings_file(path: &Path, settings: &Settings) -> Result<(), CommandError> {
    let text = serde_json::to_string_pretty(settings)
        .map_err(|error| CommandError::new("invalid_argument", error.to_string()))?;
    write_file_atomic(path, text.as_bytes())
}

/// Temp file in the same directory, then rename over the target, so a crash
/// mid-write can never leave a half-written settings file behind.
fn write_file_atomic(path: &Path, bytes: &[u8]) -> Result<(), CommandError> {
    let file_name = path
        .file_name()
        .ok_or_else(|| CommandError::new("io_error", "settings path has no file name"))?;
    let parent = match path.parent() {
        Some(dir) if !dir.as_os_str().is_empty() => dir.to_path_buf(),
        _ => PathBuf::from("."),
    };
    std::fs::create_dir_all(&parent)?;
    let temp_path = parent.join(format!(".{}.tmp", file_name.to_string_lossy()));
    std::fs::write(&temp_path, bytes)?;
    std::fs::rename(&temp_path, path)?;
    Ok(())
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, CommandError> {
    let dir = app.path().app_config_dir().map_err(|error| {
        CommandError::new("io_error", format!("app config dir unavailable: {error}"))
    })?;
    Ok(dir.join(SETTINGS_FILE))
}

/// Reads the settings that belong to this app installation.
pub fn load_settings(app: &AppHandle) -> Settings {
    match settings_path(app) {
        Ok(path) => load_settings_file(&path),
        Err(_) => Settings::default(),
    }
}

/// Writes the settings that belong to this app installation.
pub fn save_settings(app: &AppHandle, settings: &Settings) -> Result<(), CommandError> {
    let path = settings_path(app)?;
    save_settings_file(&path, settings)
}

/// Tauri command: read the current settings.
#[tauri::command]
pub fn settings_get(app: AppHandle) -> Settings {
    load_settings(&app)
}

/// Tauri command: write the current settings.
#[tauri::command]
pub fn settings_set(app: AppHandle, settings: Settings) -> Result<(), CommandError> {
    save_settings(&app, &settings)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU32, Ordering};

    fn scratch(tag: &str) -> PathBuf {
        static COUNTER: AtomicU32 = AtomicU32::new(0);
        let n = COUNTER.fetch_add(1, Ordering::SeqCst);
        let dir =
            std::env::temp_dir().join(format!("hibiki-settings-{tag}-{}-{n}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("create scratch dir");
        dir
    }

    #[test]
    fn settings_default_matches_spec() {
        let settings = Settings::default();
        assert_eq!(settings.journal_dir, None);
        assert_eq!(settings.debounce_ms, 1000);
        assert_eq!(settings.idle_ms, 300_000);
    }

    #[test]
    fn loading_a_missing_settings_file_returns_default() {
        let dir = scratch("missing");
        let settings = load_settings_file(&dir.join("settings.json"));
        assert_eq!(settings, Settings::default());
    }

    #[test]
    fn loading_a_corrupt_settings_file_returns_default() {
        let dir = scratch("corrupt");
        let path = dir.join("settings.json");
        std::fs::write(&path, "not json").unwrap();
        let settings = load_settings_file(&path);
        assert_eq!(settings, Settings::default());
    }

    #[test]
    fn save_then_load_round_trips() {
        let dir = scratch("round-trip");
        let path = dir.join("settings.json");
        let settings = Settings {
            journal_dir: Some("/tmp/journal".to_string()),
            debounce_ms: 250,
            idle_ms: 60_000,
        };
        save_settings_file(&path, &settings).expect("save");
        assert_eq!(load_settings_file(&path), settings);
    }

    #[test]
    fn save_writes_atomically_and_leaves_no_temp_files() {
        let dir = scratch("atomic");
        let path = dir.join("settings.json");
        std::fs::write(&path, "old").unwrap();
        save_settings_file(&path, &Settings::default()).expect("save");

        let names: Vec<String> = std::fs::read_dir(&dir)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names, vec!["settings.json".to_string()]);
    }
}
