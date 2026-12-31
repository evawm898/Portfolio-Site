// knitting-machines-sweater.js — Animation 7's knitting program: a sweater, pass by pass.
//
// ONE MODEL, EVERY VIEW. The needle map, the hanging garment and the 3D machine all draw from
// sweaterAt(t, beds): which loop sits on which needle of which bed, what each needle does in the
// pass the carriage is making, where the carriage and each yarn carrier are, how many rounds each
// tube has knit, and a plain sentence on what is happening and why.
//
// SCHEMATIC, NOT A REAL PROGRAM. 44 needles stand for hundreds; one round of each stage is shown
// pass by pass, and the repeats are run through quickly. The rules are the real ones:
//  * a tube is two layers: layer 1 (the front of the sweater) on the front lower bed, layer 2 (the
//    back) on the back lower bed; the yarn goes along the front, round the edge and back along the back;
//  * one carrier per tube: each sleeve and the body is its own ring of yarn until the join;
//  * a transfer pass uses no yarn: a needle hands its loop to the needle facing it across the gap;
//  * racking shifts the back beds sideways between passes, so a loop handed back lands one or two
//    needles over;
//  * a loop sent to an upper bed comes down again in the very next pass (US 11,713,525);
//  * two beds (half gauge): each layer uses every other needle, so each needle has an empty partner
//    across the gap; four beds (full gauge): every lower needle is used, and the partner is the
//    opposite upper bed.
// Beds: 'bu' back upper, 'bl' back lower, 'fl' front lower, 'fu' front upper. Needle x on the page is
// n for the front beds and n + rack for the back beds.
// ------------------------------------------------------------------------------------------------

export const NN = 44;
export const TUBES = {
  B: { name: 'left sleeve', car: 1, lo: 2, hi: 9 },
  A: { name: 'body', car: 2, lo: 14, hi: 29 },
  C: { name: 'right sleeve', car: 3, lo: 34, hi: 41 },
};
export const BEDKEYS = ['bu', 'bl', 'fl', 'fu'];
export const BEDNAME = { bu: 'back upper', bl: 'back lower', fl: 'front lower', fu: 'front upper' };
export const STAGES = ['Cast-on', 'Rib', 'Rib to plain', 'Body and sleeves', 'Join', 'Shoulders', 'Bind-off'];
// rounds of each part, for the garment drawing
export const ROUNDS = { rib: 8, body: 30, yoke: 14 };
// how wide the yoke is once joined, and at the neck
export const JOIN = 6;                                   // needles each sleeve moves in
export const YOKE = { lo: 8, hi: 35 }, NECK = { lo: 12, hi: 31 };
export const CARRIERS = 12;                              // carriers on the rails, as on the MACH2X: 3 in use, the rest parked

// carriers park at the right-hand end, in order (the spares packed closer)
const park = c => (c <= 3 ? NN + 0.6 + c * 0.9 : NN + 3.9 + (c - 3) * 0.62);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const empty = () => Object.fromEntries(BEDKEYS.map(k => [k, Array.from({ length: NN }, () => [])]));
const copyBeds = B => Object.fromEntries(BEDKEYS.map(k => [k, B[k].map(a => a.slice())]));
const lower = l => (l === 1 ? 'fl' : 'bl');
const front = k => k[0] === 'f';
// the needle facing bed k across the gap: on two beds, the other lower bed; on four, the opposite upper
// bed for a lower needle (and the opposite lower bed for an upper one)
const partnerBed = (k, four) => four ? ({ fl: 'bu', bl: 'fu', bu: 'fl', fu: 'bl' })[k] : ({ fl: 'bl', bl: 'fl' })[k];
// needle on bed `to` that faces needle n of bed `from` at rack R (back beds sit at x = n + R)
const facing = (from, n, to, R) => front(from) === front(to) ? n : front(from) ? n - R : n + R;

// which needles each layer of a tube uses: every needle on four beds, every other on two
function layerNeedles(lo, hi, l, four) {
  const all = range(lo, hi);
  return four ? all : all.filter(n => (n % 2 === 0) === (l === 1));
}

