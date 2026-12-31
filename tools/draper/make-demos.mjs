#!/usr/bin/env node
/* make-demos.mjs — the two invented projects the next session drafts from, the five invented fabric cards and the
   PLACEHOLDER measurements. No garment here is a real product and no number is anyone's.

     node tools/draper/make-demos.mjs            write tools/draper/demos/*.json and draper/examples/demos.js
     node tools/draper/make-demos.mjs --check    exit 1 if a committed file differs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import BODICE from '../../draper/examples/bodice.js';
import * as M from '../../draper/model.js';
import { lengthenLine } from '../../draper/make.js';
import { matchPoint } from '../../draper/ops.js';
import * as P from '../../draper/project.js';
import { bundle, readCard } from '../../draper/sim/card.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(HERE, 'demos'), INVENTED = 'invented, for a demo; not measured on any cloth';

/* ------------------------------------------------------------ measurements */
const measurements = {
  format: 'draper-measurements', version: 1, units: 'cm', source: 'PLACEHOLDER: round numbers for testing. Not anyone\'s body. Replace every one before cutting cloth.',
  values: { height: 170, bust: 88, underbust: 75, waist: 70, hip: 94, back_length: 42, front_length: 44, shoulder: 12.6, neck: 35, armhole_depth: 21, bust_height: 27, bust_span: 18.4, arm_length: 60, upper_arm: 28, wrist: 15.5, head: 56, waist_to_hip: 20 },
};
const v = measurements.values, PLACEHOLDER = 'PLACEHOLDER measurements.';

/* ------------------------------------------------------------ fabric cards. Drape follows Cusick's regression (draper/sim/card.js) for the
   bending length and a shear angle ordinary for the kind: lace 9°, crepe 11°, chiffon 11°, test jersey 14°, viscose jersey 18°. */
const card = (name, kind, weight_gsm, [warp_pct, weft_pct], recovery_pct, [warp, weft], coefficient_pct, friction, note) => ({ format: 'em-fabric-card', version: 1, name, kind, source: INVENTED, note, weight_gsm, stretch: { load_N_per_m: 98.1, warp_pct, weft_pct }, recovery_pct, bending_length_cm: { warp, weft }, drape: { coefficient_pct, sample_cm: 30, disc_cm: 18 }, friction });
const cards = {
  lace: card('Ivory cotton lace', 'lace', 130, [2, 4], 90, [2.1, 1.9], 54, 0.35, 'Cotton, open, scalloped on both selvedges. Hardly stretches: cut it like a woven, on top of the base.'),
  crepe: card('Ivory crepe', 'woven', 150, [2, 4], 88, [1.8, 1.5], 43, 0.3, 'The base under the lace. Opaque. Frays: enclose or zigzag the edges.'),
  chiffon: card('Ivory chiffon', 'woven', 50, [1.5, 2.5], 88, [1.7, 1.4], 40, 0.25, 'Sheer. Slips while it is cut and sewn. Narrow seams and hems.'),
  viscose: card('Black viscose jersey', 'knit', 190, [30, 60], 85, [1.2, 0.9], 18, 0.35, 'Heavy for its thickness, so a long piece grows as it hangs. Does not run: edges may stay raw.'),
  test: card('Test jersey, polyester cotton', 'knit', 160, [22, 50], 90, [1.6, 1.2], 32, 0.4, 'Cheap, for the toile of a viscose jersey garment. Crosswise stretch is close to it (50 against 60 %). It is stiffer, so it shows the fit and not the hang.'),
};
for (const c of Object.values(cards)) readCard(c);

