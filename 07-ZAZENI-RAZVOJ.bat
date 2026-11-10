@echo off
cd /d "%~dp0"
node scripts/runtime.mjs razvoj start
if errorlevel 1 echo Ukaz ni uspel. Preglej izpis.
pause
