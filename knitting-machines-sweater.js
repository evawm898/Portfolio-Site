// Field Notes No. 05, Animation 8: a sweater, stroke by stroke.
//
// Three tubes side by side on one flat machine: the body between two sleeves. The bed map, the machine and the drawing of
// the sweater so far all come from one moment of the program below (Sweater, when(t)), so they cannot disagree.
//
// SCHEMATIC, NOT A REAL PROGRAM. 40 needles stand for hundreds, and repeats are counted instead of shown. The rules are
// the real ones (sources: tools/knitting-machines-proto/research/four-bed-transfers.md):
//  * a tube is two layers, the front of the sweater on the front lower bed and the back on the back lower bed. One stroke
//    knits the fronts, the stroke back knits the backs, each tube from its own carrier;
//  * the carriage has a knitting system, and a transfer system ahead of it and behind it. A transfer takes no yarn;
//  * a loop goes to another needle by way of the needle that faces it on the opposite bed. With four beds that is on the
//    opposite upper bed; with two it is on the opposite bed, where every other needle is kept empty for it;
//  * the back beds rack (slide sideways) between strokes, so that a loop comes back to another needle than it left;
//  * a carrier waits beside its own tube, or over needles that rest, never at a needle that is about to rise.

export const N = 40, LEAD = 4;                 // needles; how far the transfer systems are from the knitting system, in needles
export const TUBES = { b: { lo: 2, hi: 9, by: 1 }, a: { lo: 12, hi: 27, by: 2 }, c: { lo: 30, hi: 37, by: 3 } };
export const ROUNDS = { rib: 8, plain: 30 };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = f => f * f * (3 - 2 * f), num = id => +id.slice(1), copy = q => JSON.parse(JSON.stringify(q)), last = l => l[l.length - 1];
export const isBack = id => id[0] === 'B' || id[0] === 'U';
export const column = l => `${l.part}${l.layer}.${l.w}`;            // a loop's name: its tube, its layer, its column. The loop knitted through it carries it on

// ------------------------------------------------------------------------------------------------
// THE PROGRAM. Beds: F front lower, B back lower, U back upper, O front upper (with two beds, F and B). A needle: 'F12'.
// A loop: { part, layer (0 front, 1 back), w (its column) }. What a stroke does, one by one: { sys, x, go: [from, to] }, a loop
// changing needle, or { sys: 'knit', x, on, by, part, layer }, a needle knitting (cast: laying the first loop)
// ------------------------------------------------------------------------------------------------
export class Sweater {
  constructor(beds = 4) {
    this.four = beds === 4; this.pitch = this.four ? 1 : 2; this.facing = this.four ? { F: 'U', U: 'F', B: 'O', O: 'B' } : { F: 'B', B: 'F' }; this.span = copy(TUBES);
    this.on = {}; this.into = {}; this.rack = 0; this.at = { 1: 1, 2: 11, 3: 29 }; this.tie = { 1: null, 2: null, 3: null }; this.grown = { b: 0, a: 0, c: 0, join: 0, neck: 0 }; this.passes = []; this.steps = []; this.build(); this.length = this.passes.length;
  }
  // the needles of a tube's layer, left to right
  row(part, layer) { const { lo, hi } = this.span[part], l = []; for (let n = lo; n <= hi; n++) if (this.four || n % 2 === layer) l.push(n); return l; }
  ids(part, layer) { return this.row(part, layer).map(n => 'FB'[layer] + n); }
  x(id) { return num(id) + (isBack(id) ? this.rack : 0); }
  // the needle that faces this one on the opposite bed, as the beds stand now
  across(id) { const to = this.facing[id[0]]; return to + (this.x(id) - (isBack(to) ? this.rack : 0)); }
  key(id) { return column(this.on[id][0]); }
  snap() { return { on: Object.fromEntries(Object.entries(this.on).map(([k, l]) => [k, l.slice()])), rack: this.rack, at: { ...this.at }, tie: { ...this.tie }, grown: { ...this.grown } }; }
  // what one op does to the loops: they change needle, or all of them are knitted into one new loop. tie: the needle each
  // carrier's yarn comes from, the one that has its last loop; into: which loop each one went into that is no longer there
  static apply(on, o, tie, into = {}) { if (o.go) { const [a, b] = o.go; (on[b] ||= []).push(...(on[a] || [])); delete on[a]; for (const c in tie) if (tie[c] === a) tie[c] = b; return; } tie[o.by] = o.on; for (const l of on[o.on]?.slice(1) || []) into[column(l)] = column(on[o.on][0]); on[o.on] = [on[o.on] ? { ...on[o.on][0] } : { part: o.part, layer: o.layer, w: o.w }]; }
  add(p, s) { p.i = this.passes.length; p.s = s; p.after = this.snap(); this.passes.push(p); }
  // a stroke of the carriage, d: to the right or left. feeds: { carrier: [where it is picked up, where it is left] }; s: seconds;
  // follow: the loop the caption is about
  stroke(d, ops, s, { feeds = {}, grow = {}, follow } = {}) {
    const off = { lead: LEAD, knit: 0, trail: -LEAD }, before = this.snap(); for (const o of ops) o.X = o.x - off[o.sys] * d; ops.sort((a, b) => (a.X - b.X) * d);
    for (const o of ops) Sweater.apply(this.on, o, this.tie, this.into); for (const c in feeds) this.at[c] = feeds[c][1]; for (const k in grow) this.grown[k] += grow[k]; this.d = d;
    this.add({ kind: 'stroke', d, ops, X: [d * Math.min(ops[0].X * d - 2, ...Object.values(feeds).map(q => q[0] * d)), d * Math.max(last(ops).X * d + 2, ...Object.values(feeds).map(q => q[1] * d))], feeds, follow, before }, s);
  }
  // between strokes: the back beds rack; carriers are set down somewhere else
  shift(to, s, follow) { const before = this.snap(); this.rack = to; this.add({ kind: 'rack', ops: [], follow, before }, s); }
  park(at, s) { const before = this.snap(); Object.assign(this.at, at); this.add({ kind: 'park', ops: [], before }, s); }
  // the same again, so many times: worked out in full, but the page only shows what each round leaves
  again(times, one, s) { const before = this.snap(), keep = this.passes, shots = [before], list = []; for (let i = 0; i < times; i++) { this.passes = []; one(i); list.push(...this.passes); shots.push(this.snap()); } this.passes = keep; this.add({ kind: 'again', ops: [], times, shots, list, before }, s); }
  step(make) { const a = this.passes.length; make(); const l = this.passes.slice(a); this.steps.push({ t: [a, ...l.map(p => p.i + 1)], s: l.map(p => p.s) }); }
  // a carrier's way over its tube, going d
  way(part, d) { const { lo, hi, by } = this.span[part]; return { [by]: d > 0 ? [lo - 1, hi + 1] : [hi + 1, lo - 1] }; }
  knits(part, layer) { return this.ids(part, layer).map(id => ({ sys: 'knit', x: this.x(id), on: id, by: this.span[part].by, part, layer })); }
  over(ids, sys = 'lead') { return ids.map(id => ({ sys, x: this.x(id), go: [id, this.across(id)] })); }

