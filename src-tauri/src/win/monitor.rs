//! Foreground monitor: detects file dialogs and Explorer windows, drives the
//! attached Quick Switch box (Listary-style).
//!
//! - When a file dialog becomes foreground, the launcher window is shown and
//!   glued right below it, showing the folder visit history.
//! - When the user visits an Explorer window and returns to the dialog, the
//!   dialog automatically jumps to that folder.
//! - A follower thread keeps the box aligned while the dialog moves and hides
//!   it when the dialog loses focus or closes.

use crate::state::{AppState, ExplorerRecord};
use crate::win::{
    class_name, EnumWindows, GetAncestor, GetForegroundWindow, GetWindowRect,
    GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowEnabled, IsWindowVisible, BOOL, GA_ROOT,
    HWND, LPARAM, MSG, RECT,
};
use parking_lot::Mutex;
use std::collections::HashMap;
use std::sync::atomic::{AtomicIsize, AtomicU32, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, WebviewWindow};

use super::{window, DispatchMessageW, GetMessageW, TranslateMessage};

static CTX: Mutex<Option<(AppHandle, Arc<AppState>)>> = Mutex::new(None);

/// Foreground events are handed to a single worker instead of one thread per
/// event. With a thread per event the "Explorer activated" and "dialog
/// activated" handlers raced: when the dialog's handler won, the Explorer
/// folder had not been recorded yet and the jump was silently dropped — the
/// user saw "the first switch does nothing, do it again". Serialising makes
/// the ordering the same as the event ordering.
static QUEUE: std::sync::OnceLock<std::sync::mpsc::Sender<HWND>> = std::sync::OnceLock::new();

/// When each bound dialog took focus. A folder recorded *before* this point says
/// nothing about that dialog: the user was elsewhere when they looked at it.
/// Auto jump needs the record to be newer than the dialog, which is exactly "the
/// user left this dialog, browsed, and came back".
///
/// Per dialog, not one shared slot. With two dialogs open (an open dialog and a
/// save dialog is the common pair) the second one used to overwrite the first
/// one's timestamp, and returning to the first then compared the Explorer visit
/// against the *other* dialog's takeover — either side of it is wrong, so that
/// jump silently stopped working for the rest of the session.
static DIALOG_SINCE: Mutex<Vec<(HWND, u64)>> = Mutex::new(Vec::new());

/// Record that `hwnd` has just taken over. Its first takeover is the one that
/// counts, so an existing entry is kept.
fn note_dialog_since(hwnd: HWND, ts: u64) {
    let mut m = DIALOG_SINCE.lock();
    // HWNDs are recycled; a stale entry must not lend its timestamp to a new
    // dialog that inherited the handle.
    m.retain(|(h, _)| *h != hwnd && unsafe { IsWindow(*h) } != 0);
    m.push((hwnd, ts));
    if m.len() > 8 {
        m.remove(0);
    }
}

/// When `hwnd` took over, or 0 when it never did.
fn dialog_since_of(hwnd: HWND) -> u64 {
    DIALOG_SINCE
        .lock()
        .iter()
        .find(|(h, _)| *h == hwnd)
        .map(|(_, ts)| *ts)
        .unwrap_or(0)
}

/// What kind of window took the foreground last time. Auto jump reads this when
/// a dialog comes back: only a return *directly* from Explorer (or from our own
/// box) is a shell round trip. A duration cannot tell "browsed for 20 s, then
/// came back" from "went through another app, then came back" — measured on the
/// first rule, a 5 s window refused the careful browse and accepted the detour.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum FgSource {
    Explorer,
    /// Our own launcher or Quick Switch box.
    Ours,
    /// Anything else: the app that owns the dialog, a browser, a chat window.
    Other,
}

static LAST_FG: Mutex<FgSource> = Mutex::new(FgSource::Other);

/// The Explorer window the user was last looking at.
///
/// Kept so the auto jump can ask the shell for that window's folder *at the
/// moment the user returns to a dialog*, instead of trusting whatever the
/// watcher last polled. Clicking back into a dialog within one watch tick of a
/// folder change was otherwise enough to jump to the previous folder — the
/// "sometimes it does not follow" report.
static LAST_EXPLORER: Mutex<HWND> = Mutex::new(0);

/// Last jump we performed. Applying a path calls `activate(dialog)`, which
/// fires *another* foreground event for the same dialog; without this guard
/// that echo re-applied the jump (the dialog navigated twice and the filename
/// field was refilled right after we cleared it).
static LAST_APPLIED: Mutex<Option<(HWND, u64)>> = Mutex::new(None);

fn now_ms() -> u64 {
    static START: once_cell::sync::Lazy<Instant> = once_cell::sync::Lazy::new(Instant::now);
    // +1 keeps 0 out of the timestamp space (0 would read as "unset").
    START.elapsed().as_millis() as u64 + 1
}

const EVENT_SYSTEM_FOREGROUND: u32 = 0x0003;
const WINEVENT_OUTOFCONTEXT: u32 = 0x0000;

type HWINEVENTHOOK = isize;

pub type Wineventproc = extern "system" fn(
    hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    idobject: i32,
    idchild: i32,
    idthread: u32,
    dwmseventtime: u32,
);

#[link(name = "user32")]
extern "system" {
    fn SetWinEventHook(
        eventmin: u32,
        eventmax: u32,
        hmodwineventproc: isize,
        pfnwineventproc: Wineventproc,
        idprocess: u32,
        idthread: u32,
        dwflags: u32,
    ) -> HWINEVENTHOOK;
    fn UnhookWinEvent(hwineventhook: HWINEVENTHOOK) -> i32;
}

/// Install the foreground monitor and the Quick Switch follower thread.
pub fn start(app: AppHandle, state: Arc<AppState>) {
    *CTX.lock() = Some((app.clone(), state.clone()));

    // Seed the history with common user folders on first run.
    if state.qs_history.lock().is_empty() {
        for name in ["Desktop", "Downloads", "Documents", "Pictures"] {
            if let Some(base) = dirs::home_dir() {
                let p = base.join(name);
                if p.is_dir() {
                    state.push_qs_dir(p.to_string_lossy().to_string());
                }
            }
        }
    }

    // Navigation *inside* an Explorer window never reaches the foreground hook —
    // the window is already in front, only its folder changed. Watch it
    // separately, or the folder the user just opened is missing from the Quick
    // Switch list and the auto-jump record still points at where they were
    // before.
    spawn_explorer_watch(state.clone());

    let (tx, rx) = std::sync::mpsc::channel::<HWND>();
    let _ = QUEUE.set(tx);
    std::thread::spawn(move || {
        while let Ok(hwnd) = rx.recv() {
            let Some((app, state)) = CTX.lock().clone() else {
                continue;
            };
            // A panic in one classification must not take the whole pipeline
            // down: every later foreground event would be lost.
            let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                handle_foreground(&app, &state, hwnd);
            }));
        }
    });

    crate::supervise_forever("kestrel-fg-monitor", move || unsafe {
        let hook = SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_SYSTEM_FOREGROUND,
            0,
            win_event_proc,
            0,
            0,
            WINEVENT_OUTOFCONTEXT,
        );
        crate::debug_log::qs_log(&format!("fg-monitor thread: hook={hook:#x}"));
        if hook == 0 {
            // Nothing to pump for; park so the supervisor does not spin.
            loop {
                std::thread::sleep(Duration::from_secs(3600));
            }
        }
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, 0, 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        UnhookWinEvent(hook);
    });

    spawn_follower(app, state);
}

extern "system" fn win_event_proc(
    _hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    _idobject: i32,
    _idchild: i32,
    _idthread: u32,
    _time: u32,
) {
    if event != EVENT_SYSTEM_FOREGROUND || hwnd == 0 {
        return;
    }
    if CTX.lock().is_none() {
        return;
    }
    // Hand off to the serial worker: the hook thread must stay responsive, but
    // ordering matters (see QUEUE).
    if let Some(tx) = QUEUE.get() {
        let _ = tx.send(hwnd);
    }
}

// ---------------- More than one dialog ----------------

/// What a foreground event on a recognised dialog should do to the box.
///
/// There is exactly one Quick Switch window, but any number of dialogs can be
/// open at once. The binding therefore has to follow the dialog the user is
/// working in: `quick_switch_apply` writes to whatever `state.dialog` points
/// at, so leaving it on A while the box sits under B would navigate A.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum AttachAction {
    /// First sight of this dialog, or the box was hidden: full attach.
    Show,
    /// Same dialog, and the box stepped aside for another app while the user
    /// was away (tile switch, Explorer window). The dialog is not new, so this
    /// is the return half of a round trip: bring the box back, keep the query,
    /// and let the folder the user just looked at be applied.
    Resume,
    /// The box is up but bound to a different dialog: move it, keep the session.
    Retarget,
    /// Same dialog again: only re-assert geometry and z-order.
    Refresh,
    /// The user closed the box on this dialog: keep the binding, stay hidden.
    StayHidden,
}

impl AttachAction {
    /// May the folder the user last looked at be written into this dialog?
    ///
    /// Only the return trips: coming back to a dialog that was already being
    /// served. A brand-new dialog is opened by the app at a folder of its own,
    /// and moving it without being asked would be the box making the choice
    /// (`Show`), while clicking past a dialog is not an answer either
    /// (`Retarget`). `Refresh` is the box never having left the screen; `Resume`
    /// is the box having stepped aside for another app and now being back.
    fn jumps(self) -> bool {
        matches!(self, AttachAction::Refresh | AttachAction::Resume)
    }
}

fn attach_action(
    prev: Option<HWND>,
    next: HWND,
    box_visible: bool,
    dismissed: bool,
    stepped: bool,
) -> AttachAction {
    if dismissed {
        return AttachAction::StayHidden;
    }
    match prev {
        Some(p) if p == next => {
            if box_visible {
                AttachAction::Refresh
            } else if stepped {
                // The box was on this dialog and left because another app came
                // forward. Windows only raises the dialog again once the user
                // is back, so this activation *is* the return: resuming keeps
                // the query and — unlike a first sight — may apply the folder
                // the user just browsed.
                AttachAction::Resume
            } else {
                AttachAction::Show
            }
        }
        Some(_) if box_visible => AttachAction::Retarget,
        _ => AttachAction::Show,
    }
}

/// Which dialog should inherit the box when the bound one is destroyed?
///
/// `candidates` is in z-order (topmost first). Prefer a dialog from the
/// foreground process — that is where the user's attention went — then fall
/// back to the topmost one. Never resurrect a box the user dismissed.
fn choose_next_dialog(candidates: &[(HWND, u32)], fg_pid: u32, dismissed: &[HWND]) -> Option<HWND> {
    let live: Vec<(HWND, u32)> = candidates
        .iter()
        .copied()
        .filter(|(h, _)| !dismissed.contains(h))
        .collect();
    if fg_pid != 0 {
        if let Some((h, _)) = live.iter().find(|(_, p)| *p == fg_pid) {
            return Some(*h);
        }
    }
    live.first().map(|(h, _)| *h)
}

static DIALOG_SCAN_EXCLUDE_PID: AtomicU32 = AtomicU32::new(0);
static DIALOG_SCAN_HITS: Mutex<Vec<(HWND, u32)>> = Mutex::new(Vec::new());
/// The scan above carries its results through two globals, and it is reachable
/// from two threads: the follower (handing a box over) and the serial
/// foreground worker (a dialog destroyed while another is open). Without this
/// lock one of them `clear()`s the buffer the other is filling and the
/// candidate list comes back wrong.
static DIALOG_SCAN_LOCK: Mutex<()> = Mutex::new(());

extern "system" fn scan_dialogs_cb(hwnd: HWND, _l: LPARAM) -> BOOL {
    if class_name(hwnd) != "#32770" {
        return 1;
    }
    unsafe {
        // A modal child disables its owner. The owner is still visible and
        // still a file dialog, but it is not the window the user can use.
        if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 || IsWindowEnabled(hwnd) == 0 {
            return 1;
        }
    }
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(hwnd, &mut pid) };
    if pid == 0 || pid == DIALOG_SCAN_EXCLUDE_PID.load(Ordering::Relaxed) {
        return 1;
    }
    if window::is_quick_switch_target(hwnd) {
        DIALOG_SCAN_HITS.lock().push((hwnd, pid));
    }
    1
}

/// Every other usable dialog currently on screen, in z-order (top first).
/// Only called when a session is about to end, so the per-window text scan is
/// not on any hot path.
fn quick_switch_candidates(self_pid: u32, exclude: HWND) -> Vec<(HWND, u32)> {
    let _scan = DIALOG_SCAN_LOCK.lock();
    DIALOG_SCAN_EXCLUDE_PID.store(self_pid, Ordering::Relaxed);
    DIALOG_SCAN_HITS.lock().clear();
    unsafe { EnumWindows(scan_dialogs_cb, 0) };
    DIALOG_SCAN_HITS
        .lock()
        .iter()
        .copied()
        .filter(|(h, _)| *h != exclude)
        .collect()
}

