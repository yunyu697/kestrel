# Kestrel 界面自查台账

按 `ui-feature-audit` 的台账模式维护：每轮全量复核 `open` / `deferred`，不允许只报新增。
状态四值：`open` 待修 · `deferred` 明确延后（必须写理由 + 复查触发） · `fixed` 已修待验证 · `wontfix` 明确不做。

最近一轮：**1.4.8 / 2026-12-04（发版）**。范围：程序化打开的 Explorer 现在落一条「我们自己给的目录」，自动跳转在盲探针下保留它（K-09）；快速切换的四个从属控件在主开关关闭时灰化（K-08）。上一轮为 1.4.7 发版。

| ID | 级别 | 问题 | 状态 | 首见 | 最近核对 | 延后理由 | 复查触发 |
|---|---|---|---|---|---|---|---|
| K-01 | P1 | 命令类结果的预览面板「运行」按钮是空实现，点了没有任何反应 | fixed | 1.4.0 | 1.4.1 | — | 已复验（7B18 实机，2026-12-03） |
| K-02 | P2 | 剪贴板条目点击提示「已粘贴」，回车提示「已粘贴到剪贴板」，实际都只是写入剪贴板 | fixed | 1.4.0 | 1.4.2 | — | 代码核对通过（两条路径共用同一键，`Launcher.tsx:908/1366`；键已在 K-10 统一为 `已复制到剪贴板`），GUI 复验受阻（7B18 键盘注入无效，进不了剪贴板视图） |
| K-03 | P2 | 快捷笔记逐字符 `saveSettings`，每敲一个字整份设置写盘一次 | fixed | 1.4.0 | 1.4.1 | — | 已复验（7B18 实机，2026-12-03）：12 字符不写盘，停手后单次写盘 |
| K-04 | P2 | 「自动跳转目录」说明仍是旧口径，未体现 1.4.0 的「上一次前台必须是资源管理器/吸附栏」 | fixed | 1.4.0 | 1.4.1 | — | 运行时未取证（7B18 绕道链路被 K-09 早退挡掉，前台钩子静默）；代码链已核对 |
| K-05 | P2 | 剪贴板「清空」无二次确认，与重建索引、删除文件的确认口径不一致 | fixed | 1.4.0 | 1.4.1 | — | 代码核对通过（`Launcher.tsx:1355-1366` confirm sheet，文案含「当前剪贴板内容不受影响」），GUI 复验与 K-02 同一阻断 |
| K-06 | P3 | 剪贴板的 `Del` / `P` 两个键在底栏与设置页快捷键表中都没有提示，无法被发现 | deferred | 1.4.0 | 1.4.1 | 只改提示、不动行为，攒进 1.5 与剪贴板面板改造一起做 | 下次改剪贴板面板 |
| K-07 | P3 | 空结果提示只列 `ext:` / `dm:` / `in:`，`type:` / `size:` / `path:` 未提示 | deferred | 1.4.0 | 1.4.1 | 空态提示要重排版面，与筛选语法说明同批 | 筛选语法再增删关键字 |
| K-08 | P3 | `自动跳转目录` 可在 `启用快速切换` 关闭时保持开启，开关看似可用但实际被短路 | fixed | 1.4.0 | 1.4.8 | — | 已修：主开关关闭时，下方四项（自动吸附、自动跳转、记录数量、快捷键）统一 `disabled` 并灰化；值保留不回写，重新开启即恢复原设置。四皮肤实测 `disabled=true`、`opacity 0.55/0.6`、`cursor default`，分区高度开/关两态 335/335、335/335、315/315、327/327，行高差全 0 |
| K-09 | P2 | 程序化打开的 Explorer 窗口（`reveal_path` / `cmd.explorer` 走 `explorer.exe <path>`）不落目录记录，自动跳转不触发 | fixed | 1.4.1 | 1.4.8 | — | 已修：`reveal_path` / 打开目录 / `update_reveal` / 无对话框时的 `quick_switch_apply` 在交给 shell **之前**写一条 `ours=true` 的目录记录；Explorer 前台读不到位置时只保留这条，其余照旧清空（`blind_keeps` 单测覆盖）。`cmd.explorer` 无目标目录不适用。真机往返仍需人工取证；原条目里「记录为空时连提示都不发」那一半拆到 K-24 |
| K-24 | P3 | 自动跳转在「没有任何目录记录」时静默早退：用户确实去过资源管理器、只是没读到目录时，屏幕上一个字都没有 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：`maybe_auto_jump` 的无记录分支只在 `came_from == FgSource::Explorer` 时发 `quickswitch://skipped` = `no-record`，启动器接住后弹「没读到资源管理器里的目录，可以手动输入路径」；从别的应用切回来仍静默，避免每次切窗口都弹 |
| K-10 | P3 | 剪贴板条目复制后的中文提示是「已粘贴到剪贴板」，动作实际是写入剪贴板，与「已复制路径」「已复制结果」系列措辞不一致 | fixed | 1.4.1 | 1.4.2 | — | 已发版：中文键与调用点统一为「已复制到剪贴板」，en/ja/es/zh-TW 四语条目同步改名，`check-i18n` 536 键全通；GUI 复验与 K-02 同一阻断（进不了剪贴板视图） |
| K-11 | P2 | 卸载不清理自建计划任务 `KestrelWatchdog`；且 `service_status()` 只查任务是否存在、不比对 `Command` 是否为当前 exe，「守护」会显示已装而实际指向已删除的旧路径 | fixed | 1.4.1 | 1.4.2 | — | 已发版：`hooks.nsh` 新增 `NSIS_HOOK_POSTUNINSTALL` 删任务（`/UPDATE` 升级跳过，makensis 编译通过），`service_status()` 改为解析 `<Command>` 与 `current_exe` 比对（含 UTF-16/UTF-8 解码，5 条单测）；装机后需复查卸载残留与设置页开关 |
| K-12 | P2 | 设置窗口四个圆角外侧露出白边：窗口是**不透明**无边框窗口（`decorations(false)` 且无 `transparent(true)`），却用 CSS 18px 圆角裁表面，裁出去的四个角由窗口自身的画布填充，而画布被 `html { background: transparent }`（共享 chunk 注入，压过页面规则）落回 WebView2 白底，于是露出一圈白楔 | fixed | 1.4.2 | 1.4.3 | — | 已修（1.4.3，与启动器同款）：改为真分层窗口 `transparent(true) + shadow(false)`，窗口尺寸加 `SETTINGS_PAD_W 44 / SETTINGS_PAD_H 48`，页面 `padding: 18px 22px 30px` 给阴影留位，`.settings-root` 自绘 `box-shadow`；圆角外透出桌面而非白色。验收：装机后截整窗图，四角与桌面像素比对，纯白即失败（此前 3 轮"涂画布"改法均被实测证伪） |
| K-13 | P3 | 桌面图标整条链路没有实际效果：安装器 `NSIS_HOOK_PREINSTALL` 的 `$NoShortcutMode` 推断、`/NS` 开关、静默安装自动创建、更新助手 `--shortcut` 事后增删，四层互相覆盖，用户机器上从未出现图标 | fixed | 1.4.2 | 1.4.3 | — | 已修（1.4.3）：四层全删；完成页复选框默认不勾选，勾了才建；设置页开关保留、默认关；静默更新不建图标 |
| K-14 | P2 | 启动器列表选中行的高亮块左缘与内容列不同源：高亮只按 `.list` 的 6px 内距铺满，而「收藏夹」标题与快捷卡片走 `var(--sp-4)`=16px，行内图标/文字再叠 `.row` 的 12px（apple 14 / material 16），三套左边距互不相干，视觉上高亮比上面的卡片和标题多出一截；右侧又因滚动条占位比搜索框短约 22 逻辑像素，整块呈「左突右缩」 | fixed | 1.4.3 | 1.4.4 | — | 已修并入 1.4.4 发出：`launcher.css` 增 `.shell[data-qs="false"] .list { padding: 0 var(--sp-4) }`，QS 面板保留 6px 不改版面；UIA 实测四皮肤 dLeft 全 0（fluent 1235/1235、apple 1234/1234、material 1233/1233、ant 1235/1235，物理 @200%），改前为 1216 对 1235（−19）；发版二进制冒烟 rowBox=[1235,2147] 对 chip 1235，dLeft=0 |
| K-15 | P3 | 启动器卡片 `.card { box-shadow: var(--shadow) }` 在这层透明留白里没有渲染：卡片左缘 1px 硬切、顶部压在亮背景上也没有任何压暗过渡（右键与右缘反有一段亮过渡）。可疑点为 `.shell` 与 `.card` 同时带 `overflow: hidden`，把投影裁在盒子内，成因未验 | fixed | 1.4.3 | 1.4.4 | — | 已修并入 1.4.4 发出：根因不是 `overflow` 裁剪，而是旧令牌 `0 12px 32px -10px, 0 4px 14px -6px` 半模糊 16 减扩散 10 只剩 6px 触达、Y 偏移 12 把顶边推到 −6（顶部实际无阴影）；明暗两套改为同形 `0 5px 30px -6px + 0 2px 8px -2px`，触达 侧 9 / 顶 4 / 底 14，落在 `.shell` 与 `body.win-settings` 的 18/22/30 留白内；取证见下节 A/B 采样 |
| K-16 | P2 | 「搜索结果的打开权限」三档标签语义错位：中间档中文写「跟随应用」、英文写 `Follow Kestrel`，读者普遍理解成「跟随应用自身的清单」，实际实现是 `shell::open_path`（继承 Kestrel 进程令牌），提权状态下会把结果列表里点开的任何程序静默提成管理员（无 UAC）；真正等同于双击的降权路径在左档「普通权限」里，名字与位置都在暗示它是次选 | fixed | 1.4.3 | 1.4.4 | — | 已修（1.4.4 后工作区，未提交）：中间档改名「继承 Kestrel 权限」、左档改名「与双击一致」，三条描述重写为「以普通权限启动；目标程序自身要求管理员时 Windows 仍弹 UAC」「以 Kestrel 当前权限打开…不弹 UAC」「每次打开可执行结果都会弹 UAC」，五语块同步；设置值仍为 `normal`/`inherit`/`admin`，不动存储。渲染实测（dist 包 CSS + 720 内容列，四皮肤）：三枚按钮均单行排布、无换行无溢出 |
| K-17 | P3 | 降权打开是「静默回退」：`open_path_unelevated` / `spawn_program_unelevated` 在 helper 起不来时直接 `open_path(path)`，即用户选了「与双击一致」却拿到管理员进程，且启动器已先隐藏、界面无处提示，事后无法判断权限到底生效没有 | fixed | 1.4.4 | 1.4.5 | — | 已修：1.4.4 先补 `qs_log`（`open/run: unelevated hand-off failed, falling back to elevated: <path>`）；1.4.5 再把这行日志升级成持久记录 `%LOCALAPPDATA%\Kestrel\open-fallback.json`（`openfallback::record`，只在回退分支写），设置页「权限」段读它渲染警示行（文件/时间/所选方式对照），带「知道了」按钮清除。实测：塞入一条 cmd.exe 假记录后，四皮肤下设置页均显示「最近一次打开没能降权」+ 具体文件名与时间 |
| K-18 | P2 | 新增的降权失败警示行在 fluent / ant 下底色是纯白，与普通行完全一样，只剩左缘细线与标题变色（apple / material 正常）。皮肤块 `[data-style=fluent] .sec-body>.card>.row`（特异性 0,4,0）压过 `settings.css` 的 `.row[data-tone="warn"]`（0,2,0），把 `--warn-soft` 覆盖回 `--surface` | fixed | 1.4.5 | 1.4.5 | — | 已修并入 1.4.5：底色规则从 `settings.css` 移除，改写到 `styles.css` 末尾并加一级属性选择器 `[data-style] .sec-body > .card > .row[data-tone="warn"]`（0,5,0 且同层后置），左缘线与标题色留在 `settings.css`（皮肤不碰 box-shadow）。四皮肤实测底色 fluent `#ede9e3` / apple `#f7f1e8` / material `#eae4db` / ant `#f7f1e8`，左缘一律 `#a86600`，无一套为纯白 |
| K-19 | P2 | Ant 皮肤设置页的横向内缩没有单一来源：分区、卡片、行、说明文字、操作条各按类名单独补 padding，只能逐个补、必然漏；「界面风格」四张卡按 `repeat(4, 1fr)` 加 10px 间距后总宽超出卡片内宽，第四张顶出分区右边框 | fixed | 1.4.6 | 1.4.6 | — | 已修并入 1.4.6：新增 `[data-style="ant"]` 令牌块 `--sec-inset:16px` / `--sec-head-py:11px` / `--sec-row-py:8px` / `--sec-block-gap:12px`，横向内缩只由 `.sec-body` 的 padding 持有，行不再自带横向 padding；`.style-grid` 改 `repeat(4, minmax(0,168px))` + `gap:16px` + `justify-content:start`。实测（2096×1424 device @200%，窗口原点 872,320）：分区左右框 528/1982（1454 device = 727 CSS），内容左缘统一 562（16 CSS）；四卡 562..1950，单卡 323 device（161.5 CSS），间距 32 device，左右对称无溢出；12 个面板用 UIA 扫 516–546 device 区间的贴边元素，改前 8 个面板有命中，改后全 0 |
| K-20 | P2 | 分区说明文字紧贴标题下的分隔线，间距为 0；该分隔线满宽、行线内缩，同一张卡里出现两种宽度的分隔线 | fixed | 1.4.6 | 1.4.6 | — | 已修并入 1.4.6：说明块与 `.card` 同级，旧规则只给卡片行加 margin、纯文本块为 0，改为 `.sec-body > :not(.card) { margin-top: var(--sec-block-gap) }`，一次覆盖「外观」「排除目录」两处；标题线不再用 `border-bottom`，改 `.sec-head::after` 绝对定位、左右各 `var(--sec-inset)`，与行线同宽。实测：分隔线 y=443、说明首行墨迹 y=479，间距 33 device ≈16.5 CSS（改前 0）；分隔线 562..1949，与行线左右缘一致 |
| K-21 | P3 | 发布日志把 64 条全部平铺，「关于」页被撑成十几屏，当前版本混在历史里找不到；历史既无折叠也无分组，长列表滚动时看不出正在读哪个版本段 | fixed | 1.4.6 | 1.4.6 | — | 已修并入 1.4.6：拆 `currentRelease` / `historyReleases`，默认只显示当前版本卡 + 虚线「展开历史版本 63」；历史按 minor（`v.split(".").slice(0,2)`）相邻合并成组手风琴，同时只开一组，单条 minor 直接排成普通行、不占组头；组头 `position: sticky` 吸顶、组尾渲染「收起 v1.x」。踩坑两处：Ant `.sec` 的 `overflow: hidden` 会让内部 sticky 静默失效，改 `overflow: clip`；`top: 0` 落在 `.sb-content` 的 padding 内侧 20 CSS，改 `calc(-1 * var(--sb-pad-top))` 由各皮肤声明。四皮肤吸顶实测（device，组头顶边 / 滚动区顶边）：ant 444/444、apple 388/388、fluent 396/396、material 366/366 |
| K-22 | P2 | 分区标题与行内文字不同源：标题左偏移 apple 16 / material 4，而行内文字 18，标题悬在标签左侧（实测差 2 / 14 CSS） | fixed | 1.4.7 | 1.4.7 | — | 已修并入 1.4.7：两套 `--sec-head-inset` 改 18，与 `--sec-inset` 同源；`test:styles` 增关系断言（apple / material / ant 的 head-inset 必须等于 inset，fluent 显式豁免）。实测（编译后页面 headless 渲染 1180×1000，四皮肤 × 四分区逐节取文字盒左缘）：apple 18/18 差 0（改前 16/18 差 2）、material 18/18 差 0（改前 4/18 差 14）、ant 0/0、fluent 2/17 保留（标题随卡片外沿，WinUI 口径） |
| K-23 | P3 | 分区间距只有 Ant 有令牌，其余三套靠字面 px 与基础层继承，改一处要逐条追；`--sb-pad-top` 与 `.sb-content` 的 padding-top 无约束，组头吸顶偏移可静默错位 | fixed | 1.4.7 | 1.4.7 | — | 已修并入 1.4.7：四皮肤各声明同名 8 个 `--sec-*` 令牌（fluent 32/16/10/3/6/2/0/0、apple 26/18/12/0/7/18/0/0、material 32/18/10/0/8/18/0/0、ant 20/16/8/0/0/16/11/12），规则改用令牌并保留 `var()` 兜底；`test:styles` 增台账表逐皮肤比对、裸 px 扫描、`--sb-pad-top` 对齐断言。注入验证三次均被拦（apple gap 27、material pad-top 25、apple 行内距写死 12/18） |
| K-25 | P2 | QS 框里输入裸名字（如 `d`）走的是全局文件搜索，列的全是文件，Enter 打开文件——而这时用户面对的是一个「选目录」的对话框，动作与语境错位；想看当前目录下的子文件夹反而必须敲完整路径 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：`pathnav.ts` 增 `folderQuery` / `folderMatches`（裸名字才拦、`~` / `D:` / 含分隔符 / `ext:` 类筛选语法一律放行，匹配走 `matchKids` 前缀优先、其次包含、不分大小写）；启动器在 `quick && !plan` 时用 `qsFolderHits` 顶替文件结果（块头「当前目录的子文件夹」，最多 `qsRows` 行），`pathTarget` 优先取它使 Enter / → 走 `qsJump`，`selHit` 让开以免预览看不见的文件。实测（720×259@2x，四皮肤）：输入 `d` 得 Docs / Downloads / Design 三行，首行 `data-selected=true`，`↵` 跳转；输入 `..`、`D:`、`ext:md` 仍走原路径/筛选逻辑。新增门禁 `npm run test:pathnav` 并接入 CI |
| K-26 | P2 | QS 列表右侧常驻滚动条：窗口几何按 `bar 58 + hairline 1 + head 28 + rows*46 + foot 34 + gap 6` 给高，实际 `.bar` 只有 42（比上限少 16），本应是余量，却被 `.list-wrap` 上下各 8px 内距吃掉后超出 3px | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：`.shell[data-qs="true"] .list-wrap { padding-block: 0 }`，QS 的高度由 Rust 几何独占，不再让内距参与。实测（1180×259@2x）改前 wrap 179 / 内容 182、`overflowing` 命中列表；改后 wrap 与内容同高、`overflowing: []`；启动器主列表 `data-qs="false"` 仍保留原内距 |
| K-27 | P3 | QS 底栏右侧显示的是索引计数「12,844 个文件」——在「挑一个目录」的语境里没有任何人据此行动，而对话框当前站在哪个目录，除了一行行读路径之外无从得知 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：`qsFolder` 存在时底栏改显示「文件夹图标 + 当前目录」，否则沿用索引计数；长路径 `.stat.where` 限宽 46% 并让位（`flex: 0 1 auto`），文本层 `direction: rtl` + `text-overflow: ellipsis` 保留尾段、`title` 给全路径（方向翻转只加在文本上，加在 flex 行上会把图标翻到右边）。实测长路径 `…\kestrel\src\launcher\deep\nested`：foot 718 / where 299 / 文本 281，截断生效、`overflow: 0`，四个快捷键提示宽度 307 未被挤动；短路径 `D:\Work` 四皮肤底栏右侧均为图标 + 全文 |
| K-28 | P2 | 子文件夹命中时文件结果被整体藏掉：输入 `d` 只看到 Docs / Downloads / Design，想填的文件名（`design-notes.md`）一条不剩，读起来是「没搜到」；两套行又都按同一份固定行高排，谁多谁少没法自己协商 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：裸名字下子文件夹先占行，但最多占一半（`qsDirCap = max(1, ceil(qsRows/2))`，仅在同时有文件命中时生效），剩下 `qsRows - 子文件夹数` 行给文件；两者共用 Rust 给的同一份行预算，面板不会因此长出滚动条。选中改成一条统一索引（目录 0..n-1，文件 n.. ），`pathTarget` 只认目录行、`selHit` 只认文件行，Enter 在文件行走「填入名称」。实测（720×259@2x，行预算 3）：`d` → Docs / Downloads + design-notes.md，文件行首行带 `qs-file-first` 发丝线；两类的盒左/图标/文字左缘逐项一致（7/23/53 CSS）。`test:pathnav` 增四条断言（配额、收盘、渲染、选中映射），`test:run` 的 openSelected 断言同步改为 `selHit` |
| K-29 | P3 | 底栏在文件行上仍写「↵ 跳转」，而 Enter 实际只把文件名填进对话框的名称框，什么都不跳 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：QS 底栏的 Enter 提示按选中行类型切换（目录「跳转」/ 文件「填入名称」），五语新增 `填入名称`。实测：`d` 选中第 3 行（文件）后底栏为「↑↓选择 ↵填入名称 ←⌫→上级 / 进入 Esc取消 D:\Work」，选中目录行时为「↵跳转」 |
| K-30 | P3 | 「最近访问的目录」把对话框当前所在的目录也列出来，并允许同一目录重复出现（大小写、结尾反斜杠不同）；点它等于原地跳一次 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：新增 `pathnav.recentDirs()`，按 `normFolder().toLowerCase()` 去重并剔除当前目录，启动器与 `quickswitch://jump` 两条路径共用同一函数（避免渲染与快捷键各算一份）。实测：recents `D:\Work`（当前）/ `D:\Work\Docs` / `Desktop` → 只列 Docs 与 Desktop；`D:\Work\Docs` 与 `D:\Work\Docs\` 合并成一条 |
| K-31 | P3 | 输入 `%USERPROFILE%` 不被认成路径，被当成搜索词，用户按资源管理器地址栏的习惯粘贴过来只会得到一堆不相干结果；`~` 本来就认得，两者语义相同却只有一个能用 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：`resolvePath` 先把 `%USERPROFILE%`（大小写不敏感）折叠成 `~`，`isPathLike` 认 `%` 开头。`test:pathnav` 增四条断言：`%USERPROFILE%` → 主目录、带子目录时接上、小写形式、`~\Desktop` 同结果 |
| K-32 | P2 | 中文/日文输入法正在拼写时按回车确认候选词，会被当成「确定」直接跳转对话框（输入 `项目` 跳到第一个命中项）；同样是输入法里的退格会把路径退成上一级 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：`onKeyDown` 顶部先判 `e.nativeEvent.isComposing \|\| e.keyCode === 229` 直接返回，候选词窗口自己吃掉 Enter/Backspace/方向键。`test:pathnav` 增两条断言（守卫存在、位置在所有按键分支之前）。探针实测：`d` 下派发 `isComposing: true` 的 Enter 后输入框仍为 `d`、列表不动；普通 Enter 才清空并跳转 |
| K-33 | P3 | 最近访问的目录超过可见行数（默认 3 / 最多 8）时，↓ 能走到末行但列表不跟着滚，高亮跑到面板外，用户看不到自己选中了哪一条 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：QS 目录行补 `data-idx`，「滚动到选中行」的 effect 兼容 QS 的两套选中（recents 用 `dirSel`、输入列表用 `selected`）。探针实测 8 条 recents 按 ↓ 到末行：`.list-wrap` `scrollTop 217`、选中 `kestrel`、`visible: true`（此前量的是 `.list`，恒为 0，属测量口径错） |
| K-34 | P3 | 最近目录数量变少（换了工作目录、recents 被清）后 `dirSel` 仍停在旧下标，回车没有反应，看起来像「跳转失灵」 | fixed | 1.4.8 | 主干 | — | 已修（主干，未发版）：新增收口 effect，`qsRecents` 变短时把 `dirSel` 钳回 `[0, len-1]`。探针实测 8 条 → 2 条后选中回到第 1 行 `Docs`，回车仍有效 |
| K-35 | P3 | 最近访问的目录比窗口给的 3 行多时，一旦滚动，「最近访问的目录」这行标题跟着滚出视区，往下只剩一串没有说明的路径 | fixed | 1.4.9 | 主干 | — | 已修（1.4.9）：组头从滚动容器里提到容器外，QS 的 `.body` 改纵向布局、`.list-wrap` 补 `min-height: 0`，组头仍占同一个 28px，Rust 侧几何不变。探针实测 8 条 recents、列表 `scrollTop 217` 到底部时组头 `top 51`、`inCard: true`、`overlapsWrap: false`；`overflowing: []` 未变 |
| K-36 | P3 | QS 里按 Tab 什么都不发生：代码里 `preventDefault()` 之后只在非 QS 分支开行操作菜单，QS 分支是空的 | fixed | 1.4.9 | 主干 | — | 已修（1.4.9）：Tab 改成 shell 风格补全，把当前高亮的目录写进输入框（带结尾分隔符，`d` → ↓ → Tab 得到 `D:\Work\Docs\`），Ctrl+K 仍开行操作。`test:pathnav` 增两条断言（Tab 分支不被 Ctrl+K 吞、`setQuery` 用 `normFolder`）。探针实测补全值 `D:\Work\Docs\`，按 Esc 清空后行为不变 |
| K-37 | P2 | QS 目录行的行高 46、字号（继承 14）、图标（JSX `size={18}`）全部写在共用层，四套皮肤渲染成同一节拍（设计值 44/48/46/40、12.5/13/13/12、16/18/20/15），是 DPP §7.1 原则二点名的「共用层写皮肤专属数值」 | fixed | 1.4.9 | 主干 | — | 已修（1.4.9）：新增 `--qs-row-h` / `--qs-dir-fs` / `--qs-ic` 四套皮肤令牌，共用层只留 `var()`；图标改由 `.qs-ic svg` 覆盖 JSX 的 `size` 属性。Rust 新增 `qs_metrics(style)` 按皮肤算窗口高度，`npm run test:qsgeo` 解析两侧数值并逐项比对。实测：44/48/46/40、12.5/13/13/12、16/18/20/15 |
| K-38 | P2 | QS 的组头与路径行固定 28px、底栏固定 34px，也写在共用层（设计 28/26/30/26、32/32/34/30），Ant 底栏比设计高 4px、Apple/Material 组头各差 2px，属同一类共用层违约 | fixed | 1.4.9 | 主干 | — | 已修（1.4.9）：`--qs-head-h`、`--foot-h` 进四套皮肤块，Rust 的 `chrome` 改为 `QsMetrics::chrome()` 按皮肤累加。实测：组头 28/26/30/26、底栏 32/32/34/30 |
| K-39 | P2 | QS 搜索栏只在皮肤块里给了高度，但数值与设计不符：Fluent 58（设计 48）、Ant 42（设计 32）、Apple 56（设计 58）；Ant 的上边距 7/8 也与设计的 10/12 不同 | fixed | 1.4.9 | 主干 | — | 已修（1.4.9）：Fluent 48、Apple 58、Ant 32 + 10px 上边距，Material 保持 44 + 8px 上边距；Rust 的 `bar` 计入该上边距（52/42），实测搜索栏 48/58/44/32 |
| K-40 | P2 | 快速切换卡片直接用 `--radius-win`（18/20/22/8），而设计稿里弹窗是独立表面 8/14/20/8：Fluent 圆了 10px、Apple 6px、Material 2px（圆角容差按 DPP §6.3 是 0.5px） | fixed | 1.4.9 | 主干 | — | 已修（1.4.9）：`theme.ts` 新增 `QS_RADII` 并按 `cornerRadius/18` 缩放写出 `--radius-qs`，QS 卡片用它。实测圆角 8/14/20/8 |
| K-41 | P3 | QS 选中底色两处走偏：Fluent 用中性 `--hover`（4.3%）而非设计的 7% 主色；Material 16%（设计 13%）、Apple 8%（设计 10%） | fixed | 1.4.9 | 主干 | — | 已修（1.4.9）：Fluent 加 7% 主色底并保留 3px 竖条，Material 13%，Apple 10%。实测选中底 `accent .07` / `text .10` / `accent .13` / `accent .18` |
| K-42 | P1 | 四套皮肤声称 HIG / Fluent 2 / Material 3 / Ant Design，但没有任何官方 Design Kit 登记（kit 名称、版本、来源、取值组件名四项全缺），按 DPP §7.2 属「冒用规范名」，规范值状态只能是 `pending-baseline` | fixed | — | 主干 | — | 待办：本机已按 DPP §15.6 建 `~/.dpp/machine.json`（`kitsRoot=D:\DesignKits`、`repoPath=D:\DesignSystem`）与 `~/.dpp/projects.json`（kestrel 根），`kits.py where` 已认到两个路径；`kits.py verify` 实测本机就绪 **4/4**（2026-12-05 晚补齐：缺的 fluent2 / m3 / ant 由 Mac 经飞书云空间中转传回本机，落 `D:\DesignKits`；hig 115,181,873 B sha256 `f5aa2f4f…`、ant 29,074,721 B sha256 `744ba4c2…` 与清单一致，fluent2 59,946,658 B、m3 57,363,826 B 是 `.fig`，按清单只校验存在性）。按 §7.3「清单是全局事实、缓存是本机事实」只认本机 `[ok]`。kit 已就位，取值的阻塞解除；`design/` 合同可写 `themes.<skin>` 取值，但升 `active` 仍须先拿到 `design/DEVIATIONS.md` 三条偏离的批准 |
| K-43 | P1 | 项目没有 `design/` 合同四件套与渲染门禁，DPP §3 必交产物全缺，规范值只能挂 `pending-baseline`；`tools/parity/status.mjs` 里记为 `pending-adopt` | fixed | 1.4.9 | 主干 | — | 已修（主干，未发版）：建 `design/design-contract.json` + `DESIGN-CONTRACT.md`（四皮肤 8 元素 × 8 字段，值取自 `design/render-audit/design-baseline.json`）、`parity.config.json`（`validate.mjs` 校验 OK，8 选择器）、`DEVIATIONS.md`（D-01~D-04）、`e2e/design-audit.mjs`；`npm run design:verify` 收入 CI。`status.mjs` 由 `pending-adopt` 升 `active`，`cfg=y contract=y report=y dev=y kits=4/4` |
| K-44 | P2 | 门禁首跑 43/64：列表内缩四皮肤一律 6px（设计 0/6/8/0）、组头字号四皮肤固定（设计 10.5/11/10.5/10）、底栏字号四皮肤 12（设计 10.5/11/10.5/10.5）、行圆角散落在各皮肤规则里（设计 0/8/999/0）、Ant 选中底 18%（设计 7%） | fixed | 1.4.9 | 主干 | — | 已修（主干）：四皮肤新增 `--qs-list-pad` / `--qs-group-fs` / `--qs-foot-fs` / `--qs-row-r` 令牌，`.qs-head`/`.qs-dir`/`.foot`/QS `.list` 改读令牌，Ant 选中底改 7%；`test:qsgeo` 仍绿（行 44/48/46/40、栏 48/58/52/42）。复跑门禁 **64/64 通过、0 未达标、0 读不到** |
| K-45 | P2 | 审计脚本自身三处口径错：`box.h` 用固定 330 视口导致应用被拉满、`row.y` 拿空查询态与应用路径行比对必然差 26–28px、颜色只解析 `rgba()` 把 `color(srgb …)` 全判成「读不到」（4 项） | fixed | 1.4.9 | 主干 | — | 已修（主干）：应用逐皮肤视口设成该皮肤设计稿内容高（270/288/282/256），去掉绝对 `row.y` 判定（路径行差异进 D-04），颜色解析补 `color(srgb r g b / a)` 分支；复跑 0 读不到 |
| K-46 | P3 | `.fig` 格式（fig-kiwi v101）此前判定读不出图层名，Fluent 2 / M3 只能挂 `pending-baseline`，按 §7.2 属 kit 四要素不全 | fixed | 1.4.9 | 主干 | — | 已修（主干）：`.fig` 是 zip，取 `canvas.fig` 后分块，数据块为 zstd（`28 b5 2f fd`）→ `zlib.zstdDecompressSync`，再扫描节点名；取到 Fluent `Breadcrumb`/`SearchBox`/`Corner-radius/List/Default`、M3 `List item`/`Navigation Rail`/`List container` 等，落 `design/render-audit/kit-evidence.json` |
| K-47 | P3 | 数值仍取自设计稿渲染实测，未逐值回读 kit 节点几何（`.fig`/`.sketch` 只能取组件名，内部尺寸要人工量），与 §7.2「数值取自官方 kit」有距离 | fixed | 1.4.9 | 主干 | — | 已修（主干）：`design/tools/kit-geometry.mjs` 直读 Sketch 页 JSON 与 `.fig` 的 kiwi 树（`kiwi-schema@0.5.0` + `zlib.zstdDecompressSync`），量出 12 节点几何，落 `design/render-audit/kit-geometry.json` | 触发条件已达成（工具能读到节点 bounds），转 K-48 继续收口 |
| K-48 | P3 | 面板行高/字段高与官方 kit 节点几何存在系统性差额（行高差 4~10px、字段高差 4~26px），此前只有「kit 名在盘」而无逐项实测，D-01 的 `custom` 因此缺证据 | fixed | 1.4.9 | 主干 | — | 已修（主干）：9 组令牌对照落 `design/render-audit/KIT-VS-CONTRACT.md`；仅完全相等的 apple `--qs-ic` 18（Sidebar Large 图标框）与 ant `--qs-row-h` 40（菜单项 48×40）记 `kit-confirmed`，其余按 D-01 记 `custom` 并写明差额与 kit 节点名。`.fig` 解码按 DPP 1.7.0 口径自检（M3 87,523 / Fluent 45,790 节点与官方基线一致）。不改像素（会同时破坏设计稿对齐与 64/64 门禁）；门禁复跑 64/64 |
| K-49 | P2 | 合同 `standard` 仍写 DPP 1.6.5（035b26d），而 design-system 已发 1.7.0（8159c28）：新增 `tools/parity/fig/fig.mjs` 与 `.fig` 两层容器取值口径，引用旧版属规范过期 | fixed | 1.4.9 | 主干 | — | 已修（主干）：`design-contract.json` 的 `standard` 升 1.7.0 / 824c611，`DESIGN-CONTRACT.md` 依据标准行同步；kit 几何脚本按 1.7.0 口径自检节点数（M3 87,523、Fluent 45,790 与官方基线一致），M3 行高对照改用基准档 density 0（56）而非相邻档 48 |
| K-50 | P2 | 行高/行圆角仍是项目自有尺寸，kit 实测差额 4~10px 长期挂在 D-01 的 `custom` 里；用户裁决「向 kit 靠」后需同时改设计稿、四皮肤 CSS 与 Rust 几何 | fixed | 1.4.9 | 主干 | — | 已修（主干）：行高改 fluent 40 / apple 40 / material 56 / ant 40，行圆角改 4 / 8 / 100 / 0；`docs/design/style-preview.html`、`src/launcher/styles.css`、`src-tauri/src/win/monitor.rs` 同轮更新，重跑 `design:baseline` 与门禁 **64/64**、`test:qsgeo` 通过、`cargo test --lib` 159 passed；八组令牌升 `kit-confirmed` |
| K-51 | P3 | 字号与圆角此前只有「设计稿实测」，kit 侧没量过：Sketch 文本样式、`.fig` 变量别名链都没解析，D-01 无法说明差额来源 | fixed | 1.4.9 | 主干 | — | 已修（主干）：`kit-geometry.mjs` 增加文本字号探针（Sketch `MSAttributedStringFontAttribute.attributes.size`、`.fig` `fontSize`）与圆角探针（`fixedRadius` / 点圆角 / `cornerRadius`），量到 8 组字号（apple 行 15 / 组头 13、fluent 14、M3 headline 16、ant 14）与 4 组圆角；合同对照扩到 17 组，剩余 custom 为字段高与行标签字号，差额写回 D-01 | 字号未改，等用户裁决 |
| K-52 | P2 | 组头高与行标签字号仍与 kit 差 1~26px（fluent 28/32、material 30/56、ant 26/32；字号 12.5/13/13/12 对 14/15/16/14），`kit-confirmed` 只到 9/17 | fixed | 1.4.9 | 主干 | — | 已修（主干，用户批准）：组头/路径行高改 32/24/56/32、行标签字号 14/15/16/14、ant 图标 16；设计稿 `.qhead2/.qloc/.dn/.dico`、CSS 令牌、Rust `QsMetrics` 同轮更新，`design:baseline` + `contract-tables` 重生成，门禁 64/64，17 组映射全部 `kit-confirmed`；apple 24 无 kit 同形节点，仍挂 D-01 | 组头/底栏字号仍未映射，见 D-01 |
| K-53 | P2 | `--qs-head-h` 的 kit 溯源指错对象：fluent 挂 `SearchBox`、material 挂 `Text field`、ant 挂 `Input Medium`，这三者都是输入控件，不是组头；同时 QS 搜索栏高度仍写死在 `.bar`（58/48/52/42），共用层带着密度数字，DPP §7.1 违规且无令牌可查 | fixed | 1.5.1 | 主干 | — | 已修（主干）：kit 探针新增 `Section header` 同形节点（fluent `Section header 240×32`、M3 `Building Blocks / Section header 616×56`），两条 head-h 改指该节点仍 `kit-confirmed`；ant 承认 kit 无分组标题节点、退回 `custom`（对照 17 → 16 组）；新增 `--qs-input-h`（48/58/44/32）取代写死高度，`.bar` 回落 `var(--qs-input-h, 58px)`，`test:qsgeo` 增断言；`design:verify` 增加 `--fixture` 分支（`audit.fixture.*`），本机与 CI 两条设置路径都验到 64/64 | 无像素变化，随下一版可见变更一起发 |
| K-54 | P2 | QS 与它所附着的文件对话框「有时不在同一层」：面板悬在半空，中间插进用户刚切换过去的窗口，对话框被压在下面 | fixed | 1.5.1 | 主干 | — | 已修（主干）：`keep_above` 不再用 topmost 位当状态机。根因实测——`HWND_NOTOPMOST` 把窗口停在**非 topmost 带顶部**（三窗口探针：未激活的对照窗口 idx 6 在 box idx 5 之下），所以「对话框不是前台就踢出 topmost 带」等于把面板抬到用户刚切的窗口之上；且 `SetWindowPos` 的 `hWndInsertAfter` 指「最终在上」的窗口，传 anchor 会把面板压到其下（同一探针里 box idx 7 > dialog 6）。改为：panel 的 band 跟随 anchor（普通对话框→普通窗口），位置永远紧贴 anchor 上方（传 `GetWindow(anchor, GW_HWNDPREV)`，邻居是 topmost 时改传 `HWND_TOP` 免得两带来回拉锯），判定跳过隐形窗口（`IsWindowVisible`，最多 12 跳）。实测三种情形（旧落点 / 上方是 topmost 窗口 / 对话框被抬回前台）各只 1 次 `SetWindowPos`，紧接着的第二次调用 0 次重排；`cargo test` 159 passed / 13 ignored，`clippy -D warnings` 干净，test:qsgeo / styles / releases / window / palettes / controls / updater / installer / run / pathnav 全过 | 需真机在 Explorer 文件对话框上复测；版本归 1.5.1 |
| K-55 | P2 | QS 三条残留：①对话框弹出模态子窗口（「文件夹已存在」）时盒子仍停在屏幕上、写进去的路径被丢弃；②拖对话框时盒子落后若干帧；③贴屏幕边缘上翻的落位算术没有单测，改一次就得靠真机看 | fixed | 1.5.1 | 主干 | — | 已修（主干，提交 `0d43b18`）：①follower 增「owner 被禁用」一态（`IsWindowEnabled(h)==0` → 隐藏并保留绑定），模态关闭走 `resume_quick_switch` 不抢焦点、已手动关掉的盒子不复活，`quick_switch_apply` 用 `window::dialog_blocked` 提前返回 false；②`win::set_bounds` 自己发同步 `SetWindowPos`（tao 的 setter 带 `SWP_ASYNCWINDOWPOS`，请求要等 webview 线程才生效），位置与尺寸合成一次调用、失败回落 tauri setter；③落位策略提成纯函数 `place_box`，加 7 条单测（贴下满高 / 按整行收缩 / 贴底上翻 / 仅一行 / 两侧皆不够贴工作区顶 / 右边缘内收 / 超宽），断言高度恒为 chrome+n×行高且不越出工作区。`cargo test` 170 passed / 13 ignored、`clippy -D warnings`、`fmt --check`、`test:qsgeo`、`test:styles`、`design:verify` 两分支各 64/64 | ①③需真机复测：本机桌面会话不可交互，结论来自单测与源码 |
| K-56 | P1 | 空闲时进程吃掉约 85% 单核、常驻 1150 MB：索引 230 万条 / 快照 60 MB。根因三条，都在索引侧：①排除列表迁移把「空列表」读成「用户把 49 条预设全删了」，该 profile 实际什么都没排除（AppData 占六成）；②`replace_subtree` / `remove_paths` 每次目录事件 drain 整个 Vec 并重建 230 万条路径的哈希表，300 秒里 applier 占 82–183 秒 CPU；③走查不跳 reparse point，`C:\Documents and Settings` 指向 `C:\Users`，同一批目录被换名反复走，索引顶到 250 万上限 | fixed | 1.5.2 | 主干 | — | 已修（主干，未发版）：①`migrate_excludes` 升到 v5，只对「自定义为空且 V3 预设全关」这一指纹做修复，且不再拿旧的平铺拆分逻辑处理已分栏的 v4 profile（否则会把 49 条全关）；空列表一律按「从未配置」采纳默认；②新增 `drop_slots`，`by_path` 按被删槽位 swap-remove 增量维护，`replace_subtree` 只扫一遍求受害槽位、新条目尾部追加，O(受影响) 而非 O(全库)；③走查过滤 `FILE_ATTRIBUTE_REPARSE_POINT`；同目录子树走查统一去抖（15 s，≥2000 条 120 s）+ 每分钟 2 s 走查预算；跟随线程无绑定时 120 ms 一跳（有绑定仍 16 ms）；去掉未调用的 clipboard / opener / process 三个插件。实测（MS-7B54，索引重建后 603,454 条 / 17.4 MB）：空闲 CPU 8.45 s/10 s → 0.11 s/30 s，常驻 1150 MB → 303 MB，`setup: begin → done` 860 ms、索引后台装载 1.88 s；`cargo test` 174 passed / 13 ignored、`clippy -D warnings`、`fmt --check`、九组前端用例、`design:verify` 两分支 64/64 | 重建走查单次 281 s（并行、峰值 317 MB），属一次性成本；待发版 |
| K-57 | P1 | 「QS 还是闪得厉害」：附着面板每次出现/返回/拖动都可看见重绘。根因四条都在「把一个静止窗口反复重新摆一遍」上：①`position_for_dialog` 每次返回对话框都无条件 `set_size`+`set_position`，tao 的 setter 带 `SWP_ASYNCWINDOWPOS`，落到 UI 线程是两次 `WM_WINDOWPOSCHANGED` + WebView 重排 + 重绘；②`show()` 之后才清 topmost，面板先浮在全屏最上再沉到对话框带，闪两帧；③出现时几何被应用两次（show 一次、follower 首 tick 用 `last=(0,0,0,0)` 再发一次）；④follower 每 16 ms 查一次 z-order，判定为假就 `SetWindowPos`，半透明窗口每帧一次放置；模态/最小化往返不清内容而是重放 enter 动画。修法：几何先读真实矩形再决定是否移动、需要动就一次同步 `set_bounds`；topmost 在 `show()` **之前**清；follower 用窗口真实矩形（而非缓存 `last`）判断是否需要移动；z-order 检查节流到 60 ms 且需连续两次命中；模态让位加 120 ms 去抖；「同一会话返回」发 `quickswitch://resume`（保留查询/列表/光标，`data-enter` 不重放），`fresh` 才发 `quickswitch://show`。另：QS 的 `.card` 取消 200 ms 过渡（`transition: none`），且 `data-enter` 改为处理器内同步翻——隐藏窗口的 rAF 被 Chromium 节流，翻页可能落在 `show()` 之后，首帧就是 opacity 0 的空白矩形 | fixed | 1.5.2 | 主干 | — | 已修（主干，未发版）：改动 5 个文件（`win/mod.rs` 新增 `window_rect` / `qs_z_ok`，`win/monitor.rs`、`ui.rs`、`lib.rs`、`Launcher.tsx`、`launcher.css`）。实测启动后静止 5 秒计数行 `qs 5s: geom=0 zfix=0 show=1 hide=1`（无重绘）；`cargo test` 177 passed / 13 ignored、`clippy -D warnings`、`fmt --check`、`tsc --noEmit`、test:styles / test:qsgeo、`design:verify` 两分支 64/64 | 需真机在 Explorer 对话框上复测：本机桌面会话不可交互（`SetForegroundWindow` 返回 False），拖动/返回的手感只能人工判定 |
| K-58 | P1 | 「有的时候对话框都关掉了，但 QS 还在」：面板孤零零留在桌面上。根因是**所有权的空洞**——`end_session` 把 `state.dialog` 清成 `None`，但「隐藏面板」这一步被缓存的 `launcher_visible` 标志门控，而该标志由三个线程写（吸附线程、失焦确认、快捷键）；只要有一次丢更新，就留下「无绑定 + 窗口可见」的孤儿态：此后 follower 的每个分支都以绑定为前提，**再没有任何人看这个窗口一眼**，点桌面也关不掉（`qs_active` 为真时失焦被忽略）。另有一条同类路径：HWND 回收后绑定仍指向旧句柄，`IsWindow` 一直为真，面板跟着一个陌生窗口走。修法：①`end_session` 改为无条件 `hide_launcher`（幂等；仅 `launcher_override` 时跳过，因为那一角色按设计没有绑定）；②follower 顶部自愈——`无绑定 && qs_active && 非 launcher` 一律收起并打日志；③句柄回收 watchdog，每秒采样一次 `GetClassNameW`，不再是 `#32770` 即判会话结束。判定提成纯函数 `orphaned_box(bound, qs_active, launcher_owning)` 并加 3 条单测 | fixed | 1.5.2 | 主干 | — | 已修（主干，未发版）：`cargo test` 177 passed / 13 ignored（新增 3 条）、`clippy -D warnings` 干净、`fmt --check` OK；日志新增 `follower: no binding left -> hide orphaned box` 与 `follower: .. is .. now, not a dialog -> end session` 两条口径，真机再犯可直接定位 | 需真机复测：打开对话框 → 关掉 → 面板必须同帧消失；本机无法复现前台链路 |
| K-59 | P2 | 冒烟结论一度不可信：`cargo build --release` 出来的 `target\release\kestrel.exe` 是 **dev 模式**，窗口去连 `devUrl`（`localhost:5273`）而不是内嵌前端，实机截图是 `ERR_CONNECTION_REFUSED`。根因不是 `[profile.release] debug = true`（先前的判断是错的）：tauri 2 在它自己的 build.rs 里算 `let dev = !has_feature("custom-protocol")` 并输出 `cargo:dev=`，tauri-build 再据此 emit `cfg(dev)`；纯 `cargo build --release` 不打开 `tauri/custom-protocol`，release 就是 dev | fixed | 1.5.2 | 主干 | — | 已修（主干，未发版）：①实机验收统一走 `npm run app:exe`（新增，等于 `tauri build --no-bundle`，自带 custom-protocol，产 `target\release\kestrel.exe` 不打安装包）或 `npm run app:build`（出安装包）；要手敲 cargo 时是 `cargo build --release --features tauri/custom-protocol`；②启动日志首段固定打印 `build: release — embedded dist` / `build: dev — custom-protocol OFF, loads devUrl`，模式错了第一眼就能看见。取证：`target\release\build\kestrel-*\output` 里 `rustc-cfg=dev`，12-08 10:59 那次（cargo）为 True，12:13 那次（`npm run app:exe`）为 False；重建后日志首段 `build: release — embedded dist` | `cargo build --release` 只用于跑门禁与单测，不可用于实机验收 |
| K-60 | P1 | 「刚打开对话框的时候，QS 还是会闪几下」：三处缺陷都只在「首次吸附」时同时出现。① 前端 `data-enter` 是同步翻的，`data-qs` 却要等 React commit（晚一拍），中间那一帧卡片仍带着启动器的 200 ms 淡入过渡，窗口 40 ms 后就 `show()`，第一帧是半透明的；② `set_min_size` 走 tao 的窗口线程（`set_min_inner_size` 存约束后再 `set_inner_size(当前尺寸)`），紧随其后的同步 `SetWindowPos` 仍会被启动器的 520×320 最小尺寸夹住，盒子先以 ~90 px 偏高的尺寸出现，下一次 follower tick 才纠回来；③ follower 把 `IsWindowEnabled(h)==0` 当成「有模态提问」，而 shell 在对话框刚打开、渲染视图时会禁用对话框，持续时间超过 120 ms 去抖 → 隐藏 → 恢复 → 再隐藏。另有一处非缺陷：`position_for_dialog` 每次返回对话框都重设最小尺寸，等于每次多一次 resize，可见重绘 | fixed | 1.5.2 | 主干 | — | 已修（主干，未发版）：①`quickswitch://show` / `resume` 里先同步写 `data-qs="true"` 再翻 `data-enter`，并新增 `.shell[data-qs="true"][data-enter="true"] .card{opacity:1;transform:none}` 兜底；启动器切回时同步写 `data-qs="false"` 保住淡入；②新增 `ui::place_hidden()`，隐藏态下 `set_bounds` 后回读 `window_rect` 校验，不符则 8/16/32 ms 重试（最多 4 次）；③新增 `owns_visible_popup()`（枚举顶层窗口，`GW_OWNER==对话框 && 可见 && enabled`）与纯函数 `steps_aside(disabled,popup_up,waited_ms)`，无 popup 只算「忙」不隐藏；④`position_for_dialog` 去掉 `set_min_size`，最小尺寸只在 show 路径（隐藏态）放松一次。门禁：179 passed / 13 ignored（新增 2 条）、clippy / fmt 干净、tsc 与 test:styles / qsgeo / window / run / pathnav / releases 全过 | 真机复测：装上 1.5.2 或新包后连开三个对话框，看日志有无 `disabled for ... by a modal` 与 `qs 5s: geom=` 抖动 |
| K-61 | P1 | 「刚打开对话框的时候，QS 还是会闪几下」在 1.5.3 之后仍有残留：审计发现九处缺陷互相叠加，且**没有一处是单线程内自洽的**。①吸附路径用 40 ms 固定等待代替握手，冷启动时 React commit + 样式重算超过任何常数，`show()` 打到的仍是启动器布局；②同一对话框可被三条线程重复挂载（前台事件 / follower 恢复 / Ctrl+G），每次都重发模式事件、重 `show`、重定位，画面被画两遍；③模态让位与最小化恢复被前台事件当成「新对话框」，清空查询并重放进入动画，与 follower 的 resume 撞成双路径；④`show_launcher` 用 `launcher_visible` 判尺寸，而盒子在屏时该标志也为真 → 启动器被画进 ~300×230 的盒子里；⑤失焦关闭走 `hide_launcher` 而不归还 QS 会话，与快捷键关闭语义分叉；⑥`resume_quick_switch` 不查 dismissed，用户在对话框上关掉的盒子被启动器往返复活；⑦候选扫描走两个进程级全局缓冲且无锁，follower 与前台工作线程可互相 `clear()`；⑧`place_hidden` 末次重试后还多睡一次；⑨`disabled_since` 不随换绑重置，第二个被禁用的对话框继承上一份耗时直接跳过去抖。修法：ack 握手（150 ms 预算 + 超时照显）、`ATTACH_LOCK` 单飞 + 已绑定只重定位、`qs_stepped`（CAS 消费）让恢复走 resume、`was_box` 判尺寸且仅在隐藏→可见时 center、失焦改调 `close_launcher`、resume 加 dismissed 早退、扫描加锁、去掉末次睡眠、换绑重置 `disabled_since` | fixed | 1.5.3 后 | 主干 811f6df | — | 已修（主干，未发版）：183 passed / 13 ignored（新增 `launcher_needs_footprint` 三组合、ack 放行、迟到 ack 不得满足下一次等待、ack 预算上下界共 4 条）、`clippy -D warnings` 干净、`fmt --check` OK、`tsc --noEmit` OK、test:styles / qsgeo / window / run / pathnav / releases 全过（48 版 / 163 条）；日志新增 `already attached -> reposition only` 与 `no ready ack in 150ms -> showing anyway` 两条口径 | 真机复测：装新包后连开三个对话框，日志里不应出现 `no ready ack`；`show_qs` 每次弹出只应有一条 |
| K-62 | P1 | 「点更新之后是自动安装的，但界面上会显示立即安装」：安装模式下下载完成就直接把安装包交给 helper 并退出，可面板同时落在「下载完成 + 立即安装」那一屏，按钮还在。真正的危险不是点了没反应（组件里的 `installStarted` ref 会挡），而是**这个 ref 随组件一起消失**：设置页点一次「检查更新」会让更新块从 `chkState==="done"` 掉回 `checking` 被卸载，启动器折叠 `updOpen` 同样卸载，切页再回来也是全新实例——守卫全没了，此时点「立即安装」或「更新」就是第二次 `spawn_helper`，temp 里再复制一份 helper，两个安装器同时改同一批文件。另外 `update_download` 没有单飞：双击、重挂载、复查后重按都会各起一个任务（`unique_path` 还会给第二份起 `(1)`），下载任务也会互相抢同一个目标 | fixed | 1.5.4 后 | 主干 ac725f6 | — | 已修（主干，未发版）：①安装模式下载完成直接进 `installing` 屏（无按钮、留路径），只有「仅下载」落在带安装按钮的完成卡；判定提成 `phaseAfterFinish(mode)`；②`update_install` 十秒内拒绝第二次接管并返回 true（调用方照常退出），窗口过后允许重试，UAC 取消不至于永久卡死，判定提成 `handover_is_recent` 并加单测；③`update_download` 单飞，已有任务返回其 id，重挂载接回同一次传输；④设置页更新块改按 `chkResult` 渲染、启动器面板改 `display:none` 保持挂载；⑤新增「正在安装更新」「安装程序已启动，Kestrel 会自动退出」五语。门禁 184 passed / 13 ignored、clippy -D warnings、fmt --check、tsc、六组前端用例全过 | 真机复测：1.5.4 上点「更新」后按钮必须立刻消失且不再出现；日志里 `install already handed over` 只应在异常重复时出现一次 |
| K-63 | P1 | 安装包自始至终没有核对过内容：`update_download` 只依赖 HTTPS 与 `Content-Length`，下完直接发 `done`，前端拿到路径就交给 helper。镜像返回一个同长度错误页、被截断的文件或替换过的二进制，全都表现为「一个有大小的文件」，没人能分辨。`ReleaseAsset` 里根本没有 `digest` 字段——Release API 早就给了，前端解析时被丢掉 | fixed | 1.5.5 | 主干 | — | 已修：①`ReleaseAsset` 增 `digest`，`sha256Of()` 统一 `sha256:<hex>` 与裸 hex 两种写法、非法即视为无校验；②`update_download(url, file_name, mode, sha256, size)`，下载完成先 `verify_download`：核对磁盘字节数与 `size`、再 `sha256` 比对 `digest`，不符则删包、发 `error`，不再发 `done`；③无 digest 的版本不下装，前端直接给「这个版本没有可校验的安装包，请到发布页手动下载」，符合规范 §9.7 的默认行为；④`normalize_sha256` / `hash_file` / `verify_download` 提成纯函数并加两条单测（两种写法、少一位、多一字节、哈希不符、无 digest、大小不符、传目录）。门禁 186 passed / 13 ignored、clippy -D warnings、fmt --check、tsc、六组前端用例全过；日志新增 `update: rejected <原因>` | 真机复测：把某个 Release 的 digest 改一位后下载，应删包并报「安装包校验失败」；改回原值后正常安装 |
| K-64 | P1 | 搜索链路审计（`search.rs` + `commands/search.rs`）查出五处：①只写过滤条件（`size:>10mb`、`dm:today`、`size:5mb`）时，`do_search` 的进场判断只认 terms / exts / `type:` / `in:`，文件搜索整段不执行——面板答"没有结果"，其实索引从没被问过；②`in:"C:\Program Files"` 从来没生效过：`in:` 的值是在按空格切词之后才去引号，路径早被切两半，`c:\program` 当了过滤条件、`files"` 反倒成了关键词；③`size:` 支持区间而 `dm:` 不支持，`dm:2026-01-01..2026-02-01` 被静默忽略；④`size:1-5mb` 左端按 1 字节算（单位没从右端借），语义变成"≤5MB"；⑤`parse_date` 对 `LocalResult` 直接 `unwrap()`，在午夜发生 DST 跳变的时区会 panic，把整个搜索线程带走 | fixed | 1.5.6 | 主干 63871f7 | — | 已修：`ParsedQuery::filters_files()` 把 size / dm 计入进场判断；`take_quoted_path()` 在切词前整段摘出 `in:"…"` / `path:"…"`（大小写不敏感，引号未闭合时退回旧行为）；`dm:` 增 `..` 区间；`parse_size_scaled()` 让左端借用右端单位；`local_midnight()` 用 `LocalResult` 三分支替代 `unwrap()`；`match_score` 统一带 fuzzy 参数，应用 / 内置命令 / 自定义命令先前走的是模糊恒开的旧入口，关掉"模糊搜索"只对文件生效，现在三处都跟随设置 | 单测 193 passed / 13 ignored（新增 7 条：过滤单独成查、引号路径、size 单位、dm 区间、DST 日期不 panic、自定义命令与应用的 fuzzy 开关）、clippy -D warnings 干净、fmt 干净 | 待办（未动，见 K-65）：`pinyin_fields` 丢弃非 CJK 非 ASCII 字符 |
| K-65 | P2 | `pinyin_fields` 把非 CJK 的非 ASCII 字符整个丢掉：`ch.to_pinyin()` 返回 `None` 时既不进首字母也不进全拼。两个后果——① `café.txt` 的 `py` / `pyf` 变成 `caf.txt`（少一个 `e`），用 ASCII 输入 `cafe` 搜不到它，索引里根本没有那个字母，模糊与拼音两条兜底都过不去；② `pyf` 成了被截断的串，`caftxt` 这种没人会输的组合反而能命中，是假阳性。中文名不受影响，法语/德语/西语/北欧语的名字全中招 | fixed | 1.5.6 | 主干 8a35db0 | K-64 | 已修（选 A）：名字先做 NFD 分解，组合音标（U+0300–U+036F / U+1AB0–U+1AFF / U+20D0–U+20FF / U+FE20–U+FE2F 四段）整个丢掉，于是 `café` 折成 `cafe`，macOS 写的分解式也一并归一；NFD 拆不动的字母（`ß` `æ` `œ` `ø` `ł` `đ` `þ` `ı` `ĳ` `ŋ` `ŧ` `ħ` `ĸ` `ŉ`）走一张显式拼写表，**大小写两套都写**——折叠发生在大小写归一之前，二百万条名字的索引不该逐字符分配一个小写副本（首版只写了小写，`Łódź.txt` 折成 `odz.txt` 被单测抓住）。中文照旧走拼音；西里尔/希腊/假名仍不参与，匹配靠 `lower` 里的原字符。`INDEX_VERSION` 6→7：v6 的 `py`/`pyf` 是截断串，启动时按版本不符拒读并全量重建一次 | 单测 195 passed / 13 ignored（新增 `folds_accented_letters_into_ascii`、`an_accented_name_matches_plain_ascii_input`：预组合与分解两种写法、`ß`/`æ`/`Ø`/`Ł`/`Œ` 展开、`İstanbul` 大写带音标、中文拼音不受影响、关掉模糊仍按子串命中）、clippy -D warnings、fmt、tsc、六组前端用例全过（51 版 / 177 条 / README 51 行 / 说明 6 份） | 真机复测：升级后首次启动触发一次全量重建（230 万条约数分钟，进度走既有 indexing 提示），重建后搜 `cafe` 应命中 `café.txt` |
| K-66 | P2 | 索引中底栏溢出、最后一个按钮被裁：`.foot .hint` 是 `flex:none`，而后端在 `indexing` 时下发的是一整句「正在建立索引，结果会逐步完整」（`indexing_partial` 那句同样长）。这句话 + 四组快捷键 + 计数 + 眼睛/齿轮 一相加超过行宽，`.grow` 先塌成 0，剩下的差额被 `.foot` 自己的 `overflow:hidden` 从右侧裁掉——被裁的正是齿轮（设置入口）。默认窗口 780×540 实测溢出 18px；用户截图为 200% 缩放（等价 CSS 宽 ≈745，同在该区间）；1192 / 993 宽下只剩 0.4px 余量，等于「碰一下就切」 | fixed | 1.5.6 | 主干 | — | 已修：让提示成为唯一可让位的子项——`.foot .note{flex:0 1 auto;min-width:0;overflow:hidden}` + 内层 `.note-text` 省略号；`shell` 宽 < 900 时 `data-tight="true"` 直接把整句隐藏（半句省略号比不显示更难读，且右侧计数已经说明了同一件事），`< 700` 的窄态仍由既有 `data-narrow` 兜底；其余子项保持 `flex:none`，计数与两个图标结构上不可能再被裁。复测工具固化：`e2e/probe-footer.mjs`（headless Edge + Tauri 桩，复刻索引中状态）九档视口含 745×503，接成 `npm run test:footer` | 复测 `node e2e/probe-footer.mjs`：1490/1192/993/880/800/780/745/700/620 九档全部 `scrollOverflow=0`、无子项越过内边距（修复前 780 档为 18px、齿轮右缘 749.5 > 731.8）；780 与 745 档提示隐藏、计数与两个图标完整；993 档提示完整显示且齿轮留白正常 |
| K-67 | P2 | 搜索里两处「看着生效、其实什么都没做」的静默失效：① `type:` 的值原样存进 `kind`，而 `Scorer::score` 只认 `file` / `folder` / `dir`，其余值一律落到 `_ => {}`——`type:pdf` 这种最常见的写法于是把搜索放宽成「全盘所有文件」，而且这个 token 已被消费，连关键词都不算，界面上完全没有异样；② 首屏「收藏夹」用 `fav:<path>` 作 id，「常用」直接用文件路径作 id，两套 id 让按 id 去重完全失效，而空查询在去重与排序那一段之前就 `return` 了，于是同一个目录出现两次：一次在收藏夹横条，一次在下方带「常用」徽标的行 | fixed | 1.5.6 | 主干 | — | 已修：① `type:` 认 `file/files/文件` 与 `folder/folders/dir/dirs/文件夹/目录` 两组别名，其余值按 `ext:` 解析（`type:.PNG,jpg` 也行），不再静默放宽；② 抽出 `frequent_hits()`，「常用」跳过已是启用收藏的路径，行数按 `limit` 计（索引里已消失的路径不再白占一个位），顺带改掉「禁用收藏仍占位」那条与代码相反的注释 | 单测 197 passed / 13 ignored（新增 `an_unknown_type_is_read_as_an_extension` 覆盖两组别名与 `.PNG,jpg`、`a_favorite_does_not_repeat_as_a_frequent_row` 覆盖跳过与不跳过两种情况）、clippy -D warnings、fmt、tsc、十组前端用例全过、底栏九档探针 0 溢出 | 真机复测：搜 `type:pdf` 应只出 PDF；某个收藏目录被打开多次后，首屏不应同时出现在收藏条与常用行 |
| K-68 | P2 | 设置里「清除搜索记录」只清 `history.json`（查询日志），而首屏「常用」行来自 `usage.json`（每个路径被打开的次数）：命令执行成功、界面提示已清除，常用条目一条不少。设置里那句确认文案「会丢掉空查询时的常用条目」因此是假的；注释里「想清掉常用只能关掉历史再打开」也不成立——历史开关从不碰 `usage` | fixed | 1.5.6 | 主干 | — | 已修：`history_clear` 同时清空 `usage` 并 `save_usage()` 落盘，让命令与文案对齐（也给了用户唯一一处能重置「常用」的入口）。未动 `history_enabled` 的语义：它管的是查询日志，「常用」按打开次数统计，属另一件事 | 门禁：`cargo test --lib` 197 passed / 13 ignored、clippy -D warnings、fmt 干净 | 真机复测：设置里清除搜索记录后，首屏「常用」应清空且重启后不回来；查询日志文件同时归零 |
| K-69 | P1 | QS 框在 Illustrator「存储为」对话框上以 7.2 Hz 反复闪现：`keep_above` 只要发出过 `SetWindowPos` 就返回 true，而把门的 `qs_z_ok` 读的是真实 z 序。只要那次放置实际没落地（topmost 邻居把 `insert_after` 逼成 `HWND_TOP`、对话框自己的浮动面板占住正上方那一格、或调用被系统拒绝），判定就永远 false，于是每 137 ms 重放一次，每次重绘整块半透明分层窗体。现场：70 秒 6519 条 `z-order re-attached above dialog`，间隔恒定 137 ms，日志里没有一句记录它到底在跟谁抢这一格 | fixed | 1.5.7 | 主干 | — | 已修：新增 `keep_above_verified()`，动作带回"事后真实 z 序是否成立"，不再把"我发过请求"当成功；新增 `z_gap()`，修不动时记录框与对话框之间实际站着哪些窗口（class + 是否可见）。两次修不动即进入 8 秒 hold，hold 期间只测量不动手，关系一旦成立立刻解除——永久不匹配从每秒七次重绘降为一条日志，且能自愈 | 门禁：`cargo test --lib` 197 passed / 13 ignored、clippy `-D warnings` 干净、fmt 干净 | 真机复测：对着 Illustrator 存为对话框唤出 QS 框，`qs 5s` 行里 `zfix` 应为 0 且不再出现连续 `z-order re-attached`；若出现 `repair does not stick`，把该行 `gap=` 贴回来即可直接定位是谁占了那一格 |
| K-70 | P1 | 1.5.7 的 hold 只拦「修不动」，拦不住「修得动、下一帧又被推翻」：Illustrator 的 `#32770` 对话框会持续把自身提到最前，框被挤到对话框下方，60 ms 后又被抬回；`keep_above_verified` 每次都在**放置后立刻**读回成功，于是 `z_repairs` 恒为 0、8 秒 hold 永不触发，重摆节奏原封不动（现场 13:51–13:58 连续 `z-order re-attached above dialog`，`qs 5s` 的 `zfix` 为 8/31/27/12/28/37/37/15/26；本机用外部 `HWND_BOTTOM` 复现同样节奏，2.4 秒 17 次） | fixed | 1.5.8 | 主干 | — | 已修：新增 `z_reverts` 状态——修复验证成功后置 1，下一轮检查若又读回错位即判定「被推翻」，改把框抬进 topmost 层（`set_topmost(q,true)`）而不是再摆一次；`qs_z_ok` 相应把「框在 topmost 层、对话框不在」判为成立，抬上去之后不再产生任何放置。前台既不是对话框也不是框时自动落回普通层；换对话框、框隐藏时清零该状态。层级检查同时收口到「对话框或框在前台才维护」，切走应用后不再对着看不见的对话框调序 | 门禁：`cargo test --lib` 197 passed / 13 ignored、clippy `-D warnings`、fmt、`npm run build`（含 `tsc`）、`npm run test:releases` 53 版 / 186 条 | 真机复测：Illustrator 对话框唤出框后 `qs 5s` 的 `zfix` 应为 0 且只出现一次 `box promoted to the topmost band`（对应 `promote=1`）；切到别的应用再回来，框应仍在对话框上方 |
| K-71 | P1 | 全局热键判「可见」就关：框被别的窗口挡住（对话框退到 Explorer 后面、截图工具压在最上）时窗口 `IsWindowVisible` 仍为 true，于是按下热键关掉的是一个用户根本看不见的框，表现为「热键把 QS 关掉了」 | fixed | 1.5.8 | 主干 | — | 已修：新增 `win::window_is_front()`，用 `WindowFromPoint` 在窗内取四个内点，命中自己（含子窗体，按 `GA_ROOT` 归一）才算「真的在前面」；可见但点不到时改走 `raise_launcher()`——有绑定对话框就连同对话框一起 `activate`（`activate` 先 `AttachThreadInput` 再 `SetForegroundWindow`，跨进程合法）再 `keep_above` 挂回，没有对话框则抬起窗口本身 | 门禁同上 | 真机复测：把框所在区域用别的窗口盖住后按热键，应把对话框与框一起拉到前面，`qs.log` 出现 `hotkey: box was behind a window`；框在最前面时按热键仍应正常关闭 |
| K-72 | P2 | 无边框窗口上仍留着一圈 1px 描边：`decorations(false)` 只清非客户区，`WS_CAPTION` 还在样式里（实测 `GWL_STYLE=0x14cf0000`），Windows 11 会给带 caption 的顶层窗口画 1px 边框。卡片圆角比窗口小，这圈线就露在卡片外，像在对话框上套了一个矩形，每次重摆都跟着闪 | fixed | 1.5.8 | 主干 | — | 已修：新增 `win::clean_window_frame()`——清掉 `WS_CAPTION` / `WS_SYSMENU` / 最小化最大化位（保留 `WS_THICKFRAME`，缩放边框还要靠它），并 `DwmSetWindowAttribute` 设 `DWMWA_BORDER_COLOR=DWMWA_COLOR_NONE`、`DWMWA_WINDOW_CORNER_PREFERENCE=DONOTROUND`；窗口创建时调用一次，两条显示路径各再调一次（已是干净样式时不发任何调用） | 门禁同上 | 真机复测：框四边不应再有 1px 线；设置窗口与全局启动器同样无描边 |

