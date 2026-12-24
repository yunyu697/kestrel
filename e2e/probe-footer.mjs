// Footer overflow probe: boots the built launcher in headless Edge with a
// stubbed Tauri bridge, forces the "indexing" footer state seen in the bug
// report, and measures the footer row against its own border box.
//
// Usage: npm run test:footer   (builds dist first, needs Microsoft Edge)
//        node e2e/probe-footer.mjs   (against the dist already on disk)
// Exit: 0 when nothing overflows, 1 when a child crosses the footer's padding
// edge, 2 on config/browser failure.

import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const EDGE = process.env.DPP_EDGE || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 5351;
const CDP_PORT = 9381;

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

// Scratch browser profile lives in the system temp dir: Chromium fills it with
// component/cache folders worth tens of MB, none of which belongs in the repo.
const profile = path.join(os.tmpdir(), "kestrel-footer-probe-profile");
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
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result?.value;
};

const baseSettings = JSON.parse(
  await readFile(new URL("./fixtures/settings.ci.json", import.meta.url), "utf8"),
);
baseSettings.theme = "light";
baseSettings.language = "zh";

const hits = [
  { id: "sys:settings", kind: "command", title: "Windows 设置", subtitle: "打开系统设置", path: null, icon: null, score: 900, badge: "系统", meta: { glyph: "gear" } },
  { id: "sys:control", kind: "command", title: "控制面板", subtitle: "打开控制面板", path: null, icon: null, score: 899, badge: "系统", meta: { glyph: "sliders" } },
  { id: "sys:taskmgr", kind: "command", title: "任务管理器", subtitle: "打开任务管理器", path: null, icon: null, score: 898, badge: "系统", meta: { glyph: "activity" } },
  { id: "sys:terminal", kind: "command", title: "终端", subtitle: "打开 Windows 终端", path: null, icon: null, score: 897, badge: "系统", meta: { glyph: "terminal" } },
];

const mockSource = `
(() => {
  const callbacks = new Map();
  const handlers = new Map();
  let id = 1;
  const settings = ${JSON.stringify(baseSettings)};
  const hits = ${JSON.stringify(hits)};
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
        case "search": return { hits, tookMs: 12, totalMatched: hits.length, query: "win", hint: "正在建立索引，结果会逐步完整" };
        case "index_status": return { state: "scanning", count: 148214, scanned: 148214 };
        case "clipboard_list": return [];
        case "list_windows": return [];
        case "plugin:updater|check": return null;
        default: return null;
      }
    },
  };
})();
`;

const measure = `
(() => {
  const foot = document.querySelector(".foot");
  if (!foot) return { __missing: ".foot" };
  const cs = getComputedStyle(foot);
  const fr = foot.getBoundingClientRect();
  const padR = parseFloat(cs.paddingRight);
  const kids = [...foot.children].map((el) => {
    const r = el.getBoundingClientRect();
    const k = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      cls: typeof el.className === "string" ? el.className : "",
      text: (el.textContent || "").trim().slice(0, 28),
      x: +r.left.toFixed(1),
      w: +r.width.toFixed(1),
      right: +r.right.toFixed(1),
      font: k.fontSize,
    };
  });
  return {
    vw: document.documentElement.clientWidth,
    foot: {
      x: +fr.left.toFixed(1),
      w: +fr.width.toFixed(1),
      right: +fr.right.toFixed(1),
      h: +fr.height.toFixed(1),
      pad: cs.padding,
      gap: cs.columnGap,
      scrollW: foot.scrollWidth,
      clientW: foot.clientWidth,
    },
    padRight: padR,
    innerRight: +(fr.right - padR).toFixed(1),
    kids,
  };
})()
`;

// 1490/1192/993 are the scaled sizes reported by the user (200/125/150 % DPI);
// 780x540 is the shipped default window size, 745x503 the CSS size the user's
// screenshot actually corresponds to, and 620x460 the narrow layout.
const VIEWPORTS = [
  [1490, 1007],
  [1192, 806],
  [993, 671],
  [880, 560],
  [800, 520],
  [780, 540],
  [745, 503],
  [700, 470],
  [620, 460],
];

const results = [];
let bad = 0;

await send("Page.enable");
await send("Runtime.enable");

for (const [w, h] of VIEWPORTS) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: w,
    height: h,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: mockSource });
  await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/index.html` });
  await sleep(1500);
  // The footer only shows the hint after a search; type one.
  await evaluate(`(() => {
    const i = document.querySelector("input");
    if (!i) return false;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(i, "win");
    i.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`);
  await sleep(700);
  const m = await evaluate(measure);
  results.push({ viewport: [w, h], ...m });
  if (m.__missing) {
    bad++;
  } else {
    const over = m.kids.filter((k) => k.right > m.innerRight + 0.5);
    const tight = m.kids.filter((k) => k.right > m.foot.right - 1);
    if (over.length || tight.length || m.foot.scrollW > m.foot.clientW) bad++;
    results[results.length - 1].overflow = over.map((k) => `${k.cls || k.tag} right=${k.right}`);
    results[results.length - 1].tight = tight.map((k) => `${k.cls || k.tag} right=${k.right}`);
    results[results.length - 1].scrollOverflow = m.foot.scrollW - m.foot.clientW;
  }
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
}

edge.kill();
server.close();

const outFile = path.join(ROOT, ".tmp", "probe-footer.json");
writeFileSync(outFile, JSON.stringify(results, null, 2));
for (const r of results) {
  if (r.__missing) {
    console.log(`${r.viewport.join("x")}  MISSING ${r.__missing}`);
    continue;
  }
  const kids = r.kids.map((k) => `${k.cls || k.tag}[${k.text}]${k.x}..${k.right}`).join("  |  ");
  console.log(
    `${r.viewport.join("x")}  innerRight=${r.innerRight}  scrollOverflow=${r.scrollOverflow}` +
      `  overflowed=${JSON.stringify(r.overflow)}  tight=${JSON.stringify(r.tight)}`,
  );
  console.log(`    ${kids}`);
}
console.log(`written ${outFile}`);
process.exit(bad ? 1 : 0);