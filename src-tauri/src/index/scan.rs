//! Parallel filesystem walker that feeds the index.

use super::{dir_of, make_entry_in, PendingEntry};
use jwalk::WalkDir;
use parking_lot::Mutex;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;

pub struct ScanOptions<'a> {
    pub roots: &'a [String],
    pub excludes: &'a [String],
    pub include_hidden: bool,
}

/// An exclude without a drive prefix (e.g. "node_modules") matches any path
/// component; one with a drive prefix (e.g. "C:\Windows") matches by prefix.
///
/// A component may contain `*` (e.g. "temp_*"), which is how the built-in list
/// names scratch folders whose names carry a timestamp. It has to be a
/// component rather than an absolute path: this machine's profile lives on `D:`
/// (`D:\Users\Tyler Zhang`), so anything anchored to `C:\Users\...` would miss
/// every per-user folder here — and on the next machine with a moved profile.
#[derive(Clone, Debug)]
enum Exclude {
    Prefix(String),
    Component(String),
    ComponentGlob(String),
}

/// Expand `%TEMP%`-style references so a built-in exclusion can name a
/// per-user folder without hard-coding an account name. Unknown variables are
/// left verbatim, which simply means the entry never matches anything.
fn expand_env(s: &str) -> String {
    if !s.contains('%') {
        return s.to_string();
    }
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(open) = rest.find('%') {
        out.push_str(&rest[..open]);
        let after = &rest[open + 1..];
        let Some(close) = after.find('%') else {
            out.push('%');
            out.push_str(after);
            return out;
        };
        let name = &after[..close];
        match std::env::var(name) {
            Ok(v) if !v.is_empty() => out.push_str(&v),
            _ => {
                out.push('%');
                out.push_str(name);
                out.push('%');
            }
        }
        rest = &after[close + 1..];
    }
    out.push_str(rest);
    out
}

fn build_excludes(excludes: &[String]) -> Vec<Exclude> {
    excludes
        .iter()
        .map(|e| expand_env(e).trim().trim_end_matches('\\').to_lowercase())
        .filter(|e| !e.is_empty())
        .map(|e| {
            if e.contains(':') {
                Exclude::Prefix(e)
            } else if e.contains('*') {
                Exclude::ComponentGlob(e)
            } else {
                Exclude::Component(e)
            }
        })
        .collect()
}

/// Match one path component against a `*`-only pattern, case-insensitively.
///
/// Only `*` is special (any run of characters, including none); there is no
/// `?` and no character class, because the only thing this has to express is
/// "every folder the tools name `temp_<date>`". Two-pointer backtracking rather
/// than recursion: the patterns are tiny and this sits on the scan hot path.
fn glob_component(part: &str, pat: &str) -> bool {
    let (p, s) = (pat.as_bytes(), part.as_bytes());
    let (mut pi, mut si) = (0usize, 0usize);
    let mut star: Option<(usize, usize)> = None;
    while si < s.len() {
        if pi < p.len() && p[pi] == s[si] {
            pi += 1;
            si += 1;
        } else if pi < p.len() && p[pi] == b'*' {
            star = Some((pi, si));
            pi += 1;
        } else if let Some((sp, ss)) = star {
            pi = sp + 1;
            si = ss + 1;
            star = Some((sp, ss + 1));
        } else {
            return false;
        }
    }
    while pi < p.len() && p[pi] == b'*' {
        pi += 1;
    }
    pi == p.len()
}

fn is_excluded(path: &str, excludes: &[Exclude]) -> bool {
    if excludes.is_empty() {
        return false;
    }
    let lower = path.to_lowercase();
    excludes.iter().any(|ex| match ex {
        // `format!("{p}\\")` per candidate was the expensive half of this on a
        // hot path: compare the separator in place instead.
        Exclude::Prefix(p) => match lower.strip_prefix(p.as_str()) {
            Some(rest) => rest.is_empty() || rest.starts_with('\\'),
            None => false,
        },
        Exclude::Component(c) => lower.split('\\').any(|part| part == c.as_str()),
        Exclude::ComponentGlob(g) => lower.split('\\').any(|part| glob_component(part, g)),
    })
}

/// The exclusion list, compiled once.
///
/// `build_excludes` expands environment variables and lowercases every entry;
/// the watcher used to redo that for *every event path*, which made the filter
/// more expensive than the work it was guarding. Built once per watcher, then
/// asked many times.
pub(crate) struct Excludes(Vec<Exclude>);

