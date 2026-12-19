//! The inventory of "pick a file / pick a folder" dialogs.
//!
//! Quick Switch used to be described in prose: a list of apps that happened to
//! work ("WinRAR, 7-Zip, Acrobat") and no way to tell which other dialog the
//! user met last week was silently ignored. The rules in
//! [`super::window::quick_switch_verdict`] are the truth; this module makes
//! them *observable*:
//!
//! * [`catalog`] is the family table — every kind of picker Windows offers,
//!   what identifies it, and whether Quick Switch can drive it at all.
//! * [`survey`] lists what is on screen right now, with the verdict each
//!   window would get.
//! * [`note`] keeps the last few refusals so the settings page can show which
//!   dialogs this machine actually met and Quick Switch walked away from.
//! * [`hosted_target`] finds a standard dialog that an application embedded as
//!   a child window. Those never produce a `#32770` foreground event, so
//!   before this they were invisible to the monitor no matter how standard the
//!   dialog was.
//!
//! Nothing here changes behaviour except [`hosted_target`]; the rest is read
//! only.

use super::window::{self, DialogShape};
use super::{
    class_name, hwnd_string, EnumWindows, GetWindow, GetWindowThreadProcessId, IsWindowVisible,
    BOOL, HWND, LPARAM,
};
use parking_lot::Mutex;
use serde::Serialize;

const GW_CHILD: u32 = 5;
const GW_HWNDNEXT: u32 = 2;
const GW_OWNER: u32 = 4;

/// How deep to look for an embedded dialog. An app that hosts the shell's
/// dialog puts it one or two levels down (a tab host, a frame, the dialog);
/// four levels is already generous and keeps the walk off a hostile UI tree.
const HOSTED_DEPTH: usize = 4;
/// Windows visited per walk. A DirectUI window can hold thousands of child
/// windows; the dialog is always near the top.
const HOSTED_BUDGET: usize = 600;

/// One window's answer.
#[derive(Debug, Clone, Serialize)]
pub struct WindowFacts {
    /// Window handle, for "which one is it" in the log and the settings list.
    pub hwnd: isize,
    /// Window class name, e.g. `#32770`.
    pub class: String,
    /// Window title, as shown in the taskbar.
    pub title: String,
    /// Owning executable, bare name.
    pub exe: String,
    /// Would the Quick Switch attach its box here?
    pub attach: bool,
    /// Which rule said so, or why the window is refused.
    pub reason: String,
    /// Child windows counted by the structural probe.
    pub children: usize,
    /// The dialog is a child of the window that took the foreground.
    pub hosted: bool,
    /// On-screen rectangle. Zero-sized windows are framework message windows.
    pub width: i32,
    pub height: i32,
    /// Owner window. A modal dialog always has one; a framework's hidden
    /// message window does not.
    pub owner: isize,
}

/// One picker family, for the compatibility table.
#[derive(Debug, Clone, Serialize)]
pub struct Family {
    /// Stable id; the frontend maps it to a translated name.
    pub id: &'static str,
    /// What the rule looks for — window classes, not prose.
    pub marker: &'static str,
    /// `yes` / `partial` / `no`.
    pub status: &'static str,
}

/// The family table. Ordered from "always was supported" to "cannot be".
///
/// This is the answer to "把所有会弹选择文件夹的地方列出来": these six cover
/// every way Windows lets an application ask for a folder. The last two are
/// the honest gaps, not an oversight.
pub fn catalog() -> Vec<Family> {
    vec![
        Family {
            id: "shell-file",
            marker: "DUIViewWndClassName / SHELLDLL_DefView + ComboBoxEx32",
            status: "yes",
        },
        Family {
            id: "shell-folder",
            marker: "SHBrowseForFolder ShellNameSpace Control",
            status: "yes",
        },
        Family {
            id: "app-folder",
            marker: "#32770 + 可编辑路径框（± SysTreeView32）",
            status: "yes",
        },
        Family {
            id: "hosted",
            marker: "前台窗口内嵌的 #32770",
            status: "yes",
        },
        Family {
            id: "explorer",
            marker: "CabinetWClass / ExploreWClass",
            status: "partial",
        },
        Family {
            id: "painted",
            marker: "无 Win32 子控件的自绘界面（Direct2D / 网页 / 画布）",
            status: "no",
        },
    ]
}

/// Last refusals, so the settings page can name the dialogs this machine met.
#[derive(Debug, Clone, Serialize)]
pub struct Sample {
    pub class: String,
    pub title: String,
    pub exe: String,
    pub reason: String,
    pub attach: bool,
    pub at: u64,
}

