/* M12 polish on the real page: the words on the canvas never lie on each other, and a piece that was cut in two is laid apart.
   Read from what the view wrote last (`__draper.view.labels`, px) and from the pattern's own places. EP1 …  Demo A is invented. */
import fs from 'node:fs';
import path from 'node:path';
import { toTab, demoBlock } from '../nav.mjs';
export default async function ({ open, ok, SIZES, REPO }) {
  const all = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8');
  /* this file's own test of two boxes */
  const overlaps = (L) => { const bad = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i].box, b = L[j].box; if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) bad.push(`${L[i].key} x ${L[j].key}`); } return bad; };
  for (const size of Object.keys(SIZES)) {
    const t = await open(...SIZES[size]), { p } = t;
    /* what was written, and each piece's cutting line as a box on the screen */
    const read = () => p.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const v = window.__draper.view, home = {};
      for (const [id, pc] of Object.entries(v.pat.pieces)) { const pl = v.place(id), q = v.cutOf(id, pc).map((k) => v.px([k[0] + pl[0], k[1] + pl[1]])), xs = q.map((k) => k[0]), ys = q.map((k) => k[1]); home[id] = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; }
      /* each piece's own lines on the screen: grainline, lengthen/shorten and fold lines, dart legs (worked out here from the pattern, not read from the placer) */
      const M = await import('/draper/model.js'), shy = {};
      for (const [id, pc] of Object.entries(v.pat.pieces)) { const pl = v.place(id), P = (q) => v.px([q[0] + pl[0], q[1] + pl[1]]); shy[id] = [...(pc.grain ? [pc.grain.map(P)] : []), ...(pc.lines || []).map((l) => [P(l.a), P(l.b)]), ...(pc.darts || []).map((d) => { const k = M.dartInfo(pc, d); return [P(k.from), P(k.apex), P(k.to)]; })]; }
      return { labels: v.labels, left: v.left, home, shy, s: v.s, names: Object.fromEntries(Object.entries(v.pat.pieces).map(([id, pc]) => [id, pc.name || id])) };
    });
    const sound = (r, tag, what) => {
      const bad = overlaps(r.labels), names = r.labels.filter((l) => /\/name$/.test(l.key)), ids = Object.keys(r.home), gone = r.left.filter((k) => /\/name$/.test(k));
      ok(r.labels.length > 0 && bad.length === 0, `${tag} ${what}: no word lies on another (${r.labels.length} written, ${r.left.length} left out)`, bad.join('; '));
      /* a name is in or beside its own piece: its box touches the piece's box grown by 24 px, and it starts with the piece's name */
      const off = names.filter((l) => { const id = l.key.replace(/\/name$/, ''), h = r.home[id], b = l.box, whole = r.names[id], said = l.text.replace(/…$/, ''); return !(b.x1 > h.x0 - 24 && b.x0 < h.x1 + 24 && b.y1 > h.y0 - 24 && b.y0 < h.y1 + 24) || !whole.startsWith(said) || said.length < 3; });
      ok(names.length + gone.length === ids.length && off.length === 0, `${tag} ${what}: every piece's name is in or beside its own piece, whole or cut short, or left out (${names.length} written, ${gone.length} left out)`, JSON.stringify(off));
      /* a name written beside its piece lies on no other piece */
      const onOther = names.filter((l) => l.how === 'beside' || l.how === 'short').filter((l) => { const id = l.key.replace(/\/name$/, ''), h = r.home[id], b = l.box, inOwn = b.x0 >= h.x0 && b.x1 <= h.x1 && b.y0 >= h.y0 && b.y1 <= h.y1; return !inOwn && ids.some((k) => k !== id && b.x0 < r.home[k].x1 && r.home[k].x0 < b.x1 && b.y0 < r.home[k].y1 && r.home[k].y0 < b.y1); });
      ok(onOther.length === 0, `${tag} ${what}: a name beside its piece lies on no other piece`, JSON.stringify(onOther));
      /* a name is not written across its own piece's grainline, dart or lengthen/shorten line: it goes beside the piece first */
      const cross = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
      const onOwn = names.filter((l) => { const id = l.key.replace(/\/name$/, ''), b = l.box, c = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]; return (r.shy[id] || []).some((ln) => ln.some((q, i) => (q[0] > b.x0 && q[0] < b.x1 && q[1] > b.y0 && q[1] < b.y1) || (i > 0 && c.some((k, j) => cross(ln[i - 1], q, k, c[(j + 1) % 4]))))); });
      ok(onOwn.length === 0, `${tag} ${what}: no name is written across its own piece's grainline, dart or lengthen/shorten line`, onOwn.map((l) => `${l.key} (${l.how})`).join('; '));
      return { names, gone };
    };
    await toTab(p, 'file'); await demoBlock(p, 0); await p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name));
    await t.steps(all); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length >= 12, null, { timeout: 8000 }); await toTab(p, 'design'); await t.frames();   // the words are read on the Design step, where the drawing has its full height
    await p.evaluate(() => window.__draper.view.fit());
    const fitted = sound(await read(), `EP1.${size}`, 'Demo A, all twelve pieces in view'); await t.shot(`polish-demoA-${size}`);
    ok(fitted.names.length >= 10, `EP2.${size} with all twelve pieces in view at least ten names are written`, `${fitted.names.length}`);
    /* closer and further: the same holds at any zoom */
    for (const [f, what] of [[2.6, 'closer'], [1 / 2.6 / 2.2, 'further away'], [2.2 * 1.5, 'half as close again']]) { await p.evaluate((k) => { const v = window.__draper.view; v.zoomAt([v.w / 2, v.hgt / 2], k); }, f); sound(await read(), `EP3.${size}`, what); if (what !== 'half as close again') await t.shot(`polish-demoA-${size}-${what.replace(/ /g, '-')}`); }
    /* a selected piece and edge: their words are written and lie on nothing */
    await p.evaluate(() => { const v = window.__draper.view; v.fit(); v.set({ sel: { piece: 'sleeve', edge: 'wrist', point: Object.keys(v.pat.pieces.sleeve.points)[0] } }); });
    { const r = await read(); sound(r, `EP4.${size}`, 'with an edge and a corner selected'); ok(r.labels.some((l) => l.key === 'sleeve/edge/wrist') && r.labels.some((l) => /^sleeve\/point\//.test(l.key)), `EP5.${size} the selected edge's length and the selected corner's name are always written`); }

    /* a cut: the two parts are laid apart, and on nothing else */
    const boxes = () => p.evaluate(() => { const v = window.__draper.view, out = {}; for (const [id, pc] of Object.entries(v.pat.pieces)) { const pl = v.place(id), q = v.cutOf(id, pc), xs = q.map((k) => k[0] + pl[0]), ys = q.map((k) => k[1] + pl[1]); out[id] = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; } return out; });
    const before = await boxes();
    await toTab(p, 'print');                                    // a second tap on the open tab would shut the panel
    await t.steps('split piece=front from=armhole@9 to=dart:waist_dart seam=princess'); await p.waitForFunction(() => Object.keys(window.__draper.pattern.pieces).length === 13, null, { timeout: 8000 }); await toTab(p, 'design'); await t.frames();
    const after = await boxes(), fresh = Object.keys(after).filter((k) => !(k in before) || k === 'front'), gap = (a, b) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);
    const near = Object.keys(after).flatMap((a) => fresh.filter((b) => b !== a).map((b) => [a, b, gap(after[a], after[b])])).filter((x) => x[2] < 2 - 0.01);
    ok(fresh.length === 2 && near.length === 0, `EP6.${size} after a cut on the page the two parts' boxes are at least 2 cm apart, and 2 cm from every other piece`, JSON.stringify(near));
    ok(Object.keys(before).filter((k) => k !== 'front').every((k) => JSON.stringify(before[k]) === JSON.stringify(after[k])), `EP7.${size} no other piece moved`);
    await p.evaluate(() => window.__draper.view.fit()); sound(await read(), `EP8.${size}`, 'after the cut'); await t.shot(`polish-split-${size}`);
    ok((await t.flat()) <= 0, `EP9.${size} the page is no wider than the screen`);
    await t.c.close();
  }
}
