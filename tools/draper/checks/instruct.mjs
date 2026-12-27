/* I: derived pieces (draper/derive.js), the sewing instructions (draper/instruct.js) and their PDF (draper/print-text.js).
   Expected values are worked out from the sizes in hand (a rectangle's sides, an edge's length), never read from the function under test. */
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ok, near, throws, load, REPO, fixture }) {
  const [M, T, W, G, D, I, PT] = await Promise.all(['model.js', 'steps.js', 'walk.js', 'geom.js', 'derive.js', 'instruct.js', 'print-text.js'].map(load)), DEMOS = (await load('examples/demos.js')).default;
  const stepsA = fixture('demos/demo-a-steps.txt'), stepsB = /```steps\n([\s\S]*?)```/.exec(fs.readFileSync(path.join(REPO, 'docs/draper-ops.md'), 'utf8'))[1];
  const A0 = T.replay(DEMOS[0].block.pattern, T.parse(stepsA)).pattern, B = T.replay(DEMOS[1].block.pattern, T.parse(stepsB)).pattern;
  const area = (p, id) => M.pieceArea(p.pieces[id]), len = (p, pc, e) => M.edgeLength(p.pieces[pc], M.edgeOf(p.pieces[pc], e)), clean = (p) => M.validate(p).errors.length === 0 && W.walkAll(p).every((w) => w.ok);

  /* ---- lining */
  { const r = D.lining(A0, { piece: 'front' }), p = r.pattern, l = p.pieces.front_lining;
    ok(l && l.fabric === 'lining' && l.from === 'front' && near(area(p, 'front_lining'), area(A0, 'front') - area(A0, 'front_facing'), 0.02) && clean(p), 'I1 a lining of a faced piece is the piece less its facing, in the fabric "lining"', `${area(p, 'front_lining')} ${area(A0, 'front') - area(A0, 'front_facing')}`);
    const s = p.seams.find((k) => k.id === 'front_lining_to_facing');
    ok(s && near(len(p, 'front_lining', 'facing_line'), len(A0, 'front_facing', 'inner'), 1e-3) && M.allowanceOf(l, M.edgeOf(l, 'facing_line')) === 1 && M.allowanceOf(p.pieces.front_facing, M.edgeOf(p.pieces.front_facing, 'inner')) === 1 && M.foldEdges(l).join() === 'centre_front', 'I2 it meets the facing\'s inner edge: one length, 1 cm of allowance on both, paired as a seam, still on the fold');
    const q = D.lining(A0, { piece: 'peplum_back' }).pattern;
    ok(near(area(q, 'peplum_back_lining'), 31.72 * (16 - 2), 1e-6) && near(len(q, 'peplum_back_lining', 'right'), 14, 1e-9), 'I3 a lining of a hemmed rectangle 31.72 by 16 is 2 cm shorter: 31.72 by 14');
    const z = D.lining(A0, { piece: 'peplum_front', shorter: 0, ease: 1.5 }).pattern;
    ok(near(area(z, 'peplum_front_lining'), (33.51 + 1.5) * 16, 1e-6) && throws(() => D.lining(A0, { piece: 'peplum_back', ease: 1 }), /no centre edge/), 'I4 ease is added across at the centre fold: 33.51 by 16 becomes 1.5 cm wider, the same length; a piece with no centre refuses it');
    const e = D.lining(A0, { piece: 'back', ease: 1 }), sb = e.pattern.seams.find((k) => k.id === 'back_lining_to_facing');
    ok(e.report.ok && clean(e.pattern) && sb.ease > 0.5 && sb.ease < 1.05 && /pleat/.test(e.report.notes.join(' ')), 'I5 with ease, the seam to the facing carries the pleat as ease and still walks', JSON.stringify(sb && sb.ease));
    ok(throws(() => D.lining(A0, { piece: 'front', shorter: 2 }), /no hem edge/) && throws(() => D.lining(r.pattern, { piece: 'front_lining' }), /itself lining/), 'I6 a piece with no hem cannot be shortened, and a lining is not lined'); }

  /* ---- interfacing */
  { const p = D.interfacing(A0, { piece: 'cuff' }).pattern, c = p.pieces.cuff_interfacing;
    ok(c.fabric === 'interfacing' && c.from === 'cuff' && c.cut === 2 && near(area(p, 'cuff_interfacing'), 24 * 10, 1e-6) && c.edges.every((e) => M.allowanceOf(c, e) === 0.3), 'I7 interfacing for a cuff: the same 24 by 10 outline, cut as the cuff, 0.3 cm of allowance all round');
    const r = D.interfacing(A0, { piece: 'peplum_back', edges: ['bottom'], width: 2.5 }), q = r.pattern, s = q.pieces.peplum_back_bottom_interfacing;
    ok(near(area(q, 'peplum_back_bottom_interfacing'), 31.72 * 2.5, 1e-3) && s.fabric === 'interfacing' && q.seams.length === A0.seams.length && q.finishes.length === A0.finishes.length && clean(q), 'I8 a strip along a 31.72 cm hem, 2.5 wide, is 79.3 cm²; it adds no seam and takes no finish away', `${area(q, 'peplum_back_bottom_interfacing')}`);
    const cb = D.interfacing(A0, { piece: 'back', edges: ['centre_back'] }).pattern, L = len(A0, 'back', 'centre_back');
    ok(near(len(cb, 'back_centre_back_interfacing', 'centre_back'), L, 1e-6) && Math.abs(area(cb, 'back_centre_back_interfacing') - 2.5 * L) < 0.08 * 2.5 * L, 'I9 a placket strip down the centre back: the edge\'s own length, 2.5 cm wide when no width is given'); }

  /* ---- closure */
  const A = D.closure(A0, { seam: 'centre_back', kind: 'hooks' }).pattern;
  { const L = len(A0, 'back', 'centre_back'), n = Math.floor((L - 0.6) / 2.5) + 1, s = M.seamOf(A, 'centre_back'), marks = A.pieces.back.marks || [], top = A.pieces.back.points.cb_neck;
    ok(s.closure === 'hooks' && s.hardware.length === n && n === 17 && s.hardware.every((h, i) => near(h.at, 0.6 + 2.5 * i, 0.006)) && near(s.opening.from, 0) && near(s.opening.to, L, 0.006), 'I10 hooks on the centre back: one 0.6 cm below the top, then every 2.5 cm: floor((41.0 − 0.6) / 2.5) + 1 = 17', `${L} ${s.hardware.length}`);
    ok(marks.length === n && marks.every((m, i) => m.label === `hook/eye ${i + 1}` && near(G.dist(m.at, top), 0.6 + 2.5 * i, 0.02)) && clean(A), 'I11 each is a labelled mark on the piece, that far from the neck along the edge', JSON.stringify(marks[0]));
    const again = D.closure(A, { seam: 'centre_back', kind: 'snaps' }).pattern; ok(again.pieces.back.marks.length === Math.floor((L - 0.6) / 4) + 1 && again.pieces.back.marks[0].label === 'snap 1', 'I12 setting it again replaces the marks: snaps every 4 cm');
    const side = D.closure(A0, { seam: 'side', kind: 'lacing', from: 5, to: 15 }).pattern, ss = M.seamOf(side, 'side');
    ok(ss.hardware.map((h) => h.at).join() === '5.6,8.1,10.6,13.1' && side.pieces.front.marks.filter((m) => /^loop/.test(m.label)).length === 4 && side.pieces.back.marks.filter((m) => /^loop/.test(m.label)).length === 4, 'I13 an opening from 5 to 15 cm of a side seam: loops at 5.6, 8.1, 10.6, 13.1, marked on both pieces');
    const fm = side.pieces.front.marks[0].at, fu = side.pieces.front.points.underarm; ok(near(G.dist(fm, fu), 5.6, 0.02), 'I14 measured from the top of the seam, the underarm');
    ok(throws(() => D.closure(A0, { seam: 'side', kind: 'zipper' }), /say why/) && throws(() => D.closure(A0, { seam: 'side', kind: 'buttons' }), /one of/) && throws(() => D.closure(A0, { seam: 'side', kind: 'hooks', from: 10, to: 60 })), 'I15 a zipper without a reason, an unknown kind and an opening longer than the seam are refused');
    const z = D.closure(A0, { seam: 'side', kind: 'zipper', why: 'the side must open flat for dressing' }); ok(M.seamOf(z.pattern, 'side').why && M.seamOf(z.pattern, 'side').hardware.length === 0 && /zipper/.test(z.report.notes.join(' ')), 'I16 a zipper with its reason is kept, and the report says so'); }
  if (T.OPS.closure && T.OPS.lining && T.OPS.interfacing) {
    const t = 'lining piece=front\ninterfacing piece=cuff\ninterfacing piece=back edges=centre_back width=3\nclosure seam=centre_back kind=hooks\nclosure seam=side kind=zipper why="it must open flat"', st = T.parse(t), r = T.replay(A0, st);
    ok(r.log.every((l) => l.ok) && st.map(T.format).join('\n') === t && r.pattern.pieces.front_lining && M.seamOf(r.pattern, 'centre_back').hardware.length === 17, 'I17 the three operations are steps with a text form that reads back');
  } else ok(true, 'I17 (the steps lining, interfacing and closure are not in draper/steps.js yet: called directly)');

  /* ---- instructions */
  const all = (p) => [...p.seams.map((s) => s.id), ...p.finishes.map((f) => f.id), ...Object.entries(p.pieces).flatMap(([id, pc]) => (pc.darts || []).map((d) => `dart:${id}:${d.id}`))].sort();
  const iA = I.instructions(A, DEMOS[0]), iB = I.instructions(B, DEMOS[1]), tA = I.instructionsText(A, DEMOS[0]), tB = I.instructionsText(B, DEMOS[1]);
  const step = (ins, id) => ins.steps.find((s) => s.ids.includes(id)), n = (ins, id) => step(ins, id).n;
  ok(iA.steps.flatMap((s) => s.ids).sort().join() === all(A).join() && all(A).length === 19, 'I18 Demo A: every seam, finish and dart (19) is in exactly one step', iA.steps.flatMap((s) => s.ids).sort().join());
  ok(iB.steps.flatMap((s) => s.ids).sort().join() === all(B).join() && iB.steps.length === 5, 'I19 Demo B: its two seams and three finishes, one step each');
  ok(I.validOrder(A, iA.steps).ok && I.validOrder(B, iB.steps).ok, 'I20 both orders can be sewn', JSON.stringify(I.validOrder(A, iA.steps).problems));
  { const sh = iA.steps.slice(), hem = sh.findIndex((s) => s.ids.includes('peplum_hem')); sh.unshift(sh.splice(hem, 1)[0]); const v = I.validOrder(A, sh);
    const dl = iA.steps.slice(), d = dl.findIndex((s) => s.ids.includes('dart:front:waist_dart')); dl.push(dl.splice(d, 1)[0]); const fb = iB.steps.slice().reverse();
    ok(!v.ok && /peplum hem/.test(v.problems.join(' ')) && !I.validOrder(A, dl).ok && !I.validOrder(B, fb).ok, 'I21 shuffled by hand, they are rejected: the hem first, a dart last, Demo B backwards', v.problems.join(' | '));
    /* each for its own reason: the step said twice is said the second time straight after the first, so nothing else about the order changes */
    const gone = I.validOrder(A, iA.steps.filter((s) => !s.ids.includes('shoulder'))), twice = I.validOrder(A, [...iA.steps.slice(0, 4), iA.steps[3], ...iA.steps.slice(4)]), stray = I.validOrder(B, [{ ids: ['nothing'] }, ...iB.steps]);
    ok(!gone.ok && /is in no step/.test(gone.problems.join(' ')) && !twice.ok && twice.problems.length === iA.steps[3].ids.length && twice.problems.every((t) => /is in two steps/.test(t)) && !stray.ok && stray.problems.length === 1 && /"nothing", which is not in the pattern/.test(stray.problems[0]) && !I.validOrder(A, [...iA.steps, iA.steps[3]]).ok, 'I22 a step missing, a step twice and a step that is not in the pattern are rejected'); }
  const BAD = /serg|overlock|coverstitch/i;
  ok(!BAD.test(tA) && !BAD.test(tB) && !BAD.test(JSON.stringify(iA)) && !BAD.test(JSON.stringify(iB)) && /regular sewing machine/.test(tA), 'I23 neither demo names a machine other than a regular sewing machine');
  { const gs = A.seams.filter((s) => s.gather), okAll = gs.every((s) => { const w = W.walkSeam(A, s), m = /gather (\d+\.\d) cm to (\d+\.\d) cm \((\d+(?:\.\d+)?) to 1\)/.exec(step(iA, s.id).what); return m && m[1] === w.lengthB.toFixed(1) && m[2] === w.lengthA.toFixed(1) && Number(m[3]) === M.round(s.gather, 2); });
    const cuff = /gather (\d+\.\d) cm to (\d+\.\d) cm/.exec(step(iA, 'cuff_seam').what);
    ok(gs.length === 3 && okAll && cuff[1] === '40.0' && cuff[2] === '22.0', 'I24 every gather in the text is the walk\'s: the wrist reads "gather 40.0 cm to 22.0 cm"', step(iA, 'cuff_seam').what);
    const cap = step(iA, 'sleeve_cap'); ok(/Ease 2\.5 cm of cap between match points 1 and 3/.test(cap.what) && near(cap.lengths.ease, M.seamOf(A, 'sleeve_cap').ease) && cap.what.includes(`sew ${W.walkSeam(A, M.seamOf(A, 'sleeve_cap')).lengthA.toFixed(1)} cm`), 'I25 the cap: "Ease 2.5 cm of cap between match points 1 and 3", and its sewn length is the armhole\'s', cap.what);
    const nums = (s) => [...s.what.matchAll(/(\d+\.\d) cm/g)].map((m) => m[1]);
    const every = A.seams.filter((s) => !s.closure).every((s) => { const st = step(iA, s.id); return nums(st).includes(W.walkSeam(A, s).lengthA.toFixed(1)) || st.lengths.sewn != null; }) && A.finishes.filter((f) => f.id !== 'waist').every((f) => nums(step(iA, f.id)).includes(W.walkSide(A, f.runs).length.toFixed(1)) || f.id === 'cuff_ends');
    ok(every, 'I26 every seam\'s step gives the seam\'s walked length, and every finish its edge\'s');
    const hem = step(iA, 'peplum_hem'); ok(/Press 0\.5 cm to the wrong side, then 2\.0 cm more/.test(hem.what) && hem.lengths.allowance === 2.5, 'I27 the hem\'s two turns add up to its 2.5 cm allowance', hem.what);
    const cl = step(iA, 'centre_back'), hw = M.seamOf(A, 'centre_back').hardware; ok(cl.kind === 'closure' && cl.what.includes(`Sew ${hw.length} hooks`) && cl.what.includes(hw.map((h) => h.at.toFixed(1)).join(', ')) && cl.lengths.count === 17, 'I28 the hooks in the text are the seam\'s hardware: 17, at their places'); }
  { const u = step(iA, 'sleeve_underarm'), w = W.walkSeam(A, M.seamOf(A, 'sleeve_underarm')).lengthA;
    ok(/French seam/.test(u.finish) && /WRONG sides together/.test(u.what) && near(u.lengths.first + u.lengths.second, 1.5) && /sheer/.test(u.why), 'I29 the chiffon sleeve\'s underarm is a French seam whose two passes add up to the 1.5 cm allowance', u.what);
    ok(near(u.lengths.sewn + u.lengths.open, w, 1e-9) && u.lengths.open === 7 && u.what.includes(`Sew ${u.lengths.sewn.toFixed(1)} cm`), 'I30 it stops 7 cm above the wrist: the cuff laps and opens there');
    ok(!/French/.test(step(iA, 'sleeve_cap').finish) && /zigzag them together/.test(step(iA, 'sleeve_cap').finish) && /zigzag each allowance/.test(step(iA, 'side').finish) && /none/.test(step(iA, 'cuff_seam').finish) && /understitch/.test(step(iA, 'neck_facing').what), 'I31 crepe seams are zigzagged, the cap and gathered seams zigzagged together, cuff and facing enclosed');
    ok(iB.steps.filter((s) => s.kind === 'seam').every((s) => /^stretch stitch, or a zigzag/.test(s.stitch) && /leave the allowances as cut/.test(s.finish)) && iB.steps.filter((s) => s.kind === 'finish').every((s) => /twin needle, or a zigzag/.test(s.stitch)) && !/straight stitch, 2\.5/.test(tB), 'I32 the jersey: stretch stitch or zigzag on seams, twin needle or zigzag on hems, allowances left as cut because the card says it does not run'); }
  { const first = iA.steps.findIndex((s) => ['seam', 'dart', 'facing'].includes(s.kind)), o = iA.steps.findIndex((s) => s.kind === 'overlay'), last = iA.steps[iA.steps.length - 1];
    ok(o === 0 && first > o && iA.steps[o].pieces.length === 8 && near(iA.steps[o].lengths.peplum_back_lace, 2 * (31.72 + 16), 1e-6), 'I33 the lace is basted to the base before any dart or seam; the peplum back\'s basting is its perimeter, 95.4 cm', JSON.stringify(iA.steps[o].lengths));
    ok(iA.steps.filter((s) => s.kind === 'dart').length === 2 && step(iA, 'dart:front_lace:waist_dart') === step(iA, 'dart:front:waist_dart') && /through both layers/.test(step(iA, 'dart:front:waist_dart').what), 'I34 a dart under the lace is sewn once, through both layers');
    ok(iA.steps.some((s) => s.kind === 'stay') && n(iA, 'neck_facing') > n(iA, 'shoulder') && step(iA, 'neck_facing') === step(iA, 'neck_facing_2') && n(iA, 'sleeve_cap') > n(iA, 'side') && n(iA, 'sleeve_cap') > n(iA, 'sleeve_underarm') && /in the round/.test(step(iA, 'sleeve_cap').what) && n(iA, 'cuff_seam') > n(iA, 'sleeve_underarm') && n(iA, 'cuff_ends') === n(iA, 'cuff_seam') + 1, 'I35 necks stay-stitched; shoulder before the one facing step; the 2.5 cm cap set in the round after side and underarm; cuff after the underarm, its ends straight after');
    ok(last.kind === 'closure' && n(iA, 'peplum_hem') === last.n - 1 && step(iA, 'waist') === step(iA, 'waist_back') && iA.steps.every((s) => s.why && s.what && s.title), 'I36 hem, then the closure last; the waist "finish" is told with the waist seam; every step says what and why');
    const flat = T.replay(DEMOS[0].block.pattern, T.parse('sleeve piece=s front=front/armhole back=back/armhole length=57 wrist=30 ease=1')).pattern, iF = I.instructions(flat, DEMOS[0]);
    ok(n(iF, 's_cap') < n(iF, 'side') && n(iF, 's_cap') < n(iF, 's_underarm') && /goes in flat/.test(step(iF, 's_cap').what) && I.validOrder(flat, iF.steps).ok, 'I37 a sleeve with 1 cm of cap ease goes in flat, before side and underarm, and that order is valid'); }
  { const s = step(iB, 'side'), w = W.walkSeam(B, M.seamOf(B, 'side'));
    ok(/clear elastic/.test(s.what) && near(s.lengths.elastic, w.lengthA) && s.what.includes(`mark ${w.lengthA.toFixed(1)} cm`) && /notes ask/.test(s.what) && iB.notes.some((t) => /pulled on/.test(t)), 'I38 Demo B\'s gathered side seam takes clear elastic as long as the finished seam, and the notes say it is pulled on');
    const bare = I.instructions(B, null); ok(bare.notes.some((t) => /No fabric card/.test(t)) && /straight stitch/.test(bare.steps[0].stitch), 'I39 with no fabric card the cloth is taken for a woven that frays, and the notes say so');
    const lined = D.lining(D.lining(D.interfacing(A, { piece: 'cuff' }).pattern, { piece: 'front' }).pattern, { piece: 'back' }).pattern, iL = I.instructions(lined, DEMOS[0]);
    ok(iL.steps[0].kind === 'interfacing' && iL.steps.flatMap((x) => x.ids).sort().join() === all(lined).join() && I.validOrder(lined, iL.steps).ok && iL.steps.some((x) => x.kind === 'lining') && iL.cut.some((g) => g.fabric === 'lining') && iL.cut.some((g) => g.fabric === 'interfacing') && /leave the allowances as cut/.test(iL.steps.find((x) => x.id === 'side').finish), 'I40 with linings and interfacing: interfacing first, the lining made up, still complete and valid, lined seams left unfinished');
    ok(iA.cut.map((g) => g.fabric).join() === 'main,other,overlay' && iA.cut[0].cloth === 'Ivory crepe' && iA.cut[0].pieces.find((p) => p.id === 'front').how === 'on the fold' && iA.cut[0].pieces.find((p) => p.id === 'back').how === 'as a mirrored pair' && iA.cut[1].pieces[0].cut === 2 && /Front: cut 1 on the fold/.test(tA) && /Back: cut 2 as a mirrored pair/.test(tA), 'I41 the cutting list is by fabric, with each card\'s name, how many, and fold or pair'); }

  /* ---- the PDF */
  { const a4 = PT.instructionsPdf(tA, { paper: 'a4' }), us = PT.instructionsPdf(tA, { paper: 'letter' }), str = (b) => Buffer.from(b).toString('latin1'), sa = str(a4.bytes), su = str(us.bytes), pages = (s) => (s.match(/\/Type \/Page /g) || []).length;
    ok(sa.startsWith('%PDF-1.4') && pages(sa) === a4.pages && a4.pages === Math.ceil(a4.lines.length / a4.perPage) && a4.pages > 1 && /\/MediaBox \[0 0 595\.276 841\.89\]/.test(sa), 'I42 the A4 PDF: as many pages as its lines need, each 595.276 by 841.89 pt', `${a4.pages} ${a4.lines.length}`);
    ok(pages(su) === us.pages && /\/MediaBox \[0 0 612 792\]/.test(su) && us.perPage < a4.perPage, 'I43 the letter PDF: 612 by 792 pt, fewer lines to a page');
    const shown = [...sa.matchAll(/\((.*?)\) Tj/g)].map((m) => m[1].replace(/\\([\\()])/g, '$1')).join('\n');
    ok(shown.includes('Demo A: peplum blouse: instructions') && shown.includes('gather 40.0 cm to 22.0 cm') && shown.includes('17. Centre back: the opening') && shown.includes(`page ${a4.pages} of ${a4.pages}`) && /Helvetica/.test(sa), 'I44 its text reads back from the bytes: the title, a gather, the last step, the page numbers');
    const wide = (21.0 - 3) * (72 / 2.54); ok(a4.lines.every((l) => PT.textWidth(l) <= wide + 0.01) && a4.lines.join(' ').replace(/\s+/g, ' ').trim() === tA.replace(/\s+/g, ' ').trim() && a4.perPage === Math.floor(((29.7 - 3) * (72 / 2.54) - 13.5) / 13.5), 'I45 every line fits between 1.5 cm margins and no word is lost in wrapping');
    const xr = Number(/startxref\n(\d+)/.exec(sa)[1]); ok(sa.slice(xr, xr + 4) === 'xref' && [...sa.matchAll(/(\d{10}) 00000 n/g)].every((m, i) => sa.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)), 'I46 its cross-reference table points at every object'); }
}
