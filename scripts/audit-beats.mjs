#!/usr/bin/env node
// 节拍审计：回答「这个动效跑在哪一拍上，有没有人验证过」。
//
// 起因（1.20.0）：交互动画攒到第三年，问题不再是「有没有动画」，而是三件静态就能
// 问清的事：
//   死令牌 —— 令牌定义了没人用。`--dur-slow` 从 1.7.30 定义起就一直挂着「暂时没
//            东西用」，于是「跨一屏的滚动也该慢一点」这件事永远没人想起。
//   单节拍 —— 所有滚动共用 `--dur-fast`。一步一行是 120 ms，跨 2000 px 也是
//            120 ms（实测 18 px/帧），那不叫滚动，叫频闪。
//   只淡不位移 —— 整层面板的入场只改 opacity，两层同时淡入时（卡片 × 行）产品
//            读数是乘积，内容「在但发虚」；有位移的入场才读得成「来了」。
//
// 这些都是读代码就能判的，所以进 gate；真实帧序列仍然要跑真机量具（.tmp 里的
// beat.mjs / cold.mjs 之类），两者互补而不是互相替代。
//
// 第五类（1.21.0）：块级条件渲染必须有归属。前四类都在问「写下的动画对不对」，
// 问不到「有没有动画」—— `{open && <div>}` 在 CSS 里没有可查的过渡，任何一条
// 判据都射不到它，所以设置页两处折叠一直瞬开瞬收。
//
// 第十类（1.27.0）：交接。前九类问的是「这一拍对不对」，问不到「两拍之间那一格是不是
// 空的」—— 旧页在同一个 commit 里消失、新页从 opacity 0 起步，中间的空白不是任何一条
// 动画的属性；提示换字时药丸的宽度、入场没走完就退场时从静止态重开，同理。
//
// 第十一类（1.28.0）：同一格换内容。第十类认的是「有名字的旧东西」（一页、一颗药丸）；
// 这一类认容器没动、容器里整块换掉的那种 —— 切面板的 `.body`、被索引打散的分组盒、
// 身份块高度一变就被顶走的预览下半块。判据落在「换之前有没有记账」上。
//
// 用法：node scripts/audit-beats.mjs [--json]
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const json = process.argv.includes('--json');

const theme = read('src/shared/theme.css');
const motion = read('src/shared/motion.ts');
const settings = read('src/settings/Settings.tsx');
const launcherCss = read('src/launcher/launcher.css');
const settingsCss = read('src/settings/settings.css');
const styles = read('src/settings/styles.css');

const findings = [];
const fail = (kind, where, msg) => findings.push({ kind, where, msg });

// --- 1. 死令牌 -------------------------------------------------------------
const declared = [...theme.matchAll(/^\s*(--(?:dur|ease|rise|slide)-[a-z0-9-]+)\s*:/gm)].map((m) => m[1]);
const users = [theme, motion, launcherCss, settingsCss, styles, settings, read('src/launcher/Launcher.tsx')];
for (const token of declared) {
  // 定义那一行不算使用；`var(--x)` 与 TS 里的 readMs("--x") 都算。
  const used = users.some((text) =>
    new RegExp(`var\\(${token}[,)]`).test(text) || new RegExp(`["']${token}["']`).test(text),
  );
  if (!used) fail('dead-token', 'src/shared/theme.css', `${token} 定义了但没有任何使用者`);
}

