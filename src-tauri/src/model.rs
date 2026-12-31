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
    /// Whether this query only re-scanned the previous query's hits.
    ///
    /// Exposed so a probe (and a bug report) can tell "the shortcut was used"
    /// from "the shortcut exists": a slow keystroke and a slow keystroke that
    /// also ignored the cache look identical from the outside.
    #[serde(default)]
    pub narrowed: bool,
    /// The entry-list shape the scan ran against. Changes whenever a slot
    /// moved, which is exactly what makes a cached hit list unusable.
    #[serde(default)]
    pub shape: u64,
    /// This answer was abandoned because a newer query had already started.
    ///
    /// The window drops it: `hits` is empty and `total_matched` is 0, which is
    /// indistinguishable from "nothing matched" without this flag.
    #[serde(default)]
    pub aborted: bool,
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

/// Generation of the seeded preset command list. Bumped whenever a new preset
/// ships, so an existing profile is migrated exactly once.
pub const COMMANDS_VERSION: u32 = 1;

/// Seed/migrate the preset command list, once per profile.
///
/// This used to be an emptiness test plus a "preset-settings is missing, put it
/// back" check, and both undid deliberate deletions on the next start: remove
/// every command and the thirteen presets returned; remove only 「打开设置」
/// and that one returned on its own. Neither was reachable through the UI in a
/// way the user could keep. A stamp only moves forward, so a cleaned-out list
/// stays cleaned out.
pub fn migrate_commands(settings: &mut Settings, lang: &str) -> bool {
    if settings.commands_version >= COMMANDS_VERSION {
        return false;
    }
    if settings.custom_commands.is_empty() {
        settings.custom_commands = preset_commands(lang);
    } else if !settings
        .custom_commands
        .iter()
        .any(|c| c.id == "preset-settings")
    {
        // Migration: profiles seeded before the "open settings" preset existed.
        if let Some(p) = preset_commands(lang)
            .into_iter()
            .find(|c| c.id == "preset-settings")
        {
            settings.custom_commands.insert(0, p);
        }
    }
    settings.commands_version = COMMANDS_VERSION;
    true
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
    /// Hand WebView2 a software-compositing flag set (see
    /// `create_windows`): the GPU process shrinks to a stub and the whole
    /// web-side private set drops ~32 MB, paid for with CPU compositing.
    /// Off by default — the interface animates, and that path costs frame
    /// time — so it is a switch, never a silent choice. Read once when the
    /// webviews are created: turning it on takes effect on the next start.
    #[serde(default)]
    pub low_memory_webview: bool,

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
    /// Folders the user added themselves. Built-in entries live in
    /// [`EXCLUDE_PRESETS`] and are *not* stored here any more: they cannot be
    /// deleted, only switched off (see `exclude_presets_off`).
    pub exclude_dirs: Vec<String>,
    /// Built-in presets switched off in the settings page. Empty means every
    /// preset is on, which is the default.
    #[serde(default)]
    pub exclude_presets_off: Vec<String>,
    /// Which generation of the built-in exclusion list this profile has been
    /// migrated to. 0 = a profile written before the stamp existed.
    ///
    /// Needed because "is this list still the default?" cannot answer the
    /// question that matters: the result of a deliberate change is also a list
    /// that differs from the defaults, so an equality test would either undo
    /// the change every start or never migrate anyone. A stamp only moves
    /// forward.
    pub excludes_version: u32,
    pub index_hidden_files: bool,
    pub match_path: bool,
    pub pinyin_search: bool,
    pub fuzzy_search: bool,
    /// Let a query term use `*` (any run of characters) and `?` (one
    /// character), anchored to the name or its path. Off by default: with it
    /// on, a literal `?` in a filename stops being searchable as itself.
    #[serde(default)]
    pub wildcard_search: bool,
    pub search_apps: bool,
    pub search_commands: bool,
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
    /// Inline timestamp converter (see `tools.rs`). Its own switch because a
    /// bare 10- or 13-digit number is also a plausible file-search query.
    pub timestamp_enabled: bool,
    /// Encoding and hashing tools (Base64 / URL / MD5 / SHA / JWT, see
    /// `tools.rs`). Every one of them needs an explicit keyword, so this switch
    /// only exists to turn the family off wholesale.
    pub codec_enabled: bool,
    /// UUID v4 and random password generators (see `tools.rs`). Their output
    /// uses the secret clipboard path and stays out of history and logs.
    pub generator_enabled: bool,
    /// IPv4 CIDR subnet calculator (see `tools.rs`). Only the explicit `cidr`
    /// keyword triggers it, so this switch turns that one prefix off.
    pub cidr_enabled: bool,
    pub quick_notes: String,

    // ---- collections ----
    pub favorites: Vec<Favorite>,
    pub web_engines: Vec<WebEngine>,
    pub custom_commands: Vec<CustomCommand>,
    /// Which generation of seeded preset commands this profile has been
    /// migrated to. 0 = written before the stamp existed.
    ///
    /// Same reason as `excludes_version`: an emptiness test cannot tell a
    /// fresh profile from one where the user deleted everything on purpose,
    /// so asking "is the list empty?" resurrects deleted presets on every
    /// start. A stamp only moves forward.
    pub commands_version: u32,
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
            low_memory_webview: false,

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
            // Presets are not copied in: they come from `EXCLUDE_PRESETS` on
            // every read, so a new generation reaches every profile without a
            // migration and a switched-off one is remembered by name.
            exclude_dirs: Vec::new(),
            exclude_presets_off: Vec::new(),
            // 0, not the current stamp: `#[serde(default)]` on the struct fills
            // a missing field from this value, and an upgrade must be able to
            // see that this profile has never been through a migration.
            excludes_version: 0,
            index_hidden_files: false,
            match_path: true,
            pinyin_search: true,
            fuzzy_search: true,
            wildcard_search: false,
            search_apps: true,
            search_commands: true,
            history_enabled: true,
            history_limit: 200,
            run_enabled: true,
            run_remember: true,

            clipboard_enabled: true,
            clipboard_limit: 200,
            clipboard_images: false,
            calculator_enabled: true,
            timestamp_enabled: true,
            codec_enabled: true,
            generator_enabled: true,
            cidr_enabled: true,
            quick_notes: String::new(),

            favorites: default_favorites(crate::i18n::detect_system()),
            web_engines: default_engines(),
            custom_commands: preset_commands(crate::i18n::detect_system()),
            // 0, not the current stamp: `#[serde(default)]` on the struct
            // fills a missing field from this value, and an upgrade has to be
            // able to tell it has never been through the migration.
            commands_version: 0,
        }
    }
}

