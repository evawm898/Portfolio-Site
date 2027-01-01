/* The "new" tab on the real page: pictures chosen, their views named, the checklist answered, the taste calls chosen, the project
   drafted and opened. EW1 …  The pictures are drawn here; nothing real. */
import fs from 'node:fs';
import path from 'node:path';
import { toTab } from '../nav.mjs';
export default async function ({ open, ok, SIZES, tmp }) {
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t, text = (id) => p.textContent(`#${id}`), count = (s) => p.locator(s).count(), opts = (id) => p.evaluate((id) => [...document.getElementById(id).options].map((o) => o.value).filter(Boolean).join(), id);
    const state = () => p.evaluate(() => { const d = window.__draper, wk = d.walk(), pr = d.project; return { name: pr.name, pieces: Object.keys(d.pattern.pieces), seams: wk.length, bad: wk.filter((x) => !x.ok).map((x) => x.id), steps: pr.steps.length, choices: (pr.choices || []).map((c) => c.id), low: (pr.choices || []).filter((c) => c.low).map((c) => c.id), notes: pr.notes, cards: pr.cards.map((c) => `${c.role}:${c.card.name}`), refs: pr.references.length, closure: (d.pattern.seams.find((s) => s.id === 'centre_back') || {}).closure || '', block: pr.block.pattern.notes }; });
    await toTab(p, 'new'); await t.frames();
    ok((await count('#newStrip')) === 0 && /No front, back, side, a close-up view yet/.test(await text('newViews')) && /Choose the main cloth first/.test(await text('newNeedCard')) && (await p.inputValue('#newBody')) === '', `EW1.${name} it starts empty: no picture, no cloth, no body, and the four views are asked for`, await text('newViews'));
    /* two drawn pictures */
    const files = []; for (const [k, colour] of [['front', '#7a8fa3'], ['detail', '#a38f7a']]) { const png = await p.evaluate(({ k, colour }) => { const c = document.createElement('canvas'); c.width = 300; c.height = 400; const g = c.getContext('2d'); g.fillStyle = colour; g.fillRect(0, 0, 300, 400); g.fillStyle = '#111'; g.font = '28px sans-serif'; g.fillText(`drawn: ${k}`, 40, 200); return c.toDataURL('image/png').split(',')[1]; }, { k, colour }); const f = path.join(tmp, `ref-${k}-${name}.png`); fs.writeFileSync(f, Buffer.from(png, 'base64')); files.push(f); }
    await p.setInputFiles('#newPics', files); await p.waitForSelector('#newStrip img'); await p.selectOption('#newView0', 'front'); await p.selectOption('#newView1', 'detail'); await t.frames();
    const srcs = await p.evaluate(() => [...document.querySelectorAll('#newStrip img')].map((i) => i.getAttribute('src')));
    ok(srcs.length === 2 && srcs.every((s) => /^blob:/.test(s)) && /No back, side view yet/.test(await text('newViews')) && /low confidence/.test(await text('newViews')), `EW2.${name} two pictures are shown from the device (blob addresses); the back and side views are asked for, with what skipping them costs`, await text('newViews'));

    /* Demo B by hand: a knit */
    await p.selectOption('#newCard-main', 'Viscose jersey'); await p.selectOption('#newBody', 'placeholder'); await t.frames();
    ok(/60 % across: a knit block/.test(await text('newCloth')) && /invented/.test(await text('newCloth')) && /PLACEHOLDER/.test(await text('newBodySay')) && (await opts('newQ-garment')) === 'top,skirt' && (await opts('newQ-closure')) === 'pull-on', `EW3.${name} the jersey makes it a knit block; the body is said to be a placeholder; a knit is offered a top or a skirt, pulled on`, await opts('newQ-garment'));
    await p.click('#newDraft'); await t.frames();
    ok(/Not answered yet: What is it\?/.test(await text('newError')) && /Each answer also needs how sure it is/.test(await text('newError')), `EW4.${name} drafting with nothing answered is refused, naming the questions`, await text('newError'));
    const answer = async (id, choice, sure) => { await p.selectOption(`#newQ-${id}`, choice); await p.selectOption(`#newSure-${id}`, sure); };
    await answer('garment', 'top', 'seen'); await answer('fit', 'close', 'seen'); await answer('neckline', 'boat', 'seen'); await answer('sleeve', 'flutter', 'seen'); await answer('length', 'hip', 'inferred'); await answer('closure', 'pull-on', 'seen'); await answer('layers', 'one', 'guessed'); await t.frames();
    const lowNote = await p.evaluate(() => document.querySelector('[data-question="closure"] [data-low]')?.textContent || '');
    ok(/All 7 answered/.test(await text('newLeft')) && /none is here: low confidence/.test(lowNote) && /How does it open\? Pull-on\. Low confidence: no back view/.test(await text('newAssumed')) && /How many layers\? One layer\. Low confidence: marked as a guess/.test(await text('newAssumed')), `EW5.${name} seven answers; the closure, read with no back view, and the guessed layer count are listed as assumptions before anything is drafted`, await text('newAssumed'));
    await p.evaluate(() => document.querySelector('[data-question="neckline"]').scrollIntoView({ block: 'start', behavior: 'instant' })); await t.frames(); await t.shot(`reference-checklist-${name}`);
    await p.click('#newDraft'); await t.frames();
    ok(/Not chosen yet: How wide is the flutter/.test(await text('newError')) && (await count('[data-taste="flutter_flare"] .dp-btn--go')) === 0, `EW6.${name} the taste call has no default: drafting is refused until it is chosen`, await text('newError'));
    const cons = await p.evaluate(() => [...document.querySelectorAll('[data-taste="flutter_flare"] .dp-rev-opt')].map((n) => n.textContent).join(' | '));
    ok(/36\.4 cm/.test(cons) && /44\.8 cm/.test(cons) && /56 cm/.test(cons), `EW7.${name} each option shows its consequence in numbers: a hem of 36.4, 44.8 or 56 cm`, cons);
    await p.evaluate(() => document.querySelector('[data-taste="flutter_flare"]').scrollIntoView({ block: 'start', behavior: 'instant' })); await t.frames(); await t.shot(`reference-taste-${name}`);
    await p.click('#newT-flutter_flare-1\\.6'); await t.frames(); await p.fill('#newName', 'Boat-neck top (invented)');
    await p.click('#newDraft'); await p.waitForFunction(() => window.__draper.project.name === 'Boat-neck top (invented)', null, { timeout: 10000 }).catch(() => {}); await p.evaluate(() => window.__draper.idle()); await t.frames();
    let s = await state();
    ok(s.name === 'Boat-neck top (invented)' && s.pieces.join() === 'front,back,sleeve' && s.seams === 4 && !s.bad.length && s.steps > 15 && s.cards.join() === 'main:Viscose jersey' && s.refs === 0, `EW8.${name} Demo B is drafted and opened as a new project: front, back, sleeve, four seams all walking; the pictures are not in it`, JSON.stringify({ ...s, notes: '' }));
    ok(s.choices.includes('taste-flutter_flare') && s.low.join() === 'read-closure,read-layers' && /Assumptions:\n- How does it open/.test(s.notes) && /PLACEHOLDER/.test(s.notes) && /PLACEHOLDER/.test(s.block), `EW9.${name} the taste call and the reads are in the project's choices, the low ones marked; the notes list the assumptions and the placeholder body`, s.low.join());
    ok(/3 pieces from the block/.test(await text('newDone')) && /4 seams checked, all match/.test(await text('newDone')) && /nothing that stops printing/.test(await text('newDone')) && /PLACEHOLDER/.test(await text('newDoneAssumed')), `EW10.${name} the tab says what was drafted and what was assumed`, await text('newDone'));
    await p.click('#fit'); await t.frames(); await t.shot(`reference-demo-b-${name}`);
    await toTab(p, 'review'); await t.frames(); ok((await count('#reviewErrors')) === 0, `EW11.${name} the review tab has no errors for it`); 
    await toTab(p, 'project'); await t.frames(); ok(/pivot piece=sleeve/.test(await p.textContent('#body')) || (await count('#copySteps')) === 1, `EW12.${name} its steps are under project`);

    /* Demo A from the button: a woven, with an overlay */
    await toTab(p, 'new'); await t.frames(); await p.click('#newDemoA'); await t.frames();
    ok((await opts('newQ-closure')) === 'hooks,snaps,lacing,zipper' && (await p.inputValue('#newQ-closure')) === 'hooks' && /cannot be pulled on/.test(await text('newClosureWhy')) && (await p.inputValue('#newCard-overlay')) === 'Chiffon' && (await count('[data-taste]')) === 4 && (await count('[data-taste] .dp-btn--go')) === 4, `EW13.${name} Demo A: a woven is not offered a pull-on; hooks are proposed; overlay and third cloth are asked for; four taste calls`, await opts('newQ-closure'));
    await p.selectOption('#newQ-closure', 'zipper'); await t.frames(); await p.click('#newDraft'); await t.frames();
    ok(/zipper needs its reason/.test(await text('newError')) && (await count('#newWhy')) === 1, `EW14.${name} a zipper is refused until its reason is typed`, await text('newError'));
    await p.selectOption('#newQ-closure', 'hooks'); await t.frames();
    await p.click('#newDraft'); await p.waitForFunction(() => /Demo A/.test(window.__draper.project.name), null, { timeout: 15000 }).catch(() => {}); await p.evaluate(() => window.__draper.idle()); await t.frames();
    s = await state();
    ok(['sleeve', 'cuff', 'peplum_front', 'peplum_back', 'front_facing', 'back_facing', 'front_overlay', 'back_overlay', 'peplum_front_overlay', 'peplum_back_overlay'].every((id) => s.pieces.includes(id)) && s.seams === 12 && !s.bad.length && s.closure === 'hooks' && s.cards.join() === 'main:Silk satin,overlay:Chiffon,other:Chiffon', `EW15.${name} Demo A is drafted: sleeve, cuff, peplum, facings, overlay copies, hooks at the centre back, 12 seams all walking`, JSON.stringify({ ...s, notes: '' }));
    await toTab(p, 'review'); await t.frames(); const assumed = (await count('#reviewAssumed')) ? await text('reviewAssumed') : '';
    ok((await count('#reviewErrors')) === 0 && /Basted to the base/.test(assumed) && /Gathered rectangle/.test(assumed), `EW16.${name} the review has no errors, and shows the wizard's answers as assumed instead of asking again`, assumed.slice(0, 200));
    await p.click('#fit'); await t.frames(); ok((await t.flat()) <= 0, `EW17.${name} the page does not scroll sideways`); await t.shot(`reference-demo-a-${name}`);
    await toTab(p, 'new'); await t.frames(); const wide = await p.evaluate(() => [...document.querySelectorAll('#body *')].filter((e) => !e.closest('#newStrip') && e.getBoundingClientRect().right > innerWidth + 0.5).length); ok(wide === 0, `EW18.${name} nothing in the panel runs past the edge of the screen`, wide);
    await p.evaluate(() => { document.getElementById('body').scrollTop = 0; }); await t.frames(); await t.shot(`reference-top-${name}`);
    await p.evaluate(() => { document.getElementById('body').scrollTop = 1e6; }); await t.frames(); await t.shot(`reference-done-${name}`);
    ok((await p.evaluate(() => Object.keys(localStorage).filter((k) => /new|reference|pics/.test(k)).length)) === 0, `EW19.${name} the wizard keeps nothing of its own in the browser: no picture, no answer`);
    await t.c.close();
  }
}
