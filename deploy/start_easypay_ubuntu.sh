#!/usr/bin/env bash
set -e

echo "===================================================="
echo "  EasyPay Ubuntu / aaPanel Deploy & Start (Port 5050)"
echo "===================================================="

cd "$(dirname "$0")/.."

echo "[1/4] Pulling latest code from GitHub..."
git pull origin main

echo "[2/4] Installing production Node dependencies..."
npm install --omit=dev

echo "[3/4] Starting / Reloading EasyPay via PM2 on Port 5050..."
if pm2 describe easypay-api >/dev/null 2>&1; then
  pm2 reload ecosystem.config.js --update-env
else
  pm2 start ecosystem.config.js
fi
pm2 save

echo "[4/4] Done! Current PM2 status:"
pm2 status
