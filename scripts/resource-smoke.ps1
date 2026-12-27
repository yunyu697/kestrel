# 启动与占用冒烟：量「索引多久就绪」和「常驻吃到多少」。
#
#   pwsh -NoProfile -File scripts\resource-smoke.ps1 -Exe <kestrel.exe> [-Check] [-Json]
#
# 五段读数（同一台机器、同一个索引、每次都是全新进程）：
#   1. 索引就绪：qs.log 里这一轮的 `setup: index loaded=… (boot Nms)`，即
#      「进程起来到索引能搜」——注意这不是用户能打字的那一刻（页面自绘更晚，
#      那一段归 scripts/perf-smoke.mjs 的「可输入」读数量）。1.32.0 之前索引线程
#      排在窗口创建之后，这个数必然 ≥ 窗口创建耗时；现在两者并行，它会先落地。
#   2. 主进程常驻：工作集 / 私有字节（安静 14 秒后取，避开解码期间的尖峰）。
#   3. WebView2 子进程：本轮新起来的 msedgewebview2 合计，单列出来是因为
#      它不归 Kestrel 的代码管，但用户看到的是「这个应用吃了多少」。
#   4. 空闲 CPU：10 秒内不碰窗口，主进程 + 子进程各自占了多少核。
#   5. 索引条目数：读数没有条目数就没有可比性，换个机器、换个索引全变。
#   6. 网页侧分段：按 `--type=` 把 msedgewebview2 拆成 browser / renderer /
#      gpu-process / utility / crashpad-handler 各自的 WS 与私有。只有一个总数时
#      「能不能降」无从判断：1.33.0 量下来这 350 MB 里只有 GPU 进程 47 MB 私有
#      是可动的，其余是 WebView2 的基线，任何参数都改不动。
#
# -Check 与 docs/perf-res-baseline.json 比，超限 exit 1。这条不进 `npm run gate`
# （门禁是源码级的，这里要一个官方产物），它是发版链上的一步，理由同
# test:footer / design:verify。
#
# 量之前先体检机器（-MaxCpuPct / -MaxDiskQueue / -WaitForIdleSec）：启动耗时这一格
# 会被无关负载打偏，2026-12-27 实测同一份产物在迅雷下载 + 并行编译时读到 421 / 936 ms，
# 机器一空回到 286–288 —— 三跑中位也拦不住这个量级的抢占。忙就等闲下来再量；等到上限
# 还没闲，就把这一轮标成「不作数」（-Check 时 exit 3：既不判绿也不判红，稍后重测）。
# 它只挡「机器忙」，不挡「真的慢」：注入腿（KESTREL_SERIAL_SHARE=1）在空机器上照样要红。
param(
  [string]$Exe,
  [int]$SettleMs = 14000,
  [int]$IdleMs = 10000,
  [double]$MaxCpuPct = 30,
  [double]$MaxDiskQueue = 2,
  [int]$WaitForIdleSec = 90,
  [switch]$Check,
  [switch]$Json
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $Exe) {
  # 官方产物可能落在三处：门禁默认 target、本机为省盘配的 CARGO_TARGET_DIR、
  # 以及 build 脚本里写死的那一个。按顺序找第一份存在的。
  $candidates = @()
  if ($env:CARGO_TARGET_DIR) { $candidates += (Join-Path $env:CARGO_TARGET_DIR 'release\kestrel.exe') }
  $candidates += (Join-Path $root 'src-tauri\target\release\kestrel.exe')
  $candidates += 'D:\cargo-target\folio\release\kestrel.exe'
  $Exe = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}
if (-not (Test-Path -LiteralPath $Exe)) {
  Write-Error "找不到产物：$Exe（先出一版官方 CLI 产物，裸 cargo release 产物不作数）"
  exit 2
}

