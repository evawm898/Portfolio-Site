// km-negative.mjs — planted faults. A check that has never been seen to fail says nothing: each fault below is put into a
// drawn frame, a program, a record of what was drawn, or the page's own code, and must be found, by the rule it breaks.
// Beside them stand records with nothing wrong in them, which must be left alone.
import path from 'node:path';
import { serve, launch, openPage, REPO } from './km-harness.mjs';
import { run, rules, diaries, order } from './km-machine.mjs';
import { PROGRAMS, CARDS, WARP, COMPOUND, chart, sweater } from './km-programs.mjs';
const clone = o => JSON.parse(JSON.stringify(o)), P = 5.08;
const report = (list, what) => {
  const right = q => / left alone/.test(q[0]), n = [0, 0, 0, 0]; for (const q of list) { const [name, ok, got] = q, r = right(q) ? 2 : 0; n[r]++; if (ok) n[r + 1]++; console.log(`  ${ok ? 'ok    ' : 'MISSED'}  ${name}${ok ? '' : '  (' + got + ')'}`); }
  console.log(`\n${what}: ${n[1]} of ${n[0]} planted faults found, ${n[3]} of ${n[2]} records with nothing wrong in them left alone`); return n[0] === n[1] && n[2] === n[3] ? 0 : 1;
};
// a few at a time
const several = async (n, jobs) => { const q = jobs.slice(); await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await q.shift()(); })); };