### 环节复盘：审计为什么没发现 K-12（2026-12-03）

- 自查口径一直是「功能—入口—展示」三角 + 四皮肤尺寸实测 + 三态开关，全部落在窗口内部元素上。窗口自身的边缘（圆角、阴影、1px 描边、系统白底是否透出）不属于其中任何一维，所以每轮都跳过去。
- 这类缺陷只能靠像素取证：截窗口图后采样四角与中心比较颜色；四角是纯白而表面不是白色，即判失败。已把这条写进 ui-feature-audit 的验收清单。
- 更慢的一课在定位阶段：前 3 版都假设「画布颜色可调」，遂去改 `body` / `html` 底色，直到用 `#ff00ff` 探针证明那条白带确实来自画布层，才反过来确认「窗口不透明 → 圆角外必然是画布」，即画布底色怎么改都只能把白楔换成别的颜色。结论：不透明无边框窗口承载不了大于系统圆角的 CSS 圆角，只能改分层窗口。判据加了一条「成因优先按窗口是否分层排除」。`

## 1.4.1 修复记录（2026-12-02）

- **K-01**：抽出 `runHit(hit, mods)`（`Launcher.tsx:717`），`openSelected` 退化为 `runHit(navHits[selected], …)`；预览面板新增 `onRun`，命令与网页两个分支的按钮都走它。同时新增 `scripts/check-dead-controls.mjs` 与 CI 步骤「No dead controls」，禁止 `onClick={() => {}}` 再次进入主分支。
- **K-02**：两处提示统一为「已粘贴到剪贴板」→ 实际文案改为「已复制到剪贴板」，四语同步修正（原文案本身就是 "Pasted"，同样不准）。
- **K-03**：笔记 `onChange` 改为 400ms 防抖 + `onBlur` 立即落盘，避免关面板丢字。
- **K-04**：设置项说明改为新口径；同时后端在「绕道其它程序所以不跳」时 emit `quickswitch://skipped`，前端弹一行提示——让「故意不跳」和「坏了」在屏幕上可区分。
- **K-05**：清空剪贴板走既有 confirm sheet，文案说明「当前剪贴板内容不受影响」。


