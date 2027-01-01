/* The sew tab on the real page: Demo A and Demo B drafted from their steps, the instructions shown, copied out as a PDF. ES1 … */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES, REPO }) {
  const A = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8'), B = /```steps\n([\s\S]*?)```/.exec(fs.readFileSync(path.join(REPO, 'docs/draper-ops.md'), 'utf8'))[1];
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    for (const [demo, text, pieces] of [['A', A, 12], ['B', B, 2]]) {
      const t = await open(w, h), { p } = t;
      await toTab(p, 'file'); await demoBlock(p, 'AB'.indexOf(demo)); await p.waitForFunction((d) => new RegExp(`^Demo ${d}`).test(window.__draper.project.name), demo);
      await t.steps(text); await p.waitForFunction((n) => Object.keys(window.__draper.pattern.pieces).length >= n, pieces, { timeout: 8000 }).catch(() => {});
      await toTab(p, 'sew'); await t.frames();
      const installed = (await p.locator('[data-missing="closure"]').count()) === 0;
      if (demo === 'A' && installed) { await p.selectOption('#sewSeam', 'centre_back'); await p.selectOption('#sewKind', 'hooks'); await p.click('#sewClosure'); await t.frames(); const hw = await p.textContent('#sewHardware'); ok(/17 hooks/.test(hw), `ES0.${name} the closure button puts 17 hooks on Demo A's centre back`, hw); }
      else if (demo === 'A') ok(await p.locator('#sewClosure').isDisabled(), `ES0.${name} until the step is installed the closure button is off, and says why`);
      const s = await p.evaluate(() => ({ steps: [...document.querySelectorAll('#sewSteps > li')].map((li) => li.dataset.step), text: document.querySelector('#sewSteps').textContent, count: document.querySelector('#sewCount').textContent, cut: document.querySelectorAll('[data-cut] li').length }));
      ok(s.steps.length >= (demo === 'A' ? 17 : 5) && s.cut === pieces && /Why: /.test(s.text) && (demo === 'A' ? /gather 40\.0 cm to 22\.0 cm/.test(s.text) && /French seam/.test(s.text) && s.steps[0] === 'prep:overlay' : /clear elastic/.test(s.text) && /stretch stitch/.test(s.text)) && !/serg|overlock|coverstitch/i.test(s.text), `ES1.${name}.${demo} the sew tab shows the cutting list and every step with its reason`, JSON.stringify({ n: s.steps.length, cut: s.cut, c: s.count }));
      ok((await t.flat()) <= 0, `ES2.${name}.${demo} the page does not scroll sideways`);
      await p.evaluate(() => document.querySelector('#sewSteps').scrollIntoView({ block: 'start' })); await t.frames(); await t.shot(`instruct-demo-${demo.toLowerCase()}-${name}`);
      if (name === 'unfolded') {
        const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click('#sewPdf')]), f = await dl.path(), bytes = fs.readFileSync(f).toString('latin1');
        ok(bytes.startsWith('%PDF-1.4') && /instructions/.test(bytes) && /\.pdf$/.test(dl.suggestedFilename()), `ES3.${demo} "make the PDF" hands over a PDF of the instructions`, dl.suggestedFilename());
        const [tx] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click('#sewSave')]); ok(/instructions\.txt$/.test(tx.suggestedFilename()) && /SEW/.test(fs.readFileSync(await tx.path(), 'utf8')), `ES4.${demo} "save as text" hands over the text`);
      }
      await p.evaluate(() => document.querySelector('#sewPiece').scrollIntoView({ block: 'center' })); await t.frames(); await t.shot(`instruct-demo-${demo.toLowerCase()}-${name}-top`);
      await t.c.close();
    }
  }
}
