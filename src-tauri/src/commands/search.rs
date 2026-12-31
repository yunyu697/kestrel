//! The search command: merges files, apps, commands, web engines and the calculator.

use crate::apps::builtin_commands;
use crate::calc;
use crate::model::{SearchHit, SearchResponse};
use crate::search::{self, Scorer};
use crate::state::AppState;
use serde_json::json;
use std::sync::Arc;
use tauri::State;

fn command_hits(query_lower: &str, limit: usize, lang: &str, fuzzy: bool) -> Vec<SearchHit> {
    let mut out = Vec::new();
    for cmd in builtin_commands(lang) {
        let mut best: Option<f64> = None;
        if let Some(s) = search::match_score(&cmd.name.to_lowercase(), query_lower, fuzzy) {
            best = Some(best.map_or(s, |b: f64| b.max(s)));
        }
        if let Some(s) = search::match_score(&cmd.keyword, query_lower, fuzzy) {
            best = Some(best.map_or(s, |b: f64| b.max(s)));
        }
        if let Some(s) = best {
            out.push(SearchHit {
                id: cmd.id.clone(),
                kind: "command".into(),
                title: cmd.name.clone(),
                subtitle: cmd.description.clone(),
                path: None,
                icon: None,
                score: s * 0.96 + 60.0,
                badge: Some(cmd.group.clone()),
                meta: Some(json!({ "glyph": cmd.icon, "commandId": cmd.id })),
            });
        }
    }
    out.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    out.truncate(limit);
    out
}

fn custom_command_hits(
    cmds: &[crate::model::CustomCommand],
    query_lower: &str,
    limit: usize,
    lang: &str,
    fuzzy: bool,
) -> Vec<SearchHit> {
    let mut out = Vec::new();
    for c in cmds {
        if !c.enabled {
            continue;
        }
        let mut best: Option<f64> = None;
        if let Some(s) = search::match_score(&c.name.to_lowercase(), query_lower, fuzzy) {
            best = Some(best.map_or(s, |b: f64| b.max(s)));
        }
        if let Some(s) = search::match_score(&c.keyword.to_lowercase(), query_lower, fuzzy) {
            best = Some(best.map_or(s, |b: f64| b.max(s)));
        }
        let Some(s) = best else { continue };
        let id = format!("custom:{}", c.id);
        let subtitle = if c.description.is_empty() {
            c.target.clone()
        } else {
            c.description.clone()
        };
        out.push(SearchHit {
            id: id.clone(),
            kind: "command".into(),
            title: c.name.clone(),
            subtitle,
            path: None,
            icon: None,
            score: s * 0.96 + 80.0,
            badge: Some(crate::i18n::tr(lang, "badge.custom").into()),
            meta: Some(json!({ "glyph": "terminal", "commandId": id })),
        });
    }
    out.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    out.truncate(limit);
    out
}

fn app_hits(
    apps: &[crate::model::AppEntry],
    query_lower: &str,
    limit: usize,
    lang: &str,
    fuzzy: bool,
) -> Vec<SearchHit> {
    let mut out: Vec<SearchHit> = Vec::new();
    for app in apps {
        let name_lower = app.name.to_lowercase();
        let Some(base) = search::match_score(&name_lower, query_lower, fuzzy) else {
            continue;
        };
        out.push(SearchHit {
            id: app.id.clone(),
            kind: "app".into(),
            title: app.name.clone(),
            subtitle: if app.source == "desktop" {
                crate::i18n::tr(lang, "badge.desktop").into()
            } else {
                crate::i18n::tr(lang, "badge.app").into()
            },
            path: Some(app.lnk.clone()),
            icon: None,
            score: base + 140.0,
            badge: None,
            meta: Some(json!({ "target": app.target, "source": app.source })),
        });
    }
    out.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    out.truncate(limit);
    out
}

fn web_hit(engines: &[crate::model::WebEngine], raw: &str, lang: &str) -> Option<SearchHit> {
    let (head, rest) = raw.split_once(' ')?;
    let rest = rest.trim();
    if rest.is_empty() {
        return None;
    }
    let engine = engines
        .iter()
        .find(|e| e.enabled && e.keyword.eq_ignore_ascii_case(head))?;
    let encoded = urlencode(rest);
    let url = engine.url.replace("{query}", &encoded);
    Some(SearchHit {
        id: format!("web:{}:{}", engine.id, rest),
        kind: "web".into(),
        title: crate::i18n::tr(lang, "web.search_title")
            .replace("{engine}", &engine.name)
            .replace("{q}", rest),
        subtitle: url.clone(),
        path: None,
        icon: None,
        score: 5000.0,
        badge: Some(engine.name.clone()),
        meta: Some(json!({ "url": url, "engine": engine.id })),
    })
}

/// One row for an inline tool result.
///
/// `meta.copy` is what Enter puts on the clipboard; `meta.fields` is the list
/// the preview panel shows under the primary value.
fn tool_hit(result: crate::tools::ToolResult, lang: &str) -> SearchHit {
    let fields: Vec<serde_json::Value> = result
        .fields
        .iter()
        .map(|f| json!({ "k": f.k, "v": f.v }))
        .collect();
    SearchHit {
        id: format!("tool:{}", result.tool),
        kind: "tool".into(),
        title: result.display.clone(),
        subtitle: result.detail,
        path: None,
        icon: None,
        score: 6000.0,
        badge: Some(crate::i18n::tr(lang, result.badge_key).into()),
        meta: Some(json!({
            "tool": result.tool,
            "glyph": result.glyph,
            "copy": result.display,
            "fields": fields,
            "sensitive": result.sensitive,
        })),
    }
}

