/* draper/body.js — a body to draw on, and where the block lies on it. Pure: no DOM.

   A BODY comes from one of two places and gives the same things either way:
     fromMeasurements(m)   a dress-form shape. Each level is two half ellipses (front and back) that share the half width.
                           MEASURED, frozen: the circumferences and the lengths. AUTHORED, flagged: every depth (no side view was
                           given), the shoulder slope, the neck drop. SOLVED, reported: the half width of each level, from its
                           circumference. Above the bust nothing was measured round the body, so the width there is authored
                           and its circumference is only reported.
     fromScan(mesh, o)     an OBJ or STL scan (parseMesh). Its units and its up axis are asked for, never guessed.
   body = { source, placeholder, mesh: { positions, index }, levels, neckHalf, inputs: [{ id, value, kind, note }], solved, notes }
   Lengths are cm. x is across the body, positive toward the wearer's LEFT; y is up; z is toward the front.

   The MAP between a block and the body is by height and girth, one quarter of the body at a time, and it is APPROXIMATE:
   a height on the piece is a height on the body (in bands between the waist, bust, underarm, shoulder tip and neck point),
   and a share of the way across the piece (darts taken out) is the same share of the way round that quarter. */
import * as G from './geom.js';
import { DraperError, outlinePoly, edgeOf } from './model.js';

const fail = (m) => { throw new DraperError(m); };
const mix = (a, b, t) => a + (b - a) * t, smooth = (t) => t * t * (3 - 2 * t), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* The demo body of tools/draper/demos/measurements.json. PLACEHOLDER: round numbers, not anyone's body. */
export const PLACEHOLDER = { units: 'cm', source: "PLACEHOLDER: round numbers for testing. Not anyone's body. Replace every one before cutting cloth.", values: { height: 170, bust: 88, underbust: 75, waist: 70, hip: 94, back_length: 42, front_length: 44, shoulder: 12.6, neck: 35, armhole_depth: 21, bust_height: 27, bust_span: 18.4, arm_length: 60, upper_arm: 28, wrist: 15.5, head: 56, waist_to_hip: 20 } };

/* What is not measured and has to be chosen to draw a body at all. Every one is listed on the body as "assumed". */
export const ASSUMED = {
  depth: { hip: 0.235, waist: 0.245, underbust: 0.25, bust: 0.27 },     // front-to-back depth, as a share of the circumference
  front: { hip: 0.42, waist: 0.5, underbust: 0.5, bust: 0.58 },         // how much of that depth is in front of the side line
  tipDepth: [8.5, 9],                                                   // half depths at the shoulder tip's height, front and back, cm
  slope: 20,                                                            // shoulder slope, degrees below level
  neckRise: 1 / 16,                                                     // the neck point stands this share of the neck above the nape
  neckDrop: 1.5,                                                        // the front neck lies the neck's half width plus this below the neck point, cm
  underbust: 7.5,                                                       // the underbust level, cm below the bust level
  neckTop: 4, below: 4,                                                 // how far the neck and the hips are drawn past their levels, cm
};

/* ------------------------------------------------------------ the section: two half ellipses */
/* A quarter of an ellipse with half axes a and b, by the midpoint rule on the speed of [a sin t, b cos t]. */
export function quarterArc(a, b, n = 256) { let s = 0; const k = Math.PI / 2 / n; for (let i = 0; i < n; i++) { const t = (i + 0.5) * k; s += Math.hypot(a * Math.cos(t), b * Math.sin(t)); } return s * k; }
export const girth = (a, bf, bb) => 2 * (quarterArc(a, bf) + quarterArc(a, bb));
/* The half width that gives the circumference C with the half depths bf and bb. */
export function solveWidth(C, bf, bb) {
  if (!(C > 2 * (bf + bb) + 1e-6)) fail(`A circumference of ${C} cm cannot go round a depth of ${(bf + bb).toFixed(1)} cm.`);
  let lo = 1e-6, hi = C / 2; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (girth(m, bf, bb) < C) lo = m; else hi = m; } return (lo + hi) / 2;
}

/* ------------------------------------------------------------ a body from measurements */
const NEEDS = ['bust', 'waist', 'hip', 'back_length', 'front_length', 'bust_height', 'armhole_depth', 'shoulder', 'neck', 'waist_to_hip'];
/* m: { units: 'cm', values, source }. o.depths: { hip|waist|underbust|bust: { front, back } } half depths read off a side view, cm:
   given, they are measured and nothing is assumed there. o.assume overrides ASSUMED. */