$logPath = Join-Path $env:LOCALAPPDATA 'Kestrel\qs.log'
function Log-Size {
  if (Test-Path -LiteralPath $logPath) { (Get-Item -LiteralPath $logPath).Length } else { 0 }
}
function Log-Since([long]$offset) {
  if (-not (Test-Path -LiteralPath $logPath)) { return '' }
  # The writer holds the file open: share it rather than failing the whole run.
  try {
    $fs = [IO.File]::Open($logPath, 'Open', 'Read', 'ReadWrite')
  } catch {
    return ''
  }
  try {
    if ($offset -ge $fs.Length) { return '' }
    $fs.Position = $offset
    $buf = New-Object byte[] ($fs.Length - $offset)
    $read = $fs.Read($buf, 0, $buf.Length)
    [Text.Encoding]::UTF8.GetString($buf, 0, $read)
  } finally {
    $fs.Dispose()
  }
}

# 0) 机器体检：CPU 与磁盘队列先看一眼。取不到读数就当作「判不了」，不拦截。
function Get-SystemLoad {
  $cpu = $null
  $queue = $null
  try {
    $p = Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'" -ErrorAction Stop
    if ($p) { $cpu = [double]$p.PercentProcessorTime }
  } catch { }
  foreach ($cls in 'Win32_PerfFormattedData_PerfDisk_LogicalDisk', 'Win32_PerfFormattedData_PerfDisk_PhysicalDisk') {
    if ($null -ne $queue) { break }
    try {
      $d = Get-CimInstance $cls -Filter "Name='_Total'" -ErrorAction Stop
      if ($d) { $queue = [double]$d.CurrentDiskQueueLength }
    } catch { }
  }
  [pscustomobject]@{ cpu = $cpu; queue = $queue }
}
function Test-LoadBusy($load) {
  ($null -ne $load.cpu -and $load.cpu -gt $MaxCpuPct) -or ($null -ne $load.queue -and $load.queue -gt $MaxDiskQueue)
}
function Wait-ForIdleMachine {
  $startedAt = Get-Date
  $deadline = $startedAt.AddSeconds($WaitForIdleSec)
  $load = Get-SystemLoad
  while ((Test-LoadBusy $load) -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 1500
    $load = Get-SystemLoad
  }
  [pscustomobject]@{
    cpu      = $load.cpu
    queue    = $load.queue
    waitedMs = [int]((Get-Date) - $startedAt).TotalMilliseconds
    busy     = (Test-LoadBusy $load)
  }
}

# 1) 索引就绪：冷启动 BootRuns 次，取中位。
# 单次冷启的 boot ms 被文件缓存与磁盘忙闲左右，同一份产物实测能在 640–830 ms 之间跳；
# 拿一次读数去比 15% 容差的基线，红绿由运气决定。三次取中位，噪声不再冒充回退。
# 最后一次启动的进程留着做内存测量，前几次读完就关。
$BootRuns = 3
$boots = New-Object System.Collections.ArrayList
$waits = New-Object System.Collections.ArrayList
$busyRuns = 0
$proc = $null
for ($run = 1; $run -le $BootRuns; $run++) {
  $load = Wait-ForIdleMachine
  [void]$waits.Add($load.waitedMs)
  if ($load.waitedMs -ge 1500) {
    "第 $run 次启动前等机器闲下来 $($load.waitedMs) ms（CPU $($load.cpu)%，磁盘队列 $($load.queue)）"
  }
  if ($load.busy) {
    $busyRuns++
    "第 $run 次启动时机器仍然忙（CPU $($load.cpu)% > $MaxCpuPct 或磁盘队列 $($load.queue) > $MaxDiskQueue），这一跑读数只作参考"
  }
  Get-Process kestrel -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 400
  $offset = Log-Size
  $started = Get-Date
  $proc = Start-Process -FilePath $Exe -PassThru

  # 只认这一轮自己写下的那行（最多 45 s）
  $bootMs = $null; $loadMs = $null; $entries = $null; $packMs = $null
  $deadline = (Get-Date).AddSeconds(45)
  while ((Get-Date) -lt $deadline) {
    $chunk = Log-Since $offset
    if ($chunk -match 'setup: index loaded=\S+ count=(\d+) in (\d+)ms \(boot (\d+)ms\)') {
      $entries = [int]$Matches[1]; $loadMs = [int]$Matches[2]; $bootMs = [int]$Matches[3]
      # 1.41.0 起装载日志分成 read / meta / pack 三段：解压不再单独占一段，
      # 它和解析、装包在同一个工人里跑，所以「解压+解析」这一段叫 pack。
      if ($chunk -match 'index: load phases read=(\d+)ms meta=(\d+)ms pack=(\d+)ms') { $packMs = [int]$Matches[3] }
      break
    }
    Start-Sleep -Milliseconds 100
  }
  if ($null -eq $bootMs) {
    Write-Error "第 $run 次启动 45 s 内没看到索引就绪行（先确认没有别的 Kestrel 实例占着实例锁）"
    exit 2
  }
  [void]$boots.Add($bootMs)
  if ($run -lt $BootRuns) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    $proc = $null
  }
}
$bootSamples = @($boots)
$bootMs = [int](($bootSamples | Sort-Object)[[int][Math]::Floor($bootSamples.Count / 2)])

