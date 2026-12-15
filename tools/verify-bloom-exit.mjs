#!/usr/bin/env node
/* tools/verify-bloom-exit.mjs — do the bloom tools keep the end of their
   output when it goes to a pipe?

   Node does not drain a piped stdout before process.exit(), so a tool that
   prints a long report and exits can lose its last lines, and the last lines
   are the verdict (see tools/bloom-exit.mjs). This checks three things.

     E1 STATIC, every tool in SCOPE:
          - it imports ./bloom-exit.mjs;
          - it defines no flushAndExit of its own;
          - every `process.exit(` left in it is on a line that carries the
            comment `bare exit:` (a declared exit before any output).
     E2 THE HELPER, on a real slow pipe: a fixture prints 200,001 numbered
        lines and a verdict, exits through flushAndExit, and is read through
        `| (sleep 2; cat)`. Every line and the verdict must arrive.
     E3 THE MUST-FAIL: the same fixture with a bare process.exit() must LOSE
        lines. If it loses none on this machine the control did not fire and
        the run fails, because E2 would then prove nothing.
     E4 (--tools) REAL TOOLS: each Node-only tool in TOOL_RUNS is run once
        to a file and once through the slow pipe. Byte counts and exit codes
        must be equal, and the last line must be the same line.

   Node only, no browser. E1-E3 take about ten seconds; --tools about two
   minutes. Not in CI.

   WHAT IT DOES NOT SHOW. E1 reads text: it cannot tell whether an exit is
   awaited by its caller, or whether a tool's last line is a verdict. E4 runs
   the passing path of each tool only, and most of those outputs are under
   the 64 KiB a pipe holds, where a bare exit loses nothing either; the row
   prints the size so that is visible. The browser gates are not run. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { flushAndExit } from './bloom-exit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const SCOPE = [
  /* large outputs */
  'verify-bloom-apex-mutants', 'verify-bloom-panel', 'bloom-smoke', 'verify-bloom-edge-profile',
  'verify-bloom-census-adjacency', 'diff-bloom-bytes', 'verify-bloom-design-file', 'bloom-wall-thickness',
  /* shard tools */
  'bloom-connectedness-shards', 'bloom-export-shards',
  /* instruments */
  'bloom-crowding', 'bloom-photo-census', 'bloom-plan-coverage', 'bloom-sagitta', 'bloom-self-intersection',
  'bloom-solid-angle-coverage',
  /* gates */
  'verify-bloom-arc-stability', 'verify-bloom-defaults-bar', 'verify-bloom-drag-preview', 'verify-bloom-grid',
  'verify-bloom-hole-rim', 'verify-bloom-infill-budget', 'verify-bloom-infill-margin', 'verify-bloom-leaf-decoupled',
  'verify-bloom-photo-subset', 'verify-bloom-rim-arc', 'verify-bloom-rim-owner', 'verify-bloom-sepal-decoupled',
  'verify-bloom-stem-channel', 'verify-bloom-stem-cut', 'verify-bloom-stem-nodes', 'verify-bloom-surface-offstation',
  'verify-bloom-tube', 'verify-bloom-layer-ring',
  /* had a helper of their own before */
  'verify-bloom-export', 'verify-bloom-connectedness', 'verify-bloom-frozen-bytes', 'bloom-combination-gate',
];

/* E4's rows: [label, argv]. Each runs in Node alone and passes on a clean tree. */
const TOOL_RUNS = [
  ['bloom-smoke --list', ['tools/bloom-smoke.mjs', '--list']],
  ['bloom-smoke --check', ['tools/bloom-smoke.mjs', '--check']],
  ['bloom-wall-thickness', ['tools/bloom-wall-thickness.mjs']],
  ['verify-bloom-census-adjacency', ['tools/verify-bloom-census-adjacency.mjs']],
  ['verify-bloom-rim-owner', ['tools/verify-bloom-rim-owner.mjs']],
  ['verify-bloom-arc-stability', ['tools/verify-bloom-arc-stability.mjs']],
  ['verify-bloom-stem-nodes', ['tools/verify-bloom-stem-nodes.mjs']],
  ['verify-bloom-stem-cut', ['tools/verify-bloom-stem-cut.mjs']],
  ['bloom-export-shards --negative-control', ['tools/bloom-export-shards.mjs', '--negative-control']],
  ['bloom-connectedness-shards --negative-control', ['tools/bloom-connectedness-shards.mjs', '--negative-control']],
];

