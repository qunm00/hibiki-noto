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

/// The month folder name for `month` (1–12), e.g. `11-November`. Any other
/// month is rejected with `invalid_date`.
pub fn month_folder_name(month: u8) -> Result<&'static str, CommandError> {
    match month {
        1 => Ok("01-January"),
        2 => Ok("02-February"),
        3 => Ok("03-March"),
        4 => Ok("04-April"),
        5 => Ok("05-May"),
        6 => Ok("06-June"),
        7 => Ok("07-July"),
        8 => Ok("08-August"),
        9 => Ok("09-September"),
        10 => Ok("10-October"),
        11 => Ok("11-November"),
        12 => Ok("12-December"),
        _ => Err(CommandError::new(
            "invalid_date",
            format!("Month out of range: {month}"),
        )),
    }
}

/// Builds the canonical nested day path: `journal/YYYY/MM-MonthName/YYYY-MM-DD.md`.
///
/// The date is validated first, so the slices below are safe ASCII. The result
/// is then checked to stay under `journal_dir` (`path_outside_journal`).
pub fn canonical_day_path(journal_dir: &Path, date: &str) -> Result<PathBuf, CommandError> {
    if !validate_date(date) {
        return Err(CommandError::new(
            "invalid_date",
            format!("Not a day name: {date}"),
        ));
    }
    let year = &date[..4];
    let month: u8 = date[5..7]
        .parse()
        .expect("a validated date has two ASCII month digits");
    let path = journal_dir
        .join(year)
        .join(month_folder_name(month)?)
        .join(format!("{date}.md"));
    if !path.starts_with(journal_dir) {
        return Err(CommandError::new(
            "path_outside_journal",
            "The day path escapes the journal folder",
        ));
    }
    Ok(path)
}

/// Walks the journal tree and returns the path of every regular file whose
/// name is a day file, recursively. Symlinks are never followed: an entry is
/// descended only when `file_type().is_dir()`, which is false for a symlink.
/// A missing root returns an empty vec.
pub fn walk_day_files(journal_dir: &Path) -> Result<Vec<PathBuf>, CommandError> {
    let mut found = Vec::new();
    let mut stack = vec![journal_dir.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let entries = match std::fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
            Err(error) => return Err(error.into()),
        };
        for entry in entries {
            let entry = entry?;
            let file_type = entry.file_type()?;
            if file_type.is_dir() {
                stack.push(entry.path());
            } else if file_type.is_file() && is_day_file(&entry.file_name().to_string_lossy()) {
                found.push(entry.path());
            }
        }
    }
    Ok(found)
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

/// Moves a stray `{date}.md` from anywhere in the tree to its canonical path,
/// so a note that arrived from another machine in a wrong folder is never left
/// behind. Returns true when a file was moved. The canonical file is never a
/// candidate, so a note is never renamed onto itself.
fn adopt_stray_day(journal_dir: &Path, date: &str, canonical: &Path) -> Result<bool, CommandError> {
    let wanted = format!("{date}.md");
    for candidate in walk_day_files(journal_dir)? {
        if candidate == canonical {
            continue;
        }
        if candidate
            .file_name()
            .is_some_and(|n| n.to_string_lossy() == wanted)
        {
            if let Some(parent) = canonical.parent() {
                std::fs::create_dir_all(parent)?;
            }
            std::fs::rename(&candidate, canonical)?;
            return Ok(true);
        }
    }
    Ok(false)
}

/// Reads a day file from its canonical nested path. When that file is missing
/// but a file named exactly `{date}.md` sits elsewhere in the tree, it is moved
/// to the canonical path first (self-heal), then read. A truly missing file is
/// an empty document, not an error.
pub fn read_day(journal_dir: &Path, date: &str) -> Result<String, CommandError> {
    let path = canonical_day_path(journal_dir, date)?;
    match std::fs::read_to_string(&path) {
        Ok(text) => Ok(text),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            if adopt_stray_day(journal_dir, date, &path)? {
                return Ok(std::fs::read_to_string(&path)?);
            }
            Ok(String::new())
        }
        Err(error) => Err(error.into()),
    }
}

