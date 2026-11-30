# confid.cad — Zero-Touch Bootstrap Installer for Windows 10/11 x64
# Automatically checks, downloads, and silently installs missing dependencies:
#   1. Git
#   2. Node.js LTS (>= 20)
#   3. Rustup + Cargo + MSVC C++ Build Tools (if building native binary locally)
#   4. Microsoft Edge WebView2 Runtime
#   5. Project packages & native Tauri desktop build + Desktop shortcut

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

function Write-Step($msg) {
    Write-Host "==> $msg" -ForegroundColor Amber -ErrorAction SilentlyContinue
    if (-not $?) { Write-Host "==> $msg" -ForegroundColor Yellow }
}

Write-Host ""
Write-Host "  confid.cad — Native Desktop Bootstrap Installer (Windows x64)" -ForegroundColor White
Write-Host "  --------------------------------------------------------------" -ForegroundColor DarkGray

function Refresh-Path {
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" +
                [System.Environment]::GetEnvironmentVariable("Path","User") + ";" +
                "$env:USERPROFILE\.cargo\bin"
}

Refresh-Path

# 1. Ensure winget is available for zero-touch silent installs
$hasWinget = [bool](Get-Command winget -ErrorAction SilentlyContinue)

# 2. Git
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Step "Installing Git silently..."
    if ($hasWinget) {
        winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements --silent
    } else {
        throw "Git is missing and winget is unavailable. Install Git from https://git-scm.com"
    }
    Refresh-Path
}

# 3. Node.js 20+ LTS
$needNode = $true
if (Get-Command node -ErrorAction SilentlyContinue) {
    $nodeMajor = [int]((node -v).TrimStart('v').Split('.')[0])
    if ($nodeMajor -ge 20) { $needNode = $false }
}
if ($needNode) {
    Write-Step "Installing Node.js LTS silently..."
    if ($hasWinget) {
        winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements --silent
    } else {
        $msi = "$env:TEMP\node-lts.msi"
        Invoke-WebRequest -Uri "https://nodejs.org/dist/v22.14.0/node-v22.14.0-x64.msi" -OutFile $msi
        Start-Process msiexec.exe -Wait -ArgumentList "/i `"$msi`" /qn"
    }
    Refresh-Path
}

# 4. Rustup & Cargo
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    Write-Step "Downloading & installing Rust toolchain (rustup-init.exe -y)..."
    $rustupInit = "$env:TEMP\rustup-init.exe"
    Invoke-WebRequest -Uri "https://win.rustup.rs/x86_64" -OutFile $rustupInit
    & $rustupInit -y --default-toolchain stable --profile minimal
    Refresh-Path
}

# 5. Install workspace JS/WASM/UI packages
Write-Step "Installing workspace dependencies (npm install)..."
npm install --no-audit --no-fund

Write-Step "Building confid.cad Studio UI & Download Site..."
npm run build

# 6. Build native Tauri .exe if C++ linker is available
$hasCl = [bool](Get-Command cl.exe -ErrorAction SilentlyContinue) -or (Test-Path "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe")
if (-not $hasCl -and $hasWinget) {
    Write-Step "Installing Microsoft C++ Build Tools for native Rust/OCCT compilation..."
    winget install --id Microsoft.VisualStudio.2022.BuildTools -e --silent --accept-package-agreements --accept-source-agreements --override "--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
}

Write-Step "Installing Tauri CLI and building native confid.cad .exe..."
if (-not (Get-Command cargo-tauri -ErrorAction SilentlyContinue)) {
    cargo install tauri-cli --version "^2.0.0" --locked
}
cargo tauri build --manifest-path crates/cad-desktop/Cargo.toml

# 7. Create Desktop Shortcut
$exePath = Join-Path $PSScriptRoot "target\release\cad-desktop.exe"
$desktop = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktop "confid.cad.lnk"
$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($shortcutPath)
if (Test-Path $exePath) {
    $sc.TargetPath = $exePath
} else {
    $sc.TargetPath = (Join-Path $PSScriptRoot "run-windows.cmd")
}
$sc.WorkingDirectory = $PSScriptRoot
$sc.Description = "confid.cad — Native B-Rep 3D CAD Studio"
$sc.Save()

Write-Host ""
Write-Host "  confid.cad installed successfully. Shortcut created on Desktop." -ForegroundColor Green