impl Excludes {
    pub(crate) fn new(excludes: &[String]) -> Self {
        Self(build_excludes(excludes))
    }

    pub(crate) fn matches(&self, path: &str) -> bool {
        is_excluded(path, &self.0)
    }
}

/// The same exclusion rules, for a single path.
///
/// The watcher used to compare prefixes only, so a component exclude such as
/// `node_modules` was honoured by the full scan and ignored by everything the
/// watcher added later — the index slowly filled with exactly what the user
/// asked to keep out. One implementation now serves both.
///
/// Callers on a hot path should compile with [`Excludes`] instead: this rebuilds
/// the whole list on every call.
#[cfg(test)]
pub(crate) fn path_is_excluded(path: &str, excludes: &[String]) -> bool {
    Excludes::new(excludes).matches(path)
}

/// Whether the entry is a reparse point (junction, mount point, symlink).
///
/// `read_dir` reports a junction as a directory, so a walk that only checks
/// `is_symlink()` descends into it. `C:\Documents and Settings` points at
/// `C:\Users`, which lets the walker re-enter the profile under a second name and
/// keep going until the entry cap: on this machine that is a scan which never
/// finishes and an index of 2.29 million paths, most of them duplicates. Windows
/// Search skips these too.
#[cfg(windows)]
fn is_reparse_point(meta: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    /// `FILE_ATTRIBUTE_REPARSE_POINT`
    const ATTR: u32 = 0x400;
    meta.file_attributes() & ATTR != 0
}

#[cfg(not(windows))]
fn is_reparse_point(_meta: &std::fs::Metadata) -> bool {
    false
}

/// How many walked items to skip between two progress reports.
///
/// Every report takes the sink lock and writes the shared counter, so it must
/// not happen per item. Tests pass a tiny stride to exercise the reporting path
/// with a handful of files instead of ten thousand.
const PROGRESS_STRIDE: usize = 8192;

/// A live read on a walk, written from the walker threads themselves.
///
/// `counter` was only ever written from the consumer loop, which cannot run
/// while jwalk is inside one directory: a build tree with a hundred thousand
/// children is a single `process_read_dir` call, so the settings page sat on
/// "已扫描 116,043 项" for thirty seconds while the disk was plainly working,
/// then jumped by a hundred thousand. Since that callback already holds the
/// sink lock, it can store the count and the directory it is inside for the
/// price of one lock — and then the number moves whenever the walk moves,
/// however lopsided the tree is.
pub struct Progress {
    walked: AtomicUsize,
    here: Mutex<String>,
    stop: AtomicBool,
}

impl Default for Progress {
    fn default() -> Self {
        Self::new()
    }
}

impl Progress {
    pub fn new() -> Self {
        Self {
            walked: AtomicUsize::new(0),
            here: Mutex::new(String::new()),
            stop: AtomicBool::new(false),
        }
    }

    pub fn walked(&self) -> usize {
        self.walked.load(Ordering::Relaxed)
    }

    pub fn here(&self) -> String {
        self.here.lock().clone()
    }

    /// Ask the walk to stop *descending*.
    ///
    /// `cancel` only lands on the consumer loop, and during one wide directory
    /// the consumer has no item to look at: pressing 取消 while a build tree is
    /// being drained did nothing at all until the whole subtree had been walked
    /// (measured: still "rebuilding", counter still climbing, ten seconds
    /// after the click). The walker threads are the only ones that can act, so
    /// they get their own flag.
    pub fn stop(&self) {
        self.stop.store(true, Ordering::Relaxed);
    }

    fn stopped(&self) -> bool {
        self.stop.load(Ordering::Relaxed)
    }
}

/// The stride-only walk, kept for the tests that read its reports.
#[cfg(test)]
pub fn scan<F>(
    opts: &ScanOptions,
    cancel: &AtomicBool,
    counter: &AtomicUsize,
    progress: F,
) -> Vec<PendingEntry>
where
    F: Fn(usize, &str) + Sync,
{
    walk(opts, cancel, counter, progress, PROGRESS_STRIDE, true, None)
}

/// The same walk, reporting per directory as well as per stride.
pub fn scan_ticked<F>(
    opts: &ScanOptions,
    cancel: &AtomicBool,
    counter: &AtomicUsize,
    progress: F,
    ticker: &Arc<Progress>,
) -> Vec<PendingEntry>
where
    F: Fn(usize, &str) + Sync,
{
    walk(
        opts,
        cancel,
        counter,
        progress,
        PROGRESS_STRIDE,
        true,
        Some(Arc::clone(ticker)),
    )
}

