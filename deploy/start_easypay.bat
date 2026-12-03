@echo off
echo ====================================================
echo   EasyPay Dedicated Server Deploy & Start (Port 5050)
echo ====================================================
cd /d "%~dp0\.."

echo [1/4] Pulling latest code from GitHub...
git pull origin main

echo [2/4] Installing production Node dependencies...
call npm install --omit=dev

echo [3/4] Starting / Reloading EasyPay via PM2 on Port 5050...
call pm2 describe easypay-api >nul 2>&1
if %errorlevel%==0 (
    call pm2 reload ecosystem.config.js --update-env
) else (
    call pm2 start ecosystem.config.js
)
call pm2 save

echo [4/4] Done! Current PM2 status:
call pm2 status
pause
