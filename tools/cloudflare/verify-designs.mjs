#!/usr/bin/env node
/* verify-designs.mjs — the gallery endpoint behaves the same on both hosts, and the rules are the rules.

     node tools/cloudflare/verify-designs.mjs [--base <git ref>]

   Node only, no install. Drives api-lib/designs-core.mjs and BOTH adapters (functions/api/designs.js on a fake Workers KV,
   netlify/functions/designs.mjs on a fake Netlify Blobs) through one script of requests, and requires every status and body
   to agree. The script covers each rule the endpoint has: list, save, name sanitising, the parameter shape, the record size,
   the owner token, the per-client rate limit and its window, the 500 cap, delete and its gate, a design with no token on file
   (an imported one), and the methods it refuses.

   --base <ref>  also loads netlify/functions/designs.mjs as it was at <ref> (the function before it was split into
                 core + adapter) and requires the same script to give the same answers: the proof that the Netlify side did not
                 change. Skipped, and said so, when no ref is given. Run it as:  --base origin/main  (before the split landed).

   Falsifiable: dropping the owner-token compare, the rate-limit test or the record cap, widening the cap, un-sanitising the name, or
   dropping the KV expiry each turns it red (tried by hand, one line each, in api-lib/designs-core.mjs and functions/api/designs.js). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import module from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const base = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : null;

let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) { passed++; } else { failed++; console.error('  FAIL ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}\n       got      ${JSON.stringify(a)}\n       expected ${JSON.stringify(b)}`);

// ---- fakes -----------------------------------------------------------------------------------------------------------
class FakeKV {            // Workers KV: values are STRINGS, expiry is a hint we record
  constructor() { this.m = new Map(); this.ttl = new Map(); this.writes = 0; }
  async get(k, opts) { const v = this.m.get(k); if (v === undefined) return null; return opts && opts.type === 'json' ? JSON.parse(v) : v; }
  async put(k, v, opts) { if (typeof v !== 'string') throw new Error('KV put takes a string'); if (opts && opts.expirationTtl !== undefined && opts.expirationTtl < 60) throw new Error('KV: expirationTtl under 60'); this.m.set(k, v); this.writes++; if (opts && opts.expirationTtl) this.ttl.set(k, opts.expirationTtl); }
  async delete(k) { this.m.delete(k); this.ttl.delete(k); }
}
class FakeBlobs {         // Netlify Blobs
  constructor() { this.m = new Map(); }
  async get(k, opts) { const v = this.m.get(k); return v === undefined ? null : (opts && opts.type === 'json' ? JSON.parse(v) : v); }
  async setJSON(k, v) { this.m.set(k, JSON.stringify(v)); }
  async delete(k) { this.m.delete(k); }
}

// '@netlify/blobs' resolves to a fake whose store the test swaps in per run.
module.register('data:text/javascript,' + encodeURIComponent(`
  export async function resolve(spec, ctx, next) { return spec === '@netlify/blobs' ? { url: 'fake-netlify-blobs:x', shortCircuit: true } : next(spec, ctx); }
  export async function load(url, ctx, next) { return url === 'fake-netlify-blobs:x' ? { format: 'module', shortCircuit: true, source: 'export const getStore = (o) => globalThis.__fakeGetStore(o);' } : next(url, ctx); }
`), import.meta.url);

const { handleDesigns, RATE_MAX, RATE_WINDOW_MS, MAX_NAME_LEN, MAX_TOTAL_SAVES, MAX_RECORD_BYTES } = await import(pathToFileURL(path.join(REPO, 'api-lib/designs-core.mjs')));
const pages = await import(pathToFileURL(path.join(REPO, 'functions/api/designs.js')));
const netlifyNew = await import(pathToFileURL(path.join(REPO, 'netlify/functions/designs.mjs')));
let netlifyOld = null;
if (base) {
  const src = execFileSync('git', ['show', `${base}:netlify/functions/designs.mjs`], { cwd: REPO, encoding: 'utf8' });
  const tmp = path.join(os.tmpdir(), `designs-old-${process.pid}.mjs`);
  fs.writeFileSync(tmp, src);
  netlifyOld = await import(pathToFileURL(tmp));
}

// ---- hosts: each is { name, call(req), ip(n) -> headers, store peek } ------------------------------------------------
const mkHosts = () => {
  const hosts = [];
  const kv = new FakeKV();
  hosts.push({
    name: 'pages', kv,
    call: (req) => pages.onRequest({ request: req, env: { FLOWER_DESIGNS: kv } }),
    ipHeaders: (n) => ({ 'cf-connecting-ip': `203.0.113.${n}` }),
    keys: () => [...kv.m.keys()],
    seedIndex: (idx) => kv.m.set('index', JSON.stringify(idx)),
    seedTok: (id, t) => kv.m.set('tok:' + id, JSON.stringify({ token: t })),
  });
  for (const [name, mod] of [['netlify', netlifyNew], ...(netlifyOld ? [['netlify-before-split', netlifyOld]] : [])]) {
    const b = new FakeBlobs();
    hosts.push({
      name, blobs: b,
      call: (req) => { globalThis.__fakeGetStore = () => b; return mod.default(req); },
      ipHeaders: (n) => ({ 'x-nf-client-connection-ip': `203.0.113.${n}` }),
      keys: () => [...b.m.keys()],
      seedIndex: (idx) => b.m.set('index', JSON.stringify(idx)),
      seedTok: (id, t) => b.m.set('tok:' + id, JSON.stringify({ token: t })),
    });
  }
  return hosts;
};

const URL0 = 'https://example.test/api/designs';
const params = (extra = {}) => ({ petalCount: 8, width: 0.9, tipStyle: 'clean', autoRotate: true, ...extra });
const post = (h, body, ip = 1, raw) => h.call(new Request(URL0, { method: 'POST', headers: { 'content-type': 'application/json', ...h.ipHeaders(ip) }, body: raw !== undefined ? raw : JSON.stringify(body) }));
const get = (h) => h.call(new Request(URL0, { headers: h.ipHeaders(9) }));
const del = (h, id, token) => h.call(new Request(URL0 + (id === null ? '' : '?id=' + encodeURIComponent(id)), { method: 'DELETE', headers: { ...(token ? { 'x-owner-token': token } : {}), ...h.ipHeaders(9) } }));
const norm = async (res) => { const t = await res.text(); let b; try { b = JSON.parse(t); } catch { b = t; } return { status: res.status, ct: res.headers.get('content-type'), cc: res.headers.get('cache-control'), body: b }; };
const scrub = (n) => { const s = JSON.stringify(n.body).replace(/[0-9a-f]{32}/g, '<id>').replace(/"ts":\d+/g, '"ts":0'); return { ...n, body: JSON.parse(s) }; };

// ---- the script: returns a list of [label, normalised answer] for one host --------------------------------------------
async function script(h) {
  const out = []; const rec = async (label, p) => out.push([label, scrub(await norm(await p))]);
  const TOKEN = 'owner-token-aaaa', OTHER = 'someone-elses-tok';
  await rec('list empty', get(h));
  await rec('save', post(h, { name: 'First', params: params(), ownerToken: TOKEN }));
  const idx = JSON.parse((await (await get(h)).text())).designs;
  ok(idx.length === 1 && idx[0].name === 'First' && !JSON.stringify(idx).includes(TOKEN), `${h.name}: the list holds the save and never the token`);
  const id = idx[0].id;
  ok(/^[0-9a-f]{32}$/.test(id), `${h.name}: id is 32 hex chars`);
  ok(h.keys().includes('tok:' + id), `${h.name}: the token is stored under tok:<id>`);
  await rec('list one', get(h));
  await rec('bad json', post(h, null, 1, '{nope'));
  await rec('no name', post(h, { name: '   ', params: params(), ownerToken: TOKEN }));
  await rec('name not a string', post(h, { name: 5, params: params(), ownerToken: TOKEN }));
  await rec('params missing', post(h, { name: 'x', ownerToken: TOKEN }));
  await rec('params array', post(h, { name: 'x', params: [1], ownerToken: TOKEN }));
  await rec('params empty', post(h, { name: 'x', params: {}, ownerToken: TOKEN }));
  await rec('params nested', post(h, { name: 'x', params: { a: { b: 1 } }, ownerToken: TOKEN }));
  await rec('params null value', post(h, { name: 'x', params: { a: null }, ownerToken: TOKEN }));
  await rec('params non-alnum key', post(h, { name: 'x', params: { 'a-b': 1 }, ownerToken: TOKEN }));
  await rec('params long key', post(h, { name: 'x', params: { ['k'.repeat(41)]: 1 }, ownerToken: TOKEN }));
  await rec('params long string', post(h, { name: 'x', params: { a: 's'.repeat(301) }, ownerToken: TOKEN }));
  await rec('params 201 keys', post(h, { name: 'x', params: Object.fromEntries(Array.from({ length: 201 }, (_, i) => ['k' + i, i])), ownerToken: TOKEN }));
  await rec('params Infinity', post(h, { name: 'x', params: { a: 1e999 }, ownerToken: TOKEN }, 1, '{"name":"x","params":{"a":1e999},"ownerToken":"owner-token-aaaa"}'));
  await rec('token missing', post(h, { name: 'x', params: params() }));
  await rec('token short', post(h, { name: 'x', params: params(), ownerToken: '1234567' }));
  await rec('record too big', post(h, { name: 'x', params: Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['k' + i, 's'.repeat(250)])), ownerToken: TOKEN }));
  const sane = await post(h, { name: '  <b>Rose</b>\n\t  garden ' + 'z'.repeat(80), params: params(), ownerToken: OTHER }, 2);
  const sb = (await sane.json()).design;
  ok(sb.name === 'bRose/b garden ' + 'z'.repeat(MAX_NAME_LEN - 'bRose/b garden '.length) && sb.name.length === MAX_NAME_LEN, `${h.name}: name sanitised (no < >, control chars to a space, whitespace collapsed, capped at ${MAX_NAME_LEN}): ${JSON.stringify(sb.name)}`);
  // delete gate
  await rec('delete no id', del(h, null, TOKEN));
  await rec('delete no token', del(h, id, null));
  await rec('delete wrong token', del(h, id, OTHER));
  await rec('delete unknown id', del(h, 'f'.repeat(32), TOKEN));
  ok(JSON.parse(await (await get(h)).text()).designs.length === 2, `${h.name}: refused deletes removed nothing`);
  await rec('delete mine', del(h, id, TOKEN));
  ok(!h.keys().includes('tok:' + id), `${h.name}: delete removes the token record`);
  ok(JSON.parse(await (await get(h)).text()).designs.every((d) => d.id !== id), `${h.name}: delete removes the design`);
  await rec('delete again', del(h, id, TOKEN));
  // an imported design has no token on file: nobody can delete it through the endpoint
  const imported = { id: 'a'.repeat(32), name: 'imported', ts: 1, params: params() };
  h.seedIndex([...JSON.parse(await (await get(h)).text()).designs, imported]);
  await rec('delete imported (no token on file)', del(h, imported.id, TOKEN));
  await rec('delete imported with empty-ish token', del(h, imported.id, 'undefined'));
  h.seedTok(imported.id, 'claimed-by-me-123');
  await rec('delete imported once claimed', del(h, imported.id, 'claimed-by-me-123'));
  // methods
  for (const m of ['PUT', 'PATCH']) await rec('method ' + m, h.call(new Request(URL0, { method: m, headers: h.ipHeaders(9), body: '{}' })));
  // rate limit: RATE_MAX saves per client, the next is refused, another client is unaffected
  for (let i = 1; i <= RATE_MAX + 1; i++) await rec('rate save ' + i, post(h, { name: 'r' + i, params: params(), ownerToken: TOKEN }, 5));
  await rec('rate other client', post(h, { name: 'other', params: params(), ownerToken: TOKEN }, 6));
  // the cap
  h.seedIndex(Array.from({ length: MAX_TOTAL_SAVES }, (_, i) => ({ id: i.toString(16).padStart(32, '0'), name: 'n' + i, ts: i, params: params() })));
  await rec('gallery full', post(h, { name: 'late', params: params(), ownerToken: TOKEN }, 7));
  return out;
}

const hosts = mkHosts();
const results = {};
for (const h of hosts) { results[h.name] = await script(h); }
const ref = results[hosts[0].name];
console.log(`script: ${ref.length} recorded answers per host; hosts: ${hosts.map((h) => h.name).join(', ')}`);
for (const h of hosts.slice(1)) {
  ok(results[h.name].length === ref.length, `${h.name}: same number of answers`);
  ref.forEach(([label, a], i) => eq(results[h.name][i] && results[h.name][i][1], a, `${h.name} answers '${label}' as ${hosts[0].name} does`));
}
// spot-check the recorded answers say what the rules say (so "they agree" cannot mean "they agree on nonsense")
const A = Object.fromEntries(ref);
const want = { 'list empty': 200, 'save': 201, 'list one': 200, 'bad json': 400, 'no name': 400, 'name not a string': 400, 'params missing': 400, 'params array': 400, 'params empty': 400, 'params nested': 400, 'params null value': 400, 'params non-alnum key': 400, 'params long key': 400, 'params long string': 400, 'params 201 keys': 400, 'params Infinity': 400, 'token missing': 400, 'token short': 400, 'record too big': 413, 'delete no id': 400, 'delete no token': 403, 'delete wrong token': 403, 'delete unknown id': 403, 'delete mine': 200, 'delete again': 403, 'delete imported (no token on file)': 403, 'delete imported with empty-ish token': 403, 'delete imported once claimed': 200, 'method PUT': 405, 'method PATCH': 405, 'rate other client': 201, 'gallery full': 507 };
for (const [k, s] of Object.entries(want)) ok(A[k] && A[k].status === s, `'${k}' is ${s} (got ${A[k] && A[k].status})`);
for (let i = 1; i <= RATE_MAX; i++) ok(A['rate save ' + i].status === 201, `rate save ${i} is 201`);
ok(A['rate save ' + (RATE_MAX + 1)].status === 429, `save ${RATE_MAX + 1} from one client is 429`);
ok(A['list empty'].ct === 'application/json' && A['list empty'].cc === 'no-store', 'responses are application/json, no-store');
ok(MAX_RECORD_BYTES === 8192, 'record cap still 8 KB');

// ---- the Pages adapter on its own ------------------------------------------------------------------------------------
{
  const noBinding = await pages.onRequest({ request: new Request(URL0), env: {} });
  ok(noBinding.status === 503, 'no KV binding: 503 with a plain message, not a crash');
  const kv = new FakeKV();
  const call = (ip, body) => pages.onRequest({ request: new Request(URL0, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), env: { FLOWER_DESIGNS: kv } });
  await call('198.51.100.7', { name: 'a', params: params(), ownerToken: 'tok-12345678' });
  const rlKeys = [...kv.m.keys()].filter((k) => k.startsWith('rl:'));
  ok(rlKeys.length === 1 && !rlKeys[0].includes('198.51.100.7') && /^rl:[0-9a-f]{32}$/.test(rlKeys[0]), 'rate-limit key is a hash, not the address: ' + rlKeys[0]);
  const ttl = kv.ttl.get(rlKeys[0]);
  ok(ttl >= 60 && ttl <= 3600, `rate-limit record expires with its window (ttl ${ttl}s, KV minimum 60)`);
  const noIp = await pages.onRequest({ request: new Request(URL0, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'b', params: params(), ownerToken: 'tok-12345678' }) }), env: { FLOWER_DESIGNS: kv } });
  ok(noIp.status === 201, 'no client address at all still saves (one shared bucket, as on Netlify)');
}

// ---- the window, driven through the core with a clock ---------------------------------------------------------------
{
  const m = new Map();
  const store = { getJSON: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), setJSON: async (k, v) => { m.set(k, JSON.stringify(v)); }, delete: async (k) => { m.delete(k); } };
  const save = (now) => handleDesigns(new Request(URL0, { method: 'POST', body: JSON.stringify({ name: 'w', params: params(), ownerToken: 'tok-12345678' }) }), { store, clientId: 'c', now });
  const t0 = 1_000_000;
  for (let i = 0; i < RATE_MAX; i++) await save(t0 + i);
  ok((await save(t0 + RATE_WINDOW_MS)).status === 429, 'still limited at exactly the end of the window');
  ok((await save(t0 + RATE_WINDOW_MS + 1)).status === 201, 'allowed again once the window has passed');
  const e = new Map(); const bad = { getJSON: async () => { throw new Error('boom'); }, setJSON: async () => {}, delete: async () => {} };
  const r = await handleDesigns(new Request(URL0), { store: bad, clientId: 'c' });
  ok(r.status === 500 && (await r.json()).error === 'Server error.', 'a storage failure is a 500 with no detail');
}

console.log(failed ? `\nFAILED: ${failed} of ${passed + failed} checks` : `\nPASS: ${passed} checks`);
process.exit(failed ? 1 : 0);
