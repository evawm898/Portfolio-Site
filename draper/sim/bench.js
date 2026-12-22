/* draper/sim/bench.js — times the solver. Pure: the page adds drawing, tools/draper/bench.mjs runs it without a screen. */
import { benchScene, BENCH_EDGES } from './scenes.js';

export const BENCH = { substeps: 2, iterations: 10, damping: 4, warm: 8, frames: 40, enough: 20 };
const median = (v) => { const s = v.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const clock = () => (typeof performance !== 'undefined' ? performance.now() : preciseTime() * 1000);

/* a GPU that has gone away may never answer; JavaScript answers before this is even asked */
async function answered(work, ms = 10000) { let timer; try { return await Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms); })]); } finally { clearTimeout(timer); } }

/* make(kind, scene, options) → a solver. kinds: ['gpu', 'cpu'] or one of them. draw(sim): optional, called after every step.
   pause(): resolves when the browser is ready for the next frame. Stops trying larger cloth once a frame takes 150 ms.
   A solver that fails is left out from there on and noted in `failed`; the other one carries on. Returns { rows, failed }. */
export async function runBench({ materials, kinds, make, edges = BENCH_EDGES, show = null, draw = null, pause = null, onRow = () => {}, stop = () => false }) {
  const rows = [], failed = [], tired = new Set();
  for (const h of edges) {
    if (stop() || tired.size === kinds.length) break;
    const t0 = clock(), scene = benchScene({ materials, h }), build = clock() - t0; if (pause) await pause();
    for (const kind of kinds) {
      if (tired.has(kind) || stop()) continue;
      let sim = null; try {
        sim = await make(kind, scene, { collider: scene.body, iterations: BENCH.iterations, damping: BENCH.damping }); if (show) show(scene);
        const solve = [], paint = []; let from = 0;
        for (let k = 0; k < BENCH.warm + BENCH.frames; k++) {
          const a = clock(), work = sim.step(1 / 60, BENCH.substeps); if (work) await answered(work); const b = clock(); if (draw) draw(sim); const c = clock();
          if (pause) await pause(); if (k === BENCH.warm - 1) from = clock(); if (k >= BENCH.warm) { solve.push(b - a); paint.push(c - b); }
          if (k === BENCH.warm && b - a > 400) break;
        }
        const took = clock() - from, row = { kind, edge_mm: h * 1000, points: scene.cloth.n, triangles: scene.cloth.nt, solve_ms: median(solve), draw_ms: draw ? median(paint) : null, fps: pause ? (1000 * solve.length) / took : null, build_ms: build };
        row.could = 1000 / (row.solve_ms + (row.draw_ms ?? 0)); rows.push(row); onRow(row); if (row.solve_ms > 150) tired.add(kind);
      } catch (e) { tired.add(kind); failed.push(`${NAMES[kind]} stopped at ${(h * 1000).toFixed(0)} mm: ${e.message}`); } finally { if (sim?.destroy) sim.destroy(); }
    }
  }
  return { rows, failed };
}

export const NAMES = { gpu: 'WebGPU', cpu: 'JavaScript' };
export function benchText(rows, about = []) {
  const line = (c) => c.map((v, i) => String(v).padStart([7, 7, 10, 11, 9, 8, 9, 9][i])).join(' ');
  return [...about, 'Cloth: 1 m², half stiff woven, half soft knit, sewn, dropped over a 30 cm cylinder.', `Each frame: ${BENCH.substeps} substeps of ${BENCH.iterations} iterations. Median of ${BENCH.frames} frames.`, '',
    line(['edge mm', 'points', 'triangles', 'solver', 'solve ms', 'draw ms', 'fps shown', 'could do']),
    ...rows.map((r) => line([r.edge_mm.toFixed(0), r.points, r.triangles, NAMES[r.kind], r.solve_ms.toFixed(1), r.draw_ms === null ? '' : r.draw_ms.toFixed(1), r.fps === null ? '' : r.fps.toFixed(0), r.could.toFixed(0)]))].join('\n');
}
/* the finest cloth each solver shows at more than 20 frames a second */
export function finest(rows, kind) { const ok = rows.filter((r) => r.kind === kind && (r.fps ?? r.could) > BENCH.enough); return ok.length ? ok[ok.length - 1] : null; }
