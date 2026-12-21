; 클립보드 이미지 넣기 — Windows 설치 프로그램 (Inno Setup 6)
; GitHub Actions가 릴리스 때 이 파일로 setup.exe를 만듭니다.
; 버전은 빌드할 때 /DAppVersion=1.1.0 처럼 넘겨받습니다.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif

[Setup]
AppId={{52EA82D1-2F00-40BB-9890-903B1414905E}
AppName=클립보드 이미지 넣기
AppVersion={#AppVersion}
AppVerName=클립보드 이미지 넣기 {#AppVersion}
AppPublisher=블하티비
AppPublisherURL=https://github.com/hosuproduction-netizen/bulha-apps
VersionInfoVersion={#AppVersion}
; 리졸브가 읽는 사용자별 스크립트 폴더. 사용자 폴더라 관리자 권한이 필요 없습니다.
DefaultDirName={userappdata}\Blackmagic Design\DaVinci Resolve\Support\Fusion\Scripts\Utility
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableWelcomePage=no
DisableReadyPage=yes
PrivilegesRequired=lowest
; 제거 프로그램은 스크립트 폴더 밖에 둡니다.
UninstallFilesDir={userappdata}\BULHA\ClipboardImageInsert
UninstallDisplayName=클립보드 이미지 넣기
OutputDir=output
OutputBaseFilename=BULHA-Clipboard-Image-Insert-{#AppVersion}-windows-setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "korean"; MessagesFile: "Korean.isl"

[Files]
Source: "clipboard-image-insert.lua"; DestDir: "{app}"; DestName: "클립보드 이미지 넣기.lua"; Flags: ignoreversion

[Messages]
WelcomeLabel2=복사한 이미지를 단축키 하나로 DaVinci Resolve에 넣습니다.%n%n· Edit 페이지: 재생헤드 위치, 비어 있는 가장 낮은 비디오 트랙에 5초 길이로%n· Fusion 페이지: MediaIn 노드로%n%n내 사용자 폴더에만 설치되므로 관리자 권한은 필요 없습니다.%n%n설치 전에 DaVinci Resolve를 종료해 주세요.
FinishedLabelNoIcons=마지막으로 단축키를 한 번만 지정하면 됩니다.%n%n1. DaVinci Resolve를 실행합니다.%n2. 맨 위 메뉴 DaVinci Resolve → Keyboard Customization…을 엽니다. (Ctrl+Alt+K)%n3. 오른쪽 위 검색창에 "클립보드"를 입력합니다.%n4. Workspace → Scripts → 클립보드 이미지 넣기 줄의 Keystroke 칸을 누르고 Ctrl+Alt+V를 누릅니다.%n5. 오른쪽 아래 Save를 눌러 저장합니다.%n%n이미 쓰고 있는 키라는 경고가 뜨면 Cancel을 누르고 다른 키를 고르세요.
FinishedLabel=마지막으로 단축키를 한 번만 지정하면 됩니다.%n%n1. DaVinci Resolve를 실행합니다.%n2. 맨 위 메뉴 DaVinci Resolve → Keyboard Customization…을 엽니다. (Ctrl+Alt+K)%n3. 오른쪽 위 검색창에 "클립보드"를 입력합니다.%n4. Workspace → Scripts → 클립보드 이미지 넣기 줄의 Keystroke 칸을 누르고 Ctrl+Alt+V를 누릅니다.%n5. 오른쪽 아래 Save를 눌러 저장합니다.%n%n이미 쓰고 있는 키라는 경고가 뜨면 Cancel을 누르고 다른 키를 고르세요.
