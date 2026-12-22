// km-programs.mjs — what each animation and each notation panel of /knitting-machines.html means to show,
// written out by hand (check-logic.mjs). Nothing here is read from the page's code: a program that is wrong
// is wrong here, and is held to the machine rules before anything is compared with it.
import { nameOf } from './km-machine.mjs';
const all = (n, from = 0, to = n - 1) => Object.fromEntries(Array.from({ length: n }, (_, k) => k).filter(k => k >= from && k <= to).map(k => ['F' + (k + 1), `c0.${k + 1}`]));
const K = n => 'K'.repeat(n);

// ------------------------------------------------------------------------------------------------
// the animations
// ------------------------------------------------------------------------------------------------
const cycle = (name, variant, letters, more = {}) => ({ player: 'cycle', view: 'cycle-main', name, variant, program: { n: 9, start: all(9), cars: { A: -1 }, passes: [{ knit: letters, dir: 1, car: 'A' }] }, ...more });
// Animation 2: one pass with yarn (a needle set to transfer has nothing to do in it: it misses), then the
// carriage's way back with no yarn, handing over the loops of the needles set to transfer
const actions = acts => ({
  player: 'actions', view: 'actions', name: 'Animation 2 · ' + acts.join(' '), variant: { acts },
  program: { n: 4, start: all(4), cars: { A: -1 }, passes: [{ knit: acts.map(a => ({ knit: 'K', tuck: 'T', miss: '.', transfer: '.' })[a]).join(''), dir: 1, car: 'A' }, ...(acts.includes('transfer') ? [{ xfer: [3, 2, 1, 0].filter(k => acts[k] === 'transfer').map(k => ['F' + (k + 1), 'B' + (k + 1)]) }] : [])] },
});
// a loop moved one needle to the right: across, rack, back, rack home
const moveRight = k => [{ xfer: [['F' + k, 'B' + k]] }, { rack: 1 }, { xfer: [['B' + k, 'F' + (k + 1)]] }, { rack: 0 }];
const colours = (name, variant, order) => ({
  player: 'carrier', view: 'carrier', name, variant, samples: 480, cost: 5,
  program: { n: 24, start: all(24), cars: Object.fromEntries([...new Set(order)].map(c => [c, -2 - 'ABCD'.indexOf(c)])), passes: order.map((c, i) => ({ knit: K(24), dir: i % 2 ? -1 : 1, car: c, park: { [c]: i % 2 ? -2 - 'ABCD'.indexOf(c) : 25 + 'ABCD'.indexOf(c) } })) },
});
export const PROGRAMS = [
  cycle('Animation 1', {}, K(9)),
  cycle('Animation 1, one after another', { wave: true }, K(9)),
  // with nothing holding the fabric down the old loop rides up with the needle: it never gets behind the
  // latch, so the new yarn only joins it in the hook, as in a tuck
  cycle('Animation 1, take-down off', { off: true }, 'T'.repeat(9)),
  actions(['knit', 'tuck', 'miss', 'transfer']), actions(['tuck', 'transfer', 'miss', 'knit']), actions(['transfer', 'transfer', 'tuck', 'knit']), actions(['knit', 'miss', 'tuck', 'tuck']),
  // needles 1 to 4 hold their loops while 5 to 8 knit three rows
  { player: 'hold', view: 'hold', name: 'Animation 3 · hold', cost: 3, program: { n: 8, start: all(8), cars: { A: 8 }, passes: [-1, 1, -1].map(dir => ({ knit: '....KKKK', from: 4, to: 7, dir, car: 'A' })) } },
  // needle 4's loop onto needle 5, then a row on the seven needles that hold loops
  { player: 'transfer', view: 'xfer', name: 'Animation 3 · transfer', program: { n: 8, start: all(8), cars: { A: -1 }, passes: [...moveRight(4), { knit: 'KKK.KKKK', dir: 1, car: 'A' }] } },
  colours('Animation 4 · stripes 2', { mode: 'stripes', n: 2 }, [...'AABBAABBAABB']),
  colours('Animation 4 · stripes 3', { mode: 'stripes', n: 3 }, [...'AABBCCAABBCC']),
  // the move of Animation 6, then the same move at the left edge, a row knit after each
  { player: 'twobed', view: 'twobed', name: 'Animation 6 · the move', span: [0, 0.599], program: { n: 8, start: all(8), passes: moveRight(4) } },
  { player: 'twobed', view: 'twobed', name: 'Animation 6 · the edge', span: [0.601, 1], cost: 2, program: { n: 8, start: all(8), cars: { A: -1 }, passes: [1, 2, 3, 4].flatMap(k => [...moveRight(k), { knit: '.'.repeat(k) + K(8 - k), from: k, to: 7, dir: k % 2 ? 1 : -1, car: 'A' }]) } },
  { player: 'caston', view: 'caston', name: 'Cast-on', program: { n: 8, cars: { A: -1 }, passes: [{ knit: 'T.T.T.T.', dir: 1, car: 'A' }, { knit: '.T.T.T.T', dir: -1, car: 'A' }, { knit: K(8), dir: 1, car: 'A' }] } },
  // each loop onto its neighbour, which then knits through both, along the row. The carrier waits over the
  // needles already emptied: past the working needle it would stand over the next one to move, so each time it
  // is first taken past with every needle at rest, and knits its one stitch on the way back
  { player: 'bindoff', view: 'bindoff', name: 'Bind-off', cost: 2, samples: 420, program: { n: 8, start: all(8), cars: { A: -1 }, passes: [1, 2, 3, 4, 5, 6, 7].flatMap(k => [...moveRight(k), { kick: 'A', x: k + 1 }, { knit: '.'.repeat(k) + 'K', from: k, to: k, dir: -1, car: 'A' }]) } },
];