  build() {
    const T = ['b', 'a', 'c'], { pitch } = this, ways = d => Object.assign({}, ...T.map(p => this.way(p, d))), side = d => d > 0 ? 0 : 1, round = d => d < 0 ? { b: 1, a: 1, c: 1 } : {};
    // CAST ON: every other needle of the front layer, every other needle of the back one, then the ones left out
    const cast = (d, half, s) => this.stroke(d, T.flatMap(p => this.knits(p, side(d)).map((o, w) => ({ ...o, w, cast: true })).filter(o => o.w % 2 === half)), s, { feeds: ways(d), grow: half ? round(d) : {} });
    this.step(() => { cast(1, 0, 6); cast(-1, 0, 3.6); cast(1, 1, 3.6); cast(-1, 1, 3.6); });
    // RIB: every other loop of the layer goes across just before it is knitted and comes back just after
    const rib = (d, s, follow) => { const l = side(d); this.stroke(d, T.flatMap(p => this.knits(p, l).flatMap((o, w) => { const to = this.across(o.on); return w % 2 ? [{ sys: 'lead', x: o.x, go: [o.on, to] }, { ...o, on: to }, { sys: 'trail', x: o.x, go: [to, o.on] }] : [o]; })), s, { feeds: ways(d), grow: round(d), follow }); }, mid = this.four ? 7 : 3;
    this.step(() => rib(1, 13, `a0.${mid}`)); this.step(() => { rib(-1, 10, `a1.${mid}`); this.again(ROUNDS.rib - 1, () => { rib(1); rib(-1); }, 3); });
    // PLAIN ROUNDS
    const plain = (d, s) => this.stroke(d, T.flatMap(p => this.knits(p, side(d))), s, { feeds: ways(d), grow: round(d) });
    this.step(() => { plain(1, 6); plain(-1, 6); this.again(ROUNDS.plain - 1, () => { plain(1); plain(-1); }, 4); });
    // THE SLEEVES MOVE IN by one column: the front half of one and the back half of the other, then the other two halves
    const move = ([a, r, b, q], follow) => { for (const [l, w] of [[0, 1], [1, -1]]) { const up = this.over([...this.ids('b', l), ...this.ids('c', 1 - l)]), there = up.map(o => o.go[1]); this.stroke(1, up, a, { follow }); this.shift(w * pitch, r, follow); this.stroke(-1, this.over(there), b, { follow }); this.shift(0, q, follow); } const { b: B, c: C } = this.span; B.lo += pitch; B.hi += pitch; C.lo -= pitch; C.hi -= pitch; };
    const edge = 8 / pitch - 1, inside = () => this.span.a.lo + 2, outside = () => this.span.a.lo - 1;
    this.step(() => { this.park({ 1: 0, 2: inside(), 3: N - 1 }, 0.8); move([5.5, 2, 5.5, 1.2], `b0.${edge}`); if (this.four) this.again(1, () => move([]), 1.2); });
    // JOIN: a move that sets the sleeves' edge loops on the body's edge needles; then the body is knitted all round
    const body = (d, s, grow = {}) => this.stroke(d, this.knits('a', side(d)), s, { feeds: this.way('a', d), grow });
    const join = (s, k, f) => { move(s, f); this.span.b.hi -= pitch; this.span.c.lo += pitch; this.park({ 2: outside() }, 0.5); body(1, k); body(-1, k, { a: 1, join: pitch / 8 }); };
    this.step(() => { join([4, 1.6, 4, 1], 5, `b0.${edge}`); this.again(8 / pitch - 1, () => { this.park({ 2: inside() }); join([]); }, 6); });
    // SHOULDERS: each edge loop goes one column in, onto its neighbour; then a round
    const narrow = ([a, r, b, q], k, follow) => { const F = this.ids('a', 0), B = this.ids('a', 1); for (const [ids, w] of [[[F[0], last(B)], 1], [[last(F), B[0]], -1]]) { const up = this.over(ids), there = up.map(o => o.go[1]); this.stroke(1, up, a, { follow }); this.shift(w * pitch, r, follow); this.stroke(-1, this.over(there), b, { follow }); this.shift(0, q, follow); } this.span.a.lo += pitch; this.span.a.hi -= pitch; this.park({ 2: outside() }, 0.4); body(1, k); body(-1, k, { a: 1, neck: pitch / 4 }); };
    this.step(() => { narrow([4, 1.6, 4, 1], 3, 'a0.0'); this.again(4 / pitch - 1, () => narrow([]), 3); });
    // BIND OFF: the edge loop goes onto its neighbour, both are knitted as one, and that loop is the next to go: along the
    // front, over to the back layer at the far edge, and along the back. The carrier waits behind, over needles already empty
    // (along the back it is the loop's own needle that shifts, so the next move is where the last stitch was: one more needle back)
    const F = this.ids('a', 0), B = this.ids('a', 1).reverse(), sew = id => ({ sys: 'knit', x: this.x(id), on: id, by: 2, part: 'a', layer: id[0] === 'B' ? 1 : 0 });
    const tie = (l, i, d, [r, b, q, k, p] = []) => { const to = l[i], f = this.up[0]; this.shift(this.rack + pitch, r, f); this.stroke(-d, this.over([this.up[1]]), b, { follow: f }); this.shift(0, q, f); const ops = [sew(to)], next = i < l.length - 1; if (next) ops.push(...this.over([to], 'trail')); this.up = [`a${d > 0 ? 0 : 1}.${this.on[to][0].w}`, next && this.across(to)]; this.stroke(d, ops, k, { feeds: { 2: [this.at[2], this.x(to) + d] }, follow: this.up[0] }); if (next) this.park({ 2: this.x(to) + (d < 0 ? pitch : 0) }, p); };
    const turn = () => { const from = last(F), to = B[0]; if (!this.four) this.shift(-1); const x = this.x(from), f = this.key(from), k = `a1.${this.on[to][0].w}`, up = this.across(to); this.stroke(-1, [{ sys: 'lead', x, go: [from, to] }, sew(to), { sys: 'trail', x, go: [to, up] }], undefined, { feeds: { 2: [this.at[2], x - 1] }, follow: f }); this.up = [k, up]; this.park({ 2: x + pitch }); };
    this.step(() => { const f = this.key(F[0]), up = this.across(F[0]); this.stroke(1, this.over([F[0]]), 3.6, { follow: f }); this.up = [f, up]; tie(F, 1, 1, [1.6, 3.6, 1, 4.4, 0.4]); const m = F.length; this.again(2 * m - 2, i => i < m - 2 ? tie(F, i + 2, 1) : i === m - 2 ? turn() : tie(B, i - m + 2, -1), 6); });
  }

