@echo off
chcp 65001 >nul
title Wizard - Anbardari Pro Install
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Download from https://nodejs.org (LTS)
  pause
  exit /b 1
)
node scripts\install.mjs
pause
