@echo off
cd /d "%~dp0"
set PORT=4174
echo Open http://127.0.0.1:4174 after Cabinet starts.
echo Leave this window open while using the app.
node server/index.js
pause
