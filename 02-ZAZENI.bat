@echo off
cd /d "%~dp0"
node scripts/runtime.mjs prod start
if errorlevel 1 echo Ukaz ni uspel. Preglej izpis.
pause
