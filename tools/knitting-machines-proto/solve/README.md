# The yarn of /knitting-machines, solved

The page draws yarn from packed clips in `knitting-machines-data/` (one file a scene). They are made here, offline: a yarn is a
chain of points that cannot stretch, held clear of the steel and of every other yarn, pulled by the take-down and by the needles
that move as the page moves them. Nothing is keyed by hand. The machine's measurements are the page's own (`rig.mjs` reads
`knitting-machines-yarn.js`): change a needle, a bed or a cam there and the clips have to be solved again.

| File | What it shows | Made with |
| --- | --- | --- |
| `plain.json` | plain knitting, and a row's edge where the yarn turns | `runk.mjs`, `polish.mjs row.json wave.json`, `export.mjs wave.json clip-knit.json`; `edge.mjs clip-knit.json e.json`, `edge-film.mjs e.json clip-edge.json 80 0.02`; the file is `{ knit: clip-knit, edge: clip-edge }` |
| `tuck.json`, `miss.json` | one needle tucks (misses), then the row knits | `build.sh tuck scenes/tuck.mjs T OUT`, `build.sh miss scenes/tuck.mjs M OUT` |
| `transfer.json` | a loop goes from the front bed to the back bed and is knitted there | `build.sh transfer scenes/transfer.mjs` |
| `sideways.json` | a loop moves one needle over, by way of the back bed | `build.sh sideways scenes/sideways.mjs` |
| `hold.json` | a short row: some needles hold their loops while the others knit | `build.sh hold scenes/hold.mjs` |
| `fourbed.json` | a reverse stitch in a row of the front layer, made on the back upper bed | `CALM=0.06:33:33.7 build.sh fourbed scenes/fourbed.mjs` |
| `caston.json` | a cast-on on eight empty needles: the page's whole bed, the yarn's end held in a clamp (a `bare` scene: no plain knitting round it) | `scenes/caston.mjs c.json`, `scene-film.mjs c.json f.json 80`, `pack-scene.mjs f.json r.json 0.045 0.08`, `repair.mjs r.json 0.02` |
| `bindoff.json` | a bind-off across five needles: each loop handed to the back bed, racked one needle over, handed back onto its neighbour and knitted through; each finished stitch's foot is held where it lies | `sh scenes/bindoff.sh <work dir>`: the scene, the polish, three touches to the film (`scene-touch.mjs`), the pack, and the repair in windows. The touches and windows belong to this solve and have to be found again after a change to the scene |
| `plating.json` | plating on five needles: one carrier lays yarn A and yarn B into every hook, across and back, on the page's whole bed. A pass with a second yarn has `plus: [{ by, from, to, off }]`; the second yarn's rows are named `PLY` (100) higher than the first's | `scenes/plating.mjs s.json`, `scene-film.mjs s.json f.json 80`, `pack-scene.mjs f.json c.json 0.045 0.08`, `FEATHER=0.1 repair.mjs c.json 0.02` |
| `intarsia.json` | intarsia on six needles: two carriers, a block of three needles each, joined by a tuck on the first needle of the other block; four passes | `scenes/intarsia.mjs s.json`, then as for plating |
| `warp.json` | a row of warp knitting | `warp-cell.mjs 21.5 warp-cell.json`, `warp-film.mjs w.json`, `warp-pack.mjs w.json ../../../knitting-machines-data/warp.json` |

`build.sh` runs a scene to the end: solve, polish the motion as a whole, keep the moments a curve needs, put it together the way
the page does and measure it, repair what is too close, and refuse the clip unless every loop ends up in the hook it belongs in
(`stages.mjs`). A scene takes from a few minutes to an hour. `verify-fabric.mjs` measures the plain fabric; `shots.mjs` (with
`vw.sh`) draws moments of a solved scene; `spots.mjs` lists what the yarn touches in it.

`stages.mjs` also reads off the drawn yarn when each thing happens to a loop. Those are the `STAGE` numbers in
`knitting-machines-yarn.js`: when a clip changes, run it and copy them.

After any change here: `check-geometry.mjs` and `check-logic.mjs`, over everything.
