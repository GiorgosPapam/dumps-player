<#
  Publish a new Dumps Player version to GitHub. Every PC running Dumps Player picks it up
  automatically (checks on start, every 2 minutes and when the window is focused; waits until a running exam is finished).

  Usage:
    .\release.ps1 -Version 2.2.0 -Notes "- New thing`n- Fixed thing"
    .\release.ps1 -Version 2.2.0 -NotesFile notes.md
#>
param(
  [Parameter(Mandatory)] [string] $Version,
  [string] $Notes = "",
  [string] $NotesFile = ""
)
$ErrorActionPreference = 'Continue'   # native tools write progress to stderr; we check exit codes instead
Set-Location $PSScriptRoot
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Version must look like 2.2.0" }
if ($NotesFile) { $Notes = Get-Content $NotesFile -Raw }
if (-not $Notes) { $Notes = "Improvements and fixes." }

# 1. stamp the version
$vf = 'app\version.py'
$utf8 = New-Object System.Text.UTF8Encoding($false)   # no BOM
[IO.File]::WriteAllText((Resolve-Path $vf), ((Get-Content $vf -Raw) -replace 'VERSION = "[^"]*"', "VERSION = `"$Version`""), $utf8)

# 2. build  (use the real interpreter; bare "python" can resolve to the Windows Store stub)
$dist = Join-Path $env:TEMP 'DumpsPlayerRelease'
$pyArgs = @('-m','PyInstaller','--noconfirm','--clean','--log-level','WARN','--workpath',(Join-Path $env:TEMP 'DumpsPlayerBuild'),'--distpath',$dist,'DumpsPlayer.spec')
if (Get-Command py -ErrorAction SilentlyContinue) { & py -3 @pyArgs } else { & python @pyArgs }
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
$exe = Join-Path $dist 'DumpsPlayer.exe'

# 3. commit, tag, push
git add -A
git commit -q -m @"
Release v$Version

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>
"@   # may be empty if nothing changed besides the build
git tag "v$Version"
if ($LASTEXITCODE -ne 0) { throw "Tag v$Version already exists" }
git push -q origin HEAD --tags
if ($LASTEXITCODE -ne 0) { throw "git push failed" }

# 4. publish the release with the exe attached (this is what the auto-updater downloads)
$nf = Join-Path $env:TEMP "dp-notes-$Version.md"
[IO.File]::WriteAllText($nf, $Notes, $utf8)
gh release create "v$Version" $exe --title "Dumps Player $Version" --notes-file $nf
if ($LASTEXITCODE -ne 0) { throw "gh release create failed" }
# 5. tell every running app right now (they still verify and download from GitHub)
$topic = [regex]::Match((Get-Content $vf -Raw), 'PUSH_TOPIC = "([^"]+)"').Groups[1].Value
if ($topic) {
  try { Invoke-RestMethod -Method Post -Uri "https://ntfy.sh/$topic" -Body "v$Version" -Headers @{ Title = "Dumps Player $Version" } | Out-Null; Write-Host "Push sent to running apps." }
  catch { Write-Host "Push failed ($($_.Exception.Message)) - apps will still find the update within 2 minutes." -ForegroundColor Yellow }
}
Write-Host "Released v$Version - all PCs will update automatically." -ForegroundColor Green