/// One row for a typed command line.
///
/// It sits above everything else: a line the user typed to run is not a
/// suggestion, and burying it under file matches is what makes a launcher feel
/// like it "did not take" the input. The resolved executable goes into `path`
/// so the row gets the program's real icon.
fn run_hit(plan: crate::run::Plan, lang: &str) -> SearchHit {
    let ok = plan.target.is_some();
    let subtitle = match (&plan.detail, &plan.missing) {
        (Some(d), _) => d.clone(),
        (None, Some(name)) => crate::i18n::tr(lang, "run.not_found").replace("{name}", name),
        _ => String::new(),
    };
    SearchHit {
        id: format!("run:{}", plan.title.to_lowercase()),
        kind: "run".into(),
        title: plan.title.clone(),
        subtitle,
        path: plan.path,
        icon: None,
        score: if ok { 7500.0 } else { 1500.0 },
        badge: Some(crate::i18n::tr(lang, "badge.run").into()),
        meta: Some(json!({ "raw": plan.title, "ok": ok })),
    }
}

pub fn urlencode(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 3);
    for b in s.as_bytes() {
        match *b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*b as char)
            }
            b' ' => out.push('+'),
            other => out.push_str(&format!("%{other:02X}")),
        }
    }
    out
}

/// Result order: installed applications, then favorites, then anything the
/// user has opened before, then everything else. `hits` must already be sorted
/// by score: a stable pass over the tier keeps the strongest match on top
/// inside each group, so there is no second comparator to keep in sync.
fn rank_hits(
    hits: &mut [SearchHit],
    fav_paths: &std::collections::HashSet<String>,
    usage: &std::collections::HashMap<String, u32>,
) {
    let tier = |h: &SearchHit| -> u8 {
        // A typed command line outranks every suggestion below it: the user
        // has already said what to do, so nothing to guess. A tool result is
        // the same kind of answer — the whole input was consumed to compute it
        // — so it sits right below the command line and above app suggestions;
        // otherwise a short prefixed value like `ts 0` is buried under fuzzy
        // app matches (AV1).
        if h.kind == "run" {
            0
        } else if h.kind == "tool" {
            1
        } else if h.kind == "app" {
            2
        } else if h
            .path
            .as_deref()
            .is_some_and(|p| fav_paths.contains(&p.to_lowercase()))
        {
            3
        } else if h
            .path
            .as_deref()
            .is_some_and(|p| usage.get(p).copied().unwrap_or(0) > 0)
        {
            4
        } else {
            5
        }
    };
    hits.sort_by_key(tier);
}

/// The "frequently used" rows of the first screen.
///
/// A path that is already a favorite is skipped: the strip above lists the
/// favorites, so a favorite that has also been opened would otherwise appear
/// twice on one screen — once as a chip, once here with a "frequent" badge.
/// Rows count against `limit`, so a path that has since left the index no
/// longer eats one of the ten slots.
///
/// A path the index does not know yet — the first seconds after a cold start,
/// while the index is still being read — falls back to the filesystem. Without
/// that, the whole "frequent" section would be empty exactly when the launcher
/// is first opened, which is when the section matters most.
/// The program folder the app browser shows under a name: the segment two
/// places after "Start Menu" (…\Start Menu\Programs\7-Zip\x.lnk → `7-Zip`).
/// Empty for a Store app, for a shortcut sitting directly in `Programs`, and
/// for a folder that only repeats the app's own name.
fn app_group(lnk: &str, name: &str) -> String {
    let parts: Vec<&str> = lnk.split(['\\', '/']).collect();
    let Some(sm) = parts
        .iter()
        .position(|p| p.eq_ignore_ascii_case("start menu"))
    else {
        return String::new();
    };
    let Some(folder) = parts.get(sm + 2).copied() else {
        return String::new();
    };
    let ext = folder
        .rsplit_once('.')
        .is_some_and(|(_, e)| !e.is_empty() && e.chars().all(|c| c.is_ascii_alphanumeric()));
    if folder.is_empty() || ext || folder.trim().eq_ignore_ascii_case(name.trim()) {
        return String::new();
    }
    folder.to_string()
}

fn frequent_hits(
    store: &crate::index::Store,
    usage: &std::collections::HashMap<String, u32>,
    fav_paths: &std::collections::HashSet<String>,
    lang: &str,
    limit: usize,
) -> Vec<SearchHit> {
    let mut recent: Vec<(&String, &u32)> = usage.iter().collect();
    recent.sort_by(|a, b| b.1.cmp(a.1));
    let mut out = Vec::new();
    for (path, count) in recent {
        if out.len() >= limit {
            break;
        }
        if fav_paths.contains(&path.to_lowercase()) {
            continue;
        }
        // The map is keyed by path hash, so the hit is only a candidate until
        // the entry behind it confirms the path — a stale usage record for a
        // file that moved must fall through to the disk, not render the
        // neighbour that happens to share the slot.
        let idx = store
            .by_path
            .get(crate::index::path_hash(path))
            .map(|&i| i as usize)
            .filter(|&i| i < store.len() && store.view(i).path() == path.as_str());
        let Some(idx) = idx else {
            if let Some(hit) = hit_from_disk(path, *count, lang) {
                out.push(hit);
            }
            continue;
        };
        let e = store.view(idx);
        out.push(SearchHit {
            id: e.path(),
            kind: if e.is_dir() {
                "folder".into()
            } else {
                "file".into()
            },
            title: e.name().to_string(),
            subtitle: e.dir().to_string(),
            path: Some(e.path()),
            icon: None,
            score: 900.0 - (*count as f64) * 0.1,
            badge: Some(crate::i18n::tr(lang, "badge.frequent").into()),
            meta: Some(json!({ "section": "frequent" })),
        });
    }
    out
}

