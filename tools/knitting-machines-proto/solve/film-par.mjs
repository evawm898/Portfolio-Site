// the film (film.mjs) worked on by several threads: each has a run of moments, and sees the moments beside its own
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import { Film } from './film.mjs';
const meet = (I, n) => { const g = Atomics.load(I, 1); if (Atomics.add(I, 0, 1) === n - 1) { Atomics.store(I, 0, 0); Atomics.add(I, 1, 1); Atomics.notify(I, 1); } else while (Atomics.load(I, 1) === g) Atomics.wait(I, 1, g); };
// frames as a scene records them; opt: the film's settings; own: needle -> is it solved here; f.ports: [yarn, node, weight, x, y, z]
export function polish(frames, opt, sweeps, log = null, threads = 4) {
  const n = frames.length, B = new Int32Array(new SharedArrayBuffer(8)), X = frames.map(f => new SharedArrayBuffer(f.yarns.reduce((s, y) => s + y.n, 0) * 24)), out = new Array(n), cost = frames.map(f => f.yarns.reduce((s, y) => s + (y.fixed ? 0 : y.n), 0)), all = cost.reduce((a, b) => a + b, 0), cut = [0]; let c = 0, k = 1; cost.forEach((v, i) => { c += v; if (k < threads && c >= all * k / threads) { cut.push(i + 1); k++; } }); cut.push(n);
  return new Promise((done, fail) => { let left = threads; const bad = []; for (let t = 0; t < threads; t++) { const a = cut[t], b = cut[t + 1], lo = Math.max(0, a - 1), hi = Math.min(n, b + 1); const w = new Worker(new URL(import.meta.url), { workerData: { frames: frames.slice(lo, hi), X: X.slice(lo, hi), from: a - lo, to: b - lo, opt, sweeps, B, threads, t } });
    w.on('error', fail); w.on('message', m => { if (m.log) { if (log) log(m.log); return; } m.th.forEach((q, i) => { const f = frames[a + i]; let o = 0; const x = new Float64Array(X[a + i]); out[a + i] = { ...f, needles: f.needles.map((v, j) => ({ ...v, th: q[j] })), yarns: f.yarns.map(y => { const p = Float64Array.from(x.subarray(o * 3, (o + y.n) * 3)); o += y.n; return { ...y, p }; }) }; }); bad.push(...m.bad); if (!--left) { if (log) log('still touching at ' + (bad.sort((p, q) => p - q).join(' ') || 'none')); done(out); } }); } });
}
if (!isMainThread) {
  const { frames, X, from, to, opt, sweeps, B, threads, t } = workerData; const film = new Film(frames, { ...opt, shared: X.map(b => new Float64Array(b)), from, to }); film.own = q => !q.given; film.sync = () => meet(B, threads); film.sync();
  film.pull = w => { const i = film.w.indexOf(w), P = frames[i].ports, Y = w.X; if (P) for (const [s, n, k, x, y, z] of P) { const o = w.off[s] + n; if (!w.W[o]) continue; Y[o * 3] += (x - Y[o * 3]) * k; Y[o * 3 + 1] += (y - Y[o * 3 + 1]) * k; Y[o * 3 + 2] += (z - Y[o * 3 + 2]) * k; } };
  film.run(sweeps, (...a) => { if (t === 0 || a[0] === 'settled') parentPort.postMessage({ log: a.join(' ').slice(0, 300) }); }); film.w.forEach((w, i) => { if (film.mine(i)) w.gather(); });
  parentPort.postMessage({ th: frames.slice(from, to).map(f => f.needles.map(q => q.th)), bad: film.bad });
}
