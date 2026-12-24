// Render evidence for launcher UI changes.
//
// Boots the built `dist` in headless Edge with a stubbed Tauri bridge and
// captures PNGs of the screens a change touches, plus the geometry that would
// otherwise be judged from numbers alone. Kestrel's real window cannot supply a
// frame: it parks itself hidden the moment it loses focus, and a hidden WebView2
// produces none (see the ledger entry on that). This harness paints the same
// bundle in a real Chromium and is the closest thing to a screenshot the repo
// can produce headlessly.
//
// What it does NOT prove: that the backend fed the same data, or that the window
// chrome around the card looks right. The data below is invented on purpose, so
// the render is about layout and wording, not about a live index.
//
// Usage:
//   node e2e/render-shots.mjs               # 780x540 + 620x460, all states
//   node e2e/render-shots.mjs 780x540       # one viewport
//   node e2e/render-shots.mjs 780x540 apps  # one viewport, one state
//   node e2e/render-shots.mjs 780x540 search --zoom  # also a 3x clip of the footer
// Output: .tmp/shots/<state>-<w>x<h>.png + .tmp/shots/report.json
// Exit: 0 when the footer keeps its content inside its own box and the panel
//       head does not push its key hints past the padding edge; 1 otherwise.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const OUT = path.join(ROOT, ".tmp", "shots");
const EDGE = process.env.DPP_EDGE || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 5361;
const CDP_PORT = 9391;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p === "/") p = "/index.html";
  const f = path.join(DIST, p);
  if (!existsSync(f) || !f.startsWith(DIST)) return void res.writeHead(404).end("no");
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
  res.end(await readFile(f));
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

mkdirSync(OUT, { recursive: true });
// The browser profile is disposable scratch, so it belongs in the system temp
// dir, not in the repo: Chromium seeds it with ~74 MB of component and cache
// folders, and keeping it under .tmp meant every checkout grew by that much per
// run. Nothing here survives the process — the run rebuilds its own state.
const profile = path.join(os.tmpdir(), "kestrel-render-shots-profile");
mkdirSync(profile, { recursive: true });
const edge = spawn(
  EDGE,
  [
    "--headless=new",
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "about:blank",
  ],
  { stdio: "ignore" },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const l = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      const t = l.find((x) => x.type === "page");
      if (t) return t.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("headless browser did not expose a target");
}
const ws = new WebSocket(await wsUrl());
await new Promise((r) => (ws.onopen = r));
let seq = 0;
const waiting = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) {
    const { ok, bad } = waiting.get(m.id);
    waiting.delete(m.id);
    m.error ? bad(new Error(JSON.stringify(m.error))) : ok(m.result);
  }
};
const send = (method, params = {}) =>
  new Promise((ok, bad) => {
    const id = ++seq;
    waiting.set(id, { ok, bad });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 600));
  return r.result?.value;
};

const settings = JSON.parse(await readFile(new URL("./fixtures/settings.ci.json", import.meta.url), "utf8"));
settings.language = "zh";

// Arguments are read here, before the stub bridge is serialised below: a skin or
// theme has to be in the settings the launcher boots with, not applied later.
// The four skins and both themes differ in surface, row rhythm and line colour;
// the fade at the bottom edge is painted with `--surface`, so every skin has to
// be looked at rather than only the one the fixture happens to hold.
const args = process.argv.slice(2);
const vpArg = args.find((a) => /^\d+x\d+$/.test(a));
const ZOOM = args.includes("--zoom");
const styleArg = args.find((a) => a.startsWith("--style="));
const themeArg = args.find((a) => a.startsWith("--theme="));
if (styleArg) settings.style = styleArg.split("=")[1];
if (themeArg) settings.theme = themeArg.split("=")[1];
const TAG = [styleArg ? settings.style : null, themeArg ? settings.theme : null].filter(Boolean).join("-");

const command = (id, title, subtitle, badge) => ({ id, kind: "command", title, subtitle, path: null, icon: null, score: 900, badge, meta: { glyph: "gear" } });
const appHit = (id, title, group) => ({ id, kind: "app", title, subtitle: group, path: `C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\${title}.lnk`, icon: null, score: 800, badge: null, meta: { subEmpty: false } });
// Sizes and dates are made up but varied on purpose: the row's right end has to
// stay aligned for "0 B", "3.3 KB" and "1.9 MB" alike, and a zero-byte file has
// to read as a size rather than as a missing one.
const SIZES = [45213, 1264211, 88120, 0, 3374, 764002, 145889, 9712, 22501, 1002113];
let fileSeq = 0;
const fileHit = (id, title, p) => {
  const i = fileSeq++;
  return {
    id,
    kind: "file",
    title,
    subtitle: p,
    path: p,
    icon: null,
    score: 700,
    badge: null,
    meta: { size: SIZES[i % SIZES.length], mtime: Math.floor(Date.now() / 1000) - i * 86400 * 2 },
  };
};

const EMPTY_HITS = [
  { id: "cmd.apps", kind: "command", title: "全部应用", subtitle: "按首字母浏览已安装的应用", path: null, icon: null, score: 1100, badge: null, meta: { glyph: "grid", commandId: "cmd.apps" } },
  { id: "fav:desktop", kind: "favorite", title: "桌面", subtitle: "C:\\Users\\Tyler Zhang\\Desktop", path: "C:\\Users\\Tyler Zhang\\Desktop", icon: null, score: 1000, badge: null, meta: { isDir: true } },
  { id: "fav:downloads", kind: "favorite", title: "下载", subtitle: "C:\\Users\\Tyler Zhang\\Downloads", path: "C:\\Users\\Tyler Zhang\\Downloads", icon: null, score: 999, badge: null, meta: { isDir: true } },
  { id: "fav:docs", kind: "favorite", title: "文档", subtitle: "C:\\Users\\Tyler Zhang\\Documents", path: "C:\\Users\\Tyler Zhang\\Documents", icon: null, score: 998, badge: null, meta: { isDir: true } },
  { id: "fav:pics", kind: "favorite", title: "图片", subtitle: "C:\\Users\\Tyler Zhang\\Pictures", path: "C:\\Users\\Tyler Zhang\\Pictures", icon: null, score: 997, badge: null, meta: { isDir: true } },
  appHit("app:notepad", "Notepad3", "Notepad3"),
  appHit("app:7zip", "7-Zip File Manager", "7-Zip"),
  fileHit("f:btcd", "Bussiness Trip Cost Details (BTCD).xlsx", "D:\\Data\\Sync\\OneDrive - 广州柏曼灯具有限公司\\Finance\\2026\\Bussiness Trip Cost Details (BTCD).xlsx"),
  fileHit("f:doc88", "doc88_extractor.exe", "D:\\Apps\\doc88\\doc88_extractor.exe"),
  fileHit("f:iec", "IEC 60598-1-2024 RLV.pdf", "D:\\Data\\Standards\\IEC\\IEC 60598-1-2024 RLV.pdf"),
  command("sys:settings", "Windows 设置", "打开系统设置", "系统"),
  command("sys:control", "控制面板", "打开控制面板", "系统"),
  command("sys:taskmgr", "任务管理器", "打开任务管理器", "系统"),
  command("sys:terminal", "终端", "打开 Windows 终端", "系统"),
];

const SEARCH_HITS = [
  appHit("app:inventor-ro", "Inventor Read-only Mode 2027 - 简体中文 (Simplified Chinese)", "Autodesk Inventor 2027"),
  appHit("app:inventor", "Autodesk Inventor Professional 2027 - 简体中文 (Simplified Chinese)", "Autodesk Inventor 2027"),
  fileHit("f:inv1", "Invoice Document.docx", "C:\\Users\\Tyler Zhang\\Documents\\Finance\\2026\\Q4\\Invoice Document.docx"),
  fileHit("f:inv2", "Invoice Document.docx", "D:\\Data\\Sync\\OneDrive - 广州柏曼灯具有限公司\\Finance\\Invoice Document.docx"),
  fileHit("f:inv3", "Invoice Document.docx", "C:\\Users\\Tyler Zhang\\AppData\\Local\\Temp\\Invoice Document.docx"),
  fileHit("f:inv4", "invoice-tool.exe", "D:\\Apps\\invoice-tool\\invoice-tool.exe"),
  fileHit("f:inv5", "invoice_16051752.pdf", "C:\\Users\\Tyler Zhang\\Downloads\\invoice_16051752.pdf"),
  fileHit("f:inv6", "InvoiceUpdateSample.pdf", "D:\\Data\\Samples\\InvoiceUpdateSample.pdf"),
  fileHit("f:inv7", "Sample Invoice on ID 4821.pdf", "D:\\Data\\Samples\\Billing\\Sample Invoice on ID 4821.pdf"),
  fileHit("f:inv8", "Updated Sample Invoice v3.pdf", "D:\\Data\\Samples\\Billing\\Updated Sample Invoice v3.pdf"),
];

// A history longer than the port is the only way to see whether ↑↓ carries the
// list with it: 14 entries of two lines each do not fit in a 540-tall window.
const CLIP_ITEMS = [
  "https://github.com/yunyu697/kestrel/releases/tag/v1.7.4",
  "Kestrel 1.7.5：面板键盘可达性",
  "D:\\Data\\Sync\\OneDrive - 广州柏曼灯具有限公司\\Finance\\2026\\Bussiness Trip Cost Details (BTCD).xlsx",
  "cargo test --lib",
  "git -c http.proxy=http://127.0.0.1:7897 push origin main",
  "npm run app:build",
  "华南-广州-天河-2026-12-23 09:40",
  "Invoice Document.docx",
  "C:\\Users\\Tyler Zhang\\AppData\\Local\\Doubao\\User Data\\Default",
  "tauri::Builder::default().plugin(updater)",
  "SELECT path, size FROM files WHERE name LIKE 'invoice%'",
  "把一个很长的中文段落复制进来，用来占两行并撑高条目，检验选中项会不会走出可视区。",
  "192.168.10.20",
  "127.0.0.1:7897",
].map((text, i) => ({
  id: `c${i}`,
  kind: "text",
  text,
  image: null,
  at: Math.floor(Date.now() / 1000) - i * 780,
  pinned: i === 1,
  source: "probe",
}));

const WINDOW_ITEMS = [
  "Visual Studio Code", "Windows Terminal", "Explorer", "Chrome", "Figma", "Kestrel",
  "Excel", "Word", "PowerPoint", "Slack", "Teams", "Obsidian", "Notepad3", "WinRAR",
  "Everything", "Photoshop",
].map((title, i) => ({
  hwnd: 0x10000 + i,
  title: `${title}${i === 3 ? " - Kestrel 1.7.5：面板键盘可达性 - Google Chrome" : ""}`,
  process: `${title.toLowerCase().replace(/[^a-z0-9]/g, "")}.exe`,
}));

const APP_NAMES = [
  "7-Zip File Manager", "Access", "Adobe Acrobat", "Autodesk Inventor Professional 2027", "Beyond Compare",
  "Calculator", "Calendar", "Chrome", "Command Prompt", "Control Panel",
  "Docker Desktop", "Edge", "Everything", "Excel", "Explorer",
  "Figma", "Firefox", "Git Bash", "GitHub Desktop", "Google Drive",
  "Illustrator", "Inkscape", "IntelliJ IDEA", "Kestrel", "Krita",
  "Logitech G HUB", "Notepad3", "Notepad++", "Obsidian", "OneNote",
  "Paint", "Photoshop", "PowerPoint", "PowerShell", "PuTTY",
  "qBittorrent", "Recorder", "Registry Editor", "RustRover", "Snipaste",
  "Teams", "Terminal", "Total Commander", "Visual Studio Code", "VLC media player",
  "WinRAR", "Word", "Xmind", "Zoom",
];
const APPS = APP_NAMES.map((n, i) => ({
  id: `app:${i}`,
  name: n,
  lnk: `C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\${n}.lnk`,
  target: `C:\\Program Files\\${n}\\${n}.exe`,
  source: "start-menu",
  initial: /^[0-9]/.test(n) ? "#" : n[0].toUpperCase(),
  icon: null,
}));

// The bridge the launcher talks to at start-up. Only what the screens under
// test read; anything else answers null, the same way probe-footer.mjs does.
const mockSource = `
(() => {
  const callbacks = new Map();
  const handlers = new Map();
  let id = 1;
  const settings = ${JSON.stringify(settings)};
  const emptyHits = ${JSON.stringify(EMPTY_HITS)};
  const searchHits = ${JSON.stringify(SEARCH_HITS)};
  const apps = ${JSON.stringify(APPS)};
  const clips = ${JSON.stringify(CLIP_ITEMS)};
  const wins = ${JSON.stringify(WINDOW_ITEMS)};
  // The update job the backend would be running. Null until a state asks for
  // one, because "nothing is downloading" is the normal case.
  let updateState = null;
  window.__setUpdateJob = (job) => { updateState = job; };
  // The index status the backend would answer with, and a way to make the
  // settings page see a walk that started elsewhere — exactly the case the
  // pane used to miss.
  let indexStatus = { state: "ready", count: 674279, scanned: 674279, current: "", roots: ["C:\\\\"] };
  let applyHotkeyOk = true;
  window.__indexStatus = (v) => { indexStatus = v; };
  window.__applyHotkeyResult = (v) => { applyHotkeyOk = v; };
  window.__emitIndex = (event, payload) => {
    for (const fn of (handlers.get(event) || [])) fn({ event, id: 0, payload });
  };
  // Deliver a progress event the way the real bridge does: to the callbacks
  // that registered for it. This is what the panels must all react to.
  window.__emitUpdate = (job) => {
    for (const fn of (handlers.get("update://progress") || [])) fn({ event: "update://progress", id: 0, payload: job });
  };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "launcher" }, currentWebview: { label: "launcher", windowLabel: "launcher" } },
    transformCallback(cb, once) {
      const n = id++;
      callbacks.set(n, once ? (x) => { callbacks.delete(n); cb(x); } : cb);
      return n;
    },
    async invoke(cmd, args) {
      if (cmd === "plugin:event|listen") {
        const fn = callbacks.get(args?.handler);
        const arr = handlers.get(args?.event) || [];
        if (fn) arr.push(fn);
        handlers.set(args?.event, arr);
        return id++;
      }
      if (cmd === "plugin:event|unlisten" || cmd === "plugin:event|emit") return null;
      switch (cmd) {
        case "get_settings": return settings;
        case "search": {
          const q = (args?.query || "").trim();
          if (!q) return { hits: emptyHits, tookMs: 3, totalMatched: 0, query: "", hint: null };
          // One query answers with nothing, so the no-result screen can be shot.
          if (q === "zzzz") return { hits: [], tookMs: 5, totalMatched: 0, query: q, hint: null };
          return { hits: searchHits, tookMs: 12, totalMatched: 1234, query: q, hint: null };
        }
        case "list_apps": return apps;
        // Tiles launch through this path. The gate records the call rather than
        // starting a program on whatever machine runs it.
        case "open_path":
          window.__openedPaths = [...(window.__openedPaths || []), args?.path];
          return true;
        case "update_state": return updateState;
        case "update_dismiss": updateState = null; return true;
        case "recent_list": return [
          { path: apps[26].lnk, title: "Notepad3", kind: "app", ts: Math.floor(Date.now() / 1000) },
          { path: apps[0].lnk, title: "7-Zip File Manager", kind: "app", ts: Math.floor(Date.now() / 1000) },
        ];
        case "index_status": return indexStatus;
        // The settings window asks for more than the launcher does. Only what
        // the two panes under audit touch is answered here; anything else stays
        // null, as before.
        case "save_settings": return null;
        case "reset_settings": return settings;
        case "exclude_presets": return [];
        case "build_info":
          return {
            name: "Kestrel",
            version: "1.7.6",
            build: 1740,
            builtAt: "2026-12-23 18:00:00",
            arch: "x86_64",
            os: "Windows 11",
            indexCount: 674279,
            indexRoots: ["C:\\\\", "D:\\\\"],
          };
        case "apply_hotkey":
          if (applyHotkeyOk) settings.hotkeyToggle = args?.accelerator || settings.hotkeyToggle;
          return applyHotkeyOk;
        case "clipboard_list": return clips;
        case "clipboard_delete": {
          const i = clips.findIndex((c) => c.id === args?.id);
          if (i >= 0) clips.splice(i, 1);
          return true;
        }
        case "clipboard_pin": {
          const c = clips.find((x) => x.id === args?.id);
          if (c) c.pinned = !!args?.pinned;
          return true;
        }
        case "clipboard_copy": return true;
        case "list_windows": return wins;
        case "plugin:updater|check": return null;
        default: return null;
      }
    },
  };
})();
`;

