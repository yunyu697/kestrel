//! Window lifecycle, tray icon and launcher placement.

use crate::state::AppState;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

/// The one handle the background watchers need.
///
/// The foreground hook and the frame guard run on their own threads, started
/// before any window exists. They still have to be able to hide a window or
/// clean a frame, so the app handle is parked here once at setup instead of
/// being threaded through `AppState` (which is read from everywhere and does
/// not need to know about the shell).
static APP: once_cell::sync::OnceCell<AppHandle> = once_cell::sync::OnceCell::new();

pub fn remember_app(app: &AppHandle) {
    let _ = APP.set(app.clone());
}

fn app() -> Option<&'static AppHandle> {
    APP.get()
}

/// Hide the launcher when the foreground has moved to another application.
///
/// `WindowEvent::Focused(false)` is the primary signal and stays the primary
/// signal, but it is an event on *our* window procedure: when activation moves
/// in a way that never reaches it (measured on this machine — the launcher was
/// on screen, a Qt application took the foreground, no blur event arrived, and
/// the box stayed up), the window outlives its own focus. The foreground hook
/// sees that move regardless of who reports it, so it is the backstop.
pub fn hide_if_launcher_blurred(why: &str) {
    let Some(app) = app() else { return };
    let Some(state) = app.try_state::<Arc<AppState>>() else {
        return;
    };
    if state.qs_active.load(Ordering::Relaxed) {
        return; // an attached Quick Switch session owns the window
    }
    let Some(win) = launcher(app) else { return };
    if !win.is_visible().unwrap_or(false) {
        return;
    }
    let fg = crate::win::window::foreground();
    if fg != 0 && same_window(fg, &win) {
        return; // still ours (the webview host can own the foreground)
    }
    // The same shell bounce a blur has to tolerate: Windows hands the
    // foreground to the desktop for a moment right after a show.
    if shown_recently(SHELL_SETTLE_MS) {
        if fg == 0 {
            return;
        }
        let class = crate::win::class_name(fg);
        if SHELL_CLASSES.iter().any(|c| class.eq_ignore_ascii_case(c)) {
            return;
        }
    }
    crate::debug_log::qs_log(&format!("foreground moved away ({why}) -> close_launcher"));
    // Window calls belong on the event loop thread; the hook that calls this
    // runs on its own.
    let _ = app.run_on_main_thread(move || {
        let Some(app) = self::app().cloned() else {
            return;
        };
        let Some(state) = app.try_state::<Arc<AppState>>() else {
            return;
        };
        let Some(win) = launcher(&app) else { return };
        // Clean before hiding: the caption DWM composed into the surface while
        // the window was deactivating is still in the shadow margin, and a
        // hidden window keeps showing it on the next show otherwise.
        crate::win::shape_window(&win, crate::win::WindowShape::InsetCard);
        if let Ok(h) = win.hwnd() {
            crate::win::redraw_frame(h.0 as isize);
            crate::win::repaint_after_present(h.0 as isize);
        }
        close_launcher(&app, &state);
    });
}

/// When the shared window was last shown, and how many times.
///
/// The launcher is shown by a global shortcut, which is delivered while
/// another window still owns the foreground. Windows happily hands the focus
/// to us and then gives it back to the previous window a moment later (a
/// browser finishing activation, the shell restoring itself). Appearing and
/// vanishing within one sentence is what "the shortcut does not wake it up"
/// looks like from the outside, so a fresh show gets a short grace period: a
/// focus loss inside it takes the focus back instead of hiding the window.
///
/// `SHOW_GEN` lets a delayed dismissal tell whether the window it was
/// scheduled for is still the current one — a new show must cancel it.
static SHOW_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static LAST_SHOW: once_cell::sync::Lazy<parking_lot::Mutex<Option<std::time::Instant>>> =
    once_cell::sync::Lazy::new(|| parking_lot::Mutex::new(None));

/// How long a freshly shown window is protected from a focus loss.
const SHOW_GRACE_MS: u64 = 400;
/// How long a focus loss has to survive before the window is hidden.
const BLUR_CONFIRM_MS: u64 = 220;
/// Window classes that mean "no application has the foreground": the desktop
/// and the shell. Losing the foreground to one of these right after a show is
/// the window being *deactivated*, not the user moving on — see
/// [`dismiss_after_blur`].
const SHELL_CLASSES: [&str; 3] = ["Progman", "WorkerW", "Shell_TrayWnd"];
/// For this long after a show, a focus loss to the shell is taken back instead
/// of dismissing the window.
const SHELL_SETTLE_MS: u64 = 1_500;

fn mark_shown() {
    *LAST_SHOW.lock() = Some(std::time::Instant::now());
    SHOW_GEN.fetch_add(1, Ordering::SeqCst);
}

/// Attaching is single-flight.
///
/// Three threads can ask for it: the serial foreground-event worker, the
/// follower (modal answered, dialog restored) and the hotkey worker (Ctrl+G).
/// Without a lock two of them run the whole show path at once — two mode
/// events, two `show()` calls, two geometry passes — and the user sees
/// the box drawn twice.
static ATTACH_LOCK: once_cell::sync::Lazy<parking_lot::Mutex<()>> =
    once_cell::sync::Lazy::new(|| parking_lot::Mutex::new(()));

/// How long the frontend gets to confirm it has switched into Quick Switch mode.
/// Past this the window is shown anyway: a wedged webview must not leave the
/// user with no box at all.
const QS_READY_BUDGET: std::time::Duration = std::time::Duration::from_millis(150);

/// Generation currently awaited from the frontend; `0` means nobody is waiting.
static QS_WAIT_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
/// Last generation the frontend confirmed.
static QS_READY: once_cell::sync::Lazy<(parking_lot::Mutex<u64>, parking_lot::Condvar)> =
    once_cell::sync::Lazy::new(|| (parking_lot::Mutex::new(0), parking_lot::Condvar::new()));

/// Arm the ready handshake and return the generation to wait for.
fn arm_qs_ready() -> u64 {
    static SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let gen = SEQ.fetch_add(1, Ordering::SeqCst) + 1;
    QS_WAIT_GEN.store(gen, Ordering::SeqCst);
    gen
}

/// The webview has committed its Quick Switch layout.
///
/// Called from the frontend right after it flips `data-qs` / `data-enter`: that
/// is the moment the box can be painted correctly, so it is what the show path
/// waits for instead of a fixed sleep.
pub fn note_qs_ready() {
    let gen = QS_WAIT_GEN.load(Ordering::SeqCst);
    if gen == 0 {
        // Nobody is waiting. A late ack must not satisfy the *next* wait.
        return;
    }
    let (lock, cv) = &*QS_READY;
    *lock.lock() = gen;
    cv.notify_all();
}

