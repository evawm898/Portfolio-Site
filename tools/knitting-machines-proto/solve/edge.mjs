// the edge of a plain fabric: the yarn arrives at the last needle, waits at its parked carrier, turns and goes back.
// Only the last needle (1) is solved; its neighbour (0) is the plain clip. Pass A goes to the edge, pass B away from it.
// One yarn makes a hairpin here: out along one course, a turn, back along the next.
import fs from 'node:fs'; import { P, EYE, HC, lift, drop, place } from './rig.mjs'; import { readClip } from '../../../knitting-machines-yarn.js';
import { Plain, Row } from './window.mjs'; import { Sim, Yarn, SEG } from './sim.mjs'; import { H0 } from './solve.mjs'; import { evenN, lengthOf } from './knit.mjs';
export const PARK = 1.6;                                            // the parked eyelet: this many pitches past the edge needle
export const TURN = 19, NT = 42, LAST = 17.5;                      // mm of yarn: the turn with the first loop back; a row's last loop
const HANG = 0.015;                                                // the take-down's pull on the edge loops, mm a sweep
const rev = q => { const o = []; for (let i = q.length / 3 - 1; i >= 0; i--) o.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); return o; };
const ease = f => { f = Math.min(1, Math.max(0, f)); return f * f * (3 - 2 * f); };
export function run({ clip, cycles = 1, rec = 5, iters = 16, dt = 0.01, from = null, log = console.log }) {
  const plain = new Plain(clip), E = 1, S = SEG, passes = []; for (let i = 0; i < cycles; i++) passes.push({ dir: 1 }, { dir: -1 });
  const row = new Row({ plain, n: 2, passes }), needles = [0, 1].map(k => ({ id: 'F' + k, k, bed: 'F', x: k * P }));
  const L0 = lengthOf(Array.from(row.at(0, 1, 0))), arc = (a, b) => { const q = [], m = 12; for (let i = 1; i < m; i++) { const s = i / m; q.push(a[0] + 1.3 * Math.sin(Math.PI * s), a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s); } return q; };
  // links: [0, S] needle 0 out, [S, 2S] needle 1 out, [2S, 2S + NT] the turn and needle 1 back, then needle 0 back
  const marks = c => [{ c, k: 0, a: 0, b: S }, { c, k: 1, a: S, b: 2 * S }, { c: c + 1, k: 1, a: 2 * S, b: 2 * S + NT }, { c: c + 1, k: 0, a: 2 * S + NT, b: 3 * S + NT }];
  const hairpin = (c, t, given) => {                               // course c (made going out) and c + 1 (made coming back)
    const A = [0, 1].map(k => Array.from(row.at(c, k, t))), B = [0, 1].map(k => rev(Array.from(row.at(c + 1, k, t))));
    const turn = evenN([...A[1].slice(-3), ...arc(A[1].slice(-3), B[1].slice(0, 3)), ...B[1]], NT), y = new Yarn('h' + c, [...A[0], ...A[1].slice(3), ...turn.slice(3), ...B[0].slice(3)]);
    y.c = c; y.hold = given; y.marks = marks(c); y.span(2 * S, 2 * S + NT, given ? lengthOf(turn) : TURN); return y;
  };
  const setGiven = (y, t) => { for (const m of y.marks) { if (m.k !== 0) continue; const q = row.at(m.c, 0, t); if (!q) continue; const n = m.b - m.a, r = m.c > y.c; for (let i = 0; i <= n; i++) { const j = r ? n - i : i; y.put(m.a + i, [q[j * 3], q[j * 3 + 1], q[j * 3 + 2]]); y.given[m.a + i] = 1; } } };
  // the oldest hairpin only hangs there and goes down with the fabric: the shape the solved ones end up with
  const old = hairpin(-5, 0, true); if (from) { old.p.set(from.old.p); old.rest.set(from.old.rest); } old.given.fill(1); const old0 = Float64Array.from(old.p);
  // where the last run ended is where this one begins: the edge repeats every two passes
  const again = q => { const y = new Yarn('h' + q.c, q.p); y.c = q.c; y.marks = q.marks.map(m => ({ ...m })); y.rest = Float64Array.from(q.rest); return y; };
  const yarns = [old, ...(from ? from.free.map(again) : [hairpin(-3, 0, false), hairpin(-1, 0, false)])], sim = new Sim({ needles, yarns, bed: 'FB', iters }); let cur = null;
  sim.drive = t => {
    const { p, d, X } = row.pass(t), xi = k => row.xi(t, k); for (const q of needles) q.u = lift(xi(q.k)); sim.eyeAt = [Math.min(X, E + PARK) * P, EYE.y, EYE.z];
    for (let i = 0; i < old.n; i++) old.p[i * 3 + 1] = old0[i * 3 + 1] - (p % 2) * HC - drop(d * (X - place(old0[i * 3] / P + 6, 8) + 6));     // (needle 1 is the last of a long row)
    // going out: the new yarn enters the window behind needle 0's loop
    if (d > 0 && (!cur || cur.c !== p + 1) && X > 0.62) {
      const q = Array.from(row.at(p + 1, 0, t)), e = sim.eyeAt, s = q.slice(-3), m = Math.max(2, Math.round(Math.hypot(e[0] - s[0], e[1] - s[1], e[2] - s[2]) / H0)); for (let i = 1; i <= m; i++) for (let c = 0; c < 3; c++) q.push(s[c] + (e[c] - s[c]) * i / m);
      cur = new Yarn('h' + (p + 1), q, { lock: S }); cur.c = p + 1; cur.marks = [{ c: p + 1, k: 0, a: 0, b: S }]; cur.rest.fill(-1); cur.eye = e; sim.yarns.push(cur); while (sim.yarns.length > 4) sim.yarns.splice(1, 1);
    }
    if (cur && cur.eye) {
      const made = cur.marks.some(m => m.k === 1 && m.c === p + 1);
      if (d > 0) { cur.eye = sim.eyeAt; if (!made && xi(1) >= 2.4) { const a = cur.lock; if (cur.take((E + 0.5) * P)) { cur.marks.push({ c: p + 1, k: 1, a, b: cur.lock }); cur.last = { a, b: cur.lock, L: cur.len(a, cur.lock), t }; } } }
      else {
        if (X > E - 0.605) cur.eye = sim.eyeAt; else {              // past the last needle but one, the plain neighbour draws the yarn
          const g = row.at(p + 1, 0, t), e = [g[g.length - 3], g[g.length - 2], g[g.length - 1]];
          if (!cur.cut) { let i = cur.n - 2; while (i > cur.lock && cur.p[i * 3] < e[0]) i--; cur.pin.delete(cur.n - 1); cur.p = Float64Array.from([...cur.p.subarray(0, (i + 1) * 3), ...e]); cur.n = i + 2; cur.given = cur.given.slice(0, cur.n); cur.rest = cur.rest.slice(0, cur.n - 1); cur.cut = true; } cur.eye = e; }
        // the first loop back takes the turn with it; its slack is drawn in while the row goes on
        if (!made && xi(1) >= 2.4) {
          const a = cur.lock; cur.takeAs(Array.from(cur.p.subarray(a * 3, cur.n * 3)), cur.n, NT); cur.marks.push({ c: p + 1, k: 1, a, b: cur.lock }); cur.turn = { a, b: cur.lock, L: cur.len(a, cur.lock), t }; cur.pin.clear(); cur.eye = null; const g = rev(row.at(p + 1, 0, t)), l = cur.lock;
          cur.p = Float64Array.from([...cur.p.subarray(0, l * 3), ...g]); cur.n = cur.p.length / 3; cur.lock = cur.n - 1; const G = new Uint8Array(cur.n); G.set(cur.given.subarray(0, l)); G.fill(1, l); cur.given = G; const r = new Float64Array(cur.n - 1); r.set(cur.rest.subarray(0, l)); for (let i = l; i < cur.n - 1; i++) r[i] = cur.seg(i); cur.rest = r; cur.marks.push({ c: p + 1, k: 0, a: l, b: cur.n - 1 });
        }
      }
    }
    for (const y of sim.yarns) {
      if (y.last && t - y.last.t < 3) { const q = y.last, h = Math.round((q.b - q.a) / 2), w = Math.max(4, q.L - L0 / 2); y.span(q.a, q.a + h, L0 / 2); y.span(q.a + h, q.b, w + (LAST - L0 / 2 - w) * ease((t - q.t) / 2.2)); }
      if (y.turn && t - y.turn.t < 3) { const q = y.turn; y.span(q.a, q.b, q.L + (TURN - q.L) * ease((t - q.t) / 2.2)); }
      if (!y.hold) setGiven(y, t);
    }
    needles[0].th = plain.th(xi(0));
  };
  // the inner half of an edge loop is drawn towards the plain shape, matched along the yarn from the inner side; the
  // outer half and the turn find their own
  sim.pulls = t => { const g = []; for (const y of sim.yarns) { if (y.hold) continue; for (const m of y.marks) { if (m.k !== 1) continue; const q = row.at(m.c, 1, t); if (!q) continue; const back = m.c > y.c, n = m.b - m.a; let s = 0;
    for (let h = 0; h <= n; h++) { const i = back ? m.b - h : m.a + h; if (h) s += y.rest[back ? i : i - 1]; const u = s / L0 * S; if (u > 0.62 * S) break; const j = Math.min(S - 1, Math.floor(u)), f = u - j, w = u < 0.4 * S ? 2 : 2 * (0.62 * S - u) / (0.22 * S); g.push([y, i, w, q[j * 3] + (q[j * 3 + 3] - q[j * 3]) * f, q[j * 3 + 1] + (q[j * 3 + 4] - q[j * 3 + 1]) * f, q[j * 3 + 2] + (q[j * 3 + 5] - q[j * 3 + 2]) * f]); } } } return g; };
  sim.hangs = () => sim.yarns.flatMap(y => y.hold ? [] : y.marks.filter(m => m.k === 1).map(m => [y, m.a, m.b, HANG]));
  const frames = [], T0 = Date.now(); for (let i = 0; i < 80; i++) sim.step(0); sim.worst = { yy: 0, ys: 0 };
  let c = 0; while (sim.t < row.end - 1e-9) { sim.step(dt); if (sim.due(++c, rec)) frames.push({ ...sim.snap(), pass: row.pass(sim.t), eye: sim.eyeAt.slice() }); if (c % 400 === 0) { log('t', sim.t.toFixed(2), 'pass', row.pass(sim.t).p + 1, 'X', row.pass(sim.t).X.toFixed(2), 'worst', sim.worst.yy.toFixed(3), sim.worst.ys.toFixed(3), 'nodes', sim.w.N, ((Date.now() - T0) / 1000).toFixed(0) + 's', needles.map(q => q.th.toFixed(1)).join(' ')); sim.worst = { yy: 0, ys: 0 }; } }
  const pack = y => ({ c: y.c - 2 * cycles, p: Array.from(y.p.subarray(0, y.n * 3)), rest: Array.from(y.rest.subarray(0, y.n - 1)), marks: y.marks.map(m => ({ ...m, c: m.c - 2 * cycles })) }), end = { free: sim.yarns.slice(-2).map(pack), old: pack(sim.yarns[sim.yarns.length - 3]) };
  return { frames, row, end };
}
export const save = (file, frames) => fs.writeFileSync(file, JSON.stringify(frames.map(f => ({ ...f, needles: f.needles.map(q => ({ ...q, u: +q.u.toFixed(4), th: +q.th.toFixed(4) })), yarns: f.yarns.map(y => ({ ...y, p: Array.from(y.p, v => +v.toFixed(3)), rest: Array.from(y.rest, v => +v.toFixed(4)), given: Array.from(y.given) })) }))));
if (process.argv[1].endsWith('edge.mjs')) {
  const [, , clipFile, out, state] = process.argv, clip = readClip(JSON.parse(fs.readFileSync(clipFile))), from = state && fs.existsSync(state) ? JSON.parse(fs.readFileSync(state)) : null;
  const { frames, end } = run({ clip, from }); save(out, frames); if (state) fs.writeFileSync(state, JSON.stringify(end)); console.log(frames.length, 'moments', from ? 'from the last state' : 'from the start');
}
