//! Structured errors returned by Tauri commands.
//!
//! The frontend matches on `code`, so every error carries a stable,
//! machine-readable code plus a human-readable message.

use serde::Serialize;

/// A command failure with a stable machine-readable code.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CommandError {
    /// Stable identifier the frontend switches on, e.g. `invalid_date`.
    pub code: &'static str,
    /// Message intended for the user; never empty.
    pub message: String,
}

impl CommandError {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

impl From<std::io::Error> for CommandError {
    fn from(error: std::io::Error) -> Self {
        Self::new("io_error", error.to_string())
    }
}