fn wait_qs_ready(gen: u64, budget: std::time::Duration) -> bool {
    let (lock, cv) = &*QS_READY;
    let deadline = std::time::Instant::now() + budget;
    let mut seen = lock.lock();
    loop {
        if *seen >= gen {
            return true;
        }
        let left = deadline.saturating_duration_since(std::time::Instant::now());
        if left.is_zero() {
            return false;
        }
        if cv.wait_for(&mut seen, left).timed_out() && *seen < gen {
            return false;
        }
    }
}

fn disarm_qs_ready() {
    QS_WAIT_GEN.store(0, Ordering::SeqCst);
}

/// Whether a show happened so recently that a focus loss is noise, not intent.
pub fn in_show_grace() -> bool {
    shown_recently(SHOW_GRACE_MS)
}

/// Whether the window was shown less than `ms` ago.
fn shown_recently(ms: u64) -> bool {
    LAST_SHOW
        .lock()
        .map(|t| t.elapsed() < std::time::Duration::from_millis(ms))
        .unwrap_or(false)
}

/// Take the foreground back after a spurious focus loss.
///
/// `WebviewWindow::set_focus` goes through `SetForegroundWindow`, which Windows
/// refuses when the calling process is not already in front — exactly the case
/// here, because the window just lost the foreground. `window::activate`
/// attaches to the current foreground thread first, which makes the call
/// legal, and is the same helper the result list already uses.
pub fn reclaim_focus(app: &AppHandle) {
    let Some(win) = launcher(app) else { return };
    if let Ok(h) = win.hwnd() {
        crate::win::window::activate(h.0 as isize);
    }
    set_topmost(app, true);
}

/// Does the launcher have to restore its own size and minimum?
///
/// The shared window is one window in two roles, so "is it visible" says
/// nothing about which role it is in: a Quick Switch box is visible too, at
/// ~300×230 with a 260×140 minimum. Skipping the restore there left the
/// launcher rendered inside the box's frame. Split out so the rule is a test,
/// not a comment.
fn launcher_needs_footprint(visible: bool, was_box: bool) -> bool {
    !visible || was_box
}

/// Hide the window once the focus loss has been confirmed.
///
/// A single `Focused(false)` is not proof that the user moved on: the shell and
/// browsers bounce the foreground for a few dozen milliseconds while they
/// settle. Waiting briefly and re-checking turns those bounces into a no-op,
/// while a real click elsewhere still dismisses the launcher.
pub fn dismiss_after_blur(app: AppHandle) {
    let gen = SHOW_GEN.load(Ordering::SeqCst);
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(BLUR_CONFIRM_MS));
        if SHOW_GEN.load(Ordering::SeqCst) != gen {
            return; // a newer show superseded this dismissal
        }
        let Some(state) = app.try_state::<Arc<AppState>>() else {
            return;
        };
        if state.qs_active.load(Ordering::Relaxed) {
            return;
        }
        let Some(win) = launcher(&app) else { return };
        if !win.is_visible().unwrap_or(false) {
            return;
        }
        if win.is_focused().unwrap_or(false) {
            return; // the focus came back on its own
        }
        // Losing the foreground to the desktop or the taskbar is not a click
        // somewhere else: it is what Windows reports when a window is
        // activated and then deactivated again with nothing taking its place.
        // Observed in the field as four shows in thirty seconds, three of them
        // ending on `Progman` about a second after appearing — the launcher
        // looked like it refused to open. Take the foreground back instead,
        // and only while the show is still fresh.
        if shown_recently(SHELL_SETTLE_MS) {
            let fg = crate::win::window::foreground();
            // Nothing owns the foreground at all. Windows reports this for a
            // moment while a fresh show settles, and it means the same thing
            // as the desktop holding it: the window was deactivated with
            // nothing taking its place. Treating it as a dismissal is what
            // made the launcher appear and vanish right after a double Ctrl.
            if fg == 0 {
                crate::debug_log::qs_log("blur with no foreground -> reclaim focus");
                reclaim_focus(&app);
                return;
            }
            if !same_window(fg, &win) {
                let class = crate::win::class_name(fg);
                if SHELL_CLASSES.iter().any(|c| class.eq_ignore_ascii_case(c)) {
                    crate::debug_log::qs_log(&format!("blur to shell ({class}) -> reclaim focus"));
                    reclaim_focus(&app);
                    return;
                }
            }
        }
        crate::debug_log::qs_log("blur confirmed -> close_launcher");
        // Same call a hotkey close makes: if a Quick Switch session was
        // suspended by the launcher, it comes back instead of being silently
        // downgraded to "the next foreground event re-attaches it" (which
        // cleared the query). Closing the launcher one way and the other must
        // not mean two different things.
        close_launcher(&app, &state);
    });
}

/// Whether `fg` is the given window or one of its children (a WebView2 host
/// window can own the foreground while the top-level window is active).
fn same_window(fg: isize, win: &WebviewWindow) -> bool {
    let Ok(own) = win.hwnd() else { return false };
    let own = own.0 as isize;
    if fg == own {
        return true;
    }
    unsafe { crate::win::GetAncestor(fg, crate::win::GA_ROOT) == own }
}

/// Set the box's always-on-top state.
///
/// Cheap and idempotent: `win::set_topmost` compares the window's actual
/// `WS_EX_TOPMOST` bit first and issues `SetWindowPos` only on a real
/// transition, so callers may invoke this freely on every activation without
/// repainting the window.
pub fn set_topmost(app: &AppHandle, on: bool) {
    if let Some(win) = launcher(app) {
        if let Ok(h) = win.hwnd() {
            crate::win::set_topmost(h.0 as isize, on);
        }
    }
}

pub fn launcher(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("launcher")
}

/// Whether the launcher is on screen, from the cached flag.
///
/// Avoids `WebviewWindow::is_visible()`, which is a synchronous round trip to
/// the UI thread and was called from the 60 Hz follower loop.
pub fn launcher_visible(state: &Arc<AppState>) -> bool {
    state
        .launcher_visible
        .load(std::sync::atomic::Ordering::Relaxed)
}

/// Cached device pixel ratio of the launcher window.
///
/// `WebviewWindow::scale_factor()` is a round trip to the UI thread as well;
/// the value only changes on a DPI change, so it is measured when the window
/// is shown and reused afterwards.
pub fn launcher_scale(state: &Arc<AppState>) -> f64 {
    let bits = state.scale_bits.load(std::sync::atomic::Ordering::Relaxed);
    if bits == 0 {
        return 1.0;
    }
    let scale = f32::from_bits(bits) as f64;
    if scale.is_finite() && scale > 0.0 {
        scale
    } else {
        1.0
    }
}

