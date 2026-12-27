//! Query parsing and ranking.

use crate::index::{EntryView, Store};
use crate::model::SearchHit;
use rayon::prelude::*;
use std::collections::HashMap;

#[derive(Default, Debug, Clone)]
pub struct ParsedQuery {
    pub terms: Vec<String>,
    /// Per-term bitmap of required ASCII letters (0 = no pruning possible,
    /// e.g. non-ASCII terms) used to cheaply reject entries.
    pub term_masks: Vec<u32>,
    pub exts: Vec<String>,
    pub kind: Option<String>,
    pub min_size: Option<u64>,
    pub max_size: Option<u64>,
    pub after: Option<i64>,
    pub before: Option<i64>,
    pub in_path: Option<String>,
}

impl ParsedQuery {
    /// Whether this query narrows the file index at all.
    ///
    /// A query that carries nothing but a `size:` / `dm:` filter still has to
    /// run — the check used to look only at terms, extensions, `type:` and
    /// `in:`, so `size:>10mb` on its own skipped the file search entirely and
    /// the panel said there was nothing to show.
    pub fn filters_files(&self) -> bool {
        !self.terms.is_empty()
            || !self.exts.is_empty()
            || self.kind.is_some()
            || self.in_path.is_some()
            || self.min_size.is_some()
            || self.max_size.is_some()
            || self.after.is_some()
            || self.before.is_some()
    }
}

/// Bitmap of ASCII letters (bit 0 = 'a') required by a lowercase term.
fn term_letter_mask(term: &str) -> u32 {
    if !term.is_ascii() {
        return 0;
    }
    let mut m = 0u32;
    for &b in term.as_bytes() {
        if b.is_ascii_lowercase() {
            m |= 1 << (b - b'a');
        }
    }
    m
}

/// Size combined with the multiplier its unit implied. Kept apart so a range
/// can lend the right-hand unit to a bare left-hand number.
fn parse_size_scaled(v: &str) -> Option<(f64, u64)> {
    let v = v.trim().to_lowercase();
    let (num, mult) = if let Some(n) = v.strip_suffix("kb").or_else(|| v.strip_suffix('k')) {
        (n, 1024u64)
    } else if let Some(n) = v.strip_suffix("mb").or_else(|| v.strip_suffix('m')) {
        (n, 1024 * 1024)
    } else if let Some(n) = v.strip_suffix("gb").or_else(|| v.strip_suffix('g')) {
        (n, 1024 * 1024 * 1024)
    } else if let Some(n) = v.strip_suffix('b') {
        (n, 1)
    } else {
        (v.as_str(), 1)
    };
    num.trim().parse::<f64>().ok().map(|n| (n, mult))
}

fn parse_size(v: &str) -> Option<u64> {
    parse_size_scaled(v).map(|(n, mult)| (n * mult as f64) as u64)
}

fn parse_date(v: &str) -> Option<i64> {
    let v = v.trim().to_lowercase();
    let now = chrono::Local::now();
    let days = match v.as_str() {
        "today" | "今天" => Some(0),
        "yesterday" | "昨天" => Some(1),
        "week" | "本周" | "7d" => Some(7),
        "month" | "本月" | "30d" => Some(30),
        "year" | "今年" | "365d" => Some(365),
        _ => None,
    };
    if let Some(d) = days {
        let t = now - chrono::Duration::days(d);
        return Some(t.timestamp());
    }
    if let Ok(d) = chrono::NaiveDate::parse_from_str(&v, "%Y-%m-%d") {
        return local_midnight(d);
    }
    if let Ok(y) = v.parse::<i32>() {
        if (1990..=2100).contains(&y) {
            return chrono::NaiveDate::from_ymd_opt(y, 1, 1).and_then(local_midnight);
        }
    }
    None
}

/// Local midnight for a date, without the panic `LocalResult::unwrap()` brings.
///
/// Some zones skip midnight on a DST change (and a date-only query is exactly
/// where that lands). A typed filter must never take the search thread down, so
/// a gap simply means "no such instant" and an ambiguous midnight picks the
/// earlier one.
fn local_midnight(d: chrono::NaiveDate) -> Option<i64> {
    use chrono::LocalResult;
    match d.and_hms_opt(0, 0, 0)?.and_local_timezone(chrono::Local) {
        LocalResult::Single(t) | LocalResult::Ambiguous(t, _) => Some(t.timestamp()),
        LocalResult::None => None,
    }
}

/// Cut a quoted `in:"…"` / `path:"…"` out of the raw query before splitting.
///
/// The path is the only filter value that can contain spaces, and trimming
/// quotes off a whitespace-separated token can never work: `in:"C:\Program
/// Files"` was already cut in half by then, leaving `c:\program` as the filter
/// and `files"` as a search term the user never typed.
fn take_quoted_path(raw: &str) -> (Option<String>, String) {
    let bytes = raw.as_bytes();
    for (key, len) in [("in:", 3usize), ("path:", 5)] {
        for (i, _) in raw.char_indices() {
            if i + len > bytes.len() {
                break;
            }
            if !bytes[i..i + len].eq_ignore_ascii_case(key.as_bytes()) {
                continue;
            }
            if i > 0 && !bytes[i - 1].is_ascii_whitespace() {
                continue;
            }
            let after = i + len;
            if !raw[after..].starts_with('"') {
                break; // an unquoted `in:` goes through the normal token loop
            }
            let body = &raw[after + 1..];
            let Some(end) = body.find('"') else { break };
            let value = body[..end].to_lowercase();
            let mut rest = String::with_capacity(raw.len());
            rest.push_str(&raw[..i]);
            rest.push(' ');
            rest.push_str(&body[end + 1..]);
            return (Some(value), rest);
        }
    }
    (None, raw.to_string())
}

pub fn parse(raw: &str) -> ParsedQuery {
    let mut q = ParsedQuery::default();
    let (quoted, rest) = take_quoted_path(raw);
    q.in_path = quoted;
    for token in rest.split_whitespace() {
        let lower = token.to_lowercase();
        if let Some(v) = lower.strip_prefix("ext:") {
            for e in v.split(',') {
                let e = e.trim().trim_start_matches('.');
                if !e.is_empty() {
                    q.exts.push(e.to_string());
                }
            }
        } else if let Some(v) = lower.strip_prefix("type:") {
            // `type:` is the kind filter, but "type" is also what people call
            // the extension. Recognised kind words set the kind; everything
            // else is read as one or more extensions. It used to be stored
            // verbatim and matched against neither, so `type:pdf` silently
            // widened the search to every file there is.
            match v {
                "file" | "files" | "文件" => q.kind = Some("file".to_string()),
                "folder" | "folders" | "dir" | "dirs" | "文件夹" | "目录" => {
                    q.kind = Some("folder".to_string())
                }
                other => {
                    for e in other.split(',') {
                        let e = e.trim().trim_start_matches('.');
                        if !e.is_empty() {
                            q.exts.push(e.to_string());
                        }
                    }
                }
            }
        } else if let Some(v) = lower.strip_prefix("size:") {
            if let Some(rest) = v.strip_prefix('>') {
                q.min_size = parse_size(rest);
            } else if let Some(rest) = v.strip_prefix('<') {
                q.max_size = parse_size(rest);
            } else if let Some((a, b)) = v.split_once("..").or_else(|| v.split_once('-')) {
                let right = parse_size_scaled(b);
                let unit = right.map(|(_, m)| m).unwrap_or(1);
                q.min_size = parse_size_scaled(a).map(|(n, m)| {
                    // `size:1-5mb` reads as 1 MB, not one byte: a bare number on
                    // the left borrows the unit written on the right.
                    let m = if m == 1 && unit > 1 { unit } else { m };
                    (n * m as f64) as u64
                });
                q.max_size = right.map(|(n, m)| (n * m as f64) as u64);
            } else if let Some(n) = parse_size(v) {
                q.min_size = Some(n.saturating_sub(1024));
                q.max_size = Some(n + 1024);
            }
        } else if let Some(v) = lower.strip_prefix("dm:") {
            if let Some((a, b)) = v.split_once("..") {
                // Ranges read the same way `size:` ranges do; a hyphen is not
                // usable here because dates are full of them.
                q.after = parse_date(a);
                q.before = parse_date(b);
            } else if let Some(rest) = v.strip_prefix('>') {
                q.after = parse_date(rest);
            } else if let Some(rest) = v.strip_prefix('<') {
                q.before = parse_date(rest);
            } else if let Some(t) = parse_date(v) {
                q.after = Some(t);
            }
        } else if let Some(v) = lower
            .strip_prefix("in:")
            .or_else(|| lower.strip_prefix("path:"))
        {
            q.in_path = Some(v.trim_matches('"').to_string());
        } else {
            q.terms.push(lower);
        }
    }
    q.term_masks = q.terms.iter().map(|t| term_letter_mask(t)).collect();
    q
}

fn is_boundary(prev: u8) -> bool {
    matches!(
        prev,
        b' ' | b'_' | b'-' | b'.' | b'(' | b'[' | b'+' | b',' | b'&' | b'\\' | b'/'
    )
}

/// Keep the highest of the current best and a candidate score.
fn merge_best(best: &mut Option<f64>, v: Option<f64>) {
    if let Some(v) = v {
        *best = Some(best.map_or(v, |b| b.max(v)));
    }
}

