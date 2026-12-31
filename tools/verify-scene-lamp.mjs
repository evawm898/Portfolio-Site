#!/usr/bin/env node
// verify-scene-lamp.mjs — scene 5, the street lamp.
//
//   node tools/verify-scene-lamp.mjs [--no-browser]
//   node tools/verify-scene-lamp.mjs --negative-control   (Node half; each mutant
//                                                          must redden what it names)
//
// The rules are written here a second time, from the brief, and never imported.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SCENE = path.join(REPO, 'scene');
const FILES = ['lamp-world.js', 'lamp-light.js', 'lamp-fall.js', 'lamp-moths.js', 'lamp-lamps.js', 'scene-lamp.js'];
let results = [], quiet = false;
async function check(name, fn) {
  try { const d = await fn(); results.push({ name, ok: true }); if (!quiet) console.log(`  ok   ${name}${d ? ' — ' + d : ''}`); }
  catch (e) { results.push({ name, ok: false }); if (!quiet) console.log(`FAIL   ${name} — ${e.message}`); }
}
async function load(dir) {
  const M = {};
  for (const f of ['lamp-world', 'lamp-light', 'lamp-fall', 'lamp-moths', 'lamp-lamps', 'rng']) M[f.replace('lamp-', '')] = await import(pathToFileURL(path.join(dir, f + '.js')).href);
  return M;
}

// the brief's table, restated
const OK = { clear: 'dry wet brick snow', overcast: 'dry wet brick snow', rain: 'wet brick', snow: 'snow' };

