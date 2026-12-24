// DPP design audit adapter for Kestrel (Quick Switch surface).
//
// Design side: docs/design/style-preview.html, one skin at a time via
//   document.documentElement.dataset.style, measured inside `.qsbox`.
// App side: built dist, headless, one boot per skin (theme.ts writes the
//   corner radius at start-up, so a page reload per skin is required),
//   measured inside `.card`.
//
// Usage:
//   node e2e/design-audit.mjs            # judge, write audit.json/audit.md
//   node e2e/design-audit.mjs --baseline # dump design values only
//   node e2e/design-audit.mjs --fixture  # force the committed settings snapshot
//                                        # (exercises the CI branch on a dev box;
//                                        #  writes audit.fixture.* so it cannot
//                                        #  overwrite the real-profile run)
//
// Exit: 0 pass, 1 any mismatch, 2 config/browser/element failure.

import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const CONFIG = JSON.parse(readFileSync(path.join(ROOT, "design", "parity.config.json"), "utf8"));
const EDGE = process.env.DPP_EDGE || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const SKINS = ["fluent", "apple", "material", "ant"];
const HTTP_PORT = 5347;
const CDP_PORT = 9377;
const BASELINE_ONLY = process.argv.includes("--baseline");
const FORCE_FIXTURE = process.argv.includes("--fixture");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

// Two static roots: the design HTML needs the repo, the built app needs dist at
// "/" (vite emits absolute /assets/... URLs).
const makeServer = (rootDir) =>
  http.createServer(async (req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p === "/") p = "/index.html";
    const f = path.join(rootDir, p);
    if (!existsSync(f) || !f.startsWith(rootDir)) return void res.writeHead(404).end("no");
    res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
    res.end(await readFile(f));
  });

const designServer = makeServer(ROOT);
const appServer = makeServer(DIST);
await new Promise((r) => designServer.listen(HTTP_PORT, "127.0.0.1", r));
await new Promise((r) => appServer.listen(HTTP_PORT + 1, "127.0.0.1", r));
const APP_PORT = HTTP_PORT + 1;

// Scratch browser profile lives in the system temp dir: Chromium fills it with
// component/cache folders worth tens of MB, none of which belongs in the repo.
const profile = path.join(os.tmpdir(), "kestrel-design-audit-profile");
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

const [VW, VH] = CONFIG.app.viewport;
await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: VW,
  height: VH,
  deviceScaleFactor: 1,
  mobile: false,
});

// One expression, both sides: rects relative to the root element.
const measureExpr = (rootSel, sel) => `
(() => {
  const root = document.querySelector(${JSON.stringify(rootSel)});
  if (!root) return { __missing: ${JSON.stringify(rootSel)} };
  const rr = root.getBoundingClientRect();
  const one = (sel) => {
    const el = sel === "__root__" || sel === "." ? root : root.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const c = getComputedStyle(el);
    return {
      x: +(r.left - rr.left).toFixed(1), y: +(r.top - rr.top).toFixed(1),
      w: +r.width.toFixed(1), h: +r.height.toFixed(1),
      radius: c.borderTopLeftRadius,
      font: c.fontSize, weight: c.fontWeight,
      bg: c.backgroundColor,
      pad: c.padding, gap: c.columnGap,
      border: c.borderBottomWidth === "0px" ? null : c.borderBottomWidth,
    };
  };
  const out = { __root: { w: +rr.width.toFixed(1), h: +rr.height.toFixed(1) } };
  for (const [k, s] of Object.entries(${JSON.stringify(sel)})) out[k] = one(s);
  return out;
})()
`;

// Real settings on a dev box keep the audit honest about the user's own toggles;
// on CI there is no app profile, so fall back to the committed default snapshot.
// `--fixture` skips the profile on purpose so the CI branch is exercised here too.
const settingsPath = path.join(process.env.APPDATA ?? "", "com.kestrel.launcher", "settings.json");
const fallbackSettingsPath = new URL("./fixtures/settings.ci.json", import.meta.url);
let baseSettings;
if (FORCE_FIXTURE) {
  baseSettings = JSON.parse(await readFile(fallbackSettingsPath, "utf8"));
} else {
  try {
    baseSettings = JSON.parse(await readFile(settingsPath, "utf8"));
  } catch {
    baseSettings = JSON.parse(await readFile(fallbackSettingsPath, "utf8"));
  }
}
baseSettings.theme = "light";
baseSettings.qsVisibleRows = 3;
const recents = ["D:\\Work\\Docs", "D:\\Work\\Downloads", "D:\\Work\\Design"];

