//! Inline utilities evaluated on the search line.
//!
//! The calculator answers "what is this expression"; a tool answers "what does
//! this input mean". Each tool returns the same shape — one primary value (the
//! row title, copied on Enter) plus labelled secondary fields (the preview) —
//! so every tool lands in the same place on screen and in the same key path.
//!
//! Kept separate from `calc.rs` on purpose: `calc::evaluate` runs later and a
//! bare date such as `2026-12-31` would otherwise be read as a subtraction.

use base64::engine::general_purpose::{STANDARD, STANDARD_NO_PAD, URL_SAFE_NO_PAD};
use base64::Engine;
use chrono::{DateTime, Datelike, Local, NaiveDate, NaiveDateTime, TimeZone, Utc};
use md5::Digest as _;
use windows::Win32::Security::Cryptography::{BCryptGenRandom, BCRYPT_USE_SYSTEM_PREFERRED_RNG};

use crate::i18n::tr;

#[derive(Debug, Clone, PartialEq)]
pub struct ToolField {
    pub k: String,
    pub v: String,
}

#[derive(Debug, Clone)]
pub struct ToolResult {
    /// Stable id of the tool, also the suffix of the hit id.
    pub tool: &'static str,
    /// i18n key of the badge / tool name.
    pub badge_key: &'static str,
    /// Glyph name from the shared icon set.
    pub glyph: &'static str,
    /// Primary value: the row title and what Enter copies.
    pub display: String,
    /// One line saying what was converted into what (row subtitle).
    pub detail: String,
    /// Secondary values, listed in the preview panel.
    pub fields: Vec<ToolField>,
    /// The display and fields must bypass clipboard history and logs.
    pub sensitive: bool,
}

fn field(lang: &str, key: &str, v: &str) -> ToolField {
    ToolField {
        k: tr(lang, key).to_string(),
        v: v.to_string(),
    }
}

fn with_v(lang: &str, key: &str, v: &str) -> String {
    tr(lang, key).replace("{v}", v)
}

/// Evaluate the typed text against every inline tool (timestamp + codec +
/// generator + CIDR). Test-only convenience: the search path always goes
/// through `evaluate_with` so each family's switch matters.
#[cfg(test)]
pub fn evaluate(raw: &str, lang: &str) -> Option<ToolResult> {
    evaluate_with(raw, lang, true, true, true, true)
}

/// Same, honouring the settings switches. Each family is its own flag so
/// turning one off leaves the others working.
pub fn evaluate_with(
    raw: &str,
    lang: &str,
    timestamp_enabled: bool,
    codec_enabled: bool,
    generator_enabled: bool,
    cidr_enabled: bool,
) -> Option<ToolResult> {
    if timestamp_enabled {
        if let Some(r) = timestamp(raw, lang) {
            return Some(r);
        }
    }
    if codec_enabled {
        if let Some(r) = codec(raw, lang) {
            return Some(r);
        }
    }
    if generator_enabled {
        if let Some(r) = generator(raw, lang) {
            return Some(r);
        }
    }
    if cidr_enabled {
        return cidr_tool(raw, lang);
    }
    None
}

/// Return the argument after a leading keyword, when the keyword is followed by
/// whitespace and a non-empty value. `get(..len)` keeps a multi-byte character
/// from landing mid-slice on a shorter-than-expected input.
fn keyword_arg<'a>(t: &'a str, keywords: &[&str]) -> Option<&'a str> {
    for p in keywords {
        if t.len() > p.len() {
            let Some(head) = t.get(..p.len()) else {
                continue;
            };
            if head.eq_ignore_ascii_case(p) {
                let tail = &t[p.len()..];
                if let Some(rest) = tail.strip_prefix(char::is_whitespace) {
                    let rest = rest.trim();
                    if !rest.is_empty() {
                        return Some(rest);
                    }
                }
            }
        }
    }
    None
}

/// Split an optional leading keyword (`ts`, `时间戳`, `timestamp`).
fn split_prefix(raw: &str) -> (bool, &str) {
    let t = raw.trim();
    match keyword_arg(t, &["timestamp", "时间戳", "ts"]) {
        Some(rest) => (true, rest),
        None => (false, t),
    }
}

fn fmt_utc(dt: &DateTime<Utc>, millis: u32) -> String {
    if millis == 0 {
        dt.format("%Y-%m-%d %H:%M:%S UTC").to_string()
    } else {
        dt.format("%Y-%m-%d %H:%M:%S%.3f UTC").to_string()
    }
}

fn fmt_iso(dt: &DateTime<Utc>, millis: u32) -> String {
    if millis == 0 {
        dt.format("%Y-%m-%dT%H:%M:%SZ").to_string()
    } else {
        dt.format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string()
    }
}

fn fmt_local(dt: &DateTime<Local>, millis: u32) -> String {
    if millis == 0 {
        dt.format("%Y-%m-%d %H:%M:%S").to_string()
    } else {
        dt.format("%Y-%m-%d %H:%M:%S%.3f").to_string()
    }
}