fn handle_foreground(app: &AppHandle, state: &Arc<AppState>, hwnd: HWND) {
    // HWNDs are recycled. Drop dismissals for windows that no longer exist,
    // or a brand-new dialog handed a reused handle would inherit an old
    // "the user closed the box here" decision.
    state
        .qs_dismissed
        .lock()
        .retain(|h| unsafe { IsWindow(*h) } != 0);
    // Bumped for every foreground event. A late-attach poller (see
    // `spawn_late_attach`) remembers the generation it belongs to, so as soon
    // as the user activates anything else its work becomes stale.
    let gen = bump_late_gen(hwnd);
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(hwnd, &mut pid) };
    // Our own windows (launcher/settings) never reset Quick Switch state, but
    // they do count as "the user was in the box": coming from there back into
    // the dialog is part of the same round trip.
    if pid == state.self_pid || pid == 0 {
        if pid == state.self_pid {
            *LAST_FG.lock() = FgSource::Ours;
        }
        crate::debug_log::qs_log(&format!("fg hwnd={hwnd:#x} pid={pid} self -> skip"));
        return;
    }
    let class = class_name(hwnd);
    crate::debug_log::qs_log(&format!("fg hwnd={hwnd:#x} pid={pid} class={class:?}"));
    // Anybody else taking the foreground means the launcher no longer has the
    // user's attention. This is the backstop for a missing window blur event.
    crate::ui::hide_if_launcher_blurred(&class);
    // Read before any branch overwrites: the dialog's return is judged against
    // whichever window had the foreground immediately before it.
    let came_from = *LAST_FG.lock();
    *LAST_FG.lock() = FgSource::Other;

    // Explorer window: remember its folder (powers history + auto jump).
    if is_explorer_class(&class) {
        // Resolve the real window before anything is recorded. Win11 reports the
        // XAML island that hosts the tab strip / navigation pane as the
        // foreground window whenever the user clicks that part of an Explorer
        // window — but the shell's own surfaces (Start menu, tray flyouts) use
        // the same class. Only an island whose *root* is an Explorer window is a
        // browse trip; treating a flyout as one recorded whatever Explorer window
        // happened to exist and made the dialog jump on a Start-menu click.
        let Some(win) = explorer_window_of(hwnd, &class) else {
            crate::debug_log::qs_log(&format!(
                "explorer island {hwnd:#x}: root is not an Explorer window, ignored"
            ));
            return;
        };
        *LAST_FG.lock() = FgSource::Explorer;
        *LAST_EXPLORER.lock() = win;
        match explorer_folder_for(win) {
            Some(path) => {
                // Libraries, search results and shell: folders resolve to a
                // .library-ms / .search-ms pseudo path. Writing one of those
                // into a dialog navigates nowhere, so the jump looked broken.
                if std::path::Path::new(&path).is_dir() {
                    crate::debug_log::qs_log(&format!("explorer folder recorded: {path}"));
                    *state.explorer_path.lock() = Some(ExplorerRecord {
                        path: path.clone(),
                        at: now_ms(),
                        ours: false,
                    });
                    state.push_qs_dir(path);
                } else {
                    crate::debug_log::qs_log(&format!(
                        "explorer location is not a folder, ignored: {path}"
                    ));
                }
            }
            None => {
                // Explorer was activated before its WebBrowser2 had a document
                // (typical right after `explorer.exe <path>`: the window is up
                // and foreground, the shell view is still loading). The folder
                // is unreadable *now*, and we no longer guess it later: a jump
                // has to be backed by a folder we actually saw, never by a
                // handle resolved after the fact. Drop any older record so a
                // stale path cannot be applied on the return either.
                //
                // The one exception is a record we wrote ourselves before
                // handing a folder to Explorer (`note_explorer_target`): that
                // folder was known, not guessed, so the blind probe must not
                // throw it away — this is exactly the `reveal` → return trip.
                let kept = {
                    let mut slot = state.explorer_path.lock();
                    match slot.as_ref() {
                        Some(r) if blind_keeps(r) => Some(r.path.clone()),
                        _ => {
                            *slot = None;
                            None
                        }
                    }
                };
                match kept {
                    Some(path) => crate::debug_log::qs_log(&format!(
                        "explorer folder kept (opened by us): {path}"
                    )),
                    None => crate::debug_log::qs_log("explorer folder pending (no record kept)"),
                }
            }
        }
        return;
    }

    // File dialog: attach the Quick Switch box below it.
    //
    // Usually the dialog *is* the window that took the foreground. The
    // exception is an app that draws its own frame around the shell's dialog:
    // the frame takes the foreground and the `#32770` sits inside it as a
    // child, so those dialogs never produced an event of their own and were
    // ignored no matter how standard they were. Look inside the window first,
    // then treat the child exactly like a top-level dialog.
    let (hwnd, pid) = if class == "#32770" {
        (hwnd, pid)
    } else {
        match crate::win::dialogs::hosted_target(hwnd) {
            Some(child) => {
                let mut child_pid = 0u32;
                unsafe { GetWindowThreadProcessId(child, &mut child_pid) };
                // The late-attach generation is keyed by the dialog's own
                // handle; the one bumped above belongs to the host frame.
                bump_late_gen(child);
                (child, child_pid)
            }
            None => return,
        }
    };
    {
        let attach_started = Instant::now();
        // Structure only: window class plus child class names, no reads into
        // the other process. `is_quick_switch_target` falls through to
        // `scan_dialog_facts`, which reads every Edit and up to 24 Buttons with
        // a 150/100 ms timeout each; while the dialog's UI thread is busy
        // building its shell view those reads burn the full timeout. Running
        // that on the serial foreground-event thread is what made the box take
        // seconds to appear (measured: 4.8 s from "dialog took focus" to "box
        // on screen", 41 of them never appearing at all).
        let Some(shape) = window::dialog_shape_probe(hwnd) else {
            return;
        };
        let mut ready = shape.is_file_dialog();
        if !ready {
            let visible = unsafe { IsWindowVisible(hwnd) } != 0;
            if !visible {
                // Still hidden: the shell has not shown it yet. Waiting here
                // blocks the serial event queue (the old code slept 8×200 ms),
                // so a single slow dialog stalled everything behind it. The
                // poller re-enters this path when the dialog is really up.
                crate::debug_log::qs_log(&format!(
                    "dialog #32770 hidden at first probe (children={}) -> late attach",
                    shape.children
                ));
                spawn_late_attach(hwnd, gen);
                return;
            }
            // On screen. Give the controls a moment to be created — local
            // `GetClassNameW` calls only, never a text read, bounded at 300 ms.
            // The old loop re-ran the *text* scan up to eight times and each
            // scan costs up to 150 ms per Edit plus 100 ms per Button while the
            // dialog's UI thread is busy: that is the measured 4.8 s.
            let mut children = shape.children;
            for _ in 0..6 {
                if children >= window::MIN_BUILT_CHILDREN {
                    break;
                }
                std::thread::sleep(Duration::from_millis(50));
                if unsafe { IsWindow(hwnd) } == 0 {
                    crate::debug_log::qs_log("dialog died during settle");
                    return;
                }
                match window::dialog_shape_probe(hwnd) {
                    Some(s) => {
                        children = s.children;
                        if s.is_file_dialog() {
                            ready = true;
                            break;
                        }
                    }
                    None => return,
                }
            }
            if !ready {
                // Not the shell's dialog: an app's own folder picker (WinRAR,
                // 7-Zip) is the only thing left that can qualify, and that
                // decision needs the text — read once, not in a loop.
                ready = window::is_quick_switch_target(hwnd);
                if !ready {
                    crate::debug_log::qs_log(&format!(
                        "dialog #32770 not a file dialog (visible, children={children})"
                    ));
                    return;
                }
                // Decided late: only proceed if the user has not already moved
                // on. Comparing against the exact hwnd was too strict: while a
                // common dialog is still coming up, the foreground window is
                // often its owner or one of its own child windows. Same process
                // is the meaningful test.
                let fg = window::foreground();
                if fg != hwnd {
                    let mut fg_pid = 0u32;
                    unsafe { GetWindowThreadProcessId(fg, &mut fg_pid) };
                    if fg_pid != pid {
                        crate::debug_log::qs_log(&format!(
                            "dialog ready but foreground moved to {fg:#x} pid={fg_pid} class={:?}",
                            class_name(fg)
                        ));
                        return;
                    }
                }
            }
        }

        // Dialogs are created hidden and shown a moment later. A short grace
        // gives us the real rect (a hidden window can still report a stale
        // one); if it never shows up we attach anyway and let the follower
        // place the box once the dialog is on screen. 120 ms, not 400: this
        // runs on the event thread.
        if unsafe { IsWindowVisible(hwnd) } == 0
            && !wait_dialog_visible(hwnd, Duration::from_millis(120))
        {
            crate::debug_log::qs_log("dialog not visible yet -> attach anyway");
            if unsafe { IsWindow(hwnd) } == 0 {
                return;
            }
        }

        let prev = *state.dialog.lock();
        let already = prev == Some(hwnd);
        // A window that is on screen as the *global launcher* is not an
        // attached box: re-raising or re-positioning it would move the
        // launcher around while the user is typing in it.
        let launcher_up = state.launcher_override.load(Ordering::Relaxed);
        // `qs_active` counts as "on screen" too: attaching sets it before the
        // window is actually shown (the frontend needs 40 ms to switch into
        // Quick Switch mode), and an event arriving inside that window used to
        // run a *second* attach — which grabbed the focus the first one had
        // deliberately not taken.
        let visible = (crate::ui::launcher_visible(state)
            || state.qs_active.load(Ordering::Relaxed))
            && !launcher_up;
        let dismissed = state.is_qs_dismissed(hwnd);
        // The box may have been pulled off screen by this dialog's *own* modal,
        // or by the dialog being minimised, and both keep the session. Coming
        // back is therefore a resume, not a new dialog: the follower's resume
        // path and this foreground event arrive together, and treating this one
        // as fresh wiped the query (and showed the box twice).
        let resumed = state.take_stepped(hwnd);
        let action = attach_action(prev, hwnd, visible, dismissed, resumed);
        crate::debug_log::qs_log(&format!(
            "dialog captured hwnd={hwnd:#x} prev={prev:?} action={action:?} visible={visible} launcher={launcher_up}"
        ));

        // Bind first: the follower, `quick_switch_apply` and the resume path
        // all read `state.dialog`. With two dialogs open, leaving the old
        // binding in place would navigate the wrong one.
        *state.dialog.lock() = Some(hwnd);
        // Take the system's 1 px outline off the dialog the moment we bind it.
        // It is drawn along the *rectangle* — square, at the window edge — so a
        // rounded dialog shows a right angle past each corner, and the box is
        // what made it appear: taking the foreground away from the dialog turned
        // it inactive. Once per binding, never per tick (see
        // `clean_window_frame` for what a 2 Hz attribute rewrite costs).
        if !already {
            crate::win::suppress_window_border(hwnd);
            crate::debug_log::qs_log(&format!("dialog {hwnd:#x}: system border cleared"));
        }
        // Remember when this dialog took over: auto jump only accepts a folder
        // the user looked at *after* this moment (see `maybe_auto_jump`).
        if !already || action == AttachAction::Retarget {
            note_dialog_since(hwnd, now_ms());
        }
        // Only a *new* dialog contributes its folder to the history. Reading
        // it on every focus change rewrote the JSON file and shuffled the
        // list each time the user clicked between two dialogs.
        if !already {
            // Reading the address bar walks the dialog's toolbar windows with a
            // 300 ms timeout each — more cross-process reads on the event
            // thread. The folder only feeds the history list, so nothing
            // downstream waits for it: read it after we have let go.
            let hist_state = state.clone();
            std::thread::spawn(move || {
                if let Some(dir) = window::dialog_current_folder(hwnd) {
                    hist_state.push_qs_dir(dir);
                }
            });
        }
        crate::debug_log::qs_log(&format!(
            "qs attach: probe took {}ms (history read moved off thread)",
            attach_started.elapsed().as_millis()
        ));
        // Read only the two flags we need: cloning the whole settings
        // (favorites, engines, commands) on every focus change was pure
        // waste.
        let (quick_switch_enabled, qs_auto_show) = {
            let s = state.settings.read();
            (s.quick_switch_enabled, s.qs_auto_show)
        };
        if !quick_switch_enabled {
            return;
        }
        match action {
            AttachAction::StayHidden => {
                // The user closed the box on *this* dialog. Keep the binding
                // so Ctrl+G can still bring it back, but never auto-show it.
                // Other dialogs are unaffected.
                if visible && !launcher_up {
                    crate::ui::hide_launcher(app);
                }
            }
            AttachAction::Refresh => {
                // Same dialog already served: refresh position but NEVER steal
                // focus back — otherwise the dialog could never be closed.
                // Coming back to the dialog means Windows just raised it, and
                // the box has to stay above it: the band is what does that now,
                // so this is a read plus (at most) one band change, never a
                // placement.
                if let Some(win) = crate::ui::launcher(app) {
                    let s = state.settings.read();
                    let rows = s.qs_visible_rows;
                    let style = s.style.clone();
                    drop(s);
                    let scale = crate::ui::launcher_scale(state);
                    if let Ok(h) = win.hwnd() {
                        crate::win::pin_above_all(h.0 as isize);
                    }
                    position_for_dialog(win, hwnd, rows, scale, &style);
                }
                // Geometry first; whether the dialog may be moved at all is
                // decided once, after the match, by `AttachAction::jumps`.
            }
            AttachAction::Retarget => {
                // A second dialog took over. Move the box without restarting
                // the session: no `quickswitch://show` (which would wipe a
                // half-typed query), no focus grab, no 40 ms sleep.
                //
                // Deliberately no auto-jump: the user has not returned to this
                // dialog, they only clicked past it, so there is no intent to
                // read and the box must not move it.
                crate::ui::retarget_quick_switch(app, state, hwnd);
            }
            AttachAction::Show => {
                // No auto-jump on a brand-new dialog, and this is a rule, not
                // a heuristic: the app opened it at a folder of its own, and
                // nobody has told us where the user wants this one to point.
                // QS exists to shorten the user's work, never to make the
                // choice for them — evidence from the field was a save dialog
                // dragged to a folder browsed 27 s earlier, which read as
                // "clicking Save moved my folder".
                // While the global launcher is on screen the dialog is only
                // *bound*: turning the shared window into a Quick Switch box
                // now would hijack the launcher. Closing it resumes the box
                // under this binding (see `ui::close_launcher`).
                if qs_auto_show && !launcher_up {
                    crate::ui::show_quick_switch_at(app, state, hwnd, true, !resumed);
                }
            }
            AttachAction::Resume => {
                // The user came back to a dialog this box was already serving:
                // they are returning to work in the dialog, so the box comes
                // back *without* taking the keyboard off them, and the query
                // they may have typed before stepping away survives.
                if qs_auto_show && !launcher_up {
                    crate::ui::show_quick_switch_at(app, state, hwnd, false, false);
                }
            }
        }
        // The single place a dialog may move without the user touching the
        // box: coming back to a dialog that was already being served — either
        // it never left the screen (`Refresh`) or it stepped aside for another
        // app and is now back (`Resume`). `Show`, `Retarget` and `StayHidden`
        // never reach this line.
        if action.jumps() {
            maybe_auto_jump(app, state, hwnd, came_from);
        }
    }

    // Other windows: leave the box alone. Its lifetime is bound to the
    // dialog's lifetime (managed by the follower thread), not to focus.
    //
    // No z-order work, deliberately. This branch is where a click on the
    // dialog's *own* app lands — its canvas, its toolbar, its title bar — and
    // that is a window the box has to stay above. Dropping the topmost band
    // here sank the box under the window the user had just activated, and the
    // follower's next pin check (≤ 500 ms) brought it back: a visible
    // drop-and-return on every click outside the dialog, which is what
    // "点对话框外面就闪" was. The band belongs to the follower alone; the only
    // other place that may lower it is `hide_launcher`, and that runs when the
    // box really goes away.
}

