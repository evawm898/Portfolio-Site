/* hand-build-file.mjs — the one owner of hand-build.js's text and of /hand's code fingerprint. Used by
   tools/pwa/build-offline-manifest.mjs (writes and checks the committed file) and tools/stamp-build.mjs (deploy time). */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

export const BUILD_FILE = 'hand-build.js';
/* /hand's own files at the repository root: what the page loads that belongs to it. Not the marker itself, and not the
   scoring pins (the gate's, never loaded by the page). */
const OWN = /^hand[\w-]*\.(html|css|js|json|webmanifest)$/;
const NOT_LOADED = new Set([BUILD_FILE, 'hand-scoring-pins.js']);

/* A new file counts before it is committed: otherwise the fingerprint written beside it is stale the moment it is. */
export function handFiles(repo) {
  let names;
  try { names = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0'); }
  catch { names = fs.readdirSync(repo); }
  return names.filter((n) => OWN.test(n) && !NOT_LOADED.has(n) && fs.existsSync(path.join(repo, n))).sort();
}
export function codeOf(repo) {
  const h = crypto.createHash('sha256');
  for (const f of handFiles(repo)) h.update(`${f}\0`).update(fs.readFileSync(path.join(repo, f))).update('\0');
  return h.digest('hex').slice(0, 12);
}
/* The committed record: codeAt is when the fingerprint last changed, so a host that stamps nothing still gives a date. */
export function committedBuild(repo, now = new Date()) {
  const code = codeOf(repo);
  let old = null;
  try { old = JSON.parse(/^export const BUILD = (\{.*\});$/m.exec(fs.readFileSync(path.join(repo, BUILD_FILE), 'utf8'))[1]); } catch { /* none yet */ }
  return { code, codeAt: old && old.code === code && old.codeAt ? old.codeAt : now.toISOString() };
}
export function renderBuild({ code, codeAt = null, commit = null, builtAt = null, host = null }) {
  return `/* hand-build.js — which build of /hand this is. GENERATED, do not edit (docs/hand-build-marker-plan.md).
   code / codeAt: written by tools/pwa/build-offline-manifest.mjs. commit / builtAt / host: filled at deploy by tools/stamp-build.mjs. */
export const BUILD = ${JSON.stringify({ code, codeAt, commit, builtAt, host })};
`;
}
