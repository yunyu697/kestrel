//! Incremental reconcile: bring a loaded index back in line with the disk by
//! re-reading only the directories that actually changed.
//!
//! The alternative — walking every indexed drive — costs minutes on a machine
//! with a million entries, so it was only ever run on startup when the cache
//! was a day old or after the watcher overflowed. Both are "catch up with what
//! happened while the index was not watching", and both can be answered far
//! more cheaply: on NTFS a directory's own mtime moves whenever an entry is
//! created, deleted or renamed inside it. So:
//!
//! * directory unchanged on disk  -> nothing under it was added or removed;
//! * directory gone               -> its whole subtree goes;
//! * directory's mtime differs    -> re-read *that* directory's entries only.
//!
//! Descendants are covered by the same rule one level down, because every
//! directory is indexed with its own mtime. A change deep in a tree therefore
//! costs one `read_dir` per changed directory on the path, not a walk.
//!
//! What this cannot see: writes *inside* a file (no entry changes, and the file
//! row keeps its old size until something re-reads it), and changes hidden by
//! an excluded directory — the same blind spots the full walk has, minus the
//! file-size refresh. A file's size/mtime is refreshed whenever its directory
//! is re-read, which is exactly when a file is created or renamed.
//!
//! The USN journal would be the authoritative source for this, but reading it
//! needs a handle on the raw volume, which Windows only grants to an elevated
//! process. Kestrel starts as the user; a mechanism that silently does nothing
//! unless the app was launched as administrator is worse than none.

use super::scan::Excludes;
use super::{make_entry_with, Index};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::atomic::Ordering;

/// Totals of one reconcile pass, for the log and the status page.
#[derive(Debug, Default, Clone)]
pub struct Stats {
    /// Directories compared against the disk.
    pub checked: usize,
    /// Directories whose entries were actually re-read.
    pub reread: usize,
    /// Entries that appeared on disk and were not indexed.
    pub added: usize,
    /// Indexed entries whose directory no longer listed them.
    pub removed: usize,
    /// Whole subtrees dropped because the directory itself is gone.
    pub gone: usize,
    /// Entries dropped because an exclusion now covers them.
    pub pruned: usize,
    /// Directories on a volume that is not currently mounted, left alone.
    pub offline: usize,
    pub ms: u128,
}

impl Stats {
    /// Nothing to report: the index already matched the disk.
    pub fn quiet(&self) -> bool {
        self.added == 0 && self.removed == 0 && self.gone == 0 && self.pruned == 0
    }
}

/// One entry as the index currently holds it, without cloning the row.
struct Known {
    path: String,
    size: u64,
    mtime: i64,
    is_dir: bool,
}

/// Reconcile the index with the disks.
///
/// `roots` is the configured drive list: a root that cannot be stat'ed at all
/// (unplugged drive, disconnected network share) has its entries left alone —
/// dropping them would empty the index for a drive that is merely offline and
/// the next save would make that permanent.
///
/// `prune` asks for the exclusion sweep as well; it walks every entry once and
/// is only worth paying when the exclusion list grew between versions.
pub fn reconcile(
    index: &Index,
    roots: &[String],
    excludes: &[String],
    include_hidden: bool,
    prune: bool,
) -> Stats {
    let started = std::time::Instant::now();
    let ex = Excludes::new(excludes);
    let mut stats = Stats::default();

    // Lowercased roots, for the "is this directory on an offline volume" test.
    let root_keys: Vec<String> = roots.iter().map(|r| r.to_lowercase()).collect();
    let mut offline: HashMap<String, bool> = HashMap::new();

    // The directories to check, each with its indexed mtime.
    let mut dirs = snapshot(index);
    if prune {
        stats.pruned += prune_excluded(index, &ex);
    }

    // Parents before children: a path is always longer than its parent's, so
    // sorting by length is enough and needs no per-comparison path logic.
    dirs.sort_by_key(|(path, _, _)| path.len());

    // Newly seen directories have no indexed mtime yet; they are re-read next
    // round so their own children get indexed too. Bounded because each round
    // strictly descends one level.
    for _round in 0..8 {
        let mut discovered: Vec<(String, i64)> = Vec::new();

        // In-memory filtering first: a directory that already left the index,
        // or sits on a volume that is not mounted, should not cost a disk seek.
        let mut pending: Vec<(String, String, i64)> = Vec::with_capacity(dirs.len());
        for (dir, lower, mtime) in dirs.drain(..) {
            if index.cancel.load(Ordering::Relaxed) {
                stats.ms = started.elapsed().as_millis();
                return stats;
            }
            if !index.knows(&dir) || lower.is_empty() {
                // Dropped earlier in this pass (a parent's re-read removed it).
                continue;
            }
            if offline_of(&lower, &root_keys, &mut offline) {
                stats.offline += 1;
                continue;
            }
            pending.push((dir, lower, mtime));
        }

        // The probes are the whole cost of a pass: one metadata call per
        // directory, spread over a few threads so a large tree on a spinning
        // disk does not spend minutes queueing seeks one at a time.
        let probes = probe_mtimes(&pending);
        stats.checked += pending.len();

        let mut changed: Vec<String> = Vec::new();
        for ((dir, _, mtime), probe) in pending.into_iter().zip(probes) {
            match probe {
                // Locked or denied: leave what the index has. The next pass can
                // still fix it; guessing here would drop a readable subtree.
                Probe::Skip => {}
                Probe::Gone => {
                    // The directory itself is gone: so is everything under it.
                    index.remove_path(&dir);
                    stats.gone += 1;
                }
                Probe::At(disk_mtime) => {
                    // `i64::MIN` marks a directory this pass discovered: it was
                    // just created, so it has to be read even though the row it
                    // produced already carries the disk's current mtime.
                    if mtime != i64::MIN && disk_mtime == mtime {
                        continue;
                    }
                    changed.push(dir);
                }
            }
        }

        if !changed.is_empty() {
            // Children are gathered in one sweep rather than up front: a pass
            // usually re-reads a few thousand directories, and collecting the
            // children of all sixty thousand costs more than the re-reads.
            let wanted: HashSet<&str> = changed.iter().map(|d| d.as_str()).collect();
            let mut children = children_of(index, &wanted);
            for dir in changed {
                if index.cancel.load(Ordering::Relaxed) {
                    stats.ms = started.elapsed().as_millis();
                    return stats;
                }
                stats.reread += 1;
                let known = children.remove(&dir).unwrap_or_default();
                reread_dir(
                    index,
                    &dir,
                    &ex,
                    include_hidden,
                    known,
                    &mut stats,
                    &mut discovered,
                );
            }
        }

        if discovered.is_empty() {
            break;
        }
        dirs = discovered
            .into_iter()
            .map(|(path, mtime)| {
                let lower = path.to_lowercase();
                (path, lower, mtime)
            })
            .collect();
    }

    stats.ms = started.elapsed().as_millis();
    stats
}

