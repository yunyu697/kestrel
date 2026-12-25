#Requires -Version 7.0
<#
.SYNOPSIS
    One release, start to package — the mechanical half of a Kestrel version.

.DESCRIPTION
    The fixed cost of every Kestrel version used to be the same forty minutes of
    hand work: three version numbers, the build info, the whole gate set, the
    installer build, the portable folder and its zip, two hashes. None of it
    needed judgement, and skipping one of them is how 1.7.38 ended up published
    with no installer attached — the release existed, the updater had nothing to
    download.

    This script does those steps in order and stops at the first failure. It
    does not touch git, does not write the changelog entry, and does not create
    the GitHub release: those carry words a person has to write. It prints the
    commands for them at the end with the paths already filled in.

.EXAMPLE
    pwsh -File scripts/release.ps1 -Version 1.7.39 -Notes "旧的先做完..."
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Version,
    [Parameter(Mandatory = $true)][string]$Notes,
    [switch]$SkipGate,
    [switch]$SkipBuild,
    [string]$TargetDir = "D:\cargo-target-kestrel"
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }
function Ok($text) { Write-Host "   $text" -ForegroundColor Green }

function Assert($condition, $message) {
    if (-not $condition) { throw $message }
}

if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "版本号要是 x.y.z：$Version" }

Step "预检"
Assert (Test-Path "$repo\package.json") "不在仓库根目录：$repo"
Assert ((git rev-parse --abbrev-ref HEAD).Trim() -eq "main") "当前不在 main 分支"
$dirty = @(git status --porcelain | Where-Object { $_ -notmatch '^\?\? \.tmp/' })
Assert ($dirty.Count -eq 0) ("工作区有未提交改动，先提交再发版：`n" + ($dirty -join "`n"))
$existingTags = @(git tag --list "v$Version")
Assert ($existingTags.Count -eq 0) "tag v$Version 已存在"
Assert (Test-Path $TargetDir) "构建目录不存在：$TargetDir（先跑一次 cargo build，或指定 -TargetDir）"
$current = (Get-Content "$repo\package.json" -Raw | ConvertFrom-Json).version
Assert ($current -ne $Version) "版本已经是 $Version 了，发版必须换号"

