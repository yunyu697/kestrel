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
use std::sync::Mutex;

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
    /// Client rect, in client coordinates (origin always 0,0). Compared against
    /// [`GetWindowRect`] through [`ClientToScreen`] it is the only trustworthy
    /// answer to "does this window have a title bar *right now*" — style bits
    /// lie, because whoever last wrote `WS_CAPTION` may not have asked for a
    /// frame recompute.
    pub fn GetClientRect(hwnd: HWND, rect: *mut RECT) -> BOOL;
    pub fn ClientToScreen(hwnd: HWND, point: *mut POINT) -> BOOL;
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
    /// Repaint the frame and the client without waiting for the next paint
    /// cycle. `RDW_FRAME` is the part that matters here: it is the only flag
    /// that makes DWM throw away what it has already composed into the window's
    /// surface along the window rectangle — the 1 px rim, and the caption below.
    pub fn RedrawWindow(hwnd: HWND, rect: *const RECT, region: isize, flags: u32) -> BOOL;
    pub fn InvalidateRect(hwnd: HWND, rect: *const RECT, erase: BOOL) -> BOOL;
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
    pub fn DwmGetWindowAttribute(hwnd: HWND, attr: u32, value: *mut c_void, size: u32) -> i32;
}

/// A window-procedure chain entry, `SUBCLASSPROC` from commctrl.h.
pub type SUBCLASSPROC = extern "system" fn(HWND, u32, WPARAM, LPARAM, usize, usize) -> LRESULT;

// Subclassing, i.e. putting our own proc in front of the window's own.
//
// This is the load-bearing piece of [`install_card_subclass`]: unlike a
// `SetWindowLongW(GWLP_WNDPROC)` swap it chains cleanly with tao's proc and
// uninstalls itself when the window dies, and the commctrl implementation
// keeps one entry per `(hwnd, id)`, so installing twice is a no-op.
#[link(name = "comctl32")]
extern "system" {
    fn SetWindowSubclass(hwnd: HWND, proc: SUBCLASSPROC, id: usize, ref_data: usize) -> BOOL;
    fn DefSubclassProc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT;
}

/// Classic window procedure, for the swap that `SetWindowSubclass` could not do.
pub type WNDPROC = extern "system" fn(HWND, u32, WPARAM, LPARAM) -> LRESULT;

