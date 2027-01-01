/* Errors and warnings are told apart by a fixed word, never by colour (Eva, Dec 26): every blocking error carries "Blocks export",
   every warning carries "Check", the toolbar counts the errors, and the PDF button is off with each reason listed. EL1 … */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
const BLOCK = 'Blocks export', CHECK = 'Check';   // written here, not read from draper/rules.js
export default async function ({ open, ok, SIZES, REPO }) {
  const all = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8').split('\n');
  const cut = [/^match-point seam=peplum_side/, /^closure seam=centre_back/], taken = all.filter((l) => cut.some((r) => r.test(l))), rest = all.filter((l) => !cut.some((r) => r.test(l))).join('\n');
  for (const [name, size] of [['folded', SIZES.folded], ['unfolded', SIZES.unfolded]]) {
    const t = await open(...size), { p } = t;
    const bar = () => p.evaluate(() => { const b = document.getElementById('errCount'), r = b.getBoundingClientRect(); return { text: b.textContent, n: b.dataset.n, seen: r.width > 0 && r.height > 0 && r.right <= innerWidth + 0.5, label: b.closest('button').getAttribute('aria-label') }; });
    const z = await bar(); ok(z.text === '0 errors' && z.n === '0' && z.seen, `EL1.${name} the Cut step on the rail shows the count at zero, in words`, JSON.stringify(z));
    await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name));
    await t.steps(rest); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length >= 12, null, { timeout: 8000 }).catch(() => {});
    await toTab(p, 'review'); await t.frames();
    const items = (sel) => p.evaluate((q) => [...document.querySelectorAll(q)].map((li) => { const tags = [...li.querySelectorAll('.dp-tag')], c = tags[0] && getComputedStyle(tags[0]); return { level: li.dataset.level, code: li.dataset.code || '', tags: tags.map((x) => x.textContent), text: (li.querySelector('.dp-rev-text, .dp-rev-plain') || {}).textContent || '', filled: !!c && c.backgroundColor !== 'rgba(0, 0, 0, 0)', line: c && c.borderTopStyle, shown: !!c && tags[0].getBoundingClientRect().width > 0 }; }), sel);
    const errs = await items('#reviewErrors > li'), warns = await items('#reviewWarnings > li'), n = await bar();
    ok(errs.length >= 1 && warns.length >= 1, `EL2.${name} the state under test has an error and a warning`, `${errs.length} / ${warns.length}`);
    ok(errs.every((x) => x.level === 'error' && x.tags.length === 1 && x.tags[0] === BLOCK && x.shown), `EL3.${name} every blocking error carries the words "${BLOCK}" and nothing else`, JSON.stringify(errs.map((x) => x.tags)));
    ok(warns.every((x) => x.level === 'warning' && x.tags.length === 1 && x.tags[0] === CHECK && x.shown), `EL4.${name} every warning carries the word "${CHECK}" and nothing else`, JSON.stringify(warns.map((x) => x.tags)));
    ok(errs.every((x) => x.filled && x.line === 'solid') && warns.every((x) => !x.filled && x.line === 'dashed'), `EL5.${name} the two tags differ in shape as well as in words: one filled, one a dashed outline`, JSON.stringify([errs[0], warns[0]].map((x) => [x.filled, x.line])));
    ok(n.text === `${errs.length} error${errs.length === 1 ? '' : 's'}` && n.n === String(errs.length) && n.seen && /blocks export/i.test(n.label), `EL6.${name} the Cut step counts the errors, and only the errors`, JSON.stringify(n));
    /* with colour taken away the words are still there: the page in greyscale reads the same tags */
    await p.emulateMedia({ forcedColors: 'active' }); const grey = await items('#reviewErrors > li, #reviewWarnings > li'); await p.emulateMedia({ forcedColors: 'none' });
    ok(grey.length === errs.length + warns.length && grey.every((x) => x.shown && x.tags[0] === (x.level === 'error' ? BLOCK : CHECK)), `EL7.${name} with the colours forced away each item still says which it is`, JSON.stringify(grey.map((x) => x.tags)));
    await t.shot(`labels-review-${name}`);
    await toTab(p, 'print'); await t.frames();
    const pr = await p.evaluate(() => { const b = document.getElementById('makePdf'), why = document.getElementById(b.getAttribute('aria-describedby') || '-'); return { off: b.disabled, why: why ? why.textContent : null }; }), listed = await items('#heldList > li');
    ok(pr.off && /cannot be made/.test(pr.why || '') && pr.why.includes(n.text), `EL8.${name} the PDF button is off and says why`, JSON.stringify(pr));
    ok(listed.length === errs.length && listed.every((x, i) => x.tags.join() === BLOCK && x.text === errs[i].text && x.code === errs[i].code), `EL9.${name} every reason is listed beside the button, the same ones the review gives`, JSON.stringify(listed.map((x) => x.code)));
    await t.shot(`labels-print-${name}`);
    await toTab(p, 'design'); await p.click('#errCount'); await t.frames(); const led = (await p.getAttribute('#tab-print', 'aria-selected')) === 'true' && await p.evaluate(() => !!document.getElementById('heldList')); await p.click('#toReview'); await t.frames(); ok(led && (await p.getAttribute('#tab-review', 'aria-selected')) === 'true', `EL10.${name} a tap on the count opens the PDF section, which lists what holds it and leads to the review`);
    await t.steps(taken.join('\n')); await toTab(p, 'print'); await t.frames();
    const after = await bar(), free = await p.evaluate(() => ({ off: document.getElementById('makePdf').disabled, held: !!document.getElementById('held') }));
    ok(after.text === '0 errors' && after.n === '0' && !free.off && !free.held, `EL11.${name} put right, the count is back at zero and the PDF can be made`, JSON.stringify([after, free]));
    ok((await t.flat()) <= 0, `EL12.${name} nothing is wider than the screen`);
    await t.c.close();
    /* both demos as the page opens them, and Demo B drafted from its own step file: the toolbar says 0 errors */
    { const u = await open(...size), q = u.p, count = () => q.evaluate(() => document.getElementById('errCount').textContent), got = {};
      for (const k of ['A', 'B']) { await toTab(q, 'review'); await toTab(q, 'file'); await demoBlock(q, 'AB'.indexOf(k)); await q.waitForFunction((n) => new RegExp(`^Demo ${n}`).test(window.__draper.project.name), k); await u.frames(); got[k] = await count(); }
      await u.steps(fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-b-steps.txt'), 'utf8')); await q.waitForFunction(() => !!window.__draper.pattern.pieces.sleeve, null, { timeout: 8000 }).catch(() => {}); await u.frames(); got.drafted = await count();
      const wide = await q.evaluate(() => { const b = (pc) => { const xs = Object.values(pc.points).map((k) => k[0]); return Math.max(...xs) - Math.min(...xs); }; return b(window.__draper.pattern.pieces.sleeve); });
      ok(got.A === '0 errors' && got.B === '0 errors' && got.drafted === '0 errors' && wide > 35, `EL13.${name} Demo A and Demo B open with 0 errors, and Demo B drafted from its step file (the spread sleeve, ${wide.toFixed(1)} cm across) still shows 0 errors`, JSON.stringify(got));
      if (name === 'folded') await u.shot('demo-b-drafted-folded');
      await u.c.close(); }
  }
}