const MEASURE = `
(() => {
  const box = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.right) }; };
  const foot = document.querySelector(".foot");
  const head = document.querySelector(".panel-head");
  const keys = document.querySelector(".panel-head .keys");
  // The list is the one surface that ends at the footer's edge: a row parked
  // there gets cut mid-glyph unless the last row can clear a fade of its own.
  const wrap = document.querySelector(".list-wrap");
  const rows = [...document.querySelectorAll(".list .row")];
  const last = rows[rows.length - 1];
  const list = wrap ? {
    ...box(wrap),
    scrollTop: Math.round(wrap.scrollTop),
    scrollH: wrap.scrollHeight,
    clientH: wrap.clientHeight,
    atEnd: wrap.scrollTop + wrap.clientHeight >= wrap.scrollHeight - 2,
    // Distance from the bottom edge of the last row to the bottom edge of the
    // port. Negative means that row is sliced by the footer.
    gap: last ? Math.round(wrap.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom) : null,
    rowH: rows.length ? Math.round(rows[0].getBoundingClientRect().height) : null,
  } : null;
  const hcs = head ? getComputedStyle(head) : null;
  const hovered = [...document.querySelectorAll(".list .row:hover")];
  const hover = {
    count: hovered.length,
    bg: hovered[0] ? getComputedStyle(hovered[0]).backgroundColor : null,
    title: hovered[0] ? hovered[0].querySelector(".title")?.textContent.trim().slice(0, 24) : null,
  };
  // The clipboard panel scrolls inside its own port. "fully" means the selected
  // entry is inside that port — after ten ↓ it must still be, or the cursor has
  // walked out of the window and Enter copies something invisible.
  const clipHost = document.querySelector(".clip-list");
  const clipItems = clipHost ? [...clipHost.querySelectorAll(".clip-item, .win-item")] : [];
  const clipAt = clipItems.findIndex((el) => el.dataset.selected === "true");
  const clip = clipHost
    ? (() => {
        const port = clipHost.getBoundingClientRect();
        const b = clipAt >= 0 ? clipItems[clipAt].getBoundingClientRect() : null;
        return {
          count: clipItems.length,
          sel: clipAt,
          scrollTop: Math.round(clipHost.scrollTop),
          fully: b ? (b.top >= port.top - 1 && b.bottom <= port.bottom + 1 ? 1 : 0) : -1,
          port: [Math.round(port.top), Math.round(port.bottom)],
          item: b ? [Math.round(b.top), Math.round(b.bottom)] : null,
        };
      })()
    : null;
  // The port's two edges: "topCut" is how much of the first visible entry is
  // hidden under the panel head (a sliced row reads as a stray half-line) and
  // "bottomCut" is how much of the last one runs under the footer.
  const edges = clipHost
    ? (() => {
        const port = clipHost.getBoundingClientRect();
        const items = clipItems.map((el) => el.getBoundingClientRect());
        const first = items.find((b) => b.bottom > port.top + 0.5) || null;
        const lastB = [...items].reverse().find((b) => b.top < port.bottom - 0.5) || null;
        const body = document.querySelector(".body");
        const after = body ? getComputedStyle(body, "::after") : null;
        return {
          topCut: first ? Math.round(Math.max(0, port.top - first.top)) : 0,
          bottomCut: lastB ? Math.round(Math.max(0, lastB.bottom - port.bottom)) : 0,
          bodyFade: after ? after.backgroundImage.slice(0, 34) : null,
          bodyFadeH: after ? after.height : null,
          // A cut row at the top must be faded, not shown as stray glyph tops.
          topMask: getComputedStyle(clipHost).maskImage.slice(0, 24),
        };
      })()
    : null;
  const update = {
    panel: !!document.querySelector(".upd-panel"),
    bar: document.querySelector(".upd-bar-main")?.textContent.trim() ?? null,
    closeShown: !!document.querySelector(".upd-bar-x"),
    bodyShown: (() => {
      const b = document.querySelector(".upd-panel-body");
      return !!b && getComputedStyle(b).display !== "none";
    })(),
    fill: (() => {
      const f = document.querySelector(".upd-prog-fill");
      const b = document.querySelector(".upd-prog-bar");
      if (!f || !b) return null;
      return {
        w: Math.round(f.getBoundingClientRect().width),
        barW: Math.round(b.getBoundingClientRect().width),
        pct: f.style.width,
      };
    })(),
    num: document.querySelector(".upd-prog-num")?.textContent.trim() ?? null,
  };
  // Settings window: the pane in view, the index status sentence, and whether
  // any row is currently carrying a setting that did not apply.
  const warnRows = [...document.querySelectorAll('.row[data-tone="warn"]')];
  const progress = document.querySelector(".progress");
  const bar = document.querySelector(".status-bar");
  const sindex = {
    pane: document.querySelector(".sb-pane h1")?.textContent.trim() ?? null,
    text: bar ? bar.innerText.replace(/\s+/g, " ").trim() : null,
    scanning: bar ? /正在索引|正在重建/.test(bar.innerText) : false,
    idle: bar ? /空闲/.test(bar.innerText) : false,
    progress: !!progress,
    indeterminate: progress ? progress.dataset.indeterminate === "true" : null,
    warn: warnRows.length,
    warnText: warnRows[0]?.querySelector(".row-desc")?.textContent.trim() ?? null,
    capture: document.querySelector(".hk")?.textContent.trim() ?? null,
  };
  const scan = document.querySelector(".sb-side");
  const rail = scan
    ? (() => {
        const cs = getComputedStyle(scan);
        const mask = cs.maskImage && cs.maskImage !== "none" ? cs.maskImage : cs.webkitMaskImage;
        const focusEl = document.activeElement;
        return {
          items: scan.querySelectorAll(".sb-nav-item").length,
          groups: [...scan.querySelectorAll(".nav-group-label")].map((e) => e.textContent.trim()),
          over: scan.scrollHeight - scan.clientHeight,
          scrollTop: scan.scrollTop,
          edgeTop: scan.dataset.edgeTop === "true",
          edgeBottom: scan.dataset.edgeBottom === "true",
          mask: (mask ?? "none").slice(0, 40),
          focusLabel: focusEl && focusEl.classList && focusEl.classList.contains("sb-nav-item") ? focusEl.textContent.trim() : null,
          activeLabel: scan.querySelector('.sb-nav-item[data-active="true"]')?.textContent.trim() ?? null,
        };
      })()
    : null;
  return {
    vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio,
    list,
    hover,
    clip,
    edges,
    update,
    sindex,
    rail,
    foot: foot ? { ...box(foot), scrollOver: foot.scrollWidth - foot.clientWidth, kids: [...foot.children].filter((e) => e.getBoundingClientRect().width > 0).map((e) => ({ c: (e.className || "").toString().slice(0, 16), t: e.textContent.trim().slice(0, 22), ...box(e) })) } : null,
    head: head ? { ...box(head), padR: hcs ? parseFloat(hcs.paddingRight) : 0 } : null,
    headKeys: keys ? { t: keys.textContent.trim(), ...box(keys), over: Math.round(keys.getBoundingClientRect().right - (head.getBoundingClientRect().right - (hcs ? parseFloat(hcs.paddingRight) : 0))) } : null,
  };
})()
`;

const typeQuery = (q) => `(() => {
  const i = document.querySelector("input");
  if (!i) return false;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  set.call(i, ${JSON.stringify(q)});
  i.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
})()`;

const waitRows = `(() => document.querySelectorAll(".clip-list .clip-item, .clip-list .win-item").length)()`;

const STATES = {
  empty: async () => {},
  search: async () => {
    await evaluate(typeQuery("invoice"));
    await sleep(700);
  },
  // The state that shows the bottom edge: scrolled to the end, the last row has
  // to sit clear of the port so the fade is never drawn over text.
  "search-end": async () => {
    await evaluate(typeQuery("invoice"));
    await sleep(700);
    await evaluate(`(() => {
      const w = document.querySelector(".list-wrap");
      if (w) w.scrollTop = w.scrollHeight;
      return w ? w.scrollTop : -1;
    })()`);
    await sleep(300);
  },
  // Pointer-only state: the row under the cursor is not styled by `:hover` —
  // the pointer moves the selection, so this state is the proof that hovering
  // paints the accent pill on the row the click would land on. Nothing in the
  // DOM shows this state, so the pointer is dispatched, not faked with a class.
  "search-hover": async () => {
    await evaluate(typeQuery("invoice"));
    await sleep(700);
    const at = await evaluate(`(() => {
      const rows = [...document.querySelectorAll(".list .row")];
      const r = rows[2];
      if (!r) return null;
      const b = r.getBoundingClientRect();
      return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) };
    })()`);
    if (at) {
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y, buttons: 0 });
      await sleep(260);
    }
  },
  // The screen a query lands on when the index has nothing to offer.
  noresult: async () => {
    await evaluate(typeQuery("zzzz"));
    await sleep(700);
  },
  apps: async () => {
    // singleClickOpen is off in the fixture, so the row opens on double click.
    await evaluate(`(() => {
      const r = [...document.querySelectorAll(".list .row")].find((el) => el.textContent.includes("全部应用"));
      r?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      return r ? 1 : 0;
    })()`);
    await sleep(900);
  },
  // A history longer than the port, walked ten rows down: the list has to carry
  // the cursor with it, and the footer has to name the keys that actually work
  // in this panel (Enter copies, Delete drops, P pins).
  clipboard: async () => {
    await evaluate(`(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "1", ctrlKey: true, bubbles: true })); return 1; })()`);
    for (let i = 0; i < 40; i++) {
      if (await evaluate(waitRows)) break;
      await sleep(50);
    }
    await sleep(200);
    for (let i = 0; i < 10; i++) {
      await evaluate(`(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); return 1; })()`);
      await sleep(70);
    }
    await sleep(320);
  },
  // The window panel is the same shape: 16 windows, ten ↓, the cursor has to
  // stay inside the port. Ctrl+2 is the panel's own hotkey.
  windows: async () => {
    await evaluate(`(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "2", ctrlKey: true, bubbles: true })); return 1; })()`);
    for (let i = 0; i < 40; i++) {
      if (await evaluate(waitRows)) break;
      await sleep(50);
    }
    await sleep(200);
    for (let i = 0; i < 10; i++) {
      await evaluate(`(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); return 1; })()`);
      await sleep(70);
    }
    await sleep(320);
  },
  // A download started elsewhere and still running: the banner has to be open
  // on its own, the strip has to name the transfer, and the ✕ has to be gone
  // (it would hide the only progress readout). 42% of 3,851,664 B.
  update: async () => {
    const job = {
      id: "u1",
      received: 1617700,
      total: 3851664,
      status: "downloading",
      path: "",
      error: "",
      ms: 4200,
      mode: "install",
      handover: false,
    };
    await evaluate(`(() => { window.__setUpdateJob(${JSON.stringify(job)}); window.__emitUpdate(${JSON.stringify(job)}); return 1; })()`);
    await sleep(400);
  },
};

const VIEWPORTS = vpArg ? [vpArg.split("x").map(Number)] : [[780, 540], [620, 460]];

// The settings window is a second entry with its own geometry. The first size
// is the ant canvas itself (1004×664 + the 44×48 pad the window adds), which is
// the only size where the rail is exactly full — 568 px of rows in 568 px. The
// others are a smaller work area and the smallest a 560×420 window allows,
// where rows go out of sight and the rail has to say so.
const SETTINGS_VIEWPORTS = [
  [1048, 712],
  [900, 620],
  [660, 468],
];

const clickNav = async (label) => {
  await evaluate(`(() => {
    const it = [...document.querySelectorAll(".sb-nav-item")].find((el) => el.textContent.includes(${JSON.stringify(label)}));
    if (it) it.click();
    return it ? 1 : 0;
  })()`);
  await sleep(500);
};

// The draft a new command is written in. Nothing joins the list until 保存.
const clickAddCommand = async () => {
  await evaluate(`(() => {
    const b = [...document.querySelectorAll(".sb-pane button")].find((el) => el.textContent.includes("添加命令"));
    if (b) b.click();
    return b ? 1 : 0;
  })()`);
  await sleep(340);
};

// React reads the input event, not the value assignment — set through the
// native setter so the controlled field actually changes.
const fillEditorValue = async (placeholderPart, value) => {
  await evaluate(`(() => {
    const inp = [...document.querySelectorAll(".sb-pane .lr-edit input")].find((i) => (i.placeholder || "").includes(${JSON.stringify(placeholderPart)}));
    if (!inp) return 0;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(inp, ${JSON.stringify(value)});
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    return 1;
  })()`);
  await sleep(240);
};

const clickEditorSave = async () => {
  await evaluate(`(() => {
    const b = [...document.querySelectorAll(".sb-pane .lr-edit button")].find((el) => el.textContent.trim() === "保存");
    if (!b || b.disabled) return 0;
    b.click();
    return 1;
  })()`);
  await sleep(300);
};

const NEW_CMD_TARGET = "C:\\Windows\\System32\\notepad.exe";
// Long enough to want two lines inside a 352px pane's text column (~264px): the
// subtitle reading needs a subject that cannot fit, or it passes on nothing.
const LONG_CMD_TARGET =
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe --incognito --profile-directory=Default";

// Read from the page inside a state, asserted after the shot: how far 外观 was
// scrolled away, and where 索引 (never scrolled by anyone) opened.
const SCROLL_PROBE = { mark: -1, fresh: -1 };

