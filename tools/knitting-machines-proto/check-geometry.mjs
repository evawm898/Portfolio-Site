#!/usr/bin/env node
// check-geometry.mjs — what the yarn on /knitting-machines.html really does, measured.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/knitting-machines-proto/check-geometry.mjs [options]
//
// Every animation that draws yarn is stepped through its whole timeline with its draw loop stopped (at least
// 200 samples a knitting cycle; where the yarn moves further than HOP between two samples the time between
// them is halved again and again, so a knock-over, a transfer or a join between passes is sampled as finely
// as it moves). At every sample the meshes the page would draw are measured (lib/km-probe.js):
//   steel    each yarn centreline keeps 1.05 yarn radii from every visible needle, latch, spring, bed wall,
//            carrier, guide, gripper (their own triangles; negative = inside). A hook's throat is open space in
//            the needle's mesh, so a yarn held in a hook is held to the same bar inside the throat
//   yarn     two yarns, or two parts of one yarn, keep two radii between their centrelines: loops that
//            interlock touch and pass through, they never merge
//   bend     no bend tighter than the yarn's own radius (tighter, the tube folds through itself)
//   corner   no drawn corner standing more than 0.12 radii off the smooth curve through it
//   segment  no piece of a centreline shorter than 0.1 radii (bunched points)
//   snap     between two samples no yarn has moved more than HOP: where it has, the time between them is halved
//            until it has not, down to 1/64 of a step (still moving, it jumped)
//   length   a yarn no carrier is feeding keeps its length: no more than 2 % between two samples, no more
//            than 12 % over the time it is on screen
//   layout   (--layout) at 1280 and 390 px: no label over another label (over steel or yarn: told); no label cut off;
//            the parts a view is about (hooks, latches, loops on needles, carrier eyelets) inside its panel
//   2D       (--2d) the drawings a browser without WebGL shows, and the drawings that are always 2D: the same
//            text rules, yarn strokes without corners or jumps, nothing outside its viewBox
// A violation is one of these holding for one pair of parts over one unbroken stretch of time.
//
// options: --only='cycle;hold' (a player, or part of an animation's name; ; between them)   --quick (60 samples a cycle, halved once at most)   --jobs=4   --limit=420 (seconds before a page that does not answer is
// reported as not measured)   --shots=DIR (a crop of
// the worst moment of each kind)   --json=FILE   --3d | --2d | --layout (default: all three)
// --all-actions (Animation 2 with all 256 choices)   --negative-control (planted faults must be caught)
import fs from 'node:fs'; import path from 'node:path';
import { serve, launch, openPage, setVariant } from './lib/km-harness.mjs'; import { sweaterProgram } from '../../knitting-machines-sweater.js';
const arg = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return [m[1], m[2] ?? true]; }));
const JOBS = +(arg.jobs || 4), T00 = Date.now(), QUICK = !!arg.quick;
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const loose = ts => Object.assign(ts, { loose: true });
const join = (...rs) => [].concat(...rs.map((r, i) => (i ? r.slice(1) : r)));
const per = n => Math.max(4, Math.round(n * (QUICK ? 0.3 : 1)));

