#!/usr/bin/env bash
# Build from a clean main and publish dist/ to the gh-pages branch (served at synth.benja.at).
# gh-pages keeps only built output plus CNAME and .nojekyll; each commit names its main commit.
set -euo pipefail
cd "$(dirname "$0")"

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree not clean; commit first so the deploy names a real main commit." >&2
  exit 1
fi
src=$(git rev-parse HEAD)
./build.sh

pages=$(mktemp -d)
trap 'git worktree remove --force "$pages"' EXIT
git fetch -q origin gh-pages
git worktree add -q "$pages" FETCH_HEAD
# Replace everything except git metadata, CNAME, .nojekyll and beta folders (<name>-beta/, published from a branch
# by that branch's deploy-beta.sh).
find "$pages" -mindepth 1 -maxdepth 1 ! -name .git ! -name CNAME ! -name .nojekyll ! -name '*-beta' -exec rm -rf {} +
cp -r dist/. "$pages/"
touch "$pages/.nojekyll"
git -C "$pages" add -A
if git -C "$pages" diff --cached --quiet; then
  echo "Nothing changed on gh-pages."
  exit 0
fi
git -C "$pages" commit -q -m "Build from main ${src:0:12}" -m "Source: https://github.com/BambiBenja/synth/commit/$src"
git -C "$pages" push -q origin HEAD:gh-pages
echo "Deployed build of ${src:0:12}; live in about 30 s."
