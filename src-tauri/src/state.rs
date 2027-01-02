//! Global application state.

use crate::index::{watch::WatcherHandle, Index};
use crate::model::{AppEntry, ClipboardItem, HistoryEntry, Settings};
use parking_lot::{Mutex, RwLock};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

#[derive(Clone)]
pub struct Paths {
    pub base: PathBuf,
}

impl Paths {
    pub fn new(base: PathBuf) -> Self {
        let _ = std::fs::create_dir_all(&base);
        Self { base }
    }
    pub fn settings(&self) -> PathBuf {
        self.base.join("settings.json")
    }
    pub fn index(&self) -> PathBuf {
        self.base.join("index.bin")
    }
    /// The changes written since [`Paths::index`] was written (see
    /// `index::persist`). Kept beside the base file and replayed on load.
    pub fn index_delta(&self) -> PathBuf {
        self.base.join("index.delta")
    }
    /// Where the last "are you still there" pass stopped, so the next start
    /// continues the cycle instead of starting over.
    pub fn sweep(&self) -> PathBuf {
        self.base.join("sweep.json")
    }
    pub fn apps(&self) -> PathBuf {
        self.base.join("apps.json")
    }
    pub fn usage(&self) -> PathBuf {
        self.base.join("usage.json")
    }
    pub fn recent(&self) -> PathBuf {
        self.base.join("recent.json")
    }
    pub fn history(&self) -> PathBuf {
        self.base.join("history.json")
    }
    pub fn clipboard(&self) -> PathBuf {
        self.base.join("clipboard.json")
    }
    pub fn qs_dirs(&self) -> PathBuf {
        self.base.join("qsdirs.json")
    }
}

/// One Explorer location, as the app knows it.
///
/// `at` is the monotonic timestamp (ms) used by the Quick Switch auto-jump rule
/// ("the folder was picked after this dialog took over"), `ours` records whether
/// the folder was handed to Explorer by us rather than read back from it.
#[derive(Clone, Debug)]
pub struct ExplorerRecord {
    pub path: String,
    pub at: u64,
    pub ours: bool,
}

