/* hand-fixtures.mjs — written-down handwriting for tools/verify-hand.mjs.

   A letter is a list of strokes, each a polyline in X-HEIGHT units (u right,
   v UP from the baseline). `write()` lays repetitions along ruled rows and turns
   them into the samples the page captures ([x, y, t, pressure, tiltX, tiltY,
   twist], CSS px, y down), at the Pencil's own density (a sample every
   ~0.6 px), with a seeded wobble so "shaky" can be dialled. Every distortion
   is a named parameter, so a check can move ONE thing and require that only
   the metric about that thing moves. */

export const MODELS = {
  i: [[[0, 1], [0, 0]], [[0, 1.55], [0.02, 1.5]]],
  l: [[[0, 2], [0, 0]]],
  t: [[[0, 1.6], [0, 0.1], [0.08, 0], [0.22, 0.02]], [[-0.32, 1], [0.34, 1]]],
  // one-stroke t (the construction variant): stem, back up, crossbar
  t1: [[[0, 1.6], [0, 0.1], [0.08, 0], [0.22, 0.02], [-0.32, 1], [0.34, 1]]],
  n: [[[0, 1], [0, 0], [0, 0.7], [0.2, 0.98], [0.45, 1], [0.6, 0.8], [0.62, 0]]],
  // L2: the branching family. Each pulls the stem down, climbs back up inside
  // it, and branches over at about 0.7 x-heights.
  nlo: [[[0, 1], [0, 0], [0, 0.45], [0.2, 0.95], [0.45, 1], [0.6, 0.8], [0.62, 0]]],   // n branching low
  // n lifted: the stem, then the arch as a second stroke from the stem
  n2: [[[0, 1], [0, 0]], [[0, 0.7], [0.2, 0.98], [0.45, 1], [0.6, 0.8], [0.62, 0]]],
  // l drawn upward: the same mark, the other direction
  lup: [[[0, 0], [0, 2]]],
  m: [[[0, 1], [0, 0], [0, 0.7], [0.15, 0.97], [0.32, 1], [0.45, 0.82], [0.46, 0], [0.46, 0.7], [0.62, 0.97], [0.8, 1], [0.93, 0.8], [0.94, 0]]],
  h: [[[0, 2], [0, 0], [0, 0.7], [0.2, 0.98], [0.45, 1], [0.6, 0.8], [0.62, 0]]],
  r: [[[0, 1], [0, 0], [0, 0.7], [0.15, 0.93], [0.32, 1], [0.48, 0.94]]],
  b: [[[0, 2], [0, 0], [0, 0.7], [0.2, 0.98], [0.42, 1], [0.6, 0.78], [0.62, 0.3], [0.48, 0.04], [0.25, 0], [0.06, 0.08]]],
  p: [[[0, 1], [0, -1], [0, 0.7], [0.2, 0.98], [0.42, 1], [0.6, 0.78], [0.62, 0.3], [0.48, 0.04], [0.25, 0], [0.06, 0.08]]],
  y: [[[0, 1], [0, 0.25], [0.12, 0.02], [0.32, 0], [0.5, 0.2], [0.58, 1], [0.58, -0.75], [0.45, -0.98], [0.2, -1], [0.05, -0.9]]],
  // L3: the o-family. One bowl, 0.6 wide and 1 high, centred at (0.3, 0.5),
  // started at about 1 o'clock (60°) and drawn anticlockwise.
  o: [arc(60, 425)],
  oc: [arc(60, -305)],                                   // o drawn clockwise
  ow: [arc(60, 425, 0.39)],                              // o 30% wider
  c: [arc(50, 310)],
  e: [[[0.05, 0.5], [0.6, 0.5], ...arc(0, 315).slice(1)]],
  a: [[...arc(60, 390), [0.6, 1], [0.6, 0.05], [0.68, 0]]],
  d: [[...arc(60, 390), [0.6, 2], [0.6, 0.05], [0.68, 0]]],
  q: [[...arc(60, 390), [0.6, 1], [0.6, -1]]],
  // g: its tail hooks back left past the bowl's own left edge, as real ones do
  g: [[...arc(60, 390), [0.6, 1], [0.6, -0.7], [0.45, -0.98], [0.15, -1], [-0.12, -0.85]]],
  // L4: diagonals. Arms at about 17° (v, w) and 29° (x, z) from vertical.
  v: [[[0, 1], [0.3, 0], [0.6, 1]]],
  vwide: [[[0, 1], [0.42, 0], [0.84, 1]]],                       // a v opened to 23°
  w: [[[0, 1], [0.2, 0], [0.4, 0.8], [0.6, 0], [0.8, 1]]],
  x: [[[0, 1], [0.55, 0]], [[0.55, 1], [0, 0]]],
  x1: [[[0, 1], [0.55, 0], [0.55, 1], [0, 0]]],                  // x in one stroke (a different build)
  // x in the other orders a hand draws it in; a stroke in LATE_STROKE is put in after the word, as a t's crossbar is
  xup: [[[0, 1], [0.55, 0]], [[0, 0], [0.55, 1]]],
  xslash: [[[0.55, 1], [0, 0]], [[0, 1], [0.5, 0.03], [0.6, 0]]],
  xlate: [[[0, 1], [0.5, 0.03], [0.6, 0]], [[0.55, 1], [0, 0]]],
  xbows: [[[0, 0.92], [0.14, 1], [0.27, 0.8], [0.3, 0.5], [0.26, 0.2], [0.12, 0], [0, 0.05]], [[0.62, 0.95], [0.48, 1], [0.34, 0.8], [0.32, 0.5], [0.35, 0.2], [0.48, 0], [0.64, 0.05]]],
  X: [[[0.1, 1.8], [0.85, 0]], [[0.95, 1.8], [0, 0]]],
  Xup: [[[0.1, 1.8], [0.85, 0]], [[0, 0], [0.95, 1.8]]],
  Xslash: [[[0.95, 1.8], [0, 0]], [[0.1, 1.8], [0.8, 0.05], [0.95, 0]]],
  Xlate: [[[0.1, 1.8], [0.8, 0.05], [0.95, 0]], [[0.95, 1.8], [0, 0]]],
  yd: [[[0, 1], [0.3, 0]], [[0.62, 1], [0, -1]]],                // y of two diagonals, the second to the descender
  k: [[[0, 2], [0, 0]], [[0.45, 1], [0.04, 0.42], [0.55, 0]]],   // upper arm 35° (clear of slant's 40° cut)
  z: [[[0, 1], [0.55, 1], [0, 0], [0.6, 0]]],
  // L5: the rest.
  s: [[[0.52, 0.86], [0.4, 0.98], [0.22, 1], [0.08, 0.92], [0.05, 0.76], [0.15, 0.6], [0.42, 0.44], [0.55, 0.26], [0.5, 0.08], [0.32, 0], [0.12, 0.03], [0.01, 0.14]]],
  f: [[[0.55, 1.85], [0.42, 1.98], [0.26, 1.96], [0.18, 1.78], [0.18, 0]], [[-0.06, 1], [0.44, 1]]],
  j: [[[0.25, 1], [0.25, -0.7], [0.16, -0.93], [-0.02, -1], [-0.16, -0.9]], [[0.25, 1.55], [0.27, 1.5]]],
  jlong: [[[0.25, 1], [0.25, -1.05], [0.16, -1.28], [-0.02, -1.35], [-0.16, -1.25]], [[0.25, 1.55], [0.27, 1.5]]],   // a j whose descender falls 35% further
  u: [[[0, 1], [0, 0.25], [0.1, 0.04], [0.28, 0], [0.45, 0.1], [0.55, 0.35], [0.55, 1], [0.55, 0.06], [0.62, 0]]],
  // L6: the bake-off candidates.
  wsharp: [[[0, 1], [0.3, 0], [0.6, 1]], [[0.6, 1], [0.9, 0], [1.2, 1]]],      // two of her own v
  wround: [[[0, 1], [0.02, 0.3], [0.12, 0.04], [0.25, 0], [0.37, 0.12], [0.42, 1], [0.47, 0.12], [0.59, 0], [0.72, 0.04], [0.82, 0.3], [0.84, 1]]],
  wrise: [[[0, 1], [0.2, 0], [0.4, 0.8], [0.6, 0], [0.85, 1.3]]],
  ampe: [[[0.55, 0.92], [0.35, 1.02], [0.12, 0.95], [0.08, 0.75], [0.3, 0.55], [0.08, 0.4], [0.05, 0.15], [0.25, 0], [0.55, 0.08]], [[0.32, 1.25], [0.32, -0.25]]],
};
MODELS.amp3 = MODELS.ampe.map((st) => st.map(([u, v]) => [0.6 - u, v]));       // the same form, mirrored
// Eva's current habit (Dec 4): the 3-like body with its bar as two ticks, above
// and below, and a gap where the body is — the defect the bake-off must not measure
MODELS.amp3ticks = [MODELS.amp3[0], [[0.28, 1.45], [0.28, 1.1]], [[0.28, -0.08], [0.28, -0.42]]];
// L9: a signature — a capital, a joined run, a flourish under it (one mark).
MODELS.sig = [
  [[0.5, 1.6], [0.15, 1.75], [0.02, 1.4], [0.25, 0.95], [0.05, 0.6], [0.1, 0.1], [0.45, 0.05]],
  [[0.55, 0.85], [0.75, 0.1], [0.95, 0.9], [1.1, 0.2], [1.35, 0.05], [1.5, 0.7], [1.35, 0.8], [1.3, 0.3], [1.55, 0.0], [1.9, 0.5]],
  [[-0.1, -0.3], [0.9, -0.15], [2.0, -0.35]],
];

