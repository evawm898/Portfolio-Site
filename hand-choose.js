/* hand-choose.js — /hand's chooser (Phase B2 of the target hand) and the target
   hand spec (B3). Pure: no DOM, no storage. Read docs/hand-target-hand.md first.

   Eva picks what each letter SHOULD look like. This module measures each
   deliberately captured variant against her own system and ranks them; it
   never picks. Every drawing it hands back is her own ink: the reps as stored,
   their median (the catalogue's overlayOf), and that median regularised onto
   the system (scaled about the baseline, sheared to the system slant) — her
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

import { heightsOf, slantOf, READERS, overlayOf, distinguishability, shapePoints, shapeDistance, resampleStep } from './hand-score.js';
import { recordsOf, instancesOf, median, XH_LETTERS, ASC_LETTERS, DESC_LETTERS, DIAGONAL, evenlySpaced } from './hand-catalogue.js';
import { specimenUnits } from './hand-capture.js';
import { byVariant, VARIANT_IDS, VARIANT_LETTERS, variantPromptId } from './hand-variants.js';

export const SPEC_FORMAT = 'em-hand-target';
export const SPEC_VERSION = 1;
export const SLOPE_MIN = 6;          // reps needed before scatter's slope against speed is computed
export const CANDIDATE_CAP = 12;     // natural instances of another letter compared against, at most
export const PREFILTER_KEEP = 3;     // candidates taken to the full distinguishability test
export const RANK_WEIGHTS = [8, 4, 2, 1];   // fit, distinguishability, repeatability, join (economy breaks ties)
export const EXIT_LEN = 0.3;         // x-heights of the last (first) stroke read as the exit (entry)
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
  if (XH_LETTERS.includes(ch) || DESC_LETTERS.includes(ch)) return 'xh';
  return 'own';          // i j t: a dot or a short ascender — held to its own natural median
}

/* ------------------------------------------------------------- the system */

/* records → { slant, capSlant, xh, asc, cap, desc, slantTol, capSlantTol, heightTol, own: Map ch → top, n: {…}, natural }
   `slant` is the lowercase stem letters' median, `capSlant` the capital stem
   letters'. With no capital stem letter written yet, capSlant falls back to
   the lowercase slant and `capSlantFallback` says so.
   `natural` is the per-letter instance lists (Map ch → [instance]) for the
   distinguishability candidates. */
export function systemOf(records) {
  const inst = instancesOf(records);
  const by = new Map();
  for (const i of inst.natural) { if (!by.has(i.ch)) by.set(i.ch, []); by.get(i.ch).push(i); }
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
  return c === 'cap' ? sys.cap : c === 'asc' ? sys.asc : c === 'xh' ? sys.xh : (sys.own.get(ch) ?? sys.xh);
}

/* The slant a letter is held to, and the spread a fit counts it in: a capital
   the capitals' own, a lowercase letter the lowercase's. */
export function slantTarget(ch, sys) {
  return isCap(ch) ? { slant: sys.capSlant, tol: sys.capSlantTol } : { slant: sys.slant, tol: sys.slantTol };
}

/* ------------------------------------------------------- one variant measured */

const plen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
/* The direction (degrees, 0 = rightward, 90 = up) of the last `len` of a polyline, and where it ends. */
function tailDir(pts, len) {
  if (pts.length < 2) return null;
  const end = pts[pts.length - 1];
  let L = 0, k = pts.length - 1;
  while (k > 0 && L < len) { L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); k--; }
  const a = pts[k];
  if (a[0] === end[0] && a[1] === end[1]) return null;
  return { dir: deg(Math.atan2(end[1] - a[1], end[0] - a[0])), end };
}
function circMean(ds) {
  const xs = ds.filter((d) => d != null);
  if (!xs.length) return null;
  const s = xs.reduce((a, d) => a + Math.sin(rad(d)), 0), c = xs.reduce((a, d) => a + Math.cos(rad(d)), 0);
  return deg(Math.atan2(s, c));
}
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
  const hs = units.map((u) => heightsOf(u));
  const top = median(hs.map((h) => h.top).filter((x) => x != null));
  const depth = median(hs.map((h) => h.depth).filter((x) => x != null));
  const slant = median(units.map((u) => slantOf(u)).filter((x) => x != null));
  const tgt = targetTop(ch, sys);
  const lowConfidence = DIAGONAL.includes(ch);
  const st = slantTarget(ch, sys);
  const out = { ch, n, top, depth, slant, target: tgt, targetSlant: st.slant, cls: classOf(ch), lowConfidence };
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
    const order = [...u.strokes].sort((a, b) => a.index - b.index);
    const last = order[order.length - 1], first = order[0];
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

