# Kestrel 设计合同（DPP-1.0）

本文件是快速切换面板的**唯一取值来源**。合同值取自定稿设计稿的浏览器实测，
官方 kit 提供组件溯源；`design/design-contract.json` 是机器可读版本，两者由同一次生成产生。

| 项 | 值 |
| --- | --- |
| 依据标准 | DPP-1.0，design-system 仓库 1.8.0（ba0dcd9；含 `tools/parity/fig/fig.mjs` 的 `.fig` 取值口径） |
| 设计稿 | `docs/design/style-preview.html`，commit `f03e437`，SHA256 `5FC0CB77383F0A527462FBBF6EFE5C7F01F27A9F654D02B2DF9E191C75A9FDF4` |
| 对比状态 | light / 空查询 / 3 条 recents / 第 1 行选中 |
| 数值来源 | 设计稿渲染实测：design/render-audit/design-baseline.json（e2e/design-audit.mjs --baseline） |
| 组件溯源 | 官方 kit 节点名：design/render-audit/kit-evidence.json；kit 版本/来源取自 D:\DesignSystem\tools\parity\kits.json |
| kit 几何实测 | design/tools/kit-geometry.mjs → design/render-audit/kit-geometry.json；逐项对比表 design/render-audit/KIT-VS-CONTRACT.md |
| 容差 | 长度 2px / 圆角 0.5px / 颜色 2（通道差 0–255） |
| 门禁 | `node e2e/design-audit.mjs`（退出码 0 通过 / 1 未达标 / 2 读不到） |
| 数值分级 | `custom`（四套皮肤同一档）。按 DPP §7.2 只有 `pending-baseline` 与 `custom` 两档，不存在「kit 名字拿到了就算官方值」的中间态。本轮已从 kit 读出节点几何、字号与圆角并逐项比对：完全相等的 9 组令牌单独记 `kit-confirmed`（行高四皮肤、行圆角四皮肤、apple 图标框），其余仍 `custom`，不得称已对齐官方规范。依据见 `D:\DesignSystem\tools\hig-metrics\README.md` |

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
量到 12 个节点、17 组令牌对照；字号取自 Sketch 文本层 `MSAttributedStringFontAttribute` 与
`.fig` 的 TEXT 节点 `fontSize`，圆角取自 `fixedRadius` / 点圆角 / `cornerRadius`。
完全相等的 9 组记 `kit-confirmed`：

| 皮肤 | 令牌 | 合同 | kit | Δ | 判定 | kit 节点 |
| --- | --- | --- | --- | --- | --- | --- |
| fluent | `--qs-row-h` | 40 | 40 | 0 | **kit-confirmed** | NavNode - medium（small 32） |
| fluent | `--qs-row-r` | 4 | 4 | 0 | **kit-confirmed** | NavNode → Button 246×40 r=4 |
| fluent | `--qs-dir-fs` | 12.5 | 14 | −1.5 | custom | NavNode 「Nav content」14 Segoe UI |
| fluent | `--qs-head-h` | 28 | 32 | −4 | custom | SearchBox（24/32/40 三档） |
| apple | `--qs-row-h` | 40 | 40 | 0 | **kit-confirmed** | Sidebar 行高 Large 40（Medium 32 / Small 24） |
| apple | `--qs-row-r` | 8 | 8 | 0 | **kit-confirmed** | Items/Level 0 选中行 Background r=8 |
| apple | `--qs-ic` | 18 | 18 | 0 | **kit-confirmed** | Leading/Image → Icon 18×18 |
| apple | `--qs-dir-fs` | 13 | 15 | −2 | custom | Items/Level 0 行标签 15 SF Pro Regular |
| material | `--qs-row-h` | 56 | 56 | 0 | **kit-confirmed** | List item 基准档 density 0 |
| material | `--qs-row-r` | 100 | 100 | 0 | **kit-confirmed** | Building Blocks/Nav item 274×56 r=100 |
| material | `--qs-dir-fs` | 13 | 16 | −3 | custom | List item Headline 16 |
| material | `--qs-head-h` | 30 | 56 | −26 | custom | Text field / outlined |
| ant | `--qs-row-h` | 40 | 40 | 0 | **kit-confirmed** | Menu导航菜单 → 编组 9（48×40 + 底边 1） |
| ant | `--qs-row-r` | 0 | 0 | 0 | **kit-confirmed** | 图文列表-一行（无圆角，仅底边 1） |
| ant | `--qs-dir-fs` | 12 | 14 | −2 | custom | 图文列表标题 14 PingFang Medium |
| ant | `--qs-head-h` | 26 | 32 | −6 | custom | Input Medium |
| ant | `--qs-ic` | 15 | 16 | −1 | custom | 编组 9 → indent-outlined 16×16 |

