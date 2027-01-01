/* hand-choose.js — /hand's chooser (Phase B2 of the target hand) and the target
   hand spec (B3). Pure: no DOM, no storage. Read docs/hand-target-hand.md first.

   Eva picks what each letter SHOULD look like. This module measures each
   isolated form ("variant" in the code and in stored records; a NUMBERED form
   on the page) against her own system, sorts the letters cut out of her words
   to the form they show (wordsByForm), and ranks the forms; it
   never picks. Every drawing it hands back is her own ink: the reps as stored,
   their median (the catalogue's overlayOf), and that median regularised onto
   the system (put on the baseline, scaled, sheared to the system slant) — her
   strokes moved, never a rendering of anyone else's.

   THE SYSTEM is measured from her NATURAL writing (every attempt and every
   specimen except the variants), by the catalogue's definitions: the slant
   over stem letters (diagonals carry no stem) — LOWERCASE AND CAPITALS EACH
   THEIR OWN (Eva, Dec 19: "capitals get their own slant"; her capitals lean
   about 15.6° against her lowercase's 24.3°), the x-height as the letter top
   over a c e m n o r s u v w x z, the ascender and cap tops, the descender
   depth. Every height is read PER INSTANCE (the catalogue's instancesOf: a
   line of six a's is six letters) from WHERE THE LETTER SITS, not from the
   ruled line: the float above the line is shown beside the x-height (xhLine,
   float) and is never fitted or ranked on (Dec 19). */

import { standingOf, stemOf, marksOf, STEMLESS, READING, WHOLE, IN_USE } from './hand-stand.js';
import { heightsOf, slantOf, READERS, overlayOf, distinguishability, shapePoints, shapeDistance, resampleStep } from './hand-score.js';
import { recordsOf, instancesOf, median, silhouette, XH_LETTERS, ASC_LETTERS, DESC_LETTERS, DIAGONAL, evenlySpaced } from './hand-catalogue.js';
import { specimenUnits } from './hand-capture.js';
import { byForm, VARIANT_IDS, letterName, formNumber } from './hand-variants.js';
import { glyphUnit, trimJoins } from './hand-cut.js';
import { connecting, tailDir, circMean, END_LEN } from './hand-context.js';
import { LETTER_N } from './hand-coverage.js';
import { toTrueScale } from './hand-device.js';
import { isDroppedPick, joinDropped, DROPPED_WHY } from './hand-quarantine.js';
import { isSlotKey } from './hand-slots.js';

export const SPEC_FORMAT = 'em-hand-target';
export const SPEC_VERSION = 3;       // 2: a form is a number (`form: 1`), not a letter (`variant: 'A'`). 3: each letter has context `slots`
export const SLOPE_MIN = 6;          // reps needed before scatter's slope against speed is computed
export const CANDIDATE_CAP = 12;     // natural instances of another letter compared against, at most
export const PREFILTER_KEEP = 3;     // candidates taken to the full distinguishability test
export const RANK_WEIGHTS = [8, 4, 2, 1];   // fit, distinguishability, repeatability, join (economy breaks ties)
export const EXIT_LEN = END_LEN;     // x-heights of the last (first) CONNECTING stroke read as the exit (entry): never a dot or a crossbar
export const REVERSAL_DEG = 120;     // a turn past this …
export const REVERSAL_SPAN = 0.15;   // … within this many x-heights is a reversal
const SLANT_TOL_FLOOR = 1;           // degrees
const HEIGHT_TOL_FLOOR = 0.02;       // of the x-height

const isCap = (ch) => ch !== ch.toLowerCase();
const caseOf = (ch) => (isCap(ch) ? 'upper' : 'lower');
const mad = (xs) => { const m = median(xs); return m == null ? null : median(xs.map((x) => Math.abs(x - m))); };
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/* The class a letter's top is held to. */
export function classOf(ch) {
  if (isCap(ch)) return 'cap';
  if (ASC_LETTERS.includes(ch)) return 'asc';
  if (XH_LETTERS.includes(ch) || DESC_LETTERS.includes(ch) || ch === 'i') return 'xh';      // an i's body, its dot apart, is one stem of a u (j always was)
  return 'own';          // t: a short ascender — held to its own natural median
}

/* ONE SCALE (hand-device.js toTrueScale). Grouping by shape is free of size; a letter's height, width, fit and the
   drawings side by side are not. So every unit the chooser measures is brought to one scale first: a letter by `k`. */
export function onScale(unit, k = 1) {
  if (!unit || !k || k === 1) return unit;
  return { ...unit, strokes: unit.strokes.map((st) => ({ ...st, uv: st.uv.map(([u, v]) => [u * k, v * k]), len: st.len * k, size: st.size * k,
    bb: { x0: st.bb.x0 * k, y0: st.bb.y0 * k, x1: st.bb.x1 * k, y1: st.bb.y1 * k } })) };
}
/* The glyphs of her words, each with the k of the sheet it was written on. */
export function glyphsOnScale(glyphs, calibrations = {}) {
  const of = new Map();
  return glyphs.map((g) => { if (!of.has(g.sp)) of.set(g.sp, toTrueScale(g.sp, calibrations)); return { ...g, k: of.get(g.sp) }; });
}
export const unitOf = (g) => onScale(glyphUnit(g.sp, g.rec), g.k);
const bodyOf = (g) => g.rec.body * (g.k || 1);

/* ------------------------------------------------------------- the system */

/* records → { slant, capSlant, xh, asc, cap, desc, slantTol, capSlantTol, heightTol, own: Map ch → top, n: {…}, natural }
   `slant` is the lowercase stem letters' median, `capSlant` the capital stem
   letters'. With no capital stem letter written yet, capSlant falls back to
   the lowercase slant and `capSlantFallback` says so.
   `natural` is the per-letter instance lists (Map ch → [instance]) for the
   distinguishability candidates. */
