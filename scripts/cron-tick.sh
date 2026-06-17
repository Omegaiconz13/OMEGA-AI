#!/usr/bin/env bash
# AI Trading Copilot — Cron Tick Script (Linux/macOS)
#
# Add to crontab:
#   * * * * * /path/to/this/cron-tick.sh >> /tmp/ai-trading-cron.log 2>&1
#
set -e
APP_URL="${APP_URL:-http://localhost:3000}"
echo "[$(date)] Triggering cron tick..."
curl -fsS -X POST "$APP_URL/api/cron/tick" && echo "[$(date)] Tick OK" || echo "[$(date)] Tick FAILED"