# 只认自己这棵树：msedgewebview2 是很多应用共用的宿主，按「本轮新出现的进程」
# 筛会把别的 WebView2 应用在测量期间重启的那一套也算进来 —— 实测凭空多出 6 个
# 进程、合计私有虚高约 170 MB。改成从被测进程往下走父子链。
function New-WebviewSet {
  $byParent = @{}
  foreach ($p in @(Get-CimInstance Win32_Process)) {
    $pp = [int]$p.ParentProcessId
    if (-not $byParent.ContainsKey($pp)) { $byParent[$pp] = New-Object System.Collections.ArrayList }
    [void]$byParent[$pp].Add($p)
  }
  $seen = New-Object 'System.Collections.Generic.HashSet[int]'
  $queue = New-Object System.Collections.Queue
  $queue.Enqueue([int]$proc.Id)
  [void]$seen.Add([int]$proc.Id)
  $set = New-Object System.Collections.ArrayList
  while ($queue.Count -gt 0) {
    $id = [int]$queue.Dequeue()
    if (-not $byParent.ContainsKey($id)) { continue }
    foreach ($c in $byParent[$id]) {
      if (-not $seen.Add([int]$c.ProcessId)) { continue }
      if ($c.Name -eq 'msedgewebview2.exe') { [void]$set.Add($c) }
      $queue.Enqueue([int]$c.ProcessId)
    }
  }
  $set
}
function Sum-Webview([string]$field) {
  $sum = 0.0
  foreach ($c in (New-WebviewSet)) {
    $cp = Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue
    if ($cp) { $sum += $cp.$field }
  }
  $sum
}

# 2) 安静下来再取占用：解码与重建都在这之后
$quiet = $SettleMs - [int]((Get-Date) - $started).TotalMilliseconds
if ($quiet -gt 0) { Start-Sleep -Milliseconds $quiet }

$k = Get-Process -Id $proc.Id -ErrorAction SilentlyContinue
if (-not $k) {
  Write-Error '进程提前退出了（先确认没有别的 Kestrel 实例占着实例锁）'
  exit 2
}
$webviewCount = (New-WebviewSet | Measure-Object).Count
$mainWs = [Math]::Round($k.WorkingSet64 / 1MB, 1)
$mainPriv = [Math]::Round($k.PrivateMemorySize64 / 1MB, 1)
$webviewWs = [Math]::Round((Sum-Webview 'WorkingSet64') / 1MB, 1)
$webviewPriv = [Math]::Round((Sum-Webview 'PrivateMemorySize64') / 1MB, 1)
$totalWs = [Math]::Round($mainWs + $webviewWs, 1)
# 工作集之和会把各进程共享的 DLL 页重复计一遍，私有字节不会：拿它当主判据。
$totalPriv = [Math]::Round($mainPriv + $webviewPriv, 1)

