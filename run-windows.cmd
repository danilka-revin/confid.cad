@echo off
cd /d "%~dp0"
if exist "target\release\cad-desktop.exe" (
    start "" "target\release\cad-desktop.exe"
) else (
    cargo tauri dev --manifest-path crates/cad-desktop/Cargo.toml
)
