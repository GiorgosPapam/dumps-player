<#
  Publish a new Dumps Player version to GitHub. Every PC running Dumps Player picks it up
  automatically (checks on start and every 30 minutes; waits until a running exam is finished).

  Usage:
    .\release.ps1 -Version 2.2.0 -Notes "- New thing`n- Fixed thing"
    .\release.ps1 -Version 2.2.0 -NotesFile notes.md
#>
param(
  [Parameter(Mandatory)] [string] $Version,
  [string] $Notes = "",
  [string] $NotesFile = ""
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Version must look like 2.2.0" }
if ($NotesFile) { $Notes = Get-Content $NotesFile -Raw }
if (-not $Notes) { $Notes = "Improvements and fixes." }

# 1. stamp the version
$vf = 'app\version.py'
(Get-Content $vf -Raw) -replace 'VERSION = "[^"]*"', "VERSION = `"$Version`"" | Set-Content $vf -Encoding utf8 -NoNewline

# 2. build
$dist = Join-Path $env:TEMP 'DumpsPlayerRelease'
python -m PyInstaller --noconfirm --clean --log-level WARN --workpath (Join-Path $env:TEMP 'DumpsPlayerBuild') --distpath $dist DumpsPlayer.spec
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
$exe = Join-Path $dist 'DumpsPlayer.exe'

# 3. commit, tag, push
git add -A
git commit -m "Release v$Version"
git tag "v$Version"
git push origin HEAD --tags

# 4. publish the release with the exe attached (this is what the auto-updater downloads)
$nf = Join-Path $env:TEMP "dp-notes-$Version.md"
Set-Content $nf $Notes -Encoding utf8
gh release create "v$Version" $exe --title "Dumps Player $Version" --notes-file $nf
Write-Host "Released v$Version - all PCs will update automatically." -ForegroundColor Green