export function systemOf(records) {
  const inst = instancesOf(records), k = new Map(records.map((r) => [r.id, r.toTrue || 1]));
  const by = new Map();
  for (const i of inst.natural.map((x) => ({ ...x, unit: onScale(x.unit, k.get(x.rec)) }))) { if (!by.has(i.ch)) by.set(i.ch, []); by.get(i.ch).push(i); }
  const perLetter = new Map();
  for (const [ch, list] of by) {
    const hs = list.map((i) => heightsOf(i.unit));
    const slants = list.map((i) => slantOf(i.unit)).filter((x) => x != null);
    perLetter.set(ch, { tops: hs.map((h) => h.top), depths: hs.map((h) => h.depth), slants,
      lineTops: hs.map((h) => (h.top != null ? h.bottom + h.top : null)), floats: hs.map((h) => (h.resting ? h.bottom : null)) });
  }
  const pool = (keep, k) => [...perLetter].filter(([ch]) => keep(ch)).flatMap(([, v]) => v[k]).filter((x) => x != null);
  const meds = (keep, k) => [...perLetter].filter(([ch]) => keep(ch)).map(([, v]) => median(v[k].filter((x) => x != null))).filter((x) => x != null);
  const stem = (ch) => !DIAGONAL.includes(ch) && !isCap(ch);
  const capStem = (ch) => !DIAGONAL.includes(ch) && isCap(ch);
  const xhL = (ch) => XH_LETTERS.includes(ch);
  const sys = {
    slant: median(pool(stem, 'slants')), capSlant: median(pool(capStem, 'slants')), xh: median(pool(xhL, 'tops')),
    asc: median(pool((ch) => ASC_LETTERS.includes(ch), 'tops')),
    cap: median(pool(isCap, 'tops')),
    desc: median(pool((ch) => DESC_LETTERS.includes(ch), 'depths')),
    n: { slant: pool(stem, 'slants').length, capSlant: pool(capStem, 'slants').length, xh: pool(xhL, 'tops').length, asc: pool((ch) => ASC_LETTERS.includes(ch), 'tops').length,
      cap: pool(isCap, 'tops').length, desc: pool((ch) => DESC_LETTERS.includes(ch), 'depths').length },
    // shown beside the x-height, never fitted or ranked on (Dec 19): the same tops read from the ruled
    // line, and how far the x-height letters sit above it
    xhLine: median(pool(xhL, 'lineTops')), float: median(pool(xhL, 'floats')),
    own: new Map([...perLetter].map(([ch, v]) => [ch, median(v.tops.filter((x) => x != null))])),
    natural: by,
    slantRead: WHOLE,                  // how `slant` and `capSlant` were measured (hand-stand.js): slantOf, above. hand-slant.js has them by the stem
    instances: inst.natural.length,
  };
  // tolerances: her own letter-to-letter spread (MAD of per-letter medians), floored
  const sm = mad(meds(stem, 'slants'));
  const hm = mad(meds(xhL, 'tops'));
  sys.slantTol = Math.max(SLANT_TOL_FLOOR, sm || 0);
  sys.capSlantFallback = sys.capSlant == null;
  if (sys.capSlantFallback) sys.capSlant = sys.slant;
  const cm = mad(meds(capStem, 'slants'));
  sys.capSlantTol = sys.capSlantFallback ? sys.slantTol : Math.max(SLANT_TOL_FLOOR, cm || 0);
  sys.heightTol = Math.max(HEIGHT_TOL_FLOOR, sys.xh && hm ? hm / sys.xh : 0);   // a fraction of the target top
  return sys;
}
/* The top a letter is held to, or null when the system cannot say. */
export function targetTop(ch, sys) {
  const c = classOf(ch);
  return c === 'cap' ? sys.cap : c === 'asc' ? sys.asc : c === 'xh' ? sys.xh : sys.own ? sys.own.get(ch) ?? sys.xh : null;
}

/* The slant a letter is held to, and the spread a fit counts it in: a capital
   the capitals' own, a lowercase letter the lowercase's. */
export function slantTarget(ch, sys) {
  return isCap(ch) ? { slant: sys.capSlant, tol: sys.capSlantTol } : { slant: sys.slant, tol: sys.slantTol };
}

/* ------------------------------------------------------- one variant measured */

const plen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
/* Reversals in one polyline: places the pen turns more than REVERSAL_DEG within REVERSAL_SPAN. */
export function reversalsOf(uv) {
  const step = REVERSAL_SPAN / 3;
  const p = resampleStep(uv, step);
  let n = 0, last = -Infinity;
  for (let i = 3; i + 3 < p.length; i++) {
    const a = [p[i][0] - p[i - 3][0], p[i][1] - p[i - 3][1]], b = [p[i + 3][0] - p[i][0], p[i + 3][1] - p[i][1]];
    const na = Math.hypot(...a), nb = Math.hypot(...b);
    if (!na || !nb) continue;
    const turn = deg(Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (na * nb)))));
    if (turn > REVERSAL_DEG) { if (i - last > 3) n++; last = i; }
  }
  return n;
}
function lsSlope(x, y) {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (x[i] - mx) ** 2; sxy += (x[i] - mx) * (y[i] - my); }
  return sxx > 0 ? sxy / sxx : null;
}