## 已核实无问题（本轮取证，后续不需重查）

- 58 个 `Settings` 字段全部有 UI 入口；行为类开关逐个在 Rust 侧找到消费者（`search.rs` / `index.rs` / `clipboard.rs` / `monitor.rs` / `run.rs`），未发现只存不用的假开关；`fontScale` / `compactMode` / `previewPosition` / `opacity` / `cornerRadius` / `animations` 为纯渲染参数，由前端消费属预期。
- 67 条 Tauri 命令与 `api.ts` 调用 1:1，无死命令、无未注册调用。
- 设置页快捷键表 14 条，逐条在启动器键盘分支中找得到对应实现。
- 419 个 `t("...")` 字面量键在 zh 字典中全部存在；TSX 中无未包 `t()` 的中文文本节点。
- 空态（搜索无结果 / 剪贴板空 / 窗口空）均为「为什么没有 + 怎么才会有」的口径。
- 设置窗口按皮肤取画布（1028×720 / 1036×716 / 884×766 / 1004×664），切皮肤即时 `apply_settings_metrics` 重设并居中。

### 1.4.1 交付状态（2026-12-02 收尾）

- 版本四处升 1.4.1；提交 `e82468e`；tag `v1.4.1`；Release 已发布（MSI 4,055,040 B / EXE 2,817,874 B）。
- 本机 7B54 静默安装通过后 kestrel.exe 为 1.4.1，启动一次正常（index 593,049 条、fg hook 已挂）。
- 门禁：CI `check` 在 `e82468e` 上 success。
- 仍缺 GUI 取证：K-01 点击、K-04 绕道提示、四皮肤同视口——阻塞原因是 7B54 锁屏，解锁后补。