export function fromMeasurements(m, o = {}) {
  if (!m || typeof m !== 'object') fail('Give the measurements.');
  if (m.units !== 'cm') fail(m.units ? `The measurements are in "${m.units}". The body is drawn in cm: convert them and say units: "cm".` : 'The measurements do not say their units. Say units: "cm"; nothing is guessed from the size of the numbers.');
  const A = { ...ASSUMED, ...(o.assume || {}) }, given = m.values || {}, inputs = [], v = {}, placeholder = /PLACEHOLDER/.test(String(m.source || ''));
  const say = (id, value, kind, note = '') => inputs.push({ id, value, kind, note });
  for (const k of [...NEEDS, 'underbust', 'bust_span']) {
    const x = Number(given[k]);
    if (Number.isFinite(x) && x > 0) { v[k] = x; say(k, x, placeholder ? 'placeholder' : 'measured', placeholder ? 'PLACEHOLDER value' : ''); }
    else if (NEEDS.includes(k)) { v[k] = PLACEHOLDER.values[k]; say(k, v[k], 'placeholder', 'not measured: the PLACEHOLDER value stands in'); }
  }
  /* heights above the waist. Lengths taken down the surface are used as heights: approximate. */
  const n = v.neck / (2 * Math.PI), nape = v.back_length, np = nape + v.neck * A.neckRise, slope = (A.slope * Math.PI) / 180;
  const L = { bottom: -v.waist_to_hip - A.below, hip: -v.waist_to_hip, waist: 0, bust: v.front_length - v.bust_height, underarm: v.back_length - v.armhole_depth, shoulder_tip: np - v.shoulder * Math.sin(slope), cf_neck: np - n - A.neckDrop, cb_neck: nape, neck_point: np, top: np + A.neckTop };
  L.underbust = L.bust - A.underbust;
  if (!(L.bust > 2 && L.bust < L.shoulder_tip - 2 && L.underarm > 2 && L.underarm < L.shoulder_tip - 2)) fail('The lengths do not make a body: the bust and the underarm have to lie between the waist and the shoulder.');
  if (L.underbust < 1) L.underbust = L.bust / 2;
  say('neck half width', n, 'assumed', 'the neck is taken to be round');
  say('shoulder slope', A.slope, 'assumed', 'degrees; not measured');
  say('neck point above the nape', np - nape, 'assumed', 'a sixteenth of the neck');
  say('front neck below the neck point', np - L.cf_neck, 'assumed', `the neck's half width plus ${A.neckDrop} cm`);
  say('underbust level below the bust', L.bust - L.underbust, 'assumed', 'not measured');
  say('heights', 'approximate', 'assumed', 'back length, front length, bust height and armhole depth are taken down the surface and used as heights');
  /* the four measured rings, each with its depths */
  const rings = [];
  for (const k of ['hip', 'waist', 'underbust', 'bust']) {
    if (v[k] == null) continue; const d = o.depths && o.depths[k]; let bf, bb;
    if (d && d.front > 0 && d.back > 0) { bf = d.front; bb = d.back; say(`${k} depth`, bf + bb, 'measured', `from a side view: ${bf} cm in front, ${bb} cm behind`); }
    else { const D = v[k] * A.depth[k]; bf = D * A.front[k]; bb = D - bf; say(`${k} depth`, D, 'assumed', `no side view: ${(A.depth[k] * 100).toFixed(1)} % of the circumference, ${(A.front[k] * 100).toFixed(0)} % of it in front. ${bf.toFixed(1)} cm in front, ${bb.toFixed(1)} cm behind`); }
    rings.push({ id: k, h: L[k], C: v[k], bf, bb, a: solveWidth(v[k], bf, bb) });
  }
  rings.sort((p, q) => p.h - q.h);
  const bust = rings[rings.length - 1], tip = { h: L.shoulder_tip, a: n + v.shoulder * Math.cos(slope), bf: A.tipDepth[0], bb: A.tipDepth[1] };
  say('depth at the shoulder tip', A.tipDepth[0] + A.tipDepth[1], 'assumed', `${A.tipDepth[0]} cm in front, ${A.tipDepth[1]} cm behind`);
  say('width above the bust', tip.a * 2, 'assumed', 'nothing was measured round the body above the bust: the width runs from the bust to the shoulder tips, and the circumference there is only reported');
  const memo = new Map();
  /* { a, bf, bb } at a height */
  const at = (h) => {
    const key = Math.round(h * 1e4); let s = memo.get(key); if (s) return s;
    if (h <= rings[0].h) s = { a: rings[0].a, bf: rings[0].bf, bb: rings[0].bb };
    else if (h <= bust.h) { let i = 0; while (rings[i + 1].h < h) i++; const p = rings[i], q = rings[i + 1], t = smooth((h - p.h) / (q.h - p.h)), bf = mix(p.bf, q.bf, t), bb = mix(p.bb, q.bb, t); s = { a: solveWidth(mix(p.C, q.C, t), bf, bb), bf, bb }; }
    else if (h <= tip.h) { const t = smooth((h - bust.h) / (tip.h - bust.h)); s = { a: mix(bust.a, tip.a, t), bf: mix(bust.bf, tip.bf, t), bb: mix(bust.bb, tip.bb, t) }; }
    else if (h < L.neck_point) { const t = (h - tip.h) / (L.neck_point - tip.h); s = { a: mix(tip.a, n, t), bf: mix(tip.bf, n, t), bb: mix(tip.bb, n, t) }; }
    else s = { a: n, bf: n, bb: n };
    if (memo.size < 20000) memo.set(key, s); return s;
  };
  const solved = [...rings.map((r) => ({ level: r.id, h: r.h, girth: r.C, width: 2 * r.a, front: r.bf, back: r.bb, measured: true })), ...['underarm', 'shoulder_tip'].map((k) => { const s = at(L[k]); return { level: k, h: L[k], girth: girth(s.a, s.bf, s.bb), width: 2 * s.a, front: s.bf, back: s.bb, measured: false }; })];
  /* the mesh: a ring every cm and at every level, 64 round */
  const hs = [...new Set([...Object.values(L), ...Array.from({ length: Math.floor(L.top - L.bottom) + 1 }, (_, i) => L.bottom + i)].map((h) => Math.round(h * 1000) / 1000))].sort((p, q) => p - q), N = 64, pos = [], idx = [];
  for (const h of hs) { const s = at(h); for (let j = 0; j < N; j++) { const t = (j / N) * 2 * Math.PI, c = Math.cos(t); pos.push(s.a * Math.sin(t), h, (c >= 0 ? s.bf : s.bb) * c); } }
  for (let i = 0; i + 1 < hs.length; i++) for (let j = 0; j < N; j++) { const p = i * N + j, q = i * N + ((j + 1) % N); idx.push(p, q, p + N, q, q + N, p + N); }
  const cap = (i, h, up) => { const c = pos.length / 3; pos.push(0, h, 0); for (let j = 0; j < N; j++) { const p = i * N + j, q = i * N + ((j + 1) % N); if (up) idx.push(c, p, q); else idx.push(c, q, p); } };
  cap(0, L.bottom, false); cap(hs.length - 1, L.top, true);
  const body = { source: 'measurements', placeholder, mesh: { positions: new Float32Array(pos), index: new Uint32Array(idx) }, levels: L, neckHalf: n, inputs, solved, notes: [], at, values: v, axis: () => [0, 0] };
  body.quarter = (h, side, hand) => { const s = at(h), b = side === 'front' ? s.bf : -s.bb, K = 48, pts = []; for (let i = 0; i <= K; i++) { const t = (i / K) * Math.PI / 2; pts.push([hand * s.a * Math.sin(t), b * Math.cos(t)]); } return arcs(pts); };
  if (v.bust_span) body.notes.push(`Bust span ${v.bust_span} cm is kept to check where the block's bust point lands; the body itself has no bust points.`);
  return body;
}
/* A polyline in (x, z) with its running length. */
function arcs(pts) { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, s, length: s[s.length - 1] }; }

