/* draper/capture.js — a fabric card from a few tests done at a table with a scale, a ruler and the phone's camera. Pure: no DOM.

   The card is the one docs/fabric-card.md defines and draper/sim/card.js reads. Each number on it is got one of three ways, and
   the card says which, field by field (card.capture.how):
     taps      measured on a still picture: the user tapped the points; nothing here looks at the picture
     typed     read off a ruler or a scale and typed in
     assumed   not measured: a default or an estimate, flagged, and listed in card.capture.assumed

   GEOMETRY OF A TAPPED PICTURE. Two taps on something of known length give the scale (cm per pixel); nothing corrects
   perspective. It holds only when the camera looks square at the plane the strip and the reference lie in. Accuracy, stated:
     - a tap is taken as good to ±TAP_PX pixels; overhang() and outlineArea() turn that into ± degrees, cm and %
     - a camera 10° off square reads lengths across that direction 1.5 % short (cos 10°); 20° off, 6 %
     - the reference has to be at the strip's distance: 5 cm nearer on a 50 cm shot reads 10 % long
   The bending length from one picture is then good to about ±5 to 10 %, against ±2 to 3 % for the 41.5° slope of the card's
   own protocol. Three pictures averaged do better than one.

   THE CANTILEVER AT ANY ANGLE. A strip pushed out over a table edge by a length l droops; the line from the edge to the tip
   falls at θ below level. Peirce (1930): bending length c = l · (cos(θ/2) / (8 tan θ))^(1/3). At 41.5° that is 0.51 l, which
   the card's protocol calls l / 2. l is along the strip. Typed from the ruler it is exact; taken from the
   picture it is the straight distance edge-to-tip made longer by 1 + 0.07 θ² (a beam drooping under its own weight, small
   deflection), which adds about ±3 %. */
import { CARD_FORMAT, CARD_VERSION, G, readCard } from './sim/card.js';
import * as M from './model.js';

const fail = (m) => { throw new M.DraperError(m); };
const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const pos = (v, what) => { const n = num(v); if (!(n > 0)) fail(`${what} has to be a number above 0.`); return n; };
const r1 = (x) => M.round(x, 1), r2 = (x) => M.round(x, 2);
export const TAP_PX = 3;                 // how well a point is tapped, in picture pixels, with the magnifier
export const HAND_LOAD = 98.1;           // N/m: the load a hand pull is written down as. ASSUMED, never measured; 500 g on a 5 cm strip
export const THETA = [10, 75];           // degrees of droop the cantilever is read at; outside it, push the strip further out or back
export const SHEAR_ASSUMED = { woven: 8, lace: 12, knit: 15 };   // degrees: the shear angle the drape estimate assumes, by kind (the range draper/sim/card.js quotes for its six cards)
export const RECOVERY_ASSUMED = { woven: 90, lace: 90, knit: 85 };
export const READS_TO = 0.1;             // cm: what a ruler reads to. A stretch under it is written as half of it, flagged.

/* ------------------------------------------------------------ scale, ruler and weight */
export function weightGsm({ grams, length_cm, width_cm }) { return (pos(grams, 'The weight') / (pos(length_cm, 'The length') * pos(width_cm, 'The width'))) * 1e4; }
/* 500 g on a 5 cm strip is 98.1 N per metre of width */
export function loadPerMetre({ grams, strip_cm }) { return ((pos(grams, 'The weight') / 1000) * G) / (pos(strip_cm, 'The strip width') / 100); }
/* { stretch_pct, recovery_pct | null, below } from the marked length, the length pulled, and the length after letting go */
export function stretch({ marked_cm, pulled_cm, after_cm }) {
  const m = pos(marked_cm, 'The marked length'), p = pos(pulled_cm, 'The pulled length'), a = num(after_cm); if (p < m) fail('Pulled, the marks cannot be closer than they were.');
  if (a != null && (a < m - 1e-9 || a > p + 1e-9)) fail('After letting go, the marks are between where they started and where they were pulled to.');
  const below = p - m < READS_TO / 2;      // nothing a ruler can read
  return { stretch_pct: below ? ((READS_TO / 2) / m) * 100 : ((p - m) / m) * 100, recovery_pct: below || a == null ? null : ((p - a) / (p - m)) * 100, below };
}

