#!/usr/bin/env node
/* verify-mega.mjs — the gate for what was built on the pattern core (tools/draper/MEGA-PLAN.md): piece-making operations, blocks,
   fit corrections, rules, layout, instructions and the rest. Node only; the page is driven by tools/draper/e2e-mega.mjs.

     node tools/draper/verify-mega.mjs               every file in tools/draper/checks/
     node tools/draper/verify-mega.mjs --only=make   one of them

   A check file exports default async ({ ok, near, throws, load, REPO, fixture }) and names its checks with a letter and a number. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..'), only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const results = [];
const ok = (cond, name, more = '') => { results.push({ name, ok: !!cond }); if (!cond || !process.env.DRAPER_QUIET) console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${more !== '' && !cond ? `  [${more}]` : ''}`); return !!cond; };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const throws = (f, re) => { try { f(); return false; } catch (e) { return e.name === 'DraperError' && (!re || re.test(e.message)); } };
const load = (n) => import(pathToFileURL(path.join(REPO, 'draper', n)).href);
const fixture = (n) => fs.readFileSync(path.join(HERE, n), 'utf8');
const files = fs.readdirSync(path.join(HERE, 'checks')).filter((f) => f.endsWith('.mjs') && (!only || only.split(',').includes(f.replace(/\.mjs$/, '')))).sort();
for (const f of files) { const m = await import(pathToFileURL(path.join(HERE, 'checks', f)).href); try { await m.default({ ok, near, throws, load, REPO, fixture }); } catch (e) { ok(false, `${f} ran to its end`, e.stack || String(e)); } }
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} passed, ${bad.length} failed`); for (const b of bad) console.log(`  ${b.name}`);
process.exit(bad.length || !results.length ? 1 : 0);
