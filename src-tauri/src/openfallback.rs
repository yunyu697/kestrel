//! The last result that opened with more rights than the setting promised.
//!
//! With "与双击一致" selected, an elevated Kestrel hands the open to a
//! medium-integrity helper instead of calling `ShellExecute` itself. If the
//! helper cannot be started, the fallback still opens the result — but with
//! Kestrel's own (administrator) token, which is exactly the behaviour the
//! setting exists to prevent, and it does so without a UAC prompt.
//!
//! At that moment there is no window to complain in: the launcher hides
//! itself before the shell hand-off. So the failure is recorded here and the
//! settings window reports it afterwards. The record is a single entry
//! (the most recent one), survives restarts, and stays until the user
//! dismisses it — an event that is only ever visible after the fact must not
//! also expire on its own.

use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenFallback {
    /// Full path of the target that ended up running elevated.
    pub path: String,
    /// File name, carried separately so the settings row does not have to
    /// split a path on the UI side.
    pub name: String,
    /// Unix milliseconds; the settings window formats it locally.
    pub ts: u64,
    /// `open` for a document/result hand-off, `run` for a program launch.
    pub kind: String,
}

fn store_path() -> Option<std::path::PathBuf> {
    let dir = std::env::var("LOCALAPPDATA").ok()?;
    Some(
        std::path::PathBuf::from(dir)
            .join("Kestrel")
            .join("open-fallback.json"),
    )
}

fn slot() -> &'static Mutex<Option<OpenFallback>> {
    static SLOT: OnceLock<Mutex<Option<OpenFallback>>> = OnceLock::new();
    SLOT.get_or_init(|| {
        let loaded = store_path()
            .and_then(|p| std::fs::read(p).ok())
            .and_then(|raw| serde_json::from_slice::<OpenFallback>(&raw).ok())
            // A record from a much older build may not deserialize; a missing
            // warning is better than a crash on startup.
            .filter(|r| !r.path.is_empty());
        Mutex::new(loaded)
    })
}

fn persist(record: Option<&OpenFallback>) {
    let Some(path) = store_path() else { return };
    match record {
        Some(r) => {
            if let Some(dir) = path.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            if let Ok(raw) = serde_json::to_vec(r) {
                let _ = std::fs::write(path, raw);
            }
        }
        // Dismissing must not leave the old file behind to be re-read after
        // the next restart.
        None => {
            let _ = std::fs::remove_file(path);
        }
    }
}

/// Record one failed downgrade and persist it. Replaces the previous entry:
/// the settings row shows the most recent event, and a second failure before
/// the user looks carries the same message as the first.
pub fn record(path: &str, kind: &str) {
    let name = std::path::Path::new(path)
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| path.to_string());
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let entry = OpenFallback {
        path: path.to_string(),
        name,
        ts,
        kind: kind.to_string(),
    };
    *slot().lock() = Some(entry.clone());
    persist(Some(&entry));
    crate::debug_log::qs_log(&format!(
        "open: recorded failed downgrade (kind={kind}) for {}",
        entry.path
    ));
}

pub fn current() -> Option<OpenFallback> {
    slot().lock().clone()
}

pub fn clear() {
    *slot().lock() = None;
    persist(None);
}