/// How long one launch may spend asking "is this still there".
///
/// Asking about every indexed directory in one go was 14,968 ms here on 69,110
/// directories; the same pass on a spinning disk or a network volume is minutes
/// of I/O per start. Nothing at launch needs the answer that badly, so a launch
/// buys one slice of the cycle and stores where it got to.
pub const SWEEP_BUDGET_MS: u128 = 1500;

/// Directories probed between two looks at the clock. Small enough that a slice
/// cannot overrun its budget by much, large enough to keep the probe threads fed.
const SWEEP_CHUNK: usize = 32;

/// A slice always moves at least one chunk, however slow the disk is: a budget
/// that probes nothing would never finish a cycle. It used to be 2,048, which
/// read fine on paper and cost 8–21 s per slice on this machine's cloud
/// placeholders — a floor high enough to overrule the budget is not a floor.
pub const SWEEP_MIN_PROGRESS: usize = SWEEP_CHUNK;

/// Drop what is gone, and nothing else, continuing after `after`.
///
/// The pass above also re-reads every directory whose mtime moved — on this
/// machine that is ~3,400 `read_dir` calls on top of 58,000 probes and takes 96
/// to 254 seconds, which is a fine price once a day and not a fine price on
/// every start. This is the half of it that answers "the index still lists paths
/// that no longer exist": one metadata call per indexed directory, no `read_dir`
/// at all.
///
/// It runs in slices because the per-start price is what has to be bounded, not
/// the per-cycle one. Each slice walks on from `after` in path order (parents
/// sort before their children, so a deleted parent still takes its subtree with
/// it), stops once `budget_ms` has passed and `min_progress` directories are
/// done, and reports where to continue. `None` means the cycle is complete and
/// the next launch starts from the beginning.
///
/// The trade this makes is stated plainly: a directory deleted while the app was
/// closed is dropped when the cycle reaches it, which on this machine is about
/// ten launches rather than every launch. Freshness keeps its own 24-hour pass,
/// which verifies every directory again and resets the cycle.
#[cfg(test)]
pub fn sweep_gone_from(
    index: &Index,
    roots: &[String],
    after: Option<&str>,
    budget_ms: u128,
    min_progress: usize,
) -> (Stats, Option<String>) {
    let dirs = prepare(index);
    sweep_dirs(index, &dirs, roots, after, budget_ms, min_progress)
}

/// The list one cycle walks: every indexed directory, in path order.
///
/// Path order, not tree order: the cursor is a path, and any parent still sorts
/// before its own children, so a deleted parent is always reached before the
/// entries under it. Preparing it once per cycle is what lets a slice be cheap.
///
/// Packed, because a *cycle* is what holds it: the first version kept a
/// `(String, String, i64)` per directory — the exact path, a lowercased copy of
/// it, and the mtime — and that was 24–27 MB resident on 46,700 directories for
/// as long as the cycle lasted (ten launches on this machine). It read as a
/// 33 MB step in the process's private bytes that appeared and vanished with the
/// sweep's phase, which is exactly what made it hard to attribute. One arena of
/// exact paths plus a 16-byte row each is ~4 MB for the same information; the
/// lowercased copy is made per 32-directory chunk instead of up front.
#[derive(Default)]
pub struct DirList {
    /// Every directory's exact path, back to back.
    paths: String,
    /// `(offset into paths, length, mtime)`, in path order.
    rows: Vec<(u32, u32, i64)>,
}

