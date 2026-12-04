//! In-app update: fetch the release installer and run it.
//!
//! The download happens on the Rust side (WinHTTP) for the same reasons the
//! update check does: the webview's content security policy can block
//! cross-origin requests and Chromium ignores the proxy environment
//! variables a lot of users rely on.
//!
//! Progress is pushed to the UI through the `update://progress` event so the
//! frontend can show a live bar instead of an indefinite spinner.

use crate::commands::net;
use crate::state::AppState;
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::{AppHandle, Emitter, State};

/// Cancellation flags of the running downloads, keyed by job id.
fn jobs() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    static JOBS: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();
    JOBS.get_or_init(|| Mutex::new(HashMap::new()))
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgress {
    pub id: String,
    pub received: u64,
    pub total: u64,
    /// "downloading" | "done" | "error" | "canceled"
    pub status: String,
    /// Final file path — only set when the download succeeded.
    pub path: String,
    pub error: String,
    pub ms: u64,
}

/// Where installers that are about to be installed right away are kept.
///
/// This is a private folder: those files are a means to an end, not something
/// the user asked to keep.
pub fn update_dir() -> PathBuf {
    dirs::data_local_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("Kestrel")
        .join("updates")
}

/// The user's real Downloads folder, honouring a relocation made through
/// Explorer's folder properties (known-folder redirection), not a hard-coded
/// `%USERPROFILE%\Downloads`.
pub fn downloads_dir() -> Option<PathBuf> {
    dirs::download_dir().or_else(|| dirs::home_dir().map(|h| h.join("Downloads")))
}

/// Pick the folder for a download. `mode` is "download" (the user pressed
/// "仅下载" and expects the installer to land in Downloads) or "install"
/// (the file is consumed immediately by the install helper).
fn dest_dir(mode: &str) -> PathBuf {
    if mode == "download" {
        if let Some(dir) = downloads_dir() {
            return dir;
        }
    }
    update_dir()
}

/// Never overwrite a file the user already has in Downloads. A second
/// "仅下载" of the same release becomes `Kestrel_1.2.13_x64 (1).msi`.
fn unique_path(path: PathBuf) -> PathBuf {
    if !path.exists() {
        return path;
    }
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "kestrel-update".into());
    let ext = path
        .extension()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    for n in 1..100 {
        let name = if ext.is_empty() {
            format!("{stem} ({n})")
        } else {
            format!("{stem} ({n}).{ext}")
        };
        let candidate = path.with_file_name(name);
        if !candidate.exists() {
            return candidate;
        }
    }
    path
}

