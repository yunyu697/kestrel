# Kestrel 设计偏离单

本文件按 DPP §8 记录「不打算在本次收口、但必须留痕」的差异。未列入本文件的差异一律视为失败；
设计稿更新后，下列条目要重新评估并回灌合同。

## 当前基线状态

- 定稿设计稿：`docs/design/style-preview.html`（commit `1d3ad01`，SHA256 `68935B0C…745E`），皮肤靠 `html[data-style]` 切换。
- 合同：`design/design-contract.json` + `design/DESIGN-CONTRACT.md`（已建立，取值见合同）。
- 门禁：`node e2e/design-audit.mjs`，当前 **64/64 通过、0 未达标、0 读不到**，退出码 0。
- 官方 kit 缓存：**4/4 就绪**（`kits.py verify`），版本以 `D:\DesignSystem\tools\parity\kits.json` 为准。
  组件名证据见 `design/render-audit/kit-evidence.json`（Sketch 读页面/组件组；Figma `.fig` 解 zip 取
  `canvas.fig` 后按 fig-kiwi v101 分块、zstd 解压扫描节点名）。
- **行高、行圆角、组头高、行标签字号、图标框全部对齐 kit**（2026-12-05，用户裁决「向 kit 靠」「啃」后第二轮）：
  行高 40/40/56/40、行圆角 4/8/100/0、组头/路径行高 32/24/56/32、行标签字号 14/15/16/14、ant 图标 16；
  设计稿、CSS 令牌、Rust `QsMetrics` 同轮改完，门禁仍 64/64。`KIT-VS-CONTRACT.md` 的 16 组映射全部
  `kit-confirmed`（Δ=0）。
- 两个组头高没有 kit 节点对应，按 DPP §7.2 记 `custom`，见 D-01：
  apple `--qs-head-h: 24` 取自 HIG 控件高度档 Rg（36/28/24/20/16）；
  ant `--qs-head-h: 32` 此前借用 `Input Medium`，溯源改正后确认 Ant kit 无分组标题节点（`标题备份` 是列表项标题）。
- Quick Switch 搜索栏高（`--qs-input-h`，48/58/44/32）取自设计稿实测，kit 无同形复合行节点，见 D-05。
- 组头与底栏字号（`--qs-group-fs` / `--qs-foot-fs`）仍未映射到 kit 文本样式：HIG 组头 13 Bold、
  菜单 13 Medium、M3 overline 12、Ant 菜单 14，都不是「组头」这一类的唯一对应物，需先定映射再改。

## 偏离条目

| 编号 | 日期 | 元素 | 合同值 | 实现值 | 原因 | 批准 |
| --- | --- | --- | --- | --- | --- | --- |
| D-01 | 2026-12-05 | apple · 组头/路径行高（`--qs-head-h`）+ ant · 组头高（`--qs-head-h`）+ 四皮肤组头/底栏字号（`--qs-group-fs` / `--qs-foot-fs`） | 组头高 32/24/56/32（fluent/apple/material/ant，见 `DESIGN-CONTRACT.md`）；组头 10.5/11/10.5/10；底栏 10.5/11/10.5/10.5 | 与合同值一致（CSS 令牌分皮肤取值） | 组头高共 4 个：fluent 32 与 material 56 已落到真正的 `Section header` 节点并升 `kit-confirmed`；apple 24 在 HIG kit 里无同形节点，只能取规范档位 Rg；ant 32 原溯源 `Input Medium` 是错的对象（Input 不是组头），Ant kit 无分组标题节点，改正后同样记 `custom`。组头/底栏字号尚未映射到 kit 文本样式（HIG 组头 13 Bold vs 菜单 13 Medium、M3 overline 12、Ant 菜单 14 各指不同层级），需先定映射再改 | 已批 · 用户 · 2026-12-05 |
| D-02 | 2026-12-05 | 四套皮肤 · 选中行底色 | 7% / 10% / 13% / 7%（Fluent `accent 7%`、HIG `text 10%`、M3 `accent 13%`、Ant `accent 7%`） | 同合同值（`color-mix` 由主色/文字色混出） | 官方 kit 无「列表选中底色」令牌，只能按设计稿混比实现；Ant 原为 18%，本轮改为 7% 对齐设计稿 | 已批 · 用户 · 2026-12-05 |
| D-03 | 2026-12-05 | 快速切换卡片圆角 | 8 / 14 / 20 / 8（`--radius-qs`） | 同合同值（`QS_RADII`，Rust 侧按 `cornerRadius/18` 缩放） | 弹窗是独立表面，与主窗口圆角不同源；kit 的窗口圆角不能直接套 | 已批 · 用户 · 2026-12-05 |
| D-04 | 2026-12-05 | 当前目录的呈现位置 | 设计稿在搜索栏下渲染路径行 `.qloc`（高 32/24/56/32） | 应用空查询态不渲染路径行，当前目录显示在底栏 `.foot` | 产品既有决定（底栏常驻目录）；加路径行会让窗口高 +24~56px，需同步 Rust `QsMetrics` 与几何。裁决：保留底栏，不加路径行 | 已批 · 用户 · 2026-12-05 |
| D-05 | 2026-12-05 | 四皮肤 · Quick Switch 搜索栏高（`--qs-input-h`） | 48 / 58 / 44 / 32（CSS 内容高；material +8、ant +10 上边距后与 Rust `bar` 52/42 对齐，见 `test-qs-geo.mjs`） | 与合同值一致，`.bar` 基础态回落 58 供启动器使用 | kit 里的字段都是独立输入控件（SearchBox / Text field / Input），而这一行是「放大镜 + 查询 + 标签」的复合行，没有同形节点可直接指；取值按设计稿 `.qhead` 实测登记。此前该高度写死在 `.bar` 共用层（58/48/52/42），本轮拆成令牌并进入 `test:qsgeo` 门禁 | 已批 · 用户 · 2026-12-05 |

