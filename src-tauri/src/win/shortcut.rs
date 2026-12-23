//! The desktop shortcut: where it lives, whether it is there, and the two
//! operations behind the settings switch.
//!
//! There is no single "the shortcut". A per-machine package writes it to the
//! all-users desktop, a per-user one to the user's own, and a profile that was
//! migrated to OneDrive keeps its desktop somewhere else entirely — so every
//! question here is asked about a list of candidate paths rather than one
//! file.

use std::path::{Path, PathBuf};

/// Name shown under the icon; also what the installers call the file.
pub const NAME: &str = "Kestrel";

/// Desktop folders a shortcut can be in, most likely first.
///
/// The all-users desktop comes first because that is where a machine-wide
/// install puts it; a standard user cannot create a file there, so `create`
/// falls through to the profile's own desktop.
pub fn desktop_dirs() -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    let mut push = |dir: PathBuf| {
        if dir.is_dir() && !out.contains(&dir) {
            out.push(dir);
        }
    };
    if let Some(base) = std::env::var_os("PUBLIC") {
        push(PathBuf::from(base).join("Desktop"));
    }
    // A redirected profile keeps the real desktop under OneDrive; the stale
    // `%USERPROFILE%\Desktop` is only useful for a link an old installer left
    // there.
    if let Some(dir) = dirs::desktop_dir() {
        push(dir);
    }
    if let Some(base) = std::env::var_os("USERPROFILE") {
        push(PathBuf::from(base).join("Desktop"));
    }
    out
}

/// Every path a Kestrel shortcut could occupy right now.
pub fn paths() -> Vec<PathBuf> {
    desktop_dirs()
        .into_iter()
        .map(|dir| dir.join(format!("{NAME}.lnk")))
        .collect()
}

/// The ones that are actually on disk.
pub fn existing() -> Vec<PathBuf> {
    paths().into_iter().filter(|p| p.exists()).collect()
}

/// Is the shortcut there at all?
pub fn exists() -> bool {
    paths().iter().any(|p| p.exists())
}

/// Create the shortcut, pointing at `target` (the running executable by
/// default).
///
/// Where it goes: the desktop it already occupies, otherwise the first folder
/// that accepts the file. Re-creating in place matters — flipping the switch
/// off and on again must not move a machine-wide shortcut into one profile.
pub fn create(target: Option<&Path>) -> Result<PathBuf, String> {
    let exe = match target {
        Some(p) if !p.as_os_str().is_empty() => p.to_path_buf(),
        _ => {
            std::env::current_exe().map_err(|e| format!("cannot tell where Kestrel lives: {e}"))?
        }
    };
    if !exe.is_file() {
        return Err(format!("Kestrel is not at {}", exe.display()));
    }
    let mut candidates = existing();
    for path in paths() {
        if !candidates.contains(&path) {
            candidates.push(path);
        }
    }
    let mut last = String::from("no desktop folder to write to");
    for lnk in candidates {
        match write_link(&lnk, &exe) {
            Ok(()) => return Ok(lnk),
            Err(e) => last = format!("{}: {e}", lnk.display()),
        }
    }
    Err(last)
}

/// Delete every shortcut that is there. Returns how many went away.
///
/// A partial failure is an error rather than a count: the switch would
/// otherwise record "off" while an icon is still on the desktop.
pub fn remove() -> Result<usize, String> {
    let mut removed = 0;
    let mut failed: Vec<String> = Vec::new();
    for lnk in existing() {
        match std::fs::remove_file(&lnk) {
            Ok(()) => removed += 1,
            Err(e) => failed.push(format!("{}: {e}", lnk.display())),
        }
    }
    if failed.is_empty() {
        Ok(removed)
    } else {
        Err(failed.join("; "))
    }
}

/// `RPC_E_CHANGED_MODE`: COM is already initialised here, in another mode.
const RPC_E_CHANGED_MODE: i32 = 0x8001_0106u32 as i32;

