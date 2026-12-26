//! Index lifecycle commands.

use crate::index::{self as idx, scan::ScanOptions, watch};
use crate::model::IndexStatus;
use crate::state::AppState;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};

/// When the last full walk **finished**, in ms since the app started.
///
/// Measured from the end on purpose. A walk of `C:\` + `D:\` takes ~11 minutes
/// here (1.17M entries), and a cooldown measured from its *start* was always
/// already expired when it ended — so the first overflow after every walk
/// triggered the next one, back to back, forever: 29 walks between 21:48 and
/// 03:00, with the index rebuilding ~95% of the time and one core pinned at
/// 80%.
static LAST_REBUILD_DONE: AtomicU64 = AtomicU64::new(0);

/// Gap between two automatic walks. The index stays usable between them: the
/// watcher keeps applying what it did see, and an overflowing buffer only
/// means "some paths may be stale", not "throw the index away".
const OVERFLOW_COOLDOWN_MS: u64 = 30 * 60 * 1000;

pub fn status_of(state: &Arc<AppState>) -> IndexStatus {
    // A sweep is not a scan to report: the index is whole, every query answers,
    // and the pass only drops what the disks no longer have. It still holds
    // `scanning` so a rebuild cannot run under it.
    let sweeping = state.index.sweeping.load(Ordering::Relaxed);
    let scanning = state.index.scanning.load(Ordering::Relaxed) && !sweeping;
    let partial = state.index.partial.load(Ordering::Relaxed);
    let rebuilding = state.index.rebuilding.load(Ordering::Relaxed);
    IndexStatus {
        state: if scanning && partial {
            "scanning".into()
        } else if scanning && rebuilding {
            // A rebuild of an index that is still whole: every query keeps
            // answering from it, so this must not be dressed up as a first
            // build ("results fill in as it goes" would be a lie).
            "rebuilding".into()
        } else if scanning {
            // A reconcile: the index is whole and searchable, it is only being
            // checked against the disks. Reporting this as "scanning" made the
            // footer claim results were incomplete and the count look live.
            "verifying".into()
        } else if state.index.ready.load(Ordering::Relaxed) {
            "ready".into()
        } else if state.index.loading.load(Ordering::Relaxed) {
            // Not "idle": an idle index means "there is nothing to index yet".
            // While the saved index is being read there is plenty to index, it
            // just is not answerable yet (see `Index::loading`).
            "loading".into()
        } else {
            "idle".into()
        },
        count: state.index.count(),
        roots: state.index.roots.read().clone(),
        scanned: state.index.scanned.load(Ordering::Relaxed),
        current: state.index.current.read().clone(),
        last_built: *state.index.last_built.read(),
    }
}

#[tauri::command]
pub fn index_status(state: State<'_, Arc<AppState>>) -> IndexStatus {
    status_of(state.inner())
}

pub fn restart_watcher(app: &AppHandle, state: &Arc<AppState>) {
    let settings = state.settings.read().clone();
    if let Some(old) = state.watcher.lock().take() {
        drop(old);
    }
    let app_handle = app.clone();
    let st = state.clone();
    let handle = watch::start(
        state.index.clone(),
        settings.indexed_drives.clone(),
        settings.effective_excludes(),
        settings.index_hidden_files,
        state.paths.index(),
        move || {
            let _ = app_handle.emit("index://overflow", ());
            // Nothing listens to that event: an overflowed watcher buffer used
            // to leave the index permanently stale, so a walk has to be
            // requested from here.
            //
            // But an overflow is not a reason to re-walk the disks right away.
            // The walk itself floods the very volume the watcher is watching,
            // so its own I/O is what produces the next overflow; treating that
            // as "rebuild now" was the self-feeding loop. Three rules:
            //   1. an overflow during a walk is self-inflicted and ignored,
            //   2. after a walk, nothing automatic for OVERFLOW_COOLDOWN_MS,
            //   3. the watcher keeps its own incremental updates either way.
            let now = crate::commands::now_ms() as u64;
            if st.index.scanning.load(Ordering::Relaxed) {
                crate::debug_log::qs_log("index: watcher overflow during a walk, ignored");
                return;
            }
            let done = LAST_REBUILD_DONE.load(Ordering::Relaxed);
            if done != 0 && now.saturating_sub(done) < OVERFLOW_COOLDOWN_MS {
                crate::debug_log::qs_log(&format!(
                    "index: watcher overflow (last walk finished {}s ago, staying incremental)",
                    now.saturating_sub(done) / 1000
                ));
                return;
            }
            // Was a full walk: the walk itself floods the volume the watcher is
            // watching, so the rebuild produced the next overflow, forever. A
            // reconcile asks each directory whether anything changed there and
            // costs a fraction of a walk, so it can be the answer to "we lost
            // events" without feeding the loop.
            crate::debug_log::qs_log("index: watcher overflow -> reconcile");
            spawn_reconcile(app_handle.clone(), st.clone(), false);
        },
    );
    *state.watcher.lock() = handle;
}