/* units (the variant's reps, hand-score units) → its measurements. */
export function measureVariant(ch, units, sys) {
  const n = units.length;
  // read by hand-stand.js: these letters are mostly cut from words, and a lean is the stem's
  const ink = units.map((u) => u.strokes.map((s) => s.uv)), at = ink.map((st) => standingOf(st, ch));
  const hs = units.map((u, i) => ({ ...heightsOf(u), bottom: at[i].foot }));
  const top = median(at.map((h) => h.height));
  const depth = median(at.map((h) => h.low));
  const slant = median(ink.map((st) => stemOf(st, ch)).filter(Boolean).map((x) => x.lean));
  const tgt = targetTop(ch, sys);
  const lowConfidence = DIAGONAL.includes(ch);
  const st = slantTarget(ch, sys);
  const out = { ch, n, top, depth, slant, foot: 0, target: tgt, targetSlant: st.slant, cls: classOf(ch), lowConfidence };      // the overlay's drawings stand on 0
  out.heightRatio = top != null && tgt ? top / tgt : null;
  out.slantDev = slant != null && st.slant != null ? slant - st.slant : null;
  out.depthRatio = DESC_LETTERS.includes(ch) && depth != null && sys.desc ? depth / sys.desc : null;
  // the fit: in units of her own letter-to-letter spread; a diagonal's slant is left out
  const hTerm = out.heightRatio != null ? (out.heightRatio - 1) / sys.heightTol : null;
  const sTerm = !lowConfidence && out.slantDev != null ? out.slantDev / st.tol : null;
  const terms = [hTerm, sTerm].filter((x) => x != null);
  out.fit = terms.length ? Math.sqrt(terms.reduce((a, t) => a + t * t, 0)) : null;
  out.fitTerms = { height: hTerm, slant: sTerm };
  // construction and the overlay
  const cr = READERS.construction({ units, hs, notes: null });
  out.strokes = cr.data.modalCount;
  out.overlay = overlayOf(units, cr.data, hs);
  // repeatability
  if (n >= 2) {
    const sh = READERS.shape({ units, drill: { kind: 'letter', text: ch } });
    out.scatter = sh.metric.value;
    out.dev = sh.data.dist.map((row) => row.reduce((a, b) => a + b, 0) / (n - 1));
    out.medoid = sh.data.medoid;
  } else { out.scatter = null; out.dev = []; out.medoid = 0; }
  out.speeds = units.map((u) => {
    const ms = u.strokes.reduce((s, st) => s + Math.max(0, st.t1 - st.t0), 0);
    const len = u.strokes.reduce((s, st) => s + st.len, 0);
    return ms > 0 ? len / (ms / 1000) : null;
  });
  const ok = out.speeds.map((s, i) => (s != null && out.dev[i] != null ? i : -1)).filter((i) => i >= 0);
  out.slope = n >= SLOPE_MIN && ok.length >= SLOPE_MIN ? lsSlope(ok.map((i) => out.speeds[i]), ok.map((i) => out.dev[i])) : null;
  out.slopeN = ok.length;
  out.speed = median(out.speeds.filter((x) => x != null));
  // economy
  const lifts = units.map((u) => u.strokes.length - 1);
  out.lifts = median(lifts);
  out.reversals = median(units.map((u) => u.strokes.reduce((s, st) => s + reversalsOf(st.uv), 0)));
  out.economy = out.lifts + out.reversals;
  // exit and entry
  const exits = [], entries = [], exitH = [];
  units.forEach((u, i) => {
    const order = connecting(u, ch), last = order[order.length - 1], first = order[0];
    const ex = tailDir(last.uv, EXIT_LEN);
    if (ex) { exits.push(ex.dir); exitH.push(ex.end[1] - hs[i].bottom); }
    const en = tailDir([...first.uv].reverse(), EXIT_LEN);
    if (en) entries.push((en.dir + 180) % 360);
  });
  out.exitDir = circMean(exits);
  out.exitHeight = median(exitH);
  out.entryDir = circMean(entries);
  out.join = out.exitDir != null ? Math.cos(rad(out.exitDir)) : null;
  out.reg = regularise(out, sys);
  return out;
}

/* The variant's median strokes regularised onto the system: put down on the
   baseline where the letter stands (`foot`), scaled so that its top is the
   target top, then sheared so its stem's slant is the system's (a capital's:
   the capitals' slant). The scale changes the slant too (a stroke u = v tan s
   scaled to v' = k v leans at tan s / k), so the shear is computed AFTER it:
   u' = u + v' (tan s_sys − tan s_var / k). A diagonal letter is not sheared
   (its slant is unreliable: Dec 18), nor is a letter with no stem (Eva, Jan 1:
   "leave S, Q, O, C, G at the lean I wrote them"; hand-stand.js stemOf). Such
   a letter is made taller or shorter in BOTH directions alike: stretched
   upwards only, it would lean less than she wrote it. Her median, moved.

   Before Jan 1, 2027 the letter was scaled about the RULED line and not put
   down on it, so one written above the line came out as much too high as it
   had floated, times the scale. THE DOT of an i or j is not ink to be
   stretched: it keeps its own shape and the gap she left under it. Stretched
   with its stem, a dot went to 3.08 x-heights on an i and 2.23 on a j.

   THE SLANTS TURNED TO (sys.slant, sys.capSlant) ARE WRONG AND KNOWN TO BE (Eva,
   Jan 1): they are read from whole letters, bowls and all, where a letter's own
   lean is its stem's. hand-slant.js has them from stems; not applied until she
   has seen what it does (docs/hand-slant-target-plan.md). */
export function regularise(m, sys) {
  const base = m.overlay && m.overlay.median;
  if (!base) return null;
  const to = slantTarget(m.ch, sys).slant, shear = !m.lowConfidence && m.slant != null && to != null;
  return { ...drawnTo(base, m.ch, { foot: m.foot || 0, top: m.top, target: m.target, slant: shear ? m.slant : null, to }), targetTop: m.target, targetSlant: shear ? to : null };
}
/* One drawing put on the system: { strokes, scaleY, shearDeg, sheared }. `slant` null: not turned. */
export function drawnTo(strokes, ch, { foot, top, target, slant, to }) {
  const scaleY = top && target ? target / top : 1, sheared = slant != null, k = sheared ? Math.tan(rad(to)) - Math.tan(rad(slant)) / scaleY : 0;
  const wide = STEMLESS.includes(ch) ? scaleY : 1, left = Math.min(...strokes.flat().map((p) => p[0])), at = (u) => left + (u - left) * wide;
  const marks = 'ij'.includes(ch) ? marksOf(strokes, ch) : [];
  return {
    strokes: strokes.map((st, i) => {
      const mid = marks[i] ? st.reduce((a, p) => a + p[1], 0) / st.length : 0, lift = (v) => (v - foot - (top || 0)) + (top || 0) * scaleY;
      return st.map(([u, v]) => (marks[i] ? [u + lift(mid) * k, lift(v)] : [at(u) + (v - foot) * scaleY * k, (v - foot) * scaleY]));
    }),
    scaleY, shearDeg: sheared ? to - slant : 0, sheared,
  };
}
/* A CHOICE READ AGAIN (Eva, Jan 1, 2027), from the ink it holds as she wrote it: the letter, the example, its ink and its
   date are not touched; only how tall it is drawn, how far it is turned and what was measured. The same entry comes back
   when there is nothing to do: it was read this way already, or it is a group's average and holds no ink. */
