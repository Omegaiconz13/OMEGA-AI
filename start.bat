@echo off
Title OMEGA AI - Trading Platform

cd /d "%~dp0"

set PYTHONIOENCODING=utf-8

echo ========================================
echo     OMEGA AI v2.0
echo ========================================
echo.

REM Add MCP server paths to PYTHONPATH
set MCP_PATHS=%~dp0mcp\metatrader-mcp-server\src;%~dp0mcp\tradingview-mcp\src
if defined PYTHONPATH (
    set PYTHONPATH=%MCP_PATHS%;%PYTHONPATH%
) else (
    set PYTHONPATH=%MCP_PATHS%
)

REM Find Python
set PYTHON="C:\Users\OMEGA ICONZ\AppData\Local\hermes\hermes-agent\venv\Scripts\python.exe"
if not exist %PYTHON% set PYTHON=python

REM Check dependencies
echo [1/2] Checking backend...
%PYTHON% -c "import fastapi, uvicorn, MetaTrader5" 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo Installing backend dependencies...
    %PYTHON% -m pip install -r server/requirements.txt
)

REM Start Python backend
echo [2/2] Starting OMEGA AI backend...
start "OMEGA AI" %PYTHON% server/main.py

timeout /t 6 /nobreak >nul

REM Start Next.js frontend (if not already running)
echo Starting frontend...
start "OMEGA AI Frontend" cmd /c "cd /d %~dp0 && npx next dev -p 3000"

timeout /t 15 /nobreak >nul

start http://localhost:3000

echo ========================================
echo     OMEGA AI is running!
echo.
echo     Open: http://localhost:3000
echo.
echo     Press any key to shut down...
echo ========================================
pause >nul

echo Shutting down...
taskkill /fi "WINDOWTITLE eq OMEGA AI*" /f >nul 2>&1
