#!/usr/bin/env node
// 过渡白名单审计：回答「这个状态改了属性 X，X 在不在过渡白名单里」。
//
// 起因（K-212 / DT-2202）：`.qs-dir` 明明写了 transition，但名单里只有
// background，而「只是猜测」那一档改的是 opacity —— 过渡在、覆盖不到，状态
// 照样瞬断。人眼复查只问「有没有 transition」，于是这类漏项每次都漏。
//
// 口径：
//   漏白名单 —— 基础规则有过渡，状态选择器改的这个属性不在名单里（真缺陷）
//   全家桶   —— 名单里写 all（把布局也交给了动画，K-213 / DT-2203）
//   有意外   —— 命中下面的有意硬切名单，不算缺陷，仍列出来备查
//   覆盖     —— 在名单里，正常
//
// 皮肤/主题属性（[data-style] / [data-theme]）是上下文而不是状态：切皮肤是整体
// 换外观，不参与补间；它们留在选择器键里用于精确匹配，但不触发「这是状态规则」。
// 选择器只写结构、数值在皮肤块里 —— 所以白名单允许跨文件回落（.style-card 的
// 过渡写在 styles.css，皮肤块也在 styles.css，但 .chip 之类写在 settings.css）。
//
// 用法：node scripts/audit-transitions.mjs [--json|-q]
//   有「漏白名单」或「全家桶」时退出码 1，可直接当门禁用。
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['src/launcher/launcher.css', 'src/settings/settings.css', 'src/settings/styles.css'];

// 会“看起来变了”的属性；布局属性也在内，因为 all 会把它们一起卷进动画
const VPROPS = new Set([
  'background', 'background-color', 'background-image', 'background-position', 'background-size',
  'color', 'border', 'border-color', 'border-top-color', 'border-right-color', 'border-bottom-color',
  'border-left-color', 'border-width', 'outline', 'outline-color', 'outline-offset',
  'opacity', 'box-shadow', 'transform', 'translate', 'scale', 'filter', 'backdrop-filter',
  'fill', 'stroke', 'stroke-width', 'text-decoration-color',
  'width', 'height', 'max-width', 'max-height', 'min-width', 'min-height',
  'padding', 'padding-left', 'padding-right', 'margin', 'margin-left', 'margin-top', 'gap',
  'left', 'top', 'right', 'bottom', 'flex-basis', 'letter-spacing',
]);

// 同族归一：写 background 视作覆盖 background-color，反之亦然
const FAMILY = {
  background: ['background', 'background-color', 'background-image', 'background-position', 'background-size'],
  'background-color': ['background', 'background-color'],
  'background-image': ['background', 'background-image'],
  border: ['border', 'border-color', 'border-width'],
  'border-color': ['border', 'border-color'],
  'border-top-color': ['border', 'border-color', 'border-top-color'],
  'border-right-color': ['border', 'border-color', 'border-right-color'],
  'border-bottom-color': ['border', 'border-color', 'border-bottom-color'],
  'border-left-color': ['border', 'border-color', 'border-left-color'],
  outline: ['outline', 'outline-color', 'outline-offset'],
  'outline-color': ['outline', 'outline-color'],
  'outline-offset': ['outline', 'outline-offset'],
  filter: ['filter', 'backdrop-filter'],
  'backdrop-filter': ['filter', 'backdrop-filter'],
  padding: ['padding', 'padding-left', 'padding-right'],
  'padding-left': ['padding', 'padding-left'],
  'padding-right': ['padding', 'padding-right'],
  margin: ['margin', 'margin-left', 'margin-top'],
  'margin-left': ['margin', 'margin-left'],
  'margin-top': ['margin', 'margin-top'],
  width: ['width', 'flex-basis'],
  'flex-basis': ['width', 'flex-basis'],
};