// ------------------------------------------------------------------------------------------------
// building the program
// ------------------------------------------------------------------------------------------------
function build(four) {
  const B = empty();
  const steps = [];
  const car = {};
  for (let c = 1; c <= CARRIERS; c++) car[c] = { x: park(c), on: false };
  const rounds = { B: 0, A: 0, C: 0, Y: 0 };
  const span = { B: { ...TUBES.B }, A: { ...TUBES.A }, C: { ...TUBES.C }, Y: null };
  let rack = 0, cx = NN + 3, stage = 0;
  const snap = () => ({ beds: copyBeds(B), car: JSON.parse(JSON.stringify(car)), rounds: { ...rounds }, span: JSON.parse(JSON.stringify(span)), rack, cx });
  // one pass of the carriage: ops are applied in the order the carriage meets them
  const pass = (o) => {
    const s = { stage, kind: o.kind, dir: o.dir, car: o.car || null, lo: o.lo, hi: o.hi, ops: o.ops, rack, dur: o.dur, say: o.say, slow: !!o.slow, tube: o.tube, layer: o.layer, before: snap(), add: o.add || null };
    s.ops.sort((a, b) => (a.x - b.x) * o.dir);
    // apply
    for (const op of s.ops) applyOp(B, op);
    if (o.car) { car[o.car].x = o.dir > 0 ? o.hi + 0.6 : o.lo - 0.6; car[o.car].on = true; }
    if (o.add) for (const k in o.add) rounds[k] += o.add[k];
    cx = o.dir > 0 ? o.hi + 2 : o.lo - 2;
    s.after = snap();
    steps.push(s);
  };
  const rackTo = (R, dur, say) => { steps.push({ stage, kind: 'rack', dir: 0, ops: [], r0: rack, r1: R, rack, dur, say, before: snap() }); rack = R; steps[steps.length - 1].after = snap(); };
  const ff = (add, dur, say, lo, hi, carId) => { steps.push({ stage, kind: 'ff', dir: 1, ops: [], car: carId || null, lo, hi, rack, dur, say, add, before: snap() }); for (const k in add) rounds[k] += add[k]; steps[steps.length - 1].after = snap(); };
  const knitOps = (k, ns, t, l, op = 'k') => ns.map(n => ({ op, bed: k, n, x: front(k) ? n : n + rack, loop: { t, l } }));
  const xferOps = (k, ns, four) => ns.map(n => { const to = partnerBed(k, four), m = facing(k, n, to, rack); return { op: 'x', bed: k, n, to, m, x: front(k) ? n : n + rack }; });

  // ---- 0 · cast-on: each tube's carrier comes in and lays yarn on its needles, front then back
  stage = 0;
  for (const id of ['B', 'A', 'C']) {
    const T = TUBES[id], c = T.car;
    pass({ kind: 'tuck', dir: -1, car: c, lo: T.lo, hi: T.hi, tube: id, layer: 1, ops: knitOps('fl', layerNeedles(T.lo, T.hi, 1, four), id, 1, 't'), dur: id === 'B' ? 2.2 : 1.0, slow: id === 'B',
      say: `Carrier ${c} comes in from the side and lays its yarn over the front needles of ${id === 'A' ? 'the body' : 'the ' + T.name} (${id}). Each needle catches it with a tuck: a loop with nothing to pull through yet.` });
    pass({ kind: 'tuck', dir: 1, car: c, lo: T.lo, hi: T.hi, tube: id, layer: 2, ops: knitOps('bl', layerNeedles(T.lo, T.hi, 2, four), id, 2, 't'), dur: id === 'B' ? 2.2 : 1.0, slow: id === 'B',
      say: `Back the other way, on the back bed: the yarn turns round the edge and the back needles catch it. Front and back joined at both edges make a ring: the start of a tube.` });
  }
  // ---- 1 · rib: half the loops of each layer move across to make room for the rib's back stitches
  stage = 1;
  const ribSplit = (id, l) => {
    // which of the layer's needles carry the rib's back (purl) stitches
    const ns = layerNeedles(TUBES[id].lo, TUBES[id].hi, l, four);
    return ns.filter((n, i) => i % 2 === 1);
  };
  {
    const ops = [];
    for (const id of ['B', 'A', 'C']) for (const l of [1, 2]) ops.push(...xferOps(lower(l), ribSplit(id, l), four));
    pass({ kind: 'xfer', dir: 1, lo: 2, hi: 41, ops, dur: 3.4, slow: true,
      say: four ? 'Setting up the rib. A rib needs stitches that face the other way, so every other loop is handed across the gap: front-layer loops up to the <b>back upper</b> bed, back-layer loops up to the <b>front upper</b> bed. No yarn is used: this is a transfer pass.'
        : 'Setting up the rib. A rib needs stitches that face the other way, so every other loop is handed across the gap to the <b>empty needle</b> facing it on the other bed. Half gauge left those needles free for exactly this. No yarn is used: this is a transfer pass.' });
  }
  const ribRound = (slow) => {
    for (const id of ['B', 'A', 'C']) {
      const T = TUBES[id];
      for (const l of [1, 2]) {
        const ns = layerNeedles(T.lo, T.hi, l, four), back = new Set(ribSplit(id, l));
        const ops = [];
        for (const n of ns) {
          if (back.has(n)) { const k = partnerBed(lower(l), four); ops.push(...knitOps(k, [facing(lower(l), n, k, 0)], id, l)); }
          else ops.push(...knitOps(lower(l), [n], id, l));
        }
        pass({ kind: 'knit', dir: l === 1 ? -1 : 1, car: T.car, lo: T.lo, hi: T.hi, tube: id, layer: l, ops, add: l === 2 ? { [id]: 1 } : null, dur: slow && id === 'B' ? 2.6 : 0.9, slow: slow && id === 'B',
          say: l === 1 ? `Rib, ${id === 'A' ? 'body' : T.name} (${id}), front layer: carrier ${T.car} feeds the needles of ${four ? 'the front lower bed and the back upper bed' : 'both beds'}, so the knit and the back stitches alternate: 1&times;1 rib.`
            : `Back layer: the same, on ${four ? 'the back lower bed and the front upper bed' : 'the back bed and the front needles it borrows'}. One round of rib done on this tube.` });
      }
    }
  };
  ribRound(true);
  ff({ B: ROUNDS.rib - 1, A: ROUNDS.rib - 1, C: ROUNDS.rib - 1 }, 2.4, `And again: ${ROUNDS.rib} rounds of rib on all three tubes, each with its own carrier.`, 2, 41);
  // ---- 2 · rib to plain: the back stitches come home
  stage = 2;
  {
    const ops = [];
    for (const id of ['B', 'A', 'C']) for (const l of [1, 2]) { const k = partnerBed(lower(l), four); ops.push(...xferOps(k, ribSplit(id, l).map(n => facing(lower(l), n, k, 0)), four)); }
    pass({ kind: 'xfer', dir: -1, lo: 2, hi: 41, ops, dur: 3.4, slow: true,
      say: four ? 'The cuffs and hem are done, so the rib ends. The parked back stitches are handed down from the upper beds to the lower needles facing them. Each layer is now plain knitting on <b>every</b> needle of its own lower bed.'
        : 'The cuffs and hem are done, so the rib ends. The borrowed back stitches are handed back across the gap. Each layer is plain knitting again on every other needle, and the needles across from it are empty again.' });
  }
  // ---- 3 · body and sleeves: round after round, one layer per pass
  stage = 3;
  const round = (ids, slow, yokeSpan) => {
    for (const id of ids) {
      const T = id === 'Y' ? yokeSpan : TUBES[id], c = id === 'Y' ? 2 : T.car, t = id === 'Y' ? 'A' : id;
      for (const l of [1, 2]) {
        pass({ kind: 'knit', dir: l === 1 ? -1 : 1, car: c, lo: T.lo, hi: T.hi, tube: t, layer: l, ops: knitOps(lower(l), layerNeedles(T.lo, T.hi, l, four), t, l), add: l === 2 ? { [id]: 1 } : null, dur: slow && (id === 'B' || id === 'Y') ? 2.2 : 0.8, slow: slow && (id === 'B' || id === 'Y'),
          say: id === 'Y' ? (l === 1 ? 'The yoke: carrier 2 alone now knits one tube that runs across the body and both sleeves. Front layer first&hellip;' : '&hellip;then the back layer. Sleeve carriers 1 and 3 have been taken out and wait at the side.')
            : l === 1 ? `Plain knitting. ${id === 'A' ? 'Body' : T.name[0].toUpperCase() + T.name.slice(1)} (${id}), front layer: carrier ${c} travels with the carriage and every ${four ? '' : 'other '}needle under it knits. The others miss.`
              : `Then back the other way on the back layer of ${id}. Front, round the edge, back: one round of a tube. The finished fabric is pulled down through the gap below the beds.` });
      }
    }
  };
  round(['B', 'A', 'C'], true);
  ff({ B: ROUNDS.body - 1, A: ROUNDS.body - 1, C: ROUNDS.body - 1 }, 3.2, `${ROUNDS.body} rounds of each tube, side by side: three rings of yarn, three carriers, six layers of fabric in progress at once.`, 2, 41);
  // ---- 4 · join: the sleeves move in, two needles at a time, until their inner edges overlap the body's
  stage = 4;
  const move = (groups, d, slow, why) => {
    // groups: [{ id, l, dir }]; up (or across), rack, down, for each rack direction in turn
    for (const sgn of [1, -1]) {
      const gs = groups.filter(g => (g.dir * (g.l === 1 ? 1 : -1)) === sgn);
      if (!gs.length) continue;
      const up = [];
      for (const g of gs) up.push(...xferOps(lower(g.l), occupied(B, lower(g.l), g.id, g.l), four));
      const lo = Math.min(...up.map(o => o.n)), hi = Math.max(...up.map(o => o.n));
      pass({ kind: 'xfer', dir: 1, lo, hi, ops: up, dur: slow ? 2.6 : 0.6, slow,
        say: why || (four ? `Joining. The sleeves move in toward the body (US 6,655,175). ${gs.map(g => `The ${g.l === 1 ? 'front' : 'back'} layer of ${g.id === 'B' ? 'the left sleeve' : 'the right sleeve'} (${g.id}) goes up to the ${g.l === 1 ? 'back' : 'front'} upper bed`).join('; ')}&hellip;` : `Joining. The loops of ${gs.map(g => g.id).join(' and ')} are handed across the gap to the empty needles facing them&hellip;`) });
      rackTo(sgn * d, slow ? 1.6 : 0.4, `&hellip;the back beds rack ${d} needles ${sgn > 0 ? 'right' : 'left'}, sliding the parked loops along with them&hellip;`);
      const down = [];
      for (const g of gs) { const k = partnerBed(lower(g.l), four); down.push(...xferOps(k, occupied(B, k, g.id, g.l), four)); }
      const lo2 = Math.min(...down.map(o => o.x)), hi2 = Math.max(...down.map(o => o.x));
      pass({ kind: 'xfer', dir: -1, lo: lo2, hi: hi2, ops: down, dur: slow ? 2.6 : 0.6, slow,
        say: `&hellip;and in the very next pass they are handed back down. Each lands ${d} needle${d > 1 ? 's' : ''} ${sgn > 0 ? 'to the right' : 'to the left'} of where it started.${four ? ' A loop sent to an upper bed must move on in the very next pass (US 11,713,525).' : ''}` });
      rackTo(0, slow ? 0.8 : 0.3, 'The beds rack back into line.');
    }
  };
  const shifts = JOIN / 2;
  for (let i = 0; i < shifts; i++) {
    move([{ id: 'B', l: 1, dir: 1 }, { id: 'C', l: 2, dir: -1 }, { id: 'B', l: 2, dir: 1 }, { id: 'C', l: 1, dir: -1 }], 2, i === 0);
    span.B.lo += 2; span.B.hi += 2; span.C.lo -= 2; span.C.hi -= 2;
  }
  // carriers 1 and 3 knit out; the body's carrier takes over the whole ring
  span.Y = { ...YOKE };
  round(['Y'], true, span.Y);
  car[1].on = false; car[3].on = false; car[1].x = park(1); car[3].x = park(3);
  // ---- 5 · shoulders: a few rounds, then the edges step in
  stage = 5;
  let lo = YOKE.lo, hi = YOKE.hi;
  const dec = four ? 1 : 2, nDec = (NECK.lo - YOKE.lo) / dec;
  const yokeRounds = Math.floor((ROUNDS.yoke - 1) / nDec);
  for (let i = 0; i < nDec; i++) {
    // narrowing: each edge loop moves in onto its neighbour (left edges move right, right edges left)
    const edge = (n, l) => ({ n, l });
    const slow = i === 0;
    for (const sgn of [1, -1]) {
      const es = sgn > 0 ? [edge(lo, 1), edge(hi, 2)] : [edge(hi, 1), edge(lo, 2)];
      const ups = es.map(e => {
        const ns = layerNeedles(lo, hi, e.l, four);
        const n = sgn * (e.l === 1 ? 1 : -1) > 0 ? ns[0] : ns[ns.length - 1];
        return xferOps(lower(e.l), [n], four)[0];
      });
      pass({ kind: 'xfer', dir: 1, lo: Math.min(...ups.map(o => o.n)), hi: Math.max(...ups.map(o => o.n)), ops: ups, dur: slow ? 2.4 : 0.6, slow,
        say: four ? 'Shoulder shaping. An edge loop is handed up to the upper bed facing it&hellip;' : 'Shoulder shaping. An edge loop is handed across the gap to the empty needle facing it&hellip;' });
      rackTo(sgn * dec, slow ? 1.4 : 0.4, `&hellip;the back beds rack ${dec} needle${dec > 1 ? 's' : ''}&hellip;`);
      const downs = ups.map(o => ({ op: 'x', bed: o.to, n: o.m, to: partnerBed(o.to, four), m: facing(o.to, o.m, partnerBed(o.to, four), rack), x: front(o.to) ? o.m : o.m + rack }));
      pass({ kind: 'xfer', dir: -1, lo: Math.min(...downs.map(o => o.x)), hi: Math.max(...downs.map(o => o.x)), ops: downs, dur: slow ? 2.4 : 0.6, slow,
        say: '&hellip;and handed back down one wale in, on top of its neighbour. That needle now holds two loops, and knits through both next round: the edge has stepped in by one stitch.' });
      rackTo(0, slow ? 0.8 : 0.3, 'The beds rack back into line.');
    }
    lo += dec; hi -= dec;
    span.Y = { lo, hi };
    round(['Y'], slow, span.Y);
    if (yokeRounds > 1) ff({ Y: yokeRounds - 1 }, 1.0, 'A few more rounds of the yoke between decreases.', lo, hi, 2);
  }
  // ---- 6 · bind-off: each loop is knit and passed to its neighbour, all the way along, then cast off
  stage = 6;
  for (const l of [1, 2]) {
    const ns = layerNeedles(lo, hi, l, four);
    pass({ kind: 'bind', dir: l === 1 ? 1 : -1, car: 2, lo, hi, tube: 'A', layer: l, ops: ns.map(n => ({ op: 'b', bed: lower(l), n, x: n })), add: l === 2 ? { Y: 1 } : null, dur: 4.2, slow: true,
      say: l === 1 ? 'Binding off the neck. Each loop is knit one last time and handed to its neighbour, which knits through both: a chain that locks every stitch, needle by needle.' : 'The same along the back layer. When the last loop is locked, the sweater hangs free.' });
  }
  ff({}, 2.4, 'The take-down lets go, and the sweater comes off the machine finished: no seams to sew.', lo, hi);
  steps[steps.length - 1].kind = 'off';
  // timing
  let T = 0;
  for (const s of steps) { s.t0 = T; T += s.dur; s.t1 = T; }
  return { steps, total: T, four };
}