/// Generation counter for late-attach pollers, **per dialog**.
///
/// A single global counter made two slow dialogs cancel each other: opening B
/// invalidated A's poller even though A was still coming up and still the
/// window the user wanted. Keying by HWND means only a newer event for the
/// *same* window supersedes its poller.
static LATE_GEN: once_cell::sync::Lazy<Mutex<HashMap<isize, u64>>> =
    once_cell::sync::Lazy::new(|| Mutex::new(HashMap::new()));

fn bump_late_gen(hwnd: HWND) -> u64 {
    let mut m = LATE_GEN.lock();
    // HWNDs get recycled; do not let a stale entry grow forever.
    if m.len() > 16 {
        m.retain(|h, _| unsafe { IsWindow(*h) } != 0);
    }
    let g = m.entry(hwnd).or_insert(0);
    *g += 1;
    *g
}

fn late_gen_is_current(hwnd: HWND, gen: u64) -> bool {
    LATE_GEN.lock().get(&hwnd).copied() == Some(gen)
}

/// Retry attaching to a dialog that was still hidden when its foreground event
/// arrived.
///
/// Windows sends exactly one `EVENT_SYSTEM_FOREGROUND` per activation and
/// showing the window later produces none, so a dialog slower than our inline
/// wait would otherwise never get the box — the user had to click it again.
/// Polling here stays off the serial event queue, so other foreground events
/// are not delayed while we wait.
fn spawn_late_attach(hwnd: HWND, gen: u64) {
    std::thread::spawn(move || {
        // 30s, not the original 8s: a cold Electron or Office dialog can take
        // longer than that to finish painting, and Windows sends exactly one
        // foreground event — giving up early means the user has to click the
        // dialog a second time. The poll costs one sleeping thread.
        // The give-up line records what we actually saw, so the next report of
        // "吸附没生效" can be diagnosed from the log instead of guessed at.
        let mut seen_visible = false;
        for _ in 0..150 {
            std::thread::sleep(Duration::from_millis(200));
            if !late_gen_is_current(hwnd, gen) {
                crate::debug_log::qs_log("late attach: superseded by newer focus");
                return;
            }
            let alive = unsafe { IsWindow(hwnd) } != 0;
            if !alive {
                crate::debug_log::qs_log("late attach: dialog died");
                return;
            }
            if unsafe { IsWindowVisible(hwnd) } == 0 {
                continue;
            }
            seen_visible = true;
            // Structure first, text second — the same two-stage rule as the
            // event path, so a dialog that is visible but still empty is not
            // scanned (or rejected) while it is being built.
            let built = window::dialog_shape_probe(hwnd)
                .map(|s| s.is_file_dialog() || s.children >= window::MIN_BUILT_CHILDREN)
                .unwrap_or(false);
            if !built {
                continue;
            }
            if !window::is_quick_switch_target(hwnd) {
                continue;
            }
            // Only attach while the dialog still owns the foreground: the user
            // may have switched away and back inside our polling window.
            let mut fg_pid = 0u32;
            let mut dlg_pid = 0u32;
            let fg = window::foreground();
            unsafe {
                GetWindowThreadProcessId(fg, &mut fg_pid);
                GetWindowThreadProcessId(hwnd, &mut dlg_pid);
            }
            if fg_pid != dlg_pid {
                crate::debug_log::qs_log("late attach: dialog no longer foreground");
                return;
            }
            crate::debug_log::qs_log(&format!("late attach: dialog {hwnd:#x} ready"));
            // Re-enter the normal path now that the dialog is ready: it skips
            // the wait branch and attaches/follows exactly like a fast dialog.
            if let Some((app, state)) = CTX.lock().clone() {
                let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                    handle_foreground(&app, &state, hwnd);
                }));
            }
            return;
        }
        crate::debug_log::qs_log(&format!(
            "late attach: gave up after 30s (visible={seen_visible} class={} quick_switch_target=false)",
            crate::win::class_name(hwnd)
        ));
    });
}

/// Window classes that mean "the user just activated an Explorer window".
fn is_explorer_class(class: &str) -> bool {
    matches!(class, "CabinetWClass" | "ExploreWClass")
        || class.starts_with("XamlExplorerHostIslandWindow")
}

/// The Explorer window `hwnd` belongs to.
///
/// `CabinetWClass` / `ExploreWClass` are it. Everything else that
/// `is_explorer_class` accepts is a XAML island, and an island only belongs to
/// an Explorer window when its root is one: the shell's Start menu and tray
/// flyouts use the same class, with the desktop or the tray as root.
///
/// Resolving the root instead of searching for a `CabinetWClass` sibling of the
/// same process matters twice over. The old sibling search failed outright on
/// this machine (`explorer island 0x6305fc: no CabinetWClass sibling` — with a
/// CabinetWClass *present* in that process), so those clicks recorded no folder
/// at all; and when it did match, it recorded a window the user was not looking
/// at.
fn explorer_window_of(hwnd: HWND, class: &str) -> Option<HWND> {
    if matches!(class, "CabinetWClass" | "ExploreWClass") {
        return Some(hwnd);
    }
    let root = unsafe { GetAncestor(hwnd, GA_ROOT) };
    if root == 0 || root == hwnd {
        return None;
    }
    match class_name(root).as_str() {
        "CabinetWClass" | "ExploreWClass" => Some(root),
        _ => None,
    }
}

/// Follow navigation inside the Explorer window that is already in front.
///
/// `EVENT_SYSTEM_FOREGROUND` fires when a window is *activated*, never when the
/// folder inside it changes. Every navigation past that point — the address bar,
/// a double click, back / forward, a tab switch — therefore reached neither the
/// Quick Switch history (the folder the user had just opened was simply absent
/// from the list) nor `state.explorer_path` (the record still named the folder
/// from before the trip, or had already been spent by an earlier jump, which is
/// why the auto jump "sometimes" did nothing).
///
/// The poll is cheap and does nothing while another app is in front: one
/// `GetForegroundWindow` plus one class read per tick, and a single shell
/// round trip only while an Explorer window owns the foreground.
fn spawn_explorer_watch(state: Arc<AppState>) {
    crate::supervise_forever("kestrel-explorer-watch", move || {
        crate::debug_log::qs_log(&format!(
            "explorer watch: armed, {}ms tick",
            EXPLORER_WATCH_MS
        ));
        // Remembered so an unchanged folder costs one comparison, not a JSON
        // rewrite: the shell reports the same path on every tick otherwise.
        let mut last = String::new();
        // Consecutive failed lookups. One line per stretch, not one per tick:
        // a window whose shell view never answers is worth a single report.
        let mut misses = 0u32;
        loop {
            std::thread::sleep(Duration::from_millis(EXPLORER_WATCH_MS));
            let fg = window::foreground();
            if fg == 0 {
                continue;
            }
            // Real Explorer windows only. An island in front is the Start menu or
            // a flyout as often as it is a tab strip, and the poller has no
            // "came back from here" intent to weigh — recording from a flyout
            // would be pure noise.
            let class = class_name(fg);
            crate::debug_log::qs_log_verbose(&format!(
                "explorer watch: fg={fg:#x} class={class:?}"
            ));
            if !matches!(class.as_str(), "CabinetWClass" | "ExploreWClass") {
                misses = 0;
                continue;
            }
            let Some(path) = explorer_folder_for(fg) else {
                misses += 1;
                if misses == 6 {
                    crate::debug_log::qs_log(&format!(
                        "explorer watch: no location for {fg:#x} ({class}) after {misses} ticks"
                    ));
                }
                continue;
            };
            misses = 0;
            *LAST_EXPLORER.lock() = fg;
            if crate::state::same_folder(&path, &last) {
                continue;
            }
            last = path.clone();
            if !std::path::Path::new(&path).is_dir() {
                // Libraries and search results: unusable in a dialog, and not a
                // place the user can be returned to.
                continue;
            }
            let already = state
                .explorer_path
                .lock()
                .as_ref()
                .map(|r| crate::state::same_folder(&r.path, &path))
                .unwrap_or(false);
            if already {
                continue;
            }
            *state.explorer_path.lock() = Some(ExplorerRecord {
                path: path.clone(),
                at: now_ms(),
                ours: false,
            });
            crate::debug_log::qs_log(&format!("explorer nav: {path}"));
            state.push_qs_dir(path);
        }
    });
}

/// How often the Explorer window in front is asked where it is. 300 ms keeps a
/// folder change inside the gap between a double click and clicking back into a
/// dialog, and costs nothing while another window is in front. The auto jump
/// does not depend on this rate at all — it reads the folder directly when the
/// user comes back (see `maybe_auto_jump`); this is what fills the history.
const EXPLORER_WATCH_MS: u64 = 300;

/// Whether coming back to a dialog from `src` counts as a shell round trip.
///
/// Only the shell itself, or our own box, means the user went to look at a
/// folder and came back. Everything else — the app that owns the dialog, a
/// browser, a chat window — breaks the trip, even if the Explorer visit was one
/// second ago.
fn return_follows_shell(src: FgSource) -> bool {
    matches!(src, FgSource::Explorer | FgSource::Ours)
}

/// The record has to be newer than the dialog's takeover: that is what makes it
/// "the user left this dialog, looked, and came back" rather than "the user was
/// somewhere else before this dialog existed".
fn record_follows_dialog(record_ts: u64, dialog_since: u64) -> bool {
    dialog_since != 0 && record_ts > dialog_since
}