export function readAgain(e, sys) {
  if (!e || e.main || !e.ink || !e.params || e.params.reading === READING || !sys || sys.xh == null) return e;
  const ch = e.letter, at = standingOf(e.ink, ch), stem = stemOf(e.ink, ch), lowConfidence = DIAGONAL.includes(ch);
  const target = targetTop(ch, sys) ?? e.params.targetTop, to = slantTarget(ch, sys).slant, shear = !lowConfidence && !!stem && to != null;
  const r = drawnTo(e.ink, ch, { foot: at.foot, top: at.height, target, slant: shear ? stem.lean : null, to });
  return { ...e, params: { ...e.params, reading: READING, targetTop: r3(target), targetSlant: shear ? r3(to) : null, scaleY: r3(r.scaleY), shearDeg: r3(r.shearDeg), sheared: r.sheared,
    measured: { foot: r3(at.foot), top: r3(at.height), slant: stem ? r3(stem.lean) : null, depth: r3(at.low), slantLowConfidence: lowConfidence } }, median: r.strokes.map((st) => st.map(([u, v]) => [r3(u), r3(v)])) };
}
/* All of them: { picks, slots, n }, n how many changed; the same objects when none did. */
export function readPicksAgain(picks, slots, sys) {
  let n = 0;
  const one = (e) => { const x = readAgain(e, sys); if (x !== e) n++; return x; }, each = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, e]) => [k, one(e)]));
  const p = each(picks), s = Object.fromEntries(Object.entries(slots || {}).map(([ch, m]) => [ch, each(m)]));
  return n ? { picks: p, slots: s, n } : { picks, slots, n };
}

/* A hand-score unit built from polylines (x-height units, v up): what the
   readers need, so a regularised median can be measured back. */
export function unitFrom(polys) {
  return { row: 0, strokes: polys.map((uv, index) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [u, v] of uv) { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    return { index, row: 0, uv, bb: { x0, y0, x1, y1 }, len: plen(uv), size: Math.max(x1 - x0, y1 - y0), t0: index * 100, t1: index * 100 + 50 };
  }) };
}

/* ------------------------------------------------------ distinguishability */

/* Candidates a variant of `ch` is compared against: every other letter of the
   same case — its variants (each separately) and its natural instances (at
   most CANDIDATE_CAP, evenly spaced) — plus the multi-letter confusables from
   the pairs specimens (rn against m, cl against d, vv against w).
   variantUnits: Map ch → Map v → units. pairUnits: Map text → units. */
const MULTI = { m: ['rn'], d: ['cl'], w: ['vv'], n: ['ri', 'ii'] };
export function candidatesFor(ch, sys, variantUnits, pairUnits = new Map()) {
  const out = [];
  for (const [other, m] of variantUnits) {
    if (other === ch || caseOf(other) !== caseOf(ch)) continue;
    for (const [v, units] of m) if (units.length >= 2) out.push({ label: `${letterName(other)}, form ${formNumber(v)}`, ch: other, v, units });
  }
  for (const [other, list] of sys.natural) {
    if (other === ch || caseOf(other) !== caseOf(ch) || other.length !== 1 || !/[A-Za-z]/.test(other)) continue;
    const units = evenlySpaced(list, CANDIDATE_CAP).map((i) => i.unit);
    if (units.length >= 2) out.push({ label: `${letterName(other)}, as you write it`, ch: other, v: null, units });
  }
  for (const t of MULTI[ch] || []) { const u = pairUnits.get(t); if (u && u.length >= 2) out.push({ label: `${t} written together`, ch: t, v: null, units: u }); }
  return out;
}
/* The nearest other letter: a cheap prefilter (the variant's medoid against
   up to four of each candidate's units), then L7's distinguishability on the
   PREFILTER_KEEP nearest. Returns { nearest, tested: [...] } or null. */
export function nearestLetter(m, units, candidates) {
  if (units.length < 2 || !candidates.length) return null;
  const pm = shapePoints(units[m.medoid] || units[0], 60);
  const pre = candidates.map((c) => {
    let best = Infinity;
    for (const u of c.units.slice(0, 4)) { const d = shapeDistance(pm, shapePoints(u, 60)); if (d < best) best = d; }
    return { c, d: best };
  }).sort((a, b) => a.d - b.d).slice(0, PREFILTER_KEEP);
  const mine = units.slice(0, 8);
  const tested = pre.map(({ c }) => ({ label: c.label, ch: c.ch, v: c.v, r: distinguishability(mine, c.units.slice(0, 8)) })).filter((t) => t.r);
  if (!tested.length) return null;
  tested.sort((a, b) => a.r.ratio - b.r.ratio);
  return { nearest: tested[0], tested };
}

/* ------------------------------------------------------------------ ranking */

/* Ranks (1 = best, ties averaged; a missing value ranks last). */
function rankOf(values, better) {
  const idx = values.map((v, i) => i);
  const key = (i) => (values[i] == null ? Infinity : better === 'low' ? values[i] : -values[i]);
  idx.sort((a, b) => key(a) - key(b));
  const r = new Array(values.length);
  for (let k = 0; k < idx.length;) {
    let j = k; while (j + 1 < idx.length && key(idx[j + 1]) === key(idx[k])) j++;
    for (let q = k; q <= j; q++) r[idx[q]] = (k + j) / 2 + 1;
    k = j + 1;
  }
  return r;
}
/* Rank a letter's variants on criteria 1–4 (economy breaks ties). Information:
   the call is hers. Each variant: { v, m (measureVariant), dist (nearestLetter) }. */
export function rankVariants(vs) {
  const crit = [
    ['fit', vs.map((x) => x.m.fit), 'low'],
    ['distinct', vs.map((x) => (x.dist ? x.dist.nearest.r.ratio : null)), 'high'],
    ['repeat', vs.map((x) => x.m.scatter), 'low'],
    ['join', vs.map((x) => x.m.join), 'high'],
  ];
  const ranks = crit.map(([, vals, b]) => rankOf(vals, b));
  const econ = rankOf(vs.map((x) => x.m.economy), 'low');
  const rows = vs.map((x, i) => ({
    v: x.v, ranks: Object.fromEntries(crit.map(([k], c) => [k, ranks[c][i]])), economy: econ[i],
    score: crit.reduce((s, _, c) => s + RANK_WEIGHTS[c] * ranks[c][i], 0),
  }));
  const order = [...rows].sort((a, b) => a.score - b.score || a.economy - b.economy || (a.v < b.v ? -1 : 1));
  order.forEach((r, i) => { r.place = i + 1; });
  return { rows, order: order.map((r) => r.v) };
}

/* -------------------------------------------------------- one letter, whole */

/* Everything the chooser shows for one letter.
   variantUnits: Map ch → Map v → units (from variantUnitsOf). glyphs: the
   letter's glyphs from her words. A letter she never wrote alone is measured
   on the letters in her words, and says so (`source: 'words'`); so is one that
   may have several forms (multiForm), whose letters are laid out in groups.
   `seeds`: hers, for that letter (formsInWords). */
