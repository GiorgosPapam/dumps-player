# Builds DumpsPlayer.exe straight into the "Dumps Player" folder next to this source folder.
# One-time setup: python -m pip install pywebview pymupdf pyinstaller
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$work = Join-Path $env:TEMP 'DumpsPlayerBuild'
$dist = Join-Path (Split-Path $PSScriptRoot -Parent) 'Dumps Player'
python -m PyInstaller --noconfirm --clean --workpath $work --distpath $dist DumpsPlayer.spec
if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed" }
Write-Host "Built: $(Join-Path $dist 'DumpsPlayer.exe')"