/* ------------------------------------------------------------ a scan: OBJ and STL */
const text = (bytes) => { let s = ''; const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return s; };
/* bytes: ArrayBuffer or Uint8Array of an .obj or .stl file. Returns { positions: Float32Array, index: Uint32Array, kind } in the
   file's own units and axes. Vertices of an STL that lie on the same spot are made one. */
export function parseMesh(bytes, name = '') {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); if (u.length < 16) fail('The file is empty.');
  const ext = String(name).toLowerCase().split('.').pop(), view = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const count = u.length >= 84 ? view.getUint32(80, true) : -1, binary = u.length === 84 + 50 * count && count > 0;
  if (binary) return weld((put) => { for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) { const o = 84 + 50 * i + 12 + 12 * k; put(view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)); } }, 'STL');
  const t = text(u);
  if (ext === 'stl' || /^\s*solid\b/.test(t)) { const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g; const out = weld((put) => { let m; while ((m = re.exec(t))) put(Number(m[1]), Number(m[2]), Number(m[3])); }, 'STL'); return out; }
  if (ext === 'obj' || /^\s*(#|v |o |g |mtllib)/m.test(t)) {
    const pos = [], idx = [];
    for (const raw of t.split(/\r?\n/)) {
      const p = raw.trim().split(/\s+/);
      if (p[0] === 'v') { const q = [Number(p[1]), Number(p[2]), Number(p[3])]; if (!q.every(Number.isFinite)) fail('A vertex in the OBJ file is not three numbers.'); pos.push(...q); }
      else if (p[0] === 'f') { const nv = pos.length / 3, f = p.slice(1).map((w) => { const i = parseInt(w, 10); return i < 0 ? nv + i : i - 1; }); if (f.some((i) => !(i >= 0 && i < nv))) fail('A face in the OBJ file names a vertex that is not there.'); for (let k = 1; k + 1 < f.length; k++) idx.push(f[0], f[k], f[k + 1]); }
    }
    if (!idx.length) fail('The OBJ file has no faces.'); return { positions: new Float32Array(pos), index: new Uint32Array(idx), kind: 'OBJ' };
  }
  return fail('The file is not an OBJ or an STL mesh.');
}
function weld(feed, kind) {
  const seen = new Map(), pos = [], idx = [];
  feed((x, y, z) => { if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) fail('A vertex in the STL file is not three numbers.'); const k = `${x},${y},${z}`; let i = seen.get(k); if (i == null) { i = pos.length / 3; seen.set(k, i); pos.push(x, y, z); } idx.push(i); });
  if (idx.length < 3 || idx.length % 3) fail('The STL file has no whole triangles.'); return { positions: new Float32Array(pos), index: new Uint32Array(idx), kind };
}

