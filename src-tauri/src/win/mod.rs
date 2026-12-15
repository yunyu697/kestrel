//! Minimal hand-written Win32 bindings.
//!
//! We deliberately avoid the `windows` crate: its wrapper API changes between
//! releases, while these flat C-style declarations are stable and predictable.

#![allow(
    non_snake_case,
    non_camel_case_types,
    dead_code,
    clippy::upper_case_acronyms
)]

use std::ffi::c_void;

pub type HWND = isize;
pub type HICON = isize;
pub type HBITMAP = isize;
pub type HDC = isize;
pub type HINSTANCE = isize;
pub type HMODULE = isize;
pub type HHOOK = isize;
pub type HANDLE = isize;
pub type HBRUSH = isize;
pub type HGDIOBJ = isize;
pub type HKEY = isize;
pub type BOOL = i32;
pub type DWORD = u32;
pub type UINT = u32;
pub type WPARAM = usize;
pub type LPARAM = isize;
pub type LRESULT = isize;
pub type ATOM = u16;

pub const MAX_PATH: usize = 260;

#[repr(C)]
#[derive(Clone, Copy)]
pub struct POINT {
    pub x: i32,
    pub y: i32,
}

#[repr(C)]
#[derive(Clone, Copy)]
pub struct RECT {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

#[repr(C)]
pub struct MSG {
    pub hwnd: HWND,
    pub message: u32,
    pub wParam: WPARAM,
    pub lParam: LPARAM,
    pub time: u32,
    pub pt: POINT,
    pub lPrivate: u32,
}

#[repr(C)]
pub struct SHFILEINFOW {
    pub hIcon: HICON,
    pub iIcon: i32,
    pub dwAttributes: DWORD,
    pub szDisplayName: [u16; MAX_PATH],
    pub szTypeName: [u16; 80],
}

/// `TVITEMW` from commctrl.h — the payload of `TVM_GETITEMW`.
///
/// A tree view keeps its item text in its own process, so reading it means
/// handing the control a struct that lives in *its* address space; the field
/// offsets here have to match the C layout exactly.
#[repr(C)]
pub struct TVITEMW {
    pub mask: u32,
    pub h_item: isize,
    pub state: u32,
    pub state_mask: u32,
    pub psz_text: *mut u16,
    pub cch_text_max: i32,
    pub i_image: i32,
    pub i_selected_image: i32,
    pub c_children: i32,
    pub l_param: isize,
}

#[repr(C)]
pub struct BITMAPINFOHEADER {
    pub biSize: u32,
    pub biWidth: i32,
    pub biHeight: i32,
    pub biPlanes: u16,
    pub biBitCount: u16,
    pub biCompression: u32,
    pub biSizeImage: u32,
    pub biXPelsPerMeter: i32,
    pub biYPelsPerMeter: i32,
    pub biClrUsed: u32,
    pub biClrImportant: u32,
}

#[repr(C)]
pub struct BITMAPINFO {
    pub bmiHeader: BITMAPINFOHEADER,
    pub bmiColors: [u32; 3],
}

#[repr(C)]
pub struct KBDLLHOOKSTRUCT {
    pub vkCode: u32,
    pub scanCode: u32,
    pub flags: u32,
    pub time: u32,
    pub dwExtraInfo: usize,
}

#[repr(C)]
pub struct SHELLEXECUTEINFOW {
    pub cbSize: u32,
    pub fMask: u32,
    pub hwnd: HWND,
    pub lpVerb: *const u16,
    pub lpFile: *const u16,
    pub lpParameters: *const u16,
    pub lpDirectory: *const u16,
    pub nShow: i32,
    pub hInstApp: HINSTANCE,
    pub lpIDList: *mut c_void,
    pub lpClass: *const u16,
    pub hkeyClass: HKEY,
    pub dwHotKey: u32,
    pub hIcon: HICON,
    pub hProcess: HANDLE,
}

#[repr(C)]
pub struct WNDCLASSEXW {
    pub cbSize: UINT,
    pub style: UINT,
    pub lpfnWndProc: Option<extern "system" fn(HWND, u32, WPARAM, LPARAM) -> LRESULT>,
    pub cbClsExtra: i32,
    pub cbWndExtra: i32,
    pub hInstance: HINSTANCE,
    pub hIcon: HICON,
    pub hCursor: isize,
    pub hbrBackground: HBRUSH,
    pub lpszMenuName: *const u16,
    pub lpszClassName: *const u16,
    pub hIconSm: HICON,
}

// ---------- constants ----------
/// `GetLastError` after `CreateMutexW`/`CreateEventW` when the object already
/// exists — the only reliable "somebody else is already running" signal.
pub const ERROR_ALREADY_EXISTS: u32 = 183;
/// First message id applications may use for themselves.
pub const WM_APP: u32 = 0x8000;
pub const WS_POPUP: isize = 0x8000_0000u32 as isize;
pub const SW_SHOWNORMAL: i32 = 1;
pub const SW_SHOW: i32 = 5;
pub const SW_RESTORE: i32 = 9;
pub const SW_HIDE: i32 = 0;

pub const GWL_EXSTYLE: i32 = -20;
pub const WS_EX_TOOLWINDOW: isize = 0x0000_0080;
pub const WS_EX_NOACTIVATE: isize = 0x0800_0000;

pub const SHGFI_ICON: u32 = 0x0000_0100;
pub const SHGFI_LARGEICON: u32 = 0x0000_0000;
pub const SHGFI_SMALLICON: u32 = 0x0000_0001;
/// `pszName` is a PIDL, not a path (shell namespace items).
pub const SHGFI_PIDL: u32 = 0x0000_0008;
pub const SHGFI_USEFILEATTRIBUTES: u32 = 0x0000_0010;
pub const SHGFI_TYPENAME: u32 = 0x0000_0400;
pub const SHGFI_DISPLAYNAME: u32 = 0x0000_0200;

pub const FILE_ATTRIBUTE_NORMAL: u32 = 0x0000_0080;
pub const FILE_ATTRIBUTE_DIRECTORY: u32 = 0x0000_0010;

pub const DI_NORMAL: u32 = 0x0003;
pub const DIB_RGB_COLORS: u32 = 0;

pub const WH_KEYBOARD_LL: i32 = 13;
pub const HC_ACTION: i32 = 0;
pub const WM_KEYDOWN: usize = 0x0100;
pub const WM_KEYUP: usize = 0x0101;
pub const WM_SYSKEYDOWN: usize = 0x0104;
pub const WM_SYSKEYUP: usize = 0x0105;

pub const WM_SETTEXT: u32 = 0x000C;
pub const WM_GETTEXT: u32 = 0x000D;
pub const WM_GETTEXTLENGTH: u32 = 0x000E;

pub const VK_CONTROL: u32 = 0x11;
pub const VK_LCONTROL: u32 = 0xA2;
pub const VK_RCONTROL: u32 = 0xA3;
pub const VK_SHIFT: u32 = 0x10;
pub const VK_MENU: u32 = 0x12;

/// `GetAncestor` flag: walk up to the top-level (root) window.
pub const GA_ROOT: u32 = 2;

pub const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
pub const PROCESS_VM_OPERATION: u32 = 0x0008;
pub const PROCESS_VM_READ: u32 = 0x0010;
pub const PROCESS_VM_WRITE: u32 = 0x0020;

pub const MEM_COMMIT: u32 = 0x1000;
pub const MEM_RESERVE: u32 = 0x2000;
pub const MEM_RELEASE: u32 = 0x8000;
pub const PAGE_READWRITE: u32 = 0x04;

pub const SMTO_BLOCK: u32 = 0x0001;
pub const SMTO_ABORTIFHUNG: u32 = 0x0002;

pub const SEE_MASK_INVOKEIDLIST: u32 = 0x0000_000C;
pub const SEE_MASK_NOCLOSEPROCESS: u32 = 0x0000_0040;

pub const IMAGE_ICON: u32 = 1;
pub const LR_LOADFROMFILE: u32 = 0x0000_0010;
pub const LR_DEFAULTSIZE: u32 = 0x0000_0040;

#[link(name = "user32")]
extern "system" {
    pub fn GetForegroundWindow() -> HWND;
    pub fn SetForegroundWindow(hwnd: HWND) -> BOOL;
    pub fn BringWindowToTop(hwnd: HWND) -> BOOL;
    pub fn EnumWindows(cb: extern "system" fn(HWND, LPARAM) -> BOOL, lparam: LPARAM) -> BOOL;
    pub fn GetWindowTextW(hwnd: HWND, buf: *mut u16, max: i32) -> i32;
    pub fn GetClassNameW(hwnd: HWND, buf: *mut u16, max: i32) -> i32;
    pub fn GetWindowThreadProcessId(hwnd: HWND, pid: *mut u32) -> u32;
    pub fn IsWindowVisible(hwnd: HWND) -> BOOL;
    pub fn IsWindowEnabled(hwnd: HWND) -> BOOL;
    pub fn IsIconic(hwnd: HWND) -> BOOL;
    pub fn IsWindow(hwnd: HWND) -> BOOL;
    pub fn ShowWindow(hwnd: HWND, cmd: i32) -> BOOL;
    pub fn AttachThreadInput(id_attach: u32, id_attach_to: u32, attach: BOOL) -> BOOL;
    pub fn GetCurrentThreadId() -> u32;
    pub fn SendMessageW(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT;
    pub fn SendMessageTimeoutW(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        flags: u32,
        timeout: u32,
        result: *mut usize,
    ) -> LRESULT;
    pub fn PostMessageW(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> BOOL;
    pub fn FindWindowW(class: *const u16, title: *const u16) -> HWND;
    pub fn RegisterClassExW(class: *const WNDCLASSEXW) -> ATOM;
    pub fn CreateWindowExW(
        exstyle: DWORD,
        class: *const u16,
        name: *const u16,
        style: DWORD,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        parent: HWND,
        menu: isize,
        instance: HINSTANCE,
        param: *mut c_void,
    ) -> HWND;
    pub fn DestroyWindow(hwnd: HWND) -> BOOL;
    pub fn DefWindowProcW(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT;
    pub fn FindWindowExW(parent: HWND, after: HWND, class: *const u16, title: *const u16) -> HWND;
    pub fn GetWindowRect(hwnd: HWND, rect: *mut RECT) -> BOOL;
    pub fn GetParent(hwnd: HWND) -> HWND;
    pub fn GetWindow(hwnd: HWND, cmd: u32) -> HWND;
    pub fn GetTopWindow(hwnd: HWND) -> HWND;
    pub fn GetWindowLongW(hwnd: HWND, index: i32) -> isize;
    pub fn SetWindowLongW(hwnd: HWND, index: i32, value: isize) -> isize;
    pub fn SetWindowsHookExW(id_hook: i32, proc: HOOKPROC, hmod: HMODULE, thread: u32) -> HHOOK;
    pub fn UnhookWindowsHookEx(hook: HHOOK) -> BOOL;
    pub fn CallNextHookEx(hook: HHOOK, code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT;
    pub fn GetMessageW(msg: *mut MSG, hwnd: HWND, min: u32, max: u32) -> BOOL;
    pub fn PostThreadMessageW(thread: u32, msg: u32, wparam: WPARAM, lparam: LPARAM) -> BOOL;
    pub fn TranslateMessage(msg: *const MSG) -> BOOL;
    pub fn DispatchMessageW(msg: *const MSG) -> LRESULT;
    pub fn GetAsyncKeyState(vk: i32) -> i16;
    pub fn GetCursorPos(pt: *mut POINT) -> BOOL;
    pub fn WindowFromPoint(pt: POINT) -> HWND;
    pub fn GetDC(hwnd: HWND) -> HDC;
    pub fn ReleaseDC(hwnd: HWND, hdc: HDC) -> i32;
    pub fn GetPixel(hdc: HDC, x: i32, y: i32) -> u32;
    pub fn DrawIconEx(
        hdc: HDC,
        x: i32,
        y: i32,
        icon: HICON,
        cx: i32,
        cy: i32,
        istep: u32,
        brush: HBRUSH,
        flags: u32,
    ) -> BOOL;
    pub fn DestroyIcon(icon: HICON) -> BOOL;
    pub fn SetWindowPos(
        hwnd: HWND,
        after: HWND,
        x: i32,
        y: i32,
        cx: i32,
        cy: i32,
        flags: u32,
    ) -> BOOL;
    pub fn GetAncestor(hwnd: HWND, flags: u32) -> HWND;
    pub fn GetSystemMetrics(index: i32) -> i32;
    pub fn LoadImageW(
        hinst: HINSTANCE,
        name: *const u16,
        kind: u32,
        cx: i32,
        cy: i32,
        flags: u32,
    ) -> HANDLE;
    pub fn RegisterWindowMessageW(name: *const u16) -> u32;
    pub fn keybd_event(vk: u8, scan: u8, flags: u32, extra: usize);
    pub fn SystemParametersInfoW(action: u32, param: u32, data: *mut c_void, winini: u32) -> BOOL;
    pub fn GetDpiForSystem() -> u32;
    pub fn SetProcessDPIAware() -> BOOL;
    pub fn SetProcessDpiAwarenessContext(ctx: isize) -> BOOL;
}

pub type HOOKPROC = extern "system" fn(i32, WPARAM, LPARAM) -> LRESULT;

#[link(name = "shell32")]
extern "system" {
    pub fn SHGetFileInfoW(
        path: *const u16,
        attrs: u32,
        info: *mut SHFILEINFOW,
        cb: u32,
        flags: u32,
    ) -> usize;
    pub fn ShellExecuteW(
        hwnd: HWND,
        verb: *const u16,
        file: *const u16,
        params: *const u16,
        dir: *const u16,
        show: i32,
    ) -> HINSTANCE;
    pub fn ShellExecuteExW(info: *mut SHELLEXECUTEINFOW) -> BOOL;
    pub fn ILCreateFromPathW(path: *const u16) -> *mut c_void;
    pub fn SHOpenFolderAndSelectItems(
        pidl: *const c_void,
        count: u32,
        items: *const *const c_void,
        flags: u32,
    ) -> i32;
    pub fn ILFree(pidl: *mut c_void);
    pub fn ExtractIconExW(
        file: *const u16,
        index: i32,
        large: *mut HICON,
        small: *mut HICON,
        count: u32,
    ) -> u32;
}

#[link(name = "gdi32")]
extern "system" {
    pub fn CreateCompatibleDC(hdc: HDC) -> HDC;
    pub fn CreateDIBSection(
        hdc: HDC,
        bmi: *const BITMAPINFO,
        usage: u32,
        bits: *mut *mut c_void,
        section: HANDLE,
        offset: u32,
    ) -> HBITMAP;
    pub fn SelectObject(hdc: HDC, obj: HGDIOBJ) -> HGDIOBJ;
    pub fn DeleteObject(obj: HGDIOBJ) -> BOOL;
    pub fn DeleteDC(hdc: HDC) -> BOOL;
    pub fn GetObjectW(obj: HGDIOBJ, size: i32, out: *mut c_void) -> i32;
}

#[link(name = "kernel32")]
extern "system" {
    pub fn GetModuleHandleW(name: *const u16) -> HMODULE;
    pub fn GetCurrentProcess() -> HANDLE;
    pub fn OpenProcess(access: u32, inherit: BOOL, pid: u32) -> HANDLE;
    pub fn QueryFullProcessImageNameW(h: HANDLE, flags: u32, buf: *mut u16, size: *mut u32)
        -> BOOL;
    pub fn CloseHandle(h: HANDLE) -> BOOL;
    pub fn GetLastError() -> u32;
    pub fn WaitForSingleObject(h: HANDLE, ms: u32) -> u32;
    pub fn GetExitCodeProcess(h: HANDLE, code: *mut u32) -> BOOL;
    pub fn CreateMutexW(attrs: *mut c_void, initial_owner: BOOL, name: *const u16) -> HANDLE;
    pub fn GlobalAlloc(flags: u32, bytes: usize) -> *mut c_void;
    pub fn GlobalLock(mem: *mut c_void) -> *mut c_void;
    pub fn GlobalUnlock(mem: *mut c_void) -> BOOL;
    pub fn GlobalFree(mem: *mut c_void) -> *mut c_void;
    pub fn VirtualAllocEx(
        process: HANDLE,
        addr: *mut c_void,
        size: usize,
        kind: u32,
        protect: u32,
    ) -> *mut c_void;
    pub fn VirtualFreeEx(process: HANDLE, addr: *mut c_void, size: usize, kind: u32) -> BOOL;
    pub fn ReadProcessMemory(
        process: HANDLE,
        addr: *const c_void,
        buf: *mut c_void,
        size: usize,
        read: *mut usize,
    ) -> BOOL;
    pub fn WriteProcessMemory(
        process: HANDLE,
        addr: *mut c_void,
        buf: *const c_void,
        size: usize,
        written: *mut usize,
    ) -> BOOL;
}

#[link(name = "dwmapi")]
extern "system" {
    pub fn DwmSetWindowAttribute(hwnd: HWND, attr: u32, value: *const c_void, size: u32) -> i32;
}

pub mod icon;
pub mod monitor;
pub mod reg;
pub mod shell;
pub mod shortcut;
pub mod tree;
pub mod window;

pub fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

pub fn from_wide(buf: &[u16]) -> String {
    let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..end])
}

pub fn hwnd_string(hwnd: HWND) -> String {
    let mut buf = [0u16; 512];
    let len = unsafe { GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
    if len <= 0 {
        return String::new();
    }
    from_wide(&buf[..len as usize])
}

pub fn class_name(hwnd: HWND) -> String {
    let mut buf = [0u16; 256];
    let len = unsafe { GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
    if len <= 0 {
        return String::new();
    }
    from_wide(&buf[..len as usize])
}

/// Primary monitor work area in **physical** pixels (taskbar excluded).
pub fn work_area_physical() -> (f64, f64) {
    const SPI_GETWORKAREA: u32 = 0x0030;
    unsafe {
        let mut r: RECT = std::mem::zeroed();
        let ok = SystemParametersInfoW(SPI_GETWORKAREA, 0, &mut r as *mut RECT as *mut c_void, 0);
        if ok == 0 {
            return (1280.0, 800.0);
        }
        ((r.right - r.left) as f64, (r.bottom - r.top) as f64)
    }
}

/// Primary monitor work area in **logical** pixels (taskbar excluded).
///
/// Windows silently shrinks a window that does not fit the work area, but the
/// webview keeps the size it was created with — the content then overflows and
/// its right edge (buttons, toggles) is clipped. Callers must clamp their
/// requested logical size to this box *before* creating the window.
pub fn work_area_logical() -> (f64, f64) {
    let (w, h) = work_area_physical();
    let dpi = unsafe { GetDpiForSystem() }.max(96) as f64 / 96.0;
    (w / dpi, h / dpi)
}

/// Opt the process into per-monitor-v2 DPI awareness.
///
/// The generated executable carries no `dpiAware` entry in its manifest, so
/// Windows starts it as DPI **unaware**: every window coordinate is virtualised
/// and the whole window is bitmap-stretched by the monitor scale. On a 175%
/// display a 1040x720 request became a 1820x1260 *physical* window that the
/// compositor then blew up to 3185x2205 — larger than the screen, blurry, and
/// with the right edge of every settings row pushed off the display.
///
/// This must run before the first window is created; `main` calls it before
/// Tauri starts. Returns the level that took effect, for the log.
pub fn become_dpi_aware() -> &'static str {
    // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 is the pseudo-handle -4.
    const PER_MONITOR_AWARE_V2: isize = -4;
    unsafe {
        if SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2) != 0 {
            return "per-monitor-v2";
        }
        // Older builds (pre-1703) do not know the context API.
        if SetProcessDPIAware() != 0 {
            return "system";
        }
    }
    // Already aware: a manifest or an earlier call won the race.
    "unchanged"
}

// ---------------- elevation ----------------

#[repr(C)]
struct TOKEN_ELEVATION {
    token_is_elevated: u32,
}

#[link(name = "advapi32")]
extern "system" {
    fn OpenProcessToken(process: HANDLE, access: u32, token: *mut HANDLE) -> BOOL;
    fn GetTokenInformation(
        token: HANDLE,
        class: u32,
        info: *mut c_void,
        len: u32,
        ret_len: *mut u32,
    ) -> BOOL;
}

/// Whether this process is running with an elevated (administrator) token.
///
/// `IsUserAnAdmin` is deprecated and answers a different question (is the
/// account an administrator), so the token itself is asked instead: with UAC
/// on, an administrator's normal process carries a *filtered* token and only
/// the elevated one reports `TokenIsElevated`.
pub fn is_elevated() -> bool {
    const TOKEN_QUERY: u32 = 0x0008;
    const TOKEN_ELEVATION_CLASS: u32 = 20; // TOKEN_INFORMATION_CLASS::TokenElevation
    unsafe {
        let mut token: HANDLE = 0;
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return false;
        }
        let mut info = TOKEN_ELEVATION {
            token_is_elevated: 0,
        };
        let mut ret: u32 = 0;
        let ok = GetTokenInformation(
            token,
            TOKEN_ELEVATION_CLASS,
            &mut info as *mut TOKEN_ELEVATION as *mut c_void,
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut ret,
        );
        CloseHandle(token);
        ok != 0 && info.token_is_elevated != 0
    }
}

/// Raise a window to the top of the *normal* z-order band without giving it
/// focus and without making it topmost.
///
/// The Quick Switch box must live on the same level as the file dialog it is
/// attached to: visible right above the dialog, but still covered by any other
/// window the user switches to. `always_on_top` gave it its own band and made
/// it float over everything, which is exactly what the user complained about.
pub fn raise_no_activate(hwnd: HWND) {
    const HWND_TOP: HWND = 0;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOACTIVATE: u32 = 0x0010;
    unsafe {
        SetWindowPos(
            hwnd,
            HWND_TOP,
            0,
            0,
            0,
            0,
            SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE,
        );
    }
}

/// Put `child` in (or take it out of) the topmost band.
///
/// Idempotent by construction: the current bit is read from the window, so a
/// call that asks for the state the window is already in issues nothing at all.
/// This is the single writer for `WS_EX_TOPMOST` — `ui::set_topmost`, and the
/// "dialog closed" path all come through here, which is what keeps the bit from
/// being cached in a second place and drifting. `keep_above` uses it only to
/// clear the bit: Quick Switch never lives in the topmost band.
///
/// Returns whether the bit actually changed — read back from the window, not
/// inferred from the request.
///
/// The read-back is the whole point. `SetWindowPos(HWND_TOPMOST)` on this box
/// reports success (`TRUE`, `GetLastError` clear) and leaves `WS_EX_TOPMOST`
/// unset: every other window of this process takes the bit, so it is this window
/// that refuses it. A caller that trusted the return value built a repair loop
/// out of a request that cannot take — 395 identical log lines a minute, and a
/// flicker to match.
pub fn set_topmost(child: HWND, on: bool) -> bool {
    const HWND_TOPMOST: HWND = -1;
    const HWND_NOTOPMOST: HWND = -2;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOACTIVATE: u32 = 0x0010;

    let before = is_topmost(child);
    if on == before {
        return false;
    }
    unsafe {
        SetWindowPos(
            child,
            if on { HWND_TOPMOST } else { HWND_NOTOPMOST },
            0,
            0,
            0,
            0,
            SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE,
        );
    }
    is_topmost(child) != before
}

/// Is the window in the topmost band? Read from the window, never cached.
pub fn is_topmost(hwnd: HWND) -> bool {
    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_TOPMOST: isize = 0x8;
    let ex = unsafe { GetWindowLongW(hwnd, GWL_EXSTYLE) };
    ex & WS_EX_TOPMOST != 0
}

/// Drop the topmost band, unconditionally and without a round trip to the UI
/// thread. Kept for the paths that just closed a dialog and do not care
/// whether the bit was set.
pub fn clear_topmost(hwnd: HWND) {
    set_topmost(hwnd, false);
}

/// Remove the caption frame the window manager still paints around a
/// `decorations(false)` window, and tell DWM not to border or round it.
///
/// tao clears the non-client area but leaves `WS_CAPTION` in the window style,
/// and Win 11 draws a 1 px border around any *captioned* top-level window. On a
/// translucent window whose content is a rounded card with a margin, that line
/// shows up as a thin rectangle around the box, drawn over whatever is
/// underneath — the "QS 会在对话框上画一个边框" report, measured on the live
/// window as `GWL_STYLE=0x14cf0000` (caption + thick frame on a window created
/// with `decorations(false)`).
///
/// `WS_THICKFRAME` is deliberately kept: it is what makes the resize borders
/// hit-testable, which the box still needs.
///
/// Idempotent: a style that is already clean issues nothing at all, so this can
/// be called on every show without repainting the window.
pub fn clean_window_frame(hwnd: HWND) {
    const GWL_STYLE: i32 = -16;
    const WS_CAPTION: isize = 0x00C0_0000;
    const WS_SYSMENU: isize = 0x0008_0000;
    const WS_MINIMIZEBOX: isize = 0x0002_0000;
    const WS_MAXIMIZEBOX: isize = 0x0001_0000;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_FRAMECHANGED: u32 = 0x0020;

    // `DWMWA_BORDER_COLOR` = 34, `DWMWA_COLOR_NONE` = 0xFFFFFFFE.
    const DWMWA_BORDER_COLOR: u32 = 34;
    const DWMWA_COLOR_NONE: i32 = -2;
    // `DWMWA_WINDOW_CORNER_PREFERENCE` = 33, `DWMWCP_DONOTROUND` = 1. The card
    // draws its own radius from the stylesheet; a second radius from DWM would
    // clip it at a different value and show the window's corners poking out.
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWCP_DONOTROUND: i32 = 1;

    unsafe {
        let color = DWMWA_COLOR_NONE;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            &color as *const i32 as *const c_void,
            4,
        );
        let corner = DWMWCP_DONOTROUND;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corner as *const i32 as *const c_void,
            4,
        );

        let style = GetWindowLongW(hwnd, GWL_STYLE);
        let want = style & !(WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX);
        if want == style {
            return;
        }
        SetWindowLongW(hwnd, GWL_STYLE, want);
        SetWindowPos(
            hwnd,
            0,
            0,
            0,
            0,
            0,
            SWP_NOSIZE | SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
    }
}

/// Is `hwnd` the window a click somewhere inside it would actually reach?
///
/// `IsWindowVisible` answers "not hidden", not "not covered": a box whose dialog
/// sits behind another application's window still reports true, and the global
/// hotkey then *closed* a box the user was trying to bring back ("用热键会把 QS
/// 关掉"). Asking what a click at a few interior points would hit is the same
/// question the user is answering with their eyes.
///
/// Any hit counts: a box that is half covered is still a box the user can see
/// and use, and a false negative here turns a close into a raise.
pub fn window_is_front(hwnd: HWND) -> bool {
    let Some((x, y, w, h)) = window_rect(hwnd) else {
        return false;
    };
    if w < 8 || h < 8 {
        return false;
    }
    let (w, h) = (w as i32, h as i32);
    // Sample inside the card, away from the rounded corners and from the 1 px
    // frame: a point on the very edge may legitimately land on the resize
    // border's own window.
    let points = [
        (x + w / 2, y + h / 2),
        (x + w / 4, y + h / 3),
        (x + w / 2, y + h / 4),
        (x + w * 3 / 4, y + h / 2),
    ];
    points.iter().any(|(px, py)| {
        let hit = unsafe { WindowFromPoint(POINT { x: *px, y: *py }) };
        if hit == 0 {
            return false;
        }
        hit == hwnd || unsafe { GetAncestor(hit, GA_ROOT) } == hwnd
    })
}

/// Keep `child` on the same z-order level as `anchor`, sitting directly above it.
///
/// The Quick Switch box is a top-level window glued to a dialog we do not own,
/// so "same level" has to be maintained by hand. Two things must hold:
///
/// 1. the box lives in the dialog's band — the plain band for a plain dialog;
/// 2. the box sits directly above the dialog, with nothing but invisible helpers
///    in between.
///
/// (2) is a *local* relation, and that is what makes it stable: if the user
/// activates another app, that app rises above the pair and the box is still the
/// next window above its dialog. The pair stays glued while being covered
/// together. What used to break it is the band: leaving the topmost band with
/// `HWND_NOTOPMOST` parks the window at the *top* of the normal band, i.e. above
/// the very app the user just switched to, so the box hung in the air with its
/// dialog (and that app) stacked underneath it — measured: after the switch the
/// box is still above an untouched window. That is the "QS and the dialog are
/// not on the same level, another window shows up between them" report.
///
/// Direction is easy to get backwards: `SetWindowPos`'s `hWndInsertAfter` names
/// the window that ends up *above* the moved one (measured: passing the dialog
/// drops the box behind it), so "put the box above the dialog" means passing the
/// window currently above the *dialog*.
///
/// Idempotent by construction: the current order is read first, so a tick that
/// finds the pair already glued issues no `SetWindowPos` at all. That matters —
/// this is a translucent layered window and every placement repaints it, which
/// is exactly the 1.3.14 storm.
///
/// Returns whether the z-order changed at all.
pub fn keep_above(child: HWND, anchor: HWND) -> bool {
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_NOOWNERZORDER: u32 = 0x0200;
    const HWND_TOPMOST: HWND = -1;

    // The box takes the dialog's band, never one of its own: an Explorer dialog is
    // a plain window, so the box is plain too, and it only joins the topmost band
    // if the dialog it is glued to is already there.
    let anchor_topmost = is_topmost(anchor);
    let changed = set_topmost(child, anchor_topmost);

    // Nothing to do when the box is already the window the user sees at its own
    // rectangle: a placement here would be a full repaint of a translucent
    // window for a relation that already holds. This is also what keeps the slot
    // walk below from ever seeing this process's IME helper as a violation.
    if window_is_front(child) {
        return changed;
    }
    if sits_right_above(child, anchor) {
        return changed;
    }
    // Insert below whatever sits above the anchor. Two band edges need care: with
    // no neighbour at all the anchor is the highest window of its band, so the box
    // goes on top of that band (or of the topmost band, if the dialog is there);
    // and a topmost neighbour must not be used for a plain dialog, because
    // inserting below it would drag the box into the topmost band and the next
    // tick would drag it back out — a 150 ms fight.
    let above = unsafe { GetWindow(anchor, GW_HWNDPREV) };
    let neighbour = if above != 0 {
        Some((above, is_topmost(above)))
    } else {
        None
    };
    let after = insert_after(anchor_topmost, neighbour);
    // `SWP_NOREDRAW | SWP_NOCOPYBITS` on purpose: the re-place exists to change
    // the *order*, not the pixels. Without them Windows invalidates the whole
    // window and repaints a translucent WebView surface — measured on this
    // machine as the visible blink every time a click raised the dialog over the
    // box, i.e. once per click. The content is unchanged, and DWM still has its
    // surface, so skipping the repaint is safe as well as invisible.
    const SWP_NOREDRAW: u32 = 0x0008;
    const SWP_NOCOPYBITS: u32 = 0x0100;
    unsafe {
        SetWindowPos(
            child,
            after,
            0,
            0,
            0,
            0,
            SWP_NOSIZE
                | SWP_NOMOVE
                | SWP_NOACTIVATE
                | SWP_NOOWNERZORDER
                | SWP_NOREDRAW
                | SWP_NOCOPYBITS,
        );
    }
    true
}

/// Move and resize a window from another thread, *synchronously*.
///
/// `tao` sends every move with `SWP_ASYNCWINDOWPOS`, which queues the request on
/// the window's own thread: while the dialog is being dragged the box then
/// trails by however many frames the webview thread is behind, because each tick
/// adds another queued position instead of applying it. Verified in
/// `tao-0.38.0/src/platform_impl/windows/window.rs::set_outer_position`. The same
/// call without the async flag is applied before it returns, so the box moves on
/// the tick that measured the dialog.
///
/// Position and size go in one call: they are read from the same dialog rect, and
/// splitting them is what let a resized box sit at the old position for a frame.
pub fn set_bounds(hwnd: HWND, x: i32, y: i32, w: u32, h: u32) -> bool {
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    let ok = unsafe {
        SetWindowPos(
            hwnd,
            0,
            x,
            y,
            w as i32,
            h as i32,
            SWP_NOZORDER | SWP_NOACTIVATE,
        )
    };
    ok != 0
}

/// Which handle to pass as `hWndInsertAfter` when re-placing the box, given the
/// anchor's band and the window currently sitting above the anchor.
///
/// Split out as a pure function on purpose: the band edges are what turn a
/// one-off placement into a 150 ms fight when they are wrong, and that is worth
/// asserting in tests rather than re-learning on a live desktop.
fn insert_after(anchor_topmost: bool, neighbour: Option<(HWND, bool)>) -> HWND {
    const HWND_TOPMOST: HWND = -1;
    const HWND_TOP: HWND = 0;
    match neighbour {
        // The neighbour is above the anchor, so inserting below it puts the box
        // directly above the anchor — in whatever band that neighbour lives.
        Some((h, _)) if anchor_topmost => h,
        Some((h, false)) => h,
        // Neighbour is topmost but the dialog is not: inserting below it would
        // drag the box into the topmost band and the next tick would pull it out
        // again. The top of the plain band is the same slot.
        Some((_, true)) => HWND_TOP,
        None if anchor_topmost => HWND_TOPMOST,
        None => HWND_TOP,
    }
}

/// `GW_HWNDPREV` — the window immediately *above* the given one in z-order.
const GW_HWNDPREV: u32 = 3;

/// A window's current screen rectangle as `(x, y, width, height)`.
///
/// The follower compares this against the geometry it computed instead of
/// trusting its own last request. Two things follow: a tick that finds the
/// window already in place issues no `SetWindowPos` at all, and anything else
/// that moved the window (the launcher handing it back, a settings change,
/// Windows itself) is corrected on the next tick instead of being invisible to
/// the loop until the dialog happens to move.
pub fn window_rect(hwnd: HWND) -> Option<(i32, i32, u32, u32)> {
    let mut r = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    if unsafe { GetWindowRect(hwnd, &mut r) } == 0 {
        return None;
    }
    let w = (r.right - r.left).max(0) as u32;
    let h = (r.bottom - r.top).max(0) as u32;
    Some((r.left, r.top, w, h))
}

/// Whether the box is already where the user needs it: unobstructed at its own
/// rectangle, or (failing that) sitting in the slot directly above the dialog.
///
/// Split from `keep_above` so the caller can wait for a violation to persist
/// before acting on it. A translucent window repaints on every placement, so a
/// relation that reads wrong for a single frame must not turn into a placement.
///
/// The *first* test is a hit test, not a slot count, and that ordering is the
/// fix for the storm measured on Illustrator's `#32770`: the slot walk counted
/// any *visible* window parked between the box and the dialog — including this
/// very process's IME helper window (`Default IME`, `WS_VISIBLE`, re-created
/// around every focus change) — as a violation. The box was on top and usable,
/// the walk still said "broken", and the repair re-placed the translucent window
/// seven times a second for seven minutes. "A click at the box's centre lands on
/// the box" is the question the user is actually asking; helper windows cannot
/// make it false.
///
/// A box that has been lifted into the topmost band while its dialog stays in
/// the plain band also counts as correct: nothing the dialog can do reaches above
/// it.
pub fn qs_z_ok(child: HWND, anchor: HWND) -> bool {
    if window_is_front(child) {
        return true;
    }
    if is_topmost(child) && !is_topmost(anchor) {
        return true;
    }
    is_topmost(child) == is_topmost(anchor) && sits_right_above(child, anchor)
}

/// Carry out [`keep_above`] and report whether the order actually reads correct
/// afterwards — not merely whether a `SetWindowPos` was issued.
///
/// `keep_above` cannot know: it returns as soon as the call has been made, and
/// `SetWindowPos` fails silently in several ordinary situations (a topmost
/// neighbour forces the plain band, a window with the same owner refuses to be
/// rearranged, the target was destroyed between the read and the write). A
/// caller that treats "I asked" as "it happened" then retries the same placement
/// on every tick. On a translucent layered window every placement is a full
/// repaint, so that retry loop is a visible flicker at the check rate — the
/// 7.2 Hz "the box keeps blinking" report of 2026-12-09, 6519 identical log
/// lines and no way to tell from them *why* it never took.
pub fn keep_above_verified(child: HWND, anchor: HWND) -> bool {
    keep_above(child, anchor);
    qs_z_ok(child, anchor)
}

/// What actually sits between `child` and `anchor` right now, as
/// `class[:hidden]` joined by `>`. Empty when they are adjacent.
///
/// Only called when a repair failed to stick: the answer is the difference
/// between "the placement was refused" and "another window legitimately owns
/// that slot", and it is the one thing the old log line never recorded — 6519
/// "re-attached" entries with no measurement of what they were fighting.
pub fn z_gap(child: HWND, anchor: HWND) -> String {
    let mut parts: Vec<String> = Vec::new();
    let mut cur = anchor;
    for _ in 0..8 {
        cur = unsafe { GetWindow(cur, GW_HWNDPREV) };
        if cur == 0 || cur == child {
            break;
        }
        let visible = unsafe { IsWindowVisible(cur) } != 0;
        let class = crate::win::class_name(cur);
        parts.push(if visible {
            format!("{class}({cur:#x})")
        } else {
            format!("{class}({cur:#x},hidden)")
        });
    }
    parts.join(" > ")
}

/// Is the first *visible* window above `anchor` the `child`?
///
/// Invisible helper windows (IME, tooltip owners, the dialog's own hidden
/// siblings) are routinely parked in the gap, so a plain neighbour comparison
/// would report a broken order that the user cannot see and re-place the box on
/// every tick. Walking a bounded number of slots and skipping hidden windows
/// measures what is actually on screen.
fn sits_right_above(child: HWND, anchor: HWND) -> bool {
    let mut cur = anchor;
    for _ in 0..12 {
        cur = unsafe { GetWindow(cur, GW_HWNDPREV) };
        if cur == 0 {
            return false;
        }
        if cur == child {
            return true;
        }
        if unsafe { IsWindowVisible(cur) } != 0 {
            return false;
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::insert_after;

    const HWND_TOP: isize = 0;
    const HWND_TOPMOST: isize = -1;

    #[test]
    fn plain_dialog_inserts_below_the_window_above_it() {
        assert_eq!(insert_after(false, Some((42, false))), 42);
    }

    #[test]
    fn plain_dialog_never_inserts_below_a_topmost_neighbour() {
        // The 150 ms fight: under a topmost window the box would join the topmost
        // band, the next tick would clear the bit, and the two would trade places
        // forever on a translucent window.
        assert_eq!(insert_after(false, Some((42, true))), HWND_TOP);
    }

    #[test]
    fn topmost_dialog_keeps_the_box_in_its_band() {
        assert_eq!(insert_after(true, Some((42, true))), 42);
        assert_eq!(insert_after(true, Some((42, false))), 42);
        assert_eq!(insert_after(true, None), HWND_TOPMOST);
    }

    #[test]
    fn without_a_neighbour_the_box_takes_the_top_of_the_anchor_band() {
        assert_eq!(insert_after(false, None), HWND_TOP);
    }
}
