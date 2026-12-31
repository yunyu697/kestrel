// The style layer has two failure modes that a type checker cannot see, and
// both are silent in the UI until someone opens the right window:
//
//   1. A style exists in the theme but not in a stylesheet (or the reverse), so
//      choosing it renders the default shell with a stray `data-style` value.
//   2. A style makes the Quick Switch search bar taller than 58px. The QS
//      window is sized in Rust from that number before the page paints, so the
//      footer gets clipped and the last row is cut — the exact bug the geometry
//      comment in monitor.rs warns about.
//
// These assertions read the same files the app compiles.
//
//   esbuild scripts/test-styles.mjs --bundle --platform=node --format=esm \
//     --outfile=.tmp/styles-test.mjs
//   node .tmp/styles-test.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

const theme = read("../src/shared/theme.ts");
const stylesTs = read("../src/shared/styles.ts");
const i18n = read("../src/shared/i18n.ts");
const settingsCss = read("../src/settings/styles.css");
const launcherCss = read("../src/launcher/styles.css");
const launcherTsx = read("../src/launcher/Launcher.tsx");
const monitorRs = read("../src-tauri/src/win/monitor.rs");
const modelRs = read("../src-tauri/src/model.rs");

const IDS = ["fluent", "apple", "material", "ant"];

// ---- one list of ids, used everywhere ----
assert.ok(
  /export const STYLE_IDS: StyleId\[\] = \[[^\]]*"fluent"[^\]]*"apple"[^\]]*"material"[^\]]*"ant"/.test(
    theme,
  ),
  "theme.ts 的 STYLE_IDS 不是四套",
);
for (const id of IDS) {
  assert.ok(
    theme.includes(`"${id}"`) && theme.includes(`  ${id}: [`),
    `theme.ts 里缺少 ${id} 的半径基准`,
  );
  assert.ok(
    new RegExp(`id: "${id}"`).test(stylesTs),
    `styles.ts 里缺少 ${id}，选择器上就没有这张卡片`,
  );
  assert.ok(
    settingsCss.includes(`[data-style="${id}"]`),
    `settings/styles.css 里没有 ${id} 的规则，选了它只会得到默认外壳`,
  );
  assert.ok(
    launcherCss.includes(`[data-style="${id}"]`),
    `launcher/styles.css 里没有 ${id} 的规则，启动器不会跟着变`,
  );
  assert.ok(
    launcherTsx.includes(`  ${id}: `),
    `Launcher.tsx 的 STYLE_ROW_H 里缺少 ${id} 的行高`,
  );
}
assert.equal(
  (theme.match(/\[number, number, number\]/g) || []).length,
  1,
  "半径表被拆成了多份，容易出现半套",
);