/// Keep only the file name: a caller must never be able to write outside the
/// download folder.
fn safe_name(name: &str) -> String {
    let base = name.rsplit(['/', '\\']).next().unwrap_or(name);
    let cleaned: String = base
        .chars()
        .filter(|c| !matches!(c, ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\0'))
        .collect();
    let cleaned = cleaned.trim().trim_start_matches('.').to_string();
    if cleaned.is_empty() {
        "kestrel-update.bin".to_string()
    } else {
        cleaned
    }
}

/// Drop the installers of older versions from our private update folder.
/// Only one update is ever relevant, and the folder would otherwise grow with
/// every release.
///
/// Two things keep this harmless: it is never called on the user's Downloads
/// folder, and it only removes files we produced ourselves (the `Kestrel_`
/// prefix). Deleting every .exe/.msi/.zip in a shared folder would destroy
/// somebody else's downloads.
fn prune_old_installers(dir: &Path, keep: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path == keep {
            continue;
        }
        let Some(name) = path.file_name().map(|n| n.to_string_lossy().into_owned()) else {
            continue;
        };
        let lower = name.to_ascii_lowercase();
        if (lower.starts_with("kestrel_") || lower.starts_with("kestrel-"))
            && (lower.ends_with(".msi") || lower.ends_with(".exe") || lower.ends_with(".zip"))
        {
            let _ = std::fs::remove_file(&path);
        }
    }
}

/// Start downloading an installer in the background.
///
/// `mode` is "install" (the file is handed to the installer as soon as it is
/// ready) or "download" (the user wants to keep it — save to the real
/// Downloads folder). Returns a job id; progress arrives through the
/// `update://progress` event.
#[tauri::command]
pub fn update_download(
    app: AppHandle,
    url: String,
    file_name: String,
    mode: Option<String>,
) -> String {
    let id = format!("u{}", crate::commands::now_ms());
    let cancel = Arc::new(AtomicBool::new(false));
    jobs().lock().unwrap().insert(id.clone(), cancel.clone());

    let mode = mode.unwrap_or_else(|| "install".into());
    let keep_file = mode == "download";
    let dir = dest_dir(&mode);
    if std::fs::create_dir_all(&dir).is_err() {
        jobs().lock().unwrap().remove(&id);
        let _ = app.emit(
            "update://progress",
            UpdateProgress {
                id: id.clone(),
                received: 0,
                total: 0,
                status: "error".into(),
                path: String::new(),
                error: "无法创建下载目录".into(),
                ms: 0,
            },
        );
        return id;
    }
    let dest = unique_path(dir.join(safe_name(&file_name)));

    let thread_id = id.clone();
    let thread_cancel = cancel.clone();
    let thread_dest = dest.clone();
    let thread_keep = keep_file;
    std::thread::spawn(move || {
        let started = std::time::Instant::now();
        let emit =
            |app: &AppHandle, status: &str, received: u64, total: u64, path: &str, error: &str| {
                let _ = app.emit(
                    "update://progress",
                    UpdateProgress {
                        id: thread_id.clone(),
                        received,
                        total,
                        status: status.to_string(),
                        path: path.to_string(),
                        error: error.to_string(),
                        ms: started.elapsed().as_millis() as u64,
                    },
                );
            };

        let result = net::download_to_file(&url, &thread_dest, 180_000, |received, total| {
            if thread_cancel.load(Ordering::Relaxed) {
                return false;
            }
            emit(&app, "downloading", received, total, "", "");
            true
        });

        match result {
            Ok(n) => {
                // Only the private update folder is ours to clean. The user's
                // Downloads folder may contain anything — never prune it.
                if !thread_keep {
                    prune_old_installers(&dir, &thread_dest);
                }
                emit(&app, "done", n, n, &thread_dest.to_string_lossy(), "");
            }
            Err(e) => {
                let canceled = thread_cancel.load(Ordering::Relaxed);
                let _ = std::fs::remove_file(&thread_dest);
                if canceled {
                    emit(&app, "canceled", 0, 0, "", "");
                } else {
                    emit(&app, "error", 0, 0, "", &e);
                }
            }
        }
        jobs().lock().unwrap().remove(&thread_id);
    });

    id
}

/// Stop a running download.
#[tauri::command]
pub fn update_cancel(id: String) -> bool {
    if let Some(flag) = jobs().lock().unwrap().get(&id) {
        flag.store(true, Ordering::Relaxed);
        return true;
    }
    false
}

/// Hand the downloaded installer over to a detached helper that waits for
/// this process to exit and then runs it.
#[tauri::command]
pub fn update_install(_state: tauri::State<'_, Arc<crate::state::AppState>>, path: String) -> bool {
    let path = path.trim();
    if path.is_empty() {
        return false;
    }
    // The desktop is left alone: the installer only creates an icon when its
    // own box was ticked, and a silent update skips that page entirely.
    crate::install::spawn_helper(path)
}

/// Show a downloaded installer in Explorer.
#[tauri::command]
pub fn update_reveal(state: State<'_, Arc<AppState>>, path: String) -> bool {
    if path.trim().is_empty() {
        return false;
    }
    crate::win::monitor::note_explorer_target(state.inner(), path.trim());
    crate::win::shell::reveal(path.trim())
}

/// How this copy was installed: "perMachine" (MSI, Program Files) or
/// "currentUser" (NSIS, AppData). The updater uses it to pick the installer
/// that replaces *this* installation instead of adding a second one.
///
/// "unknown" is a real answer, not a failure to care: the front end turns it
/// into "offer the release page" rather than guessing an installer. Guessing
/// is what left duplicate copies behind, so an unreadable path must not
/// silently become "perMachine".
#[tauri::command]
pub fn install_mode() -> String {
    let Ok(exe) = std::env::current_exe() else {
        return UNKNOWN.into();
    };
    let local = dirs::data_local_dir()
        .map(|d| d.to_string_lossy().into_owned())
        .unwrap_or_default();
    classify_install_mode(&exe.to_string_lossy(), &local).into()
}

const UNKNOWN: &str = "unknown";

/// Split from `install_mode` so the decision is testable without controlling
/// the test binary's own location.
fn classify_install_mode(exe: &str, local_app_data: &str) -> &'static str {
    let path = exe.to_ascii_lowercase();
    let local = local_app_data.trim().to_ascii_lowercase();
    if local.is_empty() || path.is_empty() {
        // Without a home directory there is no way to prove this is a per-user
        // copy; claiming perMachine would be the duplicate-install bug again.
        return UNKNOWN;
    }
    if path.starts_with(&local) {
        "currentUser"
    } else if path.contains("\\program files") {
        "perMachine"
    } else {
        // Portable zip, a dev build under target\release, or an unusual
        // location: replacing it with either installer would be wrong, so the
        // release page is the honest answer.
        UNKNOWN
    }
}

