@echo off
cd /d "%~dp0"
node scripts/setup.mjs --env prod
if errorlevel 1 echo Ukaz ni uspel. Preglej izpis.
pause