/// A "frequent" row for a path the index has not caught up with yet.
///
/// Everything shown here comes from the filesystem: the row is only worth
/// rendering when the path still exists, so the metadata probe doubles as the
/// liveness check that the index lookup used to provide.
fn hit_from_disk(path: &str, count: u32, lang: &str) -> Option<SearchHit> {
    let p = std::path::Path::new(path);
    let meta = std::fs::metadata(p).ok()?;
    let name = p.file_name()?.to_string_lossy().to_string();
    let dir = p
        .parent()
        .map(|d| d.to_string_lossy().to_string())
        .unwrap_or_default();
    Some(SearchHit {
        id: path.to_string(),
        kind: if meta.is_dir() { "folder" } else { "file" }.into(),
        title: name,
        subtitle: dir,
        path: Some(path.to_string()),
        icon: None,
        score: 900.0 - (count as f64) * 0.1,
        badge: Some(crate::i18n::tr(lang, "badge.frequent").into()),
        meta: Some(json!({ "section": "frequent" })),
    })
}

/// True until the first query of this process has been measured.
///
/// K-160 is the one open performance item and it is a shape, not a duration:
/// the first query after a summon was 268 ms once, 4–16 ms on every cold start
/// since, and nobody could say which phase paid. The four marks below exist so
/// the next occurrence is a reading instead of a guess — they are only taken on
/// the first query, so steady-state queries keep costing nothing.
static FIRST_QUERY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);