/// The last reconcile's outcome, for the status page and the log.
///
/// A reconcile is the normal way to catch up (startup after a day away, an
/// overflowed watcher) and it normally changes nothing at all. Reporting the
/// numbers is the difference between "the index is fine" and "the index says it
/// is fine", so they are kept rather than only printed.
static LAST_RECONCILE: Mutex<Option<(i64, idx::reconcile::Stats)>> = Mutex::new(None);

pub fn last_reconcile() -> Option<(i64, idx::reconcile::Stats)> {
    LAST_RECONCILE.lock().ok().and_then(|g| g.clone())
}

/// Bring the loaded index up to date with the disks without walking them.
///
/// This replaces the day-old full rebuild on startup and the rebuild after a
/// watcher overflow. Both cases mean "catch up with what changed while nobody
/// was watching", which every indexed directory's own mtime can answer on its
/// own — see `index::reconcile`.
pub fn spawn_reconcile(app: AppHandle, state: Arc<AppState>, prune: bool) {
    if state.index.scanning.swap(true, Ordering::SeqCst) {
        return;
    }
    state.index.cancel.store(false, Ordering::Relaxed);
    std::thread::Builder::new()
        .name("kestrel-reconcile".into())
        .spawn(move || {
            let settings = state.settings.read().clone();
            let started = std::time::Instant::now();
            let stats = idx::reconcile::reconcile(
                &state.index,
                &settings.indexed_drives,
                &settings.effective_excludes(),
                settings.index_hidden_files,
                prune,
            );
            crate::debug_log::qs_log(&format!(
                "index: reconcile checked={} reread={} added={} removed={} gone={} pruned={} offline={} took {}ms",
                stats.checked,
                stats.reread,
                stats.added,
                stats.removed,
                stats.gone,
                stats.pruned,
                stats.offline,
                stats.ms
            ));
            if let Ok(mut slot) = LAST_RECONCILE.lock() {
                *slot = Some((chrono::Local::now().timestamp(), stats.clone()));
            }
            // Compressing and rewriting ~20 MB is the only heavy thing a pass
            // does. It now runs on every start rather than once a day, so the
            // "nothing changed" case has to stay free: a quiet pass (nothing
            // added, removed, gone or pruned) leaves the file alone, and the
            // watcher's own debounced save covers everything else.
            if !state.index.cancel.load(Ordering::Relaxed) && !stats.quiet() {
                if let Err(e) = idx::save(&state.index, &state.paths.index()) {
                    crate::debug_log::qs_log(&format!(
                        "index: saving {} entries after reconcile failed: {e}",
                        state.index.count()
                    ));
                }
            }
            state.index.scanning.store(false, Ordering::SeqCst);
            *state.index.current.write() = String::new();
            if let Some(w) = state.watcher.lock().as_ref() {
                w.paused.store(false, Ordering::Relaxed);
            }
            let _ = app.emit(
                "index://done",
                serde_json::json!({
                    "count": state.index.count(),
                    "ms": started.elapsed().as_millis() as u64,
                    "reconciled": true,
                }),
            );
        })
        .ok();
}

