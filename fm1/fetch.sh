#!/usr/bin/env bash
# Fetch the converted FM-1 firmwares listed in fm1/firmwares.txt from The Firmware Hub's conversion library
# and put them into <out>/<id>/ (the .wasm, its manifest, LICENSE, README.txt and SOURCE.tar.gz, the complete
# corresponding source the GPL asks for), its README as help.md, plus <out>/index.json for the player.
#   fm1/fetch.sh dist/fm1/fw
# Downloads are cached in .cache/fm1/ (delete it to refresh).
set -euo pipefail
cd "$(dirname "$0")/.."
out="$1"
cache=.cache/fm1
mkdir -p "$cache" "$out"
lib="$cache/library.json"
[ -s "$lib" ] || curl -fsSL "https://thefirmwarehub.com/api/convert/library" -o "$lib"
play="$cache/player-index.json"   # the hub Web Player's list: descriptions, kinds, installs (for the picker)
[ -s "$play" ] || curl -fsSL "https://play.thefirmwarehub.com/firmware/index.json" -o "$play"

ids=$(grep -vE '^\s*(#|$)' fm1/firmwares.txt)
for id in $ids; do
  zip="$cache/$id.zip"
  [ -s "$zip" ] || curl -fsSL "https://thefirmwarehub.com/api/convert/lib?id=$id" -o "$zip"
  rm -rf "$out/$id"; mkdir -p "$out/$id"
  unzip -q -o "$zip" -x '*.vibe.aot' -d "$out/$id"
  mv "$out/$id/$id.wasm" "$out/$id/firmware.wasm"
  # its own README (from its source) as the player's help page
  tar -xzOf "$out/$id/SOURCE.tar.gz" "firmware/$id/upstream/README.md" > "$out/$id/help.md" 2>/dev/null || rm -f "$out/$id/help.md"
done

# firmwares converted here (not in the hub's library yet): fm1/local/<id>/ as it is, its meta.json into the index
for d in fm1/local/*/; do id=$(basename "$d"); rm -rf "$out/$id"; mkdir -p "$out/$id"; cp "$d"/* "$out/$id/"; rm -f "$out/$id/meta.json"; done

python3 -I - "$lib" "$play" "$out" $ids <<'EOF'
import json, re, sys, tarfile
lib = {f['id']: f for f in json.load(open(sys.argv[1]))['library']}
play = {f['name'].lower(): f for f in json.load(open(sys.argv[2]))}
out, ids = sys.argv[3], sys.argv[4:]
items = []
for i in ids:
    f = lib.get(i, {})
    if f.get('licence', 'unknown') == 'unknown':
        sys.exit(f'{i}: licence unknown, not redistributing it')
    item = {k: f.get(k) for k in ('id', 'name', 'author', 'version', 'licence', 'source', 'commit', 'added')}
    p = play.get((f.get('name') or '').lower(), {})
    item['description'] = re.sub(r'\s*–\s*FM-1 firmware, converted.*$', '', p.get('description') or '')
    item['kind'] = p.get('kind') or 'other'
    item['installs'] = p.get('installs') or 0
    try:   # the converter's family (felucca, dinghy, fm1base): Dinghy's adapter turns the VIBE keys into MIDI notes
        with tarfile.open(f'{out}/{i}/SOURCE.tar.gz') as t:
            conf = t.extractfile(f'firmware/{i}/fm1.conf').read().decode()
        item['family'] = re.search(r'^FAMILY=(\w+)', conf, re.M).group(1)
    except Exception:
        item['family'] = ''
    items.append(item)
import glob
for m in sorted(glob.glob('fm1/local/*/meta.json')):
    items.append(json.load(open(m)))
items.sort(key=lambda f: f['name'].lower())
json.dump(items, open(f'{out}/index.json', 'w'), indent=1)
print(f'FM-1 firmwares: {len(items)}')
EOF