export function chooseLetter(ch, sys, variantUnits, pairUnits, glyphs = [], seeds = null) {
  const isolated = variantUnits.get(ch) || new Map(), multi = multiForm(ch, glyphs);
  const split = isolated.size < 2 && (multi.candidate || (seeds && seeds.length > 1)) && !(seeds && !seeds.length) ? formsInWords(ch, glyphs, seeds) : null;
  const alone = split ? new Map() : isolated, words = split || wordsByForm(glyphs, alone);
  if (split) {
    const cands = candidatesFor(ch, sys, variantUnits, pairUnits);
    const variants = [...split.byForm].map(([v, list]) => { const units = evenlySpaced(list.map((x) => x.unit), CANDIDATE_CAP * 2), m = measureVariant(ch, units, sys); return { v, units, m, dist: nearestLetter(m, units, cands), source: 'words', words: list }; });
    return { ch, variants, ranking: rankVariants(variants), words, multi, split: { clear: split.clear, seeded: split.seeded } };
  }
  const inWords = (words.byForm.get('A') || []).map((x) => x.unit);
  const m = alone.size ? alone : new Map(inWords.length ? [['A', evenlySpaced(inWords, CANDIDATE_CAP * 2)]] : []);
  if (!m.size) return { ch, variants: [], ranking: null, words, multi, split: null };
  const cands = candidatesFor(ch, sys, variantUnits, pairUnits);
  const variants = VARIANT_IDS.filter((v) => m.get(v) && m.get(v).length).map((v) => {
    const units = m.get(v);
    const meas = measureVariant(ch, units, sys);
    return { v, units, m: meas, dist: nearestLetter(meas, units, cands), source: alone.size ? 'alone' : 'words', words: words.byForm.get(v) || [] };
  });
  return { ch, variants, ranking: variants.length ? rankVariants(variants) : null, words, multi, split: null };
}

/* The isolated forms' units: Map ch → Map v → units (reps pooled over sessions). */
export function variantUnitsOf(specimens, calibrations = {}) {
  const unitsOf = (sp) => specimenUnits(sp).map((u) => onScale(u, toTrueScale(sp, calibrations)));
  const bv = byForm(specimens);
  const out = new Map();
  for (const [ch, m] of bv) {
    const mm = new Map();
    for (const [v, specs] of m) mm.set(v, specs.flatMap((sp) => unitsOf(sp)));
    out.set(ch, mm);
  }
  return out;
}
/* The pairs specimens' units by text (rn, cl, vv, ri, ii). */
export function pairUnitsOf(specimens, calibrations = {}) {
  const unitsOf = (sp) => specimenUnits(sp).map((u) => onScale(u, toTrueScale(sp, calibrations)));
  const out = new Map();
  for (const sp of specimens) {
    if (sp.set !== 'pairs') continue;
    if (!out.has(sp.text)) out.set(sp.text, []);
    out.get(sp.text).push(...unitsOf(sp));
  }
  return out;
}
/* THE ORDER LETTERS ARE CHOSEN IN (Eva, Dec 30): by the stroke they are built on, because letters that share an arch or a
   bowl have to be decided together. Then the capitals, which share neither, in their own order. */