export const UNITS = { mm: 0.1, cm: 1, m: 100, in: 2.54 }, UPS = ['y', 'z'];
/* Where the levels of a scan are taken to be when they are not given: shares of its height. Each is flagged as estimated. */
const SHARE = { hip: 0.53, waist: 0.63, underbust: 0.69, bust: 0.73, underarm: 0.755, shoulder_tip: 0.815, cf_neck: 0.82, cb_neck: 0.85, neck_point: 0.86 };
/* o: { units: 'mm'|'cm'|'m'|'in', up: 'y'|'z', turned: the scan faces away, levels: heights above its lowest point in cm }. */
export function fromScan(mesh, o = {}) {
  if (!UNITS[o.units]) fail('Say the units of the scan: mm, cm, m or in. They are not guessed from the size of the numbers.');
  if (!UPS.includes(o.up)) fail('Say which axis of the scan points up: y or z.');
  const k = UNITS[o.units], src = mesh.positions, n = src.length / 3, pos = new Float32Array(src.length), turn = o.turned ? -1 : 1;
  /* y up keeps x, y, z. z up: x stays, the scan's z is up, and its -y is the front (the handedness is kept). */
  for (let i = 0; i < n; i++) { const x = src[3 * i] * k, y = src[3 * i + 1] * k, z = src[3 * i + 2] * k; pos[3 * i] = turn * x; pos[3 * i + 1] = o.up === 'y' ? y : z; pos[3 * i + 2] = turn * (o.up === 'y' ? z : -y); }
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const q = pos[3 * i + c]; if (q < lo[c]) lo[c] = q; if (q > hi[c]) hi[c] = q; }
  const cx = (lo[0] + hi[0]) / 2, cz0 = (lo[2] + hi[2]) / 2; for (let i = 0; i < n; i++) { pos[3 * i] -= cx; pos[3 * i + 1] -= lo[1]; pos[3 * i + 2] -= cz0; }
  const H = hi[1] - lo[1], inputs = [{ id: 'units', value: o.units, kind: 'measured', note: 'as said' }, { id: 'up axis', value: o.up, kind: 'measured', note: 'as said' }, { id: 'height of the scan', value: H, kind: 'measured', note: 'from the file' }], L = { bottom: 0, top: H };
  if (!(H > 20 && H < 260)) fail(`In ${o.units} the scan is ${H.toFixed(1)} cm tall. Check the units and the up axis.`);
  for (const [id, share] of Object.entries(SHARE)) { const g = o.levels && Number(o.levels[id]); if (Number.isFinite(g) && g > 0 && g < H) { L[id] = g; inputs.push({ id: `${id} height`, value: g, kind: 'measured', note: 'as typed' }); } else { L[id] = share * H; inputs.push({ id: `${id} height`, value: L[id], kind: 'assumed', note: `not given: ${(share * 100).toFixed(1)} % of the scan's height. Type the real height` }); } }
  /* triangles by the cm of height they cross, so a level is cut without reading them all */
  const idx = mesh.index, T = idx.length / 3, bands = Array.from({ length: Math.ceil(H) + 1 }, () => []);
  for (let t = 0; t < T; t++) { const a = pos[3 * idx[3 * t] + 1], b = pos[3 * idx[3 * t + 1] + 1], c = pos[3 * idx[3 * t + 2] + 1]; for (let q = Math.max(0, Math.floor(Math.min(a, b, c))); q <= Math.min(bands.length - 1, Math.floor(Math.max(a, b, c))); q++) bands[q].push(t); }
  const cuts = new Map();
  /* the level cut: segments [[x, z], [x, z]] where the mesh crosses the height h */
  const cut = (h) => {
    const key = Math.round(h * 20); let segs = cuts.get(key); if (segs) return segs; segs = []; const hh = key / 20 + 1e-7;
    for (const t of bands[clamp(Math.floor(hh), 0, bands.length - 1)] || []) { const p = [0, 1, 2].map((c) => { const i = 3 * idx[3 * t + c]; return [pos[i], pos[i + 1], pos[i + 2]]; }), x = []; for (let c = 0; c < 3; c++) { const a = p[c], b = p[(c + 1) % 3]; if ((a[1] > hh) !== (b[1] > hh)) { const u = (hh - a[1]) / (b[1] - a[1]); x.push([a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u]); } } if (x.length === 2) segs.push(x); }
    /* the middle of the body front to back, where the plane x = 0 meets the cut */
    let z0 = Infinity, z1 = -Infinity; for (const [a, b] of segs) if ((a[0] > 0) !== (b[0] > 0)) { const z = a[1] + ((b[1] - a[1]) * (0 - a[0])) / (b[0] - a[0]); if (z < z0) z0 = z; if (z > z1) z1 = z; }
    segs.cz = z1 > z0 ? (z0 + z1) / 2 : null; if (cuts.size < 4000) cuts.set(key, segs); return segs;
  };
  const body = { source: 'scan', placeholder: false, mesh: { positions: pos, index: idx }, levels: L, inputs, solved: [], notes: ['The scan is read level by level from its middle line outward: the nearest surface is taken to be the trunk, so an arm held away from the body is left out.'], axis: (h) => [0, cut(h).cz ?? 0] };
  /* a quarter of the level: rays from the middle, every 2 degrees, to the nearest surface */
  body.quarter = (h, side, hand) => {
    const segs = cut(h); if (segs.cz == null) return null; const K = 45, pts = [], o2 = [0, segs.cz];
    for (let i = 0; i <= K; i++) { const t = (i / K) * Math.PI / 2, d = [hand * Math.sin(t), (side === 'front' ? 1 : -1) * Math.cos(t)]; let best = Infinity; for (const [a, b] of segs) { const e = G.sub(b, a), den = G.cross(d, e); if (Math.abs(den) < 1e-12) continue; const w = G.sub(a, o2), r = G.cross(w, e) / den, u = G.cross(w, d) / den; if (r > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && r < best) best = r; } if (best === Infinity) return null; pts.push([o2[0] + d[0] * best, o2[1] + d[1] * best]); }
    return arcs(pts);
  };
  const q = body.quarter(L.neck_point, 'front', 1); body.neckHalf = q ? Math.abs(q.pts[q.pts.length - 1][0]) : 6; inputs.push({ id: 'neck half width', value: body.neckHalf, kind: 'assumed', note: 'the width of the scan at the neck point height' });
  for (const id of ['hip', 'waist', 'underbust', 'bust']) { const qs = [['front', 1], ['front', -1], ['back', 1], ['back', -1]].map(([s, hd]) => body.quarter(L[id], s, hd)); if (qs.every(Boolean)) body.solved.push({ level: id, h: L[id], girth: qs.reduce((s, x) => s + x.length, 0), width: Math.abs(qs[0].pts[45][0]) + Math.abs(qs[1].pts[45][0]), front: qs[0].pts[0][1] - body.axis(L[id])[1], back: body.axis(L[id])[1] - qs[2].pts[0][1], measured: false }); }
  return body;
}

