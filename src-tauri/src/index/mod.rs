//! File index: in-memory store, binary persistence, incremental maintenance.

pub mod reconcile;
pub mod scan;
pub mod watch;

use parking_lot::RwLock;
use pinyin::ToPinyin;
use serde::de::{self, SeqAccess, Visitor};
use serde::ser::SerializeTuple;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use std::collections::HashMap;
use std::fmt;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;

/// One indexed file or folder.
///
/// The layout is memory-driven: at ~700k entries every byte per entry is worth
/// 700 KB, and the first version of this struct cost 569 MB once the heap
/// allocations were counted. Three things dominated it:
///
/// * `dir` was a full copy of `path`'s prefix — 76 MB of bytes for 61k distinct
///   directories, i.e. every sibling repeating its parent's name. It is now
///   sliced out of `path` on demand.
/// * `path` was stored twice, once here and once as the `by_path` key. The key
///   now shares this same `Arc<str>` allocation, so a path costs its bytes once.
/// * `lower` was a copy of `name` for the 48% of files whose name is already
///   lowercase. Those now store `None`.
///
/// The five per-name strings, in tail order.
///
/// Order is load-bearing: `field()` walks the length header, so appending a
/// field means appending both the header slot and the accessor.
const TAIL_NAME: usize = 0;
const TAIL_LOWER: usize = 1;
const TAIL_EXT: usize = 2;
const TAIL_PY: usize = 3;
const TAIL_PYF: usize = 4;
const TAIL_FIELDS: usize = 5;
/// One `u16` byte length per field, at the head of the tail.
const TAIL_HEADER: usize = TAIL_FIELDS * 2;

#[derive(Clone, Debug)]
pub struct Entry {
    /// Full path. Shared with the `by_path` key — never store it twice.
    pub path: Arc<str>,
    /// `name`, lowercased name, `ext`, pinyin initials and full pinyin —
    /// one allocation, `TAIL_HEADER` bytes of little-endian `u16` lengths then
    /// the bytes back to back.
    ///
    /// These used to be four `Box<str>`s plus an `Option<Box<str>>`: 80 bytes of
    /// pointers in the struct (the struct itself was 128 B, i.e. 87 MB at 683k
    /// entries) and three or four heap blocks per entry. The working set that
    /// bought, and the bar it has to stay under from now on, are recorded in
    /// `docs/perf-res-baseline.json`. An empty length means "absent", which is
    /// what `lower` uses to say "the name is already lowercase".
    tail: Box<str>,
    pub is_dir: bool,
    pub size: u64,
    pub mtime: i64,
    /// Bitmap of ASCII letters (bit 0 = 'a') present in name/pinyin — lets the
    /// searcher reject entries with a single AND before any string work.
    pub mask: u32,
}

/// Largest byte prefix of `s` that fits a `u16` length and does not split a
/// character. Names are never close to 64 KB; this exists so the unchecked
/// re-assembly of the tail cannot be handed a broken boundary.
fn tail_slice(s: &str) -> &[u8] {
    let bytes = s.as_bytes();
    if bytes.len() <= u16::MAX as usize {
        return bytes;
    }
    let mut end = u16::MAX as usize;
    while end > 0 && !s.is_char_boundary(end) {
        end -= 1;
    }
    &bytes[..end]
}

impl Entry {
    /// Build an entry, packing the five name strings into one allocation.
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        path: Arc<str>,
        name: &str,
        lower: Option<&str>,
        ext: &str,
        py: &str,
        pyf: &str,
        is_dir: bool,
        size: u64,
        mtime: i64,
        mask: u32,
    ) -> Entry {
        // `make_entry_with` already leaves both pinyin fields empty for a
        // pure-ASCII name, where they would be the lowercase name over again;
        // nothing to detect here.
        let fields = [
            (TAIL_NAME, name),
            (TAIL_LOWER, lower.unwrap_or("")),
            (TAIL_EXT, ext),
            (TAIL_PY, py),
            (TAIL_PYF, pyf),
        ];
        let parts: Vec<&[u8]> = fields.iter().map(|(_, f)| tail_slice(f)).collect();
        let mut buf = Vec::with_capacity(TAIL_HEADER + parts.iter().map(|p| p.len()).sum::<usize>());
        buf.resize(TAIL_HEADER, 0);
        for (i, part) in parts.iter().enumerate() {
            let len = part.len() as u16;
            buf[2 * i] = (len & 0xff) as u8;
            buf[2 * i + 1] = (len >> 8) as u8;
            buf.extend_from_slice(part);
        }
        // SAFETY: every part is a byte range of a `&str` that was cut on a char
        // boundary (`tail_slice`), and concatenating UTF-8 is UTF-8.
        let tail = unsafe { String::from_utf8_unchecked(buf) }.into_boxed_str();
        Entry {
            path,
            tail,
            is_dir,
            size,
            mtime,
            mask,
        }
    }

    /// One field out of the packed tail.
    #[inline]
    fn field(&self, which: usize) -> &str {
        let b = self.tail.as_bytes();
        let mut off = TAIL_HEADER;
        for k in 0..which {
            off += u16::from_le_bytes([b[2 * k], b[2 * k + 1]]) as usize;
        }
        let len = u16::from_le_bytes([b[2 * which], b[2 * which + 1]]) as usize;
        // SAFETY: the tail was assembled from `&str` byte ranges, so every
        // length in the header ends on a char boundary.
        unsafe { std::str::from_utf8_unchecked(&b[off..off + len]) }
    }

    /// File name as indexed.
    #[inline]
    pub fn name(&self) -> &str {
        self.field(TAIL_NAME)
    }

    /// Stored lowercase copy, when the name was not already lowercase.
    #[inline]
    pub fn lower_raw(&self) -> Option<&str> {
        let s = self.field(TAIL_LOWER);
        if s.is_empty() {
            None
        } else {
            Some(s)
        }
    }

    #[inline]
    pub fn ext(&self) -> &str {
        self.field(TAIL_EXT)
    }

    /// Pinyin initials ("wj" for 文件). Empty for ASCII names.
    #[inline]
    pub fn py(&self) -> &str {
        self.field(TAIL_PY)
    }

    /// Full pinyin without separators. Empty for ASCII names.
    #[inline]
    pub fn pyf(&self) -> &str {
        self.field(TAIL_PYF)
    }

    /// Lowercased name to match against.
    #[inline]
    pub fn lower(&self) -> &str {
        match self.lower_raw() {
            Some(l) => l,
            None => self.name(),
        }
    }

    /// Parent directory, sliced out of `path` instead of stored separately.
    #[inline]
    pub fn dir(&self) -> &str {
        dir_of(&self.path)
    }
}

/// `C:\a\b\c.txt` -> `C:\a\b`. Empty when the path has no separator.
#[inline]
pub fn dir_of(path: &str) -> &str {
    match path.rfind('\\') {
        Some(i) => &path[..i],
        None => "",
    }
}

/// The on-disk shape: a flat 10-element array per entry.
///
/// Written by hand rather than derived so the persisted form stays independent
/// of the in-memory types — `Arc<str>`/`Box<str>` are not serialisable on their
/// own, and deriving would force a full copy of the index into owned `String`s
/// before it could be written (or after it was read).
const ENTRY_FIELDS: usize = 10;

impl Serialize for Entry {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        let mut t = s.serialize_tuple(ENTRY_FIELDS)?;
        t.serialize_element(&*self.path)?;
        t.serialize_element(self.name())?;
        t.serialize_element(&self.lower_raw())?;
        t.serialize_element(self.ext())?;
        t.serialize_element(&self.is_dir)?;
        t.serialize_element(&self.size)?;
        t.serialize_element(&self.mtime)?;
        t.serialize_element(self.py())?;
        t.serialize_element(self.pyf())?;
        t.serialize_element(&self.mask)?;
        t.end()
    }
}

impl<'de> Deserialize<'de> for Entry {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct EntryVisitor;

        impl<'de> Visitor<'de> for EntryVisitor {
            type Value = Entry;

            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("an index entry")
            }

            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Entry, A::Error> {
                fn field<'de, A: SeqAccess<'de>, T: Deserialize<'de>>(
                    seq: &mut A,
                    at: usize,
                ) -> Result<T, A::Error> {
                    seq.next_element()?
                        .ok_or_else(|| de::Error::invalid_length(at, &"an index entry"))
                }

                // Each field is decoded straight into its final owned form, so
                // loading never materialises a second copy of the index.
                let path: String = field(&mut seq, 0)?;
                let name: String = field(&mut seq, 1)?;
                let lower: Option<String> = field(&mut seq, 2)?;
                let ext: String = field(&mut seq, 3)?;
                let is_dir: bool = field(&mut seq, 4)?;
                let size: u64 = field(&mut seq, 5)?;
                let mtime: i64 = field(&mut seq, 6)?;
                let py: String = field(&mut seq, 7)?;
                let pyf: String = field(&mut seq, 8)?;
                let mask: u32 = field(&mut seq, 9)?;
                Ok(Entry::new(
                    Arc::from(path),
                    &name,
                    lower.as_deref(),
                    &ext,
                    &py,
                    &pyf,
                    is_dir,
                    size,
                    mtime,
                    mask,
                ))
            }
        }

        d.deserialize_tuple(ENTRY_FIELDS, EntryVisitor)
    }
}