/// Creates an empty day file at its canonical path when the day is missing.
/// A stray file for the day is adopted first, so an empty file can never hide a
/// note that arrived from another machine. Returns true when this call created
/// the file, and false when it already existed or was adopted.
pub fn ensure_day(journal_dir: &Path, date: &str) -> Result<bool, CommandError> {
    let path = canonical_day_path(journal_dir, date)?;
    if path.exists() {
        return Ok(false);
    }
    if adopt_stray_day(journal_dir, date, &path)? {
        return Ok(false);
    }
    write_atomic(&path, b"")?;
    Ok(true)
}

/// Writes a day file atomically at its canonical nested path, with the UTF-8
/// content unchanged.
pub fn write_day(journal_dir: &Path, date: &str, content: &str) -> Result<(), CommandError> {
    let path = canonical_day_path(journal_dir, date)?;
    write_atomic(&path, content.as_bytes())
}

/// Lists day names (`YYYY-MM-DD`) that exist in the journal, sorted and
/// deduplicated. Only files named `YYYY-MM-DD.md` count, wherever they sit in
/// the tree; conflict copies and other files are ignored. The date always
/// comes from the file name, never from the folder.
pub fn list_days(journal_dir: &Path) -> Result<Vec<String>, CommandError> {
    let mut days: Vec<String> = walk_day_files(journal_dir)?
        .into_iter()
        .filter_map(|path| {
            path.file_name()
                .map(|name| name.to_string_lossy().into_owned())
                .and_then(|name| name.strip_suffix(".md").map(str::to_string))
        })
        .collect();
    days.sort();
    days.dedup();
    Ok(days)
}

