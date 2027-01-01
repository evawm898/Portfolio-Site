/* Hard errors hold the PDF: a seam with no match point cannot be printed until it has one. EH1 … */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES, REPO }) {
  const all = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8').split('\n');
  const closure = all.find((l) => /^match-point seam=peplum_side/.test(l)), rest = all.filter((l) => !/^match-point seam=peplum_side/.test(l)).join('\n');
  const t = await open(...SIZES.folded), { p } = t;
  await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name));
  await t.steps(rest); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length >= 12, null, { timeout: 8000 }).catch(() => {});
  await toTab(p, 'print'); await t.frames();
  const a = await p.evaluate(() => { const e = document.getElementById('held'), b = document.getElementById('makePdf'); const c = e && getComputedStyle(e); return { text: e ? e.textContent : null, off: b.disabled, colour: c && c.color, border: c && c.borderLeftColor }; });
  ok(!!a.text && /match point/i.test(a.text) && a.off, 'EH1 with a match point missing the print tab names the error and the PDF button is off', JSON.stringify(a));
  /* DESIGN.md rule 2: no red on this site. An error is ink text behind a 3 px plum rule (MEGA-PLAN, Decisions for Eva). */
  ok(/169,\s*140,\s*200/.test(a.border || ''), 'EH2 the error is marked apart: ink text behind the plum rule', `${a.colour} / ${a.border}`);
  await t.shot('hold-blocked-folded');
  await t.steps(closure); await toTab(p, 'print'); await t.frames();
  const b = await p.evaluate(() => ({ held: !!document.getElementById('held'), off: document.getElementById('makePdf').disabled }));
  ok(!b.held && !b.off, 'EH3 once the match point is there the PDF can be made', JSON.stringify(b));
  await t.c.close();
}
