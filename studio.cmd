@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
if /i "%~1"=="setup" goto guided
call "%~dp0Find-Avatar-Node.bat"
if not defined AVATAR_LAUNCH_NODE goto missing
"%AVATAR_LAUNCH_NODE%" "%~dp0install.mjs" %*
exit /b %ERRORLEVEL%
:guided
if not "%~2"=="" exit /b 2
call "%~dp0Setup-Bubu-AI-Avatar.bat"
exit /b %ERRORLEVEL%
:missing
echo {"ok":false,"error":"Node.js 22.19+ required","next":"studio.cmd setup","guide":"INSTALL.md"}
exit /b 1
