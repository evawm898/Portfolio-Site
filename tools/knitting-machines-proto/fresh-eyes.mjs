#!/usr/bin/env node
// fresh-eyes.mjs — the pictures for a reader who knows nothing: every animation of /knitting-machines at its key moments, with the
// prose hidden, and beside them the right answers, read off the page's own state.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/knitting-machines-proto/fresh-eyes.mjs OUT [--only=twobed;hold] [--width=1280]
//        [--captions]
// OUT/01/frame-01.png ... : one folder an animation, by number, so that its name gives nothing away. Only the drawings. The title, the captions, the step names and the text round the animation
// are left out (--captions leaves the caption of the step in, for the second question: does it say what is done, and why?).
// OUT/key.md: for every frame, which needle has which loop, how far each is out of its bed, the racking and the carrier. The
// reader never gets it.
// The reader is asked, for each frame: which needles hold loops, on which bed; which needle is at work and how high it is; between which
// frames a loop changes needle, from where to where, and why that is done. Then the answers are marked against the key.
import fs from 'node:fs'; import path from 'node:path';
import { serve, launch } from './lib/km-harness.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map(a => { const m = /^--([\w-]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : ['out', a]; })), OUT = arg.out, W = +(arg.width || 1280);
if (!OUT) { console.error('where to? node fresh-eyes.mjs OUT'); process.exit(2); }
// step.share of the step
const FRAMES = {
  cycle: '0.5 1.45 1.95 2.5 3.6 4.6 5.6 6.97', 'actions:knit': '0.95 1.5 2.6 3.97', 'actions:tuck': '0.95 1.6 2.9 3.6 3.97', 'actions:miss': '0.5 1.5 1.95 2.97', 'actions:transfer': '0.1 0.95 1.7 2.6 3.95 4.55 4.98',
  hold: '0.4 0.95 1.4 1.95 2.5 2.98', carrier: '0.1 0.5 1.5 1.97 2.5 3.5', circ: '0.6 1.8 2.5 3.8 4.6', twobed: '0.05 0.45 0.65 0.97 1.5 1.97 2.5 2.97 3.95 4.6 4.98', fourbed: '0.05 0.5 0.95 1.5 1.95 2.5 2.98',
  'garment:four': '0.6 1.25 1.6 2.6 3.6 4.3 4.6 5.5 6.6 7.6', 'garment:two': '0.6 1.25 1.6 4.3 4.6 5.5', caston: '0.9 1.9 2.97', bindoff: '0.5 0.97 1.95 2.6 2.97 3.9 4.6 5.95', weftwarp: '0.8 1.5 1.95 2.8 3.95', compound: '0.5 1.9 2.9',
};
const S = await serve(), b = await launch('soft'), only = arg.only && String(arg.only).split(';'), key = [];
const p = await (await b.newContext({ viewport: { width: W, height: 1000 }, reducedMotion: 'reduce', deviceScaleFactor: W < 600 ? 2 : 1 })).newPage(); await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await p.goto(S.url); await p.waitForFunction(() => window.__km && window.__km.weftwarp);
await p.addStyleTag({ content: `.km-index, .back-to-top, .km-an__h, .km-an__steps, .km-an__pick, .km-an__bar, .km-an .km-cap, .km-3d__vt { display: none !important; }${arg.captions ? '' : ' .km-an__say { visibility: hidden !important; }'} nav { position: static !important; }` });
for (const [no, [name, when]] of Object.entries(FRAMES).entries()) {
  const [player, use] = name.split(':'), id = String(no + 1).padStart(2, '0'); if (only && !only.some(o => name.startsWith(o))) continue; const dir = path.join(OUT, id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); key.push(`\n## ${id}: ${name}\n`);
  await p.evaluate(async ({ player, use }) => { const q = window.__km[player]; q.userPaused = true; q.pause(); if (use) q.use(use); if (q.load) await q.load(); }, { player, use }); const el = p.locator(`[data-km="${player}"]`); await el.scrollIntoViewIfNeeded();
  for (const [i, w] of when.split(' ').entries()) {
    const [s, f] = [Math.trunc(+w), +w % 1], says = await p.evaluate(({ player, s, f }) => {
      const q = window.__km[player], S = q.scene; q.step(s, f); const m = S.now.m, C = S.cloth, step = S.now_.btns[s].textContent; if (!C.needles || !C.loops) return { step }; const on = C.loops(m), look = S.map && S.map.o && S.map.o.look, tag = l => (look && look(l, m) || {}).tag || '';
      const height = u => u < -4 ? 'knock-over' : u < 3 ? 'rest' : Math.abs(u - 10.4) < 1.2 ? 'tuck height' : u > 22 ? 'transfer height' : u > 14 ? 'clearing height' : `${u.toFixed(0)} mm out`; if (!Array.isArray(C.needles(m))) return { step };
      return { step, rack: C.rack ? C.rack(m) : 0, eye: C.eye ? (C.eye(m) || [null])[0] : null, needles: C.needles(m).map(n => ({ id: n.id, h: height(n.u), l: (on[n.id] || []).filter(l => !(l.gone > 0.5)).map(l => (tag(l) || 'o') + (l.from && l.way < 1 ? ` (from ${l.from[0]}${+l.from.slice(1) + 1}, ${Math.round(l.way * 100)} % over)` : '') + (l.gone ? ' (going)' : '')) })) };
    }, { player, s, f });
    await p.waitForTimeout(120); await el.screenshot({ path: path.join(dir, `frame-${String(i + 1).padStart(2, '0')}.png`) });
    key.push(`frame ${i + 1} (step ${s + 1}, ${says.step})${says.needles ? `: rack ${(+says.rack).toFixed(2)}, carrier ${says.eye == null ? 'away' : 'at needle ' + (says.eye / 5.08 + 1).toFixed(1)}; ${says.needles.map(n => `${n.id[0]}${+n.id.slice(1) + 1} ${n.l.join('+') || '-'}${n.h === 'rest' ? '' : ' [' + n.h + ']'}`).join(', ')}` : ''}`);
  }
}
fs.writeFileSync(path.join(OUT, 'key.md'), key.join('\n') + '\n'); await b.close(); S.close(); console.log(`${key.filter(k => k.startsWith('frame')).length} frames in ${OUT}`); process.exit(0);
