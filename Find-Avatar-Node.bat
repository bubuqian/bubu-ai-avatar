@echo off
rem Used only by the two launchers; does not change Windows PATH or registry settings.
set "AVATAR_LAUNCH_NODE="
if defined AVATAR_NODE_EXE call :candidate "%AVATAR_NODE_EXE%"
set "AVATAR_SAVED_NODE="
if exist "%~dp0avatar-node.path" set /p "AVATAR_SAVED_NODE="<"%~dp0avatar-node.path"
if defined AVATAR_SAVED_NODE call :candidate "%AVATAR_SAVED_NODE%"
if defined ProgramW6432 call :candidate "%ProgramW6432%\nodejs\node.exe"
call :candidate "%ProgramFiles%\nodejs\node.exe"
call :candidate "%LOCALAPPDATA%\Programs\nodejs\node.exe"
call :candidate "%LOCALAPPDATA%\Microsoft\WinGet\Links\node.exe"
if not defined AVATAR_LAUNCH_NODE for /f "delims=" %%I in ('where.exe $PATH:node.exe 2^>nul') do call :candidate "%%I"
if defined AVATAR_LAUNCH_NODE exit /b 0
exit /b 1
:candidate
if defined AVATAR_LAUNCH_NODE exit /b
if not exist "%~1" exit /b
"%~1" -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit((major>22||(major===22&&minor>=19))&&!/WindowsApps.+OpenAI[.]Codex/i.test(process.execPath)?0:1)" >nul 2>&1
if not errorlevel 1 set "AVATAR_LAUNCH_NODE=%~1"
exit /b
