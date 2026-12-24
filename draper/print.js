/* draper/print.js — the pattern at full size on tiled pages, as a PDF. Pure, no library: the file is written here, so it
   works offline and the tests can read every number back.

   All layout is in cm. A SHEET is the whole pattern laid out on one big rectangle; pages are windows onto it, each
   overlapping the next by OVERLAP. A mark drawn on the sheet inside an overlap therefore prints on both pages, and the
   pages are right when the two copies lie on top of each other. */
import * as G from './geom.js';
import * as M from './model.js';
import { drillHoles } from './make.js';
import { cutLine, stitchParts, dartCap } from './ops.js';

export const PAPER = { a4: { name: 'A4', w: 21.0, h: 29.7 }, letter: { name: 'US Letter', w: 21.59, h: 27.94 } };
export const PT = 72 / 2.54;              // PDF points in a cm
export const SQUARE = 5;                  // the test square, cm
const MARGIN = 1.0, OVERLAP = 1.0, GAP = 1.0;

/* ------------------------------------------------------------ what a piece draws, in its own cm */
export function pieceDrawing(pat, id) {
  const pc = M.pieceOf(pat, id), o = M.orientation(pc), cut = cutLine(pc), out = { cut, stitch: [], thin: [], notches: [], texts: [], fold: [], drills: [], lines: [] };
  for (const s of stitchParts(pc)) out.stitch.push(s.pts);
  for (const d of pc.darts || []) { const f = M.dartInfo(pc, d); out.thin.push([f.from, f.apex, f.to]); out.thin.push([f.apex, dartCap(pc, d)]); }
  for (const e of pc.edges) {
    const ch = M.edgeChain(pc, e), sa = M.allowanceOf(pc, e);
    for (const n of e.notches || []) { const q = G.chainAt(ch, n.at), nrm = G.mul(G.perp(q.tangent), -o); out.notches.push([q.point, G.add(q.point, G.mul(nrm, Math.max(sa, 0.4)))]); if (M.isMatch(n)) out.texts.push({ at: G.add(G.add(q.point, G.mul(nrm, -0.45)), [0, 0.12]), size: 0.36, text: n.id, align: 'middle' }); }
  }
  const box = G.bounds(cut), c = labelSpot(pc);
  const lines = [M.pieceName(pat, id), pat.name || '', `Cut ${pc.cut || 1}${M.foldEdges(pc).length ? ' on the fold' : pc.mirror ? ' (mirrored pair)' : ''}${pc.fabric ? `, ${pc.fabric}` : ''}`, pc.blank === 'folded' ? 'Folded blank: fold along the line' : pc.blank === 'face' ? 'Face only: cut the inside from the same piece' : ''];
  lines.filter(Boolean).forEach((t, i) => out.texts.push({ at: [c[0], c[1] + i * 0.55], size: i ? 0.36 : 0.5, text: t, align: 'middle' }));
  if (pc.grain) out.grain = pc.grain;
  for (const m of (pc.marks || []).filter((k) => k.kind !== 'drill')) { out.thin.push([G.add(m.at, [-0.3, 0]), G.add(m.at, [0.3, 0])], [G.add(m.at, [0, -0.3]), G.add(m.at, [0, 0.3])]); if (m.label) out.texts.push({ at: G.add(m.at, [0.4, 0.1]), size: 0.3, text: m.label }); }
  /* drill holes: a ring with a cross through it, at every dart point and wherever one was put */
  for (const m of drillHoles(pc)) { out.thin.push(Array.from({ length: 13 }, (_, i) => [m.at[0] + 0.2 * Math.cos((i * Math.PI) / 6), m.at[1] + 0.2 * Math.sin((i * Math.PI) / 6)]), [G.add(m.at, [-0.35, 0]), G.add(m.at, [0.35, 0])], [G.add(m.at, [0, -0.35]), G.add(m.at, [0, 0.35])]); out.texts.push({ at: G.add(m.at, [0.45, 0.12]), size: 0.28, text: m.label ? `drill: ${m.label}` : 'drill' }); out.drills.push(m.at); }
  /* lengthen/shorten: a double line; the fold of a folded blank: one line */
  for (const l of pc.lines || []) { const u = G.unit(G.sub(l.b, l.a)), n = G.perp(u), mid = G.lerp(l.a, l.b, 0.5), up = Math.abs(u[1]) > 0.7; if (l.kind === 'lengthen') { out.thin.push([G.add(l.a, G.mul(n, 0.12)), G.add(l.b, G.mul(n, 0.12))], [G.add(l.a, G.mul(n, -0.12)), G.add(l.b, G.mul(n, -0.12))]); out.texts.push({ at: G.add(mid, up ? [0.5, 0] : [0, -0.35]), size: 0.3, text: 'lengthen or shorten here', align: 'middle', rotate: up }); } else { out.thin.push([l.a, l.b]); out.texts.push({ at: G.add(mid, up ? [0.4, 0] : [0, -0.25]), size: 0.3, text: 'fold line', align: 'middle', rotate: up }); } out.lines.push({ kind: l.kind, a: l.a, b: l.b }); }
  for (const f of M.foldEdges(pc)) { const p = G.chainFlatten(M.edgeChain(pc, M.edgeOf(pc, f))), a = p[0], b = p[p.length - 1]; if (G.dist(a, b) > 3) out.fold.push([a, b]); }
  out.box = box; return out;
}
function labelSpot(pc) {
  const poly = M.outlinePoly(pc, 0.05), c = G.polyCentroid(poly); if (G.inPoly(poly, c)) return c;
  const b = G.bounds(poly); let best = c, bd = -1;
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const q = [b.x0 + (b.w * i) / 12, b.y0 + (b.h * j) / 12]; if (!G.inPoly(poly, q)) continue; const d = Math.min(...poly.map((k) => G.dist(k, q))); if (d > bd) { bd = d; best = q; } }
  return best;
}

