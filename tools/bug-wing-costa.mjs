/* bug-wing-costa.mjs — takes the BUMPS off the leading edge of the wing library's
   forewings (design doc §20.3). A dev tool: it edits bug-wing-library.js in place.

   The image fitter left a small hump and dip on some leading edges, where the
   picture's antenna or a vein met the margin. Between the root's own hollow and
   the apex, the leading edge should bend one way; the measure is how many degrees
   it bends the other way there. While that is over MAX_CONCAVE, the one leading
   control point whose removal, or whose move onto the line of its neighbours'
   curve, lowers it most is changed. Only leading control points can move: the
   outline from the apex on is untouched, sample for sample.

     node tools/bug-wing-costa.mjs            report only
     node tools/bug-wing-costa.mjs --write    write the library */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WING_LIBRARY } from '../bug-wing-library.js';
import { sampleOutline, outlineValid } from '../bug-geometry.js';

export const MAX_CONCAVE = 12;
// their hollow is the wing's own root, not a bump on the edge: left as fitted
export const ROOT_HOLLOW = [31, 42, 60];
const turn = (a, b, c) => { const p = [b[0] - a[0], b[1] - a[1]], q = [c[0] - b[0], c[1] - b[1]]; return (Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]) * 180) / Math.PI; };
/* Degrees the leading edge bends the wrong way after its first outward bend. The
   outline runs clockwise from the root's leading corner, so outward is negative. */
export function costaConcavity(points, stretch) {
  const D = sampleOutline(points).map(([u, w]) => [u, w * stretch]);
  let apex = 0; D.forEach((q, i) => { if (q[0] > D[apex][0]) apex = i; });
  // the first outward bend that is more than a ripple ends the root's hollow
  let i = 1, out = 0;
  for (; i < apex && out > -15; i++) { const t = turn(D[i - 1], D[i], D[i + 1]); out = t < 0 ? out + t : t > 0.5 ? 0 : out; }
  let sum = 0; for (; i < apex; i++) { const t = turn(D[i - 1], D[i], D[i + 1]); if (t > 0) sum += t; }
  return sum;
}
const apexIndex = (pts) => { let a = 0; pts.forEach((q, i) => { if (q[0] > pts[a][0]) a = i; }); return a; };
export function smoothCosta(points, stretch) {
  let pts = points.map((q) => q.slice()), c = costaConcavity(pts, stretch); const steps = [], was = outlineValid(points).reason;   // (a wing stored at angle 0 may lie outside the drawing area it is posed back into)
  for (let guard = 0; guard < 6 && c > MAX_CONCAVE; guard++) {
    let best = null;
    const A = apexIndex(pts);
    for (let i = 1; i < A - 1; i++) {
      const tries = [['removed', pts.filter((_, k) => k !== i)]];
      const curve = sampleOutline(tries[0][1]), near = curve.reduce((m, q) => { const d = Math.hypot(q[0] - pts[i][0], (q[1] - pts[i][1]) * stretch); return d < m.d ? { d, q } : m; }, { d: Infinity });
      tries.push(['moved', pts.map((q, k) => (k === i ? near.q.slice() : q))]);
      for (const [how, t] of tries) { const ok = outlineValid(t); if (t.length < 5 || !(ok.ok || ok.reason === was)) continue; const v = costaConcavity(t, stretch) + 60 * near.d; if (!best || v < best.v) best = { v, c: costaConcavity(t, stretch), t, how, i, d: near.d }; }
    }
    if (!best || best.c > c - 2) break;
    steps.push(`point ${best.i} ${best.how} (${best.d.toFixed(3)})`); pts = best.t; c = best.c;
  }
  return { points: pts, steps, before: costaConcavity(points, stretch), after: c };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('../bug-wing-library.js', import.meta.url); let src = fs.readFileSync(file, 'utf8'), n = 0;
  for (const s of WING_LIBRARY) {
    if (ROOT_HOLLOW.includes(s.id)) continue;
    const w = s.fore || s.pairs[0], r = smoothCosta(w.points, w.stretch);
    if (!r.steps.length) { if (r.before > MAX_CONCAVE) console.log(`#${s.id}: ${r.before.toFixed(0)} degrees, not improved`); continue; }
    n++; console.log(`#${s.id}: ${r.before.toFixed(0)} -> ${r.after.toFixed(0)} degrees; ${r.steps.join('; ')}`);
    const from = JSON.stringify(w.points), k = src.split(from).length - 1;
    if (process.argv.includes('--write')) { if (k !== 1) throw new Error(`#${s.id}: its points are in the file ${k} times`); src = src.replace(from, () => JSON.stringify(r.points)); }
  }
  if (process.argv.includes('--write')) fs.writeFileSync(file, src);
  console.log(`${n} shapes ${process.argv.includes('--write') ? 'written' : 'would change'}`);
}
