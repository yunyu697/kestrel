// One gate command, fail fast.
//
// Before this existed the full set had to be typed by hand — fourteen npm
// scripts, one i18n script that has no npm alias, and two cargo runs — and a red
// one was easy to miss in a long scroll: the failure that mattered sat above
// whatever failed last. `npm run gate` runs the same list in cost order (cheap
// text gates first, so a typo fails in seconds instead of after a cargo build),
// stops at the first red one, and prints which step failed and where.
//
// Two deliberate omissions: `test:footer`, `design:verify` and `shots` need a
// built app and a visible window, so they are release steps, not gates. Pass
// `--with-e2e` when you want them, and `--list` to see the order.
//
//   npm run gate                 full set, stop at the first failure
//   npm run gate -- --list       names only
//   npm run gate -- i18n rust    only steps whose name contains one of these
//   npm run gate -- --with-e2e   add the window-bound checks
//   npm run gate -- --all        run the Rust steps even if src-tauri is unchanged

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/// Cheap and structural first: a stale i18n key or a dead control fails in a
/// second, and the expensive Rust steps come last because they are the ones
/// worth waiting for.
const STEPS = [
  { name: "i18n", cmd: "node", args: ["scripts/check-i18n.mjs"] },
  { name: "gates", cmd: "npm", args: ["run", "test:gates", "--silent"] },
  { name: "controls", cmd: "npm", args: ["run", "test:controls", "--silent"] },
  { name: "styles", cmd: "npm", args: ["run", "test:styles", "--silent"] },
  { name: "motion", cmd: "npm", args: ["run", "test:motion", "--silent"] },
  { name: "beats", cmd: "npm", args: ["run", "test:beats", "--silent"] },
  { name: "perfbaseline", cmd: "npm", args: ["run", "test:perfbaseline", "--silent"] },
  { name: "palettes", cmd: "npm", args: ["run", "test:palettes", "--silent"] },
  { name: "window", cmd: "npm", args: ["run", "test:window", "--silent"] },
  { name: "pathnav", cmd: "npm", args: ["run", "test:pathnav", "--silent"] },
  { name: "qsgeo", cmd: "npm", args: ["run", "test:qsgeo", "--silent"] },
  { name: "run", cmd: "npm", args: ["run", "test:run", "--silent"] },
  { name: "releases", cmd: "npm", args: ["run", "test:releases", "--silent"] },
  { name: "updater", cmd: "npm", args: ["run", "test:updater", "--silent"] },
  { name: "updatejob", cmd: "npm", args: ["run", "test:updatejob", "--silent"] },
  { name: "installer", cmd: "npm", args: ["run", "test:installer", "--silent"] },
  { name: "typecheck", cmd: "npx", args: ["tsc", "--noEmit"] },
  { name: "rust-test", cmd: "npm", args: ["run", "test:rust", "--silent"] },
  { name: "rust-clippy", cmd: "npm", args: ["run", "lint:rust", "--silent"] },
];

/// Opt-in, because these open a window and take minutes.
const E2E_STEPS = [
  { name: "e2e-footer", cmd: "npm", args: ["run", "test:footer", "--silent"] },
  { name: "e2e-design", cmd: "npm", args: ["run", "design:verify", "--silent"] },
];

const argv = process.argv.slice(2);
const withE2e = argv.includes("--with-e2e");
const wanted = argv.filter((a) => !a.startsWith("--"));

// Gates have to see what the app sees. The machine-wide proxy (127.0.0.1:7897)
// answers api.github.com from its own cache: right after 1.7.38's installers
// were restored the `updater` gate still read "0 个资产" through it, while the
// same request over the direct route returned both. Strip the proxy for the
// steps by default and keep `--keep-proxy` for when only the proxy works.
const stepEnv = { ...process.env };
if (!argv.includes("--keep-proxy")) {
  for (const key of ["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"]) {
    delete stepEnv[key];
  }
  if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY) {
    console.log("门禁走直连（已忽略 HTTPS_PROXY/HTTP_PROXY，缓存代理会给出过期响应；如需保留加 --keep-proxy）");
  }
}

let steps = withE2e ? [...STEPS, ...E2E_STEPS] : STEPS;
if (wanted.length) {
  steps = steps.filter((s) => wanted.some((w) => s.name.includes(w)));
  if (!steps.length) {
    console.error(`没有匹配的门禁：${wanted.join(", ")}`);
    console.error(`可用：${(withE2e ? [...STEPS, ...E2E_STEPS] : STEPS).map((s) => s.name).join(", ")}`);
    process.exit(2);
  }
}