# 3) 空闲 CPU
$cpu0 = $k.TotalProcessorTime.TotalSeconds
$wcpu0 = Sum-Webview 'TotalProcessorTime'
$wcpu0s = 0.0
foreach ($c in (New-WebviewSet)) {
  $cp = Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue
  if ($cp) { $wcpu0s += $cp.TotalProcessorTime.TotalSeconds }
}
Start-Sleep -Milliseconds $IdleMs
$k.Refresh()
$cpu1 = $k.TotalProcessorTime.TotalSeconds
$wcpu1s = 0.0
foreach ($c in (New-WebviewSet)) {
  $cp = Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue
  if ($cp) { $wcpu1s += $cp.TotalProcessorTime.TotalSeconds }
}
$idleCpuPct = [Math]::Round((($cpu1 - $cpu0) / ($IdleMs / 1000.0)) * 100, 2)
$webviewCpuPct = [Math]::Round((($wcpu1s - $wcpu0s) / ($IdleMs / 1000.0)) * 100, 2)

# 6) 网页侧分段：这 350 MB 分给谁，动哪一块才有用
$groups = @(
  foreach ($c in (New-WebviewSet)) {
    $cp = Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue
    if (-not $cp) { continue }
    $type = 'browser'
    if ($c.CommandLine -match '--type=([\w-]+)') { $type = $Matches[1] }
    [pscustomobject]@{ type = $type; ws = $cp.WorkingSet64 / 1MB; priv = $cp.PrivateMemorySize64 / 1MB }
  }
) | Group-Object type | Sort-Object Name | ForEach-Object {
  [ordered]@{
    type   = $_.Name
    count  = $_.Count
    wsMB   = [Math]::Round((($_.Group | Measure-Object ws -Sum).Sum), 1)
    privMB = [Math]::Round((($_.Group | Measure-Object priv -Sum).Sum), 1)
  }
}

Get-Process -Id $proc.Id -ErrorAction SilentlyContinue | Stop-Process -Force

$report = [ordered]@{
  exe            = $Exe
  indexReadyMs = $bootMs
  indexReadyMsSamples = $bootSamples
  indexLoadMs    = $loadMs
  indexPackMs    = $packMs
  indexEntries   = $entries
  indexLoadMsPerK = if ($loadMs -and $entries) { [Math]::Round([double]$loadMs / ([double]$entries / 1000.0), 1) } else { $null }
  mainWsMB       = $mainWs
  mainPrivMB     = $mainPriv
  webviewCount   = $webviewCount
  webviewWsMB    = $webviewWs
  webviewPrivMB  = $webviewPriv
  webviewGroups  = $groups
  totalWsMB      = $totalWs
  totalPrivMB    = $totalPriv
  idleCpuPct     = $idleCpuPct
  webviewCpuPct  = $webviewCpuPct
  machineBusyRuns = $busyRuns
  machineWaitedMs = [int](($waits | Measure-Object -Sum).Sum)
}

if ($Json) {
  $report | ConvertTo-Json -Compress
} else {
  $ms = { param($v) if ($null -eq $v) { '—' } else { "$v ms" } }
  "exe            $($report.exe)"
  "索引就绪        $(& $ms $bootMs)（中位，样本 $($bootSamples -join "/")；加载 $(& $ms $loadMs)，装包 $(& $ms $packMs)，$entries 条，$($report.indexLoadMsPerK) ms/千条）"
  "主进程常驻      $mainWs MB（私有 $mainPriv MB）"
  "WebView2 子进程 $webviewWs MB（私有 $webviewPriv MB）/ $webviewCount 个"
  foreach ($g in $groups) {
    "  · $($g.type) ×$($g.count)  $($g.wsMB) MB（私有 $($g.privMB) MB）"
  }
  "合计常驻        $totalWs MB（私有 $totalPriv MB）"
  "空闲 CPU        kestrel $idleCpuPct% / webview $webviewCpuPct% / 合计 $([Math]::Round($idleCpuPct + $webviewCpuPct, 2))%"
  "机器体检        $([Math]::Round((($waits | Measure-Object -Sum).Sum) / 1000.0, 1)) s 等待 / $busyRuns 跑仍在忙（阈值 CPU $MaxCpuPct%、磁盘队列 $MaxDiskQueue）"
}