// 有意硬切，给理由，别让后来的人再判一遍。匹配选择器（含状态片段）而不是
// 剥掉状态后的键 —— 「为什么可以不补间」往往正是那个状态决定的。
const INTENTIONAL = [
  { re: /\.sb-nav-item:focus-visible/, props: ['outline', 'outline-offset'], why: 'K-214 焦点环有意瞬时：键盘切换时旧项同帧归零，加过渡会留下两个环' },
  { re: /\.actions \.item\[data-danger="true"\]/, props: ['color'], why: 'data-danger 是渲染时设定的静态属性，运行时不翻转' },
  { re: /\.row\[data-tone="warn"\]/, props: ['box-shadow'], why: '告警左沿是诊断标记，按行渲染时设定，不随交互翻转' },
  { re: /\.grip\b/, props: '*', why: '八个缩放手柄不可见，纯几何' },
  { re: /\.shell\[data-qs/, props: '*', why: '快速切换的壳体几何，逐帧改尺寸，不做补间' },
  { re: /\.pp-bar\[/, props: '*', why: '预览条按内容收放宽度，属于布局而不是外观' },
  { re: /\.scrim\[data-soft/, props: '*', why: '遮罩的 backdrop-filter 只在软硬两档间切，代价高且不需要中间态' },
];

const EASING = new Set(['ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end', 'initial', 'inherit', 'none', 'allow-discrete']);

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

function splitTop(s, sep) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === sep && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}

function parseRules(css, at = '') {
  const clean = stripComments(css);
  const out = [];
  let i = 0, start = 0;
  while (i < clean.length) {
    const c = clean[i];
    if (c === '{') {
      const prelude = clean.slice(start, i).trim();
      let depth = 1, j = i + 1;
      while (j < clean.length && depth > 0) {
        if (clean[j] === '{') depth++;
        else if (clean[j] === '}') depth--;
        j++;
      }
      const body = clean.slice(i + 1, j - 1);
      if (prelude.startsWith('@')) {
        if (/^@(media|supports|layer|container)/.test(prelude)) out.push(...parseRules(body, prelude));
      } else if (prelude) {
        out.push({ selector: prelude, body, at, line: clean.slice(0, i).split('\n').length });
      }
      i = j; start = j; continue;
    }
    if (c === '}') { i++; start = i; continue; }
    if (c === ';' && clean.slice(start, i).trim().startsWith('@')) { i++; start = i; continue; }
    i++;
  }
  return out;
}

function decls(body) {
  const out = [];
  for (const raw of splitTop(body, ';')) {
    const idx = raw.indexOf(':');
    if (idx < 0) continue;
    const prop = raw.slice(0, idx).trim().toLowerCase();
    const value = raw.slice(idx + 1).trim();
    if (!prop || prop.startsWith('@')) continue;
    out.push({ prop, value });
  }
  return out;
}

// 从 transition / transition-property 的值里抠出属性名
function propsOfValue(prop, value) {
  const found = [];
  if (prop === 'transition-property') {
    for (const part of splitTop(value, ',')) {
      const t = part.trim().toLowerCase();
      if (t) found.push(t);
    }
    return found;
  }
  for (const group of splitTop(value, ',')) {
    for (const tok of group.trim().split(/\s+/)) {
      const t = tok.trim().toLowerCase();
      if (!t) continue;
      if (/^-?[\d.]+m?s$/.test(t)) continue;                 // 时长 / 延迟
      if (t.startsWith('var(')) continue;                    // 令牌
      if (/^(cubic-bezier|steps|linear)\(/.test(t)) continue; // 缓动函数
      if (EASING.has(t)) continue;
      if (/^[a-z-]+$/.test(t)) found.push(t);
    }
  }
  return found;
}

// 状态标记：伪类、以及运行时会翻转的数据属性
const STATE_RE = /(:hover|:focus(-visible|-within)?|:active|:disabled|:checked|:placeholder-shown|:target|:first-child|:last-child|:only-child|\[data-(?!style=|theme=)[^\]]+\]|\.is-[a-z][a-z-]*)/gi;
// 皮肤与主题是上下文，不是状态
const CONTEXT_RE = /:root\[data-(style|theme)=[^\]]+\]|\[data-(style|theme)=[^\]]+\]/g;

function splitSelectorList(sel) {
  return splitTop(sel, ',').map((s) => s.trim()).filter(Boolean);
}

function keyOf(sel) {
  return sel.replace(STATE_RE, '').replace(/\s+/g, ' ').replace(/\s*>\s*/g, '>').trim();
}

// 跨文件回落用：去掉皮肤/主题上下文
function bareKeyOf(key) {
  return key.replace(CONTEXT_RE, '').replace(/\s+/g, ' ').trim();
}

function isStateful(sel) {
  STATE_RE.lastIndex = 0;
  const hit = STATE_RE.test(sel);
  STATE_RE.lastIndex = 0;
  return hit;
}

function familyCovered(prop, allowed) {
  const fam = FAMILY[prop] || [prop];
  return fam.filter((p) => allowed.has(p));
}

function intentionalFor(key, prop) {
  for (const rule of INTENTIONAL) {
    if (!rule.re.test(key)) continue;
    if (rule.props === '*' || rule.props.includes(prop)) return rule.why;
  }
  return null;
}

