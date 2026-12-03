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
  o: [Array.from({ length: 25 }, (_, k) => { const a = Math.PI / 2 + (2 * Math.PI * k) / 24; return [0.3 + 0.3 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]; })],
};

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
     advanceSd (xh), construction: [letter keys per rep] to vary how it is built,
     perRow: repetitions per row */
export function write(text, reps, surface, opts = {}) {
  const r = rng(opts.seed || 7);
  const { xh, baselines } = surface;
  const left = surface.left ?? 20;
  const perRow = opts.perRow || reps;
  const strokes = [];
  let t = 1000;
  for (let k = 0; k < reps; k++) {
    const row = Math.floor(k / perRow);
    const inRow = k % perRow;
    const base = baselines[row] + (opts.baselineSd || 0) * gauss(r) * xh;
    const width = text.length * (opts.advance || 0.9) + (opts.gap || 1.4);
    let u0 = left / xh + inRow * width;
    const slant = ((opts.slantMean || 0) + (opts.slantSd || 0) * gauss(r)) * Math.PI / 180;
    const hs = 1 + (opts.heightSd || 0) * gauss(r);
    const letters = opts.construction ? [opts.construction[k % opts.construction.length]] : text.split('');
    for (const ch of letters) {
      const model = MODELS[ch];
      for (const st of model) {
        const pts = densify(st.map(([u, v]) => [u + (opts.shapeSd || 0) * gauss(r), v + (opts.shapeSd || 0) * gauss(r)]), 0.6 / xh);
        const samples = pts.map(([u, v]) => {
          const vv = v * hs;
          const uu = u0 + u + vv * Math.tan(slant) + (opts.wobble || 0) * gauss(r);
          const yy = vv + (opts.wobble || 0) * gauss(r);
          t += 4;
          return [uu * xh, base - yy * xh, t, 0.5, 10, -20, 0];
        });
        strokes.push({ samples });
        t += 120;
      }
      u0 += (opts.advance || 0.9) + (opts.advanceSd || 0) * gauss(r);
    }
  }
  return strokes;
}

export function surfaceFor(rows = 3, xh = 21) {
  const pitch = 3.5 * xh;
  return { xh, baselines: Array.from({ length: rows }, (_, i) => 2.4 * xh + i * pitch), left: 20 };
}
