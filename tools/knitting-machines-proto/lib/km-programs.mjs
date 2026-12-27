// km-programs.mjs — what each animation and each notation panel of /knitting-machines.html means to show,
// written out by hand (check-logic.mjs). Nothing here is read from the page's code: a program that is wrong
// is wrong here, and is held to the machine rules before anything is compared with it.
import { nameOf, backSide, upperBed, needle } from './km-machine.mjs';
const all = n => Object.fromEntries(Array.from({ length: n }, (_, k) => ['F' + (k + 1), `c0.${k + 1}`]));
const K = n => 'K'.repeat(n);

// ------------------------------------------------------------------------------------------------
// the animations with single needles. Each is drawn twice from one moment, in 3D (view) and as a loop map (map); both are read
// back and compared with the program here
// ------------------------------------------------------------------------------------------------
// letters: the loops that carry a letter all the way through, by course and by the needle that made them. side: the view from the side
const ABC = { 'c0.4': 'A', 'c1.4': 'B', 'c2.4': 'C' }, letters = { cycle: ABC, actions: ABC, hold: { 'c0.4': 'A', 'c0.5': 'B' }, twobed: { 'c0.4': 'A', 'c0.5': 'B', 'c1.5': 'C' }, fourbed: { 'c0.4': 'A', 'c1.4': 'B' }, bindoff: { 'c0.1': 'A', 'c0.2': 'B', 'c1.2': 'C' } }, flank = ['cycle', 'actions', 'twobed', 'fourbed'];
// rate: how far the carriage goes in one unit of the animation's own time, in needles (1, but for Animation 9, whose time counts rows)
const A = (player, name, program, more = {}) => ({ player, name, program, view: player + '-main', map: true, letters: letters[player] || {}, side: flank.includes(player) ? player + '-side' : null, ...more });
const row = (letters, dir, more = {}) => ({ knit: letters, dir, car: 'A', ...more }), L = { A: -1 }, R = n => ({ A: n });       // the carrier waits left of the needles, or right of them
// a loop moved one needle to the right: across, the back bed racks, back down, the back bed home
const moveRight = k => [{ xfer: [['F' + k, 'B' + k]] }, { rack: 1 }, { xfer: [['B' + k, 'F' + (k + 1)]] }, { rack: 0 }];
const only = (n, k) => '.'.repeat(k - 1) + 'K' + '.'.repeat(n - k);
export const PROGRAMS = [
  A('cycle', 'Animation 1', { n: 7, start: all(7), cars: L, passes: [row(K(7), 1), row(K(7), -1)] }),
  A('actions', 'Animation 2 · knit', { n: 7, start: all(7), cars: L, passes: [row(K(7), 1), row(K(7), -1)] }, { variant: { use: 'knit' } }),
  A('actions', 'Animation 2 · tuck', { n: 7, start: all(7), cars: L, passes: [row('KKKTKKK', 1), row(K(7), -1)] }, { variant: { use: 'tuck' } }),
  A('actions', 'Animation 2 · miss', { n: 7, start: all(7), cars: L, passes: [row('KKK.KKK', 1), row(K(7), -1)] }, { variant: { use: 'miss' } }),
  // needle 4 hands its loop to the back needle opposite, which then knits it in the next row
  A('actions', 'Animation 2 · transfer', { n: 7, start: all(7), cars: R(7), passes: [{ xfer: [['F4', 'B4']] }, row({ F: 'KKK.KKK', B: '...K...' }, -1)] }, { variant: { use: 'transfer' } }),
  // needles 1 to 4 hold their loops through two short rows on 5 to 8, then all eight knit
  A('hold', 'Animation 3', { n: 8, start: all(8), cars: R(8), passes: [row('HHHHKKKK', -1, { from: 4, to: 7 }), row('HHHHKKKK', 1, { from: 4, to: 7 }), row(K(8), -1)] }),
  // two carriers, two rows each
  A('carrier', 'Animation 4', { n: 7, start: all(7), cars: { A: -1, B: -1 }, passes: ['A', 'A', 'B', 'B'].map((car, i) => row(K(7), i % 2 ? -1 : 1, { car })) }, { slow: 0.4 }),
  // needle 4's loop onto needle 5, then a row on all seven: needle 5 knits its two loops as one, needle 4, empty, catches the yarn
  A('twobed', 'Animation 6', { n: 7, start: all(7), cars: L, passes: [...moveRight(4), row(K(7), 1)] }),
  // needle 4's loop up to the back upper bed, knitted there, the new loop back down to needle 4
  A('fourbed', 'Animation 7', { n: 7, beds: ['F', 'B', 'U', 'O'], start: all(7), cars: L, passes: [{ xfer: [['F4', 'U4']] }, row({ F: 'KKK.KKK', U: '...K...' }, 1), { xfer: [['U4', 'F4']] }] }),
  A('weftwarp', 'Animation 9 · weft', { n: 7, start: all(7), cars: L, passes: [row(K(7), 1), row(K(7), -1)] }, { view: 'weft', map: false, rate: 7.7 }),
  A('caston', 'Cast-on', { n: 8, cars: L, passes: [row('.T.T.T.T', 1), row('T.T.T.T.', -1), row(K(8), 1)] }, { level: true }),
  // each loop onto its neighbour, which knits through both, along the row. The carrier stays near the stitch: past the needle
  // that goes next, or over needles already empty
  A('bindoff', 'Bind-off', { n: 5, start: all(5), cars: L, passes: [1, 2, 3, 4].flatMap(k => [...moveRight(k), row(only(5, k + 1), k % 2 ? 1 : -1, { from: k, to: k, ...(k % 2 ? { park: { A: Math.min(k + 3.5, 5.75) } } : {}) })]) }),
  // two yarns in every hook, across and back: each needle knits once a row (the second yarn makes no loops of its own)
  A('plating', 'Plating', { n: 5, start: all(5), cars: L, passes: [row(K(5), 1), row(K(5), -1)] }, { ply: true }),
  // two blocks of three, a carrier each. Each yarn tucks on the first needle of the other block and stops just past it; that needle then
  // knits the other yarn and casts the tuck off with its old loop
  A('intarsia', 'Intarsia', { n: 6, start: all(6), cars: { A: 6, B: -1 }, passes: [row('..TKKK', -1, { from: 2, to: 5, park: { A: 1.5 } }), row('KKKT..', 1, { car: 'B', from: 0, to: 3, park: { B: 3.5 } }),
    row('...KKK', 1, { from: 3, to: 5 }), row('KKK...', -1, { car: 'B', from: 0, to: 2 })] }),
];

