//! File index: in-memory store, binary persistence, incremental maintenance.

pub mod reconcile;
pub mod scan;
pub mod watch;

use parking_lot::{Mutex, RwLock};
use pinyin::ToPinyin;
use serde::de::{self, SeqAccess, Visitor};
use serde::ser::SerializeTuple;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use std::collections::{HashMap, HashSet};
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
/// One length byte per field, then that field's bytes; a length byte of
/// [`TAIL_LONG`] means a `u16` length follows it.
///
/// The header used to be a flat `u16` per field: 10 bytes in front of every
/// name, 6.7 MB at 697k entries. One byte is enough for every length below 255
/// and names are far below that, so the common case is 5 bytes and the long
/// case costs 3 instead of 2 — a 3.5 MB saving that the file format never sees,
/// because the tail is rebuilt on every load.
const TAIL_FIELD_HEADER: usize = 1;
/// A length byte that says "the real length is the next `u16`".
const TAIL_LONG: u8 = 255;

/// One indexed file or folder, as a fixed 32 bytes of plain numbers.
///
/// It used to own its strings: a 16-byte `Arc<str>` for the parent directory
/// and a 16-byte `Box<str>` for the packed name tail, 56 B of struct with 684k
/// heap blocks behind it. Both now live in the store — one directory table
/// shared by every sibling, one byte arena for every tail — and an entry holds
/// two positions into them. The strings are read through [`EntryView`], which
/// is a borrow of the store plus a slot: an entry on its own cannot name a
/// directory at all, so a directory id can never be paired with a table it was
/// not handed out by.
///
/// `is_dir` rides in the top bit of `mask`, which only ever uses the low 26
/// bits (one per ASCII letter), and that is what keeps the struct at 32 B
/// instead of 40: `u32 × 4 + u64 + i64`, no padding.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Entry {
    /// Position in [`Store`]'s directory table.
    dir: u32,
    /// Byte offset into [`Store`]'s name arena.
    tail_off: u32,
    /// Length of this entry's packed tail in that arena.
    tail_len: u32,
    /// Bitmap of ASCII letters (bit 0 = 'a') present in name/pinyin — lets the
    /// searcher reject entries with a single AND before any string work.
    /// Bit 31 is `is_dir`.
    pub mask: u32,
    pub size: u64,
    pub mtime: i64,
}

/// Bit 31 of `Entry::mask`: this entry is a directory.
const MASK_DIR: u32 = 1 << 31;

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

/// Pack the five name strings into one blob: each field's length (one byte, or
/// [`TAIL_LONG`] plus a `u16`) immediately followed by that field's bytes.
///
/// This used to build a `Box<str>` per entry; it now writes into the store's
/// arena at the offset the entry was given. Lengths are capped by [`tail_slice`],
/// so the `u16` escape can always hold them.
fn pack_tail(name: &str, lower: Option<&str>, ext: &str, py: &str, pyf: &str) -> Vec<u8> {
    let mut buf = Vec::new();
    pack_tail_into(&mut buf, name, lower, ext, py, pyf);
    buf
}

/// The same packing, straight into the target buffer.
///
/// A load packs 698k tails; returning a `Vec` each time meant 698k allocations
/// that were then copied into the arena and freed, which is most of the 85 ms
/// "share" phase. Writing into the arena directly removes the allocation and the
/// copy without changing a byte of the layout.
fn pack_tail_into(
    buf: &mut Vec<u8>,
    name: &str,
    lower: Option<&str>,
    ext: &str,
    py: &str,
    pyf: &str,
) {
    let fields = [
        (TAIL_NAME, name),
        (TAIL_LOWER, lower.unwrap_or("")),
        (TAIL_EXT, ext),
        (TAIL_PY, py),
        (TAIL_PYF, pyf),
    ];
    buf.reserve(TAIL_FIELDS * TAIL_FIELD_HEADER + name.len() + ext.len() + 16);
    for (_, field) in fields {
        let part = tail_slice(field);
        if part.len() < TAIL_LONG as usize {
            buf.push(part.len() as u8);
        } else {
            buf.push(TAIL_LONG);
            buf.extend_from_slice(&(part.len() as u16).to_le_bytes());
        }
        buf.extend_from_slice(part);
    }
}

/// One field out of a packed tail.
#[inline]
fn tail_field(tail: &[u8], which: usize) -> &str {
    let mut off = 0;
    for k in 0..=which {
        let first = tail[off];
        let len = if first == TAIL_LONG {
            let len = u16::from_le_bytes([tail[off + 1], tail[off + 2]]) as usize;
            off += TAIL_FIELD_HEADER + 2;
            len
        } else {
            off += TAIL_FIELD_HEADER;
            first as usize
        };
        if k == which {
            // SAFETY: the tail was assembled from `&str` byte ranges, so every
            // length in the header ends on a char boundary.
            return unsafe { std::str::from_utf8_unchecked(&tail[off..off + len]) };
        }
        off += len;
    }
    unreachable!("tail_field is only called with which < TAIL_FIELDS")
}

impl Entry {
    /// Whether this entry is a directory (kept in the top bit of `mask`).
    #[inline]
    pub fn is_dir(&self) -> bool {
        self.mask & MASK_DIR != 0
    }

    /// The 26 lowercase-letter bits, with `is_dir` masked off.
    #[inline]
    pub fn letters(&self) -> u32 {
        self.mask & !MASK_DIR
    }
}

/// One entry together with the store that holds its strings.
///
/// This is the only way to read a name, a directory or a path: the pair is
/// always handed out by [`Store`] itself, so an entry can never be read against
/// a table it did not come from, and the table cannot be rebuilt underneath a
/// live borrow. Two references wide and `Copy`, so it costs nothing to pass.
#[derive(Clone, Copy)]
pub struct EntryView<'a> {
    store: &'a Store,
    slot: usize,
    entry: &'a Entry,
}

impl<'a> EntryView<'a> {
    #[inline]
    pub fn entry(&self) -> &'a Entry {
        self.entry
    }

    /// Test-only: the view knows which slot it came from.
    #[allow(dead_code)]
    #[inline]
    pub fn slot(&self) -> usize {
        self.slot
    }

    /// The packed tail this entry owns in the arena.
    #[inline]
    fn tail(&self) -> &'a [u8] {
        self.store.tail_of(self.entry)
    }

    /// The same tail as one string, for tests that compare packed bytes.
    #[allow(dead_code)]
    #[inline]
    pub fn tail_str(&self) -> &'a str {
        // SAFETY: the tail was packed from `&str` slices and never edited.
        unsafe { std::str::from_utf8_unchecked(self.tail()) }
    }

    /// One field out of the packed tail.
    #[inline]
    fn field(&self, which: usize) -> &'a str {
        tail_field(self.tail(), which)
    }

    /// File name as indexed.
    #[inline]
    pub fn name(&self) -> &'a str {
        self.field(TAIL_NAME)
    }

    /// Stored lowercase copy, when the name was not already lowercase.
    #[inline]
    pub fn lower_raw(&self) -> Option<&'a str> {
        let s = self.field(TAIL_LOWER);
        if s.is_empty() {
            None
        } else {
            Some(s)
        }
    }

    #[inline]
    pub fn ext(&self) -> &'a str {
        self.field(TAIL_EXT)
    }

    /// Pinyin initials ("wj" for 文件). Empty for ASCII names.
    #[inline]
    pub fn py(&self) -> &'a str {
        self.field(TAIL_PY)
    }

    /// Full pinyin without separators. Empty for ASCII names.
    #[inline]
    pub fn pyf(&self) -> &'a str {
        self.field(TAIL_PYF)
    }

    /// Lowercased name to match against.
    #[inline]
    pub fn lower(&self) -> &'a str {
        match self.lower_raw() {
            Some(l) => l,
            None => self.name(),
        }
    }

    /// Parent directory as indexed.
    #[inline]
    pub fn dir(&self) -> &'a str {
        self.store.dir_of(self.entry)
    }

    #[inline]
    pub fn is_dir(&self) -> bool {
        self.entry.is_dir()
    }

    /// The whole path, assembled when something outside the scan needs it.
    ///
    /// A hit row, a usage lookup keyed by path, the persisted file: all of them
    /// want one string, none of them run 684k times per keystroke. The scan
    /// itself matches on `dir()` and `name()` separately, which is why this is
    /// a method that allocates rather than a field.
    #[inline]
    pub fn path(&self) -> String {
        compose_path(self.dir(), self.name())
    }
}

/// One entry as a walker hands it over, before the store gives it a home.
///
/// The walk reads a directory at a time, so the `Arc<str>` here is one per
/// directory, shared by every file in it; the store interns it to a `u32` and
/// lets the `Arc` go as it adopts the entry.
#[derive(Clone)]
pub struct PendingEntry {
    dir: Arc<str>,
    tail: Box<str>,
    is_dir: bool,
    size: u64,
    mtime: i64,
    mask: u32,
}

impl PendingEntry {
    /// Build an entry, packing the five name strings into one allocation.
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        dir: Arc<str>,
        name: &str,
        lower: Option<&str>,
        ext: &str,
        py: &str,
        pyf: &str,
        is_dir: bool,
        size: u64,
        mtime: i64,
        mask: u32,
    ) -> PendingEntry {
        // `make_entry_with` already leaves both pinyin fields empty for a
        // pure-ASCII name, where they would be the lowercase name over again;
        // nothing to detect here.
        // SAFETY: every part is a byte range of a `&str` that was cut on a char
        // boundary (`tail_slice`), and concatenating UTF-8 is UTF-8.
        let tail = unsafe { String::from_utf8_unchecked(pack_tail(name, lower, ext, py, pyf)) };
        PendingEntry {
            dir,
            tail: tail.into_boxed_str(),
            is_dir,
            size,
            mtime,
            mask,
        }
    }

    #[inline]
    pub fn dir(&self) -> &str {
        &self.dir
    }

    /// File name as it will be indexed: the first field of the packed tail.
    #[inline]
    pub fn name(&self) -> &str {
        tail_field(self.tail.as_bytes(), TAIL_NAME)
    }

    /// The whole packed tail, for tests that compare one layer with the other.
    #[allow(dead_code)]
    #[inline]
    pub fn tail_str(&self) -> &str {
        &self.tail
    }

    /// The whole path, assembled on demand.
    #[inline]
    pub fn path(&self) -> String {
        compose_path(&self.dir, self.name())
    }

    /// Stored lowercase copy, when the name was not already lowercase.
    #[allow(dead_code)]
    #[inline]
    pub fn lower_raw(&self) -> Option<&str> {
        let s = tail_field(self.tail.as_bytes(), TAIL_LOWER);
        if s.is_empty() {
            None
        } else {
            Some(s)
        }
    }

    /// Lowercased name to match against.
    #[allow(dead_code)]
    #[inline]
    pub fn lower(&self) -> &str {
        self.lower_raw().unwrap_or_else(|| self.name())
    }
}

/// `dir` + `\` + `name`, except at the drive root where the separator is
/// already part of the parent (`C:` + `x.txt`).
#[inline]
pub fn compose_path(dir: &str, name: &str) -> String {
    let mut s = String::with_capacity(dir.len() + name.len() + 1);
    if !dir.is_empty() {
        s.push_str(dir);
        s.push('\\');
    }
    s.push_str(name);
    s
}

/// `C:\a\b\c.txt` -> (`C:\a\b`, `c.txt`); the inverse of [`compose_path`].
#[inline]
pub fn split_path(path: &str) -> (&str, &str) {
    match path.rfind('\\') {
        Some(i) => (&path[..i], &path[i + 1..]),
        None => ("", path),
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

/// One entry as it comes off disk: the same ten fields, still owned strings.
///
/// It cannot decode straight into `Entry` because the directory half has to be
/// interned into a shared `Arc<str>` first, and that table belongs to the load,
/// not to the entry. The intermediate lives for one segment at a time.
struct RawEntry {
    path: String,
    name: String,
    lower: Option<String>,
    ext: String,
    is_dir: bool,
    size: u64,
    mtime: i64,
    py: String,
    pyf: String,
    mask: u32,
}

/// One directory table, append-only, for the life of the store it belongs to.
///
/// A walk groups entries by directory, so this usually hits the same key
/// thousands of times in a row; the last-id shortcut is compared before the map
/// because ~14 of every 15 lookups are byte-for-byte the one just answered.
///
/// There is deliberately no way to rewrite, reorder or drop an entry here: the
/// only mutation is `intern`, which appends. That is what makes a directory id
/// a permanent name for one string — an id handed out when an entry was adopted
/// still means that string for as long as the entry exists, because the two are
/// dropped together and nothing can shift what is in between.
#[derive(Default)]
struct Dirs {
    list: Vec<Box<str>>,
    map: HashMap<Box<str>, u32>,
    /// (id, hash of its bytes) of the last string interned.
    ///
    /// It used to keep a `Box<str>` copy and compare that, which allocated and
    /// freed one box per *call* — 700k of them on a load, since the fast path is
    /// the common one. The id plus the hash answers the same question with no
    /// allocation: compare the hash, then the bytes the table already holds.
    last: Option<(u32, u64)>,
    /// For each directory, the FNV state *after* its bytes and the separator —
    /// i.e. the prefix of every path hash under it.
    ///
    /// A path is hashed as "directory, then backslash, then name", so the
    /// directory half is the same value for every entry in that directory and
    /// only has to be computed once. On a real index that is ~40 of the ~65
    /// bytes per entry, and it is the pack that pays for it.
    seeds: Vec<u64>,
}

impl Dirs {
    /// The FNV state a path hash starts from once the directory is known.
    fn seed_of(dir: &str) -> u64 {
        let mut h = fnv(PATH_HASH_SEED, dir.as_bytes());
        if !dir.is_empty() {
            h = fnv(h, b"\\");
        }
        h
    }

    #[inline]
    fn seed(&self, id: u32) -> u64 {
        self.seeds[id as usize]
    }

    fn intern(&mut self, dir: &str) -> u32 {
        // Any seed will do: this hash is only compared with itself.
        let hash = fnv(0, dir.as_bytes());
        if let Some((id, last_hash)) = self.last {
            if last_hash == hash && &*self.list[id as usize] == dir {
                return id;
            }
        }
        let id = match self.map.get(dir) {
            Some(id) => *id,
            None => {
                let id = self.list.len() as u32;
                self.list.push(Box::from(dir));
                self.map.insert(Box::from(dir), id);
                self.seeds.push(Self::seed_of(dir));
                id
            }
        };
        self.last = Some((id, hash));
        id
    }

    #[inline]
    fn get(&self, id: u32) -> &str {
        &self.list[id as usize]
    }

    fn bytes(&self) -> usize {
        let heads = (self.list.capacity() + self.map.capacity()) * std::mem::size_of::<Box<str>>();
        self.list.iter().map(|d| d.len()).sum::<usize>()
            + heads
            + (self.seeds.capacity() + self.seeds.len()) * std::mem::size_of::<u64>() / 2
    }
}

/// Everything the entries of one batch need: the entries themselves, the
/// directories they name, and the arena their tails are packed into.
///
/// Builders are what the load runs in parallel — one per segment — and what the
/// walk appends to. A [`Store`] is a builder plus the path map; merging builders
/// only has to rebase offsets and renumber directories, both array passes.
#[derive(Default)]
pub(crate) struct Builder {
    entries: Vec<Entry>,
    dirs: Dirs,
    names: Vec<u8>,
}

impl Builder {
    fn push_parts(
        &mut self,
        dir: &str,
        tail: &[u8],
        is_dir: bool,
        size: u64,
        mtime: i64,
        mask: u32,
    ) -> usize {
        let dir_id = self.dirs.intern(dir);
        let tail_off = self.names.len() as u32;
        let tail_len = tail.len() as u32;
        self.names.extend_from_slice(tail);
        let mask = (mask & !MASK_DIR) | if is_dir { MASK_DIR } else { 0 };
        self.entries.push(Entry {
            dir: dir_id,
            tail_off,
            tail_len,
            mask,
            size,
            mtime,
        });
        self.entries.len() - 1
    }

    fn push_pending(&mut self, p: PendingEntry) -> usize {
        self.push_parts(&p.dir, p.tail.as_bytes(), p.is_dir, p.size, p.mtime, p.mask)
    }

    /// One entry straight off disk: the path is split and the five name fields
    /// are packed into the arena, so nothing is allocated per entry.
    fn push_raw<R: RawFields>(&mut self, raw: &R) -> usize {
        let raw = raw.fields();
        let dir = dir_of(raw.path);
        let dir_id = self.dirs.intern(dir);
        let tail_off = self.names.len() as u32;
        pack_tail_into(
            &mut self.names,
            raw.name,
            raw.lower,
            raw.ext,
            raw.py,
            raw.pyf,
        );
        let tail_len = self.names.len() as u32 - tail_off;
        let mask = (raw.mask & !MASK_DIR) | if raw.is_dir { MASK_DIR } else { 0 };
        self.entries.push(Entry {
            dir: dir_id,
            tail_off,
            tail_len,
            mask,
            size: raw.size,
            mtime: raw.mtime,
        });
        self.entries.len() - 1
    }
}




/// One entry as it goes to disk.
///
/// The in-memory entry keeps the directory and the name apart; the file keeps
/// the whole path, exactly as every earlier version wrote it — so an index
/// written by this build is still readable by the last one, and, the point of
/// the exercise, upgrading does not force a walk of the disks. The path is
/// assembled here, once, on the save path.
impl Serialize for EntryView<'_> {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        let mut t = s.serialize_tuple(ENTRY_FIELDS)?;
        let path = self.path();
        t.serialize_element(path.as_str())?;
        t.serialize_element(self.name())?;
        t.serialize_element(&self.lower_raw())?;
        t.serialize_element(self.ext())?;
        t.serialize_element(&self.is_dir())?;
        t.serialize_element(&self.entry().size)?;
        t.serialize_element(&self.entry().mtime)?;
        t.serialize_element(self.py())?;
        t.serialize_element(self.pyf())?;
        t.serialize_element(&self.entry().letters())?;
        t.end()
    }
}
impl<'de> Deserialize<'de> for RawEntry {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct RawVisitor;

