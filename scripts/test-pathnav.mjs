// Quick Switch, bare-name behaviour.
//
// Inside a file dialog the box stands in a folder, so typing a plain word must
// pick a subfolder of that folder — not query the whole index, and not hand
// Enter a file row while the user is choosing a directory. Paths and search
// syntax keep their own meanings; these assertions lock both sides of that
// line, and that the component actually uses the helpers.
//
//   esbuild scripts/test-pathnav.mjs --bundle --platform=node --format=esm \
//     --outfile=.tmp/pathnav-test.mjs
//   node .tmp/pathnav-test.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { folderMatches, folderQuery, matchKids } from "../src/shared/pathnav.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const launcher = read("../src/launcher/Launcher.tsx");

// ---- a bare word is a folder filter ----
assert.equal(folderQuery("doc"), "doc");
assert.equal(folderQuery("  Doc "), "Doc");
assert.equal(folderQuery("项目"), "项目");

// ---- paths keep their resolution rules ----
for (const p of ["..\\x", "../x", "D:", "C:\\work", "\\sub", "/sub", "~", "~/x", "./x", "."]) {
  assert.equal(folderQuery(p), null, `路径被当成目录名过滤了：${p}`);
}

// ---- search syntax stays with the index ----
for (const q of ["ext:pdf", "type:folder", "in:Documents", "size:>1mb", "dm:today"]) {
  assert.equal(folderQuery(q), null, `筛选语法被当成目录名过滤了：${q}`);
}

assert.deepEqual(folderMatches([], "doc"), []);
assert.equal(folderQuery(""), null);
assert.equal(folderQuery("   "), null);

// ---- matching: prefix first, then substring, case-insensitive ----
const kids = [
  "C:\\p\\Archive",
  "C:\\p\\Documents",
  "C:\\p\\Downloads",
  "C:\\p\\Dropbox",
];
assert.deepEqual(
  matchKids(kids, "do"),
  ["C:\\p\\Documents", "C:\\p\\Downloads"],
  "前缀匹配的顺序或范围不对",
);
assert.deepEqual(
  matchKids(kids, "down"),
  ["C:\\p\\Downloads"],
  "前缀匹配把不以此开头的目录也算进来了",
);
assert.deepEqual(
  matchKids(kids, "MENTS"),
  ["C:\\p\\Documents"],
  "包含匹配没有忽略大小写",
);
assert.deepEqual(matchKids(kids, "zzz"), []);
// The whole point: the same input that used to become a search query now
// answers with real folders.
assert.deepEqual(folderMatches(kids, "doc"), ["C:\\p\\Documents"]);

// ---- the component uses them, and in the right order ----
// `pathTarget` is what Enter and → act on. Folder rows must feed it *before*
// the empty-string fallback, or Enter still opens a file hit.
const target = launcher.slice(
  launcher.indexOf("const pathTarget ="),
  launcher.indexOf("qsRef.current.pathTarget"),
);
assert.ok(
  target.indexOf("qsFolderHits.length") >= 0 &&
    target.indexOf("qsFolderHits.length") < target.indexOf('""'),
  "pathTarget 没有先看子文件夹匹配，Enter 仍会打开文件结果",
);
// The index rows must be suppressed while folder rows are on screen: the box
// height comes from Rust and was sized for one list.
assert.ok(
  /\{!plan && !qsFolderHits\.length && !\(quick && query === ""\) && navHits\.map/.test(launcher),
  "子文件夹列出来时文件结果没有被让开，两套行会抢同一个 rowh 预算",
);
// Preview must not describe an index row that is not on screen.
assert.ok(
  /const selHit = qsFolderHits\.length \? undefined : navHits\[selected\]/.test(launcher),
  "预览仍按 selected 取 index 行，会显示屏幕上看不到的文件",
);
// Keyboard: ↓ must stop at the folder list, Backspace must climb one level.
assert.ok(
  /else if \(qsFolderHits\.length\) setSelected/.test(launcher),
  "↓ 没有按子文件夹条数收口，会走到看不见的 index 行",
);
assert.ok(
  /e\.key === "ArrowLeft" \|\| \(e\.key === "Backspace" && quick && query === ""\)/.test(
    launcher,
  ),
  "空输入框上的 Backspace 没有接到上一级",
);

// The box has to say where the dialog stands, and what typing does there.
assert.ok(
  launcher.includes('className="stat where"'),
  "QS 底栏没有显示当前目录，位置只能靠输入路径才知道",
);
assert.ok(
  launcher.includes('t("输入路径或文件夹名…")'),
  "QS 仍用文件搜索的占位文案，与输入即筛子文件夹的行为不符",
);

const i18n = read("../src/shared/i18n.ts");
for (const key of [
  "当前目录的子文件夹",
  "还没有可跳转的目录",
  "在资源管理器里看过文件夹后，这里会列出最近访问的目录；也可以直接输入路径，例如 D:\\\\Work。",
  "没读到资源管理器里的目录，可以手动输入路径",
  "输入路径或文件夹名…",
]) {
  const n = (i18n.match(new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`, "g")) || [])
    .length;
  // zh is the source language and has no dictionary of its own, so four
  // translations is the complete set.
  assert.ok(n >= 4, `新增文案缺少语种：${key}（出现 ${n} 次，至少 4）`);
}

console.log("pathnav: 裸名字筛子文件夹、路径与筛选语法不被劫持、键盘与列表接线正确");
