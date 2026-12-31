export type HitKind =
  | "file"
  | "folder"
  | "app"
  | "command"
  | "calc"
  | "tool"
  | "web"
  | "favorite"
  | "clipboard"
  | "window"
  | "run";

export interface SearchHit {
  id: string;
  kind: HitKind;
  title: string;
  subtitle: string;
  path?: string | null;
  icon?: string | null;
  score: number;
  badge?: string | null;
  meta?: Record<string, unknown> | null;
}

export interface SearchResponse {
  hits: SearchHit[];
  tookMs: number;
  totalMatched: number;
  query: string;
  hint?: string | null;
  /** Abandoned because a newer query had already started scanning. */
  aborted?: boolean;
}

export interface Favorite {
  id: string;
  name: string;
  path: string;
  isDir: boolean;
  /** Disabled favorites are hidden from the launcher results but stay listed. */
  enabled: boolean;
  /** Built-in folders: can be disabled and re-pointed, but never removed. */
  pinned: boolean;
}

export interface WebEngine {
  id: string;
  name: string;
  keyword: string;
  url: string;
  enabled: boolean;
}

export interface CustomCommand {
  id: string;
  name: string;
  keyword: string;
  /**
   * `kestrel` opens the settings window — the backend's `run_builtin` has
   * handled it for a while and the editor has always offered it, but the type
   * left it out, so choosing it wrote a value TS did not admit existed.
   */
  action: "url" | "path" | "shell" | "program" | "kestrel";
  target: string;
  args: string;
  description: string;
  enabled: boolean;
}

/**
 * A built-in exclusion as the settings page lists it.
 *
 * `value` is the pattern the matcher uses (a folder name, a `temp_*` glob or an
 * absolute path); `display` is the full path shown on its own line, because a
 * bare `.claude` does not tell anyone where it is.
 */
export interface ExcludePresetView {
  value: string;
  group: "system" | "dev" | "ai";
  display: string;
  enabled: boolean;
}

export interface Settings {
  launchAtStartup: boolean;
  startMinimized: boolean;
  /** Desktop shortcut switch; mirrors whether the icon is on the desktop. */
  desktopShortcut: boolean;
  closeAfterOpen: boolean;
  clearQueryOnHide: boolean;
  rememberLastQuery: boolean;
  singleClickOpen: boolean;
  runAsAdmin: boolean;
  /** "normal" | "inherit" | "admin" — privilege for programs opened from results. */
  openPrivilege: string;
  language: string;

  /** Update check frequency: "off" | "daily" | "weekly". */
  updateCheck: string;
  /** Also check right away on every launch. */
  startupCheck: boolean;
  /** Download mirror prefix; "" = GitHub direct. */
  updateMirror: string;

  theme: "light" | "dark" | "system";
  /** Legacy accent colour; only used to migrate old free-form schemes. */
  accent: string;
  /** A scheme id from palettes.ts; "" = follow the theme (see theme.ts). */
  colorScheme: string;
  /** Interface style layer: "fluent" | "apple" | "material" | "ant". */
  style: string;
  opacity: number;
  blur: boolean;
  cornerRadius: number;
  fontScale: number;
  animations: boolean;
  compactMode: boolean;
  showPreview: boolean;
  previewPosition: string;
  lowMemoryWebview: boolean;

  hotkeyToggle: string;
  hotkeyToggleEnabled: boolean;
  doubleCtrl: boolean;
  doubleCtrlMs: number;
  hotkeyQuickSwitch: string;
  quickSwitchEnabled: boolean;
  qsAutoShow: boolean;
  qsAutoJump: boolean;
  qsVisibleRows: number;
  replaceWinSearch: boolean;

  maxResults: number;
  indexedDrives: string[];
  /** Folders the user added. Built-in presets are not stored here. */
  excludeDirs: string[];
  /** Built-in presets switched off in the settings page. */
  excludePresetsOff: string[];
  /** One built-in exclusion, as the settings page lists it. */
  excludePresets?: ExcludePresetView[];
  indexHiddenFiles: boolean;  matchPath: boolean;
  pinyinSearch: boolean;
  fuzzySearch: boolean;
  /** `*` (any run) and `?` (one character), anchored to the whole name. */
  wildcardSearch: boolean;
  searchApps: boolean;
  searchCommands: boolean;
  historyEnabled: boolean;
  historyLimit: number;
  runEnabled: boolean;
  runRemember: boolean;

  clipboardEnabled: boolean;
  clipboardLimit: number;
  clipboardImages: boolean;
  calculatorEnabled: boolean;
  timestampEnabled: boolean;
  codecEnabled: boolean;
  generatorEnabled: boolean;
  cidrEnabled: boolean;
  quickNotes: string;

  favorites: Favorite[];
  webEngines: WebEngine[];
  customCommands: CustomCommand[];
}

/**
 * One result that opened elevated although the user asked for
 * double-click rights (`openPrivilege = "normal"`).
 *
 * Only the most recent failure is kept, and it stays until dismissed: the
 * launcher hides itself before the shell hand-off, so this can only ever be
 * reported after the fact.
 */
export interface OpenFallback {
  path: string;
  /** File name, already split out by the backend. */
  name: string;
  /** Unix ms. */
  ts: number;
  /** "open" (document/result) or "run" (program launch). */
  kind: string;
}

