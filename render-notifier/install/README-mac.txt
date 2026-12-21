렌더 알리미 — 맥 설치

1. 압축을 풉니다.
2. install-mac.command 를 마우스 오른쪽 클릭 → 열기 → 열기 를 누릅니다.
   (더블클릭으로 열리지 않으면 터미널에서: bash 폴더경로/install-mac.command)
3. 다빈치 리졸브를 다시 켭니다.
4. 화면 알림: 시스템 설정 › 알림 › 스크립트 편집기 에서 알림을 허용합니다.

사용 방법
- 워크스페이스 › 스크립트 › 렌더 알리미 설정 에서 알림 받을 곳(화면·소리·슬랙·디스코드·카카오톡)을 연결합니다.
- Deliver › Render Settings › Advanced Settings 에서 Trigger script 를 체크하고, 하단 Script 에서 ‘렌더 알리미’를 선택합니다.
  Start: 진행률(긴 렌더만 50%·90%)과 완료 / End: 완료만
  Start 는 환경설정 › 시스템 › 일반 › 외부 스크립팅 사용이 ‘로컬’이어야 합니다.

설치되는 곳
- ~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts/Deliver/렌더 알리미.lua
- ~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts/Utility/렌더 알리미 설정.lua
- ~/Library/Application Support/RenderNotifier (설정·기록·연결 정보)

지우려면 위 두 파일과 RenderNotifier 폴더를 삭제하면 됩니다.
DaVinci Resolve Studio 에서 동작합니다.
