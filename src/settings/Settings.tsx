import React, { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { confirm as confirmDialog, message, open as dialogOpen } from "@tauri-apps/plugin-dialog";
import { Icon } from "../shared/icons";
import { api } from "../shared/api";
import { LANGS, setLang, systemLang, t, useLang } from "../shared/i18n";
import { resolveTheme } from "../shared/format";
import { applyColors, applyStyle, applyWindowChrome, currentPalette, normalizeStyle, schemeFor } from "../shared/theme";
import { TOAST_EXIT_MS, TOAST_HOLD, TOAST_ICON, type ToastKind } from "../shared/toast";
import { beatMs, exitMs, exitRow, ghostPane, layerMs, walkTo, widthFlight } from "../shared/motion";
import { Collapse } from "../shared/Collapse";
import { STYLES } from "../shared/styles";
import {
  MONO_SCHEME_LIST,
  NEUTRAL_SCHEME,
  SCHEMES,
  paletteReport,
  schemePalette,
  schemeSwatches,
  type ContrastCheck,
  type Palette,
  type SchemeDef,
} from "../shared/palettes";
import { pick, RELEASES, type ReleaseKind } from "../shared/releases";
import type { DialogsReport } from "../shared/types";
import type { RuntimeStatus } from "../shared/types";

/**
 * Native file dialogs are owned by the settings window, but the launcher sits
 * in the always-on-top band — so the dialog opened *underneath* it and only a
 * sliver was clickable (reported with a folder picker half hidden behind the
 * search box). Drop the launcher's topmost flag for the lifetime of the dialog
 * and put it back afterwards, including when the dialog is cancelled.
 */
async function withLauncherTopmost<T>(run: () => Promise<T>): Promise<T> {
  try {
    await api.setAlwaysOnTop(false);
  } catch {
    /* launcher may be gone; the dialog still has to open */
  }
  try {
    return await run();
  } finally {
    try {
      await api.setAlwaysOnTop(true);
    } catch {
      /* restoring is best effort */
    }
  }
}

/**
 * The row a list entry is drawn as, found by its `data-leave-id`.
 *
 * Matched by walking the attribute rather than by building a selector: these ids
 * are paths as often as they are uuids, and a Windows path carries both `\` and
 * `"` — escaped into a CSS attribute string it either throws or stops matching.
 */
function rowById(id: string): HTMLElement | null {
  const rows = document.querySelectorAll<HTMLElement>("[data-leave-id]");
  for (const row of rows) if (row.dataset.leaveId === id) return row;
  return null;
}

/**
 * Take a settings list row out with a beat.
 *
 * Every list on this page deleted by writing the shorter array straight into
 * settings, so the row below the deleted one moved up a whole row in a single
 * frame — measured on the 1.21.0 build: 63 px (55 row + 8 gap) with no
 * intermediate height. `exitRow` collapses the node over `--dur-exit` and only
 * then commits, which is the beat the launcher's clipboard and window lists
 * already use; the settings lists now hand over on the same one.
 */
function leaveRow(id: string, commit: () => void): void {
  exitRow(rowById(id), commit);
}

/**
 * The arrival half: a row that was just added stops being "suddenly there".
 *
 * Adds append to the end of these lists, so nothing below them moves and the row
 * only needs its own shallow rise. Deliberately not the list-wide entrance
 * window: filtering re-renders rows that never arrived, and those stay still.
 */
function arriveRow(id: string): void {
  requestAnimationFrame(() => {
    const el = rowById(id);
    if (!el) return;
    el.dataset.arriving = "true";
    window.setTimeout(() => {
      delete el.dataset.arriving;
    }, 600);
  });
}

import {
  checkForUpdate,
  lastCheckAt,
  mirrorIdFor,
  mirrorPrefix,
  MIRRORS,
  pickInstallAsset,
  testMirrorLatency,
  type UpdateCheckResult,
} from "../shared/updater";
import { initUpdateJob, phaseLabelOfJob, progressShare } from "../shared/updateJob";
import { useUpdateJob } from "../shared/useUpdateJob";
import UpdateActions from "../shared/UpdateActions";
import type {
  AppEntry,
  BuildInfo,
  CustomCommand,
  ExcludePresetView,
  Favorite,
  IndexStatus,
  OpenFallback,
  Settings,
  WebEngine,
} from "../shared/types";

/** Same notice channel as the launcher's: hold time, glyph and the exit window
 *  come from shared/toast so the two windows cannot answer "how long is a
 *  failure on screen" differently. */

/** Ready-made combinations for the main shortcut. */
const HOTKEY_PRESETS = [
  "Alt+Space",
  "Ctrl+Space",
  "Alt+Enter",
  "Ctrl+Alt+Space",
  "Ctrl+K",
];

const NAV: { group: string; items: { id: string; label: string; icon: string }[] }[] = [
  {
    group: "偏好",
    items: [
      { id: "general", label: "常规", icon: "sliders" },
      { id: "appearance", label: "外观", icon: "palette" },
      { id: "hotkeys", label: "快捷键", icon: "keyboard" },
    ],
  },
  {
    group: "搜索",
    items: [
      { id: "search", label: "搜索", icon: "search" },
      { id: "index", label: "索引", icon: "database" },
      { id: "favorites", label: "收藏夹", icon: "star" },
      { id: "web", label: "搜索引擎", icon: "globe" },
      { id: "commands", label: "自定义命令", icon: "terminal" },
    ],
  },
  {
    group: "功能",
    items: [
      { id: "clipboard", label: "剪贴板", icon: "clipboard" },
      { id: "features", label: "实用工具", icon: "cpu" },
      { id: "apps", label: "应用", icon: "app" },
      { id: "dialogs", label: "对话框兼容", icon: "window" },
    ],
  },
  {
    // Not 「关于」: the group already ends with an item of that name, and the
    // rail printed 「关于」 twice in a row.
    group: "信息",
    items: [
      { id: "status", label: "运行状态", icon: "activity" },
      { id: "about", label: "关于", icon: "info" },
    ],
  },
];

/**
 * Every page id in rail order — the scan walks these.
 */
const NAV_IDS: string[] = NAV.flatMap((g) => g.items.map((it) => it.id));
/// Where the settings search keeps the row labels it read off the pages.
const ROW_INDEX_KEY = "kestrel.settings.rowindex.v1";

function applyTheme(s: Settings) {
  // Language first: every label is translated while rendering.
  setLang(s.language);
  const root = document.documentElement;
  const theme = resolveTheme(s.theme);
  root.setAttribute("data-theme", theme);
  applyStyle(s.style);
  // Per-element colour overrides (empty value = theme default).
  applyColors(s, theme);
  applyWindowChrome(s);
  root.setAttribute("data-anim", s.animations ? "on" : "off");
}

/* One timestamp format for the whole settings window. The build stamp comes
   from `scripts/build-info.mjs` as `YYYY-MM-DD HH:mm:ss`, while everything
   rendered from epoch millis went through `toLocaleString()` and printed
   `2026/12/19 08:45:55` — two separators, one page (About). */
function stampText(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export default function Settings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [active, setActive] = useState("general");
  // Read by the page switch below, which has to see the page that is *still on
  // screen* when the click lands — the state itself has already moved on by the
  // time an effect could ask.
  const activeRef = useRef(active);
  activeRef.current = active;
  const [status, setStatus] = useState<IndexStatus | null>(null);
  const [apps, setApps] = useState<AppEntry[]>([]);
  const [build, setBuild] = useState<BuildInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastKind, setToastKind] = useState<ToastKind>("ok");
  const [toastOut, setToastOut] = useState(false);
  const [toastSeq, setToastSeq] = useState(0);
  const [toastRenew, setToastRenew] = useState(false);
  // Editors live at this level so a page switch cannot eat what was typed.
  const [cmdEdit, setCmdEdit] = useState<EditSession<CustomCommand>>(null);
  const [webEdit, setWebEdit] = useState<EditSession<WebEngine>>(null);

  const saveTimer = useRef<number | null>(null);
  const toastHold = useRef<number | null>(null);
  const toastExit = useRef<number | null>(null);
  // What is on screen right now, for `flashToast`: a message arriving on a
  // settled pill replaces it, one arriving mid-exit starts a fresh arrival.
  const toastUp = useRef(false);
  const toastLeaving = useRef(false);
  // The pill's own box, and the width it had before the words were replaced.
  const pillRef = useRef<HTMLDivElement | null>(null);
  const pillFrom = useRef(0);
  const loaded = useRef(false);
  const navRef = useRef<HTMLElement | null>(null);
  const markRef = useRef<HTMLSpanElement | null>(null);
  // The bar is placed from a measurement, so it must stay invisible until the
  // first one lands instead of flashing at the rail's top edge.
  const [markReady, setMarkReady] = useState(false);
  const contentRef = useRef<HTMLElement | null>(null);
  // A page hands over to the next one. The pane that is leaving leaves a still
  // copy of itself behind for one --dur-exit, because the incoming pane begins
  // at `layer-in`'s opacity 0 and the column would otherwise be empty between
  // the two (measured 1.26.0: old gone at 60 ms, new still at 0 until 72 ms).
  // `scanAll` deliberately does not come through here — it flips fourteen pages
  // inside one task and nobody is meant to see any of them.
  const showPage = useCallback((id: string) => {
    if (activeRef.current !== id) ghostPane(contentRef.current);
    setActive(id);
  }, []);
  // Which end of the rail has rows beyond it. The rail is exactly as tall as
  // its 14 rows at the ant canvas (568 px both), so any smaller work area —
  // a 1366×768 laptop at 150 %, say — puts rows out of sight with nothing on
  // screen saying so. These two flags drive the edge fade.
  const [railEdge, setRailEdge] = useState({ top: false, bottom: false });

  // One tab stop for the whole rail, arrows move inside it — the pattern every
  // tablist uses. Clicking a row also activates it, so the two input methods
  // stay in step instead of drifting into "focused but not shown".
  const onNavKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    const items = Array.from(navRef.current?.querySelectorAll<HTMLButtonElement>(".sb-nav-item") ?? []);
    if (!items.length) return;
    e.preventDefault();
    const cur = items.indexOf(document.activeElement as HTMLButtonElement);
    const at = cur < 0 ? 0 : cur;
    const next =
      e.key === "Home" ? 0
      : e.key === "End" ? items.length - 1
      : e.key === "ArrowDown" ? Math.min(items.length - 1, at + 1)
      : Math.max(0, at - 1);
    const el = items[next];
    if (el) {
      el.focus();
      el.click();
    }
  };
  // The rail's position cue. The tint on the active row answers "which page" but
  // not "where in the rail", and with four groups over 14 rows the reader loses
  // that as soon as the rail scrolls. The bar is a child of the scroller and
  // absolutely positioned from the active row's own box, so (a) it scrolls with
  // the content, (b) it never takes part in layout, and (c) switching pages
  // moves it instead of lighting up a second row. `offsetTop` is read after the
  // rail becomes the offset parent (`.sb-side { position: relative }`).
  useEffect(() => {
    const rail = navRef.current;
    const mark = markRef.current;
    if (!rail || !mark) return;
    const place = () => {
      const el = rail.querySelector<HTMLButtonElement>('.sb-nav-item[data-active="true"]');
      if (!el) {
        rail.dataset.mark = "false";
        return;
      }
      mark.style.top = `${el.offsetTop}px`;
      mark.style.height = `${el.offsetHeight}px`;
      rail.dataset.mark = "true";
      setMarkReady(true);
    };
    place();
    // Row height and the rail's own padding are per-style, so a style switch has
    // to re-measure rather than keep the previous box.
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [active, settings?.style]);

  // Keep the active row inside the rail. Switching pages moves the selection,
  // and at 660×468 the 12 rows still overflow: the browser scrolled just enough
  // to reveal the row and left the previous group heading sliced at the top
  // edge. `block: "nearest"` plus the row's own `scroll-margin-block` moves it
  // only when it is actually out of view, and never past the edge.
  useEffect(() => {
    const keepVisible = () => {
      const el = navRef.current?.querySelector<HTMLButtonElement>('.sb-nav-item[data-active="true"]');
      el?.scrollIntoView({ block: "nearest" });
    };
    keepVisible();
    // Shrinking the window makes the rail scroll again — the page the user is
    // already on has to stay reachable after the resize too.
    window.addEventListener("resize", keepVisible);
    return () => window.removeEventListener("resize", keepVisible);
  }, [active]);

  // Every page keeps the offset the reader left it at, and nobody inherits
  // somebody else's. `.sb-content` is one scroller shared by all 12 pages, so
  // leaving 自定义命令 at its end (scrollTop 564) opened 外观 at 564 as well —
  // the card's title and the first group label were already above the viewport,
  // and the page looked like it had opened in the middle. Reading the memo back
  // is what turns "where I was" into context instead of a leftover.
  //
  // The offset has to be taken while the old page is still on screen: measuring
  // it when React has already swapped the pane in reads the *clamped* leftover
  // (the short page pulls 1391 down to its own 118), and that number gets saved
  // as "where the reader was". So every scroll records itself, continuously.
  const scrollMemo = useRef<Record<string, number>>({});
  // Which quiet window is open, as a token rather than a flag. Paging twice
  // inside one beat used to end the *first* window's timer while the second was
  // still walking, and the frames in between were written back as "where the
  // reader was" — a fast A→B→A then restored the offset the reader never chose.
  // Only the token that opened the current window may close it.
  const scrollQuiet = useRef(0);
  const quietSeq = useRef(0);
  const draftPage = cmdEdit ? "commands" : webEdit ? "web" : null;
  const onContentScroll = () => {
    const el = contentRef.current;
    if (!el || scrollQuiet.current) return;
    scrollMemo.current[active] = el.scrollTop;
  };
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    // The swap itself fires a scroll (the new, shorter page clamps the old
    // offset), which is not the reader moving — keep it out of the memo.
    const token = ++quietSeq.current;
    scrollQuiet.current = token;
    // An open editor scrolled itself into view on mount (a child effect, so it
    // has already run); restoring a memo here would push it back off screen.
    // Where the reader left the page is the second half of the same gesture as
    // the pane swapping in, so it travels on that pane's own beat: on the fast
    // pointer beat the offset landed 70 ms before the page finished fading in,
    // which reads as the content sliding under a page that is still arriving.
    if (!draftPage || draftPage !== active) walkTo(el, scrollMemo.current[active] ?? 0, layerMs());
    // The quiet window has to outlast the walk, or every intermediate frame of
    // it would be written back into the memo as "where the reader was".
    const id = window.setTimeout(() => {
      if (scrollQuiet.current === token) scrollQuiet.current = 0;
    }, layerMs() + beatMs());
    return () => window.clearTimeout(id);
  }, [active, draftPage]);

  // Fading the rail's ends is the only affordance it has: its scrollbar is an
  // overlay that stays invisible until something scrolls, and a row sliced at
  // the bottom edge reads as a rendering fault rather than "there is more".
  const railSync = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    const rest = el.scrollHeight - el.clientHeight - el.scrollTop;
    const next = { top: el.scrollTop > 1, bottom: rest > 1 };
    setRailEdge((cur) => (cur.top === next.top && cur.bottom === next.bottom ? cur : next));
  }, []);
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    railSync();
    el.addEventListener("scroll", railSync, { passive: true });
    // The rail changes height when the style (and with it the window canvas)
    // changes, and when the system font scale differs — neither fires scroll.
    const ro = new ResizeObserver(railSync);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", railSync);
      ro.disconnect();
    };
  }, [settings !== null, railSync]);

  // Opening the window used to leave focus on <body>, so ↑↓/Home/End did
  // nothing at all and Tab landed on the title bar's close button before the
  // rail — 1.7.5 made the rail a single roving tab stop that nobody could
  // reach. The active row takes focus as soon as the rail exists.
  const focusRail = useCallback(() => {
    navRef.current?.querySelector<HTMLButtonElement>('.sb-nav-item[data-active="true"]')?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!settings) return;
    // Two frames: the rail is mounted but not yet laid out on the first one,
    // and focus() on an unlaid-out flex child is dropped.
    const id = requestAnimationFrame(() => requestAnimationFrame(focusRail));
    return () => cancelAnimationFrame(id);
  }, [settings !== null, focusRail]);
  // Re-render every label when the language changes.
  const lang = useLang();
  void lang;

  // ---- settings search -----------------------------------------------------
  // 14 pages, ~150 rows, no way to look for one. The index is read off the DOM
  // page by page rather than typed out a second time: a hand-kept list drifts
  // the moment a row is renamed, and a hit that points at a row that no longer
  // has that name is worse than no search at all. The walk costs ~40 ms a page
  // and happens once per window, behind a "searching" line, then it is cached.
  const [sq, setSq] = useState("");
  const [rowIndex, setRowIndex] = useState<Record<string, string[]>>({});
  const [scan, setScan] = useState<{ page: string; done: number; total: number } | null>(null);
  const idxRef = useRef<Record<string, string[]>>({});
  const scanning = useRef(false);
  // The walk is ~40 ms a page and only its *result* matters, so it is kept
  // between windows. Keyed by build + language: every release can rename a row
  // and every language renders different labels, and a hit pointing at a label
  // that no longer exists is worse than paying for one more walk.
  const indexKey = build ? `${build.version}+${build.build}|${lang}` : null;
  const scanAll = useCallback(async () => {
    if (scanning.current) return;
    const todo = NAV_IDS.filter((id) => !idxRef.current[id]);
    if (!todo.length) {
      setRowIndex({ ...idxRef.current });
      return;
    }
    scanning.current = true;
    const back = active;
    // Two pages per turn, then hand the frame back. `flushSync` commits the page
    // before the next line runs, so the rows are in the DOM the moment it
    // returns — the old code waited two frames (32 ms) for the same guarantee,
    // and 14 × 32 ms was most of the 678 ms measured on the first keystroke.
    // But not waiting at all is worse in a different way: the whole walk then
    // runs inside one task (283 ms measured on 1.7.33) and the "searching,
    // 40 %" line never paints. Yielding between pairs keeps the window alive
    // and lets the progress be read while it walks.
    const BATCH = 2;
    for (let i = 0; i < todo.length; i++) {
      const id = todo[i];
      setScan({ page: id, done: i, total: todo.length });
      flushSync(() => setActive(id));
      const labels = Array.from(contentRef.current?.querySelectorAll<HTMLElement>(".row-label") ?? [])
        .map((el) => (el.textContent ?? "").trim())
        .filter(Boolean);
      idxRef.current[id] = labels;
      if ((i + 1) % BATCH === 0 && i + 1 < todo.length) {
        await new Promise((r) => window.setTimeout(r, 0));
      }
    }
    scanning.current = false;
    if (indexKey) {
      try {
        window.localStorage.setItem(
          ROW_INDEX_KEY,
          JSON.stringify({ key: indexKey, pages: idxRef.current })
        );
      } catch {
        // A window that cannot store it just walks again next time.
      }
    }
    // Restore in the same commit as the last read: going back through React's
    // scheduler here left the window on the thirteenth page for a frame.
    flushSync(() => {
      setScan(null);
      setRowIndex({ ...idxRef.current });
      setActive(back);
    });
  }, [active, indexKey]);

  // Load the saved walk once the build and language are known. Without it the
  // first search of every window pays 451 ms to read the same 14 pages it read
  // last time; with it the popup answers on the first keystroke.
  useEffect(() => {
    if (!indexKey) return;
    if (Object.keys(idxRef.current).length >= NAV_IDS.length) return;
    let saved: { key?: string; pages?: Record<string, string[]> } | null = null;
    try {
      saved = JSON.parse(window.localStorage.getItem(ROW_INDEX_KEY) ?? "null");
    } catch {
      saved = null;
    }
    if (!saved || saved.key !== indexKey || !saved.pages) return;
    let took = 0;
    for (const id of NAV_IDS) {
      const labels = saved.pages[id];
      if (!Array.isArray(labels) || !labels.every((l) => typeof l === "string")) continue;
      // Never overwrite a page read in this session.
      if (!idxRef.current[id]) idxRef.current[id] = labels;
      took += 1;
    }
    if (took) setRowIndex({ ...idxRef.current });
  }, [indexKey]);

  // Start on the first keystroke, not on page load: someone who never searches
  // this window pays nothing for it.
  useEffect(() => {
    if (!sq.trim() || Object.keys(rowIndex).length === NAV_IDS.length) return;
    const id = window.setTimeout(() => void scanAll(), 180);
    return () => window.clearTimeout(id);
  }, [sq, rowIndex, scanAll]);

  // Before the walk has finished the index knows nothing, and the popup used to
  // say 没有匹配的设置 during the debounce and the first pages — a false answer
  // to a question it had not asked yet.
  const warming = !scan && Object.keys(rowIndex).length < NAV_IDS.length;
  const hits = useMemo(() => {    const q = sq.trim().toLowerCase();
    if (!q) return [] as { id: string; page: string; label?: string }[];
    const out: { id: string; page: string; label?: string }[] = [];
    for (const g of NAV) {
      for (const it of g.items) {
        const page = t(it.label);
        if (page.toLowerCase().includes(q)) out.push({ id: it.id, page });
        for (const label of rowIndex[it.id] ?? []) {
          if (label.toLowerCase().includes(q)) out.push({ id: it.id, page, label });
        }
      }
    }
    return out.slice(0, 24);
  }, [sq, rowIndex, lang]);

  // Land on the row, not just the page: the page has a dozen of them and the
  // one that matched is the reason the search was run.
  const jumpTo = useCallback((h: { id: string; label?: string }) => {
    setSq("");
    showPage(h.id);
    if (!h.label) return;
    window.setTimeout(() => {
      const rows = Array.from(contentRef.current?.querySelectorAll<HTMLElement>(".row") ?? []);
      const el = rows.find((r) => (r.querySelector(".row-label")?.textContent ?? "").trim() === h.label);
      if (!el) return;
      el.scrollIntoView({ block: "center" });
      el.setAttribute("data-flash", "true");
      window.setTimeout(() => el.removeAttribute("data-flash"), 1600);
    }, 90);
  }, [showPage]);

  const load = useCallback(async () => {
    const s = await api.getSettings();
    setSettings(s);
    applyTheme(s);
    loaded.current = true;
  }, []);

  useEffect(() => {
    load();
    api.indexStatus().then(setStatus).catch(() => {});
    api.buildInfo().then(setBuild).catch(() => {});
  }, [load]);

  useEffect(() => {
    const un = listenShown();
    return () => {
      un.then((f) => f());
    };
  }, []);

  // Adopt the update job for the whole page, not just the 关于 pane that renders
  // it: a transfer in install mode has to be handed over exactly once, and
  // that must not depend on which tab happens to be open.
  useEffect(() => {
    initUpdateJob();
  }, []);

  // Esc closes the window — the keyboard's only way out now that the title bar
  // is out of the tab order. Three cases are left alone: the shortcut recorder
  // (it consumes Escape itself, before this listener runs), a text field (Esc
  // means "stop editing here", not "close everything"), and anything that
  // already handled the key.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
      const el = document.activeElement as HTMLElement | null;
      const typing =
        !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (typing) {
        el.blur();
        return;
      }
      getCurrentWindow().hide();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The job also gets a strip of its own, above the pane. A download started in
  // the launcher must be visible on whatever tab this window happens to be on,
  // not only under 关于.
  const pageJob = useUpdateJob();

  async function listenShown() {
    const { listen } = await import("@tauri-apps/api/event");
    return listen("settings://shown", () => {
      load();
      api.indexStatus().then(setStatus).catch(() => {});
    });
  }

  // The pending "just deleted" entry. Declared above `save` because the save
  // toast stays quiet while the strip is offering the way back: two messages
  // for one click, one of them covering the list, is worse than one.
  const undoRef = useRef<UndoItem | null>(null);
  const undoTimer = useRef<number | null>(null);

  // debounced save
  const save = useCallback((next: Settings) => {
    if (!loaded.current) return;
    applyTheme(next);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      api.saveSettings(next).then(
        () => {
          if (!undoRef.current) flashToast(t("已保存"));
        },
        () => flashToast(t("保存失败"), "bad")
      );
    }, 350);
  }, []);

  // Same two-stage dismissal as the launcher's toast: `toastOut` runs the CSS
  // exit, and the node is dropped --dur-fast later. The identity check
  // (`cur === msg`) is kept so a message that has already been replaced by a
  // newer one is not torn down by the older message's timer.
  const flashToast = useCallback((msg: string, kind: ToastKind = "ok") => {
    if (toastHold.current) window.clearTimeout(toastHold.current);
    if (toastExit.current) window.clearTimeout(toastExit.current);
    // A settled pill plus a new message is a replacement: it re-arrives from
    // 0.55 (`toast-renew`) instead of remounting at opacity 0, which measured
    // 0.99 → 0 on one frame and read as a flicker.
    const replacing = toastUp.current && !toastLeaving.current;
    // The pill's box is measured *before* the words change — after the commit it
    // is already the new width, which is the whole problem `widthFlight` solves.
    pillFrom.current = replacing ? (pillRef.current?.getBoundingClientRect().width ?? 0) : 0;
    setToastRenew(replacing);
    toastUp.current = true;
    toastLeaving.current = false;
    setToastOut(false);
    setToast(msg);
    setToastKind(kind);
    // Keyed by message count so a second message remounts and replays an
    // entrance: reusing the node only replaced the text, and the pill stayed
    // fully opaque through the swap (`cur === msg` alone cannot catch
    // 「已保存」twice in a row either).
    setToastSeq((n) => n + 1);
    toastHold.current = window.setTimeout(() => {
      setToastOut(true);
      toastLeaving.current = true;
      toastExit.current = window.setTimeout(() => {
        setToast((cur) => (cur === msg ? null : cur));
        toastUp.current = false;
        toastLeaving.current = false;
      }, TOAST_EXIT_MS);
    }, TOAST_HOLD[kind]);
  }, []);

  // The replacement changes the words in one commit, so the pill's box changes
  // in one frame too. Measured on 1.26.0: 「已复制路径」86 px → 「已复制带引号路径」
  // 122 px, i.e. both edges jumped 18 px outward while the 3 px nudge insisted
  // this was still the same pill. The width rides the same --dur-fast beat.
  useLayoutEffect(() => {
    if (!toastSeq) return;
    widthFlight(pillRef.current, pillFrom.current);
  }, [toastSeq]);

  const update = useCallback(
    <K extends keyof Settings>(key: K, value: Settings[K]) => {
      if (!settings) return;
      const next = { ...settings, [key]: value };
      setSettings(next);
      save(next);
    },
    [settings, save]
  );

  // The committed settings, for edits that must apply to what is on screen
  // *now* rather than to the snapshot a pane captured when it rendered.
  const latest = useRef<Settings | null>(null);
  useEffect(() => {
    latest.current = settings;
  }, [settings]);

  // Path for restoring a deleted entry. Undo runs seconds after the delete, so
  // it has to read the live list: a second delete inside the window would
  // otherwise be undone too, because the restoring pane still holds the older
  // array in its closure.
  const updateList = useCallback(
    <K extends keyof Settings>(key: K, fn: (cur: Settings[K]) => Settings[K]) => {
      const cur = latest.current;
      if (!cur) return;
      const next = { ...cur, [key]: fn(cur[key]) };
      setSettings(next);
      save(next);
    },
    [save]
  );

  // One slot, not a stack: only the most recent delete is recoverable, and the
  // footer says so instead of a dialog interrupting the click that caused it.
  const [undo, setUndo] = useState<UndoItem | null>(null);

  const offerUndo = useCallback((what: { kind: UndoKind; label: string }, restore: () => void) => {
    const item = { kind: what.kind, label: what.label, restore };
    undoRef.current = item;
    setUndo(item);
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => {
      undoRef.current = null;
      setUndo(null);
    }, UNDO_MS);
  }, []);

  const takeUndo = useCallback(() => {
    const item = undoRef.current;
    if (!item) return;
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    undoRef.current = null;
    setUndo(null);
    item.restore();
  }, []);

  useEffect(() => () => {
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
  }, []);

  // Ctrl+Z is the second way back. It stays out of the way of a text field,
  // where the browser's own undo is the right answer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (e.key.toLowerCase() !== "z" || !undoRef.current) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      e.preventDefault();
      takeUndo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [takeUndo]);

  // Bulk variant: several fields must change in one save (e.g. resetting every
  // colour override). Sequential `update` calls would all start from the same
  // stale snapshot and only the last one would survive.
  const updateMany = useCallback(
    (patch: Partial<Settings>) => {
      if (!settings) return;
      const next = { ...settings, ...patch };
      setSettings(next);
      save(next);
    },
    [settings, save]
  );

  if (!settings) {
    return (
      <div className="settings-root">
        <div style={{ margin: "auto", color: "var(--text-3)" }}>{t("加载中…")}</div>
      </div>
    );
  }

  const pageLabel = NAV.flatMap((g) => g.items).find((i) => i.id === active)?.label ?? "";

  return (
    <div className="settings-root">
      {/* Apple draws a traffic light instead of a title-bar close button. Only
          the red one is kept: the settings window cannot be minimised or
          resized, and two dead circles next to a live one invite the wrong
          click. */}
      <div className="traffic">
        {/* Out of the tab order on purpose: this is a pointer affordance, and
            it used to be the first thing Tab reached — before the rail, before
            any control the keyboard user came here for. Esc closes instead. */}
        <button className="tl" data-tl="close" tabIndex={-1} title={t("关闭")} onClick={() => getCurrentWindow().hide()} />
      </div>

      <div className="sb-title" data-tauri-drag-region>
        <div className="brand">
          <div className="logo" role="img" aria-label="Kestrel" />
          {/* Was "Kestrel 设置" + a <small>隼</small>, which read as one word:
              "Kestrel 设置隼". The brand is "Kestrel 隼"; the page name already
              sits on the right, so the title bar no longer repeats 设置. */}
          <span>{t("Kestrel 隼")}</span>
        </div>
        <div className="spacer" />
        {/* Search sits in the title bar because it is the only strip that is on
            screen in every skin and every scroll position: the rail is already
            14 rows tall and the crumb does not exist in Apple or Material. */}
        <div className="tb-search" data-open={sq.trim() ? "true" : undefined}>
          <Icon name="search" size={13} />
          <input
            className="tb-q"
            value={sq}
            placeholder={t("搜索设置")}
            aria-label={t("搜索设置")}
            spellCheck={false}
            onChange={(e) => setSq(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setSq("");
              } else if (e.key === "Enter" && hits[0]) {
                e.preventDefault();
                jumpTo(hits[0]);
              }
            }}
          />
          {/* beat:instant — 标题栏内的清除按钮，跟着字段 */}
          {sq && (
            <button type="button" className="tb-x" aria-label={t("清除")} onClick={() => setSq("")}>
              <Icon name="close" size={11} />
            </button>
          )}
          {sq.trim() && (
            <div className="tb-pop" role="listbox" aria-label={t("搜索结果")}>
              {/* beat:instant — 浮层内的扫描提示，随浮层同拍 */}
              {(scan || warming) && (
                <div className="ss-note">
                  {t("正在搜索全部设置…")}
                  {scan && <span className="ss-prog">{Math.round((scan.done / scan.total) * 100)}%</span>}
                </div>
              )}
              {/* beat:instant — 浮层内的 0 命中提示，随浮层同拍 */}
              {!scan && !warming && !hits.length && <div className="ss-note">{t("没有匹配的设置")}</div>}
              {hits.map((h) => (
                <button
                  key={`${h.id}:${h.label ?? ""}`}
                  type="button"
                  className="ss-hit"
                  role="option"
                  aria-selected={false}
                  onClick={() => jumpTo(h)}
                >
                  <span className="ss-page">{h.page}</span>
                  {h.label ? <span className="ss-label">{h.label}</span> : <span className="ss-label ss-all">{t("整页")}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="title-name">{t("设置")}</div>
        <button className="win-ctl" title={t("关闭")} tabIndex={-1} data-close onClick={() => getCurrentWindow().hide()}>
          <Icon name="close" size={16} />
        </button>
      </div>

      <div className="sb-body" data-scanning={scan ? "true" : undefined}>
        <nav
          className="sb-side"
          role="tablist"
          aria-orientation="vertical"
          aria-label={t("设置")}
          ref={navRef}
          onKeyDown={onNavKeyDown}
          data-edge-top={railEdge.top || undefined}
          data-edge-bottom={railEdge.bottom || undefined}
          data-mark={markReady ? "true" : undefined}
        >
          {/* Where the current page sits in the rail. The active row's tint says
              *which* page it is; this 3 px bar is the only thing that says where
              it is, and it travels rather than blinking on two rows at once. */}
          <span className="sb-mark" ref={markRef} aria-hidden="true" />
          {NAV.map((g) => (
            <div key={g.group} className="nav-group">
              <div className="nav-group-label" aria-hidden="true">{t(g.group)}</div>
              {g.items.map((it) => (
                // A real <button>, not a clickable <div>: the sidebar is the
                // only way into any page, and it used to be reachable by mouse
                // alone — 12 rows, 12 tab stops nobody could take. Roving
                // tabindex keeps the whole rail to a single stop, arrows move.
                <button
                  key={it.id}
                  type="button"
                  className="sb-nav-item"
                  role="tab"
                  aria-selected={active === it.id}
                  tabIndex={active === it.id ? 0 : -1}
                  title={t(it.label)}
                  data-active={active === it.id}
                  // A page holding an unfinished edit keeps a dot, so leaving it
                  // is a choice rather than an accident nobody can see.
                  data-draft={(it.id === "commands" ? cmdEdit : it.id === "web" ? webEdit : null) ? true : undefined}
                  aria-label={
                    (it.id === "commands" ? cmdEdit : it.id === "web" ? webEdit : null)
                      ? `${t(it.label)}（${t("未保存的修改")}）`
                      : undefined
                  }
                  onClick={() => showPage(it.id)}
                >
                  <span className="nav-ic">
                    <Icon name={it.icon} size={17} />
                  </span>
                  <span className="nav-label">{t(it.label)}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        <main className="sb-content" ref={contentRef} onScroll={onContentScroll}>
          <div className="sb-crumb">
            <span>{t("设置")}</span>
            <span className="crumb-sep">›</span>
            <b>{t(pageLabel)}</b>
          </div>
          {/* Same job as the launcher banner: a transfer started there is shown
              on every tab of this window, and the strip is also the way to the
              关于 pane where its actions live. */}
          {pageJob && active !== "about" && (
            <button
              type="button"
              className="sb-upd"
              data-status={pageJob.status}
              onClick={() => showPage("about")}
              title={t("更新")}
            >
              <Icon name="refresh" size={14} />
              <span className="sb-upd-text">{phaseLabelOfJob(pageJob)}</span>
              {pageJob.status === "downloading" && (
                <span className="sb-upd-bar">
                  <span className="sb-upd-fill" style={{ width: `${progressShare(pageJob)}%` }} />
                </span>
              )}
            </button>
          )}
          <div className="sb-pane" key={active}>
            {active === "general" && (
              <GeneralPane s={settings} update={update} updateMany={updateMany} flash={flashToast} />
            )}
            {active === "appearance" && (
              <AppearancePane s={settings} update={update} updateMany={updateMany} />
            )}
            {active === "hotkeys" && <HotkeysPane s={settings} update={update} flash={flashToast} />}
            {active === "search" && <SearchPane s={settings} update={update} />}
            {active === "index" && (
              <IndexPane
                s={settings}
                update={update}
                updateList={updateList}
                offerUndo={offerUndo}
                status={status}
                setStatus={setStatus}
              />
            )}
            {active === "favorites" && (
              <FavoritesPane s={settings} update={update} updateList={updateList} offerUndo={offerUndo} />
            )}
            {active === "web" && (
              <WebPane
                s={settings}
                update={update}
                updateList={updateList}
                offerUndo={offerUndo}
                edit={webEdit}
                setEdit={setWebEdit}
              />
            )}
            {active === "commands" && (
              <CommandsPane
                s={settings}
                update={update}
                updateList={updateList}
                offerUndo={offerUndo}
                edit={cmdEdit}
                setEdit={setCmdEdit}
              />
            )}
            {active === "clipboard" && <ClipboardPane s={settings} update={update} />}
            {active === "features" && <FeaturesPane s={settings} update={update} />}
            {active === "apps" && <AppsPane apps={apps} setApps={setApps} />}
            {active === "dialogs" && <DialogsPane />}
            {active === "status" && <RuntimePane go={jumpTo} />}
            {active === "about" && <AboutPane build={build} s={settings} update={update} />}
          </div>
        </main>
      </div>

      <div className="sb-footer">
        {undo ? (
          // Takes the place of the save state rather than floating above the
          // pane: the row is already gone, so the strip is the only thing that
          // can say what went and how to get it back.
          <div className="undo" role="status" aria-live="polite">
            <Icon name={undo.kind === "deleted" ? "trash" : "pen"} size={14} />
            <span className="undo-text" title={undo.label}>
              {undo.kind === "deleted"
                ? t("已删除「{name}」", { name: undo.label })
                : t("已修改「{name}」", { name: undo.label })}
            </span>
            <button className="btn" data-size="sm" onClick={takeUndo}>
              <Icon name="refresh" size={14} />{t("撤销")}</button>
            <span className="undo-key">Ctrl+Z</span>
          </div>
        ) : (
          <div className="save-state">
            <span className="status-dot" data-state="ready" />{t("设置实时保存")}</div>
        )}
        <div className="spacer" />
        <button
          className="btn"
          onClick={async () => {
            const fresh = await api.resetSettings();
            setSettings(fresh);
            applyTheme(fresh);
            flashToast(t("已恢复默认"));
          }}
        >
          <Icon name="refresh" size={15} />{t("恢复默认")}</button>
      </div>

      {toast && (
        <div className="toast" key={toastSeq} ref={pillRef} data-kind={toastKind} data-renew={toastRenew ? "true" : undefined} data-out={toastOut ? "true" : undefined}>
          <Icon name={TOAST_ICON[toastKind]} size={14} />
          <span className="msg">{toast}</span>
        </div>
      )}
    </div>
  );
}

/* ============================ shared bits ============================ */

type Updater = <K extends keyof Settings>(key: K, value: Settings[K]) => void;

/** Restores a deleted entry against the live list rather than a stale one. */
type ListUpdater = <K extends keyof Settings>(key: K, fn: (cur: Settings[K]) => Settings[K]) => void;

/** What a pane hands the footer after it deletes or rewrites something. */
type UndoKind = "deleted" | "edited";
type UndoOffer = (what: { kind: UndoKind; label: string }, restore: () => void) => void;
type UndoItem = { kind: UndoKind; label: string; restore: () => void };

/**
 * An edit in progress, owned by the window instead of by the pane.
 *
 * Panes are mounted one at a time — clicking any rail row unmounts the current
 * one — and the draft lived inside the editor, so switching page threw away
 * everything typed so far without a word. Holding it here means coming back to
 * the page reopens the same editor with the same values, and the rail can say
 * that a page still has something unsaved.
 */
type EditSession<T> = { id: string; isNew: boolean; value: T } | null;

/** How long the footer keeps offering the way back. */
const UNDO_MS = 8000;

/** Mirrors `Settings::default()` in src-tauri/src/model.rs — keep the two in step. */
const WINDOW_DEFAULTS = {
  opacity: 0.98,
  blur: true,
  cornerRadius: 18,
  fontScale: 1,
};

/**
 * A switch. `disabled` keeps the stored value visible while the master switch
 * that owns it is off — the control must not look operable then (K-08).
 */
/**
 * The label id of the row a control sits in, so a switch can borrow its name.
 *
 * The switch itself is an empty 44×24 pill: read aloud it was "button" and
 * nothing more — `aria-pressed` says what state it is in, never which setting
 * it belongs to. The row knows the label, so it hands the id down.
 */
const RowLabelId = createContext<string | null>(null);

function Toggle({
  on,
  onChange,
  disabled,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const labelId = useContext(RowLabelId);
  return (
    <button
      className="switch"
      data-on={on}
      disabled={disabled}
      role="switch"
      aria-checked={on}
      aria-labelledby={labelId ?? undefined}
      aria-label={labelId ? undefined : t("开关")}
      title={disabled ? t("上级开关已关闭") : undefined}
      onClick={() => {
        if (disabled) return;
        onChange(!on);
      }}
    >
      <span />
    </button>
  );
}

function Row({
  label,
  desc,
  onReset,
  tone,
  children,
}: {
  label: string;
  desc?: string;
  /** Double-clicking the label column restores this row's default. */
  onReset?: () => void;
  /** `warn` tints the row: used for a setting that demonstrably did not apply. */
  tone?: "warn";
  children?: React.ReactNode;
}) {
  const labelId = useId();
  // The label column is the biggest target in the row and clicking it did
  // nothing: only the 44 px switch answered. A row whose control is a single
  // switch now toggles from its text too. Rows with a narrower, multi-part
  // control are left alone — clicking a label beside a segmented row has no one
  // obvious meaning. Double-click still resets, so the two clicks it spends
  // cancel out.
  const onMainClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const tgt = e.target as HTMLElement;
    if (tgt.closest("button, a, input, select, textarea, label")) return;
    const ctl = (e.currentTarget.parentElement?.querySelector(".row-ctl") ?? null) as HTMLElement | null;
    const only = ctl && ctl.children.length === 1 ? (ctl.firstElementChild as HTMLElement) : null;
    if (only && only.classList.contains("switch") && !only.hasAttribute("disabled")) only.click();
  };
  return (
    <div className="row" data-tone={tone}>
      <div
        className="row-main"
        data-resettable={onReset ? "true" : undefined}
        data-hint={onReset ? t("双击恢复默认") : undefined}
        onClick={onMainClick}
        onDoubleClick={onReset}
      >
        <div className="row-label" id={labelId}>{label}</div>
        {/* beat:instant — 说明文字是行的值，跟着行 */}
        {desc && <div className="row-desc">{desc}</div>}
      </div>
      <div className="row-ctl">
        <RowLabelId.Provider value={labelId}>{children}</RowLabelId.Provider>
      </div>
    </div>
  );
}

/**
 * A titled group of settings.
 *
 * Three nested layers rather than two, because the styles disagree on where
 * the boundary sits: Fluent removes the card and gives every row its own,
 * Apple keeps one container and divides rows with hairlines, Material colours
 * the container instead of outlining it, Ant draws the card around the whole
 * group and turns the heading into its header. A single `.card` cannot express
 * those four, so the heading gets its own element and the card becomes the
 * body that each style redefines.
 */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="sec">
      <div className="sec-head">{title}</div>
      <div className="sec-body">{children}</div>
    </section>
  );
}

function Slider({
  value,
  min,
  max,
  step,
  fmt,
  onChange,
  disabled,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  fmt?: (v: number) => string;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="slider" data-off={disabled ? "true" : undefined}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        /* The groove paints its own fill: CSS cannot know where the thumb is,
           so the ratio is published here and the two-stop gradient reads it. */
        style={
          {
            "--fill": `${max > min ? ((value - min) / (max - min)) * 100 : 0}%`,
          } as React.CSSProperties
        }
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      <span className="slider-val">{fmt ? fmt(value) : value}</span>
    </div>
  );
}

function Seg<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg sz-lg">
      {options.map((o) => (
        <button key={o.v} data-active={value === o.v} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ============================ panes ============================ */

function GeneralPane({
  s,
  update,
  updateMany,
  flash,
}: {
  s: Settings;
  update: Updater;
  updateMany: (patch: Partial<Settings>) => void;
  flash: (msg: string, kind?: ToastKind) => void;
}) {
  const [svc, setSvc] = useState<boolean | null>(null);
  const [elevated, setElevated] = useState<boolean | null>(null);
  const [fallback, setFallback] = useState<OpenFallback | null>(null);
  useEffect(() => {
    api.serviceStatus().then(setSvc).catch(() => setSvc(false));
    api.isElevated().then(setElevated).catch(() => setElevated(false));
    api.openFallbackInfo().then(setFallback).catch(() => setFallback(null));
  }, []);

  const onToggleAdmin = async (v: boolean) => {
    // Only a real change of privilege needs the restart round trip.
    if (elevated === null || v === elevated) {
      update("runAsAdmin", v);
      return;
    }
    const ok = await confirmDialog(
      v
        ? t("将以管理员身份重启 Kestrel，Windows 会弹出 UAC 授权窗口。是否继续？")
        : t("将取消管理员权限并重启 Kestrel。是否继续？"),
      { title: t("以管理员身份运行"), kind: "warning" },
    ).catch(() => false);
    if (!ok) return;
    const status = await api.setRunAsAdmin(v).catch(() => "failed" as const);
    if (status === "failed") {
      // Nothing was stored, so the toggle must not pretend it changed.
      flash(
        v
          ? t("已取消提权，设置未更改")
          : t("无法取消管理员权限，请手动重启 Kestrel"),
      );
      return;
    }
    update("runAsAdmin", v);
  };

  return (
    <>
      <h1>{t("常规")}</h1>
      <p className="pane-sub">{t("启动行为、交互方式与语言。")}</p>

      <Section title={t("启动")}>
        <div className="card">
          <Row label={t("开机自启动")} desc={t("登录 Windows 后自动运行 Kestrel")}>
            <Toggle on={s.launchAtStartup} onChange={(v) => update("launchAtStartup", v)} />
          </Row>
          <Row label={t("启动后最小化")} desc={t("启动时不弹出启动器")}>
            <Toggle on={s.startMinimized} onChange={(v) => update("startMinimized", v)} />
          </Row>
          <Row
            label={t("桌面快捷方式")}
            desc={t("在桌面创建 Kestrel 图标；默认不创建")}
          >
            <Toggle
              on={s.desktopShortcut === true}
              onChange={async (v) => {
                const ok = await api.setDesktopShortcut(v).catch(() => false);
                if (ok) {
                  update("desktopShortcut", v);
                  return;
                }
                flash(
                  v
                    ? t("无法创建桌面快捷方式，请检查桌面文件夹的写入权限")
                    : t("无法删除桌面快捷方式，请检查该文件的权限"),
                );
              }}
            />
          </Row>
          <Row
            label={t("安装为服务")}
            desc={
              svc === null
                ? t("读取守护状态中…")
                : svc
                  ? t("已启用：Kestrel 被意外关闭时会自动重启；关闭开关即卸载服务")
                  : t("在任务计划程序中注册登录任务，Kestrel 被意外关闭时自动重启（需要管理员权限）")
            }
          >
            <Toggle
              on={svc === true}
              onChange={async (v) => {
                const res = v ? await api.serviceInstall() : await api.serviceUninstall();
                if (res === "ok") {
                  setSvc(v);
                  return;
                }
                // The toggle snaps back either way — always say why, otherwise
                // it just looks broken.
                if (res === "needsAdmin") {
                  void message(
                    t(
                      "「安装为服务」会在任务计划程序中注册登录任务，需要管理员权限。请先在「常规 › 以管理员身份运行」中提权重启 Kestrel，再开启此开关。",
                    ),
                    { title: t("需要管理员权限"), kind: "warning" },
                  );
                } else {
                  flash(
                    v
                      ? t("无法注册守护进程，请检查系统权限")
                      : t("无法卸载守护进程，请检查系统权限"),
                  );
                }
              }}
            />
          </Row>
        </div>
      </Section>

      <Section title={t("交互")}>
        <div className="card">
          <Row label={t("打开后自动隐藏")} desc={t("选择结果后立即隐藏启动器")}>
            <Toggle on={s.closeAfterOpen} onChange={(v) => update("closeAfterOpen", v)} />
          </Row>
          <Row label={t("隐藏时清空查询")} desc={t("每次打开都从空白查询开始；与「记住上次查询」互斥")}>
            <Toggle on={s.clearQueryOnHide} onChange={(v) => updateMany({ clearQueryOnHide: v, rememberLastQuery: v ? false : s.rememberLastQuery })} />
          </Row>
          <Row label={t("记住上次查询")} desc={t("打开时恢复上一次的搜索词；与「隐藏时清空查询」互斥")}>
            <Toggle on={s.rememberLastQuery} onChange={(v) => updateMany({ rememberLastQuery: v, clearQueryOnHide: v ? false : s.clearQueryOnHide })} />
          </Row>
          <Row label={t("单击打开")} desc={t("在结果列表单击即可打开（默认双击）")}>
            <Toggle on={s.singleClickOpen} onChange={(v) => update("singleClickOpen", v)} />
          </Row>
        </div>
      </Section>

      <Section title={t("权限")}>
        <div className="card">
          <Row
            label={t("以管理员身份运行")}
            desc={
              elevated === null
                ? t("读取当前权限中…")
                : elevated
                  ? t("当前已以管理员权限运行，安装服务、写入系统目录等操作会直接执行")
                  : t("开启后 Kestrel 将以管理员权限重启，需要提权的操作不再被拒绝；每次启动 Windows 都会请求 UAC 授权")
            }
          >
            {/* An already elevated process (e.g. started from an elevated
                shell) shows ON even when the setting is off: that is the
                state the user is actually in, and switching it off performs
                the de-elevating restart. */}
            <Toggle on={s.runAsAdmin || elevated === true} onChange={onToggleAdmin} />
          </Row>
          <Row
            label={t("搜索结果的打开权限")}
            desc={
              s.openPrivilege === "inherit"
                ? t("继承 Kestrel 权限：以 Kestrel 当前权限打开；Kestrel 以管理员运行时，打开的程序同样提权，且不弹 UAC")
                : s.openPrivilege === "admin"
                  ? t("每次打开可执行结果都会弹出 UAC 授权窗口")
                  : t("与双击一致：与在资源管理器里双击相同，以普通权限启动；目标程序自身要求管理员时，Windows 仍会弹出 UAC")
            }
          >
            <div className="seg seg-privilege">
              <button
                data-active={!s.openPrivilege || s.openPrivilege === "normal"}
                onClick={() => update("openPrivilege", "normal")}
              >
                {t("与双击一致")}
              </button>
              <button
                data-active={s.openPrivilege === "inherit"}
                onClick={() => update("openPrivilege", "inherit")}
              >
                {t("继承 Kestrel 权限")}
              </button>
              <button
                data-active={s.openPrivilege === "admin"}
                onClick={() => update("openPrivilege", "admin")}
              >
                {t("始终管理员")}
              </button>
            </div>
          </Row>
          {/* A downgrade that silently did not happen is reported here, after
              the fact: the launcher is already hidden when the hand-off
              fails, so this row is the only place the user can learn that the
              last result ran with administrator rights anyway. */}
          {fallback && (
            <Row
              tone="warn"
              label={t("最近一次打开没能降权")}
              desc={t("“{name}”实际以管理员权限启动（{time}），未按所选方式执行。", {
                name: fallback.name,
                time: new Date(fallback.ts).toLocaleString(),
              })}
            >
              <button
                className="btn"
                data-size="sm"
                onClick={() => {
                  void api.openFallbackClear();
                  setFallback(null);
                }}
              >
                {t("知道了")}
              </button>
            </Row>
          )}
        </div>
      </Section>

      <Section title={t("语言")}>
        <div className="card">
          <Row
            label={t("界面语言")}
            desc={
              s.language === "system"
                ? t("跟随 Windows 显示语言（当前：{lang}）", {
                    lang: LANGS.find((l) => l.id === systemLang())?.label ?? "",
                  })
                : t("切换后立即生效")
            }
          >
            <div className="seg seg-lang">
              <button
                data-active={s.language === "system"}
                onClick={() => update("language", "system")}
              >
                {t("跟随系统")}
              </button>
              {LANGS.map((l) => (
                <button
                  key={l.id}
                  data-active={s.language === l.id}
                  onClick={() => update("language", l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </Row>
        </div>
      </Section>
    </>
  );
}

/** A preset card. The miniature window is painted entirely with that scheme's
 *  real tokens, so a multi-hue scheme looks different from a single-hue one
 *  at a glance — and the colour strip spells out the hues involved. */
function SchemeCard({
  def,
  theme,
  active,
  onPick,
}: {
  def: SchemeDef;
  theme: "light" | "dark";
  active: boolean;
  onPick: () => void;
}) {
  const pal = schemePalette(def, theme);
  return (
    <button
      className="scheme"
      type="button"
      data-active={active}
      data-family={def.family}
      onClick={onPick}
      title={t(def.desc)}
    >
      <span
        className="scheme-preview"
        style={{ background: pal["--bg"], borderColor: pal["--border"] }}
      >
        <span className="scheme-side" style={{ background: pal["--bg-sunken"] }}>
          <span className="scheme-side-dot" style={{ background: pal["--accent"] }} />
          <span className="scheme-side-bar" style={{ background: pal["--text-3"] }} />
          <span className="scheme-side-bar short" style={{ background: pal["--text-3"] }} />
        </span>
        <span className="scheme-body">
          <span
            className="scheme-card"
            style={{ background: pal["--surface"], borderColor: pal["--border"] }}
          >
            <span className="scheme-line" style={{ background: pal["--text"] }} />
            <span className="scheme-line dim" style={{ background: pal["--text-2"] }} />
          </span>
          <span className="scheme-row" style={{ background: pal["--surface-2"] }}>
            <span className="scheme-line faint" style={{ background: pal["--text-3"] }} />
            <span className="scheme-btn" style={{ background: pal["--accent"] }} />
          </span>
        </span>
        {active && (
          <span className="scheme-tick">
            <Icon name="check" size={10} />
          </span>
        )}
      </span>
      <span className="scheme-name">{t(def.label)}</span>
      <span className="scheme-swatches" aria-hidden="true">
        {schemeSwatches(pal).map((c, i) => (
          <i key={i} style={{ background: c }} />
        ))}
      </span>
    </button>
  );
}

function SchemeGroup({
  title,
  desc,
  tag,
  schemes,
  theme,
  activeId,
  onPick,
}: {
  title: string;
  desc: string;
  tag: string;
  schemes: SchemeDef[];
  theme: "light" | "dark";
  activeId: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="scheme-group" data-single={schemes.length === 1}>
      <div className="scheme-group-head">
        <span className="scheme-group-title">{t(title)}</span>
        <span className="scheme-group-tag">{t(tag)}</span>
        <span className="scheme-group-desc">{t(desc)}</span>
      </div>
      <div className="schemes">
        {schemes.map((def) => (
          <SchemeCard
            key={def.id}
            def={def}
            theme={theme}
            active={activeId === def.id}
            onPick={() => onPick(def.id)}
          />
        ))}
      </div>
    </div>
  );
}

/** A miniature window drawn with the generated palette, plus the measured
 *  contrast ratios. Seeing the whole scheme (and its numbers) before applying
 *  it is the whole point: a preset should never be a readability surprise. */
function PalettePreview({
  name,
  mode,
  pal,
  report,
  allOk,
}: {
  name: string;
  mode: string;
  pal: Palette;
  report: ContrastCheck[];
  allOk: boolean;
}) {
  return (
    <div className="palette-preview">
      <div className="pp-head">
        <span className="pp-title">{t("当前方案")}</span>
        <span className="pp-name">{name}</span>
        <span className="pp-mode">{mode}</span>
      </div>
      <div
        className="pp-window"
        style={{ background: pal["--bg"], borderColor: pal["--border"] }}
      >
        <div className="pp-side" style={{ background: pal["--bg-sunken"] }}>
          <span className="pp-dot" style={{ background: pal["--accent"] }} />
          <span className="pp-bar" style={{ background: pal["--text-3"] }} />
          <span className="pp-bar" data-dim="true" style={{ background: pal["--text-3"] }} />
        </div>
        <div className="pp-main">
          <div
            className="pp-card"
            style={{ background: pal["--surface"], borderColor: pal["--border"] }}
          >
            <span className="pp-bar" style={{ background: pal["--text"] }} />
            <span className="pp-bar" data-dim="true" style={{ background: pal["--text-2"] }} />
            <span className="pp-bar" data-faint="true" style={{ background: pal["--text-3"] }} />
          </div>
          <div className="pp-row" style={{ background: pal["--surface-2"] }}>
            <span className="pp-bar" style={{ background: pal["--text"] }} />
            <span className="pp-btn" style={{ background: pal["--accent"] }} />
          </div>
        </div>
      </div>
      <div className="pp-report">
        {report.map((c) => (
          <span className="pp-chip" key={c.label} data-ok={c.ok}>
            {t(c.label)} <b>{c.ratio.toFixed(1)}:1</b>
          </span>
        ))}
        <span className="pp-verdict" data-ok={allOk}>
          {allOk
            ? t("对比度全部达标")
            : t("有 {n} 项对比度不足", { n: report.filter((c) => !c.ok).length })}
        </span>
      </div>
    </div>
  );
}

function AppearancePane({
  s,
  update,
  updateMany,
}: {
  s: Settings;
  update: Updater;
  updateMany: (patch: Partial<Settings>) => void;
}) {
  const theme = resolveTheme(s.theme);
  const active = schemeFor(s);
  const pal = currentPalette(s, theme);
  const report = paletteReport(pal);
  const allOk = report.every((c) => c.ok);
  // "neutral" is stored as an empty string so an untouched config stays empty.
  const pick = (id: string) => update("colorScheme", id === "neutral" ? "" : id);
  const reset = () => updateMany({ colorScheme: "" });
  return (
    <>
      <h1>{t("外观")}</h1>
      <p className="pane-sub">{t("主题、配色与窗口观感。")}</p>

      <Section title={t("界面风格")}>
        <p className="scheme-note">
          {t("界面风格决定导航结构、控件造型与信息密度，与亮暗主题和配色方案互不影响。")}
        </p>
        <div className="style-grid">
          {STYLES.map((st) => (
            <button
              key={st.id}
              className="style-card"
              data-active={normalizeStyle(s.style) === st.id}
              onClick={() => update("style", st.id)}
              aria-pressed={normalizeStyle(s.style) === st.id}
            >
              <span className="sk" data-sk={st.id} aria-hidden="true">
                <span className="sk-side">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="sk-main">
                  <span className="sk-frame">
                    <i />
                    <i />
                    <i />
                  </span>
                </span>
              </span>
              <span className="style-meta">
                <b>{st.label}</b>
                <span>{t(st.desc)}</span>
              </span>
            </button>
          ))}
        </div>
      </Section>

      <Section title={t("主题")}>
        <div className="card">
          <Row label={t("外观模式")} desc={t("跟随系统会随 Windows 主题切换")}>
            <Seg
              value={s.theme as "light" | "dark" | "system"}
              options={[
                { v: "light", label: t("浅色") },
                { v: "dark", label: t("深色") },
                { v: "system", label: t("系统") },
              ]}
              onChange={(v) => update("theme", v)}
            />
          </Row>
        </div>
      </Section>

      <Section title={t("配色方案")}>
        <p className="scheme-note">
          {t("每套方案都包含背景、文字、描边与强调色，浅色与深色各有对应版本；文字对比度已逐项校验，点选后设置窗口会立即变色。")}
        </p>

        <SchemeGroup
          title={t("基础")}
          tag={t("系统默认")}
          desc={t("完全沿用当前明暗主题的默认颜色")}
          schemes={[NEUTRAL_SCHEME]}
          theme={theme}
          activeId={active.id}
          onPick={pick}
        />
        <SchemeGroup
          title={t("同色系")}
          tag={t("单色相")}
          desc={t("背景、文字与强调色共用一个色相，整体统一")}
          schemes={MONO_SCHEME_LIST}
          theme={theme}
          activeId={active.id}
          onPick={pick}
        />

        <PalettePreview
          name={t(active.label)}
          mode={theme === "dark" ? t("深色预览") : t("浅色预览")}
          pal={pal}
          report={report}
          allOk={allOk}
        />

        <div className="color-actions">
          <span className="color-hint">
            {t("共 {n} 套方案，均为整套配色", { n: SCHEMES.length })}
          </span>
          <button
            className="btn"
            data-size="sm"
            disabled={active.id === "neutral"}
            onClick={reset}
          >
            <Icon name="refresh" size={13} />
            {t("恢复默认配色")}
          </button>
        </div>
      </Section>

      <Section title={t("窗口")}>
        <div className="card">
          <Row
            label={t("窗口透明度")}
            desc={t("只调整背景，文字始终保持清晰")}
            onReset={() => update("opacity", WINDOW_DEFAULTS.opacity)}
          >
            <Slider
              value={s.opacity}
              min={0.6}
              max={1}
              step={0.01}
              fmt={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => update("opacity", v)}
            />
          </Row>
          <Row
            label={t("圆角半径")}
            desc={t("窗口与卡片的圆角大小")}
            onReset={() => update("cornerRadius", WINDOW_DEFAULTS.cornerRadius)}
          >
            <Slider
              value={s.cornerRadius}
              min={0}
              max={22}
              step={1}
              fmt={(v) => `${Math.round(v)}px`}
              onChange={(v) => update("cornerRadius", v)}
            />
          </Row>
          <Row
            label={t("字体缩放")}
            desc={t("整体界面字号")}
            onReset={() => update("fontScale", WINDOW_DEFAULTS.fontScale)}
          >
            <Slider
              value={s.fontScale}
              min={0.85}
              max={1.2}
              step={0.01}
              fmt={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => update("fontScale", v)}
            />
          </Row>
        </div>
      </Section>

      <Section title={t("布局与动效")}>
        <div className="card">
          <Row label={t("紧凑模式")} desc={t("缩小行高，一屏显示更多结果")}>
            <Toggle on={s.compactMode} onChange={(v) => update("compactMode", v)} />
          </Row>
          <Row label={t("结果预览")} desc={t("在侧面展示文件信息与缩略图")}>
            <Toggle on={s.showPreview} onChange={(v) => update("showPreview", v)} />
          </Row>
          {s.showPreview && (
            <Row label={t("预览位置")} desc={t("预览面板停靠方向")}>
              <Seg
                value={s.previewPosition as "right" | "bottom"}
                options={[
                  { v: "right", label: t("右侧") },
                  { v: "bottom", label: t("底部") },
                ]}
                onChange={(v) => update("previewPosition", v)}
              />
            </Row>
          )}
          <Row label={t("动画效果")} desc={t("过渡与微交互；性能较弱设备可关闭")}>
            <Toggle on={s.animations} onChange={(v) => update("animations", v)} />
          </Row>
          <Row
            label={t("低占用模式")}
            desc={t("关闭网页的硬件加速，常驻内存少 30 MB 左右，改由 CPU 绘制；重启应用后生效")}
          >
            <Toggle on={s.lowMemoryWebview} onChange={(v) => update("lowMemoryWebview", v)} />
          </Row>
        </div>
      </Section>
    </>
  );
}

function HotkeysPane({
  s,
  update,
  flash,
}: {
  s: Settings;
  update: Updater;
  flash: (m: string, kind?: ToastKind) => void;
}) {
  // A refused combination has to stay on screen. The old path raised a toast for
  // 1.6 s on a page the user is still reading: by the time the eye reached the
  // row the sentence was gone, the field showed the previous value, and the only
  // trace of the attempt was a keystroke that seemed to do nothing. Same
  // judgement as the launcher footer — say what is true *now*, in place, and let
  // the row carry it (`tone="warn"` is the established marker for a setting that
  // demonstrably did not apply).
  const [toggleErr, setToggleErr] = useState<string | null>(null);
  const [qsErr, setQsErr] = useState<string | null>(null);

  // Register the combination right away: the backend reports whether the
  // system accepted it, so a conflict is visible instead of silent.
  const apply = async (v: string) => {
    if (!v) return;
    const ok = await api.applyHotkey(v).catch(() => false);
    if (ok) {
      setToggleErr(null);
      update("hotkeyToggle", v);
      flash(t("快捷键已更新"));
    } else {
      setToggleErr(t("「{k}」已被其他程序占用，仍使用 {old}", { k: v, old: s.hotkeyToggle }));
    }
  };

  return (
    <>
      <h1>{t("快捷键")}</h1>
      <p className="pane-sub">{t("全局呼出与文件对话框快速切换。")}</p>

      <Section title={t("呼出启动器")}>
        <div className="card">
          <Row label={t("启用主快捷键")} desc={t("关闭后不再占用组合键，只用下方双击 Ctrl 或托盘图标呼出")}>
            <Toggle
              on={s.hotkeyToggleEnabled}
              onChange={(v) => update("hotkeyToggleEnabled", v)}
            />
          </Row>
          <Row
            label={t("主快捷键")}
            tone={toggleErr ? "warn" : undefined}
            desc={
              toggleErr
                ? toggleErr
                : s.hotkeyToggleEnabled
                ? t("随时呼出 / 隐藏 Kestrel（需含修饰键）")
                : t("已关闭，组合键已交还系统")
            }
          >
            <HotkeyCapture
              value={s.hotkeyToggle}
              disabled={!s.hotkeyToggleEnabled}
              onChange={(v) => apply(v)}
              onInvalid={(m) => setToggleErr(m)}
              onCaptureStart={() => setToggleErr(null)}
            />
          </Row>
          <Row label={t("双击 Ctrl")} desc={t("快速连按两次 Ctrl 呼出，可与主快捷键并用")}>
            <Toggle
              on={s.doubleCtrl}
              onChange={(v) => {
                if (!v && !s.hotkeyToggleEnabled) flash(t("两者都关闭时只能从托盘图标呼出"), "warn");
                update("doubleCtrl", v);
              }}
            />
          </Row>
          <Row label={t("判定间隔")} desc={t("两次按键小于此间隔视为双击")}>
            <Slider
              value={s.doubleCtrlMs}
              min={120}
              max={900}
              step={10}
              fmt={(v) => `${Math.round(v)}ms`}
              onChange={(v) => update("doubleCtrlMs", Math.round(v))}
            />
          </Row>
          <Row label={t("常用预设")} desc={t("点击套用常用组合，也可在上方手动录制")}>
            <div className="hk-presets">
              {HOTKEY_PRESETS.map((p) => (
                <button
                  key={p}
                  className="hk-preset"
                  data-active={s.hotkeyToggle === p}
                  disabled={!s.hotkeyToggleEnabled}
                  onClick={() => apply(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </Row>
        </div>
      </Section>

      <Section title={t("文件对话框快速切换")}>
        <div className="card">
          {/* The four rows below stay word-for-word while the master is off:
              their value is kept and the control is dimmed, which is the whole
              signal. Rewriting their descriptions reflowed the section on every
              toggle, so the note lives in the tooltip instead. */}
          <Row label={t("启用快速切换")} desc={t("在打开/保存对话框中直接定位文件")}>
            <Toggle on={s.quickSwitchEnabled} onChange={(v) => update("quickSwitchEnabled", v)} />
          </Row>
          {/* Everything below the master switch is inert while it is off: the
              monitor and the hotkey handler both return early, so an operable
              looking control here would simply do nothing (K-08). The values
              are kept and shown, so turning quick switch back on restores the
              previous behaviour instead of a row of resets.
              The four descriptions stay verbatim: swapping them for a "已关闭"
              sentence reflowed the section on every toggle. The rule is stated
              once, on the master row, which never changes length. */}
          <Row
            label={t("自动吸附搜索框")}
            desc={t("文件对话框打开时自动在其下方显示搜索框，随对话框移动")}
          >
            <Toggle
              on={s.qsAutoShow}
              disabled={!s.quickSwitchEnabled}
              onChange={(v) => update("qsAutoShow", v)}
            />
          </Row>
          <Row
            label={t("自动跳转目录")}
            desc={t("从资源管理器或吸附框回到对话框时，跟随到最后浏览的目录；中途经过其它程序则不跳转")}
          >
            <Toggle
              on={s.qsAutoJump}
              disabled={!s.quickSwitchEnabled}
              onChange={(v) => update("qsAutoJump", v)}
            />
          </Row>
          <Row label={t("目录记录数量")} desc={t("吸附框中直接展示的历史记录条数，其余可滚动查看")}>
            <Slider
              value={s.qsVisibleRows}
              min={1}
              max={8}
              step={1}
              disabled={!s.quickSwitchEnabled}
              fmt={(v) => t("{v} 条", { v })}
              onChange={(v) => update("qsVisibleRows", Math.round(v))}
            />
          </Row>
          <Row
            label={t("快速切换快捷键")}
            tone={qsErr ? "warn" : undefined}
            desc={qsErr ? qsErr : t("在文件对话框内按下以唤起选择")}
          >
            <HotkeyCapture
              value={s.hotkeyQuickSwitch}
              disabled={!s.quickSwitchEnabled}
              onChange={(v) => {
                setQsErr(null);
                update("hotkeyQuickSwitch", v);
              }}
              onInvalid={(m) => setQsErr(m)}
              onCaptureStart={() => setQsErr(null)}
            />
          </Row>
        </div>
      </Section>

      <Section title={t("替换 Windows 搜索")}>
        <div className="card">
          <Row
            label={t("Win+S / Win+Q 打开 Kestrel")}
            desc={t("拦截系统搜索快捷键并呼出 Kestrel。仅在本应用内生效，关闭开关或退出程序后立即恢复系统原行为，不修改任何系统组件")}
          >
            <Toggle on={s.replaceWinSearch} onChange={(v) => update("replaceWinSearch", v)} />
          </Row>
        </div>
      </Section>

      {/* These keys are handled inside the launcher and cannot be rebound, so
          this section is a reference, not a setting. Before it existed the
          launcher's Ctrl+1 / Ctrl+, / Tab were only announced by the footer
          hint and vanished the moment the footer changed mode. */}
      <Section title={t("启动器内快捷键")}>
        <div className="card">
          {LAUNCHER_KEYS.map((k) => (
            <Row key={k.keys} label={k.keys} desc={t(k.desc)}>
              <span className="hint">{t(k.scope)}</span>
            </Row>
          ))}
        </div>
      </Section>
    </>
  );
}

const LAUNCHER_KEYS: { keys: string; desc: string; scope: string }[] = [
  { keys: "↑ ↓", desc: "在结果之间移动", scope: "搜索" },
  { keys: "Enter", desc: "打开选中项", scope: "搜索" },
  { keys: "Ctrl + Enter", desc: "在资源管理器中定位", scope: "搜索" },
  { keys: "Shift + Enter", desc: "用其他程序打开", scope: "搜索" },
  { keys: "Ctrl + Shift + Enter", desc: "以管理员身份运行", scope: "搜索" },
  { keys: "Tab / Ctrl + K", desc: "打开动作菜单（重命名、复制路径、删除等）", scope: "搜索" },
  { keys: "Delete", desc: "删除到回收站（动作菜单内）", scope: "动作菜单" },
  { keys: "Ctrl + 1", desc: "切换到剪贴板历史", scope: "面板" },
  { keys: "Ctrl + 2", desc: "切换到窗口切换", scope: "面板" },
  { keys: "Ctrl + 3", desc: "切换到快捷笔记", scope: "面板" },
  { keys: "Ctrl + ,", desc: "打开设置", scope: "全局" },
  { keys: "Tab / M", desc: "窗口操作菜单 / 最小化选中窗口", scope: "窗口切换" },
  { keys: "→ / ←", desc: "进入子目录 / 返回上级", scope: "快速切换" },
  // Three keys that worked and were printed nowhere: the clipboard panel's own
  // foot names them, but the reference table is where a person looks when they
  // want the whole set. Same for the app browser's paging keys.
  { keys: "Enter", desc: "复制选中条目", scope: "剪贴板" },
  { keys: "Del / P", desc: "删除选中条目 / 固定或取消固定", scope: "剪贴板" },
  { keys: "PgUp / PgDn", desc: "整屏翻页", scope: "全部应用" },
  { keys: "Home / End", desc: "跳到列表首尾", scope: "全部应用" },
  { keys: "Esc", desc: "清空查询，再次按下隐藏启动器", scope: "全局" },
];

function HotkeyCapture({
  value,
  onChange,
  disabled,
  onInvalid,
  onCaptureStart,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  /** Reached for a chord this app cannot use — reported in place, not as a toast. */
  onInvalid?: (msg: string) => void;
  onCaptureStart?: () => void;
}) {
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (!capturing) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const ctrl = e.ctrlKey;
      const alt = e.altKey;
      const shift = e.shiftKey;
      const meta = e.metaKey;
      let key = "";
      if (e.code.startsWith("Key")) key = e.code.slice(3);
      else if (e.code.startsWith("Digit")) key = e.code.slice(5);
      else if (e.code === "Space") key = "Space";
      else if (e.code === "Enter") key = "Enter";
      else if (e.code.startsWith("Arrow")) key = e.code.slice(5);
      else if (e.code === "Backquote") key = "`";
      else if (e.code === "Minus") key = "-";
      else if (e.code === "Equal") key = "=";
      else key = e.key.length === 1 ? e.key.toUpperCase() : "";

      if (e.code === "Escape") {
        // Cancel the recording and stop here: the window-level Esc handler
        // closes the window, and cancelling a capture must not close it.
        e.preventDefault();
        e.stopPropagation();
        setCapturing(false);
        return;
      }
      if (!ctrl && !alt && !meta) return; // require a modifier
      // Shift alone is a modifier too: "Ctrl+Shift" parses to no virtual key at
      // all, so the quick-switch binding silently kept the previous combination
      // while the field displayed the new chord. Reject it here, where the
      // user is still looking at the control.
      if (!key || key === "Shift") {
        setCapturing(false);
        onInvalid?.(t("需要一个字母、数字或功能键：只有修饰键的组合无法唤起"));
        return;
      }
      const parts: string[] = [];
      if (ctrl) parts.push("Ctrl");
      if (alt) parts.push("Alt");
      if (meta) parts.push("Super");
      if (shift && key && key !== "Shift") parts.push("Shift");
      if (key) parts.push(key);
      onChange(parts.join("+"));
      setCapturing(false);
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [capturing, onChange, onInvalid]);

  return (
    <button
      className="hk"
      data-capturing={capturing}
      disabled={disabled}
      title={disabled ? t("主快捷键已关闭") : undefined}
      onClick={() => {
        if (disabled) return;
        if (!capturing) onCaptureStart?.();
        setCapturing((c) => !c);
      }}
    >
      {capturing ? (
        <>
          <Icon name="keyboard" size={15} />{t("按下快捷键…")}</>
      ) : (
        value || t("未设置")
      )}
    </button>
  );
}

function SearchPane({ s, update }: { s: Settings; update: Updater }) {
  // `history_clear` was never called from anywhere: the only way to drop the
  // "常用" list was turning history off and back on.
  const [cleared, setCleared] = useState(false);
  const clearHistory = async () => {
    const ok = await confirmDialog(
      t("清除搜索记录会丢掉空查询时的常用条目，索引与收藏夹不受影响。确定继续？"),
      { title: t("清除搜索记录"), kind: "warning" },
    ).catch(() => false);
    if (!ok) return;
    await api.historyClear();
    setCleared(true);
    window.setTimeout(() => setCleared(false), 1600);
  };
  return (
    <>
      <h1>{t("搜索")}</h1>
      <p className="pane-sub">{t("匹配策略、结果数量与历史记录。")}</p>

      <Section title={t("结果")}>
        <div className="card">
          <Row label={t("最大结果数")} desc={t("单次搜索返回的上限")}>
            <Slider
              value={s.maxResults}
              min={10}
              max={120}
              step={5}
              fmt={(v) => `${Math.round(v)}`}
              onChange={(v) => update("maxResults", v)}
            />
          </Row>
        </div>
      </Section>

      <Section title={t("匹配")}>
        <div className="card">
          <Row label={t("拼音搜索")} desc={t("支持拼音全拼与首字母（如 bbb→百度）")}>
            <Toggle on={s.pinyinSearch} onChange={(v) => update("pinyinSearch", v)} />
          </Row>
          <Row label={t("模糊匹配")} desc={t("子序列匹配，容忍缺失字符")}>
            <Toggle on={s.fuzzySearch} onChange={(v) => update("fuzzySearch", v)} />
          </Row>
          <Row label={t("路径匹配")} desc={t("命中文件路径中的关键词")}>
            <Toggle on={s.matchPath} onChange={(v) => update("matchPath", v)} />
          </Row>
          <Row
            label={t("通配符")}
            desc={t("用 * 代替任意字符、? 代替单个字符，如 *.log 或 报告?023*")}
          >
            <Toggle on={s.wildcardSearch} onChange={(v) => update("wildcardSearch", v)} />
          </Row>
        </div>
      </Section>

      <Section title={t("来源")}>
        <div className="card">
          <Row label={t("搜索应用")} desc={t("包含已安装程序")}>
            <Toggle on={s.searchApps} onChange={(v) => update("searchApps", v)} />
          </Row>
          <Row label={t("搜索命令")} desc={t("内置系统命令（控制面板、终端等）")}>
            <Toggle on={s.searchCommands} onChange={(v) => update("searchCommands", v)} />
          </Row>
        </div>
      </Section>

      <Section title={t("运行")}>
        <div className="card">
          <Row
            label={t("把输入当作命令运行")}
            desc={t("输入路径、程序加参数、shell: 文件夹或网址时，第一条结果可以直接运行；Ctrl+Shift+Enter 以管理员身份运行")}
          >
            <Toggle on={s.runEnabled} onChange={(v) => update("runEnabled", v)} />
          </Row>
          <Row
            label={t("与系统“运行”共享历史")}
            desc={t("运行过的命令会写进 Win+R 的历史记录，两处共用同一份列表")}
          >
            <Toggle on={s.runRemember} onChange={(v) => update("runRemember", v)} />
          </Row>
        </div>
      </Section>

      <Section title={t("历史")}>
        <div className="card">
          <Row label={t("记录搜索历史")} desc={t("空查询时展示常用条目")}>
            <Toggle on={s.historyEnabled} onChange={(v) => update("historyEnabled", v)} />
          </Row>
          <Row label={t("历史保留条数")} desc={t("超出后自动丢弃最旧记录")}>
            <Slider
              value={s.historyLimit}
              min={50}
              max={500}
              step={10}
              fmt={(v) => `${Math.round(v)}`}
              onChange={(v) => update("historyLimit", v)}
            />
          </Row>
          <Row label={t("搜索记录")} desc={t("清空后常用条目与历史建议会重新积累")}>
            <button className="btn" data-size="sm" onClick={clearHistory}>{cleared ? t("已清除") : t("清除")}</button>
          </Row>
        </div>
      </Section>
    </>
  );
}

function IndexPane({
  s,
  update,
  updateList,
  offerUndo,
  status,
  setStatus,
}: {
  s: Settings;
  update: Updater;
  updateList: ListUpdater;
  offerUndo: UndoOffer;
  status: IndexStatus | null;
  setStatus: (v: IndexStatus | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  // Built-in exclusions come from the build, not from settings.json, so the
  // catalogue is fetched once and the on/off state read from the settings
  // themselves — otherwise a toggle would lag a round trip behind the click.
  const [presets, setPresets] = useState<ExcludePresetView[]>([]);
  useEffect(() => {
    api.excludePresets().then(setPresets).catch(() => {});
  }, []);
  // Sixty-odd AI folders on one screen would bury the two sections people
  // actually edit; each section folds on its own.
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const scanning =
    status?.state === "scanning" ||
    status?.state === "rebuilding" ||
    status?.state === "verifying";

  const refreshStatus = useCallback(() => {
    api.indexStatus().then(setStatus).catch(() => {});
  }, [setStatus]);

  // Poll while a rebuild runs — including one started from the launcher's
  // command menu, which never sets `busy` in this window.
  useEffect(() => {
    if (busy || scanning) {
      const t = window.setInterval(refreshStatus, 700);
      return () => window.clearInterval(t);
    }
  }, [busy, scanning, refreshStatus]);

  // The poll above only runs once something already knows a walk is going on,
  // and this window is not the only thing that can start one: changing a drive
  // (saved from right here), the launcher's command menu, and the watcher's own
  // overflow path all call `spawn_rebuild` without ever touching this pane's
  // state. The result was a status bar that kept reading 空闲 for a whole walk
  // while the disk churned — the pane simply never asked again. The backend
  // already announces both ends of every walk, so listen instead of guessing.
  useEffect(() => {
    let alive = true;
    const un: (() => void)[] = [];
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      const refresh = () => {
        if (alive) api.indexStatus().then(setStatus).catch(() => {});
      };
      for (const ev of ["index://progress", "index://done", "index://overflow"]) {
        const off = await listen(ev, refresh);
        if (alive) un.push(off);
        else off();
      }
      refresh();
    })();
    return () => {
      alive = false;
      un.forEach((f) => f());
    };
  }, [setStatus]);

  // The settings window can open before this process has read index.bin, and an
  // idle index with an empty count looked like "已收录 0 项" while 运行状态 in the
  // same window reported the real 667k — two pages disagreeing about one fact.
  // Keep asking until the count is real, then stop; bounded so a machine with no
  // index yet does not poll for the rest of the session.
  const loadTicks = useRef(0);
  useEffect(() => {
    if (scanning) return;
    if (!status || (status.state === "idle" && status.count === 0)) {
      if (loadTicks.current >= 20) return;
      const t = window.setInterval(() => {
        loadTicks.current += 1;
        refreshStatus();
      }, 800);
      return () => window.clearInterval(t);
    }
    loadTicks.current = 0;
  }, [status, scanning, refreshStatus]);

  // Re-enable the button when the walk actually ends instead of guessing a
  // fixed delay: `busy` may be set before the scan has flipped to "scanning".
  const sawScanning = useRef(false);
  useEffect(() => {
    if (!busy) {
      sawScanning.current = false;
      return;
    }
    if (scanning) sawScanning.current = true;
    else if (sawScanning.current) setBusy(false);
  }, [busy, scanning]);

  // Safety net: if the walk finished between two polls the status never showed
  // "scanning", and the button would stay disabled forever.
  useEffect(() => {
    if (!busy) return;
    const t = window.setTimeout(() => {
      if (!sawScanning.current) setBusy(false);
    }, 5000);
    return () => window.clearTimeout(t);
  }, [busy]);

  // Adding or removing a drive is not just a stored preference: `save_settings`
  // restarts the watcher and walks every root again. The chip used to flip and
  // that was all — the status bar kept saying 空闲 while the disk was already
  // being re-read, and the page invited a second press of 重建索引 for work that
  // was already running. Mark the walk as pending here; the events above and the
  // existing polls hand the flag back when the walk really ends.
  const toggleDrive = (d: string) => {
    const has = s.indexedDrives.includes(d);
    const next = has ? s.indexedDrives.filter((x) => x !== d) : [...s.indexedDrives, d];
    setBusy(true);
    update("indexedDrives", next);
  };

  const addDrive = async () => {
    const p = await withLauncherTopmost(() => dialogOpen({ directory: true, multiple: false }));
    if (typeof p === "string") {
      const root = p.endsWith("\\") ? p : p + "\\";
      if (!s.indexedDrives.includes(root)) {
        setBusy(true);
        update("indexedDrives", [...s.indexedDrives, root]);
      }
    }
  };

  // The scratch folders the app ships excluded (see `default_excludes` in the
  // backend). Removing one is the user's call — but never a silent one: they
  // are the single biggest source of both index size and filesystem events
  // here, and the damage shows up minutes later as a slower, heavier index
  // rather than as an immediate error.
  const isScratchExclude = (d: string) => {
    const k = d.trim().toLowerCase().replace(/\\+$/, "");
    if (
      k === "appdata" ||
      k.endsWith("\\appdata") ||
      k === "%temp%" ||
      k.endsWith("\\temp")
    ) {
      return true;
    }
    // AI tooling scratch: the numbered `temp_*` folders and the per-tool
    // session/cache directories. Removing those is exactly the case that made
    // this warning exist, so they must not slip past it.
    if (k.startsWith("temp_")) return true;
    const leaf = k.split("\\").pop() ?? "";
    // Mirrors AI_SCRATCH_EXCLUDES in the backend (model.rs), which is the
    // authority: this list only decides whether removing an entry is worth a
    // warning, so a missing name there would skip the warning, not the exclusion.
    return [
      ".claude",
      ".codex",
      ".copilot",
      ".gemini",
      ".qwen",
      ".kimi",
      ".opencode",
      ".goose",
      ".crush",
      ".amp",
      ".aider",
      ".continue",
      ".openhands",
      ".kiro",
      ".junie",
      ".devin",
      ".factory",
      ".cursor",
      ".cursor-server",
      ".windsurf",
      ".codeium",
      ".codeium-server",
      ".trae",
      ".trae-cn",
      ".zed",
      ".void",
      ".ollama",
      ".lmstudio",
      ".lm-studio",
      ".gpt4all",
    ].includes(leaf);
  };
  // A preset is switched off by name, never deleted: `EXCLUDE_PRESETS` in the
  // backend ships the catalogue, so there is no list to shrink and nothing to
  // restore. Only folders the user added can be removed.
  const presetOff = new Set(s.excludePresetsOff.map((v) => v.trim().toLowerCase()));
  const presetOn = (value: string) => !presetOff.has(value.trim().toLowerCase());
  const setPreset = (value: string, on: boolean) => {
    const key = value.trim().toLowerCase();
    const rest = s.excludePresetsOff.filter((v) => v.trim().toLowerCase() !== key);
    update("excludePresetsOff", on ? rest : [...rest, value]);
  };
  const groups: { id: ExcludePresetView["group"]; title: string; desc: string }[] = [
    {
      id: "system",
      title: t("系统与程序目录"),
      desc: t("系统盘上的程序安装位置与系统自带目录，启动器不需要在这里找东西。"),
    },
    {
      id: "dev",
      title: t("开发与构建产物"),
      desc: t("依赖、版本库与编译输出，工程自己可以重新生成。"),
    },
    {
      id: "ai",
      title: t("AI 工具与模型"),
      desc: t("各 AI 工具的会话、缓存与模型目录，运行时会持续写入。"),
    },
  ];

  // Removing an entry the user added is always their call. The built-ins no
  // longer appear here at all, so the old "this is a scratch folder" warning
  // only still applies to a folder someone added by hand that duplicates one.
  const removeExclude = async (d: string) => {
    if (isScratchExclude(d)) {
      const ok = await confirmDialog(
        t(
          "移除 {d} 后，索引会重新收录该目录下的全部临时文件：索引体积会明显增大，全量扫描会变慢，文件搜索也可能跟着变慢。之后可以手动加回。确定移除？",
          { d },
        ),
        { title: t("移除排除项"), kind: "warning" },
      ).catch(() => false);
      if (!ok) return;
    }
    leaveRow(d, () => {
      update("excludeDirs", s.excludeDirs.filter((x) => x !== d));
      offerUndo({ kind: "deleted", label: d }, () => {
        updateList("excludeDirs", (cur) => (cur.includes(d) ? cur : [...cur, d]));
        arriveRow(d);
      });
    });
  };
  const addExclude = async () => {
    const p = await withLauncherTopmost(() => dialogOpen({ directory: true, multiple: false }));
    if (typeof p === "string" && !s.excludeDirs.includes(p)) {
      update("excludeDirs", [...s.excludeDirs, p]);
      arriveRow(p);
    }
  };

  const scanned = status?.scanned ?? 0;
  // A filesystem walk has no known total, so the *previous* index size is the
  // only honest yardstick: a rebuild normally visits roughly as many entries.
  // A first build has no yardstick at all, which is what the indeterminate bar
  // is for. (The old formula divided scanned by itself — always 100%.)
  const base = status?.count ?? 0;
  const pct = scanning && base > 0 ? Math.min(99, Math.round((scanned / base) * 100)) : null;

  return (
    <>
      <h1>{t("索引")}</h1>
      <p className="pane-sub">{t("选择需要检索的磁盘与排除目录，重建索引使变更生效。")}</p>

      <Section title={t("索引状态")}>
        <div className="status-bar">
          <span
            className="status-dot"
            data-state={(status?.state as string) || "idle"}
          />
          <span>
            {scanning
              ? status?.state === "rebuilding"
                ? t("正在重建索引：{name}", { name: status?.current || "" })
                : t("正在索引：{name}", { name: status?.current || "" })
              : busy
              ? t("正在重建…")
              : status?.state === "loading"
              ? t("正在载入索引…")
              : status?.state === "ready"
              ? t("索引就绪")
              : t("空闲")}
          </span>
          <span className="spacer" />
          <span style={{ color: "var(--text-3)" }}>
            {scanning
              ? t("已扫描 {n} 项", { n: scanned.toLocaleString() })
              : t("已收录 {n} 项", { n: (status?.count ?? 0).toLocaleString() })}
          </span>
        </div>
        {(scanning || busy) && (
          <div className="progress" data-indeterminate={pct === null}>
            <i style={pct === null ? undefined : { width: `${pct}%` }} />
          </div>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button
            className="btn"
            data-variant="primary"
            disabled={busy}
            onClick={async () => {
              // Rebuilding walks every indexed drive; ask first.
              const ok = await confirmDialog(
                t("重建索引会重新扫描所有索引磁盘，期间文件搜索结果可能不完整。确定继续？"),
                { title: t("重建索引"), kind: "warning" },
              ).catch(() => false);
              if (!ok) return;
              setBusy(true);
              await api.rebuildIndex();
              refreshStatus();
            }}
          >
            <Icon name="refresh" size={15} className={busy ? "spin" : ""} />{t("重建索引")}</button>
          <button
            className="btn"
            onClick={async () => {
              await api.cancelIndex();
              refreshStatus();
            }}
          >{t("取消索引")}</button>
          <span className="spacer" />
          <button
            className="btn"
            data-size="sm"
            disabled={busy}
            onClick={async () => {
              // `clear_index` existed since 1.0 with no way to reach it: the
              // only ways to drop a stale index were rebuilding over it or
              // deleting files by hand.
              const ok = await confirmDialog(
                t("清空索引会丢弃已收录的全部条目（索引磁盘与排除目录保留），之后需要重建索引才能搜索文件。确定继续？"),
                { title: t("清空索引"), kind: "warning" },
              ).catch(() => false);
              if (!ok) return;
              await api.clearIndex();
              refreshStatus();
            }}
          >{t("清空索引")}</button>
        </div>
      </Section>

      <Section title={t("索引磁盘")}>
        <div className="card">
          <div className="row" style={{ flexWrap: "wrap" }}>
            <div className="chips">
              {s.indexedDrives.map((d) => (
                <button
                  key={d}
                  className="chip"
                  data-on={true}
                  onClick={() => toggleDrive(d)}
                  title={t("点击取消索引")}
                >
                  <Icon name="hard-drive" size={14} />
                  {d.replace(/\\/g, "")}
                  <span className="chip-x">
                    <Icon name="close" size={12} />
                  </span>
                </button>
              ))}
              <button className="chip" onClick={addDrive}>
                <Icon name="plus" size={14} />{t("添加磁盘")}</button>
            </div>
          </div>
          <Row label={t("包含隐藏文件")} desc={t("索引以点开头的隐藏文件")}>
            <Toggle on={s.indexHiddenFiles} onChange={(v) => update("indexHiddenFiles", v)} />
          </Row>
        </div>
      </Section>

      <Section title={t("排除目录")}>
        <p className="acc-note">
          {t("预设项不能删除，只能关闭；需要时再打开即可。")}
        </p>
        {groups.map((g) => {
          const rows = presets.filter((p) => p.group === g.id);
          if (rows.length === 0) return null;
          const on = rows.filter((p) => presetOn(p.value)).length;
          const opened = openGroups[g.id] ?? false;
          return (
            <div className="card acc" data-open={opened} key={g.id}>
              <button
                className="row acc-head"
                aria-expanded={opened}
                onClick={() => setOpenGroups((prev) => ({ ...prev, [g.id]: !opened }))}
              >
                <span className="acc-name">{g.title}</span>
                <span className="acc-meta" data-warn={on < rows.length}>
                  <span className="acc-meta-v" key={`${on}/${rows.length}`}>
                    {t("已启用 {m}/{n}", { m: String(on), n: String(rows.length) })}
                  </span>
                </span>
                <span className="spacer" />
                <span className="acc-chev">
                  <Icon name="chevron-right" size={14} />
                </span>
              </button>
              <Collapse open={opened}>
                <div className="acc-body">
                  {rows.map((p) => {
                    const isOn = presetOn(p.value);
                    return (
                      <label className="acc-row" data-on={isOn} key={p.value}>
                        <span className="acc-cb" data-on={isOn} aria-hidden="true">
                          {isOn && <Icon name="check" size={11} />}
                        </span>
                        {/* Full path on its own line: `.claude` alone does not
                            say where it is, and every row here is a real
                            location on this machine. */}
                        <span className="acc-path" title={p.display}>
                          {p.display}
                        </span>
                        {p.value.includes("*") && (
                          <span className="acc-tag">{t("任意位置")}</span>
                        )}
                        <input
                          type="checkbox"
                          className="acc-box"
                          checked={isOn}
                          onChange={(e) => setPreset(p.value, e.target.checked)}
                        />
                      </label>
                    );
                  })}
                </div>
              </Collapse>
            </div>
          );
        })}

        <div className="card acc" data-open={openGroups.own ?? false}>
          <button
            className="row acc-head"
            aria-expanded={openGroups.own ?? false}
            onClick={() =>
              setOpenGroups((prev) => ({ ...prev, own: !(prev.own ?? false) }))
            }
          >
            <span className="acc-name">{t("自定义目录")}</span>
            <span className="acc-meta">
              <span className="acc-meta-v" key={s.excludeDirs.length}>
                {t("共 {n} 项", { n: String(s.excludeDirs.length) })}
              </span>
            </span>
            <span className="spacer" />
            <span className="acc-chev">
              <Icon name="chevron-right" size={14} />
            </span>
          </button>
          <Collapse open={openGroups.own ?? false}>
            <div className="acc-body">
              {s.excludeDirs.map((d) => (
                <div className="acc-row" data-on={true} key={d} data-leave-id={d}>
                  <span className="acc-cb" data-on={true} aria-hidden="true">
                    <Icon name="check" size={11} />
                  </span>
                  <span className="acc-path" title={d}>
                    {d}
                  </span>
                  <button
                    className="acc-del"
                    onClick={() => removeExclude(d)}
                    title={t("点击移除排除")}
                  >
                    <Icon name="close" size={12} />
                  </button>
                </div>
              ))}
              <button className="acc-add" onClick={addExclude}>
                <Icon name="plus" size={13} />{t("添加排除")}
              </button>
            </div>
          </Collapse>
        </div>
      </Section>
    </>
  );
}

function FavoritesPane({
  s,
  update,
  updateList,
  offerUndo,
}: {
  s: Settings;
  update: Updater;
  updateList: ListUpdater;
  offerUndo: UndoOffer;
}) {
  const add = async () => {
    const p = await withLauncherTopmost(() => dialogOpen({ directory: false, multiple: true }));
    const paths = Array.isArray(p) ? p : p ? [p] : [];
    const before = new Set(s.favorites.map((x) => x.id));
    let list = s.favorites;
    for (const path of paths) {
      const res = await api.favoritesAdd(path);
      list = res;
    }
    update("favorites", list);
    // A multi-pick is one gesture, so only the first row that appeared takes the
    // arrival beat; rising every one of them at once reads as the list moving.
    const fresh = list.find((x) => !before.has(x.id));
    if (fresh) arriveRow(fresh.id);
  };
  // The favourite is re-added from its path, then its switch is put back the
  // way it was: a row deleted while turned off must not come back turned on.
  const remove = async (f: Favorite) => {
    const list = await api.favoritesRemove(f.id);
    leaveRow(f.id, () => {
      update("favorites", list);
      offerUndo({ kind: "deleted", label: f.name || f.path }, async () => {
        let next = await api.favoritesAdd(f.path);
        const back = next.find((x) => x.path === f.path);
        if (back && back.enabled !== f.enabled) {
          next = await api.favoritesSetEnabled(back.id, f.enabled).catch(() => next);
        }
        updateList("favorites", () => next);
        const id = next.find((x) => x.path === f.path)?.id;
        if (id) arriveRow(id);
      });
    });
  };
  // Switch a favorite on or off — it stays in the list but disappears from
  // the launcher results.
  const toggle = async (f: Favorite) =>
    update("favorites", await api.favoritesSetEnabled(f.id, !f.enabled));
  // Point a favorite at another folder or file.
  const repoint = async (f: Favorite) => {
    const p = await withLauncherTopmost(() => dialogOpen({ directory: f.isDir, multiple: false }));
    if (!p || Array.isArray(p)) return;
    update("favorites", await api.favoritesSetPath(f.id, p));
  };

  const fixed = s.favorites.filter((f) => f.pinned);
  const custom = s.favorites.filter((f) => !f.pinned);

  // Same local filter as the command and engine lists: display only, stored
  // order untouched. Pinned rows are left out of it on purpose — they are the
  // permanent reference at the top of the page, not a list to search.
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shownCustom = custom.filter((f) => {
    if (!needle) return true;
    const hay = `${f.name} ${f.path}`.toLowerCase();
    return needle.split(/\s+/).every((tok) => hay.includes(tok));
  });
  const showFilter = custom.length >= 8;

  const row = (f: Favorite) => (
    <div className="list-row" key={f.id} data-disabled={!f.enabled} data-leave-id={f.id}>
      <div className="lr-icon">
        <Icon name={f.isDir ? "folder" : "file"} size={16} />
      </div>
      <div className="lr-body">
        <div className="lr-title">
          {f.name}
          {f.pinned && <span className="lr-tag">{t("固定")}</span>}
        </div>
        <div className="lr-sub" title={f.path}>{f.path}</div>
      </div>
      <div className="lr-actions">
        <Toggle on={f.enabled} onChange={() => toggle(f)} />
        <button
          className="btn"
          data-size="sm"
          title={t("修改路径")}
          onClick={() => repoint(f)}
        >
          <Icon name="folder" size={14} />
        </button>
        <button
          className="btn"
          data-size="sm"
          title={t("打开")}
          onClick={() => api.openPath(f.path)}
        >
          <Icon name="external" size={14} />
        </button>
        {/* beat:instant — 行内动作按钮，跟着行 */}
        {!f.pinned && (
          <button
            className="btn"
            data-variant="danger"
            data-size="sm"
            title={t("删除")}
            onClick={() => remove(f)}
          >
            <Icon name="trash" size={14} />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <h1>{t("收藏夹")}</h1>
      <p className="pane-sub">{t("固定常用文件夹与文件，随时一键直达。")}</p>

      <Section title={t("固定项")}>
        <div className="list">{fixed.map(row)}</div>
        <div className="lr-note">{t("固定项不可删除：可用开关停用，或修改路径指向其他位置。")}</div>
      </Section>

      <Section title={t("自定义收藏")}>
        {showFilter && (
          <div className="list-toolbar">
            <ListFilter
              value={query}
              onChange={setQuery}
              placeholder={t("筛选收藏")}
              count={
                needle
                  ? t("显示 {n} / {total} 条", { n: shownCustom.length, total: custom.length })
                  : undefined
              }
            />
          </div>
        )}
        <div className="list">
          {custom.length === 0 && <div className="lr-empty">{t("暂无收藏，点击下方添加。")}</div>}
          {custom.length > 0 && shownCustom.length === 0 && (
            <FilterEmpty text={t("没有匹配的收藏。")} onClear={() => setQuery("")} />
          )}
          {shownCustom.map(row)}
        </div>
        <button className="btn" style={{ marginTop: 12 }} onClick={add}>
          <Icon name="plus" size={15} />{t("添加收藏")}
        </button>
      </Section>
    </>
  );
}

/**
 * One filter field for every list on this page. Commands, engines, apps and
 * favourites each grew one of these separately, with slightly different
 * counting and Escape handling; the pieces are identical, so they live here
 * once. The caller supplies the row wrapper (`list-toolbar`) because the apps
 * page puts its rescan button in the same row.
 */
function ListFilter({
  value,
  onChange,
  placeholder,
  count,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  count?: string;
}) {
  return (
    <>
      <input
        type="search"
        className="input apps-filter"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onChange("");
        }}
      />
      {/* The count used to exist only once a needle was typed (`{count && …}`)
          and then hard-swapped on every keystroke. It is a strip in the
          toolbar, so it keeps its node and folds its width; the sentence
          inside is the value that remounts (`swap-in`). */}
      <span className="list-count" data-empty={count ? "false" : "true"} aria-hidden={!count}>
        <span className="list-count-v" key={count ?? "none"}>{count}</span>
      </span>
    </>
  );
}

/**
 * Zero hits used to be a dead end: the list said「没有匹配…」and the only way
 * back was to clear the field by hand. The way out belongs in the empty state,
 * next to the sentence that explains it.
 */
function FilterEmpty({ text, onClear }: { text: string; onClear: () => void }) {
  return (
    <div className="lr-empty">
      <span>{text}</span>
      <button className="btn" data-size="sm" onClick={onClear}>
        <Icon name="close" size={13} />
        {t("清除过滤")}
      </button>
    </div>
  );
}

function WebPane({
  s,
  update,
  updateList,
  offerUndo,
  edit,
  setEdit,
}: {
  s: Settings;
  update: Updater;
  updateList: ListUpdater;
  offerUndo: UndoOffer;
  edit: EditSession<WebEngine>;
  setEdit: (e: EditSession<WebEngine>) => void;
}) {
  /** Same rule as the command list: a new engine is written in the editor and
   *  only joins the list once it has a name, a URL and a keyword. The session
   *  itself lives in the window, so a page switch cannot drop it. */
  const upsert = (eng: WebEngine) => {
    const prev = s.webEngines.find((e) => e.id === eng.id);
    updateList("webEngines", (cur) => {
      const i = cur.findIndex((e) => e.id === eng.id);
      if (i < 0) return [...cur, eng];
      const next = cur.slice();
      next[i] = eng;
      return next;
    });
    setEdit(null);
    if (prev) {
      offerUndo({ kind: "edited", label: prev.name }, () =>
        updateList("webEngines", (cur) => cur.map((e) => (e.id === prev.id ? prev : e)))
      );
    } else {
      arriveRow(eng.id);
    }
  };
  const remove = (eng: WebEngine) => {
    leaveRow(eng.id, () => {
      update("webEngines", s.webEngines.filter((e) => e.id !== eng.id));
      offerUndo({ kind: "deleted", label: eng.name }, () => {
        updateList("webEngines", (cur) => {
          if (cur.some((e) => e.id === eng.id)) return cur;
          const next = cur.slice();
          const at = s.webEngines.findIndex((e) => e.id === eng.id);
          next.splice(at < 0 ? next.length : Math.min(at, next.length), 0, eng);
          return next;
        });
        arriveRow(eng.id);
      });
    });
  };
  const toggle = (id: string) =>
    update(
      "webEngines",
      s.webEngines.map((e) => (e.id === id ? { ...e, enabled: !e.enabled } : e))
    );

  // Same local filter as the command list: display only, stored order untouched.
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const rows = s.webEngines.filter((e) => {
    if (edit?.id === e.id) return true;
    if (!needle) return true;
    const hay = `${e.name} ${e.keyword} ${e.url}`.toLowerCase();
    return needle.split(/\s+/).every((tok) => hay.includes(tok));
  });
  const showFilter = s.webEngines.length >= 8;

  return (
    <>
      <h1>{t("搜索引擎")}</h1>
      <p className="pane-sub">{t("输入「关键字 + 空格 + 词」即可直接搜索。在搜索框使用如 g 猫 触发。")}</p>
      <Section title={t("引擎列表")}>
        {showFilter && (
          <div className="list-toolbar">
            <ListFilter
              value={query}
              onChange={setQuery}
              placeholder={t("筛选引擎")}
              count={
                needle
                  ? t("显示 {n} / {total} 条", { n: rows.length, total: s.webEngines.length })
                  : undefined
              }
            />
          </div>
        )}
        <div className="list">
          {rows.map((e) => (
            <div key={e.id}>
              {edit?.id === e.id ? (
                <EngineEditor
                  value={edit.value}
                  onChange={(v) => setEdit({ ...edit, value: v })}
                  onSave={upsert}
                  onCancel={() => setEdit(null)}
                />
              ) : (
                <div className="list-row" data-leave-id={e.id}>
                  <div className="lr-icon">
                    <Icon name="globe" size={16} />
                  </div>
                  <div className="lr-body">
                    <div className="lr-title">
                      {e.name}{" "}
                      <span className="badge">{e.keyword || "—"}</span>
                    </div>
                    <div className="lr-sub" title={e.url}>{e.url}</div>
                  </div>
                  <div className="lr-actions">
                    <Toggle on={e.enabled} onChange={() => toggle(e.id)} />
                    <button
                      className="btn"
                      data-size="sm"
                      title={t("编辑")}
                      onClick={() => setEdit({ id: e.id, isNew: false, value: e })}
                    >
                      <Icon name="pen" size={14} />
                    </button>
                    <button
                      className="btn"
                      data-variant="danger"
                      data-size="sm"
                      title={t("删除")}
                      onClick={() => remove(e)}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {s.webEngines.length > 0 && rows.length === 0 && !edit?.isNew && (
            <FilterEmpty text={t("没有匹配的引擎。")} onClear={() => setQuery("")} />
          )}
        </div>
        {edit?.isNew && (
          <EngineEditor
            value={edit.value}
            onChange={(v) => setEdit({ ...edit, value: v })}
            onSave={upsert}
            onCancel={() => setEdit(null)}
          />
        )}
        <button
          className="btn"
          style={{ marginTop: 12 }}
          onClick={() =>
            setEdit({
              id: `eng-${Date.now()}`,
              isNew: true,
              value: {
                id: `eng-${Date.now()}`,
                name: t("新引擎"),
                keyword: "",
                url: "https://www.google.com/search?q={query}",
                enabled: true,
              },
            })
          }
        >
          <Icon name="plus" size={15} />{t("添加引擎")}</button>
      </Section>
    </>
  );
}

function EngineEditor({
  value: draft,
  onChange,
  onSave,
  onCancel,
}: {
  value: WebEngine;
  onChange: (e: WebEngine) => void;
  onSave: (e: WebEngine) => void;
  onCancel: () => void;
}) {
  // An engine without a URL or without a name cannot be triggered or told
  // apart; a keyword-less engine additionally never matches. Keep 保存 shut
  // and name the field instead of writing the half-filled row.
  const missing = !draft.name.trim()
    ? t("请填写名称")
    : !draft.url.trim()
      ? t("请填写搜索 URL")
      : !draft.keyword.trim()
        ? t("请填写关键字")
        : "";
  // Same reason as the command editor: after a long engine list the draft has
  // to be brought into view, or returning to the page looks like nothing is
  // being edited at all.
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div className="lr-edit" ref={box}>
      <div className="grid2">
        <input
          className="input"
          placeholder={t("名称")}
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />
        <input
          className="input"
          placeholder={t("关键字（如 g）")}
          value={draft.keyword}
          onChange={(e) => onChange({ ...draft, keyword: e.target.value })}
        />
      </div>
      <input
        className="input"
        placeholder={t("搜索 URL，用 {query} 占位")}
        value={draft.url}
        onChange={(e) => onChange({ ...draft, url: e.target.value })}
      />
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center" }}>
        {/* beat:instant — 诊断提示随页渲染一次，同页不翻转 */}
        {missing && (
          <div className="lr-note" data-tone="warn" style={{ marginTop: 0, marginRight: "auto" }}>
            {missing}
          </div>
        )}
        <button className="btn" data-size="sm" onClick={onCancel}>{t("取消")}</button>
        <button
          className="btn"
          data-variant="primary"
          data-size="sm"
          disabled={!!missing}
          onClick={() =>
            onSave({
              ...draft,
              name: draft.name.trim(),
              keyword: draft.keyword.trim(),
              url: draft.url.trim(),
            })
          }
        >{t("保存")}</button>
      </div>
    </div>
  );
}

function CommandsPane({
  s,
  update,
  updateList,
  offerUndo,
  edit,
  setEdit,
}: {
  s: Settings;
  update: Updater;
  updateList: ListUpdater;
  offerUndo: UndoOffer;
  edit: EditSession<CustomCommand>;
  setEdit: (e: EditSession<CustomCommand>) => void;
}) {
  /**
   * A command being written for the first time stays out of the list until it
   * is saved. The add button used to insert it right away with an empty
   * target, so one click left a 「新命令」 row in the launcher that ran nothing
   * — the launcher listed it, Enter did nothing, and nothing said why.
   */
  const upsert = (c: CustomCommand) => {
    const prev = s.customCommands.find((x) => x.id === c.id);
    updateList("customCommands", (cur) => {
      const i = cur.findIndex((x) => x.id === c.id);
      if (i < 0) return [...cur, c];
      const next = cur.slice();
      next[i] = c;
      return next;
    });
    setEdit(null);
    // Saving an edit is a change to something hand-typed; the version it
    // replaced has to be one Ctrl+Z away, in the same footer slot a delete uses.
    if (prev) {
      offerUndo({ kind: "edited", label: prev.name }, () =>
        updateList("customCommands", (cur) =>
          cur.map((x) => (x.id === prev.id ? prev : x))
        )
      );
    } else {
      arriveRow(c.id);
    }
  };
  // A command carries a target, arguments and a keyword that the user typed by
  // hand — losing one to a stray click is not recoverable by retyping memory.
  const remove = (c: CustomCommand) => {
    if (edit?.id === c.id) setEdit(null);
    leaveRow(c.id, () => {
      update("customCommands", s.customCommands.filter((x) => x.id !== c.id));
      offerUndo({ kind: "deleted", label: c.name }, () => {
        updateList("customCommands", (cur) => {
          if (cur.some((x) => x.id === c.id)) return cur;
          const next = cur.slice();
          const at = s.customCommands.findIndex((x) => x.id === c.id);
          next.splice(at < 0 ? next.length : Math.min(at, next.length), 0, c);
          return next;
        });
        arriveRow(c.id);
      });
    });
  };

  /**
   * The list grows one hand-typed command at a time and nothing here is
   * sortable, so past a dozen rows the only way to find one is to read all of
   * them. A local filter answers 「where is that command」 without touching the
   * stored order — the array is never re-sorted, only filtered for display.
   */
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const rows = s.customCommands.filter((c) => {
    // A row opened for editing must never be filtered away underneath the
    // editor: the editor lives inside the row, so hiding the row would throw
    // the half-typed command off the screen without saving or cancelling it.
    if (edit?.id === c.id) return true;
    if (!needle) return true;
    const hay = `${c.name} ${c.keyword} ${c.action} ${c.target} ${c.args} ${c.description ?? ""}`.toLowerCase();
    return needle.split(/\s+/).every((tok) => hay.includes(tok));
  });
  // Below this many rows the field costs more attention than it saves.
  const showFilter = s.customCommands.length >= 8;

  return (
    <>
      <h1>{t("自定义命令")}</h1>
      <p className="pane-sub">{t("添加自己的快捷指令：打开网址、运行程序或执行命令。")}</p>
      <Section title={t("命令列表")}>
        {showFilter && (
          <div className="list-toolbar">
            <ListFilter
              value={query}
              onChange={setQuery}
              placeholder={t("筛选命令")}
              count={
                needle
                  ? t("显示 {n} / {total} 条", {
                      n: rows.length,
                      total: s.customCommands.length,
                    })
                  : undefined
              }
            />
          </div>
        )}
        <div className="list">
          {rows.map((c) => (
            <div key={c.id}>
              {edit?.id === c.id ? (
                <CommandEditor
                  value={edit.value}
                  onChange={(v) => setEdit({ ...edit, value: v })}
                  onSave={upsert}
                  onCancel={() => setEdit(null)}
                />
              ) : (
                <div className="list-row" data-leave-id={c.id}>
                  <div className="lr-icon">
                    <Icon
                      name={c.action === "url" ? "globe" : c.action === "shell" ? "terminal" : "app"}
                      size={16}
                    />
                  </div>
                  <div className="lr-body">
                    <div className="lr-title">
                      {c.name}{" "}
                      <span className="badge">{c.keyword || "—"}</span>
                    </div>
                    <div className="lr-sub" title={`${c.action} · ${c.target} ${c.args}`.trim()}>
                      {c.action} · {c.target} {c.args}
                    </div>
                  </div>
                  <div className="lr-actions">
                    <Toggle
                      on={c.enabled}
                      onChange={() =>
                        update(
                          "customCommands",
                          s.customCommands.map((x) =>
                            x.id === c.id ? { ...x, enabled: !x.enabled } : x
                          )
                        )
                      }
                    />
                    <button
                      className="btn"
                      data-size="sm"
                      title={t("编辑")}
                      onClick={() => setEdit({ id: c.id, isNew: false, value: c })}
                    >
                      <Icon name="pen" size={14} />
                    </button>
                    <button
                      className="btn"
                      data-variant="danger"
                      data-size="sm"
                      title={t("删除")}
                      onClick={() => remove(c)}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {s.customCommands.length === 0 && (
            <div className="lr-empty">{t("暂无自定义命令。")}</div>
          )}
          {s.customCommands.length > 0 && rows.length === 0 && !edit?.isNew && (
            <FilterEmpty text={t("没有匹配的命令。")} onClear={() => setQuery("")} />
          )}
          {edit?.isNew && (
            <CommandEditor
              value={edit.value}
              onChange={(v) => setEdit({ ...edit, value: v })}
              onSave={upsert}
              onCancel={() => setEdit(null)}
            />
          )}
        </div>
        <button
          className="btn"
          style={{ marginTop: 12 }}
          onClick={() =>
            setEdit({
              id: `cmd-${Date.now()}`,
              isNew: true,
              value: {
                id: `cmd-${Date.now()}`,
                name: t("新命令"),
                keyword: "",
                action: "program",
                target: "",
                args: "",
                description: "",
                enabled: true,
              },
            })
          }
        >
          <Icon name="plus" size={15} />{t("添加命令")}</button>
      </Section>
    </>
  );
}

function CommandEditor({
  value: d,
  onChange,
  onSave,
  onCancel,
}: {
  value: CustomCommand;
  onChange: (c: CustomCommand) => void;
  onSave: (c: CustomCommand) => void;
  onCancel: () => void;
}) {
  /**
   * A save that writes a command with no target produces an entry the launcher
   * lists and cannot run: `run_builtin` answers false and the window just
   * closes. Say which field is missing and keep 保存 shut instead.
   */
  const missing = !d.name.trim()
    ? t("请填写名称")
    : d.action !== "kestrel" && !d.target.trim()
      ? t("请填写目标")
      : "";
  // An editor that opens below a full list is invisible: the add button was
  // clicked at the top and the draft landed past the fold. Bring it into view
  // whenever it mounts — that is also the moment a kept draft comes back to a
  // page it was left on.
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div className="lr-edit" ref={box}>
      <div className="grid2">
        <input
          className="input"
          placeholder={t("名称")}
          value={d.name}
          onChange={(e) => onChange({ ...d, name: e.target.value })}
        />
        <input
          className="input"
          placeholder={t("关键字")}
          value={d.keyword}
          onChange={(e) => onChange({ ...d, keyword: e.target.value })}
        />
      </div>
      <div className="grid2">
        <select
          className="select"
          value={d.action}
          onChange={(e) => onChange({ ...d, action: e.target.value as CustomCommand["action"] })}
        >
          <option value="program">{t("程序")}</option>
          <option value="url">{t("网址")}</option>
          <option value="shell">{t("命令行")}</option>
          <option value="path">{t("打开路径")}</option>
          <option value="kestrel">{t("Kestrel 内置")}</option>
        </select>
        <input
          className="input"
          placeholder={t("目标（路径/URL/命令）")}
          value={d.target}
          onChange={(e) => onChange({ ...d, target: e.target.value })}
        />
      </div>
      <input
        className="input"
        placeholder={t("参数（可选）")}
        value={d.args}
        onChange={(e) => onChange({ ...d, args: e.target.value })}
      />
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center" }}>
        {/* beat:instant — 诊断提示随页渲染一次，同页不翻转 */}
        {missing && (
          <div className="lr-note" data-tone="warn" style={{ marginTop: 0, marginRight: "auto" }}>
            {missing}
          </div>
        )}
        <button className="btn" data-size="sm" onClick={onCancel}>{t("取消")}</button>
        <button
          className="btn"
          data-variant="primary"
          data-size="sm"
          disabled={!!missing}
          onClick={() => onSave({ ...d, name: d.name.trim(), target: d.target.trim() })}
        >{t("保存")}</button>
      </div>
    </div>
  );
}

function ClipboardPane({ s, update }: { s: Settings; update: Updater }) {
  return (
    <>
      <h1>{t("剪贴板")}</h1>
      <p className="pane-sub">{t("在启动器中按 Ctrl+1 切换至剪贴板历史，随时回溯与粘贴。")}</p>
      <Section title={t("历史记录")}>
        <div className="card">
          <Row label={t("启用剪贴板历史")} desc={t("监听复制内容并建立历史")}>
            <Toggle on={s.clipboardEnabled} onChange={(v) => update("clipboardEnabled", v)} />
          </Row>
          <Row label={t("记录图片")} desc={t("捕获复制的图片（占用更多内存）")}>
            <Toggle on={s.clipboardImages} onChange={(v) => update("clipboardImages", v)} />
          </Row>
          <Row label={t("历史保留条数")} desc={t("超出后自动丢弃最旧记录")}>
            <Slider
              value={s.clipboardLimit}
              min={50}
              max={500}
              step={10}
              fmt={(v) => `${Math.round(v)}`}
              onChange={(v) => update("clipboardLimit", v)}
            />
          </Row>
        </div>
      </Section>
    </>
  );
}

function FeaturesPane({ s, update }: { s: Settings; update: Updater }) {
  return (
    <>
      <h1>{t("实用工具")}</h1>
      <p className="pane-sub">{t("随启动器一同提供的扩展功能。")}</p>
      <Section title={t("功能开关")}>
        <div className="card">
          <Row label={t("计算器")} desc={t("在搜索框直接输入算式，实时得出结果")}>
            <Toggle on={s.calculatorEnabled} onChange={(v) => update("calculatorEnabled", v)} />
          </Row>
          <Row
            label={t("时间戳转换")}
            desc={t("输入时间戳或日期时间（如 2026-12-31 10:00），右侧列出本地时间、UTC 与 ISO，回车复制。")}
          >
            <Toggle on={s.timestampEnabled} onChange={(v) => update("timestampEnabled", v)} />
          </Row>
          <Row
            label={t("编码与哈希")}
            desc={t("用 b64、b64d、url、urld、md5、sha256、jwt 加空格开头，原文转换与摘要直接出在搜索框右侧。")}
          >
            <Toggle on={s.codecEnabled} onChange={(v) => update("codecEnabled", v)} />
          </Row>
          <Row
            label={t("UUID 与随机密码")}
            desc={t("用 uuid 生成 UUID v4，用 pw 或 pw 加长度（4–128）生成随机密码；结果不写入剪贴板历史与日志。")}
          >
            <Toggle on={s.generatorEnabled} onChange={(v) => update("generatorEnabled", v)} />
          </Row>
          <Row
            label={t("CIDR 子网计算")}
            desc={t("用 cidr 加空格输入 IPv4 地址与前缀（如 cidr 192.168.1.10/24），右侧列出网络地址、广播地址与可用主机数。")}
          >
            <Toggle on={s.cidrEnabled} onChange={(v) => update("cidrEnabled", v)} />
          </Row>
          {/* This sentence used to be a bare `.hint` between two cards: it
              started 17px left of the card edge and sat on the next card's top
              border. It is a statement about the feature list, so it belongs in
              the list — as a row that carries no switch, which is exactly what
              it says. */}
          <Row
            label={t("其它常驻能力")}
            desc={t("窗口切换、剪贴板历史、快捷笔记与取色常驻可用，不单独设置开关。")}
          >
            <span className="acc-tag">{t("常驻")}</span>
          </Row>
        </div>
      </Section>

      <Section title={t("快捷笔记")}>
        <div className="field">
          <label>{t("随启随记的便签文本")}</label>
          <textarea
            className="input"
            value={s.quickNotes}
            placeholder={t("写下常用片段、模板或临时备忘…")}
            onChange={(e) => update("quickNotes", e.target.value)}
          />
          <div className="hint">{t("在启动器中切换到「笔记」标签即可查看与复制。")}</div>
        </div>
      </Section>
    </>
  );
}

function AppsPane({
  apps,
  setApps,
}: {
  apps: AppEntry[];
  setApps: (a: AppEntry[]) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [appIcons, setAppIcons] = useState<Record<string, string>>({});
  const [appQuery, setAppQuery] = useState("");
  const lang = useLang();
  // The scan sorts by code point, which on a Chinese system parks every CJK
  // name after all the Latin ones and orders them by UTF-16 value — 237 tiles
  // in an order nobody can scan. Sort for the reader instead: the UI language's
  // collation puts 百度网盘 under B and 微信 under W, next to their neighbours.
  //
  // 237 tiles and no landmark either: the launcher's app browser draws a pinned
  // bucket head every time the letter changes, and the backend tags every row
  // with that letter (`initial`, pinyin for Chinese). This page had the data
  // and threw it away, leaving one flat run of tiles that a reader can only
  // scroll through. Bucket first, then the interface collation inside it;
  // digits lead, `#` catches whatever has no letter.
  const headOf = (a: AppEntry) => {
    const raw = (a.initial || "").toUpperCase();
    if (raw) return raw;
    return /^[a-z0-9]/i.test(a.name) ? a.name[0].toUpperCase() : "#";
  };
  const shown = useMemo(() => {
    const collator = new Intl.Collator(lang, { numeric: true, sensitivity: "base" });
    const q = appQuery.trim().toLowerCase();
    const list = q
      ? apps.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            (a.target || "").toLowerCase().includes(q) ||
            (a.lnk || "").toLowerCase().includes(q),
        )
      : apps;
    const rank = (a: AppEntry) => {
      const head = headOf(a);
      return head === "#" ? 999 : head.charCodeAt(0);
    };
    return [...list].sort((a, b) => rank(a) - rank(b) || collator.compare(a.name, b.name));
  }, [apps, appQuery, lang]);
  // Tiles keep their flat index in `shown` so the arrow keys stay one sequence
  // across bucket boundaries; the head is only drawn where the letter changes.
  const segs = useMemo(() => {
    const out: { head: string; items: { a: AppEntry; i: number }[] }[] = [];
    shown.forEach((a, i) => {
      const head = headOf(a);
      const last = out[out.length - 1];
      if (last && last.head === head) last.items.push({ a, i });
      else out.push({ head, items: [{ a, i }] });
    });
    return out;
  }, [shown]);
  useEffect(() => {
    api.listApps().then(setApps).catch(() => {});
  }, [setApps]);
  // Icons are asked for in small batches so the grid fills in as they arrive.
  // One request for the whole list left every tile on its placeholder until
  // the last icon had been extracted — seconds of a blank-looking page.
  useEffect(() => {
    if (!apps.length) return;
    const paths = apps
      .slice(0, 400)
      .map((a) => a.target || a.lnk)
      .filter(Boolean);
    if (!paths.length) return;
    let cancelled = false;
    const CHUNK = 24;
    void (async () => {
      for (let i = 0; i < paths.length; i += CHUNK) {
        try {
          const got = await api.iconsFor(paths.slice(i, i + CHUNK), 48);
          if (cancelled) return;
          setAppIcons((prev) => ({ ...prev, ...got }));
        } catch {
          // Leave those tiles on their glyph and keep going.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apps]);

  // A tile used to be a <div>: the page listed 237 programs and not one of them
  // could be started from here, while the launcher opens the same catalogue with
  // a keystroke. Tiles are buttons now, which also means 237 tab stops unless
  // the grid holds a single one and the arrows move inside it.
  const [cursor, setCursor] = useState(0);
  // null result = the press is still with the shell. A launch answered only when
  // the backend returns leaves the tile dumb for the ~0.7s the shell takes, which
  // reads as the click that did nothing — the exact complaint this round fixes.
  const [note, setNote] = useState<{ id: string; ok: boolean | null } | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const noteTimer = useRef<number | null>(null);
  useEffect(() => setCursor(0), [appQuery]);
  useEffect(
    () => () => {
      if (noteTimer.current) window.clearTimeout(noteTimer.current);
    },
    [],
  );
  const targetOf = (a: AppEntry) => a.target || a.lnk || "";
  const launchApp = (a: AppEntry) => {
    const path = targetOf(a);
    if (!path) return;
    const show = (ok: boolean) => {
      setNote({ id: a.id, ok });
      if (noteTimer.current) window.clearTimeout(noteTimer.current);
      noteTimer.current = window.setTimeout(() => setNote(null), 1600);
    };
    setNote({ id: a.id, ok: null });
    void api
      .openPath(path)
      .then(show)
      .catch(() => show(false));
  };
  // Column count is read off the live grid rather than kept in step with
  // `minmax(140px, 1fr)`: the window is resizable and every skin sets its own
  // gap, so ↑↓ have to follow what the browser actually laid out.
  //
  // The handle sits on `.apps-runs` — the column of letter buckets — since 1.7.15
  // split the wall into one grid per bucket. That container is a flex column, so
  // its own `grid-template-columns` computes to `none`, and counting it said one
  // column: on a four-wide wall ↓ moved to the tile next door and a 237-tile list
  // needed 237 presses to reach the bottom. The laid-out grid is the bucket grid
  // inside the handle, and every bucket shares the same auto-fill template.
  const bucketGrid = () => gridRef.current?.querySelector<HTMLElement>(".apps-grid") ?? null;
  const columns = () => {
    const g = bucketGrid();
    if (!g) return 1;
    return Math.max(1, getComputedStyle(g).gridTemplateColumns.split(" ").filter(Boolean).length);
  };
  // A screenful, measured the way the reader sees it: the work area's height over
  // one row's pitch, minus the row they already read at the bottom edge. The
  // launcher's app browser has had PgUp/PgDn since 1.6.8 and advertises them in
  // its panel head; this grid of the same 237 programs had neither key.
  const pageStep = () => {
    const cols = columns();
    const g = bucketGrid();
    const scroller = gridRef.current?.closest<HTMLElement>(".sb-content") ?? null;
    if (!g || !scroller) return cols;
    const tile = g.querySelector<HTMLElement>(".app-tile");
    const gap = parseFloat(getComputedStyle(g).rowGap) || 0;
    const pitch = (tile?.getBoundingClientRect().height ?? 56) + gap;
    if (pitch <= 0 || scroller.clientHeight <= 0) return cols;
    const rows = Math.max(1, Math.floor(scroller.clientHeight / pitch) - 1);
    return Math.max(cols, cols * rows);
  };
  // 27 buckets are a landmark now, but only where you already are: the head is
  // pinned above the run you are reading, so it can never be the control that
  // takes you to another one. The jump strip under the toolbar is that control —
  // one chip per bucket present, the pinned one filled in, so the reader can see
  // where they are and leave from anywhere.
  const [atHead, setAtHead] = useState("");
  // The filter row pins itself at the work area's edge, so its height is the
  // offset everything else in the wall has to clear: the letter bands pin below
  // it, a jump lands below it, and focus scrolling leaves room for it. It is
  // measured on the laid-out row (skins size the row differently) and written back
  // as `--apps-stick-h`, so the stylesheet and this arithmetic read one number.
  const stickRef = useRef(0);
  useEffect(() => {
    const pane = gridRef.current?.closest<HTMLElement>(".sb-pane");
    const tb = pane?.querySelector<HTMLElement>(".apps-toolbar");
    if (!pane || !tb) return;
    const write = () => {
      const h = Math.round(tb.getBoundingClientRect().height);
      stickRef.current = h;
      pane.style.setProperty("--apps-stick-h", `${h}px`);
    };
    write();
    const ro = new ResizeObserver(write);
    ro.observe(tb);
    return () => ro.disconnect();
  }, [segs]);
  useEffect(() => {
    const scroller = gridRef.current?.closest<HTMLElement>(".sb-content") ?? null;
    if (!scroller) return;
    const sync = () => {
      const cr = scroller.getBoundingClientRect();
      const edge = stickRef.current + 1;
      const runs = gridRef.current?.querySelectorAll<HTMLElement>(".apps-run") ?? [];
      let pinned = "";
      // The bucket whose head has already gone up over the edge. Between two runs
      // no head is pinned at all: the outgoing one leaves when its own run ends and
      // the incoming one is still a band-height plus the run gap away (24px here).
      // That window used to fall through to the first bucket, so halfway down the
      // wall the readout snapped back to "7" while the reader was between A and B.
      let passed = "";
      for (const run of runs) {
        const h = run.querySelector(".apps-seg")?.getBoundingClientRect();
        if (!h) continue;
        // A pinned band comes to rest under the filter row, not at the very edge.
        if (h.top - cr.top <= edge && h.bottom - cr.top > edge) {
          pinned = run.dataset.head || "";
          break;
        }
        if (h.bottom - cr.top <= edge) passed = run.dataset.head || "";
      }
      // At the very top the first head has not crossed the edge yet, so nothing is
      // pinned and nothing has passed it either; the first bucket is the truth there.
      setAtHead(pinned || passed || runs[0]?.dataset.head || "");
    };
    sync();
    scroller.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      scroller.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [segs]);
  const jumpTo = (head: string, grab: boolean) => {
    const scroller = gridRef.current?.closest<HTMLElement>(".sb-content") ?? null;
    const run = [...(gridRef.current?.querySelectorAll<HTMLElement>(".apps-run") ?? [])].find(
      (r) => r.dataset.head === head,
    );
    if (!scroller || !run) return;
    // Measure and move against the live boxes: a bucket whose height this page
    // cannot assume (icons still arriving, names wrapping in a narrow window).
    // The landing point is under the pinned filter row, which is where the band
    // comes to rest anyway — aiming at the edge would tuck it behind the row.
    const land = () =>
      (scroller.scrollTop +=
        run.getBoundingClientRect().top - scroller.getBoundingClientRect().top - stickRef.current);
    land();
    // Marking a new chip as current re-renders the strip above the wall, and the
    // rows below it can settle a couple of pixels off the edge they were aimed at
    // — where the head is neither pinned nor lined up. One correction from the
    // laid-out box closes that gap; a second pass would only chase rounding.
    requestAnimationFrame(land);
    const idx = segs.find((s) => s.head === head)?.items[0]?.i ?? 0;
    setCursor(idx);
    // A chip reached by keyboard hands the wall over at once; a click leaves the
    // pointer where it is and only parks the arrow keys' cursor on that bucket.
    if (grab) gridRef.current?.querySelectorAll<HTMLButtonElement>(".app-tile")[idx]?.focus();
  };
  const onTileKey = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = shown.length - 1;
    const step = columns();
    let next = -1;
    if (e.key === "ArrowRight") next = Math.min(last, i + 1);
    else if (e.key === "ArrowLeft") next = Math.max(0, i - 1);
    else if (e.key === "ArrowDown") next = Math.min(last, i + step);
    else if (e.key === "ArrowUp") next = Math.max(0, i - step);
    else if (e.key === "PageDown") next = Math.min(last, i + pageStep());
    else if (e.key === "PageUp") next = Math.max(0, i - pageStep());
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next < 0 || next === i) return;
    e.preventDefault();
    setCursor(next);
    gridRef.current?.querySelectorAll<HTMLButtonElement>(".app-tile")[next]?.focus();
  };

  return (
    <>
      <h1>{t("应用")}</h1>
      <p className="pane-sub">{t("Kestrel 索引到的可搜索程序（来自开始菜单与桌面）。")}</p>
      <Section title={t("已索引应用")}>
        {/* 237 tiles is a wall; without a filter the only way to find one was
            to scroll the whole grid. Type=search also gives the native clear
            button, so the field needs no extra control of its own. */}
        <div className="list-toolbar apps-toolbar">
          <button
            className="btn"
            data-variant="primary"
            disabled={loading}
            onClick={async () => {
              setLoading(true);
              const list = await api.refreshApps();
              setApps(list);
              setLoading(false);
            }}
          >
            <Icon name="refresh" size={15} className={loading ? "spin" : ""} />{t("重新扫描")}</button>
          <ListFilter
            value={appQuery}
            onChange={setAppQuery}
            placeholder={t("筛选应用")}
            count={
              appQuery.trim()
                ? t("{a} / {b} 个应用", { a: shown.length, b: apps.length })
                : t("{n} 个应用", { n: apps.length })
            }
          />
          {/* beat:instant — 跳字带随应用列表首帧建立 */}
          {segs.length > 1 && (
            <div className="apps-jump">
              <span className="apps-jump-label">{t("跳到字母")}</span>
              <select
                className="select apps-jump-select"
                aria-label={t("按首字母跳转")}
                // The label yields first when the row gets tight, so the control
                // itself has to carry the name it lost.
                title={t("按首字母跳转")}
                data-count={segs.length}
                value={segs.some((s) => s.head === atHead) ? atHead : segs[0].head}
                // One control instead of a chip per letter: 27 chips wrap into a
                // second row with a single orphan letter in a wide window, and in a
                // narrow one they wrap into three — while the pinned head already
                // says which bucket is being read. Closed, this shows that same
                // letter, so it reads as a position and works as a way out; holding
                // focus on it and walking the list steps through the buckets.
                onChange={(e) => jumpTo(e.target.value, false)}
              >
                {segs.map((s) => (
                  <option key={s.head} value={s.head}>{s.head}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        {/* One grid per bucket, each wrapped, so the letter can stick inside its
            own run and gets pushed out by the next one. A single grid carrying
            full-width sticky heads pins every letter to the same edge at once —
            their containing block is the grid, not the row — and all 22 letters
            stack on the top edge. Every run keeps the same `repeat(auto-fill, …)`
            grid, so columns still line up from one run to the next. */}
        <div className="apps-runs" ref={gridRef}>
          {segs.map((s) => (
            <div className="apps-run" key={s.head} data-head={s.head}>
              <div className="apps-seg" aria-hidden="true">{s.head}</div>
              <div className="apps-grid">
                {s.items.map(({ a, i }) => {
                const key = targetOf(a);
                const ico = key ? appIcons[key] : undefined;
                // The tile used to carry `title={a.target}` only, which is empty for
                // shortcuts: 30 of 30 tiles truncated their name with no tooltip at
                // all. The name comes first now — that is the part the column cuts
                // — and the path follows when there is one.
                return (
                  <button
                    type="button"
                    className="app-tile"
                    key={a.id}
                    title={a.target ? `${a.name}\n${a.target}` : a.name}
                    data-no-target={key ? "false" : "true"}
                    tabIndex={i === cursor ? 0 : -1}
                    onFocus={() => setCursor(i)}
                    onClick={() => launchApp(a)}
                    onKeyDown={(e) => onTileKey(e, i)}
                  >
                    {ico ? (
                      <img className="at-ico" src={ico} alt="" />
                    ) : (
                      <span className="at-ico at-fallback">
                        <Icon name="app" size={22} />
                      </span>
                    )}
                    <span className="at-name">{a.name}</span>
                    {note?.id === a.id && (
                      <span
                        className="at-note"
                        data-ok={note.ok === null ? "pending" : note.ok ? "true" : "false"}
                        role="status"
                      >
                        {note.ok === null ? t("启动中") : note.ok ? t("已启动") : t("打不开")}
                      </span>
                    )}
                  </button>
                );
                })}
              </div>
            </div>
          ))}
          {/* beat:instant — 栅格容器只是外壳，里面那块自己入场 */}
          {shown.length === 0 && apps.length > 0 && (
            <div className="apps-grid">
              <FilterEmpty text={t("没有匹配的应用。")} onClear={() => setAppQuery("")} />
            </div>
          )}
          {/* beat:instant — 栅格容器只是外壳，里面那块自己入场 */}
          {apps.length === 0 && (
            <div className="apps-grid">
              <div className="lr-empty">{t("尚未扫描到应用。")}</div>
            </div>
          )}
        </div>
      </Section>
    </>
  );
}

/**
 * Which dialog families the Quick Switch rule can bind to, and what is on
 * screen right now. The catalogue itself lives in `win/dialogs.rs` and is
 * returned with the survey, so this page cannot drift from the rule that
 * actually acts on those windows; `recent` is the same decision trail the
 * hot path writes, not a second guess at it.
 */
const DIALOG_FAMILY: Record<string, string> = {
  "shell-file": "系统打开 / 保存对话框",
  "shell-folder": "系统「浏览文件夹」",
  "app-folder": "应用自绘的选文件夹框",
  hosted: "嵌在应用窗口里的系统对话框",
  explorer: "用资源管理器窗口当选择器",
  painted: "应用自己画的选择器",
};

/* `can` is the pill's state, not a boolean: a family that binds only some of the
   time has to look different from one that always binds. */
const DIALOG_STATUS: Record<string, { label: string; can: "true" | "partial" | "false" }> = {
  yes: { label: "支持", can: "true" },
  partial: { label: "部分", can: "partial" },
  no: { label: "不支持", can: "false" },
};

function DialogsPane() {
  const [report, setReport] = useState<DialogsReport | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setBusy(true);
    api
      .dialogsReport()
      .then(setReport)
      .catch(() => {})
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const live = report?.live ?? [];
  const recent = report?.recent ?? [];

  return (
    <>
      <h1>{t("对话框兼容")}</h1>
      <p className="pane-sub">
        {t(
          "Windows 上会弹出「选文件 / 选文件夹」的地方就这六类。上面是识别依据与当前状态，下面是本机屏幕上真实存在的窗口，以及最近被跳过的对话框。",
        )}
      </p>

      <Section title={t("识别依据")}>
        <div className="list">
          {(report?.catalog ?? []).map((f) => {
            const st = DIALOG_STATUS[f.status] ?? DIALOG_STATUS.no;
            return (
              <div className="list-row" key={f.id}>
                <div className="lr-body">
                  <div className="lr-title">{t(DIALOG_FAMILY[f.id] ?? f.id)}</div>
                  <div className="lr-sub" title={f.marker}>{f.marker}</div>
                </div>
                <span className="lr-tag" data-can={st.can}>
                  {t(st.label)}
                </span>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title={t("现在屏幕上")}>
        <div className="list">
          {live.map((d) => (
            <div className="list-row" key={`${d.hwnd}`}>
              <div className="lr-body">
                <div className="lr-title">
                  {d.title || d.class}
                  {d.hosted ? ` · ${t("内嵌")}` : ""}
                </div>
                <div className="lr-sub" title={`${d.exe} · ${d.class} · ${d.reason}`}>
                  {d.exe} · {d.class} · {d.reason}
                </div>
              </div>
              <span className="lr-tag" data-can={d.attach ? "true" : "false"}>
                {t(d.attach ? "可用" : "跳过")}
              </span>
            </div>
          ))}
          {live.length === 0 && (
            <div className="lr-empty">{t("当前没有打开的文件 / 文件夹对话框。")}</div>
          )}
        </div>
        <div className="status-bar" style={{ marginTop: 10 }}>
          <span className="spacer" />
          <button className="btn" data-size="sm" disabled={busy} onClick={load}>
            <Icon name="refresh" size={15} className={busy ? "spin" : ""} />
            {t("刷新")}
          </button>
        </div>
      </Section>

      <Section title={t("最近遇到的对话框")}>
        <div className="list">
          {recent.map((r, i) => (
            <div className="list-row" key={`${r.class}:${r.exe}:${r.reason}:${i}`}>
              <div className="lr-body">
                <div className="lr-title">{r.title || r.class}</div>
                <div className="lr-sub" title={`${r.exe || "—"} · ${r.class} · ${r.reason}`}>
                  {r.exe || "—"} · {r.class} · {r.reason}
                </div>
              </div>
              <span className="lr-tag" data-can={r.attach ? "true" : "false"}>
                {t(r.attach ? "可用" : "跳过")}
              </span>
            </div>
          ))}
          {recent.length === 0 && <div className="lr-empty">{t("还没有遇到。")}</div>}
        </div>
      </Section>
    </>
  );
}

const INDEX_STATE: Record<string, string> = {
  ready: "已就绪",
  scanning: "正在扫描",
  idle: "未建立",
};

const START_FORM: Record<string, string> = {
  none: "没有启动项",
  quoted_self: "带引号，指向本程序",
  quoted_other: "带引号，但指向别的路径",
  unquoted: "没有引号，会在第一个空格处断开",
};

const TRUNCATION_KIND: Record<string, string> = {
  dir: "目录",
  file: "文件",
  missing: "不存在",
};

const STARTED: Record<string, string> = {
  this_boot: "本次开机之后",
  earlier: "早于本次开机",
  never: "没有记录",
};

/**
 * What the app is doing right now, and whether sign-in actually worked.
 *
 * Both questions were only answerable from a terminal before (`--diagnose`,
 * `qs.log`), which is exactly backwards: the person who needs the answer is
 * the one looking at this window.
 */
function RuntimePane({ go }: { go: (h: { id: string; label?: string }) => void }) {
  const [status, setStatus] = useState<RuntimeStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    setBusy(true);
    api
      .runtimeStatus()
      .then(setStatus)
      .catch(() => {})
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const copyReport = () => {
    if (!status) return;
    api
      .clipboardPushText(status.report)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  };

  const idx = status?.index;
  const rec = status?.reconcile;
  const truncates = status?.truncation ?? null;

  return (
    <>
      <h1>{t("运行状态")}</h1>
      <p className="pane-sub">
        {t(
          "索引是否还和磁盘一致、开机时到底有没有起来，这两件事只有这个进程自己知道。下面是本机现在的实际状态。",
        )}
      </p>

      <Section title={t("索引")}>
        <div className="list">
          <div className="list-row">
            <div className="lr-body">
              <div className="lr-title">{t("条目数")}</div>
              <div className="lr-sub">{(idx?.count ?? 0).toLocaleString()}</div>
            </div>
            <span className="lr-tag" data-can={idx?.state === "ready" ? "true" : "false"}>
              {t(INDEX_STATE[idx?.state ?? "idle"] ?? "未建立")}
            </span>
            {/* beat:instant — 动作行是值，不是层 */}
            {idx?.state !== "ready" && (
              <div className="lr-actions">
                <button className="btn" data-size="sm" onClick={() => go({ id: "index" })}>
                  {t("去索引页")}
                </button>
              </div>
            )}
          </div>
          <div className="list-row">
            <div className="lr-body">
              <div className="lr-title">{t("索引盘符")}</div>
              <div className="lr-sub" title={(idx?.roots ?? []).join(" · ")}>
                {(idx?.roots ?? []).join(" · ") || "—"}
              </div>
            </div>
          </div>
          <div className="list-row">
            <div className="lr-body">
              <div className="lr-title">{t("上次建立")}</div>
              <div className="lr-sub">
                {idx && idx.lastBuilt > 0 ? stampText(idx.lastBuilt * 1000) : "—"}
              </div>
            </div>
          </div>
          <div className="list-row">
            <div className="lr-body">
              <div className="lr-title">{t("上次对账")}</div>
              <div className="lr-sub">
                {rec
                  ? `${stampText(rec.at * 1000)} · ${t("检查")} ${rec.checked.toLocaleString()} · ${t("用时")} ${(rec.ms / 1000).toFixed(1)}s`
                  : t("本次运行还没有对账")}
              </div>
              {/* beat:instant — 统计行是值，不是层 */}
              {rec && (
                <div className="lr-sub">
                  {`${t("新增")} ${rec.added} · ${t("移除")} ${rec.removed} · ${t("删除子树")} ${rec.gone} · ${t("剪除")} ${rec.pruned} · ${t("离线盘")} ${rec.offline}`}
                </div>
              )}
            </div>
            {rec ? (
              <span className="lr-tag" data-can={rec.clean ? "true" : "false"}>
                {t(rec.clean ? "一致" : "有变化")}
              </span>
            ) : (
              <span className="lr-tag" data-can="false">{t("未对账")}</span>
            )}
            {/* beat:instant — 动作行是值，不是层 */}
            {(!rec || !rec.clean) && (
              <div className="lr-actions">
                <button className="btn" data-size="sm" onClick={() => go({ id: "index" })}>
                  {t("去索引页")}
                </button>
              </div>
            )}
          </div>
        </div>
      </Section>

      <Section title={t("开机启动")}>
        <div className="list">
          <div className="list-row">
            <div className="lr-body">
              <div className="lr-title">{t("启动项")}</div>
              <div className="lr-sub" title={status?.entry || t("没有写入")}>{status?.entry || t("没有写入")}</div>
            </div>
          </div>
          <div className="list-row">
            <div className="lr-body">
              <div className="lr-title">{t("形态")}</div>
              <div className="lr-sub">{t(START_FORM[status?.form ?? "none"] ?? "没有启动项")}</div>
            </div>
            {status?.entry && (
              <span className="lr-tag" data-can={status.form === "quoted_self" ? "true" : "false"}>
                {t(status.form === "quoted_self" ? "正常" : "需处理")}
              </span>
            )}
            {/* beat:instant — 动作行是值，不是层 */}
            {status?.entry && status.form !== "quoted_self" && (
              <div className="lr-actions">
                <button className="btn" data-size="sm" onClick={() => go({ id: "general" })}>
                  {t("去常规页")}
                </button>
              </div>
            )}
          </div>
          {/* beat:instant — 诊断行随页渲染，不在同页翻转 */}
          {truncates && (
            <div className="list-row" data-tone="warn">
              <div className="lr-body">
                <div className="lr-title">{t("截断点")}</div>
                <div className="lr-sub" title={truncates}>
                  {`${truncates} · ${t(TRUNCATION_KIND[status?.truncation_kind ?? ""] ?? "不存在")}`}
                </div>
                {/* beat:instant — 补注文字是行的值 */}
                {status?.truncation_kind !== "missing" && (
                  <div className="lr-sub">
                    {t("开机时会去打开这个路径，Kestrel 自己不会启动。")}
                  </div>
                )}
              </div>
              <div className="lr-actions">
                <button className="btn" data-size="sm" onClick={() => go({ id: "general" })}>
                  {t("去常规页")}
                </button>
              </div>
            </div>
          )}
          <div className="list-row">
            <div className="lr-body">
              <div className="lr-title">Windows</div>
              <div className="lr-sub">{t(status?.blocked ? "已被禁用" : "未禁用")}</div>
            </div>
          </div>
          <div className="list-row">
            <div className="lr-body">
              <div className="lr-title">{t("安装")}</div>
              <div className="lr-sub">
                {t(
                  status?.installed
                    ? "已安装副本，接管开机启动"
                    : "便携版，不接管开机启动",
                )}
              </div>
            </div>
          </div>
          <div className="list-row">
            <div className="lr-body">
              <div className="lr-title">{t("上次启动")}</div>
              <div className="lr-sub">
                {status?.last_start_ms
                  ? `${new Date(status.last_start_ms).toLocaleString()} · ${t(STARTED[status.started] ?? "没有记录")}`
                  : t("没有记录")}
              </div>
            </div>
          </div>
        </div>
        <p className="pane-sub" style={{ margin: "10px 0 0" }}>
          {t(
            status?.started === "this_boot"
              ? "结论：本次开机后 Kestrel 启动过。"
              : status?.started === "earlier"
                ? "结论：本次开机后 Kestrel 没有启动，先看上面的截断点。"
                : "结论：没有任何启动记录。",
          )}
        </p>
      </Section>

      <div className="status-bar" style={{ marginTop: 10 }}>
        <span className="spacer" />
        <button className="btn" data-size="sm" disabled={busy} onClick={load}>
          <Icon name="refresh" size={15} className={busy ? "spin" : ""} />
          {t("刷新")}
        </button>
        <button className="btn" data-size="sm" onClick={copyReport} disabled={!status}>
          <Icon name="clipboard" size={15} />
          {t(copied ? "已复制" : "复制诊断文本")}
        </button>
      </div>
    </>
  );
}

const RELEASE_KIND: Record<ReleaseKind, string> = {  new: "新增",
  improve: "改进",
  fix: "修复",
};

function AboutPane({ build, s, update }: { build: BuildInfo | null; s: Settings; update: Updater }) {
  const lang = useLang();
  // Only the copy in use is shown; older releases sit behind one collapsed
  // group. The pane answers "what is this build", not "read the changelog".
  const currentRelease = RELEASES.find((r) => !!build && r.version === build.version) ?? RELEASES[0];
  const historyReleases = RELEASES.filter((r) => r !== currentRelease);
  // Archive is grouped by minor line, not by year: release cadence is uneven
  // (1.4 shipped 16 times, some lines once), so a year heading would wrap one
  // or two entries while another hides a dozen.
  const minorOf = (v: string) => v.split(".").slice(0, 2).join(".");
  const historyGroups: { key: string; items: typeof RELEASES }[] = [];
  for (const r of historyReleases) {
    const key = minorOf(r.version);
    const last = historyGroups[historyGroups.length - 1];
    if (last && last.key === key) last.items.push(r);
    else historyGroups.push({ key, items: [r] });
  }
  const [open, setOpen] = useState<string | null>(currentRelease?.version ?? null);
  const [showHistory, setShowHistory] = useState(false);
  // Open the newest minor line that actually holds more than one release; a
  // one-release line is rendered flat, so a head there would be pure overhead.
  const [openMinor, setOpenMinor] = useState<string | null>(
    historyGroups.find((g) => g.items.length > 1)?.key ?? null,
  );

  const releaseRow = (r: (typeof RELEASES)[number], current: boolean) => {
    const expanded = open === r.version;
    return (
      <div className="release" key={r.version} data-current={current}>
        <button
          className="release-head"
          data-open={expanded}
          onClick={() => setOpen(expanded ? null : r.version)}
        >
          <span className="rv">v{r.version}</span>
          {current && <span className="rbadge">{t("当前版本")}</span>}
          <span className="rtitle">{pick(r.title, lang)}</span>
          <span className="rdate">{r.date}</span>
          <Icon name={expanded ? "chevron-down" : "chevron-right"} size={14} />
        </button>
        <Collapse open={expanded}>
          <ul className="release-items">
            {r.items.map((it, i) => (
              <li key={i} data-kind={it.kind}>
                <span className="rk">{t(RELEASE_KIND[it.kind])}</span>
                <span className="rt">{pick(it.text, lang)}</span>
              </li>
            ))}
          </ul>
        </Collapse>
      </div>
    );
  };

  // ---- update check ----
  // A transfer that was started from the launcher or Quick Switch: this page
  // shows the same job, so all three readouts agree.
  const updJob = useUpdateJob();
  const [chkState, setChkState] = useState<"idle" | "checking" | "done" | "error">("idle");
  const [chkResult, setChkResult] = useState<UpdateCheckResult | null>(null);
  const [speeds, setSpeeds] = useState<Record<string, number | null> | null>(null);
  const [testing, setTesting] = useState(false);
  // How this copy was installed: the update has to use the matching
  // installer, or it would install a second Kestrel next to this one.
  //   null      -> still asking; render nothing yet rather than a wrong button
  //   "unknown" -> the backend could not tell; offer the release page
  const [installMode, setInstallMode] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const apply = (m: string) => {
      if (alive) setInstallMode(m);
    };
    // One retry: a transient IPC failure must not be answered with a guess.
    void api
      .installMode()
      .then(apply)
      .catch(() => {
        void api
          .installMode()
          .then(apply)
          .catch(() => apply("unknown"));
      });
    return () => {
      alive = false;
    };
  }, []);

  // Same normalisation as `mirrorPrefix`, including the empty case: "" means
  // "direct", not "the prefix /".
  const normPrefix = (p: string) => (p ? p.replace(/\/+$/, "") + "/" : "");
  const mirrorId =
    s.updateMirror === ""
      ? "direct"
      : (MIRRORS.find((m) => m.prefix && normPrefix(m.prefix) === normPrefix(s.updateMirror))?.id ??
        "custom");
  const [customMirror, setCustomMirror] = useState(
    mirrorId === "custom" ? s.updateMirror : "",
  );
  // "Custom" is a UI mode before it is a saved value: switching to it must
  // not write an empty prefix (that would mean "direct" and snap the
  // drop-down straight back).
  const [customMode, setCustomMode] = useState(mirrorId === "custom");

  const runCheck = useCallback(async () => {
    setChkState("checking");
    const r = await checkForUpdate(build?.version ?? "");
    setChkResult(r);
    setChkState(r.error ? "error" : "done");
  }, [build?.version]);

  const runSpeedTest = useCallback(async () => {
    setTesting(true);
    setSpeeds(null);
    const entries = await Promise.all(
      MIRRORS.map(
                async (m) => [m.id, await testMirrorLatency(m.prefix, build?.version)] as const,
              ),
    );
    setSpeeds(Object.fromEntries(entries));
    setTesting(false);
  }, []);

  const setMirror = (id: string) => {
    if (id === "custom") {
      setCustomMode(true);
      return;
    }
    setCustomMode(false);
    update("updateMirror", MIRRORS.find((m) => m.id === id)?.prefix ?? "");
  };

  return (
    <>
      <h1>{t("关于")}</h1>
      <p className="pane-sub">{t("Kestrel（隼）— 极速文件定位与命令启动器。")}</p>
      <div className="about-hero">
        <div className="big-logo" role="img" aria-label="Kestrel" />
        <div>
          <div className="ah-name">{t("Kestrel 隼")}</div>
          <div className="ah-tag">{t("瞬达万千文件，一击即至。")}</div>
        </div>
      </div>
      <dl className="kv">
        <dt>{t("版本")}</dt>
        <dd>{build?.version ?? "—"}</dd>
        <dt>{t("构建号")}</dt>
        <dd>{build?.build ?? "—"}</dd>
        <dt>{t("构建时间")}</dt>
        <dd>{build?.builtAt ?? "—"}</dd>
        <dt>{t("架构")}</dt>
        <dd>{build?.arch ?? "—"}</dd>
        <dt>{t("系统")}</dt>
        <dd>{build?.os ?? "—"}</dd>
        <dt>{t("索引条目")}</dt>
        <dd>{(build?.indexCount ?? 0).toLocaleString()}</dd>
        <dt>{t("索引根")}</dt>
        <dd>{(build?.indexRoots ?? s.indexedDrives).join("、") || "—"}</dd>
      </dl>

      <Section title={t("更新")}>
        <div className="card">
          <Row
            label={t("检查更新")}
            desc={
              chkState === "checking"
                ? t("正在检查…")
                : chkState === "error"
                  ? t("检查失败，请稍后重试")
                  : chkState === "done" && chkResult && !chkResult.hasUpdate
                    ? t("已是最新版本")
                    : lastCheckAt() > 0
                      ? `${t("上次检查")}: ${stampText(lastCheckAt())}`
                      : t("连接 GitHub 查询最新版本")
            }
          >
            <button className="btn" data-size="sm" disabled={chkState === "checking"} onClick={() => void runCheck()}>
              {chkState === "checking" ? t("正在检查…") : t("检查更新")}
            </button>
          </Row>
          {/* A job started elsewhere (launcher banner, Quick Switch card) is
              shown here as well: same backend job, same numbers. `jobOnly`
              keeps the buttons out — this page's own card, below, is the one
              that starts a download. */}
          {updJob && !(chkResult?.hasUpdate && chkResult.info) && (
            <div className="upd-found">
              <div className="upd-ver">{phaseLabelOfJob(updJob)}</div>
              <UpdateActions assetUrl="" htmlUrl="" mirror={mirrorPrefix(s)} jobOnly />
            </div>
          )}
          {/* Keyed on the result, not on `chkState`: re-checking used to send
              this block back through "checking", which unmounted the download
              panel mid-transfer and dropped its progress. The old result stays
              on screen until the new one arrives, so the panel keeps running. */}
          {chkResult?.hasUpdate && chkResult.info && (
            <div className="upd-found">
              <div className="upd-ver">
                {t("发现新版本")} <b>v{chkResult.latest}</b>
              </div>
              <pre className="upd-notes">
                {chkResult.info.notes
                  .split("\n")
                  .filter((l) => l.trim())
                  .slice(0, 12)
                  .join("\n")}
              </pre>
              {/* An unknown install mode renders the same block with no asset,
                  which falls back to "打开下载页面" — better than hiding the
                  update section and leaving the user with nothing. */}
              <UpdateActions
                assetUrl={
                  installMode === null
                    ? ""
                    : (pickInstallAsset(chkResult.info.assets, installMode)?.url ?? "")
                }
                assetSha256={
                  installMode === null
                    ? ""
                    : (pickInstallAsset(chkResult.info.assets, installMode)?.digest ?? "")
                }
                assetSize={
                  installMode === null
                    ? 0
                    : (pickInstallAsset(chkResult.info.assets, installMode)?.size ?? 0)
                }
                htmlUrl={chkResult.info.htmlUrl}
                needsElevation={installMode === "perMachine"}
                mirror={mirrorPrefix(s)}
                onMirrorChange={(v) => {
                  update("updateMirror", v);
                  setCustomMode(mirrorIdFor(v) === "custom");
                }}
              />
            </div>
          )}
          <Row label={t("检查频率")} desc={t("启动时与运行期间按此周期自动检查")}>
            <Seg
              value={(s.updateCheck === "weekly" ? "weekly" : s.updateCheck === "off" ? "off" : "daily") as "daily" | "weekly" | "off"}
              options={[
                { v: "daily", label: t("每天") },
                { v: "weekly", label: t("每周") },
                { v: "off", label: t("从不") },
              ]}
              onChange={(v) => update("updateCheck", v)}
            />
          </Row>
          <Row label={t("启动时检查")} desc={t("每次启动立即查询一次（不受频率限制）")}>
            <Toggle
              on={s.startupCheck}
              onChange={(v) => update("startupCheck", v)}
            />
          </Row>
          <Row label={t("下载镜像")} desc={t("GitHub 直连缓慢时，用镜像加速安装包下载")}>
            <select
              className="select"
              style={{ minWidth: 200 }}
              value={customMode ? "custom" : mirrorId}
              onChange={(e) => setMirror(e.target.value)}
            >
              {MIRRORS.map((m) => {
                const sp = speeds?.[m.id];
                const tag = sp === undefined ? "" : sp === null ? " ×" : ` ${sp}ms`;
                // Proper-noun mirror names stay untranslated on purpose.
                return (
                  <option key={m.id} value={m.id}>
                    {(m.id === "direct" ? t(m.name) : m.name) + tag}
                  </option>
                );
              })}
              <option value="custom">{t("自定义")}…</option>
            </select>
          </Row>
          <Row
            label={t("镜像测速")}
            desc={
              testing
                ? t("正在测速…")
                : speeds
                  ? t("标 × 表示该镜像当前不可达")
                  : t("测试各镜像的连通速度，帮助选择")
            }
          >
            <button className="btn" data-size="sm" disabled={testing} onClick={() => void runSpeedTest()}>
              {testing ? t("正在测速…") : t("测速")}
            </button>
          </Row>
          {(customMode || mirrorId === "custom") && (
            <Row label={t("自定义镜像前缀")} desc={t("形如 https://gh-proxy.com/ ，会拼在下载地址前面")}>
              <input
                className="input"
                style={{ width: 240 }}
                value={customMirror}
                placeholder="https://gh-proxy.com/"
                spellCheck={false}
                onChange={(e) => {
                  setCustomMirror(e.target.value);
                  if (e.target.value.trim()) update("updateMirror", e.target.value);
                }}
              />
            </Row>
          )}
        </div>
      </Section>

      <Section title={t("发布日志")}>
        <div className="releases">
          {currentRelease && releaseRow(currentRelease, true)}
          {/* beat:instant — 折条本身是按钮，箭头自己转 */}
          {historyReleases.length > 0 && (
            <button
              className="release-more"
              aria-expanded={showHistory}
              onClick={() => setShowHistory((v) => !v)}
            >
              <Icon name={showHistory ? "chevron-down" : "chevron-right"} size={14} />
              <span>
                {showHistory ? t("收起历史版本") : t("展开历史版本")}
                <span className="rmore-n"> {historyReleases.length}</span>
              </span>
            </button>
          )}
          <Collapse open={showHistory}>
            {historyGroups.map((g) => {
              // A line with a single release needs no fold: one head plus one
              // row would say the same thing twice.
              if (g.items.length === 1)
                return (
                  <div className="release-group" key={g.key}>
                    {releaseRow(g.items[0], false)}
                  </div>
                );
              const gOpen = openMinor === g.key;
              return (
                <div className="release-group" key={g.key}>
                  <button
                    className="release-grouphead"
                    data-open={gOpen}
                    aria-expanded={gOpen}
                    onClick={() => setOpenMinor(gOpen ? null : g.key)}
                  >
                    <span className="rg-key">v{g.key}</span>
                    <span className="rg-n">
                      {g.items.length} {t("个版本")}
                    </span>
                    <span className="rg-range">
                      {g.items[g.items.length - 1].date} – {g.items[0].date}
                    </span>
                    <Icon name={gOpen ? "chevron-down" : "chevron-right"} size={14} />
                  </button>
                  <Collapse open={gOpen}>
                    {g.items.map((r) => releaseRow(r, false))}
                    {/* beat:instant — 收尾按钮在折叠体内，跟着高度节拍 */}
                    {g.items.length > 2 && (
                      <button
                        className="release-groupfoot"
                        onClick={() => setOpenMinor(null)}
                      >
                        <Icon name="chevron-up" size={12} />
                        <span>
                          {t("收起")} v{g.key}
                        </span>
                      </button>
                    )}
                  </Collapse>
                </div>
              );
            })}
          </Collapse>
        </div>
      </Section>
    </>
  );
}