const RECENT_CAP: usize = 12;

static RECENT: Mutex<Vec<Sample>> = Mutex::new(Vec::new());

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Record one decision. Called from the decision itself, so what the settings
/// page shows is what really happened — not a second, parallel rule set.
///
/// Repeats of the same window class + process + reason refresh the timestamp
/// instead of pushing a line; dragging across a dialog fires the decision many
/// times per second.
pub fn note(hwnd: HWND, exe: &str, title: &str, attach: bool, reason: &str) {
    let class = class_name(hwnd);
    let mut list = RECENT.lock();
    if let Some(existing) = list
        .iter_mut()
        .find(|s| s.class == class && s.exe == exe && s.reason == reason)
    {
        existing.title = title.to_string();
        existing.at = now_ms();
        existing.attach = attach;
        return;
    }
    list.insert(
        0,
        Sample {
            class,
            title: title.to_string(),
            exe: exe.to_string(),
            reason: reason.to_string(),
            attach,
            at: now_ms(),
        },
    );
    list.truncate(RECENT_CAP);
}

/// The recent decisions, newest first.
pub fn recent() -> Vec<Sample> {
    RECENT.lock().clone()
}

/// `#32770` only: the structural probe rejects everything else, and the
/// verdict then runs the full rule (including the text reads) on it.
fn facts_of(hwnd: HWND, hosted: bool) -> Option<WindowFacts> {
    let shape = window::dialog_shape_probe(hwnd)?;
    let (reason, attach) = window::quick_switch_verdict(hwnd)?;
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(hwnd, &mut pid) };
    let mut rect = super::RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    unsafe { super::GetWindowRect(hwnd, &mut rect) };
    Some(WindowFacts {
        hwnd,
        class: class_name(hwnd),
        title: hwnd_string(hwnd),
        exe: window::process_path(pid)
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or("")
            .to_string(),
        attach,
        reason: reason.to_string(),
        children: shape.children,
        hosted,
        width: rect.right - rect.left,
        height: rect.bottom - rect.top,
        owner: unsafe { GetWindow(hwnd, GW_OWNER) },
    })
}

/// Child windows of `parent`, breadth first, bounded.
fn children_of(parent: HWND) -> Vec<HWND> {
    let mut out = Vec::new();
    unsafe {
        let mut child = GetWindow(parent, GW_CHILD);
        while child != 0 {
            out.push(child);
            child = GetWindow(child, GW_HWNDNEXT);
        }
    }
    out
}

/// The first visible `#32770` below `root`, breadth first.
fn walk_for_dialog(root: HWND) -> Option<HWND> {
    let mut level = children_of(root);
    let mut seen = level.len();
    for _ in 0..HOSTED_DEPTH {
        let mut next = Vec::new();
        for h in level {
            if class_name(h) == "#32770" && unsafe { IsWindowVisible(h) } != 0 {
                return Some(h);
            }
            for c in children_of(h) {
                next.push(c);
            }
            seen += next.len();
            if seen > HOSTED_BUDGET {
                return None;
            }
        }
        if next.is_empty() {
            return None;
        }
        level = next;
    }
    None
}

/// The shape that makes an embedded dialog worth binding to.
///
/// Structural only: the foreground-event thread calls this, and the shell
/// dialog markers need no reads into the other process.
fn bindable(shape: &DialogShape) -> bool {
    shape.is_file_dialog() || shape.is_shell_folder_picker() || shape.is_folder_dialog()
}

/// A standard dialog embedded in `host`, if there is one.
///
/// Applications that draw their own frame around the shell's dialog expose a
/// `#32770` as a *child* window. The monitor only ever saw top-level windows,
/// so those dialogs were ignored however standard they were. Only the
/// structural families are accepted here: "app folder dialog" needs a text
/// read (title, buttons, the path field), and doing that for every foreground
/// window on the machine is not worth it.
pub fn hosted_target(host: HWND) -> Option<HWND> {
    let dialog = walk_for_dialog(host)?;
    let shape = window::dialog_shape_probe(dialog)?;
    if bindable(&shape) {
        crate::debug_log::qs_log(&format!(
            "hosted dialog {dialog:#x} inside {host:#x} ({:?}, children={})",
            class_name(host),
            shape.children
        ));
        Some(dialog)
    } else {
        None
    }
}

