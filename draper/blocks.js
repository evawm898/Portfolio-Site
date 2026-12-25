/* draper/blocks.js — blocks drafted from body measurements: a close bodice, a skirt, a set-in sleeve, or all three.
   Pure: no DOM, no storage. draftBlock() gives a pattern (docs/draper-format.md) and a report.

   Three kinds of number, kept apart in the report:
     measured   taken on the body. Never changed, never rounded to suit the draft.
     authored   chosen here or by the user: ease, slopes, shares of the shaping, proportions. Every one has a reason beside it.
     solved     worked out from the two above: dart widths, the armhole, the cap, the neck opening.
   A measurement that was not given and had to be derived is listed under `assumed`, with how it was derived.

   The constructions are generic flat-pattern ones: a width is a quarter of a girth plus ease, a length is a length on the
   body, and the difference between two girths is taken out in a side seam and a dart. Each line says what it is for. */
import * as G from './geom.js';
import * as M from './model.js';
import * as K from './make.js';
import { walkAll } from './walk.js';

const fail = (m) => { throw new M.DraperError(m); };
const r3 = (p) => [M.round(p[0], 3), M.round(p[1], 3)];
const run = (piece, edges, start) => ({ piece, edges: Array.isArray(edges) ? edges : [edges], start });
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1), f2 = (x) => (Math.round(x * 100) / 100).toFixed(2);

/* ------------------------------------------------------------ the measurements
   needs: the blocks that cannot be drafted without it, as kind:fabric. A measurement with `derive` is optional: left out, it is
   worked out as the text says and reported as assumed. */
const BOTH = (k) => [`${k}:woven`, `${k}:knit`];
export const MEASURES = [
  { id: 'height', label: 'Height', how: 'Standing, without shoes. Kept for reference; no block is drafted from it.', range: [120, 220], needs: [] },
  { id: 'bust', label: 'Bust', how: 'Around the fullest part of the bust, the tape level all round.', range: [60, 160], needs: [...BOTH('bodice'), ...BOTH('sleeve')] },
  { id: 'underbust', label: 'Underbust', how: 'Around the ribs, directly under the bust. Kept for reference; no block is drafted from it yet.', range: [50, 150], needs: [] },
  { id: 'waist', label: 'Waist', how: 'Around the narrowest part of the trunk, where a string tied round it settles.', range: [45, 150], needs: [...BOTH('bodice'), ...BOTH('skirt'), ...BOTH('sleeve')] },
  { id: 'hip', label: 'Hip', how: 'Around the fullest part of the seat, the tape level all round.', range: [60, 170], needs: ['bodice:knit', 'sleeve:knit', ...BOTH('skirt')] },
  { id: 'back_length', label: 'Back length', how: 'From the bone at the base of the neck down the centre back to the waist string.', range: [30, 55], needs: [...BOTH('bodice'), ...BOTH('sleeve')] },
  { id: 'front_length', label: 'Front length', how: 'From where the shoulder meets the neck, over the bust point, straight down to the waist string.', range: [30, 62], needs: ['bodice:woven', 'sleeve:woven'] },
  { id: 'shoulder', label: 'Shoulder', how: 'From where the shoulder meets the neck to the bone at the shoulder tip.', range: [8, 18], needs: [...BOTH('bodice'), ...BOTH('sleeve')] },
  { id: 'neck', label: 'Neck', how: 'Around the base of the neck.', range: [28, 50], needs: [...BOTH('bodice'), ...BOTH('sleeve')] },
  { id: 'armhole_depth', label: 'Armhole depth', how: 'From the bone at the base of the neck down the centre back to the level of the underarm.', range: [15, 30], needs: [...BOTH('bodice'), ...BOTH('sleeve')] },
  { id: 'bust_height', label: 'Bust height', how: 'From where the shoulder meets the neck down to the bust point.', range: [18, 40], needs: ['bodice:woven', 'sleeve:woven'] },
  { id: 'bust_span', label: 'Bust span', how: 'From one bust point to the other.', range: [12, 30], needs: ['bodice:woven', 'sleeve:woven'] },
  { id: 'arm_length', label: 'Arm length', how: 'From the shoulder tip over the bent elbow to the wrist bone.', range: [40, 75], needs: BOTH('sleeve') },
  { id: 'upper_arm', label: 'Upper arm', how: 'Around the fullest part of the upper arm.', range: [18, 50], needs: BOTH('sleeve') },
  { id: 'wrist', label: 'Wrist', how: 'Around the wrist at the bone.', range: [11, 24], needs: BOTH('sleeve') },
  { id: 'head', label: 'Head', how: 'Around the head at its widest, over the forehead. Used to check that a knit neck can be pulled on.', range: [48, 66], needs: [] },
  { id: 'waist_to_hip', label: 'Waist to hip', how: 'Down the side from the waist string to the level where the hip was measured.', range: [14, 30], needs: ['bodice:knit', 'sleeve:knit', ...BOTH('skirt')] },
  { id: 'across_front', label: 'Across front', how: 'From arm crease to arm crease across the chest, halfway down the armhole.', range: [24, 48], needs: [], derive: 'from the neck and shoulder: the armhole is scooped 1.15 cm inside the shoulder tip' },
  { id: 'across_back', label: 'Across back', how: 'From arm crease to arm crease across the back, halfway down the armhole.', range: [26, 50], needs: [], derive: 'from the neck and shoulder: the armhole is scooped 1.3 cm inside the shoulder tip' },
  { id: 'skirt_length', label: 'Skirt length', how: 'From the waist string down to where the hem is to be.', range: [25, 120], needs: [], derive: '60 cm' },
].map((m) => ({ unit: 'cm', ...m }));
const BY_ID = Object.fromEntries(MEASURES.map((m) => [m.id, m]));
export const KINDS = ['bodice', 'skirt', 'sleeve', 'set'], FABRICS = ['woven', 'knit'];
const PARTS = { bodice: ['bodice'], skirt: ['skirt'], sleeve: ['bodice', 'sleeve'], set: ['bodice', 'sleeve', 'skirt'] };
/* The measurements a block cannot do without. */
export function needed(kind, fabric) { const keys = PARTS[kind].map((k) => `${k}:${fabric}`); return MEASURES.filter((m) => m.needs.some((n) => keys.includes(n))).map((m) => m.id); }
/* What a woven block proposes for ease. It is a proposal: draftBlock() takes no woven ease it was not given. */
export const SUGGESTED = { bust: 8, waist: 4, hip: 4 };
export const SUGGESTED_LOOK = 'Bust 8, waist 4 and hip 4 cm give a close fit with room to breathe and sit: about 2 cm of air on each quarter at the bust and 1 cm at the waist and hip.';

