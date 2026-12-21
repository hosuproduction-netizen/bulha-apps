; 렌더 알리미 윈도우 설치 파일 (NSIS 3, 유니코드)
; 빌드: install/make-windows-setup.sh  (한글 이름 원본은 build/ 에 영문 이름으로 복사해 넣는다)
; 관리자 권한 없이 지금 사용자에게만 설치한다.

Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!define APPNAME "렌더 알리미"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\RenderNotifier"
!define SCRIPTS "$APPDATA\Blackmagic Design\DaVinci Resolve\Support\Fusion\Scripts"

Name "${APPNAME}"
Caption "${APPNAME} ${VERSION} 설치"
BrandingText "블하티비 · bulha-apps"
OutFile "..\dist\RenderNotifier-Setup-${VERSION}.exe"
InstallDir "$APPDATA\RenderNotifier"
Icon "render-notifier.ico"
UninstallIcon "render-notifier.ico"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1042 "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=1042 "FileDescription" "${APPNAME} - DaVinci Resolve 렌더 알림 설치"
VIAddVersionKey /LANG=1042 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1042 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1042 "CompanyName" "블하티비"
VIAddVersionKey /LANG=1042 "LegalCopyright" "블하티비"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!define MUI_ICON "render-notifier.ico"
!define MUI_UNICON "render-notifier.ico"
!define MUI_ABORTWARNING

!define MUI_WELCOMEPAGE_TITLE "${APPNAME} ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "다빈치 리졸브 렌더가 끝나면 화면 알림·소리·슬랙·디스코드·카카오톡으로 알려 주는 스크립트를 설치합니다.$\r$\n$\r$\nDaVinci Resolve Studio 에서 동작합니다. 설치는 지금 사용자에게만 되며 관리자 권한이 필요 없습니다."
!define MUI_FINISHPAGE_TITLE "설치했습니다"
!define MUI_FINISHPAGE_TEXT "다빈치 리졸브를 다시 켠 뒤$\r$\n워크스페이스 › 스크립트 › 렌더 알리미 설정 에서 알림 받을 곳을 연결합니다.$\r$\n$\r$\nDeliver › Render Settings › Advanced Settings 에서 Trigger script 를 체크하고, 하단 Script 에서 ‘렌더 알리미’를 선택하면 렌더가 끝날 때 알려 드립니다."
!define MUI_FINISHPAGE_LINK "사용 방법 보기"
!define MUI_FINISHPAGE_LINK_LOCATION "https://github.com/hosuproduction-netizen/bulha-apps/tree/main/render-notifier"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"

Function .onInit
  ; 다빈치가 켜져 있으면 다시 켜야 한다고 미리 알린다.
  nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq Resolve.exe" /NH'
  Pop $0
  Pop $1
  StrCpy $2 $1 11
  ${If} $2 == "Resolve.exe"
    MessageBox MB_OK|MB_ICONINFORMATION "다빈치 리졸브가 켜져 있습니다.$\r$\n설치는 그대로 진행되며, 설치 뒤 다빈치를 다시 켜야 스크립트 목록에 나타납니다."
  ${EndIf}
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  File "..\support\core.lua"
  File "..\support\watcher.lua"
  File "..\support\kakao.lua"
  File "..\support\connect.lua"
  SetOutPath "$INSTDIR\icons"
  File "..\support\icons\*.png"

  CreateDirectory "${SCRIPTS}\Deliver"
  CreateDirectory "${SCRIPTS}\Utility"
  SetOutPath "${SCRIPTS}\Deliver"
  File "/oname=렌더 알리미.lua" "..\build\deliver.lua"
  SetOutPath "${SCRIPTS}\Utility"
  File "/oname=렌더 알리미 설정.lua" "..\build\settings.lua"

  SetOutPath "$INSTDIR"
  File "render-notifier.ico"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME} - DaVinci Resolve"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "블하티비"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\render-notifier.ico"
  WriteRegStr HKCU "${UNINSTKEY}" "URLInfoAbout" "https://github.com/hosuproduction-netizen/bulha-apps/tree/main/render-notifier"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "${SCRIPTS}\Deliver\렌더 알리미.lua"
  Delete "${SCRIPTS}\Utility\렌더 알리미 설정.lua"
  Delete "$INSTDIR\core.lua"
  Delete "$INSTDIR\watcher.lua"
  Delete "$INSTDIR\kakao.lua"
  Delete "$INSTDIR\connect.lua"
  RMDir /r "$INSTDIR\icons"
  Delete "$INSTDIR\render-notifier.ico"
  Delete "$INSTDIR\uninstall.exe"
  MessageBox MB_YESNO|MB_ICONQUESTION "설정과 연결 정보(웹훅 주소, 카톡 연결)도 지울까요?$\r$\n다시 설치할 때 그대로 쓰려면 ‘아니요’를 누르십시오." IDNO keep
    RMDir /r "$INSTDIR"
  keep:
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTKEY}"
SectionEnd