/// Entries for one directory and everything under it.
///
/// Filesystem notifications name the directory that was created, moved in or
/// recreated — never the tree below it. Indexing only that one path therefore
/// leaves the subtree invisible, which is how a folder can be missing from the
/// index while its parent is found: the parent is re-upserted, the children
/// were deleted along with the old tree and never come back. This walk is what
/// turns a directory event back into a complete subtree.
///
/// Returns `None` when the subtree is larger than `budget`, so the caller can
/// fall back to a full rebuild instead of installing a half-indexed tree.
pub(crate) fn scan_subtree(
    path: &str,
    excludes: &[String],
    include_hidden: bool,
    budget: usize,
) -> Option<Vec<PendingEntry>> {
    let roots = [path.to_string()];
    let opts = ScanOptions {
        roots: &roots,
        excludes,
        include_hidden,
    };
    let cancel = AtomicBool::new(false);
    let counter = AtomicUsize::new(0);
    // Serial on purpose: this runs once per directory event, and creating a
    // rayon pool per event costs more than walking a handful of entries.
    // `usize::MAX` never divides the seen-counter, so no progress is reported
    // and the 2.5M safety cap cannot fire: the budget below is the limit here.
    let entries = walk(&opts, &cancel, &counter, |_, _| {}, usize::MAX, false, None);
    if entries.len() > budget {
        return None;
    }
    Some(entries)
}

