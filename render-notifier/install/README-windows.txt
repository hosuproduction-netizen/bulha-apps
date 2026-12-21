렌더 알리미 — 윈도우 설치

1. 이 폴더 전체를 압축 해제합니다.
2. install-windows.bat 을 더블클릭합니다.
   (‘Windows의 PC 보호’ 창이 뜨면 ‘추가 정보’ → ‘실행’)
3. 다빈치 리졸브를 다시 켭니다.

사용 방법
- 워크스페이스 › 스크립트 › 렌더 알리미 설정 에서 알림 받을 곳(화면·소리·디스코드·슬랙·카톡)을 고릅니다.
- Deliver › 렌더 설정 › 고급 설정 맨 아래 Trigger script at 을 켜고 Script 를 ‘렌더 알리미’로 고릅니다.
  Start: 진행률(10분 넘는 렌더는 50%·90%)과 완료 / End: 완료만
  Start 는 환경설정 › 시스템 › 일반 › 외부 스크립팅 사용이 ‘로컬’이어야 합니다.

설치되는 곳
- %APPDATA%\Blackmagic Design\DaVinci Resolve\Support\Fusion\Scripts\Deliver\렌더 알리미.lua
- %APPDATA%\Blackmagic Design\DaVinci Resolve\Support\Fusion\Scripts\Utility\렌더 알리미 설정.lua
- %APPDATA%\RenderNotifier (설정·기록·카톡 연결 정보)

지우려면 위 두 파일과 RenderNotifier 폴더를 삭제하면 됩니다.