fn letter_mask(parts: &[&str]) -> u32 {
    let mut m = 0u32;
    for part in parts {
        for &b in part.as_bytes() {
            if b.is_ascii_lowercase() {
                m |= 1 << (b - b'a');
            }
        }
    }
    m
}

/// Every *directory* in the index, lowercased, in one allocation — plus which
/// directory each entry sits in.
///
/// The per-entry path scan is the last big cost left in a search: a query that
/// passes the letter mask asks ~300k entries whether their path contains the
/// term, and each path is its own heap allocation, so the scan is 80 MB of
/// *scattered* reads for ~0.2% yield (`aaa` on 665k entries: 724 path hits out
/// of 307k probes).
///
/// The whole path is rarely what is being tested, though. The scorer only
/// reaches the path probe once the name, its lowercase copy and its pinyin all
/// failed, and those cover the name — which is the tail of the path. So at that
/// point "the term is in this path" can only mean "the term is in one of the
/// directories above it". Directories are also shared: 665k entries sit in
/// ~61k of them, so the same information costs 7 MB deduplicated instead of
/// 80 MB expanded, and one contiguous pass answers it for every entry sharing
/// that directory.
///
/// No separator between directories: a match straddling two of them can only
/// add a false positive, never hide a real one, and a false positive costs one
/// probe that would have failed anyway.
pub struct PathArena {
    dirs: Vec<u8>,
    /// Start offset of each directory; one extra slot holds the total length.
    dir_offs: Vec<u32>,
    /// Directory id per entry, in entry order.
    entry_dir: Vec<u32>,
    /// Slot shape the arena was built from.
    pub shape: u64,
}

impl PathArena {
    pub fn len(&self) -> usize {
        self.entry_dir.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entry_dir.is_empty()
    }

    /// Bytes held by the directory table — reported in the audit, not the UI.
    pub fn bytes(&self) -> usize {
        self.dirs.len() + self.dir_offs.len() * 4 + self.entry_dir.len() * 4
    }

    pub fn dir_count(&self) -> usize {
        self.dir_offs.len().saturating_sub(1)
    }

    /// Read one byte per 4 KB page of every buffer, so the whole arena is
    /// resident again. Returns how many pages were touched.
    ///
    /// `chunks` keeps the reads one page apart without an index walk over 659k
    /// entries, and the byte that comes back is folded into the return value so
    /// the pass cannot be dropped as dead code.
    pub fn touch(&self) -> usize {
        const PAGE: usize = 4096;
        let mut sink = 0u8;
        let mut pages = 0usize;
        for c in self.dirs.chunks(PAGE) {
            sink ^= c[0];
            pages += 1;
        }
        for c in self.dir_offs.chunks(PAGE / 4) {
            sink ^= c[0] as u8;
            pages += 1;
        }
        for c in self.entry_dir.chunks(PAGE / 4) {
            sink ^= c[0] as u8;
            pages += 1;
        }
        std::hint::black_box(sink);
        pages
    }

    /// Build from the entries the caller is about to search.
    pub fn build(entries: &[Entry], shape: u64) -> Self {
        let mut ids: HashMap<&str, u32> = HashMap::with_capacity(entries.len() / 8 + 16);
        let mut dirs = Vec::with_capacity(entries.len() * 8);
        let mut dir_offs = Vec::with_capacity(entries.len() / 8 + 2);
        let mut entry_dir = Vec::with_capacity(entries.len());
        for e in entries {
            let dir = e.dir();
            let id = *ids.entry(dir).or_insert_with(|| {
                let id = dir_offs.len() as u32;
                dir_offs.push(dirs.len() as u32);
                dirs.extend(dir.bytes().map(|b| b.to_ascii_lowercase()));
                id
            });
            entry_dir.push(id);
        }
        dir_offs.push(dirs.len() as u32);
        Self {
            dirs,
            dir_offs,
            entry_dir,
            shape,
        }
    }

    /// For each entry, a bit per term: is that term in one of its directories?
    ///
    /// Bit `i` set means "maybe" — never "certainly not" — so a scorer may use
    /// it to skip a probe but must still match. Terms past the eighth bit are
    /// left unmarked, which reads as "no information" rather than "absent".
    pub fn term_bits(&self, terms: &[&str]) -> Vec<u8> {
        let mut bits = vec![0u8; self.len()];
        if self.is_empty() || self.dirs.is_empty() {
            return bits;
        }
        let used = terms.iter().take(8).filter(|t| !t.is_empty()).count();
        if used == 0 {
            return bits;
        }
        let mut dir_bits = vec![0u8; self.dir_count()];
        let threads = rayon::current_num_threads().clamp(1, 16);
        let chunk = self.dir_count().div_ceil(threads).max(1);
        let ranges: Vec<(usize, usize)> = (0..self.dir_count())
            .step_by(chunk)
            .map(|s| (s, (s + chunk).min(self.dir_count())))
            .collect();
        use rayon::prelude::*;
        let parts: Vec<(usize, Vec<u8>)> = ranges
            .into_par_iter()
            .map(|(start, end)| {
                let mut local = vec![0u8; end - start];
                let base = self.dir_offs[start] as usize;
                let span = &self.dirs[base..self.dir_offs[end] as usize];
                for (ti, term) in terms.iter().enumerate().take(8) {
                    if term.is_empty() {
                        continue;
                    }
                    let needle: Vec<u8> = term.bytes().map(|b| b.to_ascii_lowercase()).collect();
                    let finder = memchr::memmem::Finder::new(&needle);
                    // Hits come back in order, so one forward cursor over the
                    // directory starts is enough to place each of them.
                    let mut d = start;
                    for pos in finder.find_iter(span) {
                        let at = base + pos;
                        while d + 1 < end && self.dir_offs[d + 1] as usize <= at {
                            d += 1;
                        }
                        local[d - start] |= 1 << ti;
                    }
                }
                (start, local)
            })
            .collect();
        for (start, local) in parts {
            dir_bits[start..start + local.len()].copy_from_slice(&local);
        }
        // Expand to one byte per entry: 665k lookups, cheaper than making every
        // scorer call walk the id table.
        for (i, id) in self.entry_dir.iter().enumerate() {
            bits[i] = dir_bits[*id as usize];
        }
        bits
    }
}

/// What the index costs, split by the structure that holds it.
///
/// The baseline in `docs/perf-res-baseline.json` says the whole process costs
/// 281 MB private, but not one byte of it was attributed: the entry vector, the
/// path map, the tail strings and the path arena all grow at once, so a
/// regression can only be noticed after the total has already moved. This
/// records the parts, and the leftover (process private minus this total) is
/// what the allocator and the load's own temporaries are holding.
///
/// `map_bytes` is an estimate: `std::collections::HashMap` does not expose its
/// allocation, so it is `capacity × (key + value)` plus the one control byte per
/// bucket, rounded up to a power of two the way the table grows.
#[derive(Clone, Copy, Debug, Default)]
pub struct Cost {
    pub entries: usize,
    pub capacity: usize,
    pub entry_bytes: usize,
    pub path_bytes: usize,
    pub tail_bytes: usize,
    pub map_len: usize,
    pub map_capacity: usize,
    pub map_bytes: usize,
    pub arena_bytes: usize,
    pub arena_dirs: usize,
}

impl Cost {
    /// Bytes held by the index's own structures.
    pub fn total(&self) -> usize {
        self.entry_bytes + self.path_bytes + self.tail_bytes + self.map_bytes + self.arena_bytes
    }

    /// One log line: structure bytes first, the process reading second.
    pub fn log_line(&self) -> String {
        let private = crate::mem::private_mb();
        format!(
            "index: cost entries={}/{} entryBytes={:.1}MB pathBytes={:.1}MB tailBytes={:.1}MB map={}/{} {:.1}MB arena={:.1}MB/{}dirs total={:.1}MB private={}",
            self.entries,
            self.capacity,
            self.entry_bytes as f64 / 1048576.0,
            self.path_bytes as f64 / 1048576.0,
            self.tail_bytes as f64 / 1048576.0,
            self.map_len,
            self.map_capacity,
            self.map_bytes as f64 / 1048576.0,
            self.arena_bytes as f64 / 1048576.0,
            self.arena_dirs,
            self.total() as f64 / 1048576.0,
            private
        )
    }
}

