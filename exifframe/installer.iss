; EXIF 프레임 — Windows 설치 프로그램 (Inno Setup 6)
; GitHub Actions가 exifframe-v* 릴리스 때 이 파일로 setup.exe를 만듭니다.
; 버전은 빌드할 때 /DAppVersion=0.9.0 처럼 넘겨받습니다.
;
; 블랙매직 WorkflowIntegration.node 는 설치 파일에 넣지 않고,
; 설치할 때 사용자 컴퓨터의 리졸브 예제 폴더에서 복사합니다.
; 그래서 리졸브가 업데이트되어도 항상 짝이 맞습니다.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif

#define PluginId "com.hoyeonkim.resolve.exifframe"
#define ResolveSupport "{commonappdata}\Blackmagic Design\DaVinci Resolve\Support"

[Setup]
AppId={{2A03823A-1032-4C16-8555-46E3F6A7DAE1}
AppName=EXIF 프레임
AppVersion={#AppVersion}
AppVerName=EXIF 프레임 {#AppVersion}
AppPublisher=블하티비
AppPublisherURL=https://github.com/hosuproduction-netizen/bulha-apps
VersionInfoVersion={#AppVersion}
DefaultDirName={#ResolveSupport}\Workflow Integration Plugins\{#PluginId}
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableWelcomePage=no
DisableReadyPage=yes
; 리졸브의 플러그인 폴더는 모든 사용자용 시스템 폴더라 관리자 권한이 필요합니다.
PrivilegesRequired=admin
UninstallFilesDir={commonappdata}\BULHA\ExifFrame
UninstallDisplayName=EXIF 프레임
UninstallDisplayIcon={uninstallexe}
OutputDir=output
OutputBaseFilename=EXIF-Frame-{#AppVersion}-windows-setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "korean"; MessagesFile: "Korean.isl"

[InstallDelete]
; 예전 설치본을 통째로 지우고 새로 깝니다. 쓰지 않는 파일이 남지 않게 합니다.
Type: filesandordirs; Name: "{app}"

[Files]
Source: "plugin\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "{code:WorkflowIntegrationNode}"; DestDir: "{app}"; DestName: "WorkflowIntegration.node"; Flags: external ignoreversion

[Messages]
WelcomeLabel2=사진 아래에 카메라·렌즈·촬영 정보를 넣는 DaVinci Resolve 플러그인입니다.%n%n설치 전에 DaVinci Resolve를 종료해 주세요.%n%nDaVinci Resolve Studio가 설치되어 있어야 합니다.
FinishedLabelNoIcons=설치가 끝났습니다.%n%nDaVinci Resolve를 실행한 뒤 맨 위 메뉴 Workspace → Workflow Integrations → EXIF 프레임 을 열면 됩니다.%n%nWindows에서는 TIFF 파일을 직접 열 수 없습니다. TIFF 원본은 리졸브에 올린 뒤 "다빈치에서 가져오기"를 써 주세요.
FinishedLabel=설치가 끝났습니다.%n%nDaVinci Resolve를 실행한 뒤 맨 위 메뉴 Workspace → Workflow Integrations → EXIF 프레임 을 열면 됩니다.%n%nWindows에서는 TIFF 파일을 직접 열 수 없습니다. TIFF 원본은 리졸브에 올린 뒤 "다빈치에서 가져오기"를 써 주세요.

[Code]
var
  NodePath: String;

function FindWorkflowIntegrationNode(): String;
var
  Examples: String;
  Candidates: array[0..3] of String;
  I: Integer;
begin
  Result := '';
  Examples := ExpandConstant('{#ResolveSupport}\Developer\Workflow Integrations\Examples\');
  Candidates[0] := 'SamplePlugin';
  Candidates[1] := 'SamplePromisePlugin';
  Candidates[2] := 'CompatibleSamplePlugin';
  Candidates[3] := 'ScriptTestPlugin';
  for I := 0 to 3 do
  begin
    if FileExists(Examples + Candidates[I] + '\WorkflowIntegration.node') then
    begin
      Result := Examples + Candidates[I] + '\WorkflowIntegration.node';
      Exit;
    end;
  end;
end;

function InitializeSetup(): Boolean;
begin
  NodePath := FindWorkflowIntegrationNode();
  if NodePath = '' then
  begin
    MsgBox('DaVinci Resolve Studio의 플러그인 구성 요소를 찾지 못했습니다.' + #13#10 + #13#10 +
           'DaVinci Resolve Studio를 먼저 설치한 뒤 다시 실행해 주세요.',
           mbError, MB_OK);
    Result := False;
  end
  else
    Result := True;
end;

function WorkflowIntegrationNode(Param: String): String;
begin
  Result := NodePath;
end;
