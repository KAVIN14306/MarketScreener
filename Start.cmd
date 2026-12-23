@echo off
cd /d "%~dp0"
if not exist quotes.js python refresh.py
if not exist quotes.js (
 echo History unavailable. Please retry later.
 pause
 exit /b 1
)
python server.py --open
