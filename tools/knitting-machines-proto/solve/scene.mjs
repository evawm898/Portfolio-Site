// a stretch of the machine where the needles do not all knit plainly: a few needles, on one bed or both, between plain
// neighbours whose yarn is given (the plain clip), so what is solved here meets the plain fabric exactly.
//
// A scene is a list of passes. Each pass lays yarn (every needle in it knits, tucks or misses) or lays none (loops
// change needle). A yarn comes in behind the plain neighbour on one side and goes out behind the one on the other; or its
// carrier waits somewhere (from) and stops somewhere (to), and the yarn turns there: the same yarn makes the next row. Time is the carriage's place, in needle pitches, counted on from pass to pass. Course names are the
// yarn passes that made them: 1, 2, ... are knitted here; 0, -1, -2, ... hang from the start.
import fs from 'node:fs'; import { P, EYE, HC, GAP, RACK0, BEDS, offBed, leafOpen, heightAt } from './rig.mjs';
import { readClip, racked, gives, drop, XA, XB } from '../../../knitting-machines-yarn.js'; import { Plain } from './window.mjs'; import { Sim, Yarn, SEG } from './sim.mjs'; import { H0 } from './solve.mjs'; import { lengthOf } from './knit.mjs';
export const rev = q => { const o = []; for (let i = q.length / 3 - 1; i >= 0; i--) o.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); return o; };
export const ease = f => { f = Math.min(1, Math.max(0, f)); return f * f * (3 - 2 * f); };
const STILL = 20;
// a pass may lay more than one yarn (plus: [{ by, from, to, off, only }]): the others' courses are named PLY higher than the pass's own
export const PLY = 100, base = c => c >= PLY / 2 ? c - PLY : c;
export class Scene {
  // (bare: the needles start empty, and the scene is the whole bed; a number: the courses made before the first knitted one. clamp(pass, carrier):
  // where the yarn's end is held. turn: where a carrier stops, the last needle's stretch ends this many pitches past it)
  // n: needles along the front bed, 0 and n - 1 given; needles: all of them, { id, bed, k }; passes: [{ d, op(id), yarn,
  // span, by: the carrier's name, from, to: where its eyelet waits and stops, in pitches (none: it runs in and out past
  // the plain neighbours) }]; below: how many courses hang below the needles' own, free: how many of all these are solved (the others are
  // given: plain fabric); guide(c, id, side): how strongly a loop's half is drawn towards the plain shape; still(c, id, t,
  // side): 1 while nothing has been done to a loop yet (it is held to its plain shape, so that a scene starts as plain fabric), 0 once it is let go;
  // shapes(c, id, t): what the upper half of a loop looks like that is not (or no longer) on a front needle of its own:
  // [[weight, needle, mm to the right, links either side of its head], ...]: the shape it has in plain knitting on that needle; on a back
  // needle that is the mirror image. 'F2*': the mirror image at a front needle's place (a loop the upper bed has knocked over hangs so)
  constructor({ clip, n, needles = null, passes, bare = false, start = null, carrier = null, clamp = null, turn = 0.5, below = 5, free = 2, guide = () => 0, still = null, shapes = null, hang = 0.015, iters = 16, dt = 0.01, rec = 5, seg = SEG, beds = null, ...sim }) {
    Object.assign(this, { n, passes, guide, still, shapes, hang, dt, rec, carrier, S: seg, bare: bare || (start ? 'whole' : false), clamp, turn, start }); this.plain = clip instanceof Plain ? clip : new Plain(typeof clip === 'string' ? readClip(JSON.parse(fs.readFileSync(clip))) : clip);
    this.needles = (needles || Array.from({ length: n }, (_, k) => ({ id: 'F' + k, bed: 'F', k }))).map(q => ({ ...q, x: q.k * P + (q.bed === 'F' ? 0 : RACK0) })); this.upper = this.needles.some(q => q.bed === 'U'); this.beds = beds || (this.upper ? 'FBU' : 'FB');
    let t = 0, c = 0; let r = 0; passes.forEach((p, i) => { p.i = i; p.t0 = t; p.c0 = c; p.r0 = r; p.d ??= 1; if (p.rack) { p.yarn = false; r = p.rack[1]; p.span ??= 2.4; } if (p.yarn !== false) c++; p.span ??= n - 1 + (p.xb ?? XB) - XA; t += p.span; }); this.end = t; this.open = {};
    // the fabric as it hangs at the start
    const old = []; if (start) this.begin(old, below, free, carrier); else if (!bare) for (let j = below; j >= 0; j--) { const q = []; for (let k = 0; k < n; k++) q.push(...Array.from(this.given(-j, k, 0)).slice(k ? 3 : 0)); const y = new Yarn('c' + -j, q); y.c = -j; y.d = 1; y.marks = Array.from({ length: n }, (_, k) => ({ c: -j, id: 'F' + k, k, a: k * SEG, b: (k + 1) * SEG })); y.hold = j >= free; if (y.hold) y.given.fill(1); old.push(y); }
    this.L0 = lengthOf(Array.from(this.plain.piece(1, XA, 1)));
    this.sim = new Sim({ needles: this.needles, yarns: old, bed: this.beds, iters, ...sim }); const s = this.sim; this.old = old;
    s.drive = t => {
      const p = this.pass(t), X = this.X(p, t); this.now = { p, X, t };
      for (const q of this.needles) { q.x = q.k * P + (q.bed === 'F' ? 0 : RACK0 + this.rack(t) * P); q.u = this.height(q, p, t); q.leaf = leafOpen(q.u); }
      s.eyeAt = p.yarn === false ? null : this.eyeOf(p, p, X);
      for (const f of this.feeds(p)) this.feed(p, t, X, f); this.solids && (s.solids = this.solids(t));
      // the next needles draw a loop's slack in while the row goes on
      for (const y of s.yarns) for (const m of y.marks) if (m.op && t - m.t < 2.6) { const L = this.want ? this.want(m) : m.op === 'K' ? this.L0 : null; if (L && L < m.L) y.span(m.a, m.b, m.L + (L - m.L) * ease((t - m.t) / 2.4)); }
      for (const [c, id, L, t0, t1, from] of this.more || []) if (t > t0 && t < t1 + 0.1) { const [y, m] = this.loop(c, id); if (m) y.span(m.a, m.b, from + (L - from) * ease((t - t0) / (t1 - t0))); }
      for (const y of s.yarns) this.setGiven(y, t);
      for (const q of this.needles) if (this.isGiven(q)) q.th = this.plain.th(p.yarn === false || this.op(q, p) === 'H' ? XA : this.xi(q, p, X)); this.each && this.each(t, p, X);
    };
    s.before = t => this.tension(t); s.pulls = t => this.pulls(t); s.hangs = () => s.yarns.flatMap(y => y.hold ? [] : [[y, 0, Math.min(y.lock, y.n - 1), this.hang]]);
  }
  // the whole bed with the fabric that hangs from it: start(c, k) is course c's stretch at needle k, left to right, SEG links (the edge needles'
  // with the turn to the next course). The courses from `free` down stay as they are. carrier: { by, at }: where the eyelet waits; the top course's
  // yarn runs on to it from the edge on that side
  begin(old, below, free, carrier) {
    // (one yarn through all of it, from the lowest course up: each course turns at the edge into the next, the top one ends on the carrier's side)
    const { n } = this, by = carrier.by || 'A', left = carrier.at < 0, q = [], marks = [], fixed = []; this.first = {};
    for (let j = below; j >= 0; j--) {
      const back = (j % 2 === 0) === left, row = []; for (let k = 0; k < n; k++) { const g = Array.from(this.start(-j, k)); (this.first[-j] ||= [])[k] = g; row.push(...g.slice(k ? 3 : 0)); }
      const at = q.length ? q.length / 3 - 1 : 0, pts = back ? rev(row) : row; q.push(...pts.slice(q.length ? 3 : 0));
      for (let k = 0; k < n; k++) marks.push({ c: -j, id: 'F' + k, k, a: at + (back ? n - 1 - k : k) * SEG, b: at + (back ? n - k : k + 1) * SEG, ...(back ? { back: true } : {}) });
      if (j >= free) fixed.push([at, at + n * SEG]);
    }
    const lock = q.length / 3 - 1, co = carrier.off || [0, 0, 0], e = [carrier.at * P + co[0], EYE.y + co[1], EYE.z + co[2]], a = q.slice(-3), m = Math.max(2, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) / H0)); for (let i = 1; i <= m; i++) for (let k = 0; k < 3; k++) q.push(a[k] + (e[k] - a[k]) * i / m);
    const y = new Yarn('y' + by, q, { lock }); for (let i = lock; i < y.n - 1; i++) y.rest[i] = -1; for (const [a, b] of fixed) y.given.fill(1, a, b + 1); y.given[0] = 1;
    y.eye = e; y.pin.set(y.n - 1, e); y.todo = []; y.start = lock; y.cut = false; y.c = 0; y.d = left ? -1 : 1; y.marks = marks; this.open[by] = y; this.top = [lock - n * SEG, lock]; old.push(y);
  }
  isGiven(q) { return !this.bare && q.bed === 'F' && (q.k === 0 || q.k === this.n - 1); }
  pass(t) { const P = this.passes; let i = 0; while (i < P.length - 1 && t >= P[i + 1].t0) i++; return P[i]; }
  X(p, t) { if (p.rack) return XA; const s = t - p.t0 + XA; return p.d > 0 ? s : this.n - 1 - s; }
  xi(q, p, X) { return p.d * (X - q.x / P); }
  rack(t) { const p = this.pass(t); return p.rack ? racked(p, t - p.t0) : p.r0; }     // (where the back bed stands, in pitches)
  op(q, p) { return p.rack ? '-' : p.op?.(q.id) || (q.bed === 'F' && p.yarn !== false ? 'K' : '-'); }
  height(q, p, t) { return heightAt(this.op(q, p), q.id, this.xi(q, p, this.X(p, t)), this.upper); }
  // a row some needles sit out: those hold
  partial(p) { return p.yarn !== false && !p.rack && (p.part ??= this.needles.some(q => this.op(q, p) === 'H')); }
  holds(p, k) { return this.partial(p) && this.op({ id: 'F' + k, bed: 'F', k }, p) === 'H'; }
  // plain fabric: course c at front needle k (as Cloth.hang does it)
  given(c, k, t) {
    if (this.start) { if (c <= 0) return this.first[c]?.[k] || null; const p = this.pass(t), now = p.yarn !== false && c === p.c0 + 1; if (c > p.c0 + (p.yarn !== false ? 1 : 0)) return null; const q = this.plain.piece(now ? 0 : 1, now ? p.d * (this.X(p, t) - k) : XA, now ? p.d : 1); if (!q) return null; const o = Float64Array.from(q); for (let i = 0; i < o.length; i += 3) o[i] += k * P; return o; }
    if (this.bare && !(c > this.bare)) return null; const p = this.pass(t), y = p.yarn !== false; if (c > p.c0 + (y ? 1 : 0)) return null; const X = this.X(p, t), bent = c < 0 && this.passes.some(q => q.sag && q.i <= p.i && k + 0.7 > q.sag.from && k - 0.7 < q.sag.to); let age = p.c0 + 1 - c;
    if (!bent) for (const q of this.passes) { if (q.i >= p.i) break; if (q.c0 + 1 > c && this.holds(q, k)) age--; }
    const q = this.plain.piece(age, y && (bent || !this.holds(p, k)) ? p.d * (X - k) : XA, y ? p.d : 1); if (!q) return null;
    const o = Float64Array.from(q); for (let i = 0; i < o.length; i += 3) { o[i] += k * P; if (bent) for (const v of this.passes) { if (v.i > p.i) break; if (this.partial(v)) o[i + 1] += (1 - gives(v.sag, o[i] / P, c)) * (v === p ? drop(p.d * (X - o[i] / P)) : HC); } } return o;
  }
  setGiven(y, t) { if (this.bare) return; for (const m of y.marks) { if (!y.hold && (m.k !== 0 && m.k !== this.n - 1 || m.id[0] !== 'F')) continue; const q = this.given(m.c, m.k, t); if (!q) continue; const n = m.b - m.a; for (let i = 0; i <= n; i++) { const j = m.back ? n - i : i; y.put(m.a + i, [q[j * 3], q[j * 3 + 1], q[j * 3 + 2]]); y.given[m.a + i] = 1; } } }
  // where the eyelet of this pass's carrier is, in pitches: it waits at `from`, runs with the carriage, stops at `to`
  feeds(p) { return p.yarn === false ? [] : [p, ...(p.plus || [])]; }
  eyeOf(p, f, X) { const o = f.off || [0, 0, 0]; return [this.eyeX(f, X, p.d) * P + o[0], EYE.y + o[1], EYE.z + o[2]]; }
  eyeX(p, X, d = p.d) { const { n } = this, a = p.from ?? (d > 0 ? -5 : n + 4), b = p.to ?? (d > 0 ? n + 4 : -5); return d > 0 ? Math.min(b, Math.max(a, X)) : Math.max(b, Math.min(a, X)); }
  // the yarn of this pass: it comes in behind the given needle (or goes on from where its carrier stopped), each needle
  // takes its stretch as its cam lets go of it, and past the last one the plain neighbour draws it on (or it stops)
  feed(p, t, X, f = p) {
    const s = this.sim, { n } = this, d = p.d, c = p.c0 + 1 + (f === p ? 0 : PLY), first = d > 0 ? 0 : n - 1, last = d > 0 ? n - 1 : 0, by = f.by || 'A', out = f.to == null, eye = this.eyeOf(p, f, X); let y = f.y;
    const lay = q => d > 0 ? Array.from(q) : rev(q), work = () => { const l = this.needles.filter(q => !this.isGiven(q) && !'-H'.includes(this.op(q, p)) && (!f.only || f.only(q.id))).sort((a, b) => d * (a.x - b.x)); if (this.bare) while (l.length && this.op(l[l.length - 1], p) === 'M') l.pop(); if (this.start) while (l.length && this.op(l[0], p) === 'M') l.shift(); return l; };      // (on bare needles the yarn turns at the last needle that took it: needles that miss beyond it get no stretch)
    if (!y) {
      if (f.from == null) {
        if (d * (X - first) < 0.62) return; const q = lay(this.given(c, first, t)), e = eye, a = q.slice(-3), m = Math.max(2, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) / H0)); for (let i = 1; i <= m; i++) for (let k = 0; k < 3; k++) q.push(a[k] + (e[k] - a[k]) * i / m);
        y = new Yarn('c' + c, q, { lock: SEG }); y.marks = [{ c, id: 'F' + first, k: first, a: 0, b: SEG, back: d < 0 }]; y.rest.fill(-1); s.yarns.push(y);
      } else {
        y = this.open[by];
        // (on bare needles: the yarn's end is held in a gripper beside the bed, and runs from there to the eyelet)
        if (!y) { if (!this.clamp) return; const a = this.clamp(p, by), e = eye, m = Math.max(2, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) / H0)), q = []; for (let i = 0; i <= m; i++) for (let k = 0; k < 3; k++) q.push(a[k] + (e[k] - a[k]) * i / m); y = new Yarn('y' + by, q, { lock: 0 }); y.rest.fill(-1); y.pin.set(0, a); y.marks = []; s.yarns.push(y); }
        y.start = y.lock;
      }
      f.y = y; y.c = c; y.eye = eye; y.todo = work(); y.d = d; y.cut = false;
    }
    if (!y.eye) return;
    if (out && d * (X - last) > -0.395) {
      const g = lay(this.given(c, last, t)), e = g.slice(0, 3); if (!y.cut) { let i = y.n - 2; while (i > y.lock && d * (y.p[i * 3] - e[0]) > 0) i--; y.pin.delete(y.n - 1); y.p = Float64Array.from([...y.p.subarray(0, (i + 1) * 3), ...e]); y.n = i + 2; y.given = y.given.slice(0, y.n); y.rest = y.rest.slice(0, y.n - 1); y.cut = true; } y.eye = e;
    } else y.eye = eye;
    while (y.todo.length && this.xi(y.todo[0], p, X) >= 2.4) {
      const q = y.todo.shift(), nx = y.todo[0] ? y.todo[0].x : out ? last * P : q.x + 2 * this.turn * d * P, end = !y.todo.length && out, a = y.lock, op = this.op(q, p), xb = (q.x + nx) / 2;
      let len = 0; for (let i = a; i < y.n - 1; i++) { if (!end && (y.p[i * 3] - xb) * (y.p[i * 3 + 3] - xb) <= 0) break; len += y.seg(i); } const m = Math.max(op === 'K' ? SEG : 8, Math.round(len / H0));
      if (!end) { if (!y.take(xb, m)) { y.todo.unshift(q); break; } }
      else { y.takeAs(Array.from(y.p.subarray(a * 3, y.n * 3)), y.n, m); y.pin.clear(); y.eye = null; const g = lay(this.given(c, last, t)), l = y.lock; y.p = Float64Array.from([...y.p.subarray(0, l * 3), ...g]); y.n = y.p.length / 3; y.lock = y.n - 1; const G = new Uint8Array(y.n); G.set(y.given.subarray(0, l)); G.fill(1, l); y.given = G; const r = new Float64Array(y.n - 1); r.set(y.rest.subarray(0, l)); for (let i = l; i < y.n - 1; i++) r[i] = y.seg(i); y.rest = r; }
      const mk = { c, id: q.id, k: q.k, a, b: a + m, back: d < 0, op, L: y.len(a, a + m), t }; y.marks.push(mk); if (end) y.marks.push({ c, id: 'F' + last, k: last, a: y.lock - SEG, b: y.lock, back: d < 0 });
    }
    if (!out && !y.todo.length) this.open[by] = y;
  }
  // a needle draws no more yarn than it does in plain knitting, and a little: old loops that drop away early do not
  // pull the new yarn down with them
  tension(t) {
    const { p, X } = this.now; for (const fd of this.feeds(p)) { const y = fd.y; if (!y || !y.eye) continue; y.tight = 0; let i = y.lock;
    for (let j = 0; j < y.todo.length; j++) {
      const q = y.todo[j], xi = this.xi(q, p, X), nx = y.todo[j + 1]; if (xi < -0.38 || (!nx && !y.cut && fd.to == null)) break; const xb = nx ? (q.x + nx.x) / 2 : fd.to != null ? q.x + p.d * P / 2 : null, a = i; let L = 0;
      while (i < y.n - 1 && (xb == null || (y.p[i * 3] - xb) * (y.p[i * 3 + 3] - xb) > 0)) L += y.seg(i++); if (i >= y.n - 1 && xb != null) break;
      const most = this.most ? this.most(q, p, xi) : lengthOf(Array.from(this.plain.piece(0, Math.min(2.4, xi), 1))) + (j === 0 && fd.from != null && y.lock === y.start ? 3 : 0.8), f = Math.max(0.975, Math.min(1, most / L)); for (let k = a; k < i; k++) y.rest[k] = y.seg(k) * f; y.tight = i;
    } }
  }
  // loops that go on as in plain fabric are drawn towards it, matched along the yarn from the side they share with it
  pulls(t) {
    const g = [], L = this.L0, S = SEG;
    for (const y of this.sim.yarns) { if (y.hold) continue; for (const m of y.marks) {
      if ((!this.bare && (m.k === 0 || m.k === this.n - 1)) || m.id[0] !== 'F') continue; const w = side => { const f = this.still ? this.still(m.c, m.id, t, side) : 0; return this.guide(m.c, m.id, side, t) * (1 - f) + STILL * f; }, wl = w(-1), wr = w(1); if (!wl && !wr) continue; const q = this.given(m.c, m.k, t); if (!q) continue; const n = m.b - m.a;
      for (const [w, side] of [[wl, -1], [wr, 1]]) { if (!w) continue; const from = (side < 0) !== !!m.back ? 1 : -1; let s = 0;                 // (from this side of the loop inwards)
        for (let h = 0; h <= n; h++) { const i = from > 0 ? m.a + h : m.b - h; if (h) s += y.rest[from > 0 ? i - 1 : i]; const u = s / L * S; if (u > S / 2) break; const v = side < 0 ? u : S - u, j = Math.min(S - 1, Math.floor(v)), f = v - j; g.push([y, i, w * (u > 0.4 * S ? (S / 2 - u) / (0.1 * S) + 0.05 : 1), q[j * 3] + (q[j * 3 + 3] - q[j * 3]) * f, q[j * 3 + 1] + (q[j * 3 + 4] - q[j * 3 + 1]) * f, q[j * 3 + 2] + (q[j * 3 + 5] - q[j * 3 + 2]) * f]); } }
    } } if (this.shapes) { this.grip(g, t); this.heads(g, t); } if (this.tug) this.tug(t, g); return g;
  }
  // the loops that lie over a needle of another bed (in its hook, on its latch or its stem): yarn grips the steel it lies on, so the
  // point of the yarn that is over the needle's middle stays there; without that it runs through the hook to whichever side hangs a hair
  // lower. The loop evens out slowly: as much more yarn in one leg as that leg's neighbour is further away
  grip(g, t, W = 14, RATE = 5) {
    const dt = Math.min(0.1, t - (this.gripAt ?? t)); this.gripAt = t;
    for (const q of this.needles) {
      if (q.bed === 'F') continue; const was = q.grip || [], now = [];
      for (const c of q.loops || []) {
        if (c.i >= c.y.lock || c.y.hold || c.b > 3.6) continue; const m = c.y.marks.find(m => c.i >= m.a && c.i < m.b); if (!m) continue; const f = (q.x - c.y.p[c.i * 3]) / (c.y.p[c.i * 3 + 3] - c.y.p[c.i * 3] || 1), s = c.i + f;
        if (now.some(o => o.m === m)) continue; const o = was.find(o => o.m === m) || { m, s }; if (Math.abs(o.s - s) > 9) o.s = s; o.s += Math.max(-RATE * dt, Math.min(RATE * dt, this.middle(m, q) - o.s)); now.push(o); m.head = o.s;
        const i = Math.floor(o.s), w = o.s - i, x = c.y.p[i * 3] + (c.y.p[i * 3 + 3] - c.y.p[i * 3]) * w; for (const j of [i, i + 1]) g.push([c.y, j, W, c.y.p[j * 3] + q.x - x, null, null]);
      }
      q.grip = now;
    }
  }
  // where along a loop's stretch its head belongs when it hangs from needle q. A loop made there: its stretch goes from halfway to one
  // neighbour to halfway to the other, but its feet hang between the front needles, a quarter of a pitch to the left of this one. One
  // handed over has its feet where it was made, so both its legs are as long, until the bed racks
  middle(m, q) { const x0 = m.k * P, off = m.id === q.id ? (x0 - q.x) / 4 : q.x - x0 - RACK0, per = this.L0 / SEG; return (m.a + m.b) / 2 + Math.max(-4, Math.min(4, off / per)) * (m.back ? -1 : 1); }
  // the shape of plain knitting on this needle now, for the loop of course c (its stretch, left to right, as `given` has it)
  shape(c, id, t, dx = 0) {
    const back = id.endsWith('*'), q = this.needles.find(q => q.id === id.replace('*', '')), p = this.pass(t), y = p.yarn !== false, age = p.c0 + 1 - c; if (age < (y ? 0 : 1)) return null;
    const v = this.plain.piece(age, y ? p.d * (this.X(p, t) - q.x / P) : XA, y ? p.d : 1); if (!v) return null; const o = Float64Array.from(v), z = back || q.bed !== 'F'; for (let i = 0; i < o.length; i += 3) { o[i] += q.x + dx; if (z) o[i + 2] = -GAP - o[i + 2]; } return o;
  }
  // a loop's upper half drawn towards that shape, matched along the yarn from its head outwards
  heads(g, t) {
    for (const y of this.sim.yarns) { if (y.hold) continue; for (const m of y.marks) { if (!this.bare && (m.k === 0 || m.k === this.n - 1)) continue; for (const [w, id, dx = 0, REACH = 13] of this.shapes(m.c, m.id, t) || []) {
      if (!(w > 0)) continue; const q = this.shape(m.c, id, t, dx); if (!q) continue; let L = 0; for (let i = m.a; i < m.b; i++) L += y.rest[i]; const mid = m.head ?? (m.a + m.b) / 2, per = L / (m.b - m.a) / (this.L0 / SEG);
      for (let i = m.a; i <= m.b; i++) { const e = (i - mid) * per * (m.back ? -1 : 1), a = Math.abs(e); if (a > REACH) continue; const v = SEG / 2 + e, j = Math.max(0, Math.min(SEG - 1, Math.floor(v))), f = v - j; g.push([y, i, w * (1 - (a / REACH) ** 4), ...[0, 1, 2].map(k => q[j * 3 + k] + (q[j * 3 + 3 + k] - q[j * 3 + k]) * f)]); }
    } } }
  }
  // a loop that gets more (or less) yarn than plain knitting puts there, between two moments: it takes it from its neighbours
  loop(c, id) { for (const y of this.sim.yarns) { const m = y.marks.find(m => m.c === c && m.id === id); if (m) return [y, m]; } return []; }
  long(c, id, L, t0, t1, from = this.L0) { (this.more ||= []).push([c, id, L, t0, t1, from]); }
  // the fabric's pull on a loop that lies over needle q. min: it is held at least this far out from the bed (while the
  // needle lets it go, the loop's other leg keeps it from riding down with the needle); max: at most this far (while the
  // needle comes up through it, the take-down keeps it from riding up)
  hold(g, c, id, q, { min = -99, max = 99 }, w = 6, reach = [-1.4, 0.9]) {
    const [y, m] = this.loop(c, id); if (!m) return; const B = BEDS[q.bed], sd = B.side;
    for (let i = m.a; i <= m.b; i++) { const [X, Y, Z0] = y.at(i), dx = (X - q.x) * sd, [a, b] = offBed(q.bed, Y, Z0); if (dx < reach[0] || dx > reach[1] || b < -0.2 || (a >= min && a <= max)) continue; const d = (a < min ? min : max) - a; g.push([y, i, w, null, Y + d * B.u[0], Z0 + d * B.u[1]]); }
  }
  // where a solved stretch meets the plain neighbour's, its first few points leave the joint the way they do in plain
  // knitting: [yarn, node, weight, x, y, z]
  ports(t, D = 3.4, K = 0.5) {
    const out = [], n = this.n; if (this.bare) return out; this.sim.yarns.forEach((y, s) => {
      if (y.hold) return; const ends = [], { p } = this.now, cur = y.eye;
      for (const m of y.marks) for (const [k, side] of [[1, -1], [n - 2, 1]]) if (m.k === k && m.id === 'F' + k && (!m.op || m.op === 'K')) ends.push([m.c, k, (side < 0) !== !!m.back ? m.a : m.b, (side < 0) !== !!m.back ? 1 : -1, side]);
      if (cur && y.lock < y.n - 3 && y.todo?.[0] && y.lock === SEG && p.from == null) { const k = p.d > 0 ? 1 : n - 2; if (y.todo[0].id === 'F' + k && this.op(y.todo[0], p) === 'K') ends.push([y.c, k, y.lock, 1, -p.d]); }
      for (const [c, k, a, d, side] of ends) { let q = this.given(c, k, t); if (!q) continue; if (side > 0) q = rev(q); const o = [0, 1, 2].map(i => y.p[a * 3 + i] - q[i]); let l = 0, j = 0, acc = 0; const sg = i => Math.hypot(q[i * 3 + 3] - q[i * 3], q[i * 3 + 4] - q[i * 3 + 1], q[i * 3 + 5] - q[i * 3 + 2]);
        for (let h = 1; h < 12; h++) { const i = a + d * h; if (i < 0 || i >= y.n) break; l += y.seg(d > 0 ? i - 1 : i); if (l > D) break; while (j < q.length / 3 - 2 && acc + sg(j) < l) acc += sg(j++); const f = (l - acc) / (sg(j) || 1), u = 1 - l / D; out.push([s, i, K * u * u, ...[0, 1, 2].map(e => o[e] + q[j * 3 + e] + (q[j * 3 + 3 + e] - q[j * 3 + e]) * f)]); } }
    }); return out;
  }
  // what the page needs to know of it
  meta() { return { n: this.n, ...(this.bare ? { bare: this.bare } : {}), ...(this.carrier && this.passes.some(p => p.by) ? { old: this.carrier.by } : {}),      // (old: the carrier whose yarn the fabric from the start is)
     needles: this.needles.map(({ id, bed, k }) => ({ id, bed, k })), passes: this.passes.map(p => ({ d: p.d, yarn: p.yarn !== false, xb: p.xb, rack: p.rack, by: p.by, from: p.from, to: p.to, off: p.off, plus: p.plus?.map(({ by, from, to, off }) => ({ by, from, to, off })), sag: p.sag, span: +p.span.toFixed(4), t0: +p.t0.toFixed(4), c0: p.c0, op: Object.fromEntries(this.needles.map(q => [q.id, this.op(q, p)])) })) }; }
  run({ log = null, until = +(process.env.UNTIL || Infinity) } = {}) {
    const s = this.sim, frames = [], T0 = Date.now(); for (let i = 0; i < 80; i++) s.step(0); s.worst = { yy: 0, ys: 0 }; let c = 0;
    const snap = () => { const f = s.snap(), { p, X } = this.now; f.pass = { p: this.passes.indexOf(p), d: p.d, X }; f.eye = s.eyeAt; f.ports = this.ports(s.t); f.yarns.forEach((y, i) => { const o = s.yarns[i]; y.c = o.c; y.d = o.d; y.fixed = !!o.hold; y.cut = !!o.cut; y.todo = o.eye && o.todo ? o.todo.map(q => ({ id: q.id, op: this.op(q, p), xi: this.xi(q, p, X), x: q.x })) : null; }); f.needles.forEach((q, i) => { q.k = this.needles[i].k; q.given = this.isGiven(this.needles[i]); }); return f; };
    s.due(0, this.rec); frames.push(snap());
    while (s.t < Math.min(until, this.end) - 1e-9) { s.step(this.dt); if (s.due(++c, this.rec)) frames.push(snap()); if (log && c % 200 === 0) { log('t', s.t.toFixed(2), 'pass', this.passes.indexOf(this.now.p) + 1, 'X', this.now.X.toFixed(2), 'worst', s.worst.yy.toFixed(3), s.worst.ys.toFixed(3), 'nodes', s.w.N, ((Date.now() - T0) / 1000).toFixed(0) + 's', this.needles.map(q => q.th.toFixed(1)).join(' ')); s.worst = { yy: 0, ys: 0 }; } }
    return frames;
  }
}
// a film on disk: its first line the settings, then one moment a line (a long film is more than one string can hold)
export const write = (file, meta, frames, one = f => f) => { const fd = fs.openSync(file, 'w'); fs.writeSync(fd, '{"meta":' + JSON.stringify(meta) + ',"frames":[\n'); frames.forEach((f, i) => { fs.writeSync(fd, JSON.stringify(one(f)) + (i < frames.length - 1 ? ',\n' : '\n')); }); fs.writeSync(fd, ']}\n'); fs.closeSync(fd); };
export const read = file => { if (fs.statSync(file).size < 4e8) return JSON.parse(fs.readFileSync(file)); const fd = fs.openSync(file, 'r'), B = Buffer.alloc(1 << 24), frames = []; let meta = null, rest = '', n;
  const line = l => { if (meta === null) { meta = JSON.parse(l.slice(l.indexOf(':') + 1, l.lastIndexOf(',"frames"'))); return; } if (l[0] !== '{') return; frames.push(JSON.parse(l.endsWith(',') ? l.slice(0, -1) : l)); };
  while ((n = fs.readSync(fd, B, 0, B.length)) > 0) { const q = (rest + B.toString('latin1', 0, n)).split('\n'); rest = q.pop(); q.forEach(line); } if (rest) line(rest); fs.closeSync(fd); return { meta, frames }; };
export const save = (file, frames, sc) => write(file, sc.meta(), frames, f => ({ ...f, needles: f.needles.map(q => ({ ...q, u: +q.u.toFixed(4), th: +q.th.toFixed(4) })), yarns: f.yarns.map(y => ({ ...y, p: Array.from(y.p, v => +v.toFixed(3)), rest: Array.from(y.rest, v => +v.toFixed(4)), given: Array.from(y.given) })) }));
