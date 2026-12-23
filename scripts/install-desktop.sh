#!/usr/bin/env bash
# Build AlwyChat for this computer and install it as ~/.local/bin/alwychat (what the launcher runs).
# Uses the `fast` profile (Cargo.toml): optimised, no LTO, incremental — only changed crates are
# rebuilt. Friends' builds and releases keep the full release profile (release-local.sh / CI).
#   scripts/install-desktop.sh            build + install
#   scripts/install-desktop.sh --no-ui    skip the UI build (only Rust changed)
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
ui=true
[[ ${1:-} == --no-ui ]] && ui=false
start=$SECONDS
if $ui; then (cd "$root/app" && pnpm build); fi
# tauri/custom-protocol = serve the built UI from the binary (what `tauri build` turns on).
cargo build --manifest-path "$root/Cargo.toml" --profile fast -p alwychat --features tauri/custom-protocol
bin="$root/target/fast/alwychat"
mkdir -p "$HOME/.local/bin"
# Swap atomically: the running app keeps its old file until it restarts.
cp "$bin" "$HOME/.local/bin/alwychat.new"
mv -f "$HOME/.local/bin/alwychat.new" "$HOME/.local/bin/alwychat"
echo "Installed ~/.local/bin/alwychat in $((SECONDS - start)) s (restart AlwyChat to use it)."
