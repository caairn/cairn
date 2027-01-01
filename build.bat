@echo off
rem Builds Cairn.exe with the C# compiler inside Windows (.NET Framework 4.x). Cairn.csproj does the same with the .NET SDK.
setlocal
cd /d "%~dp0"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo ERROR: .NET Framework 4.x csc.exe not found.
  pause
  exit /b 1
)
if not exist "src\CairnLauncher.cs" (
  echo ERROR: src\CairnLauncher.cs not found.
  pause
  exit /b 1
)
set "ICON_ARG="
if exist "assets\cairn.ico" set "ICON_ARG=/win32icon:assets\cairn.ico"
"%CSC%" /nologo /target:winexe /optimize+ /out:"Cairn.exe" %ICON_ARG% ^
  /reference:System.dll ^
  /reference:System.Core.dll ^
  /reference:System.Windows.Forms.dll ^
  /reference:System.Drawing.dll ^
  "src\CairnLauncher.cs"
if %ERRORLEVEL% NEQ 0 (
  echo Build failed with error %ERRORLEVEL%.
  pause
  exit /b %ERRORLEVEL%
)
echo Built Cairn.exe. Keep it next to the app folder.