/* ------------------------------------------------------------ the sheet and its pages */
export function layout(pat, opts = {}) {
  const paper = PAPER[opts.paper || 'a4']; if (!paper) throw new M.DraperError(`Unknown paper "${opts.paper}".`);
  const land = !!opts.landscape, W = land ? paper.h : paper.w, H = land ? paper.w : paper.h, margin = opts.margin ?? MARGIN, overlap = opts.overlap ?? OVERLAP;
  const win = { w: W - 2 * margin, h: H - 2 * margin }, step = { w: win.w - overlap, h: win.h - overlap };
  const ids = (opts.pieces || Object.keys(pat.pieces)).filter((id) => pat.pieces[id]);
  if (!ids.length) throw new M.DraperError('There is no piece to print.');
  const items = ids.map((id) => ({ id, d: pieceDrawing(pat, id) })).sort((a, b) => b.d.box.h - a.d.box.h);
  const key = { w: SQUARE + 9, h: SQUARE + 0.6 };                    // the test square and its words, always top left
  let best = null;
  for (let cols = 1; cols <= 14; cols++) {
    const maxW = cols * step.w + overlap - 0.6, placed = [], pad = 0.6;
    if (items.some((it) => it.d.box.w > maxW - pad) || key.w > maxW) continue;
    // skyline packing: each piece as high as it will go, then as far left
    const sky = [{ x: pad, w: key.w + GAP, y: pad + key.h + GAP }, { x: pad + key.w + GAP, w: Math.max(0, maxW - pad - key.w - GAP), y: pad }].filter((s) => s.w > 0);
    for (const it of items) {
      let pos = null;
      for (let i = 0; i < sky.length; i++) { let y = 0, k = i, need = it.d.box.w; const x = sky[i].x; if (x + it.d.box.w > maxW + 1e-9) break; while (need > 1e-9 && k < sky.length) { y = Math.max(y, sky[k].y); need -= sky[k].w; k++; } if (!pos || y < pos.y - 1e-9) pos = { x, y }; }
      if (!pos) { pos = { x: pad, y: Math.max(...sky.map((s) => s.y)) }; }
      placed.push({ ...it, dx: pos.x - it.d.box.x0, dy: pos.y - it.d.box.y0 });
      const nx = pos.x, nw = it.d.box.w + GAP, ny = pos.y + it.d.box.h + GAP, next = [];
      for (const s of sky) { const a = s.x, b = s.x + s.w; if (b <= nx + 1e-9 || a >= nx + nw - 1e-9) { next.push(s); continue; } if (a < nx) next.push({ x: a, w: nx - a, y: s.y }); if (b > nx + nw) next.push({ x: nx + nw, w: b - nx - nw, y: s.y }); }
      next.push({ x: nx, w: nw, y: ny }); next.sort((a, b) => a.x - b.x); sky.splice(0, sky.length, ...next);
    }
    const h = Math.max(pad + key.h, ...placed.map((q) => q.dy + q.d.box.y1)) + 0.6, wd = Math.max(pad + key.w, ...placed.map((q) => q.dx + q.d.box.x1)) + 0.6;
    const nc = Math.max(1, Math.ceil((wd - overlap) / step.w - 1e-9)), nr = Math.max(1, Math.ceil((h - overlap) / step.h - 1e-9));
    const pages = [];
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { const x0 = c * step.w, y0 = r * step.h, b = { x0, y0, x1: x0 + win.w, y1: y0 + win.h }; if ((r === 0 && c === 0) || placed.some((q) => touches(q, b))) pages.push({ r, c, name: `${String.fromCharCode(65 + r)}${c + 1}` }); }
    if (!best || pages.length < best.pages.length) best = { paper, W, H, margin, overlap, win, step, cols: nc, rows: nr, pages, placed, pad };
  }
  if (!best) throw new M.DraperError('A piece is too wide to lay out.');
  return best;
}
/* Does any of a placed piece fall in a page's window? Edges through it, or the window inside the piece. */
function touches(q, b) {
  const pts = q.d.cut.map((p) => [p[0] + q.dx, p[1] + q.dy]), inB = (p) => p[0] > b.x0 && p[0] < b.x1 && p[1] > b.y0 && p[1] < b.y1;
  const box = G.bounds(pts); if (box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1) return false;
  if (pts.some(inB)) return true;
  const c = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
  for (let i = 0; i < pts.length; i++) for (let k = 0; k < 4; k++) if (G.segsCross(pts[i], pts[(i + 1) % pts.length], c[k], c[(k + 1) % 4])) return true;
  return G.inPoly(pts, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]);
}

