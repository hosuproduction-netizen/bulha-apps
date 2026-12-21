#!/bin/sh
# 윈도우 설치 묶음(RenderNotifier-Windows.zip)을 만듭니다. 압축 안 파일 이름은 영문이라 깨지지 않습니다.
set -e
cd "$(dirname "$0")/.."
out=$(mktemp -d)/RenderNotifier-Windows
mkdir -p "$out/files"
cp "scripts/Deliver/렌더 알리미.lua" "$out/files/deliver.lua"
cp "scripts/Utility/렌더 알리미 설정.lua" "$out/files/settings.lua"
cp support/core.lua support/watcher.lua support/kakao.lua support/connect.lua "$out/files/"
cp -r support/icons "$out/files/icons"
cp install/install-windows.bat install/install-windows.ps1 install/README-windows.txt "$out/"
rm -f install/RenderNotifier-Windows.zip
(cd "$out/.." && zip -qr - RenderNotifier-Windows) > install/RenderNotifier-Windows.zip
echo "install/RenderNotifier-Windows.zip"