        impl<'de> Visitor<'de> for RawVisitor {
            type Value = RawEntry;

            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("an index entry")
            }

            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<RawEntry, A::Error> {
                fn field<'de, A: SeqAccess<'de>, T: Deserialize<'de>>(
                    seq: &mut A,
                    at: usize,
                ) -> Result<T, A::Error> {
                    seq.next_element()?
                        .ok_or_else(|| de::Error::invalid_length(at, &"an index entry"))
                }

                // Each field is decoded straight into its final owned form, so
                // loading never materialises a second copy of the index.
                Ok(RawEntry {
                    path: field(&mut seq, 0)?,
                    name: field(&mut seq, 1)?,
                    lower: field(&mut seq, 2)?,
                    ext: field(&mut seq, 3)?,
                    is_dir: field(&mut seq, 4)?,
                    size: field(&mut seq, 5)?,
                    mtime: field(&mut seq, 6)?,
                    py: field(&mut seq, 7)?,
                    pyf: field(&mut seq, 8)?,
                    mask: field(&mut seq, 9)?,
                })
            }
        }

        d.deserialize_tuple(ENTRY_FIELDS, RawVisitor)
    }
}

/// The same ten fields, borrowed from the MessagePack bytes they came in.
///
/// The v8 file is read as one buffer per segment, and every field of every entry
/// is already in it: decoding `String`s here means ~3.5 M small allocations for
/// 700k entries and measured 130–150 ms of the 200 ms decode — more than the
/// deflate that produces those bytes (56–71 ms). Borrowing turns that into
/// slicing.
///
/// Only valid for the length of the buffer, which is why the load parses and
/// packs one segment inside the same step.
struct RawEntryRef<'a> {
    path: &'a str,
    name: &'a str,
    lower: Option<&'a str>,
    ext: &'a str,
    is_dir: bool,
    size: u64,
    mtime: i64,
    py: &'a str,
    pyf: &'a str,
    mask: u32,
}

impl<'de> Deserialize<'de> for RawEntryRef<'de> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct RawRefVisitor;

        impl<'de> Visitor<'de> for RawRefVisitor {
            type Value = RawEntryRef<'de>;

            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("an index entry")
            }

            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<RawEntryRef<'de>, A::Error> {
                fn field<'de, A: SeqAccess<'de>, T: Deserialize<'de>>(
                    seq: &mut A,
                    at: usize,
                ) -> Result<T, A::Error> {
                    seq.next_element()?
                        .ok_or_else(|| de::Error::invalid_length(at, &"an index entry"))
                }

                Ok(RawEntryRef {
                    path: field(&mut seq, 0)?,
                    name: field(&mut seq, 1)?,
                    lower: field(&mut seq, 2)?,
                    ext: field(&mut seq, 3)?,
                    is_dir: field(&mut seq, 4)?,
                    size: field(&mut seq, 5)?,
                    mtime: field(&mut seq, 6)?,
                    py: field(&mut seq, 7)?,
                    pyf: field(&mut seq, 8)?,
                    mask: field(&mut seq, 9)?,
                })
            }
        }

        d.deserialize_tuple(ENTRY_FIELDS, RawRefVisitor)
    }
}

/// Read one MessagePack string header and hand back the bytes as a slice.
///
/// Only the four string forms the writer can emit are accepted; anything else
/// means the bytes are not the shape this build wrote, and the caller falls back
/// to the Serde reader rather than guessing.
#[inline]
fn mp_str<'a>(buf: &'a [u8], p: &mut usize) -> Option<&'a str> {
    let start = *p;
    let tag = *buf.get(start)?;
    let (len, hdr) = match tag {
        0xa0..=0xbf => ((tag & 0x1f) as usize, 1usize),
        0xd9 => (*buf.get(start + 1)? as usize, 2),
        0xda => (
            u16::from_be_bytes(buf.get(start + 1..start + 3)?.try_into().ok()?) as usize,
            3,
        ),
        0xdb => (
            u32::from_be_bytes(buf.get(start + 1..start + 5)?.try_into().ok()?) as usize,
            5,
        ),
        _ => return None,
    };
    let from = start + hdr;
    let s = std::str::from_utf8(buf.get(from..from.checked_add(len)?)?).ok()?;
    *p = from + len;
    Some(s)
}

#[inline]
fn mp_uint(buf: &[u8], p: &mut usize) -> Option<u64> {
    let tag = *buf.get(*p)?;
    *p += 1;
    Some(match tag {
        0x00..=0x7f => tag as u64,
        0xcc => {
            let v = *buf.get(*p)? as u64;
            *p += 1;
            v
        }
        0xcd => {
            let v = u16::from_be_bytes(buf.get(*p..*p + 2)?.try_into().ok()?);
            *p += 2;
            v as u64
        }
        0xce => {
            let v = u32::from_be_bytes(buf.get(*p..*p + 4)?.try_into().ok()?);
            *p += 4;
            v as u64
        }
        0xcf => {
            let v = u64::from_be_bytes(buf.get(*p..*p + 8)?.try_into().ok()?);
            *p += 8;
            v
        }
        // A non-negative value that the writer chose to encode as a signed int.
        0xd0 => {
            let v = *buf.get(*p)? as i8;
            if v < 0 {
                return None;
            }
            *p += 1;
            v as u64
        }
        0xd1 => {
            let v = i16::from_be_bytes(buf.get(*p..*p + 2)?.try_into().ok()?);
            if v < 0 {
                return None;
            }
            *p += 2;
            v as u64
        }
        0xd2 => {
            let v = i32::from_be_bytes(buf.get(*p..*p + 4)?.try_into().ok()?);
            if v < 0 {
                return None;
            }
            *p += 4;
            v as u64
        }
        0xd3 => {
            let v = i64::from_be_bytes(buf.get(*p..*p + 8)?.try_into().ok()?);
            if v < 0 {
                return None;
            }
            *p += 8;
            v as u64
        }
        _ => return None,
    })
}

#[inline]
fn mp_int(buf: &[u8], p: &mut usize) -> Option<i64> {
    let tag = *buf.get(*p)?;
    if (0xe0..=0xff).contains(&tag) {
        *p += 1;
        return Some((tag as i8) as i64);
    }
    match tag {
        0xd0 => {
            let v = *buf.get(*p + 1)? as i8;
            *p += 2;
            Some(v as i64)
        }
        0xd1 => {
            let v = i16::from_be_bytes(buf.get(*p + 1..*p + 3)?.try_into().ok()?);
            *p += 3;
            Some(v as i64)
        }
        0xd2 => {
            let v = i32::from_be_bytes(buf.get(*p + 1..*p + 5)?.try_into().ok()?);
            *p += 5;
            Some(v as i64)
        }
        0xd3 => {
            let v = i64::from_be_bytes(buf.get(*p + 1..*p + 9)?.try_into().ok()?);
            *p += 9;
            Some(v)
        }
        _ => i64::try_from(mp_uint(buf, p)?).ok(),
    }
}

/// Walk one v8 segment without Serde and without a vector of entries in between.
///
/// Measured, not assumed: with the fields borrowed, the decode was still 40 ms of
/// a 250 ms load, and almost all of it was Serde's per-field machinery — ten
/// `Deserialize` calls per entry, 7 M of them, each going through a visitor and an
/// error type. The bytes are written by this same build, in this same order, with
/// these same MessagePack forms, so a reader that knows the layout can walk them
/// with a cursor and a match: 26–30 ms instead of 42–61 for the same 700k entries.
///
/// The entries go straight to the caller's sink. Collecting them into a
/// `Vec<RawEntryRef>` first costs another ~7.7 MB per segment of allocate-write-
/// free under the copy that fills the builder, for a vector that is read once and
/// in order. The caller gets the same slices either way.
///
/// It is deliberately strict: a form it does not recognize, or bytes left over at
/// the end, return `None` and the caller uses the Serde reader. A segment from a
/// future build therefore still loads, just at the old speed.
fn walk_entries<'a>(buf: &'a [u8], mut sink: impl FnMut(RawEntryRef<'a>)) -> Option<usize> {
    let mut p = 0usize;
    let tag = *buf.get(p)?;
    let n = match tag {
        0x90..=0x9f => {
            p += 1;
            (tag & 0x0f) as usize
        }
        0xdc => {
            let v = u16::from_be_bytes(buf.get(p + 1..p + 3)?.try_into().ok()?) as usize;
            p += 3;
            v
        }
        0xdd => {
            let v = u32::from_be_bytes(buf.get(p + 1..p + 5)?.try_into().ok()?) as usize;
            p += 5;
            v
        }
        _ => return None,
    };
    for _ in 0..n {
        // Every entry is a ten-element tuple, written as a fixarray.
        if *buf.get(p)? != 0x90 + ENTRY_FIELDS as u8 {
            return None;
        }
        p += 1;
        let path = mp_str(buf, &mut p)?;
        let name = mp_str(buf, &mut p)?;
        let lower = if *buf.get(p)? == 0xc0 {
            p += 1;
            None
        } else {
            Some(mp_str(buf, &mut p)?)
        };
        let ext = mp_str(buf, &mut p)?;
        let is_dir = match *buf.get(p)? {
            0xc3 => true,
            0xc2 => false,
            _ => return None,
        };
        p += 1;
        let size = mp_uint(buf, &mut p)?;
        let mtime = mp_int(buf, &mut p)?;
        let py = mp_str(buf, &mut p)?;
        let pyf = mp_str(buf, &mut p)?;
        let mask = u32::try_from(mp_uint(buf, &mut p)?).ok()?;
        sink(RawEntryRef {
            path,
            name,
            lower,
            ext,
            is_dir,
            size,
            mtime,
            py,
            pyf,
            mask,
        });
    }
    // Exactly the whole buffer: a short read or a tail this reader does not know
    // is a mismatch, not something to paper over.
    if p != buf.len() {
        return None;
    }
    Some(n)
}

/// The same walk, collected — for the gauge that A/Bs the two readers, which is
/// the only place that wants the whole segment in hand before packing it.
#[cfg(test)]
fn parse_entries_fast(buf: &[u8]) -> Option<Vec<RawEntryRef<'_>>> {
    let mut out: Vec<RawEntryRef<'_>> = Vec::new();
    walk_entries(buf, |entry| out.push(entry))?;
    Some(out)
}

/// How many entries a segment claims to hold, without decoding any of them.
fn entry_count(buf: &[u8]) -> Option<usize> {
    let tag = *buf.first()?;
    match tag {
        0x90..=0x9f => Some((tag & 0x0f) as usize),
        0xdc => Some(u16::from_be_bytes(buf.get(1..3)?.try_into().ok()?) as usize),
        0xdd => Some(u32::from_be_bytes(buf.get(1..5)?.try_into().ok()?) as usize),
        _ => None,
    }
}

/// What [`Builder::push_raw`] needs from either form of a raw entry.
/// Two forms exist for one reason: the v8 path must not allocate, so its fields
/// are slices of the segment buffer; the v6/v7 path decodes one long stream and
/// keeps its own strings. The packer itself does not care which it got.
trait RawFields {
    fn fields(&self) -> RawView<'_>;
}

/// The ten fields of one entry, seen as slices.
struct RawView<'a> {
    path: &'a str,
    name: &'a str,
    lower: Option<&'a str>,
    ext: &'a str,
    py: &'a str,
    pyf: &'a str,
    is_dir: bool,
    size: u64,
    mtime: i64,
    mask: u32,
}

impl RawFields for RawEntry {
    fn fields(&self) -> RawView<'_> {
        RawView {
            path: &self.path,
            name: &self.name,
            lower: self.lower.as_deref(),
            ext: &self.ext,
            py: &self.py,
            pyf: &self.pyf,
            is_dir: self.is_dir,
            size: self.size,
            mtime: self.mtime,
            mask: self.mask,
        }
    }
}