pub struct AppState {
    pub settings: RwLock<Settings>,
    pub index: Arc<Index>,
    pub apps: RwLock<Vec<AppEntry>>,
    pub usage: RwLock<HashMap<String, u32>>,
    pub recent: RwLock<Vec<crate::model::RecentHit>>,
    pub history: RwLock<Vec<HistoryEntry>>,
    pub clipboard: RwLock<Vec<ClipboardItem>>,
    pub watcher: Mutex<Option<WatcherHandle>>,
    pub paths: Paths,
    /// The built-in exclusion list grew on this start: the persisted index
    /// still contains what the new entries cover, so it has to be walked once.
    pub excludes_migrated: std::sync::atomic::AtomicBool,
    /// Generation of the newest search the UI has asked for.
    ///
    /// Every keystroke starts a scan of the whole entry list, and a broad query
    /// ("a", "co") takes tens of milliseconds — long enough that typing at speed
    /// left three or four superseded scans fighting the current one over the
    /// rayon pool. The answer to all but the last of them is thrown away by the
    /// window (it compares sequence numbers), so the work is pure waste and the
    /// keystroke the user is waiting for is the one that gets delayed. Each
    /// scan carries the generation it was started with and stops when a newer
    /// one appears.
    pub search_gen: std::sync::atomic::AtomicU64,
    pub self_pid: u32,
    /// HWND of the file dialog we are currently serving (Quick Switch).
    pub dialog: Mutex<Option<isize>>,
    /// Dialogs whose box the user dismissed with double Ctrl.
    ///
    /// Hiding the box hands the foreground back to the dialog, which raises
    /// another foreground event — and the box attached itself again 20 ms
    /// later, so "double Ctrl to close it" looked like it did nothing. While
    /// a handle is in here, a foreground event will not re-attach to it;
    /// Ctrl+G (or a launcher round trip) still can.
    ///
    /// This is a *set*, not a single handle: with two dialogs open, closing
    /// the box on A must not resurrect it when the user switches to B and
    /// back, and must not suppress the box on B either. Entries are dropped
    /// when their dialog is destroyed so a recycled HWND stays silent only
    /// for as long as it is the same window.
    pub qs_dismissed: Mutex<Vec<isize>>,
    /// True while an attached Quick Switch session is running: the launcher
    /// window must NOT hide on blur (clicking the dialog steals focus).
    pub qs_active: std::sync::atomic::AtomicBool,
    /// The dialog whose box was pulled off screen by its own modal, or by the
    /// dialog being minimised. `0` means nothing stepped aside.
    ///
    /// Both cases keep the binding and come back on their own, and the return
    /// has to be a *resume*: the foreground event for the dialog arrives at the
    /// same moment as the follower notices the modal is gone, and if that event
    /// were treated as a fresh attach it would wipe the query and replay the
    /// enter pose — two attaches, two `show()` calls, one blink.
    pub qs_stepped: std::sync::atomic::AtomicIsize,
    /// True while the **global** launcher owns the shared window.
    ///
    /// The launcher and the Quick Switch box are the same window, so they
    /// cannot be on screen together — but showing the launcher must not *end*
    /// the Quick Switch session. The dialog handle stays bound (`dialog`), the
    /// follower is told to leave the window alone, and closing the launcher
    /// puts the box back under the dialog the user was working in.
    pub launcher_override: std::sync::atomic::AtomicBool,
    /// Recent folders visited in file dialogs / Explorer windows (Quick Switch history).
    pub qs_history: Mutex<Vec<String>>,
    /// Path of the last focused Explorer window with a timestamp (ms, mono).
    ///
    /// `ours` says where it came from. A folder Kestrel handed to Explorer
    /// itself (`reveal`, opening a directory result) is known without reading
    /// the shell view, so it survives the probe that runs while the window is
    /// still loading. A folder read out of the foreground window is only
    /// trusted while that window keeps reporting it.
    pub explorer_path: Mutex<Option<ExplorerRecord>>,
    /// Whether the launcher window is on screen.
    ///
    /// Mirrors the real window state so background threads do not have to ask
    /// the UI thread: `WebviewWindow::is_visible()` is a synchronous round
    /// trip to the main thread, and the Quick Switch follower used it 60
    /// times a second — enough to compete with the WebView rendering and
    /// show up as stutter.
    pub launcher_visible: std::sync::atomic::AtomicBool,
    /// Cached device pixel ratio of the launcher window (f32 bits).
    /// `0` means "not measured yet".
    pub scale_bits: std::sync::atomic::AtomicU32,
    /// What the last file search matched, so the next keystroke need not walk
    /// all 592k entries again.
    ///
    /// Only sound while the entry set is unchanged and the new query is the old
    /// one with more typed at the end (`search::narrows_from`); both are checked
    /// by the caller, which takes this out and puts a fresh value back.
    pub narrowed: Mutex<Option<Narrowed>>,
}

/// A previous query's hit slots: the candidate set for the next keystroke.
///
/// `shape` and `base_len` describe the entry list the slots were found in.
/// Slots stay meaningful as long as no slot moved (see `Index::shape`); every
/// entry appended since `base_len` is scanned alongside them, so a file the
/// watcher added mid-word is still found.
pub struct Narrowed {
    pub query: String,
    pub shape: u64,
    pub base_len: usize,
    pub matched: Vec<u32>,
}