/// Case-insensitive substring search over raw bytes. ASCII letters are folded;
/// non-ASCII bytes (UTF-8 continuation / CJK) only match by exact equality,
/// which is safe because multi-byte UTF-8 never collides with ASCII letters.
///
/// The first byte is located with SIMD (`memchr2` over its two cases) instead
/// of a hand-written byte loop: a full walk is 650k paths of ~80 bytes each, so
/// the scan itself was the largest single cost of a short query — measured on
/// this machine, `chrome` spent 96 ms in path matching alone, most of it in
/// this loop.
fn find_ci(hay: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() {
        return Some(0);
    }
    if hay.len() < needle.len() {
        return None;
    }
    let lo = needle[0].to_ascii_lowercase();
    let up = needle[0].to_ascii_uppercase();
    // Positions later than this cannot hold a full match, so the search window
    // stops there instead of scanning the tail for a first byte that has no room
    // behind it.
    let last = hay.len() - needle.len();
    let mut start = 0usize;
    loop {
        let window = &hay[start..=last];
        let idx = if lo == up {
            memchr::memchr(lo, window)?
        } else {
            memchr::memchr2(lo, up, window)?
        };
        let pos = start + idx;
        let tail = &hay[pos + 1..pos + needle.len()];
        if tail
            .iter()
            .zip(&needle[1..])
            .all(|(&hb, &nc)| hb == nc || hb.to_ascii_lowercase() == nc)
        {
            return Some(pos);
        }
        start = pos + 1;
        if start > last {
            return None;
        }
    }
}

/// Case-insensitive substring check without allocation.
fn contains_ci(hay: &str, needle: &str) -> bool {
    if needle.is_empty() {
        return true;
    }
    let (h, n) = (hay.as_bytes(), needle.as_bytes());
    // For non-ASCII needles the byte-exact scan is still correct.
    h.len() >= n.len() && find_ci(h, n).is_some()
}

/// Score how well `needle` (lowercase) matches `hay` (any case — matching is
/// ASCII-case-insensitive so callers never need to allocate a lowercase copy).
/// Higher is better.
///
/// `fuzzy` enables the subsequence fallback: without it only a real
/// substring matches. Every caller now passes the user's setting through —
/// files, apps and built-in commands used to disagree about it, so turning
/// "fuzzy search" off only half worked.
pub fn match_score(hay: &str, needle: &str, fuzzy: bool) -> Option<f64> {
    if needle.is_empty() {
        return Some(0.0);
    }
    if hay.is_empty() {
        return None;
    }
    if hay.len() == needle.len() && hay.eq_ignore_ascii_case(needle) {
        return Some(1000.0);
    }
    let hay_len = hay.len() as f64;
    let hb = hay.as_bytes();
    let nb = needle.as_bytes();

    if let Some(pos) = find_ci(hb, nb) {
        let base = if pos == 0 {
            900.0
        } else if is_boundary(hb[pos - 1]) {
            830.0
        } else {
            730.0
        };
        return Some(base - pos.min(80) as f64 * 0.6 - (hay_len - needle.len() as f64) * 0.35);
    }

    // Non-ASCII (CJK) queries only match contiguously — pinyin covers the rest.
    if !needle.is_ascii() {
        return None;
    }
    if !fuzzy {
        return None;
    }

    // Subsequence match on raw bytes (ASCII needle cannot match inside a multi-byte char).
    if nb.len() > hb.len() {
        return None;
    }
    let mut hi = 0usize;
    let mut prev: Option<usize> = None;
    let mut score = 480.0f64;
    for &nc in nb {
        let nc = nc.to_ascii_lowercase();
        let mut found = None;
        while hi < hb.len() {
            let hbc = hb[hi].to_ascii_lowercase();
            if hbc == nc {
                found = Some(hi);
                hi += 1;
                break;
            }
            hi += 1;
        }
        let idx = found?;
        match prev {
            Some(p) if idx == p + 1 => score += 14.0,
            Some(p) => score -= ((idx - p - 1).min(12) as f64) * 2.5,
            None => {
                score -= (idx.min(24) as f64) * 3.0;
                if idx == 0 {
                    score += 45.0;
                } else if is_boundary(hb[idx - 1]) {
                    score += 28.0;
                }
            }
        }
        prev = Some(idx);
    }
    score -= hay_len.min(160.0) * 0.2;
    Some(score.max(1.0))
}

/// Whether a term is meant as a wildcard pattern: only when the setting is on
/// *and* the term actually carries a wildcard, so a literal `?` in a filename
/// stays searchable as a `?` until the user types a pattern on purpose.
pub fn is_pattern(term: &str) -> bool {
    term.contains('*') || term.contains('?')
}

/// `*` = any run of characters (empty included), `?` = exactly one character,
/// matched against the whole string. Anchored on purpose: `*.log` reads as
/// "ends with", `report*` as "starts with", and `*foo*` is the old "contains".
fn glob_match(hay: &str, pat: &str) -> bool {
    let h: Vec<char> = hay.chars().flat_map(char::to_lowercase).collect();
    let p: Vec<char> = pat.chars().flat_map(char::to_lowercase).collect();
    let (mut hi, mut pi) = (0usize, 0usize);
    let (mut star, mut mark) = (usize::MAX, 0usize);
    while hi < h.len() {
        if pi < p.len() && (p[pi] == '?' || p[pi] == h[hi]) {
            hi += 1;
            pi += 1;
        } else if pi < p.len() && p[pi] == '*' {
            star = pi;
            pi += 1;
            mark = hi;
        } else if star != usize::MAX {
            // Backtrack: let the last `*` swallow one more character.
            pi = star + 1;
            mark += 1;
            hi = mark;
        } else {
            return false;
        }
    }
    while pi < p.len() && p[pi] == '*' {
        pi += 1;
    }
    pi == p.len()
}

/// Score a wildcard pattern against `hay`. A pattern that starts with a
/// literal character ranks with an prefix hit, one that starts with `*` with a
/// mid-string hit — close to how the substring scores read.
fn glob_score(hay: &str, pat: &str) -> Option<f64> {
    if !glob_match(hay, pat) {
        return None;
    }
    let literal_head = pat.starts_with('*').eq(&false);
    let base = if literal_head { 860.0 } else { 800.0 };
    let slack = hay.chars().count().saturating_sub(pat.chars().count()) as f64;
    Some((base - slack.min(80.0) * 0.3).max(1.0))
}

pub struct Scorer<'a> {
    pub query: &'a ParsedQuery,
    pub usage: &'a HashMap<String, u32>,
    pub match_path: bool,
    pub pinyin: bool,
    pub fuzzy: bool,
    pub wildcard: bool,
}

impl<'a> Scorer<'a> {
    /// Score with no path prefilter — the whole-array shape the tests use.
    #[cfg(test)]
    pub fn score(&self, e: &EntryView<'_>) -> Option<f64> {
        self.score_with(e, Self::PATH_TERMS_UNKNOWN)
    }

    /// Bitmask of "this term is somewhere in this path", or `UNKNOWN`.
    ///
    /// Set only from the path arena: a clear bit means the path scan in this
    /// entry cannot succeed, so it is skipped. It is a filter, not an answer —
    /// a set bit still has to be matched, because the arena only knows the term
    /// occurs somewhere in this path, not where or with what boundaries.
    pub const PATH_TERMS_UNKNOWN: u8 = u8::MAX;

    pub fn score_with(&self, e: &EntryView<'_>, path_terms: u8) -> Option<f64> {
        let q = self.query;
        if let Some(kind) = &q.kind {
            match kind.as_str() {
                "file" if e.is_dir() => return None,
                "folder" | "dir" if !e.is_dir() => return None,
                _ => {}
            }
        }
        if !q.exts.is_empty() && (e.is_dir() || !q.exts.iter().any(|x| x.as_str() == e.ext())) {
            return None;
        }
        if let Some(min) = q.min_size {
            if e.entry().size < min {
                return None;
            }
        }
        if let Some(max) = q.max_size {
            if e.entry().size > max {
                return None;
            }
        }
        if let Some(after) = q.after {
            if e.entry().mtime < after {
                return None;
            }
        }
        if let Some(before) = q.before {
            if e.entry().mtime > before {
                return None;
            }
        }
        if let Some(p) = &q.in_path {
            // The path is stored as its two halves, so this asks both of them.
            // A term with no `\` in it cannot straddle the join, which is the
            // only case the whole-path test used to cover and these two do not.
            if !contains_ci(e.dir(), p) && !contains_ci(e.name(), p) {
                return None;
            }
        }

        let mut total = 0.0f64;
        for (ti, term) in q.terms.iter().enumerate() {
            let tmask = q.term_masks.get(ti).copied().unwrap_or(0);
            let mut best: Option<f64> = None;
            let pattern = self.wildcard && is_pattern(term);
            if pattern {
                // A pattern is a shape, not a spelling: pinyin and the
                // subsequence fallback would only produce noise here.
                merge_best(&mut best, glob_score(e.lower(), term));
                if best.is_none() && self.match_path {
                    // On a path the pattern is allowed anywhere, otherwise
                    // every path query would have to restate the whole drive.
                    // The name half has already been tried above, so what is
                    // left of "the path" here is the directories above it.
                    let loose = format!("*{term}*");
                    merge_best(&mut best, glob_score(e.dir(), &loose).map(|s| s * 0.62));
                }
                total += best?;
                continue;
            }
            // Letters required by the term must be present in name/pinyin for
            // those matches to be possible; otherwise skip straight to path
            // matching. One AND prunes most entries with zero string work.
            if tmask == 0 || (e.entry().mask & tmask) == tmask {
                merge_best(&mut best, match_score(e.lower(), term, self.fuzzy));
                if best.is_none() && self.pinyin && !e.py().is_empty() {
                    merge_best(
                        &mut best,
                        match_score(e.py(), term, self.fuzzy).map(|s| s * 0.94),
                    );
                }
                if best.is_none() && self.pinyin && !e.pyf().is_empty() {
                    merge_best(
                        &mut best,
                        match_score(e.pyf(), term, self.fuzzy).map(|s| s * 0.86),
                    );
                }
            }
            // A single ASCII letter is not information on a path: every drive
            // has an `a` in it somewhere, so matching `a` against paths turned
            // one keystroke into 638k hits (against 264k from names alone).
            // One CJK character is 3 bytes and does carry meaning, which is why
            // the test is on bytes rather than on characters.
            let in_path =
                path_terms == Self::PATH_TERMS_UNKNOWN || (ti < 8 && path_terms & (1 << ti) != 0);
            if best.is_none() && self.match_path && term.len() >= 2 && in_path {
                // On a path the term must appear as a real substring, never as
                // a subsequence — even when fuzzy search is on.
                //
                // Fuzzy is for the *name*: that is the thing the user remembers
                // and can afford to half-remember. A path is 80 bytes of drive
                // letters and folder scaffolding, so a subsequence match there
                // is almost always satisfied: measured on the 654k-entry index
                // here, `chr` went from 15,668 real hits to 271,399 "hits" with
                // path-fuzzy on — 94% of them noise, and every one of them paid
                // for a second scan of the path. Substring matching keeps the
                // useful case (`…\Chrome\…` found by `chrom`) and drops the
                // noise with it.
                //
                // The candidate's name has already failed its own match by the
                // time this runs, so what is left to search is the directory
                // half — the same bytes, without assembling a path first.
                merge_best(&mut best, match_score(e.dir(), term, false).map(|s| s * 0.62));
            }
            total += best?;
        }

        // Only reached by entries that matched every term, so assembling the
        // path here costs one allocation per *candidate*, not per entry scanned.
        let mut path = String::new();
        let usage_boost = {
            path.push_str(e.dir());
            if !path.is_empty() {
                path.push('\\');
            }
            path.push_str(e.name());
            self.usage.get(path.as_str()).copied().unwrap_or(0).min(24) as f64 * 3.2
        };
        let depth = e.dir().matches('\\').count() as f64 + 1.0;
        let depth_penalty = depth.min(12.0) * 1.6;
        let dir_bonus = if e.is_dir() { 8.0 } else { 0.0 };

        Some(total + usage_boost - depth_penalty + dir_bonus)
    }
}

