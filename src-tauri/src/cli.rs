//! The public command line.
//!
//! Exactly five parameters are supported and documented. Everything else the
//! binary accepts (`--open-helper`, `--run-helper`, `--watchdog`, `--install`,
//! `--parent`, `--exe`, `--no-single-instance`) is internal plumbing that the
//! app passes to a copy of itself; typing any of those by hand either does
//! nothing visible or reproduces a crash the user cannot act on, so they stay
//! out of the help text on purpose.
//!
//! `--settings` used to be a verification-only entry point ("open the settings
//! window without touching the tray so it can be measured") and is now a
//! supported way in: it is the only way to reach settings from a shell, a
//! shortcut, or a script while the tray icon is hidden or the launcher is
//! running. The behaviour on a second launch — tell the running copy to open
//! the window instead of starting a second one — is part of the contract, see
//! `instance::WM_KESTREL_SETTINGS`.

/// Text printed by `--help`. Kept ASCII-art free and line-width small so a
/// `cmd` window does not wrap it into something unreadable.
pub const HELP: &str = "\
Kestrel — 即时文件搜索与启动器

用法：kestrel.exe [选项]

选项：
  --settings        直接打开设置窗口，不经过托盘图标。
                    已经有一份在运行时，会请那一份打开设置，
                    不会再启动第二个实例。
  --diagnose        检查开机启动是否真的会生效，打印结果后退出。
                    会读注册表里的值、Windows 是否禁用、上次启动时间。
  --dialogs         列出当前屏幕上的文件 / 文件夹对话框，以及快速切换
                    能不能吸附它们，打印结果后退出。
  -h, --help        显示本说明后退出。
  -V, --version     显示版本号后退出。

不带参数启动时，Kestrel 常驻后台，双击 Ctrl 唤起启动器。
";

/// What the command line asks for before any window exists.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    /// Start normally; `settings` also opens the settings window.
    Run { settings: bool },
    /// Print the startup diagnosis and exit.
    Diagnose,
    /// Print the dialog inventory and exit.
    Dialogs,
    /// Print [`HELP`] and exit.
    Help,
    /// Print the version and exit.
    Version,
}

/// Parse the arguments the process was started with.
///
/// `--help` and `--version` win over `--settings`: asking what the flags mean
/// should never open a window. Parsing is presence-based (no values, no
/// ordering), so the result depends only on the set of flags.
pub fn parse(args: &[String]) -> Action {
    let has = |needle: &str| args.iter().any(|a| a == needle);
    if has("-h") || has("--help") {
        return Action::Help;
    }
    if has("-V") || has("--version") {
        return Action::Version;
    }
    if has("--diagnose") {
        return Action::Diagnose;
    }
    if has("--dialogs") {
        return Action::Dialogs;
    }
    Action::Run {
        settings: has("--settings"),
    }
}

/// The version line printed by `--version`.
pub fn version_text() -> String {
    format!("Kestrel {}\n", env!("CARGO_PKG_VERSION"))
}