/* ------------------------------------------------------------ places on the body */
/* A place is { side: 'front'|'back', hand: 1|-1, h, s }: s is the share of the way round that quarter, from the centre line (0) to the
   side line (1). */
export function place(body, loc) {
  const q = body.quarter(loc.h, loc.side, loc.hand); if (!q) return null; const d = clamp(loc.s, 0, 1) * q.length; let i = 1; while (i < q.s.length - 1 && q.s[i] < d) i++;
  const t = q.s[i] > q.s[i - 1] ? (d - q.s[i - 1]) / (q.s[i] - q.s[i - 1]) : 0, p = G.lerp(q.pts[i - 1], q.pts[i], t); return [p[0], loc.h, p[1]];
}
/* The place nearest to a point on (or near) the body. off: how far the point is from that place, cm. */
export function locate(body, P) {
  const h = P[1], c = body.axis(h), side = P[2] - c[1] >= 0 ? 'front' : 'back', hand = P[0] - c[0] >= 0 ? 1 : -1, q = body.quarter(h, side, hand); if (!q) return null;
  let best = { d: Infinity, s: 0 }; const p = [P[0], P[2]];
  for (let i = 1; i < q.pts.length; i++) { const a = q.pts[i - 1], e = G.sub(q.pts[i], a), L2 = G.dot(e, e), t = L2 > 0 ? clamp(G.dot(G.sub(p, a), e) / L2, 0, 1) : 0, d = G.dist(p, G.add(a, G.mul(e, t))); if (d < best.d) best = { d, s: q.s[i - 1] + t * Math.sqrt(L2) }; }
  return { side, hand, h, s: q.length > 0 ? best.s / q.length : 0, off: best.d };
}
/* Where a ray first meets the body: { point, t } or null. Every triangle is tried, from either face. */
export function hit(body, o, d) {
  const P = body.mesh.positions, I = body.mesh.index; let best = Infinity;
  for (let t = 0; t < I.length; t += 3) {
    const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2], e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det, tx = o[0] - P[a], ty = o[1] - P[a + 1], tz = o[2] - P[a + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < -1e-9 || u > 1 + 1e-9) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, w = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (w < -1e-9 || u + w > 1 + 1e-9) continue;
    const k = (e2x * qx + e2y * qy + e2z * qz) * inv; if (k > 1e-7 && k < best) best = k;
  }
  return best === Infinity ? null : { t: best, point: [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best] };
}