/* ------------------------------------------------------------ blocks */
const woven = { ...M.clone(BODICE), name: 'Bodice block, demo', notes: `${PLACEHOLDER} The basic bodice as it stands: bust ease 8 cm, waist ease 4 cm. The ease of the blouse is still to be decided.` };
/* A close-fitting knit top to the hip, front and back on the fold, no darts: a tenth smaller than the body, across. */
const EASE = 0.9, q = (x) => M.round((x * EASE) / 4, 2), bust = q(v.bust), waist = q(v.waist), hip = q(v.hip), hem = v.back_length + v.waist_to_hip;
const half = (name, neck, handles, arm, place) => ({
  name, fabric: 'main', cut: 1, fold: neck.fold, sa: 1.5, place,
  points: { [neck.point]: [0, neck.y], neck_point: [7, 0], shoulder_tip: [18.8, 4.4], underarm: [bust, v.armhole_depth], side_hem: [hip, hem], [neck.hem]: [0, hem] },
  edges: [
    { id: 'neck', from: neck.point, to: 'neck_point', curve: handles, sa: 1 }, { id: 'shoulder', from: 'neck_point', to: 'shoulder_tip' },
    { id: 'armhole', from: 'shoulder_tip', to: 'underarm', curve: arm, sa: 1 },
    { id: 'side', from: 'underarm', to: 'side_hem', curve: [[bust - 0.5, v.armhole_depth + 8], [waist, v.back_length - 7], [waist, v.back_length], [waist, v.back_length + 7], [hip, hem - 9]] },
    { id: 'hem', from: 'side_hem', to: neck.hem, sa: 2 }, { id: neck.fold, from: neck.hem, to: neck.point },
  ],
  grain: [[4, 48], [4, 20]],
});
const run = (piece, edge, start) => ({ piece, edges: [edge], start });
const knit = {
  format: 'draper', version: 1, name: 'Knit top block, demo', units: 'cm', notes: `${PLACEHOLDER} A knit block to the hip, 10 % smaller than the body across and full length. No darts, no sleeve.`, measurements: { ...v },
  pieces: {
    front: half('Front', { point: 'cf_neck', y: 8, fold: 'centre_front', hem: 'cf_hem' }, [[4.2, 8], [6.8, 4.6]], [[16.4, 11], [16, v.armhole_depth]], [0, 0]),
    back: half('Back', { point: 'cb_neck', y: 2, fold: 'centre_back', hem: 'cb_hem' }, [[4, 2], [6.4, 1.2]], [[17, 11], [16.6, v.armhole_depth]], [42, 0]),
  },
  seams: [{ id: 'shoulder', a: [run('back', 'shoulder', 'neck_point')], b: [run('front', 'shoulder', 'neck_point')] }, { id: 'side', a: [run('back', 'side', 'underarm')], b: [run('front', 'side', 'underarm')] }],
  finishes: [
    { id: 'neckline', method: 'turn under and zigzag, or leave raw', runs: [run('front', 'neck', 'cf_neck'), run('back', 'neck', 'neck_point')] },
    { id: 'armhole', method: 'turn under and zigzag', runs: [run('front', 'armhole', 'underarm'), run('back', 'armhole', 'shoulder_tip')] },
    { id: 'hem', method: 'twin needle or zigzag', runs: [run('front', 'hem', 'cf_hem'), run('back', 'hem', 'side_hem')] },
  ],
};
const lined = (pattern) => { let p = M.parse(pattern); for (const piece of Object.keys(p.pieces)) if (!(p.pieces[piece].lines || []).length) p = lengthenLine(p, { piece, line: [[-5, 33], [60, 33]] }).pattern; return p; };
/* A seam between two curved edges carries two numbered match points (the review stops export without them): the knit block's side seam, a third and two thirds of the way down. */
const matched = (pattern, seam, ats) => ats.reduce((p, at) => matchPoint(p, { seam, at }).pattern, pattern);
const block = (id, pattern) => ({ id, name: pattern.name, version: 1, pattern: lined(pattern), past: [] });

