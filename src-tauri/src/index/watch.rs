//! Filesystem watcher -> incremental index maintenance.

use super::{make_entry, scan, Index};
use notify::{Event, EventKind, RecursiveMode, Watcher};
use parking_lot::Mutex;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError};
use std::sync::Arc;
use std::time::Duration;

/// How many entries a single directory event may pull in before the cheap
/// path gives up and asks for a full rebuild. Big enough for the usual
/// "an app rewrote its config tree" case, small enough that a mistaken root
/// event cannot make the watcher walk a whole drive.
const SUBTREE_BUDGET: usize = 20_000;

/// Seconds of quiet before the in-memory index is written back to disk.
///
/// Without this the persisted file only ever held the last *full* scan, so a
/// restart silently reverted to a snapshot that could be weeks old — the very
/// state that makes "search cannot find X" come back.
///
/// Five minutes, not twenty seconds. Writing the whole store means deflating
/// every entry and rewriting ~14 MB, which is seconds of CPU and tens of
/// megabytes of writes; on a machine that changes files constantly, a 20-second
/// timer fires every cycle and the "background" save becomes the loudest thing
/// the process does. The index is a cache: losing a few minutes of incremental
/// updates to a crash costs one stale-mtime check per directory, while saving
/// that often costs battery and disk all day.
const SAVE_QUIET: Duration = Duration::from_secs(300);

/// How often collected events are applied to the index.
///
/// They used to be applied only when `recv_timeout(500ms)` actually timed out,
/// i.e. only when the filesystem went quiet for half a second. A machine that
/// streams events — a VM, an IDE, a package manager — never provides that gap,
/// so the buffer filled up and was then *cleared*: every change since the last
/// quiet moment was dropped and a full walk was requested instead. On this
/// machine that produced an "overflow" about every ten seconds with nothing
/// actually overflowing.
const DRAIN_INTERVAL: Duration = Duration::from_millis(400);

/// Buffer size that forces an immediate drain regardless of the interval.
const PENDING_DRAIN_NOW: usize = 1_500;

/// The only size at which the buffer is genuinely thrown away, as a memory
/// guard. Reaching this is a real bug, not normal load.
const PENDING_HARD_CAP: usize = 60_000;

/// Whether a notification names the snapshot this watcher itself just wrote.
fn is_own_index_path(low: &str, save_path: &str, save_tmp: &str) -> bool {
    low == save_path || low == save_tmp
}

/// The snapshot, its temporary, and the delta that sits beside them.
///
/// The delta has to be in here for the same reason the snapshot is: it lives in
/// the index directory, which is indexed, so writing it fires `Modify` — which
/// would set `dirty` and make the next window rewrite the delta that caused it.
fn is_own_index_file(low: &str, save_path: &str, save_tmp: &str) -> bool {
    if is_own_index_path(low, save_path, save_tmp) {
        return true;
    }
    let delta = Path::new(save_path).with_extension("delta");
    let delta_s = delta.to_string_lossy().to_ascii_lowercase();
    low == delta_s || low == format!("{delta_s}.tmp")
}

pub struct WatcherHandle {
    /// Held so the watcher stays alive for as long as the handle exists.
    /// Dropping it stops the filesystem notifications.
    #[allow(dead_code)]
    pub watcher: Mutex<notify::RecommendedWatcher>,
    pub paused: Arc<AtomicBool>,
    /// Set by the event thread once the index has moved past the persisted
    /// file; the saver thread clears it after writing.
    dirty: Arc<AtomicBool>,
}

impl WatcherHandle {
    /// Persist the index if it has changed since the last save.
    ///
    /// Called on exit so an ungraceful shutdown still keeps what the watcher
    /// learned (the debounced save may have been seconds away).
    pub fn flush(&self, index: &Index, file: &Path) {
        if self.dirty.swap(false, Ordering::Relaxed) {
            let delta = file.with_extension("delta");
            if let Err(e) = super::persist(index, file, &delta) {
                crate::debug_log::qs_log(&format!("index: flush on exit failed: {e}"));
            }
        }
    }
}