/* The variant's median strokes regularised onto the system: scaled about the
   baseline (v = 0) so its top is the target top, then sheared so its slant is
   the system's (a capital's: the capitals' slant). The scale changes the slant too (a stroke u = v tan s scaled
   to v' = k v leans at tan s / k), so the shear is computed AFTER it:
   u' = u + v' (tan s_sys − tan s_var / k). A diagonal letter is not sheared
   (its slant is unreliable: Dec 18). Her median, moved. */
export function regularise(m, sys) {
  const base = m.overlay && m.overlay.median;
  if (!base) return null;
  const scaleY = m.top && m.target ? m.target / m.top : 1;
  const to = slantTarget(m.ch, sys).slant;
  const shear = !m.lowConfidence && m.slant != null && to != null;
  const k = shear ? Math.tan(rad(to)) - Math.tan(rad(m.slant)) / scaleY : 0;
  const strokes = base.map((st) => st.map(([u, v]) => { const vv = v * scaleY; return [u + vv * k, vv]; }));
  return { strokes, scaleY, shearDeg: shear ? to - m.slant : 0, sheared: shear, targetTop: m.target, targetSlant: shear ? to : null };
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
    for (const [v, units] of m) if (units.length >= 2) out.push({ label: `${other} (variant ${v})`, ch: other, v, units });
  }
  for (const [other, list] of sys.natural) {
    if (other === ch || caseOf(other) !== caseOf(ch) || other.length !== 1 || !/[A-Za-z]/.test(other)) continue;
    const units = evenlySpaced(list, CANDIDATE_CAP).map((i) => i.unit);
    if (units.length >= 2) out.push({ label: `${other} (your writing)`, ch: other, v: null, units });
  }
  for (const t of MULTI[ch] || []) { const u = pairUnits.get(t); if (u && u.length >= 2) out.push({ label: `${t} (pairs)`, ch: t, v: null, units: u }); }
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
   variantUnits: Map ch → Map v → units (from variantUnitsOf). */
export function chooseLetter(ch, sys, variantUnits, pairUnits) {
  const m = variantUnits.get(ch);
  if (!m || !m.size) return { ch, variants: [], ranking: null };
  const cands = candidatesFor(ch, sys, variantUnits, pairUnits);
  const variants = VARIANT_IDS.filter((v) => m.get(v) && m.get(v).length).map((v) => {
    const units = m.get(v);
    const meas = measureVariant(ch, units, sys);
    return { v, units, m: meas, dist: nearestLetter(meas, units, cands) };
  });
  return { ch, variants, ranking: variants.length ? rankVariants(variants) : null };
}

/* The variant specimens' units: Map ch → Map v → units (reps pooled over sessions). */
export function variantUnitsOf(specimens, unitsOf = specimenUnits) {
  const bv = byVariant(specimens);
  const out = new Map();
  for (const [ch, m] of bv) {
    const mm = new Map();
    for (const [v, specs] of m) mm.set(v, specs.flatMap((sp) => unitsOf(sp)));
    out.set(ch, mm);
  }
  return out;
}
/* The pairs specimens' units by text (rn, cl, vv, ri, ii). */
export function pairUnitsOf(specimens, unitsOf = specimenUnits) {
  const out = new Map();
  for (const sp of specimens) {
    if (sp.set !== 'pairs') continue;
    if (!out.has(sp.text)) out.set(sp.text, []);
    out.get(sp.text).push(...unitsOf(sp));
  }
  return out;
}
/* The system from stored data: natural records only. ONE owner keeps the
   variants out — hand-catalogue's recordsOf / instancesOf (a second filter here
   would leave either one untestable: S31 could never see a mutation of it). */
/* The chooser as a resumable task (docs/hand-navigation.md): picks counted per case, the next undecided letter in
   sheet order (lowercase a–z, then A–Z) and where one tap takes it — the chooser when it has a variant captured, the
   variant capture of its first missing form when it has none — and the first undecided letter that CAN be chosen.
   A letter is decided when this browser holds a pick for it (settings.targetPicks). Home and the chooser print it. */
export function chooserProgress(specimens, picks = {}) {
  const bv = byVariant(specimens || []);
  const p = picks || {};
  const isLower = (ch) => ch === ch.toLowerCase();
  const part = (letters) => ({ decided: letters.filter((ch) => p[ch]).length, total: letters.length });
  const lower = part(VARIANT_LETTERS.filter(isLower)), upper = part(VARIANT_LETTERS.filter((ch) => !isLower(ch)));
  const next = VARIANT_LETTERS.find((ch) => !p[ch]) || null;
  const has = (ch) => !!(bv.get(ch) && [...bv.get(ch).values()].some((list) => list.length));
  const nextHasVariants = next ? has(next) : false;
  const nextReady = VARIANT_LETTERS.find((ch) => !p[ch] && has(ch)) || null;
  const nextHref = !next ? null : nextHasVariants ? `#/choose/${encodeURIComponent(next)}` : `#/variants/${variantPromptId(next, 'A')}`;
  return { lower, upper, decided: lower.decided + upper.decided, total: lower.total + upper.total, next, nextHasVariants, nextHref, nextReady };
}

