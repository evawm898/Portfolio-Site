/* tools/draper/e2e/nav.mjs — how the browser checks get about the page: past the home screen, to a section of a step, and to a
   demo as its bare block (the home screen opens a demo as the drafted design; the checks that draft it themselves start here). */
import DEMOS from '../../../draper/examples/demos.js';
/* A first visit opens on the home screen: take the bodice, which is what the page had on the table before there was one. */
export async function enter(p) { if (await p.evaluate(() => { const h = document.getElementById('home'); return !!h && !h.hidden; })) { await p.click('#home-bodice'); await p.waitForFunction(() => document.getElementById('home').hidden); } }
/* Open a section by tapping what a hand would: its step on the rail, then its name under the drawing. */
export async function toTab(p, id) {
  const at = await p.evaluate((k) => ({ step: window.__draper.stepFor(k), now: window.__draper.step(), tab: window.__draper.state.tab }), id);
  if (at.now !== at.step) await p.click(`#rail-${at.step}`);
  if ((await p.evaluate(() => window.__draper.state.tab)) !== id) await p.click(`#tab-${id}`);
}
export async function demoBlock(p, i) { await p.evaluate((text) => window.__draper.open([{ name: 'demo.json', text }]), JSON.stringify(DEMOS[i])); }
