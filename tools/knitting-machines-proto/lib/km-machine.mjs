// km-machine.mjs — a knitting machine on paper, for check-logic.mjs.
//
// It knows nothing of the page's own code. A PROGRAM (what an animation or a notation panel means to show) is written out by
// hand in km-programs.mjs as a list of passes; run() expands it into STEPS, each the whole machine written out needle by needle:
//   F, B, U, O  the loops on each needle of the front (lower), back (lower), back upper and front upper bed, oldest first, ids
//               'c<course>.<needle>'; an empty list is an empty hook
//   zone        where each needle's oldest loop sits: 'hook', 'latch' (raised to tuck height), 'stem' (cleared), 'spring' (at
//               transfer height)
//   up          the needles raised, and how far: 'tuck' | 'clear' | 'transfer' | 'receive'; every other needle is at rest
//   rack        the back beds' offset, in needles
//   car         each carrier: { x: needle position (-1 = left of the first), dir, feeding: needle or null }
//   held        the needles that hold their loops while the others knit
// and rules() asserts the machine rules on the steps alone (never on the program that made them).
//
// A pass is one of
//   { knit: 'K K T M', dir: 1, car: 'A' }       one letter a needle: K knit, T tuck, M or . miss, H hold; front needles, or
//                                               { F: '...', U: '...' } for more beds. from, to: the needles the carrier passes
//   { xfer: [['F4', 'B4'], ...] }               loops handed across, no yarn
//   { rack: 1 }                                 the back beds moved to this offset
//   { kick: 'A', x: 5 }                         a carrier moved along with no needle raised
const clone = o => JSON.parse(JSON.stringify(o));
export const needle = s => ({ bed: s[0], k: +s.slice(1) - 1 });
export const nameOf = (bed, k) => bed + (k + 1);
export const backSide = b => b === 'B' || b === 'U', upperBed = b => b === 'U' || b === 'O';
export const place = (id, rack) => { const q = needle(id); return q.k + (backSide(q.bed) ? rack : 0); };

export function run({ n, beds = ['F', 'B'], start = {}, cars = {}, passes, course = 0 }) {
  const st = { beds, up: {}, zone: {}, rack: 0, car: {}, held: [] }; for (const b of beds) st[b] = Array.from({ length: n }, () => []);
  for (const [id, l] of Object.entries(start)) { const q = needle(id); st[q.bed][q.k] = [].concat(l); st.zone[id] = 'hook'; }
  for (const [id, x] of Object.entries(cars)) st.car[id] = { x, dir: 0, feeding: null };
  const steps = []; let c = course, pi = 0; const snap = (what, extra = {}) => steps.push({ pass: pi, what, ...clone(st), ...extra });
  snap('start');
  for (const p of passes) {
    if (p.knit) {
      c = p.course ?? c + 1; const rows = typeof p.knit === 'string' ? { F: p.knit } : p.knit, dir = p.dir, order = [...Array(n).keys()]; if (dir < 0) order.reverse();
      const at = {}; for (const b of beds) at[b] = (rows[b] || '').replace(/ /g, ''); const held = []; [...at.F].forEach((a, k) => { if (a === 'H') held.push('F' + (k + 1)); }); st.held = held;
      const car = st.car[p.car] || (st.car[p.car] = { x: dir > 0 ? -1 : n, dir: 0, feeding: null }), lo = p.from ?? 0, hi = p.to ?? n - 1;
      if (held.length) snap(held.join(', ') + ' hold their loops and stay at rest');
      for (const k of order) {
        if (k < lo || k > hi) continue;
        for (const bed of beds) {
          const a = at[bed][k] || '.'; if (a === 'H' || ((a === '.' || a === 'M') && (bed !== 'F' || !st.F[k].length))) continue;
          const id = nameOf(bed, k), l = st[bed][k]; car.dir = dir;
          if (a === 'K' || a === 'T') {
            st.up[id] = a === 'K' ? 'clear' : 'tuck'; st.zone[id] = l.length ? (a === 'K' ? 'stem' : 'latch') : null; snap(a === 'K' ? 'rises to clearing height' : 'rises to tuck height', { at: id });
            car.x = place(id, st.rack); car.feeding = id; car.last = id; l.push(`c${c}.${k + 1}`); snap('yarn laid in the open hook', { at: id }); car.feeding = null; car.x += 0.5 * dir;
            if (a === 'K') { const old = l.splice(0, l.length - 1); delete st.up[id]; st.zone[id] = 'hook'; snap(old.length ? 'knock-over: the old loop goes over the new one' : 'back down with its first loop', { at: id, off: old }); }
            else { delete st.up[id]; st.zone[id] = 'hook'; snap('back down, old loop and new yarn both in the hook', { at: id }); }
          } else if (car.last === id) car.x = k;       // (the needle the yarn has just turned at: the yarn comes out of its hook, it does not float past it)
          else { car.x = k; snap('misses: stays at rest, the yarn floats past behind its loop', { at: id, float: 'behind', fresh: 'c' + c, old: l[l.length - 1].split('.')[0] }); }
        }
      }
      car.x = dir > 0 ? hi + 1 : lo - 1; car.feeding = null; snap('the pass ends'); st.held = [];
    } else if (p.xfer) {
      for (const [a, b] of p.xfer) {
        const f = needle(a), t = needle(b), l = st[f.bed][f.k];
        st.up[a] = 'transfer'; st.zone[a] = 'spring'; snap('rises to transfer height, its loop spread on the spring', { at: a, to: b });
        st.up[b] = 'receive'; st.both = { from: a, to: b, loops: l.slice() }; snap('the receiving needle enters the spread loop', { at: a, to: b });
        delete st.up[a]; st.zone[a] = null; st[t.bed][t.k].push(...l); st[f.bed][f.k] = []; delete st.both; snap('the delivering needle draws back, its hook empty', { at: a, to: b });
        delete st.up[b]; st.zone[b] = 'hook'; snap('the receiving needle takes the loop down', { at: a, to: b });
      }
      snap('the pass ends');
    } else if (p.kick) { const q = st.car[p.kick]; q.dir = Math.sign(p.x - q.x); q.x = p.x; snap('the carrier is moved along, no needle raised'); }
    else if (p.rack != null) { const was = st.rack; st.rack = p.rack; snap('the back bed racks', { racked: p.rack - was }); }
    if (p.park) for (const [id, x] of Object.entries(p.park)) st.car[id].x = x;
    pi++;
  }
  return steps;
}

