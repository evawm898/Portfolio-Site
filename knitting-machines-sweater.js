// knitting-machines-sweater.js — Animation 7's knitting program: a sweater, pass by pass.
//
// ONE MODEL, EVERY VIEW. The needle map, the hanging garment and the 3D machine all draw from sweaterAt(t, beds): which loop sits on
// which needle of which bed, what each needle does in the pass the carriage is making, where the carriage and each yarn carrier are,
// how many rounds each tube has knit, and a plain sentence on what is happening and why.
//
// SCHEMATIC, NOT A REAL PROGRAM. 40 needles stand for hundreds, and the repeats are run through quickly. The rules are the real ones
// (sources: tools/knitting-machines-proto/research/four-bed-transfers.md), and check-logic.mjs runs the program again under them:
//  * a tube is two layers, the front of the sweater on the front lower bed and the back on the back lower bed. One pass knits the
//    fronts, the pass back knits the backs, each tube from its own carrier;
//  * the carriage has a knitting system, and a transfer system ahead of it and behind it. A transfer takes no yarn;
//  * a loop goes to another needle by way of the needle that faces it on the opposite bed. With four beds that is on the opposite
//    upper bed, and it moves on in the very next pass (US 11,713,525); with two it is on the opposite bed, where every other needle
//    is kept empty for it (half gauge);
//  * the back beds rack (slide sideways) between passes, so that a loop comes back to another needle than it left;
//  * neighbouring empty needles never catch the yarn in the same pass; bound-off loops are knitted together, never just dropped;
//  * a carrier waits beside its own tube, or over needles that rest, never at a needle that is about to rise.

export const NN = 40, LEAD = 4;                // needles; how far the transfer systems are from the knitting system, in needles
const PARTS = { b: { lo: 2, hi: 9, by: 1 }, a: { lo: 12, hi: 27, by: 2 }, c: { lo: 30, hi: 37, by: 3 } };
export const ROUNDS = { rib: 8, plain: 30, body: 31, yoke: 12 };          // (body: the plain rounds and the cast-on one)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = x => x * x * (3 - 2 * x), num = id => +id.slice(1), copy = q => JSON.parse(JSON.stringify(q)), last = l => l[l.length - 1];
const isBack = id => id[0] === 'B' || id[0] === 'U';
export const column = l => `${l.part}${l.layer}.${l.w}`;            // a loop's name: its tube, its layer, its column. The loop knitted through it carries it on

