// 性能基线是门禁输入，不是文档。
//
// `npm run perf -- <exe> --check` 会拿 docs/perf-baseline.json 比读数，
// 这份测试守的是那套比较本身：基线文件在、指标齐全、容差没被放到没意义、
// 每个指标在冒烟脚本里确实有对应字段（改名不能让它悄悄退出比较）。
//
// 之前的问题（K-222 / 1.18.0）：读数只活在文档里，记完就没人回头量。
// 有了基线文件还不算完——没有这条测试，删掉一个指标或把容差改成 5 倍，
// 门禁会照样绿。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(root, rel), "utf8");

let failures = 0;
const check = (ok, message) => {
  if (ok) {
    console.log(`✓ ${message}`);
  } else {
    failures++;
    console.error(`✗ ${message}`);
  }
};

let baseline = null;
try {
  baseline = JSON.parse(read("docs/perf-baseline.json"));
} catch (err) {
  console.error(`✗ docs/perf-baseline.json 读不出来：${err.message}`);
  process.exit(1);
}

// 1) 每个指标都要有正数基线
const REQUIRED = ["inputReadyMs", "typedP50Ms", "backendP50Ms", "bootLoadedMs"];
const metrics = baseline.metrics ?? {};
for (const key of REQUIRED) {
  const value = metrics[key];
  check(
    typeof value === "number" && Number.isFinite(value) && value > 0,
    `基线 ${key} 是正数（${value}）`,
  );
}
const extra = Object.keys(metrics).filter((k) => !REQUIRED.includes(k));
check(extra.length === 0, `没有多余的基线指标（${extra.join(", ") || "无"}）`);

// 2) 容差：太小是噪声门禁，太大等于没设
const tolerance = baseline.tolerance;
check(
  typeof tolerance === "number" && tolerance > 0 && tolerance <= 0.5,
  `容差在 (0, 50%] 之间（${tolerance}）`,
);
check(
  typeof baseline.measuredOn === "string" && /\d{4}-\d{2}-\d{2}/.test(baseline.measuredOn),
  `标了量于何时何版（${baseline.measuredOn}）`,
);

// 3) 冒烟脚本必须真的产出这些字段，并且支持 --check
const smoke = read("scripts/perf-smoke.mjs");
for (const key of REQUIRED) {
  // bootLoadedMs 由 boot.loadedMs 映射而来，其余是报告的顶层字段
  const field = key === "bootLoadedMs" ? "loadedMs" : key;
  check(smoke.includes(field), `perf-smoke 里还有 ${field} 这个读数`);
}
check(smoke.includes("--check") && smoke.includes("perf-baseline.json"), "perf-smoke 支持 --check 并读同一份基线");

// 4) 门禁里必须有这一步，否则这份测试只是摆设
check(/"perfbaseline"/.test(read("scripts/gate.mjs")), "gate.mjs 里有 perfbaseline 步骤");

// 5) 占用基线（1.32.0）：内存与空闲 CPU 走同一套「比基线」的口径。
// 它不进 gate（要一个官方产物），但同样是门禁输入：脚本改名、指标被删、
// 容差被放宽，都必须在这里见红。
const RES = ["mainWsMB", "mainPrivMB", "totalPrivMB", "indexReadyMs"];
let res = null;
try {
  res = JSON.parse(read("docs/perf-res-baseline.json"));
} catch (err) {
  console.error(`✗ docs/perf-res-baseline.json 读不出来：${err.message}`);
  process.exit(1);
}
const resMetrics = res.metrics ?? {};
for (const key of RES) {
  const value = resMetrics[key];
  check(
    typeof value === "number" && Number.isFinite(value) && value >= 0,
    `占用基线 ${key} 是数字（${value}）`,
  );
}
const resExtra = Object.keys(resMetrics).filter((k) => !RES.includes(k));
check(resExtra.length === 0, `没有多余的占用基线指标（${resExtra.join(", ") || "无"}）`);
check(
  typeof res.tolerance === "number" && res.tolerance > 0 && res.tolerance <= 0.5,
  `占用容差在 (0, 50%] 之间（${res.tolerance}）`,
);
check(
  typeof res.measuredOn === "string" && /\d{4}-\d{2}-\d{2}/.test(res.measuredOn),
  `占用基线标了量于何时何版（${res.measuredOn}）`,
);
const resScript = read("scripts/resource-smoke.ps1");
for (const key of RES) {
  check(resScript.includes(key), `resource-smoke 里还有 ${key} 这个读数`);
}
check(
  resScript.includes("-Check") && resScript.includes("perf-res-baseline.json"),
  "resource-smoke 支持 -Check 并读同一份基线",
);
check(/"res:check"/.test(read("package.json")), "package.json 里有 res:check 入口");
// 索引就绪进基线的前提是它已经不再抖：量具必须是三跑取中位，
// 否则这条判据会被单次读数（跨轮 640–830 ms）掷骰子。
check(
  /BootRuns\s*=\s*3/.test(resScript) && resScript.includes("indexReadyMsSamples"),
  "索引就绪是三跑取中位（BootRuns = 3，并给出 indexReadyMsSamples）",
);

if (failures) {
  console.error(`\n${failures} 项不通过`);
  process.exit(1);
}
console.log("\n性能基线一致");