/* ------------------------------------------------------------ small tools */
/* Bisection: the x in [lo, hi] where f crosses zero. f must change sign once. */
function root(f, lo, hi) { const up = f(hi) > f(lo); for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if ((f(m) > 0) === up) hi = m; else lo = m; } return (lo + hi) / 2; }
/* The report. Every line is { what, value, unit?, note?, flag? }. */
function Report() {
  const rep = { measured: [], authored: [], solved: [], assumed: [] };
  rep.say = (list, what, value, note = '', o = {}) => { rep[list].push({ what, value: typeof value === 'number' ? M.round(value, 2) : value, unit: o.unit === undefined ? 'cm' : o.unit, note, ...(o.flag ? { flag: true } : {}), ...(o.id ? { id: o.id } : {}) }); return value; };
  return rep;
}
/* The measurements as the draft reads them: every one checked, each use written down once. */
function reader(measurements, rep) {
  if (!measurements || typeof measurements !== 'object') fail('Give the measurements.');
  if (measurements.units !== 'cm') fail(measurements.units ? `The measurements are in "${measurements.units}". This page drafts in cm only: convert them and say units: "cm".` : 'The measurements do not say their units. Say units: "cm"; nothing is guessed from the size of the numbers.');
  const v = measurements.values || {}, seen = new Set();
  for (const [id, x] of Object.entries(v)) {
    if (x == null || x === '') continue; const m = BY_ID[id]; if (!m) continue;
    if (!Number.isFinite(Number(x))) fail(`${m.label} is not a number.`);
    if (Number(x) < m.range[0] || Number(x) > m.range[1]) fail(`${m.label} is ${x} cm, outside ${m.range[0]} to ${m.range[1]} cm. Measure it again, or check that it is in cm.`);
  }
  const has = (id) => v[id] != null && v[id] !== '';
  const get = (id) => { if (!has(id)) fail(`${BY_ID[id].label} is needed for this block and is missing. ${BY_ID[id].how}`); if (!seen.has(id)) { seen.add(id); rep.say('measured', BY_ID[id].label, Number(v[id]), '', { id }); } return Number(v[id]); };
  /* an optional one: the measured value, or the derived one, which is reported as assumed */
  const maybe = (id, derived, how) => { if (has(id)) return get(id); if (!seen.has(id)) { seen.add(id); rep.say('assumed', BY_ID[id].label, derived, `Not measured. Derived ${how || BY_ID[id].derive}.`, { id, flag: true }); } return derived; };
  return { get, has, maybe, used: () => Object.fromEntries([...seen].filter(has).map((id) => [id, Number(v[id])])) };
}
/* An ease the user has to give (woven), or an authored default that is reported. */
const num = (x) => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
function wovenEase(ease, key, what, lo, hi) {
  const x = num(ease && ease[key]);
  if (x == null) fail(`Woven ease is a choice and has no default: give the ${what} ease in cm. The suggestion is ${SUGGESTED[key]} cm. ${SUGGESTED_LOOK}`);
  if (x < lo || x > hi) fail(`The ${what} ease is ${x} cm; it has to be ${lo} to ${hi} cm.`);
  return x;
}
/* Knit: how much smaller than the body the garment is, across. −10 % unless told otherwise (docs/draper-conventions.md). */
function knitFactor(ease, rep) {
  const pct = num(ease && ease.across) == null ? -10 : num(ease.across); if (pct < -30 || pct > 20) fail('Knit ease across is a percentage of the body, −30 to 20.');
  rep.say('authored', 'Ease across', pct, pct === -10 ? 'The default for a knit: the garment is a tenth smaller than the body, across.' : 'Given.', { unit: '%' });
  if (pct < 0) rep.say('solved', 'Stretch needed to reach the body', (1 / (1 + pct / 100) - 1) * 100, 'Before anyone moves. The fabric card should stretch twice this across.', { unit: '%' });
  return 1 + pct / 100;
}
/* The next free match-point number. A number is used at one place in the garment. */
function counter() { let n = 0; const next = () => String(++n); next.past = (p) => { for (const pc of Object.values(p.pieces)) for (const e of pc.edges) for (const k of e.notches || []) if (M.isMatch(k)) n = Math.max(n, Number(k.id)); }; return next; }
/* A cubic that leaves `a` along da and arrives at `b` along db, as an edge curve. */
const cubic = (a, ha, hb, b) => [a, ha, hb, b];
const lengthOf = (c) => G.segLength(c);

/* ------------------------------------------------------------ the woven bodice
   Front: centre front at x = 0 on the fold; y = 0 at the point where the shoulder meets the neck.
   Back: centre back at x = 0; y = 0 at the bone at the base of the neck. */
