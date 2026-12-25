/* K: blocks drafted from measurements (draper/blocks.js). Expected values are worked out here from the measurements by hand,
   never read from the function under test. Both bodies are invented: A is the PLACEHOLDER body, B is a second, different one. */
export default async function ({ ok, near, throws, load }) {
  const [M, W, G, B] = await Promise.all(['model.js', 'walk.js', 'geom.js', 'blocks.js'].map(load));
  const BODIES = {
    A: { height: 170, bust: 88, underbust: 75, waist: 70, hip: 94, back_length: 42, front_length: 44, shoulder: 12.6, neck: 35, armhole_depth: 21, bust_height: 27, bust_span: 18.4, arm_length: 60, upper_arm: 28, wrist: 15.5, head: 56, waist_to_hip: 20 },
    B: { height: 178, bust: 104, waist: 88, hip: 112, back_length: 44, front_length: 47.5, shoulder: 13.5, neck: 38, armhole_depth: 22.5, bust_height: 29.5, bust_span: 20.5, arm_length: 63, upper_arm: 33, wrist: 17, head: 57, waist_to_hip: 22 },
  };
  const EASE = { bust: 8, waist: 4, hip: 4 };
  const draft = (v, kind, fabric, ease = fabric === 'woven' ? EASE : {}, units = 'cm') => B.draftBlock({ kind, fabric, measurements: { units, values: v }, ease });
  const len = (p, pc, e) => M.edgeLength(p.pieces[pc], M.edgeOf(p.pieces[pc], e)), has = (p, pc, e) => M.edgeIndex(p.pieces[pc], e) >= 0;
  const clean = (p) => { const v = M.validate(p); return v.errors.length === 0 && v.warnings.length === 0; };
  const walks = (p) => W.walkAll(p).every((w) => w.ok);
  const waistOf = (p, pc) => (has(p, pc, 'waist') ? len(p, pc, 'waist') : len(p, pc, 'waist_side') + len(p, pc, 'waist_centre'));
  const HEM = { woven: 2.5, knit: 2 };
  /* the allowance each edge should have, by the conventions table */
  const saWanted = (pc, e, fabric) => (M.foldEdges(pc).includes(e.id) ? 0 : /^(neck|armhole|cap_)/.test(e.id) ? 1 : /^(hem|wrist)$/.test(e.id) ? HEM[fabric] : 1.5);
  const marked = (p, fabric) => Object.values(p.pieces).every((pc) => pc.grain && pc.name && pc.cut >= 1 && (pc.lines || []).some((l) => l.kind === 'lengthen') && pc.edges.every((e) => near(M.allowanceOf(pc, e), saWanted(pc, e, fabric))));
  const matchNumbers = (p) => { const c = {}; for (const pc of Object.values(p.pieces)) for (const e of pc.edges) for (const n of e.notches || []) c[n.id] = (c[n.id] || 0) + 1; return c; };

  for (const [name, v] of Object.entries(BODIES)) {
    /* ---- woven bodice */
    { const { pattern: p, report: r } = draft(v, 'bodice', 'woven'), f = p.pieces.front, b = p.pieces.back, Bq = (v.bust + 8) / 4, Wq = (v.waist + 4) / 4;
      ok(clean(p) && walks(p), `K1.${name} woven bodice: valid, nothing to warn about, every seam walks`, JSON.stringify(M.validate(p)));
      ok(near(f.points.underarm[0], Bq + 0.5, 0.002) && near(b.points.underarm[0], Bq - 0.5, 0.002) && f.points.cf_neck[0] === 0, `K2.${name} width at the bust: front and back quarters add up to (bust + ease) / 2`, `${f.points.underarm[0]} ${b.points.underarm[0]}`);
      ok(near(waistOf(p, 'front') + waistOf(p, 'back'), 2 * Wq, 0.02) && near(waistOf(p, 'front'), Wq + 0.5, 0.01), `K3.${name} waist with the darts closed: (waist + ease) / 2 over front and back`, `${waistOf(p, 'front')} ${waistOf(p, 'back')}`);
      ok(near(len(p, 'front', 'side'), len(p, 'back', 'side'), 0.005) && near(f.points.side_waist[1] - f.points.underarm[1], v.back_length - 0.5 - v.armhole_depth, 0.002), `K4.${name} the side seams are one length: back length less armhole depth, less the rise`);
      ok(near(len(p, 'front', 'shoulder'), v.shoulder, 0.005) && near(len(p, 'back', 'shoulder') - len(p, 'front', 'shoulder'), 0.4, 0.005) && M.seamOf(p, 'shoulder').ease === 0.4, `K5.${name} the front shoulder is the measurement; the back is 0.4 cm longer and the seam says so`);
      const df = M.dartInfo(f, f.darts[0]), db = M.dartInfo(b, b.darts[0]), bp = [v.bust_span / 2, v.bust_height];
      ok(G.dist(df.apex, bp) < 3 && G.inPoly(M.outlinePoly(f, 0.05), df.apex) && G.inPoly(M.outlinePoly(b, 0.05), db.apex), `K6.${name} the front dart points at the bust point (half the span across, the bust height down), inside the piece`, `${df.apex}`);
      ok(df.width > 0.5 && df.width < (Bq + 0.5) / 4 && db.width > 0.5 && db.width < (Bq - 0.5) / 4 && Math.abs(df.legFrom - df.legTo) < 0.3 && Math.abs(db.legFrom - db.legTo) < 0.3, `K7.${name} each dart takes under a quarter of its piece, and its legs are one length`, `${df.width} ${db.width}`);
      ok(near(df.apex[1], v.bust_height, 0.002) && db.apex[1] > v.armhole_depth + 1 && db.apex[1] < v.back_length - 8 && near(f.points.cf_waist[1], v.front_length, 0.002) && near(b.points.cb_waist[1], v.back_length, 0.002), `K8.${name} lengths are the body's: front length, back length, the back dart ending below the underarm level`);
      ok(marked(p, 'woven') && f.fold === 'centre_front' && f.cut === 1 && b.cut === 2 && b.mirror && M.seamOf(p, 'centre_back').b === 'mirror' && /hooks and eyes/.test(M.seamOf(p, 'centre_back').note), `K9.${name} grain, name, cut, lengthen line and allowances by the conventions; the front on the fold, the back opening at the centre with hooks and eyes`);
      const ll = (pc) => pc.lines.find((l) => l.kind === 'lengthen'); ok(ll(f).a[1] > v.bust_height && ll(f).a[1] < v.front_length - 1.5 && near((f.points.side_waist[1] - ll(f).a[1]), (b.points.side_waist[1] - ll(b).a[1]), 0.01), `K10.${name} the lengthen/shorten line is between bust and waist, the same height on both side seams`);
      const neck = 2 * (len(p, 'front', 'neck') + len(p, 'back', 'neck')); ok(neck > v.neck && neck < v.neck + 6 && f.points.shoulder_tip[1] > 3 && f.points.shoulder_tip[1] < 6 && b.points.neck_point[1] < 0, `K11.${name} the neck edge is the neck plus under 6 cm, and the shoulder falls 3 to 6 cm`, `${neck}`);
      const m = matchNumbers(p); ok(Object.keys(m).every((k) => /^\d+$/.test(k)) && m['1'] === 2 && W.walkSeam(p, M.seamOf(p, 'side')).notches[0].ok, `K12.${name} the side seam has a numbered match point on both pieces`);
      ok(r.measured.some((x) => x.id === 'bust' && x.value === v.bust) && r.authored.some((x) => /Bust ease/.test(x.what) && x.value === 8) && r.solved.some((x) => /Front waist dart/.test(x.what) && near(x.value, df.width, 0.01)) && r.assumed.some((x) => x.id === 'across_front' && x.flag) && !r.measured.some((x) => x.id === 'across_front'), `K13.${name} the report keeps measured, chosen, worked out and assumed apart`);
      ok(JSON.stringify(p.measurements) === JSON.stringify(Object.fromEntries(Object.keys(p.measurements).map((k) => [k, v[k]]))) && !('across_front' in p.measurements), `K14.${name} the measurements in the pattern are the ones given, unchanged; a derived one is not among them`); }
    /* ---- knit bodice */
    { const { pattern: p, report: r } = draft(v, 'bodice', 'knit'), f = p.pieces.front, b = p.pieces.back, q = (x) => (0.9 * x) / 4;
      ok(clean(p) && walks(p) && marked(p, 'knit'), `K20.${name} knit bodice: valid, clean, walks, marked by the conventions`);
      const sideX = (pc, y) => Math.max(...G.chainCrossings(M.edgeChain(pc, M.edgeOf(pc, 'side')), [-5, y], [80, y]).map((c) => c.point[0]));
      ok(near(f.points.underarm[0], q(v.bust), 0.002) && near(sideX(f, v.back_length), q(v.waist), 0.02) && near(f.points.side_hem[0], q(v.hip), 0.002) && near(b.points.underarm[0], q(v.bust), 0.002), `K21.${name} a tenth smaller than the body across: 0.9 × girth / 4 at bust, waist and hip`, `${sideX(f, v.back_length)}`);
      ok(near(f.points.side_hem[1], v.back_length + v.waist_to_hip, 0.002) && !f.darts && !b.darts && f.fold === 'centre_front' && b.fold === 'centre_back' && near(len(p, 'front', 'side'), len(p, 'back', 'side'), 0.005), `K22.${name} full length to the hip, no darts, both on the fold`);
      const neck = 2 * (len(p, 'front', 'neck') + len(p, 'back', 'neck')), line = r.solved.find((x) => /Neck opening/.test(x.what));
      ok(line && near(line.value, neck, 0.01) && line.flag === (neck < v.head) && line.note.includes(((v.head / neck - 1) * 100).toFixed(1)), `K23.${name} the neck opening is checked against the head, and the stretch it needs is said`, line && line.note);
      ok(r.authored.some((x) => /Ease across/.test(x.what) && x.value === -10) && r.solved.some((x) => /Stretch needed/.test(x.what) && near(x.value, 11.11, 0.01)), `K24.${name} −10 % is reported as a choice, and the 11.1 % stretch it asks of the cloth as worked out`); }
    /* ---- skirt */
    { const { pattern: p, report: r } = draft(v, 'skirt', 'woven'), f = p.pieces.skirt_front, b = p.pieces.skirt_back, Hq = (v.hip + 4) / 4, Wq = (v.waist + 4) / 4;
      ok(clean(p) && walks(p) && marked(p, 'woven'), `K30.${name} woven skirt: valid, clean, walks, marked by the conventions`);
      ok(near(f.points.side_hem[0], Hq, 0.002) && near(b.points.side_hem[0], Hq, 0.002) && near(waistOf(p, 'skirt_front') + waistOf(p, 'skirt_back'), 2 * Wq, 0.02), `K31.${name} hip (hip + ease) / 4 on each piece; waist with darts closed (waist + ease) / 2`, `${waistOf(p, 'skirt_front') + waistOf(p, 'skirt_back')}`);
      const df = M.dartInfo(f, f.darts[0]), db = M.dartInfo(b, b.darts[0]);
      ok(df.width > 0.5 && db.width > df.width && db.width < Hq / 4 && Math.abs(df.legFrom - df.legTo) < 0.3 && Math.abs(db.legFrom - db.legTo) < 0.3 && df.apex[1] < v.waist_to_hip && db.apex[1] < v.waist_to_hip && db.apex[1] > df.apex[1], `K32.${name} one dart each: under a quarter of the piece, equal legs, ending above the hip, the back one wider and longer`, `${df.width} ${db.width}`);
      const hipX = Math.max(...G.chainCrossings(M.edgeChain(f, M.edgeOf(f, 'side')), [-5, v.waist_to_hip], [80, v.waist_to_hip]).map((c) => c.point[0]));
      ok(near(hipX, Hq, 0.01) && near(f.points.cf_hem[1], 60) && r.assumed.some((x) => x.id === 'skirt_length' && x.value === 60) && f.lines[0].a[1] > v.waist_to_hip && f.lines[0].a[1] < 60, `K33.${name} the side reaches the hip width at the hip level; 60 cm long and reported as assumed; lengthen line between hip and hem`);
      ok(f.fold === 'centre_front' && b.mirror && /hooks and eyes/.test(M.seamOf(p, 'skirt_centre_back').note) && near(len(p, 'skirt_front', 'side'), len(p, 'skirt_back', 'side'), 0.005) && W.walkSeam(p, M.seamOf(p, 'skirt_side')).notches.length === 1, `K34.${name} front on the fold, back opening at the centre; side seams one length with a match point at the hip`);
      const k = draft({ ...v, skirt_length: 50 }, 'skirt', 'knit'), kp = k.pattern;
      ok(clean(kp) && walks(kp) && marked(kp, 'knit') && near(kp.pieces.skirt_front.points.side_hem[0], (0.9 * v.hip) / 4, 0.002) && near(2 * (len(kp, 'skirt_front', 'waist') + len(kp, 'skirt_back', 'waist')), 0.9 * v.waist, 0.02) && !kp.pieces.skirt_front.darts && kp.pieces.skirt_back.fold === 'centre_back' && near(kp.pieces.skirt_front.points.cf_hem[1], 50) && !k.report.assumed.length, `K35.${name} knit skirt: 0.9 × hip / 4, waist 0.9 × waist, no darts, both on the fold, the length given and nothing assumed`);
      ok(k.report.solved.some((x) => /Skirt opening/.test(x.what) && x.flag && x.note.includes(((v.hip / (0.9 * v.waist) - 1) * 100).toFixed(1))), `K36.${name} a pull-on knit skirt says how far the waist must stretch to pass the hip`); }
    /* ---- sleeve and set */
    for (const fabric of ['woven', 'knit']) {
      const { pattern: p, report: r } = draft(v, 'set', fabric), capEase = fabric === 'woven' ? 2 : 0, hole = len(p, 'front', 'armhole') + len(p, 'back', 'armhole'), cap = len(p, 'sleeve', 'cap_front') + len(p, 'sleeve', 'cap_back');
      ok(Object.keys(p.pieces).join() === 'front,back,sleeve,skirt_front,skirt_back' && clean(p) && walks(p) && marked(p, fabric), `K40.${name}.${fabric} the set: five pieces, valid, clean, every seam walks, marked by the conventions`, W.walkAll(p).filter((w) => !w.ok).map((w) => w.id).join());
      ok(near(cap - hole, capEase, 0.02) && (M.seamOf(p, 'sleeve_cap').ease || 0) === capEase && W.walkSeam(p, M.seamOf(p, 'sleeve_cap')).notches.length === 3, `K41.${name}.${fabric} the cap is the armholes plus the cap ease, the ease is stored on the seam, three match points`, `${cap - hole}`);
      const wristWant = v.wrist + (fabric === 'woven' ? 8 : 2), s = p.pieces.sleeve, width = s.points.front_underarm[0] - s.points.back_underarm[0], line = r.solved.find((x) => /Sleeve width/.test(x.what)), want = v.upper_arm + (fabric === 'woven' ? 5 : 0);
      ok(near(len(p, 'sleeve', 'wrist'), wristWant, 0.002) && near(s.points.front_wrist[1] - s.points.crown[1], v.arm_length, 0.002), `K42.${name}.${fabric} wrist edge = wrist + ease; the sleeve is the arm length`);
      ok(line && near(line.value, width, 0.01) && line.note.includes(Math.abs(width - want).toFixed(1)) && !!line.flag === (width - want < -0.5), `K43.${name}.${fabric} the upper-arm width is checked against arm + ease and the difference reported, not corrected`, line && line.note);
      const m = matchNumbers(p); ok(Object.keys(m).length === 5 && Object.values(m).every((c) => c === 2), `K44.${name}.${fabric} five match points, each number at one place: once on each side of its seam`, JSON.stringify(m));
      if (fabric === 'woven') ok(near(waistOf(p, 'skirt_front'), waistOf(p, 'front'), 0.02) && near(waistOf(p, 'skirt_back'), waistOf(p, 'back'), 0.02) && near((p.pieces.skirt_front.points.dart_side[0] + p.pieces.skirt_front.points.dart_centre[0]) / 2, v.bust_span / 2, 0.01), `K45.${name} the skirt waist is the bodice waist piece by piece, and the front darts meet at the waist`);
      const boxes = Object.values(p.pieces).map((pc) => { const b = G.bounds(M.outlinePoly(pc, 0.1)); return [pc.place[0] + b.x0 - 2.5, pc.place[1] + b.y0 - 2.5, pc.place[0] + b.x1 + 2.5, pc.place[1] + b.y1 + 2.5]; });
      ok(boxes.every((a, i) => boxes.every((c, j) => i >= j || a[2] <= c[0] || c[2] <= a[0] || a[3] <= c[1] || c[3] <= a[1])), `K46.${name}.${fabric} the pieces are laid out without overlapping, allowances included`);
      const two = draft(v, 'sleeve', fabric).pattern; ok(Object.keys(two.pieces).join() === 'front,back,sleeve' && clean(two) && walks(two), `K47.${name}.${fabric} "sleeve" gives the sleeve with the bodice it was drafted to`);
    }
  }
  /* ---- shaping moves where it has to */
  { const v = { ...BODIES.A, waist: 90 }, { pattern: p, report: r } = draft(v, 'bodice', 'woven');   // (96 − 94) / 4 = 0.5 cm a quarter: under the 1 cm a dart needs
    ok(!p.pieces.front.darts && !p.pieces.back.darts && clean(p) && walks(p) && near(waistOf(p, 'front') + waistOf(p, 'back'), (90 + 4) / 2, 0.02) && r.authored.some((x) => /all in the side seams/.test(x.value)), 'K50 bust and waist nearly alike: no darts, the waist still (waist + ease) / 2, and the report says where the shaping went'); }
  { const v = { ...BODIES.A, waist: 56 }, { pattern: p, report: r } = draft(v, 'bodice', 'woven'), f = p.pieces.front, d = M.dartInfo(f, f.darts[0]);
    ok(d.width <= 0.24 * f.points.underarm[0] + 0.01 && clean(p) && walks(p) && near(waistOf(p, 'front') + waistOf(p, 'back'), 30, 0.02) && r.solved.some((x) => /each side seam/.test(x.what) && x.flag && /Raised/.test(x.note)), 'K51 a small waist: the dart stops at 24 % of the piece, the rest goes to the side seam, and that is flagged', `${d.width}`); }
  { const { pattern: p, report: r } = draft({ ...BODIES.A, across_front: 33, across_back: 35 }, 'bodice', 'woven'), least = (pc) => Math.min(...G.chainFlatten(M.edgeChain(pc, M.edgeOf(pc, 'armhole')), 0.01).map((q) => q[0]));
    ok(near(least(p.pieces.front), 16.5, 0.02) && near(least(p.pieces.back), 17.5, 0.02) && !r.assumed.length && r.measured.some((x) => x.id === 'across_back'), 'K52 a measured across-front and across-back are met by the armholes, and nothing is assumed', `${least(p.pieces.front)}`); }
  /* ---- refusals */
  ok(throws(() => B.draftBlock({ kind: 'bodice', fabric: 'woven', measurements: { values: BODIES.A }, ease: EASE }), /units/) && throws(() => draft(BODIES.A, 'bodice', 'woven', EASE, 'in'), /cm only/), 'K60 measurements without units, or not in cm, are refused');
  ok(throws(() => draft(BODIES.A, 'bodice', 'woven', {}), /no default.*bust ease/) && throws(() => draft(BODIES.A, 'bodice', 'woven', { bust: 8 }), /waist ease/) && throws(() => draft(BODIES.A, 'skirt', 'woven', { waist: 4 }), /hip ease/) && throws(() => draft(BODIES.A, 'bodice', 'woven', { bust: '', waist: 4 }), /bust ease/), 'K61 a woven block without its ease is refused: nothing is filled in');
  ok(throws(() => draft({ ...BODIES.A, bust: 880 }, 'bodice', 'woven'), /Bust is 880 cm, outside/) && throws(() => draft({ ...BODIES.A, wrist: 3 }, 'bodice', 'knit'), /Wrist/), 'K62 a measurement outside its range is refused, even one the block does not use');
  ok(throws(() => draft({ ...BODIES.A, bust_height: undefined, arm_length: null }, 'set', 'woven'), /Missing for this block: bust height, arm length\./) && throws(() => draft({ waist: 70 }, 'skirt', 'knit'), /hip, waist to hip/), 'K63 every missing measurement is named, and nothing is drafted');
  ok(throws(() => draft(BODIES.A, 'cape', 'woven'), /kind/) && throws(() => draft(BODIES.A, 'bodice', 'felt'), /woven or a knit/) && throws(() => draft({ ...BODIES.A, bust_height: 40 }, 'bodice', 'woven'), /bust point/i), 'K64 an unknown kind or fabric, or a bust point below the waist, is refused');
  /* ---- the list of measurements */
  { const ids = B.MEASURES.map((m) => m.id), all = ['height', 'bust', 'underbust', 'waist', 'hip', 'back_length', 'front_length', 'shoulder', 'neck', 'armhole_depth', 'bust_height', 'bust_span', 'arm_length', 'upper_arm', 'wrist', 'head', 'waist_to_hip'];
    ok(all.every((k) => ids.includes(k)) && B.MEASURES.every((m) => m.label && m.how.length > 20 && m.unit === 'cm' && m.range[0] < m.range[1]) && Object.values(BODIES).every((v) => Object.entries(v).every(([k, x]) => { const m = B.MEASURES.find((q) => q.id === k); return x >= m.range[0] && x <= m.range[1]; })), 'K70 every measurement has a label, how to take it, cm and a range that holds both bodies');
    ok(B.needed('skirt', 'knit').join() === 'waist,hip,waist_to_hip' && !B.needed('bodice', 'knit').includes('front_length') && B.needed('set', 'woven').length === 14 && B.MEASURES.filter((m) => m.derive).map((m) => m.id).join() === 'across_front,across_back,skirt_length', 'K71 what each block needs: a knit skirt three, a woven set fourteen; three optional ones are derived', B.needed('set', 'woven').length); }
  { const src = (await import('node:fs')).readFileSync(new URL('../../../draper/blocks.js', import.meta.url), 'utf8') + (await import('node:fs')).readFileSync(new URL('../../../draper/page-blocks.js', import.meta.url), 'utf8');
    ok(!/aldrich|armstrong|bunka|m[uü]ller|burda|winifred|joseph-?armstrong|sloper system/i.test(src), 'K72 no published drafting method is named'); }
}
