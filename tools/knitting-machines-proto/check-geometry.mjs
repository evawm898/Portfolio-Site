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
//   dark     among the needles a yarn is drawn at no less than half its own brightness
//   alike    a row nothing has touched yet hangs the same at every needle: until a needle or one beside it moves, its yarn
//            lies within 0.5 mm of what it is at the others
//   stir     nothing moves by itself: while every part of the machine stands still no yarn moves more than 0.3 mm from one sample
//            to the next, and where a part moves no yarn goes more than 0.3 mm further than 4 times as far
//   snap     between two samples no yarn has moved more than HOP: where it has, the time between them is halved
//            until it has not, down to 1/64 of a step (still moving, it jumped)
//   length   a yarn no carrier is feeding keeps its length: no more than 2 % between two samples, no more
//            than 12 % over the time it is on screen
//   layout   (--layout) at 1280 and 390 px: no label over steel, yarn or another label; no label cut off;
//            the parts a view is about (hooks, latches, loops on needles, carrier eyelets) inside its panel
//   2D       (--2d) the loop maps, the strips and the drawings that are always flat, at both widths: the same text rules
//            (no word on a line, a part or another word); a yarn's bend no tighter than its stroke, no corner over 15
//            degrees, no jump over 6 px; nothing outside its viewBox
// A violation is one of these holding for one pair of parts over one unbroken stretch of time.
//
// options: --only='cycle;hold' (a player, or part of an animation's name; ; between them)   --quick (60 samples a cycle, halved once at most)   --jobs=4   --limit=420 (seconds before a page that does not answer is
// reported as not measured)   --shots=DIR (a crop of
// the worst moment of each kind)   --json=FILE   --3d | --2d | --layout (default: all three)
// --list=40 (how many kinds of violation are written out)   --negative-control (planted faults must be caught)
import fs from 'node:fs'; import path from 'node:path';
import { serve, launch, openPage, setVariant } from './lib/km-harness.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return [m[1], m[2] ?? true]; }));
const JOBS = +(arg.jobs || 4), T00 = Date.now(), QUICK = !!arg.quick;
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const per = n => Math.max(4, Math.round(n * (QUICK ? 0.3 : 1)));