const bad = [];
const say = (s) => console.log(s);

/* ---------------------------------------------------------------- E1 */
function staticFindings(name, src) {
  const out = [];
  if (!/^import \{[^}]*\bflushAndExit\b[^}]*\} from '\.\/bloom-exit\.mjs';/m.test(src)) out.push(`${name}: does not import flushAndExit from ./bloom-exit.mjs`);
  if (/function\s+flushAndExit\b/.test(src) || /\bflushAndExit\s*=\s*(async\b|\(|function\b)/.test(src)) out.push(`${name}: defines a flushAndExit of its own`);
  src.split('\n').forEach((line, i) => {
    if (line.includes('process.exit(') && !line.includes('bare exit:')) out.push(`${name}:${i + 1}: process.exit( with no "bare exit:" comment — ${line.trim().slice(0, 90)}`);
  });
  return out;
}
{
  let exits = 0, bare = 0;
  for (const name of SCOPE) {
    const file = path.join(HERE, name + '.mjs');
    if (!fs.existsSync(file)) { bad.push(`E1: ${name}.mjs is in SCOPE and is not in tools/`); continue; }
    const src = fs.readFileSync(file, 'utf8');
    for (const f of staticFindings(name, src)) bad.push('E1: ' + f);
    exits += src.split('flushAndExit(').length - 1;
    bare += src.split('\n').filter((l) => l.includes('process.exit(')).length;
  }
  /* the static check must be able to fail: three written-down sources */
  const ok0 = staticFindings('x', "import { flushAndExit } from './bloom-exit.mjs';\nawait flushAndExit(0);\n").length === 0;
  const f1 = staticFindings('x', "import { flushAndExit } from './bloom-exit.mjs';\nprocess.exit(1);\n").length === 1;
  const f2 = staticFindings('x', "async function flushAndExit(c) {}\nawait flushAndExit(0);\n").length === 2;
  const f3 = staticFindings('x', "import { flushAndExit } from './bloom-exit.mjs';\nprocess.exit(2); /* bare exit: nothing printed before it */\n").length === 0;
  if (!(ok0 && f1 && f2 && f3)) bad.push(`E1: the static check's own fixtures did not behave (clean ${ok0}, bare exit ${f1}, own helper ${f2}, declared bare ${f3})`);
  say(`E1 static: ${SCOPE.length} tools, ${exits} call(s) of flushAndExit, ${bare} declared bare exit(s), ${bad.length} finding(s)`);
}

