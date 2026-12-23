// One update job, three readouts.
//
// The download progress used to live in each panel's own `useState`, so the
// launcher banner, the Quick Switch card and the settings page each told a
// different story: the one that had not been clicked kept offering 「更新」, and
// hiding the launcher and showing it again mounted a panel that had never heard
// of the running transfer.
//
// The contract that replaced it has two halves, and both are checked here:
//   - one pure mapping from the backend job to the phase every panel renders
//     (`phaseOfJob`), so the three surfaces cannot disagree;
//   - one shared store (`updateJob`), which is what the surfaces must read —
//     asserted structurally, because a component that quietly listens to
//     `update://progress` itself is exactly the regression.
//
//   npm run test:updatejob

// --- browser globals the modules expect --------------------------------
globalThis.window = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id),
  addEventListener: () => {},
  removeEventListener: () => {},
  __TAURI_INTERNALS__: {
    invoke: () => Promise.resolve(null),
    transformCallback: (cb) => cb,
  },
};
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};
try {
  // Node exposes its own `navigator` getter; the i18n module only reads the
  // language, so a stub is enough — and failing to install it is not fatal.
  Object.defineProperty(globalThis, "navigator", {
    value: { language: "zh-CN" },
    configurable: true,
  });
} catch {
  /* keep Node's own navigator */
}

const { readFileSync } = await import("node:fs");

const { phaseOfJob, phaseAfterFinish } = await import("../src/shared/updater.ts");

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) failures++;
}

// 1) The mapping, for every status the backend can publish.
const job = (over) => ({
  id: "u1",
  received: 0,
  total: 0,
  status: "downloading",
  path: "",
  error: "",
  ms: 0,
  mode: "install",
  handover: false,
  ...over,
});

check("没有任务时是 idle", phaseOfJob(null) === "idle");
check("下载中是 downloading", phaseOfJob(job()) === "downloading");
check(
  "安装模式下载完成直接进入 installing",
  phaseOfJob(job({ status: "done" })) === "installing",
);
check(
  "仅下载完成停在 done（文件是交付物）",
  phaseOfJob(job({ status: "done", mode: "download" })) === "done",
);
check(
  "已交接的安装也显示 installing",
  phaseOfJob(job({ status: "done", handover: true })) === "installing",
);
check("失败是 error", phaseOfJob(job({ status: "error", error: "网络中断" })) === "error");
check("取消回到 idle（没有产物）", phaseOfJob(job({ status: "canceled" })) === "idle");
check(
  "另一窗口关掉任务时广播的 idle 也回到 idle",
  phaseOfJob(job({ status: "idle" })) === "idle",
);
// The two helpers must agree; a divergence here is what makes one panel say
// 「下载完成」 while the other offers 「立即安装」 again.
for (const mode of ["install", "download"]) {
  check(
    `phaseAfterFinish 与 phaseOfJob 一致（${mode}）`,
    phaseAfterFinish(mode) === phaseOfJob(job({ status: "done", mode })),
  );
}

// 2) Every surface reads the shared store, and nobody keeps a private one.
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const launcher = read("../src/launcher/Launcher.tsx");
const settings = read("../src/settings/Settings.tsx");
const actions = read("../src/shared/UpdateActions.tsx");

check("主搜索界面订阅共享任务", launcher.includes("useUpdateJob()"));
check("设置界面订阅共享任务", settings.includes("useUpdateJob()"));
check("更新面板订阅共享任务", actions.includes("useUpdateJob()"));
check(
  "更新面板不再自己监听进度事件",
  !actions.includes('listen<UpdateProgress>("update://progress"'),
);
check("进度事件只在一个地方监听", (actions.match(/update:\/\/progress/g) ?? []).length === 0);
// A per-panel phase variable is the bug: it resets to idle on remount.
check("更新面板不再持有本地 phase", !/setPhase\(/.test(actions));
// Settings must adopt the job for the whole page, not only for the 关于 tab.
check("设置界面整页接管任务", settings.includes("initUpdateJob()"));
// The banner has to stay up for a job even when the release record is gone.
check("横幅在任务存在时也显示", /\(updateFound \|\| updJob\)/.test(launcher));

console.log(failures === 0 ? "\n全部通过" : `\n${failures} 项失败`);
process.exit(failures === 0 ? 0 : 1);
