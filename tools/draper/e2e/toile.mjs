/* The toile tab on the real page, folded and unfolded. Demo B: the substitute toile's numbers, what it shows, the fitting method
   chosen and kept, the toile PDF (held while the design has a hard error, made once it has none), a 1.5 cm pinch measured on
   the toile applied to the block as 1.47 cm, a woven refused as the stand-in. Demo A: with 2.30 m x 140 cm that cannot be
   replaced the page recommends the wearable toile, and makes its PDF. EW1 … Everything here is invented (tools/draper/demos). */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES, REPO, tmp }) {
  const stepsA = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8'), cards = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-cards.json'), 'utf8')).cards, crepe = cards.find((c) => c.name === 'Ivory crepe');
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t, text = (id) => p.textContent(id), see = async (id, shot) => { await p.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'start' }), id); await t.frames(); await t.shot(shot); };
    const pdf = async (id) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click(id)]); const f = await d.path(), b = fs.readFileSync(f); return { name: d.suggestedFilename(), head: b.subarray(0, 5).toString(), pages: (b.toString('latin1').match(/\/Type \/Page\b/g) || []).length, size: b.length }; };
    const toile = async () => { await toTab(p, 'toile'); await p.waitForSelector('#toileReplace'); await t.frames(); };

    /* ---- Demo B */
    /* Demo B as it was before its side seam got its match points: the page's own Demo B opens with no error, and this run needs one to hold the PDF */
    { const d = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-b-boat-neck-top.json'), 'utf8')), pat = d.block.pattern; for (const s of pat.seams) delete s.notches; for (const pc of Object.values(pat.pieces)) for (const e of pc.edges) delete e.notches;
      const file = path.join(tmp, `demo-b-unmatched-${name}.draper-project.json`); fs.writeFileSync(file, JSON.stringify(d));
      await toTab(p, 'file'); await p.setInputFiles('#open', file); await p.waitForFunction(() => /^Demo B/.test(window.__draper.project.name)); await toile(); }
    const comp = await text('#toileComp');
    ok(/Real cloth: Black viscose jersey\. Stand-in: Test jersey, polyester cotton\./.test(await text('#toileCards')) && /body is 88 cm and the pattern 79\.18 cm/.test(comp) && /18\.6 % of the 60 %/.test(comp) && /80\.53 cm there: 1\.35 cm more/.test(comp) && /as long as the pattern/.test(comp), `EW1.${name} the substitute toile states its rule and numbers: 88, 79.18, 80.53 cm`, comp);
    const lists = await p.evaluate(() => ({ yes: document.querySelectorAll('#toileYes li').length, no: [...document.querySelectorAll('#toileNo li')].map((n) => n.textContent) }));
    ok(lists.yes === 5 && lists.no.length === 5 && /18 % and 32 %/.test(lists.no[0]) && /seams behave/.test(lists.no[4]), `EW2.${name} what the toile shows (5) and does not show (5, with the cards' numbers)`, JSON.stringify(lists));
    ok(/Say whether the cloth can be replaced/.test(await text('#toileAdvice')) && !(await p.$('#toileOptions')), `EW3.${name} before the question is answered nothing is recommended`);
    await p.selectOption('#toileReplace', 'no'); await t.frames();
    const adv = await p.evaluate(() => { const a = document.getElementById('toileAdvice'); return { rec: a.dataset.recommend, text: a.textContent, opts: [...document.querySelectorAll('#toileOptions [data-option]')].map((n) => n.dataset.option) }; });
    ok(adv.rec === 'substitute' && /^Recommended: A substitute toile in Test jersey/.test(adv.text) && /8\.82 cm smaller/.test(adv.text) && /cannot be replaced/.test(adv.text) && adv.opts.join() === 'straight,wearable,substitute,tissue', `EW4.${name} cloth that cannot be replaced: a substitute toile is recommended, with reasons and the four ways`, JSON.stringify(adv));
    await see('#toileAdvice', `toile-decide-${name}`);
    await p.click('#toileChoose-substitute'); await t.frames(); await p.evaluate(() => window.__draper.idle());
    const kept = await p.evaluate(() => (window.__draper.project.choices || []).find((c) => c.id === 'fitting-method'));
    { const last = await p.evaluate(() => window.__draper.project.steps.at(-1)); ok(last && last.op === 'note' && last.about === 'fitting-method' && last.choice === 'substitute' && /Costs: /.test(last.text), `EW5b.${name} the method chosen is a note step in the history, with what it costs`, JSON.stringify(last)); }
    ok(kept && kept.choice === 'substitute' && kept.recommended === 'substitute' && kept.replaceable === false && /fitting method chosen: substitute toile in another cloth, as recommended/.test(await text('#toileHistory')) && (await p.isDisabled('#toileChoose-substitute')), `EW5.${name} the choice is kept in the project and shown in the history`, JSON.stringify(kept));

    /* the PDF is held by the design's own hard error, as on the print tab; with the match points in, it is made */
    const held = await p.evaluate(() => { const e = document.getElementById('toilePdfHeld'); return { text: e && e.textContent, off: document.getElementById('toilePdf').disabled, border: e && getComputedStyle(e).borderLeftColor }; });
    ok(!!held.text && /match point/.test(held.text) && held.off && /169,\s*140,\s*200/.test(held.border || ''), `EW6.${name} while the design has a hard error the toile PDF is held, in ink behind the plum rule`, JSON.stringify(held));
    /* said as the print tab says it: the count first, then one item for each reason with the fixed label, and the button points at the first line */
    const how = await p.evaluate(() => { const e = document.getElementById('toilePdfHeld'), why = document.getElementById('toilePdfHeldWhy'), items = [...e.querySelectorAll('ul.dp-revs > li.dp-rev.dp-rev--bad')], d = window.__draper; return { first: e.firstElementChild === why, why: why && why.textContent, items: items.length, tags: items.map((li) => { const t = li.firstElementChild; return t && t.matches('span.dp-tag.dp-tag--block') ? t.textContent : null; }), texts: items.map((li) => li.querySelector('.dp-rev-plain').textContent), by: document.getElementById('toilePdf').getAttribute('aria-describedby'), toolbar: document.getElementById('errors') ? document.getElementById('errors').textContent : null }; });
    ok(how.first && /^The PDF cannot be made: \d+ errors?\.$/.test(how.why) && how.items >= 1 && Number(/(\d+) error/.exec(how.why)[1]) === how.items && how.tags.every((x) => x === 'Blocks export') && how.texts.some((x) => /match point/.test(x)) && how.by === 'toilePdfHeldWhy', `EW6b.${name} the hold says how many errors, lists each with the label "Blocks export", and the button is described by the first line`, JSON.stringify(how));
    await t.steps('match-point seam=side at=8\nmatch-point seam=side at=22'); await toile();
    const before = await p.evaluate(() => ({ name: window.__draper.pattern.name, fabric: Object.values(window.__draper.pattern.pieces).map((x) => x.fabric).join(), bust: window.__draper.pattern.pieces.front.points.underarm[0], steps: window.__draper.project.steps.length }));
    const f1 = await pdf('#toilePdf'), after = await p.evaluate(() => ({ name: window.__draper.pattern.name, fabric: Object.values(window.__draper.pattern.pieces).map((x) => x.fabric).join(), bust: window.__draper.pattern.pieces.front.points.underarm[0], steps: window.__draper.project.steps.length }));
    ok(f1.head === '%PDF-' && f1.pages >= 4 && /toile-in-test-jersey.*-a4\.pdf$/.test(f1.name) && /pages\./.test(await text('#toileSaid')), `EW7.${name} the toile PDF is made: ${f1.pages} pages, named for the toile`, JSON.stringify(f1));
    ok(JSON.stringify(before) === JSON.stringify({ name: after.name, fabric: after.fabric, bust: after.bust, steps: after.steps }) && !/toile/.test(after.name) && after.steps === 3, `EW8.${name} making it changes nothing in the design: same name, cloth and size, no step added`, JSON.stringify(after));

    /* a pinch measured on the toile */
    await p.selectOption('#toileKind', 'take-in'); await p.selectOption('#toileSeam', 'side'); await p.selectOption('#toileAt', 'whole'); await p.fill('#toileAmount', '1.5'); await t.frames();
    const map = await text('#toileMap'); ok(/1\.5 ÷ 1\.017 = 1\.47 cm/.test(map) && /1\.47 cm taken in all along/.test(map), `EW9.${name} 1.5 cm on the toile is shown as 1.47 cm on the pattern, with what it will do`, map);
    await p.fill('#toileAmount', '0'); ok(/^! /.test(await text('#toileMap')) && (await p.isDisabled('#toileAdd')), `EW10.${name} an amount of 0 cannot be added`); await p.fill('#toileAmount', '1.5');
    await p.click('#toileAdd'); await t.frames(); await see('#toileMap', `toile-measured-${name}`);
    await p.click('#toileApply'); await p.waitForFunction(() => window.__draper.project.block.version === 2 && (window.__draper.project.fittings || []).length === 1 && !window.__draper.project.draft, null, { timeout: 12000 }).catch(() => {}); await p.evaluate(() => window.__draper.idle()); await t.frames();
    const s = await p.evaluate(() => { const d = window.__draper, f = (d.project.fittings || [])[0] || {}, wk = d.walk(); return { version: d.project.block.version, past: d.project.block.past.length, draft: !!d.project.draft, bad: wk.filter((x) => !x.ok).map((x) => x.id), seams: wk.length, fabric: f.fabric, garment: f.garment, amount: f.corrections && f.corrections[0].amount, notes: f.notes, x: d.project.block.pattern.pieces.front.points.underarm[0], x0: d.project.block.past[0] && d.project.block.past[0].pattern.pieces.front.points.underarm[0] }; });
    ok(s.version === 2 && s.past === 1 && !s.draft && !s.bad.length && s.seams === 2 && s.garment === 'toile' && s.fabric === 'Test jersey, polyester cotton' && s.amount === 1.47 && /1\.5 ÷ 1\.017 = 1\.47/.test(s.notes), `EW11.${name} applied: block version 2, version 1 kept, both seams match; the fitting is recorded as a toile in the test jersey, 1.47 cm`, JSON.stringify(s));
    ok(Math.abs(s.x0 - s.x - 0.735) < 0.01 && /now version 2/.test(await text('#toileResult')) && /v2: fitting of .*\(toile, Test jersey, polyester cotton\): side seam taken in 1\.47 cm/.test(await text('#toileHistory')), `EW12.${name} the block's underarm moved in 0.735 cm (half of 1.47 on each piece), and the history says so`, `${s.x0} ${s.x}`);
    ok((await t.flat()) <= 0, `EW13.${name} the page does not scroll sideways`); await see('#toileResult', `toile-applied-${name}`);

    /* the wearable toile of the same top, with and without the hems */
    const wear = await text('#wearSay'); ok(/2\.5 cm of allowance on shoulder, side: 4 edges on 2 pieces/.test(wear) && /let out by up to 2 cm \(shoulder\), 2 cm \(side\)/.test(wear) && /centre front of Front|On the fold/.test(wear) === false, `EW14.${name} wearable toile of Demo B: 2.5 cm on shoulder and side, 4 edges, 2 cm to let out`, wear);
    await p.selectOption('#wearAlso', 'hem'); await t.frames(); ok(/6 edges on 2 pieces/.test(await text('#wearSay')) && /but for hem/.test(await text('#wearSay')), `EW15.${name} hems are widened only when asked`, await text('#wearSay'));
    await p.selectOption('#wearAlso', '');

    /* a woven as the stand-in is refused with its numbers */
    await p.evaluate((c) => { window.__draper.project.cards.find((k) => k.role === 'toile').card = c; }, crepe); await toTab(p, 'file'); await toile();
    const no = await p.evaluate(() => { const e = document.getElementById('toileRefused'); return { text: e && e.textContent, border: e && getComputedStyle(e).borderLeftColor, pdf: !!document.getElementById('toilePdf'), comp: !!document.getElementById('toileComp') }; });
    ok(!!no.text && /Ivory crepe cannot stand in for Black viscose jersey/.test(no.text) && /4 % across and Black viscose jersey 60 %/.test(no.text) && /between 45 % and 75 % across and weighs between 127 and 285/.test(no.text) && !no.pdf && !no.comp && /169,\s*140,\s*200/.test(no.border || ''), `EW16.${name} a woven as the stand-in: refused with 4 % against 60 %, what would do, and no toile is offered`, JSON.stringify(no));
    await see('#toileRefused', `toile-refused-${name}`);

    /* ---- Demo A: the decision at cut time, and the wearable toile */
    await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name));
    await t.steps(stepsA); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length >= 12, null, { timeout: 8000 });
    await toTab(p, 'layout'); await p.waitForSelector('#stock-main-width_cm');
    for (const [k, v] of [['width_cm', 140], ['length_cm', 230]]) { await p.fill(`#stock-main-${k}`, String(v)); await p.dispatchEvent(`#stock-main-${k}`, 'change'); await t.frames(); }
    await toile();
    ok((await p.inputValue('#toileReplace')) === '' && /No stand-in yet/.test(await text('#toileCards')) && /stretches under 10 % across and weighs between 100 and 225/.test(await text('#toileWant')), `EW17.${name} Demo A: another project starts unanswered; with no toile cloth the page says what a stand-in for the crepe has to be`);
    await p.selectOption('#toileReplace', 'no'); await t.frames();
    const a = await p.evaluate(() => { const e = document.getElementById('toileAdvice'); return { rec: e.dataset.recommend, text: e.textContent, lead: document.querySelector('[data-option="wearable"] .dp-lead').textContent }; });
    ok(a.rec === 'wearable' && a.rec !== 'straight' && /^Recommended: A wearable toile/.test(a.text) && /2\.30 m at 140 cm wide/.test(a.text) && /Both fit/.test(a.text) && /6\.45 cm more than the body/.test(a.text) && /\(recommended\)/.test(a.lead), `EW18.${name} GATE Demo A, 2.30 m x 140 cm, cannot be replaced: a wearable toile, not straight cutting`, JSON.stringify(a));
    await see('#toileAdvice', `toile-demo-a-decide-${name}`);
    await p.click('#toileChoose-wearable'); await t.frames();
    const wa = await text('#wearSay'); ok(/18 edges on 9 pieces/.test(wa) && /shoulder, side, centre back, sleeve underarm/.test(wa) && !(await p.$('#wearPdfHeld')), `EW19.${name} its wearable toile: 2.5 cm on 18 edges of 9 pieces, and nothing holds the PDF`, wa);
    const f2 = await pdf('#wearPdf'), sa = await p.evaluate(() => { const b = window.__draper.pattern.pieces.back, e = b.edges.find((x) => x.id === 'side'); return { sa: e.sa == null ? b.sa : e.sa, name: b.name }; });
    ok(f2.head === '%PDF-' && f2.pages > 10 && /wearable-toile-a4\.pdf$/.test(f2.name) && sa.sa === 1.5 && sa.name === 'Back', `EW20.${name} the wearable toile PDF is made (${f2.pages} pages), and the design keeps its 1.5 cm and its names`, `${JSON.stringify(f2)} ${JSON.stringify(sa)}`);
    ok((await t.flat()) <= 0 && /fitting method chosen: wearable toile, as recommended\. The cloth cannot be replaced/.test(await text('#toileHistory')), `EW21.${name} the page does not scroll sideways, and the history shows the method chosen`);
    await see('#wearSay', `toile-wearable-${name}`);
    await t.c.close();
  }
}
