@echo off
title Sentra Lomba & Kolaborasi Mahasiswa UTU (Multi-Device Server)
echo ====================================================================
echo   Sentra Lomba ^& Kolaborasi Mahasiswa UTU
echo   Mode 100%% Offline ^& Multi-Device (HP, Tablet/iPad, Laptop, PC)
echo ====================================================================
echo.
echo Alamat IP jaringan akan ditampilkan di terminal di bawah ini.
echo Buka browser Laptop di: http://127.0.0.1:8000
echo.
start "" http://127.0.0.1:8000
python "%~dp0backend\server.py"
pause