impl DirList {
    pub fn len(&self) -> usize {
        self.rows.len()
    }

    /// The exact path of row `i`.
    pub fn path(&self, i: usize) -> &str {
        let (off, len, _) = self.rows[i];
        &self.paths[off as usize..(off + len) as usize]
    }

    /// What the index remembered about row `i`'s mtime when the list was built.
    pub fn mtime(&self, i: usize) -> i64 {
        self.rows[i].2
    }

    /// First row whose path sorts after `after` — the cursor's resume point.
    fn partition_point(&self, after: &str) -> usize {
        self.rows
            .partition_point(|&(off, len, _)| &self.paths[off as usize..(off + len) as usize] <= after)
    }
}

pub fn prepare(index: &Index) -> DirList {
    // The sort needs owned paths, so this staging vec exists for a moment and is
    // then packed: what stays resident for the cycle is `DirList`, not this.
    let mut staging: Vec<(String, i64)> = {
        let store = index.store.read();
        let mut v = Vec::with_capacity(store.len() / 10);
        for e in store.iter() {
            if e.is_dir() {
                v.push((e.path(), e.entry().mtime));
            }
        }
        v
    };
    staging.sort_by(|a, b| a.0.cmp(&b.0));
    let bytes: usize = staging.iter().map(|(p, _)| p.len()).sum();
    let mut paths = String::with_capacity(bytes);
    let mut rows = Vec::with_capacity(staging.len());
    for (path, mtime) in staging {
        let off = paths.len() as u32;
        let len = path.len() as u32;
        paths.push_str(&path);
        rows.push((off, len, mtime));
    }
    DirList { paths, rows }
}

/// One slice of the walk over a list prepared by [`prepare`].
pub fn sweep_dirs(
    index: &Index,
    dirs: &DirList,
    roots: &[String],
    after: Option<&str>,
    budget_ms: u128,
    min_progress: usize,
) -> (Stats, Option<String>) {
    let started = std::time::Instant::now();
    let mut stats = Stats::default();
    let root_keys: Vec<String> = roots.iter().map(|r| r.to_lowercase()).collect();
    let mut offline: HashMap<String, bool> = HashMap::new();

    let mut i = match after {
        Some(a) => dirs.partition_point(a),
        None => 0,
    };

    let mut last: Option<String> = None;
    // Reused across slices: the buffer keeps its capacity, so a slice allocates
    // only the lowercase copies it actually probes and then hands them back.
    let mut pending: Vec<(String, String, i64)> = Vec::with_capacity(SWEEP_CHUNK);
    while i < dirs.len() {
        if index.cancel.load(Ordering::Relaxed) {
            stats.ms = started.elapsed().as_millis();
            return (stats, last.or_else(|| Some(dirs.path(i).to_string())));
        }
        let end = (i + SWEEP_CHUNK).min(dirs.len());
        pending.clear();
        for k in i..end {
            let dir = dirs.path(k);
            let lower = dir.to_lowercase();
            if !index.knows(dir) || lower.is_empty() {
                continue;
            }
            if offline_of(&lower, &root_keys, &mut offline) {
                stats.offline += 1;
                continue;
            }
            pending.push((dir.to_string(), lower, dirs.mtime(k)));
        }
        stats.checked += pending.len();
        if !pending.is_empty() {
            let probes = probe_mtimes(&pending);
            for ((dir, _, _), probe) in pending.iter().zip(probes) {
                if let Probe::Gone = probe {
                    index.remove_path(dir);
                    stats.gone += 1;
                }
            }
        }
        last = Some(dirs.path(end - 1).to_string());
        i = end;
        if i < dirs.len() && stats.checked >= min_progress && started.elapsed().as_millis() >= budget_ms
        {
            break;
        }
    }

    stats.ms = started.elapsed().as_millis();
    let cursor = if i < dirs.len() { last } else { None };
    (stats, cursor)
}


/// The whole sweep in one call: what the measuring test asks for.
#[cfg(test)]
pub fn sweep_gone(index: &Index, roots: &[String]) -> Stats {
    sweep_gone_from(index, roots, None, u128::MAX, 0).0
}

/// Metadata probes in flight at once. Each one is a seek on a spinning disk;
/// a few is enough to keep the queue busy without turning a background pass
/// into a storm of its own.
const PROBE_THREADS: usize = 6;

/// What one directory's own metadata said.
enum Probe {
    /// The directory's current mtime.
    At(i64),
    /// The directory no longer exists.
    Gone,
    /// Could not be read; the index keeps what it has.
    Skip,
}