export const FAMILIES = [
  { id: 'stems', title: 'stems', letters: [...'ilt'] },
  { id: 'arches', title: 'arches', letters: [...'nmhrbp'] },
  { id: 'bowls', title: 'bowls', letters: [...'oceadgq'] },
  { id: 'diagonals', title: 'diagonals', letters: [...'vwxykz'] },
  { id: 'hooks', title: 'hooks and curves', letters: [...'sfju'] },
  { id: 'capitals', title: 'capitals', letters: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'] },
];
export const CHOOSE_ORDER = FAMILIES.flatMap((f) => f.letters);
export const familyOf = (ch) => FAMILIES.find((f) => f.letters.includes(ch)) || null;
/* EVERY LETTER HER WORDS HOLD IS OPEN (Eva, Dec 30). One with fewer clean examples than this says so and comes after the
   others in the queue: a steadier choice waits for more of it. */
export const READY_N = LETTER_N;
/* The chooser as a resumable task (docs/hand-navigation.md): picks counted per case, every letter in the order above with
   what her words hold of it, the next one that is ready and undecided, and how many of each kind are left. `held`: Map
   letter → clean examples in words (hand-coverage.js lettersHeld). Decided: one letter she wrote was taken (`isIdeal`);
   a group's average on its own leaves the letter open (`grouped`), for the average of several letters is none of them.
   ready, thin and waiting are undecided letters: with enough examples, with few, with none. `next` is the next of them in
   the chooser's order, after the letter `after` when one is in front of her, and round to the start again. */
export const isIdeal = (pick) => !!pick && pick.source === 'one';
export function chooserProgress(picks = {}, held = new Map(), after = null) {
  const p = picks || {}, letters = CHOOSE_ORDER.map((ch) => ({ ch, n: held.get(ch) || 0, picked: isIdeal(p[ch]), grouped: !!p[ch] && !isIdeal(p[ch]), ready: (held.get(ch) || 0) >= READY_N }));
  const part = (l) => ({ decided: l.filter((x) => x.picked).length, total: l.length });
  const lower = part(letters.filter((x) => !isCap(x.ch))), upper = part(letters.filter((x) => isCap(x.ch)));
  const from = CHOOSE_ORDER.indexOf(after) + 1, left = [...letters.slice(from), ...letters.slice(0, from)].filter((x) => !x.picked), next = left.find((x) => x.ready) || left.find((x) => x.n) || null;
  return { lower, upper, decided: lower.decided + upper.decided, grouped: left.filter((x) => x.grouped && x.n).length, total: letters.length, letters, next: next && next.ch, ready: left.filter((x) => x.ready).length, thin: left.filter((x) => x.n && !x.ready).length, waiting: left.filter((x) => !x.n).length };
}

/* -------------------------------------------- a letter with several forms? */

export const WIDE = 0.4;             // widths spread this far (their deviation over their mean): it may be more than one form
export const MULTI_ASKED = 'bhir';   // … and the four she named (Eva, Dec 30)
export const CLEAR_SPLIT = 0.5;      // silhouette: "reasonable structure" (the catalogue's bar)
const SPLIT_CAP = 60;                // letters compared pair by pair; the rest go to the nearer group
const LEAST_GROUP = 3;
/* How widely the letter's width varies in her words, and whether that makes it a candidate. `places`: its middle width
   where it stands first, inside and last in a word, since the place alone moves it. */
export function multiForm(ch, glyphs) {
  const clean = glyphs.filter((g) => !g.rec.flagged && g.rec.body != null), w = clean.map(bodyOf), n = w.length;
  const mean = w.reduce((a, b) => a + b, 0) / (n || 1), spread = n > 1 ? Math.sqrt(w.reduce((a, b) => a + (b - mean) ** 2, 0) / n) / mean : null;
  const at = (keep) => { const l = clean.filter((g) => keep(g.rec.i, g.rec.word.length - 1)).map(bodyOf); return l.length ? { n: l.length, width: median(l) } : null; };
  return { n, spread, candidate: n >= READY_N && (spread >= WIDE || MULTI_ASKED.includes(ch)), places: { first: at((i) => i === 0), inside: at((i, z) => i > 0 && i < z), last: at((i, z) => i === z) } };
}
/* A glyph's name, for keeping which ones she chose. */
export const glyphId = (g) => `${g.sp.id}/${g.rec.rep}/${g.rec.i}`;
/* The shape of a glyph's body: no dot or crossbar, and most of the half joins it carries taken off. */
function bodyShape(g, unit) {
  const big = unit.strokes.filter((st) => st.size >= 0.3), u = big.length ? { ...unit, strokes: big } : unit;
  return shapePoints(trimJoins(u, g.rec.entry.kind === 'lift' || g.rec.i === 0 ? 0 : 0.3, g.rec.exit.kind === 'lift' || g.rec.i === g.rec.word.length - 1 ? 0 : 0.25) || u, 40);
}
/* The letter's clean glyphs laid out in groups by shape: two, around the two examples that stand for the rest best; or
   around the ones she tapped (`seeds`: glyph names). → { byForm: Map v → [{ g, unit, d }], clear: silhouette, seeded,
   unsorted, flagged, older }, the larger group first (hers: in her order), or null when no such split holds. */
export function formsInWords(ch, glyphs, seeds = null) {
  const kept = glyphs.filter((g) => !g.rec.flagged).sort((a, b) => b.sp.createdAt - a.sp.createdAt || a.rec.rep - b.rec.rep || a.rec.i - b.rec.i);
  const all = kept.slice(0, SORT_CAP).map((g) => { const unit = unitOf(g); return unit && { g, unit, p: bodyShape(g, unit) }; }).filter(Boolean);
  const mine = (seeds || []).map((id) => all.find((x) => glyphId(x.g) === id)).filter(Boolean).slice(0, VARIANT_IDS.length), seeded = mine.length > 1;
  const some = [...new Set([...mine, ...evenlySpaced(all, SPLIT_CAP)])], n = some.length;
  if (n < 2 * LEAST_GROUP) return null;
  const D = some.map(() => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) D[i][j] = D[j][i] = shapeDistance(some[i].p, some[j].p);
  let heads = mine.map((x) => some.indexOf(x));
  if (!seeded) {
    let best = Infinity;
    for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) {
      let c = 0, near = 0;
      for (let i = 0; i < n; i++) { if (D[a][i] <= D[b][i]) near++; c += Math.min(D[a][i], D[b][i]); }
      if (c < best && near >= LEAST_GROUP && n - near >= LEAST_GROUP) { best = c; heads = [a, b]; }
    }
    if (heads.length < 2) return null;
  }
  const labels = some.map((_, i) => { const d = heads.map((h) => D[h][i]); return d.indexOf(Math.min(...d)); });
  const groups = heads.map(() => []);
  for (const x of all) {
    const d = heads.map((h) => (x === some[h] ? 0 : shapeDistance(x.p, some[h].p))), k = d.indexOf(Math.min(...d));
    groups[k].push({ g: x.g, unit: x.unit, d: d[k] });
  }
  if (!seeded) groups.sort((a, b) => b.length - a.length);
  // the ones most like the example that stands for the group come first
  return { byForm: new Map(groups.map((l, k) => [VARIANT_IDS[k], l.sort((a, b) => a.d - b.d)])), clear: new Set(labels).size > 1 ? silhouette(D, labels) : 0, seeded, unsorted: [], flagged: glyphs.length - kept.length, older: Math.max(0, kept.length - SORT_CAP) };
}
/* Which of the forms on the page a pick is. Groups cut from her words are numbered anew each time, so a pick made from
   words is known again by its shape, not its number. */
export function pickedForm(pick, L) {
  if (!pick || !L.variants.length) return null;
  // one letter she took (hand-ideal.js) is in the form its own letter was sorted to
  const holds = pick.glyph && L.variants.find((x) => x.words.some((w) => glyphId(w.g) === pick.glyph));
  if (holds) return holds.v;
  const at = (st) => shapePoints(unitFrom(st), 40), byShape = L.split && pick.source !== 'alone' && pick.median && L.variants.every((x) => x.m.reg);
  if (!byShape) return VARIANT_IDS[formOf(pick) - 1] || null;
  const p = at(pick.median), d = L.variants.map((x) => shapeDistance(p, at(x.m.reg.strokes)));
  return L.variants[d.indexOf(Math.min(...d))].v;
}

/* ------------------------------------------------------- letters in context */

export const FORM_REPS = 3;          // isolated reps a glyph is compared with, per form (the most typical ones)
/* x-heights of join taken off a glyph's cut ends before it is compared: the half join it carries is the
   neighbour's doing, not the form's, and it is what an isolated letter does not have. Every pair is tried and
   the best kept, for every form alike. */
const TRIM_IN = [0, 0.5, 1], TRIM_OUT = [0, 0.45];
export const SORT_CAP = 150;         // at most this many of a letter's glyphs are sorted, the newest; the rest are counted
export const FORM_CLEAR = 0.85;      // nearest form ÷ next nearest above this: the glyph shows neither clearly
export const WORDS_SHOWN = 8;
/* Which form each letter in her words shows. glyphs: hand-coverage's
   { rec, sp, cell } of ONE letter. forms: Map v → isolated units.
   → { byForm: Map v → [{ g, unit, d }], unsorted: [...], flagged: n, older: n }.
   A flagged cut is never evidence. With one form every glyph is that form's;
   with several, a glyph about as near to two of them goes to neither, and is
   said. With no isolated form at all, the words ARE form 1. */