export async function geometry({ events, TASKS, run2D, run3D }) {
  const S = await serve(), b = await launch('soft'), { page } = await openPage(b, S.url), out = [];
  for (const [player, t] of [['cycle', 0.35], ['actions', 0.5], ['twobed', 0.45]]) for (const fault of ['steel', 'yarn', 'bend', 'corner', 'segment', 'dark']) {
    const got = await page.evaluate(a => window.__kmp.control(a), { player, t, fault }); out.push([`${fault} fault in ${player}`, got.some(k => k.startsWith(fault + '|')), got.slice(0, 3).join('; ') || 'nothing new']);
  }
  // through time: a yarn that shrinks between two samples, one that stretches slowly, one that jumps
  const task = TASKS[0], frame = (t, l, hop) => ({ t, v: { x: { out: [], len: [['held', l]], hop } } }), ts = Array.from({ length: 11 }, (_, i) => i / 400);
  out.push(['a yarn 5 % shorter from one sample to the next', events(task, ts.map((t, i) => frame(t, i < 5 ? 100 : 95))).some(e => e.rule === 'length'), 'no length event']);
  out.push(['a yarn that stretches by 20 % over its time', events(task, ts.map((t, i) => frame(t, 100 * 1.0187 ** i))).some(e => e.rule === 'length' && e.b === 'over its time'), 'no length event']);
  out.push(['a yarn that jumps', events(task, ts.map((t, i) => frame(t, 100, i === 5 ? { who: 'held', d: 0.9, at: [0, 0, 0] } : null))).some(e => e.rule === 'snap'), 'no snap event']);
  out.push(['a still yarn is left alone', !events(task, ts.map(t => frame(t, 100))).length, 'an event on a still yarn']);
  // the layout: words put over the needles, over other words, past the panel's edge
  const lay = async (name, rule, plant) => { const got = await page.evaluate(async src => { const h = document.querySelector('.km-3d[data-km3d="cycle-main"]'), svg = h.querySelector('svg'); const a = await window.__kmp.layout3D({ player: 'cycle', t: 0.35 }); const undo = new Function('svg', 'h', src)(svg, h); const b = await window.__kmp.layout3D({ player: 'cycle', t: 0.35 }); undo(); const K = o => [o.rule, o.a, o.b].join('|'); const had = new Set(a.map(K)); return b.filter(o => !had.has(K(o))).map(K); }, plant); out.push([name, got.some(k => k.startsWith(rule + '|')), got.join('; ') || 'nothing new']); };
  const word = (x, y, s) => `const t = document.createElementNS('http://www.w3.org/2000/svg', 'text'); t.textContent = '${s}'; t.setAttribute('fill', '#fff'); t.setAttribute('font-size', '12'); const w = h.clientWidth, H = h.clientHeight; t.setAttribute('x', ${x}); t.setAttribute('y', ${y}); svg.appendChild(t);`;
  await lay('a label over the needles', 'label on part', word('w * 0.5', 'H * 0.6', 'planted') + 'return () => t.remove();');
  await lay('a label past the panel', 'label cut', word('w - 20', 'H * 0.5', 'planted label') + 'return () => t.remove();');
  await lay('a label on a label', 'label on label', word('8', '20', 'planted') + `const u = t.cloneNode(true); u.textContent = 'twice'; svg.appendChild(u); return () => { t.remove(); u.remove(); };`);
  await b.close(); S.close();
  // the page's own code, changed in one place
  const flat = (name, player, rule, edits) => async () => { const R = await run2D(edits, { quiet: true, players: [player], still: false }), got = R.ev.filter(e => e.task.startsWith('2D')).map(e => e.rule); out.push(['in the page: ' + name, got.includes(rule), [...new Set(got)].join(', ') || R.failed.join('; ') || 'nothing']); };
  const solid = (name, player, rule, edits, parts) => async () => { const R = await run3D(edits, { quiet: true, tasks: TASKS.filter(t => t.player === player).slice(0, 1).map(t => parts ? { ...t, parts, jobs: 1 } : t) }), got = R.ev.map(e => e.rule); out.push(['in the page: ' + name, got.includes(rule), [...new Set(got)].join(', ') || R.failed.join('; ') || 'nothing']); };
  await several(2, [
    flat('a ring that hops from needle to needle', 'twobed', 'snap', { 'knitting-machines-scene.js': [['w = l.way * l.way * (3 - 2 * l.way);', 'w = l.way > 0.5 ? 1 : 0;']] }),
    flat('two loops of a needle drawn over each other', 'twobed', 'label on part', { 'knitting-machines-scene.js': [['l[i + 1][1][1] + d * 17;', 'l[i + 1][1][1] + d * 5;']] }),
    flat('the yarn on its way to the carrier drawn with a corner', 'cycle', 'corner', { 'knitting-machines-scene.js': [['`M${p(last)}${via ? round(last, via, to) : \'\'} L${p(to)}`', '`M${p(last)}${via ? ` L${p(via)}` : \'\'} L${p(to)}`']] }),
    solid('the needles standing 1 mm too far out', 'cycle', 'steel', { 'knitting-machines-yarn.js': [['export const HEIGHT = { REST: -1.5,', 'export const HEIGHT = { REST: -0.5,']] }),
    solid('the yarn drawn thicker than it was solved', 'cycle', 'yarn', { 'knitting-machines-yarn.js': [['R = 0.4', 'R = 0.5']] }),
    solid('one loop hanging askew before anything has touched it', 'cycle', 'alike', { 'knitting-machines-yarn.js': [['if (!edge || (k !== n - 1 && k !== 0)) return this.row(age, k, m, this.xi(k, m));', 'if (!edge || (k !== n - 1 && k !== 0)) { const q = this.row(age, k, m, this.xi(k, m)); if (q && k === 4) for (const v of q) v[1] += 0.9 * Math.exp(-20 * (v[0] / P - k) ** 2); return q; }']] }, [[3.1, 3.6, 0.05]]),          // (the animation begins at machine time 3.1)
    solid('a yarn that stirs while every needle and guide stands still', 'weftwarp', 'stir', { 'knitting-machines-warp.js': [['return this.last = { s: m.s, pts, marks };', 'if (m.s > 0.98) for (const q of pts) q[1] += (m.s - 0.98) * 120; return this.last = { s: m.s, pts, marks };']] }, [[0.9, 1.05, 0.005]]),
  ]);
  return report(out, 'geometry');
}

