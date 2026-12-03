// Desktop icons are the installer's only job that the user notices when it goes
// wrong: an icon they never asked for, or one they deleted coming back after an
// update. The rule now is blunt and therefore testable — nothing creates a
// shortcut behind the user's back.
//
//   1. the finish page offers a single "create desktop shortcut" box, unticked;
//   2. that box is the only path in the template that creates one (no silent or
//      passive install path, no $NoShortcutMode inference, no /NS switch);
//   3. the install helper no longer settles shortcuts after running an installer,
//      so an update — NSIS or MSI — leaves the desktop alone;
//   4. the settings switch stays, because it is the one place a user can ask for
//      an icon later, and startup keeps it in step with what is on disk.
//
// A Tauri CLI upgrade can silently replace the vendored template, which is why
// the paths are pinned here and the behaviour is asserted against the copy.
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
  "打包配置没有指向本地 NSIS 模板，完成页的快捷方式选项不会生效",
);
assert.equal(
  nsis.installerHooks,
  "nsis/hooks.nsh",
  "打包配置没有挂上 hooks",
);
assert.ok(exists("../src-tauri/nsis/installer.nsi"), "NSIS 模板文件不存在");
assert.ok(exists("../src-tauri/nsis/hooks.nsh"), "NSIS hooks 文件不存在");

// ---- the finish page box is the only way to get an icon ----

const template = read("../src-tauri/nsis/installer.nsi");
const finishInsert = "!insertmacro MUI_PAGE_FINISH";

for (const line of [
  "!define MUI_FINISHPAGE_SHOWREADME",
  '!define MUI_FINISHPAGE_SHOWREADME_TEXT "$(createDesktop)"',
  "!define MUI_FINISHPAGE_SHOWREADME_FUNCTION CreateOrUpdateDesktopShortcut",
  "!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED",
]) {
  const at = template.indexOf(line);
  assert.ok(at >= 0, `完成页缺少「创建桌面快捷方式」选项：${line}`);
  const insertAt = template.indexOf(finishInsert);
  assert.ok(insertAt >= 0, "模板里找不到完成页的定义");
  assert.ok(at < insertAt, `${line} 必须定义在 MUI_PAGE_FINISH 之前，否则 MUI 不采用`);
}

assert.ok(
  template.includes("Function CreateOrUpdateDesktopShortcut"),
  "模板里找不到创建快捷方式的函数",
);

// Every call site has to be the finish page's own function. A second call means
// some install mode got its own shortcut path again.
const createCalls = template
  .split("\n")
  .map((line, i) => ({ line: line.trim(), i }))
  .filter(({ line }) => line.includes("CreateOrUpdateDesktopShortcut"))
  .filter(({ line }) => !line.startsWith(";"))
  .filter(({ line }) => !line.startsWith("!define MUI_FINISHPAGE_SHOWREADME_FUNCTION"))
  .filter(({ line }) => !line.startsWith("Function CreateOrUpdateDesktopShortcut"));
assert.deepEqual(
  createCalls.map(({ line }) => line),
  [],
  "除完成页选项外还有别的地方调用 CreateOrUpdateDesktopShortcut（静默/被动安装又建图标了）",
);

for (const gone of ["$NoShortcutMode", "KestrelFinishPageShow", "/NS"]) {
  assert.ok(
    !template.includes(gone),
    `模板里仍留着旧的快捷方式推断逻辑：${gone}`,
  );
}

const hooks = read("../src-tauri/nsis/hooks.nsh");
assert.ok(
  !hooks.includes("NSIS_HOOK_PREINSTALL"),
  "hooks 里还有安装前钩子，说明快捷方式推断没有删干净",
);
assert.ok(
  hooks.includes("NSIS_HOOK_POSTUNINSTALL"),
  "hooks 里的卸载后清理（KestrelWatchdog）不应被一起删掉",
);

// ---- the install helper never touches the desktop ----

const installRs = read("../src-tauri/src/install.rs");
for (const gone of ["settle_shortcuts", "drop_shortcuts_that_appeared", "--shortcut"]) {
  assert.ok(
    !installRs.includes(gone),
    `安装助手仍在处理桌面快捷方式：${gone}`,
  );
}
assert.ok(
  installRs.includes('/S /UPDATE'),
  "静默安装 NSIS 时必须带 /UPDATE，否则它按首次安装处理",
);
assert.ok(
  !read("../src-tauri/src/lib.rs").includes('a == "--shortcut"'),
  "助手模式仍在解析 --shortcut 参数",
);

// ---- the settings switch is kept and stays honest ----

assert.ok(
  read("../src-tauri/src/commands/settings.rs").includes("set_desktop_shortcut"),
  "设置里没有可以改变桌面快捷方式状态的命令",
);
assert.ok(
  read("../src-tauri/src/state.rs").includes("win::shortcut::exists()"),
  "启动时没有按桌面的实际情况校准开关",
);
const shortcutRs = read("../src-tauri/src/win/shortcut.rs");
for (const fn of ["pub fn create(", "pub fn remove(", "pub fn exists("]) {
  assert.ok(shortcutRs.includes(fn), `桌面快捷方式模块缺少 ${fn}`);
}

console.log(
  "installer: 只有完成页里手动勾选才建桌面图标；静默安装与更新都不碰桌面",
);
