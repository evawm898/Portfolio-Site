/* The Claude loop on the page: copy the description, paste steps, see the diff, accept, undo. EQ1 … */
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES }) {
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t, json = () => p.evaluate(() => JSON.stringify(window.__draper.pattern)), nSteps = () => p.evaluate(() => window.__draper.project.steps.length);
    await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name));
    await toTab(p, 'claude'); await p.click('#claudeShow'); const text = await p.textContent('#claudeText');
    ok(/DRAPER PROJECT "Demo A/.test(text) && /FABRIC CARDS/.test(text) && /HOW TO ANSWER/.test(text) && /front "Front"/.test(text), `EQ1.${name} "copy for Claude" gives the project as text`); await p.click('#claudeShow');
    const before = await json(), n0 = await nSteps();
    await p.fill('#claudeEdit', 'Sure.\n```steps\nlengthen piece=front by=2\nlengthen piece=back by=2\nrect piece=tie width=80 height=6 cut=2\n```'); await p.click('#claudeTry');
    const diff = await p.textContent('#claudeDiff'), said = await p.textContent('#claudeSay');
    ok(/3 steps can be done/.test(said) && /Every seam matches/.test(said) && /New piece Tie/.test(diff) && /Front: /.test(diff) && (await json()) === before, `EQ2.${name} a pasted edit is tried and shown as a before/after; nothing has changed yet`, said + diff);
    await t.shot(`claude-diff-${name}`); ok((await t.flat()) <= 0, `EQ3.${name} no sideways scroll`);
    await p.click('#claudeReject'); ok((await json()) === before && (await nSteps()) === n0, `EQ4.${name} reject leaves everything as it was`);
    await p.click('#claudeTry'); await p.click('#claudeAccept'); const after = await json();
    ok(after !== before && (await nSteps()) === n0 + 3 && (await p.evaluate(() => window.__draper.walk().every((x) => x.ok))) && (await p.evaluate(() => !!window.__draper.pattern.pieces.tie)), `EQ5.${name} accept does the three steps, and the seams still walk`);
    await p.click('#claudeUndo'); ok((await json()) === before && (await nSteps()) === n0, `EQ6.${name} "undo that edit" takes all three back: the pattern is exactly as before`);
    await p.fill('#claudeEdit', 'lengthen piece=front by=2\nlengthen piece=nope by=1'); await p.click('#claudeTry'); const bad = await p.textContent('#claudeSay');
    ok(/Step 2 cannot be done/.test(bad) && /Some seams would not match/.test(bad), `EQ7.${name} an edit with a step that cannot be done, or that breaks a seam, says so before anything changes`, bad);
    await t.c.close();
  }
}
