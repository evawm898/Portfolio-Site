#!/usr/bin/env node
/* THE DESIGN LIBRARY GATE — netlify/functions/bloom-library/ and bloom-library.js. docs/bloom-library.md.

     node tools/verify-bloom-library.mjs                     the rules (Node) and the page (Chromium)
     node tools/verify-bloom-library.mjs --no-browser        the rules alone, a few seconds   (--only=P5,P11: those page checks)
     node tools/verify-bloom-library.mjs --negative-control  every planted fault must redden the checks it names
                                         [--mutant=a,b]
   Needs `npm install` and `npm i --no-save three@0.161.0 playwright@1.62.1`.

   THE RULES run twice: over a plain in-memory store with a clock this file sets (N), and over the shipped adapter on
   Netlify's own local Blobs server (B). THAT SERVER'S COMPARE-AND-SET IS NOT ATOMIC (it reads the tag, then writes), so
   the checks that race run on N alone and B checks one condition at a time. That the hosted service is atomic is its
   documentation's word (onlyIfMatch: "if a concurrent write to the same key wins the race, modified: false").
     N1 without the passphrase in the environment the library says so and answers nothing else
     N2 every address but status and login needs a token; a forged, altered, expired or old-passphrase one is refused
     N3 a wrong passphrase is refused plainly; past the limit even the right one waits; parallel guesses are all counted
     N4 the size cap refuses, names the cap, and stores nothing; not-a-design and no-name are refused
     N5 what comes back is what was sent, byte for byte; a save sent twice is one design
     N6 a save from an old revision is refused and changes nothing; two at once cannot both win
     N7 delete puts a design in the trash with everything in it, restore brings it back whole, 30 days purge it
     N8 rename and duplicate; the list is newest first; a full library says so
     N9 only the site's own origins get CORS; a preview deploy has its own store
     N10 no passphrase, and no default for one, is in the repository's files
   THE PAGE, each at phone width (390 px) unless it says otherwise:
     P1 the default bloom and lotus v12: save, open on another device, and the design text and the exported STL are
        byte-identical
     P2 a design saved with a retired control opens through the migration, exactly as Load does on a fresh page
     P3 an old design with a control missing opens with that control's default, not the last design's value
     P4 the unsaved marker follows the design; Save again overwrites, Save as copies
     P5 a save that cannot reach the library keeps the design and says so, the page can be closed on it, and it comes back
     P6 a design changed on another device is not overwritten without asking, and the version replaced is kept
     P7 opening, loading a file and Reset keep unsaved work; Reset forgets the open design
     P8 not set up: said plainly, and download, load and export work as before
     P9 delete, undo, restore from the grid; rename; no control under 24 px; nothing wider than the screen
     P10 the page asks the network nothing about the library until it is used
     P11 an empty library adds the four starter designs, once each, and each opens clean */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FN = path.join(ROOT, 'netlify/functions/bloom-library');
const argv = process.argv.slice(2);
const DAY = 86400000, PASS = 'four plain words here', T0 = Date.UTC(2026, 11, 31);
const LOTUS = path.join(ROOT, 'docs/photo-to-bloom/eva-set/lotus/lotus-v12.subset.bloom-design.json');
const idOf = (n) => String(n).padStart(20, 'a');

function makeReport() {
  const fails = new Set(); let n = 0;
  return { fails, count: () => n, ok(id, cond, what) { n++; if (!cond) { fails.add(id); if (!makeReport.quiet) console.log(`  FAIL ${id}: ${what}`); } } };
}

/* ---------------- the rules ---------------- */
function memoryStore() {
  const m = new Map(); let tag = 0;
  const tick = () => new Promise((r) => setTimeout(r, 0));   // a real store answers later, so races are possible
  return {
    m,
    async get(k) { await tick(); const e = m.get(k); return e ? { value: structuredClone(e.value), etag: e.etag } : null; },
    async set(k, value, { ifMatch, ifNew } = {}) { await tick(); const e = m.get(k); if ((ifNew && e) || (ifMatch && (!e || e.etag !== ifMatch))) return false; m.set(k, { value: structuredClone(value), etag: `"${++tag}"` }); return true; },
    async remove(k) { m.delete(k); }, async keys(p) { return [...m.keys()].filter((k) => k.startsWith(p)); },
  };
}
const file = (petals = 8, pad = 0) => `${JSON.stringify({ format: 'bloom-design', version: 1, app: 'x', savedAt: '2026-01-01', controls: { petalCount: petals }, note: 'é'.repeat(pad) }, null, 2)}\n`;

