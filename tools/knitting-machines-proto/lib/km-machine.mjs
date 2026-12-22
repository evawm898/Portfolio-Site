// km-machine.mjs — a knitting machine on paper, for check-logic.mjs.
//
// It knows nothing of the page's own code. A PROGRAM (what an animation or a notation panel means to show) is
// written out by hand in check-logic.mjs as a list of passes; run() expands it into STEPS, each the whole
// machine written out needle by needle:
//   F, B      the loops on each front and back needle, oldest first (hook), ids 'c<course>.<needle>'
//   zone      where each needle's oldest loop sits: 'hook', 'latch' (raised to tuck height), 'stem' (cleared)
//   up        the needles raised, and how far: 'tuck' | 'clear' | 'transfer' | 'receive'
//   rack      the back bed's offset, in needles
//   car       each carrier: { x: needle position (-0.5 = left of the first), dir, feeding: needle or null }
// and rules() asserts the machine rules on the steps alone (never on the program that made them).
//
// A pass is one of
//   { knit: 'K K T M', dir: 1, car: 'A', bed: 'F' }       one letter a needle: K knit, T tuck, M or . miss;
//                                                          front needles, or { F: '...', B: '...' } for both beds
//   { xfer: [['F4', 'B4'], ...] }                          loops handed across, no yarn
//   { rack: 1 }                                            the back bed moved to this offset
//   { kick: 'A', x: 5 }                                    a carrier moved along with no needle raised
const clone = o => JSON.parse(JSON.stringify(o));
export const needle = s => ({ bed: s[0], k: +s.slice(1) - 1 });
export const nameOf = (bed, k) => bed + (k + 1);

export function run({ n, start = {}, cars = {}, passes, course = 0 }) {
  const st = { F: Array.from({ length: n }, () => []), B: Array.from({ length: n }, () => []), up: {}, zone: {}, rack: 0, car: {} };
  for (const [id, l] of Object.entries(start)) { const q = needle(id); st[q.bed][q.k] = [].concat(l); }
  for (const [id, x] of Object.entries(cars)) st.car[id] = { x, dir: 0, feeding: null };
  const steps = []; let c = course, pi = 0;
  const snap = (what, extra = {}) => steps.push({ pass: pi, what, ...clone(st), ...extra });
  snap('start');
  for (const p of passes) {
    if (p.knit) {
      c = p.course ?? c + 1;
      const rows = typeof p.knit === 'string' ? { F: p.knit } : p.knit, dir = p.dir, order = [...Array(n).keys()]; if (dir < 0) order.reverse();
      const car = st.car[p.car] || (st.car[p.car] = { x: dir > 0 ? -1 : n, dir: 0, feeding: null });
      const at = { F: rows.F ? rows.F.replace(/ /g, '') : '', B: rows.B ? rows.B.replace(/ /g, '') : '' };
      const lo = p.from ?? 0, hi = p.to ?? n - 1;
      for (const k of order) {
        if (k < lo || k > hi) continue;
        for (const bed of ['F', 'B']) {
          const a = at[bed][k] || '.'; if (a === '.' && bed === 'B') continue;
          const id = nameOf(bed, k), l = st[bed][k];
          car.dir = dir;
          if (a === 'K' || a === 'T') {
            st.up[id] = a === 'K' ? 'clear' : 'tuck'; st.zone[id] = l.length ? (a === 'K' ? 'stem' : 'latch') : null;
            snap(a === 'K' ? 'rise to clearing height' : 'rise to tuck height', { at: id });
            car.x = k; car.feeding = id; l.push(`c${c}.${k + 1}`);
            snap('yarn laid in the open hook', { at: id });
            car.feeding = null; car.x = k + 0.5 * dir;
            if (a === 'K') { const old = l.splice(0, l.length - 1); delete st.up[id]; st.zone[id] = 'hook'; snap('knock-over', { at: id, off: old }); }
            else { delete st.up[id]; st.zone[id] = 'hook'; snap('back down, both loops in the hook', { at: id }); }
          } else { car.x = k; snap('miss', { at: id, float: { c, k, side: st.F[k].length && !st.B[k].length ? 'behind' : st.B[k].length && !st.F[k].length ? 'in front' : 'between the beds' } }); }
        }
      }
      car.x = dir > 0 ? hi + 1 : lo - 1; car.feeding = null; snap('the pass ends');
    } else if (p.xfer) {
      for (const [a, b] of p.xfer) {
        const f = needle(a), t = needle(b);
        st.up[a] = 'transfer'; st.zone[a] = 'stem'; snap('rise to transfer height', { at: a, to: b });
        const l = st[f.bed][f.k];
        st.up[b] = 'receive'; st.both = { from: a, to: b, loops: l.slice() }; snap('the receiving needle enters the spread loop', { at: a, to: b });
        delete st.up[a]; st.zone[a] = null; st[t.bed][t.k].push(...l); st[f.bed][f.k] = []; delete st.both; snap('the delivering needle draws back, its hook empty', { at: a, to: b });
        delete st.up[b]; st.zone[b] = 'hook'; snap('the receiving needle takes the loop down', { at: a, to: b });
      }
    } else if (p.kick) {                             // the carriage takes a carrier along with every needle at rest
      st.car[p.kick].dir = Math.sign(p.x - st.car[p.kick].x); st.car[p.kick].x = p.x; snap('the carrier is moved along, no needle raised');
    } else if (p.rack != null) { const was = st.rack; st.rack = p.rack; snap('rack', { racked: p.rack - was }); }
    if (p.park) for (const [id, x] of Object.entries(p.park)) { st.car[id].x = x; }
    pi++;
  }
  return steps;
}

