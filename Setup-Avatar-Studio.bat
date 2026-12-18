@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
set "AVATAR_SETUP_INTERACTIVE=0"
set "AVATAR_SETUP_LANGUAGE="
set "AVATAR_SETUP_CP="
if exist ".upgrade-lock" (
  call :utf8_console
  if exist "%~dp0setup-console\upgrade.zh.txt" type "%~dp0setup-console\upgrade.zh.txt"
  echo Upgrade unfinished. Wait or use --rollback from the matching package. See START.md.
  if "%~1"=="" pause
  set "AVATAR_SETUP_RESULT=1"
  goto finish
)
if not "%~1"=="" goto read_args
set "AVATAR_SETUP_INTERACTIVE=1"
call :utf8_console
echo.
type "%~dp0setup-console\language.txt"
choice /C 12 /N /M "[1/2]: "
if errorlevel 3 goto cancelled
if not errorlevel 1 goto cancelled
if errorlevel 2 (
  set "AVATAR_SETUP_LANGUAGE=en"
) else (
  set "AVATAR_SETUP_LANGUAGE=zh"
)
goto find_node

:read_args
if "%~1"=="" goto find_node
if /i "%~1"=="-NodePath" set "AVATAR_NODE_EXE=%~2"
if /i "%~1"=="-Language" if /i "%~2"=="en" set "AVATAR_SETUP_LANGUAGE=en"
if /i "%~1"=="-Language" if /i "%~2"=="zh" set "AVATAR_SETUP_LANGUAGE=zh"
shift /1
goto read_args

:find_node
call "%~dp0Find-Avatar-Node.bat"
if defined AVATAR_LAUNCH_NODE goto configure
if /i "%AVATAR_SETUP_LANGUAGE%"=="en" (
  echo Node.js 22.19 or newer was not found.
  echo Windows architecture: %PROCESSOR_ARCHITECTURE% %PROCESSOR_ARCHITEW6432%
) else (
  call :utf8_console
  type "%~dp0setup-console\node-missing.zh.txt"
  echo %PROCESSOR_ARCHITECTURE% %PROCESSOR_ARCHITEW6432%
)
where.exe $PATH:ffmpeg.exe 2>nul
where.exe $PATH:ffprobe.exe 2>nul
if not "%AVATAR_SETUP_INTERACTIVE%"=="1" goto no_installer
where.exe $PATH:winget.exe >nul 2>nul
if errorlevel 1 goto no_installer
if /i "%AVATAR_SETUP_LANGUAGE%"=="en" goto node_prompt_en
type "%~dp0setup-console\install-node.zh.txt"
choice /C YN /N /M "[Y/N]: "
goto node_choice
:node_prompt_en
choice /C YN /N /M "Install official Node.js LTS through WinGet? [Y/N] "
:node_choice
if errorlevel 2 goto no_installer
if not errorlevel 1 goto no_installer
winget install --id OpenJS.NodeJS.LTS --exact --source winget --no-upgrade
if errorlevel 1 goto no_installer
call "%~dp0Find-Avatar-Node.bat"
if not defined AVATAR_LAUNCH_NODE goto no_installer

:configure
"%AVATAR_LAUNCH_NODE%" "%~dp0setup-windows.mjs" %*
set "AVATAR_SETUP_RESULT=%ERRORLEVEL%"
if not "%AVATAR_SETUP_INTERACTIVE%"=="1" goto finish
if "%AVATAR_SETUP_RESULT%"=="0" goto wait_for_key
if /i "%AVATAR_SETUP_LANGUAGE%"=="en" (echo Setup could not finish. See FIRST-RUN.en.md.) else (type "%~dp0setup-console\setup-failed.zh.txt")
goto wait_for_key

:no_installer
set "AVATAR_SETUP_RESULT=1"
if /i "%AVATAR_SETUP_LANGUAGE%"=="en" (
  echo Existing Node.js was not forcibly upgraded. Use the official Windows LTS installer and try again.
  echo https://nodejs.org/en/download ^| FIRST-RUN.en.md
) else (
  type "%~dp0setup-console\node-manual.zh.txt"
)
if not "%AVATAR_SETUP_INTERACTIVE%"=="1" goto finish

:wait_for_key
if /i "%AVATAR_SETUP_LANGUAGE%"=="en" (echo Press any key to close setup.) else (type "%~dp0setup-console\close.zh.txt")
pause >nul
goto finish

:cancelled
set "AVATAR_SETUP_RESULT=0"
:finish
if defined AVATAR_SETUP_CP chcp %AVATAR_SETUP_CP% >nul
exit /b %AVATAR_SETUP_RESULT%

:utf8_console
if defined AVATAR_SETUP_CP exit /b 0
for /f "tokens=2 delims=:" %%C in ('chcp') do for /f "tokens=1" %%D in ("%%C") do set "AVATAR_SETUP_CP=%%D"
chcp 65001 >nul
exit /b 0