/// Folders the user browsed in Explorer, kept for the QS history list and for
/// one narrow case: returning to a dialog that was already on screen.
///
/// Two things must hold, and together they are the whole rule: the folder was
/// recorded **after** this dialog took over (`DIALOG_SINCE`), and the window the
/// user came back from is Explorer or our own box. No clock is involved —
/// browsing for two minutes still counts, walking through another app does not.
/// A fresh dialog never gets here at all (see `AttachAction::Show`).
fn maybe_auto_jump(app: &AppHandle, state: &Arc<AppState>, dialog: HWND, came_from: FgSource) {
    let (enabled, auto_jump) = {
        let s = state.settings.read();
        (s.quick_switch_enabled, s.qs_auto_jump)
    };
    if !enabled || !auto_jump {
        crate::debug_log::qs_log("auto-jump skipped: disabled");
        return;
    }
    // Our own activate() call echoes back as a foreground event for the same
    // dialog: ignore it instead of applying the jump a second time.
    if let Some((h, ts)) = *LAST_APPLIED.lock() {
        if h == dialog && now_ms().saturating_sub(ts) < 800 {
            crate::debug_log::qs_log("auto-jump skipped: echo of our own activate");
            return;
        }
    }
    let since = dialog_since_of(dialog);
    // Ask the shell where the Explorer window stands *now*, whenever that is
    // where the user came back from. The watcher polls on its own clock, so
    // clicking back into the dialog within one tick of a folder change used to
    // pair the dialog with the folder before it — the "sometimes it does not
    // follow" report. A direct read has no such gap, and it also covers a
    // navigation no tick ever saw (a drag-and-drop, a slow network view).
    let fresh = if came_from == FgSource::Explorer {
        let h = *LAST_EXPLORER.lock();
        match unsafe { IsWindow(h) } {
            0 => None,
            _ => explorer_folder_for(h).filter(|p| std::path::Path::new(p).is_dir()),
        }
    } else {
        None
    };
    // Peek, then decide, then consume. Taking the record up front burned it on
    // jumps that had nothing to do (most often "you are already there"), which
    // is why the feature looked random: the visit was spent, so the trip that
    // mattered found no record.
    let record = match fresh {
        Some(path) => Some(ExplorerRecord {
            path,
            // Recorded now, so it is by construction newer than the dialog.
            at: now_ms(),
            ours: false,
        }),
        None => state.explorer_path.lock().clone(),
    };
    let Some(rec) = record else {
        crate::debug_log::qs_log("auto-jump skipped: no explorer record");
        // Worth a word only when Explorer really was in front: the user made
        // the trip and we have nothing to show for it. Otherwise there was
        // never a folder to jump to, and saying so would fire on every
        // ordinary app switch.
        if matches!(came_from, FgSource::Explorer) {
            let _ = app.emit("quickswitch://skipped", "no-record");
        }
        return;
    };
    let path = rec.path.clone();
    if !record_follows_dialog(rec.at, since) {
        // Recorded before this dialog opened: the user was not answering *this*
        // dialog. Drop it rather than let it linger into a later refresh.
        *state.explorer_path.lock() = None;
        crate::debug_log::qs_log(&format!(
            "auto-jump skipped: record predates this dialog (path={path})"
        ));
        return;
    }
    crate::debug_log::qs_log(&format!(
        "auto-jump considering: path={path} since_dialog={}ms came_from={came_from:?}",
        now_ms().saturating_sub(since)
    ));
    if !return_follows_shell(came_from) {
        // The visit is real, it is just not what the user came back from. Keep
        // the record: the next Explorer visit overwrites it anyway, and dropping
        // it here would burn a trip that may still be used after a detour.
        crate::debug_log::qs_log("auto-jump skipped: came back from another app");
        // Say so on screen. The rule is invisible otherwise, and a jump that
        // deliberately did nothing is indistinguishable from a broken one.
        let _ = app.emit("quickswitch://skipped", "other-app");
        return;
    }
    if let Some(cur) = window::dialog_current_folder(dialog) {
        if crate::state::same_folder(&cur, &path) {
            // Satisfied, so the visit is spent — but log it as its own case so
            // "the jump did nothing" and "there was no jump" stay separable.
            *state.explorer_path.lock() = None;
            crate::debug_log::qs_log(&format!("auto-jump skipped: already at {path}"));
            return;
        }
    }
    *state.explorer_path.lock() = None;
    crate::debug_log::qs_log(&format!("auto-jump: dialog {dialog:#x} -> {path}"));
    let applied = crate::commands::system::apply_path_to_dialog(state, dialog, &path);
    if applied {
        *LAST_APPLIED.lock() = Some((dialog, now_ms()));
        // The dialog moved by itself. Without this the box keeps resolving
        // `..` and half-typed names against the folder it has already left.
        let _ = app.emit("quickswitch://moved", ());
    } else if window::dialog_closing(dialog) {
        // The dialog the jump was meant for is going away — the user accepted
        // or cancelled it in the very instant the jump ran. Retrying a closed
        // dialog is pointless, and keeping the record would spend it on the
        // next dialog that gets focus, which is a completely unrelated one.
        crate::debug_log::qs_log("auto-jump: dialog closed, record dropped");
    } else {
        // Put it back so the next focus change retries instead of the user
        // having to redo the whole Explorer round trip.
        crate::debug_log::qs_log("auto-jump: apply failed, record kept for retry");
        *state.explorer_path.lock() = Some(rec);
    }
}

/// Whether a record survives a probe that read no location.
///
/// The rule is the same one that guards every jump — only a folder we actually
/// know may be used — so a record we wrote ourselves (we chose the folder and
/// handed it to Explorer) is kept, and a folder read back from a window that has
/// since stopped reporting one is dropped as stale.
fn blind_keeps(rec: &ExplorerRecord) -> bool {
    rec.ours
}

/// Remember a folder Kestrel is about to show in Explorer.
///
/// `reveal_path` and opening a directory result both end up as
/// `explorer.exe <folder>`, where the foreground window arrives before its
/// shell view has a document. The folder is not guessed in that case — we chose
/// it — so it goes into the record up front, marked `ours`, and the blind probe
/// keeps it instead of dropping it (see the `None` arm above).
pub fn note_explorer_target(state: &Arc<AppState>, path: &str) {
    let p = std::path::Path::new(path);
    let dir = if p.is_dir() {
        Some(p.to_path_buf())
    } else {
        p.parent().map(|d| d.to_path_buf())
    };
    let Some(dir) = dir else { return };
    if !dir.is_dir() {
        return;
    }
    let dir = dir.to_string_lossy().to_string();
    *state.explorer_path.lock() = Some(ExplorerRecord {
        path: dir.clone(),
        at: now_ms(),
        ours: true,
    });
    crate::debug_log::qs_log(&format!("explorer target noted (opened by us): {dir}"));
}

// ---------------- Explorer location via Shell COM ----------------

/// Active folder of an Explorer window, via IShellWindows / IWebBrowser2.
fn explorer_location(target: HWND) -> Option<(isize, String)> {
    shell_location(0, target)
}

/// Active folder of *any* shell view owned by `pid`, newest first.
///
/// The fallback for a window the shell does not report under the handle we have:
/// Win11 hosts the tab strip and the navigation pane in their own windows, so an
/// exact-handle lookup on one of those finds no document at all.
fn explorer_location_by_pid(pid: u32) -> Option<(isize, String)> {
    shell_location(pid, 0)
}

/// The folder a window is showing.
///
/// Exact handle first, process second. Both are reads of the shell's own view;
/// neither guesses a path.
fn explorer_folder_for(win: HWND) -> Option<String> {
    if let Some((_, path)) = explorer_location(win) {
        return Some(path);
    }
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(win, &mut pid) };
    explorer_location_by_pid(pid).map(|(_, path)| path)
}

/// One walk of `IShellWindows`: `target` matches an exact window handle, `pid`
/// matches any window of that process. Exactly one of them is non-zero.
fn shell_location(pid: u32, target: HWND) -> Option<(isize, String)> {
    use windows::core::Interface;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_LOCAL_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::System::Variant::{VARIANT, VARIANT_0, VARIANT_0_0, VARIANT_0_0_0, VT_I4};
    use windows::Win32::UI::Shell::{IShellWindows, IWebBrowser2, ShellWindows};

    unsafe {
        let hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let inited = hr.is_ok();
        if !inited && hr.0 != 0x8001_0106u32 as i32 {
            // RPC_E_CHANGED_MODE means COM is already up in another mode: fine.
            return None;
        }
        let result = (|| {
            let sw: IShellWindows =
                CoCreateInstance(&ShellWindows, None, CLSCTX_LOCAL_SERVER).ok()?;
            let n = sw.Count().unwrap_or(0);
            // Every Explorer window *and tab* is an entry here, so a busy
            // desktop easily passes any fixed bound: this machine reports 70.
            // The old `0..n.min(64)` therefore never looked at the window the
            // user had just clicked when it sat past index 63 — the folder was
            // never recorded and, with it, the Explorer → dialog auto jump
            // stopped working with no error anywhere. Walk the whole list, and
            // newest first: the window just activated is appended last, so the
            // common case is one COM round trip.
            for i in (0..n.max(0)).rev() {
                let var = VARIANT {
                    Anonymous: VARIANT_0 {
                        Anonymous: core::mem::ManuallyDrop::new(VARIANT_0_0 {
                            vt: VT_I4,
                            wReserved1: 0,
                            wReserved2: 0,
                            wReserved3: 0,
                            Anonymous: VARIANT_0_0_0 { lVal: i },
                        }),
                    },
                };
                let Ok(disp) = sw.Item(&var) else { continue };
                let Ok(wb) = disp.cast::<IWebBrowser2>() else {
                    continue;
                };
                let Ok(h) = wb.HWND() else { continue };
                let hwnd = h.0;
                let matches = if target != 0 {
                    hwnd == target
                } else {
                    let mut owner = 0u32;
                    GetWindowThreadProcessId(hwnd, &mut owner);
                    owner == pid
                };
                if !matches {
                    continue;
                }
                let url = wb.LocationURL().map(|s| s.to_string()).unwrap_or_default();
                let p = file_url_to_path(&url);
                if !p.is_empty() {
                    return Some((hwnd, p));
                }
            }
            // Silence here used to look exactly like "Explorer has no folder
            // yet", which is a legitimate state. Say *how many* windows were
            // searched so a lookup that never reaches the target is visible in
            // the log instead of being blamed on timing.
            crate::debug_log::qs_log_verbose(&format!(
                "explorer location: {n} shell windows searched, no match for hwnd {target:#x} pid {pid}"
            ));
            None
        })();
        if inited {
            CoUninitialize();
        }
        result
    }
}

/// "file:///C:/My%20Docs" -> "C:\My Docs"
///
/// Explorer also puts network folders in this field. Measured on this machine
/// (2027-01-02):
///   `\\127.0.0.1\C$\Windows` -> `file://127.0.0.1/c$/Windows`
///   `\\localhost\C$\Windows` -> `file:///C$/Windows` (the shell drops the host)
/// Only `file:///` *with a drive colon* used to be accepted, so every share
/// became an empty path: Explorer trips never entered history and returning to
/// the dialog had no record to auto-jump to.
fn file_url_to_path(url: &str) -> String {
    let b = url.as_bytes();
    if b.len() < 5 || !b[..5].eq_ignore_ascii_case(b"file:") {
        return String::new();
    }
    let rest = &url[5..];
    let (host_raw, path_raw) = if let Some(after) = rest.strip_prefix("//") {
        match after.find('/') {
            Some(i) => (&after[..i], &after[i..]),
            None => (after, ""),
        }
    } else {
        ("", rest)
    };
    let host = percent_decode(host_raw);
    if host.contains(['/', '\\']) {
        return String::new();
    }
    let path = percent_decode(path_raw).replace('/', "\\");
    let is_drive = |p: &str| {
        let b = p.as_bytes();
        b.len() >= 3
            && b[0].is_ascii_alphabetic()
            && b[1] == b':'
            && (b[2] == b'\\' || b[2] == b'/')
    };
    let built = if host.is_empty() {
        if path.starts_with("\\\\") {
            // `file:////server/share/...`
            path
        } else {
            let p = path.trim_start_matches('\\');
            if is_drive(p) {
                p.to_string()
            } else if !p.is_empty() {
                // `file:///C$/Windows` came from a share on the local machine.
                format!("\\\\localhost\\{p}")
            } else {
                String::new()
            }
        }
    } else {
        let p = path.trim_start_matches('\\');
        if host.eq_ignore_ascii_case("localhost") && is_drive(p) {
            p.to_string()
        } else if p.is_empty() {
            String::new()
        } else {
            format!("\\\\{host}\\{p}")
        }
    };
    if !crate::state::is_absolute_folder(&built) {
        return String::new();
    }
    // Keep drive roots (`C:\`) and drop trailing separators everywhere else so
    // the path compares equal to the dialog's address-band text.
    let trimmed = built.trim_end_matches('\\');
    if trimmed.len() == 2 && trimmed.as_bytes()[1] == b':' {
        format!("{trimmed}\\")
    } else {
        trimmed.to_string()
    }
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut bytes = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Some(v) = std::str::from_utf8(&b[i + 1..i + 3])
                .ok()
                .and_then(|s| u8::from_str_radix(s, 16).ok())
            {
                bytes.push(v);
                i += 3;
                continue;
            }
        }
        bytes.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

// ---------------- Follower + positioning ----------------

