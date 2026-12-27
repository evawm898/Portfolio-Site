/* hand-version.js — which version of /hand is running (pure; docs/hand-build-marker-plan.md).

   The record is hand-build.js's BUILD:
     code     a fingerprint of /hand's own files, committed (tools/pwa/build-offline-manifest.mjs writes it; CI holds it
              current), so it is there on every host, stamped or not
     codeAt   when that fingerprint last changed (ISO, UTC), committed with it
     commit   the commit the host built, filled in at deploy time by tools/stamp-build.mjs
     builtAt  when it built it (ISO, UTC)
     host     who built it
   `commit`, `builtAt` and `host` are null where no build step ran. */

const two = (n) => String(n).padStart(2, '0');
/* the reader's own clock: "2026-12-27 14:05" */
export function localTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}
/* the short name of a build: the commit where there is one, else the code fingerprint */
export const buildName = (b) => (b && b.commit ? b.commit.slice(0, 7) : b && b.code ? `code ${b.code}` : 'unknown');

export function buildLine(b) {
  if (!b) return 'build unknown';
  const from = b.codeAt && localTime(b.codeAt), code = `code ${b.code}${from ? ` of ${from}` : ''}`;
  if (!b.commit) return `build: commit not stamped by this host · ${code}`;
  const at = b.builtAt && localTime(b.builtAt);
  return `build ${b.commit.slice(0, 7)}${at ? ` · built ${at}` : ''} · ${code}`;
}
/* the report's line: the full sha and UTC time, nothing shortened */
export const buildReportLine = (b) => `BUILD: commit ${b.commit || 'not stamped'} · built ${b.builtAt || 'not stamped'} · host ${b.host || 'not stamped'} · code ${b.code} of ${b.codeAt || 'unknown'}`;

/* hand-build.js's text → its record, or null. Used to ask the server what it serves now. */
export function parseBuild(text) {
  const m = /^export const BUILD = (\{.*\});$/m.exec(String(text || ''));
  if (!m) return null;
  try { const b = JSON.parse(m[1]); return b && typeof b.code === 'string' ? b : null; } catch { return null; }
}

/* What to say on an open. `seen` is the record kept from the last open (or null); `used` says this browser already
   holds /hand's data, so a first record is an update and not a first visit. Only a change in /hand's own files is an
   update: a new commit that left them alone says nothing. */
export function updateText(seen, now, used) {
  if (seen && seen.code === now.code) return null;
  if (seen) return `Hand updated. You are now on ${buildName(now)} (it was ${buildName(seen)}).`;
  return used ? `Hand updated. You are now on ${buildName(now)}.` : null;
}
