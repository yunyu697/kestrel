//! Fixtures shared by the unit tests.
//!
//! The one thing worth centralising is the temporary directory. Every test that
//! touches the disk needs one, and the obvious shape — create at the top,
//! `remove_dir_all` on the last line — leaks the directory the moment an
//! assertion fails, which is exactly the state these tests are used in while
//! something is being fixed. `%TEMP%` here had collected 61 `kestrel-search-*`
//! directories that way.
//!
//! [`TempDir`] removes its directory in `Drop`, and `Drop` also runs while a
//! panic unwinds, so a failing assertion cannot leave anything behind.

use std::ops::Deref;
use std::path::{Path, PathBuf};

/// A temporary directory that deletes itself, including on panic.
///
/// Derefs to `Path`, so `dir.join("x")` and passing `&dir` where a `&Path` is
/// expected both keep working; use [`TempDir::path`] when a `PathBuf` is needed.
pub struct TempDir {
    path: PathBuf,
}

impl TempDir {
    /// Creates `%TEMP%\<name>-<pid>` empty, replacing anything left from an
    /// earlier run of the same test.
    pub fn new(name: &str) -> Self {
        let path = std::env::temp_dir().join(format!("{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&path);
        std::fs::create_dir_all(&path).expect("temp dir");
        Self { path }
    }

    /// Same, but `name` already carries whatever uniqueness it wants.
    pub fn at(path: PathBuf) -> Self {
        let _ = std::fs::remove_dir_all(&path);
        std::fs::create_dir_all(&path).expect("temp dir");
        Self { path }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn to_path_buf(&self) -> PathBuf {
        self.path.clone()
    }
}

impl Deref for TempDir {
    type Target = Path;

    fn deref(&self) -> &Path {
        &self.path
    }
}

impl AsRef<Path> for TempDir {
    fn as_ref(&self) -> &Path {
        &self.path
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.path);
    }
}

#[cfg(test)]
mod tests {
    use super::TempDir;

    /// The whole point: an assertion failure unwinds through `Drop`, so the
    /// directory is gone even though no cleanup line ever ran.
    #[test]
    fn the_directory_is_removed_when_the_test_body_panics() {
        let leaked = {
            let dir = TempDir::new("kestrel-guard-panic");
            std::fs::write(dir.join("payload.txt"), b"x").expect("payload");
            let caught = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                assert_eq!(1, 2, "deliberate failure");
            }));
            assert!(caught.is_err());
            assert!(
                dir.path().join("payload.txt").exists(),
                "body ran while the dir existed"
            );
            dir.to_path_buf()
        };

        assert!(
            !leaked.exists(),
            "{} survived the panic",
            leaked.display()
        );
    }
}