/// Drop the index entries whose directories are gone, on every start.
///
/// The full pass below also re-reads every directory whose mtime moved, which
/// measures 96–254 s on this machine: right once a day, wrong on every launch.
/// The ghosts this exists for (folders deleted while the app was closed) are
/// answered by the metadata probes alone — no `read_dir` at all — so the pass
/// only asks each known directory "are you still there". Measured here on
/// 69,110 directories: 14,968 ms, 0.22 ms per directory.
///
/// The probe threads run at **normal** priority on purpose. Dropping them to
/// `THREAD_PRIORITY_LOWEST` looked like the polite thing to do and cost the
/// pass its whole budget: the same 15 s run had still not finished 100 s in,
/// because a lowest-priority thread gets the lowest I/O priority as well and
/// on a spinning disk it simply never gets the head. Being cheap is the way to
/// stay out of the user's way; being last in line is not.
pub fn spawn_sweep(app: AppHandle, state: Arc<AppState>) {
    if state.index.scanning.swap(true, Ordering::SeqCst) {
        return;
    }
    state.index.sweeping.store(true, Ordering::SeqCst);
    state.index.cancel.store(false, Ordering::Relaxed);
    std::thread::Builder::new()
        .name("kestrel-sweep".into())
        .spawn(move || {
            let settings = state.settings.read().clone();
            let started = std::time::Instant::now();
            let stats = idx::reconcile::sweep_gone(&state.index, &settings.indexed_drives);
            crate::debug_log::qs_log(&format!(
                "index: sweep checked={} gone={} offline={} took {}ms",
                stats.checked, stats.gone, stats.offline, stats.ms
            ));
            if let Ok(mut slot) = LAST_RECONCILE.lock() {
                *slot = Some((chrono::Local::now().timestamp(), stats.clone()));
            }
            // Only a pass that dropped something has anything to write.
            if stats.gone > 0 && !state.index.cancel.load(Ordering::Relaxed) {
                // The file's own timestamp is what the next start reads as the
                // cache's age, and that age decides when fresh files get picked
                // up. A sweep learns about deletions only, so it must not be
                // able to push the day-old pass back by a day every time the
                // user deletes a folder between sessions.
                let written = std::fs::metadata(state.paths.index())
                    .and_then(|m| m.modified())
                    .ok();
                if let Err(e) = idx::save(&state.index, &state.paths.index()) {
                    crate::debug_log::qs_log(&format!("index: saving after sweep failed: {e}"));
                } else if let Some(t) = written {
                    if let Ok(f) = std::fs::OpenOptions::new()
                        .write(true)
                        .open(state.paths.index())
                    {
                        let _ = f.set_times(std::fs::FileTimes::new().set_modified(t));
                    }
                }
            }
            state.index.sweeping.store(false, Ordering::SeqCst);
            state.index.scanning.store(false, Ordering::SeqCst);
            let _ = app.emit(
                "index://done",
                serde_json::json!({
                    "count": state.index.count(),
                    "ms": started.elapsed().as_millis() as u64,
                    "reconciled": true,
                }),
            );
        })
        .ok();
}

