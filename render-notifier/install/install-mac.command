#!/bin/bash
# 렌더 알리미 맥 설치: 다빈치 리졸브 스크립트 폴더와 RenderNotifier 폴더에 파일을 복사합니다.
set -e
here="$(cd "$(dirname "$0")" && pwd)"
scripts="$HOME/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts"
support="$HOME/Library/Application Support/RenderNotifier"

mkdir -p "$scripts/Deliver" "$scripts/Utility" "$support/icons"
cp "$here/files/deliver.lua" "$scripts/Deliver/렌더 알리미.lua"
cp "$here/files/settings.lua" "$scripts/Utility/렌더 알리미 설정.lua"
cp "$here/files/core.lua" "$here/files/watcher.lua" "$here/files/kakao.lua" "$here/files/connect.lua" "$support/"
cp "$here/files/icons/"*.png "$support/icons/"

echo ""
echo "설치했습니다."
echo " - $scripts/Deliver/렌더 알리미.lua"
echo " - $scripts/Utility/렌더 알리미 설정.lua"
echo " - $support"
echo ""
echo "다빈치 리졸브를 다시 켜야 스크립트 목록에 나타납니다."
echo "화면 알림을 받으려면 시스템 설정 › 알림 › 스크립트 편집기에서 알림을 허용해 주십시오."