impl AppState {
    pub fn new(base: PathBuf) -> Arc<Self> {
        let paths = Paths::new(base);
        let usage = load_json::<HashMap<String, u32>>(&paths.usage()).unwrap_or_default();
        let recent = load_json::<Vec<crate::model::RecentHit>>(&paths.recent()).unwrap_or_default();
        let history = load_json::<Vec<HistoryEntry>>(&paths.history()).unwrap_or_default();
        let clipboard = load_json::<Vec<ClipboardItem>>(&paths.clipboard()).unwrap_or_default();
        let apps = load_json::<Vec<AppEntry>>(&paths.apps()).unwrap_or_default();
        // A cached catalogue written before the letter existed would put every
        // Chinese name in one `#` pile, and the browser is grouped by that
        // letter. Fill the gaps here instead of waiting for the next full
        // rescan, which only happens when a shortcut actually changes.
        let mut apps = apps;
        let mut apps_backfilled = false;
        for a in apps.iter_mut() {
            if a.initial.is_empty() {
                a.initial = crate::apps::initial_of(&a.name);
                apps_backfilled = true;
            }
        }
        if apps_backfilled {
            save_json(&paths.apps(), &apps);
        }
        let qs_history = load_json::<Vec<String>>(&paths.qs_dirs()).unwrap_or_default();
        let mut settings = load_json::<Settings>(&paths.settings()).unwrap_or_default();
        let mut settings_changed = false;
        // Seeding the presets is a one-time migration, not an emptiness test:
        // see `migrate_commands`. Doing it on every start brought back a list
        // the user had deliberately cleared.
        let lang = settings.language.clone();
        if crate::model::migrate_commands(&mut settings, &lang) {
            settings_changed = true;
        }
        // Migration: adopt the built-in exclusions this profile has not seen
        // yet, and split a flat old list into presets + user folders. A preset
        // the user had removed is remembered as switched off rather than
        // resurrected (see `migrate_excludes`).
        let excludes_before = settings.effective_excludes();
        let stamp_before = settings.excludes_version;
        crate::model::migrate_excludes(
            &mut settings.exclude_dirs,
            &mut settings.exclude_presets_off,
            &mut settings.excludes_version,
        );
        let excludes_migrated = settings.effective_excludes() != excludes_before;
        if excludes_migrated || stamp_before != settings.excludes_version {
            settings_changed = true;
        }
        // Migration: the built-in folders are pinned and can never disappear.
        crate::model::normalize_favorites(&mut settings.favorites);
        let before = settings.favorites.len();
        crate::model::ensure_fixed_favorites(&mut settings.favorites, &settings.language);
        if settings.favorites.len() != before {
            settings_changed = true;
        }
        // The desktop-shortcut switch describes what is on the desktop, so the
        // desktop is the authority: an icon deleted outside Kestrel must not
        // come back on the next update, and one that is there must not show as
        // off. Installers from before this switch leave the field unset.
        let shortcut = crate::win::shortcut::exists();
        if settings.desktop_shortcut != Some(shortcut) {
            settings.desktop_shortcut = Some(shortcut);
            settings_changed = true;
        }
        if settings_changed {
            save_json(&paths.settings(), &settings);
        }
        Arc::new(Self {
            settings: RwLock::new(settings),
            index: Index::new(),
            apps: RwLock::new(apps),
            usage: RwLock::new(usage),
            recent: RwLock::new(recent),
            history: RwLock::new(history),
            clipboard: RwLock::new(clipboard),
            watcher: Mutex::new(None),
            paths,
            excludes_migrated: std::sync::atomic::AtomicBool::new(excludes_migrated),
        search_gen: std::sync::atomic::AtomicU64::new(0),
            self_pid: std::process::id(),
            dialog: Mutex::new(None),
            qs_dismissed: Mutex::new(Vec::new()),
            qs_active: std::sync::atomic::AtomicBool::new(false),
            qs_stepped: std::sync::atomic::AtomicIsize::new(0),
            launcher_override: std::sync::atomic::AtomicBool::new(false),
            qs_history: Mutex::new(qs_history),
            explorer_path: Mutex::new(None),
            launcher_visible: std::sync::atomic::AtomicBool::new(false),
            scale_bits: std::sync::atomic::AtomicU32::new(0),
            narrowed: Mutex::new(None),
        })
    }

    pub fn save_settings(&self) {
        let s = self.settings.read().clone();
        save_json_pretty(&self.paths.settings(), &s);
    }

