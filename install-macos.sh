#!/usr/bin/env bash
# confid.cad — Zero-Touch Bootstrap Installer for macOS (Apple Silicon & Intel)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

say() { printf '\033[1;33m==>\033[0m %s\n' "$*"; }

if ! xcode-select -p >/dev/null 2>&1; then
  say "Requesting Xcode Command Line Tools..."
  xcode-select --install || true
fi

if ! command -v node >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    say "Installing Node.js LTS via Homebrew..."
    brew install node
  fi
fi

if ! command -v cargo >/dev/null 2>&1; then
  say "Installing Rust toolchain via rustup..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
  # shellcheck disable=SC1091
  source "$HOME/.cargo/env"
fi

say "Installing workspace packages..."
npm install --no-audit --no-fund

if ! command -v cargo-tauri >/dev/null 2>&1; then
  cargo install tauri-cli --version "^2.0.0" --locked
fi

say "Building native confid.cad .app & .dmg..."
cargo tauri build --manifest-path crates/cad-desktop/Cargo.toml
say "Build complete! Bundle available under target/release/bundle/"