/* ------------------------------------------------------------ a tapped picture */
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const pt = (q, what) => { if (!Array.isArray(q) || !(Number.isFinite(q[0]) && Number.isFinite(q[1]))) fail(`Tap ${what}.`); return q; };
/* cm per pixel from two taps on something of known length, and how far off it may be */
export function scale({ a, b, length_cm }, tap = TAP_PX) {
  const px = dist(pt(a, 'both ends of the reference'), pt(b, 'both ends of the reference')), L = pos(length_cm, 'The length of the reference'); if (px < 20) fail('The two ends of the reference are too close in the picture. Use a longer reference, or come nearer.');
  return { cm_per_px: L / px, px, pm_pct: ((Math.SQRT2 * tap) / px) * 100 };
}
/* Peirce's cantilever: the bending length for an overhang l drooping θ degrees below level. */
export function bendingLength({ overhang_cm, angle_deg }) {
  const l = pos(overhang_cm, 'The overhang'), t = (pos(angle_deg, 'The droop') * Math.PI) / 180; if (!(t < Math.PI / 2)) fail('The droop is below 90°.');
  return l * Math.cbrt(Math.cos(t / 2) / (8 * Math.tan(t)));
}
/* The strip over the table edge, from taps. edge: where the strip leaves the table. tip: its free end. table: another point on
   the table top, back from the edge (it gives the level; without it the picture is taken as level, and that is flagged).
   ref: { a, b, length_cm } for the scale (needed unless overhang_cm is typed). overhang_cm: typed from the ruler, if it was read.
   → { angle_deg, chord_cm, drop_cm, reach_cm, overhang_cm, overhang_how, bending_length_cm, pm_deg, pm_cm, pm_pct, flags: [text] } */