/// Refresh the cached device pixel ratio of the launcher window.
fn refresh_scale(app: &AppHandle, state: &Arc<AppState>) {
    if let Some(win) = launcher(app) {
        if let Ok(s) = win.scale_factor() {
            state
                .scale_bits
                .store((s as f32).to_bits(), std::sync::atomic::Ordering::Relaxed);
        }
    }
}

pub fn settings_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("settings")
}

pub fn show_launcher(app: &AppHandle, state: &Arc<AppState>) {
    // Suspend any attached Quick Switch session instead of ending it.
    //
    // The launcher and the box share one window, so only one of them can be
    // on screen at a time — but they are *sessions*, not a single mode. The
    // dialog handle stays bound and `launcher_override` tells the follower to
    // leave the window alone; closing the launcher then puts the box straight
    // back under the dialog the user was working in. Clearing `dialog` here
    // (which is what this used to do) threw the session away, so after a
    // detour through the global search bar the box never came back.
    let bound = state.dialog.lock().is_some();
    // Captured before the flag is cleared: the shared window is one window in
    // two roles, and `launcher_visible` cannot tell them apart — it is true for
    // a box that is on screen too. Skipping the resize in that case left the
    // launcher rendered inside a ~300×230 box (tray "show" while a dialog had
    // the box attached).
    let was_box = state
        .qs_active
        .swap(false, std::sync::atomic::Ordering::Relaxed);
    crate::debug_log::qs_log(&format!(
        "show_launcher (suspends QS, bound={bound}, was_box={was_box})"
    ));
    state
        .launcher_override
        .store(true, std::sync::atomic::Ordering::Relaxed);
    let Some(win) = launcher(app) else { return };
    let visible = state
        .launcher_visible
        .load(std::sync::atomic::Ordering::Relaxed);
    if launcher_needs_footprint(visible, was_box) {
        // Restore the normal launcher footprint (Quick Switch shrinks it).
        let _ = win.set_min_size(Some(tauri::LogicalSize::new(520.0, 320.0)));
        let _ = win.set_size(tauri::LogicalSize::new(780.0, 540.0));
        // Only a launcher coming out of hiding gets centred: re-centring a
        // window the user has already moved would be a jump they did not ask
        // for.
        if !visible {
            let _ = win.center();
        }
    }
    crate::debug_log::qs_log_verbose("show: sized");
    // K-160: the arena's pages are resident after load, but a launcher that sat
    // unused for minutes gets them trimmed, and the swap-in landed on the first
    // query (76 ms against 14 ms). Touch them on every summon, off this thread
    // and after a short delay so the window's own show and first paint are not
    // competing with a few thousand page faults. A no-op when the arena is not
    // built yet — the load path warms it in that case.
    {
        let idx = std::sync::Arc::clone(&state.index);
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(40));
            if let Some((pages, ms)) = idx.touch_arena() {
                crate::debug_log::qs_log(&format!(
                    "index: arena re-touched {pages} pages in {ms}ms"
                ));
            }
        });
    }
    // The grace period has to start *before* the window appears. `show()`,
    // the topmost change and `set_focus()` all reach the window procedure
    // asynchronously, so a focus change can be reported while the show is
    // still in progress; with `mark_shown` at the end those events were
    // judged against the *previous* show and the window hid itself a moment
    // after appearing.
    mark_shown();
    // Topmost *before* the window appears. Setting it after `show()` leaves one
    // frame with the launcher in the normal band, i.e. underneath whichever
    // window happens to be in front — the flash on a double Ctrl.
    set_topmost(app, true);
    // tao leaves `WS_CAPTION` on a frameless window, so DWM draws the 1 px
    // border Win 11 puts around captioned windows. On the rounded card it reads
    // as a rectangle around the window, and every placement repaints it.
    //
    // Square window, rounded card — see [`crate::win::WindowShape`]. The rect is
    // 18–30 px wider than the card on every side, so a DWM round halo lands in
    // the empty margin and reads as a translucent panel wrapped around the card
    // ("这外面这一层透明框").
    //
    // Twice on purpose: once before the window appears, so it never paints a
    // frame, and once after `show()` — measured `style=0x14cf0000` with the
    // caption back one millisecond after a pre-show strip, because tao answers
    // the visible-flag change by writing its whole style. Both calls are no-ops
    // when the style already matches.
    crate::win::shape_window(&win, crate::win::WindowShape::InsetCard);
    // The webview's default background must be transparent, not white: the page
    // leaves the whole shadow margin empty and those pixels composite against
    // whatever the controller was created with. `transparent(true)` sets it
    // once at creation; re-applying it on every show is what makes the open
    // independent of a creation path that ended up opaque (measured: a settings
    // window created after startup showed a white margin with the card's shadow
    // painted on it, 252→234 over #fff).
    let _ = win.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));
    let _ = win.show();
    crate::win::shape_window(&win, crate::win::WindowShape::InsetCard);
    // Same reason as the settings window: repaint now, so nothing DWM composed
    // while the window was hidden (its caption) is left in the shadow margin.
    if let Ok(h) = win.hwnd() {
        crate::win::redraw_frame(h.0 as isize);
        crate::win::repaint_after_present(h.0 as isize);
    }
    // Every launcher show leaves one line: style, caption bits, corner policy
    // and the measured non-client thickness. The thickness is what a title bar
    // would be, so a regression is readable in the log without a screenshot.
    crate::win::audit_window_frames(app, "launcher shown");
    crate::debug_log::qs_log_verbose("show: shown");
    let _ = win.set_focus();
    crate::debug_log::qs_log_verbose("show: focused");
    state
        .launcher_visible
        .store(true, std::sync::atomic::Ordering::Relaxed);
    refresh_scale(app, state);
    crate::debug_log::qs_log_verbose("show: scale");
    let _ = app.emit("launcher://shown", ());
    crate::debug_log::qs_log_verbose("show: emitted");
    // A program installed a moment ago has to be searchable right away; this
    // costs one directory walk on a worker thread and nothing on the UI.
    crate::apps::refresh_if_stale(app, state);
}

/// Show the launcher glued below the captured file dialog in Quick Switch mode.
/// The window only becomes visible after the geometry is applied and the
/// frontend has switched to Quick Switch mode — otherwise it would briefly
/// display the normal launcher UI.
pub fn show_quick_switch(app: &AppHandle, state: &Arc<AppState>, hwnd: isize) {
    show_quick_switch_at(app, state, hwnd, true, true);
}

