#!/usr/bin/env node
/* verify-draper.mjs — the gate for /draper.

     node tools/draper/verify-draper.mjs                    part one (Node) and part two (Chromium)
     node tools/draper/verify-draper.mjs --no-browser       part one only, about two seconds
     node tools/draper/verify-draper.mjs --only=hands       one part of part two: hands, projects, page; --shots=<dir> keeps its pictures
     node tools/draper/verify-draper.mjs --negative-control every mutant below must turn a check it names red
     node tools/draper/verify-draper.mjs --page-control     the same for faults in the page

   Expected values are written down here or worked out from the shape in hand (a square, a triangle, a quarter circle), never
   read from the function under test. Part one covers: F format, G plane geometry, O operations, W seam walk, C construction
   order, P print, S Seamly2D, V privacy. Part two (B) drives the real page: pencil through CDP pen events, fingers through touch. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { wayOut, committed } from './privacy.mjs';
import { hands } from './checks-hands.mjs';
import { projects } from './checks-projects.mjs';
import { enter, toTab } from './e2e/nav.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..'), args = process.argv.slice(2);
const flag = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3) || null, ONLY = flag('only'), SHOTS = flag('shots');
const SRC = process.env.DRAPER_SRC || path.join(REPO, 'draper');      // the negative control points this at a mutated copy
const results = [];
const ok = (cond, name, more = '') => { results.push({ name, ok: !!cond }); if (!cond || !process.env.DRAPER_QUIET) console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${more !== '' && !cond ? `  [${more}]` : ''}`); return !!cond; };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const nearP = (p, q, tol = 1e-6) => p && q && Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol;
const throws = (f, re) => { try { f(); return false; } catch (e) { return e.name === 'DraperError' && (!re || re.test(e.message)); } };

async function partOne() {
  const load = (n) => import(pathToFileURL(path.join(SRC, n)).href);
  const [G, M, O, W, C, P, S, F] = await Promise.all(['geom.js', 'model.js', 'ops.js', 'walk.js', 'order.js', 'print.js', 'seamly.js', 'formula.js'].map(load));
  const text = fs.readFileSync(path.join(REPO, 'draper/examples/bodice.json'), 'utf8'), bodice = () => M.parse(text);
  const passes = (p) => W.walkAll(p).every((w) => w.ok), lengths = (p) => Object.fromEntries(W.walkAll(p).map((w) => [w.id, [w.lengthA, w.lengthB]]));
  const area = (p, id) => M.pieceArea(p.pieces[id]), cloth = (pc) => M.pieceArea(pc) - (pc.darts || []).reduce((s, d) => { const f = M.dartInfo(pc, d); return s + Math.abs(G.cross(G.sub(f.from, f.apex), G.sub(f.to, f.apex))) / 2; }, 0);
  const seam = (id, a, b, o = {}) => ({ id, a: [a], b: [b], ...o }), run = (piece, edges, start) => ({ piece, edges, start });
  const square = (x = {}) => ({ name: 'Square', cut: 1, sa: 1, points: { nw: [0, 0], ne: [10, 0], se: [10, 10], sw: [0, 10] }, edges: [{ id: 'top', from: 'nw', to: 'ne' }, { id: 'right', from: 'ne', to: 'se' }, { id: 'bottom', from: 'se', to: 'sw' }, { id: 'left', from: 'sw', to: 'nw' }], grain: [[2, 8], [2, 2]], ...x });
  const pat = (pieces, seams = [], finishes = []) => ({ format: 'draper', version: 1, name: 'T', units: 'cm', measurements: {}, pieces, seams, finishes });
  const two = () => pat({ p: square(), q: square({ name: 'Partner', place: [20, 0] }) }, [seam('side', run('p', ['right'], 'ne'), run('q', ['left'], 'nw')), seam('hem', run('p', ['bottom'], 'se'), run('q', ['top'], 'nw'))]);

  /* ---- F: the format */
  ok(M.validate(bodice()).errors.length === 0 && M.validate(bodice()).warnings.length === 0, 'F1 the bodice is a valid pattern, with nothing to warn about');
  ok(M.stringify(bodice()) === text && M.stringify(M.parse(M.stringify(bodice()))) === text, 'F2 writing a pattern and reading it back gives the same text');
  ok(text.split('\n').every((l) => l.length <= 160), 'F3 the text is laid out for reading: no line over 160 characters');
  const broke = (f, re) => { const p = bodice(); f(p); const { errors } = M.validate(p); return errors.some((e) => re.test(e)); };
  ok(broke((p) => { delete p.pieces.front.points.underarm; }, /"underarm" is not a point/), 'F4 a missing point is named');
  ok(broke((p) => { p.pieces.front.edges.splice(2, 1); }, /ends at "shoulder_tip" but the next edge "side" starts at "underarm"/), 'F5 a gap in the outline is named');
  ok(broke((p) => { p.seams[1].a[0].start = 'cf_neck'; }, /not an end of its first edge/), 'F6 a run that starts at the wrong point is named');
  ok(broke((p) => { p.finishes[2].runs[0].edges = ['waist_centre', 'side']; }, /does not follow/), 'F7 a run that jumps an edge is refused');
  ok(!broke(() => {}, /./) && M.runSteps(bodice(), bodice().finishes[2].runs[0]).length === 2, 'F8 a run steps over a dart mouth');
  ok(broke((p) => { p.seams[0].a[0].edges = ['waist_mouth']; p.seams[0].a[0].start = 'dart_side'; }, /mouth of a dart/), 'F9 a dart mouth may not be sewn into a seam');
  ok(broke((p) => { p.version = 2; }, /version 2; this page reads version 1/) && throws(() => M.parse('{ nope'), /not valid JSON/), 'F10 a newer file and a damaged one are refused');
  ok(broke((p) => { p.pieces.back.edges[1].id = 'neck'; }, /two edges are called "neck"/) && broke((p) => { p.pieces.back.edges[0].curve.push([1, 1]); }, /curve must list/), 'F11 doubled edge names and half a curve are refused');

  /* ---- G: plane geometry */
  const quarter = G.arcChain([0, 0], 10, 0, Math.PI / 2);
  ok(near(G.chainLength(quarter), 5 * Math.PI, 0.005) && near(G.segLength([[0, 0], [3, 4]]), 5), 'G1 lengths: a 3-4-5 line and a quarter circle');
  const [q1, q2] = G.chainSplit(quarter, 4); ok(near(G.chainLength(q1), 4, 1e-8) && near(G.chainLength(q2), G.chainLength(quarter) - 4, 1e-8), 'G2 a curve cut at 4 cm gives a 4 cm part and the rest');
  ok(near(G.chainNearest(quarter, [20, 20]).at, G.chainLength(quarter) / 2, 1e-5), 'G3 the nearest place on a quarter circle to its diagonal is its middle');
  ok(near(G.polyArea([[0, 0], [10, 0], [10, 10], [0, 10]]), 100) && nearP(G.rotate([1, 0], [0, 0], Math.PI / 2), [0, 1]), 'G4 area and rotation have the documented sense');

  /* ---- O: operations */
  const all = {};
  const go = (name, f, p, a) => { const before = JSON.stringify(p), r = f(p, a); all[name] = JSON.stringify(p) === before && M.validate(r.pattern).errors.length === 0; return r; };
  { // slash and spread
    const r = go('spread', O.slashSpread, two(), { piece: 'p', line: [[-5, 5], [15, 5]], amount: 3 }), b = G.bounds(M.outlinePoly(r.pattern.pieces.p));
    ok(near(area(r.pattern, 'p'), 130) && near(b.h, 13) && near(b.w, 10), 'O1 a 10 cm square spread 3 cm across the middle is 10 by 13');
    ok(r.pattern.pieces.p.edges.length === 4, 'O2 straight sides stay one edge each');
    ok(!r.report.ok && r.report.broken.length === 1 && r.report.broken[0].seam === 'side' && /30\.0 mm/.test(r.report.broken[0].what), 'O3 the side that got 3 cm longer is reported, the hem is not', JSON.stringify(r.report.broken));
    const s = O.slashSpread(two(), { piece: 'p', from: { edge: 'top', at: 3 }, to: { edge: 'bottom', at: 2 }, amount: 2 }), cut = Math.hypot(10, 5);
    ok(near(area(s.pattern, 'p'), 100 + 2 * cut, 1e-6), 'O4 a slanted slash adds the length of the cut times the spread');
    const t = O.slashSpread(two(), { piece: 'p', line: [[-5, 5], [15, 5]], amount: -2 }); ok(near(area(t.pattern, 'p'), 80), 'O5 a negative spread overlaps: 10 by 8');
    const f = O.slashSpread(pat({ p: square({ fold: 'left' }) }), { piece: 'p', line: [[-5, 5], [15, 5]], amount: 3 }).pattern.pieces.p; ok(f.fold === 'left' && near(M.edgeLength(f, M.edgeOf(f, 'left')), 13), 'O6 a fold that is lengthened is still one fold');
  }
  { // slash and pivot about a hinge
    const r = go('hinge', O.slashPivot, two(), { piece: 'p', open: { edge: 'top', at: 5 }, hinge: { edge: 'bottom', at: 5 }, opening: 2 }), w = lengths(r.pattern), ang = 2 * Math.asin(1 / 10);
    ok(near(w.hem[0], 10, 1e-9) && near(r.report.opening, 2, 1e-9), 'O7 pivoting at the hem opens the top 2 cm and keeps the hem at 10');
    ok(near(area(r.pattern, 'p'), 100 + 50 * Math.sin(ang), 1e-6), 'O8 the piece grows by the triangle that opened');
    ok(r.report.ok && r.report.broken.length === 0, 'O9 the side and the hem still match their partners');
    ok(throws(() => O.slashPivot(two(), { piece: 'p', open: { edge: 'top', at: 5 }, hinge: { edge: 'top', at: 5 }, opening: 2 }), /same point/), 'O10 a slash with no length is refused');
  }
  { // the dart transfer
    const p = bodice(), was = lengths(p), cl = cloth(p.pieces.front), a0 = M.dartInfo(p.pieces.front, p.pieces.front.darts[0]).angle;
    for (const [i, to] of [{ edge: 'side', at: 5 }, { edge: 'shoulder', at: 6 }, { edge: 'armhole', at: 8 }, { edge: 'neck', at: 4 }].entries()) {
      const r = go(`transfer${i}`, O.slashPivot, p, { piece: 'front', dart: 'waist_dart', to }), f = r.pattern.pieces.front, now = lengths(r.pattern), d = f.darts[0], inf = M.dartInfo(f, d);
      ok(r.report.ok && passes(r.pattern) && Object.keys(was).every((k) => near(now[k][0], was[k][0], 1e-9) && near(now[k][1], was[k][1], 1e-9)), `O11.${i} waist dart to the ${to.edge}: every seam keeps its length and the walk passes`);
      ok(f.darts.length === 1 && near(Math.abs(inf.angle), Math.abs(a0), 1e-9) && near(inf.legFrom, inf.legTo, 1e-9) && near(cloth(f), cl, 1e-6), `O12.${i} … the dart has the same angle, equal legs, and the cloth has the same area`);
      ok(nearP(f.points.cf_neck, [0, 7.5]) && nearP(f.points.cf_waist, [0, 43]), `O13.${i} … the fold did not move`);
      const back = O.slashPivot(r.pattern, { piece: 'front', dart: d.id, to: { point: f.points.dart_centre ? 'dart_centre' : 'dart_side' } }).pattern.pieces.front;
      ok(back.darts.length === 1 && near(M.pieceArea(back), M.pieceArea(p.pieces.front), 1e-6) && nearP(back.points.side_waist, p.pieces.front.points.side_waist, 1e-6), `O14.${i} … and moving it back restores the piece`);
    }
    const h = O.slashPivot(p, { piece: 'front', dart: 'waist_dart', to: { edge: 'side', at: 5 }, fraction: 0.4 }).pattern.pieces.front, sum = h.darts.map((d) => Math.abs(M.dartInfo(h, d).angle));
    ok(h.darts.length === 2 && near(sum[0] + sum[1], Math.abs(a0), 1e-9) && sum.some((x) => near(x, 0.4 * Math.abs(a0), 1e-9)), 'O15 moving 40 % leaves two darts whose angles add up to the old one');
    const o = O.closeDart(p, { piece: 'front', dart: 'waist_dart', into: { edge: 'side', at: 5 } }); ok(!o.pattern.pieces.front.darts.length && !o.report.ok && o.report.broken.some((b) => b.seam === 'side'), 'O16 folding the dart out into an open side seam says that the side seam no longer matches');
    ok(throws(() => O.slashPivot(p, { piece: 'front', dart: 'waist_dart', to: { edge: 'waist_mouth', at: 1 } }), /mouth of a dart/), 'O17 a dart cannot be moved onto its own mouth');
    const n = O.slashPivot(p, { piece: 'front', dart: 'waist_dart', to: { edge: 'side', at: 5 } }).pattern.pieces.front.edges.flatMap((e) => (e.notches || []).map((k) => [k.id, e.id, k.at])); ok(n.some(([i, e, at]) => i === 'fs1' && e === 'side_2' && near(at, 5)), 'O18 a notch past the slash is carried to the second part of the edge');
  }
  { // darts
    const p = two(), r = go('open', O.openDart, p, { piece: 'p', at: { edge: 'bottom', at: 5 }, apex: [5, 4], width: 2 }), f = r.pattern.pieces.p;
    ok(near(lengths(r.pattern).hem[0], 8, 1e-9) && near(M.pieceArea(f), 100, 1e-9) && r.report.broken.some((b) => b.seam === 'hem' && /20\.0 mm too long/.test(b.what)), 'O19 a 2 cm dart in the hem makes the hem sew 2 cm shorter, and says so', JSON.stringify(r.report.broken));
    const c = go('close', O.closeDart, r.pattern, { piece: 'p', dart: f.darts[0].id }); ok(near(lengths(c.pattern).hem[0], 10, 1e-9) && passes(c.pattern) && !c.pattern.pieces.p.darts, 'O20 letting it out again gives the 10 cm hem back');
    const u = JSON.parse(JSON.stringify(r.pattern)); u.pieces.p.points[f.darts[0].apex] = [4, 4]; const t = go('trueDart', O.trueDart, u, { piece: 'p', dart: f.darts[0].id }), i = M.dartInfo(t.pattern.pieces.p, t.pattern.pieces.p.darts[0]); ok(near(i.legFrom, i.legTo, 1e-9) && !near(M.dartInfo(u.pieces.p, u.pieces.p.darts[0]).legFrom, i.legFrom, 0.01), 'O21 truing a dart makes its legs equal');
    ok(throws(() => O.openDart(p, { piece: 'p', at: { edge: 'bottom', at: 0.5 }, apex: [5, 4], width: 2 }), /does not fit/) && throws(() => O.openDart(p, { piece: 'p', at: { edge: 'bottom', at: 5 }, apex: [50, 4], width: 2 }), /outside/), 'O22 a dart that does not fit, or points outside, is refused');
  }
  { // split and merge
    const p = bodice(), r = go('split', O.splitPiece, p, { piece: 'front', from: { edge: 'armhole', at: 9 }, to: { dart: 'waist_dart' }, seam: 'princess' }), [a, b] = r.report.pieces, w = W.walkSeam(r.pattern, M.seamOf(r.pattern, 'princess'));
    ok(r.report.ok && near(w.mismatch, 0, 1e-9) && w.notches.length === 1 && w.notches[0].ok, 'O23 a cut from the armhole into the dart makes a seam whose sides match, dart legs included');
    ok(near(area(r.pattern, a) + area(r.pattern, b), cloth(p.pieces.front), 1e-3) && near(w.lengthA, Math.hypot(2.5, 16) + G.dist(p.pieces.front.points.bust_point, O.placePoint(p.pieces.front, { edge: 'armhole', at: 9 })), 1e-6), 'O24 the two parts add up to the cloth of the whole, and the seam is a leg plus the cut');
    ok(!r.pattern.pieces[a].darts && !r.pattern.pieces[b].darts && [a, b].filter((x) => M.foldEdges(r.pattern.pieces[x]).length).length === 1, 'O25 the dart is gone into the seam and only one part keeps the fold');
    ok(passes(r.pattern) && r.pattern.finishes.find((f) => f.id === 'armhole').runs.length === 3, 'O26 the armhole now runs over three pieces and every seam still walks');
    const s = O.splitPiece(two(), { piece: 'p', line: [[-1, 4], [11, 4]], seam: 'yoke' }), m = go('merge', O.mergePieces, s.pattern, { seam: 'yoke' }), id = m.report.piece;
    ok(passes(s.pattern) && s.pattern.seams[0].a.length === 2, 'O27 a yoke cut leaves the side seam whole on its partner: one side now runs over two pieces');
    ok(near(area(m.pattern, id), 100, 1e-9) && m.pattern.pieces[id].edges.length === 4 && passes(m.pattern) && m.pattern.seams[0].a.length === 1 && Object.keys(m.pattern.pieces).length === 2, 'O28 merging along the cut gives the square back, edges, seams and all', JSON.stringify(m.pattern.pieces[id].edges.map((e) => e.id)));
    const sh = go('mergeFlip', O.mergePieces, bodice(), { seam: 'side' }); ok(near(area(sh.pattern, 'front'), area(p, 'front') + area(p, 'back'), 1e-6) && sh.report.notes.some((n) => /turned over/.test(n)) && M.validate(sh.pattern).warnings.length === 0, 'O29 front and back merge at the side without overlapping: the areas add up', JSON.stringify([area(sh.pattern, 'front'), M.validate(sh.pattern)]));
    ok(passes(sh.pattern) && sh.pattern.finishes[2].runs.length === 1 && sh.pattern.seams[0].a[0].piece === sh.pattern.seams[0].b[0].piece, 'O30 … the shoulder now joins the piece to itself and the waist is one run');
    const cb = go('mergeMirror', O.mergePieces, bodice(), { seam: 'centre_back' }).pattern.pieces.back; ok(cb.fold === 'centre_back' && cb.cut === 1 && !cb.mirror, 'O31 a centre back seam merged is a centre back fold');
    ok(throws(() => O.splitPiece(p, { piece: 'front', from: { edge: 'side', at: 17 }, to: { edge: 'centre_front', at: 5 } }), /through the dart/), 'O32 a cut across a dart is refused');
    ok(throws(() => O.mergePieces(p, { seam: 'nope' }), /No seam/), 'O33 an unknown seam is refused by name');
  }
  { // true a seam
    const p = bodice(); p.pieces.back.points.side_waist = [22.4, 41.4]; ok(!W.walkSeam(p, p.seams[1]).lengthOk, 'O34 (the side seam is pulled 9 mm out)');
    const r = go('trueSeam', O.trueSeam, p, { seam: 'side', match: 'a' }), w = W.walkSeam(r.pattern, r.pattern.seams[1]), cs = W.cornerSums(r.pattern, r.pattern.seams[1]);
    ok(near(w.mismatch, 0, 1e-6) && near(w.lengthA, lengths(bodice()).side[0], 1e-9), 'O35 truing makes side b the length of side a, which does not change');
    ok(near(cs.start, 180, 0.6) && near(cs.end, 180, 0.6), 'O36 the armhole and the waist run straight on across the seam', JSON.stringify(cs));
    const c = bodice(); c.seams.push(seam('arm', run('front', ['armhole'], 'shoulder_tip'), run('back', ['armhole'], 'shoulder_tip'))); const t = O.trueSeam(c, { seam: 'arm', match: 'average', blend: false }), k = W.walkSeam(t.pattern, M.seamOf(t.pattern, 'arm')), k0 = W.walkSeam(c, M.seamOf(c, 'arm')); ok(near(k.mismatch, 0, 1e-6) && near(k.lengthA, (k0.lengthA + k0.lengthB) / 2, 1e-6), 'O37 two curves meet half-way');
  }
  { // seam allowance
    const sq = square(); ok(near(G.polyArea(O.cutLine(sq)), 144, 1e-9) && O.cutLine(sq).length === 4, 'O38 a 10 cm square with 1 cm all round is cut as a 12 cm square');
    ok(near(G.polyArea(O.cutLine(square({ fold: 'left' }))), 132, 1e-9), 'O39 a fold has no allowance: 11 by 12');
    const r = go('allowance', O.addSeamAllowance, two(), { piece: 'p', edge: 'bottom', width: 3 }); ok(near(G.polyArea(O.cutLine(r.pattern.pieces.p)), 12 * 14, 1e-9), 'O40 3 cm on the hem alone: 12 by 14');
    const L = square(); L.points = { nw: [0, 0], ne: [10, 0], se: [10, 10], a: [5, 10], b: [5, 5], c: [0, 5] }; L.edges = ['nw-ne', 'ne-se', 'se-a', 'a-b', 'b-c', 'c-nw'].map((k) => { const [f, t] = k.split('-'); return { id: k, from: f, to: t }; }); ok(near(G.polyArea(O.cutLine(L)), 75 + 40 + 4, 1e-9), 'O41 an L shape: the inside corner closes up, the outside ones are square');
    const curved = square(); curved.edges[1].curve = [[7, 3], [7, 7]]; const cut = O.cutLine(curved, 0.001), chain = M.edgeChain(curved, curved.edges[1]), mids = cut.filter((q) => q[1] > 1 && q[1] < 9 && q[0] > 6); ok(mids.length > 5 && mids.every((q) => near(G.chainNearest(chain, q).d, 1, 0.003)), 'O42 along a curve the cutting line stays 1 cm away');
    const f = bodice().pieces.front, d = f.darts[0], i = M.dartInfo(f, d), k = O.dartCap(f, d), leg = G.unit(G.sub(i.from, i.apex)), v = G.sub(k, i.from), folded = G.add(i.from, G.sub(G.mul(leg, 2 * G.dot(v, leg)), v)); ok(G.chainNearest(M.edgeChain(f, M.edgeOf(f, 'waist_side')), folded).d < 0.02, 'O43 with the dart folded, the peak of its mouth lies on the waist seam');
  }
  { const p = two(), r = go('addSeam', O.addSeam, pat({ p: p.pieces.p, q: p.pieces.q }), { a: { piece: 'p', edge: 'right' }, b: { piece: 'q', edge: 'left' } }), s = r.pattern.seams[0]; ok(s.a[0].start === 'ne' && s.b[0].start === 'nw', 'O44 two upright edges are paired top to top'); const x = O.addSeam(bodice(), { id: 'again', a: { piece: 'front', edge: 'shoulder' }, b: { piece: 'back', edge: 'shoulder' }, ease: 0.4 }).pattern.seams.pop(); ok(x.a[0].start === 'neck_point' && x.b[0].start === 'neck_point', 'O45 two shoulders are paired neck to neck'); }
  go('movePoint', O.movePoint, bodice(), { piece: 'front', point: 'underarm', to: [25, 22] }); go('curve', O.toggleCurve, bodice(), { piece: 'front', edge: 'side' }); go('removeSeam', O.removeSeam, bodice(), { seam: 'side' });
  ok(Object.values(all).every(Boolean), `O46 every operation leaves its input untouched and its output valid (${Object.keys(all).length} runs)`, Object.keys(all).filter((k) => !all[k]).join());
  { const mv = O.movePoint(bodice(), { piece: 'front', point: 'shoulder_tip', to: [19.2, 4.4] }); ok(mv.report.broken.length === 1 && mv.report.broken[0].seam === 'shoulder', 'O47 a point dragged 5 mm along the shoulder reports the shoulder'); }

  /* ---- W: the seam walk */
  const pull = (d, o = {}) => { const p = two(); p.pieces.q.points.sw = [0, 10 + d]; p.pieces.q.points.se = [10, 10 + d]; Object.assign(p.seams[0], o); return W.walkSeam(p, p.seams[0]); };
  ok(pull(0.3).ok && !pull(0.301).ok && !pull(-0.301).ok && near(pull(0.5).mismatch, 0.5), 'W1 3 mm passes; just over 3 mm, either way, is flagged');
  ok(pull(0.5, { ease: 0.5 }).ok && !pull(0, { ease: 0.5 }).ok, 'W2 ease is expected: 5 mm of it present passes, missing is flagged');
  { const p = two(); p.pieces.p.edges[1].notches = [{ id: 'n1', at: 4 }]; p.pieces.q.edges[3].notches = [{ id: 'm1', at: 6 }]; p.seams[0].notches = [['n1', 'm1']]; const w = W.walkSeam(p, p.seams[0]); ok(w.ok && near(w.notches[0].posA, 4) && near(w.notches[0].posB, 4), 'W3 a notch is measured from the start of the walk, whichever way the outline runs');
    p.pieces.q.edges[3].notches[0].at = 5.6; const x = W.walkSeam(p, p.seams[0]); ok(!x.ok && x.lengthOk && near(x.notches[0].off, 0.4), 'W4 notches 4 mm apart are flagged though the lengths match'); p.seams[0].notches = [['n1', 'gone']]; ok(W.walkSeam(p, p.seams[0]).problems.some((t) => /"gone" is not on side b/.test(t)), 'W5 a missing notch is named'); }
  ok(near(W.insideAngle(square(), 'ne'), 90) && near(W.insideAngle({ ...square(), edges: square().edges.map((e) => ({ id: e.id, from: e.to, to: e.from })).reverse() }, 'ne'), 90), 'W6 a corner of a square is 90 degrees whichever way round it is drawn');

  /* ---- D: the format document */
  { const doc = fs.readFileSync(path.join(REPO, 'docs/draper-format.md'), 'utf8'), all = [...doc.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1]);
    ok(all.length === 2 && all.every((t) => M.validate(M.parse(t)).warnings.length === 0), 'D1 both patterns in the format document open without a warning'); ok(all[1] + '\n' === fs.readFileSync(path.join(REPO, 'draper/examples/bodice.json'), 'utf8'), 'D2 the worked example is the bodice file, word for word'); }

  /* ---- D: deleting and pulling with the pencil */
  { const b = bodice(), w = lengths(b), r = O.deletePoint(b, { piece: 'front', point: 'bust_point' }), f = r.pattern.pieces.front; const mouth = M.dartInfo(b.pieces.front, b.pieces.front.darts[0]).width;
    ok(!f.darts && !f.points.bust_point && r.report.darts.join() === 'waist_dart' && near(M.pieceArea(f), M.pieceArea(b.pieces.front)), 'D10 deleting a dart point closes the dart and changes nothing else of the outline'); const waist = r.pattern.finishes.concat(r.pattern.seams).find((q) => q.id === 'waist'), L = W.walkSide(r.pattern, (waist.runs || waist.a).filter((q) => q.piece === 'front')).length, L0 = W.walkSide(b, (b.finishes.find((q) => q.id === 'waist') || b.seams.find((q) => q.id === 'waist')).runs.filter((q) => q.piece === 'front')).length; ok(near(L - L0, mouth, 1e-9), 'D11 the waist takes the dart\'s width back', `${L} ${L0} ${mouth}`); ok(r.report.ok && JSON.stringify(lengths(r.pattern)) === JSON.stringify(w), 'D12 and the seams still walk');
    ok(JSON.stringify(O.deletePoint(b, { piece: 'front', point: 'dart_side' }).pattern) === JSON.stringify(r.pattern), 'D13 a corner of its mouth does the same'); }
  { const b = bodice(), arm = b.pieces.front.edges.find((e) => e.id === 'armhole'), L = M.edgeLength(b.pieces.front, arm), cut = O.splitPiece(bodice(), { piece: 'front', from: { edge: 'armhole', at: L * 0.4 }, to: { edge: 'centre_front', at: 12 } }).pattern; ok(!!cut, 'D14 (a cut to work from)');
    const p = bodice(), pc = p.pieces.front, [x, y] = G.chainSplit(M.edgeChain(pc, arm), L * 0.4), i = pc.edges.findIndex((e) => e.id === 'armhole'); pc.points.new = G.chainEnd(x); const e1 = { id: 'armhole', from: arm.from, to: 'new' }, e2 = { id: 'lower', from: 'new', to: arm.to }; M.setCurve(e1, x); M.setCurve(e2, y); pc.edges.splice(i, 1, e1, e2); for (const q of [...p.seams, ...p.finishes]) for (const k of ['a', 'b', 'runs']) if (Array.isArray(q[k])) for (const u of q[k]) if (u.piece === 'front' && u.edges.includes('armhole')) u.edges = u.edges.flatMap((z) => (z === 'armhole' ? (M.edgeOf(pc, 'armhole').from === u.start ? ['armhole', 'lower'] : ['lower', 'armhole']) : [z]));
    const d = O.deletePoint(p, { piece: 'front', point: 'new' }), g = d.pattern.pieces.front.edges.find((e) => e.id === 'armhole'); ok(d.report.ok && g.curve.length === 2 && g.curve.every((q, k) => nearP(q, arm.curve[k], 1e-6)) && near(M.edgeLength(d.pattern.pieces.front, g), L, 1e-6), 'D15 deleting a corner in a smooth curve gives back the curve that was there before it was cut', JSON.stringify([g.curve, arm.curve])); }
  { const p = two(), d = O.deletePoint(p, { piece: 'p', point: 'ne' }), sq = d.pattern.pieces.p; ok(sq.edges.length === 3 && nearP(sq.points.se, [10, 10]) && sq.edges[0].to === 'se' && near(M.pieceArea(sq), 50) && d.report.broken.some((b) => b.seam === 'side' && /"right"/.test(b.what)), 'D16 a square less a corner is a triangle, and the seam that used it is named', JSON.stringify(d.report.broken)); ok(throws(() => O.deletePoint(d.pattern, { piece: 'p', point: 'se' }), /only three corners/), 'D17 a triangle keeps its corners'); }
  ok(throws(() => O.deletePoint(bodice(), { piece: 'front', point: 'cf_neck' }), /end of the fold/), 'D18 the end of a fold is not deleted');
  ok(throws(() => O.openDart(bodice(), { piece: 'front', at: { edge: 'centre_front', at: 12 }, apex: [8, 27], width: 2 }), /from the fold/), 'D24 no dart opens from the fold');
  { const p = pat({ p: square() }), a = O.pullHandle(p, { piece: 'p', edge: 'top', end: 'from', to: [3, -4] }).pattern, e = a.pieces.p.edges[0]; ok(nearP(e.curve[0], [3, -4]) && nearP(e.curve[1], [10, 0]) && !p.pieces.p.edges[0].curve, 'D19 a handle pulled from a straight edge bends it at that end only');
    const b = O.pullHandle(a, { piece: 'p', edge: 'top', end: 'to', to: [7, -4] }).pattern; ok(nearP(b.pieces.p.edges[0].curve[0], [3, -4]) && nearP(b.pieces.p.edges[0].curve[1], [7, -4]), 'D20 a second one, at the other end, leaves the first'); const c1 = O.deleteHandle(b, { piece: 'p', edge: 'top', i: 0 }).pattern, c2 = O.deleteHandle(c1, { piece: 'p', edge: 'top', i: 1 }).pattern; ok(nearP(c1.pieces.p.edges[0].curve[0], [0, 0]) && !c2.pieces.p.edges[0].curve, 'D21 with both handles deleted the edge is straight'); ok(throws(() => O.pullHandle(bodice(), { piece: 'front', edge: 'centre_front', end: 'from', to: [5, 5] }), /fold/) && throws(() => O.pullHandle(bodice(), { piece: 'front', edge: 'waist_mouth', end: 'from', to: [5, 5] }), /mouth/), 'D22 a fold and a dart mouth take no handle'); }
  { const p = pat({ p: square() }); M.setCurve(p.pieces.p.edges[0], G.chainSplit([[[0, 0], [3, -4], [7, -4], [10, 0]]], 4).flat()); const q = O.deleteHandle(p, { piece: 'p', edge: 'top', i: 2 }).pattern.pieces.p.edges[0]; ok(p.pieces.p.edges[0].curve.length === 5 && q.curve.length === 2 && nearP(q.curve[0], [3, -4], 1e-6) && nearP(q.curve[1], [7, -4], 1e-6), 'D23 deleting a joint inside a curve gives back the one curve', JSON.stringify(q.curve)); }

  /* ---- T: steps and their text form */
  { const T = await load('steps.js'), P2 = await load('project.js'), all = [{ op: 'note', text: 'Ease: close. 6 cm at the bust, #1 of 3.', about: 'taste-ease', choice: 'close' }, { op: 'note', text: 'cut the lace last' }, { op: 'note', text: 'Asked again.', about: 'peplum-shape', choice: '-' }, { op: 'blank', piece: 'p', as: 'face' }, { op: 'lining', piece: 'p', as: 'q', ease: 1, shorter: 2 }, { op: 'interfacing', piece: 'p', edges: ['a', 'b c'], width: 2.5 }, { op: 'closure', seam: 's', kind: 'zipper', spacing: 2.5, from: 0, to: 20, why: 'a b' }, { op: 'traced-piece', piece: 'p', points: [[0, 0], [10, 0], [10, 10]], curve: ['1'], name: 'A b', grain: [[1, 1], [1, 8]], long: 'y', sa: 1, inset: 1, cut: 2, fabric: 'main' }, { op: 'rect', piece: 'p', width: 30, height: 16.5, fold: 'left', cut: 2, fabric: 'main', name: 'A b', sa: 1, grain: 'cross' }, { op: 'flounce', piece: 'p', inner: 70, depth: 16, sweep: 180, fold: true, cut: 2 }, { op: 'cuff', piece: 'p', length: 22, depth: 5, blank: 'folded', overlap: 2 }, { op: 'facing', piece: 'p', edges: ['neck', 'a b'], width: 4, as: 'q' }, { op: 'sleeve', piece: 's', front: { piece: 'f', edge: 'armhole' }, back: { piece: 'b', edge: 'arm hole' }, length: 60, wrist: 22, ease: 2.5, height: 14 }, { op: 'copy-piece', piece: 'p', as: 'q', fabric: 'lining' }, { op: 'delete-piece', piece: 'p' }, { op: 'lengthen-line', piece: 'p', line: [[0, 30], [20, 30]], name: 'l2' }, { op: 'lengthen', piece: 'p', by: -1.5, on: 'l2' }, { op: 'drill', piece: 'p', at: [3, 4], name: 'pocket' }, { op: 'drill', piece: 'p', at: 'bust_point' }, { op: 'ease', seam: 's', amount: 0.4 }, { op: 'finish', edges: [{ piece: 'f', edge: 'hem' }, { piece: 'b', edge: 'h m' }], method: 'twin needle', id: 'hem' }, { op: 'move-point', piece: 'a b', point: 'x', to: [1.25, -3] }, { op: 'move-point', piece: 'p', point: 'x', to: [0.1 + 0.2, 1e-7] }, { op: 'add-point', piece: 'p', at: { edge: 'e', at: 2 }, name: 'n' }, { op: 'delete-point', piece: 'p', point: '#1' }, { op: 'curve', piece: 'p', edge: 'деталь' }, { op: 'pull-handle', piece: 'p', edge: 'e', end: 'from', to: [1, 2] }, { op: 'move-handle', piece: 'p', edge: 'e', i: 4, to: [1, 2] }, { op: 'delete-handle', piece: 'p', edge: 'e', i: 0 }, { op: 'slash-spread', piece: 'p', from: { edge: 'e', at: 3.5 }, to: { point: 'c "d"' }, amount: -2, hold: 'cf' }, { op: 'slash-spread', piece: 'p', line: [[-1, 5], [9, 5]], amount: 1 }, { op: 'pivot', piece: 'p', open: { edge: 'e@1', at: 3 }, hinge: { xy: [1, 2] }, angle: 12, as: 'dart', apex: [3, 4] }, { op: 'pivot', piece: 'p', open: { edge: 'e', at: 3 }, hinge: { edge: 'f' }, opening: 2, as: 'dart', apex: 'bust' }, { op: 'move-dart', piece: 'p', dart: 'd', to: { edge: 'e', at: 3 }, fraction: 0.5, backOff: 2, as: 'open' }, { op: 'open-dart', piece: 'p', at: { edge: 'e', at: 1 }, apex: [1, 2], width: 2, name: 'n' }, { op: 'close-dart', piece: 'p', dart: 'd', into: { edge: 'e', at: 3 } }, { op: 'true-dart', piece: 'p', dart: 'd', match: 'from' }, { op: 'split', piece: 'p', from: { dart: 'd' }, to: { edge: 'e', at: 1 }, through: [[1, 2], [-3, 4.5]], names: ['yoke', 'lower back'], titles: ['A, B', 'C'], seam: 's', sa: 1 }, { op: 'merge', seam: 's', id: 'q', name: 'Q r' }, { op: 'true-seam', seam: 's', match: 'average', at: 'start' }, { op: 'allowance', piece: 'p', width: 0 }, { op: 'pair', a: { piece: 'p', edge: 'e/f' }, b: { piece: 'q', edge: 'g' }, ease: 0.4, swap: true }, { op: 'pair', a: { piece: 'p', edge: 'e' }, b: 'mirror', id: 'cb' }, { op: 'unpair', seam: 's' }, { op: 'swap-ends', seam: 's' }, { op: 'gather', seam: 's', ratio: 1.8 }, { op: 'match-point', seam: 's', at: 4, b: 5, name: '7' }, { op: 'rename', piece: 'p', name: 'Front = left' }];
    const odd = all.filter((q) => JSON.stringify(T.parse(T.format(q))) !== JSON.stringify([q])).map((q) => `${T.format(q)} -> ${JSON.stringify(T.parse(T.format(q)))}`); ok(!odd.length, 'T1 every step, written as text and read again, is the same step', odd.join(' ; ')); ok(Object.keys(T.OPS).filter((k) => k !== 'replace').every((k) => all.some((q) => q.op === k)), 'T2 (and that was every operation there is)', Object.keys(T.OPS).filter((k) => !all.some((q) => q.op === k)).join());
    ok(T.parse('```\n1. unpair seam=a  # why\n\n- unpair seam="b # c"\n```').map((q) => q.seam).join('|') === 'a|b # c', 'T3 numbers, dashes, comments, empty lines and a fence are passed over'); for (const [t, re] of [['spin seam=a', /Line 1: There is no operation "spin"/], ['unpair seam=a\nunpair', /Line 2: "unpair" needs seam/], ['unpair seam=a colour=red', /does not take "colour"/], ['slash-spread piece=p from=e@x to=f amount=2', /from needs a number/], ['unpair the side seam', /cannot be read/], ['true-seam seam=a match=c', /match is one of: a, b, average/]]) ok(throws(() => T.parse(t), re), `T4 refused: ${t.replace(/\n/g, ' / ')}`);
    { const g = O.gatherSeam(two(), { seam: 'side', ratio: 1.5 }), w = W.walkAll(g.pattern).find((q) => q.id === 'side'); ok(near(w.ease, 5) && near(w.mismatch, -5) && !w.ok && g.report.broken.length > 0, 'T5 a gather ratio of 1.5 on a 10 cm side asks for 15 cm on the other', JSON.stringify(w)); const f = O.trueSeam(g.pattern, { seam: 'side', match: 'a', blend: false }); ok(near(W.walkAll(f.pattern).find((q) => q.id === 'side').lengthB, 15, 1e-6), 'T6 and truing the seam gives it that'); const l = O.trueSeam(f.pattern, { seam: 'side', match: 'b', blend: false }); ok(near(W.walkAll(l.pattern).find((q) => q.id === 'side').lengthA, 10, 1e-6), 'T7 from either side'); ok(/Gather Partner from 15\.0 cm to 10\.0 cm, 1\.5 to 1/.test(C.orderText(f.pattern)), 'T8 and the sewing order says so', C.orderText(f.pattern)); }
    { const m = O.matchPoint(O.matchPoint(bodice(), { seam: 'shoulder', at: 6.3 }).pattern, { seam: 'side', at: 4 }).pattern, w = W.walkAll(m), s = w.find((q) => q.id === 'shoulder').notches.find((n) => n.a === '1'), t = w.find((q) => q.id === 'side').notches.find((n) => n.a === '2'); ok(s && near(s.posA, 6.3, 1e-4) && near(s.posB, 6.5, 0.01) && t && near(t.posA, 4, 1e-4) && w.every((q) => q.ok), 'T9 match points are numbered on, and fall at the same share of both sides', JSON.stringify([s, t])); }
    { const m = O.matchPoint(bodice(), { seam: 'side', at: 4 }).pattern, d = P.pieceDrawing(m, 'front').texts.filter((t) => t.text === '1'), n = M.edgeOf(m.pieces.front, 'side').notches.find((q) => q.id === '1'), at = G.chainAt(M.edgeChain(m.pieces.front, M.edgeOf(m.pieces.front, 'side')), n.at).point; ok(d.length === 1 && G.dist(d[0].at, at) < 0.7 && !P.pieceDrawing(bodice(), 'front').texts.some((t) => /^fa1|fs1$/.test(t.text)), 'T10 a match point is printed with its number beside it, other notches as before'); }
    /* ---- R: projects */
    { const pr = P2.newProject(P2.newBlock(bodice())); pr.steps = T.parse('move-dart piece=front dart=waist_dart to=side@5\nallowance piece=back edge=side width=2'); const file = P2.write(pr), back = P2.read(file); ok(JSON.stringify(back.project) === JSON.stringify(pr) && P2.write(back.project) === file, 'R1 a project written and read is the same project'); for (const [n, f, re] of [['a later version', (q) => { q.version = 2; }, /version 2/], ['an unknown operation', (q) => { q.steps[0].op = 'spin'; }, /no operation "spin"/], ['a block that is not a pattern', (q) => { q.block.pattern.units = 'inch'; }, /units/], ['a wrong fabric card', (q) => { q.cards = [{ role: 'main', card: { name: 'x' } }]; }, /Fabric card 1/], ['a picture without its data', (q) => { q.references = [{ id: 'r-1', name: 'a', text: '', image: { type: 'image/png', w: 1, h: 1 } }]; }, /missing from the file/], ['a picture of another kind', (q) => { q.references = [{ id: 'r-1', name: 'a', text: '', image: { type: 'image/svg+xml', w: 1, h: 1, data: '' } }]; }, /not one this page reads/]]) { const q = JSON.parse(file); f(q); ok(throws(() => P2.read(JSON.stringify(q)), re), `R2 refused: ${n}`); }
      const many = new Uint8Array(100001).map((_, i) => (i * 7) % 256); ok(P2.fromBase64(P2.toBase64(many)).every((v, i) => v === many[i]), 'R3 a picture\'s bytes survive the file'); }
  }

  /* ---- N: the operations page and the demos */
  { const T = await load('steps.js'), P2 = await load('project.js'), doc = fs.readFileSync(path.join(REPO, 'docs/draper-ops.md'), 'utf8'), [now, later] = doc.split('## Operations still to be made'), named = [...now.matchAll(/^\| `([a-z-]+)` \|([^|]*)\|/gm)], block = /```steps\n([\s\S]*?)```/.exec(doc)[1];
    ok(named.map((m) => m[1]).sort().join() === Object.keys(T.OPS).sort().join(), 'N1 docs/draper-ops.md lists the operations there are, no more and no fewer'); const off = named.filter(([, op, v]) => { const said = new Set([...v.matchAll(/`([^`]*)`/g)].flatMap((k) => k[1].replace(/[[\]]/g, ' ').trim().split(/\s+/))), have = Object.keys(T.OPS[op].args).filter((k) => op !== 'replace'); return have.some((k) => !said.has(k)) || [...said].some((k) => k && !have.includes(k)); }).map((m) => m[1]); ok(!off.length, 'N2 and the values each one takes', off.join()); const plan = [...later.split('## Example')[0].matchAll(/^\| `([a-z-]+)/gm)].map((m) => m[1]); ok(plan.length > 5 && !plan.some((k) => T.OPS[k]), 'N3 nothing listed as still to be made exists already', plan.join());
    const dir = path.join(REPO, 'tools/draper/demos'), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8'), A = P2.read(read('demo-a-peplum-blouse.json')).project, B = P2.read(read('demo-b-boat-neck-top.json')).project, r = T.replay(B.block.pattern, T.parse(block)), w = W.walkAll(r.pattern); ok(r.log.length > 20 && r.log.every((l) => l.ok), 'N4 the example for Demo B runs on the demo\'s block, every step', r.log.filter((l) => !l.ok).map((l) => `${T.format(l.step)}: ${l.error}`).join('; ')); const q = w.find((k) => k.id === 'side'); ok(w.every((k) => k.ok) && near(q.lengthB, 50.8, 0.05) && near(q.lengthA, 37.6, 0.05) && q.notches.length === 4 && q.notches.every((n) => n.ok), 'N5 and ends with seams that walk, the front gathered as the page says; the side seam has the block\'s two match points and the example\'s two, and all four meet', JSON.stringify(q)); const f = r.pattern.pieces.front, ring = 2 * (M.edgeLength(f, M.edgeOf(f, 'neck')) + M.edgeLength(r.pattern.pieces.back, M.edgeOf(r.pattern.pieces.back, 'neck'))); ok(near(ring, 43.4, 0.1) && M.foldEdges(f).join() === 'centre_front' && M.validate(r.pattern).warnings.length === 0, 'N6 a neck of 43.4 cm, a fold in one straight line, nothing to warn about', String(ring));
    const m = JSON.parse(read('measurements.json')), five = JSON.parse(read('demo-cards.json')).cards; ok(five.length === 5 && five.every((c) => /invented/.test(c.source)) && [A, B].every((k) => /PLACEHOLDER/.test(k.source) && /PLACEHOLDER/.test(k.notes) && /PLACEHOLDER/.test(k.block.pattern.notes) && k.references.length >= 3 && k.references.every((x) => x.text.length > 80 && !x.image)) && /PLACEHOLDER/.test(m.source) && m.units === 'cm', 'N7 both demos have written references and say that their measurements are placeholders'); const c = (n) => five.find((k) => n.test(k.name)), jersey = c(/viscose/i).stretch.weft_pct, test = c(/test/i).stretch.weft_pct; ok(c(/lace/i).stretch.weft_pct <= 5 && test >= 22.2 && Math.abs(test - jersey) <= 0.2 * jersey, 'N8 the lace hardly stretches, and the test jersey stretches within a fifth of what it stands in for'); }

  /* ---- C: construction order */
  const at = (p) => C.sewingOrder(p).steps.map((s) => s.id), first = (o, a, b) => o.indexOf(a) >= 0 && o.indexOf(b) >= 0 && o.indexOf(a) < o.indexOf(b);
  { const o = at(bodice()); ok(o.length === 8 && first(o, 'dart:front:waist_dart', 'waist') && first(o, 'dart:back:waist_dart', 'waist') && first(o, 'shoulder', 'neckline') && first(o, 'side', 'armhole') && first(o, 'side', 'waist'), 'C1 darts before the waist, shoulders before the neckline, side seams before armhole and waist', o.join());
    const m = O.slashPivot(bodice(), { piece: 'front', dart: 'waist_dart', to: { edge: 'side', at: 5 } }).pattern; ok(first(at(m), 'dart:front:side_dart', 'side') && /mouth/.test(C.buildGraph(m).get('side').needs.get('dart:front:side_dart') || ''), 'C2 a dart moved into the side seam comes before the side seam'); }
  { // a sleeve in two armholes, a yoke, and seams listed backwards
    const p = bodice(); p.pieces.sleeve = { name: 'Sleeve', cut: 2, mirror: true, sa: 1, points: { a: [0, 14], top: [16, 0], b: [32, 14], d: [28, 50], c: [4, 50] }, edges: [{ id: 'cap_front', from: 'a', to: 'top', curve: [[8, 13], [8, 0]] }, { id: 'cap_back', from: 'top', to: 'b', curve: [[24, 0], [24, 13]] }, { id: 'under_b', from: 'b', to: 'd' }, { id: 'wrist', from: 'd', to: 'c' }, { id: 'under_a', from: 'c', to: 'a' }], grain: [[16, 45], [16, 5]] };
    p.seams.unshift({ id: 'armhole_seam', a: [run('front', ['armhole'], 'underarm'), run('back', ['armhole'], 'shoulder_tip')], b: [run('sleeve', ['cap_front', 'cap_back'], 'a')] }, seam('underarm', run('sleeve', ['under_a'], 'a'), run('sleeve', ['under_b'], 'b'))); p.finishes = p.finishes.filter((f) => f.id !== 'armhole');
    const o = at(p); ok(first(o, 'shoulder', 'armhole_seam') && first(o, 'side', 'armhole_seam') && first(o, 'underarm', 'armhole_seam'), 'C3 shoulder, side and underarm come before the sleeve that is set into them', o.join());
    const y = O.splitPiece(bodice(), { piece: 'back', line: [[-5, 10], [40, 10]], seam: 'yoke' }).pattern; ok(first(at(y), 'yoke', 'centre_back') && first(at(y), 'yoke', 'armhole'), 'C4 a yoke seam comes before the seams that run over its ends');
    const g = two(); g.seams[0].after = ['hem']; g.seams[1].after = ['side']; const l = C.sewingOrder(g); ok(l.steps.length === 2 && l.loops.length === 1 && /each wait for the other/.test(C.orderText(g)), 'C5 two steps that wait for each other are both kept, and it says so'); }
  { const t = C.orderText(bodice()); ok(/\n1\. Front: sew the waist dart\./.test(t) && /\n8\. /.test(t) && !/\n9\. /.test(t) && /Ease in 0\.4 cm on Back/.test(t) && /Seam allowance 1\.5 cm/.test(t), 'C6 the steps are numbered plain text with the lengths, ease and allowances of the pattern'); }

  /* ---- P: the tiled PDF, read back out of its own bytes */
  for (const [paper, w, h] of [['a4', 595.276, 841.89], ['letter', 612, 792]]) {
    const { bytes, layout: L } = P.tiledPdf(bodice(), { paper }), raw = Buffer.from(bytes).toString('latin1'), boxes = [...raw.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
    ok(boxes.length === L.pages.length && boxes.every((b) => near(b[0], w, 0.01) && near(b[1], h, 0.01)), `P1.${paper} every page is ${paper} (${w} x ${h} points)`);
    const sq = [...raw.matchAll(/([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re S % test square/g)]; ok(sq.length === 1 && near(Number(sq[0][3]), 141.732, 0.001) && near(Number(sq[0][4]), 141.732, 0.001), `P2.${paper} the test square is 141.732 points, which is 5 cm, both ways`, sq.map((m) => m[0]).join());
    ok(/\/PrintScaling \/None/.test(raw), `P3.${paper} the file asks the printer not to scale it`);
    const xref = Number(/startxref\n(\d+)/.exec(raw)[1]), offs = [...raw.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1])); ok(raw.startsWith('xref', xref) && offs.every((o, i) => raw.startsWith(`${i + 1} 0 obj`, o)), `P4.${paper} the file's own index is right`);
    // the same sheet place, on every page that shows it: marks on two pages must be the same mark
    const pages = [...raw.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => m[1]), K = 72 / 2.54, toSheet = (pg, x, y) => [x / K - L.margin + pg.c * L.step.w, (h - y) / K - L.margin + pg.r * L.step.h];
    const seen = pages.map((t, i) => [...t.matchAll(/0\.6 w \[\] 0 d 0 G\n(\S+) (\S+) m (\S+) (\S+) l (\S+) (\S+) l (\S+) (\S+) l s/g)].map((m) => { const n = m.slice(1).map(Number); return toSheet(L.pages[i], (n[0] + n[4]) / 2, (n[1] + n[5]) / 2); }));
    let joins = 0, good = 0; L.pages.forEach((a, i) => L.pages.forEach((b, j) => { if (j <= i || Math.abs(a.r - b.r) + Math.abs(a.c - b.c) !== 1) return; joins++; const shared = seen[i].filter((q) => seen[j].some((k) => nearP(q, k, 0.002))); if (shared.length >= 2) good++; }));
    ok(joins > 0 && good === joins, `P5.${paper} every two neighbouring pages share at least two diamonds, in the same place on the sheet (${joins} joins)`, `${good}/${joins}`);
    const vis = (q) => L.pages.some((g) => q[0] >= g.c * L.step.w - 1e-6 && q[0] <= g.c * L.step.w + L.win.w + 1e-6 && q[1] >= g.r * L.step.h - 1e-6 && q[1] <= g.r * L.step.h + L.win.h + 1e-6); ok(L.placed.length === 2 && L.placed.every((q) => q.d.cut.every((k) => vis([k[0] + q.dx, k[1] + q.dy]))), `P6.${paper} every point of every cutting line is on some page`);
    const bx = L.placed.map((q) => ({ x0: q.d.box.x0 + q.dx, y0: q.d.box.y0 + q.dy, x1: q.d.box.x1 + q.dx, y1: q.d.box.y1 + q.dy })), clear = (a, b) => a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0; ok(clear(bx[0], bx[1]) && bx.every((b) => clear(b, { x0: L.pad, y0: L.pad, x1: L.pad + 5, y1: L.pad + 5 })) && L.pad + 5 < L.step.w, `P7.${paper} pieces keep clear of each other and of the test square, which is whole on page A1`);
    // a known length on paper: the front shoulder's stitching line
    const s = pages.join('\n'), d = [...s.matchAll(/(\S+) (\S+) m (\S+) (\S+) l S/g)].map((m) => Math.hypot(m[3] - m[1], m[4] - m[2]) / K); ok(d.some((x) => near(x, lengths(bodice()).side[0], 0.001)), `P8.${paper} the side seam is drawn at its real length`);
  }
  ok(throws(() => P.layout(pat({}), {}), /no piece to print/), 'P9 an empty pattern says that there is nothing to print');

  /* ---- S: Seamly2D */
  const fx = (n) => fs.readFileSync(path.join(HERE, 'fixtures', n), 'utf8'), meas = S.readMeasurements(fx('skirt.smis')), sk = S.readSeamly(fx('skirt.sm2d'), { measurements: meas }), sp = sk.pattern.pieces.skirt_front;
  ok(meas.values.hip_circ === 96 && meas.values['@skirt_length'] === 50 && sk.pattern.measurements.waist_circ === 72, 'S1 measurements are read, one of them a formula on another');
  const dr = Object.fromEntries(sk.drafts[0].points.map((q) => [q.name, q.at])); const want = { A: [10, 20], B: [10, 70], C: [35, 20], D: [35, 70], E: [28, 20], F: [28, 19], H: [35, 40], K: [10 + 9 * Math.SQRT1_2, 20 + 9 * Math.SQRT1_2], M: [20, 30], A_m: [110, 20], E_m: [128, 20], E_f: [-8, 20] };
  for (const [n, q] of Object.entries(want)) ok(nearP(dr[n], q, 0.004), `S2 drafted point ${n} is at ${q.map((x) => x.toFixed(2))}`, String(dr[n]));
  ok(sp && sp.edges.map((e) => e.id).join() === 'A-F,F-H,H-D,D-B,B-A' && sp.edges[1].curve.length === 2 && nearP(sp.edges[1].curve[0], [31, 19 + 6 * Math.sin(Math.PI / 3)], 1e-9) && nearP(sp.edges[1].curve[1], [35, 32], 1e-9), 'S3 the outline: five edges, the hip curve with its own handles');
  ok(sp.cut === 2 && sp.sa === 1 && sp.edges[3].sa === 4 && sp.edges[4].sa === 0 && sp.edges[1].notches[0].at === 0 && nearP(sp.grain[0], [20, 60]) && nearP(sp.grain[1], [20, 40]) && nearP(sp.place, [3, 4]), 'S4 cut number, allowances per edge, the notch, the grainline and the place');
  const disc = sk.pattern.pieces.quarter_disc; ok(near(M.pieceArea(disc), (Math.PI * 81) / 4, 0.05), 'S5 an arc, moved and reversed, closes a quarter disc of the right area');
  { const turned = fx('skirt.sm2d').replace('point1="6" point4="7" angle1="300" length1="6" angle2="90" length2="8"', 'point1="7" point4="6" angle1="90" length1="8" angle2="300" length2="6"').replace('type="NodeSpline" reverse="0"', 'type="NodeSpline" reverse="1"');
    ok(JSON.stringify(S.readSeamly(turned, { measurements: meas }).pattern.pieces.skirt_front) === JSON.stringify(sk.pattern.pieces.skirt_front), 'S5r a curve drawn the other way and marked reversed gives the same piece'); }
  ok(M.validate(sk.pattern).errors.length === 0 && sk.notes.some((n) => /which edges are sewn/.test(n)) && sk.notes.some((n) => /cut on a fold/.test(n)), 'S6 the import is a valid pattern and says what the file could not tell it');
  { const n = S.readSeamly(fx('skirt.sm2d')); ok(n.missing.includes('hip_circ') && n.missing.includes('@skirt_length') && !n.pattern.pieces.skirt_front && n.notes.some((t) => /was left out/.test(t)), 'S7 without its measurements the file names the ones it needs and leaves the piece out'); }
  { const old = fx('skirt.sm2d').replace(/draftBlock/g, 'draw').replace(/<(\/?)pieces>/g, '<$1details>').replace(/<(\/?)piece([ >])/g, '<$1detail$2').replace(/variables>/g, 'increments>').replace(/<variable /g, '<increment ').replace(/ notch=/g, ' passmark='); ok(JSON.stringify(S.readSeamly(old, { measurements: meas }).pattern) === JSON.stringify(sk.pattern), 'S8 the older names for the same parts read the same');
    const inch = fx('skirt.sm2d').replace('<unit>cm</unit>', '<unit>inch</unit>'), q = S.readSeamly(inch, { measurements: { ...meas, unit: 'inch' } }).pattern.pieces.skirt_front; ok(nearP(q.points.D, [35 * 2.54, 70 * 2.54], 1e-9) && near(q.sa, 2.54), 'S9 a pattern in inches arrives in cm'); }
  { const p = bodice(), w = S.writeSeamly(p), b = S.readSeamly(w.text).pattern; ok(['front', 'back'].every((id) => { const a = p.pieces[id], c = b.pieces[id], pl = a.place; return c && c.edges.length === a.edges.length && a.edges.every((e, i) => nearP(G.add(a.points[e.from], pl), c.points[c.edges[i].from], 1e-4) && near(M.edgeLength(a, e), M.edgeLength(c, c.edges[i]), 1e-4) && near(M.allowanceOf(a, e), M.allowanceOf(c, c.edges[i]), 1e-6)); }), 'S10 the bodice written for Seamly2D and read back has the same corners, lengths and allowances'); ok(w.notes.some((t) => /Seam pairs are not written/.test(t)), 'S11 … and says that the seam pairs were left behind'); }
  { const m = S.readMeasurements(S.writeMeasurements(bodice())); ok(m.values.bust === 88 && m.values.shoulder === 12.6, 'S12 measurements written out read back'); }
  const ev = (t, v = {}) => F.evaluate(t, (n) => v[n]); ok(ev('2+3*4^2/8-1') === 7 && near(ev('sinD(30)+cos(0)'), 1.5) && ev('max(1;2;a_b)', { a_b: 9 }) === 9 && ev('a > 3 ? 10 : 20', { a: 4 }) === 10 && ev('-(2)^2') === -4 && ev('rint(2.5)') === 2, 'S13 formulas: precedence, degrees, lists, choices');
  let bad = 0; for (const t of ['alert(1)', '1/0', '2 +', 'constructor', '__proto__', '1 2']) { try { ev(t); } catch (e) { if (e.name === 'Error' || e.constructor.name === 'FormulaError') bad++; } } ok(bad === 6, 'S14 a formula that is broken, unknown or infinite is refused, never run');
  { let e = ''; try { S.readSeamly('<pattern><unit>cm</unit>'); } catch (x) { e = x.message; } ok(/not complete|damaged/.test(e), 'S15 a file cut short is refused'); }
  { // what comparing with Valentina's own outlines turned up (compare-valentina.mjs), each on a draft small enough to work out by hand
    const file = (blocks, unit = '<unit>cm</unit>') => `<pattern><version>0.6.8</version>${unit}${blocks.map(([calc, nodes], b) => `<draftBlock name="b${b}"><calculation>${calc}</calculation><modeling/>${nodes ? `<pieces><piece id="900" name="P" width="1" seamAllowance="true"><nodes>${nodes.map((n) => (n[0] === '~' ? `<node idObject="${n.slice(1)}" type="NodeSpline" reverse="0"/>` : `<node idObject="${n}" type="NodePoint"/>`)).join('')}</nodes></piece></pieces>` : ''}</draftBlock>`).join('')}</pattern>`;
    const pt = (id, name, x, y) => `<point id="${id}" type="single" name="${name}" x="${x}" y="${y}"/>`, find = (t, name) => S.readSeamly(t).drafts.flatMap((d) => d.points).filter((q) => q.name === name).pop()?.at;
    const line = pt(1, 'A', 0, 0) + pt(2, 'B', 3, 0) + pt(3, 'C', 6, 0) + pt(4, 'D', 9, 0) + '<spline id="5" type="cubicBezier" point1="1" point2="2" point3="3" point4="4"/>', cutAt = (f) => find(file([[`${line}<point id="6" type="cutSpline" name="X" spline="5" length="${f}"/>`]]), 'X');
    ok(nearP(cutAt('0'), [0.1, 0], 1e-6) && nearP(cutAt('Spl_A_D'), [8.9, 0], 1e-6) && nearP(cutAt('-2'), [7, 0], 1e-6) && nearP(cutAt('4'), [4, 0], 1e-6), 'S16 a curve is cut at least 1 mm from either end, and elsewhere where the file says', JSON.stringify([cutAt('0'), cutAt('Spl_A_D')]));
    // A and B are 3 apart in the first draft, which draws the line. The second draft uses the names again, 10 apart, and draws nothing between them
    const twice = (extra) => file([[`${pt(1, 'A', 0, 0)}<point id="2" type="endLine" name="B" basePoint="1" length="3" angle="0"/>`], [`${pt(11, 'A', 0, 50)}${pt(12, 'B', 10, 50)}${extra}<point id="14" type="endLine" name="X" basePoint="11" length="Line_A_B" angle="0"/>`]]);
    ok(nearP(find(twice(''), 'X'), [3, 50], 1e-9) && nearP(find(twice('<line id="13" firstPoint="11" secondPoint="12"/>'), 'X'), [10, 50], 1e-9), 'S17 where two drafts use the same names, a length means the line that was drawn last', JSON.stringify([find(twice(''), 'X')]));
    // the first curve arrives at the joint going right; the second leaves it with a handle 2 long that points down
    const joint = file([[pt(1, 'A', 0, 0) + pt(2, 'B', 0, 3) + pt(3, 'C', 3, 5) + pt(4, 'J', 5, 5) + pt(5, 'E', 5, 7) + pt(6, 'F', 9, 3) + pt(7, 'G', 9, 0) + `<spline id="8" type="cubicBezierPath">${[1, 2, 3, 4, 5, 6, 7].map((k) => `<pathPoint pSpline="${k}"/>`).join('')}</spline>`, ['1', '~8', '7']]]), jc = S.readSeamly(joint).pattern.pieces.p?.edges.find((e) => e.curve)?.curve;
    ok(jc && nearP(jc[2], [5, 5]) && nearP(jc[3], [7, 5], 1e-9) && nearP(jc[4], [9, 3]), 'S18 a path runs smoothly through its joint: the handle that leaves is turned and keeps its length', JSON.stringify(jc));
    // a curve that dips 2 mm below the line it ends on, so that the two cross just before the corner
    const loop = (dip) => S.readSeamly(file([[pt(1, 'A', 0, 0) + pt(2, 'B', 10, 0) + pt(3, 'C', 10, 10) + pt(4, 'D', 0, 10) + pt(5, 'h', 10, 5) + pt(6, 'k', 10 + dip, 9.5) + '<spline id="7" type="cubicBezier" point1="2" point2="5" point3="6" point4="3"/>', ['1', '2', '~7', '3', '4']]]));
    const tail = S.readSeamly(file([[pt(1, 'A', 0, 0) + pt(2, 'B', 10, 0) + pt(3, 'C', 10, 10) + pt(4, 'D', 0, 10) + pt(5, 'h', 10, 6) + pt(6, 'k', 9.6, 10.6) + '<spline id="7" type="cubicBezier" point1="2" point2="5" point3="6" point4="3"/>', ['1', '2', '~7', '3', '4']]])), tp = tail.pattern.pieces.p;
    ok(M.validate(tail.pattern).warnings.every((w) => !/crosses itself/.test(w)) && G.selfCrossings(M.outlinePoly(tp, 0.002)).length === 0 && tail.notes.some((n) => /cross \d\.\d mm before it/.test(n)) && tp.points.C[1] === 10 && tp.points.C[0] < 10 && tp.points.C[0] > 9.5, 'S19 two lines that cross just before their corner are trimmed to the crossing, and the page says so', JSON.stringify([tp.points.C, tail.notes]));
    ok(loop(0.5).pattern.pieces.p.points.C[0] === 10 && !loop(0.5).notes.some((n) => /before it/.test(n)), 'S20 … and two that do not cross are left alone');
    ok(throws(() => S.readSeamly(file([[line]], '')), /does not say what unit/) && throws(() => S.readSeamly(file([[line]], '<unit>ell</unit>')), /Unknown unit "ell"/) && throws(() => S.readMeasurements(fx('skirt.smis').replace(/<unit>.*<\/unit>/, '')), /does not say what unit/), 'S21 a file that does not name its unit is refused, a pattern and measurements alike');
  }

  /* ---- V: privacy. Nothing entered on the page leaves the device, and nothing of the user's is in the repository */
  for (const [i, [good, text]] of wayOut(path.dirname(SRC)).entries()) ok(good, `V${i + 1} ${text}`);
  if (fs.existsSync(path.join(path.dirname(SRC), 'draper-next.js'))) for (const [i, [good, text]] of wayOut(path.dirname(SRC), 'draper-next').entries()) ok(good, `VN${i + 1} the prototype at /draper-next: ${text}`);
  if (!process.env.DRAPER_SRC) for (const [good, text] of committed(REPO)) ok(good, `V9 ${text}`);
}

