/* The fit tab on the real page: record "back neck pinch 1.5", apply it, and see block version 2 with every seam matching; on
   the bodice and on Demo A drafted from its steps. EY1 … */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, near, SIZES, REPO }) {
  const text = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8');
  const neck = (p) => p.evaluate(() => { const b = window.__draper.project.block.pattern.pieces.back, [a, h1, h2, z] = [b.points[b.edges.find((e) => e.id === 'neck').from], ...b.edges.find((e) => e.id === 'neck').curve, b.points[b.edges.find((e) => e.id === 'neck').to]]; let L = 0, q = a; for (let i = 1; i <= 400; i++) { const t = i / 400, u = 1 - t, r = [0, 1].map((k) => u ** 3 * a[k] + 3 * u * u * t * h1[k] + 3 * u * t * t * h2[k] + t ** 3 * z[k]); L += Math.hypot(r[0] - q[0], r[1] - q[1]); q = r; } return L; });
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t, state = () => p.evaluate(() => { const d = window.__draper, wk = d.walk(); return { version: d.project.block.version, past: d.project.block.past.length, draft: !!d.project.draft, seams: wk.length, bad: wk.filter((x) => !x.ok).map((x) => x.id), fittings: (d.project.fittings || []).length, pieces: Object.keys(d.pattern.pieces).length }; });
    /* the bodice */
    await toTab(p, 'file'); await p.click('#example'); await p.waitForFunction(() => window.__draper.project.block.name === 'Basic bodice' && window.__draper.project.block.version === 1);
    const n0 = await neck(p); await toTab(p, 'fit'); await t.frames();
    ok((await p.textContent('#fitKind option:checked')) === 'Back neck gapes' && (await p.inputValue('#fitAmount')) === '1.5', `EY1.${name} the fit tab opens on "back neck gapes", 1.5 cm`);
    const pv = await p.textContent('#fitPreview'); ok(/Back neck: 1\.5 cm taken out at the centre back/.test(pv) && /1\.5 cm shorter/.test(pv) && /facing/.test(pv), `EY2.${name} the preview says in words what it will do`, pv);
    await p.fill('#fitAmount', '0'); ok(/^! /.test(await p.textContent('#fitPreview')) && (await p.isDisabled('#fitAdd')), `EY3.${name} an amount of 0 is refused before it can be added`); await p.fill('#fitAmount', '1.5');
    await p.click('#fitAdd'); await t.frames(); ok(/1\. back neck pinch 1\.5 cm/.test(await p.textContent('#fitList')), `EY4.${name} the correction is in the list`);
    await t.shot(`fit-recorded-${name}`);
    await p.click('#fitApply'); await p.waitForFunction(() => window.__draper.project.block.version === 2 && (window.__draper.project.fittings || []).length === 1, null, { timeout: 8000 }).catch(() => {}); await p.evaluate(() => window.__draper.idle()); await t.frames();
    const s = await state(), n1 = await neck(p), res = await p.textContent('#fitResult');
    ok(s.version === 2 && s.past === 1 && !s.draft && s.fittings === 1 && !s.bad.length && s.seams === 3, `EY5.${name} applied: block version 2, version 1 kept, every seam matches`, JSON.stringify(s));
    ok(near(n0 - n1, 1.5, 0.02) && /now version 2/.test(res) && /Done: back neck pinch 1\.5 cm/.test(res) && /All 3 seams match/.test(res), `EY6.${name} the back neck of the block is 1.5 cm shorter, and the result says so`, `${n0} ${n1} ${res}`);
    ok(/v2: fitting of \d{4}-\d\d-\d\d \(toile\): back neck pinch 1\.5 cm/.test(await p.textContent('#fitHistory')) && /1 fitting changed this block/.test(await p.textContent('#fitMaturity')), `EY7.${name} the history shows the fitting and the version it made`);
    ok((await t.flat()) <= 0, `EY8.${name} the page does not scroll sideways`); await p.evaluate(() => { document.getElementById('body').scrollTop = 1e6; }); await t.frames(); await t.shot(`fit-applied-${name}`);
    await toTab(p, 'project'); ok(/version 2/.test(await p.textContent('#blockSay')), `EY9.${name} the project tab shows the block at version 2`);
    /* Demo A, drafted, then fitted */
    await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name));
    await t.steps(text); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length >= 12, null, { timeout: 8000 }).catch(() => {});
    const a0 = await state(), m0 = await neck(p); await toTab(p, 'fit'); await p.fill('#fitAmount', '1.5'); await p.click('#fitAdd');
    await p.selectOption('#fitKind', 'lengthen'); await p.fill('#fitAmount', '2'); await p.click('#fitAdd'); await t.frames();
    await p.click('#fitApply'); await p.waitForFunction(() => (window.__draper.project.fittings || []).length === 1 && !window.__draper.project.draft, null, { timeout: 12000 }).catch(() => {}); await p.evaluate(() => window.__draper.idle()); await t.frames();
    const a1 = await state(), m1 = await neck(p), resA = await p.textContent('#fitResult');
    ok(a0.version === 1 && a1.version === 2 && a1.pieces === a0.pieces && a1.seams === a0.seams && !a1.bad.length && near(m0 - m1, 1.5, 0.02) && /nothing broken/.test(resA), `EY10.${name} Demo A: two corrections applied, block version 2, the design made again with its ${a0.pieces} pieces, all ${a0.seams} seams match`, `${JSON.stringify(a1)} ${resA}`);
    await p.evaluate(() => { document.getElementById('body').scrollTop = 1e6; }); await t.frames(); await t.shot(`fit-demo-a-${name}`);
    await t.c.close();
  }
}