    pub fn save_usage(&self) {
        save_json(&self.paths.usage(), &*self.usage.read());
    }

    pub fn save_history(&self) {
        save_json(&self.paths.history(), &*self.history.read());
    }

    pub fn save_clipboard(&self) {
        save_json(&self.paths.clipboard(), &*self.clipboard.read());
    }

    pub fn save_apps(&self) {
        save_json(&self.paths.apps(), &*self.apps.read());
    }

    pub fn bump_usage(&self, key: &str) {
        {
            let mut u = self.usage.write();
            *u.entry(key.to_string()).or_insert(0) += 1;
        }
        self.save_usage();
    }

    pub fn save_recent(&self) {
        save_json(&self.paths.recent(), &*self.recent.read());
    }

    /// Note an opened item at the front of 最近打开.
    ///
    /// Re-opening something moves it to the front instead of adding a second
    /// row, so the list length is the number of distinct things opened. The cap
    /// is small on purpose: this feeds one screen of suggestions, not a history.
    pub fn record_recent(&self, path: &str, title: &str, kind: &str) {
        if path.trim().is_empty() {
            return;
        }
        const CAP: usize = 12;
        {
            let mut r = self.recent.write();
            r.retain(|e| !e.path.eq_ignore_ascii_case(path));
            r.insert(
                0,
                crate::model::RecentHit {
                    path: path.to_string(),
                    title: title.to_string(),
                    kind: kind.to_string(),
                    ts: std::time::SystemTime::now()
                        .duration_since(std::time::UNIX_EPOCH)
                        .map(|d| d.as_secs())
                        .unwrap_or(0),
                },
            );
            r.truncate(CAP);
        }
        self.save_recent();
    }

    /// Was the box explicitly closed on this dialog?
    ///
    /// Only an *explicit* close records this. The hotkey no longer does: pressing
    /// it while the box is on screen now means "put me in it", so a stray double
    /// Ctrl can never leave the user with a box they cannot get back on this
    /// dialog. Hiding the box (Esc, ×, clicking away) is a hide, not a verdict —
    /// the box comes back the next time the dialog takes the foreground.
    pub fn is_qs_dismissed(&self, hwnd: isize) -> bool {
        self.qs_dismissed.lock().contains(&hwnd)
    }

    /// Forget everything about a dialog that no longer exists.
    pub fn forget_qs_dialog(&self, hwnd: isize) {
        self.qs_dismissed.lock().retain(|h| *h != hwnd);
    }

    /// A snapshot of the dialogs the box must stay away from.
    pub fn qs_dismissed_snapshot(&self) -> Vec<isize> {
        self.qs_dismissed.lock().clone()
    }

    /// Remember that the box stepped aside for this dialog (a modal of its own,
    /// or the dialog being minimised).
    pub fn mark_stepped(&self, hwnd: isize) {
        self.qs_stepped
            .store(hwnd, std::sync::atomic::Ordering::Relaxed);
    }

    /// Did the box step aside for this dialog? Consumes the mark.
    ///
    /// Consumed, not read: the mark belongs to exactly one return. Leaving it
    /// in place would turn the *next* dialog's first sight into a resume.
    pub fn take_stepped(&self, hwnd: isize) -> bool {
        self.qs_stepped
            .compare_exchange(
                hwnd,
                0,
                std::sync::atomic::Ordering::Relaxed,
                std::sync::atomic::Ordering::Relaxed,
            )
            .is_ok()
    }

    /// Drop a step-aside mark for a dialog that went away.
    pub fn forget_stepped(&self, hwnd: isize) {
        let _ = self.qs_stepped.compare_exchange(
            hwnd,
            0,
            std::sync::atomic::Ordering::Relaxed,
            std::sync::atomic::Ordering::Relaxed,
        );
    }