## 真机复验（MS-7B18，2026-12-03）

7B54 锁屏无法取证，改用 7B18（已装 1.4.1，桌面可交互）作为实机环境。

- **K-01 已复验**：查询「任务管理器」→ 预览面板出现 `Button name='运行'`（UIA 树，rect 2218,1344 406x64）→ 触发后 `Taskmgr` 进程出现，窗口由启动器切到 TaskManagerWindow，`qs.log` 记 `hide_launcher`。按钮不再是空实现。
- **四皮肤同视口实测**（设置窗口，200% 缩放，逻辑值 = 物理/2）：Apple HIG 1041x728（画布 1028x720）、Fluent 2 1049x724（1036x716）、Material 3 897x774（884x766）、Ant Design 1017x672（1004x664）。四个值与规范逐个吻合，切换皮肤即时重设并重新居中，未出现沿用上一套尺寸或只换配色的情况。
- **K-04 仍未取证，且发现一个新疑点**：用 `Start-Process explorer` 打开目录、停留约 2 秒后按热键回对话框，`qs.log` 只出现 `explorer folder pending (no record kept)`，没有落 `explorer folder recorded`，因此既没跳转也没弹绕道提示。程序化打开的 Explorer 窗口是否被识别，需要读 `record_follows_dialog` 的判定条件后另开一条（暂记 K-09，open）。

