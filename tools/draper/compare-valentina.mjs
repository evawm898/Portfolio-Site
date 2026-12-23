#!/usr/bin/env node
/* compare-valentina.mjs — how far the Seamly2D reader's outlines are from the ones Valentina draws for the same files.

     apt-get download valentina && dpkg-deb -x valentina_*.deb x        (the sample patterns are in the package)
     apt-get install valentina
     node tools/draper/compare-valentina.mjs x/usr/share/doc/valentina/examples/collection

   Valentina is run as a program and its DXF export is read back. None of its source, and none of its samples, is in this
   repository. By hand, not in CI: it needs the program. About half a minute. Two distances per piece, in mm:
     theirs  the worst of Valentina's corners from our line. This is what a fault in the reader shows up in.
     ours    the worst of our line from Valentina's. Also shows the chords Valentina draws for curves, and whatever its
             clean-up takes off an outline. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import * as G from '../../draper/geom.js';
import * as M from '../../draper/model.js';
import { readSeamly, readMeasurements } from '../../draper/seamly.js';

const dir = path.resolve(process.argv[2] || ''), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'valentina-'));
if (!process.argv[2] || !fs.existsSync(dir)) { console.log('Give the folder of sample patterns.'); process.exit(1); }
const jobs = fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.val')).map((f, i) => {
  const at = path.join(dir, f), text = fs.readFileSync(at, 'utf8'); if (!/<(detail|piece) /.test(text)) return null;
  const m = /<measurements>([^<]*)/.exec(text)?.[1], mf = m && (m.startsWith('/') ? m : path.join(path.dirname(at), m)), work = path.join(tmp, `${i}.val`), out = path.join(tmp, String(i));
  fs.mkdirSync(out); fs.writeFileSync(work, text.replace(/hideMainPath="true"/g, 'hideMainPath="false"').replace(/inLayout="false"/g, 'inLayout="true"')); return { f, text, work, out, mf: mf && fs.existsSync(mf) ? mf : null };
}).filter(Boolean);
let next = 0; const run = async () => { while (next < jobs.length) { const j = jobs[next++]; await new Promise((r) => { spawn('timeout', ['45', 'valentina', '-b', 't', '--exportOnlyDetails', '-f', '15', '-d', j.out, ...(j.mf ? ['-m', j.mf] : []), j.work], { env: { ...process.env, QT_QPA_PLATFORM: 'offscreen', HOME: j.out }, stdio: 'ignore' }).on('close', r).on('error', (e) => { console.log(`valentina did not start: ${e.message}`); process.exit(1); }); }); } };
await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, run));

function pieces(file) {                                             // the stitching line of every block, in cm, y down
  const L = fs.readFileSync(file, 'latin1').split(/\r?\n/), out = []; let b = null, e = null;
  for (let i = 0; i + 1 < L.length; i += 2) { const c = Number(L[i]), v = L[i + 1].trim(); if (c === 0) { if (v === 'BLOCK') { b = { name: '', lines: [] }; e = b; } else if (v === 'ENDBLK') { if (b && !b.name.startsWith('$')) out.push(b); b = e = null; } else if (b && v === 'VERTEX') { e = { v: [0, 0] }; b.lines[b.lines.length - 1]?.pts.push(e.v); } else if (b && v === 'SEQEND') e = null; else if (b) { e = { pts: [] }; b.lines.push(e); } } else if (e) { if (c === 2 && e === b) b.name = v; else if (c === 8 && e.pts) e.layer = v; else if (c === 10 && e.v) e.v[0] = Number(v) / 10; else if (c === 20 && e.v) e.v[1] = -Number(v) / 10; } }
  return out.map((k) => { const p = (['14', '8', '1'].map((n) => k.lines.find((l) => l.layer === n && l.pts.length > 1)).find(Boolean) || { pts: [] }).pts; while (p.length > 2 && G.dist(p[0], p[p.length - 1]) < 1e-6) p.pop(); return { name: k.name, pts: p }; }).filter((k) => k.pts.length > 1);
}
const foot = (poly, q) => { let best = null; for (let i = 0; i < poly.length; i++) { const a = poly[i], u = G.sub(poly[(i + 1) % poly.length], a), L = G.dot(u, u), t = L ? Math.max(0, Math.min(1, G.dot(G.sub(q, a), u) / L)) : 0, p = G.add(a, G.mul(u, t)), d = G.dist(p, q); if (!best || d < best.d) best = { d, p }; } return best; };
/* Pieces are laid out anywhere: slide ours onto theirs, letting the best 70 % of the corners decide. */
function match(ours, theirs) {
  const a = G.bounds(ours), b = G.bounds(theirs); let best = null;
  for (let t of [[b.x0 - a.x0, b.y0 - a.y0], [b.x1 - a.x1, b.y1 - a.y1], [b.x0 - a.x0, b.y1 - a.y1], [b.x1 - a.x1, b.y0 - a.y0]]) {
    for (let k = 0; k < 30; k++) { const o = ours.map((p) => G.add(p, t)), v = theirs.map((q) => G.sub(q, foot(o, q).p)).sort((x, y) => G.len(x) - G.len(y)).slice(0, Math.ceil(theirs.length * 0.7)), m = G.mul(v.reduce(G.add, [0, 0]), 1 / v.length); t = G.add(t, m); if (G.len(m) < 1e-6) break; }
    const o = ours.map((p) => G.add(p, t)), d = theirs.map((q) => foot(o, q).d * 10).sort((x, y) => x - y), r = { mid: d[d.length >> 1], theirs: d[d.length - 1], ours: Math.max(...o.map((q) => foot(theirs, q).d)) * 10 };
    if (!best || r.mid < best.mid - 1e-5 || (Math.abs(r.mid - best.mid) <= 1e-5 && r.ours < best.ours)) best = r;
  } return best;
}
const rows = []; let left = 0;
for (const j of jobs) {
  const dxf = path.join(j.out, 't_1.dxf'); if (!fs.existsSync(dxf)) { console.log(`no export: ${j.f}`); continue; }
  const r = readSeamly(fs.readFileSync(j.work, 'utf8'), { measurements: j.mf ? readMeasurements(fs.readFileSync(j.mf, 'utf8')) : undefined }), val = pieces(dxf), used = new Set(); left += r.notes.filter((n) => /was left out/.test(n)).length;
  const size = (p) => { const b = G.bounds(p); return [b.w, b.h, Math.abs(G.polyArea(p)) / 50]; }, pairs = Object.entries(r.pattern.pieces).flatMap(([id, pc]) => { const poly = M.outlinePoly(pc, 0.0005), s = size(poly); return val.map((v) => ({ id, poly, v, d: size(v.pts).reduce((n, x, i) => n + Math.abs(x - s[i]), v.name === (pc.name || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_') ? -30 : 0) })); }).sort((a, b) => a.d - b.d);
  for (const p of pairs) { if (used.has(p.id) || used.has(p.v)) continue; used.add(p.id); used.add(p.v); rows.push({ name: `${j.f} / ${p.id}`, ...match(p.poly, p.v.pts) }); }
}
fs.rmSync(tmp, { recursive: true, force: true });
const line = (k) => { const s = rows.map((r) => r[k]).sort((a, b) => a - b), n = (x) => s.filter((v) => v > x).length; return `${k.padEnd(6)}  median ${s[s.length >> 1].toFixed(3)} mm, over 0.2 mm: ${n(0.2)}, over 1 mm: ${n(1)}, worst ${s[s.length - 1].toFixed(1)}`; };
for (const r of rows.sort((a, b) => b.theirs - a.theirs || b.ours - a.ours)) if (r.ours > 0.2 || r.theirs > 0.2) console.log(`theirs ${r.theirs.toFixed(2).padStart(7)}  ours ${r.ours.toFixed(2).padStart(7)}  ${r.name}`);
console.log(`\n${rows.length} pieces compared, ${left} left out by the reader\n${line('theirs')}\n${line('ours')}`);