fn timestamp(raw: &str, lang: &str) -> Option<ToolResult> {
    let (forced, body) = split_prefix(raw);
    if body.is_empty() || body.len() > 64 {
        return None;
    }

    // Epoch digits. Without a keyword only the two unambiguous widths count:
    // 10 digits (seconds) and 13 digits (milliseconds) both land in 2001–2286.
    if body.chars().all(|c| c.is_ascii_digit()) {
        let len = body.len();
        if !forced && len != 10 && len != 13 {
            return None;
        }
        if len > 16 {
            return None;
        }
        let n: i64 = body.parse().ok()?;
        let is_ms = if forced { len >= 13 } else { len == 13 };
        let (secs, millis) = if is_ms {
            (n.div_euclid(1000), n.rem_euclid(1000) as u32)
        } else {
            (n, 0)
        };
        let dt = DateTime::<Utc>::from_timestamp(secs, millis * 1_000_000)?;
        let local = dt.with_timezone(&Local);
        let mut fields = vec![
            field(lang, "tool.timestamp.utc", &fmt_utc(&dt, millis)),
            field(lang, "tool.timestamp.iso", &fmt_iso(&dt, millis)),
        ];
        if is_ms {
            fields.push(field(lang, "tool.timestamp.sec", &secs.to_string()));
            fields.push(field(lang, "tool.timestamp.ms", body));
        } else {
            fields.push(field(lang, "tool.timestamp.sec", body));
            fields.push(field(
                lang,
                "tool.timestamp.ms",
                &(secs as i128 * 1000).to_string(),
            ));
        }
        return Some(ToolResult {
            tool: "timestamp",
            badge_key: "badge.tool.timestamp",
            glyph: "clock",
            display: fmt_local(&local, millis),
            detail: with_v(
                lang,
                if is_ms {
                    "tool.timestamp.from_ms"
                } else {
                    "tool.timestamp.from_sec"
                },
                body,
            ),
            fields,
            sensitive: false,
        });
    }

    // A date or date-time written the way people write it. Only accepted when
    // the whole text parses as one of the fixed shapes, so file names and
    // ordinary queries never match.
    let naive = parse_local_datetime(body)?;
    let dt_local = match Local.from_local_datetime(&naive) {
        chrono::LocalResult::Single(d) => d,
        chrono::LocalResult::Ambiguous(first, _) => first,
        chrono::LocalResult::None => return None,
    };
    let dt = dt_local.with_timezone(&Utc);
    let secs = dt.timestamp();
    let millis = dt.timestamp_subsec_millis();
    let local = dt.with_timezone(&Local);
    let fields = vec![
        field(
            lang,
            "tool.timestamp.ms",
            &(secs as i128 * 1000 + millis as i128).to_string(),
        ),
        field(lang, "tool.timestamp.local", &fmt_local(&local, millis)),
        field(lang, "tool.timestamp.utc", &fmt_utc(&dt, millis)),
        field(lang, "tool.timestamp.iso", &fmt_iso(&dt, millis)),
    ];
    Some(ToolResult {
        tool: "timestamp",
        badge_key: "badge.tool.timestamp",
        glyph: "clock",
        display: secs.to_string(),
        detail: with_v(lang, "tool.timestamp.from_datetime", body),
        fields,
        sensitive: false,
    })
}

// ---------------- encoding & hashing (AX4) ----------------

fn codec(raw: &str, lang: &str) -> Option<ToolResult> {
    base64_tool(raw, lang)
        .or_else(|| url_tool(raw, lang))
        .or_else(|| hash_tool(raw, lang))
        .or_else(|| jwt_tool(raw, lang))
}

fn push_uppercase_hex(out: &mut String, b: u8) {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    out.push(HEX[(b >> 4) as usize] as char);
    out.push(HEX[(b & 0x0f) as usize] as char);
}

fn base64_tool(raw: &str, lang: &str) -> Option<ToolResult> {
    let t = raw.trim();
    if let Some(body) = keyword_arg(t, &["base64d", "b64d", "unbase64"]) {
        return base64_decode(body, lang);
    }
    let body = keyword_arg(t, &["base64", "b64"])?;
    base64_encode(body, lang)
}

fn base64_encode(body: &str, lang: &str) -> Option<ToolResult> {
    if body.is_empty() || body.len() > 4096 {
        return None;
    }
    let bytes = body.as_bytes();
    let standard = STANDARD.encode(bytes);
    let url = URL_SAFE_NO_PAD.encode(bytes);
    let fields = vec![
        field(lang, "tool.codec.base64url", &url),
        field(lang, "tool.codec.bytes", &bytes.len().to_string()),
    ];
    Some(ToolResult {
        tool: "base64",
        badge_key: "badge.tool.base64",
        glyph: "code",
        display: standard,
        detail: tr(lang, "tool.codec.base64_encode").to_string(),
        fields,
        sensitive: false,
    })
}

fn base64_decode(body: &str, lang: &str) -> Option<ToolResult> {
    let cleaned: String = body.chars().filter(|c| !c.is_whitespace()).collect();
    if cleaned.is_empty() || cleaned.len() > 8192 {
        return None;
    }
    // Accept the URL-safe alphabet as well as the standard one, with or without
    // the trailing padding — the three shapes people paste from tokens and URLs.
    let trimmed = cleaned.trim_end_matches('=');
    let bytes = if cleaned.contains('-') || cleaned.contains('_') {
        URL_SAFE_NO_PAD.decode(trimmed).ok()?
    } else {
        STANDARD_NO_PAD.decode(trimmed).ok()?
    };
    let text = String::from_utf8(bytes).ok()?;
    let fields = vec![field(lang, "tool.codec.bytes", &text.len().to_string())];
    Some(ToolResult {
        tool: "base64-decode",
        badge_key: "badge.tool.base64",
        glyph: "code",
        display: text,
        detail: tr(lang, "tool.codec.base64_decode").to_string(),
        fields,
        sensitive: false,
    })
}

fn percent_encode(s: &str, space_as_plus: bool) -> String {
    let mut out = String::with_capacity(s.len() * 3);
    for &b in s.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            b' ' if space_as_plus => out.push('+'),
            other => {
                out.push('%');
                push_uppercase_hex(&mut out, other);
            }
        }
    }
    out
}

fn hex_digit(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

fn percent_decode(s: &str) -> Option<Vec<u8>> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b'%' => {
                if i + 2 >= bytes.len() {
                    return None;
                }
                let hi = hex_digit(bytes[i + 1])?;
                let lo = hex_digit(bytes[i + 2])?;
                out.push(hi * 16 + lo);
                i += 3;
            }
            other => {
                out.push(other);
                i += 1;
            }
        }
    }
    Some(out)
}