// ------------------------------------------------------------------------------------------------
// THE PROGRAM. Beds: F front lower, B back lower, U back upper, O front upper (with two beds, F and B). A needle: 'F12'.
// A loop: { part, layer (0 front, 1 back), w (its column) }. What a stroke does, one by one: { sys, x, go: [from, to] }, a loop
// changing needle, or { sys: 'knit', x, on, by, part, layer }, a needle knitting (cast: laying the first loop)
// ------------------------------------------------------------------------------------------------
export class Sweater {
  constructor(beds = 4) {
    this.four = beds === 4; this.pitch = this.four ? 1 : 2; this.facing = this.four ? { F: 'U', U: 'F', B: 'O', O: 'B' } : { F: 'B', B: 'F' }; this.span = copy(PARTS);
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
    this.step(() => { this.park({ 1: 0, 2: inside(), 3: NN - 1 }, 0.8); move([5.5, 2, 5.5, 1.2], `b0.${edge}`); if (this.four) this.again(1, () => move([]), 1.2); });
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
}

// ------------------------------------------------------------------------------------------------
// WHAT THE VIEWS DRAW. Beds: 'bu' back upper, 'bl' back lower, 'fl' front lower, 'fu' front upper. Needle x on the page is n for the
// front beds and n + rack for the back beds. A loop: { t: its tube, l: its layer (1 front, 2 back), w: its column }
// ------------------------------------------------------------------------------------------------
export const TUBES = { B: { name: 'left sleeve', car: 1, lo: 2, hi: 9 }, A: { name: 'body', car: 2, lo: 12, hi: 27 }, C: { name: 'right sleeve', car: 3, lo: 30, hi: 37 } };
export const BEDKEYS = ['bu', 'bl', 'fl', 'fu'];
export const STAGES = ['Cast-on', 'Rib', 'Plain rounds', 'Sleeves move in', 'Join', 'Shoulders', 'Bind-off'];
const STAGE = [0, 1, 1, 2, 3, 4, 5, 6];                  // the program's eight steps, by stage
// rounds of each part, for the garment drawing. JOIN: the rounds that take in the sleeves; NECK: how wide the body is at the end
export const JOIN = 8, YOKE = { lo: 12, hi: 27 }, NECK = { lo: 16, hi: 23 };
export const CARRIERS = 12;                              // carriers on the rails, as on the MACH2X: 3 in use, the rest parked
const KEY = { F: 'fl', B: 'bl', U: 'bu', O: 'fu' }, TUBE = { a: 'A', b: 'B', c: 'C' }, front = k => k[0] === 'f';
const park = c => NN + 3.9 + (c - 3) * 0.62;
const loopOf = o => ({ t: TUBE[o.part], l: o.layer + 1, w: o.w });
const bedsOf = on => { const B = Object.fromEntries(BEDKEYS.map(k => [k, Array.from({ length: NN }, () => [])])); for (const id in on) B[KEY[id[0]]][num(id)] = on[id].map(loopOf); return B; };
const copyBeds = B => Object.fromEntries(BEDKEYS.map(k => [k, B[k].map(a => a.slice())]));
// one needle's move, as the views want it: x: where the needle is; X: where the carriage is when it works
const opOf = o => (o.go ? { op: 'x', bed: KEY[o.go[0][0]], n: num(o.go[0]), to: KEY[o.go[1][0]], m: num(o.go[1]), x: o.x, X: o.X } : { op: o.cast ? 't' : 'k', bed: KEY[o.on[0]], n: num(o.on), x: o.x, X: o.X, by: o.by, loop: loopOf(o) });
function applyOp(B, op) {
  const here = B[op.bed][op.n];
  if (op.op === 'x') { B[op.to][op.m].push(...here); B[op.bed][op.n] = []; } else B[op.bed][op.n] = [here[0] || op.loop];
}

// ---- what is happening and why: j: the pass within step i; again: one of the repeats
function sayOf(i, p, k, four, again) {
  const up = (b, f) => (four ? `the empty <b>${b ? 'back' : 'front'} upper</b> needles facing them` : `the empty needles facing them on the ${b ? 'back' : 'front'} bed`) + (f || '');
  const half = p.half, one = four ? 'one needle' : 'two needles', nx = four ? ' On four beds a loop on an upper bed always moves on in the very next pass.' : '', dn = four ? 'Down again' : 'Back again', side = p.to > 0 ? 'right' : 'left', back = four ? 'back beds' : 'back bed', line = four ? 'The back beds go back into line.' : 'The back bed goes back into line.';
  if (i === 0) return [
    `Three tubes side by side, each with its own carrier: 1 for the left sleeve (B), 2 for the body (A), 3 for the right sleeve (C). The front needles take the yarn first, but only every other ${four ? 'one' : 'one of those in use'}: two empty neighbours catching it in the same pass would pull each other&rsquo;s loop straight out again.${four ? '' : ' Each bed uses only every other needle, so that every loop faces an empty needle on the other bed.'}`,
    `Home along the ${four ? 'back lower' : 'back'} bed, again every other needle. At each edge the yarn turns from the front layer to the back one, and that closes the tube.`,
    'Out again: the front needles left out take their loops.', 'And home: the back needles left out. Each tube now has its front layer on the front bed and its back layer on the back bed.'][k];
  if (i === 1) return `The front layer. Every other stitch of a rib faces the other way, and only a needle of the opposite bed can knit it so. These loops go to ${up(1)}, are knitted there and come back to their own needles, all in one pass. Follow the filled loop.`;
  if (i === 2) return k === 0 ? `On the way home the same happens to the back layer: every other loop goes to ${up(0)}, is knitted there and comes back.` : `These two passes make one round of rib. ${ROUNDS.rib} rounds make the cuffs and the hem.`;
  if (i === 3) return ['Above the rib every stitch faces the same way, so no loop has to leave its needle. This pass knits the three fronts, each from its own carrier.', 'The pass home knits the three backs. Front, round the edge, back: one round of each tube.', `${ROUNDS.plain} rounds of each tube, side by side: three yarns, six layers of fabric at once. The finished fabric is pulled down through the gap.`][k];
  if (i < 7) {
    const who = i === 6 ? (half ? 'the right edge loop of the front layer and the left one of the back' : 'the left edge loop of the front layer and the right one of the back') : half ? 'the back layer of B and the front layer of C' : 'the front layer of B and the back layer of C';
    if (again) return i === 4 ? `The same once more: ${one} nearer the body, by way of the upper beds.` : i === 5 ? `${four ? 'Up, over, down' : 'Across, over, back'}, then a round of the body: once for every loop of the sleeve&rsquo;s edge, until no sleeve loops are left. The seam grows from the underarm up.` : 'The same at every round, until only the neck is left.';
    if (p.kind === 'park') return i === 4 ? 'The carriers are set down where no needle is about to rise: 1 and 3 outside the sleeves, 2 over the resting middle of the body.' : 'Carrier 2 is set down beside the body, ready for the next round.';
    if (p.kind === 'rack') return p.to ? `The ${back} ${four ? 'rack' : 'racks'} ${one} to the ${side}. The loops waiting on ${four ? 'them ride' : 'it ride'} along; the loops waiting on the front stay where they are while the back needles slide past.` : line;
    if (p.knit) return i === 5 ? (p.d > 0 ? 'Carrier 2 knits the front of the body. At the edge needles that hold two loops, the sleeve&rsquo;s and the body&rsquo;s, it draws one new loop through both: the sleeve is fixed there.' : 'And the back of the body, the same way at its edges.') : p.d > 0 ? 'Carrier 2 knits the round. The edge needles draw one loop through two, so the body is one stitch narrower there.' : 'And the back layer, home.';
    if (p.down) return i === 4 ? `They come ${four ? 'down' : 'back'}, each ${one} nearer the body than it was.${nx}` : i === 5 ? `${dn}. The edge loop of each sleeve lands on a needle that already holds the body&rsquo;s edge loop: that needle now holds both.` : `${dn}, onto their neighbours: these needles now hold two loops each.`;
    const why = half ? 'Now the other half, with the beds racked the other way' : i === 4 ? 'The sleeves have to reach the body, and a loop cannot slide along its own bed: it has to cross the gap and come back while the beds are racked' : i === 5 ? 'One more move brings the sleeves up to the body' : 'To narrow the body, its own edge loops make the same trip';
    return `${why}. A transfer pass, no yarn: ${who} go ${four ? 'up to the upper needles facing them' : 'across to the empty needles facing them'}.`;
  }
  if (again) return 'Along the front needle by needle, over to the back layer at the far edge, and back along it, until one loop is left.';
  if (p.kind === 'park') return 'Carrier 2 is set down behind the work, over needles that are already empty.';
  if (p.kind === 'rack') return p.to ? `The ${back} ${four ? 'rack' : 'racks'} ${one} to the right, taking the loop over its neighbour.` : line;
  if (p.knit) return 'Carrier 2 draws one new loop through both. That locks the first stitch, and the new loop is the next one to move.';
  return p.down ? `It comes ${four ? 'down' : 'back'} onto its neighbour, which now holds two loops.` : `Loops left open would run. So the edge loop goes ${four ? 'up to the back upper needle facing it' : 'across to the empty needle facing it'}, to be set on its neighbour.`;
}

// ---- the passes one after another, with their times. Repeats of the rib and the plain rounds leave every loop where it was, so the
// carriage makes one long sweep for them; the other repeats are worked through quickly, needle by needle
const SLOW = 0.6, QUICK = { 4: 3, 5: 17, 6: 7, 7: 16 };
function build(beds) {
  const S = new Sweater(beds), four = beds === 4, steps = []; let cx = -1.5, half = 0;
  let moved = 0;
  const push = (p, i, dur, k, again) => {
    const ops = p.ops.map(opOf), knit = ops.some(o => o.op !== 'x'), a = p.X ? p.X[0] : cx, b = p.X ? p.d * Math.max(p.X[1] * p.d, ...Object.values(p.feeds).map(w => w[1] * p.d + 0.7)) : cx, to = p.after.rack;   // (the carrier rides 0.6 behind the carriage, to the end of its way)
    if (!again && k === 0) half = 0;
    const q = { kind: p.kind, knit, d: p.d, to, down: p.kind === 'stroke' && !knit && p.before.rack !== 0, half };
    const s = { stage: STAGE[i], kind: p.kind === 'stroke' ? (ops.some(o => o.op === 't') ? 'tuck' : !knit ? 'xfer' : i === 7 ? 'bind' : 'knit') : p.kind === 'again' ? 'ff' : p.kind, dir: p.d || (p.kind === 'again' ? 1 : 0), a, b, ops, feeds: p.feeds || {}, rack: p.before.rack, r0: p.before.rack, r1: to, dur, follow: p.follow, say: sayOf(i, q, k, four, again), slow: !again, on: [p.before.on, p.after.on], at: [p.before.at, p.after.at], grown: [p.before.grown, p.after.grown], cx0: cx, moved: [moved, moved += q.down && (i === 4 || i === 5) ? S.pitch / 2 : 0] };
    if (s.kind === 'ff') { s.a = 0; s.b = NN - 1; s.cx0 = cx; }
    if (p.kind === 'rack' && !to) half = 1 - half;       // (each move is two halves: up, rack, down, back into line; then the other loops)
    steps.push(s); cx = s.b;
  };
  S.steps.forEach((st, i) => {
    const l = S.passes.slice(st.t[0], st.t[st.t.length - 1]);
    l.forEach((p, k) => {
      if (p.kind !== 'again') return push(p, i, p.s * SLOW, k, false);
      if (i < 4) return push(p, i, p.s, k, true);
      const w = p.list.map(q => (q.kind === 'park' ? 0.25 : q.kind === 'rack' ? 0.6 : 1)), sum = w.reduce((x, y) => x + y, 0);
      p.list.forEach((q, j) => push(q, i, QUICK[i] * w[j] / sum, k, true));
    });
  });
  const z = steps[steps.length - 1];
  steps.push({ ...z, kind: 'off', dir: 0, ops: [], feeds: {}, a: z.b, b: z.b, cx0: z.b, follow: null, dur: 3, on: [z.on[1], z.on[1]], at: [z.at[1], z.at[1]], grown: [z.grown[1], z.grown[1]], moved: [moved, moved], say: 'The yarn is cut and drawn through the last loop, the take-down lets go, and the sweater comes off the machine finished: no seams to sew.' });
  let T = 0; for (const s of steps) { s.t0 = T; T += s.dur; s.t1 = T; }
  return { S, steps, total: T, four };
}
const CACHE = {};
export function sweaterProgram(beds) { return CACHE[beds] || (CACHE[beds] = build(beds)); }

// ------------------------------------------------------------------------------------------------
// the moment t (0..1): the pass under way, how far the carriage is through it, and the beds with the moves it has already passed
// ------------------------------------------------------------------------------------------------
export const RUN = 0.18, REACH = 0.5;                    // the run-in to where a pass begins; a needle works while the carriage is this near
export function sweaterAt(t, beds) {
  const P = sweaterProgram(beds), T = Math.min(t, 0.99999) * P.total; let i = P.steps.findIndex(s => T < s.t1); if (i < 0) i = P.steps.length - 1;
  const s = P.steps[i], f = clamp((T - s.t0) / s.dur), stroke = s.ops.length > 0, g = stroke || s.kind === 'ff' ? clamp((f - RUN) / (1 - RUN)) : 0, d = s.dir;
  const cx = !d ? s.cx0 : f < RUN ? s.cx0 + (s.a - s.cx0) * smooth(f / RUN) : s.a + (s.b - s.a) * g;
  const B = copyBeds(s.beds0 ||= bedsOf(s.on[0])), done = [], now = [];
  // (the carriage works only on its way across, not on the run-in)
  if (stroke && f >= RUN) for (const o of s.ops) { const u = (cx - o.X) * d; if (u > REACH) { applyOp(B, o); done.push(o); } else if (u >= -REACH - 1e-9) now.push(o); }
  const rack = s.kind === 'rack' ? s.r0 + (s.r1 - s.r0) * smooth(f) : s.rack, car = {};
  // the carriers: one that feeds rides just behind the carriage over its own tube; set down in between
  let by = null;
  for (let c = 1; c <= CARRIERS; c++) {
    if (c > 3) { car[c] = { x: park(c), on: false }; continue; }
    const w = s.feeds[c], x = w ? (f < RUN ? w[0] : clamp(cx - 0.6 * d, Math.min(...w), Math.max(...w))) : s.at[0][c] + (s.at[1][c] - s.at[0][c]) * (s.kind === 'park' ? smooth(f) : 0);
    const on = !!w && f >= RUN && (x - w[0]) * d > 0 && (w[1] - x) * d > 1e-9; if (on) by = c;
    car[c] = { x, on: c === 2 || s.stage < 4, active: on };
  }
  const q = s.kind === 'ff' ? f : g, G = k => s.grown[0][k] + (s.grown[1][k] - s.grown[0][k]) * q, A = G('a'), rows = P.four ? 1 : 2, top = ROUNDS.rib + ROUNDS.body;
  return {
    t, beds, prog: P, four: P.four, i, n: P.steps.length, f, g, kind: s.kind, stage: s.stage, stageName: STAGES[s.stage], step: { ...s, car: by }, cx, rack, car, bed: B, done, now,
    rounds: { B: G('b'), A: Math.min(A, top), C: G('c'), Y: Math.max(0, A - top) * rows }, moved: s.moved[0] + (s.moved[1] - s.moved[0]) * g, follow: s.follow, say: s.say, slow: s.slow, off: s.kind === 'off' ? f : 0,
  };
}
// (the loop the caption is about)
export const follows = (l, S) => S.follow === `${l.t.toLowerCase()}${l.l - 1}.${l.w}`;
// the body's needles in round j (from 1) above the underarm: the sleeves are taken in over the first ones, then the shoulders step in
export function yokeSpan(j) { const k = Math.max(0, Math.ceil(j - 1e-6) - JOIN); return { lo: YOKE.lo + k, hi: YOKE.hi - k }; }
// the start time (0..1) of each stage, for the stage chips
export function stageStarts(beds) { const P = sweaterProgram(beds); return STAGES.map((_, k) => P.steps.find(s => s.stage === k).t0 / P.total); }
