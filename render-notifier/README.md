# 렌더 알리미 - DaVinci Resolve

다빈치 리졸브 렌더가 끝나면 화면 알림·소리·디스코드·슬랙·카톡(나에게 보내기)으로 알려 주는 스크립트입니다.
따로 켜 두는 앱 없이 다빈치 스크립트만으로 동작합니다.

## 설치

[릴리스](https://github.com/hosuproduction-netizen/bulha-apps/releases/tag/render-notifier-v1.0.0)에서 받습니다.

- **맥**: `RenderNotifier-<버전>.pkg` 를 열어 설치합니다. 화면 알림은 시스템 설정 › 알림 › 스크립트 편집기에서 허용합니다.
- **윈도우**: `RenderNotifier-Setup-<버전>.exe` 를 실행합니다 (‘Windows의 PC 보호’ 창이 뜨면 추가 정보 → 실행). 제거는 설정 › 앱에서 합니다.
- 설치한 뒤 다빈치 리졸브를 다시 켭니다. DaVinci Resolve Studio 에서 동작합니다.

## 배포 파일 만들기

- 버전은 `VERSION` 파일 하나에 적습니다.
- **윈도우**: `render-notifier-v<버전>` 릴리스를 Publish 하면 GitHub Actions(`render-notifier-windows.yml`)가 NSIS 로 setup.exe 를 만들어 릴리스에 붙입니다. 직접 만들려면 `install/make-windows-setup.sh` (makensis 필요).
- **맥**: 맥에서 `install/make-mac-pkg.sh` 를 실행합니다. Developer ID Installer 인증서로 서명하고 `notary` 공증 프로필로 공증까지 합니다. 결과는 `dist/` 에 생깁니다.
- 압축 묶음(zip)이 필요하면 `install/make-windows-zip.sh`, `install/make-mac-zip.sh`.

## 들어 있는 것

| 파일 | 설치 위치 | 하는 일 |
|---|---|---|
| `scripts/Deliver/렌더 알리미.lua` | 다빈치 `Fusion/Scripts/Deliver` | 렌더 설정의 Trigger script 로 고르는 스크립트 |
| `scripts/Utility/렌더 알리미 설정.lua` | 다빈치 `Fusion/Scripts/Utility` | 워크스페이스 › 스크립트 메뉴의 설정 창 |
| `support/core.lua` | `RenderNotifier` 폴더 | 설정, 메시지, 알림 보내기 |
| `support/watcher.lua` | `RenderNotifier` 폴더 | 렌더 동안 진행률을 지켜보는 스크립트 |
| `support/kakao.lua` | `RenderNotifier` 폴더 | 카톡 연결과 나에게 보내기 |
| `support/icons/*.png` | `RenderNotifier/icons` | 설정 창 아이콘 (슬랙·디스코드·카카오톡 로고는 각 회사 브랜드 자료) |
| `support/connect.lua` | `RenderNotifier` 폴더 | 연결하기 공통(로그인 받기), 슬랙·디스코드 연결 |
| `connect/index.html` | GitHub Pages | 슬랙 로그인 뒤 이 컴퓨터로 넘겨 주는 중계 페이지 |

`RenderNotifier` 폴더: 맥 `~/Library/Application Support/RenderNotifier`, 윈도우 `%APPDATA%\RenderNotifier`.
설정(`config.lua`), 카톡 연결 정보(`kakao-token.lua`, 맥은 본인만 읽기 가능), 보낸 기록(`sent.txt`), 기록(`log.txt`)도 여기에 생깁니다.

## 윈도우 설치

`install/make-windows-zip.sh`, `install/make-mac-zip.sh` 로 설치 묶음을 만듭니다. 압축을 풀고 `install-windows.bat` 을 실행하면 위 위치에 복사합니다.

## 사용 방법

![Deliver › Advanced Settings 의 Trigger script 와 Script](connect/guide-trigger-script.png)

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

## 슬랙·디스코드 연결하기

- 설정 창의 **슬랙 연결하기** / **디스코드 연결하기**를 누르면 브라우저에서 로그인하고 알림 받을 채널을 고릅니다. 웹훅 주소는 자동으로 받아 설정에 저장합니다. 주소를 직접 붙여 넣어도 됩니다.
- 디스코드는 `http://localhost:47821/discord` 로 바로 돌아옵니다 (권한: `webhook.incoming`).
- 슬랙은 돌아오는 주소가 https 여야 해서 `https://hosuproduction-netizen.github.io/bulha-apps/render-notifier/connect/` 를 거쳐 `http://localhost:47821/slack` 으로 넘어옵니다 (권한: `incoming-webhook`). 이 페이지는 받은 코드를 그대로 이 컴퓨터로 넘길 뿐 저장하지 않습니다.
- 연결 결과는 브라우저 화면에 `http://localhost:47822/result` 로 한 번 알려 줍니다. 카톡 연결도 같은 화면을 씁니다.

## 카톡 연결

- 설정 창의 **카톡 연결하기**를 누르면 브라우저에서 카카오 로그인이 열립니다. 동의항목은 ‘카카오톡 메시지 전송’ 하나뿐입니다.
- 로그인 후 카카오가 돌려보내는 주소는 `http://localhost:47821/kakao` 입니다. 이 컴퓨터에서 잠깐(최대 3분) 받을 준비를 하므로 연결 코드가 밖으로 나가지 않습니다.
  맥은 기본 `nc`, 윈도우는 PowerShell 로 받습니다.
- 받은 열쇠는 `kakao-token.lua` 에만 저장하고, 만료 전에 알아서 갱신합니다. 두 달 넘게 쓰지 않거나 카카오에서 연결을 끊으면 다시 연결하라고 화면 알림을 띄웁니다.
- 카톡 메시지 버튼은 블하티비 유튜브 구독(`@blehaTV?sub_confirmation=1`)으로 연결합니다. 카카오 앱의 제품 링크 관리에 `https://www.youtube.com`, `https://m.youtube.com` 이 등록돼 있어야 합니다.
- 카카오 메시지 API 한도 때문에 나에게 보내기는 하루 20통 안팎에서 막힐 수 있습니다.
- 맥 화면 알림은 ‘스크립트 편집기’ 이름으로 뜹니다. 시스템 설정 › 알림 › 스크립트 편집기에서 알림을 허용해야 합니다.
