/* The review tab on the real page: Demo A drafted, a 40 % stretch knit card put in as the main cloth through the project tab,
   and the reduction warning with its amount. ER1 … */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES, REPO, tmp }) {
  const text = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8').replace(/^(match-point seam=peplum_side|closure seam=centre_back).*$/gm, ''), file = path.join(tmp, 'knit.json');
  fs.writeFileSync(file, JSON.stringify({ format: 'em-fabric-card', version: 1, name: 'Test knit, 40 %', kind: 'knit', source: 'invented', weight_gsm: 170, stretch: { load_N_per_m: 98.1, warp_pct: 25, weft_pct: 40 }, recovery_pct: 88, bending_length_cm: { warp: 1.5, weft: 1.1 }, drape: { coefficient_pct: 28, sample_cm: 30, disc_cm: 18 }, friction: 0.4 }));
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t, codes = (id) => p.$$eval(`#${id} > li`, (l) => l.map((x) => x.dataset.code));
    await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name));
    await t.steps(text); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length >= 12, null, { timeout: 8000 });
    await toTab(p, 'review'); await t.frames();
    const say = await p.textContent('#reviewSay'), errs = await codes('reviewErrors');
    ok(/^1 thing to put right/.test(say) && errs.join() === 'match-missing' && !(await codes('reviewWarnings')).includes('ease-for-knit'), `ER1.${name} Demo A in its own cloth: one thing stops printing, and no reduction is asked for`, `${say} ${errs}`);
    await t.shot(`rules-demo-a-${name}`);
    /* tap the error: its seam's piece is picked on the drawing; apply its step: the error goes */
    await p.click('#reviewErrors .dp-rev-text'); ok((await p.evaluate(() => window.__draper.state.sel.piece)) === 'peplum_front', `ER2.${name} tapping an item picks its piece on the drawing`);
    await p.click('#reviewErrors .dp-btn'); await t.frames(); ok(/^Nothing stops printing/.test(await p.textContent('#reviewSay')) && (await p.$('#reviewErrors')) === null, `ER3.${name} "apply" does the step, and nothing stops printing`);
    /* the knit card, through the project tab: open the file, make it the main cloth */
    await toTab(p, 'project'); await p.setInputFiles('#cardFile', file); await p.waitForFunction(() => window.__draper.project.cards.length === 4);
    const pickRole = async (card, role) => { const sel = await p.evaluateHandle((n) => [...document.querySelectorAll('.dp-ref')].find((d) => d.querySelector('.dp-lead') && d.querySelector('.dp-lead').textContent === n).querySelector('select'), card); await sel.asElement().selectOption(role); await t.frames(); };
    await pickRole('Ivory crepe', 'other'); await pickRole('Test knit, 40 %', 'main');
    ok((await p.evaluate(() => window.__draper.project.cards.find((c) => c.role === 'main').card.name)) === 'Test knit, 40 %', `ER4.${name} the knit card is the main cloth`);
    await toTab(p, 'review'); await t.frames();
    const warn = await p.$eval('#reviewWarnings [data-code="ease-for-knit"] .dp-rev-text', (n) => n.textContent).catch(() => '');
    ok(/stretches 40 % across/.test(warn) && /by about 15\.[23] cm, to 79\.2 cm/.test(warn), `ER5.${name} THE GATE: the woven bodice with a 40 % knit card asks for a reduction, with its amount in cm`, warn);
    await p.$eval('#reviewWarnings [data-code="ease-for-knit"]', (n) => n.scrollIntoView({ block: 'start' })); await t.frames(); await t.shot(`rules-knit-${name}`);
    /* a question: answer it, and it moves to what is assumed, and is kept with the project */
    const before = (await codes('reviewAsks')).length; await p.$eval('#ask-peplum-shape-rectangle', (n) => n.scrollIntoView({ block: 'center' })); await p.click('#ask-peplum-shape-rectangle'); await t.frames();
    const kept = await p.evaluate(() => window.__draper.project.choices);
    ok((await codes('reviewAsks')).length === before - 1 && (await codes('reviewAssumed')).join() === 'peplum-shape' && kept.length === 1 && kept[0].choice === 'rectangle', `ER6.${name} an answer is kept in the project and shown as assumed`, JSON.stringify(kept));
    await p.$eval('#reviewAssumed', (n) => n.scrollIntoView({ block: 'end' })); await t.frames(); await t.shot(`rules-asks-${name}`);
    ok((await t.flat()) <= 0, `ER7.${name} the page does not scroll sideways`);
    await t.c.close();
  }
}