#[cfg(test)]
mod tests {
    use super::{
        classify_install_mode, dest_dir, downloads_dir, safe_name, unique_path, update_dir,
    };
    use std::path::PathBuf;

    fn scratch(tag: &str) -> PathBuf {
        let p =
            std::env::temp_dir().join(format!("kestrel-update-test-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(&p).unwrap();
        p
    }

    #[test]
    fn keeps_a_plain_file_name() {
        assert_eq!(
            safe_name("Kestrel_1.2.4_x64_zh-CN.msi"),
            "Kestrel_1.2.4_x64_zh-CN.msi"
        );
    }

    #[test]
    fn strips_directories() {
        assert_eq!(safe_name("C:\\evil\\payload.msi"), "payload.msi");
        assert_eq!(safe_name("../../etc/passwd"), "passwd");
    }

    #[test]
    fn strips_reserved_characters() {
        assert_eq!(safe_name("a:b*c?d\"e<f>g|h.msi"), "abcdefgh.msi");
    }

    #[test]
    fn falls_back_when_nothing_is_left() {
        assert_eq!(safe_name(""), "kestrel-update.bin");
        assert_eq!(safe_name("..."), "kestrel-update.bin");
    }

    #[test]
    fn download_only_uses_the_users_downloads_folder() {
        let expected = downloads_dir().expect("Windows always has a Downloads folder");
        assert_eq!(dest_dir("download"), expected);
        assert!(expected
            .to_string_lossy()
            .to_ascii_lowercase()
            .contains("download"));
        assert_ne!(dest_dir("download"), update_dir());
    }

    #[test]
    fn install_mode_uses_the_private_folder() {
        assert_eq!(dest_dir("install"), update_dir());
        assert_eq!(dest_dir(""), update_dir());
    }

    /// The mapper must never invent an install mode: each wrong answer below
    /// would hand the user an installer that lays down a second copy.
    #[test]
    fn install_mode_classification_is_exact() {
        let local = r"C:\Users\someone\AppData\Local";
        assert_eq!(
            classify_install_mode(r"C:\Users\someone\AppData\Local\Kestrel\kestrel.exe", local),
            "currentUser"
        );
        // Case and spelling of the drive must not matter.
        assert_eq!(
            classify_install_mode(r"c:\users\someone\appdata\local\kestrel\kestrel.exe", local),
            "currentUser"
        );
        assert_eq!(
            classify_install_mode(r"C:\Program Files\Kestrel\kestrel.exe", local),
            "perMachine"
        );
        assert_eq!(
            classify_install_mode(r"C:\Program Files (x86)\Kestrel\kestrel.exe", local),
            "perMachine"
        );
        // Portable zip and dev builds land outside both roots: the release
        // page is the only correct offer, so these must stay unknown.
        assert_eq!(
            classify_install_mode(r"D:\Tools\Kestrel\kestrel.exe", local),
            "unknown"
        );
        assert_eq!(
            classify_install_mode(
                r"C:\Projects\kestrel\src-tauri\target\release\kestrel.exe",
                local
            ),
            "unknown"
        );
        // No home directory means nothing can be proven.
        assert_eq!(
            classify_install_mode(r"C:\Program Files\Kestrel\kestrel.exe", ""),
            "unknown"
        );
        assert_eq!(classify_install_mode("", local), "unknown");
    }

    #[test]
    fn repeated_downloads_do_not_overwrite_each_other() {
        let dir = scratch("repeat");
        let first = dir.join("Kestrel_1.2.13_x64.msi");
        std::fs::write(&first, b"first").unwrap();
        let second = unique_path(first.clone());
        assert_eq!(second, dir.join("Kestrel_1.2.13_x64 (1).msi"));
        assert_eq!(std::fs::read(&first).unwrap(), b"first", "original kept");
        std::fs::write(&second, b"second").unwrap();
        let third = unique_path(first.clone());
        assert_eq!(third, dir.join("Kestrel_1.2.13_x64 (2).msi"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_fresh_path_is_used_unchanged() {
        let dir = scratch("fresh");
        let p = dir.join("new.msi");
        assert_eq!(unique_path(p.clone()), p);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