// ------------------------------------------------------------------------------------------------
// the paper machine's steps as if they had been drawn: a record in the form the probe gives, three samples a step
// ------------------------------------------------------------------------------------------------
const UP = { tuck: 10.4, clear: 15.3, transfer: 23.2, receive: 10 }, LET = { B: 1, U: 1 };
function film(steps, spoil) {
  const F = [], n = steps[0].F.length; let was = steps[0];
  steps.forEach(s => { for (let j = 0; j < 3; j++) {
    const f = { t: F.length * 0.6, N: {}, rack: was.rack + (s.rack - was.rack) * (j + 1) / 3, cars: Object.entries(s.car).map(([id, c]) => was.car[id].x + (c.x - was.car[id].x) * (j + 1) / 3) };
    for (const b of s.beds) for (let k = 0; k < n; k++) { const id = b + (k + 1), l = s[b][k].concat(s.both && s.both.to === id ? s.both.loops : []); f.N[id] = { x: (k + (LET[b] ? 0.25 + f.rack : 0)) * P, u: UP[s.up[id]] ?? -1.5, on: l.map(y => ({ c: +y.slice(1).split('.')[0], k: +y.split('.')[1] - 1 })) }; }
    F.push(f); } was = s; });
  spoil?.(F); return F;
}
// as K.state gives it (3D), and as K.mapState gives it (the loop map)
const PART = { piv: -7.2, spoon: -13.9, spring: -22.6 };
const solid = F => F.map(f => ({ t: f.t, floats: f.floats, solid: { needles: Object.entries(f.N).map(([id, q]) => ({ bed: id[0], x: q.x, z: 0, u: q.u, ...PART, on: q.on.map((l, i) => ({ y: 'c' + l.c, n: 1, a: i - 3 })) })), eyelets: f.cars.map(x => ({ x: x * P, y: 12, z: f.z ?? -2.5 })), beds: { F: [0, 0, 0], B: [f.rack * P, 0, -5], U: [f.rack * P, 0, -5] } } }));
const flat = F => F.map(f => ({ t: f.t, map: { rack: f.rack * 60, eyelets: f.cars.map(x => ({ x: x * 60 })), levels: [['rest', -1.5], ['clearing height', 15.3], ['tuck height', 10.4], ['transfer height', 23.2]].map(([s, u]) => ({ s, y: u * 3.7 })), needles: Object.entries(f.N).map(([id, q]) => ({ bed: LET[id[0]] ? 'B' : 'F', x: q.x / P * 60, y: LET[id[0]] ? 100 + q.u * 3.7 : 200 - q.u * 3.7, u: q.u * 3.7 })), loops: Object.entries(f.N).flatMap(([id, q]) => q.on.map((l, i) => ({ id: l.c + '.F' + l.k, x: q.x / P * 60, y: LET[id[0]] ? 100 + q.u * 3.7 - 8 - 16 * (q.on.length - 1 - i) : 200 - q.u * 3.7 + 8 + 16 * (q.on.length - 1 - i), off: false }))) } }));