fn do_search(st: &Arc<AppState>, query: &str, limit: Option<usize>, gen: u64) -> SearchResponse {
    let started = std::time::Instant::now();
    let t_settings = std::time::Instant::now();
    let settings = st.settings.read().clone();
    let settings_ms = t_settings.elapsed().as_secs_f64() * 1000.0;
    // Mark order is the order the phases run in; each is read once, below.
    let mut pool_ms = 0.0f64;
    let mut arena_ms = 0.0f64;
    let mut scan_ms = 0.0f64;
    let mut entries_seen = 0usize;
    let max = limit.unwrap_or(settings.max_results as usize).clamp(5, 300);
    let raw = query.trim();
    // The empty query the launcher runs when it mounts is not a first query: it
    // takes the early exit below without touching the index, and claiming the
    // flag there meant the measurement never fired on the press that matters.
    let first = !raw.is_empty() && FIRST_QUERY.swap(false, std::sync::atomic::Ordering::Relaxed);
    let lower = raw.to_lowercase();

    let mut hits: Vec<SearchHit> = Vec::new();
    let mut total_matched = 0usize;
    let mut hint: Option<String> = None;
    // Reported back with the result so a probe can tell "the narrowed scan ran"
    // from "it fell back to the whole index" — the timings look alike.
    let mut narrowed_used = false;
    let mut scan_shape = 0u64;

    if raw.is_empty() {
        // Suggestions: favorites, then most-used items, then a few commands.
        // Disabled favorites are skipped outright — they take no slot.
        let fav_paths: std::collections::HashSet<String> = settings
            .favorites
            .iter()
            .filter(|f| f.enabled)
            .map(|f| f.path.to_lowercase())
            .collect();
        for fav in settings.favorites.iter().filter(|f| f.enabled).take(8) {
            hits.push(SearchHit {
                id: format!("fav:{}", fav.path),
                kind: "favorite".into(),
                title: fav.name.clone(),
                subtitle: fav.path.clone(),
                path: Some(fav.path.clone()),
                icon: None,
                score: 1000.0,
                badge: Some(crate::i18n::tr(&settings.language, "badge.favorite").into()),
                meta: None,
            });
        }
        // The browser behind 全部应用. One row, not 237 tiles: the empty screen
        // is the place to say "everything is in here", not to list it.
        hits.push(SearchHit {
            id: "cmd.apps".into(),
            kind: "command".into(),
            title: crate::i18n::tr(&settings.language, "cmd.all_apps").into(),
            subtitle: crate::i18n::tr(&settings.language, "cmd.all_apps.desc").into(),
            path: None,
            icon: None,
            score: 970.0,
            // No badge: the title already says 全部应用, and a second label on
            // the same row only repeats it.
            badge: None,
            // The same grid the app browser's own head wears. This used to be a
            // box-drawing character, which the icon set does not know and drew
            // as its fallback — a row that looked like a broken image.
            meta: Some(json!({ "glyph": "grid", "commandId": "cmd.apps" })),
        });

        let usage = st.usage.read();
        // 最近打开 sits between the favorites strip and the frequent rows: it
        // answers "where was I" before "what do I use most", and anything that
        // is also a favorite is already on screen as a chip.
        let mut shown: std::collections::HashSet<String> = fav_paths.clone();
        for r in st.recent.read().iter().take(6) {
            if shown.contains(&r.path.to_lowercase()) {
                continue;
            }
            // A file that has since been deleted or renamed must not offer a
            // row that fails when it is clicked.
            if !std::path::Path::new(&r.path).exists() {
                continue;
            }
            shown.insert(r.path.to_lowercase());
            // An installed program's shortcut sits under the Start Menu, so its
            // parent folder is the same noise for every row ("…\Start Menu\
            // Programs"). Show the program's own top folder there — the same
            // line 全部应用 gives it — and leave the line out when there is
            // none, rather than printing that container path.
            let (subtitle, sub_empty) = if r.kind == "app" {
                let group = app_group(&r.path, &r.title);
                let empty = group.is_empty();
                (group, empty)
            } else {
                let dir = std::path::Path::new(&r.path)
                    .parent()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default();
                (dir, false)
            };
            hits.push(SearchHit {
                id: format!("recent:{}", r.path),
                kind: r.kind.clone(),
                title: r.title.clone(),
                subtitle,
                path: Some(r.path.clone()),
                icon: None,
                score: 950.0,
                badge: Some(crate::i18n::tr(&settings.language, "badge.recent").into()),
                // `subEmpty` keeps the row from falling back to the shortcut
                // path on its own second line.
                meta: Some(json!({ "section": "recent", "subEmpty": sub_empty })),
            });
        }
        {
            let store = st.index.store.read();
            let frequent = frequent_hits(
                &store,
                &usage,
                &fav_paths,
                &settings.language,
                8,
            );
            // The same path may be both recent and frequent; one row is enough.
            hits.extend(
                frequent
                    .into_iter()
                    .filter(|h| !shown.contains(&h.id.to_lowercase())),
            );
        }
        drop(usage);

        for cmd in builtin_commands(&settings.language).into_iter().take(4) {
            hits.push(SearchHit {
                id: cmd.id.clone(),
                kind: "command".into(),
                title: cmd.name.clone(),
                subtitle: cmd.description.clone(),
                path: None,
                icon: None,
                score: 800.0,
                badge: Some(cmd.group.clone()),
                meta: Some(json!({
                    "glyph": cmd.icon,
                    "commandId": cmd.id,
                    "section": "command",
                })),
            });
        }

        if st.index.partial.load(std::sync::atomic::Ordering::Relaxed) {
            hint = Some(crate::i18n::tr(&settings.language, "hint.indexing").into());
        }
        let took = started.elapsed().as_secs_f64() * 1000.0;
        return SearchResponse {
            hits,
            took_ms: took,
            total_matched,
            query: raw.to_string(),
            hint,
            narrowed: narrowed_used,
            shape: scan_shape,
            aborted: false,
        };
    }

    // 1. Web engine keyword (e.g. "g rust").
    if let Some(w) = web_hit(&settings.web_engines, raw, &settings.language) {
        hits.push(w);
    }

    // 2. Inline tools (timestamp, encoding & hashing, UUID & password, CIDR).
    //    Before the calculator: `2026-12-31` is a date there and a subtraction
    //    here.
    let tool_result = crate::tools::evaluate_with(
        raw,
        &settings.language,
        settings.timestamp_enabled,
        settings.codec_enabled,
        settings.generator_enabled,
        settings.cidr_enabled,
    );
    let has_tool = tool_result.is_some();
    if let Some(result) = tool_result {
        hits.push(tool_hit(result, &settings.language));
    }

    // 3. Calculator.
    if settings.calculator_enabled {
        if let Some(result) = calc::evaluate(raw) {
            hits.push(SearchHit {
                id: "calc".into(),
                kind: "calc".into(),
                title: result.display.clone(),
                subtitle: result.detail.clone(),
                path: None,
                icon: None,
                score: 6000.0,
                badge: Some(crate::i18n::tr(&settings.language, "badge.calc").into()),
                meta: Some(json!({ "value": result.value, "display": result.display })),
            });
        }
    }

    // 4. A typed command line: the Run dialog's whole job. Resolved before the
    //    file search so the row exists even when nothing is indexed yet.
    let run_plan = if settings.run_enabled {
        crate::run::plan(raw)
    } else {
        None
    };
    if let Some(plan) = &run_plan {
        // A bare name that already resolved to an installed application would
        // otherwise appear twice — once as the app, once as itself — and the
        // second row only adds a path nobody asked to see.
        let covered = plan
            .path
            .as_deref()
            .filter(|_| {
                matches!(
                    plan.target,
                    Some(crate::run::Target::Program { ref args, .. }) if args.is_empty()
                )
            })
            .is_some_and(|exe| {
                st.apps
                    .read()
                    .iter()
                    .any(|a| a.target.eq_ignore_ascii_case(exe))
            });
        // An unresolved run suggestion ("Windows cannot find…") is noise when
        // an inline tool already answered the same line — e.g. `urld a%20b`
        // looks command-shaped because of the `%` yet is a decode request.
        let noise = run_row_is_noise(has_tool, plan);
        if !covered && !noise {
            hits.push(run_hit(plan.clone(), &settings.language));
        }
    }

    // 5. Applications.
    if settings.search_apps {
        let apps = st.apps.read();
        hits.extend(app_hits(
            &apps,
            &lower,
            12,
            &settings.language,
            settings.fuzzy_search,
        ));
    }

    // 6. Built-in commands and user-defined custom commands.
    if settings.search_commands {
        hits.extend(command_hits(
            &lower,
            8,
            &settings.language,
            settings.fuzzy_search,
        ));
        if !settings.custom_commands.is_empty() {
            hits.extend(custom_command_hits(
                &settings.custom_commands,
                &lower,
                6,
                &settings.language,
                settings.fuzzy_search,
            ));
        }
    }

    // 7. Files and folders.
    let parsed = search::parse(raw);
    if parsed.filters_files() {
        let usage = st.usage.read();
        let scorer = Scorer {
            query: &parsed,
            usage: &usage,
            match_path: settings.match_path,
            pinyin: settings.pinyin_search,
            fuzzy: settings.fuzzy_search,
            wildcard: settings.wildcard_search,
        };
        // A previous query's hit slots, when the entry list has not moved and
        // this query is that one with more typed at the end. Taken rather than
        // borrowed so the lock is not held across a 100 ms scan; whatever this
        // search produces goes back in at the end.
        let prev = st.narrowed.lock().take();
        let store = st.index.store.read();
        // Read under the same read lock as the entries themselves: mutators
        // bump `shape` while holding the write lock, so this pair is coherent.
        let shape = st.index.shape();
        let base_len = store.len();
        let only = prev.as_ref().and_then(|p| {
            (p.shape == shape && search::narrows_from(&p.query, raw)).then_some(search::Only {
                slots: &p.matched,
                tail: p.base_len.min(base_len)..base_len,
            })
        });
        // The lowercased path arena lets the scan skip the path probe for the
        // entries whose path cannot contain the term — 99.8% of them on a real
        // index. Built (or extended) here, under the same read lock as the
        // entries it describes.
        let t_arena = std::time::Instant::now();
        let arena = st.index.arena_for(&store, shape);
        if first {
            arena_ms = t_arena.elapsed().as_secs_f64() * 1000.0;
            // Touching the pool here makes its one-off init land in the mark
            // instead of inside the scan, which is the whole point of splitting
            // the two: a cold rayon pool and a cold walk are different bugs.
            let t_pool = std::time::Instant::now();
            let _ = rayon::current_num_threads();
            pool_ms = t_pool.elapsed().as_secs_f64() * 1000.0;
        }
        let t_scan = std::time::Instant::now();
        let scanned = search::search_entries_cancellable(
            &store,
            &scorer,
            max,
            only.clone(),
            arena.as_deref(),
            Some((&st.search_gen, gen)),
        );
        scan_ms = t_scan.elapsed().as_secs_f64() * 1000.0;
        let Some((file_hits, total, matched)) = scanned else {
            // A newer keystroke is already scanning; this answer would be
            // thrown away by the window anyway. Leave the narrowed cache alone:
            // what it collected is a prefix of the match list, not the list.
            drop(store);
            drop(usage);
            crate::debug_log::qs_log(&format!("search: aborted {raw:?} after {scan_ms:.1}ms"));
            return SearchResponse {
                hits: Vec::new(),
                took_ms: started.elapsed().as_secs_f64() * 1000.0,
                total_matched: 0,
                query: raw.to_string(),
                hint: None,
                narrowed: false,
                shape: 0,
                aborted: true,
            };
        };
        entries_seen = store.len();
        narrowed_used = only.is_some();
        scan_shape = shape;
        total_matched = total;
        drop(store);
        drop(usage);
        // The slots are only meaningful for the entry set they were found in: a
        // slot that moved under us means no cache at all.
        *st.narrowed.lock() = if st.index.shape() == shape {
            Some(crate::state::Narrowed {
                query: raw.to_lowercase(),
                shape,
                base_len,
                matched,
            })
        } else {
            None
        };
        hits.extend(file_hits);
        if st.index.partial.load(std::sync::atomic::Ordering::Relaxed) {
            hint = Some(crate::i18n::tr(&settings.language, "hint.indexing_partial").into());
        }
    }

    // De-duplicate by id while keeping the highest score.
    hits.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    let mut seen = std::collections::HashSet::new();
    hits.retain(|h| seen.insert(h.id.clone()));

    // Rank: apps, favorites, previously opened, everything else. The stable
    // tier pass preserves the score order created above inside each group.
    let fav_paths: std::collections::HashSet<String> = settings
        .favorites
        .iter()
        .filter(|f| f.enabled)
        .map(|f| f.path.to_lowercase())
        .collect();
    let usage = st.usage.read();
    rank_hits(&mut hits, &fav_paths, &usage);
    drop(usage);
    hits.truncate(max);

    let took = started.elapsed().as_secs_f64() * 1000.0;
    // Only the first query of the process, or a steady-state one that ran long.
    // `scan` includes the arena prefilter pass; `arena` is the table lookup that
    // is a cache hit once `warm_arena` has run; `pool` is the one-off rayon
    // spawn. Splitting them is what turns "the first query was slow" into a
    // named phase (K-160).
    if first || took > 80.0 {
        crate::debug_log::qs_log(&format!(
            "search: {} {:?} settings={:.1} arena={:.1} pool={:.1} scan={:.1} total={:.1}ms entries={} matched={} narrowed={} boot={}ms",
            if first { "first" } else { "slow" },
            raw,
            settings_ms,
            arena_ms,
            pool_ms,
            scan_ms,
            took,
            entries_seen,
            total_matched,
            narrowed_used,
            crate::debug_log::boot_ms()
        ));
    }
    SearchResponse {
        hits,
        took_ms: took,
        total_matched,
        query: raw.to_string(),
        hint,
        narrowed: narrowed_used,
        shape: scan_shape,
        aborted: false,
    }
}

