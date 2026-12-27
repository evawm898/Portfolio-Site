#!/usr/bin/env node
/* stamp-build.mjs — the deploy-time build step: writes the commit and the time into hand-build.js, so /hand can say
   which version it is. Run by the HOST, never committed.

     Netlify            netlify.toml [build] command
     Cloudflare Pages   the project's "Build command" (dashboard): node tools/stamp-build.mjs
     by hand            node tools/stamp-build.mjs [--root <dir>]

   It reads the host's own variables (CF_PAGES_COMMIT_SHA, COMMIT_REF), falls back to git, keeps the committed `code`
   fingerprint, and moves the offline manifest's entry for hand-build.js so a saved offline copy refetches it.
   IT NEVER FAILS A DEPLOY: anything wrong is a warning and exit 0, and the page then says the commit is not stamped. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BUILD_FILE, renderBuild } from './hand-build-file.mjs';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

export function identify(env, repo) {
  if (env.CF_PAGES_COMMIT_SHA) return { commit: env.CF_PAGES_COMMIT_SHA, host: 'Cloudflare Pages' };
  if (env.COMMIT_REF) return { commit: env.COMMIT_REF, host: env.CONTEXT && env.CONTEXT !== 'production' ? `Netlify ${env.CONTEXT}` : 'Netlify' };
  return { commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim(), host: 'local' };
}

export function stamp(repo, env = process.env, now = new Date()) {
  const file = path.join(repo, BUILD_FILE);
  const old = fs.readFileSync(file, 'utf8');
  const { code, codeAt } = JSON.parse(/^export const BUILD = (\{.*\});$/m.exec(old)[1]);
  const { commit, host } = identify(env, repo);
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`not a commit sha: ${commit}`);
  const text = renderBuild({ code, codeAt, commit, builtAt: now.toISOString(), host });
  fs.writeFileSync(file, text);

  const mf = path.join(repo, 'offline-manifest.json');
  if (fs.existsSync(mf)) {
    const lines = fs.readFileSync(mf, 'utf8');
    const m = JSON.parse(lines);
    let found = false;
    for (const part of ['core', 'full']) for (const e of m[part].entries) {
      if (e.url !== `/${BUILD_FILE}`) continue;
      const bytes = Buffer.byteLength(text);
      m[part].bytes += bytes - e.bytes;
      Object.assign(e, { hash: sha(text).slice(0, 16), bytes });
      found = true;
    }
    if (found) {
      m.version = sha([...m.core.entries, ...m.full.entries].map((e) => `${e.url} ${e.hash}`).join('\n')).slice(0, 12);
      fs.writeFileSync(mf, JSON.stringify(m) + '\n');
    }
  }
  return { commit, host, code };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--root');
  const repo = i > 0 ? path.resolve(process.argv[i + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const r = stamp(repo);
    console.log(`stamped ${BUILD_FILE}: ${r.commit.slice(0, 7)} (${r.host}), code ${r.code}`);
  } catch (e) {
    console.warn(`stamp-build: NOT stamped (${e.message}); the deploy goes on unstamped`);
  }
}
