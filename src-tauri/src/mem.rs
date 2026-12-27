//! What this process actually costs Windows, in the units the task manager
//! shows.
//!
//! The index can say how many bytes its own structures hold
//! (`index::Cost`), but "private" and "working set" are the numbers a user
//! reads, and the gap between the two is the allocator's and the runtime's
//! share. Keeping one call to `GetProcessMemoryInfo` next to the structure
//! totals is what turns "281 MB" into something that can be acted on.

/// Private bytes and its peak, in bytes.
///
/// `(private, peak_private)`. `None` when Windows refuses the query, which
/// only happens for a handle the caller cannot hold — never for our own
/// process, so callers may treat `None` as "not measurable here".
#[cfg(windows)]
pub fn private_bytes() -> Option<(u64, u64)> {
    #[repr(C)]
    #[derive(Default)]
    struct Counters {
        cb: u32,
        page_faults: u32,
        peak_working_set: usize,
        working_set: usize,
        quota_peak_paged: usize,
        quota_paged: usize,
        quota_peak_nonpaged: usize,
        quota_nonpaged: usize,
        pagefile: usize,
        peak_pagefile: usize,
        private: usize,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> isize;
    }
    #[link(name = "psapi")]
    extern "system" {
        fn GetProcessMemoryInfo(
            process: isize,
            counters: *mut Counters,
            cb: u32,
        ) -> i32;
    }

    let mut c = Counters {
        cb: std::mem::size_of::<Counters>() as u32,
        ..Default::default()
    };
    let ok = unsafe { GetProcessMemoryInfo(GetCurrentProcess(), &mut c, c.cb) };
    if ok == 0 {
        return None;
    }
    Some((c.private as u64, c.peak_pagefile as u64))
}

#[cfg(not(windows))]
pub fn private_bytes() -> Option<(u64, u64)> {
    None
}

/// `"243.6/419.6MB"` — current private, then the peak the process ever held.
///
/// The peak is the interesting half after a load: the index file is read into
/// one buffer and decoded into a second copy of the entries, so a process that
/// settles at 243 MB may still have asked Windows for 400.
pub fn private_mb() -> String {
    match private_bytes() {
        Some((now, peak)) => format!(
            "{:.1}/{:.1}MB",
            now as f64 / 1048576.0,
            peak as f64 / 1048576.0
        ),
        None => "n/a".to_string(),
    }
}

/// Whether the memory trace is on: `KESTREL_MEM_TRACE=1`, or the marker file
/// `%LOCALAPPDATA%\Kestrel\mem-trace.on`.
///
/// The file exists because the variable does not survive the relaunch the
/// privilege path and the watchdog do: a traced session that restarts itself
/// arrived with an empty environment and wrote nothing.
pub fn trace_enabled() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| {
        if let Some(v) = std::env::var_os("KESTREL_MEM_TRACE") {
            return v == "1" || v.to_string_lossy().eq_ignore_ascii_case("true");
        }
        std::env::var("LOCALAPPDATA")
            .map(|d| {
                std::path::Path::new(&d)
                    .join("Kestrel")
                    .join("mem-trace.on")
                    .exists()
            })
            .unwrap_or(false)
    })
}

/// Log the process's private bytes under a tag, when the trace is on.
///
/// Off by default and one cached bool when it is off: this exists to answer
/// "the index says 73.6 MB, so where is the other 100?" by putting a reading at
/// every step between "process up" and "idle", instead of guessing from the
/// totals at the two ends.
pub fn trace(tag: &str) {
    if !trace_enabled() {
        return;
    }
    if let Some((now, peak)) = private_bytes() {
        crate::debug_log::qs_log(&format!(
            "mem: {tag} private={:.1}/{:.1}MB",
            now as f64 / 1048576.0,
            peak as f64 / 1048576.0
        ));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_process_can_measure_itself() {
        #[cfg(windows)]
        {
            let (now, peak) = private_bytes().expect("own process is measurable");
            assert!(now > 0);
            assert!(peak >= now);
        }
    }

    #[test]
    fn the_report_reads_as_megabytes() {
        let text = private_mb();
        assert!(text == "n/a" || text.ends_with("MB"), "{text}");
    }
}
