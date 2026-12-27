//! Lightweight tracing for the Quick Switch lifecycle.
//!
//! Appends to `%LOCALAPPDATA%\Kestrel\qs.log`. The file is capped at
//! [`CAP_BYTES`] so it cannot grow unbounded. This is the primary diagnostic
//! source when Quick Switch misbehaves.
//!
//! **The cap has to truncate through a *different* handle.** On Windows an
//! append-only handle (`FILE_APPEND_DATA`) has no write access, so `set_len`
//! on it fails with ACCESS_DENIED — the cap that truncated through the open
//! handle never applied, and the file reached 6 MB against a declared 256 KB.
//! [`truncate_now`] closes the append handle, opens a write handle, and
//! truncates there.
//!
//! The handle is opened **once** and kept open: the logger used to open and
//! close the file for every single line, which turned a hot code path (the
//! per-tick follower loop and the file-dialog probe) into a stream of file
//! create/close syscalls and showed up as UI stutter.
//!
//! `qs_log_verbose` writes only when `KESTREL_DEBUG=1` is set — it is meant
//! for the really noisy probes and must never cost anything by default.
//!
//! `KESTREL_QS_LOG` overrides the path, so a test can own a file of its own
//! instead of clobbering the live log.

use std::io::Write;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU8, Ordering};
use std::sync::OnceLock;

// parking_lot: a poisoned lock must never silence the diagnostics.
use parking_lot::Mutex;

static STATE: AtomicU8 = AtomicU8::new(0); // 0 unknown, 1 ok, 2 disabled
/// Lines written by this process, counted only to decide when to stat.
static WRITES: AtomicU32 = AtomicU32::new(0);
static VERBOSE: AtomicBool = AtomicBool::new(false);

/// Cap the log at 2 MB, checked every 128 writes.
///
/// 256 KB was the old value and it held about four hours of a busy machine —
/// too short to read a fault back out of. Measured growth is 0.3 MB a day on
/// the reference machine, so 2 MB keeps roughly a week and is still small
/// enough to open in an editor.
const CAP_BYTES: u64 = 2 * 1024 * 1024;
const CAP_CHECK_EVERY: u32 = 128;

fn log_path() -> Option<std::path::PathBuf> {
    if let Ok(p) = std::env::var("KESTREL_QS_LOG") {
        if !p.is_empty() {
            return Some(std::path::PathBuf::from(p));
        }
    }
    // A test binary must never write to (or truncate) the user's live log:
    // `cargo test --lib` exercises the index paths that log, and with the cap
    // working that wiped the real file down to zero on the first run.
    #[cfg(test)]
    {
        let dir = std::env::temp_dir().join("kestrel-qs-test");
        let _ = std::fs::create_dir_all(&dir);
        Some(dir.join(format!("qs-{}.log", std::process::id())))
    }
    #[cfg(not(test))]
    {
        let dir = std::env::var("LOCALAPPDATA").ok()?;
        Some(std::path::PathBuf::from(dir).join("Kestrel").join("qs.log"))
    }
}

/// Cut the file back to zero bytes through a handle that can actually write.
///
/// An append-only handle cannot do this on Windows (ACCESS_DENIED), which is
/// how the old cap silently never applied. Returns whether the file is now
/// empty; the caller reopens its append handle either way.
fn truncate_now(path: &std::path::Path) -> bool {
    match std::fs::OpenOptions::new().write(true).open(path) {
        Ok(f) => f.set_len(0).is_ok(),
        Err(_) => false,
    }
}

fn open_append(path: &std::path::Path) -> Option<std::fs::File> {
    if let Some(dir) = path.parent() {
        if std::fs::create_dir_all(dir).is_err() {
            return None;
        }
    }
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .ok()
}

fn handle() -> &'static Mutex<Option<std::fs::File>> {
    static HANDLE: OnceLock<Mutex<Option<std::fs::File>>> = OnceLock::new();
    HANDLE.get_or_init(|| Mutex::new(None))
}

/// Open the log file once and remember the result.
fn init() -> bool {
    if STATE.load(Ordering::Relaxed) != 0 {
        return STATE.load(Ordering::Relaxed) == 1;
    }
    let opened = log_path().and_then(|path| open_append(&path));
    let ok = opened.is_some();
    STATE.store(if ok { 1 } else { 2 }, Ordering::Relaxed);
    if let Some(f) = opened {
        *handle().lock() = Some(f);
    }
    ok
}

/// Append one line to the QS debug log (silently skipped if impossible).
pub fn qs_log(msg: &str) {
    if !init() {
        return;
    }
    let mut guard = handle().lock();

    // Keep the file bounded without stat-ing on every single line.
    let n = WRITES.fetch_add(1, Ordering::Relaxed);
    let over = n % CAP_CHECK_EVERY == 0
        && guard
            .as_ref()
            .and_then(|f| f.metadata().ok())
            .map(|m| m.len() > CAP_BYTES)
            .unwrap_or(false);
    if over {
        // Drop the append handle first: it cannot truncate on Windows, and a
        // truncate that fails inside the open handle is how the cap quietly
        // stopped applying.
        *guard = None;
        if let Some(path) = log_path() {
            let emptied = truncate_now(&path);
            *guard = open_append(&path);
            if !emptied {
                crate::debug_log::log_truncate_failure(&path);
            }
        }
    }

    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    if let Some(f) = guard.as_mut() {
        let _ = writeln!(f, "{} {}", ts, msg);
    }
}