const SLOPE_FRONT = G.unit([11.9, 4.2]), SLOPE_BACK = G.unit([12.5, 4.2]);   // the shoulder seam falls about 19 degrees from level, a little less on the back
function wovenBodice(get, maybe, ease, rep, next) {
  const bust = get('bust'), waist = get('waist'), bl = get('back_length'), fl = get('front_length'), sh = get('shoulder'), neck = get('neck'), ad = get('armhole_depth'), bh = get('bust_height'), span = get('bust_span');
  const eb = wovenEase(ease, 'bust', 'bust', 0, 30), ew = wovenEase(ease, 'waist', 'waist', 0, 30);
  rep.say('authored', 'Bust ease', eb, 'Given. Added to the bust all round.'); rep.say('authored', 'Waist ease', ew, 'Given. Added to the waist all round.');
  const es = num(ease.shoulder) == null ? 0.4 : num(ease.shoulder);
  rep.say('authored', 'Shoulder ease on the back', es, 'The back shoulder is eased onto the front, so the seam shapes over the shoulder blade.');
  if (fl - bh < 6) fail(`The bust point is ${f1(fl - bh)} cm above the waist (front length ${fl}, bust height ${bh}). That leaves no room for a dart: check the two.`);
  if (bl - ad < 8) fail(`The underarm is ${f1(bl - ad)} cm above the waist (back length ${bl}, armhole depth ${ad}). Check the two.`);

  /* widths: a quarter of the girth plus ease. The side seam sits 0.5 cm towards the back, so the front quarter is 1 cm the wider. */
  const Bq = (bust + eb) / 4, Wq = (waist + ew) / 4, SHIFT = 0.5, fw = Bq + SHIFT, bw = Bq - SHIFT;
  rep.say('authored', 'Side seam set towards the back', SHIFT, 'The front quarter is this much wider than a true quarter and the back this much narrower, at bust and waist.');
  rep.say('solved', 'Bust, front quarter', fw, `(${bust} + ${eb}) / 4 + ${SHIFT}`); rep.say('solved', 'Bust, back quarter', bw, `(${bust} + ${eb}) / 4 − ${SHIFT}`);

  /* the neck: a sixth of the neck girth is its width; the back neck is a little wider and rises a sixteenth of the girth to the shoulder */
  const nw = neck / 6 + 1, nd = neck / 6 + 1.7, nwb = nw + 0.4, rise = neck / 16;
  rep.say('authored', 'Neck width and depth', `${f2(nw)} wide, ${f2(nd)} deep in front; ${f2(nwb)} wide, ${f2(rise)} high at the back`, 'A sixth of the neck girth plus 1 cm across and plus 1.7 cm down in front; 0.4 cm wider at the back, rising a sixteenth of the girth.', { unit: '' });
  const F = { cf_neck: [0, nd], neck_point: [nw, 0] }, B = { cb_neck: [0, 0], neck_point: [nwb, -rise] };
  F.shoulder_tip = G.add(F.neck_point, G.mul(SLOPE_FRONT, sh)); B.shoulder_tip = G.add(B.neck_point, G.mul(SLOPE_BACK, sh + es));
  rep.say('authored', 'Shoulder slope', '19.4° front, 18.6° back', 'How far the shoulder seam falls from level. Sloping or square shoulders are a fit correction.', { unit: '' });

  /* lengths: the side seam is as long as the back from underarm to waist, less the rise of the waist at the side. The front
     is longer than the back by what the bust takes; its underarm is set so that both side seams come out one length. */
  const RISE_F = 1.5, RISE_B = 0.5, sideDrop = bl - RISE_B - ad, fu = fl - RISE_F - sideDrop;
  rep.say('authored', 'Waist rise at the side', `${RISE_F} front, ${RISE_B} back`, 'The waist line runs up to the side seam, more on the front, where the dart takes length out below the bust.', { unit: '' });
  if (fu < F.shoulder_tip[1] + 8) fail(`The front armhole would be ${f1(fu - F.shoulder_tip[1])} cm deep. Front length ${fl} is short against back length ${bl} and armhole depth ${ad}: check them.`);
  if (bh < fu - 4 || bh > fl - 6) fail(`The bust point (bust height ${bh}) has to lie between the underarm level and the waist. Check bust height against front length and armhole depth.`);
  if (span / 2 > fw - 4) fail(`Bust span ${span} puts the bust point too near the side seam for a bust of ${bust}. Check the two.`);

  /* how much comes out at the waist on each quarter, and where: the side seam, the centre back, and a dart */
  const q = Bq - Wq, DARTS = q >= 1, cF = span / 2, cB = 0.47 * bw, apexB = ad + 3;
  const cbIn = DARTS ? Math.min(0.25 * q, 2) : 0;
  const waistOf = (W, side, centreX, c, d, wy) => {                          // the waist edges for a dart of width d centred on c; returns their length too
    const dir = G.unit(G.sub(side, W.underarm)), inward = [-dir[1], dir[0]], endX = d > 0 ? c + d / 2 : centreX, spanW = side[0] - endX;
    const curve = cubic(side, G.add(side, G.mul(inward, 0.3 * spanW)), [endX + 0.3 * spanW, wy], [endX, wy]);
    return { curve, length: lengthOf(curve) + (d > 0 ? c - d / 2 - centreX : 0) };
  };
  const at = (sideIn) => {
    const sf = [fw - sideIn, fl - RISE_F], sb = [bw - sideIn, bl - RISE_B];
    const lenF = (d) => waistOf({ underarm: [fw, fu] }, sf, 0, cF, d, fl).length, lenB = (d) => waistOf({ underarm: [bw, ad] }, sb, cbIn, cB, d, bl).length;
    return { sf, sb, lenF, lenB };
  };
  let sideIn, dF = 0, dB = 0, raised = null;
  if (DARTS) {
    sideIn = Math.min(0.17 * q, 2.5);
    const solve = (s) => { const k = at(s); return { dF: k.lenF(0) <= Wq + SHIFT ? 0 : root((d) => k.lenF(d) - (Wq + SHIFT), 0, 2 * cF - 0.5), dB: k.lenB(0) <= Wq - SHIFT ? 0 : root((d) => k.lenB(d) - (Wq - SHIFT), 0, 2 * (cB - cbIn) - 0.5) }; };
    /* a dart takes up less than a quarter of its piece, and leaves 1 cm of waist either side of it: what is over goes to the side seam */
    const over = (s) => { const k = solve(s); return Math.max(k.dF - Math.min(0.24 * fw, 2 * cF - 2, 2 * (fw - s - 2 - cF)), k.dB - Math.min(0.24 * bw, 2 * (cB - cbIn - 1), 2 * (bw - s - 2 - cB))); };
    if (over(sideIn) > 0) { const s2 = root(over, sideIn, q + 1); raised = [sideIn, s2]; sideIn = s2; }
    ({ dF, dB } = solve(sideIn));
  } else {
    /* too little to take out for a dart worth sewing: all of it goes to the side seam */
    sideIn = root((s) => { const k = at(s); return k.lenF(0) + k.lenB(0) - 2 * Wq; }, q + 3, q - 3);
  }
  rep.say('authored', 'Where the waist shaping goes', DARTS ? '17 % in each side seam (2.5 cm at most), 25 % at the centre back (2 cm at most), the rest in the darts' : 'all in the side seams', DARTS ? 'A dart may take up to 24 % of the width of its piece; more than that goes to the side seam.' : 'Bust and waist differ by under 1 cm a quarter, which is too little for a dart.', { unit: '' });
  const k = at(sideIn); F.underarm = [fw, fu]; F.side_waist = k.sf; B.underarm = [bw, ad]; B.side_waist = k.sb;
  rep.say('solved', 'Taken out at each side seam', sideIn, raised ? `Raised from ${f2(raised[0])} cm, so that no dart passes 24 % of its piece.` : `Of ${f2(q)} cm to take out on each quarter.`, raised ? { flag: true } : {});
  if (DARTS) { rep.say('solved', 'Taken out at the centre back', cbIn, 'The centre back seam runs in to the waist by this much.'); rep.say('solved', 'Front waist dart', dF, `Wide, at the waist; ${f1(fl - bh)} cm long, to the bust point. ${f1((dF / fw) * 100)} % of the front. Stitch it to 2 cm short of the point.`); rep.say('solved', 'Back waist dart', dB, `Wide, at the waist; ${f1(bl - apexB)} cm long, ending 3 cm below the underarm level. ${f1((dB / bw) * 100)} % of the back.`); }

  /* the armholes: from the shoulder tip, scooped in to the across-chest and across-back widths, level into the underarm */
  const tipF = F.shoulder_tip[0], tipB = B.shoulder_tip[0];
  const xaF = maybe('across_front', 2 * (tipF - 1.15), null) / 2 + (0), xaB = maybe('across_back', 2 * (tipB - 1.3), null) / 2;
  const armhole = (tip, under, across, k1, k2, what) => {
    const D = under[1] - tip[1], make = (a) => cubic(tip, [a, tip[1] + k1 * D], [a + k2 * (under[0] - a), under[1] - 0.4], under), least = (c) => { let m = Infinity; for (let i = 0; i <= 80; i++) m = Math.min(m, G.segPoint(c, i / 80)[0]); return m; };
    const most = Math.min(tip[0], under[0]) - 0.3;
    if (across > most) fail(`The ${what} is ${f1(across * 2)} cm across at the armhole, which is wider than the shoulders or the bust with its ease allow (${f1(most * 2)} cm). Check shoulder, neck and bust.`);
    return make(root((a) => least(make(a)) - across, across - 12, most + 0.3));
  };
  const armF = armhole(F.shoulder_tip, F.underarm, xaF, 0.455, 0.2, 'front'), armB = armhole(B.shoulder_tip, B.underarm, xaB, 0.42, 0.06, 'back');

  /* the pieces */
  const wF = waistOf({ underarm: F.underarm }, F.side_waist, 0, cF, dF, fl), wB = waistOf({ underarm: B.underarm }, B.side_waist, cbIn, cB, dB, bl);
  const sideLen = G.dist(F.underarm, F.side_waist), n1 = next();
  const piece = (P, o) => {
    const pts = Object.fromEntries(Object.entries(P).map(([n, p]) => [n, r3(p)])), dart = o.d > 0;
    const edges = [
      { id: 'neck', from: o.neck, to: 'neck_point', curve: o.neckCurve.map(r3), sa: 1 },
      { id: 'shoulder', from: 'neck_point', to: 'shoulder_tip' },
      { id: 'armhole', from: 'shoulder_tip', to: 'underarm', curve: [r3(o.arm[1]), r3(o.arm[2])], sa: 1 },
      { id: 'side', from: 'underarm', to: 'side_waist', notches: [{ id: n1, at: M.round(sideLen / 2, 2) }] },
    ];
    if (dart) {
      pts.dart_side = r3([o.c + o.d / 2, o.wy]); pts.dart_centre = r3([o.c - o.d / 2, o.wy]); pts[o.apexName] = r3(o.apex);
      edges.push({ id: 'waist_side', from: 'side_waist', to: 'dart_side', curve: [r3(o.w.curve[1]), r3(o.w.curve[2])] }, { id: 'waist_mouth', from: 'dart_side', to: 'dart_centre' }, { id: 'waist_centre', from: 'dart_centre', to: o.waist });
    } else edges.push({ id: 'waist', from: 'side_waist', to: o.waist, curve: [r3(o.w.curve[1]), r3(o.w.curve[2])] });
    edges.push({ id: o.centre, from: o.waist, to: o.neck });
    return { name: o.name, fabric: 'main', cut: o.fold ? 1 : 2, ...(o.fold ? { fold: o.centre } : { mirror: true }), sa: 1.5, points: pts, edges, ...(dart ? { darts: [{ id: 'waist_dart', edge: 'waist_mouth', apex: o.apexName }] } : {}), grain: o.grain.map(r3) };
  };
  F.cf_waist = [0, fl]; B.cb_waist = [cbIn, bl];
  const front = piece(F, { name: 'Front', fold: true, neck: 'cf_neck', waist: 'cf_waist', centre: 'centre_front', neckCurve: [[0.59 * nw, nd], [nw - 0.2, 0.587 * nd]], arm: armF, w: wF, c: cF, d: dF, wy: fl, apex: [cF, bh], apexName: 'bust_point', grain: [[2.5, fl - 7], [2.5, nd + 6.5]] });
  const back = piece(B, { name: 'Back', fold: false, neck: 'cb_neck', waist: 'cb_waist', centre: 'centre_back', neckCurve: [[0.556 * nwb, 0], [0.889 * nwb, -0.27 * rise]], arm: armB, w: wB, c: cB, d: dB, wy: bl, apex: [cB, apexB], apexName: 'shoulder_blade', grain: [[cbIn + 2.5, bl - 7], [cbIn + 2.5, 12]] });
  if (!DARTS) front.marks = [{ id: 'bust_point', at: r3([cF, bh]) }];
  const waistRuns = (id, d) => (d > 0 ? ['waist_centre', 'waist_side'] : ['waist']);
  const pattern = {
    format: 'draper', version: 1, name: 'Bodice block, woven', units: 'cm', notes: `Close-fitting woven bodice block to the waist, drafted from measurements. Bust ease ${eb} cm, waist ease ${ew} cm.`, measurements: {},
    pieces: { front, back },
    seams: [
      { id: 'shoulder', a: [run('front', 'shoulder', 'neck_point')], b: [run('back', 'shoulder', 'neck_point')], ...(es ? { ease: es } : {}) },
      { id: 'side', a: [run('front', 'side', 'underarm')], b: [run('back', 'side', 'underarm')], notches: [[n1, n1]] },
      { id: 'centre_back', a: [run('back', 'centre_back', 'cb_neck')], b: 'mirror', note: 'A woven bodice this close needs an opening. Leave this seam open and close it with hooks and eyes.' },
    ],
    finishes: [
      { id: 'neckline', method: 'bind or face', runs: [run('front', 'neck', 'cf_neck'), run('back', 'neck', 'neck_point')] },
      { id: 'armhole', method: 'bind or face', runs: [run('front', 'armhole', 'underarm'), run('back', 'armhole', 'shoulder_tip')] },
      { id: 'waist', method: 'hem, or join a skirt', runs: [run('front', waistRuns('front', dF), 'cf_waist'), run('back', waistRuns('back', dB).reverse(), 'side_waist')] },
    ],
  };
  /* the lengthen/shorten lines: the same distance above the waist on both side seams, below the bust point */
  const up = Math.min(0.4 * sideDrop, fl - RISE_F - bh - 1.5), lines = { front: fl - RISE_F - up, back: bl - RISE_B - up };
  const neckLen = 2 * (M.edgeLength(front, front.edges[0]) + M.edgeLength(back, back.edges[0]));
  rep.say('solved', 'Waist, finished', 2 * (wF.length + wB.length), `Body ${waist} + ease ${ew}. Measured along the waist edges with the darts closed.`);
  rep.say('solved', 'Side seam', sideLen, 'Front and back are one length.');
  rep.say('solved', 'Neck edge, all round', neckLen, `The neck measures ${neck}: ${f1(neckLen - neck)} cm of room at the base of the neck.`);
  rep.say('solved', 'Armhole', M.edgeLength(front, front.edges[2]) + M.edgeLength(back, back.edges[2]), `Front ${f1(M.edgeLength(front, front.edges[2]))}, back ${f1(M.edgeLength(back, back.edges[2]))}.`);
  rep.say('solved', 'Opening', 'centre back, hooks and eyes', 'A woven bodice this close cannot be pulled on.', { unit: '' });
  return { pattern, lines, align: { front: cF, back: cB - cbIn }, waist: { front: wF.length, back: wB.length } };
}

