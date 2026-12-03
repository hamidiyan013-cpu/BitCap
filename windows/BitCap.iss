[Setup]
AppId=BitCap.CaptionEditor
AppName=BitCap
AppVersion=0.2.0
DefaultDirName={localappdata}\Programs\BitCap
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
SetupIconFile=..\editor\assets\bitcap.ico
UninstallDisplayIcon={app}\bitcap.ico
OutputDir=..\dist
OutputBaseFilename=BitCap-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "..\dist\BitCap.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\editor\assets\bitcap.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "Guide-FA.html"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\BitCap\BitCap"; Filename: "{code:Launcher}"; Parameters: "{code:LaunchArgs}"; IconFilename: "{app}\bitcap.ico"
Name: "{userprograms}\BitCap\راهنمای BitCap"; Filename: "{app}\Guide-FA.html"
Name: "{userdesktop}\BitCap"; Filename: "{code:Launcher}"; Parameters: "{code:LaunchArgs}"; IconFilename: "{app}\bitcap.ico"

[Run]
Filename: "{code:Launcher}"; Parameters: "{code:LaunchArgs}"; Description: "Open BitCap"; Flags: nowait postinstall skipifsilent shellexec

[Code]
function EdgePath(): String;
var Path: String;
begin
  Path := ExpandConstant('{commonpf32}\Microsoft\Edge\Application\msedge.exe');
  if FileExists(Path) then begin Result := Path; Exit; end;
  Path := ExpandConstant('{localappdata}\Microsoft\Edge\Application\msedge.exe');
  if FileExists(Path) then begin Result := Path; Exit; end;
  if IsWin64 then begin
    Path := ExpandConstant('{commonpf64}\Microsoft\Edge\Application\msedge.exe');
    if FileExists(Path) then begin Result := Path; Exit; end;
  end;
  Result := '';
end;

function Launcher(Param: String): String;
begin
  Result := EdgePath();
  if Result = '' then Result := ExpandConstant('{app}\BitCap.html');
end;

function LaunchArgs(Param: String): String;
var Path: String;
begin
  Result := '';
  if EdgePath() = '' then Exit;
  Path := ExpandConstant('{app}\BitCap.html');
  StringChangeEx(Path, '%', '%25', True);
  StringChangeEx(Path, '#', '%23', True);
  StringChangeEx(Path, ' ', '%20', True);
  StringChangeEx(Path, '\', '/', True);
  Result := '--app="file:///' + Path + '"';
end;
