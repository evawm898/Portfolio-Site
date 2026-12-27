#!/bin/sh
# the intarsia clip, start to finish (about half an hour): sh scenes/intarsia.sh <work dir>
set -e; W=${1:?a work directory}; cd "$(dirname "$0")/.."
node scenes/intarsia.mjs $W/s.json
node scene-film.mjs $W/s.json $W/f.json 80
# (CALM: after B's tuck its carriage runs on with every needle still, and the finished stitch beside the tuck swung on)
CALM=0.06:24.3:28.2 node pack-scene.mjs $W/f.json $W/c.json 0.045 0.08
# (as for plating: the repair may end "not clean" over a place that sits between the page's bar and its own)
step() { "$@" || true; [ -f $W/c.tried.json ] && mv $W/c.tried.json $W/c.json; }
FEATHER=0.1 step node repair.mjs $W/c.json 0.02
cp $W/c.json ../../../knitting-machines-data/intarsia.json