// ------------------------------------------------------------------------------------------------
// the machine rules, on the steps
// ------------------------------------------------------------------------------------------------
export function rules(steps, { stackMax = 2 } = {}) {
  const bad = [], say = (i, rule, what) => bad.push({ step: i, pass: steps[i].pass, rule, what }), { beds } = steps[0];
  const where = s => { const m = new Map(); for (const b of beds) s[b].forEach((l, k) => l.forEach(id => { if (!m.has(id)) m.set(id, []); m.get(id).push(nameOf(b, k)); })); return m; };
  const list = (s, id) => { const q = needle(id); return s[q.bed][q.k]; };
  steps.forEach((s, i) => {
    const W = where(s); for (const [id, at] of W) if (at.length > 1) say(i, 'one needle', `loop ${id} is on ${at.join(' and ')}`);
    // yarn only to a raised needle; the carrier over no other raised needle
    for (const [c, q] of Object.entries(s.car)) {
      if (q.feeding && !/^(tuck|clear)$/.test(s.up[q.feeding] || '')) say(i, 'feed', `carrier ${c} feeds ${q.feeding}, which is not raised to tuck or clearing height`);
      for (const [u, h] of Object.entries(s.up)) if (u !== q.feeding && Math.abs(place(u, s.rack) - q.x) < 0.45) say(i, 'carrier', `carrier ${c} stands over ${u}, raised to ${h} height`);
    }
    // a needle that holds: at rest, its loops as they were. (the carrier may turn over it: it is down)
    for (const id of s.held) {
      if (s.up[id]) say(i, 'hold', `${id} holds its loop and is raised to ${s.up[id]} height`); if (i && steps[i - 1].pass === s.pass && list(s, id).join() !== list(steps[i - 1], id).join()) say(i, 'hold', `${id} holds: its loops go from ${list(steps[i - 1], id).join('+') || 'none'} to ${list(s, id).join('+') || 'none'}`);
    }
    if (s.float && s.up[s.at]) say(i, 'miss', `${s.at} misses and is raised to ${s.up[s.at]} height`); if (s.float && s.float !== (backSide(s.at[0]) ? 'in front' : 'behind')) say(i, 'miss', `the float past ${s.at} lies ${s.float} of its loop`);
    if (!i) return;
    const p = steps[i - 1], P = where(p); if (s.rack !== p.rack && (Object.keys(p.up).length || p.both)) say(i, 'racking', `the bed racks with ${Object.keys(p.up).join(', ') || 'a loop'} still raised`);
    for (const [id, at] of W) {
      const was = P.get(id);
      if (!was) { if (!/^(tuck|clear)$/.test(p.up[at[0]] || '')) say(i, 'feed', `${at[0]} takes yarn while it is not raised`); if (!Object.values(s.car).some(c => c.feeding === at[0])) say(i, 'feed', `a loop appears on ${at[0]} with no carrier there`); }
      else if (was[0] !== at[0]) {
        const a = was[0], b = at[0]; if (backSide(a[0]) === backSide(b[0])) say(i, 'transfer', `loop ${id} goes from ${a} to ${b}, on the same side of the gap`);
        if (place(a, p.rack) !== place(b, p.rack)) say(i, 'transfer', `loop ${id} goes from ${a} to ${b}, which are not opposite at rack ${p.rack}`); if (list(s, a).length) say(i, 'transfer', `${a} hands loops over but still holds ${list(s, a).join(', ')}`);
        if (p.up[a] !== 'transfer' || p.up[b] !== 'receive') say(i, 'transfer', `${a} to ${b} without transfer height and a receiving needle`); if (Object.values(s.car).some(c => c.feeding)) say(i, 'transfer', 'yarn is fed during a transfer');
      }
    }
    for (const [id, was] of P) if (!W.has(id)) {                                      // a loop that left the needles
      const now = list(s, was[0]), old = list(p, was[0]); if (!now.length) say(i, 'dropped', `loop ${id} leaves ${was[0]} and nothing is drawn through it`); else if (now.some(x => old.indexOf(x) >= 0 && old.indexOf(x) < old.length - 1)) say(i, 'knit', `${was[0]} knocks over ${id} but keeps an older loop`);
      if (p.up[was[0]] !== 'clear') say(i, 'knit', `${was[0]} knocks ${id} over without having been to clearing height`);
    }
    for (const b of beds) s[b].forEach((l, k) => { const gone = p[b][k].filter(x => !l.includes(x) && !W.has(x)); if (gone.length > stackMax) say(i, 'stack', `${nameOf(b, k)} knits through ${gone.length} loops at once`); });
  });
  // a loop on an upper bed is worked again in the very next pass (knitted, or handed on), and none is left there at the end
  const passes = [...new Set(steps.map(s => s.pass))], works = p => new Set(steps.filter(s => s.pass === p && !s.float).flatMap(s => [s.at, s.to])), moves = p => steps.some(s => s.pass === p && s.at);
  for (const b of beds.filter(upperBed)) for (const p of passes) { const i = steps.map(s => s.pass).lastIndexOf(p), next = passes.find(q => q > p && moves(q)); if (!moves(p) && next !== undefined) continue; steps[i][b].forEach((l, k) => { const id = nameOf(b, k); if (l.length && (next === undefined || !works(next).has(id))) say(i, 'next pass', next === undefined ? `${l.join('+')} is left on upper needle ${id}` : `${l.join('+')} stays on upper needle ${id} while the next pass goes by`); }); }
  return bad;
}

