/* A: the operations that make pieces (draper/make.js), and Demo A drafted with them. Expected values are worked out from the
   sizes given, never read from the function under test. */
export default async function ({ ok, near, throws, load, fixture }) {
  const [M, T, W, G, K, Pr] = await Promise.all(['model.js', 'steps.js', 'walk.js', 'geom.js', 'make.js', 'print.js'].map(load)), DEMOS = (await load('examples/demos.js')).default;
  const base = () => M.parse(JSON.stringify(DEMOS[0].block.pattern)), run = (p, t) => T.replay(p, T.parse(t)), len = (p, pc, e) => M.edgeLength(p.pieces[pc], M.edgeOf(p.pieces[pc], e));
  const clean = (p) => M.validate(p).errors.length === 0 && M.validate(p).warnings.length === 0;

  { const r = run(base(), 'rect piece=band width=30 height=8 fold=left cut=2'), b = r.pattern.pieces.band;
    ok(r.log[0].ok && near(M.pieceArea(b), 240) && b.fold === 'left' && b.cut === 2 && M.allowanceOf(b, M.edgeOf(b, 'left')) === 0 && clean(r.pattern), 'A1 a rectangle: 30 by 8, its left edge on the fold with no allowance');
    ok(/60\.0 by 8\.0/.test(r.log[0].notes.join(' ')), 'A2 and it says what it is opened out'); }
  { const r = run(base(), 'flounce piece=fl inner=70 depth=16 fold=yes'), f = r.pattern.pieces.fl, ri = 70 / (2 * Math.PI);
    ok(r.log[0].ok && near(len(r.pattern, 'fl', 'inner'), 35, 0.02) && near(len(r.pattern, 'fl', 'outer'), Math.PI * (ri + 16), 0.03) && near(len(r.pattern, 'fl', 'end_a'), 16, 1e-3), 'A3 a full-circle flounce on the fold: half the inner edge, the outer edge on radius + depth', `${len(r.pattern, 'fl', 'inner')}`);
    ok(M.foldEdges(f).join() === 'end_a,end_b' && near(M.pieceArea(f), (Math.PI * ((ri + 16) ** 2 - ri ** 2)) / 2, 0.3) && clean(r.pattern), 'A4 both ends lie on the fold, and its area is half the ring');
    const h = run(base(), 'flounce piece=fl inner=40 depth=10 sweep=180'); ok(near(len(h.pattern, 'fl', 'inner'), 40, 0.02) && !h.pattern.pieces.fl.fold && near(M.pieceArea(h.pattern.pieces.fl), (Math.PI * ((40 / Math.PI + 10) ** 2 - (40 / Math.PI) ** 2)) / 2, 0.3), 'A5 a half circle from its inner length and depth');
    ok(!run(base(), 'flounce piece=fl inner=70 depth=16').log[0].ok, 'A6 a full circle without a fold is refused, with what to do instead'); }
  { let said = ''; try { T.parse('cuff piece=c length=22 depth=5'); } catch (e) { said = e.message; } ok(/needs blank/.test(said), 'A7 a cuff that does not say face or folded is refused', said);
    const a = run(base(), 'cuff piece=c length=22 depth=5 blank=folded overlap=2').pattern.pieces.c, b = run(base(), 'cuff piece=c length=22 depth=5 blank=face').pattern.pieces.c;
    ok(a.blank === 'folded' && near(M.pieceArea(a), 24 * 10) && a.lines[0].kind === 'fold' && near(a.lines[0].a[1], 5) && near(M.edgeLength(a, M.edgeOf(a, 'top')), 22), 'A8 a folded blank is twice the depth with its fold line, and the lap is beside the edge that is sewn on');
    ok(b.blank === 'face' && near(M.pieceArea(b), 22 * 5) && !b.lines && b.cut === 4, 'A9 a face is the depth alone, cut four');
    const d = Pr.pieceDrawing({ ...base(), pieces: { c: a } }, 'c'); ok(d.lines.some((l) => l.kind === 'fold') && d.texts.some((t) => /Folded blank/.test(t.text)) && d.texts.some((t) => t.text === 'fold line'), 'A10 the print says it is a folded blank and draws the fold line'); }
  { const r = run(base(), 'sleeve piece=s front=front/armhole back=back/armhole length=57 wrist=30 ease=2.5'), p = r.pattern, arm = len(p, 'front', 'armhole') + len(p, 'back', 'armhole'), cap = len(p, 's', 'cap_front') + len(p, 's', 'cap_back'), s = M.seamOf(p, 's_cap'), w = W.walkSeam(p, s);
    ok(r.log[0].ok && near(cap - arm, 2.5, 0.02) && s.ease === 2.5 && w.ok && w.notches.length === 3 && w.notches.every((n) => n.ok), 'A11 a sleeve: the cap is the armholes plus the ease, the ease is on the seam, three match points in line', `${cap - arm}`);
    ok(near(len(p, 's', 'underarm_front'), len(p, 's', 'underarm_back'), 0.01) && near(len(p, 's', 'wrist'), 30, 1e-3) && W.walkSeam(p, M.seamOf(p, 's_underarm')).ok, 'A12 its underarm seams are one length and its wrist is what was asked');
    ok(p.pieces.s.lines.some((l) => l.kind === 'lengthen') && p.pieces.s.cut === 2 && p.pieces.s.mirror && !p.finishes.some((f) => f.id === 'armhole') && clean(p), 'A13 it has a lengthen/shorten line, is cut as a pair, and takes the place of the armhole finish');
    const crown = p.pieces.s.points.crown, ua = p.pieces.s.points.front_underarm; ok(near(ua[1] - crown[1], arm / 3, 0.01), 'A14 the cap height is a third of the armhole when none is given');
    ok(!run(base(), 'sleeve piece=s front=front/armhole back=back/armhole length=57 wrist=30 height=40').log[0].ok, 'A15 a cap higher than its edge is long is refused'); }
  { const r = run(base(), 'facing piece=front edges=neck width=4\nfacing piece=back edges=neck width=4'), p = r.pattern, f = p.pieces.front_facing;
    ok(r.log.every((l) => l.ok) && W.walkAll(p).every((w) => w.ok) && near(len(p, 'front_facing', 'neck'), len(p, 'front', 'neck'), 1e-6) && M.foldEdges(f).join() === 'end_a', 'A16 a neck facing: the same neck edge, paired with it, on the fold where the front is');
    const poly = M.outlinePoly(f, 0.02), inner = G.chainFlatten(M.edgeChain(f, M.edgeOf(f, 'inner')), 0.02).slice(1, -1), neck = M.edgeChain(p.pieces.front, M.edgeOf(p.pieces.front, 'neck')), off = inner.map((q) => G.chainNearest(neck, q).d);
    const midOff = off.slice(Math.floor(off.length * 0.2), Math.ceil(off.length * 0.8)); ok(Math.max(...midOff) < 4.06 && Math.min(...off) > 3.9 && Math.max(...off) < 4.5 && near(M.pieceArea(f), 4 * (len(p, 'front', 'neck') + len(p, 'front_facing', 'inner')) / 2, 2) && poly.length > 8, 'A17 its inner edge is 4 cm from the neck, and at most 4.5 where it runs on to meet the shoulder', `${Math.min(...off)} ${Math.max(...off)}`);
    ok(!p.finishes.some((x) => x.id === 'neckline') && clean(p), 'A18 the neckline finish is replaced, and the pattern has nothing to warn about'); }
  { const p0 = base(), r = run(p0, 'lengthen piece=front by=2\nlengthen piece=back by=2'), p = r.pattern, side0 = len(p0, 'front', 'side');
    ok(r.log.every((l) => l.ok) && W.walkAll(p).every((w) => w.ok) && near(len(p, 'front', 'centre_front') - len(p0, 'front', 'centre_front'), 2, 1e-6) && Math.abs(len(p, 'front', 'side') - side0 - 2) < 0.02, 'A19 lengthen: front and back 2 cm longer at their lines, and every seam still walks');
    ok(r.log[0].broken.some((b) => b.seam === 'side') && p.pieces.front.edges.map((e) => e.id).join() === p0.pieces.front.edges.map((e) => e.id).join() && near(p.pieces.front.points.bust_point[1], p0.pieces.front.points.bust_point[1]), 'A20 doing one piece alone is reported; no edge is renamed and the dart point stays');
    ok(near(run(p0, 'lengthen piece=front by=-1.5').pattern.pieces.front.points.cf_waist[1], p0.pieces.front.points.cf_waist[1] - 1.5) && !run(p0, 'lengthen piece=front by=-12').log[0].ok, 'A21 shortening works, and shortening past the next corner is refused');
    const d = run(p0, 'drill piece=front at=5,20 name=pocket').pattern, holes = K.drillHoles(d.pieces.front), dart = holes.find((h) => h.dart), bp = d.pieces.front.points.bust_point;
    ok(holes.length === 2 && near(G.dist(dart.at, bp), 1.3, 1e-6) && Pr.pieceDrawing(d, 'front').drills.length === 2 && !run(p0, 'drill piece=front at=90,90').log[0].ok, 'A22 drill holes: the one asked for and one 1.3 cm inside the dart point, both printed; outside the piece is refused');
    ok(Pr.pieceDrawing(p0, 'front').lines.some((l) => l.kind === 'lengthen') && Pr.pieceDrawing(p0, 'front').texts.some((t) => /lengthen or shorten/.test(t.text)) && Object.values(p0.pieces).every((pc) => (pc.lines || []).some((l) => l.kind === 'lengthen')), 'A23 every piece of the bodice block has a lengthen/shorten line, and it is printed'); }
  { const r = run(base(), 'copy-piece piece=front as=front_lace fabric=overlay\ndelete-piece piece=back'), p = r.pattern;
    ok(r.log.every((l) => l.ok) && near(M.pieceArea(p.pieces.front_lace), M.pieceArea(p.pieces.front)) && p.pieces.front_lace.fabric === 'overlay' && !p.pieces.back && !p.seams.some((s) => [s.a, s.b].some((l) => Array.isArray(l) && l.some((k) => k.piece === 'back'))), 'A24 a copy has the same outline in another fabric; a deleted piece takes its seams with it'); }
  { const r = run(base(), 'pair a=front/waist_centre+waist_side b=back/waist_side+waist_centre id=w'), s = r.pattern.seams.find((x) => x.id === 'w');
    ok(r.log[0].ok && s.a[0].edges.length === 2 && near(W.walkSeam(r.pattern, s).lengthA, len(r.pattern, 'front', 'waist_centre') + len(r.pattern, 'front', 'waist_side'), 1e-9), 'A25 a seam side of two edges with a dart between them'); }
  /* Demo A, end to end */
  { const r = run(base(), fixture('demos/demo-a-steps.txt')), p = r.pattern, w = W.walkAll(p), by = Object.fromEntries(w.map((x) => [x.id, x]));
    ok(r.log.every((l) => l.ok), 'A30 Demo A: every step can be done', r.log.filter((l) => !l.ok).map((l) => l.error).join('; '));
    ok(w.length === 12 && w.every((x) => x.ok) && clean(p), 'A31 all twelve seams walk and there is nothing to warn about', w.filter((x) => !x.ok).map((x) => `${x.id}: ${x.problems}`).join('; '));
    ok(['sleeve', 'cuff', 'peplum_front', 'peplum_back'].every((k) => p.pieces[k]) && p.pieces.cuff.blank === 'folded', 'A32 it has its sleeve, its cuff (a folded blank) and its peplum');
    const g = (id) => M.seamOf(p, id).gather; ok(near(g('cuff_seam'), 1.8182) && g('waist_front') === 1.8 && g('waist_back') === 1.8 && M.seamOf(p, 'sleeve_cap').ease === 2.5, 'A33 every gathered seam stores its ratio, and the sleeve its cap ease');
    ok(['cuff_seam', 'waist_front', 'waist_back'].every((id) => by[id].notches.length === 2 && by[id].notches.every((n) => n.ok && /^\d+$/.test(n.a))) && by.sleeve_cap.notches.length === 3, 'A34 each gathered stretch has a numbered match point at its start and its end, on both pieces');
    const nums = Object.values(p.pieces).flatMap((pc) => pc.edges.flatMap((e) => (e.notches || []).filter(M.isMatch).map((n) => n.id))), count = {}; for (const n of nums) count[n] = (count[n] || 0) + 1;
    ok(Object.values(count).every((c) => c === 2), 'A35 each number is used at one place: once on each side of its seam', JSON.stringify(count)); }
}
