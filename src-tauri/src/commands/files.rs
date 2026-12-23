//! File operations, icon/thumbnail extraction and preview metadata.

use crate::model::RecentHit;
use crate::state::AppState;
use crate::win::{icon as winicon, shell};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;
use tauri::State;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileInfo {
    pub name: String,
    pub path: String,
    pub dir: String,
    pub ext: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified: i64,
    pub created: i64,
    pub type_name: String,
    pub readonly: bool,
    pub hidden: bool,
    pub exists: bool,
    pub item_count: Option<usize>,
    pub thumb: Option<String>,
}

fn ts(t: std::io::Result<std::time::SystemTime>) -> i64 {
    t.ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[tauri::command]
pub async fn file_info(path: String) -> Result<FileInfo, String> {
    tauri::async_runtime::spawn_blocking(move || build_info(&path))
        .await
        .map_err(|e| e.to_string())?
}

fn build_info(path: &str) -> Result<FileInfo, String> {
    let p = Path::new(path);
    let meta = std::fs::metadata(p).map_err(|e| e.to_string())?;
    let is_dir = meta.is_dir();
    let name = p
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string());
    let ext = p
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    let item_count = if is_dir {
        std::fs::read_dir(p).ok().map(|it| it.take(5000).count())
    } else {
        None
    };

    let thumb = if !is_dir && is_thumbable(&ext) {
        make_thumb(p, 360)
    } else {
        None
    };

    Ok(FileInfo {
        name,
        path: path.to_string(),
        dir: p
            .parent()
            .map(|d| d.to_string_lossy().to_string())
            .unwrap_or_default(),
        ext: ext.clone(),
        is_dir,
        size: if is_dir { 0 } else { meta.len() },
        modified: ts(meta.modified()),
        created: ts(meta.created()),
        type_name: winicon::type_name(path, is_dir),
        readonly: meta.permissions().readonly(),
        hidden: false,
        exists: true,
        item_count,
        thumb,
    })
}

fn is_thumbable(ext: &str) -> bool {
    matches!(
        ext,
        "png" | "jpg" | "jpeg" | "gif" | "bmp" | "webp" | "ico" | "tif" | "tiff"
    )
}

/// Thumbnail cache.
///
/// Decoding a photo takes hundreds of milliseconds and can allocate hundreds
/// of megabytes, and the preview pane asks for a thumbnail again every time
/// the selection moves. Caching the few most recent ones keeps scrolling
/// through image results smooth.
const THUMB_CACHE_MAX: usize = 24;
static THUMB_CACHE: parking_lot::Mutex<Vec<(String, String)>> = parking_lot::Mutex::new(Vec::new());

fn thumb_cache_get(key: &str) -> Option<String> {
    THUMB_CACHE
        .lock()
        .iter()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.clone())
}

fn thumb_cache_put(key: String, value: String) {
    let mut cache = THUMB_CACHE.lock();
    if let Some(pos) = cache.iter().position(|(k, _)| *k == key) {
        cache.remove(pos);
    }
    cache.insert(0, (key, value));
    cache.truncate(THUMB_CACHE_MAX);
}

/// Maximum pixel dimension of a decoded image. A 24 MP photo would decode to
/// ~96 MB of raw pixels; refusing the giants keeps the preview responsive.
const THUMB_MAX_DECODE: u32 = 4096;

fn make_thumb(path: &Path, max: u32) -> Option<String> {
    // Key on path + mtime + size so an edited file gets a fresh thumbnail.
    let key = match std::fs::metadata(path) {
        Ok(meta) => {
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            format!("{}|{}|{}", path.to_string_lossy(), mtime, meta.len())
        }
        Err(_) => path.to_string_lossy().to_string(),
    };
    if let Some(hit) = thumb_cache_get(&key) {
        return Some(hit);
    }

    let img = decode_capped(path)?;
    let thumb = img.thumbnail(max, max);
    let mut out = std::io::Cursor::new(Vec::new());
    thumb.write_to(&mut out, image::ImageFormat::Png).ok()?;
    let url = format!(
        "data:image/png;base64,{}",
        STANDARD.encode(out.into_inner())
    );
    thumb_cache_put(key, url.clone());
    Some(url)
}

/// Decode an image, refusing anything that would blow up memory.
fn decode_capped(path: &Path) -> Option<image::DynamicImage> {
    let mut reader = image::ImageReader::open(path)
        .ok()?
        .with_guessed_format()
        .ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(THUMB_MAX_DECODE);
    limits.max_image_height = Some(THUMB_MAX_DECODE);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    reader.decode().ok()
}

/// Batch icon lookup — one round trip for a whole result list.
///
/// The work is spread over the pool and the few icons a cold pass can miss
/// are retried; see `icon::icon_batch`.
#[tauri::command]
pub async fn icons_for(
    paths: Vec<String>,
    size: Option<u32>,
) -> Result<HashMap<String, String>, String> {
    let px = size.unwrap_or(48).clamp(16, 256);
    tauri::async_runtime::spawn_blocking(move || winicon::icon_batch(paths, px))
        .await
        .map_err(|e| e.to_string())
}

