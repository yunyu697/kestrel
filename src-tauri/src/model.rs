//! Serializable data model shared with the frontend (camelCase on the wire).

use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub id: String,
    /// file | folder | app | command | calc | web | clipboard | window | favorite
    pub kind: String,
    pub title: String,
    pub subtitle: String,
    pub path: Option<String>,
    pub icon: Option<String>,
    pub score: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub badge: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meta: Option<serde_json::Value>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SearchResponse {
    pub hits: Vec<SearchHit>,
    pub took_ms: f64,
    pub total_matched: usize,
    pub query: String,
    pub hint: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Favorite {
    pub id: String,
    pub name: String,
    pub path: String,
    #[serde(default)]
    pub is_dir: bool,
    /// A disabled favorite is hidden from the launcher results but stays in
    /// the list so it can be switched back on.
    #[serde(default = "yes")]
    pub enabled: bool,
    /// One of the built-in folders: it can be disabled and re-pointed, but
    /// never removed.
    #[serde(default)]
    pub pinned: bool,
}

/// The built-in folders that are always offered as favorites.
pub const FIXED_FAVORITE_IDS: [&str; 6] = [
    "fav-desktop",
    "fav-downloads",
    "fav-documents",
    "fav-pictures",
    "fav-music",
    "fav-videos",
];

/// Canonical path of every built-in folder, paired with its stable id.
fn fixed_folder_paths() -> Vec<(String, &'static str)> {
    let candidates = [
        (FIXED_FAVORITE_IDS[0], dirs::desktop_dir()),
        (FIXED_FAVORITE_IDS[1], dirs::download_dir()),
        (FIXED_FAVORITE_IDS[2], dirs::document_dir()),
        (FIXED_FAVORITE_IDS[3], dirs::picture_dir()),
        (FIXED_FAVORITE_IDS[4], dirs::audio_dir()),
        (FIXED_FAVORITE_IDS[5], dirs::video_dir()),
    ];
    candidates
        .into_iter()
        .filter_map(|(id, d)| d.map(|d| (d.to_string_lossy().to_string(), id)))
        .collect()
}

/// Mark the built-in folders as pinned.
///
/// Runs on every load: installs created before the pinned flag existed still
/// get it (recognised by their path), and a folder the user re-pointed stays
/// pinned because it already carries a built-in id.
pub fn normalize_favorites(favs: &mut [Favorite]) {
    let fixed_paths = fixed_folder_paths();
    let mut taken: Vec<String> = favs
        .iter()
        .filter(|f| FIXED_FAVORITE_IDS.contains(&f.id.as_str()))
        .map(|f| f.id.clone())
        .collect();

    for f in favs.iter_mut() {
        if FIXED_FAVORITE_IDS.contains(&f.id.as_str()) {
            f.pinned = true;
            continue;
        }
        // Legacy installs used positional ids (fav-0 … fav-5) for the
        // defaults — recognise them by their path and give them the stable id.
        let Some((_, canonical)) = fixed_paths
            .iter()
            .find(|(p, _)| p.eq_ignore_ascii_case(&f.path))
        else {
            continue;
        };
        f.pinned = true;
        if !taken.iter().any(|t| t == canonical) {
            f.id = canonical.to_string();
            taken.push(canonical.to_string());
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WebEngine {
    pub id: String,
    pub name: String,
    /// Keyword typed before the query, e.g. "g" -> `g rust`.
    pub keyword: String,
    /// `{query}` is replaced with the URL-encoded query.
    pub url: String,
    #[serde(default)]
    pub enabled: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CustomCommand {
    pub id: String,
    pub name: String,
    pub keyword: String,
    /// url | path | shell | program
    pub action: String,
    pub target: String,
    #[serde(default)]
    pub args: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "yes")]
    pub enabled: bool,
}

fn yes() -> bool {
    true
}

fn three() -> u32 {
    3
}

fn daily() -> String {
    "daily".into()
}

fn open_privilege_default() -> String {
    "normal".into()
}

/// Interface style layer. Only shape, density and hierarchy are affected —
/// colours stay with `theme` / `color_scheme`, so the two axes combine freely.
fn style_default() -> String {
    "fluent".into()
}

/// Presets seeded into an empty custom-command list, in `lang`.
pub fn preset_commands(lang: &str) -> Vec<CustomCommand> {
    let i = crate::i18n::index_of(lang);
    crate::i18n::PRESETS
        .iter()
        .map(|p| CustomCommand {
            id: p.id.to_string(),
            name: p.names[i].to_string(),
            keyword: p.keyword.to_string(),
            action: p.action.to_string(),
            target: p.target.to_string(),
            args: String::new(),
            description: p.descs[i].to_string(),
            enabled: true,
        })
        .collect()
}

/// Re-translate seeded presets after a language switch.
///
/// A preset is only rewritten when its current name still matches the shipped
/// name in *some* language — i.e. the user never renamed it. Renamed presets
/// and user-created commands are left untouched.
pub fn relocalize_presets(commands: &mut [CustomCommand], lang: &str) -> bool {
    let i = crate::i18n::index_of(lang);
    let mut changed = false;
    for c in commands.iter_mut() {
        let Some(p) = crate::i18n::PRESETS.iter().find(|p| p.id == c.id) else {
            continue;
        };
        let untouched = p.names.iter().any(|n| !n.is_empty() && *n == c.name);
        if !untouched {
            continue;
        }
        let name = p.names[i].to_string();
        let desc = p.descs[i].to_string();
        if c.name != name {
            c.name = name;
            changed = true;
        }
        if c.description != desc {
            c.description = desc;
            changed = true;
        }
    }
    changed
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    // ---- general ----
    pub launch_at_startup: bool,
    pub start_minimized: bool,
    /// Desktop shortcut switch. `None` until it has been reconciled with what
    /// is on disk (an install from before the switch existed); see
    /// `AppState::new`.
    #[serde(default)]
    pub desktop_shortcut: Option<bool>,
    pub close_after_open: bool,
    pub clear_query_on_hide: bool,
    pub remember_last_query: bool,
    pub single_click_open: bool,
    /// Relaunch elevated (UAC) so privileged actions work without a prompt.
    pub run_as_admin: bool,
    /// Privilege used for programs opened from the result list:
    /// "normal" (never inherit our elevation) | "inherit" | "admin" (always UAC).
    #[serde(default = "open_privilege_default")]
    pub open_privilege: String,
    pub language: String,

    // ---- updates ----
    /// How often to look for a new release: "off" | "daily" | "weekly".
    #[serde(default = "daily")]
    pub update_check: String,
    /// Also check right away on every launch (only when update_check != off).
    #[serde(default = "yes")]
    pub startup_check: bool,
    /// Download mirror prefix (e.g. "https://ghfast.top/"); empty = direct.
    #[serde(default)]
    pub update_mirror: String,

    // ---- appearance ----
    pub theme: String,
    pub accent: String,
    /// Colour scheme id from palettes.ts; empty = follow the theme. Legacy
    /// values ("auto", "custom", unknown ids) are migrated on the frontend.
    pub color_scheme: String,
    /// Interface style layer: "fluent" (default) | "apple" | "material" | "ant".
    /// Independent of `theme` and `color_scheme` — it changes the skeleton,
    /// never a colour.
    #[serde(default = "style_default")]
    pub style: String,
    pub opacity: f64,
    pub blur: bool,
    pub corner_radius: f64,
    pub font_scale: f64,
    pub animations: bool,
    pub compact_mode: bool,
    pub show_preview: bool,
    pub preview_position: String,

    // ---- hotkeys ----
    pub hotkey_toggle: String,
    /// Whether the combination above is registered at all. Off hands it back
    /// to the system, so a user who only wants double-Ctrl is not forced to
    /// keep Alt+Space reserved. Old settings files have no such key and must
    /// keep the shortcut on, hence `yes` rather than `false`.
    #[serde(default = "yes")]
    pub hotkey_toggle_enabled: bool,
    pub double_ctrl: bool,
    pub double_ctrl_ms: u32,
    pub hotkey_quick_switch: String,
    pub quick_switch_enabled: bool,
    /// Automatically attach the search box under a foreground file dialog.
    #[serde(default = "yes")]
    pub qs_auto_show: bool,
    /// Jump the dialog to the last Explorer folder when returning to it.
    #[serde(default = "yes")]
    pub qs_auto_jump: bool,
    /// How many history records the attached box shows at once.
    #[serde(default = "three")]
    pub qs_visible_rows: u32,
    /// Intercept Win+S / Win+Q (application-level keyboard hook) and open
    /// Kestrel instead of the Windows search panel.
    #[serde(default)]
    pub replace_win_search: bool,

    // ---- search & index ----
    pub max_results: u32,
    pub indexed_drives: Vec<String>,
    pub exclude_dirs: Vec<String>,
    /// Which generation of the built-in exclusion list this profile has been
    /// migrated to. 0 = a profile written before the stamp existed.
    ///
    /// Needed because "is this list still the default?" cannot answer the
    /// question that matters after the user deliberately removes a built-in
    /// entry: the result of that removal is *also* a list that differs from
    /// the defaults, so an equality test would either re-add the entry every
    /// start or never migrate anyone. A stamp can only move forward.
    pub excludes_version: u32,
    pub index_hidden_files: bool,
    pub match_path: bool,
    pub pinyin_search: bool,
    pub fuzzy_search: bool,
    pub search_apps: bool,
    pub search_commands: bool,
    pub search_file_content: bool,
    pub history_enabled: bool,
    pub history_limit: u32,
    /// Offer a typed command line as a result — the Windows "Run" behaviour:
    /// a path, a program with arguments, a `shell:` folder or a URL.
    pub run_enabled: bool,
    /// Write executed commands into `RunMRU`, which is also where `Win+R`
    /// reads its history, so the two lists stay the same list.
    pub run_remember: bool,

    // ---- extras ----
    pub clipboard_enabled: bool,
    pub clipboard_limit: u32,
    pub clipboard_images: bool,
    pub calculator_enabled: bool,
    pub window_switcher_enabled: bool,
    pub quick_notes: String,

    // ---- collections ----
    pub favorites: Vec<Favorite>,
    pub web_engines: Vec<WebEngine>,
    pub custom_commands: Vec<CustomCommand>,
}

impl Default for Settings {
    fn default() -> Self {
        let drives = detect_drives();
        Self {
            launch_at_startup: false,
            start_minimized: false,
            desktop_shortcut: None,
            close_after_open: true,
            clear_query_on_hide: true,
            remember_last_query: false,
            single_click_open: false,
            run_as_admin: false,
            open_privilege: open_privilege_default(),
            language: crate::i18n::detect_system().into(),

            update_check: "daily".into(),
            startup_check: true,
            update_mirror: String::new(),

            theme: "system".into(),
            accent: "#4C7DFF".into(),
            color_scheme: String::new(),
            style: style_default(),
            opacity: 0.98,
            blur: true,
            corner_radius: 18.0,
            font_scale: 1.0,
            animations: true,
            compact_mode: false,
            show_preview: true,
            preview_position: "right".into(),

            hotkey_toggle: "Alt+Space".into(),
            hotkey_toggle_enabled: true,
            double_ctrl: true,
            double_ctrl_ms: 350,
            hotkey_quick_switch: "Ctrl+G".into(),
            quick_switch_enabled: true,
            qs_auto_show: true,
            qs_auto_jump: true,
            qs_visible_rows: 3,
            replace_win_search: false,

            max_results: 60,
            indexed_drives: drives,
            exclude_dirs: default_excludes(),
            // 0, not the current stamp: `#[serde(default)]` on the struct fills
            // a missing field from this value, and an upgrade must be able to
            // see that this profile has never been through a migration.
            excludes_version: 0,
            index_hidden_files: false,
            match_path: true,
            pinyin_search: true,
            fuzzy_search: true,
            search_apps: true,
            search_commands: true,
            search_file_content: false,
            history_enabled: true,
            history_limit: 200,
            run_enabled: true,
            run_remember: true,

            clipboard_enabled: true,
            clipboard_limit: 200,
            clipboard_images: false,
            calculator_enabled: true,
            window_switcher_enabled: true,
            quick_notes: String::new(),

            favorites: default_favorites(crate::i18n::detect_system()),
            web_engines: default_engines(),
            custom_commands: preset_commands(crate::i18n::detect_system()),
        }
    }
}

/// Folders that are excluded from the index by default.
///
/// The old defaults only skipped `C:\Windows` and the recycle bin, so the
/// index walked every `node_modules`, every `.git` directory and the whole
/// Program Files tree — that alone produced a 500 MB index on a typical
/// machine. Entries without a drive letter match a path component anywhere
/// (see `index::scan`).
pub fn default_excludes() -> Vec<String> {
    vec![
        "C:\\Windows".into(),
        "C:\\Program Files".into(),
        "C:\\Program Files (x86)".into(),
        "C:\\ProgramData".into(),
        "C:\\$Recycle.Bin".into(),
        "C:\\System Volume Information".into(),
        // Per-user scratch space. On the machine this was measured on, AppData
        // alone held 707,428 of 1,175,260 indexed entries (60%) and produced
        // 174 of the 330 filesystem events seen in 20 quiet seconds. Component
        // form, so every account and every drive is covered; `%TEMP%` is
        // expanded by the matcher, which keeps it pointing at the profile of
        // whoever is signed in.
        "AppData".into(),
        "%TEMP%".into(),
        "node_modules".into(),
        ".git".into(),
        ".svn".into(),
        ".hg".into(),
        ".venv".into(),
        "__pycache__".into(),
        ".gradle".into(),
        ".nuget".into(),
        ".cargo".into(),
        ".rustup".into(),
    ]
    .into_iter()
    .chain(AI_SCRATCH_EXCLUDES.iter().copied().map(str::to_string))
    .collect()
}

/// Scratch, session and model folders belonging to AI tooling.
///
/// Why these are excluded by default: every tool here rewrites its own session
/// or cache directory continuously while it runs, so indexing them means the
/// watcher works all day (and the index grows by tens of thousands of entries)
/// to produce files nobody opens from a launcher. Measured on this machine:
/// one editor's numbered scratch tree alone cost 0.4-0.8 s of disk walk per
/// touch.
///
/// Rules this list follows, so it keeps working for machines and tools other
/// than the one it was written on:
///
/// * **Folder names only, never absolute paths.** A profile can live on any
///   drive (`D:\Users\Tyler Zhang` here) and can be renamed, so
///   `C:\Users\<name>\...` would silently exclude nothing.
/// * **`temp_*` as a glob** catches the numbered scratch folders an editor
///   creates next to real projects (`Documents\Trae-CN\temp_20261201_01` sits
///   beside `Renomio`), where the whole parent folder must stay indexed.
/// * **Only folders whose contents are regenerable.** Nothing a user launches
///   lives in a `.claude` or an `.ollama`; the cost of being wrong is a hidden
///   folder, while the cost of indexing them is a permanently busy watcher.
/// * **On Windows most of these tools actually store data under `AppData`**,
///   which is already excluded above. What this list adds is the part that
///   lands directly in the profile — dot-folders and model stores.
///
/// The list is deliberately broad rather than tailored to one install: users
/// run different tools, and a missing name is what makes an index quietly fat.
const AI_SCRATCH_EXCLUDES: [&str; 31] = [
    // Numbered scratch trees (editors, generators, sandboxes).
    "temp_*",
    // Agent / CLI assistants: session logs, conversation history, caches.
    ".claude",
    ".codex",
    ".copilot",
    ".gemini",
    ".qwen",
    ".kimi",
    ".opencode",
    ".goose",
    ".crush",
    ".amp",
    ".aider",
    ".continue",
    ".openhands",
    ".kiro",
    ".junie",
    ".devin",
    ".factory",
    // Editors and IDE agents whose per-workspace state lives in the profile.
    ".cursor",
    ".cursor-server",
    ".windsurf",
    ".codeium",
    ".codeium-server",
    ".trae",
    ".trae-cn",
    ".zed",
    ".void",
    // Local model stores: multi-gigabyte weights, never launchable.
    ".ollama",
    ".lmstudio",
    ".lm-studio",
    ".gpt4all",
];

/// Generation of [`default_excludes`], bumped whenever the built-in list
/// changes so an existing profile can be migrated exactly once.
pub const DEFAULT_EXCLUDES_VERSION: u32 = 3;

/// The 18-entry list shipped in 1.3.8-1.3.10 (AppData and `%TEMP%`, no AI
/// scratch folders).
const PREV_DEFAULT_EXCLUDES_V2: [&str; 18] = [
    "C:\\Windows",
    "C:\\Program Files",
    "C:\\Program Files (x86)",
    "C:\\ProgramData",
    "C:\\$Recycle.Bin",
    "C:\\System Volume Information",
    "AppData",
    "%TEMP%",
    "node_modules",
    ".git",
    ".svn",
    ".hg",
    ".venv",
    "__pycache__",
    ".gradle",
    ".nuget",
    ".cargo",
    ".rustup",
];

/// The list shipped before 1.3.8 (the "smarter defaults": no AppData, no temp).
const PREV_DEFAULT_EXCLUDES_V1: [&str; 16] = [
    "C:\\Windows",
    "C:\\Program Files",
    "C:\\Program Files (x86)",
    "C:\\ProgramData",
    "C:\\$Recycle.Bin",
    "C:\\System Volume Information",
    "node_modules",
    ".git",
    ".svn",
    ".hg",
    ".venv",
    "__pycache__",
    ".gradle",
    ".nuget",
    ".cargo",
    ".rustup",
];

/// The exclusion list shipped before that, when it was three entries long.
const LEGACY_DEFAULT_EXCLUDES: [&str; 3] = [
    "C:\\Windows",
    "C:\\$Recycle.Bin",
    "C:\\System Volume Information",
];

fn same_exclude_set(stored: &[String], expected: &[&str]) -> bool {
    stored.len() == expected.len()
        && stored.iter().all(|s| {
            expected
                .iter()
                .any(|e| s.trim().trim_end_matches('\\').eq_ignore_ascii_case(e))
        })
}

/// Bring a stored exclusion list up to the current built-in generation.
///
/// Only profiles that still hold an *untouched* historical default are
/// rewritten. Anything else is left exactly as it is and merely stamped, which
/// is what makes a deliberate removal stick: after the stamp reaches
/// [`DEFAULT_EXCLUDES_VERSION`] this function never touches the list again, so
/// removing `AppData` (with the warning the UI shows) is a permanent decision
/// until the user re-adds it.
///
/// Returns whether the **list itself** changed — the caller owes a
/// reconciliation walk in that case, because the cached index still holds
/// everything the new entries cover. The stamp is always advanced.
pub fn migrate_excludes(stored: &mut Vec<String>, version: &mut u32) -> bool {
    if *version >= DEFAULT_EXCLUDES_VERSION {
        return false;
    }
    let adopt = same_exclude_set(stored, &PREV_DEFAULT_EXCLUDES_V2)
        || same_exclude_set(stored, &PREV_DEFAULT_EXCLUDES_V1)
        || same_exclude_set(stored, &LEGACY_DEFAULT_EXCLUDES);
    if adopt {
        *stored = default_excludes();
    }
    *version = DEFAULT_EXCLUDES_VERSION;
    adopt
}

pub fn detect_drives() -> Vec<String> {
    let mut out = Vec::new();
    for letter in b'C'..=b'Z' {
        let root = format!("{}:\\", letter as char);
        if std::path::Path::new(&root).exists() {
            out.push(root);
        }
    }
    if out.is_empty() {
        out.push("C:\\".into());
    }
    out
}

/// Make sure every built-in folder is present.
///
/// Self-healing: an install that removed a default folder in an older version
/// gets it back, and the six fixed entries can never disappear from the list.
pub fn ensure_fixed_favorites(favs: &mut Vec<Favorite>, lang: &str) {
    let names = crate::i18n::favorite_names(lang);
    let candidates = [
        (FIXED_FAVORITE_IDS[0], names[0], dirs::desktop_dir()),
        (FIXED_FAVORITE_IDS[1], names[1], dirs::download_dir()),
        (FIXED_FAVORITE_IDS[2], names[2], dirs::document_dir()),
        (FIXED_FAVORITE_IDS[3], names[3], dirs::picture_dir()),
        (FIXED_FAVORITE_IDS[4], names[4], dirs::audio_dir()),
        (FIXED_FAVORITE_IDS[5], names[5], dirs::video_dir()),
    ];
    for (id, name, dir) in candidates {
        if favs.iter().any(|f| f.id == id) {
            continue;
        }
        let Some(d) = dir else { continue };
        favs.push(Favorite {
            id: id.to_string(),
            name: name.to_string(),
            path: d.to_string_lossy().to_string(),
            is_dir: true,
            enabled: true,
            pinned: true,
        });
    }
}

fn default_favorites(lang: &str) -> Vec<Favorite> {
    let mut out = Vec::new();
    ensure_fixed_favorites(&mut out, lang);
    out
}

fn default_engines() -> Vec<WebEngine> {
    vec![
        WebEngine {
            id: "bing".into(),
            name: "Bing".into(),
            keyword: "b".into(),
            url: "https://www.bing.com/search?q={query}".into(),
            enabled: true,
        },
        WebEngine {
            id: "google".into(),
            name: "Google".into(),
            keyword: "g".into(),
            url: "https://www.google.com/search?q={query}".into(),
            enabled: true,
        },
        WebEngine {
            id: "baidu".into(),
            name: "百度".into(),
            keyword: "bd".into(),
            url: "https://www.baidu.com/s?wd={query}".into(),
            enabled: true,
        },
        WebEngine {
            id: "github".into(),
            name: "GitHub".into(),
            keyword: "gh".into(),
            url: "https://github.com/search?q={query}".into(),
            enabled: true,
        },
        WebEngine {
            id: "wiki".into(),
            name: "维基百科".into(),
            keyword: "w".into(),
            url: "https://zh.wikipedia.org/wiki/Special:Search?search={query}".into(),
            enabled: true,
        },
        WebEngine {
            id: "bili".into(),
            name: "哔哩哔哩".into(),
            keyword: "bi".into(),
            url: "https://search.bilibili.com/all?keyword={query}".into(),
            enabled: true,
        },
    ]
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct BuildInfo {
    pub name: String,
    pub version: String,
    pub build: u32,
    pub built_at: String,
    pub arch: String,
    pub os: String,
    pub index_count: usize,
    pub index_roots: Vec<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct IndexStatus {
    pub state: String, // idle | scanning | ready
    pub count: usize,
    pub roots: Vec<String>,
    pub scanned: usize,
    pub current: String,
    pub last_built: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardItem {
    pub id: String,
    pub kind: String, // text | image
    pub text: String,
    pub image: Option<String>,
    pub at: i64,
    pub pinned: bool,
    pub source: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub query: String,
    pub at: i64,
    pub count: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AppEntry {
    pub id: String,
    pub name: String,
    pub target: String,
    pub lnk: String,
    pub icon: Option<String>,
    pub source: String,
}

#[cfg(test)]
mod exclude_migration_tests {
    use super::*;

    fn to_vec(set: &[&str]) -> Vec<String> {
        set.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn untouched_previous_defaults_gain_the_scratch_folders() {
        let mut stored = to_vec(&PREV_DEFAULT_EXCLUDES_V2);
        let mut version = 0;
        assert!(migrate_excludes(&mut stored, &mut version));
        assert!(stored.iter().any(|s| s.eq_ignore_ascii_case("AppData")));
        assert!(stored.iter().any(|s| s == "%TEMP%"));
        assert!(stored.iter().any(|s| s == "temp_*"));
        assert!(stored.iter().any(|s| s == ".ollama"));
        assert_eq!(version, DEFAULT_EXCLUDES_VERSION);
    }

    #[test]
    fn the_older_defaults_still_migrate_in_one_step() {
        // Two generations back must land on the current list, not on the one in
        // between, or an old profile keeps the junk for another release.
        let mut stored = to_vec(&PREV_DEFAULT_EXCLUDES_V1);
        let mut version = 0;
        assert!(migrate_excludes(&mut stored, &mut version));
        assert_eq!(stored.len(), default_excludes().len());
    }

    #[test]
    fn a_customised_list_is_never_rewritten() {
        let mut stored = to_vec(&PREV_DEFAULT_EXCLUDES_V2[..10]);
        stored.push("D:\\Games".into());
        let mut version = 0;
        assert!(!migrate_excludes(&mut stored, &mut version));
        assert_eq!(stored.len(), 11, "the user's own list must survive");
        assert_eq!(version, DEFAULT_EXCLUDES_VERSION, "but it is stamped");
    }

    #[test]
    fn removing_a_builtin_entry_sticks_across_restarts() {
        // The whole point of the stamp: "AppData" missing on purpose is not a
        // sign of an un-migrated profile, so it must not come back.
        let mut stored: Vec<String> = default_excludes()
            .into_iter()
            .filter(|s| !s.eq_ignore_ascii_case("AppData") && s != "%TEMP%")
            .collect();
        let mut version = DEFAULT_EXCLUDES_VERSION;
        for _ in 0..3 {
            assert!(!migrate_excludes(&mut stored, &mut version));
            assert!(!stored.iter().any(|s| s.eq_ignore_ascii_case("AppData")));
        }
    }

    #[test]
    fn no_default_entry_hard_codes_a_profile_path() {
        // A profile that lives on another drive (`D:\Users\...` here) must get
        // the same treatment as one on C:. Only system locations may be
        // absolute; everything per-user has to be a component or `%VAR%`.
        for entry in default_excludes() {
            let lower = entry.to_lowercase();
            if lower.contains("users") {
                panic!("default exclude {entry} hard-codes a profile path");
            }
            if lower.contains(':') {
                assert!(
                    lower.starts_with("c:\\windows")
                        || lower.starts_with("c:\\program files")
                        || lower.starts_with("c:\\programdata")
                        || lower.starts_with("c:\\$recycle.bin")
                        || lower.starts_with("c:\\system volume information"),
                    "unexpected absolute default: {entry}"
                );
            }
        }
    }
}

#[cfg(test)]
mod main_shortcut_tests {
    use super::*;

    #[test]
    fn an_absent_key_leaves_the_main_shortcut_on() {
        // Settings files written before the switch existed have no
        // `hotkeyToggleEnabled`. Reading those as "off" would silently disable
        // Alt+Space on every install that was upgraded.
        let mut v = serde_json::to_value(Settings::default()).unwrap();
        v.as_object_mut().unwrap().remove("hotkeyToggleEnabled");
        let s: Settings = serde_json::from_value(v).unwrap();
        assert!(s.hotkey_toggle_enabled);
    }

    #[test]
    fn off_is_remembered_without_losing_the_combination() {
        let s = Settings {
            hotkey_toggle_enabled: false,
            ..Settings::default()
        };
        let back: Settings = serde_json::from_str(&serde_json::to_string(&s).unwrap()).unwrap();
        assert!(!back.hotkey_toggle_enabled);
        assert_eq!(
            back.hotkey_toggle, "Alt+Space",
            "the recorded combination stays so turning the switch back on needs no re-recording"
        );
    }
}