if (argv.includes("--list")) {
  for (const s of steps) console.log(s.name);
  process.exit(0);
}

const run = (step) =>
  new Promise((resolve) => {
    const child = spawn(step.cmd, step.args, {
      cwd: root,
      stdio: "inherit",
      env: stepEnv,
      // npm resolves to npm.cmd on Windows; the shell makes that lookup work
      // the same way it does from a terminal.
      shell: process.platform === "win32",
    });
    child.on("error", (err) => resolve({ code: -1, err }));
    child.on("exit", (code) => resolve({ code: code ?? -1 }));
  });

// ---- Rust steps are skipped when nothing under src-tauri changed ----
// They are 350–480s of the run — 58% of a cold gate, 94% of a version-bump gate
// — and a release that only touches the changelog, the page copy or this script
// cannot break them. `cargo` would cache most of that work anyway, but it still
// pays process start, dependency checks and a full clippy pass.
//
// The signature is content-free: file list plus size and mtime under
// `src-tauri/`, so a rebuild of the same sources skips and any edit does not.
// A stamp is only written after both Rust steps passed, so a red run always
// re-runs them.
const RUST_STEPS = ["rust-test", "rust-clippy"];
const stampPath = join(root, ".tmp", "gate-rust.stamp");

const rustSignature = () => {
  const sig = createHash("sha1");
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "target" || entry.name === "node_modules") continue;
        walk(full);
      } else if (/\.(rs|toml)$/.test(entry.name) || entry.name === "Cargo.lock") {
        const st = statSync(full);
        sig.update(`${full}:${st.size}:${Math.round(st.mtimeMs)}\n`);
      }
    }
  };
  walk(join(root, "src-tauri"));
  return sig.digest("hex");
};

const rustStepsWanted = steps.some((s) => RUST_STEPS.includes(s.name));
const forceRust = argv.includes("--all");
let skipRust = false;
let rustSig = null;
if (rustStepsWanted && !forceRust) {
  try {
    rustSig = rustSignature();
    skipRust = readFileSync(stampPath, "utf8").trim() === rustSig;
  } catch {
    skipRust = false;
  }
  if (skipRust) {
    console.log("src-tauri 自上次门禁全绿后没有改动：跳过 rust-test / rust-clippy（要强跑加 --all）");
    steps = steps.filter((s) => !RUST_STEPS.includes(s.name));
  }
}

const started = Date.now();
const timings = [];
const skipped = [];

for (const [i, step] of steps.entries()) {
  const label = `[${i + 1}/${steps.length}] ${step.name}`;
  process.stdout.write(`\n\x1b[2m${label}\x1b[0m\n`);
  const t0 = Date.now();
  const { code, err } = await run(step);
  const took = ((Date.now() - t0) / 1000).toFixed(1);
  timings.push({ name: step.name, code, took });

  if (code !== 0) {
    console.error(`\n\x1b[31m✗ ${step.name} 失败（exit ${code}，${took}s）\x1b[0m`);
    if (err) console.error(`  ${err.message}`);
    console.error(`  重跑单条：npm run gate -- ${step.name}`);
    console.error(`  已通过：${timings.filter((t) => t.code === 0).map((t) => t.name).join(", ") || "无"}`);
    process.exit(1);
  }
  console.error(`\x1b[32m✓ ${step.name}\x1b[0m \x1b[2m${took}s\x1b[0m`);
}

if (skipRust) skipped.push("rust-test", "rust-clippy");
// Re-read the tree after the run: a step that touched src-tauri has to invalidate
// the stamp instead of certifying the state it produced.
if (rustStepsWanted && !forceRust) {
  const after = rustSignature();
  if (!skipped.length && after === rustSig) {
    mkdirSync(join(root, ".tmp"), { recursive: true });
    writeFileSync(stampPath, `${after}\n`);
  } else if (after !== rustSig) {
    console.log("src-tauri 在门禁期间有改动：本次不写 Rust 免跑戳记");
  }
}

const total = ((Date.now() - started) / 1000).toFixed(1);
const slowest = [...timings].sort((a, b) => Number(b.took) - Number(a.took))[0];
const skippedNote = skipped.length ? `，跳过 ${skipped.join("/")}（src-tauri 未变）` : "";
console.log(
  `\n门禁全绿：${timings.length} 项，${total}s（最慢 ${slowest.name} ${slowest.took}s${skippedNote}）`,
);
