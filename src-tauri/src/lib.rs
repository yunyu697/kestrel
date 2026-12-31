//! Kestrel — instant file search and launcher.

mod apps;
mod autostart;
mod calc;
mod cli;
mod clipboard;
mod commands;
mod debug_log;
mod diagnose;
mod hotkeys;
mod i18n;
mod index;
mod install;
mod instance;
mod mem;
mod model;
mod openfallback;
mod restart;
mod run;
mod search;
mod state;
#[cfg(test)]
mod test_support;
mod tools;
mod ui;
mod watchdog;
mod win;

use state::AppState;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;

pub fn run() {
    // First statement in the process: every later log line that matters for a
    // first-query outlier is read against this clock (see `debug_log::boot_ms`).
    debug_log::mark_boot();
    let args: Vec<String> = std::env::args().collect();

    // The public command line, answered before anything is created: `--help`
    // and `--version` must not build a window, claim the single-instance lock
    // or touch the index. `--settings` is the only flag that changes how the
    // app starts (see `cli`).
    let settings_flag = match cli::parse(&args) {
        cli::Action::Help => {
            cli::emit(cli::HELP);
            return;
        }
        cli::Action::Version => {
            cli::emit(&cli::version_text());
            return;
        }
        // Reports on the machine only: no window, no lock, no index.
        cli::Action::Diagnose => {
            cli::emit(&diagnose::report());
            return;
        }
        // The same standing: a question about this screen, answered and gone.
        cli::Action::Dialogs => {
            cli::emit(&win::dialogs::report());
            return;
        }
        cli::Action::Run { settings } => settings,
    };

    // De-elevation helper: a short-lived, non-elevated copy of Kestrel that
    // performs one ShellExecute on behalf of an elevated parent (see
    // `win::shell::open_path_unelevated`). It must be handled before DPI
    // setup, the panic hook and the single-instance guard, so that it can
    // never turn into a second launcher or flash a window.
    if let Some(i) = args.iter().position(|a| a == "--open-helper") {
        if let Some(token) = args.get(i + 1) {
            if let Some(path) = win::shell::decode_open_target(token) {
                win::shell::open_path(&path);
            }
        }
        return;
    }

    // The same helper for a typed command line: the program and its arguments
    // are started with the desktop's token rather than an elevated one, so a
    // launcher that runs as administrator does not elevate everything it runs.
    if let Some(i) = args.iter().position(|a| a == "--run-helper") {
        if let Some(token) = args.get(i + 1) {
            if let Some((program, cmd_args, cwd)) = win::shell::decode_run_payload(token) {
                win::shell::spawn(&program, cmd_args.as_deref(), cwd.as_deref());
            }
        }
        return;
    }

    // FIRST, before any window exists: without this the process is DPI
    // unaware, every window coordinate is virtualised by the monitor scale and
    // the compositor bitmap-stretches the whole UI (blurry, oversized,
    // clipped). See `win::become_dpi_aware`.
    let dpi_mode = win::become_dpi_aware();
    install_panic_hook();
    // KESTREL_DEBUG=1 turns on the noisy per-probe tracing (off by default so
    // it costs nothing).
    debug_log::init_verbose_from_env();
    debug_log::qs_log(&format!("dpi awareness: {dpi_mode}"));
    // Watchdog mode: keep-the-app-alive loop without any UI.
    if args.iter().any(|a| a == "--watchdog") {
        watchdog::run();
        return;
    }
    // Installer helper mode: wait for the app to exit, then run the installer
    // that replaces it. It has to be handled before the single-instance
    // plugin, which would otherwise turn this copy into a second launcher.
    if let Some(i) = args.iter().position(|a| a == "--install") {
        let path = args.get(i + 1).cloned().unwrap_or_default();
        let parent = args
            .iter()
            .position(|a| a == "--parent")
            .and_then(|i| args.get(i + 1))
            .and_then(|v| v.parse::<u32>().ok())
            .unwrap_or(0);
        // The installed executable the update was started from. This process
        // runs from a staging copy in temp, so current_exe() is the wrong thing
        // to relaunch.
        let target = args
            .iter()
            .position(|a| a == "--exe")
            .and_then(|i| args.get(i + 1))
            .cloned();
        install::run(&path, parent, target.as_deref());
        return;
    }
    // A self-relaunch (elevation change) is the one copy that may start while
    // its predecessor still holds the instance lock, and only when that
    // predecessor actually announced the hand-off. Without the flag file the
    // switch is a bare bypass that would let any process start a second
    // instance by appending the argument.
    let handoff = restart::pending();
    let successor = handoff && args.iter().any(|a| a == "--no-single-instance");
    // `--settings`: reach the settings window without the tray icon. On a first
    // launch it opens right after setup; on a later launch the running copy gets
    // a message (see `instance::WM_KESTREL_SETTINGS`) and opens it there.
    if !instance::acquire(successor, settings_flag) {
        debug_log::qs_log("instance: another copy owns the session, leaving");
        return;
    }
    // Remember whether we are the incoming half of a relaunch: those windows
    // need their own WebView2 profile (see `restart::profile_dir`).
    restart::mark_relaunching(handoff);

    let builder = tauri::Builder::default();
    builder
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        // Only the plugins this app actually calls are registered: every extra
        // one is another IPC handler set built before the window exists, and
        // three of them (clipboard, opener, process) were never invoked from
        // either side — the clipboard, shell and relaunch paths are native.
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            // The version belongs in the first line of the log: every frame
            // report below describes *this* binary, and a log that cannot say
            // which build wrote it is how a stale process on a machine got
            // mistaken for the build under test.
            debug_log::qs_log(&format!("setup: begin v{}", env!("CARGO_PKG_VERSION")));
            let handle = app.handle().clone();

            let data_dir = handle
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::path::PathBuf::from("."));

            // "Run as administrator" is a property of the process, not of a
            // window: when it is on but this process is not elevated, hand over
            // to an elevated copy and quit before anything is shown (no tray
            // icon flash, no half-built UI).
            if !win::is_elevated() {
                let wanted =
                    state::load_json::<crate::model::Settings>(&data_dir.join("settings.json"))
                        .map(|s| s.run_as_admin)
                        .unwrap_or(false);
                if wanted {
                    // Announce the hand-off: the elevated copy is allowed past
                    // the instance guard only because of this flag.
                    restart::begin();
                    if win::shell::relaunch_self("--no-single-instance", true) {
                        debug_log::qs_log("setup: relaunching elevated (run_as_admin)");
                        // Deliberate exit: keep the watchdog from respawning an
                        // unelevated copy and looping the UAC prompt.
                        watchdog::mark_graceful_quit();
                        std::process::exit(0);
                    }
                    // UAC was dismissed: withdraw the announcement, otherwise a
                    // later normal start would mistake itself for the successor
                    // and build its windows against the relaunch profile.
                    restart::arrived();
                }
            }

            // Which build this is, in the first few lines of every log.
            //
            // Tauri 2 decides this by the `tauri/custom-protocol` feature
            // (`dev = !custom-protocol` in tauri's own build script), and a
            // plain `cargo build --release` does not enable it — the binary then
            // loads `devUrl` (localhost:5273) instead of the embedded `dist`,
            // which looks exactly like a broken app and silently wasted a
            // round of "release 已实测" that had only tested a blank window.
            // Naming the mode here makes that impossible to repeat.
            debug_log::qs_log(&format!(
                "build: {}",
                if tauri::is_dev() {
                    "dev — custom-protocol OFF, loads devUrl"
                } else {
                    "release — embedded dist"
                }
            ));
            // Windows are created here (not from tauri.conf.json) so a failed
            // WebView2 creation can be retried: Windows occasionally rejects
            // the HWND during startup with 0x80070578 ("invalid window
            // handle"), which used to abort the whole app (闪退).
            // State and the persisted index are built **before** the window.
            //
            // Measured on this machine: creating the webview blocks this thread
            // for 0.7–2.7 s, and the index load takes ~0.8 s of its own. Run in
            // that order the launcher could not answer a query until both had
            // finished (boot-to-searchable = webview + load); overlapped, the
            // window comes up already knowing the index, and the wait is
            // `max(webview, load)` instead of the sum.
            //
            // Nothing here needs a window: `AppState::new` reads
            // `settings.json`, and every step in the loader takes the handle it
            // is given rather than looking one up.
            let first_run = !data_dir.join("settings.json").exists();
            let state = AppState::new(data_dir);
            app.manage(state.clone());
            // From here on a second launch can be answered directly; before
            // this it was recorded as pending (see `instance`).
            instance::mark_ready(&handle);
            debug_log::qs_log("setup: state ready");
            crate::mem::trace("state ready");

            // Load the persisted index off the startup path: a slow disk must
            // never delay the window from appearing.
            {
                let h = handle.clone();
                let st = state.clone();
                std::thread::spawn(move || {
                    let t0 = std::time::Instant::now();
                    // Set before the first byte is parsed. The window is not up
                    // yet on this path; the flag still has to be set first so a
                    // keystroke that lands mid-load is answered from "coming up"
                    // rather than from an empty index.
                    st.index
                        .loading
                        .store(true, std::sync::atomic::Ordering::Relaxed);
                    let loaded = commands::index::load_persisted(&st);
                    crate::mem::trace("index loaded");
                    // Build the path arena before the "still loading" flag
                    // clears. While it is set every query answers from the
                    // index that is on its way; the moment it clears the user
                    // can type, and building the arena then would land ~70 ms
                    // of page-touching on that first query (measured: a cold
                    // start's first query carried `arena=68.8`, the rest 0.0).
                    if st.index.count() > 0 {
                        st.index.warm_arena();
                    }
                    crate::mem::trace("arena ready");
                    st.index
                        .loading
                        .store(false, std::sync::atomic::Ordering::Relaxed);
                    debug_log::qs_log(&format!(
                        "setup: index loaded={:?} count={} in {}ms (boot {}ms)",
                        loaded,
                        st.index.count(),
                        t0.elapsed().as_millis(),
                        debug_log::boot_ms()
                    ));
                    if loaded.is_none() || st.index.count() == 0 {
                        commands::index::spawn_rebuild(h.clone(), st.clone());
                    } else {
                        commands::index::restart_watcher(&h, &st);
                        crate::mem::trace("watcher up");
                        // The page may already be up (and have called
                        // `index_status`, which answered 0) or not yet: the
                        // footer reads "0 个文件" until something announces the
                        // loaded index, so announce it.
                        let _ = h.emit(
                            "index://done",
                            serde_json::json!({ "count": st.index.count(), "ms": 0 }),
                        );
                        // A cache only knows what existed when it was written:
                        // the watcher was not running for anything created or
                        // deleted while the app was closed. Two different jobs
                        // hide in that sentence and they cost differently:
                        //
                        // * "what is gone" — answered by one metadata call per
                        //   indexed directory, no `read_dir`, a few seconds;
                        // * "what is new" — needs a re-read of every directory
                        //   whose mtime moved, measured at 96–254 s here.
                        //
                        // The second was the only one on offer, gated on a
                        // day-old snapshot, so a deletion made while the app was
                        // closed stayed in the index for several restarts: three
                        // probe directories did exactly that on this machine.
                        // The sweep now runs on every start; freshness keeps its
                        // day-old trigger.
                        //
                        // The reference for the age in the log line is the
                        // file's own mtime, because the watcher rewrites it too:
                        // a session that ran for three days has a current index
                        // and an old `last_built`, and comparing against the
                        // latter would report a stale cache for nothing.
                        let written = std::fs::metadata(st.paths.index())
                            .and_then(|m| m.modified())
                            .ok()
                            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                            .map(|d| d.as_secs() as i64)
                            .unwrap_or(*st.index.last_built.read());
                        let age = chrono::Local::now().timestamp() - written;
                        // The built-in exclusion list just grew (AppData and the
                        // temp folder). The cached index still holds everything
                        // those entries cover — 60% of it on this machine — and
                        // the watcher no longer sees those directories, so
                        // nothing else would ever ask for a walk that drops
                        // them. Reconcile once, right here.
                        //
                        // Same call as the day-old case below: a reconcile both
                        // prunes what an exclusion now covers and picks up what
                        // changed while the app was closed, without a walk.
                        if st
                            .excludes_migrated
                            .load(std::sync::atomic::Ordering::Relaxed)
                        {
                            debug_log::qs_log(
                                "index: exclusions grew on this start -> reconciling once",
                            );
                            // The exclusion sweep is only worth its full pass
                            // when the list itself grew; the day-old case below
                            // answers mtimes alone.
                            commands::index::spawn_reconcile(h.clone(), st.clone(), true);
                        } else if age > 24 * 3600 {
                            debug_log::qs_log(&format!(
                                "index: cache is {age}s old, reconciling in the background"
                            ));
                            commands::index::spawn_reconcile(h.clone(), st.clone(), false);
                        } else {
                            debug_log::qs_log(&format!(
                                "index: sweeping ghosts (snapshot {age}s old)"
                            ));
                            commands::index::spawn_sweep(h.clone(), st.clone());
                        }
                    }
                });
            }
            debug_log::qs_log("setup: index ok");

            create_windows(&handle)?;
            debug_log::qs_log("setup: windows ok");
            crate::mem::trace("windows up");
            // Park the handle for the background watchers (the foreground hook
            // outlives this scope).
            ui::remember_app(&handle);
            // `kestrel.exe --settings` (a supported parameter, see `cli`):
            // open the settings window straight away instead of waiting for a
            // tray click, so settings is reachable from a shell, a shortcut or
            // a script. On a later launch the running copy gets the message
            // instead and opens it there (see `instance`), so this path is only
            // taken by the first launch.
            if settings_flag {
                let h = handle.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(700));
                    let h2 = h.clone();
                    let _ = h.run_on_main_thread(move || ui::open_settings(&h2));
                });
            }
            // Tell a predecessor (privilege change) that our webviews exist, so
            // it can let go of the shared WebView2 browser process.
            if restart::arrived() {
                debug_log::qs_log("setup: relaunch handshake cleared");
            }

            // Guard the process with a watchdog-visible alive mutex.
            watchdog::hold_alive_mutex();
            watchdog::clear_quit_flag();
            watchdog::clean_legacy_flags();
            debug_log::qs_log("setup: watchdog ok");

            // Each update stages a copy of the binary in temp; without this the
            // directory would grow by one 10 MB copy per release.
            std::thread::spawn(install::cleanup_stale);

            // The run row reads `PATH` once per session; doing it here keeps
            // the 24 ms off the first keystroke.
            crate::run::warm();

            commands::settings::apply_side_effects(&handle, &state);
            debug_log::qs_log("setup: side effects ok");
            crate::mem::trace("idle start");
            // Private bytes only move during the first minute: the loader is
            // done, but the sweep's directory list and the host windows are
            // still arriving. With the marker on, one line a second for 90 s
            // says which of them the reading belongs to — the settle number the
            // smoke script takes is one sample of that interval, and three
            // versions of "why is it 20 MB higher" were answered by it.
            if crate::mem::trace_enabled() {
                std::thread::spawn(|| {
                    for i in 1..=90u32 {
                        std::thread::sleep(std::time::Duration::from_secs(1));
                        crate::mem::trace(&format!("tick {i}s"));
                    }
                });
            }
            // A tray icon can be refused during sign-in (Explorer not ready
            // yet). This used to be a `?`: the whole app exited, the watchdog
            // restarted it, and the next attempt hit the same wall — a 3 s
            // restart storm, with no sign-in launch to speak of.
            if let Err(e) = ui::setup_tray(&handle) {
                debug_log::qs_log(&format!(
                    "setup: tray FAILED ({e}) — retrying in the background"
                ));
                let h = handle.clone();
                std::thread::spawn(move || {
                    for attempt in 1..=12 {
                        std::thread::sleep(std::time::Duration::from_millis(1500));
                        if h.tray_by_id("main").is_some() {
                            return;
                        }
                        if ui::setup_tray(&h).is_ok() {
                            debug_log::qs_log(&format!("setup: tray ok on retry {attempt}"));
                            return;
                        }
                    }
                    debug_log::qs_log("setup: tray still unavailable after retries");
                });
            } else {
                debug_log::qs_log("setup: tray ok");
            }
            hotkeys::install_hook(handle.clone(), state.clone());
            debug_log::qs_log("setup: hotkeys ok");
            win::monitor::start(handle.clone(), state.clone());
            debug_log::qs_log("setup: monitor ok");


            // Discover applications in the background, then keep the list
            // live: a shortcut created by an installer has to become
            // searchable without a restart.
            apps::start(handle.clone(), state.clone());
            debug_log::qs_log("setup: apps ok");

            clipboard::start(state.clone(), handle.clone());
            debug_log::qs_log("setup: clipboard ok");

            // Show the launcher on startup unless the user opted to start
            // minimized — and always when a second launch asked for it while
            // we were still starting.
            let asked = instance::take_pending_show();
            let start_minimized = state.settings.read().start_minimized;
            if asked || first_run || !start_minimized {
                ui::show_launcher(&handle, &state);
            }
            debug_log::qs_log("setup: done");

            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                if window.label() == "launcher" {
                    api.prevent_close();
                    crate::ui::hide_launcher(window.app_handle());
                } else if window.label() == "settings" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            WindowEvent::Focused(false) if window.label() == "launcher" => {
                if let Some(state) = window.app_handle().try_state::<Arc<AppState>>() {
                    // Deactivation is the moment Windows composes the *inactive*
                    // frame, caption included, into the window surface. Clean
                    // here, before any of the gates below decide whether to
                    // hide: a window that stays on screen (or comes back) must
                    // not carry that composed caption in its margin.
                    crate::win::shape_window_handle(window, crate::win::WindowShape::InsetCard);
                    if let Ok(h) = window.hwnd() {
                        crate::win::redraw_frame(h.0 as isize);
                        crate::win::repaint_after_present(h.0 as isize);
                    }
                    crate::debug_log::qs_log(&format!(
                        "blur event: qs_active={} grace={}",
                        state.qs_active.load(std::sync::atomic::Ordering::Relaxed),
                        crate::ui::in_show_grace()
                    ));
                    // An attached Quick Switch session survives focus loss:
                    // clicking the dialog must never dismiss the box.
                    if state.qs_active.load(std::sync::atomic::Ordering::Relaxed) {
                        return;
                    }
                    // A window that just appeared can lose the foreground to
                    // whatever the shell or a browser is still activating, and
                    // hiding on that event made the launcher look like it never
                    // opened. Take the focus back during the grace period.
                    //
                    // `close_after_open` does not belong here: it says whether
                    // opening a result should close the launcher, which is a
                    // different question. Using it here meant the default
                    // setting ("close after opening a result") silently turned
                    // every stray focus change into a dismissal.
                    if crate::ui::in_show_grace() {
                        crate::debug_log::qs_log("blur during grace -> reclaim focus");
                        crate::ui::reclaim_focus(window.app_handle());
                        return;
                    }
                    crate::ui::dismiss_after_blur(window.app_handle().clone());
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            // search
            commands::search::search,
            commands::search::record_query,
            commands::search::history_clear,
            // index
            commands::index::index_status,
            commands::index::rebuild_index,
            commands::index::cancel_index,
            commands::index::clear_index,
            // files
            commands::files::file_info,
            commands::files::recent_list,
            commands::files::icons_for,
            commands::files::open_path,
            commands::files::open_url,
            commands::files::reveal_path,
            commands::files::open_with,
            commands::files::run_as_admin,
            commands::files::show_properties,
            commands::files::open_terminal,
            commands::files::copy_file_refs,
            commands::files::delete_to_trash,
            commands::files::rename_path,
            commands::files::create_folder,
            commands::files::file_hashes,
            commands::files::spawn_program,
            // run dialog
            commands::run::run_command_line,
            // network
            commands::net::http_probe,
            // update
            commands::update::update_download,
            commands::update::update_cancel,
            commands::update::update_state,
            commands::update::update_dismiss,
            commands::update::update_install,
            commands::update::update_reveal,
            commands::update::install_mode,
            // settings & apps
            commands::settings::get_settings,
            commands::settings::save_settings,
            commands::settings::exclude_presets,
            commands::settings::reset_settings,
            commands::settings::apply_hotkey,
            commands::settings::build_info,
            commands::settings::list_apps,
            commands::settings::refresh_apps,
            commands::settings::clipboard_list,
            commands::settings::clipboard_copy,
            commands::settings::clipboard_delete,
            commands::settings::clipboard_pin,
            commands::settings::clipboard_clear,
            commands::settings::clipboard_push_text,
            commands::settings::clipboard_copy_sensitive,
            commands::settings::favorites_add,
            commands::settings::favorites_remove,
            commands::settings::favorites_set_enabled,
            commands::settings::favorites_set_path,
            commands::settings::open_settings_window,
            commands::settings::is_elevated,
            commands::settings::open_fallback_info,
            commands::settings::open_fallback_clear,
            commands::settings::set_run_as_admin,
            commands::settings::set_desktop_shortcut,
            commands::settings::hide_launcher_window,
            commands::settings::set_always_on_top,
            commands::settings::quit_app,
            // system
            commands::system::list_windows,
            commands::system::dialogs_report,
            commands::system::runtime_status,
            commands::system::activate_window,
            commands::system::close_window,
            commands::system::minimize_window,
            commands::system::toggle_topmost_window,
            commands::system::snap_window,
            commands::system::pick_color,
            commands::system::run_builtin,
            commands::system::quick_switch_apply,
            commands::system::qs_ready,
            commands::system::qs_context,
            commands::system::service_status,
            commands::system::service_install,
            commands::system::service_uninstall,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Kestrel")
        .run(|app, event| {
            // A tray app must survive "all windows closed": during startup a
            // failed window creation momentarily leaves zero windows, and the
            // implicit exit would kill the retry loop before it can recover.
            //
            // `code` is None only for that implicit exit. An explicit
            // `app.exit(n)` (tray Quit, elevation restart) carries a code and
            // must be allowed through — preventing it left the process alive
            // forever with no window.
            match &event {
                tauri::RunEvent::ExitRequested { code, api, .. } => {
                    if code.is_none() {
                        api.prevent_exit();
                    }
                }
                // The debounced save runs every twenty seconds; a quit can land
                // in between and would lose whatever the watcher just learned.
                // The persisted file is the only thing the next start has to
                // go on.
                tauri::RunEvent::Exit => {
                    if let Some(state) = app.try_state::<Arc<AppState>>() {
                        if let Some(w) = state.watcher.lock().as_ref() {
                            w.flush(&state.index, &state.paths.index());
                        }
                    }
                }
                _ => {}
            }
        });
}

/// Create the launcher and settings windows, retrying a few times: WebView2
/// creation can transiently fail with `0x80070578` (invalid window handle)
/// right after startup. Without a retry that error tears the whole app down.
fn create_windows(app: &AppHandle) -> tauri::Result<()> {
    use tauri::{WebviewUrl, WebviewWindow, WebviewWindowBuilder};

    /// What the low-memory switch hands WebView2. `--disable-gpu` drops the
    /// GPU process to a stub and moves compositing to the CPU: on 1.32.0 the
    /// web side went 140.8 → 108.7 MB private, with no measurable frame cost
    /// in the scroll probe. It is still a trade on an interface built around
    /// 190 ms transitions, so it is applied only when the user asked for it.
    const LOW_MEMORY_ARGS: &str = "--disable-gpu";

    // Read once, at creation: `additional_browser_args` is a build-time
    // argument of the WebView2 environment, so a change reaches the process
    // only on the next start (the settings row says so).
    let low_memory = app
        .try_state::<Arc<AppState>>()
        .map(|s| s.settings.read().low_memory_webview)
        .unwrap_or(false);
    if low_memory {
        debug_log::qs_log("window: low-memory mode on (software compositing)");
    }

    fn build_with_retry<F>(name: &str, mut make: F) -> tauri::Result<()>
    where
        F: FnMut() -> tauri::Result<WebviewWindow>,
    {
        let mut last: Option<String> = None;
        for attempt in 1..=4 {
            debug_log::qs_log(&format!("window '{name}' creating (attempt {attempt})"));
            match make() {
                Ok(_) => {
                    debug_log::qs_log(&format!("window '{name}' created (attempt {attempt})"));
                    crate::mem::trace(&format!("window {name} ready"));
                    return Ok(());
                }
                Err(e) => {
                    debug_log::qs_log(&format!(
                        "window '{name}' create failed (attempt {attempt}): {e}"
                    ));
                    last = Some(e.to_string());
                    std::thread::sleep(std::time::Duration::from_millis(450));
                }
            }
        }
        Err(tauri::Error::Anyhow(anyhow::anyhow!(
            "could not create window '{name}': {}",
            last.unwrap_or_default()
        )))
    }

    let a = app.clone();
    build_with_retry("launcher", move || {
        let mut b = WebviewWindowBuilder::new(&a, "launcher", WebviewUrl::App("index.html".into()))
            .title("Kestrel")
            .inner_size(780.0, 540.0)
            .min_inner_size(520.0, 320.0)
            .center()
            .resizable(true)
            .decorations(false)
            .transparent(true)
            // No GDI redirection surface at all: the window's only content is
            // the webview's DirectComposition visual. Without this, a
            // transparent window still gets a backing surface filled with the
            // class brush — white — and every pixel the page leaves empty shows
            // that white: the band in the 18/22/30 px shadow margin. Documented
            // on `transparent` as the way to avoid exactly this.
            .no_redirection_bitmap(true)
            // Transparent window *and* transparent webview canvas. `transparent`
            // only tells Windows the window may be see-through; the pixels the
            // page leaves empty are filled with the controller's background
            // colour, which defaults to opaque white — that is the white band in
            // the shadow margin.
            .background_color(tauri::window::Color(0, 0, 0, 0))
            .shadow(false)
            // Not topmost at creation: one window serves two roles, and the
            // Quick Switch box must never sit in the topmost band (it belongs
            // on the file dialog's level). tao caches this flag and re-applies
            // it through its own state machine, which cannot be kept in sync
            // with the box's "follow the dialog" placement. The band is set
            // through `win::set_topmost` instead: cleared before the box is
            // shown, set again by `ui::show_launcher` for the launcher role.
            .always_on_top(false)
            .skip_taskbar(true)
            .visible(false)
            .focused(true);
        if low_memory {
            b = b.additional_browser_args(LOW_MEMORY_ARGS);
        }
        if restart::is_relaunching() {
            if let Some(dir) = restart::profile_dir() {
                b = b.data_directory(dir);
            }
        }
        b.build()
    })?;

    // `decorations(false)` clears the non-client area but leaves `WS_CAPTION` in
    // the style (measured: 0x14cf0000), and Win 11 draws a 1 px border around any
    // captioned top-level window. On a translucent window whose content is a
    // rounded card that line shows up as a rectangle around the box — and every
    // re-placement repaints it, which is what makes it flash. Strip it once here;
    // the show paths repeat the call because tao re-applies its own style on
    // some transitions.
    if let Some(win) = app.get_webview_window("launcher") {
        // `InsetCard` — see [`win::WindowShape`]: the card keeps an 18–30 px
        // shadow margin inside the rect, so the window itself has nothing to
        // round and a DWM round halo would read as a translucent frame around
        // the card.
        win::shape_window(&win, win::WindowShape::InsetCard);
    }

    // The blur setting is applied later, on the first show, because it needs a
    // live window handle rather than the builder.
    Ok(())
}

/// Create the settings window on first use.
///
/// It is deliberately NOT built at startup: spinning up a second WebView2
/// controller during boot doubled the startup cost and could block the whole
/// process (observed: the creation call never returned, so no tray, no hotkeys
/// and no launcher). Creating it lazily keeps the launcher path short and puts
/// the risk on the one action that actually needs it.
/// Fixed canvas for the settings window, per design language.
///
/// One size for all four was the original rule, and it read badly: the rails
/// are 232 / 240 / 88 / 208 px wide, so a 1040 window left Apple and Fluent
/// short of the 720 px content column while Material got a wide empty gutter
/// (and its 40 px controls wanted more height than Apple's 28 px ones).
///
/// Derivation, not taste — width = rail + 720 column + 2×30 content padding +
/// 12 px breathing room (latest scrollbar included), which is what makes the
/// pane hit its 720 max in every style instead of leaving a gutter (Material)
/// or squeezing it (Apple). Height gives every style the same amount of
/// content, 9.7 measured rows on the appearance page: 120 px of chrome plus
/// 9.7 × that style's row height (62/60/58/54 px), then rounded so the
/// tallest control of the style still breathes.
/// Height gives every style exactly enough room for its 14-row rail:
/// title + 52 px footer + the rail's measured content height. Apple 44+52+574,
/// Fluent 46+52+574, Ant 44+52+572, Material 56+52+830 (56 px tiles, 2 px
/// gaps). The rail is the tallest fixed column in every style; sizing to it
/// removes the need for an edge fade or a scroll on the normal canvas.
/// Margin between the settings window rect and the drawn card: the same numbers
/// as `body.win-settings { padding }` in settings.css. The window is layered, so
/// this gap is what the card's shadow is rendered into.
pub const SETTINGS_PAD_W: f64 = 44.0;
pub const SETTINGS_PAD_H: f64 = 48.0;

pub fn settings_metrics(style: &str) -> (f64, f64) {
    match style {
        "fluent" => (1036.0, 672.0),
        "material" => (884.0, 938.0),
        "ant" => (1004.0, 668.0),
        _ => (1028.0, 670.0), // apple
    }
}

/// Outer window rect for a style, clamped to the primary work area. The clamp
/// applies to the padded outer rect: clamping the canvas before adding the
/// 44/48 px shadow margin let the final window still exceed the work area.
pub fn settings_window_size(style: &str, avail_w: f64, avail_h: f64) -> (f64, f64) {
    let (want_w, want_h) = settings_metrics(style);
    let w = (want_w + SETTINGS_PAD_W)
        .min(avail_w - 24.0)
        .max(560.0 + SETTINGS_PAD_W);
    let h = (want_h + SETTINGS_PAD_H)
        .min(avail_h - 24.0)
        .max(420.0 + SETTINGS_PAD_H);
    (w, h)
}

/// Resize the settings window to the current style's canvas.
///
/// Called after the style is switched: the window is not resizable, so without
/// this the user would change skin and keep the old geometry until restart.
pub fn apply_settings_metrics(app: &AppHandle) -> tauri::Result<()> {
    let Some(win) = app.get_webview_window("settings") else {
        return Ok(());
    };
    let style = {
        let state = app.state::<std::sync::Arc<AppState>>();
        let s = state.settings.read();
        s.style.clone()
    };
    let (avail_w, avail_h) = crate::win::work_area_logical();
    let (w, h) = settings_window_size(&style, avail_w, avail_h);
    debug_log::qs_log(&format!(
        "settings resize: style={style} -> {w}x{h} (work area {avail_w}x{avail_h})"
    ));
    win.set_size(tauri::LogicalSize::new(w, h))?;
    let _ = win.center();
    Ok(())
}

pub fn ensure_settings_window(app: &AppHandle) -> tauri::Result<()> {
    use tauri::{WebviewUrl, WebviewWindowBuilder};

    if app.get_webview_window("settings").is_some() {
        return Ok(());
    }
    let a = app.clone();
    let mut last: Option<String> = None;
    // Clamp to the work area in *logical* pixels: a window larger than the
    // screen is silently shrunk by Windows while the webview keeps the
    // original size, which clips the right edge of the UI (the favourite
    // rows lost their toggle/路径 buttons on 1366x768 @150%).
    let (avail_w, avail_h) = crate::win::work_area_logical();
    debug_log::qs_log(&format!(
        "window 'settings' steps: work area {avail_w}x{avail_h}"
    ));
    let (style, low_memory) = {
        let state = app.state::<std::sync::Arc<AppState>>();
        let s = state.settings.read();
        (s.style.clone(), s.low_memory_webview)
    };
    debug_log::qs_log("window 'settings' steps: style read");
    let (w, h) = settings_window_size(&style, avail_w, avail_h);
    for attempt in 1..=4 {
        debug_log::qs_log(&format!("window 'settings' creating (attempt {attempt})"));
        let mut b =
            WebviewWindowBuilder::new(&a, "settings", WebviewUrl::App("settings.html".into()))
                .title("Kestrel 设置")
                .inner_size(w, h)
                .center()
                // Fixed canvas on purpose: the settings layout is designed for one
                // size, and letting the user drag it around only produces
                // half-empty panes. A fixed size was an explicit requirement.
                .resizable(false)
                .maximizable(false)
                .decorations(false)
                // Layered, like the launcher: the page draws the rounded card
                // and the window rect around it stays transparent, so the
                // corners are `.settings-root`'s own radius plus its shadow.
                // An opaque window cannot do that — DWM only rounds at its own
                // 8 px and everything outside the CSS arc showed the webview's
                // white canvas as a wedge in each corner.
                .transparent(true)
                .no_redirection_bitmap(true)
                .background_color(tauri::window::Color(0, 0, 0, 0))
                .shadow(false)
                .visible(false)
                .skip_taskbar(false);
        if low_memory {
            b = b.additional_browser_args("--disable-gpu");
        }
        if restart::is_relaunching() {
            if let Some(dir) = restart::profile_dir() {
                b = b.data_directory(dir);
            }
        }
        let built = b.build();
        debug_log::qs_log(&format!(
            "window 'settings' steps: build returned ok={}",
            built.is_ok()
        ));
        match built {
            Ok(win) => {
                // The settings window is the same shape as the launcher: the
                // page draws the card and keeps 22 / 18 / 30 px of transparent
                // margin for its shadow, so the window rect is bigger than the
                // content. Without this call the window kept `WS_CAPTION` (Win 11
                // paints a 1 px accent border along the rect) and the default
                // corner policy (DWM's round halo inside that empty margin) —
                // the same two artifacts the launcher had, never applied here.
                //
                // Posted, not called: `build()` hands back a window owned by the
                // main thread even when it was requested from here, and shaping
                // it from this worker means sending synchronous paint and frame
                // messages across threads. That was the hang on every open after
                // startup — the window was built, never shown, tray and hotkey
                // dead. `reveal_settings` shapes it again on the main thread
                // right before showing.
                let g = win.clone();
                let posted = a
                    .run_on_main_thread(move || win::shape_window(&g, win::WindowShape::InsetCard))
                    .is_ok();
                debug_log::qs_log(&format!(
                    "window 'settings' created (attempt {attempt}), shaping posted={posted}"
                ));
                win::audit_window_frames(app, "settings created");
                return Ok(());
            }
            Err(e) => {
                debug_log::qs_log(&format!(
                    "window 'settings' create failed (attempt {attempt}): {e}"
                ));
                last = Some(e.to_string());
                std::thread::sleep(std::time::Duration::from_millis(450));
            }
        }
    }
    Err(tauri::Error::Anyhow(anyhow::anyhow!(
        "could not create window 'settings': {}",
        last.unwrap_or_default()
    )))
}

/// Run `f` forever, restarting it after any panic so a crash in a background
/// helper (hook pumps, the Quick Switch follower, …) never permanently
/// disables a subsystem.
pub fn supervise_forever<F: Fn() + Send + 'static>(name: &str, f: F) {
    let name = name.to_string();
    std::thread::Builder::new()
        .name(name.clone())
        .spawn(move || loop {
            let res = std::panic::catch_unwind(std::panic::AssertUnwindSafe(&f));
            if res.is_err() {
                debug_log::qs_log(&format!("thread {name} panicked -> restarting"));
            }
            std::thread::sleep(std::time::Duration::from_millis(300));
        })
        .ok();
}

