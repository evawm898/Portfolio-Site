#!/bin/sh
# the bind-off clip, start to finish (about an hour and a half): sh scenes/bindoff.sh <work dir>
# The touches and the repair windows below are in this solve's own time and yarn points: after a change to the scene
# they have to be found again (check-geometry.mjs --only=bindoff says where).
set -e; W=${1:?a work directory}; cd "$(dirname "$0")/.."
FREE=2 node scenes/bindoff.mjs $W/s.json
node scene-film.mjs $W/s.json $W/f.json 80
# the third loop comes to rest as the needles stop; its slack curl, tightest as the needle draws it straight, a little larger
node scene-touch.mjs $W/f.json $W/f1.json ahead "147.66:147.86:148.06:0.05"
node scene-touch.mjs $W/f1.json $W/f2.json wider "147.5:147.68:147.8:147.92:1225:6:1.3"
# five places where a loop slips faster than 0.3 mm a sample while the machine stands still
node scene-touch.mjs $W/f2.json $W/f3.json time "69.9:71.0:0.12;77.0:78.1:0.12;161.6:162.9:0.15;65.7:66.5:0.1;71.9:72.6:0.06"
node pack-scene.mjs $W/f3.json $W/c.json 0.045 0.08
# (the third stitch's hand-over, 140 to 150, is left alone: there the repair's own pushes show as jumps)
step() { "$@" || true; [ -f $W/c.tried.json ] && mv $W/c.tried.json $W/c.json; }
FEATHER=0.1 step node repair.mjs $W/c.json 0.02 "0:140;150:200"
YS=0.48 FEATHER=0.06 step node repair.mjs $W/c.json 0.01 "53.4:53.9;69.9:70.6"
BEND=0.46 FEATHER=0.06 step node repair.mjs $W/c.json 0.01 "42:44"
cp $W/c.json ../../../knitting-machines-data/bindoff.json
