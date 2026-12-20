# 렌더 알리미 (개발 중)

다빈치 리졸브 렌더가 끝나면 화면 알림·소리·디스코드·슬랙으로 알려 주는 스크립트입니다. 카톡 알림은 다음 버전에서 추가합니다.
따로 켜 두는 앱 없이 다빈치 스크립트만으로 동작합니다.

## 들어 있는 것

| 파일 | 설치 위치 | 하는 일 |
|---|---|---|
| `scripts/Deliver/렌더 알리미.lua` | 다빈치 `Fusion/Scripts/Deliver` | 렌더 설정의 Trigger script 로 고르는 스크립트 |
| `scripts/Utility/렌더 알리미 설정.lua` | 다빈치 `Fusion/Scripts/Utility` | 워크스페이스 › 스크립트 메뉴의 설정 창 |
| `support/core.lua` | `RenderNotifier` 폴더 | 설정, 메시지, 알림 보내기 |
| `support/watcher.lua` | `RenderNotifier` 폴더 | 렌더 동안 진행률을 지켜보는 스크립트 |

`RenderNotifier` 폴더: 맥 `~/Library/Application Support/RenderNotifier`, 윈도우 `%APPDATA%\RenderNotifier`.
설정(`config.lua`), 보낸 기록(`sent.txt`), 기록(`log.txt`)도 여기에 생깁니다.

## 사용 방법

1. Deliver › 렌더 설정 › 고급 설정 맨 아래 **Trigger script at** 을 켭니다.
2. **Start** 는 진행률(긴 렌더만 50%·90%)과 완료를, **End** 는 완료만 알립니다.
   Start 는 환경설정 › 시스템 › 일반 › 외부 스크립팅 사용이 ‘로컬’이어야 합니다.
3. Script 를 **렌더 알리미** 로 고릅니다. 렌더 프리셋으로 저장해 두면 다음부터 프리셋만 고르면 됩니다.
4. 알림 받을 곳은 워크스페이스 › 스크립트 › **렌더 알리미 설정** 에서 정합니다.

## 알아 둘 점

- 다빈치는 시작 스크립트가 끝날 때까지 렌더를 기다립니다. 그래서 시작 스크립트는 지켜보기만 띄우고 바로 끝납니다.
- 다빈치가 넘겨주는 값: `job`(작업 ID), `status`(`RenderStarted` / `RenderCompleted`), `error`.
- 인터넷 전송은 맥·윈도우에 기본으로 있는 `curl` 을 씁니다. 웹훅 주소는 디스코드·슬랙 주소 형식만 받습니다.
- DaVinci Resolve Studio 21.1(맥)에서 시험했습니다.
