// A/B the two builds on one machine, one index, one query set.
//
// Every performance change in this repo is supposed to be backed by "the same
// query, same index, old build vs new build" — and doing that by hand means
// launching one exe, reading numbers out of the devtools console, killing it,
// repeating for the other, then wondering whether the index had finished
// loading either time. This script does that loop: it launches each build with
// remote debugging on, waits for `index_status` to reach `ready`, warms up, and
// reports the median of N runs per query side by side.
//
//   node scripts/bench-ab.mjs --a old.exe --b new.exe
//   node scripts/bench-ab.mjs --a a.exe --b b.exe --queries readme,doc,面板 --runs 7
//
// It refuses to run while a Kestrel is already open, because the launcher is
// single-instance: a second start would hand the query to the running copy and
// the numbers would belong to neither build.

import { spawn, spawnSync } from "node:child_process";
import { basename, resolve } from "node:path";
import { writeFileSync } from "node:fs";

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const exeA = opt("a");
const exeB = opt("b");
const port = Number(opt("port", "9222"));
const runs = Number(opt("runs", "5"));
const limit = Number(opt("limit", "60"));
const queries = opt("queries", "readme,doc,aaa,config,面板").split(",");
const readyTimeoutMs = Number(opt("ready-timeout", "60000"));

if (!exeA || !exeB) {
  console.error("用法: node scripts/bench-ab.mjs --a <旧.exe> --b <新.exe> [--queries a,b,c] [--runs 5]");
  process.exit(2);
}
if (runs < 3) {
  console.error("--runs 至少 3：两次一取中位数会骗人");
  process.exit(2);
}

const KESTREL_IMAGE = "kestrel.exe";