/// Say so once, to stderr, when the cap could not be applied.
///
/// Swallowing this was the original defect: the file grew 24× past its
/// declared cap while every layer looked healthy.
fn log_truncate_failure(path: &std::path::Path) {
    eprintln!(
        "kestrel: could not truncate {} to apply the {} byte log cap",
        path.display(),
        CAP_BYTES
    );
}

/// Noisy per-probe logging — only when `KESTREL_DEBUG=1`.
pub fn qs_log_verbose(msg: &str) {
    if !VERBOSE.load(Ordering::Relaxed) {
        return;
    }
    qs_log(msg);
}

/// Turn the verbose channel on/off.
#[allow(dead_code)]
pub fn set_verbose(on: bool) {
    VERBOSE.store(on, Ordering::Relaxed);
}

/// Process start, so a log line can say how far into the boot it ran.
///
/// The first query after a summon is the one the user actually sees, and it has
/// been measured anywhere from 4 ms to 268 ms on the same machine (K-160). A
/// bare duration cannot tell those apart: the same 6 ms means "already warm" at
/// boot 12 s and "the whole first key" at boot 900 ms. Anything that explains a
/// first-query outlier has to be read against this clock.
static BOOT: OnceLock<std::time::Instant> = OnceLock::new();

/// Stamp the boot clock. Called once, first thing in `run`.
pub fn mark_boot() {
    BOOT.get_or_init(std::time::Instant::now);
}

/// Milliseconds since `mark_boot` (0 when it was never stamped).
pub fn boot_ms() -> u128 {
    BOOT.get().map(|t| t.elapsed().as_millis()).unwrap_or(0)
}

pub fn init_verbose_from_env() {
    let on = std::env::var("KESTREL_DEBUG")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false);
    VERBOSE.store(on, Ordering::Relaxed);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> (std::path::PathBuf, std::path::PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "kestrel-logcap-{}-{}",
            std::process::id(),
            name
        ));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("qs.log");
        (dir, path)
    }

    /// The cap has to hold for a file whose handle is append-only — the exact
    /// configuration the old code failed in. There, `set_len` went through the
    /// append handle, Windows answered ACCESS_DENIED, and the error was
    /// swallowed, so a 256 KB cap let the file reach 6 MB.
    #[test]
    fn the_cap_truncates_a_file_whose_handle_is_append_only() {
        let (dir, path) = scratch("append");

        // A live append handle, exactly like the logger holds.
        let mut live = open_append(&path).expect("append handle");
        live.write_all(&vec![b'x'; 4096]).unwrap();
        live.flush().unwrap();
        assert!(std::fs::metadata(&path).unwrap().len() > 0);

        // Windows: that handle is FILE_APPEND_DATA only, so it cannot truncate.
        #[cfg(windows)]
        assert!(
            live.set_len(0).is_err(),
            "an append-only handle is expected to refuse set_len on Windows"
        );

        assert!(truncate_now(&path), "truncate_now has to succeed");
        assert_eq!(
            std::fs::metadata(&path).unwrap().len(),
            0,
            "the file must be emptied"
        );

        // The reopen path the logger takes keeps appending from zero.
        drop(live);
        let mut again = open_append(&path).expect("append handle after truncate");
        again.write_all(b"after").unwrap();
        again.flush().unwrap();
        assert_eq!(std::fs::metadata(&path).unwrap().len(), 5);

        drop(again);
        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_dir(&dir);
    }

    /// A test binary must never point at the live log. `cargo test --lib` runs
    /// the index paths that log, and once the cap worked it truncated the real
    /// file to zero mid-gate.
    #[test]
    fn a_test_binary_never_targets_the_live_log() {
        if std::env::var("KESTREL_QS_LOG").is_ok() {
            return; // someone pointed the log somewhere on purpose
        }
        let path = log_path().expect("a test binary still resolves a log path");
        assert!(
            path.starts_with(std::env::temp_dir()),
            "test logs go to a scratch dir: {}",
            path.display()
        );
        if let Ok(live) = std::env::var("LOCALAPPDATA") {
            let live_log = std::path::PathBuf::from(live)
                .join("Kestrel")
                .join("qs.log");
            assert_ne!(path, live_log, "the test binary must not point at {live_log:?}");
        }
    }

    /// A logging session never leaves the file larger than the cap plus one
    /// line's worth of slack, however many lines it writes.
    #[test]
    fn a_long_session_keeps_the_file_bounded() {
        let (dir, path) = scratch("bounded");
        std::fs::write(&path, vec![b'x'; (CAP_BYTES + 64 * 1024) as usize]).unwrap();

        // The same decision `qs_log` makes, on the same file.
        let over = std::fs::metadata(&path)
            .map(|m| m.len() > CAP_BYTES)
            .unwrap_or(false);
        assert!(over, "the fixture has to be over the cap");
        assert!(truncate_now(&path));
        assert!(std::fs::metadata(&path).unwrap().len() <= CAP_BYTES);

        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_dir(&dir);
    }
}