/// Tauri requires a `Result` from an async command that borrows its inputs
/// (`State` is a reference); the failure case never happens, so the frontend
/// always sees a plain `true`/`false`.
#[tauri::command]
pub async fn open_path(state: State<'_, Arc<AppState>>, path: String) -> Result<bool, String> {
    let st = state.inner().clone();
    let privilege = st.settings.read().open_privilege.clone();
    // A folder result opens an Explorer window at a folder we already know, so
    // it is noted the same way `reveal` notes its target.
    if Path::new(&path).is_dir() {
        crate::win::monitor::note_explorer_target(&st, &path);
    }
    let ok = run_detached(path.clone(), move |p| open_with_privilege(p, &privilege)).await;
    if ok {
        st.bump_usage(&path);
        // 最近打开: the title is what the row will show, so derive it here rather
        // than asking the frontend to report back after a successful open.
        let file = Path::new(&path);
        let is_app = path.starts_with("shell:AppsFolder")
            || file
                .extension()
                .is_some_and(|e| e.eq_ignore_ascii_case("lnk"));
        let title = file
            .file_stem()
            .filter(|_| !is_app)
            .map(|s| s.to_string_lossy().to_string())
            .or_else(|| file.file_name().map(|s| s.to_string_lossy().to_string()))
            .unwrap_or_else(|| path.clone());
        let kind = if is_app {
            "app"
        } else if file.is_dir() {
            "folder"
        } else {
            "file"
        };
        st.record_recent(&path, &title, kind);
    }
    Ok(ok)
}

/// The recently opened list, newest first.
///
/// The app browser reads it to pin programs opened from the launcher above the
/// letter buckets. Rows whose target is gone are dropped here rather than in the
/// UI: the frontend has no way to stat a path from the webview.
#[tauri::command]
pub fn recent_list(st: State<'_, Arc<AppState>>) -> Vec<RecentHit> {
    st.recent
        .read()
        .iter()
        .filter(|r| std::path::Path::new(&r.path).exists())
        .cloned()
        .collect()
}

/// Choose how a result is launched (常规 › 权限 › 搜索结果的打开权限).
///
/// "normal" is the default: a launcher running as administrator must not make
/// every app it starts an administrator too. "inherit" keeps the old behaviour
/// and "admin" asks for elevation on every executable result.
fn open_with_privilege(path: &str, privilege: &str) -> bool {
    match privilege {
        "inherit" => shell::open_path(path),
        "admin" if can_elevate(path) => shell::run_as_admin(path),
        _ => shell::open_path_unelevated(path),
    }
}

/// `runas` only exists on executable-ish targets: using it on a .txt or a URL
/// would raise a shell error dialog instead of opening anything.
fn can_elevate(path: &str) -> bool {
    if path.starts_with("shell:") || path.contains("://") {
        return false;
    }
    let ext = Path::new(path)
        .extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    matches!(
        ext.as_str(),
        "exe"
            | "bat"
            | "cmd"
            | "msi"
            | "msix"
            | "ps1"
            | "vbs"
            | "lnk"
            | "com"
            | "scr"
            | "reg"
            | "cpl"
    )
}

/// Run a shell hand-off away from the thread that drives the UI.
///
/// These calls block until the shell has taken over, and the shell is not in a
/// hurry: an executable comes up in ~70ms, but opening a *folder* takes 1.6s
/// (Explorer receives the request through DDE). The launcher hides itself
/// before any of this runs, so the wait is invisible — but it must not sit in
/// the command thread, where it would stall every later call.
async fn run_detached<F>(path: String, f: F) -> bool
where
    F: FnOnce(&str) -> bool + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(move || f(&path))
        .await
        .unwrap_or(false)
}

#[tauri::command]
pub async fn open_url(url: String) -> bool {
    run_detached(url, shell::open_url).await
}

/// Show a file or folder in Explorer.
///
/// The folder is noted as "opened by us" *before* the hand-off: Explorer takes
/// the foreground while its shell view is still loading, so the location probe
/// reads nothing at that moment, and the note is what the auto-jump can trust
/// (K-09).
///
/// Tauri needs a `Result` from an async command that borrows `State`: the
/// failure case never happens, so the frontend still sees a plain `true`/`false`.
#[tauri::command]
pub async fn reveal_path(state: State<'_, Arc<AppState>>, path: String) -> Result<bool, String> {
    crate::win::monitor::note_explorer_target(state.inner(), &path);
    Ok(run_detached(path, shell::reveal).await)
}

#[tauri::command]
pub async fn open_with(path: String) -> bool {
    run_detached(path, shell::open_with).await
}

#[tauri::command]
pub async fn run_as_admin(path: String) -> bool {
    run_detached(path, shell::run_as_admin).await
}

