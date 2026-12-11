@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto no_node
node "%~dp0scripts\launch-antigravity-with-skin.mjs" %*
if errorlevel 1 goto failed
echo.
timeout /t 3 /nobreak >nul 2>nul
exit /b 0
:no_node
echo [ERROR] Node.js not found in PATH.
pause
exit /b 1
:failed
echo.
echo [ERROR] Launch failed. Please check the message above.
pause
exit /b 1
