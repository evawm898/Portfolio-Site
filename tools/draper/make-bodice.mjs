#!/usr/bin/env node
/* make-bodice.mjs — drafts draper/examples/bodice.json: a basic close-fitting bodice, front and back, from the measurements
   below. Run it only to change the example; the committed JSON is what the page loads.

     node tools/draper/make-bodice.mjs            write it
     node tools/draper/make-bodice.mjs --check    exit 1 if the committed file differs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as G from '../../draper/geom.js';
import { stringify, parse } from '../../draper/model.js';
import { lengthenLine } from '../../draper/make.js';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../draper/examples/bodice.json'), MODULE = OUT.replace(/json$/, 'js');
const m = { bust: 88, waist: 68, back_length: 41, front_length: 43, shoulder: 12.6 };
const EASE = { bust: 8, waist: 4, shoulder: 0.4 };
const r = (p) => p.map((x) => Math.round(x * 1000) / 1000);
const half = (m.bust + EASE.bust) / 2, waistQ = (m.waist + EASE.waist) / 4;

/* A point on the ray from `from` through `toward`, at distance d. */
const out = (from, toward, d) => G.add(from, G.mul(G.unit(G.sub(toward, from)), d));

// front, centre front at x = 0, y down from the neck point of the shoulder
const f = { cf_neck: [0, 7.5], neck_point: [6.8, 0] };
f.shoulder_tip = r(out(f.neck_point, [18.7, 4.2], m.shoulder));
f.underarm = [half / 2 + 0.5, 22]; f.side_waist = [half / 2 - 0.5, 41.5];
f.dart_side = [11.7, 43]; f.dart_centre = [6.7, 43]; f.cf_waist = [0, 43]; f.bust_point = [9.2, 27];
// back, centre back at x = 0, y down from the nape
const b = { cb_neck: [0, 0], neck_point: [7.2, -2.2] };
b.shoulder_tip = r(out(b.neck_point, [19.7, 2], m.shoulder + EASE.shoulder));
b.underarm = [half / 2 - 0.5, 21]; b.side_waist = [half / 2 - 1.5, 40.5];
b.dart_side = [12.6, 41]; b.dart_centre = [9.2, 41]; b.cb_waist = [1.5, 41]; b.shoulder_blade = [10.9, 24];

const pattern = {
  format: 'draper', version: 1, name: 'Basic bodice', units: 'cm',
  notes: 'Close-fitting bodice block, front and back, to the waist. No sleeve. Bust ease 8 cm, waist ease 4 cm.',
  measurements: m,
  pieces: {
    front: {
      name: 'Front', fabric: 'main', cut: 1, fold: 'centre_front', sa: 1.5, place: [0, 0],
      points: f,
      edges: [
        { id: 'neck', from: 'cf_neck', to: 'neck_point', curve: [[4, 7.5], [6.6, 4.4]], sa: 1 },
        { id: 'shoulder', from: 'neck_point', to: 'shoulder_tip' },
        { id: 'armhole', from: 'shoulder_tip', to: 'underarm', curve: [[15.9, 12.3], [17.6, 21.6]], sa: 1, notches: [{ id: 'fa1', at: 14 }] },
        { id: 'side', from: 'underarm', to: 'side_waist', notches: [{ id: 'fs1', at: 10 }] },
        { id: 'waist_side', from: 'side_waist', to: 'dart_side', curve: [[20, 41.32], [15, 43]] },
        { id: 'waist_mouth', from: 'dart_side', to: 'dart_centre' },
        { id: 'waist_centre', from: 'dart_centre', to: 'cf_waist' },
        { id: 'centre_front', from: 'cf_waist', to: 'cf_neck' },
      ],
      darts: [{ id: 'waist_dart', edge: 'waist_mouth', apex: 'bust_point' }],
      grain: [[2.5, 36], [2.5, 14]],
    },
    back: {
      name: 'Back', fabric: 'main', cut: 2, mirror: true, sa: 1.5, place: [31, 2.2],
      points: b,
      edges: [
        { id: 'neck', from: 'cb_neck', to: 'neck_point', curve: [[4, 0], [6.4, -0.6]], sa: 1 },
        { id: 'shoulder', from: 'neck_point', to: 'shoulder_tip' },
        { id: 'armhole', from: 'shoulder_tip', to: 'underarm', curve: [[17.2, 10], [17.6, 20.6]], sa: 1, notches: [{ id: 'ba1', at: 13 }, { id: 'ba2', at: 13.8 }] },
        { id: 'side', from: 'underarm', to: 'side_waist', notches: [{ id: 'bs1', at: 10 }] },
        { id: 'waist_side', from: 'side_waist', to: 'dart_side', curve: [[19.5, 40.35], [16, 41]] },
        { id: 'waist_mouth', from: 'dart_side', to: 'dart_centre' },
        { id: 'waist_centre', from: 'dart_centre', to: 'cb_waist' },
        { id: 'centre_back', from: 'cb_waist', to: 'cb_neck' },
      ],
      darts: [{ id: 'waist_dart', edge: 'waist_mouth', apex: 'shoulder_blade' }],
      grain: [[4, 34], [4, 12]],
    },
  },
  seams: [
    { id: 'shoulder', a: [{ piece: 'front', edges: ['shoulder'], start: 'neck_point' }], b: [{ piece: 'back', edges: ['shoulder'], start: 'neck_point' }], ease: EASE.shoulder },
    { id: 'side', a: [{ piece: 'front', edges: ['side'], start: 'underarm' }], b: [{ piece: 'back', edges: ['side'], start: 'underarm' }], notches: [['fs1', 'bs1']] },
    { id: 'centre_back', a: [{ piece: 'back', edges: ['centre_back'], start: 'cb_neck' }], b: 'mirror', note: 'A woven bodice this close needs an opening. Leave this seam open and close it with hooks and eyes.' },
  ],
  finishes: [
    { id: 'neckline', method: 'bind or face', runs: [{ piece: 'front', edges: ['neck'], start: 'cf_neck' }, { piece: 'back', edges: ['neck'], start: 'neck_point' }] },
    { id: 'armhole', method: 'bind or face', runs: [{ piece: 'front', edges: ['armhole'], start: 'underarm' }, { piece: 'back', edges: ['armhole'], start: 'shoulder_tip' }] },
    { id: 'waist', method: 'hem, or join a skirt', runs: [{ piece: 'front', edges: ['waist_centre', 'waist_side'], start: 'cf_waist' }, { piece: 'back', edges: ['waist_side', 'waist_centre'], start: 'side_waist' }] },
  ],
};
/* Every bodice piece has a lengthen/shorten line (docs/draper-conventions.md), between the bust and the waist. */
let pattern2 = pattern; for (const piece of ['front', 'back']) pattern2 = lengthenLine(pattern2, { piece, line: [[-5, 33], [40, 33]] }).pattern;
const text = stringify(pattern2); parse(text);
/* The page may not fetch anything (its own policy), so it imports the example as a module. */
const script = `/* Written by tools/draper/make-bodice.mjs from the same draft as bodice.json. Do not edit. */\nexport default ${text.trimEnd()};\n`;
if (process.argv.includes('--check')) { const ok = [[OUT, text], [MODULE, script]].every(([f, t]) => fs.existsSync(f) && fs.readFileSync(f, 'utf8') === t); console.log(ok ? 'bodice.json and bodice.js are current' : 'bodice.json or bodice.js differs from the draft'); process.exit(ok ? 0 : 1); }
fs.writeFileSync(OUT, text); fs.writeFileSync(MODULE, script); console.log(`wrote ${OUT}: waist quarter target ${waistQ} cm`);