pub fn start(
    index: Arc<Index>,
    roots: Vec<String>,
    excludes: Vec<String>,
    include_hidden: bool,
    save_path: PathBuf,
    on_overflow: impl Fn() + Send + Clone + 'static,
) -> Option<WatcherHandle> {
    // The index lives under a watched drive by default. Ignoring our own
    // snapshot stops a permanent loop (save -> Modify -> dirty -> save) and
    // keeps the file's mtime usable as the cache's real age.
    let save_path_s = save_path.to_string_lossy().to_ascii_lowercase();
    let save_tmp_s = save_path
        .with_extension("tmp")
        .to_string_lossy()
        .to_ascii_lowercase();

    let (tx, rx) = channel::<notify::Result<Event>>();
    let mut watcher = notify::recommended_watcher(move |res| {
        let _ = tx.send(res);
    })
    .ok()?;

    for root in &roots {
        let p = Path::new(root);
        if p.exists() {
            let _ = watcher.watch(p, RecursiveMode::Recursive);
        }
    }

    let paused = Arc::new(AtomicBool::new(false));
    let paused_thread = paused.clone();
    let dirty = Arc::new(AtomicBool::new(false));

    // Debounced write-back. Keeping this off the event thread matters: the
    // full write compresses the whole index and would stall notifications for
    // seconds. Most windows only write the delta (a few KB); `persist` decides.
    {
        let index = index.clone();
        let paused = paused.clone();
        let dirty = dirty.clone();
        let delta_path = save_path.with_extension("delta");
        std::thread::Builder::new()
            .name("kestrel-index-save".into())
            .spawn(move || loop {
                std::thread::sleep(SAVE_QUIET);
                if !dirty.swap(false, Ordering::Relaxed) {
                    continue;
                }
                // A rebuild will write its own snapshot; saving the old store
                // here would only fight it.
                if paused.load(Ordering::Relaxed) {
                    dirty.store(true, Ordering::Relaxed);
                    continue;
                }
                let started = std::time::Instant::now();
                if let Err(e) = super::persist(&index, &save_path, &delta_path) {
                    crate::debug_log::qs_log(&format!("index: background save failed: {e}"));
                } else {
                    // Worth one line every five minutes: it is the only visible
                    // sign of how much the store actually changes, and the
                    // symptom that started this thread was a save loop. The
                    // counters say what the applier did in that window, which
                    // is what separates "the disk is busy" from "the watcher
                    // made itself busy".
                    let (paths, dirs, entries, apply_ms, skipped) = take_apply_stats();
                    crate::debug_log::qs_log(&format!(
                        "index: background save took {}ms | since last save: {paths} paths, \
                         {dirs} subtree walks ({entries} entries), {skipped} heavy walks \
                         debounced, {apply_ms}ms in the applier",
                        started.elapsed().as_millis()
                    ));
                }
            })
            .ok()?;
    }

    let overflow_for_events = on_overflow.clone();
    let save_path_s = save_path_s.clone();
    let save_tmp_s = save_tmp_s.clone();

    // Applying a batch can walk a subtree: seconds of disk work under a write
    // lock. It used to run on the thread that receives notifications, so while
    // it ran the notify channel backed up and then reported itself as
    // overflowed — and an overflow asks for a full rebuild, the very loop this
    // file exists to avoid. The receiver now only collects paths; a second
    // thread owns every write to the index.
    let (batch_tx, batch_rx) = std::sync::mpsc::channel::<Vec<PathBuf>>();
    // Compiled once here: the receiver asks it about every event path, and
    // rebuilding the list per path cost more than the filtering itself.
    let excludes_match = scan::Excludes::new(&excludes);
    {
        let index = index.clone();
        let excludes_apply = excludes.clone();
        let dirty = dirty.clone();
        std::thread::Builder::new()
            .name("kestrel-index-apply".into())
            .spawn(move || {
                while let Ok(first) = batch_rx.recv() {
                    // Anything already queued is folded into this pass. The
                    // walker can be slower than the event rate, and applying
                    // five small batches would cost five write locks in a row
                    // for the same tree.
                    let mut set: HashSet<PathBuf> = first.into_iter().collect();
                    while let Ok(more) = batch_rx.try_recv() {
                        set.extend(more);
                    }
                    apply_batch(
                        &index,
                        &excludes_apply,
                        include_hidden,
                        &dirty,
                        set.into_iter().collect(),
                    );
                }
            })
            .ok()?;
    }

    std::thread::Builder::new()
        .name("kestrel-watch".into())
        .spawn(move || {
            let mut pending: HashSet<PathBuf> = HashSet::new();
            let mut last_drain = std::time::Instant::now();
            loop {
                match rx.recv_timeout(Duration::from_millis(500)) {
                    Ok(Ok(event)) => {
                        if paused_thread.load(Ordering::Relaxed) {
                            continue;
                        }
                        match event.kind {
                            EventKind::Create(_) | EventKind::Modify(_) | EventKind::Remove(_) => {
                                for p in event.paths {
                                    let s = p.to_string_lossy().to_string();
                                    let low = s.to_ascii_lowercase();
                                    if is_own_index_file(&low, &save_path_s, &save_tmp_s) {
                                        continue;
                                    }
                                    if !excludes_match.matches(&s) {
                                        pending.insert(p);
                                    }
                                }
                                if pending.len() > PENDING_HARD_CAP {
                                    pending.clear();
                                    overflow_for_events();
                                }
                            }
                            EventKind::Other => {}
                            _ => {}
                        }
                    }
                    Ok(Err(e)) => {
                        // The channel itself failed: notifications are really
                        // missing, so a full walk is the only honest answer.
                        crate::debug_log::qs_log(&format!("index: watcher channel error: {e}"));
                        overflow_for_events();
                    }
                    Err(RecvTimeoutError::Timeout) => {}
                    Err(RecvTimeoutError::Disconnected) => break,
                }
                // Hand the batch over on a deadline. The old code applied it
                // only when `recv_timeout` timed out, i.e. only when the disk
                // went quiet for half a second: a machine that streams events
                // never provides that gap, so `pending` grew to the cap and was
                // then thrown away — every change dropped, and a pointless full
                // walk requested instead.
                if pending.is_empty() {
                    continue;
                }
                if last_drain.elapsed() < DRAIN_INTERVAL && pending.len() < PENDING_DRAIN_NOW {
                    continue;
                }
                last_drain = std::time::Instant::now();
                if batch_tx.send(pending.drain().collect()).is_err() {
                    break;
                }
            }
        })
        .ok()?;

    Some(WatcherHandle {
        watcher: Mutex::new(watcher),
        paused,
        dirty,
    })
}

