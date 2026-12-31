#!/usr/bin/env node
// audit-beach.mjs — scene 3's look, swept rather than eyeballed.
//
//   node tools/audit-beach.mjs                      the detectors, every aspect
//   node tools/audit-beach.mjs --sheets <dir>       a contact sheet per aspect
//   options: --root <worktree>  --aspect=21x9,4x3  --quick
//
// THE DETECTORS READ WHAT WAS DRAWN. Each state is built by the real scene code
// (tools/beach-states.js) and drawn onto a recording context; a trace says which
// mark each path belongs to. The trace is put there by rewriting CALLS in a
// temporary copy of beach-brush.js — `fillBand(ctx, xs, n, lipTop, lipBot, …)`
// announces "lipTop/lipBot" — so the shipped file carries no test hook and any
// tree that names its curves the same way can be read with `--root`.
//
// Every length is in px AT A 1080 px TALL FRAME, so a figure means the same
// thing on every aspect. The tool REPORTS; tools/verify-scene.mjs is the gate.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fork } from 'node:child_process';
import * as S from './beach-states.js';

const SELF = fileURLToPath(import.meta.url);
const REPO = path.resolve(path.dirname(SELF), '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find(x => x.startsWith(`--${k}=`)); if (a) return a.slice(k.length + 3); const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const ROOT = path.resolve(opt('root', REPO));
const QUICK = argv.includes('--quick');
const ASPECTS = S.ASPECTS.filter(a => !opt('aspect') || opt('aspect').split(',').includes(a.id));

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) process.removeAllListeners('warning');