fn url_tool(raw: &str, lang: &str) -> Option<ToolResult> {
    let t = raw.trim();
    if let Some(body) = keyword_arg(t, &["urldecode", "urldec", "urld"]) {
        if body.len() > 8192 {
            return None;
        }
        let bytes = percent_decode(body)?;
        let text = String::from_utf8(bytes).ok()?;
        let fields = vec![field(lang, "tool.codec.bytes", &text.len().to_string())];
        return Some(ToolResult {
            tool: "url-decode",
            badge_key: "badge.tool.url",
            glyph: "globe",
            display: text,
            detail: tr(lang, "tool.codec.url_decode").to_string(),
            fields,
            sensitive: false,
        });
    }
    let body = keyword_arg(t, &["urlencode", "urlenc", "url"])?;
    if body.len() > 4096 {
        return None;
    }
    let encoded = percent_encode(body, false);
    let fields = vec![
        field(lang, "tool.codec.url_form", &percent_encode(body, true)),
        field(lang, "tool.codec.bytes", &body.len().to_string()),
    ];
    Some(ToolResult {
        tool: "url-encode",
        badge_key: "badge.tool.url",
        glyph: "globe",
        display: encoded,
        detail: tr(lang, "tool.codec.url_encode").to_string(),
        fields,
        sensitive: false,
    })
}

fn hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push_str(&format!("{b:02x}"));
    }
    out
}

fn hash_tool(raw: &str, lang: &str) -> Option<ToolResult> {
    let t = raw.trim();
    let (keyword, body) = [
        "sha-256", "sha256", "sha-1", "sha1", "md5", "hash",
    ]
    .into_iter()
    .find_map(|k| keyword_arg(t, &[k]).map(|body| (k, body)))?;
    if body.len() > 4096 {
        return None;
    }
    let md5 = hex(&md5::Md5::digest(body.as_bytes()));
    let sha1 = hex(&sha1::Sha1::digest(body.as_bytes()));
    let sha256 = hex(&sha2::Sha256::digest(body.as_bytes()));
    let (display, algorithm) = match keyword {
        "md5" => (&md5, "MD5"),
        "sha1" | "sha-1" => (&sha1, "SHA-1"),
        _ => (&sha256, "SHA-256"),
    };
    let fields = vec![
        field(lang, "tool.codec.md5", &md5),
        field(lang, "tool.codec.sha1", &sha1),
        field(lang, "tool.codec.sha256", &sha256),
        field(lang, "tool.codec.bytes", &body.len().to_string()),
    ];
    Some(ToolResult {
        tool: "hash",
        badge_key: "badge.tool.hash",
        glyph: "hash",
        display: display.clone(),
        detail: with_v(lang, "tool.codec.hash_detail", algorithm),
        fields,
        sensitive: false,
    })
}

fn b64url_part(part: &str) -> Option<Vec<u8>> {
    let trimmed = part.trim_end_matches('=');
    if trimmed.is_empty() {
        return None;
    }
    URL_SAFE_NO_PAD.decode(trimmed).ok()
}

fn jwt_tool(raw: &str, lang: &str) -> Option<ToolResult> {
    let body = keyword_arg(raw.trim(), &["jwt"])?;
    if body.is_empty() || body.len() > 16384 {
        return None;
    }
    let parts: Vec<&str> = body.split('.').collect();
    if parts.len() != 3 {
        return None;
    }
    let header: serde_json::Value = serde_json::from_slice(&b64url_part(parts[0])?).ok()?;
    let payload: serde_json::Value = serde_json::from_slice(&b64url_part(parts[1])?).ok()?;
    if !header.is_object() || !payload.is_object() {
        return None;
    }
    let header_pretty = serde_json::to_string_pretty(&header).ok()?;
    let payload_pretty = serde_json::to_string_pretty(&payload).ok()?;
    let display = serde_json::to_string(&payload).ok()?;

    let mut fields = vec![
        field(lang, "tool.jwt.header", &header_pretty),
        field(lang, "tool.jwt.payload", &payload_pretty),
    ];
    if let Some(alg) = header.get("alg").and_then(|v| v.as_str()) {
        fields.push(field(lang, "tool.jwt.alg", alg));
    }
    if let Some(exp) = payload.get("exp").and_then(|v| v.as_i64()) {
        if let Some(dt) = DateTime::<Utc>::from_timestamp(exp, 0) {
            let local = dt.with_timezone(&Local);
            fields.push(field(
                lang,
                "tool.jwt.expiry",
                &local.format("%Y-%m-%d %H:%M:%S").to_string(),
            ));
        }
    }
    Some(ToolResult {
        tool: "jwt",
        badge_key: "badge.tool.jwt",
        glyph: "lock",
        display,
        detail: tr(lang, "tool.jwt.detail").to_string(),
        fields,
        sensitive: false,
    })
}

// ---------------- UUID & random password (AX5) ----------------

const PW_DEFAULT_LEN: usize = 20;
const PW_MIN_LEN: usize = 4;
const PW_MAX_LEN: usize = 128;
const PW_UPPER: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const PW_LOWER: &[u8] = b"abcdefghijklmnopqrstuvwxyz";
const PW_DIGIT: &[u8] = b"0123456789";
const PW_SYMBOL: &[u8] = b"!@#$%^&*()-_=+[]{}:,.?";
const PW_ALL: &[u8] =
    b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-_=+[]{}:,.?";