// ------------------------------------------------------------------------------------------------
// Animation 9's warp needles: they rise together, four times. Yarn j (its guide hangs right of needle j; needle 1 is j 0) goes
// round needle j in one row and needle j + 1 in the next, and each new loop is drawn through the one before it. What each
// needle holds, one after another, by yarn
// ------------------------------------------------------------------------------------------------
export const WARP = { n: 7, rows: 4, holds: k => Array.from({ length: 5 }, (_, i) => (i % 2 ? k : k - 1)) };

// Animation 5: 144 needles, a feeder every 36. Whatever needle comes to feeder B holds a loop of yarn A, knits, and leaves with one of B
export const RING = { from: 'A', to: 'B' };

// The compound needle beside the latch needle, step by step: where the loops are. A latch needle has one place for a loop that
// it can still shut its hook on; a compound needle has two, because its slider can carry the old loop
export const COMPOUND = [{ i: 0, latch: [], compound: [] }, { i: 1, latch: [], compound: [] }, { i: 2, latch: [['A', 'hook']], compound: [['A', 'slider'], ['B', 'hook']] }];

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
  { name: '§12 cast-on', sel: HOW + '[data-sf-caston-passes] svg', want: () => [pass(1, o8(0, 1), o8(0, 0), '.T.T.T.T', '........'), pass(-1, o8(1, 1), o8(0, 0), 'T.T.T.T.', '........'), pass(1, o8(1, 1), o8(0, 0), 'KKKKKKKK', '........')] },
  // on two beds: a zigzag set-up course, then a tubular course on the needles it used
  { name: '§12 cast-on, two beds', sel: HOW + '[data-sf-zigzag] svg', want: () => [pass(1, o8(1, 0), o8(0, 1), 'K.K.K.K.', '.K.K.K.K'), pass(-1, o8(1, 0), o8(0, 1), 'K.K.K.K.', '........'), pass(1, o8(1, 0), o8(0, 1), '........', '.K.K.K.K')] },
  { name: '§12 bind-off', sel: HOW + '[data-sf-bindoff-passes] svg', want: () => { const c = chart(['RKKKKKKK', 'MRMMMMMM']); return [...c[0].filter(p => p.kind !== 'knit'), c[1][0]]; } },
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
// the three rule cards of section 10. low, up: the loops on every needle of a lower and an upper bed, oldest first; go: a loop
// moves from this bed, this needle, to that needle of the other; rack: how far the upper bed stands over
// ------------------------------------------------------------------------------------------------
const one = ['loop'];
export const CARDS = {
  park: [{ low: [one, one, [], one, one], up: [[], [], ['A'], [], []], go: ['low', 3, 3], rack: 0 }],
  next: [{ low: [[], one, one], up: [['A'], [], []], go: ['low', 1, 1], rack: 0 }, { low: [[], ['loop', 'A'], one], up: [[], [], []], go: ['up', 1, 2], rack: 1 }],
  split: [{ low: [one, one, ['B'], one, one], up: [[], [], ['A'], [], []], go: ['low', 3, 3], rack: 0 }],
};