export async function logic({ fromSolid, fromMap, readBack, readLetters, comparePass, compareCard, readRing, readWarp, readCompound, readSweater, drawing, notation, model }) {
  const out = [], prog = n => PROGRAMS.find(p => p.name === n), told = (name, rule, got) => out.push([name, rule ? got.includes(rule) : !got.length, [...new Set(got)].join(', ') || 'nothing']);
  // ---- the machine rules, on programs that break them
  const broken = (name, rule, program, edit) => { const s = run(program); if (edit) edit(s); told(name, rule, rules(s).map(r => r.rule)); };
  const four = { F1: 'c0.1', F2: 'c0.2', F3: 'c0.3', F4: 'c0.4' }, A = { A: -1 }, all = { knit: 'KKKK', dir: 1, car: 'A' };
  broken('a loop on two needles', 'one needle', { n: 4, start: four, passes: [{ rack: 1 }] }, s => { s[1].F[1].push('c0.1'); });
  broken('a transfer to a needle not opposite', 'transfer', { n: 4, start: four, passes: [{ rack: 1 }, { xfer: [['F1', 'B1']] }] });
  broken('a transfer to a needle on the same bed', 'transfer', { n: 4, start: four, passes: [{ xfer: [['F1', 'F2']] }] });
  broken('a transfer that leaves a loop behind', 'transfer', { n: 4, start: { ...four, F1: ['c0.1', 'c1.1'] }, passes: [{ xfer: [['F1', 'B1']] }] }, s => { for (const q of s.slice(3)) { q.F[0] = ['c1.1']; q.B[0] = ['c0.1']; } });
  broken('racking with a needle raised', 'racking', { n: 4, start: four, passes: [{ xfer: [['F1', 'B1']] }, { rack: 1 }] }, s => { s[s.length - 2].up.B1 = 'receive'; });
  broken('yarn fed to a needle at rest', 'feed', { n: 4, start: four, cars: A, passes: [all] }, s => { for (const q of s) delete q.up.F2; });
  broken('a knit that keeps an old loop', 'knit', { n: 4, start: { ...four, F1: ['c0.1', 'c1.1'] }, cars: A, course: 1, passes: [all] }, s => { for (const q of s.slice(3)) q.F[0] = ['c1.1', 'c2.1']; });
  broken('three loops knitted through at once', 'stack', { n: 4, start: { ...four, F1: ['c0.1', 'c1.1', 'c2.1'] }, cars: A, course: 2, passes: [all] });
  broken('a loop dropped', 'dropped', { n: 4, start: four, passes: [{ rack: 1 }] }, s => { s[1].F[2] = []; });
  broken('a carrier left over a needle being raised', 'carrier', { n: 4, start: four, cars: { A: 0 }, passes: [{ xfer: [['F1', 'B1']] }] });
  broken('a needle that holds and rises', 'hold', { n: 4, start: four, cars: A, passes: [{ ...all, knit: 'HKKK', from: 1 }] }, s => { s[3].up.F1 = 'clear'; });
  broken('a needle that holds and takes yarn', 'hold', { n: 4, start: four, cars: A, passes: [{ ...all, knit: 'HKKK', from: 1 }] }, s => { for (const q of s.slice(3)) q.F[0] = ['c0.1', 'c1.1']; });
  broken('a needle that misses and rises', 'miss', { n: 4, start: four, cars: A, passes: [{ ...all, knit: 'K.KK' }] }, s => { s.find(q => q.float).up.F2 = 'tuck'; });
  broken('a float in front of its loop', 'miss', { n: 4, start: four, cars: A, passes: [{ ...all, knit: 'K.KK' }] }, s => { s.find(q => q.float).float = 'in front'; });
  broken('a loop left waiting on an upper bed', 'next pass', { n: 4, beds: ['F', 'B', 'U', 'O'], start: four, cars: A, passes: [{ xfer: [['F2', 'U2']] }, { knit: { F: 'K.KK' }, dir: 1, car: 'A' }, { xfer: [['U2', 'F2']] }] });
  broken('a loop left on an upper bed at the end', 'next pass', { n: 4, beds: ['F', 'B', 'U', 'O'], start: four, cars: A, passes: [{ xfer: [['F2', 'U2']] }] });
  told('the programs themselves are left alone', null, model().map(r => r.rule));
  // ---- the drawings read back: a record with nothing wrong in it, then spoilt
  const read = (name, prg, rule, edit, how = 'both') => {
    const p = prog(prg), steps = run(p.program), want = { ...order(steps), diary: diaries(steps), floats: [] }, up = p.program.beds?.includes('U');
    for (const [k, make] of [['3D', F => fromSolid(solid(F))], ['loop map', F => fromMap(flat(F), up ? 'U' : 'B')]]) if (how === 'both' || how === k) told(`${name}, ${k}`, rule, readBack({ ...p, want, floats: null }, make(film(steps, edit))).out.map(r => r.rule));
  };
  read('a right row is left alone', 'Animation 1', null);
  read('a right tuck is left alone', 'Animation 2 · tuck', null);
  read('a right transfer is left alone', 'Animation 6', null);
  read('right holding is left alone', 'Animation 3', null);
  // (plating: the record made from the program has one yarn in each hook)
  read('plating with the second yarn left out', 'Plating', 'plating', null, '3D');
  const each = f => F => F.forEach(f), from = (i, f) => F => F.slice(i).forEach(f);
  read('a needle that never takes the new loop', 'Animation 1', 'diary', each(f => { const q = f.N.F3; if (q.on.length === 1 && q.on[0].c === 1) q.on = [{ c: 0, k: 2 }]; else q.on = q.on.filter(l => l.c !== 1); }));
  read('an old loop that stays on', 'Animation 1', 'diary', each(f => { const q = f.N.F3; if (!q.on.some(l => l.c === 0)) q.on.unshift({ c: 0, k: 2 }); }));
  read('a loop that vanishes', 'Animation 3', 'loop lost', from(20, f => { f.N.F2.on = []; }));
  read('yarn laid on a needle that never rose', 'Animation 1', 'feed', each(f => { f.N.F5.u = -1.5; }));
  read('yarn laid far from the carrier', 'Animation 1', 'feed', each(f => { f.cars = [-9]; }));
  read('a tuck drawn at clearing height', 'Animation 2 · tuck', 'diary', each(f => { if (Math.abs(f.N.F4.u - 10.4) < 0.1) f.N.F4.u = 15.3; }));
  read('a transfer drawn at clearing height', 'Animation 6', 'diary', each(f => { for (const q of Object.values(f.N)) if (q.u > 23) q.u = 15.3; }));
  read('a transfer with the beds out of line', 'Animation 6', 'transfer', each(f => { for (const id in f.N) if (id[0] === 'B') f.N[id].x += 0.17 * P; }));
  read('the bed racking under a raised needle', 'Animation 6', 'racking', F => F.forEach((f, i) => { if (i) f.N.F7.u = 12; }));
  read('the bed racked the wrong way', 'Animation 6', 'racking', each(f => { f.rack = -f.rack; }));
  read('a carrier over a raised needle it does not feed', 'Animation 6', 'carrier', each(f => { if (f.N.F4.u > 20) f.cars = [3]; }));
  read('a carrier that jumps', 'Animation 1', 'carrier place', from(30, f => { f.cars = f.cars.map(x => x + 2.4); }));
  read('a carrier over the bed', 'Animation 1', 'carrier place', each(f => { f.z = -7; }), '3D');
  read('needles fed in the wrong order', 'Animation 1', 'feeding', F => { const a = F.findIndex(f => f.N.F2.u > 0), b = F.findIndex(f => f.N.F3.u > 0), l = F.map(f => [f.N.F2, f.N.F3]); for (let i = 0; i < 9; i++) if (l[a + i] && l[b + i]) { F[a + i].N.F3 = { ...l[b + i][1] }; F[b + i].N.F2 = { ...l[a + i][0] }; F[a + i].N.F2 = { ...l[a - 1][0] }; } }, '3D');
  { const p = prog('Animation 2 · miss'), steps = run(p.program), want = { ...order(steps), diary: diaries(steps) }, rec = z => fromSolid(solid(film(steps, F => F.forEach(f => { f.floats = [z]; })))); for (const [name, z, rule] of [['a float behind its loop is left alone', -0.9, null], ['a float drawn in front of its loop', 0.6, 'float'], ['a float that is not drawn', null, 'float']]) told(name, rule, readBack({ ...p, want, floats: [{ id: 'F4' }] }, rec(z)).out.map(r => r.rule)); }
  { // the letters the loops carry: a record with the needles in the cut at needle 4, each loop's letter pointing at its own yarn
    const lettered = (name, prg, rule, edit) => {
      const p = prog(prg), steps = run(p.program), rec = film(steps).map(f => { const s = solid([f])[0].solid, tag = l => p.letters[`c${l.c}.${l.k + 1}`] || '', cut = s.needles.map((q, i) => [q, Object.values(f.N)[i].on]).filter(([q]) => Math.abs(q.x - 3 * P) < 2.3); return { t: f.t, solid: s, map: { letters: Object.values(f.N).flatMap(q => q.on.map(l => ({ id: `${l.c}.F${l.k}`, s: tag(l) }))) }, cut: { needles: cut.map(([q], i) => ({ bed: q.bed, x: q.x, on: q.on.map((o, j) => ({ ...o, px: [[200 * i, 50 * j]] })) })), letters: cut.flatMap(([, on], i) => on.map((l, j) => ({ s: tag(l), line: true, y: 'c' + l.c, d: 1, at: [200 * i, 50 * j + 3] }))).filter(l => l.s) } }; });
      edit?.(rec); told(name, rule, readLetters({ ...p, steps }, rec).map(r => r.rule));
    };
    lettered('right letters are left alone, tuck', 'Animation 2 · tuck', null); lettered('right letters are left alone, one aside', 'Animation 6', null);
    lettered('two rings of the loop map with their letters exchanged', 'Animation 2 · tuck', 'letter', r => r.forEach(f => f.map.letters.forEach(l => { l.s = l.s === 'A' ? 'B' : l.s === 'B' ? 'A' : l.s; })));
    lettered('a loop that loses its letter on the way', 'Animation 6', 'letter', r => r.slice(12).forEach(f => f.map.letters.forEach(l => { if (l.s === 'A') l.s = ''; })));
    lettered('a letter missing from the view from the side', 'Animation 2 · tuck', 'letter', r => r.forEach(f => { f.cut.letters = f.cut.letters.filter(l => l.s !== 'B'); }));
    lettered('a letter whose pointer ends on another yarn', 'Animation 2 · tuck', 'letter', r => r.forEach(f => f.cut.letters.forEach(l => { if (l.s === 'B') l.y = 'c0'; })));
    lettered('a letter whose pointer ends at the foot of its loop', 'Animation 2 · tuck', 'letter', r => r.forEach(f => f.cut.letters.forEach(l => { if (l.s === 'A') l.at[1] += 40; })));
    lettered('a letter whose pointer ends beside its yarn', 'Animation 2 · tuck', 'letter', r => r.forEach(f => f.cut.letters.forEach(l => { if (l.s === 'A') l.d = 9; })));
    const over = front => r => r.forEach(f => f.cut.letters.forEach(l => { if (l.s === 'B') { l.front = front; l.seen = { c1: 8, c0: 2 }; } }));
    lettered('a letter that points at a part of its loop you can see is left alone', 'Animation 2 · tuck', null, over('c1')); lettered('a letter that points at its loop where another yarn covers it', 'Animation 2 · tuck', 'letter', over('c0'));
  }
  // ---- the readers of their own
  { // needles running past a feeder
    const h = x => (x < -3.4 || x > 3.4 ? -1.5 : x < -1 ? -1.5 + 16.8 * (x + 3.4) / 2.4 : x < 0 ? 15.3 : x < 2.4 ? 15.3 - 24.2 * x / 2.4 : -8.9 + 7.4 * (x - 2.4)), ring = edit => ({ what: 'planted', pitch: 1, rest: -1.5, mm: 1, height: u => u > 13 ? 'clearing height' : 'low', frames: Array.from({ length: 200 }, (_, i) => { const t = i * 0.12, N = {}; for (let k = -12; k < 40; k++) { const x = t - k; if (Math.abs(x) > 6) continue; N[k] = { x, u: h(x), on: x < 0.5 ? ['A'] : x < 1.6 ? ['A', 'B'] : ['B'] }; } edit?.(N, t); return { t, half: 6, N }; }) });
    const ringed = (name, rule, edit) => told(name, rule, readRing('Animation 5', ring(edit)).out.map(r => r.rule));
    ringed('a right cylinder is left alone', null); ringed('a needle at the feeder that stays down', 'height', N => { for (const q of Object.values(N)) q.u = Math.min(q.u, 8); }); ringed('a needle at the feeder that takes no yarn', 'knit', N => { for (const q of Object.values(N)) q.on = ['A']; });
  }
  { // warp needles
    const rec = edit => { const o = []; for (let r = 0; r < WARP.rows; r++) for (const [u, two] of [[-1.5, 0], [15.3, 0], [15.3, 1], [-8.9, 2], [-1.5, 2]]) o.push({ solid: { needles: Array.from({ length: WARP.n }, (_, k) => { const w = WARP.holds(k), l = two === 0 ? [w[r]] : two === 1 ? [w[r], w[r + 1]] : [w[r + 1]]; return { bed: 'F', x: k * P, u, ...PART, on: l.map(j => ({ y: 'yarn ' + (j + 2), n: 1, a: 0 })) }; }) } }); edit?.(o); return o; }, warped = (name, rule, edit) => told(name, rule, readWarp(rec(edit)).map(r => r.rule));
    warped('right warp needles are left alone', null); warped('one warp needle that stays behind', 'needles', o => o.forEach(f => { f.solid.needles[3].u -= 4; })); warped('a warp yarn on the wrong needle', 'loops', o => { o[9].solid.needles[2].on[0].y = 'yarn 9'; o[10].solid.needles[2].on[0].y = 'yarn 9'; });
  }
  { // the compound needle beside the latch needle
    const at = { hook: 0, slider: -8.3, stem: -12 }, rec = COMPOUND.flatMap(q => [0, 1, 2].map(() => ({ i: q.i, slide: -5.6, on: { latch: q.latch.map(([y, w]) => ({ y: `loop ${y} of the latch needle`, a: at[w] })), compound: q.compound.map(([y, w]) => ({ y: 'loop ' + y, a: at[w] })) } }))), told2 = (name, rule, edit) => { const r = clone(rec); edit?.(r); told(name, rule, readCompound(r).map(q => q.rule)); };
    told2('a right pair of needles is left alone', null); told2('loop A in the hook instead of on the slider', 'loops', r => r.forEach(f => f.on.compound.forEach(l => { l.a = 0; })));
  }
  { // the sweater
    const file = path.join(REPO, 'knitting-machines-sweater.js'), W = await sweater(file); told('the sweater\'s own program is left alone', null, W.out.map(r => r.rule));
    const { Sweater } = await import(file), S = new Sweater(4), rec = edit => W.runs[4].after.map((s, i) => { const l = Object.entries(s.on).flatMap(([id, q]) => q.map(() => ({ id }))), f = { t: i + 1, map: { loops: clone(l) }, solid: { loops: clone(l), x: { F: 0, B: s.rack * P }, cars: [1, 2, 3].map(c => s.at[c] * P) } }; edit?.(f, i); return f; }), sewn = (name, rule, edit) => told(name, rule, readSweater(4, rec(edit), W.runs[4]).map(r => r.rule)); void S;
    sewn('a right sweater is left alone', null); sewn('a loop missing from the bed map', 'loops', (f, i) => { if (i === 6) f.map.loops.pop(); }); sewn('a loop on the wrong needle of the machine', 'loops', (f, i) => { if (i === 6) f.solid.loops[0].id = 'F0'; }); sewn('the back bed standing one needle off', 'racking', (f, i) => { if (i === 6) f.solid.x.B += P; }); sewn('a carrier in the wrong place', 'carriers', (f, i) => { if (i === 6) f.solid.cars[1] += P; });
  }
  // ---- the panels and the rule cards
  const w = chart(['KKKKK', 'KKTKK'])[1][0], g = { F: w.F.map((c, k) => ({ count: c, yarn: w.yarn.F[k] })), B: w.B.map((c, k) => ({ count: c, yarn: w.yarn.B[k] })), moves: [], dir: w.dir, rack: 0 };
  const panel = (name, rule, edit) => { const q = clone(g); edit(q); told(name, rule, comparePass(w, q).map(r => r.rule)); };
  panel('a right panel is left alone', null, () => {});
  panel('a tuck drawn as a knit', 'yarn', q => { q.F[2].yarn = 'K'; });
  panel('a needle drawn with one loop too few', 'loops', q => { q.F[2].count = 1; });
  panel('a pass drawn the wrong way', 'direction', q => { q.dir = 1; });
  const x = chart(['KKKKK', 'KKRKK'])[1][2], gx = { F: x.F.map(c => ({ count: c, yarn: '.' })), B: x.B.map(c => ({ count: c, yarn: '.' })), moves: [['B3', 'F3']], dir: 0, rack: 1 };
  told('an arrow to the wrong needle', 'moves', comparePass(x, gx).map(r => r.rule));
  const card = (name, edit) => { const q = clone(CARDS.next).map(c => ({ ...c, apart: 0 })); edit?.(q); out.push([name, edit ? compareCard(CARDS.next, q).length > 0 : !compareCard(CARDS.next, q).length, 'nothing']); };
  card('a right rule card is left alone'); card('a rule card whose arrow joins needles that are not opposite', q => { q[1].apart = 1; }); card('a rule card with the loop on the wrong needle', q => { q[1].low = [['loop', 'A'], [], ['loop']]; });
  // ---- the page's own code, changed in one place
  const page = (name, player, rule, edits) => async () => { const R = await drawing({}, { edits, quiet: true, pick: (p, n) => p === player && (!player.includes('actions') || n.endsWith('tuck')) }); told('in the page: ' + name, rule, R.failed.length ? R.failed : R.out.map(r => r.rule)); };
  await several(3, [
    page('the tucking needle knits', 'actions', 'diary', { 'knitting-machines-animations.js': [["tuck: program([{ d: 1, op: { [F]: 'T' } }, { d: -1 }], 'tuck',", "tuck: program([{ d: 1 }, { d: -1 }], null,"]] }),
    page('two loops that share one label in the view from the side', 'actions', 'letter', { 'knitting-machines-animations.js': [["w.lab('loop ' + id, tags[id],", "w.lab('loop', tags[id],"]] }),
    page('a pointer that takes a loop\'s foot for its head', 'twobed', 'letter', { 'knitting-machines-3d.js': [['const n = over.get(id); if (n)', 'const n = null; if (n)']] }),
    page('pointers that end on the nearest part of a loop, covered or not', 'twobed', 'letter', { 'knitting-machines-animations.js': [['room.findIndex(d => d > 0.68)', 'room.findIndex(() => true)']] }),
    page('the back bed racks two needles, not one', 'twobed', 'racking', { 'knitting-machines-animations.js': [['{ rack: [0, 1] }, { d: -1,', '{ rack: [0, 2] }, { d: -1,'], ['{ rack: [1, 0] }, { d: 1 }] }),', '{ rack: [2, 0] }, { d: 1 }] }),']] }),
    page('delivering needles that stop at clearing height', 'twobed', 'diary', { 'knitting-machines-yarn.js': [['TRANSFER: 23.2,', 'TRANSFER: 15.3,']] }),
    async () => { const R = await notation({ edits: { 'knitting-machines-howto.js': [["export const BINDOFF_CHART = ['RKKKKKKK',", "export const BINDOFF_CHART = ['KRKKKKKK',"]] }, pick: n => n === '§12 bind-off' }); told('in the page: a bind-off that starts at needle 2', 'moves', R.out.map(r => r.rule)); },
  ]);
  return report(out, 'logic');
}
