#!/usr/bin/env node
/* make-seed.mjs — turn an export of the shared gallery into what Workers KV needs, and refuse anything the live
   endpoint would have refused.

     node tools/cloudflare/make-seed.mjs <export.json> [--out <dir>] [--merge <current-index.json>]
                                         [--claim-token-env <VAR>]

   <export.json>   what GET /api/designs (or /.netlify/functions/designs) returns, { "designs": [...] }, or a bare array.
   --out           where to write (default tools/cloudflare/out/, which git ignores). Two files:
                     kv-bulk.json     for `wrangler kv bulk put` (the index, and a tok:<id> record per design if --claim-token-env)
                     index.value.json the one value the dashboard's "Add entry" box takes for the key `index`
   --merge         the index that is ALREADY in the namespace (`wrangler kv key get index ...` output): designs in it are kept,
                   designs from the export are added when their id is not there yet. Without it the import REPLACES the index.
   --claim-token-env VAR
                   read an owner token from the environment variable VAR and write it as the owner of every imported design,
                   so that browser can delete them (see docs/cloudflare-move.md, step "owner tokens"). The token is never
                   printed; it lands only in kv-bulk.json, which is why that file is written outside git's view.

   Every record is run through the SAME validators the endpoint uses (api-lib/designs-core.mjs), so a seed that this tool
   accepts is one a visitor could have saved. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validParams, sanitizeName, byteLength, MAX_RECORD_BYTES, MAX_TOTAL_SAVES, MIN_TOKEN_LEN, MAX_TOKEN_LEN } from '../../api-lib/designs-core.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const input = args.find((a, i) => !a.startsWith('--') && !['--out', '--merge', '--claim-token-env'].includes(args[i - 1]));
if (!input) { console.error('usage: make-seed.mjs <export.json> [--out dir] [--merge current-index.json] [--claim-token-env VAR]'); process.exit(2); }
const outDir = path.resolve(flag('--out') || path.join(HERE, 'out'));

const asList = (raw, what) => {
  const v = JSON.parse(fs.readFileSync(raw, 'utf8'));
  const list = Array.isArray(v) ? v : v && v.designs;
  if (!Array.isArray(list)) { console.error(`${what}: neither an array nor { "designs": [...] }`); process.exit(1); }
  return list;
};

const problems = [];
const check = (r, i) => {
  const where = `design ${i + 1}${r && r.name ? ` (${JSON.stringify(r.name)})` : ''}`;
  if (!r || typeof r !== 'object') return problems.push(`${where}: not an object`);
  if (typeof r.id !== 'string' || !/^[0-9a-f]{32}$/.test(r.id)) problems.push(`${where}: id is not 32 hex characters`);
  if (typeof r.name !== 'string' || !r.name || sanitizeName(r.name) !== r.name) problems.push(`${where}: name would be changed by the endpoint's sanitiser`);
  if (!Number.isFinite(r.ts)) problems.push(`${where}: ts is not a number`);
  if (!validParams(r.params)) problems.push(`${where}: params fail the endpoint's validation`);
  if (r && byteLength(JSON.stringify({ id: r.id, name: r.name, ts: r.ts, params: r.params })) > MAX_RECORD_BYTES) problems.push(`${where}: over ${MAX_RECORD_BYTES} bytes`);
};

const incoming = asList(input, input);
incoming.forEach(check);
let index = [];
if (flag('--merge')) { index = asList(path.resolve(flag('--merge')), '--merge'); index.forEach((r, i) => check(r, i)); }
const have = new Set(index.map((r) => r.id));
const dupes = new Set();
let added = 0;
for (const r of incoming) {
  if (have.has(r.id)) { dupes.add(r.id); continue; }
  have.add(r.id); index.push({ id: r.id, name: r.name, ts: r.ts, params: r.params }); added++;
}
if (index.length > MAX_TOTAL_SAVES) problems.push(`${index.length} designs: over the ${MAX_TOTAL_SAVES} the gallery accepts`);
if (problems.length) { console.error('REFUSED, nothing written:\n  ' + problems.join('\n  ')); process.exit(1); }

const bulk = [{ key: 'index', value: JSON.stringify(index) }];
let claimed = 0;
if (flag('--claim-token-env')) {
  const t = process.env[flag('--claim-token-env')] || '';
  if (t.length < MIN_TOKEN_LEN || t.length > MAX_TOKEN_LEN) { console.error(`--claim-token-env: ${flag('--claim-token-env')} is not set to a token of ${MIN_TOKEN_LEN}-${MAX_TOKEN_LEN} characters`); process.exit(1); }
  for (const r of incoming) { bulk.push({ key: 'tok:' + r.id, value: JSON.stringify({ token: t }) }); claimed++; }
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'kv-bulk.json'), JSON.stringify(bulk));
fs.writeFileSync(path.join(outDir, 'index.value.json'), JSON.stringify(index));
console.log(`index: ${index.length} designs (${added} from the export${dupes.size ? `, ${dupes.size} already present and kept` : ''}), ${byteLength(JSON.stringify(index))} bytes`);
console.log(`owner tokens written: ${claimed}${claimed ? '' : ' (none: these designs can only be removed by editing the index; see the doc)'}`);
console.log(`wrote ${path.join(outDir, 'kv-bulk.json')} and ${path.join(outDir, 'index.value.json')}`);