/// Attach the box to `hwnd`. `take_focus` is false when the box is merely
/// coming back after the launcher was closed: the user is returning to the
/// *dialog*, so stealing the caret into our own box would be wrong.
///
/// `fresh` says whether this is a new dialog (start with an empty box) or the
/// same one coming back after a detour — a modal question, a minimised window,
/// the global launcher. Coming back must not wipe a half-typed query nor
/// replay the list's enter animation: that reads as the box blinking.
pub(crate) fn show_quick_switch_at(
    app: &AppHandle,
    state: &Arc<AppState>,
    hwnd: isize,
    take_focus: bool,
    fresh: bool,
) {
    let Some(win) = launcher(app) else { return };
    // Single flight. Two threads can reach this point for the same dialog (a
    // foreground event racing the follower's resume); running the whole path
    // twice emits the mode event twice, shows twice and places twice.
    let _flight = ATTACH_LOCK.lock();
    // Already attached and on screen: another thread just finished this job.
    // Re-position only — emitting a mode event again would clear a query the
    // user has already typed.
    if state.qs_active.load(Ordering::Relaxed)
        && *state.dialog.lock() == Some(hwnd)
        && launcher_visible(state)
    {
        let (rows, style) = {
            let s = state.settings.read();
            (s.qs_visible_rows, s.style.clone())
        };
        crate::win::monitor::position_for_dialog(
            win.clone(),
            hwnd,
            rows,
            launcher_scale(state),
            &style,
        );
        if let Ok(h) = win.hwnd() {
            crate::win::pin_above_all(h.0 as isize);
        }
        crate::debug_log::qs_log(&format!(
            "show_qs hwnd={hwnd:#x} already attached -> reposition only"
        ));
        // A repeated ask still counts as "just shown": the focus loss that
        // follows a Ctrl+G on an open box is noise, not intent.
        mark_shown();
        return;
    }
    // Bind the box to this dialog FIRST: the follower thread keys off
    // `state.dialog` for following and for hiding when the dialog dies.
    // (The Ctrl+G path may reach here without the foreground monitor having
    // captured the dialog — forgetting this left the box glued to nothing.)
    *state.dialog.lock() = Some(hwnd);
    // An explicit attach (Ctrl+G, a launcher round trip) overrides an earlier
    // dismissal of *this* dialog. Other dialogs keep theirs: dismissing the
    // box on A must not silently re-enable it on B.
    state.forget_qs_dialog(hwnd);
    state
        .qs_active
        .store(true, std::sync::atomic::Ordering::Relaxed);
    // The window is no longer the global launcher's.
    state
        .launcher_override
        .store(false, std::sync::atomic::Ordering::Relaxed);
    // Bail out instead of showing a stale/global launcher window.
    refresh_scale(app, state);
    let scale = launcher_scale(state);
    // Measure the dialog only once its rectangle has stopped moving: the shell
    // grows the frame when its view lays out, and gluing the box to the first
    // rectangle shows it at the wrong height and resizes it a tick later.
    if fresh
        && !crate::win::monitor::wait_dialog_settled(hwnd, std::time::Duration::from_millis(160))
    {
        crate::debug_log::qs_log(&format!("show_qs hwnd={hwnd:#x} rect never settled"));
    }
    let (qs_rows, qs_style) = {
        let s = state.settings.read();
        (s.qs_visible_rows, s.style.clone())
    };
    let Some((x, y, w, h)) =
        crate::win::monitor::compute_qs_geometry(hwnd, qs_rows, scale, &qs_style)
    else {
        crate::debug_log::qs_log(&format!("show_qs hwnd={hwnd:#x} geometry FAILED"));
        // Nothing was shown, so the session is not running: leaving the flag
        // set would make every later foreground event think the box is up.
        state
            .qs_active
            .store(false, std::sync::atomic::Ordering::Relaxed);
        return;
    };
    crate::debug_log::qs_log(&format!("show_qs hwnd={hwnd:#x} geom=({x},{y},{w},{h})"));
    // Take the topmost band *before* the window appears.
    //
    // The box is a palette for a dialog whose own app can raise opaque windows
    // over it: Illustrator's canvas covers the dialog's rectangle, so any click
    // outside the dialog buried the whole box (measured: `hitBox=false` with
    // `IsWindowVisible=true`), and the follower then spent its time re-placing a
    // translucent window above a dialog that was itself buried — the flash, and
    // the "disappears for a while" pause when the repair could not stick.
    //
    // The topmost band is the only band a click cannot climb out of, and it is
    // available on this window (`set_topmost`). Setting it while the window is
    // still hidden means the first painted frame is already the final one: doing
    // it after `show()` leaves a frame in the normal band, i.e. underneath the
    // dialog the user is clicking.
    if let Ok(q) = win.hwnd() {
        crate::win::pin_above_all(q.0 as isize);
    }
    let _ = win.set_min_size(Some(tauri::LogicalSize::new(260.0, 140.0)));
    // One synchronous move while still hidden, so the first frame is already at
    // the final size and place. `set_size` + `set_position` reach the window
    // through the UI thread as two separate asynchronous requests, which left a
    // frame with the new size at the old position.
    //
    // Verified, not fire-and-forget: `set_min_size` is applied on tao's window
    // thread, so the `SetWindowPos` right after it can still be clamped by the
    // *previous* minimum (the launcher's 520×320). The box then appeared ~90 px
    // too tall and was corrected on the follower's first tick — a resize the
    // user sees. While the window is hidden the retry costs nothing.
    let placed = match win.hwnd() {
        Ok(q) => place_hidden(q.0 as isize, x, y, w, h),
        Err(_) => false,
    };
    if !placed {
        crate::debug_log::qs_log(&format!(
            "show_qs hwnd={hwnd:#x} window did not take ({x},{y},{w},{h})"
        ));
        let _ = win.set_size(tauri::PhysicalSize::new(w, h));
        let _ = win.set_position(tauri::PhysicalPosition::new(x, y));
    }
    let dirs = state.qs_history.lock().clone();
    // Arm the handshake *before* the event goes out, or a fast ack would land
    // while `QS_WAIT_GEN` is still 0 and be discarded as "nobody waiting".
    let ready_gen = arm_qs_ready();
    if fresh {
        let _ = app.emit("quickswitch://show", dirs);
    } else {
        // Same session returning: keep the query, the list and the caret.
        let _ = app.emit("quickswitch://resume", dirs);
    }
    // Show only once the frontend says it has switched to Quick Switch mode.
    //
    // This used to be a fixed 40 ms sleep, which is a guess: on a cold window
    // (the first dialog after start, a skin change) React's commit and the
    // style recalc take longer than any constant, and `show()` then caught the
    // launcher layout or an empty card — the frames the user reports as "it
    // blinks a few times when the dialog opens". The budget keeps a wedged
    // webview from leaving the user with no box at all.
    let ready = wait_qs_ready(ready_gen, QS_READY_BUDGET);
    disarm_qs_ready();
    if !ready {
        crate::debug_log::qs_log(&format!(
            "show_qs hwnd={hwnd:#x} no ready ack in {}ms -> showing anyway",
            QS_READY_BUDGET.as_millis()
        ));
    }
    let _ = win.show();
    // Same frame clean-up the launcher role applies: without it the box carries
    // the 1 px DWM border of a captioned window, drawn around a rounded card —
    // the "QS 在对话框上画了一个边框" report, and the part that flashes on every
    // re-placement.
    //
    // After `show()`, not before: `show()` changes the VISIBLE window flag, and
    // tao answers a flag change by writing the *whole* style back — caption
    // included. Cleaning while the window is still hidden was undone a
    // millisecond later, which is why the live window still reported
    // `GWL_STYLE=0x14cf0000` after every "fix".
    if let Ok(_h) = win.hwnd() {
        // The box's window rect IS the card, so the corner policy follows the
        // card's own radius: `SystemArc8` for the styles whose radius is DWM's
        // 8 px, `PageArc` for the bigger ones (`apple` 14, `material` 20), where
        // the page draws the silhouette instead of letting DWM chord it.
        let (rs, rc) = {
            let s = state.settings.read();
            (s.style.clone(), s.corner_radius)
        };
        let shape = if crate::win::qs_corner_rounds(&rs, rc) {
            crate::win::WindowShape::SystemArc8
        } else {
            crate::win::WindowShape::PageArc
        };
        crate::win::shape_window(&win, shape);
    }
    // Cancels a dismissal still pending from the launcher that just closed.
    mark_shown();
    // Re-assert the band after the style clean: `SetWindowLongW` +
    // `SWP_FRAMECHANGED` is a window change like any other, and tao answers it
    // from its own cache. Cheap (a read, no window call when it already holds).
    if let Ok(h) = win.hwnd() {
        crate::win::pin_above_all(h.0 as isize);
    }
    if take_focus {
        let _ = win.set_focus();
    }
    state
        .launcher_visible
        .store(true, std::sync::atomic::Ordering::Relaxed);
    refresh_scale(app, state);
}

