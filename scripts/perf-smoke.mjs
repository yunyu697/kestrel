// 性能冒烟：量「双击 Ctrl 之后到结果上屏」这一条链上的四段。
//
//   node scripts/perf-smoke.mjs <exe> [--settle ms] [--burst] [--json]
//
// 四段口径（同一台机器、同一个索引、串行跑）：
//   1. 可输入：进程启动 → 页面 readyState=complete 且输入框存在且窗口可见
//   2. 键入：真实按键（CDP Input.insertText）→ 列表首次 DOM 变更 / 画完（两帧）
//   3. 后端：页脚「N 条结果 · X ms」里的 X，就是 Rust 侧这次搜索的耗时
//   4. 滚动：列表滚 40 步，记录每帧间隔的最大值与 p95，以及长任务数
//
// 5. `--burst` 追加连打测试：以 40 ms 间隔把一个词逐字打进输入框，再从
//    %LOCALAPPDATA%\Kestrel\qs.log 里读这一轮的后端日志，报告「被取代的扫描」
//   与最慢一次。这一项量的不是单次快慢，而是并发时谁在等谁。
//
// 为什么固化成脚本：这套读数是 release notes 的数字来源，之前每次都要现写
// 探针、每次口径略有不同（1.7.33 那一组就记了没回头量）。口径写进代码，
// 换版本只换 exe。
import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const argv = process.argv.slice(2);
const exe = argv.find((a) => !a.startsWith("--"));
const asJson = argv.includes("--json");
const burst = argv.includes("--burst");
const settleArg = argv.indexOf("--settle");
const settle = settleArg > 0 ? Number(argv[settleArg + 1]) : 2500;
const PORT = 9223;

