//! Journal day-file commands: read, write, and list one Markdown file per day.
//!
//! Day names are `YYYY-MM-DD` in local time, validated strictly, so a date
//! can never carry a path out of the journal folder. Writes are atomic: a temp
//! file in the same directory, then a rename, so a crash cannot leave a
//! half-written day behind.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::FsExt;

use crate::errors::CommandError;
use crate::settings::Settings;

/// True when `date` is exactly `YYYY-MM-DD` (4 digits, dash, 2 digits, dash, 2 digits).
pub fn validate_date(date: &str) -> bool {
    let bytes = date.as_bytes();
    if bytes.len() != 10 {
        return false;
    }
    bytes[0].is_ascii_digit()
        && bytes[1].is_ascii_digit()
        && bytes[2].is_ascii_digit()
        && bytes[3].is_ascii_digit()
        && bytes[4] == b'-'
        && bytes[5].is_ascii_digit()
        && bytes[6].is_ascii_digit()
        && bytes[7] == b'-'
        && bytes[8].is_ascii_digit()
        && bytes[9].is_ascii_digit()
}

/// True when `name` is exactly `YYYY-MM-DD.md`. Syncthing conflict copies such
/// as `2026-11-09.sync-conflict-20261109-1234.md` do not match.
pub fn is_day_file(name: &str) -> bool {
    name.strip_suffix(".md").map(validate_date).unwrap_or(false)
}

/// Builds the day file path inside the journal folder.
///
/// A date that is not `YYYY-MM-DD` is rejected with `invalid_date`. The result
/// is then checked to stay under `journal_dir` (`path_outside_journal`) as a
/// second, independent guard.
pub fn day_path(journal_dir: &Path, date: &str) -> Result<PathBuf, CommandError> {
    if !validate_date(date) {
        return Err(CommandError::new(
            "invalid_date",
            format!("Not a day name: {date}"),
        ));
    }
    let path = journal_dir.join(format!("{date}.md"));
    if !path.starts_with(journal_dir) {
        return Err(CommandError::new(
            "path_outside_journal",
            "The day path escapes the journal folder",
        ));
    }
    Ok(path)
}

/// Writes bytes to `path` atomically: temp file in the same directory, fsync,
/// then rename over the target. A failed write leaves the previous target
/// intact and removes the temp file.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), CommandError> {
    let file_name = path
        .file_name()
        .ok_or_else(|| CommandError::new("io_error", "path has no file name"))?;
    let parent = match path.parent() {
        Some(dir) if !dir.as_os_str().is_empty() => dir.to_path_buf(),
        _ => PathBuf::from("."),
    };
    std::fs::create_dir_all(&parent)?;

    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let n = COUNTER.fetch_add(1, Ordering::Relaxed);
    let temp_path = parent.join(format!(
        ".{}.{}.{}.tmp",
        file_name.to_string_lossy(),
        std::process::id(),
        n
    ));

    let result = (|| -> Result<(), CommandError> {
        let mut file = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp_path)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        std::fs::rename(&temp_path, path)?;
        Ok(())
    })();

    if result.is_err() {
        let _ = std::fs::remove_file(&temp_path);
    }
    result
}

/// Resolves the journal folder from settings; `None` is `not_configured`.
pub fn resolve_journal_dir(settings: &Settings) -> Result<PathBuf, CommandError> {
    match &settings.journal_dir {
        Some(dir) => Ok(PathBuf::from(dir)),
        None => Err(CommandError::new(
            "not_configured",
            "Choose a folder for your journal first",
        )),
    }
}

/// Reads a day file. A missing file is an empty document, not an error.
pub fn read_day(journal_dir: &Path, date: &str) -> Result<String, CommandError> {
    let path = day_path(journal_dir, date)?;
    match std::fs::read_to_string(&path) {
        Ok(text) => Ok(text),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
        Err(error) => Err(error.into()),
    }
}

/// Writes a day file atomically, with the UTF-8 content unchanged.
pub fn write_day(journal_dir: &Path, date: &str, content: &str) -> Result<(), CommandError> {
    let path = day_path(journal_dir, date)?;
    write_atomic(&path, content.as_bytes())
}

/// Lists day names (`YYYY-MM-DD`) that exist in the journal, sorted. Only files
/// named `YYYY-MM-DD.md` count; conflict copies and other files are ignored.
pub fn list_days(journal_dir: &Path) -> Result<Vec<String>, CommandError> {
    let mut days = Vec::new();
    let entries = match std::fs::read_dir(journal_dir) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(days),
        Err(error) => return Err(error.into()),
    };
    for entry in entries {
        let name = entry?.file_name().to_string_lossy().into_owned();
        if is_day_file(&name) {
            days.push(name[..name.len() - 3].to_string());
        }
    }
    days.sort();
    Ok(days)
}

