@echo off
cd /d "%~dp0"
set HOST=127.0.0.1
set PORT=3000
set COOKIE_SECURE=false
node server.js
pause