/* ------------------------------------------------------------ the knit bodice
   To the hip, front and back on the fold, no darts. The same widths front and back: the cloth stretches over the bust. */
const SLOPE_KNIT = G.unit([11.8, 4.4]);
function knitBodice(get, maybe, ease, rep, next, has) {
  const bust = get('bust'), waist = get('waist'), hip = get('hip'), bl = get('back_length'), sh = get('shoulder'), neck = get('neck'), ad = get('armhole_depth'), wth = get('waist_to_hip');
  const k = knitFactor(ease, rep), Bq = (bust * k) / 4, Wq = (waist * k) / 4, Hq = (hip * k) / 4, hem = bl + wth;
  if (bl - ad < 8) fail(`The underarm is ${f1(bl - ad)} cm above the waist (back length ${bl}, armhole depth ${ad}). Check the two.`);
  rep.say('authored', 'Length', 'full: nothing is taken off the length', 'A knit is made smaller across only. The front is as long as the back; the cloth stretches over the bust.', { unit: '' });
  rep.say('solved', 'Bust, each quarter', Bq, `${bust} × ${f2(k)} / 4`); rep.say('solved', 'Waist, each quarter', Wq, `${waist} × ${f2(k)} / 4`); rep.say('solved', 'Hip, each quarter', Hq, `${hip} × ${f2(k)} / 4`);
  const nw = neck / 6 + 1.2, tip = G.add([nw, 0], G.mul(SLOPE_KNIT, sh)), n1 = next();
  rep.say('authored', 'Neck', `${f2(nw)} wide; ${f2(nw + 1)} deep in front, 2 deep at the back`, 'A sixth of the neck girth plus 1.2 cm across. A plain round neck: the design changes it.', { unit: '' });
  rep.say('authored', 'Shoulder slope', '20.4°', 'The same front and back, so the seam lies on top of the shoulder.', { unit: '' });
  const side = [[Bq - 0.5, ad + 0.38 * (bl - ad)], [Wq, bl - 0.33 * (bl - ad)], [Wq, bl], [Wq, bl + 0.35 * wth], [Hq, hem - 0.45 * wth]];
  const half = (name, o) => {
    const D = ad - tip[1], pc = {
      name, fabric: 'main', cut: 1, fold: o.fold, sa: 1.5,
      points: { [o.neck]: [0, o.depth], neck_point: r3([nw, 0]), shoulder_tip: r3(tip), underarm: r3([Bq, ad]), side_hem: r3([Hq, hem]), [o.hem]: [0, hem] },
      edges: [
        { id: 'neck', from: o.neck, to: 'neck_point', curve: o.curve.map(r3), sa: 1 }, { id: 'shoulder', from: 'neck_point', to: 'shoulder_tip' },
        { id: 'armhole', from: 'shoulder_tip', to: 'underarm', curve: [r3([tip[0] - o.in, tip[1] + 0.4 * D]), r3([Bq - o.under, ad])], sa: 1 },
        { id: 'side', from: 'underarm', to: 'side_hem', curve: side.map(r3) },
        { id: 'hem', from: 'side_hem', to: o.hem, sa: 2 }, { id: o.fold, from: o.hem, to: o.neck },
      ],
      grain: [[4, hem - 14], [4, 20]],
    };
    const L = M.edgeLength(pc, pc.edges[3]); pc.edges[3].notches = [{ id: n1, at: M.round(L / 2, 2) }]; return pc;
  };
  const front = half('Front', { neck: 'cf_neck', depth: M.round(nw + 1, 3), fold: 'centre_front', hem: 'cf_hem', curve: [[0.6 * nw, nw + 1], [nw - 0.2, 0.575 * (nw + 1)]], in: 2.4, under: 3.8 });
  const back = half('Back', { neck: 'cb_neck', depth: 2, fold: 'centre_back', hem: 'cb_hem', curve: [[0.57 * nw, 2], [0.91 * nw, 1.2]], in: 1.8, under: 3.2 });
  const pattern = {
    format: 'draper', version: 1, name: 'Bodice block, knit', units: 'cm', notes: `Close-fitting knit block to the hip, drafted from measurements: ${f1((k - 1) * 100)} % across, full length. No darts.`, measurements: {},
    pieces: { front, back },
    seams: [{ id: 'shoulder', a: [run('back', 'shoulder', 'neck_point')], b: [run('front', 'shoulder', 'neck_point')] }, { id: 'side', a: [run('back', 'side', 'underarm')], b: [run('front', 'side', 'underarm')], notches: [[n1, n1]] }],
    finishes: [
      { id: 'neckline', method: 'turn under and zigzag, or leave raw', runs: [run('front', 'neck', 'cf_neck'), run('back', 'neck', 'neck_point')] },
      { id: 'armhole', method: 'turn under and zigzag', runs: [run('front', 'armhole', 'underarm'), run('back', 'armhole', 'shoulder_tip')] },
      { id: 'hem', method: 'twin needle or zigzag', runs: [run('front', 'hem', 'cf_hem'), run('back', 'hem', 'side_hem')] },
    ],
  };
  const y = ad + 0.6 * (bl - ad), neckLen = 2 * (M.edgeLength(front, front.edges[0]) + M.edgeLength(back, back.edges[0]));
  rep.say('solved', 'Side seam', M.edgeLength(front, front.edges[3]), 'Front and back are one length.');
  rep.say('solved', 'Armhole', M.edgeLength(front, front.edges[2]) + M.edgeLength(back, back.edges[2]), `Front ${f1(M.edgeLength(front, front.edges[2]))}, back ${f1(M.edgeLength(back, back.edges[2]))}.`);
  if (has('head')) { const head = get('head'), need = (head / neckLen - 1) * 100; rep.say('solved', 'Neck opening', neckLen, need > 0 ? `Pull-on: it has to stretch ${f1(need)} % to pass the head (${head} cm). Check that against the fabric card; a wider neck in the design needs less.` : `Pull-on: it passes the head (${head} cm) without stretching.`, need > 0 ? { flag: true } : {}); }
  else rep.say('solved', 'Neck opening', neckLen, 'Pull-on. The head was not measured, so it is not checked that the neck passes it.', { flag: true });
  return { pattern, lines: { front: y, back: y }, align: { knit: k } };
}

