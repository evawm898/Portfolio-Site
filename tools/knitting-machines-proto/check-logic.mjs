#!/usr/bin/env node
// check-logic.mjs — does /knitting-machines.html show what a real machine does?
//   NODE_PATH=/opt/node22/lib/node_modules node tools/knitting-machines-proto/check-logic.mjs [options]
//
// 1 · THE MODEL. What every animation and notation panel means to show is written out below as a program
//     (PROGRAMS, PANELS), expanded needle by needle and step by step by a small machine on paper
//     (lib/km-machine.mjs), and held to the machine rules: a loop on one needle at a time; a transfer only to
//     the needle opposite at the current racking, leaving the delivering hook empty; racking only with nothing
//     half-handed over; yarn only to a needle raised to tuck or clearing height; a knit knocks over all of the
//     needle's old loops, a tuck keeps them, a miss leaves the needle down; no more than two loops knit through
//     at once; no carrier over a needle that is being raised for something else; a held loop stays where it is.
//     Animation 7's own knitting program is held to the same rules, and to the next-pass rule of the upper beds.
// 2 · THE DRAWING. Every 3D animation with needles is stepped through and the loops on each needle, the
//     needles' heights, the racking and the carriers are read off the drawn meshes (K.state in
//     lib/km-probe.js), held to the same rules, and compared with the model needle by needle.
// 3 · THE NOTATION. Every pass panel is read back from its drawing (which dots hold how many loops, which the
//     yarn loops round, arcs over or passes, where each arrow goes) and compared with the model.
//
// options: --only=actions,hold  --print=actions (write out a program's steps)  --jobs=4  --samples=240
// --list=60  --json=FILE  --negative-control
import fs from 'node:fs'; import path from 'node:path';
import { serve, launch, openPage, setVariant, REPO } from './lib/km-harness.mjs';
import { run, rules, stories, print, nameOf } from './lib/km-machine.mjs';
import { PROGRAMS, PANELS, sweater } from './lib/km-programs.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return [m[1], m[2] ?? true]; }));
const JOBS = +(arg.jobs || 4), N = +(arg.samples || 240), only = arg.only ? String(arg.only).split(',') : null;
const wanted = p => !only || only.includes(p.player) || only.includes(p.name);
const PITCH = 5.08;

// ------------------------------------------------------------------------------------------------
// 1 · the model held to the rules
// ------------------------------------------------------------------------------------------------
export function model() {
  const out = [];
  for (const p of PROGRAMS) { p.steps = run(p.program); for (const b of rules(p.steps, p.rules)) if (!(p.shows || []).includes(b.rule)) out.push({ part: 'model', task: p.name, rule: b.rule, what: `step ${b.step} (${p.steps[b.step].what}): ${b.what}` }); p.want = stories(p.steps); }
  return out;
}