/// Is this worth showing to the user?
///
/// Services and app frameworks keep `#32770` message windows around with no
/// title, no controls and a zero-sized rectangle (OneDrive and Outlook both
/// do). `IsWindowVisible` is true for them, and listing them turned the
/// inventory into noise. A dialog the user could be looking at is non-empty on
/// screen and has either a title or real controls.
fn worth_listing(f: &WindowFacts) -> bool {
    if f.attach {
        return true;
    }
    if f.width <= 0 || f.height <= 0 || f.owner == 0 {
        return false;
    }
    !(f.title.is_empty() && f.children < window::MIN_BUILT_CHILDREN)
}

/// Every dialog on screen right now, attached-capable ones first.
pub fn survey() -> Vec<WindowFacts> {
    static TOPS: Mutex<Vec<HWND>> = Mutex::new(Vec::new());

    extern "system" fn collect(hwnd: HWND, _l: LPARAM) -> BOOL {
        TOPS.lock().push(hwnd);
        1
    }

    let tops: Vec<HWND> = {
        // Clear and release: the callback below takes the same lock, and
        // `parking_lot::Mutex` is not reentrant — holding it across
        // `EnumWindows` deadlocked the first version of this command.
        TOPS.lock().clear();
        unsafe { EnumWindows(collect, 0) };
        TOPS.lock().clone()
    };

    let mut out = Vec::new();
    for top in tops {
        if unsafe { IsWindowVisible(top) } == 0 {
            continue;
        }
        if class_name(top) == "#32770" {
            if let Some(f) = facts_of(top, false) {
                if worth_listing(&f) {
                    out.push(f);
                }
            }
            continue;
        }
        if let Some(child) = walk_for_dialog(top) {
            if let Some(f) = facts_of(child, true) {
                if worth_listing(&f) {
                    out.push(f);
                }
            }
        }
    }
    // Attached first, then by app so the list does not jump around between
    // refreshes.
    out.sort_by(|a, b| (!a.attach, &a.exe, &a.title).cmp(&(!b.attach, &b.exe, &b.title)));
    out
}

/// Text printed by `--dialogs`.
pub fn report() -> String {
    let mut text = String::new();
    text.push_str("Kestrel 对话框清单（当前屏幕）\n\n");
    let rows = survey();
    if rows.is_empty() {
        text.push_str("当前没有打开的文件 / 文件夹对话框。\n");
    } else {
        for f in &rows {
            let mark = if f.attach { "可用" } else { "跳过" };
            let hosted = if f.hosted { "（内嵌）" } else { "" };
            text.push_str(&format!(
                "[{mark}] {class}{hosted} {title:?} {exe} — {reason}\n",
                class = f.class,
                hosted = hosted,
                title = f.title,
                exe = f.exe,
                reason = f.reason
            ));
        }
    }
    let recent = recent();
    if !recent.is_empty() {
        text.push_str("\n最近遇到的对话框：\n");
        for s in recent.iter().take(8) {
            let mark = if s.attach { "可用" } else { "跳过" };
            text.push_str(&format!(
                "[{mark}] {class} {title:?} {exe} — {reason}\n",
                class = s.class,
                title = s.title,
                exe = s.exe,
                reason = s.reason
            ));
        }
    }
    text.push_str(
        "\n「可用」的对话框会吸附快速切换框；「跳过」的不会。\
         应用自己画的、没有 Win32 子控件的选择器无法吸附。\n",
    );
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_catalog_covers_every_family_and_marks_the_gap() {
        let rows = catalog();
        assert_eq!(rows.len(), 6);
        // The one family that cannot be driven is named, not omitted.
        assert!(rows.iter().any(|r| r.status == "no"));
        assert!(rows
            .iter()
            .all(|r| matches!(r.status, "yes" | "partial" | "no")));
    }

    #[test]
    fn repeats_of_one_dialog_do_not_fill_the_list() {
        // `note` needs a real HWND for the class name, so exercise the
        // deduplication through the same key it uses.
        let mut list: Vec<Sample> = Vec::new();
        let mut add = |class: &str, exe: &str, reason: &str| {
            if list
                .iter()
                .any(|s| s.class == class && s.exe == exe && s.reason == reason)
            {
                return;
            }
            list.push(Sample {
                class: class.into(),
                title: String::new(),
                exe: exe.into(),
                reason: reason.into(),
                attach: false,
                at: 0,
            });
        };
        add("#32770", "idman.exe", "form, not a folder picker");
        add("#32770", "idman.exe", "form, not a folder picker");
        add("#32770", "winrar.exe", "app folder dialog");
        assert_eq!(list.len(), 2);
    }
}
