//! `--diagnose`: answer "did sign-in actually start this copy?" from the
//! machine instead of from a log that only exists when it did.
//!
//! The failure this is built for: an entry left unquoted, with a space in the
//! path. Explorer hands the raw string to ShellExecute, which — for an unquoted
//! command line — walks it a space at a time, testing `<prefix>.exe` and then
//! `<prefix>` itself. On a profile like `C:\Users\Tyler Zhang` the first prefix
//! is `C:\Users\Tyler`; when something exists there (a stray folder, in the
//! reported case), ShellExecute opens *that* and the program never starts. The
//! process leaves no log line at all, so the log alone can only say "I did not
//! run" — never why.
//!
//! The report therefore reads three independent facts and puts them side by
//! side: what the registry holds, whether the truncation prefix exists, and
//! whether the last startup happened after this boot.

use crate::autostart;

/// What Windows decided last time: started since the machine booted, did not,
/// or never recorded a start at all.
#[derive(Debug, PartialEq, Eq)]
pub enum Verdict {
    /// No `setup: begin` line is in the log at all.
    NeverStarted,
    /// The last recorded start is older than this boot.
    NotThisBoot,
    /// The last recorded start is from this boot.
    StartedThisBoot,
}

/// The object ShellExecute would open for an unquoted entry, before it ever
/// reaches the real path.
///
/// Mirrors the documented candidate walk for an unquoted command line: the
/// string is cut at the first space and that prefix is tried as a program. A
/// quoted entry is one argument and has no truncation point, which is the whole
/// reason this build quotes it.
pub fn truncation_target(entry: &str) -> Option<String> {
    let trimmed = entry.trim();
    if trimmed.is_empty() || trimmed.starts_with('"') {
        return None;
    }
    let cut = trimmed.find(' ')?;
    let prefix = trimmed[..cut].trim_end();
    if prefix.is_empty() || prefix == trimmed {
        return None;
    }
    Some(prefix.to_string())
}

/// Compare the last recorded startup with the current boot.
///
/// A minute of slack: the log line is written a moment after the process is
/// created, and clocks are not exact enough to make a tighter window useful.
pub fn verdict(last_start_ms: Option<u64>, uptime_ms: Option<u64>, now_ms: u64) -> Verdict {
    let (Some(start), Some(uptime)) = (last_start_ms, uptime_ms) else {
        return if last_start_ms.is_some() {
            Verdict::StartedThisBoot
        } else {
            Verdict::NeverStarted
        };
    };
    let boot_ms = now_ms.saturating_sub(uptime);
    if start.saturating_add(60_000) >= boot_ms {
        Verdict::StartedThisBoot
    } else {
        Verdict::NotThisBoot
    }
}

/// "3 天 10 小时" / "42 分钟" / "不到 1 分钟".
pub fn elapsed_text(ms: u64) -> String {
    let minutes = ms / 60_000;
    if minutes < 1 {
        return "不到 1 分钟".to_string();
    }
    let days = minutes / 1440;
    let hours = (minutes % 1440) / 60;
    let mins = minutes % 60;
    if days > 0 {
        format!("{days} 天 {hours} 小时")
    } else if hours > 0 {
        format!("{hours} 小时 {mins} 分钟")
    } else {
        format!("{mins} 分钟")
    }
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(windows)]
fn uptime_ms() -> Option<u64> {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetTickCount64() -> u64;
    }
    Some(unsafe { GetTickCount64() })
}

#[cfg(not(windows))]
fn uptime_ms() -> Option<u64> {
    None
}

/// Timestamp of the newest `setup: begin` line, read from the tail of the log.
///
/// Only the tail: the file is capped but can still be several megabytes, and
/// the newest startup is by definition near the end.
fn last_start_ms() -> Option<u64> {
    let dir = std::env::var_os("LOCALAPPDATA")?;
    let path = std::path::Path::new(&dir).join("Kestrel").join("qs.log");
    let meta = std::fs::metadata(&path).ok()?;
    const WINDOW: u64 = 262_144;
    let start = meta.len().saturating_sub(WINDOW);
    let bytes = std::fs::read(&path).ok()?;
    let tail = &bytes[start as usize..];
    let text = String::from_utf8_lossy(tail);
    text.lines()
        .rev()
        .find(|line| line.contains("setup: begin"))
        .and_then(|line| line.split_whitespace().next())
        .and_then(|ts| ts.parse::<u64>().ok())
}