// ------------------------------------------------------------------------------------------------
// the 3D animations: which settings, and where their cycles are
// ------------------------------------------------------------------------------------------------
const ACTS = ['knit', 'tuck', 'miss', 'transfer'];
// six passes that put every action beside every other, in both orders
const PAIRS = [['knit', 'tuck', 'miss', 'transfer'], ['knit', 'knit', 'miss', 'tuck'], ['tuck', 'tuck', 'knit', 'transfer'], ['transfer', 'transfer', 'tuck', 'knit'], ['transfer', 'knit', 'miss', 'miss'], ['tuck', 'transfer', 'miss', 'knit']];
const ALL = []; for (const a of ACTS) for (const b of ACTS) for (const c of ACTS) for (const d of ACTS) ALL.push([a, b, c, d]);
function sweaterParts(beds) {
  const P = sweaterProgram(beds), T = s => s / P.total, seen = new Set(), out = [];
  P.steps.forEach((s, i) => {
    if (!s.slow && s.kind !== 'off') { const z = P.steps[i - 1]; if (z.stage !== s.stage || z.slow) for (const a of [0, 0.25, 0.5, 0.75]) out.push([s.t0 - 0.05 + a, Math.min(s.t0 + 0.2 + a, P.total), 400]); return; }
    const q = [s.stage, s.kind, s.dir, s.say].join('|'); if (seen.has(q)) return; seen.add(q);
    if (!s.ops.length) { out.push([s.t0 - 0.04, Math.min(s.t1 + 0.1, P.total), 100]); return; }
    // (over the first needles of the pass that work together, and as the pass ends)
    const X = s.ops.map(o => o.X), at = x => s.t0 + s.dur * (0.18 + 0.82 * (x - s.a) / (s.b - s.a)), m = X[Math.floor(X.length * 0.4)];
    const [a, b] = [at(m - 1.6 * s.dir), at(m + 1.6 * s.dir)]; out.push([Math.max(s.t0, a), Math.min(s.t1, b), 160]); out.push([s.t1 - 0.12, Math.min(s.t1 + 0.12, P.total), 80]);
  });
  return out.map(([a, b, n]) => () => range(T(a), Math.min(1, T(b)), per(n)));
}
export const TASKS = [
  { player: 'cycle', name: 'Animation 1', v: {}, ts: () => [...range(0, 1, per(240)), ...range(0, 1, per(240))] },
  { player: 'cycle', name: 'Animation 1, take-down off', v: { off: true }, ts: () => range(0, 1, per(220)) },
  ...[[6, 'tightest'], [16, 'loosest']].map(([stitch, how]) => ({ player: 'cycle', name: `Animation 1, ${how} stitch`, v: { stitch }, ts: () => [...range(0, 1, per(240)), ...range(0, 1, per(240))] })),
  { player: 'compound', name: 'Diagram C', v: {}, ts: () => range(0, 1, per(200)) },
  ...(arg['all-actions'] ? ALL : PAIRS).map(acts => ({ player: 'actions', name: 'Animation 2 · ' + acts.join(' '), v: { acts }, ts: () => range(0, 1, per(320)) })),
  { player: 'hold', name: 'Animation 3 · hold', v: {}, ts: () => range(0, 1, per(900)) },
  { player: 'transfer', name: 'Animation 3 · transfer', v: {}, ts: () => range(0, 1, per(500)) },
  // (the needles' wave is the same in every pass but for its direction and colours: the first two passes in full, finely enough to follow
  // each needle; the joins between passes; and the whole film loosely, for what touches what, not for how far things move between samples)
  ...[['stripes', 2], ['stripes', 3], ['intarsia', 2], ['intarsia', 3], ['intarsia', 4], ['plating', 2]].map(([mode, n]) => ({ player: 'carrier', passes: 12, name: `Animation 4 · ${mode} ${mode === 'plating' ? '' : n}`.trim(), v: { mode, n: mode === 'plating' ? 0 : n }, parts: [...[0, 1].flatMap(p => [0, 1, 2, 3].map(q => () => range((p + q / 4) / 12, (p + (q + 1) / 4) / 12, per(240)))), ...[2, 3, 4, 11].map(p => () => range(p / 12 - 0.001, p / 12 + 0.001, per(30))), () => loose(range(2 / 12, 1, per(240)))] })),
  // (the same machine close up, on fewer needles, in the section on colour)
  ...['plating', 'intarsia'].map(p => ({ player: p, passes: 4, name: `Colour, ${p} close up`, v: {}, parts: [0, 1].flatMap(k => [0, 1].map(q => () => range((k + q / 2) / 4 - (k && !q ? 0.001 : 0), (k + (q + 1) / 2) / 4, per(300)))).concat([() => range(0.499, 0.501, per(30)), () => range(0.749, 0.751, per(30)), () => loose(range(0.5, 1, per(200)))]) })),
  // (one needle goes past a feeder every 1/480 of the time, and every needle does the same thing: two of those are taken finely, then
  // fourteen, over which the finished tube takes on a new length, then the whole film loosely)
  ...[[false, 0.3], [true, 0.3167], [true, 0.5834]].map(([zones, t0]) => ({ player: 'circ', name: `Animation 5${zones ? ', zones' : ''}`, v: { zones }, parts: [() => range(t0, t0 + 2 / 480, per(240)), () => range(t0, t0 + 14 / 480, per(280)), ...(t0 < 0.5 ? [() => loose(range(0, 1, per(240)))] : [])] })),
  // (after the first move, four quick decreases: in each the loop moves over, then a row is laid and knitted, finely enough to follow the yarn)
  { player: 'twobed', name: 'Animation 6', v: {}, parts: [() => range(0, 0.6, per(500)), ...[0, 1, 2, 3].flatMap(k => { const at = f => 0.6 + 0.095 * (k + f); return [() => range(at(0), at(0.655), per(150)), () => range(at(0.645), at(1.005), per(240))]; }), () => range(0.978, 1, per(30))] },
  // (hundreds of needles' work in one film: every kind of pass where the carriage is over the needles, every racking, the joins
  // between passes and the first of each quick repeat, finely enough to follow each needle; and the whole film loosely)
  ...[4, 2].map(beds => ({ player: 'garment', name: `Animation 7, ${beds === 4 ? 'four' : 'two'} beds`, v: { beds }, parts: [...sweaterParts(beds), ...[0, 1, 2, 3].map(k => () => loose(range(k / 4, (k + 1) / 4, per(400))))] })),
  { player: 'weftwarp', name: 'Animation 8', v: {}, ts: () => range(0, 1, per(660)) },
  { player: 'caston', name: 'Cast-on', v: {}, ts: () => range(0, 1, per(660)) },
  { player: 'bindoff', name: 'Bind-off', v: {}, parts: [0, 1, 2, 3].map(k => () => range(k / 4, (k + 1) / 4, per(420))) },
];
// yarn a carrier (or a warp beam) is feeding, or that is only now appearing: its length may grow
const FED = /^(new\d*(\.[a-z])?|tube part|held\d*|now|done|feed\d*|sheet\d+|ry-?\d+|tail)$/;
// a stretch of the circular machine's tube is a place, not a yarn: other stitches pass through it as the cylinder turns, short ones and
// long ones, so only its length from one moment to the next is held to anything
const PLACE = /^tube\d+$/;
const JUMP = 0.02, STRETCH = 0.12;
const RULES = ['steel', 'yarn', 'bend', 'corner', 'segment', 'snap', 'length'];
const plain = s => s.replace(/ #\d+/g, '').replace(/^tube course \d+$/, 'tube course');
const worse = (rule, a, b) => (rule === 'corner' || rule === 'snap' || rule === 'length' ? a > b : a < b);

// one task's frames -> its violations
export function events(task, rec) {
  const open = new Map(), out = [];
  const close = k => { const e = open.get(k); open.delete(k); out.push(e); };
  const len = new Map();   // yarn -> { last, min, max, t0 }
  rec.forEach((f, i) => {
    const here = new Map();
    const add = (view, rule, a, b, v, bar, at) => { const k = [view, rule, ...[plain(a), plain(b)].sort()].join('|'); const o = here.get(k); if (!o || worse(rule, v, o.v)) here.set(k, { view, rule, a: plain(a), b: plain(b), v, bar, at }); };
    for (const [view, V] of Object.entries(f.v)) {
      for (const o of V.out) add(view, o.rule, o.a, o.b, o.v, o.bar, o.at);
      if (V.hop) add(view, 'snap', V.hop.who, '', V.hop.d, 0.35, V.hop.at);
      // (null: faded out. What fades in under that name again is another yarn)
      // (name.a, name.b …: one yarn drawn in pieces for its colours: its length is all of them together)
      const seen = new Map(); for (const [n, l] of V.len) { if (l == null) { len.delete(view + '|' + n.replace(/\.[a-z]$/, '')); continue; } const part = /\.[a-z]$/.test(n), k = view + '|' + n.replace(/\.[a-z]$/, ''); if (seen.has(k)) { seen.set(k, part ? seen.get(k) + l : NaN); continue; } seen.set(k, l); }
      // (at a pass's end each course goes by the next name down, the course just made becoming the held one: its length goes on under that)
      if (task.passes && rec[i - 1] && Math.floor(f.t * task.passes + 1e-9) > Math.floor(rec[i - 1].t * task.passes + 1e-9)) {
        const was = [...len].filter(([k]) => k.startsWith(view + '|')).map(([k, h]) => [k.split('|')[1], h]); was.forEach(([n]) => len.delete(view + '|' + n));
        for (const [n, h] of was) { const m = /^fab(\d+)$/.exec(n), to = m ? 'fab' + (+m[1] + 1) : /^(old|held)$/.test(n) ? 'fab0' : /^f\d+$/.test(n) ? n : null; if (to) len.set(view + '|' + to, h); }
      }
      for (const [k, l] of seen) {
        const n = k.split('|')[1]; if (FED.test(n) || Number.isNaN(l)) continue;
        const h = len.get(k), prev = rec[i - 1];
        if (h && prev && f.t > prev.t) {
          const j = Math.abs(l - h.last) / h.last; if (!f.loose && j > JUMP && f.t - prev.t < 2.2 / 200) add(view, 'length', n, 'between samples', j, JUMP, null);
          h.min = Math.min(h.min, l); h.max = Math.max(h.max, l); h.last = l;
          if (h.max / h.min - 1 > STRETCH && !PLACE.test(n)) add(view, 'length', n, 'over its time', h.max / h.min - 1, STRETCH, null);
        } else len.set(k, { last: l, min: l, max: l });
      }
    }
    for (const k of [...open.keys()]) if (!here.has(k)) close(k);
    for (const [k, o] of here) {
      const e = open.get(k);
      if (!e) open.set(k, { ...o, t0: f.t, t1: f.t, at: o.at, t: f.t, frames: 1 });
      else { e.t1 = f.t; e.frames++; if (worse(o.rule, o.v, e.v)) { e.v = o.v; e.at = o.at; e.t = f.t; } }
    }
  });
  for (const k of [...open.keys()]) close(k);
  return out.map(e => ({ task: task.name, player: task.player, variant: task.v, ...e }));
}

// a page that does not answer for LIMIT seconds is a finding, not a hung run: its job is reported as not
// measured and the worker goes on with a fresh page
const LIMIT = +(arg.limit || 420);
async function pool(items, n, make, work, done) {
  const q = items.slice(); let k = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    let ctx = await make();
    while (q.length) {
      const it = q.shift(); let clock;
      try { await Promise.race([work(ctx, it), new Promise((ok, no) => { clock = setTimeout(() => no(new Error(`the page did not answer within ${LIMIT} s`)), LIMIT * 1000); })]); }
      catch (e) { it.error = String(e && e.message || e).slice(0, 400); if (/did not answer/.test(it.error)) { ctx.close().catch(() => {}); ctx = await make(); } }
      clearTimeout(clock); done && done(it, ++k, items.length);
    }
    await ctx.close();
  }));
}
// --only: players or parts of an animation's name, separated by ; (a name may hold a comma)
const only = arg.only ? String(arg.only).split(';').map(o => o.trim().toLowerCase()) : null;
const chosen = t => !only || only.some(o => (o[0] === '=' ? (t.name || '').toLowerCase() === o.slice(1) : (t.player || t).toLowerCase() === o || (t.name || '').toLowerCase().includes(o)));   // (=name: that one alone)

