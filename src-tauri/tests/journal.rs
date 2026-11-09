//! Integration tests for the journal day-file layer, against a temp directory.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

use hibiki_noto_lib::commands::journal::{
    list_days, normalize_layout, read_day, write_atomic, write_day,
};

/// Minimal scratch directory; avoids pulling in a dev-dependency.
struct TempDir(PathBuf);

impl TempDir {
    fn new(tag: &str) -> Self {
        static COUNTER: AtomicU32 = AtomicU32::new(0);
        let n = COUNTER.fetch_add(1, Ordering::SeqCst);
        let dir =
            std::env::temp_dir().join(format!("hibiki-journal-{tag}-{}-{n}", std::process::id()));
        fs::create_dir_all(&dir).expect("create temp dir");
        Self(dir)
    }

    fn path(&self) -> &Path {
        &self.0
    }

    fn child(&self, name: &str) -> PathBuf {
        self.0.join(name)
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn write_atomic_writes_bytes() {
    let dir = TempDir::new("write");
    let target = dir.child("2026-11-09.md");

    write_atomic(&target, b"# Day\n").expect("write");

    assert_eq!(fs::read(&target).expect("read back"), b"# Day\n");
}

#[test]
fn write_atomic_replaces_an_existing_file_and_leaves_no_temp() {
    let dir = TempDir::new("replace");
    let target = dir.child("2026-11-09.md");
    fs::write(&target, "old contents").expect("seed file");

    write_atomic(&target, b"new contents").expect("write");

    assert_eq!(
        fs::read_to_string(&target).expect("read back"),
        "new contents"
    );
    let leftovers: Vec<String> = fs::read_dir(dir.path())
        .expect("read dir")
        .map(|entry| {
            entry
                .expect("entry")
                .file_name()
                .to_string_lossy()
                .into_owned()
        })
        .filter(|name| name != "2026-11-09.md")
        .collect();
    assert!(leftovers.is_empty(), "unexpected leftovers: {leftovers:?}");
}

#[test]
fn write_day_then_read_day_round_trips() {
    let dir = TempDir::new("round-trip");
    let content = "<!-- hibiki: 09:14 -->\n# Day\n\nText\n";

    write_day(dir.path(), "2026-11-09", content).expect("write");
    assert_eq!(read_day(dir.path(), "2026-11-09").expect("read"), content);
}

#[test]
fn read_day_on_a_missing_file_returns_empty() {
    let dir = TempDir::new("missing");
    assert_eq!(read_day(dir.path(), "2026-11-09").expect("read"), "");
}

#[test]
fn list_days_returns_only_day_files_sorted() {
    let dir = TempDir::new("list");
    fs::write(dir.child("2026-11-10.md"), "").expect("seed");
    fs::write(dir.child("2026-11-09.md"), "").expect("seed");
    fs::write(dir.child("2026-11-09.sync-conflict-20261109-1234.md"), "").expect("seed");
    fs::write(dir.child("notes.txt"), "").expect("seed");

    let days = list_days(dir.path()).expect("list");
    assert_eq!(
        days,
        vec!["2026-11-09".to_string(), "2026-11-10".to_string()]
    );
}

#[test]
fn list_days_finds_nested_and_misplaced_files_sorted_and_deduped() {
    let dir = TempDir::new("list-nested");
    fs::create_dir_all(dir.child("2026/11-November")).expect("mkdir");
    fs::create_dir_all(dir.child("2025/12-December")).expect("mkdir");
    fs::create_dir_all(dir.child("2026/10-October")).expect("mkdir");
    fs::write(dir.child("2026/11-November/2026-11-10.md"), "").expect("seed");
    fs::write(dir.child("2025/12-December/2026-11-09.md"), "").expect("seed");
    // A duplicate date in a second folder must collapse to one entry.
    fs::write(dir.child("2026/10-October/2026-11-09.md"), "").expect("seed");
    fs::write(dir.child("2026-11-09.sync-conflict-20261109-1234.md"), "").expect("seed");

    let days = list_days(dir.path()).expect("list");
    assert_eq!(
        days,
        vec!["2026-11-09".to_string(), "2026-11-10".to_string()]
    );
}

#[test]
fn read_day_rejects_a_traversal_date() {
    let dir = TempDir::new("traversal-read");
    let error = read_day(dir.path(), "../2026-11-09").unwrap_err();
    assert_eq!(error.code, "invalid_date");
}

#[test]
fn write_day_rejects_a_traversal_date() {
    let dir = TempDir::new("traversal-write");
    let error = write_day(dir.path(), "2026/11/09", "nope").unwrap_err();
    assert_eq!(error.code, "invalid_date");
}

#[test]
fn write_day_places_the_file_at_the_nested_path() {
    let dir = TempDir::new("write-nested");
    write_day(dir.path(), "2026-11-09", "# Day\n").expect("write");

    let nested = dir.child("2026/11-November/2026-11-09.md");
    assert_eq!(fs::read_to_string(&nested).expect("read"), "# Day\n");
    assert!(
        !dir.child("2026-11-09.md").exists(),
        "flat file must not exist"
    );
}

#[test]
fn read_day_self_heals_a_misplaced_note_before_reading() {
    let dir = TempDir::new("read-heal");
    let wrong = dir.child("2025/10-October/2026-11-09.md");
    fs::create_dir_all(wrong.parent().unwrap()).expect("mkdir");
    fs::write(&wrong, "# Moved\n").expect("seed");

    assert_eq!(
        read_day(dir.path(), "2026-11-09").expect("read"),
        "# Moved\n"
    );
    let canonical = dir.child("2026/11-November/2026-11-09.md");
    assert!(canonical.exists(), "note must be at the canonical path now");
    assert!(!wrong.exists(), "the misplaced path must be gone");
}

#[test]
fn normalize_layout_migrates_flat_and_repairs_misplaced_notes() {
    let dir = TempDir::new("normalize");
    fs::write(dir.child("2026-11-09.md"), "flat").expect("seed");
    let wrong = dir.child("2025/10-October/2026-11-10.md");
    fs::create_dir_all(wrong.parent().unwrap()).expect("mkdir");
    fs::write(&wrong, "misplaced").expect("seed");

    normalize_layout(dir.path()).expect("normalize");

    assert_eq!(
        fs::read_to_string(dir.child("2026/11-November/2026-11-09.md")).expect("read"),
        "flat"
    );
    assert_eq!(
        fs::read_to_string(dir.child("2026/11-November/2026-11-10.md")).expect("read"),
        "misplaced"
    );
    assert!(
        !dir.child("2026-11-09.md").exists(),
        "flat source must be gone"
    );
    assert!(!wrong.exists(), "misplaced source must be gone");
}

#[test]
fn normalize_layout_is_idempotent() {
    let dir = TempDir::new("normalize-idem");
    fs::create_dir_all(dir.child("2026/11-November")).expect("mkdir");
    fs::write(dir.child("2026/11-November/2026-11-09.md"), "ok").expect("seed");

    normalize_layout(dir.path()).expect("first");
    normalize_layout(dir.path()).expect("second");
    assert_eq!(
        fs::read_to_string(dir.child("2026/11-November/2026-11-09.md")).expect("read"),
        "ok"
    );
}

#[test]
fn normalize_layout_keeps_the_canonical_file_on_collision() {
    let dir = TempDir::new("normalize-collide");
    let canonical = dir.child("2026/11-November/2026-11-09.md");
    fs::create_dir_all(canonical.parent().unwrap()).expect("mkdir");
    fs::write(&canonical, "canonical").expect("seed");
    let stray = dir.child("2025/2026-11-09.md");
    fs::create_dir_all(stray.parent().unwrap()).expect("mkdir");
    fs::write(&stray, "stray").expect("seed");

    normalize_layout(dir.path()).expect("normalize");

    assert_eq!(fs::read_to_string(&canonical).expect("read"), "canonical");
    assert_eq!(fs::read_to_string(&stray).expect("read"), "stray");
}

#[test]
fn normalize_layout_skips_an_out_of_range_month_without_aborting() {
    let dir = TempDir::new("normalize-badmonth");
    let bad = dir.child("2026-13-99.md");
    fs::write(&bad, "odd").expect("seed");
    fs::write(dir.child("2026-11-09.md"), "good").expect("seed");

    normalize_layout(dir.path()).expect("normalize must not fail");

    assert!(bad.exists(), "the out-of-range note must be left in place");
    assert!(dir.child("2026/11-November/2026-11-09.md").exists());
}
