/* L: the layout (draper/nest.js). Expected values are worked out by hand from the sizes given; overlap, gap and grain are tested
   here on the placed outlines with this file's own geometry, not with the raster the nest used. */
export default async function ({ ok, near, throws, load, fixture }) {
  const [M, T, G, N, O] = await Promise.all(['model.js', 'steps.js', 'geom.js', 'nest.js', 'ops.js'].map(load)), DEMOS = (await load('examples/demos.js')).default;
  const base = () => M.parse(JSON.stringify(DEMOS[0].block.pattern)), run = (p, t) => T.replay(p, T.parse(t)).pattern;
  const only = (p, ids) => { const q = M.clone(p); for (const k of Object.keys(q.pieces)) if (!ids.includes(k)) delete q.pieces[k]; q.seams = []; q.finishes = []; return q; };
  const rects = (t) => only(run(base(), t), t.split('\n').map((l) => /piece=(\w+)/.exec(l)[1]));
  /* this file's own tests of a layout */
  const segDist = (a, b, c, d) => { if (G.segsCross(a, b, c, d)) return 0; const pd = (p, u, v) => { const w = G.sub(v, u), L = G.dot(w, w) || 1, t = Math.max(0, Math.min(1, G.dot(G.sub(p, u), w) / L)); return G.dist(p, G.add(u, G.mul(w, t))); }; return Math.min(pd(a, c, d), pd(b, c, d), pd(c, a, b), pd(d, a, b)); };
  const apart = (A, B) => { const a = G.bounds(A), b = G.bounds(B); let d = Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1); if (d > 2) return d; if (G.inPoly(A, B[0]) || G.inPoly(B, A[0])) return 0; d = Infinity; for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) d = Math.min(d, segDist(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])); return d; };
  const turnOf = (pc) => { const g = G.sub(pc.grain[1], pc.grain[0]); let a = 90 - (Math.atan2(g[1], g[0]) * 180) / Math.PI; while (a > 90) a -= 180; while (a <= -90) a += 180; return a; };
  const mv = (q, deg, flip) => { const a = (deg * Math.PI) / 180, X = q[0] * Math.cos(a) - q[1] * Math.sin(a), Y = q[0] * Math.sin(a) + q[1] * Math.cos(a); return [flip ? -X : X, Y]; };
  /* every placed piece: inside the cloth, the gap kept, its outline what its transform says, its grain along the length */
  function sound(p, r, st, cross = false) {
    const bad = [], gap = st.gap_cm ?? 0.5, sel = st.selvedge_cm ?? 1, x1 = r.layout === 'folded' ? st.width_cm / 2 : st.width_cm - sel;
    r.placed.forEach((a, i) => {
      const pc = p.pieces[a.piece], src = a.whole ? N.unfolded(pc) : O.cutLine(pc, 0.02), want = src.map((q) => { const m = mv(q, turnOf(pc) + a.rot, a.flip); return [m[0] + a.x, m[1] + a.y]; });
      if (want.length !== a.outline.length || want.some((q, k) => G.dist(q, a.outline[k]) > (pc.fold && !a.whole ? 0.1 : 2e-3))) bad.push(`${a.piece}: outline is not its transform`);
      if (a.outline.some((q) => q[0] < sel - 1e-6 || q[0] > x1 + 1e-6 || q[1] < -1e-6)) bad.push(`${a.piece}: off the cloth`);
      const g = mv(G.sub(pc.grain[1], pc.grain[0]), turnOf(pc) + a.rot, a.flip), across = Math.abs(g[0]) > 1e-6 * G.len(g);
      if (across && !(cross && a.rot % 180 && Math.abs(g[1]) < 1e-6 * G.len(g))) bad.push(`${a.piece}: grain off the length`);
      if (a.rot % 180 && !cross) bad.push(`${a.piece}: crosswise`); if (st.nap && a.rot !== 0) bad.push(`${a.piece}: turned on a napped cloth`);
      if (a.on_fold && Math.abs(Math.max(...a.outline.map((q) => q[0])) - st.width_cm / 2) > 1e-3) bad.push(`${a.piece}: not on the fold`);
      for (let j = i + 1; j < r.placed.length; j++) { const d = apart(a.outline, r.placed[j].outline); if (d < gap - 1e-6) bad.push(`${a.piece} and ${r.placed[j].piece}: ${d.toFixed(3)} cm apart`); }
    });
    return bad;
  }
  const count = (r, id) => r.placed.filter((k) => k.piece === id).reduce((a, k) => a + (r.layout === 'folded' ? 2 : 1), 0);

  /* rectangles whose best layout is known */
  { const p = rects('rect piece=r width=30 height=50 cut=4 sa=0'), st = { width_cm: 140, length_cm: 100, folded: 'open', selvedge_cm: 1, gap_cm: 0.5 }, r = N.nestRole(p, 'main', st);
    ok(r.ok && near(r.used_cm, 50, 1e-6) && r.placed.length === 4 && !sound(p, r, st).length, 'L1 four 30 x 50 pieces in 140 wide, open: side by side, 50 cm of length', `${r.used_cm} ${sound(p, r, st)}`);
    const f = N.nestRole(p, 'main', { ...st, folded: 'lengthwise' }); ok(f.ok && near(f.used_cm, 50, 1e-6) && f.placed.length === 2 && f.placed.every((k) => k.layers === 2) && f.layout === 'folded' && f.fold_x === 70, 'L2 folded lengthwise: two shapes through two layers, side by side in the 70 cm, 50 cm of length', `${f.used_cm}`);
    /* with the gap at 2 cm the second row starts 2 cm below the first: 102 cm by hand. (At 0.5 cm the raster's own cell would give the same answer with no gap kept at all.) */
    const n2 = N.nestRole(p, 'main', { ...st, width_cm: 100, gap_cm: 2 });
    const n = N.nestRole(p, 'main', { ...st, width_cm: 100 }); ok(n2.used_cm >= 102 && n2.used_cm <= 102.5 && n.used_cm >= 100.5 && n.used_cm <= 101 && !n.ok && near(n.overflow.over_cm, n.used_cm - 100, 1e-6) && n.overflow.pieces.join() === 'r', 'L3 in 100 wide only three go side by side: the fourth starts a second row after the gap: 100.5 cm by hand, and the nest is within one cell of it', `${n.used_cm}`);
    ok(near(r.efficiency, (4 * 30 * 50) / (140 * 50), 1e-3), 'L4 efficiency is the area cut over the area of cloth used'); }
  { const p = rects('rect piece=a width=60 height=20 cut=1 sa=0\nrect piece=b width=20 height=60 cut=1 sa=0'), st = { width_cm: 82, length_cm: 100, folded: 'open' };
    const r = N.nestRole(p, 'main', st), c = N.nestRole(p, 'main', { ...st, crosswise_ok: true });
    ok(r.used_cm >= 80.5 && r.used_cm <= 81 && r.placed.every((k) => k.rot % 180 === 0) && !sound(p, r, st).length, 'L5 crosswise not allowed: a 60 x 20 and a 20 x 60 in 80 usable stack to 80.5 cm (within a cell), nothing turned', `${r.used_cm}`);
    ok(c.used_cm >= 40.5 && c.used_cm <= 41 && c.placed.find((k) => k.piece === 'b').rot % 180 === 90 && c.placed.find((k) => k.piece === 'a').rot % 180 === 0 && !sound(p, c, st, true).length, 'L6 allowed: the long one is turned across and the two lie one above the other in 40.5 cm (within a cell)', `${c.used_cm}`);
    const n = N.nestRole(p, 'main', { ...st, crosswise_ok: true, nap: true }); ok(n.placed.every((k) => k.rot === 0) && n.used_cm >= 80.5 && n.used_cm <= 81, 'L7 a napped cloth: nothing is turned, across or upside down'); }
  /* fold, mirror, nap, on the bodice */
  { const p = base(), st = { width_cm: 140, length_cm: 200, folded: 'lengthwise' }, r = N.nestRole(p, 'main', st), fr = r.placed.find((k) => k.piece === 'front');
    ok(r.ok && fr.on_fold && near(Math.max(...fr.outline.map((q) => q[0])), 70, 1e-3) && !sound(p, r, st).length && count(r, 'back') === 2 && r.placed.filter((k) => k.piece === 'back').length === 1, 'L8 folded: the front has its fold edge on the fold of the cloth, and the back pair is one shape through both layers', sound(p, r, st).join('; '));
    const fe = M.edgeOf(p.pieces.front, 'centre_front'), a = p.pieces.front.points[fe.from], b = p.pieces.front.points[fe.to], on = (q) => { const m = mv(q, turnOf(p.pieces.front) + fr.rot, fr.flip); return m[0] + fr.x; };
    ok(near(on(a), 70, 1e-3) && near(on(b), 70, 1e-3), 'L9 and it is the centre front itself that lies there');
    const so = { ...st, folded: 'open' }, o = N.nestRole(p, 'main', so), backs = o.placed.filter((k) => k.piece === 'back'), whole = o.placed.find((k) => k.piece === 'front');
    ok(o.ok && backs.length === 2 && backs.filter((k) => k.flip).length === 1 && !sound(p, o, so).length, 'L10 open: a mirrored pair is one face up and one turned over', sound(p, o, so).join('; '));
    const two = backs.length === 2, A = two ? Math.abs(G.polyArea(backs[0].outline)) : NaN, B = two ? Math.abs(G.polyArea(backs[1].outline)) : NaN, flipSign = two ? G.polyArea(backs[0].outline) * G.polyArea(backs[1].outline) : NaN;
    ok(two && near(A, B, 0.05) && flipSign < 0, 'L11 the two are mirror images: one area, opposite ways round');
    const half = Math.abs(G.polyArea(O.cutLine(p.pieces.front, 0.02))), u = N.unfolded(p.pieces.front), bx = G.bounds(u), cf = a[0];
    ok(whole.whole && near(Math.abs(G.polyArea(u)), 2 * half, 0.2) && near(bx.x0 + bx.x1, 2 * cf, 1e-6) && !G.selfCrossings(u).length, 'L12 a piece on the fold is opened out for open cloth: twice the area, the same either side of its fold line');
    const sn = { ...st, folded: 'auto', nap: true }, nn = N.nestRole(p, 'main', sn);
    ok(nn.placed.every((k) => k.rot === 0) && !sound(p, nn, sn).length , 'L13 nap: every piece the same way up');
    ok(throws(() => N.nestRole(p, 'main', { length_cm: 100 }), /width/) && N.nest(p, {}).ok === false && N.nest(p, {}).roles.main === null, 'L14 a cloth with no width is not laid, and it says so');
    const t = N.nestRole(p, 'main', { width_cm: 40 }); ok(!t.ok && t.overflow.too_wide.includes('front') && /cm across/.test(t.notes.join(' ')), 'L15 a piece wider than the cloth is named, with both widths', t.notes.join(' ')); }
  /* Demo A */
  { const p = run(base(), fixture('demos/demo-a-steps.txt')), stock = { main: { width_cm: 140, length_cm: 230 }, overlay: { width_cm: 140, length_cm: 230 }, other: { width_cm: 140, length_cm: 230 } }, all = N.nest(p, stock), r = all.roles.main;
    const want = (role) => Object.entries(p.pieces).filter(([, pc]) => N.roleOf(pc) === role).every(([id, pc]) => count(all.roles[role], id) >= (pc.cut || 1) * (all.roles[role].layout === 'open' ? 1 : (pc.fold ? 2 : 1)));
    ok(r.ok && r.used_cm <= 230 && !sound(p, r, stock.main).length && want('main'), `L20 Demo A: the main cloth lays out in 2.30 m x 140 cm (${r.used_cm} cm used, ${r.layout}, ${Math.round(r.efficiency * 100)} % of the cloth)`, `${r.used_cm} ${sound(p, r, stock.main).join('; ')}`);
    ok(r.used_cm <= 88, 'L21 and in no more than a row-by-row hand layout of these pieces (bodice row 47, two peplum rows of 20, the gaps: 88 cm)', `${r.used_cm}`);
    ok(['overlay', 'other'].every((k) => all.roles[k].ok && !sound(p, all.roles[k], stock[k]).length && want(k)) && all.ok, `L22 its lace (${all.roles.overlay.used_cm} cm) and its sleeve cloth (${all.roles.other.used_cm} cm), each taken as 140 wide`);
    ok(all.ms < 300, `L23 all three cloths in ${all.ms.toFixed(0)} ms`, `${all.ms}`);
    for (const [name, st] of [['folded', { width_cm: 140, length_cm: 230, folded: 'lengthwise' }], ['napped', { width_cm: 110, length_cm: 230, nap: true }], ['crosswise', { width_cm: 90, length_cm: 230, crosswise_ok: true }]]) { const k = N.nestRole(p, 'main', st), bad = sound(p, k, st, !!st.crosswise_ok); ok(k.ok && !bad.length, `L24.${name} Demo A ${name}: ${k.used_cm} cm, nothing overlaps or leaves the cloth`, bad.join('; ')); }
    /* too narrow: 60 cm wide. The peplum front opened out is 70 cm, and folded the cloth is 29. */
    const st = { width_cm: 60, length_cm: 200 }, o = N.nestRole(p, 'main', st), s = N.suggest(p, st, o), by = Object.fromEntries(s.map((k) => [k.id, k]));
    ok(!o.ok && o.overflow.too_wide.join() === 'peplum_front' && /^! Too narrow/.test(N.say(o)), 'L25 Demo A in 60 cm wide does not go on: the peplum front is named', N.say(o));
    const cw = by.crosswise, again = cw && N.nestRole(p, 'main', { ...st, ...cw.set });
    ok(cw && cw.fits && again.ok && !sound(p, again, st, true).length && /hangs differently/.test(cw.text), `L26 a fix that works: cut across the cloth; laid again it fits (${again && again.used_cm} cm)`, JSON.stringify(s.map((k) => [k.id, k.fits])));
    /* the sleeve is cut from another cloth, so the main cloth's fixes cannot show a sleeve seam at all: that cloth is asked too, 45 cm wide, where the sleeve is the piece that does not go on.
       And the order is asked on the short cloth (90 x 80) as well, where the one fix that fits, buying more, is worked out last */
    const narrow = { width_cm: 45, length_cm: 300 }, oSl = N.nestRole(p, 'other', narrow), sSl = N.suggest(p, narrow, oSl), short = { width_cm: 90, length_cm: 80 }, sSh = N.suggest(p, short, N.nestRole(p, 'main', short));
    ok(by['seam:peplum_front'] && by['seam:peplum_front'].fits && !s.some((k) => /sleeve/.test(k.id)) && oSl.overflow && oSl.overflow.too_wide.join() === 'sleeve' && !sSl.some((k) => /^seam:/.test(k.id)) && s.every((k, i) => i === 0 || s[i - 1].fits || !k.fits)
      && sSh.length >= 2 && sSh[0].id === 'buy' && sSh.some((k) => !k.fits) && sSh.every((k, i) => i === 0 || sSh[i - 1].fits || !k.fits), 'L27 and a centre seam in the peplum front; no seam is offered in a sleeve; the fixes that fit come first');
    /* too short: 90 wide, 80 long */
    const st2 = { width_cm: 90, length_cm: 80 }, o2 = N.nestRole(p, 'main', st2), s2 = N.suggest(p, st2, o2), buy = s2.find((k) => k.id === 'buy'), g = s2.find((k) => k.id === 'gather');
    ok(!o2.ok && near(o2.overflow.over_cm, o2.used_cm - 80, 1e-6) && buy && buy.fits && N.nestRole(p, 'main', { ...st2, length_cm: 80 + buy.buy_cm }).ok && buy.buy_cm - o2.overflow.over_cm < 10, `L28 too short by ${o2.overflow.over_cm} cm: buying ${buy && buy.buy_cm} cm more fits, laid again`);
    ok(g && g.taste && g.saves_cm > 0 && !g.steps && s2.every((k) => k.id === 'buy' || k.saves_cm >= 1), 'L29 gathering less is offered as a taste call with what it saves; nothing is offered that saves nothing', JSON.stringify(s2.map((k) => [k.id, k.saves_cm])));
    const withSteps = [...s, ...s2, ...N.suggest(p, { width_cm: 90, length_cm: 80 }, N.nestRole(p, 'overlay', { width_cm: 90, length_cm: 80 }))].filter((k) => k.steps);
    ok(withSteps.length && withSteps.every((k) => T.replay(p, k.steps).log.every((l) => l.ok)), 'L30 a fix that comes with steps: the steps can be done on the pattern', String(withSteps.length));
    ok(N.suggest(p, stock.main, r).length === 0, 'L31 nothing is suggested for a cloth that fits'); }
  /* a larger job, for time */
  { let t = ''; for (let i = 0; i < 15; i++) t += `rect piece=q${i} width=${18 + ((i * 7) % 23)} height=${25 + ((i * 11) % 40)} cut=2 sa=1\n`; const p = rects(t.trim()), st = { width_cm: 150, length_cm: 600 }, r = N.nestRole(p, 'main', st);
    ok(r.ok && r.ms < 1000 && !sound(p, r, st).length, `L32 fifteen pieces cut twice: ${r.used_cm} cm in ${r.ms.toFixed(0)} ms`, `${r.ms}`); }
}
