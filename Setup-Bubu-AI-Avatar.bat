@echo off
setlocal DisableDelayedExpansion
rem Transfer control without CALL so quoted arguments are not expanded twice.
"%~dp0Setup-Avatar-Studio.bat" %*