impl RawFields for RawEntryRef<'_> {
    fn fields(&self) -> RawView<'_> {
        RawView {
            path: self.path,
            name: self.name,
            lower: self.lower,
            ext: self.ext,
            py: self.py,
            pyf: self.pyf,
            is_dir: self.is_dir,
            size: self.size,
            mtime: self.mtime,
            mask: self.mask,
        }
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
    ///
    /// The directory table the store already holds is the one this needs: it is
    /// dense, it names every directory, and every entry carries its id. Building
    /// a second table here cost a `HashMap<&str, _>` lookup per entry — 700k of
    /// them, ~130 ms of a 326 ms load — to re-derive ids that were on disk and
    /// are still in memory. So the ids are kept as they are and only the bytes
    /// are lowercased into the flat table, which is one pass over 7.2 MB.
    pub fn build(store: &Store, shape: u64) -> Self {
        let table = &store.core.dirs;
        let mut dir_offs = Vec::with_capacity(table.list.len() + 1);
        let mut total = 0usize;
        for d in &table.list {
            dir_offs.push(total as u32);
            total += d.len();
        }
        dir_offs.push(total as u32);
        let mut dirs = Vec::with_capacity(total);
        for d in &table.list {
            dirs.extend(d.bytes().map(|b| b.to_ascii_lowercase()));
        }
        let entry_dir: Vec<u32> = store.core.entries.iter().map(|e| e.dir).collect();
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
    pub dir_bytes: usize,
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
        self.entry_bytes + self.dir_bytes + self.tail_bytes + self.map_bytes + self.arena_bytes
    }

    /// One log line: structure bytes first, the process reading second.
    pub fn log_line(&self) -> String {
        let private = crate::mem::private_mb();
        format!(
            "index: cost entries={}/{} entryBytes={:.1}MB dirBytes={:.1}MB tailBytes={:.1}MB map={}/{} {:.1}MB arena={:.1}MB/{}dirs total={:.1}MB private={}",
            self.entries,
            self.capacity,
            self.entry_bytes as f64 / 1048576.0,
            self.dir_bytes as f64 / 1048576.0,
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
    /// Entries, directories and the name arena, in one owner.
    ///
    /// They are one object on purpose: an entry's directory id and tail offset
    /// are only meaningful against this store's table and arena, and the three
    /// are dropped together. Nothing outside this module can build an `Entry`,
    /// and strings are only readable through a [`EntryView`] the store hands
    /// out, so a directory id can never be resolved against a table it did not
    /// come from.
    core: Builder,
    /// Path hash -> entry slot, in a table this code owns.
    ///
    /// The key used to be the `Arc<str>` path itself: 16 bytes of pointer and
    /// length plus the 8-byte slot, 24 bytes a bucket, 21.9 MB at 684k entries.
    /// A 64-bit hash of the same string is 8 bytes, and the slot fits a `u32`
    /// (the index is capped far below 4 G entries), so the same map costs about
    /// 8.4 MB. The path bytes live in the directory table and the arena, so the
    /// map only has to *find* them: every lookup compares the path it found
    /// before returning a slot (`Store::slot`), which is what makes a hash-only
    /// key sound — a collision reads as "not indexed" instead of as the wrong
    /// file.
    pub by_path: PathMap,
}

/// Path hash -> entry slot: open addressing, linear probe, no hashing of its own.
///
/// A `HashMap<u64, u32>` here was 14.9 MB at 693k entries and re-hashed every
/// key through SipHash even though the key already *is* a hash — rebuilding it
/// after a load turned out to be the single biggest piece of a cold start
/// (measured: 190 ms of 575 ms, see `rebuild_map`). This keeps the hash and the
/// slot in two flat arrays, fills to a 0.5 load factor so a probe run is one or
/// two steps, and costs 12 bytes a bucket: 12.0 MB at the same size, and the
/// fill is a serial run of pointer bumps over hashes computed on every core.
///
/// `u32::MAX` marks an empty bucket, so a stored hash of 0 is an ordinary key.
/// Soundness is unchanged: every lookup is verified against the path it found,
/// so a collision reads as "not indexed", never as the wrong file.
#[derive(Default)]
pub struct PathMap {
    keys: Vec<u64>,
    slots: Vec<u32>,
    mask: usize,
    len: usize,
}

/// Empty-bucket marker in [`PathMap::slots`].
const MAP_EMPTY: u32 = u32::MAX;

impl PathMap {
    /// A table sized for `n` entries at a 3/4 load factor.
    ///
    /// Half-load was the first thing tried and it cost more memory than the
    /// `HashMap` it replaced (2^21 buckets at 697k entries, 24.0 MB): the table
    /// is 12 bytes a bucket, so the bucket count is the bill. Three quarters
    /// still probes 1.5 steps on a hit and leaves memory below the old map.
    fn with_entries(n: usize) -> Self {
        let mut buckets = 64usize;
        while buckets * 3 < n.saturating_mul(4) {
            buckets <<= 1;
        }
        PathMap {
            keys: vec![0; buckets],
            slots: vec![MAP_EMPTY; buckets],
            mask: buckets - 1,
            len: 0,
        }
    }

    pub fn len(&self) -> usize {
        self.len
    }

    /// Bucket count, which is what the memory bill is a multiple of.
    pub fn capacity(&self) -> usize {
        self.slots.len()
    }

    pub fn bytes(&self) -> usize {
        self.slots.len() * (std::mem::size_of::<u64>() + std::mem::size_of::<u32>())
    }

    #[inline]
    fn home(&self, hash: u64) -> usize {
        (hash as usize) & self.mask
    }

    pub fn get(&self, hash: u64) -> Option<&u32> {
        if self.slots.is_empty() {
            return None;
        }
        let mut i = self.home(hash);
        for _ in 0..self.slots.len() {
            let slot = self.slots[i];
            if slot == MAP_EMPTY {
                return None;
            }
            if self.keys[i] == hash {
                return Some(&self.slots[i]);
            }
            i = (i + 1) & self.mask;
        }
        None
    }

    /// Point `hash` at `slot`, replacing whatever it pointed at.
    pub fn insert(&mut self, hash: u64, slot: u32) {
        debug_assert_ne!(slot, MAP_EMPTY);
        if self.slots.is_empty() || (self.len + 1) * 4 > self.slots.len() * 3 {
            self.grow();
        }
        self.insert_roomy(hash, slot);
    }

    /// Insert into a table that already has room (and no duplicate to replace).
    fn insert_roomy(&mut self, hash: u64, slot: u32) {
        let mut i = self.home(hash);
        loop {
            match self.slots[i] {
                MAP_EMPTY => {
                    self.keys[i] = hash;
                    self.slots[i] = slot;
                    self.len += 1;
                    return;
                }
                existing if self.keys[i] == hash => {
                    self.slots[i] = slot;
                    debug_assert_ne!(existing, MAP_EMPTY);
                    return;
                }
                _ => i = (i + 1) & self.mask,
            }
        }
    }

    pub fn remove(&mut self, hash: u64) {
        if self.slots.is_empty() {
            return;
        }
        let mut i = self.home(hash);
        for _ in 0..self.slots.len() {
            let slot = self.slots[i];
            if slot == MAP_EMPTY {
                return;
            }
            if self.keys[i] == hash {
                self.clear_cluster(i);
                return;
            }
            i = (i + 1) & self.mask;
        }
    }

    /// Empty bucket `i` and re-seat the rest of its probe run, so no lookup
    /// stops early at the hole this just made.
    ///
    /// An entry sitting at `j` belongs in the hole when its home bucket lies
    /// between the hole and itself — measured *cyclically*, which is why the
    /// distances are taken with a wrap rather than with `<`. If it does not, the
    /// run from the hole to this entry is unbroken and the entry can stay.
    fn clear_cluster(&mut self, i: usize) {
        let mask = self.mask;
        let mut hole = i;
        self.slots[hole] = MAP_EMPTY;
        self.len -= 1;
        let mut j = (hole + 1) & mask;
        loop {
            let slot = self.slots[j];
            if slot == MAP_EMPTY {
                return;
            }
            let hash = self.keys[j];
            let home = self.home(hash);
            let hole_dist = hole.wrapping_sub(home) & mask;
            let entry_dist = j.wrapping_sub(home) & mask;
            if hole_dist < entry_dist {
                self.keys[hole] = hash;
                self.slots[hole] = slot;
                self.slots[j] = MAP_EMPTY;
                hole = j;
            }
            j = (j + 1) & mask;
        }
    }

    fn grow(&mut self) {
        let buckets = if self.slots.is_empty() {
            64
        } else {
            self.slots.len() * 2
        };
        let keys = std::mem::replace(&mut self.keys, vec![0; buckets]);
        let slots = std::mem::replace(&mut self.slots, vec![MAP_EMPTY; buckets]);
        self.mask = buckets - 1;
        self.len = 0;
        for (i, slot) in slots.into_iter().enumerate() {
            if slot != MAP_EMPTY {
                self.insert_roomy(keys[i], slot);
            }
        }
    }
}

/// FNV-1a over the path bytes.
///
/// `std`'s default hasher is seeded per process and would be re-randomised on
/// every save/load, so the map could not be rebuilt from the same keys twice;
/// this one is fixed, allocation-free, and good enough for a table of 684k
/// strings that is verified on read.
#[inline]
fn fnv(mut h: u64, bytes: &[u8]) -> u64 {
    for b in bytes {
        h ^= *b as u64;
        h = h.wrapping_mul(0x0000_0100_0000_01b3);
    }
    h
}

#[inline]
pub fn path_hash(path: &str) -> u64 {
    fnv(PATH_HASH_SEED, path.as_bytes())
}

/// The starting state of every path hash (FNV-1a's 64-bit offset basis).
pub const PATH_HASH_SEED: u64 = 0xcbf2_9ce4_8422_2325;

/// The hash of the entry's *whole* path, computed from the two halves it is
/// stored as — byte for byte the same value [`path_hash`] gives for the
/// assembled string, which is what keeps the map usable from both sides.
#[inline]
pub fn parts_hash(dir: &str, name: &str) -> u64 {
    fnv(Dirs::seed_of(dir), name.as_bytes())
}

/// A store built from one batch of walker entries.
///
/// Tests and the walk both need "these entries, with a map that knows them"
/// without going through a whole `Index`; the directory table and the arena are
/// built by the same code the load and the watcher use.
#[cfg(test)]
pub fn store_from(entries: Vec<PendingEntry>) -> Store {
    let mut store = Store::default();
    store.core.entries.reserve(entries.len());
    for p in entries {
        store.push(p);
    }
    store
}

impl Store {
    #[inline]
    pub fn len(&self) -> usize {
        self.core.entries.len()
    }

    #[inline]
    pub fn is_empty(&self) -> bool {
        self.core.entries.is_empty()
    }

    /// Raw entries, for length and for the numeric fields only.
    ///
    /// Names, directories and paths all come through [`Store::view`]: a bare
    /// `&Entry` cannot reach a string, which is what keeps the arena borrow
    /// and its contents in step.
    #[inline]
    pub fn entries(&self) -> &[Entry] {
        &self.core.entries
    }

    /// The entry at `slot`, with the store that holds its strings.
    #[inline]
    pub fn view(&self, slot: usize) -> EntryView<'_> {
        EntryView {
            store: self,
            slot,
            entry: &self.core.entries[slot],
        }
    }

    /// Every entry in slot order, strings attached.
    pub fn iter(&self) -> impl Iterator<Item = EntryView<'_>> {
        (0..self.core.entries.len()).map(move |i| self.view(i))
    }

    #[inline]
    fn dir_of(&self, e: &Entry) -> &str {
        self.core.dirs.get(e.dir)
    }

    #[inline]
    fn tail_of(&self, e: &Entry) -> &[u8] {
        let off = e.tail_off as usize;
        &self.core.names[off..off + e.tail_len as usize]
    }

    /// The slot holding exactly this path, if the index has it.
    ///
    /// The comparison is what turns "some path hashed to this bucket" into
    /// "this path is indexed": the hash alone is never trusted.
    pub fn slot(&self, path: &str) -> Option<usize> {
        let (dir, name) = split_path(path);
        self.slot_parts(dir, name)
    }

    /// The slot holding this directory and name, if the index has it.
    ///
    /// The entry stores the two halves, so this is the comparison that does not
    /// have to build a path first: every caller that already holds an entry (or
    /// a path it is about to split) comes through here.
    pub fn slot_parts(&self, dir: &str, name: &str) -> Option<usize> {
        let &at = self.by_path.get(parts_hash(dir, name))?;
        let at = at as usize;
        match self.core.entries.get(at) {
            Some(e) if self.dir_of(e) == dir && tail_field(self.tail_of(e), TAIL_NAME) == name => {
                Some(at)
            }
            _ => None,
        }
    }

    /// Points the map at `slot`, which must already hold the entry.
    fn map_slot(&mut self, slot: usize) {
        let hash = self.hash_of_slot(slot);
        self.by_path.insert(hash, slot as u32);
    }

    fn hash_of_slot(&self, slot: usize) -> u64 {
        let e = &self.core.entries[slot];
        let dir = self.core.dirs.get(e.dir);
        let name = tail_field(self.tail_of(e), TAIL_NAME);
        parts_hash(dir, name)
    }

    /// Add one entry and point the map at it; the slot it landed in.
    #[cfg(test)]
    pub fn push(&mut self, p: PendingEntry) -> usize {
        let idx = self.adopt(p);
        self.map_slot(idx);
        idx
    }

    /// Adopt one walker entry: intern its directory, copy its tail into the
    /// arena, and hand back the slot it landed in.
    fn adopt(&mut self, p: PendingEntry) -> usize {
        self.core.push_pending(p)
    }

    /// Merge segment builders built in parallel: rebase tail offsets, renumber
    /// directories, and append.
    ///
    /// Both passes are plain array walks — 684k additions and index loads on
    /// this machine's index is a couple of milliseconds — which is why the
    /// per-entry work happening per segment is worth the merge at the end.
    fn absorb(&mut self, parts: Vec<Builder>, hashes: Vec<Vec<u64>>) -> Vec<u64> {
        let total: usize = parts.iter().map(|b| b.entries.len()).sum();
        self.core.entries.reserve(total);
        // Reserve the arena too, and for the same reason `entries` above is
        // reserved: without it the 36 MB arena grows by doubling, and every
        // doubling copies what is already there — measured 39 ms of a 59 ms
        // merge, i.e. more than the copy it was supposed to pay for.
        let names_total: usize = parts.iter().map(|b| b.names.len()).sum();
        self.core.names.reserve(names_total);
        let started = std::time::Instant::now();
        let mut dirs_ms = 0u128;
        let mut entries_ms = 0u128;
        let mut carried: Vec<u64> = Vec::with_capacity(total);
        for (part, part_hashes) in parts.into_iter().zip(hashes) {
            let Builder {
                entries,
                dirs,
                names,
            } = part;
            if entries.is_empty() {
                continue;
            }
            let base = self.core.names.len() as u32;
            self.core.names.extend_from_slice(&names);
            let t = std::time::Instant::now();
            let mut remap = Vec::with_capacity(dirs.list.len());
            for d in &dirs.list {
                remap.push(self.core.dirs.intern(d));
            }
            dirs_ms += t.elapsed().as_millis();
            // Rebase and renumber on the way into the store instead of in place
            // and then copying: the entry is in this core's cache when it is
            // written, and the merge stops reading the part a second time.
            let t = std::time::Instant::now();
            for mut e in entries {
                e.tail_off += base;
                e.dir = remap[e.dir as usize];
                self.core.entries.push(e);
            }
            entries_ms += t.elapsed().as_millis();
            // Hashes travel with the entries they belong to: the pack phase
            // already had the path in hand, so filling the map does not have to
            // walk 700k arena entries a second time just to hash them.
            carried.extend_from_slice(&part_hashes);
        }
        // Split on purpose: the merge is a copy of 57 MB plus one hash lookup
        // per distinct directory, and the two halves want different fixes.
        crate::debug_log::qs_log(&format!(
            "index: absorb dirs={}ms entries={}ms total={}ms",
            dirs_ms,
            entries_ms,
            started.elapsed().as_millis()
        ));
        carried
    }

    /// Rebuild the path map from the entries; used after a whole-index adopt.
    ///
    /// Two passes on purpose: the hashes are computed on every core (each one
    /// walks a directory id and a name, ~30 ns of FNV), then the table is
    /// filled in one serial run of bucket writes. Filling straight from a
    /// one-thread loop measured 190 ms of a 575 ms cold start — more than the
    /// whole decode — because it mixed hashing, `HashMap` insert machinery and
    /// cache misses on the arena; split this way the same work is a memory-bound
    /// pass, and `PathMap` has no per-insert work of its own.
    fn rebuild_map(&mut self) {
        use rayon::prelude::*;

        let core = &self.core;
        let n = core.entries.len();
        let hashes: Vec<u64> = (0..n)
            .into_par_iter()
            .map(|i| {
                let e = &core.entries[i];
                let dir = core.dirs.get(e.dir);
                let tail = &core.names[e.tail_off as usize..(e.tail_off + e.tail_len) as usize];
                parts_hash(dir, tail_field(tail, TAIL_NAME))
            })
            .collect();
        self.rebuild_map_from(hashes);
    }

    /// Fill the path map from hashes that were already computed, in entry order.
    ///
    /// The load has the path in hand while it packs an entry, so it hands the
    /// hashes over instead of letting this walk the arena again: that second
    /// walk is 700k random reads over 36 MB, and it was ~10 ms of the boot.
    fn rebuild_map_from(&mut self, hashes: Vec<u64>) {
        debug_assert_eq!(hashes.len(), self.core.entries.len());
        let mut map = PathMap::with_entries(hashes.len());
        for (i, hash) in hashes.into_iter().enumerate() {
            map.insert(hash, i as u32);
        }
        self.by_path = map;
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
    /// A sweep is running: every known directory is being asked "are you still
    /// there", and whatever is gone is dropped.
    ///
    /// It takes `scanning` for mutual exclusion, because a sweep that dropped a
    /// directory while a walk was re-reading it would be two writers on one
    /// subtree. It must not *read* as scanning though: the index it walks is
    /// whole and answers every query, and on this machine the pass costs 15 s
    /// at every start, so reporting it would put "核对中" in the footer of a
    /// launcher that was just opened.
    pub sweeping: AtomicBool,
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
    /// Paths that changed since the index file (and its delta) were written.
    ///
    /// The save used to re-encode and rewrite the whole file every quiet
    /// window — 16.6 MB and 405 ms for a change of a few dozen entries. This
    /// set is what makes the rewrite proportional to the change: each path is
    /// recorded once, its *current* state is read out of the store when the
    /// delta is written, so a path touched four times leaves one record.
    ///
    /// It records paths, not segments, on purpose: a segment is 64k entries
    /// (~1.5 MB compressed), so segment granularity would re-encode megabytes
    /// for one file. `full` is the escape hatch — a rebuild or a change set
    /// too large to describe cheaply falls back to writing the whole file.
    touched: Mutex<Touched>,
    /// (file length, entry count) of the base file this store belongs to.
    ///
    /// A delta says "the file *that* long with *that many* entries now looks
    /// like this". Both halves are needed: the length alone collides (the same
    /// index saved twice), and the count alone is not even the current count —
    /// it is the base's. Set by `load` and by every full write through
    /// `persist`; `None` means there is no base to be a delta of.
    base_mark: Mutex<Option<(u64, u64)>>,
}