### K-09 定性（2026-12-03，读源码）

- 触发点在 `src-tauri/src/win/monitor.rs:312-358`：Explorer 成为前台时按 class 取 `explorer_location(target)`（IShellWindows → IWebBrowser2 的 Document）。`explorer.exe <path>` 拉起的新窗口往往先拿到前台、shell 视图随后才加载，于是走 `None` 分支：清空 `explorer_path`，只记 `explorer folder pending (no record kept)`。1.4.0 已明确不做惰性重解（返回时再解等于“事后猜”），所以这条路径永远没有记录。
- 后果不止“不跳”：`maybe_auto_jump`（`monitor.rs:801-805`）在 `record == None` 时先早退，走不到 `return_follows_shell` 那支（`:826` 才 emit `quickswitch://skipped`）。用户在「从 Kestrel 打开所在目录 → 打开对话框 → 回来」这条产品自有路径上，既看不到跳转，也看不到任何解释。
- 影响面：`commands::files::reveal_path`、`commands::update::update_reveal`、`cmd.explorer` 都走 `shell::reveal` / `explorer.exe <path>`，「打开所在目录」这类核心操作全中；手工双击已存在的 Explorer 窗口不受影响。
- 修法建议（不动 1.4.0 的判据）：Explorer 前台事件里，对“窗口已在前台、Document 还没就绪”做一次有界重试（同 hwnd、仍在前台，约 3×200ms），拿到目录才写记录，仍拿不到就照旧不记。这与被否掉的“返回时惰性解析”性质不同——记录依旧只来自真实看到的目录。
- 顺带：K-04 的 `quickswitch://skipped` 提示也会被上面这个早退挡掉；K-04 单独复验（绕道浏览器再回来）仍待做。
- K-04 的运行时复验本轮仍未完成：代码链已核对（`monitor.rs:826` emit `quickswitch://skipped`，`Launcher.tsx:441` 监听并弹提示），但真机复验走不通——跨完整性注入后 Kestrel 的前台钩子停在 `hookwatch: hook silent 120s -> reinstall`，激活 Explorer 那段没有产生 `fg` 事件，绕道链路没走完（`qs.log` 同一时段只有 `explorer folder pending`）。K-04 保持「待 GUI 复验」。