/// Record every panic (message, location, backtrace) to
/// `%LOCALAPPDATA%\Kestrel\panic.log` before the process goes down. With
/// `panic = "abort"` removed the app usually survives a panic in a worker
/// thread, but FFI callbacks still abort — this keeps the evidence.
fn install_panic_hook() {
    std::panic::set_hook(Box::new(|info| {
        let loc = info
            .location()
            .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
            .unwrap_or_else(|| "<unknown>".into());
        let msg = if let Some(s) = info.payload().downcast_ref::<&str>() {
            (*s).to_string()
        } else if let Some(s) = info.payload().downcast_ref::<String>() {
            s.clone()
        } else {
            "<non-string payload>".into()
        };
        let bt = std::backtrace::Backtrace::force_capture();
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let text = format!(
            "==== panic @ unix {} ====\nlocation: {}\nmessage: {}\nbacktrace:\n{}\n",
            ts, loc, msg, bt
        );
        eprintln!("{}", text);
        if let Ok(dir) = std::env::var("LOCALAPPDATA") {
            let dir = std::path::PathBuf::from(dir).join("Kestrel");
            let _ = std::fs::create_dir_all(&dir);
            let _ = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(dir.join("panic.log"))
                .and_then(|mut f| std::io::Write::write_all(&mut f, text.as_bytes()));
        }
    }));
}