// `GWLP_WNDPROC`, and the two calls around a plain proc swap. Needed because
// `SetWindowSubclass` refuses some windows outright — measured: `FAILED` for
// the settings window (built on a worker thread, `0x70bea`) on every retry,
// which is exactly the window whose caption came back. The settings window was
// created before common controls were initialised on that thread, and
// commctrl's subclassing has no time for that. A `GWLP_WNDPROC` swap has no
// such prerequisite: it is the mechanism tao itself uses.
#[link(name = "user32")]
extern "system" {
    fn SetWindowLongPtrW(hwnd: HWND, index: i32, value: isize) -> isize;
    fn CallWindowProcW(
        prev: isize,
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT;
}

pub mod dialogs;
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
/// This is the single writer for `WS_EX_TOPMOST` — `ui::set_topmost`, the
/// "dialog closed" path and the box's pin all come through here, which is what
/// keeps the bit from being cached in a second place and drifting.
///
/// Returns whether the bit actually changed — read back from the window, not
/// inferred from the request.
///
/// The read-back still matters (a window can refuse a band change), but the
/// 1.5.8 conclusion "this window cannot be topmost" was wrong: the bit was
/// being cleared by this crate's own follower, which called
/// `set_topmost(box, false)` on every tick because the box was deliberately
/// kept out of the topmost band. Measured with the follower out of the way:
/// the bit holds for as long as it is watched (936 ms at 5 ms resolution).
/// Never conclude "the API refuses" from a probe that runs while our own loop
/// is undoing it.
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

/// Window style bits a frameless translucent card must never carry.
///
/// `WS_CAPTION` (`0x00C0_0000`) is what tao keeps on a `decorations(false)`
/// window and what Win 11 draws a 1 px border around. `WS_THICKFRAME`
/// (`0x0004_0000`) is what keeps the size border and its raised edge — the right
/// angle the user sees poking out around the rounded card, and the rectangle
/// that reads as "QS drew a frame over the dialog". `WS_SYSMENU` and the two box
/// bits travel with the caption.
const STRIP_STYLE: isize = 0x00C0_0000 | 0x0004_0000 | 0x0008_0000 | 0x0002_0000 | 0x0001_0000;

/// The extended bits that draw an outer edge: raised edge, client edge, modal
/// frame. Measured on the live box as part of `WS_EX=0x00040118` — the `0x100`
/// in there is `WS_EX_WINDOWEDGE`, which a `decorations(false)` window has no
/// business keeping.
const STRIP_EXSTYLE: isize = 0x0000_0001 | 0x0000_0100 | 0x0000_0200;

/// `GWLP_WNDPROC` — the index that swaps a window's procedure in place.
const GWLP_WNDPROC: i32 = -4;

/// Remove every frame the window manager still paints around a
/// `decorations(false)` window, and set the corner policy DWM should use.
///
/// tao clears the non-client area but leaves `WS_CAPTION` and `WS_THICKFRAME` in
/// the window style, plus `WS_EX_WINDOWEDGE` in the extended style. On a
/// translucent window whose content is a rounded card those produce a thin
/// rectangle around the box — `GWL_STYLE=0x14cf0000` for the caption variant,
/// `0x14040000` once only the caption was stripped. The user's report named both
/// halves: "QS 会在对话框上画一个边框" (the rectangle drawn over the dialog) and
/// "圆角外还显示了一个直角" (the right angle poking out around the rounded card).
/// `WS_THICKFRAME` is what the second one is: DWM keeps drawing the size border
/// and its edge for a thick-framed window even when the caption is gone.
///
/// The box does not need the size border: its geometry is computed from the
/// dialog on every tick (`monitor::compute_qs_geometry`), nothing resizes it by
/// hand, and a frameless launcher has no edge to grab. So unlike the 1.5.8
/// version of this function, `WS_THICKFRAME` goes too.
///
/// Strictly idempotent: a style that is already clean issues *no* call at all —
/// not even a DWM attribute write. That matters more than it looks. The
/// follower calls this every `PIN_CHECK_MS`, and until 1.5.10 the two
/// `DwmSetWindowAttribute` writes sat *before* the early return, so DWM was
/// asked to re-evaluate the frame twice a second for as long as a file dialog
/// was open. A frame re-evaluation is exactly when DWM paints the rectangle
/// around the window, so the box spent its life flashing a thin accent-tinted
/// square around the rounded card — "圆角外还显示了一个直角", "对话框上多一条边框",
/// and, at 2 Hz, one of the "闪" reports.
///
/// `DWMWA_BORDER_COLOR` is set to `DWMWA_COLOR_NONE`, once, in the same write
/// as the corner policy. The first 1.5.10 build dropped that write on the theory
/// that a window with no frame bits left has nothing for DWM to colour. The live
/// box proved otherwise: DWM still drew its own border along the clipped
/// silhouette — 1 logical px, so 2 physical px at 200% — and against the dark
/// backdrop that is a hard dark rim on every straight edge (`3f3f3f`) where the
/// card's own `--line` hairline should be. Measured on the same window, only the
/// attribute changed: straight edge `3f3f3f 3f3f3f fdfdfd` → `e8e8e9 e8e8e9
/// fdfdfd`, and the corner antialias `171717 ×4 494a4b eaeaeb ffffff`.
///
/// `round` picks the corner policy, and it is not cosmetic. Measured on this
/// machine with the box over Illustrator's canvas (corner pixel, top-left):
///
/// * `DWMWCP_DONOTROUND` — `b3ceeb` for the first five pixels, i.e. DWM fills
///   the window's whole square with its own tinted surface, and the card's
///   rounded corner sits on top of it. That tinted square is exactly the "直角
///   outside the rounded corner" the user kept reporting; no amount of window
///   style stripping removes it.
/// * `DWMWCP_ROUND` — `191919` (the canvas behind) then a clean antialiased
///   transition into the card. Nothing is painted outside the card.
///
/// So a window whose content is already a rounded card must ask DWM to round the
/// window too, and the two radii have to agree: DWM rounds at 8 logical px, which
/// is also what the tight styles use. When the design asks for a bigger radius
/// (`apple` 14, `material` 20) the system clip would cut a flat chord across the
/// card's arc, so those keep `DONOTROUND` and shape the silhouette themselves.
///
/// There is a third case: a window whose rect is deliberately *bigger* than its
/// content. The launcher is that window — `.shell` reserves 18 / 22 / 30 px of
/// transparent margin for the card's CSS shadow. `ROUND` there does not clip
/// anything (the card is already inside), but DWM still paints the soft halo it
/// puts around a rounded window, and that halo falls in the empty margin where
/// nothing occludes it: over a light backdrop it reads as a translucent panel
/// wrapped around the card. Measured across the left edge, launcher shown vs
/// hidden over a white dialog — hidden `#f9f9f9` flat; shown `#f5f5f5 → #cdcdcd`
/// over the 85 physical px outside the rect, then a 35-level jump to `#f6f6f7`
/// one pixel inside. Flipping this one attribute to `DONOTROUND` left both sides
/// at the untouched backdrop, with only the card's own CSS shadow remaining. A
/// window that insets its content therefore passes `false`.
pub fn clean_window_frame(hwnd: HWND, round: bool) {
    const GWL_STYLE: i32 = -16;
    const GWL_EXSTYLE: i32 = -20;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_FRAMECHANGED: u32 = 0x0020;

    // Before anything else, and even on the already-clean early return: the
    // strip below is a snapshot of one instant, the subclass is what holds for
    // the window's whole life.
    install_card_subclass(hwnd);

    // `DWMWA_WINDOW_CORNER_PREFERENCE` = 33, `DWMWCP_DONOTROUND` = 1,
    // `DWMWCP_ROUND` = 2.
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWCP_DONOTROUND: i32 = 1;
    const DWMWCP_ROUND: i32 = 2;

    // `(hwnd, 1 = round / 0 = square)` of the last policy actually written, so a
    // window that is already correct costs a mutex read and nothing else. A
    // poisoned lock still holds a usable number: recover instead of panicking on
    // the UI thread.
    fn applied() -> std::sync::MutexGuard<'static, (HWND, i8)> {
        static APPLIED: Mutex<(HWND, i8)> = Mutex::new((0, -1));
        match APPLIED.lock() {
            Ok(g) => g,
            Err(p) => p.into_inner(),
        }
    }

    let want_policy: i8 = i8::from(round);
    let already = *applied() == (hwnd, want_policy);

    unsafe {
        let style = GetWindowLongW(hwnd, GWL_STYLE);
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
        let want = style & !STRIP_STYLE;
        let want_ex = ex & !STRIP_EXSTYLE;
        if want == style && want_ex == ex && already {
            return;
        }
        if want != style {
            SetWindowLongW(hwnd, GWL_STYLE, want);
        }
        if want_ex != ex {
            SetWindowLongW(hwnd, GWL_EXSTYLE, want_ex);
        }

        // Same moment as the strip, and only here: the frame is about to be
        // recomputed anyway, so the attribute write costs no extra repaint.
        let corner = if round {
            DWMWCP_ROUND
        } else {
            DWMWCP_DONOTROUND
        };
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corner as *const i32 as *const c_void,
            4,
        );

        // `DWMWA_BORDER_COLOR` = 34, `DWMWA_COLOR_NONE` = 0xFFFF_FFFE. Without
        // it DWM draws its own 1 px border along the clipped silhouette, which
        // over a dark backdrop is a dark rim on every straight edge.
        const DWMWA_BORDER_COLOR: u32 = 34;
        const DWMWA_COLOR_NONE: i32 = -2;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            &DWMWA_COLOR_NONE as *const i32 as *const c_void,
            4,
        );

        // `DWMWA_CAPTION_COLOR` = 35, `DWMWA_TEXT_COLOR` = 36, both to
        // `DWMWA_COLOR_NONE` (-2): on Windows 11 these are the two knobs the
        // shell hands out for a caption's fill and its title text. Set to NONE,
        // a caption DWM composes for this window has no fill and no text, i.e.
        // the white band with the window title in it cannot be drawn *whatever*
        // the style bits or the non-client area say at that moment — it is the
        // one lever that acts on the band itself instead of on the state that
        // produces it. Unknown attribute on Windows 10: the call just fails and
        // costs nothing.
        const DWMWA_CAPTION_COLOR: u32 = 35;
        const DWMWA_TEXT_COLOR: u32 = 36;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_CAPTION_COLOR,
            &DWMWA_COLOR_NONE as *const i32 as *const c_void,
            4,
        );
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_TEXT_COLOR,
            &DWMWA_COLOR_NONE as *const i32 as *const c_void,
            4,
        );

        // `DWMWA_NCRENDERING_POLICY` = 2, `DWMNCRP_DISABLED` = 1. DWM must not
        // compose the non-client area into this window at all. This is not
        // cosmetic: while the window is hidden tao puts `WS_CAPTION` back
        // (measured `0x04CF0000` on the launcher, `0x04CA0000` on settings) and
        // DWM then bakes a caption — white band plus the window title — into
        // the window's own surface. The client is transparent and the card is
        // inset, so that baked caption stays *visible* in the margin, under the
        // card, after the window is shown again: "卡片上方一条白条写着 Kestrel",
        // and on a window that moved in between, the same title twice.
        const DWMWA_NCRENDERING_POLICY: u32 = 2;
        const DWMNCRP_DISABLED: i32 = 1;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_NCRENDERING_POLICY,
            &DWMNCRP_DISABLED as *const i32 as *const c_void,
            4,
        );
        *applied() = (hwnd, want_policy);
        // `SWP_ASYNCWINDOWPOS` only for a window this thread does not own: the
        // settings window is built from a worker thread but belongs to the main
        // one, and a synchronous frame recompute from the wrong thread is what
        // wedged the app (see `redraw_frame`). Queued, the same call cannot
        // block.
        let owner = GetWindowThreadProcessId(hwnd, std::ptr::null_mut());
        let foreign = owner != 0 && owner != GetCurrentThreadId();
        const SWP_ASYNCWINDOWPOS: u32 = 0x4000;
        SetWindowPos(
            hwnd,
            0,
            0,
            0,
            0,
            0,
            SWP_NOSIZE
                | SWP_NOMOVE
                | SWP_NOZORDER
                | SWP_NOACTIVATE
                | SWP_FRAMECHANGED
                | if foreign { SWP_ASYNCWINDOWPOS } else { 0 },
        );
        // Frame recomputed is not the same as frame repainted: anything DWM
        // already baked into the surface survives `SWP_FRAMECHANGED`. Measured
        // on the settings window with the caption band on screen — the strip plus
        // an attribute write left it untouched, this call removed it.
        redraw_frame(hwnd);
    }
}