// ------------------------------------------------------------------------------------------------
// the machine rules, on the steps
// ------------------------------------------------------------------------------------------------
export function rules(steps, { stackMax = 2, upperBeds = false } = {}) {
  const bad = [], say = (i, rule, what) => bad.push({ step: i, pass: steps[i].pass, rule, what });
  const beds = ['F', 'B'];
  const where = s => { const m = new Map(); for (const b of beds) s[b].forEach((l, k) => l.forEach(id => { if (!m.has(id)) m.set(id, []); m.get(id).push(nameOf(b, k)); })); return m; };
  steps.forEach((s, i) => {
    const W = where(s);
    for (const [id, at] of W) if (at.length > 1) say(i, 'one needle', `loop ${id} is on ${at.join(' and ')}`);
    // yarn only to a raised needle; the carrier over no other raised needle
    for (const [c, q] of Object.entries(s.car)) {
      if (q.feeding && !/^(tuck|clear)$/.test(s.up[q.feeding] || '')) say(i, 'feed', `carrier ${c} feeds ${q.feeding}, which is not raised to tuck or clearing height`);
      for (const [u, h] of Object.entries(s.up)) { const d = needle(u); if (u !== q.feeding && Math.abs(d.k + (d.bed === 'B' ? s.rack : 0) - q.x) < 0.45 && !(q.feeding && needle(q.feeding).k === d.k)) say(i, 'carrier', `carrier ${c} stands over ${u}, raised to ${h} height`); }
    }
    if (!i) return;
    const p = steps[i - 1], P = where(p);
    if (s.rack !== p.rack && (Object.keys(p.up).length || p.both)) say(i, 'racking', `the bed racks with ${Object.keys(p.up).join(', ')} still raised`);
    for (const [id, at] of W) {
      const was = P.get(id);
      if (!was) {                                                                    // a new loop
        const q = needle(at[0]), old = p[q.bed][q.k];
        if (!/^(tuck|clear)$/.test(p.up[at[0]] || '')) say(i, 'feed', `${at[0]} takes yarn while it is not raised`);
        if (!Object.values(s.car).some(c => c.feeding === at[0])) say(i, 'feed', `a loop appears on ${at[0]} with no carrier there`);
        void old;
      } else if (was[0] !== at[0]) {                                                  // a loop that changed needle
        const a = needle(was[0]), b = needle(at[0]);
        if (a.bed === b.bed) say(i, 'transfer', `loop ${id} goes from ${was[0]} to ${at[0]} on the same bed`);
        const xa = a.k + (a.bed === 'B' ? p.rack : 0), xb = b.k + (b.bed === 'B' ? p.rack : 0);
        if (xa !== xb) say(i, 'transfer', `loop ${id} goes from ${was[0]} to ${at[0]}, which are not opposite at rack ${p.rack}`);
        if (s[a.bed][a.k].length) say(i, 'transfer', `${was[0]} hands loops over but still holds ${s[a.bed][a.k].join(', ')}`);
        if (p.up[was[0]] !== 'transfer' || p.up[at[0]] !== 'receive') say(i, 'transfer', `${was[0]} to ${at[0]} without transfer height and a receiving needle`);
        if (Object.values(s.car).some(c => c.feeding)) say(i, 'transfer', 'yarn is fed during a transfer');
      }
    }
    for (const [id, was] of P) if (!W.has(id)) {                                      // a loop that left the needles
      const q = needle(was[0]), now = s[q.bed][q.k], old = p[q.bed][q.k];
      if (!now.length) say(i, 'dropped', `loop ${id} leaves ${was[0]} and nothing is drawn through it`);
      else if (now.some(x => old.indexOf(x) >= 0 && old.indexOf(x) < old.length - 1)) say(i, 'knit', `${was[0]} knocks over ${id} but keeps an older loop`);
      if (p.up[was[0]] !== 'clear') say(i, 'knit', `${was[0]} knocks ${id} over without having been to clearing height`);
    }
    // through how many loops
    for (const b of beds) s[b].forEach((l, k) => { const old = p[b][k]; const gone = old.filter(x => !l.includes(x) && !W.has(x)); if (gone.length > stackMax) say(i, 'stack', `${nameOf(b, k)} knits through ${gone.length} loops at once`); });
  });
  void upperBeds;
  return bad;
}
// each needle's own story: the lists of loops it holds, one after another
export function stories(steps) {
  const o = {};
  for (const b of ['F', 'B']) steps[0][b].forEach((_, k) => { const l = []; for (const s of steps) { const v = s[b][k].join('+'); if (!l.length || l[l.length - 1] !== v) l.push(v); } o[nameOf(b, k)] = l; });
  return o;
}
export const print = steps => steps.map(s => {
  const bed = b => s[b].map(l => (l.length ? l.join('+') : '·')).join(' | ');
  return `${String(s.pass).padStart(2)} ${s.what}${s.at ? ' ' + s.at : ''}${s.to ? ' → ' + s.to : ''}\n     F ${bed('F')}\n     B ${bed('B')}\n     raised ${Object.entries(s.up).map(([k, v]) => k + ' ' + v).join(', ') || 'none'}; rack ${s.rack}; ${Object.entries(s.car).map(([k, c]) => `carrier ${k} at ${c.x + 1}${c.dir ? (c.dir > 0 ? ' →' : ' ←') : ''}${c.feeding ? ' feeding ' + c.feeding : ''}`).join(', ')}${s.float ? `; the yarn floats ${s.float.side} ${s.at}` : ''}`;
}).join('\n');