/// Quick Switch chrome, in logical pixels, for one interface style.
///
/// Mirrors the `--qs-*` tokens of the same skin in `src/launcher/styles.css`.
/// The two cannot be imported from each other (one is CSS, one is Rust), so
/// `scripts/test-qs-geo.mjs` parses both and fails the build when a number
/// drifts. `bar` includes the style's top margin, because that margin is part
/// of the height the window has to reserve.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct QsMetrics {
    pub bar: f64,
    pub hairline: f64,
    pub header: f64,
    pub row: f64,
    pub foot: f64,
}

impl QsMetrics {
    /// Everything above and below the result rows, plus the 6px gap to the
    /// dialog. Forgetting the header is what once sliced the last row in half.
    fn chrome(self) -> f64 {
        self.bar + self.hairline + self.header + self.foot + 6.0
    }
}

/// Per-style Quick Switch metrics (design draft, `docs/design/style-preview.html`).
pub fn qs_metrics(style: &str) -> QsMetrics {
    match style {
        "apple" => QsMetrics {
            bar: 58.0,
            hairline: 0.0,
            header: 24.0,
            row: 40.0,
            foot: 32.0,
        },
        "material" => QsMetrics {
            bar: 52.0,
            hairline: 0.0,
            header: 56.0,
            row: 56.0,
            foot: 34.0,
        },
        "ant" => QsMetrics {
            bar: 42.0,
            hairline: 1.0,
            header: 32.0,
            row: 40.0,
            foot: 30.0,
        },
        _ => QsMetrics {
            bar: 48.0,
            hairline: 1.0,
            header: 32.0,
            row: 40.0,
            foot: 32.0,
        },
    }
}

/// Compute the geometry (x, y, width, height) of the box glued to the
/// bottom-center of the dialog. Width is two thirds of the dialog width;
/// height shows `rows` history records. Clamped to the visible work area.
///
/// `style` picks the skin's rhythm: the four styles no longer share a row
/// height, so the window has to be sized from the same table the stylesheet
/// uses (DPP §7.1).
///
/// `scale` is the cached device pixel ratio: reading it from the window would
/// be a round trip to the UI thread, and this runs on every follower tick.
pub fn compute_qs_geometry(
    hwnd: HWND,
    rows: u32,
    scale: f64,
    style: &str,
) -> Option<(i32, i32, u32, u32)> {
    let mut rect = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    if unsafe { GetWindowRect(hwnd, &mut rect) } == 0 {
        return None;
    }
    let scale = if scale.is_finite() && scale > 0.0 {
        scale
    } else {
        1.0
    };
    let wa = window::monitor_work_area(hwnd);
    let wa_w = (wa.2 - wa.0).max(320);
    let dlg_w = rect.right - rect.left;
    let width = ((dlg_w * 2) / 3).clamp(320, wa_w);
    let m = qs_metrics(style);
    let chrome = m.chrome();
    let row_h = m.row;
    let h_full = ((chrome + row_h * rows.max(1) as f64) * scale) as i32;
    // Minimum height that still shows exactly one result row.
    let h_min = ((chrome + row_h) * scale) as i32;
    // Never taller than the work area itself.
    let h_full = h_full.min((wa.3 - wa.1).max(h_min));
    let gap = (6.0 * scale) as i32;
    // Shrinking to the exact remaining space left the footer bar sliced in
    // half. Quantise to whole result rows instead: bar + hairline + n rows +
    // footer always fits, so the last row is never clipped.
    let row_px = row_h * scale;
    let chrome_px = chrome * scale;
    let (x, y, w, h) = place_box(
        (rect.left, rect.top, rect.right, rect.bottom),
        wa,
        width,
        h_full,
        h_min,
        gap,
        row_px,
        chrome_px,
    );
    Some((x, y, w as u32, h as u32))
}

/// Where the box goes for one dialog rectangle, in screen pixels.
///
/// Split out of `compute_qs_geometry` so the edge policy can be checked without
/// a desktop: the arithmetic here decides whether the box is glued under the
/// dialog, flipped above it, or (as a last resort) overlapping it, and every
/// branch has to stay inside the work area.
///
/// Preference order:
///  1. below the dialog, full height
///  2. below, shrunk to whole rows (down to one visible row)
///  3. above the dialog, full height
///  4. above, shrunk to whole rows (still glued to the dialog)
///  5. only then overlap the dialog, aligned to the work-area top.
#[allow(clippy::too_many_arguments)]
fn place_box(
    dlg: (i32, i32, i32, i32),
    wa: (i32, i32, i32, i32),
    width: i32,
    h_full: i32,
    h_min: i32,
    gap: i32,
    row_px: f64,
    chrome_px: f64,
) -> (i32, i32, i32, i32) {
    let (dlg_l, dlg_t, dlg_r, dlg_b) = dlg;
    let dlg_w = dlg_r - dlg_l;
    // Shrinking to the exact remaining space left the footer bar sliced in
    // half. Quantise to whole result rows instead: bar + hairline + n rows +
    // footer always fits, so the last row is never clipped.
    let snap_rows = |avail: i32| -> i32 {
        let n = ((avail as f64 - chrome_px) / row_px).floor().max(1.0);
        (chrome_px + row_px * n) as i32
    };
    // Bottom-center anchor, kept inside the work area on both sides.
    let mut x = dlg_l + (dlg_w - width) / 2;
    x = x.clamp(wa.0, (wa.2 - width).max(wa.0));

    let y_below = dlg_b + gap;
    let space_below = wa.3 - y_below;
    if space_below >= h_full {
        return (x, y_below, width, h_full);
    }
    if space_below >= h_min {
        let h = snap_rows(space_below).min(space_below).max(h_min);
        return (x, y_below, width, h);
    }
    let space_above = dlg_t - gap - wa.1;
    if space_above >= h_full {
        return (x, dlg_t - gap - h_full, width, h_full);
    }
    if space_above >= h_min {
        let h = snap_rows(space_above).min(space_above).max(h_min);
        return (x, dlg_t - gap - h, width, h);
    }
    // Overlap the dialog, flush with the top of the work area.
    (x, wa.1, width, h_full)
}

/// Apply a computed geometry (session start / re-attach).
///
/// Skips the move when the window is already there, and moves it in one
/// synchronous call when it is not. Both halves are about flicker: this runs on
/// every return to the dialog, and `set_size` + `set_position` are two
/// asynchronous requests to the UI thread — they re-send `WM_WINDOWPOSCHANGED`,
/// resize the WebView and repaint, so asking for the same rectangle the window
/// already has made the box blink each time the user clicked back into the
/// dialog. Quantised geometry also means "already there" is the common case.
pub fn position_for_dialog(win: WebviewWindow, hwnd: HWND, rows: u32, scale: f64, style: &str) {
    let Some((x, y, w, h)) = compute_qs_geometry(hwnd, rows, scale, style) else {
        return;
    };
    let Ok(qs) = win.hwnd() else {
        return;
    };
    if crate::win::window_rect(qs.0 as isize) == Some((x, y, w, h)) {
        return;
    }
    // Deliberately no `set_min_size` here. It used to relax the minimum on
    // every call, and tao implements it as "store the constraint, then
    // re-apply the current inner size" — i.e. a second, redundant resize on a
    // window the user is looking at, on every return to the dialog. The
    // minimum is relaxed once by the show path, which runs while the window is
    // still hidden (see `ui::show_quick_switch_at`), and every caller of this
    // function already has a session that went through it.
    if crate::win::set_bounds(qs.0 as isize, x, y, w, h) {
        return;
    }
    // The raw call was refused (the window is going away, most likely).
    let _ = win.set_size(tauri::PhysicalSize::new(w, h));
    let _ = win.set_position(tauri::PhysicalPosition::new(x, y));
}

/// Wait until a dialog window is actually on screen. Dialogs are created
/// hidden and only shown a moment later, so attaching while hidden gives a
/// stale rect — and used to make the box disappear instantly.
fn wait_dialog_visible(hwnd: HWND, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    loop {
        unsafe {
            if IsWindow(hwnd) == 0 {
                return false;
            }
            if IsWindowVisible(hwnd) != 0 && IsIconic(hwnd) == 0 {
                return true;
            }
        }
        if Instant::now() >= deadline {
            return false;
        }
        std::thread::sleep(Duration::from_millis(15));
    }
}

/// Wait until the dialog's rectangle stops changing.
///
/// The shell builds the view *after* the frame is on screen and the common
/// dialog grows once when that view lays out. Measuring the first rectangle
/// means the box is shown at the wrong height and resized on the follower's
/// next tick — a visible resize right after it appears, repeated on every open.
///
/// Three identical samples (~32 ms) or the budget, whichever comes first.
pub fn wait_dialog_settled(hwnd: HWND, budget: Duration) -> bool {
    let deadline = Instant::now() + budget;
    let mut prev: Option<(i32, i32, u32, u32)> = None;
    let mut same = 0u8;
    loop {
        let Some(cur) = crate::win::window_rect(hwnd) else {
            return false;
        };
        if prev == Some(cur) {
            same += 1;
            if same >= 2 {
                return true;
            }
        } else {
            same = 0;
            prev = Some(cur);
        }
        if Instant::now() >= deadline {
            return false;
        }
        std::thread::sleep(Duration::from_millis(16));
    }
}

/// Does the dialog own a visible popup of its own?
///
/// "The dialog is disabled" is only a proxy for "a modal question is open".
/// The shell also disables the dialog while it builds its view right after
/// opening, and while it navigates a folder — and at open that lasts longer
/// than the debounce below. Stepping aside on that made the box hide, come
/// back and hide again, which is the "it still blinks a few times when the
/// dialog opens" report. A real modal is a window *owned by the dialog* and
/// visible on its own, so that is what gets checked.
fn owns_visible_popup(dialog: HWND) -> bool {
    const GW_OWNER: u32 = 4;
    POPUP_OWNER.store(dialog, Ordering::Relaxed);
    POPUP_FOUND.store(false, Ordering::Relaxed);
    unsafe { EnumWindows(scan_popup_cb, 0) };
    POPUP_FOUND.load(Ordering::Relaxed)
}

static POPUP_OWNER: AtomicIsize = AtomicIsize::new(0);
static POPUP_FOUND: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

extern "system" fn scan_popup_cb(hwnd: HWND, _l: LPARAM) -> BOOL {
    const GW_OWNER: u32 = 4;
    if unsafe { crate::win::GetWindow(hwnd, GW_OWNER) } != POPUP_OWNER.load(Ordering::Relaxed) {
        return 1;
    }
    unsafe {
        if IsWindowVisible(hwnd) != 0 && IsWindowEnabled(hwnd) != 0 {
            POPUP_FOUND.store(true, Ordering::Relaxed);
            return 0;
        }
    }
    1
}

/// The one rule for stepping aside: the dialog is disabled *and* it has put a
/// question of its own on screen, and that has lasted past the debounce.
fn steps_aside(disabled: bool, popup_up: bool, waited_ms: u64) -> bool {
    disabled && popup_up && waited_ms >= MODAL_STEP_ASIDE_MS
}

/// Hand the running session to another dialog that is still on screen.
///
/// Returns the new binding, or `None` when nobody qualifies (the caller then
/// ends the session). Retargeting never *shows* the window: if the box was
/// hidden it stays hidden until the user activates the new dialog, which is
/// when a foreground event will attach it properly. Forcing a show here would
/// grab focus out of whatever the user is typing in.
fn hand_over_dialog(app: &AppHandle, state: &Arc<AppState>, gone: HWND) -> Option<HWND> {
    // `gone` may be destroyed or merely hidden. The caller decides whether
    // to forget its dismissal: a hidden dialog can come back and must keep
    // the user's "close the box" decision, a destroyed one must not.
    let candidates = quick_switch_candidates(state.self_pid, gone);
    let mut fg_pid = 0u32;
    unsafe {
        GetWindowThreadProcessId(GetForegroundWindow(), &mut fg_pid);
    }
    let next = choose_next_dialog(&candidates, fg_pid, &state.qs_dismissed_snapshot())?;
    crate::debug_log::qs_log(&format!(
        "follower: dialog {gone:#x} gone -> hand over to {next:#x}"
    ));
    crate::ui::retarget_quick_switch(app, state, next);
    Some(next)
}

/// Drop the attached session and get the box off screen.
fn end_session(app: &AppHandle, state: &Arc<AppState>) {
    state
        .qs_active
        .store(false, std::sync::atomic::Ordering::Relaxed);
    // Hand the dialog its own outline back. A dialog that is really gone makes
    // this a no-op; one the app keeps alive (hidden, not destroyed) would
    // otherwise carry Kestrel's change for the rest of its life.
    if let Some(d) = *state.dialog.lock() {
        crate::win::restore_window_border(d);
    }
    *state.dialog.lock() = None;
    // Only the departed dialog's takeover is forgotten, never a live one's: the
    // timestamps are per dialog now, and the pointer above only names the one
    // this session was serving.
    DIALOG_SINCE
        .lock()
        .retain(|(h, _)| unsafe { IsWindow(*h) } != 0);
    // An Explorer folder browsed for a dialog that is now gone has no target
    // left, and auto jump would otherwise pair it with the next dialog that
    // takes focus — a different question the user never answered.
    *state.explorer_path.lock() = None;
    // Dismissal records are managed by the caller: a *destroyed* dialog must
    // forget its own (HWNDs get recycled), while a merely hidden one must
    // keep it so the box does not spring back when the dialog reappears.
    //
    // Hide unconditionally. This used to run only when the cached
    // `launcher_visible` flag said the box was up, and that flag is written by
    // three different threads (the attach worker, the blur confirmation, the
    // hotkey). One lost update left the box on screen with no dialog behind it
    // *and no owner*: the binding is cleared two lines above, so no later tick
    // ever looks at that window again — the "对话框关了，QS 还在" report.
    // `hide_launcher` is idempotent, and the launcher role is excluded because
    // it owns the window through `launcher_override`.
    if !state.launcher_override.load(Ordering::Relaxed) {
        crate::ui::hide_launcher(app);
    }
}