/// One preset as the settings page needs it: the pattern that is matched, the
/// full path a person can recognise, the section, and whether it is on.
#[derive(serde::Serialize)]
pub struct ExcludePresetView {
    pub value: String,
    pub group: &'static str,
    pub display: String,
    pub enabled: bool,
}

/// Expand `%VAR%` references; unknown variables are left as they are.
fn expand_vars(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(open) = rest.find('%') {
        out.push_str(&rest[..open]);
        let after = &rest[open + 1..];
        let Some(close) = after.find('%') else {
            out.push('%');
            out.push_str(after);
            return out;
        };
        match std::env::var(&after[..close]) {
            Ok(v) if !v.is_empty() => out.push_str(&v),
            _ => {
                out.push('%');
                out.push_str(&after[..close]);
                out.push('%');
            }
        }
        rest = &after[close + 1..];
    }
    out.push_str(rest);
    out
}

/// The presets, resolved for display.
///
/// A component preset such as `.claude` has no path of its own — it matches
/// that folder name anywhere, so it is shown under the signed-in profile, which
/// is both where these tools actually put it and a path the user can paste into
/// Explorer. Absolute entries are shown as they are.
pub fn exclude_presets_view(off: &[String]) -> Vec<ExcludePresetView> {
    let profile = expand_vars("%USERPROFILE%");
    let is_off = |value: &str| off.iter().any(|o| o.trim().eq_ignore_ascii_case(value));
    EXCLUDE_PRESETS
        .iter()
        .map(|p| {
            let expanded = expand_vars(p.value);
            // A glob has no single location — `temp_*` matches that folder name
            // under any parent — so it is shown as the pattern it is rather
            // than under a profile path that would be a guess.
            let display = if p.value.contains('*') {
                p.value.to_string()
            } else if expanded.contains(':') {
                expanded
            } else {
                format!("{profile}\\{}", p.value)
            };
            ExcludePresetView {
                value: p.value.to_string(),
                group: p.group.id(),
                display,
                enabled: !is_off(p.value),
            }
        })
        .collect()
}