#[derive(Default)]
pub struct Store {
    pub entries: Vec<Entry>,
    /// Path hash -> entry index.
    ///
    /// The key used to be the `Arc<str>` path itself: 16 bytes of pointer and
    /// length plus the 8-byte slot, 24 bytes a bucket, 21.9 MB at 684k entries.
    /// A 64-bit hash of the same string is 8 bytes, and the slot fits a `u32`
    /// (the index is capped far below 4 G entries), so the same map costs about
    /// 8.4 MB. The path bytes live in the entry, so the map only has to *find*
    /// them: every lookup compares the path it found before returning a slot
    /// (`Store::slot`), which is what makes a hash-only key sound — a collision
    /// reads as "not indexed" instead of as the wrong file.
    pub by_path: HashMap<u64, u32>,
}

/// FNV-1a over the path bytes.
///
/// `std`'s default hasher is seeded per process and would be re-randomised on
/// every save/load, so the map could not be rebuilt from the same keys twice;
/// this one is fixed, allocation-free, and good enough for a table of 684k
/// strings that is verified on read.
#[inline]
pub fn path_hash(path: &str) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in path.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x0000_0100_0000_01b3);
    }
    h
}

impl Store {
    /// The slot holding exactly this path, if the index has it.
    ///
    /// The comparison is what turns "some path hashed to this bucket" into
    /// "this path is indexed": the hash alone is never trusted.
    pub fn slot(&self, path: &str) -> Option<usize> {
        let &at = self.by_path.get(&path_hash(path))?;
        let at = at as usize;
        match self.entries.get(at) {
            Some(e) if &*e.path == path => Some(at),
            _ => None,
        }
    }

    /// Points the map at `slot`, which must already hold the entry.
    fn map_slot(&mut self, slot: usize) {
        let h = path_hash(&self.entries[slot].path);
        self.by_path.insert(h, slot as u32);
    }
}

pub struct Index {
    pub store: RwLock<Store>,
    pub roots: RwLock<Vec<String>>,
    pub last_built: RwLock<i64>,
    pub scanning: AtomicBool,
    /// The walk running right now started from nothing, so what the index holds
    /// is a *part* of the disks rather than all of it.
    ///
    /// `scanning` alone cannot answer that: a reconcile also walks (directory
    /// metadata, not every file) while the index it is checking is complete and
    /// fully searchable. Both used to report as "indexing", so a query issued
    /// during a startup reconcile came back with "results may be incomplete" —
    /// a caveat about an index that was in fact whole — and the sentence stayed
    /// on screen after the reconcile had finished.
    pub partial: AtomicBool,
    /// A walk is running that will *replace* an index which is still whole.
    ///
    /// The launcher told "正建立索引…" (and warned that results were filling in)
    /// for a rebuild as well, even though the previous index answered every
    /// query the whole time. Replacing and first-building are opposite promises,
    /// so they cannot share one word.
    pub rebuilding: AtomicBool,
    pub cancel: AtomicBool,
    pub scanned: AtomicUsize,
    pub current: RwLock<String>,
    pub ready: AtomicBool,
    /// The saved index is being read from disk right now.
    ///
    /// The window is up in ~0.95 s and the index is not: 661k entries decompress
    /// and parse in ~2.4 s, so for about two seconds after the launcher is
    /// typeable every query scans an empty list and comes back with only apps
    /// (measured 1.7.38: `index_status` reports `idle`, `count 0`, and a query at
    /// that moment returns 2 hits out of 0 files). "Idle" was a lie in exactly
    /// the window where it mattered, so the load gets its own state.
    pub loading: AtomicBool,
    /// See `shape()`: bumped only when slots move or a slot changes meaning.
    ///
    /// A narrowed search re-uses the previous query's hit list as its candidate
    /// set, which is only sound while those slots still point at the same
    /// entries. Anything that moves or rewrites a slot bumps this; a plain
    /// append does not, because appends never move an existing slot — the new
    /// tail is scanned alongside the cached candidates instead.
    pub shape: AtomicU64,
    /// The lowercased path arena, rebuilt when the slot shape changes.
    ///
    /// Held apart from `store` so the search can keep the entry list on a read
    /// lock and still hand the arena to the workers; a rebuild happens under
    /// the same read lock, from a snapshot that cannot move while it runs.
    arena: RwLock<Option<Arc<PathArena>>>,
}