// ---- the style is persisted and applied, not just styled ----
assert.ok(
  /pub style: String/.test(modelRs),
  "model.rs 没有 style 字段，切换后不会写进配置文件",
);
assert.ok(
  /style: style_default\(\)/.test(modelRs),
  "model.rs 的默认值漏了 style",
);
assert.ok(
  /export function applyStyle\(/.test(theme) && /setAttribute\("data-style"/.test(theme),
  "theme.ts 没有把风格写到 data-style 上",
);
assert.ok(
  /applyStyle\(s\.style\)/.test(read("../src/settings/Settings.tsx")),
  "设置页没有调用 applyStyle，切换不会立即生效",
);
assert.ok(
  /applyStyle\(s\.style\)/.test(launcherTsx),
  "启动器没有调用 applyStyle，下一个窗口仍是旧风格",
);

// ---- the Quick Switch height contract ----
// The window is sized in Rust before the page paints, so the numbers exist
// twice: as `--qs-*` tokens in each skin block, and as `qs_metrics()` in
// monitor.rs. This file only asserts the shape; `npm run test:qsgeo` compares
// every value pair and fails on any drift.
assert.ok(
  /pub fn qs_metrics\(style: &str\) -> QsMetrics/.test(monitorRs),
  "monitor.rs 没有按皮肤取值的 qs_metrics，Quick Switch 会退回一套共用尺寸",
);
assert.ok(
  /let chrome = m\.chrome\(\);/.test(monitorRs),
  "QS 高度没有走 QsMetrics::chrome()，共用层又写回了固定数",
);
assert.ok(/--qs-row-h/.test(launcherCss), "styles.css 缺少 --qs-row-h 令牌");

// A style that sets a bar height for the launcher must also set one for QS, or
// the launcher-only value leaks into the attached box.
const launcherBar = [...launcherCss.matchAll(/\[data-style="(\w+)"\]\s*\.shell\[data-qs="false"\]\s*\.bar/g)].map(
  (m) => m[1],
);
const qsBar = [...launcherCss.matchAll(/\[data-style="(\w+)"\]\s*\.shell\[data-qs="true"\]\s*\.bar/g)].map(
  (m) => m[1],
);
for (const id of launcherBar) {
  assert.ok(
    qsBar.includes(id),
    `${id} 只给了启动器的搜索栏高度，快速切换会沿用那个尺寸`,
  );
}

// ---- the row height is written from one place ----
assert.ok(
  /--row-h/.test(launcherTsx) && /style=\{\{ "--row-h"/.test(launcherTsx),
  "行高没有写到 .shell 上，选中块会和行错位",
);
assert.ok(
  !/--row-h:\s*\d+px/.test(read("../src/launcher/launcher.css")),
  "launcher.css 里又出现了写死的 --row-h，和 JS 里的数字会打架",
);

// ---- the traffic lights hang off the window, not off the title bar ----
// `.traffic` is absolutely positioned inside `.settings-root`, so every offset
// it leaves out falls back to the window edge. It shipped with no `top` once:
// the three dots sat on the very top edge with no margin at all, while the
// design sheet centres them in a 44px bar.
const appleSlice = settingsCss.slice(settingsCss.indexOf('[data-style="apple"]'));
const trafficCss = appleSlice.match(/\[data-style="apple"\]\s*\.traffic\s*\{([^}]*)\}/)?.[1];
assert.ok(trafficCss, "Apple 的 .traffic 规则不见了");
assert.ok(/\btop:\s*0/.test(trafficCss), "红绿灯没写 top，会贴在窗口上边缘");
assert.ok(
  /height:\s*var\(--title-h\)/.test(trafficCss),
  "红绿灯的高度没有跟标题栏绑定，标题栏一改高度就再次偏心",
);
assert.ok(
  /\[data-style="apple"\] \.sb-title \{[^}]*height:\s*var\(--title-h\)/.test(settingsCss),
  "标题栏高度没走 --title-h，圆点与标题各走各的",
);
assert.ok(
  /\[data-style="apple"\] \{\s*--title-h:\s*\d+px/.test(settingsCss),
  "--title-h 没有在 apple 上声明，两边都解析不到这个值",
);

// Only the close dot is left: the window is fixed in size, so a yellow and a
// green circle would be decoration that looks clickable, and a bare red dot
// reads as a status light rather than the control that closes the window.
const settingsTsx = read("../src/settings/Settings.tsx");
assert.equal(
  (settingsTsx.match(/<div className="traffic">[\s\S]*?<\/div>/)?.[0].match(/className="tl"/g) ?? [])
    .length,
  1,
  "红绿灯里又出现了多余的点：设置窗口没有最小化与最大化",
);
assert.ok(
  /\[data-style="apple"\] \.traffic \.tl\[data-tl="close"\]::before \{[^}]*linear-gradient/.test(
    settingsCss,
  ),
  "关闭圆点里没有画叉，只剩一个纯色圆，看着像状态灯",
);

// ---- every style is described in every language ----
for (const id of IDS) {
  const block = stylesTs.slice(stylesTs.indexOf(`id: "${id}"`));
  const desc = block.match(/desc:\s*"([^"]+)"/);
  assert.ok(desc, `${id} 没有说明文字`);
  const key = desc[1];
  // Four dictionaries: zh uses the key as its own text, zh-TW / en / ja / es
  // each carry a translation.
  const occurrences = i18n.split(`"${key}"`).length - 1;
  assert.equal(occurrences, 4, `${id} 的说明在四个字典里不齐（找到 ${occurrences} 处）`);
}

// ---- section rhythm: one vocabulary, four sets of numbers ----
// Every skin states its own values in a `--sec-*` block and the rules below
// consume them instead of re-typing px. The numbers in this table are the ones
// the rules carried before the tokens existed: if a skin needs a different
// rhythm, change it here in the same commit so the change is deliberate rather
// than a value that crept in through one rule.
const SEC = {
  fluent: { gap: 32, "head-gap": 6, "head-inset": 2, "head-py": 0, inset: 16, "row-py": 10, "row-gap": 3, "block-gap": 0 },
  apple: { gap: 26, "head-gap": 7, "head-inset": 18, "head-py": 0, inset: 18, "row-py": 12, "row-gap": 0, "block-gap": 0 },
  material: { gap: 32, "head-gap": 8, "head-inset": 18, "head-py": 0, inset: 18, "row-py": 10, "row-gap": 0, "block-gap": 0 },
  ant: { gap: 20, "head-gap": 0, "head-inset": 16, "head-py": 11, inset: 16, "row-py": 8, "row-gap": 0, "block-gap": 12 },
};
for (const id of IDS) {
  const blocks = [...settingsCss.matchAll(new RegExp(`\\[data-style="${id}"\\]\\s*\\{([^}]*)\\}`, "g"))].map(
    (m) => m[1],
  );
  const block = blocks.find((b) => b.includes("--sec-inset"));
  assert.ok(block, `${id} 没有 --sec-* 令牌块，分区间距又散回各条规则里了`);
  for (const [key, want] of Object.entries(SEC[id])) {
    const got = block.match(new RegExp(`--sec-${key}:\\s*([\\d.]+)px`));
    assert.ok(got, `${id} 缺少 --sec-${key}`);
    assert.equal(
      Number(got[1]),
      want,
      `${id} 的 --sec-${key} 是 ${got[1]}px，台账值是 ${want}px——改间距请连同这张表一起改`,
    );
  }
}
// Where the head shares the row's reading column, its inset must be the row's
// inset: apple carried 16 against rows at 18 and material 4, so every caption
// hung left of the labels under it (measured 2 px and 14 px on the built page).
// fluent is exempt on purpose — its caption sits on the card's outer edge, the
// WinUI convention, not in the text column.
for (const id of ["apple", "material", "ant"]) {
  assert.equal(
    SEC[id]["head-inset"],
    SEC[id].inset,
    `${id} 的分区标题左偏移与行内文字不同源（head-inset ${SEC[id]["head-inset"]} / inset ${SEC[id].inset}），标题会悬在标签左边`,
  );
}

// A raw px left in one of these rules silently wins over the token, and the
// card looks right in the skin someone happened to check.
for (const m of settingsCss.matchAll(/\[data-style="(\w+)"\]([^{}]*)\{([^}]*)\}/g)) {
  const [, id, sel, body] = m;
  if (!IDS.includes(id)) continue;
  const s = sel.trim();
  if (/\.sec-head$/.test(s)) {
    assert.ok(
      /margin:\s*0 0 var\(--sec-head-gap\)/.test(body),
      `${id} 的 .sec-head 还在写死下边距，令牌改不动它`,
    );
  }
  if (/\.sec$/.test(s)) {
    assert.ok(!/margin-bottom:\s*[\d.]+px/.test(body), `${id} 的 .sec 还在写死分区间距`);
  }
  if (/\.row$/.test(s)) {
    assert.ok(
      /padding:\s*var\(--sec-row-py\)/.test(body) && !/padding:\s*[\d.]+px/.test(body),
      `${id} 的行内距没走 --sec-row-py / --sec-inset`,
    );
  }
}

// ---- the sticky band's offset is derived from the scroll area's own padding ----
// The archive band sticks with `top: calc(-1 * var(--sb-pad-top))` to cancel
// `.sb-content`'s top padding and land on the scroll area's top edge. With a
// bare `top: 0` it hung 20 px under that edge with half a row showing above it.
// The two numbers have to be sourced from one another, not typed twice.
const padTopSeen = [];
for (const id of IDS) {
  const declared = settingsCss.match(new RegExp(`\\[data-style="${id}"\\]\\s*\\{[^}]*--sb-pad-top:\\s*(\\d+)px`))?.[1];
  assert.ok(declared, `${id} 没有声明 --sb-pad-top，组头贴不到滚动区顶边`);
  const content = settingsCss.match(new RegExp(`\\[data-style="${id}"\\] \\.sb-content\\s*\\{([^}]*)\\}`))?.[1];
  assert.ok(content, `${id} 没有 .sb-content 规则`);
  const padding = content.match(/padding:\s*([\d.]+)px/)?.[1];
  assert.ok(padding, `${id} 的 .sb-content 没写 padding，--sb-pad-top 失去了对照`);
  assert.equal(
    Number(declared),
    Number(padding),
    `${id} 的 --sb-pad-top=${declared}px 与 .sb-content padding-top=${padding}px 不一致，组头会离滚动区顶边 ${Number(declared) - Number(padding)}px`,
  );
  padTopSeen.push(`${id} ${declared}`);
}

// ---- motion: one vocabulary, every value from a token ----
// Nine durations had drifted into the stylesheets (140 / 180 / 200 / 220 ms and
// three loop tempos), so "give the app one tempo" meant editing nine places and
// hoping. Worse, the accessibility override only clamped `animation-duration`,
// which left every `infinite` loader cycling at 1000 Hz instead of stopping it.
const MOTION = {
  "--dur-exit": "70ms",
  "--dur-fast": "120ms",
  "--dur": "190ms",
  "--dur-slow": "280ms",
  "--dur-interrupt": "90ms",
  "--dur-loop": "1.1s",
  "--dur-flash": "1.5s",
};
const themeCss = read("../src/shared/theme.css");
for (const [tok, want] of Object.entries(MOTION)) {
  const got = themeCss.match(new RegExp(`${tok}:\\s*([\\d.]+m?s)`))?.[1];
  assert.equal(got, want, `theme.css 的 ${tok} 是 ${got}，台账值是 ${want}——改节拍请连同这张表一起改`);
}
for (const ease of ["--ease", "--ease-soft", "--ease-in-out", "--ease-exit"]) {
  assert.ok(
    new RegExp(`${ease}:\\s*cubic-bezier\\(`).test(themeCss),
    `theme.css 缺 ${ease}，曲线又会散回各条规则`,
  );
}

// ---- hit targets: no style may ship a small control under 24 px ----
// WCAG 2.2 SC 2.5.8 wants a 24×24 CSS px target, and `--ctl-h-sm` is consumed
// exactly where targets sit edge to edge (`.btn[data-size="sm"]` in a toolbar,
// `.seg button` in the segmented track), so the "spacing" exception cannot be
// claimed. Apple's HIG says 22; 22 was the only value in the set that failed, and
// two pixels is cheaper than a target a shaky pointer misses. The floor is the
// assertion, not the number, so a future skin can be roomier but never tighter.
const styleBlocks = { ":root": themeCss.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? "" };
for (const m of themeCss.matchAll(/\[data-style="(\w+)"\]\s*\{([\s\S]*?)\n\}/g)) {
  styleBlocks[m[1]] = m[2];
}
for (const [name, block] of Object.entries(styleBlocks)) {
  const sm = block.match(/--ctl-h-sm:\s*(\d+)px/)?.[1];
  if (!sm) continue;
  assert.ok(
    Number(sm) >= 24,
    `${name} 的 --ctl-h-sm=${sm}px 低于 24px：WCAG 2.5.8 的最小目标，且这些控件彼此紧贴`,
  );
}
assert.ok(Object.keys(styleBlocks).length >= 5, "没读到全部皮肤块，--ctl-h-sm 的门禁形同虚设");

// A literal time inside this block is the one correct place for one: the clamp
// itself. Everything else has to name a token.
const stripMotionOverride = (css) =>
  css.replace(/@media\s*\(prefers-reduced-motion[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, "");
const overrideBlock =
  themeCss.match(/@media\s*\(prefers-reduced-motion[^{]*\{([\s\S]*?)\n\}/)?.[1] ?? "";
assert.ok(
  /animation-iteration-count:\s*1\s*!important/.test(overrideBlock),
  "减少动态只压了 animation-duration：无限循环的 loading 会以 1000 次/秒跑，等于把无障碍改成了更晕",
);

let motionRules = 0;
for (const p of [
  "../src/shared/theme.css",
  "../src/launcher/launcher.css",
  "../src/settings/settings.css",
  "../src/shared/update.css",
]) {
  const css = stripMotionOverride(read(p));
  for (const m of css.matchAll(/(?:^|[;{\s])(transition|animation)(-duration)?\s*:\s*([^;}]+)/g)) {
    motionRules++;
    // Tokens are removed first: `var(--ease)` would otherwise read as the bare
    // `ease` keyword, and `var(--dur-fast)` as a duration of `-fast`.
    const bare = m[3].replace(/var\([^)]*\)/g, "");
    const literal = bare.match(/\b\d*\.?\d+m?s\b/);
    assert.ok(
      !literal,
      `${p}: ${m[1]}${m[2] ?? ""} 里写了裸时长 ${literal?.[0]}，改节拍时它会留在原地`,
    );
    const keyword = bare.match(/\b(ease-in-out|ease-out|ease-in|ease)\b/);
    assert.ok(
      !keyword,
      `${p}: ${m[1]}${m[2] ?? ""} 里用了裸曲线 ${keyword?.[0]}，四套皮肤会各自漂移`,
    );
  }
}
assert.ok(motionRules >= 30, `只扫到 ${motionRules} 条过渡/动画，正则没匹配上`);

// The toast's exit is CSS; this number only decides when the node may be
// dropped. If they drift, the toast either blinks away mid-animation or sits
// parked for a few frames after its own fade. One copy now lives in
// shared/toast, and both windows have to keep reading it from there.
const fastMs = themeCss.match(/--dur-fast:\s*(\d+)ms/)?.[1];
const toastShared = read("../src/shared/toast.ts");
assert.equal(
  toastShared.match(/export const TOAST_EXIT_MS = (\d+);/)?.[1],
  fastMs,
  `shared/toast 的 TOAST_EXIT_MS 与 --dur-fast=${fastMs}ms 不一致`,
);
for (const [p, label] of [
  ["../src/launcher/Launcher.tsx", "启动器"],
  ["../src/settings/Settings.tsx", "设置页"],
]) {
  assert.ok(
    /from "\.\.\/shared\/toast"/.test(read(p)),
    `${label}没有从 shared/toast 取提示通道：两个窗口会各自定义停留时长`,
  );
}

// ---- structural transitions: one keyframe, two composite-only properties ----
// The panel swap and the settings page swap were the last two hard cuts: one
// block of rows vanished between two frames and the next was simply there.
// Both name `layer-in`; if either drifts to its own keyframes the two windows
// start switching in different rhythms.
const layerBlock = themeCss.match(/@keyframes\s+layer-in\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
assert.ok(layerBlock, "theme.css 缺 @keyframes layer-in：面板与设置页的切换会各自写一套");
const layerProps = [...layerBlock.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
assert.ok(
  layerProps.every((p) => p === "opacity" || p === "transform"),
  `layer-in 动了合成器搬不动的属性（${[...new Set(layerProps)].join(" / ")}）：进场会掉帧`,
);
// One beat for a layer arriving, and it is the token's own: `--dur` is defined
// as "a layer or a row arriving". Standing on `--dur-fast` (120 ms) made the
// layer declare itself finished while the rows inside it were still landing at
// 350 ms — two tempos for one switch, which is exactly what the token set exists
// to prevent.
for (const [p, sel] of [
  ["../src/launcher/launcher.css", ".panel"],
  ["../src/settings/settings.css", ".sb-pane"],
]) {
  const esc = sel.replace(".", "\\.");
  assert.ok(
    new RegExp(
      `${esc}\\s*\\{[^}]*animation:\\s*layer-in\\s+var\\(--dur\\)\\s+var\\(--ease\\)`,
    ).test(read(p)),
    `${p} 的 ${sel} 没挂 layer-in var(--dur) var(--ease)：层与行会各走各的节拍`,
  );
}
assert.ok(
  /className="sb-pane"\s+key=\{active\}/.test(read("../src/settings/Settings.tsx")),
  "Settings.tsx 的 .sb-pane 少了 key={active}：React 复用同一个盒子，进场动画永远不触发",
);
// The row stagger is a flavour of that same arrival, so it may only push the last
// row a quarter of a beat past the layer: 4 ms per row, capped at 48 ms. The old
// 7 ms/160 ms spread ran the tail to 350 ms — nearly twice the layer's beat, which
// is why a 40-row list read as still loading after the panel had "arrived".
assert.ok(
  /animationDelay:\s*`\$\{Math\.min\(idx \* 4, 48\)\}ms`/.test(read("../src/launcher/Launcher.tsx")),
  "Launcher.tsx 的行内错峰不再是 Math.min(idx * 4, 48)：行的到达会拖到层的节拍之外",
);

// ---- an arrival plays once, on the list it belongs to ----
// The stagger above is a flavour of an arrival, so it may only play when a list
// was *reached*. Measured on the 1.9.0 build: one typed character remounted the
// rows and restarted 40 `row-in` animations — at +165 ms after the keystroke the
// twelfth visible row sat at 0.19 opacity, and typing at speed never let the list
// settle. A list being edited is not arriving; only the switch between the home
// screen and a list of results, or a panel swap, is. These assertions are that
// rule end to end: the window is named, keystrokes close it, screen switches open
// it, the row gates on it, and the call site passes it through.
{
  const tsx = read("../src/launcher/Launcher.tsx");
  assert.ok(
    /const arriveRef = useRef\(false\);/.test(tsx) && /const arriving = arriveRef\.current;/.test(tsx),
    "Launcher.tsx 丢了到达窗口 arriveRef（首屏必须关着，入场由卡片承担）：行入场会退回按 idx 无条件播放",
  );
  assert.ok(
    /arriveRef\.current = \(next\.trim\(\) === ""\) !== \(query\.trim\(\) === ""\);/.test(tsx),
    "输入框没按「空态 ↔ 结果」的翻转开窗：逐字输入又会整屏重播入场",
  );
  assert.ok(
    /const enterMode = \(next: Mode \| \(\(prev: Mode\) => Mode\)\) => \{[\s\S]{0,900}?arriveRef\.current = true;\s*\n\s*setMode\(target\);/m.test(
      tsx,
    ),
    "切面板没走 enterMode：面板到来了却不播入场，或者有人绕过它直接 setMode",
  );
  assert.ok(
    /data-anim=\{anim && idx < 40\}/.test(tsx),
    "行没把 data-anim 收到 anim 后面：查询每变一次，整张列表就当一次新到达闪一遍",
  );
  assert.ok(
    /anim=\{arriving\}/.test(tsx),
    "renderRow 没把 arriving 传给 Row：到达判定算了但没接上，行永远按 mount 播",
  );
  assert.ok(
    /\.row\[data-anim="true"\]\s*\{\s*animation:\s*row-in\s+var\(--dur\)\s+var\(--ease\)/.test(
      read("../src/launcher/launcher.css"),
    ),
    '.row[data-anim="true"] 不再挂 row-in：data-anim 成了空开关',
  );
}

// ---- how far a thing travels on its way in ----
// The beat tokens have said "how long" since 1.7.30; "how far" was still typed
// by hand — layer 4 px, row 3 px, every notice 6 px, each hard-coded inside its
// own keyframe. Three numbers with one meaning per family, so a skin that wants
// a shorter travel (or a denser one) has a place to say so.
const RISE = { "--rise-layer": 4, "--rise-row": 3, "--rise-notice": 6 };
for (const [tok, px] of Object.entries(RISE)) {
  const got = themeCss.match(new RegExp(`${tok}:\\s*(\\d+)px`))?.[1];
  assert.equal(got, String(px), `theme.css 的 ${tok} 不是 ${px}px（读到 ${got}）`);
}
// Entrances only: an exit is a fade with a small nudge, not an arrival, so
// `toast-out` keeps its own 4 px push and is out of *this* scan. Out of this
// scan is not out of every scan — its curve is asserted on its own further down
// (1.13.0: the arrival curve was driving the exit and the pill blinked off).
let entranceFrames = 0;
for (const [p, css] of [
  ["../src/shared/theme.css", themeCss],
  ["../src/launcher/launcher.css", read("../src/launcher/launcher.css")],
  ["../src/settings/settings.css", read("../src/settings/settings.css")],
  ["../src/settings/styles.css", read("../src/settings/styles.css")],
]) {
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\n\}/g)) {
    const [, name, body] = m;
    if (!/(?:-in|-up)$/.test(name)) continue;
    entranceFrames++;
    const bare = body.match(/translate[XY]?\([^)]*?\d+(?:\.\d+)?px/);
    assert.ok(
      !bare,
      `${p} 的 @keyframes ${name} 里写了裸位移 ${bare?.[0]}，改 --rise-* 时它会留在原地`,
    );
  }
}
assert.ok(entranceFrames >= 12, `只扫到 ${entranceFrames} 个入场关键帧，正则没匹配上`);

// Press acknowledgement, family by family. A control that only changes colour
// under the pointer reads as unresponsive when its mark is a 20 px glyph.
for (const [p, sel] of [
  ["../src/shared/theme.css", ".btn"],
  ["../src/launcher/launcher.css", ".bar-icon"],
  ["../src/settings/settings.css", ".sb-nav-item"],
]) {
  const css = stripMotionOverride(read(p));
  const esc = sel.replace(".", "\\.");
  const base = css.match(new RegExp(`(?:^|\\n)\\s*${esc}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
  assert.ok(base.includes("transform"), `${p} 的 ${sel} 没把 transform 放进 transition，按压会瞬跳`);
  assert.ok(
    new RegExp(`${esc}:active\\s*\\{[^}]*transform:\\s*scale\\(`).test(css),
    `${p} 的 ${sel} 没有 :active 缩放，按下去只有颜色在动`,
  );
}

// ---- one-shot notices: announced once, never on every keystroke ----
// An update strip, a "newer version is here" block, the rail's unsaved dot:
// none of these is a rhythm the user asked for, so none of them may borrow
// `layer-in` (that beat means "you just switched something") and all of them
// have to arrive visibly instead of appearing between two frames. The other
// half of the rule matters more: a surface that remounts per keystroke — the
// empty state, a result row — must never take these beats, because "fade in on
// every typed character" reads as flicker rather than as news.
const NOTICE = { "hint-in": "--dur", "spot-in": "--dur-fast" };
for (const name of Object.keys(NOTICE)) {
  const body = themeCss.match(new RegExp(`@keyframes\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
  assert.ok(body, `theme.css 缺 @keyframes ${name}：一次性提示会退回硬出现`);
  const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
  assert.ok(
    props.every((p) => p === "opacity" || p === "transform"),
    `${name} 动了合成器搬不动的属性（${[...new Set(props)].join(" / ")}）`,
  );
}
const ruleBody = (css, sel) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`(?:^|\\n)\\s*${esc}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
};
const launcherSkinCss = read("../src/launcher/launcher.css");
const settingsSkinCss = read("../src/settings/settings.css");
for (const [p, css, sel] of [
  ["../src/launcher/launcher.css", launcherSkinCss, ".upd-panel"],
  ["../src/settings/settings.css", settingsSkinCss, ".sb-upd"],
  ["../src/settings/settings.css", settingsSkinCss, ".upd-found"],
]) {
  assert.ok(
    /animation:\s*hint-in\s+var\(--dur\)\s+var\(--ease\)/.test(ruleBody(css, sel)),
    `${p} 的 ${sel} 没挂 hint-in var(--dur) var(--ease)：这条更新提示会在两帧之间直接出现`,
  );
}
assert.ok(
  /animation:\s*spot-in\s+var\(--dur-fast\)\s+var\(--ease\)/.test(
    ruleBody(settingsSkinCss, ".sb-nav-item[data-draft]::after"),
  ),
  "侧栏未保存圆点没挂 spot-in var(--dur-fast) var(--ease)：它会在视线还在编辑器里的时候悄悄出现",
);
let hintOwners = 0;
const PER_KEYSTROKE = /\.empty\b|\.list-row\b|\.app-row\b|\.row\b/;
for (const [p, css] of [
  ["../src/launcher/launcher.css", stripMotionOverride(launcherSkinCss)],
  ["../src/settings/settings.css", stripMotionOverride(settingsSkinCss)],
]) {
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (!/hint-in|spot-in/.test(m[2])) continue;
    hintOwners++;
    assert.ok(
      !PER_KEYSTROKE.test(m[1]),
      `${p} 的「${m[1].trim()}」用了提示入场：这块按键级重挂载，每敲一个字都会闪一下`,
    );
  }
}
assert.equal(hintOwners, 4, `只找到 ${hintOwners} 处提示入场，台账值是 3 处 hint-in + 1 处 spot-in`);

// ---- a panel swap has a direction ----
// Measured in 1.10.0 before this landed: switching to the app browser left
// `.body` at `transform: none` with zero running animations — every panel swap
// was a hard cut. The rule is that the incoming panel comes from the side its
// own rank sits on, so the sign is derived once, from MODE_ORDER, and never
// typed at a call site.
assert.ok(
  /const MODE_ORDER: Mode\[\] = \["search", "apps", "windows", "clipboard", "notes"\]/.test(launcherTsx),
  "Launcher.tsx 的 MODE_ORDER 不是「search 为首、四面板固定次序」：方向没有唯一定义",
);
assert.ok(
  /modeDirRef\.current =\s*MODE_ORDER\.indexOf\(target\) > MODE_ORDER\.indexOf\(mode\) \? "in" : "back"/.test(
    launcherTsx,
  ),
  "enterMode 没有按 MODE_ORDER 的次序定方向：进退会由调用点各自猜",
);
assert.ok(
  /<div className="body" ref=\{bodyRef\} data-dir=\{modeDirRef\.current\}>/.test(launcherTsx),
  "`.body` 没挂 bodyRef/data-dir：切换时既重启不了动画也读不到方向",
);
assert.ok(
  launcherSkinCss.includes('data-dir=""') && /first paint/.test(launcherSkinCss),
  "launcher.css 没写 data-dir 的空值语义（首屏不滑）",
);
assert.equal(
  themeCss.match(/--slide-panel:\s*(\d+)px/)?.[1],
  "8",
  "theme.css 的 --slide-panel 不是 8px：面板横移没有单一出处",
);
// Axis and sign, per direction. A skin may retune the distance, never the axis
// or the side — that is what makes the motion readable as "in" / "back".
// Since 1.26.0 the flight is script-built, so this checks the two halves of the
// handover instead of a keyframe pair: the sign still comes from MODE_ORDER, and
// the flight still travels on `translateX` by one `--slide-panel` (read through
// `lengthOf`), never by a number typed at the call site.
assert.ok(
  /const side = dir === "in" \? 1 : -1;/.test(launcherTsx) &&
    /arriveFlight\(el, side \* lengthOf\("--slide-panel", 8\)\)/.test(launcherTsx),
  "Launcher.tsx 没按方向取符号 × --slide-panel 飞 `.body`：方向轴或位移出处被换掉了",
);
const flightBody = /export function arriveFlight\([\s\S]*?\n\}/.exec(read("../src/shared/motion.ts"))?.[0] ?? "";
assert.ok(flightBody, "motion.ts 缺 arriveFlight()：面板切换没有接管实现");
assert.ok(
  /\{ opacity: 0, transform: `translateX\(\$\{offsetPx\}px\)` \}/.test(flightBody),
  "arriveFlight 的起点不是 translateX(offsetPx)：静止出发那一半被改了",
);
assert.ok(
  /duration: wasFlying \? interruptMs\(\) : layerMs\(\)/.test(flightBody),
  "arriveFlight 没按「是否在飞」分档（interruptMs / layerMs）：打断与首次到达跑同一拍",
);

// ---- keyboard navigation moves the list on the highlight's beat ----
// `scrollIntoView` teleports: measured in 1.10.0, the selected row's tint was
// still easing (120 ms background transition) while the port had already
// jumped in the same frame. One gesture, one beat.
const scrollBeat = read("../src/shared/motion.ts");
assert.ok(
  !/scrollIntoView/.test(launcherTsx),
  "Launcher.tsx 还有 scrollIntoView：键盘导航会和 120ms 的高亮各走各的节拍",
);
for (const tok of ["--dur-fast", "--ease-soft"]) {
  assert.ok(scrollBeat.includes(tok), `motion.ts 没从 ${tok} 取值：滚动时长/曲线绕过了令牌`);
}
for (const guard of ["dataset.anim === \"off\"", "prefers-reduced-motion", "cancelAnimationFrame"]) {
  assert.ok(
    scrollBeat.includes(guard),
    `motion.ts 缺 ${guard}：要么动画关不掉，要么连按 ↓ 会排队漂移`,
  );
}
// The unit is the trap: the computed value of `--dur-fast: 120ms` reads back as
// `".12s"`, so `parseFloat` alone yields 0.12 and the walk finishes in a tenth of
// a millisecond (measured on the 1.11.0 build: 39 px in the first frame).
assert.ok(
  /m\[2\] === "s" \? n \* 1000/.test(scrollBeat),
  "scroll-beat 没把 .12s 归一成毫秒：令牌回读成秒时整段节拍会消失",
);
assert.equal(
  (launcherTsx.match(/glideRowIntoView\(/g) || []).length,
  2,
  "两个选择器（结果列表、剪贴板/窗口面板）没有都改走 glideRowIntoView",
);

// ---- a row leaving a list, and the sticky boundary ----
// Deleting an entry used to remove it in the same paint that lifted every row
// below it by a row height; the ceiling of a stuck letter band had no edge at
// all. Both are now token-driven beats — and both are only for *explicit*
// removals: filtering is churn, and animating churn is the 1.10.0 bug (K-186).
const launcherCssBody = launcherSkinCss;
assert.ok(
  /export function exitRow\(/.test(scrollBeat),
  "motion.ts 没有 exitRow：行被删掉时列表还是一次性跳变",
);
assert.ok(
  scrollBeat.includes("el.dataset.leaving = \"true\""),
  "exitRow 没给行打 data-leaving：CSS 的退场规则永远不生效",
);
assert.ok(
  scrollBeat.includes("el.offsetHeight") && /--dur-exit|exitMs\(\)/.test(scrollBeat),
  "exitRow 没量高度或没用 --dur-exit：塌陷要么不做，要么走错节拍",
);
assert.ok(
  /import \{ arriveFlight, beatMs, curveOf, exitRow, ghostBlock, glideRowIntoView, lengthOf, still, widthFlight \} from "\.\.\/shared\/motion"/.test(launcherTsx),
  "Launcher.tsx 没从 shared/motion 取 exitRow / still / arriveFlight / lengthOf / widthFlight / ghostBlock / beatMs / curveOf",
);
assert.ok(
  /const leaveRow = useCallback\(/.test(launcherTsx),
  "leaveRow 不是 useCallback：每次渲染换一个函数会让退场定时器失联",
);
assert.equal(
  (launcherTsx.match(/leaveRow\(/g) || []).length,
  2,
  "leaveRow 的调用点不是「剪贴板删除 + 关闭窗口」两处：还有删除走的是瞬切",
);
for (const [cls, attr] of [
  ["clip-item", "data-leave-id={c.id}"],
  ["win-item", "data-leave-id={String(w.hwnd)}"],
]) {
  assert.ok(
    launcherTsx.includes(attr),
    `.${cls} 没写 ${attr}：leaveRow 找不到要退场的那一行`,
  );
  assert.ok(
    new RegExp(`${cls}[\\s\\S]{0,220}data-leaving=`).test(launcherTsx),
    `.${cls} 没写 data-leaving：退场动画没有触发条件`,
  );
}
assert.ok(
  /\.clip-item\[data-leaving="true"\],\s*\.win-item\[data-leaving="true"\]\s*\{[\s\S]*?opacity: 0;[\s\S]*?max-height var\(--dur-exit\)/.test(
    launcherCssBody,
  ),
  "launcher.css 缺 data-leaving 规则，或塌陷没走 --dur-exit",
);
// Exit beats use the exit curve. Measured 1.12.0: with `--ease-soft` a 56px
// collapse put 76% of its travel into the first two frames, so the row still
// read as vanishing in a jump. 1.26.0 split the vocabulary three ways and moved
// every leaving rule onto `--ease-exit`; a rule that drifts back onto the
// arrival or symmetric curve changes how a dismissal reads without touching a
// duration, which is why the token is asserted and not just "some cubic-bezier".
assert.ok(
  /data-leaving="true"\][\s\S]{0,420}?max-height var\(--dur-exit\) var\(--ease-exit\)/.test(launcherCssBody),
  "行退场没用 --ease-exit：离开的曲线又和到达混在一起了",
);
assert.ok(
  /\.list-wrap::before\s*\{[\s\S]*?position: sticky;[\s\S]*?height: 1px;[\s\S]*?opacity: 0;[\s\S]*?transition: opacity var\(--dur-exit\) var\(--ease-in-out\)/.test(
    launcherCssBody,
  ),
  "吸顶边界没有那 1px，或淡入没走 --dur-exit/--ease-in-out",
);
assert.ok(
  /\.list-wrap\[data-stuck="true"\]::before\s*\{\s*opacity: 1;/.test(launcherCssBody),
  "吸顶边界没挂在 data-stuck 上：滚到哪都是同一条线",
);
assert.equal(
  (launcherTsx.match(/onScroll=\{markStuck\}/g) || []).length,
  2,
  "两个 .list-wrap（结果列表、应用浏览器）没有都接 markStuck",
);
// A sticky label is only *pushed out* when its own run ends, and a run is only a
// box if the render makes one: the sections are rendered as `.ab-group` so the
// outgoing band rides up with its last rows instead of being covered by the next
// one (measured 1.12.0 flat list: both labels at top 73.9, zero travel).
assert.ok(
  /const segGroups = useMemo\(/.test(launcherTsx),
  "没有 segGroups：分组头还是平铺的兄弟节点，永远是叠压而不是交接",
);
assert.equal(
  (launcherTsx.match(/segGroups\.map\(\(g\)/g) || []).length,
  2,
  "空态首页与应用浏览器没有都按分组渲染",
);
assert.equal(
  (launcherTsx.match(/className="ab-group"/g) || []).length,
  2,
  "两处列表没有都套 .ab-group：吸顶带没有自己的盒子，就不会被推出",
);
assert.ok(
  /\.ab-group \{\s*display: flex;\s*flex-direction: column;/.test(launcherCssBody),
  "launcher.css 缺 .ab-group：分组盒没有成为吸顶带的包含块",
);
assert.ok(
  /\.ab-group \+ \.ab-group \{\s*margin-top: 4px;/.test(launcherCssBody),
  "节与节之间的 4px 没搬到分组盒上：分组后间距会消失",
);
assert.ok(
  !/\.ab-letter:not\(:first-child\)/.test(launcherCssBody),
  "还留着 .ab-letter:not(:first-child) 的 4px：标签已是盒子首个子元素，这条只会误导",
);
// 1.12.0 shipped a hairline on every scrolled list, including the results list,
// which has no letter band at all — an edge with nothing to separate.
assert.ok(
  /el\.scrollTop > 2 && !!el\.querySelector\("\.ab-letter"\)/.test(launcherTsx),
  "markStuck 只看 scrollTop：没有吸顶带的列表也会画出一条分界线",
);

// The settings page restores each page's own offset; that restore is the second
// half of the same gesture as the pane swapping in, so it travels on that pane's
// own beat instead of teleporting (measured 1.11.0: back to 自定义命令 at 564
// landed in one frame while layer-in was still fading; measured 1.19.0: on the
// pointer beat the offset got there 70 ms before the pane finished arriving).
const settingsPageTsx = read("../src/settings/Settings.tsx");
assert.ok(
  /import \{[^}]*walkTo[^}]*\} from "\.\.\/shared\/motion"/.test(settingsPageTsx),
  "Settings.tsx 没从 shared/motion 取 walkTo",
);
assert.ok(
  /walkTo\(el, scrollMemo\.current\[active\] \?\? 0, layerMs\(\)\)/.test(settingsPageTsx),
  "设置页切页回位没有跑在层自己的节拍上（layerMs）：滚动会比入场早落地",
);
assert.ok(
  !/el\.scrollTop = scrollMemo\.current\[active\]/.test(settingsPageTsx),
  "设置页还留着一处瞬跳的滚动恢复",
);
assert.ok(
  /layerMs\(\) \+ beatMs\(\)/.test(settingsPageTsx),
  "设置页的 quiet 窗口没盖住整段走位：中间帧会被记成「读者停在哪」",
);
// A quiet window is a token, not a flag: paging twice inside one beat used to end
// the first window's timer under the second walk and write its frames into the memo.
assert.ok(
  /if \(scrollQuiet\.current === token\) scrollQuiet\.current = 0;/.test(settingsPageTsx),
  "设置页的 quiet 窗口还是布尔标志：连切时旧 timer 会提前解锁",
);

// ---- one-shot feedback: one channel, three readings ----
const holds = [...toastShared.matchAll(/(ok|warn|bad): (\d+),/g)].map((m) => [m[1], Number(m[2])]);
assert.equal(holds.length, 3, "shared/toast 的 TOAST_HOLD 不是三档");
const holdOf = Object.fromEntries(holds);
assert.ok(
  holdOf.bad > holdOf.warn && holdOf.warn > holdOf.ok,
  `停留时长没有随严重度递增（ok ${holdOf.ok} / warn ${holdOf.warn} / bad ${holdOf.bad}）：失败还是一闪而过`,
);
for (const kind of ["ok", "warn", "bad"]) {
  assert.ok(
    new RegExp(`${kind}: "(check|info|close)"`).test(toastShared),
    `shared/toast 没给 ${kind} 一个符号：三条通道只能靠句子区分`,
  );
}
for (const [p, label, tag] of [
  ["../src/launcher/Launcher.tsx", "启动器", "showToast"],
  ["../src/settings/Settings.tsx", "设置页", "flashToast"],
]) {
  const src = read(p);
  assert.ok(/data-kind=\{toastKind\}/.test(src), `${label}的 toast 没写 data-kind：三条通道画得一模一样`);
  assert.ok(/TOAST_HOLD\[kind\]/.test(src), `${label}没用 TOAST_HOLD[kind]：停留时长又写死了`);
  assert.ok(new RegExp(`${tag}\\([^;\\n]*"bad"\\)`).test(src), `${label}没有一处失败提示标成 bad`);
}
assert.ok(
  /showToast\([^;\n]*"warn"\)/.test(launcherTsx) && /flash(?:Toast)?\([^;\n]*"warn"\)/.test(read("../src/settings/Settings.tsx")),
  "warn 档没有任何调用点：这一档等于不存在",
);
for (const themeName of ["light", "dark"]) {
  const block = themeCss.match(new RegExp(`:root\\[data-theme="${themeName}"\\]\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
  assert.ok(block.includes("--bad:"), `${themeName} 主题缺 --bad`);
  assert.ok(block.includes("--warn-fg:") && block.includes("--bad-fg:"), `${themeName} 主题缺提示前景色`);
}
for (const [kind, token] of [
  ["warn", "--warn"],
  ["bad", "--bad"],
]) {
  assert.ok(
    new RegExp(`\\.toast\\[data-kind="${kind}"\\]\\s*\\{\\s*background:\\s*var\\(${token}\\)`).test(themeCss),
    `theme.css 的 .toast[data-kind="${kind}"] 没上 var(${token})：失败与确认还是同一个颜色`,
  );
}

// ---- the toast leaves the way it arrived, and a second one arrives again ----
// 1.13.0 measured the exit under `--ease` — the *arrival* shape — and a 120 ms
// fade went opacity 1 → 0.38 → 0.14 → 0.05 before the node was dropped: 62% of
// the distance in the first frame, so the pill read as blinking off. The old
// scan below claimed an exit "is not an arrival" and then let the arrival curve
// drive it anyway; the curve is now asserted, not exempted.
for (const [p, label] of [
  ["../src/launcher/launcher.css", "启动器"],
  ["../src/settings/settings.css", "设置页"],
]) {
  const css = read(p);
  assert.ok(
    /\.toast\[data-out="true"\]\s*\{[^}]*animation:\s*toast-out\s+var\(--dur-fast\)\s+var\(--ease-exit\)/.test(
      css,
    ),
    `${label}的 toast 退场没用 --ease-exit：120ms 里首帧就走完大半，读作瞬间消失`,
  );
}
// A second message used to reuse the toast node, so `toast-in` never replayed and
// the swap was invisible (`{second:{clicked:true}}` in the 1.13.0 probe). The
// sequence number is the remount key, so the entrance runs again per message.
for (const [p, label] of [
  ["../src/launcher/Launcher.tsx", "启动器"],
  ["../src/settings/Settings.tsx", "设置页"],
]) {
  const src = read(p);
  assert.ok(
    /className="toast"\s+key=\{toastSeq\}/.test(src),
    `${label}的 toast 没按 toastSeq 重挂：连续两条提示里第二条没有入场`,
  );
  assert.ok(
    /setToastSeq\(\(n\) => n \+ 1\)/.test(src),
    `${label}没有推进 toastSeq：key 是常量，重挂永远不会发生`,
  );
  assert.ok(
    /data-renew=\{toastRenew \? "true" : undefined\}/.test(src),
    `${label}的 toast 没标出「这是替换而非首次到达」：重挂只能从 0 重放`,
  );
  assert.ok(
    /const replacing = toastUp\.current && !toastLeaving\.current/.test(src),
    `${label}没区分「替换」与「退场中途再来一条」：两种情况都按同一种入场播`,
  );
}
// A replacement must not blank the pill: remounting at opacity 0 from a settled
// pill is a 1 → 0 frame (measured 1.14.0: 0.99 → 0), a flicker rather than a
// beat. The renewal is a movement only — 3 px back into place, no opacity — so
// the pill cannot blink out even for one frame.
for (const [p, label] of [
  ["../src/launcher/launcher.css", "启动器"],
  ["../src/settings/settings.css", "设置页"],
]) {
  const css = read(p);
  const renew = css.match(/@keyframes\s+toast-renew\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.ok(renew, `${label}缺 @keyframes toast-renew：替换消息只能重放整段入场`);
  assert.ok(
    /translate\(-50%,\s*var\(--rise-row\)\)/.test(renew),
    `${label}的 toast-renew 没有 3px 位移：替换那一刻没有任何动作可读`,
  );
  assert.ok(
    !/opacity/.test(renew),
    `${label}的 toast-renew 动了 opacity：替换时提示条会压暗，读作闪烁`,
  );
  assert.ok(
    /\.toast\[data-renew="true"\]\s*\{\s*animation:\s*toast-renew\s+var\(--dur-fast\)\s+var\(--ease\)/.test(css),
    `${label}的 toast-renew 没按 data-renew 挂上，或没走 --dur-fast 节拍`,
  );
}

// ---- the settings rail says where the current page sits ----
// The tint on the active row answers "which page" but not "where": 14 rows in 4
// groups, and the answer is gone as soon as the rail scrolls. The bar is a child
// of the scroller and placed from the row's own box, so it scrolls with the
// content and never takes part in layout.
const settingsPageCss = read("../src/settings/settings.css");
assert.ok(
  /\.sb-side\s*\{[^}]*position:\s*relative/.test(settingsPageCss),
  ".sb-side 不是 relative：走动指示块会以整页为参照，滚一下就跑到别处",
);
const markCss = settingsPageCss.match(/\.sb-mark\s*\{([^}]*)\}/)?.[1] ?? "";
assert.ok(markCss, "settings.css 缺 .sb-mark：左栏的当前页只有染色，没有位置");
assert.ok(/position:\s*absolute/.test(markCss), ".sb-mark 参与了布局：它会把每一行往下挤");
assert.ok(/width:\s*3px/.test(markCss), ".sb-mark 不是 3px：比左侧边框还细，读作像素误差");
assert.ok(/background:\s*var\(--accent\)/.test(markCss), ".sb-mark 没用强调色：与容器底色分不开");
assert.ok(/pointer-events:\s*none/.test(markCss), ".sb-mark 会截获指针：行首一段点不动");
assert.ok(
  /transition:\s*top\s+var\(--dur-fast\)\s+var\(--ease-in-out\)/.test(markCss),
  ".sb-mark 位移没走 --ease-in-out：落点是「离开一处、落到另一处」，入场曲线首帧会吃掉大半个距离",
);
assert.ok(
  /\.sb-side\[data-mark="true"\]\s+\.sb-mark\s*\{\s*opacity:\s*1/.test(settingsPageCss),
  ".sb-mark 没有随 data-mark 显形：首帧测量完成前它会贴在栏顶闪一下",
);
assert.ok(
  /mark\.style\.top = `\$\{el\.offsetTop\}px`/.test(settingsPageTsx) &&
    /mark\.style\.height = `\$\{el\.offsetHeight\}px`/.test(settingsPageTsx),
  "指示块的位置不是从选中行自身盒子量的：行高一变（四皮肤不同）就错位",
);
assert.ok(
  /rail\.dataset\.mark = "false"/.test(settingsPageTsx),
  "没有选中行时没把 data-mark 关掉：会画出一条指向不存在的当前页的竖条",
);
assert.ok(
  /querySelector<HTMLButtonElement>\('\.sb-nav-item\[data-active="true"\]'\)/.test(settingsPageTsx),
  "指示块找的不是 data-active 的导航行：它跟的可能是一个没被点亮的项",
);
// Fluent paints its own short 16 px bar on ::before; the shared full-row mark
// would put a second line beside it. Only Fluent hides the shared mark.
const fluentMarkCss = settingsCss.match(/\[data-style="fluent"\] \.sb-mark\s*\{([^}]*)\}/)?.[1] ?? "";
assert.ok(
  /display:\s*none/.test(fluentMarkCss),
  "Fluent 没有隐藏共享 .sb-mark：左栏会同时出现整行竖条和 16px 短竖条两条指示线",
);
assert.ok(
  /\[data-style="fluent"\] \.sb-nav-item\[data-active="true"\]::before\s*\{[^}]*width:\s*3px[^}]*height:\s*16px/.test(settingsCss),
  "Fluent 的 16px 短指示条被改掉了：隐藏共享 mark 后选中项会没有任何位置标记",
);
assert.ok(
  !/mask-image/.test(settingsPageCss),
  "设置页左栏仍有 mask-image 渐隐遮罩：窗口高度已按主题适配，遮罩应删除",
);
assert.ok(
  !/railEdge|data-edge-(top|bottom)/.test(settingsPageTsx),
  "设置页仍保留滚动边缘渐隐状态：遮罩删除后这些状态与属性已无消费者",
);
// Material's rail is the tallest fixed column; 56 px tiles with 2 px gaps are
// what lets its 938 px canvas hold all 14 rows without scrolling or a mask.
const materialSideCss = settingsCss.match(/\[data-style="material"\] \.sb-side\s*\{([^}]*)\}/)?.[1] ?? "";
const materialGroupCss = settingsCss.match(/\[data-style="material"\] \.nav-group\s*\{([^}]*)\}/)?.[1] ?? "";
const materialItemCss = settingsCss.match(/\[data-style="material"\] \.sb-nav-item\s*\{([^}]*)\}/)?.[1] ?? "";
assert.ok(/gap:\s*2px/.test(materialSideCss), "Material 左栏组间距不是 2px：938px 画布装不下 14 项");
assert.ok(/gap:\s*2px/.test(materialGroupCss), "Material 左栏行间距不是 2px：938px 画布装不下 14 项");
assert.ok(/height:\s*56px/.test(materialItemCss), "Material 左栏格子高度不是 56px：938px 画布装不下 14 项");

// ---- a state flip answers on the beat of the motion it belongs to ----
// Every rule below was a half-done pair: the thing that moved already had a beat,
// the thing beside it switched in the first frame. Each assertion pins one half to
// the same 120 ms colour beat, so a later edit cannot quietly drop it again.
const navIcCss = settingsPageCss.match(/\.sb-nav-item \.nav-ic svg\s*\{([^}]*)\}/)?.[1] ?? "";
assert.ok(navIcCss, "settings.css 缺 .sb-nav-item .nav-ic svg：四皮肤各自给图标上色，没有一处公共过渡");
assert.ok(
  /transition:\s*color var\(--dur-fast\) var\(--ease\)/.test(navIcCss),
  "左栏图标的着色没跟行底色同拍（--dur-fast/--ease）：图标先到、文字还在路上",
);
const notesCss = launcherCssBody.match(/\.notes textarea\s*\{([^}]*)\}/)?.[1] ?? "";
assert.ok(notesCss, "launcher.css 缺 .notes textarea");
assert.ok(
  /transition:\s*border-color var\(--dur-fast\) var\(--ease\)/.test(notesCss),
  "便签输入框的焦点边框是硬切：旁边的设置页搜索框早就是 120ms 淡入",
);
const renameCss = launcherCssBody.match(/\.rename-modal \.rename-input\s*\{([^}]*)\}/)?.[1] ?? "";
assert.ok(renameCss, "launcher.css 缺 .rename-modal .rename-input");
assert.ok(
  /transition:\s*border-color var\(--dur-fast\) var\(--ease\)/.test(renameCss),
  "重命名输入框的焦点边框是硬切：与另外两处输入框不同拍",
);
// The transition is worthless if the :focus rule it animates to has gone.
for (const src of [launcherCssBody]) {
  assert.ok(/\.notes textarea:focus\s*\{[^}]*border-color/.test(src), "便签输入框已经没有焦点边框了");
  assert.ok(/\.rename-input:focus\s*\{\s*border-color/.test(src), "重命名输入框已经没有焦点边框了");
}
const sliderCss = settingsPageCss.match(/\n\.slider \{\n([^}]*)\}/)?.[1] ?? "";
assert.ok(sliderCss, "settings.css 缺 .slider");
assert.ok(
  /filter var\(--dur-fast\) var\(--ease-in-out\)/.test(sliderCss),
  "总开关关掉时滑块在一帧里变灰：开关在滑、被它管的控件在跳",
);
assert.ok(
  /opacity var\(--dur-fast\) var\(--ease-in-out\)/.test(sliderCss),
  "总开关关掉时滑块的透明度是硬切",
);
const sliderValCss = settingsPageCss.match(/\.slider \.slider-val\s*\{([^}]*)\}/)?.[1] ?? "";
assert.ok(
  /transition:\s*color var\(--dur-fast\) var\(--ease-in-out\)/.test(sliderValCss),
  "滑块的数值颜色没有跟控件同拍变灰",
);
assert.ok(
  /\.slider\[data-off="true"\]\s*\{[^}]*filter:\s*grayscale\(1\)/.test(settingsPageCss),
  "滑块已经没有 data-off 的静默态了：上面的过渡在保护一条不存在的状态",
);

// ---- what a transition is allowed to cover ----
// `transition: all` was still on two controls. For `.hk` the real thing read back
// `transition-prop: all`, so a capture-label swap would animate the button's width
// as well as its ink; `.qs-dir` had the mirror-image problem — it named only
// `background`, so the "this folder is only a guess" dim arrived in one frame and
// every keystroke made the row flinch.
for (const [name, src] of [
  ["settings.css", settingsPageCss],
  ["launcher.css", launcherCssBody],
]) {
  assert.ok(
    !/transition:\s*all\b/.test(src),
    `${name} 里还有 transition: all —— 布局属性也挂上了 120ms，尺寸一变就是拖影`,
  );
}
const qsDirCss = launcherCssBody.match(/\n\.qs-dir \{\n([^}]*)\}/)?.[1] ?? "";
assert.ok(qsDirCss, "launcher.css 缺 .qs-dir");
assert.ok(
  /opacity var\(--dur-fast\) var\(--ease-in-out\)/.test(qsDirCss),
  "QS 目录行的「只是猜测」淡化是硬切：每敲一个字，这一行就在 1 与 0.5 之间闪",
);
assert.ok(
  /\.qs-dir\[data-tentative="true"\]\s*\{[^}]*opacity:\s*0\.5/.test(launcherCssBody),
  "QS 目录行已经没有 data-tentative 的淡化态了：上面那条过渡在保护一个不存在的状态",
);
const chipCss = settingsPageCss.match(/\n\.chip \{\n([^}]*)\}/)?.[1] ?? "";
assert.ok(chipCss, "settings.css 缺 .chip");
for (const prop of ["background-color", "border-color", "color"]) {
  assert.ok(
    new RegExp(`${prop} var\\(--dur-fast\\) var\\(--ease\\)`).test(chipCss),
    `标签的 ${prop} 不在过渡里：${prop} 已经是硬切`,
  );
}
const hkCss = settingsPageCss.match(/\n\.hk \{\n([^}]*)\}/)?.[1] ?? "";
assert.ok(hkCss, "settings.css 缺 .hk");
for (const prop of ["background-color", "border-color", "color", "box-shadow", "opacity"]) {
  assert.ok(
    new RegExp(`${prop} var\\(--dur-fast\\) var\\(--ease\\)`).test(hkCss),
    `热键按钮的 ${prop} 没进过渡：录制环或禁用态会硬切`,
  );
}

