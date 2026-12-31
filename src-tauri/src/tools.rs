//! Inline utilities evaluated on the search line.
//!
//! The calculator answers "what is this expression"; a tool answers "what does
//! this input mean". Each tool returns the same shape — one primary value (the
//! row title, copied on Enter) plus labelled secondary fields (the preview) —
//! so every tool lands in the same place on screen and in the same key path.
//!
//! Kept separate from `calc.rs` on purpose: `calc::evaluate` runs later and a
//! bare date such as `2026-12-31` would otherwise be read as a subtraction.

use chrono::{DateTime, Datelike, Local, NaiveDate, NaiveDateTime, TimeZone, Utc};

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

/// Evaluate the typed text against every enabled inline tool.
pub fn evaluate(raw: &str, lang: &str) -> Option<ToolResult> {
    timestamp(raw, lang)
}

/// Split an optional leading keyword (`ts`, `时间戳`, `timestamp`).
fn split_prefix(raw: &str) -> (bool, &str) {
    let t = raw.trim();
    for p in ["timestamp", "时间戳", "ts"] {
        if t.len() > p.len() {
            let (head, tail) = t.split_at(p.len());
            if head.eq_ignore_ascii_case(p) {
                if let Some(rest) = tail.strip_prefix(char::is_whitespace) {
                    let rest = rest.trim();
                    if !rest.is_empty() {
                        return (true, rest);
                    }
                }
            }
        }
    }
    (false, t)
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
}
