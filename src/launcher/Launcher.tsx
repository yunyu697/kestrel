import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import "./launcher.css";
import { arriveFlight, beatMs, curveOf, exitRow, ghostBlock, glideRowIntoView, lengthOf, still, widthFlight } from "../shared/motion";
import { useLayerState } from "../shared/layerState";
import { TOAST_EXIT_MS, TOAST_HOLD, TOAST_ICON, type ToastKind } from "../shared/toast";
import { Icon } from "../shared/icons";
import { api } from "../shared/api";
import { setLang, t, useLang } from "../shared/i18n";
import { formatBytes, formatDate, formatRelative, resolveTheme, shortPath } from "../shared/format";
import {
  baseName,
  folderMatches,
  isPathLike,
  matchKids,
  normFolder,
  recentDirs,
  resolvePath,
  sameFolder,
  trimEnd,
  upOne,
} from "../shared/pathnav";
import { applyColors, applyStyle, applyWindowChrome, normalizeStyle, type StyleId } from "../shared/theme";
import {
  checkForUpdate,
  clearFoundUpdate,
  foundUpdate,
  mirrorPrefix,
  shouldCheckAtStartup,
  type FoundUpdate,
} from "../shared/updater";
import UpdateActions from "../shared/UpdateActions";
import { dismissUpdateJob, phaseLabelOfJob } from "../shared/updateJob";
import { useUpdateJob } from "../shared/useUpdateJob";
import type { AppEntry, ClipboardItem, FileInfo, RecentHit, SearchHit, Settings, WindowInfo } from "../shared/types";

// "apps" is the installed-app browser behind the 全部应用 row of the empty
// screen: same list, same keys, but its rows come from the app catalogue
// instead of a search.
type Mode = "search" | "clipboard" | "windows" | "notes" | "apps";

/** The launcher's own compass.  The empty search screen is the root; every panel
 *  hangs off it, and the panels keep a fixed order among themselves so a jump
 *  between two of them has a direction too.  Index order is the only thing that
 *  decides which way the body slides — no per-call-site sign to get wrong. */
const MODE_ORDER: Mode[] = ["search", "apps", "windows", "clipboard", "notes"];

/** Tool results flagged sensitive (UUID, passwords) go straight to the system
 *  clipboard and bypass history, so they never land in clipboard.json. */
async function copyToolValue(hit: SearchHit, value: string) {
  if (hit.meta?.sensitive === true) await api.clipboardCopySensitive(value);
  else await api.clipboardPushText(value);
}

/** Which way the next body arrives: "in" comes from the right, "back" from the
 *  left, "" is the first paint (nothing to be relative to, so no slide). */
type ModeDir = "in" | "back" | "";

/**
 * Footer numbers for a search response.
 *
 * `totalMatched` counts file/folder matches found in the index before the list
 * was cut, so it never contains apps or commands. Everything else the backend
 * returned is on screen (the tail is truncated as a whole), which makes the
 * honest "all matches" figure `totalMatched + (rows - files)` — with 2 apps and
 * 60 files out of 1,234, that is 62 of 1,236.
 */
function searchStat(res: { hits: SearchHit[]; totalMatched: number; tookMs: number }) {
  const files = res.hits.filter((h) => h.kind === "file" || h.kind === "folder").length;
  return {
    rows: res.hits.length,
    total: res.totalMatched + (res.hits.length - files),
    ms: Math.max(0, Math.round(res.tookMs)),
  };
}