/// An inline tool hit hides an unresolved run suggestion on the same line.
/// A resolved program is never hidden.
fn run_row_is_noise(has_tool: bool, plan: &crate::run::Plan) -> bool {
    has_tool && plan.missing.is_some()
}

#[tauri::command]
pub async fn search(
    state: State<'_, Arc<AppState>>,
    query: String,
    limit: Option<usize>,
) -> Result<SearchResponse, String> {
    let st = state.inner().clone();
    // Claim a generation before the scan starts: any scan still running for an
    // earlier keystroke sees a newer number and stops. The empty query takes the
    // suggestion early exit and never holds a generation for long.
    let gen = st
        .search_gen
        .fetch_add(1, std::sync::atomic::Ordering::Relaxed)
        + 1;
    tauri::async_runtime::spawn_blocking(move || do_search(&st, &query, limit, gen))
        .await
        .map_err(|e| e.to_string())
}

/// Record that a query was used (drives the history suggestions).
#[tauri::command]
pub fn record_query(state: State<'_, Arc<AppState>>, query: String) {
    let q = query.trim().to_string();
    if q.is_empty() || q.len() > 120 {
        return;
    }
    let settings = state.settings.read().clone();
    if !settings.history_enabled {
        return;
    }
    {
        let mut hist = state.history.write();
        if let Some(existing) = hist.iter_mut().find(|h| h.query == q) {
            existing.count += 1;
            existing.at = chrono::Local::now().timestamp();
        } else {
            hist.push(crate::model::HistoryEntry {
                query: q,
                at: chrono::Local::now().timestamp(),
                count: 1,
            });
        }
        hist.sort_by_key(|h| std::cmp::Reverse(h.at));
        hist.truncate(settings.history_limit as usize);
    }
    state.save_history();
}