export function wordsByForm(glyphs, forms) {
  const out = { byForm: new Map(), unsorted: [], flagged: glyphs.filter((g) => g.rec.flagged).length, older: 0 };
  const clean = glyphs.filter((g) => !g.rec.flagged).sort((a, b) => b.sp.createdAt - a.sp.createdAt);
  out.older = Math.max(0, clean.length - SORT_CAP);
  const typical = (units) => {                         // the reps nearest to the others
    const p = units.slice(0, 8).map((u) => shapePoints(u, 40));
    const far = p.map((q, i) => ({ q, d: p.reduce((x, r, j) => (i === j ? x : x + shapeDistance(q, r)), 0) }));
    return far.sort((x, y) => x.d - y.d).slice(0, FORM_REPS).map((x) => x.q);
  };
  const ref = [...forms].filter(([, units]) => units.length).map(([v, units]) => ({ v, pts: forms.size > 1 ? typical(units) : [] }));
  for (const f of ref.length ? ref : [{ v: 'A' }]) out.byForm.set(f.v, []);
  for (const g of clean.slice(0, SORT_CAP)) {
    const unit = unitOf(g);
    if (!unit) continue;
    if (ref.length < 2) { out.byForm.get(ref.length ? ref[0].v : 'A').push({ g, unit, d: null }); continue; }
    const ins = g.rec.entry.kind === 'baseline' || g.rec.entry.kind === 'top' ? TRIM_IN : [0];
    const outs = g.rec.exit.kind === 'baseline' || g.rec.exit.kind === 'top' ? TRIM_OUT : [0];
    const cuts = ins.flatMap((a) => outs.map((b) => trimJoins(unit, a, b))).filter(Boolean).map((u) => shapePoints(u, 40));
    const ds = ref.map((f) => ({ v: f.v, d: Math.min(...cuts.map((p) => f.pts.reduce((a, q) => a + shapeDistance(p, q), 0) / f.pts.length)) })).sort((a, b) => a.d - b.d);
    if (ds[0].d > FORM_CLEAR * ds[1].d) out.unsorted.push({ g, unit, d: ds });
    else out.byForm.get(ds[0].v).push({ g, unit, d: ds });
  }
  return out;
}
/* Up to n of them to show: a different word each time while there is one, newest first. */
export function showWords(list, n = WORDS_SHOWN) {
  const by = new Map();
  for (const x of [...list].sort((a, b) => b.g.sp.createdAt - a.g.sp.createdAt || a.g.rec.rep - b.g.rec.rep)) { const w = x.g.rec.word; if (!by.has(w)) by.set(w, []); by.get(w).push(x); }
  const out = [], rows = [...by.values()];
  for (let k = 0; out.length < n && rows.some((r) => r.length > k); k++) for (const r of rows) if (r[k] && out.length < n) out.push(r[k]);
  return out;
}

/* The system from stored data: natural records only. ONE owner keeps the
   isolated forms out — hand-catalogue's recordsOf / instancesOf (a second filter here
   would leave either one untestable: S31 could never see a mutation of it). */
export function systemFromStore({ attempts = [], specimens = [], calibrations = {} }) {
  return systemOf(recordsOf({ attempts, specimens, calibrations }));
}

/* ----------------------------------------------------------------- the spec */

const r3 = (x) => (x == null ? null : Math.round(x * 1000) / 1000);
/* A pick's entry: what the spec records for one letter. `source`: what it was judged on, letters she wrote `alone`,
   letters cut from her `words`, or `one` letter she took (hand-ideal.js idealEntry). */
export function specEntry(ch, v, meas, date, source) {
  const reg = meas.reg;
  return {
    letter: ch, form: formNumber(v), date, source: source || null,
    params: {
      targetTop: r3(meas.target), targetSlant: reg && reg.sheared ? r3(reg.targetSlant) : null,
      scaleY: reg ? r3(reg.scaleY) : null, shearDeg: reg ? r3(reg.shearDeg) : null, sheared: !!(reg && reg.sheared),
      reading: READING,
      measured: { foot: r3(meas.foot), top: r3(meas.top), slant: r3(meas.slant), depth: r3(meas.depth), slantLowConfidence: meas.lowConfidence },
      exit: { dir: r3(meas.exitDir), height: r3(meas.exitHeight) }, entryDir: r3(meas.entryDir),
      strokes: meas.strokes, reps: meas.n,
    },
    median: reg ? reg.strokes.map((st) => st.map(([u, v2]) => [r3(u), r3(v2)])) : null,
  };
}
export function emptySpec() {
  return { format: SPEC_FORMAT, version: SPEC_VERSION, revision: 0, updatedAt: null,
    note: 'The target hand: per letter, the form Eva picked on /hand#/choose and its parameters regularised onto her system. Units: x-heights, v up from the baseline; slants in degrees from vertical, + leaning right. A letter\'s own entry is its main form; each of its `slots` is a place it stands in (the letters before and after), and uses the main form where `form` is null. Nothing reads this file yet.',
    system: null, letters: [] };
}
const sysRecord = (sys) => (sys ? { slant: r3(sys.slant), capSlant: r3(sys.capSlant), capSlantFallback: !!sys.capSlantFallback, xh: r3(sys.xh), asc: r3(sys.asc), cap: r3(sys.cap), desc: r3(sys.desc), n: sys.n, ...(sys.slantRead ? { slantRead: { target: sys.slantRead, letters: IN_USE.letters } } : {}) } : null);
/* A pick's or an entry's form number: version 1 stored `variant: 'A'`. */
export const formOf = (e) => (Number.isInteger(e.form) ? e.form : formNumber(e.variant));
const numbered = ({ variant, ...e }) => ({ ...e, form: formOf({ variant, form: e.form }) });
/* Merge picks (Map/obj letter → entry) into the repo's file: a pick made here
   wins; a replaced entry moves into history; everything else is kept. The
   revision is bumped only when something changed. Choices that were dropped
   (`dropped`, hand-quarantine.js) go into the file's `dropped` list, and one the
   file itself still holds is moved there.
   `where` { own: settings.targetSlots, slots: Map letter → [{ key, n }] }: each letter's slots (hand-slots.js). A slot
   uses the main form (`form: null`) unless it was given its own here or already has one in the file; one put back here
   goes back in the file too. The letter's own entry, its main form, is the same with slots or without. */
