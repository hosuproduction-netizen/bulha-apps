#!/bin/sh
# 윈도우 설치 파일(dist/RenderNotifier-Setup-<버전>.exe)을 만듭니다. NSIS(makensis) 필요.
set -e
cd "$(dirname "$0")/.."
version=$(cat VERSION)
rm -rf build && mkdir -p build dist
cp "scripts/Deliver/렌더 알리미.lua" build/deliver.lua
cp "scripts/Utility/렌더 알리미 설정.lua" build/settings.lua
(cd install && makensis -V2 -DVERSION="$version" windows-setup.nsi)
rm -rf build
echo "dist/RenderNotifier-Setup-$version.exe"