async function partOne(M, dir) {
  const { world: W, light: L, fall: F, moths: Q, lamps: P, rng } = M, ids = P.LAMP_IDS;
  const N = 20000, run = []; { const r = rng.makeRandom(4); let w = null; for (let i = 0; i < N; i++) run.push(w = W.drawWorld(r, ids, w)); }

  await check('every reroll is a legal combination', () => { for (const w of run) assert(OK[w.weather].split(' ').includes(w.ground), `${w.weather} on ${w.ground}`); return `${N} rerolls`; });
  await check('a reroll always changes the weather and the lamp', () => { for (let i = 1; i < N; i++) { assert.notStrictEqual(run[i].weather, run[i - 1].weather); assert.notStrictEqual(run[i].lamp, run[i - 1].lamp, 'same lamp twice'); } });
  await check('every legal pair comes up, and snow is not rare', () => {
    const seen = {}; for (const w of run) { const k = w.weather + '/' + w.ground; seen[k] = (seen[k] || 0) + 1; }
    assert.strictEqual(Object.keys(seen).length, 11, 'some pair never comes up'); assert(seen['snow/snow'] / N > 0.18, `snow is ${seen['snow/snow'] / N}`); return `11 pairs, snow ${(100 * seen['snow/snow'] / N).toFixed(0)}%`;
  });
  await check('day is the rare one', () => { const n = (t) => run.filter(w => w.time === t).length / N; assert(n('day') > 0.07 && n('day') < 0.13 && n('night') > 0.5 && n('dusk') > 0.2, `${n('night')} ${n('dusk')} ${n('day')}`); return `night ${n('night').toFixed(2)}, dusk ${n('dusk').toFixed(2)}, day ${n('day').toFixed(2)}`; });
  await check('the page opens at night with the lamp lit', () => { for (let s = 0; s < 300; s++) assert.strictEqual(W.drawWorld(rng.makeRandom(s), ids).time, 'night'); });
  await check('no moths by day or over snow, most when overcast', () => {
    const mean = {}; for (const w of run) { if (w.time === 'day' || w.ground === 'snow') assert.strictEqual(w.moths, 0, `${w.moths} moths: ${w.time} ${w.ground}`); else { assert(w.moths > 0); (mean[w.weather] ||= []).push(w.moths); } }
    const avg = (k) => mean[k].reduce((a, b) => a + b) / mean[k].length; assert(avg('overcast') > avg('clear') + 1); return Object.keys(mean).map(k => `${k} ${avg(k).toFixed(1)}`).join(', ');
  });
  await check('three rapid clicks reroll; one, two or slow ones do not', () => {
    const t = W.createTriple(), hit = (...at) => { t.reset(); return at.filter(x => t.click(x)).length; };
    assert.strictEqual(hit(0), 0); assert.strictEqual(hit(0, 0.2), 0); assert.strictEqual(hit(0, 0.2, 0.4), 1);
    assert.strictEqual(hit(0, 1, 2), 0, 'slow clicks counted'); assert.strictEqual(hit(0, 0.2, 1.5, 1.7), 0, 'two pairs counted as three'); assert.strictEqual(hit(0, 0.2, 0.4, 0.6, 0.8), 1, 'a fourth click fired again'); assert.strictEqual(hit(0, 0.2, 0.4, 0.6, 0.8, 1.0), 2);
  });

  const play = (from, to, calm) => { const s = W.createSwitch({ calm }); s.settle({ time: from }); assert(s.start({ time: from })); const tr = []; let swaps = [], t = 0; while (s.busy && t < 20) { s.advance(1 / 120, () => { swaps.push([s.level, s.veil, t]); return { time: to }; }); t += 1 / 120; tr.push([t, s.level, s.veil]); } return { tr, swaps, t, s }; };
  await check('the world changes once, and only in full dark', () => {
    for (const a of ['night', 'dusk', 'day']) for (const b of ['night', 'dusk', 'day']) { const { swaps, s, t } = play(a, b); assert.strictEqual(swaps.length, 1); assert.deepStrictEqual(swaps[0].slice(0, 2), [0, 1], `${a} to ${b} swapped at lamp ${swaps[0][0]}, dark ${swaps[0][1]}`); assert.strictEqual(s.level, b === 'day' ? 0 : 1); assert.strictEqual(s.veil, 0); assert(t > 1.2 && t < 5, `the beat lasts ${t}`); }
    return `night to night takes ${play('night', 'night').t.toFixed(1)} s`;
  });
  await check('the flicker stays under three flashes a second', () => {
    const { tr } = play('night', 'night'), turns = []; let last = tr[0][1], dir = 0;
    for (const [t, v] of tr) { if (Math.abs(v - last) >= 0.1) { const d = Math.sign(v - last); if (d !== dir) turns.push(t); dir = d; last = v; } else if (Math.sign(v - last) === dir) last = v; }
    let most = 0; for (const a of turns) most = Math.max(most, turns.filter(t => t >= a && t < a + 1).length); assert(turns.length >= 4, 'it does not flicker at all'); assert(most / 2 < 3, `${most} changes of direction in a second`); return `${most} changes of direction in the worst second`;
  });
  await check('reduced motion fades and never flickers', () => { const { tr } = play('night', 'night', true); let up = 0, was = 1, turned = 0; for (const [, v] of tr) { const d = Math.sign(v - was); if (d > 0 && !up) { up = 1; turned++; } if (d < 0) assert(!up, 'the lamp dipped'); was = v; } assert.strictEqual(turned, 1); });

  const at = L.layout(1280, 800, P.LAMPS.single), tw = L.layout(1280, 800, P.LAMPS.twin);
  await check('past the lamp\'s reach a mark receives exactly nothing', () => {
    for (const [k, air] of Object.entries(L.AIR)) for (const A of [at, tw]) for (let i = 0; i < 4000; i++) { const x = (i % 80) / 80 * 1.6, y = Math.floor(i / 80) / 50, near = Math.min(...A.lights.map(l => Math.hypot(x - l.x, y - l.y))), e = L.airLight(A, air, x, y); if (near >= air.reach) assert.strictEqual(e, 0, `${k}: lit at ${near}`); else if (near < air.reach * 0.5) assert(e > 0); }
  });
  await check('haze thickens: clear, rain, then snow', () => { const h = (k) => L.hazeLight(at, L.AIR[k], at.lights[0].x + 0.2, at.lights[0].y); assert(h('rain') > 1.5 * h('clear') && h('snow') > 1.2 * h('rain')); });
  await check('a lamp under its own light casts no post shadow; a side lantern does', () => {
    const line = (A, x) => L.groundLight({ ...A, lamp: { ...A.lamp, bars: [] } }, x, A.fy), dip = (A, x) => line(A, x) / L.groundLight({ ...A, lamp: { ...A.lamp, bars: [] } }, x, A.fy + 0.05);
    const alone = { ...tw, lights: [tw.lights[0]] }; assert(dip(alone, tw.fx + 0.2) < 0.6, 'no shadow beyond the post'); assert(dip(alone, tw.lights[0].x - 0.3) > 0.9, 'a shadow on the lit side'); assert(dip(at, at.fx + 0.3) > 0.9, 'the single lamp throws its own shadow');
  });
  await check('snow scatters: its pool is wider and has no hard spokes', () => { const f = (s, x) => L.groundLight(at, at.fx + x, at.fy + 0.02, s) / L.groundLight(at, at.fx + 0.25, at.fy + 0.02, s); assert(f(0.8, 0.8) > 1.3 * f(0, 0.8)); });

  await check('it falls everywhere, lit or not', () => {
    for (const kind of ['rain', 'snow']) { const f = F.createFall(rng.makeRandom(3)); f.set(kind, at); for (let i = 0; i < 600; i++) f.advance(1 / 60); const q = [0, 0, 0, 0]; for (const d of f.drops) q[Math.max(0, Math.min(3, Math.floor(d.x / 320)))]++; const n = f.drops.length; assert(n > 300); q.forEach(c => assert(c / n > 0.15 && c / n < 0.35, `${kind}: ${q}`)); }
    const f = F.createFall(rng.makeRandom(3)); f.set('clear', at); assert.strictEqual(f.drops.length, 0);
  });

  const reach = L.AIR.overcast.reach, fly = (secs, level, seed = 8, A = at) => { const m = Q.createMoths(rng.makeRandom(seed)); m.set(8, A, reach); for (let i = 0; i < 900; i++) m.advance(1 / 60, A, 1); const seen = []; for (let i = 0; i < secs * 60; i++) { m.advance(1 / 60, A, level); if (i % 3 === 0) seen.push(m.list.map(k => [Math.min(...A.lights.map(l => Math.hypot(k.x - l.x, k.y - l.y))), Math.hypot(k.vx, k.vy)])); } return { m, seen }; };
  await check('moths fly in from beyond the light', () => { for (const A of [at, tw]) { const m = Q.createMoths(rng.makeRandom(2)); m.set(9, A, 0.5); for (const k of m.list) assert(k.born >= 0.5, `born at ${k.born}`); } });
  await check('they keep to the lamp, come off the glass, and never land', () => {
    for (const A of [at, tw]) { const { m, seen } = fly(60, 1, 8, A), d = seen.flat().map(s => s[0]).sort((a, b) => a - b); assert(d[0] >= 0.0339, `inside the glass at ${d[0]}`); assert(d[d.length >> 1] < 0.25, `median distance ${d[d.length >> 1]}`); assert(m.bumps > 5, `${m.bumps} bumps`); assert(m.breaks > 5, `${m.breaks} breaks`);
      for (let k = 0; k < 8; k++) { let still = 0; for (const s of seen) { still = s[k][1] < 0.02 ? still + 1 : 0; assert(still < 10, 'one sat still for half a second'); } } }
  });
  await check('with the lamp out they scatter', () => { const { seen } = fly(4, 0); const end = seen[seen.length - 1].map(s => s[0]).sort((a, b) => a - b); assert(end[0] > 0.45, `nearest ${end[0]}`); });
  await check('no two moths behave alike', () => { const m = Q.createMoths(rng.makeRandom(5)); m.set(9, at, reach); for (const t of ['speed', 'pull', 'orbit', 'erratic', 'patience']) assert.strictEqual(new Set(m.list.map(k => k.traits[t])).size, 9, t); });

  const src = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8').replace(/(^|[^:])\/\/[^\n]*/g, '$1')]));
  await check('one accent, no storm, no wheel', () => {
    for (const [f, s] of Object.entries(src)) { const hex = (s.match(/#[0-9a-f]{3,8}\b/gi) || []).filter(h => !/^#(000|fff)$/i.test(h)); assert.deepStrictEqual(hex, [], `${f} names a colour of its own`); assert(!/koi-storm|koi-wind/.test(s), `${f} imports the storm`); assert(!/\bwheel\s*\(/.test(s), `${f} reads the wheel`); }
  });
}

const MUTANTS = [
  { id: 'rain-on-dry-ground', file: 'lamp-world.js', from: "rain: ['wet', 'brick']", to: "rain: ['wet', 'dry']", breaks: ['every reroll is a legal combination'] },
  { id: 'the-weather-may-repeat', file: 'lamp-world.js', from: 'weighted(rand, WEATHERS, last && last.weather)', to: 'weighted(rand, WEATHERS)', breaks: ['a reroll always changes the weather and the lamp'] },
  { id: 'it-can-open-by-day', file: 'lamp-world.js', from: "last ? weighted(rand, TIMES) : 'night'", to: 'weighted(rand, TIMES)', breaks: ['the page opens at night with the lamp lit'] },
  { id: 'moths-over-snow', file: 'lamp-world.js', from: "w.time === 'day' || w.ground === 'snow'", to: "w.time === 'day'", breaks: ['no moths by day or over snow, most when overcast'] },
  { id: 'any-three-clicks', file: 'lamp-world.js', from: 'wall - at <= GAP_S ? n + 1 : 1', to: 'n + 1', breaks: ['three rapid clicks reroll; one, two or slow ones do not'] },
  { id: 'the-swap-is-early', file: 'lamp-world.js', from: "s.phase = 'close'; s.t = 0; s.level = 0; }", to: "s.phase = 'close'; s.t = 0; s.level = 0.2; }", breaks: ['the world changes once, and only in full dark'] },
  { id: 'a-strobe', file: 'lamp-world.js', from: '[0.14, 0.42], [0.34, 0.86], [0.62, 0.18], [0.80, 0.42], [1.15, 0]]', to: '[0.1, 0.2], [0.2, 0.9], [0.3, 0.2], [0.4, 0.9], [0.5, 0.2], [0.6, 0.9], [0.7, 0]]', breaks: ['the flicker stays under three flashes a second'] },
  { id: 'reduced-motion-flickers', file: 'lamp-world.js', from: 'calm ? FADE_OUT : OUT', to: 'OUT', breaks: ['reduced motion fades and never flickers'] },
  { id: 'light-without-end', file: 'lamp-light.js', from: 'if (d >= air.reach) continue;', to: '', more: ['(1 - smooth(air.reach * 0.35, air.reach, d))', '(1 - 0.98 * smooth(air.reach * 0.35, air.reach, d))'], breaks: ["past the lamp's reach a mark receives exactly nothing"] },
  { id: 'no-post-shadow', file: 'lamp-light.js', from: 'if (away > 0.02 && r > away)', to: 'if (false)', breaks: ['a lamp under its own light casts no post shadow; a side lantern does'] },
  { id: 'the-glass-is-open', file: 'lamp-moths.js', from: 'if (e < BODY)', to: 'if (false)', breaks: ['they keep to the lamp, come off the glass, and never land'] },
  { id: 'moths-ignore-the-dark', file: 'lamp-moths.js', from: 'if (level < 0.12)', to: 'if (false)', breaks: ['with the lamp out they scatter'] },
  { id: 'moths-start-in-the-light', file: 'lamp-moths.js', from: 'reach * rand.range(1.02, 1.3)', to: 'reach * rand.range(0.1, 1.3)', breaks: ['moths fly in from beyond the light'] },
  { id: 'it-falls-only-near-the-lamp', file: 'lamp-fall.js', from: 'd.x = rand.unit() * (F.W + 80) - 40;', to: 'd.x = F.at.x + (rand.unit() - 0.5) * F.W * 0.6;', breaks: ['it falls everywhere, lit or not'] },
];

async function negative() {
  quiet = true; let bad = 0;
  for (const m of MUTANTS) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lamp-')); fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    for (const f of [...FILES, 'rng.js']) fs.copyFileSync(path.join(SCENE, f), path.join(dir, f));
    let s = fs.readFileSync(path.join(SCENE, m.file), 'utf8');
    for (const [a, b] of [[m.from, m.to], ...(m.more ? [m.more] : [])]) { if (s.split(a).length !== 2) throw new Error(`${m.id}: its anchor matches ${s.split(a).length - 1} times`); s = s.replace(a, b); }
    fs.writeFileSync(path.join(dir, m.file), s);
    results = []; await partOne(await load(dir), dir); fs.rmSync(dir, { recursive: true });
    const red = results.filter(r => !r.ok).map(r => r.name), missed = m.breaks.filter(b => !red.includes(b)), stray = red.filter(r => !m.breaks.includes(r));
    if (missed.length) bad++;
    console.log(`${missed.length ? 'MISS' : '  ok'}  ${m.id}${missed.length ? ' — stayed green: ' + missed.join('; ') : ''}${stray.length ? ' (also red: ' + stray.join('; ') + ')' : ''}`);
  }
  console.log(`\nnegative control: ${MUTANTS.length - bad} of ${MUTANTS.length} caught`); process.exitCode = bad ? 1 : 0;
}

async function partTwo() {
  const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const srv = http.createServer((q, r) => { const f = path.join(REPO, q.url.split('?')[0]); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  await new Promise(k => srv.on('listening', k));
  const b = await pw.chromium.launch(), page = await b.newPage({ viewport: { width: 1280, height: 800 } }), errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && /\[\/scene\]/.test(m.text()) && errs.push(m.text()));
  await page.goto(`http://localhost:${srv.address().port}/scene.html?scene=5&seed=21`); await page.waitForFunction(() => window.__scene.activeId === 5);
  const S = (f, a) => page.evaluate(f, a), state = () => S(() => window.__scene.sceneState());
  const settle = (w) => S((w) => { window.__scene.pause(false); return window.__scene.sceneQuery('setWorld', w); }, w);

  await check('one click and two clicks change nothing', async () => { await page.mouse.click(700, 400); await page.waitForTimeout(700); await page.mouse.click(700, 400); await page.mouse.click(700, 400); await page.waitForTimeout(700); const s = await state(); assert.strictEqual(s.phase, 'still'); assert.strictEqual(s.rerolls, 0); });
  await check('scrolling changes nothing', async () => { const a = await state(); await page.mouse.move(700, 400); for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 300); await page.waitForTimeout(200); const c = await state(); assert.deepStrictEqual(c.world, a.world); assert.strictEqual(c.phase, 'still'); });
  await check('a real triple click rerolls the world, and selects no text', async () => {
    const a = await state(); await page.mouse.click(700, 400, { clickCount: 3 }); assert.notStrictEqual((await state()).phase, 'still', 'nothing started');
    await S(() => window.__scene.scenePump(6)); const c = await state(); assert.strictEqual(c.rerolls, 1); assert.strictEqual(c.phase, 'still'); assert.notStrictEqual(c.world.weather, a.world.weather);
    assert.strictEqual(await S(() => String(getSelection())), ''); return `${a.world.weather} to ${c.world.weather}`;
  });
  await check('clicking during the change does not queue another', async () => { await page.mouse.click(700, 400, { clickCount: 3 }); await page.mouse.click(700, 400, { clickCount: 3 }); await S(() => window.__scene.scenePump(12)); assert.strictEqual((await state()).rerolls, 2); });
  await check('at night, rain past the light is not drawn; near it, it is', async () => {
    await settle({ time: 'night', weather: 'rain', ground: 'wet', lamp: 'single', moths: 0, seed: 3 });
    const grab = () => S(() => { window.__scene.pause(true); window.__scene.step(); const c = document.querySelector('.scene-canvas'), g = c.getContext('2d'), k = c.width / 1280, cut = (x, y, w, h) => Array.from(g.getImageData(x * k, y * k, w * k, h * k).data); const s = window.__scene.sceneState(), l = s.lamp.lights[0]; return { far: cut(l.x + s.reach + 30, 80, 1280 - l.x - s.reach - 32, 500), near: cut(l.x + 60, l.y - 100, 120, 200), drops: s.drops }; });
    const a = await grab(); await S(() => window.__scene.scenePump(0.5)); const c = await grab();
    const moved = (p, q) => p.filter((v, i) => v !== q[i]).length; assert(a.drops > 500); assert.strictEqual(moved(a.far, c.far), 0, 'pixels moved in the dark'); assert(moved(a.near, c.near) > 2000, 'no rain near the lamp'); return `0 of ${a.far.length / 4} dark pixels moved, ${Math.round(moved(a.near, c.near) / 3)} lit ones did`;
  });
  await check('a resize keeps the world', async () => { await settle({ time: 'dusk', weather: 'overcast', ground: 'brick', lamp: 'twin', moths: 7, seed: 3 }); const a = await state(); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400); const c = await state(); assert.deepStrictEqual(c.world, a.world); assert(c.lamp.lights.every(l => l.x > 20 && l.x < 370), 'a lantern left the frame'); await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(300); });
  await check('a frame is cheap', async () => { const ms = {}; for (const w of [{ weather: 'rain', ground: 'wet', lamp: 'twin' }, { weather: 'snow', ground: 'snow', lamp: 'single' }]) { await settle({ time: 'dusk', moths: 0, ...w }); ms[w.weather] = await S(() => { window.__scene.pause(true); const t = []; for (let i = 0; i < 90; i++) { const a = performance.now(); window.__scene.scenePump(1 / 60); window.__scene.step(); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[45]; }); assert(ms[w.weather] < 8, `${ms[w.weather]} ms`); } await S(() => window.__scene.pause(false)); return Object.entries(ms).map(([k, v]) => `${k} ${v.toFixed(1)} ms`).join(', '); });
  await check('leaving and coming back is clean', async () => { await S(() => window.__scene.activate(1)); assert.strictEqual(await S(() => window.__scene.activeId), 1); await S(() => window.__scene.activate(5)); assert.strictEqual(await S(() => window.__scene.canvasCount), 1); });
  await check('no errors on the page', () => assert.deepStrictEqual(errs, []));
  await b.close(); srv.close();
}

if (process.argv.includes('--negative-control')) await negative();
else {
  await partOne(await load(SCENE), SCENE);
  if (!process.argv.includes('--no-browser')) await partTwo();
  const bad = results.filter(r => !r.ok); console.log(`\n${results.length - bad.length} of ${results.length} checks pass`); process.exitCode = bad.length ? 1 : 0;
}
