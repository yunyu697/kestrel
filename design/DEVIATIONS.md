# Kestrel 设计偏离单

本文件按 DPP §8 记录「不打算在本次收口、但必须留痕」的差异。未列入本文件的差异一律视为失败；
设计稿更新后，下列条目要重新评估并回灌合同。

## 当前基线状态

- 定稿设计稿：`docs/design/style-preview.html`（commit `f03e437`，SHA256 `5FC0CB77…A9FDF4`），皮肤靠 `html[data-style]` 切换。
- 合同：`design/design-contract.json` + `design/DESIGN-CONTRACT.md`（已建立，取值见合同）。
- 门禁：`node e2e/design-audit.mjs`，当前 **64/64 通过、0 未达标、0 读不到**，退出码 0。
- 官方 kit 缓存：**4/4 就绪**（`kits.py verify`），版本以 `D:\DesignSystem\tools\parity\kits.json` 为准。
  组件名证据见 `design/render-audit/kit-evidence.json`（Sketch 读页面/组件组；Figma `.fig` 解 zip 取
  `canvas.fig` 后按 fig-kiwi v101 分块、zstd 解压扫描节点名）。
- **行高与行圆角已改为 kit 基准档**（2026-12-05，用户裁决「向 kit 靠」）：fluent 40 / apple 40 /
  material 56 / ant 40，行圆角 4 / 8 / 100 / 0；设计稿、CSS 令牌、Rust `QsMetrics` 同轮改完，
  门禁仍 64/64。这八组令牌在 `KIT-VS-CONTRACT.md` 记 `kit-confirmed`。
- 其余数值仍取自设计稿渲染实测（`design-baseline.json`）；kit 侧 `design/tools/kit-geometry.mjs`
  同时读节点几何、文本字号（Sketch `MSAttributedStringFontAttribute` / `.fig` `fontSize`）
  与圆角（`fixedRadius` / `cornerRadius`），产出 `kit-geometry.json` 与逐项对比表
  `KIT-VS-CONTRACT.md`（12 节点 / 8 组字号 / 4 组圆角 / 17 组令牌对照）。
  完全相等的 9 组记 `kit-confirmed`（行高四皮肤、行圆角四皮肤、apple `--qs-ic`），其余仍 `custom`。
  剩余 custom 集中在输入区高与行标签字号，是 D-01 保留的根因（见下表）。

## 偏离条目

| 编号 | 日期 | 元素 | 合同值 | 实现值 | 原因 | 批准 |
| --- | --- | --- | --- | --- | --- | --- |
| D-01 | 2026-12-05 | 四套皮肤 · 输入区高 / 行标签字号 / 面板与组头底栏字号（`--qs-head-h` / `--qs-dir-fs` / `--qs-group-fs` / `--qs-foot-fs` / `--radius-qs`） | 28/26/30/26；12.5/13/13/12；组头 10.5/11/10.5/10；底栏 10.5/11/10.5/10.5；圆角 8/14/20/8（见 `DESIGN-CONTRACT.md`） | 与合同一致（CSS 令牌分皮肤取值） | 行高与行圆角已按用户裁决改为 kit 基准档并升 `kit-confirmed`；剩余差额：字段高 fluent 28 vs 32、apple 26 vs HIG Rg 24（现 26 不在 36/28/24/20/16 任一档）、material 30 vs 56、ant 26 vs 32；行标签字号 12.5/13/13/12 vs 14/15/16/14。按 DPP §7.2 不从相邻档位类推；改字号需用户批准后同轮改设计稿 + 四皮肤 + 门禁 | 已批 · 用户 · 2026-12-05 |
| D-02 | 2026-12-05 | 四套皮肤 · 选中行底色 | 7% / 10% / 13% / 7%（Fluent `accent 7%`、HIG `text 10%`、M3 `accent 13%`、Ant `accent 7%`） | 同合同值（`color-mix` 由主色/文字色混出） | 官方 kit 无「列表选中底色」令牌，只能按设计稿混比实现；Ant 原为 18%，本轮改为 7% 对齐设计稿 | 已批 · 用户 · 2026-12-05 |
| D-03 | 2026-12-05 | 快速切换卡片圆角 | 8 / 14 / 20 / 8（`--radius-qs`） | 同合同值（`QS_RADII`，Rust 侧按 `cornerRadius/18` 缩放） | 弹窗是独立表面，与主窗口圆角不同源；kit 的窗口圆角不能直接套 | 已批 · 用户 · 2026-12-05 |
| D-04 | 2026-12-05 | 当前目录的呈现位置 | 设计稿在搜索栏下渲染路径行 `.qloc`（高 26/26/28/26） | 应用空查询态不渲染路径行，当前目录显示在底栏 `.foot` | 产品既有决定（底栏常驻目录）；加路径行会让窗口高 +26~28px，需同步 Rust `QsMetrics` 与几何。裁决：保留底栏，不加路径行 | 已批 · 用户 · 2026-12-05 |

## 变更记录

| 时间 | 任务 | 条目 | 说明 |
| --- | --- | --- | --- |
| 2026-12-05 | DPP 收口 | D-01~D-03 | 合同建成、kits 4/4、门禁 64/64 后回填批准人与日期；D-02 的 Ant 实现值由 18% 修正为 7% |
| 2026-12-05 | DPP 收口 | D-04 | 新增：路径行 / 底栏位置差异，待用户裁决 |
| 2026-12-05 | DPP 收口 | D-04 | 用户批准：保留底栏常驻目录，不加路径行；窗口高度与 Rust 几何不变 |
| 2026-12-05 | kit 节点几何 | D-01 | 新增 `design/tools/kit-geometry.mjs`，量出 12 节点 / 9 组对照；apple `--qs-ic` 与 ant `--qs-row-h` 升 `kit-confirmed`，D-01 原因列改写为实测差额 |
| 2026-12-05 | 向 kit 靠 | D-01 | 行高改 40/40/56/40、行圆角改 4/8/100/0；设计稿 + CSS + Rust `QsMetrics` 同轮更新，门禁 64/64；八组令牌升 `kit-confirmed`，D-01 收窄到字段高与字号 |
| 2026-12-05 | 啃字号/圆角 | D-01 | `kit-geometry.mjs` 增加文本字号与圆角探针（8 组字号 / 4 组圆角），合同对照扩到 17 组；字号差额登记进 D-01，未改任何字号 |

## 已知不在本文范围的事项

- 真实文件对话框的端到端几何（窗口是否裁切）未做自动化：本机无前台会话时无法对系统对话框点击/按键，
  现有证据是 CSS 内容高与 Rust `qs_metrics` 推算的余量比对。
- 启动器主列表行高（`STYLE_ROW_H`）不属快速切换，未纳入本次逐皮肤对齐。
