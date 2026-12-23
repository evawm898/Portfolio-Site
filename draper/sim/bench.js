/* draper/sim/bench.js — times the solver. Pure: the page adds drawing, tools/draper/bench.mjs runs it without a screen. */
import { benchScene, flounceScene, BENCH_EDGES } from './scenes.js';
import { PACE } from './pace.js';

export const BENCH = { substeps: 2, iterations: PACE.least, damping: 4, warm: 8, frames: 40, enough: 20 };
/* A square metre at five mesh sizes; then a flounce at two, nearly all of it folds, only with self-collision. */
export const RUNS = [...BENCH_EDGES.map((h) => ({ what: 'square', h })), ...[0.015, 0.01].map((h) => ({ what: 'flounce', h }))];
const median = (v) => { const s = v.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const clock = () => (typeof performance !== 'undefined' ? performance.now() : preciseTime() * 1000);

/* a GPU that has gone away may never answer; JavaScript answers before this is even asked */
async function answered(work, ms = 10000) { let timer; try { return await Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms); })]); } finally { clearTimeout(timer); } }

/* make(kind, scene, options) → a solver. kinds: any of 'gpu', 'cpu' and 'self' (JavaScript with self-collision). draw(sim): optional, called after every step.
   pause(): resolves when the browser is ready for the next frame. Stops trying larger cloth once a frame takes 150 ms.
   A solver that fails is left out from there on and noted in `failed`; the other one carries on. Returns { rows, failed }. */
export async function runBench({ materials, kinds, make, runs = RUNS, show = null, draw = null, pause = null, onRow = () => {}, stop = () => false }) {
  const rows = [], failed = [], tired = new Set();
  for (const { what, h } of runs) {
    if (stop() || tired.size === kinds.length) break; if (what === 'flounce' && !kinds.includes('self')) continue;
    const t0 = clock(), scene = what === 'flounce' ? flounceScene({ material: materials[1], h }) : benchScene({ materials, h }), build = clock() - t0; if (pause) await pause();
    for (const kind of what === 'flounce' ? ['self'] : kinds) {
      if (tired.has(kind) || stop()) continue;
      let sim = null; try {
        sim = await make(kind, scene, { collider: scene.body, iterations: BENCH.iterations, damping: BENCH.damping }); if (show) show(scene);
        const solve = [], paint = []; let from = 0;
        for (let k = 0; k < BENCH.warm + BENCH.frames; k++) {
          const a = clock(), work = sim.step(1 / 60, BENCH.substeps); if (work) await answered(work); const b = clock(); if (draw) draw(sim); const c = clock();
          if (pause) await pause(); if (k === BENCH.warm - 1) from = clock(); if (k >= BENCH.warm) { solve.push(b - a); paint.push(c - b); }
          if (k === BENCH.warm && b - a > 400) break;
        }
        const took = clock() - from, row = { what, kind, edge_mm: h * 1000, points: scene.cloth.n, triangles: scene.cloth.nt, solve_ms: median(solve), draw_ms: draw ? median(paint) : null, fps: pause ? (1000 * solve.length) / took : null, build_ms: build };
        row.could = 1000 / (row.solve_ms + (row.draw_ms ?? 0)); rows.push(row); onRow(row); if (row.solve_ms > 150) tired.add(kind);
      } catch (e) { tired.add(kind); failed.push(`${NAMES[kind]} stopped at ${(h * 1000).toFixed(0)} mm: ${e.message}`); } finally { if (sim?.destroy) sim.destroy(); }
    }
  }
  return { rows, failed };
}

export const NAMES = { gpu: 'WebGPU', cpu: 'JavaScript', self: 'JS+self' };
export function benchText(rows, about = []) {
  const line = (c) => c.map((v, i) => String(v).padStart([8, 7, 7, 10, 11, 9, 8, 9, 9][i])).join(' ');
  return [...about, 'square: 1 m², half stiff woven, half soft knit, sewn, dropped over a 30 cm cylinder.', 'flounce: soft knit, 16 cm deep, two full circles sewn round a 10 cm limb.', 'JS+self: the JavaScript solver with self-collision.', `Each frame: ${BENCH.substeps} substeps of ${BENCH.iterations} iterations. Median of ${BENCH.frames} frames.`, '',
    line(['cloth', 'edge mm', 'points', 'triangles', 'solver', 'solve ms', 'draw ms', 'fps shown', 'could do']),
    ...rows.map((r) => line([r.what, r.edge_mm.toFixed(0), r.points, r.triangles, NAMES[r.kind], r.solve_ms.toFixed(1), r.draw_ms === null ? '' : r.draw_ms.toFixed(1), r.fps === null ? '' : r.fps.toFixed(0), r.could.toFixed(0)]))].join('\n');
}
/* the finest square metre each solver shows at more than 20 frames a second */
export function finest(rows, kind) { const ok = rows.filter((r) => r.kind === kind && r.what === 'square' && (r.fps ?? r.could) > BENCH.enough); return ok.length ? ok[ok.length - 1] : null; }