/// How long a disabled dialog has to stay disabled before the box steps aside.
/// The shell dips the flag for a few frames on every folder navigation; a
/// real modal question stays up for far longer.
const MODAL_STEP_ASIDE_MS: u64 = 120;

/// How often the follower re-reads the box's band. A read, not a placement: an
/// already-pinned box costs nothing, so this can run often enough to notice a
/// window that got re-created with a fresh style.
const PIN_CHECK_MS: u64 = 500;

/// How long a *foreign* application has to own the foreground before the box
/// steps aside.
///
/// A taskbar click, an alt-tab, a UAC prompt stealing focus for a frame — all of
/// them read "another app" for a moment. Hiding on the first sample would make
/// the box blink on every app switch, which is the class of bug this build is
/// removing, not adding.
const FOREIGN_STEP_MS: u64 = 300;

fn spawn_follower(app: AppHandle, state: Arc<AppState>) {
    crate::supervise_forever("kestrel-qs-follow", move || {
        // Last target handed to the window: (x, y, width, height). Only an
        // early-out — whether the window actually has to move is decided by
        // reading its real rectangle, so a move issued by another path (the
        // launcher handing the window back, a settings change) is not invisible
        // here.
        let mut last: Option<(i32, i32, u32, u32)> = None;
        // Which dialog those cached values belong to. A foreground event or
        // a hand-over can change `state.dialog` between two ticks; every
        // cached value below is per-dialog and must be dropped when it does.
        let mut last_h: Option<HWND> = None;
        // Last seen dialog rectangle. As long as it does not change there is
        // nothing to follow: recomputing the geometry every tick used to ask
        // the UI thread for the scale factor 60 times a second, which starved
        // the WebView and showed up as stutter.
        let mut last_rect = RECT {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        let mut last_rows = u32::MAX;

        // A dialog that exists but is not on screen is usually a freshly
        // created one (shown a few hundred ms later) or one that is closing
        // (hidden just before it is destroyed). Both look identical, so wait a
        // short grace period instead of killing the session — killing it
        // immediately made the box flash and vanish on every dialog open.
        let mut hidden_since: Option<Instant> = None;
        // Set when the box is pulled off screen because the dialog was
        // minimised, so it can be restored together with the dialog.
        let mut hidden_for_iconic = false;
        // Set when a modal child of the dialog (a confirmation, a rename
        // prompt, the shell's "folder already exists" question) disabled it, so
        // the box steps aside while the question is up and returns after.
        let mut stepped_aside_for_modal = false;
        // How long the dialog has been disabled. The shell disables a dialog
        // for a few frames while it navigates, and stepping aside on the first
        // disabled sample turned folder browsing into a blink: hide, come back,
        // hide again. Only a question that stays up counts.
        let mut disabled_since: Option<Instant> = None;
        // Band watchdog. Quick Switch lives in the topmost band while it is
        // attached (see `win::pin_above_all`); this reads the bit a few times a
        // second and only spends a window call when it is actually gone. The
        // whole "glue the box above the dialog" repair machinery that used to
        // live here is gone on purpose: every one of its placements was a
        // repaint of a translucent window, and the repair loop *was* the flash.
        let mut last_pin_check = Instant::now() - Duration::from_secs(1);
        // Set while the box is off screen because a *different application*
        // owns the foreground, so it can come back when the dialog's app does.
        // Deliberately not "another window of the same app": clicking the
        // canvas or the dialog's title bar is exactly the case the box has to
        // survive.
        let mut stepped_aside_foreign = false;
        let mut foreign_since: Option<Instant> = None;
        // Handle-recycling watchdog, sampled once a second.
        let mut last_class_check = Instant::now() - Duration::from_secs(1);
        // Field diagnostic: how often the box was placed, re-placed or
        // shown/hidden in the last few seconds. "It still flickers" is a
        // report about frequency, so the log has to carry one — a single
        // number separates "a placement on every drag frame" (expected) from
        // "a placement 60 times a second while nothing moves" (the bug).
        let mut last_summary = Instant::now();
        let mut n_geom = 0u32;
        let mut n_pin = 0u32;
        let mut n_show = 0u32;
        let mut n_hide = 0u32;
        let mut was_visible = false;
        loop {
            // A bound dialog is being followed: 16 ms is what makes a drag look
            // attached. With no binding the loop only waits for one to appear
            // (the attach path shows the box itself), and 62 wakeups a second
            // were a permanent tax on a laptop for nothing.
            let bound = state.dialog.lock().is_some();
            std::thread::sleep(Duration::from_millis(if bound { 16 } else { 120 }));
            let Some(win) = crate::ui::launcher(&app) else {
                continue;
            };
            // No binding but the box is still up in Quick Switch mode: the
            // session lost its dialog without going through `end_session`.
            // Every branch below is keyed off the binding, so nothing else
            // would ever take that window off screen — it would sit there
            // until the user happened to open another dialog. Collect it here.
            // (`launcher_visible` is deliberately not consulted: it is the flag
            // that can go stale, and the real window state is what matters.)
            let orphaned = orphaned_box(
                state.dialog.lock().is_some(),
                state.qs_active.load(Ordering::Relaxed),
                state.launcher_override.load(Ordering::Relaxed),
            );
            if orphaned {
                crate::debug_log::qs_log("follower: no binding left -> hide orphaned box");
                crate::ui::hide_launcher(&app);
                last_h = None;
                last = None;
                hidden_since = None;
                hidden_for_iconic = false;
                continue;
            }
            let visible_now = crate::ui::launcher_visible(&state);
            if visible_now != was_visible {
                was_visible = visible_now;
                if visible_now {
                    n_show += 1;
                } else {
                    n_hide += 1;
                }
            }
            if last_summary.elapsed() >= Duration::from_secs(5) {
                last_summary = Instant::now();
                if n_geom + n_pin + n_show + n_hide > 0 {
                    crate::debug_log::qs_log(&format!(
                        "qs 5s: geom={n_geom} pin={n_pin} show={n_show} hide={n_hide}"
                    ));
                    n_geom = 0;
                    n_pin = 0;
                    n_show = 0;
                    n_hide = 0;
                }
            }
            let Some(h) = *state.dialog.lock() else {
                last_h = None;
                hidden_since = None;
                hidden_for_iconic = false;
                last = None;
                last_rect = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                last_rows = u32::MAX;
                continue;
            };

            // All follower state is per-dialog. Without this reset, hiding
            // the box because A was minimised and then switching to B would
            // make the "restored" branch re-show the box a second time under
            // B — clearing the user's query and grabbing focus.
            if Some(h) != last_h {
                last_h = Some(h);
                stepped_aside_foreign = false;
                foreign_since = None;
                hidden_since = None;
                hidden_for_iconic = false;
                stepped_aside_for_modal = false;
                // Per-dialog as well: a modal timer started on the previous
                // dialog must not carry over (a second dialog that is also
                // disabled would inherit the elapsed time and skip the
                // debounce).
                disabled_since = None;
                last = None;
                last_rect = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                last_rows = u32::MAX;
            }

            // The global launcher owns the shared window right now. Keep the
            // binding — that is what lets the box return when the launcher
            // closes — but do not touch the window at all: resizing it would
            // fight the launcher's own layout, and hiding it would take the
            // launcher off screen while the user is typing in it.
            if state.launcher_override.load(Ordering::Relaxed) {
                if unsafe { IsWindow(h) } == 0 {
                    // Even while the global launcher owns the window, keep
                    // the *binding* alive for another dialog if there is one:
                    // closing the launcher must resume the box under the
                    // dialog that still exists.
                    state.forget_qs_dialog(h);
                    state.forget_stepped(h);
                    if hand_over_dialog(&app, &state, h).is_none() {
                        *state.dialog.lock() = None;
                        last_h = None;
                    }
                }
                hidden_since = None;
                hidden_for_iconic = false;
                last = None;
                last_rect = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                last_rows = u32::MAX;
                continue;
            }

            let exists = unsafe { IsWindow(h) != 0 };
            let on_screen = exists && unsafe { IsWindowVisible(h) != 0 };
            let iconic = exists && unsafe { IsIconic(h) != 0 };

            // The handle may have been recycled by a window that has nothing to
            // do with the dialog we bound to (a dialog closes, the number is
            // handed to the next window created). `IsWindow` then keeps saying
            // "alive" and the box follows a stranger. Sampled once a second —
            // a `GetClassNameW` per tick on a handle we already trust is not
            // worth it.
            if exists && last_class_check.elapsed() >= Duration::from_millis(1000) {
                last_class_check = Instant::now();
                let class = class_name(h);
                if class != "#32770" {
                    crate::debug_log::qs_log(&format!(
                        "follower: {h:#x} is {class:?} now, not a dialog -> end session"
                    ));
                    state.forget_qs_dialog(h);
                    state.forget_stepped(h);
                    end_session(&app, &state);
                    last_h = None;
                    last = None;
                    hidden_since = None;
                    hidden_for_iconic = false;
                    continue;
                }
            }

            // Really destroyed: hand the box to another dialog that is still
            // open, or end the session if there is none.
            //
            // Closing A while B is still on screen used to hide the box for
            // good. Windows usually raises B and sends a foreground event,
            // but if focus goes to an owner/main window instead (very common
            // with modal chains) no #32770 event ever arrives, and the user
            // has to click B once to get the box back — precisely the "does
            // not appear when it should" case.
            if !exists {
                state.forget_qs_dialog(h);
                state.forget_stepped(h);
                stepped_aside_for_modal = false;
                if hand_over_dialog(&app, &state, h).is_some() {
                    hidden_since = None;
                    hidden_for_iconic = false;
                    last = None;
                    last_rect = RECT {
                        left: 0,
                        top: 0,
                        right: 0,
                        bottom: 0,
                    };
                    last_rows = u32::MAX;
                    continue;
                }
                crate::debug_log::qs_log(&format!("follower: dialog {h:#x} destroyed -> hide"));
                end_session(&app, &state);
                hidden_since = None;
                hidden_for_iconic = false;
                last = None;
                last_rect = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                last_rows = u32::MAX;
                continue;
            }

            // Minimised: get out of the way, but keep the binding so the
            // box returns when the dialog is restored.
            if iconic {
                hidden_since = None;
                if crate::ui::launcher_visible(&state) {
                    hidden_for_iconic = true;
                    // Restoring the dialog brings the box back — and that has to
                    // be the same session (see `resumed` in `handle_foreground`).
                    state.mark_stepped(h);
                    crate::ui::hide_launcher(&app);
                }
                continue;
            }

            // Blocked by a modal of its own: a confirmation, a rename prompt,
            // the shell's "folder already exists" question. Windows disables
            // the owner for as long as that modal is up, and a disabled dialog
            // takes nothing the box writes — leaving the box on screen
            // promising "pick a folder" while the dialog ignores it. Step
            // aside, keep the binding, come back once it is answered.
            //
            // Only a box that was actually on screen is remembered, so a box
            // the user had already dismissed is not resurrected here.
            //
            // The same flag dips for a few frames whenever the shell
            // navigates a folder, so the step-aside waits for it to stay down.
            // Reacting to the first sample made browsing blink: hide, resume,
            // hide again, each round trip replaying the enter animation.
            //
            // A disabled dialog without a popup of its own is *busy*, not
            // asking anything: the shell disables it while it builds the view
            // at open, and that window is longer than the debounce. Requiring
            // the popup is what keeps the box still while the dialog initialises.
            let disabled_now = unsafe { IsWindowEnabled(h) } == 0;
            let popup_up = disabled_now && owns_visible_popup(h);
            if disabled_now {
                hidden_since = None;
            }
            if popup_up {
                let since = *disabled_since.get_or_insert_with(Instant::now);
                if steps_aside(true, true, since.elapsed().as_millis() as u64)
                    && crate::ui::launcher_visible(&state)
                {
                    crate::debug_log::qs_log(&format!(
                        "follower: dialog {h:#x} disabled for {}ms by a modal -> hide",
                        since.elapsed().as_millis()
                    ));
                    stepped_aside_for_modal = true;
                    // The return (follower's resume, or the foreground event
                    // the modal hands back) is a resume, not a new session.
                    state.mark_stepped(h);
                    crate::ui::hide_launcher(&app);
                }
                continue;
            }
            disabled_since = None;
            if stepped_aside_for_modal {
                stepped_aside_for_modal = false;
                last = None;
                last_rect = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                last_rows = u32::MAX;
                // Back under the dialog without taking the caret: the user was
                // answering the dialog, not our box.
                if !state.is_qs_dismissed(h) {
                    crate::debug_log::qs_log("follower: modal closed -> box back");
                    crate::ui::resume_quick_switch(&app, &state, false);
                }
                continue;
            }

            // Exists but not on screen yet (or already fading out).
            if !on_screen {
                let since = *hidden_since.get_or_insert_with(Instant::now);
                if since.elapsed() > Duration::from_millis(1500) {
                    // A dialog that stays hidden this long is either closing
                    // or tucked away by its app. If another dialog is still
                    // on screen, the box belongs there rather than vanishing;
                    // the hidden one keeps its dismissal state in case it
                    // comes back.
                    if hand_over_dialog(&app, &state, h).is_some() {
                        hidden_since = None;
                        hidden_for_iconic = false;
                        last = None;
                        last_rect = RECT {
                            left: 0,
                            top: 0,
                            right: 0,
                            bottom: 0,
                        };
                        last_rows = u32::MAX;
                        continue;
                    }
                    crate::debug_log::qs_log(&format!(
                        "follower: dialog {h:#x} hidden for {}ms -> hide",
                        since.elapsed().as_millis()
                    ));
                    end_session(&app, &state);
                    hidden_since = None;
                    hidden_for_iconic = false;
                    last = None;
                    last_rect = RECT {
                        left: 0,
                        top: 0,
                        right: 0,
                        bottom: 0,
                    };
                    last_rows = u32::MAX;
                }
                continue;
            }
            hidden_since = None;

            // Restored from the taskbar: bring the box back as it was. `resume`
            // rather than a fresh attach — the dialog just regained the
            // foreground, so the caret belongs to the dialog and whatever the
            // user had typed in the box has to survive.
            if hidden_for_iconic {
                hidden_for_iconic = false;
                last = None;
                last_rect = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                last_rows = u32::MAX;
                crate::ui::resume_quick_switch(&app, &state, true);
                continue;
            }

            if !crate::ui::launcher_visible(&state) {
                // Off screen: nothing to hold in band, and a pending step-aside
                // belongs to a session that is no longer up.
                stepped_aside_foreign = false;
                foreign_since = None;
                continue;
            }

            let qs_hwnd = win.hwnd().ok().map(|q| q.0 as isize);

            // Band and foreground policy. This replaces the whole repair engine
            // that used to live here (strikes, holds, re-placements): every one
            // of its placements repainted a translucent window, and the repair
            // loop *was* the flash.
            //
            // 1. While attached, the box sits in the topmost band. The three
            //    triggers the user reported — clicking the dialog's title bar,
            //    dragging the dialog, clicking outside it — all raise windows of
            //    the dialog's own app, and those windows are opaque: measured as
            //    `hitBox=false` with `IsWindowVisible=true`, i.e. the whole box
            //    buried. No amount of re-ordering inside the plain band can climb
            //    out of that; the topmost band can.
            // 2. The box only makes sense while its dialog's app is what the user
            //    is looking at. A *different application* in front makes it step
            //    aside instead of floating over that app. Another window of the
            //    same app does not count — that is the canvas click the box has
            //    to survive.
            if let Some(q) = qs_hwnd {
                let fg = unsafe { crate::win::GetForegroundWindow() };
                let same_app = fg == 0
                    || fg == h
                    || fg == q
                    || unsafe { crate::win::GetAncestor(fg, crate::win::GA_ROOT) } == q
                    || crate::win::same_process(fg, h);

                if stepped_aside_foreign {
                    if !same_app {
                        continue;
                    }
                    stepped_aside_foreign = false;
                    foreign_since = None;
                    last = None;
                    last_rect = RECT {
                        left: 0,
                        top: 0,
                        right: 0,
                        bottom: 0,
                    };
                    last_rows = u32::MAX;
                    crate::debug_log::qs_log("follower: dialog's app back in front -> box back");
                    crate::ui::resume_quick_switch(&app, &state, false);
                    continue;
                }

                if !same_app {
                    // Debounced: a taskbar click or an alt-tab reads "foreign"
                    // for a frame or two, and stepping aside on the first sample
                    // would make the box blink on every app switch.
                    let since = *foreign_since.get_or_insert_with(Instant::now);
                    if since.elapsed() >= Duration::from_millis(FOREIGN_STEP_MS) {
                        stepped_aside_foreign = true;
                        foreign_since = None;
                        last = None;
                        last_rect = RECT {
                            left: 0,
                            top: 0,
                            right: 0,
                            bottom: 0,
                        };
                        last_rows = u32::MAX;
                        crate::debug_log::qs_log(
                            "follower: another app in front -> box steps aside",
                        );
                        // Record *why* the box left. Without this the return
                        // activation reads as a first sight (`Show`): no folder
                        // jump, and the box takes the keyboard off the dialog
                        // the user just clicked back into.
                        state.mark_stepped(h);
                        crate::ui::hide_launcher(&app);
                    }
                    continue;
                }
                foreign_since = None;

                if last_pin_check.elapsed() >= Duration::from_millis(PIN_CHECK_MS) {
                    last_pin_check = Instant::now();
                    // tao re-applies its own style whenever a window flag
                    // changes, so the frame clean has to be repeated, not only
                    // done once at show time. Idempotent: a clean window issues
                    // no call, and a pinned window issues no placement.
                    let (rs, rc) = {
                        let s = state.settings.read();
                        (s.style.clone(), s.corner_radius)
                    };
                    crate::win::clean_window_frame(q, crate::win::qs_corner_rounds(&rs, rc));
                    if !crate::win::is_topmost(q) {
                        n_pin += 1;
                        crate::win::pin_above_all(q);
                        crate::debug_log::qs_log(
                            "follower: box left the topmost band -> pinned back",
                        );
                    }
                }
            }

            // Follow the dialog: only touch the window when something
            // actually changed (repeated set_size / set_position cause
            // visible flicker).
            let rows = state.settings.read().qs_visible_rows;
            let style = state.settings.read().style.clone();
            let mut rect = RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            };
            let got_rect = unsafe { GetWindowRect(h, &mut rect) } != 0;
            let moved = !got_rect
                || rect.left != last_rect.left
                || rect.top != last_rect.top
                || rect.right != last_rect.right
                || rect.bottom != last_rect.bottom;
            if !moved && rows == last_rows && last.is_some() {
                // The dialog did not move: nothing to recompute.
                continue;
            }

            let scale = crate::ui::launcher_scale(&state);
            let Some(target) = compute_qs_geometry(h, rows, scale, &style) else {
                continue;
            };
            // Decide from the box's real rectangle, not from `last`: anything
            // else may have moved it (the launcher handing the window back, a
            // settings change), and re-sending a rectangle the window already
            // has still costs a `WM_WINDOWPOSCHANGED`, a WebView resize and a
            // repaint — visible as a blink.
            if qs_hwnd.and_then(crate::win::window_rect) != Some(target) {
                let (x, y, w, hh) = target;
                crate::debug_log::qs_log(&format!("follower: apply geom ({x},{y},{w},{hh})"));
                // One synchronous call, not `win.set_size` + `win.set_position`:
                // tao posts both with `SWP_ASYNCWINDOWPOS`, so on a busy webview
                // thread every drag frame queued another move and the box trailed
                // the dialog. Fall back to the window setters if the raw call is
                // refused (e.g. the window is already being destroyed).
                let applied = match qs_hwnd {
                    Some(q) => crate::win::set_bounds(q, x, y, w, hh),
                    None => false,
                };
                if !applied {
                    let _ = win.set_size(tauri::PhysicalSize::new(w, hh));
                    let _ = win.set_position(tauri::PhysicalPosition::new(x, y));
                }
                n_geom += 1;
            }
            last = Some(target);
            last_rect = rect;
            last_rows = rows;
        }
    });
}