pub fn kind_of(e: &EntryView<'_>) -> &'static str {
    if e.is_dir() {
        "folder"
    } else {
        "file"
    }
}

pub fn entry_to_hit(e: &EntryView<'_>, score: f64) -> SearchHit {
    SearchHit {
        id: e.path(),
        kind: kind_of(e).to_string(),
        title: e.name().to_string(),
        subtitle: e.dir().to_string(),
        path: Some(e.path()),
        icon: None,
        score,
        badge: if e.is_dir() {
            None
        } else {
            Some(e.ext().to_string())
        },
        // Size and modification time come straight out of the index entry, so
        // the row can say how big a file is and when it changed without a
        // stat() per hit. A folder carries no size (0 would read as "empty").
        meta: Some(if e.is_dir() {
            serde_json::json!({ "mtime": e.entry().mtime })
        } else {
            serde_json::json!({ "size": e.entry().size, "mtime": e.entry().mtime })
        }),
    }
}

/// One scored entry, ordered so that "better" is `Greater`.
///
/// The index is the tie-break on purpose: scores collide constantly (two files
/// with the same name in equally deep folders score identically), and an
/// unstable sort over a 500k-element vector used to shuffle those ties between
/// two identical queries — the list visibly reordered while only the arrow keys
/// had been pressed.
#[derive(Clone, Copy, PartialEq)]
struct Cand {
    score: f64,
    idx: u32,
}

impl Cand {
    #[inline]
    fn better_than(&self, other: &Cand) -> bool {
        match self.score.partial_cmp(&other.score) {
            Some(std::cmp::Ordering::Greater) => true,
            Some(std::cmp::Ordering::Equal) => self.idx < other.idx,
            _ => false,
        }
    }
}

impl Eq for Cand {}

impl PartialOrd for Cand {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for Cand {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        if self.better_than(other) {
            std::cmp::Ordering::Greater
        } else if other.better_than(self) {
            std::cmp::Ordering::Less
        } else {
            std::cmp::Ordering::Equal
        }
    }
}

/// The best `keep` candidates seen so far, as a min-heap over `Cand`.
///
/// A query like `d` matches half a million paths, so collecting every hit and
/// sorting them cost two 500k-element allocations plus two sorts per keystroke —
/// 120–390 ms measured on the 574k-entry index. The list only ever shows the
/// first screenful, so the pass now keeps a heap of `limit * 4` and every entry
/// that cannot beat the current worst is rejected by one comparison.
struct TopK {
    keep: usize,
    heap: std::collections::BinaryHeap<std::cmp::Reverse<Cand>>,
}

impl TopK {
    fn new(keep: usize) -> Self {
        TopK {
            keep: keep.max(1),
            heap: std::collections::BinaryHeap::with_capacity(keep.max(1) + 1),
        }
    }

    #[inline]
    fn push(&mut self, c: Cand) {
        if self.heap.len() < self.keep {
            self.heap.push(std::cmp::Reverse(c));
            return;
        }
        // `peek` on the reversed heap is the worst candidate kept so far.
        if let Some(std::cmp::Reverse(worst)) = self.heap.peek() {
            if !c.better_than(worst) {
                return;
            }
        }
        self.heap.pop();
        self.heap.push(std::cmp::Reverse(c));
    }

    /// Merge another thread's heap into this one.
    fn merge(&mut self, other: TopK) {
        for std::cmp::Reverse(c) in other.heap.into_vec() {
            self.push(c);
        }
    }

    /// Best first.
    fn into_sorted(self) -> Vec<Cand> {
        let mut v: Vec<Cand> = self
            .heap
            .into_vec()
            .into_iter()
            .map(|std::cmp::Reverse(c)| c)
            .collect();
        v.sort_unstable_by(|a, b| b.cmp(a));
        v
    }
}

/// The whole-array search. Only the tests need this shape now; the command
/// goes through `search_entries_in`, which can also narrow.
#[cfg(test)]
pub fn search_entries(store: &Store, scorer: &Scorer, limit: usize) -> (Vec<SearchHit>, usize) {
    let (hits, total, _) = search_entries_in(store, scorer, limit, None);
    (hits, total)
}

/// Whether `next` is the same query with more typed at the end of it.
///
/// Every character added to a *plain* line can only remove candidates: a term
/// matches as a substring or a subsequence, and both are monotone in the
/// needle. So the previous query's hits are a sound candidate set for this one,
/// which is what makes typing the sixth character of `chrome` cheaper than the
/// first — 78k candidates instead of 592k.
///
/// Everything that re-reads the line as a whole is excluded: a quote, a glob, a
/// `ext:`/`size:` filter, a comparison. Those can make one more character
/// *widen* the set (`*.md` is narrower than `*.mdx`'s prefix but `-` after
/// `ext:` flips intent), and a wrong narrowing is a missing result — the one
/// failure mode a launcher cannot have.
pub fn narrows_from(prev: &str, next: &str) -> bool {
    let p = prev.trim().to_lowercase();
    let n = next.trim().to_lowercase();
    if p.is_empty() || n.len() <= p.len() || !n.starts_with(&p) {
        return false;
    }
    let plain = |s: &str| {
        !s.chars().any(|c| {
            matches!(
                c,
                '"' | '\'' | '*' | '?' | ':' | '>' | '<' | '|' | '(' | ')' | '[' | ']' | '~'
            )
        })
    };
    plain(&p) && plain(&n)
}

/// The candidate set of a narrowed search: the previous query's hits plus
/// whatever was appended to the index since.
///
/// Appends only ever land at the end of the entry list, so an old slot still
/// points at the same entry; anything the watcher added while the user was
/// typing is in `tail`. That is what keeps the shortcut honest without
/// freezing the index for the length of one word.
#[derive(Clone)]
pub struct Only<'a> {
    pub slots: &'a [u32],
    pub tail: std::ops::Range<usize>,
}

/// The full search, optionally over a candidate subset, plus the slots that
/// matched so the caller can narrow from them on the next keystroke.
/// The whole-array search without a path prefilter — tests only.
#[cfg(test)]
pub fn search_entries_in(
    store: &Store,
    scorer: &Scorer,
    limit: usize,
    only: Option<Only<'_>>,
) -> (Vec<SearchHit>, usize, Vec<u32>) {
    search_entries_with_arena(store, scorer, limit, only, None)
}

/// Same search, with the entry path arena available as a prefilter.
///
/// The arena is only a gate on the path probe: entries whose path provably
/// lacks a term skip that probe, everything else scores exactly as before.
/// Same search without a cancel probe — kept for tests and callers that run a
/// scan to completion on purpose (`do_search` uses the cancellable form).
#[allow(dead_code)]
pub fn search_entries_with_arena(
    store: &Store,
    scorer: &Scorer,
    limit: usize,
    only: Option<Only<'_>>,
    arena: Option<&crate::index::PathArena>,
) -> (Vec<SearchHit>, usize, Vec<u32>) {
    search_entries_cancellable(store, scorer, limit, only, arena, None)
        .expect("no cancel probe was passed, so the scan cannot abort")
}

