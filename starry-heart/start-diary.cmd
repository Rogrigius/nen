@echo off
chcp 65001 >nul
title Дневник — сервер
cd /d "%~dp0"
if not exist .env.local (
  echo Нет файла .env.local с ADMIN_PASSWORD — создай его по инструкции.
  pause
  exit /b 1
)
:loop
call npm run serve
echo Сервер остановился, перезапускаю через 5 секунд...
timeout /t 5 /nobreak >nul
goto loop
