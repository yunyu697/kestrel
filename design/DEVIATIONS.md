# Kestrel 设计偏离单

本文件按 DPP §8 记录「不打算在本次收口、但必须留痕」的差异。未列入本文件的差异一律视为失败；
设计稿更新后，下列条目要重新评估并回灌合同。

## 当前基线状态

- 定稿设计稿：`docs/design/style-preview.html`（commit `6935992`，SHA256 `238AA6D9…BAAD43`），皮肤靠 `html[data-style]` 切换。
- 合同：`design/design-contract.json` + `design/DESIGN-CONTRACT.md`（已建立，取值见合同）。
- 门禁：`node e2e/design-audit.mjs`，当前 **64/64 通过、0 未达标、0 读不到**，退出码 0。
- 官方 kit 缓存：**4/4 就绪**（`kits.py verify`），版本以 `D:\DesignSystem\tools\parity\kits.json` 为准。
  组件名证据见 `design/render-audit/kit-evidence.json`（Sketch 读页面/组件组；Figma `.fig` 解 zip 取
  `canvas.fig` 后按 fig-kiwi v101 分块、zstd 解压扫描节点名）。
- **数值仍取自设计稿渲染实测**（`design-baseline.json`）；kit 侧已从 2026-12-05 起可量节点几何：
  `design/tools/kit-geometry.mjs` 读 Sketch 页 JSON 与 `.fig` 的 kiwi 树（与 DPP 1.7.0 的
  `tools/parity/fig/fig.mjs` 同一口径，nodeChanges 与官方基线 87,523 / 45,790 一致），产出
  `design/render-audit/kit-geometry.json` 与逐项对比表 `KIT-VS-CONTRACT.md`（12 节点 / 9 组对照）。
  完全相等的令牌记 `kit-confirmed`（apple `--qs-ic` 18、ant `--qs-row-h` 40），其余仍 `custom`。
  这是 D-01 保留的根因（见下表）。

## 偏离条目

| 编号 | 日期 | 元素 | 合同值 | 实现值 | 原因 | 批准 |
| --- | --- | --- | --- | --- | --- | --- |
| D-01 | 2026-12-05 | 四套皮肤 · 全部尺寸类令牌（`--qs-row-h` / `--qs-head-h` / `--qs-ic` / `--foot-h` / `--qs-dir-fs` / `--qs-group-fs` / `--qs-foot-fs` / `--qs-list-pad` / `--qs-row-r`） | 见 `DESIGN-CONTRACT.md` 令牌表（行高 44/48/46/40、组头 28/26/30/26 …） | 与合同一致（CSS 令牌分皮肤取值） | 数值起点是设计稿渲染实测。kit 节点几何已量（`KIT-VS-CONTRACT.md`）：行高与 kit 差 4~10px（fluent 44 vs NavNode 40、apple 48 vs Sidebar 40、material 46 vs List item 基准档 56），字段高差 4~26px，仅 apple 图标框 18 与 ant 行高 40 完全相等。面板是项目自有组件，按 DPP §7.2 不从相邻组件类推、也不改像素（会同时破坏设计稿对齐与 64/64 门禁），故整组仍记 `custom` | 已批 · 用户 · 2026-12-05 |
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

## 已知不在本文范围的事项

- 真实文件对话框的端到端几何（窗口是否裁切）未做自动化：本机无前台会话时无法对系统对话框点击/按键，
  现有证据是 CSS 内容高与 Rust `qs_metrics` 推算的余量比对。
- 启动器主列表行高（`STYLE_ROW_H`）不属快速切换，未纳入本次逐皮肤对齐。