impl Index {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            store: RwLock::new(Store::default()),
            roots: RwLock::new(Vec::new()),
            last_built: RwLock::new(0),
            scanning: AtomicBool::new(false),
            partial: AtomicBool::new(false),
            rebuilding: AtomicBool::new(false),
            cancel: AtomicBool::new(false),
            scanned: AtomicUsize::new(0),
            current: RwLock::new(String::new()),
            ready: AtomicBool::new(false),
            loading: AtomicBool::new(false),
            shape: AtomicU64::new(0),
            arena: RwLock::new(None),
        })
    }

    /// The path arena for this exact entry list, building it if needed.
    ///
    /// Keyed on the slot shape and the entry count: an append only extends the
    /// arena (new bytes, new offsets), anything that rewrites or moves a slot
    /// rebuilds it. Callers hold the store's read lock, so the entries cannot
    /// change while this runs.
    pub fn arena_for(&self, entries: &[Entry], shape: u64) -> Option<Arc<PathArena>> {
        if entries.is_empty() {
            return None;
        }
        let mut slot = self.arena.write();
        if let Some(a) = slot.as_ref() {
            if a.shape == shape && a.len() == entries.len() {
                return Some(a.clone());
            }
        }
        let built = Arc::new(PathArena::build(entries, shape));
        *slot = Some(built.clone());
        Some(built)
    }

    /// Build the arena ahead of the first keystroke.
    ///
    /// One pass over 659k paths costs ~50 ms; paying it here, on the background
    /// thread that already waits for the index load, keeps it off the query
    /// that a user typed within a second of launch.
    pub fn warm_arena(&self) {
        let store = self.store.read();
        if store.entries.is_empty() {
            return;
        }
        let shape = self.shape();
        if let Some(a) = self.arena_for(&store.entries, shape) {
            crate::debug_log::qs_log(&format!(
                "index: path arena ready: {} dirs, {} KB, {} entries",
                a.dir_count(),
                a.bytes() / 1024,
                a.len()
            ));
        }
    }

    pub fn count(&self) -> usize {
        self.store.read().entries.len()
    }

    /// What this index costs, structure by structure.
    ///
    /// Walks every entry once to add up the two variable-length parts (the path
    /// and the packed name tail); at 684k entries that pass is a few
    /// milliseconds, which is why it can run on the load thread and in a log
    /// line rather than in a debug-only build.
    pub fn cost(&self) -> Cost {
        let store = self.store.read();
        let entries = store.entries.len();
        let capacity = store.entries.capacity();
        let mut path_bytes = 0usize;
        let mut tail_bytes = 0usize;
        for e in store.entries.iter() {
            // `Arc<str>` per path: the reference counts sit in a header in front
            // of the bytes, i.e. 2 × usize the allocation carries beyond `len`.
            path_bytes += e.path.len() + 2 * std::mem::size_of::<usize>();
            // `Box<str>` per tail: one usize of length in front, then the bytes.
            tail_bytes += e.tail.len() + std::mem::size_of::<usize>();
        }
        let map_len = store.by_path.len();
        let map_capacity = store.by_path.capacity();
        let per_bucket = std::mem::size_of::<(u64, u32)>();
        // hashbrown: `per_bucket` bytes per slot plus one control byte, its own
        // alignment, and a group of 16 control bytes at each end.
        let map_bytes = map_capacity * (per_bucket + 1) + 33;
        let (arena_bytes, arena_dirs) = {
            let slot = self.arena.read();
            match slot.as_ref() {
                Some(a) => (a.bytes(), a.dir_count()),
                None => (0, 0),
            }
        };
        Cost {
            entries,
            capacity,
            entry_bytes: capacity * std::mem::size_of::<Entry>(),
            path_bytes,
            tail_bytes,
            map_len,
            map_capacity,
            map_bytes,
            arena_bytes,
            arena_dirs,
        }
    }

    /// Fault the arena's pages back in, and report how many that was.
    ///
    /// The pages are resident when the index loads, but a launcher that sat
    /// unused for a few minutes gets them trimmed by the memory manager, and the
    /// swap-in then landed on the first query — measured on this machine as
    /// 76 ms against 14 ms for the same term right after (K-160). One byte per
    /// 4 KB page is enough to fault every page in, and the returned page count
    /// keeps the pass from being optimised away.
    pub fn touch_arena(&self) -> Option<(usize, u128)> {
        let store = self.store.read();
        if store.entries.is_empty() {
            return None;
        }
        let shape = self.shape();
        let arena = {
            let slot = self.arena.read();
            match slot.as_ref() {
                Some(a) if a.shape == shape && a.len() == store.entries.len() => Some(a.clone()),
                _ => None,
            }
        };
        let arena = arena?;
        let t0 = std::time::Instant::now();
        let pages = arena.touch();
        Some((pages, t0.elapsed().as_millis()))
    }

    /// The slot-shape counter: how often entry *slots* moved, or an existing
    /// slot changed what it holds.
    ///
    /// A plain append is deliberately not counted. The watcher inserts all day
    /// (a screenshot here, a build product there) and every insert would
    /// otherwise invalidate a narrowed search — measured on this machine, four
    /// of six keystrokes fell back to the full walk for exactly that reason.
    /// Appends only ever make the entry list longer, so a candidate list from
    /// before them stays valid and the new tail can simply be scanned too.
    pub fn shape(&self) -> u64 {
        self.shape.load(Ordering::Acquire)
    }

    fn reshaped(&self) {
        self.shape.fetch_add(1, Ordering::Release);
    }

    /// Modification time the index holds for a path, if it knows the path.
    ///
    /// The watcher compares it with the disk: a directory is re-walked when
    /// the index has never seen it *or* when the directory itself changed
    /// since it was indexed. The second half matters because a `Modify` event
    /// fires for the parent whenever anything inside changes — re-walking on
    /// every one of those would turn a build directory into a permanent busy
    /// loop, while ignoring them would keep a subtree the index never finished
    /// (an old cache, a folder that lost events) stale forever.
    pub fn mtime_of(&self, path: &str) -> Option<i64> {
        let store = self.store.read();
        store.slot(path).map(|i| store.entries[i].mtime)
    }

    pub fn replace(&self, entries: Vec<Entry>, roots: Vec<String>) {
        let mut map = HashMap::with_capacity(entries.len());
        for (i, e) in entries.iter().enumerate() {
            map.insert(path_hash(&e.path), i as u32);
        }
        let mut store = self.store.write();
        store.entries = entries;
        store.by_path = map;
        // Bumped while the write lock is held: a reader that takes the read
        // lock must never see the new entry list paired with the old shape
        // value, or it would trust slots that no longer mean anything.
        self.reshaped();
        drop(store);
        *self.roots.write() = roots;
        *self.last_built.write() = chrono::Local::now().timestamp();
        self.ready.store(true, Ordering::Relaxed);
        // A completed walk describes the disks again, so nothing about the
        // index is missing any more.
        self.partial.store(false, Ordering::Relaxed);
    }

    pub fn upsert(&self, entry: Entry) {
        let mut store = self.store.write();
        if let Some(idx) = store.slot(&entry.path) {
            store.entries[idx] = entry;
            // Same slot, different content: a name that did not match before
            // may match now, so a cached candidate list must not be trusted.
            self.reshaped();
        } else {
            store.entries.push(entry);
            let idx = store.entries.len() - 1;
            store.map_slot(idx);
        }
    }

    /// Whether the index holds this exact path.
    ///
    /// Used to skip work for deletions the index never knew about: a file that
    /// was never indexed cannot own indexed children either, because every
    /// directory the walker sees is upserted as an entry of its own.
    pub fn knows(&self, path: &str) -> bool {
        self.store.read().slot(path).is_some()
    }

    /// Remove one path and everything under it.
    pub fn remove_path(&self, path: &str) {
        self.remove_matching(&[path]);
    }

    /// Remove a whole batch of paths (and whatever they contain) with one
    /// write lock.
    ///
    /// This is the shape the watcher needs. A busy folder produces dozens of
    /// deletions per tick, and the old `remove_path` ran `retain` over the
    /// whole index — 1.6 M entries here — plus a full rebuild of the path map
    /// for *each* one. That is hundreds of milliseconds of write lock per
    /// event, several thousand times an hour: the search side then waits
    /// behind the writer and the window looks frozen, while the watcher thread
    /// sits at a full core with no disk traffic at all.
    pub fn remove_paths(&self, paths: &[String]) -> usize {
        let refs: Vec<&str> = paths.iter().map(String::as_str).collect();
        self.remove_matching(&refs)
    }

    fn remove_matching(&self, paths: &[&str]) -> usize {
        if paths.is_empty() {
            return 0;
        }
        let mut store = self.store.write();
        let Store { entries, by_path } = &mut *store;
        // Exact hits and whole trees are both resolved to entry slots first, so
        // the store is compacted once and the path map is patched in place.
        let mut trees: Vec<(&str, String)> = Vec::new();
        let mut doomed: Vec<usize> = Vec::new();
        for p in paths {
            match by_path.get(&path_hash(p)).copied() {
                // A directory notification describes its whole subtree.
                Some(idx) if entries[idx as usize].is_dir && &*entries[idx as usize].path == *p => {
                    trees.push((*p, format!("{}\\", p.trim_end_matches('\\'))));
                }
                // Exact hit: one slot, no scan.
                Some(idx) if &*entries[idx as usize].path == *p => doomed.push(idx as usize),
                // Unknown path (or a hash that points at a different path):
                // nothing indexed, nothing under it.
                _ => {}
            }
        }
        if !trees.is_empty() {
            for (i, e) in entries.iter().enumerate() {
                if trees
                    .iter()
                    .any(|(root, pre)| &*e.path == *root || e.path.starts_with(pre.as_str()))
                {
                    doomed.push(i);
                }
            }
        }
        let removed = drop_slots(entries, by_path, doomed);
        if removed > 0 {
            self.reshaped();
        }
        removed
    }

    /// Swap a directory's whole subtree for a fresh walk of it, in one write
    /// lock. Used after a directory event: the old snapshot goes (its files may
    /// have vanished without a notification of their own) and the new walk is
    /// the only truth.
    pub fn replace_subtree(&self, root: &str, fresh: Vec<Entry>) -> usize {
        let mut store = self.store.write();
        let Store { entries, by_path } = &mut *store;
        let prefix = format!("{}\\", root.trim_end_matches('\\'));
        let mut doomed: Vec<usize> = Vec::new();
        for (i, e) in entries.iter().enumerate() {
            if &*e.path == root || e.path.starts_with(&prefix) {
                doomed.push(i);
            }
        }
        let removed = drop_slots(entries, by_path, doomed);
        entries.reserve(fresh.len());
        for e in fresh {
            entries.push(e);
            let idx = entries.len() - 1;
            by_path.insert(path_hash(&entries[idx].path), idx as u32);
        }
        self.reshaped();
        removed
    }

    pub fn clear(&self) {
        let mut store = self.store.write();
        store.entries.clear();
        store.by_path.clear();
        self.ready.store(false, Ordering::Relaxed);
        // Nothing is left to be a part of: the next walk defines itself.
        self.partial.store(false, Ordering::Relaxed);
        self.reshaped();
    }
}

/// Remove the given entry slots and keep `by_path` truthful **without
/// rebuilding it**.
///
/// A swap-remove moves at most one entry per removed slot, so only that entry's
/// index has to be rewritten. The previous code drained the whole vector and
/// re-hashed every path in the store after each change: on a 2.29-million-entry
/// index one directory event cost seconds of CPU, and the watcher fires dozens
/// per minute — measured as 85% of a core while the app sat idle.
fn drop_slots(
    entries: &mut Vec<Entry>,
    by_path: &mut HashMap<u64, u32>,
    mut slots: Vec<usize>,
) -> usize {
    slots.sort_unstable();
    slots.dedup();
    let removed = slots.len();
    for &i in slots.iter().rev() {
        let last = entries.len() - 1;
        if i > last {
            continue;
        }
        let victim = entries.swap_remove(i);
        by_path.remove(&path_hash(&victim.path));
        if i != last {
            by_path.insert(path_hash(&entries[i].path), i as u32);
        }
    }
    removed
}

/// The index file is compressed: the raw MessagePack payload was over 500 MB
/// for a typical machine, mostly because every entry repeated the same path
/// fragments. Deflate brings that down by roughly 5×.
///
/// v6/v7 wrote one stream (`KST6` + length + payload). v8 writes the same
/// payload cut into independently compressed segments (`KST8`, see
/// [`SEGMENT_ENTRIES`]); the old magic stays readable.
const INDEX_MAGIC: &[u8; 4] = b"KST6";
const INDEX_MAGIC_SEG: &[u8; 4] = b"KST8";
const INDEX_VERSION: u32 = 8;

/// Entries per compressed segment in the v8 file.
///
/// A single deflate stream can only be decoded one byte after another, and
/// decoding the whole index is what made a cold start wait before the first
/// query could see any file: 677k entries took 1.1-1.5 s, read end to end with
/// the inflater and the MessagePack decoder taking turns on one core. Cutting
/// the payload into segments that are compressed and decoded on their own turns
/// that into one segment per core. 64k entries is ~2 MB compressed — long
/// enough that per-segment overhead disappears, short enough that the tail
/// segment of a small index is not mostly waste.
const SEGMENT_ENTRIES: usize = 64 * 1024;