# The changelog has to be in the tree before the build, not after it. Writing it
# afterwards shipped the first 1.7.39 installers without their own release notes
# (`releases.ts` is bundled into the exe) and cost a second full `tauri build`.
$releasesText = [IO.File]::ReadAllText("$repo\src\shared\releases.ts")
Assert ($releasesText.Contains("version: `"$Version`"")) "src/shared/releases.ts 里还没有 $Version 的条目：先写更新日志再发版"
$readmeText = [IO.File]::ReadAllText("$repo\README.md")
Assert ($readmeText.Contains("| $Version |")) "README.md 的版本表里还没有 $Version 一行"
$releaseCount = ([regex]::Matches($releasesText, "version: `"$([regex]::Escape($Version))`"")).Count
Assert ($releaseCount -eq 1) "releases.ts 里 $Version 出现了 $releaseCount 次，条目只该有一条"

Ok "当前 $current → 目标 $Version，工作区干净，tag 未占用，更新日志与 README 已就位"

Step "版本三处同步"
$edits = @(
    @{ Path = "$repo\package.json"; Pattern = '("version":\s*")[^"]+(")'; Label = "package.json" },
    @{ Path = "$repo\src-tauri\tauri.conf.json"; Pattern = '("version":\s*")[^"]+(")'; Label = "tauri.conf.json" },
    @{ Path = "$repo\src-tauri\Cargo.toml"; Pattern = '(?m)^(version\s*=\s*")[^"]+(")'; Label = "Cargo.toml" }
)
foreach ($e in $edits) {
    $text = [IO.File]::ReadAllText($e.Path)
    $new = [regex]::Replace($text, $e.Pattern, "`${1}$Version`${2}", 1)
    if ($new -eq $text) { throw "$($e.Label) 没找到版本号，模板变了？" }
    [IO.File]::WriteAllText($e.Path, $new)
    Ok "$($e.Label) → $Version"
}

Step "构建信息"
& npm run build:info --silent
Assert ($LASTEXITCODE -eq 0) "build:info 失败"
Ok "build-info 已生成"

if (-not $SkipGate) {
    Step "门禁（npm run gate）"
    $env:CARGO_TARGET_DIR = $TargetDir
    & npm run gate
    Assert ($LASTEXITCODE -eq 0) "门禁红了，先修再发版；单条重跑：npm run gate -- <名字>"
    Ok "门禁全绿"
}

if (-not $SkipBuild) {
    Step "出包（npx tauri build）"
    Get-Process kestrel -ErrorAction SilentlyContinue | Stop-Process -Force
    $env:CARGO_TARGET_DIR = $TargetDir
    & npx tauri build
    Assert ($LASTEXITCODE -eq 0) "tauri build 失败"
}

Step "产物核对"
$exe = Join-Path $TargetDir "release\kestrel.exe"
$nsis = Join-Path $TargetDir "release\bundle\nsis\Kestrel_${Version}_x64-setup.exe"
$msi = Join-Path $TargetDir "release\bundle\msi\Kestrel_${Version}_x64_zh-CN.msi"
foreach ($f in @($exe, $nsis, $msi)) {
    Assert (Test-Path $f) "缺少产物：$f"
}
Ok ("exe {0:N0} B / setup {1:N0} B / msi {2:N0} B" -f (Get-Item $exe).Length, (Get-Item $nsis).Length, (Get-Item $msi).Length)

Step "便携包"
$dir = Join-Path $repo "dist-release\Kestrel-$Version-portable-win-x64"
$zip = "$dir.zip"
if (Test-Path $dir) { throw "便携目录已存在，先移走：$dir" }
New-Item -ItemType Directory -Path $dir | Out-Null
Copy-Item $exe (Join-Path $dir "kestrel.exe")
$readme = @"
Kestrel $Version 便携版（Windows x64）

直接双击 kestrel.exe 即可运行，不需要安装。
首次启动会在 %APPDATA%\com.kestrel.launcher 建立索引（约 67 万个文件），
索引建好后可开即搜；设置里的「运行状态」页可以看索引与更新状态。

便携版与安装版共用同一份配置和索引目录，可以随时换用。

本版要点：$Notes
"@
[IO.File]::WriteAllText((Join-Path $dir "README.txt"), $readme, [Text.UTF8Encoding]::new($false))
Compress-Archive -Path (Join-Path $dir "*") -DestinationPath $zip -CompressionLevel Optimal
$exeHash = (Get-FileHash (Join-Path $dir "kestrel.exe") -Algorithm SHA256).Hash.ToLower()
$zipHash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
Ok ("目录 {0}" -f $dir)
Ok ("zip  {0}  {1:N0} B" -f $zip, (Get-Item $zip).Length)
Ok "exe sha256 $exeHash"
Ok "zip sha256 $zipHash"

Step "剩下要人来做的"
$zipName = Split-Path -Leaf $zip
Write-Host @"
1. 写更新日志：src/shared/releases.ts 加 $Version 条目（标题 + 两三条），README 的版本行同步
2. 真机截图：用本版 exe 抓启动器 + 设置页两张，存 docs/shot-$Version-*.png
3. 提交并打标：
     git add -A
     git -c http.proxy=http://127.0.0.1:7897 -c http.sslBackend=openssl commit -m "release: $Version"
     git -c http.proxy=http://127.0.0.1:7897 -c http.sslBackend=openssl push
     git tag v$Version; git push origin v$Version
4. 建 Release 并附安装包（1.7.38 就是漏了这步，更新器拿到 0 个资产）：
     gh release create v$Version "$nsis" "$msi" --repo yunyu697/kestrel --title "$Version" --notes-file <说明.md>
5. 便携 zip 上传核验后再交付：
     $zip
6. 台账：audit-ledger.md 追加本轮 K 编号，坑台账按需 add / verify / save
"@ -ForegroundColor Yellow
