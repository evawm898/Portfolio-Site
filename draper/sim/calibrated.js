/* draper/sim/calibrated.js — the two example cards, tuned. Made by `node tools/draper/calibrate.mjs --write`; do not edit.
   The gate (tools/draper/verify-sim.mjs) runs the tuner again and checks that it still lands here. */
export const CALIBRATED = [
 {
  "name": "Stiff woven",
  "h": 0.01,
  "material": {
   "kWarp": 12907.894736842105,
   "kWeft": 6884.21052631579,
   "shear": 42,
   "bWarp": 0.0001047992154815053,
   "bWeft": 0.00004655355120000001,
   "twist": 0.14857026397593415,
   "gsm": 270,
   "mu": 0.35,
   "setWarp": 0.050000000000000044,
   "setWeft": 0.050000000000000044
  },
  "converged": true,
  "outOfReach": null,
  "trials": 8,
  "residuals": [
   {
    "name": "Stretch, warp",
    "wants": 0.8,
    "reads": 0.7999,
    "unit": "%",
    "off": -0.009,
    "offUnit": "%",
    "within": 2,
    "ok": true
   },
   {
    "name": "Recovery, warp",
    "wants": 95,
    "reads": 95.0064,
    "unit": "%",
    "off": 0.006,
    "offUnit": "points",
    "within": 1,
    "ok": true
   },
   {
    "name": "Stretch, weft",
    "wants": 1.5,
    "reads": 1.4999,
    "unit": "%",
    "off": -0.005,
    "offUnit": "%",
    "within": 2,
    "ok": true
   },
   {
    "name": "Recovery, weft",
    "wants": 95,
    "reads": 95.0034,
    "unit": "%",
    "off": 0.003,
    "offUnit": "points",
    "within": 1,
    "ok": true
   },
   {
    "name": "Bending length, warp",
    "wants": 3.4,
    "reads": 3.3991,
    "unit": "cm",
    "off": -0.025,
    "offUnit": "%",
    "within": 2,
    "ok": true
   },
   {
    "name": "Bending length, weft",
    "wants": 2.6,
    "reads": 2.598,
    "unit": "cm",
    "off": -0.076,
    "offUnit": "%",
    "within": 2,
    "ok": true
   },
   {
    "name": "Drape coefficient",
    "wants": 78,
    "reads": 78.018,
    "unit": "%",
    "off": 0.018,
    "offUnit": "points",
    "within": 2,
    "ok": true
   }
  ],
  "drape": {
   "placements": [
    78.01,
    78.01,
    78.03,
    78.04,
    78
   ],
   "spread": 0.02,
   "nodes": 4
  }
 },
 {
  "name": "Soft knit",
  "h": 0.01,
  "material": {
   "kWarp": 445.9090909090909,
   "kWeft": 247.7272727272727,
   "shear": 42,
   "bWarp": 0.0000057300785413568935,
   "bWeft": 0.0000022619464543580002,
   "twist": 0.6037031295691472,
   "gsm": 170,
   "mu": 0.4,
   "setWarp": 0.12,
   "setWeft": 0.12
  },
  "converged": true,
  "outOfReach": null,
  "trials": 10,
  "residuals": [
   {
    "name": "Stretch, warp",
    "wants": 25,
    "reads": 24.9999,
    "unit": "%",
    "off": 0,
    "offUnit": "%",
    "within": 2,
    "ok": true
   },
   {
    "name": "Recovery, warp",
    "wants": 88,
    "reads": 88.0002,
    "unit": "%",
    "off": 0,
    "offUnit": "points",
    "within": 1,
    "ok": true
   },
   {
    "name": "Stretch, weft",
    "wants": 45,
    "reads": 44.9999,
    "unit": "%",
    "off": 0,
    "offUnit": "%",
    "within": 2,
    "ok": true
   },
   {
    "name": "Recovery, weft",
    "wants": 88,
    "reads": 88.0001,
    "unit": "%",
    "off": 0,
    "offUnit": "points",
    "within": 1,
    "ok": true
   },
   {
    "name": "Bending length, warp",
    "wants": 1.5,
    "reads": 1.5004,
    "unit": "cm",
    "off": 0.026,
    "offUnit": "%",
    "within": 2,
    "ok": true
   },
   {
    "name": "Bending length, weft",
    "wants": 1.1,
    "reads": 1.1,
    "unit": "cm",
    "off": -0.003,
    "offUnit": "%",
    "within": 2,
    "ok": true
   },
   {
    "name": "Drape coefficient",
    "wants": 28,
    "reads": 27.3629,
    "unit": "%",
    "off": -0.637,
    "offUnit": "points",
    "within": 2,
    "ok": true
   }
  ],
  "drape": {
   "placements": [
    26.77,
    26.82,
    26.09,
    29.55,
    27.58
   ],
   "spread": 1.33,
   "nodes": 7.6
  }
 }
];
