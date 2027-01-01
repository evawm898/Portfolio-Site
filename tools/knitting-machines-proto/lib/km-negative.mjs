// km-negative.mjs — planted faults. A check that has never been seen to fail says nothing: each fault below is
// put into a real drawn frame, a real program or a real panel, and must be found, by the rule it breaks.
import { serve, launch, openPage } from './km-harness.mjs';
import { run, rules, stories } from './km-machine.mjs';
import { PROGRAMS, chart } from './km-programs.mjs';
const clone = o => JSON.parse(JSON.stringify(o));
const report = (list, what) => { let bad = 0; for (const [name, ok, got] of list) { if (!ok) bad++; console.log(`  ${ok ? 'found ' : 'MISSED'}  ${name}${ok ? '' : '  (' + got + ')'}`); } console.log(`\n${what}: ${list.length - bad} of ${list.length} planted faults found`); return bad ? 1 : 0; };

export async function geometry({ events, TASKS }) {
  const S = await serve(), b = await launch('soft'), { page } = await openPage(b, S.url), out = [];
  for (const [player, t] of [['cycle', 0.35], ['actions', 0.5], ['transfer', 0.45]]) for (const fault of ['steel', 'yarn', 'bend', 'corner', 'segment']) {
    const got = await page.evaluate(a => window.__kmp.control(a), { player, t, fault }); out.push([`${fault} fault in ${player}`, got.some(k => k.startsWith(fault + '|')), got.slice(0, 3).join('; ') || 'nothing new']);
  }
  // through time: a yarn that shrinks between two samples, one that stretches slowly, one that jumps
  const task = TASKS[0], frame = (t, l, hop) => ({ t, v: { x: { out: [], len: [['old', l]], hop } } }), ts = Array.from({ length: 11 }, (_, i) => i / 400);
  out.push(['a yarn 5 % shorter from one sample to the next', events(task, ts.map((t, i) => frame(t, i < 5 ? 100 : 95))).some(e => e.rule === 'length'), 'no length event']);
  out.push(['a yarn that stretches by 20 % over its time', events(task, ts.map((t, i) => frame(t, 100 * 1.0187 ** i))).some(e => e.rule === 'length' && e.b === 'over its time'), 'no length event']);
  out.push(['a yarn that jumps', events(task, ts.map((t, i) => frame(t, 100, i === 5 ? { who: 'old', d: 0.9, at: [0, 0, 0] } : null))).some(e => e.rule === 'snap'), 'no snap event']);
  out.push(['a still yarn is left alone', !events(task, ts.map(t => frame(t, 100))).length, 'an event on a still yarn']);
  // the layout: words put over the needles, over other words, past the panel's edge; a needle out of the panel
  const lay = async (name, rule, plant) => { const got = await page.evaluate(async ([p, src]) => { const h = document.querySelector('.km-3d[data-km3d="cycle-main"]'), svg = h.querySelector('svg'); const a = await window.__kmp.layout3D({ player: 'cycle', t: 0.35 }); const undo = new Function('svg', 'h', src)(svg, h); const b = await window.__kmp.layout3D({ player: 'cycle', t: 0.35 }); undo(); const K = o => [o.rule, o.a, o.b].join('|'); const had = new Set(a.map(K)); void p; return b.filter(o => !had.has(K(o))).map(K); }, [0, plant]); out.push([name, got.some(k => k.startsWith(rule + '|')), got.join('; ') || 'nothing new']); };
  const word = (x, y, s) => `const t = document.createElementNS('http://www.w3.org/2000/svg', 'text'); t.textContent = '${s}'; t.setAttribute('fill', '#fff'); t.setAttribute('font-size', '12'); const w = h.clientWidth, H = h.clientHeight; t.setAttribute('x', ${x}); t.setAttribute('y', ${y}); svg.appendChild(t);`;
  await lay('a label over the needles', 'label on part', word('w * 0.5', 'H * 0.6', 'planted') + 'return () => t.remove();');
  await lay('a label past the panel', 'label cut', word('w - 20', 'H * 0.5', 'planted label') + 'return () => t.remove();');
  await lay('a label on a label', 'label on label', word('8', '20', 'planted') + `const u = t.cloneNode(true); u.textContent = 'twice'; svg.appendChild(u); return () => { t.remove(); u.remove(); };`);
  // the same picture with one thing moved in its scene: the back bed without its place in the painting order, a needle far up out of the panel
  const staged = async (name, rule, player, part, src) => { const got = await page.evaluate(async ([player, part, src]) => { const m = await import('/knitting-machines-3d.js'), p = window.__km[player], L = []; p.userPaused = true; p.pause(); const K = o => [o.rule, o.view, o.a].join('|'), a = (await window.__kmp.layout3D({ player, t: 0.35 })).map(K); m.PROBE.view = (v, s) => { s.traverse(o => { if (o.name === part) L.push(o); }); return false; }; p.seek(0.35); m.PROBE.view = null; const undo = new Function('L', src)(L), b = (await window.__kmp.layout3D({ player, t: 0.35 })).map(K); undo(); return b.filter(k => !a.includes(k)); }, [player, part, src]); out.push([name, got.some(k => k.startsWith(rule + '|')), got.slice(0, 3).join('; ') || 'nothing new']); };
  await staged('a nearly solid bed with no place in the painting order', 'paint order', 'garment', 'back lower bed', 'const q = L[0], r = q.renderOrder; q.renderOrder = 0; return () => { q.renderOrder = r; };');
  await staged('a hook out of the top of the panel', 'part cut', 'cycle', 'stem and hook', 'const q = L[0], y = q.position.y; q.position.y += 30; return () => { q.position.y = y; };');
  await b.close(); S.close();
  return report(out, 'geometry');
}