// ------------------------------------------------------------------------------------------------
// 2 · the drawing read back
// ------------------------------------------------------------------------------------------------
const count = q => q.on.reduce((s, o) => s + o.n, 0);
export function readBack(task, view, rec) {
  const out = [], say = (rule, who, t, what) => { const k = rule + '|' + who, e = out.find(o => o.k === k && t - o.t1 < 0.02); if (e) { e.t1 = t; e.n++; return; } out.push({ k, part: 'drawing', task: task.name, view, rule, who, t, t1: t, n: 1, what }); };
  // (a view from behind is numbered from its own left; yarn that goes over a raised needle and is not taken by it is no loop of its;
  // a yarn that brushes past a hook for one sample alone is not on it. rowsBeside: with the needles at rest one row fades over into the next)
  for (const f of rec) { const v = f.v[view]; if (!v || v.ready) continue; v.ready = true; if (task.behind) for (const b of ['F', 'B']) v[b].reverse(); for (const id of task.crosses || []) for (const b of ['F', 'B']) { const q = v[b][id.slice(1) - 1]; q.on = q.on.filter(o => !/^new/.test(o.y)); } }
  for (let i = 1; i < rec.length - 1; i++) { const [a, c, z] = [rec[i - 1], rec[i], rec[i + 1]].map(f => f.v[view]); if (!a || !c || !z) continue; for (const b of ['F', 'B']) c[b].forEach((q, k) => { const p = a[b][k], n = z[b][k]; if (p && n && count(p) === count(n) && count(q) > count(p)) q.on = q.on.filter(o => p.on.some(m => m.y === o.y)); }); }
  const F = rec.map(f => f.v[view]).filter(Boolean); if (!F.length) return [{ part: 'drawing', task: task.name, view, rule: 'nothing drawn', who: '', t: 0, n: 1, what: 'the view drew no needles' }];
  const T = rec.filter(f => f.v[view]).map(f => f.t), beds = ['F', 'B'], rest = { F: F[0].F.map(q => q.h), B: F[0].B.map(q => q.h) };
  const up = (b, k, s) => s[b][k].h - rest[b][k];
  const partner = (s, b, k) => { const o = b === 'F' ? 'B' : 'F'; let w = null; s[o].forEach((q, j) => { const d = Math.abs(q.x - s[b][k].x); if (d < 0.45 * PITCH && (!w || d < w.d)) w = { d, j, q, id: nameOf(o, j) }; }); return w; };
  const story = {}; for (const b of beds) F[0][b].forEach((q, k) => { story[nameOf(b, k)] = [{ c: count(q), t: T[0], n: 1 }]; });
  const runs = {};                                   // per needle: what happened since it last left its rest
  const backX = s => (s.B.length ? s.B[0].x : s.beds.B ? s.beds.B[0] : 0);
  let fedOrder = [];
  for (let i = 1; i < F.length; i++) {
    const s = F[i], p = F[i - 1], t = T[i];
    // the back bed racks: nothing raised, nothing on two needles
    const dx = Math.abs(backX(s) - backX(p));
    if (dx > 0.02 && s.B.length === p.B.length) for (const b of beds) s[b].forEach((q, k) => { if (up(b, k, s) > 3 && up(b, k, p) > 3) say('racking', nameOf(b, k), t, `the back bed racks while ${nameOf(b, k)} stands raised ${up(b, k, s).toFixed(0)} mm`); });
    for (const [j, e] of s.eyelets.entries()) {
      const q = p.eyelets[j]; if (q && Math.abs(e.x - q.x) > Math.max(3 * PITCH, 60 * (T[i] - T[i - 1]) * PITCH) && F[i].eyelets.length === p.eyelets.length) say('carrier jumps', 'carrier ' + (j + 1), t, `carrier ${j + 1} goes from x ${q.x.toFixed(0)} to ${e.x.toFixed(0)} in one step`);
      const z0 = s.beds.F ? s.beds.F[2] : 0, z1 = s.beds.B ? s.beds.B[2] : z0 - 3.2;
      const xs = s.F.map(q => q.x); if (!task.round && xs.length && e.x > Math.min(...xs) - 1 && e.x < Math.max(...xs) + 1 && (e.z > z0 + 0.05 || e.z < z1 - 0.05)) say('carrier place', 'carrier', t, `the eyelet runs at z ${e.z.toFixed(1)}; the gap between the beds is ${z1.toFixed(1)} to ${z0.toFixed(1)}`);
    }
    for (const b of beds) s[b].forEach((q, k) => {
      const id = nameOf(b, k), c0 = p[b][k] ? count(p[b][k]) : 0, c1 = count(q), h = up(b, k, s), R = (runs[id] ??= { fed: 0, got: 0, gave: 0, over: null, high: 0, on: false });
      const mate = partner(s, b, k), mate0 = p[b][k] ? partner(p, b, k) : null;
      if (h > 3) { if (!R.on) Object.assign(R, { fed: 0, got: 0, gave: 0, over: null, high: 0, on: true, t }); R.high = Math.max(R.high, h); }
      // a carrier passing over this needle while it is up
      if (R.on) for (const [j, e] of s.eyelets.entries()) if (Math.abs(e.x - q.x) < 0.3 * PITCH) R.over = { j, t };
      if (c1 > c0) {
        const shared = mate && q.on.some(o => mate.q.on.some(m => m.y === o.y)) && mate0 && count(mate0.q) > 0;
        if (shared && (up(mate.id[0], mate.j, s) > 3 || h > 3)) { R.got++; if (mate.d > 0.36 * PITCH) say('transfer', id, t, `${id} takes a loop from ${mate.id}, ${mate.d.toFixed(1)} mm to one side of it`); }
        else {
          R.fed++; fedOrder.push({ id, t, x: q.x });
          if (h <= 3 && !(R.on && R.high > 3)) say('feed', id, t, `yarn is laid on ${id} while it is at rest`);
          if (R.high > 17 && b === 'F') say('feed', id, t, `yarn is laid on ${id} while it is raised to transfer height`);
          if (b === 'B' && !(task.backKnits)) say('feed', id, t, `the new yarn lies in back needle ${id}, which should only take the loop handed to it`);
          if (!task.round && !s.eyelets.some(e => Math.abs(e.x - q.x) < 6 * PITCH)) say('feed', id, t, `a loop appears on ${id} with no carrier near it`);
        }
      } else if (c1 < c0) {
        const gone = c0 - c1, was = p[b][k].on, to = mate && mate.q.on.some(m => was.some(o => o.y === m.y)) && count(mate.q) > 0 && (up(mate.id[0], mate.j, s) > 1 || R.high > 12);
        if (to) { R.gave++; if (c1) say('transfer', id, t, `${id} hands a loop to ${mate.id} but still holds ${c1}`); if (R.fed) say('feed', id, t, `${id} took yarn in the same rise as it handed its loop over`); }
        else if (task.rowsBeside && h <= 1 && c1 && !was.some(o => q.on.some(m => m.y === o.y))) void 0;
        else if (!R.fed || c1 < 1) say('loop lost', id, t, `${gone} loop${gone > 1 ? 's' : ''} leave${gone > 1 ? '' : 's'} ${id} with no new loop drawn through`);
        else { R.knocked = (R.knocked || 0) + gone; if (gone > 2) say('stack', id, t, `${id} knits through ${gone} loops at once`); }
      }
      if (R.on && h <= 0.5) { if (R.over && !R.fed && !R.got && R.high > 3 && !(task.crosses || []).includes(id)) say('carrier', id, R.over.t, `a carrier passes over ${id} while it is raised and does not feed it`); if (R.over && R.gave && !(task.crosses || []).includes(id)) say('carrier', id, R.over.t, `a carrier passes over ${id} while it hands its loop across`); R.on = false; }
      const st = (story[id] ??= [{ c: 0, t: T[0], n: 1 }]), l = st[st.length - 1]; if (l.c === c1) l.n++; else st.push({ c: c1, t, n: 1 });
    });
  }
  // needle by needle against the model (a run of a single sample is a change seen half way)
  const want = task.want || {};
  const clean = st => { const l = st.filter((r, i) => r.n > 1 || i === 0 || i === st.length - 1), o = []; for (const r of l) if (o[o.length - 1] !== r.c) o.push(r.c); return o; };
  // (rowsBeside: the loop a knitted row lays on a needle before the old ones go over it is not seen there)
  const beside = w => { if (!task.rowsBeside) return w; const l = w.filter((c, i) => !(w[i + 1] === 1 && c === w[i - 1] + 1)); return l.filter((c, i) => i === 0 || c !== l[i - 1]); };
  for (const id of new Set([...Object.keys(want), ...Object.keys(story)])) {
    const w = beside((want[id] || ['']).map(v => (v ? v.split('+').length : 0))), g = story[id] ? clean(story[id]) : [0]; if (task.partOf && !want[id]) continue;
    if (w.join() !== g.join()) out.push({ part: 'drawing', task: task.name, view, rule: 'story', who: id, t: 0, n: 1, what: `${id} should hold ${w.join(' → ')} loops through the animation; it is drawn holding ${g.join(' → ')}` });
  }
  // fed in the order the carrier travels
  const passes = []; for (const f of fedOrder) { const l = passes[passes.length - 1]; if (l && f.t - l[l.length - 1].t < 0.25 / Math.max(1, (task.passes || 1))) l.push(f); else passes.push([f]); }
  void passes;
  return out.map(({ k, ...o }) => o);
}

