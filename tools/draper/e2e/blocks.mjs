/* The blocks tab on the real page: the PLACEHOLDER body, a woven set drafted from it, on the canvas, its seams walking. EK1 … */
import { enter, toTab } from '../nav.mjs';
export default async function ({ open, ok, SIZES }) {
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t;
    await toTab(p, 'blocks'); await t.frames();
    ok((await p.inputValue('#m-bust')) === '' && (await p.locator('#placeholderSay').count()) === 0, `EK1.${name} the form starts empty: no measurement is filled in for anyone`);
    await p.click('#draftBlock'); await t.frames();
    ok(/Missing for this block/.test(await p.textContent('#blockError')), `EK2.${name} drafting with nothing measured is refused, naming what is missing`);
    await p.click('#placeholderBody'); await t.frames();
    ok((await p.inputValue('#m-bust')) === '88' && /PLACEHOLDER/.test(await p.textContent('#placeholderSay')), `EK3.${name} the placeholder body fills the form and is labelled a placeholder`);
    await p.click('#draftBlock'); await t.frames();
    ok(/no default/.test(await p.textContent('#blockError')) && (await p.inputValue('#ease-bust')) === '', `EK4.${name} a woven block without ease is refused: the ease fields are empty until the user fills them`);
    await t.shot(`blocks-form-${name}`);
    await p.click('#easeSuggest'); await t.frames();
    ok((await p.inputValue('#ease-bust')) === '8' && (await p.inputValue('#ease-waist')) === '4', `EK5.${name} the suggestion 8 / 4 is filled in only when asked for`);
    await p.click('#draftBlock'); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length === 5, null, { timeout: 8000 }).catch(() => {}); await p.evaluate(() => window.__draper.idle()); await t.frames();
    const s = await p.evaluate(() => { const d = window.__draper, wk = d.walk(); return { pieces: Object.keys(d.pattern.pieces).join(), seams: wk.length, bad: wk.filter((x) => !x.ok).map((x) => x.id), name: d.project.name, notes: d.pattern.notes, kept: Object.keys(localStorage).filter((k) => /measure/.test(k)).join(), steps: d.project.steps.length }; });
    ok(s.pieces === 'front,back,sleeve,skirt_front,skirt_back' && s.seams === 7 && !s.bad.length && s.steps === 0, `EK6.${name} a woven set is drafted as a new project: five pieces, seven seams, all walking`, JSON.stringify(s));
    ok(/PLACEHOLDER/.test(s.notes) && s.kept === 'draper.measurements', `EK7.${name} the pattern says it is from placeholder measurements; they are kept under draper.measurements and nowhere else`, s.kept);
    const rep = await p.evaluate(() => ['reportMeasured', 'reportChosen', 'reportWorked', 'reportAssumed', 'reportWalk'].map((id) => document.getElementById(id)?.textContent || ''));
    ok(/Bust: 88 cm/.test(rep[0]) && /Bust ease: 8 cm/.test(rep[1]) && /Front waist dart: 4\.68 cm/.test(rep[2]) && /Skirt length: 60 cm/.test(rep[3]) && /7 seams checked, all match/.test(rep[4]), `EK8.${name} the report shows what was measured, chosen, worked out and assumed`, rep[4]);
    await p.click('#fit'); await t.frames(); ok((await t.flat()) <= 0, `EK9.${name} the page does not scroll sideways`); await t.shot(`blocks-set-${name}`);
    const wide = await p.evaluate(() => [...document.querySelectorAll('#body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).length); ok(wide === 0, `EK10.${name} nothing in the panel runs past the edge of the screen`, wide);
    await p.evaluate(() => { document.getElementById('body').scrollTop = 1e6; }); await t.frames(); await t.shot(`blocks-report-${name}`);
    await toTab(p, 'check'); await t.frames(); ok(/7 of 7|all|match/i.test(await p.textContent('#walkSummary')), `EK11.${name} the check tab walks the same seams`, await p.textContent('#walkSummary')); await t.shot(`blocks-canvas-${name}`);
    await p.reload(); await p.waitForSelector('html[data-ready]'); await enter(p); await toTab(p, 'blocks'); await t.frames();
    ok((await p.inputValue('#m-waist')) === '70', `EK12.${name} the measurements are still on the device after a reload`);
    await t.c.close();
  }
}
