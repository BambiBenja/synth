#!/usr/bin/env bash
# Build every instrument to wasm and assemble the static site in dist/.
#   dist/index.html, dist/midi-test/   <- site/
#   dist/shared/                       <- shared/web/
#   dist/<instrument>/                 <- instruments/<instrument>/web/ + <instrument>.wasm
#   (the converted FM-1 firmwares: fm1/deploy-firmwares.sh, to their own repository)
set -euo pipefail
cd "$(dirname "$0")"

cargo build --release --target wasm32-unknown-unknown --workspace

rm -rf dist
mkdir -p dist/shared
cp -r site/. dist/
cp -r shared/web/. dist/shared/
for dir in instruments/*/; do
  name=$(basename "$dir")
  mkdir -p "dist/$name"
  cp -r "$dir/web/." "dist/$name/"
  cp "target/wasm32-unknown-unknown/release/$name.wasm" "dist/$name/"
done
# the FM-1 firmwares are published apart (fm1/deploy-firmwares.sh); FM1_LOCAL=1 puts them into dist/fm1/fw/ for a
# local test (open /fm1/?fw-base=fw/)
[ "${FM1_LOCAL:-}" = 1 ] && fm1/fetch.sh dist/fm1/fw
# the FM-1 player's files load each other with ?v=<build>, so a browser never mixes two versions from its cache
v=$(git rev-parse --short HEAD 2>/dev/null || date +%s)
sed -i "s/__BUILD__/$v/g" dist/fm1/index.html dist/fm1/player.js
echo "Built dist/ ($(du -sh dist | cut -f1))"