if (!exe) {
  console.error("用法：node scripts/perf-smoke.mjs <exe> [--settle ms] [--burst] [--json]");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const logPath = join(process.env.LOCALAPPDATA || "", "Kestrel", "qs.log");
const logSize = () => {
  try {
    return readFileSync(logPath).length;
  } catch {
    return 0;
  }
};
const logSince = (offset) => {
  try {
    const buf = readFileSync(logPath);
    return buf.subarray(Math.min(offset, buf.length)).toString("utf8");
  } catch {
    return "";
  }
};

const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` };
const t0 = performance.now();
const child = spawn(exe, [], { env, detached: true, stdio: "ignore" });
child.unref();

let target = null;
for (let i = 0; i < 200; i++) {
  await sleep(50);
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    target = list.find((t) => t.type === "page" && !/settings/i.test(t.url));
    if (target) break;
  } catch {}
}
if (!target) {
  console.error("CDP 没起来：确认没有别的 Kestrel 实例占着 9223");
  process.exit(1);
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const call = (method, params) =>
  new Promise((resolve, reject) => {
    const my = ++id;
    const onMsg = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id !== my) return;
      ws.removeEventListener("message", onMsg);
      m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    };
    ws.addEventListener("message", onMsg);
    ws.send(JSON.stringify({ id: my, method, params }));
  });
const evaluate = async (expression) => {
  const res = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails).slice(0, 600));
  return res.result.value;
};

// 1) 可输入
let readyAt = null;
for (let i = 0; i < 300; i++) {
  const ok = await evaluate(
    `(() => { const i = document.querySelector('input'); return document.readyState === 'complete' && !!i && document.visibilityState === 'visible'; })()`,
  ).catch(() => false);
  if (ok) {
    readyAt = performance.now();
    break;
  }
  await sleep(20);
}
if (!readyAt) {
  console.error("一直没到可输入");
  process.exit(1);
}
const inputReadyMs = Math.round(readyAt - t0);

await sleep(settle);

// 键入用真实按键，而不是改 el.value：程序化改值会被 React 的 value 跟踪吃掉，
// 量出来的 0 ms 是假的。
const clearInput = () =>
  evaluate(`(() => {
    const el = document.querySelector('input');
    el.focus();
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return 1;
  })()`);

const watchList = () =>
  evaluate(`(() => {
    const host = document.querySelector('.list');
    window.__p = { t0: performance.now(), first: null };
    const mo = new MutationObserver(() => {
      if (window.__p.first === null) window.__p.first = performance.now();
    });
    mo.observe(host, { childList: true, subtree: true, characterData: true });
    window.__p.mo = mo;
    return 1;
  })()`);

const readList = () =>
  evaluate(`(async () => {
    const f = () => new Promise((r) => requestAnimationFrame(r));
    await f(); await f();
    const p = window.__p;
    p.mo.disconnect();
    const rows = document.querySelectorAll('.list .row');
    const stat = document.querySelector('.stat');
    const text = stat ? stat.textContent.trim() : '';
    const m = text.match(/(\\d[\\d,.]*)\\s*ms/);
    return {
      firstMs: p.first === null ? null : Math.round((p.first - p.t0) * 10) / 10,
      paintMs: Math.round((performance.now() - p.t0) * 10) / 10,
      backendMs: m ? Number(m[1].replace(/,/g, '')) : null,
      rows: rows.length,
      stat: text,
    };
  })()`);

const measure = async (query) => {
  await clearInput();
  await sleep(140);
  await watchList();
  await call("Input.insertText", { text: query });
  return { query, ...(await readList()) };
};

const queries = ["a", "co", "doc", "readme", "conf", "kestr", "png", "win", "app", "set"];
const runs = [];
for (const q of queries) runs.push(await measure(q));

const median = (xs) => {
  const s = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
const p95 = (xs) => {
  const s = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] : null;
};

// 4) 滚动帧
await clearInput();
await sleep(200);
const scroll = await evaluate(`(async () => {
  const f = () => new Promise((r) => requestAnimationFrame(r));
  const host = document.querySelector('.list-wrap') || document.querySelector('.list');
  if (!host) return { err: 'no list' };
  const deltas = [];
  const long = [];
  const po = new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push(Math.round(e.duration))));
  try { po.observe({ entryTypes: ['longtask'] }); } catch {}
  let last = performance.now();
  let scrolled = 0;
  for (let i = 0; i < 40; i++) {
    host.scrollTop = Math.min(host.scrollHeight, host.scrollTop + 120);
    scrolled = host.scrollTop;
    await f();
    const now = performance.now();
    deltas.push(now - last);
    last = now;
  }
  po.disconnect();
  const s = [...deltas].sort((a, b) => a - b);
  return {
    frames: deltas.length,
    maxMs: Math.round(s[s.length - 1] * 10) / 10,
    p95Ms: Math.round(s[Math.floor(s.length * 0.95)] * 10) / 10,
    scrolled,
    longTasks: long.length,
  };
})()`);

// 5) 连打：40 ms 一个字，读后端日志
let burstResult = null;
if (burst) {
  await evaluate(`(() => { const el = document.querySelector('input'); el.focus(); return 1; })()`);
  await clearInput();
  await sleep(200);
  const offset = logSize();
  for (const ch of "chrome") {
    await call("Input.insertText", { text: ch });
    await sleep(40);
  }
  await sleep(700);
  const chunk = logSince(offset);
  // 日志是一行一件事，逐行读比一条正则从整块里捞稳得多：
  //   … search: slow "ch" settings=… scan=143.3 total=144.0ms …
  //   … search: aborted "chro" after 86.5ms
  const scans = [];
  const aborts = [];
  for (const line of chunk.split(/\r?\n/)) {
    const m = /search: (first|slow) "(.*)" settings=.*?scan=([\d.]+) total=([\d.]+)ms/.exec(line);
    if (m) {
      scans.push({ kind: m[1], query: m[2], scanMs: Number(m[3]), totalMs: Number(m[4]) });
      continue;
    }
    const a = /search: aborted "(.*)" after ([\d.]+)ms/.exec(line);
    if (a) aborts.push({ query: a[1], ms: Number(a[2]) });
  }
  burstResult = {
    scans,
    logged: scans.length,
    aborted: aborts.length,
    slowest: scans.reduce((a, s) => Math.max(a, s.totalMs), 0),
    abortMs: aborts.map((a) => a.ms),
  };
}

const report = {
  exe,
  inputReadyMs,
  queries: runs,
  typedP50Ms: median(runs.map((r) => r.firstMs)),
  typedP95Ms: p95(runs.map((r) => r.firstMs)),
  paintP50Ms: median(runs.map((r) => r.paintMs)),
  backendP50Ms: median(runs.map((r) => r.backendMs)),
  backendP95Ms: p95(runs.map((r) => r.backendMs)),
  scroll,
  burst: burstResult,
};

if (asJson) {
  console.log(JSON.stringify(report, null, 1));
} else {
  const ms = (v) => (v === null ? "—" : `${v} ms`);
  console.log(`exe            ${exe}`);
  console.log(`可输入          ${ms(report.inputReadyMs)}`);
  console.log(`键入→首行换     ${ms(report.typedP50Ms)} (p50) / ${ms(report.typedP95Ms)} (p95)`);
  console.log(`键入→画完       ${ms(report.paintP50Ms)} (p50)`);
  console.log(`后端搜索        ${ms(report.backendP50Ms)} (p50) / ${ms(report.backendP95Ms)} (p95)`);
  console.log(`滚动帧          max ${scroll.maxMs} ms / p95 ${scroll.p95Ms} ms / 长任务 ${scroll.longTasks}`);
  if (burstResult) {
    console.log(`连打 chrome     记进日志的慢扫描 ${burstResult.logged} 次 / 放弃 ${burstResult.aborted} 次`);
    console.log(`              最慢一次 ${burstResult.slowest.toFixed(1)} ms`);
    if (burstResult.abortMs.length) console.log(`              放弃时已跑 ${burstResult.abortMs.map((x) => x.toFixed(1)).join(", ")} ms`);
  }
}

ws.close();
try {
  process.kill(-child.pid);
} catch {
  spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
}