async function drawing() {
  const S = await serve(), out = [], failed = [], errs = [];
  const q = PROGRAMS.filter(p => p.view && wanted(p)).sort((a, b) => (b.cost || 1) - (a.cost || 1)); let done = 0; const total = q.length;
  await Promise.all(Array.from({ length: Math.min(JOBS, q.length) }, async () => {
    const b = await launch('soft'); const { page, errs: e } = await openPage(b, S.url);
    while (q.length) {
      const p = q.shift();
      try {
        await setVariant(page, p.player, p.variant || {});
        const [a, z] = p.span || [0, 1], n = p.samples || N, ts = Array.from({ length: n + 1 }, (_, i) => Math.min(z - 1e-6, a + (z - a) * i / n));
        const rec = await page.evaluate(x => window.__kmp.states(x), { player: p.player, ts, views: [p.view] });
        out.push(...readBack(p, p.view, rec));
      } catch (x) { failed.push(p.name + ': ' + String(x.message || x).split('\n')[0]); }
      console.log(`  [drawing ${++done}/${total}] ${p.name}`);
    }
    errs.push(...e); await b.close();
  }));
  S.close(); return { out, failed, errs };
}

// ------------------------------------------------------------------------------------------------
// 3 · the notation panels
// ------------------------------------------------------------------------------------------------
async function notation() {
  const S = await serve(), b = await launch('off'), { page, errs } = await openPage(b, S.url, { gl: 'off' }), out = [], failed = [];
  for (const P of PANELS) {
    if (only && !only.includes('notation') && !only.includes(P.name)) continue;
    try {
      const got = await page.evaluate(a => window.__kmp.panels(a), { pick: P.pick, sel: P.sel });
      const want = P.want();
      if (got.length !== want.length) { out.push({ part: 'notation', task: P.name, rule: 'passes', what: `${want.length} passes expected, ${got.length} drawn` }); continue; }
      want.forEach((w, i) => { for (const d of comparePass(w, got[i])) out.push({ part: 'notation', task: P.name, rule: d.rule, what: `pass ${i + 1}: ${d.what}` }); });
    } catch (x) { failed.push(P.name + ': ' + String(x.message || x).split('\n')[0]); }
  }
  await b.close(); S.close(); return { out, failed, errs };
}
// want: { kind, dir, F: [counts], B: [counts], yarn: { F: 'K.T', B: '...' }, moves: [[from, to]] }; got: read off the drawing
export function comparePass(w, g) {
  const o = [];
  for (const bed of ['F', 'B']) w[bed].forEach((c, k) => { const d = g[bed][k]; if (!d) o.push({ rule: 'needles', what: `${nameOf(bed, k)} is not drawn` }); else if (d.count !== c) o.push({ rule: 'loops', what: `${nameOf(bed, k)} should hold ${c}, drawn with ${d.count}` }); });
  if (w.kind === 'knit') {
    for (const bed of ['F', 'B']) w.yarn[bed].split('').forEach((a, k) => { const d = g[bed][k] ? g[bed][k].yarn : '.'; if (d !== a) o.push({ rule: 'yarn', what: `the yarn should ${{ K: 'knit', T: 'tuck on', '.': 'pass' }[a]} ${nameOf(bed, k)}; it is drawn to ${{ K: 'knit', T: 'tuck on', '.': 'pass' }[d]} it` }); });
    if (g.dir && w.dir && g.dir !== w.dir) o.push({ rule: 'direction', what: `the pass should run ${w.dir > 0 ? 'left to right' : 'right to left'}` });
  } else {
    const a = w.moves.map(m => m.join('→')).sort().join(', '), b = g.moves.map(m => m.join('→')).sort().join(', ');
    if (a !== b) o.push({ rule: 'moves', what: `the loops should go ${a || 'nowhere'}; the arrows say ${b || 'nothing'}` });
    if ((w.rack || 0) !== g.rack) o.push({ rule: 'racking', what: `the back bed should stand racked ${w.rack || 0}, drawn at ${g.rack}` });
  }
  return o;
}