/// Move the still-hidden box to its final place and confirm the window took it.
///
/// `set_min_size` is applied on tao's window thread (`set_min_inner_size`
/// stores the constraint and then re-applies the current inner size), so a
/// move issued on this thread can still be clamped by the old minimum. The box
/// is hidden here, so retrying is free — and the alternative is a box that
/// appears at the wrong size and snaps a tick later.
fn place_hidden(q: isize, x: i32, y: i32, w: u32, h: u32) -> bool {
    for attempt in 0..4u64 {
        if !crate::win::set_bounds(q, x, y, w, h) {
            return false;
        }
        if crate::win::window_rect(q) == Some((x, y, w, h)) {
            return true;
        }
        // Nothing to wait for after the last attempt: the minimum size is
        // applied on another thread and settles in tens of milliseconds, so the
        // gaps are 8 / 16 / 32 ms and the fourth call is final.
        if attempt < 3 {
            std::thread::sleep(std::time::Duration::from_millis(8u64 << attempt));
        }
    }
    crate::win::window_rect(q) == Some((x, y, w, h))
}

/// Move an already-visible Quick Switch box from one dialog to another.
///
/// There is only one window, so with two dialogs open it has to serve the one
/// the user is actually working in — otherwise `quick_switch_apply` would
/// navigate the *old* dialog while the box sits under the new one. Re-running
/// the full show path for that was wrong: it emits `quickswitch://show`
/// (clearing a half-typed query), sleeps 40 ms on the caller's thread, and
/// steals the focus the user just gave to the other dialog. Retargeting only
/// rebinds and repositions, leaving the running session untouched.
pub fn retarget_quick_switch(app: &AppHandle, state: &Arc<AppState>, hwnd: isize) {
    *state.dialog.lock() = Some(hwnd);
    // The global launcher owns the shared window right now. Keep the new
    // binding — `resume_quick_switch` will use it — but leave the window
    // alone so the launcher is not resized while the user types in it.
    if state
        .launcher_override
        .load(std::sync::atomic::Ordering::Relaxed)
    {
        crate::debug_log::qs_log(&format!("retarget_qs {hwnd:#x} (launcher owns window)"));
        return;
    }
    let Some(win) = launcher(app) else { return };
    let (rows, style) = {
        let s = state.settings.read();
        (s.qs_visible_rows, s.style.clone())
    };
    let scale = launcher_scale(state);
    crate::win::monitor::position_for_dialog(win.clone(), hwnd, rows, scale, &style);
    // Re-pin the box on the new dialog's level right away; the follower tick
    // keeps checking it.
    if let Ok(h) = win.hwnd() {
        crate::win::pin_above_all(h.0 as isize);
    }
    crate::debug_log::qs_log(&format!("retarget_qs -> {hwnd:#x}"));
}

pub fn hide_launcher(app: &AppHandle) {
    if let Some(state) = app.try_state::<Arc<AppState>>() {
        state
            .qs_active
            .store(false, std::sync::atomic::Ordering::Relaxed);
        state
            .launcher_override
            .store(false, std::sync::atomic::Ordering::Relaxed);
        state
            .launcher_visible
            .store(false, std::sync::atomic::Ordering::Relaxed);
    }
    crate::debug_log::qs_log("hide_launcher");
    set_topmost(app, false);
    if let Some(win) = launcher(app) {
        let _ = app.emit("launcher://hiding", ());
        let _ = win.hide();
        // tao answers the hide by writing the whole style back, `WS_CAPTION`
        // included (measured `0x04CF0000`). Stripping it here means the window
        // never sits hidden in a captioned state, which is the state DWM
        // composes a caption into the surface from.
        crate::win::shape_window(&win, crate::win::WindowShape::InsetCard);
    }
}

/// Close the launcher the way the user asked for — and, if a Quick Switch
/// session was suspended by it, hand the window back to that session.
///
/// This is the "two sessions, one window" half of the design: the box is not
/// destroyed when the global search bar appears, it steps aside and comes
/// back. Anything that hides the launcher for its own reasons (`open_settings`,
/// a dialog that went away) keeps using [`hide_launcher`] and does *not*
/// resurrect the box.
pub fn close_launcher(app: &AppHandle, state: &Arc<AppState>) {
    let resume = state.dialog.lock().is_some();
    hide_launcher(app);
    if resume {
        resume_quick_switch(app, state, false);
    }
}

