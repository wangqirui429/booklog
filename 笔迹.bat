@echo off
chcp 65001 >nul
cd /d "%~dp0"
node scripts/dev.js --open
echo.
pause
