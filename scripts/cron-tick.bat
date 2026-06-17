@echo off
REM AI Trading Copilot — Cron Tick Script
REM
REM Schedule this with Windows Task Scheduler to run every 1 minute.
REM
REM To install:
REM   1. Open Task Scheduler (taskschd.msc)
REM   2. Action > Create Basic Task
REM   3. Name: "AI Trading Cron Tick"
REM   4. Trigger: Daily, start at 00:00, repeat every 1 minute indefinitely
REM   5. Action: Start a program
REM      Program: C:\path\to\this\cron-tick.bat
REM   6. Save.

setlocal

REM === CONFIG ===
set APP_URL=http://localhost:3000

REM === RUN ===
echo [%date% %time%] Triggering cron tick...
curl -s -X POST %APP_URL%/api/cron/tick > NUL 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [%date% %time%] Tick OK
) else (
    echo [%date% %time%] Tick FAILED — is the Next.js app running on %APP_URL%?
)
endlocal
