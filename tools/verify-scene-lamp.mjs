#!/usr/bin/env node
// verify-scene-lamp.mjs — scene 5, the street lamp.
//
//   node tools/verify-scene-lamp.mjs [--no-browser] [--only='every place|every sky']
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
const FILES = ['lamp-kit.js', 'lamp-sky.js', 'lamp-places.js', 'lamp-world.js', 'lamp-light.js', 'lamp-fall.js', 'lamp-moths.js', 'lamp-lamps.js', 'lamp-land.js', 'lamp-prints.js', 'scene-lamp.js'];
let results = [], quiet = false;
const ONLY = new RegExp((process.argv.find(a => a.startsWith('--only=')) || '--only=').slice(7));      // run some of it: --only=<words of a check's name>
async function check(name, fn) {
  if (!quiet && !ONLY.test(name)) return;
  try { const d = await fn(); results.push({ name, ok: true }); if (!quiet) console.log(`  ok   ${name}${d ? ' — ' + d : ''}`); }
  catch (e) { results.push({ name, ok: false }); if (!quiet) console.log(`FAIL   ${name} — ${e.message}`); }
}
async function load(dir) {
  const M = {};
  for (const f of ['lamp-kit', 'lamp-sky', 'lamp-places', 'lamp-world', 'lamp-light', 'lamp-fall', 'lamp-moths', 'lamp-lamps', 'rng']) M[f.replace('lamp-', '')] = await import(pathToFileURL(path.join(dir, f + '.js')).href);
  return M;
}

// the rules of what goes with what, restated
const DRY = 'dry wet brick cobble boards grass snow water';
const OK = { clear: DRY, mist: DRY, rain: 'wet brick cobble boards grass water', snow: 'snow', petals: 'dry wet cobble grass water', leaves: 'dry wet brick cobble grass water' };
const OPEN_SKY = ['stars', 'aurora', 'ember', 'fair', 'amber'];     // a sky full of stars, or of sun, has nothing falling out of it but petals and leaves