// ------------------------------------------------------------------------------------------------
// Animation 8: the page works its program out by rule, so it is run again here, op by op, on a machine of its own, and held to the
// rules. The needles that must hold loops after each of its steps are written out by hand (needles counted from 0, as the page
// does). Gives the state after every pass, for the comparison with the drawing
// ------------------------------------------------------------------------------------------------
const span = (bed, a, b, by = 1) => { const o = []; for (let k = a; k <= b; k += by) o.push(bed + k); return o; };
const both = (l, by) => l.flatMap(([a, b]) => (by === 1 ? [...span('F', a, b), ...span('B', a, b)] : [...span('F', a, b - 1, 2), ...span('B', a + 1, b, 2)]));
export const SWEATER = {
  4: [both([[2, 9], [12, 27], [30, 37]], 1), 0, 0, 0, both([[4, 11], [12, 27], [28, 35]], 1), both([[12, 27]], 1), both([[16, 23]], 1), 1],
  2: [both([[2, 9], [12, 27], [30, 37]], 2), 0, 0, 0, both([[4, 11], [12, 27], [28, 35]], 2), both([[12, 27]], 2), both([[16, 23]], 2), 1],
};
const AHEAD = 4;                                                          // the transfer systems go four needles ahead of the knitting one, and behind it
export async function sweater(file) {
  const { Sweater } = await import(file), out = [], runs = {};
  for (const beds of [4, 2]) {
    const S = new Sweater(beds), four = beds === 4, task = `Animation 8, ${beds} beds`, seen = new Map(), on = {}, at = {}, after = [], num = id => +id.slice(1); let rack = 0, stroke = 0, waits = null;
    const say = (rule, i, what) => { const k = rule + what.replace(/\d+/g, '#'); if (seen.has(k)) { seen.get(k).n++; return; } const o = { part: 'model', task, rule, what: `pass ${i + 1}: ${what}`, n: 1 }; seen.set(k, o); out.push(o); };
    const x = id => num(id) + (backSide(id[0]) ? rack : 0), has = id => on[id] || [], mark = o => `${o.part}${o.layer}.${o.w}`;
    Object.assign(at, S.passes[0].before.at);
    const one = (p, i) => {
      for (const c in p.before.at) if (Math.abs(p.before.at[c] - at[c]) > 1e-6) say('carrier', i, `carrier ${c} was left at ${at[c]} and starts from ${p.before.at[c]}`);
      if (p.kind === 'rack') { rack = p.after.rack; if (Math.abs(p.after.rack - p.before.rack) > 2) say('racking', i, `the back beds rack ${Math.abs(p.after.rack - p.before.rack)} needles at once`); }
      else if (p.kind === 'park') Object.assign(at, p.after.at);
      else {
        stroke++; const { d } = p, off = { lead: AHEAD, knit: 0, trail: -AHEAD }, when = o => (x(o.go ? o.go[0] : o.on) - off[o.sys] * d) * d, ops = p.ops.slice(), worked = new Set();
        for (let q = 1; q < ops.length; q++) if (when(ops[q]) < when(ops[q - 1]) - 1e-6) say('order', i, `${ops[q].sys} works at needle ${x(ops[q].go ? ops[q].go[0] : ops[q].on)} before the carriage gets there`);
        for (const c in p.feeds) { const [a, b] = p.feeds[c]; if (Math.abs(a - at[c]) > 1e-6) say('carrier', i, `carrier ${c} is picked up at ${a}; it was left at ${at[c]}`); if ((b - a) * d <= 0) say('carrier', i, `carrier ${c} goes from ${a} to ${b} in a stroke that goes the other way`); }
        // no carrier over a needle that is raised, unless it feeds it. (a carrier waits where it was left until the carriage takes it along)
        const where = (c, X) => { const f = p.feeds[c]; if (!f) return at[c]; return (X - f[0]) * d <= 0 ? f[0] : (X - f[1]) * d >= 0 ? f[1] : X; };
        for (const o of ops) {
          const ids = o.go || [o.on], X = when(o) * d; ids.forEach(id => worked.add(id));
          for (const c of [1, 2, 3]) if (!(o.sys === 'knit' && c === +o.by)) for (const id of ids) if (Math.abs(where(c, X) - x(id)) < 0.5) say('carrier', i, `carrier ${c} stands over needle ${id}, which ${o.go ? 'hands over a loop' : 'knits from another carrier'}`);
          if (o.go) {
            const [a, b] = o.go; if (o.sys === 'knit') say('transfer', i, 'a loop is handed over by the knitting system'); if (backSide(a[0]) === backSide(b[0])) say('transfer', i, `a loop goes from ${a} to ${b}, on the same side of the gap`); if (four && upperBed(a[0]) === upperBed(b[0]) && !(a[0] + b[0]).match(/FB|BF/)) say('transfer', i, `a loop goes from ${a} to ${b}`);
            if (x(a) !== x(b)) say('transfer', i, `${a} hands over to ${b}, which is not opposite at rack ${rack}`); if (!has(a).length) say('transfer', i, `${a} has no loop to hand over`);
            on[b] = [...has(b), ...has(a)]; delete on[a];
          } else {
            const l = has(o.on), f = p.feeds[o.by]; if (!f || (x(o.on) - f[0]) * d < 0 || (f[1] - x(o.on)) * d < 0) say('feed', i, `${o.on} knits from carrier ${o.by}, which does not pass it`);
            if (o.cast) { if (l.length) say('cast-on', i, `${o.on} is cast on and already holds a loop`); if (ops.some(q => q.cast && q.on[0] === o.on[0] && num(q.on) === num(o.on) + S.pitch)) say('cast-on', i, 'neighbouring empty needles catch the yarn in the same pass: with no loops to hold it, it pulls straight out again'); }
            else if (!l.length) say('knit', i, `${o.on} knits with no loop on it`); if (l.length > 2) say('stack', i, `${o.on} knits through ${l.length} loops`);
            on[o.on] = [{ part: o.part, layer: o.layer, w: l.length ? l[0].w : o.w }];
          }
        }
        for (const c in p.feeds) at[c] = p.feeds[c][1];
        // a loop on an upper bed is worked in the very next stroke
        if (waits) for (const id of waits) if (!worked.has(id)) say('next pass', i, `the loop on upper needle ${id} waits while this stroke goes by`);
        waits = Object.keys(on).filter(id => four && upperBed(id[0]) && on[id].length);
      }
      const mine = Object.keys(on).filter(id => on[id].length).sort().map(id => id + ':' + on[id].map(mark).join('+')).join(' '), page = Object.keys(p.after.on).filter(id => p.after.on[id].length).sort().map(id => id + ':' + p.after.on[id].map(mark).join('+')).join(' ');
      if (mine !== page) say('state', i, 'the loops the page says are on the needles are not the ones these moves leave there');
    };
    S.passes.forEach((p, i) => { (p.kind === 'again' ? p.list : [p]).forEach(q => one(q, i)); after.push({ on: Object.fromEntries(Object.entries(on).filter(q => q[1].length).map(([k, l]) => [k, l.map(o => o.part)])), rack, at: { ...at } }); });
    if (waits && waits.length) say('next pass', S.passes.length - 1, `${waits.join(', ')} still hold loops at the end`);
    // step by step: which needles hold loops when it is done (0: the same ones as before; 1: one last loop somewhere)
    let want = null; if (S.steps.length !== SWEATER[beds].length) out.push({ part: 'model', task, rule: 'steps', what: `${SWEATER[beds].length} steps expected, the page has ${S.steps.length}` });
    S.steps.forEach((st, i) => { const w = SWEATER[beds][i], got = Object.keys(after[st.t[st.t.length - 1] - 1].on).sort(); if (w === 1) { if (got.length !== 1) out.push({ part: 'model', task, rule: 'steps', what: `one loop should be left at the end; ${got.length} are` }); return; } want = w || want; if (got.join() !== want.slice().sort().join()) out.push({ part: 'model', task, rule: 'steps', what: `after step ${i + 1} loops should be on ${want.length} needles, ${want[0]} to ${want[want.length - 1]}; they are on ${got.length}: ${got.slice(0, 6).join(' ')} …` }); });
    runs[beds] = { after, strokes: stroke, passes: S.passes.length };
  }
  return { out, runs };
}