// needles of bed k holding loops of tube id, layer l
function occupied(B, k, id, l) { return B[k].map((a, n) => (a.some(L => L.t === id && L.l === l) ? n : -1)).filter(n => n >= 0); }
// (a needle's loops are listed from the one furthest down it to the one nearest its tip)
function applyOp(B, op) {
  const here = B[op.bed][op.n];
  if (op.op === 'k') { B[op.bed][op.n] = [op.loop]; }
  else if (op.op === 't') { here.push(op.loop); }
  else if (op.op === 'x') { if (op.m >= 0 && op.m < NN) B[op.to][op.m].push(...here.slice().reverse()); B[op.bed][op.n] = []; }
  else if (op.op === 'b') { B[op.bed][op.n] = []; }
}

const CACHE = {};
export function sweaterProgram(beds) { return CACHE[beds] || (CACHE[beds] = build(beds === 4)); }

// ------------------------------------------------------------------------------------------------
// the state at time t (0..1): the step under way, how far the carriage is through it, and the beds
// with the ops the carriage has already passed applied
// ------------------------------------------------------------------------------------------------
export function sweaterAt(t, beds) {
  const P = sweaterProgram(beds), T = Math.min(t, 0.99999) * P.total;
  let i = P.steps.findIndex(s => T < s.t1); if (i < 0) i = P.steps.length - 1;
  const s = P.steps[i], f = Math.max(0, Math.min(1, (T - s.t0) / s.dur));
  // the carriage: a short run-in from where it stopped, then across the pass
  const RUN = 0.18;
  const a = s.dir > 0 ? s.lo - 2 : s.hi + 2, b = s.dir > 0 ? s.hi + 2 : s.lo - 2;
  let cx, g;
  if (s.kind === 'rack') { cx = s.before.cx; g = 0; }
  else if (f < RUN) { g = 0; cx = s.before.cx + (a - s.before.cx) * smooth(f / RUN); }
  else { g = (f - RUN) / (1 - RUN); cx = a + (b - a) * g; }
  const beds2 = copyBeds(s.before.beds);
  const done = [], now = [];
  // (the carriage works only on its way across, not on the run-in back to where the pass begins)
  if (s.ops.length && f >= RUN) for (const op of s.ops) {
    const passed = s.dir > 0 ? op.x < cx - 0.5 : op.x > cx + 0.5;
    const under = Math.abs(op.x - cx) <= 0.5 + 1e-9;
    if (passed) { applyOp(beds2, op); done.push(op); } else if (under) now.push(op);
  }
  const rack = s.kind === 'rack' ? s.r0 + (s.r1 - s.r0) * smooth(f) : s.rack;
  // carriers: the active one rides just behind the carriage
  const car = JSON.parse(JSON.stringify(s.before.car));
  if (s.car && s.kind !== 'ff' && s.kind !== 'off') {
    const lag = s.dir > 0 ? -0.6 : 0.6;
    const x0 = s.dir > 0 ? s.lo - 0.6 : s.hi + 0.6;
    const x = f < RUN ? s.before.car[s.car].x + (x0 - s.before.car[s.car].x) * smooth(f / RUN) : Math.max(s.lo - 0.6, Math.min(s.hi + 0.6, cx + lag));
    car[s.car].x = x; car[s.car].on = true; car[s.car].active = f >= RUN;
  }
  if (s.kind === 'ff' || s.kind === 'off') for (const c in s.after.car) { car[c].x = s.before.car[c].x + (s.after.car[c].x - s.before.car[c].x) * f; car[c].on = s.after.car[c].on || s.before.car[c].on; }
  // after the join the sleeve carriers are out
  if (s.stage >= 4 && i >= P.steps.findIndex(z => z.stage === 4 && z.kind === 'knit')) { car[1].on = false; car[3].on = false; car[1].x = park(1); car[3].x = park(3); }
  const rounds = {};
  for (const k in s.before.rounds) rounds[k] = s.before.rounds[k] + (s.after.rounds[k] - s.before.rounds[k]) * (s.kind === 'ff' || s.kind === 'off' ? f : (s.kind === 'knit' || s.kind === 'bind') && s.add && s.add[k] ? g : 0);
  return {
    t, beds, prog: P, four: P.four, i, n: P.steps.length, step: s, f, g, kind: s.kind, stage: s.stage, stageName: STAGES[s.stage],
    cx, rack, car, bed: beds2, done, now, rounds, span: s.after.span, say: s.say, slow: s.slow,
    off: s.kind === 'off' ? f : 0,
  };
}
const smooth = x => x * x * (3 - 2 * x);
// the start time (0..1) of each stage, for the stage chips
export function stageStarts(beds) {
  const P = sweaterProgram(beds);
  return STAGES.map((_, k) => P.steps.find(s => s.stage === k).t0 / P.total);
}