export interface BuildInfo {
  name: string;
  version: string;
  build: number;
  builtAt: string;
  arch: string;
  os: string;
  indexCount: number;
  indexRoots: string[];
}

export interface IndexStatus {
  /// `verifying` is a reconcile: the index is complete and answers every query,
  /// it is only being checked against the disks. `rebuilding` is a manual
  /// rebuild: the *previous* index is complete and still answering while the
  /// new one is walked, so neither may be reported as a first build. Only
  /// `scanning` means what is in the index is a part of the disks.
  ///
  /// `loading` is the two seconds right after the window appears: the saved
  /// index is still being read, so queries are answered from an empty list.
  /// It must not be shown as `idle` ("nothing to index") nor as `0 个文件`.
  state: "idle" | "loading" | "scanning" | "rebuilding" | "verifying" | "ready";
  count: number;
  roots: string[];
  scanned: number;
  current: string;
  lastBuilt: number;
}

/** One reconcile pass, as the Runtime page reports it. */
export interface ReconcileInfo {
  /** Unix seconds. */
  at: number;
  checked: number;
  reread: number;
  added: number;
  removed: number;
  gone: number;
  pruned: number;
  offline: number;
  ms: number;
  /** The index already matched the disks: nothing was added or removed. */
  clean: boolean;
}

/** What the app is doing and what the machine has, for the Runtime page. */
export interface RuntimeStatus {
  version: string;
  index: IndexStatus;
  reconcile: ReconcileInfo | null;
  /** `--diagnose` output verbatim. */
  report: string;
  started: "this_boot" | "earlier" | "never";
  form: "none" | "quoted_self" | "quoted_other" | "unquoted";
  entry: string | null;
  truncation: string | null;
  truncation_kind: "dir" | "file" | "missing" | "";
  blocked: boolean;
  installed: boolean;
  last_start_ms: number | null;
  uptime_ms: number | null;
}
/** One "pick a file / folder" dialog family and whether it is supported. */
export interface DialogFamily {
  id: string;
  /** Window classes the rule looks for — code, not prose, so not translated. */
  marker: string;
  status: "yes" | "partial" | "no";
}

/** A dialog window that exists right now. */
export interface DialogWindow {
  hwnd: number;
  class: string;
  title: string;
  exe: string;
  attach: boolean;
  reason: string;
  children: number;
  hosted: boolean;
  width: number;
  height: number;
  owner: number;
}

/** One decision from this run, kept so refused dialogs can be named. */
export interface DialogSample {
  class: string;
  title: string;
  exe: string;
  reason: string;
  attach: boolean;
  at: number;
}

export interface DialogsReport {
  catalog: DialogFamily[];
  live: DialogWindow[];
  recent: DialogSample[];
}

export interface FileInfo {
  name: string;
  path: string;
  dir: string;
  ext: string;
  isDir: boolean;
  size: number;
  modified: number;
  created: number;
  typeName: string;
  readonly: boolean;
  hidden: boolean;
  exists: boolean;
  itemCount?: number | null;
  thumb?: string | null;
}

export interface ClipboardItem {
  id: string;
  kind: "text" | "image";
  text: string;
  image?: string | null;
  at: number;
  pinned: boolean;
  source: string;
}

export interface WindowInfo {
  hwnd: number;
  title: string;
  class: string;
  pid: number;
  process: string;
  processPath: string;
}

export interface AppEntry {
  id: string;
  name: string;
  target: string;
  lnk: string;
  icon?: string | null;
  source: string;
  /** Bucket letter for the app browser: A–Z, `#`; pinyin initial for Chinese. */
  initial?: string;
}

/** One row of the recent-opened list (`recent.json`), newest first. */
export interface RecentHit {
  path: string;
  title: string;
  /** `app` · `folder` · `file` */
  kind: string;
  /** Unix seconds. */
  ts: number;
}

export interface ColorSample {
  hex: string;
  r: number;
  g: number;
  b: number;
  x: number;
  y: number;
}

/** Result of a network probe performed by the Rust side (WinHTTP). */
export interface HttpProbeResult {
  /** True when the server answered with a 2xx/3xx status. */
  ok: boolean;
  status: number;
  body: string | null;
  error: string | null;
  /** Round-trip time in milliseconds. */
  ms: number;
  /** "direct" or "proxy" — which route worked. */
  via: string;
}

/** Progress of an in-app installer download, pushed from the Rust side. */
export interface UpdateProgress {
  /** Job id of the download. */
  id: string;
  /** Bytes received so far. */
  received: number;
  /** Total size in bytes; 0 when the server did not say. */
  total: number;
  /** "idle" | "downloading" | "done" | "error" | "canceled" */
  status: "idle" | "downloading" | "done" | "error" | "canceled";
  /** Path of the finished file — only set when the status is "done". */
  path: string;
  /** Why the download failed. */
  error: string;
  /** Milliseconds since the download started. */
  ms: number;
  /** "install" (installed on arrival) or "download" (kept in Downloads). */
  mode?: "install" | "download";
  /** The installer was handed to the helper; the app is quitting. */
  handover?: boolean;
}
