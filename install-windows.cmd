@echo off
title confid.cad — Zero-Touch Installer (Windows 10/11)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-windows.ps1"
if errorlevel 1 (
    echo.
    echo [confid.cad] Installation encountered an issue. Review the log above.
    pause
)