/* ------------------------------------------------------------ the skirt
   Waist at y = 0 on the centre line, hip level at waist-to-hip, hem at the skirt length. Front on the fold. A woven back has a
   centre back seam, for the opening; a knit back is on the fold. `align` is where the bodice darts meet the waist, when there is a bodice. */
function skirt(get, maybe, ease, rep, next, fabric, align, bodiceWaist) {
  const waist = get('waist'), hip = get('hip'), wth = get('waist_to_hip'), knit = fabric === 'knit';
  const L = maybe('skirt_length', 60, null); if (L < wth + 5) fail(`The skirt is ${L} cm long and the hip is ${wth} cm below the waist: the hem has to be at least 5 cm below the hip.`);
  let Hq, Wq, eh = 0, ew = 0, kf = 1;
  if (knit) { kf = (align && align.knit) || knitFactor(ease, rep); Hq = (hip * kf) / 4; Wq = (waist * kf) / 4; }
  else {
    eh = wovenEase(ease, 'hip', 'hip', 0, 30); ew = wovenEase(ease, 'waist', 'waist', 0, 30); Hq = (hip + eh) / 4; Wq = (waist + ew) / 4;
    rep.say('authored', 'Hip ease', eh, 'Given. Added to the hip all round.'); if (!bodiceWaist) rep.say('authored', 'Waist ease', ew, 'Given. Added to the waist all round.');
  }
  const SHIFT = knit ? 0 : 0.5, RISE = 1, H = wth + RISE, q = Hq - Wq, DARTS = !knit && q >= 1;
  rep.say('solved', 'Skirt hip, each quarter', Hq, knit ? `${hip} × ${f2(kf)} / 4` : `(${hip} + ${eh}) / 4`);
  rep.say('authored', 'Skirt waist rise at the side', RISE, 'The waist line runs up to the side seam, so that it lies level on the body over the curve of the hip.');
  if (!knit) rep.say('authored', 'Skirt waist: front and back', `front a quarter + ${SHIFT}, back a quarter − ${SHIFT}`, 'The same split as the bodice, so the side seams meet at the waist. The hip is split evenly, which makes the back dart the wider.', { unit: '' });
  if (q < -3) fail(`The waist (${waist}) is larger than the hip (${hip}) by more than this draft shapes. Draft it from the waist and take the hip as it comes.`);
  /* the side seam: out from the waist to the hip in one curve that arrives straight down, then straight to the hem */
  const sideOf = (s) => { const p0 = [Hq - s, -RISE]; return cubic(p0, [p0[0] + 0.5 * s, -RISE + 0.33 * H], [Hq, wth - 0.4 * H], [Hq, wth]); };
  const waistOf = (s, c, d) => {
    const sc = sideOf(s), T = G.unit(G.sub(sc[1], sc[0])), inward = [-T[1], T[0]], endX = d > 0 ? c + d / 2 : 0, spanW = sc[0][0] - endX;
    const curve = cubic([endX, 0], [endX + 0.3 * spanW, 0], G.add(sc[0], G.mul(inward, 0.3 * spanW)), sc[0]);
    return { curve, length: lengthOf(curve) + (d > 0 ? c - d / 2 : 0) };
  };
  const tF = Wq + SHIFT, tB = Wq - SHIFT;
  let cF = 0, cB = 0;
  if (q >= 1 && !knit) { cF = align ? align.front : maybe('bust_span', tF, 'as half the front waist, since the bust span was not measured: the dart sits at the middle of the front waist') / 2; cB = align ? align.back : 0.5 * tB; }
  let s, dF = 0, dB = 0, raised = null;
  if (DARTS) {
    s = Math.min(0.4 * q, 4);
    const capOf = (sv) => Math.min(0.24 * Hq, 5), fit = (c, sv, d) => Math.max(d / 2 + 1, Math.min(c, Hq - sv - d / 2 - 2));   // a dart stays 1 cm clear of the centre and 2 cm clear of the side
    const solve = (sv) => { const one = (c, t) => { let d = 0, cc = c; for (let i = 0; i < 4; i++) { cc = fit(c, sv, d); const c2 = cc; d = waistOf(sv, c2, 0).length <= t ? 0 : root((x) => waistOf(sv, c2, x).length - t, 0, 2 * c2 - 0.2); } return { d, c: fit(c, sv, d) }; }; return { F: one(cF, tF), B: one(cB, tB) }; };
    const over = (sv) => { const r = solve(sv); return Math.max(r.F.d, r.B.d) - capOf(sv); };
    if (over(s) > 0) { const s2 = root(over, s, q + 1.5); raised = [s, s2]; s = s2; }
    const r = solve(s); dF = r.F.d; dB = r.B.d; cF = r.F.c; cB = r.B.c;
  } else s = root((sv) => waistOf(sv, 0, 0).length - Wq, q + 3, q - 3);
  if (!knit) rep.say('authored', 'Where the skirt waist shaping goes', DARTS ? '40 % in each side seam (4 cm at most), the rest in one dart on each piece (5 cm at most, and under 24 % of the piece)' : 'all in the side seams', DARTS ? 'More than a dart can take goes to the side seam.' : 'Hip and waist differ by under 1 cm a quarter.', { unit: '' });
  rep.say('solved', 'Skirt: taken out at each side seam', s, raised ? `Raised from ${f2(raised[0])} cm, so that no dart passes its limit. The side seam is strongly curved: two darts on each piece would be better (open-dart).` : `Of ${f2(q)} cm to take out on each quarter.`, raised ? { flag: true } : {});
  const lenF = 0.5 * wth, lenB = 0.7 * wth;
  if (DARTS) { rep.say('authored', 'Skirt dart lengths', `${f1(lenF)} front, ${f1(lenB)} back`, 'Half of the waist-to-hip length in front, where the stomach is high; seven tenths at the back, where the seat is lower.', { unit: '' }); rep.say('solved', 'Skirt front dart', dF, `Wide at the waist, ${f1((dF / Hq) * 100)} % of the piece.`); rep.say('solved', 'Skirt back dart', dB, `Wide at the waist, ${f1((dB / Hq) * 100)} % of the piece.`); }
  const sc = sideOf(s), hipAt = lengthOf(sc), n1 = next(), hemSa = knit ? 2 : 2.5;
  const piece = (o) => {
    const w = waistOf(s, o.c, o.d), dart = o.d > 0, pts = { [o.waist]: [0, 0], side_waist: r3(sc[0]), side_hem: r3([Hq, L]), [o.hem]: [0, L] }, edges = [];
    if (dart) { pts.dart_centre = r3([o.c - o.d / 2, 0]); pts.dart_side = r3([o.c + o.d / 2, 0]); pts.dart_point = r3([o.c, o.len]); edges.push({ id: 'waist_centre', from: o.waist, to: 'dart_centre' }, { id: 'waist_mouth', from: 'dart_centre', to: 'dart_side' }, { id: 'waist_side', from: 'dart_side', to: 'side_waist', curve: [r3(w.curve[1]), r3(w.curve[2])] }); }
    else edges.push({ id: 'waist', from: o.waist, to: 'side_waist', curve: [r3(w.curve[1]), r3(w.curve[2])] });
    edges.push({ id: 'side', from: 'side_waist', to: 'side_hem', curve: [sc[1], sc[2], sc[3], [Hq, wth + (L - wth) / 3], [Hq, wth + (2 * (L - wth)) / 3]].map(r3), notches: [{ id: n1, at: M.round(hipAt, 2) }] }, { id: 'hem', from: 'side_hem', to: o.hem, sa: hemSa }, { id: o.centre, from: o.hem, to: o.waist });
    return { pc: { name: o.name, fabric: 'main', cut: o.fold ? 1 : 2, ...(o.fold ? { fold: o.centre } : { mirror: true }), sa: 1.5, points: pts, edges, ...(dart ? { darts: [{ id: 'waist_dart', edge: 'waist_mouth', apex: 'dart_point' }] } : {}), grain: [r3([3, L - 8]), r3([3, wth])] }, w };
  };
  const f = piece({ name: 'Skirt front', fold: true, waist: 'cf_waist', hem: 'cf_hem', centre: 'centre_front', c: cF, d: dF, len: lenF }), b = piece({ name: 'Skirt back', fold: knit, waist: 'cb_waist', hem: 'cb_hem', centre: 'centre_back', c: cB, d: dB, len: lenB });
  const wr = (d) => (d > 0 ? ['waist_centre', 'waist_side'] : ['waist']);
  const seams = [{ id: 'skirt_side', name: 'Skirt side', a: [run('skirt_front', 'side', 'side_waist')], b: [run('skirt_back', 'side', 'side_waist')], notches: [[n1, n1]] }];
  if (!knit) seams.push({ id: 'skirt_centre_back', name: 'Skirt centre back', a: [run('skirt_back', 'centre_back', 'cb_waist')], b: 'mirror', note: `The waist is smaller than the hip, so a woven skirt needs an opening. Leave this seam open for ${f1(wth - 2)} cm below the waist and close it with hooks and eyes.` });
  const finishes = [
    { id: 'skirt_waist', method: knit ? 'elastic in a turned casing, sewn with a zigzag' : 'face or bind, or join a bodice', runs: [run('skirt_front', wr(dF), 'cf_waist'), run('skirt_back', wr(dB).reverse(), 'side_waist')] },
    { id: 'skirt_hem', method: knit ? 'twin needle or zigzag' : 'turn up and stitch', runs: [run('skirt_front', 'hem', 'cf_hem'), run('skirt_back', 'hem', 'side_hem')] },
  ];
  const total = 2 * (f.w.length + b.w.length);
  rep.say('solved', 'Skirt waist, finished', total, knit ? `${waist} × ${f2(kf)}.` : `Body ${waist} + ease ${ew}.${bodiceWaist ? ` The bodice waist is ${f2(bodiceWaist)}.` : ''}`);
  rep.say('solved', 'Skirt side seam', M.edgeLength(f.pc, f.pc.edges.find((e) => e.id === 'side')), `Front and back are one length. Match point ${n1} is at the hip level.`);
  if (knit) { const need = (hip / total - 1) * 100; rep.say('solved', 'Skirt opening', 'none: pull-on', need > 0 ? `The waist has to stretch ${f1(need)} % to pass the hip (${hip} cm). Check that against the fabric card.` : 'The waist passes the hip without stretching.', { unit: '', flag: need > 0 }); }
  else rep.say('solved', 'Skirt opening', 'centre back, hooks and eyes', `The waist edge is ${f1(total)} cm and the hip ${hip}: it cannot be pulled on.`, { unit: '' });
  return { pieces: { skirt_front: f.pc, skirt_back: b.pc }, seams, finishes, line: wth + 0.4 * (L - wth) };
}

