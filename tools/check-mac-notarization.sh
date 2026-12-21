#!/bin/bash
# bulha-apps 릴리스에 올린 맥 파일(.pkg/.dmg)이 서명·공증됐는지 확인합니다. 맥에서 실행합니다.
#   ./tools/check-mac-notarization.sh            최신 릴리스들의 맥 파일 전부
#   ./tools/check-mac-notarization.sh 파일.pkg    내 컴퓨터의 파일 하나
set -u
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

ok() { printf "  \033[32m✓\033[0m %s\n" "$1"; }
no() { printf "  \033[31m✗\033[0m %s\n" "$1"; }

check_pkg() {
  local f="$1" sig
  sig="$(pkgutil --check-signature "$f" 2>&1)"
  if echo "$sig" | grep -q "signed by a developer certificate issued by Apple for distribution"; then
    ok "서명: $(echo "$sig" | sed -n 's/^ *1\. //p' | head -1)"
  else
    no "서명 없음 (또는 배포용 인증서가 아님)"
  fi
  if echo "$sig" | grep -q "Notarization: trusted by the Apple notary service"; then ok "공증: 애플 공증 확인"; else no "공증 안 됨"; fi
  if xcrun stapler validate "$f" >/dev/null 2>&1; then ok "공증 표(staple) 붙어 있음 — 인터넷이 없어도 경고 없음"; else no "공증 표(staple) 없음"; fi
  if spctl -a -t install "$f" >/dev/null 2>&1; then ok "게이트키퍼: 설치 허용"; else no "게이트키퍼: 경고가 뜹니다"; fi
}

check_dmg() {
  local f="$1" mnt app
  if xcrun stapler validate "$f" >/dev/null 2>&1; then ok "dmg 공증 표(staple) 붙어 있음"; else no "dmg 에 공증 표(staple) 없음"; fi
  if spctl -a -t open --context context:primary-signature "$f" >/dev/null 2>&1; then ok "게이트키퍼: dmg 열기 허용"; else no "게이트키퍼: dmg 를 열 때 경고가 뜹니다"; fi
  mnt="$work/mnt-$RANDOM"
  mkdir -p "$mnt"
  if hdiutil attach -nobrowse -readonly -mountpoint "$mnt" "$f" >/dev/null 2>&1; then
    for app in "$mnt"/*.app; do
      [ -d "$app" ] || continue
      local name; name="$(basename "$app")"
      if codesign --verify --deep --strict "$app" >/dev/null 2>&1; then
        ok "$name 서명: $(codesign -dv "$app" 2>&1 | sed -n 's/^Authority=//p' | head -1)"
      else
        no "$name 서명 확인 실패"
      fi
      if spctl -a -t exec "$app" >/dev/null 2>&1; then ok "$name 게이트키퍼: 실행 허용 (공증됨)"; else no "$name 게이트키퍼: 실행할 때 경고가 뜹니다"; fi
    done
    hdiutil detach "$mnt" -quiet >/dev/null 2>&1
  else
    no "dmg 를 열지 못했습니다"
  fi
}

check() {
  local f="$1"
  echo ""
  echo "■ $(basename "$f")"
  case "$f" in
    *.pkg) check_pkg "$f" ;;
    *.dmg) check_dmg "$f" ;;
    *) echo "  (pkg/dmg 만 확인합니다)" ;;
  esac
}

if [ $# -gt 0 ]; then
  for f in "$@"; do check "$f"; done
  exit 0
fi

echo "bulha-apps 릴리스의 맥 파일을 받아서 확인합니다…"
urls="$(curl -fsSL "https://api.github.com/repos/hosuproduction-netizen/bulha-apps/releases?per_page=30" \
  | /usr/bin/python3 -c '
import json, sys
seen = set()
for r in json.load(sys.stdin):
    if r.get("draft"): continue
    app = r["tag_name"].rsplit("-v", 1)[0]
    if app in seen: continue          # 앱마다 최신 릴리스만
    seen.add(app)
    for a in r["assets"]:
        if a["name"].lower().endswith((".pkg", ".dmg")):
            print(r["tag_name"] + " " + a["browser_download_url"])
')"
[ -n "$urls" ] || { echo "릴리스 목록을 받지 못했습니다."; exit 1; }
while read -r tag url; do
  f="$work/$(basename "$url")"
  curl -fsSL -o "$f" "$url" || { echo ""; echo "■ $tag: 받지 못했습니다 ($url)"; continue; }
  echo ""; echo "[$tag]"
  check "$f"
done <<< "$urls"
echo ""