// --- 2. 滚动节拍必须按距离分档 --------------------------------------------
if (!/export function slowMs\(/.test(motion)) {
  fail('single-beat', 'src/shared/motion.ts', '缺少 slowMs()，滚动只能跑一个节拍');
}
const glide = /export function glideTo\([\s\S]*?\n}/.exec(motion)?.[0] ?? '';
if (!/slowMs\(\)/.test(glide) || !/beatMs\(\)/.test(glide)) {
  fail('single-beat', 'src/shared/motion.ts', 'glideTo() 没有同时引用 slowMs() 与 beatMs()，距离分档丢了');
}
if (!/export function walkTo\(/.test(motion)) {
  fail('single-beat', 'src/shared/motion.ts', '缺少 walkTo()，调用方无法指定与所在层同拍');
}
// 切页回位必须跑在层自己的节拍上，不是指针节拍上。
const restore = /scrollMemo\.current\[active\] \?\? 0,\s*([A-Za-z]+)\(\)/.exec(settings);
if (!restore) {
  fail('single-beat', 'src/settings/Settings.tsx', '切页回位没有指名节拍');
} else if (restore[1] !== 'layerMs') {
  fail('single-beat', 'src/settings/Settings.tsx', `切页回位跑在 ${restore[1]}() 上，应与 layer-in 同拍（layerMs）`);
}

// --- 3. 整层入场必须有位移 -------------------------------------------------
for (const [file, text, names] of [
  ['src/shared/theme.css', theme, ['layer-in', 'spot-in', 'hint-in', 'rise-in']],
  // `mode-side-in` / `mode-back-in` 自 1.26.0 起不存在：面板切换改成脚本飞行
  // （`motion.ts › arriveFlight`），位移在起点帧里，第 9 类判据接着查它。
  ['src/launcher/launcher.css', launcherCss, ['preview-in', 'row-in']],
]) {
  for (const name of names) {
    const block = new RegExp(`@keyframes\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(text)?.[1];
    if (!block) {
      fail('opacity-only', file, `找不到 @keyframes ${name}`);
      continue;
    }
    // 只看 from 帧的位移。整块里出现 `transform: none` 也算「有 transform」，
    // 这正是第一版放过 `layer-in` 被摘掉位移的原因（反证：删掉 from 的
    // transform 后审计仍绿）——判据必须是「起点不是 none」。
    const start = /from\s*\{([^}]*)\}/.exec(block)?.[1] ?? '';
    if (!/transform\s*:\s*(?!none)(translate|scale|rotate|matrix)/.test(start)) {
      fail('opacity-only', file, `@keyframes ${name} 的起帧只有透明度，没有位移`);
    }
  }
}

// --- 4. 每一处「给状态让位」的动画都必须尊重 reduced motion ----------------
// 直接读 still() 或把行走委托给读了它的 walkTo() 都算。
for (const [file, text] of [
  ['src/shared/motion.ts', motion],
]) {
  for (const fn of ['glideTo', 'walkTo', 'exitRow']) {
    const body = new RegExp(`export function ${fn}\\([\\s\\S]*?\\n}`).exec(text)?.[0];
    if (body && !/still\(\)/.test(body) && !/walkTo\(/.test(body)) {
      fail('ignores-still', file, `${fn}() 没有读 still()，关掉动效后仍会自己动`);
    }
  }
}

// --- 5. 块级条件渲染必须有归属 ---------------------------------------------
// 前三类都在问「写下的动画对不对」，问不到「有没有动画」：`{open && <div>}`
// 这种挂载在 CSS 里没有可查的过渡，它不在任何一条判据的射程内，于是设置页
// 的两处折叠一直瞬开瞬收 —— 箭头转 190 ms，本体 0 ms，下面的卡片一帧被推下去
// 172 px（1.20.0 实测）。这类块的归属只有三种，必须在代码里写明：
//   beat:mount    自己带入场帧（CSS animation）
//   beat:collapse 交给 <Collapse>，走高度节拍 — 但那样代码里已经不是条件渲染，
//                 所以这条只用于「包着 Collapse 的条件渲染」这类转述
//   beat:instant  瞬时就是对的，后面必须跟一句理由
// 内联元素（span/img/kbd…）不判：它们跟着所在行的节拍走，本身没有「到来」的语义。
const INLINE_TAGS = new Set(['span', 'b', 'em', 'i', 'strong', 'code', 'kbd', 'svg', 'br', 'img']);
const cssPool = [theme, launcherCss, settingsCss, styles, read('src/settings/styles.css')].join('\n');
const mountFiles = ['src/launcher/Launcher.tsx', 'src/settings/Settings.tsx', 'src/shared/UpdateActions.tsx'];
// A comment is allowed between the condition and the element: the footer's undo
// strip is written `{undo ? (` then a three-line comment then `<div className=
// "undo">`, and the old pattern stopped at the `(` — so the strip was never
// judged at all. Whether it passes is not the point; a hole in the audit hides
// the next block written that way too.
const MOUNT_RE = /\{\s*([^{}\n]{1,90}?)\s*(?:&&|\?)\s*\(?\s*\n?\s*(?:\/\/[^\n]*\n\s*)*<([a-z][a-z0-9]*)([^>]*)/g;

/** 元素上的字面量 class 里，有哪一个在 CSS 里声明了 animation。 */
function animatedClass(attrs) {
  const m = /className="([^"]*)"/.exec(attrs);
  if (!m) return null;
  for (const cls of m[1].split(/\s+/).filter(Boolean)) {
    const hit = new RegExp(`\\.${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^{}]*\\{[^}]*animation\\s*:\\s*(?!none)`).test(
      cssPool,
    );
    if (hit) return cls;
  }
  return "";
}

for (const file of mountFiles) {
  const text = read(file);
  const lines = text.split('\n');
  for (const m of text.matchAll(MOUNT_RE)) {
    const tag = m[2];
    if (INLINE_TAGS.has(tag)) continue;
    const line = text.slice(0, m.index).split('\n').length;
    const above = `${lines[line - 2] ?? ''}\n${lines[line - 1] ?? ''}`;
    if (/beat:(mount|collapse|instant)/.test(above)) {
      if (/beat:instant/.test(above) && !/beat:instant[^\n]{0,4}[—:：-]\s*\S{4,}/.test(above)) {
        fail('mount-no-reason', file, `第 ${line} 行标了 beat:instant 但没写理由`);
      }
      continue;
    }
    if (animatedClass(m[3])) continue;
    fail('mount-no-beat', file, `第 ${line} 行 <${tag}> 是条件渲染，却既没有入场帧也没声明 beat:`);
  }
}

// --- 6. 浮层与「挤压内容的条」关掉时必须有退场 ------------------------------
// 第五类只问「来」：条件渲染有没有归属。它放过了另一半——`{x && (
// <div className="scrim">)}` 的关闭路径是 `setX(null)`，一次提交节点就没了，入场
// 的 `fade-in` / `pop-in` 在画面上找不到对手（1.22.0 实测：Escape 关菜单，遮罩与
// 面板同帧消失，零中间帧；更新条同理，列表一下上移 40 px）。所以判据落在元素
// 本身，而不是它所在的块：任何一个 `scrim` / `upd-panel` 的标签里都必须有
// `data-leaving`（JS 侧由 `useLayerState` / `exitRow` 驱动），CSS 里必须有对应
// 的退场帧，两者缺一都算没做完。
const launcherTsx = read('src/launcher/Launcher.tsx');
const EXIT_LAYER_CLASSES = new Set(['scrim', 'upd-panel']);
let exitLayers = 0;
for (const m of launcherTsx.matchAll(/<div[^>]*className="([^"]*)"[^>]*>/g)) {
  // 按 class 词比，不按子串：`upd-panel-body` 只是条里的内容，不是条本身。
  if (!m[1].split(/\s+/).some((c) => EXIT_LAYER_CLASSES.has(c))) continue;
  exitLayers += 1;
  const line = launcherTsx.slice(0, m.index).split('\n').length;
  if (!/data-leaving=/.test(m[0])) {
    fail('layer-no-exit', 'src/launcher/Launcher.tsx', `第 ${line} 行的「${m[1]}」没有 data-leaving，关掉时是硬切`);
  }
}
if (exitLayers === 0) {
  // 判据自己也要有人验证：选择器写错时这里会静默通过。
  fail('layer-no-exit', 'src/launcher/Launcher.tsx', '一个 scrim / upd-panel 都没找到，第 6 类判据失去对象');
}
for (const sel of ['.scrim[data-leaving="true"]', '.upd-panel[data-leaving="true"]', '@keyframes fade-out', '@keyframes pop-out']) {
  if (!launcherCss.includes(sel)) {
    fail('layer-no-exit', 'src/launcher/launcher.css', `缺少 ${sel}，退场帧没写`);
  }
}

// --- 7. 同一个位置换了一份内容，必须有换值帧 --------------------------------
// 前六类问的都是「有没有东西来 / 有没有东西走」。它们全都放过了第三种变化：
// 块没动、没来也没走，只是里面的字换了。预览面板的姓名/类型/大小/路径、底部
// 计数、快速切换的分组标题都是这一类 —— 用 ↓ 换一行，一帧之内整块内容变成另一
// 份（1.24.0 基线实测：`.hero` / `.meta` / `.meta .v` 的 animationName 全是
// none，两个采样点之间文字已经换掉了）。CSS 侧无从判断「字变了」，所以判据落
// 在机制上：这些块必须以值作 key，换值即重挂，重挂即播 `swap-in`。
// 哪些块算「值块」是写死的清单，不是猜的：清单里每一条都要求（a）JSX 里同
// className 的元素带 key=，（b）CSS 里有对应选择器的 animation 声明。清单为空、
// 或者一条都没命中的时候判据自己失败，免得选择器写错后静默通过。
const REVALUE_CLASSES = ['hero', 'thumb', 'meta', 'qs-head-text', 'stat-live', 'fav-n'];
// 每个值块自己在哪个标签上，写清楚：列表行里也有一个 `<span className="meta">`
// （行标题那一排小字），它随整行重挂，不是「原位换值」那个对象。
const REVALUE_TAG = {
  hero: 'div',
  thumb: 'div',
  meta: 'div',
  'qs-head-text': 'span',
  'stat-live': 'span',
  'fav-n': 'span',
};
const REVALUE_CSS = ['.preview .hero', '.preview .thumb', '.preview .meta', '.qs-head-text', '.foot .stat-live', '.fav-head .fav-n'];
const revalueHits = new Map(REVALUE_CLASSES.map((c) => [c, 0]));
// className 必须整串就是那个 class，避免把 `meta2` 也算进来。
const REVALUE_RE = /<(div|span)([^>]*?)className="([a-z0-9-]+)"([^>]*?)>/g;
for (const m of launcherTsx.matchAll(REVALUE_RE)) {
  if (!REVALUE_CLASSES.includes(m[3]) || REVALUE_TAG[m[3]] !== m[1]) continue;
  revalueHits.set(m[3], revalueHits.get(m[3]) + 1);
  const line = launcherTsx.slice(0, m.index).split('\n').length;
  if (!/\skey=/.test(m[2] + m[4])) {
    fail('value-no-beat', 'src/launcher/Launcher.tsx', `第 ${line} 行的「${m[3]}」没以值作 key，换内容时是硬替换`);
  }
}
for (const [cls, n] of revalueHits) {
  if (n === 0) fail('value-no-beat', 'src/launcher/Launcher.tsx', `一个「${cls}」都没找到，第 7 类判据失去对象`);
}
// 1.25.0：同一族在设置窗口里也有，而第七类原先只认启动器的五个 class ——
// 「条上的数字换了」这种形态在设置页（四处清单计数、已启用 m/n、共 n 项）根本
// 不在射程内，改了也不会有人报。
const REVALUE_SETTINGS = ['list-count-v', 'acc-meta-v'];
const revalueSettingsHits = new Map(REVALUE_SETTINGS.map((c) => [c, 0]));
for (const m of settings.matchAll(REVALUE_RE)) {
  if (!REVALUE_SETTINGS.includes(m[3]) || m[1] !== 'span') continue;
  revalueSettingsHits.set(m[3], revalueSettingsHits.get(m[3]) + 1);
  const line = settings.slice(0, m.index).split('\n').length;
  if (!/\skey=/.test(m[2] + m[4])) {
    fail('value-no-beat', 'src/settings/Settings.tsx', `第 ${line} 行的「${m[3]}」没以值作 key，换内容时是硬替换`);
  }
}
for (const [cls, n] of revalueSettingsHits) {
  if (n === 0) fail('value-no-beat', 'src/settings/Settings.tsx', `一个「${cls}」都没找到，第 7 类判据在设置页失去对象`);
}
if (!/^@keyframes\s+swap-in\s*\{/m.test(theme)) {
  fail('value-no-beat', 'src/shared/theme.css', '缺少 @keyframes swap-in，换值帧没写');
}
// 注释先剥掉，否则注释里的选择器会被当成规则的一部分拼进选择器列表。
const cssBare = launcherCss.replace(/\/\*[\s\S]*?\*\//g, '');
for (const sel of REVALUE_CSS) {
  // 选择器可以写成组（`.preview .hero, .preview .thumb, ... { ... }`），所以按
  // 「规则块的选择器列表里有没有这一条 + 块体里是不是 swap-in」判，不按整行文本。
  const rules = [...cssBare.matchAll(/([^{}]+)\{([^}]*)\}/g)];
  const ok = rules.some(
    ([, sels, body]) => /animation\s*:\s*swap-in/.test(body) && sels.split(',').map((s) => s.trim()).includes(sel),
  );
  if (!ok) {
    fail('value-no-beat', 'src/launcher/launcher.css', `${sel} 没有声明 animation: swap-in`);
  }
}
const settingsCssBare = settingsCss.replace(/\/\*[\s\S]*?\*\//g, '');
for (const sel of ['.list-count-v', '.acc-meta-v']) {
  const rules = [...settingsCssBare.matchAll(/([^{}]+)\{([^}]*)\}/g)];
  const ok = rules.some(
    ([, sels, body]) => /animation\s*:\s*swap-in/.test(body) && sels.split(',').map((s) => s.trim()).includes(sel),
  );
  if (!ok) {
    fail('value-no-beat', 'src/settings/settings.css', `${sel} 没有声明 animation: swap-in`);
  }
}

// --- 8. 「条」必须常驻收放，不许条件渲染 ------------------------------------
// 第七类管「块里的字换了」，管不到「块本身来去」。可有一类节点既不是浮层也不是
// 列表行：它横在内容流里，高度/宽度会推开别人 —— 收藏夹那条、快速切换的分组
// 标题、清单工具栏里的「显示 n / 总数 条」。它们如果是条件渲染，开与关就是一帧
// 的差：1.24.0 实测查到第一个字时收藏带直接没了，列表整块上移 80 px，清空时又
// 一帧跳回去。所以这类条必须常驻，空态只改 `data-empty`，CSS 里必须有对应的
// 折叠规则。第五类管不到它们：inline 的 span 它不判，块级那条又只看得到带
// animation 的 class。
const STRIPS = [
  { cls: 'qs-head', text: launcherTsx, file: 'src/launcher/Launcher.tsx', css: cssBare, cssFile: 'src/launcher/launcher.css' },
  { cls: 'fav-block', text: launcherTsx, file: 'src/launcher/Launcher.tsx', css: cssBare, cssFile: 'src/launcher/launcher.css' },
  {
    cls: 'list-count',
    text: settings,
    file: 'src/settings/Settings.tsx',
    css: settingsCssBare,
    cssFile: 'src/settings/settings.css',
  },
];
for (const { cls, text, file, css, cssFile } of STRIPS) {
  let seen = 0;
  for (const m of text.matchAll(/<([a-z][a-z0-9]*)([^>]*?)>/g)) {
    const clsAttr = /className="([^"]*)"/.exec(m[2]);
    if (!clsAttr || !clsAttr[1].split(/\s+/).includes(cls)) continue;
    seen += 1;
    if (!/\sdata-empty=/.test(m[0])) {
      const line = text.slice(0, m.index).split('\n').length;
      fail('strip-no-fold', file, `第 ${line} 行的「${cls}」没有 data-empty，空态只能靠挂载/卸载，内容会被推开`);
    }
    // 有 data-empty 也不够：`{n > 0 && <div className="strip" data-empty=…>}` 仍然
    // 是挂载/卸载，只改属性等于什么也没改。所以条件渲染本身要判掉。
    const before = text.slice(0, m.index);
    if (/\{\s*[^{}\n]{1,90}(?:&&|\?)\s*\(?\s*$/.test(before)) {
      const line = before.split('\n').length;
      fail('strip-no-fold', file, `第 ${line} 行的「${cls}」是条件渲染，条必须常驻、只改 data-empty`);
    }
  }
  if (seen === 0) fail('strip-no-fold', file, `一个「${cls}」都没找到，第 8 类判据失去对象`);
  if (!css.includes(`.${cls}[data-empty="true"]`)) {
    fail('strip-no-fold', cssFile, `缺少 .${cls}[data-empty="true"]，空态没有折叠规则`);
  }
  // 常驻还不够：折叠要「按内容高度算」，而 flex 轨道（`1fr`）的最小值就是内容
  // 本身。1.26.0 第一条包的实测：`grid-template-rows: 0fr` 的轨道解析成 43 px
  // （标题 30 px + 12 px 的卡片），于是折叠第一步先把字横着切掉，之后才渐隐 ——
  // 收起时看到的是「字被切一半再消失」。轨道必须写 `minmax(0, …)`，且高度要有
  // 东西承担：卡片不能直接 map 那份第一个字就打空的列表。
  if (cls === 'fav-block') {
    if (
      !/grid-template-rows:\s*minmax\(0,\s*1fr\)/.test(css) ||
      !/grid-template-rows:\s*minmax\(0,\s*0fr\)/.test(css)
    ) {
      fail('strip-no-fold', cssFile, '收藏带的轨道不是 minmax(0, …)：flex 轨道的最小值是内容，折叠第一步会被切到 ~43 px');
    }
    if (!/const favShown = /.test(text) || !/\{favShown\.map\(/.test(text)) {
      fail('strip-no-fold', file, '收藏卡片直接 map 了会打空的列表：折叠时没有内容承担高度，字会先被切开');
    }
  }
}

// --- 9. 离开有离开的曲线，被打断从当前位置接管 ------------------------------
// 前八类都只问「有没有这一拍」。这一类问两件只有读代码才看得见的事：
//   曲线错族 —— 全线 17 处退场曾经和入场共用一条 `ease-in-out`。入场要「落定」，
//     退场要「走掉」，同一条曲线让两边各读错一半（1.26.0 才把族拆开）。判据落在
//     元素属性上，不落在某一条规则上：凡是 `data-leaving` / `data-out` 的规则，以及
//     所有 `*-out` 帧的使用处，曲线都必须是 `--ease-exit`。
//   打断回起点 —— `.body` 是所有面板共用的一格，CSS animation 每次重放都从 `from`
//     帧起步：第二次切换落在第一次还没走完的时候，半到的面板被打回 opacity 0 与
//     8 px 外侧（1.25.0 实测 0.855 / 1.16 px → 下一帧 0 / −8 px，就是一次闪）。
//     所以 `.body[data-dir]` 不许再挂 animation，接管必须发生在脚本里、且必须
//     「先读当前值再 cancel」——顺序反了读到的就是样式表静止态，等于没接管。
const EXIT_RULES = new Set(['[data-leaving="true"]', '[data-out="true"]']);
const EXIT_FRAMES = ['fade-out', 'pop-out', 'card-out', 'toast-out', 'progress'];
let exitRuleSeen = 0;
for (const [file, text, bare] of [
  ['src/launcher/launcher.css', launcherCss, cssBare],
  ['src/settings/settings.css', settingsCss, settingsCssBare],
]) {
  for (const [, sels, body] of bare.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const list = sels.split(',').map((s) => s.trim());
    const isExit = list.some((s) => [...EXIT_RULES].some((attr) => s.includes(attr)));
    if (!isExit) continue;
    exitRuleSeen += 1;
    if (!/var\(--ease-exit\)/.test(body)) {
      fail('exit-curve', file, `「${list[0]}」这条退场没用 var(--ease-exit)`);
    }
  }
  for (const m of text.matchAll(/animation:\s*([a-z-]+)\s+([^;}]+)/g)) {
    if (!EXIT_FRAMES.includes(m[1]) || m[1] === 'progress') continue;
    if (!/var\(--ease-exit\)/.test(m[2])) {
      fail('exit-curve', file, `「${m[1]}」的使用处没走 var(--ease-exit)：${m[2].trim()}`);
    }
  }
}
if (exitRuleSeen < 8) {
  // 现在有 10 处；少于 8 说明选择器写错或规则被整段删了，判据会静默放过。
  fail('exit-curve', 'src/launcher/launcher.css', `只找到 ${exitRuleSeen} 条退场规则，第 9 类判据失去对象`);
}
if (/\.body\[data-dir[^\]]*\]\s*\{[^}]*animation\s*:/.test(cssBare)) {
  fail('interrupt-restart', 'src/launcher/launcher.css', '`.body[data-dir]` 又挂了 animation：打断会从 from 帧重启');
}
if (!/arriveFlight\(el, side \* lengthOf\("--slide-panel"/.test(launcherTsx)) {
  fail('interrupt-restart', 'src/launcher/Launcher.tsx', '切面板没有走 arriveFlight()：接管不在脚本里');
}
const flight = /export function arriveFlight\([\s\S]*?\n\}/.exec(motion)?.[0] ?? '';
if (!/export function interruptMs\(\)/.test(motion) || !/readMs\("--dur-interrupt"/.test(motion)) {
  fail('interrupt-restart', 'src/shared/motion.ts', '缺 interruptMs()（读 --dur-interrupt）：打断没有自己的一拍');
}
if (!flight) {
  fail('interrupt-restart', 'src/shared/motion.ts', '缺 arriveFlight()：面板接管没有实现');
} else {
  const readAt = flight.indexOf('const here');
  const cancelAt = flight.indexOf('flight?.cancel()');
  if (readAt < 0 || cancelAt < 0 || readAt > cancelAt) {
    fail('interrupt-restart', 'src/shared/motion.ts', 'arriveFlight 没先读当前值再 cancel：读到的会是静止态，接管等于没做');
  }
  if (!/playState === "running"/.test(flight)) {
    fail('interrupt-restart', 'src/shared/motion.ts', 'arriveFlight 没判断自己在不在飞：首次到达和打断跑同一拍');
  }
}

// --- 10. 两拍之间那一格不是空的 -------------------------------------------
// 第九类管「一拍之内」，这一类管「两拍之间」。三处实测都在 1.26.0：
//   切页空白 —— `.sb-pane` 以页 id 为 key，旧页在同一个 commit 里消失，新页从
//     `layer-in` 的 opacity 0 起步：旧页 60 ms 就没了，新页到 72 ms 还是 0。
//     交接要有一张旧页的影子（clone，不重渲染 —— 重渲染会把页面的副作用跑两遍）。
//   提示换字 —— 文案一次 commit 换掉，药丸的盒子也一次换掉：86 px → 122 px，
//     两边各弹 18 px，而 `toast-renew` 的 3 px 推背还在说「同一颗药丸」。
//   退场重开 —— `fade-out` 只写终态，CSS 从元素 base（opacity 1）起步：入场没走完
//     就关，实测 0.764 → 1.000 回到满不透明再退，等于闪一下。
const paint = /function paintGhost\([\s\S]*?\n}/.exec(motion)?.[0] ?? '';
if (!paint) {
  fail('hand-over', 'src/shared/motion.ts', '缺 paintGhost()：切页 / 切面板都没有旧内容的影子');
} else {
  if (!/cloneNode\(true\)/.test(paint)) {
    fail('hand-over', 'src/shared/motion.ts', '影子不是 clone：要么没交接，要么把页面的副作用跑了两遍');
  }
  if (!/removeAttribute\("id"\)/.test(paint)) {
    fail('hand-over', 'src/shared/motion.ts', '影子没摘 id：文档里会出现重复 id');
  }
  if (!/Math\.min\(box\.right, clip\.right\)/.test(paint)) {
    fail('hand-over', 'src/shared/motion.ts', '影子没裁到给定的可见框：比工作区高的块会画到标题栏上');
  }
  if (!/scrollTop > 0/.test(paint) || !/scrollTop = n\.scrollTop/.test(paint)) {
    fail('hand-over', 'src/shared/motion.ts', '影子没抄滚动位置：半卷的列表会从顶部重画一遍');
  }
  if (!/exitMs\(\)/.test(paint) || !/--ease-exit/.test(paint)) {
    fail('hand-over', 'src/shared/motion.ts', '影子没走 --dur-exit / --ease-exit：退场族不一致');
  }
}
if (!/export function ghostPane\([\s\S]{0,200}?"pane-ghost"/.test(motion)) {
  fail('hand-over', 'src/shared/motion.ts', 'ghostPane 没把 pane-ghost 这个类名交下去：量具认不出切页影子');
}
if (!/export function ghostBlock\([\s\S]{0,200}?"block-ghost"/.test(motion)) {
  fail('hand-over', 'src/shared/motion.ts', 'ghostBlock 没把 block-ghost 这个类名交下去：量具认不出切面板影子');
}
for (const fn of ['ghostPane', 'ghostBlock']) {
  const body = new RegExp(`export function ${fn}\\([\\s\\S]*?\\n}`).exec(motion)?.[0] ?? '';
  if (body && !/still\(\)/.test(body)) {
    fail('hand-over', 'src/shared/motion.ts', `${fn} 没尊重动效开关：关掉动效还会留一张图`);
  }
}
if (!/showPage\(it\.id\)/.test(settings)) {
  fail('hand-over', 'src/settings/Settings.tsx', '导航没有走 showPage()：切页还是直接 setActive');
}
if (!/const showPage = useCallback\([\s\S]{0,400}?ghostPane\(contentRef\.current\)/.test(settings)) {
  fail('hand-over', 'src/settings/Settings.tsx', 'showPage() 没调 ghostPane()：切页仍会空一格');
}
if (!/flushSync\(\(\) => setActive\(id\)\)/.test(settings)) {
  fail('hand-over', 'src/settings/Settings.tsx', '全页走查不再直写 setActive：十四页会被影子逐页闪出来');
}

const widthFlight = /export function widthFlight\([\s\S]*?\n}/.exec(motion)?.[0] ?? '';
if (!widthFlight) {
  fail('hand-over', 'src/shared/motion.ts', '缺 widthFlight()：提示换字时宽度还是一帧跳');
} else {
  if (!/\$\{from\}px/.test(widthFlight) || !/\$\{to\}px/.test(widthFlight)) {
    fail('hand-over', 'src/shared/motion.ts', 'widthFlight 没在旧宽和新宽之间插值');
  }
  if (!/beatMs\(\)/.test(widthFlight)) {
    fail('hand-over', 'src/shared/motion.ts', 'widthFlight 没走 --dur-fast：和 3 px 推背不同拍');
  }
  if (!/textOverflow = "clip"/.test(widthFlight)) {
    fail('hand-over', 'src/shared/motion.ts', 'widthFlight 没把省略号让开：撑开过程中会闪一个「…」');
  }
}
for (const [file, text] of [
  ['src/launcher/Launcher.tsx', launcherTsx],
  ['src/settings/Settings.tsx', settings],
]) {
  if (!/widthFlight\(pillRef\.current, pillFrom\.current\)/.test(text)) {
    fail('hand-over', file, '替换提示时没调 widthFlight()：宽度一帧跳变');
  }
  if (!/pillFrom\.current = replacing \?/.test(text)) {
    fail('hand-over', file, '没在换字前量旧宽：量到的是新宽，插值等于没做');
  }
  if (!/<div className="toast"[^>]*ref=\{pillRef\}/.test(text)) {
    fail('hand-over', file, '`.toast` 没挂 pillRef：量不到自己的盒子');
  }
}

const leaveFrom = /export function exitFromHere\([\s\S]*?\n}/.exec(motion)?.[0] ?? '';
if (!leaveFrom) {
  fail('hand-over', 'src/shared/motion.ts', '缺 exitFromHere()：入场没走完就退场会先跳回满不透明');
} else {
  const readAt = leaveFrom.indexOf('getComputedStyle(el).opacity');
  const flyAt = leaveFrom.indexOf('el.animate');
  if (readAt < 0 || flyAt < 0 || readAt > flyAt) {
    fail('hand-over', 'src/shared/motion.ts', 'exitFromHere 没先读当前不透明度再起飞');
  }
  if (!/playState === "running"/.test(leaveFrom)) {
    fail('hand-over', 'src/shared/motion.ts', 'exitFromHere 不幂等：层层挂数据会被重复接管');
  }
  if (!/here > 0\.985/.test(leaveFrom)) {
    fail('hand-over', 'src/shared/motion.ts', 'exitFromHere 没跳过已落定的层：正常关闭也会被脚本再接管一次');
  }
  if (!/--ease-exit/.test(leaveFrom)) {
    fail('hand-over', 'src/shared/motion.ts', 'exitFromHere 没走 --ease-exit：退场族不一致');
  }
  if (!/from\?: number/.test(leaveFrom)) {
    fail('hand-over', 'src/shared/motion.ts', 'exitFromHere 不收调用方量好的起点：属性落地后再读只会读到 1.000');
  }
  if (!/export function opacitySnapshot\(/.test(motion)) {
    fail('hand-over', 'src/shared/motion.ts', '缺 opacitySnapshot()：入场没收完就关的量不到真实起点');
  }
}
const layerState = read('src/shared/layerState.ts');
if (!/forEach\(\(el\) => exitFromHere\(el, from\.get\(el\)\)\)/.test(layerState)) {
  fail('hand-over', 'src/shared/layerState.ts', '层开始退场时没把手上的节点交给 exitFromHere()');
}
if (!/held\.current = opacitySnapshot\(\)[\s\S]{0,40}setLeaving\(true\)/.test(layerState)) {
  fail('hand-over', 'src/shared/layerState.ts', '快照没在 setLeaving(true) 之前取：属性落地后读到的是退场的首帧');
}

// --- 11. 同一格换内容：格子不动，格里那份要有交接 -------------------------
// 第十类管的是「一页换一页」「一颗药丸换一句话」——那两处的旧东西有名字（页、提示），
// 留一张影子、带一拍宽度就够了。这一类管的是第三种换法：**容器没动，容器里整块换了**。
//   切面板 —— `.body` 是所有面板共用的一格，`arriveFlight` 管的是这一格自己的入场；
//     格里那份在同一个 commit 里被摘掉，格子带着 opacity 0 站在那儿，实测 54 ms 空着。
//   筛选 —— 结果行的外层分组盒以 `head:${raw}:${i}` 作 key，索引一动整盒重挂，盒里的
//     行跟着全部重建：1.28.0 基线 60 行里只有 8 个 DOM 节点活下来。行本身早就是
//     `key={h.id}`，被索引打散的是外面的盒子 —— 所以「同一个格子换内容」在线上是真的。
//   预览下半块 —— 身份块高度一变，下面两块被顶走，一帧完成（216.0 → 234.3 px）。
// 三处都判在「换之前有没有记账」上，而不是判某一条动画：静态肯认的是机制，具体读数
// 靠真机量具。
const enterBody = /const enterMode = \([\s\S]*?\n  \};/.exec(launcherTsx)?.[0] ?? '';
if (!enterBody) {
  fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '找不到 enterMode()：第 11 类判据失去对象');
} else {
  const ghostAt = enterBody.indexOf('ghostBlock(bodyRef.current)');
  const commitAt = enterBody.indexOf('setMode(target)');
  // 三种失败各报一条，不叠报：影子没留 / 留晚了 / 留在了错的分支上。
  if (ghostAt < 0) {
    fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '切面板没调 ghostBlock()：旧面板在同一个 commit 里被摘掉，格子空一格');
  } else if (commitAt >= 0 && ghostAt > commitAt) {
    fail('reflow-hand-over', 'src/launcher/Launcher.tsx', 'ghostBlock() 写在 setMode() 之后：影子量到的是新内容');
  } else if (!/if \(target !== mode\)[\s\S]{0,800}ghostBlock\(bodyRef\.current\)/.test(enterBody)) {
    fail('reflow-hand-over', 'src/launcher/Launcher.tsx', 'ghostBlock() 不在「真的换面板」那一条分支里：同一面板重复调用会白留一张影子');
  }
}
// 同样只报一条：key 带索引，或者根本没按分节取。
if (/head:\$\{raw\}:\$\{i\}/.test(launcherTsx)) {
  fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '分组盒的 key 又带上了索引：索引一动整盒重挂，盒里的行全部重建');
} else if (!/head:\$\{raw\}#\$\{n\}/.test(launcherTsx)) {
  fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '分组盒的 key 没按分节本身取：行集一变就要整片重排');
}
if (!/out\.push\(\{ key: h\.id, hit: h, i \}\)/.test(launcherTsx)) {
  fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '行没有以命中 id 记账：同一行换了位置就当成新行');
}
if (!/data-row-id=\{hit\.id\}/.test(launcherTsx)) {
  fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '`.row` 没有 data-row-id：量具分不清「同一个格子」和「另一个格子」');
}

const preview = /function PreviewPanel\([\s\S]*?\n}\n/.exec(launcherTsx)?.[0] ?? '';
if (!preview) {
  fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '找不到 PreviewPanel：第 11 类判据失去对象');
} else {
  const stacks = preview.split('ref={stackRef}').length - 1;
  if (stacks < 3) {
    fail('reflow-hand-over', 'src/launcher/Launcher.tsx', `只有 ${stacks} 个分支把下半块放进 .preview-stack：剩下的分支换内容时还会一帧顶走`);
  }
  if (!/stackFrom\.current = now;/.test(preview) || !/const dy = from - now;/.test(preview)) {
    fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '下半块没有成对记 rect：位移没有被记账，归零等于没做');
  }
  if (!/playState === "running"/.test(preview)) {
    fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '接管一个还在飞的位移时不看它在不在飞：连按 ↓ 会往回跳');
  }
  if (!/beatMs\(\)/.test(preview) || !/curveOf\("--ease"/.test(preview)) {
    fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '下半块的位移没跑令牌：和块自己的 swap-in 不同拍');
  }
  if (!/still\(\)/.test(preview)) {
    fail('reflow-hand-over', 'src/launcher/Launcher.tsx', '下半块的位移没读 still()：关掉动效还会动');
  }
}
if (!/\.preview-stack\s*\{[^}]*flex-direction:\s*column/.test(cssBare)) {
  fail('reflow-hand-over', 'src/launcher/launcher.css', '缺 .preview-stack 的纵向布局：字段与动作不再共用一个被顶走的盒子');
}
if (!/\.shell\[data-preview="bottom"\] \.preview-stack\s*\{[^}]*flex-direction:\s*row/.test(cssBare)) {
  fail('reflow-hand-over', 'src/launcher/launcher.css', '底部停靠时 .preview-stack 没横过来：窄条里字段与动作会叠成一列');
}

// 12. 关第二次就立刻关。退场一启动，这次关闭就已经决了；同一入口再点一次是
//     「别等了，马上关」，不是撤销。`busy` 里 `return` 等于把按钮按掉一个节拍：
//     1.27.0 上量到点击 t=590、层到 t=707 才消失，117 ms 里界面毫无反应。
//     落终态时还必须把在跑的退场计时器停掉，否则这一拍过完旧 timer 再写一次。
//     反证三条，各只红一条：把 `commit(null)` 改回 `return` → 「又被 return 吞」；
//     把 busy 分支整段删掉 → 「没落终态」；把 commit 里的 `cancel()` 删掉 →
//     「没停退场计时器」。
{
  const layerState = read('src/shared/layerState.ts');
  const setBody = /const set = useCallback<LayerSet<T>>\([\s\S]*?\n    \[[\s\S]{0,40}?\n  \);/.exec(layerState)?.[0] ?? '';
  if (!setBody) {
    fail('close-ack', 'src/shared/layerState.ts', '找不到 set()：第 12 类判据失去对象');
  }
  // 「被 return 吞」与「没落终态」是同一件事的两面，合成一条报：否则一处退步
  // 会红两行，读的人会以为是两个问题。
  const swallows = /if \(busy\.current\)\s*return;/.test(setBody);
  const closesNow = /if \(busy\.current\)\s*\{[\s\S]{0,200}?commit\(null\)/.test(setBody);
  if (swallows || !closesNow) {
    fail('close-ack', 'src/shared/layerState.ts', '退场挂起期的第二次关闭被吞掉或还在等剩余节拍：它得马上落终态');
  }
  const commitBody = /const commit = useCallback\([\s\S]*?\n    \[/.exec(layerState)?.[0] ?? '';
  if (!commitBody) {
    fail('close-ack', 'src/shared/layerState.ts', '找不到 commit()：落终态时清不掉在跑的退场计时器');
  }
  if (!/cancel\(\)/.test(commitBody)) {
    fail('close-ack', 'src/shared/layerState.ts', 'commit() 没停退场计时器：立即关之后旧 timer 还会把同一个层再关一次');
  }
}

// 13. 选中的来去两拍。选中色是同一块底色在行间搬家：来的时候可以补间（`--dur-fast`），
//     走的时候必须已经走完（`--dur-exit`）—— 两端都用快拍时，按住 ↓↑ 会让两行同时带色，
//     列表读起来像「选中了两个」。这条在 1.22.0 就写成了实现（launcher 注释里解释了原因），
//     但判据一直只认「有没有这个过渡」，没有一条钉住「两拍不同长」。
//     焦点环是反向的约定：`.sb-nav-item:focus-visible` 来去都瞬时（K-214），给它补过渡会
//     同时留下两个环 —— 所以这里要求它**没有** transition。
//     反证三条，各只红一条：删掉 `.row` 的 background 过渡 / 把出改成 `--dur-fast` /
//     给 `.sb-nav-item:focus-visible` 加一行 transition。
{
  const blocks = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const rule = (css, sel) => {
    const hit = blocks(css).find((m) => m[1].split(',').some((s) => s.trim() === sel));
    return hit ? hit[2] : '';
  };
  const rowBase = rule(cssBare, '.row');
  if (!rowBase) {
    fail('selection-beat', 'src/launcher/launcher.css', '找不到 `.row` 基础规则：第十三类判据失去对象');
  } else if (!/transition:\s*background var\(--dur-fast\)/.test(rowBase)) {
    fail('selection-beat', 'src/launcher/launcher.css', '`.row` 的底色没有入拍：选中色会瞬切');
  }
  const follower = rule(cssBare, '.row:not([data-selected="true"])');
  if (!follower) {
    fail('selection-beat', 'src/launcher/launcher.css', '找不到「失去选中」那一族：出拍只能靠猜');
  } else if (!/transition-duration:\s*var\(--dur-exit\)/.test(follower)) {
    fail('selection-beat', 'src/launcher/launcher.css', '失去选中的行没先走完：按住 ↓↑ 会有两行同时带色');
  }
  const accRow = rule(settingsCssBare, '.acc-row');
  if (!accRow) {
    fail('selection-beat', 'src/settings/settings.css', '找不到 `.acc-row` 基础规则：设置页的悬停底色没人管');
  } else if (!/transition:\s*background var\(--dur-fast\)/.test(accRow)) {
    fail('selection-beat', 'src/settings/settings.css', '`.acc-row` 的悬停底色没有入拍：指针扫过时整行硬切');
  }
  const focus = rule(settingsCssBare, '.sb-nav-item:focus-visible');
  if (!focus) {
    fail('selection-beat', 'src/settings/settings.css', '找不到 `.sb-nav-item:focus-visible`：焦点环的瞬时约定没人守');
  } else if (/transition:/.test(focus)) {
    fail('selection-beat', 'src/settings/settings.css', '焦点环被补了过渡：键盘切换时会同时留下两个环（K-214）');
  }
  if (!/\.sb-nav-item:focus-visible/.test(read('scripts/audit-transitions.mjs'))) {
    fail('selection-beat', 'scripts/audit-transitions.mjs', '焦点环不在过渡白名单的有意硬切名单里：它的瞬时性随时会被当成缺陷改掉');
  }
}

// 14. 让位槽与它包住的表同尺。跨窄档让位是「槽收、表被裁」的形态：槽是 flex item，
//     表在槽里满格。1.30.0 第一版把「表满格」写成一条不带 dock 属性的选择器，而底部停靠
//     自己有一条带 `[data-preview="bottom"]` 的 `.preview` 规则 —— 权重高的那条赢，表退回
//     `width: auto`，在 row 槽里按内容撑到 1163 px（槽 1047），右侧动作被 `overflow: hidden`
//     裁掉 102 px（K-265）。所以这里钉三件事：槽必须自裁、每档只声明自己那条轴、
//     每一档都必须有一条「槽里的表满格」的规则，且 Actuator 真的把槽接进了渲染。
//     反证三条，各只红一条：删掉底部那条满格规则 / 槽去掉 `overflow: hidden` /
//     底部槽去掉高度。
{
  const blocks = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const rule = (css, sel) => {
    const hit = blocks(css).find((m) => m[1].split(',').some((s) => s.trim() === sel));
    return hit ? hit[2] : '';
  };
  const slotBase = rule(cssBare, '.preview-slot');
  if (!slotBase) {
    fail('slot-fit', 'src/launcher/launcher.css', '找不到 `.preview-slot`：第十四类判据失去对象');
  } else {
    if (!/display:\s*flex/.test(slotBase)) {
      fail('slot-fit', 'src/launcher/launcher.css', '槽不是 flex 容器：表在槽里没法按槽定尺');
    }
    if (!/overflow:\s*hidden/.test(slotBase)) {
      fail('slot-fit', 'src/launcher/launcher.css', '槽不自裁：收窄时表会溢出到列表上');
    }
  }
  for (const [dock, axis] of [
    ['right', 'width'],
    ['bottom', 'height'],
  ]) {
    const slot = rule(cssBare, `.shell[data-preview="${dock}"] .preview-slot`);
    if (!slot) {
      fail('slot-fit', 'src/launcher/launcher.css', `找不到「${dock}」档的槽：这一档没有尺寸来源`);
    } else if (!new RegExp(`(^|\\s)${axis}\\s*:`).test(slot)) {
      fail('slot-fit', 'src/launcher/launcher.css', `「${dock}」档的槽没有 ${axis}：收的是空气`);
    }
    const inner = rule(cssBare, `.shell[data-preview="${dock}"] .preview-slot > .preview`);
    if (!inner) {
      fail(
        'slot-fit',
        'src/launcher/launcher.css',
        `「${dock}」档没有「槽里的表满格」规则：dock 自己的 .preview 权重大，表会退回内容宽度被裁掉（K-265）`,
      );
      continue;
    }
    if (!/width:\s*100%/.test(inner) || !/height:\s*100%/.test(inner)) {
      fail('slot-fit', 'src/launcher/launcher.css', `「${dock}」档的表没在两条轴上都满格：收放时表不跟槽`);
    }
    if (!/min-width:\s*0/.test(inner)) {
      fail('slot-fit', 'src/launcher/launcher.css', `「${dock}」档的表缺 min-width: 0：内容比槽宽时不肯收`);
    }
  }
  if (!/className="preview-slot"/.test(launcherTsx) || !/data-squeeze=/.test(launcherTsx)) {
    fail('slot-fit', 'src/launcher/Launcher.tsx', '渲染里没有接上槽或收放状态：CSS 写好了也没人用');
  }
}

// 15. 跨断点收放的第一帧必须已经收着。断点标志由 ResizeObserver 给出：它在布局后、
//     绘制前触发，但普通 setState 在那里只是「排了个渲染」，React 会把这一帧先画出去 ——
//     这一帧里 CSS 的 `clamp(…, 32%, …)` 已经按新窗口宽重算过，面板却是按宽档挂着的，
//     于是条先缩到 195 px（底部 142 px）再开始收（K-266，1.30.1 实测 86 / 61 px 跳变）。
//     判据钉四件事：观察器里换挡必须 `flushSync` 落定、槽的收放状态必须在渲染期就并上
//     `narrow`、摘节点必须排在 `beatMs() + 24` 之后且被打断能取消、两档都要有收放规则。
//     反证三条，各只红一条：观察器去掉 flushSync / 把收放状态退回只看 previewSqueezed /
//     把摘节点时机的 `beatMs() + 24` 改成 0。
{
  const blocks = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const rule = (css, sel) => {
    const hit = blocks(css).find((m) => m[1].split(',').some((s) => s.trim() === sel));
    return hit ? hit[2] : '';
  };
  const measure = /const measure = \(\) => \{([\s\S]*?)\n    \};/.exec(launcherTsx)?.[1] ?? '';
  if (!measure) {
    fail('squeeze-beat', 'src/launcher/Launcher.tsx', '找不到窗口宽度观察器里的 measure()：第十五类判据失去对象');
  } else if (!/flushSync\(/.test(measure)) {
    fail(
      'squeeze-beat',
      'src/launcher/Launcher.tsx',
      '换挡没有同步落定：断点那一帧会先按旧版式画出去，条先缩一半再收（K-266）',
    );
  }
  for (const fn of ['setNarrow', 'setTight']) {
    if (measure && !new RegExp(`${fn}\\(`).test(measure)) {
      fail('squeeze-beat', 'src/launcher/Launcher.tsx', `观察器没写 ${fn}：宽度档位不会跟着窗口走`);
    }
  }
  if (!/const slotSqueezed = narrow \|\| previewSqueezed;/.test(launcherTsx)) {
    fail(
      'squeeze-beat',
      'src/launcher/Launcher.tsx',
      '槽的收放状态没在渲染期并上 `narrow`：新宽度档那一帧槽还是开的',
    );
  }
  if (!/data-squeeze=\{slotSqueezed \? "true" : undefined\}/.test(launcherTsx)) {
    fail('squeeze-beat', 'src/launcher/Launcher.tsx', '槽的 `data-squeeze` 没接上并好的状态');
  }
  if (!/setTimeout\(\(\) => setPreviewMounted\(false\), beatMs\(\) \+ 24\)/.test(launcherTsx)) {
    fail(
      'squeeze-beat',
      'src/launcher/Launcher.tsx',
      '摘节点的时机不是「收完再加一帧」：面板会在还看得见的时候被拿掉',
    );
  }
  if (!/return \(\) => window\.clearTimeout\(timer\)/.test(launcherTsx)) {
    fail('squeeze-beat', 'src/launcher/Launcher.tsx', '摘节点的计时器取消不掉：窗口来回拖会留下旧 timer');
  }
  const previewEffect = /const slotSqueezed[\s\S]*?\}, \[wantPreview, narrow, previewMounted\]\);/.exec(launcherTsx)?.[0] ?? '';
  if ((previewEffect.match(/still\(\)/g) || []).length < 2) {
    fail('squeeze-beat', 'src/launcher/Launcher.tsx', '收放没在两条路径上尊重 `still()`：关掉动效后还会等一拍');
  }
  for (const [dock, axis, val] of [
    ['right', 'width', '0'],
    ['bottom', 'height', '0'],
  ]) {
    const squeeze = rule(cssBare, `.shell[data-preview="${dock}"] .preview-slot[data-squeeze="true"]`);
    if (!squeeze) {
      fail('squeeze-beat', 'src/launcher/launcher.css', `「${dock}」档没有收放规则：槽收不起来`);
    } else {
      if (!new RegExp(`(^|\\s)${axis}:\\s*${val};`).test(squeeze)) {
        fail('squeeze-beat', 'src/launcher/launcher.css', `「${dock}」档收放没收 ${axis}: ${val}`);
      }
      if (!/pointer-events:\s*none/.test(squeeze)) {
        fail('squeeze-beat', 'src/launcher/launcher.css', `「${dock}」档收起来时还能被点到：看不见的条会吃掉点击`);
      }
    }
  }

  // 宽档的尺寸必须是「上一次量出来的像素」，不能是重排时由百分比重算的值：
  // 百分比在同一次样式重算里已经变成新窗口的值，抽屉就会从 195 起手（K-266）。
  for (const [dock, axis, v] of [
    ['right', 'width', '--slot-w'],
    ['bottom', 'height', '--slot-h'],
  ]) {
    const wide = rule(cssBare, `.shell[data-preview="${dock}"] .preview-slot`);
    if (!wide) {
      fail('squeeze-beat', 'src/launcher/launcher.css', `「${dock}」档没有宽档尺寸`);
    } else if (!new RegExp(`${axis}:\\s*var\\(${v}`).test(wide)) {
      fail(
        'squeeze-beat',
        'src/launcher/launcher.css',
        `「${dock}」档的 ${axis} 还是百分比：重排那一次重算会把它改成新窗口的值，抽屉从半截起手`,
      );
    }
    if (measure && !new RegExp(`setProperty\\("${v}"`).test(measure)) {
      fail('squeeze-beat', 'src/launcher/Launcher.tsx', `观察器没写 ${v}：宽档尺寸没人更新`);
    }
  }

  // JS 追不上换挡那一帧，只能靠同断点的媒体查询在窗口重排的同一次样式重算里把槽收起来。
  // 两处断点必须是同一个数（媒体查询 `max-width: Npx` ↔ JS `clientWidth < N+1`），
  // 各写各的就会在中间那 1–2 px 里来回抽。
  const mq = /@media \(max-width: (\d+)px\) \{([\s\S]*?)\n\}/.exec(cssBare);
  if (!mq) {
    fail('squeeze-beat', 'src/launcher/launcher.css', '没有同断点的媒体查询：换宽度档那一帧只能等 JS 追上（K-266）');
  } else {
    const bp = Number(mq[1]);
    const jsBp = Number(/el\.clientWidth < (\d+)/.exec(measure)?.[1] ?? NaN);
    if (!Number.isFinite(jsBp)) {
      fail('squeeze-beat', 'src/launcher/Launcher.tsx', '观察器里读不到断点常数：两处断点没法比对');
    } else if (jsBp !== bp + 1) {
      fail(
        'squeeze-beat',
        'src/launcher/launcher.css',
        `媒体查询断点 ${bp}px 与观察器的 ${jsBp} 对不上：中间那 1–2 px 会一边收一边放`,
      );
    }
    for (const [dock, axis] of [
      ['right', 'width'],
      ['bottom', 'height'],
    ]) {
      const hit = new RegExp(
        `\\.shell\\[data-preview="${dock}"\\] \\.preview-slot \\{[^}]*${axis}:\\s*0;`,
      ).test(mq[2]);
      if (!hit) {
        fail(
          'squeeze-beat',
          'src/launcher/launcher.css',
          `媒体查询里没有把「${dock}」档的槽收在 ${axis}: 0：这一档过断点时还是先缩半截`,
        );
      }
    }
  }
}

if (json) {
  console.log(JSON.stringify({ findings, declared: declared.length }, null, 2));
} else if (findings.length === 0) {
  console.log(
    `节拍审计：令牌 ${declared.length} 个全部有人用；滚动按距离分档；整层入场带位移；动效开关被尊重；块级挂载都有归属；层与条关得掉；换值块都以值作 key；退场走退场曲线且被打断时从当前位置接管；两拍之间不留空格（旧页留影子、提示宽度带一拍、退场从原处起）；同一格换内容有交接（切面板留旧内容、分组盒不随索引重挂、预览下半块成对记 rect）；关第二次就立刻关；让位槽自裁且槽里的表每档都满格；跨断点那一帧已经收着（换挡同步落定、摘节点排在收完之后）。`,
  );
} else {
  for (const f of findings) console.log(`[${f.kind}] ${f.where} — ${f.msg}`);
  console.log(`\n节拍审计：${findings.length} 项不合格。`);
}
process.exit(findings.length === 0 ? 0 : 1);
