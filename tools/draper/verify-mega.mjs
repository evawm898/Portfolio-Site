#!/usr/bin/env node
/* verify-mega.mjs — the gate for what was built on the pattern core (tools/draper/MEGA-PLAN.md): piece-making operations, blocks,
   fit corrections, rules, layout, instructions and the rest. Node only; the page is driven by tools/draper/e2e-mega.mjs.

     node tools/draper/verify-mega.mjs                         every file in tools/draper/checks/
     node tools/draper/verify-mega.mjs --only=make             one of them (a comma list is taken)
     node tools/draper/verify-mega.mjs --negative-control      every mutant in tools/draper/mutants/ must turn the checks it names red
     node tools/draper/verify-mega.mjs --negative-control --only=nest          one check file's mutants
     node tools/draper/verify-mega.mjs --negative-control --mutant=id,id       some mutants

   A check file exports default async ({ ok, near, throws, load, REPO, SRC, fixture }) and names its checks with a letter and a number.
   `load(n)` imports draper/<n>; SRC is the directory it imports from. A check that reads a module's text reads it from SRC, so that a
   mutated copy is what it reads.

   THE NEGATIVE CONTROL. tools/draper/mutants/<name>.mjs holds the mutants for tools/draper/checks/<name>.mjs:
     export default [{ id, file: 'nest.js', from: '…', to: '…', breaks: ['N3 '], mayAlso: [], why: '…' }]
   `file` is a module in draper/ (or '../draper.js', '../draper.css', '../draper.html', the page's own files beside it); `from` must occur exactly once in it; `breaks` and `mayAlso` name checks, whole or by the start of
   the name ("N3 "). For each mutant draper/ is copied to its own new directory (Node keeps a module by its address, so a directory
   used twice would serve the first mutant again), the edit is made in the copy, and the check file is run on it in its own process.
   A mutants file may also `export const clock = ['L23 ']`: checks that hold a time limit. Several mutants run at once here, so such
   a check can go red on a busy machine whatever the mutant is; one that does is not held against a mutant that did not name it.
   (A mutant that names a clock check in `breaks` must still turn it red.)
   A mutant is CAUGHT when the edit applied, every entry of `breaks` has a red check, and no check outside `breaks` and `mayAlso` is
   red. A check file that throws is one red check, "<file> ran to its end", and nothing more: a mutant that only crashes the file is
   not caught. Before any mutant runs, every anchor is counted and every name is looked up in the unmutated run. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..'), args = process.argv.slice(2);
const flag = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3), only = flag('only');
const SRC = process.env.DRAPER_SRC || path.join(REPO, 'draper');        // the negative control points this at a mutated copy
const checkFiles = () => fs.readdirSync(path.join(HERE, 'checks')).filter((f) => f.endsWith('.mjs') && (!only || only.split(',').includes(f.replace(/\.mjs$/, '')))).sort();

async function gate() {
  const results = [];
  const ok = (cond, name, more = '') => { results.push({ name, ok: !!cond }); if (!cond || !process.env.DRAPER_QUIET) console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${more !== '' && !cond ? `  [${more}]` : ''}`); return !!cond; };
  const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
  const throws = (f, re) => { try { f(); return false; } catch (e) { return e.name === 'DraperError' && (!re || re.test(e.message)); } };
  const load = (n) => import(pathToFileURL(path.join(SRC, n)).href);
  const fixture = (n) => fs.readFileSync(path.join(HERE, n), 'utf8');
  for (const f of checkFiles()) { const m = await import(pathToFileURL(path.join(HERE, 'checks', f)).href); try { await m.default({ ok, near, throws, load, REPO, SRC, fixture }); } catch (e) { ok(false, `${f} ran to its end`, e.stack || String(e)); } }
  const bad = results.filter((r) => !r.ok);
  if (process.env.DRAPER_RESULTS) fs.writeFileSync(process.env.DRAPER_RESULTS, JSON.stringify(results));     // read by the negative control
  console.log(`\n${results.length - bad.length} passed, ${bad.length} failed`); for (const b of bad) console.log(`  ${b.name}`);
  process.exit(bad.length || !results.length ? 1 : 0);
}

/* one run of one check file in its own process, on the modules in `src`; the answer is every check's name and whether it passed */
function runChecks(name, src, timeout = 120000) {
  const out = path.join(os.tmpdir(), `draper-mega-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  return new Promise((done) => {
    const k = spawn(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), `--only=${name}`], { env: { ...process.env, DRAPER_SRC: src, DRAPER_QUIET: '1', DRAPER_RESULTS: out }, timeout, stdio: 'ignore' });
    k.on('close', (code, signal) => { let r = null; try { r = JSON.parse(fs.readFileSync(out, 'utf8')); fs.rmSync(out); } catch { /* the run did not reach its end: timed out or died */ } done({ results: r, code, signal }); });
  });
}
const PAGE_FILES = ['draper.js', 'draper.css', 'draper.html'];      // beside draper/: a check reads them as SRC/../<name>, a mutant names them '../<name>'
const matches = (entry, name) => name === entry || name.startsWith(entry);

async function negativeControl() {
  const want = flag('mutant') ? flag('mutant').split(',') : null, names = checkFiles().map((f) => f.replace(/\.mjs$/, ''));
  const sets = [], none = [];
  for (const n of names) {
    const at = path.join(HERE, 'mutants', `${n}.mjs`);
    if (!fs.existsSync(at)) { none.push(n); continue; }
    { const mod = await import(pathToFileURL(at).href); sets.push({ name: n, mutants: mod.default, clock: mod.clock || [] }); }      // clock: checks that read the clock (see below)
  }
  // every mutant is checked before any runs, the ones this run leaves out too: a stale anchor or name inside a skipped mutant is the one nobody sees
  const refuse = [], ids = new Set();
  for (const s of sets) {
    const base = await runChecks(s.name, path.join(REPO, 'draper'));
    if (!base.results) { refuse.push(`${s.name}: the unmutated run did not reach its end`); continue; }
    const red = base.results.filter((r) => !r.ok).map((r) => r.name); if (red.length) refuse.push(`${s.name}: the unmutated run is red: ${red.join('; ')}`);
    s.known = base.results.map((r) => r.name);
    for (const m of s.mutants) {
      const tag = `${s.name}/${m.id}`;
      for (const k of ['id', 'file', 'from', 'to', 'why']) if (typeof m[k] !== 'string' || (k !== 'to' && !m[k])) refuse.push(`${tag}: no ${k}`);
      if (!Array.isArray(m.breaks) || !m.breaks.length) refuse.push(`${tag}: breaks names nothing`);
      if (ids.has(m.id)) refuse.push(`${tag}: the id is used twice`); ids.add(m.id);
      if (m.from === m.to) refuse.push(`${tag}: the edit changes nothing`);
      const file = path.join(REPO, 'draper', m.file || '');
      if (!m.file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { refuse.push(`${tag}: no module draper/${m.file}`); continue; }
      const n = fs.readFileSync(file, 'utf8').split(m.from).length - 1; if (n !== 1) refuse.push(`${tag}: the anchor occurs ${n} times in draper/${m.file}: ${String(m.from).slice(0, 70)}`);
      for (const e of [...(m.breaks || []), ...(m.mayAlso || [])]) if (!s.known.some((k) => matches(e, k))) refuse.push(`${tag}: no check is named "${e}"`);
    }
  }
  if (want) for (const w of want) if (!ids.has(w)) refuse.push(`--mutant=${w}: no such mutant`);
  if (refuse.length) { console.log(`REFUSED, nothing was run:\n${refuse.map((r) => `  ${r}`).join('\n')}`); process.exit(2); }

  const todo = sets.flatMap((s) => s.mutants.filter((m) => !want || want.includes(m.id)).map((m) => ({ s, m }))), total = sets.reduce((n, s) => n + s.mutants.length, 0);
  let caught = 0, next = 0; const lines = [];
  const one = async ({ s, m }, i) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'draper-mutant-')), src = path.join(dir, 'draper');
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}'); fs.cpSync(path.join(REPO, 'draper'), src, { recursive: true }); for (const f of PAGE_FILES) if (fs.existsSync(path.join(REPO, f))) fs.copyFileSync(path.join(REPO, f), path.join(dir, f));
    const at = path.join(src, m.file), before = fs.readFileSync(at, 'utf8'), after = before.replace(m.from, () => m.to); fs.writeFileSync(at, after);
    const run = after === before ? { results: null } : await runChecks(s.name, src);
    fs.rmSync(dir, { recursive: true, force: true });
    const red = run.results ? run.results.filter((r) => !r.ok).map((r) => r.name) : [];
    const missed = m.breaks.filter((e) => !red.some((k) => matches(e, k))), extra = red.filter((k) => ![...m.breaks, ...(m.mayAlso || []), ...s.clock].some((e) => matches(e, k)));
    const fault = after === before ? 'the edit did not apply' : !run.results ? `the run did not reach its end (${run.signal || `exit ${run.code}`})` : missed.length ? `stayed green: ${missed.join(', ')}` : extra.length ? `red outside its claim: ${extra.join('; ')}` : '';
    if (!fault) caught++;
    const short = (k) => (/^\S+ ran to its end$/.test(k) ? k : k.split(' ')[0]);
    lines[i] = `${fault ? (missed.length && !extra.length ? 'MISSED' : 'BAD   ') : 'caught'} ${s.name}/${m.id}  (draper/${m.file})  red: ${red.map(short).join(' ') || 'nothing'}${fault ? `\n         ${fault}` : ''}`;
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length)) }, async () => { while (next < todo.length) { const i = next++; await one(todo[i], i); } }));
  console.log(lines.join('\n'));
  console.log(`\nper check file: ${sets.map((s) => `${s.name} ${s.mutants.length}`).join(', ')}`);
  if (none.length) console.log(`no mutants yet: ${none.join(', ')}`);
  if (todo.length !== total) console.log(`A SUBSET: ${todo.length} of ${total} mutants were run`);
  console.log(`${caught} of ${todo.length} caught`);
  process.exit(caught === todo.length && todo.length ? 0 : 1);
}

if (args.includes('--negative-control')) await negativeControl(); else await gate();
