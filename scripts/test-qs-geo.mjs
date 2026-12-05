// Quick Switch geometry: the stylesheet, the Rust sizing table and the design
// draft must describe the same four rhythms.
//
// The popup is sized in Rust before the page paints, so its height cannot be
// measured from the DOM at that moment. That forces the numbers to exist twice:
// as `--qs-*` tokens in the four skin blocks, and as `qs_metrics()` in
// `src-tauri/src/win/monitor.rs`. DPP §7.1 forbids the shared layer from
// carrying a density number, and two copies drift silently — this gate is what
// keeps them one number.
//
//   node scripts/test-qs-geo.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const styles = read("../src/launcher/styles.css");
const launcher = read("../src/launcher/launcher.css");
const theme = read("../src/shared/theme.ts");
const monitor = read("../src-tauri/src/win/monitor.rs");

const SKINS = ["fluent", "apple", "material", "ant"];
const TOKENS = [
  "--qs-row-h",
  "--qs-head-h",
  "--qs-input-h",
  "--qs-dir-fs",
  "--qs-ic",
  "--foot-h",
];

const block = (src, selector) => {
  const i = src.indexOf(selector);
  assert.notEqual(i, -1, `找不到选择器：${selector}`);
  return src.slice(i, src.indexOf("}", i) + 1);
};
const px = (text, name) => {
  const m = new RegExp(`${name}\\s*:\\s*([\\d.]+)px`).exec(text);
  assert.ok(m, `${name} 缺失或不是 px：${text.slice(0, 80)}`);
  return Number(m[1]);
};

// ---- 1. every skin declares the whole token set ----
const css = {};
for (const skin of SKINS) {
  const own = block(styles, `[data-style="${skin}"] {`);
  const values = {};
  for (const token of TOKENS) values[token] = px(own, token);
  css[skin] = values;
}

// Four skins must not describe the same row: that is what "shared skeleton"
// looks like once the numbers are collapsed (DPP §7.1, the 1.3.12 accident).
const rows = new Set(SKINS.map((s) => css[s]["--qs-row-h"]));
assert.ok(rows.size > 1, `四套皮肤的 Quick Switch 行高相同（${[...rows]}），等于抹平皮肤`);

// ---- 2. bar height and top margin, per skin ----
// The bar's own height is the skin's `--qs-input-h`; the budget Rust needs is
// that height plus the top margin (material and Ant float the field).
const bar = {};
for (const skin of SKINS) {
  const own = block(styles, `[data-style="${skin}"] .shell[data-qs="true"] .bar {`);
  const margin = /margin\s*:\s*([\d.]+)px/.exec(own);
  assert.match(
    own,
    /height:\s*var\(--qs-input-h\)/,
    `${skin} 的 Quick Switch 搜索栏没有走 --qs-input-h 令牌`,
  );
  bar[skin] = css[skin]["--qs-input-h"] + (margin ? Number(margin[1]) : 0);
}

// Apple and Material hide the divider under the bar; Fluent and Ant draw it.
for (const skin of ["apple", "material"]) {
  assert.match(
    block(styles, `[data-style="${skin}"] .hairline {`),
    /display:\s*none/,
    `${skin} 应隐藏搜索栏下的发丝线`,
  );
}
const hairline = { fluent: 1, apple: 0, material: 0, ant: 1 };

// ---- 3. the same table in Rust ----
const arm = (name) => {
  const re = new RegExp(
    `${name}\\s*=>\\s*QsMetrics\\s*\\{\\s*bar:\\s*([\\d.]+),\\s*hairline:\\s*([\\d.]+),\\s*header:\\s*([\\d.]+),\\s*row:\\s*([\\d.]+),\\s*foot:\\s*([\\d.]+),?\\s*\\}`,
    "s",
  );
  const m = re.exec(monitor);
  assert.ok(m, `monitor.rs 里找不到 ${name} 的 qs_metrics 分支`);
  return { bar: +m[1], hairline: +m[2], header: +m[3], row: +m[4], foot: +m[5] };
};
const rust = {
  fluent: arm("_"),
  apple: arm('"apple"'),
  material: arm('"material"'),
  ant: arm('"ant"'),
};

const close = (a, b, what) =>
  assert.ok(Math.abs(a - b) < 0.001, `${what}: Rust ${a} ≠ 样式表 ${b}`);

for (const skin of SKINS) {
  close(rust[skin].bar, bar[skin], `${skin} 搜索栏（含上边距）`);
  close(rust[skin].hairline, hairline[skin], `${skin} 发丝线`);
  close(rust[skin].header, css[skin]["--qs-head-h"], `${skin} 组头/路径行`);
  close(rust[skin].row, css[skin]["--qs-row-h"], `${skin} 结果行`);
  close(rust[skin].foot, css[skin]["--foot-h"], `${skin} 底栏`);
}

// ---- 4. the shared layer must not carry a density number ----
const shared = {
  ".qs-dir": block(launcher, ".qs-dir {"),
  ".qs-head": block(launcher, ".qs-head {"),
  ".qs-loc": block(launcher, ".qs-loc {"),
  ".foot": block(launcher, ".foot {"),
};
for (const [selector, text] of Object.entries(shared)) {
  const height = /height\s*:\s*([^;]+);/.exec(text);
  assert.ok(height, `${selector} 没有 height`);
  assert.match(
    height[1].trim(),
    /^var\(--/,
    `${selector} 的 height 写死在共用层：${height[1].trim()}`,
  );
}
assert.match(
  launcher,
  /\n\.bar \{[^}]*height:\s*var\(--qs-input-h, 58px\)/s,
  "共用层 .bar 的高度必须回落到 --qs-input-h，而不是写死像素",
);
assert.match(
  block(launcher, ".qs-dir .n {"),
  /font-size:\s*var\(--qs-dir-fs\)/,
  ".qs-dir .n 的字号必须走皮肤令牌",
);
assert.match(
  block(launcher, ".qs-dir .qs-ic svg"),
  /width:\s*var\(--qs-ic\)/,
  "目录图标尺寸必须走皮肤令牌",
);
assert.doesNotMatch(
  block(launcher, '.shell[data-qs="true"] .row'),
  /height:\s*[\d.]+px/,
  "Quick Switch 结果行仍在共用层写死高度",
);

// ---- 5. the popup has its own radius, not the window's ----
const radii = /const QS_RADII: Record<StyleId, number> = \{([^}]+)\}/.exec(theme);
assert.ok(radii, "theme.ts 里没有 QS_RADII");
const radiusValues = {};
for (const skin of SKINS) {
  const m = new RegExp(`${skin}:\\s*(\\d+)`).exec(radii[1]);
  assert.ok(m, `QS_RADII 缺 ${skin}`);
  radiusValues[skin] = Number(m[1]);
}
assert.deepEqual(
  radiusValues,
  { fluent: 8, apple: 14, material: 20, ant: 8 },
  "Quick Switch 圆角与设计稿（8 / 14 / 20 / 8）不一致",
);
assert.match(theme, /--radius-qs/, "theme.ts 没有写出 --radius-qs");
assert.match(
  block(launcher, '.shell[data-qs="true"] .card {'),
  /border-radius:\s*var\(--radius-qs\)/,
  "Quick Switch 卡片没有使用自己的圆角令牌",
);

console.log(
  `qs-geo ok — ${SKINS.map((s) => `${s} 行 ${css[s]["--qs-row-h"]}/图标 ${css[s]["--qs-ic"]}/栏 ${bar[s]}`).join("，")}`,
);
