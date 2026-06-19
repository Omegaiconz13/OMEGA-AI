@echo off
REM ================================================================
REM Register Windows Scheduled Task for TradeHub Auto-Trade Cron
REM ================================================================
REM 
REM This registers a task that calls the cron tick endpoint every minute.
REM It ensures the auto-trade scan, morning brief, and other scheduled
REM jobs run even when the browser is not open.
REM
REM Requirements:
REM   - Both the TradeHub backend and Next.js frontend must be running
REM   - Run this script "As Administrator"
REM
REM To remove the task later:
REM   schtasks /Delete /TN "TradeHubCronTick" /F
REM ================================================================

set APP_URL=http://localhost:3000
set TASK_NAME=TradeHubCronTick

echo.
echo ========================================
echo  TradeHub — Register Cron Scheduled Task
echo ========================================
echo.
echo This will register a task that runs every minute
echo calling: %APP_URL%/api/cron/tick
echo.
echo Make sure the TradeHub backend and frontend are running!
echo.

schtasks /Create /SC MINUTE /TN "%TASK_NAME%" /TR "cmd.exe /c curl -fsS -X POST %APP_URL%/api/cron/tick > nul 2>&1" /F

if %ERRORLEVEL% EQU 0 (
    echo.
    echo [SUCCESS] Task "%TASK_NAME%" registered successfully.
    echo It will run every minute. Open Task Scheduler to verify.
    echo.
    echo To test it immediately, run:
    echo   schtasks /Run /TN "%TASK_NAME%"
    echo.
    echo To remove it later:
    echo   schtasks /Delete /TN "%TASK_NAME%" /F
    echo.
) else (
    echo.
    echo [ERROR] Failed to register task. Try running "As Administrator".
    echo.
)

pause
