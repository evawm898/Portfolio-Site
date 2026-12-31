/* U: the rules engine (draper/rules.js). For every rule a pattern where it fires and one where it is silent. The expected numbers
   are worked out here from the coordinates and sizes of the fixtures, never read from the engine. */
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ok, near, throws, load, REPO }) {
  const [M, T, U, C] = await Promise.all(['model.js', 'steps.js', 'rules.js', 'sim/card.js'].map(load)), DEMOS = (await load('examples/demos.js')).default;
  const textA = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8').replace(/^(match-point seam=peplum_side|closure seam=centre_back).*$/gm, ''),   /* Demo A as it was before its missing match point and its closure were put right: the rules have to find both */ textB = fs.readFileSync(path.join(REPO, 'docs/draper-ops.md'), 'utf8').match(/```steps\n([\s\S]*?)```/)[1];
  const cl = (o) => JSON.parse(JSON.stringify(o)), run = (p, t) => T.replay(p, T.parse(t)).pattern;
  const blockA = () => M.parse(cl(DEMOS[0].block.pattern)), blockB = () => M.parse(cl(DEMOS[1].block.pattern)), A = () => run(blockA(), textA), B = () => run(blockB(), textB), prA = () => cl(DEMOS[0]), prB = () => cl(DEMOS[1]);
  const codes = (l) => l.map((x) => x.code), get = (r, code, k = 'errors') => r[k].find((x) => x.code === code), has = (r, code, k = 'errors') => !!get(r, code, k), warns = (r, code) => has(r, code, 'warnings');
  const card = (name, over = {}) => ({ ...cl(C.CARDS.find((c) => c.name === name)), ...over }), withMain = (pr, c) => ({ ...pr, cards: [{ role: 'main', card: c }, ...pr.cards.filter((k) => k.role !== 'main')] });
  const knit40 = card('Soft knit', { name: 'Knit, 40 %', stretch: { load_N_per_m: 98.1, warp_pct: 25, weft_pct: 40 } });
  const seam = (p, id) => p.seams.find((s) => s.id === id), pt = (p, pc, n) => p.pieces[pc].points[n];

  /* the block alone, and the two demos */
  { const r = U.review(blockA(), prA()); ok(r.errors.length === 0, 'U1 the bodice block of Demo A has no hard error', codes(r.errors).join()); }
  /* both demos, as the page opens them (the block, no step) and as their step files draft them: nothing that stops export */
  { const opened = [0, 1].map((i) => U.review(M.parse(cl(DEMOS[i].block.pattern)), cl(DEMOS[i])).errors), files = ['demo-a-steps.txt', 'demo-b-steps.txt'].map((f, i) => { const r = T.replay(M.parse(cl(DEMOS[i].block.pattern)), T.parse(fs.readFileSync(path.join(REPO, 'tools/draper/demos', f), 'utf8'))); return { bad: r.log.filter((l) => !l.ok).length, errors: U.review(r.pattern, cl(DEMOS[i])).errors }; });
    ok(opened.every((e) => e.length === 0), 'U1b Demo A and Demo B open with no blocking error', JSON.stringify(opened.map(codes)));
    ok(files.every((x) => x.bad === 0 && x.errors.length === 0), 'U1c Demo A and Demo B, drafted from their step files, have no blocking error and every step runs', JSON.stringify(files.map((x) => [x.bad, codes(x.errors)])));
    /* Demo B's sleeve is spread from the hem: widened at the hem alone (the old step file) it has four corners that stop export */
    const old = T.replay(M.parse(cl(DEMOS[1].block.pattern)), T.parse('sleeve piece=sleeve front=front/armhole back=back/armhole length=22 wrist=44 ease=0')).pattern, oe = U.review(old, cl(DEMOS[1])).errors;
    ok(codes(oe).join() === 'corner,corner,corner,corner' && oe.every((x) => Math.abs(x.amount) > 30 && !x.steps), 'U1d a sleeve widened at the hem alone (22 long, 44 round) has four corners that stop export, each too sharp for true-seam', JSON.stringify(oe.map((x) => [x.code, x.amount]))); }
  const rA = U.review(A(), prA()), rB = U.review(B(), prB());
  ok(codes(rA.errors).join() === 'match-missing' && rA.errors[0].where.seam === 'peplum_side' && rA.errors[0].steps[0].at === 8, 'U2 Demo A drafted: one hard error, the 16 cm peplum side seam has no match point (one proposed at 8 cm)', JSON.stringify(rA.errors.map((x) => [x.code, x.where.seam])));
  ok(codes(rA.warnings).join() === 'match-unnumbered,match-one-piece,loose-edge,dart-to-point,closure-in-note,interface,fray,fray', 'U3 Demo A: its warnings, in order', codes(rA.warnings).join());
  ok(codes(rA.asks).join() === 'overlay-layers,overlay-darts,overlay-closure,woven-ease,neckline-depth,cap-symmetry,peplum-shape', 'U4 Demo A: seven things to decide', codes(rA.asks).join());
  ok(rB.errors.length === 0 && codes(rB.warnings).join() === 'corner,corner,knit-stitch' && codes(rB.asks).join() === 'neckline-depth,shoulder-width', 'U5 Demo B: no hard error, three warnings, two things to decide', JSON.stringify([codes(rB.errors), codes(rB.warnings), codes(rB.asks)]));
  ok(JSON.stringify(U.review(A(), prA())) === JSON.stringify(rA) && JSON.stringify(U.review(B(), prB())) === JSON.stringify(rB), 'U6 the same pattern gives the same list twice');
  { let p = A(); for (const e of rA.errors) for (const s of e.steps || []) p = T.run(p, s).pattern; const r = U.review(p, prA());
    ok(r.errors.length === 0 && (seam(p, 'peplum_side').notches || []).length === 1, 'U7 the steps an error carries put it right: with them Demo A has no hard error', codes(r.errors).join());
    const x = U.exportBlock(A(), prA()), y = U.exportBlock(p, prA()); ok(x.blocked && x.lines.length === 2 && /1 thing /.test(x.lines[0]) && !y.blocked && y.lines.length === 0 && U.blocking(A(), prA()).length === 1, 'U8 exportBlock: held with the error and its text, open with none'); }
  { const r = U.review(A()); ok(r.errors.length === 1 && !r.warnings.some((w) => /interface|fray|too-stiff|ease-for-knit/.test(w.code)), 'U9 without a project the pattern is still reviewed, and nothing is said about cloth'); }

  /* 1 and 5: seams that do not true */
  { const p = blockA(); pt(p, 'back', 'side_waist')[1] += 1; const e = get(U.review(p), 'seam-unstated');   // the back side seam runs from (23.5, 21) to (22.5, 41.5): hypot(1, 20.5) against the front's hypot(1, 19.5)
    ok(e && near(e.amount, Math.hypot(1, 20.5) - Math.hypot(1, 19.5), 1e-3) && e.where.seam === 'side' && e.steps[0].op === 'true-seam', 'U10 a side seam 10 mm longer on one side, with no ease stated, is a hard error', e && e.amount);
    const q = blockA(); seam(q, 'shoulder').ease = 1; const f = get(U.review(q), 'seam-length');   // 13.0 − 12.6 − 1.0
    ok(f && near(f.amount, -0.6, 0.01) && !has(U.review(blockA()), 'seam-length') && !has(U.review(blockA()), 'seam-unstated'), 'U11 a stated ease the lengths do not bear out is one too (6 mm short); the block as it is, silent', f && f.amount);
    const n = blockA(); p.pieces.front.edges.find((x) => x.id === 'side').notches[0].at = 12; ok(has(U.review(p), 'seam-notch') && !has(U.review(n), 'seam-notch'), 'U12 paired notches 20 mm apart'); }
  /* 1: the corner at a seam end. Two mirrored trapezoids: top 10 wide, side to (x, 20). The side leans atan((x − 10) / 20) from square. */
  { const trap = (x) => { const pc = () => ({ name: 'T', cut: 1, fold: 'cf', sa: 1.5, points: { a: [0, 0], b: [10, 0], c: [x, 20], d: [0, 20] }, edges: [{ id: 'top', from: 'a', to: 'b' }, { id: 'side', from: 'b', to: 'c', notches: [{ id: '1', at: 10 }] }, { id: 'hem', from: 'c', to: 'd' }, { id: 'cf', from: 'd', to: 'a' }], grain: [[3, 15], [3, 5]] });
      return M.parse({ format: 'draper', version: 1, name: 't', units: 'cm', pieces: { f: pc(), k: pc() }, seams: [{ id: 'side', a: [{ piece: 'f', edges: ['side'], start: 'b' }], b: [{ piece: 'k', edges: ['side'], start: 'b' }], notches: [['1', '1']] }], finishes: [{ id: 'hem', method: 'hem', runs: [{ piece: 'f', edges: ['hem'], start: 'c' }, { piece: 'k', edges: ['hem'], start: 'c' }] }] }); };
    const sq = U.review(trap(10)), lean = U.review(trap(14)), far = U.review(trap(20)), off14 = 2 * (Math.atan(4 / 20) * 180) / Math.PI, off20 = 2 * (Math.atan(10 / 20) * 180) / Math.PI;   // 22.6 and 53.1 degrees
    ok(!has(sq, 'corner') && !warns(sq, 'corner'), 'U13 square corners at both ends: silent');
    const w = lean.warnings.filter((x) => x.code === 'corner'); ok(!has(lean, 'corner') && w.length === 2 && near(w[0].amount, off14, 0.05) && near(w[1].amount, -off14, 0.05), 'U14 22.6 degrees out at each end: said, not stopped', w.map((x) => x.amount).join());
    const e = get(far, 'corner'), v = get(far, 'corner', 'warnings'); ok(e && near(e.amount, -off20, 0.05) && e.where.edge === 'hem' && v && near(v.amount, off20, 0.05), 'U15 53 degrees out: a point sticking out at the hem stops export; the inward corner between two unsewn edges is said', JSON.stringify([e && e.amount, v && v.amount]));
    /* the step a corner carries has to put it right. true-seam smooths up to 30 degrees and leaves a sharper corner alone (30 is restated here, not read from the engine) */
    { const fixAll = (p, list) => { for (const x of list) for (const st of x.steps || []) p = T.run(p, st).pattern; return p; }, corners = (r) => [...r.errors, ...r.warnings].filter((x) => x.code === 'corner');
      const fixed14 = U.review(fixAll(trap(14), w)); ok(w.every((x) => x.steps && x.steps[0].op === 'true-seam') && corners(fixed14).length === 0, 'U15a a corner 22.6 degrees out carries true-seam, and the step removes it', codes(corners(fixed14)).join());
      const p15 = trap(15), r15 = U.review(p15), e15 = get(r15, 'corner'), fixed15 = U.review(fixAll(trap(15), corners(r15))); ok(e15 && Math.abs(e15.amount) > 25 && Math.abs(e15.amount) < 30 && e15.steps && corners(fixed15).length === 0, 'U15b a corner 28 degrees out stops export and carries true-seam, and the step removes it', JSON.stringify([e15 && e15.amount, codes(corners(fixed15))]));
      const before = JSON.stringify(trap(20).pieces), after = JSON.stringify(T.run(trap(20), { op: 'true-seam', seam: 'side', at: 'end' }).pattern.pieces);
      ok(!!e && !!v && Math.abs(e.amount) > 30 && !e.steps && !v.steps && /by hand/.test(e.fix) && before === after, 'U15c a corner 53 degrees out carries no step: true-seam leaves it alone, so the fix is to redraw by hand', JSON.stringify([e && e.steps, e && e.fix, before === after])); }
    const g = trap(20); g.seams[0].gather = 1; const h2 = trap(20); h2.seams[0].gather = 1.5; ok(!has(U.review(h2), 'corner'), 'U16 a gathered seam is not asked about its corners'); }

  /* 2: match points */
  { const p = A(); seam(p, 'cuff_seam').notches.pop(); const e = get(U.review(p), 'match-gather'); ok(e && e.steps.length === 1 && near(e.steps[0].at, 21) && near(e.steps[0].b, 39) && !has(rA, 'match-gather'), 'U17 a gathered seam with one match point: needs start and end (the missing one at 21 of 22 cm, 39 of 40)', e && JSON.stringify(e.steps));
    const q = A(); seam(q, 'sleeve_cap').notches.length = 1; ok(has(U.review(q), 'match-curve') && !has(rA, 'match-curve'), 'U18 a sleeve cap with one match point: curves need two');
    const s = blockA(); seam(s, 'shoulder').ease = 0; pt(s, 'back', 'shoulder_tip')[0] -= 0; ok(!has(U.review(blockA()), 'match-missing'), 'U19 a 12.6 cm shoulder with 4 mm of ease needs none');
    const d = A(); d.pieces.peplum_front.edges[1].notches = [{ id: '1x', at: 8 }]; const n = blockA(); n.pieces.front.edges.find((x) => x.id === 'side').notches = [{ id: 'fs1', at: 10 }, { id: '6', at: 5 }]; n.pieces.back.edges.find((x) => x.id === 'side').notches = [{ id: 'bs1', at: 10 }, { id: '6', at: 5 }]; seam(n, 'side').notches.push(['6', '6']);
    ok(warns(U.review(blockA()), 'match-unnumbered') && !warns(U.review(n), 'match-unnumbered'), 'U20 named notches are said to want a number; with a numbered pair, silent');
    const two = A(); seam(two, 'peplum_side').notches = [['6', '6']]; ok(warns(U.review(two), 'match-number') && !warns(rA, 'match-number'), 'U21 one number at two places in the garment'); }

  /* 3: every piece */
  { const fire = (fn, code, k = 'errors', base = blockA) => { const p = base(); fn(p); return has(U.review(p, null), code, k); }, calm = (code, k = 'errors') => !has(U.review(blockA()), code, k);
    ok(fire((p) => { delete p.pieces.back.grain; }, 'no-grain') && calm('no-grain'), 'U22 no grainline');
    ok(fire((p) => { p.pieces.back.name = ' '; }, 'no-name') && calm('no-name'), 'U23 no name');
    ok(fire((p) => { delete p.pieces.back.cut; }, 'no-cut') && calm('no-cut'), 'U24 no cut quantity');
    { const p = blockA(); p.pieces.front.edges.find((e) => e.id === 'side').sa = 0; p.pieces.back.edges.find((e) => e.id === 'neck').sa = 0; const es = U.review(p).errors.filter((x) => x.code === 'no-allowance');
      ok(es.length === 2 && es[0].steps[0].width === 1.5 && es[0].where.edge === 'side' && es[1].steps[0].width === 1 && calm('no-allowance'), 'U25 an edge that is sewn or finished with no allowance: 1.5 cm proposed for the side seam, 1 cm for the neck curve', JSON.stringify(es.map((x) => x.steps)));
      const b = blockB(); b.pieces.front.edges.find((e) => e.id === 'neck').sa = 0; const k = blockB(); k.pieces.front.edges.find((e) => e.id === 'hem').sa = 0; const eh = get(U.review(k, prB()), 'no-allowance');
      ok(!has(U.review(b), 'no-allowance') && eh && eh.steps[0].width === 2, 'U26 an edge whose finish says it may stay raw needs none; a knit hem gets 2 cm'); }
    ok(fire((p) => { p.pieces.front.fold = 'armhole'; }, 'fold-curved') && calm('fold-curved'), 'U27 a curved fold');
    ok(fire((p) => { p.pieces.front.fold = 'side'; }, 'fold-sewn') && calm('fold-sewn'), 'U28 a fold edge that is also in a seam');
    { const p = A(); delete p.pieces.cuff.blank; const q = blockA(); q.pieces.strip = { name: 'Strip', cut: 1, sa: 1, points: { nw: [0, 0], ne: [12.6, 0], se: [12.6, 5], sw: [0, 5] }, edges: [{ id: 'top', from: 'nw', to: 'ne' }, { id: 'right', from: 'ne', to: 'se' }, { id: 'bottom', from: 'se', to: 'sw' }, { id: 'left', from: 'sw', to: 'nw' }], grain: [[2, 2.5], [10, 2.5]] };
      q.seams.push({ id: 'strip', a: [{ piece: 'strip', edges: ['top'], start: 'nw' }], b: [{ piece: 'front', edges: ['armhole'], start: 'underarm' }] });
      ok(has(U.review(p), 'blank-missing') && has(U.review(q), 'blank-missing') && !has(rA, 'blank-missing'), 'U29 a cuff by name, or a rectangle sewn on along one long edge, that does not say face or folded; Demo A (cuff folded, peplum hemmed), silent'); }
    ok(fire((p) => { p.units = 'in'; }, 'units') && fire((p) => { delete p.units; }, 'units') && calm('units'), 'U30 units that are not cm, or not there');
    ok(fire((p) => { delete p.pieces.front.lines; }, 'no-lengthen-line', 'warnings') && calm('no-lengthen-line', 'warnings'), 'U31 a bodice piece with no lengthen/shorten line');
    ok(fire((p) => { p.pieces.back.edges.find((e) => e.id === 'side').sa = 1; }, 'allowance-differs', 'warnings') && calm('allowance-differs', 'warnings'), 'U32 two sides of a seam with different allowances');
    ok(warns(rA, 'loose-edge') && calm('loose-edge', 'warnings'), 'U33 an edge in no seam and no finish (the cuff\'s inner long edge)'); }

  /* 5: cap ease. Demo A: armhole 43.16, cap 45.66 */
  { const p = A(); delete seam(p, 'sleeve_cap').ease; const e = get(U.review(p, prA()), 'cap-ease-missing'); ok(e && near(e.amount, 2.5, 0.01) && e.steps[0].op === 'ease' && e.steps[0].amount === 2.5 && !has(rA, 'cap-ease-missing'), 'U34 a set-in sleeve that does not state its cap ease: 2.5 cm found', e && e.amount);
    const q = A(); seam(q, 'sleeve_cap').ease = 7; ok(has(U.review(q, prA()), 'cap-ease') && !has(rA, 'cap-ease'), 'U35 7 cm of cap ease in a woven is outside 0 to 6');
    const k = prA(); k.cards.find((c) => c.role === 'other').card = knit40; ok(warns(U.review(A(), k), 'cap-ease-knit') && !warns(rA, 'cap-ease-knit'), 'U36 2.5 cm of cap ease in a knit sleeve is questioned (over 1.5)'); }

  /* 6: darts. Front: mouth (6.7, 43) to (11.7, 43), point at the bust point (9.2, 27); the piece is 24.5 wide */
  { const P = (fn) => { const p = blockA(); fn(p.pieces.front, p); return U.review(p, prA()); }, base = U.review(blockA(), prA());
    const wide = P((f) => { f.points.dart_side[0] = 12.7; f.points.dart_centre[0] = 5.7; }), e = get(wide, 'dart-wide');   // 7 of 24.5 cm is 28.6 %
    ok(e && near(e.amount, 7, 1e-6) && /24\.5 cm wide/.test(e.text) && !has(base, 'dart-wide'), 'U37 a dart 7 cm wide on a piece 24.5 cm wide (over a quarter); 5 cm, silent', e && e.text);
    const legs = P((f) => { f.points.dart_side[0] = 13.7; }), l = get(legs, 'dart-legs');   // hypot(4.5, 16) − hypot(2.5, 16)
    ok(l && near(Math.abs(l.amount), Math.hypot(4.5, 16) - Math.hypot(2.5, 16), 1e-6) && l.steps[0].op === 'true-dart' && !has(base, 'dart-legs'), 'U38 legs 4.3 mm apart', l && l.amount);
    ok(has(P((f) => { f.points.bust_point = [30, 27]; }), 'dart-outside') && !has(base, 'dart-outside'), 'U39 a point outside the piece');
    const edge = P((f) => { f.points.bust_point = [23, 30]; }), g = get(edge, 'dart-edge');   // the side seam runs (24.5, 22) to (23.5, 41.5): at y 30 it is at x 24.09, and it leans 1 in 19.5
    ok(g && near(g.amount, (24.5 - 8 / 19.5 - 23) * Math.cos(Math.atan(1 / 19.5)), 0.01) && !has(base, 'dart-edge'), 'U40 a point 1.1 cm from the side seam', g && g.amount);
    const tip = (xy, bust) => P((f) => { f.points.tip = xy; if (bust) f.points.bust_point = bust; f.darts[0].apex = 'tip'; });
    const off = get(tip([9.2, 33]), 'dart-off'); ok(off && near(off.amount, 6, 1e-6) && !has(tip([9.2, 30]), 'dart-off'), 'U41 a dart that ends 6 cm from the bust point; 3 cm, silent');
    const aim = get(tip([6.2, 39], [9.2, 37]), 'dart-aim');   // from the mouth's middle (9.2, 43): the dart runs (−3, −4), the bust point lies (0, −6): atan(3 / 4)
    ok(aim && near(aim.amount, (Math.atan(3 / 4) * 180) / Math.PI, 0.01) && !has(base, 'dart-aim'), 'U42 a dart pointing 36.9 degrees away from the bust point', aim && aim.amount);
    ok(warns(base, 'dart-to-point') && !warns(tip([9.2, 30]), 'dart-to-point') && !warns(U.review(blockA(), withMain(prA(), knit40)), 'dart-to-point'), 'U43 a dart sewn right up to the bust point of a close woven bodice is said; 3 cm short, or in a knit, silent'); }

  /* 7: the opening. Block A: waist 68 + 4 cm of ease, bust 88; no stretch */
  { const g = U.girths(blockA()); ok(near(g.waist, 72, 0.6) && near(g.bust, 2 * (24.5 + 23.5 - (1.5 * 21.05) / 41), 0.05) && g.pieces.join() === 'front,back', 'U44 the girths read off the block: waist 72.5, bust 94.4', JSON.stringify(g));
    const none = blockA(); delete seam(none, 'centre_back').note; const r = U.review(none, prA()), e = get(r, 'no-opening');
    ok(e && /waist is 72\.5 cm/.test(e.text) && /88\.0 cm/.test(e.text) && /centre back \(41\.0 cm\)/.test(e.text) && /hooks and eyes, snaps or lacing/.test(e.text) && /^closure seam=/.test(e.fix), 'U45 a close woven bodice with no opening: the waist cannot pass the bust; hooks, snaps or lacing proposed on the centre back or side seam', e && e.text);
    const st = blockA(); delete seam(st, 'centre_back').note; seam(st, 'centre_back').closure = 'hooks'; const rs = U.review(st, prA()); ok(!has(rs, 'no-opening') && !warns(rs, 'closure-in-note'), 'U46 with closure: hooks on the centre back, silent');
    ok(!has(U.review(blockA(), prA()), 'no-opening') && warns(U.review(blockA(), prA()), 'closure-in-note'), 'U47 "hooks and eyes" in the seam\'s note counts as an opening, and is said to belong on the seam');
    const bt = blockA(); Object.assign(seam(bt, 'centre_back'), { note: 'buttons down the back', closure: 'buttons', decorative: true }); const b2 = blockA(); Object.assign(seam(b2, 'centre_back'), { note: '', closure: 'buttons' });
    ok(has(U.review(bt, prA()), 'no-opening') && !has(U.review(b2, prA()), 'no-opening'), 'U48 decorative buttons are not an opening; working ones are');
    ok(!has(U.review(none, withMain(prA(), knit40)), 'no-opening'), 'U49 in a cloth that stretches 40 % the same bodice pulls on (72.5 cm stretches past 88)');
    const wb = U.review(B(), withMain(prB(), card('Stiff woven'))), eb = get(wb, 'no-opening');   // neck 43.4 cm, head 56
    ok(eb && /neck is 43\.4 cm/.test(eb.text) && /56\.0 cm/.test(eb.text) && !has(rB, 'no-opening'), 'U50 Demo B in a woven: the 43.4 cm neck cannot pass a 56 cm head; in its jersey (60 %), silent', eb && eb.text);
    const z = blockA(); seam(z, 'centre_back').note = 'Close it with a zipper.'; ok(warns(U.review(z, prA()), 'closure-zipper'), 'U51 a zipper is questioned'); }

  /* M5: cloth against design */
  { const r = U.review(A(), withMain(prA(), knit40)), w = get(r, 'ease-for-knit', 'warnings'), bust = 2 * (24.5 + 23.5 - (1.5 * 21.05) / 41);   // 94.45; −10 % of 88 is 79.2
    ok(w && near(w.amount, bust - 79.2, 0.1) && /by about 15\.[23] cm, to 79\.2 cm/.test(w.text) && /needs 11\.1 %/.test(w.text) && /gives 40 %/.test(w.text) && !warns(rA, 'ease-for-knit'), 'U52 THE GATE: the woven bodice with a 40 % stretch knit card: take the bust down by about 15.3 cm', w && w.text);
    const c15 = card('Soft knit', { stretch: { load_N_per_m: 98.1, warp_pct: 10, weft_pct: 15 } }), w15 = get(U.review(A(), withMain(prA(), c15)), 'ease-for-knit', 'warnings'), t = 1 - 1 / 1.075;   // half of 15 % stretch allows −7.0 %
    ok(w15 && near(w15.amount, bust - 88 * (1 - t), 0.1), 'U53 with 15 % stretch the reduction stops at half the stretch (−7.0 %, 12.6 cm)', w15 && w15.amount);
    const gB = U.girths(B()).bust, need = (88 / gB - 1) * 100, c12 = card('Soft knit', { stretch: { load_N_per_m: 98.1, warp_pct: 10, weft_pct: 12 } }), c5 = card('Stiff woven', { stretch: { load_N_per_m: 98.1, warp_pct: 3, weft_pct: 5 } });
    ok(near(gB, 88 * 0.9, 1) && warns(U.review(B(), withMain(prB(), c12)), 'stretch-tight') && has(U.review(B(), withMain(prB(), c5)), 'stretch-short') && !warns(rB, 'stretch-tight') && !has(rB, 'stretch-short') && need < 12, 'U54 the knit block (−10 %) in a card with 12 % stretch: too little left to move; with 5 %: it cannot reach, a hard error; in its own jersey, silent', `${gB} ${need}`);
    const st = U.review(A(), withMain(prA(), card('Stiff woven'))), ts = st.warnings.filter((x) => x.code === 'too-stiff');
    ok(ts.length === 2 && ts.map((x) => x.where.piece).join() === 'peplum_front,peplum_back' && /1\.8 to 1/.test(ts[0].text) && /78 %/.test(ts[0].text) && !warns(rA, 'too-stiff'), 'U55 a peplum gathered 1.8 to 1 in a stiff cloth (drape coefficient 78 %)', ts.map((x) => x.where.piece).join());
    const fl = run(blockA(), 'flounce piece=fl inner=40 depth=10 sweep=180'); ok(U.review(fl, withMain(prA(), card('Stiff woven'))).warnings.some((x) => x.code === 'too-stiff' && x.where.piece === 'fl') && !warns(U.review(fl, prA()), 'too-stiff'), 'U56 a flounce in a stiff cloth; in crepe, silent');
    ok(warns(rA, 'interface') && /Cuff, Front facing and Back facing/.test(get(rA, 'interface', 'warnings').text) && !warns(st, 'interface'), 'U57 cuff and facings in a limp cloth want interfacing; in a firm one, silent');
    const bias = run(blockA(), 'rect piece=tie width=30 height=30 grain=bias'); ok(warns(U.review(bias, withMain(prA(), card('Chiffon'))), 'bias-unstable') && !warns(U.review(bias, withMain(prA(), card('Stiff woven'))), 'bias-unstable') && warns(U.review(bias, withMain(prA(), card('Stiff woven'))), 'too-stiff'), 'U58 a bias piece in chiffon is unstable; in a stiff woven it is stable and too stiff');
    const nap = { ...prA(), stock: { main: { width_cm: 140, length_cm: 200, nap: true } } }, tu = A(); tu.pieces.back.grain.reverse(); ok(warns(U.review(tu, nap), 'nap') && !warns(U.review(A(), nap), 'nap') && !warns(U.review(tu, prA()), 'nap'), 'U59 a piece turned end for end on a cloth with a nap');
    const m = blockA(); seam(m, 'side').note = 'Overlock the edges together.'; ok(warns(U.review(m, prA()), 'machine') && !warns(rA, 'machine'), 'U60 a seam that asks for an overlocker');
    const kb = B(); for (const s of kb.seams) s.note = 'Narrow zigzag.'; ok(warns(rB, 'knit-stitch') && !warns(U.review(kb, prB()), 'knit-stitch'), 'U61 knit seams that name no stretch stitch');
    const fr = rA.warnings.filter((x) => x.code === 'fray'); ok(fr.length === 2 && /Ivory crepe/.test(fr[0].text) && /Ivory chiffon/.test(fr[1].text) && !warns(st, 'fray') === false && !warns(U.review(blockA(), withMain({ ...prA(), cards: [] }, card('Stiff woven'))), 'fray'), 'U62 a cloth that frays, and a sheer one, want enclosed or zigzagged seams; a firm woven, silent'); }

  /* asks and answers */
  { const pr = prA(), a = rA.asks.find((x) => x.code === 'peplum-shape'), list = U.answer(pr, a, 'rectangle', '2026-12-25T00:00:00Z');
    ok(pr.choices === undefined && list.length === 1 && list[0].id === 'peplum-shape' && list[0].choice === 'rectangle' && list[0].question === a.question && list[0].options.length === 2 && list[0].at === '2026-12-25T00:00:00Z', 'U63 an answer is a new list of choices; the project is not touched');
    const r = U.review(A(), { ...pr, choices: list }); ok(!r.asks.some((x) => x.code === 'peplum-shape') && r.asks.length === 6 && r.assumptions.length === 1 && r.assumptions[0].label === 'Gathered rectangle', 'U64 an answered question is not asked again; it is listed as assumed');
    ok(throws(() => U.answer(pr, a, 'circle')) && U.unanswer({ choices: list }, 'peplum-shape').length === 0 && U.answer({ choices: list }, a, 'shaped').length === 1, 'U65 an answer that is not offered is refused; answering again replaces; a choice can be taken back');
    ok(rA.asks.every((x) => x.default === undefined && x.options.length >= 2 && x.options.every((o) => o.id && o.label && o.consequence)) && rA.assumptions.length === 0, 'U66 no ask has a default, and every option says what follows from it');
    ok(!U.review(A(), withMain(prA(), knit40)).asks.some((x) => x.code === 'woven-ease') && !U.review(blockA(), prA()).asks.some((x) => /overlay|peplum|cap/.test(x.code)), 'U67 questions are asked only where they apply'); }
  { const all = [...rA.errors, ...rA.warnings, ...rB.warnings, ...rA.asks, ...rB.asks]; ok(all.every((x) => typeof x.text === 'string' && x.text.length > 20 && x.where && !/undefined|NaN|null/.test(x.text)), 'U68 every item has a whole sentence and a place'); }
}