// Rows left after the filter was applied, and rows left while a row was open for
// editing under a query that matches nothing.
const FILTER_PROBE = {
  before: -1,
  matched: -1,
  matchCount: "-",
  whileEditing: -1,
  editorWhileEditing: false,
  emptyWhileEditing: true,
  emptyHasButton: false,
  clearedRows: -1,
  clearedCount: "-",
};

// The apps grid is the same toolbar: tiles before, the empty state's own button,
// and the tiles coming back after it is pressed.
const APPS_PROBE = { tiles: -1, emptyHasButton: false, clearedTiles: -1 };

// Tiles as launch buttons: the element that takes the click, the height every
// row settles on, the one tab stop the grid is allowed, and what a press and an
// arrow key actually did.
const APPS_LAUNCH_PROBE = {
  tiles: -1,
  allButtons: false,
  heights: "",
  tabStops: -1,
  opened: "",
  note: "",
  afterRight: -1,
  cols: -1,
  afterDown: -1,
  afterUp: -1,
  afterPgDn: -1,
  tileBand: "",
};

// Bucket heads on the same grid: how many runs the letters split it into, whether
// the letters only walk forward, that no tile is stranded under the wrong head,
// what is left of the runs under a query, and which head sits on the top edge once
// the pane is scrolled.
const APPS_GROUPS_PROBE = {
  segs: -1,
  letters: "",
  groups: "",
  afterFilterSegs: -1,
  pin: "",
  stable: -1,
};

// The jump control: one select holding every bucket letter, its value tracking
// the pinned head, and a choice that lands that bucket's head on the top edge with
// the arrows' cursor parked on its first tile.
const APPS_JUMP_PROBE = {
  options: 0,
  count: 0,
  letters: "",
  heads: "",
  note: null,
  value: "",
  current: "",
  jump: null,
  keyed: "",
  // The seam between two runs, where no head is pinned at all: the outgoing band
  // has left with its run and the incoming one is a band height plus the run gap
  // behind. The readout still has to name the bucket that just went over the edge.
  seamNeed: "",
  seamValue: "",
  seamPinned: "",
  seamAt: -1,
};

// The wall's own geometry, which nothing in the DOM states: `auto-fill` answers a
// wider window by adding a column, so the floor is what decides whether a name has
// room, and the only place that answer exists is the width that came out of it.
const APPS_WALL_PROBE = {
  tileW: 0,
  tileH: 0,
  ico: 0,
  cols: 0,
  tiles: 0,
  wrapped: 0,
  clipped: 0,
  over: 0,
  room: 0,
  // The filter row and the first row of tiles, which is what a wall at 468 high
  // had no room for: at 660 wide the row overflowed by three pixels, wrapping the
  // jump control onto a line of its own took 33px, and the first tile row ended
  // 36px below the work area's edge — the wall opened on a half tile.
  tbH: 0,
  tbOver: 0,
  firstFit: 0,
  // What survives one screen of scrolling: where the filter row pins, where the
  // letter band comes to rest under it, and where a jump lands.
  stickTop: -99,
  stickH: 0,
  stickBottom: 0,
  bandTop: -99,
  bandGap: -99,
  bandH: -99,
  jumpTo: "",
  landTop: -99,
  landGap: -99,
  // The row against a pane narrowed in place, not against the window.
  n440: { paneW: 0, over: 999, label: "", count: "", jumpIn: false },
  n360: { paneW: 0, over: 999, label: "", count: "", jumpIn: false },
  n340: { paneW: 0, over: 999, label: "", count: "", jumpIn: false },
};

// Rows are label left / control right. The panes this walks are the ones the real
// windows hand out: 458 (a 660-wide window), 400 and 352 (the smallest window).
// What went wrong at all three: `.row-main` carried `min-width: 0`, so a flex row
// that ran out of lane answered by squeezing the label into a 14px column — one
// CJK character per line, a 200px tall row — while the control still crossed the
// card's right edge (5px at a 398px row, 43 at 358, 83 at 318).
const ROWS_PROBE = { panes: 0, worst: [] };

// Same native-setter trick as the editor field, aimed at the list filter.
const setFilterValue = async (value) => {
  await evaluate(`(() => {
    const inp = document.querySelector(".sb-pane .list-toolbar input");
    if (!inp) return 0;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(inp, ${JSON.stringify(value)});
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    return 1;
  })()`);
  await sleep(280);
};

