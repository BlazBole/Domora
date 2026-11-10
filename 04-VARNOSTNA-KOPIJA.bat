@echo off
cd /d "%~dp0"
node scripts/backup.mjs
if errorlevel 1 echo Ukaz ni uspel. Preglej izpis.
pause
