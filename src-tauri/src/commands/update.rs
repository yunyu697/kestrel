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

/// How long one hand-over blocks another.
///
/// Long enough to cover the quit that follows it, short enough that a retry
/// after a dismissed UAC prompt still works: the installer never ran in that
/// case, and refusing forever would leave the update permanently stuck.
const HANDOVER_HOLDS_FOR: std::time::Duration = std::time::Duration::from_secs(10);

/// The installer handed over last, and when.
static HANDED_OVER: Mutex<Option<(String, std::time::Instant)>> = Mutex::new(None);

/// Is this hand-over a duplicate of one that just happened?
///
/// Split out so the rule is a test: `None` (nothing handed over yet) is not a
/// duplicate, anything inside the window is, and an older hand-over is not —
/// that is what makes "UAC dismissed, press 立即安装 again" work.
fn handover_is_recent(last: Option<std::time::Duration>) -> bool {
    matches!(last, Some(elapsed) if elapsed < HANDOVER_HOLDS_FOR)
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
    /// "install" (private folder, the installer runs on arrival) or "download"
    /// (the user's Downloads folder, kept for later).
    ///
    /// Carried on every event and not kept in the panel, so a panel that
    /// attaches late — the launcher re-shown, the Quick Switch window, the
    /// settings page — knows what the running transfer is for.
    pub mode: String,
    /// The installer has been handed to the helper and this process is on its
    /// way out. Every window shows 「正在安装」 off this flag instead of each
    /// one guessing from its own click history.
    pub handover: bool,
}

/// The job every window should render, or `None` when this process has not
/// started one.
///
/// The event alone is not enough: it only reaches the windows that were
/// listening at that instant. The launcher gets hidden and shown again, Quick
/// Switch is a second webview, the settings page a third — each can mount with
/// no idea of what it missed, which is how a running download used to vanish
/// from the screen. Keeping the last published state here means any of them can
/// ask instead of guessing, and all three read the same numbers.
static CURRENT: Mutex<Option<UpdateProgress>> = Mutex::new(None);

/// Record a state, then tell every window about it.
fn publish(app: &AppHandle, state: UpdateProgress) {
    *CURRENT.lock().unwrap() = Some(state.clone());
    let _ = app.emit("update://progress", state);
}

/// Tell every window about a state that must not be remembered.
///
/// Used when a job is dropped: `CURRENT` is already empty, so an incoming
/// `update_state` answers "nothing", and the event is what makes the panels
/// that are already showing the finished card let go of it.
fn broadcast(app: &AppHandle, state: UpdateProgress) {
    let _ = app.emit("update://progress", state);
}

/// What the update job is doing right now, for a panel that just mounted.
#[tauri::command]
pub fn update_state() -> Option<UpdateProgress> {
    CURRENT.lock().unwrap().clone()
}

/// Forget a finished job, so dismissing the banner also stops the card from
/// coming back on the next show. A running transfer is never forgotten: it is
/// still writing a file.
///
/// The clearing is announced: otherwise the window that pressed ✕ would forget
/// while the other one kept a 「下载完成」 card on screen until it was reloaded.
#[tauri::command]
pub fn update_dismiss(app: AppHandle) -> bool {
    {
        let mut current = CURRENT.lock().unwrap();
        if !dismissible(current.as_ref().map(|s| s.status.as_str())) {
            return false;
        }
        *current = None;
    }
    broadcast(
        &app,
        UpdateProgress {
            id: String::new(),
            received: 0,
            total: 0,
            status: "idle".into(),
            path: String::new(),
            error: String::new(),
            ms: 0,
            mode: String::new(),
            handover: false,
        },
    );
    true
}