  // ----------------------------------------------------------------------------------------------
  // THE MOMENT t: pass i and how far through it (f); X: where the carriage is, in needles; on: needle -> loops; busy: needle ->
  // how far it is out of its bed (0..1); going: loops on their way from needle to needle; by, fed: the carrier that feeds, and the
  // needle that has its yarn last; yarn: for each carrier, where its yarn's end is: { a, b, w }, from needle a to needle b (null: hanging loose); push: needle -> how
  // far (0..1) the loops on it have made room for one that is coming, or still have after two were knitted into one
  // ----------------------------------------------------------------------------------------------
  when(t) {
    const i = Math.min(this.length - 1, Math.floor(t)), f = clamp(t - i), p = this.passes[i], A = p.before, Z = p.after, mix = (a, b, g) => Object.fromEntries(Object.keys(a).map(k => [k, a[k] + (b[k] - a[k]) * g])), m = { t, i, f, p, d: p.d || 0, X: null, on: A.on, rack: A.rack, at: A.at, grown: A.grown, busy: {}, going: [], push: {}, by: null, fed: null, follow: p.follow, yarn: Object.fromEntries([1, 2, 3].map(c => [c, { a: A.tie[c], b: A.tie[c], w: 0 }])) }, tie = { ...A.tie };
    if (p.kind === 'rack') m.rack = A.rack + (Z.rack - A.rack) * ease(f);
    else if (p.kind === 'park') m.at = mix(A.at, Z.at, ease(f));
    else if (p.kind === 'again') {
      // (a round is not shown stroke by stroke: each loop glides from where it was to where the round leaves it, and one that
      // is knitted together with its neighbour glides to that one's needle and is gone when it gets there)
      const q = f * p.times, k = Math.min(p.times - 1, Math.floor(q)), a = p.shots[k], b = p.shots[k + 1], to = new Map(Object.entries(b.on).flatMap(([id, l]) => l.map(o => [column(o), id])));
      m.on = {}; for (const id in a.on) for (const o of a.on[id]) { let n = column(o); while (!to.has(n) && this.into[n]) n = this.into[n]; if (n !== column(o) && q - k >= 1) continue; const w = to.get(n); if (w && w !== id) m.going.push({ from: id, to: w, u: q - k, loops: [o] }); else (m.on[id] ||= []).push(o); }
      m.at = mix(a.at, b.at, ease(q - k)); m.grown = mix(a.grown, b.grown, q - k); for (const c in tie) m.yarn[c] = { a: a.tie[c], b: b.tie[c], w: ease(q - k) };
    }
    else {
      const X = m.X = p.X[0] + (p.X[1] - p.X[0]) * f, { d } = p, on = m.on = Object.fromEntries(Object.entries(A.on).map(([k, l]) => [k, l.slice()]));
      for (const o of p.ops) { const u = (X - o.X) * d; if (u <= -1) break; if (!o.go && u > -0.5 && u < 0) { m.yarn[o.by].b = o.on; m.yarn[o.by].w = ease(2 * u + 1); } const out = clamp(1.35 * (1 - Math.abs(u))); if (o.go) { if (u >= 1) { Sweater.apply(on, o, tie); for (const c in tie) for (const e of ['a', 'b']) if (m.yarn[c][e] === o.go[0]) m.yarn[c][e] = o.go[1]; } else { const [a, b] = o.go; m.busy[a] = m.busy[b] = out; m.going.push({ from: a, to: b, u: (u + 1) / 2, loops: on[a] || [] }); delete on[a]; } } else { if (u < 1) m.busy[o.on] = out; if (u >= 0) { if (u < 1 && on[o.on]?.length > 1) m.push[o.on] = 1 - ease(u); Sweater.apply(on, o, tie); m.fed = o; m.yarn[o.by] = { a: o.on, b: o.on, w: 0 }; } } }
      for (const g of m.going) if (on[g.to]?.length) m.push[g.to] = ease(g.u); m.grown = mix(A.grown, Z.grown, f); m.at = { ...A.at }; for (const c in p.feeds) { const [a, b] = p.feeds[c]; m.at[c] = (X - a) * d <= 0 ? a : (X - b) * d >= 0 ? b : X; }
      const o = m.fed, w = o && p.feeds[o.by]; m.by = w && (X - w[1]) * d < 0 ? o.by : null; m.fed = m.by ? o.on : null;
    }
    return m;
  }
  follows(l, m) { return m.follow === column(l); }
  place(id, m) { return num(id) + (isBack(id) ? m.rack : 0); }
}