if ($Check) {
  $basePath = Join-Path $root 'docs\perf-res-baseline.json'
  if (-not (Test-Path -LiteralPath $basePath)) {
    Write-Error "没有基线文件：$basePath"
    exit 2
  }
  $base = Get-Content -LiteralPath $basePath -Raw | ConvertFrom-Json
  $tol = [double]$base.tolerance
  # The index grows on its own as the machine collects files, and decode time
  # follows the entry count. Comparing the absolute "ready" millisecond against
  # a baseline taken on a smaller index turns that growth into a false red, so
  # the allowance scales with the entries the run actually loaded.
  $baseEntries = 0
  if ($base.PSObject.Properties.Name -contains 'entries') { $baseEntries = [double]$base.entries }
  # A metric whose own run-to-run spread is wider than the shared tolerance gets
  # its own band in the baseline, so the judge stays red for a real step and
  # stops reding on the noise it was already showing.
  $tolFor = @{}
  if ($base.PSObject.Properties.Name -contains 'tolerances') {
    foreach ($p in $base.tolerances.PSObject.Properties) { $tolFor[$p.Name] = [double]$p.Value }
  }
  $bad = 0
  ''
  $tolNote = ''
  if ($tolFor.Count) {
    $tolNote = '（' + (($tolFor.GetEnumerator() | Sort-Object Key | ForEach-Object { "$($_.Key) $([int]($_.Value * 100))%" }) -join '、') + '）'
  }
  "基线（$($base.measuredOn)，容差 $([int]($tol * 100))%$tolNote）"
  foreach ($key in $base.metrics.PSObject.Properties.Name) {
    $want = [double]$base.metrics.$key
    $got = if ($key -eq 'indexReadyMs') { $bootMs } else { $report[$key] }
    if ($null -eq $got) { "  · $key 未量到（基线 $want）"; continue }
    $metricTol = if ($tolFor.ContainsKey($key)) { $tolFor[$key] } else { $tol }
    $limit = $want * (1 + $metricTol)
    $note = ''
    if ($key -eq 'indexReadyMs' -and $baseEntries -gt 0 -and $entries -gt 0) {
      $grow = [double]$entries / $baseEntries
      if ($grow -gt 1) { $limit = $limit * $grow }
      $note = "，条数 $entries/$([int]$baseEntries) ×$([Math]::Round($grow, 3))（容差 $([int]($metricTol * 100))%）"
    } elseif ($tolFor.ContainsKey($key)) {
      $note = "（容差 $([int]($metricTol * 100))%）"
    }
    $ok = [double]$got -le $limit
    if (-not $ok) { $bad++ }
    "  $(if ($ok) { '✓' } else { '✗' }) $key  $got（基线 $want，上限 $([Math]::Round($limit, 1))$note）"
  }
  if ($bad) {
    if ($busyRuns -gt 0) {
      "`n$bad 项超出基线，但这一轮有 $busyRuns 跑机器仍然忙 —— 读数不作数（不是红也不是绿）。"
      "等机器闲下来重跑同一份产物再判；要给判据提机器忙的账，先确认不是产物变慢。"
      exit 3
    }
    "`n$bad 项超出基线：先确认是不是回退，再决定改代码还是改基线"
    exit 1
  }
}
