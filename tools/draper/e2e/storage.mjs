/* Keeping a project: the browser is asked to keep the data, the last project file is shown, a file is asked for when much has
   changed, and the same project in a second tab is read-only until the first has gone. ES1 … (Chromium; Safari cannot be run here.) */
import fs from 'node:fs';
export default async function ({ open, ok, SIZES, tmp, browser }) {
  const [w, h] = SIZES.folded, make = async (init) => { const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true }); if (init) await c.addInitScript(init); return c; };
  const COUNT = () => { const s = navigator.storage, real = s.persist.bind(s); window.__asked = 0; s.persist = () => { window.__asked++; return real(); }; };
  const text = (p, q) => p.evaluate((k) => document.querySelector(k)?.textContent || '', q), has = (p, q) => p.evaluate((k) => { const n = document.querySelector(k); return !!n && !n.hidden; }, q);
  const idle = (p) => p.evaluate(() => window.__draper.idle()), pr = (p) => p.evaluate(() => JSON.stringify(window.__draper.project)), nSteps = (p) => p.evaluate(() => window.__draper.project.steps.length);
  /* the project as the device holds it, read by the page straight from IndexedDB */
  const stored = (p) => p.evaluate(() => new Promise((y) => { const r = indexedDB.open('draper'); r.onsuccess = () => { const g = r.result.transaction('projects').objectStore('projects').get(window.__draper.project.id); g.onsuccess = () => { r.result.close(); y(JSON.stringify(g.result)); }; }; }));
  const widths = (from, n) => Array.from({ length: n }, (_, i) => `allowance piece=front edge=side width=${(1 + (from + i) / 10).toFixed(1)}`).join('\n');
  const save = async (p, q, name) => { await p.evaluate(() => { navigator.canShare = undefined; }); const [d] = await Promise.all([p.waitForEvent('download'), p.click(q)]); await d.saveAs(`${tmp}/${name}`); return fs.readFileSync(`${tmp}/${name}`, 'utf8'); };
  /* steps through the project tab, which is opened only if it is not (a second tap on a tab shuts the panel) */
  const tab = async (p, id) => { if ((await p.getAttribute(`#tab-${id}`, 'aria-selected')) !== 'true') await p.click(`#tab-${id}`); };
  const steps = async (t, text) => { await tab(t.p, 'project'); await t.p.fill('#moreSteps', text); await t.p.click('#doSteps'); await t.frames(); };
  const top = (p) => p.evaluate(() => { document.getElementById('body').scrollTop = 0; });

  /* ---------------- the browser is asked; the last file; the prompt */
  {
    const c = await make(COUNT), t = await open(w, h, { context: c }), { p } = t; await tab(p, 'project');
    ok((await p.evaluate(() => window.__asked)) === 0, 'ES1 a first visit with nothing of the user\'s in it does not ask the browser for anything');
    ok(/Never saved to a file\./.test(await text(p, '#kept')) && /Never saved to a file\./.test(await text(p, '#projects [data-file]')), 'ES2 a new project says it was never saved to a file, at the top and in the list', await text(p, '#kept'));
    await steps(t, widths(0, 1)); await idle(p); await p.waitForFunction(() => window.__asked > 0, null, { timeout: 3000 }).catch(() => {});
    const promised = await p.evaluate(() => navigator.storage.persisted()), kept = await text(p, '#kept');
    ok((await p.evaluate(() => window.__asked)) === 1, 'ES3 the first change asks the browser, once, to keep the data'); await steps(t, widths(1, 1)); ok((await p.evaluate(() => window.__asked)) === 1, 'ES3b and a second change does not ask again');
    ok(promised ? /agreed not to clear/.test(kept) : /This browser may clear it: Safari clears a page that has not been opened for about a week/.test(kept), `ES4 the panel says what the browser answered (${promised ? 'it will keep it' : 'it may clear it'})`, kept);
    await steps(t, widths(2, 7)); ok((await nSteps(p)) === 9 && !(await has(p, '#exportAsk')), 'ES5 nine steps: no file is asked for');
    await steps(t, widths(9, 1)); ok((await has(p, '#exportAsk')) && /^10 steps and the project is in no file\./.test(await text(p, '#exportAsk')) && /10 steps and the project is in no file\. Save a project file under project\.$/.test(await text(p, '#status')), 'ES6 the tenth step asks for a project file, in the panel and on the status line', `${await text(p, '#exportAsk')} | ${await text(p, '#status')}`);
    await top(p); await t.shot('storage-ask'); ok((await t.flat()) <= 0, 'ES7 the notice fits the folded width');
    await p.click('#exportLater'); ok(!(await has(p, '#exportAsk')), 'ES8 "not now" takes the notice away'); await steps(t, widths(10, 4)); ok(!(await has(p, '#exportAsk')), 'ES9 and it stays away for four more steps'); await steps(t, widths(14, 1)); ok(await has(p, '#exportAsk'), 'ES10 and comes back at the fifth');
    const before = await pr(p), file = await save(p, '#exportNow', 'a.json'); await p.waitForFunction(() => !document.getElementById('exportAsk'), null, { timeout: 3000 }).catch(() => {});
    ok(!(await has(p, '#exportAsk')) && /Last saved to a file: just now\. The file is up to date\./.test(await text(p, '#kept')) && /Last saved to a file: just now\. The file is up to date\./.test(await text(p, '#projects [data-file]')), 'ES11 after a file is saved the notice goes, and the panel and the list say when', await text(p, '#kept'));
    ok((await pr(p)) === before && !/"exported"|"stamp"/.test(file) && JSON.parse(file).steps.length === 15, 'ES12 saving a file changes nothing in the project, and the file does not say it was exported');
    await top(p); await t.shot('storage-saved');
    await steps(t, widths(15, 3)); ok(/Last saved to a file: just now, 3 steps since\./.test(await text(p, '#kept')) && !(await has(p, '#exportAsk')), 'ES13 three steps later: "3 steps since", and no notice', await text(p, '#kept'));
    // the file grows old: the record's time is moved back four days, as if the page had been left alone
    await idle(p); await p.evaluate(() => { const k = JSON.parse(localStorage.getItem('draper.prefs')), id = window.__draper.project.id; k.out[id].at -= 4 * 86400000 + 5000; localStorage.setItem('draper.prefs', JSON.stringify(k)); }); await p.reload(); await p.waitForSelector('html[data-ready]'); await tab(p, 'project');
    ok(/^The last project file is 4 days old and the project has changed\./.test(await text(p, '#exportAsk')) && /Last saved to a file: 4 days ago, 3 steps since\./.test(await text(p, '#kept')) && /4 days old/.test(await text(p, '#status')), 'ES14 a changed project whose file is four days old asks for a new one when it is opened', `${await text(p, '#exportAsk')} | ${await text(p, '#kept')}`);
    ok((await p.evaluate(() => window.__asked)) === 1, 'ES15 opening a project with work in it asks the browser to keep the data');
    await top(p); await t.shot('storage-old'); await p.evaluate(() => document.getElementById('projects').scrollIntoView()); await t.shot('storage-list');
    await c.close();
  }

  /* ---------------- two tabs, with locks and without */
  const NO_LOCKS = () => { Object.defineProperty(Navigator.prototype, 'locks', { get() { return undefined; } }); };
  for (const [tag, init] of [['locks', null], ['no-locks', NO_LOCKS]]) {
    const c = await make(init), a = await open(w, h, { context: c }); await steps(a, widths(0, 2)); await idle(a.p);
    ok((await a.p.evaluate(() => !!navigator.locks)) === (tag === 'locks') && !(await has(a.p, '#readOnly')), `ES20.${tag} the first tab edits (${tag === 'locks' ? 'Web Locks' : 'no Web Locks: the fallback'})`);
    const b = await open(w, h, { context: c }), B = b.p, was = await pr(B), disk = await stored(B);
    ok((await B.evaluate(() => window.__draper.readOnly)) === 'held' && (await text(B, '#readOnly')) === 'This project is open in another tab. This tab is read-only.' && (await nSteps(B)) === 2, `ES21.${tag} the second tab shows the same project, read-only, and says so`, await text(B, '#readOnly'));
    await b.shot(`storage-readonly-${tag}`);
    // everything that would change it
    await B.click('#undo'); await B.keyboard.press('Control+z');
    { const q = await B.evaluate(() => { const v = window.__draper.view, r = v.cv.getBoundingClientRect(), pl = v.place('front'), k = v.pat.pieces.front.points.side_waist, s = v.px([k[0] + pl[0], k[1] + pl[1]]); return [s[0] + r.left, s[1] + r.top]; }); await b.drag(q, [q[0] + 30, q[1] + 20]); }
    await tab(B, 'check'); await B.click('#seams .dp-seam'); await B.click('#seams li button:text-is("unpair")'); const said = await text(B, '#status');
    await tab(B, 'change'); await B.click('#apply').catch(() => {});
    await tab(B, 'file'); await B.fill('#name', 'Changed in the second tab'); await B.dispatchEvent('#name', 'change'); await B.fill('#paste', await B.evaluate(() => JSON.stringify({ ...window.__draper.pattern, name: 'Pasted' }))); await B.click('#usePaste');
    await tab(B, 'project'); const off = await B.evaluate(() => ['projectName', 'notes', 'moreSteps', 'doSteps', 'addPictures', 'addWords', 'cardAdd', 'blockCorrect'].filter((id) => !document.getElementById(id).disabled)), on = await B.evaluate(() => ['exportProject', 'importProject', 'another'].filter((id) => document.getElementById(id).disabled));
    await B.evaluate(() => { window.__draper.state.pr.notes = 'forced'; return window.__draper.idle(); }); await idle(B); await B.evaluate(() => { window.__draper.state.pr.notes = ''; });
    ok((await pr(B)) === was && (await stored(B)) === disk && /^(! )?This project is open in another tab\. This tab is read-only\.$/.test(said), `ES22.${tag} undo, the pencil, unpair, apply, a new name and a pasted pattern change nothing there, on the table or on the device`, said);
    ok(!off.length && !on.length && /open in another tab/.test(await text(B, '#roSay')), `ES23.${tag} the project panel's fields are switched off; saving a file, opening one and a new design are not`, `${off.join()} | ${on.join()}`);
    await top(B); await b.shot(`storage-readonly-panel-${tag}`); ok((await b.flat()) <= 0, `ES24.${tag} it fits the folded width`);
    { const f = await save(B, '#exportProject', `b-${tag}.json`); ok(JSON.parse(f).steps.length === 2, `ES25.${tag} a read-only tab still saves a project file`); await tab(B, 'print'); await B.evaluate(() => { navigator.canShare = undefined; }); const [d] = await Promise.all([B.waitForEvent('download'), B.click('#makePdf')]); ok(/\.pdf$/.test(d.suggestedFilename()), `ES26.${tag} and still prints`); }
    // the first tab goes on, then closes
    await steps(a, widths(2, 1)); await idle(a.p); ok((await nSteps(a.p)) === 3 && (await nSteps(B)) === 2 && !(await has(B, '#takeOver')), `ES27.${tag} the first tab goes on editing; the second is not offered the project while it is open`);
    await a.p.close(); await B.waitForSelector('#takeOver', { timeout: 9000 }).catch(() => {});
    ok((await has(B, '#takeOver')) && /The other tab has closed\. This tab is still read-only\./.test(await text(B, '#readOnly')) && (await nSteps(B)) === 2, `ES28.${tag} once the first tab has closed, the second is offered the project`, await text(B, '#readOnly')); await b.shot(`storage-freed-${tag}`);
    await B.click('#takeOver'); await B.waitForFunction(() => window.__draper.readOnly === false, null, { timeout: 5000 }).catch(() => {});
    ok((await B.evaluate(() => window.__draper.readOnly)) === false && (await nSteps(B)) === 3 && !(await has(B, '#readOnly')), `ES29.${tag} taking over reads the project again from the device: the step the first tab added is there`);
    await steps(b, widths(3, 1)); await idle(B); ok((await nSteps(B)) === 4 && JSON.parse(await stored(B)).steps.length === 4, `ES30.${tag} and the tab can change it now, and what it does is kept`);
    // a third tab, and leaving for another project
    const d = await open(w, h, { context: c }), D = d.p; ok((await D.evaluate(() => window.__draper.readOnly)) === 'held', `ES31.${tag} a third tab is read-only in its turn`);
    await tab(D, 'project'); await D.click('#another'); await D.waitForFunction(() => window.__draper.readOnly === false && /design 2$/.test(window.__draper.project.name), null, { timeout: 5000 }).catch(() => {});
    ok((await D.evaluate(() => window.__draper.readOnly)) === false && !(await has(D, '#readOnly')) && !(await D.evaluate(() => document.getElementById('moreSteps').disabled)), `ES32.${tag} and is not, once it opens a different project`);
    await steps(d, widths(0, 1)); await idle(D); ok((await nSteps(D)) === 1 && (await nSteps(B)) === 4, `ES33.${tag} where it works without touching the first`);
    await c.close();
  }
}