pub fn spawn_rebuild(app: AppHandle, state: Arc<AppState>) {
    if state.index.scanning.swap(true, Ordering::SeqCst) {
        return;
    }
    // A walk over an index that already holds entries is a *replacement*, not a
    // partial view: until it finishes the old index is still whole and answers
    // every query. Only a walk that starts from nothing has to say so.
    state
        .index
        .partial
        .store(state.index.count() == 0, Ordering::Relaxed);
    state
        .index
        .rebuilding
        .store(state.index.count() > 0, Ordering::Relaxed);
    state.index.cancel.store(false, Ordering::Relaxed);
    state.index.scanned.store(0, Ordering::Relaxed);
    if let Some(w) = state.watcher.lock().as_ref() {
        w.paused.store(true, Ordering::Relaxed);
    }

    // The walk reports per directory; this thread is what turns that into the
    // `scanned`/`current` the two windows read. It has to be a separate thread
    // because those writes happen from the walker's own callbacks, which never
    // run while the consumer loop is blocked inside one wide directory.
    let ticker = std::sync::Arc::new(idx::scan::Progress::new());
    let stop_tick = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let tick_state = state.clone();
    let tick_app = app.clone();
    let tick_read = std::sync::Arc::clone(&ticker);
    let tick_stop = std::sync::Arc::clone(&stop_tick);
    let ticker_thread = std::thread::Builder::new()
        .name("kestrel-scan-tick".into())
        .spawn(move || {
            let mut last_emit = 0u64;
            while !tick_stop.load(Ordering::Relaxed) {
                // Hand the cancel button to the walker threads; they are the
                // only ones running while one wide directory is being drained.
                if tick_state.index.cancel.load(Ordering::Relaxed) {
                    tick_read.stop();
                }
                let n = tick_read.walked();
                let here = tick_read.here();
                if n > 0 {
                    tick_state.index.scanned.store(n, Ordering::Relaxed);
                }
                if !here.is_empty() {
                    *tick_state.index.current.write() = here.clone();
                }
                let now = crate::commands::now_ms() as u64;
                if now.saturating_sub(last_emit) > 900 {
                    last_emit = now;
                    let _ = tick_app.emit(
                        "index://progress",
                        serde_json::json!({ "scanned": n, "current": here }),
                    );
                }
                std::thread::sleep(std::time::Duration::from_millis(120));
            }
        });

    std::thread::Builder::new()
        .name("kestrel-scan".into())
        .spawn(move || {
            let settings = state.settings.read().clone();
            let excludes = settings.effective_excludes();
            let started = std::time::Instant::now();
            let app_progress = app.clone();
            let last_emit = std::sync::atomic::AtomicU64::new(0);

            let opts = ScanOptions {
                roots: &settings.indexed_drives,
                excludes: &excludes,
                include_hidden: settings.index_hidden_files,
            };

            let st = state.clone();
            let entries = idx::scan::scan_ticked(
                &opts,
                &state.index.cancel,
                &state.index.scanned,
                |n, cur| {
                    *st.index.current.write() = cur.to_string();
                    let now = crate::commands::now_ms() as u64;
                    let prev = last_emit.load(Ordering::Relaxed);
                    // Once a second, not every 220 ms: each event makes the
                    // frontend re-render the whole launcher, and during a walk
                    // that is a steady drag on the window the user is typing
                    // into. The counter is decoration; 1 Hz reads as smooth.
                    if now.saturating_sub(prev) > 1000 {
                        last_emit.store(now, Ordering::Relaxed);
                        let _ = app_progress.emit(
                            "index://progress",
                            serde_json::json!({ "scanned": n, "current": cur }),
                        );
                    }
                },
                &ticker,
            );

            // Stop the ticker before anything is cleared, or its next write
            // could put a finished walk's directory back on screen.
            stop_tick.store(true, Ordering::Relaxed);
            if let Ok(h) = ticker_thread {
                let _ = h.join();
            }
            state.index.rebuilding.store(false, Ordering::Relaxed);

            let count = entries.len();
            // A cancelled walk only produced a *partial* entry set. Swapping it
            // in would silently shrink the index until the next rebuild, so the
            // previous index is kept as-is and the partial scan is dropped.
            if state.index.cancel.swap(false, Ordering::Relaxed) {
                crate::debug_log::qs_log(&format!(
                    "scan cancelled after {count} entries: keeping the previous index"
                ));
                drop(entries);
                state.index.scanning.store(false, Ordering::SeqCst);
                // This walk also counts as "the disks were just walked": an
                // overflow right after a cancelled one must not start another.
                LAST_REBUILD_DONE.store(crate::commands::now_ms() as u64, Ordering::Relaxed);
                *state.index.current.write() = String::new();
                if let Some(w) = state.watcher.lock().as_ref() {
                    w.paused.store(false, Ordering::Relaxed);
                }
                let _ = app.emit(
                    "index://done",
                    serde_json::json!({
                        "count": state.index.count(),
                        "ms": started.elapsed().as_millis() as u64,
                        "cancelled": true,
                    }),
                );
                return;
            }
            state
                .index
                .replace(entries, settings.indexed_drives.clone());
            // A silent failure here is invisible until the next cold start,
            // which then re-scans the whole disk for no visible reason.
            if let Err(e) = idx::save(&state.index, &state.paths.index()) {
                crate::debug_log::qs_log(&format!(
                    "index: saving {count} entries failed: {e} (next start will re-scan)"
                ));
            }
            state.index.scanning.store(false, Ordering::SeqCst);
            *state.index.current.write() = String::new();
            LAST_REBUILD_DONE.store(crate::commands::now_ms() as u64, Ordering::Relaxed);
            // The arena describes the slot shape, and a rebuild replaces it: one
            // pass over every path here is cheaper than the first keystroke
            // after the rebuild paying for it.
            state.index.warm_arena();

            if let Some(w) = state.watcher.lock().as_ref() {
                w.paused.store(false, Ordering::Relaxed);
            }
            let _ = app.emit(
                "index://done",
                serde_json::json!({
                    "count": count,
                    "ms": started.elapsed().as_millis() as u64,
                }),
            );
        })
        .ok();
}