export function overhang({ edge, tip, table = null, ref = null, overhang_cm = null }, tap = TAP_PX) {
  const E = pt(edge, 'the table edge, where the strip leaves it'), T = pt(tip, 'the tip of the strip'), flags = [], px = dist(E, T); if (px < 20) fail('The edge and the tip are too close in the picture.');
  let level = [1, 0], pmLevel = 0;
  if (table) { const B = pt(table, 'a point on the table top'), d = dist(B, E); if (d < 20) fail('The point on the table is too close to the edge. Tap further back.'); level = [(E[0] - B[0]) / d, (E[1] - B[1]) / d]; pmLevel = (Math.SQRT2 * tap) / d; }
  else flags.push('No point on the table was tapped, so the picture is taken as level.');
  /* the droop: the angle from the table's own line, carried on past the edge, down to the tip. y grows downward in a picture. */
  const v = [(T[0] - E[0]) / px, (T[1] - E[1]) / px], along = v[0] * level[0] + v[1] * level[1], cross = Math.abs(level[0] * v[1] - level[1] * v[0]), theta = Math.atan2(cross, along), deg = (theta * 180) / Math.PI;
  if (!(deg >= THETA[0] && deg <= THETA[1])) fail(`The strip droops ${r1(deg)}°. The test reads between ${THETA[0]}° and ${THETA[1]}°: ${deg < THETA[0] ? 'push the strip further out' : 'pull the strip back'}.`);
  const pmTheta = Math.hypot((Math.SQRT2 * tap) / px, pmLevel), typed = num(overhang_cm); let chord = null, l, how, pmL;
  if (ref) { const s = scale(ref, tap); chord = px * s.cm_per_px; pmL = Math.hypot(s.pm_pct / 100, (Math.SQRT2 * tap) / px); }
  if (typed != null) { l = pos(typed, 'The overhang'); how = 'typed'; if (chord != null && (chord > l * 1.05 || chord < l * 0.8)) flags.push(`The overhang typed is ${r1(l)} cm, and in the picture the edge is ${r1(chord)} cm from the tip. They should nearly agree: check the reference, or that the camera is square to the strip.`); pmL = READS_TO / l; }
  else if (chord != null) { l = chord * (1 + 0.07 * theta * theta); how = 'taps'; pmL = Math.hypot(pmL, 0.03); flags.push('The overhang was taken from the picture, not typed from the ruler: about 3 % less sure.'); }
  else fail('Type the overhang in cm, or tap the two ends of something of known length in the picture.');
  const c = bendingLength({ overhang_cm: l, angle_deg: deg }), slope = Math.abs((-0.5 * Math.tan(theta / 2) - 1 / (Math.sin(theta) * Math.cos(theta))) / 3), pm = Math.hypot(slope * pmTheta, pmL);
  if (deg < 25 || deg > 60) flags.push(`At ${r1(deg)}° the reading is less sure than near 41.5°. ${deg < 25 ? 'Push the strip further out.' : 'Pull it back a little.'}`);
  return { angle_deg: deg, chord_cm: chord, drop_cm: chord == null ? null : chord * Math.sin(theta), reach_cm: chord == null ? null : chord * Math.cos(theta), overhang_cm: l, overhang_how: how, bending_length_cm: c, pm_deg: (pmTheta * 180) / Math.PI, pm_cm: c * pm, pm_pct: pm * 100, flags };
}
/* The area inside an outline tapped round a shadow, in cm², and how far off the taps alone may put it. */
export function outlineArea({ points, ref }, tap = TAP_PX) {
  if (!Array.isArray(points) || points.length < 6) fail('Tap round the outline: at least six points, one at every fold out and every fold in.');
  const s = scale(ref, tap); let a2 = 0, per = 0; points.forEach((p, i) => { const q = points[(i + 1) % points.length]; a2 += p[0] * q[1] - q[0] * p[1]; per += dist(p, q); });
  const px2 = Math.abs(a2) / 2; if (!(px2 > 0)) fail('The outline has no area.');
  return { area_cm2: px2 * s.cm_per_px ** 2, pm_pct: Math.hypot(2 * s.pm_pct, ((per * tap) / px2) * 100 / Math.sqrt(points.length)), points: points.length };
}
const disc = (d) => (Math.PI * d * d) / 4;
/* The drape coefficient of the card's own test: a circle of cloth on a smaller disc, its shadow seen from above. */
export function drapeCoefficient({ shadow_cm2, sample_cm = 30, disc_cm = 18 }) {
  const s = pos(shadow_cm2, 'The shadow'), big = disc(pos(sample_cm, 'The circle')), small = disc(pos(disc_cm, 'The disc')); if (!(big > small)) fail('The circle of cloth has to be larger than the disc.');
  if (s < small * 0.98 || s > big * 1.02) fail(`The shadow is ${Math.round(s)} cm². It has to be between the disc (${Math.round(small)} cm²) and the flat circle (${Math.round(big)} cm²): check the reference length.`);
  return (Math.min(big, Math.max(small, s)) - small) / (big - small) * 100;
}
/* When the circle test is not done: Cusick's 1965 regression (the one draper/sim/card.js quotes), with the shear angle ASSUMED by kind.
   DC = 35.6 c − 3.61 c² − 2.59 A + 0.0461 A² + 17, c the mean bending length in cm. An estimate, ±10 points, always flagged. */
export function drapeEstimate({ warp, weft, kind = 'woven' }) {
  const c = (pos(warp, 'The bending length') + pos(weft, 'The bending length')) / 2, A = SHEAR_ASSUMED[kind] ?? SHEAR_ASSUMED.woven;
  return Math.min(100, Math.max(5, 35.6 * c - 3.61 * c * c - 2.59 * A + 0.0461 * A * A + 17));
}