/// Version of the index format this build writes. An index persisted with a
/// different version is stale (different exclusions, different entry layout)
/// and must be rebuilt.
///
/// v7: the pinyin fields are folded to ASCII (`café` → `cafe`), so every entry
/// written by v6 carries a truncated `py`/`pyf` that cannot match ASCII input
/// and has to be rebuilt once.
///
/// v8: the same entry layout, cut into independently compressed segments so a
/// cold start can decode it on every core at once. A v7 file stays readable
/// (one stream) and is rewritten as v8 by the next save, so no update forces a
/// full walk of the disk.
pub const CURRENT_VERSION: u32 = INDEX_VERSION;

/// Borrowed view of what gets written, so saving never clones the index.
///
/// Only the pre-v8 single-stream writer used this shape; keeping it makes the
/// reader that still has to accept those files obvious at a glance.
#[allow(dead_code)]
#[derive(Serialize)]
struct Persist<'a> {
    version: u32,
    roots: &'a [String],
    built_at: i64,
    entries: &'a [Entry],
}

#[derive(Deserialize)]
struct PersistOwned {
    version: u32,
    roots: Vec<String>,
    built_at: i64,
    entries: Vec<Entry>,
}

/// Everything in a v8 file that is not an entry.
#[derive(Serialize)]
struct PersistMeta<'a> {
    version: u32,
    roots: &'a [String],
    built_at: i64,
}

#[derive(Deserialize)]
struct PersistMetaOwned {
    version: u32,
    roots: Vec<String>,
    built_at: i64,
}

/// MessagePack into a level-1 deflate stream, through a large buffer.
///
/// `rmp_serde::encode::write` emits many small writes; feeding each one straight
/// into the compressor pays its per-call block handling for every field of every
/// entry (measured: 9.4 s for 593k entries, with the level itself worth 0.2 s).
fn encode_segment<T: Serialize + ?Sized>(value: &T) -> std::io::Result<Vec<u8>> {
    use flate2::write::DeflateEncoder;
    use flate2::Compression;
    use std::io::Write as _;

    let mut enc = DeflateEncoder::new(Vec::new(), Compression::new(1));
    {
        let mut buf = std::io::BufWriter::with_capacity(256 * 1024, &mut enc);
        rmp_serde::encode::write(&mut buf, value).map_err(std::io::Error::other)?;
        buf.flush()?;
    }
    enc.finish()
}

/// One segment back into a value, or `None` if it is not what it claims to be.
fn decode_segment<T: serde::de::DeserializeOwned>(bytes: &[u8]) -> Option<T> {
    use flate2::read::DeflateDecoder;
    let mut dec = DeflateDecoder::new(bytes);
    rmp_serde::from_read(&mut dec).ok()
}

pub fn save(index: &Index, file: &Path) -> std::io::Result<()> {
    save_segmented(index, file, SEGMENT_ENTRIES)
}

/// Write the index with `segment_entries` entries per compressed segment.
///
/// Split out only so a test can force several segments out of a handful of
/// entries: `save` always uses [`SEGMENT_ENTRIES`], which is what the format is
/// tuned for.
fn save_segmented(index: &Index, file: &Path, segment_entries: usize) -> std::io::Result<()> {
    use rayon::prelude::*;

    // Timed in three phases on purpose. "save took 20 s" on an idle machine is
    // otherwise indistinguishable between waiting for the write lock, encoding,
    // and hitting the disk; only the middle one is this function's own cost.
    //
    // Encoding straight from the store while holding the read lock, segment by
    // segment in parallel: the old code cloned every entry (a 430 MB spike) and
    // built the whole uncompressed payload (220 MB) before compressing it.
    let wait_start = std::time::Instant::now();
    let segment_size = segment_entries.max(1);
    let (segments, count) = {
        let store = index.store.read();
        let lock_wait = wait_start.elapsed();
        let roots = index.roots.read();
        let meta = PersistMeta {
            version: INDEX_VERSION,
            roots: &roots,
            built_at: *index.last_built.read(),
        };
        // Level 1, down from 6 (and from 3): the store is a cache that is read
        // once at startup, so a few megabytes on disk are worth far less than
        // the CPU the higher levels burn every five minutes.
        let encode_start = std::time::Instant::now();
        let meta_bytes = encode_segment(&meta)?;
        let segments: Vec<Vec<u8>> = store
            .entries
            .par_chunks(segment_size)
            .map(encode_segment)
            .collect::<Result<Vec<_>, _>>()?;
        crate::debug_log::qs_log(&format!(
            "index: save phases wait={}ms encode={}ms segments={} (meta {} B) entries={} compressed={}",
            lock_wait.as_millis(),
            encode_start.elapsed().as_millis(),
            segments.len() + 1,
            meta_bytes.len(),
            store.entries.len(),
            meta_bytes.len() + segments.iter().map(|s| s.len()).sum::<usize>(),
        ));
        (Some(meta_bytes).into_iter().chain(segments).collect::<Vec<_>>(), store.entries.len())
    };

    if let Some(parent) = file.parent() {
        std::fs::create_dir_all(parent)?;
    }
    // Header: magic, version as a plain u32 (so `peek_version` never has to
    // decompress anything), segment count, one length per segment.
    let header = 12 + 8 * segments.len();
    let total = header + segments.iter().map(|s| s.len()).sum::<usize>();

    let write_start = std::time::Instant::now();
    let tmp = file.with_extension("tmp");
    {
        use std::io::Write as _;
        let f = std::fs::File::create(&tmp)?;
        let mut w = std::io::BufWriter::with_capacity(1 << 20, f);
        w.write_all(INDEX_MAGIC_SEG)?;
        w.write_all(&INDEX_VERSION.to_le_bytes())?;
        w.write_all(&(segments.len() as u32).to_le_bytes())?;
        for segment in &segments {
            w.write_all(&(segment.len() as u64).to_le_bytes())?;
        }
        for segment in &segments {
            w.write_all(segment)?;
        }
        w.flush()?;
    }
    std::fs::rename(tmp, file)?;
    crate::debug_log::qs_log(&format!(
        "index: save write={}ms bytes={} entries={}",
        write_start.elapsed().as_millis(),
        total,
        count
    ));
    Ok(())
}

/// Read just the format version out of an index file.
///
/// `load` builds the whole entry vector before the caller can find out the
/// version is stale, so an update from an older format used to hold both the
/// old and the new index in memory at the same time. The version is the first
/// field of the payload, so a handful of decompressed bytes is enough — and in
/// the segmented format it is not even compressed.
pub fn peek_version(file: &Path) -> Option<u32> {
    use flate2::read::DeflateDecoder;
    use std::io::Read;

    let bytes = std::fs::read(file).ok()?;
    if bytes.len() >= 8 && &bytes[..4] == INDEX_MAGIC_SEG {
        return Some(u32::from_le_bytes(bytes[4..8].try_into().ok()?));
    }
    if bytes.len() <= 12 || &bytes[..4] != INDEX_MAGIC {
        return None; // Legacy uncompressed file: let `load` deal with it.
    }
    let mut head = [0u8; 16];
    let mut dec = DeflateDecoder::new(&bytes[12..]);
    let n = dec.read(&mut head).ok()?;
    let head = &head[..n];

    // fixarray(4) followed by the version as a MessagePack uint.
    let mut i = 0;
    if *head.get(i)? != 0x94 {
        return None;
    }
    i += 1;
    let (tag, rest) = (head.get(i)?, &head[i + 1..]);
    let (len, rest) = match *tag {
        0xcc => (1, rest),
        0xcd => (2, rest),
        0xce => (4, rest),
        0xcf => (8, rest),
        t if t <= 0x7f => return Some(t as u32),
        _ => return None,
    };
    let mut v: u64 = 0;
    for b in rest.get(..len)? {
        v = (v << 8) | *b as u64;
    }
    u32::try_from(v).ok()
}