async function rules(core, R, { store = memoryStore(), tag = 'N', call: outer = null } = {}) {
  const env = { passphrase: PASS, now: T0 };
  let token = null;
  const call = outer || (async (method, p, body, { auth = token, address = '1.1.1.1', headers = {} } = {}) => {
    const r = await core.handleWithCors(new Request(`https://x.test/api/library${p}`, { method, headers: { ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), { store, address, ...env });
    const text = await r.text();
    return { status: r.status, headers: r.headers, ...(text ? { b: JSON.parse(text) } : {}) };
  });
  const id = (n) => `${tag}${n}`;

  if (!outer) {
    for (const missing of [undefined, '', '   ']) {
      env.passphrase = missing;
      const s = await call('GET', '/status'), l = await call('GET', ''), i = await call('POST', '/login', { passphrase: missing ?? '' });
      R.ok(id(1), s.status === 200 && s.b.configured === false, 'status must say the library is not set up');
      R.ok(id(1), l.status === 503 && i.status === 503 && /BLOOM_LIBRARY_PASSPHRASE/.test(l.b.error) && !i.b.token, `with no passphrase set, list ${l.status} and login ${i.status} must both be 503`);
    }
    env.passphrase = PASS;
  }
  const wrong = await call('POST', '/login', { passphrase: 'not it' }, { address: '9.9.9.1' });
  R.ok(id(3), wrong.status === 401 && wrong.b.code === 'wrong-passphrase' && !wrong.b.token, `a wrong passphrase answered ${wrong.status}`);
  const login = await call('POST', '/login', { passphrase: ` ${PASS} ` });
  R.ok(id(3), login.status === 200 && !!login.b.token, `the right passphrase answered ${login.status}`);
  token = login.b.token; call.token = token;

  /* N2 */
  const D = file(8);
  await call('POST', '', { id: idOf(1), name: 'One', design: D }, { auth: token });
  const everything = [['GET', ''], ['POST', '', { id: idOf(2), name: 'x', design: D }], ['GET', `/${idOf(1)}`], ['PUT', `/${idOf(1)}`, { name: 'y' }], ['DELETE', `/${idOf(1)}`], ['POST', `/${idOf(1)}/restore`, {}], ['POST', `/${idOf(1)}/duplicate`, { id: idOf(3) }]];
  const [body, mac] = token.split('.');
  const forged = `${Buffer.from(JSON.stringify({ v: 1, exp: T0 + 9e12 })).toString('base64url')}.${mac}`;
  for (const [what, bad] of [['no token', ''], ['a forged token', forged], ['an altered signature', `${body}.${mac.slice(0, -2)}${mac.endsWith('AA') ? 'BB' : 'AA'}`], ['the passphrase itself', PASS]])
    for (const [m, p, b] of everything) { const r = await call(m, p, b, { auth: bad }); R.ok(id(2), r.status === 401 && r.b.code === 'signed-out', `${m} ${p || '/'} with ${what} answered ${r.status}`); }
  if (!outer) {
    env.now = T0 + core.TOKEN_DAYS * DAY + 1; R.ok(id(2), (await call('GET', '')).status === 401, 'an expired token still works'); env.now = T0;
    env.passphrase = 'another phrase'; R.ok(id(2), (await call('GET', '')).status === 401, 'a token outlives the passphrase it was bought with'); env.passphrase = PASS;
  }

  /* N3 the limit, in parallel */
  const guess = (k) => call('POST', '/login', { passphrase: `guess ${k}` }, { address: '6.6.6.6' });
  const burst = []; if (outer) for (let k = 0; k < 30; k++) burst.push(await guess(k)); else burst.push(...await Promise.all(Array.from({ length: 30 }, (_, k) => guess(k))));
  const looked = burst.filter((r) => r.status === 401).length;
  R.ok(id(3), looked <= core.TRIES_MAX, `30 guesses: ${looked} were looked at, the limit is ${core.TRIES_MAX}`);
  const late = await call('POST', '/login', { passphrase: PASS }, { address: '6.6.6.6' });
  R.ok(id(3), late.status === 429 && Number(late.headers.get('retry-after')) > 0 && /Wait/.test(late.b.error), `past the limit the right passphrase answered ${late.status}`);
  R.ok(id(3), (await call('POST', '/login', { passphrase: PASS }, { address: '7.7.7.7' })).status === 200, 'another address was locked out with it');
  if (!outer) { env.now = T0 + core.TRIES_WINDOW_MS + 1; R.ok(id(3), (await call('POST', '/login', { passphrase: PASS }, { address: '6.6.6.6' })).status === 200, 'the limit never ends'); env.now = T0; }

  /* N4 */
  const big = file(8, core.ENTRY_MAX_BYTES), before = (await call('GET', '')).b.entries.length;
  const over = await call('POST', '', { id: idOf(40), name: 'big', design: big });
  R.ok(id(4), over.status === 413 && over.b.error.includes(`${core.ENTRY_MAX_BYTES / 1024} KB`), `a design over the cap answered ${over.status}: ${over.b.error}`);
  const overAgain = await call('PUT', `/${idOf(1)}`, { rev: 1, design: big });
  R.ok(id(4), overAgain.status === 413 && (await call('GET', `/${idOf(1)}`)).b.design === D, `an overwrite over the cap answered ${overAgain.status}`);
  for (const [why, b] of [['not JSON', { design: 'hello' }], ['another format', { design: '{"format":"plot","version":1,"controls":{}}' }], ['no design', {}], ['no name', { design: D, name: ' \u0007 ' }]])
    R.ok(id(4), (await call('POST', '', { id: idOf(41), name: 'n', ...b })).status === 400, `${why} was accepted`);
  R.ok(id(4), (await call('GET', '')).b.entries.length === before, 'a refused save left something behind');
  const at = file(8, Math.floor((core.ENTRY_MAX_BYTES - Buffer.byteLength(file(8))) / 2));
  R.ok(id(4), (await call('POST', '', { id: idOf(42), name: 'just fits', design: at })).status === 201, 'a design at the cap was refused');

  /* N5 */
  const odd = `${file(8).trimEnd()}  \n\n`;
  const made = await call('POST', '', { id: idOf(5), name: ' Lace\u0000  <b>lily</b> ', design: odd, thumb: 'data:image/jpeg;base64,AAAA' });
  const back = await call('GET', `/${idOf(5)}`);
  R.ok(id(5), back.b.design === odd, 'the design text did not come back byte for byte');
  R.ok(id(5), back.b.entry.name === 'Lace <b>lily</b>' && back.b.entry.schema === 1 && back.b.entry.bytes === Buffer.byteLength(odd) && back.b.entry.thumb === 'data:image/jpeg;base64,AAAA' && back.b.entry.created === back.b.entry.updated, 'the entry lost its name, version, size, times or thumbnail');
  const twice = await call('POST', '', { id: idOf(5), name: 'again', design: odd });
  R.ok(id(5), made.status === 201 && twice.status === 200 && twice.b.entry.name === 'Lace <b>lily</b>', 'a save sent twice made a second design or changed the first');
  R.ok(id(5), (await call('POST', '', { id: idOf(6), name: 'x', design: D, thumb: 'data:text/html;base64,AAAA' })).b.entry.thumb === null, 'a thumbnail that is not a picture was kept');

  /* N6 */
  const A = file(9), Bd = file(10);
  R.ok(id(6), (await call('PUT', `/${idOf(1)}`, { rev: 1, design: A })).b.entry.rev === 2, 'an overwrite from the current revision failed');
  const stale = await call('PUT', `/${idOf(1)}`, { rev: 1, design: Bd });
  R.ok(id(6), stale.status === 409 && stale.b.code === 'changed' && (await call('GET', `/${idOf(1)}`)).b.design === A, `an overwrite from an old revision answered ${stale.status}`);
  if (!outer) { const race = await Promise.all([11, 12, 13, 14].map((k) => call('PUT', `/${idOf(1)}`, { rev: 2, design: file(k) })));
  R.ok(id(6), race.filter((r) => r.status === 200).length === 1, `${race.filter((r) => r.status === 200).length} of 4 saves at once won`); }

  /* N7 */
  const whole = await call('GET', `/${idOf(5)}`);
  const del = await call('DELETE', `/${idOf(5)}`);
  const list = (await call('GET', '')).b;
  R.ok(id(7), del.status === 200 && !list.entries.some((e) => e.id === idOf(5)) && list.trash.some((e) => e.id === idOf(5)), 'a deleted design is not in the trash');
  const inTrash = await call('GET', `/${idOf(5)}`);
  R.ok(id(7), inTrash.status === 200 && inTrash.b.design === odd, 'the trash does not hold the design itself');
  const write = await call('PUT', `/${idOf(5)}`, { rev: 1, design: D });
  R.ok(id(7), write.status === 409 && write.b.code === 'in-trash', `saving over a design in the trash answered ${write.status}`);
  await call('POST', `/${idOf(5)}/restore`, {});
  const again = await call('GET', `/${idOf(5)}`);
  R.ok(id(7), JSON.stringify(again.b) === JSON.stringify(whole.b), 'a restored design is not the one that was deleted');
  if (!outer) {
    await call('DELETE', `/${idOf(5)}`);
    env.now = T0 + core.TRASH_DAYS * DAY - 1000; R.ok(id(7), (await call('GET', '')).b.trash.some((e) => e.id === idOf(5)), 'the trash was emptied before 30 days');
    env.now = T0 + core.TRASH_DAYS * DAY + 1000; R.ok(id(7), !(await call('GET', '')).b.trash.some((e) => e.id === idOf(5)) && !(await store.keys('design/')).includes(`design/${idOf(5)}`), 'the trash was not emptied after 30 days');
    env.now = T0;
  }

  /* N8 */
  if (!outer) env.now = T0 + 5000; else await new Promise((r) => setTimeout(r, 30));
  const ren = await call('PUT', `/${idOf(6)}`, { name: 'Renamed' });
  const dup = await call('POST', `/${idOf(6)}/duplicate`, { id: idOf(61) });
  R.ok(id(8), ren.b.entry.name === 'Renamed' && ren.b.entry.rev === 1 && dup.b.entry.name === 'Renamed copy' && (await call('GET', `/${idOf(61)}`)).b.design === D, 'rename or duplicate went wrong');
  const order = (await call('GET', '')).b.entries;
  R.ok(id(8), order[0].id === idOf(61) && order.every((e, k) => !k || order[k - 1].updated >= e.updated), 'the list is not newest first');
  if (!outer) {
    for (let k = (await store.keys('design/')).length; k < core.MAX_ENTRIES; k++) await store.set(`design/${idOf(1000 + k)}`, { id: idOf(1000 + k), name: 'f', design: D, created: T0, updated: T0, rev: 1, trashedAt: null });
    const full = await call('POST', '', { id: idOf(9999), name: 'one more', design: D });
    R.ok(id(8), full.status === 507 && full.b.error.includes(String(core.MAX_ENTRIES)), `a full library answered ${full.status}`);
    /* N9 */
    const theirs = await call('GET', '/status', undefined, { headers: { origin: 'https://elsewhere.example' } }), ours = await call('GET', '/status', undefined, { headers: { origin: 'https://eva-maskalenko.com' } });
    R.ok(id(9), !theirs.headers.get('access-control-allow-origin') && ours.headers.get('access-control-allow-origin') === 'https://eva-maskalenko.com', 'CORS is open to another site, or shut to this one');
  }
}

async function nodePart(fnDir, R) {
  const core = await import(pathToFileURL(path.join(fnDir, 'core.mjs')).href);
  await rules(core, R);
  /* the shipped adapter, over HTTP */
  const { startLibrarySite } = await import('./bloom-library-dev.mjs');
  for (const context of ['production', 'deploy-preview']) {
    const s = await startLibrarySite({ passphrase: PASS, fn: fnDir, context });
    try {
      const call = async (method, p, body, { auth = call.token, address = '1.1.1.1' } = {}) => { const r = await fetch(`http://127.0.0.1:${s.port}/api/library${p}`, { method, headers: { 'x-test-ip': address, ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, headers: r.headers, b: await r.json() }; };
      if (context === 'production') await rules(core, R, { tag: 'B', call });
      else await call('POST', '/login', { passphrase: PASS });
      if (context === 'production') {
        const { getStore } = await import('@netlify/blobs'), { blobStore } = await import(pathToFileURL(path.join(fnDir, 'index.mjs')).href);
        const b = blobStore(getStore({ name: 'conditions', consistency: 'strong' }));
        const a1 = await b.set('k', 1, { ifNew: true }), a2 = await b.set('k', 2, { ifNew: true }), e = (await b.get('k')).etag;
        await new Promise((r) => setTimeout(r, 20));    // the local server's tag is the file's time
        const a3 = await b.set('k', 3, { ifMatch: e }), a4 = await b.set('k', 4, { ifMatch: e });
        const a5 = await b.set('k', 5, { ifMatch: undefined }).then(() => true, () => false);
        R.ok('B6', !!e && !a5 && a1 && !a2 && a3 && !a4 && (await b.get('k')).value === 3, `the adapter's conditions: ${[a1, a2, a3, a4, a5]}`);
      }
      const names = execFileSync('ls', ['-R', s.dir], { encoding: 'utf8' });
      const preview = /bloom-library-preview/.test(names);
      R.ok('N9', context === 'production' ? !preview && /bloom-library/.test(names) : preview, `a ${context} deploy used the wrong store`);
    } finally { await s.stop(); }
  }
  /* N10: the variable's name may appear; a value never may */
  const files = execFileSync('git', ['grep', '-lI', '--untracked', 'BLOOM_LIBRARY_PASSPHRASE'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const given = files.flatMap((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').filter((line) => /BLOOM_LIBRARY_PASSPHRASE["']?\s*(?:=|:|\|\||\?\?)\s*["'`][^"'`$]/.test(line) && !/a trial phrase/.test(line)).map((line) => `${f}: ${line.trim().slice(0, 80)}`));
  R.ok('N10', files.length > 0 && given.length === 0, `BLOOM_LIBRARY_PASSPHRASE is given a value in ${given.join(' | ')}`);
}

/* ---------------- the page ----------------
   Each check has its own devices and its own designs, so they run side by side and a planted fault runs only what it
   should break. */
async function pagePart(R, { fnDir = FN, serve = null, only = null } = {}) {
  const { startLibrarySite } = await import('./bloom-library-dev.mjs');
  const H = await import('./bloom-harness.mjs');
  const { designKey } = await import('../bloom-library.js');
  const s = await startLibrarySite({ passphrase: PASS, fn: fnDir, serve }), unset = await startLibrarySite({ passphrase: undefined, fn: fnDir, serve });
  const { browser, page: spare } = await H.launchPage({ viewport: { width: 390, height: 844 } });
  await spare.close();
  const core = await import(pathToFileURL(path.join(fnDir, 'core.mjs')).href), token = core.makeToken(PASS, Date.now());
  const api = async (m, p, b) => { const r = await fetch(`http://127.0.0.1:${s.port}/api/library${p}`, { method: m, headers: { authorization: `Bearer ${token.token}` }, body: b ? JSON.stringify(b) : undefined }); return r.json(); };
  const plant = async (id, name, design) => { const r = await api('POST', '', { id: idOf(id), name, design }); if (!r.entry) throw new Error(`could not plant ${name}: ${r.error}`); return r.entry; };

  /* a device is its own browser context: its own storage, its own token */
  async function device({ width = 390, height = 844, signedIn = true, site = s } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true, hasTouch: width < 700 });
    if (signedIn) await ctx.addInitScript((t) => { if (!localStorage.getItem('bloom.library.token.v1')) localStorage.setItem('bloom.library.token.v1', t); }, JSON.stringify(token));
    const page = await ctx.newPage(); page.setDefaultTimeout(40000);
    page.asked = [];
    await page.route('**cdn.jsdelivr.net/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'node_modules/three', new URL(r.request().url()).pathname.replace(/^\/npm\/three@[\d.]+\//, ''))) }));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    page.on('request', (q) => { if (q.url().includes('/api/library')) page.asked.push(q); });
    page.on('pageerror', (e) => R.ok('P0', false, `the page threw: ${e.message}`));
    page.at = `http://127.0.0.1:${site.port}/bloom.html`;
    await load(page);
    return page;
  }
  async function load(p) { await p.goto(p.at, { waitUntil: 'load' }); await p.waitForFunction(() => /tris/.test(document.getElementById('readout').textContent)); }
  const settle = async (p) => { await H.settleBuild(p, 90000); await p.evaluate(() => window.__bloomLibrary.look()); };
  const state = (p) => p.evaluate(() => window.__bloomLibrary.state());
  const text = (p) => p.evaluate(() => window.__bloomDesign.save());
  const petals = async (p) => JSON.parse(await text(p)).controls.petalCount;
  const move = async (p, n) => { await p.evaluate((x) => { const e = document.getElementById('petalCount'); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, n); await settle(p); };
  const shut = (p) => p.waitForFunction(() => !document.getElementById('libDialog').open);
  const stl = async (p) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#exportStl', { timeout: 60000 })]); return fs.readFileSync(await d.path()); };
  const submit = (p) => p.click('.bl-lib-form button[type=submit]');
  const noted = (p, re) => p.waitForFunction((r) => { const n = document.getElementById('libNote'); return !n.hidden && new RegExp(r).test(n.textContent); }, re.source);
  const note = async (p) => (await state(p)).note;
  async function saveNew(p, name) { await p.click('#libSave'); await p.fill('#libNameField', name); await submit(p); await noted(p, /^Saved as/); await settle(p); }
  async function openNamed(p, name) { await p.click('#libOpen'); await p.click(`.bl-lib-open[aria-label="Open ${name}"]`); await shut(p); await settle(p); }
  const plain = JSON.parse(await (async () => { const { composeDoc, toText } = await import('../bloom-file.js'); const { DEFAULTS } = await import('../bloom-registry.js'); return toText(composeDoc(DEFAULTS)); })());
  const withPetals = (n) => { const d = structuredClone(plain); d.controls.petalCount = n; return JSON.stringify(d, null, 2); };

  async function roundTrip(name, set) {
    const phone = await device(), desk = await device({ width: 1100, height: 800 });
    if (set) { await phone.evaluate((t) => window.__bloomDesign.loadAsNew(t, 'subset'), set); await settle(phone); }
    const a = await stl(phone);
    await saveNew(phone, name);
    const wrote = JSON.parse(phone.asked.find((q) => q.method() === 'POST').postData()).design;
    await move(desk, 5);                                // onto a page that holds something else
    const got = desk.waitForResponse((r) => r.request().method() === 'GET' && /library\/[a-z0-9]{16,}$/.test(r.url())); got.catch(() => {});
    await openNamed(desk, name);
    R.ok('P1', (await (await got).json()).design === wrote, `${name}: the library handed back a different file`);
    R.ok('P1', designKey(await text(desk)) === designKey(wrote), `${name}: the design on the page after opening is not the one saved`);
    const b = await stl(desk);
    R.ok('P1', a.length > 1000 && a.equals(b), `${name}: the exported STL differs (${a.length} and ${b.length} bytes)`);
    R.ok('P1', /nothing to report/.test(await desk.textContent('#designStatus')) && !(await state(desk)).dirty, `${name}: opening reported something, or left the design marked unsaved`);
    const pic = (await api('GET', '')).entries.find((e) => e.name === name).thumb;
    R.ok('P1', typeof pic === 'string' && pic.length > 1500 && pic.length <= core.THUMB_MAX_CHARS, `${name}: no thumbnail was saved`);
  }

  const checks = {
    'P1 default': () => roundTrip('Default bloom', null),
    'P1 lotus': () => roundTrip('Lotus v12', fs.readFileSync(LOTUS, 'utf8')),
    async P2() {
      const old = structuredClone(plain); for (const k of ['stemNodeSwelling', 'stemNodeKink']) delete old.controls[k];
      old.controls['stemNodeProminence'] = 0.48;      // a retired id: a string, never an identifier (panel route (n))
      old.controls.stemLength = 80;
      const oldText = JSON.stringify(old, null, 2);
      await plant('p2', 'Old stem', oldText);
      const [p, q] = await Promise.all([device(), device()]);
      await q.evaluate((x) => window.__bloomDesign.load(x, 'file'), oldText); await settle(q);
      await openNamed(p, 'Old stem');
      const mine = JSON.parse(await text(p)).controls, theirs = JSON.parse(await text(q)).controls;
      R.ok('P2', mine.stemNodeSwelling === 0.48 && mine.stemNodeKink === 0.48, `the retired control landed as swelling ${mine.stemNodeSwelling}, kink ${mine.stemNodeKink}`);
      R.ok('P2', JSON.stringify(mine) === JSON.stringify(theirs), 'opening from the library and loading the same file differ');
      R.ok('P2', /migrated/.test(await p.textContent('#designStatus')), 'the migration was not told');
    },
    async P3() {
      const lean = structuredClone(plain); delete lean.controls.petalCount; lean.controls.petalLength = 40;
      await plant('p3', 'Before petals', JSON.stringify(lean));
      const p = await device();
      await move(p, 13); await openNamed(p, 'Before petals');
      const c = JSON.parse(await text(p)).controls;
      R.ok('P3', c.petalCount === plain.controls.petalCount && c.petalLength === 40, `a control the old design lacks opened as ${c.petalCount}, its default is ${plain.controls.petalCount}`);
    },
    async P4() {
      const p = await device({ signedIn: false });
      const mark = () => p.evaluate(() => !document.getElementById('libMark').hidden);
      await p.waitForTimeout(700);
      R.ok('P10', p.asked.length === 0 && !(await mark()), `a page just opened asked the library ${p.asked.length} times, or is marked unsaved`);
      await move(p, 9); R.ok('P4', await mark(), 'a changed design is not marked unsaved');
      R.ok('P10', p.asked.length === 0, 'changing a control asked the library something');
      /* signing in by hand, wrong then right, and the save carries on by itself */
      await p.click('#libSave'); await p.fill('#libNameField', 'First'); await submit(p);
      await p.waitForSelector('#libPass'); await p.fill('#libPass', 'wrong'); await submit(p); await p.waitForFunction(() => /not the passphrase/.test(document.getElementById('libSaid').textContent));
      await p.fill('#libPass', PASS); await submit(p); await noted(p, /^Saved as First/); await settle(p);
      R.ok('P4', !(await mark()) && !(await p.evaluate((w) => JSON.stringify({ ...localStorage }).includes(w), PASS)), 'a design just saved is marked unsaved, or the passphrase was written to the device');
      await move(p, 10); await p.click('#libSave'); await noted(p, /^Saved First/); await settle(p);
      R.ok('P4', !(await mark()) && (await state(p)).entry.rev === 2, 'Save again did not overwrite');
      await p.click('#libSaveAs'); await p.fill('#libNameField', 'Second'); await submit(p); await noted(p, /^Saved as Second/);
      const e = (await state(p)).entry; R.ok('P4', e.name === 'Second' && e.rev === 1, 'Save as did not make a copy');
      await load(p); await openNamed(p, 'Second'); R.ok('P4', await petals(p) === 10, 'the copy is not the design on the page');
    },
    /* the connection drops before the answer, then the page is closed; then the answer alone is lost */
    async P5() {
      await plant('p5', 'Drop', withPetals(9));
      const p = await device(); await openNamed(p, 'Drop'); await move(p, 12);
      const mine = await text(p), put = /\/api\/library\//;
      const drop = (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue());
      await p.route(put, drop);
      await p.click('#libSave'); await noted(p, /Not saved/);
      R.ok('P5', /could not be reached/.test(await note(p)) && designKey(await text(p)) === designKey(mine) && (await state(p)).dirty, 'a failed save lost the design, the marker or the message');
      await load(p);
      R.ok('P5', /Unsaved work from/.test(await note(p)), `the next visit said "${await note(p)}"`);
      if (/Unsaved work from/.test(await note(p))) await p.click('#libNote button'); await settle(p);
      const st = await state(p); R.ok('P5', designKey(await text(p)) === designKey(mine) && st.entry?.name === 'Drop' && st.dirty, 'the unsaved design did not come back whole');
      await p.unroute(put, drop);
      await p.click('#libSave'); await noted(p, /^Saved/); await move(p, 14);
      let lose = true;
      await p.route(put, async (r) => { if (r.request().method() !== 'PUT' || !lose) return r.continue(); lose = false; await r.fetch(); return r.abort(); });
      await p.click('#libSave'); await noted(p, /Not saved/); await p.waitForTimeout(20);
      await p.click('#libNote button'); await noted(p, /^Saved/);
      R.ok('P5', !(await state(p)).dirty && !(await p.evaluate(() => document.getElementById('libDialog').open)), 'a save whose answer was lost could not be tried again');
    },
    async P6() {
      const e = await plant('p6', 'Shared', withPetals(9));
      const p = await device({ width: 1100, height: 800 }); await openNamed(p, 'Shared');
      await api('PUT', `/${e.id}`, { rev: 1, design: withPetals(6) });      // the phone, meanwhile
      await move(p, 16); await p.click('#libSave');
      await p.waitForFunction(() => /another device/.test(document.getElementById('libTitle').textContent) || /^Saved/.test(document.getElementById('libNote').textContent));
      const asked = /another device/.test(await p.textContent('#libTitle')); R.ok('P6', asked, 'a design changed on the phone was overwritten without asking'); if (!asked) return;
      await p.click('text=Replace it with this one'); await shut(p); await settle(p);
      const k = (await state(p)).kept[0]; R.ok('P6', !!k && k.name === 'Shared' && /replaced/.test(k.why), 'the version that was replaced is not kept');
      R.ok('P6', JSON.parse((await api('GET', `/${e.id}`)).design).controls.petalCount === 16, 'the chosen version was not saved');
      await p.click('#libOpen'); await p.click('#libKept button:has-text("Bring back")'); await shut(p); await settle(p);
      R.ok('P6', await petals(p) === 6, 'the replaced version came back wrong');
    },
    async P7() {
      await plant('p71', 'Base', withPetals(7)); await plant('p72', 'Other', withPetals(8));
      const p = await device(); const bring = async () => { if (await p.$('#libNote:not([hidden]) button')) await p.click('#libNote button'); await settle(p); };
      await openNamed(p, 'Base'); await move(p, 17); await openNamed(p, 'Other');
      R.ok('P7', /were kept/.test(await note(p)), 'opening said nothing about the unsaved work');
      await bring(); R.ok('P7', await petals(p) === 17, 'opening lost unsaved work');
      await move(p, 18);
      await p.setInputFiles('#designFile', { name: 'mine.json', mimeType: 'application/json', buffer: fs.readFileSync(LOTUS) }); await noted(p, /Loaded mine/); await settle(p);
      R.ok('P7', (await state(p)).entry === null && (await state(p)).kept.some((k) => /loaded mine/.test(k.why)), 'loading a file lost unsaved work, or a Save would overwrite the design that was open');
      await openNamed(p, 'Base'); await move(p, 19); await p.click('#resetBtn'); await settle(p);
      const st = await state(p); R.ok('P7', st.entry === null && st.kept.some((k) => /Reset/.test(k.why)), 'Reset lost unsaved work, or left the design open');
      await p.setInputFiles('#designFile', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"bloom-design","version":99,"controls":{}}') }); await p.waitForFunction(() => /could not load/.test(document.getElementById('designStatus').textContent));
      R.ok('P7', !/Loaded bad/.test(await note(p)), 'a refused file was announced as loaded');
    },
    async P8() {
      const p = await device({ site: unset, signedIn: false });
      await p.click('#libOpen'); await p.waitForFunction(() => document.getElementById('libPass') || /not set up/.test(document.getElementById('libView').textContent));
      if (await p.$('#libPass')) { await p.fill('#libPass', 'x'); await submit(p); await p.waitForFunction(() => !document.getElementById('libSaid').hidden); }
      R.ok('P8', /not set up/.test(await p.textContent('#libDialog')), 'the library did not say it is not set up');
      await p.click('#libClose');
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('#saveDesign')]);
      const mine = fs.readFileSync(await d.path(), 'utf8');
      await move(p, 5);
      await p.setInputFiles('#designFile', { name: 'd.json', mimeType: 'application/json', buffer: Buffer.from(mine) }); await p.waitForFunction(() => /loaded d.json/.test(document.getElementById('designStatus').textContent)); await settle(p);
      R.ok('P8', designKey(await text(p)) === designKey(mine) && (await stl(p)).length > 1000, 'download, load or export stopped working without the library');
    },
    async P9() {
      await plant('p91', 'Grid one', withPetals(7)); await plant('p92', 'Grid two', withPetals(8));
      const p = await device(); await p.click('#libOpen'); await p.waitForSelector('#libGrid');
      const card = p.locator('.bl-lib-card', { has: p.locator('[aria-label="Open Grid one"]') }), there = (n) => p.waitForFunction((k) => document.querySelectorAll('[aria-label="Open Grid one"]').length === k, n);
      await card.locator('text=Delete').click(); await there(0);
      R.ok('P9', /30 days/.test(await p.textContent('#libSaid')) && /Grid one/.test(await p.textContent('#libTrash')), 'delete did not move the design to the trash');
      await p.click('#libSaid button'); await there(1);
      await card.locator('text=Delete').click(); await there(0); await p.click('#libTrash li:has-text("Grid one") button'); await there(1);
      await card.locator('text=Duplicate').click(); await p.waitForSelector('[aria-label="Open Grid one copy"]');
      await card.locator('text=Rename').click(); await p.fill('#libNameField', 'Grid new'); await submit(p); await p.waitForSelector('[aria-label="Open Grid new"]');
      const m = await p.evaluate(() => { const d = document.getElementById('libDialog'); return { small: [...d.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.height && r.height < 24; }).length, wide: d.scrollWidth - d.clientWidth, page: document.documentElement.scrollWidth - innerWidth }; });
      R.ok('P9', m.small === 0 && m.wide <= 0 && m.page <= 0, `${m.small} small buttons, ${m.wide} px wider than the panel`);
    },
  };
  /* its own site: the library has to be empty */
  checks.P11 = async () => {
    const own = await startLibrarySite({ passphrase: PASS, fn: fnDir, serve });
    try {
      const p = await device({ site: own }); p.setDefaultTimeout(150000);      // the lace lotus is 35 s of build on a software renderer
      const add = async () => { await p.click('text=Add the starter designs'); await p.waitForSelector('#libGrid'); };
      await p.click('#libOpen'); await add();
      const names = await p.locator('#libGrid .bl-lib-card .bl-lib-title').allTextContents();
      R.ok('P11', names.join() === 'Bone lily,Ribbed bell,Lace lotus,Lily of the valley', `the starters are ${names.join()}`);
      const drawn = () => [...document.querySelectorAll('#libGrid img')].filter((i) => i.naturalWidth === 240).length === 4;
      R.ok('P11', await p.waitForFunction(drawn, null, { timeout: 20000 }).then(() => true, () => false), 'a starter has no picture');      // they load lazily, so a slow machine shows the grid first
      for (const n of names) { await p.click(`.bl-lib-open[aria-label="Open ${n}"]`); await shut(p); await settle(p); R.ok('P11', /nothing to report/.test(await p.textContent('#designStatus')) && !(await state(p)).dirty, `${n} opens with a note, or unsaved`); await p.click('#libOpen'); await p.waitForSelector('#libGrid'); }
      const again = await p.evaluate(async () => { const t = JSON.parse(localStorage.getItem('bloom.library.token.v1')).token, h = { authorization: `Bearer ${t}` }; const l = await (await fetch('/api/library', { headers: h })).json(); const d = await (await fetch(`/api/library/${l.entries[0].id}`, { headers: h })).json(); const r = await fetch('/api/library', { method: 'POST', headers: h, body: JSON.stringify({ id: d.entry.id, name: 'x', design: d.design }) }); return [r.status, (await (await fetch('/api/library', { headers: h })).json()).entries.length, l.entries.every((e) => e.id.startsWith('starter'))]; });
      R.ok('P11', again.join() === '200,4,true', `adding a starter twice: ${again}`);
      for (const n of names) { await p.locator('.bl-lib-card', { has: p.locator(`[aria-label="Open ${n}"]`) }).getByText('Delete', { exact: true }).click(); await p.waitForFunction((k) => !document.querySelector(`[aria-label="Open ${k}"]`), n); }
      await p.click('text=Add the starter designs'); await p.waitForSelector('#libGrid').catch(() => {});
      R.ok('P11', await p.locator('#libGrid .bl-lib-card').count() === 4 && !await p.locator('#libTrash').count(), 'starters in the trash do not come back when they are added again');
    } finally { await own.stop(); }
  };
  const todo = Object.entries(checks).filter(([k]) => !only || only.some((o) => k.split(' ')[0] === o));
  const run = async ([k, fn]) => { try { await fn(); } catch (e) { R.ok(k.split(' ')[0], false, `${k} did not finish: ${String(e.message).split('\n')[0]}`); } };
  try { await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await run(todo.shift()); })); }
  finally { await browser.close(); await s.stop(); await unset.stop(); }
}

/* ---------------- planted faults ---------------- */
const core = 'core.mjs', PAGE = 'bloom.js', LIB = 'bloom-library.js';
const MUTANTS = [
  { id: 'the-token-is-not-checked', f: core, from: 'if (!tokenOk(bearer, passphrase, now)) return', to: 'if (false) return', breaks: ['N2', 'B2'] },
  { id: 'the-signature-is-not-checked', f: core, from: 'if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return false;', to: '', breaks: ['N2'] },
  { id: 'the-token-never-expires', f: core, from: '&& t.exp > now', to: '', breaks: ['N2'] },
  { id: 'delete-is-for-good', f: core, from: "write({ ...rec, trashedAt: now })", to: "(await store.remove('design/' + id), answer(200, { entry: head(rec) }))", breaks: ['N7', 'B7'] },
  { id: 'the-trash-is-never-emptied', f: core, from: "for (const r of all.filter(expired)) await store.remove('design/' + r.id);", to: '', breaks: ['N7'] },
  { id: 'guesses-are-not-counted', f: core, from: 'if (old.n >= max) return', to: 'if (false) return', breaks: ['N3', 'B3'] },
  { id: 'guesses-are-counted-without-the-compare-and-set', f: core, from: 'cur ? { ifMatch: cur.etag } : { ifNew: true })) return { ok: true };', to: '{})) return { ok: true };', breaks: ['N3'] },
  { id: 'a-missing-passphrase-opens-the-library', f: core, from: 'if (!set) return refuse(503', to: 'if (false) return refuse(503', breaks: ['N1'] },
  { id: 'the-size-cap-is-gone', f: core, from: 'if (bytes > ENTRY_MAX_BYTES) return', to: 'if (false) return', breaks: ['N4', 'B4'] },
  { id: 'the-design-is-rewritten', f: core, from: 'trashedAt: null, design };', to: 'trashedAt: null, design: JSON.stringify(JSON.parse(design), null, 2) };', breaks: ['N5'] },
  { id: 'the-revision-is-not-checked', f: core, from: 'if (body.rev !== rec.rev) return', to: 'if (false) return', breaks: ['N6', 'B6'] },
  { id: 'a-preview-writes-to-the-real-library', f: 'index.mjs', from: "where === 'production' ? 'bloom-library' : 'bloom-library-preview'", to: "'bloom-library'", breaks: ['N9'] },
  { id: 'a-write-forgets-its-condition', f: 'index.mjs', from: 'when.ifMatch ? { onlyIfMatch: when.ifMatch } : ', to: '', breaks: ['B6'] },
  { id: 'opening-skips-the-migration', f: PAGE, page: true, from: "  return applyDesign(text, name);\n}\n/* why the reader", to: "  const raw = JSON.parse(text).controls;\n  for (const c of CONTROLS) if (raw[c.id] !== undefined) { inputs[c.id].value = raw[c.id]; inputs[c.id].dispatchEvent(new Event('input', { bubbles: true })); }\n  return { action: 'loaded' };\n}\n/* why the reader", breaks: ['P2'] },
  { id: 'opening-does-not-start-from-the-defaults', f: PAGE, page: true, from: "function openDesign(text, name) {", to: "function openDesign(text, name) {\n  return applyDesign(text, name);", breaks: ['P3'] },
  { id: 'a-failed-save-counts-as-saved', f: LIB, page: true, from: "await withLibrary(() => fn(text), (e) => {\n        look();", to: "await withLibrary(() => fn(text), (e) => {\n        baseKey = designKey(text); look();", breaks: ['P5'] },
  { id: 'opening-drops-unsaved-work', f: LIB, page: true, from: "const k = setAside(why);\n    page.open(text, name);", to: "const k = null;\n    page.open(text, name);", breaks: ['P7'] },
  { id: 'a-starter-gets-a-new-id-each-time', f: LIB, page: true, from: "const id = `starter${", to: "const id = newId() || `starter${", breaks: ['P11'] },
  { id: 'a-starter-loses-its-picture', f: LIB, page: true, from: 'thumb: d.thumb })', to: "thumb: '' })", breaks: ['P11'] },
  { id: 'a-clash-is-overwritten', f: LIB, page: true, from: "        clash(e, there);", to: "        saved((await call('PUT', `/${at.id}`, { design: text, rev: there.entry.rev })).entry, text, `Saved ${at.name}.`);", breaks: ['P6'] },
];

async function negativeControl() {
  const only = (argv.find((a) => a.startsWith('--mutant=')) || '').slice(9).split(',').filter(Boolean);
  for (const m of MUTANTS) { const src = fs.readFileSync(path.join(m.page ? ROOT : FN, m.f), 'utf8'); if (src.split(m.from).length !== 2) throw new Error(`${m.id}: its text is in ${m.f} ${src.split(m.from).length - 1} times, not once`); }
  makeReport.quiet = true;
  let bad = 0;
  const one = async (m) => {
    const R = makeReport(), src = fs.readFileSync(path.join(m.page ? ROOT : FN, m.f), 'utf8').replace(m.from, () => m.to);
    let dir = null;
    try {
      if (m.page) await pagePart(R, { serve: (p) => (p === `/${m.f}` ? src : null), only: m.breaks });
      else {
        dir = fs.mkdtempSync(path.join(ROOT, 'tools/.library-mutant-'));      // inside the repo, so @netlify/blobs resolves
        for (const f of ['core.mjs', 'index.mjs']) fs.writeFileSync(path.join(dir, f), f === m.f ? src : fs.readFileSync(path.join(FN, f)));
        await nodePart(dir, R);
      }
    } catch (e) { R.fails.add(`threw ${e.message.split('\n')[0]}`); } finally { if (dir) fs.rmSync(dir, { recursive: true, force: true }); }
    const missed = m.breaks.filter((b) => !R.fails.has(b));
    if (missed.length) bad++;
    console.log(`${missed.length ? 'MISSED' : 'caught'}  ${m.id}: reddens ${[...R.fails].join(', ') || 'nothing'}${missed.length ? ` — NOT ${missed.join(', ')}` : ''}`);
  };
  const todo = MUTANTS.filter((m) => !only.length || only.includes(m.id)), pages = todo.filter((m) => m.page);
  for (const m of todo) if (!m.page) await one(m);
  await Promise.all([0, 1].map(async () => { while (pages.length) await one(pages.shift()); }));
  console.log(bad ? `\nFAIL: ${bad} planted fault(s) got through` : '\nPASS: every planted fault was caught');
  return bad ? 1 : 0;
}

let code;
if (argv.includes('--negative-control')) code = await negativeControl();
else {
  const R = makeReport();
  await nodePart(FN, R); console.log(`the rules: ${R.count()} checks`);
  const some = (argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
  if (!argv.includes('--no-browser')) { const n = R.count(); await pagePart(R, { only: some.length ? some : null }); console.log(`the page: ${R.count() - n} checks`); }
  console.log(R.fails.size ? `\nFAIL: ${[...R.fails].join(', ')}` : `\nPASS: ${R.count()} checks`);
  code = R.fails.size ? 1 : 0;
}
await new Promise((r) => process.stdout.write('', r));
process.exit(code);
