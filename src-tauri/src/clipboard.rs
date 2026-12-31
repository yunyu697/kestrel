//! Clipboard history monitor.

use crate::model::ClipboardItem;
use crate::state::AppState;
use base64::{engine::general_purpose::STANDARD, Engine};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

pub static PAUSED: AtomicBool = AtomicBool::new(false);

/// Text a tool just copied through the secret path. The watcher consumes this
/// once and skips history. The mutex also serializes the watcher's read with
/// `copy_sensitive`'s write, so the gap between `set_text` and arming can never
/// let the secret reach `clipboard.json`.
static SUPPRESS_ONCE: Mutex<Option<String>> = Mutex::new(None);

fn take_suppressed(slot: &mut Option<String>, text: &str) -> bool {
    matches!(slot.take(), Some(secret) if secret == text)
}

/// Copy text through the secret path: it reaches the system clipboard but is
/// never recorded in clipboard history or logged. Used by the UUID and random
/// password tools.
pub fn copy_sensitive(text: &str) -> bool {
    let Ok(mut clipboard) = arboard::Clipboard::new() else {
        return false;
    };
    let mut slot = SUPPRESS_ONCE.lock().unwrap_or_else(|e| e.into_inner());
    *slot = None;
    if clipboard.set_text(text.to_string()).is_err() {
        return false;
    }
    *slot = Some(text.trim().to_string());
    true
}

fn png_data_url(img: &arboard::ImageData) -> Option<String> {
    let w = img.width as u32;
    let h = img.height as u32;
    if w == 0 || h == 0 || w * h > 16_000_000 {
        return None;
    }
    let buf = image::RgbaImage::from_raw(w, h, img.bytes.to_vec())?;
    let mut out = std::io::Cursor::new(Vec::new());
    buf.write_to(&mut out, image::ImageFormat::Png).ok()?;
    Some(format!(
        "data:image/png;base64,{}",
        STANDARD.encode(out.into_inner())
    ))
}

pub fn start(state: Arc<AppState>, app: AppHandle) {
    std::thread::Builder::new()
        .name("kestrel-clipboard".into())
        .spawn(move || {
            let mut clipboard = loop {
                match arboard::Clipboard::new() {
                    Ok(c) => break c,
                    Err(_) => std::thread::sleep(Duration::from_secs(2)),
                }
            };
            let mut last_text = String::new();
            let mut last_image_len = 0usize;

            loop {
                std::thread::sleep(Duration::from_millis(650));
                if PAUSED.load(Ordering::Relaxed) {
                    continue;
                }
                // Read only the two flags we need. Cloning the whole settings
                // (favorites, engines, commands, notes) every 650 ms burned
                // CPU and produced a steady stream of garbage for nothing.
                let (enabled, images) = {
                    let s = state.settings.read();
                    (s.clipboard_enabled, s.clipboard_images)
                };
                if !enabled {
                    continue;
                }

                let mut changed = false;

                // Hold the suppression lock across get_text and the arm write in
                // `copy_sensitive`, so a secret copy is either seen as the armed
                // text (skipped) or not seen yet (armed before the next poll).
                let pending_text = {
                    let mut slot = SUPPRESS_ONCE.lock().unwrap_or_else(|e| e.into_inner());
                    match clipboard.get_text() {
                        Ok(text) => {
                            let t = text.trim().to_string();
                            if take_suppressed(&mut slot, &t) {
                                if !t.is_empty() {
                                    last_text = t;
                                }
                                None
                            } else if !t.is_empty() && t != last_text && t.len() < 200_000 {
                                Some(t)
                            } else {
                                None
                            }
                        }
                        Err(_) => None,
                    }
                };
                if let Some(t) = pending_text {
                    last_text = t.clone();
                    changed = true;
                    push_text(&state, &app, t);
                }

                if images {
                    if let Ok(img) = clipboard.get_image() {
                        if img.bytes.len() != last_image_len && img.bytes.len() > 64 {
                            last_image_len = img.bytes.len();
                            if let Some(url) = png_data_url(&img) {
                                changed = true;
                                push_image(&state, &app, url);
                            }
                        }
                    }
                }

                if changed {
                    let _ = app.emit("clipboard://changed", ());
                }
            }
        })
        .ok();
}

