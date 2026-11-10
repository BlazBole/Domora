@echo off
cd /d "%~dp0"
node scripts/runtime.mjs prod stop
if errorlevel 1 echo Ukaz ni uspel. Preglej izpis.
pause
