# Kestrel 设计合同（DPP-1.0）

本文件是快速切换面板的**唯一取值来源**。合同值取自定稿设计稿的浏览器实测，
官方 kit 提供组件溯源；`design/design-contract.json` 是机器可读版本，两者由同一次生成产生。

| 项 | 值 |
| --- | --- |
| 依据标准 | DPP-1.0，design-system 仓库 1.7.0（824c611；含 `tools/parity/fig/fig.mjs` 的 `.fig` 取值口径） |
| 设计稿 | `docs/design/style-preview.html`，commit `6935992`，SHA256 `238AA6D9B0DFAB36C874A70FBCDF2E12BE439F786D05040EDF97D8C544BAAD43` |
| 对比状态 | light / 空查询 / 3 条 recents / 第 1 行选中 |
| 数值来源 | 设计稿渲染实测：design/render-audit/design-baseline.json（e2e/design-audit.mjs --baseline） |
| 组件溯源 | 官方 kit 节点名：design/render-audit/kit-evidence.json；kit 版本/来源取自 D:\DesignSystem\tools\parity\kits.json |
| kit 几何实测 | design/tools/kit-geometry.mjs → design/render-audit/kit-geometry.json；逐项对比表 design/render-audit/KIT-VS-CONTRACT.md |
| 容差 | 长度 2px / 圆角 0.5px / 颜色 2（通道差 0–255） |
| 门禁 | `node e2e/design-audit.mjs`（退出码 0 通过 / 1 未达标 / 2 读不到） |
| 数值分级 | `custom`（四套皮肤同一档）。按 DPP §7.2 只有 `pending-baseline` 与 `custom` 两档，不存在「kit 名字拿到了就算官方值」的中间态。本轮已从 kit 读出真实节点几何并逐项比对：完全相等的令牌单独记 `kit-confirmed`（apple `--qs-ic` 18、ant `--qs-row-h` 40），其余仍 `custom`，不得称已对齐官方规范。依据见 `D:\DesignSystem\tools\hig-metrics\README.md` |

## 取值链

```
官方 kit 节点名 ──溯源──┐
                        ├─→ design-contract.json ──令牌──→ src/launcher/styles.css
设计稿渲染实测 ──数值──┘                                        │
                                                                  ↓
                                        e2e/design-audit.mjs 双端实测比对（逐皮肤 8 元素 × 8 字段）
```

设计稿实测可用 `node e2e/design-audit.mjs --baseline` 重算；合同不手工改数字，改设计稿后重算并复核本文件。

## kit 节点几何比对（2026-12-05）

`design/tools/kit-geometry.mjs` 直接读四个 vendor 文件（Sketch 页 JSON / `.fig` 的 kiwi 树），
量到 12 个节点、9 组令牌对照，只有完全相等的两组升为 `kit-confirmed`：

| 皮肤 | 令牌 | 合同 | kit | Δ | 判定 | kit 节点 |
| --- | --- | --- | --- | --- | --- | --- |
| apple | `--qs-ic` | 18 | 18 | 0 | **kit-confirmed** | Sidebars/Large/L1+/Leading/Image → Icon 18×18 |
| ant | `--qs-row-h` | 40 | 40 | 0 | **kit-confirmed** | Menu导航菜单 → 编组 9（48×40 + 底边 1） |
| fluent | `--qs-row-h` | 44 | 40 | +4 | custom | NavNode - medium（small 32） |
| fluent | `--qs-head-h` | 28 | 32 | −4 | custom | SearchBox（24/32/40 三档） |
| apple | `--qs-row-h` | 48 | 40 | +8 | custom | Sidebar 行高 Large 40 / Medium 32 / Small 24 |
| material | `--qs-row-h` | 46 | 56 | −10 | custom | List item 基准档 density 0（−2 → 48、−4 → 40，按 §7.2 不拿相邻档顶替） |
| material | `--qs-head-h` | 30 | 56 | −26 | custom | Text field / outlined |
| ant | `--qs-head-h` | 26 | 32 | −6 | custom | Input Medium |
| ant | `--qs-ic` | 15 | 16 | −1 | custom | 编组 9 → indent-outlined 16×16 |

结论：快速切换面板的行高/字段高是项目自有尺寸，只有图标框（apple）与行高（ant）落在官方节点上。
按 DPP §7.2 不得从相邻组件类推，也不因此改像素——改像素会同时打破设计稿对齐与 64/64 门禁；
差额统一登记为 D-01 的 `custom` 依据。`.fig` 解码另与 DPP 1.7.0 公布的基线对齐：
M3 `nodeChanges` 87,523、Fluent 45,790，两者一致（脚本内置该校验，量级不对会告警）。
完整节点清单（含尺寸变体与文件 sha256）见 `design/render-audit/KIT-VS-CONTRACT.md`。

## Fluent 2（`data-style="fluent"`）