/// Probe every pending directory's mtime, in parallel, in the given order.
fn probe_mtimes(pending: &[(String, String, i64)]) -> Vec<Probe> {
    let mut out: Vec<Probe> = Vec::with_capacity(pending.len());
    out.resize_with(pending.len(), || Probe::Skip);
    if pending.is_empty() {
        return out;
    }
    // Probed in path order rather than check order: the check order follows the
    // tree, which scatters seeks across the whole platter, and on a spinning
    // disk that is the entire cost of the pass. `out` stays aligned with
    // `pending` because the chunks are written back in place.
    let mut order: Vec<u32> = (0..pending.len() as u32).collect();
    order.sort_by(|a, b| pending[*a as usize].0.cmp(&pending[*b as usize].0));
    let threads = PROBE_THREADS.min(pending.len()).max(1);
    let chunk = order.len().div_ceil(threads);
    let batches: Vec<Vec<(u32, Probe)>> = std::thread::scope(|scope| {
        let mut handles = Vec::with_capacity(threads);
        for i in 0..threads {
            // `i * chunk..` would hand every thread the whole tail: thread 0
            // probes everything, thread 1 everything but the first chunk, and a
            // start past the end panics on short lists. Each thread gets one
            // window.
            let from = (i * chunk).min(order.len());
            let to = ((i + 1) * chunk).min(order.len());
            let slice = &order[from..to];
            if slice.is_empty() {
                break;
            }
            handles.push(scope.spawn(move || {
                slice
                    .iter()
                    .map(|&idx| {
                        let probe =
                            match std::fs::symlink_metadata(Path::new(&pending[idx as usize].0)) {
                                Ok(m) => Probe::At(mtime_of(&m)),
                                Err(e) if e.kind() == std::io::ErrorKind::NotFound => Probe::Gone,
                                Err(_) => Probe::Skip,
                            };
                        (idx, probe)
                    })
                    .collect::<Vec<_>>()
            }));
        }
        handles
            .into_iter()
            .map(|h| h.join().unwrap_or_default())
            .collect()
    });
    for batch in batches {
        for (idx, probe) in batch {
            out[idx as usize] = probe;
        }
    }
    out
}

/// Index snapshot: every indexed directory with its path, lowercase key and mtime.
fn snapshot(index: &Index) -> Vec<(String, String, i64)> {
    let store = index.store.read();
    let mut dirs = Vec::with_capacity(store.len() / 10);
    for e in store.iter() {
        if e.is_dir() {
            let path = e.path();
            let lower = path.to_lowercase();
            dirs.push((path, lower, e.entry().mtime));
        }
    }
    dirs
}

/// Rows of the directories about to be re-read, keyed by their exact path.
///
/// Exact-case is sound here: both sides were produced by a walk of the same
/// volume, so a child's parent segment is character-for-character the string
/// that directory was indexed under.
fn children_of(index: &Index, wanted: &HashSet<&str>) -> HashMap<String, Vec<Known>> {
    let mut map: HashMap<String, Vec<Known>> = HashMap::with_capacity(wanted.len());
    if wanted.is_empty() {
        return map;
    }
    let store = index.store.read();
    for e in store.iter() {
        let parent = e.dir();
        if wanted.contains(parent) {
            map.entry(parent.to_string()).or_default().push(Known {
                path: e.path(),
                size: e.entry().size,
                mtime: e.entry().mtime,
                is_dir: e.is_dir(),
            });
        }
    }
    map
}

/// Drop entries an exclusion now covers.
///
/// The built-in exclusion list grows between versions (AppData, the temp
/// folder, AI session directories), and an index written before that growth
/// still holds everything those entries cover. The watcher never sees those
/// paths again, so nothing else would ever ask for them to leave.
fn prune_excluded(index: &Index, ex: &Excludes) -> usize {
    let doomed: Vec<String> = {
        let store = index.store.read();
        store
            .iter()
            .filter(|e| ex.matches(&e.path()))
            .map(|e| e.path())
            .collect()
    };
    if doomed.is_empty() {
        return 0;
    }
    index.remove_paths(&doomed)
}

/// Whether `dir` sits on a root whose volume cannot be stat'ed.
fn offline_of(dir: &str, roots: &[String], cache: &mut HashMap<String, bool>) -> bool {
    let root = match roots.iter().find(|r| {
        let r = r.to_lowercase();
        let r = r.trim_end_matches('\\');
        dir == r || dir.starts_with(&format!("{r}\\"))
    }) {
        Some(r) => r.clone(),
        // Not under any configured root: it will be dropped when its parent is
        // re-read, so simply leave it for the caller to handle.
        None => return false,
    };
    if let Some(&off) = cache.get(&root) {
        return off;
    }
    let off = std::fs::metadata(Path::new(&root)).is_err();
    cache.insert(root, off);
    off
}