/* ------------------------------------------------------------ the protocol, as the page shows it */
export const KINDS = [['woven', 'woven'], ['knit', 'knit'], ['lace', 'lace or net']];
export const FLAGS = [['fray', 'Does a cut edge fray when rubbed?', 'Frays'], ['runs', 'Does it run or ladder when a cut edge is pulled?', 'Runs'], ['sheer', 'Can a hand be seen through one layer?', 'Sheer'], ['nap', 'Does it look or feel different stroked up and down the length (nap, pile, sheen, a one-way print)?', 'Has a nap or one-way look']];
export const PROTOCOL = [
  { id: 'weight', title: 'Weight', how: 'Cut or fold out a rectangle, any size from 10 × 10 cm up. Measure its two sides and weigh it on a kitchen or letter scale. A larger piece gives a better reading: a scale that reads to 1 g is good to ±5 % on a 20 × 25 cm piece of light cloth.' },
  { id: 'stretch', title: 'Stretch and recovery', how: 'Lay the cloth flat and mark two points 10 cm apart, once along the length and once across. Hold one mark on the ruler\'s zero, pull until the cloth resists, and read where the other mark is. Let go, wait a minute, and read again. Better: cut a strip 5 cm wide, clamp it and hang a 500 g weight from it; then the load is known and the simulator can use it.' },
  { id: 'bending', title: 'Bending: a strip over the table edge', how: 'Cut a strip 2.5 cm wide and about 20 cm long, one along the length and one across. Lay it on the table with a ruler on top and slide both out over the edge until the strip droops by about as much as it reaches out. Note how far the strip sticks out. Photograph it from the side, square to the strip, level with the table top, with the ruler (or anything of known length) in the picture beside the strip. On the picture tap: a point on the table top, the table edge, the tip of the strip, and the two ends of the known length.' },
  { id: 'drape', title: 'Drape', how: 'Optional. The card\'s own test: a circle of cloth 30 cm across on a disc 18 cm across, photographed from straight above with something of known length at the height of the hem. Tap round the shadow. Without it the drape is estimated from the bending lengths and flagged.' },
  { id: 'look', title: 'By eye and hand', how: 'Four questions, yes or no. Thickness is optional: a stack of ten layers under a ruler, divided by ten.' },
];

/* ------------------------------------------------------------ the card */
const HOWS = ['taps', 'typed', 'assumed'];
/* fields: { weight_gsm, load_N_per_m, warp_pct, weft_pct, recovery_warp, recovery_weft, bend_warp, bend_weft, drape_pct, friction, thickness_mm }
   each { value, how } or left out. flags: { fray, runs, sheer, nap } each true, false or left out (not checked).
   → { card, how, assumed: [{ field, text }], notChecked: [flag] }. Throws, naming what is missing: weight, stretch both ways and one bending length. */