console.log(
  `styles: ${IDS.length} 套风格都有外壳与启动器规则；QS 尺寸按皮肤取值；说明五语齐全；` +
    `分区令牌各 8 个值与台账一致；组头偏移与滚动区内距对齐（${padTopSeen.join(" / ")}）；` +
    `动效 ${motionRules} 条全部走令牌（时长 7 档 / 曲线 4 种，离开用 --ease-exit）；` +
    `面板与设置页共用 layer-in（仅 opacity/transform），三族控件有按压反馈；` +
    `一次性提示 4 处走 hint-in/spot-in，按键级表面零占用；` +
    `行入场只在到达时播 1 次（${entranceFrames} 个入场关键帧位移全部走 --rise-*）；` +
    `面板切换按 MODE_ORDER 定方向（脚本飞行，横移 ${themeCss.match(/--slide-panel:\s*(\d+)px/)?.[1]}px，打断从当前位置接管）；` +
    `键盘导航与 120ms 高亮同节拍滚动（scrollIntoView 已清零）；` +
    `一次性反馈单通道三档（ok ${holdOf.ok} / warn ${holdOf.warn} / bad ${holdOf.bad}ms，各带符号）；` +
    `行退场走 --dur-exit 塌陷+淡出（剪贴板/窗口面板，churn 不参与）；` +
    `吸顶边界 1px 淡入（滚动时出现）；` +
    `设置页切页滚动恢复与入场同节拍；` +
    `toast 退场走 --ease-exit、替换消息只轻推 3px 不压暗（不会闪出一帧空白）；` +
    `设置页左栏当前页 3px 走动块（绝对定位、随滚动区走、无选中不画）；` +
    `状态切换与所属动作同拍（左栏图标着色、两处焦点边框、滑块静默与数值）；` +
    `过渡只覆盖显式属性（无 transition: all，QS 目录行的淡化与底色同拍）`,
);
