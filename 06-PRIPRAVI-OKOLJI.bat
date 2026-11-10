@echo off
cd /d "%~dp0"
node scripts/setup-worktrees.mjs
if errorlevel 1 echo Ukaz ni uspel. Preglej izpis.
pause