export function buildCard({ name, kind = 'woven', fields = {}, flags = {}, drape = {}, date = '' } = {}) {
  const how = {}, assumed = [], missing = [], F = {};
  for (const [k, f] of Object.entries(fields)) { if (!f || num(f.value) == null) continue; if (!HOWS.includes(f.how)) fail(`${k}: say how it was got: ${HOWS.join(', ')}.`); F[k] = num(f.value); how[k] = f.how; }
  const assume = (k, value, text) => { F[k] = value; how[k] = 'assumed'; assumed.push({ field: k, text }); };
  if (typeof name !== 'string' || !name.trim()) missing.push('a name');
  if (F.weight_gsm == null) missing.push('the weight');
  if (F.warp_pct == null) missing.push('the stretch along the length'); if (F.weft_pct == null) missing.push('the stretch across');
  if (F.bend_warp == null && F.bend_weft == null) missing.push('a bending length, along or across');
  if (missing.length) fail(`Not a card yet. Missing: ${missing.join(', ')}.`);
  for (const [k, f] of Object.entries(fields)) if (f && f.how === 'assumed' && F[k] != null) assumed.push({ field: k, text: f.text || `${k} was not measured.` });
  if (F.load_N_per_m == null) assume('load_N_per_m', HAND_LOAD, `The stretch was pulled by hand, so its load is not known. It is written as ${HAND_LOAD} N/m (500 g on a 5 cm strip). The simulator's stretch stiffness rests on this guess; the rules, which read only how far the cloth stretches, do not.`);
  const rec = RECOVERY_ASSUMED[kind] ?? RECOVERY_ASSUMED.woven;
  for (const d of ['warp', 'weft']) if (F[`recovery_${d}`] == null) assume(`recovery_${d}`, rec, `Recovery ${d === 'warp' ? 'along the length' : 'across'} was not measured (${F[`${d}_pct`] < 1 ? 'the stretch is too small to read it from' : 'no reading after letting go'}): ${rec} %, ordinary for a ${kind}.`);
  if (F.bend_warp == null) assume('bend_warp', F.bend_weft, 'Bending was measured across only; along the length it is taken to be the same.');
  if (F.bend_weft == null) assume('bend_weft', F.bend_warp, 'Bending was measured along the length only; across it is taken to be the same.');
  const sample = num(drape.sample_cm) ?? 30, discCm = num(drape.disc_cm) ?? 18;
  if (F.drape_pct == null) assume('drape_pct', r1(drapeEstimate({ warp: F.bend_warp, weft: F.bend_weft, kind })), `The drape test was not done. The coefficient is estimated from the bending lengths with a shear angle of ${SHEAR_ASSUMED[kind] ?? SHEAR_ASSUMED.woven}° assumed for a ${kind}: good to about ±10 points.`);
  const said = FLAGS.filter(([k]) => flags[k] === true).map(([, , t]) => t), notChecked = FLAGS.filter(([k]) => typeof flags[k] !== 'boolean').map(([k]) => k);
  const card = {
    format: CARD_FORMAT, version: CARD_VERSION, name: String(name).trim(), kind,
    source: `measured${date ? ` ${date}` : ''} by the capture protocol${assumed.length ? `; assumed, not measured: ${assumed.map((x) => x.field).join(', ')}` : ''}`,
    ...(said.length ? { note: `${said.join('. ')}.` } : {}),
    weight_gsm: r1(F.weight_gsm), stretch: { load_N_per_m: r1(F.load_N_per_m), warp_pct: r2(F.warp_pct), weft_pct: r2(F.weft_pct) }, recovery_pct: { warp: r1(F.recovery_warp), weft: r1(F.recovery_weft) },
    bending_length_cm: { warp: r2(F.bend_warp), weft: r2(F.bend_weft) }, drape: { coefficient_pct: r1(F.drape_pct), sample_cm: sample, disc_cm: discCm },
    ...(F.friction != null ? { friction: r2(F.friction) } : {}),
    capture: { how, assumed: assumed.map((x) => x.field), flags: Object.fromEntries(FLAGS.filter(([k]) => typeof flags[k] === 'boolean').map(([k]) => [k, flags[k]])), ...(F.thickness_mm != null ? { thickness_mm: r2(F.thickness_mm) } : {}) },
  };
  try { readCard(card); } catch (e) { fail(`The numbers do not make a card: ${e.message}`); }
  return { card, how, assumed, notChecked };
}
/* The card's numbers as lines, each with how it was got. */
const UNIT = { weight_gsm: ['Weight', 'g/m²'], load_N_per_m: ['Load of the stretch test', 'N/m'], warp_pct: ['Stretch along the length', '%'], weft_pct: ['Stretch across', '%'], recovery_warp: ['Recovery along', '%'], recovery_weft: ['Recovery across', '%'], bend_warp: ['Bending length along', 'cm'], bend_weft: ['Bending length across', 'cm'], drape_pct: ['Drape coefficient', '%'], friction: ['Friction', ''], thickness_mm: ['Thickness', 'mm'] };
export function cardLines({ card, how }) {
  const c = card, v = { weight_gsm: c.weight_gsm, load_N_per_m: c.stretch.load_N_per_m, warp_pct: c.stretch.warp_pct, weft_pct: c.stretch.weft_pct, recovery_warp: c.recovery_pct.warp, recovery_weft: c.recovery_pct.weft, bend_warp: c.bending_length_cm.warp, bend_weft: c.bending_length_cm.weft, drape_pct: c.drape.coefficient_pct, friction: c.friction, thickness_mm: c.capture.thickness_mm };
  return Object.entries(UNIT).filter(([k]) => v[k] != null).map(([k, [label, unit]]) => ({ field: k, how: how[k], text: `${how[k] === 'assumed' ? '! ' : ''}${label}: ${v[k]}${unit ? ` ${unit}` : ''} (${how[k] === 'taps' ? 'measured by taps' : how[k]})` }));
}