/// Is the box on screen with nothing behind it?
///
/// The follow loop is keyed entirely off `state.dialog`; once that binding is
/// gone every branch below skips, so a window left visible at that point is
/// never looked at again by anyone. That is the "对话框关了，QS 还在" report: a
/// box sitting on the desktop with no dialog, no owner and no way to dismiss it
/// (blur is ignored while `qs_active`, so clicking the desktop does nothing).
///
/// Three ways in, all of them real: `end_session` cleared the binding but its
/// hide was gated on a cached flag; a hide lost a race with a show; the window
/// was never hidden because the handle got recycled for a stranger. So the
/// decision is taken from what is *known* here rather than from any single flag,
/// and the follower re-checks it every tick.
fn orphaned_box(bound: bool, qs_active: bool, launcher_owning: bool) -> bool {
    !bound && qs_active && !launcher_owning
}

#[cfg(test)]
mod tests {
    use super::{
        attach_action, blind_keeps, bump_late_gen, choose_next_dialog, file_url_to_path,
        late_gen_is_current, orphaned_box, place_box, record_follows_dialog, return_follows_shell,
        steps_aside, AttachAction, FgSource,
    };
    use crate::state::ExplorerRecord;

    const A: isize = 0x1111;
    const B: isize = 0x2222;
    const C: isize = 0x3333;

    #[test]
    fn a_busy_dialog_does_not_push_the_box_aside() {
        // The shell disables the dialog while it builds the view at open and
        // while it navigates. That is not a question, however long it lasts:
        // stepping aside there is the "blinks when the dialog opens" report.
        assert!(!steps_aside(true, false, 0));
        assert!(!steps_aside(true, false, 5_000));
    }

    #[test]
    fn a_real_modal_steps_aside_only_after_the_debounce() {
        assert!(!steps_aside(true, true, 0));
        assert!(!steps_aside(true, true, 119));
        assert!(steps_aside(true, true, 120));
        // Enabled dialog with a popup still on screen: nothing to step aside for.
        assert!(!steps_aside(false, true, 5_000));
    }

    #[test]
    fn only_returning_to_the_same_dialog_may_move_it() {
        // A fresh dialog, a second dialog taking over, and a box the user hid
        // must never navigate anything on their own.
        assert!(AttachAction::Refresh.jumps());
        assert!(!AttachAction::Show.jumps());
        assert!(!AttachAction::Retarget.jumps());
        assert!(!AttachAction::StayHidden.jumps());
    }

    #[test]
    fn a_box_that_stepped_aside_comes_back_as_a_return_trip() {
        // The reported bug: the user clicked an Explorer window, the box
        // stepped aside, and clicking back into the dialog neither brought the
        // box back without stealing the keyboard nor applied the folder — the
        // action was classified as `Show`, whose whole point is "this dialog is
        // new, do not touch it".
        let a = A as super::HWND;
        assert_eq!(
            attach_action(Some(a), a, false, false, true),
            AttachAction::Resume
        );
        assert!(AttachAction::Resume.jumps());
        // Same dialog, no step aside (the box was pulled off screen by the
        // dialog's own modal): still a first sight, still no jumping.
        assert_eq!(
            attach_action(Some(a), a, false, false, false),
            AttachAction::Show
        );
        // A dismissal outranks the step aside.
        assert_eq!(
            attach_action(Some(a), a, false, true, true),
            AttachAction::StayHidden
        );
    }

    #[test]
    fn a_folder_browsed_before_the_dialog_opened_does_not_count() {
        // The reported bug: a folder seen 27 s earlier, then a brand-new save
        // dialog dragged to it. The record predates the dialog, so it is not an
        // answer about this dialog.
        assert!(!record_follows_dialog(1_000, 28_000));
        assert!(!record_follows_dialog(1_000, 0));
        // Browsed while the dialog was already up, then came back: that is the
        // gesture the feature is for.
        assert!(record_follows_dialog(28_000, 27_000));
    }

    #[test]
    fn a_return_trip_starts_at_the_shell_itself() {
        // Browse Explorer, come straight back: follows, however long the browse
        // took — there is no clock in the rule any more.
        assert!(return_follows_shell(FgSource::Explorer));
        // Clicking our own box and then back is still the same trip.
        assert!(return_follows_shell(FgSource::Ours));
        // Explored, then checked a browser tab, then came back: the folder is
        // not what the user returned from.
        assert!(!return_follows_shell(FgSource::Other));
    }

    /// K-09: `reveal` hands Explorer a folder we already know, and Explorer goes
    /// foreground before its shell view has a document, so the probe reads
    /// nothing on that first activation. That record must survive the blind
    /// probe; a record read out of a window that now reports nothing is stale.
    #[test]
    fn a_blind_probe_keeps_only_the_folder_we_handed_over() {
        let mine = ExplorerRecord {
            path: r"C:\work".into(),
            at: 1_000,
            ours: true,
        };
        let seen = ExplorerRecord {
            ours: false,
            ..mine.clone()
        };
        assert!(blind_keeps(&mine));
        assert!(!blind_keeps(&seen));
    }

    #[test]
    fn a_first_dialog_gets_a_full_attach() {
        assert_eq!(
            attach_action(None, A, false, false, false),
            AttachAction::Show
        );
    }

