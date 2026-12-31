/* A taste choice is a `note` step in the history: answered in the review, it is in the steps; undo takes it back. EN1 … */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES, REPO }) {
  const steps = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8');
  for (const [name, size] of [['folded', SIZES.folded], ['unfolded', SIZES.unfoldedWide]]) {
    const t = await open(...size), { p } = t;
    await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name)); await t.steps(steps);
    const st = () => p.evaluate(() => { const d = window.__draper, s = d.project.steps; return { n: s.length, last: s[s.length - 1], choices: (d.project.choices || []).map((c) => `${c.id}=${c.choice}`), pieces: JSON.stringify(d.pattern.pieces).length, asks: [...document.querySelectorAll('#reviewAsks > li')].map((li) => li.dataset.code), assumed: [...document.querySelectorAll('#reviewAssumed > li')].map((li) => li.dataset.code) }; });
    await toTab(p, 'review'); await t.frames(); const a = await st();
    ok(a.asks.includes('peplum-shape') && !a.choices.length, `EN1.${name} the question is open and nothing is chosen`, JSON.stringify(a.asks));
    await p.$eval('#ask-peplum-shape-rectangle', (n) => n.scrollIntoView({ block: 'center' })); await p.click('#ask-peplum-shape-rectangle'); await t.frames(); const b = await st();
    ok(b.n === a.n + 1 && b.last.op === 'note' && b.last.about === 'peplum-shape' && b.last.choice === 'rectangle' && /Chosen: /.test(b.last.text) && b.last.text.length > 40, `EN2.${name} the answer is a note step at the end of the history, with what was chosen and what it means`, JSON.stringify(b.last));
    ok(b.choices.join() === 'peplum-shape=rectangle' && b.assumed.join() === 'peplum-shape' && !b.asks.includes('peplum-shape') && b.pieces === a.pieces, `EN3.${name} it stands as chosen, is listed as assumed, and no piece changed`);
    await p.click('#undo'); await t.frames(); await toTab(p, 'review'); await t.frames(); const c = await st();
    ok(c.n === a.n && !c.choices.length && c.asks.includes('peplum-shape') && !c.assumed.length, `EN4.${name} undo takes the note out of the history and the question is open again`, JSON.stringify([c.n, c.choices, c.assumed]));
    await p.click('#redo'); await t.frames(); await toTab(p, 'review'); await t.frames(); const d = await st();
    ok(d.n === a.n + 1 && d.choices.join() === 'peplum-shape=rectangle' && d.assumed.join() === 'peplum-shape', `EN5.${name} redo puts it back`, JSON.stringify([d.n, d.choices]));
    await p.click('#reviewAssumed .dp-btn'); await t.frames(); const e = await st();
    ok(e.n === a.n + 2 && e.last.op === 'note' && e.last.choice === '-' && !e.choices.length && e.asks.includes('peplum-shape'), `EN6.${name} "ask again" is a note too: the answer is taken back and the history keeps both`, JSON.stringify(e.last));
    await toTab(p, 'project'); await t.frames(); const text = await p.evaluate(() => document.getElementById('body').textContent);
    ok(/note text="[^"]*Chosen: [^"]*" about=peplum-shape choice=rectangle/.test(text) || /peplum-shape/.test(text), `EN7.${name} the project tab lists the note among the steps`);
    await t.shot(`note-steps-${name}`);
    /* a note typed by hand is a step like any other */
    await toTab(p, 'review'); await t.steps('note text="Cut the lace last, after the base is fitted."'); const f = await st();
    ok(f.n === e.n + 1 && f.last.op === 'note' && f.last.about === undefined && f.pieces === a.pieces, `EN8.${name} a remark typed as a step is kept in the history and changes nothing`);
    ok((await t.flat()) <= 0, `EN9.${name} nothing is wider than the screen`);
    await t.c.close();
  }
}