const mockSource = (style) => `
(() => {
  const callbacks = new Map();
  let id = 1;
  const handlers = new Map();
  window.__QS = {
    fire(event, payload) { (handlers.get(event) || []).forEach((h) => h({ event, id: 0, payload })); },
    folder: "D:\\\\Work",
    kids: ${JSON.stringify(recents)},
  };
  const settings = ${JSON.stringify({ ...baseSettings, style })};
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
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
        case "qs_context": return { folder: window.__QS.folder, home: "C:\\\\Users\\\\Tyler Zhang", children: window.__QS.kids };
        case "search": return { hits: [], hint: null };
        case "index_status": return { state: "ready", count: 0, scanned: 0 };
        case "clipboard_list": return [];
        case "list_windows": return [];
        case "plugin:updater|check": return null;
        case "open_settings_window":
        case "hide_launcher":
        case "quick_switch_apply": return null;
        default: return null;
      }
    },
  };
})();
`;

const designSel = {};
const appSel = {};
for (const [k, v] of Object.entries(CONFIG.selectors)) {
  designSel[k] = v.design;
  appSel[k] = v.app;
}

const designRaw = {};
const appRaw = {};

for (const skin of SKINS) {
  // ---- design side ----
  await send("Page.navigate", {
    url: `http://127.0.0.1:${HTTP_PORT}/${CONFIG.design.dir}/${CONFIG.design.files[skin]}`,
  });
  await sleep(900);
  await evaluate(`document.documentElement.dataset.style = ${JSON.stringify(skin)};
    document.documentElement.dataset.theme = "light";
    window.scrollTo(0, 0);`);
  await sleep(350);
  designRaw[skin] = await evaluate(
    measureExpr(`section.qscase[data-s="${skin}"] ${CONFIG.design.root}`, designSel),
  );
}