export async function run3D(edits = {}, { tasks = TASKS, quiet = false, shots = null } = {}) {
  const S = await serve(edits);
  const jobs = [];
  // (--window=a,b: only that stretch of the timeline; --split=n: each part of a timeline shared between n pages, while working on one)
  const [wa, wb] = String(arg.window || '0,1').split(',').map(Number), SPLIT = +(arg.split || 1);
  const like = (all, ts) => (all.loose ? loose(ts) : ts);
  const cutTo = ts => () => { const all = ts(); if (!arg.window) return all; const i0 = all.findIndex(t => t >= wa); if (i0 < 0) return like(all, all.slice(-1)); const i1 = all.findIndex(t => t >= wb); return like(all, all.slice(Math.max(0, i0 - 1), (i1 < 0 ? all.length : i1 + 1))); };
  const shares = ts => (SPLIT === 1 ? [ts] : Array.from({ length: SPLIT }, (_, k) => () => { const all = ts(), m = all.length - 1; return like(all, all.slice(Math.floor(m * k / SPLIT), Math.floor(m * (k + 1) / SPLIT) + 1)); }));
  for (const t of tasks) if (chosen(t)) { const parts = (t.parts || [t.ts]).flatMap(ts => shares(cutTo(ts))).filter(f => f().length > 1); parts.forEach((ts, part) => jobs.push({ t, ts, part, n: parts.length })); }
  if (!jobs.length) throw new Error(`nothing is called "${arg.only}": no animation was measured`);
  // (longest first, so the workers finish together)
  jobs.forEach(j => { j.cost = j.ts().length * ({ carrier: 4, hold: 2.5, garment: 1, circ: 2 }[j.t.player] || 1.2); }); jobs.sort((a, b) => b.cost - a.cost);
  const errs = [];
  await pool(jobs, JOBS, async () => {
    const b = await launch('soft'); const { page, errs: e } = await openPage(b, S.url);
    await page.evaluate(q => { if (q) { window.__kmp.deep = 1; window.__kmp.extra = 1; } }, QUICK);
    return { page, e, close: async () => { errs.push(...e); await b.close(); } };
  }, async ({ page }, j) => {
    await setVariant(page, j.t.player, j.t.v);
    const ts = j.ts(), rec = [];
    // (in stretches, so one evaluate never runs for minutes; each starts where the last ended)
    for (let i = 0; i < ts.length - 1; i += 120) rec.push(...(await page.evaluate(a => window.__kmp.run(a), { player: j.t.player, ts: ts.slice(i, i + 121), loose: !!ts.loose })).slice(i ? 1 : 0));
    j.rec = rec; j.ev = events(j.t, rec); j.frames = rec.length;
    if (shots) {
      const pick = new Map(); for (const e of j.ev) if (e.at) { const k = e.view + e.rule + e.a.replace(/\d+/g, '') + e.b.replace(/\d+/g, ''); const o = pick.get(k); if (!o || worse(e.rule, e.v, o.v)) pick.set(k, e); }
      const best = [...pick.values()].sort((a, b) => b.frames - a.frames).slice(0, 10);
      for (const [n, e] of best.entries()) {
        const url = await page.evaluate(a => window.__kmp.shot(a), { player: j.t.player, t: e.t, view: e.view, at: e.at }).catch(x => { console.log('  (no crop: ' + String(x.message).split('\n')[0] + ')'); return null; });
        if (!url) continue;
        e.shot = `${j.t.name.replace(/[^\w]+/g, '-')}-${j.part}-${n}-${e.rule}.png`.toLowerCase();
        fs.writeFileSync(path.join(shots, e.shot), Buffer.from(url.split(',')[1], 'base64'));
      }
    }
  }, (j, k, n) => { if (!quiet) console.log(`  [${k}/${n} ${((Date.now() - T00) / 1000).toFixed(0)}s] ${j.t.name}${j.n > 1 ? ` (${j.part + 1}/${j.n})` : ''}: ${j.error ? 'ERROR ' + j.error : `${j.frames} frames, ${j.ev.length} violations`}`); });
  S.close();
  const ev = []; let frames = 0; const failed = [];
  for (const t of tasks) for (const j of jobs.filter(x => x.t === t).sort((a, b) => a.part - b.part)) { if (j.error) failed.push(j.t.name + ': ' + j.error); else { ev.push(...j.ev); frames += j.frames; } }
  return { ev, frames, failed, errs };
}