/// Throw away what DWM has already composed into a window's surface, frame
/// included, and repaint now.
///
/// The one flag that matters is `RDW_FRAME`: without it a layered window keeps
/// showing whatever it composited earlier in the area its content does not
/// cover — which for Kestrel is the whole 18–48 px margin the card's shadow
/// lives in.
///
/// Deliberately no `DwmFlush` around it. It was there to make sure the repaint
/// landed *after* the composition that baked the caption in, but `DwmFlush`
/// waits for the desktop compositor to present a frame **for this window**, and
/// a window that is hidden never presents one: called from the hide path on the
/// UI thread it blocked there for good. Measured 10:33 — one tray click
/// (`hide_launcher`, then the settings window is built on a worker thread that
/// needs the UI pump) and the whole app stopped answering: no tray, no hotkey,
/// `window 'settings' creating (attempt 1)` and nothing after it. `RDW_FRAME`
/// on its own is what cleared the band in the earlier probe, and it cannot
/// block.
pub fn redraw_frame(hwnd: HWND) {
    const RDW_INVALIDATE: u32 = 0x0001;
    const RDW_UPDATENOW: u32 = 0x0100;
    const RDW_FRAME: u32 = 0x0400;
    if hwnd == 0 {
        return;
    }
    // No `RDW_ALLCHILDREN`, deliberately. What has to be thrown away is the
    // *window's own* surface — the caption DWM composed into it, not anything
    // the webview drew. Including the children forced WebView2 to repaint its
    // whole 1560×1080 composition on every show (and four more times from
    // `repaint_after_present`), and a webview repaint starts from its default
    // background: one or two frames of white behind the card, i.e. the white
    // band the user saw blink on every open. The child repaints itself when it
    // has something new; it does not need to be pushed.
    unsafe {
        // `RDW_UPDATENOW` is a *synchronous* paint: it sends WM_NCPAINT/WM_PAINT
        // and waits for them. Sending it to a window another thread owns blocks
        // this thread until that thread pumps, and the one caller that did it —
        // `ensure_settings_window` shaping the freshly built settings window
        // from its worker thread, while the main thread was still inside the
        // `--settings` message handler — never got an answer: the settings
        // window existed, invisible, and the app looked hung ("点托盘图标打不开
        // 设置"). Queue an ordinary invalidate for a foreign window instead; the
        // owner paints it on its own next turn.
        let owner = GetWindowThreadProcessId(hwnd, std::ptr::null_mut());
        if owner != 0 && owner != GetCurrentThreadId() {
            InvalidateRect(hwnd, std::ptr::null(), 0);
            return;
        }
        RedrawWindow(
            hwnd,
            std::ptr::null(),
            0,
            RDW_INVALIDATE | RDW_UPDATENOW | RDW_FRAME,
        );
    }
}