/// Fold one collected batch of paths into the index.
///
/// Runs on its own thread so the notification channel is always read promptly;
/// see the comment in `start`. Every write here must stay under one batch:
/// deletions are gathered and applied once, which keeps the write lock to one
/// acquisition per tick instead of one per event.
fn apply_batch(
    index: &Index,
    excludes: &[String],
    include_hidden: bool,
    dirty: &AtomicBool,
    batch: Vec<PathBuf>,
) {
    // Counters for the periodic log line. Cheap enough to leave on, and the
    // only visible way to tell "the watcher is busy because the disk is busy"
    // from "the watcher is busy because of its own design".
    APPLIED_PATHS.fetch_add(batch.len() as i64, Ordering::Relaxed);
    let started = std::time::Instant::now();
    // Deletions are collected and applied once: one write lock per tick
    // instead of one per event.
    let mut removals: Vec<String> = Vec::new();
    for p in batch {
        let s = p.to_string_lossy().to_string();
        if !p.exists() {
            // A path the index never held cannot own indexed children either,
            // so this is a no-op.
            if index.knows(&s) {
                removals.push(s);
            }
            continue;
        }
        // The walker skips hidden entries when the setting is off; the watcher
        // has to reach the same verdict on its own, or hidden paths creep in.
        if !include_hidden {
            let hidden = std::fs::symlink_metadata(&p)
                .map(|m| super::is_hidden(&m, &p))
                .unwrap_or(false);
            if hidden {
                continue;
            }
        }
        // A directory notification describes the directory only. Anything it
        // now contains has to be walked, or a tree that was deleted and
        // recreated (or moved in whole) never comes back into the index.
        //
        // Only for directories the index does not know: `Modify` fires for the
        // parent whenever a file inside changes, and re-walking a build tree on
        // every write would keep the disk busy forever.
        if p.is_dir() {
            let disk = std::fs::symlink_metadata(&p)
                .ok()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs() as i64);
            let stale = match index.mtime_of(&s) {
                // MSRV is 1.77: `Option::is_none_or` is newer, so spell it out.
                Some(indexed) => match disk {
                    // Not `>`: a whole tree can be copied into an existing
                    // directory within one second, and a preserved timestamp
                    // can also move backwards. Any change has to make the
                    // snapshot stale.
                    Some(d) => d != indexed,
                    None => true,
                },
                None => true,
            };
            if !stale {
                continue;
            }
            if too_large_known(&s) {
                continue;
            }
            // A large tree that is being written to (a build output, a cache
            // dir, a sync folder) changes its own mtime on every write, so the
            // staleness check above never lets up and the same thousands of
            // entries get re-walked again and again. Measured on this machine:
            // 22 walks / 30k entries in five idle minutes cost 18 s of CPU —
            // twice the cost of saving the whole index. Skipping a repeat walk
            // only delays freshness by the debounce; the next stale event and
            // the daily walk both put the tree back.
            if walk_blocked(&s) || !walk_budget_ok() {
                SKIPPED_WALKS.fetch_add(1, Ordering::Relaxed);
                continue;
            }
            let started_walk = std::time::Instant::now();
            match scan::scan_subtree(&s, excludes, include_hidden, SUBTREE_BUDGET) {
                Some(entries) => {
                    let walk_ms = started_walk.elapsed().as_millis() as i64;
                    WALKED_DIRS.fetch_add(1, Ordering::Relaxed);
                    WALKED_ENTRIES.fetch_add(entries.len() as i64, Ordering::Relaxed);
                    WALK_BUDGET_SPENT.fetch_add(walk_ms, Ordering::Relaxed);
                    // Any walk is remembered now, not only a heavy one: a
                    // directory's mtime changes on every child create/delete, so
                    // a build or a browser profile re-triggers its own walk on
                    // every batch and returns the same tree 400 ms later.
                    walk_done(&s, entries.len());
                    // Which directory can cost half a second per entry is not
                    // guessable from a count, so name the expensive ones.
                    if walk_ms >= 250 {
                        crate::debug_log::qs_log(&format!(
                            "index: subtree walk {s} entries={} took {walk_ms}ms",
                            entries.len()
                        ));
                    }
                    // A directory event describes the whole subtree. The old
                    // snapshot is replaced in one write lock, which also drops
                    // files that vanished without their own Remove event.
                    index.replace_subtree(&s, entries);
                    if let Some(dir) = make_entry(&p) {
                        index.upsert(dir);
                    }
                    dirty.store(true, Ordering::Relaxed);
                }
                None => {
                    // Too large to index piecemeal. This must *not* escalate to
                    // a full walk: a build tree (`target`, `node_modules`)
                    // changes every few seconds and easily holds more than
                    // `SUBTREE_BUDGET` entries, so escalating turned "the
                    // compiler ran" into a twenty-minute scan of every drive —
                    // measured on this repo, which sits on a watched drive.
                    // The snapshot for that one directory stays as it was; the
                    // daily walk is what eventually refreshes it. Remembered so
                    // the next write into the same tree does not walk the
                    // whole budget again just to give up again.
                    too_large_remember(&s);
                    too_large_logged(&s);
                }
            }
        } else if let Some(e) = make_entry(&p) {
            index.upsert(e);
            dirty.store(true, Ordering::Relaxed);
        }
    }
    if !removals.is_empty() {
        index.remove_paths(&removals);
        dirty.store(true, Ordering::Relaxed);
    }
    APPLY_MS.fetch_add(started.elapsed().as_millis() as i64, Ordering::Relaxed);
}