const whitelists = []; // { file, key, bare, props:Set, at }

// 第一遍：收集每个选择器的过渡白名单（含状态规则自己声明的过渡，选择器命中即算）
for (const rel of FILES) {
  const css = readFileSync(resolve(root, rel), 'utf8');
  for (const rule of parseRules(css)) {
    for (const sel of splitSelectorList(rule.selector)) {
      const props = new Set();
      const from = [];
      for (const d of decls(rule.body)) {
        if (d.prop !== 'transition' && d.prop !== 'transition-property') continue;
        for (const p of propsOfValue(d.prop, d.value)) props.add(p);
        from.push({ prop: d.prop, value: d.value, line: rule.line });
      }
      if (!props.size) continue;
      whitelists.push({ file: rel, sel, key: keyOf(sel), props, at: rule.at, from });
    }
  }
}

// 只在同一个文件里找基规则：两个文件都有 `.row`（启动器列表行 / 设置页设置行），
// 跨文件回落会拿启动器的白名单去判设置页的行，是假阳性而不是覆盖。
// 同文件内允许剥掉皮肤上下文回落：`[data-style="apple"] .style-card` 的过渡
// 写在 `.style-card` 上，皮肤块只改值。
function lookup(file, key, sel) {
  const merged = new Set();
  const bare = bareKeyOf(key);
  const pool = whitelists.filter(
    (w) => w.file === file && (w.sel === sel || w.key === key || (bare && w.key === bare)),
  );
  for (const w of pool) for (const p of w.props) merged.add(p);
  return merged.size ? { props: merged, from: pool.map((w) => `${w.file}:${w.from[0].line}`) } : null;
}

const rows = [];
for (const rel of FILES) {
  const css = readFileSync(resolve(root, rel), 'utf8');
  for (const rule of parseRules(css)) {
    for (const sel of splitSelectorList(rule.selector)) {
      const key = keyOf(sel);
      const ds = decls(rule.body);
      for (const d of ds) {
        if (d.prop === 'transition' || d.prop === 'transition-property') {
          const props = propsOfValue(d.prop, d.value);
          if (props.includes('all')) {
            rows.push({ file: rel, line: rule.line, selector: sel, prop: d.prop, allowed: 'all', verdict: '全家桶', why: '把布局属性也交给了动画' });
          }
          continue;
        }
        if (!VPROPS.has(d.prop) || !isStateful(sel)) continue;
        const wl = lookup(rel, key, sel);
        if (!wl) continue; // 同文件里没有基规则过渡 = 有意硬切，不算漏
        const covered = familyCovered(d.prop, wl.props);
        if (covered.length) {
          rows.push({ file: rel, line: rule.line, selector: sel, prop: d.prop, allowed: covered.join('/'), verdict: '覆盖', why: '' });
          continue;
        }
        if (wl.props.has('all')) {
          rows.push({ file: rel, line: rule.line, selector: sel, prop: d.prop, allowed: 'all', verdict: '全家桶', why: '白名单是 all' });
          continue;
        }
        const why = intentionalFor(sel, d.prop) || intentionalFor(key, d.prop);
        rows.push({
          file: rel, line: rule.line, selector: sel, prop: d.prop,
          allowed: [...wl.props].join(','),
          verdict: why ? '有意外' : '漏白名单',
          why: why || `白名单 ${wl.from.join(' ')} 里没有 ${d.prop}`,
        });
      }
    }
  }
}

const count = (v) => rows.filter((r) => r.verdict === v).length;

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  const order = { 漏白名单: 0, 全家桶: 1, 有意外: 2 };
  const shown = rows.filter((r) => r.verdict !== '覆盖');
  shown.sort((a, b) => order[a.verdict] - order[b.verdict] || a.file.localeCompare(b.file) || a.line - b.line);
  for (const r of shown) {
    console.log(`${r.verdict}  ${r.file}:${r.line}  ${r.selector}  →  ${r.prop}  [${r.allowed}]  ${r.why}`);
  }
  if (process.argv.includes('-q') && !shown.length) {
    // 静默模式只报汇总
  }
  console.log(
    `过渡白名单审计：${rows.length} 条状态属性 · 漏白名单 ${count('漏白名单')} · 全家桶 ${count('全家桶')} · 有意外 ${count('有意外')} · 覆盖 ${count('覆盖')}`,
  );
}

if (count('漏白名单') || count('全家桶')) process.exit(1);