### K-09 修法（2026-12-04，主干，未发版）

- 上一条的「有界重试」方案没有采用：重试窗口内用户可能已经切走，同 hwnd 仍前台不等于仍停在同一目录，等于把「事后猜」搬到 600ms 之后。改成**在交给 shell 之前就把目录写进记录**——这条目录不是猜的，是调用方手里的参数。
- `state.rs`：`explorer_path` 由 `Option<(String, u64)>` 改为 `Option<ExplorerRecord { path, at, ours }>`；`ours` 标明这条记录是「我们给的」还是「从窗口读回来的」。
- `monitor.rs`：新增 `note_explorer_target(state, path)`（目录取自身，文件取父目录，父目录不存在则不记）；Explorer 前台读不到位置时，`blind_keeps` 为真（`ours`）就保留并记 `explorer folder kept (opened by us)`，否则照旧清空并记 `explorer folder pending (no record kept)`。读得到位置时一律以窗口为准写 `ours=false`，即用户自己导航后我们给的那条立即失效。
- 调用点四处：`commands::files::reveal_path`（改为返回 `Result<bool, String>`——tauri 的 async 命令借用 `State` 时必须返回 `Result`）、`commands::files::open_path`（仅当目标是目录）、`commands::update::update_reveal`、`commands::system::quick_switch_apply`（无对话框、直接打开目录那一支）。
- 未覆盖：`cmd.explorer`（`shell::spawn("explorer.exe")` 无目标目录，打开的是「此电脑」，没有可记的目录）。
- 取证状态：`cargo test --lib` 159 通过（含新增 `a_blind_probe_keeps_only_the_folder_we_handed_over`），`cargo clippy --all-targets` 无警告；真机端到端（打开对话框 → 从结果「打开所在目录」→ 回来是否跳转）仍需前台会话，本机自动化做不到，留待人工。

### 真机复验续（MS-7B18，2026-12-03，本轮新增）

- **K-03 已复验通过**：设置 → 实用工具 → 快捷笔记，用 UIA `ValuePattern` 逐字符写入 12 个字符（间隔约 130ms）。`%APPDATA%\com.kestrel.launcher\settings.json` 的 mtime 全程冻结在 `21:02:10.028`，12 次输入无一写盘；停手后唯一一次写盘 `01:15:24.802`，落盘值 `quickNotes="K3-NOTE-2026"`。400ms 防抖 + 非逐字符写盘成立。
- **K-02 / K-05 运行时受阻（Blocked）**：两者承载面都在启动器「剪贴板」视图，进入方式只有 `Tab`；本机键盘注入对 WebView2 全部失效——提权 `SendInput`、提权 `keybd_event`、直发 `WM_KEYDOWN` 到 `Chrome_RenderWidgetHostHWND`、把应用降到同完整性（`runAsAdmin=false` 重启）后再发，四条路径都没有切换视图（降级后 `SendInput` 直接返回 0）。鼠标点击可以进入窗口，说明阻断只在键盘字符/功能键。设置页也没有清空入口（只有开关与保留条数），两条路都堵死。结论：代码已修，运行时证据缺，不计入通过。
- **K-04 仍未取证**：同上，程序化新开的 Explorer 窗口不产生 `explorer folder recorded`，前台钩子期间出现 `hook silent 120s -> reinstall`。
- **工具侧两条（不计入产品台账，已记进踩坑台账）**：启动器隐藏态必须按 class `Tauri Window` + 标题**精确等于**「Kestrel」定位，模糊匹配会抓到「Kestrel 设置」；UIA `BoundingRectangle` 对离屏元素返回 ∞，转 `int` 抛异常会被 `ErrorActionPreference=Stop` 中止，整次抓取静默失败、输出文件残留旧内容。

### 计划任务残留（K-11 取证，2026-12-03）

- 7B18 上存在 `KestrelWatchdog`：`Date 2026-10-30T19:37:18`、`InteractiveToken`、`<Command>"C:\Program Files\Kestrel\kestrel.exe"</Command>`、`<Arguments>--watchdog</Arguments>`，而该目录已不存在；当前唯一卸载项为 `Kestrel 1.4.1` @ `%LOCALAPPDATA%\Kestrel`。
- 成因：`commands/system.rs:311-337` 的 `service_install()` 把当时的 `current_exe` 绝对路径写死进 `/TR`；`nsis/installer.nsi` 的 `Section Uninstall` 与 `hooks.nsh` 只有 `NSIS_HOOK_PREINSTALL`，没有任何删任务的钩子；`service_status()`（`system.rs:299-301`）只做 `schtasks /Query`，不比对 `Command` 与 `current_exe`，所以新版本仍显示「守护已装」，属假阳性。
- 处置：中等完整性 `schtasks /Delete` 返回 `Access is denied`，改用提权 `schtasks /Delete /F` 成功（exit 0），复查「系统找不到指定的文件」。机器侧已清理，产品侧修法记入 K-11。

### K-10 / K-11 修码（2026-12-03，随 1.4.2 发出）

- K-10：`i18n.ts` 里中文键即文案，键从「已粘贴到剪贴板」改为「已复制到剪贴板」，en / ja / es / zh-TW 四条同步改名；`Launcher.tsx:908`（回车确认）与 `:1366`（点击条目）两处调用随键更新。注意 1.4.1 的发布说明（`releases.ts` 的 1.4.1 fix 条目）早就写着「改为已复制」，而当时中文文案根本没改——那条说明此前是假的，现在才成立。
- K-11 卸载侧：`nsis/hooks.nsh` 新增 `NSIS_HOOK_POSTUNINSTALL`，`ExecShell` 调 `%SYSDIR%\schtasks.exe /Delete /F /TN KestrelWatchdog`（SW_HIDE，不弹窗）；`$UpdateMode = 1`（升级）时整段跳过，否则每次更新都会把守护任务删掉。每用户卸载器删不掉管理员创建的任务，所以这一侧按尽力而为处理，假阳性由状态侧兜住。
- K-11 状态侧：`commands/system.rs` 新增 `task_command()` / `parse_task_command()` / `decode_schtasks()` / `same_exe()`；`service_status()` 只在任务存在**且** `<Command>` 指向当前 exe 时返回 true。旧路径残留（如 7B18 上指向已删除的 `C:\Program Files\Kestrel`）从此显示未启用，用户重新开启即由 `/Create /F` 覆盖成新路径。
- 验证：tsc / check-i18n（四语各 536 键、缺失 0）/ check-dead-controls / test:installer / test:run / test:releases / `cargo test --lib`（162 条，含新增 5 条）/ `clippy --all-targets -D warnings` 全绿；NSIS 侧另用 makensis 编译了只含该钩子的桩脚本（exit 0），确认真实构建不会因宏语法失败。

## 界面自查第二轮（2026-12-03，1.4.3 装机版）

本轮换了一套可判定的取证方式：**四角采样必须有纯色暗背景**，否则白底桌面会把「透明」和「白楔」量成同一个 255。

- 方法：临时把桌面壁纸改成纯黑 → 逐皮肤重启（先写 `settings.json` 再启动，避免和运行中的 app 抢写）→ UIA 点启动器齿轮打开设置窗 → 把遮住截图矩形的其它窗口最小化 → 整窗截图（含 16px 外扩）→ 四角取 4×4 均值，与窗口外背景色比较；同时采窗口中心色做有效性判据（背板不是纯黑则整轮判 `INCONCLUSIVE`，不出 PASS）。
- 结果（深色主题，物理像素 @200%）：
  - Fluent 2：2160×1528（1080×764），四角 0,0,0 = 背景，中心 32,35,41 → PASS
  - Apple HIG：2144×1536（1072×768），四角 0,0,0，中心 42,45,51 → PASS
  - Material 3：1856×1628（928×814），四角 0,0,0，中心 49,52,58 → PASS
  - Ant Design：2096×1424（1048×712），四角 0,0,0，中心 32,35,41 → PASS
- 四个窗口尺寸同时反证了 `settings_metrics + SETTINGS_PAD(44/48)` 在四套皮肤上都生效，不是只换了配色。
- 途中踩的三个坑（已记入 project-pitfalls）：白底桌面上做角像素判据必然量成 255；`pwsh` 默认 MTA，WinForms 背板窗口不绘制，必须 `powershell.exe -STA`；`runAsAdmin=true` 时设置窗是提权进程，鼠标/键盘注入全部被 UIPI 拦，只有 UIA InvokePattern 能穿透。

### 1.4.3 启动器对齐实测（用户截图 1556×1076，@200%）

- 卡片左缘 x=42；搜索框左缘 67；「收藏夹」标题最左 75；首枚快捷卡片 74；选中行高亮左缘 63、右缘 1481；高亮上下 y=360..455（高 96 物理 = 48 逻辑，等于 `--row-h`）。
- 换算：高亮比标题/卡片左移 11–12 物理（约 6 逻辑），比搜索框左移 4 物理；右侧比搜索框短 44 物理（约 22 逻辑）。
- 声明来源：`.list { padding: 0 6px }`（`launcher.css:258`）、`.fav-head/.fav-row { padding: 0 var(--sp-4) }`（`:271/:286`）、`.row { padding: 0 12px }`（`:348`，apple 14 / material 16 见 `styles.css:85/141`）。

### 修复后实测（2026-12-03 17:0x，K-14 / K-15）