/// Moves every day file to its canonical nested path, idempotently.
///
/// A file whose month is out of range is skipped; a file whose canonical path
/// already exists is left in place (canonical wins). Nothing is deleted.
pub fn normalize_layout(journal_dir: &Path) -> Result<(), CommandError> {
    for entry in walk_day_files(journal_dir)? {
        let Some(name) = entry.file_name().map(|n| n.to_string_lossy().into_owned()) else {
            continue;
        };
        let Some(date) = name.strip_suffix(".md") else {
            continue;
        };
        let Ok(canonical) = canonical_day_path(journal_dir, date) else {
            continue; // out-of-range month, leave it where it is
        };
        if entry == canonical {
            continue;
        }
        if let Some(parent) = canonical.parent() {
            std::fs::create_dir_all(parent)?;
        }
        if canonical.exists() {
            continue; // keep the canonical file, leave the stray
        }
        std::fs::rename(&entry, &canonical)?;
    }
    Ok(())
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
pub fn journal_ensure_day(app: AppHandle, date: String) -> Result<bool, CommandError> {
    let settings = crate::settings::load_settings(&app);
    let journal_dir = resolve_journal_dir(&settings)?;
    ensure_day(&journal_dir, &date)
}

#[tauri::command]
pub fn journal_list_days(app: AppHandle) -> Result<Vec<String>, CommandError> {
    let settings = crate::settings::load_settings(&app);
    let journal_dir = resolve_journal_dir(&settings)?;
    list_days(&journal_dir)
}

#[tauri::command]
pub fn journal_normalize_layout(app: AppHandle) -> Result<(), CommandError> {
    let settings = crate::settings::load_settings(&app);
    let journal_dir = resolve_journal_dir(&settings)?;
    normalize_layout(&journal_dir)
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
    fn month_folder_name_returns_the_padded_name() {
        assert_eq!(month_folder_name(1).unwrap(), "01-January");
        assert_eq!(month_folder_name(11).unwrap(), "11-November");
        assert_eq!(month_folder_name(12).unwrap(), "12-December");
    }

    #[test]
    fn month_folder_name_rejects_out_of_range_months() {
        for bad in [0u8, 13u8, 99u8] {
            let error = month_folder_name(bad).unwrap_err();
            assert_eq!(error.code, "invalid_date");
        }
    }

    #[test]
    fn canonical_day_path_joins_the_nested_path() {
        let dir = Path::new("/tmp/journal");
        assert_eq!(
            canonical_day_path(dir, "2026-11-09").unwrap(),
            dir.join("2026").join("11-November").join("2026-11-09.md")
        );
    }

    #[test]
    fn canonical_day_path_rejects_bad_and_out_of_range_dates() {
        let dir = Path::new("/tmp/journal");
        for bad in [
            "../2026-11-09",
            "2026/11/09",
            "2026-11-9",
            "2026-11-09.md",
            "2026-13-99",
        ] {
            let error = canonical_day_path(dir, bad).unwrap_err();
            assert_eq!(error.code, "invalid_date", "should reject {bad}");
        }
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

    #[test]
    fn walk_day_files_finds_nested_and_misplaced_days() {
        let dir = scratch("walk");
        let canonical = dir.join("2026/11-November/2026-11-09.md");
        let misplaced = dir.join("2025/12-December/2026-11-09.md");
        std::fs::create_dir_all(canonical.parent().unwrap()).unwrap();
        std::fs::create_dir_all(misplaced.parent().unwrap()).unwrap();
        std::fs::write(&canonical, "").unwrap();
        std::fs::write(&misplaced, "").unwrap();

        let mut found = walk_day_files(&dir).unwrap();
        found.sort();
        assert_eq!(found, vec![misplaced, canonical]);
    }

    #[test]
    fn walk_day_files_skips_conflicts_dirs_and_symlinks() {
        let dir = scratch("walk-skip");
        std::fs::write(dir.join("2026-11-09.sync-conflict-20261109-1234.md"), "").unwrap();
        std::fs::write(dir.join("notes.txt"), "").unwrap();
        std::fs::create_dir_all(dir.join("2026-11-10.md")).unwrap(); // directory, not a file
        let outside = scratch("walk-outside");
        std::fs::write(outside.join("2026-11-09.md"), "").unwrap(); // would be found if we followed the link
        std::os::unix::fs::symlink(&outside, dir.join("link")).unwrap();

        let found = walk_day_files(&dir).unwrap();
        assert!(found.is_empty(), "unexpected entries: {found:?}");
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

    #[test]
    fn ensure_day_creates_an_empty_file_and_its_month_folders() {
        let dir = scratch("ensure-create");
        let created = ensure_day(&dir, "2026-11-09").unwrap();

        let path = dir.join("2026").join("11-November").join("2026-11-09.md");
        assert!(created);
        assert_eq!(std::fs::read(&path).unwrap(), Vec::<u8>::new());
        // A second call finds the file and reports that it created nothing.
        assert!(!ensure_day(&dir, "2026-11-09").unwrap());
        assert_eq!(std::fs::read(&path).unwrap(), Vec::<u8>::new());
    }

    #[test]
    fn ensure_day_keeps_an_existing_file_and_its_bytes() {
        let dir = scratch("ensure-existing");
        let path = dir.join("2026").join("11-November").join("2026-11-09.md");
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, "<!-- hibiki: 09:12 -->\nkept\n").unwrap();

        assert!(!ensure_day(&dir, "2026-11-09").unwrap());
        assert_eq!(
            std::fs::read_to_string(&path).unwrap(),
            "<!-- hibiki: 09:12 -->\nkept\n"
        );
    }

    #[test]
    fn ensure_day_adopts_a_stray_day_instead_of_writing_an_empty_one() {
        let dir = scratch("ensure-stray");
        let stray = dir.join("2025").join("12-December").join("2026-11-09.md");
        std::fs::create_dir_all(stray.parent().unwrap()).unwrap();
        std::fs::write(&stray, "from the other machine\n").unwrap();

        assert!(!ensure_day(&dir, "2026-11-09").unwrap());

        let canonical = dir.join("2026").join("11-November").join("2026-11-09.md");
        assert_eq!(
            std::fs::read_to_string(&canonical).unwrap(),
            "from the other machine\n"
        );
        assert!(!stray.exists());
    }

    #[test]
    fn ensure_day_rejects_a_bad_date() {
        let dir = scratch("ensure-bad-date");
        let error = ensure_day(&dir, "../2026-11-09").unwrap_err();
        assert_eq!(error.code, "invalid_date");
    }

    #[test]
    fn read_day_still_adopts_a_stray_day() {
        let dir = scratch("read-stray");
        let stray = dir.join("2025").join("12-December").join("2026-11-09.md");
        std::fs::create_dir_all(stray.parent().unwrap()).unwrap();
        std::fs::write(&stray, "moved on read\n").unwrap();

        assert_eq!(read_day(&dir, "2026-11-09").unwrap(), "moved on read\n");
        assert!(!stray.exists());
    }
}