/// Show text to whoever asked for it.
///
/// This is a GUI-subsystem binary: it owns no console, so a plain `print!`
/// goes to a null handle and `kestrel.exe --help` would look like it did
/// nothing.
///
/// Three cases, in this order:
///
/// 1. The caller redirected stdout (a file, a pipe) — the handle is already
///    usable and the text goes there. This is what makes
///    `kestrel.exe --help > help.txt` and `| more` work from a script, where
///    there is no console to attach to at all.
/// 2. There is a parent console — attach to it so the text lands in the `cmd`
///    or PowerShell window the command was typed in.
/// 3. Neither: the exe was double-clicked, or started with no console and no
///    redirection. A message box is the only place left to put the text; it is
///    skipped when `KESTREL_NO_PROMPT` is set, for unattended runs.
///
/// A write that fails is the only signal available that nothing was listening,
/// so it decides between case 1 and the fallbacks.
#[cfg(windows)]
pub fn emit(text: &str) {
    use std::ffi::OsStr;
    use std::io::Write;
    use std::os::windows::ffi::OsStrExt;

    #[link(name = "kernel32")]
    extern "system" {
        fn AttachConsole(process_id: u32) -> i32;
        fn FreeConsole() -> i32;
    }
    #[link(name = "user32")]
    extern "system" {
        fn MessageBoxW(hwnd: isize, text: *const u16, caption: *const u16, flags: u32) -> i32;
    }

    /// `ATTACH_PARENT_PROCESS` — attach to the console that started us.
    const ATTACH_PARENT_PROCESS: u32 = 0xFFFF_FFFF;
    const MB_OK: u32 = 0x0000_0000;
    const MB_ICONINFORMATION: u32 = 0x0000_0040;
    const MB_SETFOREGROUND: u32 = 0x0001_0000;

    // Attach first: a console started with no inherited handles (cmd /c start,
    // some launchers) leaves stdout pointing at nothing until the process is
    // attached, and the write below would then fail for the wrong reason.
    // Detach again afterwards: the console belongs to the shell, and leaving it
    // attached can hold the shell's output pending until the process exits.
    let attached = unsafe { AttachConsole(ATTACH_PARENT_PROCESS) } != 0;
    let written = {
        let mut out = std::io::stdout();
        out.write_all(text.as_bytes()).is_ok() && out.flush().is_ok()
    };
    if attached {
        unsafe {
            FreeConsole();
        }
    }
    if written {
        return;
    }
    if std::env::var_os("KESTREL_NO_PROMPT").is_some() {
        return;
    }
    let body: Vec<u16> = OsStr::new(text).encode_wide().chain(Some(0)).collect();
    let caption: Vec<u16> = OsStr::new("Kestrel").encode_wide().chain(Some(0)).collect();
    unsafe {
        MessageBoxW(
            0,
            body.as_ptr(),
            caption.as_ptr(),
            MB_OK | MB_ICONINFORMATION | MB_SETFOREGROUND,
        );
    }
}

/// Non-Windows builds have a console or a terminal by construction.
#[cfg(not(windows))]
pub fn emit(text: &str) {
    use std::io::Write;
    let mut out = std::io::stdout();
    let _ = out.write_all(text.as_bytes());
    let _ = out.flush();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn argv(items: &[&str]) -> Vec<String> {
        items.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn no_flags_runs_without_settings() {
        assert_eq!(
            parse(&argv(&["kestrel.exe"])),
            Action::Run { settings: false }
        );
    }

    #[test]
    fn settings_flag_is_recognised() {
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--settings"])),
            Action::Run { settings: true }
        );
    }

    #[test]
    fn help_wins_over_settings() {
        // Asking what a flag means must not open a window.
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--settings", "--help"])),
            Action::Help
        );
        assert_eq!(parse(&argv(&["kestrel.exe", "-h"])), Action::Help);
    }

    #[test]
    fn version_wins_over_settings_and_help_wins_over_version() {
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--settings", "-V"])),
            Action::Version
        );
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--version", "--help"])),
            Action::Help
        );
    }

    #[test]
    fn internal_flags_do_not_leak_into_the_public_parse() {
        // A watchdog or helper launch must still be a normal `Run`; those
        // branches are handled before this parser is consulted.
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--watchdog"])),
            Action::Run { settings: false }
        );
    }

    #[test]
    fn help_documents_every_public_flag() {
        for flag in [
            "--settings",
            "--diagnose",
            "--dialogs",
            "--help",
            "--version",
        ] {
            assert!(HELP.contains(flag), "help does not mention {flag}");
        }
        for internal in ["--open-helper", "--run-helper", "--watchdog", "--install"] {
            assert!(
                !HELP.contains(internal),
                "help should not advertise the internal flag {internal}"
            );
        }
    }

    #[test]
    fn diagnose_is_its_own_action_and_loses_to_help() {
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--diagnose"])),
            Action::Diagnose
        );
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--diagnose", "--help"])),
            Action::Help
        );
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--diagnose", "-V"])),
            Action::Version
        );
    }

    #[test]
    fn dialogs_is_its_own_action_and_loses_to_help() {
        assert_eq!(parse(&argv(&["kestrel.exe", "--dialogs"])), Action::Dialogs);
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--dialogs", "--help"])),
            Action::Help
        );
        assert_eq!(
            parse(&argv(&["kestrel.exe", "--dialogs", "-V"])),
            Action::Version
        );
    }

    #[test]
    fn version_text_starts_with_the_crate_version() {
        let text = version_text();
        assert!(text.starts_with("Kestrel "));
        assert!(text.contains(env!("CARGO_PKG_VERSION")));
    }
}
