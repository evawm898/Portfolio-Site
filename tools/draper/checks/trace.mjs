/* R: photo trace (draper/trace.js). The map between photo and mat, the 2 mm gate through a synthetic camera, the curve fit,
   the piece and the step. Expected values are written down or come from the camera and the shapes made here, never from
   the functions under test.

   TRACE_REPORT=1 prints the measured accuracy (the numbers in tools/draper/notes/trace.md). */
export default async function ({ ok, near, throws, load }) {
  const [X, M, G] = await Promise.all(['trace.js', 'model.js', 'geom.js'].map(load));
  const say = (...a) => { if (process.env.TRACE_REPORT) console.log('    ', ...a); };
  const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* ---------- the map */
  { const H = [2, 0.3, 5, -0.4, 1.5, 7, 0.001, 0.002, 1], src = [[0, 0], [100, 10], [120, 90], [-10, 80]], dst = src.map((p) => { const w = H[6] * p[0] + H[7] * p[1] + 1; return [(H[0] * p[0] + H[1] * p[1] + H[2]) / w, (H[3] * p[0] + H[4] * p[1] + H[5]) / w]; });
    const F = X.homography(src, dst); ok(F.every((x, i) => near(x, H[i], 1e-9)), 'R1 four points and where they go give back the matrix that moved them', F.join());
    const q = X.apply(F, [37, 41]), w = H[6] * 37 + H[7] * 41 + 1; ok(near(q[0], (H[0] * 37 + H[1] * 41 + H[2]) / w, 1e-9) && near(q[1], (H[3] * 37 + H[4] * 41 + H[5]) / w, 1e-9), 'R2 apply moves a fifth point as the matrix says');
    const B = X.invert(F), back = X.apply(B, q); ok(near(back[0], 37, 1e-8) && near(back[1], 41, 1e-8) && src.every((p, i) => G.dist(X.apply(B, dst[i]), p) < 1e-8), 'R3 the inverse takes every point back');
    const T = X.homography([[0, 0], [1, 0], [1, 1], [0, 1]], [[3, 4], [5, 4], [5, 8], [3, 8]]); ok(near(T[0], 2, 1e-12) && near(T[4], 4, 1e-12) && near(T[2], 3, 1e-12) && near(T[5], 4, 1e-12) && near(T[6], 0, 1e-12) && near(T[7], 0, 1e-12) && near(T[1], 0, 1e-12) && near(T[3], 0, 1e-12), 'R4 a square to a rectangle is a scale and a shift, nothing else', T.join());
    const more = [[30, 30], [60, 20], [80, 70], [10, 50], [50, 50]], L = X.homography([...src, ...more], [...dst, ...more.map((p) => X.apply(H, p))]); ok(L.every((x, i) => near(x, H[i], 1e-7)), 'R5 nine exact pairs give the same matrix by least squares');
    ok(throws(() => X.homography(src.slice(0, 3), dst.slice(0, 3)), /four points/) && throws(() => X.homography([[0, 0], [1, 1], [2, 2], [3, 3]], dst), /one line/), 'R6 three points, or four on one line, are refused'); }

  /* ---------- a camera: a phone held over the mat. The mat is the plane z = 0 in cm; x to the right and y towards the viewer's feet as seen. */
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  function camera({ tilt, swing = 0, roll = 0, far = 70, f = 1500, centre = [1040, 720], aim = [30, 22], k1 = 0 }) {
    const t = (tilt * Math.PI) / 180, s = (swing * Math.PI) / 180, C = [aim[0] + far * Math.sin(t) * Math.cos(s), aim[1] + far * Math.sin(t) * Math.sin(s), -far * Math.cos(t)];
    const z = unit([aim[0] - C[0], aim[1] - C[1], -C[2]]); let x = unit(cross([0, 1, 0], z)), y = cross(z, x);
    const r = (roll * Math.PI) / 180; [x, y] = [x.map((v, i) => v * Math.cos(r) + y[i] * Math.sin(r)), y.map((v, i) => v * Math.cos(r) - x[i] * Math.sin(r))];
    return (p) => { const d = [p[0] - C[0], p[1] - C[1], -C[2]], zc = dot(d, z), a = dot(d, x) / zc, b = dot(d, y) / zc, k = 1 + k1 * (a * a + b * b); return [centre[0] + f * a * k, centre[1] + f * b * k]; };
  }
  /* a 25 x 40 cm paper rectangle with its corner at (8, 3) on the mat; the user marks the grid rectangle (5, 0) to (35, 45) around it */
  const PAPER = [[8, 3], [33, 3], [33, 43], [8, 43]], MARK = [[5, 0], [35, 0], [35, 45], [5, 45]], inMark = (p) => [p[0] - 5, p[1]];
  const CROSSINGS = [[20, 22], [10, 10], [30, 10], [30, 35], [10, 35], [20, 5], [20, 40]];
  /* the same paper with a smaller rectangle marked INSIDE it, (10, 8) to (30, 38): the piece's corners are then outside what was marked */
  const SMALL = [[10, 8], [30, 8], [30, 38], [10, 38]], FAR = [[5, 0], [35, 0], [35, 45], [5, 45], [20, 22], [20, 0], [5, 22]];
  function trial(cam, noise, next, small = false) {
    const tap = (p) => { const q = cam(p); return [q[0] + (next() * 2 - 1) * noise, q[1] + (next() * 2 - 1) * noise]; };
    const MARK = small ? SMALL : [[5, 0], [35, 0], [35, 45], [5, 45]], inMark = (p) => [p[0] - MARK[0][0], p[1] - MARK[0][1]], CROSSINGS = small ? FAR : [[20, 22], [10, 10], [30, 10], [30, 35], [10, 35], [20, 5], [20, 40]];
    const rect = X.rectify({ corners: MARK.map(tap), width_cm: small ? 20 : 30, height_cm: small ? 30 : 45 }), got = PAPER.map((p) => rect.toCm(tap(p)));
    const err = Math.max(...got.map((q, i) => G.dist(q, inMark(PAPER[i])))) * 10, sides = got.map((q, i) => G.dist(q, got[(i + 1) % 4])), side = Math.max(...sides.map((l, i) => Math.abs(l - (i % 2 ? 40 : 25)))) * 10;
    const check = X.checkGrid(rect, CROSSINGS.map((p) => ({ px: tap(p), cm: inMark(p) })));
    return { err, side, check, rect };
  }
  const VIEWS = [{ tilt: 20, swing: 90 }, { tilt: 27, swing: 60, roll: 8 }, { tilt: 35, swing: 100, roll: -5 }, { tilt: 30, swing: 200, roll: 12, centre: [960, 790] }, { tilt: 35, swing: 300, far: 80 }];
  { /* no noise: the map is exact, whatever the view */
    const worst = Math.max(...VIEWS.map((v) => trial(camera(v), 0, () => 0.5).err)); ok(worst < 1e-6, 'R7 with exact taps a tilted view is undone exactly', `${worst} mm`);
    const c = camera(VIEWS[1]), px = MARK.map(c).map((p, i) => G.dist(p, MARK.map(c)[(i + 1) % 4])); say(`scale of the synthetic photo: the 30 cm sides are ${px[0].toFixed(0)} and ${px[2].toFixed(0)} px, the 45 cm sides ${px[1].toFixed(0)} and ${px[3].toFixed(0)} px`);
    ok(px.every((l, i) => l / (i % 2 ? 45 : 30) > 14 && l / (i % 2 ? 45 : 30) < 30), 'R8 the synthetic photo is at the scale of a phone photo shrunk to 2000 px (14 to 30 px per cm)', px.join()); }
  { /* the gate: taps off by up to 1 px each way, 5 views x 200 */
    const next = rnd(20261224); let err = 0, side = 0, sum = 0, n = 0, flagged = 0, fit = 0;
    for (const v of VIEWS) { const cam = camera(v); for (let i = 0; i < 200; i++) { const t = trial(cam, 1, next); err = Math.max(err, t.err); side = Math.max(side, t.side); sum += t.err * t.err; n++; if (!t.check.ok) flagged++; fit = Math.max(fit, t.check.worst_mm); } }
    say(`±1 px taps, tilt 20 to 35°, ${n} trials: worst corner ${err.toFixed(2)} mm (rms of the worst corner ${Math.sqrt(sum / n).toFixed(2)} mm), worst side length ${side.toFixed(2)} mm, worst grid residual ${fit.toFixed(2)} mm, flagged ${flagged}`);
    ok(err < 2, 'R9 THE GATE: a 25 x 40 cm rectangle photographed at a tilt of 20 to 35° with ±1 px taps comes back with every corner within 2 mm', `${err.toFixed(2)} mm`);
    ok(side < 2, 'R10 and both its side lengths within 2 mm', `${side.toFixed(2)} mm`);
    ok(flagged === 0, 'R11 and the grid check passes every one of those photos', `${flagged} flagged, worst ${fit.toFixed(2)} mm`); }
  { /* a lens that bends the picture: what it costs is measured and reported; a strong bend is flagged */
    const next = rnd(7), out = {};
    for (const k1 of [-0.01, -0.05, -0.2]) { let err = 0, side = 0, exact = 0, fit = Infinity, fitMax = 0, flagged = 0, n = 0; for (const v of VIEWS) { const cam = camera({ ...v, k1 }); exact = Math.max(exact, trial(cam, 0, () => 0.5).err); for (let i = 0; i < 40; i++) { const t = trial(cam, 1, next); err = Math.max(err, t.err); side = Math.max(side, t.side); fit = Math.min(fit, t.check.worst_mm); fitMax = Math.max(fitMax, t.check.worst_mm); n++; if (!t.check.ok) flagged++; } } out[k1] = { err, side, fit, flagged, n, exact };
      say(`lens distortion k1 = ${k1}: by itself it moves a corner ${exact.toFixed(2)} mm; with ±1 px taps worst corner ${err.toFixed(2)} mm, worst side ${side.toFixed(2)} mm, grid residual ${fit.toFixed(2)} to ${fitMax.toFixed(2)} mm, flagged ${flagged} of ${n}`); }
    const d = out[-0.05], big = out[-0.2];
    ok(d.exact < 1 && d.err < 2.5 && d.side < 2.5, 'R12 a mild lens distortion (k1 = −0.05) with the rectangle marked AROUND the piece costs under 1 mm by itself, and with ±1 px taps stays within 2.5 mm', `${d.exact.toFixed(2)} ${d.err.toFixed(2)} ${d.side.toFixed(2)} mm`);
    ok(big.flagged === big.n && big.fit > X.LIMIT_MM && out[-0.01].exact < d.exact && d.exact < big.exact, 'R13 a strong one (k1 = −0.2, a wide-angle lens) is flagged by the grid check in every photo; the cost grows with the bend', `${big.flagged} of ${big.n}, least residual ${big.fit.toFixed(2)} mm`);
    const t = trial(camera({ ...VIEWS[0], k1: -0.2 }), 0, () => 0.5); ok(/^! The grid is off by up to \d+\.\d mm/.test(t.check.say) && /lens/.test(t.check.say), 'R14 it says so in words', t.check.say); }
  { /* a rectangle marked INSIDE the piece: the corners are beyond it, and tapping error grows with the distance. Reported; fitting the further crossings brings it back */
    const next = rnd(11); let err = 0, flagged = 0, n = 0, fitted = 0;
    for (const v of VIEWS) { const cam = camera(v); for (let i = 0; i < 200; i++) { const t = trial(cam, 1, next, true); err = Math.max(err, t.err); n++; if (!t.check.ok) flagged++;
      const tap = (p) => { const q = cam(p); return [q[0] + (next() * 2 - 1), q[1] + (next() * 2 - 1)]; }, all = X.rectify({ corners: SMALL.map(tap), width_cm: 20, height_cm: 30, extra: FAR.map((p) => ({ px: tap(p), cm: [p[0] - 10, p[1] - 8] })) });
      fitted = Math.max(fitted, ...PAPER.map((p) => G.dist(all.toCm(tap(p)), [p[0] - 10, p[1] - 8]) * 10)); } }
    say(`a 20 x 30 cm rectangle marked INSIDE the 25 x 40 piece, ±1 px taps, ${n} trials: worst corner ${err.toFixed(2)} mm, flagged ${flagged}; with seven further crossings fitted in: worst corner ${fitted.toFixed(2)} mm`);
    ok(err > 2 && fitted < 2 && fitted < err, 'R14b a rectangle marked inside the piece is not good enough by itself (over 2 mm); with the further crossings fitted in, every corner is within 2 mm again', `${err.toFixed(2)} then ${fitted.toFixed(2)} mm`); }
  { const cam = camera(VIEWS[2]), rect = X.rectify({ corners: MARK.map(cam), width_cm: 30, height_cm: 45 }), none = X.checkGrid(rect, []);
    ok(none.checked === false && none.ok === null && /cannot be checked/.test(none.say), 'R15 with four points alone it says the fit cannot be checked');
    const s = X.snapCrossing(rect, cam([17.04, 21.97])); /* and one past the half way both ways: (17.7, 21.6) on the mat is (12.7, 21.6) in the marked frame, nearest (13, 22), 3 and 4 mm off */
    const up = X.snapCrossing(rect, cam([17.7, 21.6]));
    ok(s.cm[0] === 12 && s.cm[1] === 22 && near(s.off_mm, Math.hypot(0.4, 0.3), 1e-6) && up.cm[0] === 13 && up.cm[1] === 22 && near(up.off_mm, 5, 1e-6), 'R16 a tapped crossing is taken to the nearest line each way, and how far off it was is kept', JSON.stringify(s));
    const five = X.snapCrossing(rect, cam([27.3, 31]), 5); ok(five.cm[0] === 20 && five.cm[1] === 30, 'R17 on a mat with lines every 5 cm it is the nearest 5');
    /* marked the other way round: the frame must not be a mirror image */
    const rev = X.rectify({ corners: [MARK[0], MARK[3], MARK[2], MARK[1]].map(cam), width_cm: 45, height_cm: 30 }), a = rev.toCm(cam([5, 0])), b = rev.toCm(cam([35, 0])), c = rev.toCm(cam([5, 45]));
    ok(G.cross(G.sub(b, a), G.sub(c, a)) > 0 && near(G.dist(a, b), 30, 1e-6) && near(G.dist(a, c), 45, 1e-6), 'R18 corners marked anticlockwise give the same handedness as the photo, not its mirror image', JSON.stringify([a, b, c]));
    const fit = X.rectify({ corners: MARK.map(cam), width_cm: 30, height_cm: 45, extra: CROSSINGS.map((p) => ({ px: cam(p), cm: inMark(p) })) }); ok(G.dist(fit.toCm(cam([33, 43])), [28, 43]) < 1e-6 && rect.long === 'y', 'R19 further crossings are fitted with the four, and the long side of the rectangle is known');
    ok(throws(() => X.rectify({ corners: MARK.map(cam) }), /how large/) && throws(() => X.rectify({ corners: MARK.map(cam), width_cm: 30, height_cm: 0 }), /how large/) && throws(() => X.rectify({ corners: MARK.slice(0, 3).map(cam), width_cm: 30, height_cm: 45 }), /four crossings/) && throws(() => X.rectify({ corners: [MARK[0], MARK[2], MARK[1], MARK[3]].map(cam), width_cm: 30, height_cm: 45 }), /Go round it/), 'R20 a rectangle without its size, with three corners, or marked crosswise is refused'); }

  /* ---------- curves */
  const circle = (n, r, c = [20, 20], a0 = 0.3) => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(a0 + (2 * Math.PI * i) / n), c[1] + r * Math.sin(a0 + (2 * Math.PI * i) / n)]);
  const offCircle = (segs, r, c = [20, 20]) => Math.max(...segs.flatMap((s) => Array.from({ length: 41 }, (_, i) => Math.abs(G.dist(G.segPoint(s, i / 40), c) - r)))) * 10;
  { const all = (n) => Array.from({ length: n }, (_, i) => i), e8 = offCircle(X.outline(circle(8, 10), all(8)), 10), e12 = offCircle(X.outline(circle(12, 10), all(12)), 10);
    say(`a circle of radius 10 cm through 8 tapped points: off by ${e8.toFixed(3)} mm; through 12: ${e12.toFixed(3)} mm`);
    ok(e8 < 1 && e12 < 1, 'R21 a curve through 8 points tapped on a circle of radius 10 cm stays within 1 mm of the circle', `${e8} mm, ${e12} mm`);
    /* unevenly tapped, and only part of the outline curved: a half disc */
    const ang = [0, 0.35, 0.8, 1.1, 1.7, 2.2, 2.75, Math.PI], half = ang.map((a) => [20 + 10 * Math.cos(a), 20 + 10 * Math.sin(a)]), segs = X.outline(half, [0, 1, 2, 3, 4, 5, 6]), arc = offCircle(segs.slice(0, 7), 10);
    say(`a half circle through 8 unevenly tapped points, ending in corners: off by ${arc.toFixed(3)} mm`);
    /* a circle leaves each end of its diameter square to it: at (30, 20) and at (10, 20) the arc runs straight up or down the mat (x part of its direction 0). Leaving along the chord instead is 10° out and still within 1 mm of the circle */
    const d0 = G.unit(G.sub(segs[0][1], segs[0][0])), d1 = G.unit(G.sub(segs[6][3], segs[6][2]));
    ok(arc < 1 && Math.abs(d0[0]) < 0.02 && Math.abs(d1[0]) < 0.02 && G.isLine(segs[7]) && G.dist(segs[7][0], [10, 20]) < 1e-9, 'R22 an arc tapped unevenly between two corners stays within 1 mm, and the stretch that closes it is straight', `${arc} mm`);
    const pc = X.traceToPiece(half, { curve: [0, 1, 2, 3, 4, 5, 6], name: 'Half' }), pat = { ...M.emptyPattern('t'), pieces: { half: pc } }, v = M.validate(pat);
    ok(!v.errors.length && !v.warnings.length && pc.edges.length === 2 && Object.keys(pc.points).length === 2 && pc.edges[0].curve.length === 20 && !pc.edges[1].curve, 'R23 as a piece the arc is one edge with its tapped points as joints, the straight side another, and the pattern has no errors or warnings', JSON.stringify(v));
    ok(near(M.pieceArea(pc), (Math.PI * 100) / 2, 0.3) && near(M.edgeLength(pc, pc.edges[0]), Math.PI * 10, 0.05) && near(M.edgeLength(pc, pc.edges[1]), 20, 1e-3), 'R24 its area and lengths are a half disc\'s', `${M.pieceArea(pc)} ${M.edgeLength(pc, pc.edges[0])}`);
    const round = X.traceToPiece(circle(10, 10), { curve: all(10) }); ok(round.edges.length === 2 && !M.validate({ ...M.emptyPattern('t'), pieces: { r: round } }).errors.length && near(M.pieceArea(round), Math.PI * 100, 0.5), 'R25 an outline that is one curve all the way round is still two edges, and valid', `${M.pieceArea(round)}`); }

  /* ---------- the piece */
  { const { piece: pc, notes } = X.tracePiece([[3, 0], [28, 0], [28, 40], [3, 40]], { name: 'Test rectangle', long: 'y' }), v = M.validate({ ...M.emptyPattern('t'), pieces: { a: pc } });
    ok(!v.errors.length && !v.warnings.length && pc.edges.length === 4 && pc.edges.every((e) => !e.curve) && near(M.pieceArea(pc), 1000) && pc.cut === 1 && pc.sa === 0 && pc.traced === true, 'R26 four taps give a rectangle: four straight edges, cut 1, no allowance, no errors or warnings', JSON.stringify(v));
    ok(pc.grain_assumed === true && near(pc.grain[0][0], pc.grain[1][0]) && near(Math.abs(pc.grain[0][1] - pc.grain[1][1]), 24) && notes.some((n) => /grainline is ASSUMED/.test(n)) && notes.some((n) => /no seam allowance/.test(n)), 'R27 its grainline runs along the long side of the mat and is flagged as assumed; the report says the allowance was not given', notes.join(' | '));
    const g = X.traceToPiece([[3, 0], [28, 0], [28, 40], [3, 40]], { grain: [[10, 5], [20, 30]] }); ok(!g.grain_assumed && g.grain[1][0] === 20 && g.grain[1][1] === 30, 'R28 a drawn grainline is kept and not flagged');
    const wide = X.traceToPiece([[3, 0], [28, 0], [28, 10], [3, 10]], { long: 'x' }); ok(near(wide.grain[0][1], wide.grain[1][1]) && near(Math.abs(wide.grain[0][0] - wide.grain[1][0]), 15), 'R29 when the mat\'s long side runs across, so does the assumed grainline'); }
  { const pc = X.traceToPiece([[0, 0], [25, 0], [25, 40], [0, 40]], { inset: 1.5 }), b = G.bounds(Object.values(pc.points));
    ok(near(b.x0, 1.5) && near(b.y0, 1.5) && near(b.w, 22) && near(b.h, 37) && pc.sa === 1.5, 'R30 a paper rectangle that includes 1.5 cm of allowance: the stitching line is 22 x 37, inside the traced line, and the piece has 1.5 cm', JSON.stringify(b));
    const tri = X.traceToPiece([[0, 0], [30, 0], [0, 40]], { inset: 1 }), q = Object.values(tri.points), d = (p, a, c) => Math.abs(G.cross(G.sub(c, a), G.sub(p, a))) / G.dist(a, c);
    ok(q.every((p) => [[[0, 0], [30, 0]], [[30, 0], [0, 40]], [[0, 40], [0, 0]]].filter(([a, c]) => near(d(p, a, c), 1, 1e-3)).length === 2), 'R31 a triangle moved in by 1 cm: every new corner is 1 cm from both of its sides');
    const all = Array.from({ length: 12 }, (_, i) => i), disc = X.inset(circle(12, 10), all, 1), off = Math.max(...disc.map((p) => Math.abs(G.dist(p, [20, 20]) - 9))) * 10, fit = offCircle(X.outline(disc, all), 9);
    say(`a circle of radius 10 cm moved in by 1 cm: points off the 9 cm circle by ${off.toFixed(3)} mm, the curve through them by ${fit.toFixed(3)} mm`);
    ok(off < 0.05 && fit < 1, 'R32 a circle of radius 10 cm moved in by 1 cm is the circle of radius 9 cm, within 1 mm', `${off} ${fit}`);
    ok(throws(() => X.traceToPiece([[0, 0], [25, 0], [25, 4], [0, 4]], { inset: 2.5 }), /too wide/), 'R33 an allowance wider than the piece is refused'); }
  { ok(throws(() => X.traceToPiece([[0, 0], [10, 0]]), /at least three/), 'R34 two points are not an outline');
    ok(throws(() => X.traceToPiece([[0, 0], [10, 0], [0, 10], [10, 10]]), /crosses itself/), 'R35 an outline that crosses itself is refused, with what to do');
    ok(throws(() => X.traceToPiece([[0, 0], [10, 0], [10.01, 0.01], [0, 10]]), /same place/) && throws(() => X.traceToPiece([[0, 0], [10, 0], [10, 10]], { closed: false }), /Close the outline/) && throws(() => X.traceToPiece([[0, 0], [10, 0], [10, 10]], { curve: [5] }), /curve names point/), 'R36 a point tapped twice, an open outline and a curve that names no point are refused');
    const { notes } = X.tracePiece([[0, 0], [10, 0], [10, 10], [0, 10]], { curve: [1] }); ok(notes.some((n) => /needs a point between its ends/.test(n)), 'R37 a curve with no point between its ends is drawn straight, and says so'); }

  /* ---------- the step */
  { const pts = [[12, 7], [37, 7], [37, 47], [12, 47]], r = X.tracedPiece(M.emptyPattern('Traced'), { piece: 'pocket', points: pts, name: 'Pocket bag' }), pc = r.pattern.pieces.pocket;
    ok(pc && pc.name === 'Pocket bag' && pc.points.p1[0] === 0 && pc.points.p1[1] === 0 && near(M.pieceArea(pc), 1000) && pc.place.join() === '0,0' && r.report.changed.join() === 'pocket' && r.report.ok, 'R38 the operation puts the piece in an empty pattern with its corner at 0, 0', JSON.stringify(pc && pc.points));
    const two = X.tracedPiece(r.pattern, { piece: 'flap', points: circle(10, 6, [30, 30]), curve: Array.from({ length: 10 }, (_, i) => String(i)), grain: [[30, 26], [30, 34]], sa: 1 }), fl = two.pattern.pieces.flap, b = G.bounds(M.outlinePoly(fl));
    ok(fl && fl.place[0] >= 25 + 4 - 0.11 && near(b.x0, 0, 1e-3) && near(b.y0, 0, 1e-3) && near(b.w, 12, 0.05) && fl.sa === 1 && near(fl.grain[0][0], 6, 0.03) && near(fl.grain[1][1] - fl.grain[0][1], 8, 1e-6) && !M.validate(two.pattern).errors.length, 'R39 a second, curved piece is laid beside the first, its outline\'s corner at 0, 0, its grainline moved with it; curve may be given as text', JSON.stringify({ place: fl && fl.place, b }));
    ok(throws(() => X.tracedPiece(r.pattern, { piece: 'pocket', points: pts }), /already a piece/) && throws(() => X.tracedPiece(r.pattern, { piece: 'a b', points: pts }), /needs a name/) && throws(() => X.tracedPiece(r.pattern, { piece: 'x', points: pts.slice(0, 2) }), /at least three/), 'R40 a name that is taken, a name with a space and too few points are refused');
    const T = await load('steps.js');
    if (T.OPS['traced-piece']) { const step = { op: 'traced-piece', piece: 'flap', points: [[0, 0], [10, 0], [12, 6], [10, 12], [0, 12]], curve: ['1', '2'], name: 'Pocket flap', grain: [[3, 2], [3, 10]], inset: 1 }, text = T.format(step), again = T.parse(text)[0];
      ok(JSON.stringify(again) === JSON.stringify(step) && T.run(M.emptyPattern('t'), again).pattern.pieces.flap, 'R41 the step traced-piece is written as one line and read back the same', text); } else ok(true, 'R41 (the step traced-piece is not in draper/steps.js yet: the page starts a new project with the piece instead)'); }
}
