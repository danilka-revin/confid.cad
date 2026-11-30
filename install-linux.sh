#!/usr/bin/env bash
# confid.cad — Zero-Touch Bootstrap Installer for Linux (Ubuntu/Debian/Mint/Fedora/Arch)
# Automatically detects package manager, installs WebKit2GTK + C++20 + Rust + Node.js LTS,
# compiles the native confid.cad desktop binary, and registers the OS desktop launcher.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
ROOT_DIR="$(pwd)"

say() { printf '\033[1;33m==>\033[0m %s\n' "$*"; }
err() { printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }

if command -v apt-get >/dev/null 2>&1; then
  say "Installing native system libraries via apt-get..."
  sudo apt-get update
  sudo apt-get install -y \
    build-essential cmake pkg-config curl git libssl-dev \
    libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev \
    libwebkit2gtk-4.1-dev
elif command -v dnf >/dev/null 2>&1; then
  say "Installing native system libraries via dnf..."
  sudo dnf install -y \
    gcc-c++ cmake pkgconf-pkg-config curl git openssl-devel \
    gtk3-devel libappindicator-gtk3-devel librsvg2-devel webkit2gtk4.1-devel
elif command -v pacman >/dev/null 2>&1; then
  say "Installing native system libraries via pacman..."
  sudo pacman -Sy --needed --noconfirm \
    base-devel cmake pkgconf curl git openssl gtk3 libappindicator-gtk3 librsvg webkit2gtk-4.1
fi

# Node.js >= 20
if ! command -v node >/dev/null 2>&1 || [ "$(node -e 'console.log(process.versions.node.split(".")[0])')" -lt 20 ]; then
  say "Installing Node.js 22 LTS..."
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs
  else
    err "Please install Node.js 20+ using your distro package manager."
  fi
fi

# Rustup + Cargo
if ! command -v cargo >/dev/null 2>&1; then
  say "Installing Rust toolchain via rustup..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
  # shellcheck disable=SC1091
  source "$HOME/.cargo/env"
fi

say "Installing npm workspace dependencies..."
npm install --no-audit --no-fund

if ! command -v cargo-tauri >/dev/null 2>&1; then
  say "Installing Tauri v2 CLI..."
  cargo install tauri-cli --version "^2.0.0" --locked
fi

say "Compiling native confid.cad desktop binary..."
cargo tauri build --manifest-path crates/cad-desktop/Cargo.toml

BIN_DIR="$HOME/.local/bin"
APPS_DIR="$HOME/.local/share/applications"
mkdir -p "$BIN_DIR" "$APPS_DIR"

cat > "$BIN_DIR/confid-cad" <<EOF
#!/usr/bin/env bash
exec "$ROOT_DIR/run.sh" "\$@"
EOF
chmod +x "$BIN_DIR/confid-cad"

cat > "$APPS_DIR/confid-cad.desktop" <<EOF
[Desktop Entry]
Name=confid.cad
Comment=Native B-Rep 3D CAD Studio (Plasticity Speed x Fusion 360 Rigor)
Exec=$ROOT_DIR/run.sh %f
Terminal=false
Type=Application
Categories=Graphics;3DGraphics;Engineering;
MimeType=model/step;model/stl;application/x-confid-cad;
EOF

say "confid.cad installed! Launch via 'confid-cad' or from your OS Application Menu."
