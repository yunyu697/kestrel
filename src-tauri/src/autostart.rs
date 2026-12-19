//! Launch at sign-in: what Windows actually has, and keeping it true.
//!
//! The autostart plugin stores the path of the *running* executable. That is
//! right for an installed copy and wrong for every other one: running a
//! portable build once repointed the entry at a folder that was deleted soon
//! after, so sign-in then failed silently while the switch still read "on".
//! Worse, the old code wrote the entry only when the switch was saved and
//! swallowed every error (`let _ =`), so a broken sign-in left no trace in the
//! log at all — and nothing ever noticed that Windows had marked the entry
//! disabled, which keeps it from running no matter what the switch says.
//!
//! The rule here: an installed copy owns the entry and repairs it; a portable
//! copy never touches it; and both write down what the registry really holds, so
//! the next "it did not start" can be answered from the log.

use tauri::AppHandle;

#[cfg(windows)]
const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(windows)]
const APPROVED: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
/// The value name the installer writes and the plugin used: the product name,
/// not the crate name.
#[cfg(windows)]
const VALUE: &str = "Kestrel";

/// What the OS currently has — read back, never assumed.
#[derive(Debug, Default, Clone)]
pub struct Facts {
    /// The raw `Run` value exactly as stored (straight quotes, stray spaces and
    /// all), so the log shows what Windows will actually execute.
    pub entry: Option<String>,
    /// `StartupApproved\Run` marks it disabled: the entry exists, but Explorer
    /// will not start it.
    pub blocked: bool,
}

/// What to do about the entry, decided without touching the machine.
#[derive(Debug, PartialEq, Eq)]
pub enum Plan {
    /// Nothing to do.
    Leave,
    /// Write (or overwrite) the entry so it points at this executable.
    Write,
    /// Remove the entry.
    Delete,
}

/// `desired` is the switch; `installed` says whether this copy owns sign-in;
/// `entry` is what the registry holds; `exe` is this executable.
pub fn plan(desired: bool, installed: bool, entry: Option<&str>, exe: &str) -> Plan {
    if !desired {
        return if entry.is_some() {
            Plan::Delete
        } else {
            Plan::Leave
        };
    }
    // A portable copy must never take over sign-in: its own folder is temporary
    // by nature, and pointing the entry there is how sign-in died before.
    if !installed {
        return Plan::Leave;
    }
    if entry.is_some_and(|e| same_path(e, exe)) {
        Plan::Leave
    } else {
        Plan::Write
    }
}

/// The one form this build writes: the path in quotes.
///
/// Windows runs an unquoted entry too, but unquoted is ambiguous — it walks the
/// string a space at a time looking for a program, so `C:\Users\Tyler.exe`
/// would win over `C:\Users\Tyler Zhang\AppData\Local\Kestrel\kestrel.exe` if
/// it ever existed, and the space it splits on depends on where the folders
/// land. Comparisons elsewhere accept noise; this one does not, because it is
/// what goes into the registry.
fn canonical(exe: &str) -> String {
    format!("\"{exe}\"")
}

/// Is the stored command exactly what this build would write?
///
/// Deliberately exact, not "equivalent". The old plugin left the path unquoted
/// and once left a trailing space on it, and an earlier version of this module
/// called those equivalent, so the entry was judged correct and never cleaned
/// — it still holds that form today. Accepting noise here means the value never
/// stabilises into the quoted form the release notes promise. One rewrite, then
/// the string matches byte for byte and every later boot leaves it alone.
fn same_path(stored: &str, exe: &str) -> bool {
    stored == canonical(exe)
}

/// Is this executable a copy that lives in an install folder?
///
/// Only such a copy may own the sign-in entry. Everything else — the portable
/// zip, a copy next to the sources, a debug build — is a visitor.
pub fn installed_copy() -> bool {
    let Ok(exe) = std::env::current_exe() else {
        return false;
    };
    let Some(dir) = exe.parent().map(|p| long_path(p).to_lowercase()) else {
        return false;
    };
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        let target = long_path(&std::path::Path::new(&local).join("Kestrel")).to_lowercase();
        if dir == target {
            return true;
        }
    }
    for var in ["ProgramFiles", "ProgramFiles(x86)"] {
        if let Ok(pf) = std::env::var(var) {
            let base = long_path(std::path::Path::new(&pf)).to_lowercase();
            if dir.starts_with(&format!("{base}\\kestrel")) {
                return true;
            }
        }
    }
    false
}

