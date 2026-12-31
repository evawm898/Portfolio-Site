/* Photo trace on the real page: a synthetic "photo" of a gridded mat with a 25 x 40 cm white paper rectangle on it, seen at a
   tilt, is chosen, its grid marked with the pencil, flattened, traced and added. ER1 …  The photo is drawn here; nothing real. */
import fs from 'node:fs';
import path from 'node:path';
import { toTab } from '../nav.mjs';
export default async function ({ open, ok, SIZES, tmp }) {
  /* a phone over the mat (the same camera as tools/draper/checks/trace.mjs, written out again): mat cm -> photo px */
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const C = [30 + 70 * Math.sin(0.47) * Math.cos(1.1), 22 + 70 * Math.sin(0.47) * Math.sin(1.1), -70 * Math.cos(0.47)], z = unit([30 - C[0], 22 - C[1], -C[2]]), x = unit(cross([0, 1, 0], z)), y = cross(z, x);
  const cam = (p) => { const d = [p[0] - C[0], p[1] - C[1], -C[2]], zc = dot(d, z); return [1000 + (1500 * dot(d, x)) / zc, 750 + (1500 * dot(d, y)) / zc]; };
  const PAPER = [[17, 3], [42, 3], [42, 43], [17, 43]], MARK = [[15, 0], [45, 0], [45, 45], [15, 45]], MORE = [[30, 20], [20, 40], [40, 10]], lines = [];
  for (let i = 0; i <= 60; i++) lines.push([cam([i, 0]), cam([i, 45]), i % 5 === 0]); for (let j = 0; j <= 45; j++) lines.push([cam([0, j]), cam([60, j]), j % 5 === 0]);

  for (const [name, [w, h]] of Object.entries({ folded: SIZES.folded, unfolded: SIZES.unfolded })) {
    const t = await open(w, h), { p } = t;
    const png = await p.evaluate(({ lines, paper }) => { const c = document.createElement('canvas'); c.width = 2000; c.height = 1500; const g = c.getContext('2d'); g.fillStyle = '#2c5a48'; g.fillRect(0, 0, 2000, 1500);
      for (const [a, b, big] of lines) { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = big ? '#e9efe9' : '#9fc0b0'; g.lineWidth = big ? 2 : 1; g.stroke(); }
      g.beginPath(); paper.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fillStyle = '#f4f1ea'; g.fill(); g.strokeStyle = '#8a8478'; g.lineWidth = 1; g.stroke(); return c.toDataURL('image/png').split(',')[1]; }, { lines, paper: PAPER.map(cam) });
    const file = path.join(tmp, `mat-${name}.png`); fs.writeFileSync(file, Buffer.from(png, 'base64'));

    await toTab(p, 'trace'); await p.setInputFiles('#tracePhoto', file); await p.waitForSelector('#traceCanvas[data-stage="mark"][data-s]', { timeout: 10000 });
    const say = () => p.textContent('#traceSay');
    /* where a place of the picture is on the screen now; in the flattened picture a place is given in cm */
    const client = (q) => p.evaluate((q) => { const c = document.getElementById('traceCanvas'); c.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = c.getBoundingClientRect(), d = c.dataset, s = Number(d.s), px = d.stage === 'trace' ? [(q[0] - Number(d.x0)) * Number(d.ppc), (q[1] - Number(d.y0)) * Number(d.ppc)] : q; return [r.left + Number(d.ox) + px[0] * s, r.top + Number(d.oy) + px[1] * s, r.left, r.top, r.width, r.height]; }, q);
    /* as a hand does it: the whole picture, two fingers spread over the place, then the pencil */
    const pencil = async (q) => {
      await p.click('#traceFit'); await t.frames(); let c = await client(q); const s0 = Number(await p.getAttribute('#traceCanvas', 'data-s'));
      const mx = Math.max(c[2] + 70, Math.min(c[2] + c[4] - 70, c[0])), my = Math.max(c[3] + 20, Math.min(c[3] + c[5] - 20, c[1]));
      await t.touch('touchStart', [[mx - 12, my], [mx + 12, my]]); for (const k of [24, 40, 60]) await t.touch('touchMove', [[mx - k, my], [mx + k, my]]); await t.touch('touchEnd', []); await t.frames();
      const s1 = Number(await p.getAttribute('#traceCanvas', 'data-s')); c = await client(q);
      if (!(c[0] > c[2] + 4 && c[0] < c[2] + c[4] - 4 && c[1] > c[3] + 4 && c[1] < c[3] + c[5] - 4)) throw new Error(`the place is off the canvas after zooming: ${c}`);
      await t.tap([c[0], c[1]]); return s1 / s0;
    };
    /* a finger does not place a point */
    { const c = await client(cam(MARK[0])); await t.touch('touchStart', [[c[0], c[1]]]); await t.touch('touchEnd', []); await t.frames(); ok(/0 of 4/.test(await say()), `ER1.${name} a finger on the photo places no point`, await say()); }
    let grew = 0; for (const q of MARK) grew = await pencil(cam(q));
    ok(grew > 3 && /width/.test(await say()), `ER2.${name} two fingers zoom the photo (x${grew.toFixed(1)}), the pencil marks four corners, and the size is asked for`, await say());
    await p.fill('#traceW', '30'); await p.fill('#traceH', '45'); ok(/cannot be checked/.test(await say()), `ER3.${name} with four points it says the fit cannot be checked`, await say());
    for (const q of MORE) await pencil(cam(q));
    { const m = /fits to (\d+\.\d) mm at 3 more/.exec(await say()); ok(m && Number(m[1]) <= 1, `ER4.${name} three more crossings: the grid fits to 1 mm or better`, await say()); }
    await t.shot(`trace-mark-${name}`);
    await p.click('#traceFlatten'); await p.waitForSelector('#traceCanvas[data-stage="trace"][data-ppc]'); await t.frames(); await t.shot(`trace-flat-${name}`);
    const inMark = (q) => [q[0] - 15, q[1]];
    for (const q of PAPER) await pencil(inMark(q));
    ok(/4 points/.test(await say()), `ER5.${name} four corners of the paper are traced on the flattened photo`, await say());
    await p.click('#traceClose'); await p.fill('#traceName', 'Test rectangle'); await t.shot(`trace-outline-${name}`); await p.click('#traceAdd');
    await p.waitForFunction(() => Object.values(window.__draper.pattern.pieces).some((x) => x.name === 'Test rectangle'), null, { timeout: 8000 }).catch(() => {});
    const got = await p.evaluate(() => { const d = window.__draper, pc = Object.values(d.pattern.pieces).find((x) => x.name === 'Test rectangle'); if (!pc) return null; const q = pc.edges.map((e) => pc.points[e.from]); return { sides: q.map((a, i) => Math.hypot(a[0] - q[(i + 1) % q.length][0], a[1] - q[(i + 1) % q.length][1])), assumed: pc.grain_assumed, sa: pc.sa, curves: pc.edges.filter((e) => e.curve).length }; });
    const off = got ? Math.max(...got.sides.map((l, i) => Math.abs(l - (i % 2 ? 40 : 25)))) * 10 : NaN;
    ok(got && got.sides.length === 4 && off < 2, `ER6.${name} THE GATE: the imported rectangle's sides are within 2 mm of 25 and 40 cm (off by ${Number.isFinite(off) ? off.toFixed(2) : '?'} mm)`, JSON.stringify(got));
    ok(got && got.assumed === true && got.sa === 0 && got.curves === 0, `ER7.${name} its grainline is flagged as assumed and it has no allowance`, JSON.stringify(got));
    ok(/Test rectangle is in the pattern/.test((await p.textContent('#status')) + (await p.textContent('#body'))), `ER8.${name} the page says so`);
    await p.click('#fit').catch(() => {}); await t.frames(); ok((await t.flat()) <= 0, `ER9.${name} the page does not scroll sideways`); await t.shot(`trace-added-${name}`);
    await t.c.close();
  }
}
