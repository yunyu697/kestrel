//! Window management, system actions, colour picking and Quick Switch.

use crate::state::AppState;
use crate::win::dialogs;
use crate::win::shell;
use crate::win::window::{self, WindowInfo};
use serde::Serialize;
use std::sync::Arc;
use tauri::{AppHandle, State};

#[tauri::command]
pub fn list_windows(state: State<'_, Arc<AppState>>) -> Vec<WindowInfo> {
    window::list_windows(state.self_pid)
}

/// Everything the settings page needs to answer "which dialogs does Quick
/// Switch actually drive": the family table, what is on screen now, and the
/// dialogs this run already refused.
#[derive(Serialize)]
pub struct DialogsReport {
    catalog: Vec<dialogs::Family>,
    live: Vec<dialogs::WindowFacts>,
    recent: Vec<dialogs::Sample>,
}

#[tauri::command]
pub fn dialogs_report() -> DialogsReport {
    DialogsReport {
        catalog: dialogs::catalog(),
        live: dialogs::survey(),
        recent: dialogs::recent(),
    }
}

/// One reconcile pass, as the status page shows it.
#[derive(Serialize)]
pub struct ReconcileInfo {
    /// Unix seconds.
    at: i64,
    checked: usize,
    reread: usize,
    added: usize,
    removed: usize,
    gone: usize,
    pruned: usize,
    offline: usize,
    ms: u64,
    /// Nothing was added or removed: the index already matched the disks.
    clean: bool,
}

/// What the app is doing and what the machine has, for the "Runtime" page.
///
/// This is the same ground `--diagnose` prints from a terminal, plus the index
/// health that only the running process knows: whether startup is actually
/// working and whether the index still matches the disks are the two things a
/// user cannot check from anywhere else.
#[derive(Serialize)]
pub struct RuntimeStatus {
    version: String,
    index: crate::model::IndexStatus,
    /// The last reconcile of this run, if one has finished yet.
    reconcile: Option<ReconcileInfo>,
    /// `--diagnose` output verbatim, for "copy and paste into a report".
    report: String,
    started: &'static str,
    form: &'static str,
    entry: Option<String>,
    truncation: Option<String>,
    truncation_kind: &'static str,
    blocked: bool,
    installed: bool,
    last_start_ms: Option<u64>,
    uptime_ms: Option<u64>,
}

#[tauri::command]
pub fn runtime_status(state: State<'_, Arc<AppState>>) -> RuntimeStatus {
    let snap = crate::diagnose::snapshot();
    let reconcile = crate::commands::index::last_reconcile().map(|(at, s)| ReconcileInfo {
        at,
        checked: s.checked,
        reread: s.reread,
        added: s.added,
        removed: s.removed,
        gone: s.gone,
        pruned: s.pruned,
        offline: s.offline,
        ms: s.ms as u64,
        clean: s.quiet(),
    });
    RuntimeStatus {
        version: env!("CARGO_PKG_VERSION").to_string(),
        index: crate::commands::index::status_of(state.inner()),
        reconcile,
        report: crate::diagnose::report(),
        started: snap.started,
        form: snap.form,
        entry: snap.entry,
        truncation: snap.truncation,
        truncation_kind: snap.truncation_kind,
        blocked: snap.blocked,
        installed: snap.installed,
        last_start_ms: snap.last_start_ms,
        uptime_ms: snap.uptime_ms,
    }
}

#[tauri::command]
pub fn activate_window(hwnd: isize) -> bool {
    window::activate(hwnd)
}

#[tauri::command]
pub fn close_window(hwnd: isize) {
    window::close(hwnd);
}

#[tauri::command]
pub fn minimize_window(hwnd: isize) {
    window::minimize(hwnd);
}

#[tauri::command]
pub fn toggle_topmost_window(hwnd: isize) -> bool {
    window::toggle_topmost(hwnd)
}