/// Re-read one directory's immediate entries.
fn reread_dir(
    index: &Index,
    dir: &str,
    ex: &Excludes,
    include_hidden: bool,
    known: Vec<Known>,
    stats: &mut Stats,
    discovered: &mut Vec<(String, i64)>,
) {
    let mut seen: HashMap<String, ()> = HashMap::with_capacity(known.len());
    let listed = match std::fs::read_dir(dir) {
        Ok(it) => it,
        Err(_) => return,
    };
    for item in listed.flatten() {
        let name = item.file_name();
        let name = name.to_string_lossy();
        if name.starts_with('.') {
            continue;
        }
        let path = item.path();
        let meta = match std::fs::symlink_metadata(&path) {
            Ok(m) => m,
            Err(_) => continue,
        };
        if meta.file_type().is_symlink() || is_reparse(&meta) {
            continue;
        }
        if !include_hidden && is_hidden(&meta) {
            continue;
        }
        let shown = path.to_string_lossy().to_string();
        if ex.matches(&shown) {
            continue;
        }
        let key = name.to_lowercase();
        seen.insert(key.clone(), ());
        if let Some(old) = known.iter().find(|k| {
            let leaf = k.path.rsplit('\\').next().unwrap_or("");
            leaf.to_lowercase() == key
        }) {
            // Unchanged rows are not rewritten: re-upsert rebuilds the pinyin
            // fields, and a re-read of a big folder would otherwise rebuild
            // thousands of rows that did not move.
            let same = old.size == meta.len()
                && old.mtime == mtime_of(&meta)
                && old.is_dir == meta.is_dir();
            if same {
                continue;
            }
        } else {
            stats.added += 1;
        }
        if let Some(e) = make_entry_with(&path, Some(meta.clone())) {
            if e.is_dir {
                discovered.push((e.path(), i64::MIN));
            }
            index.upsert(e);
        }
    }
    let stale: Vec<String> = known
        .iter()
        .filter(|k| {
            let leaf = k.path.rsplit('\\').next().unwrap_or("");
            !seen.contains_key(&leaf.to_lowercase())
        })
        .map(|k| k.path.to_string())
        .collect();
    if !stale.is_empty() {
        stats.removed += index.remove_paths(&stale);
    }
}

fn mtime_of(meta: &std::fs::Metadata) -> i64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[cfg(windows)]
fn is_reparse(meta: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    meta.file_attributes() & 0x400 != 0
}

#[cfg(not(windows))]
fn is_reparse(_meta: &std::fs::Metadata) -> bool {
    false
}

#[cfg(windows)]
fn is_hidden(meta: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    /// `FILE_ATTRIBUTE_HIDDEN` | `FILE_ATTRIBUTE_SYSTEM`
    const HIDDEN: u32 = 0x2;
    const SYSTEM: u32 = 0x4;
    meta.file_attributes() & (HIDDEN | SYSTEM) != 0
}