/* ------------------------------------------------------------ the sleeve
   Drafted to the two armholes of the bodice by the `sleeve` operation (draper/make.js), so the cap is the armholes plus the ease. */
function addSleeve(pattern, get, ease, rep, fabric) {
  const arm = get('arm_length'), wr = get('wrist'), ua = get('upper_arm'), knit = fabric === 'knit';
  const capEase = num(ease.cap) == null ? (knit ? 0 : 2) : num(ease.cap), wristEase = num(ease.wrist) == null ? (knit ? 2 : 8) : num(ease.wrist), armEase = num(ease.upper_arm) == null ? (knit ? 0 : 5) : num(ease.upper_arm);
  rep.say('authored', 'Cap ease', capEase, knit ? 'A knit sleeve is sewn in flat, without ease.' : 'The cap is this much longer than the armhole and is eased in over the crown. A choice: 1.5 to 3 cm is usual for a woven.');
  rep.say('authored', 'Wrist ease', wristEase, knit ? 'The edge stretches over the hand.' : 'No wrist opening is drafted, so the edge has to pass the hand. Measure round the knuckles with the thumb tucked in and compare.');
  rep.say('authored', 'Upper arm ease wanted', armEase, knit ? 'A knit sleeve may be as wide as the arm, or narrower.' : 'What a close woven sleeve needs to bend the arm. It is checked, not drafted to.');
  const done = K.sleeve(pattern, { piece: 'sleeve', name: 'Sleeve', front: { piece: 'front', edge: 'armhole' }, back: { piece: 'back', edge: 'armhole' }, length: arm, wrist: wr + wristEase, ease: capEase, ...(num(ease.cap_height) == null ? {} : { height: num(ease.cap_height) }) });
  const p = done.pattern, s = p.pieces.sleeve, len = (pc, id) => M.edgeLength(p.pieces[pc], M.edgeOf(p.pieces[pc], id)), hole = len('front', 'armhole') + len('back', 'armhole'), cap = len('sleeve', 'cap_front') + len('sleeve', 'cap_back');
  M.edgeOf(s, 'wrist').sa = knit ? 2 : 2.5;                                 // the wrist is a hem
  p.finishes.push({ id: 'wrist', method: knit ? 'twin needle or zigzag' : 'turn up and stitch', runs: [run('sleeve', 'wrist', 'front_wrist')] });
  rep.say('authored', 'Cap height', done.report.capHeight, num(ease.cap_height) == null ? 'A third of the armhole. A higher cap gives a narrower sleeve that hangs cleaner; a lower one a wider sleeve that lifts more easily.' : 'Given.');
  rep.say('solved', 'Sleeve cap', cap, `The armhole is ${f2(hole)}: the cap is ${f2(cap - hole)} cm longer, the ease asked for.`);
  const want = knit ? ua + armEase : ua + armEase, got = done.report.upperArm, diff = got - want;
  rep.say('solved', 'Sleeve width at the upper arm', got, `The arm measures ${ua}; with ${armEase} cm ease that is ${f1(want)}. The sleeve is ${f1(Math.abs(diff))} cm ${diff >= 0 ? 'wider' : 'narrower'} than that.${diff < -0.5 ? (knit ? ` It has to stretch ${f1((ua / got - 1) * 100)} % round the arm.` : ' Lower the cap or deepen the armhole to widen it; the cap was not changed.') : ''}`, diff < -0.5 ? { flag: true } : {});
  rep.say('solved', 'Sleeve wrist edge', wr + wristEase, `Wrist ${wr} + ${wristEase}.`);
  return p;
}