#[tauri::command]
pub fn snap_window(hwnd: isize, side: String) -> bool {
    window::snap(hwnd, &side)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColorSample {
    pub hex: String,
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub x: i32,
    pub y: i32,
}

#[tauri::command]
pub fn pick_color() -> ColorSample {
    let (x, y) = window::cursor_pos();
    let (r, g, b) = window::pixel_color(x, y);
    ColorSample {
        hex: format!("#{r:02X}{g:02X}{b:02X}"),
        r,
        g,
        b,
        x,
        y,
    }
}

#[link(name = "shell32")]
extern "system" {
    fn SHEmptyRecycleBinW(hwnd: isize, path: *const u16, flags: u32) -> i32;
}

fn run(id: &str) -> bool {
    match id {
        "cmd.settings" => shell::open_url("ms-settings:"),
        "cmd.control" => shell::spawn("control.exe", None, None),
        "cmd.taskmgr" => shell::spawn("taskmgr.exe", None, None),
        "cmd.terminal" => shell::spawn("wt.exe", None, None),
        "cmd.regedit" => shell::spawn("regedit.exe", None, None),
        "cmd.explorer" => shell::spawn("explorer.exe", None, None),
        "cmd.recycle" => shell::open_url("shell:RecycleBinFolder"),
        "cmd.emptyrecycle" => unsafe { SHEmptyRecycleBinW(0, std::ptr::null(), 1 | 2 | 4) == 0 },
        "cmd.lock" => shell::spawn("rundll32.exe", Some("user32.dll,LockWorkStation"), None),
        "cmd.sleep" => shell::spawn(
            "rundll32.exe",
            Some("powrprof.dll,SetSuspendState 0,1,0"),
            None,
        ),
        "cmd.shutdown" => shell::spawn("shutdown.exe", Some("/s /t 0"), None),
        "cmd.restart" => shell::spawn("shutdown.exe", Some("/r /t 0"), None),
        "cmd.logout" => shell::spawn("shutdown.exe", Some("/l"), None),
        "cmd.screenshot" => shell::open_url("ms-screenclip:"),
        "cmd.magnifier" => shell::spawn("magnify.exe", None, None),
        "cmd.network" => shell::spawn("control.exe", Some("ncpa.cpl"), None),
        "cmd.printers" => shell::spawn("control.exe", Some("printers"), None),
        "cmd.sound" => shell::open_url("ms-settings:sound"),
        "cmd.display" => shell::open_url("ms-settings:display"),
        "cmd.bluetooth" => shell::open_url("ms-settings:bluetooth"),
        "cmd.apps" => shell::open_url("ms-settings:appsfeatures"),
        "cmd.datetime" => shell::open_url("ms-settings:dateandtime"),
        "cmd.env" => shell::spawn(
            "rundll32.exe",
            Some("sysdm.cpl,EditEnvironmentVariables"),
            None,
        ),
        "cmd.device" => shell::spawn("mmc.exe", Some("devmgmt.msc"), None),
        "cmd.disk" => shell::spawn("mmc.exe", Some("diskmgmt.msc"), None),
        "cmd.services" => shell::spawn("mmc.exe", Some("services.msc"), None),
        _ => false,
    }
}

#[tauri::command]
pub fn run_builtin(app: AppHandle, state: State<'_, Arc<AppState>>, id: String) -> bool {
    match id.as_str() {
        "cmd.settings.kestrel" => {
            crate::ui::open_settings(&app);
            true
        }
        "cmd.reindex" => {
            crate::commands::index::spawn_rebuild(app.clone(), state.inner().clone());
            true
        }
        other => {
            if let Some(cid) = other.strip_prefix("custom:") {
                let cmd = state
                    .settings
                    .read()
                    .custom_commands
                    .iter()
                    .find(|c| c.id == cid)
                    .cloned();
                let Some(c) = cmd else { return false };
                return match c.action.as_str() {
                    "kestrel" => {
                        crate::ui::open_settings(&app);
                        true
                    }
                    "url" => shell::open_url(&c.target),
                    "path" => shell::open_path(&c.target),
                    "shell" => shell::run_shell(&c.target, None),
                    "program" => shell::spawn(
                        &c.target,
                        if c.args.is_empty() {
                            None
                        } else {
                            Some(c.args.as_str())
                        },
                        None,
                    ),
                    _ => false,
                };
            }
            run(other)
        }
    }
}

/// Navigate the dialog to `path` (a folder) **without confirming it**.
/// Shared by the Quick Switch command and the automatic Explorer jump.
///
/// This used to write the path into the filename box and post `WM_COMMAND`
/// /IDOK. On many dialogs that dismissed them: Quick Switch was silently
/// answering "use this folder" on the user's behalf, when its whole job is
/// only to move the dialog somewhere else and let the user decide.
/// NOTE: keeps the Quick Switch session alive — the box stays attached until
/// the dialog itself is closed (the follower thread handles that).
pub fn apply_path_to_dialog(_state: &Arc<AppState>, dialog: isize, path: &str) -> bool {
    window::apply_folder(dialog, path)
}

/// Apply the Quick Switch: move the focused file dialog to the chosen folder,
/// or drop a chosen file's name into the filename box. Never presses OK.
///
/// Async so the work leaves the window thread: applying a folder writes into
/// another process and then waits for the shell to catch up, and a dialog that
/// stopped responding used to freeze the launcher for as long as it hung.
/// The box has committed its Quick Switch layout.
///
/// The frontend calls this right after flipping `data-qs` / `data-enter`; the
/// show path is waiting on it (see `ui::show_quick_switch_at`). A fixed sleep
/// was a guess about how long a React commit takes, and on a cold window the
/// guess is what the user sees as a blink before the box fills in.
#[tauri::command]
pub fn qs_ready() {
    crate::ui::note_qs_ready();
}

#[tauri::command]
pub async fn quick_switch_apply(
    state: State<'_, Arc<AppState>>,
    path: String,
) -> Result<bool, String> {
    let target = *state.dialog.lock();
    let Some(dialog) = target else {
        // No dialog captured: the box is not attached to anything, so the only
        // sensible meaning of "go there" is to open the folder.
        if std::path::Path::new(&path).is_dir() {
            crate::win::monitor::note_explorer_target(&state, &path);
        }
        return Ok(shell::open_path(&path));
    };
    if std::path::Path::new(&path).is_dir() {
        if window::dialog_blocked(dialog) {
            // A modal child owns the dialog right now (a confirmation, a rename
            // prompt): it is disabled, so the folder would be written into a
            // window that drops it. Report the miss instead of pretending.
            crate::debug_log::qs_log(&format!(
                "apply: dialog {dialog:#x} is blocked by a modal, not writing"
            ));
            return Ok(false);
        }
        if apply_path_to_dialog(&state, dialog, &path) {
            return Ok(true);
        }
        // Let the shell finish whatever it was doing and try once more: a
        // dialog that is still switching folders drops writes that arrive in
        // the middle of the switch.
        std::thread::sleep(std::time::Duration::from_millis(120));
        if apply_path_to_dialog(&state, dialog, &path) {
            return Ok(true);
        }
        crate::debug_log::qs_log(&format!(
            "apply: dialog {dialog:#x} would not move to {path}"
        ));
        return Ok(false);
    }
    if window::fill_filename(dialog, &path) {
        return Ok(true);
    }
    // No `open_path` here on purpose. A dialog is attached, so the user asked
    // for the *dialog* to be filled in; opening the file instead would launch
    // it in whichever app owns it, which is worse than doing nothing.
    crate::debug_log::qs_log(&format!(
        "apply: dialog {dialog:#x} would not take the name {path}"
    ));
    Ok(false)
}

/// Where the Quick Switch box is standing: the folder the captured dialog is
/// showing, the user's home (for `~`), and the subfolders of the current one.
///
/// Async on purpose: everything below talks to another process (bounded
/// `WM_GETTEXT`) or to the disk (`read_dir` on what may be a network or
/// OneDrive folder). A synchronous command runs on the window's own thread, so
/// one slow folder used to stall the whole settings/launcher window.
///
/// The box needs these to resolve typed paths (`..`, `\`, `D:`, `~`) and to
/// let arrow keys walk the tree. Reading them from the dialog every time would
/// mean a tree enumeration per keystroke, so the listing is cached until the
/// folder actually changes.
#[derive(Clone, Serialize)]
pub struct QsContext {
    pub folder: Option<String>,
    pub home: String,
    pub children: Vec<String>,
}

static QS_CHILDREN: std::sync::OnceLock<std::sync::Mutex<(String, Vec<String>)>> =
    std::sync::OnceLock::new();

fn child_dirs(folder: &str) -> Vec<String> {
    if let Some(lock) = QS_CHILDREN.get() {
        if let Ok(g) = lock.lock() {
            if g.0 == folder {
                return g.1.clone();
            }
        }
    }
    let mut out: Vec<String> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(folder) {
        for e in rd.flatten() {
            // Symlinks to folders count; a broken one just yields nothing.
            if e.file_type().map(|t| t.is_dir()).unwrap_or(false) {
                out.push(e.path().to_string_lossy().to_string());
            }
        }
    }
    // Case-insensitive: Windows folders are, and a list that puts "zoo" before
    // "Alpha" reads as broken.
    out.sort_by_key(|a| a.to_lowercase());
    // A folder with thousands of entries would make the box enumerate forever;
    // the user is navigating, not browsing a whole drive.
    if out.len() > 300 {
        out.truncate(300);
    }
    if let Some(lock) = QS_CHILDREN.get() {
        if let Ok(mut g) = lock.lock() {
            *g = (folder.to_string(), out.clone());
        }
    }
    out
}

#[tauri::command]
pub async fn qs_context(state: State<'_, Arc<AppState>>) -> Result<QsContext, String> {
    let home = dirs::home_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|| std::env::var("USERPROFILE").unwrap_or_default());
    let folder = state.dialog.lock().and_then(window::dialog_current_folder);
    let children = folder.as_deref().map(child_dirs).unwrap_or_default();
    Ok(QsContext {
        folder,
        home,
        children,
    })
}

