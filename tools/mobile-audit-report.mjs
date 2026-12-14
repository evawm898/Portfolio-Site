#!/usr/bin/env node
/* mobile-audit-report.mjs — reads mobile-audit.mjs's JSON and writes the ranked findings.

   node tools/mobile-audit-report.mjs <audit dir> [--md out.md] [--sheet out.png --top N]

   SCORE = severity × use. Severity points per page (summed over the four sizes where it applies):
     page overflow > 4 px                 10 per size
     fold: reload / new error / slider lost 10 each
     canvas blurry (< 0.9 of DPR)          4 per size (×2 if it went blurry only after a fold)
     fixed/sticky over 20 % (not a full-screen app shell)  4 per size
     DOM text under 10 px                  3 per size (any), +1 per 10 nodes
     taps under 24 px                      2 per size, +1 per 10
     taps under 44 px                      1 per size, +1 per 20
     SVG text rendered under 10 px         1 per size, +1 per 20
     reading position lost on a fold       2
   USE: tier 1 (public) ×3, tier 2 (the tools Eva uses) ×3, tier 3 ×1. Re-weight by editing USE.
*/
import fs from 'node:fs';
import path from 'node:path';

const USE = { 1: 3, 2: 3, 3: 1 };
const SIZES = ['phone', 'outer', 'inner-up', 'inner-side'];
const dir = process.argv[2];
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const recs = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));

export function analyse(r) {
  const F = [];   // { sev, kind, size, msg }
  let pts = 0;
  const add = (p, kind, size, msg) => { pts += p; F.push({ p, kind, size, msg }); };
  if (r.failed) add(10, 'failed', '-', r.failed);
  for (const s of SIZES) {
    const m = r.sizes && r.sizes[s]; if (!m) continue;
    if (m.failed) { add(10, 'failed', s, m.failed); continue; }
    if (!m.meta.viewport) add(10, 'meta', s, 'no viewport meta: iOS lays the page out 980 px wide and zooms out');
    if (m.overflowPx > 4) add(10, 'overflow', s, `page scrolls sideways by ${m.overflowPx} px` + (m.culprits.length ? ` — ${m.culprits.slice(0, 3).map(c => `${c.sel} (to ${c.right})`).join('; ')}` : ''));
    // every page caps its canvases at 2× (Math.min(2, devicePixelRatio)) by design: 0.6–0.9 of a DPR-3 screen is that cap, below it is a real miss
    for (const c of m.canvases) if (c.cssW > 40 && c.scale < 0.6) add(4, 'blur', s, `canvas ${c.sel} (${c.ctx || '?'}) backing ${c.bw}×${c.bh} for ${c.cssW}×${c.cssH} css = ${(c.scale * m.dpr).toFixed(2)}× px per css px (below the site's 2× cap)`);
    for (const c of m.canvases) if (c.cssW > 40 && c.scale >= 0.6 && c.scale < 0.9) F.push({ p: 0, kind: 'dpr-cap', size: s, msg: `canvas ${c.sel} drawn at ${(c.scale * m.dpr).toFixed(2)}× (the site's 2× cap) on a ${m.dpr}× screen` });
    for (const c of m.canvases) if (c.right > m.vw + 4) add(3, 'canvas-overflow', s, `canvas ${c.sel} runs to ${c.right} px on a ${m.vw} px screen`);
    const shells = m.fixed.filter(f => f.frac >= 0.9 && f.wfrac >= 0.9);
    for (const f of m.fixed) if (!(f.frac >= 0.9 && f.wfrac >= 0.9) && !f.canvasOnly) add(4, 'fixed', s, `${f.pos} ${f.sel} covers ${Math.round(f.frac * 100)}% of the height (${f.h} px), ${Math.round(f.wfrac * 100)}% of the width`);
    if (m.text.under10) add(3 + Math.floor(m.text.under10 / 10), 'text', s, `${m.text.under10} DOM text node(s) under 10 px (min ${m.text.min}) — ${m.text.samples.slice(0, 3).map(t => `${t.sel} ${t.px}px "${t.text}"`).join('; ')}`);
    if (m.taps.under24) add(2 + Math.floor(m.taps.under24 / 10), 'tap24', s, `${m.taps.under24} control(s) under 24 px`);
    if (m.taps.under44) add(1 + Math.floor(m.taps.under44 / 20), 'tap44', s, `${m.taps.under44} of ${m.taps.total - m.taps.inline} controls under 44 px — e.g. ${m.taps.samples.slice(0, 3).map(t => `${t.sel} ${t.w}×${t.h}`).join('; ')}`);
    if (m.svgText.under10) add(1 + Math.floor(m.svgText.under10 / 20), 'svgtext', s, `${m.svgText.under10} SVG text label(s) render under 10 px (min ${m.svgText.min}) — ${m.svgText.samples.slice(0, 3).map(t => `${t.sel} ${t.minPx}px`).join('; ')}`);
    if (m.clipped.length) add(1, 'clipped', s, `content clipped sideways: ${m.clipped.slice(0, 3).map(c => `${c.sel} ${c.scroll}/${c.client}`).join('; ')}`);
    void shells;
  }
  const f = r.fold;
  if (f && !f.failed && f.steps) {
    for (const st of f.steps) {
      if (st.reloaded) add(10, 'fold-reload', st.size, 'the page reloaded on the resize');
      if (st.newErrors.length) add(10, 'fold-error', st.size, `new errors on resize: ${st.newErrors.slice(0, 2).join(' | ')}`);
      if (st.sliderKept === false) add(10, 'fold-slider', st.size, 'the slider value was lost');
      if (st.overflowPx > 4) add(3, 'fold-overflow', st.size, `after resizing, scrolls sideways by ${st.overflowPx} px`);
      for (const c of st.canvases) if (c.scale < 0.6 && c.cssW > 40) add(6, 'fold-blur', st.size, `after resizing, canvas ${c.sel} backing ${c.bw}×${c.bh} for ${c.cssW}×${c.cssH} css (${c.scale}× DPR) — not redrawn at the new size`);
      for (const c of st.canvases) if (c.scale > 1.6 && c.cssW > 40) add(2, 'fold-stale', st.size, `after resizing, canvas ${c.sel} backing ${c.bw}×${c.bh} for ${c.cssW}×${c.cssH} css (${c.scale}× DPR) — kept the old size`);
    }
    if (f.anchor && f.interact.scrolled) {
      const lost = f.steps.filter(st => st.anchorTop == null || st.anchorTop < -0.02 || st.anchorTop > 0.98);
      const drift = Math.max(...f.steps.map(st => st.anchorTop == null ? 1 : Math.abs(st.anchorTop - f.anchor.top)));
      if (lost.length) add(2, 'fold-position', lost.map(x => x.size).join(','), `reading position ("${f.anchor.text}") left the screen after ${lost.map(x => x.size).join(', ')}`);
      else if (drift > 0.25) add(1, 'fold-position', '-', `reading position moved ${Math.round(drift * 100)}% of a screen`);
    }
    if (f.errors && f.errors.length && !f.steps.some(st => st.newErrors.length)) add(2, 'error', 'load', `page errors at load: ${f.errors.slice(0, 2).join(' | ')}`);
  } else if (f && f.failed) add(5, 'fold-failed', '-', f.failed);
  // overflow bands from the sweep
  if (Array.isArray(r.sweep)) {
    const bad = r.sweep.filter(x => x.over > 4).map(x => x.w);
    if (bad.length) {
      const bands = []; for (const w of bad) { const b = bands[bands.length - 1]; if (b && w - b[1] <= 26) b[1] = w; else bands.push([w, w]); }
      F.push({ p: 0, kind: 'sweep', size: '-', msg: `overflows at widths ${bands.map(b => b[0] === b[1] ? b[0] : b[0] + '–' + b[1]).join(', ')}` });
    }
  }
  return { page: r.page, tier: r.tier, pts, score: pts * USE[r.tier || 3], findings: F, rec: r };
}

