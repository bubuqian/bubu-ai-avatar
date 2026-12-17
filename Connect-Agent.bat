@echo off
setlocal DisableDelayedExpansion
set "AVATAR_CONNECT_CP="
for /f "tokens=2 delims=:" %%C in ('chcp') do for /f "tokens=1" %%D in ("%%C") do set "AVATAR_CONNECT_CP=%%D"
chcp 65001 >nul
call "%~dp0Find-Avatar-Node.bat"
if defined AVATAR_LAUNCH_NODE goto connect
echo Install Node.js 22.19+ via Setup-Bubu-AI-Avatar.bat first.
echo 请先运行 Setup-Bubu-AI-Avatar.bat 安装 Node.js 22.19 或更高版本。
set "AVATAR_CONNECT_RC=1"
goto done
:connect
"%AVATAR_LAUNCH_NODE%" "%~dp0connect-agent.mjs" %*
set "AVATAR_CONNECT_RC=%ERRORLEVEL%"
:done
if not "%~1"=="" goto exit
echo Press any key to close / 按任意键关闭
pause >nul
:exit
if defined AVATAR_CONNECT_CP chcp %AVATAR_CONNECT_CP% >nul
exit /b %AVATAR_CONNECT_RC%
