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
import { jsBlock } from "./lib/text-scan.mjs";
import {
  folderMatches,
  folderQuery,
  isPathLike,
  matchKids,
  recentDirs,
  resolvePath,
  sameFolder,
  upOne,
} from "../src/shared/pathnav.ts";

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

// ---- %USERPROFILE% means the same place as ~ ----
const home = "C:\\Users\\Tyler";
assert.equal(isPathLike("%USERPROFILE%"), true, "%USERPROFILE% 没有被当成路径");
assert.equal(resolvePath("%USERPROFILE%", "D:\\Work", home), "C:\\Users\\Tyler");
assert.equal(
  resolvePath("%USERPROFILE%\\Desktop", "D:\\Work", home),
  "C:\\Users\\Tyler\\Desktop",
  "%USERPROFILE% 后面接子目录时没有从主目录接上",
);
assert.equal(resolvePath("%userprofile%", null, home), "C:\\Users\\Tyler");
assert.equal(resolvePath("~\\Desktop", "D:\\Work", home), "C:\\Users\\Tyler\\Desktop");

// ---- a network folder is a place of its own ----
// `\\server\share` used to be read as "rooted on the current drive", so it came
// back as `C:\server\share`: a typed network folder jumped to a local path that
// does not exist, and ← from inside a share climbed to a bare machine name.
assert.equal(isPathLike("\\\\NAS\\Media"), true, "网络路径没有被当成路径");
assert.equal(
  resolvePath("\\\\NAS\\Media", "C:\\work", home),
  "\\\\NAS\\Media",
  "网络文件夹被解析成了本机路径",
);
assert.equal(
  resolvePath("\\\\NAS\\Media\\2024", "C:\\work", home),
  "\\\\NAS\\Media\\2024",
  "网络文件夹下面的一层没有原样保留",
);
assert.equal(
  resolvePath("//NAS/Media", "C:\\work", home),
  "\\\\NAS\\Media",
  "正斜杠写法的网络路径没有归一成反斜杠",
);
assert.equal(resolvePath("\\\\NAS", "C:\\work", home), null, "只有机器名不是文件夹");
assert.equal(resolvePath("\\\\", "C:\\work", home), null, "两个分隔符本身不是文件夹");
assert.equal(folderQuery("\\\\NAS\\Media"), null, "网络路径被当成目录名过滤了");

const share = "\\\\NAS\\Media";
assert.equal(upOne(share + "\\2024"), share, "网络文件夹的上一级不是共享根");
assert.equal(upOne(share), share, "共享根还能往上爬，会得到裸机器名");
assert.equal(
  resolvePath("\\2024", share, home),
  "\\\\NAS\\Media\\2024",
  "共享里的反斜杠前缀没有落在共享根上",
);
assert.equal(resolvePath("\\", share, home), "\\\\NAS\\Media", "共享里的「根」不是共享根");
assert.deepEqual(
  recentDirs(["\\\\NAS\\Media\\", "\\\\nas\\media"], null),
  ["\\\\NAS\\Media\\"],
  "只差结尾反斜杠的网络文件夹被列成了两行",
);
assert.deepEqual(
  recentDirs(["\\\\NAS\\Media\\2024", "\\\\NAS\\Media"], "\\\\NAS\\Media\\2024"),
  ["\\\\NAS\\Media"],
  "已经站在里面的网络文件夹仍出现在最近目录里",
);
assert.equal(sameFolder("//NAS/Media", "\\\\nas\\media\\"), true, "UNC 的正反斜杠写法没有被当成同一处");
assert.deepEqual(
  recentDirs(["//NAS/Media", "\\\\nas\\media\\"], null),
  ["//NAS/Media"],
  "只差正反斜杠写法的网络文件夹被列成了两行",
);
assert.deepEqual(
  recentDirs(["//NAS/Media/2024"], "\\\\NAS\\Media\\2024"),
  [],
  "正斜杠写法的当前网络目录仍出现在最近目录里",
);