/// May a finished job be forgotten? A transfer that is still writing a file may
/// not: dismissing it would hide the only progress readout and its 取消 button
/// while the download kept going.
fn dismissible(status: Option<&str>) -> bool {
    status != Some("downloading")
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

/// Accept `sha256:<hex>` or a bare 64-char hex digest; anything else is
/// treated as "no digest", which is what disables the install path.
fn normalize_sha256(raw: &str) -> Option<String> {
    let t = raw.trim();
    let hex = t
        .strip_prefix("sha256:")
        .or_else(|| t.strip_prefix("SHA256:"))
        .unwrap_or(t);
    if hex.len() != 64 || !hex.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    Some(hex.to_ascii_lowercase())
}

fn hex_lower(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push(char::from_digit((b >> 4) as u32, 16).unwrap_or('0'));
        out.push(char::from_digit((b & 0x0f) as u32, 16).unwrap_or('0'));
    }
    out
}

/// SHA256 of a file on disk, read back after the transfer finished.
///
/// Read from disk rather than from the bytes that went through the socket:
/// that is what the installer is about to run, and it is the only way to catch
/// a truncated flush as well as a substituted payload.
fn hash_file(path: &Path) -> Result<String, String> {
    use sha2::{Digest, Sha256};
    let mut file = std::fs::File::open(path).map_err(|e| format!("无法打开安装包: {e}"))?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 64 * 1024];
    loop {
        let n = std::io::Read::read(&mut file, &mut buf).map_err(|e| format!("读取失败: {e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex_lower(&hasher.finalize()))
}

/// Refuse a file that does not match the release metadata.
///
/// A mirror is untrusted transport: an HTML error page, a truncated file or a
/// substituted binary all arrive as "a file of some size". GitHub's asset
/// digest is the only thing that tells them apart, so nothing reaches the
/// installer — and nothing is reported as `done` — before this passes.
fn verify_download(path: &Path, sha256: &Option<String>, size: u64) -> Result<u64, String> {
    let bytes = std::fs::metadata(path)
        .map_err(|e| format!("无法读取安装包: {e}"))?
        .len();
    if size > 0 && bytes != size {
        return Err(format!("安装包大小不符：期望 {size} 字节，实际 {bytes}"));
    }
    let Some(expected) = sha256.as_deref().and_then(normalize_sha256) else {
        return Err("这个版本没有可校验的安装包，请到发布页手动下载".into());
    };
    let actual = hash_file(path)?;
    if actual != expected {
        return Err(format!(
            "安装包校验失败：SHA256 不匹配（期望 {}，实际 {}）",
            &expected[..12],
            &actual[..12]
        ));
    }
    Ok(bytes)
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
    sha256: Option<String>,
    size: Option<u64>,
) -> String {
    // One download at a time. Two jobs would mean two files, two "done"
    // events and — in install mode — two installers. An already running job
    // is handed back instead, so a panel that was remounted (switching
    // settings tabs) re-attaches to the transfer instead of restarting it.
    if let Some(existing) = jobs().lock().unwrap().keys().next().cloned() {
        crate::debug_log::qs_log("update: a download is already running, reusing that job");
        return existing;
    }
    let id = format!("u{}", crate::commands::now_ms());
    let cancel = Arc::new(AtomicBool::new(false));
    jobs().lock().unwrap().insert(id.clone(), cancel.clone());

    let mode = mode.unwrap_or_else(|| "install".into());
    let keep_file = mode == "download";
    let dir = dest_dir(&mode);
    if std::fs::create_dir_all(&dir).is_err() {
        jobs().lock().unwrap().remove(&id);
        publish(
            &app,
            UpdateProgress {
                id: id.clone(),
                received: 0,
                total: 0,
                status: "error".into(),
                path: String::new(),
                error: "无法创建下载目录".into(),
                ms: 0,
                mode: mode.clone(),
                handover: false,
            },
        );
        return id;
    }
    let dest = unique_path(dir.join(safe_name(&file_name)));

    // Published before the first byte moves: a panel that opens during the
    // handshake with the mirror must already see the transfer, not an idle
    // 「发现新版本」 with a 更新 button that starts a second one.
    publish(
        &app,
        UpdateProgress {
            id: id.clone(),
            received: 0,
            total: 0,
            status: "downloading".into(),
            path: String::new(),
            error: String::new(),
            ms: 0,
            mode: mode.clone(),
            handover: false,
        },
    );

    let thread_id = id.clone();
    let thread_mode = mode.clone();
    let thread_cancel = cancel.clone();
    let thread_dest = dest.clone();
    let thread_keep = keep_file;
    std::thread::spawn(move || {
        let started = std::time::Instant::now();
        let emit =
            |app: &AppHandle, status: &str, received: u64, total: u64, path: &str, error: &str| {
                publish(
                    app,
                    UpdateProgress {
                        id: thread_id.clone(),
                        received,
                        total,
                        status: status.to_string(),
                        path: path.to_string(),
                        error: error.to_string(),
                        ms: started.elapsed().as_millis() as u64,
                        mode: thread_mode.clone(),
                        handover: false,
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
            // The byte count the socket reported is not trusted any more: the
            // size that matters is the one on disk, so `verify_download` reads
            // it from the finished file instead.
            Ok(_) => {
                // Verified before anything else looks at the file: no `done`
                // and no hand-over for a package that does not match the
                // release metadata (see verify_download).
                match verify_download(&thread_dest, &sha256, size.unwrap_or(0)) {
                    Err(e) => {
                        let _ = std::fs::remove_file(&thread_dest);
                        crate::debug_log::qs_log(&format!("update: rejected {e}"));
                        emit(&app, "error", 0, 0, "", &e);
                    }
                    Ok(verified) => {
                        // Only the private update folder is ours to clean. The
                        // user's Downloads folder may contain anything — never
                        // prune it.
                        if !thread_keep {
                            prune_old_installers(&dir, &thread_dest);
                        }
                        emit(
                            &app,
                            "done",
                            verified,
                            verified,
                            &thread_dest.to_string_lossy(),
                            "",
                        );
                    }
                }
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
pub fn update_install(
    app: AppHandle,
    _state: tauri::State<'_, Arc<crate::state::AppState>>,
    path: String,
) -> bool {
    let path = path.trim();
    if path.is_empty() {
        return false;
    }
    // The desktop is left alone: the installer only creates an icon when its
    // own box was ticked, and a silent update skips that page entirely.
    //
    // One hand-over at a time. Each call stages a fresh helper in temp, so a
    // second call starts a second installer over the same files — precisely
    // what happens when the panel is remounted (the guard in the component
    // dies with it) or when a user presses the button on a card that should
    // already have vanished. Answering `true` keeps the caller's "quit and
    // get out of the way" path intact; it is not a second install.
    {
        let handed = HANDED_OVER.lock().unwrap();
        let recent = handed.as_ref().map(|(_, at)| at.elapsed());
        if handover_is_recent(recent) {
            crate::debug_log::qs_log(&format!(
                "update: install already handed over for {} — ignoring the second request",
                handed.as_ref().map(|(p, _)| p.as_str()).unwrap_or("")
            ));
            return true;
        }
    }
    if !crate::install::spawn_helper(path) {
        return false;
    }
    *HANDED_OVER.lock().unwrap() = Some((path.to_string(), std::time::Instant::now()));
    // Tell the other windows the installer is running: they show 「正在安装」
    // from this flag instead of each one trying to hand the same file over.
    let current = CURRENT.lock().unwrap().clone();
    if let Some(mut state) = current {
        state.handover = true;
        publish(&app, state);
    }
    true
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
        classify_install_mode, dest_dir, dismissible, downloads_dir, handover_is_recent,
        normalize_sha256, safe_name, unique_path, update_dir, verify_download, HANDOVER_HOLDS_FOR,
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

    /// The banner's ✕ may drop a finished job — otherwise it comes back on the
    /// next show — but never a transfer that is still writing a file: that
    /// would leave a download running with nothing on screen to cancel it.
    #[test]
    fn a_running_download_cannot_be_dismissed() {
        assert!(!dismissible(Some("downloading")), "下载中不可关闭");
        assert!(dismissible(None), "没有任务时等于已清空");
        assert!(dismissible(Some("done")));
        assert!(dismissible(Some("error")));
        assert!(dismissible(Some("canceled")));
    }

    /// The reported bug: after the download finished, the panel still offered
    /// 「立即安装」 next to an install that had already started. A second
    /// hand-over stages a second helper, so it must be refused — but only
    /// inside the window, otherwise a dismissed UAC prompt could never be
    /// retried.
    #[test]
    fn a_second_handover_is_ignored_only_for_a_short_while() {
        assert!(!handover_is_recent(None), "第一次交接不是重复");
        assert!(handover_is_recent(Some(std::time::Duration::from_secs(0))));
        assert!(handover_is_recent(Some(std::time::Duration::from_secs(3))));
        assert!(
            !handover_is_recent(Some(HANDOVER_HOLDS_FOR)),
            "窗口结束后必须允许重试"
        );
        assert!(!handover_is_recent(Some(std::time::Duration::from_secs(
            60
        ))));
        // The window has to outlive the quit it is protecting.
        assert!(HANDOVER_HOLDS_FOR >= std::time::Duration::from_secs(5));
        assert!(HANDOVER_HOLDS_FOR <= std::time::Duration::from_secs(30));
    }

    /// Both shapes arrive in practice: GitHub's `digest` field is
    /// `sha256:<hex>`, a hand-written mirror list is usually bare hex.
    #[test]
    fn digest_accepts_both_shapes_and_nothing_else() {
        let hex = "5ff6bdec2890104d0c9b1a2ac460461a15417141e9ce103f19394dbfab68e8a9";
        assert_eq!(
            normalize_sha256(&format!("sha256:{hex}")).as_deref(),
            Some(hex)
        );
        assert_eq!(normalize_sha256(hex).as_deref(), Some(hex));
        assert_eq!(
            normalize_sha256(&hex.to_uppercase()).as_deref(),
            Some(hex),
            "大小写不影响比对"
        );
        assert_eq!(normalize_sha256(""), None);
        assert_eq!(normalize_sha256("sha256:"), None);
        assert_eq!(normalize_sha256("sha256:xyz"), None);
        assert_eq!(normalize_sha256(&hex[..63]), None, "少一位就不是摘要");
    }

    /// The mirror is untrusted transport, so a file is only good when the
    /// bytes agree with the release: right size and right hash, or nothing.
    #[test]
    fn a_package_that_does_not_match_the_release_is_refused() {
        // sha256("hello\n")
        let hex = "5891b5b522d5df086d0ff0b110fbd9d21bb4fc7163af34d08286a2e846f6be03";
        let dir = std::env::temp_dir().join(format!("kestrel-verify-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let good = dir.join("good.exe");
        std::fs::write(&good, b"hello\n").unwrap();

        assert_eq!(
            verify_download(&good, &Some(format!("sha256:{hex}")), 6),
            Ok(6),
            "大小与哈希都对才放行"
        );
        assert!(
            verify_download(&good, &Some(hex.to_string()), 0).is_ok(),
            "无 size 时只比哈希"
        );

        let bad = dir.join("bad.exe");
        std::fs::write(&bad, b"hello\n\n").unwrap();
        assert!(
            verify_download(&bad, &Some(hex.to_string()), 0).is_err(),
            "多一个字节就不认"
        );

        assert!(
            verify_download(&good, &Some("0".repeat(64)), 0).is_err(),
            "哈希不符必须拒绝"
        );
        assert!(
            verify_download(&good, &None, 0).is_err(),
            "没有 digest 的版本不给安装（规范 §9.7）"
        );
        assert!(
            verify_download(&good, &Some(hex.to_string()), 999).is_err(),
            "大小不符必须拒绝"
        );
        assert!(
            verify_download(&dir, &Some(hex.to_string()), 0).is_err(),
            "目录不是安装包"
        );

        let _ = std::fs::remove_dir_all(&dir);
    }
}