    #[test]
    fn returning_to_the_same_dialog_only_refreshes() {
        assert_eq!(
            attach_action(Some(A), A, true, false, false),
            AttachAction::Refresh
        );
        // Box was hidden (dismissed session, launcher detour): show again.
        assert_eq!(
            attach_action(Some(A), A, false, false, false),
            AttachAction::Show
        );
    }

    #[test]
    fn switching_to_a_second_dialog_retargets_without_restarting() {
        assert_eq!(
            attach_action(Some(A), B, true, false, false),
            AttachAction::Retarget
        );
        // Nothing on screen to move: a fresh attach is needed instead.
        assert_eq!(
            attach_action(Some(A), B, false, false, false),
            AttachAction::Show
        );
    }

    #[test]
    fn a_dismissed_dialog_stays_hidden_but_keeps_its_binding() {
        for prev in [None, Some(A), Some(B)] {
            for visible in [true, false] {
                assert_eq!(
                    attach_action(prev, A, visible, true, false),
                    AttachAction::StayHidden
                );
            }
        }
    }

    #[test]
    fn handover_prefers_the_foreground_process() {
        // z-order says B first, but the user's attention is in C's process.
        let candidates = [(B, 20), (C, 30)];
        assert_eq!(choose_next_dialog(&candidates, 30, &[]), Some(C));
        assert_eq!(choose_next_dialog(&candidates, 20, &[]), Some(B));
    }

    #[test]
    fn handover_falls_back_to_z_order() {
        let candidates = [(B, 20), (C, 30)];
        assert_eq!(choose_next_dialog(&candidates, 0, &[]), Some(B));
        assert_eq!(choose_next_dialog(&candidates, 99, &[]), Some(B));
    }

    #[test]
    fn handover_never_resurrects_a_dismissed_box() {
        let candidates = [(A, 10), (B, 20), (C, 30)];
        assert_eq!(choose_next_dialog(&candidates, 10, &[A]), Some(B));
        assert_eq!(choose_next_dialog(&candidates, 0, &[A, B, C]), None);
        // A dismissed foreground dialog does not block the other one.
        assert_eq!(choose_next_dialog(&candidates, 10, &[B]), Some(A));
    }

    #[test]
    fn handover_with_no_other_dialog_ends_the_session() {
        assert_eq!(choose_next_dialog(&[], 0, &[]), None);
    }

    /// The candidate scan is only exercised when a session ends. Run it once
    /// against the real desktop to make sure the Win32 predicates behave and
    /// that a disabled modal owner never shows up as a hand-over target.
    #[test]
    #[ignore = "inspects the live desktop"]
    fn candidate_scan_only_returns_usable_dialogs() {
        let self_pid = std::process::id();
        let found = super::quick_switch_candidates(self_pid, 0);
        println!("qs candidates: {found:?}");
        for (h, pid) in found {
            assert_ne!(pid, self_pid, "our own windows are never candidates");
            assert_eq!(super::class_name(h), "#32770");
            unsafe {
                assert_ne!(super::IsWindowVisible(h), 0);
                assert_eq!(super::IsIconic(h), 0);
                assert_ne!(super::IsWindowEnabled(h), 0, "disabled modal owner");
            }
        }
    }

    #[test]
    fn a_second_slow_dialog_does_not_cancel_the_first_poller() {
        let a = bump_late_gen(A);
        let _b = bump_late_gen(B);
        assert!(late_gen_is_current(A, a), "B's event must not supersede A");
        let a2 = bump_late_gen(A);
        assert!(!late_gen_is_current(A, a));
        assert!(late_gen_is_current(A, a2));
        assert!(late_gen_is_current(B, _b));
    }

    // ---- Edge placement (QS box vs. dialog and screen edges) ----
    //
    // Material metrics at 100%: chrome = bar 52 + hairline 0 + header 56 +
    // foot 34 + 6 gap = 148, row = 56. Four rows = 372, one row = 204.
    const CHROME: f64 = 148.0;
    const ROW: f64 = 56.0;
    const H_FULL: i32 = 372;
    const H_MIN: i32 = 204;
    const GAP: i32 = 6;
    const WA: (i32, i32, i32, i32) = (0, 0, 1920, 1040);

    fn place(
        dlg: (i32, i32, i32, i32),
        wa: (i32, i32, i32, i32),
        width: i32,
    ) -> (i32, i32, i32, i32) {
        place_box(dlg, wa, width, H_FULL, H_MIN, GAP, ROW, CHROME)
    }

    #[test]
    fn room_below_keeps_the_box_glued_under_the_dialog() {
        let (x, y, w, h) = place((100, 100, 900, 500), WA, 600);
        assert_eq!((y, w, h), (506, 600, H_FULL));
        // Bottom-center, and never wider than the dialog.
        assert_eq!(x, 100 + (800 - 600) / 2);
    }

    #[test]
    fn tight_below_shrinks_by_whole_rows_only() {
        // Only 334 px below the dialog: three rows fit, not the full four.
        let (_, y, _, h) = place((100, 100, 900, 700), WA, 600);
        assert_eq!(y, 706, "still glued under the dialog");
        assert_eq!(h, (CHROME + 3.0 * ROW) as i32);
        assert!(h <= WA.3 - y, "never spills past the work area");
        assert_eq!((h - CHROME as i32) % ROW as i32, 0, "whole rows only");
    }

    #[test]
    fn at_the_bottom_edge_the_box_flips_above_the_dialog() {
        let (_, y, _, h) = place((100, 800, 900, 1040), WA, 600);
        assert_eq!(h, H_FULL);
        assert_eq!(y, 800 - GAP - H_FULL, "mirror of the gap below");
        assert!(y >= WA.1);
    }

    #[test]
    fn a_one_row_box_still_fits_at_the_edge() {
        // 230 px below: less than the full box, more than one row.
        let (_, y, _, h) = place((100, 100, 900, 804), WA, 600);
        assert_eq!(y, 810);
        assert_eq!(h, (CHROME + ROW) as i32);
        assert!(y + h <= WA.3);
    }

    #[test]
    fn with_no_room_on_either_side_it_overlaps_flush_with_the_top() {
        // Work area barely taller than the dialog: h_full is clamped by the
        // caller to the work-area height, and the box sits at its top.
        let wa = (0, 0, 1920, 300);
        let (_, y, _, h) = place_box((100, 0, 900, 300), wa, 600, 300, H_MIN, GAP, ROW, CHROME);
        assert_eq!((y, h), (wa.1, 300));
        assert_eq!(y + h, wa.3);
    }

    #[test]
    fn a_dialog_near_the_right_edge_keeps_the_box_on_screen() {
        let (x, _, w, _) = place((1500, 100, 1900, 500), WA, 600);
        assert_eq!(x, 1920 - 600, "clamped to the work-area right edge");
        assert_eq!(x + w, 1920);
    }

    #[test]
    fn a_box_wider_than_the_work_area_starts_at_its_left_edge() {
        let (x, _, w, _) = place((0, 100, 100, 500), (0, 0, 500, 1040), 500);
        assert_eq!((x, w), (0, 500));
    }

    #[test]
    fn a_box_with_no_dialog_behind_it_is_collected() {
        // The reported bug: binding gone, box still up, nothing left to hide it.
        assert!(orphaned_box(false, true, false));
    }

    #[test]
    fn a_bound_box_is_never_collected() {
        assert!(!orphaned_box(true, true, false));
    }

    #[test]
    fn the_global_launcher_is_not_an_orphan() {
        // Same window, same `qs_active == false`, but the launcher owns it: it
        // has no dialog binding *by design* and must stay on screen.
        assert!(!orphaned_box(false, true, true));
        assert!(!orphaned_box(false, false, false));
    }

    #[test]
    fn turns_explorer_file_urls_into_local_and_network_paths() {
        // Local drive URLs (the old supported shape).
        assert_eq!(file_url_to_path("file:///C:/My%20Docs"), "C:\\My Docs");
        assert_eq!(file_url_to_path("FILE:///c:/"), "c:\\");
        assert_eq!(
            file_url_to_path("file://localhost/C:/Windows"),
            "C:\\Windows"
        );
        // Network shares: measured on this machine, Explorer's LocationURL is
        // `file://host/share/...` for a remote host, and drops localhost into
        // `file:///Share/...` (no host, no drive colon).
        assert_eq!(
            file_url_to_path("file://127.0.0.1/c$/Windows"),
            "\\\\127.0.0.1\\c$\\Windows"
        );
        assert_eq!(
            file_url_to_path("file:///C$/Windows"),
            "\\\\localhost\\C$\\Windows"
        );
        assert_eq!(
            file_url_to_path("file://nas/My%20Share/Sub/"),
            "\\\\nas\\My Share\\Sub"
        );
        assert_eq!(
            file_url_to_path("file://127.0.0.1/C%24/Windows"),
            "\\\\127.0.0.1\\C$\\Windows"
        );
        assert_eq!(
            file_url_to_path("file:////nas/Media/Sub"),
            "\\\\nas\\Media\\Sub"
        );
        // Not a folder URL / not a rooted folder: empty, like before.
        assert_eq!(file_url_to_path("https://example.com"), "");
        assert_eq!(file_url_to_path("file://nas/"), "");
        assert_eq!(file_url_to_path("file:///"), "");
        assert_eq!(file_url_to_path(""), "");
    }

    /// Explorer's live `LocationURL()` for a network folder must resolve all
    /// the way back to the UNC path, for both a hostname URL and the hostless
    /// localhost form. Opens and closes its own Explorer windows.
    #[test]
    #[ignore = "opens Explorer windows on screen"]
    #[allow(clippy::zombie_processes)] // explorer.exe hands off to the running shell, waiting would block
    fn reads_a_live_explorers_network_folder() {
        use super::super::{GetWindowTextW, PostMessageW};
        use super::{
            class_name, explorer_folder_for, EnumWindows, IsWindowVisible, BOOL, HWND, LPARAM,
        };

        struct Ctx {
            wanted: String,
            found: HWND,
        }
        extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = unsafe { &mut *(lparam as *mut Ctx) };
            if ctx.found != 0 || class_name(hwnd) != "CabinetWClass" {
                return 1;
            }
            unsafe {
                if IsWindowVisible(hwnd) == 0 {
                    return 1;
                }
                let mut buf = [0u16; 512];
                let n = GetWindowTextW(hwnd, buf.as_mut_ptr(), 512);
                let t = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
                if t.contains(&ctx.wanted) {
                    ctx.found = hwnd;
                    return 0;
                }
            }
            1
        }
        fn find_explorer(wanted: &str, timeout_ms: u64) -> HWND {
            let deadline =
                std::time::Instant::now() + std::time::Duration::from_millis(timeout_ms);
            while std::time::Instant::now() < deadline {
                let mut ctx = Ctx {
                    wanted: wanted.to_string(),
                    found: 0,
                };
                unsafe {
                    EnumWindows(cb, &mut ctx as *mut Ctx as LPARAM);
                }
                if ctx.found != 0 {
                    return ctx.found;
                }
                std::thread::sleep(std::time::Duration::from_millis(100));
            }
            0
        }

        let share_for = |tail: &str, host: &str| -> (std::path::PathBuf, String) {
            let name = format!("kestrel-unc-probe-{}-{tail}", std::process::id());
            let local = std::env::temp_dir().join(name);
            std::fs::create_dir_all(&local).expect("probe folder");
            // temp_dir() is the 8.3 path (`TYLERZ~1`); Explorer reports the
            // long spelling, so build the expected share from the long path.
            let long = std::fs::canonicalize(&local).expect("canonical probe folder");
            let tail_win = long
                .to_string_lossy()
                .strip_prefix("\\\\?\\C:\\")
                .expect("temp dir is on C:")
                .to_string();
            (local, format!("\\\\{host}\\C$\\{tail_win}"))
        };
        for (tail, host) in [("local-a", "localhost"), ("remote-b", "127.0.0.1")] {
            let (local, share) = share_for(tail, host);
            let title = local
                .file_name()
                .expect("probe folder name")
                .to_string_lossy()
                .to_string();
            let _ = std::process::Command::new("explorer.exe")
                .arg(&share)
                .spawn()
                .expect("start explorer");
            let hwnd = find_explorer(&title, 8_000);
            assert_ne!(hwnd, 0, "no Explorer window appeared for {share}");
            let mut got = None;
            for _ in 0..80 {
                got = explorer_folder_for(hwnd);
                if let Some(p) = got.as_deref() {
                    if crate::state::same_folder(p, &share) {
                        break;
                    }
                }
                std::thread::sleep(std::time::Duration::from_millis(100));
            }
            println!("{share} -> {got:?}");
            assert!(
                got.as_deref()
                    .map(|p| crate::state::same_folder(p, &share))
                    .unwrap_or(false),
                "Explorer's network location did not resolve to {share}: {got:?}"
            );
            unsafe { PostMessageW(hwnd, 0x0010, 0, 0) };
            std::thread::sleep(std::time::Duration::from_millis(300));
            let _ = std::fs::remove_dir(&local);
        }
    }
}