async function partOne(M, dir) {
  const { world: W, light: L, sky: K, places: Z, fall: F, moths: Q, lamps: P, rng } = M, ids = P.LAMP_IDS;
  const N = 12000, run = []; { const deal = W.createDealer(rng.makeRandom(4), ids); let w = null; for (let i = 0; i < N; i++) run.push(w = deal(w)); }
  const share = (f) => run.filter(f).length / N;

  await check('every reroll is a legal combination', () => { for (const w of run) { assert(OK[w.weather].split(' ').includes(w.ground), `${w.weather} on ${w.ground}`); assert(!(OPEN_SKY.includes(w.sky) && /rain|snow|mist/.test(w.weather)), `${w.weather} from ${w.sky}`); assert(w.kind !== 'sun' || /shower|storm/.test(w.sky), `a sun shower under ${w.sky}`); assert(!(/woods|firs|meadow/.test(w.place) && !/grass|snow/.test(w.ground)), `${w.place} on ${w.ground}`); } return `${N} rerolls`; });
  await check('a reroll always changes the weather, the place, the sky and the lamp', () => { for (let i = 1; i < N; i++) for (const f of ['weather', 'place', 'sky', 'lamp']) assert.notStrictEqual(run[i][f], run[i - 1][f], `same ${f} twice`); });
  await check('every sky, place, ground and kind of rain comes up', () => {
    const seen = (f) => new Set(run.map(w => w[f])); assert.strictEqual(seen('sky').size, Object.keys(K.SKIES).length); assert.strictEqual(seen('place').size, Object.keys(Z.PLACES).length); assert.strictEqual(seen('ground').size, 8);
    for (const k of Object.keys(F.KINDS)) for (const j of Object.keys(F.KINDS[k])) assert(run.some(w => w.kind === j), `${j} never falls`);
    const worlds = new Set(run.map(w => [w.weather, w.kind, w.sky, w.place, w.ground].join())).size; assert(worlds > 1000); return `${seen('sky').size} skies, ${seen('place').size} places, ${Object.keys(F.KINDS.rain).length} rains; ${worlds} different worlds in ${N}`;
  });
  await check('the printed rains fall only from printed skies', () => {
    const PRINTED = 'print bluemoon plum hush vermilion jade cinnabar paper'.split(' '), LIGHT = 'jade cinnabar paper'.split(' '), n = run.filter(w => w.weather === 'rain'); let own = 0;
    for (const w of run) { if (/^(threads|crossed|squall|broken|inked|dots)$/.test(w.kind)) { assert(PRINTED.includes(w.sky), `${w.kind} from ${w.sky}`); own++; } if (w.kind === 'inked') assert(LIGHT.includes(w.sky), `ink rain on ${w.sky}`); }
    const k = n.filter(w => PRINTED.includes(w.sky)).length / n.length; assert(k > 0.35, `${k} of the rain is printed`); return `${Math.round(100 * k)}% of the rainy worlds are prints, ${Math.round(100 * n.length / N)}% of all worlds are rain`;
  });
  await check('the rains go round before one comes back', () => { const rains = run.filter(w => w.weather === 'rain').map(w => w.kind); let worst = 99; for (let i = 0; i < rains.length; i++) { const j = rains.indexOf(rains[i], i + 1); if (j > 0) worst = Math.min(worst, j - i); } assert(worst >= 3, `the same rain ${worst} rains later`); return `never within ${worst - 1} rains`; });
  await check('most worlds are lit, and day is the rare hour', () => { const n = (t) => share(w => w.time === t); assert(n('day') > 0.08 && n('day') < 0.2 && n('night') > 0.42 && n('dusk') > 0.2, `${n('night')} ${n('dusk')} ${n('dawn')} ${n('day')}`); return ['night', 'dusk', 'dawn', 'day'].map(t => `${t} ${n(t).toFixed(2)}`).join(', '); });
  await check('the page opens at night with the lamp lit', () => { for (let s = 0; s < 300; s++) assert.strictEqual(W.createDealer(rng.makeRandom(s), ids)().time, 'night'); });
  await check('no moths in rain, in snow, over snow or by day', () => {
    const mean = {}; for (const w of run) { if (w.weather === 'rain' || w.weather === 'snow' || w.time === 'day' || w.ground === 'snow') assert.strictEqual(w.moths, 0, `${w.moths} moths: ${w.time} ${w.weather} ${w.ground}`); else { assert(w.moths > 0); (mean[w.weather] ||= []).push(w.moths); } }
    return Object.keys(mean).map(k => `${k} ${(mean[k].reduce((a, b) => a + b) / mean[k].length).toFixed(1)}`).join(', ');
  });
  await check('no two rains are alike', () => {
    const at0 = L.layout(1280, 800, P.LAMPS.single), sig = {};
    for (const k of Object.keys(F.KINDS.rain)) { const f = F.createFall(rng.makeRandom(3)); f.set('rain', k, at0); for (let i = 0; i < 240; i++) f.advance(1 / 60); const m = (g) => f.drops.reduce((s, d) => s + g(d), 0) / f.drops.length; sig[k] = [Math.log(f.drops.length), Math.log(m(d => d.len)), Math.log(m(d => d.v)), Math.abs(f.slant) * 2, f.how.veil ? 1 : 0, Math.log(f.how.wide[1]), f.how.dash ? 1 : 0, f.how.dark ? 1 : 0, 4 * (f.how.lie || 0)]; }
    let least = 9, who; const ks = Object.keys(sig); for (const a of ks) for (const b of ks) if (a < b) { const d = Math.hypot(...sig[a].map((v, i) => v - sig[b][i])); if (d < least) { least = d; who = `${a} and ${b}`; } } assert(least > 0.45, `${who}: ${least}`); return `closest are ${who}`;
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
  await check('haze thickens: clear, rain, snow, then mist', () => { const h = (k) => L.hazeLight(at, L.AIR[k], at.lights[0].x + 0.2, at.lights[0].y); assert(h('rain') > 1.5 * h('clear') && h('snow') > 1.2 * h('rain') && h('mist') > 1.2 * h('snow')); });
  await check('a lamp under its own light casts no post shadow; a side lantern does', () => {
    const line = (A, x) => L.groundLight({ ...A, lamp: { ...A.lamp, bars: [] } }, x, A.fy), dip = (A, x) => line(A, x) / L.groundLight({ ...A, lamp: { ...A.lamp, bars: [] } }, x, A.fy + 0.05);
    const alone = { ...tw, lights: [tw.lights[0]] }; assert(dip(alone, tw.fx + 0.2) < 0.6, 'no shadow beyond the post'); assert(dip(alone, tw.lights[0].x - 0.3) > 0.9, 'a shadow on the lit side'); assert(dip(at, at.fx + 0.3) > 0.9, 'the single lamp throws its own shadow');
  });
  await check('snow scatters: its pool is wider and has no hard spokes', () => { const f = (s, x) => L.groundLight(at, at.fx + x, at.fy + 0.02, s) / L.groundLight(at, at.fx + 0.25, at.fy + 0.02, s); assert(f(0.8, 0.8) > 1.3 * f(0, 0.8)); });

  await check('it falls everywhere, lit or not', () => {
    for (const kind of Object.keys(F.KINDS)) for (const how of Object.keys(F.KINDS[kind])) { const f = F.createFall(rng.makeRandom(3)); f.set(kind, how, at); for (let i = 0; i < 600; i++) f.advance(1 / 60); const q = [0, 0, 0, 0]; for (const d of f.drops) q[Math.max(0, Math.min(3, Math.floor(d.x / 320)))]++; const n = f.drops.length, slack = 0.1 + 0.9 / Math.sqrt(n); assert(n > 50, `${how}: ${n}`); q.forEach(c => assert(Math.abs(c / n - 0.25) < slack, `${how}: ${q}`)); }
    const f = F.createFall(rng.makeRandom(3)); f.set('clear', null, at); assert.strictEqual(f.drops.length, 0);
  });

  const reach = L.AIR.clear.reach, fly = (secs, level, seed = 8, A = at) => { const m = Q.createMoths(rng.makeRandom(seed)); m.set(8, A, reach); for (let i = 0; i < 900; i++) m.advance(1 / 60, A, 1); const seen = []; for (let i = 0; i < secs * 60; i++) { m.advance(1 / 60, A, level); if (i % 3 === 0) seen.push(m.list.map(k => [Math.min(...A.lights.map(l => Math.hypot(k.x - l.x, k.y - l.y))), Math.hypot(k.vx, k.vy)])); } return { m, seen }; };
  await check('moths fly in from beyond the light', () => { for (const A of [at, tw]) { const m = Q.createMoths(rng.makeRandom(2)); m.set(9, A, 0.5); for (const k of m.list) assert(k.born >= 0.5, `born at ${k.born}`); } });
  await check('they keep to the lamp, come off the glass, and never land', () => {
    for (const A of [at, tw]) { const { m, seen } = fly(60, 1, 8, A), d = seen.flat().map(s => s[0]).sort((a, b) => a - b); assert(d[0] >= 0.0339, `inside the glass at ${d[0]}`); assert(d[d.length >> 1] < 0.25, `median distance ${d[d.length >> 1]}`); assert(m.bumps > 5, `${m.bumps} bumps`); assert(m.breaks > 5, `${m.breaks} breaks`);
      for (let k = 0; k < 8; k++) { let still = 0; for (const s of seen) { still = s[k][1] < 0.02 ? still + 1 : 0; assert(still < 10, 'one sat still for half a second'); } } }
  });
  await check('with the lamp out they scatter', () => { const { seen } = fly(4, 0); const end = seen[seen.length - 1].map(s => s[0]).sort((a, b) => a - b); assert(end[0] > 0.45, `nearest ${end[0]}`); });
  await check('no two moths behave alike', () => { const m = Q.createMoths(rng.makeRandom(5)); m.set(9, at, reach); for (const t of ['speed', 'pull', 'orbit', 'erratic', 'patience']) assert.strictEqual(new Set(m.list.map(k => k.traits[t])).size, 9, t); });

  const src = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8').replace(/(^|[^:])\/\/[^\n]*/g, '$1')]));
  await check('one accent, no storm, no wheel', () => {
    for (const [f, s] of Object.entries(src)) { const hex = (s.match(/#[0-9a-f]{3,8}\b/gi) || []).filter(h => !/^#(000|fff)$/i.test(h)); assert.deepStrictEqual(hex, [], `${f} names a colour of its own`); assert(!/koi-storm|koi-wind/.test(s), `${f} imports the storm`); if (f !== 'lamp-kit.js') assert(!/255, 190, 104/.test(s), `${f} has its own lamplight`); assert(!/\bwheel\s*\(/.test(s), `${f} reads the wheel`); }
  });
}

const MUTANTS = [
  { id: 'rain-on-dry-ground', file: 'lamp-world.js', from: "rain: 'wet brick", to: "rain: 'wet dry brick", breaks: ['every reroll is a legal combination'] },
  { id: 'the-weather-may-repeat', file: 'lamp-world.js', from: '!last || k !== last.weather', to: 'true', breaks: ['a reroll always changes the weather, the place, the sky and the lamp'] },
  { id: 'it-can-open-by-day', file: 'lamp-world.js', from: "if (!last) keep('time', 'night');", to: '', breaks: ['the page opens at night with the lamp lit'] },
  { id: 'moths-over-snow', file: 'lamp-world.js', from: "w.time === 'day' || w.ground === 'snow'", to: "w.time === 'day'", breaks: ['no moths in rain, in snow, over snow or by day'] },
  { id: 'moths-in-the-rain', file: 'lamp-world.js', from: 'rain: [0, 0]', to: 'rain: [2, 3]', breaks: ['no moths in rain, in snow, over snow or by day'] },
  { id: 'rain-from-the-milky-way', file: 'lamp-sky.js', from: "land: [9, 12, 22], under: OPEN,", to: "land: [9, 12, 22], under: ANY,", breaks: ['every reroll is a legal combination'] },
  { id: 'a-sun-shower-at-night', file: 'lamp-fall.js', from: "bright: true, on: 'sunlit',", to: 'bright: true,', breaks: ['every reroll is a legal combination'] },
  { id: 'ink-rain-on-a-dark-sky', file: 'lamp-fall.js', from: "on: 'pale'", to: "on: 'block'", breaks: ['the printed rains fall only from printed skies'] },
  { id: 'woodblock-snow-from-any-sky', file: 'lamp-fall.js', from: "flat: true, on: 'block'", to: 'flat: true', breaks: ['the printed rains fall only from printed skies'] },
  { id: 'the-dealer-forgets', file: 'lamp-world.js', from: 'used[field + k] = n; return k;', to: 'return k;', breaks: ['the rains go round before one comes back'] },
  { id: 'two-rains-the-same', file: 'lamp-fall.js', from: "per: 420, fall: [1.5, 2.2], len: [0.03, 0.085], wide: [0.7, 1.5], slant: 0.62, gust: 0.3", to: "per: 600, fall: [1.25, 2.0], len: [0.018, 0.068], wide: [0.75, 1.6], slant: 0.13, gust: 0.02", breaks: ['no two rains are alike'] },
  { id: 'any-three-clicks', file: 'lamp-world.js', from: 'wall - at <= GAP_S ? n + 1 : 1', to: 'n + 1', breaks: ['three rapid clicks reroll; one, two or slow ones do not'] },
  { id: 'the-swap-is-early', file: 'lamp-world.js', from: "s.phase = 'close'; s.t = 0; s.level = 0; }", to: "s.phase = 'close'; s.t = 0; s.level = 0.2; }", breaks: ['the world changes once, and only in full dark'] },
  { id: 'a-strobe', file: 'lamp-world.js', from: '[0.14, 0.42], [0.34, 0.86], [0.62, 0.18], [0.80, 0.42], [1.15, 0]]', to: '[0.1, 0.2], [0.2, 0.9], [0.3, 0.2], [0.4, 0.9], [0.5, 0.2], [0.6, 0.9], [0.7, 0]]', breaks: ['the flicker stays under three flashes a second'] },
  { id: 'reduced-motion-flickers', file: 'lamp-world.js', from: 'calm ? FADE_OUT : OUT', to: 'OUT', breaks: ['reduced motion fades and never flickers'] },
  { id: 'light-without-end', file: 'lamp-light.js', from: 'if (d >= air.reach) continue;', to: '', more: ['(1 - smooth(air.reach * 0.35, air.reach, d))', '(1 - 0.98 * smooth(air.reach * 0.35, air.reach, d))'], breaks: ["past the lamp's reach a mark receives exactly nothing"] },
  { id: 'no-post-shadow', file: 'lamp-light.js', from: 'if (away > 0.02 && r > away)', to: 'if (false)', breaks: ['a lamp under its own light casts no post shadow; a side lantern does'] },
  { id: 'the-glass-is-open', file: 'lamp-moths.js', from: 'if (e < BODY)', to: 'if (false)', breaks: ['they keep to the lamp, come off the glass, and never land'] },
  { id: 'moths-ignore-the-dark', file: 'lamp-moths.js', from: 'if (level < 0.12)', to: 'if (false)', breaks: ['with the lamp out they scatter'] },
  { id: 'moths-start-in-the-light', file: 'lamp-moths.js', from: 'reach * rand.range(1.02, 1.3)', to: 'reach * rand.range(0.1, 1.3)', breaks: ['moths fly in from beyond the light'] },
  { id: 'it-falls-only-near-the-lamp', file: 'lamp-fall.js', from: 'd.x = rand.unit() * (F.W + 2 * e) - e;', to: 'd.x = F.at.x + (rand.unit() - 0.5) * F.W * 0.5;', breaks: ['it falls everywhere, lit or not'] },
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
    await S(() => window.__scene.scenePump(6)); const c = await state(); assert.strictEqual(c.rerolls, 1); assert.strictEqual(c.phase, 'still'); assert.notStrictEqual(c.world.weather, a.world.weather); assert.notStrictEqual(c.world.place, a.world.place);
    assert.strictEqual(await S(() => String(getSelection())), ''); return `${a.world.weather} to ${c.world.weather}`;
  });
  await check('clicking during the change does not queue another', async () => { await page.mouse.click(700, 400, { clickCount: 3 }); await page.mouse.click(700, 400, { clickCount: 3 }); await S(() => window.__scene.scenePump(12)); assert.strictEqual((await state()).rerolls, 2); });
  await check('at night, rain past the light is not drawn; near it, it is', async () => {
    await settle({ time: 'night', sky: 'ink', place: 'open', weather: 'rain', kind: 'steady', ground: 'wet', lamp: 'single', moths: 0, seed: 3 });
    const grab = () => S(() => { window.__scene.pause(true); window.__scene.step(); const c = document.querySelector('.scene-canvas'), g = c.getContext('2d'), k = c.width / 1280, cut = (x, y, w, h) => Array.from(g.getImageData(x * k, y * k, w * k, h * k).data); const s = window.__scene.sceneState(), l = s.lamp.lights[0]; return { far: cut(l.x + s.reach + 30, 80, 1280 - l.x - s.reach - 32, 500), near: cut(l.x + 60, l.y - 100, 120, 200), drops: s.drops }; });
    const a = await grab(); await S(() => window.__scene.scenePump(0.5)); const c = await grab();
    const moved = (p, q) => p.filter((v, i) => v !== q[i]).length; assert(a.drops > 500); assert.strictEqual(moved(a.far, c.far), 0, 'pixels moved in the dark'); assert(moved(a.near, c.near) > 2000, 'no rain near the lamp'); return `0 of ${a.far.length / 4} dark pixels moved, ${Math.round(moved(a.near, c.near) / 3)} lit ones did`;
  });
  await check('a resize keeps the world', async () => { assert(await settle({ time: 'dusk', sky: 'blue', place: 'roofs', weather: 'mist', ground: 'brick', lamp: 'twin', moths: 7, seed: 3 })); const a = await state(); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400); const c = await state(); assert.deepStrictEqual(c.world, a.world); assert(c.lamp.lights.every(l => l.x > 20 && l.x < 370), 'a lantern left the frame'); await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(300); });
  await check('a rainy world has no moths, even when asked for some', async () => { assert(await settle({ time: 'dusk', sky: 'blue', place: 'roofs', weather: 'rain', kind: 'fat', ground: 'water', lamp: 'twin', moths: 6 })); assert.strictEqual((await state()).moths.length, 0); });
  // every sky, every place on every ground, every kind of fall: each painted and played
  await check('every sky, place, ground and fall paints, moves and is not dear', async () => {
    const world = await load(SCENE), K = Object.keys, all = [];
    for (const [weather, gs] of Object.entries(OK)) for (const kind of world.fall.KINDS[weather] ? K(world.fall.KINDS[weather]) : [null]) for (const sky of K(world.sky.SKIES)) for (const place of K(world.places.PLACES)) for (const ground of gs.split(' ')) { const w = { weather, kind, sky, place, ground, time: world.sky.SKIES[sky].time, moths: 3, seed: 5 }; if (world.world.allowed(w)) all.push(w); }
    const want = new Set(), tags = (w) => ['k' + w.kind + w.weather, 's' + w.sky, 'p' + w.place + '/' + w.ground], pick = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    all.map(w => [rnd(), w]).sort((a, b) => a[0] - b[0]).forEach(([, w]) => { if (tags(w).some(t => !want.has(t))) { tags(w).forEach(t => want.add(t)); pick.push({ ...w, lamp: pick.length % 2 ? 'single' : 'twin' }); } });
    const got = await S((list) => list.map((w) => {
      const Q = window.__scene; Q.pause(true); const a = performance.now(); if (!Q.sceneQuery('setWorld', w)) return { w, refused: true }; const paint = performance.now() - a;
      const c = document.querySelector('.scene-canvas'), g = c.getContext('2d'), look = () => { Q.step(); return g.getImageData(0, 0, c.width, c.height).data; };
      const p = look(), t = []; for (let i = 0; i < 6; i++) { const b = performance.now(); Q.scenePump(0.1); Q.step(); g.getImageData(0, 0, 1, 1); t.push(performance.now() - b); } const q = look();
      let sum = 0, moved = 0; for (let i = 0; i < p.length; i += 44) { sum += p[i] + p[i + 1] + p[i + 2]; if (p[i] !== q[i]) moved++; }
      return { w, paint, frame: t.sort((x, y) => x - y)[3], mean: sum / (p.length / 44) / 3, moved };
    }), pick);
    const say = (r) => K(r.w).filter(k => /weather|kind|sky|place|ground/.test(k)).map(k => r.w[k]).join(' ');
    for (const r of got) { assert(!r.refused, 'refused ' + say(r)); assert(r.mean > 6 && r.mean < 245, `${say(r)} is a blank frame (${r.mean})`); assert(r.moved > 0, `${say(r)}: nothing moves`); }
    const slow = [...got].sort((a, b) => b.frame - a.frame)[0], long = [...got].sort((a, b) => b.paint - a.paint)[0]; await S(() => window.__scene.pause(false));
    assert(slow.frame < 150, `${say(slow)}: ${slow.frame} ms a frame`); assert(long.paint < 1500, `${say(long)}: ${long.paint} ms to paint`);
    return `${got.length} worlds; slowest frames ${[...got].sort((a, b) => b.frame - a.frame).slice(0, 6).map(r => r.frame.toFixed(0) + ' ' + say(r)).join('; ')}; middle ${got.map(r => r.frame).sort((a, b) => a - b)[got.length >> 1].toFixed(1)} ms, longest paint ${Math.round(long.paint)} ms (${say(long)})`;
  });
  await check('every place paints on a phone and on a very wide screen', async () => {
    const world = await load(SCENE), K = Object.keys, list = []; for (const place of K(world.places.PLACES)) for (const seed of [1, 2, 3]) { const w = K(world.sky.SKIES).flatMap(sky => ['wet', 'grass', 'snow'].map(ground => ({ weather: 'clear', kind: null, sky, place, ground, time: world.sky.SKIES[sky].time, moths: 0, lamp: 'twin', seed }))).filter(world.world.allowed); list.push(w[seed * 5 % w.length]); }
    for (const v of [{ width: 390, height: 844 }, { width: 1720, height: 640 }]) {
      await page.setViewportSize(v); await page.waitForTimeout(200);
      const no = await Promise.race([S((l) => l.filter((w) => { window.__scene.pause(true); if (!window.__scene.sceneQuery('setWorld', w)) return true; window.__scene.scenePump(0.2); window.__scene.step(); return false; }), list), new Promise((_, f) => setTimeout(() => f(new Error(`it hung at ${v.width} by ${v.height}`)), 60000))]);
      assert.deepStrictEqual(no, []);
    }
    await page.setViewportSize({ width: 1280, height: 800 }); await S(() => window.__scene.pause(false)); return `${list.length} at each size`;
  });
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