const runningInstances = () => {
  const out = spawnSync("tasklist", ["/FI", `IMAGENAME eq ${KESTREL_IMAGE}`, "/FO", "CSV", "/NH"], {
    encoding: "utf8",
  }).stdout;
  return out
    .split(/\r?\n/)
    .filter((l) => l.toLowerCase().includes(KESTREL_IMAGE))
    .map((l) => l.split('","')[1]?.replace(/"/g, ""))
    .filter(Boolean);
};

const already = runningInstances();
if (already.length) {
  console.error(`已有 ${already.length} 个 Kestrel 在运行（PID ${already.join(", ")}），先退出再跑。`);
  console.error("单实例会把查询转给正在运行的窗口，测出来的不是被测的那个 exe。");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const listPages = async () => {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/json/list`);
    return (await r.json()).filter((t) => t.type === "page");
  } catch {
    return [];
  }
};

const waitForPort = async (budgetMs) => {
  const deadline = Date.now() + budgetMs;
  while (Date.now() < deadline) {
    const pages = await listPages();
    if (pages.length) return pages;
    await sleep(250);
  }
  return [];
};

/** A tiny CDP client, enough for `Runtime.evaluate` round trips. */
const connect = async (pages) => {
  // The launcher window is the page that is not the settings window; both are
  // served from tauri.localhost, so the check has to be negative.
  const page =
    pages.find((p) => !/settings/i.test(p.url)) ?? pages[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = () => rej(new Error("CDP 连接失败"));
  });
  let id = 0;
  const call = (method, params) =>
    new Promise((resolveCall, rejectCall) => {
      const mine = ++id;
      const onMsg = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.id !== mine) return;
        ws.removeEventListener("message", onMsg);
        m.error ? rejectCall(new Error(JSON.stringify(m.error))) : resolveCall(m.result);
      };
      ws.addEventListener("message", onMsg);
      ws.send(JSON.stringify({ id: mine, method, params }));
    });
  const evaluate = async (expression) => {
    const res = await call("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails).slice(0, 600));
    return res.result.value;
  };
  return { evaluate, close: () => ws.close() };
};

const waitForIndex = async (evaluate, budgetMs) => {
  const deadline = Date.now() + budgetMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await evaluate("window.__TAURI_INTERNALS__.invoke('index_status')");
    if (last && last.state === "ready") return last;
    await sleep(200);
  }
  return last;
};

const measureOne = async (exe) => {
  const started = Date.now();
  const child = spawn(resolve(exe), [], {
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
    },
    detached: false,
    stdio: "ignore",
  });

  const pages = await waitForPort(readyTimeoutMs);
  if (!pages.length) {
    child.kill();
    throw new Error(`${basename(exe)} 没有打开调试端口 ${port}`);
  }

  const cdp = await connect(pages);
  const status = await waitForIndex(cdp.evaluate, readyTimeoutMs);
  if (!status || status.state !== "ready") {
    cdp.close();
    child.kill();
    throw new Error(`${basename(exe)} 的索引没到 ready：${JSON.stringify(status)}`);
  }

  // One throwaway pass: the first query pays for the lazily built matcher.
  await cdp.evaluate(
    `window.__TAURI_INTERNALS__.invoke('search',{query:${JSON.stringify(queries[0])},limit:${limit}})`,
  );

  const rows = [];
  for (const q of queries) {
    const samples = await cdp.evaluate(`(async () => {
      const times = [];
      const counts = [];
      for (let i = 0; i < ${runs}; i++) {
        const t0 = performance.now();
        const hits = await window.__TAURI_INTERNALS__.invoke('search', { query: ${JSON.stringify(q)}, limit: ${limit} });
        times.push(performance.now() - t0);
        counts.push(Array.isArray(hits) ? hits.length : -1);
      }
      return { times, done: counts.length };
    })()`);
    const times = samples.times.slice().sort((x, y) => x - y);
    rows.push({
      query: q,
      median: times[Math.floor(times.length / 2)],
      min: times[0],
      max: times[times.length - 1],
    });
  }

  const count = status.count ?? status.count ?? 0;
  cdp.close();
  child.kill();
  // The launcher may have re-exec'd or left a WebView behind; the image name is
  // the reliable handle, and the script has already refused to run next to a
  // user's own instance.
  spawnSync("taskkill", ["/IM", KESTREL_IMAGE, "/F"], { stdio: "ignore" });
  await sleep(1500);

  return { rows, count, bootMs: Date.now() - started };
};

const fmt = (v) => `${v.toFixed(2)}ms`;
const pct = (a, b) => {
  const d = ((b - a) / a) * 100;
  return `${d >= 0 ? "+" : ""}${d.toFixed(1)}%`;
};

const a = await measureOne(exeA);
const b = await measureOne(exeB);

const lines = [];
lines.push(`A ${basename(exeA)}  B ${basename(exeB)}`);
lines.push(`索引 A=${a.count} B=${b.count} 条，每格 ${runs} 次取中位数，查询上限 ${limit}`);
lines.push("");
lines.push(["query".padEnd(14), "A median".padStart(10), "B median".padStart(10), "Δ".padStart(9)].join(""));
for (const [i, qa] of a.rows.entries()) {
  const qb = b.rows[i];
  lines.push(
    [
      qa.query.padEnd(14),
      fmt(qa.median).padStart(10),
      fmt(qb.median).padStart(10),
      pct(qa.median, qb.median).padStart(9),
    ].join(""),
  );
}
lines.push("");
const totalA = a.rows.reduce((s, r) => s + r.median, 0) / a.rows.length;
const totalB = b.rows.reduce((s, r) => s + r.median, 0) / b.rows.length;
lines.push(`平均 A ${fmt(totalA)}  B ${fmt(totalB)}  ${pct(totalA, totalB)}`);

const text = lines.join("\n");
console.log(text);

const jsonPath = opt("json");
if (jsonPath) {
  writeFileSync(jsonPath, JSON.stringify({ a: { exe: exeA, ...a }, b: { exe: exeB, ...b } }, null, 2));
  console.error(`明细写入 ${jsonPath}`);
}
