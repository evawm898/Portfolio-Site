#!/usr/bin/env node
/* verify-sim-page.mjs — opens /draper-sim in headless Chromium and uses it the way a hand would.

     NODE_PATH=/opt/node22/lib/node_modules node tools/draper/verify-sim-page.mjs
     … --only demo,cards         some of the visits
     … --negative-control        (or --mutant a,b for some) serves broken copies of the page's files and requires the visit that owns each to notice

   Chromium runs WebGPU here on a software adapter: right for checking answers, no guide to speed. The visits run a few at a
   time:
     demo     WebGPU's answers match JavaScript's; the knit stretches and the woven holds, in the numbers and in the
              colours; all three colourings and both solvers work
     light    on WebGPU, at the fewest iterations the page uses, silk satin sewn to chiffon comes to rest on the cylinder
              instead of creeping off it
     calm     cloth that hardly moves gets more iterations, to let it come to rest
     folds    a circle and a flounce, stiff and as light as chiffon, fold without passing through themselves, and with
              self-collision switched off the page says where they do
     meshes   the soft knit drapes to its card at all three meshes, from stored results
     cards    a wrong card is refused by name; a new one tunes itself for the mesh in use, and again when that changes; the
              cloth gets the result; it is all still there after a reload, goes out to a file and comes back in; and
              nothing of it is in any request the browser makes, nor could the page have sent one
     watch    a tuning can be started by hand and watched, stopped, and run to its end
     nokeep   a browser that keeps nothing says so, and cards work until the page is closed
     bench    pressed at once, the benchmark waits for the WebGPU check and times both solvers; its report has every row it
              showed and can be copied
     nogpu    a browser without WebGPU says so and runs on JavaScript; the weight and the other seam work; nothing
              overflows sideways at any width a folding phone has, and the canvas stays sharp
     gpudies  WebGPU that passes the check and then fails on the real cloth is dropped for JavaScript
     nogl     a browser without WebGL says so and still gives the numbers
   The solver itself has its own check, verify-sim.mjs. */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url), HOME = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = (() => { for (const name of ['playwright', 'playwright-core']) try { return require(name); } catch { /* the next one */ } throw new Error('Playwright is not on the path: set NODE_PATH to where it is installed'); })();
const TYPES = { js: 'text/javascript', html: 'text/html', css: 'text/css', json: 'application/json', svg: 'image/svg+xml' };
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', ...GL];
const args = process.argv, arg = (k) => { const i = args.indexOf(k); return i > 0 ? args[i + 1].split(',') : null; };