#[cfg(not(windows))]
fn is_hidden(_meta: &std::fs::Metadata) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::index::{make_entry, Index};
    use crate::test_support::TempDir;
    use std::fs;

    fn temp_root(tag: &str) -> TempDir {
        TempDir::at(std::env::temp_dir().join(format!(
            "kestrel-reconcile-{tag}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .subsec_nanos()
        )))
    }

    /// Index one directory and everything under it, the way the walker does.
    fn seed(index: &Index, root: &std::path::Path) {
        let mut stack = vec![root.to_path_buf()];
        while let Some(d) = stack.pop() {
            if let Some(e) = make_entry(&d) {
                index.upsert(e);
            }
            for item in fs::read_dir(&d).unwrap().flatten() {
                let p = item.path();
                if p.is_dir() {
                    stack.push(p);
                } else if let Some(e) = make_entry(&p) {
                    index.upsert(e);
                }
            }
        }
    }

    #[test]
    fn a_file_created_while_closed_shows_up() {
        let root = temp_root("new");
        fs::write(root.join("a.txt"), b"1").unwrap();
        let index = Index::new();
        seed(&index, &root);
        assert!(index.knows(&format!("{}\\a.txt", root.display())));

        // Give the directory a newer mtime than the one that was indexed.
        std::thread::sleep(std::time::Duration::from_millis(1100));
        fs::write(root.join("b.md"), b"2").unwrap();
        let roots = vec![format!("{}\\", root.display())];
        let stats = reconcile(&index, &roots, &[], false, false);
        assert_eq!(stats.added, 1, "{stats:?}");
        assert!(index.knows(&format!("{}\\b.md", root.display())));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_file_deleted_while_closed_disappears() {
        let root = temp_root("gone");
        fs::write(root.join("a.txt"), b"1").unwrap();
        fs::write(root.join("b.txt"), b"2").unwrap();
        let index = Index::new();
        seed(&index, &root);

        std::thread::sleep(std::time::Duration::from_millis(1100));
        fs::remove_file(root.join("b.txt")).unwrap();
        let roots = vec![format!("{}\\", root.display())];
        let stats = reconcile(&index, &roots, &[], false, false);
        assert!(stats.removed >= 1, "{stats:?}");
        assert!(!index.knows(&format!("{}\\b.txt", root.display())));
        assert!(index.knows(&format!("{}\\a.txt", root.display())));
        let _ = fs::remove_dir_all(&root);
    }

    /// A whole subtree that went away while the app was not watching.
    ///
    /// This is the shape that produced the ghost rows found on the real
    /// machine: directories deleted in an earlier session stayed in the index
    /// because the pass only ran when the snapshot was a day old. Whatever the
    /// pass leaves behind here becomes a search row pointing at nothing.
    #[test]
    fn a_subtree_deleted_while_closed_leaves_no_ghosts() {
        let root = temp_root("gone-tree");
        let sub = root.join("sub");
        fs::create_dir_all(sub.join("deeper")).unwrap();
        fs::write(sub.join("deeper").join("deep.txt"), b"x").unwrap();
        fs::write(sub.join("x.txt"), b"x").unwrap();
        fs::write(root.join("keep.txt"), b"k").unwrap();
        let index = Index::new();
        seed(&index, &root);

        std::thread::sleep(std::time::Duration::from_millis(1100));
        fs::remove_dir_all(&sub).unwrap();
        let roots = vec![format!("{}\\", root.display())];
        let stats = reconcile(&index, &roots, &[], false, false);
        for gone in ["sub", "sub\\deeper", "sub\\deeper\\deep.txt", "sub\\x.txt"] {
            assert!(
                !index.knows(&format!("{}\\{gone}", root.display())),
                "a deleted subtree left {gone} behind: {stats:?}"
            );
        }
        assert!(index.knows(&format!("{}\\keep.txt", root.display())));
        let _ = fs::remove_dir_all(&root);
    }

    /// The sweep answers only "is this still there".
    ///
    /// A deletion has to go, a new file must not be picked up (freshness has
    /// its own trigger, and doing it here is what made a full pass cost
    /// minutes), and an untouched tree must not be re-read.
    #[test]
    fn the_sweep_drops_ghosts_and_changes_nothing_else() {
        let root = temp_root("sweep");
        let sub = root.join("gone");
        fs::create_dir_all(&sub).unwrap();
        fs::write(sub.join("deep.txt"), b"x").unwrap();
        let index = Index::new();
        seed(&index, &root);

        std::thread::sleep(std::time::Duration::from_millis(1100));
        fs::remove_dir_all(&sub).unwrap();
        fs::write(root.join("new.txt"), b"n").unwrap();
        let roots = vec![format!("{}\\", root.display())];
        let stats = sweep_gone(&index, &roots);

        assert!(stats.gone >= 1, "{stats:?}");
        assert!(!index.knows(&format!("{}\\gone", root.display())), "{stats:?}");
        assert!(
            !index.knows(&format!("{}\\gone\\deep.txt", root.display())),
            "the sweep left a ghost: {stats:?}"
        );
        assert_eq!(stats.added, 0, "the sweep must not add: {stats:?}");
        assert!(
            !index.knows(&format!("{}\\new.txt", root.display())),
            "freshness belongs to the full pass, not the sweep"
        );
        let _ = fs::remove_dir_all(&root);
    }

    /// A slice stops inside its budget and hands back where it stopped.
    ///
    /// The budget is what a launch pays, so the interesting numbers are "how
    /// much did this start look at" and "did it say where to continue". The stop
    /// is checked between chunks of 64, so with `min_progress` at two chunks the
    /// first slice has to cover exactly 128 of the 201 directories.
    #[test]
    fn a_sweep_slice_stops_at_its_budget_and_says_where() {
        let root = temp_root("slice");
        for i in 0..200 {
            fs::create_dir_all(root.join(format!("d{i:03}"))).unwrap();
        }
        let index = Index::new();
        seed(&index, &root);
        let roots = vec![format!("{}\\", root.display())];

        let (first, cursor) = sweep_gone_from(&index, &roots, None, 0, 128);
        assert_eq!(first.checked, 128, "{}", first.checked);
        let cursor = cursor.expect("a partial slice has to say where it stopped");

        let (rest, finished) = sweep_gone_from(&index, &roots, Some(&cursor), 0, 128);
        assert_eq!(rest.checked, 73, "{}", rest.checked);
        assert!(finished.is_none(), "the cycle should be complete: {finished:?}");
        // Root plus the 200 directories: two slices add up to the whole list.
        assert_eq!(first.checked + rest.checked, 201);
        let _ = fs::remove_dir_all(&root);
    }

    /// `None` means "the cycle is done", not "start after nothing forever".
    #[test]
    fn a_finished_cycle_starts_over() {
        let root = temp_root("cycle");
        fs::create_dir_all(root.join("a")).unwrap();
        fs::create_dir_all(root.join("b")).unwrap();
        let index = Index::new();
        seed(&index, &root);
        let roots = vec![format!("{}\\", root.display())];
        // Root, `a`, `b` — no files, so every entry is a directory to probe.
        let total = 3;
        assert_eq!(index.count(), total);

        let (first, cursor) = sweep_gone_from(&index, &roots, None, 0, 1);
        assert_eq!(first.checked, total);
        assert!(cursor.is_none(), "{cursor:?}");
        let (second, cursor) = sweep_gone_from(&index, &roots, None, 0, 1);
        assert_eq!(second.checked, total, "a finished cycle must start over");
        assert!(cursor.is_none(), "{cursor:?}");
        let _ = fs::remove_dir_all(&root);
    }

    /// The slice that reaches a deleted subtree still takes all of it.
    ///
    /// Resuming is only safe because a parent sorts ahead of its own children:
    /// the directory that reports `Gone` arrives before the entries under it, so
    /// the subtree never gets skipped by a cursor that landed past the parent.
    #[test]
    fn a_deleted_tree_is_dropped_by_the_slice_that_reaches_it() {
        let root = temp_root("slice-gone");
        let sub = root.join("sub");
        fs::create_dir_all(sub.join("deeper")).unwrap();
        fs::write(sub.join("deeper").join("deep.txt"), b"x").unwrap();
        fs::write(root.join("keep.txt"), b"k").unwrap();
        let index = Index::new();
        seed(&index, &root);

        std::thread::sleep(std::time::Duration::from_millis(1100));
        fs::remove_dir_all(&sub).unwrap();
        let roots = vec![format!("{}\\", root.display())];
        let after = root.display().to_string();
        let (stats, _) = sweep_gone_from(&index, &roots, Some(&after), u128::MAX, 0);

        assert!(stats.gone >= 1, "{stats:?}");
        assert!(!index.knows(&format!("{}\\sub", root.display())), "{stats:?}");
        assert!(
            !index.knows(&format!("{}\\sub\\deeper\\deep.txt", root.display())),
            "the slice left a ghost: {stats:?}"
        );
        assert!(index.knows(&format!("{}\\keep.txt", root.display())));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_subdirectory_created_with_files_is_indexed_one_level_down() {
        let root = temp_root("deep");
        let index = Index::new();
        seed(&index, &root);

        std::thread::sleep(std::time::Duration::from_millis(1100));
        let sub = root.join("sub");
        fs::create_dir_all(&sub).unwrap();
        fs::write(sub.join("deep.txt"), b"x").unwrap();
        let roots = vec![format!("{}\\", root.display())];
        let stats = reconcile(&index, &roots, &[], false, false);
        assert!(index.knows(&format!("{}\\sub", root.display())));
        assert!(
            index.knows(&format!("{}\\sub\\deep.txt", root.display())),
            "a new directory is re-read on the next round: {stats:?}"
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn an_offline_root_keeps_its_entries() {
        let root = temp_root("offline");
        fs::write(root.join("a.txt"), b"1").unwrap();
        let index = Index::new();
        seed(&index, &root);
        let before = index.count();

        // A drive letter that does not exist must not empty the index.
        let roots = vec!["Q:\\".to_string()];
        let stats = reconcile(&index, &roots, &[], false, false);
        assert_eq!(index.count(), before, "{stats:?}");
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn an_exclusion_that_grew_drops_what_it_covers() {
        let root = temp_root("excl");
        fs::create_dir_all(root.join("keep")).unwrap();
        fs::write(root.join("keep\\a.txt"), b"1").unwrap();
        fs::create_dir_all(root.join("drop")).unwrap();
        fs::write(root.join("drop\\b.txt"), b"2").unwrap();
        let index = Index::new();
        seed(&index, &root);

        let roots = vec![format!("{}\\", root.display())];
        let stats = reconcile(&index, &roots, &["drop".to_string()], false, true);
        assert!(stats.pruned >= 1, "{stats:?}");
        assert!(!index.knows(&format!("{}\\drop\\b.txt", root.display())));
        assert!(index.knows(&format!("{}\\keep\\a.txt", root.display())));
        let _ = fs::remove_dir_all(&root);
    }

    /// What the sweep costs on a real index, and whether it was right.
    ///
    /// The sweep asks the file system about every directory the index knows, so
    /// its price is a per-directory seek and has to be read rather than
    /// assumed. The same pass answers the other question too: after it ran, are
    /// the directories that are still on disk still in the index? A removal
    /// that the disk does not justify is silent data loss.
    ///
    ///   KESTREL_INDEX=%APPDATA%\com.kestrel.launcher\index.bin \
    ///   KESTREL_CHECK="C:\Users\...\Documents" \
    ///   cargo test --lib reports_what_the_sweep_costs -- --ignored --nocapture
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn reports_what_the_sweep_costs() {
        let path = match std::env::var("KESTREL_INDEX") {
            Ok(p) => p,
            Err(_) => return,
        };
        let index = Index::new();
        assert!(
            crate::index::load(&index, std::path::Path::new(&path)).is_some(),
            "load failed"
        );
        let dirs = snapshot(&index);
        println!("dirs known: {}", dirs.len());

        let stats = sweep_gone(&index, &["C:\\".into(), "D:\\".into()]);
        let per = stats.ms as f64 / stats.checked.max(1) as f64;
        println!(
            "sweep checked={} gone={} offline={} took={}ms ({:.2} ms/dir)",
            stats.checked, stats.gone, stats.offline, stats.ms, per
        );

        // The check that matters: every directory the disk still has, at two
        // levels under KESTREL_CHECK, has to still be in the index.
        if let Ok(check) = std::env::var("KESTREL_CHECK") {
            let mut live = 0usize;
            let mut lost: Vec<String> = Vec::new();
            let mut stack = vec![(std::path::PathBuf::from(&check), 0usize)];
            while let Some((d, depth)) = stack.pop() {
                live += 1;
                let s = d.to_string_lossy().to_string();
                if !index.knows(&s) {
                    lost.push(s.clone());
                }
                if depth >= 2 {
                    continue;
                }
                if let Ok(it) = fs::read_dir(&d) {
                    for item in it.flatten() {
                        if item.file_type().map(|t| t.is_dir()).unwrap_or(false) {
                            stack.push((item.path(), depth + 1));
                        }
                    }
                }
            }
            println!("live dirs under {check}: {live}, missing from index: {}", lost.len());
            for l in lost.iter().take(10) {
                println!("  lost: {l}");
            }
        }
    }

    /// What one launch's slice costs on a real index, and how many launches a
    /// whole cycle takes.
    ///
    /// The number that matters is not "how long is the sweep" but "how much of
    /// the user's start does it take", so this walks the cycle with the shipped
    /// budget and stops when the cycle closes:
    ///
    ///   KESTREL_INDEX=%APPDATA%\com.kestrel.launcher\index.bin \
    ///   cargo test --lib reports_what_one_sweep_slice_costs -- --ignored --nocapture
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn reports_what_one_sweep_slice_costs() {
        let path = match std::env::var("KESTREL_INDEX") {
            Ok(p) => p,
            Err(_) => return,
        };
        let index = Index::new();
        assert!(
            crate::index::load(&index, std::path::Path::new(&path)).is_some(),
            "load failed"
        );
        let roots = vec!["C:\\".to_string(), "D:\\".to_string()];
        // Prepared once per cycle, exactly as the background walk does it.
        let prepare_start = std::time::Instant::now();
        let prepared = prepare(&index);
        let prepare_ms = prepare_start.elapsed().as_millis();
        let mut after: Option<String> = None;
        let mut total = 0usize;
        let mut launches = 0usize;
        let mut worst = 0u128;
        let cycle_start = std::time::Instant::now();
        loop {
            let (stats, next) = sweep_dirs(
                &index,
                &prepared,
                &roots,
                after.as_deref(),
                SWEEP_BUDGET_MS,
                SWEEP_MIN_PROGRESS,
            );
            launches += 1;
            total += stats.checked;
            worst = worst.max(stats.ms);
            println!(
                "launch {launches}: checked={} gone={} offline={} took={}ms cursor={}",
                stats.checked,
                stats.gone,
                stats.offline,
                stats.ms,
                next.as_deref().unwrap_or("cycle-done")
            );
            if next.is_none() || launches >= 40 {
                break;
            }
            after = next;
        }
        println!(
            "cycle: {launches} slices, {total} directories, worst slice {worst}ms, cycle {}ms, budget {}ms, prepared {} in {}ms",
            cycle_start.elapsed().as_millis(),
            SWEEP_BUDGET_MS,
            prepared.len(),
            prepare_ms
        );
    }

    /// Does the persisted index still list these paths?
    ///
    /// The file is a compressed snapshot (magic `KST8`), so no amount of
    /// grepping its bytes answers this — an earlier attempt read "not in the
    /// file" off a file that holds no plain text at all. This hook asks the
    /// loader instead:
    ///
    ///   KESTREL_INDEX=…\index.bin KESTREL_PROBE='C:\a;C:\a\b' \
    ///   cargo test --lib reports_whether_the_index_still_knows_a_path -- --ignored --nocapture
    #[test]
    #[ignore = "needs KESTREL_INDEX and KESTREL_PROBE"]
    fn reports_whether_the_index_still_knows_a_path() {
        let (Ok(path), Ok(probe)) = (
            std::env::var("KESTREL_INDEX"),
            std::env::var("KESTREL_PROBE"),
        ) else {
            return;
        };
        let index = Index::new();
        assert!(
            crate::index::load(&index, std::path::Path::new(&path)).is_some(),
            "load failed"
        );
        println!("entries = {}", index.count());
        for p in probe.split(';').filter(|s| !s.is_empty()) {
            println!("knows {p} = {}", index.knows(p));
        }
    }

    #[test]
    fn an_untouched_tree_is_not_re_read() {
        let root = temp_root("calm");
        fs::write(root.join("a.txt"), b"1").unwrap();
        let index = Index::new();
        seed(&index, &root);
        let roots = vec![format!("{}\\", root.display())];
        let stats = reconcile(&index, &roots, &[], false, false);
        assert_eq!(stats.reread, 0, "{stats:?}");
        assert!(stats.quiet(), "{stats:?}");
        let _ = fs::remove_dir_all(&root);
    }
}