impl Settings {
    /// The list the index actually applies: every preset that is switched on,
    /// then the folders the user added.
    ///
    /// One implementation, so the scan, the watcher, the settings page and the
    /// rebuild trigger cannot drift apart.
    pub fn effective_excludes(&self) -> Vec<String> {
        let off = &self.exclude_presets_off;
        let mut out: Vec<String> = EXCLUDE_PRESETS
            .iter()
            .filter(|p| !off.iter().any(|o| o.trim().eq_ignore_ascii_case(p.value)))
            .map(|p| p.value.to_string())
            .collect();
        out.extend(self.exclude_dirs.iter().cloned());
        out
    }
}

/// Which section of the settings page a preset is listed under.
///
/// The split is by *what the folder is*, not by who owns it: system locations,
/// build output, and AI tooling behave differently and people look for them in
/// different places.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ExcludeGroup {
    System,
    Dev,
    Ai,
}

impl ExcludeGroup {
    pub fn id(self) -> &'static str {
        match self {
            ExcludeGroup::System => "system",
            ExcludeGroup::Dev => "dev",
            ExcludeGroup::Ai => "ai",
        }
    }
}

/// One entry of the built-in list.
pub struct ExcludePreset {
    pub value: &'static str,
    pub group: ExcludeGroup,
}

const fn p(value: &'static str, group: ExcludeGroup) -> ExcludePreset {
    ExcludePreset { value, group }
}