/* ------------------------------------------------------------ part two: the page */
async function partTwo() {
  const require = createRequire(import.meta.url); let pw; for (const p of ['playwright', 'playwright-core', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(p); break; } catch { /* next */ } } if (!pw) throw new Error('playwright not found');
  const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', svg: 'image/svg+xml', ico: 'image/x-icon', png: 'image/png', webmanifest: 'application/manifest+json' };
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/draper') p = '/draper.html'; let f = path.join(REPO, p); if (process.env.DRAPER_OVER && fs.existsSync(path.join(process.env.DRAPER_OVER, p)) && fs.statSync(path.join(process.env.DRAPER_OVER, p)).isFile()) f = path.join(process.env.DRAPER_OVER, p); else if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); return r.end(fs.readFileSync(f)); });
  await new Promise((r) => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/draper`, br = await pw.chromium.launch(), errors = [], off = [];
  const open = async (w, h, o = {}) => { const c = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true, ...o }), p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('request', (q) => { if (q.url() !== 'https://example.com/x.png' /* J29 asks for this one, to see it refused */ && !q.url().startsWith(url.slice(0, -7)) && !/^(blob|data):/.test(q.url())) off.push(q.url()); }); await p.goto(url); await p.waitForSelector('html[data-ready]', { timeout: 10000 }); await enter(p); return { c, p, cdp: await c.newCDPSession(p) }; };
  const walk = (p) => p.evaluate(() => window.__draper.walk().map((w) => ({ id: w.id, ok: w.ok, a: w.lengthA }))), json = (p) => p.evaluate(() => JSON.stringify(window.__draper.pattern));
  const spot = (p, piece, point) => p.evaluate(([a, b]) => { const v = window.__draper.view, r = v.cv.getBoundingClientRect(), pl = v.place(a), q = v.pat.pieces[a].points[b], s = v.px([q[0] + pl[0], q[1] + pl[1]]); return [s[0] + r.left, s[1] + r.top]; }, [piece, point]);
  const pen = async (cdp, type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'left' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  const penDrag = async (cdp, a, b) => { await pen(cdp, 'mousePressed', ...a); for (let i = 1; i <= 6; i++) await pen(cdp, 'mouseMoved', a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6); await pen(cdp, 'mouseReleased', ...b); };
  const touch = (cdp, type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const camera = (p) => p.evaluate(() => { const v = window.__draper.view; return { s: v.s, o: v.o.slice(), mid: v.world([v.w / 2, v.hgt / 2]) }; });

  if (!ONLY || ONLY === 'hands') await hands({ open, ok, near, shots: SHOTS });
  if (!ONLY || ONLY === 'projects') { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'draper-p-')); await projects({ open, ok, near, shots: SHOTS, tmp }); fs.rmSync(tmp, { recursive: true, force: true }); }
  if (!ONLY || ONLY === 'page') await page();
  ok(errors.length === 0, 'B23 no script errors', errors.join(' | ')); ok(off.length === 0, 'B24 nothing is asked of any other server', off.join()); await br.close(); srv.close();
  async function page() {
  const { c, p, cdp } = await open(626, 890);
  await toTab(p, 'check');
  { const w = await walk(p); ok(w.length === 3 && w.every((x) => x.ok) && /All 3 seams match/.test(await p.textContent('#walkSummary')), 'B1 the bodice loads and the page says that its three seams match'); }
  // the dart transfer, through the page's own form
  await toTab(p, 'change'); await p.selectOption('#op', 'move-dart'); await p.selectOption('#f-to', 'side'); await p.fill('#f-to-at', '5'); const before = await json(p);
  ok(/Every seam that matched still matches/.test(await p.textContent('#trial')) && (await json(p)) === before, 'B2 the change is shown and judged before anything moves'); await p.click('#apply');
  { const d = await p.evaluate(() => window.__draper.pattern.pieces.front.darts.map((k) => k.id)), w = await walk(p); ok(d.join() === 'side_dart' && w.every((x) => x.ok), 'B3 applied: the dart is in the side seam and the seam walk still passes'); }
  await p.click('#undo'); ok((await json(p)) === before, 'B4 undo gives the pattern back exactly'); await p.click('#redo'); ok((await json(p)) !== before, 'B5 redo does it again'); await p.click('#undo');
  // hands
  await toTab(p, 'check'); { const a = await spot(p, 'front', 'shoulder_tip'), s0 = await camera(p); await penDrag(cdp, a, [a[0] + 20, a[1] + 6]); const q = await p.evaluate(() => window.__draper.pattern.pieces.front.points.shoulder_tip), w = await walk(p);
    ok(Math.abs(q[0] - (18.682 + 20 / s0.s)) < 0.02 && Math.abs(q[1] - (4.194 + 6 / s0.s)) < 0.02, 'B6 the pencil drags a point by exactly as far as it moves', String(q)); ok(!w.find((x) => x.id === 'shoulder').ok && /! 1 of 3 seams do not match/.test(await p.textContent('#walkSummary')), 'B7 … and the shoulder is flagged at once'); await p.click('#undo'); }
  { const a = await spot(p, 'front', 'shoulder_tip'), was = await json(p), k = await camera(p); await p.waitForTimeout(700); await touch(cdp, 'touchStart', [a]); for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [[a[0] + i * 8, a[1] + i * 5]]); await touch(cdp, 'touchEnd', []); const n = await camera(p); ok((await json(p)) === was && Math.abs(n.o[0] - k.o[0] - 40) < 10 && Math.abs(n.o[1] - k.o[1] - 25) < 10, 'B8 a finger on the same point pans the drawing and moves nothing', JSON.stringify([k.o, n.o])); }
  { const k = await camera(p), x = 300, y = 250; await touch(cdp, 'touchStart', [[x - 40, y], [x + 40, y]]); for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [[x - 40 - i * 8, y], [x + 40 + i * 8, y]]); await touch(cdp, 'touchEnd', []); const n = await camera(p); ok(Math.abs(n.s / k.s - 2) < 0.02, 'B9 two fingers spread to twice the distance zoom in twice', String(n.s / k.s)); await p.click('#fit'); }
  { const a = await spot(p, 'back', 'underarm'), k = await camera(p); await pen(cdp, 'mousePressed', ...a); await touch(cdp, 'touchStart', [[200, 300]]); await touch(cdp, 'touchMove', [[260, 340]]); await touch(cdp, 'touchEnd', []); await pen(cdp, 'mouseReleased', ...a); await touch(cdp, 'touchStart', [[200, 300]]); await touch(cdp, 'touchMove', [[260, 340]]); await touch(cdp, 'touchEnd', []); const n = await camera(p); ok(n.s === k.s && n.o[0] === k.o[0] && n.o[1] === k.o[1], 'B10 a palm resting while the pencil works moves nothing'); }
  { await p.waitForTimeout(700); const m = await p.evaluate(() => { const v = window.__draper.view, r = v.cv.getBoundingClientRect(), s = v.px([24, 32]); return [s[0] + r.left, s[1] + r.top]; }); await p.touchscreen.tap(...m); ok(/Front, side: 19\.5 cm/.test(await p.textContent('#status')), 'B11 a tap on an edge names it and gives its length', await p.textContent('#status')); }
  // folding with the page open
  { await toTab(p, 'change'); await p.fill('#f-to-at', '3.5'); const k = await camera(p), was = await json(p); await p.evaluate(() => { window.__draper.view.zoomAt([200, 200], 1.5); }); const z = await camera(p);
    for (const [w, h, n] of [[466, 678, 'folded'], [890, 626, 'unfolded, sideways'], [626, 890, 'unfolded, upright']]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); const x = await camera(p), r = await p.evaluate(() => { const b = document.getElementById('cv'), q = b.getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, w: q.width, h: q.height, bw: b.width, tab: document.getElementById('body').getBoundingClientRect(), at: document.getElementById('f-to-at').value }; });
      ok(x.s === z.s && Math.hypot(x.mid[0] - z.mid[0], x.mid[1] - z.mid[1]) < 0.1 && r.over <= 0 && r.w > 200 && r.h > 180 && Math.abs(r.bw - 2 * r.w) <= 2 && r.at === '3.5' && r.tab.height > 150, `B12 ${n}: the same place stays in the middle, the drawing is sharp, nothing overflows, the form keeps its value`, JSON.stringify({ x, z, r })); }
    ok((await json(p)) === was && k.s > 0, 'B13 folding changed nothing in the pattern'); }
  // order, print
  await toTab(p, 'order'); ok(/1\. Front: sew the waist dart/.test(await p.textContent('#orderText')), 'B14 the sewing order is on the page');
  await toTab(p, 'print'); await p.evaluate(() => { navigator.canShare = undefined; }); { const [d] = await Promise.all([p.waitForEvent('download'), p.click('#makePdf')]), b = fs.readFileSync(await d.path()).toString('latin1'), m = /([\d.]+) ([\d.]+) re S % test square/.exec(b); ok(d.suggestedFilename() === 'basic-bodice-a4.pdf' && m && near(Number(m[1]), 141.732, 0.001) && near(Number(m[2]), 141.732, 0.001), 'B15 the PDF comes down with a 5 cm test square'); }
  // files and text
  await toTab(p, 'file'); { const t = await p.evaluate(() => { const o = JSON.parse(JSON.stringify(window.__draper.pattern)); o.name = 'From chat'; return JSON.stringify(o); }); await p.fill('#paste', `\`\`\`json\n${t}\n\`\`\``); await p.click('#usePaste'); const named = () => p.evaluate(() => window.__draper.pattern.name); await p.waitForTimeout(100); ok((await named()) === 'From chat', 'B16 a pattern pasted from a chat, fence and all, is read'); await p.click('#undo'); ok((await named()) === 'Basic bodice', 'B17 … and can be undone'); await p.fill('#paste', '{ "format": "draper" }'); await p.click('#usePaste'); await p.waitForTimeout(100); ok(/^!/.test(await p.textContent('#status')) && (await named()) === 'Basic bodice', 'B18 a bad one is refused and the pattern stays'); }
  // B18 left a message of its own in #fileSay, so wait for this file's, not for any
  { await p.setInputFiles('#open', path.join(HERE, 'fixtures/skirt.sm2d')); await p.waitForFunction(() => /needs measurements/.test(document.getElementById('fileSay')?.textContent), null, { timeout: 5000 }).catch(() => {}); const s = await p.textContent('#fileSay'); await p.setInputFiles('#open', path.join(HERE, 'fixtures/skirt.smis')); await p.waitForFunction(() => window.__draper.pattern.pieces.skirt_front, null, { timeout: 5000 }); ok(/needs measurements/.test(s), 'B19 a Seamly2D file without its measurements asks for them, and opens when they come'); }
  { await p.evaluate(() => window.__draper.idle()); const was = await json(p); await p.reload(); await p.waitForSelector('html[data-ready]'); await enter(p); ok((await json(p)) === was, 'B20 a reload brings the same pattern back'); }
  { await p.evaluate(() => { const o = JSON.parse(JSON.stringify(window.__draper.pattern)); o.name = '<img src=x onerror=window.__hit=1>'; window.__draper.open([{ name: 'x', text: JSON.stringify(o) }]); }); await p.waitForTimeout(100); ok(!(await p.evaluate(() => window.__hit)) && (await p.textContent('#title')).startsWith('<img'), 'B21 a name in a file is words, never markup'); }
  await c.close();
  // every operation, on its own defaults, in the page
  { const { c: c2, p: q } = await open(890, 626); await toTab(q, 'change'); const ops = await q.$$eval('#op option', (o) => o.map((x) => x.value)), bad = []; for (const o of ops) { await q.selectOption('#op', o); const t = await q.textContent('#trial'); if (!t || (/^! /.test(t) && !/^! Seams/.test(t))) bad.push(`${o}: ${t}`); } ok(ops.length === 11 && !bad.length, 'B22 every operation has a form whose first suggestion works', bad.join(' | ')); await c2.close(); }
  }
}