#[tauri::command]
pub fn rebuild_index(app: AppHandle, state: State<'_, Arc<AppState>>) {
    spawn_rebuild(app, state.inner().clone());
}

#[tauri::command]
pub fn cancel_index(state: State<'_, Arc<AppState>>) {
    state.index.cancel.store(true, Ordering::Relaxed);
}

/// Load a previously persisted index on startup.
///
/// Returns the format version of the loaded index, or `None` when there is
/// none. An index written by an older build cannot be decoded (different entry
/// layout), so the caller rebuilds from scratch — but the stale file is *kept*
/// until that rebuild succeeds. Two reasons:
///
/// * `idx::save` writes a temp file and renames it over the old one, so a
///   successful rebuild replaces it atomically and never leaves a half-written
///   index behind. Deleting up front buys nothing there.
/// * Deleting up front means a cancelled or failed rebuild leaves the user with
///   no index at all, and every later start pays the full scan again. Keeping
///   the stale file makes a failed rebuild cost one wasted scan instead of a
///   permanent regression to cold starts.
///
/// The historical reason for deleting eagerly was disk space: the old
/// uncompressed format ran to hundreds of megabytes. The current format is
/// deflate-compressed (about 20 MB for a full disk), so holding it for the
/// length of one rebuild is cheap.
pub fn load_persisted(state: &Arc<AppState>) -> Option<u32> {
    // Only a file from a *newer* build is refused before decoding: its layout is
    // one this build cannot know. Older layouts are readable (v6/v7 still carry
    // their single compressed stream), and a format bump must never cost the
    // user a full disk walk — the 677k-entry rebuild this release exists to
    // avoid would land right on the start that upgraded.
    if let Some(v) = idx::peek_version(&state.paths.index()) {
        if v > idx::CURRENT_VERSION {
            crate::debug_log::qs_log(&format!(
                "index: on-disk format v{v} is newer than v{}, rebuilding",
                idx::CURRENT_VERSION
            ));
            return None;
        }
    }
    let version = idx::load(&state.index, &state.paths.index())?;
    if version < idx::CURRENT_VERSION {
        // Readable but older: rewrite it in the current layout instead of
        // rebuilding, off the startup path so the window keeps the index it
        // just decoded. The delay is there to stay out of the first seconds of
        // use — encoding 677k entries is not free even in parallel.
        crate::debug_log::qs_log(&format!(
            "index: loaded v{version}, re-saving as v{} in the background",
            idx::CURRENT_VERSION
        ));
        let st = state.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(6));
            if st.index.scanning.load(std::sync::atomic::Ordering::Relaxed) {
                // A rebuild is already going to write the current layout.
                return;
            }
            match idx::save(&st.index, &st.paths.index()) {
                Ok(()) => crate::debug_log::qs_log(&format!(
                    "index: re-saved v{version} as v{}",
                    idx::CURRENT_VERSION
                )),
                Err(e) => crate::debug_log::qs_log(&format!("index: re-save failed: {e}")),
            }
        });
    }
    Some(version)
}

#[tauri::command]
pub fn clear_index(state: State<'_, Arc<AppState>>) {
    state.index.clear();
    let _ = std::fs::remove_file(state.paths.index());
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(tag: &str) -> Arc<AppState> {
        AppState::new(std::env::temp_dir().join(format!(
            "kestrel-status-{tag}-{}",
            std::process::id()
        )))
    }

    /// A sweep is not a scan the user is meant to see.
    ///
    /// The index it walks is whole and answers every query, and the pass runs
    /// for 15 s on every start here. Reported as a scan it would put "核对中" in
    /// the footer of a launcher that was just opened — a caveat about an index
    /// that is not missing anything.
    #[test]
    fn a_sweep_does_not_read_as_scanning() {
        let st = scratch("sweep");
        st.index.ready.store(true, Ordering::Relaxed);
        assert_eq!(status_of(&st).state, "ready");

        // Mutual exclusion only: no rebuild may run under a sweep.
        st.index.scanning.store(true, Ordering::SeqCst);
        st.index.sweeping.store(true, Ordering::SeqCst);
        assert_eq!(status_of(&st).state, "ready", "a sweep is not a scan");

        // The same flag on its own is the reconcile the footer already knows.
        st.index.sweeping.store(false, Ordering::SeqCst);
        assert_eq!(status_of(&st).state, "verifying");
    }
}