    /// Record a folder visit at the front of the Quick Switch history.
    ///
    /// Network shares belong here as much as local folders do — the box is a
    /// jump target and `\\server\share` is a place people work in. The guard
    /// used to demand a `:` in the path, which every UNC path lacks, so a whole
    /// working day inside a share left no trace and the list never offered it.
    pub fn push_qs_dir(&self, dir: String) {
        if !is_absolute_folder(&dir) {
            return;
        }
        let snapshot = {
            let mut h = self.qs_history.lock();
            h.retain(|d| !same_folder(d, &dir));
            h.insert(0, dir);
            h.truncate(12);
            h.clone()
        };
        save_json(&self.paths.qs_dirs(), &snapshot);
    }
}

/// Is this folder an absolute place the Quick Switch can type into a dialog?
///
/// Both rooted shapes qualify: a drive letter (`C:\…`) and a network share
/// (`\\server\share…`). A bare name does not — it would resolve against
/// whichever folder the dialog happens to stand in, so the remembered entry
/// would point somewhere else next time.
pub(crate) fn is_absolute_folder(dir: &str) -> bool {
    let b = dir.as_bytes();
    if b.len() >= 3 && b[0].is_ascii_alphabetic() && b[1] == b':' && (b[2] == b'\\' || b[2] == b'/') {
        return true;
    }
    let rest = match dir.strip_prefix("\\\\").or_else(|| dir.strip_prefix("//")) {
        Some(r) => r,
        None => return false,
    };
    // `\\server\share`: a server *and* a share, both non-empty. `\\NAS` alone
    // is the machine, not a folder.
    let mut parts = rest.split(['\\', '/']).filter(|p| !p.is_empty());
    parts.next().is_some() && parts.next().is_some()
}

/// The same place recorded twice is one entry: case, a trailing separator and
/// forward vs back slashes do not make a second folder (`\\NAS\Media`,
/// `//nas/media/`).
pub(crate) fn same_folder(a: &str, b: &str) -> bool {
    !a.is_empty() && !b.is_empty() && folder_key(a) == folder_key(b)
}

fn folder_key(p: &str) -> String {
    let s = p.replace('/', "\\");
    let t = s.trim_end_matches('\\');
    // A drive root keeps its backslash: `C:\` and `C:` are different places.
    let t = if t.len() == 2 && t.as_bytes()[1] == b':' {
        format!("{t}\\")
    } else {
        t.to_string()
    };
    t.to_ascii_lowercase()
}