- 取证口径：启动器本身是 DWM 合成的透明分层窗，GDI `CopyFromScreen` 只拿到背后的桌面；改用 UIA 元素矩形（真实布局，物理像素 @200%）量 K-14，用 `PrintWindow(hwnd, hdc, PW_RENDERFULLCONTENT=2)` 拿到窗口自身渲染量 K-15（背景透明处为黑、alpha 被丢弃，故读 premultiplied RGB 作为阴影强度代理）。
- K-14 四皮肤（窗口左缘 1140，取首枚快捷卡片「桌面」左缘 vs 首条结果行外框左缘）：fluent 1235/1235、apple 1234/1234、material 1233/1233、ant 1235/1235，`dLeft` 全 0；改前 fluent 行为 1216 对卡片 1235（−19 物理）。行框右侧 2147 因预览面板占位不等于收藏夹列右缘 2227，右侧不参与本次判据。
- K-15 A/B（设置窗 2096×1424，与启动器同用 `var(--shadow)`、同 18/22/30 内距；卡片边缘 device px：左 44 / 顶 36 / 底 1364）：从卡片边缘向外每 2 device px 采样取 max(R,G,B)——
  - 新令牌 顶部 `4,3,3,2,2,2,2,1,1,1,1,1,1,1,1,1,0`（≈30 device 的渐变，峰值 4）、左侧 `5,5,5,4,3,3,3,3,2,2,2,2,1,…`、底部 `8,8,6,6,6,5,4,4,4,3,…`。
  - 旧令牌（同窗口热更新回退后重拍）顶部 `1,1,1,1,1,1,1,0,0,…`（只有 1/255 的残影，肉眼即"顶部没有阴影"）、左侧 `4,4,4,3,3,2,2,…`、底部 `9,9,8,7,…`。
  - 结论：顶部由"无"变为可测渐变，左右略增；峰值仍低（premultiplied 4–5，按阴影色 42 反推边缘不透明度约 0.10–0.12），属"能看出浮起但偏轻"，若要更重需要加大窗口留白或提高 alpha，本轮未动窗口尺寸。

## 变更记录

- 2026-12-08 16:10 · 发版 1.5.3：K-60 三处首次吸附闪烁修复随版发布，安装包 / MSI / 便携包上传后回核摘要；`test:releases` 48 版 / 163 条全绿 · K-60
- 2026-12-08 16:05 · QS 首次吸附闪烁复查（未发版）：三处缺陷定位并修——前端 `data-qs` 晚于 `data-enter` 一拍（首帧半透明）、`set_min_size` 异步被 520×320 最小尺寸夹住（首帧偏高再跳）、把 shell 初始化时的「对话框禁用」当成模态（隐藏→恢复→再隐藏）；另去掉 `position_for_dialog` 里多余的 `set_min_size`（每次返回多一次 resize）。门禁 179 passed、前端全绿 · K-60

- 2026-12-08 15:26 · 1.5.2 发版（版本提交 `832be0c`、tag `v1.5.2`）：三资产上传并回核 digest 一致（exe 2,761,874 B / msi 3,887,104 B / 便携 3,542,019 B），`releases/latest` 指向 v1.5.2；收纳两批改动（性能四条根因、QS 闪烁四条 + 孤儿面板三条兜底）；门禁 `test:releases` 47 版 159 条 / README 47 行、九组前端用例、`design:verify` 两分支 64/64、`cargo test` 177 passed / 13 ignored、clippy / fmt 干净；实机冒烟 `build: release — embedded dist`、常驻 311 MB · K-56、K-57、K-58、K-59

- 2026-12-08 11:20 · QS 闪烁四条结构性修复（重绘次数、几何二次应用、topmost 先浮后沉、模态抖动）+ 孤儿面板两条兜底（`end_session` 不再被缓存标志门控、follower 自愈回收无绑定面板、句柄回收 watchdog）+ QS 出现/收起取消 200 ms 过渡（首帧即终态）；另查实 `cargo build --release` 因 `[profile.release] debug = true` 被判为 dev、窗口加载 `localhost:5273` 而非内嵌前端，冒烟必须走 `npx tauri build` · K-57、K-58

- 2026-12-06 00:36 · 启动与资源占用优化：排除列表 v5 修复（空列表不再读成「全部预设删除」）、索引按槽位增量维护不再重建全库哈希、走查跳过 reparse point、子树走查去抖 + 每分钟预算、跟随线程空闲降频、去掉三个未调用插件；重建后 603,454 条 / 17.4 MB，空闲 CPU 85% → 0.4%、常驻 1150 → 303 MB、启动 860 ms · K-56

- 2026-12-05 15:26 · 1.5.1 发版（版本提交 `11262c8`、tag `v1.5.1`）：三资产 uploaded 并回核 digest 一致（exe 2,835,940 B / msi 4,075,520 B / 便携 3,652,721 B），`releases/latest` 指向 v1.5.1；门禁 `test:releases` 46 版 155 条、九组前端用例、`design:verify` 两分支 64/64、`cargo test` 170 passed · K-53、K-54、K-55
- 2026-12-05 15:05 · QS 打磨三项（提交 `0d43b18` 已推 main）：模态子窗口禁用 owner 时盒子让位并在模态收场后无焦点复位；`set_bounds` 绕开 tao 的 `SWP_ASYNCWINDOWPOS` 改同步移动、尺寸位置合并一次；落位策略提成 `place_box` 并加 7 条单测（170 passed / 13 ignored）· K-55、DT-256、DT-257
- 2026-12-05 · QS 与对话框同层：`keep_above` 从「topmost 开关」改为「紧贴 anchor 上方 + band 跟随 anchor」，三窗口探针实测旧落点（NOTOPMOST 停在普通带顶部、压住未激活窗口）与插入方向，三种情形各 1 次重排、随后 0 次 · K-54、DT-250、DT-251
- 2026-12-05 · 按建议推进：`--qs-head-h` 溯源改正（fluent/material → `Section header` 32/56，ant 退回 `custom`，对照 17 → 16 组）；新增 `--qs-input-h` 拆掉 `.bar` 写死高度；`design:verify` 追跑 `--fixture`，本机 64/64 + CI 分支 64/64 · K-53、D-01、D-05
- 2026-12-05 · 向 kit 靠（第二轮，用户批准）：组头高 32/24/56/32、行标签字号 14/15/16/14、ant 图标 16，设计稿 + CSS + Rust 同轮改完，门禁 64/64，17 组映射全部 `kit-confirmed` · K-52、D-01
- 2026-12-05 · D-04 定案：保留底栏常驻目录、不加路径行，窗口高与 Rust `QsMetrics` 不动，偏离单回填批准人与日期 · D-04
- 2026-12-05 · DPP 收口：建 `design/` 合同四件套与渲染门禁，`npm run design:verify` 进 CI，`status.mjs` 升 active；首跑 43/64 的偏差按四组令牌改掉后 **64/64**；`.fig` 改用 zstd 解块取到组件证据 · K-43、K-44、K-45、K-46、K-47
- 2026-12-05 · kit 节点几何：`design/tools/kit-geometry.mjs` 直读四个 vendor 文件量出 12 节点 / 9 组对照，apple `--qs-ic`、ant `--qs-row-h` 升 `kit-confirmed`，D-01 原因列改写为实测差额 · K-47、K-48
- 2026-12-05 · 规范版本追平：合同 `standard` 由 DPP 1.6.5 升 1.7.0（824c611），采用官方 `.fig` 取值口径并按官方基线自检节点数；M3 行高对照改基准档 56 · K-49
- 2026-12-05 · 向 kit 靠：四皮肤行高 40/40/56/40、行圆角 4/8/100/0，设计稿 + CSS + Rust 同轮改完，门禁 64/64、qsgeo 与 Rust 测试通过，八组令牌升 `kit-confirmed` · K-50
- 2026-12-05 · 啃字号/圆角：kit 提取器增加文本字号与圆角探针（8 组字号 / 4 组圆角），合同对照 17 组，剩余差额写回 D-01；字号未改 · K-51
- 2026-12-05 · DPP 1.8.0（ba0dcd9，新增 `platform=native-canvas`）追平，与 Kestrel 无关但合同版本同轮核对 · K-49
- 2026-12-05 · 更正 K-41 记录：Ant 选中底设计稿实测为 `accent 7%`（原记 18% 系误读），已按 7% 实现 · K-41、K-44
- 2026-12-05 · kit 迁移：Mac 上 fluent2 / m3 / ant 三套经飞书云空间中转落到本机 `D:\DesignKits`，`kits.py verify` 由 1/4 升至 4/4，sha256 与清单一致 · K-42
- 2026-12-05 · 1.4.9 发版：快速切换第四批（组头移出滚动容器、Tab 补全）并入前三批（裸名字筛子文件夹、行预算、输入法守卫、长列表跟随高亮）· K-24、K-25、K-26、K-27、K-28、K-29、K-30、K-31、K-32、K-33、K-34、K-35、K-36
- 2026-12-05 · 按 DPP 逐皮肤审计 QS 后，把共用层违约与数值偏差一次改掉（行高/字号/图标/组头/底栏令牌化、搜索栏与圆角、选中底色），并补 `test:qsgeo` 门禁与 Rust 按皮肤算高 · K-37、K-38、K-39、K-40、K-41
- 2026-12-05 · 按 DPP §7.2 核查官方 kit：缓存 0/4，规范值只能记 pending-baseline，建待办 · K-42

- 2026-12-05 · QS 第三批（主干，未发版）：输入法拼写期间不吃 Enter/Backspace、长 recents 跟随选中滚动、最近目录变短后光标收口 · K-32、K-33、K-34

- 2026-12-05 · QS 第二批（主干，未发版）：目录与文件共用行预算、文件行 Enter 提示改「填入名称」、最近目录剔除当前目录并去重、支持 `%USERPROFILE%` · K-28、K-29、K-30、K-31

- 2026-12-05 · QS 打磨（主干，未发版）：裸名字筛当前目录子文件夹、空输入 Backspace 上一级、无记录 toast、底栏显示当前目录、QS 常驻滚动条、空态文案 · K-24、K-25、K-26、K-27

- 2026-12-04 · 1.4.8 发版：程序化打开的 Explorer 记一条「我们自己给的目录」，自动跳转在盲探针下保留它；快速切换四个从属控件在主开关关闭时灰化 · K-08、K-09

- 2026-12-04 · 1.4.7 发版：四皮肤分区间距令牌化 + 标题左缘对齐（实测 2 / 14 CSS → 0） · K-22、K-23

- 2026-12-04 · 1.4.6 发版：Ant 分区边距收敛为四个令牌值，发布日志按 minor 折叠并吸顶 · K-19、K-20、K-21

- 2026-12-04 · 设置页横向内缩不同源与说明贴分隔线建条并修复（12 面板 UIA 扫描 + 像素实测） · K-19、K-20

- 2026-12-04 · 发布日志 64 条平铺改为折叠分组，修掉 sticky 被 overflow 裁切 · K-21

- 2026-12-04 · 1.4.5 发版：降权失败升级为设置页警示行，警示行底色四皮肤复验 · K-17、K-18

- 2026-12-04 · 警示行底色被皮肤规则覆盖建条并修复（四皮肤像素实测） · K-18

- 2026-12-04 · 权限档位改名与服务降权回退埋点建条并修复（K-16 / K-17） · K-16、K-17

- 2026-12-03 · K-14 / K-15 随 1.4.4 发出（版本归属 1.4.3→1.4.4），发版二进制冒烟复测 dLeft=0 · K-14、K-15

- 2026-12-03 · K-14 + K-15 同批修复并复测（列表左缘四皮肤 dLeft=0；卡片阴影新令牌顶部渐变 30 device / 旧令牌仅 1/255 残影） · K-14、K-15

- 2026-12-03 · 界面自查第二轮：四皮肤四角像素复验（K-12 补证据）、启动器列表对齐与卡片投影建条 · K-12、K-14、K-15

- 2026-12-03 · 7B18 真机复验（K-01 / 四皮肤 / K-03）与 K-02、K-04、K-05 取证尝试 · K-01、K-02、K-03、K-04、K-05
- 2026-12-03 · 计划任务残留定性建条 · K-11
- 2026-12-03 · 剪贴板中文提示措辞不一致建条 · K-10
- 2026-12-03 · K-10 改文案、K-11 补卸载钩子与守护状态比对（随 1.4.2 发出） · K-10、K-11
- 2026-12-03 · 设置窗口四角白边建条并修复（K-12） · K-12
- 2026-12-03 · 桌面图标链路整体废弃、改为安装时勾选（K-13） · K-13
- 2026-12-03 · 审计口径补「窗口边缘像素采样」，记入环节复盘

- 2026-12-08 · QS 代码审计九条全修（握手 / 单飞 / 步让标记 / 尺寸判定 / 会话归还 / 扫描加锁） · K-61- 2026-12-08 · 发版 1.5.4（QS 九条全修） · K-61

- 2026-12-08 · 更新流程接管重复与面板卸载修复 · K-62

- 2026-12-08 · 更新包 SHA256 与字节数校验（K-63，随 1.5.5 发出）

- 2026-12-08 · 搜索链路审计与五处修复（K-64）、非 CJK 重音字符建条（K-65） · K-64、K-65

- 2026-12-09 · 重音字符折叠为 ASCII、索引格式升 v7，K-65 结案并随 1.5.6 发出 · K-65

- 2026-12-09 · 索引中底栏溢出、齿轮被窗口右缘裁掉建条并修复（提示改为唯一可让位子项 + `data-tight` 隐藏整句），新增 `e2e/probe-footer.mjs` 九档视口探针 · K-66

- 2026-12-09 · 搜索审计二轮：`type:` 未知值静默放宽改为别名 + 扩展名兜底、首屏收藏与常用同一目录重复建条并修复；底栏隐藏整句时把提示挂到计数 tooltip · K-67

- 2026-12-09 · 「清除搜索记录」补清 `usage.json`，让命令与设置文案一致 · K-68

- 2026-12-09 · QS 框 7.2 Hz 闪烁：`keep_above` 不校验自己是否生效造成重排死循环，改为 `keep_above_verified` + 修不动即 hold 并记录 `z_gap` · K-69