/** "12-19" while the file is from this year, the full date once it is not. */
function shortDate(ts: number) {
  const d = new Date(ts * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const md = `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return d.getFullYear() === new Date().getFullYear() ? md : `${d.getFullYear()}-${md}`;
}

/**
 * The right end of a result row: size and modification time for a file from the
 * index. Both ride on `SearchHit.meta` (the backend copies them out of the index
 * entry), so this costs no disk access — and it is the only place the row can
 * say "this is the 2 GB one" or "this was touched last month".
 *
 * `full` keeps the exact numbers for the hover tooltip: the row shows a rounded
 * size and a short date, and a tooltip that repeated them would add nothing.
 */
function rowMeta(hit: SearchHit): { size: string | null; date: string | null; full: string } | null {
  const meta = hit.meta as { size?: unknown; mtime?: unknown } | null | undefined;
  if (!meta) return null;
  // A folder carries no `size` at all; a file always does, and 0 is a real size
  // ("0 B"), not "unknown" — hiding it made an empty file look like a folder.
  const size = typeof meta.size === "number" ? meta.size : null;
  const mtime = typeof meta.mtime === "number" && meta.mtime > 0 ? meta.mtime : null;
  if (size == null && mtime == null) return null;
  return {
    size: size != null ? (size === 0 ? "0 B" : formatBytes(size)) : null,
    date: mtime != null ? shortDate(mtime) : null,
    full: [size != null ? `${size.toLocaleString()} B` : null, mtime != null ? formatDate(mtime) : null]
      .filter(Boolean)
      .join(" · "),
  };
}

const KIND_ICON: Record<string, string> = {
  file: "file",
  folder: "folder",
  app: "app",
  command: "gear",
  calc: "calc",
  tool: "clock",
  web: "globe",
  favorite: "star",
  window: "window",
  run: "terminal",
};

function glyphFor(hit: SearchHit): string {
  if (hit.kind === "command" && hit.meta) return (hit.meta.glyph as string) || "gear";
  if (hit.kind === "web") return "globe";
  if (hit.kind === "calc") return "calc";
  if (hit.kind === "tool" && hit.meta) return (hit.meta.glyph as string) || KIND_ICON.tool;
  return KIND_ICON[hit.kind] || "file";
}

/** Commands that swap the box into one of its own panels. */
const PANEL_COMMANDS = new Set(["cmd.clipboard", "cmd.notes", "cmd.apps"]);

/** How many recently opened programs the app browser pins above the buckets. */
const RECENT_APPS = 6;

/** One channel, three readings: hold time and glyph now live in shared/toast so
 *  the settings window cannot drift from this one. */

/** Extensions the "runas" verb can actually elevate. Anything else makes the
 *  shell answer with an error dialog instead of a UAC prompt, so those hits
 *  simply do not get the item. */
const ELEVATABLE = new Set([
  "exe",
  "com",
  "bat",
  "cmd",
  "msi",
  "msp",
  "cpl",
  "msc",
  "ps1",
  "vbs",
  "vbe",
  "js",
  "jse",
  "wsf",
  "wsh",
  "reg",
  "lnk",
]);

/**
 * Result-row height per style. One number per style, consumed by both the
 * stylesheet (as `--row-h`, written inline on `.shell`) and the moving
 * selection highlight below, so the two can never disagree.
 */
const STYLE_ROW_H: Record<StyleId, number> = {
  fluent: 44,
  apple: 52,
  material: 48,
  ant: 40,
};

/* A path in the action header is cut at the tail by `text-overflow`, i.e. at
   exactly the segment that names the file (measured: 605px of text in a 356px
   box, "…\Adobe\Acrobat DC\Acrobat\Acrobat.exe" reduced to "…\Adobe\Acrobat
   DC\Acrobat"). Keep both ends and drop the middle instead; the untouched value
   stays on `title`, so nothing is lost.
   The budget is in characters because the box is in pixels: 44 chars of the
   menu's 12px mono face is ~317px, which fits the 356px header of the 420px
   menu. Longer budgets produced a second, CSS-made ellipsis at the tail, which
   is the defect being fixed. */
function midEllipsis(s: string, max = 44): string {
  if (s.length <= max) return s;
  const head = Math.ceil((max - 1) * 0.4);
  const tail = max - 1 - head;
  return `${s.slice(0, head)}…${s.slice(s.length - tail)}`;
}

function canRunAsAdmin(hit: SearchHit): boolean {
  // A Store app is addressed by its package id: there is no image to elevate.
  if (hit.kind === "app") return hit.meta?.source !== "uwp";
  // Favorites are ordinary files behind a star, so they qualify the same way.
  if (hit.kind !== "file" && hit.kind !== "favorite") return false;
  if (!hit.path) return false;
  const dot = hit.path.lastIndexOf(".");
  return dot > 0 && ELEVATABLE.has(hit.path.slice(dot + 1).toLowerCase());
}

function buildActions(hit: SearchHit): { id: string; label: string; icon: string; danger?: boolean; key?: string }[] {
  // A typed command line is not a file on disk, even when it resolves to one:
  // revealing, renaming or deleting it would act on the program instead of on
  // what was typed. Its menu is entirely about running it.
  if (hit.kind === "run") {
    return [
      { id: "run", label: t("运行"), icon: "terminal", key: "↵" },
      { id: "runadmin", label: t("以管理员身份运行"), icon: "lock", key: "Ctrl ⇧ ↵" },
      { id: "runcopy", label: t("复制命令"), icon: "copy" },
      { id: "runterm", label: t("在终端中运行"), icon: "code" },
    ];
  }
  // An inline tool result has no file behind it: its menu copies the values
  // the preview lists instead of acting on a path that does not exist.
  if (hit.kind === "tool" && hit.meta) {
    const fields = Array.isArray(hit.meta.fields)
      ? (hit.meta.fields as { k: string; v: string }[])
      : [];
    return [
      { id: "toolcopy", label: t("复制结果"), icon: "copy", key: "↵" },
      ...fields.map((f, i) => ({
        id: `toolfield:${i}`,
        label: `${t("复制")} ${f.k}`,
        icon: "copy",
      })),
    ];
  }
  const isFolder = hit.kind === "folder" || hit.kind === "favorite";
  // A Store app is a `shell:AppsFolder` id, not a file: revealing, renaming,
  // deleting or hashing it cannot work, so those actions are not offered.
  const isUwp = hit.kind === "app" && hit.meta?.source === "uwp";
  const list: { id: string; label: string; icon: string; danger?: boolean; key?: string }[] = [
    { id: "open", label: t("打开"), icon: "external", key: "↵" },
  ];
  // Right below "open": on a `.exe` it is the second most used item, and
  // burying it under the clipboard actions hid it from anybody who did not
  // already know it was there.
  if (canRunAsAdmin(hit)) list.push({ id: "admin", label: t("以管理员身份运行"), icon: "lock", key: "Ctrl ⇧ ↵" });
  list.push({ id: "reveal", label: t("在资源管理器中显示"), icon: "folder", key: "Ctrl ↵" });
  list.push({ id: "openwith", label: t("打开方式…"), icon: "layers" });
  if (!isFolder) list.push({ id: "copyfile", label: t("复制文件"), icon: "copy" });
  list.push({ id: "copypath", label: t("复制路径"), icon: "copy" });
  list.push({ id: "copypathq", label: t("复制为路径（带引号）"), icon: "copy" });
  list.push({ id: "copyname", label: t("复制文件名"), icon: "copy" });
  if (!isFolder) list.push({ id: "checksum", label: t("计算校验和"), icon: "hash" });
  if (!isFolder) list.push({ id: "notepad", label: t("用记事本编辑"), icon: "file-text" });
  list.push({ id: "term", label: t("在此处打开终端"), icon: "terminal" });
  // `create_folder` has been registered since 1.0 with no caller anywhere in
  // the UI; on a folder row this is where people look for it.
  if (isFolder) list.push({ id: "newfolder", label: t("在此处新建文件夹…"), icon: "plus" });
  list.push({ id: "fav", label: t("添加到收藏夹"), icon: "star" });
  list.push({ id: "rename", label: t("重命名…"), icon: "pen" });
  list.push({ id: "props", label: t("属性"), icon: "info" });
  list.push({ id: "del", label: t("删除到回收站"), icon: "trash", danger: true, key: "Del" });
  if (!isUwp) return list;
  const fileOnly = new Set([
    "reveal",
    "openwith",
    "admin",
    "copyfile",
    "copypath",
    "copypathq",
    "checksum",
    "notepad",
    "term",
    "rename",
    "props",
    "del",
  ]);
  return list.filter((a) => !fileOnly.has(a.id));
}

export default function Launcher() {
  const [query, setQuery] = useState("");
  // Mirrors `query` for the show listener, which is registered once and must
  // read the newest text when 「记住上次查询」 decides what to restore.
  const lastQueryRef = useRef("");
  // Mirror of `query` for event listeners registered once on mount: they close
  // over the first render's value otherwise.
  const queryRef = useRef("");
  useEffect(() => {
    queryRef.current = query;
  }, [query]);
  const [hits, setHits] = useState<SearchHit[]>([]);
  // What the last search actually did, for the footer: how many rows are on
  // screen, how many matches the index holds, and how long it took. The index
  // size the footer used to print there is not information anyone acts on once
  // a query is on screen — the pair "60 / 1,236" tells them the query is too
  // broad, which is something they can do about.
  const [resStat, setResStat] = useState<{ rows: number; total: number; ms: number } | null>(null);
  // A query that matched nothing leaves the footer advertising keys that have
  // no row to act on: "↑↓ 选择 / ↵ 打开 / Ctrl ↵ 定位" sat under an empty screen.
  // Derived from the rows themselves, so it also covers the indexing screen,
  // which has no rows yet either.
  const noRows = query.trim() !== "" && hits.length === 0;

  const [selected, setSelected] = useState(0);
  const [mode, setMode] = useState<Mode>("search");
  // Rows animate when a list is *reached*, never when it is edited. Before this
  // every keystroke remounted the rows and replayed the whole 190 ms stagger:
  // measured at +165 ms after one character, 40 `row-in` animations were running
  // and the twelfth visible row sat at 0.19 opacity. At typing speed the list
  // never settled — the same "flicker, not news" failure the one-shot notice
  // rule exists to stop.
  //
  // `arriveRef` is the window in which that arrival is true. It opens when the
  // screen changes what list it shows (empty ↔ results, or a panel swap) and
  // closes on the next keystroke inside the same list. A ref, not state, on
  // purpose: state set during render is re-rendered away before the rows that
  // need it ever mount — the first attempt at this measured `anim: 0` even on
  // the home screen. A ref mutated by the handlers that change the list is read
  // as-is by the commit that mounts the rows, with no timer and no extra render.
  // Closed at start, on purpose: the launcher's first screen is already being
  // faded in by the card itself (`.shell .card` ramps opacity + a 8 px rise on
  // every show). Measured on the 1.19.0 build at the first mount, both ramps ran
  // at once — at the frame the card reached 0.73 the first row was at 0.21, so
  // the product read 0.15: text that is *there* but ghosted for the first
  // third of a beat. One layer fades in; a second layer fading inside it is not
  // a deeper arrival, it is a slower one. A real arrival (a different list) still
  // opens the window through `enterMode` / the query handler below.
  const arriveRef = useRef(false);
  const arriving = arriveRef.current;
  // Direction lives in a ref for the same reason `arriveRef` does: the commit
  // that mounts the new panel reads it, and a state write at this point has not
  // landed yet when the body's own effect runs.
  const modeDirRef = useRef<ModeDir>("");
  const bodyRef = useRef<HTMLDivElement | null>(null);
  // A panel swap is an arrival too, and every screen switch goes through here so
  // none of the twenty-odd call sites can forget to open the window. It takes
  // the same two shapes `setMode` does, including the functional one the toggles
  // use ("clipboard → search if it is already clipboard").
  const enterMode = (next: Mode | ((prev: Mode) => Mode)) => {
    const target = typeof next === "function" ? next(mode) : next;
    if (target !== mode) {
      // The body slides the way the panel sits relative to the one on screen:
      // deeper in the order comes from the right, shallower leaves to the left.
      modeDirRef.current =
        MODE_ORDER.indexOf(target) > MODE_ORDER.indexOf(mode) ? "in" : "back";
      // 交接：这一格没动、格里整块内容换了。旧面板在同一个 commit 里被摘掉，
      // 新面板从 `arriveFlight` 的 opacity 0 起步 —— 1.27.0 实测中间有 54 ms 的
      // 空格（见 motion.ts › ghostBlock）。所以先留一张旧内容的影子再提交。
      ghostBlock(bodyRef.current);
    }
    arriveRef.current = true;
    setMode(target);
  };
  // `.body` is one element shared by every panel, so a mode change does not
  // remount it. Since 1.26.0 the arrival is a script flight rather than a CSS
  // animation: a restarted CSS animation always begins at its `from` frame, so a
  // swap landing on top of one still travelling threw the half-arrived body back
  // to opacity 0 and out to the slide offset (1.25.0 measured: interrupted at
  // 0.855 / 1.16 px, next frame 0 / −8 px). `arriveFlight` reads the live
  // computed values first and takes over from there on `--dur-interrupt`.
  // `data-dir=""` is still the first paint — nothing to be relative to.
  useLayoutEffect(() => {
    const el = bodyRef.current;
    const dir = modeDirRef.current;
    if (!el || !dir) return;
    const side = dir === "in" ? 1 : -1;
    arriveFlight(el, side * lengthOf("--slide-panel", 8));
  }, [mode]);
  // The installed-app catalogue, loaded once per open of the browser.
  const [apps, setApps] = useState<AppEntry[]>([]);
  // Recents travel with it: the browser pins the programs opened from the
  // launcher above the letter buckets.
  const [recentRows, setRecentRows] = useState<RecentHit[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [preview, setPreview] = useState<FileInfo | null>(null);
  const [icons, setIcons] = useState<Record<string, string>>({});
  const [hint, setHint] = useState<string | null>(null);
  // `count` is the committed index size; `scanned` is the live walk counter.
  // While a rebuild runs `count` still holds the *old* index (it is swapped in
  // only when the walk finishes), so showing it made the footer read
  // "索引中 0" for the whole first build.
  const [status, setStatus] = useState<{ state: string; count: number; scanned: number }>({
    state: "idle",
    count: 0,
    scanned: 0,
  });
  const shownCount = status.state === "scanning" || status.state === "rebuilding" ? status.scanned : status.count;
  const [toast, setToast] = useState<string | null>(null);
  const [toastKind, setToastKind] = useState<ToastKind>("ok");
  const [toastOut, setToastOut] = useState(false);
  // Counts messages, not milliseconds: the toast node is keyed by it so a second
  // message *remounts* and replays an entrance. Reusing the node only swapped the
  // text — the pill sat fully opaque through the change, so a quick second
  // confirmation read as "nothing happened, the first one is still up".
  // The pill's own box, and the width it had before the words were replaced.
  const pillRef = useRef<HTMLDivElement | null>(null);
  const pillFrom = useRef(0);
  const [toastSeq, setToastSeq] = useState(0);
  // Which entrance that remount plays: a replacement dips from 0.55 instead of
  // starting at 0, because 1 → 0 in one frame is a flicker (see `toast-renew`).
  const [toastRenew, setToastRenew] = useState(false);
  // Every one of the seven overlays below shares the same fate: it is opened by
  // a click or a key and closed by Escape, by the dimmed plane or by 取消. The
  // close writes `null` through `useLayerState`, which holds the node on stage
  // for one `--dur-exit` so the scrim can fade instead of blinking out.
  const [menuOpen, setMenuOpen, menuLeaving, menuReset] = useLayerState<boolean>(false);
  const [quick, setQuick] = useState(false);
  const [qsDirs, setQsDirs] = useState<string[]>([]);
  const [dirSel, setDirSel] = useState(0);
  // Where the attached dialog is standing. `folder` is what the dialog
  // reports; the box also remembers the last place it jumped to, because the
  // dialog's address bar is not always readable.
  const [qsFolder, setQsFolder] = useState<string | null>(null);
  const [qsHome, setQsHome] = useState("");
  const [qsKids, setQsKids] = useState<string[]>([]);
  const [hashModal, setHashModal, hashLeaving] = useLayerState<
    | { path: string; loading: true }
    | { path: string; loading: false; md5: string; sha1: string; sha256: string; size: number }
  >(null);
  // Live snapshot for event listeners that must read current state.
  const qsRef = useRef({ quick, query, qsDirs, dirSel, hits, selected, qsFolder, pathTarget: "" });
  // `runSearch` is defined below the listeners that need it, and re-registering
  // them per render lost events; the ref lets `index://done` re-ask the question
  // that is on screen without joining the dependency list.
  const runSearchRef = useRef<((q: string) => void) | null>(null);
  // Same idea for settings: the event listeners are registered once, so they
  // must read the current settings through a ref. Depending on `settings`
  // re-registered all twelve listeners on every settings change — events
  // emitted inside that gap (a Quick Switch show, most of all) were lost, and a
  // cleanup that landed mid-registration left the old ones attached.
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // The listeners are registered above the jump handler, so they reach it
  // through a ref rather than closing over a binding declared further down.
  const qsJumpRef = useRef<(target: string, move?: boolean) => void>(() => {});
  qsRef.current = { quick, query, qsDirs, dirSel, hits, selected, qsFolder, pathTarget: "" };
  if (mode === "search" && !quick) lastQueryRef.current = query;

  const [action, setAction, actionLeaving, actionReset] = useLayerState<{ hit: SearchHit; items: ReturnType<typeof buildActions>; idx: number }>(null);
  const [renameModal, setRenameModal, renameLeaving] = useLayerState<{ path: string; name: string }>(null);
  const [newFolderModal, setNewFolderModal, folderLeaving] = useLayerState<{ parent: string; name: string }>(null);
  // Destructive actions get an in-panel sheet rather than a native dialog:
  // a native one steals the foreground, and the launcher hides on focus loss,
  // so the confirmation could outlive the window it belongs to.
  const [confirmSheet, setConfirmSheet, confirmLeaving] = useLayerState<
    { title: string; body: string; ok: string; run: () => void }
  >(null);

  const [clipboard, setClipboard] = useState<ClipboardItem[]>([]);
  const [clipSel, setClipSel] = useState(0);
  const [windows, setWindows] = useState<WindowInfo[]>([]);
  const [winSel, setWinSel] = useState(0);
  // Rows on their way out of a panel. They stay in their list until the exit
  // beat finishes; dropping them first made everything below jump up a row.
  const [leaving, setLeaving] = useState<string[]>([]);
  const [winMenu, setWinMenu, winLeaving] = useLayerState<{ info: WindowInfo; items: { id: string; label: string; icon: string; act: () => void }[]; idx: number }>(null);
  const [notes, setNotes] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // The two tool panels scroll inside their own port; `listRef` never pointed
  // at either of them, so ↑↓ moved a cursor nobody could see.
  const clipRef = useRef<HTMLDivElement>(null);
  const winRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  const toastTimer = useRef<number | null>(null);
  const toastHold = useRef<number | null>(null);
  // What is on screen right now, for the callback below: a message arriving
  // while the pill is settled *replaces* it (short re-arrival), while one
  // arriving after it started leaving is a fresh arrival.
  const toastUp = useRef(false);
  const toastLeaving = useRef(false);
  const qsTimer = useRef<number | null>(null);
  // Notes are saved after typing pauses, not on every keystroke: each save
  // rewrites the whole settings file, and a paragraph is a few hundred writes.
  const notesTimer = useRef<number | null>(null);
  // Every context read answers "where is the dialog now". They are async and
  // they overlap — the one issued before a jump can land after it and drag the
  // box back to the previous folder, which then resolves the next relative
  // path against the wrong place. Only the newest answer may apply.
  const qsSeq = useRef(0);
  const [narrow, setNarrow] = useState(false);
  const [tight, setTight] = useState(false);
  // Last value written for each flag, so the resize observer only pays for a
  // synchronous render when the width class actually flips (K-266).
  const narrowRef = useRef(false);
  const tightRef = useRef(false);
  // Icon cache lives in a ref so the loader callback stays stable.
  const iconCache = useRef<Record<string, string>>({});
  const iconPending = useRef<Set<string>>(new Set());

  // The toast leaves the way it arrived: `toastOut` flips first, the CSS exit
  // runs for --dur-fast, and only then is the node dropped. Two timers are
  // tracked separately because a second message can arrive while the first is
  // still leaving — the hold has to restart from the new text, and the exit
  // timer from that hold, never from the previous message's clock.
  const showToast = useCallback((msg: string, kind: ToastKind = "ok") => {
    if (toastHold.current) window.clearTimeout(toastHold.current);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    // Settled pill + new message = replacement, not arrival.
    const replacing = toastUp.current && !toastLeaving.current;
    // Measured before the commit: after it the box is already the new width,
    // which is exactly the frame `widthFlight` has to interpolate from.
    pillFrom.current = replacing ? (pillRef.current?.getBoundingClientRect().width ?? 0) : 0;
    setToastRenew(replacing);
    toastUp.current = true;
    toastLeaving.current = false;
    setToastOut(false);
    setToast(msg);
    setToastKind(kind);
    setToastSeq((n) => n + 1);
    toastHold.current = window.setTimeout(() => {
      setToastOut(true);
      toastLeaving.current = true;
      toastTimer.current = window.setTimeout(() => {
        setToast(null);
        toastUp.current = false;
        toastLeaving.current = false;
      }, TOAST_EXIT_MS);
    }, TOAST_HOLD[kind]);
  }, []);

  // The replacement's words land in one commit, so the pill's box changes in one
  // frame: measured 1.26.0, 「已复制路径」86 px → 「已复制带引号路径」122 px, both
  // edges moving 18 px outward while the 3 px nudge said "same pill". The width
  // rides the same --dur-fast beat as that nudge.
  useLayoutEffect(() => {
    if (!toastSeq) return;
    widthFlight(pillRef.current, pillFrom.current);
  }, [toastSeq]);

  // Result-row height. The moving selection highlight is positioned in JS, so
  // the height has to be a number here and not only a CSS rule; it is written
  // onto `.shell` as `--row-h` so the stylesheet and the highlight cannot
  // drift apart. Compact mode wins over the style's own rhythm.
  const styleId = normalizeStyle(settings?.style);
  const rowH = settings?.compactMode ? 38 : STYLE_ROW_H[styleId];
  // The app browser lists names only — no subtitle, no meta column — so the
  // result-row rhythm leaves a band of empty space above and below every name
  // and only five apps fit where seven could. Browsing is a scanning task, so the
  // app rows ride tighter; the results list keeps the style's own height.
  const appRowH = Math.max(34, Math.round(rowH * 0.78));
  // Re-render on language change so every t() call below picks up the new one.
  const lang = useLang();
  void lang;

  // ---- update check ----
  const [updateFound, setUpdateFound] = useState<FoundUpdate | null>(null);
  // The banner stays a one-line strip until the user asks for the actions.
  const [updOpen, setUpdOpen] = useState(false);
  // Closing the strip is an exit like any other: the node has to stay on stage
  // for one beat (see `dismissUpdate`).
  const [updLeaving, setUpdLeaving] = useState(false);
  const updRef = useRef<HTMLDivElement>(null);
  // The job is the backend's, not this card's: the same transfer is shown by the
  // Quick Switch card and by the settings page, and it survives the launcher
  // being hidden and shown again (that is what `useUpdateJob` is for).
  const updJob = useUpdateJob();

  /** Silent update check; the banner flips on only when something is found. */
  const runUpdateCheck = useCallback(() => {
    return api
      .buildInfo()
      .then((b) => checkForUpdate(b.version).then((r) => ({ r, current: b.version })))
      .then(({ r, current }) => {
        // Clearing on "no update" matters as much as showing: a banner left
        // over from a previous version must not survive a clean check.
        setUpdateFound(r.hasUpdate ? foundUpdate(current) : null);
      })
      .catch(() => {});
  }, []);

  const dismissUpdate = useCallback(() => {
    // A running transfer is not dismissible: hiding the banner would hide the
    // only place its progress and its 取消 button are shown. Rust refuses to
    // forget it for the same reason.
    if (updJob?.status === "downloading") return;
    // The strip is a bar that pushes the whole list down, so closing it has the
    // same problem a deleted settings row has: `setUpdateFound(null)` in one
    // commit and everything below jumps up by the bar's height, with nothing on
    // screen saying why. Collapse it on the exit beat first — measured on the
    // 1.22.0 build, the banner is 40 px and the list moved 40 px in 0 ms.
    const el = updRef.current;
    const finish = () => {
      clearFoundUpdate();
      setUpdateFound(null);
      setUpdOpen(false);
      setUpdLeaving(false);
      void dismissUpdateJob();
    };
    if (!el || still()) {
      finish();
      return;
    }
    setUpdLeaving(true);
    exitRow(el, finish);
  }, [updJob?.status]);

  // A job that appears — started here, in Quick Switch, in the settings window,
  // or already running when this window was hidden and shown again — opens the
  // card by itself. The strip stays a working toggle afterwards, so a transfer
  // can be folded away to give the list its room back.
  useEffect(() => {
    if (updJob) setUpdOpen(true);
  }, [updJob?.id, updJob?.status]);

  // ---- theme + settings bootstrap ----
  useEffect(() => {
    api.getSettings().then((s) => {
      setSettings(s);
      applyTheme(s);
      setNotes(s.quickNotes || "");
      // Update check: a previous result may still be pending, and a fresh
      // one runs on startup when the settings ask for it. All async and
      // silent — the banner appears only when something was actually found.
      // The stored record is filtered against the running version, otherwise
      // a banner for the version that has just been installed never goes away.
      void api.buildInfo().then((b) => {
        const fu = foundUpdate(b.version);
        if (fu) setUpdateFound(fu);
      });
      if (shouldCheckAtStartup(s)) {
        void runUpdateCheck();
      }
    });
    api.indexStatus().then((st) => setStatus({ state: st.state, count: st.count, scanned: st.scanned }));
    // The clipboard history is fetched when the panel is opened, not here: the
    // first screen is search, and nothing on it reads this list. It used to run
    // on every launch anyway, adding an IPC round trip and a full re-render to
    // the window the user is waiting for.
  }, []);

  // Periodic re-check while running: daily/weekly modes catch up here even
  // if the machine hibernates through several startup windows.
  useEffect(() => {
    if (!settings || settings.updateCheck === "off") return;
    const id = window.setInterval(() => void runUpdateCheck(), 4 * 3600_000);
    return () => window.clearInterval(id);
  }, [settings?.updateCheck, runUpdateCheck]);

  function applyTheme(s: Settings) {
    // Language first: every label below is translated at render time.
    setLang(s.language);
    const themeName = resolveTheme(s.theme);
    document.documentElement.setAttribute("data-theme", themeName);
    document.documentElement.setAttribute("data-anim", s.animations ? "on" : "off");
    // Style layer before colours: it only writes shape tokens, but it has to
    // be in place before the first paint of this window.
    applyStyle(s.style);
    // Per-element colour overrides (empty value = theme default).
    applyColors(s, themeName);
    applyWindowChrome(s);
  }

  // Chromium (WebView2) owns a few accelerators we never want here: Ctrl+F and
  // Ctrl+G open its built-in find bar, a separate popup window that lands on
  // top of the Quick Switch box and searches our own UI text (the result list
  // labels) instead of anything the user cares about. Ctrl+P would open a print
  // dialog. Swallowing them in the capture phase stops the browser default
  // while leaving our own key handling untouched.
  useEffect(() => {
    const block = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "f" || k === "g" || k === "p") e.preventDefault();
    };
    window.addEventListener("keydown", block, true);
    return () => window.removeEventListener("keydown", block, true);
  }, []);

  /** Re-read where the attached dialog stands, and what is inside it. */
  const loadQsContext = useCallback(() => {
    const s = ++qsSeq.current;
    void api
      .qsContext()
      .then((c) => {
        // A newer read was issued while this one was in flight (a jump just
        // happened, most likely): its answer is the stale one.
        if (s !== qsSeq.current) return;
        if (c.home) setQsHome(c.home);
        if (c.folder) setQsFolder(normFolder(c.folder));
        setQsKids(c.children || []);
      })
      .catch(() => {});
  }, []);

  const listenEvents = useCallback(async () => {
    const win = getCurrentWebviewWindow();
    const un = await win.listen("launcher://shown", async () => {
      // Two settings meet here. "记住上次查询" restores the previous text,
      // "隐藏时清空查询" starts blank; the settings page keeps them mutually
      // exclusive, and blank wins if an old config still has both.
      const restore = !settingsRef.current?.clearQueryOnHide && settingsRef.current?.rememberLastQuery ? lastQueryRef.current : "";
      if (restore) setQuery(restore);
      else if (settingsRef.current?.clearQueryOnHide) setQuery("");
      enterMode("search");
      setQuick(false);
      // Reset, not a dismissal: the window is parked and about to be shown, so
      // the layers have to be gone before the first painted frame.
      menuReset(false);
      actionReset();
      // Leave Quick Switch mode in the same recalc as the pose flip, so the
      // launcher's enter transition applies from the parked state instead of
      // being suppressed by `.shell[data-qs="true"]` for one commit.
      shellRef.current?.setAttribute("data-qs", "false");
      requestAnimationFrame(() => shellRef.current?.setAttribute("data-enter", "false"));
      setTimeout(() => inputRef.current?.focus(), 30);
      // Empty query → backend returns favorites + most-used + commands.
      try {
        const res = await api.search(restore);
        setHits(res.hits);
        setResStat(searchStat(res));
        setSelected(0);
        setHint(res.hint ?? null);
        loadIcons(res.hits);
      } catch {
        /* ignore */
      }
    });
    const uh = await win.listen("launcher://hiding", () => {
      // Park the card at the hidden state while the window is still invisible,
      // so the next show starts from the correct first frame (no flash).
      shellRef.current?.setAttribute("data-enter", "true");
    });
    const u2 = await win.listen("launcher://mode", (e: any) => {
      if (e.payload === "quickSwitch") {
        setQuick(true);
        enterMode("search");
        menuReset(false);
        actionReset();
        setTimeout(() => inputRef.current?.focus(), 30);
      }
    });
    const u3 = await win.listen("index://progress", () => {
      // A walk reports once a second for ~11 minutes, and each report costs a
      // round trip plus a full re-render of this window. While the user has a
      // query on screen that is pure interference — the scanned counter is
      // decoration, not information they act on.
      if (queryRef.current) return;
      api.indexStatus().then((s) => setStatus({ state: s.state, count: s.count, scanned: s.scanned }));
    });
    const u4 = await win.listen("index://done", () => {
      api.indexStatus().then((s) => setStatus({ state: s.state, count: s.count, scanned: s.scanned }));
      // The answer changes when the walk ends: what is on screen was ranked
      // against a partial index and may still carry the "results fill in as the
      // index grows" sentence, which stayed there for as long as nobody typed
      // again. Ask the same question once more.
      const q = queryRef.current;
      if (q) void runSearchRef.current?.(q);
    });
    const u5 = await win.listen("clipboard://changed", () => api.clipboardList().then(setClipboard));
    const u6 = await win.listen("settings://changed", (e: any) => {
      const s: Settings = e.payload;
      setSettings(s);
      applyTheme(s);
      // A feature switch can change what the same query resolves to (e.g. a
      // tool family turned off). Re-ask now instead of leaving the previous
      // rows on screen until the user edits the query.
      const q = queryRef.current;
      if (q) void runSearchRef.current?.(q);
    });
    const u7 = await win.listen<string[]>("quickswitch://show", (e) => {
      setQuick(true);
      enterMode("search");
      setQuery("");
      setHits([]);
      actionReset();
      menuReset(false);
      setQsDirs(Array.isArray(e.payload) ? e.payload : []);
      setDirSel(0);
      // A new dialog means a new location — drop the old one so relative
      // paths cannot quietly aim at the previous session's folder.
      setQsFolder(null);
      setQsKids([]);
      // Read where the dialog stands up front: the first keystroke already
      // needs it, and waiting for that keystroke costs a round trip.
      loadQsContext();
      // Synchronously, not in a rAF: the window is shown ~40 ms from now and a
      // hidden window's rAF is throttled, so the flip could land *after*
      // `show()` — the box then painted its hidden pose (opacity 0) first.
      //
      // `data-qs` goes in the same style recalc, ahead of the pose flip. It is
      // otherwise written by the React commit, one task later, and until then
      // the card still carries the launcher's 200 ms fade: dropping the pose
      // first started that fade, and the window appeared mid-ramp — a flash on
      // the first Quick Switch of a session.
      shellRef.current?.setAttribute("data-qs", "true");
      shellRef.current?.setAttribute("data-enter", "false");
      // Tell the backend it may show the window now. A macrotask, not a
      // microtask: React commits the render that follows `setQuick(true)` after
      // this handler returns, and the window is still hidden — a rAF would be
      // throttled there and could never arrive.
      window.setTimeout(() => void api.qsReady(), 0);
      setTimeout(() => inputRef.current?.focus(), 30);
    });
    const u9 = await win.listen("quickswitch://moved", () => {
      // The dialog moved on its own (the user came back from Explorer), so
      // the box has to follow or it would resolve paths against the old
      // folder. It navigates asynchronously, hence the short wait.
      if (qsTimer.current) window.clearTimeout(qsTimer.current);
      qsTimer.current = window.setTimeout(loadQsContext, 350);
    });
    const u10 = await win.listen("quickswitch://skipped", (e: any) => {
      // 1.4.0 decides by where the user came back from, which is invisible on
      // screen: without a word, "we deliberately did not move" and "the jump is
      // broken" look exactly the same.
      if (e.payload === "other-app") showToast(t("刚才经过了其它程序，所以目录没有跳转"), "warn");
      // Explorer was in front but its folder could not be read — say so
      // instead of leaving the user with a jump that silently did nothing.
      else if (e.payload === "no-record") showToast(t("没读到资源管理器里的目录，可以手动输入路径"), "warn");
    });
    const u8 = await win.listen("quickswitch://jump", () => {
      const st = qsRef.current;
      if (!st.quick) return;
      // A resolved folder beats the result list: if the box is showing one,
      // that is what the user is aiming at.
      const target =
        st.pathTarget ||
        (st.query === "" ? recentDirs(st.qsDirs, st.qsFolder)[st.dirSel] : st.hits[st.selected]?.path);
      if (target) qsJumpRef.current(target, true);
    });
    const u11 = await win.listen<string[]>("quickswitch://resume", (e) => {
      // The same session coming back: a modal question on the dialog was
      // answered, a minimised dialog was restored, or the global launcher was
      // closed. Switch to Quick Switch mode but keep the box as it was — an
      // empty query, a cleared list and a replayed enter animation here read
      // as the box blinking on every round trip.
      setQuick(true);
      enterMode("search");
      menuReset(false);
      actionReset();
      if (Array.isArray(e.payload)) setQsDirs(e.payload);
      loadQsContext();
      // Same reason as `quickswitch://show`: the mode attribute lands with the
      // React commit, the pose flip is immediate.
      shellRef.current?.setAttribute("data-qs", "true");
      shellRef.current?.setAttribute("data-enter", "false");
      window.setTimeout(() => void api.qsReady(), 0);
      setTimeout(() => inputRef.current?.focus(), 30);
    });
    const u12 = await win.listen("quickswitch://focus", () => {
      // The hotkey while the box is on screen: same session, no reset — just
      // the keyboard back in the input. The window itself is raised and focused
      // on the Rust side; give it a beat before stealing focus inside the page,
      // otherwise the webview has not taken the focus yet and the caret lands
      // nowhere.
      menuReset(false);
      actionReset();
      setTimeout(() => {
        inputRef.current?.focus();
        const n = inputRef.current?.value.length ?? 0;
        inputRef.current?.setSelectionRange(n, n);
      }, 60);
    });
    return () => [un, u2, u3, u4, u5, u6, u7, u8, u9, u10, u11, u12, uh].forEach((f) => f());
  }, [loadQsContext]);

  useEffect(() => {
    let off: (() => void) | undefined;
    listenEvents().then((fn) => { off = fn; });
    return () => off?.();
  }, [listenEvents]);

  // ---- resize observer for narrow layout ----
  // The observer fires after layout but *before* paint, yet a plain `setState`
  // there is only scheduled: React renders it after the frame has already been
  // painted. That one frame is where the breakpoint jump lived — the CSS clamp
  // (`32%`) had already recomputed against the new window width while the panel
  // was still mounted on the wide layout, so the strip showed at 195 px for a
  // frame before the drawer started closing (K-266). Two halves close it:
  //   · the slot's wide size is a pixel value written here every measure, so the
  //     recalc that resizes the window still reads the *previous* width and the
  //     drawer has somewhere to start from (a `%` would hand it the new one);
  //   · a media query at the same breakpoint closes the slot in that same
  //     recalc, so the drawer is already leaving on the first frame.
  // `flushSync` keeps the width class, the mount decision and `aria-hidden` in
  // that frame too. Both flags are flips only: writing the same value would
  // re-render the whole launcher on every frame of a drag.
  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const measure = () => {
      const body = bodyRef.current;
      if (body) {
        const w = Math.round(Math.min(288, Math.max(200, body.clientWidth * 0.32)));
        const h = Math.round(Math.min(208, Math.max(142, body.clientHeight * 0.4)));
        el.style.setProperty("--slot-w", `${w}px`);
        el.style.setProperty("--slot-h", `${h}px`);
      }
      const nextNarrow = el.clientWidth < 700;
      // The footer's search hint is a whole sentence while the index builds.
      // Below this width it cannot sit beside the count and the two buttons
      // without one of them being clipped by the row, so it steps aside.
      const nextTight = el.clientWidth < 900;
      const flips =
        (nextNarrow !== narrowRef.current) || (nextTight !== tightRef.current);
      if (!flips) return;
      flushSync(() => {
        narrowRef.current = nextNarrow;
        tightRef.current = nextTight;
        setNarrow(nextNarrow);
        setTight(nextTight);
      });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  const loadIcons = useCallback((list: SearchHit[]) => {
    // Only the visible rows need an icon: decoding 60 PNGs on every
    // keystroke was a major source of lag while typing.
    const paths = list
      .slice(0, 16)
      .filter((h) => (h.kind === "file" || h.kind === "folder" || h.kind === "app" || h.kind === "favorite" || h.kind === "run") && h.path)
      .map((h) => h.path as string)
      .filter((p) => !iconCache.current[p] && !iconPending.current.has(p));
    if (!paths.length) return;
    paths.forEach((p) => iconPending.current.add(p));
    api.iconsFor(paths, 32).then((map) => {
      paths.forEach((p) => iconPending.current.delete(p));
      iconCache.current = { ...iconCache.current, ...map };
      // Keep the cache bounded: a long session would otherwise keep every
      // base64 PNG it ever saw.
      const keys = Object.keys(iconCache.current);
      if (keys.length > 512) {
        const keep = new Set(keys.slice(keys.length - 512));
        const next: Record<string, string> = {};
        for (const k of keys) if (keep.has(k)) next[k] = iconCache.current[k];
        iconCache.current = next;
      }
      setIcons(iconCache.current);
    }).catch(() => {
      paths.forEach((p) => iconPending.current.delete(p));
    });
    // `iconCache` is read through a ref on purpose: keeping this callback
    // stable is what stops the "icons arrived -> search again -> icons
    // arrived" feedback loop that kept the launcher busy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The app browser lists the whole catalogue, so its icons are fetched in
  // batches instead of the 16-row window search uses — otherwise the first
  // screen shows pictures and the rest of the list falls back to one glyph.
  useEffect(() => {
    if (mode !== "apps" || !apps.length) return;
    let cancelled = false;
    const want = apps
      .map((a) => a.lnk || a.target)
      .filter((p) => p && !iconCache.current[p]);
    const batches: string[][] = [];
    for (let i = 0; i < want.length; i += 40) batches.push(want.slice(i, i + 40));
    void (async () => {
      for (const batch of batches) {
        if (cancelled) return;
        try {
          const map = await api.iconsFor(batch, 32);
          if (cancelled) return;
          iconCache.current = { ...iconCache.current, ...map };
          setIcons(iconCache.current);
        } catch {
          // A failed batch keeps the glyph for those rows; the list still works.
        }
      }
    })();
    return () => { cancelled = true; };
  }, [mode, apps]);

  // ---- Quick Switch path navigation ----
  // The attached box is sized in whole rows by the backend, so the list must
  // never claim more rows than the window was given.
  // Matches the slider in the settings page (1..8).
  const qsRows = Math.max(1, Math.min(8, settings?.qsVisibleRows || 3));

  // What the typed text means right now: the folder it resolves to, plus the
  // real subfolders that complete a half-typed name.
  const plan = useMemo(() => {
    const s = query;
    if (!quick || !s || !isPathLike(s)) return null;
    // Without a known location, only absolute input can be trusted — `..`
    // aimed at the wrong folder is worse than no path mode at all.
    const v = s.trim();
    const homeish = v === "~" || v.startsWith("~/") || v.startsWith("~\\");
    const absolute = /^[A-Za-z]:/.test(v) || /^[\\/]/.test(v) || homeish;
    if (!qsFolder && !absolute) return null;
    if (homeish && !qsHome) return null;
    const raw = resolvePath(s, qsFolder, qsHome);
    if (!raw) return null;
    const endsSep = /[\\/]$/.test(s);
    const segs = trimEnd(s).split(/[\\/]/);
    const last = segs[segs.length - 1] || "";
    const head = segs.slice(0, -1).join("\\");
    let candidates: string[] = [];
    // Set when the name was typed inside the current folder but matches
    // nothing in it — the target is then a guess, so it is shown as such.
    let tentative = false;
    // Completing only makes sense one level below where the dialog stands;
    // deeper input resolves directly instead.
    if (!endsSep && last && last !== ".." && last !== "." && !/^[A-Za-z]:$/.test(last)) {
      const headResolved = resolvePath(head, qsFolder, qsHome);
      if (headResolved && qsFolder && sameFolder(headResolved, qsFolder)) {
        candidates = matchKids(qsKids, last).slice(0, qsRows);
        tentative = candidates.length === 0;
      }
    }
    return { raw, candidates, tentative };
  }, [query, quick, qsFolder, qsHome, qsKids, qsRows]);

  // The folder Enter / → would take the dialog to.
  //
  // A bare name is the one case the path rules deliberately leave alone: the
  // box stands in a folder, so its subfolders answer first. `folderMatches`
  // returns nothing for paths and for `ext:`-style syntax, which keeps their
  // meanings intact; when nothing matches, the index results show through as
  // before.
  const qsFolderAll = useMemo(
    () => (quick && !plan ? folderMatches(qsKids, query) : []),
    [quick, plan, qsKids, query],
  );

  /**
   * Move the dialog to `target` and re-read where it ended up.
   *
   * The box records the target itself, not just what the dialog later reports:
   * the dialog's address bar is not always readable, but we always know what
   * we asked for, so navigation keeps working even on a stubborn dialog. The
   * re-read happens on a delay because the dialog navigates asynchronously.
   */
  const qsJump = useCallback(async (target: string, move = false) => {
    if (!target) return;
    setQuery("");
    setHits([]);
    setSelected(0);
    setDirSel(0);
    if (move) setQsFolder(normFolder(target));
    setQsKids([]);
    // Not awaited: the navigation itself takes ~200ms of injected keystrokes
    // and the box must stay responsive while it happens.
    void api.quickSwitchApply(target);
    if (qsTimer.current) window.clearTimeout(qsTimer.current);
    qsTimer.current = window.setTimeout(loadQsContext, 300);
  }, [loadQsContext]);
  qsJumpRef.current = qsJump;

  // ---- search ----
  const runSearch = useCallback(
    async (q: string) => {
      const s = ++seq.current;
      try {
        const res = await api.search(q);
        if (s !== seq.current) return;
        // The backend gave up on this query because a newer keystroke had
        // already started: its (empty) hit list is not an answer.
        if (res.aborted) return;
        setHits(res.hits);
        setResStat(searchStat(res));
        setSelected(0);
        setHint(res.hint ?? null);
        loadIcons(res.hits);
      } catch {
        /* ignore */
      }
    },
    [loadIcons],
  );
  runSearchRef.current = runSearch;

  useEffect(() => {
    // A typed path resolves locally, so skip the search round trip entirely.
    if (quick && isPathLike(query)) {
      setSelected(0);
      return;
    }
    const id = window.setTimeout(() => runSearch(query), 35);
    return () => window.clearTimeout(id);
  }, [query, runSearch, quick]);

  // Empty search: favorites get their own horizontal strip. Keeping them out
  // of the keyboard list is what frees the vertical space for recents — eight
  // favorite rows used to push history below the fold.
  const showFavStrip = mode === "search" && !quick && query === "";
  const favHits = useMemo(
    () => (showFavStrip ? hits.filter((h) => h.kind === "favorite") : []),
    [hits, showFavStrip],
  );
  // The band folds by height, so its contents still have to occupy that height
  // while it folds. `favHits` empties on the first keystroke, which dropped the
  // band 81 → 43 px in one frame and cut the labels across their middle before
  // anything faded (measured on the first 1.26.0 build: the track resolved to
  // 43 px with `grid-template-rows: 0fr`, because a flex track's minimum is its
  // content). Keep the last non-empty set mounted until the fold is over: it is
  // `pointer-events: none` and `aria-hidden` in that state.
  const favKeep = useRef<SearchHit[]>([]);
  if (favHits.length > 0) favKeep.current = favHits;
  const favShown = favHits.length > 0 ? favHits : favKeep.current;

  // The app browser. Buckets come from the backend (`initial`, pinyin for a
  // Chinese name), and each bucket is sorted by the interface language so the
  // letters stay contiguous — a list sorted by system collation alone would
  // scatter the same letter down the panel.
  const appHits = useMemo<SearchHit[]>(() => {
    if (mode !== "apps") return [];
    const q = query.trim().toLowerCase();
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    // While filtering, a name that *starts* with what was typed outranks one
    // that merely contains it — otherwise typing `adobe` buries Adobe Acrobat
    // under every app whose path happens to have the letters somewhere.
    const rows = (q
      ? apps.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            a.target.toLowerCase().includes(q) ||
            a.lnk.toLowerCase().includes(q),
        )
      : apps.slice()
    )
      .map((a) => {
        const head = (a.initial || "").toUpperCase() || (/^[a-z0-9]/i.test(a.name) ? a.name[0].toUpperCase() : "#");
        const lead = q && a.name.trim().toLowerCase().startsWith(q) ? 0 : 1;
        return { a, head, lead };
      })
      .sort((x, y) =>
        x.lead !== y.lead
          ? x.lead - y.lead
          : x.head === y.head
            ? collator.compare(x.a.name, y.a.name)
            : x.head < y.head
              ? -1
              : 1,
      );
    const built = rows.map(({ a, head }) => {
      // The `.lnk` path is the same noise for every start-menu entry ("…\Start
      // Menu\Programs\7-Zip\7-Zip File Manager.lnk"). What a reader can use is
      // the program's own top folder under the Start Menu — not the inner
      // subfolder, which is often just "Tools", and not the app's own name
      // repeated under itself. The container's name is never spelled out: the
      // segment two places after "Start Menu" is the app folder whatever the
      // containers are called in this language.
      const parts = a.lnk.split(/[\\/]/);
      const sm = parts.findIndex((p) => p.toLowerCase() === "start menu");
      const folder = sm >= 0 ? parts[sm + 2] ?? "" : "";
      const group = a.source === "uwp" || /\.\w+$/.test(folder) || folder.toLowerCase() === a.name.trim().toLowerCase()
        ? ""
        : folder;
      return {
        id: a.id,
        kind: "app" as const,
        title: a.name,
        subtitle: group,
        path: a.lnk || a.target,
        icon: a.icon ?? null,
        score: 0,
        badge: null,
        // `source` rides along because "run as administrator" is offered from
        // it: a Store app has no such verb. `subEmpty` marks a row whose second
        // line is deliberately blank — without it the row would fall back to
        // printing the shortcut's own path.
        meta: { section: head, source: a.source, subEmpty: !group },
      };
    });

    // Programs opened from the launcher ride above the buckets while the filter
    // box is empty. Each one moves rather than repeats: the same program twice
    // in one list reads as two programs. A bucket left empty by the move drops
    // its letter with it. The head is set here rather than in `segRows` because
    // the same row carries a letter everywhere else.
    if (q || !recentRows.length) return built;
    const rank = new Map<string, number>();
    recentRows.forEach((r) => {
      const key = r.path.toLowerCase();
      if (r.kind === "app" && !rank.has(key)) rank.set(key, rank.size);
    });
    if (!rank.size) return built;
    const pinned: { h: SearchHit; at: number }[] = [];
    const rest: SearchHit[] = [];
    const seen = new Set<string>();
    built.forEach((h) => {
      const key = (h.path ?? "").toLowerCase();
      const at = rank.get(key);
      if (at === undefined || seen.has(key) || pinned.length >= RECENT_APPS) {
        rest.push(h);
        return;
      }
      seen.add(key);
      pinned.push({ h: { ...h, meta: { ...(h.meta ?? {}), section: "recentApps" } }, at });
    });
    pinned.sort((x, y) => x.at - y.at);
    return [...pinned.map((p) => p.h), ...rest];
  }, [apps, mode, query, recentRows]);

  const navHits = useMemo(
    () =>
      mode === "apps"
        ? appHits
        : (showFavStrip ? hits.filter((h) => h.kind !== "favorite") : hits).filter(
            // Quick Switch is filling in a file dialog: a row that starts a program
            // has no place in it, and Enter there must never run anything.
            (h) => !quick || h.kind !== "run",
          ),
    [hits, showFavStrip, quick, mode, appHits],
  );

  /**
   * The empty screen and the app browser are lists with section heads, not a
   * flat run of rows. The grouping is data — the backend tags a row with
   * `meta.section` — so a head is drawn exactly where the section changes and
   * never twice; the app browser uses the bucket letter itself as its head.
   */
  const segRows = useMemo(() => {
    const labels: Record<string, string> = {
      recent: t("最近打开"),
      recentApps: t("最近使用"),
      frequent: t("常用"),
      command: t("命令"),
    };
    const out: { key: string; head?: string; hit?: SearchHit; i?: number }[] = [];
    let prev = "";
    // 分组盒的 key 不许带索引。带着索引时，同一个分组只要在列表里的位置挪一格，
    // 这一盒就整块重挂，盒里的行全部重建 —— 1.28.0 基线（1.27.0 产物，1120×780）：
    // 筛一次 "a"→"ab"，60 行里只有 8 个 DOM 节点活下来，另外 52 个被丢掉重做，
    // 每敲一个字都如此。行本身早就以命中 id 作 key（`renderRow`），被索引打散的
    // 是外面这层盒子，所以「格子没动、格子里的东西换了」在线上是真的。
    const runs = new Map<string, number>();
    navHits.forEach((h, i) => {
      const raw = typeof h.meta?.section === "string" ? (h.meta.section as string) : "";
      const head = labels[raw] ?? (mode === "apps" ? raw : "");
      if (head && raw !== prev) {
        const n = (runs.get(raw) ?? 0) + 1;
        runs.set(raw, n);
        out.push({ key: `head:${raw}#${n}`, head });
      }
      prev = raw;
      out.push({ key: h.id, hit: h, i });
    });
    return out;
    // `lang` is a dependency so the labels follow the interface language.
  }, [navHits, mode, lang]);

  /**
   * The same rows, folded into one box per section.
   *
   * A sticky label can only be *pushed out* by the end of its own run if that run
   * is a box: `position: sticky` is constrained by its containing block, and in a
   * flat list every label is a sibling of every row, so each one sticks to the
   * port forever. Measured on 1.12.0: at the 最近打开 → 常用 boundary both labels
   * sat at top 73.9 with nothing moving — the one on top simply covered the other,
   * so the heading under the port swapped without a pixel of travel. Wrapping each
   * section restores the handover: the outgoing label rides up with its last rows
   * while the incoming one arrives from below.
   */
  const segGroups = useMemo(() => {
    const out: { key: string; head: string; rows: { h: SearchHit; i: number }[] }[] = [];
    for (const r of segRows) {
      if (r.head) out.push({ key: r.key, head: r.head, rows: [] });
      if (r.hit && r.i != null) {
        // A run with no section of its own still needs a box to live in.
        if (!out.length) out.push({ key: "head:none", head: "", rows: [] });
        out[out.length - 1].rows.push({ h: r.hit, i: r.i });
      }
    }
    return out;
  }, [segRows]);

  // Folders claim rows first but not all of them: someone typing the start of a
  // file name should still see a file or two underneath, otherwise matching
  // folders read as "no files at all". Both kinds share the row budget the
  // window was sized for, so the panel keeps its height.
  const qsDirCap = qsFolderAll.length && navHits.length ? Math.max(1, Math.ceil(qsRows / 2)) : qsRows;
  const qsFolderHits = useMemo(() => qsFolderAll.slice(0, qsDirCap), [qsFolderAll, qsDirCap]);
  const qsFileHits = useMemo(
    () => (qsFolderAll.length ? navHits.slice(0, Math.max(0, qsRows - qsFolderHits.length)) : []),
    [qsFolderAll.length, navHits, qsRows, qsFolderHits.length],
  );
  const qsDirN = qsFolderHits.length;

  // Where Enter / → would take the dialog: a typed path first, then the
  // selected subfolder. A file row has no destination — Enter fills its name.
  const pathTarget = plan
    ? plan.candidates.length
      ? plan.candidates[Math.min(selected, plan.candidates.length - 1)]
      : plan.raw
    : qsDirN
      ? qsFolderHits[Math.min(selected, qsDirN - 1)]
      : "";
  qsRef.current.pathTarget = pathTarget;

  // The folder the dialog already stands in is not somewhere to go, and the
  // same place twice (case or trailing separator) is not two rows.
  const qsRecents = useMemo(() => recentDirs(qsDirs, qsFolder), [qsDirs, qsFolder]);

  // The group header belongs to the panel frame, not to the scroller: pinned
  // inside the list it slid out of view the moment recents overflowed the
  // three rows the window was sized for, leaving a column of paths with no
  // caption. Same 28px, one level up.
  const qsHeadText =
    quick && !plan
      ? query === ""
        ? qsRecents.length ? t("最近访问的目录") : ""
        : qsFolderHits.length ? t("当前目录的子文件夹") : ""
      : "";

  // ---- preview ----
  // A folder row has no file to preview; the file rows listed below the
  // folders do, and a preview for anything else would show a file the user
  // cannot see a row for.
  const selHit = selected < qsDirN ? undefined : qsDirN ? qsFileHits[selected - qsDirN] : navHits[selected];
  useEffect(() => {
    if (!selHit) {
      setPreview(null);
      return;
    }
    if (selHit.kind === "file" || selHit.kind === "folder" || selHit.kind === "favorite" || selHit.kind === "app") {
      const p = selHit.path;
      if (!p) return setPreview(null);
      const id = window.setTimeout(() => api.fileInfo(p).then(setPreview).catch(() => setPreview(null)), 40);
      return () => window.clearTimeout(id);
    }
    setPreview(null);
  }, [selHit]);

  // ---- scroll selected into view ----
  // Quick Switch keeps two selections (recents vs. the typed list), and its
  // rows are not `.row` — looking only for `data-idx` left the highlight
  // walking past the bottom of the panel with nothing scrolling.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const row =
      quick && query === ""
        ? (list.querySelector('.qs-dir[data-selected="true"]') as HTMLElement | null)
        : (list.querySelector(`[data-idx="${selected}"]`) as HTMLElement | null);
    // `nearest` parks an upward jump flush with the scroll port, which sits under
    // the sticky section label, so the label's height is part of the budget —
    // measured *before* the walk now, not corrected after an instant jump.
    const port = list.parentElement as HTMLElement | null;
    const label = list.querySelector(".ab-letter") as HTMLElement | null;
    const band =
      port && label ? Math.max(0, label.getBoundingClientRect().bottom - port.getBoundingClientRect().top) : 0;
    glideRowIntoView(port, row, band);
  }, [selected, dirSel, hits, quick, query, qsDirN, qsFileHits.length]);

  // ---- the two tool panels keep their own cursor ----
  // ↑↓ in the clipboard and window panels moves `clipSel`/`winSel`, but the
  // effect above only looks for `.row` / `.qs-dir` inside `listRef`. Neither
  // panel is in that tree: a clipboard history longer than the port had the
  // highlight walk out of sight, and Enter then copied an entry the user could
  // no longer see. `nearest` keeps a step from re-centring the whole list.
  useEffect(() => {
    if (mode !== "clipboard" && mode !== "windows") return;
    const host = mode === "clipboard" ? clipRef.current : winRef.current;
    const sel = host?.querySelector('[data-selected="true"]') as HTMLElement | null;
    // `.clip-list` is the scroll port itself, so `host` is both container and row parent.
    glideRowIntoView(host, sel);
  }, [mode, clipSel, winSel, clipboard.length, windows.length]);

  /**
   * Drop a row out of a panel: it collapses over `--dur-exit` first and the data
   * goes only afterwards (`exitRow`). Deleting from state straight away made
   * every row below jump up a full row height in one frame — measured on the
   * 1.11.0 build, the entry under the deleted one moved 43 px in the same paint
   * that removed it, with no beat at all.
   *
   * Only explicit removals come through here. Filtering — typing, a new query
   * settling — is churn, not a departure, and animating it is the bug the
   * arrival window fixed in 1.10.0 (K-186).
   */
  const leaveRow = useCallback((host: HTMLElement | null, id: string, commit: () => void) => {
    const el = host?.querySelector(`[data-leave-id="${id}"]`) as HTMLElement | null;
    if (el) setLeaving((s) => (s.includes(id) ? s : [...s, id]));
    exitRow(el, () => {
      commit();
      setLeaving((s) => s.filter((x) => x !== id));
    });
  }, []);

  /**
   * The list's top edge is where content disappears under a stuck letter band.
   * Writing the flag straight to the node keeps a scroll from re-rendering 60
   * rows; the hairline itself is CSS, faded over `--dur-exit`, so the boundary
   * appears and goes instead of switching on.
   */
  const markStuck = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    // Only a list that actually carries labels has an edge to draw: the results
    // list has no letter bands, and marking it stuck put a hairline across the
    // top of an ordinary scrolled list for no reason (1.12.0 shipped that).
    const stuck = el.scrollTop > 2 && !!el.querySelector(".ab-letter") ? "true" : "false";
    if (el.dataset.stuck !== stuck) el.dataset.stuck = stuck;
  }, []);

  /**
   * How many whole rows fit in the scroll port.
   *
   * Measured rather than fixed: the launcher is 540 tall on this machine but
   * 320 at its minimum, and the app browser carries a title bar the results
   * list does not. The 26px taken off the top is the sticky section label,
   * which covers that much of the port permanently.
   */
  const pageRows = useCallback(() => {
    const list = listRef.current;
    const port = list?.parentElement;
    if (!list || !port) return 8;
    const sample = list.querySelector(".row, .qs-dir") as HTMLElement | null;
    const rowH = sample?.offsetHeight || 34;
    return Math.max(1, Math.floor((port.clientHeight - 26) / rowH));
  }, []);

  /** Last selectable index in whichever list ↑↓ is currently driving. */
  const navLast = useCallback(() => {
    if (qsDirN || qsFileHits.length) return qsDirN + qsFileHits.length - 1;
    if (plan && plan.candidates.length) return plan.candidates.length - 1;
    return Math.max(0, navHits.length - 1);
  }, [qsDirN, qsFileHits.length, plan, navHits.length]);

  // A shorter recents list (a folder got excluded, or the dialog moved) must not
  // leave the cursor pointing past its end — Enter would then do nothing.
  useEffect(() => {
    setDirSel((s) => Math.min(s, Math.max(0, qsRecents.length - 1)));
  }, [qsRecents.length]);

  // ---- clipboard / windows panels data ----
  useEffect(() => {
    if (mode === "clipboard") api.clipboardList().then(setClipboard);
    if (mode === "windows") api.listWindows().then((w) => { setWindows(w); setWinSel(0); });
  }, [mode]);

  // A list that shrinks (an entry deleted, a window closed) must not leave the
  // cursor past its end, and a list that arrives late must not find the cursor
  // parked at -1 from a ↓ pressed while it was still empty.
  useEffect(() => {
    setClipSel((s) => Math.max(0, Math.min(s, clipboard.length - 1)));
  }, [clipboard.length]);
  useEffect(() => {
    setWinSel((s) => Math.max(0, Math.min(s, windows.length - 1)));
  }, [windows.length]);

  /**
   * Hand something to the shell and get out of the way — in that order.
   *
   * This is why clicking a result feels instant now. `ShellExecute` only
   * returns once the shell has taken the request over, and it is not quick:
   * measured on this machine, an `.exe` takes ~70ms, a URL ~120ms, "show in
   * Explorer" ~460ms and a *folder* a full 1.6s (Explorer answers over DDE).
   * The old code awaited that and *then* hid the box, so clicking a folder
   * left the launcher on screen for a second and a half while nothing
   * happened. The box now disappears on the click, and the wait happens in
   * the background.
   */
  const launch = useCallback(
    (run: () => Promise<unknown>) => {
      if (settings?.closeAfterOpen) api.hideLauncher();
      api.recordQuery(query);
      void run();
    },
    [query, settings?.closeAfterOpen],
  );

  /**
   * Favorites are opened straight from the strip, so they never need to enter
   * the keyboard list. Same launch path as a row, just without a selection.
   */
  const openFavorite = useCallback(
    (hit: SearchHit) => {
      const path = hit.path;
      if (!path) return;
      launch(() => api.openPath(path));
    },
    [launch],
  );

  /**
   * Run a typed line. The box only goes away when something actually started:
   * hiding on a name that does not resolve would look like it worked, and the
   * reason would be the one thing the user cannot see.
   */
  const runTyped = useCallback(
    async (raw: string, admin: boolean) => {
      api.recordQuery(query);
      try {
        await api.runCommand(raw, admin);
        if (settings?.closeAfterOpen) api.hideLauncher();
      } catch (err) {
        showToast(String(err), "bad");
      }
    },
    [query, settings?.closeAfterOpen, showToast],
  );

  // The installed-app browser. The catalogue is read on every open so a just
  // installed program shows up without restarting the box; the switch happens
  // first, so the panel responds on the keystroke and fills in after.
  const openApps = useCallback(() => {
    setQuery("");
    setSelected(0);
    enterMode("apps");
    api.listApps().then(setApps).catch(() => setApps([]));
    // Recents are read alongside the catalogue: a program opened from the
    // launcher a minute ago should be one keystroke away, not 200 rows down.
    api.recentList().then(setRecentRows).catch(() => setRecentRows([]));
  }, []);

  const handleCommand = useCallback(
    async (id: string) => {
      if (id === "cmd.apps") { openApps(); return; }
      if (id === "cmd.clipboard") { enterMode("clipboard"); return; }
      if (id === "cmd.notes") { enterMode("notes"); return; }
      if (id === "cmd.about") { await api.openSettingsWindow(); return; }
      await api.runBuiltin(id);
    },
    [openApps],
  );

  /**
   * The one executor for a row. Enter, double click and the preview panel's own
   * buttons all land here.
   *
   * It used to be keyboard-only: the preview drew its own "run" button with an
   * empty handler, so the same command was live on Enter and dead on the button
   * right next to it. Keeping one function is what stops that from coming back
   * the next time a hit kind gets a preview.
   */
  const runHit = useCallback(
    async (
      hit: SearchHit | undefined,
      mods: { shift?: boolean; ctrl?: boolean; admin?: boolean } = {},
    ) => {
      const { shift: shiftKey = false, ctrl: ctrlKey = false, admin: adminKey = false } = mods;
      if (!hit) return;
      // A typed command line is not a file: it has no path to open, reveal or
      // rename, and the backend decides what it means.
      if (hit.kind === "run" && hit.meta) {
        await runTyped(String(hit.meta.raw ?? hit.title), adminKey);
        return;
      }
      if (hit.kind === "calc" && hit.meta) {
        const v = String(hit.meta.display ?? hit.title);
        await api.clipboardPushText(v);
        showToast(t("已复制结果到剪贴板"));
        if (settings?.closeAfterOpen) api.hideLauncher();
        return;
      }
      if (hit.kind === "tool" && hit.meta) {
        const v = String(hit.meta.copy ?? hit.title);
        await copyToolValue(hit, v);
        showToast(t("已复制结果到剪贴板"));
        if (settings?.closeAfterOpen) api.hideLauncher();
        return;
      }
      if (hit.kind === "web" && hit.meta) {
        launch(() => api.openUrl(hit.meta!.url as string));
        return;
      }
      if (hit.kind === "command" && hit.meta) {
        const id = hit.meta.commandId as string;
        await handleCommand(id);
        // A command that opens a panel inside this box must not also close it:
        // the panel would flash and vanish with the window.
        if (settings?.closeAfterOpen && !PANEL_COMMANDS.has(id)) api.hideLauncher();
        return;
      }
      const path = hit.path;
      if (!path) return;
      // Quick Switch: move the captured file dialog instead of opening.
      if (quick) {
        api.recordQuery(query);
        // Not marked as a move: a file only fills the name box and the dialog
        // stays put; the location is re-read from the dialog either way.
        await qsJump(path);
        return;
      }
      // A `.txt` has no "runas" verb: the shell would answer with an error
      // dialog, so a hit that cannot be elevated opens normally instead.
      if (adminKey && canRunAsAdmin(hit)) {
        launch(() => api.runAsAdmin(path));
      } else if (ctrlKey && !shiftKey) {
        launch(() => api.revealPath(path));
      } else if (shiftKey) {
        launch(() => api.openWith(path));
      } else {
        launch(() => api.openPath(path));
      }
    },
    [settings, query, quick, showToast, qsJump, launch, runTyped, handleCommand],
  );

  // Enter and double click confirm whatever is selected. They call `runHit`
  // rather than carrying their own copy, so the preview buttons, the keyboard
  // and the mouse can never disagree about what a row does.
  const openSelected = useCallback(
    (shiftKey = false, ctrlKey = false, adminKey = false) =>
      runHit(selHit, { shift: shiftKey, ctrl: ctrlKey, admin: adminKey }),
    [runHit, selHit],
  );

  // ---- keyboard ----
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // While an IME is composing, Enter commits the candidate, Backspace edits
      // the pinyin and the arrows move inside the candidate window. Reaching
      // past that would jump the dialog on the Enter that was meant to type 中
      // — and on Windows the keystroke can also arrive as keyCode 229.
      if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
      // The confirmation sheet owns the keyboard while it is up, otherwise
      // Enter would reach through the scrim and open the row behind it.
      if (confirmSheet) {
        e.preventDefault();
        if (e.key === "Escape") setConfirmSheet(null);
        else if (e.key === "Enter") {
          const c = confirmSheet;
          setConfirmSheet(null);
          c.run();
        }
        return;
      }
      if (action) {
        if (e.key === "Escape") { setAction(null); return; }
        if (e.key === "ArrowDown") { e.preventDefault(); setAction((a) => a && { ...a, idx: Math.min(a.idx + 1, a.items.length - 1) }); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setAction((a) => a && { ...a, idx: Math.max(a.idx - 1, 0) }); }
        else if (e.key === "Enter") { e.preventDefault(); runAction(action.items[action.idx]); }
        // The delete row carries a "Del" badge; without this branch the badge
        // was decoration and the documented shortcut did nothing.
        else if (e.key === "Delete") {
          const del = action.items.find((i) => i.id === "del");
          if (del) { e.preventDefault(); runAction(del); }
        }
        return;
      }
      if (mode === "clipboard") return clipKeyDown(e);
      if (mode === "windows") return winKeyDown(e);

      // The app browser is one level in: Escape clears the filter first, then
      // steps back to the empty screen. It never puts the whole box away —
      // that is the search screen's Escape, one step further out. ↓↑ / ↵ / Tab
      // need no branch of their own: they already drive `navHits`.
      if (mode === "apps" && (e.key === "Escape" || (e.key === "Backspace" && !query))) {
        e.preventDefault();
        if (query) setQuery("");
        else enterMode("search");
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        if (menuOpen) setMenuOpen(false);
        // Inside Quick Switch the first Escape clears what was typed and the
        // second one puts the box away, matching how a search box behaves.
        else if (quick && query) setQuery("");
        else api.hideLauncher();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (quick && query === "") setDirSel((s) => Math.min(s + 1, Math.max(0, qsRecents.length - 1)));
        else if (qsDirN || qsFileHits.length) setSelected((s) => Math.min(s + 1, qsDirN + qsFileHits.length - 1));
        else if (plan && plan.candidates.length)
          setSelected((s) => Math.min(s + 1, plan.candidates.length - 1));
        else setSelected((s) => Math.min(s + 1, Math.max(0, navHits.length - 1)));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (quick && query === "") setDirSel((s) => Math.max(s - 1, 0));
        else setSelected((s) => Math.max(s - 1, 0));
      } else if (e.key === "PageDown" || e.key === "PageUp") {
        // A screenful at a time, measured from the port rather than fixed, so
        // the 237-row app browser and a five-row result list both page sanely.
        e.preventDefault();
        const step = pageRows() * (e.key === "PageDown" ? 1 : -1);
        if (quick && query === "") {
          setDirSel((s) => Math.max(0, Math.min(s + step, Math.max(0, qsRecents.length - 1))));
        } else {
          const last = navLast();
          setSelected((s) => Math.max(0, Math.min(s + step, last)));
        }
      } else if (mode === "apps" && query === "" && (e.key === "Home" || e.key === "End")) {
        // Only with the filter empty: once there is text in the box, Home and
        // End belong to the caret like they do in any input.
        e.preventDefault();
        setSelected(e.key === "Home" ? 0 : navLast());
      } else if (e.key === "ArrowRight") {
        // → walks into a folder. Outside Quick Switch it belongs to the caret.
        if (!quick) return;
        e.preventDefault();
        const into = pathTarget || (query === "" ? qsRecents[dirSel] : "");
        if (into) void qsJump(into, true);
      } else if (e.key === "ArrowLeft" || (e.key === "Backspace" && quick && query === "")) {
        // ← (and Backspace on an empty box, the shortcut every file picker
        // has) climbs one level. While the user is typing, both keys belong to
        // the caret. Each press goes one level up because jumping empties the
        // box again.
        if (!quick || query !== "" || !qsFolder) return;
        e.preventDefault();
        void qsJump(upOne(qsFolder), true);
      } else if (e.key === "Tab" || (e.key === "k" && e.ctrlKey)) {
        e.preventDefault();
        if (quick) {
          // Shell-style completion: Tab writes the highlighted folder into the
          // box instead of entering it, so `d` → ↓ → Tab → `Docs\Rep` walks
          // the tree without jumping in between. Ctrl+K still means actions.
          if (e.key !== "Tab") return;
          const into = pathTarget || (query === "" ? qsRecents[dirSel] : "");
          if (!into) return;
          setQuery(`${normFolder(into)}\\`);
          setSelected(0);
          setDirSel(0);
          return;
        }
        if (navHits[selected]) setAction({ hit: navHits[selected], items: buildActions(navHits[selected]), idx: 0 });
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (quick && query === "") {
          const d = qsRecents[dirSel];
          if (d) void qsJump(d, true);
          return;
        }
        // A typed path wins over the result list.
        if (quick && pathTarget) {
          void qsJump(pathTarget, true);
          return;
        }
        openSelected(e.shiftKey, e.ctrlKey || e.metaKey, e.ctrlKey && e.shiftKey);
      } else if (e.key === "," && e.ctrlKey) {
        e.preventDefault();
        api.openSettingsWindow();
      } else if (e.key === "1" && e.ctrlKey) {
        enterMode((m) => (m === "clipboard" ? "search" : "clipboard"));
      } else if (e.key === "2" && e.ctrlKey) {
        // Ctrl+1/2/3 are the three panels, in the order the pull-down lists
        // them; the badge on each menu row is only honest because of this.
        enterMode((m) => (m === "windows" ? "search" : "windows"));
      } else if (e.key === "3" && e.ctrlKey) {
        enterMode((m) => (m === "notes" ? "search" : "notes"));
      }
    },
    [
      confirmSheet,
      action,
      mode,
      navHits,
      selected,
      menuOpen,
      quick,
      query,
      qsRecents,
      dirSel,
      openSelected,
      plan,
      qsDirN,
      qsFileHits,
      pathTarget,
      qsFolder,
      qsJump,
      pageRows,
      navLast,
      // The two tool panels' handlers read these; missing from this list, the
      // window panel kept the callback from the render where its list was still
      // empty, and `min(s + 1, -1)` swallowed every ↓ (measured: ten presses,
      // the cursor never left row 0).
      clipboard,
      clipSel,
      windows,
      winSel,
      winMenu,
    ],
  );

  // The keyboard used to hang off the <input> alone, so the moment focus moved
  // to <body> — right-clicking a row, clicking a panel list, or a sheet
  // focusing its own button — every shortcut went silent while the footer kept
  // advertising them: Esc did not close the action menu, ↑↓ did not move, ↵ did
  // nothing. A window listener keeps the very same handler alive wherever focus
  // is; editable targets (search box, notes editor, rename field) still type
  // normally because their keys are handled locally and never escape unhandled.
  useEffect(() => {
    const onWindowKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented) return;
      const target = ev.target as HTMLElement | null;
      const editable =
        !!target &&
        (target.isContentEditable ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "INPUT");
      // Sheets and the action menu own the keyboard even when one of their
      // buttons holds focus; nothing else may take keys away from a text field.
      if (editable && !action && !confirmSheet) return;
      // `onKeyDown` is typed as a React handler and reads `e.nativeEvent`
      // (IME guard). Passing the DOM event straight through threw on that read,
      // which is how the first version of this fix silently did nothing — give
      // it a shim with the fields the handler actually touches.
      const shim = {
        key: ev.key,
        keyCode: ev.keyCode,
        shiftKey: ev.shiftKey,
        ctrlKey: ev.ctrlKey,
        metaKey: ev.metaKey,
        altKey: ev.altKey,
        target: ev.target,
        nativeEvent: ev,
        preventDefault: () => ev.preventDefault(),
        stopPropagation: () => ev.stopPropagation(),
      } as unknown as React.KeyboardEvent;
      onKeyDown(shim);
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [onKeyDown, action, confirmSheet]);

  // Closing a sheet or the menu puts the caret back in the box. Without this the
  // next keystroke landed on <body> and the search box looked dead until it was
  // clicked — the same bug wearing a different hat.
  useEffect(() => {
    if (!action && !confirmSheet && !menuOpen && (mode === "search" || mode === "apps")) {
      inputRef.current?.focus();
    }
  }, [action, confirmSheet, menuOpen, mode]);

  const clipKeyDown = async (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); enterMode("search"); return; }
    // `Math.min(s + 1, -1)` is -1: a ↓ pressed while the panel was still
    // asking the backend for its list dropped the cursor below zero, where no
    // row is selected at all and Enter does nothing until a click.
    if (e.key === "ArrowDown") { e.preventDefault(); setClipSel((s) => Math.max(0, Math.min(s + 1, clipboard.length - 1))); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setClipSel((s) => Math.max(0, Math.min(s - 1, clipboard.length - 1))); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const it = clipboard[clipSel];
      if (it) { await api.clipboardCopy(it.id); showToast(t("已复制到剪贴板")); api.hideLauncher(); }
    } else if (e.key === "Delete") {
      const it = clipboard[clipSel];
      if (it) {
        // The row stays on screen for one exit beat; `leaveRow` commits the
        // delete and the cursor move together, so it never points past the end.
        leaveRow(clipRef.current, it.id, () => {
          api.clipboardDelete(it.id);
          const next = clipboard.filter((x) => x.id !== it.id);
          setClipboard(next);
          // Deleting the last row used to leave the cursor past the end: no row
          // carried the highlight and Enter did nothing at all.
          setClipSel((s) => Math.max(0, Math.min(s, next.length - 1)));
        });
      }
    } else if (e.key.toLowerCase() === "p") {
      const it = clipboard[clipSel];
      if (it) { api.clipboardPin(it.id, !it.pinned); setClipboard((c) => c.map((x) => (x.id === it.id ? { ...x, pinned: !x.pinned } : x))); }
    }
  };

  // The backend has carried close/minimize/topmost/snap since 1.0, but the
  // panel only ever called `activate`, so four window commands were reachable
  // from nowhere. Tab (or right-click) now opens them on the selected row,
  // mirroring Tab-on-a-result in search mode.
  const buildWinActions = (w: WindowInfo) => [
    { id: "activate", label: t("切换到此窗口"), icon: "external", act: () => { api.activateWindow(w.hwnd); api.hideLauncher(); } },
    { id: "minimize", label: t("最小化"), icon: "minus", act: () => { api.minimizeWindow(w.hwnd); } },
    { id: "close", label: t("关闭窗口"), icon: "close", act: () => { leaveRow(winRef.current, String(w.hwnd), () => { api.closeWindow(w.hwnd); setWindows((list) => list.filter((x) => x.hwnd !== w.hwnd)); }); } },
    { id: "topmost", label: t("切换置顶"), icon: "pin", act: () => { api.toggleTopmost(w.hwnd); } },
    { id: "snap-left", label: t("贴到左半屏"), icon: "monitor", act: () => { api.snapWindow(w.hwnd, "left"); } },
    { id: "snap-right", label: t("贴到右半屏"), icon: "monitor", act: () => { api.snapWindow(w.hwnd, "right"); } },
  ];

  const openWinMenu = (w: WindowInfo) => setWinMenu({ info: w, items: buildWinActions(w), idx: 0 });

  const runWinAction = (it: { act: () => void }) => {
    setWinMenu(null);
    it.act();
  };

  const winMenuKeyDown = (e: React.KeyboardEvent) => {
    if (!winMenu) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setWinMenu(null); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); setWinMenu((m) => m && { ...m, idx: Math.min(m.idx + 1, m.items.length - 1) }); }
    else if (e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); setWinMenu((m) => m && { ...m, idx: Math.max(m.idx - 1, 0) }); }
    else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); const it = winMenu.items[winMenu.idx]; if (it) runWinAction(it); }
  };

  const winKeyDown = (e: React.KeyboardEvent) => {
    if (winMenu) { winMenuKeyDown(e); return; }
    if (e.key === "Escape") { e.preventDefault(); enterMode("search"); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setWinSel((s) => Math.max(0, Math.min(s + 1, windows.length - 1))); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setWinSel((s) => Math.max(0, Math.min(s - 1, windows.length - 1))); }
    else if (e.key === "Enter") { e.preventDefault(); const w = windows[winSel]; if (w) { api.activateWindow(w.hwnd); api.hideLauncher(); } }
    else if (e.key === "Tab" || (e.key.toLowerCase() === "k" && e.ctrlKey)) {
      e.preventDefault();
      const w = windows[winSel];
      if (w) openWinMenu(w);
    } else if (e.key.toLowerCase() === "m") {
      const w = windows[winSel];
      if (w) { api.minimizeWindow(w.hwnd); }
    }
  };

  const commitNewFolder = async () => {
    const cur = newFolderModal;
    if (!cur) return;
    const name = cur.name.trim().replace(/[\\/:*?"<>|]/g, "");
    if (!name) return;
    setNewFolderModal(null);
    try {
      const np = await api.createFolder(cur.parent, name);
      if (np) {
        showToast(t("已新建文件夹"));
        runSearch(query);
      }
    } catch {
      showToast(t("新建文件夹失败"), "bad");
    }
  };

  const commitRename = async () => {
    const cur = renameModal;
    if (!cur) return;
    const name = cur.name.trim();
    if (!name) return;
    setRenameModal(null);
    if (name === cur.path.split("\\").pop()) return;
    const np = await api.renamePath(cur.path, name);
    if (np) {
      showToast(t("已重命名"));
      runSearch(query);
    }
  };

  const runAction = async (item: { id: string; label: string }) => {
    const hit = action?.hit;
    if (!hit) return setAction(null);
    if (hit.kind === "run") {
      const raw = String(hit.meta?.raw ?? hit.title);
      setAction(null);
      switch (item.id) {
        case "run":
          await runTyped(raw, false);
          return;
        case "runadmin":
          await runTyped(raw, true);
          return;
        case "runcopy":
          await api.clipboardPushText(raw);
          showToast(t("已复制命令"));
          return;
        case "runterm":
          await api.spawnProgram("cmd.exe", `/k ${raw}`);
          api.hideLauncher();
          return;
      }
      return;
    }
    if (hit.kind === "tool" && hit.meta) {
      const fields = Array.isArray(hit.meta.fields)
        ? (hit.meta.fields as { k: string; v: string }[])
        : [];
      setAction(null);
      if (item.id === "toolcopy") {
        await copyToolValue(hit, String(hit.meta.copy ?? hit.title));
        showToast(t("已复制结果到剪贴板"));
        if (settings?.closeAfterOpen) api.hideLauncher();
        return;
      }
      const idx = item.id.startsWith("toolfield:")
        ? Number(item.id.slice("toolfield:".length))
        : NaN;
      const f = Number.isInteger(idx) ? fields[idx] : undefined;
      if (f) {
        await copyToolValue(hit, f.v);
        showToast(t("已复制到剪贴板"));
      }
      return;
    }
    if (!hit.path) return setAction(null);
    const p = hit.path;
    setAction(null);
    switch (item.id) {
      case "open": launch(() => api.openPath(p)); return;
      case "reveal": launch(() => api.revealPath(p)); return;
      case "openwith": await api.openWith(p); break;
      case "admin": launch(() => api.runAsAdmin(p)); return;
      case "copyfile": await api.copyFileRefs([p]); showToast(t("已复制文件")); break;
      case "copypath": await api.clipboardPushText(p); showToast(t("已复制路径")); break;
      case "copypathq": await api.clipboardPushText(`"${p}"`); showToast(t("已复制带引号路径")); break;
      case "copyname": await api.clipboardPushText(p.split("\\").pop() || p); showToast(t("已复制文件名")); break;
      case "checksum":
        setHashModal({ path: p, loading: true });
        api
          .fileHashes(p)
          .then((h) => setHashModal({ path: p, loading: false, ...h }))
          .catch(() => { setHashModal(null); showToast(t("计算校验和失败"), "bad"); });
        return;
      case "notepad": await api.spawnProgram("notepad.exe", p); break;
      case "term": await api.openTerminal(p); break;
      case "fav": await api.favoritesAdd(p, hit.title); showToast(t("已加入收藏夹")); api.hideLauncher(); return;
      case "newfolder": {
        setNewFolderModal({ parent: p, name: "" });
        return;
      }
      case "rename": {
        // An in-panel sheet instead of `window.prompt`: the prompt is a
        // WebView-native dialog, so it ignores every one of the four style
        // skins and appears as an OS grey box over a translucent window.
        setAction(null);
        setRenameModal({ path: p, name: p.split("\\").pop() || "" });
        return;
      }
      case "props": await api.showProperties(p); break;
      case "del": {
        setConfirmSheet({
          title: t("删除到回收站"),
          body: t("确定将 “{name}” 删除到回收站？", { name: hit.title }),
          ok: t("删除"),
          run: () => {
            void (async () => {
              const n = await api.deleteToTrash([p]);
              showToast(t("已删除 {n} 项", { n }));
              runSearch(query);
            })();
          },
        });
        return;
      }
    }
    if (settings?.closeAfterOpen && item.id !== "props" && item.id !== "openwith" && item.id !== "term")
      api.hideLauncher();
  };

  const dropdown = [
    { id: "clip", label: t("剪贴板历史"), icon: "clipboard", key: "Ctrl 1", act: () => enterMode("clipboard") },
    { id: "win", label: t("窗口切换"), icon: "window", key: "Ctrl 2", act: () => enterMode("windows") },
    { id: "note", label: t("快捷笔记"), icon: "note", key: "Ctrl 3", act: () => enterMode("notes") },
    { id: "color", label: t("颜色取色"), icon: "palette", act: async () => { const c = await api.pickColor(); await api.clipboardPushText(c.hex); showToast(t("已复制 {text}", { text: c.hex })); } },
    { id: "settings", label: t("设置…"), icon: "gear", key: "Ctrl ,", act: () => api.openSettingsWindow() },
    {
      id: "reindex",
      label: t("重建索引"),
      icon: "refresh",
      act: () => {
        // A rebuild walks every indexed drive: minutes of disk churn and
        // temporarily incomplete file results. Never do that on a stray click,
        // and use the same wording as 设置 › 索引 so the two entry points
        // cannot disagree about how dangerous this is.
        setConfirmSheet({
          title: t("重建索引"),
          body: t("重建索引会重新扫描所有索引磁盘，期间文件搜索结果可能不完整。确定继续？"),
          ok: t("继续"),
          run: () => {
            void api.rebuildIndex().then(() => showToast(t("开始重建索引")));
          },
        });
      },
    },
  ];

  // The sidebar is driven by one setting only, so it can never flicker on and
  // off: the footer button and the settings page toggle the same value.
  const isPanelMode = ["clipboard", "windows", "notes"].includes(mode);
  // The update panel can pick a mirror directly; persist it so the settings
  // page and the next launcher session use the same one.
  const changeMirror = (prefix: string) => {
    if (!settings) return;
    const next = { ...settings, updateMirror: prefix };
    setSettings(next);
    void api.saveSettings(next);
  };

  // The preview panel yields its width when the window crosses into the narrow
  // layout. It used to be `!narrow` inside the render condition, so the 200–288
  // px column was dropped and the list grew into it in the same frame (1.29.0,
  // 1120×780 → 660×500: `.preview` 281 → gone, `.list-wrap` 372 → 567 between two
  // frames). Width is a drawer here: squeeze to 0 on the beat, unmount after it
  // has finished; on the way back, mount squeezed and open on the next frame so
  // the width has somewhere to start from.
  //
  // Only width, padding and the border go: `.preview` plays `preview-in` with
  // `fill: both`, which keeps opacity at its end value for the life of the
  // element, so an opacity transition on the same node would never run. A window
  // that is already narrow mounts nothing at all — the common 660×500 case must
  // not pay for preview IPC it cannot see.
  const wantPreview = !!settings?.showPreview && !isPanelMode;
  const [previewMounted, setPreviewMounted] = useState(false);
  const [previewSqueezed, setPreviewSqueezed] = useState(false);
  // The squeeze has to be readable in the very render that carries the new
  // width class: `narrow` alone would leave one frame in which the wide layout
  // had already re-clamped to 195 px (K-266). Both signals mean the same thing
  // here — the slot is closed — and the effect below only adds the timing.
  const slotSqueezed = narrow || previewSqueezed;
  useEffect(() => {
    if (!wantPreview) {
      setPreviewMounted(false);
      setPreviewSqueezed(false);
      return;
    }
    if (!narrow) {
      setPreviewSqueezed(true);
      setPreviewMounted(true);
      if (still()) {
        setPreviewSqueezed(false);
        return;
      }
      const raf = requestAnimationFrame(() => setPreviewSqueezed(false));
      return () => cancelAnimationFrame(raf);
    }
    if (!previewMounted) return;
    setPreviewSqueezed(true);
    if (still()) {
      setPreviewMounted(false);
      return;
    }
    const timer = window.setTimeout(() => setPreviewMounted(false), beatMs() + 24);
    return () => window.clearTimeout(timer);
  }, [wantPreview, narrow, previewMounted]);

  const togglePreview = () => {
    if (!settings) return;
    const next = { ...settings, showPreview: !settings.showPreview };
    setSettings(next);
    api.saveSettings(next);
  };

  // One row renderer for both list screens: the empty screen and the app
  // browser must behave identically, and a second copy of these handlers is
  // exactly how they would drift apart.
  const renderRow = (h: SearchHit, i: number) => (
    <Row
      key={h.id}
      hit={h}
      idx={i}
      anim={arriving}
      selected={i === selected}
      icon={h.path ? icons[h.path] : undefined}
      singleClick={settings?.singleClickOpen ?? true}
      onHover={() => setSelected(i)}
      onOpen={() => { setSelected(i); openSelected(false, false); }}
      onMenu={() => {
        setSelected(i);
        setAction({ hit: h, items: buildActions(h), idx: 0 });
      }}
    />
  );

  return (
    <div
      ref={shellRef}
      className="shell"
      data-narrow={narrow}
      data-tight={tight}
      data-compact={settings?.compactMode}
      data-qs={quick ? "true" : "false"}
      data-enter="true"
      data-preview={
        // The Quick Switch box is short and wide: a bottom dock would eat its
        // few result rows, so it always keeps the side panel.
        !quick && settings?.previewPosition === "bottom" ? "bottom" : "right"
      }
      style={{ "--row-h": `${mode === "apps" ? appRowH : rowH}px` } as React.CSSProperties}
    >
      <div className="card">
        {/* The banner is also the progress readout: it stays up while a job is
            running even when the release record is gone, because the transfer
            outlives the 「发现新版本」 state it was started from. */}
        {(updateFound || updJob) && (
          <div className="upd-panel" ref={updRef} data-leaving={updLeaving ? "true" : undefined}>
            <div className="upd-bar">
              <button
                className="upd-bar-main"
                onClick={() => setUpdOpen((v) => !v)}
                title={t("更新")}
              >
                <Icon name="refresh" size={13} />
                <span>
                  {updJob ? (
                    phaseLabelOfJob(updJob)
                  ) : (
                    <>
                      {t("发现新版本")} <b>v{updateFound?.version}</b>
                    </>
                  )}
                </span>
              </button>
              {/* Hidden while a transfer runs: the card below carries the 取消
                  button, and closing the strip would hide the only progress. */}
              {/* beat:instant — 更新条自身已入场，这是条内的关闭按钮 */}
              {updJob?.status !== "downloading" && (
                <button className="upd-bar-x" onClick={dismissUpdate} title={t("关闭")}>
                  <Icon name="close" size={12} />
                </button>
              )}
            </div>
            {/* Kept mounted while collapsed so the card is there the moment it
                is opened. A job opens it (see the effect above) instead of
                leaving a strip that says 正在下载 with nothing under it. */}
            <div
              className="upd-panel-body"
              style={updOpen ? undefined : { display: "none" }}
            >
              <UpdateActions
                assetUrl={updateFound?.assetUrl ?? ""}
                assetSha256={updateFound?.assetSha256 ?? ""}
                assetSize={updateFound?.assetSize ?? 0}
                htmlUrl={updateFound?.htmlUrl ?? ""}
                needsElevation={updateFound?.needsElevation}
                mirror={mirrorPrefix({ updateMirror: settings?.updateMirror ?? "" })}
                onMirrorChange={changeMirror}
                compact
              />
            </div>
          </div>
        )}
        <header className="bar">
          <div className="bar-icon" data-active={(mode === "search" || mode === "apps") && query.length > 0}>
            <Icon name="search" size={20} />
          </div>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              const next = e.target.value;
              // Only the step between "the home screen" and "a list of results"
              // changes what is on screen; another character inside the same
              // list is an edit, and an edit must not replay a 190 ms entrance.
              arriveRef.current = (next.trim() === "") !== (query.trim() === "");
              setQuery(next);
              // Typing in the app browser filters the catalogue; it must not
              // yank the user back to the search screen.
              if (mode !== "search" && mode !== "apps") enterMode("search");
            }}
            onKeyDown={onKeyDown}
            placeholder={
              mode === "apps"
                ? t("筛选应用")
                : mode !== "search"
                  ? ""
                  : quick
                    ? t("输入路径或文件夹名…")
                    : t("搜索文件、应用、命令、计算…")
            }
            spellCheck={false}
            autoComplete="off"
          />
          {/* beat:instant — 搜索框内的清除按钮，跟着字段而不是跟着层 */}
          {query && (mode === "search" || mode === "apps") && (
            <button className="icon-btn" onClick={() => { setQuery(""); inputRef.current?.focus(); }} title={t("清除")}>
              <Icon name="close" size={16} />
            </button>
          )}
          {quick && (
            <span className="qk-tag">
              <Icon name="corner-down-left" size={13} />{t("快速切换")}</span>
          )}
          <div className="bar-right">
            <button className="icon-btn" data-active={menuOpen} onClick={() => setMenuOpen(!menuOpen)} title={t("更多")}>
              <Icon name="layers" size={18} />
            </button>
          </div>
        </header>

        <div
          className="hairline"
          data-show={
            (mode === "search" &&
              (hits.length > 0 || !!plan || (quick && query === ""))) ||
            mode !== "search"
          }
        />

        <div className="body" ref={bodyRef} data-dir={modeDirRef.current}>
          {mode === "search" && (
            <>
              {/* 分组标题是框里的一条，不是列表里的一行：它一直在，空的时候收成 0
                  高（列表跟着逐帧上移，不再一帧跳 32 px）；句子换了只换里层的文字，
                  里层以文字作 key 播 swap-in，外层不重挂，否则高度过渡也被重挂吃掉。 */}
              <div className="qs-head" data-empty={!qsHeadText} aria-hidden={!qsHeadText}>
                <span className="qs-head-text" key={qsHeadText}>{qsHeadText}</span>
              </div>
              <div className="list-wrap" onScroll={markStuck}>
              {/* The favourites strip is a *strip*, not a value: it sits above
                  the list and its height is what pushes the rows down. Written
                  as `{favHits.length > 0 && …}` it unmounted the moment a query
                  started, so the whole list moved up its own height in one
                  frame — measured on 1.24.0, typing the first character put the
                  strip from 80 px to gone between two samples, and clearing the
                  query put it back in one. It keeps its node and folds its
                  height instead (K-248); only the number inside is a value. */}
              <div className="fav-block" data-empty={favHits.length === 0} aria-hidden={favHits.length === 0}>
                <div className="fav-inner">
                  <div className="fav-head">
                    <span>{t("收藏夹")}</span>
                    <span className="n">
                      <span className="fav-n" key={favShown.length}>{favShown.length}</span>
                    </span>
                  </div>
                  <div className="fav-row">
                    {favShown.map((h) => (
                      <button
                        key={h.id}
                        className="fav-card"
                        title={h.title}
                        onClick={() => openFavorite(h)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setAction({ hit: h, items: buildActions(h), idx: 0 });
                        }}
                      >
                        <span className="fav-ico">
                          {h.path && icons[h.path] ? <img src={icons[h.path]} alt="" /> : <Icon name="star" size={15} />}
                        </span>
                        <span className="fav-name">{h.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {/* Selection is painted by the row itself (`data-selected`).
                  The old absolutely-positioned highlight was placed from
                  `selected * rowH`, which is only true when the list starts
                  with rows: in Quick Switch a 28px section head comes first,
                  so it landed one slot too high, covering the head while the
                  row painted its own tint underneath — two overlapping blocks
                  in the same colour. Painting per row also removes a
                  will-change'd, transitioning surface that repainted on every
                  keypress. */}
              <div className="list" ref={listRef} data-accent={selected >= 0 && navHits[selected]?.kind === "command" ? "true" : "false"}>
                {navHits.length === 0 && favHits.length === 0 && qsFolderHits.length === 0 && !(quick && (query === "" || plan)) && (
                  <div className="empty">
                    {status.state === "scanning" ? (
                      <>
                        <div className="big">{t("正在建立索引…")}</div>
                        <div className="small">{t("已扫描 {n} 个文件。可先搜索应用与命令，文件结果会随索引完善逐步出现。", { n: shownCount.toLocaleString() })}</div>
                      </>
                    ) : query ? (
                      <>
                        <div className="big">{t("没有匹配的结果")}</div>
                        <div className="small">
                          {t("试试更简短的关键词，或使用筛选语法：")}
                          {/* `type:` / `size:` / `path:` have been in the parser
                              all along (search.rs) and appeared in no hint at
                              all, so the only way to find them was the parser. */}
                          <span className="examples">
                            <kbd>ext:pdf</kbd>
                            <kbd>type:image</kbd>
                            <kbd>size:&gt;10mb</kbd>
                            <kbd>dm:today</kbd>
                            <kbd>in:Documents</kbd>
                            <kbd>path:src</kbd>
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="big">{t("开始搜索")}</div>
                        <div className="small">{t("双击")}<kbd>Ctrl</kbd>{t("或按")}<kbd>Alt</kbd>+<kbd>Space</kbd>{t("随时唤起。输入")}<kbd>g</kbd>{t("可搜索网页。")}</div>
                      </>
                    )}
                  </div>
                )}
                {/* A bare name lists the folders that answer it, right where
                    the dialog is standing. One header, capped to the rows the
                    window was sized for — the same budget the path-plan list
                    below uses, because the height comes from Rust. */}
                {qsFolderHits.length > 0 && (
                  <>
                    {qsFolderHits.map((d, i) => (
                      <button
                        key={d}
                        className="qs-dir"
                        data-idx={i}
                        data-selected={i === selected}
                        onMouseEnter={() => setSelected(i)}
                        onClick={() => void qsJump(d, true)}
                      >
                        <span className="qs-ic"><Icon name="folder" size={18} /></span>
                        <span className="qs-txt">
                          <span className="n">{baseName(d)}</span>
                          <span className="p">{d}</span>
                        </span>
                        <span className="qs-key">{t("↵ 跳转")}</span>
                      </button>
                    ))}
                  </>
                )}
                {/* Whatever rows the folders did not take go to files that
                    answer the same text: the dialog's name box is the other
                    thing a person is typing towards. They sit under a hairline
                    so the two kinds never read as one list. */}
                {qsFileHits.length > 0 && (
                  <>
                    {qsFileHits.map((h, i) => (
                      <Row
                        key={h.id}
                        hit={h}
                        idx={qsDirN + i}
                        anim={arriving}
                        selected={qsDirN + i === selected}
                        icon={h.path ? icons[h.path] : undefined}
                        singleClick={settings?.singleClickOpen ?? true}
                        className={i === 0 ? "qs-file-first" : undefined}
                        onHover={() => setSelected(qsDirN + i)}
                        onOpen={() => { setSelected(qsDirN + i); openSelected(false, false); }}
                        onMenu={() => {
                          setSelected(qsDirN + i);
                          setAction({ hit: h, items: buildActions(h), idx: 0 });
                        }}
                      />
                    ))}
                  </>
                )}
                {/* Typed path: show where it lands, or the folders completing it. */}
                {plan && (
                  <>
                    <div className="qs-loc">
                      <span>{qsFolder ? shortPath(qsFolder) : t("路径")}</span>
                    </div>
                    {plan.candidates.length > 0 ? (
                      plan.candidates.map((c, i) => (
                        <button
                          key={c}
                          className="qs-dir"
                          data-selected={i === selected}
                          onMouseEnter={() => setSelected(i)}
                          onClick={() => void qsJump(c, true)}
                        >
                          <span className="qs-ic"><Icon name="folder" size={18} /></span>
                          <span className="qs-txt">
                            <span className="n">{baseName(c)}</span>
                            <span className="p">{c}</span>
                          </span>
                          <span className="qs-key">{t("↵ 跳转")}</span>
                        </button>
                      ))
                    ) : (
                      <button
                        className="qs-dir"
                        data-selected="true"
                        data-tentative={plan.tentative ? "true" : undefined}
                        onClick={() => void qsJump(plan.raw, true)}
                      >
                        <span className="qs-ic"><Icon name="folder" size={18} /></span>
                        <span className="qs-txt">
                          <span className="n">{baseName(plan.raw)}</span>
                          <span className="p">{plan.raw}</span>
                        </span>
                        <span className="qs-key">{t("↵ 跳转")}</span>
                      </button>
                    )}
                  </>
                )}
                {!plan && quick && query === "" && qsRecents.length > 0 && (
                  <>
                    {qsRecents.map((d, i) => (
                      <button
                        key={d}
                        className="qs-dir"
                        data-selected={i === dirSel}
                        onMouseEnter={() => setDirSel(i)}
                        onClick={() => void qsJump(d, true)}
                      >
                        <span className="qs-ic"><Icon name="folder" size={18} /></span>
                        <span className="qs-txt">
                          <span className="n">{baseName(d)}</span>
                          <span className="p">{d}</span>
                        </span>
                        <span className="qs-key">{t("↵ 跳转")}</span>
                      </button>
                    ))}
                  </>
                )}
                {/* Nothing to offer: the box used to be simply blank here,
                    which reads as "Quick Switch is broken" rather than "no
                    folder has been visited yet". Say which one it is. */}
                {quick && query === "" && qsRecents.length === 0 && !plan && (
                  <div className="empty">
                    <div className="big">{t("还没有可跳转的目录")}</div>
                    <div className="small">
                      {t("在资源管理器里看过文件夹后，这里会列出最近访问的目录；也可以直接输入路径，例如 D:\\Work。")}
                    </div>
                  </div>
                )}
                {!plan && !qsFolderHits.length && !(quick && query === "") && segGroups.map((g) => (
                  // One box per section: the label sticks inside its own run, so
                  // the next section pushes it out instead of covering it.
                  <div className="ab-group" key={g.key}>
                    {/* beat:instant — 字母带是分组标签，随分组渲染，不单独到来 */}
                    {g.head ? <div className="ab-letter">{g.head}</div> : null}
                    {g.rows.map((r) => renderRow(r.h, r.i))}
                  </div>
                ))}
              </div>
            </div>
            </>
          )}

          {/* The installed-app browser. Same rows, same keys as the search list;
              the letters are the sections, and the box at the top filters. */}
          {mode === "apps" && (
            <div className="panel">
              {/* Its own head, the same one the clipboard and notes panels wear:
                  borrowing the section-head style here put two identical grey
                  bands at the top of the list (this one and the first letter). */}
              <div className="panel-head">
                <Icon name="grid" size={16} />
                <span className="t">{t("全部应用")}</span>
                {query.trim() && (
                  <span className="count">{t("{a} / {b} 个应用", { a: appHits.length, b: apps.length })}</span>
                )}
                <span className="spacer" />
                {/* 1.6.8 gave this list PageUp/PageDown and Home/End and said so
                    nowhere. The panel head is where a panel's own keys belong —
                    it has the empty right half for them — and the footer's hint
                    row has no room for two more pairs without pushing the count
                    and the 返回搜索 button out of the card. Narrow windows used
                    to drop the whole cluster, which hid the paging keys exactly
                    where the list is longest: they now keep the two chips that
                    page a 200-row list and lose only the words. */}
                {!query.trim() && (
                  <span className="keys">
                    <kbd>PgUp</kbd><kbd>PgDn</kbd>
                    {!narrow && (
                      <>
                        {t("翻屏")}
                        <span className="keys-sep" />
                        <kbd>Home</kbd><kbd>End</kbd>{t("首尾")}
                      </>
                    )}
                  </span>
                )}
              </div>
              <div className="list-wrap" onScroll={markStuck}>
                {/* `listRef` is shared with the results list on purpose: only one
                    of the two is mounted at a time, and the scroll-into-view
                    effect needs a handle on whichever one is — without it, ↑↓
                    and PageDown walked the selection down 237 rows with the
                    highlight long gone off the bottom of the panel. */}
                <div className="list" ref={listRef}>
                  {appHits.length === 0 && (
                    <div className="empty">
                      <div className="big">{apps.length ? t("没有匹配的应用。") : t("正在读取已安装的应用…")}</div>
                    </div>
                  )}
                  {segGroups.map((g) => (
                    <div className="ab-group" key={g.key}>
                      {/* beat:instant — 字母带是分组标签，随分组渲染，不单独到来 */}
                      {g.head ? <div className="ab-letter">{g.head}</div> : null}
                      {g.rows.map((r) => renderRow(r.h, r.i))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode === "clipboard" && (
            <div className="panel">
              <div className="panel-head">
                <Icon name="clipboard" size={16} />
                <span className="t">{t("剪贴板历史")}</span>
                <span className="count">{t("{n} 项", { n: clipboard.length })}</span>
                <span className="spacer" />
                <button
                  className="btn"
                  data-size="sm"
                  onClick={() => setConfirmSheet({
                    title: t("清空剪贴板历史"),
                    body: t("清空后这些记录无法恢复，当前剪贴板内容不受影响。确定继续？"),
                    ok: t("清空"),
                    run: () => { void api.clipboardClear(); setClipboard([]); },
                  })}
                >{t("清空")}</button>
              </div>
              <div
                className="clip-list"
                ref={clipRef}
                onScroll={(e) => {
                  // A sliced entry under the head is faded rather than shown as a
                  // band of glyph tops; the flag is written straight to the node
                  // so a scroll does not re-render the list.
                  e.currentTarget.dataset.scrolled = e.currentTarget.scrollTop > 2 ? "true" : "false";
                }}
              >
                {clipboard.length === 0 && <div className="empty"><div className="big">{t("暂无记录")}</div><div className="small">{t("复制文字后会出现在这里。")}</div></div>}
                {clipboard.map((c, i) => (
                  <button key={c.id} className="clip-item" data-leave-id={c.id} data-leaving={leaving.includes(c.id)} data-selected={i === clipSel} onClick={() => { setClipSel(i); void api.clipboardCopy(c.id); showToast(t("已复制到剪贴板")); api.hideLauncher(); }}>
                    {c.kind === "image" && c.image ? <img src={c.image} alt="" /> : <Icon name="file-text" size={18} />}
                    <div className="body">
                      <div className="txt">{c.kind === "image" ? t("图片") : c.text}</div>
                      <div className="time">{formatRelative(c.at)}{c.pinned ? t("· 已固定") : ""}</div>
                    </div>
                    {c.pinned && <Icon className="pin" name="pin" size={14} />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === "windows" && (
            <div className="panel">
              <div className="panel-head">
                <Icon name="window" size={16} />
                <span className="t">{t("窗口切换")}</span>
                <span className="count">{t("{n} 个", { n: windows.length })}</span>
                <span className="spacer" />
                <button className="btn" data-size="sm" onClick={() => api.listWindows().then((w) => { setWindows(w); setWinSel(0); })}>{t("刷新")}</button>
              </div>
              <div
                className="clip-list"
                ref={winRef}
                onScroll={(e) => {
                  e.currentTarget.dataset.scrolled = e.currentTarget.scrollTop > 2 ? "true" : "false";
                }}
              >
                {windows.length === 0 && <div className="empty"><div className="big">{t("没有可切换的窗口")}</div><div className="small">{t("打开其他程序的窗口后这里会列出来。")}</div></div>}
                {windows.map((w, i) => (
                  <button
                    key={w.hwnd}
                    className="win-item"
                    data-leave-id={String(w.hwnd)}
                    data-leaving={leaving.includes(String(w.hwnd))}
                    data-selected={i === winSel}
                    onClick={() => { setWinSel(i); api.activateWindow(w.hwnd); api.hideLauncher(); }}
                    onContextMenu={(e) => { e.preventDefault(); setWinSel(i); openWinMenu(w); }}
                  >
                    <div className="ico"><Icon name="window" size={20} /></div>
                    <div className="meta2">
                      <div className="n">{w.title}</div>
                      <div className="p">{w.process}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === "notes" && (
            <div className="panel">
              <div className="panel-head">
                <Icon name="note" size={16} />
                <span className="t">{t("快捷笔记")}</span>
                <span className="spacer" />
                <span className="count">{t("自动保存")}</span>
              </div>
              <div className="notes">
                <textarea
                  value={notes}
                  placeholder={t("随手记点什么，内容会自动保存在本地…")}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNotes(v);
                    if (!settings) return;
                    const s = { ...settings, quickNotes: v };
                    setSettings(s);
                    if (notesTimer.current) window.clearTimeout(notesTimer.current);
                    notesTimer.current = window.setTimeout(() => {
                      notesTimer.current = null;
                      void api.saveSettings(s);
                    }, 400);
                  }}
                  onBlur={() => {
                    // Leaving the box must not lose the last few characters.
                    if (!notesTimer.current) return;
                    window.clearTimeout(notesTimer.current);
                    notesTimer.current = null;
                    if (settings) void api.saveSettings({ ...settings, quickNotes: notes });
                  }}
                />
              </div>
            </div>
          )}

          {previewMounted && (
            /* beat:mount — mounts already squeezed and opens over `--dur-fast` */
            <div
              className="preview-slot"
              data-squeeze={slotSqueezed ? "true" : undefined}
              aria-hidden={narrow || undefined}
            >
              <PreviewPanel hit={selHit} info={preview} onCopyPath={(p) => { api.clipboardPushText(p); showToast(t("已复制路径")); }} onOpen={(p) => api.openPath(p)} onReveal={(p) => api.revealPath(p)} onRun={(h) => { void runHit(h); }} />
            </div>
          )}
        </div>

        <footer className="foot">
          {mode === "search" && quick ? (
            <>
              <span className="hint"><kbd>↑</kbd><kbd>↓</kbd>{t("选择")}</span>
              {/* A folder row moves the dialog; a file row only fills its name
                  box. Saying "jump" for both was a lie half the time. */}
              <span className="hint"><kbd>↵</kbd>{qsFileHits.length && selected >= qsDirN ? t("填入名称") : t("跳转")}</span>
              <span className="hint optional"><kbd>←</kbd><kbd>⌫</kbd><kbd>→</kbd>{t("上级 / 进入")}</span>
              <span className="hint optional"><kbd>Esc</kbd>{t("取消")}</span>
              <span className="grow" />
              {/* Where the dialog actually stands. The index count is not
                  information anyone acts on while picking a folder, and the
                  location was only ever visible by typing a path. */}
              {qsFolder ? (
                <span className="stat where" title={qsFolder}>
                  <Icon name="folder" size={13} />
                  <span className="p">{shortPath(qsFolder)}</span>
                </span>
              ) : (
                <span className="stat">
                  <span className="dot" data-state={status.state} />
                  {status.state === "loading"
                    ? t("正在载入索引…")
                    : status.state === "scanning"
                      ? t("索引中 {n}", { n: shownCount.toLocaleString() })
                      : status.state === "rebuilding"
                        ? t("重建中 {n}", { n: shownCount.toLocaleString() })
                        : status.state === "verifying"
                          ? t("核对中 {n}", { n: shownCount.toLocaleString() })
                          : t("{n} 个文件", { n: shownCount.toLocaleString() })}
                </span>
              )}
            </>
          ) : mode === "search" ? (
            <>
              {/* Nothing to select, open or locate when the query returned no
                  rows, so those three hints are dropped and only the way out
                  stays. */}
              {!noRows && (
                <>
                  <span className="hint"><kbd>↑</kbd><kbd>↓</kbd>{t("选择")}</span>
                  <span className="hint optional"><kbd>Tab</kbd>{t("操作")}</span>
                  {/* Opening is the one thing this screen is for, so its hint is not
                      "optional": at narrow widths every optional hint is dropped and
                      the row used to keep "↑↓ 选择" while throwing away "↵ 打开".
                      One key per chip, joined by "+": "Ctrl↵" in a single chip drew
                      the arrow over the chip's right border, because the mixed-font
                      text measured narrower than the glyph it painted. */}
                  <span className="hint"><kbd>↵</kbd>{t("打开 ·")}<kbd>Ctrl</kbd>+<kbd>↵</kbd>{t("定位")}</span>
                </>
              )}
              <span className="hint optional"><kbd>Esc</kbd>{t("关闭")}</span>
              <span className="grow" />
              {/* The hint can be a whole sentence ("indexing, results fill in
                  as it goes"). It is the only child allowed to give way, so a
                  long one can never push the count or the two buttons past the
                  row — the footer clips, and the loser used to be the gear. */}
              {hint && (
                <span className="hint optional note">
                  <span className="note-text" title={hint}>{hint}</span>
                </span>
              )}
              {/* The hint is hidden when the row is tight, so the count keeps
                  it as a tooltip: the sentence must not become unreadable
                  simply because the window is small. */}
              {query.trim() && resStat ? (
                // With a query on screen the index size is decoration; the
                // count the user can act on is "how many rows did I get, out of
                // how many matches, in how long".
                <span className="stat" title={hint ?? undefined}>
                  {/* Replaced on every keystroke: keyed on the numbers so the
                      sentence remounts and ticks (`.stat-live`), instead of
                      being a different number that appeared with no beat. */}
                  <span className="stat-live" key={`${resStat.rows}/${resStat.total}/${resStat.ms}`}>
                    {resStat.total > resStat.rows
                      ? t("{a} / {b} 条 · {ms} ms", { a: resStat.rows, b: resStat.total.toLocaleString(), ms: resStat.ms })
                      : t("{n} 条结果 · {ms} ms", { n: resStat.rows, ms: resStat.ms })}
                  </span>
                </span>
              ) : (
                <span className="stat" title={hint ?? undefined}>
                  <span className="dot" data-state={status.state} />
                  <span className="stat-live" key={`${status.state}/${shownCount}`}>
                    {status.state === "loading"
                      ? t("正在载入索引…")
                      : status.state === "scanning"
                        ? t("索引中 {n}", { n: shownCount.toLocaleString() })
                        : status.state === "rebuilding"
                          ? t("重建中 {n}", { n: shownCount.toLocaleString() })
                          : status.state === "verifying"
                            ? t("核对中 {n}", { n: shownCount.toLocaleString() })
                            : t("{n} 个文件", { n: shownCount.toLocaleString() })}
                  </span>
                </span>
              )}
              <button
                className="icon-btn"
                data-active={!!settings?.showPreview}
                onClick={togglePreview}
                title={settings?.showPreview ? t("隐藏预览") : t("显示预览")}
              >
                <Icon name="eye" size={15} />
              </button>
              <button className="icon-btn" onClick={() => api.openSettingsWindow()} title={t("设置")}>
                <Icon name="gear" size={15} />
              </button>
            </>
          ) : mode === "apps" ? (
            <>
              <span className="hint"><kbd>↑</kbd><kbd>↓</kbd>{t("选择")}</span>
              <span className="hint optional"><kbd>Tab</kbd>{t("操作")}</span>
              <span className="hint"><kbd>↵</kbd>{t("打开")}</span>
              <span className="hint optional"><kbd>Esc</kbd>{t("返回")}</span>
              <span className="grow" />
              {/* Filtering already says "5 / 237 个应用" in the head above; the
                  foot repeated the same 5 on the same screen. */}
              {!query.trim() && (
                <span className="stat">
                  <Icon name="app" size={13} />
                  {t("{n} 个应用", { n: appHits.length.toLocaleString() })}
                </span>
              )}
              <button className="btn" data-size="sm" onClick={() => { setQuery(""); enterMode("search"); }}>{t("返回搜索")}</button>
            </>
          ) : mode === "windows" ? (
            <>
              <span className="hint"><kbd>↑</kbd><kbd>↓</kbd>{t("选择")}</span>
              <span className="hint"><kbd>Tab</kbd>{t("操作")}</span>
              <span className="hint optional"><kbd>↵</kbd>{t("切换 ·")}<kbd>M</kbd>{t("最小化")}</span>
              <span className="hint optional"><kbd>Esc</kbd>{t("返回")}</span>
              <span className="grow" />
              <button className="btn" data-size="sm" onClick={() => enterMode("search")}>{t("返回搜索")}</button>
            </>
          ) : mode === "clipboard" ? (
            <>
              <span className="hint"><kbd>↑</kbd><kbd>↓</kbd>{t("选择")}</span>
              {/* Three keys work in this panel and none of them was printed:
                  Enter copies, Delete drops the entry, P pins it. The generic
                  branch printed "↵ 确认" for the notes box as well, where Enter
                  only ever inserted a newline. */}
              <span className="hint"><kbd>↵</kbd>{t("复制")}</span>
              <span className="hint optional"><kbd>Del</kbd>{t("删除")}</span>
              <span className="hint optional"><kbd>P</kbd>{clipboard[clipSel]?.pinned ? t("取消固定") : t("固定此项")}</span>
              <span className="hint optional"><kbd>Esc</kbd>{t("返回")}</span>
              <span className="grow" />
              <button className="btn" data-size="sm" onClick={() => enterMode("search")}>{t("返回搜索")}</button>
            </>
          ) : (
            <>
              <span className="hint optional"><kbd>Esc</kbd>{t("返回")}</span>
              <span className="grow" />
              <button className="btn" data-size="sm" onClick={() => enterMode("search")}>{t("返回搜索")}</button>
            </>
          )}
        </footer>
      </div>

      {menuOpen && (
        <div className="scrim" data-soft="true" data-leaving={menuLeaving ? "true" : undefined} onMouseDown={(e) => { e.preventDefault(); setMenuOpen(false); }}>
          <div className="actions menu-pop" onMouseDown={(e) => e.stopPropagation()}>
            <div className="head">
              <div className="ico"><Icon name="layers" size={18} /></div>
              <div className="t">
                <div className="n">{t("更多")}</div>
              </div>
            </div>
            <div className="items">
              {dropdown.map((d) => (
                <button key={d.id} className="item" onClick={() => { setMenuOpen(false); d.act(); }}>
                  <Icon name={d.icon} size={16} />
                  <span>{d.label}</span>
                  {d.key && <span className="k"><kbd>{d.key}</kbd></span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {action && (
        <div className="scrim" data-leaving={actionLeaving ? "true" : undefined} onMouseDown={(e) => { e.preventDefault(); setAction(null); }}>
          <div className="actions" onMouseDown={(e) => e.stopPropagation()}>
            <div className="head">
              <div className="ico">{action.hit.path && icons[action.hit.path] ? <img src={icons[action.hit.path]} alt="" /> : <Icon name={glyphFor(action.hit)} size={18} />}</div>
              <div className="t">
                <div className="n">{action.hit.title}</div>
                <div className="p" title={action.hit.path || action.hit.subtitle}>
                  {midEllipsis(action.hit.path || action.hit.subtitle || "")}
                </div>
              </div>
            </div>
            <div className="items">
              {action.items.map((it, i) => (
                <button key={it.id} className="item" data-selected={i === action.idx} data-danger={it.danger} onMouseEnter={() => setAction((a) => a && { ...a, idx: i })} onClick={() => runAction(it)}>
                  <Icon name={it.icon} size={16} />
                  <span>{it.label}</span>
                  {it.key && <span className="k"><kbd>{it.key}</kbd></span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {winMenu && (
        <div className="scrim" data-leaving={winLeaving ? "true" : undefined} onMouseDown={(e) => { e.preventDefault(); setWinMenu(null); }}>
          <div className="actions" onMouseDown={(e) => e.stopPropagation()}>
            <div className="head">
              <div className="ico"><Icon name="window" size={18} /></div>
              <div className="t">
                <div className="n">{winMenu.info.title}</div>
                <div className="p" title={winMenu.info.process}>{midEllipsis(winMenu.info.process || "")}</div>
              </div>
            </div>
            <div className="items">
              {winMenu.items.map((it, i) => (
                <button key={it.id} className="item" data-selected={i === winMenu.idx} data-danger={it.id === "close"} onMouseEnter={() => setWinMenu((m) => m && { ...m, idx: i })} onClick={() => runWinAction(it)}>
                  <Icon name={it.icon} size={16} />
                  <span>{it.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {newFolderModal && (
        <div className="scrim" data-leaving={folderLeaving ? "true" : undefined} onMouseDown={(e) => { e.preventDefault(); setNewFolderModal(null); }}>
          <div className="hash-modal rename-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="hm-head">
              <Icon name="plus" size={15} />
              <span className="t">{t("新建文件夹")}</span>
              <span className="f">{newFolderModal.parent.split("\\").pop() || newFolderModal.parent}</span>
              <span className="spacer" />
              <button className="icon-btn" onClick={() => setNewFolderModal(null)}>
                <Icon name="close" size={14} />
              </button>
            </div>
            <div className="hm-body">
              <input
                className="rename-input"
                autoFocus
                placeholder={t("文件夹名称")}
                value={newFolderModal.name}
                onChange={(e) => setNewFolderModal({ ...newFolderModal, name: e.target.value })}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Escape") { e.preventDefault(); setNewFolderModal(null); }
                  else if (e.key === "Enter") { e.preventDefault(); (e.currentTarget as HTMLInputElement).blur(); commitNewFolder(); }
                }}
              />
              <div className="rename-foot">
                <span className="hint"><kbd>↵</kbd>{t("确认")}<kbd>Esc</kbd>{t("取消")}</span>
                <span className="spacer" />
                <button className="btn" data-size="sm" onClick={() => setNewFolderModal(null)}>{t("取消")}</button>
                <button className="btn" data-size="sm" data-variant="primary" onClick={commitNewFolder} disabled={!newFolderModal.name.trim()}>{t("新建")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {renameModal && (
        <div className="scrim" data-leaving={renameLeaving ? "true" : undefined} onMouseDown={(e) => { e.preventDefault(); setRenameModal(null); }}>
          <div className="hash-modal rename-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="hm-head">
              <Icon name="pen" size={15} />
              <span className="t">{t("重命名")}</span>
              <span className="f">{renameModal.path.split("\\").pop()}</span>
              <span className="spacer" />
              <button className="icon-btn" onClick={() => setRenameModal(null)}>
                <Icon name="close" size={14} />
              </button>
            </div>
            <div className="hm-body">
              <input
                className="rename-input"
                autoFocus
                value={renameModal.name}
                onChange={(e) => setRenameModal({ ...renameModal, name: e.target.value })}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Escape") { e.preventDefault(); setRenameModal(null); }
                  else if (e.key === "Enter") { e.preventDefault(); (e.currentTarget as HTMLInputElement).blur(); commitRename(); }
                }}
                onFocus={(e) => {
                  // Select the stem only, so a typed name replaces the file
                  // name but an existing extension is not silently destroyed.
                  const dot = e.currentTarget.value.lastIndexOf(".");
                  e.currentTarget.setSelectionRange(0, dot > 0 ? dot : e.currentTarget.value.length);
                }}
              />
              <div className="rename-foot">
                <span className="hint"><kbd>↵</kbd>{t("确认")}<kbd>Esc</kbd>{t("取消")}</span>
                <span className="spacer" />
                <button className="btn" data-size="sm" onClick={() => setRenameModal(null)}>{t("取消")}</button>
                <button className="btn" data-size="sm" data-variant="primary" onClick={commitRename} disabled={!renameModal.name.trim()}>{t("重命名")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmSheet && (
        <div className="scrim" data-leaving={confirmLeaving ? "true" : undefined} onMouseDown={(e) => { e.preventDefault(); setConfirmSheet(null); }}>
          <div className="hash-modal confirm-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="hm-head">
              <Icon name="info" size={15} />
              <span className="t">{confirmSheet.title}</span>
              <span className="spacer" />
              <button className="icon-btn" onClick={() => setConfirmSheet(null)}>
                <Icon name="close" size={14} />
              </button>
            </div>
            <div className="hm-body">
              <div className="confirm-body">{confirmSheet.body}</div>
              <div className="rename-foot">
                <span className="hint"><kbd>↵</kbd>{t("确认")}<kbd>Esc</kbd>{t("取消")}</span>
                <span className="spacer" />
                <button className="btn" data-size="sm" onClick={() => setConfirmSheet(null)}>{t("取消")}</button>
                <button
                  className="btn"
                  data-size="sm"
                  data-variant="primary"
                  autoFocus
                  onClick={() => {
                    const c = confirmSheet;
                    setConfirmSheet(null);
                    c.run();
                  }}
                >
                  {confirmSheet.ok}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" key={toastSeq} ref={pillRef} data-kind={toastKind} data-renew={toastRenew ? "true" : undefined} data-out={toastOut ? "true" : undefined}>
          <Icon name={TOAST_ICON[toastKind]} size={13} />
          <span className="msg">{toast}</span>
        </div>
      )}

      {hashModal && (
        <>
          <div className="scrim" data-leaving={hashLeaving ? "true" : undefined} onMouseDown={() => setHashModal(null)} />
          <div className="hash-modal" data-leaving={hashLeaving ? "true" : undefined} onMouseDown={(e) => e.stopPropagation()}>
            <div className="hm-head">
              <Icon name="hash" size={15} />
              <span className="t">{t("校验和")}</span>
              <span className="f">{hashModal.path.split("\\").pop()}</span>
              <span className="spacer" />
              <button className="icon-btn" onClick={() => setHashModal(null)}>
                <Icon name="close" size={14} />
              </button>
            </div>
            {/* beat:instant — 弹层已入场，这里只是层内换内容 */}
            {hashModal.loading ? (
              <div className="hm-body"><span className="spin-inline">{t("计算中…")}</span></div>
            ) : (
              <div className="hm-body">
                {([
                  ["MD5", hashModal.md5],
                  ["SHA-1", hashModal.sha1],
                  ["SHA-256", hashModal.sha256],
                ] as const).map(([label, val]) => (
                  <div className="hm-row" key={label}>
                    <span className="hm-label">{label}</span>
                    <span className="hm-value" title={val}>{val}</span>
                    <button
                      className="btn"
                      data-size="sm"
                      onClick={() => { api.clipboardPushText(val); showToast(t("已复制 {text}", { text: label })); }}
                    >{t("复制")}</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Row(props: {
  hit: SearchHit;
  idx: number;
  selected: boolean;
  /** True only when this list was just reached, not while a query is being typed. */
  anim: boolean;
  icon?: string;
  /** Single click opens at once; when off, a click only selects the row. */
  singleClick: boolean;
  /** Extra class for callers that need to place a row (e.g. below folders). */
  className?: string;
  onHover: () => void;
  onOpen: () => void;
  onMenu: () => void;
}) {
  const { hit, idx, selected, anim, icon, singleClick, className, onHover, onOpen, onMenu } = props;
  // The row clips both lines at the tail, and for a file the tail of the path
  // is usually the only part that tells two same-named rows apart, so the full
  // value has to stay reachable: hover shows it.
  const full = hit.subtitle || hit.path || "";
  // A row may declare that its second line is meant to be empty (an app with no
  // program group): falling back to the path there would print the same
  // shortcut path on every row of the browser.
  const sub = hit.meta?.subEmpty
    ? ""
    : hit.kind === "file" || hit.kind === "folder" || hit.kind === "favorite" || hit.kind === "app"
      ? shortPath(full)
      : hit.subtitle;
  const meta = rowMeta(hit);
  return (
    <div
      data-idx={idx}
      data-row-id={hit.id}
      data-selected={selected}
      data-anim={anim && idx < 40}
      className={className ? `row ${className}` : "row"}
      // The stagger is a flavour of the layer's arrival, not a second, slower
      // arrival of its own: 4 ms per row with a 48 ms cap keeps the last visible
      // row inside `--dur` (190 ms) plus a quarter of a beat, instead of the
      // 7 ms/160 ms spread that used to run to 350 ms — half again the layer's
      // own beat, which is why a long list looked like it was still loading.
      // `anim` is what keeps that beat an arrival: a query being typed changes
      // the same list many times a second, and that many arrivals a second is a
      // flicker. Only the mount of a different list (or the first results after
      // an idle screen) may play it. The delay stays declared either way — with
      // no animation to delay it is inert.
      style={{ animationDelay: `${Math.min(idx * 4, 48)}ms` }}
      onMouseMove={onHover}
      onClick={() => {
        onHover();
        // 设置 › 常规 › 单击打开 decides this. Off means the row only takes
        // the selection, the way a file list behaves; double click still opens.
        if (singleClick) onOpen();
      }}
      onDoubleClick={() => {
        if (!singleClick) onOpen();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onHover();
        onMenu();
      }}
    >
      <div className="ico" data-glyph={!icon}>
        {icon ? <img src={icon} alt="" /> : <Icon name={glyphFor(hit)} size={17} />}
      </div>
      <div className="texts">
        <div className="title" title={hit.title}>{hit.title}</div>
        {/* No second line at all when there is nothing to say: an empty `.sub`
            still claims a line box, which pushes the title above the row's
            centre for every app that has no program group. */}
        {/* beat:instant — 副行由命中结果决定，行渲染时就定型，不会在飞行中从无到有 */}
        {sub !== "" && (
          // The path line is right-to-left so it clips at the head; a line that
          // is not a path (a program's folder) has to stay left-to-right or the
          // bidi algorithm mirrors it — "7-Zip" came out as "Zip-7".
          <div className={/[\\/]/.test(sub) ? "sub" : "sub plain"} title={full || undefined}>{sub}</div>
        )}
      </div>
      <div className="tail">
        {/* A file row spends its right end on size and date; the extension it
            used to print there was already the last four characters of the
            title. Rows with nothing to measure keep the generic badge. */}
        {meta ? (
          <span className="meta" title={meta.full || undefined}>
            {meta.size && <span className="size">{meta.size}</span>}
            {meta.size && meta.date && <span className="mid">·</span>}
            {meta.date && <span className="date">{meta.date}</span>}
          </span>
        ) : (
          hit.badge && <span className="badge">{hit.badge}</span>
        )}
        <span className="enter-hint"><Icon name="corner-down-left" size={15} /></span>
      </div>
    </div>
  );
}

function PreviewPanel(props: {
  hit?: SearchHit;
  info: FileInfo | null;
  onCopyPath: (p: string) => void;
  onOpen: (p: string) => void;
  onReveal: (p: string) => void;
  /** Confirm this hit exactly like Enter would. Never a local shortcut. */
  onRun: (hit: SearchHit) => void;
}) {
  const { hit, info } = props;
  // 下半块（字段 + 动作）在身份块换了高度之后会被整块顶走，一帧完成。
  // 1.27.0 实测（1120×780，CDP 逐帧）：`.hero` 115.9 → 134.2 px，`.meta` 的 top
  // 同帧 216.0 → 234.3 px，中间没有任何一帧。上半块的 `swap-in` 只管自己那 2 px，
  // 管不到被顶走的邻居。
  //
  // 做法是 FLIP，但记账放在每次提交之后：先量「这一帧的静态 top」，下一次提交再
  // 量一遍，差多少先从那个位置起步、再归零。接管一个还在飞的位移时从**屏幕上**的
  // 位置起步（和 `arriveFlight` 同一条规矩），不然连按 ↓ 会看见它往回跳。
  const stackRef = useRef<HTMLDivElement | null>(null);
  const stackFrom = useRef<number | null>(null);
  const stackAnim = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const el = stackRef.current;
    if (!el) {
      stackAnim.current?.cancel();
      stackAnim.current = null;
      stackFrom.current = null;
      return;
    }
    const flying = stackAnim.current !== null && stackAnim.current.playState === "running";
    const visual = flying ? el.getBoundingClientRect().top : null;
    if (stackAnim.current) {
      stackAnim.current.cancel();
      stackAnim.current = null;
    }
    const now = el.getBoundingClientRect().top;
    const from = visual ?? stackFrom.current;
    stackFrom.current = now;
    if (from === null || still()) return;
    const dy = from - now;
    if (Math.abs(dy) < 1) return;
    stackAnim.current = el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], {
      duration: beatMs(),
      easing: curveOf("--ease", "cubic-bezier(0.16, 1, 0.3, 1)"),
      fill: "none",
    });
  });
  // Never unmount the panel: an empty result list must not make the sidebar
  // disappear (that looked like "the sidebar only shows sometimes").
  if (!hit) {
    return (
      <aside className="preview preview-empty">
        <div className="ph">
          <Icon name="layers" size={28} />
          <span>{t("选择一项查看详情")}</span>
        </div>
      </aside>
    );
  }

  if (hit.kind === "tool" && hit.meta) {
    const fields = Array.isArray(hit.meta.fields)
      ? (hit.meta.fields as { k: string; v: string }[])
      : [];
    return (
      <aside className="preview tool-preview">
        <div className="hero" key={`h-${hit.id}`}>
          <div className="ico" data-glyph><Icon name={glyphFor(hit)} size={56} /></div>
          <div className="name">{hit.title}</div>
          <div className="type">{hit.badge}</div>
        </div>
        <div className="preview-stack" ref={stackRef}>
          <div className="meta" key={`m-${hit.id}`}>
            {fields.map((f) => (
              <div className="item" key={f.k}>
                <span className="k">{f.k}</span>
                <span className="v mono">{f.v}</span>
              </div>
            ))}
          </div>
          <div className="quick">
            <button className="btn" data-variant="primary" onClick={() => props.onRun(hit)}>
              {t("复制结果")}
            </button>
          </div>
        </div>
      </aside>
    );
  }
  if (hit.kind === "calc" && hit.meta) {
    return (
      <aside className="preview calc-preview">
        <div className="val">{hit.title}</div>
        <div className="exp">{hit.subtitle}</div>
      </aside>
    );
  }
  if (hit.kind === "web" && hit.meta) {
    return (
      <aside className="preview">
        <div className="hero" key={`h-${hit.id}`}>
          <div className="ico" data-glyph><Icon name="globe" size={56} /></div>
          <div className="name">{hit.title}</div>
          <div className="type">{t("网页搜索")}</div>
        </div>
        <div className="preview-stack" ref={stackRef}>
          <div className="meta" key={`m-${hit.id}`}>
            <div className="item"><span className="k">{t("地址")}</span><span className="v mono">{hit.subtitle}</span></div>
          </div>
          <div className="quick">
            <button className="btn" data-variant="primary" onClick={() => props.onRun(hit)}>{t("打开")}</button>
          </div>
        </div>
      </aside>
    );
  }
  if (hit.kind === "command" && hit.meta) {
    return (
      <aside className="preview">
        <div className="hero" key={`h-${hit.id}`}>
          <div className="ico" data-glyph><Icon name={(hit.meta.glyph as string) || "gear"} size={56} /></div>
          <div className="name">{hit.title}</div>
          <div className="type">{hit.badge || t("命令")}</div>
        </div>
        <div className="preview-stack" ref={stackRef}>
          <div className="meta" key={`m-${hit.id}`}>
            <div className="item"><span className="k">{t("说明")}</span><span className="v">{hit.subtitle}</span></div>
          </div>
          <div className="quick">
            <button className="btn" data-variant="primary" onClick={() => props.onRun(hit)}>{t("运行")}</button>
          </div>
        </div>
      </aside>
    );
  }
  if (!info) {
    return (
      <aside className="preview">
        <div className="hero" key={`h-${hit.id}`}>
          <div className="ico" data-glyph><Icon name={glyphFor(hit)} size={56} /></div>
          <div className="name">{hit.title}</div>
        </div>
        <div className="preview-stack" ref={stackRef} />
      </aside>
    );
  }
  return (
    <aside className="preview">
      {/* beat:instant — 预览换图，面板本身已入场 */}
      {info.thumb ? (
        <div className="thumb" key={`t-${hit.id}`}><img src={info.thumb} alt="" /></div>
      ) : (
        <div className="hero" key={`h-${hit.id}`}>
          <div className="ico" data-glyph><Icon name={info.isDir ? "folder" : "file"} size={56} /></div>
          <div className="name">{info.name}</div>
          <div className="type">{info.typeName}</div>
        </div>
      )}
      <div className="preview-stack" ref={stackRef}>
        <div className="meta" key={`m-${hit.id}`}>
          {/* beat:instant — 元信息行是值，不是层 */}
          {!info.thumb && <div className="item"><span className="k">{t("类型")}</span><span className="v">{info.typeName}</span></div>}
          {/* beat:instant — 元信息行是值，不是层 */}
          {!info.isDir && <div className="item"><span className="k">{t("大小")}</span><span className="v">{formatBytes(info.size)}</span></div>}
          {/* beat:instant — 元信息行是值，不是层 */}
          {info.isDir && info.itemCount != null && <div className="item"><span className="k">{t("项目")}</span><span className="v">{info.itemCount} 个</span></div>}
          <div className="item"><span className="k">{t("修改")}</span><span className="v">{formatDate(info.modified)}</span></div>
          <div className="item"><span className="k">{t("路径")}</span><span className="v mono">{info.path}</span></div>
        </div>
        <div className="quick">
          <button className="btn" data-variant="primary" onClick={() => props.onOpen(info.path)}>{t("打开")}</button>
          <button className="btn" onClick={() => props.onReveal(info.path)}>{t("定位")}</button>
          <button className="btn" data-variant="ghost" onClick={() => props.onCopyPath(info.path)}><Icon name="copy" size={15} /></button>
        </div>
      </div>
    </aside>
  );
}