/// The change set waiting to be written: see [`Index::touched`].
#[derive(Default)]
struct Touched {
    paths: HashSet<String>,
    /// The whole file has to be written: a rebuild replaced the store, the
    /// index was cleared, or the change set outgrew [`DELTA_MAX_PATHS`].
    full: bool,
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
            sweeping: AtomicBool::new(false),
            cancel: AtomicBool::new(false),
            scanned: AtomicUsize::new(0),
            current: RwLock::new(String::new()),
            ready: AtomicBool::new(false),
            loading: AtomicBool::new(false),
            shape: AtomicU64::new(0),
            arena: RwLock::new(None),
            touched: Mutex::new(Touched::default()),
            base_mark: Mutex::new(None),
        })
    }

    /// Record which file on disk this store is a snapshot of, and with how
    /// many entries — the two locks a delta is checked against.
    pub fn set_base_mark(&self, len: u64, count: u64) {
        *self.base_mark.lock() = Some((len, count));
    }

    /// The base file this store belongs to, if there is one.
    fn base_mark(&self) -> Option<(u64, u64)> {
        *self.base_mark.lock()
    }

    /// Remember that this path changed, for the next delta write.
    ///
    /// Past [`DELTA_MAX_PATHS`] the change set stops being a cheap description
    /// of the change and becomes a second copy of it, so the whole file is
    /// written instead — the set is dropped rather than kept at that size.
    fn note_touched(&self, path: &str) {
        if path.is_empty() {
            return;
        }
        let mut t = self.touched.lock();
        if t.full {
            return;
        }
        if t.paths.len() >= DELTA_MAX_PATHS {
            t.full = true;
            t.paths.clear();
            return;
        }
        t.paths.insert(path.to_string());
    }

    /// The next write must be the whole file, whatever else is pending.
    pub fn mark_full(&self) {
        let mut t = self.touched.lock();
        t.full = true;
        t.paths.clear();
    }

    /// Take the pending change set, leaving nothing behind.
    fn take_touched(&self) -> Touched {
        std::mem::take(&mut *self.touched.lock())
    }

    /// The path arena for this exact entry list, building it if needed.
    ///
    /// Keyed on the slot shape and the entry count: an append only extends the
    /// arena (new bytes, new offsets), anything that rewrites or moves a slot
    /// rebuilds it. Callers hold the store's read lock, so the entries cannot
    /// change while this runs.
    pub fn arena_for(&self, store: &Store, shape: u64) -> Option<Arc<PathArena>> {
        if store.is_empty() {
            return None;
        }
        let mut slot = self.arena.write();
        if let Some(a) = slot.as_ref() {
            if a.shape == shape && a.len() == store.len() {
                return Some(a.clone());
            }
        }
        let built = Arc::new(PathArena::build(store, shape));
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
        if store.is_empty() {
            return;
        }
        let shape = self.shape();
        if let Some(a) = self.arena_for(&store, shape) {
            crate::debug_log::qs_log(&format!(
                "index: path arena ready: {} dirs, {} KB, {} entries",
                a.dir_count(),
                a.bytes() / 1024,
                a.len()
            ));
        }
    }

    pub fn count(&self) -> usize {
        self.store.read().len()
    }

    /// What this index costs, structure by structure.
    ///
    /// Every part is now a capacity of one buffer, so this is four reads rather
    /// than a walk over 684k entries: the entries are a flat `Vec` of 32-byte
    /// structs, the directories one table, the tails one arena.
    pub fn cost(&self) -> Cost {
        let store = self.store.read();
        let map_len = store.by_path.len();
        let map_capacity = store.by_path.capacity();
        // Two flat arrays, no control bytes and no per-slot padding.
        let map_bytes = store.by_path.bytes();
        let (arena_bytes, arena_dirs) = {
            let slot = self.arena.read();
            match slot.as_ref() {
                Some(a) => (a.bytes(), a.dir_count()),
                None => (0, 0),
            }
        };
        Cost {
            entries: store.len(),
            capacity: store.core.entries.capacity(),
            entry_bytes: store.core.entries.capacity() * std::mem::size_of::<Entry>(),
            dir_bytes: store.core.dirs.bytes(),
            tail_bytes: store.core.names.capacity(),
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
        if store.is_empty() {
            return None;
        }
        let shape = self.shape();
        let arena = {
            let slot = self.arena.read();
            match slot.as_ref() {
                Some(a) if a.shape == shape && a.len() == store.len() => Some(a.clone()),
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
        let at = store.slot(path)?;
        Some(store.view(at).entry().mtime)
    }

    /// Adopt the segment builders the load produced, in one write lock.
    ///
    /// The directory tables of all segments are merged into one here, and only
    /// here: the merge is the single place where a local directory id becomes a
    /// global one, which is why no entry can be read between the two.
    pub fn adopt_parts(&self, parts: Vec<Builder>, hashes: Vec<Vec<u64>>, roots: Vec<String>) {
        let mut store = self.store.write();
        let started = std::time::Instant::now();
        store.core = Builder::default();
        let carried = store.absorb(parts, hashes);
        let absorbed = started.elapsed().as_millis();
        let filling = std::time::Instant::now();
        store.rebuild_map_from(carried);
        let mapped = filling.elapsed().as_millis();
        crate::debug_log::qs_log(&format!(
            "index: adopt absorb={absorbed}ms map={mapped}ms entries={}",
            store.len()
        ));
        self.reshaped();
        drop(store);
        *self.roots.write() = roots;
        *self.last_built.write() = chrono::Local::now().timestamp();
        self.ready.store(true, Ordering::Relaxed);
        self.partial.store(false, Ordering::Relaxed);
    }

    /// Swap the whole index for a freshly walked one.
    pub fn replace(&self, pending: Vec<PendingEntry>, roots: Vec<String>) {
        let mut core = Builder::default();
        core.entries.reserve(pending.len());
        for p in pending {
            core.push_pending(p);
        }
        let mut store = self.store.write();
        store.core = core;
        store.rebuild_map();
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
        // A whole new entry list cannot be described as a delta against the
        // file on disk: every slot may have moved.
        self.mark_full();
    }

    /// Add one entry, or replace the one already at that directory and name.
    pub fn upsert(&self, pending: PendingEntry) {
        self.upsert_inner(pending, true)
    }

    /// [`Index::upsert`], with the delta bookkeeping optional.
    ///
    /// Replaying a delta at startup goes through the same path but must not
    /// record anything: the paths it writes are the ones the delta already
    /// describes, so noting them would put them straight back in the next
    /// delta, and every start would rewrite what it just read.
    fn upsert_inner(&self, pending: PendingEntry, note: bool) {
        let touched_path = if note { Some(pending.path()) } else { None };
        {
            let mut store = self.store.write();
        // Resolve before moving: the two halves are borrowed from `pending`,
        // and the borrows end with this expression.
        let known = {
            let (dir, name) = (pending.dir(), pending.name());
            store.slot_parts(dir, name)
        };
        match known {
            Some(idx) => {
                // The replacement's strings are appended like any other; the old
                // bytes stay in the arena as dead weight, because an entry that
                // still points at them may be mid-search on another thread and
                // the arena is never compacted under a live borrow.
                let fresh = store.core.push_pending(pending);
                store.core.entries.swap(idx, fresh);
                store.core.entries.pop();
                store.map_slot(idx);
                // Same slot, different content: a name that did not match before
                // may match now, so a cached candidate list must not be trusted.
                self.reshaped();
            }
            None => {
                let idx = store.adopt(pending);
                store.map_slot(idx);
            }
        }
        }
        if let Some(p) = touched_path {
            self.note_touched(&p);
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
        self.remove_matching_inner(paths, true)
    }

    /// [`Index::remove_matching`], with the delta bookkeeping optional — the
    /// same reason as [`Index::upsert_inner`]: replaying a delta must not put
    /// the paths it just replayed back into the next one.
    fn remove_matching_inner(&self, paths: &[&str], note: bool) -> usize {
        if paths.is_empty() {
            return 0;
        }
        // Noted before the removal runs, and for every path the caller named:
        // the delta describes a removal by path, so a path that was never
        // indexed still has to be in it — otherwise replaying would keep an
        // entry the live index no longer has.
        if note {
            for p in paths {
                self.note_touched(p);
            }
        }
        let mut store = self.store.write();
        // Exact hits and whole trees are both resolved to entry slots first, so
        // the store is compacted once and the path map is patched in place.
        let mut trees: Vec<(&str, String)> = Vec::new();
        let mut doomed: Vec<usize> = Vec::new();
        for p in paths {
            let (dir, name) = split_path(p);
            // `slot_parts` compares the two halves before it answers, so a hash
            // that points at a different path reads as "not indexed".
            let Some(idx) = store.slot_parts(dir, name) else {
                continue;
            };
            // A directory notification describes its whole subtree.
            if store.view(idx).is_dir() {
                trees.push((p, format!("{}\\", p.trim_end_matches('\\'))));
            }
            doomed.push(idx);
        }
        if !trees.is_empty() {
            // A child of the tree has the tree root *as its directory*, and a
            // descendant's directory starts with `root\` — so the whole subtree
            // is one comparison per entry against the shared directory string,
            // with no path ever assembled.
            for i in 0..store.len() {
                let dir = store.view(i).dir();
                if trees
                    .iter()
                    .any(|(root, pre)| dir == *root || dir.starts_with(pre.as_str()))
                {
                    doomed.push(i);
                }
            }
        }
        // A subtree that a delta segment cannot hold is written as a whole file
        // instead, and that has to be said out loud: naming the root alone
        // would leave the replay of a big deletion to the base file's own tree
        // expansion, which is exactly the dependence this change removes.
        let described = doomed.len() <= DELTA_MAX_PATHS;
        let mut named: Vec<String> = if note && described {
            doomed.iter().map(|&i| store.view(i).path()).collect()
        } else {
            Vec::new()
        };
        let removed = drop_slots(&mut store, doomed);
        if removed > 0 {
            self.reshaped();
        }
        drop(store);
        if note && !described {
            self.mark_full();
        }
        named.sort_unstable();
        named.dedup();
        for p in named {
            self.note_touched(&p);
        }
        removed
    }

    /// Swap a directory's whole subtree for a fresh walk of it, in one write
    /// lock. Used after a directory event: the old snapshot goes (its files may
    /// have vanished without a notification of their own) and the new walk is
    /// the only truth.
    pub fn replace_subtree(&self, root: &str, fresh: Vec<PendingEntry>) -> usize {
        let mut store = self.store.write();
        let root = root.trim_end_matches('\\');
        let prefix = format!("{}\\", root);
        let mut doomed: Vec<usize> = Vec::new();
        // The root itself is a child of *its* parent, so the prefix scan below
        // cannot find it; the map can.
        let (root_dir, root_name) = split_path(root);
        if let Some(idx) = store.slot_parts(root_dir, root_name) {
            doomed.push(idx);
        }
        for i in 0..store.len() {
            let dir = store.view(i).dir();
            if dir == root || dir.starts_with(&prefix) {
                doomed.push(i);
            }
        }
        let described = doomed.len() <= DELTA_MAX_PATHS;
        let mut gone: Vec<String> = if described {
            let mut v: Vec<String> = doomed.iter().map(|&i| store.view(i).path()).collect();
            v.sort_unstable();
            v.dedup();
            v
        } else {
            Vec::new()
        };
        let removed = drop_slots(&mut store, doomed);
        store.core.entries.reserve(fresh.len());
        // The fresh walk goes in through the store directly, so the delta has
        // to be told about both halves itself: every path the old subtree held
        // and every path the new walk brought. Naming the old entries instead of
        // just the root keeps the record self-describing — a replay against a
        // base that no longer has the root as a directory would otherwise keep
        // the whole old subtree.
        let mut added: Vec<String> = Vec::with_capacity(fresh.len());
        for p in fresh {
            added.push(p.path());
            let idx = store.adopt(p);
            store.map_slot(idx);
        }
        self.reshaped();
        drop(store);
        if !described {
            self.mark_full();
        }
        gone.push(root.to_string());
        gone.extend(added);
        for p in &gone {
            self.note_touched(p);
        }
        removed
    }

    pub fn clear(&self) {
        let mut store = self.store.write();
        // Entries, directories and tails are one generation: dropping the core
        // drops all three, so no id outlives the table it was handed out by.
        *store = Store::default();
        self.ready.store(false, Ordering::Relaxed);
        // Nothing is left to be a part of: the next walk defines itself.
        self.partial.store(false, Ordering::Relaxed);
        self.reshaped();
        // An emptied index cannot be described as a change against the old
        // file — dropping the entries is exactly what a delta must not try to
        // say path by path.
        drop(store);
        self.mark_full();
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
fn drop_slots(store: &mut Store, mut slots: Vec<usize>) -> usize {
    slots.sort_unstable();
    slots.dedup();
    let removed = slots.len();
    for &i in slots.iter().rev() {
        let last = store.len() - 1;
        if i > last {
            continue;
        }
        // The victim's key is read *before* the swap, because after it the slot
        // holds a different entry. Keys are hashes of the two halves the entry
        // itself stores, so no path has to be assembled to remove one.
        let victim = store.hash_of_slot(i);
        store.core.entries.swap_remove(i);
        if store.by_path.get(victim).copied() == Some(i as u32) {
            store.by_path.remove(victim);
        }
        if i != last {
            let moved = store.hash_of_slot(i);
            store.by_path.insert(moved, i as u32);
        }
        // The directory table keeps its ids: entries that stay keep pointing at
        // the same directory, which is what lets a subtree removal run while
        // another thread is mid-search on the remaining entries.
        let _ = &store.core.dirs;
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
    entries: &'a [EntryView<'a>],
}

#[derive(Deserialize)]
struct PersistLegacy {
    version: u32,
    roots: Vec<String>,
    built_at: i64,
    entries: Vec<RawEntry>,
}

/// A decoded index file, before anything is packed into a [`Builder`].
///
/// Two shapes, because the two formats want different things. A v8 file is a
/// meta segment plus entry segments, each its own deflate stream; the segments
/// are handed on as byte ranges of the file and inflated by the same worker that
/// parses and packs them, so the ~124 MB of expanded bytes never exists as a
/// collection and never crosses a phase boundary. A v6/v7 file is one
/// MessagePack struct holding everything, which cannot be sliced apart without a
/// second copy, so it still decodes into owned entries.
enum SegmentsOwned {
    Spans {
        version: u32,
        roots: Vec<String>,
        built_at: i64,
        ranges: Vec<(usize, usize)>,
    },
    Owned {
        version: u32,
        roots: Vec<String>,
        built_at: i64,
        parts: Vec<Vec<RawEntry>>,
    },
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

/// Deflate level the index is written at.
///
/// Level 1 was chosen when saving meant paying for the CPU on the notification
/// path, and it cost 2.2 MB on the file (22.8 vs 20.6 MB at level 6). Two
/// things changed since: the segments are encoded in parallel (six cores here),
/// and inflate now runs on `zlib-rs`. Level 6 puts the file back to ~20.6 MB;
/// the encode cost is measured by `reports_what_a_save_costs_at_each_level`.
const SAVE_LEVEL: u32 = 6;

/// MessagePack into a deflate stream at `level`, through a large buffer.
///
/// `rmp_serde::encode::write` emits many small writes; feeding each one straight
/// into the compressor pays its per-call block handling for every field of every
/// entry (measured: 9.4 s for 593k entries, with the level itself worth 0.2 s).
fn encode_segment_at<T: Serialize + ?Sized>(level: u32, value: &T) -> std::io::Result<Vec<u8>> {
    use flate2::write::DeflateEncoder;
    use flate2::Compression;
    use std::io::Write as _;

    let mut enc = DeflateEncoder::new(Vec::new(), Compression::new(level));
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
    save_segmented_at(index, file, segment_entries, SAVE_LEVEL)
}

/// [`save_segmented`] with the deflate level spelled out, so the probe can walk
/// the levels over the real index and report bytes against encode time.
fn save_segmented_at(
    index: &Index,
    file: &Path,
    segment_entries: usize,
    level: u32,
) -> std::io::Result<()> {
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
        // Level 6 since batch AL: the store is a cache that is read once at
        // startup, the segments compress in parallel, and the level is worth
        // 2.2 MB on the file. See [`SAVE_LEVEL`].
        let encode_start = std::time::Instant::now();
        let meta_bytes = encode_segment_at(level, &meta)?;
        let segments: Vec<Vec<u8>> = store
            .entries()
            .par_chunks(segment_size)
            .enumerate()
            .map(|(n, chunk)| {
                // A view of the chunk as it goes to disk: the entry and the
                // store that owns its strings, no copies, and the path composed
                // inside each `serialize`.
                let base = n * segment_size;
                let view: Vec<EntryView> =
                    (0..chunk.len()).map(|i| store.view(base + i)).collect();
                encode_segment_at(level, &view)
            })
            .collect::<Result<Vec<_>, _>>()?;
        crate::debug_log::qs_log(&format!(
            "index: save phases wait={}ms encode={}ms segments={} (meta {} B) entries={} compressed={}",
            lock_wait.as_millis(),
            encode_start.elapsed().as_millis(),
            segments.len() + 1,
            meta_bytes.len(),
            store.len(),
            meta_bytes.len() + segments.iter().map(|s| s.len()).sum::<usize>(),
        ));
        (Some(meta_bytes).into_iter().chain(segments).collect::<Vec<_>>(), store.len())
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

/// Paths one delta segment may describe before the whole file is written.
///
/// A segment is one quiet window, resolved against the store when it is
/// written, so this is the size of a *window*, not of the accumulated change
/// set: an hour of folder churn no longer turns every save back into a full
/// rewrite, it just appends more segments.
const DELTA_MAX_PATHS: usize = 4_000;

/// Segments one delta file may hold before it is compacted into the base.
///
/// 96 segments of a few kilobytes each is a few hundred kilobytes beside a
/// 16.6 MB base — cheap enough to keep, small enough that the replay at startup
/// stays a handful of milliseconds.
const DELTA_MAX_SEGMENTS: usize = 96;

/// Bytes one delta file may grow to before it is compacted into the base.
const DELTA_MAX_BYTES: u64 = 1_500_000;

/// Records the whole delta may hold before it is compacted into the base.
///
/// This is the one that protects the *reader*: replaying costs about 17 µs per
/// record (the entry is re-encoded field by field), so a delta that grew to
/// tens of thousands of paths would hand the boot a hundred milliseconds it did
/// not have. 1,500 records keeps the replay under ~25 ms, and a window busier
/// than that is cheaper to fold into the base file anyway.
const DELTA_MAX_RECORDS: u64 = 1_500;

/// `KDLT`: the change file that sits next to the index base file.
const DELTA_MAGIC: &[u8; 4] = b"KDLT";
/// Version 3: an append log of segments, with the record count in the header so
/// the writer can decide to fold into the base without decoding a byte.
const DELTA_VERSION: u32 = 3;
/// magic + version + base length + base count + records described.
const DELTA_HEADER: usize = 4 + 4 + 8 + 8 + 8;
/// One segment: the two section lengths, then the sections themselves.
const SEGMENT_HEADER: usize = 8 + 8;

/// What a save actually did.
#[derive(Debug, PartialEq, Eq)]
pub enum Persisted {
    /// Nothing had changed since the last write; no file was touched.
    Nothing,
    /// Only the changes were written, next to an untouched base file.
    Delta {
        bytes: u64,
        upserts: usize,
        removals: usize,
        segments: usize,
    },
    /// The whole index file was written and the delta dropped.
    Full { bytes: u64 },
}

/// Write what changed since the last write: a delta when that is cheap to
/// describe, the whole file when it is not.
///
/// This is the fix for a save that was proportional to the index instead of to
/// the change: 16.6 MB and 405 ms of encoding every five quiet minutes, for a
/// store that usually moves a few hundred entries. One window appends one
/// segment — only the paths that changed in that window, resolved against the
/// store when it is written, so a segment never has to be reconciled with the
/// ones before it. Replaying them in order lands on the same index as writing
/// the whole file.
pub fn persist(index: &Index, base: &Path, delta: &Path) -> std::io::Result<Persisted> {
    let touched = index.take_touched();
    if !touched.full {
        if touched.paths.is_empty() {
            return Ok(Persisted::Nothing);
        }
        match write_delta(index, base, delta, &touched.paths) {
            Ok(Some(done)) => return Ok(done),
            // The base on disk is not the one this store came from, or the
            // delta has grown past what appending can justify: fall through to
            // the whole file, which subsumes both.
            Ok(None) => {}
            Err(e) => return Err(e),
        }
    }
    save(index, base)?;
    let bytes = std::fs::metadata(base).map(|m| m.len()).unwrap_or(0);
    index.set_base_mark(bytes, index.count() as u64);
    let _ = std::fs::remove_file(delta);
    Ok(Persisted::Full { bytes })
}

/// One segment's two byte ranges inside the delta file.
type SegmentRanges = (std::ops::Range<usize>, std::ops::Range<usize>);

/// Every segment the file holds, plus how far into it the reader can trust, and
/// how many records the whole file describes.
type DeltaLayout = (Vec<SegmentRanges>, usize, u64);

/// Where each section of each segment sits in a delta file, after checking that
/// the file belongs to the base it was found next to. The second half of the
/// pair is how far the file is readable: a segment whose lengths run past the
/// end of the file is a torn tail, and everything after it is not part of the
/// delta.
///
/// Only the lengths are read: the sections stay on disk until something needs
/// them, which is what lets the compactor ask "how big has this grown" without
/// inflating a single byte.
fn delta_layout(bytes: &[u8], base_len: u64, count: u64) -> Option<DeltaLayout> {
    if bytes.len() < DELTA_HEADER || &bytes[..4] != DELTA_MAGIC {
        return None;
    }
    let version = u32::from_le_bytes(bytes[4..8].try_into().ok()?);
    if version != DELTA_VERSION {
        return None;
    }
    let stored_len = u64::from_le_bytes(bytes[8..16].try_into().ok()?);
    let stored_count = u64::from_le_bytes(bytes[16..24].try_into().ok()?);
    // Both locks are checked: the base file is rewritten by `save`, which can
    // land between the metadata read and this call, and a delta applied to a
    // different base would drop entries that base still has.
    if stored_len != base_len || stored_count != count {
        return None;
    }
    let records = u64::from_le_bytes(bytes[24..32].try_into().ok()?);
    let mut segments = Vec::new();
    let mut pos = DELTA_HEADER;
    while pos + SEGMENT_HEADER <= bytes.len() {
        let upserts_len =
            u64::from_le_bytes(bytes[pos..pos + 8].try_into().ok()?) as usize;
        let removals_len =
            u64::from_le_bytes(bytes[pos + 8..pos + 16].try_into().ok()?) as usize;
        let upserts_start = pos + SEGMENT_HEADER;
        let upserts_end = match upserts_start.checked_add(upserts_len) {
            Some(v) if v <= bytes.len() => v,
            _ => break,
        };
        let removals_end = match upserts_end.checked_add(removals_len) {
            Some(v) if v <= bytes.len() => v,
            _ => break,
        };
        segments.push((upserts_start..upserts_end, upserts_end..removals_end));
        pos = removals_end;
    }
    Some((segments, pos, records))
}


/// Split one segment into its two decoded sections.
fn segment_sections(bytes: &[u8], upserts: std::ops::Range<usize>, removals: std::ops::Range<usize>) -> Option<(Vec<RawEntry>, Vec<String>)> {
    let upserts: Vec<RawEntry> = decode_segment(bytes.get(upserts)?)?;
    let removals: Vec<String> = decode_segment(bytes.get(removals)?)?;
    Some((upserts, removals))
}

/// Append this window's changes as one segment, or `None` when appending has
/// stopped being the cheaper answer.
fn write_delta(
    index: &Index,
    base: &Path,
    delta: &Path,
    touched: &HashSet<String>,
) -> std::io::Result<Option<Persisted>> {
    let started = std::time::Instant::now();
    // A delta is only meaningful against the exact file this store came from.
    // Without a mark (never loaded, never written) there is nothing to be a
    // delta of, and the caller writes the whole file.
    let Some((base_len, count)) = index.base_mark() else {
        return Ok(None);
    };
    if std::fs::metadata(base).map(|m| m.len()).ok() != Some(base_len) {
        return Ok(None);
    }
    if touched.len() > DELTA_MAX_PATHS {
        crate::debug_log::qs_log(&format!(
            "index: one window changed {} paths (cap {DELTA_MAX_PATHS}), writing the whole index",
            touched.len()
        ));
        return Ok(None);
    }
    // The segments already on disk are about this base or they are nothing: a
    // file written against another base starts over rather than being appended
    // to, because the replay would otherwise apply both bases' changes.
    let old: Vec<u8> = std::fs::read(delta).unwrap_or_default();
    let layout = delta_layout(&old, base_len, count);
    let (segments, readable, described) = match &layout {
        Some((segments, end, records)) => (segments.len(), *end, *records),
        None => (0, 0, 0),
    };
    if readable < old.len() {
        crate::debug_log::qs_log(&format!(
            "index: delta tail is torn ({} B past the last complete segment), dropping it",
            old.len() - readable
        ));
    }
    let carried = if segments == 0 { 0 } else { readable as u64 };
    let (upserts_bytes, removals_bytes, upserts, removals) = {
        let store = index.store.read();
        let mut views: Vec<EntryView> = Vec::with_capacity(touched.len());
        let mut gone: Vec<String> = Vec::new();
        for path in touched {
            match store.slot(path) {
                Some(slot) => views.push(store.view(slot)),
                None => gone.push(path.clone()),
            }
        }
        let up = encode_segment_at(SAVE_LEVEL, &views)?;
        let rm = encode_segment_at(SAVE_LEVEL, &gone)?;
        (up, rm, views.len(), gone.len())
    };
    // Everything the reader would have to redo at the next start: this window's
    // records on top of what the file already describes. The cap is on the sum,
    // not on the file size, because replaying is per record.
    let records = described + (upserts + removals) as u64;
    if segments >= DELTA_MAX_SEGMENTS || carried >= DELTA_MAX_BYTES || records > DELTA_MAX_RECORDS {
        crate::debug_log::qs_log(&format!(
            "index: delta would describe {records} records / {segments} segments / {carried} B (caps {DELTA_MAX_RECORDS} / {DELTA_MAX_SEGMENTS} / {DELTA_MAX_BYTES}), writing the whole index"
        ));
        return Ok(None);
    }
    let segment = SEGMENT_HEADER as u64 + upserts_bytes.len() as u64 + removals_bytes.len() as u64;
    let total = if segments == 0 {
        DELTA_HEADER as u64 + segment
    } else {
        carried + segment
    };
    let tmp = delta.with_extension("delta.tmp");
    {
        use std::io::Write as _;
        let f = std::fs::File::create(&tmp)?;
        let mut w = std::io::BufWriter::with_capacity(64 * 1024, f);
        // The header is rewritten every time because the record count in it is
        // the number the next window will check against the cap.
        w.write_all(DELTA_MAGIC)?;
        w.write_all(&DELTA_VERSION.to_le_bytes())?;
        w.write_all(&base_len.to_le_bytes())?;
        w.write_all(&count.to_le_bytes())?;
        w.write_all(&records.to_le_bytes())?;
        if segments > 0 {
            // Carrying the earlier segments forward verbatim is what keeps the
            // write atomic: a torn append would leave a segment that the next
            // window appends after, and nobody would ever read it again.
            w.write_all(&old[DELTA_HEADER..readable])?;
        }
        w.write_all(&(upserts_bytes.len() as u64).to_le_bytes())?;
        w.write_all(&(removals_bytes.len() as u64).to_le_bytes())?;
        w.write_all(&upserts_bytes)?;
        w.write_all(&removals_bytes)?;
        w.flush()?;
    }
    std::fs::rename(&tmp, delta)?;
    crate::debug_log::qs_log(&format!(
        "index: delta appended {segment} B in {}ms ({upserts} upserts, {removals} removals, {} paths, {} segments, {records} records, {total} B total)",
        started.elapsed().as_millis(),
        touched.len(),
        segments + 1
    ));
    Ok(Some(Persisted::Delta {
        bytes: total,
        upserts,
        removals,
        segments: segments + 1,
    }))
}

/// Apply the delta to a freshly loaded base file.
///
/// Returns how many upserts and removals were replayed, or `None` when the
/// delta was not usable — in which case the base file alone is the answer. A
/// delta is a cache of the last few minutes of changes, never the record of
/// truth, so a mismatch is dropped silently instead of costing a disk walk.
pub fn replay_delta(index: &Index, base: &Path, delta: &Path) -> Option<(usize, usize)> {
    let replayed = replay_segments(index, base, delta);
    if replayed.is_none() && index.base_mark().is_some() && delta.exists() {
        // A delta that cannot describe this base is a cache of a state that no
        // longer exists. Left in place it would be re-read and re-rejected on
        // every later start, and it can hold a whole index's worth of bytes.
        if std::fs::remove_file(delta).is_ok() {
            crate::debug_log::qs_log(
                "index: delta did not describe this base, dropped it",
            );
        }
    }
    replayed
}

/// The replay itself, with no opinion about what to do with a delta that does
/// not fit.
fn replay_segments(index: &Index, base: &Path, delta: &Path) -> Option<(usize, usize)> {
    let started = std::time::Instant::now();
    let (base_len, count) = index.base_mark()?;
    if std::fs::metadata(base).ok()?.len() != base_len {
        return None;
    }
    let bytes = std::fs::read(delta).ok()?;
    let (layout, _readable, _records) = delta_layout(&bytes, base_len, count)?;
    if layout.is_empty() {
        return None;
    }
    let (mut applied, mut removed) = (0usize, 0usize);
    // Segment order is time order, and a later segment is the newer truth:
    // replaying them out of order would resurrect a path an earlier window
    // deleted and a later one re-created.
    for (upserts_range, removals_range) in layout {
        let (upserts, removals) = segment_sections(&bytes, upserts_range, removals_range)?;
        // Removals first: a path can appear in both sections when it was deleted
        // and re-created (or when its directory was re-walked), and only the
        // upsert knows the entry that is there now.
        if !removals.is_empty() {
            let refs: Vec<&str> = removals.iter().map(String::as_str).collect();
            index.remove_matching_inner(&refs, false);
            removed += refs.len();
        }
        applied += upserts.len();
        for raw in upserts {
            let (dir, _) = split_path(&raw.path);
            let pending = PendingEntry::new(
                Arc::from(dir),
                &raw.name,
                raw.lower.as_deref(),
                &raw.ext,
                &raw.py,
                &raw.pyf,
                raw.is_dir,
                raw.size,
                raw.mtime,
                raw.mask,
            );
            index.upsert_inner(pending, false);
        }
    }
    let elapsed = started.elapsed();
    let records = applied + removed;
    // The per-record cost is the number the write-side cap is derived from, so
    // it is reported on every replay instead of being re-guessed each batch.
    let per_record = if records == 0 {
        0.0
    } else {
        elapsed.as_micros() as f64 / records as f64
    };
    crate::debug_log::qs_log(&format!(
        "index: delta replayed {applied} upserts, {removed} removals in {}ms ({records} records, {per_record:.1} µs/record)",
        elapsed.as_millis()
    ));
    Some((applied, removed))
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

/// Inflate one deflate stream into a buffer of its own, or `None` if it is not
/// a deflate stream at all.
///
/// The buffer is the point: the entries are parsed as slices of it, so it has to
/// outlive the parse. One per segment (~11 MB here) is still less than the
/// expanded `RawEntry` vector it replaces, because that one held every field as
/// its own allocation.
fn inflate_span(span: &[u8]) -> Option<Vec<u8>> {
    use flate2::read::DeflateDecoder;
    use std::io::Read;

    let mut out = Vec::with_capacity(span.len() * 8);
    DeflateDecoder::new(span).read_to_end(&mut out).ok()?;
    Some(out)
}

/// Decode a v8 file: header, meta segment, then the byte range of every entry
/// segment.
///
/// The meta segment is decoded here because it carries the version, which has to
/// be judged before the entries are worth building. The entry segments are not
/// touched at all: each one is an independent deflate stream, and inflating it in
/// a phase of its own would mean holding all ~124 MB of expanded bytes at once
/// and then reading them back from a cold heap in the next phase. Whoever packs a
/// segment inflates it instead, so the expanded bytes stay in that thread's
/// cache — the parse only ever borrows them anyway.
/// Segment order is file order, so the entry order the ranking depends on is
/// preserved exactly.
fn decode_segmented(bytes: &[u8]) -> Option<SegmentsOwned> {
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
    let mut ranges = Vec::with_capacity(segments);
    for len in lengths {
        let end = offset.checked_add(len)?;
        if end > bytes.len() {
            return None;
        }
        ranges.push((offset, end));
        offset = end;
    }

    let (meta_start, meta_end) = *ranges.first()?;
    let meta: PersistMetaOwned = decode_segment(&bytes[meta_start..meta_end])?;
    if meta.version != version {
        return None;
    }
    Some(SegmentsOwned::Spans {
        version: meta.version,
        roots: meta.roots,
        built_at: meta.built_at,
        ranges: ranges[1..].to_vec(),
    })
}

/// What the pack phase is handed: ranges of the file to inflate and pack, or
/// entries that were already decoded into owned strings.
enum Parts {
    Spans(Vec<(usize, usize)>),
    Owned(Vec<Vec<RawEntry>>),
}

/// A pre-v8 payload in the shape the load understands: one segment, in order.
fn legacy_payload(payload: PersistLegacy) -> SegmentsOwned {
    SegmentsOwned::Owned {
        version: payload.version,
        roots: payload.roots,
        built_at: payload.built_at,
        parts: vec![payload.entries],
    }
}

/// The index file, either mapped or read into the heap.
///
/// Mapped when it can be: the file is 20 MB and only ever read, so mapping it
/// costs a page table instead of a 20 MB copy — no `read` into the heap, no
/// private bytes held for the whole load, and the pages the load actually touches
/// are the only ones that ever get faulted in. It has to be re-validated like any
/// other input, because a file can be half-written by a crash.
enum IndexBytes {
    Mapped(memmap2::Mmap),
    Read(Vec<u8>),
}

impl IndexBytes {
    fn open(file: &Path) -> Option<Self> {
        let handle = std::fs::File::open(file).ok()?;
        // SAFETY: the index is written by this application under its own lock,
        // and every read below is bounds-checked against the length this mapping
        // reports. A file replaced underneath the mapping would at worst make the
        // load return `None`, which is the same answer a corrupt file gets.
        match unsafe { memmap2::Mmap::map(&handle) } {
            Ok(map) => Some(IndexBytes::Mapped(map)),
            Err(_) => Some(IndexBytes::Read(std::fs::read(file).ok()?)),
        }
    }

    fn as_slice(&self) -> &[u8] {
        match self {
            IndexBytes::Mapped(map) => &map[..],
            IndexBytes::Read(v) => v,
        }
    }
}

/// Load a previously persisted index.
///
/// Returns the format version of the loaded index so the caller can tell a
/// fresh index from one that has to be rebuilt.
pub fn load(index: &Index, file: &Path) -> Option<u32> {
    use flate2::read::DeflateDecoder;
    use rayon::prelude::*;

    let read_start = std::time::Instant::now();
    let source = IndexBytes::open(file)?;
    let bytes = source.as_slice();
    let file_len = bytes.len();
    let read_ms = read_start.elapsed().as_millis();
    let decode_start = std::time::Instant::now();
    let payload = if bytes.len() >= 12 && &bytes[..4] == INDEX_MAGIC_SEG {
        decode_segmented(bytes)?
    } else if bytes.len() > 12 && &bytes[..4] == INDEX_MAGIC {
        // v6/v7: one stream, decoded while decompressing so the 220 MB
        // uncompressed payload never exists as a buffer of its own.
        let mut dec = DeflateDecoder::new(&bytes[12..]);
        legacy_payload(rmp_serde::from_read::<_, PersistLegacy>(&mut dec).ok()?)
    } else {
        // Legacy index written before compression was introduced.
        legacy_payload(rmp_serde::from_slice::<PersistLegacy>(bytes).ok()?)
    };
    let decode_ms = decode_start.elapsed().as_millis();
    let (version, roots, built, parts) = match payload {
        SegmentsOwned::Spans {
            version,
            roots,
            built_at,
            ranges,
        } => {
            if version > INDEX_VERSION {
                return None;
            }
            (version, roots, built_at, Parts::Spans(ranges))
        }
        SegmentsOwned::Owned {
            version,
            roots,
            built_at,
            parts,
        } => {
            if version > INDEX_VERSION {
                return None;
            }
            // Nothing borrows the file for a legacy payload, but the buffer still
            // goes back at the end of the pack rather than after the map: the two
            // 20 MB buffers never need to be alive at the same time as the map's
            // 12 MB, and freeing it there is one `drop` for both shapes.
            (version, roots, built_at, Parts::Owned(parts))
        }
    };
    // The file carries one path per entry; the store keeps a directory and a
    // name. This is where the 684k expanded paths become 47k shared
    // directories again — the whole point of the split, paid once per load.
    // One pool per segment, all segments at once: the same work measured
    // 433 ms on one thread, which is more than the whole rest of the boot.
    let inter_start = std::time::Instant::now();
    // One builder per segment, all segments at once: each has its own directory
    // table and its own tail arena, so nothing is shared and nothing is locked
    // while 684k entries are packed. The merge after it renumbers directories
    // and rebases offsets — two array passes, a couple of milliseconds.
    //
    // This is also where a v8 segment is inflated, parsed and packed, all in one
    // worker: the entries are read as slices of the inflated buffer (no per-field
    // `String`), so buffer and parse have to share a scope, and that scope may as
    // well be the one that writes the entries — the expanded bytes stay hot in
    // that core's cache instead of being handed across a barrier.
    // `KESTREL_PARSE_OWNED=1` parses into owned entries first instead — the
    // injection leg for the parse cost, and a way to A/B the two on the same
    // bytes.
    //
    // `KESTREL_SERIAL_SHARE` packs the segments on one thread instead. It exists
    // as the injection leg for `scripts/resource-smoke.ps1 -Check`: seeding a
    // slower path has to turn the resource baseline red, or the gate is
    // decoration. It changes nothing but the thread count.
    let serial_share = std::env::var_os("KESTREL_SERIAL_SHARE").is_some();
    let parse_owned = std::env::var_os("KESTREL_PARSE_OWNED").is_some();
    // Every branch below hands back the packed builder *and* the path hash of
    // each entry in it: the path is in hand here anyway, and hashing it now is
    // free next to the arena walk it saves when the map is filled.
    // The path hash is taken here, from the directory's precomputed FNV state
    // plus the name: hashing the directory again per entry would walk ~40 of the
    // ~65 bytes of every path a second time, on the core that is already the
    // busiest.
    let pack_owned = |raw: Vec<RawEntry>| -> (Builder, Vec<u64>) {
        let mut b = Builder::default();
        b.entries.reserve(raw.len());
        b.names.reserve(raw.len() * 8);
        let mut hashes = Vec::with_capacity(raw.len());
        for entry in &raw {
            let i = b.push_raw(entry);
            hashes.push(fnv(b.dirs.seed(b.entries[i].dir), entry.name.as_bytes()));
        }
        (b, hashes)
    };
    let pack_borrowed = |raws: &[RawEntryRef]| -> (Builder, Vec<u64>) {
        let mut b = Builder::default();
        b.entries.reserve(raws.len());
        b.names.reserve(raws.len() * 8);
        let mut hashes = Vec::with_capacity(raws.len());
        for raw in raws {
            let i = b.push_raw(raw);
            hashes.push(fnv(b.dirs.seed(b.entries[i].dir), raw.name.as_bytes()));
        }
        (b, hashes)
    };
    let verify_parse = std::env::var_os("KESTREL_VERIFY_PARSE").is_some();
    // The fast reader fills the builder as it walks, so nothing holds the entries
    // in between. A segment that the walk does not recognize is thrown away and
    // re-packed from the Serde reader, which is why the builder has to be local
    // to this attempt.
    let pack_fast = |buf: &[u8]| -> Option<(Builder, Vec<u64>)> {
        let n = entry_count(buf)?;
        let mut b = Builder::default();
        b.entries.reserve(n);
        b.names.reserve(n * 8);
        let mut hashes = Vec::with_capacity(n);
        walk_entries(buf, |raw| {
            let i = b.push_raw(&raw);
            hashes.push(fnv(b.dirs.seed(b.entries[i].dir), raw.name.as_bytes()));
        })?;
        Some((b, hashes))
    };
    let pack_span = |range: &(usize, usize)| -> Option<(Builder, Vec<u64>)> {
        let buf = inflate_span(&bytes[range.0..range.1])?;
        if parse_owned {
            let raws: Vec<RawEntry> = rmp_serde::from_slice(&buf).ok()?;
            drop(buf);
            Some(pack_owned(raws))
        } else {
            // Fast reader first, Serde only if the bytes are not the shape this
            // build writes. `KESTREL_VERIFY_PARSE=1` runs both and compares them
            // field by field, so the fast path can be proved on a real index
            // instead of being assumed from a passing test suite.
            let fast = pack_fast(&buf);
            match fast {
                Some(packed) => {
                    if verify_parse {
                        let slow: Vec<RawEntryRef> = rmp_serde::from_slice(&buf).ok()?;
                        if slow.len() != packed.0.entries.len() {
                            crate::debug_log::qs_log(
                                "index: fast parse disagreed with the serde reader",
                            );
                            return None;
                        }
                        // Both readers over the same bytes, field by field: the
                        // builder kept the arena offsets, so the check compares the
                        // packed tails it produced against the ones Serde produces
                        // for the same entry order.
                        let mut again = Builder::default();
                        again.entries.reserve(slow.len());
                        again.names.reserve(slow.len() * 8);
                        for raw in &slow {
                            again.push_raw(raw);
                        }
                        let same = again.entries.len() == packed.0.entries.len()
                            && again.entries.iter().zip(&packed.0.entries).all(|(a, b)| {
                                a.tail_len == b.tail_len
                                    && a.mask == b.mask
                                    && a.size == b.size
                                    && a.mtime == b.mtime
                                    && a.tail_off == b.tail_off
                                    && again.names[a.tail_off as usize
                                        ..(a.tail_off + a.tail_len) as usize]
                                        == packed.0.names[b.tail_off as usize
                                            ..(b.tail_off + b.tail_len) as usize]
                                    && again.dirs.get(a.dir) == packed.0.dirs.get(b.dir)
                            });
                        if !same {
                            crate::debug_log::qs_log(
                                "index: fast parse disagreed with the serde reader",
                            );
                            return None;
                        }
                    }
                    Some(packed)
                }
                None => {
                    let raws: Vec<RawEntryRef> = rmp_serde::from_slice(&buf).ok()?;
                    Some(pack_borrowed(&raws))
                }
            }
        }
    };
    let parts: Vec<(Builder, Vec<u64>)> = match parts {
        Parts::Spans(ranges) => {
            if serial_share {
                ranges.iter().map(pack_span).collect::<Option<Vec<_>>>()?
            } else {
                ranges.par_iter().map(pack_span).collect::<Option<Vec<_>>>()?
            }
        }
        Parts::Owned(parts) => {
            if serial_share {
                parts.into_iter().map(pack_owned).collect()
            } else {
                parts.into_par_iter().map(pack_owned).collect()
            }
        }
    };
    let total: usize = parts.iter().map(|part| part.0.entries.len()).sum();
    let inter_ms = inter_start.elapsed().as_millis();
    // The entries are their own copy now, so the file goes back here rather than
    // at the end of the function: a mapping holds a handle and address space, and
    // a legacy read holds 20 MB of private bytes, and the map's 12 MB should not
    // have to coexist with either.
    drop(source);
    crate::debug_log::qs_log(&format!(
        "index: load phases read={}ms meta={}ms pack={}ms entries={} bytes={} (boot {}ms)",
        read_ms,
        decode_ms,
        inter_ms,
        total,
        file_len,
        crate::debug_log::boot_ms()
    ));
    let (builders, hashes): (Vec<Builder>, Vec<Vec<u64>>) = parts.into_iter().unzip();
    index.adopt_parts(builders, hashes, roots);
    *index.last_built.write() = built;
    // The store is now exactly this file: remember which one, so a delta
    // written later can be checked against it instead of against arithmetic.
    if let Ok(meta) = std::fs::metadata(file) {
        index.set_base_mark(meta.len(), index.count() as u64);
    }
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

pub fn make_entry(path: &Path) -> Option<PendingEntry> {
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
pub fn make_entry_with(path: &Path, meta: Option<std::fs::Metadata>) -> Option<PendingEntry> {
    let full = path.to_string_lossy();
    let dir: Arc<str> = Arc::from(dir_of(&full));
    make_entry_in(&dir, path, meta)
}

/// Build an entry that shares `dir` with the rest of its directory.
///
/// The walk reads one directory at a time and builds every entry in it in one
/// go, so handing the same `Arc` to each of them is what makes a directory cost
/// its bytes once instead of once per file in it. `dir` must be `dir_of(path)`.
pub fn make_entry_in(
    dir: &Arc<str>,
    path: &Path,
    meta: Option<std::fs::Metadata>,
) -> Option<PendingEntry> {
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
    let path_str = path.to_string_lossy();
    debug_assert_eq!(dir_of(&path_str), dir.as_ref(), "dir must match the path");
    Some(PendingEntry::new(
        dir.clone(),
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

    /// The map's own contract: what goes in comes back, what is removed is gone,
    /// and neither an insert nor a removal may hide a neighbour in the same
    /// probe run. Checked against a `HashMap` doing the same work.
    #[test]
    fn path_map_answers_like_the_map_it_replaced() {
        let mut mine = PathMap::default();
        let mut theirs: HashMap<u64, u32> = HashMap::new();
        let mut seed = 0x9e37_79b9_7f4a_7c15u64;
        // A deliberately bad hash: values 0..64,a step of 1 makes every key share
        // a probe run, which is where a buggy removal shows up.
        let next = |seed: &mut u64| {
            *seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1);
            (*seed >> 33) % 64
        };
        for step in 0..4000u32 {
            let hash = next(&mut seed);
            if step % 3 == 2 {
                mine.remove(hash);
                theirs.remove(&hash);
            } else {
                mine.insert(hash, step);
                theirs.insert(hash, step);
            }
            assert_eq!(mine.len(), theirs.len(), "length after step {step}");
        }
        for hash in 0..64u64 {
            assert_eq!(
                mine.get(hash).copied(),
                theirs.get(&hash).copied(),
                "hash {hash}"
            );
        }
        assert_eq!(mine.len(), theirs.len());
    }

    /// Growth is the other place a probe run can be torn: every key has to
    /// survive the re-seat into the bigger table.
    #[test]
    fn path_map_keeps_every_key_across_growth() {
        let mut mine = PathMap::default();
        let mut theirs: HashMap<u64, u32> = HashMap::new();
        for i in 0..2000u32 {
            // Sparse hashes: each insert lands in its own bucket, so growth gets
            // exercised rather than a crowded table.
            let hash = (i as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15);
            mine.insert(hash, i);
            theirs.insert(hash, i);
        }
        for (hash, slot) in &theirs {
            assert_eq!(mine.get(*hash), Some(slot), "lost {hash:016x}");
        }
        assert_eq!(mine.len(), theirs.len());
    }

    fn entry(path: &str) -> PendingEntry {
        make_entry_with(Path::new(path), None).expect("entry")
    }

    /// The tail header is one byte per field, and three only when a field is
    /// longer than 254 bytes. Both shapes have to read back exactly, and the
    /// short one has to actually be shorter: this is the memory saving.
    #[test]
    fn the_compact_tail_header_reads_back_both_widths() {
        let dir = temp("tail-header");
        let short = dir.path().join("a.txt");
        std::fs::write(&short, b"x").expect("write");
        let store = store_from(vec![entry(&short.to_string_lossy())]);
        // 5 length bytes + "a.txt" + "txt" — the old flat `u16` header made this
        // 10 + 5 + 3.
        assert_eq!(
            store.core.names.len(),
            TAIL_FIELDS + 5 + 3,
            "short tail is not the compact shape"
        );
        assert_eq!(store.view(0).name(), "a.txt");
        assert_eq!(store.view(0).ext(), "txt");

        // Past the escape: 360 bytes of name, which needs the `u16` form.
        let long = "长".repeat(120);
        let wide = dir.path().join(format!("{long}.txt"));
        std::fs::write(&wide, b"x").expect("write");
        let store = store_from(vec![entry(&wide.to_string_lossy())]);
        let name = store.view(0);
        assert_eq!(name.name(), format!("{long}.txt"));
        assert_eq!(name.ext(), "txt");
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
        assert_eq!(store.len(), entries.len());
        assert_eq!(store.by_path.len(), entries.len());

        for (i, (a, b)) in entries.iter().zip(store.iter()).enumerate() {
            assert_eq!(a.name(), b.name());
            assert_eq!(a.dir(), b.dir());
            // The packed tail is every name field at once: equal tails mean the
            // name, the lowercase copy, the extension and both pinyin fields
            // survived the round trip byte for byte.
            assert_eq!(a.tail_str(), b.tail_str());
            assert_eq!(a.is_dir, b.is_dir());
            assert_eq!(a.size, b.entry().size);
            assert_eq!(a.mtime, b.entry().mtime);
            // The map key is the path's hash; the entry behind the slot is what
            // proves the path, so both halves are checked here.
            assert_eq!(store.by_path.get(parts_hash(b.dir(), b.name())), Some(&(i as u32)));
            assert_eq!(store.slot(&b.path()), Some(i), "slot must find its own path");
        }
        assert_eq!(store.entries()[0].size, 12345);
        assert_eq!(store.entries()[0].mtime, 1_700_000_000);
        // Non-ASCII names must survive with their pinyin intact.
        let cjk = store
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
        let expected: Vec<String> = entries.iter().map(|e| e.path()).collect();
        let got: Vec<String> = store.iter().map(|e| e.path()).collect();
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
        assert_eq!(store.len(), 1);
        assert_eq!(store.view(0).entry().size, 99);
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
                store.len(),
                store.by_path.len(),
                "{label}: map and vector disagree"
            );
            for (i, e) in store.iter().enumerate() {
                let got = store.by_path.get(parts_hash(e.dir(), e.name())).copied();
                assert_eq!(
                    got.map(|v| v as usize),
                    Some(i),
                    "{label}: {} points at {got:?}",
                    e.path()
                );
                assert_eq!(store.slot(&e.path()), Some(i), "{label}: {} lost", e.path());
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
        println!("dirs      {:.1} MB", cost.dir_bytes as f64 / 1048576.0);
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

    /// What one save of the real index costs at each deflate level: bytes on
    /// disk against encode time, so the level is picked from a reading instead
    /// of a guess. Skipped unless `KESTREL_INDEX` points at a real index.
    ///
    /// ```text
    /// $env:KESTREL_INDEX="$env:APPDATA\com.kestrel.launcher\index.bin"
    /// cargo test --release --lib reports_what_a_save_costs_at_each_level -- --ignored --nocapture
    /// ```
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn reports_what_a_save_costs_at_each_level() {
        let path = match std::env::var("KESTREL_INDEX") {
            Ok(p) => p,
            Err(_) => return,
        };
        let index = Index::new();
        assert!(load(&index, Path::new(&path)).is_some(), "load failed");
        let dir = std::env::temp_dir().join("kestrel-save-levels");
        std::fs::create_dir_all(&dir).expect("tmp dir");
        for level in [1u32, 3, 4, 6, 9] {
            let out = dir.join(format!("index-l{level}.bin"));
            let start = std::time::Instant::now();
            save_segmented_at(&index, &out, SEGMENT_ENTRIES, level).expect("save");
            let elapsed = start.elapsed();
            let bytes = std::fs::metadata(&out).map(|m| m.len()).unwrap_or(0);
            println!(
                "level {level}: {bytes} B ({:.1} MB)  save {} ms",
                bytes as f64 / 1048576.0,
                elapsed.as_millis()
            );
            let _ = std::fs::remove_file(&out);
        }

        // The level is only worth taking if the bytes survive the round trip, so
        // write at the shipped level, read it back, and compare every entry.
        // `KESTREL_INDEX_OUT` writes that file in place (to measure a cold start
        // against a level-6 file); otherwise it stays in the temp dir.
        let (out, temporary) = match std::env::var("KESTREL_INDEX_OUT") {
            Ok(p) => (std::path::PathBuf::from(p), false),
            Err(_) => (dir.join("index-shipped.bin"), true),
        };
        save_segmented_at(&index, &out, SEGMENT_ENTRIES, SAVE_LEVEL).expect("save");
        let reloaded = Index::new();
        let start = std::time::Instant::now();
        assert!(load(&reloaded, &out).is_some(), "reload failed");
        let load_ms = start.elapsed().as_millis();
        let before = fingerprint(&index);
        let after = fingerprint(&reloaded);
        println!(
            "level {SAVE_LEVEL} round trip: load {load_ms} ms, {} entries, fingerprint {before:016x} / {after:016x}",
            reloaded.count()
        );
        assert_eq!(index.count(), reloaded.count(), "entry count changed");
        assert_eq!(before, after, "entries differ after a save and load");
        if temporary {
            let _ = std::fs::remove_file(&out);
        }
        let _ = std::fs::remove_dir(&dir);
    }

    /// A synthetic entry, so the delta test does not need 3,000 files on disk.
    fn fake(dir: &str, name: &str, mtime: i64) -> PendingEntry {
        PendingEntry::new(Arc::from(dir), name, None, "", "", "", false, 0, mtime, 0)
    }

    /// A directory notification names the root, but the deletion covers the
    /// whole subtree. A removal record that only said "this root went" would
    /// leave the rest to the replay's own tree expansion — which only works
    /// while the base file still happens to hold that root as a directory.
    /// Naming every entry makes the record stand on its own.
    #[test]
    fn a_deleted_tree_leaves_no_ghosts_in_the_delta() {
        let dir = temp("delta-tree");
        let base = dir.path().join("index.bin");
        let delta = dir.path().join("index.delta");
        let index = Index::new();
        let mut entries = vec![fake("C:\\keep", "a.txt", 1_700_000_000)];
        entries.push(PendingEntry::new(
            Arc::from("C:\\keep"),
            "gone",
            None,
            "",
            "",
            "",
            true,
            0,
            1_700_000_000,
            0,
        ));
        for i in 0..3 {
            entries.push(fake("C:\\keep\\gone\\sub", &format!("g{i}.txt"), 1_700_000_000));
        }
        index.replace(entries, vec!["C:\\".to_string()]);
        let _ = persist(&index, &base, &delta).unwrap();

        assert_eq!(
            index.remove_matching(&["C:\\keep\\gone"]),
            4,
            "the tree holds a directory entry and three files"
        );
        match persist(&index, &base, &delta).unwrap() {
            Persisted::Delta { removals, .. } => assert_eq!(
                removals, 4,
                "every entry under the deleted tree has to be named in the delta"
            ),
            other => panic!("expected a delta, got {other:?}"),
        }

        let replayed = Index::new();
        assert!(load(&replayed, &base).is_some());
        replay_delta(&replayed, &base, &delta);

        let full = dir.path().join("full.bin");
        save(&index, &full).expect("save");
        let expected = Index::new();
        assert!(load(&expected, &full).is_some());
        assert_eq!(
            fingerprint(&replayed),
            fingerprint(&expected),
            "a deleted tree came back through the delta"
        );
        assert_eq!(replayed.count(), 1, "only C:\\keep\\a.txt survives");
    }

    /// One quiet window appends one segment: the second save describes its own
    /// changes only, and the cost of a save stops growing with how long the app
    /// has been running. The union rewrite this replaced re-encoded every path
    /// since the base was written, every time.
    #[test]
    fn each_quiet_window_appends_its_own_segment() {
        let dir = temp("delta-append");
        let base = dir.path().join("index.bin");
        let delta = dir.path().join("index.delta");
        let index = Index::new();
        let entries: Vec<PendingEntry> = (0..500)
            .map(|i| fake(&format!("C:\\d{}", i / 50), &format!("f{i}.txt"), 1_700_000_000))
            .collect();
        index.replace(entries, vec!["C:\\".to_string()]);
        assert!(matches!(
            persist(&index, &base, &delta).unwrap(),
            Persisted::Full { .. }
        ));

        for i in 0..3 {
            index.upsert(fake("C:\\d0", &format!("f{i}.txt"), 1_700_000_111));
        }
        let first = match persist(&index, &base, &delta).unwrap() {
            Persisted::Delta {
                bytes,
                segments,
                upserts,
                ..
            } => {
                assert_eq!(segments, 1, "the first window opens the file");
                assert_eq!(upserts, 3);
                bytes
            }
            other => panic!("expected a delta, got {other:?}"),
        };

        for i in 10..13 {
            index.upsert(fake("C:\\d0", &format!("f{i}.txt"), 1_700_000_222));
        }
        let second = match persist(&index, &base, &delta).unwrap() {
            Persisted::Delta {
                bytes,
                segments,
                upserts,
                ..
            } => {
                assert_eq!(segments, 2, "the second window appends");
                assert_eq!(
                    upserts, 3,
                    "a window describes only the paths it changed, not the ones before it"
                );
                bytes
            }
            other => panic!("expected a delta, got {other:?}"),
        };
        assert!(second > first, "appending has to grow the file");
        assert!(
            second - first < 1024,
            "appended {} B for three files",
            second - first
        );

        let replayed = Index::new();
        assert!(load(&replayed, &base).is_some());
        assert_eq!(replay_delta(&replayed, &base, &delta), Some((6, 0)));

        let full = dir.path().join("full.bin");
        save(&index, &full).expect("save");
        let expected = Index::new();
        assert!(load(&expected, &full).is_some());
        assert_eq!(
            fingerprint(&replayed),
            fingerprint(&expected),
            "two segments replay into a different index than the full write"
        );
    }

    /// Appending is not allowed to grow without bound: once the delta holds too
    /// many segments, the next save writes the whole file and drops it. Without
    /// this the file would keep growing while the base stayed a week old.
    #[test]
    fn the_delta_is_compacted_once_it_holds_too_many_segments() {
        let dir = temp("delta-cap");
        let base = dir.path().join("index.bin");
        let delta = dir.path().join("index.delta");
        let index = Index::new();
        let entries: Vec<PendingEntry> = (0..200)
            .map(|i| fake(&format!("C:\\d{}", i / 10), &format!("f{i}.txt"), 1_700_000_000))
            .collect();
        index.replace(entries, vec!["C:\\".to_string()]);
        assert!(matches!(
            persist(&index, &base, &delta).unwrap(),
            Persisted::Full { .. }
        ));

        for w in 0..DELTA_MAX_SEGMENTS {
            index.upsert(fake("C:\\d0", "f0.txt", 1_700_000_100 + w as i64));
            match persist(&index, &base, &delta).unwrap() {
                Persisted::Delta { segments, .. } => assert_eq!(segments, w + 1),
                other => panic!("window {w} was not appended: {other:?}"),
            }
        }
        index.upsert(fake("C:\\d0", "f0.txt", 1_700_009_000));
        assert!(
            matches!(
                persist(&index, &base, &delta).unwrap(),
                Persisted::Full { .. }
            ),
            "the segment cap has to turn into a full write"
        );
        assert!(!delta.exists(), "a full write leaves no delta behind");
        let expected = Index::new();
        assert!(load(&expected, &base).is_some());
        assert_eq!(fingerprint(&expected), fingerprint(&index));
    }

    /// A tail that was never finished is dropped before the next segment is
    /// appended to it: carrying the torn bytes forward would hide every segment
    /// after them, because the reader stops where the lengths stop making sense.
    #[test]
    fn a_torn_tail_is_dropped_before_the_next_segment() {
        let dir = temp("delta-torn");
        let base = dir.path().join("index.bin");
        let delta = dir.path().join("index.delta");
        let index = Index::new();
        let entries: Vec<PendingEntry> = (0..50)
            .map(|i| fake("C:\\d0", &format!("f{i}.txt"), 1_700_000_000))
            .collect();
        index.replace(entries, vec!["C:\\".to_string()]);
        let _ = persist(&index, &base, &delta).unwrap();

        index.upsert(fake("C:\\d0", "f0.txt", 1_700_000_111));
        let (first, complete) = match persist(&index, &base, &delta).unwrap() {
            Persisted::Delta { bytes, .. } => (bytes, bytes),
            other => panic!("expected a delta, got {other:?}"),
        };
        assert!(complete > 0);
        // A crash in the middle of the append, or a half-written file from
        // anywhere else: the last four bytes never made it.
        let torn = std::fs::read(&delta).expect("read delta");
        let cut = torn.len() - 4;
        std::fs::write(&delta, &torn[..cut]).expect("truncate");

        index.upsert(fake("C:\\d0", "f1.txt", 1_700_000_222));
        let (second, segments) = match persist(&index, &base, &delta).unwrap() {
            Persisted::Delta { bytes, segments, .. } => (bytes, segments),
            other => panic!("expected a delta, got {other:?}"),
        };
        assert_eq!(segments, 1, "the torn segment does not count as one");
        assert!(
            second < first + 2048,
            "the torn tail was carried forward: {first} B became {second} B"
        );

        let replayed = Index::new();
        assert!(load(&replayed, &base).is_some());
        assert_eq!(
            replay_delta(&replayed, &base, &delta),
            Some((1, 0)),
            "only the segment appended after the torn one is there to replay"
        );
        let mtime = |idx: &Index, p: &str| {
            let store = idx.store.read();
            store.slot(p).map(|slot| store.view(slot).entry().mtime)
        };
        assert_eq!(
            mtime(&replayed, "C:\\d0\\f0.txt"),
            Some(1_700_000_000),
            "the dropped segment's change is gone, and only that one"
        );
        assert_eq!(
            mtime(&replayed, "C:\\d0\\f1.txt"),
            Some(1_700_000_222),
            "the segment after the torn tail still applied"
        );
        assert_eq!(mtime(&index, "C:\\d0\\f0.txt"), Some(1_700_000_111));
    }

    /// The cap that protects the next start: replaying costs per record, so a
    /// delta that would hand the boot more records than the budget is folded
    /// into the base file instead of being appended to.
    #[test]
    fn a_delta_that_would_take_too_long_to_replay_is_folded_into_the_base() {
        let dir = temp("delta-records");
        let base = dir.path().join("index.bin");
        let delta = dir.path().join("index.delta");
        let index = Index::new();
        let entries: Vec<PendingEntry> = (0..3_200)
            .map(|i| fake(&format!("C:\\d{}", i / 40), &format!("f{i}.txt"), 1_700_000_000))
            .collect();
        index.replace(entries, vec!["C:\\".to_string()]);
        assert!(matches!(
            persist(&index, &base, &delta).unwrap(),
            Persisted::Full { .. }
        ));

        // Two windows of a thousand: the first still fits under the cap, the
        // second would hand the next start two thousand records.
        let half = 1_000usize;
        for i in 0..half {
            index.upsert(fake(&format!("C:\\d{}", i / 40), &format!("f{i}.txt"), 1_700_000_111));
        }
        let first = match persist(&index, &base, &delta).unwrap() {
            Persisted::Delta {
                upserts, segments, ..
            } => {
                assert_eq!(upserts, half);
                assert_eq!(segments, 1);
                upserts
            }
            other => panic!("expected a delta, got {other:?}"),
        };
        assert!(first as u64 <= DELTA_MAX_RECORDS);

        for i in half..half * 2 {
            index.upsert(fake(&format!("C:\\d{}", i / 40), &format!("f{i}.txt"), 1_700_000_222));
        }
        assert!(
            matches!(
                persist(&index, &base, &delta).unwrap(),
                Persisted::Full { .. }
            ),
            "a second thousand would describe {} records, past the {DELTA_MAX_RECORDS} cap",
            half * 2
        );
        assert!(!delta.exists(), "a full write leaves no delta behind");
        let expected = Index::new();
        assert!(load(&expected, &base).is_some());
        assert_eq!(fingerprint(&expected), fingerprint(&index));
    }

    /// The contract the whole batch rests on: a base file plus its delta has to
    /// load into exactly the index a full save of the same store would.
    #[test]
    fn a_delta_replays_into_the_index_a_full_save_writes() {
        let dir = temp("delta");
        let base = dir.path().join("index.bin");
        let delta = dir.path().join("index.delta");
        let index = Index::new();
        let entries: Vec<PendingEntry> = (0..3000)
            .map(|i| fake(&format!("C:\\d{}", i / 50), &format!("f{i}.txt"), 1_700_000_000))
            .collect();
        index.replace(entries, vec!["C:\\".to_string()]);
        assert!(
            matches!(persist(&index, &base, &delta).unwrap(), Persisted::Full { .. }),
            "a replaced store is not a delta"
        );
        assert!(!delta.exists(), "a full write leaves no delta behind");

        // The shape of one quiet window: three files touched, two gone.
        for i in [7usize, 1500, 2999] {
            index.upsert(fake(
                &format!("C:\\d{}", i / 50),
                &format!("f{i}.txt"),
                1_700_000_777,
            ));
        }
        index.remove_paths(&[
            "C:\\d5\\f250.txt".to_string(),
            "C:\\d9\\f450.txt".to_string(),
        ]);
        match persist(&index, &base, &delta).unwrap() {
            Persisted::Delta {
                bytes,
                upserts,
                removals,
                ..
            } => {
                assert_eq!(upserts, 3, "three mtimes changed");
                assert_eq!(removals, 2, "two files gone");
                assert!(bytes < 4096, "delta is {bytes} B for five changes");
            }
            other => panic!("expected a delta, got {other:?}"),
        }

        let replayed = Index::new();
        assert!(load(&replayed, &base).is_some());
        assert_eq!(replay_delta(&replayed, &base, &delta), Some((3, 2)));

        let full = dir.path().join("full.bin");
        save(&index, &full).expect("save");
        let expected = Index::new();
        assert!(load(&expected, &full).is_some());
        assert_eq!(index.count(), expected.count(), "counts differ");
        assert_eq!(
            fingerprint(&index),
            fingerprint(&expected),
            "the live store and a full write of it disagree"
        );
        assert_eq!(
            fingerprint(&replayed),
            fingerprint(&expected),
            "base + delta did not load into the same index"
        );

        // The base is rewritten: the delta beside it is no longer about that
        // file, and applying it would drop entries the new base holds.
        save(&replayed, &base).expect("rewrite base");
        let stale = Index::new();
        assert!(load(&stale, &base).is_some());
        assert!(
            replay_delta(&stale, &base, &delta).is_none(),
            "a delta written against another base must be ignored"
        );
        assert_eq!(stale.count(), expected.count(), "stale delta changed the count");
        assert!(
            !delta.exists(),
            "a delta that does not describe the base must be dropped, not re-read every start"
        );
    }

    /// A delta that cannot be replayed is a cache of a state that no longer
    /// exists. Keeping it would mean every later start reads and rejects the
    /// same bytes again, and a delta can hold a whole index's worth of them.
    #[test]
    fn an_unusable_delta_is_dropped_instead_of_being_re_read_every_start() {
        let dir = temp("delta-drop");
        let base = dir.path().join("index.bin");
        let delta = dir.path().join("index.delta");
        let index = Index::new();
        index.replace(
            vec![
                fake("C:\\d", "a.txt", 1_700_000_000),
                fake("C:\\d", "b.txt", 1_700_000_000),
            ],
            vec!["C:\\".to_string()],
        );
        assert!(matches!(
            persist(&index, &base, &delta).unwrap(),
            Persisted::Full { .. }
        ));
        index.upsert(fake("C:\\d", "a.txt", 1_700_000_222));
        assert!(matches!(
            persist(&index, &base, &delta).unwrap(),
            Persisted::Delta { .. }
        ));
        assert!(delta.exists(), "the window should have written a delta");

        // A byte flip in the magic is what a half-written or foreign file looks
        // like; the version field would read as garbage the same way.
        let mut bytes = std::fs::read(&delta).expect("read delta");
        bytes[0] = b'X';
        std::fs::write(&delta, &bytes).expect("write delta");

        let replayed = Index::new();
        assert!(load(&replayed, &base).is_some());
        assert!(
            replay_delta(&replayed, &base, &delta).is_none(),
            "a delta whose magic does not match must not be applied"
        );
        assert!(!delta.exists(), "the unusable delta is still on disk");
        assert_eq!(replayed.count(), 2, "the base alone is the answer");
    }

    /// What one quiet window actually costs once only the changes are written:
    /// delta bytes and time against the whole-file write it replaced, plus the
    /// replay that puts those bytes back. Needs a real index.
    ///
    /// ```text
    /// $env:KESTREL_INDEX="$env:APPDATA\com.kestrel.launcher\index.bin"
    /// cargo test --release --lib reports_what_a_delta_costs -- --ignored --nocapture
    /// ```
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn reports_what_a_delta_costs() {
        let path = match std::env::var("KESTREL_INDEX") {
            Ok(p) => p,
            Err(_) => return,
        };
        let index = Index::new();
        assert!(load(&index, Path::new(&path)).is_some(), "load failed");
        let dir = std::env::temp_dir().join("kestrel-delta-probe");
        std::fs::create_dir_all(&dir).expect("tmp dir");
        let base = dir.join("index.bin");
        std::fs::copy(&path, &base).expect("copy base");
        let delta = dir.join("index.delta");
        let _ = std::fs::remove_file(&delta);

        // The write this batch replaces, measured on the same store.
        let full = dir.join("full.bin");
        let started = std::time::Instant::now();
        save(&index, &full).expect("save");
        let full_bytes = std::fs::metadata(&full).map(|m| m.len()).unwrap_or(0);
        println!(
            "full save:   {full_bytes} B in {} ms",
            started.elapsed().as_millis()
        );
        let _ = std::fs::remove_file(&full);

        // Three quiet windows, twelve entries edited and one path dropped each.
        // The first one is the measurement the earlier batch quoted; the second
        // and third are the point of appending — their own cost stays flat
        // instead of re-encoding everything the windows before them said.
        let count = index.count();
        let mut windows: Vec<Persisted> = Vec::new();
        for w in 0..3usize {
            let picks: Vec<usize> = (1..=12).map(|i| count * i / 14 + w).collect();
            let edits: Vec<PendingEntry> = {
                let store = index.store.read();
                picks
                    .iter()
                    .map(|slot| {
                        let view = store.view(*slot);
                        PendingEntry::new(
                            Arc::from(view.dir()),
                            view.name(),
                            view.lower_raw(),
                            view.ext(),
                            view.py(),
                            view.pyf(),
                            view.is_dir(),
                            view.entry().size,
                            view.entry().mtime + 1 + w as i64,
                            view.entry().letters(),
                        )
                    })
                    .collect()
            };
            let victim = index.store.read().view(picks[0]).path();
            for pending in edits {
                index.upsert(pending);
            }
            index.remove_paths(&[victim]);

            let started = std::time::Instant::now();
            let outcome = persist(&index, &base, &delta).expect("persist");
            println!("window {w}:  {outcome:?} in {} ms", started.elapsed().as_millis());
            windows.push(outcome);
        }
        let delta_bytes = std::fs::metadata(&delta).map(|m| m.len()).unwrap_or(0);
        println!("delta file:  {delta_bytes} B after {} windows", windows.len());

        let started = std::time::Instant::now();
        let replayed = Index::new();
        assert!(load(&replayed, &base).is_some(), "reload failed");
        let load_ms = started.elapsed().as_millis();
        let replay_started = std::time::Instant::now();
        let replayed_counts = replay_delta(&replayed, &base, &delta);
        println!(
            "replay:      {replayed_counts:?} in {} ms (load {load_ms} ms, {} entries)",
            replay_started.elapsed().as_millis(),
            replayed.count()
        );

        let expected_file = dir.join("expected.bin");
        save(&index, &expected_file).expect("save");
        let expected = Index::new();
        assert!(load(&expected, &expected_file).is_some(), "reload failed");
        let live = fingerprint(&index);
        let from_full = fingerprint(&expected);
        let from_delta = fingerprint(&replayed);
        println!(
            "entries {} / {} / {} | fingerprint {live:016x} / {from_full:016x} / {from_delta:016x}",
            index.count(),
            expected.count(),
            replayed.count()
        );
        assert_eq!(live, from_full, "a full write of the live store disagrees");
        assert_eq!(live, from_delta, "base + delta disagrees with the live store");
        let _ = std::fs::remove_file(&expected_file);
        let _ = std::fs::remove_file(&delta);
        let _ = std::fs::remove_file(&base);
        let _ = std::fs::remove_dir(&dir);
    }

    /// Cheap whole-index fingerprint: every path, its mtime and its kind, folded
    /// into one number, so a round trip can be compared without keeping a copy.
    fn fingerprint(index: &Index) -> u64 {
        let store = index.store.read();
        let mut hash = 0xcbf2_9ce4_8422_2325u64;
        for slot in 0..store.len() {
            let view = store.view(slot);
            for byte in view.path().as_bytes() {
                hash ^= *byte as u64;
                hash = hash.wrapping_mul(0x100_0000_01b3);
            }
            hash ^= view.entry().mtime as u64;
            hash = hash.wrapping_mul(0x100_0000_01b3);
            hash ^= u64::from(view.is_dir());
            hash = hash.wrapping_mul(0x100_0000_01b3);
        }
        hash
    }

    /// How long a cold start costs, in the same five runs, on the real index.
    /// Skipped unless `KESTREL_INDEX` points at one.
    ///
    /// ```text
    /// $env:KESTREL_INDEX="$env:APPDATA\com.kestrel.launcher\index.bin"
    /// cargo test --release --lib reports_what_a_cold_start_costs -- --ignored --nocapture
    /// ```
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn reports_what_a_cold_start_costs() {
        let path = match std::env::var("KESTREL_INDEX") {
            Ok(p) => p,
            Err(_) => return,
        };
        let mut runs = Vec::new();
        for round in 0..5 {
            let index = Index::new();
            let started = std::time::Instant::now();
            let loaded = load(&index, Path::new(&path)).is_some();
            let ms = started.elapsed().as_millis();
            assert!(loaded, "load failed");
            // Readers touch the map on every mutation and every recent-path hit,
            // so a load that is fast but leaves a broken map is no win.
            assert!(index.count() > 0);
            println!("run {round}: load {ms} ms, {} entries", index.count());
            runs.push(ms);
            drop(index);
        }
        runs.sort_unstable();
        println!("median {} ms, best {} ms, worst {} ms", runs[2], runs[0], runs[4]);
    }
    /// Split the decode phase in two: inflate, then parse.
    ///
    /// The load has one number for "decode" (about 250 ms on this machine) and
    /// two very different things live inside it: deflate expanding 20 MB into
    /// ~210 MB, and MessagePack turning those bytes into 700k `RawEntry`. Which
    /// of the two to attack decides the whole next batch — swap the codec, or
    /// stop allocating a String per field — so measure instead of guessing.
    ///
    /// The two passes are not the production shape: pass A keeps a whole
    /// segment inflated at a time on purpose, so the difference between the
    /// passes is exactly the parse.
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn reports_what_the_decode_is_made_of() {
        use flate2::read::DeflateDecoder;
        use rayon::prelude::*;
        use std::io::Read;

        let path = match std::env::var("KESTREL_INDEX") {
            Ok(p) => p,
            Err(_) => return,
        };
        let bytes = std::fs::read(&path).expect("read index");
        assert!(
            bytes.len() >= 12 && &bytes[..4] == INDEX_MAGIC_SEG,
            "needs a segmented (v8) index"
        );
        let segments = u32::from_le_bytes(bytes[8..12].try_into().unwrap()) as usize;
        let mut offset = 12usize;
        let mut lengths = Vec::with_capacity(segments);
        for _ in 0..segments {
            let end = offset + 8;
            lengths.push(u64::from_le_bytes(bytes[offset..end].try_into().unwrap()) as usize);
            offset = end;
        }
        let mut spans = Vec::with_capacity(segments);
        for len in lengths {
            spans.push(&bytes[offset..offset + len]);
            offset += len;
        }
        let entry_spans = &spans[1..];
        println!("{} entry segments", entry_spans.len());

        for round in 0..3 {
            let t = std::time::Instant::now();
            let raw: usize = entry_spans
                .par_iter()
                .map(|span| {
                    let mut dec = DeflateDecoder::new(*span);
                    let mut buf = Vec::with_capacity(span.len() * 12);
                    dec.read_to_end(&mut buf).expect("inflate");
                    buf.len()
                })
                .sum();
            let inflate_ms = t.elapsed().as_millis();

            let t = std::time::Instant::now();
            let count: usize = entry_spans
                .par_iter()
                .map(|span| {
                    let mut dec = DeflateDecoder::new(*span);
                    let mut buf = Vec::with_capacity(span.len() * 12);
                    dec.read_to_end(&mut buf).expect("inflate");
                    let parsed: Vec<RawEntry> = rmp_serde::from_slice(&buf).expect("parse");
                    parsed.len()
                })
                .sum();
            let both_ms = t.elapsed().as_millis();
            // The two readers, on the same inflated bytes and the same number of
            // them: Serde's tuple visitor against the hand-rolled cursor, so the
            // claim "the parse is the cost" has a number that is not a whole-load
            // measurement on a machine that is busy compiling something else.
            let bufs: Vec<Vec<u8>> = entry_spans
                .par_iter()
                .map(|span| {
                    let mut dec = DeflateDecoder::new(*span);
                    let mut buf = Vec::with_capacity(span.len() * 12);
                    dec.read_to_end(&mut buf).expect("inflate");
                    buf
                })
                .collect();
            let t = std::time::Instant::now();
            let slow: usize = bufs
                .par_iter()
                .map(|buf| {
                    let parsed: Vec<RawEntryRef> = rmp_serde::from_slice(buf).expect("parse");
                    parsed.len()
                })
                .sum();
            let slow_ms = t.elapsed().as_millis();
            let t = std::time::Instant::now();
            let fast: usize = bufs
                .par_iter()
                .map(|buf| {
                    let parsed = parse_entries_fast(buf).expect("fast parse");
                    parsed.len()
                })
                .sum();
            let fast_ms = t.elapsed().as_millis();
            assert_eq!(slow, fast, "the two readers disagree on the entry count");
            println!(
                "round {round}: inflate {inflate_ms} ms / inflate+parse {both_ms} ms / owned parse {} ms / borrowed serde {slow_ms} ms / fast reader {fast_ms} ms / {} entries / {} MB inflated",
                both_ms.saturating_sub(inflate_ms),
                count,
                raw / (1024 * 1024)
            );
        }
    }
    /// Every directory id has to resolve to a directory the index itself knows.
    ///
    /// This is the invariant the ids rest on: an entry stores a number instead of
    /// a path half, so a table that shifted, a remap that missed a segment or an
    /// append that rebased the wrong offset would not fail to compile and would
    /// not fail to search — it would answer with a different file. The check is
    /// cheap (one lookup per entry) and it is the reason a wrong id can only be
    /// a red test, never a quiet wrong result.
    fn assert_directory_ids(index: &Index, under: &str) {
        let store = index.store.read();
        let dirs: std::collections::HashSet<String> = store
            .iter()
            .filter(|e| e.is_dir())
            .map(|e| e.path())
            .collect();
        for e in store.iter() {
            let dir = e.dir();
            // A drive root is its own parent and is not indexed as a child, and
            // neither is the top of a walked tree: its parent lies above the
            // index by definition. `under` is that boundary for a fixture; the
            // real check passes "" and so checks every entry there is.
            if dir.ends_with(':') || !dir.starts_with(under) {
                continue;
            }
            assert!(
                dirs.contains(dir),
                "directory id points at {:?}, which is not an indexed directory (entry {:?})",
                dir,
                e.path()
            );
        }
    }

    #[test]
    fn directory_ids_survive_upserts_removals_and_subtree_swaps() {
        let dir = temp("dir-ids");
        let under = dir.to_string_lossy().to_string();
        let index = Index::new();
        // The walk indexes every directory it visits, root included: that is
        // what makes "a parent is always an indexed directory" true in a real
        // index, and the fixture has to hold the same shape or the check would
        // be testing the fixture.
        index.upsert(entry(&dir.to_string_lossy()));
        let mut written = Vec::new();
        for i in 0..40 {
            let sub = dir.join(format!("d{}", i % 7));
            std::fs::create_dir_all(&sub).expect("dir");
            let p = sub.join(format!("f{i}.txt"));
            std::fs::write(&p, b"x").expect("file");
            index.upsert(entry(&p.to_string_lossy()));
            written.push(p);
        }
        for i in 0..7 {
            index.upsert(entry(&dir.join(format!("d{i}")).to_string_lossy()));
        }
        assert_directory_ids(&index, &under);

        // Rewrites (upsert over an existing path) and deletions move slots
        // around; the ids those slots name must not move with them.
        for p in written.iter().take(10) {
            index.upsert(entry(&p.to_string_lossy()));
        }
        assert_directory_ids(&index, &under);
        let gone: Vec<String> = written
            .iter()
            .skip(10)
            .take(5)
            .map(|p| p.to_string_lossy().to_string())
            .collect();
        index.remove_paths(&gone);
        assert_directory_ids(&index, &under);

        let subtree = dir.join("d3");
        let fresh = crate::index::scan::scan_subtree(&subtree.to_string_lossy(), &[], false, 500)
            .expect("walk");
        index.replace_subtree(&subtree.to_string_lossy(), fresh);
        assert_directory_ids(&index, &under);
        // The subtree swap has to leave the rest of the index findable: every
        // surviving entry still answers under its own path.
        let store = index.store.read();
        for i in 0..store.len() {
            let e = store.view(i);
            assert_eq!(store.slot(&e.path()), Some(i), "slot lost {:?}", e.path());
        }
        drop(store);

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// What the name text itself costs, and what two encodings could save.
    ///
    /// The 1.36.0 batch moved the parent directory out of the row and put the
    /// names in one arena; the bytes of the names were left alone, and they are
    /// now the largest block left in the structure bill. This prints the two
    /// ceilings before anyone touches the store: front-coding needs the names
    /// of one directory adjacent (which the arena does not promise, so it would
    /// also cost a rebuild) and a dictionary needs the names to repeat.
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn reports_what_the_name_text_costs() {
        let path = match std::env::var("KESTREL_INDEX") {
            Ok(p) => p,
            Err(_) => return,
        };
        let index = Index::new();
        assert!(load(&index, Path::new(&path)).is_some(), "load failed");
        let store = index.store.read();

        let mut by_dir: HashMap<&str, Vec<&str>> = HashMap::new();
        let mut distinct: HashMap<&str, usize> = HashMap::new();
        let (mut name_bytes, mut lower_bytes, mut ext_bytes, mut py_bytes) = (0usize, 0, 0, 0);
        for v in store.iter() {
            let name = v.name();
            name_bytes += name.len();
            lower_bytes += v.lower_raw().map_or(0, str::len);
            ext_bytes += v.ext().len();
            py_bytes += v.py().len() + v.pyf().len();
            *distinct.entry(name).or_default() += 1;
            by_dir.entry(v.dir()).or_default().push(name);
        }

        let entries = store.len();
        let (mut lcp_total, mut lcp_zero) = (0usize, 0usize);
        for names in by_dir.values_mut() {
            names.sort_unstable();
            let mut prev = "";
            for n in names.iter() {
                let lcp = prev
                    .bytes()
                    .zip(n.bytes())
                    .take_while(|(a, b)| a == b)
                    .count();
                if lcp == 0 {
                    lcp_zero += 1;
                }
                lcp_total += lcp;
                prev = n;
            }
        }

        // Front-coded: one length byte per name plus the bytes past the shared
        // prefix. The one byte is the honest cost — a varint would be smaller
        // and a fixed `u16` larger, and the difference does not decide anything.
        let front_coded = name_bytes - lcp_total + entries;
        let dict_bytes: usize = distinct.keys().map(|n| n.len()).sum();
        // A dictionary needs a 4 B id per entry; anything narrower cannot name
        // the distinct count this machine has.
        let dict_coded = dict_bytes + entries * 4;
        let mb = |b: usize| b as f64 / (1024.0 * 1024.0);

        println!(
            "names: {} entries, {} dirs, {} B ({:.1} MB, {:.1} B/entry)",
            entries,
            by_dir.len(),
            name_bytes,
            mb(name_bytes),
            name_bytes as f64 / entries as f64
        );
        println!(
            "tail fields: lower {:.1} MB, ext {:.1} MB, pinyin {:.1} MB",
            mb(lower_bytes),
            mb(ext_bytes),
            mb(py_bytes)
        );
        println!(
            "front-coding: shared prefix {:.1} MB ({} B/entry, {} entries share nothing, {:.0}%), \
             projected {:.1} MB -> saves {:.1} MB",
            mb(lcp_total),
            lcp_total / entries,
            lcp_zero,
            lcp_zero as f64 * 100.0 / entries as f64,
            mb(front_coded),
            mb(name_bytes.saturating_sub(front_coded))
        );
        println!(
            "dictionary: {} distinct names, {:.1} MB of text, projected {:.1} MB -> saves {:.1} MB",
            distinct.len(),
            mb(dict_bytes),
            mb(dict_coded),
            mb(name_bytes.saturating_sub(dict_coded))
        );
    }

    /// The real index, through the file twice.
    ///
    /// Load it, write it back, load that, and compare the two path lists entry
    /// by entry. The point is not that saving works: it is that 684k directory
    /// ids and 684k tail offsets, after being parsed, merged across segments and
    /// written back out, still name exactly the paths the file held — a wrong id
    /// shows up here as a different path, not as a compile error.
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn real_index_round_trips_every_path() {
        let path = std::env::var("KESTREL_INDEX").expect("KESTREL_INDEX");
        let first = Index::new();
        load(&first, Path::new(&path)).expect("load");
        let before: Vec<String> = first.store.read().iter().map(|e| e.path()).collect();
        let out = std::env::temp_dir().join("kestrel-index-roundtrip.bin");
        save(&first, &out).expect("save");
        let second = Index::new();
        load(&second, &out).expect("reload");
        let after: Vec<String> = second.store.read().iter().map(|e| e.path()).collect();
        let _ = std::fs::remove_file(&out);
        assert_eq!(before.len(), after.len(), "entry count changed");
        assert_eq!(before, after, "a path changed across the round trip");
        eprintln!("{} paths survived the round trip", before.len());
    }
}