/* ------------------------------------------------------------ the negative control */
/* Faults in the page, each caught by driving the page itself: [file, from, to, checks, part]. */
const PAGE_MUTANTS = [
  ['draper/view.js', "export const HOLD_MS = 350", "export const HOLD_MS = 150", ['H7.folded'], 'hands'],
  ['draper/view.js', "const TRIPLE_MS = 380", "const TRIPLE_MS = 3800", ['H5.folded'], 'hands'],
  ['draper/view.js', "if (e.pointerType === 'mouse' && (this.penId !== null || e.button > 1)) return; this.letGo();", "if (this.penId !== null || e.button > 1) return;", ['H14.folded'], 'hands'],
  ['draper/view.js', "const slid = now - q.t0 < FLICK_MS && q.far <= FLICK_PX;", "const slid = false;", ['H17.folded'], 'hands'],
  ['draper/view.js', "if (!this.penMouse) return;", "", ['H13.folded'], 'hands'],
  ['draper/view.js', "'touchstart', 'touchmove', ", "'touchstart', ", ['H18.folded'], 'hands'],
  ['draper/view.js', "pen = e.pointerType !== 'touch', now = performance.now();\n    if (!pen", "pen = true, now = performance.now();\n    if (!pen", ['H6.folded', 'H30.folded'], 'hands'],
  ['draper/view.js', "if (this.hold && this.hold.ready) d.pull = true;", "", ['H8.folded'], 'hands'],
  ['draper/view.js', "if (t && t.edge) { this.taps = { done: true", "if (t && t.edge && false) { this.taps = { done: true", ['H22.folded'], 'hands'],
  ['draper/view.js', "if (t && t.done) { t.at = now; return; }", "", ['H23.folded'], 'hands'],
  ['draper/view.js', "this.grab(p, e.pointerType === 'pen' ? 20 : 11)", "this.grab(p, e.pointerType === 'pen' ? 6 : 3)", ['H28.folded'], 'hands'],
  ['draper/view.js', "this.taps = hit.edge && !used && this.h.canEdit() ? { g: null, edge: hit, n: 1, p: q.p0, at: now } : null;", "this.taps = hit.edge && !used && this.h.canEdit() ? { g: null, edge: hit, n: 1, p: q.p0, at: now + 1e6 } : null;", ['H29.folded'], 'hands'],
  ['draper.js', "at: { edge: t.edge, at: M.round(t.at, 2) } }, '')", "at: { edge: t.edge, at: M.round(t.at / 2, 2) } }, '')", ['H22.folded'], 'hands'],
  ['draper.js', "(G.dot(b.dir, v) > G.dot(a.dir, v) ? b : a)", "(G.dot(b.dir, v) < G.dot(a.dir, v) ? b : a)", ['H8.folded'], 'hands'],
  ['draper/store.js', "for (const [id, bytes] of images) t.objectStore('images').put(", "for (const [id, bytes] of []) t.objectStore('images').put(", ['J8'], 'projects'],
  ['draper/project.js', "return { ...r, image: { ...r.image, data: toBase64(b) } };", "return { ...r, image: { ...r.image, data: toBase64(b.slice(0, 200)) } };", ['J14'], 'projects'],
  ['draper.js', "P.line(S.pr).push(step); S.log.push(", "S.log.push(", ['J4'], 'projects'],
  ['draper.js', "p.block.id === mine.id && p.block.version < mine.version", "p.block.id === mine.id && p.block.version > mine.version", ['J24', 'J25'], 'projects'],
  ['draper/project.js', "export const line = (pr) => (pr.draft ? pr.draft.steps : pr.steps);", "export const line = (pr) => pr.steps;", ['J20'], 'projects'],
  ['draper.js', "S.incoming = got; S.tab = 'project'; return page.top();", "await keep(got.project, got.images); return open(got.project, got.images);", ['CRASH'], 'projects'],
  ['draper.html', "connect-src 'none'; ", "", ['J29'], 'projects'],
];
async function pageControl() {
  for (const [f, from] of PAGE_MUTANTS) { const n = fs.readFileSync(path.join(REPO, f), 'utf8').split(from).length - 1; if (n !== 1) { console.log(`FAIL anchor in ${f} matches ${n} times: ${from.slice(0, 70)}`); process.exitCode = 1; return; } }
  let caught = 0, next = 0; const one = async ([f, from, to, names, part]) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'draper-')), at = path.join(dir, f); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, fs.readFileSync(path.join(REPO, f), 'utf8').replace(from, () => to));
    let said = ''; await new Promise((r) => { const k = spawn(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), `--only=${part}`], { env: { ...process.env, DRAPER_OVER: dir, DRAPER_QUIET: '1' }, timeout: 150000 }); k.stdout.on('data', (d) => { said += d; }); k.stderr.on('data', (d) => { said += d; }); k.on('close', r); }); fs.rmSync(dir, { recursive: true, force: true });
    const red = [...said.matchAll(/^FAIL (\S+)/gm)].map((m) => m[1]), good = names.every((n) => red.includes(n)); if (good) caught++; console.log(`${good ? 'caught' : 'MISSED'} ${f}: ${from.slice(0, 60).replace(/\n/g, ' ')}  -> ${red.join(' ') || 'nothing red'}${good ? '' : `  (wanted ${names.join()})`}`);
  };
  await Promise.all(Array.from({ length: Math.min(3, os.cpus().length) }, async () => { while (next < PAGE_MUTANTS.length) await one(PAGE_MUTANTS[next++]); }));
  console.log(`${caught} of ${PAGE_MUTANTS.length} page mutants caught`); if (caught !== PAGE_MUTANTS.length) process.exitCode = 1;
}
const MUTANTS = [
  ['ops.js', "ang = info.angle * fr * (isA ? 1 : -1)", "ang = info.angle * fr * (isA ? 0.9 : -0.9)", ['O12.0', 'O15']],
  ['ops.js', 'if (fa !== fb) return fa ? B : A;', 'if (fa !== fb) return fa ? A : B;', ['O13.0']],
  ['ops.js', '{ ...n, at: n.at - l.at }', '{ ...n }', ['O18']],
  ['ops.js', 'M.setCurve(e, a); M.setCurve(e2, b);', 'M.setCurve(e, a); M.setCurve(e2, a);', ['O12.2', 'O24']],
  ['ops.js', 'return { ...r, edges: [...r.edges.slice(0, at), id, ...r.edges.slice(at)] };', 'return r;', ['CRASH']],
  ['ops.js', "for (const q of w.problems) broken.push", "for (const q of []) broken.push", ['O3', 'O47']],
  ['ops.js', 'const flip = oa * (sa[0].fwd ? 1 : -1) ===', 'const flip = oa * (sa[0].fwd ? 1 : -1) !==', ['CRASH']],
  ['ops.js', 'M.edgeLength(piece, e) - want; if', 'M.edgeLength(piece, e) - L; if', ['O35']],
  ['ops.js', '), -o));   // outward', '), o));   // outward', ['O38', 'O39']],
  ['ops.js', 'const r = over(q, f.apex, leg); if', 'const r = over(q, f.apex, mid); if', ['O43']],
  ['ops.js', 'if (addToRuns(p, pid, x.id, d.edge, y.id)) r.note(', 'if (0) r.note(', ['CRASH']],
  ['ops.js', '[A[0], G.lerp(A[0], A[1], 1 / t),', '[A[0], G.lerp(A[0], A[1], 1),', ['D15', 'D23']],
  ['ops.js', "e.curve[end === 'to' ? e.curve.length - 1 : 0] = q.slice();", 'e.curve[0] = q.slice();', ['D20']],
  ['walk.js', 'export const TOLERANCE = 0.3;', 'export const TOLERANCE = 0.5;', ['W1']],
  ['walk.js', 'pos + (fwd ? n.at : L - n.at)', 'pos + n.at', ['W3']],
  ['walk.js', 'b.length - a.length - out.ease', 'b.length - a.length', ['W2']],
  ['model.js', 'while (i !== want && isMouth(piece, piece.edges[i].id) && guard <= n);', 'while (i !== want && guard <= n);', ['F7']],
  ['order.js', "if (crosses) { need(id, other, 'it ends part-way along this line'); continue; }", '', ['C3', 'C4']],
  ['order.js', "need(id, st.id, 'its mouth is on this line')", 'void 0', ['C2']],
  ['order.js', "if (ring) need(id, other, 'it closes this line into a ring');", '', ['C3']],
  ['print.js', 'export const PT = 72 / 2.54;', 'export const PT = 72 / 2.5;', ['P2.a4', 'P2.letter']],
  ['print.js', 'const ox = L.margin - pg.c * L.step.w,', 'const ox = L.margin - pg.c * L.win.w,', ['P5.a4']],
  ['print.js', '/ViewerPreferences << /PrintScaling /None >> ', '', ['P3.a4']],
  ['seamly.js', 'p[1] - L * Math.sin(rad(a))', 'p[1] + L * Math.sin(rad(a))', ['S2']],
  ['seamly.js', 'angleTo(p, q) + 90 +', 'angleTo(p, q) - 90 +', ['S2']],
  ['seamly.js', "n.attrs.reverse === '1'", "n.attrs.reverse === 'yes'", ['S5r']],
  ['seamly.js', 'const in0 = Math.min(CUT_IN / d.k, L / 2);', 'const in0 = 0;', ['S16']],
  ['seamly.js', 'this.lines.set(`${a.name}_${b.name}`, [a.p, b.p]);', 'void 0;', ['S17']],
  ['seamly.js', "reg('SplPath', smoothJoints(ch)", "reg('SplPath', ch", ['S18']],
  ['seamly.js', '  trimCorners(v, k,', '  void ((...a) => a)(v, k,', ['S19']],
  ['seamly.js', 'if (!u) throw new M.DraperError(`This', "if (!u) return 'cm'; if (0) throw new M.DraperError(`This", ['S21']],
  ['../draper.js', 'function loadExample() {', "function loadExample() { fetch('/log', { method: 'POST', body: JSON.stringify(S.pat) });", ['V1']],
  ['../draper.js', "const file = new File([data], name, { type }),", "new Image().src = `/x.png?${name}`; const file = new File([data], name, { type }),", ['V2']],
  ['../draper.html', "connect-src 'none'; ", '', ['V6']],
  ['../draper.html', '<div class="dp-app" id="app">', '<form action="/save"><div class="dp-app" id="app">', ['V7']],
  ['steps.js', "PLAIN = /^[^\\s\"=@:,/#]+$/", "PLAIN = /^[^\\s\"=:,/#]+$/", ['CRASH']],
  ['steps.js', "backOff: may('num')", "backof: may('num')", ['T1']],
  ['steps.js', "if (end !== m[2].length) fail(", "if (0) fail(", ['T4']],
  ['walk.js', "if (out.gather !== 1) out.ease =", "if (0) out.ease =", ['T5']],
  ['ops.js', "(at / A.length) * B.length", "at", ['T9']],
  ['project.js', "const bad = validate(pr); if (bad.length)", "const bad = validate(pr); if (0)", ['R2']],
  ['formula.js', "return op('^') ? a ** sign() : a;", "return op('^') ? a * sign() : a;", ['S13']],
];
async function negativeControl() {
  // every anchor first: a mutation that no longer applies proves nothing
  for (const [f, from] of MUTANTS) { const n = fs.readFileSync(path.join(REPO, 'draper', f), 'utf8').split(from).length - 1; if (n !== 1) { console.log(`FAIL anchor in ${f} matches ${n} times: ${from.slice(0, 70)}`); process.exitCode = 1; return; } }
  let caught = 0, next = 0; const one = async ([f, from, to, names]) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'draper-')), src = path.join(dir, 'draper'); fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}'); fs.cpSync(path.join(REPO, 'draper'), src, { recursive: true }); for (const n of ['draper.js', 'draper.html']) fs.copyFileSync(path.join(REPO, n), path.join(dir, n));
    const at = path.join(src, f), t = fs.readFileSync(at, 'utf8'); fs.writeFileSync(at, t.replace(from, () => to));
    let said = ''; await new Promise((r) => { const k = spawn(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), '--no-browser'], { env: { ...process.env, DRAPER_SRC: src, DRAPER_QUIET: '1' }, timeout: 60000 }); k.stdout.on('data', (d) => { said += d; }); k.stderr.on('data', (d) => { said += d; }); k.on('close', r); }); fs.rmSync(dir, { recursive: true, force: true });
    const red = [...said.matchAll(/^FAIL (\S+)/gm)].map((m) => m[1]), good = names.every((n) => red.includes(n)); if (good) caught++;
    console.log(`${good ? 'caught' : 'MISSED'} ${f}: ${from.slice(0, 60)}  -> ${red.join(' ') || said.split('\n').find((l) => /CRASH|Error/.test(l)) || 'nothing red'}${good ? '' : `  (wanted ${names.join()})`}`);
  };
  await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, async () => { while (next < MUTANTS.length) await one(MUTANTS[next++]); }));
  console.log(`${caught} of ${MUTANTS.length} mutants caught`); if (caught !== MUTANTS.length) process.exitCode = 1;
}

if (args.includes('--negative-control')) await negativeControl();
else if (args.includes('--page-control')) await pageControl();
else {
  try { if (!ONLY) await partOne(); if (!args.includes('--no-browser')) await partTwo(); } catch (e) { console.log(`FAIL CRASH ${e.stack}`); results.push({ name: 'CRASH', ok: false }); }
  const bad = results.filter((r) => !r.ok); console.log(`\n${results.length - bad.length} passed, ${bad.length} failed`); if (bad.length) { console.log(bad.map((b) => `  ${b.name}`).join('\n')); }
  process.exitCode = bad.length ? 1 : 0; if (!args.includes('--no-browser')) setTimeout(() => process.exit(process.exitCode), 200);
}