// ------------------------------------------------------------ the trace ----
/** A copy of the scene with every mark announcing itself. `edit` is a gate's mutation, `{ file, src }`. */
export function tracedCopy(root, edit = null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-beach-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.mkdirSync(path.join(dir, 'scene'));
  for (const f of ['beach-render.js', 'beach-wave.js', 'beach-swash.js', 'beach-shore.js',
    'beach-sets.js', 'beach-water.js', 'rng.js', 'scene-beach.js']) {
    fs.copyFileSync(path.join(root, 'scene', f), path.join(dir, 'scene', f));
    if (edit && edit.file === `scene/${f}`) fs.writeFileSync(path.join(dir, 'scene', f), edit.src);
  }
  let src = edit && edit.file === 'scene/beach-brush.js' ? edit.src : fs.readFileSync(path.join(root, 'scene/beach-brush.js'), 'utf8');
  let nf = 0, nb = 0;
  src = src.replace(/^(\s*)fillBand\(ctx, xs, n, (\w+), (\w+),/gm, (m, sp, a, b) => {
    nf++; return `${sp}globalThis.__mark?.('fill', '${a}', '${b}', P, n); fillBand(ctx, xs, n, ${a}, ${b},`; });
  src = src.replace(/^(\s*)brush\(ctx, (\w+), (\w+),/gm, (m, sp, x, a) => {
    nb++; return `${sp}globalThis.__mark?.('stroke', '${a}', '', P, n); brush(ctx, ${x}, ${a},`; });
  src = src.replace(/^(\s*)ink\(ctx, (\w+), n, (\w+),/gm, (m, sp, x, a) => {
    nb++; return `${sp}globalThis.__mark?.('stroke', '${a}', '', P, n); ink(ctx, ${x}, n, ${a},`; });
  src = src.replace(/^(\s*)bubble\(ctx,/gm, (m, sp) => `${sp}globalThis.__mark?.('bubble', 'bubble', '', P, n); bubble(ctx,`);
  if (nf < 6 || nb < 8) throw new Error(`the trace found ${nf} fills and ${nb} strokes; the drawing no longer reads the way this tool expects`);
  fs.writeFileSync(path.join(dir, 'scene/beach-brush.js'), src);
  return dir;
}

/** A context that keeps every path, grouped by the mark that announced it. */
export function recorder() {
  const rec = { marks: [], reset() { rec.marks = []; } };
  let path = [];
  globalThis.__mark = (kind, a, b, P, n) => {
    const m = { kind, a, b, n, paths: [], colours: [] };
    if (kind === 'fill') { m.xs = P.xs.slice(0, n); m.top = P[a].slice(0, n); m.bot = P[b].slice(0, n); }
    if (a === 'hookBot') a = 'tmpA'; if (a === 'hookTop') a = 'tmpB'; if (a === 'soft') a = 'sheetEdge';
    m.a = a;
    if (kind === 'stroke' && P[a] && a !== 'my') { m.xs = P.xs.slice(0, n); m.ys = P[a].slice(0, n); }
    if (/^(lip|crest|tmp|fb|face)/.test(a)) m.phase = P.b.slice(0, n);
    rec.marks.push(m);
  };
  const cur = () => rec.marks[rec.marks.length - 1];
  const ctx = {
    save() {}, restore() {}, setTransform() {}, fillRect() {}, closePath() {}, clip() {}, rect() {},
    beginPath() { path = []; }, moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); },
    ellipse(x, y, rx) { path.push([x, y, rx]); },
    fill() { const m = cur(); if (m) { m.paths.push(path); m.colours.push(ctx.fillStyle); } }, stroke() {},
    fillStyle: '', strokeStyle: '', lineWidth: 1,
  };
  rec.ctx = ctx;
  return rec;
}

// --------------------------------------------------------- the detectors ----
/** The longest stretch of a curve that a ruler could have drawn (within `tol`). */
export function rulerRun(xs, ys, tol, from = 0, to = xs.length) {
  let best = 0, at = 0;
  for (let i = from; i < to - 2;) {
    let j = i + 2, ok = i + 1;
    // grow by a cone: every point must stay within tol of the chord from i
    let lo = -Infinity, hi = Infinity;
    for (; j < to; j++) {
      const dx = xs[j] - xs[i];
      const l = (ys[j] - tol - ys[i]) / dx, h = (ys[j] + tol - ys[i]) / dx;
      const s = (ys[j] - ys[i]) / dx;
      lo = Math.max(lo, l); hi = Math.min(hi, h);
      if (lo > hi) break;
      if (s >= lo && s <= hi) ok = j;
    }
    const len = xs[ok] - xs[i];
    if (len > best) { best = len; at = xs[i]; }
    i += Math.max(1, Math.floor((ok - i) / 4));
  }
  return { len: best, at };
}

export const CLASSES = {
  'knot': 'a stroke whose own outline folds back over itself',
  'band-crossed': 'a filled band whose top is below its bottom',
  'ink-island': 'dark water cut off from the rest of its face by the foam — a lump on bare paper',
  'ruler-face': "the bottom of the dark face is a straight line",
  'ruler-crest': 'the crest of a wave is a straight line',
  'ruler-sea': 'the edge between the two grey sea bands is a straight line',
  'ruler-sheet': 'the seaward edge of the wet sheet is a straight line',
  'ruler-front': 'the foam edge itself is drawn as a straight line (the beach is drained)',
  'ruler-strand': 'the high-water line is a straight line',
  'front-through-wave': 'the drained foam edge is ruled across a wave that is still arriving',
  'foam-cut': 'the wet sheet is painted over the foam of a wave that is still arriving',
  'corner': 'the crest turns a corner instead of a curve',
  'stub': 'a heavy stroke shorter than eight of its own widths, popping in at full weight',
  'spent-lip': 'the lip is still outlined at full weight on a stretch of wave that is spent',
  'spent-bar': 'a bar of ink opens along the crest of a wave that is spent',
  'hairline': 'a paper sliver thinner than a pixel, drawn as a dotted line',
  'even-weight': 'a long stroke of nearly one weight: its heavy tenth under 2.5 times its light tenth, within half a frame height',
  'sand-on-water': 'a mark in the sand is drawn on top of the water that covers it',
  'bare-scallop': 'a foam lobe standing on paper with no edge drawn round it',
};

export function inspect(marks, W, H, k) {
  const out = [];
  const px = 1080 / H;                       // to px at a 1080 frame
  const add = (cls, size, note) => out.push({ cls, size, note });
  const on = (x) => x >= 0 && x <= W;
  let face = null, front = null, frontMark = null, wetFill = null;
  const faces = [];
  for (const m of marks) {
    if (m.kind === 'fill') {
      let worst = 0;
      for (let i = 0; i < m.n; i++) worst = Math.max(worst, m.top[i] - m.bot[i]);
      if (worst * px > 0.25) add('band-crossed', worst * px, `${m.a}/${m.b}`);
    }
    if (m.kind === 'stroke') {
      // KNOTS. The outline is up one side and down the other; where a side runs
      // backwards along the stroke for longer than a px the ribbon has folded.
      let fold = 0;
      for (const p of m.paths) {
        const h = p.length / 2;
        for (let i = 0; i + 1 < h; i++) {
          const a = p[i], b = p[i + 1], c = p[2 * h - 1 - i], d = p[2 * h - 2 - i];
          const mx = (b[0] + d[0] - a[0] - c[0]) / 2, my = (b[1] + d[1] - a[1] - c[1]) / 2;
          const L = Math.hypot(mx, my) || 1;
          for (const [s, t] of [[a, b], [c, d]]) {
            const back = -((t[0] - s[0]) * mx + (t[1] - s[1]) * my) / L;
            if (back > fold && on(s[0])) fold = back;
          }
        }
        // STUBS: a visible run of a heavy stroke that is over before it is a stroke.
        if (m.a.startsWith('tmp') || m.a.startsWith('hook')) {
          let x0 = 1e9, x1 = -1e9, w = 0;
          for (let i = 0; i < h; i++) {
            const cx = (p[i][0] + p[2 * h - 1 - i][0]) / 2; if (!on(cx)) continue;
            x0 = Math.min(x0, cx); x1 = Math.max(x1, cx);
            w = Math.max(w, Math.hypot(p[i][0] - p[2 * h - 1 - i][0], p[i][1] - p[2 * h - 1 - i][1]));
          }
          if (x1 > x0 && w * px > 2 && x1 - x0 < 8 * w) add('stub', w * px, `${((x1 - x0) * px).toFixed(0)} px long, ${x0 < 0.02 * W ? 'left edge' : x1 > 0.98 * W ? 'right edge' : 'mid-frame'}`);
        }
      }
      if (fold * px > 1) add('knot', fold * px, m.a);
      // WEIGHT, the way an eye reads it: how much a stroke swells within the
      // stretch it can take in at once, not over the whole width of the frame.
      if (['crest', 'lipBot', 'fbBot', 'front'].includes(m.a)) {
        const ws = new Float64Array(m.n), rs = [];
        for (const p of m.paths) for (let i = 0; i < p.length / 2; i++) {
          const q = p[p.length - 1 - i], c = Math.round(((p[i][0] + q[0]) / 2 - m.xs[0]) / (m.xs[m.n - 1] - m.xs[0]) * (m.n - 1));
          if (c >= 0 && c < m.n) ws[c] = Math.max(ws[c], Math.hypot(p[i][0] - q[0], p[i][1] - q[1]));
        }
        const win = Math.round(0.5 * H / (m.xs[1] - m.xs[0]));
        for (let i = 0; i + win < m.n; i += win >> 1) {
          const v = [...ws.subarray(i, i + win)].filter(w => w * px > 1).sort((x, y) => x - y);
          if (v.length > 0.9 * win) rs.push(v[Math.floor(v.length * 0.9)] / v[Math.floor(v.length * 0.1)]);
        }
        if (rs.length > 1) { rs.sort((x, y) => x - y); const mid = rs[rs.length >> 1]; if (mid < 2.5) add('even-weight', 1 / mid, `${m.a}, ${mid.toFixed(2)} times`); }
      }
      // how heavy the stroke is, per column, for the lip on spent water
      if (m.a === 'lipBot' && m.phase) {
        let len = 0;
        for (const p of m.paths) {
          const h = p.length / 2;
          for (let i = 1; i < h; i++) {
            const cx = (p[i][0] + p[2 * h - 1 - i][0]) / 2; if (!on(cx)) continue;
            const w = Math.hypot(p[i][0] - p[2 * h - 1 - i][0], p[i][1] - p[2 * h - 1 - i][1]);
            const c = Math.round((cx - m.xs[0]) / (m.xs[m.n - 1] - m.xs[0]) * (m.n - 1));
            if (m.phase[c] > 0.86 && w * px > 1.5) len += Math.abs(p[i][0] - p[i - 1][0]);
          }
        }
        if (len > 0.05 * W) add('spent-lip', len * px, `${(len / W * 100).toFixed(0)}% of the width`);
      }
    }
    if (m.kind === 'fill' && m.a === 'crest') { face = m; faces.push(m); }
    if (m.kind === 'fill' && m.a === 'fbTop' && face) { face.foam = m; }
    if (m.kind === 'fill' && m.a === 'lipTop' && face) { face.lip = m; }
    if (m.kind === 'stroke' && m.a === 'fbBot' && face) face.foamStroke = m;
    if (m.kind === 'fill' && m.a === 'sheetTop') wetFill = m;
    if (m.kind === 'stroke' && m.a === 'front') { front = m; frontMark = m; }
  }

  // WHAT READS AS RULED: within 3 px of a straight line over 40% of the width.
  // At 1 px the sea bands' edges pass and the eye still sees a ruler; the pair was
  // set on the tree the audit found, before anything in the drawing was changed.
  const tol = 3 / px, longRun = 0.4 * W;
  const ruler = (cls, m, ys, from, to) => {
    const r = rulerRun(m.xs, ys, tol, from, to);
    if (r.len > longRun) add(cls, r.len / W * 100, `${(r.len / W * 100).toFixed(0)}% of the width within 3 px of a ruler`);
  };
  const sea = marks.find(m => m.kind === 'fill' && (m.b === 'horizon' || m.a === 'horizon'));
  if (sea) {
    const a = sea.xs.findIndex(on), b = sea.n - [...sea.xs].reverse().findIndex(on);
    ruler('ruler-sea', sea, sea.b === 'horizon' ? sea.bot : sea.top, a, b);
  }

  for (const f of faces) {
    const n = f.n, foam = f.foam;
    // The dark water left under the foam. An ISLAND is a run of it with bare
    // paper either side; a run that reaches a side of the frame is the face.
    let islands = 0, big = 0, st = -1;
    if (foam) {
      for (let i = 0; i <= n; i++) {
        const ink = i < n && (f.bot[i] - foam.bot[i]) * px > 6;
        if (ink && st < 0) st = i;
        if (!ink && st >= 0) {
          const x0 = f.xs[st], x1 = f.xs[Math.min(i, n - 1)];
          // CUT OFF means the face really ended there: the foam came down past its
          // bottom, or the bottom of the lump is a straight cut. A face that only
          // thins where the foam dips is still one piece of water.
          const ends = f.bot[Math.max(0, st - 4)] - foam.bot[Math.max(0, st - 4)] <= 0 || f.bot[Math.min(n - 1, i + 3)] - foam.bot[Math.min(n - 1, i + 3)] <= 0;
          let tallest = 0; for (let q = st; q < i; q++) tallest = Math.max(tallest, f.bot[q] - foam.bot[q]);
          const flat = (x1 - x0) * px > 40 && tallest * px > 12 && rulerRun(f.xs, f.bot, 1.5 / px, st, i).len > 0.92 * (x1 - x0);
          if ((ends || flat) && x0 > 0 && x1 < W && (x1 - x0) * px < 0.6 * W * px) { islands++; big = Math.max(big, x1 - x0); }
          st = -1;
        }
      }
      if (islands) add('ink-island', islands, `${islands} lumps, the widest ${(big * px).toFixed(0)} px`);
      // paper slivers thinner than a px, for more than 4% of the width
      for (const [nm, a, b] of [['foam', foam.top, foam.bot], ...(f.lip ? [['lip', f.lip.top, f.lip.bot]] : [])]) {
        let thin = 0;
        for (let i = 1; i < n; i++) { const t = b[i] - a[i]; if (t > 0.04 && t < 0.8 && on(f.xs[i])) thin += f.xs[i] - f.xs[i - 1]; }
        if (thin > 0.04 * W) add('hairline', thin / W * 100, `${nm}, ${(thin / W * 100).toFixed(0)}% of the width`);
      }
      // a lobe on paper with no edge
      let bare = 0;
      const drawn = new Uint8Array(n);
      for (const p of f.foamStroke?.paths || []) for (let i = 0; i < p.length / 2; i++) {
        const cx = (p[i][0] + p[p.length - 1 - i][0]) / 2;
        const c = Math.round((cx - f.xs[0]) / (f.xs[n - 1] - f.xs[0]) * (n - 1)); drawn[c] = 1; if (c > 0) drawn[c - 1] = 1;
      }
      for (let i = 0; i < n; i++) if (on(f.xs[i]) && !drawn[i] && (foam.bot[i] - f.bot[i]) * px > 2) bare++;
      if (bare > 3) add('bare-scallop', bare, `${bare} columns`);
      // the bar: ink between the crest and the foam once the lip has gone
      let bar = 0, thick = 0;
      for (let i = 1; i < n; i++) {
        if (!on(f.xs[i]) || !f.phase || f.phase[i] < 0.86) continue;
        const t = foam.top[i] - Math.max(f.top[i], f.lip ? f.lip.bot[i] : -1e9);
        if (t * px > 4) { bar += f.xs[i] - f.xs[i - 1]; thick = Math.max(thick, t * px); }
      }
      if (bar > 0.1 * W) add('spent-bar', thick, `${(bar / W * 100).toFixed(0)}% of the width, up to ${thick.toFixed(0)} px`);
    }
    {
      const a = f.xs.findIndex(on), b = n - [...f.xs].reverse().findIndex(on);
      ruler('ruler-crest', f, f.top, a, b);
    }
    // the bottom edge, only where there is ink above it to have an edge
    {
      let a = -1, best = { len: 0 };
      for (let i = 0; i <= n; i++) {
        const ink = i < n && on(f.xs[i]) && (!foam || f.bot[i] - foam.bot[i] > 2 / px);
        if (ink && a < 0) a = i;
        if (!ink && a >= 0) { if (i - a > 8) { const r = rulerRun(f.xs, f.bot, tol, a, i); if (r.len > best.len) best = r; } a = -1; }
      }
      if (best.len > longRun) add('ruler-face', best.len / W * 100, `${(best.len / W * 100).toFixed(0)}% of the width within 3 px of a ruler`);
    }
    // CORNERS: the turn at one column, against its neighbours' own.
    let sharp = 0, where = 0;
    for (let i = 3; i < n - 3; i++) {
      if (!on(f.xs[i])) continue;
      const s = (a) => (f.top[a + 1] - f.top[a]) / (f.xs[a + 1] - f.xs[a]);
      const jump = Math.abs(s(i) - s(i - 1));
      const local = Math.max(Math.abs(s(i - 2) - s(i - 3)), Math.abs(s(i + 2) - s(i + 1)));
      if (jump > 4 * local && jump > sharp) { sharp = jump; where = f.xs[i] / W; }
    }
    const deg = Math.atan(sharp) * 180 / Math.PI;
    // the crest is read off 160 stored samples, so a degree or so is its own facets
    if (deg > 2) add('corner', deg, `${deg.toFixed(1)} degrees at x ${where.toFixed(2)}`);
  }

  if (wetFill) {
    let a = -1, best = { len: 0 };
    for (let i = 0; i <= wetFill.n; i++) {
      const wet = i < wetFill.n && on(wetFill.xs[i]) && (wetFill.bot[i] - wetFill.top[i]) * px > 2;
      if (wet && a < 0) a = i;
      if (!wet && a >= 0) { if (i - a > 8) { const r = rulerRun(wetFill.xs, wetFill.top, tol, a, i); if (r.len > best.len) best = r; } a = -1; }
    }
    if (best.len > longRun) add('ruler-sheet', best.len / W * 100, `${(best.len / W * 100).toFixed(0)}% of the width within 3 px of a ruler`);
  }
  if (wetFill) {
    let cut = 0;
    for (const f of faces) {
      if (!f.foam || marks.indexOf(f) > marks.indexOf(wetFill)) continue;
      let c = 0;
      for (let i = 1; i < f.n; i++) {
        if (!on(f.xs[i])) continue;
        const lo = Math.max(f.foam.bot[i], f.bot[i]);
        if (Math.min(lo, wetFill.bot[i]) - Math.max(f.top[i], wetFill.top[i]) > 4 / px) c += f.xs[i] - f.xs[i - 1];
      }
      cut = Math.max(cut, c);
    }
    if (cut > 0.1 * W) add('foam-cut', cut / W * 100, `${(cut / W * 100).toFixed(0)}% of the width`);
  }
  if (front && frontMark) {
    // only where the edge is actually INKED
    const inked = new Uint8Array(front.n);
    for (const p of front.paths) for (let i = 0; i < p.length / 2; i++) {
      const q = p[p.length - 1 - i]; const w = Math.hypot(p[i][0] - q[0], p[i][1] - q[1]);
      if (w * px < 1) continue;
      const c = Math.round(((p[i][0] + q[0]) / 2 - front.xs[0]) / (front.xs[front.n - 1] - front.xs[0]) * (front.n - 1)); inked[c] = 1;
    }
    let a = -1, best = { len: 0 };
    for (let i = 0; i <= front.n; i++) {
      const y = i < front.n && inked[i] && on(front.xs[i]);
      if (y && a < 0) a = i;
      if (!y && a >= 0) { if (i - a > 8) { const r = rulerRun(front.xs, front.ys, tol, a, i); if (r.len > best.len) best = r; } a = -1; }
    }
    if (best.len > longRun) {
      add('ruler-front', best.len / W * 100, `${(best.len / W * 100).toFixed(0)}% of the width within 3 px of a ruler`);
      for (const f of faces) {
        let hit = 0;
        const lowest = (i) => Math.max(f.bot[i], f.foam ? f.foam.bot[i] : 0);
        for (let i = 1; i < f.n; i++) if (marks.indexOf(f) < marks.indexOf(front) && on(f.xs[i]) && inked[i] && front.ys[i] > f.top[i] + 4 / px && front.ys[i] < lowest(i) - 4 / px) hit += f.xs[i] - f.xs[i - 1];
        if (hit > 0.1 * W) { add('front-through-wave', hit / W * 100, `${(hit / W * 100).toFixed(0)}% of the width`); break; }
      }
    }
    // sand under water: a sand mark drawn AFTER the sheet, inside it
    const order = marks.indexOf(wetFill);
    let wetMarks = 0;
    marks.forEach((m, j) => {
      if (m.a !== 'my' || j < order) return;
      const p = m.paths[0]; if (!p) return;
      const q = p[Math.floor(p.length / 4)];
      if (!on(q[0]) || q[1] > H) return;
      const c = Math.round((q[0] - front.xs[0]) / (front.xs[front.n - 1] - front.xs[0]) * (front.n - 1));
      if (q[1] < wetFill.bot[c] && q[1] > wetFill.top[c]) wetMarks++;
    });
    if (wetMarks) add('sand-on-water', wetMarks, `${wetMarks} marks`);
  }
  const strand = marks.find(m => m.kind === 'stroke' && m.a === 'wy');
  if (strand) {
    // as DRAWN: a line lifted off the paper is not one ruler line but several
    let best = { len: 0 };
    for (const p of strand.paths) {
      const h = p.length / 2, cx = [], cy = [];
      for (let i = 0; i < h; i++) { cx.push((p[i][0] + p[2 * h - 1 - i][0]) / 2); cy.push((p[i][1] + p[2 * h - 1 - i][1]) / 2); }
      const a = cx.findIndex(on), b = cx.length - [...cx].reverse().findIndex(on);
      if (a < 0 || b - a < 8) continue;
      const r = rulerRun(cx, cy, tol, a, b); if (r.len > best.len) best = r;
    }
    if (best.len > longRun) add('ruler-strand', best.len / W * 100, `${(best.len / W * 100).toFixed(0)}% of the width within 3 px of a ruler`);
  }
  return out;
}

/** Every state of one aspect: [describe, draw] pairs. */
export function* states(T, A, ctx, quick) {
  const { W, H } = A;
  const seeds = quick ? [21, 22] : [21, 22, 23, 24, 25];
  for (const e of [0, 0.5, 1]) for (const seed of seeds) for (const pf of [0, 1]) {
    const swash = S.realShoreUnder(T, seed, W / H);
    const w = S.pinnedWave(T, seed * 7 + e * 10, e, pf);
    for (const t of S.lifeMoments(T, w, quick ? 14 : 30)) {
      w.age = t;
      const [lo, hi] = S.phaseSpan(T, w);
      // the shore moves on under it, so the hand-over is seen at every swash stage
      S.moveShore(swash, 0.2, e);
      yield [`one wave · energy ${e} · seed ${seed} · breaks ${pf ? 'right to left' : 'left to right'} · phase ${lo.toFixed(2)}-${hi.toFixed(2)}`,
        () => S.drawPinned(T, ctx, W, H, [w], { swash })];
    }
  }
  for (const level of ['rest', 'mid', 'max']) for (const seed of quick ? [1, 2] : [1, 2, 3, 4, 5, 6]) {
    const sc = S.liveScene(T, ctx, W, H, seed);
    S.holdEnergy(sc, level, 20);
    for (let i = 0; i < (quick ? 8 : 24); i++) {
      S.holdEnergy(sc, level, 0.5); sc.__pump(0.7 + (i % 3) * 0.2, 1 / 60);
      yield [`live · ${level} · seed ${seed} · t ${sc.state().clock.toFixed(1)}`, () => sc.frame(0), sc];
    }
  }
}

async function runAspect(id) {
  const A = S.ASPECTS.find(a => a.id === id);
  const dir = tracedCopy(ROOT);
  try {
    const T = await S.loadTree(p => import(pathToFileURL(path.join(dir, p)).href));
    const rec = recorder();
    const tally = {}; let n = 0;
    for (const [name, draw] of states(T, A, rec.ctx, QUICK)) {
      rec.reset(); draw(); n++;
      const seen = new Set();
      for (const d of inspect(rec.marks, A.W, A.H)) {
        const t = tally[d.cls] ||= { states: 0, size: -1 };
        if (!seen.has(d.cls)) { t.states++; seen.add(d.cls); }
        if (d.size > t.size) { t.size = d.size; t.note = d.note; t.state = name; }
      }
    }
    return { id, n, tally };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ------------------------------------------------------------- the sheets ---
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
function serve(root) {
  const s = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/blank') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html><body></body>'); return; }
    const p = u.startsWith('/tools/') ? path.join(REPO, u) : path.join(root, u);
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise(r => s.listen(0, '127.0.0.1', () => r({ s, port: s.address().port })));
}
function chromium() {
  const require = createRequire(import.meta.url);
  for (const r of [process.env.NODE_PATH, '/opt/node22/lib/node_modules'].filter(Boolean)) {
    const e = path.join(r, 'playwright'); if (fs.existsSync(e)) return require(e).chromium;
  }
  return require('playwright').chromium;
}

async function sheets(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const { s, port } = await serve(ROOT);
  const browser = await chromium().launch();
  await Promise.all(ASPECTS.map(async (A) => {
    const page = await browser.newPage();
    page.on('pageerror', e => { console.error(A.id, e.message); process.exitCode = 1; });
    await page.goto(`http://127.0.0.1:${port}/blank`);
    const url = await page.evaluate(async ({ id }) => {
      const S = await import('/tools/beach-states.js');
      const T = await S.loadTree(q => import('/' + q));
      const { W, H, name } = S.ASPECTS.find(a => a.id === id);
      const tall = H > W;
      const cols = tall ? 9 : 6, cw = tall ? 210 : 400, ch = Math.round(cw * H / W), cap = 30;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { alpha: false });
      const rows = [];
      const cell = async (t) => ({ t, bm: await createImageBitmap(c, { resizeWidth: cw * 2 > W ? W : cw * 2, resizeHeight: cw * 2 > W ? H : ch * 2, resizeQuality: 'high' }) });
      const life = tall ? 18 : 18;
      for (const [e, pf, seed] of [[0, 0, 147], [0.5, 1, 159], [1, 0, 171]]) {
        const w = S.pinnedWave(T, seed, e, pf), cells = [];
        const sw = S.realShoreUnder(T, seed, W / H);
        for (const t of S.lifeMoments(T, w, life)) {
          w.age = t; const [lo, hi] = S.phaseSpan(T, w); S.moveShore(sw, 0.25, e);
          S.drawPinned(T, g, W, H, [w], { swash: sw });
          cells.push(await cell([`phase ${lo.toFixed(2)}-${hi.toFixed(2)}`, `foam edge s ${sw.edgeAtU(0.5).toFixed(2)}`]));
        }
        rows.push([`ONE WAVE, WHOLE PEEL · set energy ${e} · breaks ${pf ? 'right to left' : 'left to right'}`, cells]);
      }
      {
        const cells = [];
        for (const k of [1, 2, 3, 4, 5, 6]) for (const j of tall ? [0] : [0]) {
          const sw = S.realShoreUnder(T, 60 + k, W / H); const ws = [];
          for (let i = 0; i < k; i++) { const w = S.pinnedWave(T, 300 + i * 5 + k, i / 6, i % 2); w.age = w.breakAge + 2.6 - i * 3.1; if (w.age > 0) ws.push(w); }
          S.drawPinned(T, g, W, H, ws, { swash: sw });
          cells.push(await cell([`${ws.length} wave${ws.length > 1 ? 's' : ''} alive`, k < 3 ? 'pinned: never reached live' : 'pinned']));
        }
        rows.push(['1 TO 6 WAVES ALIVE', cells]);
      }
      for (const level of ['rest', 'mid', 'max']) {
        const cells = [];
        for (const seed of tall ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4]) {
          const sc = S.liveScene(T, g, W, H, seed); S.holdEnergy(sc, level, 20);
          for (let i = 0; i < 3; i++) {
            S.holdEnergy(sc, level, 0.5); sc.__pump(1.3, 1 / 60); sc.frame(0); const st = sc.state();
            cells.push(await cell([`seed ${seed} · t ${st.clock.toFixed(1)}`, `${st.waves} alive, ${st.drawnWaves} drawn · edge ${st.edgeMax.toFixed(2)}`]));
          }
        }
        rows.push([`LIVE · set energy held at ${level}`, cells]);
      }
      {
        // a full-beach overrun, followed through its own run-up and drain
        const cells = []; let sc, seed = 1, st;
        for (; seed < 9; seed++) {
          sc = S.liveScene(T, g, W, H, seed); S.holdEnergy(sc, 'max', 20);
          for (let i = 0; i < 900; i++) { sc.__pump(1 / 60, 1 / 60); st = sc.state(); if (st.edgeMax > 0.93) break; }
          if (st.edgeMax > 0.93) break;
        }
        for (let i = 0; i < (tall ? 9 : 6); i++) { sc.frame(0); st = sc.state(); cells.push(await cell([`+${(i * 0.45).toFixed(1)} s`, `edge ${st.edgeMax.toFixed(2)}`])); sc.__pump(0.45, 1 / 60); }
        rows.push([`FULL-BEACH OVERRUN · seed ${seed}`, cells]);
      }
      let hTot = 40; for (const [, cells] of rows) hTot += 30 + Math.ceil(cells.length / cols) * (ch + cap);
      const o = document.createElement('canvas'); o.width = cols * (cw + 8) + 8; o.height = hTot;
      const og = o.getContext('2d'); og.fillStyle = '#fff'; og.fillRect(0, 0, o.width, o.height);
      og.imageSmoothingQuality = 'high'; og.fillStyle = '#111'; og.font = 'bold 18px monospace';
      og.fillText(`${name} — drawn at ${W} x ${H}`, 8, 26); let y = 40;
      for (const [t, cells] of rows) {
        og.fillStyle = '#111'; og.font = 'bold 13px monospace'; og.fillText(t, 8, y + 18); y += 30;
        cells.forEach((q, i) => {
          const x = 8 + (i % cols) * (cw + 8), yy = y + Math.floor(i / cols) * (ch + cap);
          og.drawImage(q.bm, x, yy, cw, ch); og.strokeStyle = '#bbb'; og.strokeRect(x - .5, yy - .5, cw + 1, ch + 1);
          og.fillStyle = '#444'; og.font = (tall ? 9 : 10) + 'px monospace'; og.fillText(q.t[0], x, yy + ch + 11); og.fillText(q.t[1], x, yy + ch + 22);
        });
        y += Math.ceil(cells.length / cols) * (ch + cap);
      }
      return o.toDataURL('image/png');
    }, { id: A.id });
    fs.writeFileSync(path.join(dir, `${A.id}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.join(dir, `${A.id}.png`));
  }));
  await browser.close(); s.close();
}

// ---------------------------------------------------------------- the CLI ---
if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  if (process.env.AUDIT_CHILD) {
    runAspect(process.env.AUDIT_CHILD).then(r => process.send(r, () => process.exit(0)));
  } else if (opt('sheets')) {
    await sheets(path.resolve(opt('sheets')));
  } else {
    const queue = ASPECTS.map(a => a.id), done = [];
    await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (queue.length) {
        const id = queue.shift();
        done.push(await new Promise((res, rej) => {
          const c = fork(SELF, argv, { env: { ...process.env, AUDIT_CHILD: id }, execArgv: ['--no-warnings'] });
          c.on('message', res); c.on('exit', (k) => { if (k) rej(new Error(`${id} exited ${k}`)); });
        }));
      }
    }));
    done.sort((a, b) => ASPECTS.findIndex(x => x.id === a.id) - ASPECTS.findIndex(x => x.id === b.id));
    if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(done, null, 1));
    console.log(`states drawn: ${done.map(d => `${d.id} ${d.n}`).join(' · ')}\n`);
    console.log('class'.padEnd(20) + done.map(d => d.id.padStart(8)).join('') + '   worst');
    for (const cls of Object.keys(CLASSES)) {
      let worst = null;
      const cells = done.map(d => { const t = d.tally[cls]; if (t && (!worst || t.size > worst.size)) worst = { ...t, id: d.id }; return (t ? `${Math.round(t.states / d.n * 100)}%`.replace(/^0%$/, '<1%') : '-').padStart(8); });
      console.log(cls.padEnd(20) + cells.join('') + (worst ? `   ${worst.note} — ${worst.id}, ${worst.state}` : ''));
    }
  }
}
