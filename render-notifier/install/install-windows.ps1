# 렌더 알리미 윈도우 설치
# 다빈치 리졸브 스크립트 폴더와 RenderNotifier 폴더에 파일을 복사합니다.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$scripts = Join-Path $env:APPDATA "Blackmagic Design\DaVinci Resolve\Support\Fusion\Scripts"
$support = Join-Path $env:APPDATA "RenderNotifier"

if (-not (Test-Path (Join-Path $env:APPDATA "Blackmagic Design\DaVinci Resolve"))) {
  Write-Host "다빈치 리졸브 설정 폴더를 찾지 못했습니다. 리졸브를 한 번 실행한 뒤 다시 설치해 주세요." -ForegroundColor Yellow
}

foreach ($dir in @("$scripts\Deliver", "$scripts\Utility", $support)) {
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
}

Copy-Item -Force "$here\files\deliver.lua" "$scripts\Deliver\렌더 알리미.lua"
Copy-Item -Force "$here\files\settings.lua" "$scripts\Utility\렌더 알리미 설정.lua"
foreach ($name in @("core.lua", "watcher.lua", "kakao.lua", "connect.lua")) {
  Copy-Item -Force "$here\files\$name" "$support\$name"
}
New-Item -ItemType Directory -Force -Path "$support\icons" | Out-Null
Copy-Item -Force "$here\files\icons\*.png" "$support\icons\"

Write-Host ""
Write-Host "설치했습니다." -ForegroundColor Green
Write-Host " - $scripts\Deliver\렌더 알리미.lua"
Write-Host " - $scripts\Utility\렌더 알리미 설정.lua"
Write-Host " - $support"
Write-Host ""
Write-Host "다빈치 리졸브를 다시 켜야 스크립트 목록에 나타납니다."