/// How many pixels the rectangle DWM treats as a window's visible frame
/// (`DWMWA_EXTENDED_FRAME_BOUNDS`, 9) reaches above `GetWindowRect`.
///
/// Kept as a log column only — it is **not** a caption detector, which is worth
/// recording because it looks like one. A window created with `WS_CAPTION`,
/// answering `WM_NCCALCSIZE` with "client is the whole window", still reports
/// zero here (probe 12:18, `repro-caption.ps1`: `cap=0px style=0x14c80000`
/// while the caption style was set). Whatever composes the white band, it does
/// not move this rectangle, so nothing may be branched on it.
pub fn caption_px(hwnd: HWND) -> i32 {
    if hwnd == 0 {
        return 0;
    }
    let mut wr = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    let mut ext = wr;
    unsafe {
        if GetWindowRect(hwnd, &mut wr) == 0 {
            return 0;
        }
        let hr = DwmGetWindowAttribute(
            hwnd,
            9,
            &mut ext as *mut RECT as *mut c_void,
            std::mem::size_of::<RECT>() as u32,
        );
        if hr != 0 {
            return 0;
        }
    }
    // Only the top edge matters: a composed caption sits above the client rect,
    // and DWM may also grow the other three edges by its 1 px rim, which is not
    // a caption.
    (wr.top - ext.top).max(0)
}

/// Repaint the frame, densely, until the composition has settled.
///
/// The show path cleans and repaints the frame, then hands the window back to
/// tao, which writes its style once more and lets DWM compose — *after* the
/// repaint. So the caption is composed after whatever repaint the show path
/// issued, and survives it.
///
/// The old schedule (120/300/600/900 ms) was timed against the launcher's first
/// present. The settings window presents much later — it is 2096×1424 with a
/// whole second page to lay out — so on 2026-12-16 the caption landed after the
/// last repaint and stayed on screen for the rest of the window's life ("设置窗
/// 的白条一直显示"). The band is not a transient, it is *whatever the last
/// repaint left behind*, so the only schedule that cannot miss it is one that
/// keeps repainting well past the slowest first present, and a burst fast
/// enough that a caption composed late is wiped within a frame or two instead
/// of being seen.
///
/// 25 repaints in the first 500 ms, then 10 more out to 4.2 s. `RDW_FRAME` on a
/// window with no non-client area paints nothing — this is a DWM surface
/// refresh, not a repaint of the card and never of the webview.
pub fn repaint_after_present(hwnd: HWND) {
    if hwnd == 0 {
        return;
    }
    std::thread::spawn(move || {
        const BURST_MS: [u64; 34] = [
            0, 16, 32, 48, 64, 80, 96, 112, 128, 144, 160, 180, 200, 220, 240, 264, 288, 320, 360,
            400, 450, 500, 600, 720, 860, 1000, 1200, 1450, 1750, 2100, 2500, 3000, 3600, 4200,
        ];
        let start = std::time::Instant::now();
        for at in BURST_MS {
            let waited = start.elapsed().as_millis() as u64;
            if at > waited {
                std::thread::sleep(std::time::Duration::from_millis(at - waited));
            }
            redraw_frame(hwnd);
        }
    });
}

/// `WM_NCCALCSIZE` — "compute my non-client area". Sent whenever the frame is
/// about to be laid out, including every time somebody touches the window style.
const WM_NCCALCSIZE: u32 = 0x0083;
/// `WM_STYLECHANGED` — "somebody just wrote my style". Sent once per
/// `SetWindowLongW` on `GWL_STYLE` / `GWL_EXSTYLE`.
const WM_STYLECHANGED: u32 = 0x007D;

