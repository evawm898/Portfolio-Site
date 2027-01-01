/* The drape panel on the real page: Demo B drafted from its steps (flutter sleeves) and Demo A's bodice with its sleeves and
   peplum, each sewn, hung on the PLACEHOLDER body and solved in the worker. Chromium here has no WebGPU that the page needs:
   the garment runs on the JavaScript solver, which is the only one with self-collision. ED1 … */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES, REPO }) {
  const steps = (k) => fs.readFileSync(path.join(REPO, `tools/draper/demos/demo-${k}-steps.txt`), 'utf8');
  const state = (p) => p.evaluate(() => { const q = (id) => document.getElementById(id), d = (id) => ({ ...q(id)?.dataset, text: q(id)?.textContent || '' }); return { say: d('drapeSay'), mode: d('drapeMode'), cross: d('drapeCross'), strain: d('drapeStrain'), pieces: d('drapePieces').text, left: d('drapeLeft').text, cards: d('drapeCards').text, body: d('drapeBody').text, scale: q('drapeScale') && !q('drapeScale').hidden }; });
  /* the picture itself: a screenshot of the canvas, read here (a WebGL canvas cannot be read back from the page after it is shown) */
  const { decodePNG } = await import(pathToFileURL(path.join(REPO, 'tools/pngdec.mjs')).href);
  const drawn = async (p) => { const el = await p.$('#drapeView'); await el.scrollIntoViewIfNeeded(); const box = await p.evaluate(() => { const r = document.getElementById('drapeView').getBoundingClientRect(), b = document.getElementById('body').getBoundingClientRect(); return { w: r.width, h: r.height, in: r.left >= b.left - 0.5 && r.right <= b.right + 0.5 }; }), png = await el.screenshot(), img = decodePNG(png), d = img.data ?? img.pixels ?? img.rgba, n = d.length / (img.width * img.height), seen = new Set(); for (let i = 0; i < d.length; i += n * 7) seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); return { ...box, colours: seen.size, png }; };
  const rest = (p) => p.waitForFunction(() => ['rest', 'failed'].includes(document.getElementById('drapeSay')?.dataset.state), null, { timeout: 240000 });
  for (const [name, [w, h], demo, follow] of [['folded', SIZES.folded, 'B', ''], ['unfolded', SIZES.unfolded, 'B', 'still'], ['unfolded-a', SIZES.unfolded, 'A', '']]) {
    const t = await open(w, h), { p } = t, k = demo.toLowerCase();
    await toTab(p, 'file'); await demoBlock(p, 'AB'.indexOf(demo)); await p.waitForFunction((d) => new RegExp(`^Demo ${d}`).test(window.__draper.project.name), demo);
    await t.steps(steps(k)); await p.waitForFunction((n) => Object.keys(window.__draper.pattern.pieces).length >= n, demo === 'A' ? 12 : 3, { timeout: 8000 });
    const walks = await p.evaluate(() => window.__draper.walk().filter((s) => !s.ok).map((s) => s.id)); ok(walks.length === 0, `ED1.${name} Demo ${demo} from its steps: every seam walks`, walks.join());
    await toTab(p, 'drape'); await p.waitForSelector('#drapeGo'); if (follow) await p.selectOption('#drapeFollow', follow);
    await p.click('#drapeGo'); await rest(p); await t.frames();
    const s = await state(p);
    ok(s.say.state === 'rest' && /^At rest after \d/.test(s.say.text), `ED2.${name} it is solved and comes to rest`, s.say.text);
    ok(s.cross.start === '0' && s.cross.most === '0' && s.cross.now === '0' && /0 crossings at the start and 0 since/.test(s.cross.text), `ED3.${name} zero crossings: at the start, at the worst and at rest`, JSON.stringify(s.cross));
    ok(['live', 'still'].includes(s.mode.mode) && /took \d+\.\d ms here/.test(s.mode.text) && (follow !== 'still' || (s.mode.mode === 'still' && /^Solved off-screen/.test(s.mode.text))), `ED4.${name} the mode in use is said, with the time a frame took (${s.mode.mode})`, s.mode.text);
    { const pf = await p.evaluate(() => { const e = document.getElementById('drapePerf'), r = e.getBoundingClientRect(), g = document.getElementById('drapeStage').getBoundingClientRect(); return { text: e.textContent, steps: Number(e.dataset.steps), seen: !e.hidden && r.width > 60 && r.height > 10, inside: r.left >= g.left && r.right <= g.right + 0.5 && r.top >= g.top && r.bottom <= g.bottom, size: parseFloat(getComputedStyle(e).fontSize) }; });
      ok(pf.seen && pf.inside && pf.size >= 12 && pf.steps > 5 && (s.mode.mode === 'live' ? /^average \d+\.\d ms a frame, worst \d+\.\d · \d+ fps, lowest \d+ · [\d,]+ points at 20 mm$/ : /^average \d+\.\d ms a frame, worst \d+\.\d · solved off-screen · [\d,]+ points at 20 mm$/).test(pf.text), `ED5b.${name} the frame time${s.mode.mode === 'live' ? ' and frames a second are' : ' is'} written on the picture, readable at a glance`, JSON.stringify(pf)); }
    ok(s.scale && /^Approximate\. Most stretch: \d/.test(s.strain.text), `ED5.${name} the stretch map is labelled approximate and gives its numbers`, s.strain.text);
    ok(demo === 'B' ? /Front ×2, Back ×2, Flutter sleeve ×2/.test(s.pieces) && /Black viscose jersey.*Tuned to its card at this mesh/.test(s.cards) : /Front ×2, Back ×2, Sleeve ×2, Peplum front ×2, Peplum back ×2/.test(s.pieces) && /lace \(cut from the overlay\)/.test(s.left) && /Cuff/.test(s.left) && /Ivory crepe/.test(s.cards) && /Ivory chiffon/.test(s.cards), `ED6.${name} the pieces, what is left out, and each piece's own fabric are listed`, `${s.pieces} | ${s.left} | ${s.cards}`);
    ok(/body shown on the body tab/.test(s.body) && /assumed, the arms among them/.test(s.body) && (demo === 'B' || /PLACEHOLDER values/.test(s.body)), `ED7.${name} the body is said to be the body tab's, with what is assumed and what is a PLACEHOLDER`, s.body);
    { const mine = await p.getAttribute('#drapeBody', 'data-body'); await toTab(p, 'body'); await p.waitForSelector('#bodySource'); const theirs = await p.getAttribute('#bodySource', 'data-body'); await toTab(p, 'drape'); await t.frames();
      ok(!!mine && mine === theirs, `ED7b.${name} the drape hung on the very body the body tab shows`, `${mine} / ${theirs}`); }
    const cv = await drawn(p); ok(cv.in && cv.w > 200 && cv.h >= 240 && cv.colours > 12, `ED8.${name} the garment is drawn, inside the panel's width`, JSON.stringify({ ...cv, png: 0 }));
    ok((await t.flat()) <= 0, `ED9.${name} the page does not scroll sideways`);
    await p.evaluate(() => document.getElementById('drapeStage').scrollIntoView({ block: 'start' })); await t.frames(); await t.shot(`drape-${name}`);
    if (name === 'folded') {                                         // a finger turns it; the plain cloth has no scale
      const b = await p.evaluate(() => { const r = document.getElementById('drapeView').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await t.touch('touchStart', [b]); for (let i = 1; i <= 6; i++) await t.touch('touchMove', [[b[0] + 14 * i, b[1]]]); await t.touch('touchEnd', []); await t.frames(); await t.frames();
      const after = await drawn(p); ok(!after.png.equals(cv.png) && after.colours > 12, 'ED10 a finger dragged across it turns the view'); await t.shot('drape-folded-turned');
      await p.selectOption('#drapeMap', 'cloth'); await t.frames(); ok(!(await state(p)).scale, 'ED11 as plain cloth the scale is put away'); await p.evaluate(() => document.getElementById('drapeStage').scrollIntoView({ block: 'start' })); await t.frames(); await t.shot('drape-folded-plain');
    }
    await p.evaluate(() => document.getElementById('drapeSay').scrollIntoView({ block: 'start' })); await t.frames(); await t.shot(`drape-${name}-text`);
    if (name === 'folded') {                                         // the body in hand becomes a scan: the tab says the drape is of another body, and the next drape is on the scan
      await p.evaluate(async () => { const BN = await import('/draper/body-now.js'), B = await import('/draper/body.js'), src = B.fromMeasurements(B.PLACEHOLDER); BN.picked.scan = { mesh: { positions: src.mesh.positions, index: src.mesh.index }, name: 'made-up.obj' }; BN.picked.units = 'cm'; BN.picked.up = 'y'; });
      await toTab(p, 'check'); await toTab(p, 'drape'); await t.frames();
      ok(await p.isVisible('#drapeOtherBody'), 'ED12 when the body in hand changes, the tab says the drape shown is of the body before');
      await p.click('#drapeGo'); await rest(p); await t.frames(); const z = await state(p);
      ok(z.say.state === 'rest' && /scan/.test(z.body) && /Flutter sleeve/.test(z.left + (await p.textContent('#drapeNotes'))) && !/Flutter sleeve ×2/.test(z.pieces) && z.cross.start === '0' && z.cross.most === '0' && !(await p.isVisible('#drapeOtherBody')), 'ED13 draped again, it hangs on the scan: the sleeves are left out and said, and nothing crosses', JSON.stringify([z.body, z.pieces, z.cross]));
      await p.evaluate(() => document.getElementById('drapeStage').scrollIntoView({ block: 'start' })); await t.frames(); await t.shot('drape-folded-scan');
    }
    await t.c.close();
  }
}
