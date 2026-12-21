#!/bin/bash
# 맥 설치 파일(dist/RenderNotifier-<버전>.pkg)을 만듭니다. 맥에서 실행합니다.
# - "Developer ID Installer" 인증서가 있으면 서명하고, 공증 프로필(기본 notary)이 있으면 공증·스테이플까지 합니다.
# - 인증서 이름을 직접 주려면: INSTALLER_IDENTITY="Developer ID Installer: 이름 (팀ID)" ./make-mac-pkg.sh
# - 공증 프로필 이름이 다르면: NOTARY_PROFILE=이름 ./make-mac-pkg.sh
set -e
cd "$(dirname "$0")/.."
version="$(tr -d '[:space:]' < VERSION)"
profile="${NOTARY_PROFILE:-notary}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

echo "▶ 렌더 알리미 $version pkg 만들기"
mkdir -p "$work/scripts/files" "$work/resources" dist
cp install/mac-pkg/postinstall "$work/scripts/"
cp "scripts/Deliver/렌더 알리미.lua" "$work/scripts/files/deliver.lua"
cp "scripts/Utility/렌더 알리미 설정.lua" "$work/scripts/files/settings.lua"
cp support/core.lua support/watcher.lua support/kakao.lua support/connect.lua "$work/scripts/files/"
cp -R support/icons "$work/scripts/files/icons"
chmod +x "$work/scripts/postinstall"
for f in welcome.html conclusion.html; do sed "s/__VERSION__/$version/g" "install/mac-pkg/$f" > "$work/resources/$f"; done
sed "s/__VERSION__/$version/g" install/mac-pkg/distribution.xml > "$work/distribution.xml"

pkgbuild --nopayload --scripts "$work/scripts" --identifier com.bulha.rendernotifier --version "$version" "$work/component.pkg" >/dev/null

identity="${INSTALLER_IDENTITY:-$(security find-identity -v -p basic | sed -n 's/.*"\(Developer ID Installer:[^"]*\)".*/\1/p' | head -1)}"
out="dist/RenderNotifier-$version.pkg"
rm -f "$out"
if [ -n "$identity" ]; then
  echo "▶ 서명: $identity"
  productbuild --distribution "$work/distribution.xml" --resources "$work/resources" --package-path "$work" --sign "$identity" "$out" >/dev/null
else
  echo "⚠︎ Developer ID Installer 인증서가 없어 서명하지 않은 pkg 를 만듭니다."
  echo "  (Xcode › Settings › Accounts › Manage Certificates › + › Developer ID Installer)"
  productbuild --distribution "$work/distribution.xml" --resources "$work/resources" --package-path "$work" "$out" >/dev/null
  echo "✓ 완료(서명 없음): $out"
  exit 0
fi

if xcrun notarytool history --keychain-profile "$profile" >/dev/null 2>&1; then
  echo "▶ 공증 요청 (몇 분 걸립니다)"
  xcrun notarytool submit "$out" --keychain-profile "$profile" --wait
  xcrun stapler staple "$out"
  spctl -a -vv -t install "$out" || true
  echo "✓ 완료(서명·공증): $out"
else
  echo "⚠︎ 공증 정보 '$profile' 가 없어 서명만 했습니다. 한 번만 만들어 두면 됩니다:"
  echo "  xcrun notarytool store-credentials $profile --apple-id 애플ID --team-id 35RC6TR2Q7"
  echo "✓ 완료(서명만): $out"
fi
open -R "$out" 2>/dev/null || true
