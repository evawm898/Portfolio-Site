#!/bin/bash
# build.sh name scene.mjs [args for the scene, "OUT" where the file goes]: a scene from nothing to the page's data:
#   solve (scenes/*.mjs) -> polish the whole of it (scene-film.mjs) -> keep the moments that matter (pack-scene.mjs)
#   -> put it together as the page does, measure, put right what is still too close (repair.mjs) -> check that every loop
#   ends up in the hook it belongs in (stages.mjs)
# WORK: where the big files between the steps go (default: a folder in /tmp). SWEEPS, TOL: see below; CALM: see pack-scene.mjs (the
# four-bed scene was packed with 0.06:33:33.7). SKIP: 1 the scene is solved already, 2 polished as well. Logs beside them.
set -e; ROOT=$(cd "$(dirname "$0")/../../.." && pwd); N=$1; SC=$2; shift 2; W=${WORK:-/tmp/knitting-solve}; mkdir -p "$W"
# (it works on a copy, so the solver can be changed meanwhile)
C=$(mktemp -d); mkdir -p "$C/tools/knitting-machines-proto"; cp -r "$ROOT/tools/knitting-machines-proto/solve" "$C/tools/knitting-machines-proto/"; cp "$ROOT/knitting-machines-yarn.js" "$C/"; cd "$C/tools/knitting-machines-proto/solve"; trap 'rm -rf "$C"' EXIT
A=("$@"); [ ${#A[@]} -eq 0 ] && A=(OUT); A=("${A[@]/#OUT/$W/$N.json}")
[ -z "$SKIP" ] && node --no-warnings "$SC" "${A[@]}" > "$W/$N.log" 2>&1
[ "$SKIP" != 2 ] && node --no-warnings scene-film.mjs "$W/$N.json" "$W/$N-f.json" "${SWEEPS:-80}" > "$W/$N-f.log" 2>&1
node --no-warnings pack-scene.mjs "$W/$N-f.json" "$W/$N-c.json" "${TOL:-0.045}" 0.08 > "$W/$N-c.log" 2>&1
cp "$W/$N-c.json" "$W/$N-r.json"; node --no-warnings repair.mjs "$W/$N-r.json" 0.02 > "$W/$N-r.log" 2>&1
tail -n 1 "$W/$N-r.log"; grep -q '^clean' "$W/$N-r.log" || exit 1
# (a yarn can be clear of everything and still hang beside the hook it belongs in: every loop has to end up on its needle)
node --no-warnings "$ROOT/tools/knitting-machines-proto/solve/stages.mjs" "$N=$W/$N-r.json" > "$W/$N-s.log" 2>&1 || true; grep -q '^HOOK' "$W/$N-s.log" || { grep -E '^LOST|Error' "$W/$N-s.log"; echo "$N: not taken"; exit 1; }; ! grep '^LOST' "$W/$N-s.log" || { echo "$N: not taken"; exit 1; }
cp "$W/$N-r.json" "$ROOT/knitting-machines-data/$N.json"