// Three states, one per sentence this release has to keep true: a settled
// index, a walk that this window did not start, and a shortcut the system
// refused. Each is the state a person actually hits — none of them is a mock-up
// of a message I typed into the DOM.
const SETTINGS_STATES = {
  // The window the moment it opens — nothing clicked, nothing typed. Focus has
  // to be on the rail already, otherwise ↑↓ do nothing and the rail is a tab
  // stop nobody reaches.
  "settings-open": async () => {},
  // The search in the title bar: 14 pages, ~150 rows, and no way to look for
  // one. A query has to walk the pages, come back with the row that carries the
  // words, and land on it — the whole point is the row, not the page.
  "settings-search": async () => {
    await evaluate(`(() => {
      const el = document.querySelector(".tb-q");
      if (!el) return 0;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      setter.call(el, "双击");
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return 1;
    })()`);
    // The walk mounts all 14 pages on the first query, so poll rather than
    // guess a delay.
    for (let i = 0; i < 80; i++) {
      const n = await evaluate(`document.querySelectorAll(".tb-pop .ss-hit").length`);
      if (n > 0) break;
      await sleep(120);
    }
    await sleep(260);
    await evaluate(`(() => { document.querySelector(".tb-pop .ss-hit")?.click(); return 1; })()`);
    await sleep(420);
  },
  // Two presses of ↓ from the row the window opens on: 常规 → 外观 → 快捷键.
  // Before this release the same two presses did nothing at all, because focus
  // was still on <body>.
  "settings-keyboard": async () => {
    for (let i = 0; i < 2; i++) {
      await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 });
      await sleep(260);
    }
  },
  "settings-index": async () => {
    await clickNav("索引");
  },
  // `index://progress` from the backend is the only thing that changes here: the
  // pane's own state never heard of this walk. Before the fix the status line
  // stayed on 空闲 and the bar never appeared.
  "settings-index-scan": async () => {
    await clickNav("索引");
    await evaluate(`(() => {
      const st = { state: "scanning", count: 674279, scanned: 312480, current: "C:\\\\Windows\\\\System32", roots: ["C:\\\\"] };
      window.__indexStatus(st);
      window.__emitIndex("index://progress", { scanned: 312480, current: "C:\\\\Windows\\\\System32" });
      return 1;
    })()`);
    await sleep(450);
  },
  "settings-hotkeys-conflict": async () => {    await clickNav("快捷键");
    await evaluate(`(() => { window.__applyHotkeyResult(false); document.querySelector(".hk")?.click(); return 1; })()`);
    await sleep(180);
    // Ctrl+Alt+K: a chord the system already owns as far as the mock is concerned.
    const k = { key: "k", code: "KeyK", windowsVirtualKeyCode: 75, modifiers: 3 };
    await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...k });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...k });
    await sleep(450);
  },
  // A new command has to be written before it exists: the list stays at zero
  // rows, the editor sits where the row would be, 保存 is shut and the reason
  // stands next to it. The add button used to insert a row with an empty target
  // — a launcher entry that listed, closed the window and ran nothing.
  "settings-command-new": async () => {
    await clickNav("自定义命令");
    await clickAddCommand();
    await sleep(360);
  },
  // Same editor, target filled: 保存 opens, the row joins the list, and editing
  // it afterwards has to leave the previous target one Ctrl+Z away — the strip
  // says 已修改 rather than 已删除, because nothing was removed.
  "settings-command-edited": async () => {
    await clickNav("自定义命令");
    await clickAddCommand();
    await fillEditorValue("目标", NEW_CMD_TARGET);
    await clickEditorSave();
    await sleep(380);
    await evaluate(`(() => {
      const row = document.querySelector(".sb-pane .list-row");
      row?.querySelector('button[title="编辑"]')?.click();
      return row ? 1 : 0;
    })()`);
    await sleep(320);
    await fillEditorValue("目标", NEW_CMD_TARGET + ".bak");
    await clickEditorSave();
    await sleep(420);
  },
  // The editor is opened, half filled, then the page is left and come back to.
  // Panes are mounted conditionally, and the draft used to live inside the
  // editor, so the page switch silently threw the typing away. Here the value
  // has to be exactly what was typed two navigations ago.
  "settings-draft-kept": async () => {
    await clickNav("自定义命令");
    await clickAddCommand();
    await fillEditorValue("目标", NEW_CMD_TARGET);
    await clickNav("外观");
    await clickNav("自定义命令");
    await sleep(320);
  },
  // Same draft, but the shot is taken from another page: the rail has to admit
  // that 自定义命令 is holding something unsaved, otherwise the edit is still
  // there and nothing on screen says so.
  "settings-draft-dot": async () => {
    await clickNav("自定义命令");
    await clickAddCommand();
    await fillEditorValue("目标", NEW_CMD_TARGET);
    await clickNav("外观");
    await sleep(320);
  },
  // 外观 is scrolled to its end, then 索引 is opened and 外观 come back to. All 12
  // pages share one scroller, so 索引 used to open at 外观's offset with its own
  // first line already above the viewport, and coming back lost the place. Each
  // page now owns its offset: a fresh page opens at 0, a page you left reopens
  // where you left it.
  "settings-scroll-kept": async () => {
    await clickNav("外观");
    SCROLL_PROBE.mark = await evaluate(`(() => {
      const el = document.querySelector(".sb-content");
      el.scrollTop = el.scrollHeight;
      return Math.round(el.scrollTop);
    })()`);
    await sleep(260);
    await clickNav("索引");
    SCROLL_PROBE.fresh = await evaluate(`Math.round(document.querySelector(".sb-content").scrollTop)`);
    await clickNav("外观");
    await sleep(300);
  },
  // Nine hand-typed commands, then a filter typed over them. The field only
  // exists past eight rows, so the shot shows both halves: the box with a query
  // in it, and the count that says how many of nine survived. The last step
  // opens the editor on a row that the current query matches, then types a query
  // that matches nothing — the row being edited has to survive, because the
  // editor lives inside it.
  "settings-command-filter": async () => {
    await clickNav("自定义命令");
    for (let i = 0; i < 9; i++) {
      await clickAddCommand();
      await fillEditorValue("目标", i < 3 ? NEW_CMD_TARGET : NEW_CMD_TARGET.replace("notepad", "mspaint"));
      await clickEditorSave();
      await sleep(240);
    }
    await setFilterValue("notepad");
    FILTER_PROBE.before = await evaluate(`document.querySelectorAll(".sb-pane .list-row").length`);
    FILTER_PROBE.matched = FILTER_PROBE.before;
    FILTER_PROBE.matchCount = await evaluate(`(() => {
      const el = document.querySelector(".sb-pane .list-count");
      return el ? el.innerText.trim() : "";
    })()`);
    // Open the editor on the first surviving row, then filter it away.
    await evaluate(`(() => {
      const row = document.querySelector(".sb-pane .list-row");
      row?.querySelector('button[title="编辑"]')?.click();
      return row ? 1 : 0;
    })()`);
    await sleep(300);
    await setFilterValue("nomatchatall");
    FILTER_PROBE.whileEditing = await evaluate(`document.querySelectorAll(".sb-pane .list-row").length`);
    FILTER_PROBE.editorWhileEditing = await evaluate(`!!document.querySelector(".sb-pane .lr-edit")`);
    FILTER_PROBE.emptyWhileEditing = await evaluate(`!!document.querySelector(".sb-pane .lr-empty")`);
    await sleep(200);
    // Close the editor, then go to a query that hits nothing: the empty state has
    // to offer its own way out instead of leaving the field to be cleared by hand.
    await evaluate(`(() => {
      const b = [...document.querySelectorAll(".sb-pane .lr-edit button")].find((el) => el.textContent.trim() === "取消");
      b?.click();
      return b ? 1 : 0;
    })()`);
    await sleep(300);
    await setFilterValue("zzz-no-such-command");
    FILTER_PROBE.emptyHasButton = await evaluate(`(() => {
      const b = document.querySelector(".sb-pane .lr-empty button");
      // Query selector finds hidden nodes too: a control that is not laid out is
      // not an exit, so the probe measures it instead of trusting its presence.
      if (!b || !/清除过滤/.test(b.innerText)) return false;
      const r = b.getBoundingClientRect();
      return !b.hidden && r.width > 0 && r.height > 0;
    })()`);
    await evaluate(`(() => {
      const b = document.querySelector(".sb-pane .lr-empty button");
      const r = b ? b.getBoundingClientRect() : null;
      if (b && !b.hidden && r.width > 0 && r.height > 0) b.click();
      return 1;
    })()`);
    await sleep(320);
    FILTER_PROBE.clearedRows = await evaluate(`document.querySelectorAll(".sb-pane .list-row").length`);
    FILTER_PROBE.clearedCount = await evaluate(`(() => {
      const el = document.querySelector(".sb-pane .list-count");
      return el ? el.innerText.trim() : "";
    })()`);
    // Leave the shot on the empty state: that is the part this release changed.
    await setFilterValue("zzz-no-such-command");
    await sleep(300);
  },
  // Same toolbar on the apps grid: 200+ tiles, a query that hits nothing, and the
  // button in the empty state that puts them all back.
  "settings-apps-filter": async () => {
    await clickNav("应用");
    for (let i = 0; i < 40; i++) {
      await sleep(200);
      const n = await evaluate(`document.querySelectorAll(".sb-pane .app-tile").length`);
      if (n > 0) break;
    }
    APPS_PROBE.tiles = await evaluate(`document.querySelectorAll(".sb-pane .app-tile").length`);
    await setFilterValue("zzz-no-such-app");
    APPS_PROBE.emptyHasButton = await evaluate(`(() => {
      const b = document.querySelector(".sb-pane .apps-grid .lr-empty button");
      if (!b || !/清除过滤/.test(b.innerText)) return false;
      const r = b.getBoundingClientRect();
      return !b.hidden && r.width > 0 && r.height > 0;
    })()`);
    await evaluate(`(() => {
      const b = document.querySelector(".sb-pane .apps-grid .lr-empty button");
      const r = b ? b.getBoundingClientRect() : null;
      if (b && !b.hidden && r.width > 0 && r.height > 0) b.click();
      return 1;
    })()`);
    await sleep(400);
    APPS_PROBE.clearedTiles = await evaluate(`document.querySelectorAll(".sb-pane .app-tile").length`);
  },
  // The same grid used the way a person uses it: press a tile, then walk it with
  // the arrows. Launching goes through the stubbed bridge, so the press is
  // recorded without a program opening on whatever machine runs the gate.
  "settings-apps-launch": async () => {
    await clickNav("应用");
    for (let i = 0; i < 40; i++) {
      await sleep(200);
      const n = await evaluate(`document.querySelectorAll(".sb-pane .app-tile").length`);
      if (n > 0) break;
    }
    APPS_LAUNCH_PROBE.tiles = await evaluate(`document.querySelectorAll(".sb-pane .app-tile").length`);
    APPS_LAUNCH_PROBE.allButtons = await evaluate(
      `[...document.querySelectorAll(".sb-pane .app-tile")].every((el) => el.tagName === "BUTTON")`,
    );
    // One distinct height means every row of the wall sits on the same band.
    APPS_LAUNCH_PROBE.heights = await evaluate(
      `[...new Set([...document.querySelectorAll(".sb-pane .app-tile")].map((el) => Math.round(el.getBoundingClientRect().height)))].join(",")`,
    );
    APPS_LAUNCH_PROBE.tabStops = await evaluate(
      `document.querySelectorAll('.sb-pane .app-tile[tabindex="0"]').length`,
    );
    await evaluate(`(() => { document.querySelectorAll(".sb-pane .app-tile")[0].click(); return 1; })()`);
    // The press answers twice: 「启动中」 while the shell has it, then the result.
    // Wait for the settled one — reading a fixed 260ms later caught the pending
    // pill on the real machine, where the shell takes about 700ms.
    for (let i = 0; i < 25; i++) {
      await sleep(100);
      const text = await evaluate(
        `document.querySelector(".sb-pane .app-tile .at-note")?.textContent.trim() ?? ""`,
      );
      APPS_LAUNCH_PROBE.note = text;
      if (text && text !== "启动中") break;
    }
    APPS_LAUNCH_PROBE.opened = await evaluate(`window.__openedPaths?.[0] ?? ""`);
    // Arrows move the cursor inside the grid: one tab stop, every tile reachable.
    await evaluate(`(() => {
      const t = document.querySelectorAll(".sb-pane .app-tile")[0];
      t.focus();
      t.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      return 1;
    })()`);
    await sleep(220);
    APPS_LAUNCH_PROBE.afterRight = await evaluate(
      `[...document.querySelectorAll(".sb-pane .app-tile")].indexOf(document.activeElement)`,
    );
    // ↓ has to move a whole row, and a page key a whole screenful. Both were
    // judged by nothing: the only key this state ever pressed was →, which steps
    // one tile whether the column count is right or wrong. Since 1.7.15 the grid
    // lives one level down (one grid per letter inside a flex column), so the
    // column count read off the handle said 1 and ↓ crawled tile by tile.
    const activeIndex = `[...document.querySelectorAll(".sb-pane .app-tile")].indexOf(document.activeElement)`;
    APPS_LAUNCH_PROBE.cols = await evaluate(`(() => {
      const g = document.querySelector(".sb-pane .apps-grid");
      return g ? getComputedStyle(g).gridTemplateColumns.split(" ").filter(Boolean).length : 0;
    })()`);
    await evaluate(`(() => {
      document.querySelector(".sb-content").scrollTop = 0;
      document.querySelectorAll(".sb-pane .app-tile")[0].focus();
      return 1;
    })()`);
    await sleep(220);
    const tap = async (key, code, vk) => {
      await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code, windowsVirtualKeyCode: vk });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
      await sleep(240);
    };
    await tap("ArrowDown", "ArrowDown", 40);
    APPS_LAUNCH_PROBE.afterDown = await evaluate(activeIndex);
    await tap("ArrowUp", "ArrowUp", 38);
    APPS_LAUNCH_PROBE.afterUp = await evaluate(activeIndex);
    await tap("PageDown", "PageDown", 34);
    APPS_LAUNCH_PROBE.afterPgDn = await evaluate(activeIndex);
    // Where that landing tile sits: it has to be inside the work area and clear of
    // the pinned letter, or the walk jumps to a row nobody can see.
    APPS_LAUNCH_PROBE.tileBand = await evaluate(`(() => {
      const el = document.activeElement;
      if (!el || !el.classList.contains("app-tile")) return "none";
      const c = document.querySelector(".sb-content");
      const cr = c.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      // The head that owns the top edge is the one a landing tile must clear; the
      // other heads on screen still sit in the flow at their own run's start.
      const segs = [...document.querySelectorAll(".sb-pane .apps-seg")];
      const pinned = segs.find((s) => {
        const r = s.getBoundingClientRect();
        return r.top - cr.top <= 0 && r.bottom - cr.top > 0;
      });
      const band = pinned ? Math.round(pinned.getBoundingClientRect().bottom - cr.top) : 0;
      return JSON.stringify({
        top: Math.round(b.top - cr.top),
        bottom: Math.round(b.bottom - cr.top),
        view: Math.round(cr.height),
        band,
      });
    })()`);
  },
  // The same grid walked by letter: the bucket heads the backend already tags
  // every row with, drawn once per run and pinned while the run is read.
  "settings-apps-groups": async () => {
    await clickNav("应用");
    for (let i = 0; i < 40; i++) {
      await sleep(200);
      const n = await evaluate(`document.querySelectorAll(".sb-pane .app-tile").length`);
      if (n > 0) break;
    }
    APPS_GROUPS_PROBE.segs = await evaluate(`document.querySelectorAll(".sb-pane .apps-seg").length`);
    APPS_GROUPS_PROBE.letters = await evaluate(
      `[...document.querySelectorAll(".sb-pane .apps-seg")].map((el) => el.textContent.trim()).join("")`,
    );
    // Which head owns which tiles: read off each run's own container, so a tile
    // rendered outside its run (or a run left empty) shows up here.
    APPS_GROUPS_PROBE.groups = await evaluate(`(() => {
      return JSON.stringify([...document.querySelectorAll(".sb-pane .apps-run")].map((run) => ({
        head: (run.querySelector(".apps-seg")?.textContent || "").trim(),
        tiles: run.querySelectorAll(".app-tile").length,
      })));
    })()`);
    // A query narrows the wall to one run, and the heads have to follow it.
    await setFilterValue("notepad");
    APPS_GROUPS_PROBE.afterFilterSegs = await evaluate(
      `document.querySelectorAll(".sb-pane .apps-seg").length`,
    );
    await setFilterValue("");
    await sleep(300);
    // Scroll into the wall and find the run whose head fills the line under the
    // pinned filter row. The head has to keep its letter inside that reachable
    // strip — otherwise the rows already scrolled past show through it. Then scroll
    // on by 16px: a pinned head holds its place, a head that merely sits in the flow
    // walks up with the row it belongs to.
    const pinProbe = () =>
      evaluate(`(() => {
        const c = document.querySelector(".sb-content");
        const cr = c.getBoundingClientRect();
        // Where a pinned head rests: under the pinned filter row, which is measured
        // rather than assumed, because skins size that row differently.
        const tb = document.querySelector(".sb-pane .apps-toolbar");
        const rest = tb ? tb.getBoundingClientRect().bottom - cr.top : 0;
        const hit = [...document.querySelectorAll(".sb-pane .apps-run")].find((run) => {
          const b = run.querySelector(".apps-seg").getBoundingClientRect();
          // Within a pixel of the rest line, not within eight: a head three pixels
          // short of its own sticky line is still in flow, and scrolling on moves it
          // up — which reads as "the head let go" when it never took hold.
          return b.top - cr.top >= rest - 1 && b.top - cr.top <= rest + 1;
        });
        if (!hit) return JSON.stringify({ head: "", top: 0, h: 0, letter: 0, band: false, left: 0 });
        const seg = hit.querySelector(".apps-seg");
        const b = seg.getBoundingClientRect();
        const cs = getComputedStyle(seg);
        const bg = cs.backgroundColor;
        const alpha = bg.startsWith("rgba") ? Number(bg.slice(bg.lastIndexOf(",") + 1, -1)) : 1;
        return JSON.stringify({
          head: seg.textContent.trim(),
          top: Math.round(b.top - cr.top),
          h: Math.round(b.height),
          letter: Math.round(b.top + parseFloat(cs.paddingTop) - cr.top),
          band: alpha >= 0.99,
          left: Math.round(hit.getBoundingClientRect().bottom - cr.top),
        });
      })()`);
    let pin = null;
    for (const s of [900, 1000, 1100, 1200, 1300, 1400]) {
      await evaluate(`(() => { const c = document.querySelector(".sb-content"); if (c) c.scrollTop = ${s}; return 1; })()`);
      await sleep(240);
      const p = JSON.parse(await pinProbe());
      // A run with 70px or more still below the edge leaves room to scroll on
      // without the run ending under the head and clamping it.
      if (p.head && p.left > 70) {
        pin = p;
        break;
      }
    }
    let pin2 = null;
    if (pin) {
      // Sixteen pixels, not twenty-four: between two runs the outgoing head used to be
      // pushed away by its own run's end while the incoming one had not arrived yet,
      // a band-height-plus-gap window in which no letter was pinned — a step landing
      // there read "the head let go" for a head doing exactly what it should. The
      // bucket spacing now rides in the outgoing run's tail instead of in a gap, so
      // the two heads meet; sixteen is kept because it is still less than the 22px
      // a head plus its padding can span, and the continuity scan in
      // `settings-apps-jump` is what guards the meeting itself.
      await evaluate(`(() => { const c = document.querySelector(".sb-content"); c.scrollTop += 16; return 1; })()`);
      await sleep(240);
      pin2 = JSON.parse(await pinProbe());
    }
    APPS_GROUPS_PROBE.pin = JSON.stringify(pin);
    APPS_GROUPS_PROBE.pin2 = JSON.stringify(pin2);
    APPS_GROUPS_PROBE.stable = pin && pin2 && pin.head === pin2.head && Math.abs(pin.top - pin2.top) <= 1 ? 1 : 0;
  },
  // The pinned head says which bucket you are in; it can never take you to
  // another one. The select beside the filter is the way out, and what is checked
  // here is the whole loop: every bucket offered once, its value following the
  // head that owns the top edge, a choice that puts that head on the edge with the
  // arrows' cursor on its first tile, and the same journey done by keyboard alone.
  "settings-apps-jump": async () => {
    await clickNav("应用");
    for (let i = 0; i < 40; i++) {
      await sleep(200);
      const n = await evaluate(`document.querySelectorAll(".sb-pane .app-tile").length`);
      if (n > 0) break;
    }
    APPS_JUMP_PROBE.options = await evaluate(`document.querySelectorAll(".sb-pane .apps-jump-select option").length`);
    APPS_JUMP_PROBE.count = await evaluate(
      `Number(document.querySelector(".sb-pane .apps-jump-select")?.dataset.count || 0)`,
    );
    APPS_JUMP_PROBE.letters = await evaluate(
      `[...document.querySelectorAll(".sb-pane .apps-jump-select option")].map((el) => el.textContent.trim()).join("")`,
    );
    APPS_JUMP_PROBE.heads = await evaluate(
      `[...document.querySelectorAll(".sb-pane .apps-run")].map((el) => el.dataset.head || "").join("")`,
    );
    APPS_JUMP_PROBE.note = await evaluate(
      `document.querySelector(".sb-pane .apps-jump-select")?.getAttribute("aria-label") || ""`,
    );
    APPS_JUMP_PROBE.value = await evaluate(`document.querySelector(".sb-pane .apps-jump-select")?.value || ""`);
    APPS_JUMP_PROBE.current = await evaluate(`(() => {
      const c = document.querySelector(".sb-content");
      const cr = c.getBoundingClientRect();
      const tb = document.querySelector(".sb-pane .apps-toolbar");
      const rest = tb ? tb.getBoundingClientRect().bottom - cr.top : 0;
      const hit = [...document.querySelectorAll(".sb-pane .apps-run")].find((run) => {
        const b = run.querySelector(".apps-seg").getBoundingClientRect();
        return b.top - cr.top >= rest - 1 && b.top - cr.top <= rest + 1;
      });
      // At the very top the first head has not crossed the edge yet, and the
      // control already names it; read the same rule the page uses.
      return hit ? hit.dataset.head || "" : c.scrollTop <= 1 ? document.querySelector(".sb-pane .apps-run")?.dataset.head || "" : "";
    })()`);
    // The wall has to carry a letter at every scroll position once it is moving.
    // It used to drop one for the ten pixels between two runs: the outgoing head is
    // pushed out by the end of its own run, and the incoming one could not reach the
    // edge until its run — a run gap lower — arrived. So walk the whole wall two
    // pixels at a time and record the first place where the edge under the filter row
    // belongs to no head at all. Geometry only: the page's own idea of that edge is
    // what is under test, so it is not asked where the holes are.
    const gapScan = await evaluate(`(() => {
      const c = document.querySelector(".sb-content");
      const tb = document.querySelector(".sb-pane .apps-toolbar");
      if (!c || !tb) return JSON.stringify({ gapAt: -1, gapNeed: "", gapSt: -1, gapMax: 0 });
      const stick = Math.round(tb.getBoundingClientRect().height);
      const runs = [...document.querySelectorAll(".sb-pane .apps-run")];
      const firstHead = runs[0]?.querySelector(".apps-seg");
      const max = c.scrollHeight - c.clientHeight;
      let gapAt = -1;
      let gapNeed = "";
      let gapSt = -1;
      for (let st = 0; st < max; st += 2) {
        c.scrollTop = st;
        const cr = c.getBoundingClientRect();
        // Before the first head has reached the edge the wall has not started
        // scrolling past it, and an empty edge is the truth there.
        const fh = firstHead ? firstHead.getBoundingClientRect() : null;
        if (fh && fh.top - cr.top > stick + 1) continue;
        let cover = "";
        let passed = "";
        for (const run of runs) {
          const s = run.querySelector(".apps-seg");
          if (!s) continue;
          const b = s.getBoundingClientRect();
          if (b.bottom - cr.top <= stick + 1) {
            passed = run.dataset.head || "";
            continue;
          }
          if (b.top - cr.top <= stick + 1) cover = run.dataset.head || "";
          break;
        }
        // A hole is only a hole where something has already been scrolled past:
        // the top of the wall legitimately has air above the first head.
        if (!cover && passed) {
          gapAt = st;
          gapNeed = passed;
          break;
        }
        if (!cover && !passed) {
          gapSt = st;
          break;
        }
      }
      c.scrollTop = 0;
      return JSON.stringify({ gapAt, gapNeed, gapSt, gapMax: max });
    })()`).then((v) => JSON.parse(v));
    APPS_JUMP_PROBE.gapAt = gapScan.gapAt;
    APPS_JUMP_PROBE.gapNeed = gapScan.gapNeed;
    APPS_JUMP_PROBE.gapSt = gapScan.gapSt;
    // Land on a seam first. Between two runs there is a stretch of scroll where
    // nothing is pinned at all: the outgoing band leaves when its own run ends and
    // the incoming one is still a run gap below that line. The readout used to fall
    // through to the first bucket there, so halfway down the wall it named "A" while
    // the reader stood between C and D. Walking the wall two pixels at a time finds
    // that stretch from geometry alone — the page's own idea of the line is what is
    // under test, so it must not be asked where the seam is. With the run tail
    // carrying the bucket spacing there is no such stretch left; the scan above is
    // what now fails if one comes back, and this only stays as the readout's guard
    // for a seam that somehow reappears.
    const seam = await evaluate(`(() => {
      const c = document.querySelector(".sb-content");
      const tb = document.querySelector(".sb-pane .apps-toolbar");
      const stick = Math.round(tb.getBoundingClientRect().height);
      const runs = [...document.querySelectorAll(".sb-pane .apps-run")];
      const first = runs[0]?.dataset.head || "";
      const max = c.scrollHeight - c.clientHeight;
      const read = (st) => {
        c.scrollTop = st;
        const cr = c.getBoundingClientRect();
        let pinned = "";
        let passed = "";
        for (const run of runs) {
          const s = run.querySelector(".apps-seg");
          if (!s) continue;
          const b = s.getBoundingClientRect();
          if (b.top - cr.top <= stick + 1 && b.bottom - cr.top > stick + 1) {
            pinned = run.dataset.head || "";
            break;
          }
          if (b.bottom - cr.top <= stick + 1) passed = run.dataset.head || "";
        }
        return { pinned, passed };
      };
      for (let st = 0; st < max; st += 2) {
        const s = read(st);
        // The first bucket is what the wrong answer looks like, so a seam right
        // after it would pass either way; take one further down the wall.
        if (!s.pinned && s.passed && s.passed !== first) return JSON.stringify({ at: st, need: s.passed });
      }
      c.scrollTop = 0;
      return JSON.stringify({ at: -1, need: "" });
    })()`).then((v) => JSON.parse(v));
    APPS_JUMP_PROBE.seamAt = seam.at;
    APPS_JUMP_PROBE.seamNeed = seam.need;
    if (seam.at >= 0) {
      await sleep(320);
      APPS_JUMP_PROBE.seamValue = await evaluate(`document.querySelector(".sb-pane .apps-jump-select")?.value || ""`);
      APPS_JUMP_PROBE.seamPinned = await evaluate(`(() => {
        const c = document.querySelector(".sb-content");
        const cr = c.getBoundingClientRect();
        const tb = document.querySelector(".sb-pane .apps-toolbar");
        const stick = Math.round(tb.getBoundingClientRect().height);
        const hit = [...document.querySelectorAll(".sb-pane .apps-run")].find((run) => {
          const b = run.querySelector(".apps-seg").getBoundingClientRect();
          return b.top - cr.top <= stick + 1 && b.bottom - cr.top > stick + 1;
        });
        if (!hit) return "";
        // A band that has slid up out of its reach looks pinned at the top of the
        // scrollport but is really in flow above the line; only count the one whose
        // own top is still under the filter row.
        const b = hit.querySelector(".apps-seg").getBoundingClientRect();
        return b.top - cr.top <= stick + 1 && b.top - cr.top >= stick - 1 ? hit.dataset.head || "" : "";
      })()`);
    }
    // Pick a bucket that still has most of a screen under it: the last one cannot
    // reach the top edge (there is nothing left to scroll), and that would look
    // like a dead control for reasons the control is not responsible for.
    const pick = await evaluate(`(() => {
      const c = document.querySelector(".sb-content");
      const cr = c.getBoundingClientRect();
      const max = c.scrollHeight - c.clientHeight;
      const sel = document.querySelector(".sb-pane .apps-jump-select");
      const runs = [...document.querySelectorAll(".sb-pane .apps-run")];
      const by = new Map(runs.map((r) => [r.dataset.head || "", r.getBoundingClientRect().top - cr.top + c.scrollTop]));
      const cand = [...sel.options].filter((o) => {
        const off = by.get(o.value);
        return off !== undefined && off > max * 0.25 && off <= max * 0.6;
      });
      const target = cand[0] || sel.options[Math.floor(sel.options.length / 2)];
      const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
      set.call(sel, target.value);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      return target.value;
    })()`);
    await sleep(520);
    APPS_JUMP_PROBE.jump = await evaluate(`(() => {
      const c = document.querySelector(".sb-content");
      const cr = c.getBoundingClientRect();
      const runs = [...document.querySelectorAll(".sb-pane .apps-run")];
      const tb = document.querySelector(".sb-pane .apps-toolbar");
      const rest = tb ? tb.getBoundingClientRect().bottom - cr.top : 0;
      const hit = runs.find((run) => {
        const b = run.querySelector(".apps-seg").getBoundingClientRect();
        return b.top - cr.top >= rest - 1 && b.top - cr.top <= rest + 8;
      });
      const sel = document.querySelector(".sb-pane .apps-jump-select");
      const cs = hit ? getComputedStyle(hit.querySelector(".apps-seg")) : null;
      const bg = cs ? cs.backgroundColor : "";
      const tiles = [...document.querySelectorAll(".sb-pane .app-tile")];
      return JSON.stringify({
        picked: ${JSON.stringify(pick)},
        head: hit ? hit.dataset.head || "" : "",
        headTop: hit ? Math.round(hit.querySelector(".apps-seg").getBoundingClientRect().top - cr.top) : 999,
        band: bg.startsWith("rgba") ? Number(bg.slice(bg.lastIndexOf(",") + 1, -1)) >= 0.99 : bg !== "" && bg !== "transparent",
        value: sel ? sel.value : "",
        cursorAt: tiles.findIndex((t) => t.tabIndex === 0),
        firstOfRun: hit ? tiles.indexOf(hit.querySelector(".app-tile")) : -1,
      });
    })()`);
    // Then the same trip without a pointer: back to the top (so focusing the
    // control scrolls nothing), step it once with the arrow key, and the bucket it
    // names has to take the edge.
    await evaluate(`(() => { document.querySelector(".sb-content").scrollTop = 0; return 1; })()`);
    await sleep(320);
    const before = await evaluate(`(() => {
      const sel = document.querySelector(".sb-pane .apps-jump-select");
      sel.focus();
      const at = sel.selectedIndex;
      const want = sel.options[Math.min(sel.options.length - 1, at + 1)];
      return want ? want.value : "";
    })()`);
    await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40, nativeVirtualKeyCode: 40 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40, nativeVirtualKeyCode: 40 });
    await sleep(520);
    APPS_JUMP_PROBE.keyed = await evaluate(`(() => {
      const c = document.querySelector(".sb-content");
      const cr = c.getBoundingClientRect();
      const kb = document.querySelector(".sb-pane .apps-toolbar");
      const krest = kb ? kb.getBoundingClientRect().bottom - cr.top : 0;
      const hit = [...document.querySelectorAll(".sb-pane .apps-run")].find((run) => {
        const b = run.querySelector(".apps-seg").getBoundingClientRect();
        return b.top - cr.top >= krest - 1 && b.top - cr.top <= krest + 8;
      });
      const sel = document.querySelector(".sb-pane .apps-jump-select");
      const tiles = [...document.querySelectorAll(".sb-pane .app-tile")];
      return JSON.stringify({
        want: ${JSON.stringify(before)},
        value: sel ? sel.value : "",
        head: hit ? hit.dataset.head || "" : "",
        cursorAt: tiles.findIndex((t) => t.tabIndex === 0),
        firstOfRun: hit ? tiles.indexOf(hit.querySelector(".app-tile")) : -1,
        focus: document.activeElement === sel ? "select" : document.activeElement?.className || "",
      });
    })()`);
  },
  // The wall as a wall, not one behaviour inside it: a tile has to be wide enough
  // for the name it carries at every size the window opens at, and a wider window
  // may add a column but may never take room away from that name. 1.7.17 measured
  // 144px tiles with an 88px name box at 1280 wide and 51 of 237 names wrapped.
  "settings-apps-wall": async () => {
    await clickNav("应用");
    for (let i = 0; i < 40; i++) {
      await sleep(200);
      const n = await evaluate(`document.querySelectorAll(".sb-pane .app-tile").length`);
      if (n > 0) break;
    }
    await sleep(240);
    const wall = await evaluate(`(() => {
      const pane = document.querySelector(".sb-pane");
      const tiles = [...document.querySelectorAll(".sb-pane .app-tile")];
      const first = tiles[0];
      if (!pane || !first) return "{}";
      const tb = document.querySelector(".sb-pane .apps-toolbar");
      const sc = document.querySelector(".sb-content");
      const tbr = tb ? tb.getBoundingClientRect() : null;
      const scr = sc ? sc.getBoundingClientRect() : null;
      const fr = first.getBoundingClientRect();
      const pr = pane.getBoundingClientRect();
      const ico = first.querySelector(".at-ico");
      const g = first.closest(".apps-grid");
      const cs = getComputedStyle(first);
      const icoW = ico ? ico.getBoundingClientRect().width : 0;
      let wrapped = 0;
      let clipped = 0;
      let over = 0;
      for (const t of tiles) {
        const n = t.querySelector(".at-name");
        if (!n) continue;
        const lh = parseFloat(getComputedStyle(n).lineHeight) || 0;
        if (n.getBoundingClientRect().height > lh * 1.5) wrapped++;
        if (n.scrollHeight > n.clientHeight + 1) clipped++;
        if (t.getBoundingClientRect().right > pr.right + 0.5) over++;
      }
      return JSON.stringify({
        tileW: Math.round(fr.width),
        tileH: Math.round(fr.height),
        ico: Math.round(icoW),
        cols: g ? getComputedStyle(g).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
        tiles: tiles.length,
        wrapped,
        clipped,
        over,
        // The room the name gets, built from what the browser laid out: the tile
        // minus its own padding, minus the gap, minus the icon.
        room: Math.round(
          fr.width -
            parseFloat(cs.paddingLeft) -
            parseFloat(cs.paddingRight) -
            (parseFloat(cs.columnGap) || 0) -
            icoW,
        ),
        // One line of filter row, and the first row of tiles inside the work area
        // rather than hanging past its bottom edge.
        tbH: tbr ? Math.round(tbr.height) : 0,
        tbOver: tb ? Math.round(tb.scrollWidth - tb.clientWidth) : 0,
        firstFit: scr && fr.bottom <= scr.bottom + 0.5 ? 1 : 0,
      });
    })()`);
    Object.assign(APPS_WALL_PROBE, JSON.parse(wall || "{}"));
    // The wall is ~7400px of tiles, so what matters as much as its geometry is what
    // is still reachable from inside it: the filter row has to pin at the work
    // area's edge, the letter band has to come to rest under that row instead of
    // behind it, and a jump has to land with its band in the same place. Measured
    // by scrolling the real scroller, not by reading the rules that asked for it.
    // The sample is taken 60px inside the tallest run rather than at a fixed offset:
    // between two runs the outgoing head has been pushed away and the incoming one
    // has not arrived, so a scroll that happens to land in that gap measures the gap,
    // not the pin.
    await evaluate(`(() => {
      const sc = document.querySelector(".sb-content");
      if (!sc) return 1;
      const runs = [...document.querySelectorAll(".sb-pane .apps-run")];
      if (!runs.length) return 1;
      const tallest = runs.reduce((a, b) => (b.children.length > a.children.length ? b : a), runs[0]);
      const cr = sc.getBoundingClientRect();
      const top = tallest.getBoundingClientRect().top - cr.top + sc.scrollTop;
      sc.scrollTop = Math.max(0, Math.min(sc.scrollHeight - sc.clientHeight, Math.round(top + 60)));
      return 1;
    })()`);
    await sleep(220);
    const pinned = await evaluate(`(() => {
      const sc = document.querySelector(".sb-content");
      const tb = document.querySelector(".sb-pane .apps-toolbar");
      if (!sc || !tb) return "{}";
      const cr = sc.getBoundingClientRect();
      const tr = tb.getBoundingClientRect();
      // The band that has come to rest under the row — not the first one in the DOM,
      // which is wherever the wall happens to start.
      const bands = [...document.querySelectorAll(".sb-pane .apps-seg")]
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter((x) => x.r.top - cr.top >= tr.bottom - cr.top - 3 && x.r.top - cr.top <= tr.bottom - cr.top + 20);
      const hit = bands[0] || null;
      const band = hit ? hit.r : null;
      // What the head is painted with, against what the card under it is painted
      // with. The two have to be the same colour: a head filled with the page colour
      // instead of the card's reads as a stripe of another colour laid across the
      // wall, and in the dark themes the page is a step darker than every card, so
      // this only ever showed up there.
      let card = hit ? hit.el.parentElement : null;
      while (card && getComputedStyle(card).backgroundColor === "rgba(0, 0, 0, 0)") card = card.parentElement;
      return JSON.stringify({
        stickTop: Math.round(tr.top - cr.top),
        stickH: Math.round(tr.height),
        stickBottom: Math.round(tr.bottom - cr.top),
        scrollTop: Math.round(sc.scrollTop),
        scrollMax: Math.round(sc.scrollHeight - sc.clientHeight),
        bandTop: band ? Math.round(band.top - cr.top) : -999,
        bandGap: band ? Math.round(band.top - tr.bottom) : -999,
        bandH: band ? Math.round(band.height) : -999,
        bandBg: hit ? getComputedStyle(hit.el).backgroundColor : "",
        cardBg: card ? getComputedStyle(card).backgroundColor : "",
      });
    })()`);
    Object.assign(APPS_WALL_PROBE, JSON.parse(pinned || "{}"));
    // Leave by the jump control, the way a reader who scrolled this far would.
    const jumped = await evaluate(`(() => {
      const sel = document.querySelector(".sb-pane .apps-jump-select");
      if (!sel || sel.options.length < 2) return "{}";
      const mid = sel.options[Math.floor(sel.options.length / 2)].value;
      sel.value = mid;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      return JSON.stringify({ jumpTo: mid });
    })()`);
    Object.assign(APPS_WALL_PROBE, JSON.parse(jumped || "{}"));
    await sleep(320);
    const landed = await evaluate(`(() => {
      const sc = document.querySelector(".sb-content");
      const tb = document.querySelector(".sb-pane .apps-toolbar");
      const head = ${JSON.stringify(APPS_WALL_PROBE.jumpTo || "")};
      const run = [...document.querySelectorAll(".sb-pane .apps-run")].find((r) => r.dataset.head === head);
      if (!sc || !tb || !run) return "{}";
      const cr = sc.getBoundingClientRect();
      const br = run.querySelector(".apps-seg").getBoundingClientRect();
      return JSON.stringify({
        landTop: Math.round(br.top - cr.top),
        landGap: Math.round(br.top - tb.getBoundingClientRect().bottom),
      });
    })()`);
    Object.assign(APPS_WALL_PROBE, JSON.parse(landed || "{}"));
    // The lane the row has to fit into is the pane's, and the pane narrows when the
    // rail expands — a 760-wide window leaves it 440 while a 660-wide one leaves it
    // 492. Asking the window gets that backwards, so the row is measured against a
    // pane narrowed in place: 440 (the count goes, the label stays — the label is the
    // name of the control), 360 (the label goes too) and 340, just under the 352 the
    // smallest window leaves, where only the field has room left to give.
    const narrow = await evaluate(`(() => {
      const pane = document.querySelector(".sb-pane");
      const tb = pane.querySelector(".apps-toolbar");
      const label = tb.querySelector(".apps-jump-label");
      const count = tb.querySelector(".list-count");
      const sel = tb.querySelector(".apps-jump-select");
      const prev = pane.style.width;
      const at = (w) => {
        pane.style.width = w + "px";
        const pr = pane.getBoundingClientRect();
        const sr = sel ? sel.getBoundingClientRect() : null;
        return {
          paneW: Math.round(pr.width),
          over: Math.round(tb.scrollWidth - tb.clientWidth),
          label: label ? getComputedStyle(label).display : "none",
          count: count ? getComputedStyle(count).display : "none",
          jumpIn: sr ? sr.right <= pr.right + 1 && sr.left >= pr.left - 1 : false,
        };
      };
      const n440 = at(440);
      const n360 = at(360);
      const n340 = at(340);
      pane.style.width = prev;
      return JSON.stringify({ n440, n360, n340 });
    })()`);
    Object.assign(APPS_WALL_PROBE, JSON.parse(narrow || "{}"));
    // Back to the top, so the shot shows the page the way it opens.
    await evaluate(`(() => { const sc = document.querySelector(".sb-content"); if (sc) sc.scrollTop = 0; return 1; })()`);
    await sleep(260);
  },
  // Every page, every row, at the three pane widths the real windows hand out.
  // A shot per page cannot catch this family: the label collapse is a width
  // coincidence (it starts where the lane stops paying for label + control), so
  // the lanes are asked for directly and the geometry is read at each.
  "settings-rows-narrow": async () => {
    // The fixture carries no commands, so this page would have no row to read.
    // Three are written through the editor — the same path a person takes — with
    // the names that were cut in the field, so the title column has something
    // that wants 127px in it.
    await clickNav("自定义命令");
    for (const name of ["磁盘清理 cleanmgr", "字符映射表 charmap", "远程桌面连接 mstsc"]) {
      await clickAddCommand();
      await fillEditorValue("名称", name);
      await fillEditorValue("目标", NEW_CMD_TARGET);
      await clickEditorSave();
      await sleep(320);
    }
    // A fourth row built the way a real one is: a deep install path with its own
    // switches. The three above end in `C:\Windows\System32\notepad.exe`, which
    // fits even a 352px pane, so the subtitle reading had nothing to fail on and
    // stayed green with the fix removed (the same false green the title column
    // had before 1.7.26).
    await clickAddCommand();
    await fillEditorValue("名称", "浏览器无痕");
    await fillEditorValue("目标", LONG_CMD_TARGET);
    await clickEditorSave();
    await sleep(320);
    const names = JSON.parse(
      await evaluate(`JSON.stringify([...document.querySelectorAll(".sb-nav-item")].map((el) => el.textContent.trim()))`),
    );
    const worst = [];
    for (const name of names) {
      await clickNav(name);
      await sleep(240);
      const res = await evaluate(`(() => {
        const pane = document.querySelector(".sb-pane");
        if (!pane) return "{}";
        const prev = pane.style.width;
        const out = [];
        for (const w of [458, 400, 352]) {
          pane.style.width = w + "px";
          const pr = pane.getBoundingClientRect();
          const rows = [...pane.querySelectorAll(".row")];
          let minLabel = null;
          let over = 0;
          let overPane = 0;
          let worstRow = "";
          for (const row of rows) {
            const main = row.querySelector(".row-main");
            const ctl = row.querySelector(".row-ctl");
            const rr = row.getBoundingClientRect();
            if (main) {
              const m = Math.round(main.getBoundingClientRect().width);
              if (minLabel === null || m < minLabel) minLabel = m;
            }
            if (ctl) {
              const o = Math.round(ctl.getBoundingClientRect().right - rr.right);
              if (o > over) {
                over = o;
                worstRow = (ctl.textContent || "").trim().slice(0, 18);
              }
            }
            // The card's own edge, which is the one a person sees: a control can
            // sit inside its row and still be painted past the pane.
            for (const el of row.querySelectorAll(".row-ctl *")) {
              const o = Math.round(el.getBoundingClientRect().right - pr.right);
              if (o > overPane) {
                overPane = o;
                worstRow = (el.textContent || "").trim().slice(0, 18);
              }
            }
          }
          // List rows: how wide the text column stayed and whether a title still
          // fits in it, plus whether the action cluster has dropped to its own line.
          const lrRows = [...pane.querySelectorAll(".list-row")];
          let lrMinBody = null;
          let lrMinBodyAct = null;
          let lrTitleClip = 0;
          let lrSubClip = 0;
          let lrActionsBelow = 0;
          for (const row of lrRows) {
            const body = row.querySelector(".lr-body");
            const act = row.querySelector(".lr-actions");
            if (body) {
              const bw = Math.round(body.getBoundingClientRect().width);
              if (lrMinBody === null || bw < lrMinBody) lrMinBody = bw;
              if (act && (lrMinBodyAct === null || bw < lrMinBodyAct)) lrMinBodyAct = bw;
            }
            for (const t of row.querySelectorAll(".lr-title")) {
              if (t.scrollWidth > t.clientWidth + 1) lrTitleClip++;
            }
            // The subtitle is where the row says which one it is — a path, a URL,
            // a command target. A single ellipsised line at a narrow pane cut all
            // three mid-path, so the reading is whether the box still scrolls
            // sideways (content lost off the right edge) rather than how tall it
            // grew: two wrapped lines are the fix, a horizontal cut is the defect.
            for (const s2 of row.querySelectorAll(".lr-sub")) {
              if (s2.scrollWidth > s2.clientWidth + 1) lrSubClip++;
            }
            if (body && act) {
              const bb = body.getBoundingClientRect();
              const ab = act.getBoundingClientRect();
              if (ab.top > bb.top + bb.height - 4) lrActionsBelow = 1;
            }
          }
          // Line discipline: a control that is one tap target (switch, kbd chip,
          // recorder, lone button) belongs on the label line even in a narrow
          // pane; only a cluster that needs the width (segmented row, preset
          // chips, slider, select) may take a line of its own. Before this was
          // read, every row in a narrow pane was two lines — 71 of 71 at 520px.
          let compactOff = "";
          let clusterInline = "";
          for (const row of rows) {
            const main = row.querySelector(".row-main");
            const ctl = row.querySelector(".row-ctl");
            const first = ctl && ctl.firstElementChild;
            if (!main || !first) continue;
            const cls = String(first.className).split(" ")[0];
            // Overlap, not equal tops: the control is vertically centred against a
            // label + description pair, so equal tops would call a correct inline
            // row stacked by 8px.
            const mb2 = main.getBoundingClientRect();
            const cb2 = ctl.getBoundingClientRect();
            const same = cb2.top < mb2.bottom - 4 && cb2.bottom > mb2.top + 4;
            const label = (row.querySelector(".row-label") || {}).textContent || "";
            const compactWide = cls === "switch" || cls === "hint" || cls === "btn";
            const compactNarrow = cls === "hk";
            const cluster = cls === "seg" || cls === "slider" || cls === "select" || cls === "hk-presets";
            if ((compactWide || (compactNarrow && w >= 400)) && !same && !compactOff) compactOff = label.trim().slice(0, 14);
            if (cluster && same && !clusterInline) clusterInline = label.trim().slice(0, 14);
          }
          const lr = { lrRows: lrRows.length, lrMinBody, lrMinBodyAct, lrTitleClip, lrSubClip, lrActionsBelow };
          out.push({
            w,
            paneW: Math.round(pr.width),
            rows: rows.length,
            minLabel,
            over,
            overPane,
            worstRow,
            scrollOver: pane.scrollWidth - pane.clientWidth,
            compactOff,
            clusterInline,
            ...lr,
          });
        }
        pane.style.width = prev;
        return JSON.stringify(out);
      })()`);
      for (const s of JSON.parse(res || '[]')) {
        // 96 is not the floor the stylesheet keeps (it keeps 168); this is the
        // reading below which a label is no longer a label, so the gate fires on
        // the family rather than on our own number.
        // List rows answer a narrow pane differently: the title keeps ellipsis, so
        // the reading that matters is whether the text column was still paid for.
        // Under a 390px pane the action cluster drops below the text and the column
        // is `pane - 100` (252 at 352); above it the cluster stays inline, which the
        // same reading has to keep from drifting.
        const lrBad =
          s.lrTitleClip > 0 ||
          (s.w <= 390 && s.lrSubClip > 0) ||
          (s.lrMinBodyAct !== null && s.lrMinBodyAct < (s.w <= 390 ? 240 : 150)) ||
          (s.lrMinBody !== null && s.lrMinBody < 150) ||
          (s.w > 390 && s.lrActionsBelow === 1);
        if (
          (s.minLabel !== null && s.minLabel < 96) ||
          s.over > 1 ||
          s.overPane > 1 ||
          s.scrollOver > 1 ||
          s.compactOff ||
          s.clusterInline ||
          lrBad
        ) {
          worst.push({ pane: name, ...s });
        }
      }
    }
    await clickNav("常规");
    await sleep(240);
    ROWS_PROBE.panes = names.length;
    ROWS_PROBE.worst = worst;
  },
  // A delete has to leave the window saying what went and how to get it back.
  // Two commands are added and the second one deleted, so the shot shows a row
  // gone with the strip naming it — the sonner-style toast that used to say
  // "已保存" told nobody anything.
  "settings-undo": async () => {
    await clickNav("自定义命令");
    for (let i = 0; i < 2; i++) {
      await clickAddCommand();
      await fillEditorValue("目标", NEW_CMD_TARGET);
      await clickEditorSave();
      await sleep(320);
    }
    await evaluate(`(() => {
      const rows = [...document.querySelectorAll(".sb-pane .list-row")];
      const last = rows[rows.length - 1];
      last?.querySelector('.btn[data-variant="danger"]')?.click();
      return rows.length;
    })()`);
    await sleep(420);
  },
};

