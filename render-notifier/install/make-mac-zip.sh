#!/bin/sh
# 맥 설치 묶음(RenderNotifier-Mac.zip)을 만듭니다.
set -e
cd "$(dirname "$0")/.."
out=$(mktemp -d)/RenderNotifier-Mac
mkdir -p "$out/files"
cp "scripts/Deliver/렌더 알리미.lua" "$out/files/deliver.lua"
cp "scripts/Utility/렌더 알리미 설정.lua" "$out/files/settings.lua"
cp support/core.lua support/watcher.lua support/kakao.lua support/connect.lua "$out/files/"
cp -r support/icons "$out/files/icons"
cp install/install-mac.command install/README-mac.txt "$out/"
chmod +x "$out/install-mac.command"
rm -f install/RenderNotifier-Mac.zip
(cd "$out/.." && zip -qr - RenderNotifier-Mac) > install/RenderNotifier-Mac.zip
echo "install/RenderNotifier-Mac.zip"