// ------------------------------------------------------------------------------------------------
// the 3D views' layout, drawn for real at both widths
// ------------------------------------------------------------------------------------------------
const WIDTHS = [[1280, 900], [390, 844]];
const LAYOUT_N = { carrier: 48, garment: 64, circ: 40, twobed: 60, bindoff: 60 };
export async function runLayout(edits = {}, { tasks = TASKS, quiet = false } = {}) {
  const S = await serve(edits), jobs = [], errs = [];
  const pick = tasks.filter(chosen);
  for (const [w, h] of WIDTHS) for (const t of pick) { const n = LAYOUT_N[t.player] || 40, parts = n > 40 ? 2 : 1; for (let k = 0; k < parts; k++) jobs.push({ t, w, h, ts: range(k / parts, (k + 1) / parts, Math.round(n / parts)).slice(k ? 1 : 0) }); }
  const byW = new Map(); jobs.forEach(j => byW.set(j.w, (byW.get(j.w) || []).concat(j)));
  let k = 0;
  await Promise.all([...byW.values()].flatMap(list => { const q = list.slice(); return Array.from({ length: Math.max(1, JOBS / 2) }, async () => {
    const b = await launch('soft'); let { page, errs: e } = await openPage(b, S.url, { w: list[0].w, h: list[0].h });
    while (q.length) { const j = q.shift(); try { await setVariant(page, j.t.player, j.t.v); j.ev = []; for (const t of j.ts) for (const o of await page.evaluate(a => window.__kmp.layout3D(a), { player: j.t.player, t })) j.ev.push({ ...o, t }); } catch (x) { j.error = String(x.message || x).split('\n')[0]; } k++; if (!quiet) console.log(`  [layout ${k}/${jobs.length}] ${j.t.name} at ${j.w}: ${j.error ? 'ERROR ' + j.error : j.ev.length + ' findings'}`); }
    errs.push(...e); await b.close();
  }); }));
  S.close();
  // one violation per view, rule, pair and width: how many of the samples show it, and the worst
  const m = new Map();
  for (const j of jobs) for (const o of j.ev || []) { const key = [j.t.name, j.w, o.view, o.rule, plain(o.a), plain(o.b)].join('|'), e = m.get(key); if (!e) m.set(key, { task: j.t.name, width: j.w, view: o.view, rule: o.rule, a: plain(o.a), b: plain(o.b), v: o.v, t: o.t, n: 1 }); else { e.n++; if (o.v > e.v) { e.v = o.v; e.t = o.t; } } }
  return { ev: [...m.values()], failed: jobs.filter(j => j.error).map(j => `${j.t.name} at ${j.w}: ${j.error}`), errs };
}