// ------------------------------------------------------------------------------------------------
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const t0 = Date.now(); let R = [];
  const M = model();
  if (arg.print) { for (const p of PROGRAMS.filter(p => p.player === arg.print || p.name === arg.print)) console.log(`\n${p.name}\n${print(p.steps)}`); process.exit(0); }
  if (arg['negative-control']) { const m = await import('./lib/km-negative.mjs'); process.exitCode = await m.logic({ model, readBack, comparePass }); }
  else {
    R.push(...M, ...(!only || only.includes('garment') ? (await sweater(path.join(REPO, 'knitting-machines-sweater.js'))).out : []));
    const [D, P] = await Promise.all([drawing(), notation()]); R.push(...D.out, ...P.out);
    const failed = [...D.failed, ...P.failed], errs = [...new Set([...D.errs, ...P.errs])];
    const names = [...new Set(R.map(r => r.part + ' · ' + r.task))];
    console.log('');
    for (const n of names) { const l = R.filter(r => r.part + ' · ' + r.task === n), by = {}; l.forEach(r => { by[r.rule] = (by[r.rule] || 0) + 1; }); console.log(`${n}: ${l.length}  (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', ')})`); }
    console.log(''); const list = +(arg.list || 60), shown = {};
    for (const r of R) { const k = r.part + r.task + r.rule; shown[k] = (shown[k] || 0) + 1; if (shown[k] > 4) continue; console.log(`  ${r.part} | ${r.task}${r.view ? ' | ' + r.view : ''} | ${r.rule}${r.t ? ` | t ${r.t.toFixed(3)}` : ''} | ${r.what}`); if (Object.values(shown).reduce((a, b) => a + b, 0) > list * 4) break; }
    if (failed.length) console.log('NOT MEASURED:\n  ' + failed.join('\n  ')); if (errs.length) console.log('page errors:\n  ' + errs.slice(0, 6).join('\n  '));
    const bad = R.length + failed.length + errs.length;
    if (arg.json) fs.writeFileSync(String(arg.json), JSON.stringify(R));
    console.log(`\n${bad ? bad + ' VIOLATIONS' : 'NO VIOLATIONS'}: ${PROGRAMS.length} animations and ${PANELS.length} notation panels (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    process.exitCode = bad ? 1 : 0;
  }
}