// ------------------------------------------------------------------------------------------------
// the 3D animations: which settings, and where their cycles are
// ------------------------------------------------------------------------------------------------
// Time is the machine's own: needle pitches the carriage (or the cylinder) has gone. A needle's cycle is 9.25 of them, so DT
// gives 200 samples a cycle. parts: [from, to, step] where the whole program at DT would be waste: stretches in which the
// carriage is far from the needles that are drawn, or that repeat what has been measured already. apart: the parts do
// not follow on each other. jobs: how many pages share it
const DT = 9.25 / 200 * (QUICK ? 3.4 : 1), SLOW = 0.3, ALL = [[0, 1e6, DT]];
const E4 = 18, PASS4 = 6 + 2 * E4;                                     // (Animation 4: the carriage goes 18 needles past the close-up)
export const TASKS = [
  { player: 'cycle', name: 'Animation 1', v: {}, parts: ALL, jobs: 2 },
  ...['knit', 'tuck', 'miss', 'transfer'].map(use => ({ player: 'actions', name: 'Animation 2 · ' + use, v: { use }, parts: ALL, jobs: 2 })),
  { player: 'hold', name: 'Animation 3', v: {}, parts: ALL, jobs: 3 },
  { player: 'carrier', name: 'Animation 4', v: {}, parts: [0, 1, 2, 3].flatMap(k => [[k * PASS4, k * PASS4 + E4 - 4, SLOW], [k * PASS4 + E4 - 4, k * PASS4 + E4 + 12.5, DT], [k * PASS4 + E4 + 12.5, (k + 1) * PASS4, SLOW]]), jobs: 4 },
  // (the picture at a feeder comes back every pitch: needle 1's own passage in full, then one pitch at two other times of the turn)
  { player: 'circ', name: 'Animation 5', v: {}, parts: [[0, 13, DT], [60, 61.1, DT], [144.4, 1e6, DT]], apart: true, jobs: 3 },
  { player: 'twobed', name: 'Animation 6', v: {}, parts: ALL, jobs: 3 },
  { player: 'fourbed', name: 'Animation 7', v: {}, parts: ALL, jobs: 3 },
  { player: 'caston', name: 'Cast-on', v: {}, parts: ALL, jobs: 2 },
  { player: 'bindoff', name: 'Bind-off', v: {}, parts: ALL, jobs: 2 },
  { player: 'plating', name: 'Plating', v: {}, parts: ALL, jobs: 2 },
  { player: 'intarsia', name: 'Intarsia', v: {}, parts: ALL, jobs: 3 },
  // (time in rows here: 0.005 of a row is 200 samples a cycle)
  { player: 'weftwarp', name: 'Animation 9', v: {}, parts: [[0, 1e6, 0.005]], jobs: 4 },
  // (steps, not pitches: the slider, the latch and the loops that hang on them)
  { player: 'compound', name: 'Compound needle', v: {}, parts: [[0, 1e6, 0.01]], jobs: 1 },
];
// Animation 8 draws loops as collars and fabric as surfaces, no single yarn: its layout is checked, there is no yarn to measure
const LAYOUT = [...TASKS, ...['four', 'two'].map(use => ({ player: 'garment', name: `Animation 8 · ${use} beds`, v: { use } }))];
const JUMP = 0.02, STRETCH = 0.12;
const RULES = ['steel', 'yarn', 'bend', 'corner', 'segment', 'dark', 'alike', 'stir', 'snap', 'length'];
const plain = s => s.replace(/ #\d+/g, '').replace(/^tube course \d+$/, 'tube course');
const worse = (rule, a, b) => (['corner', 'snap', 'length', 'alike', 'stir'].includes(rule) ? a > b : a < b);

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
      const seen = new Map(); for (const [n, l, fed] of V.len) { const k = view + '|' + n; if (l == null || fed) { len.delete(k); continue; } if (seen.has(k)) { seen.set(k, NaN); continue; } seen.set(k, l); }
      for (const [k, l] of seen) {
        const n = k.split('|')[1]; if (Number.isNaN(l)) continue;
        const h = len.get(k), prev = rec[i - 1];
        if (h && prev && f.t > prev.t) {
          const j = Math.abs(l - h.last) / h.last; if (j > JUMP) add(view, 'length', n, 'between samples', j, JUMP, null);
          h.min = Math.min(h.min, l); h.max = Math.max(h.max, l); h.last = l;
          if (h.max / h.min - 1 > STRETCH) add(view, 'length', n, 'over its time', h.max / h.min - 1, STRETCH, null);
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
const chosen = t => !only || only.some(o => [t.player || t, String(t.player || t).split(':')[0]].some(n => n.toLowerCase() === o) || (t.name || '').toLowerCase().includes(o));

export async function run3D(edits = {}, { tasks = TASKS, quiet = false, shots = null } = {}) {
  const S = await serve(edits);
  const jobs = [];
  for (const t of tasks) if (chosen(t)) for (let part = 0; part < t.jobs; part++) jobs.push({ t, part, n: t.jobs });
  if (!jobs.length) throw new Error(`nothing is called "${arg.only}": no animation was measured`);
  const errs = [];
  await pool(jobs, JOBS, async () => {
    const b = await launch('soft'); const { page, errs: e } = await openPage(b, S.url);
    await page.evaluate(q => { if (q) { window.__kmp.deep = 1; window.__kmp.extra = 1; } }, QUICK);
    return { page, e, close: async () => { errs.push(...e); await b.close(); } };
  }, async ({ page }, j) => {
    await setVariant(page, j.t.player, j.t.v);
    const all = await page.evaluate(a => window.__kmp.times(a), { player: j.t.player, parts: j.t.apart ? [j.t.parts[j.part]] : j.t.parts }), rec = [], cut = k => Math.round((all.length - 1) * k / j.n), ts = j.t.apart ? all.slice(0, j.part < j.n - 1 ? -1 : undefined) : all.slice(cut(j.part), cut(j.part + 1) + 1);
    // (in stretches, so one evaluate never runs for minutes; each starts where the last ended)
    for (let i = 0; i < ts.length - 1; i += 120) rec.push(...(await page.evaluate(a => window.__kmp.run(a), { player: j.t.player, ts: ts.slice(i, i + 121) })).slice(i ? 1 : 0));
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
const LAYOUT_N = { carrier: 48, garment: 64, twobed: 60, fourbed: 48 };
export async function runLayout(edits = {}, { tasks = LAYOUT, quiet = false } = {}) {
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
// the 2D drawings at both widths: the loop maps, bed strips and outlines that go with the 3D views, and the drawings that are
// always flat. A player, and which of its programs
// ------------------------------------------------------------------------------------------------
const PLAYERS2D = ['cycle', 'actions:knit', 'actions:tuck', 'actions:miss', 'actions:transfer', 'hold', 'carrier', 'circ', 'twobed', 'fourbed', 'garment:four', 'garment:two', 'caston', 'bindoff', 'plating', 'intarsia', 'increase', 'pathFlat', 'pathCirc'];
// (the sweater's program is long: its time is shared out over several pages)
const PARTS2D = { 'garment:four': 6, 'garment:two': 6, carrier: 2, twobed: 2, fourbed: 2 };
export async function run2D(edits = {}, { quiet = false, players = PLAYERS2D, still = true } = {}) {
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
        if (x1 - x0 < 2 || y1 - y0 < 2) continue;
        // one flat colour under the words: the commonest one, and how much of the box is anything else
        const c = new Map(); let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const q = (y * im.width + x) * 4, key = (D[q] >> 3) << 10 | (D[q + 1] >> 3) << 5 | D[q + 2] >> 3; c.set(key, (c.get(key) || 0) + 1); n++; }
        const top = [...c.entries()].sort((a, b) => b[1] - a[1])[0][0], T = [(top >> 10) << 3, ((top >> 5) & 31) << 3, (top & 31) << 3]; let bad = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const q = (y * im.width + x) * 4; if (Math.max(Math.abs(D[q] - T[0]), Math.abs(D[q + 1] - T[1]), Math.abs(D[q + 2] - T[2])) > 26) bad++; }
        if (bad / n > 0.02) out.push({ ...tag(r.i), width: w, rule: 'label on part', a: t.s, b: '', v: bad / n });
      }
    }
    await page.evaluate(() => document.documentElement.classList.remove('kmp-notext'));
  };
  // the yarn of still drawings: no bend tighter than half the stroke, no corner
  const yarns = async (page, ids, tag, w) => { const y = await page.evaluate(ids => window.__kmp.yarn2D({ ids }), ids), lim = await page.evaluate(() => window.__kmp.TURN); for (const i in y) for (const l of y[i]) { if (l.bend < 1) out.push({ ...tag(+i), width: w, rule: 'bend', a: 'yarn ' + l.n, b: '', v: 1 - l.bend }); if (l.turn && l.turn.v > lim) out.push({ ...tag(+i), width: w, rule: 'corner', a: 'yarn ' + l.n, b: '', v: l.turn.v }); } };
  const jobs = [];
  for (const [w, h] of WIDTHS) { if (still) jobs.push({ w, h, still: true }); for (const p of players) if (chosen(p)) { const n = w === WIDTHS[0][0] ? PARTS2D[p] || 1 : 1; for (let k = 0; k < n; k++) jobs.push({ w, h, p, k, n }); } }
  jobs.sort((a, b) => (b.n || 1) - (a.n || 1));     // (the long ones first)
  let done = 0;
  await pool(jobs, JOBS, async () => { const b = await launch('off'); const pages = {}; return { get: async (w, h) => { if (!pages[w]) { pages[w] = await openPage(b, S.url, { w, h, gl: 'off' }); await pages[w].page.addStyleTag({ content: '.kmp-notext svg text { visibility: hidden !important; }' }); } return pages[w].page; }, close: async () => { for (const q of Object.values(pages)) errs.push(...q.errs); await b.close(); } }; },
    async (ctx, j) => {
      const page = await ctx.get(j.w, j.h), all = await page.evaluate(() => window.__kmp.svgs()), names = Object.fromEntries(all.map(s => [s.i, s.name]));
      if (j.still) {
        if (only) return;
        await words(page, all.map(s => s.i), false, i => ({ task: 'still · ' + names[i] }), j.w); await yarns(page, all.map(s => s.i), i => ({ task: 'still · ' + names[i] }), j.w);
        // the drawings with choices, in every state
        for (const fig of ['notation', 'minichart', 'xbed']) {
          const n = await page.evaluate(f => document.querySelectorAll(`[data-km="${f}"] button`).length, fig);
          for (let k = 0; k < n; k++) {
            const lab = await page.evaluate(([f, k]) => { const b = document.querySelectorAll(`[data-km="${f}"] button`)[k]; if (!b || b.disabled || !b.getBoundingClientRect().width) return null; b.click(); return b.textContent.trim().slice(0, 24); }, [fig, k]); if (lab == null) continue;
            const ids = await page.evaluate(f => { window.__kmp.svgs(); return [...document.querySelectorAll(`[data-km="${f}"] svg[data-kmp]`)].map(s => +s.dataset.kmp); }, fig);
            await words(page, ids, false, () => ({ task: `still · ${fig} · ${lab}` }), j.w); await yarns(page, ids, () => ({ task: `still · ${fig} · ${lab}` }), j.w);
          }
        }
        return;
      }
      const [player, use] = j.p.split(':'); await setVariant(page, player, use ? { use } : {});
      const ids = await page.evaluate(p => { window.__kmp.svgs(); return window.__kmp.moves({ player: p }); }, player); if (!ids.length) throw new Error('nothing in it moves'); for (const s of await page.evaluate(() => window.__kmp.svgs())) names[s.i] = s.name;
      for (const t of range(j.k / j.n, (j.k + 1) / j.n, Math.max(1, Math.round((QUICK ? 6 : 24) / j.n))).slice(j.k ? 1 : 0)) { await page.evaluate(a => window.__kmp.seek(a), { player, t }); await words(page, ids, true, i => ({ task: '2D · ' + j.p, view: names[i], t }), j.w); }
      if (j.w !== WIDTHS[0][0]) return;             // (the drawing's own units: the same at every width)
      const rec = await page.evaluate(a => window.__kmp.run2D(a), { player, ids, ts: range(j.k / j.n, (j.k + 1) / j.n, Math.ceil(per(200) / j.n)) });
      for (const f of rec) { for (const i of ids) for (const b of f.bend[i] || []) out.push({ task: '2D · ' + j.p, view: names[i], width: j.w, rule: 'bend', a: 'yarn ' + b.n, b: '', v: 1 - b.v, t: f.t }); for (const i of ids) for (const c of f.turn[i] || []) out.push({ task: '2D · ' + j.p, view: names[i], width: j.w, rule: 'corner', a: 'yarn ' + c.n, b: '', v: c.v, t: f.t }); for (const i in f.hop) out.push({ task: '2D · ' + j.p, view: names[i], width: j.w, rule: 'snap', a: f.hop[i].who, b: '', v: f.hop[i].v, t: f.t }); }
    }, (j) => { done++; if (j.error) failed.push(`${j.p || 'still'} at ${j.w}: ${j.error}`); if (!quiet) console.log(`  [2D ${done}/${jobs.length} ${((Date.now() - T00) / 1000).toFixed(0)}s] ${j.p || 'still drawings'}${j.n > 1 ? ` (${j.k + 1}/${j.n})` : ''} at ${j.w}${j.error ? ': ERROR ' + j.error.split('\n')[0] : ''}`); });
  S.close();
  const m = new Map();
  for (const o of out) { const key = [o.task, o.view, o.width, o.rule, plain(o.a), plain(o.b || '')].join('|'), e = m.get(key); if (!e) m.set(key, { ...o, n: 1 }); else { e.n++; if (o.v > e.v) { e.v = o.v; e.t = o.t; } } }
  return { ev: [...m.values()], failed, errs };
}
const LRULES = ['label on part', 'label on label', 'label cut', 'part cut', 'drawing cut', 'bend', 'corner', 'snap'];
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
  if (arg['negative-control']) { const m = await import('./lib/km-negative.mjs'); process.exitCode = await m.geometry({ events, TASKS, run2D, run3D }); }
  else {
    if (want('3d')) {
      const R = await run3D({}, { shots }); all.d3 = R.ev;
      const names = TASKS.filter(chosen).map(t => t.name);
      console.log(`\n3D: ${R.frames} frames measured in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      console.log(table(R.ev, names));
      // (the same pair of parts breaking the same rule again and again: one line, its worst moment)
      const G = new Map(); for (const e of R.ev) { const k = [e.task, e.view, e.rule, e.a.replace(/ \d+/g, ''), e.b.replace(/ \d+/g, '')].join('|'), o = G.get(k); if (!o) G.set(k, { n: 1, e }); else { o.n++; if (worse(e.rule, e.v, o.e.v)) o.e = e; } }
      for (const { n, e } of [...G.values()].sort((a, b) => b.n - a.n).slice(0, +(arg.list || 40))) console.log(`  ${n} x ` + say(e));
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
    await more('layout', 'Layout of the 3D views at 1280 and 390 px', runLayout);
    await more('2d', 'The 2D drawings at 1280 and 390 px', run2D);
    if (arg.json) fs.writeFileSync(String(arg.json), JSON.stringify(all));
    console.log(`\n${bad ? bad + ' VIOLATIONS' : 'NO VIOLATIONS'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    process.exitCode = bad ? 1 : 0;
  }
}