结论：本轮按「向 kit 靠」把行高改为 kit 基准档（fluent 40 / apple 40 / material 56 / ant 40），
行圆角同步为 4/8/100/0，四皮肤行高与行圆角全部落在官方节点上；设计稿、CSS、Rust `QsMetrics`
同轮改完，门禁仍 64/64。仍为 `custom` 的只有输入区高与行标签字号（差额 −1.5 ~ −26），
按 DPP §7.2 不得从相邻档位类推，也不在未获批准前改字号——登记为 D-01。

字号旁证（未映射为令牌）：HIG 侧栏组头 13 SF Pro Bold、菜单项 13 SF Pro Medium；
M3 列表 supporting 14、overline 12；Ant 菜单项 14。快速切换面板的组头/底栏字号与这些值不同，
若下一步要对齐，需先决定组头在各自规范里对标哪一类文本。

`.fig` 解码与 DPP 1.7.0 公布的基线一致：M3 `nodeChanges` 87,523、Fluent 45,790
（脚本内置校验，量级不对会告警）。完整节点清单（含尺寸变体与文件 sha256）见
`design/render-audit/KIT-VS-CONTRACT.md`。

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
| `--qs-row-h` | 40 |
| `--foot-h` | 32 |
| `--qs-ic` | 16 |
| `--qs-dir-fs` | 12.5 |
| `--qs-group-fs` | 10.5 |
| `--qs-foot-fs` | 10.5 |
| `--qs-list-pad` | 0 |
| `--radius-qs` | 8 |
| `--qs-row-r` | 4 |

元素合同值：

| 元素 | x | y | w | h | 圆角 | 字号 | 字重 | 底色 | 内距 | 间距 | 描边 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 卡片（根） | 0 | 0 | 560 | 258 | 8 | 16 | 400 | rgb(255, 255, 255) | 0px | normal | 1px |
| 搜索栏（含上边距） | 1 | 1 | 558 | 48 | 0 | 16 | 400 | rgba(0, 0, 0, 0) | 0px 14px 0px 16px | 10 | 1px |
| 组头 | 1 | 77 | 558 | 28 | 0 | 10.5 | 600 | rgba(0, 0, 0, 0) | 0px 16px | normal | — |
| 结果行 | 1 | 105 | 558 | 40 | 4 | 16 | 400 | rgba(59, 107, 232, 0.07) | 0px 16px | 10 | — |
| 结果行（选中） | 1 | 105 | 558 | 40 | 4 | 16 | 400 | rgba(59, 107, 232, 0.07) | 0px 16px | 10 | — |
| 底栏 | 1 | 225 | 558 | 32 | 0 | 10.5 | 400 | rgba(0, 0, 0, 0) | 0px 16px | 13 | — |
| 行首图标 | 17 | 117 | 16 | 16 | 0 | 12 | 400 | rgba(0, 0, 0, 0) | 0px | normal | — |
| 名称文本 | 43 | 109.5 | 460.2 | 16 | 0 | 12.5 | 500 | rgba(0, 0, 0, 0) | 0px | normal | — |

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
| `--qs-row-h` | 40 |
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
| 卡片（根） | 0 | 0 | 560 | 264 | 14 | 16 | 400 | rgb(255, 255, 255) | 0px | normal | 1px |
| 搜索栏（含上边距） | 1 | 1 | 558 | 58 | 0 | 16 | 400 | rgba(0, 0, 0, 0) | 0px 18px | 12 | — |
| 组头 | 1 | 85 | 558 | 26 | 0 | 11 | 600 | rgba(0, 0, 0, 0) | 0px 20px | normal | — |
| 结果行 | 7 | 111 | 546 | 40 | 8 | 16 | 400 | color(srgb 0.0784314 0.0862745 0.105882 / 0.1) | 0px 14px | 11 | — |
| 结果行（选中） | 7 | 111 | 546 | 40 | 8 | 16 | 400 | color(srgb 0.0784314 0.0862745 0.105882 / 0.1) | 0px 14px | 11 | — |
| 底栏 | 1 | 231 | 558 | 32 | 0 | 11 | 400 | rgba(0, 0, 0, 0) | 0px 20px | 14 | — |
| 行首图标 | 21 | 122 | 18 | 18 | 0 | 13 | 400 | rgba(0, 0, 0, 0) | 0px | normal | — |
| 名称文本 | 50 | 115.5 | 446.5 | 16 | 0 | 13 | 500 | rgba(0, 0, 0, 0) | 0px | normal | — |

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
| `--qs-row-h` | 56 |
| `--foot-h` | 34 |
| `--qs-ic` | 20 |
| `--qs-dir-fs` | 13 |
| `--qs-group-fs` | 10.5 |
| `--qs-foot-fs` | 10.5 |
| `--qs-list-pad` | 8 |
| `--radius-qs` | 20 |
| `--qs-row-r` | 100 |