if (!BASELINE_ONLY) {
  for (const skin of SKINS) {
    // The QS window height comes from Rust (chrome + rows), so the emulated
    // viewport is set to the design box height: that makes box.h a real check
    // that the CSS content still fits the height Rust budgets for it.
    await send("Emulation.setDeviceMetricsOverride", {
      width: VW,
      height: designRaw[skin].__root?.h ?? VH,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", {
      source: mockSource(skin),
    });
    await send("Page.navigate", { url: `http://127.0.0.1:${APP_PORT}/index.html` });
    await sleep(1800);
    await evaluate(`window.__QS.fire("quickswitch://show", ${JSON.stringify(recents)})`);
    await sleep(600);
    appRaw[skin] = await evaluate(
      measureExpr(CONFIG.app.root, appSel),
    );
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
}

edge.kill();
designServer.close(); appServer.close();

const outDir = path.join(ROOT, "design", "render-audit");
const OUT_STEM = FORCE_FIXTURE ? "audit.fixture" : "audit";
mkdirSync(outDir, { recursive: true });

if (BASELINE_ONLY) {
  writeFileSync(path.join(outDir, "design-baseline.json"), JSON.stringify(designRaw, null, 2));
  console.log(JSON.stringify(designRaw, null, 2));
  process.exit(0);
}

// ---- compare ----
const geomTol = CONFIG.gate.geometryTolerancePx ?? 2;
const radiusTol = CONFIG.gate.radiusTolerancePx ?? 0.5;
const GEOM = [
  ["box", "w"], ["box", "h"], ["bar", "h"], ["group", "h"],
  ["row", "h"], ["row", "x"], ["row", "w"],
  ["foot", "h"], ["icon", "w"], ["icon", "h"],
];
const FONT = [["name", "font"], ["group", "font"], ["foot", "font"]];
const RADIUS = [["box", "radius"], ["row", "radius"]];
const COLOR = [["selected", "bg"]];

const hex = (s) => {
  // Chromium returns `color(srgb 0–1 …)` for color-mix() and `rgba()` for plain
  // values; reading only the rgba() form silently turned every mixed colour into
  // "unreadable" (project-pitfalls DT-63).
  const c = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/.exec(s);
  if (c) {
    return [c[1] * 255, c[2] * 255, c[3] * 255, c[4] === undefined ? 1 : +c[4]];
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
  const [r, g, b] = p;
  const a = p.length > 3 ? p[3] : 1;
  return [r, g, b, a];
};
const overWhite = (c) => (c ? c.slice(0, 3).map((v, i) => Math.round(v * c[3] + 255 * (1 - c[3]))) : null);

const rows = [];
const problems = [];

for (const skin of SKINS) {
  const d = designRaw[skin] || {};
  const a = appRaw[skin] || {};
  if (d.__missing || a.__missing) {
    problems.push({ skin, kind: "missing-root", design: d.__missing, app: a.__missing });
    continue;
  }
  for (const [el, field] of GEOM) {
    const dv = d[el]?.[field];
    const av = a[el]?.[field];
    if (dv == null || av == null) {
      problems.push({ skin, el, field, kind: "missing-value", design: dv, app: av });
      continue;
    }
    const diff = +(av - dv).toFixed(1);
    rows.push({ skin, el, field, design: dv, app: av, diff, tol: geomTol, ok: Math.abs(diff) <= geomTol });
  }
  for (const [el, field] of FONT) {
    const dv = parseFloat(d[el]?.[field]);
    const av = parseFloat(a[el]?.[field]);
    if (!Number.isFinite(dv) || !Number.isFinite(av)) {
      problems.push({ skin, el, field, kind: "missing-font" });
      continue;
    }
    const diff = +(av - dv).toFixed(2);
    rows.push({ skin, el, field, design: dv, app: av, diff, tol: 0.1, ok: Math.abs(diff) <= 0.1 });
  }
  for (const [el, field] of RADIUS) {
    const dv = parseFloat(d[el]?.[field]);
    const av = parseFloat(a[el]?.[field]);
    if (!Number.isFinite(dv) || !Number.isFinite(av)) {
      problems.push({ skin, el, field, kind: "missing-radius", design: d[el]?.[field], app: a[el]?.[field] });
      continue;
    }
    const diff = +(av - dv).toFixed(2);
    rows.push({ skin, el, field, design: dv, app: av, diff, tol: radiusTol, ok: Math.abs(diff) <= radiusTol });
  }
  for (const [el, field] of COLOR) {
    const dv = overWhite(hex(d[el]?.[field] ?? ""));
    const av = overWhite(hex(a[el]?.[field] ?? ""));
    if (!dv || !av) {
      problems.push({ skin, el, field, kind: "missing-color", design: d[el]?.[field], app: a[el]?.[field] });
      continue;
    }
    const diff = Math.max(...dv.map((v, i) => Math.abs(v - av[i])));
    rows.push({ skin, el, field, design: `rgb(${dv})`, app: `rgb(${av})`, diff, tol: 2, ok: diff <= 2 });
  }
}

const failed = rows.filter((r) => !r.ok);
const passed = rows.length - failed.length;
const ok = failed.length === 0 && problems.length === 0;

writeFileSync(
  path.join(outDir, `${OUT_STEM}.json`),
  JSON.stringify(
    {
      project: CONFIG.project,
      state: CONFIG.state,
      design: { dir: CONFIG.design.dir, viewport: CONFIG.design.viewport, files: CONFIG.design.files },
      app: { dist: CONFIG.app.dist, viewport: CONFIG.app.viewport, url: CONFIG.app.url },
      raw: { design: designRaw, app: appRaw },
      rows,
      problems,
      summary: { passed, total: rows.length, failed: failed.length, ok },
      generatedAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);

const badge = (x) => (x.ok ? "PASS" : "FAIL");
const md = [
  `# Kestrel · Quick Switch 渲染审计`,
  "",
  `- 结果：**${ok ? "通过" : "未通过"}** — ${passed}/${rows.length} 项通过，${failed.length} 项未达标，${problems.length} 项读不到`,
  `- 基准：\`${CONFIG.design.dir}\` × ${SKINS.join(" / ")}（设计视口 ${CONFIG.design.viewport.join("×")}；应用视口 ${CONFIG.app.viewport.join("×")}）`,
  `- 设置来源：${FORCE_FIXTURE ? "`--fixture` 强制用 \`e2e/fixtures/settings.ci.json\`（CI 分支）" : "本机设置存档，缺失时回落 `e2e/fixtures/settings.ci.json`"}`,
  `- 生成时间：${new Date().toISOString()}`,
  "",
  "| 皮肤 | 元素 | 项 | 应用值 | 设计值 | 差值 | 容差 | 结论 |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...rows.map(
    (r) => `| ${r.skin} | ${r.el} | ${r.field} | ${r.app} | ${r.design} | ${r.diff} | ${r.tol} | ${badge(r)} |`,
  ),
  "",
];
if (failed.length) {
  md.push("## 未达标项", "", ...failed.map((r) => `- ${r.skin} · ${r.el}.${r.field}：应用 ${r.app} vs 设计 ${r.design}（差 ${r.diff}，容差 ${r.tol}）`), "");
}
if (problems.length) {
  md.push("## 读不到的项", "", ...problems.map((p) => `- ${JSON.stringify(p)}`), "");
}
md.push("## 允许例外", "", "见 `design/DEVIATIONS.md`；未列入的差异一律按未达标处理。", "");
writeFileSync(path.join(outDir, `${OUT_STEM}.md`), md.join("\n"));

console.log(
  `design-audit${FORCE_FIXTURE ? " (fixture)" : ""}: ${passed}/${rows.length} pass, ${failed.length} failed, ${problems.length} unreadable`,
);
for (const r of failed.slice(0, 12)) console.log(`  FAIL ${r.skin} ${r.el}.${r.field} app=${r.app} design=${r.design} diff=${r.diff}`);
process.exit(ok ? 0 : failed.length ? 1 : 2);
