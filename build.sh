#!/usr/bin/env bash
# Build every instrument to wasm and assemble the static site in dist/.
#   dist/index.html, dist/midi-test/   <- site/
#   dist/shared/                       <- shared/web/
#   dist/<instrument>/                 <- instruments/<instrument>/web/ + <instrument>.wasm
#   dist/fm1/fw/                       <- converted FM-1 firmwares (fm1/fetch.sh, fm1/firmwares.txt)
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
fm1/fetch.sh dist/fm1/fw
echo "Built dist/ ($(du -sh dist | cut -f1))"