/// The window procedure Kestrel puts in front of every card window.
///
/// Two answers, and between them they close the whole "窗口自己画出来的框"
/// family instead of one instance of it:
///
/// * `WM_NCCALCSIZE` with `wParam = TRUE` returns 0, i.e. "the client area is
///   the whole window". A window with no non-client area has nowhere to put a
///   caption, a 1 px border, a size edge or a menu bar, so none of them can be
///   painted whatever `WS_CAPTION` / `WS_THICKFRAME` / `WS_EX_WINDOWEDGE` say
///   at that moment. That is the difference between this and every previous
///   attempt: `clean_window_frame` asks for the bits to be gone *once*, and tao
///   (or Windows itself, on a DPI change or a restore) can write them back a
///   millisecond later — the caption then reappears with nothing to catch it.
///   Here the bits stop mattering.
/// * `WM_STYLECHANGED` re-strips the bits anyway, so the *style* stays honest
///   too (the audit line, `frame_report`, and every DWM decision read it), and
///   the frame is recomputed immediately rather than at the next show.
///
/// Both windows in the app carry this: the launcher (one white strip reading
/// "Kestrel" above the card) and settings (a second title bar above the card's
/// own "Kestrel 设置" row) were reported with a caption at the same time, which
/// is what a shared window style being written back looks like.
extern "system" fn card_subclass_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _id: usize,
    _ref_data: usize,
) -> LRESULT {
    if let Some(answer) = card_pre_message(hwnd, msg, wparam, lparam) {
        return answer;
    }
    let result = unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) };
    if msg == WM_STYLECHANGED {
        strip_style_now(hwnd);
    }
    result
}

// The same two answers, for a window that `SetWindowSubclass` would not take.
// `CallWindowProcW` on the stored previous proc is the equivalent of
// `DefSubclassProc`: tao's proc still runs, ours just gets first refusal.
static PREV_PROC: Mutex<Vec<(HWND, isize)>> = Mutex::new(Vec::new());

extern "system" fn card_wndproc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if let Some(answer) = card_pre_message(hwnd, msg, wparam, lparam) {
        return answer;
    }
    let prev = match PREV_PROC.lock() {
        Ok(guard) => guard
            .iter()
            .rev()
            .find(|(h, _)| *h == hwnd)
            .map(|(_, proc)| *proc)
            .unwrap_or(0),
        Err(poisoned) => poisoned
            .into_inner()
            .iter()
            .rev()
            .find(|(h, _)| *h == hwnd)
            .map(|(_, proc)| *proc)
            .unwrap_or(0),
    };
    let result = if prev == 0 {
        0
    } else {
        unsafe { CallWindowProcW(prev, hwnd, msg, wparam, lparam) }
    };
    if msg == WM_STYLECHANGED {
        strip_style_now(hwnd);
    }
    result
}

