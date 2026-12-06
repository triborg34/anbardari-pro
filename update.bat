@echo off
chcp 65001 >nul
title Wizard - Anbardari Pro Update
cd /d "%~dp0"
node scripts\update.mjs
pause