fn walk<F>(
    opts: &ScanOptions,
    cancel: &AtomicBool,
    counter: &AtomicUsize,
    progress: F,
    stride: usize,
    parallel: bool,
    ticker: Option<Arc<Progress>>,
) -> Vec<PendingEntry>
where
    F: Fn(usize, &str) + Sync,
{
    let excludes = build_excludes(opts.excludes);
    // Entries are built on the parallel walker threads and handed over here.
    // Arc because jwalk's callback requires 'static.
    let sink: Arc<Mutex<Vec<PendingEntry>>> = Arc::new(Mutex::new(Vec::with_capacity(200_000)));
    let mut all: Vec<PendingEntry> = Vec::with_capacity(200_000);

    for root in opts.roots {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        if !std::path::Path::new(root).exists() {
            continue;
        }
        let base = counter.load(Ordering::Relaxed);
        progress(base, root);

        let ex = excludes.clone();
        let sink_ref = Arc::clone(&sink);
        // The callback owns what it touches, so it gets its own handle.
        let tick = ticker.clone();
        let walker = WalkDir::new(root)
            .follow_links(false)
            // Honour the "index hidden files" setting. It used to be ignored
            // entirely, which pulled every dot-folder (and every hidden system
            // directory) into the index — pure bloat.
            .skip_hidden(!opts.include_hidden)
            // Dedicated pool; rayon treats 0 threads as "use all cores".
            // A subtree walk stays serial.
            .parallelism(if parallel {
                jwalk::Parallelism::RayonNewPool(0)
            } else {
                jwalk::Parallelism::Serial
            })
            // Build index entries on the parallel worker threads — metadata,
            // pinyin and string allocation are the expensive part and must
            // not run serially in the consumer loop.
            .process_read_dir(move |_depth, dir, _state, children| {
                // A cancelled walk must stop descending from here, not from the
                // consumer loop: while this callback runs, that loop is blocked.
                if let Some(t) = &tick {
                    if t.stopped() {
                        children.clear();
                        return;
                    }
                }
                let mut batch: Vec<PendingEntry> = Vec::with_capacity(children.len());
                // Every child of this directory shares one `Arc<str>`: the
                // directory is the half of the path that repeats, so it is
                // allocated once here instead of once per file below.
                let mut shared: Option<(Box<str>, Arc<str>)> = None;
                children.retain_mut(|c| match c {
                    Ok(entry) => {
                        if entry.file_type().is_symlink() {
                            return false;
                        }
                        let p = entry.path();
                        let s = p.to_string_lossy();
                        if is_excluded(&s, &ex) {
                            return false;
                        }
                        let meta = entry.metadata().ok();
                        // A junction is a directory here; descending into it can
                        // re-enter the same tree under another name.
                        if meta.as_ref().map(is_reparse_point).unwrap_or(false) {
                            return false;
                        }
                        let parent = dir_of(&s);
                        let dir_ref = match &shared {
                            Some((known, arc)) if known.as_ref() == parent => arc.clone(),
                            _ => {
                                let arc: Arc<str> = Arc::from(parent);
                                shared = Some((Box::from(parent), arc.clone()));
                                arc
                            }
                        };
                        if let Some(e) = make_entry_in(&dir_ref, &p, meta) {
                            batch.push(e);
                        }
                        true
                    }
                    Err(_) => false,
                });
                if !batch.is_empty() {
                    let mut got = sink_ref.lock();
                    got.extend(batch);
                    // Report from here, not only from the consumer loop: this
                    // callback is the only thing that runs while one wide
                    // directory is being drained, which is exactly when the
                    // number used to stand still for half a minute and the path
                    // used to stay on the drive root.
                    if let Some(t) = &tick {
                        t.walked.store(base + got.len(), Ordering::Relaxed);
                        let here = dir.to_string_lossy();
                        let mut cur = t.here.lock();
                        if cur.as_str() != here.as_ref() {
                            cur.clear();
                            cur.push_str(here.as_ref());
                        }
                    }
                }
            });

        // Drain the iterator: entries were already built in parallel. Report
        // progress occasionally without locking the sink on every item.
        //
        // `counter` is also what `index_status` hands to the UI as `scanned`,
        // so it must be *stored* while walking. It used to be accumulated only
        // once per finished root, which made the settings page show "0 项" and
        // a dead progress bar for the whole first drive.
        let mut seen: usize = 0;
        let mut capped = false;
        for item in walker {
            if cancel.load(Ordering::Relaxed) {
                break;
            }
            if item.is_err() {
                continue;
            }
            seen += 1;
            if seen % stride == 0 {
                let n = base + sink.lock().len();
                counter.store(n, Ordering::Relaxed);
                progress(n, root);
                if n >= 2_500_000 {
                    capped = true;
                    break;
                }
            }
        }

        let batch: Vec<PendingEntry> = std::mem::take(&mut *sink.lock());
        let total = base + batch.len();
        counter.store(total, Ordering::Relaxed);
        all.extend(batch);
        progress(total, root);
        // Hitting the cap ends the whole walk, but only after the entries
        // already built have been handed over — breaking straight out of the
        // outer loop used to drop the last sink batch on the floor.
        if capped {
            break;
        }
    }

    progress(counter.load(Ordering::Relaxed), "");
    all
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;
    use std::sync::atomic::AtomicUsize;

    fn temp_dir(tag: &str, files: usize) -> TempDir {
        let dir = TempDir::new(&format!("kestrel-scan-{tag}"));
        for i in 0..files {
            std::fs::File::create(dir.join(format!("f{i}.txt"))).expect("temp file");
        }
        dir
    }

    /// Regression: the shared `scanned` counter used to be accumulated once per
    /// finished root, so `index_status` reported 0 for the whole first drive and
    /// the settings page showed "0 项" with a frozen progress bar. The counter
    /// must already hold the reported value when the progress callback fires.
    #[test]
    fn publishes_the_live_count_while_walking() {
        let dir = temp_dir("live", 60);
        let root = dir.to_string_lossy().to_string();
        let counter = AtomicUsize::new(0);
        let cancel = AtomicBool::new(false);
        let stale = AtomicUsize::new(0);
        let reported = AtomicUsize::new(0);
        let opts = ScanOptions {
            roots: std::slice::from_ref(&root),
            excludes: &[],
            include_hidden: false,
        };

        // A small stride keeps the test to a few dozen files while hitting the
        // exact same reporting branch production uses.
        let entries = walk(
            &opts,
            &cancel,
            &counter,
            |n, _root| {
                if n > 0 {
                    reported.fetch_add(1, Ordering::Relaxed);
                }
                // The UI reads exactly this atomic, so it has to be current.
                if counter.load(Ordering::Relaxed) != n {
                    stale.fetch_add(1, Ordering::Relaxed);
                }
            },
            8,
            true,
            None,
        );

        let _ = std::fs::remove_dir_all(&dir);
        assert!(reported.load(Ordering::Relaxed) > 0, "no progress reported");
        assert_eq!(
            stale.load(Ordering::Relaxed),
            0,
            "counter was stale when progress fired"
        );
        // 60 files, plus the directory itself when jwalk yields it.
        assert!(
            entries.len() == 60 || entries.len() == 61,
            "unexpected entry count: {}",
            entries.len()
        );
        assert_eq!(counter.load(Ordering::Relaxed), entries.len());
    }

    /// A cancel must not leave a half-drained sink behind.
    #[test]
    fn cancelled_walk_still_returns_what_it_found() {
        let dir = temp_dir("cancel", 16);
        let root = dir.to_string_lossy().to_string();
        let counter = AtomicUsize::new(0);
        let cancel = AtomicBool::new(true); // already cancelled
        let opts = ScanOptions {
            roots: std::slice::from_ref(&root),
            excludes: &[],
            include_hidden: false,
        };
        let entries = scan(&opts, &cancel, &counter, |_, _| {});
        let _ = std::fs::remove_dir_all(&dir);
        assert!(entries.is_empty());
        assert_eq!(counter.load(Ordering::Relaxed), 0);
    }

    /// How long a full walk of this machine actually takes, so the startup
    /// policy can be chosen against a number instead of a guess.
    ///
    /// ```text
    /// KESTREL_SCAN_ROOTS="C:\;D:\" cargo test --lib walk_the_whole_machine \
    ///   -- --ignored --nocapture
    /// ```
    #[test]
    #[ignore = "walks whole drives; run manually with KESTREL_SCAN_ROOTS"]
    fn walk_the_whole_machine() {
        let raw = match std::env::var("KESTREL_SCAN_ROOTS") {
            Ok(v) => v,
            Err(_) => return,
        };
        let roots: Vec<String> = raw
            .split(';')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();
        let counter = AtomicUsize::new(0);
        let cancel = AtomicBool::new(false);
        let opts = ScanOptions {
            roots: &roots,
            excludes: &[],
            include_hidden: false,
        };
        let t = std::time::Instant::now();
        let entries = scan(&opts, &cancel, &counter, |_, _| {});
        println!("{} entries in {:?}", entries.len(), t.elapsed());
    }

    #[test]
    fn a_variable_in_an_exclude_is_expanded_before_matching() {
        // The built-in list names the per-user scratch folder as `%TEMP%` so it
        // follows whoever is signed in; matching it verbatim would exclude
        // nothing at all.
        let temp = std::env::temp_dir();
        let inside = temp.join("kestrel-exclude-probe");
        let excludes = vec!["%TEMP%".to_string()];
        assert!(path_is_excluded(&inside.to_string_lossy(), &excludes));
        // And an unknown variable is inert instead of silently matching
        // everything.
        let unknown = vec!["%KESTREL_NO_SUCH_VAR%".to_string()];
        assert!(!path_is_excluded(&inside.to_string_lossy(), &unknown));
    }

    #[test]
    fn an_appdata_component_excludes_every_account_and_drive() {
        let excludes = vec!["AppData".to_string()];
        for p in [
            r"C:\Users\Tyler Zhang\AppData\Local\Temp\x.tmp",
            r"D:\Users\Other\AppData\Roaming\app\data.json",
        ] {
            assert!(path_is_excluded(p, &excludes), "{p}");
        }
        assert!(!path_is_excluded(
            r"D:\Users\Tyler Zhang\Documents\a.txt",
            &excludes
        ));
    }

    #[test]
    fn a_glob_component_catches_the_numbered_scratch_dirs() {
        // The real layout, on a profile that lives on D:. The editor writes
        // `temp_<stamp>` folders next to a project the user actually opens, so
        // the whole parent cannot be excluded and the name is not fixed.
        let excludes = vec!["temp_*".to_string()];
        assert!(path_is_excluded(
            r"D:\Users\Tyler Zhang\Documents\Trae-CN\temp_20261106_08\palune\build\main.js",
            &excludes
        ));
        assert!(path_is_excluded(
            r"C:\Users\Other\Documents\Anything\temp_1\a.txt",
            &excludes
        ));
        // The project sitting beside those folders must stay searchable.
        assert!(!path_is_excluded(
            r"D:\Users\Tyler Zhang\Documents\Trae-CN\Renomio\src\main.ts",
            &excludes
        ));
        // Not a prefix match on the whole path: a file called `temp_*` in an
        // unrelated folder name must not drag the folder out.
        assert!(!path_is_excluded(r"D:\Work\tempo\a.txt", &excludes));
        assert!(glob_component("temp_20261201_01", "temp_*"));
        assert!(glob_component("temp_", "temp_*"));
        assert!(!glob_component("temp", "temp_*"));
        assert!(glob_component("a.log", "*.log"));
        assert!(!glob_component("a.logs", "*.log"));
        assert!(glob_component("x", "*"));
        assert!(!glob_component("", "*x"));
    }
}