// ------------------------------------------------------------------------------------------------
// EACH NEEDLE'S OWN DIARY: what it holds at first, then every rise: how high, and what came and went while it was up, in order
// (+1 yarn of course 1 laid, -0 a loop of course 0 knocked over, >0 a loop handed over, <0 one taken over). Of two loops knocked
// over at once the one nearer the hook, the younger, goes over first
// ------------------------------------------------------------------------------------------------
export const course = id => +/^c(-?\d+)\./.exec(id)[1];
export const HEIGHTS = { tuck: 'half way', receive: 'half way', clear: 'clearing height', transfer: 'transfer height' };
export function diaries(steps) {
  const o = {}, { beds } = steps[0];
  for (const b of beds) steps[0][b].forEach((l0, k) => {
    const id = nameOf(b, k), d = { first: l0.map(course), rises: [] }; let R = null, was = l0;
    steps.forEach((s, i) => {
      const l = s[b][k], up = s.up[id], up0 = i ? steps[i - 1].up[id] : null; if (up && !up0) d.rises.push(R = { h: HEIGHTS[up], ev: [] });
      for (const x of l) if (!was.includes(x)) R.ev.push((s.to === id && !Object.values(s.car).some(c => c.feeding === id) ? '<' : '+') + course(x)); const gone = was.filter(x => !l.includes(x)), over = !(s.at === id && s.to); for (const x of over ? gone.reverse() : gone) R.ev.push((over ? '-' : '>') + course(x)); was = l;
    });
    o[id] = d;
  });
  return o;
}
export const write = d => `holds ${d.first.join('+') || 'nothing'}` + d.rises.map(r => `; ${r.h}${r.ev.length ? ' ' + r.ev.join(' ') : ''}`).join('');
// what happens across the needles, in order: the yarn laid, the loops handed over, the racking
export function order(steps) {
  const feeds = [], moves = [], racks = [steps[0].rack]; for (const s of steps) { for (const c of Object.values(s.car)) if (c.feeding) feeds.push(c.feeding); if (/draws back/.test(s.what)) moves.push(s.at + '>' + s.to); if (s.rack !== racks[racks.length - 1]) racks.push(s.rack); } return { feeds, moves, racks };
}
export const print = steps => steps.map(s => `${String(s.pass + 1).padStart(3)} ${s.at ? s.at + ' ' : ''}${s.what}${s.to ? ' (' + s.to + ')' : ''}\n` + s.beds.map(b => `      ${b} ${s[b].map((l, k) => { const id = nameOf(b, k); return `${k + 1}:${l.length ? l.join('+') + (s.zone[id] && s.zone[id] !== 'hook' ? ' on the ' + s.zone[id] : '') : 'empty'}${s.up[id] ? ' [' + s.up[id] + ' height]' : ''}`; }).join(' | ')}`).join('\n')
  + `\n      back bed racked ${s.rack}; ${Object.entries(s.car).map(([k, c]) => `carrier ${k} at ${c.x + 1}${c.dir ? (c.dir > 0 ? ', going right' : ', going left') : ''}${c.feeding ? ', feeding ' + c.feeding : ''}`).join('; ') || 'no carrier'}`).join('\n');