/// The messages both procs answer identically.
///
/// `WM_NCCALCSIZE` with `wParam = TRUE` returns 0, i.e. "the client area is the
/// whole window". A window with no non-client area has nowhere to put a
/// caption, a 1 px border, a size edge or a menu bar, so none of them can be
/// painted whatever `WS_CAPTION` / `WS_THICKFRAME` / `WS_EX_WINDOWEDGE` say at
/// that moment. That is the difference between this and every previous attempt:
/// `clean_window_frame` asks for the bits to be gone *once*, and tao (or
/// Windows itself, on a DPI change or a restore) can write them back a
/// millisecond later — the caption then reappears with nothing to catch it.
/// Here the bits stop mattering.
///
/// `WM_STYLECHANGING` is the earlier of the two style messages: it arrives
/// *before* the new style takes effect, with the proposed value writable in
/// lParam. Stripping the caption there means the window is never captioned for
/// even one frame, so DWM never has a caption to compose into the window's own
/// surface — which is what the white strip reading "Kestrel" above the card
/// was, and why repainting afterwards kept missing it.
fn card_pre_message(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> Option<LRESULT> {
    if msg == WM_NCCALCSIZE && wparam != 0 {
        return Some(0);
    }
    // `WM_ERASEBKGND`. A window class carries a background brush and Windows
    // erases with it before the content paints — white, for a window whose
    // content is a translucent card. Every `RedrawWindow`/`SWP_FRAMECHANGED` on
    // the show path ran that erase, and the card does not cover the 18–30 px
    // margin, so the erase stayed on screen as a band across the top of the
    // window and flashed on every show: "白条在闪". Nothing here needs erasing —
    // the webview paints every pixel, and the margin is meant to stay
    // transparent — so claim the message and paint nothing.
    if msg == 0x0014 {
        return Some(1);
    }
    if msg == 0x007C && lparam != 0 {
        // `STYLESTRUCT` is two `LONG`s, and for `GWL_EXSTYLE` Windows passes
        // four: `{ styleOld, styleNew, exStyleOld, exStyleNew }`.
        let fields = lparam as *mut u32;
        unsafe {
            let style_new = *fields.add(1);
            let ex_new = *fields.add(3);
            let style_clean = style_new & !(STRIP_STYLE as u32);
            let ex_clean = ex_new & !(STRIP_EXSTYLE as u32);
            if style_clean != style_new || ex_clean != ex_new {
                crate::debug_log::qs_log(&format!(
                    "frame guard: style write {hwnd:#x} {style_new:#010x}/{ex_new:#010x} \
                     -> {style_clean:#010x}/{ex_clean:#010x}"
                ));
                *fields.add(1) = style_clean;
                *fields.add(3) = ex_clean;
            }
        }
        return Some(0);
    }
    None
}

/// Re-strip [`STRIP_STYLE`] / [`STRIP_EXSTYLE`] if anything wrote them back.
///
/// Cheap enough to sit on `WM_STYLECHANGED`: two `GetWindowLongW` reads and no
/// window calls at all when the style is already clean, which is the normal
/// case (our own strip triggers the message once more and then stops).
fn strip_style_now(hwnd: HWND) {
    use std::cell::Cell;
    const GWL_STYLE: i32 = -16;
    const GWL_EXSTYLE: i32 = -20;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_FRAMECHANGED: u32 = 0x0020;

    // Our own `SetWindowLongW` comes straight back in as another
    // `WM_STYLECHANGED`; without this the two would ping-pong.
    thread_local! {
        static BUSY: Cell<bool> = const { Cell::new(false) };
    }
    if BUSY.with(|busy| busy.replace(true)) {
        return;
    }
    unsafe {
        let style = GetWindowLongW(hwnd, GWL_STYLE);
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
        let want = style & !STRIP_STYLE;
        let want_ex = ex & !STRIP_EXSTYLE;
        if want != style {
            SetWindowLongW(hwnd, GWL_STYLE, want);
        }
        if want_ex != ex {
            SetWindowLongW(hwnd, GWL_EXSTYLE, want_ex);
        }
        if want != style || want_ex != ex {
            SetWindowPos(
                hwnd,
                0,
                0,
                0,
                0,
                0,
                SWP_NOSIZE | SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
            redraw_frame(hwnd);
        }
    }
    BUSY.with(|busy| busy.set(false));
}

/// Put [`card_subclass_proc`] on a window, once.
///
/// Idempotent through a small list of hwnds rather than by asking commctrl: a
/// second `SetWindowSubclass` with the same id would replace the first
/// silently, which is fine, but the list also keeps the `Mutex` traffic to one
/// `contains` per show. Called from [`clean_window_frame`], so every window that
/// gets a frame gets the subclass with it — there is no second thing to
/// remember.
pub fn install_card_subclass(hwnd: HWND) {
    /// `KS` — arbitrary, unique per window.
    const SUBCLASS_ID: usize = 0x4B53;
    if hwnd == 0 {
        return;
    }
    static INSTALLED: Mutex<Vec<HWND>> = Mutex::new(Vec::new());
    let mut installed = match INSTALLED.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    if installed.contains(&hwnd) {
        return;
    }
    unsafe {
        crate::debug_log::qs_log(&format!("frame guard: arming {hwnd:#x}"));
        let ok = SetWindowSubclass(hwnd, card_subclass_proc, SUBCLASS_ID, 0);
        if ok != 0 {
            crate::debug_log::qs_log(&format!("frame guard: subclass {hwnd:#x} armed"));
            installed.push(hwnd);
            return;
        }
        // Refused. The settings window is built on a worker thread and
        // `SetWindowSubclass` answers FALSE there on every retry (measured:
        // `0x70bea`, sixteen attempts, all FAILED) — and that is the window
        // whose caption kept coming back untouched. Swap the proc instead;
        // it needs nothing initialised on the calling thread.
        let err = GetLastError();
        let prev = SetWindowLongPtrW(
            hwnd,
            GWLP_WNDPROC,
            card_wndproc as *const () as usize as isize,
        );
        if prev == 0 {
            crate::debug_log::qs_log(&format!(
                "frame guard: subclass {hwnd:#x} FAILED (err={err}), wndproc swap FAILED (err={})",
                GetLastError()
            ));
            return;
        }
        match PREV_PROC.lock() {
            Ok(mut guard) => guard.push((hwnd, prev)),
            Err(poisoned) => poisoned.into_inner().push((hwnd, prev)),
        }
        // The swap clears the caption that was already on the window (it was
        // there from creation, before any proc of ours could refuse it) and
        // asks for the frame to be recomputed under the new proc.
        strip_style_now(hwnd);
        crate::debug_log::qs_log(&format!(
            "frame guard: subclass {hwnd:#x} refused (err={err}) -> wndproc swap armed (prev={prev:#x})"
        ));
        installed.push(hwnd);
    }
}

/// Non-client thickness of a live window, in physical pixels:
/// `(left, top, right, bottom)`.
///
/// Zero on all four sides means the client area covers the window rect, i.e.
/// there is no title bar and no border to see. This is the measurement a
/// screenshot is worth replacing with: it is taken from the window itself, so
/// it answers for the binary that is actually on screen, which style bits do
/// not (they can carry `WS_CAPTION` while no frame has been computed since).
pub fn nc_inset(hwnd: HWND) -> (i32, i32, i32, i32) {
    unsafe {
        let mut window = RECT {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        let mut client = RECT {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        if GetWindowRect(hwnd, &mut window) == 0 || GetClientRect(hwnd, &mut client) == 0 {
            return (0, 0, 0, 0);
        }
        let mut origin = POINT { x: 0, y: 0 };
        ClientToScreen(hwnd, &mut origin);
        let right = origin.x + (client.right - client.left);
        let bottom = origin.y + (client.bottom - client.top);
        (
            origin.x - window.left,
            origin.y - window.top,
            window.right - right,
            window.bottom - bottom,
        )
    }
}

/// Which of the three frame shapes a Kestrel window asks for.
///
/// Every window is one of them, and there are only three. Naming the shape
/// instead of passing a bare `bool` is what keeps the *next* window from getting
/// it wrong: `clean_window_frame(hwnd, false)` never said why, and the settings
/// window — the second window in the app — was simply never given the call at
/// all. It kept `WS_CAPTION` (a 1 px accent border around its rectangle) and the
/// default corner policy (the rounded-window halo in its 44/48 px shadow margin)
/// for its whole life, which is the same defect family as "卡片外那圈透明框".
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum WindowShape {
    /// A card inset from the window rect, the gap reserved for its CSS shadow
    /// (launcher, settings). Square window: a DWM round halo would land in the
    /// empty gap, where nothing occludes it.
    InsetCard,
    /// A card that *is* the window rect, at DWM's own 8 px radius (the tight
    /// styles). Let DWM round it, so nothing is painted outside the card.
    SystemArc8,
    /// A card that is the window rect but asks for a radius bigger than 8 px
    /// (`apple` 14, `material` 20). The page draws the silhouette; DWM must not
    /// clip an 8 px chord across its arc.
    PageArc,
}

impl WindowShape {
    fn round(self) -> bool {
        matches!(self, WindowShape::SystemArc8)
    }
}

/// The single entry point for a Kestrel window's frame.
///
/// Every window goes through here — launcher, quick switch, settings — at
/// creation and again on each show (cheap: an already-clean window issues no
/// call at all, see [`clean_window_frame`]). New windows should pick a
/// [`WindowShape`] rather than call `clean_window_frame` directly, so the style
/// strip and the corner policy can never drift apart again.
pub fn shape_window(win: &tauri::WebviewWindow, shape: WindowShape) {
    if let Ok(h) = win.hwnd() {
        clean_window_frame(h.0 as isize, shape.round());
    }
}

/// The same, for a plain window handle.
///
/// `on_window_event` hands out `tauri::Window`, not `WebviewWindow`, and the
/// blur handler has to clean the frame from there.
pub fn shape_window_handle(win: &tauri::Window, shape: WindowShape) {
    if let Ok(h) = win.hwnd() {
        clean_window_frame(h.0 as isize, shape.round());
    }
}

/// What the OS currently has on a window: `(style, ex_style, corner_pref)`.
/// `corner_pref` is -1 when DWM will not answer (pre-Win 11, dead hwnd).
pub fn frame_report(hwnd: HWND) -> (u32, u32, i32) {
    // `DWMWA_WINDOW_CORNER_PREFERENCE` = 33.
    let mut pref: i32 = -1;
    unsafe {
        let _ = DwmGetWindowAttribute(
            hwnd,
            33,
            &mut pref as *mut i32 as *mut c_void,
            std::mem::size_of::<i32>() as u32,
        );
    }
    let style = unsafe { GetWindowLongW(hwnd, -16) } as u32;
    let ex = unsafe { GetWindowLongW(hwnd, -20) } as u32;
    (style, ex, pref)
}

/// Log the frame state of every window the app owns.
///
/// Costs one line per window and is the check that would have caught the
/// settings window: `caption=true corner=2` next to `caption=false corner=1` is
/// visible in the log without a single screenshot. Called once per window open
/// path so a regression shows up in the first five lines of `qs.log`.
pub fn audit_window_frames(app: &tauri::AppHandle, tag: &str) {
    use tauri::Manager;
    // Values from `STRIP_STYLE` / `STRIP_EXSTYLE`, named for the log.
    const WS_CAPTION: u32 = 0x00C0_0000;
    const WS_THICKFRAME: u32 = 0x0004_0000;
    const WS_EX_WINDOWEDGE: u32 = 0x0000_0100;
    for (label, win) in app.webview_windows() {
        let Ok(h) = win.hwnd() else { continue };
        let hwnd = h.0 as isize;
        let (style, ex, corner) = frame_report(hwnd);
        let (left, top, right, bottom) = nc_inset(hwnd);
        // A non-zero inset is the only state in which a title bar can be on
        // screen, so it is stated as a violation instead of left for the reader
        // to compare against zero.
        let violation = if left == 0 && top == 0 && right == 0 && bottom == 0 {
            ""
        } else {
            " VIOLATION=nc-area"
        };
        // `cap=` is the composed-frame delta, not the band. It is here because
        // it is the only "what does DWM think of this window" number that was
        // never in the log, and the band's cause is still open — see
        // `caption_px`, which records why it must not be branched on.
        let cap = caption_px(hwnd);
        crate::debug_log::qs_log(&format!(
            "frame audit [{tag}]: {label} style={style:#010x} ex={ex:#010x} \
             caption={} thick={} windowedge={} corner={corner} \
             nc={left}/{top}/{right}/{bottom} cap={cap}{violation}",
            style & WS_CAPTION != 0,
            style & WS_THICKFRAME != 0,
            ex & WS_EX_WINDOWEDGE != 0,
        ));
    }
}

/// Clear the 1 logical pixel outline DWM draws on a window's rectangle.
///
/// The box's own frame is cleaned by [`clean_window_frame`], but the *dialog* is
/// another process's window and Kestrel never touches its style — yet the box is
/// what takes the foreground away from it, and Windows 11 paints a border along
/// the window rectangle of an inactive window: 1 px, square, sitting exactly on
/// the rectangle edge, so it reads as a right angle poking out past the rounded
/// corners ("QS 圆角外还有一个直角", "对话框多出一个边框"). The dialog's own
/// surface is white right up to that edge (`PrintWindow` on the live dialog:
/// white to `x = width-1`), which is how the rim was traced to DWM and not to
/// anything the app painted.
///
/// `DWMWA_COLOR_NONE` (-2) tells DWM to draw no border at all, so the artifact
/// cannot appear while the box holds the foreground. Measured on our own window
/// in 1.5.10: the straight edge went `3f3f3f ×2` → `e8e8e9 ×2`, i.e. the rim
/// vanished even with the window inactive.
pub fn suppress_window_border(hwnd: HWND) {
    const DWMWA_BORDER_COLOR: u32 = 34;
    const DWMWA_COLOR_NONE: i32 = -2;
    if hwnd == 0 || unsafe { IsWindow(hwnd) } == 0 {
        return;
    }
    let _ = unsafe {
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            &DWMWA_COLOR_NONE as *const i32 as *const c_void,
            4,
        )
    };
}

/// Put the system border back, for a dialog that outlives the session.
pub fn restore_window_border(hwnd: HWND) {
    const DWMWA_BORDER_COLOR: u32 = 34;
    const DWMWA_COLOR_DEFAULT: i32 = -1;
    if hwnd == 0 || unsafe { IsWindow(hwnd) } == 0 {
        return;
    }
    let _ = unsafe {
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            &DWMWA_COLOR_DEFAULT as *const i32 as *const c_void,
            4,
        )
    };
}

/// Do two windows belong to the same process?
///
/// The question the follower actually has to answer is "is the user still in the
/// app this box belongs to". A dialog is one window of that app: clicking
/// Illustrator's canvas, or its dialog's title bar, hands the foreground to a
/// *different window of the same process*, and the box must survive that. Only a
/// different process means the user left.
pub fn same_process(a: HWND, b: HWND) -> bool {
    if a == 0 || b == 0 {
        return false;
    }
    let mut pa: u32 = 0;
    let mut pb: u32 = 0;
    unsafe {
        GetWindowThreadProcessId(a, &mut pa);
        GetWindowThreadProcessId(b, &mut pb);
    }
    pa != 0 && pa == pb
}

/// Does the box's own corner radius match the radius DWM rounds a window to?
///
/// Mirrors `QS_RADII` in `src/shared/theme.ts` (fluent 8 / apple 14 /
/// material 20 / ant 8) scaled by `cornerRadius / 18`, which is how
/// `applyWindowChrome` turns the setting into `--radius-qs`. Keep the two tables
/// in step: a mismatch here shows up either as a flat chord across the card's
/// corner (DWM rounds tighter than the card) or as the tinted square coming back
/// (DWM not rounding at all).
pub fn qs_corner_rounds(style: &str, corner_radius: f64) -> bool {
    /// What DWM itself rounds a Win 11 window to, in logical pixels.
    const DWM_RADIUS: f64 = 8.0;
    let base = match style {
        "apple" => 14.0,
        "material" => 20.0,
        _ => 8.0,
    };
    let scale = corner_radius.clamp(0.0, 22.0) / 18.0;
    (base * scale - DWM_RADIUS).abs() <= 0.75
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

/// Pin the box in the topmost band, for as long as it is attached.
///
/// This replaces the whole "glue the box directly above the dialog" scheme that
/// 1.3.x–1.5.8 were built on. That scheme cannot work, and the failure is not a
/// tuning problem:
///
/// * A dialog's own band is *below* every other window of the app it belongs
///   to. Clicking Illustrator's canvas raises the main window, which is opaque
///   and covers the dialog's rectangle — and the box with it. The user's three
///   triggers ("点对话框标题栏 / 拖动对话框 / 点对话框外") are all just "some
///   window above the box got raised", measured as `hitBox=false` while
///   `IsWindowVisible=true`: the whole box is behind an opaque window.
/// * Re-placing the box above the dialog cannot fix it either, because the box
///   is still below whatever was raised last. Each attempt is one `SetWindowPos`
///   on a translucent window, so the repair loop is itself the high-frequency
///   flash, and the "repair does not stick -> pause" branch is the box
///   disappearing for a second or eight.
///
/// The topmost band is the one place a click on a dialog cannot climb past, and
/// it is available: see `set_topmost`. Nothing is re-placed here — an
/// already-pinned box costs one `GetWindowLongW` and issues no window call at
/// all, which is what makes the blink structurally impossible rather than
/// merely rare.
///
/// Returns whether the band actually changed.
pub fn pin_above_all(child: HWND) -> bool {
    set_topmost(child, true)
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

#[cfg(test)]
mod tests {
    use super::{STRIP_EXSTYLE, STRIP_STYLE};

    const WS_VISIBLE: isize = 0x1000_0000;
    const WS_CLIPSIBLINGS: isize = 0x0400_0000;

    #[test]
    fn a_tao_frameless_window_keeps_only_visible_after_the_clean() {
        // Measured on the live box before any clean: caption + thick frame.
        assert_eq!(0x14cf_0000 & !STRIP_STYLE, WS_VISIBLE | WS_CLIPSIBLINGS);
        // 1.5.8 stripped the caption only. The thick frame survived and is the
        // right angle the user still sees around the rounded card.
        assert_eq!(0x1404_0000 & !STRIP_STYLE, WS_VISIBLE | WS_CLIPSIBLINGS);
    }

    #[test]
    fn the_outer_edge_bits_are_stripped_and_the_rest_survives() {
        // Measured `WS_EX=0x00040118`: APPWINDOW | WINDOWEDGE | ACCEPTFILES.
        assert_eq!(0x0004_0118 & !STRIP_EXSTYLE, 0x0004_0018);
    }
}