#[tauri::command]
pub fn journal_read_day(app: AppHandle, date: String) -> Result<String, CommandError> {
    let settings = crate::settings::load_settings(&app);
    let journal_dir = resolve_journal_dir(&settings)?;
    read_day(&journal_dir, &date)
}

#[tauri::command]
pub fn journal_write_day(
    app: AppHandle,
    date: String,
    content: String,
) -> Result<(), CommandError> {
    let settings = crate::settings::load_settings(&app);
    let journal_dir = resolve_journal_dir(&settings)?;
    write_day(&journal_dir, &date, &content)
}

#[tauri::command]
pub fn journal_list_days(app: AppHandle) -> Result<Vec<String>, CommandError> {
    let settings = crate::settings::load_settings(&app);
    let journal_dir = resolve_journal_dir(&settings)?;
    list_days(&journal_dir)
}

/// Builds the settings that record a freshly picked journal folder, keeping the
/// existing timer values. This is the pure decision `journal_pick_folder` makes
/// after the dialog returns, kept separate so it can be tested without a dialog.
pub fn on_folder_picked(settings: &Settings, dir: &str) -> Settings {
    Settings {
        journal_dir: Some(dir.to_string()),
        debounce_ms: settings.debounce_ms,
        idle_ms: settings.idle_ms,
    }
}

/// Opens a directory dialog. On pick, grants the folder to the filesystem scope
/// (which the persisted-scope plugin saves for the next launch), records the
/// path in settings, and returns it. On cancel, returns `Ok(None)`.
#[tauri::command]
pub async fn journal_pick_folder(app: AppHandle) -> Result<Option<String>, CommandError> {
    let Some(dir) = app.dialog().file().blocking_pick_folder() else {
        return Ok(None);
    };
    let dir = dir
        .into_path()
        .map_err(|error| CommandError::new("dialog_error", error.to_string()))?;
    let dir_str = dir.to_string_lossy().into_owned();

    app.fs_scope()
        .allow_directory(&dir, false)
        .map_err(|error| CommandError::new("io_error", error.to_string()))?;

    let settings = crate::settings::load_settings(&app);
    let updated = on_folder_picked(&settings, &dir_str);
    crate::settings::save_settings(&app, &updated)?;

    Ok(Some(dir_str))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn validate_date_accepts_a_day() {
        assert!(validate_date("2026-11-09"));
    }

    #[test]
    fn validate_date_rejects_traversal_and_malformed_dates() {
        for bad in ["../2026-11-09", "2026/11/09", "2026-11-9", "2026-11-09.md"] {
            assert!(!validate_date(bad), "should reject {bad}");
        }
    }

    #[test]
    fn day_path_rejects_a_non_date_with_invalid_date() {
        let dir = Path::new("/tmp/journal");
        let error = day_path(dir, "../2026-11-09").unwrap_err();
        assert_eq!(error.code, "invalid_date");
    }

    #[test]
    fn day_path_joins_a_valid_date() {
        let dir = Path::new("/tmp/journal");
        assert_eq!(
            day_path(dir, "2026-11-09").unwrap(),
            dir.join("2026-11-09.md")
        );
    }

    #[test]
    fn is_day_file_accepts_a_day_file() {
        assert!(is_day_file("2026-11-09.md"));
    }

    #[test]
    fn is_day_file_rejects_conflict_copies() {
        assert!(!is_day_file("2026-11-09.sync-conflict-20261109-1234.md"));
        assert!(!is_day_file("2026-11-09"));
        assert!(!is_day_file("notes.md"));
    }

    fn scratch(tag: &str) -> std::path::PathBuf {
        static COUNTER: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
        let n = COUNTER.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        let dir =
            std::env::temp_dir().join(format!("hibiki-pick-{tag}-{}-{n}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("create scratch dir");
        dir
    }

    #[test]
    fn picked_folder_is_stored_in_settings_and_keeps_timers() {
        let dir = scratch("pick");
        let path = dir.join("settings.json");
        let before = Settings {
            journal_dir: None,
            debounce_ms: 250,
            idle_ms: 60_000,
        };

        let after = on_folder_picked(&before, "/tmp/journal");
        assert_eq!(after.journal_dir, Some("/tmp/journal".to_string()));
        assert_eq!(after.debounce_ms, 250);
        assert_eq!(after.idle_ms, 60_000);

        // The same file layer save_settings uses stores and reloads it.
        crate::settings::save_settings_file(&path, &after).expect("save");
        let loaded = crate::settings::load_settings_file(&path);
        assert_eq!(loaded.journal_dir, Some("/tmp/journal".to_string()));
    }
}
