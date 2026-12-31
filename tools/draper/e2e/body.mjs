/* The body tab on the real page: the bodice block on the PLACEHOLDER body, a princess line drawn with the pencil from the
   shoulder over the bust point to the waist dart, used, walked and undone; fingers turn the body and never draw; the flat
   drawing; a scan (an invented tube, written here) and a reference picture (drawn here). EB1 …  Nothing real is used. */
import fs from 'node:fs';
import path from 'node:path';
import { toTab } from '../nav.mjs';
export default async function ({ open, ok, near, SIZES, tmp }) {
  /* an invented "scan": a tube 160 cm tall whose width changes with height, in cm, y up. OBJ text. */
  const obj = ['# invented test shape, not a body scan']; const N = 24, R = 41; for (let i = 0; i < R; i++) { const y = i * 4, a = 13 + 4 * Math.sin(y / 25), b = 9 + 2 * Math.cos(y / 30); for (let j = 0; j < N; j++) { const t = (j / N) * 2 * Math.PI; obj.push(`v ${(a * Math.sin(t)).toFixed(3)} ${y} ${(b * Math.cos(t)).toFixed(3)}`); } }
  for (let i = 0; i + 1 < R; i++) for (let j = 0; j < N; j++) { const p = i * N + j + 1, q = i * N + ((j + 1) % N) + 1; obj.push(`f ${p} ${q} ${q + N} ${p + N}`); }
  const scan = path.join(tmp, 'invented-tube.obj'); fs.writeFileSync(scan, obj.join('\n'));

  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t;
    const state = () => p.evaluate(() => { const d = window.__draper, wk = d.walk(), s = d.pattern.seams.find((k) => k.id === 'front_princess'); return { pieces: Object.keys(d.pattern.pieces), bad: wk.filter((x) => !x.ok).map((x) => x.id), seams: wk.length, mine: wk.find((x) => x.id === 'front_princess') || null, notches: s ? s.notches : null, darts: (d.pattern.pieces.front.darts || []).length, steps: d.project.steps.length }; });
    const hook = (f, ...a) => p.evaluate(([f, a]) => document.getElementById('bodyPad').draperBody[f](...a), [f, a]);
    /* the line as a hand would draw it: from just inside the shoulder, over the bust point, to the middle of the dart's opening. Places on the front piece, cm. */
    const FLAT = []; for (let i = 0; i <= 14; i++) FLAT.push([12.3 + (9.2 - 12.3) * (i / 14), 2.6 + (27 - 2.6) * (i / 14)]); for (let i = 1; i <= 8; i++) FLAT.push([9.2, 27 + (42.4 - 27) * (i / 8)]);
    const draw = async () => {
      await p.evaluate(() => document.getElementById('bodyPad').scrollIntoView({ block: 'center', behavior: 'instant' })); await t.frames();
      const pts = []; for (const q of FLAT) pts.push(await hook('screen', await hook('onBody', 'front', q)));
      await t.pen('mousePressed', ...pts[0]); for (const q of pts.slice(1)) await t.pen('mouseMoved', ...q); await t.pen('mouseReleased', ...pts[pts.length - 1]); await t.frames(); return pts;
    };

    await toTab(p, 'file'); await p.click('#example'); await p.waitForFunction(() => window.__draper.project.block.name === 'Basic bodice');
    await toTab(p, 'body'); await p.waitForFunction(() => document.getElementById('bodyPad') && document.getElementById('bodyPad').draperBody.mode() === '3d', null, { timeout: 15000 }).catch(() => {}); await t.frames();
    ok((await hook('mode')) === '3d' && (await p.locator('#body3d').count()) === 1, `EB1.${name} the body tab shows the body in 3D`);
    ok(/PLACEHOLDER values/.test(await p.textContent('#bodySource')) && /assumed/.test(await p.textContent('#bodySource')) && /no side view/.test(await p.textContent('#bodyReport')) && /approximate/.test(await p.textContent('#bodySay')), `EB2.${name} it says which values are PLACEHOLDER, that the depths are assumed, and that the block lies on the body approximately`);
    await p.evaluate(() => document.getElementById('bodyPad').scrollIntoView({ block: 'center', behavior: 'instant' })); await t.frames(); await t.shot(`body-3d-${name}`);

    /* a finger turns the body and draws nothing */
    const probe = await hook('onBody', 'front', [9.2, 27]), s0 = await hook('screen', probe), box = await p.evaluate(() => { const r = document.getElementById('body3d').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }), mid = [box[0] + box[2] / 2, box[1] + box[3] / 2];
    await t.touch('touchStart', [mid]); for (const k of [8, 16, 24, 32]) await t.touch('touchMove', [[mid[0] + k, mid[1]]]); await t.touch('touchEnd', []); await t.frames();
    const s1 = await hook('screen', probe); ok(Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) > 3 && (await hook('line')) === 0, `EB3.${name} a finger turns the body and draws no line`, `${s0} -> ${s1}`);
    await p.click('#bodyLook-front'); await t.frames();

    /* the pencil draws the princess line */
    const drawn = await draw(), plan = await hook('plan'), say = await p.textContent('#bodySay');
    ok(drawn.every((q) => q[0] > box[0] && q[0] < box[0] + box[2]) && (await hook('line')) >= 12, `EB4.${name} the pencil draws a line on the body`, `${await hook('line')} points`);
    ok(plan && plan.ok && /^split piece=front from=shoulder@\d/.test(plan.lines[0]) && /to=dart:waist_dart/.test(plan.lines[0]) && /^match-point seam=front_princess/.test(plan.lines[plan.lines.length - 1]), `EB5.${name} the line becomes steps the page already has: a split from the shoulder into the waist dart, and a match point`, JSON.stringify(plan));
    ok(/Centre front and Side front/.test(say) && /goes into the seam/.test(say) && /0\.0 mm apart/.test(say) && /All 4 seams match/.test(say) && !(await p.isDisabled('#bodyUse')), `EB6.${name} the tab says in words what the line will make, before it is used`, say);
    const ghost = await p.evaluate(() => (window.__draper.view.ghost || []).length); ok(ghost === 2 && (await state()).pieces.length === 2, `EB7.${name} the two pieces are shown dashed on the pattern, and the pattern is not changed yet`, `${ghost}`);
    await t.shot(`body-line-${name}`);
    await p.evaluate(() => document.getElementById('bodySay').scrollIntoView({ block: 'start', behavior: 'instant' })); await t.frames(); await t.shot(`body-words-${name}`);
    await p.click('#bodyUse'); await p.evaluate(() => window.__draper.idle()); await t.frames(); const s = await state();
    ok(s.pieces.slice().sort().join() === 'back,front,side_front' && s.darts === 0 && s.seams === 4 && !s.bad.length, `EB8.${name} used: centre front, side front and back; the dart is gone into the seam; all 4 seams walk`, JSON.stringify(s));
    ok(s.mine && s.mine.ok && Math.abs(s.mine.lengthA - s.mine.lengthB) < 0.3 && s.notches.some((n) => /^\d+$/.test(n[0]) && n[0] === n[1]) && s.steps === 2, `EB9.${name} the two sides of the new seam are within 3 mm, with a numbered match point, in two steps`, JSON.stringify(s.mine));
    await p.evaluate(() => document.getElementById('bodyPad').scrollIntoView({ block: 'center', behavior: 'instant' })); await t.frames(); await t.shot(`body-used-${name}`);
    await p.click('#undo'); await p.click('#undo'); await t.frames(); const u = await state(); ok(u.pieces.join() === 'front,back' && u.darts === 1 && u.steps === 0, `EB10.${name} undo twice gives the block back`, JSON.stringify(u));

    /* the flat drawing: the same line, on the body from the front */
    await p.check('#bodyFlatOn'); await t.frames(); ok((await hook('mode')) === 'flat' && (await p.locator('#bodyFlat').count()) === 1 && (await p.locator('#body3d').count()) === 0, `EB11.${name} "flat drawing" shows the body from the front without 3D`);
    await draw(); const fp = await hook('plan'); ok(fp && fp.ok && /to=dart:waist_dart/.test(fp.lines[0]) && /Centre front and Side front/.test(fp.text), `EB12.${name} the pencil draws the same line on the flat drawing`, JSON.stringify(fp));
    await t.shot(`body-flat-${name}`); await p.click('#bodyClear'); await t.frames();

    /* a scan, and a picture to look at */
    await p.setInputFiles('#bodyScan', scan); await p.waitForSelector('#bodyUnits'); ok(/Say its units/.test(await p.textContent('#bodySay')) && (await p.inputValue('#bodyUnits')) === '' && (await p.inputValue('#bodyUp')) === '' && !/scan/.test(await p.textContent('#bodySource')), `EB13.${name} a scan is not used until its units and its up axis are said`);
    await p.selectOption('#bodyUnits', 'cm'); await p.selectOption('#bodyUp', 'y'); await t.frames();
    ok(/scan invented-tube\.obj/.test(await p.textContent('#bodySource')) && /stays on this device/.test(await p.textContent('#bodySource')) && /guessed/.test(await p.textContent('#body')) && (await p.inputValue('#bodyLevel-waist')) === '100.8', `EB14.${name} the scan is the body; its levels start as guesses and say so`, await p.inputValue('#bodyLevel-waist').catch(() => ''));
    const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 90; const g = c.getContext('2d'); g.fillStyle = '#35605a'; g.fillRect(0, 0, 60, 90); g.fillStyle = '#e9ecec'; g.fillRect(20, 10, 20, 70); return c.toDataURL('image/png').split(',')[1]; }), pic = path.join(tmp, `drawn-${name}.png`); fs.writeFileSync(pic, Buffer.from(png, 'base64'));
    await p.setInputFiles('#bodyPicsIn', pic); await p.waitForSelector('#bodyPics img'); const src = await p.getAttribute('#bodyPics img', 'src');
    ok(/^blob:/.test(src) && (await p.evaluate(() => JSON.stringify(window.__draper.project).includes('blob:'))) === false, `EB15.${name} a reference picture is shown beside the body from the device's memory and is not put in the project`);
    await p.evaluate(() => document.getElementById('bodyPad').scrollIntoView({ block: 'center', behavior: 'instant' })); await t.frames(); await t.shot(`body-scan-${name}`);
    ok((await t.flat()) <= 0, `EB16.${name} the page does not scroll sideways`);
    await p.click('#bodyNoScan'); await p.uncheck('#bodyFlatOn'); await t.frames();
    await t.c.close();
  }
}