const stateArg = args.find((a) => STATES[a] || SETTINGS_STATES[a]);const isSettingsState = (label) => Object.prototype.hasOwnProperty.call(SETTINGS_STATES, label);
// `--settings-only` runs the whole settings suite and none of the launcher
// states: the settings window has enough sentences to keep true on its own.
const SETTINGS_ONLY = args.includes("--settings-only");
const STATES_TO_RUN = SETTINGS_ONLY ? [] : stateArg && !isSettingsState(stateArg) ? [stateArg] : [];
const SETTINGS_TO_RUN = SETTINGS_ONLY ? Object.keys(SETTINGS_STATES) : stateArg ? (isSettingsState(stateArg) ? [stateArg] : []) : Object.keys(SETTINGS_STATES);

await send("Page.enable");
await send("Runtime.enable");

const report = [];
let bad = 0;

for (const [w, h] of VIEWPORTS) {
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: mockSource });
  for (const label of STATES_TO_RUN) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: false });
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/index.html` });
    await sleep(900);
    // The card is parked at opacity 0 until the backend emits "show"; without
    // this every capture is a blank white rectangle.
    await evaluate(`(() => { document.querySelector(".shell")?.setAttribute("data-enter", "false"); return 1; })()`);
    await sleep(420);
    await STATES[label]();
    const measure = await evaluate(MEASURE);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const buf = Buffer.from(data, "base64");
    const file = path.join(OUT, `${label}-${w}x${h}${TAG ? "-" + TAG : ""}.png`);
    writeFileSync(file, buf);
    const over = measure.foot ? measure.foot.scrollOver : 0;
    const keysOver = measure.headKeys ? measure.headKeys.over : 0;
    // Scrolled to the end, the last row must keep its own 20px of clearance;
    // anything less means the fade is painted across live text.
    const squeezed = label === "search-end" && measure.list ? (measure.list.atEnd && measure.list.gap >= 16 ? 0 : 1) : 0;
    // The running update must be visible without a click: panel present, card
    // open, strip naming the transfer, no ✕ (it would hide the progress) and
    // the bar at the share the numbers say.
    const upd = measure.update;
    // The share painted must be the share the numbers say: 1,617,700 / 3,851,664.
    const share = upd.fill && upd.fill.barW > 0 ? upd.fill.w / upd.fill.barW : 0;
    const updBroken =
      label !== "update"
        ? 0
        : !upd.panel || !upd.bodyShown || upd.closeShown || !/正在下载更新/.test(upd.bar ?? "") ||
            Math.abs(share - 1617700 / 3851664) > 0.03
          ? 1
          : 0;
    // Ten ↓ on a 14-entry history: the eleventh entry has to be the selected one
    // and it has to sit inside the scroll port; the row sliced under the head
    // has to be faded rather than cut dead. At 620 wide every optional hint is
    // dropped on purpose, so Del/P are only required where the row can hold them.
    const clipGeom = measure.clip && measure.clip.sel === 10 && measure.clip.fully === 1 ? 1 : 0;
    const clipFade =
      measure.edges && measure.edges.topCut > 0 ? (/^none$/.test(measure.edges.topMask) ? 0 : 1) : 1;
    const footText = (measure.foot?.kids ?? []).map((k) => k.t).join(" ");
    const clipHints =
      w < 700
        ? 1
        : label === "clipboard"
          ? /删除/.test(footText) && /固定/.test(footText)
            ? 1
            : 0
          : label === "windows"
            ? /最小化/.test(footText) && /操作/.test(footText)
              ? 1
              : 0
            : 1;
    const clipBroken =
      label !== "clipboard" && label !== "windows" ? 0 : clipGeom && clipFade && clipHints ? 0 : 1;
    // The installed-app panel owns PageUp/PageDown and Home/End, and 1.6.8 said
    // so only in the panel head. A narrow window dropped the cluster whole, so
    // the keys a 200-row list most needs were advertised exactly where the list
    // is longest and the head shortest. Present at every width, and never past
    // the head's own right edge.
    const appsKeys = label !== "apps" ? 0 : !measure.headKeys || measure.headKeys.over > 0 ? 1 : 0;
    if (over > 0 || keysOver > 0 || squeezed > 0 || updBroken > 0 || clipBroken > 0 || appsKeys > 0) bad++;
    report.push({ state: label, viewport: [w, h], measure, shot: { file, bytes: buf.length }, overflow: { foot: over, headKeys: keysOver, endClear: squeezed, update: updBroken, clip: clipBroken, appsKeys } });
    if (ZOOM && measure.foot) {
      // Chips and hint text are 10-12px; at the card's own scale a clipped glyph
      // is invisible, so the footer also gets a 3x clip for close inspection.
      const f = measure.foot;
      const clip = { x: 0, y: f.y, width: f.r, height: f.h, scale: 3 };
      const z = await send("Page.captureScreenshot", { format: "png", clip });
      const zf = path.join(OUT, `${label}-${w}x${h}-foot.png`);
      writeFileSync(zf, Buffer.from(z.data, "base64"));
      report[report.length - 1].zoom = zf;
    }
  }
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
}

// ---- settings window ----
// Same mock, second entry. Each shot is here to keep one sentence honest: a
// settled index reads 索引就绪 with the real count, a walk announced only by
// `index://progress` is visible on the page that never started it, and a
// refused chord stays on its row instead of vanishing with a toast.
for (const [w, h] of SETTINGS_VIEWPORTS) {
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: mockSource });
  for (const label of SETTINGS_TO_RUN) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: false });
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/settings.html` });
    await sleep(900);
    await SETTINGS_STATES[label]();
    const measure = await evaluate(MEASURE);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const buf = Buffer.from(data, "base64");
    const file = path.join(OUT, `${label}-${w}x${h}${TAG ? "-" + TAG : ""}.png`);
    writeFileSync(file, buf);
    const s = measure.sindex;
    const r = measure.rail;
    const footText = (measure.foot?.kids ?? []).map((k) => k.t).join(" ");
    let undoOk = 1;
    let rowsOk = 1;
    let searchOk = 1;
    if (label === "settings-rows-narrow") {
      const worst = ROWS_PROBE.worst ?? [];
      rowsOk = ROWS_PROBE.panes === 14 && worst.length === 0 ? 1 : 0;
      if (!rowsOk) {
        console.log(`   rows debug panes=${ROWS_PROBE.panes} bad=${worst.length}`);
        for (const x of worst.slice(0, 8))
          console.log(
            `     ${x.pane} paneW=${x.paneW} minLabel=${x.minLabel} over=${x.over} overPane=${x.overPane} scrollOver=${x.scrollOver} lrBody=${x.lrMinBody} lrBodyAct=${x.lrMinBodyAct} lrClip=${x.lrTitleClip} lrBelow=${x.lrActionsBelow} lrRows=${x.lrRows} compactOff=${x.compactOff} clusterInline=${x.clusterInline} "${x.worstRow}"`,
          );
      }
    }
    if (label === "settings-command-new") {
      // The editor has to be the only thing that appeared: no row joined the
      // list, 保存 is shut, and the reason stands beside it.
      const rows = await evaluate(`document.querySelectorAll(".sb-pane .list-row").length`);
      const editor = await evaluate(`!!document.querySelector(".sb-pane .lr-edit")`);
      const saveShut = await evaluate(`(() => {
        const b = [...document.querySelectorAll(".sb-pane .lr-edit button")].find((el) => el.textContent.trim() === "保存");
        return b ? b.disabled : null;
      })()`);
      const why = await evaluate(`(() => {
        const el = document.querySelector(".sb-pane .lr-edit .lr-note");
        return el ? el.innerText.trim() : "";
      })()`);
      undoOk = editor && saveShut === true && /请填写目标/.test(why) && rows === 0 ? 1 : 0;
      if (!undoOk)
        console.log(`   new-command debug editor=${editor} saveDisabled=${saveShut} why="${why}" rows=${rows}`);
    }
    if (label === "settings-command-edited") {
      // The strip has to say 已修改, name the command, and Ctrl+Z has to bring
      // the previous target back — the row is the editable object here.
      const stripText = await evaluate(`(() => {
        const el = document.querySelector(".sb-footer .undo");
        return el ? el.innerText.replace(/\\s+/g, " ").trim() : "";
      })()`);
      const strip =
        /已修改/.test(stripText) && /新命令/.test(stripText) && /撤销/.test(stripText) && /Ctrl\+Z/.test(stripText);
      const edited = await evaluate(`(() => {
        const el = document.querySelector(".sb-pane .list-row .lr-sub");
        return el ? el.innerText.trim() : "";
      })()`);
      const z = { key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 2 };
      await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...z, text: "z" });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...z });
      await sleep(420);
      const restored = await evaluate(`(() => {
        const el = document.querySelector(".sb-pane .list-row .lr-sub");
        return el ? el.innerText.trim() : "";
      })()`);
      const ok =
        strip && /\.bak/.test(edited) && !/\.bak/.test(restored) && /notepad\.exe/.test(restored);
      undoOk = ok ? 1 : 0;
      if (!undoOk)
        console.log(
          `   edited debug strip="${stripText}" edited="${edited}" restored="${restored}"`,
        );
    }
    if (label === "settings-draft-kept") {
      // Editor still mounted, value intact, no row written, rail dotted.
      const rows = await evaluate(`document.querySelectorAll(".sb-pane .list-row").length`);
      const value = await evaluate(`(() => {
        const inp = [...document.querySelectorAll(".sb-pane .lr-edit input")].find((i) => (i.placeholder || "").includes("目标"));
        return inp ? inp.value : "";
      })()`);
      const dot = await evaluate(`(() => {
        const it = [...document.querySelectorAll(".sb-nav-item")].find((el) => el.textContent.includes("自定义命令"));
        return it ? it.dataset.draft === "true" : null;
      })()`);
      // Mounted is not the same as seen: the draft sits after the whole list, so
      // coming back to a long list used to land it below the fold.
      const seen = await evaluate(`(() => {
        const el = document.querySelector(".sb-pane .lr-edit");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight };
      })()`);
      const inView = seen && seen.top >= 0 && seen.bottom <= seen.vh;
      undoOk = rows === 0 && value === NEW_CMD_TARGET && dot === true && inView ? 1 : 0;
      if (!undoOk)
        console.log(`   draft-kept debug rows=${rows} value="${value}" dot=${dot} seen=${JSON.stringify(seen)}`);
    }
    if (label === "settings-draft-dot") {
      // On 外观, the commands row still carries a dot that is actually painted.
      const dot = await evaluate(`(() => {
        const it = [...document.querySelectorAll(".sb-nav-item")].find((el) => el.textContent.includes("自定义命令"));
        if (!it) return null;
        const after = getComputedStyle(it, "::after");
        return { attr: it.dataset.draft === "true", w: after.width, content: after.content };
      })()`);
      undoOk = dot && dot.attr && dot.w === "6px" && /""/.test(dot.content) ? 1 : 0;
      if (!undoOk) console.log(`   draft-dot debug ${JSON.stringify(dot)}`);
    }
    if (label === "settings-scroll-kept") {
      const back = await evaluate(`Math.round(document.querySelector(".sb-content").scrollTop)`);
      const mark = SCROLL_PROBE.mark;
      // 索引 was never scrolled: it has to open at its own top. 外观 has to come
      // back exactly where it was left — and that place has to be a real offset,
      // otherwise the assertion passes on a page that never scrolls.
      undoOk = mark > 200 && SCROLL_PROBE.fresh === 0 && Math.abs(back - mark) <= 4 ? 1 : 0;
      if (!undoOk)
        console.log(`   scroll debug mark=${mark} fresh=${SCROLL_PROBE.fresh} back=${back}`);
    }
    if (label === "settings-command-filter") {
      // The row under the editor is replaced by the editor in the DOM, so the
      // three matches read as two `.list-row` plus one `.lr-edit`.
      const rows = await evaluate(`document.querySelectorAll(".sb-pane .list-row").length`);
      const count = FILTER_PROBE.matchCount;
      const edited = await evaluate(`!!document.querySelector(".sb-pane .lr-edit")`);
      // Three of nine carry notepad, six carry mspaint: the filter has to cut the
      // list to the three, and the count has to agree with it. The denominator is
      // whatever the profile holds — 9 here, more if the fixture shipped rows.
      // Measured while the editor was still shut: the shot leaves on the empty
      // state, so reading the DOM now would only say「0 行」and prove nothing.
      const m = /(\d+)\s*\/\s*(\d+)/.exec(count);
      const filtered =
        FILTER_PROBE.matched === 3 && m && m[1] === "3" && Number(m[2]) >= 9;
      // A row under the editor must not vanish when the query stops matching it:
      // every other row goes, the editor stays, and the empty note stays off.
      const kept =
        FILTER_PROBE.whileEditing === 0 &&
        FILTER_PROBE.editorWhileEditing === true &&
        FILTER_PROBE.emptyWhileEditing === false;
      // Zero hits has to hand back a way out: the button is in the empty state and
      // pressing it restores the full list with the count gone.
      const cleared =
        FILTER_PROBE.emptyHasButton === true &&
        FILTER_PROBE.clearedRows >= 9 &&
        FILTER_PROBE.clearedCount === "";
      undoOk = filtered && kept && cleared ? 1 : 0;
      if (!undoOk)
        console.log(
          `   filter debug before=${FILTER_PROBE.before} rows=${rows} count="${count}" edited=${edited} whileEditing=${FILTER_PROBE.whileEditing} editor=${FILTER_PROBE.editorWhileEditing} empty=${FILTER_PROBE.emptyWhileEditing} btn=${FILTER_PROBE.emptyHasButton} clearedRows=${FILTER_PROBE.clearedRows} clearedCount="${FILTER_PROBE.clearedCount}"`,
        );
    }
    if (label === "settings-apps-filter") {
      const appsOk =
        APPS_PROBE.tiles > 0 &&
        APPS_PROBE.emptyHasButton === true &&
        APPS_PROBE.clearedTiles === APPS_PROBE.tiles;
      undoOk = appsOk ? 1 : 0;
      if (!appsOk)
        console.log(
          `   apps filter debug tiles=${APPS_PROBE.tiles} btn=${APPS_PROBE.emptyHasButton} cleared=${APPS_PROBE.clearedTiles}`,
        );
    }
    if (label === "settings-apps-launch") {
      // The walk has to land on the tile the layout implies: ↓ one row, PageDown
      // one screenful (and on a row boundary), and that tile has to be visible
      // below the pinned letter. `afterRight === 1` alone passed a grid whose ↓
      // walked a single tile per press.
      let band = null;
      try {
        band = JSON.parse(APPS_LAUNCH_PROBE.tileBand);
      } catch {
        band = null;
      }
      const cols = APPS_LAUNCH_PROBE.cols;
      const stepOk =
        cols >= 2 &&
        APPS_LAUNCH_PROBE.afterDown === cols &&
        APPS_LAUNCH_PROBE.afterUp === 0 &&
        APPS_LAUNCH_PROBE.afterPgDn >= cols * 2 &&
        APPS_LAUNCH_PROBE.afterPgDn % cols === 0;
      const bandOk =
        band !== null &&
        band.top >= band.band &&
        band.bottom <= band.view;
      const launchOk =
        APPS_LAUNCH_PROBE.tiles > 0 &&
        APPS_LAUNCH_PROBE.allButtons === true &&
        // A single distinct height: no row stands taller than its neighbour.
        /^\d+$/.test(APPS_LAUNCH_PROBE.heights) &&
        APPS_LAUNCH_PROBE.tabStops === 1 &&
        /\.(exe|lnk)$/i.test(APPS_LAUNCH_PROBE.opened) &&
        APPS_LAUNCH_PROBE.note === "已启动" &&
        APPS_LAUNCH_PROBE.afterRight === 1 &&
        stepOk &&
        bandOk;
      undoOk = launchOk ? 1 : 0;
      if (!launchOk)
        console.log(
          `   apps launch debug tiles=${APPS_LAUNCH_PROBE.tiles} buttons=${APPS_LAUNCH_PROBE.allButtons} heights="${APPS_LAUNCH_PROBE.heights}" tabStops=${APPS_LAUNCH_PROBE.tabStops} opened="${APPS_LAUNCH_PROBE.opened}" note="${APPS_LAUNCH_PROBE.note}" afterRight=${APPS_LAUNCH_PROBE.afterRight} cols=${cols} down=${APPS_LAUNCH_PROBE.afterDown} up=${APPS_LAUNCH_PROBE.afterUp} pgdn=${APPS_LAUNCH_PROBE.afterPgDn} band=${APPS_LAUNCH_PROBE.tileBand}`,
        );
    }
    if (label === "settings-apps-groups") {
      // Letters walk forward (digits first, `#` last), every run holds at least one
      // tile, a filter recomputes the runs, and after 900px of scrolling the head of
      // the run being read is on the top edge with no tile left above it.
      const rank = (h) => (h === "#" ? 999 : h.charCodeAt(0));
      let groups = [];
      try {
        groups = JSON.parse(APPS_GROUPS_PROBE.groups);
      } catch {
        groups = [];
      }
      const heads = groups.map((g) => g.head).join("");
      const ordered = groups.every((g, i) => i === 0 || rank(groups[i - 1].head) < rank(g.head));
      const nonEmpty = groups.length > 0 && groups.every((g) => g.tiles > 0);
      let pin = null;
      try {
        pin = JSON.parse(APPS_GROUPS_PROBE.pin);
      } catch {
        pin = null;
      }
      // The head comes to rest against the pinned filter row, not on the bare edge:
      // its top sits at the row's bottom, and no tile hides between the two.
      const rowH = await evaluate(
        `Math.round(document.querySelector(".sb-pane .apps-toolbar")?.getBoundingClientRect().height ?? 0)`,
      );
      const pinnedOk =
        pin !== null &&
        pin.head !== "" &&
        pin.top >= rowH - 1 &&
        pin.top <= rowH + 6 &&
        pin.top + pin.h > rowH &&
        pin.letter > 0 &&
        pin.band === true &&
        APPS_GROUPS_PROBE.stable === 1;
      const groupsOk =
        APPS_GROUPS_PROBE.segs >= 5 &&
        heads === APPS_GROUPS_PROBE.letters &&
        ordered &&
        nonEmpty &&
        APPS_GROUPS_PROBE.afterFilterSegs >= 1 &&
        APPS_GROUPS_PROBE.afterFilterSegs < APPS_GROUPS_PROBE.segs &&
        pinnedOk;
      undoOk = groupsOk ? 1 : 0;
      if (!groupsOk)
        console.log(
          `   apps groups debug segs=${APPS_GROUPS_PROBE.segs} letters="${APPS_GROUPS_PROBE.letters}" heads="${heads}" ordered=${ordered} nonEmpty=${nonEmpty} filtered=${APPS_GROUPS_PROBE.afterFilterSegs} pin=${APPS_GROUPS_PROBE.pin} pin2=${APPS_GROUPS_PROBE.pin2} stable=${APPS_GROUPS_PROBE.stable}`,
        );
    }
    if (label === "settings-apps-jump") {
      // Every bucket offered exactly once and in bucket order, the value naming the
      // head on the top edge, a choice that lands that head on the edge with its
      // first tile on the arrows' cursor, and one arrow step of the same control
      // reaching the next bucket.
      let jump = null;
      let keyed = null;
      try {
        jump = JSON.parse(APPS_JUMP_PROBE.jump);
        keyed = JSON.parse(APPS_JUMP_PROBE.keyed);
      } catch {
        jump = null;
        keyed = null;
      }
      // A jump lands the head under the pinned row, the same line the head rests on
      // when it is reached by scrolling.
      const rowH = await evaluate(
        `Math.round(document.querySelector(".sb-pane .apps-toolbar")?.getBoundingClientRect().height ?? 0)`,
      );
      // A seam has to be reachable, nothing may be pinned there, and the readout
      // still has to name the bucket that has just gone over the edge — not the
      // first bucket, which is what the fallback used to say. The seam is gone now
      // (the run tail carries the bucket spacing, so the incoming head is already
      // at the edge when the outgoing one lets go), so the pass condition is that no
      // seam is left to land on: `gapAt` walking the whole wall is what fails if one
      // comes back, and the readout guard below only fires for a seam that reappears.
      const seamOk =
        APPS_JUMP_PROBE.seamAt < 0 ||
        (APPS_JUMP_PROBE.seamPinned === "" &&
          APPS_JUMP_PROBE.seamNeed !== "" &&
          APPS_JUMP_PROBE.seamValue === APPS_JUMP_PROBE.seamNeed);
      if (!seamOk)
        console.log(
          `   apps seam debug at=${APPS_JUMP_PROBE.seamAt} need="${APPS_JUMP_PROBE.seamNeed}" value="${APPS_JUMP_PROBE.seamValue}" pinned="${APPS_JUMP_PROBE.seamPinned}"`,
        );
      // No letter-less stretch anywhere on the wall: every two pixels past the first
      // head, the edge under the pinned row has to belong to some head.
      const gapOk = APPS_JUMP_PROBE.gapAt < 0;
      if (!gapOk)
        console.log(
          `   apps gap debug at=${APPS_JUMP_PROBE.gapAt} passed="${APPS_JUMP_PROBE.gapNeed}" firstEmpty=${APPS_JUMP_PROBE.gapSt}`,
        );
      const jumpOk =
        seamOk &&
        gapOk &&
        APPS_JUMP_PROBE.options >= 5 &&
        APPS_JUMP_PROBE.count === APPS_JUMP_PROBE.options &&
        APPS_JUMP_PROBE.letters === APPS_JUMP_PROBE.heads &&
        (APPS_JUMP_PROBE.note || "").length > 0 &&
        APPS_JUMP_PROBE.value === APPS_JUMP_PROBE.current &&
        jump !== null &&
        jump.picked.length === 1 &&
        jump.head === jump.picked &&
        jump.headTop >= rowH - 1 &&
        jump.headTop <= rowH + 6 &&
        jump.band === true &&
        jump.value === jump.picked &&
        jump.cursorAt === jump.firstOfRun &&
        jump.firstOfRun > 0 &&
        keyed !== null &&
        keyed.want !== "" &&
        keyed.value === keyed.want &&
        keyed.head === keyed.want &&
        keyed.cursorAt === keyed.firstOfRun &&
        keyed.focus === "select";
      undoOk = jumpOk ? 1 : 0;
      if (!jumpOk)
        console.log(
          `   apps jump debug options=${APPS_JUMP_PROBE.options} count=${APPS_JUMP_PROBE.count} letters="${APPS_JUMP_PROBE.letters}" heads="${APPS_JUMP_PROBE.heads}" note="${APPS_JUMP_PROBE.note}" value="${APPS_JUMP_PROBE.value}" current="${APPS_JUMP_PROBE.current}" gap=${APPS_JUMP_PROBE.gapAt}/${APPS_JUMP_PROBE.gapNeed} seam=${APPS_JUMP_PROBE.seamAt}/${APPS_JUMP_PROBE.seamNeed}->"${APPS_JUMP_PROBE.seamValue}" pinned="${APPS_JUMP_PROBE.seamPinned}" jump=${APPS_JUMP_PROBE.jump} keyed=${APPS_JUMP_PROBE.keyed}`,
        );
    }
    if (label === "settings-apps-wall") {
      // The floor is the only thing standing between `auto-fill` and a wall that
      // gets denser as the window gets wider, so it is checked as a width and not
      // as a CSS value: the tile, the name box inside it, the icon, and none of
      // the 237 names needing a second line at any of the three sizes.
      const wallOk =
        APPS_WALL_PROBE.tiles >= 20 &&
        APPS_WALL_PROBE.cols >= 2 &&
        APPS_WALL_PROBE.tileW >= 199 &&
        APPS_WALL_PROBE.room >= 130 &&
        APPS_WALL_PROBE.ico >= 32 &&
        APPS_WALL_PROBE.wrapped <= 4 &&
        APPS_WALL_PROBE.clipped <= 3 &&
        APPS_WALL_PROBE.over === 0 &&
        // The row is one line at every width, and the wall's first row sits inside
        // the work area instead of starting below its bottom edge. The height bound
        // is "one row of controls", not one skin's padding: Material sizes the row at
        // 26 + 2x10 = 46 and was failing a 40 borrowed from the other three, while a
        // wrapped row would show up as horizontal overflow (`tbOver`) first.
        APPS_WALL_PROBE.tbH <= 52 &&
        APPS_WALL_PROBE.tbOver <= 0 &&
        APPS_WALL_PROBE.firstFit === 1 &&
        // What a reader gets after one screen of scrolling: the filter row still at
        // the edge and in view, the letter band resting under it rather than behind
        // it, and a jump landing on that same line.
        APPS_WALL_PROBE.stickTop >= -3 &&
        APPS_WALL_PROBE.stickTop <= 3 &&
        APPS_WALL_PROBE.stickBottom <= APPS_WALL_PROBE.bandTop + 1 &&
        APPS_WALL_PROBE.bandGap >= 0 &&
        APPS_WALL_PROBE.bandGap <= 6 &&
        // The pinned band is its letter, not the scroller's padding carried along:
        // a head that pads its own top pins 25px of opaque white under the row and
        // leaves the row beneath it as a strip of icon bottoms.
        APPS_WALL_PROBE.bandH >= 10 &&
        APPS_WALL_PROBE.bandH <= 22 &&
        // Filled with the card's own surface, not the page behind it: the page is a
        // step darker than every card in the dark themes, so a head on `--bg` drew a
        // stripe of another colour across the wall and only ever looked right in the
        // light ones, where the two happen to be the same white.
        APPS_WALL_PROBE.bandBg !== "" &&
        APPS_WALL_PROBE.bandBg === APPS_WALL_PROBE.cardBg &&
        APPS_WALL_PROBE.landGap >= -2 &&
        APPS_WALL_PROBE.landGap <= 6 &&
        // Asking the pane, not the window: a 440 lane keeps the label and drops the
        // count (a bare letter in a box stops reading as a jump), a 360 lane drops
        // the label too, and at 340 — just under the 352 the smallest window leaves —
        // only the field has room left to give, and the row still fits.
        APPS_WALL_PROBE.n440.over <= 0 &&
        APPS_WALL_PROBE.n440.count === "none" &&
        APPS_WALL_PROBE.n440.label !== "none" &&
        APPS_WALL_PROBE.n440.jumpIn === true &&
        APPS_WALL_PROBE.n360.over <= 0 &&
        APPS_WALL_PROBE.n360.label === "none" &&
        APPS_WALL_PROBE.n360.count === "none" &&
        APPS_WALL_PROBE.n360.jumpIn === true &&
        APPS_WALL_PROBE.n340.over <= 0 &&
        APPS_WALL_PROBE.n340.jumpIn === true;
      undoOk = wallOk ? 1 : 0;
      // Printed every run: these are the numbers the ledger quotes.
      console.log(
        `   apps wall tb=${APPS_WALL_PROBE.tbH} over=${APPS_WALL_PROBE.tbOver} fit=${APPS_WALL_PROBE.firstFit} stick=${APPS_WALL_PROBE.stickTop}/${APPS_WALL_PROBE.stickH} band=${APPS_WALL_PROBE.bandGap}/${APPS_WALL_PROBE.bandH} fill=${APPS_WALL_PROBE.bandBg}=${APPS_WALL_PROBE.cardBg} sc=${APPS_WALL_PROBE.scrollTop}/${APPS_WALL_PROBE.scrollMax} jump=${APPS_WALL_PROBE.jumpTo} land=${APPS_WALL_PROBE.landGap}`,
      );
      if (!wallOk) console.log(`   apps wall debug ${JSON.stringify(APPS_WALL_PROBE)}`);
    }
    if (label === "settings-undo") {
      // What the strip has to say: the name that went, the way back, and the key.
      const stripText = await evaluate(`(() => {
        const el = document.querySelector(".sb-footer .undo");
        return el ? el.innerText.replace(/\\\\s+/g, " ").trim() : "";
      })()`);
      const strip =
        /已删除/.test(stripText) && /新命令/.test(stripText) && /撤销/.test(stripText) && /Ctrl\+Z/.test(stripText);
      const rowsLeft = await evaluate(`document.querySelectorAll(".sb-pane .list-row").length`);
      // Then Ctrl+Z, on the same page, has to put the row back and clear the strip.
      const z = { key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 2 };
      await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...z, text: "z" });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...z });
      await sleep(420);
      const rowsBack = await evaluate(`document.querySelectorAll(".sb-pane .list-row").length`);
      const stripGone = await evaluate(`!document.querySelector(".sb-footer .undo")`);
      undoOk = strip && rowsLeft === 1 && rowsBack === 2 && stripGone ? 1 : 0;
      if (!undoOk)
        console.log(
          `   undo debug strip="${stripText}" rowsLeft=${rowsLeft} rowsBack=${rowsBack} stripGone=${stripGone}`,
        );
    }
    if (label === "settings-search") {
      // The row, not the page: the query named a row label on 快捷键, so the
      // page has to open there, the row has to be marked, and the field has to
      // be empty again (the query has done its job).
      const landed = JSON.parse(
        await evaluate(`JSON.stringify({
          page: (document.querySelector(".sb-nav-item[data-active='true']")?.textContent ?? "").trim(),
          flash: document.querySelectorAll('.row[data-flash="true"]').length,
          q: document.querySelector(".tb-q")?.value ?? "x",
          pop: document.querySelectorAll(".tb-pop").length,
          hitLabel: (document.querySelector(".sb-pane .row[data-flash='true'] .row-label")?.textContent ?? "").trim()
        })`),
      );
      searchOk = landed.page === "快捷键" && landed.flash === 1 && landed.hitLabel === "双击 Ctrl" && landed.q === "" && landed.pop === 0 ? 1 : 0;
      if (!searchOk) console.log(`   search debug ${JSON.stringify(landed)}`);
    }
    const pane =
      label === "settings-open" || label === "settings-keyboard"
        ? /常规|快捷键/.test(s.pane ?? "")
          ? 0
          : 1
        : label === "settings-search"
          ? /快捷键/.test(s.pane ?? "")
            ? 0
            : 1
        : label === "settings-index"
          ? /索引就绪/.test(s.text ?? "") && /674,279/.test(s.text ?? "")
            ? 0
            : 1
          : label === "settings-index-scan"
            ? /正在索引/.test(s.text ?? "") && !s.idle && s.progress
              ? 0
              : 1
            : label === "settings-undo" ||
                label === "settings-command-new" ||
                label === "settings-command-edited" ||
                label === "settings-command-filter" ||
                label === "settings-draft-kept"
              ? /自定义命令/.test(s.pane ?? "")
                ? 0
                : 1
              : label === "settings-draft-dot"
                ? /外观/.test(s.pane ?? "")
                  ? 0
                  : 1
                : label === "settings-apps-filter" ||
                    label === "settings-apps-launch" ||
                    label === "settings-apps-jump" ||
                    label === "settings-apps-wall" ||
                    label === "settings-apps-groups"
                  ? /应用/.test(s.pane ?? "")
                    ? 0
                    : 1
                  : label === "settings-rows-narrow"
                    // The walk ends back on 常规, the page the shot shows.
                    ? /常规/.test(s.pane ?? "")
                      ? 0
                      : 1
                    : label === "settings-scroll-kept"
                  ? /外观/.test(s.pane ?? "")
                    ? 0
                    : 1
                  : s.warn === 1 && /已被其他程序占用/.test(s.warnText ?? "") && /Ctrl\+Alt\+K/.test(s.warnText ?? "")
                    ? 0
                    : 1;
    // The rail itself: 14 rows, the last group renamed away from the item it
    // contains, and an edge fade exactly when there is something past the edge.
    const railOk = r && r.items === 14 && r.groups[r.groups.length - 1] === "信息";
    const fadeOk = r ? (r.over > 1 ? (r.edgeBottom && r.mask !== "none" ? 1 : 0) : r.edgeBottom || r.mask !== "none" ? 0 : 1) : 0;
    // Keyboard entry: the rail owns focus at open, and ↓ moves the page.
    const focusOk =
      label === "settings-open"
        ? r.focusLabel === "常规" && r.activeLabel === "常规"
          ? 1
          : 0
        : label === "settings-keyboard"
          ? r.focusLabel === "快捷键" && r.activeLabel === "快捷键" && /快捷键/.test(s.pane ?? "")
            ? 1
            : 0
          : 1;
    const broken = pane || (railOk ? 0 : 1) || (fadeOk ? 0 : 1) || (focusOk ? 0 : 1) || (undoOk ? 0 : 1) || (rowsOk ? 0 : 1) || (searchOk ? 0 : 1) ? 1 : 0;
    if (broken) bad++;
    report.push({ state: label, viewport: [w, h], measure, shot: { file, bytes: buf.length }, overflow: { settings: broken, pane, rail: railOk ? 0 : 1, fade: fadeOk ? 0 : 1, focus: focusOk ? 0 : 1, undo: undoOk, rows: rowsOk, search: searchOk } });
  }
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
}