/// Note a subtree that blew the walk budget, at most once every ten minutes.
///
/// A build tree fires this on every write, so it is rate-limited; the directory
/// is left with its previous snapshot and the daily walk picks it up later.
fn too_large_logged(path: &str) {
    static LAST: AtomicI64 = AtomicI64::new(0);
    let now = now_ms();
    let last = LAST.load(Ordering::Relaxed);
    if last != 0 && now.saturating_sub(last) < 600_000 {
        return;
    }
    LAST.store(now, Ordering::Relaxed);
    crate::debug_log::qs_log(&format!(
        "index: subtree too large to patch, left stale: {path}"
    ));
}

/// Directories that already blew the walk budget, with when they did.
///
/// Checking the budget costs the full budget: `scan_subtree` walks up to
/// `SUBTREE_BUDGET` entries before it returns `None`. A build tree fires a
/// directory event roughly once a second while it is written, so without this
/// memory every one of those events paid seconds of disk work to reach the same
/// verdict. Thirty minutes is long enough to cover a build, short enough that a
/// directory that shrank comes back without a restart.
static TOO_LARGE: Mutex<Vec<(String, i64)>> = Mutex::new(Vec::new());
const TOO_LARGE_TTL_MS: i64 = 30 * 60 * 1000;

/// Work done by the applier since the last log line.
static APPLIED_PATHS: AtomicI64 = AtomicI64::new(0);
static WALKED_DIRS: AtomicI64 = AtomicI64::new(0);
static WALKED_ENTRIES: AtomicI64 = AtomicI64::new(0);
static APPLY_MS: AtomicI64 = AtomicI64::new(0);
static SKIPPED_WALKS: AtomicI64 = AtomicI64::new(0);