/// Fill `buf` from the OS CSPRNG (BCryptGenRandom with the system-preferred
/// RNG). There is deliberately no user-mode PRNG fallback: a failed call means
/// the caller produces no result instead of a predictable secret.
fn os_random(buf: &mut [u8]) -> bool {
    // SAFETY: BCryptGenRandom writes at most buf.len() bytes into buf; the
    // system-preferred RNG ignores the null algorithm handle.
    unsafe { BCryptGenRandom(None, buf, BCRYPT_USE_SYSTEM_PREFERRED_RNG).is_ok() }
}

/// Buffered OS random bytes with rejection sampling for unbiased indices.
struct RandomStream {
    buf: [u8; 256],
    pos: usize,
}

impl RandomStream {
    fn new() -> Self {
        Self {
            buf: [0; 256],
            pos: 256,
        }
    }

    fn next_u8(&mut self) -> Option<u8> {
        if self.pos >= self.buf.len() {
            if !os_random(&mut self.buf) {
                return None;
            }
            self.pos = 0;
        }
        let b = self.buf[self.pos];
        self.pos += 1;
        Some(b)
    }

    fn below(&mut self, n: usize) -> Option<usize> {
        if n == 0 || n > 256 {
            return None;
        }
        let cutoff = 256 - (256 % n);
        loop {
            let b = self.next_u8()? as usize;
            if b < cutoff {
                return Some(b % n);
            }
        }
    }
}

fn generator(raw: &str, lang: &str) -> Option<ToolResult> {
    uuid_tool(raw, lang).or_else(|| password_tool(raw, lang))
}

fn uuid_tool(raw: &str, lang: &str) -> Option<ToolResult> {
    if !raw.trim().eq_ignore_ascii_case("uuid") {
        return None;
    }
    let mut bytes = [0u8; 16];
    if !os_random(&mut bytes) {
        return None;
    }
    // RFC 4122 version 4, variant 10xx.
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    let hexed = hex(&bytes);
    let display = format!(
        "{}-{}-{}-{}-{}",
        &hexed[..8],
        &hexed[8..12],
        &hexed[12..16],
        &hexed[16..20],
        &hexed[20..]
    );
    let upper = display.to_ascii_uppercase();
    let fields = vec![
        field(lang, "tool.uuid.upper", &upper),
        field(lang, "tool.uuid.version", "v4"),
        field(lang, "tool.gen.length", &display.len().to_string()),
    ];
    Some(ToolResult {
        tool: "uuid",
        badge_key: "badge.tool.uuid",
        glyph: "hash",
        display,
        detail: tr(lang, "tool.uuid.detail").to_string(),
        fields,
        sensitive: true,
    })
}

fn password_tool(raw: &str, lang: &str) -> Option<ToolResult> {
    let t = raw.trim();
    let len = if t.eq_ignore_ascii_case("pw") {
        PW_DEFAULT_LEN
    } else {
        let body = keyword_arg(t, &["pw"])?;
        if body.len() > 3 || !body.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let n: usize = body.parse().ok()?;
        if !(PW_MIN_LEN..=PW_MAX_LEN).contains(&n) {
            return None;
        }
        n
    };
    let value = password_chars(len)?;
    let charset = std::str::from_utf8(PW_ALL).ok()?;
    let fields = vec![
        field(lang, "tool.gen.length", &len.to_string()),
        field(lang, "tool.password.charset", charset),
    ];
    Some(ToolResult {
        tool: "password",
        badge_key: "badge.tool.password",
        glyph: "lock",
        display: value,
        detail: with_v(lang, "tool.password.detail", &len.to_string()),
        fields,
        sensitive: true,
    })
}

fn password_chars(len: usize) -> Option<String> {
    if !(PW_MIN_LEN..=PW_MAX_LEN).contains(&len) {
        return None;
    }
    let mut rng = RandomStream::new();
    let mut out = Vec::with_capacity(len);
    // One from each class, the rest from the pool, then shuffle so the fixed
    // classes do not sit at known positions.
    for class in [PW_UPPER, PW_LOWER, PW_DIGIT, PW_SYMBOL] {
        let idx = rng.below(class.len())?;
        out.push(class[idx]);
    }
    while out.len() < len {
        let idx = rng.below(PW_ALL.len())?;
        out.push(PW_ALL[idx]);
    }
    for i in (1..len).rev() {
        let j = rng.below(i + 1)?;
        out.swap(i, j);
    }
    String::from_utf8(out).ok()
}

// ---------------- IPv4 CIDR subnet calculator (AX6) ----------------

fn fmt_ipv4(v: u32) -> String {
    std::net::Ipv4Addr::from(v).to_string()
}

/// Strict dotted-quad IPv4: four decimal octets 0–255, no leading zeros, no
/// spaces or signs.
fn parse_ipv4(s: &str) -> Option<u32> {
    let mut octets = [0u8; 4];
    let mut parts = s.split('.');
    for slot in &mut octets {
        let p = parts.next()?;
        if p.is_empty() || p.len() > 3 || !p.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        if p.len() > 1 && p.starts_with('0') {
            return None;
        }
        let n: u16 = p.parse().ok()?;
        if n > 255 {
            return None;
        }
        *slot = n as u8;
    }
    if parts.next().is_some() {
        return None;
    }
    Some(u32::from_be_bytes(octets))
}