export function mergeSpec(doc, picks, sys, now, dropped = [], where = null) {
  const base = doc && doc.format === SPEC_FORMAT ? doc : emptySpec();
  if (!(base.version <= SPEC_VERSION)) throw new Error(`target hand spec version ${base.version} is newer than this page (${SPEC_VERSION})`);
  const stale = base.letters.filter(isDroppedPick), had = (base.dropped || []).length;
  const gone = joinDropped(base.dropped, [...dropped, ...stale.map((e) => ({ ...e, why: DROPPED_WHY, droppedAt: now }))].map(({ median: _m, ...e }) => numbered(e)));
  const by = new Map(base.letters.filter((e) => !stale.includes(e)).map((e) => [e.letter, { ...numbered(e), ...(e.history ? { history: e.history.map(numbered) } : {}) }]));
  let changed = stale.length > 0 || gone.length !== had;
  for (const pick of Object.values(picks || {})) {
    const e = numbered(pick), cur = by.get(e.letter);
    if (cur && cur.form === e.form && cur.date === e.date && cur.glyph === e.glyph) {
      // the same choice, read again (readAgain) or with its last foot back (hand-foot.js): the new figures go in, and nothing was replaced
      if (readingOf(e) > readingOf(cur)) { by.set(e.letter, { ...cur, params: e.params, median: e.median, ...(e.foot ? { foot: e.foot, ink: e.ink } : {}) }); changed = true; }
      continue;
    }
    const { history: _h, slots: _s, ...curBare } = cur || {};
    const history = cur ? [...(cur.history || []), { form: curBare.form, date: curBare.date, params: curBare.params, ...(curBare.glyph ? { glyph: curBare.glyph, word: curBare.word } : {}) }] : [];
    by.set(e.letter, { ...e, history, ...(cur && cur.slots ? { slots: cur.slots } : {}) });      // her slots are hers whatever the main form is
    changed = true;
  }
  for (const [ch, e] of by) {
    const next = slotsFor(e.slots, (where && where.own && where.own[ch]) || {}, (where && where.slots && where.slots.get(ch)) || []);
    by.set(ch, { ...e, slots: next });
    if (!sameSlots(e.slots || [], next)) changed = true;
  }
  // a slant says how it was measured: a file whose slant does not, or that was measured another way, is written again
  if (sys && sys.slantRead && by.size && (!base.system || !base.system.slantRead || base.system.slantRead.target !== sys.slantRead || base.system.slantRead.letters !== IN_USE.letters)) changed = true;
  const order = (a, b) => { const ia = LETTER_ORDER.indexOf(a.letter), ib = LETTER_ORDER.indexOf(b.letter); return ia - ib; };
  return {
    ...base, version: SPEC_VERSION,
    revision: base.revision + (changed ? 1 : 0),
    updatedAt: changed ? new Date(now).toISOString() : base.updatedAt,
    system: changed && sys ? sysRecord(sys) : base.system,
    letters: [...by.values()].sort(order),
    ...(gone.length ? { dropped: gone } : {}),
  };
}
/* A letter's slots for the file: those her words hold, and any other that has a form of its own. */
function slotsFor(had = [], own, seen) {
  const before = new Map(had.map((s) => [`${s.before}>${s.after}`, s])), n = new Map(seen.map((s) => [s.key, s.n]));
  const keys = [...new Set([...n.keys(), ...before.keys(), ...Object.keys(own)])];
  return keys.map((key) => {
    const was = before.get(key) || null, mine = own[key], [b, a] = key.split('>');
    const form = mine ? (mine.main ? null : numbered(mine)) : was ? was.form : null;
    const moved = was && was.form && !sameForm(was.form, form);
    const history = [...((was && was.history) || []), ...(moved ? [{ form: was.form.form, date: was.form.date, params: was.form.params, ...(was.form.glyph ? { glyph: was.form.glyph, word: was.form.word } : {}) }] : [])];
    return { before: b, after: a, n: n.get(key) ?? (seen.length ? 0 : (was && was.n) || 0), form, ...(history.length ? { history } : {}) };
  }).filter((s) => s.n || s.form || s.history);
}
/* How far an entry has come: read before Jan 1, read by the stem, its foot looked at. */
const readingOf = (e) => ((e && e.params && e.params.reading) || 1) + (e && e.foot ? 1 : 0);
const sameForm = (a, b) => (!a && !b) || (!!a && !!b && a.glyph === b.glyph && a.date === b.date && a.form === b.form);
/* How many examples a slot has is written each time and is no change by itself. */
const sameSlots = (a, b) => a.length === b.length && a.every((s, i) => s.before === b[i].before && s.after === b[i].after && sameForm(s.form, b[i].form) && readingOf(s.form) === readingOf(b[i].form));
const LETTER_ORDER = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/* Problems with a spec document ([] = valid). */
export function validateSpec(doc) {
  const bad = [];
  if (!doc || doc.format !== SPEC_FORMAT) return ['format is not em-hand-target'];
  if (!Number.isInteger(doc.version) || doc.version > SPEC_VERSION) bad.push(`version ${doc.version}`);
  if (!Number.isInteger(doc.revision) || doc.revision < 0) bad.push('revision');
  if (!Array.isArray(doc.letters)) return [...bad, 'letters is not a list'];
  const seen = new Set(), form = (e, of) => {
    if (!(formOf(e) >= 1 && formOf(e) <= VARIANT_IDS.length)) bad.push(`${of}: form ${e.form ?? e.variant}`);
    if (typeof e.date !== 'string' || Number.isNaN(Date.parse(e.date))) bad.push(`${of}: date`);
    if (!e.params || typeof e.params !== 'object') bad.push(`${of}: params`);
    if (e.median != null && !(Array.isArray(e.median) && e.median.every((st) => Array.isArray(st) && st.every((p) => Array.isArray(p) && p.length === 2)))) bad.push(`${of}: median`);
  };
  for (const e of doc.letters) {
    if (!LETTER_ORDER.includes(e.letter) || e.letter.length !== 1) bad.push(`letter ${e.letter}`);
    if (seen.has(e.letter)) bad.push(`${e.letter} twice`);
    seen.add(e.letter);
    form(e, e.letter);
    if (e.slots == null) continue;                                  // a file from before slots: every slot is the main form
    if (!Array.isArray(e.slots)) { bad.push(`${e.letter}: slots`); continue; }
    const keys = new Set();
    for (const s of e.slots) {
      const key = s && `${s.before}>${s.after}`;
      if (!key || !isSlotKey(key) || keys.has(key)) bad.push(`${e.letter}: slot ${key}`);
      keys.add(key);
      if (s && s.form) { form(s.form, `${e.letter}, slot ${key}`); if (s.form.letter !== e.letter) bad.push(`${e.letter}: slot ${key} holds ${s.form.letter}`); }
    }
  }
  return bad;
}