/// Take and clear the applier counters.
fn take_apply_stats() -> (i64, i64, i64, i64, i64) {
    (
        APPLIED_PATHS.swap(0, Ordering::Relaxed),
        WALKED_DIRS.swap(0, Ordering::Relaxed),
        WALKED_ENTRIES.swap(0, Ordering::Relaxed),
        APPLY_MS.swap(0, Ordering::Relaxed),
        SKIPPED_WALKS.swap(0, Ordering::Relaxed),
    )
}

/// At or above this many entries a subtree counts as heavy, and repeated walks
/// of it are debounced for longer. Below it, a re-walk is cheap but still not
/// free, so it is debounced briefly too.
const HEAVY_SUBTREE: usize = 2_000;
const HEAVY_WALK_DEBOUNCE_MS: i64 = 120_000;

/// Minimum interval between two walks of the same ordinary directory.
///
/// A directory's mtime changes on every child create/delete, so a build tree or
/// a browser profile re-triggers a walk on every batch; 400 ms later it returns
/// the same tree. A file dropped into Downloads still shows up on the next
/// event, at most this many seconds later.
const WALK_DEBOUNCE_MS: i64 = 15_000;

/// Ceiling on subtree-walk time per minute.
///
/// One pathological folder (a VM image directory, a sync client rewriting its
/// state) must not be able to spend the whole day re-walking itself. Past this
/// budget a directory event still updates the entry it names, but trees wait for
/// the next minute — the daily walk is the backstop.
const WALK_BUDGET_MS: i64 = 2_000;

struct WalkRecord {
    path: String,
    at: i64,
    heavy: bool,
}

/// Subtrees walked recently, and whether they were heavy.
static WALKS: Mutex<Vec<WalkRecord>> = Mutex::new(Vec::new());

static WALK_BUDGET_START: AtomicI64 = AtomicI64::new(0);
static WALK_BUDGET_SPENT: AtomicI64 = AtomicI64::new(0);

fn walk_blocked(path: &str) -> bool {
    let now = now_ms();
    let mut list = WALKS.lock();
    list.retain(|r| {
        now.saturating_sub(r.at)
            < if r.heavy {
                HEAVY_WALK_DEBOUNCE_MS
            } else {
                WALK_DEBOUNCE_MS
            }
    });
    list.iter().any(|r| r.path == path)
}

fn walk_done(path: &str, entries: usize) {
    let now = now_ms();
    let heavy = entries >= HEAVY_SUBTREE;
    let mut list = WALKS.lock();
    if let Some(slot) = list.iter_mut().find(|r| r.path == path) {
        slot.at = now;
        slot.heavy = heavy;
    } else {
        list.push(WalkRecord {
            path: path.to_string(),
            at: now,
            heavy,
        });
    }
}

/// Roll the one-minute window and report whether a walk still fits in it.
fn walk_budget_ok() -> bool {
    let now = now_ms();
    let start = WALK_BUDGET_START.load(Ordering::Relaxed);
    if now.saturating_sub(start) >= 60_000
        && WALK_BUDGET_START
            .compare_exchange(start, now, Ordering::Relaxed, Ordering::Relaxed)
            .is_ok()
    {
        WALK_BUDGET_SPENT.store(0, Ordering::Relaxed);
    }
    WALK_BUDGET_SPENT.load(Ordering::Relaxed) < WALK_BUDGET_MS
}

fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn too_large_known(path: &str) -> bool {
    let now = now_ms();
    let mut list = TOO_LARGE.lock();
    list.retain(|(_, t)| now.saturating_sub(*t) < TOO_LARGE_TTL_MS);
    list.iter().any(|(p, _)| p == path)
}

