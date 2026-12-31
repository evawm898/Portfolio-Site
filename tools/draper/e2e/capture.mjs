/* The fabric tab on the real page: the tests typed in, a drawn "photo" of the strip over a table edge tapped with the pencil, a
   video frame, the card made, added to the project and saved as a file. EQ1 …  The picture is drawn here; nothing real. */
import fs from 'node:fs';
import path from 'node:path';
import { enter, toTab } from '../nav.mjs';
export default async function ({ open, ok, near, SIZES, tmp, REPO }) {
  const { pathToFileURL } = await import('node:url'), Card = await import(pathToFileURL(path.join(REPO, 'draper/sim/card.js')).href);
  /* the 3-4-5 triangle of tools/draper/checks/capture.mjs, drawn 1.5 times as large: 0.0333 cm a pixel, droop atan(3/4) = 36.87° */
  const PTS = { table: [150, 300], edge: [450, 300], tip: [690, 480], refA: [150, 560], refB: [450, 560] }, WANT = 10.4 * Math.cbrt(Math.cos(Math.atan(0.75) / 2) / 6);
  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t, text = (id) => p.textContent(`#${id}`), type = async (id, v) => { await p.fill(`#cap-${id}`, String(v)); };
    await toTab(p, 'fabric'); await t.frames();
    ok((await p.inputValue('#cap-grams')) === '' && (await p.locator('#capCard').count()) === 0 && (await p.locator('#capturePad').count()) === 0, `EQ1.${name} the form starts empty: no number is filled in, no picture, no card`);
    await type('name', 'Test crepe (invented)'); await type('grams', '5.0'); await type('len', 25); await type('wid', 20); await t.frames();
    ok(/^100\.0 g\/m²$/.test(await text('cap-say-weight')), `EQ2.${name} 5.0 g for 20 × 25 cm shows 100 g/m² as it is typed`, await text('cap-say-weight'));
    await type('warpPulled', 10); await type('warpAfter', 10); await type('weftPulled', 14); await type('weftAfter', 10.4); await t.frames();
    ok(/40\.0 % stretch, 90\.0 % recovery/.test(await text('cap-say-weft')) && /Under what a ruler reads/.test(await text('cap-say-warp')) && /by hand.*98\.1 N\/m.*assumed/.test(await text('cap-say-load')), `EQ3.${name} 10 cm pulled to 14 is 40 %, back to 10.4 is 90 %; no visible stretch and the hand pull are said to be assumed`, await text('cap-say-weft'));
    await p.click('#capMake'); await t.frames();
    ok(/Missing: a bending length/.test(await text('capError')), `EQ4.${name} without a bending length there is no card, and the reason is given`, await text('capError'));
    await t.shot(`capture-form-${name}`);

    /* the picture */
    const png = await p.evaluate((P) => { const c = document.createElement('canvas'); c.width = 800; c.height = 640; const g = c.getContext('2d'); g.fillStyle = '#d9d4c8'; g.fillRect(0, 0, 800, 640); g.fillStyle = '#6b5a45'; g.fillRect(0, 300, 450, 340);
      g.strokeStyle = '#1c2a33'; g.lineWidth = 5; g.beginPath(); g.moveTo(120, 297); g.lineTo(450, 297); g.quadraticCurveTo(600, 300, P.tip[0], P.tip[1]); g.stroke();
      g.fillStyle = '#f2e9a0'; g.fillRect(P.refA[0], 552, P.refB[0] - P.refA[0], 16); g.fillStyle = '#222'; for (let i = 0; i <= 10; i++) g.fillRect(P.refA[0] + i * 30 - 1, 552, 2, 8); return c.toDataURL('image/png').split(',')[1]; }, PTS);
    const file = path.join(tmp, `strip-${name}.png`); fs.writeFileSync(file, Buffer.from(png, 'base64'));
    await p.setInputFiles('#capFile', file); await p.waitForSelector('#capturePad[data-s]', { timeout: 10000 });
    const client = (q) => p.evaluate((q) => { const c = document.getElementById('capturePad'); c.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = c.getBoundingClientRect(), d = c.dataset; return [r.left + Number(d.ox) + q[0] * Number(d.s), r.top + Number(d.oy) + q[1] * Number(d.s)]; }, q);
    ok(/Tap a point on the table top/.test(await text('captureSay')), `EQ5.${name} the picture is on the page and the first tap is asked for`, await text('captureSay'));
    /* a finger does not place a point: it scrolls the page */
    { const q = await client(PTS.table); await t.touch('touchStart', [q]); await t.touch('touchEnd', []); await t.frames(); ok(/Tap a point on the table top/.test(await text('captureSay')), `EQ6.${name} a finger on the picture places nothing: only the pencil does, unless the box is ticked`); }
    for (const k of ['table', 'edge']) { await t.tap(await client(PTS[k])); }
    /* the tip: put down beside it and slid into place under the magnifier */
    { const a = await client([PTS.tip[0] - 40, PTS.tip[1] - 30]), b = await client(PTS.tip); await t.pen('mousePressed', ...a); await t.pen('mouseMoved', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await t.frames(); await t.shot(`capture-magnifier-${name}`); await t.pen('mouseMoved', ...b); await t.pen('mouseReleased', ...b); await t.frames(); }
    for (const k of ['refA', 'refB']) { await t.tap(await client(PTS[k])); }
    ok(/All five points are placed/.test(await text('captureSay')), `EQ7.${name} five taps with the pencil place the five points`, await text('captureSay'));
    await type('refLen', 10); await type('overhang', 10.4); await t.frames();
    const read = await text('captureRead'), droop = Number(/Droop ([\d.]+)°/.exec(read)?.[1]), bend = Number(/Bending length ([\d.]+) cm/.exec(read)?.[1]), chord = Number(/In the picture: ([\d.]+) cm/.exec(read)?.[1]);
    ok(near(droop, 36.9, 0.6) && near(bend, WANT, 0.08) && near(chord, 10, 0.2) && /± [\d.]+ cm \([\d.]+ %\) from the taps alone/.test(read), `EQ8.${name} the taps read a droop of 36.9°, 10 cm from edge to tip and a bending length of ${WANT.toFixed(2)} cm, with its accuracy stated`, read);
    await t.shot(`capture-taps-${name}`);
    await p.click('#capUse'); await t.frames();
    ok(near(Number(await p.inputValue('#cap-bendWarp')), WANT, 0.08) && (await text('cap-how-warp')) === 'by taps', `EQ9.${name} the bending length goes into the form, marked as measured by taps`);
    ok((await t.flat()) <= 0 && (await p.evaluate(() => [...document.querySelectorAll('#body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).length)) === 0, `EQ10.${name} nothing in the panel runs past the edge of the screen`);

    /* a video: a short one recorded here from a drawn canvas, loaded like a file from the camera roll */
    const webm = await p.evaluate(async () => { if (!globalThis.MediaRecorder) return null; const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d'), rec = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), parts = []; rec.ondataavailable = (e) => parts.push(e.data);
      const done = new Promise((r) => { rec.onstop = r; }); rec.start(); for (let i = 0; i < 16; i++) { g.fillStyle = '#d9d4c8'; g.fillRect(0, 0, 320, 240); g.fillStyle = '#1c2a33'; g.fillRect(40, 100, 120 + i, 4); await new Promise((r) => setTimeout(r, 50)); } rec.stop(); await done;
      const b = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); });
    if (ok(!!webm, `EQ11.${name} (the test browser can record a short video to load)`)) {
      const vf = path.join(tmp, `strip-${name}.webm`); fs.writeFileSync(vf, Buffer.from(webm, 'base64')); await p.setInputFiles('#capFile', vf); await p.waitForSelector('#capVideo', { timeout: 10000 });
      const src = await p.getAttribute('#capVideo', 'src'); await p.waitForFunction(() => document.getElementById('capVideo').readyState >= 2, null, { timeout: 10000 }).catch(() => {});
      await p.click('#capFrame'); await p.waitForSelector('#capturePad[data-s]', { timeout: 10000 }).catch(() => {});
      ok(/^blob:/.test(src) && (await p.locator('#capturePad').count()) === 1 && /Tap a point on the table top/.test(await text('captureSay')), `EQ12.${name} a video is opened from the device (a blob address), and one frame of it is taken to tap on`, src);
      await t.shot(`capture-video-${name}`);
    }

    /* the card */
    await p.selectOption('#cap-flag-fray', 'yes'); await p.selectOption('#cap-flag-nap', 'yes'); await p.selectOption('#cap-flag-sheer', 'no');
    await p.click('#capMake'); await t.frames();
    const card = await text('capCard'), assumed = await text('capAssumed');
    ok(/Weight: 100 g\/m² \(typed\)/.test(card) && /Bending length along: 5\.6\d? cm \(measured by taps\)/.test(card) && /! Bending length across: 5\.6\d? cm \(assumed\)/.test(card) && /! Drape coefficient: [\d.]+ % \(assumed\)/.test(card) && /Stretch across: 40 % \(typed\)/.test(card), `EQ13.${name} the card lists each number with how it was got: typed, measured by taps, or assumed`, card);
    ok(/pulled by hand/.test(assumed) && /drape test was not done/.test(assumed) && /under what a ruler reads/.test(assumed) && /Not checked: runs/.test(await text('capUnchecked')), `EQ14.${name} what was assumed is listed with its reason, and the question not answered is named`, assumed);
    await p.evaluate(() => { document.getElementById('capCard').scrollIntoView({ block: 'start', behavior: 'instant' }); }); await t.frames(); await t.shot(`capture-card-${name}`);
    await p.click('#capAdd'); await p.evaluate(() => window.__draper.idle()); await t.frames();
    const s = await p.evaluate(() => { const pr = window.__draper.project, c = pr.cards.find((k) => k.role === 'main'); return { card: c && c.card, stock: pr.stock, keys: Object.keys(localStorage).filter((k) => /capture|cards/.test(k)).sort().join() }; });
    let valid = ''; try { Card.readCard(s.card); } catch (e) { valid = e.message; }
    ok(s.card && s.card.name === 'Test crepe (invented)' && valid === '' && s.card.capture.how.bend_warp === 'taps' && s.card.capture.assumed.includes('load_N_per_m') && /Frays/.test(s.card.note) && s.stock.main.nap === true, `EQ15.${name} the card is the project's main cloth, the simulator's validator reads it, and the layout is told about the nap`, valid || JSON.stringify(s.stock));
    ok(s.keys === 'draper.capture,draper.cards', `EQ16.${name} the numbers and the card are kept in this browser under draper.capture and draper.cards, and nowhere else`, s.keys);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.click('#capSave')]), saved = path.join(tmp, `card-${name}.json`); await dl.saveAs(saved);
    const back = Card.unbundle(fs.readFileSync(saved, 'utf8')); ok(/\.fabric-card\.json$/.test(dl.suggestedFilename()) && back.length === 1 && back[0].weight_gsm === 100, `EQ17.${name} the card is saved as a file that reads back as a fabric card`, dl.suggestedFilename());
    await toTab(p, 'review'); await t.frames(); ok(!/no fabric card/.test(await p.textContent('#body')), `EQ18.${name} the review now has a card to check the cloth against`);
    await p.reload(); await p.waitForSelector('html[data-ready]'); await enter(p); await toTab(p, 'fabric'); await t.frames();
    ok((await p.inputValue('#cap-grams')) === '5.0' && (await p.inputValue('#cap-flag-fray')) === 'yes' && (await p.locator('#capturePad').count()) === 0, `EQ19.${name} after a reload the numbers are still there and the picture is gone`);
    await t.c.close();
  }
}
