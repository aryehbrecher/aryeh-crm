@echo off
SETLOCAL ENABLEDELAYEDEXPANSION

echo.
echo ╔════════════════════════════════════════╗
echo ║   CRM DASHBOARD SETUP                  ║
echo ║   Preparing system with test data      ║
echo ╚════════════════════════════════════════╝
echo.

REM Install dependencies if needed
if not exist "node_modules" (
    echo Installing npm dependencies...
    call npm install
)

echo.
echo Loading sample data into database...
call node seed_data.js

echo.
echo ✓ Setup complete!
echo.
echo You can now run CRM_DASHBOARD_LAUNCHER.bat to start the system
echo.

pause