/// Same search, but it can be abandoned mid-scan.
///
/// `cancel` is `(generation counter, my generation)`: the scan reads the counter
/// every 1024 entries and gives up as soon as a newer query has started. Returns
/// `None` when it was abandoned — the caller must then drop the result instead of
/// publishing it, because the match list it collected is partial.
pub fn search_entries_cancellable(
    store: &Store,
    scorer: &Scorer,
    limit: usize,
    only: Option<Only<'_>>,
    arena: Option<&crate::index::PathArena>,
    cancel: Option<(&std::sync::atomic::AtomicU64, u64)>,
) -> Option<(Vec<SearchHit>, usize, Vec<u32>)> {
    // The arena pass costs about 1.5 ms whatever the query, because it walks the
    // directory table once for every entry — and a path probe is ~60 ns, so the
    // pass only pays for itself once the scan covers tens of thousands of
    // entries. A narrowed search over the tail of the previous hit list is
    // usually far below that, so it skips the prefilter and probes directly.
    const ARENA_MIN_SCAN: usize = 40_000;
    let scanned = match &only {
        Some(o) => {
            let end = o.tail.end.min(store.len()).max(o.tail.start);
            o.slots.len() + (end - o.tail.start)
        }
        None => store.len(),
    };
    // Only worth computing when the scorer would probe paths at all, when the
    // scan is big enough to amortise it, and only for terms the run uses (the
    // 8-bit mask caps it at eight).
    let path_bits = match arena {
        Some(a)
            if scorer.match_path
                && a.len() == store.len()
                && scanned >= ARENA_MIN_SCAN
                && scorer.query.terms.iter().any(|t| t.len() >= 2) =>
        {
            let terms: Vec<&str> = scorer
                .query
                .terms
                .iter()
                .map(|t| t.as_str())
                .take(8)
                .collect();
            Some(a.term_bits(&terms))
        }
        _ => None,
    };
    let keep = limit.max(1).saturating_mul(4);
    // Cancellation is polled per 1024 entries: an atomic load per entry would be
    // readable in a hot loop that already costs ~60 ns per path probe, and one
    // poll per block is still far below a frame.
    let aborted = std::sync::atomic::AtomicBool::new(false);
    let alive = || match cancel {
        Some((gen, mine)) => gen.load(std::sync::atomic::Ordering::Relaxed) == mine,
        None => true,
    };
    let init = || (TopK::new(keep), 0usize, Vec::<u32>::new());
    let one = |acc: (TopK, usize, Vec<u32>), i: u32| {
        if i & 1023 == 0 && !alive() {
            aborted.store(true, std::sync::atomic::Ordering::Relaxed);
            return acc;
        }
        let (mut top, n, mut matched) = acc;
        let bits = match path_bits.as_ref() {
            Some(b) => b[i as usize],
            None => Scorer::PATH_TERMS_UNKNOWN,
        };
        match scorer.score_with(&store.view(i as usize), bits) {
            Some(score) => {
                top.push(Cand { score, idx: i });
                matched.push(i);
                (top, n + 1, matched)
            }
            None => (top, n, matched),
        }
    };
    let join = |mut a: (TopK, usize, Vec<u32>), b: (TopK, usize, Vec<u32>)| {
        a.0.merge(b.0);
        a.2.extend(b.2);
        (a.0, a.1 + b.1, a.2)
    };

    let (top, total, matched) = match only {
        Some(only) => {
            let end = only.tail.end.min(store.len()).max(only.tail.start);
            only.slots
                .par_iter()
                .copied()
                .chain(
                    (only.tail.start..end)
                        .map(|i| i as u32)
                        .collect::<Vec<_>>()
                        .into_par_iter(),
                )
                .fold(init, one)
                .reduce(init, join)
        }
        None => (0..store.len() as u32)
            .into_par_iter()
            .fold(init, one)
            .reduce(init, join),
    };

    let hits = top
        .into_sorted()
        .into_iter()
        .take(limit)
        .map(|c| entry_to_hit(&store.view(c.idx as usize), c.score))
        .collect();
    if aborted.load(std::sync::atomic::Ordering::Relaxed) {
        // A partial match list must never reach the caller: the next query would
        // narrow against rows that were never scored.
        return None;
    }
    Some((hits, total, matched))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;
    use std::path::Path;

    /// A tiny tree with the three name shapes that matter: an all-lowercase
    /// name (no lowercase copy is stored), a mixed-case one (a copy is), and a
    /// CJK one (pinyin fields exist).
    fn tree(tag: &str) -> TempDir {
        let dir = TempDir::new(&format!("kestrel-search-{tag}"));
        std::fs::create_dir_all(dir.join("docs")).expect("docs");
        std::fs::write(dir.join("README.TXT"), b"hello").expect("file");
        std::fs::write(dir.join("docs").join("plain.md"), b"hi").expect("file");
        std::fs::write(dir.join("docs").join("会议记录.txt"), b"hi").expect("file");
        dir
    }

    fn entries(dir: &Path) -> Store {
        crate::index::store_from(
            ["README.TXT", r"docs\plain.md", r"docs\会议记录.txt", "docs"]
                .iter()
                .map(|p| crate::index::make_entry(&dir.join(p)).expect("entry"))
                .collect(),
        )
    }

    fn run(dir: &Path, raw: &str, match_path: bool) -> Vec<SearchHit> {
        let q = parse(raw);
        let usage = HashMap::new();
        let scorer = Scorer {
            query: &q,
            usage: &usage,
            match_path,
            pinyin: true,
            fuzzy: true,
            wildcard: false,
        };
        let entries = entries(dir);
        search_entries(&entries, &scorer, 20).0
    }

    fn titles(hits: &[SearchHit]) -> Vec<&str> {
        hits.iter().map(|h| h.title.as_str()).collect()
    }

    #[test]
    fn matches_a_mixed_case_name_case_insensitively() {
        let dir = tree("upper");
        let hits = run(&dir, "readme", true);
        assert!(
            titles(&hits).contains(&"README.TXT"),
            "got {:?}",
            titles(&hits)
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// The lowercase copy is only stored when it differs from the name; this
    /// is the branch where it does not exist and the name has to be used.
    #[test]
    fn matches_a_name_that_is_already_lowercase() {
        let dir = tree("lower");
        let hits = run(&dir, "plain", true);
        assert!(
            titles(&hits).contains(&"plain.md"),
            "got {:?}",
            titles(&hits)
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn matches_a_cjk_name_by_its_pinyin_initials() {
        let dir = tree("pinyin");
        let hits = run(&dir, "hyjl", true);
        assert!(
            titles(&hits).contains(&"会议记录.txt"),
            "got {:?}",
            titles(&hits)
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Plain ASCII has to reach an accented name. Fuzzy is off here on purpose:
    /// only a real substring counts, so this stays red if the pinyin fields
    /// still drop the accented letter.
    #[test]
    fn an_accented_name_matches_plain_ascii_input() {
        let dir = tree("accent");
        std::fs::write(dir.join("café.txt"), b"x").expect("file");
        let entry = crate::index::make_entry(&dir.join("café.txt")).expect("entry");

        let q = parse("cafe");
        let usage = HashMap::new();
        let scorer = Scorer {
            query: &q,
            usage: &usage,
            match_path: false,
            pinyin: true,
            fuzzy: false,
            wildcard: false,
        };
        let store = crate::index::store_from(vec![entry]);
        let entry = store.view(0);
        assert!(
            scorer.score(&entry).is_some(),
            "py={:?} pyf={:?}",
            entry.py(),
            entry.pyf()
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// `in:` reads the parent directory, which is now sliced out of the path
    /// rather than stored — the filter has to keep behaving identically.
    #[test]
    fn filters_by_parent_directory() {
        let dir = tree("inpath");
        let hits = run(&dir, "in:docs", true);
        let got = titles(&hits);
        assert!(got.contains(&"plain.md"), "got {got:?}");
        assert!(got.contains(&"会议记录.txt"), "got {got:?}");
        assert!(
            !got.contains(&"README.TXT"),
            "README is not under docs: {got:?}"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn filters_by_extension() {
        let dir = tree("ext");
        let hits = run(&dir, "ext:md", true);
        let got = titles(&hits);
        assert_eq!(got, vec!["plain.md"], "got {got:?}");

        // Extensions are stored lowercased, so an uppercase name still matches.
        let hits = run(&dir, "ext:txt", true);
        assert!(
            titles(&hits).contains(&"README.TXT"),
            "got {:?}",
            titles(&hits)
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_hit_shows_its_parent_directory_as_the_subtitle() {
        let dir = tree("hit");
        let entries = entries(&dir);
        let e = entries
            .iter()
            .find(|e| e.name() == "plain.md")
            .expect("entry");
        let hit = entry_to_hit(&e, 1.0);
        assert_eq!(hit.title, "plain.md");
        assert_eq!(hit.subtitle, e.dir());
        assert!(
            hit.subtitle.ends_with("docs"),
            "subtitle was {:?}",
            hit.subtitle
        );
        assert_eq!(hit.path.as_deref(), Some(e.path().as_str()));
        assert_eq!(hit.badge.as_deref(), Some("md"));
    }

    /// The row shows the file's size and date, and both have to come from the
    /// index entry — a stat() per hit would put the disk back in the search
    /// path. A folder has no size to report.
    #[test]
    fn entry_hit_carries_size_and_mtime() {
        let dir = tree("meta");
        let list = entries(&dir);
        let file = list.iter().find(|e| e.name() == "plain.md").expect("file");
        let hit = entry_to_hit(&file, 1.0);
        let meta = hit.meta.as_ref().expect("meta");
        assert_eq!(meta["size"].as_u64(), Some(file.entry().size));
        assert_eq!(meta["mtime"].as_i64(), Some(file.entry().mtime));

        let folder = list.iter().find(|e| e.is_dir()).expect("folder");
        let hit = entry_to_hit(&folder, 1.0);
        let meta = hit.meta.as_ref().expect("meta");
        assert!(meta.get("size").is_none(), "a folder has no size");
        assert_eq!(meta["mtime"].as_i64(), Some(folder.entry().mtime));
    }

    /// Run real queries against a real index file. Skipped unless
    /// `KESTREL_INDEX` points at one, because it needs ~700k entries to say
    /// anything useful.
    ///
    /// ```text
    /// KESTREL_INDEX=%APPDATA%\com.kestrel.launcher\index.bin cargo test --lib \
    ///   smoke_against_a_real_index -- --ignored --nocapture
    /// ```
    #[test]
    #[ignore = "needs KESTREL_INDEX pointing at a real index.bin"]
    fn smoke_against_a_real_index() {
        let path = match std::env::var("KESTREL_INDEX") {
            Ok(p) => p,
            Err(_) => return,
        };
        let index = crate::index::Index::new();
        let t0 = std::time::Instant::now();
        assert!(
            crate::index::load(&index, Path::new(&path)).is_some(),
            "load failed"
        );
        println!("loaded {} entries in {:?}", index.count(), t0.elapsed());

        let usage = HashMap::new();
        // Ad-hoc probes for investigating a "cannot find X" report:
        //   KESTREL_QUERY="foo,bar" cargo test --lib smoke_against_a_real_index \
        //     -- --ignored --nocapture
        let extra: Vec<String> = std::env::var("KESTREL_QUERY")
            .map(|v| v.split(',').map(|s| s.trim().to_string()).collect())
            .unwrap_or_default();
        let queries: Vec<String> = [
            "a",
            "report",
            "会议",
            "hyjl",
            "in:downloads",
            "ext:rs log",
            "设置",
        ]
        .iter()
        .map(|s| s.to_string())
        .chain(extra)
        .collect();
        for raw in queries {
            let raw = raw.as_str();
            let q = parse(raw);
            let scorer = Scorer {
                query: &q,
                usage: &usage,
                match_path: true,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };
            let store = index.store.read();
            let t = std::time::Instant::now();
            let (hits, total) = search_entries(&store, &scorer, 10);
            println!(
                "{raw:>16} -> {total} matched, top {} in {:?}: {:?}",
                hits.len(),
                t.elapsed(),
                hits.iter().take(3).map(|h| &h.title).collect::<Vec<_>>()
            );
        }
    }

    #[test]
    fn wildcard_matching_is_anchored() {
        // Anchored on the whole name: `*.log` is a suffix test, `x*` a prefix
        // test, and `*x*` the old "contains" behaviour.
        assert!(glob_match("report.log", "*.log"));
        assert!(glob_match("report.log", "rep*"));
        assert!(glob_match("report.log", "rep?rt.log"));
        assert!(glob_match("report.log", "*port*"));
        assert!(!glob_match("report.log", "log*"));
        assert!(!glob_match("report.log", "*.md"));
        // A pattern must not swallow more characters than `?` promises.
        assert!(!glob_match("rep.log", "rep??log"));
        // CJK: `?` counts characters, not bytes.
        assert!(glob_match("会议记录.txt", "会议?录*"));
        assert!(glob_match("会议记录.txt", "*记录*"));
        // Case-insensitive, like every other matcher here.
        assert!(glob_match("README.TXT", "*.txt"));
    }

    /// A filter on its own is still a query. `size:>10mb` used to skip the file
    /// search entirely, so the panel answered "nothing found" to a question it
    /// had never asked the index.
    #[test]
    fn a_filter_on_its_own_still_counts_as_a_file_query() {
        for raw in [
            "size:>10mb",
            "size:5mb",
            "size:1-5mb",
            "dm:today",
            "dm:>2026-01-01",
            "dm:2026-01-01..2026-02-01",
            "report",
            "ext:md",
            "type:file",
            "in:docs",
        ] {
            assert!(parse(raw).filters_files(), "{raw} should search files");
        }
        assert!(!parse("").filters_files(), "an empty query is not a filter");
    }

    /// The one filter value that can hold a space has to be cut out before the
    /// query is split; trimming quotes per token left `c:\program` behind and
    /// turned the tail into a search term.
    #[test]
    fn a_quoted_in_filter_keeps_its_spaces() {
        let q = parse(r#"in:"C:\Program Files" report"#);
        assert_eq!(q.in_path.as_deref(), Some(r"c:\program files"));
        assert_eq!(q.terms, vec!["report".to_string()]);
        // Still works unquoted, and `path:` is the same filter.
        assert_eq!(parse("in:docs").in_path.as_deref(), Some("docs"));
        assert_eq!(
            parse(r#"path:"D:\a b""#).in_path.as_deref(),
            Some(r"d:\a b")
        );
    }

    #[test]
    fn a_size_range_takes_its_unit_from_the_right_hand_side() {
        // `1-5mb` reads as 1 MB..5 MB, not 1 byte..5 MB.
        let q = parse("size:1-5mb");
        assert_eq!(q.min_size, Some(1024 * 1024));
        assert_eq!(q.max_size, Some(5 * 1024 * 1024));
        // Both sides explicit: untouched.
        let q = parse("size:1kb-5mb");
        assert_eq!(q.min_size, Some(1024));
        assert_eq!(q.max_size, Some(5 * 1024 * 1024));
        // No unit anywhere: plain bytes.
        let q = parse("size:100-200");
        assert_eq!((q.min_size, q.max_size), (Some(100), Some(200)));
    }

    #[test]
    fn a_date_range_sets_both_bounds() {
        let q = parse("dm:2026-01-01..2026-02-01");
        assert!(q.after.is_some(), "after missing");
        assert!(q.before.is_some(), "before missing");
        assert!(q.after < q.before);
    }

    /// A date-only filter used to `unwrap()` the local-time result, which
    /// panics in any zone that skips or repeats midnight on a DST change. The
    /// helper has to answer, not abort the search thread.
    #[test]
    fn a_date_filter_never_panics_on_an_odd_local_midnight() {
        for raw in [
            "dm:2026-03-29",
            "dm:<2026-03-29",
            "dm:>2026-10-25",
            "dm:2026",
        ] {
            let q = parse(raw);
            assert!(q.after.is_some() || q.before.is_some(), "{raw} was dropped");
        }
        assert_eq!(parse("dm:not-a-date").after, None);
    }

    #[test]
    fn a_term_is_a_pattern_only_when_it_has_a_wildcard() {
        assert!(is_pattern("*.log"));
        assert!(is_pattern("a?c"));
        assert!(!is_pattern("report.log"));
        // With the switch off nothing is a pattern: `a?c*` is then a literal
        // string no file can carry on Windows, so it must match nothing.
        let dir = tree("wildcard-off");
        std::fs::write(dir.join("abc.md"), b"x").expect("file");
        let store = crate::index::store_from(vec![
            crate::index::make_entry(&dir.join("abc.md")).expect("entry"),
        ]);
        let e = store.view(0);
        for (on, expect_hit) in [(true, true), (false, false)] {
            let q = parse("a?c*");
            let scorer = Scorer {
                query: &q,
                usage: &HashMap::new(),
                match_path: false,
                pinyin: false,
                fuzzy: true,
                wildcard: on,
            };
            assert_eq!(
                scorer.score(&e).is_some(),
                expect_hit,
                "wildcard={on} on abc.md"
            );
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// `type:pdf` used to be stored as a kind name that matched none of the
    /// branches, so the filter did nothing at all and the query came back as
    /// "every file on the disk". A kind word still means kind, anything else
    /// is an extension.
    #[test]
    fn an_unknown_type_is_read_as_an_extension() {
        let q = parse("type:pdf");
        assert_eq!(q.kind, None);
        assert_eq!(q.exts, vec!["pdf".to_string()]);

        let q = parse("type:.PNG,jpg");
        assert_eq!(q.kind, None);
        assert_eq!(q.exts, vec!["png".to_string(), "jpg".to_string()]);

        for word in ["file", "files", "文件"] {
            assert_eq!(
                parse(&format!("type:{word}")).kind.as_deref(),
                Some("file"),
                "{word}"
            );
        }
        for word in ["folder", "dir", "dirs", "文件夹", "目录"] {
            assert_eq!(
                parse(&format!("type:{word}")).kind.as_deref(),
                Some("folder"),
                "{word}"
            );
        }
    }

    /// A synthetic corpus: `n` files whose names and depths collide on purpose,
    /// because ties are exactly where a bounded top-K can differ from a full
    /// sort if the tie-break is not written down.
    fn corpus(n: usize) -> Store {
        let entries: Vec<crate::index::PendingEntry> = (0..n)
            .map(|i| {
                let depth = i % 7;
                let dir = (0..depth)
                    .map(|d| format!("d{}", d))
                    .collect::<Vec<_>>()
                    .join(r"\");
                let prefix = if dir.is_empty() {
                    r"C:".to_string()
                } else {
                    format!(r"C:\{dir}")
                };
                let name = format!("report{}.txt", i % 40);
                let path: std::sync::Arc<str> = std::sync::Arc::from(format!(r"{prefix}\{name}"));
                crate::index::PendingEntry::new(
                    path,
                    &name,
                    None,
                    "txt",
                    "",
                    "",
                    false,
                    (i as u64) * 7,
                    0,
                    0,
                )
            })
            .collect();
        crate::index::store_from(entries)
    }

    fn brute_force(entries: &Store, raw: &str, limit: usize) -> Vec<String> {
        let q = parse(raw);
        let usage = HashMap::new();
        let scorer = Scorer {
            query: &q,
            usage: &usage,
            match_path: true,
            pinyin: true,
            fuzzy: true,
            wildcard: false,
        };
        let mut all: Vec<(f64, usize)> = entries
            .iter()
            .enumerate()
            .filter_map(|(i, e)| scorer.score(&e).map(|s| (s, i)))
            .collect();
        // Same order the heap is supposed to produce: score first, index as the
        // tie-break so two identical queries can never swap rows.
        all.sort_by(|a, b| {
            b.0.partial_cmp(&a.0)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then(a.1.cmp(&b.1))
        });
        all.into_iter()
            .take(limit)
            .map(|(_, i)| entries.view(i).path())
            .collect()
    }

    /// The bounded heap must return exactly what the old collect-and-sort did,
    /// for a query with far more matches than the heap keeps.
    #[test]
    fn the_bounded_heap_agrees_with_a_full_sort() {
        let entries = corpus(4000);
        for raw in ["report", "report3", "txt", "d3"] {
            for limit in [1usize, 5, 20, 60] {
                let q = parse(raw);
                let usage = HashMap::new();
                let scorer = Scorer {
                    query: &q,
                    usage: &usage,
                    match_path: true,
                    pinyin: true,
                    fuzzy: true,
                    wildcard: false,
                };
                let got: Vec<String> = search_entries(&entries, &scorer, limit)
                    .0
                    .into_iter()
                    .map(|h| h.id)
                    .collect();
                assert_eq!(
                    got,
                    brute_force(&entries, raw, limit),
                    "{raw} limit={limit}"
                );
            }
        }
    }

    /// Two identical queries have to produce the same list, in the same order —
    /// an unstable sort over ties used to reshuffle the panel between runs.
    #[test]
    fn repeated_queries_keep_their_order() {
        let entries = corpus(2000);
        let q = parse("report1");
        let usage = HashMap::new();
        let scorer = Scorer {
            query: &q,
            usage: &usage,
            match_path: true,
            pinyin: true,
            fuzzy: true,
            wildcard: false,
        };
        let first: Vec<String> = search_entries(&entries, &scorer, 40)
            .0
            .into_iter()
            .map(|h| h.id)
            .collect();
        for _ in 0..5 {
            let again: Vec<String> = search_entries(&entries, &scorer, 40)
                .0
                .into_iter()
                .map(|h| h.id)
                .collect();
            assert_eq!(first, again);
        }
    }

    /// A path matches as a substring, a name also as a subsequence.
    ///
    /// Fuzzy search is a promise about the *name*: half-remembering `nope` as
    /// `npb` has to find `nope.bin`. On a path the same looseness is a promise
    /// to match almost everything — 94% of the hits for `chr` on this machine's
    /// index came from path subsequences — so the path branch is substring-only
    /// even while the setting is on.
    #[test]
    fn the_path_matches_as_a_substring_only_while_names_stay_fuzzy() {
        let dir = TempDir::new("kestrel-path");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("alphabet")).expect("dir");
        std::fs::write(dir.join("alphabet").join("nope.bin"), b"x").expect("file");
        let entries = crate::index::store_from(
            crate::index::make_entry(&dir.join("alphabet").join("nope.bin"))
                .into_iter()
                .collect(),
        );
        let usage = HashMap::new();
        let hits = |raw: &str| {
            let q = parse(raw);
            let scorer = Scorer {
                query: &q,
                usage: &usage,
                match_path: true,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };
            search_entries(&entries, &scorer, 10).0
        };
        assert_eq!(hits("phab").len(), 1, "路径里的子串必须命中：alphabet");
        assert!(
            hits("abt").is_empty(),
            "路径里的子序列不得命中：abt 只在 alphabet 里跳着出现"
        );
        assert_eq!(hits("npb").len(), 1, "文件名仍走模糊匹配：npb -> nope.bin");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A scan that has been superseded must give up, and it must not hand back a
    /// half-scored match list: the next keystroke narrows against it.
    #[test]
    fn a_superseded_scan_gives_up_without_a_partial_list() {
        use std::sync::atomic::AtomicU64;

        let dir = TempDir::new("kestrel-cancel");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("dir");
        for i in 0..80 {
            std::fs::write(dir.join(format!("ch{i:02}.txt")), b"x").expect("file");
        }
        let entries = crate::index::store_from(
            std::fs::read_dir(&dir)
                .expect("read")
                .filter_map(|e| crate::index::make_entry(&e.ok()?.path()))
                .collect(),
        );
        assert!(entries.len() >= 80);
        let usage = HashMap::new();
        let q = parse("ch");
        let scorer = Scorer {
            query: &q,
            usage: &usage,
            match_path: false,
            pinyin: true,
            fuzzy: true,
            wildcard: false,
        };

        let gen = AtomicU64::new(7);
        // The scan is still current: it finishes and says so.
        let live = search_entries_cancellable(&entries, &scorer, 10, None, None, Some((&gen, 7)));
        let (hits, total, _) = live.expect("同代扫描必须跑完");
        assert_eq!(hits.len(), 10);
        assert_eq!(total, 80);

        // A newer keystroke already claimed generation 8: this one stops.
        let stale = search_entries_cancellable(&entries, &scorer, 10, None, None, Some((&gen, 6)));
        assert!(stale.is_none(), "被取代的扫描不得返回结果");

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// The whole point of narrowing: fewer candidates, the same answer.
    #[test]
    fn a_narrowed_search_agrees_with_a_full_one_on_every_keystroke() {
        let dir = TempDir::new("kestrel-narrow");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("chrome-profile")).expect("dir");
        let names: Vec<String> = (0..40).map(|i| format!("ch{i:02}.txt")).collect();
        for n in &names {
            std::fs::write(dir.join(n), b"x").expect("file");
        }
        for extra in [
            "chrome.exe",
            "chromium.md",
            "abc.txt",
            "chat.log",
            "chrome-source.rs",
        ] {
            std::fs::write(dir.join(extra), b"x").expect("file");
        }
        let entries = crate::index::store_from(
            std::fs::read_dir(&dir)
                .expect("read")
                .filter_map(|e| crate::index::make_entry(&e.ok()?.path()))
                .chain([crate::index::make_entry(&dir.join("chrome-profile")).expect("entry")])
                .collect(),
        );
        assert!(entries.len() > 40);

        let usage = HashMap::new();
        let mut prev: Option<Vec<u32>> = None;
        for raw in ["c", "ch", "chr", "chro", "chrom", "chrome", "chrome."] {
            let q = parse(raw);
            let scorer = Scorer {
                query: &q,
                usage: &usage,
                match_path: false,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };
            let (full, full_total, full_matched) = search_entries_in(&entries, &scorer, 10, None);
            let only = prev.as_ref().map(|p| Only {
                slots: p,
                tail: entries.len()..entries.len(),
            });
            let (near, near_total, near_matched) = search_entries_in(&entries, &scorer, 10, only);
            assert_eq!(
                full.iter().map(|h| h.id.clone()).collect::<Vec<_>>(),
                near.iter().map(|h| h.id.clone()).collect::<Vec<_>>(),
                "{raw} 收窄后的行必须与全量一致"
            );
            assert_eq!(full_total, near_total, "{raw} 命中总数必须一致");
            assert_eq!(full_matched.len(), near_matched.len());
            let mut a = full_matched;
            let mut b = near_matched;
            a.sort_unstable();
            b.sort_unstable();
            assert_eq!(a, b, "{raw} 候选集合必须一致");
            prev = Some(a);
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// The watcher keeps inserting while you type. Appends only land at the
    /// end, so a narrowed search must also read the tail instead of pretending
    /// the index froze — a file that arrives mid-word has to be found.
    #[test]
    fn a_narrowed_search_still_sees_entries_appended_meanwhile() {
        let dir = tree("narrow-tail");
        let mut entries = crate::index::store_from(
            std::fs::read_dir(&dir)
                .expect("read")
                .filter_map(|e| crate::index::make_entry(&e.ok()?.path()))
                .collect(),
        );
        let usage = HashMap::new();
        let score = |raw: &str| Scorer {
            query: Box::leak(Box::new(parse(raw))),
            usage: &usage,
            match_path: false,
            pinyin: true,
            fuzzy: true,
            wildcard: false,
        };

        let base_len = entries.len();
        let (_, _, prev) = search_entries_in(&entries, &score("chr"), 10, None);

        // The user holds one key down; the watcher drops a match on disk.
        std::fs::write(dir.join("chrome-late.txt"), b"x").expect("file");
        entries.push(crate::index::make_entry(&dir.join("chrome-late.txt")).expect("entry"));

        let (hits, total, _) = search_entries_in(
            &entries,
            &score("chrom"),
            50,
            Some(Only {
                slots: &prev,
                tail: base_len..entries.len(),
            }),
        );
        let ids: Vec<&str> = hits.iter().map(|h| h.id.as_str()).collect();
        assert!(
            ids.iter().any(|id| id.ends_with("chrome-late.txt")),
            "追加的文件必须被收窄搜到：{ids:?}"
        );

        let (full, full_total) = search_entries(&entries, &score("chrom"), 50);
        assert_eq!(full_total, total, "命中总数必须与全量一致");
        assert_eq!(
            full.iter().map(|h| h.id.clone()).collect::<Vec<_>>(),
            hits.iter().map(|h| h.id.clone()).collect::<Vec<_>>(),
            "行序也必须与全量一致"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// One more character only ever removes candidates — but only on a line
    /// that does not switch mode under it.
    #[test]
    fn a_narrowing_is_only_claimed_where_it_is_true() {
        assert!(narrows_from("chr", "chro"));
        assert!(narrows_from("Chrome", "chrome x"));
        assert!(!narrows_from("chro", "chr"), "删字不是收窄");
        assert!(narrows_from("chr", "chrx"), "多打了一个字也是收窄");
        assert!(!narrows_from("chr", "chx"), "同长度、改字都不是收窄");
        assert!(!narrows_from("abcdef", "abc"), "更短不是收窄");
        assert!(!narrows_from("", "c"), "空查询给的是建议页，不是命中集");
        assert!(!narrows_from("*.md", "*.mdx"), "通配符整行重读");
        assert!(!narrows_from("ext:txt a", "ext:txt ab"), "过滤器整行重读");
        assert!(!narrows_from("size:>1m", "size:>1mb"), "比较符整行重读");
        assert!(!narrows_from("\"a b", "\"a bc"), "引号里的空格不是分隔符");
        assert!(!narrows_from("chr", "chr "), "只加空格不改变命中集");
    }

    /// Where a full-index query actually spends its time.
    ///
    /// Ignored by default — it needs the live index this machine built, so it
    /// only runs on purpose:
    /// `cargo test --release --lib bench_real_index -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn bench_real_index() {
        use std::time::Instant;
        let appdata = std::env::var("APPDATA").expect("APPDATA");
        let file = Path::new(&appdata)
            .join("com.kestrel.launcher")
            .join("index.bin");
        if !file.exists() {
            eprintln!("no index at {}", file.display());
            return;
        }
        let index = crate::index::Index::new();
        let t0 = Instant::now();
        let ver = crate::index::load(&index, &file);
        eprintln!("load {:?} -> {:?}", t0.elapsed(), ver);
        let store = index.store.read();
        let entries = &store;
        eprintln!("entries = {}", entries.len());

        for term in ["c", "chr", "chrom", "chrome", "zzzzzz"] {
            let tmask = term.bytes().fold(0u32, |m, b| m | 1 << (b - b'a'));
            let t = Instant::now();
            let mut n = 0usize;
            for e in entries.iter() {
                if e.entry().mask & tmask == tmask {
                    n += 1;
                }
            }
            eprintln!("mask  {:<10} {:>9.2?} pass={}", term, t.elapsed(), n);
        }

        for term in ["c", "chr", "chrom", "chrome", "zzzzzz"] {
            let q = parse(term);
            for (mp, fz) in [(true, true), (false, true), (true, false)] {
                let usage = HashMap::new();
                let scorer = Scorer {
                    query: &q,
                    usage: &usage,
                    match_path: mp,
                    pinyin: true,
                    fuzzy: fz,
                    wildcard: false,
                };
                let _ = search_entries_in(entries, &scorer, 60, None);
                let t = Instant::now();
                let (hits, total, _) = search_entries_in(entries, &scorer, 60, None);
                eprintln!(
                    "scan  {:<10} path={:<5} fuzzy={:<5} {:>9.2?} hits={} total={}",
                    term,
                    mp,
                    fz,
                    t.elapsed(),
                    hits.len(),
                    total
                );
            }
        }

        // `do_search` hands the scorer a real usage table (the paths this
        // machine actually opened), not an empty one. A hit then hashes its own
        // path to look the count up, which an empty map hides — this is the arm
        // that reproduces the panel's own numbers.
        let usage: HashMap<String, u32> = entries
            .iter()
            .take(64)
            .enumerate()
            .map(|(i, e)| (e.path(), i as u32 % 7))
            .collect();
        for term in ["c", "chr", "chrom", "chrome"] {
            let q = parse(term);
            let scorer = Scorer {
                query: &q,
                usage: &usage,
                match_path: true,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };
            let _ = search_entries_in(entries, &scorer, 60, None);
            let t = Instant::now();
            let (hits, total, _) = search_entries_in(entries, &scorer, 60, None);
            eprintln!(
                "usage {:<10} {:>9.2?} hits={} total={}",
                term,
                t.elapsed(),
                hits.len(),
                total
            );
        }
    }

    /// Where a short query's milliseconds go, term by term.
    ///
    /// The panel reports 13 ms for `chrome` and 86 ms for `zzz` on the same
    /// index with the same code, so the cost is a property of the *term*, not of
    /// the machine. This splits the scan into its three per-entry steps — the
    /// mask AND, the name match, the path match — and times each one alone, so a
    /// fix can target the step that actually carries the time instead of the one
    /// that looks expensive.
    #[test]
    #[ignore]
    fn bench_query_shape() {
        use std::time::Instant;
        let appdata = std::env::var("APPDATA").expect("APPDATA");
        let file = Path::new(&appdata)
            .join("com.kestrel.launcher")
            .join("index.bin");
        if !file.exists() {
            eprintln!("no index at {}", file.display());
            return;
        }
        let index = crate::index::Index::new();
        let _ = crate::index::load(&index, &file);
        let store = index.store.read();
        let entries = &store;
        eprintln!("entries = {}", entries.len());

        for term in [
            "chrome",
            "notepad",
            "chrome.exe",
            "zzz",
            "readme",
            "aaa",
            "www",
            "doc",
            "user",
        ] {
            let q = parse(term);
            let usage = HashMap::new();
            let scorer = Scorer {
                query: &q,
                usage: &usage,
                match_path: true,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };
            let tmask = term.bytes().fold(0u32, |m, b| m | 1 << (b - b'a'));
            let mut pass = 0u64;
            for e in entries.iter() {
                if e.entry().mask & tmask == tmask {
                    pass += 1;
                }
            }
            let _ = search_entries_in(entries, &scorer, 60, None);
            let t = Instant::now();
            let (_, total, _) = search_entries_in(entries, &scorer, 60, None);
            let full = t.elapsed();

            // The name step alone: every entry where the mask lets it through.
            let t = Instant::now();
            let mut name_hits = 0u64;
            for e in entries.iter() {
                if e.entry().mask & tmask == tmask
                    && find_ci(e.lower().as_bytes(), term.as_bytes()).is_some()
                {
                    name_hits += 1;
                }
            }
            let name_step = t.elapsed();

            // The path step alone: the scan `score` runs when the name misses.
            let t = Instant::now();
            let mut path_hits = 0u64;
            for e in entries.iter() {
                if find_ci(e.path().as_bytes(), term.as_bytes()).is_some() {
                    path_hits += 1;
                }
            }
            let path_step = t.elapsed();

            eprintln!(
                "{:<11} full={:>9.2?} total={:<7} maskPass={:<7} name={:>9.2?}({}) path={:>9.2?}({})",
                term,
                full,
                total,
                pass,
                name_step,
                name_hits,
                path_step,
                path_hits
            );
        }
    }

    /// Arena against the real index: what it costs to build, what the per-term
    /// pass costs, and what the same queries cost with and without the gate.
    #[test]
    #[ignore]
    fn bench_arena_prefilter() {
        use std::time::Instant;
        let file = std::env::var("KESTREL_INDEX").unwrap_or_else(|_| {
            let appdata = std::env::var("APPDATA").expect("APPDATA");
            format!("{appdata}\\com.kestrel.app\\index.bin")
        });
        let index = crate::index::Index::new();
        if crate::index::load(&index, Path::new(&file)).is_none() {
            eprintln!("no index at {file}");
            return;
        }
        let store = index.store.read();
        let entries = &store;
        eprintln!("entries = {}", entries.len());

        let t = Instant::now();
        let arena = crate::index::PathArena::build(entries, 0);
        eprintln!(
            "arena build = {:.2?} ({} bytes, {} dirs, {} entries)",
            t.elapsed(),
            arena.bytes(),
            arena.dir_count(),
            arena.len()
        );

        for term in [
            "chrome",
            "notepad",
            "chrome.exe",
            "zzz",
            "readme",
            "aaa",
            "www",
            "doc",
            "user",
        ] {
            let q = parse(term);
            let usage = HashMap::new();
            let scorer = Scorer {
                query: &q,
                usage: &usage,
                match_path: true,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };
            let t = Instant::now();
            let bits = arena.term_bits(&[term]);
            let bits_ms = t.elapsed();
            let kept = bits.iter().filter(|b| **b & 1 != 0).count();

            let t = Instant::now();
            let (_, plain_total, _) = search_entries_in(entries, &scorer, 60, None);
            let plain = t.elapsed();

            let t = Instant::now();
            let (_, gated_total, _) =
                search_entries_with_arena(entries, &scorer, 60, None, Some(&arena));
            let gated = t.elapsed();

            eprintln!(
                "{:<11} bits={:>8.2?} kept={:<7} plain={:>9.2?} gated={:>9.2?} total {} / {}",
                term, bits_ms, kept, plain, gated, plain_total, gated_total
            );
        }
    }

    /// The shelf K-169 sits on: how much of a high-frequency word's cost is
    /// reachable *only* through the path.
    ///
    /// A scheme that answered the first screen from name matches and deferred
    /// path-only rows could never save more than the path half of the pass, so
    /// this measures that ceiling on the real index instead of arguing about it:
    /// the same scorer with `match_path` on and off, plus how many of the top 60
    /// slots are path-only. Those slots are the reason the naive version cannot
    /// ship — deferring rows the user does see saves nothing, and the exact
    /// version (skip the probe once a thread's heap worst beats the path-only
    /// ceiling) moved the footer count between two runs of the same `doc` query,
    /// 109,410 ↔ 113,359, because the ceiling is per-thread. See K-183.
    #[test]
    #[ignore]
    fn bench_path_only_ceiling() {
        use std::time::Instant;
        let file = std::env::var("KESTREL_INDEX").unwrap_or_else(|_| {
            let appdata = std::env::var("APPDATA").expect("APPDATA");
            format!("{appdata}\\com.kestrel.launcher\\index.bin")
        });
        let index = crate::index::Index::new();
        if crate::index::load(&index, Path::new(&file)).is_none() {
            eprintln!("no index at {file}");
            return;
        }
        let store = index.store.read();
        let entries = &store;
        let arena = crate::index::PathArena::build(entries, 0);
        eprintln!("entries = {} / arena {} dirs", entries.len(), arena.dir_count());

        for term in ["doc", "user", "chrome", "readme"] {
            let q = parse(term);
            let usage = HashMap::new();
            let both = Scorer {
                query: &q,
                usage: &usage,
                match_path: true,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };
            let names_only = Scorer {
                query: &q,
                usage: &usage,
                match_path: false,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };

            // Warm both so the comparison is not a page-fault contest.
            let _ = search_entries_with_arena(entries, &both, 60, None, Some(&arena));
            let _ = search_entries_with_arena(entries, &names_only, 60, None, Some(&arena));

            let t = Instant::now();
            let (hits, total, _) = search_entries_with_arena(entries, &both, 60, None, Some(&arena));
            let full = t.elapsed();

            let t = Instant::now();
            let _ = search_entries_with_arena(entries, &names_only, 60, None, Some(&arena));
            let names = t.elapsed();

            let ceiling = (full.as_secs_f64() - names.as_secs_f64()) / full.as_secs_f64() * 100.0;
            // Slots that exist only because the row's folder matched.
            let path_only = hits
                .iter()
                .filter(|h| !h.title.to_lowercase().contains(term))
                .count();
            eprintln!(
                "{:<7} full={:>9.2?}({}) namesOnly={:>9.2?} ceiling={:>5.1}% pathOnlyTop60={}",
                term, full, total, names, ceiling, path_only
            );
        }
    }

    /// Same index, same queries, only the pool size changes: 1 / 2 / 4 / all
    /// cores. This is the missing half of the 3–4× gap between the in-process
    /// bench and the real window (116 ns/entry in the window, 30–52 here).
    ///
    /// How to read it: a per-entry cost that does not drop as threads are added
    /// is not parallel-throughput bound; one that drops and then flattens at 2–4
    /// threads is memory-bound, because both the mask byte and the entry it
    /// gates are random reads across 8 MB and 300 MB respectively.
    #[test]
    #[ignore]
    fn bench_threading() {
        use std::time::Instant;
        let file = std::env::var("KESTREL_INDEX").unwrap_or_else(|_| {
            let appdata = std::env::var("APPDATA").expect("APPDATA");
            format!("{appdata}\\com.kestrel.launcher\\index.bin")
        });
        let index = crate::index::Index::new();
        if crate::index::load(&index, Path::new(&file)).is_none() {
            eprintln!("no index at {file}");
            return;
        }
        let store = index.store.read();
        let entries = &store;
        let arena = crate::index::PathArena::build(entries, 0);
        let cores = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(1);
        eprintln!(
            "entries = {} arena = {} KB cores = {}",
            entries.len(),
            arena.bytes() / 1024,
            cores
        );

        let mut sizes: Vec<usize> = vec![1, 2, 4];
        if !sizes.contains(&cores) {
            sizes.push(cores);
        }
        let usage = HashMap::new();
        for term in ["chrome", "readme", "doc", "aaa"] {
            let q = parse(term);
            let scorer = Scorer {
                query: &q,
                usage: &usage,
                match_path: true,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };
            for &threads in &sizes {
                let pool = rayon::ThreadPoolBuilder::new()
                    .num_threads(threads)
                    .build()
                    .expect("pool");
                let run = || search_entries_with_arena(entries, &scorer, 60, None, Some(&arena));
                let _ = pool.install(run); // page in whatever the first pass touches
                let mut best = f64::MAX;
                let mut total = 0usize;
                for _ in 0..3 {
                    let t = Instant::now();
                    let (_, n, _) = pool.install(run);
                    best = best.min(t.elapsed().as_secs_f64() * 1000.0);
                    total = n;
                }
                eprintln!(
                    "{:<9} threads={:<3} {:>7.2}ms  {:>6.1}ns/entry  total={}",
                    term,
                    threads,
                    best,
                    best * 1e6 / entries.len() as f64,
                    total
                );
            }
        }
    }

    /// The arena marks a term on exactly the entries whose *directories* hold
    /// it — which is the only part of the path the probe can still add, because
    /// the scorer reaches the probe only after the name has failed.
    #[test]
    fn arena_marks_terms_per_entry() {
        let dir = tree("arena-marks");
        let entries = self::entries(&dir);
        let arena = crate::index::PathArena::build(&entries, 7);
        assert_eq!(arena.len(), entries.len());
        assert_eq!(arena.shape, 7);
        assert!(arena.bytes() > 0);
        assert!(arena.dir_count() >= 2, "docs and the root are two dirs");

        let bits = arena.term_bits(&["kestrel-search", "readme", "zzz"]);
        for (i, e) in entries.iter().enumerate() {
            let in_dir = |t: &str| e.dir().to_lowercase().contains(t);
            assert_eq!(
                bits[i] & 1 != 0,
                in_dir("kestrel-search"),
                "dir on {}",
                e.path()
            );
            assert!(!in_dir("readme"), "readme is a name, never a fixture dir");
            assert_eq!(
                bits[i] & 2,
                0,
                "name-only term must stay clear on {}",
                e.path()
            );
            assert_eq!(bits[i] & 4, 0, "absent term must stay clear on {}", e.path());
        }
        // A directory shared by several entries is marked for all of them. The
        // `docs` entry itself is its own name, not its own directory — the name
        // step covers that one.
        let docs = entries
            .iter()
            .filter(|e| e.dir().contains("docs"))
            .count();
        assert!(docs >= 2, "fixture has more than one entry under docs");
        let bits = arena.term_bits(&["docs"]);
        for (i, e) in entries.iter().enumerate() {
            assert_eq!(
                bits[i] & 1 != 0,
                e.dir().contains("docs"),
                "docs on {}",
                e.path()
            );
        }

        // More terms than bits: the extras are simply not marked, and must read
        // as "no information" rather than "absent".
        let many: Vec<String> = std::iter::once("kestrel-search".to_string())
            .chain((1..9).map(|i| format!("t{i}")))
            .collect();
        let refs: Vec<&str> = many.iter().map(|s| s.as_str()).collect();
        let bits = arena.term_bits(&refs);
        for (i, e) in entries.iter().enumerate() {
            assert_eq!(bits[i] & 1, 1, "first term on {}", e.path());
            assert_eq!(bits[i] & 0x80, 0, "absent ninth term on {}", e.path());
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Gating the path probe must not change a single answer.
    #[test]
    fn arena_prefilter_matches_ungated_search() {
        let dir = tree("arena-same");
        let entries = self::entries(&dir);
        let arena = crate::index::PathArena::build(&entries, 0);
        let usage = HashMap::new();
        for (raw, match_path) in [
            ("readme", true),
            ("docs", true),
            ("plain", true),
            ("会议", true),
            ("kestrel-search", true),
            ("zzz", true),
            ("re", true),
            ("readme", false),
        ] {
            let q = parse(raw);
            let scorer = Scorer {
                query: &q,
                usage: &usage,
                match_path,
                pinyin: true,
                fuzzy: true,
                wildcard: false,
            };
            let (plain, plain_total, plain_matched) =
                search_entries_in(&entries, &scorer, 10, None);
            let (gated, gated_total, gated_matched) =
                search_entries_with_arena(&entries, &scorer, 10, None, Some(&arena));
            assert_eq!(plain_total, gated_total, "total for {raw}");
            assert_eq!(plain_matched, gated_matched, "matched slots for {raw}");
            let ids = |v: &[SearchHit]| v.iter().map(|h| h.id.clone()).collect::<Vec<_>>();
            assert_eq!(
                ids(&plain),
                ids(&gated),
                "hits for {raw} (path={match_path})"
            );
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// What a running sweep slice costs a query that lands inside it.
    ///
    /// Ignored by default — it reads this machine's live index:
    /// `cargo test --release --lib bench_sweep_vs_search -- --ignored --nocapture`
    ///
    /// A slice probes with six threads at normal priority for 1,500 ms, and the
    /// user may well be opening the window and typing inside that window. The
    /// rounds below take their own read guard each time, exactly as a real query
    /// does, and hold nothing between rounds — so the only thing the second leg
    /// adds is a slice actually running.
    #[test]
    #[ignore]
    fn bench_sweep_vs_search() {
        use std::sync::atomic::{AtomicBool, Ordering};
        use std::time::Instant;

        let file = std::env::var("KESTREL_INDEX").unwrap_or_else(|_| {
            let appdata = std::env::var("APPDATA").expect("APPDATA");
            format!("{appdata}\\com.kestrel.launcher\\index.bin")
        });
        let index = crate::index::Index::new();
        if crate::index::load(&index, Path::new(&file)).is_none() {
            eprintln!("no index at {file}");
            return;
        }

        let dirs = crate::index::reconcile::prepare(&index);
        eprintln!("entries = {} dirs = {}", index.count(), dirs.len());
        let q = parse("chr");

        let round = || {
            let t = Instant::now();
            {
                let store = index.store.read();
                let usage = HashMap::new();
                let scorer = Scorer {
                    query: &q,
                    usage: &usage,
                    match_path: true,
                    pinyin: true,
                    fuzzy: true,
                    wildcard: false,
                };
                let _ = search_entries_in(&store, &scorer, 60, None);
            }
            t.elapsed().as_micros()
        };

        for _ in 0..5 {
            round();
        }
        let base: Vec<u128> = (0..30).map(|_| round()).collect();

        let done = AtomicBool::new(false);
        let mut conc: Vec<u128> = Vec::new();
        std::thread::scope(|scope| {
            scope.spawn(|| {
                let mut after: Option<String> = None;
                for _ in 0..3 {
                    let (stats, next) = crate::index::reconcile::sweep_dirs(
                        &index,
                        &dirs,
                        &[],
                        after.as_deref(),
                        crate::index::reconcile::SWEEP_BUDGET_MS,
                        crate::index::reconcile::SWEEP_MIN_PROGRESS,
                    );
                    eprintln!(
                        "slice checked={} gone={} offline={} took={}ms",
                        stats.checked, stats.gone, stats.offline, stats.ms
                    );
                    after = next;
                }
                done.store(true, Ordering::Relaxed);
            });
            while !done.load(Ordering::Relaxed) {
                conc.push(round());
            }
        });

        fn pct(v: &[u128], p: f64) -> u128 {
            let mut s = v.to_vec();
            s.sort_unstable();
            let i = (((s.len() as f64) - 1.0) * p).round() as usize;
            s[i]
        }
        let line = |name: &str, v: &[u128]| {
            eprintln!(
                "{:<10} n={:<4} p50={:>8.1}ms p95={:>8.1}ms max={:>8.1}ms",
                name,
                v.len(),
                pct(v, 0.50) as f64 / 1000.0,
                pct(v, 0.95) as f64 / 1000.0,
                *v.iter().max().unwrap() as f64 / 1000.0
            );
        };
        line("idle", &base);
        line("slice", &conc);
        let delta = pct(&conc, 0.95) as f64 / pct(&base, 0.95).max(1) as f64 - 1.0;
        eprintln!("p95 delta = {:+.1}%", delta * 100.0);

        // Is the cost the index lock or just the CPU and the disk queue? The
        // same probes are repeated here with one thread and with six, without
        // going through `sweep_dirs` at all — no lock is touched on that path,
        // so a leg that still slows the query is contention for cores and I/O,
        // not for the store.
        let raw = |threads: usize| -> Vec<u128> {
            let mut out = Vec::new();
            std::thread::scope(|scope| {
                for t in 0..threads {
                    let list = &dirs;
                    scope.spawn(move || {
                        let deadline = Instant::now() + std::time::Duration::from_millis(1500);
                        let mut i = t;
                        while i < list.len() && Instant::now() < deadline {
                            let _ = std::fs::symlink_metadata(Path::new(list.path(i)));
                            i += threads;
                        }
                    });
                }
                let deadline = Instant::now() + std::time::Duration::from_millis(1500);
                while Instant::now() < deadline {
                    out.push(round());
                }
            });
            out
        };
        for threads in [1usize, 6] {
            let v = raw(threads);
            line(&format!("probe x{threads}"), &v);
        }
    }
}