// The measurement check (Dec 18, S29): her proportions — ascenders to ~2.75 x-heights, a descender of the same
// reach drawn as its own stroke, capitals with stems — and an m whose arches stop under its stem's top, where the
// median of the high turning points (0.75) and the letter top (1.0) part company.
MODELS.lasc = [[[0, 2.75], [0, 0]]];
MODELS.ylong = [[[0, 1], [0.3, 0]], [[0.62, 1], [0, -2.0]]];
MODELS.mlow = [[[0, 1], [0, 0], [0, 0.5], [0.15, 0.72], [0.32, 0.75], [0.45, 0.6], [0.46, 0], [0.46, 0.5], [0.62, 0.72], [0.8, 0.75], [0.93, 0.6], [0.94, 0]]];
MODELS.D = [[[0, 1.75], [0, 0]], [[0, 1.75], [0.45, 1.65], [0.72, 1.2], [0.75, 0.6], [0.5, 0.1], [0, 0]]];
MODELS.I = [[[0, 1.75], [0, 0]]];
// an x 6% taller than the ruling: far from the other x-height letters by z, under the catalogue's 10% size floor
MODELS.x106 = MODELS.x.map((st) => st.map(([u, v]) => [u, v * 1.06]));

/* A drill whose letter is one of several constructions (L6's bake-off). */
export const DRILL_MODELS = {
  'L6/w-sharp': { w: 'wsharp' }, 'L6/w-round': { w: 'wround' }, 'L6/w-rise': { w: 'wrise' },
  'L6/amp-e': { '&': 'ampe' }, 'L6/amp-3': { '&': 'amp3' },
};
/* A drill written as ONE model whatever its text (the signature). */
export const DRILL_OPTS = { 'L9/sig': { construction: ['sig'], advance: 0.3, gap: 2.2 } };
export function modelsFor(lessonId, drillId) { return { ...(LESSON_MODELS[lessonId] || {}), ...(DRILL_MODELS[`${lessonId}/${drillId}`] || {}) }; }