| kit 要素 | 内容 |
| --- | --- |
| 名称 | Fluent 2 Design Toolkit |
| 版本 | Fluent 2 Web (Community) |
| 来源 | https://fluent2.microsoft.design/ |
| 组件证据 | Breadcrumb、Breadcrumb Item、Button、Card、Dialog、Tooltip、SearchBox、Menu item、Corner-radius/List/Default、Spacing/List/Header/Default、Spacing/List/Section/Gap、Navigation / Top nav（`design/render-audit/kit-evidence.json`） |

令牌：

| 令牌 | 值 |
| --- | --- |
| `--qs-head-h` | 28 |
| `--qs-row-h` | 44 |
| `--foot-h` | 32 |
| `--qs-ic` | 16 |
| `--qs-dir-fs` | 12.5 |
| `--qs-group-fs` | 10.5 |
| `--qs-foot-fs` | 10.5 |
| `--qs-list-pad` | 0 |
| `--radius-qs` | 8 |
| `--qs-row-r` | 0 |

元素合同值：

| 元素 | x | y | w | h | 圆角 | 字号 | 字重 | 底色 | 内距 | 间距 | 描边 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 卡片（根） | 0 | 0 | 560 | 270 | 8 | 16 | 400 | rgb(255, 255, 255) | 0 | normal | 1 |
| 搜索栏（含上边距） | 1 | 1 | 558 | 48 | 0 | 16 | 400 | rgba(0, 0, 0, 0) | 0px 14px 0px 16px | 10 | 1 |
| 组头 | 1 | 77 | 558 | 28 | 0 | 10.5 | 600 | rgba(0, 0, 0, 0) | 0px 16px | normal | — |
| 结果行 | 1 | 105 | 558 | 44 | 0 | 16 | 400 | rgba(59, 107, 232, 0.07) | 0px 16px | 10 | — |
| 结果行（选中） | 1 | 105 | 558 | 44 | 0 | 16 | 400 | rgba(59, 107, 232, 0.07) | 0px 16px | 10 | — |
| 底栏 | 1 | 237 | 558 | 32 | 0 | 10.5 | 400 | rgba(0, 0, 0, 0) | 0px 16px | 13 | — |
| 行首图标 | 17 | 119 | 16 | 16 | 0 | 12 | 400 | rgba(0, 0, 0, 0) | 0 | normal | — |
| 名称文本 | 43 | 111.5 | 460.2 | 16 | 0 | 12.5 | 500 | rgba(0, 0, 0, 0) | 0 | normal | — |

## HIG（Apple）（`data-style="apple"`）

| kit 要素 | 内容 |
| --- | --- |
| 名称 | Apple Design Resources — macOS UI Kit |
| 版本 | macOS 27 (Sketch 2026.3.1) |
| 来源 | https://developer.apple.com/design/resources/ |
| 组件证据 | Search Fields、Sidebars、Windows、Menus、Text Fields、Titlebars and Toolbars、Buttons（`design/render-audit/kit-evidence.json`） |

令牌：

| 令牌 | 值 |
| --- | --- |
| `--qs-head-h` | 26 |
| `--qs-row-h` | 48 |
| `--foot-h` | 32 |
| `--qs-ic` | 18 |
| `--qs-dir-fs` | 13 |
| `--qs-group-fs` | 11 |
| `--qs-foot-fs` | 11 |
| `--qs-list-pad` | 6 |
| `--radius-qs` | 14 |
| `--qs-row-r` | 8 |

元素合同值：

| 元素 | x | y | w | h | 圆角 | 字号 | 字重 | 底色 | 内距 | 间距 | 描边 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 卡片（根） | 0 | 0 | 560 | 288 | 14 | 16 | 400 | rgb(255, 255, 255) | 0 | normal | 1 |
| 搜索栏（含上边距） | 1 | 1 | 558 | 58 | 0 | 16 | 400 | rgba(0, 0, 0, 0) | 0px 18px | 12 | — |
| 组头 | 1 | 85 | 558 | 26 | 0 | 11 | 600 | rgba(0, 0, 0, 0) | 0px 20px | normal | — |
| 结果行 | 7 | 111 | 546 | 48 | 8 | 16 | 400 | color(srgb 0.0784314 0.0862745 0.105882 / 0.1) | 0px 14px | 11 | — |
| 结果行（选中） | 7 | 111 | 546 | 48 | 8 | 16 | 400 | color(srgb 0.0784314 0.0862745 0.105882 / 0.1) | 0px 14px | 11 | — |
| 底栏 | 1 | 255 | 558 | 32 | 0 | 11 | 400 | rgba(0, 0, 0, 0) | 0px 20px | 14 | — |
| 行首图标 | 21 | 126 | 18 | 18 | 0 | 13 | 400 | rgba(0, 0, 0, 0) | 0 | normal | — |
| 名称文本 | 50 | 119.5 | 446.5 | 16 | 0 | 13 | 500 | rgba(0, 0, 0, 0) | 0 | normal | — |

## Material 3（`data-style="material"`）