/// The long form of a path, without the `\\?\` prefix.
///
/// Why it matters: `current_exe` hands back whatever form the process was
/// started with, so a launch through an 8.3 path would store
/// `…\TYLERZ~1\…` in the sign-in entry and then look like a different command
/// on the next boot. Normalising first keeps the entry stable and readable.
#[cfg(windows)]
fn long_path(p: &std::path::Path) -> String {
    let canon = std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
    let s = canon.to_string_lossy().to_string();
    s.strip_prefix(r"\\?\").map(|t| t.to_string()).unwrap_or(s)
}

#[cfg(not(windows))]
fn long_path(p: &std::path::Path) -> String {
    p.to_string_lossy().to_string()
}

/// This executable, in long form.
pub fn exe_path() -> String {
    std::env::current_exe()
        .map(|p| long_path(&p))
        .unwrap_or_default()
}

/// Read the current state and put it right. Returns the line to log.
pub fn reconcile(app: &AppHandle, desired: bool) -> String {
    let exe = exe_path();
    let installed = installed_copy();
    let facts = read_facts();
    let action = plan(desired, installed, facts.entry.as_deref(), &exe);

    let mut applied = String::from("nothing to do");
    match action {
        Plan::Leave => {
            if desired && !installed {
                applied = "left alone (this copy is not installed)".to_string();
            }
        }
        Plan::Write => {
            applied = match write_entry(&exe) {
                Ok(()) => format!("wrote {exe}"),
                Err(e) => format!("write FAILED ({e})"),
            };
        }
        Plan::Delete => {
            applied = match delete_entry() {
                Ok(()) => "deleted".to_string(),
                // `delete_value` cannot tell "gone" from "refused"; ask again.
                Err(e) => {
                    if read_facts().entry.is_none() {
                        "deleted".to_string()
                    } else {
                        format!("delete FAILED ({e})")
                    }
                }
            };
        }
    }

    // macOS and Linux keep using the plugin; it owns its own storage there.
    #[cfg(not(windows))]
    {
        use tauri_plugin_autostart::ManagerExt;
        let a = app.autolaunch();
        let on = a.is_enabled().unwrap_or(false);
        if desired && !on {
            applied = match a.enable() {
                Ok(()) => "enabled (plugin)".into(),
                Err(e) => format!("enable FAILED ({e})"),
            };
        } else if !desired && on {
            applied = match a.disable() {
                Ok(()) => "disabled (plugin)".into(),
                Err(e) => format!("disable FAILED ({e})"),
            };
        }
    }
    #[cfg(windows)]
    let _ = app;

    let after = if matches!(action, Plan::Write | Plan::Delete) {
        read_facts()
    } else {
        facts.clone()
    };
    let blocked = if after.blocked {
        " BLOCKED-BY-WINDOWS"
    } else {
        ""
    };
    let entry = after.entry.as_deref().unwrap_or("(none)");
    format!("autostart: desired={desired} installed={installed} entry=\"{entry}\"{blocked} -> {applied}")
}

/// The switch was turned on by hand: drop Windows' "disabled" marker, which
/// otherwise keeps the entry from ever running. Only an explicit user action
/// calls this — a sign-in run must not fight the user's Task Manager choice.
pub fn unblock() -> bool {
    #[cfg(windows)]
    {
        use crate::win::reg::{write_bytes, Root};
        if !read_facts().blocked {
            return false;
        }
        // The "enabled by the user" marker: 02 followed by zeros.
        write_bytes(
            Root::CurrentUser,
            APPROVED,
            VALUE,
            &[2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        )
    }
    #[cfg(not(windows))]
    false
}

/// The raw state of the machine, for callers that only report on it.
pub fn facts() -> Facts {
    read_facts()
}

fn read_facts() -> Facts {
    #[cfg(windows)]
    {
        use crate::win::reg::{read_raw, read_string, Root};
        let entry = read_string(Root::CurrentUser, RUN, VALUE);
        // `StartupApproved` keeps a binary marker whose low bit is 1 while the
        // entry is disabled (03 / 07) and 0 while it is enabled (02 / 06).
        // Windows writes it when the switch is flipped in Task Manager, and an
        // entry with the bit set never runs.
        let blocked = read_raw(Root::CurrentUser, APPROVED, VALUE)
            .and_then(|b| b.first().copied())
            .is_some_and(|b| b & 1 == 1);
        Facts { entry, blocked }
    }
    #[cfg(not(windows))]
    {
        Facts::default()
    }
}

fn write_entry(exe: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        use crate::win::reg::{write_string, Root};
        // Quoted: the path contains a space, and an unquoted entry makes Windows
        // walk the string looking for a program to run.
        if write_string(Root::CurrentUser, RUN, VALUE, &format!("\"{exe}\"")) {
            Ok(())
        } else {
            Err("RegSetValueEx refused".to_string())
        }
    }
    #[cfg(not(windows))]
    {
        let _ = exe;
        Ok(())
    }
}

fn delete_entry() -> Result<(), String> {
    #[cfg(windows)]
    {
        use crate::win::reg::{delete_value, Root};
        if delete_value(Root::CurrentUser, RUN, VALUE) {
            Ok(())
        } else {
            Err("RegDeleteValue refused".to_string())
        }
    }
    #[cfg(not(windows))]
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const EXE: &str = r"C:\Users\Tyler Zhang\AppData\Local\Kestrel\kestrel.exe";

    #[test]
    fn an_installed_copy_writes_the_entry_when_it_is_missing_or_wrong() {
        assert_eq!(plan(true, true, None, EXE), Plan::Write);
        assert_eq!(
            plan(true, true, Some(r"D:\old\kestrel.exe"), EXE),
            Plan::Write
        );
        // The form this build writes is left alone.
        assert_eq!(
            plan(true, true, Some(&format!("\"{EXE}\"")), EXE),
            Plan::Leave
        );
    }

    #[test]
    fn an_entry_left_in_the_old_unquoted_form_is_normalised_once() {
        // What the old plugin actually left behind: no quotes, and a trailing
        // space. Windows runs it, so an earlier version of `same_path` called it
        // equivalent and the entry stayed like this forever.
        assert_eq!(plan(true, true, Some(EXE), EXE), Plan::Write);
        assert_eq!(plan(true, true, Some(&format!("{EXE} ")), EXE), Plan::Write);
        // A quoted path in another case, or with forward slashes, is also not
        // byte-identical, so it gets rewritten into the canonical form.
        assert_eq!(
            plan(
                true,
                true,
                Some(r"c:\users\tyler zhang\appdata\local\kestrel\kestrel.exe"),
                EXE
            ),
            Plan::Write
        );
        assert_eq!(canonical(EXE), format!("\"{EXE}\""));
        // …and the value this build writes compares equal to itself, so the
        // rewrite happens once, not on every boot.
        assert!(same_path(&canonical(EXE), EXE));
    }

    #[test]
    fn a_portable_copy_never_takes_over_sign_in() {
        // The regression: a build run out of a temp folder repointed the entry
        // at itself, and sign-in died once that folder went away.
        assert_eq!(
            plan(true, false, Some(r"C:\old\Kestrel\kestrel.exe"), EXE),
            Plan::Leave
        );
        assert_eq!(plan(true, false, None, EXE), Plan::Leave);
    }

    #[test]
    fn turning_the_switch_off_removes_the_entry() {
        assert_eq!(plan(false, true, Some(EXE), EXE), Plan::Delete);
        assert_eq!(
            plan(false, false, Some(r"D:\x\kestrel.exe"), EXE),
            Plan::Delete
        );
        assert_eq!(plan(false, true, None, EXE), Plan::Leave);
    }

    #[test]
    fn a_different_argument_is_a_different_command() {
        // Something appended a switch, so this is no longer what the build would
        // write and it gets rewritten.
        assert_eq!(
            plan(true, true, Some(&format!("\"{EXE}\" --minimized")), EXE),
            Plan::Write
        );
    }
}