fn push_text(state: &Arc<AppState>, app: &AppHandle, text: String) {
    let mut store = state.clipboard.write();
    store.retain(|i| !(i.kind == "text" && i.text == text));
    store.insert(
        0,
        ClipboardItem {
            id: format!("clip-{}", chrono::Local::now().timestamp_millis()),
            kind: "text".into(),
            text,
            image: None,
            at: chrono::Local::now().timestamp(),
            pinned: false,
            source: "clipboard".into(),
        },
    );
    trim(&mut store, state.settings.read().clipboard_limit as usize);
    drop(store);
    state.save_clipboard();
    let _ = app.emit("clipboard://item", ());
}

/// Record text that Kestrel itself put on the clipboard (copy path, colour
/// picker, …). Historically only the OS watcher wrote history, so anything the
/// app copied for you was the one thing the clipboard manager never saw.
/// Honours `clipboard_enabled`: with the feature off, copying must leave no
/// trace, exactly like copying in any other program would.
pub fn record_text(state: &Arc<AppState>, app: &AppHandle, text: String) {
    if !state.settings.read().clipboard_enabled {
        return;
    }
    let trimmed = text.trim().to_string();
    if trimmed.is_empty() || trimmed.len() >= 200_000 {
        return;
    }
    push_text(state, app, trimmed);
}

fn push_image(state: &Arc<AppState>, app: &AppHandle, url: String) {
    let mut store = state.clipboard.write();
    store.retain(|i| i.kind != "image");
    store.insert(
        0,
        ClipboardItem {
            id: format!("clip-{}", chrono::Local::now().timestamp_millis()),
            kind: "image".into(),
            text: "图片".into(),
            image: Some(url),
            at: chrono::Local::now().timestamp(),
            pinned: false,
            source: "clipboard".into(),
        },
    );
    trim(&mut store, state.settings.read().clipboard_limit as usize);
    drop(store);
    state.save_clipboard();
    let _ = app.emit("clipboard://item", ());
}

fn trim(store: &mut Vec<ClipboardItem>, limit: usize) {
    let limit = limit.max(20);
    if store.len() <= limit {
        return;
    }
    // Keep pinned entries, drop the oldest unpinned ones.
    let mut excess = store.len() - limit;
    let mut i = store.len();
    while i > 0 && excess > 0 {
        i -= 1;
        if !store[i].pinned {
            store.remove(i);
            excess -= 1;
        }
    }
}

/// Put an item back on the system clipboard.
pub fn restore(item: &ClipboardItem) -> bool {
    let Ok(mut clipboard) = arboard::Clipboard::new() else {
        return false;
    };
    if item.kind == "text" {
        return clipboard.set_text(item.text.clone()).is_ok();
    }
    if let Some(url) = &item.image {
        let Some(b64) = url.split(',').nth(1) else {
            return false;
        };
        let Ok(bytes) = STANDARD.decode(b64) else {
            return false;
        };
        let Ok(img) = image::load_from_memory(&bytes) else {
            return false;
        };
        let rgba = img.to_rgba8();
        let (w, h) = rgba.dimensions();
        return clipboard
            .set_image(arboard::ImageData {
                width: w as usize,
                height: h as usize,
                bytes: rgba.into_raw().into(),
            })
            .is_ok();
    }
    false
}

#[cfg(test)]
mod tests {
    use super::take_suppressed;

    #[test]
    fn a_secret_copy_is_suppressed_once_and_only_for_that_text() {
        let mut slot = Some("s3cret".to_string());
        assert!(take_suppressed(&mut slot, "s3cret"));
        assert!(slot.is_none());
        assert!(!take_suppressed(&mut slot, "s3cret"), "only one poll is skipped");

        let mut slot = Some("s3cret".to_string());
        assert!(!take_suppressed(&mut slot, "other"));
        assert!(slot.is_none(), "a different clipboard text clears the stale arm");
    }
}
