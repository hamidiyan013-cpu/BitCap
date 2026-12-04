[Setup]
AppId=BitCap.CaptionEditor
AppName=BitCap
AppVersion=1.1.0
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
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
Source: "..\dist\desktop\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\dist\BitCap.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\editor\assets\bitcap.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "Guide-FA.html"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\BitCap\BitCap"; Filename: "{app}\BitCap.exe"; IconFilename: "{app}\bitcap.ico"
Name: "{userprograms}\BitCap\راهنمای BitCap"; Filename: "{app}\Guide-FA.html"
Name: "{userdesktop}\BitCap"; Filename: "{app}\BitCap.exe"; IconFilename: "{app}\bitcap.ico"

[Run]
Filename: "{app}\BitCap.exe"; Description: "Open BitCap"; Flags: nowait postinstall skipifsilent shellexec