/// Put the box back under the dialog that is still bound, if any.
///
/// Used to bring the box back after a modal child of the dialog closed, after
/// the global launcher gave the window back, and when the dialog is restored
/// from the taskbar. All three are the *same* session returning, so the query,
/// the list and the typed state are kept (`fresh = false`); whether the caret
/// moves into the box is the caller's call.
pub(crate) fn resume_quick_switch(app: &AppHandle, state: &Arc<AppState>, take_focus: bool) {
    let Some(dialog) = *state.dialog.lock() else {
        return;
    };
    if crate::win::window::dialog_closing(dialog) {
        // The dialog was closed while the launcher was up; there is nothing
        // left to attach to.
        *state.dialog.lock() = None;
        state.forget_qs_dialog(dialog);
        crate::debug_log::qs_log("resume QS: dialog is gone, session dropped");
        return;
    }
    if !state.settings.read().quick_switch_enabled {
        return;
    }
    // A launcher round trip is not a request to bring back a box the user
    // closed on this dialog. Ctrl+G is (it goes through `show_quick_switch`,
    // which clears the dismissal on purpose); this path is implicit.
    if state.is_qs_dismissed(dialog) {
        crate::debug_log::qs_log("resume QS: dismissed on this dialog -> stay hidden");
        // Nothing is coming back, so the step-aside mark is stale; leaving it
        // would make the dialog's next sight be treated as a resume.
        state.forget_stepped(dialog);
        return;
    }
    crate::debug_log::qs_log(&format!("resume QS on dialog {dialog:#x}"));
    // The return happens here; the mark has served its purpose. If it stayed,
    // the next foreground event on this dialog would be read as another resume
    // and hand the box back with the previous query instead of a fresh list.
    let _ = state.take_stepped(dialog);
    // `fresh = false`: this is the same session returning, so the box comes
    // back with whatever the user had typed instead of an empty list.
    show_quick_switch_at(app, state, dialog, take_focus, false);
}

/// Bring a box the user cannot see back in front of them.
///
/// Reached from the global hotkey when the window reports visible but nothing
/// of it is actually on screen. Two cases, and they need opposite handling:
///
/// * an attached box: the *dialog* is what is buried, so the dialog is lifted
///   and the box re-glued above it. Raising only the box would leave it hanging
///   over someone else's window with its dialog underneath;
/// * anything else (the plain launcher, an orphaned box): lift the window.
///
/// `activate` attaches to the foreground thread before calling
/// `SetForegroundWindow`, which is what makes the call legal from a process
/// that does not own the foreground.
fn raise_launcher(app: &AppHandle, state: &Arc<AppState>) {
    let Some(win) = launcher(app) else { return };
    let Ok(q) = win.hwnd() else { return };
    let q = q.0 as isize;
    let dialog = *state.dialog.lock();
    match dialog {
        Some(d) if unsafe { crate::win::IsWindow(d) } != 0 => {
            crate::win::window::activate(d);
            crate::win::pin_above_all(q);
            crate::debug_log::qs_log(&format!(
                "hotkey: box was behind a window -> dialog {d:#x} raised and box pinned on top"
            ));
        }
        _ => {
            crate::win::window::activate(q);
            crate::debug_log::qs_log("hotkey: box was behind a window -> raised");
        }
    }
    mark_shown();
}

pub fn toggle_launcher(app: &AppHandle, state: &Arc<AppState>) {
    // Debounce rapid repeated toggles (key bounce, two shortcuts firing
    // together) — they swallow each other and look like "nothing happened".
    // The window is deliberately short: it must stay well below the double
    // Ctrl interval, otherwise hiding the launcher with a second double Ctrl
    // right after showing it would be swallowed.
    // parking_lot Mutex: cannot be poisoned by a panicked thread.
    static LAST_TOGGLE: parking_lot::Mutex<Option<std::time::Instant>> =
        parking_lot::Mutex::new(None);
    {
        let mut t = LAST_TOGGLE.lock();
        let now = std::time::Instant::now();
        if t.map(|l| now.duration_since(l) < std::time::Duration::from_millis(150)) == Some(true) {
            return;
        }
        *t = Some(now);
    }
    // A visible launcher is always hidden again — this is what makes a second
    // double Ctrl close the window instead of waking it up.
    // The real state is queried here (this path is user driven and rare) and
    // the cache is refreshed for the hot follower loop.
    let win = launcher(app);
    let visible = win
        .as_ref()
        .map(|w| w.is_visible().unwrap_or(false))
        .unwrap_or(false);
    // "Visible" is not "on screen". A box whose dialog sits behind another
    // application's window (Illustrator behind Explorer, a screenshot tool on
    // top) still answers `IsWindowVisible` with true, and the hotkey then closed
    // a box the user was trying to bring back. Ask what a click inside it would
    // actually reach instead.
    let front = match (visible, win.as_ref().and_then(|w| w.hwnd().ok())) {
        (true, Some(h)) => crate::win::window_is_front(h.0 as isize),
        (true, None) => true,
        _ => false,
    };
    state
        .launcher_visible
        .store(visible, std::sync::atomic::Ordering::Relaxed);
    if visible && !front {
        // On screen by the window manager's definition, invisible to the user:
        // the hotkey means "show me the box", not "close it".
        raise_launcher(app, state);
        return;
    }
    if !visible {
        show_launcher(app, state);
        return;
    }
    // Which of the two sessions is on screen decides what the hotkey means.
    //
    // The attached box is NOT a toggle. Pressing the hotkey while it is on
    // screen means "put me in it" — raise it, hand it the keyboard, leave the
    // session (and whatever was typed) alone. It used to dismiss the box, which
    // reads as "the hotkey killed my Quick Switch": the user reached for the
    // shortcut because they wanted to *use* the box that was already there.
    // Closing the box has its own keys and gestures — Esc, the ×, clicking
    // outside the dialog — and none of them is the shortcut that opens it.
    if state.qs_active.load(std::sync::atomic::Ordering::Relaxed) {
        raise_launcher(app, state);
        if let Some(w) = win.as_ref() {
            let _ = w.set_focus();
        }
        let _ = app.emit("quickswitch://focus", ());
        crate::debug_log::qs_log("hotkey: box on screen -> raised, keyboard handed to it");
    } else {
        close_launcher(app, state);
    }
}