/// Write one `.lnk`, on a thread that has a shell-friendly apartment.
fn write_link(lnk: &Path, exe: &Path) -> Result<(), String> {
    let lnk = lnk.to_path_buf();
    let exe = exe.to_path_buf();
    std::thread::Builder::new()
        .name("kestrel-shortcut".into())
        .spawn(move || write_link_in_apartment(&lnk, &exe))
        .map_err(|e| format!("cannot start the shortcut thread: {e}"))?
        .join()
        .map_err(|_| "the shortcut thread panicked".to_string())?
}

fn write_link_in_apartment(lnk: &Path, exe: &Path) -> Result<(), String> {
    use windows::core::{Interface, PCWSTR};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};

    // The shell link object is apartment-threaded and a Tauri command thread
    // has no apartment (WebView2 leaves it in MTA), so the work happens on a
    // throwaway STA thread — a few hundred microseconds, once per click.
    let hr = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
    let inited = hr.is_ok();
    if !inited && hr.0 != RPC_E_CHANGED_MODE {
        return Err(format!("CoInitializeEx failed: {hr:?}"));
    }
    let result = (|| -> Result<(), String> {
        let link: IShellLinkW = unsafe { CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER) }
            .map_err(|e| format!("IShellLink: {e}"))?;
        let exe_w = crate::win::wide(&exe.to_string_lossy());
        let dir_w = crate::win::wide(
            &exe.parent()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_default(),
        );
        let name_w = crate::win::wide(NAME);
        unsafe {
            link.SetPath(PCWSTR(exe_w.as_ptr()))
                .map_err(|e| format!("SetPath: {e}"))?;
            // The other properties are cosmetic: a shortcut without a working
            // directory still starts the program.
            let _ = link.SetWorkingDirectory(PCWSTR(dir_w.as_ptr()));
            let _ = link.SetDescription(PCWSTR(name_w.as_ptr()));
            let _ = link.SetIconLocation(PCWSTR(exe_w.as_ptr()), 0);
        }
        let file: IPersistFile = link.cast().map_err(|e| format!("IPersistFile: {e}"))?;
        let lnk_w = crate::win::wide(&lnk.to_string_lossy());
        unsafe { file.Save(PCWSTR(lnk_w.as_ptr()), true) }.map_err(|e| format!("Save: {e}"))
    })();
    if inited {
        unsafe { CoUninitialize() };
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_candidate_is_a_kestrel_link() {
        for path in paths() {
            assert_eq!(
                path.file_name().and_then(|n| n.to_str()),
                Some("Kestrel.lnk"),
                "{} is not a Kestrel shortcut",
                path.display()
            );
        }
    }

    #[test]
    fn no_folder_is_listed_twice() {
        let dirs = desktop_dirs();
        let mut unique = dirs.clone();
        unique.sort();
        unique.dedup();
        assert_eq!(
            unique.len(),
            dirs.len(),
            "a redirected profile produces the same desktop twice"
        );
    }

    #[test]
    fn writes_a_link_a_reader_can_open() {
        let dir = std::env::temp_dir().join(format!("kestrel-lnk-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let lnk = dir.join("Kestrel.lnk");

        // Point at a file in the same folder as the link. This used to be
        // `current_exe()`, which lands on whatever volume `CARGO_TARGET_DIR`
        // names: a link whose target sits on another volume makes the lnk
        // crate read a bogus LinkInfo offset and panic, so the same suite went
        // green or red depending on where the build directory lived. The
        // fixture only has to prove a readable link came out of `write_link`.
        let exe = dir.join("Kestrel.exe");
        std::fs::write(&exe, b"MZ").unwrap();
        let written = write_link(&lnk, &exe);
        let readable = written.is_ok() && lnk::ShellLink::open(&lnk).is_ok();
        let size = std::fs::metadata(&lnk).map(|m| m.len()).unwrap_or(0);
        let _ = std::fs::remove_dir_all(&dir);

        written.unwrap();
        assert!(readable, "the file is not a readable .lnk");
        assert!(size > 76, "a shell link is at least a 76-byte header");
    }

    #[test]
    fn refuses_to_point_at_nothing() {
        let dir = std::env::temp_dir().join(format!("kestrel-lnk-missing-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let ghost = dir.join("not-installed.exe");
        let err = create(Some(&ghost));
        let _ = std::fs::remove_dir_all(&dir);

        assert!(
            err.is_err(),
            "a shortcut to a missing file must not be created"
        );
    }
}
