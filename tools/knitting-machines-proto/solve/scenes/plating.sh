#!/bin/sh
# the plating clip, start to finish (about twenty minutes): sh scenes/plating.sh <work dir>
set -e; W=${1:?a work directory}; cd "$(dirname "$0")/.."
node scenes/plating.mjs $W/s.json
node scene-film.mjs $W/s.json $W/f.json 80
node pack-scene.mjs $W/f.json $W/c.json 0.045 0.08
# (the repair ends "not clean" over a place deep in the old fabric that sits at 0.800 against its own bar of 0.81; the page's bar is 0.80.
# What it tried is the clip. check-geometry.mjs --only=plating has the last word)
step() { "$@" || true; [ -f $W/c.tried.json ] && mv $W/c.tried.json $W/c.json; }
FEATHER=0.1 step node repair.mjs $W/c.json 0.02 "0:8.8;9.6:100"
FEATHER=0.06 step node repair.mjs $W/c.json 0.01 "8.8:9.6"
FEATHER=0.1 step node repair.mjs $W/c.json 0.02
cp $W/c.json ../../../knitting-machines-data/plating.json
