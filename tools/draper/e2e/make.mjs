/* Demo A drafted on the real page from its steps: sleeve, cuff, peplum, facings, lace pieces. EA1 … */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES, REPO }) {
  const text = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8');
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t;
    await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name));
    await t.steps(text); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length >= 12, null, { timeout: 8000 }).catch(() => {});
    const s = await p.evaluate(() => { const d = window.__draper, w = d.walk(); return { pieces: Object.keys(d.pattern.pieces), seams: w.length, bad: w.filter((x) => !x.ok).map((x) => x.id), blank: d.pattern.pieces.cuff && d.pattern.pieces.cuff.blank }; });
    ok(s.pieces.length === 12 && s.seams === 12 && !s.bad.length && s.blank === 'folded', `EA1.${name} Demo A's steps give twelve pieces and twelve seams that all walk`, JSON.stringify(s));
    await p.click('#fit'); await t.frames(); ok((await t.flat()) <= 0, `EA2.${name} the page does not scroll sideways`); await t.shot(`make-demo-a-${name}`);
    await toTab(p, 'print'); const pages = await p.textContent('#pages'); ok(/\d+ pages/.test(pages), `EA3.${name} it lays out for printing`, pages);
    await t.c.close();
  }
}
