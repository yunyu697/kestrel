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

/// Take the index for a pass, waiting for a gap instead of giving up.
///
/// The sweep holds the index per slice, not per cycle, so a pass that arrives
/// mid-slice only has to wait for the pause.
fn claim_index(index: &idx::Index, patience: std::time::Duration) -> bool {
    let deadline = std::time::Instant::now() + patience;
    loop {
        if !index.scanning.swap(true, Ordering::SeqCst) {
            return true;
        }
        if std::time::Instant::now() >= deadline {
            return false;
        }
        std::thread::sleep(std::time::Duration::from_millis(250));
    }
}

/// Bring the loaded index up to date with the disks without walking them.
///
/// This replaces the day-old full rebuild on startup and the rebuild after a
/// watcher overflow. Both cases mean "catch up with what changed while nobody
/// was watching", which every indexed directory's own mtime can answer on its
/// own — see `index::reconcile`.
pub fn spawn_reconcile(app: AppHandle, state: Arc<AppState>, prune: bool) {
    // Wait for the sweep's next pause instead of giving up: the sweep hands the
    // index back between slices, and a daily pass that silently skipped itself
    // because a slice happened to be running is the one failure this cannot have.
    if !claim_index(&state.index, std::time::Duration::from_secs(90)) {
        crate::debug_log::qs_log("index: reconcile gave up waiting for the sweep to pause");
        return;
    }
    state.index.cancel.store(false, Ordering::Relaxed);
    std::thread::Builder::new()
        .name("kestrel-reconcile".into())
        .spawn(move || {
            let settings = state.settings.read().clone();
            let started = std::time::Instant::now();
            crate::mem::trace("reconcile start");
            let stats = idx::reconcile::reconcile(
                &state.index,
                &settings.indexed_drives,
                &settings.effective_excludes(),
                settings.index_hidden_files,
                prune,
            );
            crate::mem::trace("reconcile done");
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
            // A full pass has just verified every directory, so the sweep's
            // cycle starts over from the beginning rather than resuming a cursor
            // that was measured against an older index.
            reset_sweep_cursor(&state.paths);
            // Compressing and rewriting ~20 MB is the only heavy thing a pass
            // does. It now runs on every start rather than once a day, so the
            // "nothing changed" case has to stay free: a quiet pass (nothing
            // added, removed, gone or pruned) leaves the file alone, and the
            // watcher's own debounced save covers everything else.
            if !state.index.cancel.load(Ordering::Relaxed) && !stats.quiet() {
                if let Err(e) = idx::persist(
                    &state.index,
                    &state.paths.index(),
                    &state.paths.index_delta(),
                ) {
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
/// Catch up on deletions without a pass that owns the disk.
///
/// The full pass below also re-reads every directory whose mtime moved, which
/// measures 96–254 s on this machine: right once a day, wrong on every launch.
/// The ghosts this exists for (folders deleted while the app was closed) are
/// answered by the metadata probes alone — no `read_dir` at all — so the work
/// only asks each known directory "are you still there". Even that is not cheap
/// here: 69,100 directories measured 222 s of walking in this session's
/// measurement, most of it on cloud-placeholder and recycle-bin trees, and a
/// 14.9 s reading for the same code earlier in the day turned out to be a warm
/// cache rather than the price.
///
/// So no launch pays for the whole cycle. A launch pays one slice: walk on from
/// the cursor in `sweep.json`, stop at `SWEEP_BUDGET_MS`, write back where it
/// got to. The rest of the cycle trickles in the background, one slice every
/// [15 s] `SWEEP_PAUSE`, because a slice per launch would need about a hundred
/// launches to close a cycle — the same as never on a machine that is restarted
/// once a day. What that costs: a folder deleted between sessions is dropped
/// when the cycle reaches it, not on the next start. Correctness keeps its own
/// 24-hour pass, which reads every directory again (deleted subtrees included)
/// and resets the cycle, so the slice walk only ever shortens the wait.
///
/// The index is borrowed for a slice, never for the cycle: the daily pass and an
/// overflow reconcile both have to be able to step in between slices, and a
/// sweep holding the index for an hour would starve them into "not today".
///
/// The probe threads run at **normal** priority on purpose. Dropping them to
/// `THREAD_PRIORITY_LOWEST` looked like the polite thing to do and cost the
/// pass its whole budget: the same 15 s run had still not finished 100 s in,
/// because a lowest-priority thread gets the lowest I/O priority as well and
/// on a spinning disk it simply never gets the head. Being cheap is the way to
/// stay out of the user's way; being last in line is not.
pub fn spawn_sweep(app: AppHandle, state: Arc<AppState>) {
    std::thread::Builder::new()
        .name("kestrel-sweep".into())
        .spawn(move || {
            let settings = state.settings.read().clone();
            let roots = settings.indexed_drives.clone();
            let cursor_path = state.paths.sweep();
            let cycle_start = std::time::Instant::now();
            let mut after = read_sweep_cursor(&cursor_path);
            // Prepared once per cycle: sorting 46,700 paths again for every
            // slice would cost more than the probes it schedules. Packed into
            // one arena, because a cycle holds it for ten launches.
            let mut dirs: Option<idx::reconcile::DirList> = None;
            loop {
                if state.index.scanning.swap(true, Ordering::SeqCst) {
                    std::thread::sleep(SWEEP_PAUSE);
                    continue;
                }
                state.index.sweeping.store(true, Ordering::SeqCst);
                if dirs.is_none() {
                    dirs = Some(idx::reconcile::prepare(&state.index));
                    crate::mem::trace("sweep prepared");
                }
                let empty = idx::reconcile::DirList::default();
                let list = dirs.as_ref().unwrap_or(&empty);
                let (stats, next) = idx::reconcile::sweep_dirs(
                    &state.index,
                    list,
                    &roots,
                    after.as_deref(),
                    idx::reconcile::SWEEP_BUDGET_MS,
                    idx::reconcile::SWEEP_MIN_PROGRESS,
                );
                crate::mem::trace("sweep slice");
                crate::debug_log::qs_log(&format!(
                    "index: sweep checked={} gone={} offline={} took {}ms pause={}s cursor={}",
                    stats.checked,
                    stats.gone,
                    stats.offline,
                    stats.ms,
                    sweep_pause(stats.checked).as_secs(),
                    next.as_deref().unwrap_or("cycle-done")
                ));
                // Written even when nothing was found: reaching the end is what
                // tells the next start to begin again, and a stale cursor means
                // the same stretch gets walked twice.
                write_sweep_cursor(&cursor_path, next.as_deref());
                if let Ok(mut slot) = LAST_RECONCILE.lock() {
                    *slot = Some((chrono::Local::now().timestamp(), stats.clone()));
                }
                // Only a slice that dropped something has anything to write.
                if stats.gone > 0 && !state.index.cancel.load(Ordering::Relaxed) {
                    save_after_sweep(&state);
                }
                state.index.sweeping.store(false, Ordering::SeqCst);
                state.index.scanning.store(false, Ordering::SeqCst);
                match next {
                    Some(n) => {
                        after = Some(n);
                        std::thread::sleep(sweep_pause(stats.checked));
                    }
                    None => {
                        let _ = app.emit(
                            "index://done",
                            serde_json::json!({
                                "count": state.index.count(),
                                "ms": cycle_start.elapsed().as_millis() as u64,
                                "reconciled": true,
                            }),
                        );
                        break;
                    }
                }
            }
        })
        .ok();
}

/// How long the background walk waits between slices.
///
/// Long enough that the disk is idle most of the time and the user only ever
/// sees one short slice at a time; short enough that a cycle closes inside one
/// session rather than across a week of launches.
const SWEEP_PAUSE: std::time::Duration = std::time::Duration::from_secs(15);

/// How long to wait before the next slice, given how much the last one cleared.
///
/// A flat 15 s fits the fast half of this machine — C: answers ~9,700
/// directories inside one budget — and misses the slow half: the cloud
/// placeholder and recycle-bin regions of D: return 192–608 directories in the
/// same 1,500 ms, so a ~30-slice cycle spent 7.5 minutes of which nearly all was
/// waiting. The pause follows the *measured* rate rather than an assumed one: a
/// slice that could not clear 512 directories is stuck in a slow region and
/// waits 5 s, one under 2,048 waits 8 s, anything faster keeps the 15 s. Even at
/// the shortest pause the duty cycle stays at 1.5 s of work per 6.5 s (23 %),
/// which is what keeps this a background pass instead of a second index build.
fn sweep_pause(checked: usize) -> std::time::Duration {
    if checked < 512 {
        std::time::Duration::from_secs(5)
    } else if checked < 2048 {
        std::time::Duration::from_secs(8)
    } else {
        SWEEP_PAUSE
    }
}

fn read_sweep_cursor(path: &std::path::Path) -> Option<String> {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
        .and_then(|v| {
            v.get("after")
                .and_then(|a| a.as_str())
                .map(|s| s.to_string())
        })
}

fn write_sweep_cursor(path: &std::path::Path, after: Option<&str>) {
    let _ = std::fs::write(path, serde_json::json!({ "after": after }).to_string());
}

/// Persist what a slice dropped, without ageing the cache's own timestamp.
///
/// The file's own mtime is what the next start reads as the cache's age, and
/// that age decides when fresh files get picked up. A sweep learns about
/// deletions only, so it must not be able to push the day-old pass back by a
/// day every time the user deletes a folder between sessions.
fn save_after_sweep(state: &Arc<AppState>) {
    let written = std::fs::metadata(state.paths.index())
        .and_then(|m| m.modified())
        .ok();
    if let Err(e) = idx::persist(
        &state.index,
        &state.paths.index(),
        &state.paths.index_delta(),
    ) {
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

/// Point the sweep back at the beginning of its cycle.
///
/// A full pass (or a rebuild) has just looked at every directory itself, so
/// resuming an older cursor would only re-walk a stretch already known good —
/// and, worse, would silently skip the head of the list for a whole cycle.
fn reset_sweep_cursor(paths: &crate::state::Paths) {
    write_sweep_cursor(&paths.sweep(), None);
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
    reset_sweep_cursor(&state.paths);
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
            if let Err(e) = idx::persist(
                &state.index,
                &state.paths.index(),
                &state.paths.index_delta(),
            ) {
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
    // The base file is only rewritten when a delta was not worth writing, so
    // most starts have a few minutes of changes waiting beside it. Replaying
    // them costs a few dozen entries; refusing would put every one of those
    // changes behind a disk walk instead. A delta that does not match the base
    // is dropped silently by `replay_delta` — it is a cache, not a record.
    let _ = idx::replay_delta(
        &state.index,
        &state.paths.index(),
        &state.paths.index_delta(),
    );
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
            match idx::persist(&st.index, &st.paths.index(), &st.paths.index_delta()) {
                Ok(_) => crate::debug_log::qs_log(&format!(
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
    // The delta describes changes against a file that no longer exists: left
    // behind it would be ignored on load (its base locks stop matching) and
    // merely sit there, so it goes with the file it belongs to.
    let _ = std::fs::remove_file(state.paths.index_delta());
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

    /// The wait after a slice follows what the slice actually got through.
    ///
    /// The numbers are the ones this machine produced: C: clears 9,700+
    /// directories in a budget while the slow regions of D: return 192–608. A
    /// flat pause would have the slow half — the half that needs the most
    /// slices — waiting longest between them, which is how a cold cycle reached
    /// 7.5 minutes.
    #[test]
    fn a_slow_slice_waits_less_than_a_fast_one() {
        let slow = sweep_pause(192);
        let middling = sweep_pause(608);
        let fast = sweep_pause(9_792);
        assert!(slow < middling, "慢区不该比中速区等得久");
        assert!(middling < fast, "中速区不该比快区等得久");
        assert_eq!(fast, SWEEP_PAUSE, "快区维持原来的 15 s");
        // 每片 1,500 ms；最短暂停下「工作 + 等待」要不短于工作的四倍，
        // 也就是占空比 ≤25%，清扫才不会变成一件前台的事。
        let budget = 1_500u128;
        assert!(
            budget + slow.as_millis() >= budget * 4,
            "最短暂停太短：占空比会超过 25%"
        );
    }
}