fn cidr_tool(raw: &str, lang: &str) -> Option<ToolResult> {
    let body = keyword_arg(raw.trim(), &["cidr"])?;
    let (ip_part, prefix_part) = body.split_once('/')?;
    if prefix_part.is_empty()
        || prefix_part.len() > 2
        || !prefix_part.bytes().all(|b| b.is_ascii_digit())
    {
        return None;
    }
    let prefix: u32 = prefix_part.parse().ok()?;
    if prefix > 32 {
        return None;
    }
    let ip = parse_ipv4(ip_part)?;

    let mask: u32 = if prefix == 0 {
        0
    } else {
        u32::MAX << (32 - prefix)
    };
    let network = ip & mask;
    let broadcast = network | !mask;
    let wildcard = !mask;
    let total: u64 = 1u64 << (32 - prefix);
    // RFC 3021: a /31 has two usable addresses, and a /32 is a single host.
    let hosts: u64 = match prefix {
        31 => 2,
        32 => 1,
        _ => total - 2,
    };
    let (first, last) = if prefix >= 31 {
        (network, broadcast)
    } else {
        (network + 1, broadcast - 1)
    };
    let range = if first == last {
        fmt_ipv4(first)
    } else {
        format!("{} – {}", fmt_ipv4(first), fmt_ipv4(last))
    };

    let display = format!("{}/{}", fmt_ipv4(network), prefix);
    let detail = with_v(lang, "tool.cidr.detail", &format!("{}/{}", fmt_ipv4(ip), prefix));
    let fields = vec![
        field(lang, "tool.cidr.network", &fmt_ipv4(network)),
        field(lang, "tool.cidr.broadcast", &fmt_ipv4(broadcast)),
        field(lang, "tool.cidr.hosts", &hosts.to_string()),
        field(lang, "tool.cidr.mask", &fmt_ipv4(mask)),
        field(lang, "tool.cidr.wildcard", &fmt_ipv4(wildcard)),
        field(lang, "tool.cidr.range", &range),
        field(lang, "tool.cidr.total", &total.to_string()),
    ];
    Some(ToolResult {
        tool: "cidr",
        badge_key: "badge.tool.cidr",
        glyph: "server",
        display,
        detail,
        fields,
        sensitive: false,
    })
}