// ---- recents: no "you are already here", no duplicates ----
assert.deepEqual(
  recentDirs(["D:\\Work", "D:\\Work\\Docs", "d:\\work"], "D:\\Work"),
  ["D:\\Work\\Docs"],
  "最近目录里仍留着当前目录或同一目录的重复项",
);
assert.deepEqual(
  recentDirs(["D:\\Work\\Docs", "D:\\Work\\Docs\\"], null),
  ["D:\\Work\\Docs"],
  "只差结尾反斜杠的两个路径没有合并",
);

// ---- the component uses them, and in the right order ----
// `pathTarget` is what Enter and → act on. Folder rows must feed it *before*
// the empty-string fallback, or Enter still opens a file hit.
const target = launcher.slice(
  launcher.indexOf("const pathTarget ="),
  launcher.indexOf("qsRef.current.pathTarget"),
);
assert.ok(
  target.indexOf("qsDirN") >= 0 && target.indexOf("qsDirN") < target.indexOf('""'),
  "pathTarget 没有先看子文件夹匹配，Enter 仍会打开文件结果",
);
// Folders take the first rows, files take what is left — both inside the row
// budget the window was sized for, so the two kinds never fight over height.
assert.ok(
  /qsDirCap = qsFolderAll\.length && navHits\.length \? Math\.max\(1, Math\.ceil\(qsRows \/ 2\)\)/.test(
    launcher,
  ),
  "子文件夹没有给文件结果留位，打字想找文件时会以为什么都没搜到",
);
assert.ok(
  /qsFileHits = useMemo\(\s*\(\) => \(qsFolderAll\.length \? navHits\.slice\(0, Math\.max\(0, qsRows - qsFolderHits\.length\)\) : \[\]\)/.test(
    launcher,
  ),
  "文件行没有按剩余行预算收口，QS 面板会被撑出滚动条",
);
assert.ok(
  /\{qsFileHits\.length > 0 && \(/.test(launcher),
  "文件行没有渲染在子文件夹下面",
);
// The generic index list must stay out of the way while the folder list owns
// the rows, or the same hit would appear twice. Assert the data flow, not the
// name it happens to iterate today: the list used to map `navHits` directly and
// now walks a segmented wrapper, so a literal `navHits.map` check went red on
// correct code (WT-706). Whoever the collection is, it may only be built from
// the index hits — never from the folder rows below.
const genericList = /\{!plan && !qsFolderHits\.length && !\(quick && query === ""\) && ([A-Za-z_$][\w$]*)\.map\(/.exec(
  launcher,
);
assert.ok(
  genericList,
  "子文件夹列出来时通用结果列表没有让开，同一条结果会出现两次",
);
const listSource = genericList[1];
const listDeclText = jsBlock(launcher, `const ${listSource} =`);
// 1.13.0 folded the sections into boxes, so what the list renders is `segGroups`
// and what it is *built from* is `segRows`. "Only the index hits, never the
// folder rows" is a rule about the data, so follow one hop to the fold that owns
// it — reading the rendered name's block instead made this gate red on a change
// that touched neither.
const dataSource = /segRows/.test(listDeclText) ? jsBlock(launcher, "const segRows =") : listDeclText;
const dataName = dataSource === listDeclText ? listSource : "segRows";
assert.ok(
  !/qsFileHits|qsFolderHits/.test(dataSource),
  `通用结果列表的来源 ${dataName} 把子文件夹下的文件行也算进去了，会重复渲染`,
);
assert.ok(
  /navHits/.test(dataSource),
  `通用结果列表的来源 ${dataName} 不再取自索引结果`,
);
// Preview follows the row actually selected: folders have no file to preview,
// file rows below them do.
assert.ok(
  /const selHit = selected < qsDirN \? undefined : qsDirN \? qsFileHits\[selected - qsDirN\] : navHits\[selected\]/.test(
    launcher,
  ),
  "预览没有跟着统一后的选中行走，会显示屏幕上看不到的文件",
);
// Keyboard: ↓ must stop at the end of the combined list, Backspace must climb
// one level.
assert.ok(
  /else if \(qsDirN \|\| qsFileHits\.length\) setSelected/.test(launcher),
  "↓ 没有按「子文件夹 + 文件」的总条数收口，会走到看不见的 index 行",
);
assert.ok(
  /e\.key === "ArrowLeft" \|\| \(e\.key === "Backspace" && quick && query === ""\)/.test(
    launcher,
  ),
  "空输入框上的 Backspace 没有接到上一级",
);
// Enter on a file row fills the name box, it does not jump: the footer must not
// promise a jump.
assert.ok(
  launcher.includes('t("填入名称")'),
  "选中文件行时底栏仍写「跳转」，与实际行为不符",
);

// ---- the box has to survive a Chinese/Japanese IME ----
// Enter that commits a candidate, Backspace that edits the pinyin and the
// arrows that walk the candidate window all arrive as keydown. Acting on them
// would jump the dialog while the user is still typing 项目. Both halves have to
// be there (`isComposing` and the Windows keyCode 229), and both have to run
// before the first key branch: an optional-chained read is still a read, so the
// assertion looks at the guard, not at its exact spelling.
const handler = jsBlock(launcher, "const onKeyDown");
const imeGuard = /if \([^\n]*isComposing[^\n]*keyCode === 229[^\n]*\)\s*return;/.exec(handler);
assert.ok(imeGuard, "键盘处理没有让开输入法：回车确认候选词会直接跳转");
assert.ok(
  handler.indexOf(imeGuard[0]) < handler.indexOf('e.key === "Escape"'),
  "输入法判断放在了按键分支之后，拦不住 Enter",
);

// ---- Tab completes, it does not enter ----
// Tab used to be a no-op inside Quick Switch: `preventDefault` ran, then the
// action menu branch was skipped because the panel is Quick Switch. It now
// writes the highlighted folder into the box so a path can be typed one level
// at a time; Enter still owns the jump.
assert.ok(
  /if \(e\.key !== "Tab"\) return;/.test(launcher),
  "QS 里的 Ctrl+K 被 Tab 分支吞掉了",
);
assert.ok(
  /setQuery\(`\$\{normFolder\(into\)\}\\\\`\)/.test(launcher),
  "Tab 没有把选中的目录补进输入框",
);

// ---- the group header lives outside the scroller ----
// Recents can be longer than the rows the window was sized for; a header
// inside `.list-wrap` scrolls away exactly when it is needed.
const css = read("../src/launcher/launcher.css");
// Match the opening tag, not an exact attribute string: the scroller now also
// carries onScroll, and a literal comparison went red for the wrong reason.
const firstListWrap = launcher.search(/<div className="list-wrap"/);
assert.ok(
  firstListWrap > 0 &&
    launcher.indexOf("qsHeadText && <div className=\"qs-head\">") < firstListWrap,
  "QS 组头仍在滚动容器里，长列表时会被滚出视区",
);
assert.ok(
  /\.shell\[data-qs="true"\] \.body \{\s*flex-direction: column;/m.test(css),
  "QS 的 body 不是纵向布局，组头会和列表并排",
);
// ---- a long recents list must keep the highlight on screen ----
assert.ok(
  /list\.querySelector\('\.qs-dir\[data-selected="true"\]'\)/.test(launcher),
  "QS 的目录行没有跟着选中项滚动，↓ 走到底部后高亮会移到屏幕外",
);
assert.ok(
  /data-idx=\{i\}/.test(launcher),
  "子文件夹行缺少 data-idx，通用滚动逻辑找不到它",
);
// A shorter recents list must not leave the cursor past its end.
assert.ok(
  /setDirSel\(\(s\) => Math\.min\(s, Math\.max\(0, qsRecents\.length - 1\)\)\)/.test(launcher),
  "最近目录变短后光标没有收口，回车会什么都不做",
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
  "填入名称",
]) {
  const n = (i18n.match(new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`, "g")) || [])
    .length;
  // zh is the source language and has no dictionary of its own, so four
  // translations is the complete set.
  assert.ok(n >= 4, `新增文案缺少语种：${key}（出现 ${n} 次，至少 4）`);
}

console.log("pathnav: 裸名字筛子文件夹、路径与筛选语法不被劫持、键盘与列表接线正确");