| kit 要素 | 内容 |
| --- | --- |
| 名称 | Material 3 Design Kit |
| 版本 | Material 3 Design Kit (Community) |
| 来源 | https://m3.material.io/ |
| 组件证据 | List container、List item、List (baseline)、List: -2 Density (baseline)、List item/List Item: 0 Density (baseline)、Navigation Rail、Navigation rail segment、Navigation Drawer、Divider、Menu、Search、FAB、Snackbar（`design/render-audit/kit-evidence.json`） |

令牌：

| 令牌 | 值 |
| --- | --- |
| `--qs-head-h` | 30 |
| `--qs-row-h` | 46 |
| `--foot-h` | 34 |
| `--qs-ic` | 20 |
| `--qs-dir-fs` | 13 |
| `--qs-group-fs` | 10.5 |
| `--qs-foot-fs` | 10.5 |
| `--qs-list-pad` | 8 |
| `--radius-qs` | 20 |
| `--qs-row-r` | 999 |

元素合同值：

| 元素 | x | y | w | h | 圆角 | 字号 | 字重 | 底色 | 内距 | 间距 | 描边 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 卡片（根） | 0 | 0 | 560 | 282 | 20 | 16 | 400 | rgb(255, 255, 255) | 0 | normal | — |
| 搜索栏（含上边距） | 10 | 10 | 540 | 44 | 999 | 16 | 400 | color(srgb 0.921569 0.922236 0.923905 / 0.94) | 0px 16px | 11 | — |
| 组头 | 0 | 80 | 560 | 30 | 0 | 10.5 | 600 | rgba(0, 0, 0, 0) | 0px 22px | normal | — |
| 结果行 | 8 | 110 | 544 | 46 | 999 | 16 | 400 | rgba(59, 107, 232, 0.13) | 0px 14px | 12 | — |
| 结果行（选中） | 8 | 110 | 544 | 46 | 999 | 16 | 400 | rgba(59, 107, 232, 0.13) | 0px 14px | 12 | — |
| 底栏 | 0 | 248 | 560 | 34 | 0 | 10.5 | 400 | rgba(0, 0, 0, 0) | 0px 22px | 14 | — |
| 行首图标 | 22 | 123 | 20 | 20 | 50% | 11 | 400 | color(srgb 0.927517 0.928134 0.929676 / 0.89) | 0 | normal | — |
| 名称文本 | 54 | 117.5 | 442.5 | 16 | 0 | 13 | 600 | rgba(0, 0, 0, 0) | 0 | normal | — |

## Ant Design（`data-style="ant"`）

| kit 要素 | 内容 |
| --- | --- |
| 名称 | Ant Design 官方设计资源 |
| 版本 | Ant Design 5.0 UI Kit 202401 (5.13.3) |
| 来源 | https://ant.design/docs/resources |
| 组件证据 | DataDisplay数据展示- List列表、DataEntry数据录入- Input输入框、Navigation导航- Menu导航菜单、DataDisplay数据展示- Tag标签（`design/render-audit/kit-evidence.json`） |

令牌：

| 令牌 | 值 |
| --- | --- |
| `--qs-head-h` | 26 |
| `--qs-row-h` | 40 |
| `--foot-h` | 30 |
| `--qs-ic` | 15 |
| `--qs-dir-fs` | 12 |
| `--qs-group-fs` | 10 |
| `--qs-foot-fs` | 10.5 |
| `--qs-list-pad` | 0 |
| `--radius-qs` | 8 |
| `--qs-row-r` | 0 |

元素合同值：

| 元素 | x | y | w | h | 圆角 | 字号 | 字重 | 底色 | 内距 | 间距 | 描边 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 卡片（根） | 0 | 0 | 560 | 256 | 8 | 16 | 400 | rgb(255, 255, 255) | 0 | normal | 1 |
| 搜索栏（含上边距） | 13 | 11 | 534 | 32 | 6 | 16 | 400 | rgb(255, 255, 255) | 0px 11px | 8 | 1 |
| 组头 | 1 | 79 | 558 | 26 | 0 | 10 | 600 | color(srgb 0.963137 0.963451 0.964235) | 0px 14px | normal | 1 |
| 结果行 | 1 | 105 | 558 | 40 | 0 | 16 | 400 | rgba(59, 107, 232, 0.07) | 0px 14px | 10 | 1 |
| 结果行（选中） | 1 | 105 | 558 | 40 | 0 | 16 | 400 | rgba(59, 107, 232, 0.07) | 0px 14px | 10 | 1 |
| 底栏 | 1 | 225 | 558 | 30 | 0 | 10.5 | 400 | color(srgb 0.972074 0.972311 0.972906 / 0.99) | 0px 14px | 13 | — |
| 行首图标 | 15 | 117 | 15 | 15 | 0 | 11 | 400 | rgba(0, 0, 0, 0) | 0 | normal | — |
| 名称文本 | 40 | 109 | 465.2 | 16 | 0 | 12 | 500 | rgba(0, 0, 0, 0) | 0 | normal | — |

## 与合同的差异

任何与上表不符的实现视为失败。确需保留的差异登记在 `design/DEVIATIONS.md`，未登记即失败。