// ------------------------------------------------------------------------------------------------
// the 2D drawings (without WebGL, so every one of them shows), at both widths
// ------------------------------------------------------------------------------------------------
const PLAYERS2D = ['cycle', 'compound', 'actions', 'hold', 'transfer', 'carrier', 'circ', 'twobed', 'garment', 'weftwarp', 'pathFlat', 'pathCirc', 'sideTension', 'increase', 'caston', 'bindoff'];
export async function run2D(edits = {}, { quiet = false, players = PLAYERS2D } = {}) {
  const { decodePNG } = await import('../pngdec.mjs');
  const S = await serve(edits), out = [], errs = [], failed = [];
  const words = async (page, ids, animated, tag, w) => {
    const R = (await page.evaluate(a => window.__kmp.text2D(a), { ids, animated })).filter(Boolean);
    await page.evaluate(() => document.documentElement.classList.add('kmp-notext'));
    for (const r of R) {
      for (const o of r.out) out.push({ ...tag(r.i), width: w, ...o });
      if (!r.T.length) continue;
      const im = decodePNG(await page.locator(`svg[data-kmp="${r.i}"]`).screenshot({ animations: 'disabled' })), k = im.width / r.w, D = im.data || im.pixels || im.rgba;
      for (const t of r.T) {
        const x0 = Math.max(0, Math.floor(t.x * k)), x1 = Math.min(im.width, Math.ceil((t.x + t.w) * k)), y0 = Math.max(0, Math.floor(t.y * k)), y1 = Math.min(im.height, Math.ceil((t.y + t.h) * k));
        if (x1 - x0 < 2 || y1 - y0 < 2 || t.s.length === 1) continue;      // (a single mark, as k or ↑ at a needle or 2 in a carrier, is part of the drawing)
        // one flat colour under the words: the commonest one, and how much of the box is anything else
        const c = new Map(); let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const q = (y * im.width + x) * 4, key = (D[q] >> 3) << 10 | (D[q + 1] >> 3) << 5 | D[q + 2] >> 3; c.set(key, (c.get(key) || 0) + 1); n++; }
        const top = [...c.entries()].sort((a, b) => b[1] - a[1])[0][0], T = [(top >> 10) << 3, ((top >> 5) & 31) << 3, (top & 31) << 3]; let bad = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const q = (y * im.width + x) * 4; if (Math.max(Math.abs(D[q] - T[0]), Math.abs(D[q + 1] - T[1]), Math.abs(D[q + 2] - T[2])) > 26) bad++; }
        if (bad / n > 0.02) out.push({ ...tag(r.i), width: w, rule: 'label on part', a: t.s, b: '', v: bad / n });
      }
    }
    await page.evaluate(() => document.documentElement.classList.remove('kmp-notext'));
  };
  const jobs = [];
  for (const [w, h] of WIDTHS) { jobs.push({ w, h, still: true }); for (const p of players) if (chosen(p)) jobs.push({ w, h, p }); }
  let done = 0;
  await pool(jobs, JOBS, async () => { const b = await launch('off'); const pages = {}; return { get: async (w, h) => { if (!pages[w]) { pages[w] = await openPage(b, S.url, { w, h, gl: 'off' }); await pages[w].page.addStyleTag({ content: '.kmp-notext svg text { visibility: hidden !important; } .km-index, .back-to-top { visibility: hidden !important; }' /* (the page's own floating bar and button are not part of a drawing) */ }); } return pages[w].page; }, close: async () => { for (const q of Object.values(pages)) errs.push(...q.errs); await b.close(); } }; },
    async (ctx, j) => {
      const page = await ctx.get(j.w, j.h), all = await page.evaluate(() => window.__kmp.svgs()), names = Object.fromEntries(all.map(s => [s.i, s.name]));
      if (j.still) {
        if (only) return;
        await words(page, all.map(s => s.i), false, i => ({ task: 'still · ' + names[i] }), j.w);
        // the drawings with choices, in every state
        for (const fig of ['notation', 'minichart', 'xbed']) {
          const n = await page.evaluate(f => document.querySelectorAll(`[data-km="${f}"] button`).length, fig);
          for (let k = 0; k < n; k++) {
            const lab = await page.evaluate(([f, k]) => { const b = document.querySelectorAll(`[data-km="${f}"] button`)[k]; if (!b || b.disabled || !b.getBoundingClientRect().width) return null; b.click(); return b.textContent.trim().slice(0, 24); }, [fig, k]); if (lab == null) continue;
            const ids = await page.evaluate(f => { window.__kmp.svgs(); return [...document.querySelectorAll(`[data-km="${f}"] svg[data-kmp]`)].map(s => +s.dataset.kmp); }, fig);
            await words(page, ids, false, () => ({ task: `still · ${fig} · ${lab}` }), j.w);
          }
        }
        return;
      }
      if (!(await page.evaluate(p => !!(window.__km[p] && window.__km[p].seek), j.p))) return;
      const ids = await page.evaluate(p => window.__kmp.moves({ player: p }), j.p); if (!ids.length) return;
      for (const t of range(0, 1, QUICK ? 6 : 24)) { await page.evaluate(a => window.__kmp.seek(a), { player: j.p, t }); await words(page, ids, true, i => ({ task: '2D · ' + j.p, view: names[i], t }), j.w); }
      if (j.w !== WIDTHS[0][0]) return;             // (the drawing's own units: the same at every width)
      const rec = await page.evaluate(a => window.__kmp.run2D(a), { player: j.p, ids, ts: range(0, 1, per(200)) });
      for (const f of rec) { for (const i of ids) for (const b of f.bend[i] || []) out.push({ task: '2D · ' + j.p, view: names[i], width: j.w, rule: 'bend', a: 'yarn ' + b.n, b: '', v: 1 - b.v, t: f.t }); for (const i in f.hop) out.push({ task: '2D · ' + j.p, view: names[i], width: j.w, rule: 'snap', a: 'yarn', b: '', v: f.hop[i], t: f.t }); }
    }, (j) => { done++; if (j.error) failed.push(`${j.p || 'still'} at ${j.w}: ${j.error}`); if (!quiet) console.log(`  [2D ${done}/${jobs.length}] ${j.p || 'still drawings'} at ${j.w}${j.error ? ': ERROR ' + j.error.split('\n')[0] : ''}`); });
  S.close();
  const m = new Map();
  for (const o of out) { const key = [o.task, o.view, o.width, o.rule, plain(o.a), plain(o.b || '')].join('|'), e = m.get(key); if (!e) m.set(key, { ...o, n: 1 }); else { e.n++; if (o.v > e.v) { e.v = o.v; e.t = o.t; } } }
  return { ev: [...m.values()], failed, errs };
}
const LRULES = ['label on part', 'label on label', 'label cut', 'part cut', 'paint order', 'drawing cut', 'bend', 'snap'];
const table2 = ev => {
  const names = [...new Set(ev.map(e => e.task))], w = Math.max(9, ...names.map(n => n.length)), cols = LRULES.filter(r => ev.some(e => e.rule === r));
  return [['drawing'.padEnd(w), ...cols.map(c => c.padStart(16)), '   total'].join(''), ...names.map(n => [n.padEnd(w), ...cols.map(c => String(ev.filter(e => e.task === n && e.rule === c).length || '·').padStart(16)), String(ev.filter(e => e.task === n).length).padStart(8)].join('')), ['all'.padEnd(w), ...cols.map(c => String(ev.filter(e => e.rule === c).length).padStart(16)), String(ev.length).padStart(8)].join('')].join('\n');
};
const say2 = e => `${e.task}${e.view ? ' | ' + e.view : ''} | ${e.width} px | ${e.rule} | ${e.a}${e.b ? ' × ' + e.b : ''} | ${e.n} sample${e.n > 1 ? 's' : ''}, worst ${e.v.toFixed(2)}${e.t != null ? ' at ' + e.t.toFixed(3) : ''}`;