fn parse_local_datetime(s: &str) -> Option<NaiveDateTime> {
    const DATE_TIME: [&str; 6] = [
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%dT%H:%M",
        "%Y/%m/%d %H:%M:%S",
        "%Y/%m/%d %H:%M",
    ];
    const DATE_ONLY: [&str; 2] = ["%Y-%m-%d", "%Y/%m/%d"];

    for f in DATE_TIME {
        if let Ok(n) = NaiveDateTime::parse_from_str(s, f) {
            if (1900..=2999).contains(&n.year()) {
                return Some(n);
            }
        }
    }
    for f in DATE_ONLY {
        if let Ok(d) = NaiveDate::parse_from_str(s, f) {
            if (1900..=2999).contains(&d.year()) {
                return d.and_hms_opt(0, 0, 0);
            }
        }
    }
    // RFC 3339 with an explicit offset: respect the offset instead of assuming
    // the local zone. Converted to a local-naive shape below by the caller's
    // local-zone path would shift it, so resolve it here separately.
    if let Ok(dt) = DateTime::parse_from_rfc3339(s) {
        let utc = dt.with_timezone(&Utc);
        return Some(utc.with_timezone(&Local).naive_local());
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn find<'a>(r: &'a ToolResult, key: &str) -> &'a str {
        let label = tr("zh", key);
        r.fields
            .iter()
            .find(|f| f.k == label)
            .map(|f| f.v.as_str())
            .unwrap_or_else(|| panic!("missing field {label}"))
    }

    #[test]
    fn epoch_seconds_become_local_time_with_utc_and_iso() {
        let r = evaluate("1735632000", "zh").expect("10-digit epoch must convert");
        assert_eq!(r.tool, "timestamp");
        assert_eq!(find(&r, "tool.timestamp.utc"), "2024-12-31 08:00:00 UTC");
        assert_eq!(find(&r, "tool.timestamp.iso"), "2024-12-31T08:00:00Z");
        assert_eq!(find(&r, "tool.timestamp.sec"), "1735632000");
        assert_eq!(find(&r, "tool.timestamp.ms"), "1735632000000");
        let expect_local = DateTime::<Utc>::from_timestamp(1735632000, 0)
            .unwrap()
            .with_timezone(&Local)
            .format("%Y-%m-%d %H:%M:%S")
            .to_string();
        assert_eq!(r.display, expect_local);
        assert!(r.detail.contains("1735632000"));
    }

    #[test]
    fn epoch_milliseconds_keep_their_fraction_only_when_present() {
        let r = evaluate("1735632000123", "zh").expect("13-digit epoch must convert");
        assert_eq!(find(&r, "tool.timestamp.utc"), "2024-12-31 08:00:00.123 UTC");
        assert_eq!(find(&r, "tool.timestamp.iso"), "2024-12-31T08:00:00.123Z");
        assert_eq!(find(&r, "tool.timestamp.sec"), "1735632000");
        assert_eq!(find(&r, "tool.timestamp.ms"), "1735632000123");
        assert!(r.display.ends_with(".123"));

        // A whole second in milliseconds must not grow a .000 tail.
        let whole = evaluate("1735632000000", "zh").unwrap();
        assert!(!whole.display.ends_with(".000"));
        assert_eq!(find(&whole, "tool.timestamp.utc"), "2024-12-31 08:00:00 UTC");
    }

    #[test]
    fn digits_that_are_not_epochs_are_left_to_search() {
        for s in ["12345", "123456789", "12345678901", "1234567890123x", "+1735632000"] {
            assert!(evaluate(s, "zh").is_none(), "{s} must not be treated as an epoch");
        }
        // With the keyword, short values are epochs on purpose.
        let r = evaluate("ts 0", "zh").unwrap();
        assert_eq!(find(&r, "tool.timestamp.utc"), "1970-01-01 00:00:00 UTC");
        assert!(evaluate("ts1", "zh").is_none(), "keyword needs whitespace");
    }

    fn local_epoch(y: i32, m: u32, d: u32, h: u32, mi: u32, s: u32) -> i64 {
        let naive = NaiveDate::from_ymd_opt(y, m, d)
            .unwrap()
            .and_hms_opt(h, mi, s)
            .unwrap();
        Local.from_local_datetime(&naive).unwrap().timestamp()
    }

    #[test]
    fn a_written_date_or_datetime_becomes_its_epoch() {
        let expect = local_epoch(2026, 12, 31, 10, 0, 0).to_string();
        let r = evaluate("2026-12-31 10:00", "zh").expect("date-time must convert");
        assert_eq!(r.display, expect);
        assert_eq!(find(&r, "tool.timestamp.ms"), &(local_epoch(2026, 12, 31, 10, 0, 0) * 1000).to_string());
        assert_eq!(find(&r, "tool.timestamp.local"), "2026-12-31 10:00:00");
        assert!(find(&r, "tool.timestamp.iso").ends_with('Z'));

        // Slash form and a bare date (midnight local) work too.
        let slash = evaluate("2026/12/31 10:00", "zh").unwrap();
        assert_eq!(slash.display, expect);
        let date_only = evaluate("2026-12-31", "zh").unwrap();
        assert_eq!(date_only.display, local_epoch(2026, 12, 31, 0, 0, 0).to_string());

        // ISO-8601 with an explicit offset keeps the offset's meaning.
        let z = evaluate("2024-12-31T08:00:00Z", "zh").unwrap();
        assert_eq!(z.display, "1735632000");
    }

    #[test]
    fn lookalikes_do_not_trigger() {
        for s in [
            "2026-13-40",
            "2026-12-31 report",
            "report 2026-12-31",
            "2026-12",
            "2026/12/31/1",
            "2026-12-31 25:00",
            "1234-5-6x",
            "0.5",
        ] {
            assert!(evaluate(s, "zh").is_none(), "{s} must not be a timestamp");
        }
    }

    #[test]
    fn labels_follow_the_interface_language() {
        let zh = evaluate("1735632000", "zh").unwrap();
        let en = evaluate("1735632000", "en").unwrap();
        assert_ne!(zh.fields[2].k, en.fields[2].k);
        assert_ne!(zh.detail, en.detail);
        assert_eq!(tr("en", en.badge_key), "Timestamp");
    }

    #[test]
    fn base64_round_trips_text_and_lists_the_url_variant() {
        let enc = evaluate("b64 hello", "zh").expect("encode");
        assert_eq!(enc.tool, "base64");
        assert_eq!(enc.display, "aGVsbG8=");
        assert_eq!(find(&enc, "tool.codec.base64url"), "aGVsbG8");
        assert_eq!(find(&enc, "tool.codec.bytes"), "5");

        let utf8 = evaluate("base64 你好", "zh").unwrap();
        assert_eq!(utf8.display, "5L2g5aW9");

        // Decoding accepts padding, no padding, folded whitespace and the
        // URL-safe alphabet, and returns the text as the primary value.
        let dec = evaluate("b64d aGVsbG8=", "zh").expect("decode");
        assert_eq!(dec.tool, "base64-decode");
        assert_eq!(dec.display, "hello");
        assert_eq!(find(&dec, "tool.codec.bytes"), "5");
        assert_eq!(evaluate("b64d 5L2g5aW9", "zh").unwrap().display, "你好");
        assert_eq!(evaluate("base64d aGVs bG8=", "zh").unwrap().display, "hello");
        // -_8 decodes to [0xff, 0xef] which is not UTF-8 text, so it is not a row.
        assert!(evaluate("b64d _-8", "zh").is_none());
        assert!(evaluate("b64d !!!", "zh").is_none());
    }

    #[test]
    fn url_encode_and_decode_cover_space_plus_and_percent() {
        let enc = evaluate("url a b&c", "zh").expect("encode");
        assert_eq!(enc.tool, "url-encode");
        assert_eq!(enc.display, "a%20b%26c");
        assert_eq!(find(&enc, "tool.codec.url_form"), "a+b%26c");
        assert_eq!(find(&enc, "tool.codec.bytes"), "5");
        assert_eq!(evaluate("urlenc 中", "zh").unwrap().display, "%E4%B8%AD");

        assert_eq!(evaluate("urld a%20b%26c", "zh").unwrap().display, "a b&c");
        assert_eq!(evaluate("urld a+b", "zh").unwrap().display, "a b");
        assert_eq!(evaluate("urld %E4%BD%A0", "zh").unwrap().display, "你");
        assert!(evaluate("urld %ZZ", "zh").is_none());
        assert!(evaluate("urld %4", "zh").is_none());
    }

    #[test]
    fn hash_tools_return_known_digests_and_pick_the_requested_algorithm() {
        let sha = evaluate("hash hello", "zh").expect("hash");
        assert_eq!(sha.tool, "hash");
        assert_eq!(sha.display, "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");
        assert_eq!(find(&sha, "tool.codec.md5"), "5d41402abc4b2a76b9719d911017c592");
        assert_eq!(find(&sha, "tool.codec.sha1"), "aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d");
        assert_eq!(find(&sha, "tool.codec.sha256"), sha.display);
        assert_eq!(find(&sha, "tool.codec.bytes"), "5");
        assert_eq!(sha.detail, "文本 → SHA-256 摘要");

        assert_eq!(
            evaluate("md5 hello", "zh").unwrap().display,
            "5d41402abc4b2a76b9719d911017c592"
        );
        assert_eq!(evaluate("md5 hello", "zh").unwrap().detail, "文本 → MD5 摘要");
        assert_eq!(
            evaluate("sha-1 hello", "zh").unwrap().display,
            "aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d"
        );
        assert_eq!(
            evaluate("sha256 hello", "zh").unwrap().display,
            sha.display
        );
        assert!(evaluate("hash 你好", "zh").unwrap().display != sha.display);
        assert_eq!(find(&evaluate("hash 你好", "zh").unwrap(), "tool.codec.bytes"), "6");
    }

    #[test]
    fn jwt_decodes_header_payload_and_expiry() {
        let token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
        let r = evaluate(&format!("jwt {token}"), "zh").expect("jwt");
        assert_eq!(r.tool, "jwt");
        assert!(r.display.contains("John Doe"));
        assert!(!r.display.contains('\n'));
        assert!(find(&r, "tool.jwt.header").contains("\"alg\": \"HS256\""));
        assert!(find(&r, "tool.jwt.payload").contains("\n"));
        assert_eq!(find(&r, "tool.jwt.alg"), "HS256");
        assert!(!r.fields.iter().any(|f| f.k == tr("zh", "tool.jwt.expiry")));

        let head = URL_SAFE_NO_PAD.encode(r#"{"alg":"HS256"}"#);
        let body = URL_SAFE_NO_PAD.encode(r#"{"exp":1735632000}"#);
        let exp = evaluate(&format!("jwt {head}.{body}.sig"), "zh").unwrap();
        let expect = DateTime::<Utc>::from_timestamp(1735632000, 0)
            .unwrap()
            .with_timezone(&Local)
            .format("%Y-%m-%d %H:%M:%S")
            .to_string();
        assert_eq!(find(&exp, "tool.jwt.expiry"), expect);

        assert!(evaluate("jwt not-a-token", "zh").is_none());
        assert!(evaluate("jwt a.b.c", "zh").is_none());
        assert!(evaluate("jwt a.b", "zh").is_none());
    }

    #[test]
    fn uuid_generates_lowercase_v4_with_copyable_uppercase() {
        let r = evaluate("UUID", "zh").expect("uuid must generate");
        assert_eq!(r.tool, "uuid");
        assert!(r.sensitive, "generated identifiers use the secret copy path");
        let s = r.display.as_str();
        assert_eq!(s.len(), 36);
        let parts: Vec<&str> = s.split('-').collect();
        assert_eq!(
            parts.iter().map(|p| p.len()).collect::<Vec<_>>(),
            vec![8, 4, 4, 4, 12]
        );
        assert!(s
            .chars()
            .all(|c| c == '-' || c.is_ascii_digit() || ('a'..='f').contains(&c)));
        assert_eq!(&s[14..15], "4", "version nibble");
        assert!(matches!(&s[19..20], "8" | "9" | "a" | "b"), "variant bits");
        assert_eq!(find(&r, "tool.uuid.upper"), s.to_ascii_uppercase());
        assert_eq!(find(&r, "tool.uuid.version"), "v4");
        assert_eq!(find(&r, "tool.gen.length"), "36");
        assert_eq!(r.detail, "随机生成 → UUID v4");
        assert_ne!(
            evaluate("uuid", "zh").unwrap().display,
            evaluate("uuid", "zh").unwrap().display,
            "two calls must not return the same value"
        );
    }

    #[test]
    fn password_defaults_to_twenty_and_accepts_a_bounded_length() {
        let r = evaluate("pw", "zh").expect("bare pw must generate");
        assert_eq!(r.tool, "password");
        assert!(r.sensitive, "generated passwords use the secret copy path");
        assert_eq!(r.display.chars().count(), 20);
        assert_eq!(find(&r, "tool.gen.length"), "20");
        assert_eq!(
            find(&r, "tool.password.charset"),
            std::str::from_utf8(PW_ALL).unwrap()
        );
        assert_eq!(r.detail, "随机生成 → 20 位密码");
        assert!(r.display.chars().any(|c| c.is_ascii_uppercase()));
        assert!(r.display.chars().any(|c| c.is_ascii_lowercase()));
        assert!(r.display.chars().any(|c| c.is_ascii_digit()));
        assert!(r
            .display
            .chars()
            .any(|c| PW_SYMBOL.contains(&(c as u8))));

        // Minimum length fits exactly one character from each class.
        let four = evaluate("pw 4", "zh").unwrap();
        assert_eq!(four.display.chars().count(), 4);
        assert!(four.display.chars().any(|c| c.is_ascii_uppercase()));
        assert!(four.display.chars().any(|c| c.is_ascii_lowercase()));
        assert!(four.display.chars().any(|c| c.is_ascii_digit()));
        assert!(four.display.chars().any(|c| PW_SYMBOL.contains(&(c as u8))));
        assert_eq!(evaluate("PW 128", "zh").unwrap().display.chars().count(), 128);

        assert!(evaluate("pw 3", "zh").is_none());
        assert!(evaluate("pw 129", "zh").is_none());
        assert!(evaluate("pw 16x", "zh").is_none());
        assert!(evaluate("pw -8", "zh").is_none());
        assert!(evaluate("pw 16 extra", "zh").is_none());
        assert!(evaluate("pwx", "zh").is_none());
        assert!(evaluate("uuid x", "zh").is_none());
        assert!(evaluate("uuidx", "zh").is_none());
        assert_ne!(
            evaluate("pw", "zh").unwrap().display,
            evaluate("pw", "zh").unwrap().display,
            "two calls must not return the same password"
        );
    }

    #[test]
    fn each_tool_family_obeys_its_own_switch() {
        assert!(evaluate_with("b64 hello", "zh", true, false, true, true).is_none());
        assert!(evaluate_with("1735632000", "zh", false, true, true, true).is_none());
        assert!(evaluate_with("pw", "zh", true, true, false, true).is_none());
        assert!(evaluate_with("uuid", "zh", true, true, false, true).is_none());
        assert!(evaluate_with("cidr 192.168.1.10/24", "zh", true, true, true, false).is_none());
        assert_eq!(
            evaluate_with("b64 hello", "zh", false, true, true, true)
                .unwrap()
                .display,
            "aGVsbG8="
        );
        assert_eq!(
            evaluate_with("1735632000", "zh", true, false, true, true)
                .unwrap()
                .tool,
            "timestamp"
        );
        assert_eq!(
            evaluate_with("pw", "zh", false, false, true, true)
                .unwrap()
                .tool,
            "password"
        );
        assert_eq!(
            evaluate_with("uuid", "zh", false, false, true, true)
                .unwrap()
                .tool,
            "uuid"
        );
        assert_eq!(
            evaluate_with("cidr 192.168.1.10/24", "zh", false, false, false, true)
                .unwrap()
                .tool,
            "cidr"
        );
    }

    #[test]
    fn cidr_reports_network_broadcast_and_usable_hosts() {
        let r = evaluate("cidr 192.168.1.10/24", "zh").expect("IPv4 CIDR must parse");
        assert_eq!(r.tool, "cidr");
        assert_eq!(r.display, "192.168.1.0/24");
        assert!(!r.sensitive, "subnet output is not secret");
        assert_eq!(find(&r, "tool.cidr.network"), "192.168.1.0");
        assert_eq!(find(&r, "tool.cidr.broadcast"), "192.168.1.255");
        assert_eq!(find(&r, "tool.cidr.hosts"), "254");
        assert_eq!(find(&r, "tool.cidr.mask"), "255.255.255.0");
        assert_eq!(find(&r, "tool.cidr.wildcard"), "0.0.0.255");
        assert_eq!(find(&r, "tool.cidr.range"), "192.168.1.1 – 192.168.1.254");
        assert_eq!(find(&r, "tool.cidr.total"), "256");

        // The host bits are masked off; the app returns the normalized network.
        let r8 = evaluate("CIDR   10.1.2.3/8  ", "zh").expect("uppercase keyword and padding");
        assert_eq!(r8.display, "10.0.0.0/8");
        assert_eq!(find(&r8, "tool.cidr.broadcast"), "10.255.255.255");
        assert_eq!(find(&r8, "tool.cidr.hosts"), "16777214");
    }

    #[test]
    fn cidr_handles_point_to_point_single_host_and_whole_space() {
        let r31 = evaluate("cidr 203.0.113.4/31", "zh").unwrap();
        assert_eq!(find(&r31, "tool.cidr.network"), "203.0.113.4");
        assert_eq!(find(&r31, "tool.cidr.broadcast"), "203.0.113.5");
        assert_eq!(find(&r31, "tool.cidr.hosts"), "2");
        assert_eq!(find(&r31, "tool.cidr.range"), "203.0.113.4 – 203.0.113.5");
        assert_eq!(find(&r31, "tool.cidr.total"), "2");

        let r32 = evaluate("cidr 8.8.8.8/32", "zh").unwrap();
        assert_eq!(r32.display, "8.8.8.8/32");
        assert_eq!(find(&r32, "tool.cidr.network"), "8.8.8.8");
        assert_eq!(find(&r32, "tool.cidr.broadcast"), "8.8.8.8");
        assert_eq!(find(&r32, "tool.cidr.hosts"), "1");
        assert_eq!(find(&r32, "tool.cidr.mask"), "255.255.255.255");
        assert_eq!(find(&r32, "tool.cidr.wildcard"), "0.0.0.0");
        assert_eq!(find(&r32, "tool.cidr.range"), "8.8.8.8");
        assert_eq!(find(&r32, "tool.cidr.total"), "1");

        let r0 = evaluate("cidr 1.2.3.4/0", "zh").unwrap();
        assert_eq!(r0.display, "0.0.0.0/0");
        assert_eq!(find(&r0, "tool.cidr.network"), "0.0.0.0");
        assert_eq!(find(&r0, "tool.cidr.broadcast"), "255.255.255.255");
        assert_eq!(find(&r0, "tool.cidr.hosts"), "4294967294");
        assert_eq!(find(&r0, "tool.cidr.mask"), "0.0.0.0");
        assert_eq!(find(&r0, "tool.cidr.wildcard"), "255.255.255.255");
        assert_eq!(find(&r0, "tool.cidr.range"), "0.0.0.1 – 255.255.255.254");
        assert_eq!(find(&r0, "tool.cidr.total"), "4294967296");
    }

    #[test]
    fn cidr_needs_the_keyword_and_a_strict_ipv4_prefix() {
        for s in [
            "192.168.1.10/24",
            "cidr",
            "cidr 192.168.1.10",
            "cidr192.168.1.10/24",
            "cidr 192.168.1.256/24",
            "cidr 192.168.01.1/24",
            "cidr 192.168.1/24",
            "cidr 192.168.1.10/33",
            "cidr 192.168.1.10/-1",
            "cidr 192.168.1.10/ 24",
            "cidr 192.168.1.10/24 extra",
            "cidr 192.168.1.10/24/24",
            "cidr 2001:db8::/32",
            "cidr 1.2.3.4.5/24",
            "cidr .1.2.3/24",
        ] {
            assert!(evaluate(s, "zh").is_none(), "{s} must not trigger CIDR");
        }
    }

    #[test]
    fn keyword_prefixes_need_whitespace_and_never_panic_on_cjk() {
        for s in [
            "b64", "md5", "jwt", "url", "base64", "b64x hello", "md5x hello", "urldx hello",
            "hash: hello", "jwt: a.b.c",
        ] {
            assert!(evaluate(s, "zh").is_none(), "{s} must not trigger a codec tool");
        }
        // A multi-byte string long enough to pass the keyword length must not
        // be sliced mid-character while checking the prefix.
        assert!(evaluate("a你好世界你好世界", "zh").is_none());
        assert!(evaluate("你好世界你好世界你好世界", "zh").is_none());
    }
}
