@echo off
REM Drop workspaces table from Luna memory database
REM This script cleans up the old workspace table since we now use electron-store

echo Luna AI - Workspace Table Cleanup Script
echo ========================================

REM Check if Python is available
python --version >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ❌ Python is not available in PATH
    echo Please ensure Python is installed and available
    exit /b 1
)

REM Get the script directory
set SCRIPT_DIR=%~dp0
set PYTHON_SCRIPT=%SCRIPT_DIR%drop_workspaces_table.py

REM Check if the Python script exists
if not exist "%PYTHON_SCRIPT%" (
    echo ❌ Python script not found: %PYTHON_SCRIPT%
    exit /b 1
)

echo Running workspace table cleanup...
echo.

REM Run the Python script with all arguments passed through
python "%PYTHON_SCRIPT%" %*

REM Check exit code
if %ERRORLEVEL% equ 0 (
    echo.
    echo ✅ Workspace table cleanup completed successfully
    echo Workspaces are now managed via electron-store
) else (
    echo.
    echo ❌ Cleanup failed - check error messages above
    exit /b 1
)