export function systemFromStore({ attempts = [], specimens = [] }) {
  return systemOf(recordsOf({ attempts, specimens }));
}

/* ----------------------------------------------------------------- the spec */

const r3 = (x) => (x == null ? null : Math.round(x * 1000) / 1000);
/* A pick's entry: what the spec records for one letter. */
export function specEntry(ch, v, meas, date) {
  const reg = meas.reg;
  return {
    letter: ch, variant: v, date,
    params: {
      targetTop: r3(meas.target), targetSlant: reg && reg.sheared ? r3(reg.targetSlant) : null,
      scaleY: reg ? r3(reg.scaleY) : null, shearDeg: reg ? r3(reg.shearDeg) : null, sheared: !!(reg && reg.sheared),
      measured: { top: r3(meas.top), slant: r3(meas.slant), depth: r3(meas.depth), slantLowConfidence: meas.lowConfidence },
      exit: { dir: r3(meas.exitDir), height: r3(meas.exitHeight) }, entryDir: r3(meas.entryDir),
      strokes: meas.strokes, reps: meas.n,
    },
    median: reg ? reg.strokes.map((st) => st.map(([u, v2]) => [r3(u), r3(v2)])) : null,
  };
}
export function emptySpec() {
  return { format: SPEC_FORMAT, version: SPEC_VERSION, revision: 0, updatedAt: null,
    note: 'The target hand: per letter, the variant Eva picked on /hand#/choose and its parameters regularised onto her system. Units: x-heights, v up from the baseline; slants in degrees from vertical, + leaning right. Nothing reads this file yet.',
    system: null, letters: [] };
}
const sysRecord = (sys) => (sys ? { slant: r3(sys.slant), capSlant: r3(sys.capSlant), capSlantFallback: !!sys.capSlantFallback, xh: r3(sys.xh), asc: r3(sys.asc), cap: r3(sys.cap), desc: r3(sys.desc), n: sys.n } : null);
/* Merge picks (Map/obj letter → entry) into the repo's file: a pick made here
   wins; a replaced entry moves into history; everything else is kept. The
   revision is bumped only when something changed. */
export function mergeSpec(doc, picks, sys, now) {
  const base = doc && doc.format === SPEC_FORMAT ? doc : emptySpec();
  if (!(base.version <= SPEC_VERSION)) throw new Error(`target hand spec version ${base.version} is newer than this page (${SPEC_VERSION})`);
  const by = new Map(base.letters.map((e) => [e.letter, e]));
  let changed = false;
  for (const e of Object.values(picks || {})) {
    const cur = by.get(e.letter);
    if (cur && cur.variant === e.variant && cur.date === e.date) continue;
    const { history: _h, ...curBare } = cur || {};
    const history = cur ? [...(cur.history || []), { variant: curBare.variant, date: curBare.date, params: curBare.params }] : [];
    by.set(e.letter, { ...e, history });
    changed = true;
  }
  const order = (a, b) => { const ia = LETTER_ORDER.indexOf(a.letter), ib = LETTER_ORDER.indexOf(b.letter); return ia - ib; };
  return {
    ...base,
    revision: base.revision + (changed ? 1 : 0),
    updatedAt: changed ? new Date(now).toISOString() : base.updatedAt,
    system: changed && sys ? sysRecord(sys) : base.system,
    letters: [...by.values()].sort(order),
  };
}
const LETTER_ORDER = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/* Problems with a spec document ([] = valid). */
export function validateSpec(doc) {
  const bad = [];
  if (!doc || doc.format !== SPEC_FORMAT) return ['format is not em-hand-target'];
  if (!Number.isInteger(doc.version) || doc.version > SPEC_VERSION) bad.push(`version ${doc.version}`);
  if (!Number.isInteger(doc.revision) || doc.revision < 0) bad.push('revision');
  if (!Array.isArray(doc.letters)) return [...bad, 'letters is not a list'];
  const seen = new Set();
  for (const e of doc.letters) {
    if (!LETTER_ORDER.includes(e.letter) || e.letter.length !== 1) bad.push(`letter ${e.letter}`);
    if (seen.has(e.letter)) bad.push(`${e.letter} twice`);
    seen.add(e.letter);
    if (!VARIANT_IDS.includes(e.variant)) bad.push(`${e.letter}: variant ${e.variant}`);
    if (typeof e.date !== 'string' || Number.isNaN(Date.parse(e.date))) bad.push(`${e.letter}: date`);
    if (!e.params || typeof e.params !== 'object') bad.push(`${e.letter}: params`);
    if (e.median != null && !(Array.isArray(e.median) && e.median.every((st) => Array.isArray(st) && st.every((p) => Array.isArray(p) && p.length === 2)))) bad.push(`${e.letter}: median`);
  }
  return bad;
}