// ------------------------------------------------------------------------------------------------
// the notation panels: a chart run on paper, giving the passes a panel should draw. A knitting pass shows
// the loops after it, a transfer or a racked move the loops before it (the panels' own convention, §04)
// ------------------------------------------------------------------------------------------------
export function chart(rows, { base = 'F', auto = true, empty = [] } = {}) {
  const n = rows[0].length, F = Array(n).fill(0), B = Array(n).fill(0);
  for (let k = 0; k < n; k++) { if (empty.includes(k)) continue; if (base === 'FB') { F[k] = B[k] = 1; } else if (base === 'match' && rows[0][k] === 'P') B[k] = 1; else F[k] = 1; }
  return rows.map((row, r) => {
    const dir = r % 2 ? -1 : 1, out = [], cells = row.split('').map((a, k) => ((a === 'L' && k === 0) || (a === 'R' && k === n - 1) ? 'K' : a));
    const across = list => { if (!list.length) return; out.push({ kind: 'xfer', F: F.slice(), B: B.slice(), moves: list.map(([b, k]) => [nameOf(b, k), nameOf(b === 'F' ? 'B' : 'F', k)]) }); for (const [b, k] of list) { const [a, z] = b === 'F' ? [F, B] : [B, F]; z[k] += a[k]; a[k] = 0; } };
    // before the row: a needle that is to knit gets its loops from the other bed; a front (back) miss sends them away
    if (auto) across(cells.map((a, k) => (a === 'U' && F[k] ? ['F', k] : a === 'W' && B[k] ? ['B', k] : 'KXLRSQ'.includes(a) && B[k] ? ['B', k] : a === 'P' && F[k] ? ['F', k] : null)).filter(Boolean));
    const yarn = { F: '', B: '' }, split = [];
    cells.forEach((a, k) => {
      yarn.F += 'KXLRSQ'.includes(a) ? 'K' : a === 'T' ? 'T' : '.'; yarn.B += a === 'P' ? 'K' : '.';
      if (a === 'S') { split.push(k); B[k] += F[k]; F[k] = 1; } else if ('KXLRQ'.includes(a)) F[k] = 1; else if (a === 'P') B[k] = 1; else if (a === 'T') F[k]++;
    });
    out.push({ kind: 'knit', dir, F: F.slice(), B: B.slice(), yarn, moves: split.map(k => [nameOf('F', k), nameOf('B', k)]) });
    across(cells.map((a, k) => ('XLR'.includes(a) ? ['F', k] : null)).filter(Boolean));
    for (const [letters, d] of [['L', -1], ['RS', 1]]) {
      const ks = cells.map((a, k) => (letters.includes(a) ? k : -1)).filter(k => k >= 0); if (!ks.length) continue;
      out.push({ kind: 'rack', rack: d, F: F.slice(), B: B.slice(), moves: ks.map(k => [nameOf('B', k), nameOf('F', k + d)]) });
      for (const k of ks) { F[k + d] += B[k]; B[k] = 0; }
    }
    return out;
  });
}
const TRI = { K: ['KKKKK', 'KKKKK'], P: ['KKKKK', 'KKPKK'], T: ['KKKKK', 'KKTKK'], M: ['KKKKK', 'KKMKK'], X: ['KKKKK', 'KKXKK'], L: ['KKKKK', 'KKLKK'], R: ['KKKKK', 'KKRKK'] };
const MINI = {
  jersey: Array(6).fill('KKKKKKKK'), rib: Array(6).fill('KPKPKPKP'), garter: ['KKKKKKKK', 'PPPPPPPP', 'KKKKKKKK', 'PPPPPPPP', 'KKKKKKKK', 'PPPPPPPP'], seed: ['KPKPKPKP', 'PKPKPKPK', 'KPKPKPKP', 'PKPKPKPK', 'KPKPKPKP', 'PKPKPKPK'],
  tuck: ['KKKKKKKK', 'KTKKKTKK', 'KKKKKKKK', 'KKKTKKKT', 'KKKKKKKK', 'KKKKKKKK'], floats: ['KKKKKKKK', 'KMMKKMMK', 'KKKKKKKK', 'KKKMMKKK', 'KKKKKKKK', 'KKKKKKKK'],
  eyelet: ['KKKKKKKK', 'KKKKKKKK', 'KLKKKKRK', 'KKKKKKKK', 'KKKKKKKK', 'KKKKKKKK'], cable: ['KKKKKKKK', 'KKKKKKKK', 'KKKRLKKK', 'KKKKKKKK', 'KKKKKKKK', 'KKKKKKKK'],
};
const ORDER = {
  jersey: [chart(['KKKKKK'])[0]], reverse: [chart(['PPPPPP'], { base: 'match' })[0]], rib: [chart(['KPKPKP'], { base: 'match' })[0]],
  tube: chart(['KKKKKK', 'PPPPPP'], { base: 'FB', auto: false }), garter: [chart(['KKKKKK', 'PPPPPP'], { base: 'match' })[1]],
};
const pass = (dir, F, B, yF, yB, moves = []) => ({ kind: 'knit', dir, F, B, yarn: { F: yF, B: yB }, moves });
const o8 = (a, b) => Array.from({ length: 8 }, (_, k) => (k % 2 ? b : a));
const HOW = '[data-km="startfinish"] ';
export const PANELS = [
  ...Object.keys(TRI).map(a => ({ name: '§04 notation ' + a, pick: { tab: a }, sel: '[data-km="notation"] [data-nt-passes] svg', want: () => chart(TRI[a])[1] })),
  ...Object.entries(MINI).flatMap(([p, rows]) => rows.map((_, r) => ({ name: `§04 chart ${p} row ${r + 1}`, pick: { preset: p, row: r }, sel: '[data-km="minichart"] [data-mc-passes] svg', want: () => chart(rows)[r] }))),
  ...Object.entries(ORDER).map(([k, l]) => ({ name: '§05 ' + k, sel: `[data-km="bedorder"] [data-bo="${k}"] [data-bo-pass] svg`, want: () => l.flat() })),
  // §12: a cast-on on one bed, every other needle tucked and then the ones it skipped, then all knit
  { name: '§12 cast-on', sel: HOW + '[data-sf-caston-passes] svg', want: () => [pass(1, o8(1, 0), o8(0, 0), 'T.T.T.T.', '........'), pass(-1, o8(1, 1), o8(0, 0), '.T.T.T.T', '........'), pass(1, o8(1, 1), o8(0, 0), 'KKKKKKKK', '........')] },
  // on two beds: a zigzag set-up course, then a tubular course on the needles it used
  { name: '§12 cast-on, two beds', sel: HOW + '[data-sf-zigzag] svg', want: () => [pass(1, o8(1, 0), o8(0, 1), 'K.K.K.K.', '.K.K.K.K'), pass(-1, o8(1, 0), o8(0, 1), 'K.K.K.K.', '........'), pass(1, o8(1, 0), o8(0, 1), '........', '.K.K.K.K')] },
  { name: '§12 bind-off', sel: HOW + '[data-sf-bindoff-passes] svg', want: () => chart(['RKKKKKKK', 'MRMMMMMM'])[1] },
  { name: '§13 tuck increase', sel: '[data-inc="tuck"] [data-inc-strip] svg', want: () => { const c = chart(['KKKKRM', 'KKKKTK'], { empty: [5] }); return [...c[0], ...c[1]]; } },
  { name: '§13 split increase', sel: '[data-inc="split"] [data-inc-strip] svg', want: () => chart(['KKKKSM'], { empty: [5] })[0] },
  { name: '§13 kickback increase', sel: '[data-inc="kick"] [data-inc-strip] svg', want: () => { const c = chart(['KKKKRM', 'KKKKQK'], { empty: [5] }); return [...c[0], ...c[1]]; } },
  { name: '§13 back miss', sel: '[data-float="back"] [data-float-pass] svg', want: () => chart(['KKKKK', 'KWWWK'])[1] },
  { name: '§13 front miss', sel: '[data-float="front"] [data-float-pass] svg', want: () => chart(['KKKKK', 'KUUUK'])[1] },
  // §09, what two beds unlock (needles in use drawn as holding a loop)
  { name: '§09 jersey', sel: '[data-unlock="jersey"] svg', want: () => [pass(1, o8(1, 1), o8(0, 0), 'KKKKKKKK', '........')] },
  { name: '§09 rib', sel: '[data-unlock="rib"] svg', want: () => [pass(1, o8(1, 0), o8(0, 1), 'K.K.K.K.', '.K.K.K.K')] },
  { name: '§09 tube', sel: '[data-unlock="tube"] svg', want: () => [pass(0, o8(1, 1), o8(1, 1), 'KKKKKKKK', 'KKKKKKKK')] },
  { name: '§09 half gauge', sel: '[data-unlock="half"] svg', want: () => [pass(0, o8(1, 0), o8(0, 1), 'K.K.K.K.', '.K.K.K.K')] },
  { name: '§09 spacer', sel: '[data-unlock="spacer"] svg', want: () => [pass(0, o8(1, 1), o8(1, 1), 'KKKKKKKK', 'KKKKKKKK')] },
];