pub fn open_settings(app: &AppHandle) {
    if let Some(win) = settings_window(app) {
        reveal_settings(app, &win);
        hide_launcher(app);
        return;
    }
    hide_launcher(app);
    // Creation happens on a WORKER thread, never inside a main-thread callback.
    // WebView2 builds its controller asynchronously and delivers the completion
    // through the window message queue: doing this from `run_on_main_thread`
    // nests the pump and the completion never arrives — the whole app froze on
    // the first open. A worker thread leaves the main pump running, so the
    // callback lands normally. DPI is unaffected because awareness is now
    // process wide (`win::become_dpi_aware`), not per creating thread.
    static OPENING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if OPENING.swap(true, std::sync::atomic::Ordering::SeqCst) {
        return; // already being created by another caller
    }
    let handle = app.clone();
    std::thread::spawn(move || {
        crate::debug_log::qs_log("open_settings: worker start");
        let res = crate::ensure_settings_window(&handle);
        OPENING.store(false, std::sync::atomic::Ordering::SeqCst);
        match res {
            Ok(()) => {
                if let Some(win) = handle.get_webview_window("settings") {
                    reveal_settings(&handle, &win);
                }
            }
            Err(e) => crate::debug_log::qs_log(&format!("settings window unavailable: {e}")),
        }
    });
}

/// Open settings from the single-instance message window (`--settings` on a
/// second launch). Runs on the main thread; before setup has stored the handle
/// there is nothing to open yet, so the request is simply dropped.
pub fn open_settings_now() {
    if let Some(app) = app() {
        open_settings(app);
    }
}

fn reveal_settings(app: &AppHandle, win: &WebviewWindow) {
    // Before showing: the webview's default background has to be transparent.
    // `transparent(true)` sets that once, when the controller is created; the
    // worker-thread creation of this window finishes with an opaque *white*
    // webview background, and every pixel the page leaves empty — the whole
    // 18/22/30 px margin the card's shadow lives in — then composites white
    // instead of showing the desktop. Re-applying it here, on every reveal,
    // costs one attribute write and makes the show independent of whatever the
    // creation path ended up with.
    let _ = win.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));
    let _ = win.show();
    // After `show()`, like the box: tao answers the visible-flag change by
    // writing its whole style back, caption included, so cleaning while the
    // window was still hidden is undone a millisecond later.
    crate::win::shape_window(win, crate::win::WindowShape::InsetCard);
    // And repaint the frame: the strip is idempotent, so a window whose style is
    // already clean issues no call at all — while the caption DWM baked into the
    // surface while the window was hidden is still there, showing in the
    // transparent margin above the card. This is the call that clears it.
    if let Ok(h) = win.hwnd() {
        crate::win::redraw_frame(h.0 as isize);
        crate::win::repaint_after_present(h.0 as isize);
    }
    crate::win::audit_window_frames(app, "settings shown");
    let _ = win.unminimize();
    let _ = win.set_focus();
    let _ = app.emit_to("settings", "settings://shown", ());
}

fn build_tray_menu(app: &AppHandle, lang: &str) -> tauri::Result<Menu<tauri::Wry>> {
    // The accelerator shown next to 显示 must be the shortcut that actually
    // works. Hard-coding "Alt+Space" left the tray advertising a dead key the
    // moment the user rebound the launcher hotkey.
    let hotkey = app
        .try_state::<Arc<AppState>>()
        .map(|s| s.settings.read().hotkey_toggle.clone())
        .unwrap_or_default();
    let accel = if hotkey.trim().is_empty() {
        None
    } else {
        Some(hotkey.as_str())
    };
    let show_label = crate::i18n::tr(lang, "tray.show");
    // An accelerator string the platform rejects would fail the whole menu, so
    // an unparsable hotkey degrades to a plain item instead of a tray with no
    // menu at all.
    let show = match MenuItem::with_id(app, "show", show_label, true, accel) {
        Ok(item) => item,
        Err(_) => MenuItem::with_id(app, "show", show_label, true, None::<&str>)?,
    };
    let settings = MenuItem::with_id(
        app,
        "settings",
        crate::i18n::tr(lang, "tray.settings"),
        true,
        None::<&str>,
    )?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(
        app,
        "quit",
        crate::i18n::tr(lang, "tray.quit"),
        true,
        None::<&str>,
    )?;
    Menu::with_items(app, &[&show, &settings, &sep, &quit])
}

/// Re-label the tray icon after a language switch (no restart needed).
pub fn refresh_tray_language(app: &AppHandle, lang: &str) {
    let Some(tray) = app.tray_by_id("main") else {
        return;
    };
    if let Ok(menu) = build_tray_menu(app, lang) {
        let _ = tray.set_menu(Some(menu));
    }
    let _ = tray.set_tooltip(Some(crate::i18n::tr(lang, "tray.tip")));
}

/// The user's own double-click interval, in milliseconds.
///
/// The tray handler used a fixed 240 ms window. That is shorter than the
/// Windows default (500 ms), so any double click slower than 240 ms fell
/// through to the single-click action and woke the launcher — which is
/// exactly "double clicking the tray randomly opens the search bar".
/// Reading the system setting makes our window agree with what Windows
/// itself considers a double click.
fn system_double_click_ms() -> u64 {
    #[link(name = "user32")]
    extern "system" {
        fn GetDoubleClickTime() -> u32;
    }
    let t = unsafe { GetDoubleClickTime() } as u64;
    // Returns 0 if it cannot be read; also guard against silly values.
    // +30 ms of margin so a click right on the boundary still counts.
    t.clamp(200, 1000) + 30
}

