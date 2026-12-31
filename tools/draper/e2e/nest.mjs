/* The layout panel on the real page: Demo A drafted from its steps, laid on 140 x 230, then on a cloth too narrow. EL1 … */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES, REPO }) {
  const text = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8');
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t;
    await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name));
    await t.steps(text); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length >= 12, null, { timeout: 8000 });
    await toTab(p, 'layout'); await p.waitForSelector('#stock-main-width_cm');
    const type = async (role, k, v) => { await p.fill(`#stock-${role}-${k}`, String(v)); await p.dispatchEvent(`#stock-${role}-${k}`, 'change'); await t.frames(); };
    await type('main', 'width_cm', 140); await type('main', 'length_cm', 230);
    const said = await p.textContent('#result-main'); ok(/^Fits: 0\.\d\d m of 2\.30 m used/.test(said), `EL1.${name} Demo A's main cloth, 140 x 230: it fits`, said);
    const cv = await p.evaluate(() => { const c = document.querySelector('canvas[data-layout="main"]'), r = c.getBoundingClientRect(), b = document.getElementById('body').getBoundingClientRect(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 97) if (d[i]) n++; return { w: r.width, in: r.left >= b.left - 0.5 && r.right <= b.right + 0.5, n }; });
    ok(cv.in && cv.w > 150 && cv.n > 50, `EL2.${name} the cloth is drawn inside the panel's width`, JSON.stringify(cv));
    ok((await t.flat()) <= 0, `EL3.${name} the page does not scroll sideways`);
    ok((await p.evaluate(() => window.__draper.project.stock.main.width_cm)) === 140, `EL4.${name} the cloth on hand is kept in the project`);
    await p.evaluate(() => document.querySelector('canvas[data-layout="main"]').scrollIntoView({ block: 'start' })); await t.frames(); await t.shot(`nest-fits-${name}`);
    await type('main', 'width_cm', 60); await type('main', 'length_cm', 200);
    const short = await p.textContent('#result-main'), fixes = await p.$$eval('[data-fixes="main"] [data-fix]', (l) => l.map((n) => [n.dataset.fix, /With this it fits/.test(n.textContent)]));
    ok(/^! /.test(short) && fixes.some((f) => f[1]), `EL5.${name} 60 x 200: it does not fit, and at least one fix would make it`, `${short} ${JSON.stringify(fixes)}`);
    await p.evaluate(() => document.querySelector('#result-main').scrollIntoView({ block: 'start' })); await t.frames(); await t.shot(`nest-narrow-${name}`);
    await type('main', 'width_cm', 90); await type('main', 'length_cm', 80);
    const over = await p.textContent('#result-main'); ok(/^! \d+ cm short/.test(over), `EL6.${name} 90 x 80: too short, by how much`, over);
    await p.evaluate(() => document.querySelector('canvas[data-layout="main"]').scrollIntoView({ block: 'end' })); await t.frames(); await t.shot(`nest-short-${name}`);
    await type('main', 'width_cm', 60); await type('main', 'length_cm', 200);
    await p.click('#apply-main-crosswise'); await t.frames(); const after = await p.textContent('#result-main');
    ok(/^Fits/.test(after) && (await p.isChecked('#stock-main-crosswise_ok')), `EL7.${name} "apply" on cutting across the cloth: it fits, and the box is ticked`, after);
    await p.evaluate(() => document.querySelector('canvas[data-layout="main"]').scrollIntoView({ block: 'start' })); await t.frames(); await t.shot(`nest-crosswise-${name}`);
    await type('overlay', 'width_cm', 90); await type('overlay', 'length_cm', 80); const before = await p.evaluate(() => Object.keys(window.__draper.pattern.pieces).length);
    const btn = await p.$('[id^="apply-overlay-seam"]'); if (btn) { await btn.click(); await t.frames(); }
    ok(btn && (await p.evaluate(() => Object.keys(window.__draper.pattern.pieces).length)) === before + 1, `EL8.${name} "apply" on a seam does its step: one piece more`);
    await t.c.close();
  }
}
