#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

if [ "${1:-}" = "--update" ]; then
  echo "==> Checking GitHub origin/main for updates..."
  git fetch origin main
  git pull --ff-only origin main
  npm install --no-audit --no-fund
  if command -v cargo-tauri >/dev/null 2>&1; then
    cargo tauri build --manifest-path crates/cad-desktop/Cargo.toml
  fi
fi

if [ -x "./target/release/cad-desktop" ]; then
  exec ./target/release/cad-desktop "$@"
elif command -v cargo-tauri >/dev/null 2>&1; then
  exec cargo tauri dev --manifest-path crates/cad-desktop/Cargo.toml
else
  npm --workspace apps/studio-ui run dev
fi
