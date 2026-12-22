# bulha-apps

블하티비에서 만든 앱들의 **업데이트 정보와 배포 파일**을 모아두는 곳입니다.

앱이 켜질 때 이 저장소의 `update.json`을 읽어, 새 버전이 있으면
사용자에게 알려줍니다. 하루에 한 번만 확인하고, 그 외에는
어떤 정보도 주고받지 않습니다.

## update.json

```
https://raw.githubusercontent.com/hosuproduction-netizen/bulha-apps/main/update.json
```

앱마다 하나씩 항목을 둡니다. 열쇠값은 앱의 번들 ID입니다.

| 항목 | 설명 |
|---|---|
| `name` | 알림에 보여줄 이름 |
| `latestVersion` | 최신 버전 |
| `minimumVersion` | 이 버전보다 낮으면 업데이트를 건너뛸 수 없게 합니다. 비워두면 모두 건너뛸 수 있습니다 |
| `releasedAt` | 배포일 (`YYYY-MM-DD`) |
| `downloadUrl` | 내려받을 파일 주소 |
| `releaseNotesUrl` | 변경 내용을 적어둔 쪽 주소 |
| `notes` | 알림에 보여줄 짧은 줄들. 서너 줄이 적당합니다 |
| `downloads` | 운영체제별 파일 주소. 앱이 이 칸을 먼저 읽고, 없으면 `downloadUrl`을 씁니다 (아래 참고) |

### 운영체제별 주소 (`downloads`)

맥·윈도우 파일이 따로 있으면 `downloads`에 나눠 적습니다. `downloadUrl`에는 맥 파일을 그대로 둡니다
(맥 전용으로 나간 예전 버전은 `downloadUrl`만 읽습니다).

| 앱 | 맥 칸 | 윈도우 칸 |
|---|---|---|
| Stillboard | `downloads.macos` | `downloads.windows` |
| EXIF 프레임 0.9.0 | `downloads.darwin` | `downloads.win32` |
| Auto 한/영 | `downloads.macos` | 없음 (Mac 전용) |

다음 버전부터는 모든 앱이 `macos` / `windows`를 읽도록 맞출 예정입니다.
크리킷(Cre:Kit) 다운로드 버튼은 두 이름을 모두 읽습니다.

### 새 앱을 추가하려면

`apps` 아래에 번들 ID를 열쇠로 항목을 하나 더 넣으면 됩니다.
앱 쪽에는 이 주소를 읽는 코드가 들어가 있어야 합니다.

## 배포

릴리스 태그는 `<앱이름>-v<버전>` 꼴로 답니다.

```
exifframe-v0.8.54
geulkkol-v3.11.0
render-notifier-v1.0.0
auto-hanyeong-v1.1.1
```

서명·공증한 `.pkg`를 그 릴리스에 첨부하고, `update.json`의
`downloadUrl`이 그 파일을 정확히 가리키는지 확인합니다.

## 올린 뒤 확인

위 `update.json` 주소를 브라우저로 열어 내용이 그대로 보이는지,
`downloadUrl`을 눌렀을 때 파일이 받아지는지 두 가지를 봅니다.

## 개인정보처리방침

- [Stillboard](privacy/stillboard.md)

## 클립보드 이미지 넣기

`clipimage/`에 스크립트와 윈도우 설치 프로그램 설정이 있습니다.

- `clipimage-v1.2.3` 태그로 릴리스를 만들면 GitHub Actions가 윈도우 `setup.exe`를 빌드해 그 릴리스에 붙입니다. 맥 `.pkg`는 직접 첨부합니다.
- 태그 버전과 `clipboard-image-insert.lua` 첫 줄의 버전이 다르면 빌드가 멈춥니다.
- `clipimage/` 아래 파일을 바꿔 올리면 시험 빌드만 돌고, 결과는 Actions 화면에서 받을 수 있습니다.

## EXIF 프레임

`exifframe/plugin/`에 플러그인 소스가, `exifframe/installer.iss`에 윈도우 설치 프로그램 설정이 있습니다.

- `exifframe-v1.2.3` 태그로 릴리스를 만들면 GitHub Actions가 윈도우 `setup.exe`를 빌드해 그 릴리스에 붙입니다. 맥 `.pkg`는 직접 첨부합니다.
- 태그 버전과 `package.json`·`manifest.xml`의 버전이 다르면 빌드가 멈춥니다.
- 블랙매직 `WorkflowIntegration.node`는 저장소에 올리지 않습니다. 윈도우 설치 프로그램이 설치할 때 사용자 리졸브의 예제 폴더에서 복사합니다.

## Auto 한/영

번들 ID `com.hipixelplus.DaVinciKeyHelper`, Mac 전용 `.dmg`입니다. 소스는 이 저장소에 없습니다.

- 앱에는 아직 업데이트 확인 기능이 없습니다. `update.json` 항목은 마켓 다운로드 버튼용입니다.
- 새 버전은 `auto-hanyeong-v1.2.3` 태그로 릴리스를 만들고 공증된 `AutoHanYeong-1.2.3.dmg`를 첨부한 뒤, 이 항목의 주소와 버전을 함께 고칩니다.