// ---------------- Watchdog service (安装为服务) ----------------

const WATCHDOG_TASK: &str = "KestrelWatchdog";

fn schtasks(args: &[&str]) -> bool {
    use std::os::windows::process::CommandExt;
    std::process::Command::new("schtasks")
        .args(args)
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

/// `schtasks` answers in UTF-16LE on some builds and UTF-8 on others.
fn decode_schtasks(bytes: &[u8]) -> String {
    if bytes.len() >= 2 && bytes[0] == 0xFF && bytes[1] == 0xFE {
        let units: Vec<u16> = bytes[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        String::from_utf16_lossy(&units)
    } else {
        String::from_utf8_lossy(bytes).into_owned()
    }
}

/// Absolute path the registered watchdog task actually launches.
///
/// `/Query` alone only proves that *a* task with that name exists: an older
/// install can leave one behind pointing at an exe that has since been
/// removed, and the settings page would then claim the watchdog is installed.
fn task_command() -> Option<String> {
    use std::os::windows::process::CommandExt;
    let out = std::process::Command::new("schtasks")
        .args(["/Query", "/TN", WATCHDOG_TASK, "/XML"])
        .creation_flags(0x0800_0000)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    parse_task_command(&decode_schtasks(&out.stdout))
}

/// Pull `<Command>` out of `schtasks /XML`; the task runs `"<exe>" --watchdog`,
/// so the quotes are stripped but the arguments are left alone.
fn parse_task_command(xml: &str) -> Option<String> {
    let start = xml.find("<Command>")? + "<Command>".len();
    let end = start + xml[start..].find("</Command>")?;
    let cmd = xml[start..end].trim().trim_matches('"').trim();
    (!cmd.is_empty()).then(|| cmd.to_string())
}

fn same_exe(a: &str, b: &str) -> bool {
    fn norm(s: &str) -> String {
        s.trim()
            .trim_start_matches(r"\\?\")
            .replace('/', "\\")
            .to_lowercase()
    }
    norm(a) == norm(b)
}

/// Whether the watchdog task is registered **and** points at this binary.
#[tauri::command]
pub fn service_status() -> bool {
    let Some(task_exe) = task_command() else {
        return false;
    };
    std::env::current_exe()
        .map(|exe| same_exe(&task_exe, &exe.to_string_lossy()))
        .unwrap_or(false)
}

/// Register a logon task that keeps Kestrel alive (restarts after crashes
/// or forced kills), and start the watchdog immediately.
///
/// Returns `"ok"`, `"needsAdmin"` or `"failed"`. Creating a logon task is a
/// machine-level change, so `schtasks` answers "Access is denied" when the app
/// runs unelevated — that case is reported separately instead of being
/// collapsed into a bare `false`, because the UI has to *explain* it.
#[tauri::command]
pub fn service_install() -> String {
    if !crate::win::is_elevated() {
        return "needsAdmin".into();
    }
    let Ok(exe) = std::env::current_exe() else {
        return "failed".into();
    };
    let tr = format!("\"{}\" --watchdog", exe.display());
    if !schtasks(&[
        "/Create",
        "/F",
        "/SC",
        "ONLOGON",
        "/RL",
        "LIMITED",
        "/TN",
        WATCHDOG_TASK,
        "/TR",
        &tr,
    ]) {
        crate::debug_log::qs_log("service: schtasks /Create failed while elevated");
        return "failed".into();
    }
    crate::watchdog::clear_stop_flag();
    crate::win::shell::spawn(&exe.to_string_lossy(), Some("--watchdog"), None);
    "ok".into()
}

/// Remove the watchdog task and tell the running watchdog to stop.
#[tauri::command]
pub fn service_uninstall() -> String {
    if !crate::win::is_elevated() {
        return "needsAdmin".into();
    }
    let deleted = schtasks(&["/Delete", "/F", "/TN", WATCHDOG_TASK]);
    crate::watchdog::mark_stop();
    // "Nothing was registered" also counts as success, otherwise the toggle
    // would stick on after cleaning up a task that was already gone.
    if deleted || !service_status() {
        "ok".into()
    } else {
        "failed".into()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn utf16le(s: &str) -> Vec<u8> {
        let mut out = vec![0xFF, 0xFE];
        for u in s.encode_utf16() {
            out.extend_from_slice(&u.to_le_bytes());
        }
        out
    }

    #[test]
    fn reads_the_command_out_of_a_task_xml() {
        let xml = r#"<Task><Actions><Exec><Command>"C:\Program Files\Kestrel\kestrel.exe"</Command>
            <Arguments>--watchdog</Arguments></Exec></Actions></Task>"#;
        assert_eq!(
            parse_task_command(xml).as_deref(),
            Some(r"C:\Program Files\Kestrel\kestrel.exe")
        );
    }

    #[test]
    fn a_task_without_a_command_is_not_installed() {
        assert_eq!(parse_task_command("<Task></Task>"), None);
        assert_eq!(parse_task_command("<Command>   </Command>"), None);
    }

    #[test]
    fn schtasks_utf16_output_is_decoded() {
        let bytes = utf16le("<Command>C:\\Kestrel\\kestrel.exe</Command>");
        assert_eq!(
            parse_task_command(&decode_schtasks(&bytes)).as_deref(),
            Some(r"C:\Kestrel\kestrel.exe")
        );
    }

    #[test]
    fn schtasks_utf8_output_is_decoded() {
        let bytes = b"<Command>C:\\Kestrel\\kestrel.exe</Command>";
        assert_eq!(
            parse_task_command(&decode_schtasks(bytes)).as_deref(),
            Some(r"C:\Kestrel\kestrel.exe")
        );
    }

    #[test]
    fn a_moved_or_reinstalled_exe_no_longer_matches_the_task() {
        assert!(same_exe(
            r"C:\Program Files\Kestrel\kestrel.exe",
            r"C:\Program Files\Kestrel\kestrel.exe"
        ));
        assert!(same_exe(
            r"\\?\C:\Program Files\Kestrel\kestrel.exe",
            r"C:/Program Files/Kestrel/kestrel.exe"
        ));
        assert!(!same_exe(
            r"C:\Program Files\Kestrel\kestrel.exe",
            r"C:\Users\Tyler\AppData\Local\Kestrel\kestrel.exe"
        ));
    }
}