fn too_large_remember(path: &str) {
    let now = now_ms();
    let mut list = TOO_LARGE.lock();
    list.retain(|(p, t)| p != path && now.saturating_sub(*t) < TOO_LARGE_TTL_MS);
    list.push((path.to_string(), now));
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;
    use crate::index::Index;

    #[test]
    fn the_watcher_ignores_its_own_snapshot() {
        assert!(is_own_index_path(
            "c:\\users\\someone\\appdata\\local\\kestrel\\index.bin",
            "c:\\users\\someone\\appdata\\local\\kestrel\\index.bin",
            "c:\\users\\someone\\appdata\\local\\kestrel\\index.tmp"
        ));
        assert!(is_own_index_path(
            "c:\\users\\someone\\appdata\\local\\kestrel\\index.tmp",
            "c:\\users\\someone\\appdata\\local\\kestrel\\index.bin",
            "c:\\users\\someone\\appdata\\local\\kestrel\\index.tmp"
        ));
        assert!(!is_own_index_path(
            "c:\\users\\someone\\documents\\index.bin",
            "c:\\users\\someone\\appdata\\local\\kestrel\\index.bin",
            "c:\\users\\someone\\appdata\\local\\kestrel\\index.tmp"
        ));
    }

    /// The other half of the same story: the directory was indexed, got
    /// deleted, then came back with different contents. The removal wipes the
    /// subtree, so only the recreation's walk can bring the new contents in.
    #[test]
    fn a_directory_that_is_deleted_and_recreated_is_fully_indexed_again() {
        let base = TempDir::new("kestrel-watch-del");
        let _ = std::fs::remove_dir_all(&base);
        let dir = base.join("config_files");
        std::fs::create_dir_all(dir.join("old-child")).expect("tree");
        std::fs::write(dir.join("old-child").join("old.yaml"), b"x").expect("file");

        let index = Index::new();
        let handle = start(
            index.clone(),
            vec![base.to_string_lossy().to_string()],
            Vec::new(),
            false,
            base.join("index.bin"),
            || {},
        )
        .expect("watcher");

        let wait = |wanted: String, present: bool| {
            let deadline = std::time::Instant::now() + Duration::from_secs(6);
            loop {
                let found = index.store.read().iter().any(|e| e.path() == wanted);
                if found == present || std::time::Instant::now() > deadline {
                    return found;
                }
                std::thread::sleep(Duration::from_millis(120));
            }
        };

        // Come back with a different child, so nothing can pass by luck.
        let new_child = dir.join("triune-panel").join("app.yaml");
        std::fs::remove_dir_all(&dir).expect("delete");
        let _ = wait(
            dir.join("old-child")
                .join("old.yaml")
                .to_string_lossy()
                .to_string(),
            false,
        );
        std::fs::create_dir_all(dir.join("triune-panel")).expect("recreate");
        std::fs::write(&new_child, b"x").expect("file");

        let found = wait(new_child.to_string_lossy().to_string(), true);

        drop(handle);
        let _ = std::fs::remove_dir_all(&base);
        assert!(
            found,
            "recreated directory's children were never re-indexed"
        );
    }

    /// End to end through the real notification source: a directory that
    /// arrives with a tree inside it has to end up fully indexed, without a
    /// rebuild. This is the path that was missing when a folder could not be
    /// found while its parent could.
    #[test]
    fn a_tree_moved_in_becomes_searchable() {
        let base = TempDir::new("kestrel-watch-live");
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).expect("dir");

        let index = Index::new();
        let file = base.join("index.bin");
        let handle = start(
            index.clone(),
            vec![base.to_string_lossy().to_string()],
            Vec::new(),
            false,
            file,
            || {},
        )
        .expect("watcher");

        // Build the tree somewhere else first, then move it in: that is one
        // notification for the folder itself, with no per-child events.
        let staged = TempDir::new("kestrel-stage");
        let _ = std::fs::remove_dir_all(&staged);
        std::fs::create_dir_all(staged.join("triune-panel").join("deeper")).expect("tree");
        std::fs::write(
            staged.join("triune-panel").join("deeper").join("app.yaml"),
            b"x",
        )
        .expect("file");
        std::fs::rename(&staged, base.join("config_files")).expect("move in");

        let wanted = base
            .join("config_files")
            .join("triune-panel")
            .join("deeper")
            .join("app.yaml")
            .to_string_lossy()
            .to_string();
        let deadline = std::time::Instant::now() + Duration::from_secs(6);
        let found = loop {
            let hit = index.store.read().iter().any(|e| e.path() == wanted);
            if hit || std::time::Instant::now() > deadline {
                break hit;
            }
            std::thread::sleep(Duration::from_millis(120));
        };

        drop(handle);
        let _ = std::fs::remove_dir_all(&base);
        let _ = std::fs::remove_dir_all(&staged);
        assert!(
            found,
            "a folder moved in whole left its children out of the index"
        );
    }

    /// The reported shape: a folder that is deleted and recreated in one go.
    /// The watcher only hears about the folder itself, so the subtree has to
    /// be walked or its children stay invisible until the next full rebuild.
    #[test]
    fn a_recreated_directory_brings_its_children_back() {
        let base = TempDir::new("kestrel-watch");
        let _ = std::fs::remove_dir_all(&base);
        let root = base.join("config_files");
        std::fs::create_dir_all(root.join("triune-panel").join("deeper")).expect("tree");
        std::fs::write(
            root.join("triune-panel").join("deeper").join("app.yaml"),
            b"x",
        )
        .expect("file");
        std::fs::write(root.join("settings.conf"), b"x").expect("file");

        let entries = scan::scan_subtree(&root.to_string_lossy(), &[], false, 1000).expect("walk");
        let names: Vec<&str> = entries.iter().map(|e| e.name()).collect();

        let _ = std::fs::remove_dir_all(&base);
        assert!(names.contains(&"triune-panel"), "missing dir: {names:?}");
        assert!(names.contains(&"deeper"), "missing nested dir: {names:?}");
        assert!(
            names.contains(&"app.yaml"),
            "missing nested file: {names:?}"
        );
    }

    /// Exclusions and the hidden-file setting must behave exactly like the
    /// full scan; a watcher-driven walk that ignored them would quietly
    /// re-add everything the user asked to keep out.
    #[test]
    fn the_subtree_walk_honours_excludes() {
        let base = TempDir::new("kestrel-watch-ex");
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(base.join("keep")).expect("dir");
        std::fs::create_dir_all(base.join("node_modules").join("pkg")).expect("dir");
        std::fs::write(base.join("keep").join("a.txt"), b"x").expect("file");
        std::fs::write(base.join("node_modules").join("pkg").join("b.js"), b"x").expect("file");

        let excludes = vec!["node_modules".to_string()];
        let entries =
            scan::scan_subtree(&base.to_string_lossy(), &excludes, false, 1000).expect("walk");
        let paths: Vec<String> = entries.iter().map(|e| e.path()).collect();

        let _ = std::fs::remove_dir_all(&base);
        assert!(paths.iter().any(|p| p.ends_with("a.txt")), "{paths:?}");
        assert!(
            !paths.iter().any(|p| p.contains("node_modules")),
            "excluded dir leaked into the watcher walk: {paths:?}"
        );
    }

    /// A budget the walk cannot meet has to be reported, never silently
    /// truncated — a half-indexed tree is exactly the bug being fixed.
    #[test]
    fn an_oversized_subtree_asks_for_a_rebuild() {
        let base = TempDir::new("kestrel-watch-big");
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).expect("dir");
        for i in 0..8 {
            std::fs::write(base.join(format!("f{i}.txt")), b"x").expect("file");
        }
        let got = scan::scan_subtree(&base.to_string_lossy(), &[], false, 3);
        let _ = std::fs::remove_dir_all(&base);
        assert!(
            got.is_none(),
            "an 8-entry tree under a budget of 3 must ask for a rebuild"
        );
    }

    /// The persisted file is the only thing that survives a restart, so the
    /// dirty flag has to travel with the handle and actually write.
    #[test]
    fn flushing_a_dirty_watcher_writes_the_index() {
        let base = TempDir::new("kestrel-watch-flush");
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).expect("dir");
        let file = base.join("index.bin");
        let index = Index::new();
        let dir = crate::index::make_entry(&base).expect("entry");
        index.upsert(dir);

        // No event source: build the handle by hand, which is what the flush
        // path does on exit.
        let dirty = Arc::new(AtomicBool::new(true));
        let dirty_out = dirty.clone();
        let handle = WatcherHandle {
            watcher: Mutex::new(notify::recommended_watcher(|_| {}).expect("watcher")),
            paused: Arc::new(AtomicBool::new(false)),
            dirty: dirty_out,
        };
        handle.flush(&index, &file);

        let ok = file.exists();
        let count = {
            let probe = Index::new();
            crate::index::load(&probe, &file);
            probe.count()
        };
        let _ = std::fs::remove_dir_all(&base);
        assert!(ok, "flush did not write the index file");
        assert_eq!(count, 1, "flush wrote {count} entries");
    }
}