/* ------------------------------------------------------------ drawing on the sheet */
/* Every stroke and word of the sheet, once: { line, w (pt), dash, grey, close } or { text }. */
export function sheetOps(pat, L) {
  const ops = [], P = L.pad, line = (pts, o = {}) => ops.push({ line: pts, w: 0.6, ...o });
  // test square
  ops.push({ rect: [P, P, SQUARE, SQUARE], w: 0.8, test: true });
  const tx = P + SQUARE + 0.5, words = [`Test square: ${SQUARE} x ${SQUARE} cm`, 'Print at 100 % (actual size).', 'Measure this square before cutting.', `${L.paper.name}, ${L.pages.length} page${L.pages.length > 1 ? 's' : ''}, ${L.rows} row${L.rows > 1 ? 's' : ''} by ${L.cols} column${L.cols > 1 ? 's' : ''}.`, 'Overlap the pages until the diamonds and', 'the dashed lines lie on each other.'];
  words.forEach((t, i) => ops.push({ text: t, at: [tx, P + 0.45 + i * 0.6], size: 0.36 }));
  // alignment: a dashed line down the middle of every overlap, a diamond where lines cross and half-way between
  const half = L.overlap / 2, W = L.cols * L.step.w + L.overlap, H = L.rows * L.step.h + L.overlap, xs = [], ys = [];
  for (let c = 1; c < L.cols; c++) xs.push(c * L.step.w + half); for (let r = 1; r < L.rows; r++) ys.push(r * L.step.h + half);
  for (const x of xs) line([[x, 0], [x, H]], { w: 0.4, dash: [3, 3], grey: 0.55 });
  for (const y of ys) line([[0, y], [W, y]], { w: 0.4, dash: [3, 3], grey: 0.55 });
  const dia = ([x, y]) => { const k = 0.3; ops.push({ line: [[x - k, y], [x, y - k], [x + k, y], [x, y + k]], close: true, w: 0.6, mark: true }); };
  for (const x of xs) for (let r = 0; r < L.rows; r++) dia([x, r * L.step.h + half + L.step.h / 2]);
  for (const y of ys) for (let c = 0; c < L.cols; c++) dia([c * L.step.w + half + L.step.w / 2, y]);
  for (const x of xs) for (const y of ys) dia([x, y]);
  for (const q of L.placed) {
    const T = (p) => [p[0] + q.dx, p[1] + q.dy], d = q.d;
    line(d.cut.map(T), { close: true, w: 1.0, cut: q.id });
    for (const s of d.stitch) line(s.map(T), { w: 0.5, dash: [4, 2.5], grey: 0.25 });
    for (const s of d.thin) line(s.map(T), { w: 0.5, grey: 0.25 });
    for (const s of d.notches) line(s.map(T), { w: 1.0 });
    if (d.grain) { const [a, b] = d.grain.map(T); arrow(line, a, b); arrow(line, b, a); const v = G.unit(G.sub(b, a)); ops.push({ text: 'grain', at: G.add(G.lerp(a, b, 0.5), [0.2 * Math.abs(v[1]) + 0.1, -0.2 * Math.abs(v[0])]), size: 0.3 }); }
    for (const [a, b] of d.fold) { const u = G.unit(G.sub(b, a)), c = G.sub(T(G.polyCentroid(d.cut)), T(a)), n0 = G.perp(u), n = G.dot(n0, c) > 0 ? n0 : G.mul(n0, -1), A = G.add(T(a), G.mul(u, G.dist(a, b) * 0.2)), B = G.add(T(b), G.mul(u, -G.dist(a, b) * 0.2)), k = 0.7; line([A, G.add(A, G.mul(n, k)), G.add(B, G.mul(n, k)), B], { w: 0.7 }); ops.push({ text: 'place on fold', at: G.add(G.lerp(A, B, 0.5), G.mul(n, k + 0.25)), size: 0.32, rotate: Math.abs(u[1]) > 0.7 }); }
    for (const t of d.texts) ops.push({ text: t.text, at: T(t.at), size: t.size, align: t.align, rotate: t.rotate });
  }
  return ops;
}
function arrow(line, a, b) { const u = G.unit(G.sub(b, a)), n = G.perp(u); line([a, b], { w: 0.7 }); line([G.add(b, G.add(G.mul(u, -0.5), G.mul(n, 0.2))), b, G.add(b, G.add(G.mul(u, -0.5), G.mul(n, -0.2)))], { w: 0.7 }); }