// ------------------------------------------------------------------------------------------------
const table = (ev, names) => {
  if (!names.length) return '';
  const w = Math.max(...names.map(n => n.length), 9), head = ['animation'.padEnd(w), ...RULES.map(r => r.padStart(8)), '   total'].join('');
  const rows = names.map(n => { const l = ev.filter(e => e.task === n); return [n.padEnd(w), ...RULES.map(r => String(l.filter(e => e.rule === r).length || '·').padStart(8)), String(l.length || '·').padStart(8)].join(''); });
  rows.push(['all'.padEnd(w), ...RULES.map(r => String(ev.filter(e => e.rule === r).length).padStart(8)), String(ev.length).padStart(8)].join(''));
  return [head, ...rows].join('\n');
};
const say = e => `${e.task} | ${e.view} | ${e.rule} | ${e.a}${e.b ? ' × ' + e.b : ''} | t ${e.t0.toFixed(4)}–${e.t1.toFixed(4)} | worst ${e.v.toFixed(3)} (bar ${e.bar}) at ${e.t.toFixed(4)}${e.at ? ` (${e.at.map(x => x.toFixed(1)).join(', ')})` : ''}${e.shot ? ' | ' + e.shot : ''}`;

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const t0 = Date.now(), want = k => !(arg['3d'] || arg['2d'] || arg.layout) || !!arg[k];
  let bad = 0; const all = {};
  const shots = arg.shots ? path.resolve(String(arg.shots)) : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  if (arg['negative-control']) { const m = await import('./lib/km-negative.mjs'); process.exitCode = await m.geometry({ events, TASKS }); }
  else {
    if (want('3d')) {
      const R = await run3D({}, { shots }); all.d3 = R.ev;
      const names = TASKS.filter(chosen).map(t => t.name);
      console.log(`\n3D: ${R.frames} frames measured in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      console.log(table(R.ev, names));
      const list = R.ev.slice().sort((a, b) => b.frames - a.frames);
      for (const e of list.slice(0, +(arg.list || 40))) console.log('  ' + say(e));
      if (R.failed.length) { console.log('NOT MEASURED:\n  ' + R.failed.join('\n  ')); bad += R.failed.length; }
      if (R.errs.length) { console.log('page errors:\n  ' + [...new Set(R.errs)].join('\n  ')); bad += R.errs.length; }
      bad += R.ev.length;
    }
    const more = async (key, title, run) => {
      if (!want(key)) return; const t1 = Date.now(), R = await run(); all[key] = R.ev;
      console.log(`\n${title}, ${((Date.now() - t1) / 1000).toFixed(0)} s`); if (R.ev.length) console.log(table2(R.ev));
      for (const e of R.ev.slice().sort((a, b) => b.n - a.n).slice(0, +(arg.list || 40))) console.log('  ' + say2(e));
      if (R.failed.length) { console.log('NOT MEASURED:\n  ' + R.failed.join('\n  ')); bad += R.failed.length; }
      if (R.errs.length) { console.log('page errors:\n  ' + [...new Set(R.errs)].join('\n  ')); bad += R.errs.length; }
      bad += R.ev.length;
    };
    // (the restored pictures fill their panels with the machine, so many labels lie over steel, outlined in the ground colour: those
    // are counted and told, not held against the page)
    let over = 0; await more('layout', 'Layout of the 3D views at 1280 and 390 px', async () => { const R = await runLayout(), ev = R.ev.filter(e => arg.strict || e.rule !== 'label on part'); over = R.ev.length - ev.length; return { ...R, ev }; });
    if (over) console.log(`  (${over} labels lie over part of the drawing at some moment: told, not counted; --strict counts them)`);
    await more('2d', 'The 2D drawings at 1280 and 390 px', run2D);
    if (arg.json) fs.writeFileSync(String(arg.json), JSON.stringify(all));
    console.log(`\n${bad ? bad + ' VIOLATIONS' : 'NO VIOLATIONS'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    process.exitCode = bad ? 1 : 0;
  }
}