- 2026-12-15 · 本机实测 Illustrator 场景：1.5.7 的 hold 只拦「修不动」，拦不住「修得动、下一帧被推翻」，改为首次被推翻即抬进 topmost 层（K-70）；热键判「可见」就关，改为点不到即拉回对话框（K-71）；无边框窗口仍带 `WS_CAPTION`，Win11 画 1px 描边，清样式并设 DWM 无边框无圆角（K-72）
| K-73 | P1 | 「抬进最上层」这条修法在本窗口物理上做不到：对 QS 窗口 `SetWindowPos(HWND_TOPMOST)` 返回 TRUE、`GetLastError` 干净，30 ms 后回读 `WS_EX_TOPMOST` 仍为 0；`SetWindowLongW(GWL_EXSTYLE | 0x8)` 同样读回为 0。同进程其它 6 个窗口（hotkey、托盘、单实例、IME…）同法都能设上，说明不是权限或读法问题。1.5.8 据此把 `qs_z_ok` 的「topmost 特例」当出口，结果每次校验都判「位又掉了」→ 每 67 ms 一条 `z-order promotion restored`，400 行里 395 条是它 | fixed | 1.5.8 | 主干 | — | 已修：删掉整条 promotion 机制（`promoted` / `z_reverts` / `n_promote` / 三条日志全部移除），`set_topmost` 改为回读真实结果再返回，不再把「请求已发出」当「已生效」 | 门禁同上 | 真机复测：日志里不应再出现 `promotion` 字样；`qs 5s` 摘要不再有 `promote=` 字段 |
| K-74 | P1 | 重排判定数 z 序槽位，把本进程自己的 IME 辅助窗口当成障碍：`Default IME` / `MSCTFIME UI` 带 `WS_VISIBLE`，随焦点变化频繁出现在框与对话框之间；`sits_right_above` 只跳过隐藏窗口，于是框明明在最上面也被判「被压住」。实测该判定让框每秒重排 7 次、连续 7 分钟，每次都是整块半透明窗口重画 | fixed | 1.5.8 | 主干 | — | 已修：`qs_z_ok` 先做命中测试（`window_is_front`，用 `WindowFromPoint` 取框内 4 点，命中自身或其根窗口即算成立），槽位判定只作为兜底；`keep_above` 在框已在前台时直接返回，一个 `SetWindowPos` 都不发 | 门禁同上 | 真机复测：`qs 5s` 的 `zfix` 应为 0 或个位数每 5 秒，而不是每秒 1～2 次 |
| K-75 | P2 | 重排本身会整窗重绘：`SetWindowPos` 换 z 序未带 `SWP_NOREDRAW`，Windows 让整块半透明 WebView 表面失效重画，肉眼就是每点一次对话框闪一下。另：`show()` 会触发 tao 重写整份窗口样式（含 caption），显示前清理的样式必被覆盖，这是 K-72 反复「修不好」的另一半原因 | fixed | 1.5.8 | 主干 | — | 已修：重排加 `SWP_NOREDRAW | SWP_NOCOPYBITS`，只改顺序不改像素；`clean_window_frame` 从 `show()` 之前移到 `show()` 之后，并在 follower 每次 z 校验时补一次（已是干净样式时不发调用） | 门禁同上 | 真机复测：框样式应读作 `0x14040000`（无 caption）；点击对话框时框不应整块闪白或闪空 |

- 2026-12-15 · 1.5.8 本机实测纠偏：抬 topmost 在本窗口不可行（K-73），改命中测试判遮挡（K-74），重排加免重绘 + 样式清理挪到 show 之后（K-75） · K-73 K-74 K-75

| K-76 | P0 | 「本窗口不能 topmost」是误判：`SetWindowPos(HWND_TOPMOST)` 其实设上了，是 follower 的 `keep_above` 每个 tick 都在 `set_topmost(child, false)` 把它清掉（「框要和对话框同一个 band」）。5 ms × 60 次采样 `WS_EX_TOPMOST` 全为 True。旧方案把框钉在对话框同层，于是点标题栏、拖对话框、点画布（把对话框自身或其同进程主窗抬起来）都会把不透明窗口盖到框上——`IsWindowVisible=true` 而命中测试落空，就是用户说的「整个 QS 消失」；没被盖住时按秒重排，每次重排都是半透明窗口整幅重绘，就是「高频闪」 | fixed | 1.5.9 | 主干 | — | 已修：删掉 `keep_above` / `keep_above_verified` / `qs_z_ok` / `sits_right_above` / `z_gap` / `insert_after` 整套与 4 条单测，新增 `pin_above_all`（= `set_topmost(child, true)`）与 `same_process`；follower 换成 band + 前台策略：同应用每 500 ms 校验 `is_topmost`，掉了就重钉；别的应用抢前台持续 300 ms 才让位隐藏，同进程换窗口不算换应用，回到对话框则原位重现 | `cargo check --all-targets`、`clippy -D warnings`、`fmt --check`、`cargo test --lib` 195 通过 | 装 1.5.9 官方包，在 Illustrator「打开」对话框上分四段各 2.6 s、10 ms 一帧：点标题栏 / 点画布 / 拖对话框 / 空闲，被遮 0、隐藏 0、丢 topmost 0（合计 667 帧）；日志同期 `hide=0`、只有会话建立时 1 次 `pinned back`；切到别的应用框隐藏，切回对话框框在原位重现 |
| K-77 | P1 | 圆角之外仍露出直角、对话框上仍多一条边框：只清 `WS_CAPTION` 不够，窗口还留着 `WS_THICKFRAME`，扩展样式带 `WS_EX_WINDOWEDGE`，DWM 对有 size border 的窗口照样画边缘 | fixed | 1.5.9 | 主干 | — | 已修：`STRIP_STYLE` 追加 `WS_THICKFRAME`、`WS_SYSMENU`、`WS_MINIMIZEBOX`、`WS_MAXIMIZEBOX`，新增 `STRIP_EXSTYLE` 清 `WS_EX_WINDOWEDGE` / `WS_EX_CLIENTEDGE` / `WS_EX_DLGMODALFRAME`，两处一起清并补 `SWP_FRAMECHANGED`；幂等，已干净时零调用 | 实测 `GWL_STYLE=0x14000000`（只剩 `WS_VISIBLE|WS_CLIPSIBLINGS`）、`GW_EXSTYLE=0x00040018`（无 edge 位） | 逐像素判：窗口矩形四边只剩卡片自身 1px 发丝线（200% 下 2 px，色 232），该线在圆角处随弧线收口，四角外无直角、窗口外一圈为背景色 |

- 2026-12-15 · 1.5.9：纠正「本窗口不能 topmost」的误判，框钉进最上层并删掉整套旧重排引擎（K-76）；清 `WS_THICKFRAME`/`WS_EX_WINDOWEDGE` 去掉圆角外直角与对话框上的多余边框（K-77） · K-76 K-77

| K-78 | P0 | 「圆角外还有直角」的真正成因是 DWM 圆角策略，不是窗口样式：给窗口下 `DWMWCP_DONOTROUND` 时 DWM 用自带着色面把整个窗口方框填满，卡片圆角之外那圈填色（实测 `b3ceeb`，200% 下角部 4–5 px）就是一直报的直角；同一窗口同一位置只把策略换成 `DWMWCP_ROUND`，像素变成画布底色 `191919` 再接抗锯齿过渡，方角与填色一起消失。另一半：1.5.9 的 `clean_window_frame` 把两条 DWM 属性写入放在幂等判断之前，follower 每 500 ms 调一次 = 每秒 2 次边框重算，那条「对话框上多出来的边框」与部分闪烁来自这里 | fixed | 1.5.10 | 主干 | — | 已修：`clean_window_frame(hwnd, round)` 增加圆角策略参数，用 `Mutex<(HWND,i8)>` 记住已写入值，样式与策略都到位时零调用；新增 `qs_corner_rounds(style, corner_radius)`（镜像 `QS_RADII` 8/14/20/8 × `cornerRadius/18`），只在卡片半径与系统 8 逻辑像素一致时启用 `DWMWCP_ROUND`；不再写 `DWMWA_BORDER_COLOR` | `npm run test:releases` 55 版 / `cargo fmt` / `clippy -D warnings` / `cargo test --lib` 195 通过 | 装 1.5.10 官方包、Illustrator「打开」对话框实测：点标题栏 139 帧、点画布（AI 窗内）140 帧、拖对话框 161 帧，被遮 0 / 隐藏 0 / 丢 topmost 0；三次动作后角部像素仍是 `171717 … 3d3d3d ffffff`（无填色），改前同位置是 `b3ceeb ×4 → c0d5eb → e9eaeb` |

- 2026-12-15 · 1.5.10：圆角改由 DWM 按卡片半径裁切，去掉圆角外那圈填色直角；边框清理做成真正幂等，不再每 500 ms 重算一次 DWM 边框（K-78） · K-78

| K-79 | P0 | 1.5.11 三条闪/框/跳转缺陷：①「点对话框外就闪」是 `handle_foreground` 兜底分支对 `qs_active` 无条件 `set_topmost(false)`，而置顶由 follower 每 500 ms 才重钉一次——点对话框所属应用的别的窗口时前台落到该窗口，框先沉到它下面、再被下一 tick 捞回；②热键在 QS 在屏时当 dismiss（还记 `dismiss_qs`），用户想调出框却把它关掉；③对话框 1px 描边是 DWM 沿矩形画的非活动边框（实测 `#434343`），圆角处就露出直角 | fixed | 1.5.11 | 主干 | — | 已修：删掉 `handle_foreground` 的 `set_topmost(false)`（置顶带只归 follower，唯一允许降带的是 `hide_launcher`）；热键改为 `raise_launcher` + `set_focus` + 新增 `quickswitch://focus`（前端只回填光标，不重置会话），删除 `State::dismiss_qs`；绑定对话框时写 `DWMWA_BORDER_COLOR=NONE`、`end_session` 写回 `DEFAULT`；`explorer_location` 的 64 条上限改全量倒序枚举，新增 `AttachAction::Resume`（让位后回来走 Resume：不抢焦点、保留输入、并触发自动跳转） | `cargo fmt` / `clippy --all-targets -D warnings` / `cargo test --lib` 196 通过 / `npm run build`（tsc 无错） | 装 1.5.11（安装文件 hash `7C47B33B…` → `554B02A0…`，非裸 release 产物）：点标题栏 227 帧 + 点画布 251 帧 + 拖 95 px 297 帧，合计 775 帧缺席 0；400×50 条带滚动哈希 distinct 1 / transitions 0；对话框右缘 `#F0F0F0` 直入画布 `#1F1F1F`（改前 `#434343` 1px 线），四角 8x 干净圆角；资源管理器 `C:\Windows\SysWOW64` → 点回对话框，日志 `action=Resume` + `auto-jump: dialog -> C:\Windows\SysWOW64` + `navigate`，对话框面包屑实测到 SysWOW64；热键按下日志 `hotkey: box on screen -> raised, keyboard handed to it`，框留屏且输入框获得光标 |

- 2026-12-15 · 1.5.11：置顶不再被前台兜底撤掉、热键不再关 QS、对话框非活动描边 `BORDER_COLOR=NONE`、自动跳转补 `Resume` 与全量 Explorer 枚举（K-79） · K-79

| K-80 | P1 | 「本机装过」被当成「已发布」：1.5.10 打包、静默安装、四类实机验证全做完，但从未 `gh release`、main 也没推，远端 Latest 停在 v1.5.9；发 1.5.11 时才发现中间版本断了 | fixed | 1.5.11 | 1.5.11 | — | 发版前先 `git fetch --tags` + `gh release list` 对齐远端，本地 bundle 与安装记录不算发布凭据（DT-893） |
- 2026-12-15 · 1.5.11 发布：1.5.10 的内容并入本版一并发行，Release 三资产（portable zip 3,617,104 / setup 2,816,287 / msi 4,038,656 字节）已核对与本地一致（K-80） · K-80


| K-81 | P1 | 同一条窗口轮廓缺陷在三个窗口上各犯一次，因为清理函数靠「记得调」：`clean_window_frame(hwnd, bool)` 的 `bool` 不解释原因，设置窗口从建窗到显示一次都没调过（实测 `GWL_STYLE=0x14ca0000`，带 `WS_CAPTION`/`WS_THICKFRAME`/`WS_EX_WINDOWEDGE`，圆角策略是系统默认圆角 = 启动器那圈光晕 + 1px 边框的同一套症状）；启动器又只在 `show()` 之前清，实测 1 ms 后 tao 把整份样式写回（`0x14000000` → `0x14cf0000`，caption 回来了），等于没清 | fixed | 未发版（main a7a08d1） | 主干 | — | 已修：`clean_window_frame(hwnd, bool)` 收成唯一入口 `shape_window(win, WindowShape)`，三种形态 `InsetCard`（卡片内缩、留白给投影 → 方窗）/ `SystemArc8`（卡片即矩形、半径 = DWM 8 → 让 DWM 圆）/ `PageArc`（半径 > 8 → 页面自画）；启动器建窗、启动器显示、QS 显示、设置窗建窗、设置窗显示五条路径全部改走它；启动器改成 `show()` 前后各清一次；新增 `audit_window_frames(app, tag)`，建窗/显示各打一行 `frame audit [tag]: label style=… caption=… thick=… windowedge=… corner=…` | `cargo fmt` / `clippy --all-targets -D warnings` / `npm run build` / `npm run app:build` 全过 | 官方 CLI 产物实测：启动器可见态 `0x14000000` caption=false thick=false windowedge=false corner=1；设置窗 created/shown 两次审计均 caption=false corner=1，窗口上沿 y=12 处像素由背景 `#f3f3f3` 平滑过渡到卡片投影 `#f0f0f0→#dddee0`、y=30 起卡片 `#ffffff`，边界无 1px 线；隐藏态启动器仍带 caption=true，下次 show 由两处清理覆盖 |
- 2026-12-15 · 窗口轮廓收成一个入口（`WindowShape` 三形态）、设置窗补做清理、启动器改为 show 前后双清、加 `frame audit` 日志（K-81） · K-81

| K-82 | P2 | 1.5.12 发版：轮廓修复已在 main（`a7a08d1`/`862b02b`）但版本号没进位，`app:build` 出的包名仍是 `Kestrel_1.5.11_*`，内容却是新代码——名字与内容分叉，改名复用会把 1.5.11 的版本资源当 1.5.12 发出去 | fixed | 1.5.12 | 1.5.12 | — | 已修：七处版本进位（package.json / tauri.conf.json / Cargo.toml / Cargo.lock / releases.ts / README 版本表 / release notes），再 `npm run build` → `test:releases` → `app:build` → portable → 三份 sha256；三重核对版本（打包日志末行产物名、`kestrel.exe` 的 FileVersion/ProductVersion、zip 内 exe 解压后的 FileVersion） | `npm run build`（含 tsc）/ `test:releases` 57 版 201 条 / `app:build` 全绿 | Release `v1.5.12` 为 Latest，三资产 setup 2,817,675 / msi 4,038,656 / portable zip 3,620,692 字节，digest 逐份与本地 sha256 一致；zip 内 `kestrel.exe` 10,287,104 字节、FileVersion 1.5.12 |
- 2026-12-15 · 1.5.12 发布：启动器改方窗去掉卡片外那圈 DWM 圆角光晕、设置窗补做轮廓清理、轮廓规则收成单一入口（K-81 → 发布），版本进位与三资产核对（K-82） · K-82