/* ------------------------------------------------------------ the block on the body */
const ROLES = { front: { centre: ['cf_waist', 'cf_neck'], neck: 'cf_neck', hand: 1 }, back: { centre: ['cb_waist', 'cb_neck'], neck: 'cb_neck', hand: -1 } };
/* Which half of the bodice a piece is: 'front', 'back' or null. A piece seen from outside lies on the wearer's left (front) or right (back). */
export const roleOf = (piece) => Object.keys(ROLES).find((r) => ROLES[r].centre.some((k) => piece.points && piece.points[k])) || null;
/* The map for one bodice piece of the block: flat cm on the piece <-> a point on the body. Approximate, as the header says.
   Returns { piece, role, hand, levels, toBody(q, hand?), toFlat(place), flatOf(P), notes } or null with a reason. */
export function pieceMap(body, pattern, pid) {
  const piece = pattern.pieces[pid], role = piece && roleOf(piece); if (!role) return { ok: false, why: `"${pid}" has no centre front or centre back point, so it cannot be laid on the body.` };
  const R = ROLES[role], pt = piece.points, L = body.levels, notes = [], need = ['underarm', 'shoulder_tip', 'neck_point'].filter((k) => !pt[k]);
  if (need.length) return { ok: false, why: `"${pid}" has no point named ${need.join(', ')}.` };
  const waistY = pt[R.centre[0]] ? pt[R.centre[0]][1] : pt.side_waist ? pt.side_waist[1] : null; if (waistY == null) return { ok: false, why: `"${pid}" has no waist point.` };
  /* flat y against body height: only pairs that run the same way on both are kept */
  const pairs = [[waistY, L.waist]], cand = [['bust_point', L.bust], ['underarm', L.underarm], [R.neck, L[R.neck]], ['shoulder_tip', L.shoulder_tip], ['neck_point', L.neck_point]].filter(([k, h]) => pt[k] && h != null).sort((p, q) => pt[q[0]][1] - pt[p[0]][1]);
  for (const [k, h] of cand) { const last = pairs[pairs.length - 1]; if (pt[k][1] < last[0] - 0.5 && h > last[1] + 0.5) pairs.push([pt[k][1], h]); else if (k !== 'bust_point') notes.push(`The ${k.replace(/_/g, ' ')} is not above the level before it on both the piece and the body; it is left out of the map.`); }
  if (pairs.length < 3) return { ok: false, why: `"${pid}" and the body do not agree on enough levels to be laid together.` };
  const hOf = (y) => { if (y >= pairs[0][0]) return pairs[0][1] - (y - pairs[0][0]); for (let i = 1; i < pairs.length; i++) if (y >= pairs[i][0]) return mix(pairs[i - 1][1], pairs[i][1], (pairs[i - 1][0] - y) / (pairs[i - 1][0] - pairs[i][0])); const e = pairs[pairs.length - 1]; return e[1] + (e[0] - y); };
  const yOf = (h) => { if (h <= pairs[0][1]) return pairs[0][0] + (pairs[0][1] - h); for (let i = 1; i < pairs.length; i++) if (h <= pairs[i][1]) return mix(pairs[i - 1][0], pairs[i][0], (h - pairs[i - 1][1]) / (pairs[i][1] - pairs[i - 1][1])); const e = pairs[pairs.length - 1]; return e[0] - (h - e[1]); };
  const poly = outlinePoly(piece, 0.02), box = G.bounds(poly);
  const darts = (piece.darts || []).map((d) => { const m = edgeOf(piece, d.edge), a = pt[m.from], b = pt[m.to], o = pt[d.apex]; return { id: d.id, a, b, o }; }).filter((d) => { const up = Math.abs(d.a[1] - d.o[1]) > 1 && Math.abs(d.b[1] - d.o[1]) > 1 && (d.a[1] - d.o[1]) * (d.b[1] - d.o[1]) > 0; if (!up) notes.push(`The dart "${d.id}" opens sideways; the map does not take it out.`); return up; });
  /* the piece at one height: where it starts and ends, and the darts open there */
  const row = (y) => {
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((a[1] > y) !== (b[1] > y)) { const x = a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); if (x < lo) lo = x; if (x > hi) hi = x; } }
    if (!(hi > lo)) return null; const gaps = [];
    for (const d of darts) { const ta = (y - d.o[1]) / (d.a[1] - d.o[1]), tb = (y - d.o[1]) / (d.b[1] - d.o[1]); if (ta <= 0 || tb <= 0) continue; const xa = mix(d.o[0], d.a[0], Math.min(ta, 1)), xb = mix(d.o[0], d.b[0], Math.min(tb, 1)); gaps.push([Math.max(lo, Math.min(xa, xb)), Math.min(hi, Math.max(xa, xb))]); }
    gaps.sort((p, q) => p[0] - q[0]); return { lo, hi, gaps, width: hi - lo - gaps.reduce((s, g) => s + Math.max(0, g[1] - g[0]), 0) };
  };
  /* above the neck's lowest point the piece starts at the neckline, and so does this quarter of the body */
  const neckStart = (h, hand) => { const hc = L[R.neck], hn = L.neck_point; if (!(h > hc) || !(hn > hc)) return 0; const t = Math.min(1, (h - hc) / (hn - hc)), xn = body.neckHalf * Math.sqrt(1 - (1 - t) * (1 - t)), q = body.quarter(h, role, hand); if (!q) return 0; let i = 0; while (i < q.pts.length - 1 && Math.abs(q.pts[i][0] - body.axis(h)[0]) < xn) i++; return Math.min(0.95, q.s[i] / q.length); };
  const toBody = (xy, hand = R.hand) => { const y = clamp(xy[1], box.y0 + 1e-6, box.y1 - 1e-6), r = row(y); if (!r || !(r.width > 0)) return null; let g = xy[0] - r.lo; for (const [a, b] of r.gaps) { if (xy[0] >= b) g -= b - a; else if (xy[0] > a) g -= xy[0] - a; } const h = hOf(xy[1]), s0 = neckStart(h, hand); return place(body, { side: role, hand, h, s: s0 + clamp(g / r.width, 0, 1) * (1 - s0) }); };
  const toFlat = (loc) => { const y = yOf(loc.h), r = row(clamp(y, box.y0 + 1e-6, box.y1 - 1e-6)); if (!r || !(r.width > 0)) return null; const s0 = neckStart(loc.h, loc.hand); let x = r.lo + clamp((loc.s - s0) / (1 - s0), 0, 1) * r.width; for (const [a, b] of r.gaps) if (x > a + 1e-9) x += b - a; return [x, y]; };
  return { ok: true, piece: pid, role, hand: R.hand, levels: pairs, notes, toBody, toFlat, hOf, yOf, flatOf: (P) => { const loc = locate(body, P); return loc && loc.side === role ? toFlat(loc) : null; } };
}
/* Both halves of a bodice block: { front, back, notes }. A half the block does not have is null. */
export function blockMap(body, pattern) {
  const out = { front: null, back: null, notes: ['The block is laid on the body by height and by its share of the way round: approximate.'] };
  for (const pid of Object.keys(pattern.pieces || {})) { const role = roleOf(pattern.pieces[pid]); if (!role || out[role]) continue; const m = pieceMap(body, pattern, pid); if (m.ok) { out[role] = m; out.notes.push(...m.notes); } else out.notes.push(m.why); }
  return out;
}
/* The block's landmarks as lines on the body: [{ id, piece, hand, pts: [[x, y, z]] }], both sides of the body. */
export function landmarks(body, pattern, maps = blockMap(body, pattern)) {
  const out = [];
  for (const m of [maps.front, maps.back]) { if (!m) continue; const piece = pattern.pieces[m.piece];
    for (const e of piece.edges) { const pts2 = chainPts(piece, e);
      for (const hand of [m.hand, -m.hand]) { const pts = pts2.map((q) => m.toBody(q, hand)).filter(Boolean); if (pts.length > 1) out.push({ id: e.id, piece: m.piece, hand, pts }); } }
    for (const [k, q] of Object.entries(piece.points)) if (k === 'bust_point' || k === 'shoulder_blade') for (const hand of [m.hand, -m.hand]) { const P = m.toBody(q, hand); if (P) out.push({ id: k, piece: m.piece, hand, pts: [P] }); } }
  return out;
}
function chainPts(piece, e) { const a = piece.points[e.from], b = piece.points[e.to]; if (!e.curve) { const n = Math.max(2, Math.ceil(G.dist(a, b))); return Array.from({ length: n + 1 }, (_, i) => G.lerp(a, b, i / n)); } const out = [a]; let from = a; for (let i = 0; i + 1 < e.curve.length; i += 3) { const to = i + 2 < e.curve.length ? e.curve[i + 2] : b; out.push(...G.segFlatten([from, e.curve[i], e.curve[i + 1], to], 0.1).slice(1)); from = to; } return out; }
/* What the body was made from, as plain lines: { measured, assumed, worked }. */
export function reportLines(body) {
  const f = (x) => (typeof x === 'number' ? (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, '') : String(x)), line = (i) => `${i.id.replace(/_/g, ' ')}: ${f(i.value)}${i.note ? `. ${i.note}` : ''}`;
  return { measured: body.inputs.filter((i) => i.kind === 'measured').map(line), placeholder: body.inputs.filter((i) => i.kind === 'placeholder').map(line), assumed: body.inputs.filter((i) => i.kind === 'assumed').map((i) => `! ${line(i)}`),
    worked: body.solved.map((s) => `${s.level.replace(/_/g, ' ')}, ${f(s.h)} cm ${body.source === 'scan' ? 'up' : 'above the waist'}: ${f(s.girth)} cm round${s.measured ? '' : ' (not measured)'}, ${f(s.width)} cm wide, ${f(s.front)} cm deep in front and ${f(s.back)} cm behind`) };
}