/// The same facts `report()` prints, in a shape a page can lay out.
///
/// Deliberately not prose: the settings window is translated into four
/// languages, so the wording belongs on that side and only the facts (which
/// form the entry is in, whether the truncated prefix is a real directory)
/// belong here.
#[derive(Debug, Clone)]
pub struct Snapshot {
    pub entry: Option<String>,
    /// `none` · `quoted_self` · `quoted_other` · `unquoted`
    pub form: &'static str,
    /// The prefix ShellExecute would try first, for an unquoted entry.
    pub truncation: Option<String>,
    /// `dir` · `file` · `missing` · `` (no truncation point)
    pub truncation_kind: &'static str,
    pub blocked: bool,
    pub installed: bool,
    pub last_start_ms: Option<u64>,
    /// `this_boot` · `earlier` · `never`
    pub started: &'static str,
    pub uptime_ms: Option<u64>,
}

/// Read everything the startup diagnosis looks at, once.
pub fn snapshot() -> Snapshot {
    let facts = autostart::facts();
    let exe = autostart::exe_path();
    let installed = autostart::installed_copy();
    let now = now_ms();
    let up = uptime_ms();
    let last = last_start_ms();

    let entry = facts.entry.clone();
    let form = match entry.as_deref() {
        None => "none",
        Some(value) => {
            let quoted = value.trim_start().starts_with('"');
            if quoted && value.trim() == format!("\"{exe}\"") {
                "quoted_self"
            } else if quoted {
                "quoted_other"
            } else {
                "unquoted"
            }
        }
    };
    let (truncation, truncation_kind) = match entry.as_deref().and_then(truncation_target) {
        None => (None, ""),
        Some(prefix) => {
            let path = std::path::Path::new(&prefix);
            let kind = if path.is_dir() {
                "dir"
            } else if path.is_file() {
                "file"
            } else {
                "missing"
            };
            (Some(prefix), kind)
        }
    };

    Snapshot {
        entry,
        form,
        truncation,
        truncation_kind,
        blocked: facts.blocked,
        installed,
        last_start_ms: last,
        started: match verdict(last, up, now) {
            Verdict::StartedThisBoot => "this_boot",
            Verdict::NotThisBoot => "earlier",
            Verdict::NeverStarted => "never",
        },
        uptime_ms: up,
    }
}