/* ------------------------------------------------------------ the PDF */
const n3 = (x) => { const s = (Math.round(x * 1000) / 1000).toFixed(3).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
/* Text in the standard Helvetica's own encoding; anything outside it prints as "?". */
const winAnsi = (s) => [...String(s)].map((c) => { const k = c.codePointAt(0); return k >= 32 && k <= 126 ? c : k >= 0xa1 && k <= 0xff ? String.fromCharCode(k) : ({ '\u2013': '\x96', '\u2014': '\x97', '\u2018': '\x91', '\u2019': '\x92', '\u201c': '\x93', '\u201d': '\x94', '\u2022': '\x95' })[c] || (c === '\u00a0' ? ' ' : '?'); }).join('');
const esc = (s) => winAnsi(s).replace(/[\\()]/g, (c) => `\\${c}`);
const HELV = { narrow: /[ijl.,:;'|!ftI ()[\]/]/, wide: /[mwMW%@]/ };
const textWidth = (s, size) => [...s].reduce((a, c) => a + (HELV.narrow.test(c) ? 0.29 : HELV.wide.test(c) ? 0.86 : /[A-Z]/.test(c) ? 0.69 : 0.55), 0) * size;

export function tiledPdf(pat, opts = {}) {
  const L = layout(pat, opts), ops = sheetOps(pat, L), HP = L.H * PT, objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  add(''); add(''); const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const kids = [];
  for (const pg of L.pages) {
    const ox = L.margin - pg.c * L.step.w, oy = L.margin - pg.r * L.step.h, X = (x) => (x + ox) * PT, Y = (y) => HP - (y + oy) * PT;
    const vis = { x0: pg.c * L.step.w, y0: pg.r * L.step.h }; vis.x1 = vis.x0 + L.win.w; vis.y1 = vis.y0 + L.win.h;
    const c = ['q', `${n3(L.margin * PT)} ${n3(L.margin * PT)} ${n3(L.win.w * PT)} ${n3(L.win.h * PT)} re W n`, '1 J 1 j'];
    for (const o of ops) {
      const pts = o.line || (o.rect ? [[o.rect[0], o.rect[1]], [o.rect[0] + o.rect[2], o.rect[1] + o.rect[3]]] : [o.at]), b = G.bounds(pts), r = o.text ? 8 : 0.2;
      if (b.x1 < vis.x0 - r || b.x0 > vis.x1 + r || b.y1 < vis.y0 - r || b.y0 > vis.y1 + r) continue;
      if (o.text != null) {
        const s = o.size * PT, w = o.align === 'middle' ? textWidth(o.text, s) / 2 : 0;
        c.push(o.rotate ? `BT /F1 ${n3(s)} Tf 0 1 -1 0 ${n3(X(o.at[0]) + s * 0.3)} ${n3(Y(o.at[1]) - textWidth(o.text, s) / 2)} Tm (${esc(o.text)}) Tj ET` : `BT /F1 ${n3(s)} Tf ${n3(X(o.at[0]) - w)} ${n3(Y(o.at[1]))} Td (${esc(o.text)}) Tj ET`); continue;
      }
      c.push(`${n3(o.w)} w [${(o.dash || []).join(' ')}] 0 d ${n3(o.grey || 0)} G`);
      if (o.rect) c.push(`${n3(X(o.rect[0]))} ${n3(Y(o.rect[1] + o.rect[3]))} ${n3(o.rect[2] * PT)} ${n3(o.rect[3] * PT)} re S${o.test ? ' % test square' : ''}`);
      else c.push(`${o.line.map((q, i) => `${n3(X(q[0]))} ${n3(Y(q[1]))} ${i ? 'l' : 'm'}`).join(' ')} ${o.close ? 's' : 'S'}`);
    }
    // the page's own name, in the corner no overlap covers
    const lab = `${pg.name}   ${pat.name || ''}`;
    c.push(`BT /F1 9 Tf 0.35 g ${n3((L.margin + L.win.w - L.overlap) * PT - textWidth(lab, 9))} ${n3((L.margin + L.overlap) * PT)} Td (${esc(lab)}) Tj ET`, 'Q');
    const body = c.join('\n'), stream = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n3(L.W * PT)} ${n3(HP)}] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${stream} 0 R >>`));
  }
  objs[0] = '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>';   // ask the viewer not to fit to page
  objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const info = add(`<< /Title (${esc(pat.name || 'Pattern')}) /Producer (draper) >>`);
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const at = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return { bytes, layout: L };
}