#[tauri::command]
pub fn history_clear(state: State<'_, Arc<AppState>>) {
    state.history.write().clear();
    state.save_history();
    // The empty-query "frequent" rows are built from `usage` (one count per
    // path that was opened), not from the query log. Clearing only the log
    // left every one of them sitting on the first screen, so the settings
    // dialog promised something the command did not do — and turning the
    // history switch off was never the way to drop them either.
    state.usage.write().clear();
    state.save_usage();
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;
    use std::collections::{HashMap, HashSet};

    fn hit(id: &str, kind: &str, path: Option<&str>, score: f64) -> SearchHit {
        SearchHit {
            id: id.into(),
            kind: kind.into(),
            title: id.into(),
            subtitle: String::new(),
            path: path.map(str::to_string),
            icon: None,
            score,
            badge: None,
            meta: None,
        }
    }

    fn ids(hits: &[SearchHit]) -> Vec<&str> {
        hits.iter().map(|h| h.id.as_str()).collect()
    }

    fn by_score(hits: &mut [SearchHit]) {
        hits.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
    }

    #[test]
    fn an_epoch_query_produces_one_tool_row_in_the_interface_language() {
        let r = crate::tools::evaluate("1735632000", "en").expect("epoch");
        let h = tool_hit(r, "en");
        assert_eq!(h.id, "tool:timestamp");
        assert_eq!(h.kind, "tool");
        assert_eq!(h.badge.as_deref(), Some("Timestamp"));
        assert_eq!(h.score, 6000.0);
        let meta = h.meta.expect("meta");
        assert_eq!(meta["copy"], h.title);
        assert_eq!(meta["tool"], "timestamp");
        assert_eq!(meta["fields"].as_array().map(Vec::len), Some(4));
        assert_eq!(meta["sensitive"], false);
    }

    #[test]
    fn generator_rows_are_marked_sensitive_for_the_secret_copy_path() {
        let pw = tool_hit(crate::tools::evaluate("pw 12", "zh").expect("pw"), "zh");
        assert_eq!(pw.id, "tool:password");
        assert_eq!(pw.badge.as_deref(), Some("密码"));
        let meta = pw.meta.expect("meta");
        assert_eq!(meta["sensitive"], true);
        assert_eq!(meta["fields"].as_array().map(Vec::len), Some(2));

        let uuid = tool_hit(crate::tools::evaluate("uuid", "en").expect("uuid"), "en");
        assert_eq!(uuid.id, "tool:uuid");
        assert_eq!(uuid.badge.as_deref(), Some("UUID"));
        assert_eq!(uuid.meta.expect("meta")["sensitive"], true);
    }

    #[test]
    fn the_recent_row_of_a_program_names_its_folder_not_the_start_menu() {
        // A shortcut two levels under Programs has a folder worth showing.
        assert_eq!(
            app_group(
                r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs\7-Zip\7-Zip File Manager.lnk",
                "7-Zip File Manager"
            ),
            "7-Zip"
        );
        // Directly in Programs: there is no folder, so the row gets no second
        // line instead of the container path that every row shares.
        assert_eq!(
            app_group(
                r"C:\Users\t\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Notepad3.lnk",
                "Notepad3"
            ),
            ""
        );
        // A folder that only repeats the name says nothing.
        assert_eq!(
            app_group(
                r"C:\x\Start Menu\Programs\Notepad3\Notepad3.lnk",
                "Notepad3"
            ),
            ""
        );
        // No Start Menu anywhere (a Store app, or a plain exe): nothing to say.
        assert_eq!(app_group(r"C:\Apps\thing.exe", "thing"), "");
    }

    #[test]
    fn a_favorite_does_not_repeat_as_a_frequent_row() {
        let dir = TempDir::new("kestrel-frequent");
        let _ = std::fs::remove_dir_all(&dir);
        let fav = dir.join("Downloads");
        std::fs::create_dir_all(&fav).expect("dir");
        let used = dir.join("notes.txt");
        std::fs::write(&used, b"x").expect("file");

        let entries = crate::index::store_from(
            [&fav, &used]
                .iter()
                .map(|p| crate::index::make_entry(p).expect("entry"))
                .collect(),
        );
        let fav_path = fav.to_string_lossy().to_string();
        let used_path = used.to_string_lossy().to_string();
        let usage: HashMap<String, u32> = [(fav_path.clone(), 9u32), (used_path.clone(), 2u32)]
            .into_iter()
            .collect();
        let favs: HashSet<String> = [fav_path.to_lowercase()].into_iter().collect();

        let out = frequent_hits(&entries, &usage, &favs, "zh", 10);
        assert_eq!(out.len(), 1, "收藏夹里已有的目录不该再当常用行出现一次");
        assert_eq!(out[0].title, "notes.txt");
        assert_eq!(out[0].badge.as_deref(), Some("常用"));

        // 同一个集合为空时，两条都应在：跳过是因为「已是收藏」，不是因为丢行。
        let out = frequent_hits(&entries, &usage, &HashSet::new(), "zh", 10);
        assert_eq!(out.len(), 2);

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_frequent_row_survives_an_index_that_has_not_caught_up() {
        let dir = TempDir::new("kestrel-coldstart");
        let _ = std::fs::remove_dir_all(&dir);
        let used = dir.join("cold.txt");
        std::fs::create_dir_all(&dir).expect("dir");
        std::fs::write(&used, b"x").expect("file");
        let used_path = used.to_string_lossy().to_string();
        let usage: HashMap<String, u32> = [(used_path.clone(), 3u32)].into_iter().collect();

        // Empty index: the same shape the first seconds after a cold start have.
        let empty = crate::index::Store::default();
        let out = frequent_hits(&empty, &usage, &HashSet::new(), "zh", 10);
        assert_eq!(out.len(), 1, "索引还没读进来时，常用行不该整段消失");
        assert_eq!(out[0].title, "cold.txt");
        assert_eq!(out[0].kind, "file");
        assert_eq!(out[0].badge.as_deref(), Some("常用"));

        // A path that no longer exists is still dropped — the probe is the liveness check.
        std::fs::remove_file(&used).expect("remove");
        let out = frequent_hits(&empty, &usage, &HashSet::new(), "zh", 10);
        assert!(out.is_empty(), "已经删掉的路径不该出现在常用里");

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn apps_rank_above_a_better_file_match() {
        let mut hits = vec![
            hit("file", "file", Some(r"C:/docs/we.pdf"), 1000.0),
            hit("app", "app", Some(r"C:/apps/we.lnk"), 300.0),
        ];
        by_score(&mut hits);
        rank_hits(&mut hits, &HashSet::new(), &HashMap::new());
        assert_eq!(ids(&hits), vec!["app", "file"]);
    }

    #[test]
    fn favorite_then_used_then_plain_keeps_score_inside_a_tier() {
        let mut hits = vec![
            hit("plain-high", "file", Some(r"C:/d/plain.txt"), 900.0),
            hit("used-low", "file", Some(r"C:/d/used.txt"), 700.0),
            hit("fav-low", "file", Some(r"C:/d/fav.txt"), 600.0),
            hit("plain-low", "file", Some(r"C:/d/other.txt"), 500.0),
            hit("used-high", "file", Some(r"C:/d/used2.txt"), 800.0),
        ];
        by_score(&mut hits);
        let favs: HashSet<String> = [r"c:/d/fav.txt".to_string()].into_iter().collect();
        let usage: HashMap<String, u32> = [
            (r"C:/d/used.txt".to_string(), 3),
            (r"C:/d/used2.txt".to_string(), 1),
        ]
        .into_iter()
        .collect();
        rank_hits(&mut hits, &favs, &usage);
        assert_eq!(
            ids(&hits),
            vec![
                "fav-low",
                "used-high",
                "used-low",
                "plain-high",
                "plain-low"
            ]
        );
    }

    #[test]
    fn a_run_hit_carries_the_command_and_the_executable_it_landed_on() {
        let plan = crate::run::plan("cmd /k echo hi").expect("cmd 应被识别");
        let h = run_hit(plan, "zh");
        assert_eq!(h.kind, "run");
        assert_eq!(h.badge.as_deref(), Some("运行"));
        let meta = h.meta.expect("meta");
        assert_eq!(meta["raw"], "cmd /k echo hi");
        assert_eq!(meta["ok"], true);
        assert!(
            h.path
                .as_deref()
                .is_some_and(|p| p.to_lowercase().ends_with("cmd.exe")),
            "path 应指向 cmd.exe，实际 {:?}",
            h.path
        );
    }

    /// A name that cannot be resolved still gets a row when the input was
    /// unmistakably a command, and that row has to say why.
    #[test]
    fn an_unresolvable_command_explains_itself() {
        let plan = crate::run::plan(">definitely-not-installed-xyz").expect("显式调用");
        let h = run_hit(plan, "zh");
        assert_eq!(h.meta.as_ref().and_then(|m| m["ok"].as_bool()), Some(false));
        assert!(
            h.subtitle.contains("definitely-not-installed-xyz"),
            "{}",
            h.subtitle
        );
        assert!(h.subtitle.starts_with("Windows"), "{}", h.subtitle);
    }

    #[test]
    fn a_typed_command_outranks_an_application() {
        let mut hits = vec![
            hit("app", "app", Some(r"C:/apps/notepad.lnk"), 9000.0),
            hit("run", "run", Some(r"C:/Windows/notepad.exe"), 100.0),
        ];
        by_score(&mut hits);
        rank_hits(&mut hits, &HashSet::new(), &HashMap::new());
        assert_eq!(ids(&hits), vec!["run", "app"]);
    }

    #[test]
    fn a_tool_result_outranks_an_application() {
        // AV1: `ts 0` used to sit below fuzzy-matched apps because tools were
        // in the last tier; a computed answer must stay at the top.
        let mut hits = vec![
            hit("app", "app", Some(r"C:/apps/notepad.lnk"), 9000.0),
            hit("tool:timestamp", "tool", None, 6000.0),
        ];
        by_score(&mut hits);
        rank_hits(&mut hits, &HashSet::new(), &HashMap::new());
        assert_eq!(ids(&hits), vec!["tool:timestamp", "app"]);

        // A typed command still wins over a tool: it is the more explicit intent.
        let mut with_run = vec![
            hit("tool:timestamp", "tool", None, 6000.0),
            hit("run:x", "run", Some(r"C:/Windows/x.exe"), 100.0),
        ];
        by_score(&mut with_run);
        rank_hits(&mut with_run, &HashSet::new(), &HashMap::new());
        assert_eq!(ids(&with_run), vec!["run:x", "tool:timestamp"]);
    }

    #[test]
    fn an_inline_tool_hides_an_unresolved_run_suggestion() {
        // `urld` with percent-encoded input is command-shaped, so Run offers
        // "Windows cannot find urld" — noise once the decoder has answered.
        let missing = crate::run::plan("urld a%20b").expect("command-shaped");
        assert!(missing.missing.is_some());
        assert!(run_row_is_noise(true, &missing));
        assert!(!run_row_is_noise(false, &missing));

        let resolved = crate::run::plan("cmd /k echo hi").expect("cmd");
        assert!(resolved.missing.is_none());
        assert!(!run_row_is_noise(true, &resolved));
    }

    #[test]
    fn favorite_paths_are_matched_case_insensitively() {
        let mut hits = vec![hit("fav", "file", Some(r"C:/Docs/Plan.docx"), 100.0)];
        let favs: HashSet<String> = [r"c:/docs/plan.docx".to_string()].into_iter().collect();
        rank_hits(&mut hits, &favs, &HashMap::new());
        assert_eq!(ids(&hits), vec!["fav"]);
    }

    #[test]
    fn commands_and_folders_stay_in_the_last_tier() {
        let mut hits = vec![
            hit("cmd", "command", None, 1200.0),
            hit("folder", "folder", Some(r"C:/d"), 900.0),
            hit("used", "file", Some(r"C:/d/used.txt"), 400.0),
        ];
        by_score(&mut hits);
        let usage: HashMap<String, u32> = [(r"C:/d/used.txt".to_string(), 1)].into_iter().collect();
        rank_hits(&mut hits, &HashSet::new(), &usage);
        assert_eq!(ids(&hits), vec!["used", "cmd", "folder"]);
    }

    fn custom(name: &str) -> crate::model::CustomCommand {
        crate::model::CustomCommand {
            id: name.to_lowercase(),
            name: name.into(),
            keyword: "浏览器".into(),
            action: "url".into(),
            target: "https://example.com".into(),
            args: String::new(),
            description: String::new(),
            enabled: true,
        }
    }

    fn app(name: &str) -> crate::model::AppEntry {
        crate::model::AppEntry {
            id: name.to_lowercase(),
            name: name.into(),
            target: format!("C:/apps/{name}.exe"),
            lnk: format!("C:/start/{name}.lnk"),
            icon: None,
            source: "start".into(),
            initial: String::new(),
        }
    }

    /// Turning fuzzy search off has to reach the non-file sources as well.
    /// They went through `match_score`, the fuzzy variant, so a subsequence
    /// hit survived the switch and the setting only half worked.
    #[test]
    fn fuzzy_off_reaches_custom_commands_too() {
        let cmds = vec![custom("Chrome")];
        assert_eq!(custom_command_hits(&cmds, "crme", 6, "zh", true).len(), 1);
        assert!(
            custom_command_hits(&cmds, "crme", 6, "zh", false).is_empty(),
            "chrm is a subsequence, not a substring"
        );
        assert_eq!(
            custom_command_hits(&cmds, "chr", 6, "zh", false).len(),
            1,
            "a real substring still matches"
        );
    }

    #[test]
    fn fuzzy_off_reaches_apps_too() {
        let apps = vec![app("Visual Studio Code")];
        assert_eq!(app_hits(&apps, "vscode", 12, "zh", true).len(), 1);
        assert!(
            app_hits(&apps, "vscode", 12, "zh", false).is_empty(),
            "vscode is a subsequence, not a substring"
        );
        assert_eq!(app_hits(&apps, "studio", 12, "zh", false).len(), 1);
    }
}
