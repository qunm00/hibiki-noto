//! Integration tests for the journal day-file layer, against a temp directory.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

use hibiki_noto_lib::commands::journal::{list_days, read_day, write_atomic, write_day};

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