/// The built-in exclusion list, as shown in the settings page.
///
/// Why these are excluded by default:
///
/// * **System locations** cannot hold anything worth launching, and walking
///   them is what once turned the index into 500 MB of WinSxS manifest names.
/// * **Build output** (`node_modules`, `.git`, `target`-style trees) is
///   regenerable, churns while a compiler runs, and duplicates project files
///   the index already has.
/// * **AI tooling** rewrites its own session, cache and model directories
///   continuously while it runs, so indexing them means the watcher works all
///   day to return files nobody opens from a launcher. Measured on this
///   machine: one editor's numbered scratch tree alone cost 0.4-0.8 s of disk
///   walk on every touch.
///
/// Rules the list follows, so it keeps working on machines other than the one
/// it was written on:
///
/// * **Folder names, never absolute paths, for anything per-user.** A profile
///   can live on any drive (`D:\Users\Tyler Zhang` here) and can be renamed, so
///   `C:\Users\<name>\...` would quietly exclude nothing. `%TEMP%` is expanded
///   by the matcher.
/// * **`temp_*` as a glob** catches the numbered scratch folders an editor
///   creates next to real projects (`Documents\Trae-CN\temp_20261201_01` sits
///   beside `Renomio`), where the parent folder must stay indexed.
/// * **Only folders whose contents are regenerable.** The cost of being wrong
///   is a hidden folder; the cost of indexing them is a permanently busy
///   watcher.
/// * **Broad rather than tailored to one install.** Users run different tools,
///   and a missing name is what makes an index quietly fat.
///
/// Presets can be switched off in the settings page but never deleted: there is
/// no "restore defaults" gesture, so deleting one would be unrecoverable.
pub const EXCLUDE_PRESETS: &[ExcludePreset] = &[
    // ---- system locations ----
    p("C:\\Windows", ExcludeGroup::System),
    p("C:\\Program Files", ExcludeGroup::System),
    p("C:\\Program Files (x86)", ExcludeGroup::System),
    p("C:\\ProgramData", ExcludeGroup::System),
    p("C:\\$Recycle.Bin", ExcludeGroup::System),
    p("C:\\System Volume Information", ExcludeGroup::System),
    // Per-user OS scratch. On the machine this was measured on, AppData alone
    // held 707,428 of 1,175,260 indexed entries (60%) and produced 174 of the
    // 330 filesystem events seen in 20 quiet seconds.
    p("AppData", ExcludeGroup::System),
    p("%TEMP%", ExcludeGroup::System),
    // ---- build output ----
    p("node_modules", ExcludeGroup::Dev),
    p(".git", ExcludeGroup::Dev),
    p(".svn", ExcludeGroup::Dev),
    p(".hg", ExcludeGroup::Dev),
    p(".venv", ExcludeGroup::Dev),
    p("__pycache__", ExcludeGroup::Dev),
    p(".gradle", ExcludeGroup::Dev),
    p(".nuget", ExcludeGroup::Dev),
    p(".cargo", ExcludeGroup::Dev),
    p(".rustup", ExcludeGroup::Dev),
    // Relocated build trees (generation 6). A compiler that writes outside the
    // project (`CARGO_TARGET_DIR=D:\cargo-target-<repo>`) leaves the project
    // itself clean while the tree grows to hundreds of thousands of object
    // files; the name glob is the only way to catch it, because the folder can
    // sit on any drive. The rest are the same shape for the JS toolchains.
    p("cargo-target*", ExcludeGroup::Dev),
    p(".pnpm-store", ExcludeGroup::Dev),
    p(".next", ExcludeGroup::Dev),
    p(".turbo", ExcludeGroup::Dev),
    p(".parcel-cache", ExcludeGroup::Dev),
    // ---- AI tooling ----
    // Numbered scratch trees (editors, generators, sandboxes).
    p("temp_*", ExcludeGroup::Ai),
    // Agent / CLI assistants: session logs, conversation history, caches.
    p(".claude", ExcludeGroup::Ai),
    p(".claude-flow", ExcludeGroup::Ai),
    p(".codex", ExcludeGroup::Ai),
    p(".copilot", ExcludeGroup::Ai),
    p(".gemini", ExcludeGroup::Ai),
    p(".aider", ExcludeGroup::Ai),
    p(".continue", ExcludeGroup::Ai),
    p(".openhands", ExcludeGroup::Ai),
    p(".goose", ExcludeGroup::Ai),
    p(".crush", ExcludeGroup::Ai),
    p(".amp", ExcludeGroup::Ai),
    p(".opencode", ExcludeGroup::Ai),
    p(".plandex", ExcludeGroup::Ai),
    p(".mods", ExcludeGroup::Ai),
    p(".gpt-engineer", ExcludeGroup::Ai),
    // IDE agents and their per-workspace state.
    p(".cursor", ExcludeGroup::Ai),
    p(".cursor-server", ExcludeGroup::Ai),
    p(".windsurf", ExcludeGroup::Ai),
    p(".codeium", ExcludeGroup::Ai),
    p(".codeium-server", ExcludeGroup::Ai),
    p(".trae", ExcludeGroup::Ai),
    p(".trae-cn", ExcludeGroup::Ai),
    p(".zed", ExcludeGroup::Ai),
    p(".void", ExcludeGroup::Ai),
    p(".cline", ExcludeGroup::Ai),
    p(".roo", ExcludeGroup::Ai),
    p(".kilocode", ExcludeGroup::Ai),
    p(".augment", ExcludeGroup::Ai),
    p(".tabnine", ExcludeGroup::Ai),
    p(".supermaven", ExcludeGroup::Ai),
    p(".sourcegraph", ExcludeGroup::Ai),
    p(".kiro", ExcludeGroup::Ai),
    p(".junie", ExcludeGroup::Ai),
    p(".devin", ExcludeGroup::Ai),
    p(".factory", ExcludeGroup::Ai),
    // Chinese-market assistants, which keep their state in the profile too.
    p(".qwen", ExcludeGroup::Ai),
    p(".tongyi", ExcludeGroup::Ai),
    p(".lingma", ExcludeGroup::Ai),
    p(".comate", ExcludeGroup::Ai),
    p(".marscode", ExcludeGroup::Ai),
    p(".iflow", ExcludeGroup::Ai),
    p(".zhipu", ExcludeGroup::Ai),
    p(".chatglm", ExcludeGroup::Ai),
    p(".kimi", ExcludeGroup::Ai),
    p(".moonshot", ExcludeGroup::Ai),
    p(".minimax", ExcludeGroup::Ai),
    p(".doubao", ExcludeGroup::Ai),
    p(".ernie", ExcludeGroup::Ai),
    // Local model stores: multi-gigabyte weights, never launchable.
    p(".ollama", ExcludeGroup::Ai),
    p(".lmstudio", ExcludeGroup::Ai),
    p(".lm-studio", ExcludeGroup::Ai),
    p(".gpt4all", ExcludeGroup::Ai),
    p(".jan", ExcludeGroup::Ai),
    p(".llama", ExcludeGroup::Ai),
    p("huggingface", ExcludeGroup::Ai),
];