const CHECKED = () => /agrees|not used/.test(document.getElementById('solverNote').textContent);      // WebGPU against JavaScript
const VISITS = {
  demo: { flags: GPU, size: [1280, 800], async go(p, ok, until) {
    await until(CHECKED);
    const note = await p.textContent('#solverNote'), apart = +(note.match(/to ([\d.]+) %/) ?? [])[1]; ok(apart < 2, `WebGPU: “${note}”`);
    ok(!(await p.isVisible('#copy')) && !(await p.isVisible('#report')), 'no report offered before there is one');
    ok(await p.evaluate(() => draper.state.self && draper.sim.kind === 'cpu'), 'it starts on JavaScript, with self-collision on'); await p.click('[data-solver="gpu"]'); await until(() => /WebGPU/.test(document.getElementById('status').textContent)); ok((await p.getAttribute('[data-self="off"]', 'aria-pressed')) === 'true', 'choosing WebGPU says that self-collision is off');
    const read = () => p.evaluate(() => draper.demo.read(draper.sim.x)), rest = () => until(() => draper.still && document.getElementById('reading').textContent !== ''), shade = () => p.evaluate(() => { const c = draper.view.cloth.geometry.attributes.color.array, from = draper.demo.cloth.start[1], m = (a, b) => { let s = 0; for (let v = a; v < b; v++) s += c[3 * v + 1]; return s / (b - a); }; return [m(0, from), m(from, c.length / 3)]; });
    await rest(); const [w, k] = await read(); ok(k.strain_pct > 10 * w.strain_pct && Math.abs(w.longer_pct) < 2, `on WebGPU the knit stretches ${k.strain_pct.toFixed(2)} %, the woven ${w.strain_pct.toFixed(3)} %`);
    let [dark, light] = await shade(); ok(light > 3 * dark, `the knit is drawn lighter than the woven on the stretch scale (${light.toFixed(2)} against ${dark.toFixed(2)})`);
    ok((await p.textContent('#n0')) === 'Stiff woven' && (await p.textContent('#n1')) === 'Soft knit', 'the table is headed with the two fabrics'); ok(/%$/.test(await p.textContent('#scaleTop')) && (await p.textContent('#s1')) === `${k.strain_pct.toFixed(1)} %`, `the table shows what the solver has: ${await p.textContent('#s0')} and ${await p.textContent('#s1')}`);
    await p.click('[data-map="load"]'); ok(/N\/m$/.test(await p.textContent('#scaleTop')), `the load scale is in N/m, up to ${await p.textContent('#scaleTop')}`); [dark, light] = await shade(); ok(Math.abs(light / dark - 1) < 0.6, 'end to end, both sides are about as light on the load scale');
    await p.click('[data-map="cloth"]'); ok(await p.evaluate(() => getComputedStyle(document.getElementById('scale')).visibility === 'hidden'), 'no scale when the cloth is shown plain'); await p.click('[data-map="strain"]');
    await p.click('[data-solver="cpu"]'); await until(() => /JavaScript/.test(document.getElementById('status').textContent)); await rest(); const [cw, ck] = await read(); ok(Math.abs(ck.strain_pct / k.strain_pct - 1) < 0.05 && Math.abs(cw.load_N_per_m / w.load_N_per_m - 1) < 0.05, `on JavaScript the same: ${ck.strain_pct.toFixed(2)} % and ${cw.strain_pct.toFixed(3)} %`);
  } },
  /* a software adapter is slow enough that the page is down to its fewest iterations after a second. Without the threads solved the
     cloth goes round the cylinder and off */
  light: { flags: GPU, size: [466, 678], async go(p, ok, until) {
    await until(CHECKED); await p.click('[data-mesh="0.015"]'); await p.selectOption('#first', 'ex-2'); await p.selectOption('#second', 'ex-3'); await p.$eval('#hem', (e) => { e.value = '0'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await p.click('[data-solver="gpu"]'); await until(() => draper.sim?.kind === 'gpu' && draper.demo.cloth.pieces[1].material.gsm === 50 && (draper.still || draper.sim.time > 8), 100000);
    const r = await p.evaluate(async () => { const { PACE } = await import('/draper/sim/pace.js'), { sim } = draper; return { fewest: sim.iterations === PACE.least, iterations: sim.iterations, still: draper.still, seconds: sim.time, slid: 1000 * Math.abs(draper.demo.slid(sim.x)) }; });
    ok(r.fewest && r.still && r.slid < 25, `silk satin sewn to chiffon, ${r.iterations} iterations: ${r.still ? `at rest after ${r.seconds.toFixed(1)} s` : `still moving after ${r.seconds.toFixed(1)} s`}, the seam ${r.slid.toFixed(1)} mm from the top of the cylinder (bar 25)`);
  } },
  /* the page's clock is made up here: a frame takes 4 ms and 0.4 more for each iteration, whatever machine this is */
  calm: { flags: GL, size: [466, 678], async go(p, ok, until) {
    await until(() => draper.sim); await p.evaluate(() => { let clock = 0; performance.now = () => clock; window.seen = []; const kind = Object.getPrototypeOf(draper.sim), { step } = kind; kind.step = function (...a) { clock += 4 + 0.4 * this.iterations; step.apply(this, a); if (this.c.n < 800) window.seen.push([this.speed(), this.iterations]); }; });
    await p.click('[data-mesh="0.02"]'); await until(() => draper.sim?.c.n < 800 && draper.still); const seen = await p.evaluate(() => window.seen), falling = seen.filter(([v]) => v > 0.3).map(([, k]) => k), most = Math.max(...falling), last = seen[seen.length - 1][1];
    ok(falling.length > 20 && most <= 24 && last >= 28, `${most} iterations at most while the cloth falls, ${last} once it hardly moves (bars 24 and 28)`);
  } },
  folds: { flags: GL, size: [466, 678], async go(p, ok, until) {
    const note = () => p.textContent('#crossNote'), drop = async (...clicks) => { for (const c of clicks) await p.click(c); await until(() => draper.sim && draper.judge.now !== null); }, after = (frames) => p.waitForFunction((n) => draper.sim && draper.sim.time > n / 60 && draper.judge.now !== null, frames, { timeout: 90000, polling: 150 }), most = () => p.evaluate(() => draper.judge.most);
    for (const [scene, fabric, name, frames] of [['circle', 'ex-0', 'Stiff woven', 100], ['flounce', 'ex-3', 'Chiffon', 90]]) { await p.click(`[data-scene="${scene}"]`); await p.selectOption('#fabric', fabric); await drop(); await after(frames); const [cloth, most0] = await p.evaluate(() => [draper.demo.cloth.pieces[0].material.gsm, draper.judge.most]); ok(most0 === 0 && /^No part/.test(await note()) && cloth === (fabric === 'ex-0' ? 270 : 50) && (await p.textContent('#fitNote')).startsWith(name), `${scene}, ${name.toLowerCase()}: “${await note()}”`); }
    ok(!(await p.isVisible('#hem')) && !(await p.isVisible('#first')) && (await p.isVisible('#fabric')), 'only what belongs to the scene is on the page');
    await drop('[data-self="off"]'); await after(60); const off = await note(); ok((await most()) > 300 && /^!/.test(off), `self-collision off: “${off}”`);
    const [says, counted, marks] = await p.evaluate(async () => { const { surfaceOf, crossings } = await import('/draper/sim/crossings.js'), s = surfaceOf(draper.demo.cloth); let x = null; const ask = draper.judge.worker.onmessage; let left = draper.judge.busy ? 2 : 1; draper.judge.busy = false; await new Promise((yes) => { draper.judge.worker.onmessage = (e) => { ask(e); if (--left === 0) yes(); }; x = Float64Array.from(draper.sim.x); draper.judge.ask(x); }); return [draper.judge.now, crossings(s, x), draper.view.marks?.geometry.attributes.position.count ?? 0]; }); ok(says === counted && marks > 0, `the count is right: ${says}, and ${counted} when asked again; ${marks} marked on the cloth`);
    await drop('[data-self="on"]'); await after(45); ok((await most()) === 0, `on again, from the top: “${await note()}”`);
  } },
  meshes: { flags: GL, size: [626, 890], async go(p, ok, until) {
    await p.click('[data-scene="circle"]'); await p.selectOption('#fabric', 'ex-1');
    for (const mm of [10, 15, 20]) { await p.click(`[data-mesh="${mm / 1000}"]`); await until((h) => draper.sim && draper.sim.time > 0.2 && draper.demo.cloth.pieces[0].mesh.h === h, 60000, mm / 1000); const says = await p.textContent('#fitNote'), reads = +(says.match(/^Soft knit drapes to ([\d.]+) % on this mesh\. Its card says 28\.$/) ?? [])[1]; ok(Math.abs(reads - 28) <= 2, `${mm} mm, ${await p.evaluate(() => draper.sim.c.n)} points: “${says}”`); }
  } },
  cards: { flags: GL, size: [466, 678], async go(p, ok, until, ctx, asked) {
    const NAME = 'Marker crepe 7391', card = { format: 'em-fabric-card', version: 1, name: NAME, kind: 'woven', weight_gsm: 123.4, stretch: { load_N_per_m: 98.1, warp_pct: 3.21, weft_pct: 6.54 }, recovery_pct: 90, bending_length_cm: { warp: 1.67, weft: 1.43 }, drape: { coefficient_pct: 36 }, friction: 0.3 }, fit = () => p.textContent('#fitNote'), cal = () => p.textContent('#calNote'), options = () => p.$$eval('#card option', (o) => o.map((x) => x.textContent));
    await p.click('[data-scene="circle"]'); await p.click('[data-mesh="0.02"]'); await p.selectOption('#card', 'new'); await p.fill('#own', '{"format":"em-fabric-card","version":1,"name":"half a card"}'); await p.click('#save'); const no = await cal(); ok(/^!/.test(no) && /weight_gsm/.test(no) && /drape\.coefficient_pct/.test(no) && (await options()).length === 7, `half a card: “${no.slice(0, 90)}…”`);
    await p.fill('#own', JSON.stringify(card)); await p.click('#save'); await until((n) => document.getElementById('fitNote').textContent.startsWith(`Tuning ${n} for a 20 mm mesh`), 20000, NAME); ok(true, `saved, and draped at once: “${await fit()}”`);
    const settled = async (mm) => { await until(() => /drapes to|does not/.test(document.getElementById('fitNote').textContent), 120000); await until(() => draper.sim && draper.sim.time > 0.1); const says = await fit(), reads = +(says.match(/drapes to ([\d.]+) %/) ?? [])[1], same = await p.evaluate(() => { const c = draper.demo.cloth.pieces[0], r = draper.fitter.known(draper.library.cards[0].card, draper.state.h); return c.mesh.h === draper.state.h && c.material.twist === r.material.twist && c.material.kWarp === r.material.kWarp; }); ok(says.startsWith(NAME) && Math.abs(reads - 36) <= 2 && same, `tuned for ${mm} mm without being asked, and the cloth has the result: “${says}”`); };
    await settled(20); await p.click('[data-mesh="0.015"]'); await until(() => /close to it/.test(document.getElementById('fitNote').textContent), 20000); await settled(15); ok((await p.$$('#calTable tbody tr')).length === 7 && /^Tuned for a 15 mm mesh, on this device/.test(await cal()), `the card has its seven numbers beside it: “${await cal()}”`);
    await p.reload(); await until(() => window.draper && draper.sim); ok((await options()).includes(NAME) && (await p.evaluate(() => draper.library.lasting && draper.library.tuned.size)) === 2, 'after a reload the card is there, and both tunings'); await p.selectOption('#card', { label: NAME }); await p.click('[data-mesh="0.02"]'); ok(/^Tuned for a 20 mm mesh, on this device/.test(await cal()) && JSON.parse(await p.inputValue('#own')).weight_gsm === 123.4, `opened again: “${await cal()}”`);
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('#export')]), path = await file.path(), out = JSON.parse(readFileSync(path, 'utf8')); ok(file.suggestedFilename() === 'fabric-cards.json' && file.url().startsWith('blob:') && JSON.stringify(out.cards) === JSON.stringify([card]), 'Export hands over a file with the card in it, made on the page');
    await p.click('#remove'); await until((n) => ![...document.querySelectorAll('#card option')].some((o) => o.textContent === n), 10000, NAME); ok(await p.isDisabled('#export'), 'Remove takes it away'); const left = await p.evaluate(() => new Promise((yes, no) => { const r = indexedDB.open('draper-sim'); r.onerror = no; r.onsuccess = () => { const all = [], t = r.result.transaction(['cards', 'tuned']); for (const s of ['cards', 'tuned']) t.objectStore(s).getAll().onsuccess = (e) => all.push(...e.target.result); t.oncomplete = () => { r.result.close(); yes(JSON.stringify([all, { ...localStorage }, { ...sessionStorage }])); }; }; })); ok(!/7391|123\.4/.test(left), 'and nothing of it is left on the device, nor what was tuned for it'); await p.setInputFiles('#file', path); await until((n) => [...document.querySelectorAll('#card option')].some((o) => o.textContent === n), 10000, NAME); ok(/^1 card added/.test(await p.textContent('#keepNote')), `Import brings it back: “${(await p.textContent('#keepNote')).slice(0, 60)}…”`);
    await p.setInputFiles('#file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([card, { ...card, name: 'Broken', friction: 9 }])) }); await until(() => /^!/.test(document.getElementById('keepNote').textContent), 10000); ok(/card 2, “Broken”: friction/.test(await p.textContent('#keepNote')) && (await options()).length === 8, `a file with a wrong card in it: “${await p.textContent('#keepNote')}”`);
    // and none of it went anywhere
    const told = asked.slice(), secret = [NAME, encodeURIComponent(NAME), '7391', '123.4', '3.21', '6.54', '1.67', '1.43'], leaks = told.filter((r) => secret.some((w) => `${r.url} ${r.body}`.includes(w)) && !r.url.startsWith('blob:')), odd = told.filter((r) => r.method !== 'GET' || r.body || !/^(http:\/\/localhost:\d+\/[\w\-./]*(\?v=\d+)?|https:\/\/fonts\.(googleapis|gstatic)\.com\/.*|(blob|data):.*)$/.test(r.url)); ok(told.length > 40 && !leaks.length && !odd.length, `${told.length} requests in all, every one for a file of the site or a font, none with anything of the card in it${leaks.length + odd.length ? `, but ${[...leaks, ...odd].slice(0, 2).map((r) => `${r.method} ${r.url.slice(0, 90)}`).join(', ')}` : ''}`);
    const tries = await p.evaluate(async () => { const tell = (f) => f().then(() => 'went', () => 'refused'), picture = (src) => new Promise((yes, no) => { const i = new Image(); i.onload = yes; i.onerror = no; i.src = src; }); return [await tell(() => fetch('/robots.txt?card')), await tell(() => fetch('https://example.com/?card', { mode: 'no-cors' })), navigator.sendBeacon('/beacon?card', 'x') ? 'accepted' : 'refused', await tell(() => picture('https://example.com/x.png?card'))]; }); await p.waitForTimeout(300); const went = asked.slice(told.length).filter((r) => /card/.test(r.url) && r.reached); ok(tries[0] === 'refused' && tries[1] === 'refused' && tries[3] === 'refused' && !went.length, `if the page tried: fetch ${tries[0]}, abroad ${tries[1]}, beacon ${tries[2]}, picture ${tries[3]}; ${went.length} of them reached a server`);
  }, forgive: /Content Security Policy|violates the following/ },
  watch: { flags: GL, size: [626, 890], async go(p, ok, until) {
    await p.click('[data-mesh="0.02"]'); await p.selectOption('#card', 'ex-1'); await p.click('#calibrate'); await until(() => /^Trial/.test(document.getElementById('calNote').textContent)); ok(/^(Strip|Bending|Drape)/.test(await p.textContent('#status')) && (await p.textContent('#calibrate')) === 'Stop', `the test being run is shown: “${await p.textContent('#status')}”`); await p.click('#calibrate'); ok(/Stopped/.test(await p.textContent('#calNote')), 'a tuning can be stopped'); await until(() => draper.demo && draper.sim && draper.state.mode === 'demo');
    await p.click('#calibrate'); await until(() => /^(!|Tuned after)/.test(document.getElementById('calNote').textContent), 120000); const says = await p.textContent('#calNote'), [was, now] = await p.evaluate(async () => { const { CALIBRATED } = await import('/draper/sim/calibrated.js'); return [CALIBRATED.find((r) => r.name === 'Soft knit' && r.h === 0.02).material, [...draper.library.tuned.values()][0]?.material]; });
    ok(/^Tuned after \d+ trials/.test(says) && now && Math.abs(now.kWarp / was.kWarp - 1) < 0.01 && Math.abs(now.twist - was.twist) < 0.05, `“${says}” The same as the stored one: ${now?.kWarp.toFixed(1)} N/m along the warp, twist ${now?.twist.toFixed(3)}`); ok((await p.$$('#calTable tbody tr')).length === 7, 'seven numbers against the card'); await until(() => draper.state.mode === 'demo' && draper.sim);
  } },
  nokeep: { flags: GL, size: [466, 678], before: () => { Object.defineProperty(window, 'indexedDB', { get() { throw new Error('not here'); } }); }, async go(p, ok, until) {
    ok(/^! This browser keeps nothing/.test(await p.textContent('#keepNote')), `“${await p.textContent('#keepNote')}”`); await p.selectOption('#card', 'new'); await p.click('#save'); await until(() => [...document.querySelectorAll('#first option')].some((o) => o.textContent === 'My fabric')); ok((await p.inputValue('#first')).startsWith('own-') && !(await p.isDisabled('#export')), 'a card can still be added, used and exported');
  } },
  bench: { flags: GPU, size: [466, 678], async go(p, ok, until, ctx) {
    ok(await p.evaluate(() => draper.state.gpu === null), 'pressed before the WebGPU check is through'); await p.click('#bench'); await until(() => !document.getElementById('report').hidden, 110000);
    const report = await p.inputValue('#report'), rows = await p.$$eval('#benchRows tr', (r) => r.map((t) => [...t.children].map((c) => c.textContent))); ok(['WebGPU', 'JavaScript', 'JS+self'].every((k) => rows.some((r) => r[3] === k)) && rows.some((r) => r[0] === 'flounce'), `${rows.length} rows: both solvers, self-collision, and the flounce`);
    const lines = report.split('\n'), table = lines.slice(lines.findIndex((l) => /edge mm +points/.test(l)) + 1).map((l) => l.trim().split(/ +/)), same = (r, t) => t && t[0] === r[0] && `${t[1]} mm` === r[1] && t[2] === r[2].replace(/,/g, '') && t[4] === r[3] && t[5] === String(parseFloat(r[4]).toFixed(1));
    ok(table.length === rows.length && rows.every((r, i) => same(r, table[i])), `the report repeats the table line for line (${table.length} of ${rows.length})`); ok(report.includes('1 m²') && /WebGPU .*agrees/.test(report), 'and says what was run and that WebGPU was checked'); ok(rows.every((r) => +r[6] > 0 && parseFloat(r[4]) > 0), `largest cloth run: ${Math.max(...rows.map((r) => +r[2].replace(/,/g, '')))} points`);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); await p.click('#copy'); ok((await p.evaluate(() => navigator.clipboard.readText())) === report, 'Copy report copies it'); await until(() => draper.state.mode === 'demo' && draper.sim);
  } },
  nogpu: { flags: GL, size: [890, 626], async go(p, ok, until) {
    const read = () => p.evaluate(() => draper.demo.read(draper.sim.x)), rest = () => until(() => draper.still && document.getElementById('reading').textContent !== '');
    await rest(); await until(() => /not used/.test(document.getElementById('solverNote').textContent)); ok(true, `“${await p.textContent('#solverNote')}”`); ok(await p.isDisabled('[data-solver="gpu"]') && /JavaScript · at rest/.test(await p.textContent('#status')), await p.textContent('#status'));
    const [, light] = await read(); await p.$eval('#hem', (e) => { e.value = '2'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await until(() => !draper.still); await rest(); const [, heavy] = await read(); ok(Math.abs(heavy.strain_pct / light.strain_pct / (2 / 0.6) - 1) < 0.1, `2 kg in each hem instead of 0.6: the knit stretches ${heavy.strain_pct.toFixed(1)} % instead of ${light.strain_pct.toFixed(1)}`);
    await p.click('[data-layout="beside"]'); await until(() => draper.demo.layout === 'beside' && draper.sim); await rest(); const [w, k] = await read(); ok(w.load_N_per_m > 1.2 * k.load_N_per_m && /^Stiff woven carries [\d.]+ times the load Soft knit does/.test(await p.textContent('#reading')), `side by side: “${await p.textContent('#reading')}”`);
    await p.selectOption('#card', 'new');
    for (const [x, y] of [[360, 740], [466, 678], [626, 890], [760, 900], [761, 900], [890, 626], [960, 700]]) { await p.setViewportSize({ width: x, height: y }); await p.waitForTimeout(120); const wide = await p.evaluate(() => document.scrollingElement.scrollWidth - innerWidth), sharp = await p.evaluate(() => { const v = document.getElementById('view'); return Math.min(v.width / v.clientWidth, v.height / v.clientHeight) / Math.min(devicePixelRatio, 2); }); ok(wide <= 0 && sharp > 0.95, `${x} × ${y}: ${wide > 0 ? `${wide} px too wide` : 'fits'}, canvas ${sharp > 0.95 ? 'sharp' : `at ${sharp.toFixed(2)} of the screen's sharpness`}`); }
  } },
  /* the check's small cloths fit on the GPU, the demo's does not */
  gpudies: { flags: GPU, size: [466, 678], fault: ['', 'draper/sim/gpu.js', 'static async create(cloth, opt) {', "static async create(cloth, opt) { if (cloth.n > 1000) throw new Error('out of memory');"], async go(p, ok, until) {
    await until(CHECKED); await p.click('[data-solver="gpu"]'); await until(() => /WebGPU stopped/.test(document.getElementById('solverNote').textContent)); ok(/out of memory/.test(await p.textContent('#solverNote')) && (await p.isDisabled('[data-solver="gpu"]')), `“${await p.textContent('#solverNote')}”`);
    await until(() => draper.still && /JavaScript · at rest/.test(document.getElementById('status').textContent)); ok(await p.evaluate(() => draper.state.self), `the demo goes on, with self-collision back on: ${await p.textContent('#status')}`);
  } },
  nogl: { flags: ['--disable-gpu', '--disable-software-rasterizer', '--disable-3d-apis'], size: [466, 678], async go(p, ok, until) {
    await until(() => draper.still && document.getElementById('reading').textContent !== ''); ok(/no WebGL/.test(await p.textContent('#notice')) && (await p.isVisible('#notice')), `“${await p.textContent('#notice')}”`); ok(/the same load/.test(await p.textContent('#reading')), `“${await p.textContent('#reading')}”`);
  } },
};

/* name, file, the text that is there, what replaces it, the visit that has to notice */
const MUTANTS = [
  ['gpu-stretch-is-off', 'draper/sim/gpu.js', 'let Tu = ku * su / lu;', 'let Tu = 1.2 * ku * su / lu;', 'demo'],
  ['gpu-point-by-point', 'draper/sim/gpu.js', 'if (c.lf[p]) lines.push([]);', 'lines.push([]);', 'light'],
  ['pace-not-told-the-speed', 'draper-sim.js', 'pace.after(performance.now() - from, speed)', 'pace.after(performance.now() - from)', 'calm'],
  ['ramp-upside-down', 'draper/sim/view.js', "'#1b3537', '#1c6b6b', '#2fa3a3', '#86cdc6', '#f3fbf9'", "'#f3fbf9', '#86cdc6', '#2fa3a3', '#1c6b6b', '#1b3537'", 'demo'],
  ['too-wide-for-a-phone', 'draper-sim.css', '.dr__table { width: 100%;', '.dr__table { min-width: 34rem;', 'nogpu'],
  ['tuning-goes-nowhere', 'draper-sim.js', "if (mine === run) startDemo(); if (state.card !== 'new') showCard();", "if (mine === run) tellFit(); if (state.card !== 'new') showCard();", 'cards'],
  ['forgets-overnight', 'draper/sim/library.js', 'work(t.objectStore(store));', '', 'cards'],
  ['numbers-left-behind', 'draper/sim/library.js', 'if (gone.length) await this.write(', 'if (false) await this.write(', 'cards'],
  ['policy-dropped', 'draper-sim.html', "connect-src 'none'; form-action 'none'; img-src 'self' data: blob:", '', 'cards'],
  ['name-in-an-address', 'draper-sim.js', 'const { id } = await library.save(', "history.replaceState(null, '', `?${encodeURIComponent(cards[0].name)}`); await fetch(`/draper-sim.css?${encodeURIComponent(cards[0].name)}`).catch(() => {}); const { id } = await library.save(", 'cards'],
  ['one-material-for-all-meshes', 'draper/sim/fit.js', 'CALIBRATED.find((r) => r.key === key && r.h === h)', 'CALIBRATED.find((r) => r.key === key && r.h === h && r.h > 0.01)', 'meshes'],
  ['switch-does-nothing', 'draper-sim.js', "self: kind === 'self' })", 'self: false })', 'folds'],
  ['count-is-always-nought', 'draper/sim/worker.js', 'turn: data.turn, count, at }', 'turn: data.turn, count: 0, at }', 'folds'],
  ['report-forgets-rows', 'draper-sim.js', 'benchText(rows, about(', 'benchText(rows.slice(1), about(', 'bench'],
];

const LAUNCH = {};
const browser = (flags) => (LAUNCH[flags.join()] ??= chromium.launch({ args: flags }));
async function visit(name, mutant = null) {
  const { flags, size, go, fault, before, forgive } = VISITS[name], lines = [], asked = [], ok = (good, text) => lines.push([!!good, text]), t0 = Date.now();
  const server = createServer((q, r) => { for (const a of asked) if (a.url.endsWith(q.url)) a.reached = true; let path = decodeURIComponent(q.url.split('?')[0]); if (path === '/draper-sim') path = '/draper-sim.html'; const file = HOME + path.slice(1); if (path.includes('..') || !existsSync(file)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[file.split('.').pop()] ?? 'application/octet-stream'); let body = readFileSync(file); for (const m of [mutant, fault]) if (m && path === `/${m[1]}`) { if (!String(body).includes(m[2])) wrong.push(`${m[1]} no longer has the text to break`); body = String(body).replace(m[2], () => m[3]); } r.end(body); }).listen(0);
  await new Promise((y) => server.once('listening', y)); const ctx = await (await browser(flags)).newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2 }), p = await ctx.newPage(), wrong = [];
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => { for (const a of asked) if (a.url === r.request().url()) a.reached = true; return r.abort(); });      // fonts and the like: not what is being checked
  ctx.on('request', (r) => asked.push({ method: r.method(), url: r.url(), body: r.postData() ?? '' })); if (before) await ctx.addInitScript(before);
  p.on('pageerror', (e) => wrong.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text()) && !forgive?.test(m.text())) wrong.push(m.text().slice(0, 200)); });
  const until = (f, timeout = 90000, arg = null) => p.waitForFunction(f, arg, { timeout, polling: 150 });
  try { await p.goto(`http://localhost:${server.address().port}/draper-sim`); await p.addStyleTag({ content: 'html { scroll-behavior: auto !important }' }); await until(() => window.draper); await go(p, ok, until, ctx, asked); } catch (e) { ok(false, `stopped: ${e.message.split('\n')[0]}`); }
  ok(!wrong.length, wrong.length ? `errors on the page: ${wrong.slice(0, 3).join(' | ')}` : 'no errors on the page'); await ctx.close(); server.close(); return { lines, seconds: (Date.now() - t0) / 1000 };
}

