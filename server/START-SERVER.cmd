@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is required. & pause & exit /b 1)
echo Open http://127.0.0.1:8768/ in Chrome after the server starts.
node server.cjs
pause