const rows = recs.map(analyse).sort((a, b) => b.score - a.score || a.page.localeCompare(b.page));
const kinds = rows.reduce((o, r) => { for (const f of r.findings) (o[f.kind] = o[f.kind] || new Set()).add(r.page); return o; }, {});
let md = '';
md += `| # | page | tier | severity | score | overflow (ph/out/in-up/in-side) | text<10 | taps<44 | fixed>20% | canvas blur | fold |\n|---|---|---|---|---|---|---|---|---|---|---|\n`;
rows.forEach((r, i) => {
  const s = r.rec.sizes || {};
  const ov = SIZES.map(z => s[z] && !s[z].failed ? s[z].overflowPx : 'x').join('/');
  const mx = (k, fn) => Math.max(0, ...SIZES.map(z => s[z] && !s[z].failed ? fn(s[z]) : 0));
  const fold = r.findings.filter(f => f.kind.startsWith('fold')).map(f => f.kind.replace('fold-', '')).filter((v, j, a) => a.indexOf(v) === j).join(', ') || 'ok';
  md += `| ${i + 1} | \`${r.page}\` | ${r.tier} | ${r.pts} | ${r.score} | ${ov} | ${mx('t', m => m.text.under10)} | ${mx('t', m => m.taps.under44)} | ${mx('t', m => m.fixed.filter(f => !(f.frac >= .9 && f.wfrac >= .9) && !f.canvasOnly).length)} | ${mx('t', m => m.canvases.filter(c => c.scale < .6 && c.cssW > 40).length)} | ${fold} |\n`;
});
md += '\n\n### Per-page detail\n\n';
for (const r of rows) {
  if (!r.findings.length) continue;
  md += `#### \`${r.page}\` — tier ${r.tier}, score ${r.score}\n\n`;
  const byKind = {};
  for (const f of r.findings) (byKind[f.kind + '|' + f.msg.replace(/\d+ px|\d+%|\(\d+ px\)/g, '#')] ||= { ...f, sizes: [] }).sizes.push(f.size);
  for (const f of Object.values(byKind).sort((a, b) => b.p - a.p)) md += `- **${f.kind}** [${[...new Set(f.sizes)].join(', ')}] ${f.msg}\n`;
  md += '\n';
}
md += '\n### Which pages each kind hits\n\n' + Object.entries(kinds).map(([k, v]) => `- **${k}** (${v.size}): ${[...v].sort().join(', ')}`).join('\n') + '\n';
const out = arg('--md', null);
if (out) fs.writeFileSync(out, md); else process.stdout.write(md);
fs.writeFileSync(path.join(dir, '_summary.json'), JSON.stringify(rows.map(r => ({ page: r.page, tier: r.tier, pts: r.pts, score: r.score, findings: r.findings })), null, 1));
