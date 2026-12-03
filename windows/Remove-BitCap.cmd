@echo off
setlocal
choice /M "Remove the installed BitCap editor and its shortcuts"
if errorlevel 2 exit /b
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $dest=Join-Path $env:LOCALAPPDATA 'BitCap-Editor'; $shell=New-Object -ComObject WScript.Shell; foreach($folder in @('Desktop','Programs')){$p=Join-Path ($shell.SpecialFolders.Item($folder)) 'BitCap Editor.lnk'; if(Test-Path -LiteralPath $p){Remove-Item -LiteralPath $p}}; foreach($name in @('BitCap.html','bitcap.ico','Guide-FA.html')){$p=Join-Path $dest $name; if(Test-Path -LiteralPath $p){Remove-Item -LiteralPath $p}}; if((Test-Path -LiteralPath $dest) -and !(Get-ChildItem -LiteralPath $dest -Force)){Remove-Item -LiteralPath $dest}"
if errorlevel 1 pause