// ------------------------------------------------------------------------------------------------
// Animation 7's own knitting program, held to the rules
// ------------------------------------------------------------------------------------------------
export async function sweater(file) {
  const { sweaterProgram, TUBES } = await import(file), out = [];
  for (const beds of [4, 2]) {
    const P = sweaterProgram(beds), four = beds === 4, task = `Animation 7, ${beds} beds`, seen = new Map();
    const say = (rule, i, what) => { const k = rule + what.replace(/\d+/g, '#'); if (seen.has(k)) { seen.get(k).n++; return; } const o = { part: 'model', task, rule, what: `pass ${i} (${P.steps[i].kind}): ${what}`, n: 1 }; seen.set(k, o); out.push(o); };
    const front = b => b[0] === 'f', upper = b => b[1] === 'u', X = (b, n, r) => (front(b) ? n : n + r);
    const keys = Object.keys(P.steps[0].before.beds);
    P.steps.forEach((s, i) => {
      const A = s.before.beds, Z = s.after.beds, working = s.ops.map(o => o.x);
      // a transfer: across the gap, to the needle opposite, everything handed over, no yarn
      for (const o of s.ops.filter(o => o.op === 'x')) {
        if (s.car) say('feed', i, 'a carrier feeds in a transfer pass');
        if (front(o.bed) === front(o.to)) say('transfer', i, `a loop goes from ${o.bed} to ${o.to}, on the same side of the gap`);
        if (X(o.bed, o.n, s.rack) !== X(o.to, o.m, s.rack)) say('transfer', i, `needle ${o.n} of ${o.bed} hands over to needle ${o.m} of ${o.to}, which is not opposite at rack ${s.rack}`);
        if (!A[o.bed][o.n].length) say('transfer', i, `needle ${o.n} of ${o.bed} has no loop to hand over`);
        if (Z[o.bed][o.n].length && !s.ops.some(q => q.to === o.bed && q.m === o.n)) say('transfer', i, `needle ${o.n} of ${o.bed} still holds a loop after handing over`);
      }
      // a loop on an upper bed goes on in the very next pass
      if (four && s.kind !== 'rack') {
        const next = P.steps.slice(i + 1).find(q => q.kind !== 'rack');
        for (const b of keys.filter(upper)) Z[b].forEach((l, n) => { if (l.length && next && !next.ops.some(q => q.op === 'x' && q.bed === b && q.n === n)) say('next pass', i, `loops stay on upper bed ${b} through the next pass (${next.kind})`); });
      }
      // knitting: on loops of its own tube, at most two at once; and the ways a course can start or end
      const knits = s.ops.filter(o => o.op === 'k');
      for (const o of knits) { const l = A[o.bed][o.n]; if (!l.length) say('knit', i, `needle ${o.n} of ${o.bed} knits with no loop on it`); if (l.length > 2) say('stack', i, `needle ${o.n} of ${o.bed} knits through ${l.length} loops`); }
      const tucks = s.ops.filter(o => o.op === 't' && !A[o.bed][o.n].length);
      if (tucks.some(o => tucks.some(q => q.bed === o.bed && q.n === o.n + 1))) say('cast-on', i, 'neighbouring empty needles tuck in the same pass: with no loops to hold it, the yarn pulls straight out again');
      const binds = s.ops.filter(o => o.op === 'b');
      if (binds.length) say('bind-off', i, 'each needle is simply emptied: no loop is handed to its neighbour, so nothing is locked');
      // the carriers: a pass starts from the side its carrier was left on, and nothing stands in its way
      if (s.car && s.kind !== 'ff') { const c = s.before.car[s.car]; if (c.on && (s.dir > 0 ? c.x > s.lo + 0.5 : c.x < s.hi - 0.5)) say('carrier', i, `carrier ${s.car} starts from the far side: it was left at ${c.x.toFixed(1)} and the pass begins at ${s.dir > 0 ? s.lo : s.hi}`); }
      if (working.length) { const lo = Math.min(...working), hi = Math.max(...working); for (const [c, q] of Object.entries(s.before.car)) if (+c !== +s.car && q.on && working.some(x => Math.abs(x - q.x) < 0.5)) say('carrier', i, `carrier ${c} is parked at ${q.x.toFixed(1)}, over needles working in this pass`); void lo; void hi; }
    });
    void TUBES;
  }
  return out;
}
