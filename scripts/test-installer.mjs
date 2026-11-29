// The installer has one job that is easy to lose silently: leave the desktop
// alone. Both packages create a shortcut whenever they believe they are
// installing for the first time, which is every update unless something tells
// them otherwise — and the visible effect is a shortcut the user deleted
// reappearing after an update, months later, with no log line to explain it.
//
// Three pieces have to stay in step, and a Tauri CLI upgrade can quietly drop
// two of them (the NSIS template is a local copy):
//
//   1. nsis/hooks.nsh notices an update that found no shortcut and sets the
//      template's own $NoShortcutMode switch;
//   2. the vendored template leaves the finish page checkbox clear and makes
//      CreateOrUpdateDesktopShortcut return early;
//   3. the install helper leaves the desktop the way the settings switch
//      describes, which covers the MSI path where no hook exists.
//
// The switch itself lives in win::shortcut; without the checks below a Tauri
// upgrade or a careless refactor can leave an installer that ignores it.
//
//   esbuild scripts/test-installer.mjs --bundle --platform=node --format=esm \
//     --outfile=.tmp/installer-test.mjs
//   node .tmp/installer-test.mjs

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const exists = (p) => existsSync(new URL(p, import.meta.url));

const conf = JSON.parse(read("../src-tauri/tauri.conf.json"));
const nsis = conf.bundle?.windows?.nsis ?? {};

assert.equal(
  nsis.template,
  "nsis/installer.nsi",
  "打包配置没有指向本地 NSIS 模板，桌面快捷方式的补丁不会生效",
);
assert.equal(
  nsis.installerHooks,
  "nsis/hooks.nsh",
  "打包配置没有挂上 hooks，更新时无法判断原本有没有快捷方式",
);
assert.ok(exists("../src-tauri/nsis/installer.nsi"), "NSIS 模板文件不存在");
assert.ok(exists("../src-tauri/nsis/hooks.nsh"), "NSIS hooks 文件不存在");

// ---- the finish page box shows what is on disk ----

const template = read("../src-tauri/nsis/installer.nsi");
const showDefine = "!define MUI_PAGE_CUSTOMFUNCTION_SHOW KestrelFinishPageShow";
const finishInsert = "!insertmacro MUI_PAGE_FINISH";

const defineAt = template.indexOf(showDefine);
assert.ok(defineAt >= 0, "模板缺少 KESTREL PATCH 1（完成页的 SHOW 回调）");
const insertAt = template.indexOf(finishInsert);
assert.ok(insertAt >= 0, "模板里找不到完成页的定义");
assert.ok(
  defineAt < insertAt,
  "SHOW 回调必须定义在 MUI_PAGE_FINISH 之前，否则 MUI 不会采用它",
);

const showFn = template.indexOf("Function KestrelFinishPageShow");
assert.ok(showFn >= 0, "模板声明了回调却没有实现函数");
assert.ok(
  template.slice(showFn, showFn + 400).includes("${BM_SETCHECK} ${BST_UNCHECKED}"),
  "回调函数没有把复选框置为未勾选",
);

// The early return is upstream's, not ours: if it disappears the patch above
// unchecks a box that no longer controls anything.
const createFn = template.indexOf("Function CreateOrUpdateDesktopShortcut");
assert.ok(createFn >= 0, "模板里找不到创建快捷方式的函数");
assert.ok(
  template.slice(createFn, createFn + 700).includes("$NoShortcutMode = 1"),
  "创建快捷方式的函数不再检查 $NoShortcutMode，模板可能被上游改写",
);

// ---- an update that found no shortcut says so ----

const hooks = read("../src-tauri/nsis/hooks.nsh");
assert.ok(
  hooks.includes("!macro NSIS_HOOK_PREINSTALL"),
  "hooks 里没有安装前的钩子",
);
assert.ok(
  hooks.includes("$NoShortcutMode 1"),
  "hooks 没有在缺少快捷方式时关上创建开关",
);
assert.ok(
  hooks.includes("$INSTDIR\\${MAINBINARYNAME}.exe"),
  "hooks 没有用「程序已在」判断这是更新而不是首次安装",
);
assert.ok(
  hooks.includes("$DESKTOP\\${PRODUCTNAME}.lnk"),
  "hooks 没有检查桌面上原本有没有快捷方式",
);

// ---- the helper covers the MSI path ----

const installRs = read("../src-tauri/src/install.rs");
assert.ok(
  installRs.includes("drop_shortcuts_that_appeared"),
  "安装助手不再清理安装器新建的快捷方式",
);
assert.ok(
  installRs.indexOf("let existed") < installRs.indexOf("launch(&installer)"),
  "必须先记录状态再运行安装器，顺序反了就无从比较",
);
assert.ok(
  installRs.includes('/S /UPDATE'),
  "静默安装 NSIS 时必须带 /UPDATE，否则它按首次安装处理",
);

// ---- the settings switch decides, not the installer ----

const shortcutRs = read("../src-tauri/src/win/shortcut.rs");
for (const fn of ["pub fn create(", "pub fn remove(", "pub fn exists("]) {
  assert.ok(shortcutRs.includes(fn), `桌面快捷方式模块缺少 ${fn}`);
}
assert.ok(
  installRs.includes("settle_shortcuts"),
  "安装助手没有按开关决定桌面快捷方式的去留",
);
assert.ok(
  installRs.includes("--shortcut"),
  "启动助手时没有把开关状态传过去，助手只能猜",
);
assert.ok(
  read("../src-tauri/src/lib.rs").includes('a == "--shortcut"'),
  "助手模式没有解析 --shortcut 参数",
);
assert.ok(
  read("../src-tauri/src/commands/settings.rs").includes("set_desktop_shortcut"),
  "设置里没有可以改变桌面快捷方式状态的命令",
);
assert.ok(
  read("../src-tauri/src/state.rs").includes("win::shortcut::exists()"),
  "启动时没有按桌面的实际情况校准开关",
);

console.log(
  "installer: 更新按开关处理桌面快捷方式；没有开关时保留用户原有的状态",
);
