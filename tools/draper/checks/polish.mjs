/* PO: the polish of M12. Words that never lie on each other (placeLabels in draper/print.js, used by the canvas and the PDF), and
   pieces laid apart after a cut (layApart and splitPiece in draper/ops.js; settle in make.js and derive.js).
   Every expected place is worked out by hand from the boxes written here. A letter is 0.6 of the text size wide and a line 1.25 of it
   high in these tests, so "Peplum" at size 10 is 36 wide and 12.5 high. Overlap is tested with this file's own boxes. */
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ok, near, load, REPO }) {
  const [M, T, G, O, W, PR] = await Promise.all(['model.js', 'steps.js', 'geom.js', 'ops.js', 'walk.js', 'print.js'].map(load)), DEMOS = (await load('examples/demos.js')).default;
  const wide = (t, size) => 0.6 * size * t.length, place = (items, o = {}) => PR.placeLabels(items, wide, { line: 1.25, ...o });
  const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, clash = (L) => { const bad = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (hit(L[i].box, L[j].box)) bad.push(`${L[i].key} x ${L[j].key}`); return bad; };
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], by = (r, k) => r.placed.find((p) => p.key === k) || { missing: true, at: [], box: {}, lines: [] };

  /* ------------------------------------------------------------ words */
  { // "Front" at size 10 is 30 wide and 12.5 high: centred on (50, 50) it is the box 35..65 by 43.75..56.25
    const r = place([{ key: 'a', text: 'Front', size: 10, at: [[50, 50]], rank: 2 }]), a = by(r, 'a');
    ok(!a.missing && near(a.box.x0, 35) && near(a.box.x1, 65) && near(a.box.y0, 43.75) && near(a.box.y1, 56.25) && a.how === 'first' && a.lines[0].text === 'Front' && near(a.lines[0].at[0], 50) && near(a.lines[0].at[1], 50), 'PO1 one word is written where it was asked for, in a box as wide as its letters and one line high', JSON.stringify(r)); }
  { // two that want the same place. The more important is placed first; it gives way only when it has another place to go to
    const r = place([{ key: 'len', text: 'lengthen', size: 10, at: [[50, 50], [50, 80]], rank: 5 }, { key: 'name', text: 'Front', size: 10, at: [[50, 50]], rank: 2 }]);
    ok(by(r, 'name').at[1] === 50 && by(r, 'name').how === 'first' && by(r, 'len').at[1] === 80 && by(r, 'len').how === 'moved' && !clash(r.placed).length && !r.dropped.length, 'PO2 two words that want one place: the more important keeps it, whatever the order they came in, and the other moves to its next place', JSON.stringify(r));
    const m = place([{ key: 'len', text: 'lengthen', size: 10, at: [[50, 50]], rank: 5 }, { key: 'name', text: 'Front', size: 10, at: [[50, 50], [50, 20]], rank: 2 }]);
    ok(by(m, 'name').at[1] === 20 && by(m, 'name').how === 'moved' && by(m, 'len').at[1] === 50 && !clash(m.placed).length && !m.dropped.length, 'PO2b when the lesser word has one place and the name two, the name moves along and both are written', JSON.stringify(m));
    // one free place left over at (50, 70), wanted by "grain" and by "lengthen": "grain" gets it
    const q = place([{ key: 'len', text: 'lengthen', size: 10, at: [[50, 50], [50, 70]], rank: 5 }, { key: 'name', text: 'Front', size: 10, at: [[50, 50]], rank: 2 }, { key: 'grain', text: 'grain', size: 10, at: [[50, 50], [50, 70]], rank: 4 }]);
    ok(!by(q, 'name').missing && near(by(q, 'grain').at[1], 70) && by(q, 'len').missing && q.dropped.join() === 'len' && !clash(q.placed).length, 'PO3 with no free place the lesser word is left out, "lengthen" before "grain"', JSON.stringify(q)); }
  { // a piece 50 wide and 30 high. "Peplum" is 50.4 wide at size 14, 43.2 at 12: it gets smaller
    const poly = rect(0, 0, 50, 30), r = place([{ key: 'n', text: 'Peplum', size: 14, sizes: [14, 12, 10], at: [[25, 15]], rank: 2, poly }]), n = by(r, 'n');
    ok(n.size === 12 && n.text === 'Peplum' && near(n.box.x1 - n.box.x0, 43.2) && n.box.x0 >= 0 && n.box.x1 <= 50, 'PO4 a name wider than its piece is written smaller, inside the piece', JSON.stringify(r));
    // "Peplum front, lace" is 108 wide at size 10: only 7 letters and the dots fit in 50 (8 x 6 = 48)
    const s = place([{ key: 'n', text: 'Peplum front, lace', size: 14, sizes: [14, 12, 10], at: [[25, 15]], rank: 2, poly, short: 3 }]), c = by(s, 'n');
    ok(c.text === 'Peplum…' && c.size === 10 && c.how === 'short' && c.box.x0 >= 0 && c.box.x1 <= 50, 'PO5 a name that does not fit at the smallest size is cut short, as many letters as fit and "…"', JSON.stringify(s));
    // with a place beside the piece, the whole name goes there; a place on another piece is passed over
    const other = { x0: 0, y0: 32, x1: 200, y1: 60 }, b = place([{ key: 'n', text: 'Peplum front, lace', size: 14, sizes: [14, 12, 10], at: [[25, 15]], near: [[25, 40], [25, -10], [52, 15, 'from']], clear: [other], rank: 2, poly, short: 3 }], { within: { x0: -100, y0: -100, x1: 300, y1: 300 } }), w = by(b, 'n');
    ok(w.text === 'Peplum front, lace' && w.how === 'beside' && w.size === 14 && near(w.at[1], -10) && !hit(w.box, other), 'PO6 with room beside the piece the whole name is written there, and never on another piece', JSON.stringify(b));
    const off = place([{ key: 'n', text: 'Peplum front, lace', size: 14, sizes: [14], at: [[25, 15]], near: [[25, -10], [52, 15, 'from']], rank: 2, poly }], { within: { x0: 0, y0: 0, x1: 300, y1: 300 } }), e = by(off, 'n');
    ok(near(e.box.x0, 52) && near(e.box.x1 - e.box.x0, 151.2) && near(e.at[1], 15), 'PO7 a place beside the piece that is off the screen is passed over; "from" is where the words start', JSON.stringify(off));
    const none = place([{ key: 'n', text: 'Peplum front, lace', size: 14, sizes: [14, 12, 10], at: [[25, 15]], rank: 2, poly: rect(0, 0, 20, 12), short: 3 }]);
    ok(!none.placed.length && none.dropped.join() === 'n', 'PO8 a name with no room at all is left out, not written over its neighbours', JSON.stringify(none)); }
  { // a line down the middle of the piece (the grain line): the name keeps off it when a place clear of it is given
    const poly = rect(0, 0, 100, 60), shy = [[[50, 5], [50, 55]]], r = place([{ key: 'n', text: 'Back', size: 10, at: [[50, 30], [75, 30]], rank: 2, poly, shy }]);
    ok(near(by(r, 'n').at[0], 75), 'PO9 a name keeps off the grain line when another place is free', JSON.stringify(r));
    const q = place([{ key: 'n', text: 'Back', size: 10, at: [[50, 30]], rank: 2, poly, shy }]);
    ok(near(by(q, 'n').at[0], 50), 'PO10 and is still written, on the line, when there is no other place'); }
  { // a piece crossed by its own lines (three darts 30 apart, a lengthen line across): a 12-letter name is 72 wide at its smallest, so no place inside is clear of them; one beside the piece is
    const poly = rect(0, 0, 120, 40), shy = [[[30, 0], [30, 40]], [[60, 0], [60, 40]], [[90, 0], [90, 40]], [[0, 20], [120, 20]]], inside = [[60, 20], [45, 10], [75, 10], [45, 30], [75, 30]], item = { key: 'n', text: 'Peplum front', size: 14, sizes: [14, 12, 10], at: inside, near: [[60, 52]], rank: 2, poly, shy, short: 3 };
    const hits = (b) => shy.some(([p, q]) => (p[0] === q[0] ? b.x0 < p[0] && b.x1 > p[0] && b.y0 < q[1] && b.y1 > p[1] : b.y0 < p[1] && b.y1 > p[1] && b.x0 < q[0] && b.x1 > p[0]));
    const n = by(place([item]), 'n'); ok(n.how === 'beside' && n.text === 'Peplum front' && !hits(n.box) && n.box.y0 >= 40, 'PO10b a name with no place inside clear of its own lines is written beside the piece, whole, not across them', JSON.stringify(n));
    const only = by(place([{ ...item, near: [] }]), 'n'); ok(only.how === 'short' && /^Pep.*…$/.test(only.text) && !hits(only.box), 'PO10c with no place beside it either, it is cut short where it is clear of the lines, before it is written across one', JSON.stringify(only));
    /* with nowhere clear at all: on paper the name is written across a line (nothing is left out there); on screen (strict) it is left out */
    const bare = { ...item, near: [], short: undefined }, loose = place([bare]), tight = place([{ ...bare, strict: true }]);
    ok(loose.placed.length === 1 && hits(loose.placed[0].box) && !tight.placed.length && tight.dropped.join() === 'n', 'PO10d with nowhere clear of its own lines a name is written across one, unless it is strict (the screen): then it is left out', JSON.stringify([loose, tight])); }
  { // two boxed words of the page (a selected edge and a mark) at one place: neither is left out
    const r = place([{ key: 'edge', text: 'side 21.4', size: 12, at: [[10, 10]], align: 'left', pad: 4, rank: 0, nudge: true }, { key: 'mark', text: 'from', size: 12, at: [[10, 10]], align: 'left', pad: 4, rank: 0, nudge: true }]);
    ok(r.placed.length === 2 && !r.dropped.length && !clash(r.placed).length && near(by(r, 'edge').box.x0, 6) && by(r, 'mark').how === 'nudged' && by(r, 'mark').box.y0 >= by(r, 'edge').box.y1, 'PO11 a word that must be written is moved down until it is free; a boxed word\'s box includes its padding', JSON.stringify(r)); }
  { // several lines as one block: the piece name and what to cut. Heights 10 and 2 x 7.2 at 1.25: 30.5 high; the widest line sets the width
    const r = place([{ key: 'b', text: ['Cuff', 'Cut 2, main', 'Demo'], size: 10, scale: [1, 0.72, 0.72], at: [[100, 100]], rank: 2 }]), b = by(r, 'b');
    ok(near(b.box.y1 - b.box.y0, 30.5) && near(b.box.x1 - b.box.x0, 0.6 * 7.2 * 11) && b.lines.length === 3 && near(b.lines[0].at[1], 100 - 15.25 + 6.25) && near(b.lines[1].at[1], 100 - 15.25 + 12.5 + 4.5) && b.lines.every((l) => near(l.at[0], 100)), 'PO12 several lines are placed as one block, each line under the last', JSON.stringify(r));
    const up = place([{ key: 'r', text: 'fold line', size: 10, rotate: true, at: [[0, 0]], rank: 4 }]), u = by(up, 'r');
    ok(near(u.box.x1 - u.box.x0, 12.5) && near(u.box.y1 - u.box.y0, 54), 'PO13 a word written up the page is as high as it is long'); }
  { // crowded: 60 words thrown at a square 300 by 300, with second and third places. A written-down sequence, so every run is the same.
    let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const items = Array.from({ length: 60 }, (_, i) => { const x = 20 + rnd() * 260, y = 20 + rnd() * 260; return { key: `w${i}`, text: 'word'.repeat(1 + (i % 3)), size: [14, 11, 10][i % 3], sizes: i % 2 ? [12, 10] : undefined, at: [[x, y], [x, y + 16], [x + 30, y]], rank: i % 6, short: i % 4 ? 0 : 3 }; });
    const r = place(items), again = place(items.map((x) => ({ ...x })));
    ok(r.placed.length + r.dropped.length === 60 && r.placed.length >= 25 && r.dropped.length > 0 && !clash(r.placed).length, `PO14 a crowded sheet: of 60 words ${r.placed.length} are written and ${r.dropped.length} left out, and no two written words touch`, clash(r.placed).join('; '));
    ok(JSON.stringify(r) === JSON.stringify(again), 'PO15 the same words give the same places every time');
    const g = PR.placeLabels(items, wide, { line: 1.25, gap: 3 }), tight = []; for (let i = 0; i < g.placed.length; i++) for (let j = i + 1; j < g.placed.length; j++) { const a = g.placed[i].box, b = g.placed[j].box; if (Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1) < 3 - 1e-9) tight.push(`${g.placed[i].key} ${g.placed[j].key}`); }
    ok(g.placed.length > 10 && !tight.length, 'PO16 with a gap asked for, written words are at least that far apart', tight.join('; ')); }

  /* ------------------------------------------------------------ the PDF: Demo A and Demo B */
  { // Helvetica's widths, to within a few hundredths of an em (written down here, not read from print.js): narrow, wide, capital, other
    const em = (c) => (/[ijl.,:;'|!ftI ()[\]/]/.test(c) ? 0.29 : /[mwMW%@]/.test(c) ? 0.86 : /[A-Z]/.test(c) ? 0.69 : 0.55), tw = (s, size) => [...s].reduce((a, c) => a + em(c), 0) * size;
    const box = (o) => { const w = tw(o.text, o.size); if (o.rotate) return { x0: o.at[0] - 0.4 * o.size, x1: o.at[0] + 0.5 * o.size, y0: o.at[1] - w / 2, y1: o.at[1] + w / 2 }; const x = o.align === 'middle' ? o.at[0] - w / 2 : o.at[0]; return { x0: x, x1: x + w, y0: o.at[1] - 0.75 * o.size, y1: o.at[1] + 0.22 * o.size }; };   // cap height above the baseline, descenders below
    for (const [i, name, file] of [[0, 'Demo A', 'demo-a-steps.txt'], [1, 'Demo B', 'demo-b-steps.txt']]) {
      const p = T.replay(M.parse(JSON.stringify(DEMOS[i].block.pattern)), T.parse(fs.readFileSync(path.join(REPO, 'tools/draper/demos', file), 'utf8'))).pattern, ids = Object.keys(p.pieces);
      for (const paper of ['a4', 'letter']) {
        const L = PR.layout(p, { paper }), words = PR.sheetOps(p, L).filter((o) => o.text != null && o.piece).map((o) => ({ key: `${o.piece}: ${o.text}`, box: box(o), o })), bad = clash(words);
        ok(words.length > ids.length * 3 && bad.length === 0, `PO20.${name}.${paper} on paper no word of a piece lies on another (${words.length} words)`, bad.join('; '));
        const said = (id, t) => words.some((w) => w.o.piece === id && w.o.text === t), lines = ids.reduce((n, id) => n + (p.pieces[id].lines || []).filter((l) => l.kind === 'lengthen').length, 0), matches = ids.reduce((n, id) => n + p.pieces[id].edges.reduce((k, e) => k + (e.notches || []).filter(M.isMatch).length, 0), 0);
        ok(ids.every((id) => said(id, M.pieceName(p, id)) && words.some((w) => w.o.piece === id && /^Cut \d/.test(w.o.text))) && words.filter((w) => w.o.text === 'lengthen or shorten here').length === lines && lines > 0 && words.filter((w) => /^\d+$/.test(w.o.text)).length === matches && ids.filter((id) => p.pieces[id].grain).every((id) => said(id, 'grain')), `PO21.${name}.${paper} and nothing is left out on paper: every name, every "cut" line, every match number, "grain" and every "lengthen or shorten here"`, `${lines} lines, ${matches} match numbers`);
        const cut = Object.fromEntries(L.placed.map((q) => [q.id, G.bounds(q.d.cut.map((k) => [k[0] + q.dx, k[1] + q.dy]))])), out = words.filter((w) => w.o.text === M.pieceName(p, w.o.piece)).filter((w) => { const c = cut[w.o.piece], x = (w.box.x0 + w.box.x1) / 2, y = (w.box.y0 + w.box.y1) / 2; return x < c.x0 || x > c.x1 || y < c.y0 || y > c.y1; });
        ok(out.length === 0, `PO22.${name}.${paper} every name is printed on its own piece`, out.map((w) => w.key).join('; '));
      }
    }
  }

  /* ------------------------------------------------------------ laying apart */
  { // a piece 10 by 20 and its other half at the same place, moved to the right with a gap of 2: its left edge goes from 0 to 12
    const A = { x0: 0, y0: 0, x1: 10, y1: 20 }, B = { ...A };
    ok(near(O.layApart([A], B, [1, 0], 2), 12) && near(O.layApart([A], B, [-1, 0], 2), 12) && near(O.layApart([A], B, [0, 1], 2), 22) && O.LAY_GAP === 2, 'PO30 a piece on top of another moves until the gap is clear: 12 across, 22 down');
    // a third piece from 13 to 20 is in the way: on to 22
    ok(near(O.layApart([A, { x0: 13, y0: 5, x1: 20, y1: 9 }], B, [1, 0], 2), 22), 'PO31 a third piece in the way is passed: on until that one is clear too');
    ok(near(O.layApart([A, { x0: 13, y0: 30, x1: 20, y1: 40 }], B, [1, 0], 2), 12) && near(O.layApart([A, { x0: 13, y0: 22.5, x1: 20, y1: 40 }], B, [1, 0], 2), 12), 'PO32 a third piece that is not in the way changes nothing');
    // slanted, direction (0.6, 0.8): clear across after 12 / 0.6 = 20, clear down after 22 / 0.8 = 27.5; the sooner counts
    ok(near(O.layApart([A], B, [0.6, 0.8], 2), 20) && near(O.layApart([A], B, [0.8, 0.6], 2), 15), 'PO33 on a slant the piece stops as soon as it is clear across or up and down');
    ok(O.layApart([{ x0: 30, y0: 0, x1: 40, y1: 20 }], B, [1, 0], 2) === 0 && near(O.layApart([A], B, [1, 0], 0.5), 10.5) && near(O.layApart([{ x0: 0, y0: 0, x1: 10.04, y1: 20 }], B, [1, 0], 2), 12.1), 'PO34 a piece already clear does not move; the distance is rounded up to a millimetre');
  }
  const empty = () => M.emptyPattern('test'), run = (p, t) => T.replay(p, T.parse(t)), boxOf = (p, id) => { const pc = p.pieces[id], at = pc.place || [0, 0], b = G.bounds(O.cutLine(pc, 0.02)); return { x0: b.x0 + at[0], y0: b.y0 + at[1], x1: b.x1 + at[0], y1: b.y1 + at[1] }; };
  const gapOf = (a, b) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1), nearest = (p) => { const ids = Object.keys(p.pieces); let best = { d: Infinity }; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const d = gapOf(boxOf(p, ids[i]), boxOf(p, ids[j])); if (d < best.d) best = { d, a: ids[i], b: ids[j] }; } return best; };
  { // two rectangles side by side, sewn along one side; the first is cut down its middle
    const r0 = run(empty(), 'rect piece=a width=20 height=30\nrect piece=b width=10 height=30\npair a=a/right b=b/left id=side'), p0 = r0.pattern, before = W.walkAll(p0).find((w) => w.id === 'side');
    const r = run(p0, 'split piece=a line=10,-1/10,31 seam=mid names=a,a2'), p = r.pattern, w = W.walkAll(p), mid = w.find((k) => k.id === 'mid'), side = w.find((k) => k.id === 'side');
    ok(r0.log.every((l) => l.ok) && r.log[0].ok && Object.keys(p.pieces).sort().join() === 'a,a2,b', 'PO40 a rectangle 20 by 30 beside another, cut down its middle, gives two parts', JSON.stringify(r.log[0]));
    const A = p.pieces.a, A2 = p.pieces.a2, corners = (pc) => Object.values(pc.points).map((q) => q.map((v) => M.round(v, 6)).join()).sort().join(' ');
    ok(near(M.pieceArea(A), 300, 1e-6) && near(M.pieceArea(A2), 300, 1e-6) && [corners(A), corners(A2)].sort().join(' | ') === ['0,0 0,30 10,0 10,30', '10,0 10,30 20,0 20,30'].sort().join(' | '), 'PO41 each part is 10 by 30 and its corners are where the whole had them: laying apart moves no point', `${corners(A)} | ${corners(A2)}`);
    ok(mid && mid.ok && near(mid.lengthA, 30, 1e-6) && near(mid.lengthB, 30, 1e-6) && side && side.ok && near(side.lengthA, before.lengthA, 1e-9) && near(side.lengthB, 30, 1e-6) && w.every((k) => k.ok), 'PO42 the new seam is 30 on both sides and the seam that was there keeps its length');
    const moved = A.place.join() === p0.pieces.a.place.join() ? 'a2' : 'a', stay = moved === 'a' ? 'a2' : 'a', n = nearest(p), bm = boxOf(p, moved), others = ['b', stay].map((k) => gapOf(bm, boxOf(p, k)));
    ok(p.pieces[stay].place.join() === p0.pieces.a.place.join() && p.pieces.b.place.join() === p0.pieces.b.place.join() && p.pieces[moved].place[1] === p0.pieces.a.place[1], 'PO43 one part stays where the piece was, the other moves square to the cut (across, not up or down), and the neighbour does not move', JSON.stringify([A.place, A2.place]));
    ok(n.d >= 1 - 1e-6 && others.every((d) => d >= 2 - 1e-6) && Math.min(...others) <= 2.1 + 1e-6, `PO44 the moved part is 2 cm clear of the part that stayed and of the neighbour, and no further than it must be (${others.map((d) => d.toFixed(2)).join(' and ')} cm)`, JSON.stringify(n));
    /* the neighbour b was in the way (the old code moved the part 3 cm, onto its other half) */
    ok(near(Math.abs(p.pieces[moved].place[0] - p0.pieces.a.place[0]), 5, 1e-9) && near(gapOf(bm, boxOf(p, stay)), 2, 1e-6), 'PO45 the cut is opened by the two allowances and the gap: 1.5 + 1.5 + 2 = 5 cm', `${p.pieces[moved].place}`);
    /* three in a row, the middle one cut: whichever way its part moves, a neighbour is 1 cm off and in the way, and is passed */
    const t0 = run(empty(), 'rect piece=a width=20 height=30\nrect piece=b width=20 height=30\nrect piece=c width=20 height=30').pattern, t = run(t0, 'split piece=b line=10,-1/10,31 seam=mid names=b,b2'), tp = t.pattern, went = tp.pieces.b.place.join() === t0.pieces.b.place.join() ? 'b2' : 'b', far = Math.abs(tp.pieces[went].place[0] - t0.pieces.b.place[0]), nn = nearest(tp);
    ok(t.log[0].ok && near(gapOf(boxOf(t0, 'a'), boxOf(t0, 'b')), 1, 1e-6) && far > 20 && nn.d >= 1 - 1e-6 && ['a', 'c', went === 'b' ? 'b2' : 'b'].every((k) => gapOf(boxOf(tp, went), boxOf(tp, k)) >= 2 - 1e-6) && ['a', 'c'].every((k) => tp.pieces[k].place.join() === t0.pieces[k].place.join()), `PO45b with a neighbour in the way the part goes on past it (${far.toFixed(1)} cm) and lies on nothing`, JSON.stringify([tp.pieces.b.place, tp.pieces.b2.place, nn]));
    /* grain and markings: the same as the whole's where they lie on the part */
    ok(!!A.grain && !!A2.grain && [A, A2].every((pc) => near(Math.abs(pc.grain[1][1] - pc.grain[0][1]) > 0 ? pc.grain[0][0] - pc.grain[1][0] : 1, 0, 1e-9) === near(p0.pieces.a.grain[0][0] - p0.pieces.a.grain[1][0], 0, 1e-9)), 'PO46 both parts keep the grain of the whole'); }
  { // the bodice: a princess cut from the armhole into the waist dart, as the style line does it
    const p0 = M.parse(JSON.stringify(DEMOS[0].block.pattern)), r = run(p0, 'split piece=front from=armhole@9 to=dart:waist_dart seam=princess'), p = r.pattern, fresh = Object.keys(p.pieces).filter((k) => !(k in p0.pieces) || k === 'front');
    const same = fresh.every((id) => Object.entries(p.pieces[id].points).every(([k, q]) => !p0.pieces.front.points[k] || G.dist(q, p0.pieces.front.points[k]) < 1e-9)), w = W.walkAll(p), pr = w.find((k) => k.id === 'princess');
    ok(r.log[0].ok && fresh.length === 2 && same && pr.ok && near(pr.lengthA, pr.lengthB, 1e-9) && w.every((k) => k.ok) && near(fresh.reduce((s, id) => s + M.pieceArea(p.pieces[id]), 0) + Math.abs(G.polyArea([M.dartInfo(p0.pieces.front, p0.pieces.front.darts[0]).from, M.dartInfo(p0.pieces.front, p0.pieces.front.darts[0]).apex, M.dartInfo(p0.pieces.front, p0.pieces.front.darts[0]).to])), M.pieceArea(p0.pieces.front), 1e-3), 'PO47 a princess cut on the bodice: every point where the front had it, both sides of the new seam one length, every seam still matching, no cloth lost');
    const n = nearest(p); ok(n.d >= 2 - 1e-6 && Object.keys(p0.pieces).filter((k) => k !== 'front').every((k) => p.pieces[k].place.join() === p0.pieces[k].place.join()) && fresh.some((k) => p.pieces[k].place.join() === p0.pieces.front.place.join()), `PO48 its two parts and the back lie at least 2 cm apart (nearest two: ${n.a} and ${n.b}, ${n.d.toFixed(2)} cm); the back did not move`, JSON.stringify(n)); }
  { // pieces made beside the others: copies, facings, a lining, the sleeve of Demo B with its wide hem allowance
    for (const [i, name, file, more] of [[0, 'Demo A', 'demo-a-steps.txt', '\nlining piece=front\ninterfacing piece=cuff'], [1, 'Demo B', 'demo-b-steps.txt', '\ncopy-piece piece=sleeve as=sleeve_2\nrect piece=band width=60 height=6']]) {
      const r = run(M.parse(JSON.stringify(DEMOS[i].block.pattern)), fs.readFileSync(path.join(REPO, 'tools/draper/demos', file), 'utf8') + more), n = nearest(r.pattern);
      ok(r.log.every((l) => l.ok) && n.d >= 1 - 0.051, `PO49.${name} drafted, with a ${more.trim().split('\n').map((l) => l.split(' ')[0]).join(' and a ')} added: no piece lies on another (nearest two: ${n.a} and ${n.b}, ${n.d.toFixed(2)} cm)`, JSON.stringify([n, r.log.filter((l) => !l.ok).map((l) => l.error)]));
    }
  }
  { // a lengthen/shorten line after a cut: each part keeps the stretch that lies on it, ends on its own outline
    const p0 = M.parse(JSON.stringify(DEMOS[0].block.pattern)), l0 = p0.pieces.front.lines.find((l) => l.kind === 'lengthen'), len = (l) => G.dist(l.a, l.b);
    const r = run(p0, 'split piece=front line=15,-5/15,60 seam=cut names=front,front_side'), p = r.pattern, parts = ['front', 'front_side'].map((k) => p.pieces[k]), ls = parts.map((pc) => (pc.lines || []).find((l) => l.kind === 'lengthen'));
    const onEdge = (pc, q) => Math.min(...(() => { const o = M.outlinePoly(pc, 0.01); return o.map((a, i) => { const b = o[(i + 1) % o.length], d = G.sub(b, a), t = Math.max(0, Math.min(1, G.dot(G.sub(q, a), d) / (G.dot(d, d) || 1))); return G.dist(q, G.lerp(a, b, t)); }); })());
    // the line was at y = 33 from x = 0 to 23.94; the cut is at x = 15 (clear of the waist dart): 15 cm of it on one part and 8.94 on the other
    ok(r.log[0].ok && ls.every(Boolean) && near(len(l0), 23.9359, 1e-3) && near(Math.max(...ls.map(len)), 15, 0.01) && near(Math.min(...ls.map(len)), 8.9359, 0.01), 'PO50 a cut across a lengthen/shorten line: both parts carry it, 15 and 8.94 cm of its 23.94', JSON.stringify(ls));
    ok(ls.every((l, i) => l && onEdge(parts[i], l.a) < 0.01 && onEdge(parts[i], l.b) < 0.01 && near(l.a[1], 33, 1e-6) && near(l.b[1], 33, 1e-6)), 'PO51 each part\'s line ends on that part\'s own outline, where the whole had it (y = 33)', JSON.stringify(ls.map((l, i) => l && [onEdge(parts[i], l.a), onEdge(parts[i], l.b)])));
    const sq = [[0, 0], [10, 0], [10, 10], [0, 10]], w = O.lineWithin(sq, { id: 'x', kind: 'lengthen', a: [-5, 4], b: [20, 4] }), out = O.lineWithin(sq, { id: 'x', kind: 'lengthen', a: [12, 4], b: [20, 4] }), tip = O.lineWithin(sq, { id: 'x', kind: 'lengthen', a: [9.9, 4], b: [20, 4] });
    ok(w && w.a.join() === '0,4' && w.b.join() === '10,4' && out === null && tip === null, 'PO52 lineWithin: a line across a 10 cm square is cut to 0..10; one outside it, or with 1 mm inside, is dropped', JSON.stringify([w, out, tip])); }
  { // a piece that grows onto its neighbour is moved clear (keepApart, run after every step); pieces that already overlapped are left
    const t0 = run(empty(), 'rect piece=a width=20 height=30\nrect piece=b width=20 height=30\nrect piece=c width=20 height=30').pattern, g0 = gapOf(boxOf(t0, 'a'), boxOf(t0, 'b'));
    // a is spread by 12 cm across: without the move its box would run 11 cm into b's (the gap was 1)
    const r = run(t0, 'slash-spread piece=a line=10,-1/10,31 amount=12'), p = r.pattern, n = nearest(p), wide = boxOf(p, 'a');
    ok(r.log[0].ok && near(g0, 1, 1e-6) && near(wide.x1 - wide.x0, 20 + 12 + 3, 0.02) && n.d >= 1 - 1e-6 && ['b', 'c'].every((k) => p.pieces[k].place.join() === t0.pieces[k].place.join()) && r.log[0].notes.some((x) => /moved .* to lie clear/.test(x)), `PO53 a piece spread 12 cm toward its neighbour is moved clear, the neighbours stay, and the step says so (nearest two now ${n.d.toFixed(2)} cm apart)`, JSON.stringify([n, r.log[0].notes]));
    ok(near(Math.abs(p.pieces.a.place[0] - t0.pieces.a.place[0]) + Math.abs(p.pieces.a.place[1] - t0.pieces.a.place[1]), 12, 0.11), 'PO54 it moves the least it can: 12 cm, back the way it grew', JSON.stringify(p.pieces.a.place));
    const still = run(t0, 'slash-spread piece=c line=10,-1/10,31 amount=12'); ok(still.log[0].ok && ['a', 'b', 'c'].every((k) => still.pattern.pieces[k].place.join() === t0.pieces[k].place.join()) && !still.log[0].notes.some((x) => /lie clear/.test(x)), 'PO55 a piece that grows into free room is not moved');
    const over = M.clone(t0); over.pieces.b.place = [over.pieces.a.place[0] + 5, over.pieces.a.place[1]]; const kept = run(over, 'slash-spread piece=a line=10,-1/10,31 amount=2');
    ok(kept.log[0].ok && kept.pattern.pieces.a.place.join() === over.pieces.a.place.join() && kept.pattern.pieces.b.place.join() === over.pieces.b.place.join(), 'PO56 two pieces that lay on each other before the step are left as they were'); }
  { // a traced piece is laid clear of a neighbour with a wide allowance
    const base = run(empty(), 'rect piece=a width=20 height=30\nallowance piece=a width=6').pattern, r = run(base, 'traced-piece piece=t points=0,0/12,0/12,18/0,18 sa=1'), n = nearest(r.pattern);
    ok(r.log[0].ok && n.d >= 1 - 1e-6 && r.pattern.pieces.a.place.join() === base.pieces.a.place.join(), `PO57 a traced piece beside one with a 6 cm allowance: the cutting lines are ${n.d.toFixed(2)} cm apart, not overlapping`, JSON.stringify([n, r.log[0].error])); }

}