/* ------------------------------------------------------------ putting it together */
/* Lay the pieces out in rows, with room for the allowances between them. */
function arrange(p, rows) {
  let y = 0; const GAP = 7;
  for (const row of rows) {
    let x = 0, deep = 0;
    for (const id of row) { const pc = p.pieces[id]; if (!pc) continue; const b = G.bounds(M.outlinePoly(pc, 0.1)); pc.place = [M.round(x - b.x0, 1), M.round(y - b.y0, 1)]; x += b.w + GAP; deep = Math.max(deep, b.h); }
    if (deep) y += deep + GAP;
  }
}
/* draftBlock({ kind, fabric, measurements: { units: 'cm', values }, ease, options }) → { pattern, report }
   ease, woven: { bust, waist, hip } are required where the block has them. Optional: shoulder, cap, wrist, upper_arm, cap_height.
   ease, knit: { across } in percent (−10 when left out). options: { skirt: false } leaves the skirt out of a set. */
export function draftBlock({ kind, fabric, measurements, ease = {}, options = {} } = {}) {
  if (!KINDS.includes(kind)) fail(`kind is one of: ${KINDS.join(', ')}.`);
  if (!FABRICS.includes(fabric)) fail('Say whether the block is for a woven or a knit.');
  const rep = Report(), { get, has, maybe, used } = reader(measurements, rep), next = counter(), parts = PARTS[kind].filter((k) => !(kind === 'set' && k === 'skirt' && options.skirt === false));
  /* every missing measurement is named at once, before anything is drafted */
  { const miss = needed(kind, fabric).filter((id) => !has(id) && !(kind === 'set' && options.skirt === false && !['bodice', 'sleeve'].some((k) => BY_ID[id].needs.includes(`${k}:${fabric}`)))); if (miss.length) fail(`Missing for this block: ${miss.map((id) => BY_ID[id].label.toLowerCase()).join(', ')}.`); }
  let pattern = null, lines = {}, bodice = null;
  if (parts.includes('bodice')) { bodice = fabric === 'woven' ? wovenBodice(get, maybe, ease, rep, next) : knitBodice(get, maybe, ease, rep, next, has); pattern = bodice.pattern; lines = { ...bodice.lines }; }
  if (parts.includes('sleeve')) { pattern = addSleeve(pattern, get, ease, rep, fabric); next.past(pattern); }   // the sleeve took the next three numbers
  if (parts.includes('skirt')) {
    const sk = skirt(get, maybe, ease, rep, next, fabric, bodice && bodice.align, bodice && bodice.waist ? 2 * (bodice.waist.front + bodice.waist.back) : 0);
    if (!pattern) pattern = { format: 'draper', version: 1, name: '', units: 'cm', notes: '', measurements: {}, pieces: {}, seams: [], finishes: [] };
    Object.assign(pattern.pieces, sk.pieces); pattern.seams.push(...sk.seams); pattern.finishes.push(...sk.finishes); lines.skirt_front = sk.line; lines.skirt_back = sk.line;
  }
  for (const [piece, y] of Object.entries(lines)) pattern = K.lengthenLine(pattern, { piece, line: [[-200, y], [400, y]] }).pattern;
  const names = { bodice: 'Bodice block', skirt: 'Skirt block', sleeve: 'Bodice and sleeve block', set: parts.includes('skirt') ? 'Bodice, sleeve and skirt blocks' : 'Bodice and sleeve block' };
  pattern.name = `${names[kind]}, ${fabric}`;
  pattern.notes = `Drafted from measurements. ${fabric === 'woven' ? `Woven: ease ${['bust', 'waist', 'hip'].filter((k) => num(ease[k]) != null && (k !== 'hip' || parts.includes('skirt')) && (k !== 'bust' || parts.includes('bodice'))).map((k) => `${k} ${num(ease[k])} cm`).join(', ')}.` : `Knit: ${num(ease.across) == null ? -10 : num(ease.across)} % across, full length.`}${rep.assumed.length ? ` Assumed, not measured: ${rep.assumed.map((a) => a.what.toLowerCase()).join(', ')}.` : ''}`;
  pattern.measurements = used();
  arrange(pattern, [['front', 'back', 'sleeve'], ['skirt_front', 'skirt_back']]);
  /* what comes out has to be a clean pattern whose seams walk; anything else is a fault here, said plainly */
  const v = M.validate(pattern), bad = walkAll(pattern).filter((w) => !w.ok);
  if (v.errors.length) fail(`The draft came out broken: ${v.errors[0]}`);
  for (const w of v.warnings) rep.say('solved', 'To look at', w, '', { unit: '', flag: true });
  for (const w of bad) rep.say('solved', `Seam ${M.label(w.id)}`, w.problems.join(' '), '', { unit: '', flag: true });
  delete rep.say;
  return { pattern, report: rep };
}
/* The report as plain lines, for a page or a note. */
export function reportLines(report) {
  const line = (x) => `${x.flag ? '! ' : ''}${x.what}: ${typeof x.value === 'number' ? f2(x.value).replace(/\.?0+$/, '') : x.value}${x.unit && typeof x.value === 'number' ? ` ${x.unit}` : ''}${x.note ? `. ${x.note}` : ''}`;
  return { measured: report.measured.map(line), chosen: report.authored.map(line), worked: report.solved.map(line), assumed: report.assumed.map(line) };
}