元素合同值：

| 元素 | x | y | w | h | 圆角 | 字号 | 字重 | 底色 | 内距 | 间距 | 描边 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 卡片（根） | 0 | 0 | 560 | 312 | 20 | 16 | 400 | rgb(255, 255, 255) | 0px | normal | — |
| 搜索栏（含上边距） | 10 | 10 | 540 | 44 | 999 | 16 | 400 | color(srgb 0.921569 0.922236 0.923905 / 0.94) | 0px 16px | 11 | — |
| 组头 | 0 | 80 | 560 | 30 | 0 | 10.5 | 600 | rgba(0, 0, 0, 0) | 0px 22px | normal | — |
| 结果行 | 8 | 110 | 544 | 56 | 100 | 16 | 400 | rgba(59, 107, 232, 0.13) | 0px 14px | 12 | — |
| 结果行（选中） | 8 | 110 | 544 | 56 | 100 | 16 | 400 | rgba(59, 107, 232, 0.13) | 0px 14px | 12 | — |
| 底栏 | 0 | 278 | 560 | 34 | 0 | 10.5 | 400 | rgba(0, 0, 0, 0) | 0px 22px | 14 | — |
| 行首图标 | 22 | 128 | 20 | 20 | 50% | 11 | 400 | color(srgb 0.927517 0.928134 0.929676 / 0.89) | 0px | normal | — |
| 名称文本 | 54 | 122.5 | 442.5 | 16 | 0 | 13 | 600 | rgba(0, 0, 0, 0) | 0px | normal | — |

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
| 卡片（根） | 0 | 0 | 560 | 256 | 8 | 16 | 400 | rgb(255, 255, 255) | 0px | normal | 1px |
| 搜索栏（含上边距） | 13 | 11 | 534 | 32 | 6 | 16 | 400 | rgb(255, 255, 255) | 0px 11px | 8 | 1px |
| 组头 | 1 | 79 | 558 | 26 | 0 | 10 | 600 | color(srgb 0.963137 0.963451 0.964235) | 0px 14px | normal | 1px |
| 结果行 | 1 | 105 | 558 | 40 | 0 | 16 | 400 | rgba(59, 107, 232, 0.07) | 0px 14px | 10 | 1px |
| 结果行（选中） | 1 | 105 | 558 | 40 | 0 | 16 | 400 | rgba(59, 107, 232, 0.07) | 0px 14px | 10 | 1px |
| 底栏 | 1 | 225 | 558 | 30 | 0 | 10.5 | 400 | color(srgb 0.972074 0.972311 0.972906 / 0.99) | 0px 14px | 13 | — |
| 行首图标 | 15 | 117 | 15 | 15 | 0 | 11 | 400 | rgba(0, 0, 0, 0) | 0px | normal | — |
| 名称文本 | 40 | 109 | 465.2 | 16 | 0 | 12 | 500 | rgba(0, 0, 0, 0) | 0px | normal | — |

## 与合同的差异

任何与上表不符的实现视为失败。确需保留的差异登记在 `design/DEVIATIONS.md`，未登记即失败。