## 变更记录

| 时间 | 任务 | 条目 | 说明 |
| --- | --- | --- | --- |
| 2026-12-05 | DPP 收口 | D-01~D-03 | 合同建成、kits 4/4、门禁 64/64 后回填批准人与日期；D-02 的 Ant 实现值由 18% 修正为 7% |
| 2026-12-05 | DPP 收口 | D-04 | 新增：路径行 / 底栏位置差异，待用户裁决 |
| 2026-12-05 | DPP 收口 | D-04 | 用户批准：保留底栏常驻目录，不加路径行；窗口高度与 Rust 几何不变 |
| 2026-12-05 | kit 节点几何 | D-01 | 新增 `design/tools/kit-geometry.mjs`，量出 12 节点 / 9 组对照；apple `--qs-ic` 与 ant `--qs-row-h` 升 `kit-confirmed`，D-01 原因列改写为实测差额 |
| 2026-12-05 | 向 kit 靠 | D-01 | 行高改 40/40/56/40、行圆角改 4/8/100/0；设计稿 + CSS + Rust `QsMetrics` 同轮更新，门禁 64/64；八组令牌升 `kit-confirmed`，D-01 收窄到字段高与字号 |
| 2026-12-05 | 啃字号/圆角 | D-01 | `kit-geometry.mjs` 增加文本字号与圆角探针（8 组字号 / 4 组圆角），合同对照扩到 17 组；字号差额登记进 D-01，未改任何字号 |
| 2026-12-05 | 向 kit 靠（第二轮，用户批准） | D-01 | 组头高改 32/24/56/32、行标签字号改 14/15/16/14、ant 图标 16；设计稿 + CSS + Rust `QsMetrics` 同轮改完，门禁 64/64，17 组映射全部 `kit-confirmed`；D-01 收窄到 apple 24 与组头/底栏字号 |
| 2026-12-05 | 向 kit 靠（第二轮） | D-04 | 设计稿路径行高随 `--qs-head-h` 变为 32/24/56/32；应用仍不渲染路径行，底栏方案不变 |
| 2026-12-05 | 按建议推进 | D-01、D-05 | `--qs-head-h` 溯源改正：fluent/material 改指 `Section header`（32 / 56），ant 32 承认无组头节点、退回 `custom`，对照 17 组 → 16 组；新增 `--qs-input-h`（48/58/44/32）取代 `.bar` 写死高度，`.bar` 回落 `var(--qs-input-h, 58px)`；无像素变化 |

## 已知不在本文范围的事项

- 真实文件对话框的端到端几何（窗口是否裁切）未做自动化：本机无前台会话时无法对系统对话框点击/按键，
  现有证据是 CSS 内容高与 Rust `qs_metrics` 推算的余量比对。
- 启动器主列表行高（`STYLE_ROW_H`）不属快速切换，未纳入本次逐皮肤对齐。