pub fn load_json<T: serde::de::DeserializeOwned>(path: &PathBuf) -> Option<T> {
    let raw = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

/// Write a JSON file.
///
/// Compact by default: the pretty printer inflates the app-data files (the
/// application list alone was 84 KB) for no benefit. Only the settings file
/// uses the pretty form, because people do read it.
pub fn save_json<T: serde::Serialize>(path: &PathBuf, value: &T) {
    write_json(path, value, false)
}

pub fn save_json_pretty<T: serde::Serialize>(path: &PathBuf, value: &T) {
    write_json(path, value, true)
}

fn write_json<T: serde::Serialize>(path: &PathBuf, value: &T, pretty: bool) {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let raw = if pretty {
        serde_json::to_string_pretty(value)
    } else {
        serde_json::to_string(value)
    };
    if let Ok(raw) = raw {
        let tmp = path.with_extension("json.tmp");
        if std::fs::write(&tmp, raw).is_ok() {
            let _ = std::fs::rename(&tmp, path);
        }
    }
}

#[cfg(test)]
mod recent_tests {
    use super::*;

    fn scratch(name: &str) -> crate::test_support::TempDir {
        crate::test_support::TempDir::at(std::env::temp_dir().join(name))
    }

    /// 最近打开 has to behave like a most-recent-first list: re-opening a file
    /// moves it up instead of listing it twice, the list is bounded, and the
    /// order survives a restart — the panel reads this after every launch.
    #[test]
    fn recent_keeps_one_row_per_file_newest_first() {
        let dir = scratch("kestrel-recent-test");
        let st = AppState::new(dir.to_path_buf());
        for i in 0..14 {
            st.record_recent(&format!("C:/f{i}.txt"), &format!("f{i}"), "file");
        }
        {
            let r = st.recent.read();
            assert_eq!(r.len(), 12, "the list is capped, not a history");
            assert_eq!(r[0].path, "C:/f13.txt");
            assert_eq!(r[0].title, "f13");
            assert!(r[0].ts > 0);
        }

        st.record_recent("C:/f5.txt", "f5", "file");
        {
            let r = st.recent.read();
            assert_eq!(r[0].path, "C:/f5.txt", "re-opening moves it to the top");
            assert_eq!(r.iter().filter(|e| e.path == "C:/f5.txt").count(), 1);
        }

        // An empty path is not a row: it would be an unclickable blank line.
        let before = st.recent.read().len();
        st.record_recent("  ", "nothing", "file");
        assert_eq!(st.recent.read().len(), before);

        let reloaded = load_json::<Vec<crate::model::RecentHit>>(&Paths::new(dir.to_path_buf()).recent())
            .expect("recent.json must round-trip");
        assert_eq!(reloaded[0].path, "C:/f5.txt");
    }
}

#[cfg(test)]
mod qs_dirs_tests {
    use super::*;

    fn scratch(name: &str) -> crate::test_support::TempDir {
        crate::test_support::TempDir::at(std::env::temp_dir().join(name))
    }

    /// The Quick Switch history is a list of jump targets, so a network share is
    /// as valid as a local folder. It used to require a `:` in the path — which
    /// no UNC path has — so a share never reached the list, and the box looked
    /// like it did not know network folders existed. A bare name still stays
    /// out: it is not a place, it is a subfolder of wherever the dialog stands.
    #[test]
    fn keeps_network_shares_and_drops_bare_names() {
        let dir = scratch("kestrel-qs-dirs-test");
        let st = AppState::new(dir.to_path_buf());

        st.push_qs_dir("\\\\NAS\\Media".to_string());
        st.push_qs_dir("C:\\Work".to_string());
        st.push_qs_dir("Media".to_string()); // bare name: not a place
        st.push_qs_dir("\\\\NAS".to_string()); // the machine, not a folder
        st.push_qs_dir(String::new());
        st.push_qs_dir("//NAS/Media2".to_string()); // forward slashes are a UNC too

        {
            let h = st.qs_history.lock();
            assert_eq!(
                *h,
                vec![
                    "//NAS/Media2".to_string(),
                    "C:\\Work".to_string(),
                    "\\\\NAS\\Media".to_string()
                ],
                "网络文件夹没有进历史，或者裸名字混了进来"
            );
        }

        // The file is what the next launch reads and what the box lists.
        let saved: Vec<String> = load_json(&Paths::new(dir.to_path_buf()).qs_dirs())
            .expect("qsdirs.json must round-trip");
        assert!(
            saved.iter().any(|d| d == "\\\\NAS\\Media"),
            "网络文件夹没有落盘：{saved:?}"
        );

        // Same place, other spelling and a trailing separator: still one row.
        st.push_qs_dir("\\\\nas\\media\\".to_string());
        // Forward-slash UNC spelling is the same place too.
        st.push_qs_dir("//NAS/Media/".to_string());
        {
            let h = st.qs_history.lock();
            assert_eq!(h.len(), 3, "写法的差别撑出了第二行：{h:?}");
            assert_eq!(
                h.iter()
                    .filter(|d| same_folder(d, "\\\\NAS\\Media"))
                    .count(),
                1,
                "同一个网络文件夹被记了两次：{h:?}"
            );
        }
        assert!(same_folder("//NAS/Media/", "\\\\nas\\media"));
        assert!(!same_folder("", ""));

        // A drive root keeps its backslash, so it does not collapse into `C:`.
        assert!(is_absolute_folder("C:\\"));
        assert!(is_absolute_folder("C:/"));
        assert!(!is_absolute_folder("C:"));
        assert!(!is_absolute_folder("\\\\NAS\\"));
    }
}