export async function logic({ readBack, comparePass }) {
  const out = [], P = n => PROGRAMS.find(p => p.name === n);
  // the machine rules, on programs that break them
  const broken = (name, rule, program, edit) => { const s = run(program); if (edit) edit(s); const got = rules(s).map(r => r.rule); out.push([name, got.includes(rule), got.join(', ') || 'nothing']); };
  const four = { F1: 'c0.1', F2: 'c0.2', F3: 'c0.3', F4: 'c0.4' };
  broken('a loop on two needles', 'one needle', { n: 4, start: four, passes: [{ rack: 1 }] }, s => { s[1].F[1].push('c0.1'); });
  broken('a transfer to a needle not opposite', 'transfer', { n: 4, start: four, passes: [{ rack: 1 }, { xfer: [['F1', 'B1']] }] });
  broken('a transfer that leaves a loop behind', 'transfer', { n: 4, start: { ...four, F1: ['c0.1', 'c1.1'] }, passes: [{ xfer: [['F1', 'B1']] }] }, s => { for (const q of s.slice(3)) { q.F[0] = ['c1.1']; q.B[0] = ['c0.1']; } });
  broken('racking with a needle raised', 'racking', { n: 4, start: four, passes: [{ xfer: [['F1', 'B1']] }, { rack: 1 }] }, s => { s[s.length - 2].up.B1 = 'receive'; });
  broken('yarn fed to a needle at rest', 'feed', { n: 4, start: four, cars: { A: -1 }, passes: [{ knit: 'KKKK', dir: 1, car: 'A' }] }, s => { for (const q of s) delete q.up.F2; });
  broken('a knit that keeps an old loop', 'knit', { n: 4, start: { ...four, F1: ['c0.1', 'c1.1'] }, cars: { A: -1 }, course: 1, passes: [{ knit: 'KKKK', dir: 1, car: 'A' }] }, s => { for (const q of s.slice(3)) q.F[0] = ['c1.1', 'c2.1']; });
  broken('three loops knit through at once', 'stack', { n: 4, start: { ...four, F1: ['a', 'b', 'c'] }, cars: { A: -1 }, passes: [{ knit: 'KKKK', dir: 1, car: 'A' }] });
  broken('a loop dropped', 'dropped', { n: 4, start: four, passes: [{ rack: 1 }] }, s => { s[1].F[2] = []; });
  broken('a carrier left over a needle being raised', 'carrier', { n: 4, start: four, cars: { A: 0 }, passes: [{ xfer: [['F1', 'B1']] }] });
  // the drawing: a perfect record made from the model, then spoilt
  const film = steps => { const h = { tuck: 9, clear: 14, transfer: 20, receive: 5 }, f = steps.flatMap(s => [s, s, s]).map((s, i, a) => ({ t: i / a.length, v: { v: { F: s.F.map((l, k) => ({ x: k * 5.08, h: 1 + (h[s.up['F' + (k + 1)]] || 0), on: l.map(y => ({ y, n: 1, a: 0, b: 0 })) })), B: s.B.map((l, k) => ({ x: (k + s.rack) * 5.08, h: -4 + (h[s.up['B' + (k + 1)]] || 0), on: l.concat(s.both && s.both.to === 'B' + (k + 1) ? s.both.loops : []).map(y => ({ y, n: 1, a: 0, b: 0 })) })), eyelets: Object.values(s.car).map(c => ({ x: c.x * 5.08, y: 12, z: -1.6 })), beds: { F: [0, 0, 0], B: [s.rack * 5.08, 0, -3.2] } } } })); f.forEach(q => { const w = q.v.v; steps.forEach(() => {}); void w; }); return f; };
  const both = steps => { const f = film(steps); steps.forEach((s, i) => { if (s.both && s.both.to[0] === 'F') for (let j = i * 3; j < i * 3 + 3; j++) f[j].v.v.F[+s.both.to.slice(1) - 1].on.push(...s.both.loops.map(y => ({ y, n: 1, a: 0, b: 0 }))); }); return f; };
  const spoil = (name, prog, rule, edit) => { const p = P(prog), steps = run(p.program), task = { ...p, want: stories(steps) }, f = both(steps); if (edit) edit(f.map(q => q.v.v), f); const got = readBack(task, 'v', f).map(r => r.rule); out.push([name, rule ? got.includes(rule) : !got.length, got.join(', ') || 'nothing']); };
  spoil('a perfect knitting pass is left alone', 'Animation 1', null);
  spoil('a perfect transfer is left alone', 'Animation 6 · the move', null);
  spoil('a needle drawn with no new loop', 'Animation 1', 'story', f => f.forEach(s => { s.F[2].on = s.F[2].on.filter(o => !o.y.startsWith('c1')).concat(s.F[2].on.length === 1 && s.F[2].on[0].y.startsWith('c1') ? [{ y: 'c0.3', n: 1 }] : []); }));
  spoil('a loop that vanishes', 'Animation 3 · hold', 'loop lost', f => f.slice(40).forEach(s => { s.F[1].on = []; }));
  spoil('yarn laid on a needle that never rose', 'Animation 1', 'feed', f => f.forEach(s => { s.F[4].h = 1; }));
  spoil('a transfer with the beds out of line', 'Animation 6 · the move', 'transfer', f => f.forEach(s => s.B.forEach(q => { q.x += 2.1; })));
  spoil('the bed racking under a raised needle', 'Animation 6 · the move', 'racking', f => f.forEach(s => { s.F[6].h = 12; }) || f.slice(0, 1).forEach(s => { s.F[6].h = 1; }));
  spoil('a carrier over the wrong bed', 'Animation 1', 'carrier place', f => f.forEach(s => s.eyelets.forEach(e => { e.z = -6; })));
  // the panels
  const w = chart(['KKKKK', 'KKTKK'])[1][0], g = { F: w.F.map((c, k) => ({ count: c, yarn: w.yarn.F[k] })), B: w.B.map((c, k) => ({ count: c, yarn: w.yarn.B[k] })), moves: [], dir: w.dir, rack: 0 };
  const panel = (name, rule, edit) => { const q = clone(g); edit(q); const got = comparePass(w, q).map(r => r.rule); out.push([name, rule ? got.includes(rule) : !got.length, got.join(', ') || 'nothing']); };
  panel('a right panel is left alone', null, () => {});
  panel('a tuck drawn as a knit', 'yarn', q => { q.F[2].yarn = 'K'; });
  panel('a needle drawn with one loop too few', 'loops', q => { q.F[2].count = 1; });
  panel('a pass drawn the wrong way', 'direction', q => { q.dir = 1; });
  const x = chart(['KKKKK', 'KKRKK'])[1][2], gx = { F: x.F.map(c => ({ count: c, yarn: '.' })), B: x.B.map(c => ({ count: c, yarn: '.' })), moves: [['B3', 'F3']], dir: 0, rack: 1 };
  out.push(['an arrow to the wrong needle', comparePass(x, gx).some(r => r.rule === 'moves'), 'nothing']);
  return report(out, 'logic');
}