/// Decode a v8 file: header, then one segment per core.
///
/// The meta segment is decoded first (it carries the version, which has to be
/// judged before the entries are worth building), then the entry segments are
/// inflated and decoded in parallel — each one is an independent deflate stream
/// and an independent MessagePack array, so nothing is shared between them.
/// Segment order is file order, so the entry order the ranking depends on is
/// preserved exactly.
fn decode_segmented(bytes: &[u8]) -> Option<PersistOwned> {
    use rayon::prelude::*;

    if bytes.len() < 12 {
        return None;
    }
    let version = u32::from_le_bytes(bytes[4..8].try_into().ok()?);
    let segments = u32::from_le_bytes(bytes[8..12].try_into().ok()?) as usize;
    if segments == 0 {
        return None;
    }
    // Lengths first, then the slices they describe: a truncated or edited file
    // must come back as `None`, not as a slice panic.
    let mut offset = 12usize;
    let mut lengths = Vec::with_capacity(segments);
    for _ in 0..segments {
        let end = offset.checked_add(8)?;
        let len = u64::from_le_bytes(bytes.get(offset..end)?.try_into().ok()?);
        lengths.push(usize::try_from(len).ok()?);
        offset = end;
    }
    let mut spans = Vec::with_capacity(segments);
    for len in lengths {
        let end = offset.checked_add(len)?;
        if end > bytes.len() {
            return None;
        }
        spans.push(&bytes[offset..end]);
        offset = end;
    }

    let meta: PersistMetaOwned = decode_segment(spans[0])?;
    if meta.version != version {
        return None;
    }
    let parts: Vec<Vec<Entry>> = spans[1..]
        .par_iter()
        .map(|span| decode_segment::<Vec<Entry>>(span))
        .collect::<Option<Vec<_>>>()?;
    let total: usize = parts.iter().map(|p| p.len()).sum();
    let mut entries = Vec::with_capacity(total);
    for part in parts {
        entries.extend(part);
    }
    Some(PersistOwned {
        version: meta.version,
        roots: meta.roots,
        built_at: meta.built_at,
        entries,
    })
}

/// Load a previously persisted index.
///
/// Returns the format version of the loaded index so the caller can tell a
/// fresh index from one that has to be rebuilt.
pub fn load(index: &Index, file: &Path) -> Option<u32> {
    use flate2::read::DeflateDecoder;

    let read_start = std::time::Instant::now();
    let bytes = std::fs::read(file).ok()?;
    let file_len = bytes.len();
    let read_ms = read_start.elapsed().as_millis();
    let decode_start = std::time::Instant::now();
    let payload = if bytes.len() >= 12 && &bytes[..4] == INDEX_MAGIC_SEG {
        decode_segmented(&bytes)?
    } else if bytes.len() > 12 && &bytes[..4] == INDEX_MAGIC {
        // v6/v7: one stream, decoded while decompressing so the 220 MB
        // uncompressed payload never exists as a buffer of its own.
        let mut dec = DeflateDecoder::new(&bytes[12..]);
        rmp_serde::from_read(&mut dec).ok()?
    } else {
        // Legacy index written before compression was introduced.
        rmp_serde::from_slice::<PersistOwned>(&bytes).ok()?
    };
    let decode_ms = decode_start.elapsed().as_millis();
    // The file buffer is 20 MB and the payload is already its own copy: free it
    // before the path map is built, so the peak does not carry both. `bytes`
    // is the only reference left, so this returns the pages here rather than at
    // the end of the function.
    drop(bytes);
    if payload.version > INDEX_VERSION {
        return None;
    }
    let version = payload.version;
    let roots = payload.roots;
    let built = payload.built_at;
    crate::debug_log::qs_log(&format!(
        "index: load phases read={}ms decode={}ms entries={} bytes={} (boot {}ms)",
        read_ms,
        decode_ms,
        payload.entries.len(),
        file_len,
        crate::debug_log::boot_ms()
    ));
    index.replace(payload.entries, roots);
    *index.last_built.write() = built;
    // Attribution for the next batch that asks "why 280 MB": the parts, then
    // what Windows says the whole process costs, in one line next to the load
    // timings above.
    crate::debug_log::qs_log(&index.cost().log_line());
    Some(version)
}

/// Build a pinyin index for a file name (initials + full syllables), with every
/// accented Latin letter folded down to the ASCII letter it is spelled with.
///
/// The decomposition happens first: `café` comes out as `cafe` plus a combining
/// acute (U+0301), the mark is dropped and the base letter goes in like any
/// other ASCII character. That is what lets plain `cafe` reach the file at all —
/// before, a letter that was neither ASCII nor Chinese was dropped from both
/// fields, so `café.txt` was indexed as `caf.txt` and ASCII input could never
/// hit it while nonsense like `caftxt` could.
pub fn pinyin_fields(name: &str) -> (String, String) {
    use unicode_normalization::UnicodeNormalization;

    let mut initials = String::with_capacity(name.len());
    let mut full = String::with_capacity(name.len() * 2);
    for ch in name.nfd() {
        if is_combining_mark(ch) {
            continue;
        }
        if ch.is_ascii() {
            let l = ch.to_ascii_lowercase();
            initials.push(l);
            full.push(l);
        } else if let Some(p) = ch.to_pinyin() {
            let plain = p.plain();
            if let Some(c) = plain.chars().next() {
                initials.push(c);
            }
            full.push_str(plain);
        } else if let Some(spelled) = latin_spelling(ch) {
            if let Some(c) = spelled.chars().next() {
                initials.push(c);
            }
            full.push_str(spelled);
        }
        // Scripts with no ASCII spelling of their own (Cyrillic, Greek, kana,
        // emoji) still contribute nothing; they are matched by their own
        // characters in `lower`.
    }
    (initials, full)
}

/// Combines a letter with the letter in front of it, so it carries no sound of
/// its own and must not be indexed.
fn is_combining_mark(c: char) -> bool {
    matches!(
        c,
        '\u{0300}'..='\u{036F}' | '\u{1AB0}'..='\u{1AFF}' | '\u{20D0}'..='\u{20FF}' | '\u{FE20}'..='\u{FE2F}'
    )
}

/// Latin letters that keep their shape under NFD, so folding cannot recover them
/// and each one needs its own ASCII spelling. Everything carrying a diacritic
/// (`é`, `ü`, `ñ`, `ő`, `ç`) is decomposed instead and never reaches this table.
///
/// Upper and lower case are both listed: the folding runs before the case is
/// normalised, and an index built over two million names is no place to start
/// allocating a lowercase copy per letter.
fn latin_spelling(c: char) -> Option<&'static str> {
    Some(match c {
        'ß' | 'ẞ' => "ss",
        'æ' | 'Æ' => "ae",
        'œ' | 'Œ' => "oe",
        'þ' | 'Þ' => "th",
        'ð' | 'Ð' | 'đ' | 'Đ' => "d",
        'ø' | 'Ø' => "o",
        'ł' | 'Ł' | 'ŀ' | 'Ŀ' => "l",
        'ħ' | 'Ħ' => "h",
        'ı' => "i",
        'ŋ' | 'Ŋ' => "n",
        'ŧ' | 'Ŧ' => "t",
        'ĸ' => "k",
        'ĳ' | 'Ĳ' => "ij",
        'ŉ' => "n",
        _ => return None,
    })
}

pub fn make_entry(path: &Path) -> Option<Entry> {
    make_entry_with(path, None)
}

/// Whether the walker's "skip hidden" would have passed this entry by.
///
/// The watcher sees a path, not a walker decision, so it has to ask the same
/// question itself — otherwise a dot-folder created at runtime slips into an
/// index that was built with hidden files switched off.
pub(crate) fn is_hidden(meta: &std::fs::Metadata, path: &Path) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
        let _ = path;
        meta.file_attributes() & FILE_ATTRIBUTE_HIDDEN != 0
    }
    #[cfg(not(windows))]
    {
        let _ = meta;
        path.file_name()
            .map(|n| n.to_string_lossy().starts_with('.'))
            .unwrap_or(false)
    }
}