#[tauri::command]
pub async fn show_properties(path: String) -> bool {
    run_detached(path, shell::show_properties).await
}

#[tauri::command]
pub async fn open_terminal(path: String) -> bool {
    let dir = if Path::new(&path).is_dir() {
        path
    } else {
        Path::new(&path)
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default()
    };
    run_detached(dir, shell::open_terminal).await
}

#[tauri::command]
pub fn copy_file_refs(paths: Vec<String>) -> bool {
    shell::copy_files_to_clipboard(&paths)
}

#[tauri::command]
pub fn delete_to_trash(
    state: State<'_, Arc<AppState>>,
    paths: Vec<String>,
) -> Result<usize, String> {
    let mut n = 0;
    for p in &paths {
        if trash::delete(p).is_ok() {
            state.index.remove_path(p);
            n += 1;
        }
    }
    Ok(n)
}

#[tauri::command]
pub fn rename_path(
    state: State<'_, Arc<AppState>>,
    path: String,
    new_name: String,
) -> Result<String, String> {
    let src = Path::new(&path);
    let parent = src.parent().ok_or("无法获取父目录")?;
    let clean = new_name.trim();
    if clean.is_empty() || clean.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|']) {
        return Err("名称包含非法字符".into());
    }
    let dst = parent.join(clean);
    if dst.exists() {
        return Err("目标已存在".into());
    }
    std::fs::rename(src, &dst).map_err(|e| e.to_string())?;
    let dst_str = dst.to_string_lossy().to_string();
    state.index.remove_path(&path);
    if let Some(entry) = crate::index::make_entry(&dst) {
        state.index.upsert(entry);
    }
    Ok(dst_str)
}

#[tauri::command]
pub fn create_folder(
    state: State<'_, Arc<AppState>>,
    parent: String,
    name: String,
) -> Result<String, String> {
    let p = Path::new(&parent).join(name.trim());
    // `create_dir_all` is idempotent: on an existing name it returns Ok and the
    // sheet would report a folder that was never created. Fail loudly instead.
    if p.exists() {
        return Err(format!("{} 已存在", name.trim()));
    }
    std::fs::create_dir_all(&p).map_err(|e| e.to_string())?;
    let s = p.to_string_lossy().to_string();
    if let Some(entry) = crate::index::make_entry(&p) {
        state.index.upsert(entry);
    }
    Ok(s)
}

#[tauri::command]
pub async fn spawn_program(program: String, args: Option<String>, cwd: Option<String>) -> bool {
    shell::spawn(&program, args.as_deref(), cwd.as_deref())
}

// ---------------- checksum ----------------

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileHashes {
    pub md5: String,
    pub sha1: String,
    pub sha256: String,
    pub size: u64,
}

fn to_hex(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        s.push_str(&format!("{:02x}", b));
    }
    s
}

/// Stream the file once, computing MD5 / SHA-1 / SHA-256 in a single pass.
#[tauri::command]
pub async fn file_hashes(path: String) -> Result<FileHashes, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use md5::Digest as _;
        let mut f = std::fs::File::open(&path).map_err(|e| e.to_string())?;
        let meta = f.metadata().map_err(|e| e.to_string())?;
        let mut md5 = md5::Md5::new();
        let mut sha1 = sha1::Sha1::new();
        let mut sha256 = sha2::Sha256::new();
        let mut buf = vec![0u8; 256 * 1024];
        loop {
            use std::io::Read;
            let n = f.read(&mut buf).map_err(|e| e.to_string())?;
            if n == 0 {
                break;
            }
            md5.update(&buf[..n]);
            sha1.update(&buf[..n]);
            sha256.update(&buf[..n]);
        }
        Ok(FileHashes {
            md5: to_hex(&md5.finalize()),
            sha1: to_hex(&sha1.finalize()),
            sha256: to_hex(&sha256.finalize()),
            size: meta.len(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn elevation_only_makes_sense_on_executables() {
        assert!(can_elevate("C:\\Tools\\app.exe"));
        assert!(can_elevate("D:\\setup.msi"));
        assert!(can_elevate("C:\\links\\tool.LNK"));
        assert!(!can_elevate("C:\\notes.txt"));
        assert!(!can_elevate("https://example.com"));
        assert!(!can_elevate("shell:AppsFolder\\Some.App"));
        assert!(!can_elevate("C:\\Games"));
    }

    #[test]
    fn old_settings_get_the_safe_privilege_default() {
        // A settings.json written by an older build has no openPrivilege key:
        // it must not silently keep inheriting the launcher's elevation.
        let legacy: crate::model::Settings =
            serde_json::from_str(r#"{"runAsAdmin":true}"#).unwrap();
        assert_eq!(legacy.open_privilege, "normal");
        let explicit: crate::model::Settings =
            serde_json::from_str(r#"{"openPrivilege":"inherit"}"#).unwrap();
        assert_eq!(explicit.open_privilege, "inherit");
    }
}
