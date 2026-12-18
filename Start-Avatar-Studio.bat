@echo off
setlocal
cd /d "%~dp0"
if exist ".upgrade-lock" (
  if exist "%~dp0setup-console\upgrade.zh.txt" call :upgrade_message
  echo Upgrade unfinished. Wait or use --rollback from the matching package. See START.md.
  if not "%~1"=="--no-browser" if not "%~1"=="--check" pause
  exit /b 1
)
call "%~dp0Find-Avatar-Node.bat"
if not defined AVATAR_LAUNCH_NODE (
  echo Node.js 22.19+ required. First run: Setup-Bubu-AI-Avatar.bat
  echo FIRST-RUN.md ^| FIRST-RUN.en.md
  if /i not "%~1"=="--check" if /i not "%~1"=="--no-browser" pause
  exit /b 1
)
if /i "%~1"=="--check" (
  "%AVATAR_LAUNCH_NODE%" -p "process.version+' - '+process.execPath"
  exit /b
)
set "AVATAR_LAUNCH_OPTION=--launch"
if /i "%~1"=="--no-browser" set "AVATAR_LAUNCH_OPTION=--launch-no-browser"
"%AVATAR_LAUNCH_NODE%" "%~dp0setup-windows.mjs" %AVATAR_LAUNCH_OPTION%
set "AVATAR_LAUNCH_RESULT=%ERRORLEVEL%"
if not "%AVATAR_LAUNCH_RESULT%"=="0" if /i not "%~1"=="--no-browser" pause
exit /b %AVATAR_LAUNCH_RESULT%

:upgrade_message
set "AVATAR_LAUNCH_CP="
for /f "tokens=2 delims=:" %%C in ('chcp') do for /f "tokens=1" %%D in ("%%C") do set "AVATAR_LAUNCH_CP=%%D"
if defined AVATAR_LAUNCH_CP chcp 65001 >nul
type "%~dp0setup-console\upgrade.zh.txt"
if defined AVATAR_LAUNCH_CP chcp %AVATAR_LAUNCH_CP% >nul
exit /b 0