#[cfg(test)]
mod metrics_tests {
    use super::{settings_metrics, settings_window_size};

    /// The canvas is derived, so it can be checked: rail + 720 column + 2×30
    /// padding must fit with a little slack, and every style's height is the
    /// exact sum of its title bar, 52 px footer and measured rail content.
    #[test]
    fn every_style_gets_a_canvas_its_rail_fits() {
        // style, rail width, height = title + footer 52 + rail content
        let styles = [
            ("apple", 232.0f64, 670.0f64),    // 44 + 52 + 574
            ("fluent", 240.0, 672.0),         // 46 + 52 + 574
            ("material", 88.0, 938.0),        // 56 + 52 + 830
            ("ant", 208.0, 668.0),            // 44 + 52 + 572
        ];
        let mut seen: Vec<(f64, f64)> = Vec::new();
        for (style, rail, want_h) in styles {
            let (w, h) = settings_metrics(style);
            let room = w - rail - 60.0;
            assert!(
                (700.0..=740.0).contains(&room),
                "{style}: content room {room} px does not hold the 720 column"
            );
            assert_eq!(h, want_h, "{style}: height no longer fits its rail");
            assert!(!seen.contains(&(w, h)), "{style}: canvas is a duplicate");
            seen.push((w, h));
        }
        // Unknown/legacy ids fall back to Apple rather than to a panic.
        assert_eq!(settings_metrics(""), settings_metrics("apple"));
    }

    #[test]
    fn window_size_clamps_the_padded_outer_rect() {
        let (w, h) = settings_window_size("material", 1920.0, 1032.0);
        assert_eq!((w, h), (884.0 + 44.0, 938.0 + 48.0));
        let (w, h) = settings_window_size("material", 1280.0, 900.0);
        assert_eq!(w, 884.0 + 44.0);
        assert_eq!(h, 900.0 - 24.0);
        assert!(h <= 900.0 - 24.0);
    }
}