/* ------------------------------------------------------------ the projects */
const ref = (id, name, text) => ({ id, name, text });
const project = (id, name, notes, references, list, b) => ({ format: P.FORMAT, version: P.VERSION, id, name, notes, source: `invented, with PLACEHOLDER measurements`, references, cards: list.map(([role, k]) => ({ role, card: cards[k] })), block: b, steps: [] });
const demos = {
  'demo-a-peplum-blouse': project('demo-a', 'Demo A: lace-overlay peplum blouse', `An invented garment, for trying the whole path from a description to a sewn pattern. ${PLACEHOLDER}

Decided
- The lace and the base are cut from the same bodice pattern and basted together. They are sewn as one layer.
- The buttons down the front do not open. They are sewn through both layers.
- The real opening is not at the front.

For Eva to decide
- Bodice ease at bust and waist. Woven, so it is a taste call.
- Where it opens: the left side seam with hooks and eyes, or centre back with hooks and eyes or lacing.
- Whether the sleeves are lined or sheer.

Not possible with the operations there are yet: a new piece (sleeve, cuff, peplum). See docs/draper-ops.md.`, [
    ref('r-front', 'Front', 'Fitted bodice, ending at the waist. Round neck, about 2 cm below the base of the neck. Ivory cotton lace over an opaque ivory crepe, so the lace pattern reads against a plain ground. Shaping comes from two waist darts, or princess seams if the darts would cut the lace pattern badly. Eight small covered buttons run down the centre front, 5 cm apart. They are only decoration.'),
    ref('r-sleeve', 'Sleeve', 'Long, set in, full. Gathered a little at the sleeve cap and strongly at the wrist, into a close cuff 5 cm deep. Chiffon without a lining. The cuff has to open, or be wide enough for the hand to pass.'),
    ref('r-peplum', 'Peplum', 'Sewn to the bodice at the waist. 16 cm long, even all round. Gathered, about 1.8 to 1, so that it stands off the hip. Lace over crepe, with the lace edge as the hem if its scallop allows.'),
    ref('r-back', 'Back', 'Plain: the same lace over crepe, two waist darts. The peplum continues round. No seam at centre back unless the opening goes there.'),
  ], [['overlay', 'lace'], ['main', 'crepe'], ['other', 'chiffon']], block('b-demo-a', woven)),
  'demo-b-boat-neck-top': project('demo-b', 'Demo B: boat-neck knit top', `An invented garment, for trying the whole path from a description to a sewn pattern. ${PLACEHOLDER}

Decided
- Pull-on. No opening. The neck has to pass the head: 56 cm here.
- −10 % ease across the body, from the block.
- Clear elastic is sewn into the side seam allowance, stretched to the finished length, so the gathers stay even.
- A toile in the test jersey first.

For Eva to decide
- Whether the back is ruched as well. It is written here as smooth.
- Raw or turned edges at neck and sleeve.

docs/draper-ops.md has a list of steps that drafts this from the block. Paste it under project, "Add steps from a chat".`, [
    ref('r-front', 'Front', 'Close to the body from the chest to the hip. Wide, shallow boat neck: it runs almost straight from shoulder to shoulder, 3 to 4 cm below the base of the neck at the centre front. Ruched down both side seams, from just under the arm to just above the hem, so that soft folds run across the front and fade out towards the middle.'),
    ref('r-sleeve', 'Sleeve', 'Cut in one with the body: no armhole seam. Short, ending above the elbow, loose, with a flared edge that ripples when the arm moves. The underarm is a curve, low enough to lift the arm.'),
    ref('r-back', 'Back', 'The same neck, 1 to 2 cm higher at the centre. The same sleeves. Smooth down the sides: the longer front is gathered into it.'),
  ], [['main', 'viscose'], ['toile', 'test']], block('b-demo-b', matched(M.parse(knit), 'side', [14.1, 28.2]))),
};

/* ------------------------------------------------------------ writing */
const files = { [path.join(DIR, 'measurements.json')]: `${JSON.stringify(measurements, null, 2)}\n`, [path.join(DIR, 'demo-cards.json')]: bundle(Object.values(cards)) };
for (const [name, pr] of Object.entries(demos)) { const text = P.write(pr); P.read(text); files[path.join(DIR, `${name}.json`)] = text; }
files[path.join(HERE, '../../draper/examples/demos.js')] = `/* Written by tools/draper/make-demos.mjs. Do not edit. Two invented projects, with PLACEHOLDER measurements. */\nexport default [\n${Object.values(demos).map((d) => JSON.stringify(d)).join(',\n')},\n];\n`;
/* the two demos' step files as a module, for a page that opens a demo as the drafted design (the prototype at /draper-next) */
files[path.join(HERE, '../../draper/examples/demo-steps.js')] = `/* Written by tools/draper/make-demos.mjs from tools/draper/demos/demo-*-steps.txt. Do not edit. The steps that draft each demo from its block. */\nexport default ${JSON.stringify(Object.fromEntries(['a', 'b'].map((k) => [k, fs.readFileSync(path.join(DIR, `demo-${k}-steps.txt`), 'utf8')])), null, 1)};\n`;
if (process.argv.includes('--check')) { const bad = Object.entries(files).filter(([f, t]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== t).map(([f]) => path.basename(f)); console.log(bad.length ? `differs from the draft: ${bad.join(', ')}` : 'the demos are current'); process.exit(bad.length ? 1 : 0); }
fs.mkdirSync(DIR, { recursive: true }); for (const [f, t] of Object.entries(files)) fs.writeFileSync(f, t); console.log(`wrote ${Object.keys(files).length} files`);