/// The values of [`EXCLUDE_PRESETS`], in display order.
pub fn default_excludes() -> Vec<String> {
    EXCLUDE_PRESETS
        .iter()
        .map(|p| p.value.to_string())
        .collect()
}

/// Generation of [`EXCLUDE_PRESETS`], bumped whenever the built-in list
/// changes so an existing profile can be migrated exactly once.
pub const DEFAULT_EXCLUDES_VERSION: u32 = 6;

/// The 49 presets of generation 3 (1.3.11), the last release that kept them in
/// the same flat list as user folders.
///
/// Only these can be *reported as switched off* when an older profile is
/// split: a preset that did not exist yet cannot have been removed on purpose,
/// so it must arrive switched on. Without this list every new release would
/// silently disable its own new entries for every existing profile.
const PREV_EXCLUDE_PRESETS_V3: [&str; 49] = [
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
    "temp_*",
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
    ".cursor",
    ".cursor-server",
    ".windsurf",
    ".codeium",
    ".codeium-server",
    ".trae",
    ".trae-cn",
    ".zed",
    ".void",
    ".ollama",
    ".lmstudio",
    ".lm-studio",
    ".gpt4all",
];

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

/// Bring a profile up to the current built-in generation *and* to the
/// presets-plus-customs layout.
///
/// Two different things happened across versions and both have to survive:
///
/// * **Historic flat list** (stamp below 4): `exclude_dirs` used to hold the
///   built-ins and the user's own folders mixed together, and "removing" a
///   built-in meant deleting it from that list. Splitting it now keeps the
///   user's edits: a current preset found in the list means that preset was on;
///   a preset that is missing was deliberately removed, so it becomes
///   *switched off* instead of vanishing; anything that is not a preset stays a
///   custom folder.
/// * **A profile that never migrated** (stamp below 3) and still holds an
///   untouched historical default: adopting the new list wholesale is both
///   cheaper and more correct than replaying the diff.
///
/// Returns whether the *effective* exclusion list changed, because the caller
/// owes a reconciliation walk in that case. The stamp is always advanced.
pub fn migrate_excludes(dirs: &mut Vec<String>, off: &mut Vec<String>, version: &mut u32) -> bool {
    if *version >= DEFAULT_EXCLUDES_VERSION {
        return false;
    }
    let presets = default_excludes();
    let normalize = |s: &str| s.trim().trim_end_matches('\\').to_lowercase();

    // Generation 4 already stores presets (in `off`) and customs (in `dirs`)
    // separately. Running the flat-list split below on such a profile would read
    // every preset as "missing from the list, therefore removed on purpose" and
    // switch the whole catalogue off — a profile that excluded nothing.
    if *version == 4 {
        // The one state this generation can be in and must not keep: no custom
        // folder at all, with every preset of the previous generation switched
        // off. That is what a profile that arrived with an empty list looks like
        // after the split, and left alone it is the worst possible setting —
        // AppData alone is 60% of a real index and the watcher never rests.
        let nothing_excluded = dirs.is_empty()
            && PREV_EXCLUDE_PRESETS_V3
                .iter()
                .all(|p| off.iter().any(|o| normalize(o) == normalize(p)));
        if nothing_excluded {
            off.clear();
        }
        *version = DEFAULT_EXCLUDES_VERSION;
        return nothing_excluded;
    }

    // Generation 5 kept presets by name and already excluded project-local build
    // output, but a relocated build tree (`cargo-target*` on another drive) was
    // invisible to it. Generation 6 adds those names, so an upgraded profile
    // gains exclusions instead of losing any: nothing to replay into `off`, one
    // reconcile owed so whatever the old list already indexed there is dropped.
    if *version == 5 {
        *version = DEFAULT_EXCLUDES_VERSION;
        return true;
    }

    // A profile whose list is empty never configured exclusions at all: there is
    // no "removed on purpose" to replay, and reading the empty list as "all 49
    // presets were deleted" produced exactly the state repaired above.
    let adopt_old_default = dirs.is_empty()
        || (*version < 3
            && (same_exclude_set(dirs, &PREV_DEFAULT_EXCLUDES_V2)
                || same_exclude_set(dirs, &PREV_DEFAULT_EXCLUDES_V1)
                || same_exclude_set(dirs, &LEGACY_DEFAULT_EXCLUDES)));

    let mut customs: Vec<String> = Vec::new();
    let mut switched_off: Vec<String> = Vec::new();
    if adopt_old_default {
        // Everything a previous default covered is on; the user added nothing
        // that is distinguishable from it.
        dirs.clear();
    } else {
        let had: Vec<String> = dirs.iter().map(|s| normalize(s)).collect();
        for entry in dirs.drain(..) {
            if !presets.iter().any(|p| normalize(p) == normalize(&entry)) {
                customs.push(entry);
            }
        }
        for preset in &presets {
            let known_before = PREV_EXCLUDE_PRESETS_V3
                .iter()
                .any(|p| normalize(p) == normalize(preset));
            // A preset that existed before and is missing was removed on
            // purpose, so it comes back switched off. One that is new in this
            // generation was never in the list to begin with, so it arrives on.
            if known_before && !had.iter().any(|h| *h == normalize(preset)) {
                switched_off.push(preset.clone());
            }
        }
    }
    *dirs = customs;
    *off = switched_off;
    *version = DEFAULT_EXCLUDES_VERSION;
    true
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
    /// Grouping letter for the "all apps" browser: `A`–`Z`, `#` for a leading
    /// digit, and the pinyin initial for a Chinese name. Empty when the cached
    /// `apps.json` predates the field, in which case the UI falls back to `#`.
    #[serde(default)]
    pub initial: String,
}

