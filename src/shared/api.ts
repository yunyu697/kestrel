import { invoke } from "@tauri-apps/api/core";
import type {
  AppEntry,
  BuildInfo,
  ClipboardItem,
  ColorSample,
  DialogsReport,
  ExcludePresetView,
  FileInfo,
  HttpProbeResult,
  IndexStatus,
  OpenFallback,
  RecentHit,
  RuntimeStatus,
  SearchResponse,
  Settings,
  WindowInfo,
  Favorite,
  UpdateProgress,
} from "./types";

/** Outcome of a watchdog (un)install attempt. */
export type ServiceResult = "ok" | "needsAdmin" | "failed";

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(cmd, args);
}

export const api = {
  search: (query: string, limit?: number) =>
    call<SearchResponse>("search", { query, limit }),
  recordQuery: (query: string) => call<void>("record_query", { query }),
  historyClear: () => call<void>("history_clear"),

  indexStatus: () => call<IndexStatus>("index_status"),
  /** Built-in exclusions, grouped and resolved for display. */
  excludePresets: () => call<ExcludePresetView[]>("exclude_presets"),
  rebuildIndex: () => call<void>("rebuild_index"),
  cancelIndex: () => call<void>("cancel_index"),
  clearIndex: () => call<void>("clear_index"),

  fileInfo: (path: string) => call<FileInfo>("file_info", { path }),
  iconsFor: (paths: string[], size?: number) =>
    call<Record<string, string>>("icons_for", { paths, size }),
  openPath: (path: string) => call<boolean>("open_path", { path }),
  openUrl: (url: string) => call<boolean>("open_url", { url }),
  revealPath: (path: string) => call<boolean>("reveal_path", { path }),
  openWith: (path: string) => call<boolean>("open_with", { path }),
  runAsAdmin: (path: string) => call<boolean>("run_as_admin", { path }),
  showProperties: (path: string) => call<boolean>("show_properties", { path }),
  openTerminal: (path: string) => call<boolean>("open_terminal", { path }),
  copyFileRefs: (paths: string[]) => call<boolean>("copy_file_refs", { paths }),
  deleteToTrash: (paths: string[]) => call<number>("delete_to_trash", { paths }),
  renamePath: (path: string, newName: string) =>
    call<string>("rename_path", { path, newName }),
  createFolder: (parent: string, name: string) =>
    call<string>("create_folder", { parent, name }),
  spawnProgram: (program: string, args?: string, cwd?: string) =>
    call<boolean>("spawn_program", { program, args, cwd }),
  /** Run a typed command line the way the Windows Run dialog does.
   *  Rejects with the sentence to show when the name does not resolve. */
  runCommand: (raw: string, admin = false) =>
    call<void>("run_command_line", { raw, admin }),

  getSettings: () => call<Settings>("get_settings"),
  saveSettings: (settings: Settings) => call<void>("save_settings", { settings }),
  resetSettings: () => call<Settings>("reset_settings"),
  applyHotkey: (accelerator: string) => call<boolean>("apply_hotkey", { accelerator }),
  /** Create or delete the desktop shortcut; false = the file could not be
   *  written or removed, so the switch must not move. */
  setDesktopShortcut: (enabled: boolean) =>
    call<boolean>("set_desktop_shortcut", { enabled }),
  buildInfo: () => call<BuildInfo>("build_info"),
  /** Network probe on the Rust side; `rangeBytes` asks for a partial body. */
  httpProbe: (url: string, timeoutMs?: number, rangeBytes?: number) =>
    call<HttpProbeResult>("http_probe", { url, timeoutMs, rangeBytes }),
  /** Start an installer download in the background; returns the job id.
   *  `mode` = "install" (temp folder, installed on arrival) or "download"
   *  (the user's Downloads folder, kept for later). */
  updateDownload: (
    url: string,
    fileName: string,
    mode: "install" | "download",
    sha256?: string,
    size?: number,
  ) =>
    call<string>("update_download", { url, fileName, mode, sha256, size }),
  updateCancel: (id: string) => call<boolean>("update_cancel", { id }),
  /** The job every window should show, or null. Asked on mount: a panel that
   *  was just created has no memory of the progress events it missed. */
  updateState: () => call<UpdateProgress | null>("update_state"),
  /** Drop a finished job so the banner does not come back on the next show. */
  updateDismiss: () => call<boolean>("update_dismiss"),
  /** Hand the installer to a helper that waits for this process to exit. */
  updateInstall: (path: string) => call<boolean>("update_install", { path }),
  /** Show a downloaded installer in Explorer. */
  updateReveal: (path: string) => call<boolean>("update_reveal", { path }),
  /** "perMachine" (MSI) or "currentUser" (NSIS) — how this copy was installed. */
  installMode: () => call<string>("install_mode"),
  listApps: () => call<AppEntry[]>("list_apps"),
  refreshApps: () => call<AppEntry[]>("refresh_apps"),
  /** Most recently opened files, folders and apps; newest first. */
  recentList: () => call<RecentHit[]>("recent_list"),

  clipboardList: () => call<ClipboardItem[]>("clipboard_list"),
  clipboardCopy: (id: string) => call<boolean>("clipboard_copy", { id }),
  clipboardDelete: (id: string) => call<void>("clipboard_delete", { id }),
  clipboardPin: (id: string, pinned: boolean) =>
    call<void>("clipboard_pin", { id, pinned }),
  clipboardClear: () => call<void>("clipboard_clear"),
  clipboardPushText: (text: string) => call<void>("clipboard_push_text", { text }),
  clipboardCopySensitive: (text: string) => call<void>("clipboard_copy_sensitive", { text }),

  favoritesAdd: (path: string, name?: string) =>
    call<Favorite[]>("favorites_add", { path, name }),
  favoritesRemove: (id: string) => call<Favorite[]>("favorites_remove", { id }),
  favoritesSetEnabled: (id: string, enabled: boolean) =>
    call<Favorite[]>("favorites_set_enabled", { id, enabled }),
  favoritesSetPath: (id: string, path: string) =>
    call<Favorite[]>("favorites_set_path", { id, path }),

  openSettingsWindow: () => call<void>("open_settings_window"),
  isElevated: () => call<boolean>("is_elevated"),
  openFallbackInfo: () => call<OpenFallback | null>("open_fallback_info"),
  openFallbackClear: () => call<void>("open_fallback_clear"),
  setRunAsAdmin: (enabled: boolean) =>
    call<"restarted" | "saved" | "failed">("set_run_as_admin", { enabled }),
  hideLauncher: () => call<void>("hide_launcher_window"),
  setAlwaysOnTop: (onTop: boolean) => call<void>("set_always_on_top", { onTop }),
  quit: () => call<void>("quit_app"),

  listWindows: () => call<WindowInfo[]>("list_windows"),
  dialogsReport: () => call<DialogsReport>("dialogs_report"),
  runtimeStatus: () => call<RuntimeStatus>("runtime_status"),
  activateWindow: (hwnd: number) => call<boolean>("activate_window", { hwnd }),
  closeWindow: (hwnd: number) => call<void>("close_window", { hwnd }),
  minimizeWindow: (hwnd: number) => call<void>("minimize_window", { hwnd }),
  toggleTopmost: (hwnd: number) => call<boolean>("toggle_topmost_window", { hwnd }),
  snapWindow: (hwnd: number, side: string) => call<boolean>("snap_window", { hwnd, side }),
  pickColor: () => call<ColorSample>("pick_color"),
  runBuiltin: (id: string) => call<boolean>("run_builtin", { id }),
  quickSwitchApply: (path: string) => call<boolean>("quick_switch_apply", { path }),
  // Ack for the show path: the box has committed its Quick Switch layout, so
  // the (still hidden) window can be shown without painting the launcher first.
  qsReady: () => call<void>("qs_ready"),
  fileHashes: (path: string) =>
    call<{ md5: string; sha1: string; sha256: string; size: number }>("file_hashes", { path }),
  serviceStatus: () => call<boolean>("service_status"),
  // "ok" | "needsAdmin" | "failed" — registering a logon task needs elevation.
  serviceInstall: () => call<ServiceResult>("service_install"),
  serviceUninstall: () => call<ServiceResult>("service_uninstall"),

  qsContext: () =>
    call<{ folder: string | null; home: string; children: string[] }>("qs_context"),
};