/* Which model writes a character, per lesson, where one character has two
   forms: L2's y is the cup (hymn), L4's y is two diagonals. */
export const LESSON_MODELS = { L4: { y: 'yd' } };

/* An elliptical arc from a0 to a1 degrees (anticlockwise when a1 > a0), a
   point every 15°, on the bowl centred at (0.3, 0.5) with half-height 0.5. */
function arc(a0, a1, rx = 0.3) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 15));
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180;
    return [0.3 + rx * Math.cos(a), 0.5 + 0.5 * Math.sin(a)];
  });
}

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function gauss(r) { const u = Math.max(1e-12, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/* Densify a polyline at `step` units (straight segments, the model's corners kept). */
function densify(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}

/* surface: { xh, baselines, left }. opts (all default 0 = perfect):
     slantSd (deg), slantMean (deg), heightSd (fraction), baselineSd (xh),
     wobble (xh, per-point noise), shapeSd (xh, per-vertex model noise),
     advance (xh between letters in a word), gap (xh between repetitions),
     fit (xh): when set, each letter is placed `fit` after the previous one's
       right edge, so letters of different widths (m, n) do not collide,
     advanceSd (xh), construction: [letter keys per rep] to vary how it is built,
     perRow: repetitions per row, models: { char: model key } (a lesson's own form),
     msPerSample: the pen's time between samples (4), msSd: its spread from one
       repetition to the next (a fraction), msSlow: { rep: factor } a repetition
       written that many times slower */
export function write(text, reps, surface, opts = {}) {
  const r = rng(opts.seed || 7);
  text = text.replace(/^-/, '');   // a word-ending prompt (-ing) is written without its hyphen
  const { xh, baselines } = surface;
  const left = surface.left ?? 20;
  const perRow = opts.perRow || reps;
  const strokes = [];
  let t = 1000;
  for (let k = 0; k < reps; k++) {
    const row = Math.floor(k / perRow);
    const inRow = k % perRow;
    const base = baselines[row] + (opts.baselineSd || 0) * gauss(r) * xh;
    const key = (ch) => (opts.models && opts.models[ch]) || ch;
    const extent = (ch) => { const us = MODELS[key(ch)].flat().map((q) => q[0]); return [Math.min(...us), Math.max(...us)]; };
    const width = opts.fit != null
      ? text.split('').reduce((w, ch) => { const [a, b] = extent(ch); return w + (b - a) + opts.fit; }, 0) + (opts.gap || 1.4)
      : text.length * (opts.advance || 0.9) + (opts.gap || 1.4);
    let u0 = left / xh + inRow * width;
    const slant = ((opts.slantMean || 0) + (opts.slantSd || 0) * gauss(r)) * Math.PI / 180;
    const hs = 1 + (opts.heightSd || 0) * gauss(r);
    const letters = opts.construction ? [opts.construction[k % opts.construction.length]] : text.split('');
    // (the random stream is drawn from only when timing noise is asked for: every other fixture's noise stays put)
    const dt = (opts.msPerSample || 4) * (opts.msSd ? 1 + opts.msSd * gauss(r) : 1) * ((opts.msSlow && opts.msSlow[k]) || 1);
    for (const ch of letters) {
      const model = MODELS[key(ch)];
      const [ea, eb] = extent(ch);
      if (opts.fit != null) u0 -= ea;
      for (const st of model) {
        const pts = densify(st.map(([u, v]) => [u + (opts.shapeSd || 0) * gauss(r), v + (opts.shapeSd || 0) * gauss(r)]), 0.6 / xh);
        const samples = pts.map(([u, v]) => {
          const vv = v * hs;
          const uu = u0 + u + vv * Math.tan(slant) + (opts.wobble || 0) * gauss(r);
          const yy = vv + (opts.wobble || 0) * gauss(r);
          t += dt;
          return [uu * xh, base - yy * xh, t, 0.5, 10, -20, 0];
        });
        strokes.push({ samples });
        t += 30 * dt;
      }
      u0 += (opts.fit != null ? eb + opts.fit : (opts.advance || 0.9)) + (opts.advanceSd || 0) * gauss(r);
    }
  }
  return strokes;
}

export function surfaceFor(rows = 3, xh = 21) {
  const pitch = 3.5 * xh;
  return { xh, baselines: Array.from({ length: rows }, (_, i) => 2.4 * xh + i * pitch), left: 20 };
}

/* JOINED WORDS (hand-cut.js, S36). The letters of a word written without
   lifting: each letter's last main stroke runs straight on into the next
   letter's first. Dots and crossbars come after the word, as they do in joined
   writing. Returns { strokes, truth, drawn }: drawn[rep][i] is the ink of
   letter i, stroke by stroke ([{ stroke, from, to }]), without its joins; truth[rep][i] is where letter i meets
   letter i + 1 — { stroke, from, to }, the sample range of the CONNECTOR this
   fixture drew between them, or { lift: true } — so a check on the cut has an
   owner that is not the cutter.
   opts: as write(), plus lift: (rep, i) => true to lift the pen after letter i,
   join: xh between two letters (0.25), dip: how far a join out of the top sags. */
MODELS.bj = [[[0, 2], [0, 0.2], [0.12, 0.02], [0.34, 0.03], [0.5, 0.3], [0.46, 0.95]]];     // a joined b: stem, cup, out at the top
MODELS.gj = [[...arc(60, 390), [0.6, 1], [0.6, -0.7], [0.45, -0.98], [0.2, -0.9]]];
MODELS.yj = [[[0, 1], [0, 0.25], [0.12, 0.02], [0.32, 0], [0.5, 0.2], [0.58, 1], [0.58, -0.7], [0.42, -0.95], [0.2, -0.85]]];
const JOINED_MODELS = { b: 'bj', g: 'gj', y: 'yj' };
const LATE_STROKE = new Set([MODELS.xlate[1], MODELS.Xlate[1]]);
const isMark = (st) => LATE_STROKE.has(st) || isDot(st);
const isDot = (st) => { const vs = st.map((q) => q[1]), us = st.map((q) => q[0]); const h = Math.max(...vs) - Math.min(...vs), w = Math.max(...us) - Math.min(...us); return Math.min(...vs) > 0.8 && h < 0.3 && (w > 2 * h || Math.max(h, w) < 0.3); };
export function writeJoined(text, reps, surface, opts = {}) {
  const r = rng(opts.seed || 7);
  const { xh, baselines } = surface, left = surface.left ?? 20, perRow = opts.perRow || reps, join = opts.join ?? 0.25;
  const strokes = [], truth = [], drawn = [];
  let t = 1000;
  const extent = (m) => { const us = m.flat().map((q) => q[0]); return [Math.min(...us), Math.max(...us)]; };
  const modelOf = (ch) => MODELS[(opts.models && opts.models[ch]) || JOINED_MODELS[ch] || ch];
  let u0 = left / xh;
  for (let k = 0; k < reps; k++) {
    if (k % perRow === 0) u0 = left / xh;
    const base = baselines[Math.floor(k / perRow)] - (opts.float || 0) * xh;
    const tan = Math.tan(((opts.slantMean || 0) + (opts.slantSd || 0) * gauss(r)) * Math.PI / 180);
    const hs = 1 + (opts.heightSd || 0) * gauss(r);
    const emit = (path) => {
      const samples = [];
      for (const [u, v] of path) { t += 4; const vv = v * hs; samples.push([(u + vv * tan + (opts.wobble || 0) * gauss(r)) * xh, base - (vv + (opts.wobble || 0) * gauss(r)) * xh, t, 0.5, 10, -20, 0]); }
      strokes.push({ samples }); t += 120;
      return strokes.length - 1;
    };
    const joints = [], late = [], mine = [...text].map(() => []);
    let open = null, pend = [];
    const close = () => { if (!open) return; const id = emit(open); for (const p of pend) { p.stroke = id; } open = null; pend = []; };
    [...text].forEach((ch, i) => {
      const m = modelOf(ch), [ea, eb] = extent(m);
      if (i) u0 += join;
      u0 -= ea;
      const place = (st) => st.map(([u, v]) => [u0 + u + (opts.shapeSd || 0) * gauss(r), v + (opts.shapeSd || 0) * gauss(r)]);
      const mains = m.filter((st) => !isMark(st));
      late.push(...m.filter(isMark).map((st) => ({ i, st: place(st) })));
      mains.forEach((st, s) => {
        const pts = densify(place(st), 0.6 / xh);
        if (s === 0 && open) {
          const a = open[open.length - 1], b = pts[0];
          // a letter that ends near the baseline (an e, an s) has already turned up out of its foot: the join
          // starts at the foot, which is where the cut's own rule puts it
          let from = open.length - 1;
          while (a[1] < 0.5 && from > 0 && open[from - 1][1] < open[from][1]) from--;
          // out of the top the join sags a little; from the baseline it runs straight up into the next letter
          const mid = a[1] > 0.6 && b[1] > 0.6 ? [[(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - (opts.dip ?? 0.06)]] : [];
          open.push(...densify([a, ...mid, b], 0.6 / xh).slice(1), ...pts.slice(1));
          const j = { from, to: open.length - pts.length };
          joints.push(j); pend.push(j);
        } else {
          if (s === 0 && i) joints.push({ lift: true });
          close(); open = pts;
        }
        const d = { from: open.length - pts.length, to: open.length - 1 };
        mine[i].push(d); pend.push(d);
      });
      if (opts.lift && opts.lift(k, i)) close();
      u0 += eb;
    });
    close();
    for (const { i, st } of late) { const pts = densify(st, 0.6 / xh); mine[i].push({ stroke: emit(pts), from: 0, to: pts.length - 1 }); }
    truth.push(joints); drawn.push(mine);
    u0 += opts.gap || 1.6;
  }
  return { strokes, truth, drawn };
}

/* A WHOLE PAGE (hand-page.js, S49): a sentence written over several lines, each word put exactly where it is asked to
   stand. The truth is owned here: a word's baseline is the height it was written at, and a gap is measured between the
   fixture's own words, upright at the slant they were written with, in the band from the baseline to the x-height.
   lines: [[word, …], …]. opts: xh (px), left, level(line) → the line's baseline in x-heights down the page, rise(line, i,
   x) → how far above it that word stands, gap(line, i) → the space before word i, slant (deg), size (her letters against
   the ruled x-height), joined, seed, shapeSd, wobble. → { strokes, truth: [{ line, text, v (up), gap }] } */
MODELS.T = [[[0.45, 1.8], [0.45, 0]], [[0, 1.8], [0.95, 1.8]]];
MODELS.M = [[[0, 0], [0.12, 1.8], [0.55, 0.5], [1, 1.8], [1.12, 0]]];
MODELS.N = [[[0, 0], [0, 1.8], [0.75, 0], [0.75, 1.8]]];
MODELS.W = [[[0, 1.8], [0.3, 0], [0.55, 1.2], [0.8, 0], [1.1, 1.8]]];
MODELS.K = [[[0, 1.8], [0, 0]], [[0.75, 1.8], [0.02, 0.85], [0.8, 0]]];
MODELS.F = [[[0.1, 1.8], [0, 0]], [[0, 1.8], [0.75, 1.8]], [[0, 0.95], [0.55, 0.95]]];
MODELS.J = [[[0.5, 1.8], [0.5, 0.25], [0.35, 0.02], [0.12, 0], [0, 0.2]]];
MODELS.S = [[[0.75, 1.6], [0.5, 1.8], [0.2, 1.7], [0.1, 1.35], [0.4, 0.95], [0.72, 0.5], [0.6, 0.1], [0.3, 0], [0.05, 0.15]]];
export function writePage(lines, opts = {}) {
  const xh = opts.xh || 24, tan = Math.tan(((opts.slant ?? 22) * Math.PI) / 180), size = opts.size ?? 0.9, strokes = [], truth = [];
  let t = 1000, seed = opts.seed || 11;
  lines.forEach((words, line) => {
    const level = opts.level ? opts.level(line) : 2.7 + 4 * line;
    let end = null;
    words.forEach((text, i) => {
      const unit = 100, o = { slantMean: opts.slant ?? 22, seed: seed++, shapeSd: opts.shapeSd || 0, wobble: opts.wobble || 0 };
      const w = opts.joined ? writeJoined(text, 1, { xh: unit, baselines: [0], left: 0 }, o).strokes : write(text, 1, { xh: unit, baselines: [0], left: 0 }, { ...o, fit: 0.2 });
      const uv = w.map((s) => s.samples.map((q) => [(q[0] / unit) * size, (-q[1] / unit) * size]));
      let x0 = Infinity, x1 = -Infinity;
      for (const [u, v] of uv.flat()) if (v > -0.15 && v < 1.15) { x0 = Math.min(x0, u - v * tan); x1 = Math.max(x1, u - v * tan); }
      const gap = i ? (opts.gap ? opts.gap(line, i) : 0.9) : null, at = i ? end + gap : (opts.left ?? 0.8), dx = at - x0;
      const v = -level + (opts.rise ? opts.rise(line, i, at) : 0);
      uv.forEach((st, k) => {
        const from = w[k].samples[0][2];
        strokes.push({ samples: st.map(([u, h], q) => [(u + dx) * xh, -(h + v) * xh, t + (w[k].samples[q][2] - from), 0.5, 10, -20, 0]) });
        t += w[k].samples[w[k].samples.length - 1][2] - from + 90;
      });
      end = at + (x1 - x0);
      truth.push({ line, text, v, gap });
    });
    t += 400;
  });
  return { strokes, truth };
}