/// The whole report, as plain text. Written for a `cmd` window: no tables, no
/// ANSI, one fact per line.
pub fn report() -> String {
    let snap = snapshot();
    let now = now_ms();

    let mut out = String::new();
    out.push_str(&format!(
        "Kestrel {} 开机启动诊断\n\n",
        env!("CARGO_PKG_VERSION")
    ));

    match snap.entry.as_deref() {
        Some(value) => out.push_str(&format!("值          {value}\n")),
        None => out.push_str("值          （没有开机启动项）\n"),
    }

    if snap.entry.is_some() {
        let form = match snap.form {
            "quoted_self" => "带引号，指向本程序",
            "quoted_other" => "带引号，但指向别的路径",
            _ => "没有引号（会在第一个空格处断开）",
        };
        out.push_str(&format!("形态        {form}\n"));
    }

    // The point of the whole report: the prefix, and whether it is real.
    if let Some(prefix) = snap.truncation.as_deref() {
        let what = match snap.truncation_kind {
            "dir" => "目录",
            "file" => "文件",
            _ => "不存在",
        };
        if what == "不存在" {
            out.push_str(&format!(
                "截断        {prefix}（{what}，这次没被截住，但换个名字就会）\n"
            ));
        } else {
            out.push_str(&format!(
                "截断        {prefix}（{what}，存在）→ 开机时会去打开它，本程序不会启动\n"
            ));
        }
    } else if snap.entry.is_some() {
        out.push_str("截断        无（带引号，整串是一个路径）\n");
    }

    if snap.entry.is_some() {
        out.push_str(&format!(
            "Windows     {}\n",
            if snap.blocked {
                "已被禁用（任务管理器 → 启动 里关过）"
            } else {
                "未禁用"
            }
        ));
        out.push_str(&format!(
            "安装目录    {}\n",
            if snap.installed {
                "是（这一份会接管开机启动）"
            } else {
                "否（便携版不接管开机启动）"
            }
        ));
    }

    let start_text = match snap.last_start_ms {
        Some(start) => {
            let age = now.saturating_sub(start);
            match snap.started {
                "this_boot" => format!("{}前（本次开机之后）", elapsed_text(age)),
                "earlier" => format!("{}前（早于本次开机）", elapsed_text(age)),
                _ => format!("{}前", elapsed_text(age)),
            }
        }
        None => "没有记录".to_string(),
    };
    out.push_str(&format!("上次启动    {start_text}\n"));
    if let Some(up) = snap.uptime_ms {
        out.push_str(&format!("本次开机    {}前\n", elapsed_text(up)));
    }

    out.push_str(&format!(
        "\n{}\n",
        match snap.started {
            "this_boot" => "结论：本次开机后 Kestrel 启动过。",
            "earlier" => "结论：本次开机后 Kestrel 没有启动。先看上面的「截断」那一行。",
            _ => "结论：没有找到任何启动记录，装上之后可能一次都没起来过。",
        }
    ));
    if snap.entry.is_none() {
        out.push_str("打开设置里的「开机启动」再跑一次本诊断，会把启动项写好。\n");
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const EXE: &str = r"C:\Users\Tyler Zhang\AppData\Local\Kestrel\kestrel.exe";

    #[test]
    fn a_quoted_entry_has_no_truncation_point() {
        assert_eq!(truncation_target(&format!("\"{EXE}\"")), None);
        assert_eq!(truncation_target("  \"C:\\a b\\x.exe\"  "), None);
    }

    #[test]
    fn an_unquoted_entry_is_cut_at_the_first_space() {
        assert_eq!(
            truncation_target(&format!("{EXE} ")),
            Some(r"C:\Users\Tyler".to_string())
        );
        assert_eq!(
            truncation_target(r"C:\Program Files\qBittorrent\qbittorrent.exe"),
            Some(r"C:\Program".to_string())
        );
        // No space, no split.
        assert_eq!(truncation_target(r"C:\kestrel\kestrel.exe"), None);
        assert_eq!(truncation_target(""), None);
    }

    #[test]
    fn the_verdict_compares_the_start_against_this_boot() {
        let now = 1_000_000_000u64;
        let boot = now - 3_600_000; // booted an hour ago
        assert_eq!(
            verdict(Some(boot + 60_000), Some(3_600_000), now),
            Verdict::StartedThisBoot
        );
        assert_eq!(
            verdict(Some(boot - 86_400_000), Some(3_600_000), now),
            Verdict::NotThisBoot
        );
        assert_eq!(verdict(None, Some(3_600_000), now), Verdict::NeverStarted);
        // A start within the minute before boot is still this boot: the log line
        // is written just after the process appears.
        assert_eq!(
            verdict(Some(boot - 30_000), Some(3_600_000), now),
            Verdict::StartedThisBoot
        );
    }

    #[test]
    fn elapsed_reads_like_a_sentence() {
        assert_eq!(elapsed_text(30_000), "不到 1 分钟");
        assert_eq!(elapsed_text(42 * 60_000), "42 分钟");
        assert_eq!(elapsed_text(150 * 60_000), "2 小时 30 分钟");
        assert_eq!(elapsed_text((3 * 1440 + 600) * 60_000), "3 天 10 小时");
    }
}
