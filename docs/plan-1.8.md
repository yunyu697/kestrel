# Kestrel 1.8 待办与分批计划

单一进度页：这里只放「还剩什么、怎么分批、什么算做完」。实施流水进 `audit-ledger.md`，缺陷成因进坑台账（DT）。

现状：**1.55.2（批 BA）已发版**（Release `v1.55.2`）（网络文件夹中的 Quick Switch：资源管理器网络文件夹位置解析补全，返回对话框恢复自动跳转，网络目录进入最近目录，正反斜杠与大小写写法统一；见「批 BA」）；1.55.1（批 AZ）已发版（Release `v1.55.1`）（设置窗口按主题贴合左侧导航并移除重复指示线与渐变遮罩；见「批 AZ」）；1.55.0（批 AY）已发版（Release `v1.55.0`）（IPv4 CIDR 子网计算：搜索框输入 `cidr 192.168.1.10/24` 输出网络地址、广播地址、可用主机数、子网掩码、通配符掩码、可用地址范围与地址总数，主值复制规范化网络 CIDR，仅 `cidr ` 前缀触发；/31 按 RFC 3021 点对点两个可用地址、/32 按单主机；设置 › 实用工具新增独立开关 `cidrEnabled`；同批修复设置切换后启动器同一查询结果不立即刷新；实现、输入域与真机读数见「批 AY」）；1.54.0（批 AX）已发版（Release `v1.54.0`）（UUID 生成与随机密码：搜索框输入 `uuid` 生成小写 UUID v4，输入 `pw` 生成默认 20 位随机密码、`pw 4`–`pw 128` 指定长度，四类字符各至少一位；随机源为 Windows `BCryptGenRandom`，结果标 `sensitive` 走独立敏感复制通道，不写入剪贴板历史与日志；设置 › 实用工具新增独立开关 `generatorEnabled`；实现、输入域与真机读数见「批 AX」）；1.53.0（批 AW）已发版（Release `v1.53.0`）（编码与哈希工具：搜索框 `b64`/`b64d`、`url`/`urld`、`md5`/`sha1`/`sha256`/`hash`、`jwt` 前缀出 `kind:"tool"` 行，右侧预览 hero/字段表、Enter 复制主值、Tab/右键逐字段复制，设置 › 实用工具新增独立开关 `codecEnabled`；同批修 AV1——`rank_hits` 分层把 tool 提到 app 之前，`ts 0` 与 `urld a%20b` 回到首行，已有工具答案时未解析的「Windows 找不到文件」运行行不再出现；实现、输入域与真机读数见「批 AW」）；1.52.0（批 AV）已发版（Release `v1.52.0`）（实用工具新增时间戳转换：搜索框输入 10 位/13 位时间戳或日期时间即出 `kind:"tool"` 行，右侧预览列本地时间/UTC/ISO/秒与毫秒时间戳，Enter 复制主值、右键逐字段复制，设置 › 实用工具新增独立开关 `timestampEnabled`；显示口径与边界见「批 AV」）；1.51.0（批 AU）已发版（Release `v1.51.0`）（右键菜单：设置窗口与启动器空白处右键会弹出 WebView2 自带的浏览器菜单（刷新/另存为/打印/查看源）；先试 Rust 侧关 `AreDefaultContextMenusEnabled`，回读两窗都是 false、启动器不再弹，但设置窗照弹（DT-2846 记读数，AX2 挂账根因）；改为页面层兜底——两个入口 `main.tsx` 各挂 `window.addEventListener("contextmenu", e => e.preventDefault())`，React 自己的右键菜单不受影响，官方产物探针设置窗 3 点 + 启动器 2 点均无弹窗）；1.50.0（批 AT）已发版（Release `v1.50.0`）（对话框站在网络文件夹里读不到「当前位置」：地址栏文本用 `t.find(":\\")` 找路径起点，而 `地址: \\localhost\C$\Windows` 整条没有冒号 —— 这个目录不进历史、`..` 与 `\` 没有基点、列表不去重当前目录；改成按「根的形状」取起点，盘符根取字母、共享根取 `\\`/`//`，候选仍交 `is_absolute_folder` 复判）；1.49.0（批 AS）已发版（Release `v1.49.0`）（网络文件夹既进不了最近目录、也跳不过去：历史入口拿「路径里有冒号」代表「是绝对路径」，UNC 整类在写进历史之前就被丢掉；路径解析又把「以分隔符开头」一律接到当前盘根上，`\\NAS\Media` 变成 `C:\NAS\Media`。改成认盘符根与共享根两种绝对位置、双分隔符原样保留、上翻停在共享根）；1.48.0（批 AR）已发版（Release `v1.48.0`）（快速切换不再挂到库属性页：文件对话框判据补上「名字框可编辑」这一条 —— 实测 `视频 属性` 那类属性页由 `ExplorerBrowserControl` 承载 shell 视图、只带一个不可编辑下拉框，旧两标记全中就被当成文件对话框，浮窗正好盖住「确定 / 取消 / 应用」）；1.47.0（批 AQ）已发版（Release `v1.47.0`）（诊断日志的上限自上线起就没生效过：`append(true)` 句柄在 Windows 上只有 `FILE_APPEND_DATA`、没有写权限，`set_len(0)` 回 ACCESS_DENIED 又被 `let _ =` 吞掉，声明 256 KB 的 `qs.log` 涨到 6.05 MB / 88,951 行；改成「丢掉 append 句柄 → 可写句柄截断 → 重开追加」，失败不再吞，上限提到 2 MB，官方产物对 3 MB 夹具实测 3 MB → 2 KB；同批把测试进程赶出用户日志——上限一恢复，门禁里的 `cargo test --lib` 立刻把真实日志清零到 214 行）；1.46.0（批 AO）已发版（Release `v1.46.0`）（先把判据自己修了一遍：`indexReadyMs` 上限按「本次条数 / 基线条数」折算、基线带 `entries`，索引自己长大不再算回退；`mainPrivMB` 单独给 25% 带宽并附同版八次启动的读数带子 163.4–199.3 MB，避免把私有字节的抖动读成回退；`delta replayed` 日志带上毫秒、记录数与 µs/条，`DELTA_MAX_RECORDS` 从此有账可核；对不上基准档的 delta 直接删掉，不再每次启动重读一遍再拒一次）；1.45.0（批 AN）已发版（Release `v1.45.0`）（写回从「每窗口把并集整份重编码」改成「追加段」：探针三窗口累计 1,118 / 2,216 / 3,344 B、每窗 3 ms，真机一段 `25,750 B (680 records)` 只花 5 ms，`index.bin` 一个字节没动；重放成本按记录数设上限 `1,500` 条，超过的窗口直接整份写（真机 `delta would describe 2881 records … writing the whole index`，311 ms 落盘 17,442,954 B、delta 删除，重启无重放）；顺带把「删整棵目录只记根路径」改成逐条记录，重放不再依赖基准档里的根目录还在）；1.44.0（批 AM）已发版（Release `v1.44.0`）（索引落盘改成增量写回：静默窗口整份 16,587,411 B / 367 ms → 增量 1,118 B / 3 ms，真机 9.9–17.1 KB / 6–7 ms，`index.bin` 格式仍 v8 / `KST8` 老档照读；1.40–1.43 四版的账见「本轮更新」与批次章节）；1.39.0（批 AJ）已发版（Release `v1.39.0`）（三件尾巴收口：删树续跑真机抓到 `gone=2` 并紧跟落盘、片间暂停按上一片进度分 5 / 8 / 15 s，冷盘整圈 102 片 13 min 16 s（恒定 15 s 要 28.2 min）、并发代价 +15~55% 但归因是抢核不是抢锁，线程数不改）；1.38.0（批 AI）已发版（Release `v1.38.0`）（启动那次清扫改成按时间切片：每启动最多 1.5 s、游标落 `sweep.json`、余下后台每 15 s 一片；真机 69,100 目录整圈 11.5 s / 7 片、最慢一片 1,597 ms；顺手修掉并行核对把「第 i 段」切成「i 段到尾」的 6 倍重复与短清单越界；USN 日志那条前提实测否掉，记不做）；1.37.0（批 AH）已发版（Release `v1.37.0`）（关闭期间删掉的目录不再留在索引里：每次启动后台跑一次只读目录元数据的清扫，真机 436 个已删目录一次清掉、静置 69,110 目录 14,968 ms（0.22 ms/目录）、`gone=0`；名字正文已量到上限，前缀共享 4.9 MB / 字典 0.8 MB 都不到门槛记不做；清扫落盘复原 `index.bin` mtime，不顶掉 24 小时对账）；1.36.0（批 AG）已发版（Release `v1.36.0`）（索引结构 105.5 → 91.9 MB、主进程私有 197.5 → 149.1、合计私有 337.5 → 286.8，索引就绪中位 750 ms；AF7 记不做）；1.35.0（批 AF）已发版（Release `v1.35.0`）（索引里的路径只存一份：结构 188.7 → 105.5 MB、主进程私有 273.1 → 197.5、合计私有 411.5 → 337.5，启动不变慢；落盘仍是 v8，升级不重扫磁盘）；1.34.0（批 AE）已发版（索引占用按结构出账：条目 / 路径字节 / 尾表 / 路径表 / 目录池五段，`index: cost` 日志行 + `mem::private_mb()`）；1.33.0（批 AD）已发版并交付（网页那一半做成开关：设置 › 外观新增「低占用模式」，开启后网页侧私有 138.3 → 106.5 MB、合计私有 419.6 → 351.8 MB，帧时间不变；`npm run res` 按角色拆开网页进程读数）；1.32.0（批 AC）已发版（起步不排队、条目收成一条：索引装载与窗口创建并行，能搜那一刻从 ≈1600 ms 降到 ≈1000 ms；`Entry` 从 128 B 收到 56 B，主进程常驻 331.1 → 281.3 MB；占用与启动有了发版前量具 `npm run res` 与 `docs/perf-res-baseline.json`）；1.31.0（批 AB）已发版（断点那一帧：窗口换宽度档时槽在**同一次样式重算里**就收起来；判据第十五类 `squeeze-beat`）；1.30.1 已发版（判据第十四类 `slot-fit`）；1.30.0（批 AA）已发版（判据第十三类 `selection-beat`）；1.29.0（批 Z）、1.28.0（批 Y）已发版（判据第十二类 `close-ack` / 第十一类 `reflow-hand-over`）。台账 `open` = 0、`deferred` = 1（K-262 行退场收完停 2px）、`wontfix` = 7，其余全部 fixed。总表待做项为 0；挂账 5（AU1、AW1、AX2、AP1、AS1）。

## 待办总表（唯一清单 · 每轮收尾更新）

规矩：**清单只增不删**，做完就地改状态、不加新区；新冒出来的事直接插行并注明出处；每轮最后一行「本轮更新」改写成本轮日期与结果。这份表就是「还剩多少、卡在哪」的唯一答案，会话里的待办工具只是它的镜像。

状态：`待做` · `进行中` · `已完成` · `不做`（必须写理由与出处）。

| ID | 事项 | 状态 | 归属 | 出处 / 依据 |
| --- | --- | --- | --- | --- |
| Y0 | 量三处基线（切面板 / 筛选行集 / 预览块），同一份官方产物、三个探针 | 已完成 | 1.28.0 | 本页批 Y |
| Y1 | 切面板时面板内容硬换 → `ghostBlock()` 留旧内容退场 | 已完成 | 1.28.0 | `Launcher.tsx:2105` |
| Y2 | 筛选后行集整片重排 → 只保 key（出集行逐个收高不做，见批 Y 第 2 条） | 已完成 | 1.28.0 | `Launcher.tsx:1037` / `2323` |
| Y3 | 预览面板同格换内容下方块一帧位移 → `.preview-stack` FLIP | 已完成 | 1.28.0 | `launcher.css:943` |
| Y4 | 判据第十一类 `reflow-hand-over` + 三条反证 | 已完成 | 1.28.0 | `scripts/audit-beats.mjs` |
| Y5 | 出包 → 上机逐帧复测 → 台账 K-257…K-259 → 提交/tag/Release/zip 交付 → 坑台账 | 已完成 | 1.28.0 | 发版链 |
| Z0 | 退场挂起期间的重复点击被 `busy.current` 吞掉：批 X 实测「打开『更多』后 t=590 点击无反应、t=707 层照常消失」。口径已拍板：再次点击＝立即关闭 | 已完成 | 1.29.0 | `layerState.ts:99` |
| Z1 | 设置页行退场要不要也走 `exitFromHere` 接管 —— 取证后结论：**不接管**（`rise-in` 只有位移、不带透明度，退场走 transition 从当前值插值，没有「先跳回 1」的条件） | 已完成 | 1.29.0（不做） | `theme.css:465`，台账 K-260 |
| Z2 | 交互动画族盘点：按现有判据扫不到的形态做一次普查 | 已完成 | 1.29.0 | 本页「批 Z · Z2 矩阵」 |
| Z3 | 窄档（宽档缩到窄档）时预览面板消失、行重排的节拍：判据 0 条、取证 0 次（Z2 矩阵派生） | 已完成 | 1.30.0 | 本页「批 AA · AA1」，读数见同节 |
| Z4 | 选中/焦点迁移：启动器四族选中已有两拍（进 `--dur-fast` / 出 `--dur-exit`）但判据 0 条；设置页 `.acc-row` 悬停底色瞬切（Z2 矩阵派生） | 已完成 | 1.30.0 | 本页「批 AA · AA2」，读数见同节 |
| AB0 | 1.30.0 回归：底部停靠时 `.preview` 在让位槽里退回内容宽度（表撑到 1163 px、槽只有 1047 px），右侧「打开 / 定位 / 收起」被 `overflow: hidden` 裁掉 102 px（1.30.0 只测了槽高，没测表是否落在槽里） | 已完成 | 1.30.1 | 本页「修 1.30.1」，台账 K-265 |
| AB1 | 跨断点让位的第一帧仍有 281→195（宽）/ 203→142（高）的瞬变：`narrow` 由 `ResizeObserver` 晚一帧置位，期间容器 `clamp()` 已按新宽度重算 | 已完成 | 1.31.0 | 本页「批 AB」，读数见同节 |
| AB2 | 「跨窄档让位」只有逐帧探针守着，判据 0 条（K-263 复查触发里写着「同族下一批可升级为审计条目」）：槽收放、摘节点时机、两条轴各归各档都得能静态判 | 已完成 | 1.31.0 | 判据第十五类 `squeeze-beat` |
| AB3 | 底部停靠的窄宽段（700–900 px）字段横向溢出但 `.preview` 在该档是 `overflow: hidden`，可能整块裁掉而没有横向滚动 —— 先量再判：**取证后不成立**（1120×780 槽 1047 / 760×600 槽 696 / 1120×430 槽 1047，三种尺寸下 `.preview` 与槽同宽同高、右侧三个动作离槽右缘仍余 14 px） | 已完成（不做） | 1.30.1 | 1.30.1 上机读数，见「修 1.30.1」 |
| AC0 | 用户直接要求「优化启动速度和资源占用」：先量再改的前提是**手上没有这两项读数**——只有搜索/滚动/首屏三组量具，没有内存、没有索引就绪、没有空闲 CPU | 已完成 | 1.32.0 | 本页「批 AC」，基线读数见同节 |
| AC1 | 启动串行：索引线程排在 `create_windows` + tray/hotkeys/monitor 之后 spawn，能搜那一刻＝webview 创建 + 索引加载两段相加（实测窗口创建一次 2758 ms、索引 load 734–779 ms） | 已完成 | 1.32.0 | `lib.rs`，读数见「批 AC」 |
| AC2 | 索引条目 128 B/条 × 684,755 = 87 MB，且每条另有 3–4 块小字符串分配（五个 `Box<str>`：name / lower / ext / py / pyf） | 已完成 | 1.32.0 | `index/mod.rs` `Entry`，读数见「批 AC」 |
| AC3 | 占用没有门禁：`docs/perf-baseline.json` 只管搜索与首屏延迟，内存与索引就绪没人回头量（同 K-222 的教训：记完就没人看） | 已完成 | 1.32.0 | `scripts/resource-smoke.ps1` + `docs/perf-res-baseline.json` + `test:perfbaseline` 第 5 段 |
| AC4 | 总表「不做」行里那条「20MB 级内存结构」收回：本批按用户要求重做了条目结构，省下 49 MB 结构本身就是 20MB 级的 2.5 倍，当时的不做理由（改动面大、收益未量）已不成立 | 已完成（收回） | 1.32.0 | 本页「明确不做」行 |
| AC5 | 合计占用里更大的那一半在网页进程：WebView2 六个子进程 346–350 MB 工作集（私有 138–142 MB），批 AC 只量不动 | 已完成 | 1.33.0 | 批 AD 收回：分段读数见 AD0，取舍见 AD1 / AD2 |
| AD0 | 网页侧 350 MB 到底是哪几个进程：不分段就只能看一个总数，改不动也没法判断该不该改 | 已完成 | 1.33.0 | 本页「批 AD」，分段读数见同节 |
| AD1 | 关硬件加速 / 收 V8 半空间 / 低端设备模式三条参数分别在私有字节与帧时间上值多少：没有对照就不能替用户做取舍 | 已完成 | 1.33.0 | 本页「批 AD」，四组读数见同节 |
| AD2 | 低占用模式做成开关（默认保持硬件加速）：唯一真收益 32 MB 私有是拿「合成搬到 CPU」换的，不该替用户默认决定 | 已完成 | 1.33.0 | `model.rs` `low_memory_webview` / `lib.rs` `create_windows` / `Settings.tsx:1847`；上机 138.3 → 106.5 MB 私有 |
| AD3 | `npm run res` 补网页侧分段（browser / renderer / gpu / utility / crashpad 各自工作集与私有） | 已完成 | 1.33.0 | `scripts/resource-smoke.ps1` 第 6 段 `webviewGroups` |
| AD4 | 门禁 → 官方出包 → 开/关两态上机复测 → 台账 → 发版 | 已完成 | 1.33.0 | 门禁 19 项全绿；两态读数见本页「批 AD」；台账 K-268 |
| AE0 | 主进程 281 MB 没有一处归因：先用三点外部读数把它切成「无索引基线 / 索引增量 / 空闲是否回收」 | 已完成 | 1.34.0 | 本页「批 AE」，55.8 / 244.3 / 244.2 MB |
| AE1 | 索引的每个结构各占多少：条目数组、路径字节、名字尾、路径表、路径 arena —— 没有分段就只能看一个总数 | 已完成 | 1.34.0 | `index::Cost` + `mem.rs`；195.7 MB 分项见本页「批 AE」 |
| AE2 | 按 AE1 归因改结构（谁占比最大改谁），改完在同一份索引上复测 | 已完成 | 1.34.0 | 路径表换 64 位哈希键 21.9 → 14.9 MB；合计 195.7 → 188.7 MB |
| AE3 | 载入期的峰值也算账：文件缓冲、并行解码的分段、合并后的条目数组会同时存在，稳态 244 MB 不代表峰值 244 MB | 已完成 | 1.34.0 | `mem::private_mb()` 的 peak 半边；解压缓冲解码后即 `drop` |
| AE4 | 门禁 → 官方出包 → 与 1.33.0 同机对照 → 台账 → 发版 | 已完成 | 1.34.0 | 门禁全绿；两态读数见本页「批 AE」；台账 K-269 |
| AE5 | 路径字节 88.8 MB 是剩下唯一的量级杠杆：整条路径拆成「父目录 + 名字」约省 60 MB，但会改搜索的路径匹配与评分语义 | 已完成 | 1.35.0 | 由批 AF 执行，契约见本页「批 AF」AF0；落盘复测见 AF4 |
| AF0 | `e.path` 的替代契约：匹配不许从「片段必须连续」后退，但载体从整条路径换成「目录 + 名字」两段 —— 不带 `\` 的查询不可能跨段，带 `\` 的查询仍按整条路径拼一次 | 已完成 | 1.35.0 | `search.rs` `score_with`；p95 与命中数见 AF4 |
| AF1 | `Entry` 不再存整条路径，改存 `dir: Arc<str>`：同目录共用一次分配，目录池按相邻目录共享重建，`Store::path_of` 负责出口组装 | 已完成 | 1.35.0 | `index/mod.rs` `Entry`；结构账单见 AF4 |
| AF2 | 落盘格式不动（还是 v8、还是每条写整路径）：保存时按目录+名字拼回，载入时按段并行重建共享（一段一个目录池、相邻目录比字符串）—— 升级不强制重建索引，启动也不吃亏 | 已完成 | 1.35.0 | `save_segmented` / `decode_segmented` / `DirPool`；索引就绪仍在 0.7 s 量级，见 AF4 |
| AF3 | 监听侧子树判定改按「目录前缀」：删除/替换一棵子树不再逐条比较 68 万条整路径，也不拼字符串 | 已完成 | 1.35.0 | `remove_matching` / `replace_subtree` |
| AF4 | 门禁 → 官方出包 → 同机同索引对照（结构账单、私有内存、索引就绪、搜索 p95）→ 台账 → 发版 | 已完成 | 1.35.0 | 结构 188.7→105.5 MB、主私有 273.1→197.5、合计私有 411.5→337.5、索引就绪 686→701 ms（抖动内） |
| AF5 | 目录共享仍留 16 B `Arc` 头 × 684,755 ≈ 10.9 MB：换成 u32 目录号指向一张目录表，落盘仍写整路径、出口仍现场拼 | 已完成 | 1.36.0 | 条目 36.6 → 20.9 MB、共享头 10.9 MB 整块消失；目录表只增不删、`intern` 唯一写入口、读名字必须过 `Store` 视图，全量不变量用例 + 真实索引 684,755 条往返逐条一致 |
| AF6 | `npm run res` 的网页侧按「本轮新出现的 msedgewebview2」筛，会把本机其它 WebView2 应用重启的那一套算进来（1.35.0 首次复测凭空多 6 个进程、合计私有虚高约 170 MB） | 已完成 | 1.35.0 | `scripts/resource-smoke.ps1` 改按被测进程树认亲 |
| AF7 | 网页侧剩余可选量（crashpad 3.5 MB、V8 半空间 2.8 MB）值不值得做成开关 | 不做 | 1.36.0 | 用户 2026-12-26 定：为 6.3 MB 再开一个开关不值——默认关等于没有，默认开等于替用户改合成路径（AD2 已把能动的那 31.8 MB 做成可选） |
| AF8 | 尾表 684,755 个名字各是一个 `Box<str>`：改成一条名字 arena + `u32` 偏移与长度 | 已完成 | 1.36.0 | 一次分配替掉 68 万次；账单尾表 40.8 → 41.7（字节只算正文，省的是每条 16 B 头与分配开销，进程侧见 AF4 复测口径） |
| AF9 | `npm run res` 的 `indexReadyMs` 单次取值抖动近 20%：改成三次取中位，基线判「不许更差」才有意义 | 已完成 | 1.36.0 | 冷启三次：744 / 780 / 750 → 中位 750；`-Json` 多给 `indexReadyMsSamples`，`indexReadyMs` 首次进基线（容差 15%） |
| AH1 | 量清楚名字正文还能压到哪：尾表 41.7 MB 里约 29 MB 是名字正文（684,755 名 ≈ 59.6 B/条，正文 + 长度 + 对齐），先量同目录公共前缀占比、扩展名与序号尾部（`-01`、` (2)`）分布，并给出「前缀共享」「字典编码」两种做法的 tailBytes 与解码/重建成本两读数 | 已完成 | 1.37.0 | 真索引 684,765 条 / 47,090 目录量出：名字正文 15.9 MB（24.3 B/条），lower 10.0 / ext 1.7 / 拼音 1.4 MB；同目录公共前缀共 5.6 MB（8 B/条，16% 的条目与兄弟无公共前缀）；前缀共享投影尾表 10.9 MB、省 4.9 MB；字典 512,607 个不同名、省 0.8 MB。用例 `reports_what_the_name_text_costs` |
| AH2 | 按 AH1 读数落地（前缀共享或字典编码）：条件为结构账单再省 ≥10 MB、索引就绪中位不回退（≤750 × 1.15）、搜索读取面（`name` / `lower` / `raw` / `ext` / `py` / `pyf`）语义不变、落盘仍 v8 | 不做 | 1.37.0 | 上限读数 4.9 MB（前缀共享）/ 0.8 MB（字典），均不到 10 MB 门槛；且前缀共享要求同目录名字在 arena 里相邻，得再加一次装载期重排——付出的是启动路径，换不回 10 MB |
| AH3 | 删掉的路径在索引里留成「鬼条目」：删除发生在应用关闭期间时，索引永远没人问。做法：每次启动在后台跑一次只读目录元数据的清扫（目录不在了整棵丢，不 `read_dir`），删除事件不动 | 已完成 | 1.37.0 | 根因是「删除发生在应用关闭期间 + reconcile 只在缓存 >24h 才跑」，不是删除事件（`remove_paths` 本就整棵丢）。真机：首次清扫 69,524 目录 / 去除 436 个已删目录 / 索引 20,165,649 → 20,029,817 B；静置复测 69,110 目录、`gone=0`、14,968 ms（0.22 ms/目录）。真值核对：Documents 下 31 个在线目录全在索引里，缺的 3 个是点目录（walker 本就跳过）。用例 `a_subtree_deleted_while_closed_leaves_no_ghosts` / `the_sweep_drops_ghosts_and_changes_nothing_else` / `reports_what_the_sweep_costs` |
| AH4 | 清扫是「每次都问全部 6.9 万目录」，换台慢盘或索引变大就是每分钟级：用 NTFS USN 日志只取「关闭期间真正被删的那些路径」 | 不做 | 1.38.0 | 前提被量掉了：卷句柄带 `FILE_READ_DATA` 普通用户打不开（回 5 拒绝访问），非特权日志（`FSCTL_READ_UNPRIVILEGED_USN_JOURNAL`，从目录句柄读）**能读到但记录没有文件名**（`FileNameLength=0`，30 条全空），只剩 64 位文件号，非提权无法反查路径；C: 保留窗口也只有 4.9 h / 32 MB。读数见批 AI 第 1 条 |
| AH5 | 清扫落盘会刷新 `index.bin` 的 mtime，而启动那一关用 mtime 当「缓存多旧」——删一次目录就把 24 小时的新鲜度对账推后一天 | 已完成 | 1.37.0 | 清扫落盘后把文件 mtime 复原为落盘前的值（`File::set_times`），删除不冒充「刚刷新过索引」；新鲜度仍由 24h 那一关负责 |
| AI1 | AH4 的前提先量：普通权限到底能不能拿到「关闭期间删掉的路径」——卷句柄、特权重读、非特权日志三条路各试一次 | 已完成 | 1.38.0 | 三条路读数：`GENERIC_READ`/`FILE_READ_DATA` 打开卷 → 5 拒绝访问；带 `FILE_READ_ATTRIBUTES`/0 访问的卷句柄能做 `QUERY_USN_JOURNAL`（80 B）但 `READ_USN_JOURNAL` → 5 拒绝访问；从**目录句柄**（普通用户可读）`READ_UNPRIVILEGED_USN_JOURNAL` 成功：C: 19.6 MB / 321,808 条 / 2,335 ms，增量 1 ms，但每条 `FileNameLength=0`（30 条全空）→ 无路径可用。保留窗口 C: 32 MB / 4.9 h，D: 512 MB / 186 h |
| AI2 | 清扫改成「每启动只核一段」：按时间预算切片、游标落盘续跑，慢盘不再每次启动付分钟级 I/O | 已完成 | 1.38.0 | 切片 `sweep_dirs`（预算 1,500 ms、每片至少一块 32 个目录、按路径序走、`None` = 一圈跑完回绕）+ `prepare` 每圈只排一次序 + 游标 `sweep.json`（完整对账/重建后归零）+ 后台每 15 s 一片续跑；读数见「批 AI」节 |
| AI3 | 用例与真机读数：分片停在预算处、下次从断点续、删掉的树在轮到它的那片被抓到 | 已完成 | 1.38.0 | 三条用例 + 量具 `reports_what_one_sweep_slice_costs`；真机 69,100 目录 7 片 / 11.5 s / 最慢 1,597 ms；`cargo test --lib` 259 通过 |
| AI4 | 门禁 → 官方出包 → 真机 → 台账 → 发版 | 已完成 | 1.38.0 | 门禁 19 项全绿（51.8 s）、官方 CLI 出包、真机日志逐片核对、坑台账 DT-2503 / WT-739 |
| AJ1 | 补 1.38.0 缺的那一次真机取证：关闭期间删掉的树由续跑切片抓到（`gone>0` + 落盘 + 条目回落），不再只有用例覆盖 | 已完成 | 1.39.0 | 官方产物第一片 `gone=2`（两目录，子文件随树走）→ 落盘 `entries=693753` → 加载器 4 条路径全 `false`，`index.bin` mtime 仍 07:31:20 |
| AJ2 | 冷盘一圈别拖到 7 分钟：片间暂停按上一片实际走了多少自适应（走不动的慢区缩短、快区维持 15 s），日志带 `pause=` | 已完成 | 1.39.0 | 真机整圈 102 片 / 71,796 目录 / 13 min 16 s，`pause` 5s×70 · 8s×27 · 15s×5；按恒定 15 s 推算 28.2 min → 省 53%；「≤3 min」判据被推翻，改判「省一半以上 + 占空比 ≤25%」 |
| AJ3 | 量一次并发代价：清扫片正在跑的 1.5 s 里搜索 p50/p95 相对空闲退化多少，量具 `bench_sweep_vs_search`（ignored，真索引） | 已完成 | 1.39.0 | 两轮 +54.8% / +15.2%（比值会抖）；无锁对照 6 线程 p95 44.5 ms vs 1 线程 22.1 ms → 是抢核不是抢锁，线程数不改、绝对值 p95 21.9 ms 仍无感 |
| AK1 | 清扫范围收窄：默认跳过回收站、卷影信息、系统还原点这些从不被搜的系统目录（真机 102 片里 70 片、大量条目都花在 `D:\$RECYCLE.BIN\$R*.temp-archive`） | 不做 | — | 方向错：本轮目标是**启动速度与资源占用**，整圈长度只是后台任务时长，启动那 1.5 s 与常驻内存都不因它变；2026-12-27 登记当天撤回（将来若重启「后台时长」议题再从这行起） |
| AK2 | 用户可配忽略目录：设置 › 索引里增删忽略项（`%VAR%` 展开、非法路径拦下），保存即剪枝并同步 watcher，不让增量把忽略项加回来 | 不做 | — | 随 AK1 一起撤回：它优化的是后台与条目数，不是启动与占用；功能本身不否，等「后台时长」真有需求再单独开批 |
| AK3 | 片时过冲收口：预算检查从「每 32 个目录一捆」改成每 8 个问一次，把 `took` 峰值 1,879 ms 压回 1.6 s 内 | 不做 | — | 片时是后台开销，不是启动开销，本轮不占额度；读数留着（1,879 ms 是 32 目录一捆的尾巴） |
| AK4 | 启动就绪那一关：先把装载 575 ms 拆开（解压 / 解码 / 分配 / 重建共享各多少），再按读数选改法（分段懒解码或并行解压），不先动手 | 已完成 | 1.40.0 | 四段耗时表入库：官方产物 `read 8 / decode 234–250 / share 83–94 / absorb 68–75 / map 36–52 ms`（此前 map 那 190 ms 根本没进账）。改法按读数选的是「把建表从冷启动里挪掉」——`Store::by_path` 从 `HashMap<u64,u32>`（key 本身已是 FNV-64 又被 SipHash 二次哈希）换成自建开放寻址表（12 B/桶、0.75 装载、backward-shift 删除），两遍重建（rayon 并行算哈希 → 串行填表），190 → 36–52 ms；`adopt_parts` 补上 `absorb=/map=` 记账行。读数：官方产物「启动到可搜」中位 750 → 581 ms（静置 45 s 三跑 548/581/617），进程内 5 次 load 575 → 419 ms（−27%）。绝对 ≤400 ms 这一条**没拿到，改判给 AK7**：拆开后 250 ms 全在解压（20.6 MB → 约 210 MB 原始 msgpack，6 核已铺满），分段懒解码只会把这段代价挪到第一次击键（同步解剩余段约 230 ms），等于把「启动到可搜」换成「首字延迟」，不认 |
| AK5 | 常驻占用再瘦：条目 56 B 里还有可压的位（flags 与名字长度挤进父目录号空位），目标 48 B；路径 arena 尾部闲置按实际字节裁 | 已完成 | 1.40.0 | 先更正口径：`Entry` 实际已是 32 B（不是 56），所以换的是另外两处更划算的：名字尾巴的长度头从每字段 2 B 收到每字段 1 B、超长名走 255 转义（`pack_tail` / `tail_field`），尾表 41.3 → 36.3 MB；路径表随 AK4 从 16 B/桶降到 12 B/桶，14.9 → 12.0 MB。同索引结构账单 91.9 → **76.4 MB（−7.7，超 ≥6 MB 目标）**，条目 21.2（条目数涨到 700,268 所以略升）、目录表 6.8、目录池 7.7 不动。落盘仍 v8 / `KST8`，升级不重扫磁盘。判据：真索引 700,268 条「载入 → 另存 → 再载入」逐条相等 ✓（1.32 s）；可搜耗时不回退 ✓（581 < 750）；`index.bin` 20,637,951 B 未显著变大 ✓ |
| AK6 | 把启动与占用固化成基线：`npm run res` 复测启动三阶段 + 空闲 + 完整索引，写进 `docs/perf-res-baseline.json`，超阈门禁红 | 已完成 | 1.40.0 | 三态读数入库（1.40.0 口径：mainWs 176.6 / mainPriv 168.6 / totalPriv 304.6 / indexReady 581，容差 15%，`note` 里写明进程私有这一格中间三个版本没重测、本批可归因的是结构账单 −7.7 MB）。`-Check` 绿：173.5 / 168.3 / 304.7 / 635 ms 全在上限内；注入腿 `KESTREL_SERIAL_SHARE=1`（装载退成单线程装包）**真红**：`indexReadyMs 836 > 668.2`、exit 1 |
| AK7 | 换索引编解码把「启动到可搜」压到 ≤400 ms（AK4 没拿到的那一半）：先量 inflate 与 deserialize 各占多少（临时拆开量一次），再二选一——换 zstd（解压快 3–4 倍，需换 magic 并兼容旧档）或把每条的解码改成借用切片（现在每条 path/name/ext 各分配一次 String，70 万条约 350 万次小分配） | 已完成 | 1.41.0 | 三分读数把「换 zstd」否掉、把「借用切片」推上来：`inflate 56–71 / owned parse 129–147 / borrowed serde 37–61 ms`。八处改动后官方产物「启动到可搜」中位 **581 → 284 ms**（三跑 260/364/284，另一跑 245/272/290）、装载 230（装包 98）；进程内 5 次 load 419 → 200（186–229）；结构账单 73.6 MB 不回退；700,268 条往返逐条相等；`-Check` 绿、注入腿 641 ms 真红。判据 ≤400 ✓。附带代价：索引文件 20.6 → 22.8 MB（压缩后端换了，格式仍 v8 老档照读）、常驻私有 168.6 → 190 MB（归因未定，见 AK8） |
| AK8 | 定位「常驻私有 +21.5 MB」（1.40.0 的 168.6 → 1.41.0 的 190；并行装包与 `KESTREL_SERIAL_SHARE=1` 单线程装包两腿都是 189.5–190.1，所以不是装包期临时分配；mmap 的页不进 `PrivateMemorySize64`；索引结构账单仍是 73.6 MB 没涨） | 已完成 | 1.42.0 | 出口结论：**不是装载，是清扫在一个整轮周期里一直攥着的全量目录清单**（46,700 目录 ×（精确路径 + 小写副本 + mtime）≈24–27 MB）+ 宿主窗口初始化两段并发。1.41 装载后私有比 1.40 低 6–7 MB（分段流式装包把装载峰值 373 压到 173），4.7 万目录的清单在 1.40 就有（`sweep prepared` 同样 +27），只是 1.40 那次基线采样落在「清单已释放」的相位；相位差解释了 180.5 / 180.1 / 183.7 / 190.1 全部读数。改法：`reconcile::DirList`（一块路径 arena + 每行 16 B `(offset,len,mtime)`）替掉 `Vec<(String,String,i64)>`，小写副本改成每 32 目录现算、缓冲跨片复用。读数（官方量具，同机 698,261 条）：清扫在场 **190.1 → 165.5**（另两跑 165.4 / 165.8）、清扫不在场 156.7 → 两态差 **+28.3 → +8.8**（余下 8.8 是清单本身，一个周期建一次跨十次启动复用，有意留）；`-Check` 绿：142.6 / 165.5 / 314.9 / 287。基线按结论据实改写（mainWs 176.6 → 142.6、mainPriv 168.6 → 165.5、totalPriv 304.6 → 314.9、indexReady 284 → 287） |

| AL1 | 资源量具先体检机器再量：`-Check` 的「索引就绪」会被无关负载打偏（2026-12-27 实测同一版源码在迅雷下载 + 并行编译时读到 421 / 936 ms，机器一空回到 286–288），三跑中位拦不住 | 已完成 | 1.43.0 | 出口：启动前采样 CPU 与磁盘队列，忙则等待重测（打印等待原因与时长）；不达阈值不判绿也不判红。**必须同时满足**：注入腿（`KESTREL_SERIAL_SHARE=1`）仍然真红 —— 前置只能挡「机器忙」，不能挡「真的慢」。结论：`scripts\resource-smoke.ps1` 每跑前采 CPU%（`Win32_PerfFormattedData_PerfOS_Processor`）与磁盘队列（LogicalDisk，缺则 PhysicalDisk），超 `-MaxCpuPct 30` / `-MaxDiskQueue 2` 就等到闲下来（上限 `-WaitForIdleSec 90`，打印等了几秒），等不到就把该跑标「仍在忙」。三条腿实测：空闲 + 正常阈值 → 绿（272 / 280 ms，两跑）；注入腿 `KESTREL_SERIAL_SHARE=1` → 614 ms、**exit 1**（真红没被前置吞掉）；注入腿 + `-MaxCpuPct 0` 故意判忙 → 618 ms、**exit 3「读数不作数」**（既不是绿也不是红） |
| AL2 | 索引文件体积换回来：1.41.0 换 `zlib-rs` 把 20.6 MB 涨到 22.8 MB，而解压已从 56–71 降到 33–40 ms，那 20 ms 预算可以用来换回压缩率 | 已完成 | 1.43.0 | 出口：同索引重存后文件 ≤21 MB，`indexReadyMs` 三跑中位 ≤330 ms（不超基线上限），700k 条「载入 → 另存 → 再载入」逐条相等，盘上格式仍 v8 / `KST8` 老档照读。结论：级别由探针 `reports_what_a_save_costs_at_each_level` 定，同索引同机 1 → 21.7 MB / 196 ms、3 → 17.1 / 291、4 → 16.5 / 338、6 → **15.8 / 405**、9 → 15.8 / 758（只多省 21 KB 却翻倍），取 6；文件 22,771,341 → **16,587,411 B（-30%）**，写回读回来 698,261 条指纹一致（`7361ea35672c78b6`），格式版本与 `KST8` 未动（`test:v8` 往返仍绿）。索引就绪 287 → 272 / 280 ms；装载 236 → 221 / 232。多出的 209 ms 编码只在 `kestrel-index-save` 后台线程、每个静默窗口一次写回里付 |
| AL3 | 清扫首圈的空闲 CPU（量具里 2–3%） | 不做 | — | 只影响首圈占空比，且 `idleCpuPct` 本来就不进判据（首圈清扫压在采样窗口里）；为一个不进基线的数字改调度不划算 |
| AM1 | 落盘改成增量写回：`index.bin` 作基准档，静默窗口只写旁挂的 `index.delta`（描述式记录「这条路径现在长什么样 / 这条路径没了」），累计超过 4,000 条路径或发生结构重建时整份写回并删 delta | 已完成 | 1.44.0 | 出口：静默窗口写回 ≤2 MB、≤150 ms；`indexReadyMs` 三跑中位 ≤320 ms；`index.bin` 格式与 `KST8` 一字不动（老档照读、升级不重扫）。做法：`Index` 新增 `touched`（路径集合，上限 4,000 条后转整份写），`upsert` / `remove_matching` / `replace_subtree` 记路径、`rebuild` 与 `clear` 标整份；`persist()` 写 delta 前逐条问 store「这条路径现在还在吗」——在就写 upsert、不在就写 removal，同一路径反复改只留最后状态；delta 头带 `base_len` + `base_count` 两把锁，基准档一换就作废。读数（探针 `reports_what_a_delta_costs`，`--release`，真索引 698,261 条、改 12 条删 1 条）：整份写回 **16,587,411 B / 367 ms** → 增量 **1,118 B / 3 ms**（`upserts: 11, removals: 1`），盘上 `index.bin` 一个字节没动，`KST8` v8 照读 |
| AM2 | 载入重放 delta：`load_persisted` 载入基准档之后重放 delta（先删后加），delta 与基准档对不上就整份忽略、不重扫磁盘 | 已完成 | 1.44.0 | 出口：重放后与「同一批改动直接整份落盘再载入」逐条相等；delta 损坏 / 版本不符 / 基准档长度或条目数不符一律当作没有 delta（退化成基准档，不报错、不重建）。做法：`replay_delta` 三道校验（magic+版本、`base_len` 与盘上文件长度、`base_count` 与载入条目数）后 `remove_paths` → `upsert`，且重放不动 `touched`。读数：重放 **8 ms**（基准档载入 199 ms），三条载入路径（活索引 / 基准+delta / 整份另存再载）条目数都是 698,260、指纹同为 **`785f4abe34f29112`** |
| AM3 | 增量写回的判据与探针：`reports_what_a_delta_costs`（`#[ignore]`，读 `KESTREL_INDEX`）在一份真索引上改若干条、写 delta、量字节与耗时，再把「基准+delta」载入与「整份落盘」载入逐条比指纹 | 已完成 | 1.44.0 | 出口：探针给出 delta 字节 / 耗时与两条载入路径的指纹是否一致；700k 条规模下增量路径写回 ≤2 MB 且 ≤150 ms；`-Check` 绿且注入腿（`KESTREL_SERIAL_SHARE=1`）仍真红。读数：探针 1,118 B / 3 ms 满足两项上限，三条载入路径指纹一致；官方产物 `-Check` 三跑全绿（索引就绪 265 / 272 / 276 ms，上限 322；主进程 157.0–157.8、私有 172.1–174.1、合计私有 310.8–312.4），注入腿 617 ms / `exit 1` 仍真红；门禁 19 项全绿 208.2 s（`cargo test --lib` 264 通过 31 忽略，含新增 delta 往返用例） |
| AN1 | delta 从「每窗口把并集整份重编码」改成「追加段」：每个静默窗口只写自己这一窗口的变化，不再与盘上旧 delta 合并且整体重编码 | 已完成 | 1.45.0 | 出口：连续多个窗口的单窗写入仍是 KB 级、文件累计约等于各窗口之和、逐段重放与整份落盘逐条相等、超过段数或字节上限就整份写回。结论：`KDLT` 头 = magic + version 3 + `base_len` + `base_count` + `records`（32 B），其后每段是 `upserts_len u64 | removals_len u64 | 两段 deflate`，写窗口只解本窗口 `touched`、把盘上旧段字节原样拼在后面走 `tmp` + rename，头每次都重写（`records` 要累加）；`DELTA_MAX_SEGMENTS = 96` / `DELTA_MAX_BYTES = 1_500_000` / `DELTA_MAX_RECORDS = 1_500` 任一超了才整份写。探针 `reports_what_a_delta_costs` 三窗口（真索引 698,258 条、每窗改 11 删 1）：**1,118 / 2,216 / 3,344 B、每窗 3 ms**，整份写仍是 16,587,411 B / 339 ms；重放 8 ms，三条路径指纹同为 `9ba8bce2138dcfaa`。v1 的旧 delta 因版本不符自动作废（当缓存，不影响正确性） |
| AN2 | 子树删除在 delta 里只记了通知点名的根路径：重放靠「基准档里根还是目录」再展开一次子树，根不在档或路径大小写不一致就会漏删、留鬼条目 | 已完成 | 1.45.0 | 出口：删掉整棵目录后 delta 的 removals 等于树内被删条目数；重放后的指纹与整份落盘相等、只剩旁支条目。结论：`remove_matching_inner` 与 `replace_subtree` 现在按 store 的 slot 把真正要删的每条路径取出来 `note_touched`（`note=false` 的重放路径不记），超过 4,000 条的子树改为 `mark_full()` 整份写而不是靠展开兜；用例 `a_deleted_tree_leaves_no_ghosts_in_the_delta` 断言 removals 由 1 变成 4（目录 1 + 文件 3）且重放后只剩 `C:\keep\a.txt`。真机印证：清扫抓到 1 个已删目录（含 8 条）时该段记 `0 upserts, 8 removals`，改前只会记 1 条 |
| AN3 | 追加段与逐条移除的护栏、文档、台账与发版 | 已完成 | 1.45.0 | 出口：段数上限与残尾两条护栏各有用例；release notes 五语齐平、README 表与版本号四档同步；门禁全绿、官方 CLI 出包、`-Check` 两跑全绿与注入腿真红取数；台账入库且未推送提交数 0。结论：新增 `each_quiet_window_appends_its_own_segment` / `the_delta_is_compacted_once_it_holds_too_many_segments`（96 段后第 97 窗必须是 `Full`、delta 删除、载入指纹与活索引相等）/ `a_torn_tail_is_dropped_before_the_next_segment`（截掉 4 B 后下一段只接到最后一个完整段之后，重放只剩截断前的改动与最新一段）；`delta_layout` 顺带返回可读边界，残尾只丢不续接。读数：门禁 19 项全绿（终跑 129.0 s，`cargo test --lib` 269 通过 31 忽略）；官方 CLI 出包 nsis 2.92 MiB / msi 4.44 MiB；`-Check` 311 / 308 ms，主进程 160.3 / 161.2、私有 155.8 / 156.6、合计私有 297.4 / 296.8；注入腿 672 ms / exit 1 |
| AN4 | 重放成本只受段数与字节两个上限约束，没有按「重放要处理多少条记录」设限：真机一个窗口记下 4,033 upserts + 197 removals（4,230 条），启动重放就多花 70–100 ms，官方产物 `-Check` 三跑全红（382 / 353 / 376 ms，上限 317.4） | 已完成 | 1.45.0 | 出口：同索引同机器，delta 在 353–382 ms、delta 不在 284 ms 两条对照都得记；上限落地后重放量有明确天花板，超限的窗口改整份写回并把原因写进日志；`-Check` 三跑回到上限内。结论：`KDLT` 头提到 v3 并带 `records u64`（头 24 → 32 B，每次追加都重写头把累计数加进去），新增 `DELTA_MAX_RECORDS = 1_500`（按实测 17 µs/条，等于把启动重放压在 ≤ ~25 ms），`write_delta` 的整份写判定从「编码前按段数/字节」改到「编码后按 `records` 累计」；用例 `a_delta_that_would_take_too_long_to_replay_is_folded_into_the_base` 断言第一窗 1,000 条照追加、第二窗凑到 2,000 条必须 `Full`、delta 删除且载入指纹与活索引相等。读数：探针三窗口仍是 1,118 / 2,216 / 3,344 B、每窗 3 ms、重放 `(33, 3)` 与改前逐条一致（即累计记录 12 / 24 / 36）；4,033 条 × 17 µs ≈ 70 ms 就是 353–382 与 284 的差值 |
| AO1 | 装载判据只看绝对毫秒：索引自己长大就被判回退（1.45.0 那版 698,261 → 736,895 条、+5.5%，索引就绪 276 → 311 直接红）；同一份 `mainPrivMB` 在 1.45.0 同索引上八次启动读到 163.4–199.3 MB，15% 带宽比这条带子还窄 | 已完成 | 1.46.0 | 出口：基线带 `entries`，`indexReadyMs` 上限按「本次条数 / 基线条数」放大并打印折算过程；私有字节这一格单独给带宽、把读数带子写进基线；判据仍能被注入腿证红。结论：`docs/perf-res-baseline.json` 新增 `entries = 750677` 与 `tolerances { mainPrivMB: 0.25 }`，量具新增派生读数 `indexLoadMsPerK`（0.3 ms/千条）并印进「索引就绪」行；`-Check` 的 `indexReadyMs` 上限 = 基线 × 1.15 × 条数比。读数：新基线首跑全绿（302 / 上限 350.8，条数 749,072/750,677 ×0.998）、另一跑 288 / 上限 437.9（基线条数临时改 600,000 时 ×1.248，折算分支确实会动上限）；主进程 183.1–186.7 / 上限 231.6；注入腿 673 ms / `exit 1` 仍真红 |
| AO2 | 重放日志只有条数、没有时长与单条成本：`DELTA_MAX_RECORDS = 1,500` 是拿一次「17 µs/条」的口算定下的，之后每核一次这个上限都得重新构造现场 | 已完成 | 1.46.0 | 出口：每条 `delta replayed` 日志带重放毫秒、记录数与 µs/条；真索引上的探针与真机日志都能读到这三个数。结论：`replay_delta` 拆成「外壳（决定删不删）+ `replay_segments`（真重放）」，计时落在真重放里，日志改为 `index: delta replayed {u} upserts, {r} removals in {ms}ms ({records} records, {x} µs/record)`。读数：探针（真索引 750,078 条、三窗口各自 11 upserts + 1 removal）`delta replayed 33 upserts, 3 removals in 9ms (36 records, 260.0 µs/record)` —— 36 条时每条约 260 µs 里含「读文件 + 解析段」的固定开销，按条数摊销只在大 delta 上才准，这正是上限要按 4,230 条那次的 17 µs/条来定的原因 |
| AO3 | delta 对不上基准档时只被忽略、文件留在盘上：每次启动都重读一遍再拒一次，一次能留整份索引大小的字节（不匹配只来自跨版本升级、损坏，或基准档被别处重写） | 已完成 | 1.46.0 | 出口：判定不可用且文件在场时删除并留日志；用例断言文件消失、条目数仍等于基准档；能用的 delta 仍然保留。结论：`replay_delta` 现在包一层 —— `replay_segments` 返回 `None`、`base_mark` 有值（基准档已载入才有资格判）且文件在场时 `remove_file` 并记 `index: delta did not describe this base, dropped it`；用例 `an_unusable_delta_is_dropped_instead_of_being_re_read_every_start`（翻掉首字节 magic 后重放 `None`、文件消失、条目数仍是 2），既有 `a_delta_replays_into_the_index_a_full_save_writes` 补断言「基准档改写后旧 delta 必须消失」。真机上没有自然现场可观察（整份写会顺手删 delta，能留下的只有崩溃在两步之间），所以这一项的证据是用例：改前不删文件，该断言必红 |：真机一个窗口记下 4,033 upserts + 197 removals（4,230 条），启动重放就多花 70–100 ms，官方产物 `-Check` 三跑全红（382 / 353 / 376 ms，上限 317.4） | 已完成 | 1.45.0 | 出口：同索引同机器，delta 在 353–382 ms、delta 不在 284 ms 两条对照都得记；上限落地后重放量有明确天花板，超限的窗口改整份写回并把原因写进日志；`-Check` 三跑回到上限内。结论：`KDLT` 头提到 v3 并带 `records u64`（头 24 → 32 B，每次追加都重写头把累计数加进去），新增 `DELTA_MAX_RECORDS = 1_500`（按实测 17 µs/条，等于把启动重放压在 ≤ ~25 ms），`write_delta` 的整份写判定从「编码前按段数/字节」改到「编码后按 `records` 累计」；用例 `a_delta_that_would_take_too_long_to_replay_is_folded_into_the_base` 断言第一窗 1,000 条照追加、第二窗凑到 2,000 条必须 `Full`、delta 删除且载入指纹与活索引相等。读数：探针三窗口仍是 1,118 / 2,216 / 3,344 B、每窗 3 ms、重放 `(33, 3)` 与改前逐条一致（即累计记录 12 / 24 / 36）；4,033 条 × 17 µs ≈ 70 ms 就是 353–382 与 284 的差值 |
| — | 自绘提示、拖拽：本产品没有这两个形态（证据见「批 Z · Z2 矩阵」第 10、11 行） | 不做 | — | 无对象，不是漏检 |
| — | 匹配语义改动、20MB 级内存结构（已在 1.32.0 收回，见 AC4）、皮肤差异、单点出包 | 不做 | — | 见本页「明确不做」 |
| AR1 | 快速切换挂到库属性页（`视频 属性`）上：文件对话框判据只要「shell 视图 + 名字框」，而该属性页由 `ExplorerBrowserControl` 承载 `SHELLDLL_DefView`（库位置列表）、只带一个不可编辑的下拉框（优化此库），一个 `Edit` 都没有，旧两标记全中 | 已完成 | 1.48.0 | 出口：判据加第三标记「名字框可编辑」，单测先用夹具复现旧两标记再断言不认（换回旧判据必红）；同一份 `Videos.library-ms` 属性页 1.47.0 挂出、1.48.0 不挂（官方产物 A/B）；真实打开 / 保存 / 浏览文件夹对话框仍挂出（形状夹具 + 活体用例） |
| AS1 | 网络文件夹（UNC）既进不了「最近访问的目录」，手动输入也跳不过去：历史入口 `push_qs_dir` 用「路径里有冒号」当绝对路径，UNC 整类被丢；`resolvePath` 把双分隔符当当前盘根 | 已完成 | 1.49.0 | 出口：`is_absolute_folder` 认盘符根与共享根（裸名字、`\\NAS` 不收）、`same_folder` 归一去重；`resolvePath` UNC 分支原样返回、`upOne` 停共享根、`uncRoot` 落共享根；判据两边回放即红（`left: ["C:\\Work"]`、`C:\NAS\Media` vs `\\NAS\Media`）；活体选择器写入 `\\localhost\C$\Windows` 回读三次一致，见本页「批 AS」 |
| AS2 | 对话框站在网络文件夹里时读不到「当前位置」：`scan_address_text` 用 `t.find(":\\")` 找地址栏里的路径起点，UNC 没有冒号 | 已完成 | 1.50.0（批 AT） | 1.49.0 只修了「判据」没修「路径从哪来」。读数：真实打开对话框站在 `\\localhost\C$\Windows`，地址栏 Toolbar 文本是 `地址: \\localhost\C$\Windows`（本地对照 `地址: C:\Windows`）；`find(":\\")` 不命中 → `dialog_current_folder` 返回 None，回退的 Edit 分支同样只认 `":\"`。后果：该目录不进历史、`..` 与 `\` 没有基点、`recentDirs` 不去重当前目录。出口已拿到：`rooted_from_band` 按根形状取起点（盘符根取字母、共享根取 `\\`/`//`），候选交 `is_absolute_folder` 复判；单测用两份真读数当夹具、换回旧锚点即红；活体用例 `reads_the_location_of_a_live_open_dialog` 站在两种目录里断言位置（旧锚点 `\\localhost\C$\Windows -> None` 红在共享那条，三跑 2.83 / 2.55 / 2.35 s 全绿） |
| AU1 | FTP / 未映射 WebDAV 的 URL 形态（`ftp://host/pub`、`https://host/dav`）既进不了历史也跳不过去 | 挂账 | 待真实用例 | 不是「少一个分支」：URL 没有文件系统路径，`is_dir` 全假，跳转只能靠地址栏导航（不能按路径写入校验），层级得按 URL 段推，属另一类根；本机没有 FTP 服务器，取不到证。复查条件：真的在 FTP / 未映射 WebDAV 上工作，且有可取证环境时再开批 |
| AW1 | 旧式「浏览文件夹」选择器（`SHBrowseForFolderW` + `BIF_EDITBOX`）里写进去的路径会被 shell 自己同步回命名空间树的选中项 | 挂账 | 待真实用例 | 读数：向该选择器的「文件夹:」字段写 `C:\Windows\System32` 一般能留住，写 `\\localhost\C$\Windows` 三跑里两跑回读成 `Tyler Zhang`（树当前选中的用户目录），`get_text` 轮询一个正在枚举共享的 shell 时单跑涨到 84.6 s。1.50.0 只改「站在哪里」的读法，不碰「写进去能不能留住」；复查条件：有应用真的用这种旧式选择器且用户在里面点共享时，再查 shell 是否在 `WM_COMMAND` 之后再写字段，改判据或改成按树选中导航 |
| AX1 | 设置窗口保留 WebView2 自带的浏览器右键菜单（刷新/另存为/打印/查看源），启动器里不处理右键的地方（空白、搜索框）同样会弹；只有收藏卡/窗口项/结果行三处 `onContextMenu` 调了 `preventDefault` 开应用自己的菜单 | 已完成 | 1.51.0（批 AU） | 读数：1.50.0 官方产物用 PostMessage 投 `WM_RBUTTONDOWN/UP` 到 `Chrome_RenderWidgetHostHWND`，设置窗 (320,250) 弹出 259×216 `Chrome_WidgetWin_1`（WebView2 浏览器进程），启动器 (300,220) 同样弹。出口：官方产物复跑同一探针，设置窗 3 点 + 启动器 2 点均无新顶层窗口；应用自身 React 右键菜单不受影响（事件先到 #root 上的 React 监听、后到 window）。见本页「批 AU」 |
| AX2 | WebView2 `ICoreWebView2Settings::SetAreDefaultContextMenusEnabled(false)` 在两窗都回读 false，启动器生效、设置窗仍弹出浏览器菜单（运行时 159.0.4402.78） | 挂账 | 待运行时变更 | 读数见 DT-2846：`ParentWindow()` 与各窗 `WRY_WEBVIEW` 一一对应，+3 s 重设一次（before=false after=false）、页面从 about:blank 导航完仍是弹；根因未定（疑与设置窗由 worker 线程 `build()`、webview 先以 about:blank 存在再导航有关）。页面层已兜底，平台级开关暂不可依赖；复查条件：WebView2 运行时换版且希望连页面外区域也由平台开关关掉时再查 |
| AX3 | 实用工具只有计算器一个：搜索框没有时间戳换算，也没有承载「非算术类工具结果」的行类型与预览样式 | 已完成 | 1.52.0（批 AV） | 显示口径定案：不新增独立工具页，工具结果共用一条通路——搜索框出 `kind:"tool"` 行（时钟图标 + 主值标题 + 「什么换成了什么」副行 + 工具徽标），右侧预览 = hero + `.meta` 字段表（主值 `--fs-title` 等宽），Enter 复制主值、Tab/右键菜单逐字段复制，设置 › 实用工具逐工具一行说明 + 开关（默认开）。落地 `src-tauri/src/tools.rs`、`commands/search.rs::tool_hit`、`Launcher.tsx`、`Settings.tsx`、`launcher.css` `.tool-preview`、前后端五语词条。见本页「批 AV」 |
| AX4 | 编码与哈希：Base64/URL 编解码、文本 MD5/SHA-1/SHA-256、JWT payload 离线解码（文件校验和已有，这一条是文本入口） | 已完成 | 1.53.0（批 AW） | 复用 `tools.rs` 的 `ToolResult`（主值 + 字段表）；`b64`/`b64d`、`url`/`urld`、`md5`/`sha1`/`sha256`/`hash`、`jwt` 前缀触发，统一 `codecEnabled` 开关；实现、输入域与真机读数见本页「批 AW」 |
| AX5 | UUID 生成与随机密码 | 已完成 | 1.54.0（批 AX） | `uuid` 精确触发（大小写不敏感）生成小写 UUID v4；`pw` 默认 20 位、`pw <4–128>` 指定长度（超界/带后缀返回 None），字符集 84 字符且大小写/数字/符号各至少一位；`BCryptGenRandom` 系统加密随机源 + `RandomStream` 256 字节缓冲拒绝采样；`ToolResult.sensitive=true` 走 `clipboard_copy_sensitive` 独立通道，watcher 一次性抑制且 `clipboard.json` 字节不变；`generatorEnabled` 默认开。真机读数见本页「批 AX」 |
| AX6 | CIDR 子网计算（网络地址、广播地址、可用主机数） | 已完成 | 1.55.0（批 AY） | 仅前缀 `cidr `（大小写不敏感，后须空白且参数非空）触发，严格解析 IPv4 点分四段 0–255（拒绝前导零）与 /0–/32；主值复制规范化网络 CIDR，预览列网络地址、广播地址、可用主机数、子网掩码、通配符掩码、可用地址范围、地址总数；/31 按 RFC 3021 两点、/32 单主机；`cidrEnabled` 默认开；同批修设置切换后同一查询结果即时刷新；真机读数见本页「批 AY」 |
| AV1 | 强制前缀 + 很短的值（`ts 0`）时工具行排在模糊匹配到的应用行之后，不在首行 | 已完成 | 1.53.0（批 AW） | 根因：`search.rs::rank_hits` 旧分层 run=0 / app=1 / fav=2 / used=3 / 其他=4，`kind:"tool"` 落最后一层，score 6000 被 app 9000 压住；改为 run=0 / tool=1 / app=2 / fav=3 / used=4 / 其他=5（同层仍按 score 稳定排序）。真机 `ts 0` 首行回到「1970-01-01 08:00:00 / 时间戳」，`urld a%20b%2Bc+` 首行是解码结果；并修掉 `%` 触发命令形状时「Windows 找不到文件 urld」运行建议压过工具行的噪声（`run_row_is_noise`）。见本页「批 AW」 |
| AZ1 | Fluent 2 设置左栏同时出现整行移动指示块与 16px 短竖条；Ant 设置左栏滚动到顶部/底部出现渐变遮罩；设置窗口高度未按各主题左栏完整显示设定 | 已完成 | 1.55.1（批 AZ） | 出口：Fluent 仅保留自己的 3×16 短条并隐藏共享 `.sb-mark`（其余三主题仍显示对齐的 `.sb-mark`）；删除左栏 `mask-image` 与 `railEdge`/`data-edge-*`；四主题设置画布按各自左栏精确取 670/672/938/668，窗口外框 1072×718 / 1080×720 / 928×986 / 1048×716，Material 改 56px 格子 + 2px 间距使 830px 左栏装进 938px 画布；官方 1.55.1 产物四主题实测 `over=0`、末行完整落入、遮罩全为 none。见本页「批 AZ」 |
| BA1 | 从资源管理器里的网络文件夹切回对话框时不会自动跳转；要求检查网络文件夹的全部 Quick Switch 行为 | 已完成 | 1.55.2（批 BA） | 根因：`file_url_to_path` 只认 `file:///` + 盘符，Explorer 对网络共享返回 `file://127.0.0.1/c$/Windows` 与 `file:///C$/Windows`，均变空串，`explorer_folder_for` / `explorer_path` / `push_qs_dir` 拿不到路径；同批补全路径写法归一（后端 `state::folder_key` / `same_folder`、monitor 比较、`window::same_folder`；前端 `sameFolder` / `recentDirs`）、`looks_like_folder_path` 复用 `is_absolute_folder`、`apply_folder` / `navigate_to_folder` 统一反斜杠并覆盖应用文件夹对话框。门禁 19 项全绿 51.1s（`rust-test` 302 通过 / 34 忽略）；真实 Explorer 窗口与真实打开对话框 live 测试通过；官方 1.55.2 build 1039 产物与便携包已交付。见本页「批 BA」 |
本轮更新（2027-01-02，批 BA / 1.55.2）：用户报「从网络文件夹切换回对话框时不会自动跳转」，要求检查网络文件夹的所有 QS 行为；按补丁性质走 patch（1.55.1 → 1.55.2）。**根因**：Explorer 网络文件夹 `LocationURL` 实测 `\\127.0.0.1\C$\Windows` → `file://127.0.0.1/c$/Windows`、`\\localhost\C$\Windows` → `file:///C$/Windows`；`file_url_to_path` 只接受 `file:///` 且第二字符为 `:`，两种都返回空串，导致 `shell_location` 跳过窗口，自动跳转无 record、watcher 与手动记录也拿不到网络目录。**改动**：`file_url_to_path` 支持本地盘、远程主机 UNC、`file:////server/share`、`file://localhost/C:/...` 与 hostless `file:///C$/...` → `\\localhost\C$\...`，处理 `%XX` 并去非根尾斜杠；后端 `state::same_folder` / `folder_key` 折叠正反斜杠、大小写与尾分隔符，`monitor` 的 record 比较和 `window::same_folder` 共用；前端 `pathnav.ts` `sameFolder` / `recentDirs` 同样折叠；`looks_like_folder_path` 复用 `state::is_absolute_folder`（认 `//` UNC）；`apply_folder` / `navigate_to_folder` 在快慢路径之前把 `/` 转 `\`，应用文件夹对话框也写入归一后的 UNC 路径。**核对覆盖**：Explorer 位置读取 / watcher / 自动跳转 / 当前目录地址栏 / 最近目录持久化与去重 / QS 上下文基点 / 输入解析与共享根回退 / 目标写入与跳转 / 手动 Ctrl+G 历史。**判据**：`npm run gate -- --all` 19 项全绿 51.1s（`rust-test` 302 通过 / 34 忽略 20.7s；`rust-clippy` 3.4s）；新增 Rust 单测 `turns_explorer_file_urls_into_local_and_network_paths`、live `reads_a_live_explorers_network_folder` / `moves_a_live_open_dialog_to_a_network_folder_and_back`、`choosing_a_network_folder_writes_it_into_an_app_dialog` 与 `looks_like_folder_path` / `same_folder` / `state` 历史去重 / `pathnav` 斜杠用例；live 实测两种 Explorer 网络路径均解析回 UNC、真实打开对话框在 `C:\Windows` 与 `//localhost/C$/Windows` 之间往返成功。**产物**：`npx tauri build` 官方产物 `kestrel.exe` 11,033,600 B / `--version` 读 `Kestrel 1.55.2` / sha256 `47F4812C…3D9F0B17`，nsis 3,100,353 B / sha256 `CAA53410…872637EB`，msi 4,411,392 B / sha256 `8D23CB0D…EFAE3290`，build 1039；便携包 `Kestrel-1.55.2-portable-win-x64.zip` 4,124,444 B / sha256 `E3C3B454…5B51BC`，内层 exe hash 一致；上传 `https://aka.doubaocdn.com/s/5XVVW8bh67` 后 GET 核验 200 / `application/zip` / 4,124,444 B / sha256 一致。**发版**：代码提交 `9e04dd5` 推上 `main`，轻量 tag `v1.55.2` 单独推；Release `v1.55.2`（`https://github.com/yunyu697/kestrel/releases/tag/v1.55.2`）双资产 `uploaded`，digest/size 与本地一致。**取证边界**：本会话 `GetForegroundWindow` 返回 0（前景窗口被锁定），打包产物的真实焦点切换端到端探针未能完成；自动跳转与对话框往返由库内真实窗口 live 测试覆盖，官方产物核验版本、构建与哈希；探针备份已还原，临时文件已清。详见本页「批 BA」。
本轮更新（2026-12-31，批 AZ / 1.55.1）：用户报 Fluent 2 设置左栏有两条指示线（保留短的）、Ant 左栏滚动到顶/底有渐变遮罩（删掉），并要求按主题把设置窗口高度定成刚好完整显示左侧导航，按实际改动走 patch。**Fluent**：`styles.css` 仅对 `[data-style="fluent"] .sb-mark { display: none }`，保留 Fluent 自有的 `::before` 3×16px 短条，Apple/Material/Ant 仍用共享 `.sb-mark`（高度随行 32/56/32、与选中行对齐）。**遮罩**：删 `settings.css` 的 `.sb-side[data-edge-*]` 四条 `mask-image`，删 `Settings.tsx` 的 `railEdge` 状态 / `railSync` / `ResizeObserver` 与 `data-edge-*` 属性；`e2e/render-shots.mjs` 的 `fadeOk` 改为断言 `mask === "none"`。**高度**：`settings_metrics` 按各主题左栏实测内容取 Apple 670 / Fluent 672 / Ant 668 / Material 938（title+footer+左栏内容），抽出 `settings_window_size` 把 44/48px 阴影边距计入工作区夹取（原先把 canvas 夹到 `avail_h-24` 再加 48 会超出工作区）；Material 62px×14 行 + 4px 间距需 1048px 画布、外框 1096px 超过本机 1032px 工作区，改 Material 3 的 56px 格子与 2px 间距后左栏 830px、画布 938px、外框 986px 可完整显示。**判据**：全量门禁 19 项全绿 224.6s（`rust-test` 300 通过 / 32 忽略 142.1s；`rust-clippy` 47.7s）；新增 Rust 用例 `window_size_clamps_the_padded_outer_rect`，更新 `every_style_gets_a_canvas_its_rail_fits`；`test-styles` 断言 Fluent 只隐 `.sb-mark`、保留 3×16 `::before`、无 `mask-image`/`railEdge`/`data-edge`、Material 56/2/2 规格。**真机**：官方 1.55.1 产物 build 1037（工作区 1920×1032）逐主题切卡实测：Apple 1072×718 画布 670、左栏 574/574，Fluent 1080×720 画布 672、574/574 且 `.sb-mark` display none + `::before` 3px×16px，Material 928×986 画布 938、左栏 830/830（行高 56），Ant 1048×716 画布 668、572/572；四主题 `over=0`、末行完整落入左栏、`mask=none`、无 `data-edge-*`，Apple/Ant/Material 的 `.sb-mark` 均 block/opacity 1 且与选中行对齐。**发版**：代码提交 `90312c6` 推上 `main`，轻量 tag `v1.55.1` 单独推；Release `v1.55.1`（`https://github.com/yunyu697/kestrel/releases/tag/v1.55.1`）双资产 `uploaded`：nsis 3,098,860 B / sha256 `B426363C…E263BE3`，msi 4,333,568 B / sha256 `49CA56F2…BFC1EF5`；官方 `kestrel.exe` 11,031,040 B / `--version` 读 `Kestrel 1.55.1` / sha256 `AC480415…E10EE1`；便携包 `Kestrel-1.55.1-portable-win-x64.zip` 3,984,698 B（build 1037，sha256 `F1A7200F…AF309E1`，内层 exe sha 一致）上传 `https://aka.doubaocdn.com/s/PvjHbFrE8X` 后 GET 核验 200 / `application/zip` / 字节与 sha 一致；探针设置与日志备份已还原，临时文件已清。详见本页「批 AZ」。
本轮更新（2026-12-31，批 AY / 1.55.0）：用户「继续」推进 AX6（CIDR 子网计算）。**实现**：`tools.rs` 新增 `parse_ipv4`（严格点分四段 0–255，拒绝前导零/符号/空段）与 `cidr_tool`；仅 `cidr ` 前缀（`keyword_arg` 要求后接空白且参数非空，大小写不敏感）触发，输入 `a.b.c.d/prefix`（prefix 0–32），按 u32 位运算输出规范化网络 CIDR 为主值，预览 7 字段：网络地址、广播地址、可用主机数、子网掩码、通配符掩码、可用地址范围、地址总数；/31 按 RFC 3021 给 2 个可用地址、/32 单主机给 1，/0 以 u64 计算不溢出；`ToolResult.sensitive=false`、glyph `server`、徽标 `CIDR`。**接入**：`evaluate_with` 增第 6 个参数 `cidr_enabled`；`model.rs` 新增 `cidr_enabled`（默认 true）；`search.rs` 传 `settings.cidr_enabled`；设置 › 实用工具新增「CIDR 子网计算」行；`types.ts`、`settings.ci.json`、后端五语 + 前端四语、`releases.ts` 1.55.0、README 同步。**同批修复**：官方产物探针发现设置切换后启动器停在原查询不重搜（`settings://changed` 原先只 `setSettings`/`applyTheme`），在 `Launcher.tsx` 的监听里对 `queryRef.current` 重跑 `runSearch`，关闭 `cidrEnabled` 后同一 `cidr ...` 立即无工具行，其他工具如 `ts 0` 不受影响。**判据**：全量门禁 19 项全绿 142.8 s（`rust-test` 299 通过 / 32 忽略 68.4 s，新增 `tools::tests` 3 条；`rust-clippy` 45.5 s）。**真机**：官方 1.55.0 产物 WebView2 CDP 探针全过——标准 /24 与 /31、/32、/0、大小写与前后空白、非法输入不触发、Enter 复制 `192.168.1.0/24`、Tab 动作菜单 8 项并逐字段复制广播地址 `192.168.1.255`、设置行与 `cidrEnabled` 落盘关闭/重开即时生效。**发版**：代码提交 `d2190c7`、轻量 tag `v1.55.0`、Release `v1.55.0` 双资产 `uploaded`（3,097,008 B / 4,333,568 B），便携包 3,984,770 B（build 1036，sha256 `0C99F90B…30781D`）；探针备份与临时文件已还原/清理。详见本页「批 AY」。
本轮更新（2026-12-31，批 AX / 1.54.0）：用户「继续」推进 AX5（UUID 生成与随机密码），同轮确认 GPUI 不引入、继续 Tauri + React。**实现**：`tools.rs` 新增 `Generator`（`uuid` 精确触发，大小写不敏感，生成小写 UUID v4；`pw` 默认 20 位，`pw <长度>` 仅接受 4–128 纯数字，字符集 84 字符且大小写/数字/符号各至少一位再 Fisher-Yates 洗牌）；随机源 `os_random` 调 `windows::Win32::Security::Cryptography::BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`，失败返回 None 不降级用户态 PRNG；`RandomStream` 256 B 缓冲 + 拒绝采样去偏。`ToolResult` 新增 `pub sensitive: bool`（旧工具全补 false），`share`/`tool_hit` 把 `sensitive` 写进 `meta`；`evaluate_with` 增第 5 个参数 `generator_enabled`，三类工具各受独立开关门控。**敏感通道**：`clipboard.rs` 增 `SUPPRESS_ONCE` 与 `copy_sensitive`（持锁 `set_text` 并 arm 同一文本），轮询线程持锁读剪贴板并一次性消费抑制槽；命中只更新 `last_text` 不 `push_text`；`commands::settings::clipboard_copy_sensitive` 只写系统剪贴板、不写历史与日志；前端 `copyToolValue` 按 `hit.meta.sensitive` 分流，Enter/双击/主按钮/Tab 动作菜单与逐字段复制全部受控。**开关**：`generatorEnabled` 默认 true，设置 › 实用工具新增「UUID 与随机密码」行。**判据**：门禁 19 项全绿 102.6 s（`rust-test` 296 通过 / 32 忽略，新增 `tools::tests` 2 条、`clipboard::tests` 1 条、`search::tests` 1 条；`rust-clippy` 65.7 s）。**真机**：官方 1.54.0 产物 WebView2 CDP 探针全过——`uuid`/`UUID` 显示与预览字段、`pw`/`pw 4`/`pw 128` 边界与四类字符、`pw 3`/`pw 129`/`pw 16x`/`pwx` 不触发、Enter/主按钮/动作菜单逐字段复制、敏感复制后 `clipboard.json` 字节不变且 `qs.log` 无生成值、`b64 hello` 普通复制仍进历史、开关关闭后 `pw`/`uuid` 无工具行而 `ts 0` 仍在、重开恢复。**发版**：代码提交 `9140eeb`、轻量 tag `v1.54.0`、Release `v1.54.0` 双资产 `uploaded`（3,094,487 B / 4,333,568 B），便携包 3,980,352 B（sha256 `BD8569F2…F81EE`）；探针备份、临时脚本与便携 staging 已还原/清理。详见本页「批 AX」。
本轮更新（2026-12-31，批 AW / 1.53.0）：用户「继续」推进上一批留下的 AX4 + AV1。**编码与哈希**（`tools.rs::codec`，四个工具共用一套 `ToolResult` 与开关 `codecEnabled`）：Base64 编/解码、URL 编/解码、文本 MD5/SHA-1/SHA-256（`hash` 默认 SHA-256）、JWT 离线解码（Header/Payload/算法/过期时间，不验签名）；前缀后必须有空白，`b64` 裸词与 `md5x hello` 不触发，前缀切分用 `str::get(..len)` 防多字节 panic。**AV1 根因**：`rank_hits` 把 tool 放在最后一层，改为 run=0 / tool=1 / app=2 / fav=3 / used=4 / 其他=5；真机 `ts 0` 首行回到工具行。**真机探针发现并修掉两处**：① `i18n.rs` 的 `tool.codec.hash_detail` 占位符写成 `{alg}`，而 `with_v` 只替换 `{v}`，三档哈希副行原样显示「文本 → {alg} 摘要」——改成 `{v}` 并给单测补 detail 断言；② `urld a%20b%2Bc+` 因 `%` 被判成 command_shaped，首行出现「Windows 找不到文件“urld”」运行建议——新增 `run_row_is_noise`，已有工具答案时隐藏未解析的运行建议（已解析程序仍保留）。**判据**：门禁 19 项全绿 604.0 s（`rust-test` 430.7 s，292 通过 / 32 忽略；`rust-clippy` 144.3 s）；`tools::tests` 12 条、`search::tests` 新增 `an_inline_tool_hides_an_unresolved_run_suggestion`。**真机**：官方 1.53.0 产物 WebView2 CDP 探针逐项通过（Base64/URL/哈希/JWT 的显示与预览字段、开关关闭后 `b64 hello` 无工具行而 `ts 0` 仍在、重开恢复、`showPreview` 还原 false）。**发版**：代码提交 `599ea10`、tag `v1.53.0`、Release 双资产 `uploaded`（3,086,587 B / 4,321,280 B），便携包 3,970,735 B（sha256 `DE1E3C9A…7D5E`）。详见本页「批 AW」。
本轮更新（2026-12-31，批 AV / 1.52.0）：用户要求扩展实用工具，并特别要求「考虑工具以什么方式来显示」。**显示口径**：不新增独立工具页，沿用搜索框一条通路——① 输入即出 `kind:"tool"` 行（时钟图标、标题=主值、副行=「什么换成了什么」、徽标=工具名），② 右侧预览沿用 command/web 的 hero + `.meta` 字段表（主值 `--fs-title` 等宽），③ Enter 复制主值（沿用「已复制结果到剪贴板」，`closeAfterOpen` 照旧隐藏），④ Tab/右键菜单逐字段复制。**本批只落时间戳一个工具**（逐项收口，AX4–AX6 进总表）。**输入域**：裸 10 位（秒）/13 位（毫秒）纯数字，或 `2026-12-31 10:00[:00]`、`2026/12/31 10:00`、`2026-12-31`、RFC 3339；强制前缀 `ts ` / `时间戳 ` / `timestamp `。**避让**：时间戳分支排在计算器之前（`2026-12-31` 在计算器里会被读成 2026−12−31），非 10/13 位纯数字、带空格或后缀的类日期串仍交给普通搜索；独立开关 `timestampEnabled`（默认开），设置 › 实用工具新增一行「时间戳转换」+ 开关。**判据**：门禁 19 项全绿（`rust-test` 284 通过 / 32 忽略，含 `tools::tests` 6 条、`search::tests` 1 条；`tools.rs` 的断言先红过两次：字段 0 各语言同为 `UTC`、布尔断言写成 `assert_eq!`）。官方产物探针与发版链见本页「批 AV」。
本轮更新（2026-12-31，批 AU / 1.51.0）：用户报「设置界面还保留了浏览器自带的右键菜单」。**根因**：`src` 与 `src-tauri/src` 里只有启动器三处 `onContextMenu` 调了 `preventDefault` 开应用菜单，`Settings.tsx` 没有任何 contextmenu 处理；tauri 2.12.5 的 builder 不暴露 WebView2 的 `AreDefaultContextMenusEnabled` 开关（wry 0.57.1 默认 true）。**先按平台开关做**：经 `with_webview` + `webview2-com` 调 `SetAreDefaultContextMenusEnabled(false)`，两窗回读都是 false、启动器 5 个点位都不再弹，**设置窗照弹**（259×216、owner 为「Kestrel 设置」、+3 s 重设一次仍弹、`ParentWindow()` 与设置窗 `WRY_WEBVIEW` 一致）—— 回读不能当生效证据，这段代码与直依赖已回退，读数记 DT-2846、根因记 AX2 挂账。**落地**：`src/launcher/main.tsx` 与 `src/settings/main.tsx` 顶部各挂 `window.addEventListener("contextmenu", (e) => e.preventDefault())`；React 的 `onContextMenu` 在同一个事件里先开菜单（事件从 #root 冒到 window 才到这条），重复 `preventDefault` 无副作用，应用自己的右键菜单不受影响，输入的键盘编辑快捷键不走这个菜单。**判据（官方产物活体探针，锁屏下 PostMessage）**：1.50.0 两份红读数（设置窗、启动器各弹一个 `Chrome_WidgetWin_1`）；1.51.0 设置窗 (330,156)/(220,234)/(330,60) 三点、启动器 (300,220)/(330,167) 两点全部「no new top-level window」（WT-788 记探针手法）。门禁 19 项全绿 90.2 s（`rust-test` 49.1 s，277 通过 / 32 忽略）。
本轮更新（2026-12-31，批 AT / 1.50.0）：修的是「对话框站在网络文件夹里，目录框不知道你在哪」。**读数两份对照**：真实打开对话框里，本地目录的地址栏文本是 `地址: C:\Windows`，网络目录是 `地址: \\localhost\C$\Windows` —— UNC 整条路径**没有冒号**，而 `scan_address_text` 正是拿 `t.find(":\\")` 定位起点，于是共享目录恒返回 None；回退的 Edit 分支同样只认 `":\"`。**改法**：新增 `rooted_from_band`，改成按「根的形状」找起点（盘符根 `字母 + ':' + 分隔符`，起点取字母而不是冒号；共享根 `\\` / `//`），取更靠前者，候选再交 `state::is_absolute_folder` 复判（该函数升 `pub(crate)`，让「什么算绝对位置」只有一处规则）。**判据先红过**：单测用两份真读数当夹具，把锚点换回旧写法即红；新增活体用例 `reads_the_location_of_a_live_open_dialog`，用 `GetOpenFileNameW` 分别站在 `C:\Windows` 与 `\\localhost\C$\Windows` 里断言 `dialog_current_folder`，旧锚点下打印 `\\localhost\C$\Windows -> None` 并红在共享那条，新判据下 `Some("C:\\Windows")` / `Some("\\\\localhost\\C$\\Windows")`，连跑三次 2.83 / 2.55 / 2.35 s 全绿。**顺带拆掉一个假绿**：既有活体用例里「把共享写进旧式浏览文件夹选择器再读回」本轮开始三跑两红（回读成 `Tyler Zhang`），读数是选择器自己把「文件夹:」字段同步回树的选中项，轮询一个正在枚举共享的 shell 会让单跑涨到 84.6 s —— 该字段不可断言，改成只断言写入动作成立并印出两次回读，这件事记为 AW1 挂账、不在本批扩面。**环境读数**：agent 的 PATH 上没有 `cargo`、`git`，也没有 `C:\Windows\System32`；补回 System32 后 `cargo test --lib` 277 通过 / 32 忽略（32 = 既有 31 + 本批新用例）。AS2 完成，AU1 与 AW1 挂账，待做项回到 0。

修的是用户报的「网络文件夹无法在最近目录列表中显示，也无法跳转」。**记录侧**：`push_qs_dir` 第一行 `if dir.is_empty() || !dir.contains(':') { return; }` —— UNC 路径里没有冒号，所以每一次在共享目录里开对话框、每一次在资源管理器里看网络目录，条目都在进历史之前被丢掉，`qsdirs.json` 里也没有。守卫本意是「只收绝对路径」，拿冒号代表绝对路径把整类合法写法判掉了。改成 `is_absolute_folder`（盘符根 + `\\server\share` 且 server/share 都非空的共享根；裸名字与光秃秃的 `\\NAS` 不收），去重从 `eq_ignore_ascii_case` 换成 `same_folder`（忽略大小写与结尾分隔符，盘符根保留 `C:\`），容量仍 12。**跳转侧**：`resolvePath` 把「以分隔符开头」一律接当前盘根，`\\NAS\Media` 拼成 `C:\NAS\Media`；`upOne` 还能爬到裸机器名。改成双分隔符前缀原样返回（`//server/share` 归一成反斜杠写法）、`upOne` 停共享根、新增 `uncRoot()` 让共享里的 `\sub` 落共享根。跳转机器本身没有路径形状过滤（`quick_switch_apply` → `apply_folder` → 地址栏写入），所以不设第二处改动。**判据两边先红过**：守卫换回 `!dir.contains(':')` 即红（`left: ["C:\\Work"]`）；UNC 分支短路即红（`C:\NAS\Media` vs `\\NAS\Media`）；活体用例 `recognises_a_live_shell_folder_picker` 追加「向真实 shell 选择器写入 `\\localhost\C$\Windows` 再读回」，连跑三次 0.57 / 0.48 / 0.46 s 一致 —— 第一次一次读回偶发红，真实 shell 写入后会重排一次字段，读回改成 40 × 50 ms 轮询才稳。**读数**：门禁 19 项全绿 249.5 s（`rust-test` 72.8 s，276 通过 / 31 忽略，比 1.48.0 多一条；`rust-clippy` 147.5 s）；官方 CLI 出包 nsis 2.92 MiB（3,063,920 B）/ msi 4.44 MiB（4,657,152 B）；Release `v1.49.0` 双资产到位、便携包 `Kestrel-1.49.0-portable-win-x64.zip` 3,939,790 B（内层 exe sha256 与官方产物一致）。**机侧浮窗图这一轮没拿到**：桌面锁屏时 `IsWindowVisible` 恒 0，`GetOpenFileNameW` 宿主的对话框没挂上 QS，整屏截图只拍到锁屏画面，结论由上面两条程序化判据承担，解锁后补一张浮窗里带网络目录的整屏图。另记两笔：`make-portable.py` 写死 `src-tauri\target\release`（AP1 挂账）这次照旧要先拷再删；`rd` 在 pwsh 里是 `Remove-Item` 的别名，删目录要用 `cmd /c rd /s /q`。

本轮更新（2026-12-27，批 AO / 1.46.0）：这一批没有往索引里加一个字节，改的是「自己怎么量自己」。**判据先按条数归一（AO1）**：`indexReadyMs` 的上限 = 基线 × 1.15 × 本次条数/基线条数（基线新增 `entries = 750677`），量具多给一个 `indexLoadMsPerK`（每千条装载毫秒，本机 0.3）并印进「索引就绪」那行；`mainPrivMB` 单独给 25% 带宽，因为同一版 1.45.0 在同一份索引（结构 76.1 MB）上八次启动读到 **163.4 / 163.6 / 163.5 / 173.6 / 176.0 / 178.1 / 186.1 / 199.3 MB**，15% 的 23.5 MB 比这条带子还窄，而 1.45.0 那条基线 156.6 只是这堆读数里最低的两跑。**重放开始自我记账（AO2）**：`replay_delta` 拆成外壳 + `replay_segments`，日志变成 `index: delta replayed 33 upserts, 3 removals in 9ms (36 records, 260.0 µs/record)`（探针、真索引 750,078 条、三窗口 1,186 / 2,331 / 3,441 B、指纹三方 `a02e1e0181faa1b9`）；36 条时 260 µs/条里含固定开销，摊销只在大 delta 上准，所以上限仍按 AN4 那次 4,230 条的 17 µs/条定。**对不上就别留着（AO3）**：`replay_segments` 返回 `None`、基准档已载入且文件在场时删掉 delta 并记 `index: delta did not describe this base, dropped it` —— 以前每次启动都重读一遍再拒一次，一次能留整份索引大小的字节。**取证**：门禁 19 项全绿 1251.4 s（`cargo test --lib` 269 通过 31 忽略，含新增丢弃用例）；官方 CLI 出包 nsis 2.92 MiB / msi 4.44 MiB；新基线首跑全绿（索引就绪 302 / 上限 350.8、条数 749,072/750,677 ×0.998、主进程 186.7 / 上限 231.6、合计私有 325.2 / 上限 372.5，第二跑 183.1 / 322.4），把基线条数临时改成 600,000 那跑上限变 **437.9（×1.248）** 仍绿 —— 折算分支确实会动上限；注入腿 `KESTREL_SERIAL_SHARE=1` **673 ms / exit 1** 仍真红。AO3 在这台机器上没有自然现场（整份写会顺手删 delta），证据是用例：改前不删文件、断言必红。
本轮更新（2026-12-27，批 AN / 1.45.0）：1.44.0 的 delta 每一窗都把「盘上旧 delta ∪ 本窗口」整份重编码，代价随累计并集增长，到 4,000 条就从 KB 跳回 16.6 MB —— 这一批把写回改成**追加段**：每个窗口只写自己这一窗的变化，把旧字节原样拼在后面。**探针三窗口（真索引 698,258 条、每窗改 11 删 1）：1,118 / 2,216 / 3,344 B、每窗 3 ms**，累计就是各窗口之和，整份写仍是 16,587,411 B / 339 ms；重放 8 ms，活索引 / 基准+delta / 整份另存三条路径指纹同为 `9ba8bce2138dcfaa`。格式 `KDLT` 提到 v3（头 32 B = magic + version + `base_len` + `base_count` + `records`，其后每段 `upserts_len | removals_len | 两段 deflate`，头每次重写以累加 `records`），旧 v1 delta 版本不符自动作废（当缓存，不影响正确性）；段数 `96`、字节 `1,500,000` 或累计记录 `1,500` 任一超了才整份写。**真机（官方产物，不构造只观察；下面这几段是 AN4 之前那一版的读数，用来证明追加段本身生效）**：v1 旧 delta 17,123 B 被作废 → 清扫抓到 1 个已删目录后第一段 `213 B (0 upserts, 8 removals, 8 paths, 1 segments, 237 B total)`，第二个窗口 `15,219 B (596/5/601 paths, 2 segments, 15,456 B total)`，第三个窗口 `40,070 B (1,611/28/1,639 paths, 3 segments, 55,526 B total)` —— 237 + 15,219 + 40,070 = 55,526 逐段对上，`index.bin` 一个字节没动、mtime 仍是 17:33:17；重启 `delta replayed 2,207 upserts, 41 removals`（596+1,611 = 2,207、8+5+28 = 41），载入 700,113 条 / 266 ms（boot 318 ms）。同一批修掉「删整棵目录只记根路径」：`remove_matching_inner` / `replace_subtree` 现在把真正要删的每条路径都记进 `touched`，重放不再依赖基准档里根目录还在——真机上那 8 条移除就是这条生效的直接证据（改前只会有 1 条），用例 `a_deleted_tree_leaves_no_ghosts_in_the_delta` 从红（`removals 1 ≠ 4`）转绿。顺带补两条护栏：`the_delta_is_compacted_once_it_holds_too_many_segments`（96 段后第 97 窗必须整份写、delta 删除）与 `a_torn_tail_is_dropped_before_the_next_segment`（`delta_layout` 返回可读边界，残尾只丢不续接，截掉 4 B 后重放只剩截断前的改动与最新一段）。**终版（v3，含重放上限）官方产物的真机证据（2026-12-27 23:12 起，不构造只观察）**：启动 `index loaded=Some(8) count=734506 in 262ms (boot 314ms)`，第一窗 `delta appended 25750 B in 5ms (680 upserts, 0 removals, 680 paths, 1 segments, 680 records, 25782 B total)`、`index.bin` mtime 仍是 22:02:15；随后在 `Documents\kestrel-an4` 造 1,600 个文件（2 s），第二窗日志 `delta would describe 2881 records / 1 segments / 25782 B (caps 1500 / 96 / 1500000), writing the whole index`，311 ms 落盘后 `index.bin` 17,442,954 B / 23:22:42、`index.delta` 消失；重启 `count=736919 in 229ms (boot 275ms)` 且日志里没有 `delta replayed`。门禁 19 项全绿（终跑 129.0 s，`cargo test --lib` 269 通过 31 忽略）；官方 CLI 出包 nsis 2.92 MiB / msi 4.44 MiB；`-Check` 两跑全绿（索引就绪 **311 / 308**，主进程 160.3 / 161.2、私有 155.8 / 156.6、合计私有 297.4 / 296.8），注入腿（`KESTREL_SERIAL_SHARE=1`）672 ms / exit 1 仍真红，基线据实改写为 161.2 / 156.6 / 297.4 / 311。
本轮更新（2026-12-27，批 AM / 1.44.0）：静默窗口的写回从「整份重写」改成「只写改动」。**真索引 698,261 条、改 12 条删 1 条：整份 16,587,411 B / 367 ms → 增量 1,118 B / 3 ms**；真机上不构造只观察（官方产物、`Documents` 下建 6 个探针等一个 5 分钟窗口）：写回 `9,888 B / 6 ms`，删掉探针再等一个窗口 `17,123 B / 7 ms`（旧 delta 与本次并集），重启后 `delta replayed 204 upserts, 3 removals`、条目数 698,261 不变。做法是不动 `index.bin` 一个字节（仍 v8 / `KST8`，老档照读、升级不重扫），旁边新增 `index.delta`：`Index` 记 `touched` 路径集合（4,000 条上限，超了或发生 `replace` / `clear` / `rebuild` 就整份写），写 delta 时逐条问 store「这条路径现在还在吗」决定写 upsert 还是 removal，同一路径反复改只留最终状态，与盘上旧 delta 取并集所以始终是「自基准档以来」的全部变化；头里两把锁（基准档字节长度 + 基准档当时的条目数）不符就作废，重放三道校验不过一律当作没有 delta（退化成基准档，不报错、不重扫），重放本身不记 `touched` 否则每次启动都把自己写脏。这一批最贵的一课在锁上：**最初拿「当前 store 条目数」当锁，写 delta 时已有两条删除，3,000 条的基准档对 2,998 的现况，重放直接被拒 —— 单测 0.02 s 就红**，改成 `base_mark`（基准档当时的长度与条目数）才过。门禁 19 项全绿 208.2 s（`cargo test --lib` 264 通过 31 忽略，含新增 delta 往返用例）；官方 CLI 出包 nsis 3,058,068 B / msi 4,653,056 B；官方产物 `-Check` 三跑全绿，索引就绪 **265 / 272 / 276 ms**（1.43.0 是 272 / 280）、主进程 157.0–157.8（1.43.0 159.1–159.7）、私有 172.1–174.1（175.4）、合计私有 310.8–312.4（314.7），基线四项据实收紧到 157.8 / 174.1 / 312.4 / 276；注入腿 `KESTREL_SERIAL_SHARE=1` 617 ms / `exit 1` 仍真红。
本轮更新（2026-12-27，批 AL / 1.43.0）：两件事，一件给量具、一件给文件。**索引文件 22,771,341 → 16,587,411 B（-30%）**：落盘 deflate 级别从 1 提到 6，级别是先量再定的（真索引同机：1 → 21.7 MB / 196 ms、3 → 17.1 / 291、4 → 16.5 / 338、6 → 15.8 / 405、9 → 15.8 / 758，9 只多省 21 KB 却翻倍），多出的 209 ms 编码只落在 `kestrel-index-save` 后台线程的静默写回里，不进启动路径；反过来装载 236 → 221–232、**索引就绪 287 → 272 / 280 ms**，写回读回来 698,261 条指纹一致（`7361ea35672c78b6`），格式仍 v8 / `KST8` 老档照读。**量具从这一版起自带机器体检**：每跑启动前采 CPU% 与磁盘队列，超 30% / 2 就等到闲下来（上限 90 s 并打印等了多久），等到上限仍然忙就把该跑标「仍在忙」，有红项时 `exit 3` 判「不作数」而不是判回退 —— 上一批那笔「迅雷下载 + 并行编译把索引就绪抬到 421–936 ms」从「写在 note 里的提醒」变成机器执行的前置。它不挡「真的慢」：注入腿（`KESTREL_SERIAL_SHARE=1`）614 ms、`exit 1` 仍真红；同一注入腿故意把阈值压到 0% 则 `exit 3`。两项占用如实记：主进程 142.6 / 165.5 → 159.7 / 175.4（两跑 159.1 / 174.2），网页侧私有 149.4 → 139.3，**合计私有 314.9 → 314.7 没动** —— 同一跑里两个进程的分账搬了家，不写成涨。基线四项换成两跑里较差的一跑（159.7 / 175.4 / 314.7 / 280）。
本轮更新（2026-12-27，批 AK8 / 1.42.0）：1.41.0 那笔「常驻私有 +21.5 MB」定性并改掉 —— **常驻私有 190.1 → 165.5 MB**，比 1.40.0 的 168.6 还低 3.1。做法是先给进程内每个阶段装私有内存读数（`mem::trace`，由 `%LOCALAPPDATA%\Kestrel\mem-trace.on` 或 `KESTREL_MEM_TRACE=1` 打开，因为这台机上应用会自重启、环境变量活不过去），再拿 1.40.0 在 detached worktree 里打同样的点做同机对照，最后用进程外采样器（每 2 s 采 `PrivateMemorySize64`、按 `kestrel*` 前缀跟随自重启）确认两态。读数把「装载」这条路走死：1.41 装载后私有反而比 1.40 低 6–7 MB（分段流式装包把装载峰值 373 压到 173），`sweep prepared` 两版都是 +24–27 —— 差异不在装载，在**清扫那份全量目录清单当场在不在**：清扫在场 185.0–185.2 稳定、不在场 156.8–157.7 稳定，两态差 +28；而 1.40 的 168.6 那次采样恰好撞在清单已释放的相位。改法落在清单本身：`reconcile::DirList` 把所有目录路径压进一块 arena、每行 16 B 存 `(offset, len, mtime)`，原来的「精确路径 + 小写副本 + mtime」三份常驻不再有，小写副本改成每 32 个目录现算、`pending` 缓冲跨片复用。读数：清扫在场 190.1 → 165.5（另两跑 165.4 / 165.8），清扫不在场 156.7（改前 156.8），两态差 +28.3 → +8.8；余下 8.8 就是清单本身（arena 4.2 MB + 排序中转的分配器高水位），留着是有意的：一个周期只建一次、跨十次启动复用，不建就得每片重排 4.7 万条。`-Check` 绿（142.6 / 165.5 / 314.9 / 287），基线四项据实改写。顺带记两件：① 同一版源码在迅雷下载与编译并行时索引就绪会读到 421–936 ms，机器一空回到 286–288 —— 三跑中位也拦不住这个量级的抢占，量这一格先看机器忙不忙；② 诊断开关最后只留 `mem-trace` 一个（阶段打点 + 前 90 s 每秒 tick），测量用的 `skip-sweep` 旁路在出包前删掉，不带着「能关掉功能」的后门发货。

本轮更新（2026-12-27，批 AK7 / 1.41.0）：「启动到可搜」**581 → 284 ms**，判据 ≤400 拿到。先出三分读数：`inflate 56–71 / owned parse（每条 5 次 String 分配）129–147 / borrowed serde 37–61 ms` —— 于是「换 zstd」被读数否掉，改走「借用切片」：`RawEntryRef` 零拷贝 + 通用 `push_raw`，进程内 load 419 → 250。之后逐项量、逐项改，八处：① v8 分段只在 worker 里记录文件字节区间，解压、解析、装条目在同一个 rayon 任务里完成，124 MB 展开字节不再成集合、不再跨阶段屏障；② 日志段名 `read / inflate / share` 改口成 `read / meta / pack`，量具正则与 JSON 键同步；③ 路径哈希随装条目一起算（路径本来在手上），map 28 ↓、share 同量 ↑，单项净收益为零，为第 ⑤ 步铺路；④ 手写只认本版写出的 msgpack 形态的快读取器（不认识就静默回退 Serde），同批字节 37–61 → 21–30；⑤ 装条目改成流式（边读边写，不落地中间表），144–175 → 115–124；⑥ `flate2` 开 `zlib-rs` 纯 Rust 后端（盘上格式不动），56–71 → 33–40；⑦ 新增 `memmap2`，索引文件优先映射读取，读文件 8 → 0–1 ms、20.6 MB 不再复制进堆；⑧ 首查要用的目录表不再自建一张 4.7 万目录的 `HashMap` 逐条查（700k 次查找 ≈130 ms），直接复用索引里的目录号，只把字节小写一遍：130 → 10 ms —— 今天最后那 100 ms 在这里。读数：官方产物 indexReady 中位 284（另一跑 272）、装载 230 / 装包 98、进程内 load 200、结构账单 73.6 MB 不回退、700,268 条往返逐条相等；`-Check` 绿、注入腿（`KESTREL_SERIAL_SHARE=1`）641 ms 真红。两笔代价如实记：索引文件 20.6 → 22.8 MB（压缩后端换了，格式仍 v8、老档照读、升级不重扫）；常驻私有 168.6 → 190 MB 归因未定（并行与单线程装包两腿同数、mmap 页不进私有、结构账单没涨），按规矩不抬阈值，基线只收紧 indexReady、三个占用值保留 1.40.0 口径当紧箍，登记 AK8 挂账。同一日期此前（批 AK / 1.40.0）：装载拆成五段进账，改法落在「建查询表」上 —— `by_path` 从 `HashMap<u64,u32>`（FNV-64 再被 SipHash 算一遍）换成自建开放寻址表 + rayon 并行算哈希，190 → 36–52 ms；名字尾巴长度头每字段 2 → 1 B（超长名 255 转义），尾表 41.3 → 36.3 MB、路径表 14.9 → 12.0 MB，同索引结构账单 91.9 → 76.4 MB。读数：官方产物「启动到可搜」中位 750 → 581 ms、进程内 load 575 → 419 ms、真索引 700,268 条往返逐条相等，落盘仍 v8 不重扫；`-Check` 绿、注入腿（`KESTREL_SERIAL_SHARE=1`）836 ms 真红。绝对 ≤400 ms 没拿到：拆完证明剩下 250 ms 全在解压，懒解码只是把代价挪到第一次击键，改判 AK7 / 1.41.0（换 zstd 或解码借用切片）。同一日期此前（批 AJ / 1.39.0）：三件尾巴一次收完并出包 —— 片间暂停改按上一片实测进度自适应（`checked<512` 5 s / `<2048` 8 s / 其余 15 s，日志带 `pause=`），真机整圈 102 片 / 71,796 目录 / 13 min 16 s、`pause` 5s×70 · 8s×27 · 15s×5、片时均 1,584 ms / 峰 1,879 ms，按恒定 15 s 推算 28.2 min，**省 53%**；删树续跑补到真机证据（官方产物第一片 `gone=2` → 紧跟落盘 `entries=693753` → 加载器 4 条路径全 `false`，`index.bin` mtime 仍 07:31:20）；并发代价两轮 +54.8% / +15.2%（比值会被基线抖动带跑），无锁对照 6 线程 p95 44.5 ms vs 1 线程 22.1 ms，归因是抢核不是抢锁，线程数不改。原「慢区一圈 ≤3 min」判据被真机推翻（70/102 片落 5 s 档，一圈长度由盘速决定），改判「相对恒定 15 s 省一半以上 + 占空比 ≤25%」。门禁 19 项全绿 186.5 s、官方产物 1.39.0、Release 与便携包双向核验；台账 DT-2506 / DT-2507。据此登记批 AK 初版为「清扫范围收窄」，**同日撤回**（方向错：用户要的是启动速度与资源占用，整圈长度是后台时长），改登记为「启动速度与常驻占用」：AK4 先拆装载 575 ms 再决定懒解码还是并行解压（目标可搜 ≤400 ms）、AK5 条目 56 → 48 B（私有降 ≥6 MB）、AK6 三态读数进基线。同一日期此前（批 AI / 1.38.0）：清扫从「每次启动问全部 6.9 万目录」改成按时间切片（每启动 ≤1.5 s、游标落 sweep.json、两片之间放开索引、余下后台每 15 s 一片续跑），真机同一索引 7 片 / 合计 11.5 s / 最慢 1,597 ms；顺手修掉 probe_mtimes 把「第 i 段」写成尾部切片导致的 6 倍重复 stat 与短清单越界；AH4（USN 日志只取关闭期间真被删的路径）前提实测否掉，记不做（见批 AI 第 1 条）。同一日期此前：1.37.0 批 AH 落地并过机 —— AH1 量到上限（名字正文 15.9 MB；前缀共享省 4.9 MB、字典省 0.8 MB），AH2 按上限记不做；AH3 改成每次启动在后台跑一次只读目录元数据的清扫，真机首次去掉 436 个已删目录（索引 20,165,649 → 20,029,817 B），静置复测 69,110 目录 / 14,968 ms / 0.22 ms·目录、`gone=0`，并用 `reports_what_the_sweep_costs` 做了真值核对（Documents 下在线目录逐条仍在索引）。同日两处自我更正已写进本节：① 1.36.0 判成「7 条鬼条目」的三个目录其实一直在盘上（是更早一轮的探针残留，本轮已删），这条改动的证据改成那 436 个真删目录；② 清扫落盘会把 `index.bin` 的 mtime 顶到当下，等于删一次目录就把 24 小时的新鲜度对账推后一天，改为落盘后复原 mtime（AH5）。清扫不冒充扫描（新增 `sweeping` 标志 + 用例 `a_sweep_does_not_read_as_scanning`）；把后台线程降到最低优先级这条被真机否掉（同一趟 15 s 的清扫 100 s 没收尾），已撤回。AH4 挂下一批：用 USN 日志只取「关闭期间真被删的路径」，判据是启动到清扫收尾 ≤1 s。同日早些：1.36.0 先在真机上过了一遍（官方 CLI 产物 `D:\cargo-target\folio\release\kestrel.exe`，真实索引 684,755 条）—— 冷启装载 `count=684755 in 805ms (boot 860ms)`；运行中新建 6 个探针文件后被 watcher 收下（`209 paths, 3 subtree walks (13 entries)`，save 453 ms，落盘 684,774 条 / 20,166,001 B）；同名文件 `zz-dup-probe.txt` 分放四个目录后查询 4 命中、`in:alpha|beta|gamma|delta` 各 1、反证 `zz-only-beta in:alpha` 为 0 —— AF5「号指错目录 → 静默错结果」在真索引上被证伪；落盘文件 684,774 条「载入 → 另存 → 再载入」逐条相等（1.38 s）；`rd /s /q` 删树后查询 0 命中、条目回落到 684,765；进程私有 153.7 / 工作集 129.8 MB。发现的唯一问题是「删掉的目录还留在索引里」，当时读成 7 条指向已删目录的鬼条目（`kestrel-probe*`）—— 1.37.0 更正：那三个目录其实还在盘上，误判来自把「更早一轮的探针残留」当成了刚删的那棵树；机制问题（关闭期间删除无人过问）成立，连同「整棵树删除只报根事件」一起登记为 AH3 并进批 AH。上一轮（2026-12-26）：1.36.0 批 AG 把剩下的三件并成一批（AF5 + AF8 同批、AF9 搭车，AF7 记不做）——条目里的父目录共享头（16 B × 684,755 ≈ 10.9 MB）换成 u32 目录号指向一张只增不删的目录表，名字尾巴从「每条一个 `Box`」换成一条 arena 加偏移长度；结构账单 105.5 → 91.9 MB（条目 36.6 → 20.9、尾表 40.8 → 41.7），进程侧降得更多（主私有 197.5 → 149.1、合计私有 337.5 → 286.8），因为账单里本来就没算每条的 16 B 共享头与 68 万次小分配。唯一真正可怕的是「号指错目录 → 静默错结果」，靠三条结构约束（只增不删、表与条目同一所有者、读名字必须过 `Store`）加一条全量不变量用例、以及真实索引 684,755 条「载入 → 另存 → 再载入」逐条比对（1.65 s）挡住。AF9：量具从单次取值改成冷启三次取中位（此前 640–830 ms 的抖动比 15% 容差还大，进基线等于掷骰子），`indexReadyMs` 这才第一次进基线（750）。上一轮：1.35.0 批 AF 把 AE5 / AF0…AF4 一次做完 —— `Entry` 的整条路径换成「父目录 `Arc<str>` + 名字」，684,755 条索引的结构账单 188.7 → 105.5 MB（路径字节 88.8 整块消失，换成父目录共享 5.6），主进程私有 273.1 → 197.5、合计私有 411.5 → 337.5；同一批里发现并修掉两处自己踩的坑：载入期「重建共享」单线程要 433 ms（按段并行后 93 ms，索引就绪 686 → 701 仍在抖动内）、条目数组成倍增长多出 20 MB 空槽（改按总数预留）；落盘仍是 v8、升级不重扫磁盘。AF6 顺手改了量具（网页侧只认被测进程树，否则别的 WebView2 应用重启会虚高 ~170 MB）。上一轮：1.33.0 批 AD 把 AD0…AD4 一次做完 —— AD0/AD1 先把网页侧 350 MB 按进程拆开、四条参数各量一遍，结论是可动的只有 GPU 进程那 47 MB 私有；AD2 落成设置 › 外观 ›「低占用模式」（默认关，`--disable-gpu` 走 `additional_browser_args`，重启生效），上机两态 138.3 → 106.5 MB 私有、帧时间无差；AD3 `npm run res` 补网页侧分段；门禁 19 项全绿、官方产物 1.33.0、脚手架三次改（parking_lot 无 `.ok()`、i18n 锚点被替换吞掉、zhTW 重复键）都进了坑台账。随后登记下一批：批 AH / 1.37.0「尾表名字正文再压」——AH1 先量公共前缀与字典编码的上限（正文约 29 MB），AH2 在 ≥10 MB、索引就绪不回退、读取面语义不变三条同时成立时才动。上一轮：1.32.0 批 AC 把 AC0…AC4 一次做完 —— AC1 索引线程前移到 `create_windows` 之前（能搜那一刻从 ≈1600 ms 到 ≈1000 ms）、AC2 `Entry` 128→56 B（主进程常驻 331.1→281.3 MB）、AC3 新增 `npm run res` 与 `docs/perf-res-baseline.json` 并把校验接进 `test:perfbaseline`；门禁全绿（clippy 首红为文档行缩进，已修）、官方产物 1.32.0、上机读数见「批 AC」节，台账 K-267。挂账 AD1（网页进程那一半占用）。

## 批 AH · 1.37.0 删掉的路径不再留在索引里（已完成）

1. **为什么还有这一批**：1.36.0 真机取证时淘汰出两件事。一是名字正文还没量过上限（尾表 41.7 MB 里名字占 15.9 MB，是结构账单里最大的一块）；二是「删掉的目录还留在索引里」——1.36.0 当时把它读成 7 条指向已删目录的鬼条目（后来更正：那三个目录还在盘上），但「关闭期间删除无人过问」这条机制问题是真的。
2. **AH1 · 量到上限**：真索引 684,765 条 / 47,090 目录，名字正文 15.9 MB（24.3 B/条），lower 10.0 / ext 1.7 / 拼音 1.4 MB；同目录公共前缀合计 5.6 MB（8 B/条，16% 的条目与兄弟无公共前缀）；前缀共享后尾表 10.9 MB、省 4.9 MB；字典法 512,607 个不同名、省 0.8 MB。
3. **AH2 · 裁决不做**：两个上限都不到 10 MB 门槛，且前缀共享还要求同目录名字在 arena 里相邻，得在装载路径上加一次重排——付出的是用户能感觉到的那一段，换不回 10 MB。记 `不做`，上限读数写进总表。
4. **AH3 · 根因，以及一处自我更正**：真根因是「删除发生在应用关闭期间」——reconcile 当时只在缓存超过 24 小时才跑，于是每次启动快照都是新的，鬼条目一直没人问；删除事件本身没问题（`remove_paths` 本就整棵丢）。**更正 1.36.0 的取证结论**：当时判定的 7 条 `Documents\kestrel-probe{,2,3}` 并非鬼条目，那三个目录一直在盘上（是更早一轮的探针残留，本轮已删），所以这条改动的证据不是那 7 条，而是清扫在真机上抓出的 436 个真删目录。
5. **AH3 · 做法与真机读数**：启动后在后台跑一次「只读目录元数据」的清扫（父先子后、离线卷跳过、不 `read_dir`、`gone=0` 不落盘）。真机首次（同时在全量构建）`checked=69,524 gone=436 took=231,575ms`；静置复测 `checked=69,110 gone=0 took=14,968ms`（0.22 ms/目录），索引 20,165,649 → 20,029,817 B。
6. **AH3 · 两条被读数否掉/改掉的做法**：① 「每次启动跑完整 reconcile」——真机历史 96–254 s，跑一次四分钟不收尾，已否；② 「清扫落盘顺手刷新缓存年龄」——落盘会把 `index.bin` 的 mtime 顶到现在，而启动那一关拿 mtime 当「缓存多旧」，删一次目录就等于把 24 小时的新鲜度对账推后一天，改为落盘后把 mtime 复原（AH5）。
7. **AH3 · 界面与调度**：清扫要占 `scanning` 做互斥（重建不能跑在它下面），但不能冒充扫描——索引是整的、每条查询都答，报成「核对中」等于在刚打开的启动器页脚挂一条不成立的说明。新增 `sweeping` 标志把两者分开（用例 `a_sweep_does_not_read_as_scanning`）。
8. **AH3 · 一个被读数否掉的「礼貌」做法**：把后台线程降到 `THREAD_PRIORITY_LOWEST` 看着无害，真机上同一趟 15 s 的清扫 **100 s 还没收尾**——最低优先级连 I/O 优先级一起降，慢盘上干脆拿不到磁头。已撤回，两个后台线程按默认优先级跑：便宜才是让路，排到最后不是。这条记在这里，免得下一轮又想「顺手降个优先级」。
9. **AH3 · 真值核对**：清扫不是只删不掉——用 `reports_what_the_sweep_costs` 在真索引上核对，Documents 下 31 个在线目录全在索引里，缺的 3 个是 `.git` / `.incoming` / `.inbox` 点目录，walker 本就跳过。
10. **收口**：新用例 `a_subtree_deleted_while_closed_leaves_no_ghosts` / `the_sweep_drops_ghosts_and_changes_nothing_else` / `a_sweep_does_not_read_as_scanning` / `reports_what_the_sweep_costs`（永久 ignored 量具）；真机上确认鬼条目清零、状态不回退、索引与进程占用不涨。
11. **AH4 · 挂下一批**：现在是「每次启动问全部 6.9 万目录」，换台慢盘或索引变大就是分钟级。正解是 NTFS USN 日志只取「关闭期间真正被删的路径」，判据是启动到清扫收尾 ≤1 s 且不 `read_dir`，日志不可用/非 NTFS 卷回落现清扫。
12. **发版**：`1032e54` / tag `v1.37.0` / Release 498716653（nsis 3,005,823 B、msi 4,497,408 B、便携 zip 3,990,636 B，sha256 `bbbdc5ea…7233a`）；本批两条坑入账 DT-2491、WT-737。
## 批 AI · 1.38.0 启动只买一片，别再替整个盘对账（已完成）

原计划这一批是 AH4「用 USN 日志只取关闭期间真被删的路径」。前提先量，量完不成立，于是这一批改成「清扫按时间预算切片 + 游标续跑」，并把 AH4 记不做。

1. **AI1 · AH4 的前提被三条探针否掉**：卷句柄要 `FILE_READ_DATA` → 普通用户 `ERROR_ACCESS_DENIED (5)`；带 0/`FILE_READ_ATTRIBUTES` 的卷句柄能 `QUERY_USN_JOURNAL`（80 B）但 `READ_USN_JOURNAL` 回 5；从**目录句柄**调 `FSCTL_READ_UNPRIVILEGED_USN_JOURNAL`（`0x000903AB`）能读到（C: 19.6 MB / 321,808 条 / 2,335 ms，增量 1 ms；D: 298.2 MB / 4,885,163 条 / 51 s），但每条 `FileNameLength=0` —— 只有 64 位文件号，非提权无法反查路径，对「只删该删的」没用。保留窗口也不够：C: 32 MB / 4.9 h。**裁决：不做**，理由与读数写进 AH4 行。
2. **AI2 · 换战场：每次启动只买一片**。既然路径拿不到、`stat` 次数就是 O(#目录) 不可消除，唯一杠杆是「每次启动做多少」。`sweep_dirs` 按路径序从游标往后走，预算 1,500 ms 停、把新位置交回去；`None` 表示一圈跑完、下次从头开始。父目录在路径序里天然排在子目录前，所以删掉的树不会因为断点落在后面被跳过（用例 `a_deleted_tree_is_dropped_by_the_slice_that_reaches_it`）。
3. **AI2 · 一圈只排一次序**：`prepare(index)` 把 6.9 万条目录按路径排一次，整圈复用；每片重新 `snapshot + sort` 会白花一笔比它调度的探测还贵的 CPU。
4. **AI2 · 游标落盘与复位**：位置写 `%APPDATA%\com.kestrel.launcher\sweep.json`（`{"after": …}`，`null` = 一圈已走完）。24 小时完整对账跑完、以及任何重建，都会把游标归零 —— 它们刚逐目录看过一遍，接着旧游标走只会重复一段、并且把列表头部整圈跳过。
5. **AI2 · 余下的在后台续跑**：一片走完睡 15 s 再来一片，整圈走完就停。只靠「每次启动一片」在这台机器要约一百次启动才走完一圈，等于永远不走完；把剩下的摊到一次会话里，每次启动付的还是那 1.5 s。
6. **AI2 · 不把每日对账饿死**：切片只在自己那 1.5 s 里占 `scanning`，两片之间放开；`spawn_reconcile` 改成等最多 90 s 的缝隙而不是当场放弃（`claim_index`）—— 一次「因为正好撞上一片而静默跳过」的每日对账，是这里唯一不能有的失败。
7. **AI3 · 顺手修掉一处真 bug**：`probe_mtimes` 里「第 i 段」被写成 `&order[i * chunk..]`，于是 6 个线程各扫一遍剩余全量（真机上等于 6 倍 stat），短清单还会 `range start index … out of range`。新用例一建 201 个目录就把下标越界踩出来了；改成每线程一个窗口 `[i*chunk, (i+1)*chunk)`。1.37.0 的 0.22 ms/目录因此是偏高的读数。
8. **AI3 · 预算的地板不能高过预算**：第一版给每片设了「至少推进 2,048 个目录」，真机上 2,048 个目录要 4–21 s，预算形同虚设（28 片、合计 222 s）。改成「至少一块 = 32 个目录」后同一索引 7 片、合计 11.5 s、最慢 1,597 ms。
9. **AI3 · 真机读数（官方产物，2026-12-27，`KESTREL_INDEX` 指向真实索引 69,100 目录）**：`launch 1 checked=9792 took=1503ms` / `…` / `launch 7 checked=11020 took=1411ms cursor=cycle-done`，整圈 11.5 s、7 片、最慢 1,597 ms；同一天更早那次 222 s 是冷缓存（OneDrive 占位符与回收站目录首次触盘），热态复测 11.5 s —— 同一个索引同一段代码，冷热差 19 倍。
10. **AI3 · 用例**：`a_sweep_slice_stops_at_its_budget_and_says_where`（201 目录：第一片恰好 128、第二片 73、合计等于全量）、`a_finished_cycle_starts_over`（`None` 之后必须从头开始，而不是永远跳过头部）、`a_deleted_tree_is_dropped_by_the_slice_that_reaches_it`；量具 `reports_what_one_sweep_slice_costs`（永久 ignored）。
11. **AI4 · 门禁与发版**：门禁 19 项全绿（51.8 s，clippy 首红为 `#[cfg(test)]` 缺失导致的 dead_code，已按测试专用收口）；官方 CLI 出包；真机日志逐片核对见第 9 条；坑台账 DT-2503（冷热 19 倍把读数当常数）、WT-739（`&order[i*chunk..]` 尾部切片 = 重复全量 + 越界）。

## 批 AN · 1.45.0 写回改成追加段，删目录不再只记根（4 项，已完成）

AM 的 delta 每写一次都要把盘上旧 delta 与本次 `touched` 取并集、整体重编码，代价跟着累计量走，到 4,000 条直接退回整份 16.6 MB 写。这一批把它改成「一个窗口一段、只写自己这一段」，顺手修掉「子树删除只记根路径」的记录不自描述问题。

1. **代价长在哪**：`write_delta` 的旧流程是 `read_delta`（解盘上旧 delta）→ `paths.extend(本窗口 touched)` → 逐条 `store.slot` 解析 → `encode_segment_at(SAVE_LEVEL, …)` 全量重编码 → `tmp` + rename 整份替换。窗口一多，重编码的就是「自基准档以来的全部路径」；真机上一个窗口动 600 条时，第二窗开始就在重复编码第一窗的 600 条。
2. **追加段（v3）**：`KDLT` 头 = magic + version 3 + `base_len` + `base_count` + `records`（32 B）；其后每段 = `upserts_len u64 | removals_len u64 | upserts deflate | removals deflate`。写窗口只解**本窗口** `touched`，把盘上旧段字节原样拼在新段前面，走 `tmp` + rename 原子替换 —— 重编码换成顺序拷贝。头每次都重写，因为里面的 `records` 要随窗口累加。
3. **读取是「解到不能解为止」**：`delta_layout` 只读各段长度、不 inflate 一个字节，返回每段两区间、可读边界与全档 `records`；`replay_delta` 按段顺序「先删后加」，段尾不完整就停在那里。`DELTA_MAX_SEGMENTS = 96` / `DELTA_MAX_BYTES = 1_500_000` / `DELTA_MAX_RECORDS = 1_500`，任一超了整份写并在日志写明原因。
4. **旧 delta 一律作废**：v1 的 delta 版本号不符直接当没有（缓存，不是真值）。真机上 1.44.0 留下的 17,123 B 首次写回即被替换成 `237 B`。
5. **删目录要逐条记**：`remove_matching_inner` 在算完 `doomed` 后先按 slot 取 `view(i).path()`，`replace_subtree` 同理取旧子树的每条路径，落锁释放后 `note_touched`；`note=false`（重放）不记，避免启动把自己写脏。整棵子树超过 4,000 条则 `mark_full()` 整份写，不再靠重放时的子树展开兜底。
6. **两条护栏都有用例**：段数上限（96 段后第 97 窗必须 `Full` 且 delta 删除、载入指纹与活索引相等）、残尾（`delta_layout` 返回可读边界，截掉 4 B 后残段丢弃、新段接在最后一个完整段之后）。
7. **读数**：探针三窗口 1,118 / 2,216 / 3,344 B、每窗 3 ms、重放 8 ms、三方指纹 `9ba8bce2138dcfaa`；真机三段 237 + 15,219 + 40,070 = 55,526 B、重启重放 2,207 / 41、`index.bin` 未动。
8. **重放也要有预算（AN4）**：这三段真机证据当场暴露了追加段的另一半代价 —— 重启时要把 delta 里所有记录重放一遍，实测 **17 µs/条**；这台机上累计到 4,230 条（4,033 upserts + 197 removals）就让 `-Check` 三跑全红（382 / 353 / 376，上限 317.4），删掉 delta 再量同一索引只有 284 ms。段数与字节都拦不住它（4,033 条压完才 40 KB）。于是头提到 v3 并记 `records`，上限 `1_500` 条，超了下一窗直接整份写回 —— 拿一次 340 ms 的整份写换此后每次启动都少 70 ms，并且这个开销从此有天花板。
9. **坑**：① `split_path` 对「盘根下的路径」会切成 `("C:","gone")`，与存储的 `dir="C:\"` 对不上，`remove_matching` 返回 0 —— 用例里先写成 `C:\gone` 就是这个假红，改 `C:\keep\gone` 才有意义（台账 DT-2588）；② 追加式文件必须显式处理残尾，否则一次半写会让其后所有段都读不出来；③ 缓存的「贵不贵」不能只看落盘字节：真正付费的是下次启动的解码条数，按字节设上限的护栏对这个成本是瞎的（台账 DT-2589）。



AL2 把压缩级别提到 6 换回 6.2 MB 体积，代价是每个静默窗口的写回变成 16,587,411 B / 367 ms 编码。而那一个窗口通常只动几十条 —— 这一批把写回改成「只写改动」。

1. **先看清代价落在哪**：`kestrel-index-save` 线程每 `SAVE_QUIET`（300 s）醒来一次，只要 `dirty` 就整份重写：真索引 698,261 条、level 6 编码 367–405 ms、写盘 16.6 MB。探针 `reports_what_a_delta_costs`（`#[ignore]`、`--release`、读 `KESTREL_INDEX`）在同一份真索引上改 12 条删 1 条：整份写回 **16,587,411 B / 367 ms**，增量 **1,118 B / 3 ms**。
2. **不改 `index.bin` 一个字节**：底档仍是 v8 / `KST8`（老档照读、升级不重扫），变化写在旁挂的 `index.delta`。这是这一批的硬约束 —— 改格式等于强制所有人重扫磁盘。
3. **变化只记路径**：`Index` 新增 `touched: Mutex<Touched>`（`paths: HashSet<String>` + `full: bool`），`upsert` / `remove_matching` / `replace_subtree` 记路径，`replace` 与 `clear` 末尾 `mark_full()`，`rebuild` 完成同样整份写；路径集合超过 `DELTA_MAX_PATHS = 4_000` 就 `full = true` 并清空集合。
4. **写 delta 是逐条问 store**：写之前先与盘上已有 delta 合并（`read_delta` 解出旧记录的路径集合，与本次 `touched` 取并集），所以 delta 始终描述「自基准档以来」的全部变化、同一路径反复改只留最终状态；合并后超过 4,000 条就返回 `Ok(None)` 退化成整份写。每条路径问一次 store：还在就写它当前的 `EntryView`（与 v8 段同形），不在就写一条移除。
5. **锁要锁「基准档」，不是锁「现在」**：`base_mark: Mutex<Option<(u64, u64)>>` 存基准档的字节长度 + **当时的条目数**，由 `load()` 成功末尾与 `persist` 整份写之后设置；delta 头里存的就是这两个值。**最初写成「用当前 store 条目数当锁」，单测 0.02 s 就红** —— 写 delta 时已有两条删除，count 2998 与基准档 3000 对不上，重放被拒。
6. **`persist()` 三种出口**：`Nothing`（`touched` 空，不动文件）/ `Delta { bytes, upserts, removals }` / `Full { bytes }`（整份写后 `set_base_mark` 并删 delta）。盘上格式 `KDLT` + 版本 + 两个锁值 + 两段长度（头 40 B），upserts 与 removals 各自 deflate 的 MessagePack，写入走 `index.delta.tmp` + rename 原子替换。
7. **重放三道校验**：magic 与版本、`base_len` 与盘上文件长度、`base_count` 与载入条目数，任一不符就当作没有 delta（退化成基准档，不报错、不重扫）。重放先 `remove_matching_inner(..., false)` 再逐条 `upsert_inner(..., false)`，**不动 `touched`** —— 否则每次启动都会把刚补回的路径又标脏。
8. **调用点全部收口到 `persist`**：save 线程、`WatcherHandle::flush`、清扫后写、重建完成写、目录核对完写、旧版本重存六处；`clear_index` 同时删 `index.bin` 与 `index.delta`。
9. **watcher 别把自己的写当变化**：`is_own_index_file()` 在原有 `is_own_index_path` 之上再排除 `index.delta` 与 `index.delta.tmp` —— 否则写 delta 本身触发 Modify → 下个窗口又写一遍。
10. **读数**：探针 1,118 B / 3 ms（`upserts: 11, removals: 1`）；重放 8 ms（基准档载入 199 ms）；三条载入路径（活索引 / 基准+delta / 整份另存再载）条目数都是 698,260、指纹同为 `785f4abe34f29112`。单测 `a_delta_replays_into_the_index_a_full_save_writes`（3,000 条：整份 → 改 3 删 2 → delta `bytes < 4096` → 重放 `(3,2)` → 三方指纹相等 → 重写基准档后重放必须返回 `None` 且条目数不变）。**真机（官方产物）**：`Documents` 下建 6 个探针文件、等一个静默窗口 → `delta wrote 9,888 B in 6 ms (415 upserts, 3 removals, 418 paths)`（条数远多于 6 个探针：同一窗口里别的程序也在写盘，`touched` 记的本就是「这五分钟真的动过哪些」）；删掉探针再等一个窗口 → `17,123 B in 7 ms (564 upserts, 189 removals, 753 paths)`（与旧 delta 取并集，条数继续累加，4,000 条转整份写回）；重启 → `delta replayed 204 upserts, 3 removals`，条目数 698,261 不变。
11. **门禁与发版**：门禁 19 项全绿 208.2 s（`cargo test --lib` 264 通过 31 忽略，含新增 delta 往返）；官方 CLI 出包 nsis 3,058,068 B / msi 4,653,056 B；官方产物 `-Check` 三跑全绿（索引就绪 265 / 272 / 276 ms、主进程 157.0–157.8、私有 172.1–174.1、合计私有 310.8–312.4，基线据实收紧到 157.8 / 174.1 / 312.4 / 276）；注入腿 `KESTREL_SERIAL_SHARE=1` 617 ms / `exit 1` 仍真红。
12. **两条坑**：`DT-2563`（delta 的有效性锁写成「当前条目数」而不是「基准档条目数」，单测 0.02 s 就红）、`WT-749`（`RawEntryRef` 只有同寿命反序列化，`decode_segment` 借不出 `Vec<RawEntryRef>`，delta 段一律解成 owned，否则报「not general enough」）。

## 批 AO · 1.46.0 判据按条数折算，作废的增量就地删掉（3 项，已完成）

1. **判据跟着量走，不跟着数走（AO1）**：`-Check` 的 `indexReadyMs` 一直拿绝对毫秒比基线，可索引本来就会随这台机器的文件增长长大（1.45.0 那版 698,261 → 736,895 条、+5.5%，同机索引就绪 276 → 311，用户什么都没感觉到却「红」）。现在基线带 `entries`，上限 = 基线 × 1.15 × **本次条数 / 基线条数**；量具顺带多给一个派生读数 `indexLoadMsPerK`（每千条装载毫秒），印在「索引就绪」那一行。
2. **私有字节那一格本来就不该用 15% 判（AO1 续）**：同一版 1.45.0、同一份索引（结构 76.1 MB）在 `qs.log` 里八次启动读到 163.4 / 163.6 / 163.5 / 173.6 / 176.0 / 178.1 / 186.1 / 199.3 MB —— 15% = 23.5 MB 比这条带子还窄，基线 156.6 只是这堆读数里最低的两跑，1.46.0 的 185.3 / 181.4 落在带子里，不是本批改出来的（`index: cost` 结构 76.1 → 77.2 MB 只是索引长到 750,677 条）。所以基线新增 `tolerances { mainPrivMB: 0.25 }`，其余三格仍是 15%。
3. **重放要能自我记账（AO2）**：`DELTA_MAX_RECORDS = 1,500` 是拿一次「17 µs/条」的口算定的，之后每次要核这个上限都得重新构造现场。现在每一条 `delta replayed` 都带毫秒、记录数与 µs/条：`index: delta replayed 33 upserts, 3 removals in 9ms (36 records, 260.0 µs/record)` —— 36 条时读到的 260 µs/条里有一大块是固定开销（读文件 + 解析段 + 载入基准档的余温），所以按条数摊销只在大 delta 上才准，这也是为什么上限要按 4,230 条那次的 17 µs/条来定。
4. **对不上就别留着（AO3）**：delta 只可能来自升级跨版本、损坏或基准档被别处重写，这些情况下它再也描述不了这份基档；以前只是忽略，文件留在盘上，每次启动重读一遍再拒一次（一次能留整份索引大小的字节）。`replay_delta` 现在包一层：`replay_segments` 返回 `None`、`base_mark` 有值（说明基准档已载入、有资格判）且文件在场时删掉并记 `index: delta did not describe this base, dropped it`。
5. **读数**：新基线首跑全绿（索引就绪 302 / 上限 350.8、条数 749,072/750,677 ×0.998；主进程 186.7 / 上限 231.6；合计私有 325.2 / 上限 372.5）；把基线条数临时改成 600,000 那跑上限变 437.9（×1.248），折算分支确实会动上限；注入腿 `KESTREL_SERIAL_SHARE=1` 673 ms > 350.8、`exit 1` 仍真红。探针 `reports_what_a_delta_costs`（真索引 750,078 条）：三窗口 1,186 / 2,331 / 3,441 B、每窗 2–3 ms，重放 `(33, 3)` 9 ms、三条载入路径指纹同为 `a02e1e0181faa1b9`。
6. **门禁与发版**：门禁 19 项全绿 1251.4 s（`cargo test --lib` 269 通过 31 忽略，含新增 `an_unusable_delta_is_dropped_instead_of_being_re_read_every_start`）；官方 CLI 出包 nsis 2.92 MiB / msi 4.44 MiB。
7. **一条口径**：AO3 在这台机器上没有一个「自然发生」的现场可观察 —— `persist` 整份写之后会顺手删 delta，能留下不匹配 delta 的只有崩溃在两步之间，或者跨版本升级（1.44.0 的 v1 delta）。所以它的证据是用例而不是跑现场：改前不删文件，用例断言 `!delta.exists()` 必红；真机上只确认了正常窗口仍走 `delta appended`、重启仍走 `delta replayed … (36 records, 260.0 µs/record)`。

## 批 AL · 1.43.0 先让机器闲下来再量，再把索引文件的体积换回来（2 项，已完成）

AK8 收尾时列了三条候选，本批取前两条（第三条记不做，见 AL3）。

1. **AL1 量具先体检机器**：`scripts\resource-smoke.ps1` 每跑启动前采一次 CPU%（`Win32_PerfFormattedData_PerfOS_Processor` 的 `_Total`）与磁盘队列（`Win32_PerfFormattedData_PerfDisk_LogicalDisk`，取不到就退到 `PhysicalDisk`），超 `-MaxCpuPct 30` / `-MaxDiskQueue 2` 就每 1.5 s 再看一次、等到闲下来（上限 `-WaitForIdleSec 90`，打印「等机器闲下来 N ms」）；等到上限仍然忙，就把这一跑标成「仍在忙」并在报告里留计数。**判据的出口改成三条腿**：有红项且没跑过忙 → `exit 1`（真红）；有红项但这一轮跑过忙 → `exit 3`，正文写「读数不作数（不是红也不是绿）」；有红项、没跑过忙但机器在采样时其实被抢 → 仍按真红处理，前置只挡「忙在启动那一刻」。三条腿都在本机走过：空闲正常阈值 → 272 / 280 ms 全绿；`$env:KESTREL_SERIAL_SHARE='1'`（装载退单线程）→ 614 ms、`exit 1`，证明前置没把「真的慢」一起吞掉；同一注入腿加 `-MaxCpuPct 0` 故意判忙 → 618 ms、`exit 3`。
2. **AL2 压缩级别换回文件体积**：1.41.0 换 `zlib-rs` 后索引 20.6 → 22.8 MB，而解压已经从 56–71 降到 33–40 ms —— 这笔省下来的时间正好可以还给压缩率。级别不由拍脑袋定，先加探针 `reports_what_a_save_costs_at_each_level`（`#[ignore]`，读 `KESTREL_INDEX`，把真索引按 1/3/4/6/9 各存一遍）：1 → 21.7 MB / 196 ms、3 → 17.1 / 291、4 → 16.5 / 338、**6 → 15.8 / 405**、9 → 15.8 / 758（9 只多省 21 KB，时间翻倍，否掉）。取 6：`SAVE_LEVEL` 常量 + `encode_segment_at(level, …)` + `save_segmented_at(…, level)`，`save` 走 `SAVE_LEVEL`。多出的 209 ms 编码只在 `kestrel-index-save` 后台线程、每个静默窗口一次写回里付，不进启动路径。
3. **往返与格式**：同一探针把写出的文件读回来逐条比指纹（每条 `path + mtime + is_dir` 折一个 FNV-64），698,261 条一致（`7361ea35672c78b6`）；盘上仍是 v8 / `KST8`，`cargo test --lib` 的 v8 往返用例照旧绿，老档照读、升级不重扫。
4. **读数**（官方产物，两跑）：索引文件 22,771,341 → **16,587,411 B（-30%）**；索引就绪 287 → **272 / 280 ms**（样本 277/258/272 与 286/279/280，加载 221 / 232，装包 98 / 106）；主进程 159.7 / 159.1 MB（私有 175.4 / 174.2）；网页侧私有 139.3 / 138.4；合计私有 314.7 / 312.6。主进程比 1.42.0 的 142.6 / 165.5 各高约 10、网页侧私有低 10，**合计私有没动** —— 同一跑里两个进程的分账搬了家，不做成「涨了」。
5. **基线据实改写**：`docs\perf-res-baseline.json` 四项换成 1.43.0 两跑里较差的一跑（159.7 / 175.4 / 314.7 / 280），`note` 补上压缩级别的账、两跑分账、以及量具体检的三条腿。
6. **发版**：门禁 19 项全绿 201.7 s（`cargo test --lib` 263 通过 0 失败，含 v8 往返）；官方 CLI 出包 nsis 3,052,443 B / msi 4,640,768 B，便携 zip 3,923,337 B（sha256 `9153131C…0FC116`，上传后 GET 200 + 字节数 + sha 一致）；tag `v1.43.0` 与 Release 三资产核对在位；官方产物 `-Check` 复测 265 / 157.1 / 172.1 / 312.7 绿。**这一版出了两次包**：先出包取官方读数，才发现 `src/shared/releases.ts` 属于前端源码、`beforeBuildCommand` 会把它打进 `dist`，改完必须重出一次（坑已入 WT-747）——正式链应是「先取数 → 写 notes/README/基线 → 门禁 → 出包一次」。本批两条坑入账 **DT-2560**（主进程私有差 10 MB 而合计不动是分账搬家）、**WT-747**（先出包后写发行说明，包里更新日志缺这一版；exe 里搜不到明文因 Tauri 压缩嵌入）。

## 批 AK8 · 1.42.0 那 21.5 MB 是清扫手里的清单（已完成）

上一批留下的唯一一笔账：1.41.0 常驻私有 168.6 → 190.1。这一批先把读数打到每一个阶段上，再说改哪里。

1. **先量，不猜**：`mem::trace(tag)` 在 `state ready / index loaded / arena ready / watcher up / windows up / idle start`、`window {name} ready`、`sweep prepared / sweep slice / reconcile start / reconcile done` 各打一行 `mem: <tag> private=<now>/<peak>MB` 到 `qs.log`。开关用标记文件 `%LOCALAPPDATA%\Kestrel\mem-trace.on` 而不能只用 `KESTREL_MEM_TRACE=1`：这台机上应用会自重启（提权与重启握手），环境变量活不过去 —— 第一次只设环境变量时一条 `mem:` 都没打出来。
2. **同机对照 1.40.0**：`git worktree add --detach D:\ak8-140 420c8d0`，拷入 `dist` 后给 worktree 的 `mem.rs` / `lib.rs` / `commands\index.rs` 打同样的点，与主线共用 `CARGO_TARGET_DIR=D:\cargo-target\folio` 串行编译（各 3.5–6.5 分钟）。**worktree 的文件是 LF 换行，用 CRLF 字符串替换会静默 0 处命中**，第一次就是这么白改的。
3. **阶段账单（同机、同索引、同法）**：1.41.0 `state ready 3.7` → `index loaded 91.6–92.4`（峰值 157.1–172.9）→ `arena ready 99.4–100.2` → `watcher up 99.6` → `sweep prepared 124.2–124.3`（+24）→ `window launcher ready / windows up 180.1–180.5`（+56）→ 稳态 183.7–184.1｜1.40.0 `3.6` → `98.6`（峰值 **373.2**）→ `107.0` → `107.2` → `134.1`（+27）→ `157.3`（+23）→ 稳态 159.7。**装载不是上涨来源**：1.41 装载后私有反而低 6–7 MB，分段流式装包把峰值从 373 压到 173；两版的 `sweep prepared` 都 +24–27。
4. **两态一量就分开了**：写了进程外采样器（每 2 s 采 `PrivateMemorySize64`，按 `kestrel*` 前缀找进程、跟随自重启，不读应用自己的日志 —— `qs.log` 有 256 KB 截断且多进程各持句柄）。清扫在场 `185.0 / 185.1 / 185.2` 稳定，清扫不在场 `157.0 → 156.8`、另一跑 `157.7 → 157.6` 稳定：**+28 MB 就是清扫一个整轮周期里一直攥着的那份全量目录清单**（46,700 个目录 × 精确路径 + 小写副本 + mtime）。它不是 1.41 新引入的，1.40 的 `sweep prepared` 同样 +27，**只是 1.40 基线那次采样恰好落在清单已被释放的相位**，1.41 的 190.1 撞在清单驻留上 —— 180.5 / 180.1 / 183.7 / 190.1 四个读数全部由这个相位解释，不是噪声也不是泄漏。
5. **一个把读数张冠李戴的坑**：为了对照把 exe 拷成 `.tmp\kestrel-141-trace2.exe` 再启动，进程名就变成 `kestrel-141-trace2`，`Get-Process kestrel | Kill` 一直杀不掉它，它占着实例锁，之后所有 `kestrel.exe` 启动都打印 `instance: another copy owns the session, leaving` 直接退出 —— 那段时间日志里的 `mem:` 行其实全来自这个残留进程。杀进程一律按前缀：`Get-Process | Where-Object { $_.ProcessName -like 'kestrel*' }`。同类的还有一处：编辑落在 cargo 已读完源码之后，编出来的二进制里没有新字符串，之后固定用「先 `[Text.Encoding]::ASCII.GetString(ReadAllBytes(exe)).Contains("...")` 校验字符串在不在二进制里」再跑。
6. **改法：清单压成一块**。`reconcile::DirList { paths: String, rows: Vec<(u32, u32, i64)> }`（路径 arena + 每行 16 B 的 `(offset, len, mtime)`）+ `len / path(i) / mtime(i) / partition_point(after)`；`prepare(index) -> DirList` 用临时 `Vec<(String, i64)>` 收集并排序后压成 arena（临时表在打包后释放，常驻的只有 arena）；`sweep_dirs(index, dirs: &DirList, …)` 每 32 个目录一块现场算小写、`pending` 缓冲跨片 `clear()` 复用。同一份信息 ~24 MB → ~4 MB + 分配器高水位。
7. **读数**：官方量具（同机 698,261 条）清扫在场 **190.1 → 165.5**（另两跑 165.4 / 165.8），清扫不在场 156.7（改前 156.8），**两态差 +28.3 → +8.8**。余下 8.8 = arena 约 4.2 MB + `prepare` 排序中转留下的分配器高水位；留着是有意的：一个周期只建一次、跨十次启动复用，不建就得每片重排 4.7 万条。
8. **量的这一格先看机器忙不忙**：同一版源码在迅雷下载与编译并行时 `indexReadyMs` 读到 421 / 936（样本 395/1095/936），机器一空立刻回到 287 / 288 / 286；三跑中位拦不住这个量级的抢占。这一条写进了基线的 `note`，免得下次再把「机器忙」当成回退。
9. **基线与门禁**：`-Check` 绿 —— mainWs 142.6（上限 203.1）、mainPriv 165.5（上限 193.9）、totalPriv 314.9（上限 350.3）、indexReady 287（上限 326.6）。基线四项按结论据实改写（176.6 / 168.6 / 304.6 / 284 → 142.6 / 165.5 / 314.9 / 287），并在 `note` 里写清 totalPriv 比上一版高 10.3 是那 8.8 MB 清单落在主进程私有里，两个数都是真值。
10. **出包前把后门拆掉**：测量用的 `skip-sweep` 旁路（标记文件跳过清扫）连同 `mem::marker` 一起删掉，不带「能关掉功能」的开关发货；留下的只有 `mem-trace` 一条只读诊断（阶段打点 + 前 90 s 每秒 tick，关着时是一次缓存的布尔判定），它正是这一批能把 21.5 MB 定位下来的手段，下一轮再出同类问题不必从零搭。
11. **发版**：门禁 19 项全绿 164.5 s（`cargo test --lib` 263 通过），官方 CLI 出包（nsis 3,051,545 B / msi 4,640,768 B / 便携 zip 3,922,528 B，zip sha256 `A4A3CC03…96660A`，上传后 GET 核验 200 + 字节数 + sha 一致）、tag `v1.42.0`、Release 三资产核对在位；官方产物 `-Check` 复测 157.7 / 172.5 / 310.7 / 290 全绿。本批两条坑入账 **DT-2552**（相位差不是泄漏）、**WT-745**（改名启动的副本进程名跟着变，按旧名杀不掉还占着实例锁）。

## 批 AK7 · 1.41.0 把「启动到可搜」压到 ≤400 ms（已完成）

上一批（AK4/1.40.0）把装载拆开后只剩一个结论：581 ms 里那 250 ms「全在解压」，而 6 核已经铺满，所以懒解码只是把代价挪到第一次击键。这一批先量再定，量出来的东西把上一批的结论推翻了一半。

1. **先量三分，别按上一批的假设动手**：探针 `reports_what_the_decode_is_made_of` 在同一批字节上对读 inflate / 逐条 owned 解析 / 借用解析：`inflate 56–71 ms`、`owned parse 129–147 ms`、`borrowed serde 37–61 ms`（700,268 条、124 MB 展开）。**解压根本不是大头**，每条 5 次 `String` 分配才是。于是「换 zstd」（上面那半判据的建议解）被读数否掉 —— 换它最多省 40 ms，而换掉逐条分配能省 100 ms 以上，且不动盘上格式。
2. **借用切片**：`RawEntryRef` 让条目字段指回解压缓冲区（零拷贝），`push_raw` 泛型化到 `RawFields`；进程内 load 419 → 250。这一步之后每一处都是「量一段、改一段」。
3. **解压、解析、装条目并在同一个 worker**：v8 分段只解析 meta，条目段只记文件字节区间（`SegmentsOwned::Spans`），`inflate_span` 与解析、装包合进一个 rayon 任务。124 MB 展开字节不再成集合、不再跨阶段屏障。融合本身没变快（250 → 259，多了记账），但它让 ④⑤ 有可能。
4. **手写 msgpack 快读取器**：`mp_str` / `mp_uint` / `mp_int` / `walk_entries`，严格只认本 build 写出的形态（fixstr / str8 / str16 / str32、nil、true/false、uint/int 各族、fixarray(10)），任何不认识的形状或尾部剩余都返回 `None` 并回退 Serde —— 未来格式照样能装，只是慢。同批字节 37–61 → 21–30。`KESTREL_VERIFY_PARSE=1` 跑双读逐字段比对，真索引 700,268 条无一行 disagreed。**这里踩到一个会让整批白做的坑**：`mp_uint` 的 uint8 分支漏了 `*p += 1`，mask<256 的条目全部错位 → 快读取器在真索引上恒返回 `None`、静默回退 Serde，表现是「改完一点没快」；靠探针 `.expect("fast parse")` 在真索引上 panic 才暴露（DT-2516）。
5. **流式装条目**：`walk_entries(buf, sink)` 直接把每条推进 Builder，不再落地 `Vec<RawEntryRef>`（每段 7.7 MB 的分配—写—释放）。装包 144–175 → 115–124。
6. **换解压后端 + 映射读**：`flate2` 开 `zlib-rs` 特性（纯 Rust，盘上字节不变）→ inflate 56–71 → 33–40；`memmap2` + `enum IndexBytes { Mapped, Read }`（优先映射、失败回退 `fs::read`）→ 读文件 8 → 0–1 ms，20.6 MB 不再复制进堆。
7. **路径哈希跟着装条目一起算**（路径这时本来在手上），并把目录那一半按目录预计算成 FNV 种子：同一条路径的哈希值不变（哈希是「目录 → 反斜杠 → 名字」的连续状态，前缀只算一次），只是不再每条重算 40 个字节。map 28 ms ↓、share 同量 ↑，单项净收益为零 —— 它的价值在下一步。
8. **首查目录表复用索引的目录号**：`PathArena::build` 原来自建一张 `HashMap<&str, u32>` 再逐条查（700k 次查找，47,016 个目录），实测这一段 **130 ms，占了装载 326 里的 100 ms 以上**，而且它不在任何一段日志里 —— 只在「加载 326」与各段之和 195 的差里露头。索引本来就有稠密的目录号和每条条目的目录 id，于是只把目录字节小写一遍、条目那半直接取 `entry.dir`：130 → 10 ms。
9. **读数**：官方产物「启动到可搜」中位 **581 → 284 ms**（静置 45 s 三跑 260/364/284，另一跑 245/272/290；用最终源码重出的那一版 `-Check` 复测 286，差 2 ms 属抖动），装载 230（装包 98）；进程内 5 次 load 419 → 200（186–229）；结构账单 73.6 MB 不回退；700,268 条「载入 → 另存 → 再载入」逐条相等。
10. **两笔代价**：索引文件 20.6 → 22.8 MB（压缩后端换了之后的压缩率差异；格式仍 v8 / `KST8`，上一版写出的档照读，升级不重扫）；常驻私有 168.6 → 190 MB，归因未定，登记 AK8，基线不抬。
11. **门禁**：`-Check` 绿（172 / 191.7 / 329.8 / 272，四项都在旧上限内），注入腿 `KESTREL_SERIAL_SHARE=1` 641 ms > 326.6 ms、exit 1 真红。基线只收紧 `indexReadyMs`（581 → 284），三个占用值保留 1.40.0 口径。门禁 19 项全绿 163.6 s（最慢 rust-test 113.0 s；clippy 首红为 `&bytes` 在 `IndexBytes` 上成了 needless_borrow，改传裸切片后绿）。
12. **发版**：1.41.0 官方 CLI 出包（nsis / msi / 便携 zip），本批三条坑入账 DT-2542（上一批的百分比不能当这一批的改法）/ DT-2543（静默回退会把 bug 伪装成「已生效但没收益」）/ DT-2544（分段之和比总时少 100 ms 就是有暗段）。

## 批 AK · 1.40.0 启动速度与常驻占用（3 项，已完成；≤400 ms 那半改判给 AK7 / 1.41.0）

目标就两句：**启动到能搜更快**、**常驻内存更小**。这一批不动后台清扫（AK1–AK3 那一版「排除清单」登记当天撤回：整圈 13 min 是后台任务时长，启动那 1.5 s 与常驻条目数都不随它变，改它等于优化了另一件事）。

手里的读数（1.39.0 真机）：装载 575 ms（`index loaded=693727 in 575ms`，boot 626 ms）、索引就绪中位 750 ms、`index.bin` 20.5 MB / 12 段、条目 694,898、工作集 110.9 MB。所以启动这一关的大头就是**把 20 MB 压缩快照解成 69 万条**，而它现在是「全解完才算能搜」。

1. **AK4 · 先拆再改**：装载 575 ms 拆成四段（读文件 / 解压 / 解码条目 / 重建共享与分配），冷启三次取中位。按读数二选一：解码占大头就做**分段懒解码**（启动只解首段即可搜，其余段后台补齐，查询落到未解段时同步解该段再答），解压占大头就走并行解压。判据：「启动到可搜」中位 ≤400 ms、补齐期搜索完整（20 条热/冷词命中数与全量索引逐条相等）。
2. **AK5 · 条目再瘦**：56 B 里 flags 与名字长度还各占独立字段，挤进父目录号的空位后目标 48 B；路径 arena 尾部按实际字节裁剪。69 万条 × 8 B ≈ 5.5 MB，配合 arena 裁尾目标私有降 ≥6 MB。判据：逐条往返相等、可搜耗时不回退、`index.bin` 不显著变大。
3. **AK6 · 读数固化**：`npm run res` 复测启动三阶段 + 空闲 + 完整索引三态写进 `docs/perf-res-baseline.json`，超阈门禁红，并对「把装载改回串行」做一次注入反证。判据：三态入库、注入必红。
4. **不做**：继续压片间暂停（5 s 已到下限）；探测线程降到 1（AJ3 已量，慢区吞吐再掉一半）；清扫排除清单（AK1–AK3，方向不符，见上）。
5. **顺序与口径**：AK4 → AK5 → AK6，一条 minor、一次出包；三个读数都在官方 CLI 产物上取，AK4/AK5 各自单独量一次再合并判定，避免两处改动混在一张表里说不清是谁的功劳。
**收口（2026-12-27，官方 CLI 产物 1.40.0 / 真索引 700,268 条）**：装载按段进账了 —— `read 8 / decode 234–250 / share 83–94 / absorb 68–75 / map 36–52 ms`，加起来 470 上下；此前 `adopt`（重建共享 + 建表）约 250 ms 完全不进日志，被当成「装载 575」的一部分。拆开才知道最贵的是**丢了 190 ms 在建查询表**：`by_path` 是 `HashMap<u64,u32>`，key 本身已经是 FNV-64，塞进去又被 SipHash 再算一遍，再串行重建 70 万条。换成自建开放寻址表（key 数组 + u32 槽、12 B/桶、0.75 装载、删除走 backward-shift）后先 rayon 并行算哈希、再串行填表，**190 → 36–52 ms**；顺带把名字尾巴的长度头从每字段 2 B 收到 1 B（超长名 255 转义），**尾表 41.3 → 36.3 MB**、路径表 **14.9 → 12.0 MB**。三个读数：官方产物「启动到可搜」中位 **750 → 581 ms**（静置 45 s 三跑 548/581/617；抢核时会到 635，判据上限 668）、进程内 5 次 load **575 → 419 ms**、同索引结构账单 **91.9 → 76.4 MB**；真索引 700,268 条「载入 → 另存 → 再载入」逐条相等（1.32 s），落盘仍 v8。**没拿到的**：绝对 ≤400 ms。拆完看得很清楚，剩下 250 ms 全在解压（20.6 MB → 约 210 MB 原始 msgpack，6 核已经铺满），懒解码只是把这段挪到第一次击键（约 230 ms），换汤不换药 —— 改判 AK7 / 1.41.0：要么换 zstd，要么把逐条解码改成借用切片（现在每条 path/name/ext 都各分配一次 String，70 万条约 350 万次小分配）。门禁那边：`-Check` 绿（173.5 / 168.3 / 304.7 / 635 ms），注入腿 `KESTREL_SERIAL_SHARE=1` 让装包退成单线程后 `indexReadyMs 836 > 668.2`、exit 1，真红。

## 批 AJ · 1.39.0 收三件尾巴：补一次真机、把冷盘一圈压短、量一次并发（3 项）

1.38.0 收口时留下三件尾巴，都不改结构，只补证据与调度：①「关闭期间删掉的树被切片抓到」只有用例覆盖，真机没重现；②冷盘上 D: 慢区每片只走 192–608 个目录，30 片 × 15 s 让一圈拖到 7 分钟；③每片 6 个线程在 1.5 s 内连续 `stat`，与用户随手开一次搜索重叠时代价没量过。

1. **AJ1 · 真机补证（已取到，官方产物）**：探针树 `C:\AA-kestrel-ghost`（目录 + `deep` + 两个 txt）先由 1.38.0 的 watcher 落盘（`SAVE_QUIET` 300 s，等它真写盘），加载器确认 4 条 `knows=true` / 693,727 条；然后杀进程、`rd /s /q` 删树（`Test-Path` False）、启动 1.39.0。**第一片即 `checked=8608 gone=2 took=1500ms`**（两个目录条目，子文件随整棵走），紧跟一条落盘 `entries=693753 … compressed=20457764`，随后加载器对 4 条路径全 `false`；`index.bin` mtime 仍是 07:31:20——删掉两棵树没把「刚刷新过」冒充出来。
2. **AJ2 · 片间暂停自适应（真机整圈读数）**：`sweep_pause()` 按上一片实测进度分 5 / 8 / 15 s（`<512` / `<2048` / 其余），日志行补 `pause=`。本圈 **102 片 / 71,796 个目录 / 13 min 16 s**：`pause=5s × 70`、`8s × 27`、`15s × 5`，片时均 1,584 ms、峰 1,879 ms。同一圈按恒定 15 s 推算 **28.2 min → 省 53%**。
3. **AJ2 的判据被真机改写**：原写「慢区一圈 ≤3 min」不成立——慢区不是一小段，70/102 片都落在 5 s 档（`D:\$RECYCLE.BIN` 的 `$R*.temp-archive` 与 OneDrive 占位符占大半），一圈十几分钟是盘速决定的，不是暂停决定的。判据改成两条可判的：相对恒定 15 s **省一半以上**、占空比 `1.5/(1.5+暂停)` **≤25%**；`took` 峰 1,879 ms 超 1,500 ms 预算 25%，是 32 目录一捆出片后才判预算的尾巴，记可接受。
4. **AJ3 · 并发代价（两轮读数 + 归因）**：ignored 量具 `bench_sweep_vs_search`（真索引，先空闲 30 轮、再让 `sweep_dirs` 在另一线程跑 3 片同时量）。第一轮 688,959 条：idle p50 14.8 / p95 16.7 ms，片并行 p50 19.0 / p95 25.8 / max 95.4 → **+54.8%**；第二轮 693,727 条：idle 12.2 / 19.1，并行 16.1 / 21.9 / max 27.6 → **+15.2%**。同一量具两次差 3.6 倍，说明比值会被基线抖动带跑。
5. **AJ3 归因：不是索引锁，是抢核**：补一条不碰锁的对照腿（同样 `symlink_metadata` 只跑 1 / 6 线程）：1 线程 p95 22.1 ms、6 线程 p95 **44.5** ms（max 62.3）。代价出在 `PROBE_THREADS=6` 与搜索抢核抢盘；按绝对值看 p95 21.9 ms、最坏 62 ms 远低于可感知门槛，**结论是不改线程数**（降到 1 会让慢区吞吐再掉一半），原计划「超了就把探测挪出索引锁」的方向作废。
6. **收口**：版本三处 1.38.0 → 1.39.0，`releases.ts` 顶部加 1.39.0 条目（五语）、README 版本表加一行；文案门禁 148 版 / 498 条 / README 148 行通过，`node scripts\gate.mjs` 19 项全绿 186.5 s（rust-test 120.5 s，260 通过 / 27 ignored，clippy 45.0 s 无警告）；官方 `npx tauri build` 出 exe 10,782,208 B、nsis 2.87 MiB、msi 4.30 MiB。一条 minor、一次出包。
7. **发版**：commit `8fa9496` → tag `v1.39.0` → push（`未推提交数：0`）→ Release [v1.39.0](https://github.com/yunyu697/kestrel/releases/tag/v1.39.0)（nsis 3,010,691 B / msi 4,505,600 B / 便携 zip 3,995,433 B）；便携包 `https://aka.doubaocdn.com/s/52E9IHFHsU`（GET 200 / `application/zip` / 3,995,433 B / sha256 `532CDC59F49E13C74D7FBCC209824671E9380FC31B1FFFF394B2E27119AC1B96` 双向一致）。坑台账两条 **DT-2506**（压缩快照不能靠字节搜名字判断条目在不在）、**DT-2507**（并发代价用比值裁决，基线自己先抖了）。

## 批 AD · 1.33.0 网页那一半，做成开关（1 项设置 + 1 项量具）

批 AC 只量到「合计 680 → 630 MB，另一半在网页进程」。这一批先把它拆开，再判断那半边有没有能动的部分。

1. **AD0 · 拆开**（1.32.0 官方产物，静置 14 s 后取）：browser 129.0 工作集／35.6 私有、renderer 81.0／35.1、gpu-process 65.8／47.3、utility×2（网络 + 存储）62.0／19.3、crashpad 12.5／3.5，合计 350.3／140.8。工作集之和把共享 DLL 页在每个进程里都算了一遍，对外口径取私有字节：主进程 243.6 + 网页 140.8 ≈ 384 MB。
2. **AD1 · 四条参数各值多少**（同一产物、环境变量注入，不重打包）：关硬件加速 328.0／**108.7**（私有 -32.1，GPU 进程 47.3 → 12.9，滚动 max 19／p95 18.7 与默认同）；收 V8 半空间 346／138（-2.8，可忽略）；低端设备模式 348.9／137.9（-3.0，且 p95 键入 23.1 ms 变差）；关 GPU 与收 V8 叠加 331.8／107.9（等于单关）。结论：网页侧 350 MB 里可动的只有 **GPU 进程那 47 MB 私有**，browser／renderer／utility／crashpad 是 WebView2 的基线，换参数也改不动。
3. **AD2 · 做成开关，不当默认**。关硬件加速是把合成搬到 CPU，而界面是 190 ms 过渡堆起来的，替用户默认做这个交换不成立。设置 › 外观 › 布局与动效新增「低占用模式」，默认关；开启后 `create_windows` 给启动器与设置窗都传 `--disable-gpu`（`additional_browser_args` 是 WebView2 环境创建期参数，所以**重启应用才生效**，行的说明里常驻写着这句）。开关不另加提示：设置页每次改动都会在 350 ms 后弹统一的「已保存」，首版叠的那条实测被它换掉，只留下一次文本闪烁。
4. **AD3 · 量具补分段**：`npm run res` 每次按 `--type=` 把 msedgewebview2 拆成 browser／crashpad-handler／gpu-process／renderer／utility 各一行，`-Json` 里也有 `webviewGroups`。没有分段时 350 MB 只是一个没法下手的总数，这一条是给下一轮省时间。
5. **AD4** 门禁 → 官方 CLI 出包 → 开关两态上机各量一次 → 台账 → 发版。一批只出一次包。

上机读数（1.33.0 官方产物，同机同索引 684,755 条，官方包）：

| 项 | 默认 | 低占用模式 |
| --- | --- | --- |
| 网页侧私有 | 138.3 MB（GPU 进程 44.3） | **106.5 MB**（GPU 进程 13.0） |
| 合计私有 | 419.6 MB | **351.8 MB** |
| 主进程工作集 | 281.5 MB | 282.0 MB |
| 滚动帧 | max 19 / p95 18.9 ms | max 18 / p95 18.0 ms |
| 键入→首行（p50 / p95） | 6.3 / 48 ms | 6.1 / 11.7 ms |
| 索引就绪 | 563 ms | 590 ms |

两态差别只在网页侧私有字节那 31.8 MB，帧时间落在噪声里。开关两态都由一次 `npm run res` 量完，`--json` 可复核。

## 批 AE · 1.34.0 索引那 190 MB，先量清楚（1 项量具 + 2 项结构 + 1 项峰值）

批 AD 收完之后剩下的唯一大头是**主进程**那 281 MB。这一批先回答「这些内存是谁的」，再按归因动手；不先归因就改结构，等于在 190 MB 里猜。

1. **AE0 · 外部三点**（1.33.0 官方产物，把 `index.bin` 临时改名做对照，静置 14 s 与 60 s 各取一次）：**无索引 55.8 MB 私有／76.7 工作集**；**满索引 244.3／279.5**；**空闲 60 s 244.2／279.4**（满索引那两点后来没复现，同机重测是 281.5，见下表脚注；结论方向不变）。索引一侧 **188.5 MB**，且空闲一分钟不回收 —— 说明这不是「缓存会自己还回去」，而是常驻结构。网页那一半批 AD 已处理，主进程这一半是全部剩余大头。
2. **AE1 · 内在归因**（`index::Cost` + `mem.rs`，同一份真实索引 684,755 条）：条目数组 684,755 × 56 B = **36.6 MB**、路径字节 **88.8 MB**、名字尾表 **40.8 MB**、路径索引表 684,755（容量 917,504）= **21.9 MB**、目录池 7.7 MB over 47,086 dirs，合计 **195.7 MB**，进程私有 227.2／峰值 255.3。结构账单与外部增量 188.5 MB 对得上（差值是分配器与栈），**路径字节占了近一半**。量具落两处：`load()` 每次打印一行 `qs_log`，`npm run res` 的 `-Json` 带同样的分项，另有一条 `#[ignore]` 用例可在任意索引文件上重放。
3. **AE2 · 按归因收两处**。一是路径索引表：键从整条路径（16 B + 槽位）换成 64 位哈希、槽位收成 `u32`，**21.9 → 14.9 MB**；哈希只负责定位，读回时用条目自己的路径复核，落空按「未索引」处理，不返回错槽。二是装载顺序：解压缓冲在解码后立刻 `drop`，不再与 22 MB 映射、68 万条条目同时在峰值里。**一次被实测否掉的改动**：把「ASCII 名的拼音字段等于小写名」做成标志位省字节 —— 实测尾表 40.8 → 42.1 MB（+1.3），因为 `make_entry_with` 早在写入时就把 ASCII 名的 `py`/`pyf` 置空，冗余检测永远不触发，只多付 2 B/条的头，已完整回退。
4. **AE3 · 峰值也算账**：`mem.rs` 给的是 `现在/峰值` 两个数，官方包上按同一三点各取一次，峰值与稳态的差就是装载期那段（文件缓冲 + 映射 + 条目数组重叠）。
5. **AE4** 门禁 → 官方 CLI 出包 → 与 1.33.0 同机同索引对照 → 台账 → 发版。一批只出一次包。

上机读数（1.34.0 官方产物，同机同索引 684,755 条）：

| 项 | 1.33.0 | 1.34.0 |
| --- | --- | --- |
| 结构账单合计（同索引，含目录池） | 195.7 MB | **188.7 MB** |
| 路径索引表 | 21.9 MB | **14.9 MB** |
| 无索引私有／工作集 | 59.3 / 79.9 | 59.3 / 80.5 |
| 满索引私有／工作集 | 281.5 / 281.6 | **273.4 / 273.6** |
| 空闲 60 s 私有／工作集 | 281.4 / 281.5 | 273.3 / 273.6 |

两态是同一会话里串行量的（各自先把 `index.bin` 让开再放回），增量 222.2 → **214.1 MB**，与结构账单差 26.5 → 25.4 MB（目录池按需预热 + 分配器），两版差值 -8.1 MB 与「路径表 -7.0」对得上。**AE0 里那次 244.3 MB 没有复现**：同机同索引重测 1.33.0 是 281.5（与批 AD 的 281.5 一致），AE0 那次应是在一次未完成的装载上取的样 —— 结论方向不变（索引一侧两百多 MB、空闲不回收），但对外只用今天的串行对照。1.34.0 装载那一行日志：`total=181.1MB private=214.1/258.4MB`（目录池未预热时 181.1 = 188.7 - 7.7）。

路径字节 88.8 MB 仍是最大一块，也是剩下唯一的量级杠杆：把「整条路径」拆成「父目录 + 名字」约能省 60 MB，但会改到搜索里 `e.path` 的匹配与评分语义，属单独一批（AE5，已登记）。

## 批 AF · 1.35.0 索引里的路径，只存一份（5 项改 + 1 项复测）

批 AE 的账单把最后一块指得很清楚：684,755 条条目各存一整条路径 = 88.8 MB，其中父目录那半是同样的 47,086 串重复了十几万次。这一批把「整条路径」拆成「父目录 + 名字」，并把搜索与监听两处跟着改到新载体上。

1. **AF0 · 先定契约**：搜索的「片段必须连续」不许后退。路径拆成两段后，不带 `\` 的词不可能跨段，所以 `in:` 过滤、路径模式、路径子串三处都改在「目录」与「名字」上分别做；名字那半在到达路径探测前已经试过并失败，剩下要搜的本来就只有目录。带 `\` 的查询仍按整条路径拼一次（候选级，不在全扫里）。
2. **AF1 · 结构**：`Entry` 里的 `path: Arc<str>` 换成 `dir: Arc<str>`，名字仍在原来的尾表里。走盘时一个目录的回调只建一个 `Arc` 分给它的全部子项；载入时用一张「目录 → Arc」表重建共享（`DirPool`）。出口要整条路径的地方（结果行、使用频次键、落盘）由 `Entry::path()` 现场拼。
3. **AF2 · 落盘不动**：文件仍是 v8、每条仍写整路径，保存时在 `PersistEntry` 里拼回、载入时再拆开共享 —— 升级不重扫磁盘，旧版本也仍能读新文件。重建共享按段并行：解码出的条目仍按段分组，一段一个 `DirPool`，段内相邻目录先比字符串再查表；条目数组按总数一次预留（成倍增长会在结构账单里多出 20 MB 空槽）。单线程量到 433 ms，按段并行后 93 ms。
4. **AF3 · 监听**：删目录/换子树不再逐条比较整条路径，改成「条目的目录等于根，或以 `根\` 开头」一次比较；根目录自己由路径表直接命中，不再落在扫描里。
5. **AF4 · 复测**：门禁 → 官方 CLI 出包 → 同机同索引对照（结构账单、私有内存、索引就绪、搜索 p95）。读数（MS-7B54，同一份 684,755 条索引，两跑取稳定值）：结构 188.7 → **105.5 MB**；主进程私有 273.1 → **197.0**；合计私有 411.5 → **336.6**；索引就绪 boot 686 → **701 ms**（抖动内；其中 decode 287 → 239，重建共享单线程量到 433 ms、按段并行后 93 ms）；网页侧私有 138.4 → 139.6，没动。

同一份真实索引（684,755 条 / 47,086 目录）的结构账单：

| 结构 | 1.34.0 | 1.35.0 |
| --- | --- | --- |
| 条目数组（684,755 × 56 B） | 36.6 MB | 36.6 MB |
| 路径字节 | 88.8 MB | — |
| 父目录（共享，47,086 份） | — | **5.6 MB** |
| 名字尾表 | 40.8 MB | 40.8 MB |
| 路径索引表 | 14.9 MB | 14.9 MB |
| 目录池（path arena） | 7.7 MB | 7.7 MB |
| **合计** | **188.7 MB** | **105.5 MB** |

## 批 AC · 1.32.0 起步不排队，条目收成一条（3 项改 + 1 项量具）

用户要求「优化启动速度和资源占用」。先量，再改；量具本身也算一件。

1. **AC0 · 先量基线**（1.31.0 官方产物 build 984，同机同索引 684,755 条）：可输入 1425 ms、索引就绪 boot 1516 / 1610 ms（另有一次 3418–3651 ms，因为那一次窗口创建本身就花了 2758 ms）、主进程 331.1 MB（私有 296.4）、WebView2 六个子进程 349.7 MB（私有 141.1）、合计 680.8 MB（私有 437.5）、空闲 CPU 0.16–0.62%。索引日志拆得开：`read` 10–27 ms、`decode` 372–544 ms、`load` 734–779 ms，**索引加载并不慢，慢在它排在窗口创建之后**。
2. **AC1 · 索引装载与窗口创建并行**。原来 `setup` 先 `create_windows`、再 spawn 索引线程，能搜那一刻＝webview 创建 + 索引加载相加。现在整段（`AppState::new` / `manage` / `mark_ready` / 加载线程 / `index://done` 广播 / 24 h 老化 reconcile）整体前移到 `create_windows` 之前，`excludes_migrated` 跟着 state 一起前移，语义不变。读数：索引就绪 1516 → **463 / 478 / 522 / 550 / 594 ms**，能搜那一刻 ≈1600 → **≈1000 ms**（网页侧可输入 1425 → 1000 ms 仍是最慢的一段，所以取它）。
3. **AC2 · 条目结构 128 B → 56 B**。五个 `Box<str>`（`name` / `lower` / `ext` / `py` / `pyf`）收成**一条 `tail: Box<str>`**：`TAIL_HEADER` = 5×u16 小端长度 + 五段字节顺序拼接；空长度＝不存在（`lower` 用它表示「名字本身就是小写」，与原来 `None` 同义）。访问面只改在 `name() / lower() / lower_raw() / ext() / py() / pyf()` 七个助手后面，`Serialize` / `Deserialize` 走同一组助手，落盘格式（msgpack 五个字符串）不变，旧索引直接可读。读数：结构本身省 72 B × 684,755 = **49.3 MB**，主进程常驻 331.1 → **281.3–282.3 MB**（-14.9%），私有 296.4 → 244.7–281.5 MB；顺带键入→首行 8.6 → 5.3 ms（p50）、后端 5 → 4 ms（条目变小，扫得快）。
4. **AC3 · 占用与启动量具入链**：`scripts/resource-smoke.ps1`（`npm run res`）一次量索引就绪 / 主进程工作集与私有 / WebView2 子进程合计 / 空闲 CPU / 条目数；`npm run res:check` 对 `docs/perf-res-baseline.json` 只判「不许更差」（15%）。只门禁私有字节与主进程工作集：工作集之和会把各进程共享的 DLL 页重复计一遍，空闲 CPU 每次在 0.16%–1.25% 间抖，都不适合当判据。这条不进 `npm run gate`（门禁是源码级的，它要一个官方产物），由 `test:perfbaseline` 第 5 段守「指标被删 / 脚本改名 / 容差被放宽 / 入口消失」。
5. 顺序：量基线 → AC1 → AC2 → AC3 → 门禁 → 官方 CLI 出包 → 上机三跑取最差 → 台账 → 发版交付。一批只出一次包。


## 批 AB · 1.31.0 断点那一帧（1 项改 + 1 类判据）

1.30.1 收尾时量到：拖窄到 660 时，预览条会先以 195 px（底部档 142 px）出现**一帧**，再开始收 —— 这一帧里版式已经按宽档重排、CSS 的 `clamp(…, 32%, …)` 也已经按新窗口宽重算，只有 `narrow` 还没落定。

1. **AB1 · 让位尺寸改成「上次量出来的像素」+ 断点在 CSS 同帧收**。三段才落定，读数逐段变：
   - 先只做 JS 侧同步（`ResizeObserver` 里把 `narrow` / `tight` 的翻转用 `flushSync` 落定、同值不写；收放状态改渲染期表达式 `const slotSqueezed = narrow || previewSqueezed;`）：官方产物复测**首帧仍是 281→195 / 203→142** —— 观察器回调晚于那一次样式重算，JS 再同步也追不上。
   - 再加 `@media (max-width: 699px)` 把两档的槽收到该轴 0：复测首帧**还是 195**。对照实验（媒体查询里顺手 `transition: none`）证明媒体查询**确实在同一次重算里生效**（首帧直接 0），但过渡的起手值仍是重算后的百分比 195 —— 抽屉的起点被百分比重算偷走了。
   - 最后把宽档尺寸从百分比改成变量：`width: var(--slot-w, clamp(200px, 32%, 288px))` / `height: var(--slot-h, …)`，观察器每次测量都把 `body.clientWidth × 32%`（限幅 200–288）与 `body.clientHeight × 40%`（限幅 142–208）写成 `--slot-w` / `--slot-h`。重排那一次重算里变量还是**上一帧的像素值**，过渡就从真正画出来的 281 / 203 起手。
   - 配套：删掉 `.shell[data-narrow="true"] .preview { display: none }`（否则那 1–2 帧里内容先消失、只留空槽在收；现在内容随槽一起收，节点在 `beatMs() + 24` 后才摘）；`flushSync` 管挂载/摘节点与 `aria-hidden` 的同帧落定。
2. **AB2 · 判据第十五类 `squeeze-beat`**：观察器里换挡必须 `flushSync` 且两个档位都写、槽的收放状态必须在渲染期并上 `narrow`、`data-squeeze` 必须接这个并好的状态、摘节点必须排在 `beatMs() + 24` 之后且能取消、两条路径都得尊重 `still()`、两档都要有「收起来＝该轴 0 + 不吃点击」的规则、宽档尺寸必须是 `var(--slot-w|--slot-h`（不许百分比）、观察器必须写这两个变量、CSS 必须有同断点媒体查询且断点与观察器差 1 px、媒体查询里两档各自收到该轴 0。反证八条各只红一条（去掉 `flushSync` / 收放状态退回只看 `previewSqueezed` / 摘节点改成 `0` / 断点写 698 / 整块媒体查询删掉 / 底部那档漏写 `height: 0` / 宽档退回 `clamp` 百分比 / 观察器不写 `--slot-h`）。
3. **读数（官方产物 build 984，两档四向逐帧）**：右侧 `281/281/281 → 281/281/186/40/3/0`，列表 `287/287/381/528/565/567`；底部 `203/203/203 → 203/203/130/27/2/0`。**首帧跳变 0 px**（1.30.1 是 86 / 61 px），回程 `-1/0/18/193/245/279/281` 与 `-1/0/0/71/177/194/203` 照旧。拖窗仿真（每 28 ms 收 16 px）过断点那几帧：右侧 `216.1 → 202.6 → 139.2 → 62.2 → 25.1`，一路跟着走。
4. 门禁、出包、两档四向逐帧复测、台账、一次发版。

顺序：量 1.30.1 基线 → AB1 三段 → AB2 与反证 → 门禁 → 官方 CLI 出包 → 上机复测 → 台账 → 发版交付。一批只出一次包。

## 修 1.30.1 · 槽里的表必须跟槽满格（1 项修 + 1 类判据）

1.30.0 的让位把 `.preview` 包进了 `.preview-slot`，满格只写在一条不带 dock 属性的 `.preview-slot > .preview`（0,2,0）上；底部停靠自己有一条 `.shell[data-preview="bottom"] .preview`（0,3,0），权重更高，`width: auto` 赢下来，表在 row 槽里按内容撑到 1163 px，槽只有 1047 px，右侧三个动作被槽的 `overflow: hidden` 裁掉 102 px。1.30.0 只量了槽高，没量表是否落在槽里，所以四向复测全绿也漏了。

改法：满格按档各写一条 `.shell[data-preview="right|bottom"] .preview-slot > .preview`（0,4,0），两条轴都 `100%` + `min-width: 0`，谁在这档声明过 `.preview` 尺寸都改不动它。判据第十四类 `slot-fit` 钉四件事：槽自身 `display: flex` 且 `overflow: hidden`、每档只声明自己那条轴、**每档都有一条「槽里的表满格」规则且两条轴都 100%**、渲染里真的接上了槽与 `data-squeeze`。反证三条各只红一条：删掉底部那条满格规则 / 槽去掉 `overflow: hidden` / 底部槽去掉高度。

## 批 AA · 1.30.0 窄档让位与选中两拍（2 项改 + 1 类判据）

Z2 矩阵里两个空格一次补齐。两件事同族：**同一个界面元素换「给谁多少地方」或换「谁是当前项」时的节拍**。

1. **AA1 · 预览面板跨窄档时整块让位**（`Launcher.tsx:1965` 的 `showPreview`）。现状是 `!narrow` 写在渲染条件里：窗口从 1120 拖到 660，`.preview`（`clamp(200px, 32%, 288px)`，`flex: none`）在 0 帧卸载，列表同帧长 200–288 px。改法：渲染条件只留「设置里开着预览 + 不在面板模式」，宽度由 `data-squeeze` 收放 —— 变窄时先按 `beatMs()`（`--dur-fast` 120 ms，`--ease-in-out`）收到 0 宽、收完（`beatMs() + 24`）再摘节点；变宽时以收拢态挂上、下一帧放开，宽度才有起点（`preview-in` 的 `both` 填充会一直压着 opacity，所以只收宽度与内距，不做透明度补间）。`still()` 两次都直接落终态、不留计时器。窄档下压根不挂节点（不能为了动画让常见的 660×500 窗口空跑预览 IPC）。
2. **AA2 · 设置页行悬停补节拍 + 判据第十三类 `selection-beat`**。查证结果与 Z2 矩阵的猜测有一处不同：启动器四族选中（`.row` / `.qs-dir` / `.clip-item` / `.win-item`）**早就有两拍**（进 `--dur-fast`、出 `--dur-exit`，`launcher.css:735` / `746`，注释里写明了为什么出必须先走完），缺的是判据；真正瞬切的只有设置页 `.acc-row:hover`（有底色、无 transition）。所以这一项是「补一处实现 + 把已有行为钉死」：`.acc-row` 加 `background var(--dur-fast) var(--ease)`；判据要求四族选中「进 fast / 出 exit」、`.acc-row` 悬停同族、且 `.sb-nav-item:focus-visible` 必须仍在过渡白名单的**有意硬切名单**里（K-214：焦点环来去都瞬时，加了过渡会同时出现两个环）。
3. **判据 + 三条反证**，各只红一条。门禁、出包、上机复测、台账、一次发版。

顺序：量两处基线（1.29.0 build 979）→ AA1 → AA2 → 判据与反证 → 门禁 → 官方 CLI 出包 → 上机逐帧复测 → 台账 → 发版交付。一批只出一次包。

### AA1 · 实施与读数

落地形态（比设计稿多一处、少一处）：

- 少一处：**不做透明度补间**这条写进了注释（`preview-in` 的 `both` 填充一直压着 opacity），实际只动尺寸。
- 多一处：**底部停靠（`data-preview="bottom"`）只动高度、侧边停靠只动宽度**。第一版把「收宽度」写在基类上、底部再改回 `width: auto`，过渡白名单审计立刻判「漏白名单 2 条」——同一条 `transition` 只能声明它在同一套状态里真正会变的那条轴。改成 `.shell[data-preview="right"]` 与 `[data-preview="bottom"]` 各自只碰自己那条轴后，`漏白名单 0`。

读数（1.30.0 官方产物 build 980，探针 `.tmp/aa-recheck.mjs`，CDP `Emulation.setDeviceMetricsOverride` 1120×780 ↔ 660×500，逐帧记槽宽 / 面板在否 / 列表宽）：

| 方向 | 改前（1.29.0 build 979） | 改后（1.30.0 build 980） |
| --- | --- | --- |
| 宽 → 窄 | `preview=281 → 消失`、`list=372 → 567` 在 17 ms 内一帧完成 | 槽 `195 → 184 → 135 → 69 → 32 → 13 → 3 → 0`（约 117 ms），列表 `372 → 383 → 433 → 499 → 536 → 555 → 564 → 567` 逐帧跟随；槽到 0 后 33 ms 摘节点（`beatMs()+24`） |
| 窄 → 宽 | `preview 消失 → 281`、`list 1016 → 735` 一帧完成 | 以 0 宽挂上 → `0 → 15 → 86 → 181 → 235 → 263 → 276 → 281`（约 134 ms），列表 `1016 → 1000 → 930 → 834 → 781 → 753 → 740 → 735` |
| 动效关闭（`data-anim="off"`） | — | 缩窄 220 ms 后：面板已摘、无 0 宽残槽；放大后 `slot=281` 直接到位（`still()` 走终态、不留计时器） |
| 底部停靠（`data-preview="bottom"`） | — | 槽高 `203 → 142 → 134 → 98 → 50 → 23 → 9 → 2 → 0`（约 136 ms），随后摘节点 |

两侧第一帧都还有一次 281 → 195（宽）/ 203 → 142（高）的瞬变：那是 viewport 变了、`ResizeObserver` 还没把 `narrow` 置起来之前，`clamp(200px, 32%, 288px)`、`clamp(142px, 40%, 208px)` 先按新宽度重算了一次数值。这段不是动画范围，属容器 clamp 的既有行为，未改。

### AA2 · 实施与读数

- 实现：`.acc-row` 补 `transition: background var(--dur-fast) var(--ease)`；判据第十三类 `selection-beat` 钉五件事——`.row` 入拍是 `--dur-fast`、失去选中的四族出拍是 `--dur-exit`、`.acc-row` 入拍同族、`.sb-nav-item:focus-visible` **不许**有 transition、且它必须仍在 `audit-transitions.mjs` 的有意硬切名单里。
- 三条反证各只红一条（都在当场复原后复跑为绿）：把 `.row` 入拍从 `--dur-fast` 改成 `--dur` → 红「底色没有入拍」；把出拍改回 `--dur-fast` → 红「失去选中的行没先走完」；给 `:focus-visible` 加一行 transition → 红「焦点环被补了过渡（K-214）」。
- 读数（设置页 → 索引，79 行 `.acc-row`，CDP `CSS.forcePseudoState` 强制 `:hover`，逐帧读 `backgroundColor`）：进 `透明 → 0.47 → 0.804 → 0.925 → 0.973 → 0.992 → 1`（约 89 ms，`--dur-fast` 120 ms 内），出 `1 → 0.38 → 0.14 → 0.055 → 0.02 → 0.004 → 0`（约 100 ms）。改前该行没有 transition（`settings.css` 里只有底色、无过渡声明），底色变化只有起止两帧。

## 批 Z · 1.29.0 关第二次就立刻关（1 项改 + 1 项取证不做 + 1 次普查 + 1 类判据）

批 Y 补的是「同一格里换内容」，批 Z 补的是**用户对正在退场的东西再点一次**。三件事一次做完，只出一次包。

1. **Z0 · 退场挂起期的第二次点击被吞**（`src/shared/layerState.ts:99`）。口径已拍板：**立即关闭** —— 退场一启动，这次关闭就已经决了，同一入口再点一次是「别等了，马上关」，不是撤销（要与既有的「入场未完即关＝从当前位置接着退」并列读）。改法：`set()` 的 `busy.current` 分支由 `return` 改为 `commit(null)`；`commit()` 本身先 `cancel()` 掉在跑的退场计时器，所以落终态后旧 timer 不会再把同一个层关一遍。改前必读的那条实测（批 X）：点击 t=590、层 t=707 才消失，117 ms 里按钮是死的。
2. **Z1 · 设置页行退场不接管**（取证后不做）。机制疑点原本是：`[data-arriving]` 的 `rise-in` 用 `both` 填充 600 ms，会压过 `[data-leaving]` 的 transition，导致「加了行立刻删」不淡出。真机上量完否掉了这个疑点：`rise-in` 的 keyframes **只有 `translateY`、没有 opacity**（`theme.css:465`，注释里写明了为什么不能带透明度 —— 会和父层的淡入相乘），所以行被删时 opacity 本来就是 1，transition 从 1 插值下去就是对的，不存在「先跳回满不透明」。读数（1.28.0 build 978，命令页新增行后 40 ms 点删除）：opacity `1 → 0.91 → 0.7 → 0.416 → 0.074 → 0`，高度 `56.5 → 51.8 → 39.9 → 23.7 → 4.2 → 2`，两拍之间无回跳。记账：K-261（`wontfix`）。附带量到的 2px 残留（行收完停在 2px，border 不被 `max-height` 裁掉，commit 后整行随即卸载）记 K-262 `deferred`。
3. **Z2 · 形态 × 判据覆盖矩阵**（下方表）。结论先给：现有 12 类判据（14 个 kind、9 个文件）**全部只认「层 / 条 / 块 / 行 / 值」五类容器的进出与换值**；三个常见形态在这个产品里没有对象（提示、拖拽、无自绘 tooltip），**两个形态是真缺口**：窄档换形、选中/焦点迁移。下一批从这两个里挑，建议先做窄档（默认窗口就是 660×500 的窄档，代价最小、读数最实）。
4. **判据补第十二类 `close-ack`**：`set()` 的 `busy` 分支要么 `return` 吞点击、要么还在等剩余节拍 —— 两者合并成一条报（同一件事的两面，分开报会让人以为是两个问题）；另加「`commit()` 必须停掉在跑的退场计时器」。三条反证各只红一条（改回 `return` / 整段删掉 / 删掉 `cancel()`）。

### Z2 矩阵：形态 × 谁认领

判据列用 `audit-beats.mjs` 的 kind、「过渡」列指 `audit-transitions.mjs`（批 N 的属性白名单）。

| # | 形态 | 认领 | 覆盖程度 | 证据 |
| --- | --- | --- | --- | --- |
| 1 | 层（菜单 / 哈希 / 动作 / 重命名 / 新建 / 确认 / 窗口菜单）进出 | `layer-no-exit`、`exit-curve`、`interrupt-restart`、`close-ack` | 结构 + 真机读数 | `layerState.ts`、7 处 scrim `data-leaving` |
| 2 | 条（折叠条 / toast / 更新面板）收放 | `strip-no-fold`、`single-beat` | 结构 | `launcher.css`、`UpdateActions.tsx` |
| 3 | 行（列表行）进出 | `exitRow` + 第 6 类 | 结构 | `motion.ts:448`、`Settings.tsx:76` |
| 4 | 块（同格换内容 / 整层位移） | `reflow-hand-over`、`opacity-only`、`mount-no-beat` | 结构 + 逐帧 | 批 Y 三处 |
| 5 | 值（文字换字 / 计数换值） | `value-no-beat`、`single-beat` | 结构 | `theme.css` 换值块 |
| 6 | 滚动（按距离分档） | `dead-token`、`single-beat` | 只认令牌使用 | `beatMs()`、`walkTo()` |
| 7 | 窄档 / 窗口缩放（宽档缩到 660×500） | **无** | **缺口**：预览面板消失、行换布局都是 0 帧完成，判据一条也没有 | `Launcher.tsx:1998` 的 `data-narrow` 只有一处 |
| 8 | 选中 / 焦点迁移（↓/↑ 换行） | **无** | **缺口**：启动器选中块靠 `data-selected` 瞬切（`launcher.css:713`），设置页只有 3 条静态 `focus-visible` outline（`settings.css:28/216/397`），都不在节拍里 | 同上 |
| 9 | 悬停 | 过渡白名单 | 只认属性，不认节拍 | `audit-transitions.mjs`、32 处 `:hover` |
| 10 | 提示 | — | **无对象**：全用原生 `title`（启动器 5 处、设置页 53 处），没有自绘提示可管 | `Select-String 'title=\{t\('` |
| 11 | 拖拽 | — | **无对象**：源码 0 处 `onDragStart` / `draggable` / `onDrop` | 同上 |
| 12 | 动效关闭（`data-anim="off"` / 减少动效） | `ignores-still` | 结构（每类动画都要读 `still()`） | `motion.ts` |

## 批 Y · 1.28.0 同一格换内容（3 项改 + 1 类判据）

批 X 补的是「两拍之间」，批 Y 补的是另一半：**格子没动、格子里的东西换了**。三处都在现有代码里指得到位置，基线先量再改（1.27.0 build 977，1120×780，CDP 逐帧）。

1. **切面板时面板内容是硬换的**（`Launcher.tsx:2105` 的 `.body`）：外壳已由 `arriveFlight()` 接管（1.26.0），但 `mode` 一变，`body` 里的子树整块卸载重挂，内容区自己一帧换完 —— 外壳在飞、内容已经换好，读起来像「盒子动了、里面早换过了」。改法：把 `ghostPane()` 的思路泛化到任意容器（`ghostBlock(el)`），切 `mode` 前按 `.body` 的可见框裁一张旧内容克隆，走 `--dur-exit` / `--ease-exit` 退场，新内容按 `--dur` 起；`still()` 不画。
2. **筛选一变，行集整片重排**（`Launcher.tsx:1037` 的 `rows` / `2323` 的 `g.rows.map`）：出集的行直接卸载、入集的行重挂播 `row-in`（`launcher.css:858`），列表高度与滚动位置在 0 帧里换掉 —— 1.22.0 的 `exitRow()` 只用在删除单行上，没用在筛选上。改法：仍在集内的行保持 key 不动（不重挂、不重播入场）。**口径收缩（Y0 量完改的）**：原计划的「只对出集行逐个 `exitRow()` 收高后再提交新行集」不做 —— 基线读数是一次筛选（`a` → `ab`）有 52 行进、52 行出，逐个收高等于每敲一个字 52 行同时塌陷，正是 K-186 写死的口径（筛选是 churn，不是 departure，动画化它就是 1.10.0 被到达窗口修掉的那个 bug）；何况换集时列表高度与滚动位置本身就是整片换掉，收高救不回。真因也不在行 key（行一直是 `key={h.id}`），而在外层分组盒 `head:${raw}:${i}` 带索引：索引一动整盒重挂、盒里的行全部重建（60 行只活下来 8 个）。所以只改 key 取法。
3. **预览面板同格换内容时下方块一帧位移**（`launcher.css:943` 的三个 `swap-in`）：1.24.0 只给了块自己「到位」的节拍，但 `.thumb` 有无、`.meta` 行数不同会让下面的块一层位移在 0 帧里发生。改法：`.preview` 内包一层 `.preview-stack` 做 FLIP（换选中前量旧 `rect`，commit 后量新 `rect`，先按差值反向位移再 `animate` 到 0，时长 `--dur`、曲线 `--ease`）。
4. **判据补第十一类 `reflow-hand-over`**：`.body` 换 `mode` 前必须有 `ghostBlock()`；筛选路径必须「保 key + 只对出集行 `exitRow()`」（出现整集合重新 map 即红）；`.preview-stack` 必须成对记录新旧 `rect` 且曲线/时长走令牌。三条反证各只红一条。

顺序：先量三处基线（同一份官方产物、三个探针）→ Y1 → Y2 → Y3 → 判据与反证 → 门禁 19 项 → 出包 → 上机逐帧复测 → 台账 K-257…K-259 → 提交/发版/交付。一批只出一次包。

## 批 X · 1.27.0 三处交接（3 项改 + 1 类判据）

前九类判据问的都是「有没有这一拍、这一拍走哪条曲线」，问不到**两拍之间那一格**：旧内容先消失、新内容后起来。三处基线都在 1.26.0 官方产物（build 975）上量到，不是推测。

1. **切页旧页留影子**：`.sb-pane` 以页 id 作 key，旧 pane 卸载、新 pane 从 0 起，`t=60 ms` 旧页已不在 DOM 而新页还是 0 —— 内容区空一拍。改法：离开的一页留一张 `ghostPane()` 克隆（摘 id、`inert`、裁到 `.sb-content`），按 `--dur-exit` / `--ease-exit` 飞走；`showPage()` 统一入口，`scanAll` 的全页走查仍直写 `setActive`。
2. **提示换字宽度带一拍**：文案与盒子一次 commit 换掉（86 → 122 px，两边各弹 18 px）。改法：`widthFlight()` 用换字**前**量到的旧宽插值 `width`，期间 `text-overflow: clip` 让开省略号。
3. **退场从原处起**：`fade-out` 只写终态，入场没走完就关会先跳回 1.000。改法：`setLeaving(true)` **之前** `opacitySnapshot()` 记下真实起点，`exitFromHere(el, from)` 从那里接管。

判据补第十类 `hand-over`（影子必须 clone / 摘 id / 带 `pane-ghost` / 裁到滚动容器；两处提示必须量旧宽并挂 `ref`；`widthFlight` 必须插值宽度并让开省略号；`exitFromHere` 必须收 `from` 且快照在属性落地之前）。验证：三处真机逐帧读数 + 三条反证各只红一条。

## 批 V · 1.25.0 数一遍与筛一下（4 项改 + 2 类判据）

批 U 把「换值」这一族判据立起来了，但只覆盖启动器的五个值块。这轮把同一族推到**设置页与首页的清单**，并补上同族里最容易被漏掉的形态：**清单上方的那一行计数不是值块，是条——它一出现/消失，下面的行就整片挪一次**。

立项依据（读代码得到，不是猜）：

- `Settings.tsx:2873` 的 `ListFilter` 把计数写成 `{count && <span className="list-count">{count}</span>}`：没有筛选词时整块不存在，一敲字才挂出来；此后每次按键是同一节点换文本（无 key，不重播）。调用点四处：收藏（2845）、网页搜索引擎（3000）、自定义命令（3259），文案都是「显示 {n} / {total} 条」。
- `Settings.tsx:2622` 的 `已启用 {m}/{n}`（发布分组）、`2673` 的 `共 {n} 项`（排除目录）同族：开关一动、目录增删，数字硬换。
- `Launcher.tsx:2090` 的 `.fav-head .n` 是收藏数量，`2088` 的整块 `{favHits.length > 0 && …}` 是条件渲染——收藏清空时整条带卸载，下面的结果列表一帧上移（与 K-245 同形，只是条在首页）。
- 批 U 新立的 `value-no-beat` 清单只认启动器那五个 class，设置页一处都没覆盖；「条必须常驻收放」这条口径目前也没判据，只靠人读 K-245 的教训。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| V1 | K-246 设置页四处清单计数（收藏 / 搜索引擎 / 自定义命令 / 排除目录）筛选时硬换字，且「有没有筛选词」决定这一块在不在 | 计数改成常驻 `.list-count` + 内层 `.list-count-v` 以文字作 key 播 `swap-in`；无筛选词时 `data-empty` 收成 0 宽 0 透明（不是卸载），工具行不跳 |
| V2 | K-247 两处「已启用 m/n」「共 n 项」是同一族的值块，批 U 清单没管到 | 两处数值以值作 key；`.acc-meta` 宽度变化走 `--dur-fast`，不推挤同行文案 |
| V3 | K-248 首页收藏带 `.fav-head .n` 换数无节拍，且收藏清空时整条卸载、列表一帧上移 | `.fav-block` 常驻、`data-empty` 按高度收放（同 K-245 口径）；`.fav-head .n` 与卡片数量都以值作 key |
| V4 | K-249 搜索态 ↔ 结果态切换（空查询首页 → 有查询结果）是否有节拍，先量后判 | 用 1.24.0 官方产物量：敲第一个字与清空查询两种方向，行/块是否有入场与离场帧；无帧则按「层切换」补，有帧则记读数不改代码 |
| V5 | 判据只覆盖启动器五个 class，且「条」的形态没有判据 | 第七类 `value-no-beat` 清单扩到 `.list-count-v` / `.acc-meta` / `.fav-head .n` 并加扫 `Settings.tsx` + `settings.css`；新增第八类 `strip-no-fold`：`qs-head` / `fav-block` / `list-count` 三个条类节点不得条件渲染，必须带 `data-empty` |
| V6 | 判据扩了但没人反证过，会不会假绿 | 三条反证各跑一遍：摘掉一处 `.list-count-v` 的 key、把 `.fav-block` 改回 `&&` 条件渲染、删掉 `.fav-head .n` 的 key；每次只许红对应一条 |

顺序：先量 V4 的基线（它决定要不要改代码）→ V1、V3 先落地（形态最像已修过的 K-245）→ V2 → 判据 V5 → 反证 V6 → 门禁 → 官方 CLI 出包 → 真机读数 → 文档与台账 → 提交 / tag / Release / 便携 zip。

不做（本批明确排除）：筛选时结果行的逐行离场（那是过滤，不是删除；批 S 已定口径「删除才走 exitRow」）；`.list-count` 之外的工具行排版改动；任何皮肤差异。

读数（V4 基线，1.24.0 build 967，窗口 1120×780）：空查询 `.fav-block` 高 80 px、`.row` 16 条、`.list` top 74.6；敲第一个字 `k`，**首个采样点（12.8 ms）收藏带已是 null**，`.row` 16 → 22 → 60、首行 `animationName: row-in`；清空查询 72.2 ms 那一帧 `.row` 60 → 16 且 `.fav-block` 直接 80 px（无任何生长帧），`.list` top 74.6 → 158.4。结论：**行的入场节拍是有的，缺的只有那条带的让位**，与 V3 合并处理，本批不改行。

读数（V1 / V2 / V3 改后，1.25.0 官方 CLI 产物 build 971，同窗口）：

- 收藏带折叠（敲 `k`）：80 → 42.9 → 38.7 → 31.6 → 14.1 → 9 → 5.7 → 3.5 → 2.1 → 1.3 → 1.0 px，`.list` top 121.4 → 75.6，11 个采样点、约 190 ms 走完（`--dur`）。清空：1.0 → 2.5 → 8.6 → 22.3 → 40.7 → 55.2 → 64.7 → 71 → 75.2 → 77.8 → 79.3 px，`.list` top 75.6 → 157.7。**两个方向都是连续帧，不再是一帧 80 px。**
- 第一版读数暴露两处残余：折叠后停在 **8.8 px**（`.fav-inner` 的上内距不会被 `overflow: hidden` 裁掉），收完之后列表比无带基线低 **1 px**（`border-bottom` 的宽度仍在）。改法：上内距挪到 `.fav-head`、空态 `border-bottom-width: 0`。二版读数收到 1.0 px / 75.6（1 px 是同一帧里翻掉的边框，肉眼不可见）。
- 清单计数（自定义命令页，`显示 9 / 13 条`）：`data-empty` 由 true → false，宽 0 → 9 → 50.7 → 71.6 px（约 120 ms，`--dur-fast`），内层 `.list-count-v` 每次改字 `animationName: swap-in`；清空时宽度当帧回 0、透明度 120 ms 淡出，右侧无内容被推。
- 索引页四处 `.acc-meta`：「已启用 8/8」点掉一个 →「已启用 7/8」，`.acc-meta-v` **节点重挂**（`remounted: true`）、`getAnimations()` 首帧 `swap-in` t=0、`transform: translateY(2px)`。
- 收藏夹 / 搜索引擎两页在清空态下 `showFilter` 为 false（列表短于阈值时不出筛选行），量不到 `.apps-filter`；同一个 `ListFilter` 组件在自定义命令页取到读数，另两处由静态判据覆盖。

## 批 U · 1.24.0 原位换值（3 项改 + 1 项同族缺陷 + 1 类判据）

用户点名继续交互动画。前六类判据问的都是「有没有东西来、有没有东西走」，问不到第三种变化：**块没动、没来也没走，只是里面的字换了**。基线（1.23.0 官方 CLI 产物）实测：用 ↓ 换一行，`.preview .hero` / `.preview .meta` / `.meta .v` 的 `animationName` 全是 `none`，两个采样点之间姓名、大小、路径已经整块换掉；底栏 `60 / 30,758 条 · 82 ms` 换成 `60 / 110 条 · 74 ms` 同样零帧。同一批在真机上量到第三个同族问题：快速切换的分组标题是 `{qsHeadText && <div>}`，查询一开它就卸载，下面的列表一帧上移 32 px。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| U1 | K-242 预览面板换选中行时身份块同帧换字，没有落位 | 4 个 `.hero`、3 个 `.meta`、1 个 `.thumb` 以 `hit.id` 作 key；CSS `.preview .hero/.thumb/.meta` 走 `swap-in`；只位移不带 opacity —— `.preview` 首帧正在播 `preview-in`，两层 opacity 会相乘（K-240） |
| U2 | K-243 快速切换的分组标题换句子时硬替换 | 标题文字层 `.qs-head-text` 以文字作 key，CSS 走 `swap-in` |
| U3 | K-244 底栏计数（条数 / 索引数）换成另一个数时没有节拍 | 计数包进 `.stat-live`，key 取 `rows/total/ms` 与 `state/shownCount`；状态点留在外面，自己走 `pulse`，不参与重挂 |
| U4 | K-245 分组标题卸载时列表一帧跳 32 px（与 1.23.0 的更新条同族） | `.qs-head` 常驻，`data-empty` 时 `height: 0` + `opacity: 0`，高度与透明度走 `--dur` / `--dur-exit`；文字层的 key 不放在标题本身，否则重挂会吃掉高度过渡 |
| U5 | 原位换值没有判据，只能靠人眼 | `audit-beats.mjs` 第七类 `value-no-beat`：值块清单（`hero` / `thumb` / `meta` / `qs-head-text` / `stat-live`）逐个要求「同 className 同标签的元素带 `key=`」，CSS 侧要求 `.preview .hero`、`.preview .thumb`、`.preview .meta`、`.qs-head-text`、`.foot .stat-live` 五条规则声明 `animation: swap-in`，且 `theme.css` 有该关键帧；清单里任一条一个都没命中即自检失败 |

真机读数（同一台 MS-7B54，官方 CLI 产物 1.24.0 build 966，窗口 1120×780 下打开预览）：

| 项 | 1.23.0（基线） | 1.24.0 |
| --- | --- | --- |
| 预览换选中 · `.hero` / `.meta` | `animationName: none`，两帧之间姓名与路径已换 | `swap-in`：translateY 2 → 0.750（10.1ms）→ 0.279（26.4）→ 0.104（43.1）→ 0.035（60.6）→ 0.009（76.7）→ 0.001（93.2）→ 0（126.6），opacity 全程 1 |
| 底栏计数 · 多打一个字符 | `60 / 30,793 条 · 79 ms` 直接变成 `60 / 620 条 · 15 ms` | 新值帧在 65 ms 落屏，`swap-in`：2 → 0.762（81.4）→ 0.287（98）→ 0.106（116）→ 0.036（131）→ 0.009（148）→ 0（198.2） |
| 分组标题 · 查询一开（收） | 标题同帧消失，`.list-wrap` top 76 → 44（一帧 32 px） | 标题高 32 → 31.4 → 28.9 → 23.4 → 15.9 → 10 → 6.2 → 3.6 → 1.9 → 1，`.list-wrap` top 76 → 75.4 → 72.9 → 67.4 → 59.9 → 54 → 50.2 → 47.6 → 45.9 → 45，逐帧跟随 |
| 分组标题 · 清空查询（放） | 标题同帧装回 | 高度 1 → 3.1（32）→ 8.7（48.7）→ 16.1（65.3）→ 22（82.4）→ 25.8（98.8）→ 28.4（115.9）→ 30（132.1）→ 31.1（148.8）→ 31.7（165.6）→ 32（182.1），`listTop` 45 → 76 同步；文字层 `swap-in` 2 → 0.286（32）→ 0（132） |

判据反证（两处都在副本上做，避免 `git checkout` 连带回滚同文件其他改动）：摘掉 `.preview .meta` 一处 `key` → `[value-no-beat] 第 3047 行的「meta」没以值作 key`、exit 1；把 `.qs-head-text` 的 `animation: swap-in` 删掉 → `[value-no-beat] .qs-head-text 没有声明 animation: swap-in`、exit 1，写回即绿。

发版产物是 build 967（源码复原后重出，与 966 行为一致）：预览换选中 2 → 0.713（19.2）→ 0.245（37.3）→ 0.087（55.2）→ 0（125.8），底栏新值帧 123.6 ms 落屏、2 → 0.722（140）→ 0（244）；门禁 19 项全绿 106.3 s（本机缓存命中，rust-test 54.4 s）。

坑台账：本批入库 **DT-2293**（「同位置换值」在 React 里是节点复用，CSS 写了 `animation` 也不会重播；判据必须盯 `key=`，且 key 要落在换值那一层）、**DT-2294**（`git checkout -- <path>` 从索引覆盖工作区，会把同文件所有未提交改动一起回滚——反证只在 `Copy-Item` 副本上做）。

## 批 T · 1.23.0 层与条的退场（4 项改 + 1 类判据）

用户点名继续交互动画。立项核了四项，三项不成立并留了反证：结果列表键盘选中态（`.row` 基线与「跟随者」规则 K-212 起就成对）、复制/回车反馈（复制类动作全走 `showToast`，toast 已有三档）、快捷键/帮助浮层入场（`.scrim` 有 `fade-in`、`.actions` 有 `pop-in`）。成立的是**关掉时没有任何节拍**：全仓七个浮层（`menuOpen` 更多菜单、`action` 行操作、`winMenu` 窗口操作、`newFolderModal`、`renameModal`、`confirmSheet`、`hashModal`）都是 `{x && <div className="scrim">…}`，关闭路径 `setX(null)` 一次提交、节点即消失，入场帧在画面上找不到对手；另有一条**挤压内容的条**：`.upd-panel` 更新条 `dismissUpdate()` 直接把状态置空，31–40 px 的条消失时整个列表上移同样的高度、零中间帧（与批 S 删行同形，形态是「条」而不是「层」）。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| T1 | K-238 七个浮层关掉时同帧消失，遮罩与面板都没有离场 | 七个状态改走 `useLayerState`：`set(null)` 先打 `leaving` 再按 `exitMs() + 24` 提交；`still()`（`data-anim="off"` / 减少动态）直接提交；`set(truthy)` 取消挂起的退场，避免把刚打开的层关掉 |
| T2 | K-239 更新条 31–40 px 一次消失，列表上方同帧上移 | `dismissUpdate()` 改「打 `updLeaving` → `exitRow(el, finish)`」，`finish` 里才清记录与状态；`max-height` 走 `--dur-exit` |
| T3 | K-240 面板在已经淡的遮罩里再淡一次（两层 opacity 相乘） | `.actions` 的 `pop-in` / `pop-out` 只留 `transform`；opacity 只由遮罩一层承担 |
| T4 | K-241 校验和卡片退场帧丢掉 `translate(-50%,-50%)`，卡片会跳半张牌 | 卡片用自己的 `card-out`，起止帧都带居中位移；它是遮罩的兄弟节点，所以 opacity 由它自己承担 |
| T5 | 层与条的退场没有判据，全靠人眼 | `audit-beats.mjs` 第六类 `layer-no-exit`：`Launcher.tsx` 里 class 词命中 `scrim` / `upd-panel` 的 `<div>` 必须带 `data-leaving=`，且 CSS 里要有对应的 leaving 规则与 `fade-out` / `pop-out` 关键帧；一个都没找到时自检报错，防止选择器写错静默通过 |

真机读数（同一台 MS-7B54，官方 CLI 产物 1.23.0，窗口 660×500）：

| 项 | 1.22.0 | 1.23.0 |
| --- | --- | --- |
| 更多菜单 · Esc 关 | 同帧消失（`setMenuOpen(false)` 一次提交） | 遮罩 `fade-out`：1 → 0.788（14.9ms）→ 0.255（31.5）→ 0.055（48.1）→ 0（81.7）→ 移除 115 ms；面板同拍缩落 |
| 更多菜单面板矩形 | — | 320×303 @ (170,99) → 318×301 → 311×294 → 307×291 @ (176,110)，`transform` scale 1 → 0.96、`translateY` 0 → 5.76 |
| 面板自身 opacity | 与遮罩相乘（读 0.788 时实际约 0.62） | **恒为 1**，由遮罩单层承担（T3 前实测 `peerOpacity` 逐帧等于遮罩值） |
| 行操作面板 · 点遮罩关 | 同帧消失 | 遮罩 0.791（16.7）→ 0.256（33.3）→ 0.055（49.9）→ 移除 116.8 ms |
| 校验和卡片 · 点关闭 | 同帧消失 | 560×158 @ (50,171) → 543×153 @ (58,173) → 538×152 @ (61,174)；`translate(-280,-79)` 全程不变、scale 1 → 0.96、opacity 1 → 0.785 → 0.252 → 0，移除 121.9 ms |
| 校验和卡片（若沿用 `pop-out`） | — | `from` 帧是 `matrix(1,0,0,1,0,0)`，卡片会从 (50,171) 跳到 (330,250)：右移 280 px、下移 79 px |
| 更新条 · 点关闭 | `setUpdateFound(null)` 一次提交，列表同帧上移 39 px | 条高 31 → 25 → 8 → 2 → 0（2.4 / 16.9 / 33.6 / 50.3 / 67 ms），列表 top 197 → 188 → 167 → 160 → 158，移除 117 ms |
| 门禁 | 19 项 | 19 项（`beats` 由 5 类扩到 6 类；`motion` 106 条状态属性 · 漏白名单 0 / 有意外 3 条为既有 K-214 与静态属性） |

判据反证：把校验和遮罩上的 `data-leaving={hashLeaving …}` 删掉 → `[layer-no-exit] 第 2812 行的「scrim」没有 data-leaving`、exit 1，写回即绿。另有两处只有上机才看得见的偏差，都按读数改掉：面板透明度与遮罩相乘（T3 前 `peerOpacity` 逐帧等于遮罩 opacity）、校验和卡片的 `pop-out` 起帧 `transform: none` 会抹掉居中位移（T4）。

坑台账：本批入库 **DT-2273**（「浮层关掉要有节拍」不能只查 CSS——`{x && <div>}` 的关闭路径在 React 侧，CSS 里写多少 `fade-out` 都不会被触发，判据要落到「节点上有没有 `data-leaving`」）、**DT-2274**（同一个动画里 `transform` 是整值替换：起帧写 `none` 会把元素原本的 `translate(-50%,-50%)` 一起抹掉，居中卡片于是在退场时跳半张牌；读矩形才看得出，读 `transform` 只能看到 `matrix(1,0,0,1,0,0)` 这种「看起来没动」的值）。

## 批 S · 1.22.0 列表行的进出节拍（3 项改 + 1 类判据补洞）

用户点名继续交互动画。立项先核四项，两项不成立：footer 的「撤销条 ↔ 设置实时保存」切换（`.sb-footer .undo` 已有 `undo-in`，footer 定高 52 px 不撑高）、预览面板重挂与逐选淡入（K-201 已否决）。成立的是**设置页四个列表的删行没有任何离场**：`excludeDirs`（排除目录）、`favorites`（收藏）、`webEngines`（搜索引擎）、`customCommands`（自定义命令）全是把更短的数组直接写进设置，1.21.0 实测删一行时下一行在同一帧里顶上 63 px（57 行 + 6 间距），零中间高度。launcher 的剪贴板与窗口面板早有 `exitRow` + `data-leaving`，设置页一直没接。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| S1 | K-234 四个列表删行无离场，下一行同帧顶上 63 px | 行上带 `data-leave-id`，删除走 `leaveRow(id, commit)` → `exitRow` 先塌陷 `--dur-exit` 再提交；57 px 行必须有多帧中间高度，下一行分帧跟随 |
| S2 | K-235 新增行硬插入 | 新增后 `arriveRow(id)` 打 `data-arriving`，CSS 走只位移的 `rise-in`（不叠 opacity，避开 K-227 的乘法）；多选只让第一条升，避免整列一起动 |
| S3 | K-235 附带：撤销回填的行同样硬出现 | 四条 `offerUndo` 回填路径都补 `arriveRow`，回到原位即带同一拍 |
| S4 | K-236 footer 撤销条落回时「设置实时保存」硬跳 | `.sb-footer .save-state` 与撤销条共用 `undo-in`，交接读成一次换位 |
| S5 | K-237 节拍判据漏掉「条件成立后隔注释再挂载」 | `MOUNT_RE` 允许条件与元素之间夹 `//` 注释；补洞后新命中 1 处（Launcher 副行）按实际给归属，其余仍绿 |

真机读数（同一台 MS-7B54，官方 CLI 产物，设置页「自定义命令」13 行、删第 2 行、行高 57 px、下一行 top 395）：

| 项 | 1.21.0 | 1.22.0 |
| --- | --- | --- |
| 被删行高度 | 同帧 0（一次写完） | 4–5 帧：57 → 45 → 14 → 3 → 2 → 移除（采样 1.2 / 3.3 / 20.1 / 36.6 / 53.3 ms） |
| 下一行 top | 395 → 332，**同一帧 63 px** | 395 → 384 → 353 → 342 → 341 → 331，逐帧跟随 |
| 撤销条 | `undo-in` | `undo-in`（不变） |
| 撤销回填的行 | 硬出现 | `data-arriving="true"`，`animation-name: rise-in` |
| 「设置实时保存」回落 | 无动画 | `animation-name: undo-in` |
| 门禁 | 19 项 | 19 项（`motion` 105 条状态属性 · 漏白名单 0 / 有意外 3 条为既有 K-214 与静态属性） |
| 性能（空闲窗口） | 可输入 1425 / 键入 8.6 / 后端 5 / 索引 1543 ms（基线） | 931 / 7.8 / 4 / 1328 ms，全在 25% 容差内 |

判据反证：把 S1 的 `transition` 里的 `background-color`、`box-shadow`、`padding` 删回只有 `padding-block` → `motion` 报 3 项漏白名单 exit 1（`.acc-row:hover → background`、`.list-row[data-tone=warn] → box-shadow / padding-left`），写回即绿。S5 的反证是把 `MOUNT_RE` 里那段注释分支拿掉 → Launcher 副行那条命中消失（判据退回旧盲点），保留即报 1 项并要求归属。

坑台账：本批入库 **DT-2248**（合成删除探针无法验证离场——直接 `el.remove()` 绕过了 `exitRow`，读到的永远是 0 帧；必须点真实删除按钮才量得到新路径），并再次复现 **DT-2247**（性能冒烟在 CPU 100% 时给出 2011 / 3035 ms 的假红，等到 CPU < 20% 的窗口重跑得 1493 ms）。

## 批 R · 1.21.0 挂载族出入场（3 项改 + 1 类判据 + 1 个共享组件）

立项时核了四个候选，只留一个：面板退场（依据 `theme.css` 里「只演入场层」的注释——两层都透明叠在同一画布，交叉淡会两套文字互穿）、结果 0→N 高度跳变（列表 flex 定高，0 命中走 `.list:has(> .empty)`，高度不变）、提示条叠加（已有单通道 + `toast-renew` + seq 键控）都不成立；成立的是设置页分区展开无归位，且**同形态五处**（预设分组、自定义目录、发布条目、历史整块、minor 线分组）全是 `{open && <div>}` 挂载。于是主题从「一处修」改成「挂载族统一」。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| R1 | K-231 折叠走挂载：展开瞬间高度一步到位，箭头还在半途 | 五处共用 `Collapse`：常挂子节点 + `inert` + `grid-template-rows` 过渡；展开与收起都必须多帧；箭头与高度同帧 |
| R2 | K-232 空态与无结果硬出现 | 用只有位移的 `rise-in`（不叠 opacity，避开 K-227 的乘法）；只给列表直属空态与设置页 0 命中，会在动的层不再淡 |
| R3 | K-233 块级条件渲染 71 处无归属 | 派生判据进 `audit-beats.mjs` 第五类：字面量 class 在 CSS 池里声明了 `animation` 即通过，否则要求 `beat:(mount|collapse|instant)`，`instant` 必须带理由 |
| R4 | 折叠容器的裁剪方式 | `.collapse-in` 用 `overflow: clip` 而非 `hidden`（`hidden` 会建滚动容器、锁死内部 sticky）；真机验证吸顶仍夹紧 |
| R5 | K-231 附带：折叠态里的控件仍能被 Tab 摸到 | 收起时内层 `inert`（React 18 用 `setAttribute`，写成 prop 会渲染成 `inert="false"` 仍然 inert） |

真机读数（同一台 MS-7B54，官方 CLI 产物，同一个 67.7 万条索引，设置页第一个分组）：

| 项 | 1.20.0（挂载） | 1.21.0（`Collapse`） |
| --- | --- | --- |
| 展开 | 42 → 304 px，**1 次写入 / 0 ms**，首帧即 304 | 12 次写入 / 167 ms / 最大单帧 61 px，曲线 42→47→67→113→174→222→254→274→288→297→302→304 |
| 收起 | 304 → 42 px，1 次写入 | 11 次写入 / 150 ms / 最大单帧 61 px，304→299→279→233→172→124→92→72→58→49→44→42 |
| 箭头 | 收起首帧已在 0.647 处半途（本体早完事） | 旋转角度与高度逐帧同拍 |
| 四皮肤闭合高度 | — | fluent 57 / apple 62 / material 56 / ant 42，展开后 430 / 344 / 416 / 304，收起均回原值 |
| 吸顶分组头 | — | 滚动 1700 → 2600 时组头顶边恒 0（夹紧），`overflow: clip` 未破坏 sticky |
| 动效开关 | — | `data-anim="off"` 时折叠 42 → 304 在 30 ms 内一步到位，`rise-in` 的 `animation-name` 为 `none` |
| 门禁 | 19 项 | 19 项（`beats` 判据 4 类 → 5 类，不新增项） |

判据反证：删掉 Launcher 里 3 处 `beat:instant — 元信息行是值，不是层` → 审计报 3 项 `mount-no-beat`、exit 1；写回即绿。71 处里 8 处因自带 CSS 动画自动转绿，42 处需处置，实写 34 条标记（Launcher 11 / Settings 18 / UpdateActions 5）。

坑台账：本批入库 **DT-2246**（常挂子节点的折叠容器让探针把「已收起」读成「已展开但看不见」——吸顶结论被污染 6 次，改断言容器 `data-open` 与包裹高度后才拿到正面读数）、**DT-2247**（性能冒烟紧跟构建跑会假红：可输入 5149 ms / 索引就绪 3957 ms，等 20 s 重跑全部进容差）。性能读数最终值：可输入 1583 / 键入 p50 8.3 / 后端 p50 4 / 索引就绪 1496 ms。

## 批 Q · 1.20.0 交互动画（4 项改 + 1 个审计器自纠）

主题由用户指定为交互动画。开工先量：卡片节拍 `0 → 0.46(17ms) → 0.72(36ms) → 1.00`；面板切换 `.body` `0.00(1ms) → 0.63(19ms) → 1.00(125ms)`、行常驻，据此否掉「把面板入场起点从 0 抬到 0.45」（首帧 1 ms 采样为 0，下一帧已 0.63，不存在空白帧）。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| Q1 | K-227 首屏两层淡入（卡片 190ms × 行 190ms 错峰）相乘 | 一次到达只由一层承担透明度；换面板与空态↔结果翻转仍开窗 |
| Q2 | K-228 一步一行与跨屏行走共用 120ms | 超过一屏走 `slowMs()`（280ms），一屏以内仍 `beatMs()`；档位按视口算，不写死像素 |
| Q3 | K-229 切页回位跑指针节拍；`scrollQuiet` 用布尔导致连切误记 | 回位跑 `layerMs()`；安静窗口改代次令牌，只有当前代次能关窗 |
| Q4 | K-230 节拍三件事无判据 | 死令牌 / 单节拍 / 整层入场起帧位移 / 尊重 `still()` 四类判据进 `audit-beats.mjs`，门禁 18 → 19 |
| Q5 | 审计器自纠 | 反证必须真红：`to { transform: none }` 曾被当成「有位移」，改成只读 `from` 帧 |

真机读数（同一台 MS-7B54，官方 CLI 产物，同一个 67.7 万条索引）：

| 项 | 1.19.0 | 1.20.0 |
| --- | --- | --- |
| 应用页 End 跨屏行走（237 行 / 8,331 px） | 9 次写入 / 128 ms / 最狠一帧 4,586 px | 19 次写入 / 284 ms / 最狠一帧 1,930 px |
| 卡片节拍 | `0 → 0.46 → 0.72 → 1.00`，行同步错峰淡入 | 同曲线，行不再参与淡入 |
| 可输入 / 键入 p50 / 后端 p50 / 索引就绪 | 1425 / 8.6 / 5 / 1543 ms（基线） | 1143 / 8.1 / 4 / 1577 ms（全部在 25% 容差内） |
| 门禁 | 18 项 | 19 项（新增 `beats`） |

## 批 P · 1.19.0 开机后可搜时间（3 项改 + 1 个迁移修正 + 1 条基线门禁）

`qs.log` 给出的量级：`setup: index loaded=Some(7) count=677234 in 1121–1534ms (boot 1873–2450ms)`，即开机后约两秒内搜索是空的（hint=indexing）。成本全在 `load()`：整块 `fs::read` 19.9 MB → 单条 deflate 流边解压边 msgpack 解码 67.7 万条。另一处小缺陷在首查：`search: first "doc" … arena=68.8`（其余 0.0），arena 建在 `loading=false` 之后。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| P1 | K-224 索引加载单流串行解，1.1–1.5 s 才可搜 | 持久化格式分段（64k 条/段）、解码并行且顺序不变；读入与解码耗时各自落日志；文件体积不显著变大 |
| P2 | K-225 arena 预热落在首查上（70 ms） | 预热必须在 `loading` 清掉之前完成，用户可搜时不再付这笔钱 |
| P3 | K-223 格式升到 v8 会把 v7 文件判过期、开机整盘重建 | 只有比本版新的格式才拒绝解码；旧格式照读，后台改写成新格式；升级启动不重建 |
| P4 | K-226 读数只打印不判定 | `docs/perf-baseline.json` + `perf-smoke --check` + 基线自测 + 门禁一步 |
| P5 | 载入路径的可测性 | `load` 的三条格式分支与分段边界有单测；`--check` 有反证路径 |

真机读数（1.19.0 官方 CLI 产物 vs 1.18.0，同机同 67.7 万条索引串行跑，`node scripts/perf-smoke.mjs <exe> --burst`）：

| 项 | 1.18.0 | 1.19.0 |
| --- | --- | --- |
| 索引加载（`load`） | 1469 ms | 557 ms（read 9 / decode 308） |
| 索引就绪（boot 时点） | 2394 ms | 1543 ms |
| 索引文件 | 19,975,967 B（KST6 单流） | 19,976,481 B（KST8，12 段） |
| 保存 | — | 111 ms（并行编码 101 + 落盘 10） |
| 可输入 | 1178 ms | 1425 ms（WebView2 冷启主导，区间重叠，本批不对它下结论） |
| 键入→首行换 p50 / p95 | 11.5 / 26.5 ms | 8.6 / 34.5 ms |
| 后端搜索 p50 / p95 | 4 / 102 ms | 5 / 143 ms |
| 滚动帧 max / 长任务 | 18.6 / 0 | 18.5 / 0 |
| 连打「chrome」 | 记 1 次慢扫描 109.7 ms、0 次放弃 | 记 1 次慢扫描 91.6 ms、4 次放弃（36.5 / 36.9 / 158 / 136.4 ms） |

迁移实测（首启读 v7）：`load phases read=13ms decode=952ms` → `loaded v7, re-saving as v8 in the background` → `save phases encode=101ms segments=12` → `save write=10ms` → `re-saved v7 as v8`，全程无重建；再启 `loaded=Some(8) … in 552ms`。

坑台账：本批入库三条 **DT-2229**（格式升版即重建）/ **DT-2230**（加载慢在解码不在读）/ **DT-2231**（预热落进可用窗口），另 **WT-718**（断连会话里 CDP 截图恒空白、PrintWindow 全黑，本轮因此没有机侧原图）。

## 批 O · 1.18.0 性能读数与连打（2 项改 + 1 个量具固化）

先量后改：用新量具量 1.17.0 官方产物——可输入 0.9–1.4 s（WebView2 冷启为主）、键入→首行换 p50 10.7 ms、键入→画完 p50 46 ms（两帧 rAF 地板约 37 ms）、后端 `took_ms` p50 6–10 ms、滚动每帧 max 18.6 ms 且 0 长任务。单次搜索本身没问题，问题在同一次连打里**几次扫描互相抢线程池**：`qs.log` 里出现同一毫秒区间内的 `scan=544.6 total=545.5ms` 与 `scan=806.0 total=807.0ms`，而窗口早就有 seq 守卫、旧结果一律丢弃——那两次扫的是没人要的答案。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| O1 | K-220 被取代的搜索仍跑到完，和当前这次抢同一个 rayon 池 | 每次搜索带代际，扫描每 1024 条查一次，被取代即放弃；不写 narrowed 缓存、不回传半份命中（`aborted`）；前端丢弃 |
| O2 | K-221 启动时预读剪贴板历史（首屏不显示它） | 启动只留 settings / indexStatus；进入剪贴板面板时再取 |
| O3 | K-222 性能读数只活在文档里，没有可复跑的量具 | `scripts/perf-smoke.mjs` + `npm run perf`：四段读数 + `--burst` 连打与日志解析 |

真机读数（1.18.0 官方 CLI 产物 vs 1.17.0，同机同索引串行，各跑 3 遍取中位，`node scripts/perf-smoke.mjs <exe>`）：

| 项 | 1.17.0 | 1.18.0 |
| --- | --- | --- |
| 可输入 | 959 ms（942–996） | 1264 ms（979–1455） |
| 键入→首行换 p50 / p95 | 8.4 / 13.3 ms | 8.3 / 12.4 ms |
| 键入→画完 p50 | 37.4 ms | 37.9 ms |
| 后端搜索 p50 / p95 | 4–6 / 12–142 ms | 5–7 / 12–19 ms |
| 滚动帧 max / 长任务 | 18.5 / 0 | 18.7 / 0 |
| 连打「chrome」 | 记 1 次慢扫描 131.1 ms、0 次放弃 | 0 次慢扫描、4 次放弃（15.8 / 121.7 / 12.5 / 12.5 ms） |

单次搜索路径没变（两版的 p50 都在 8 ms 量级），变的是并发时那几次没人要的扫描：1.17.0 在连打时仍有 131 ms 的扫描跑到底，1.18.0 的 4 次里最长一次在 121.7 ms 处被叫停。可输入的 0.9–1.5 s 由 WebView2 冷启主导，两版区间重叠，本批不对它下结论（O2 只是省掉一次无用 IPC 与重绘）。

坑台账：本批入库两条，编号以 `pitfall.ps1` 顺延后为准（记录在 `audit-ledger.md` K-220 / K-222 行）。

## 批 N · 1.17.0 交互动画收口（3 项修 + 1 个审计器进门禁 + 2 条判死沿用）

上一轮剩下的「同类未归类」不再靠人眼挑，改由属性级审计器一次清完：首轮 114 条命中里 22 条疑似，去噪后剩 8 条真漏，全部收敛到三处基规则的过渡列表。收口后判据不再问「有没有 transition」，而是问「这个状态改的属性在不在名单里」。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| N1 | K-216 皮肤卡选中环 `box-shadow` 不在 `.style-card` 过渡名单里（四皮肤各写一份、都没过渡） | 选中环与边框同拍；过渡写在共享 `.style-card`，一次覆盖四皮肤 |
| N2 | K-217 `.hk-preset:disabled` 的 `opacity: .6` 不在名单里，禁用切换时透明度一帧掉 | 禁用态的每个视觉属性都在白名单里，透明度与底色同拍 |
| N3 | K-218 材质皮肤 `.nav-ic` 只过渡 `background`，`[data-active]` 却同时改 `color` | 同一元素被状态一起改的属性一并点名 |
| N4 | K-219 判据停在「有没有写 transition」，且首版审计器自带噪声（跨文件 `.row` 同名、皮肤上下文当状态） | `scripts/audit-transitions.mjs` 属性级审计 + `test:motion` + `gate` 第 4 步；漏项或 `all` 即 exit 1 |

真机读数（1.17.0 官方 CLI 产物，`.tmp/probe-n-motion.js`，1.16.0 便携包做基线）：皮肤卡阴影 `border-color, background, box-shadow` / 10 帧 8 个取值（基线 1 个）；预设透明度 `1 → 0.753 → 0.657 → … → 0.6`（9 帧，基线恒 0.6）；材质图标字色 `rgb(83,91,104) → rgb(48,94,218)`（7 帧，基线恒 `rgb(48,94,218)`）。门禁 17 项全绿（新增 `motion`，release 内 74.5s）。

坑台账已入库 **DT-2207**（静态审计器跨文件回落同名类、把皮肤上下文当状态，22 条里 14 条是噪声）/ **DT-2208**（反证用的替换串行尾不对，改动没落盘，「反证通过」是假绿）。

## 批 M · 1.16.0 交互动画第七轮（2 项修 + 2 项判死 + 1 条门禁）

三条候选先量后判，结论与立项时的猜测不同：键盘焦点环与计数读数判为**不做**（K-214 / K-215），真缺陷落在静态审计看不出的地方——过渡存在、但属性列表里漏了那一条（K-212），以及两处控件用 `transition: all` 把布局也交给了动画（K-213）。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| M1 | K-212 快速切换里「只是猜测」的目录行一帧掉暗（`.qs-dir` 只过渡 background，tentative 改的是 opacity） | 淡化与底色同拍；`.qs-dir` 过渡列表含 opacity，`data-tentative` 的 0.5 仍在 |
| M2 | K-213 `.chip` / `.hk` 用 `transition: all`，真机读 `.hk` 的 `transition-prop` 就是 `all` | 两处收成显式属性列表（chip 3 项 / hk 5 项）；门禁禁止 `transition: all` |
| — | K-214 焦点环经实测为有意瞬时（首帧 2px accent） | 不做，写进台账 |
| — | K-215 计数读数不做数字过场（与 churn 不当动画同口径） | 不做，写进台账 |

真机读数（1.16.0 官方 CLI 产物）：QS 目录行 `prop: background, opacity`、`1 → 0.889 → 0.624 → 0.526 → 0.500 → 0.5`（1.15.0 基线是一帧 `1 → 0.5`）；chip `background-color, border-color, color`；hk `background-color, border-color, color, box-shadow, opacity`，录制环半径 `0 → 1.86 → 2.57 → 2.84 → 2.95 → 2.99 → 3.0px`（7 帧）且宽度恒 132。动效门禁 71 条。

坑台账已入库 **DT-2202**（过渡写在了、但属性白名单里没有状态改的那一条，状态照样瞬断）/ **DT-2203**（`transition: all` 不是简写而是范围声明，把布局也交给了动画）。

## 批 L · 1.15.0 交互动画第六轮（3 项 + 2 条探针/工具坑）

本轮先审后动：批 K 收尾时提的三条建议（设置页换页硬切 / 应用浏览器分组折叠无过渡 / 左栏指示块 false→true 无过渡）经代码核对**全部不成立**（`.sb-pane` 早有 `layer-in` 且按 `key` 重挂、应用浏览器没有折叠交互、`.sb-mark` 的 opacity 已在 transition 列表内），改用静态审计脚本（`.tmp/anim-audit.mjs`）找「状态选择器声明了视觉属性、但同一元素的基础规则没有 transition」的可疑点，再从 76 条候选中挑出真·半做的三族。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| L1 | K-207 左栏选中行图标一帧到强调色，文字走 120ms；四皮肤各自重写 `[data-active] svg` 且都无过渡 | 图标着色与所属行同令牌同曲线，共享层一条覆盖四皮肤 |
| L2 | K-208 重命名框与便签框的焦点边框硬切，而设置页搜索框早就有过渡（三处三种行为） | 三处焦点边框都淡入，各有一条门禁断言 |
| L3 | K-209 总开关在滑、被它管的滑块与数值同帧变灰（`filter`/`opacity` 无过渡） | 静默态与开关同拍，`filter`/`opacity`/值文本都逐帧走完 |
| — | K-210 非前台窗口里 `el.focus()` 令 `activeElement` 为真但 `:focus` 不匹配，焦点态读数全是静止值 | 焦点取证先让窗口吃一次真实指针按下，并断言 `matches(':focus')` 为真 |
| — | K-211 审计脚本把祖先链/`:focus-within` 错切当元素键，79 处噪声掩掉真缺陷 | 元素键取最后一个复合选择器，伪类正则带右边界与枚举 |

真机读数（1.15.0 官方 CLI 产物）：左栏图标 `transition = color / 0.12s`、`rgb(83,91,104) → rgb(48,94,218)` 8 帧；便签框边框 alpha `0.141 → 0.450` 6 帧、重命名框 `0.652 → 1.0` 7 帧（1.14.0 基线两者都是一帧到位，`transition: all / 0s`）；滑块 `grayscale 0 → 1` 8 帧、`opacity 1 → 0.55`、值文本 `rgb(83,91,104) → rgb(97,104,118)`。动效门禁 66 → 71 条。

坑台账已入库 **DT-2194**（非前台窗口里 `focus()` 出来的元素不被渲染器认作焦点，`:focus` 恒不匹配，状态读数全是静止值）/ **DT-2195**（审计脚本按选择器链取元素键、伪类正则无边界，79 处噪声掩掉真缺陷）。

## 批 K · 1.14.0 交互动画第五轮（3 项 + 1 条探针修复 + 2 条门禁）

三项都由「同一次动作的两半只做了一半」引起：提示条会入场但离开得跟到达一样急、连续提示的第二条没有任何变化、左栏只染位置不移动；其中替换消息的第一版修法自己造了一次单帧跌落（K-204），靠真机帧序列当场改口径。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| K1 | K-202 `toast-out` 用入场曲线 `--ease`，120ms 里一帧走完 62% | 退场逐帧走得完（7 帧），两窗曲线一致且被门禁锁住 |
| K2 | K-203 / K-204 第二条提示无入场；重挂版又从 0 起跳成闪烁 | 每条消息都有可读的到达；替换消息任何一帧都不得落到 0（只位移 3px），中途重来才从 0 完整入场 |
| K3 | K-205 设置页左栏只有染色、没有位置；首版指示块用 `--ease` 一帧吃掉 58% | 四皮肤下精确贴住选中行（行高 32/32/62/32），位移逐帧可读、不参与布局、不截指针、无选中不画 |
| — | K-206 新增的首个空 `<span>` 让探针假设失效并抛错 | 探针遍历兄弟结构时对空集合判空 |

真机读数（1.14.0 官方 CLI 产物，`.tmp/probe-k-toast.js` / `probe-k-renew.js` / `probe-k3.js` / `probe-k3-styles.js`）：退场 `1 → 0.95 → 0.69 → 0.35 → 0.16 → 0.06`（7 帧）；替换消息 `renew=true`、`opacity` 恒 1、`y` 3 → 1.2 → 0.4 → 0.2 → 0.1 → 0；左栏指示块四皮肤 `align=0`、`barW=3`，切页位移 `10 → 17 → 50 → 93 → 117 → 130 → 136 → 138`（8 帧）。

坑台账已在入库后落到 **DT-2181**（离开类误用入场曲线，且门禁注释显式豁免了它）/ **DT-2182**（重挂导致 0.99→0 单帧跌落，替换与首达必须分开建模）/ **DT-2183**（探针假设兄弟结构，新增装饰节点即抛错）。

## 批 J · 1.13.0 交互动画第四轮（2 项 + 1 条回归 + 1 条门禁）

三项候选先探针后动手：J1 成立（分组标题只是硬换字），J2 当场否掉上一批自己造的回归（分界线画到了没有吸顶带的列表），J3 三项判为不是缺陷不进批次（K-201）。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| J1 | K-198 分组标题在组边界是两条 `sticky` 带同 top 叠压，后一条盖住前一条，读作原地换字 | 每段自己成盒，旧标题被本段最后几行推出端口；四皮肤节间距 4px、行高与总行数不变、盒尾无空隙 |
| J2 | K-199 `markStuck` 只看 `scrollTop>2`，无字母带的结果列表也画出 1px 分界线 | 分界线只在端口上方确实压着吸顶带时出现；结果列表 `data-stuck` 恒 false |
| — | K-200 `pathnav` 把渲染名当数据源，列表改名 `segGroups` 后假红拦停发版 | 判据跟随折层读到 `segRows` 再断言 `navHits` |

真机读数（1.13.0 官方 CLI 产物，`.tmp/probe-j3.js` / `probe-j4.js` / `probe-j5.js` / `probe-j5d.js`）：四皮肤 `seams` 全 4px、`tailSlack` 全 0、`gapBandToRow` 全 0；边界处旧标题 86→68→48→28 被推出、新标题停在 86/93/96/82；应用浏览器 27 组 27 带 237 行、26 条缝全 4px；结果列表 `bands=0`、`scrollTop=90` 时 `stuck=false`、`::before` opacity 0。

## 批 I · 1.12.0 交互动画第三轮（3 项 + 1 条门禁）

三项都是「同一个动作的两半各走各的」：删行与下方上移、滚动与吸顶边界、切页与回位。I2 首版用错了曲线，靠真机帧序列当场否掉（K-194）。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| I1 | K-193 行被删除时同帧消失、下方整列一帧上移 43px | 显式删除（剪贴板 `Delete`、窗口「关闭窗口」）那一行走 `--dur-exit` 收拢+淡出，下方逐帧上移；查询筛除不参与 |
| I2 | K-195 吸顶字母带下沿没有边界（底色与行相同，行滑过去什么都不碰） | 滚动 >2px 时端口上沿出现 1px 分界线并淡入，回顶部淡出；不占高度、不吃指针 |
| I3 | K-196 设置页切回某页时滚动位置一帧落位，与 `layer-in` 不同拍 | 回位逐帧走（`--dur-fast` 同拍），走位期间不把中间帧记成「读者停在哪」 |
| — | K-194 退场沿用入场曲线 `--ease-soft`，前两帧走完 76%，塌陷仍读作瞬切 | 离开类过渡用对称曲线 `--ease-in-out`，门禁锁住不被「统一」回去 |

真机读数（1.12.0 官方 CLI 产物，`.tmp/probe-i1b.js` / `probe-i2.js` / `probe-i3.js`）：56px 行塌陷 18→14.6→4.9→1.1→0（约 5 帧，`opacity` 1→0.81→0.27→0.06→0）；吸顶边界 `opacity` 0→0.21→0.74→0.95→1，回顶部 0.12→0→0；设置页 `scrollTop` 0→20→208→355→393→408→416→419→420（≈140ms）。

## 批 H · 1.11.0 交互动画第二轮（3 项）

探针先行，三处都是真机读数成立才动手；H2 实现里又踩出一个 P1（K-191），当场修掉才发版。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| H1 | K-189 面板切换是硬切（`layer-in` 只挂在预览面板，`.body` 恒 `transform:none`、0 条动画） | 首屏 `.body[data-dir=""]` 不动；进入 `in`、返回 `back`，只动 opacity 与 `--slide-panel`（8px）X 位移 |
| H2 | K-190 键盘 ↓ 时列表一帧跳到位、高亮还在走 120ms | `scrollTop` 与高亮同走一个 `--dur-fast`；连按不排队、动画关闭瞬时落位、字母带高度算进落点 |
| H3 | K-192 一次性反馈只有一个样子（同色同长无符号，两窗各写一份常量） | 三档 1600/2400/3200ms、各带符号、各有底色；两窗共用一份常量；失败与提醒的调用点真的标了档 |
| — | K-191 `.12s` 被读成 0.12ms，整段滚动节拍消失（H2 首版产物实测 39px 一帧到位） | 令牌换算带单位解析，门禁断言这一步存在 |

真机读数（1.11.0 官方 CLI 产物，`.tmp/probe-batch-h.mjs`）：进入 8→4→2→1→0（181ms）、返回 −8→…→0；↓ 一次 `scrollTop` 3→7→26→38→41→42→43（≈7 帧），同期 `bg` 0→117；「复制路径」提示 `kind=ok` 带符号、三档底色 `rgb(20,22,27)` / `rgb(168,102,0)` / `rgb(179,38,30)`。

## 批 G · 1.10.0 交互动画第一轮（3 项）

先探针后改动：四个探针里三个得出「不是缺陷」，只有第一条成立，因此本批只改一处行为，另外两项是把已经定下的口径变成令牌与门禁。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| G1 | K-186 打字期间列表逐字重播到达（实测 +165ms 时 40 条 `row-in` 在跑、第 12 行不透明度 0.19） | 行入场只在「到达」时播一次：换列表（空态 ↔ 结果、面板切换）与首批结果播，连续输入中不播 |
| G2 | K-187 到达位移没有单一来源（keyframes 里硬写 4/3/6px） | 入场位移只用 `--rise-layer` / `--rise-row` / `--rise-notice`，门禁扫「入场关键帧里有裸 px」即红 |
| G3 | K-188 「哪些表面允许播到达」没有判据 | `test-styles.mjs` 断言到达判定、行门控、调用点三件套，churn 不能当动画加回来 |

已探针否决（不入待办，避免下一轮重做）：选中态拖尾/两行同时高亮（键盘重复时始终只有 1 行着色）、侧栏切页硬切（节点身份保留 + 120ms 双向淡入）、Tab 焦点双高亮（探测未成立）、预览面板重挂（宽窗条件下 `.preview` 不存在，无证据）。

2. **`--ctl-h-sm` 22px → 28px 是否全局抬高** → **已决**：不全局抬，只把 apple 的 22 抬到 24（WCAG 2.5.8 的最小目标），其余三套不动（F2/K-184）。

## 执行方式

| | 现在（一处一小轮） | 本计划（分批） |
| --- | --- | --- |
| 单轮范围 | 1 项 | 3–5 项互不依赖的块 |
| 出包次数 | 每项一次 | 每批一次 |
| 发版节奏 | 每项一版 | 每批一版（1.7.38 / .39 / .40） |
| 真机取证 | 每项一次 | 每批一次（同批各块共用一次会话） |
| 门禁 | 16 条手工逐条跑 | 一条串跑（见 E2） |
| 每版固定开销 | 构建 + 发布 + 核验 + 台账全付一次 | 同左，但摊到 3–5 项上 |

## 分批待办

### 批 A · 1.7.38 把未知量变成读数（3 项）

不改匹配语义、不改界面，只补测点与拆因；唯一的代码改动是探针与埋点。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| A1 | K-160 首查埋点：把「唤起后第一次查询」拆成 load / pool-warm / arena / walk 四段计时，写进 `qs.log` | 冷启五次，`qs.log` 每段都有数；若首查仍 <20ms 则把 268ms 归因为「当时付的是索引载入」并结案 |
| A2 | 真机 116ns/条 vs bench 30–52ns 的 3–4 倍差：固定线程数与块大小做 1 / 2 / 4 / 全核四档 bench，并在真机同会话复测 | 差值归到线程池、页错误、掩码随机访问三者之一，给出拆解表；无结论则记为不改（bench 只作能力探针） |
| A3 | 首屏与滚动成本（1.7.33 记了没回头量）：从进程启动到可输入、结果列表 60 行滚动的帧时间与长任务数 | 两组读数入库；超阈值（可输入 >300ms、滚动最大帧 >32ms）才立条目 |

### 批 B · 1.7.39 把每版的固定开销砍下来（4 项）

不改产品行为，改的是「以后每一版要花多久」。

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| B1 ✅ | DT-2062：测试的临时目录改用 `Drop` guard，assert 一 panic 不再漏目录 | 故意让一个用例 panic，`%TEMP%` 残留为 0 |
| B2 ✅ | 一条 `npm run gate` 串跑全部 16 条门禁 + `check:rust`，失败即停并打印失败项 | 一次命令跑完，全绿；`test:gates` 认这条脚本 |
| B3 ✅ | `scripts/bench-ab.mjs`：两个 exe 串行跑同一组查询，输出 A/B 表（现在手工 eval 十几次） | 一条命令出表，命中数与耗时逐项对齐手工读数 |
| B4 ✅ | `scripts/release.ps1`：版本三处同步 → build → gate → `npx tauri build` → 便携包 → 截图 → 上传核验 → tag/Release | 下一版用它跑通全链，人工只做审阅与交付 |

批 B 落地读数（1.7.39）：B1 清掉 6 个旧残留后连跑两轮 `cargo test --lib` 247 passed、新增目录 0，回归用例在守卫持有期间 `catch_unwind` 一次失败断言；B2 16 项全绿，冷跑 843s、版本号变更后 373s（Rust 两项占 350s 上下，其余 14 项合计约 20s）；B3 与 B4 在 1.7.39 本身跑通。首跑即刻抓到 1.7.38 的 Release 没带安装包（K-174），以及本机 7897 代理回缓存 API 响应导致门禁假红（K-175）。

B3 的测量纪律（同日晚补）：A/B 首跑读数作废——同时 CPU 100%（另一个项目的 `cargo test --workspace` 与 `flutter_tester` 在跑），「面板 +165.9%」是负载噪声，单查询 min/max 展开达 5 倍。`bench-ab.mjs` 因此加两道门槛：`ready` 后等 status 不再变化再静置 `--settle`（默认 3000ms）；开测前三次 CPU 采样最低值 >25% 直接退出 2（`--force` 可强跑并打告警）。1.7.39 未动搜索热路径，本版不声明性能结论（K-177）。

### 批 C · 1.7.40 按批 A 的读数动手（2–3 项）

| ID | 待办 | 出口判据 |
| --- | --- | --- |
| C1 | K-169 高密度目录词（doc 11.3ms / kept 96,602、user 10.9ms / kept 121,671）：先 bench 探针估「目录前缀分层表」的收益上限 | 收益 <20% 就记 wontfix 并写清上限；≥20% 才实现，实现后真机 A/B |
| C2 | K-160 若批 A 结论是「索引载入」，做分块预触摸或启动期低优先级预热 | 冷启首查 ≤8ms，五次取中位 |
| C3 | 批 A3 若超阈值，修首屏（图标/缩略图首帧与列表虚拟化） | 达标读数入库 |

### 批 D · 1.8.0 把「只报不给出口」和残留固定开销收口（5 项，已发版）

| ID | 待办 | 结果 |
| --- | --- | --- |
| D1 ✅ | 运行状态页红项带出口（K-178） | 三处红项各挂按钮「去索引页」/「去常规页」，复用既有 `jumpTo`；五语补齐 |
| D2 ✅ | 构建树进排除预设（K-179） | dev 组加 5 项（`cargo-target*` 等），排除版本 5→6 并触发一次 reconcile |
| D3 ✅ | 唤起时预触摸索引页（K-180） | 窗口 sized 后 40ms 后台 touch；缺干净机器 A/B，本版不声明性能结论 |
| D4 ✅ | 门禁 Rust 两项按 mtime 跳过（K-181） | 未改 `src-tauri` 时 16 项里只跑 14 项，`--all` 可强跑 |
| D5 ✅ | 发版脚本先校更新日志再打包（K-182） | 预检三条 Assert；1.8.0 全链一次 build 到底，无二次构建 |

批 D 落地读数（1.8.0）：`cargo test --lib` 248 passed / 19 ignored / 0 failed（原 247 + 一条排除迁移用例）；clippy `-D warnings` 干净；i18n 650 keys × 4 语言 missing 0。真机三张原图：启动器 `readme` → `60 / 3,245 条 · 75 ms`；「关于」读到 v1.8.0 与五条更新说明；「索引 → 开发与构建产物」读到「已启用 15/15」与 `cargo-target*` 的「任意位置」标。

本轮顺带纠正了两处我先前的误判，避免被重复提起：**状态页早就支持复制诊断文本**（与 `--diagnose` 同源，`Settings.tsx` 的 `copyReport`），不需要新做；**索引页早有分组预设体系**，缺的只是 `cargo-target*` 这类「产物挪出仓库」的项。

### 批 E · 按需（要拍板，见下）

### 批 F · 1.9.0 交互动画与触点的两条口径（3 项，已发版）

| ID | 待办 | 结果 |
| --- | --- | --- |
| F1 ✅ | K-169 上限探针给结论（做 / 不做） | 探针：`doc` 49.4%、`user` 53.8% 是可省的天花板，但前 60 行 pathOnly = 0；精确版（路径上限提前退出）实测列表一致、**页脚条数两次跑出 109,410 / 113,359**，按 K-183 记 wontfix，复查触发写死「计数不依赖调度才可再动」 |
| F2 ✅ | `--ctl-h-sm` 22px 触点的真机测量与处置（K-184） | apple 22 → 24（fluent/material/ant 原本 ≥24），`:root` 同步；门禁加「任一皮肤块 <24 即红」 |
| F3 ✅ | 交互动画「面板开合 + 结果行选中态」节拍统一（K-185） | `layer-in` 两处 `--dur-fast` → `--dur`（120 → 190ms），行内错峰 7ms/160ms → 4ms/48ms；门禁加两条断言（层必须 `var(--dur)`、错峰必须 `Math.min(idx * 4, 48)`） |

批 F 的判断方式：三条都先量后改。F2 的处置从「全局抬到 28px」改成「只补 22px 这一档」，因为四皮肤里只有 apple 低于 24；F3 确认行选中态（选中 120ms 淡入、失去选中 70ms 先消失）与「面板不做退出动画」都是既有刻意设计，本轮不动。

## 需要拍板的三件（附建议，未反对即按建议执行）

1. **是否默认排除构建树**（`D:\cargo-target*`、`portio-target*`、`.pnpm-store`）→ **已决**：不删预设、不偷偷改语义，改为预设里**默认勾选**的独立项（D2），用户仍可逐项关掉。
2. **`--ctl-h-sm` 22px → 28px 是否全局抬高** → 建议**不动**，除非批 A3 的读数显示触点过小；全局抬高会把四皮肤的密度判据全部推翻重测。
3. **运行状态页红项能否点跳设置页**（K 台账历史遗留）→ **已做**（D1）。

## 写死的停止条件

同时满足即认定 1.8 线收口，之后只接用户指出的缺陷，不再自选轮次：

- 批 A / B / C 各发一版，无遗留半成品；
- `audit-ledger.md` 的 `open` = 0，`deferred` 只剩「需改匹配契约」或「需拍板」类，且每条都有复查触发；
- 每项性能改动都有「同机、同索引、新旧二进制串行」的真机 A/B，对外数字与 release notes 同源；
- 门禁一条命令全绿（B2），Rust 侧在门禁内（`check:rust`）；
- 真机取证覆盖启动器与设置页两窗，原图两张。

## 明确不做

- 不再按「一处一版」推进性能项：单项改动不单独出包（判据：单轮 3 项以下不动版本号）。
- 不改匹配语义（模糊只认名字与拼音子序列、路径只认连续片段）——K-156/157/158 刚定下的契约，K-169 若要跨这条线必须先拍板。
- 不加 20MB 级内存结构（整路径 arena 已试过，80.6MB 换不动这个收益）。
- 不碰界面形态与动效：1.7.30–1.7.32 已收口，除非真机读数显示可达性或对比度问题。

## 时间预算（按 1.7.37 实测，一版固定开销约 55–70 min）

| 批 | 编码/脚本 | 构建 + 发布 | 合计 |
| --- | --- | --- | --- |
| A | 40 min（埋点 + 两个探针） | 60 min | ~1 h 40 |
| B | 90 min（四个脚本） | 55 min（脚本本身要跑通） | ~2 h 25 |
| C | 60 min | 60 min | ~2 h |

B 落地后，后续每版固定开销预估从 55–70 min 降到 35–45 min（门禁与发布由脚本承担，人工只审阅）。

## 存量清账（2026-12-28 · 不出包、不进版本）

对 1.46.0 收尾时留下的待决项逐条判定。判据不是「能不能修」，而是**这次修复会不会降低用户可感知的故障概率**：把恶性失效面换成良性、或降低恶性失效面的触发概率才值得做；只让工具更漂亮的不作。**判不作也是终态**，理由留在这里，不再进批次。

| 编号 | 项 | 判定 | 依据 |
| --- | --- | --- | --- |
| AP0 | `DELTA_MAX_RECORDS` 超限退化成整份写 | 不作 | 读 `qs.log` 实测：整份写 10 次落在约 75 分钟的重度变动期（触发窗口 1,609–3,758 条，含本轮 9 次 `-Check` 启动与同期其它写入），约每 7–8 分钟一次，安静期不发生；每次 encode 337–532 ms、write 7–68 ms、17.5–17.8 MB。放宽上限等于把这些记录搬到启动重放：17 µs/条（AN4 实测），单是 1,734 条的窗口就要 +29 ms、3,758 条 +64 ms 启动，而启动判据上限 351 ms、现读数 302 ms、余 49 ms —— 改了就撞自己刚立的判据。用后台 400 ms 换启动 64 ms，是拿用户可感的指标补贴不可感的指标；真要让启动预算重划，得单独一批重新量，不在清账里顺手改。 |
| AP1 | `make-portable.py` 写死 `src-tauri\target\release` | 挂账 | 只在设了 `CARGO_TARGET_DIR` 的本机碍事，属工位成本；下次真有便携包需求时顺手加 `--exe`，不单独出包。 |
| AP2 | 小 delta 上 `µs/条` 含固定开销、量不准 | 不作 | 36 条时 260 µs/条、大 delta 摊到 17 µs/条；上限校准已按 17 用（AN4），这条读数只作参考，不进判据。 |
| AP3 | 量具忙等 2–111 s 才拿到干净一跑 | 不作 | 只耗操作者的时间，用户侧零影响；`-WaitForIdleSec` 给大值即可。 |
| AP4 | `mainPrivMB` 的 25% 带宽是否还要按机器归一 | 不作 | 带子来自分配器高水位与启动期临时分配，跨机器没有同源读数，归一没有分母。 |

### 两条流程口径（本轮定，适用后续所有批次）
1. **本批新增失效面清点**：一批里新引入的状态机、缓存文件、判据、文件路径，收尾时逐项写「失效条件是什么 / 失效时留下什么 / 谁来清」，写不出就不算这批收尾。AO1–AO3 三条本该在 AN 批被这一道吃掉，而不是变成下一批的活。
2. **潜伏项当场挂账**：已知但暂不碍事的缺陷在发现时就编号、写明复查触发条件，按挂账处理；不许等它碍事再当「新问题」立项——那只是把上一批的债包装成这一批的成绩。
3. **开批先核必要性**：凡是「要不要做」，先在这台机上把三件读数跑出来——发生多少次、单次代价多少、落在启动路径还是后台路径——能自己判死的直接判死并写进本文档，不占用拍板人的轮次。**反过来，必要性成立的直接开批，不必先征询**：开批本身不是问题，没取证就立项才是问题。对话里只留真正的价值取舍（例如「启动预算要不要重划」）。一条误判的成本是拍板人的时间，比几条命令贵得多。

## 批 AQ · 1.47.0 诊断日志上限真的生效（1 项，进行中）

必要性先取证再开批（口径第 3 条）：**次数**每次写日志都查上限、**代价**文件 6.05 MB / 88,951 行、0.3 MB/天无界增长、**落在哪**用户路径（磁盘 + 诊断，本批分析一开始就被 83.5 小时前的 `follower:` 残留误导过一次）。三项都成立，直接开批，不征询。

1. **上限失效的根因（AQ1）**：`qs_log` 拿 `append(true)` 的常驻句柄做 `set_len(0)`，Windows 上该句柄只有 `FILE_APPEND_DATA`，截断回 ACCESS_DENIED，`_ =` 吞掉错误 —— 声明 256 KB 的文件涨到 6 MB。改法：截断前先丢掉 append 句柄、用 `write(true)` 重开截断、再重开 append；失败不再吞（stderr 说一次）。上限 256 KB → 2 MB（旧值只装得下约 4 小时，读不回一次故障；按实测 0.3 MB/天约一周）。
2. **本批新增失效面，同批收掉**：上限一恢复，门禁里的 `cargo test --lib` 立刻把真实日志从 6 MB 清零到 214 行（测试也走 `qs_log`）。测试进程改为写 `%TEMP%\kestrel-qs-test\qs-<pid>.log`（`KESTREL_QS_LOG` 仍可显式覆盖），并加断言「测试二进制不许指向真实日志」。
3. **判据会红**：把 `truncate_now` 临时换回旧写法（append 句柄截断）→ 两条用例同时失败（`assertion failed: truncate_now(&path)`，exit 101）；换回即绿。另有 Windows 专属断言直接固化「append 句柄的 `set_len` 必须失败」这一前提。

读数：门禁 19 项全绿 751.7 s（`cargo test --lib` 一次失败于 clippy 断言 `unneeded_return`，改完单跑 clippy 105.4 s + rust-test 732.8 s 全绿，最终 273 通过 / 31 忽略）；官方 CLI 出包 nsis 2.92 MiB / msi 4.44 MiB。
**机侧取证（官方 CLI 产物）**：日志上限用一份 3 MB 夹具加 `KESTREL_QS_LOG` 直接拉起 `kestrel.exe`（不占前台、不跑量具，避免量具只在真实日志里找「索引就绪」行），启动后夹具 **3 MB → 2 KB / 34 行**、末行是新写的 `apps: watching 4 dirs` —— 截断之后照常追加。`-Check` 两跑全绿：索引就绪 **303 / 316 ms**（上限 359.6，样本 286/303/321 与 316 三跑；加载 259 ms、装包 118 ms、条数 769,714 / 769,695，按 ×1.025 折算）、主进程常驻 **164.6 / 164.0**（私有 184.9 / 161.0）、合计私有 **323.2 / 298.7**；机器体检 12.4 s / 20.6 s 等待，无「不作数」。四项都没劣于 1.46.0 基线。

## 批 AR · 1.48.0 快速切换只挂在能输路径的对话框上（1 项）

必要性先取证再开批（口径第 3 条）：**次数**每次打开任一库属性页都发生（用户截图一次 + 本机复现一次，同一份 `Videos.library-ms`）；**代价**浮窗正好压住属性页的「确定 / 取消 / 应用」，用户第一反应是「它为什么在这儿」；**落在哪**用户路径（Explorer 里右键库 › 属性）。三项成立，直接开批。

1. **根因（AR1）**：`is_file_dialog()` 原来只要「有 shell 视图 + 有名字框」。实测 `视频 属性`（`ShellExecuteEx(verb=properties)` 打开 `Videos.library-ms`，31 个后代）：`ExplorerBrowserControl → SHELLDLL_DefView → SysListView32 / SysHeader32` 是「库位置」列表，`ComboBox` 只有一个且不可编辑（优化此库），另有一个 `SysTabControl32` 与若干 Static / Button，`Edit` 零个 —— 旧判据两项全中。真实打开 / 保存对话框实测都带可编辑名字框（Open 是 `ComboBoxEx32 → ComboBox → Edit`，Save 是 `ComboBox → Edit`），所以判据补上第三标记「名字框可编辑」（`has_path_edit`）。库属性页的 shell 视图来自应用自己承载的 Explorer 浏览器控件，不是文件对话框的控件树，这是结构差别，不必维护一份宿主白名单。
2. **理由先给人话**：`qs_decision` 加第 0 条，把「有 shell 视图但一个可编辑字段都没有」单独命名。不加的话这类窗口会落到后面的 app 规则上，日志报成 `installer / uninstaller / wizard`（属性页的「更改库图标(I)...」命中按钮列表里的「更改」），把读日志的人带到错的地方 —— 第一版 1.48.0 包正是这么报的（`reason=installer / uninstaller / wizard`），最终包复验已改为本条。
3. **判据会红**：`rejects_explorers_library_properties_sheet` 先断言夹具仍带旧两标记（复现假阳性）、再断言 `!is_file_dialog()`，然后把「可编辑名字框」补进夹具、断言恢复为文件对话框；把 `is_file_dialog` 换回两标记即红。另加 `the_copy_dialogs_keep_an_editable_name_field`，Open / Save / 现代文件夹选择器三份实测夹具都必须带可编辑名字框 —— 收紧判据不许误伤正主。
4. **本批新增失效面**：不新增状态、文件或后台任务；唯一的新面是判据收紧本身，失效条件是「真实文件对话框没有可编辑名字框」，由三份实测夹具加活体用例守住。

读数：门禁 19 项全绿 724.7 s（第二次全量；第一次因 `releases` 断言「中文 77 字，上限 40 字」红，缩短文案后复跑），`cargo test --lib` 275 通过 / 31 忽略（比 1.47.0 多两条）；官方 CLI 出包 nsis 2.92 MiB / msi 4.44 MiB。

**机侧取证（官方 CLI 产物；A/B 同条件——同一份 `Videos.library-ms` 属性页、同一台机、同一个 pwsh 宿主、同一个 hidden-first-probe 时序）**

- 负面（不该挂）：1.47.0 记 `dialog captured` → `show_qs hwnd=0xa0c42 geom=(2204,303,648,462)`，`show_qs=1`；1.48.0 最终包 `show_qs=0`，三次 `quick switch skip 0x310e2: exe=pwsh.exe title="视频 属性" reason=shell item view without an editable path field`。
- 正面（该挂）：活体用例 `recognises_a_live_shell_folder_picker` 在当前源码上通过 —— 真向 shell 要了一个 `SHBrowseForFolderW` 浏览文件夹对话框，`is_quick_switch_target` 判为目标、`dialog_edit` 拿到 `Edit`、`apply_folder("C:\Windows\System32")` 把路径写进了框里、关窗让调用方拿到取消。打开 / 保存对话框的真实控件树与 `OPEN_DIALOG` / `SAVE_DIALOG` 夹具逐层对齐。
- **没取到的证据**：本会话的桌面停在锁屏界面，`SetForegroundWindow` 抢不回前台（复验时记 `late attach: dialog no longer foreground`），「肉眼看到浮窗挂在打开对话框上」这张截图本轮拿不到。正面结论由活体用例承担，不用推断代替。

**解锁后补的肉眼证据（同一台机、同一份 1.48.0 官方产物、2026-12-29 19:1x）**

- 正面 ①：自编 `GetOpenFileNameW` 宿主拉起真实「打开」对话框 → 日志 `dialog captured hwnd=0x9903b6` → `show_qs hwnd=0x9903b6 geom=(320,1092,1280,462)`；per-monitor-v2 整屏 3840×2160 截图里浮窗完整可见，底边 1554 低于工作区底 2064。
- 正面 ②：`GetSaveFileNameW` 拉起真实「保存」对话框 → `show_qs hwnd=0x210b5e geom=(221,1156,885,462)`，面板宽 885 正是对话框宽 1327 的三分之二，截图同样完整（两种对话框宽度不同，宽度跟着走的规则成立）。
- 负面复证（不该挂的一个没挂）：库属性页 `reason=shell item view without an editable path field`；`C:\Windows` 文件夹属性、`OS (C:)` 磁盘属性、`Documents.library-ms` 文件属性三个 `#32770`（各 5 个后代）均 `reason=no folder-picking intent`；Explorer 窗口（`CabinetWClass`）只留 `fg hwnd=… class="CabinetWClass"` 一行，根本不进判定。
- 一条曾差点被我当成缺陷的假象：更早那张 2560×1440 截图里「面板下缘被切掉」，是截图范围不足 —— 非 DPI 感知进程按 1920×1080 虚拟坐标 `CopyFromScreen`，只覆盖屏幕上半部。per-monitor-v2 量得 `screen=3840x2160`、`work=(0,0,3840,2064)`、对话框 `(0,0,1920,1080)`、gap=12、`space_below=972 ≥ h_full=462`，`place_box` 走「下方全高」分支，没有裁切。以后截图取证先 `SetProcessDpiAwarenessContext(-4)` 再按 `GetSystemMetrics` 取尺寸。

## 批 AS · 1.49.0 网络文件夹（UNC）既进不了最近目录，也跳不过去（1 项）

必要性先取证再开批（口径第 3 条）：**次数**每一次在共享目录里开文件对话框、每一次在资源管理器里看网络目录都会发生；**代价**「最近访问的目录」整类缺失（用户原话「网络文件夹无法在最近目录列表中显示，也无法跳转」），手动输入的 `\\服务器\共享` 还会被解析成本机 `C:\服务器`，跳转当场落到不存在的路径；**落在哪**用户路径（文件对话框里的快速切换）。三项成立，直接开批。

1. **记录侧根因（AS1）**：`state::push_qs_dir` 的第一行是 `if dir.is_empty() || !dir.contains(':') { return; }`。UNC 路径（`\\服务器\共享\…`）里没有冒号，于是所有网络目录在进历史之前就被丢掉 —— 列表里看不到、`qsdirs.json` 里也没有，与用户看到的现象一致。这道守卫的本意是「只收绝对路径」，但拿「有没有冒号」代表「是不是绝对路径」，把整类合法写法判掉了。改法：`is_absolute_folder` 认两种根（盘符根，与 `\\server\share` 这种 server/share 都非空的共享根），裸名字和光秃秃的 `\\NAS` 仍然不收；去重从 `eq_ignore_ascii_case` 换成 `same_folder`（忽略大小写与结尾分隔符，盘符根保留 `C:\`）。
2. **跳转侧根因（AS2）**：`shared/pathnav.ts` 的 `resolvePath` 把「以分隔符开头」一律当成「落在当前盘的根上」，`\\NAS\Media` 被拼成 `C:\NAS\Media`；`upOne` 对 UNC 还能一路爬到裸机器名 `\\NAS`（不是文件夹）。改法：`resolvePath` 先认双分隔符前缀并原样返回（`//server/share` 归一成反斜杠写法），`upOne` 停在共享根，新增 `uncRoot()` 让「共享里的 `\sub`」落在 `\\server\share` 而不是盘符根。跳转机器本身没有路径形状的过滤（`quick_switch_apply` → `apply_folder` → 地址栏写入），所以不需要第二处改动。
3. **判据会红**：`state::qs_dirs_tests::keeps_network_shares_and_drops_bare_names`——把守卫换回 `!dir.contains(':')` 即红（`left: ["C:\\Work"]`，网络条目全丢），换回即绿。`scripts/test-pathnav.mjs` 新增 UNC 一组——把 `resolvePath` 的 UNC 分支短路即红（`actual: 'C:\\NAS\\Media'` / `expected: '\\\\NAS\\Media'`）。活体用例 `recognises_a_live_shell_folder_picker` 追加「向真实 shell 选择器写入 UNC 路径并读回」。
4. **本批新增失效面**：历史容量仍是 12，网络目录会占位（与本地目录同权，不做配额）；`is_absolute_folder` 的新判据本身是唯一新增面，由用例守住三侧（裸名字被拒 / `\\NAS` 被拒 / 共享根被收）。`quick_switch_apply` 对 UNC 的 `is_dir()` 会走网络（不可达共享最长等到 SMB 超时），这是既有行为，本批不动。

读数：门禁 19 项全绿 249.5 s（`rust-test` 72.8 s，**276 通过 / 31 忽略**，比 1.48.0 多一条；`rust-clippy` 147.5 s）；官方 CLI 出包 nsis 2.92 MiB（3,063,920 B）/ msi 4.44 MiB（4,657,152 B）；`pathnav` 判据绿。

活体用例连跑三次全绿（0.57 / 0.48 / 0.46 s）。第一次读回断言偶发红：真实 shell 会在写入之后重排一次字段，断言改成轮询等它落定（40 × 50 ms）后才稳定。

**机侧取证（本轮只拿到程序化读数，浮窗肉眼证据没拿到）**：1.49.0 官方产物起得来，日志首行 `setup: begin v1.49.0`；为把「对话框里的网络目录进历史」做出来，用 `GetOpenFileNameW` 宿主拉起站在 `\\localhost\C$\Windows` 的真实打开对话框，但桌面当前是锁屏（整屏截图截到的就是 23:29 的锁屏画面），该对话框 `IsWindowVisible` 恒为 0，日志记 `dialog #32770 hidden at first probe (children=17) -> late attach`、`late attach: dialog no longer foreground`，QS 因此从未挂上，`qsdirs.json` 也没有新条目；Explorer 一侧同样只到 `explorer folder pending (no record kept)`。结论由两条程序化判据承担（记录侧走 `push_qs_dir` 原入口，跳转侧写真实 shell 窗口），不用推断代替；解锁后补一张浮窗里带网络目录的整屏图。

发版链（2026-12-30）：提交 `a4aa299` 推上 `main`，轻量 tag `v1.49.0` 单独推；Release `v1.49.0` 带 nsis（3,063,920 B）与 msi（4,657,152 B）两个资产，体积与本地出包一致。便携包 `Kestrel-1.49.0-portable-win-x64.zip` 3,939,790 B（3.8 MB，build 1024），zip 内 `kestrel.exe` 10,929,152 B / `B65F7629…679E` 与官方产物逐字节相同；上传后 GET 核验 200 / `application/zip` / 3,939,790 B / sha256 `53FE409A…2FB6` 三项对齐。出包用了 `make-portable.py` 写死的 `src-tauri\target\release`（AP1 挂账），拷完官方 exe 出完包即删（`cmd /c rd /s /q`，删后 `Test-Path` 为 False、`git status` 干净）。台账五条已入库（`未推送提交数：0`）：DT-2832 冒号代表绝对路径、DT-2833 双分隔符当盘根、DT-2834 写完立刻读回、WT-776 锁屏前台取证必失败、WT-777 pwsh 的 `rd` 是别名。

## 批 AT · 1.50.0 站在网络文件夹里读不到「当前位置」（1 项）

1.49.0 修的是「什么算绝对位置」，没修「位置从哪来」。这一批只改后者，记录侧与跳转侧都收在上一条判据里。

1. **读数（两份对照，探针原文）**：真实打开对话框，本地目录地址栏文本 `地址: C:\Windows`，网络目录 `地址: \\localhost\C$\Windows` —— **整条路径里一个冒号都没有**。`scan_address_text` 用 `t.find(":\\")` 定位路径起点，UNC 不命中；回退的 `dialog_current_folder` Edit 分支同样只认 `":\"`。三条后果：该目录不进「最近访问的目录」、`..` 与 `\` 没有基点、`recentDirs` 不去重「你已在这里」。
2. **改法**：新增 `rooted_from_band(text)`，按**根的形状**取起点而不是找一个标点 —— 先找盘符根（`字母 + ':' + 分隔符`，起点取**字母**而不是冒号，因为标签本身以冒号结尾），再找 `\\` / `//` 共享根，取更靠前者；候选交给 `crate::state::is_absolute_folder`（为此升成 `pub(crate)`），让「什么算位置」只有一处规则。`scan_address_text` 与 `dialog_current_folder` 的回退分支都改走它。
3. **判据（会红先过）**：单测 `reads_the_location_off_the_address_band` 两份真读数当夹具；把 `rooted_from_band` 换回旧锚点即红（`a share has no colon in it, so anchoring on ':\' lost the location`）。新增活体用例 `reads_the_location_of_a_live_open_dialog`：用 `GetOpenFileNameW` 分别站在 `C:\Windows` 与 `\\localhost\C$\Windows` 拉起真实对话框，断言 `dialog_current_folder` 等于该目录；旧锚点下打印 `\\localhost\C$\Windows -> None` 并红在共享那条，新判据下 `Some("C:\\Windows")` / `Some("\\\\localhost\\C$\\Windows")`，连跑三次 2.83 / 2.55 / 2.35 s 全绿。
4. **顺带修掉一个假绿**：既有活体用例 `recognises_a_live_shell_folder_picker` 里「把共享写进选择器再读回」的断言本轮开始偶发红（`left: "Tyler Zhang"`），读数是**旧式浏览文件夹选择器自己**把「文件夹:」字段同步回命名空间树的选中项（三跑两红），而轮询一个正在枚举 `\\localhost\C$` 的 shell 会让这一跑涨到 84.6 s。该字段不是可断言的对象，改成只断言写入动作成立、把两次回读印出来；字段会被重置这件事本身记为 AW1 挂账。
5. **环境读数**：本机 `cargo`、`git` 都不在 agent 的 PATH 上（`cargo` 用 `%USERPROFILE%\.cargo\bin\cargo.exe`，`git` 用 `Program Files\Git\cmd\git.exe`）；PATH 里也没有 `C:\Windows\System32`，`run::tests` 五条会报 `cmd 应在 PATH 上` —— 补回 System32 后 `cargo test --lib` 277 通过 / 32 忽略，与代码无关。

**机侧读数（这一次拿到了，但没图）**：起 1.50.0 官方产物 `kestrel.exe`（10,930,176 B），用探针在 `\\localhost\C$\Windows` 里拉起真实打开对话框，随后 `%APPDATA%\com.kestrel.launcher\qsdirs.json` 的首条变成 `"\\\\localhost\\C$\\Windows"` —— 共享目录确实进了「最近访问的目录」，这正是 AS2 的用户可见结果（改前这一条永远写不进来）。整屏图这次仍没拿到：抓图那一刻桌面上压着一个与本次无关的「正在删除 178,261 个项目」进度对话框，画面里没有快速切换浮窗，所以这张图不作证据、已删，取证后把 `qsdirs.json` 还原成跑前状态。

发版链（2026-12-31）：提交 `73a971c` 推上 `main`（未推送 0），轻量 tag `v1.50.0` 单独推；Release `v1.50.0` 带 nsis（3,064,330 B）与 msi（4,661,248 B）两个资产，`gh release view` 读到 `uploaded` 且体积与本地一致（本地 3,064,330 / 4,661,248）。门禁 19 项全绿：17 项一轮过（i18n … typecheck），rust-test 328.6 s（277 通过 / 32 忽略）与 rust-clippy 177.7 s 补跑一轮过 —— 首轮这两步红在 `'cargo' is not recognized`，补 PATH 后转绿，与代码无关。便携包 `Kestrel-1.50.0-portable-win-x64.zip` 3,940,325 B（build 1025），内层 `kestrel.exe` 10,930,176 B / `EE70E41B…FC30` 与官方产物逐字节相同，zip sha256 `5A8848C5…C374`；上传后 GET 核验 200 / `application/zip` / 3,940,325 B 且落盘 sha256 与本地一致。出包照旧借 `make-portable.py` 写死的 `src-tauri\target\release`（AP1），拷完即删（`cmd /c rd /s /q`，删后 `Test-Path` 为 False）。台账四条已入库（`未推送提交数：0`）：DT-2835 地址栏锚点、DT-2836 盘符起点取字母、WT-780 沙箱 PATH 缺 System32/cargo/git、WT-781 浏览文件夹字段被 shell 改写。



## 批 AU · 1.51.0 关掉浏览器自带的右键菜单（1 项：AX1）

用户报「设置界面怎么还保留了浏览器自带的右键菜单」。这一批只改右键菜单这一层，不碰应用自己的 React 菜单。

1. **读数（改前，1.50.0 官方产物）**：代码里没有任何针对原生右键菜单的防护，只有 `Launcher.tsx` 三处 `onContextMenu`（收藏卡、窗口项、结果行）调 `preventDefault` 后开应用自己的菜单，`Settings.tsx` 零处理；tauri 2.12.5 / wry 0.57.1 不给这个开关（wry `webview2/mod.rs:648` 写死默认 `default_context_menus = true`）。锁屏下 `SendInput` 不可用，改 `PostMessageW` 向 `Chrome_RenderWidgetHostHWND` 投 `WM_RBUTTONDOWN`(0x0204, wParam 2)/`WM_RBUTTONUP`(0x0205)，睡 1.4 s 后 `EnumWindows` 差集看新的可见顶层窗：设置窗 (320,250) → `Chrome_WidgetWin_1` pid=25236 rect=(306,74,565,290) 259×216；启动器 (300,220) → 同形 rect=(286,216,545,432)。两窗都有红读数。
2. **平台开关试做（回退）**：加 `webview2-com = "0.39"` 直依赖，`win::silence_default_context_menu` 经 `win.with_webview` 拿 `PlatformWebview.controller().CoreWebView2().Settings().SetAreDefaultContextMenusEnabled(false)`，启动器在 `create_windows`、设置窗在 `ensure_settings_window` 的 `Ok(win)` 分支各调一次。官方包实测：**启动器 5 个点位全部不弹；设置窗 3 个点位照弹**。诊断读数：`ParentWindow()` 回填的 HWND 与各窗 `WRY_WEBVIEW` 子窗一致（launcher `0xda0936`、settings `0x2590ffc`），回读 `AreDefaultContextMenusEnabled` 两窗都是 false；+3 s 再设一次（before=false after=false）并等页面导航完（`Chrome_WidgetWin_1` 标题 about:blank →「Kestrel 设置」、rect (4,12,640,444) → (0,12,660,480)）后设置窗仍弹，弹窗 owner 就是「Kestrel 设置」Tauri 窗口。回读 false 不等于行为生效，带诊断的代码与 `webview2-com` 直依赖全部回退（`Cargo.toml` / `Cargo.lock` / `win/mod.rs` / `lib.rs` 回到 1.50.0 状态），读数记 DT-2846，根因记 AX2 挂账。
3. **落地**：`src/launcher/main.tsx` 与 `src/settings/main.tsx` 在 `createRoot` 之前各挂 `window.addEventListener("contextmenu", (e) => e.preventDefault())`。事件路径是 target → … → `#root`（React 18 根监听，`onContextMenu` 在这里开应用菜单并已调 `preventDefault`）→ body → document → window（这条兜底），重复 `preventDefault` 无副作用，所以三处应用菜单照常打开、其余位置不再轮到浏览器；编辑快捷键（Ctrl+C/V/X/A）不走这个菜单。
4. **判据（同一探针，官方产物）**：设置窗 (330,156)/(220,234)/(330,60) 三点、启动器 (300,220)/(330,167) 两点，全部「no new top-level window」；点击时刻设置窗已可见且 `Chrome_WidgetWin_1` 标题是「Kestrel 设置」（排除点到 about:blank 的假绿）。探针手法记 WT-788。
5. **取舍**：输入框右键不再弹剪切/复制/粘贴菜单（键盘快捷键仍在）。WebView2 的 flag 本就覆盖整个 webview，应用自己的 React 菜单不受影响，无新增例外。

发版链（2026-12-31）：提交 `a292beb` 推上 `main`（未推送 0），轻量 tag `v1.51.0` 单独推；Release `v1.51.0` 带 nsis（3,063,846 B）与 msi（4,661,248 B）两个资产，`gh release view` 读到 `uploaded` 且体积与本地一致。门禁 19 项全绿：90.2 s（`rust-test` 49.1 s，277 通过 / 32 忽略；`rust-clippy` 13.6 s）。官方产物 `kestrel.exe` 10,930,688 B / `00A5E9E1…7A8E`。便携包 `Kestrel-1.51.0-portable-win-x64.zip` 3,940,685 B（build 1029），内层 `kestrel.exe` 10,930,688 B / `00A5E9E1…7A8E` 与官方产物逐字节相同，zip sha256 `CFFF67DB…87F5`；上传后 GET 核验 200 / `application/zip` / 3,940,685 B 且落盘 sha256 与本地一致。出包照旧借 `make-portable.py` 写死的 `src-tauri\target\release`（AP1），拷完即删（`cmd /c rd /s /q`，删后 `Test-Path` 为 False）。台账已入库（`未推送提交数：0`，verify OK）：DT-2846（WebView2 关默认右键菜单回读 false 仍弹）、WT-788（锁屏 PostMessage 探针）；DT 这一条跨机撞号，`DT-2845` 顺延为 `DT-2846` 并补了 CHANGELOG 一行。本批没有整屏图：桌面锁屏，判据由右键探针承担。


## 挂载面复核 · 属性页里的文件选择器与宽度下限（2026-12-29，不发版）

1.48.0 之后还剩两处没判死。先取证再定，不预设改动 —— 取到的读数说没问题，就不开批。

| 编号 | 项 | 判定 | 依据 |
| --- | --- | --- | --- |
| AS0 | 属性页里嵌套拉起的文件对话框会不会漏挂 | 判死：照挂 | `微信 属性` ›「快捷方式」页 ›「更改图标(&C)...」›「浏览(&B)...」拉起的真实文件对话框（`#32770`，标题沿用「更改图标」），1.48.0 官方产物记 `fg hwnd=0x16014a` → `dialog captured hwnd=0x16014a` → `show_qs hwnd=0x16014a geom=(2240,1345,1280,462)`；几何在屏内（右边 3520 ≤ 3840、底边 1807 ≤ 2064）。中间两层宿主（属性页本身、「更改图标」对话框）都按 `no folder-picking intent` 跳过，正是该有的行为。 |
| AS1 | QS 宽度下限 `clamp(320, wa_w)` 写的是物理像素，而内容最小宽是按缩放折算的 CSS 像素 | 挂账 | 这台机 scale=2，320 物理 = 160 CSS，容不下路径行与「快速切换」按钮；但只有宿主窄于 480 物理才触发。实测三例都不触发：打开 1920→1280、保存 1327→885、属性页嵌套对话框 1920→1280。复查条件：出现窄于 480 物理的宿主时，把下限改成 `320 * scale` 再重测，不为潜在项单独出包。 |

探针手法（下次直接照用）：宿主进程要活够长（属性页由发起进程持有，进程一退属性页就关），点按钮用 `PostMessage(BM_CLICK)` 而不是 `SendMessage` —— 后者会连同按钮里弹出的模态对话框一起等，整条调用卡死；抢前台先轻敲一次 ALT 再 `SetForegroundWindow`，抢不到就换一个真实点击。


## 批 AV · 1.52.0 实用工具：时间戳转换与工具结果的显示口径（1 项：AX3）

用户提出「实用工具里目前只有计算器，还有没有什么值得加入的工具」，选定后强调「要考虑工具以什么方式来显示」。本批只落一个工具（时间戳），并把「工具怎么出现」定成可复用的口径，AX4–AX6 排队。

1. **显示口径（定案）**：不新增独立工具页，也不进命令面板——工具结果与计算器走同一条搜索通路，分四段：
   - **行**：`kind:"tool"`，图标取 `meta.glyph`（时间戳 = `clock`），标题 = 主值（本地时间或时间戳），副行 = `1735632000 秒 → 本地时间` 这类「什么换成了什么」，右端徽标 = 工具名（`badge.tool.timestamp`）。
   - **预览**：复用 command / web 的 hero + `.meta` 字段表；hero 主值用等宽 `--fs-title`，下面逐行 label/value（本地时间 / UTC / ISO 8601 / 秒级 / 毫秒级），底部主按钮「复制结果」。新增 CSS 只有 `.tool-preview .hero .name` 一条（`launcher.css`）。
   - **复制**：Enter / 双击 / 主按钮复制主值（toast 沿用「已复制结果到剪贴板」）；Tab 或右键打开动作菜单 = `复制结果` + 每个字段一条（`复制 <字段名>`，id `toolfield:i`），字段复制 toast「已复制到剪贴板」。
   - **设置**：设置 › 实用工具 › 功能开关新增一行「时间戳转换」+ 独立开关 `timestampEnabled`（默认开，`Settings` 缺字段用 `Default` 补 true），说明里写明触发示例与显示位置。
2. **输入域**：裸文本只有 10 位（秒）或 13 位（毫秒）纯数字才当时间戳；日期时间接受 `YYYY-MM-DD HH:MM[:SS]`、`YYYY-MM-DDTHH:MM[:SS]`、`YYYY/MM/DD HH:MM[:SS]`、`YYYY-MM-DD`、`YYYY/MM/DD`、RFC 3339（带偏移按偏移解析）；年份限 1900–2999。强制前缀 `ts ` / `时间戳 ` / `timestamp ` 后任意 ≤16 位数字按时间戳（≥13 位当毫秒）。13 位整秒（`.000`）不输出小数尾巴；毫秒非零时本地时间 / UTC / ISO 都带 3 位小数。
3. **避让**：时间戳分支排在计算器之前——`2026-12-31` 在计算器里会被读成 2026−12−31；反过来非 10/13 位纯数字、带空格或后缀的类日期串（`2026-12-31 report`、`2026-12`、`12345`）不命中工具，仍交普通搜索（真机 `12345` 首行是 `BS EN 12345-1999.pdf`）。
4. **判据（单测）**：`tools::tests` 6 条（秒 / 毫秒 / 整秒毫秒不拖 `.000` / 非时间戳数字放行 / 强制前缀 / 日期时间与 RFC 3339 / 近似串拒收 / 五语标签随界面语言），`search::tests::an_epoch_query_produces_one_tool_row_in_the_interface_language` 1 条（`id=tool:timestamp`、`kind=tool`、`meta.copy==title`、`meta.fields` 4 条）。先红过两次：`assert_eq!(bool, "msg")` 编不过、字段 0 各语言都是 `UTC` 让 `assert_ne!` 红。
5. **真机取证（官方 1.52.0 产物，WebView2 CDP `--remote-debugging-port=9222`，本机真实索引）**：
   - `1735632000` → 首行 `tool:timestamp` / 徽标「时间戳」/ 标题 `2024-12-31 16:00:00` / 副行 `1735632000 秒 → 本地时间`；预览 `.preview.tool-preview`：hero `2024-12-31 16:00:00` + 类型「时间戳」，字段 UTC `2024-12-31 08:00:00 UTC`、ISO `2024-12-31T08:00:00Z`、秒 `1735632000`、毫秒 `1735632000000`，主按钮「复制结果」。
   - `1735632000123` → 首行 `2024-12-31 16:00:00.123`，副行 `… 毫秒 → 本地时间`。
   - `2026-12-31 10:00` → 首行标题 `1798682400`，副行「2026-12-31 10:00 → 时间戳」，预览字段毫秒 `1798682400000` / 本地 `2026-12-31 10:00:00` / UTC `2026-12-31 02:00:00 UTC` / ISO `2026-12-31T02:00:00Z`。
   - `2026-12-31` → `1798646400`（本地零点）；`ts 0` 也出 `tool:timestamp` `1970-01-01 08:00:00`（被模糊匹配的应用行压在后面，见 AV1）；`12345` 不出工具行。
   - 动作菜单（Tab）：`复制结果↵`、`复制 毫秒级时间戳`、`复制 本地时间`、`复制 UTC`、`复制 ISO 8601`；点击「复制 UTC」toast「已复制到剪贴板」，剪贴板读回 `2026-12-31 02:00:00 UTC`；双击行 toast「已复制结果到剪贴板」。
   - 设置页 › 实用工具：卡片内三行 = 计算器 / 时间戳转换（描述「输入时间戳或日期时间（如 2026-12-31 10:00），右侧列出本地时间、UTC 与 ISO，回车复制。」）/ 其它常驻能力；关掉开关后同一查询工具行消失（52 条文件行），重新打开恢复且仍排首行；设置文件落盘 `showPreview=false`（探针为读预览临时打开，已还原）、`timestampEnabled=true`。
6. **挂账 AV1**：`ts 0` 这类「强制前缀 + 很短的值」工具行排在模糊匹配到的应用行之后。原因待查（疑应用模糊命中分高于工具 6000），随 AX4（同为前缀 + 短输入）一并把「带前缀的工具命中置顶」定成规则。
7. **发版链（2026-12-31）**：代码与文档提交 `c654d63` 推上 `main`（未推送 0），轻量 tag `v1.52.0` 单独推；Release `v1.52.0` 带 nsis（3,080,696 B）与 msi（4,308,992 B）两个资产，`gh release view` 读到 `uploaded` 且体积与本地一致。门禁 19 项全绿：130.6 s（`rust-test` 81.3 s，284 通过 / 32 忽略；`rust-clippy` 16.2 s）。官方产物 `kestrel.exe` 10,978,304 B / `1B75AAED…4BAB`（`--version` 读 `Kestrel 1.52.0`）。便携包 `Kestrel-1.52.0-portable-win-x64.zip` 3,960,500 B（build 1031），内层 `kestrel.exe` 10,978,304 B / `1B75AAED…4BAB` 与官方产物逐字节相同，zip sha256 `D0986115…8254`；上传后 GET 核验 200 / `application/zip` / 3,960,500 B 且落盘 sha256 与本地一致。真机取证走 WebView2 CDP（`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`，从 `/json/list` 拿 page target，`Runtime.evaluate` 驱动输入框并读 DOM），探针脚本与便携 staging 已删。

## 批 AW · 1.53.0 编码与哈希 + 工具结果置顶（2 项：AX4、AV1）

1. **显示口径沿用批 AV**：不新增独立页面。新增四个工具与时间戳共用一条搜索通路——搜索框出 `kind:"tool"` 行（主值标题、转换方向副行、工具徽标、glyph `code`/`globe`/`hash`/`lock`），右侧预览是 hero + `.meta` 字段表（`launcher.css` 只补 `.tool-preview .meta .v { white-space: pre-wrap; }` 让 JWT 的 pretty JSON 保留换行），Enter/双击/主按钮复制主值，Tab/右键逐字段复制，设置 › 实用工具新增独立开关 `codecEnabled`（默认开，与 `timestampEnabled` 互不影响）。`tools::evaluate_with(raw, lang, timestamp_enabled, codec_enabled)` 分别门控两个工具族，`evaluate` 改为 `#[cfg(test)]` 测试便捷入口（否则 clippy `-D warnings` 报 dead_code）。
2. **输入域与前缀**（关键字后必须有空白且参数非空；前缀切分统一用 `keyword_arg` + `str::get(..len)`，多字节串不 panic）：
   - Base64：`b64` / `base64` 编码（UTF-8，≤4096 B；主值标准带填充，字段 `Base64URL（无填充）`、`UTF-8 字节数`，tool `base64`）；`b64d` / `base64d` / `unbase64` 解码（去空白、兼容有无填充、标准与 URL-safe，非 UTF-8 或非法输入返回 None，tool `base64-decode`）。
   - URL：`url` / `urlenc` / `urlencode` 编码（RFC 3986 unreserved 保留，空格 `%20`；字段 `表单编码（+）`、`UTF-8 字节数`，tool `url-encode`）；`urld` / `urldec` / `urldecode` 解码（`%XX` 与 `+`→空格，非法 `%` 返回 None，tool `url-decode`）。
   - 哈希：`hash` / `md5` / `sha1` / `sha-1` / `sha256` / `sha-256` + 文本（≤4096 B）；主值 = 所选算法摘要（`hash` 默认 SHA-256），字段 `MD5`、`SHA-1`、`SHA-256`、`UTF-8 字节数`，tool `hash`，副行「文本 → {v} 摘要」按算法替换 `{v}`。
   - JWT：`jwt ` + token（≤16384 B，须恰 3 段）；header/payload 按 Base64URL 无填充解码且均须 JSON object；主值 = payload 紧凑 JSON（单行），字段 `Header`/`Payload`（两空格缩进 pretty JSON）、有 `alg` 时 `算法`、有数值 `exp` 时 `过期时间`（本地 `%Y-%m-%d %H:%M:%S`）；不验签名，tool `jwt`。
3. **AV1 置顶**：`search.rs::rank_hits` 旧分层 run=0 / app=1 / fav=2 / used=3 / 其他=4，`kind:"tool"` 落最后一层，故 `ts 0`（score 6000）被模糊匹配的应用（9000）压住。改为 run=0 / tool=1 / app=2 / fav=3 / used=4 / 其他=5，同层仍按 score 稳定排序（resolved run 7500 > tool 6000，仍最前）；新增 `a_tool_result_outranks_an_application` 断言 tool 胜 app、resolved run 胜 tool。**探针追加修掉一处噪声**：`urld a%20b%2Bc+` 因 `%` 触发 `command_shaped`，首行出现「Windows 找不到文件“urld”」运行行压过解码结果；新增 `run_row_is_noise(has_tool, plan)`（仅当已有工具答案且 `plan.missing.is_some()` 时隐藏未解析的运行建议，已解析程序不隐藏），并补单测 `an_inline_tool_hides_an_unresolved_run_suggestion`。
4. **判据**：全量门禁 19 项全绿 **604.0 s**（`rust-test` 430.7 s，292 通过 / 32 忽略；`rust-clippy` 144.3 s）。`tools::tests` 12 条（新增/更新 `base64_round_trips_text_and_lists_the_url_variant`、`url_encode_and_decode_cover_space_plus_and_percent`、`hash_tools_return_known_digests_and_pick_the_requested_algorithm`（含 detail 断言「文本 → SHA-256 摘要」「文本 → MD5 摘要」）、`jwt_decodes_header_payload_and_expiry`、`each_tool_family_obeys_its_own_switch`、`keyword_prefixes_need_whitespace_and_never_panic_on_cjk`），`search::tests` 新增 AV1 置顶与运行行噪声两条。首次官方产物真机探针抓到副行原样显示 `文本 → {alg} 摘要`（`i18n.rs` 占位符写成 `{alg}` 而 `with_v` 只替换 `{v}`），改成 `{v}` 并补断言后重出官方包再验。
5. **真机取证（官方 1.53.0 产物，WebView2 CDP `--remote-debugging-port=9222`，本机真实索引）**：
   - `b64 hello` → 首行 `aGVsbG8= | 文本 → Base64 | BASE64`，预览字段 `Base64URL（无填充）`=`aGVsbG8`、`UTF-8 字节数`=5；`b64 你好` → `5L2g5aW9`、字节 6。
   - `b64d aGVsbG8=` → `hello`；`b64d 5L2g5aW9` → `你好`；预览 `Base64` 类型 + UTF-8 字节数 5 / 6。
   - `url a b&c` → `a%20b%26c | 文本 → URL 编码 | URL`，预览 `表单编码（+）`=`a+b%26c`、字节 5。
   - `urld a%20b%2Bc+` → 首行 `a b+c | URL 编码 → 文本 | URL`（修复后无运行行）；`urld %E4%BD%A0%E5%A5%BD` → `你好`。
   - `md5 hello` → `5d41402abc4b2a76b9719d911017c592 | 文本 → MD5 摘要 | 哈希`；`sha1 hello` → `aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d | 文本 → SHA-1 摘要`；`sha256 hello` / `hash hello` → `2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824 | 文本 → SHA-256 摘要`；预览列出 MD5 / SHA-1 / SHA-256 / UTF-8 字节数 5。
   - `jwt <含 exp 的 HS256 token>` → 首行 payload 紧凑 JSON `{"alg":"HS256","exp":1893456000,"name":"Ada","sub":"u1"} | JWT 已解码 | JWT`；预览 `Header` / `Payload` pretty JSON 换行正确、`算法`=HS256、`过期时间`=2030-01-01 08:00:00；jwt.io 示例 token 无 `exp` 时不出过期时间字段。
   - `ts 0` → 首行 `1970-01-01 08:00:00 | 0 秒 → 本地时间 | 时间戳`（AV1 修复）；`b64` 裸词与 `md5x hello` 均不出工具行（仍是文件/应用结果）。
   - 设置 › 实用工具：三行「计算器 / 时间戳转换 / 编码与哈希」，编码与哈希描述「用 b64、b64d、url、urld、md5、sha256、jwt 加空格开头，原文转换与摘要直接出在搜索框右侧。」；关闭开关读回 `aria-checked=false`、`settings.json` 落盘 `codecEnabled=false`，启动器 `b64 hello` 工具行消失而 `ts 0` 仍在；重新打开 `codecEnabled=true`，`b64 hello` 恢复首行；探针 `showPreview` 已还原 `false`。
6. **发版链（2026-12-31）**：代码与更新日志提交 `599ea10` 推上 `main`（未推送 0），轻量 tag `v1.53.0` 单独推；Release `v1.53.0`（`https://github.com/yunyu697/kestrel/releases/tag/v1.53.0`）带 nsis（3,086,587 B，sha256 `16F6CB91…BB00`）与 msi（4,321,280 B，sha256 `0AC22D22…80C6E8`）两个资产，`gh release view` 读到 `uploaded` 且体积一致。官方产物 `kestrel.exe` 11,004,928 B / `--version` 读 `Kestrel 1.53.0` / sha256 `9A3C27906D48FE15CDC68B1866864E17D83466A486781F9EAEFAC224DEA2D025`。便携包 `Kestrel-1.53.0-portable-win-x64.zip` 3,970,735 B（build 1033），内层 `kestrel.exe` 11,004,928 B / sha256 与官方产物一致，zip sha256 `DE1E3C9A7D07FAC74FE4923322386D70252C53AC800E777D8ADE00CF1AEE7D5E`；上传 `https://aka.doubaocdn.com/s/l7KaxQ7R7f` 后 GET 核验 200 / `application/zip` / 3,970,735 B / sha256 一致。探针脚本、便携 staging 与临时目录已删。

## 批 AX · 1.54.0 UUID 生成与随机密码（1 项：AX5）

用户「继续」推进 AX5。显示口径完全沿用批 AV/AW：不新增独立页面，不新增 CSS 位置，只复用 `kind:"tool"` 行 + 右侧 `.tool-preview` hero/字段表 + Enter/双击/主按钮复制主值 + Tab/右键逐字段复制。

1. **生成器与显示**：
   - `uuid`（大小写不敏感、trim 后精确匹配整词）生成一个小写 UUID v4（8-4-4-4-12）；行徽标 `UUID`、glyph `hash`、副行「随机生成 → UUID v4」；预览字段 `大写形式`、`版本`=v4、`长度`=36；tool id `tool:uuid`。
   - `pw` 默认 20 位；`pw <长度>` 只接受 4–128 的纯数字（最多 3 位数字），`pw 3`、`pw 129`、`pw 16x`、`pwx` 均返回 None。字符集 = 大写 A–Z + 小写 a–z + 数字 0–9 + 符号 `!@#$%^&*()-_=+[]{}:,.?`（共 84 字符）；先保证四类各至少一个，再 Fisher-Yates 洗牌。预览字段 `长度`、`字符集`（完整字面字符集）；行徽标 `密码`、glyph `lock`、副行「随机生成 → {v} 位密码」；tool id `tool:password`。
2. **随机源与敏感通道**：
   - `os_random(buf)` 调 `windows::Win32::Security::Cryptography::BCryptGenRandom(None, buf, BCRYPT_USE_SYSTEM_PREFERRED_RNG)`，检查 `NTSTATUS::is_ok()`；失败返回 None，不用用户态 PRNG 兜底。`RandomStream` 用 256 字节缓冲，`below(n)` 用拒绝采样去偏。
   - `ToolResult` 新增 `pub sensitive: bool`，生成器两个结果均为 true，旧工具全补 false；`search.rs::tool_hit` 把 `sensitive` 写进 `meta`。
   - `clipboard.rs` 新增 `SUPPRESS_ONCE: Mutex<Option<String>>`：`copy_sensitive(text)` 在持锁状态下 `set_text` 并把 trim 后文本写进槽位；轮询线程持锁 `get_text()` 并调用 `take_suppressed(slot, text)`，命中只更新 `last_text`、不调用 `push_text`，未命中走原历史逻辑；锁覆盖「设置剪贴板 → arm」与「轮询读 → 消费」窗口。
   - `commands::settings::clipboard_copy_sensitive(text)` 只调 `clip::copy_sensitive(&text)`，不写历史、不写日志；`lib.rs` 注册命令；前端 `api.clipboardCopySensitive`。`Launcher.tsx` 的 `copyToolValue(hit, value)` 按 `hit.meta?.sensitive === true` 分流，Enter/双击/预览主按钮（`runHit`）与 Tab/右键动作菜单的 `toolcopy`、`toolfield:i` 全部改走该 helper。
3. **开关**：`model.rs` 新增 `generatorEnabled`（默认 true）；`evaluate_with(raw, lang, timestamp_enabled, codec_enabled, generator_enabled)`，三类工具各自门控；设置 › 实用工具在「编码与哈希」之后新增一行「UUID 与随机密码」，描述「用 uuid 生成 UUID v4，用 pw 或 pw 加长度（4–128）生成随机密码；结果不写入剪贴板历史与日志。」；`e2e/fixtures/settings.ci.json` 补 `generatorEnabled: true`。
4. **判据**：全量门禁 19 项全绿 **102.6 s**（`rust-test` 296 通过 / 32 忽略，新增 `tools::tests` 2 条（`uuid_generates_lowercase_v4_with_copyable_uppercase`、`password_defaults_to_twenty_and_accepts_a_bounded_length`）、`clipboard::tests` 1 条（`a_secret_copy_is_suppressed_once_and_only_for_that_text`）、`search::tests` 1 条（`generator_rows_are_marked_sensitive_for_the_secret_copy_path`）；`rust-clippy` 65.7 s）。
5. **真机取证（官方 1.54.0 产物，WebView2 CDP `--remote-debugging-port=9222`，本机真实索引）**：
   - `uuid` → 首行 `tool:uuid`，标题 `9ce251d7-c18c-4782-a948-eb24f358d93c`（小写 v4）、副行「随机生成 → UUID v4」、徽标「UUID」；预览 hero 与行一致，字段 `大写形式`=`9CE251D7-C18C-4782-A948-EB24F358D93C`、`版本`=v4、`长度`=36、主按钮「复制结果」。`UUID` 大写同样触发。
   - `pw` → 首行 `tool:password`，标题 `Cy)!mU5X:Sn)c]2aR6kl`（20 位）、副行「随机生成 → 20 位密码」、徽标「密码」；预览 hero 一致，字段 `长度`=20、`字符集`=完整 84 字符，字符全部落在字符集内且四类各至少一位。`pw 4` → 4 位含四类字符；`pw 128` → 128 位含四类字符；`pw 3`、`pw 129`、`pw 16x`、`pwx` 均无密码工具行。先查 `pw 21` 再查 `pw` 得到不同值（同值重复输入不触发重搜是输入事件语义，不是生成器缓存）。
   - 复制：`uuid` Enter 后剪贴板为当前小写 UUID、toast「已复制结果到剪贴板」；预览主按钮再复制一次仍一致；Tab 动作菜单为「复制结果↵ / 复制 大写形式 / 复制 版本 / 复制 长度」，点「复制 大写形式」后剪贴板为大写 UUID。`pw` Enter 后剪贴板为当前密码；Tab 菜单为「复制结果↵ / 复制 长度 / 复制 字符集」，点「复制 字符集」后剪贴板为完整字符集。
   - 敏感隔离：上述敏感复制完成后 `clipboard.json` 与复制前**逐字节相同**，仍停在上一条普通复制 `aGVsbG8=`，不含已复制的 UUID/密码/字符集；`qs.log` 不含探针中 UUID 与 20 位密码的生成值。随后 `b64 hello` Enter 复制 `aGVsbG8=`，等待后 `clipboard.json` 新增该条，证明普通工具历史通道未受影响。
   - 设置页 › 实用工具：五行 = 计算器 / 时间戳转换 / 编码与哈希 / UUID 与随机密码 / 其它常驻能力；生成器开关读回 `aria-checked=true`，描述含「结果不写入剪贴板历史与日志」。关闭后 `settings.json` 落盘 `generatorEnabled=false`，`pw`、`uuid` 均无工具行而 `ts 0` 仍出 `tool:timestamp`；重新打开落盘 `generatorEnabled=true`，`pw` 恢复。探针临时开启的 `showPreview=true`、`closeAfterOpen=false` 已随备份还原为 `showPreview=false`、`closeAfterOpen=true`，`clipboard.json`、`qs.log` 与空剪贴板按备份还原。
6. **发版链（2026-12-31）**：代码提交 `9140eeb` 推上 `main`（未推送 0），轻量 tag `v1.54.0` 单独推；Release `v1.54.0`（`https://github.com/yunyu697/kestrel/releases/tag/v1.54.0`）带 nsis（3,094,487 B，sha256 `0EEAC8EB…74937`）与 msi（4,333,568 B，sha256 `CAFE4403…927AD`）两个资产，`gh release view` 读到 `uploaded` 且体积一致。官方产物 `kestrel.exe` 11,020,288 B / `--version` 读 `Kestrel 1.54.0` / sha256 `C04AEF443C219DF2F3E699C10F45E2EB311C0FC24E4C2D250D262E1C46E5E2AC`。便携包 `Kestrel-1.54.0-portable-win-x64.zip` 3,980,352 B（build 1034），内层 `kestrel.exe` 11,020,288 B / sha256 与官方产物一致，zip sha256 `BD8569F298518A8A70DFBD3A11073CFEB839FA65DD7CE119B0EDD885E82F81EE`；上传 `https://aka.doubaocdn.com/s/FqEiLUeKGq` 后 GET 核验 302→200 / `application/zip` / 3,980,352 B / sha256 一致。

## 批 AY · 1.55.0 IPv4 CIDR 子网计算（1 项：AX6）

用户「继续」推进 AX6。复用批 AV/AW/AX 的显示口径：不新增独立页面，不新增 CSS 位置，仍走 `kind:"tool"` 行 + 右侧 `.tool-preview` hero/字段表 + Enter/双击/主按钮复制主值 + Tab/右键逐字段复制。

1. **解析与输出**：
   - 入口只认 `cidr `（`keyword_arg` 大小写不敏感，后须空白、参数 trim 后非空）；`cidr192.168.1.10/24`、`cidr `、普通 `192.168.1.10/24`、IPv6 `2001:db8::/32` 均不触发。
   - `parse_ipv4` 严格点分四段十进制 0–255，拒绝前导零（`192.168.01.1`）、空段、符号；前缀仅纯数字 0–32（`/33`、`/-1`、`/ 24`、带尾缀均返回 None）。
   - 位运算以 `u32` 计算掩码/网络/广播，`u64` 算总数与主机数；/0 得 `0.0.0.0/0`、广播 `255.255.255.255`、可用主机数 `4294967294`、地址总数 `4294967296`；/31 按 RFC 3021 可用主机数 2、范围含网络与广播两点；/32 可用主机数 1、范围单地址。
   - 主值 `network/prefix`（如 `192.168.1.0/24`）；行徽标 `CIDR`、glyph `server`、副行「{输入} → 子网信息」；tool id `tool:cidr`；`sensitive=false`。
   - 预览字段 7 项：网络地址、广播地址、可用主机数、子网掩码、通配符掩码、可用地址范围、地址总数。
2. **开关与接入**：
   - `model.rs` 新增 `cidr_enabled`（`Settings::default` true，旧配置缺字段走容器 `#[serde(default)]` 默认 true）；`evaluate_with` 增第 6 个参数 `cidr_enabled`，四族工具各自门控；`search.rs` 传 `settings.cidr_enabled`。
   - 设置 › 实用工具在「UUID 与随机密码」之后新增「CIDR 子网计算」+ 开关；`types.ts` 加 `cidrEnabled`；`e2e/fixtures/settings.ci.json` 补 true；后端五语（徽标 + 副行 + 7 字段）与前端四语（标签 + 描述）补齐；`releases.ts` 1.55.0 五语、README 历史表 1.55.0。
3. **同批修复（探针发现）**：
   - 首轮真机关闭 `cidrEnabled` 后，启动器仍显示打开时的同一条 `tool:cidr` 结果：`Launcher.tsx` 的 `settings://changed` 监听只 `setSettings`/`applyTheme`，没有重新求值当前查询。修复：监听内取 `queryRef.current`，非空则 `runSearchRef.current?.(q)`；关闭开关后保持查询不变也立即移除 `tool:cidr`，重新打开立即恢复，`ts 0` 等其他工具族不受影响。
4. **判据**：全量门禁 19 项全绿 **142.8 s**（`rust-test` 299 通过 / 32 忽略 68.4 s，新增 `tools::tests` 3 条：`cidr_reports_network_broadcast_and_usable_hosts`、`cidr_handles_point_to_point_single_host_and_whole_space`、`cidr_needs_the_keyword_and_a_strict_ipv4_prefix`；`rust-clippy` 45.5 s）。`check-i18n` 四语各 662 键缺失 0；`releases` 更新日志检查 164 版 / 546 条 / README 164 行通过。
5. **真机取证（官方 1.55.0 产物 build 1036，WebView2 CDP `--remote-debugging-port=9222`，本机真实索引）**：
   - `cidr 192.168.1.10/24` → 首行 `tool:cidr`，标题 `192.168.1.0/24`、副行「192.168.1.10/24 → 子网信息」、徽标 `CIDR`；预览 hero 一致，字段 7 项 = 网络地址 `192.168.1.0`、广播地址 `192.168.1.255`、可用主机数 `254`、子网掩码 `255.255.255.0`、通配符掩码 `0.0.0.255`、可用地址范围 `192.168.1.1 – 192.168.1.254`、地址总数 `256`，主按钮「复制结果」。
   - 边界：`/31 203.0.113.4/31` → `203.0.113.4/31`、hosts 2、range `203.0.113.4 – 203.0.113.5`、total 2；`/32 8.8.8.8/32` → hosts 1、range `8.8.8.8`、mask `255.255.255.255`、wildcard `0.0.0.0`、total 1；`/0 1.2.3.4/0` → `0.0.0.0/0`、hosts `4294967294`、total `4294967296`、range `0.0.0.1 – 255.255.255.254`；`  CIDR   10.1.2.3/8  ` → `10.0.0.0/8`、hosts `16777214`、total `16777216`。
   - 反证：`cidr 192.168.1.10/33`、`192.168.1.10/24`、`cidr `、`cidr192.168.1.10/24`、`cidr 2001:db8::/32` 均无 `tool:cidr` 行。
   - 复制：Enter 后剪贴板 `192.168.1.0/24`、toast「已复制结果到剪贴板」；Tab 动作菜单 8 项「复制结果↵ / 复制 网络地址 / 复制 广播地址 / 复制 可用主机数 / 复制 子网掩码 / 复制 通配符掩码 / 复制 可用地址范围 / 复制 地址总数」，点「复制 广播地址」后剪贴板 `192.168.1.255`。
   - 设置页 › 实用工具：新增行标签「CIDR 子网计算」、描述与开关；旧 settings.json 无 `cidrEnabled` 时读回 `aria-checked=true`；关闭后 `aria-checked=false`、`settings.json` 落盘 `cidrEnabled=false`，同一条 `cidr ...` 查询工具行立即消失、`ts 0` 仍出 `tool:timestamp`；重新打开落盘 true、CIDR 行恢复。探针临时开启的 `showPreview=true`、`closeAfterOpen=false` 与 `settings.json`（6790 B）/`clipboard.json`（70,391 B）/`history.json`（997 B）/`recent.json`（1,653 B）/`qs.log`（609,476 B）及空剪贴板已按备份还原。
6. **发版链（2026-12-31）**：代码提交 `d2190c7` 推上 `main`（未推送 0），轻量 tag `v1.55.0` 单独推；Release `v1.55.0`（`https://github.com/yunyu697/kestrel/releases/tag/v1.55.0`）带 nsis（3,097,008 B，sha256 `7DEF2C90…DC446A`）与 msi（4,333,568 B，sha256 `CA152788…00E4F4`）两个资产，`gh release view` 读到 `uploaded` 且 digest/size 一致。官方产物 `kestrel.exe` 11,032,064 B / `--version` 读 `Kestrel 1.55.0` / sha256 `E710E168C3FE5BB5F557BE669E755B6175F86DBC0E7801E249984B82BEED3663`。便携包 `Kestrel-1.55.0-portable-win-x64.zip` 3,984,770 B（build 1036），内层 `kestrel.exe` 11,032,064 B / sha256 与官方产物一致，zip sha256 `0C99F90B9E7B2129604B64AC0EF89E4BBDC210CC2DFD5083428A4C00CF30781D`；上传 `https://aka.doubaocdn.com/s/sVnJeZINtz` 后 GET 核验 200 / `application/zip` / 3,984,770 B / sha256 一致。

## 批 AZ · 1.55.1 设置窗口按主题贴合左侧导航（1 项：AZ1）

用户报 Fluent 2 设置左侧导航有两条指示线（只保留短的那条，且不能影响其他主题），Ant 左侧导航滚到顶/底时出渐变遮罩（效果不好，删掉），并提出更好的方案是按不同主题把设置窗口高度定成刚好完整显示左侧导航；改动按实际性质走 patch（1.55.0 → 1.55.1，不升 minor）。

1. **Fluent 双指示线**：共享 `.sb-mark` 是整行高（32px）的移动块，Fluent 自己又有 `.sb-nav-item[data-active="true"]::before` 的 3×16px 短竖条，两者叠在一起。修法只动 Fluent：`[data-style="fluent"] .sb-mark { display: none; }`，保留 `::before` 短条；Apple/Material/Ant 没有 `::before`，继续显示与选中行对齐的 `.sb-mark`，不受影响。
2. **删除渐变遮罩**：删 `settings.css` 的四条 `.sb-side[data-edge-top/bottom]` `mask-image` 规则，删 `Settings.tsx` 的 `railEdge` 状态、`railSync`、`ResizeObserver` 与 `data-edge-*` 属性；`e2e/render-shots.mjs` 的 `fadeOk` 改为断言 `mask === "none"`。左栏 `overflow-y:auto` 保留给极小工作区滚动，不再做边缘渐隐。
3. **按主题定窗口高度**：`settings_metrics` 按各主题左栏内容实测取值 —— Apple 670（title 44 + footer 52 + 左栏 574）、Fluent 672（46+52+574）、Ant 668（44+52+572）、Material 938（56+52+830）。Material 原来 62px 格子 ×14 行 + 4px 间距需要 1048px 画布、外框 1096px，超过本机 1920×1032 工作区；改为 Material 3 的 56px 导航项高 + 2px 间距后左栏 830px、画布 938px、外框 986px，可完整显示。新增 `settings_window_size` 统一夹取工作区，并修正旧夹取把阴影边距算在 `avail-24` 之外的问题。
4. **判据**：全量门禁 19 项全绿 **224.6s**（`rust-test` 300 通过 / 32 忽略 142.1s；`rust-clippy` 47.7s）；新增 `window_size_clamps_the_padded_outer_rect`，改写 `every_style_gets_a_canvas_its_rail_fits` 为逐主题精确高度；`test-styles` 断言 Fluent 仅隐 `.sb-mark`、保留 3×16 `::before`、无 `mask-image`/`railEdge`/`data-edge`、Material 56/2/2 规格。
5. **真机取证（官方 1.55.1 产物 build 1037，WebView2 CDP，工作区 1920×1032）**：
   - 日志 `settings resize`：Apple 1072×718、Fluent 1080×720、Material 928×986、Ant 1048×716。
   - Apple：画布 670，左栏 574/574，末行 bottom 626 ≤ 左栏 bottom 636，`over=0`，`mask=none`，`.sb-mark` display block / opacity 1 / h 32 与选中行对齐。
   - Fluent：画布 672，左栏 574/574，末行 628 ≤ 638，`over=0`，`mask=none`，`.sb-mark` display none / h 0，`::before` content `""` / 3px × 16px（只保留短条）。
   - Material：画布 938，左栏 830/830，末行 894 ≤ 904，`over=0`，`rowH=56`，`mask=none`，`.sb-mark` block / h 56 对齐。
   - Ant：画布 668，左栏 572/572，末行 624 ≤ 634，`over=0`，`mask=none`，无 `data-edge-*` 属性，`.sb-mark` block / h 32 对齐。
   - 探针结束已杀进程并按备份还原 `settings.json` / `clipboard.json` / `history.json` / `recent.json` / `qs.log`。
6. **发版链（2026-12-31）**：代码提交 `90312c6` 推上 `main`（未推送 0），轻量 tag `v1.55.1` 单独推；Release `v1.55.1`（`https://github.com/yunyu697/kestrel/releases/tag/v1.55.1`）带 nsis（3,098,860 B，sha256 `B426363C92EF16E8D32F177131AFF94EE0C3ADCE42FED32395C3384F0E263BE3`）与 msi（4,333,568 B，sha256 `49CA56F2BAF322D10D37902642F63C5252BA0622F2C66CC25DD2952FBBFC1EF5`）两个资产，`gh release view` 读到 `uploaded` 且 digest/size 与本地一致。官方产物 `kestrel.exe` 11,031,040 B / `--version` 读 `Kestrel 1.55.1` / sha256 `AC480415829AB35CBEB32DE2875801B622A2A2B1186ADA74B53B651C87E10EE1`。便携包 `Kestrel-1.55.1-portable-win-x64.zip` 3,984,698 B（build 1037），内层 `kestrel.exe` 11,031,040 B / sha256 与官方产物一致，zip sha256 `F1A7200FAE2309C8D608B299615BCDF52786BC7E5542378643E3465BCAF309E1`；上传 `https://aka.doubaocdn.com/s/PvjHbFrE8X` 后 GET 核验 200 / `application/zip` / 3,984,698 B / sha256 一致。

## 批 BA · 1.55.2 网络文件夹中的 Quick Switch 行为补全（1 项：BA1）

用户报「从网络文件夹切换回对话框时不会自动跳转」，并要求检查网络文件夹的所有 QS 行为；本批按缺陷修复走 patch（1.55.1 → 1.55.2，不升 minor）。

1. **根因（实测）**：Explorer 网络文件夹的 `IShellWindows` / `IWebBrowser2::LocationURL()` 返回 `file://127.0.0.1/c$/Windows`（远程主机 `\\127.0.0.1\C$\Windows`）或 `file:///C$/Windows`（`\\localhost\C$\Windows`，shell 丢弃主机名）。`win/monitor.rs::file_url_to_path` 原先只接受 `file:///` 且第二字符是 `:` 的本地盘路径，两种网络 URL 都返回空串。于是 `shell_location` 跳过资源管理器窗口，`explorer_folder_for` 为空，`explorer_path` 与 `push_qs_dir` 都拿不到网络目录：返回对话框时 `maybe_auto_jump` 进入 `auto-jump skipped: no explorer record`，watcher 也记不到网络目录；手动 Ctrl+G 记录的历史同样缺失。
2. **修复**：
   - `file_url_to_path` 支持本地盘、`file://host/share/...`、`file:////server/share`、`file://localhost/C:/...`、`file:///C$/...`（hostless 本机共享补 `\\localhost\`），统一做 `%XX` 解码并把非根尾分隔符去掉；非法/非文件夹 URL 仍返回空串。
   - 路径同一性统一：`state::folder_key` / `same_folder` 把 `/` 与 `\`、大小写、尾分隔符归一，并保留 `C:\` 盘符根；`window::same_folder` 与 `monitor` 的 `last` / explorer record / 当前目录比较都改调 `state::same_folder`；`pathnav.ts` 的 `sameFolder` 与 `recentDirs` 的 key 同样折叠正反斜杠与大小写，网络目录不会因写法在历史中重复，也不会作为当前目录留在最近列表。
   - `apply_folder` / `navigate_to_folder` 在任何路径（地址栏 Edit 快路径与 Ctrl+L 慢路径）之前把 `/` 转成 `\`，`//server/share` 写法的历史项或输入也能落到 UNC 目标；`looks_like_folder_path` 复用 `state::is_absolute_folder`（认 `\\` 与 `//` 两种 UNC 开头），应用文件夹对话框的 UNC 路径会经 fallback 写入归一后的路径。
   - 逐项核对网络文件夹的 QS 行为：资源管理器位置读取、Explorer watcher、返回对话框自动跳转、当前目录地址栏读取（批 AT 的 `rooted_from_band`）、最近目录持久化与去重、QS 上下文子目录基点（`qs_context` 走 `dialog_current_folder`）、输入解析与 `..` / `\` 共享根回退（批 AS 已有）、目标目录写入与跳转、手动 Ctrl+G 历史记录。
3. **测试与判据**：
   - `npm run gate -- --all` 19 项全绿 **51.1s**：`rust-test` 302 passed / 34 ignored（20.7s），`rust-clippy` 通过（3.4s）。
   - 新增 Rust 单测 `turns_explorer_file_urls_into_local_and_network_paths`（本地盘、远程主机、localhost 丢主机、四斜杠、`%24`、尾斜杠、非法 URL）。
   - 新增 live 测试 `reads_a_live_explorers_network_folder`：真实打开两个 Explorer 窗口（`\\localhost\C$\...` 与 `\\127.0.0.1\C$\...`），`explorer_folder_for` 均解析回正确 UNC；新增 live 测试 `moves_a_live_open_dialog_to_a_network_folder_and_back`：真实 `GetOpenFileNameW` 对话框从 `C:\Windows` 跳到 `//localhost/C$/Windows`（正斜杠归一）再返回 `C:\Windows`，两次 `dialog_current_folder` 均读回目标。
   - 新增/更新单测：`window::tests::choosing_a_network_folder_writes_it_into_an_app_dialog`、`looks_like_folder_path` 认 `//server/share/`、`same_folder` 认 `//NAS/Media/` 与 `\\nas\media`；`state::qs_dirs_tests` 验证 `\\NAS\Media`、`\\nas\media\`、`//NAS/Media/` 只留一条；`scripts/test-pathnav.mjs` 增加正反斜杠 `sameFolder` 与 `recentDirs` 去重/当前目录过滤用例。
4. **官方产物与取证边界**：`npx tauri build` 产出官方 `kestrel.exe` 11,033,600 B / `--version` 读 `Kestrel 1.55.2` / sha256 `47F4812CAF10AE5AD005D6B6A939E0F3D68895BC0DEF862B9E7BC9153D9F0B17`；nsis 3,100,353 B / sha256 `CAA5341053F91C0CD4790E0687A7332BE9918E7D07960BC64177A115872637EB`；msi 4,411,392 B / sha256 `8D23CB0D476D9F1A55757FBA9F31D7A569E1D247BB50C24A442058AAEFAE3290`；`build-info.json` 版本 1.55.2 / build 1039。便携包 `Kestrel-1.55.2-portable-win-x64.zip` 4,124,444 B / sha256 `E3C3B4545FDB93EF476575FA3E1DE5C40A98E452FC32D2AF84E73CDC725B51BC`，内层 exe hash 与官方一致；上传 `https://aka.doubaocdn.com/s/5XVVW8bh67` 后 GET 核验 200 / `application/zip` / 4,124,444 B / sha256 一致。**边界**：本会话桌面 `GetForegroundWindow()` 返回 0，打包产物上真实焦点切换的自动跳转端到端探针无法完成（两次尝试日志均停在 `explorer location: 0 shell windows searched` / 焦点未落到对话框）；自动跳转与对话框往返由库内真实窗口 live 测试覆盖，官方产物核验了版本、构建与哈希，不把后者记作端到端通过。探针备份 `qsdirs.json` 与配置已还原。
5. **发版链（2027-01-02）**：代码提交 `9e04dd5` 推上 `main`（未推送 0），轻量 tag `v1.55.2` 单独推；Release `v1.55.2`（`https://github.com/yunyu697/kestrel/releases/tag/v1.55.2`）带 nsis（3,100,353 B，sha256 `CAA53410…872637EB`）与 msi（4,411,392 B，sha256 `8D23CB0D…EFAE3290`），`gh release view` 读到 `uploaded` 且 digest/size 与本地一致。
