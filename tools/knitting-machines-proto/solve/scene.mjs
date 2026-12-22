// a stretch of the machine where the needles do not all knit plainly: a few needles, on one bed or both, between plain
// neighbours whose yarn is given (the plain clip), so what is solved here meets the plain fabric exactly.
//
// A scene is a list of passes. Each pass lays yarn (every needle in it knits, tucks or misses) or lays none (loops
// change needle). Time is the carriage's place, in needle pitches, counted on from pass to pass. Course names are the
// yarn passes that made them: 1, 2, ... are knitted here; 0, -1, -2, ... hang from the start.
import fs from 'node:fs'; import { P, GAP, S45, EYE, HC, RACK0, drop, leafOpen, DO } from './rig.mjs';
import { readClip } from '../../../knitting-machines-yarn.js'; import { Plain, XA, XB } from './window.mjs'; import { Sim, Yarn, SEG } from './sim.mjs'; import { H0 } from './solve.mjs'; import { lengthOf } from './knit.mjs';
export const rev = q => { const o = []; for (let i = q.length / 3 - 1; i >= 0; i--) o.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); return o; };
export const ease = f => { f = Math.min(1, Math.max(0, f)); return f * f * (3 - 2 * f); };
export class Scene {
  // n: needles along the front bed, 0 and n - 1 given; needles: all of them, { id, bed, k }; passes: [{ d, op(id), yarn,
  // span }]; below: how many courses hang, the lowest given; guide(c, id, side): how strongly a loop's half
  // is drawn towards the plain shape
  constructor({ clip, n, needles = null, passes, below = 4, guide = () => 0, hang = 0.015, iters = 16, dt = 0.01, rec = 5, seg = SEG, ...sim }) {
    Object.assign(this, { n, passes, guide, hang, dt, rec, S: seg }); this.plain = clip instanceof Plain ? clip : new Plain(typeof clip === 'string' ? readClip(JSON.parse(fs.readFileSync(clip))) : clip);
    this.needles = (needles || Array.from({ length: n }, (_, k) => ({ id: 'F' + k, bed: 'F', k }))).map(q => ({ ...q, x: q.k * P + (q.bed === 'B' ? RACK0 : 0) }));
    let t = 0, c = 0; for (const p of passes) { p.t0 = t; p.c0 = c; if (p.yarn !== false) c++; p.span ??= n - 1 + XB - XA; t += p.span; } this.end = t;
    // the fabric as it hangs at the start
    const old = []; for (let j = below; j >= 0; j--) { const q = []; for (let k = 0; k < n; k++) q.push(...Array.from(this.given(-j, k, 0)).slice(k ? 3 : 0)); const y = new Yarn('c' + -j, q); y.c = -j; y.marks = Array.from({ length: n }, (_, k) => ({ c: -j, id: 'F' + k, k, a: k * SEG, b: (k + 1) * SEG })); y.hold = j === below; old.push(y); }
    this.L0 = lengthOf(Array.from(this.given(0, 1, 0))); const lowest = old[0], low0 = Float64Array.from(lowest.p); lowest.given.fill(1);
    this.sim = new Sim({ needles: this.needles, yarns: old, bed: 'FB', iters, ...sim }); const s = this.sim; this.old = old;
    s.drive = t => {
      const p = this.pass(t), X = this.X(p, t); this.now = { p, X, t };
      for (const q of this.needles) { q.x = q.k * P + (q.bed === 'B' ? RACK0 + this.rack(t) * P : 0); q.u = this.height(q, p, t); q.leaf = leafOpen(q.u); }
      for (let i = 0; i < lowest.n; i++) lowest.p[i * 3 + 1] = low0[i * 3 + 1] - p.c0 * HC - (p.yarn === false ? 0 : drop(p.d * (X - low0[i * 3] / P)));
      s.eyeAt = p.yarn === false ? null : [Math.min(n - 1 + 5, Math.max(-5, X)) * P, EYE.y, EYE.z];
      if (p.yarn !== false) this.feed(p, t, X); this.solids && (s.solids = this.solids(t));
      // the next needles draw a loop's slack in while the row goes on
      for (const y of s.yarns) for (const m of y.marks) if (m.op && t - m.t < 2.6) { const L = this.want ? this.want(m) : m.op === 'K' ? this.L0 : null; if (L && L < m.L) y.span(m.a, m.b, m.L + (L - m.L) * ease((t - m.t) / 2.4)); }
      for (const y of s.yarns) if (!y.hold) this.setGiven(y, t);
      for (const q of this.needles) if (this.isGiven(q)) q.th = this.plain.th(p.yarn === false ? XA : this.xi(q, p, X)); this.each && this.each(t, p, X);
    };
    s.before = t => this.tension(t); s.pulls = t => this.pulls(t); s.hangs = () => s.yarns.flatMap(y => y.hold ? [] : [[y, 0, Math.min(y.lock, y.n - 1), this.hang]]);
  }
  isGiven(q) { return q.bed === 'F' && (q.k === 0 || q.k === this.n - 1); }
  pass(t) { const P = this.passes; let i = 0; while (i < P.length - 1 && t >= P[i + 1].t0) i++; return P[i]; }
  X(p, t) { const s = t - p.t0 + XA; return p.d > 0 ? s : this.n - 1 - s; }
  xi(q, p, X) { return p.d * (X - q.x / P); }
  rack(t) { return this.racks ? this.racks(t) : 0; }
  op(q, p) { return p.op?.(q.id) || (q.bed === 'F' && p.yarn !== false ? 'K' : '-'); }
  height(q, p, t) { return DO[this.op(q, p)](this.xi(q, p, this.X(p, t))); }
  // plain fabric: course c at front needle k
  given(c, k, t) {
    const p = this.pass(t), age = p.c0 + 1 - c; if (age < 0) return null; const q = p.yarn === false ? this.plain.piece(age, XA, 1) : this.plain.piece(age, p.d * (this.X(p, t) - k), p.d); if (!q) return null;
    const o = Float64Array.from(q); for (let i = 0; i < o.length; i += 3) o[i] += k * P; return o;
  }
  setGiven(y, t) { for (const m of y.marks) { if (m.k !== 0 && m.k !== this.n - 1 || m.id[0] !== 'F') continue; const q = this.given(m.c, m.k, t); if (!q) continue; const n = m.b - m.a; for (let i = 0; i <= n; i++) { const j = m.back ? n - i : i; y.put(m.a + i, [q[j * 3], q[j * 3 + 1], q[j * 3 + 2]]); y.given[m.a + i] = 1; } } }
  // the yarn of this pass: it comes in behind the given needle, each needle takes its stretch as its cam lets go of it,
  // and past the last one the plain neighbour draws it on
  feed(p, t, X) {
    const s = this.sim, { n } = this, d = p.d, c = p.c0 + 1, first = d > 0 ? 0 : n - 1, last = d > 0 ? n - 1 : 0; let y = s.yarns.find(q => q.c === c);
    const lay = q => d > 0 ? Array.from(q) : rev(q);
    if (!y) {
      if (d * (X - first) < 0.62) return; const q = lay(this.given(c, first, t)), e = s.eyeAt, a = q.slice(-3), m = Math.max(2, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) / H0)); for (let i = 1; i <= m; i++) for (let k = 0; k < 3; k++) q.push(a[k] + (e[k] - a[k]) * i / m);
      y = new Yarn('c' + c, q, { lock: SEG }); y.c = c; y.marks = [{ c, id: 'F' + first, k: first, a: 0, b: SEG, back: d < 0 }]; y.rest.fill(-1); y.eye = e; y.todo = this.needles.filter(q => !this.isGiven(q) && this.op(q, p) !== '-').sort((a, b) => d * (a.x - b.x)); s.yarns.push(y);
    }
    if (!y.eye) return;
    if (d * (X - last) > -0.395) {
      const g = lay(this.given(c, last, t)), e = g.slice(0, 3); if (!y.cut) { let i = y.n - 2; while (i > y.lock && d * (y.p[i * 3] - e[0]) > 0) i--; y.pin.delete(y.n - 1); y.p = Float64Array.from([...y.p.subarray(0, (i + 1) * 3), ...e]); y.n = i + 2; y.given = y.given.slice(0, y.n); y.rest = y.rest.slice(0, y.n - 1); y.cut = true; } y.eye = e;
    } else y.eye = s.eyeAt;
    while (y.todo.length && this.xi(y.todo[0], p, X) >= 2.4) {
      const q = y.todo.shift(), nx = y.todo[0] ? y.todo[0].x : last * P, end = !y.todo.length, a = y.lock, op = this.op(q, p);
      const len = (j => { let L = 0; const xb = (q.x + nx) / 2; for (let i = a; i < y.n - 1; i++) { if (!end && (y.p[i * 3] - xb) * (y.p[i * 3 + 3] - xb) <= 0) break; L += y.seg(i); } return L; })(), m = op === 'K' ? SEG : Math.max(8, Math.round(len / H0));
      if (!end) { if (!y.take((q.x + nx) / 2, m)) { y.todo.unshift(q); break; } }
      else { y.takeAs(Array.from(y.p.subarray(a * 3, y.n * 3)), y.n, m); y.pin.clear(); y.eye = null; const g = lay(this.given(c, last, t)), l = y.lock; y.p = Float64Array.from([...y.p.subarray(0, l * 3), ...g]); y.n = y.p.length / 3; y.lock = y.n - 1; const G = new Uint8Array(y.n); G.set(y.given.subarray(0, l)); G.fill(1, l); y.given = G; const r = new Float64Array(y.n - 1); r.set(y.rest.subarray(0, l)); for (let i = l; i < y.n - 1; i++) r[i] = y.seg(i); y.rest = r; }
      const mk = { c, id: q.id, k: q.k, a, b: a + m, back: d < 0, op, L: y.len(a, a + m), t }; y.marks.push(mk); if (end) y.marks.push({ c, id: 'F' + last, k: last, a: y.lock - SEG, b: y.lock, back: d < 0 });
    }
  }
  // a needle draws no more yarn than it does in plain knitting, and a little: old loops that drop away early do not
  // pull the new yarn down with them
  tension(t) {
    const { p, X } = this.now, y = this.sim.yarns.find(q => q.eye); if (!y) return; y.tight = 0; let i = y.lock;
    for (let j = 0; j < y.todo.length; j++) {
      const q = y.todo[j], xi = this.xi(q, p, X), nx = y.todo[j + 1]; if (xi < -0.38 || (!nx && !y.cut)) break; const xb = nx ? (q.x + nx.x) / 2 : null, a = i; let L = 0;
      while (i < y.n - 1 && (xb == null || (y.p[i * 3] - xb) * (y.p[i * 3 + 3] - xb) > 0)) L += y.seg(i++); if (i >= y.n - 1 && xb != null) break;
      const most = this.most ? this.most(q, p, xi) : lengthOf(Array.from(this.plain.piece(0, Math.min(2.4, xi), 1))) + 0.8, f = Math.max(0.975, Math.min(1, most / L)); for (let k = a; k < i; k++) y.rest[k] = y.seg(k) * f; y.tight = i;
    }
  }
  // loops that go on as in plain fabric are drawn towards it, matched along the yarn from the side they share with it
  pulls(t) {
    const g = [], L = this.L0, S = SEG;
    for (const y of this.sim.yarns) { if (y.hold) continue; for (const m of y.marks) {
      if (m.k === 0 || m.k === this.n - 1 || m.id[0] !== 'F') continue; const wl = this.guide(m.c, m.id, -1, t), wr = this.guide(m.c, m.id, 1, t); if (!wl && !wr) continue; const q = this.given(m.c, m.k, t); if (!q) continue; const n = m.b - m.a;
      for (const [w, side] of [[wl, -1], [wr, 1]]) { if (!w) continue; const from = (side < 0) !== !!m.back ? 1 : -1; let s = 0;                 // (from this side of the loop inwards)
        for (let h = 0; h <= n; h++) { const i = from > 0 ? m.a + h : m.b - h; if (h) s += y.rest[from > 0 ? i - 1 : i]; const u = s / L * S; if (u > S / 2) break; const v = side < 0 ? u : S - u, j = Math.min(S - 1, Math.floor(v)), f = v - j; g.push([y, i, w * (u > 0.4 * S ? (S / 2 - u) / (0.1 * S) + 0.05 : 1), q[j * 3] + (q[j * 3 + 3] - q[j * 3]) * f, q[j * 3 + 1] + (q[j * 3 + 4] - q[j * 3 + 1]) * f, q[j * 3 + 2] + (q[j * 3 + 5] - q[j * 3 + 2]) * f]); } }
    } } if (this.tug) this.tug(t, g); return g;
  }
  // a loop with more (or less) yarn in it than plain knitting puts there, from the start
  long(c, id, L) { const y = this.sim.yarns.find(q => q.c === c), m = y.marks.find(q => q.id === id); this.more ||= []; this.more.push([y, m, L]); }
  // the fabric's pull on a loop that lies over needle q. min: it is held at least this far out from the bed (while the
  // needle lets it go, the loop's other leg keeps it from riding down with the needle); max: at most this far (while the
  // needle comes up through it, the take-down keeps it from riding up)
  hold(g, c, id, q, { min = -99, max = 99 }, w = 6, reach = [-1.4, 0.9]) {
    const y = this.sim.yarns.find(v => v.c === c), m = y && y.marks.find(v => v.id === id); if (!m) return; const sd = q.bed === 'F' ? 1 : -1;
    for (let i = m.a; i <= m.b; i++) { const [X, Y, Z0] = y.at(i), dx = (X - q.x) * sd, Z = q.bed === 'F' ? Z0 : -GAP - Z0, a = (Y - Z) * S45, b = (Y + Z) * S45; if (dx < reach[0] || dx > reach[1] || b < -0.2 || (a >= min && a <= max)) continue; const d = ((a < min ? min : max) - a) * S45; g.push([y, i, w, null, Y + d, q.bed === 'F' ? Z0 - d : Z0 + d]); }
  }
  // where a solved stretch meets the plain neighbour's, its first few points leave the joint the way they do in plain
  // knitting: [yarn, node, weight, x, y, z]
  ports(t, D = 3.4, K = 0.5) {
    const out = [], n = this.n; this.sim.yarns.forEach((y, s) => {
      if (y.hold) return; const ends = [], { p } = this.now, cur = y.eye;
      for (const m of y.marks) for (const [k, side] of [[1, -1], [n - 2, 1]]) if (m.k === k && m.id === 'F' + k && (!m.op || m.op === 'K')) ends.push([m.c, k, (side < 0) !== !!m.back ? m.a : m.b, (side < 0) !== !!m.back ? 1 : -1, side]);
      if (cur && y.lock < y.n - 3 && y.todo[0] && y.lock === SEG) { const k = p.d > 0 ? 1 : n - 2; if (y.todo[0].id === 'F' + k && this.op(y.todo[0], p) === 'K') ends.push([y.c, k, y.lock, 1, -p.d]); }
      for (const [c, k, a, d, side] of ends) { let q = this.given(c, k, t); if (!q) continue; if (side > 0) q = rev(q); const o = [0, 1, 2].map(i => y.p[a * 3 + i] - q[i]); let l = 0, j = 0, acc = 0; const sg = i => Math.hypot(q[i * 3 + 3] - q[i * 3], q[i * 3 + 4] - q[i * 3 + 1], q[i * 3 + 5] - q[i * 3 + 2]);
        for (let h = 1; h < 12; h++) { const i = a + d * h; if (i < 0 || i >= y.n) break; l += y.seg(d > 0 ? i - 1 : i); if (l > D) break; while (j < q.length / 3 - 2 && acc + sg(j) < l) acc += sg(j++); const f = (l - acc) / (sg(j) || 1), u = 1 - l / D; out.push([s, i, K * u * u, ...[0, 1, 2].map(e => o[e] + q[j * 3 + e] + (q[j * 3 + 3 + e] - q[j * 3 + e]) * f)]); } }
    }); return out;
  }
  run({ log = null, until = Infinity } = {}) {
    const s = this.sim, frames = [], T0 = Date.now(); for (let i = 0; i < 80; i++) { for (const [y, m, L] of this.more || []) y.span(m.a, m.b, this.L0 + (L - this.L0) * Math.min(1, i / 40)); s.step(0); } s.worst = { yy: 0, ys: 0 }; let c = 0;
    const snap = () => { const f = s.snap(), { p, X } = this.now; f.pass = { p: this.passes.indexOf(p), d: p.d, X }; f.eye = s.eyeAt; f.ports = this.ports(s.t); f.yarns.forEach((y, i) => { const o = s.yarns[i]; y.c = o.c; y.fixed = !!o.hold; y.cut = !!o.cut; y.todo = o.eye ? o.todo.map(q => ({ id: q.id, op: this.op(q, p), xi: this.xi(q, p, X), x: q.x })) : null; }); f.needles.forEach((q, i) => { q.k = this.needles[i].k; q.given = this.isGiven(this.needles[i]); }); return f; };
    s.due(0, this.rec); frames.push(snap());
    while (s.t < Math.min(until, this.end) - 1e-9) { s.step(this.dt); if (s.due(++c, this.rec)) frames.push(snap()); if (log && c % 200 === 0) { log('t', s.t.toFixed(2), 'pass', this.passes.indexOf(this.now.p) + 1, 'X', this.now.X.toFixed(2), 'worst', s.worst.yy.toFixed(3), s.worst.ys.toFixed(3), 'nodes', s.w.N, ((Date.now() - T0) / 1000).toFixed(0) + 's', this.needles.map(q => q.th.toFixed(1)).join(' ')); s.worst = { yy: 0, ys: 0 }; } }
    return frames;
  }
}
export const save = (file, frames) => fs.writeFileSync(file, JSON.stringify(frames.map(f => ({ ...f, needles: f.needles.map(q => ({ ...q, u: +q.u.toFixed(4), th: +q.th.toFixed(4) })), yarns: f.yarns.map(y => ({ ...y, p: Array.from(y.p, v => +v.toFixed(3)), rest: Array.from(y.rest, v => +v.toFixed(4)), given: Array.from(y.given) })) }))));