/* a few at a time: each is a browser drawing in software */
async function pool(jobs, work) { const queue = jobs.slice(), out = new Map(); await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { const j = queue.shift(); out.set(j, await work(j)); } })); return jobs.map((j) => out.get(j)); }

const t0 = Date.now(); let bad = 0; const took = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
if (args.includes('--negative-control') || arg('--mutant')) {
  for (const m of MUTANTS) { const n = readFileSync(HOME + m[1], 'utf8').split(m[2]).length - 1; if (n !== 1) { bad++; console.log(`✕ ${m[0]}: the text it changes is there ${n} times, not once`); } }
  const chosen = MUTANTS.filter((m) => !arg('--mutant') || arg('--mutant').includes(m[0]));
  if (!bad) await pool(chosen, async (m) => { const r = await visit(m[4], m), red = r.lines.filter((l) => !l[0]); if (!red.length) bad++; console.log(`${red.length ? 'ok' : '✕ '} ${m[0].padEnd(22)} ${m[4].padEnd(6)} ${red.length ? `caught: ${red[0][1]}` : 'NOT CAUGHT'}`); });
  console.log(bad ? `\nFAIL: ${bad} not caught, ${took()}` : `\nPASS: ${chosen.length} breakages, every one caught, ${took()}`);
} else {
  const names = Object.keys(VISITS).filter((n) => !arg('--only') || arg('--only').includes(n)), all = await pool(names, (n) => visit(n)); let count = 0;
  names.forEach((n, i) => { console.log(`\n${n}  (${all[i].seconds.toFixed(0)} s)`); for (const [good, text] of all[i].lines) { count++; if (!good) bad++; console.log(`  ${good ? 'ok' : '✕ '} ${text}`); } });
  console.log(bad || !count ? `\nFAIL: ${bad} of ${count}, ${took()}` : `\nPASS: ${count} checks, ${took()}`); if (!count) bad++;
}
for (const b of Object.values(LAUNCH)) await (await b).close();
process.exitCode = bad ? 1 : 0;
