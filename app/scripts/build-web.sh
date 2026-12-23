#!/usr/bin/env bash
# Builds the web version into app/build-web/: the core as WebAssembly next to the same UI as
# the apps. Static files: serve them from any web server (or the Docker image, docker/web/).
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/build-wasm.sh
# Shown in Settings → About and in problem reports.
VITE_BUILD_STAMP="$(date -u '+%Y-%m-%d %H:%M UTC')"
export VITE_BUILD_STAMP
ALWY_WEB=1 VITE_ALWY_WEB=1 pnpm vite build
node scripts/finish-web.mjs build-web
echo "web version in app/build-web/"