edge.kill();
server.close();

writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
for (const r of report) {
  console.log(`\n== ${r.state} ${r.viewport.join("x")} -> ${path.basename(r.shot.file)} (${r.shot.bytes} B)`);
  if (r.measure.list) {
    const l = r.measure.list;
    console.log(`   list ${l.y}..${l.y + l.h} rows=${l.rowH}px scroll=${l.scrollTop}/${l.scrollH - l.clientH} atEnd=${l.atEnd} lastRowGap=${l.gap}`);
  }
  if (r.measure.hover) {
    const h = r.measure.hover;
    console.log(`   hover rows=${h.count}${h.count ? ` bg=${h.bg} on "${h.title}"` : ""}`);
  }
  if (r.measure.foot) {
    console.log(`   foot ${r.measure.foot.x}..${r.measure.foot.r} scrollOver=${r.overflow.foot}`);
    for (const k of r.measure.foot.kids) console.log(`     ${k.c}[${k.t}] ${k.x}..${k.r}`);
  }
  if (r.measure.clip) console.log(`   clip items=${r.measure.clip.count} sel=${r.measure.clip.sel} scrollTop=${r.measure.clip.scrollTop} fullyVisible=${r.measure.clip.fully} broken=${r.overflow.clip}`);
  if (r.measure.headKeys) console.log(`   headKeys "${r.measure.headKeys.t}" ${r.measure.headKeys.x}..${r.measure.headKeys.r} over=${r.overflow.headKeys}`);
  if (r.overflow.appsKeys) console.log(`   apps head keys broken=${r.overflow.appsKeys} (absent or past the head edge)`);
  if (r.measure.update?.panel) {
    const u = r.measure.update;
    console.log(
      `   update bar="${u.bar}" bodyOpen=${u.bodyShown} close=${u.closeShown} fill=${u.fill ? `${u.fill.pct} (${u.fill.w}/${u.fill.barW}px)` : "none"} num="${u.num}" broken=${r.overflow.update}`,
    );
  }
  if (r.overflow.settings !== undefined) {
    const s = r.measure.sindex;
    const rail = r.measure.rail;
    console.log(`   pane=${s.pane} status="${s.text}" bar=${s.progress} warn=${s.warn} "${s.warnText ?? ""}" broken=${r.overflow.settings}`);
    if (rail) {
      console.log(
        `   rail rows=${rail.items} over=${rail.over} edge=${rail.edgeTop ? "top" : ""}${rail.edgeBottom ? "+bottom" : ""} mask=${rail.mask === "none" ? "none" : "set"} focus="${rail.focusLabel}" active="${rail.activeLabel}" groups=${rail.groups.join("/")}`,
      );
    }
    console.log(`   checks pane=${r.overflow.pane} rail=${r.overflow.rail} fade=${r.overflow.fade} focus=${r.overflow.focus} undo=${r.overflow.undo} rows=${r.overflow.rows} search=${r.overflow.search}`);
  }
}
console.log(`\nwritten ${OUT}`);
process.exit(bad ? 1 : 0);