/// Monotonic millisecond clock (since boot). Used to correlate tray events.
fn ticks_ms() -> u64 {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetTickCount64() -> u64;
    }
    unsafe { GetTickCount64() }
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let lang = app
        .try_state::<Arc<AppState>>()
        .map(|s| s.settings.read().language.clone())
        .unwrap_or_else(|| "en".to_string());
    let menu = build_tray_menu(app, &lang)?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip(crate::i18n::tr(&lang, "tray.tip"))
        .menu(&menu)
        .show_menu_on_left_click(false);

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => {
                if let Some(state) = app.try_state::<Arc<AppState>>() {
                    show_launcher(app, &state);
                }
            }
            "settings" => open_settings(app),
            "quit" => {
                crate::watchdog::mark_graceful_quit();
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            use std::sync::atomic::{AtomicU64, Ordering};
            // Token of the click whose "single click" action is still pending.
            // 0 means "nothing pending".
            static PENDING: AtomicU64 = AtomicU64::new(0);
            // Monotonic token generator (never repeats, even within a ms).
            static SEQ: AtomicU64 = AtomicU64::new(0);
            // When the last double click was handled, in ticks. Windows sends
            // WM_LBUTTONDOWN/UP, WM_LBUTTONDBLCLK, WM_LBUTTONUP — i.e. a
            // trailing Click *after* the DoubleClick. Clearing PENDING in the
            // DoubleClick arm let that trailing Click re-arm the debounce, so
            // 530 ms later the launcher popped up over the settings window:
            // "double click opens settings but still wakes the search bar".
            static LAST_DBL: AtomicU64 = AtomicU64::new(0);
            let app = tray.app_handle().clone();
            match event {
                // Left button release. The action is decided by *whether a
                // second click follows*, never by the DoubleClick event: on
                // Windows the tray icon is not always a real HWND, so the
                // double-click notification is unreliable and the launcher got
                // woken up even though the user asked for the settings.
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } => {
                    let window = system_double_click_ms();
                    // Swallow the release that Windows sends right after
                    // WM_LBUTTONDBLCLK. It belongs to the double click we just
                    // handled; treating it as a fresh single click is exactly
                    // what woke the launcher.
                    let last = LAST_DBL.load(Ordering::SeqCst);
                    if last != 0 && ticks_ms().saturating_sub(last) < 250 {
                        return;
                    }
                    if PENDING.load(Ordering::SeqCst) != 0 {
                        // A single click was already pending -> this is the
                        // second click of a double click: cancel the pending
                        // wake-up and open the settings instead.
                        PENDING.store(0, Ordering::SeqCst);
                        open_settings(&app);
                        return;
                    }
                    // First click of a (possible) double click: arm it and
                    // wake the launcher only if no second click shows up.
                    let seq = SEQ.fetch_add(1, Ordering::SeqCst) + 1;
                    PENDING.store(seq, Ordering::SeqCst);
                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_millis(window));
                        if PENDING.load(Ordering::SeqCst) != seq {
                            return; // cancelled by a second click
                        }
                        PENDING.store(0, Ordering::SeqCst);
                        if let Some(state) = app.try_state::<Arc<AppState>>() {
                            show_launcher(&app, &state);
                        }
                    });
                }
                TrayIconEvent::DoubleClick {
                    button: MouseButton::Left,
                    ..
                } => {
                    // Some platforms report the double click explicitly.
                    // Make sure the launcher is not woken up and that the
                    // settings window opens exactly once.
                    LAST_DBL.store(ticks_ms(), Ordering::SeqCst);
                    PENDING.store(0, Ordering::SeqCst);
                    // Always act: when Windows reports Click+DoubleClick (not
                    // two Clicks) the second Click never arrives, and guarding
                    // on `pending == 0` meant a double click did nothing at
                    // all. open_settings is idempotent (it reuses the window
                    // and hides the launcher), so a duplicate call is harmless.
                    open_settings(&app);
                }
                _ => {}
            }
        })
        .build(app)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The grace period has to be a real deadline: if it never expired, a
    /// focus loss after the user moved on would never dismiss the window.
    #[test]
    fn show_grace_expires() {
        mark_shown();
        assert!(in_show_grace(), "刚显示时应处于保护期");
        std::thread::sleep(std::time::Duration::from_millis(SHOW_GRACE_MS + 60));
        assert!(!in_show_grace(), "保护期应已结束");
    }

    /// Every show must invalidate a dismissal scheduled for the previous one,
    /// otherwise closing and reopening quickly leaves a stray hide behind.
    #[test]
    fn each_show_invalidates_pending_dismissal() {
        mark_shown();
        let before = SHOW_GEN.load(Ordering::SeqCst);
        mark_shown();
        assert!(
            SHOW_GEN.load(Ordering::SeqCst) > before,
            "第二次显示没有使旧的延迟隐藏失效"
        );
    }

    /// A dismissal must never be scheduled while the grace period is still
    /// running: that would hide a window the user has not had time to see.
    #[test]
    fn dismissal_waits_for_the_grace_period() {
        mark_shown();
        let started = std::time::Instant::now();
        while in_show_grace() {
            assert!(
                started.elapsed() < std::time::Duration::from_millis(SHOW_GRACE_MS + 200),
                "保护期没有在上限内结束"
            );
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
    }

    /// The shell guard has to outlast the grace period: it exists for the
    /// window being deactivated *after* it settled, which is exactly when the
    /// grace period no longer applies.
    #[test]
    fn shell_guard_outlasts_the_grace_period() {
        let (grace, settle) = (SHOW_GRACE_MS, SHELL_SETTLE_MS);
        assert!(
            settle > grace,
            "桌面失焦保护期不比显示保护期长，等于没有作用"
        );
        assert!(
            settle <= 3_000,
            "桌面失焦保护期过长，用户点开别的窗口后会被抢回焦点"
        );
    }

    /// A box that is on screen is "visible" too. Showing the launcher then still
    /// has to restore its footprint, or the launcher is drawn inside the box.
    #[test]
    fn a_visible_box_still_gets_the_launcher_footprint() {
        assert!(launcher_needs_footprint(false, false), "hidden launcher");
        assert!(launcher_needs_footprint(true, true), "box on screen");
        assert!(
            !launcher_needs_footprint(true, false),
            "launcher already up"
        );
    }

    /// Serialised: the ready handshake is process-global.
    static READY_LOCK: parking_lot::Mutex<()> = parking_lot::Mutex::new(());

    /// The show path waits for the frontend's ack instead of sleeping a guess.
    #[test]
    fn a_ready_ack_releases_the_show_wait() {
        let _g = READY_LOCK.lock();
        let gen = arm_qs_ready();
        assert!(
            !wait_qs_ready(gen, std::time::Duration::from_millis(0)),
            "没有 ack 时不应提前放行"
        );
        note_qs_ready();
        assert!(wait_qs_ready(gen, std::time::Duration::from_millis(20)));
        disarm_qs_ready();
    }

    /// An ack that arrives when nobody is waiting must not release the next
    /// show: that would put a window on screen before its layout was committed.
    #[test]
    fn a_late_ack_does_not_release_the_next_wait() {
        let _g = READY_LOCK.lock();
        disarm_qs_ready();
        note_qs_ready();
        let gen = arm_qs_ready();
        assert!(!wait_qs_ready(gen, std::time::Duration::from_millis(5)));
        disarm_qs_ready();
    }

    /// The handshake must never hold the window back indefinitely.
    #[test]
    fn the_ready_budget_is_short_and_finite() {
        assert!(
            QS_READY_BUDGET.as_millis() >= 40,
            "ack 预算太短，冷启动必超时"
        );
        assert!(
            QS_READY_BUDGET.as_millis() <= 400,
            "ack 预算过长，等于没有窗口"
        );
    }

    /// The classes that mean "no application has the foreground". Matching is
    /// case-insensitive, so the canonical spellings are what matter.
    #[test]
    fn shell_classes_cover_desktop_and_taskbar() {
        let classes: Vec<&str> = SHELL_CLASSES.to_vec();
        for want in ["Progman", "Shell_TrayWnd"] {
            assert!(
                classes.iter().any(|c| c.eq_ignore_ascii_case(want)),
                "{want} 不在桌面/任务栏窗口类里"
            );
        }
    }
}
