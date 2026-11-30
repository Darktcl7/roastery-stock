@echo off
title Roastery Stock Management
cd /d "%~dp0"

echo ========================================================
echo   ROASTERY STOCK MASTER - MANAJEMEN STOK & POS SYNC
echo ========================================================
echo.
echo Folder Kerja: %CD%
echo Membuka aplikasi di browser...
echo.

start "" "http://localhost:3000"
node local-server.js

pause