/// Build an index entry. `meta` comes from the walker when available to avoid
/// an extra filesystem round-trip per file.
pub fn make_entry_with(path: &Path, meta: Option<std::fs::Metadata>) -> Option<Entry> {
    let meta = match meta {
        Some(m) => m,
        None => std::fs::symlink_metadata(path).ok()?,
    };
    let is_dir = meta.is_dir();
    let name = path.file_name()?.to_string_lossy().to_string();
    // Only keep a lowercased copy when it actually differs: for the ~48% of
    // names that are already lowercase this would be a duplicate string.
    let lower = name.to_lowercase();
    let lower = if lower == name { None } else { Some(lower) };
    let ext = if is_dir {
        String::new()
    } else {
        path.extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default()
    };
    // Fast path: pure-ASCII names have no pinyin, so the pinyin fields would
    // be byte-identical to `lower`. Storing them anyway tripled the size of
    // the index for the vast majority of files; leaving them empty is
    // equivalent, because a pinyin match on an ASCII name is the very same
    // match as the lowercase one (and the searcher only consults the pinyin
    // fields when the lowercase match failed).
    let (py, pyf) = if name.is_ascii() {
        (String::new(), String::new())
    } else {
        pinyin_fields(&name)
    };
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let path_str = path.to_string_lossy().to_string();
    Some(Entry::new(
        Arc::from(path_str),
        &name,
        lower.as_deref(),
        &ext,
        &py,
        &pyf,
        is_dir,
        if is_dir { 0 } else { meta.len() },
        mtime,
        letter_mask(&[lower.as_deref().unwrap_or(&name), &pyf]),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;

    fn temp(tag: &str) -> TempDir {
        TempDir::new(&format!("kestrel-index-{tag}"))
    }

    fn entry(path: &str) -> Entry {
        make_entry_with(Path::new(path), None).expect("entry")
    }

    /// `dir` is no longer stored; it has to be the same slice the old field
    /// held, or every result subtitle in the UI changes.
    #[test]
    fn slices_the_parent_directory_out_of_the_path() {
        assert_eq!(dir_of(r"C:\Users\x\a\b.txt"), r"C:\Users\x\a");
        assert_eq!(dir_of(r"C:\a.txt"), r"C:");
        assert_eq!(dir_of("a.txt"), "");
        assert_eq!(dir_of(r"\\server\share\f.txt"), r"\\server\share");
    }

    /// The lowercase copy is only kept when it differs from the name, but the
    /// accessor must always hand back something matchable.
    #[test]
    fn keeps_a_lowercase_copy_only_when_it_differs() {
        let dir = temp("lower");
        let plain = dir.join("readme.txt");
        let shouty = dir.join("README.TXT");
        std::fs::write(&plain, b"x").expect("file");
        std::fs::write(&shouty, b"x").expect("file");

        let plain = entry(&plain.to_string_lossy());
        let shouty = entry(&shouty.to_string_lossy());

        assert!(plain.lower_raw().is_none(), "already lowercase, no copy needed");
        assert_eq!(plain.lower(), "readme.txt");
        assert_eq!(shouty.lower_raw(), Some("readme.txt"));
        assert_eq!(shouty.lower(), "readme.txt");

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A name has to be reachable by plain ASCII typing, so an accented letter
    /// must fold onto the letter it is spelled with instead of disappearing.
    #[test]
    fn folds_accented_letters_into_ascii() {
        assert_eq!(
            pinyin_fields("café.txt"),
            ("cafe.txt".to_string(), "cafe.txt".to_string())
        );
        // Precomposed (Windows) and decomposed (macOS) spellings fold the same.
        assert_eq!(pinyin_fields("cafe\u{301}.txt").1, "cafe.txt");
        assert_eq!(pinyin_fields("Übersicht.md").1, "ubersicht.md");
        assert_eq!(pinyin_fields("Łódź.txt").1, "lodz.txt");
        assert_eq!(pinyin_fields("smørrebrød.txt").1, "smorrebrod.txt");
        // Letters that NFD leaves alone get an explicit spelling, in both cases.
        assert_eq!(pinyin_fields("Straße.txt").1, "strasse.txt");
        assert_eq!(pinyin_fields("Œuvre.txt").1, "oeuvre.txt");
        assert_eq!(pinyin_fields("Ærø.txt").1, "aero.txt");
        // An uppercase letter with a mark decomposes like the lowercase one.
        assert_eq!(pinyin_fields("İstanbul.txt").1, "istanbul.txt");
        // Chinese still goes through pinyin, not folding.
        let (initials, full) = pinyin_fields("会议记录.txt");
        assert_eq!(initials, "hyjl.txt");
        assert_eq!(full, "huiyijilu.txt");
    }

    /// Saving used to clone the whole index; loading used to materialise the
    /// uncompressed payload first. Both now stream, so the only thing that can
    /// go wrong is the hand-written wire format — round-trip it in full.
    #[test]
    fn round_trips_through_the_index_file() {
        let dir = temp("roundtrip");
        std::fs::create_dir_all(dir.join("sub")).expect("sub dir");
        std::fs::write(dir.join("Mixed Case.TXT"), b"hello").expect("file");
        std::fs::write(dir.join("plain.md"), b"hi").expect("file");
        std::fs::write(dir.join("中文文件.txt"), b"hi").expect("file");

        let mut entries = vec![
            entry(&dir.join("Mixed Case.TXT").to_string_lossy()),
            entry(&dir.join("plain.md").to_string_lossy()),
            entry(&dir.join("中文文件.txt").to_string_lossy()),
            entry(&dir.join("sub").to_string_lossy()),
        ];
        entries[0].size = 12345;
        entries[0].mtime = 1_700_000_000;

        let index = Index::new();
        index.replace(entries.clone(), vec![dir.to_string_lossy().to_string()]);
        let file = dir.join("index.bin");
        save(&index, &file).expect("save");

        let loaded = Index::new();
        // The version has to be readable without decoding the entries, or a
        // stale index would be built in memory just to be thrown away.
        assert_eq!(peek_version(&file), Some(INDEX_VERSION));
        assert_eq!(load(&loaded, &file), Some(INDEX_VERSION));
        let store = loaded.store.read();
        assert_eq!(store.entries.len(), entries.len());
        assert_eq!(store.by_path.len(), entries.len());

        for (i, (a, b)) in entries.iter().zip(store.entries.iter()).enumerate() {
            assert_eq!(a.path, b.path);
            assert_eq!(a.name(), b.name());
            assert_eq!(a.lower(), b.lower());
            assert_eq!(a.ext(), b.ext());
            assert_eq!(a.is_dir, b.is_dir);
            assert_eq!(a.size, b.size);
            assert_eq!(a.mtime, b.mtime);
            assert_eq!(a.py(), b.py());
            assert_eq!(a.pyf(), b.pyf());
            assert_eq!(a.mask, b.mask);
            assert_eq!(a.dir(), b.dir());
            // The map key is the path's hash; the entry behind the slot is what
            // proves the path, so both halves are checked here.
            assert_eq!(store.by_path.get(&path_hash(&b.path)), Some(&(i as u32)));
            assert_eq!(store.slot(&b.path), Some(i), "slot must find its own path");
        }
        assert_eq!(store.entries[0].size, 12345);
        assert_eq!(store.entries[0].mtime, 1_700_000_000);
        // Non-ASCII names must survive with their pinyin intact.
        let cjk = store
            .entries
            .iter()
            .find(|e| e.name().ends_with("中文文件.txt"))
            .expect("cjk");
        assert!(!cjk.pyf().is_empty(), "pinyin was lost");
        drop(store);

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// v8 cuts the payload into independently compressed segments, so the round
    /// trip has to survive a boundary and keep the order the ranking depends on:
    /// six entries in segments of two is three entry segments plus the meta one.
    #[test]
    fn round_trips_across_segment_boundaries() {
        let dir = temp("segments");
        let mut entries = Vec::new();
        for i in 0..6 {
            let path = dir.join(format!("f{i}.txt"));
            std::fs::write(&path, b"x").expect("file");
            entries.push(entry(&path.to_string_lossy()));
        }
        let index = Index::new();
        index.replace(entries.clone(), vec![dir.to_string_lossy().to_string()]);
        let file = dir.join("index.bin");
        save_segmented(&index, &file, 2).expect("save");

        let bytes = std::fs::read(&file).expect("read");
        assert_eq!(&bytes[..4], INDEX_MAGIC_SEG, "written in the segmented form");
        assert_eq!(
            u32::from_le_bytes(bytes[8..12].try_into().expect("segments")),
            4,
            "three entry segments plus the meta segment"
        );

        let loaded = Index::new();
        assert_eq!(peek_version(&file), Some(INDEX_VERSION));
        assert_eq!(load(&loaded, &file), Some(INDEX_VERSION));
        let store = loaded.store.read();
        let expected: Vec<&str> = entries.iter().map(|e| &*e.path).collect();
        let got: Vec<&str> = store.entries.iter().map(|e| &*e.path).collect();
        assert_eq!(got, expected, "segment order must survive the round trip");
        drop(store);

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A rebuild must be able to replace an existing file in place, and must
    /// not leave a `.tmp` next to it: `load_persisted` now keeps a stale index
    /// until the rebuild lands, so the replace path is the only thing that
    /// retires the old file.
    #[test]
    fn save_replaces_an_existing_index_and_leaves_no_temp() {
        let dir = temp("replace");
        let file = dir.join("index.bin");
        for name in ["a.txt", "b.txt", "c.txt"] {
            std::fs::write(dir.join(name), b"x").expect("file");
        }

        let first = Index::new();
        first.replace(vec![entry(&dir.join("a.txt").to_string_lossy())], vec![]);
        save(&first, &file).expect("first save");

        let second = Index::new();
        second.replace(
            vec![
                entry(&dir.join("b.txt").to_string_lossy()),
                entry(&dir.join("c.txt").to_string_lossy()),
            ],
            vec![],
        );
        save(&second, &file).expect("second save");

        let loaded = Index::new();
        assert_eq!(load(&loaded, &file), Some(INDEX_VERSION));
        assert_eq!(loaded.count(), 2, "the newer index must win");
        assert!(
            !file.with_extension("tmp").exists(),
            "temp file left behind"
        );

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A file from an older format is reported by version only — it must never
    /// be decoded (the entry layout may not match) and must never be deleted
    /// by the reader, or a cancelled rebuild would leave nothing behind.
    #[test]
    fn a_stale_version_is_reported_but_the_file_is_left_alone() {
        use std::io::Write;

        let dir = temp("stale");
        let file = dir.join("index.bin");

        // fixarray(4) + uint32 0 + three nulls standing in for the payload.
        let mut raw = vec![0x94, 0xce, 0, 0, 0, 0, 0xc0, 0xc0, 0xc0];
        raw.shrink_to_fit();
        let mut enc = flate2::write::DeflateEncoder::new(Vec::new(), flate2::Compression::new(6));
        enc.write_all(&raw).expect("encode");
        let compressed = enc.finish().expect("finish");
        let mut out = INDEX_MAGIC.to_vec();
        out.extend_from_slice(&(compressed.len() as u64).to_le_bytes());
        out.extend_from_slice(&compressed);
        std::fs::write(&file, &out).expect("write");

        assert_eq!(peek_version(&file), Some(0));
        assert_eq!(load(&Index::new(), &file), None, "undecodable payload");
        assert!(file.exists(), "the reader must not delete a stale index");

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Upsert must replace in place, and the shared path key has to keep
    /// pointing at the new entry.
    #[test]
    fn upsert_replaces_without_growing_the_store() {
        let dir = temp("upsert");
        let p = dir.join("a.txt");
        std::fs::write(&p, b"1").expect("file");

        let index = Index::new();
        index.replace(vec![entry(&p.to_string_lossy())], vec![]);
        let mut changed = entry(&p.to_string_lossy());
        changed.size = 99;
        index.upsert(changed);

        let store = index.store.read();
        assert_eq!(store.entries.len(), 1);
        assert_eq!(store.entries[0].size, 99);
        assert_eq!(store.by_path.len(), 1);
        drop(store);

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// The watcher deletes in batches now, with one write lock for the lot.
    /// Exact hits vanish, a directory hit takes its children, and a path the
    /// index never had must stay a no-op — including the prefix trap: deleting
    /// `…\a` must not swallow `…\database\f.txt`.
    #[test]
    fn a_batch_removes_files_and_subtrees_without_touching_siblings() {
        let dir = temp("batch");
        let tree = dir.join("tree");
        let deep = tree.join("deep");
        std::fs::create_dir_all(&deep).expect("tree");
        let tree_file = deep.join("x.txt");
        std::fs::write(&tree_file, b"x").expect("tree file");
        let keep_dir = dir.join("database");
        std::fs::create_dir_all(&keep_dir).expect("dir");
        let keep_file = keep_dir.join("f.txt");
        std::fs::write(&keep_file, b"x").expect("keep file");
        let loose = dir.join("a.txt");
        std::fs::write(&loose, b"x").expect("file");

        let index = Index::new();
        for p in [&tree, &tree_file, &keep_file, &loose] {
            index.upsert(entry(&p.to_string_lossy()));
        }
        assert_eq!(index.count(), 4);

        let removed = index.remove_paths(&[
            loose.to_string_lossy().to_string(),
            tree.to_string_lossy().to_string(),
            // Never indexed: must be ignored, not turned into a prefix match.
            dir.join("a").to_string_lossy().to_string(),
        ]);

        assert_eq!(removed, 3, "one file plus a two-entry subtree");
        assert_eq!(index.count(), 1);
        assert!(
            index.knows(&keep_file.to_string_lossy()),
            "deleting …\\a took …\\database\\f.txt with it"
        );
        assert!(!index.knows(&tree_file.to_string_lossy()));
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A directory event swaps the whole snapshot of that directory. Anything
    /// that vanished from disk has to go with the old snapshot, and a sibling
    /// directory must be left exactly as it was.
    #[test]
    fn replacing_a_subtree_drops_what_is_gone() {
        let dir = temp("subtree");
        let tree = dir.join("tree");
        std::fs::create_dir_all(&tree).expect("tree");
        let gone = tree.join("gone.txt");
        std::fs::write(&gone, b"x").expect("file");
        let sibling = dir.join("other.txt");
        std::fs::write(&sibling, b"x").expect("file");

        let index = Index::new();
        index.upsert(entry(&tree.to_string_lossy()));
        index.upsert(entry(&gone.to_string_lossy()));
        index.upsert(entry(&sibling.to_string_lossy()));

        std::fs::remove_file(&gone).expect("remove");
        let fresh = tree.join("fresh.txt");
        std::fs::write(&fresh, b"x").expect("file");

        let removed = index.replace_subtree(
            &tree.to_string_lossy(),
            vec![
                entry(&tree.to_string_lossy()),
                entry(&fresh.to_string_lossy()),
            ],
        );

        assert_eq!(removed, 2, "the directory entry plus the deleted file");
        assert_eq!(index.count(), 3, "sibling plus the fresh pair");
        assert!(index.knows(&fresh.to_string_lossy()));
        assert!(!index.knows(&gone.to_string_lossy()));
        assert!(index.knows(&sibling.to_string_lossy()));
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Every slot in `by_path` must point at the entry that owns that path.
    ///
    /// The map is maintained incrementally now (a swap-remove moves one entry
    /// per removed slot). If those moves leave a stale index behind, lookups
    /// return the wrong entry, `mtime_of` reads a stranger's timestamp and the
    /// watcher walks the wrong trees — a silent corruption the old
    /// rebuild-from-scratch version could not produce, so it is checked here.
    #[test]
    fn the_path_map_points_at_the_right_slot_after_each_change() {
        let dir = temp("map-invariant");
        std::fs::create_dir_all(&dir).expect("dir");
        let index = Index::new();
        for i in 0..24 {
            let p = dir.join(format!("f{i}.txt"));
            std::fs::write(&p, b"x").expect("file");
            index.upsert(entry(&p.to_string_lossy()));
        }
        let tree = dir.join("tree");
        std::fs::create_dir_all(&tree).expect("tree");
        for i in 0..6 {
            let p = tree.join(format!("t{i}.txt"));
            std::fs::write(&p, b"x").expect("file");
            index.upsert(entry(&p.to_string_lossy()));
        }
        index.upsert(entry(&tree.to_string_lossy()));

        let check = |label: &str| {
            let store = index.store.read();
            assert_eq!(
                store.entries.len(),
                store.by_path.len(),
                "{label}: map and vector disagree"
            );
            for (i, e) in store.entries.iter().enumerate() {
                let got = store.by_path.get(&path_hash(&e.path)).copied();
                assert_eq!(
                    got.map(|v| v as usize),
                    Some(i),
                    "{label}: {} points at {got:?}",
                    e.path
                );
                assert_eq!(store.slot(&e.path), Some(i), "{label}: {} lost", e.path);
            }
            drop(store);
        };
        check("after upserts");

        // Swap the tree for two fresh entries: more slots removed than added.
        let fresh = tree.join("new.txt");
        std::fs::write(&fresh, b"x").expect("file");
        index.replace_subtree(
            &tree.to_string_lossy(),
            vec![
                entry(&tree.to_string_lossy()),
                entry(&fresh.to_string_lossy()),
            ],
        );
        check("after subtree swap");

        // Remove a mixed batch: exact hits inside and outside the tree.
        index.remove_paths(&[
            dir.join("f3.txt").to_string_lossy().to_string(),
            dir.join("f17.txt").to_string_lossy().to_string(),
            tree.to_string_lossy().to_string(),
        ]);
        check("after batch removal");
        assert_eq!(index.count(), 24 - 2, "two files and the tree are gone");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// What a real index costs, part by part, next to what Windows says the
    /// process costs. Skipped unless `KESTREL_INDEX` points at an index file,
    /// because 700 entries cannot show a 200 MB bill.
    ///
    /// ```text
    /// $env:KESTREL_INDEX="$env:APPDATA\com.kestrel.launcher\index.bin"
    /// cargo test --lib reports_what_the_index_costs -- --ignored --nocapture
    /// ```
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn reports_what_the_index_costs() {
        let path = match std::env::var("KESTREL_INDEX") {
            Ok(p) => p,
            Err(_) => return,
        };
        let index = Index::new();
        assert!(
            load(&index, Path::new(&path)).is_some(),
            "load failed"
        );
        index.warm_arena();
        let cost = index.cost();
        println!(
            "entries {} (cap {})  struct {} B each = {:.1} MB",
            cost.entries,
            cost.capacity,
            std::mem::size_of::<Entry>(),
            cost.entry_bytes as f64 / 1048576.0
        );
        println!("paths     {:.1} MB", cost.path_bytes as f64 / 1048576.0);
        println!("tails     {:.1} MB", cost.tail_bytes as f64 / 1048576.0);
        println!(
            "by_path   {} (cap {}) {:.1} MB",
            cost.map_len,
            cost.map_capacity,
            cost.map_bytes as f64 / 1048576.0
        );
        println!(
            "arena     {:.1} MB over {} dirs",
            cost.arena_bytes as f64 / 1048576.0,
            cost.arena_dirs
        );
        println!("total     {:.1} MB", cost.total() as f64 / 1048576.0);
        println!("process   {}", crate::mem::private_mb());
    }
}