/// One opened item, newest first. `usage.json` only counts how often something
/// was opened, so it cannot answer "what did I just open" — this is the list
/// behind 最近打开.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RecentHit {
    pub path: String,
    pub title: String,
    pub kind: String,
    /// Unix seconds.
    pub ts: u64,
}

#[cfg(test)]
mod exclude_migration_tests {
    use super::*;

    fn to_vec(set: &[&str]) -> Vec<String> {
        set.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn a_relocated_build_tree_is_excluded_from_generation_six_on() {
        // The list has to cover `CARGO_TARGET_DIR`-style trees by name: the
        // folder can sit on any drive, so only the leaf name is predictable.
        let effective = Settings::default().effective_excludes();
        for want in ["cargo-target*", ".pnpm-store", ".next", ".turbo"] {
            assert!(
                effective.iter().any(|s| s == want),
                "{want} missing from the built-in list"
            );
        }
        // An upgraded generation-5 profile gains the new names and asks for a
        // reconcile; it must not switch anything off on the way.
        let mut dirs: Vec<String> = Vec::new();
        let mut off = vec!["AppData".to_string()];
        let mut version = 5;
        assert!(
            migrate_excludes(&mut dirs, &mut off, &mut version),
            "a longer list owes one reconcile walk"
        );
        assert_eq!(off, vec!["AppData".to_string()], "the old choices survive");
        assert_eq!(version, DEFAULT_EXCLUDES_VERSION);
    }

    #[test]
    fn untouched_previous_defaults_become_all_presets_on() {
        let mut dirs = to_vec(&PREV_DEFAULT_EXCLUDES_V2);
        let mut off = Vec::new();
        let mut version = 0;
        assert!(migrate_excludes(&mut dirs, &mut off, &mut version));
        assert!(dirs.is_empty(), "an untouched default leaves no customs");
        assert!(off.is_empty(), "and nothing switched off");
        let settings = Settings {
            exclude_dirs: dirs,
            exclude_presets_off: off,
            ..Settings::default()
        };
        let effective = settings.effective_excludes();
        assert!(effective.iter().any(|s| s.eq_ignore_ascii_case("AppData")));
        assert!(effective.iter().any(|s| s == "%TEMP%"));
        assert!(effective.iter().any(|s| s == "temp_*"));
        assert!(effective.iter().any(|s| s == ".ollama"));
        assert_eq!(version, DEFAULT_EXCLUDES_VERSION);
    }

    #[test]
    fn the_older_defaults_still_migrate_in_one_step() {
        // Two generations back must land on the current list, not on the one in
        // between, or an old profile keeps the junk for another release.
        let mut dirs = to_vec(&PREV_DEFAULT_EXCLUDES_V1);
        let mut off = Vec::new();
        let mut version = 0;
        assert!(migrate_excludes(&mut dirs, &mut off, &mut version));
        let settings = Settings {
            exclude_dirs: dirs,
            exclude_presets_off: off,
            ..Settings::default()
        };
        assert_eq!(settings.effective_excludes(), default_excludes());
    }

    #[test]
    fn a_flat_list_splits_into_customs_and_switched_off_presets() {
        // A v3 profile where the user had removed AppData and %TEMP% on
        // purpose, and added a folder of their own.
        let mut dirs = to_vec(&PREV_DEFAULT_EXCLUDES_V2[..6]);
        dirs.push("D:\\Games".into());
        let mut off = Vec::new();
        let mut version = 3;
        assert!(migrate_excludes(&mut dirs, &mut off, &mut version));
        assert_eq!(
            dirs,
            vec!["D:\\Games".to_string()],
            "the user's own folder is kept"
        );
        assert_eq!(version, DEFAULT_EXCLUDES_VERSION);
        // Presets the list did not contain were removed on purpose: they come
        // back switched off, not enabled.
        assert!(off.iter().any(|s| s == "AppData"));
        assert!(off.iter().any(|s| s == "%TEMP%"));
        assert!(!off.iter().any(|s| s == "C:\\Windows"));
        // Presets introduced after that list existed were never removed, so
        // they must arrive switched on.
        assert!(!off.iter().any(|s| s == ".doubao" || s == ".cline"));
        let settings = Settings {
            exclude_dirs: dirs,
            exclude_presets_off: off,
            ..Settings::default()
        };
        let effective = settings.effective_excludes();
        assert!(effective.iter().any(|s| s == "C:\\Windows"));
        assert!(!effective.iter().any(|s| s.eq_ignore_ascii_case("AppData")));
        assert!(effective.iter().any(|s| s == "D:\\Games"));
    }

    #[test]
    fn a_switched_off_preset_stays_off_across_restarts() {
        // The stamp exists so "AppData off on purpose" is not mistaken for an
        // un-migrated profile and switched back on.
        let mut dirs: Vec<String> = Vec::new();
        let mut off = vec!["AppData".to_string(), "%TEMP%".to_string()];
        let mut version = DEFAULT_EXCLUDES_VERSION;
        for _ in 0..3 {
            assert!(!migrate_excludes(&mut dirs, &mut off, &mut version));
            assert_eq!(off.len(), 2);
        }
        let settings = Settings {
            exclude_dirs: dirs,
            exclude_presets_off: off,
            ..Settings::default()
        };
        let effective = settings.effective_excludes();
        assert!(!effective.iter().any(|s| s.eq_ignore_ascii_case("AppData")));
        assert!(!effective.iter().any(|s| s == "%TEMP%"));
        assert!(effective.iter().any(|s| s == ".claude"));
    }

    #[test]
    fn the_preset_catalogue_is_grouped_and_never_hard_codes_a_profile_path() {
        // A profile that lives on another drive (`D:\Users\...` here) must get
        // the same treatment as one on C:. Only system locations may be
        // absolute; everything per-user has to be a component or `%VAR%`.
        let view = exclude_presets_view(&[]);
        assert_eq!(view.len(), EXCLUDE_PRESETS.len());
        assert!(view.iter().all(|p| p.enabled));
        // Every section is populated, or the page shows an empty heading.
        for group in ["system", "dev", "ai"] {
            assert!(view.iter().any(|p| p.group == group), "empty group {group}");
        }
        // Display strings are readable locations: absolute for paths, a pattern
        // for globs.
        assert!(view
            .iter()
            .all(|p| p.display.contains(":\\") || p.display.ends_with('*')));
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

    #[test]
    fn a_switched_off_preset_is_reported_disabled() {
        let view = exclude_presets_view(&["AppData".to_string()]);
        let appdata = view.iter().find(|p| p.value == "AppData").unwrap();
        assert!(!appdata.enabled);
        assert_eq!(view.iter().filter(|p| !p.enabled).count(), 1);
    }

    /// The state a profile reached on this machine: no custom folder, and every
    /// generation-3 preset switched off. Read literally that is "exclude
    /// nothing", which put 2.29 million paths in the index, 1 GB in memory and
    /// an idle core at 85%. It is the fingerprint of an empty list that the
    /// split read as 49 deliberate removals, so generation 5 repairs it.
    #[test]
    fn an_all_off_profile_with_no_customs_is_repaired() {
        let mut dirs: Vec<String> = Vec::new();
        let mut off = to_vec(&PREV_EXCLUDE_PRESETS_V3);
        let mut version = 4;
        assert!(
            migrate_excludes(&mut dirs, &mut off, &mut version),
            "the repair has to ask for a reconcile"
        );
        assert!(off.is_empty(), "every preset comes back on");
        assert_eq!(version, DEFAULT_EXCLUDES_VERSION);
        let settings = Settings {
            exclude_dirs: dirs,
            exclude_presets_off: off,
            ..Settings::default()
        };
        assert_eq!(settings.effective_excludes(), default_excludes());
    }

    /// The same generation, but with one preset off on purpose: that profile is
    /// already in the split layout and must not be touched. Running the flat-list
    /// split on it would switch all 49 off at once.
    #[test]
    fn a_generation_4_profile_with_a_real_choice_keeps_it() {
        let mut dirs = vec!["D:\\Games".to_string()];
        let mut off = vec!["AppData".to_string()];
        let mut version = 4;
        assert!(!migrate_excludes(&mut dirs, &mut off, &mut version));
        assert_eq!(off, vec!["AppData".to_string()]);
        assert_eq!(dirs, vec!["D:\\Games".to_string()]);
        assert_eq!(version, DEFAULT_EXCLUDES_VERSION);
        let settings = Settings {
            exclude_dirs: dirs,
            exclude_presets_off: off,
            ..Settings::default()
        };
        let effective = settings.effective_excludes();
        assert!(!effective.iter().any(|s| s.eq_ignore_ascii_case("AppData")));
        assert!(effective.iter().any(|s| s == "%TEMP%"));
        assert!(effective.iter().any(|s| s == "D:\\Games"));
    }

    /// No list at all in an old profile is "never configured", not "removed
    /// everything": the old split made it the worst setting available.
    #[test]
    fn an_empty_legacy_list_adopts_the_defaults() {
        let mut dirs: Vec<String> = Vec::new();
        let mut off: Vec<String> = Vec::new();
        let mut version = 3;
        assert!(migrate_excludes(&mut dirs, &mut off, &mut version));
        assert!(off.is_empty(), "nothing may arrive switched off");
        let settings = Settings {
            exclude_dirs: dirs,
            exclude_presets_off: off,
            ..Settings::default()
        };
        assert_eq!(settings.effective_excludes(), default_excludes());
    }
}

#[cfg(test)]
mod command_migration_tests {
    use super::*;

    #[test]
    fn a_cleaned_out_list_is_left_alone() {
        let mut s = Settings {
            custom_commands: Vec::new(),
            commands_version: COMMANDS_VERSION,
            ..Settings::default()
        };
        assert!(
            !migrate_commands(&mut s, "zh-CN"),
            "nothing left to migrate"
        );
        assert!(
            s.custom_commands.is_empty(),
            "deleting every command has to survive a restart"
        );
    }

    #[test]
    fn the_settings_preset_is_not_resurrected_after_removal() {
        let mut s = Settings {
            custom_commands: preset_commands("zh-CN")
                .into_iter()
                .filter(|c| c.id != "preset-settings")
                .collect(),
            commands_version: COMMANDS_VERSION,
            ..Settings::default()
        };
        let before = s.custom_commands.len();
        assert!(!migrate_commands(&mut s, "zh-CN"));
        assert_eq!(
            s.custom_commands.len(),
            before,
            "the removed preset stays out"
        );
    }

    #[test]
    fn a_fresh_profile_is_seeded_then_stamped_once() {
        let mut s = Settings {
            custom_commands: Vec::new(),
            commands_version: 0,
            ..Settings::default()
        };
        assert!(migrate_commands(&mut s, "zh-CN"));
        assert!(s.custom_commands.iter().any(|c| c.id == "preset-settings"));
        assert_eq!(s.commands_version, COMMANDS_VERSION);
        // Cleaning out the seeded list afterwards has to stick.
        s.custom_commands.clear();
        assert!(!migrate_commands(&mut s, "zh-CN"));
        assert!(s.custom_commands.is_empty());
    }

    #[test]
    fn an_old_profile_gains_the_settings_preset_once() {
        let mut s = Settings {
            custom_commands: preset_commands("zh-CN")
                .into_iter()
                .filter(|c| c.id != "preset-settings")
                .collect(),
            commands_version: 0,
            ..Settings::default()
        };
        assert!(migrate_commands(&mut s, "zh-CN"));
        assert_eq!(s.custom_commands[0].id, "preset-settings");
        assert!(!migrate_commands(&mut s, "zh-CN"), "stamped: runs once");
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