/* ------------------------------------------------------------ E2, E3 */
const LINES = 200001;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-exit-'));
const fixture = (helper) => `${helper ? `import { flushAndExit } from ${JSON.stringify(path.join(HERE, 'bloom-exit.mjs'))};\n` : ''}
for (let i = 1; i <= ${LINES}; i++) console.log('line ' + i + ' of ${LINES} ' + 'x'.repeat(40));
console.log('VERDICT: PASS');
${helper ? 'await flushAndExit(3);' : 'process.exit(3);'}
`;
function slowPipe(argv, { cwd = ROOT, delay = 2 } = {}) {
  /* a real pipe whose reader does not read for `delay` seconds; bash's
     PIPESTATUS carries the tool's own exit code past `cat` */
  const cmd = `${argv.map((a) => `'${a.replace(/'/g, `'\\''`)}'`).join(' ')} 2>/dev/null | (sleep ${delay}; cat); exit \${PIPESTATUS[0]}`;
  const r = spawnSync('bash', ['-c', cmd], { cwd, maxBuffer: 1 << 30 });
  return { status: r.status, out: r.stdout };
}
const lastLine = (buf) => { const t = buf.toString('utf8').replace(/\n+$/, ''); return t.slice(t.lastIndexOf('\n') + 1); };
const lineCount = (buf) => { let n = 0; for (const b of buf) if (b === 10) n++; return n; };
{
  const good = path.join(tmp, 'drained.mjs'), raw = path.join(tmp, 'bare.mjs');
  fs.writeFileSync(good, fixture(true)); fs.writeFileSync(raw, fixture(false));
  const a = slowPipe([process.execPath, good]);
  const an = lineCount(a.out);
  const aOk = an === LINES + 1 && lastLine(a.out) === 'VERDICT: PASS' && a.status === 3;
  say(`E2 helper through a slow pipe: ${an.toLocaleString()} of ${(LINES + 1).toLocaleString()} lines, ${a.out.length.toLocaleString()} bytes, exit ${a.status}, last line "${lastLine(a.out).slice(0, 40)}" — ${aOk ? 'ok' : 'FAIL'}`);
  if (!aOk) bad.push(`E2: the helper lost output on a slow pipe (${an} of ${LINES + 1} lines, exit ${a.status})`);
  const b = slowPipe([process.execPath, raw]);
  const bn = lineCount(b.out);
  const fired = bn < LINES + 1 && lastLine(b.out) !== 'VERDICT: PASS';
  say(`E3 must-fail, a bare process.exit(): ${bn.toLocaleString()} of ${(LINES + 1).toLocaleString()} lines, ${b.out.length.toLocaleString()} bytes, exit ${b.status}, verdict ${lastLine(b.out) === 'VERDICT: PASS' ? 'printed' : 'LOST'} — ${fired ? 'the control fired' : 'THE CONTROL DID NOT FIRE'}`);
  if (!fired) bad.push('E3: a bare process.exit() lost nothing on this machine, so E2 proves nothing here');
}

/* ----------------------------------------------------------------- E4 */
if (process.argv.includes('--tools')) {
  say('E4 real tools, to a file and through the slow pipe:');
  for (const [label, argv] of TOOL_RUNS) {
    const file = path.join(tmp, 'out.txt');
    const fd = fs.openSync(file, 'w');
    const t0 = Date.now();
    const f = spawnSync(process.execPath, argv, { cwd: ROOT, stdio: ['ignore', fd, 'ignore'] });
    fs.closeSync(fd);
    const direct = fs.readFileSync(file);
    const p = slowPipe([process.execPath, ...argv]);
    /* byte counts, line counts, exit codes and the last line must all be equal.
       None of these tools prints a timing on stdout; one that starts to will
       fail here on its byte count, and the row then needs a mask. */
    const bytesEqual = direct.length === p.out.length;
    const same = bytesEqual && lineCount(direct) === lineCount(p.out) && f.status === p.status && lastLine(direct) === lastLine(p.out);
    say(`  ${same ? 'ok  ' : 'FAIL'} ${label}: file ${direct.length.toLocaleString()} B / ${lineCount(direct)} lines / exit ${f.status}; pipe ${p.out.length.toLocaleString()} B / ${lineCount(p.out)} lines / exit ${p.status}${bytesEqual ? '' : ' (byte counts differ)'}${direct.length > 65536 ? '' : ' (under 64 KiB)'} — ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    if (!same) bad.push(`E4: ${label} printed ${direct.length} bytes / ${lineCount(direct)} lines to a file and ${p.out.length} bytes / ${lineCount(p.out)} lines through the pipe (exit ${f.status} / ${p.status})`);
    if (f.status !== 0) bad.push(`E4: ${label} exited ${f.status} on this tree — the row is meant to be a passing run`);
  }
}

fs.rmSync(tmp, { recursive: true, force: true });
if (bad.length) { say(`\nBLOOM EXIT: FAIL — ${bad.length} finding(s):`); for (const b of bad) say('  ' + b); }
say(bad.length ? `BLOOM EXIT: FAIL (repeated) — ${bad.length} finding(s), listed above` : `BLOOM EXIT: PASS — ${SCOPE.length} tools exit through tools/bloom-exit.mjs; the helper keeps every line on a slow pipe and a bare exit does not${process.argv.includes('--tools') ? `; ${TOOL_RUNS.length} tools printed the same through a file and a pipe` : ''}`);
await flushAndExit(bad.length ? 1 : 0);
