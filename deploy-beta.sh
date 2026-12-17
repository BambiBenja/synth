#!/usr/bin/env bash
# Publish this branch's FM-1 player to gh-pages as /fm1-beta/ (synth.benja.at/fm1-beta), beside the live /fm1/.
# Only fm1-beta/ changes on gh-pages; deploy.sh on main leaves it alone. The beta loads ../shared/ (the live one) and
# the same firmwares as /fm1/, and shares its settings (same site: the mapping, the controller, saved patches).
# Merging into main and making /fm1/ this version: fm1/BETA.md.
set -euo pipefail
cd "$(dirname "$0")"

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree not clean; commit first so the beta names a real commit." >&2
  exit 1
fi
src=$(git rev-parse HEAD)
branch=$(git rev-parse --abbrev-ref HEAD)

pages=$(mktemp -d)
trap 'git worktree remove --force "$pages"' EXIT
git fetch -q origin gh-pages
git worktree add -q "$pages" FETCH_HEAD
rm -rf "$pages/fm1-beta"
cp -r site/fm1 "$pages/fm1-beta"
v="beta-$(git rev-parse --short HEAD)"
sed -i "s/__BUILD__/$v/g" "$pages/fm1-beta/index.html" "$pages/fm1-beta/player.js"
sed -i "s#<h1>FM-1 player</h1>#<h1>FM-1 player <span class=\"dim\">beta ($branch, $v) · <a href=\"../fm1/\">the live one</a></span></h1>#" "$pages/fm1-beta/index.html"
git -C "$pages" add -A fm1-beta
if git -C "$pages" diff --cached --quiet; then
  echo "Nothing changed in fm1-beta/."
  exit 0
fi
git -C "$pages" commit -q -m "fm1-beta from $branch ${src:0:12}" -m "Source: https://github.com/BambiBenja/synth/commit/$src"
git -C "$pages" push -q origin HEAD:gh-pages
echo "Published fm1-beta from ${src:0:12}; live in about 30 s at https://synth.benja.at/fm1-beta/"
