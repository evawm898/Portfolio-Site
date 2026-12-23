/* draper/seamly.js — reads Seamly2D patterns (.sm2d, and .val from before it) and measurements (.smis / .vit) into the
   draper format, and writes a pattern back out as .sm2d.

   Written from the file format as saved patterns show it. No Seamly2D code was read or copied. What is brought over is the
   GEOMETRY: every point and curve is worked out once and stored as plain numbers. The formulas are not kept.

   Coordinates: Seamly2D's y also points down, and its angles run anticlockwise from +x in degrees. */
import * as G from './geom.js';
import * as M from './model.js';
import { parseXml, kids, kid, kidText, escapeXml } from './xml.js';
import { evaluate, FormulaError } from './formula.js';

const TO_CM = { mm: 0.1, cm: 1, inch: 2.54 };
/* A unit is never guessed: a file that does not name one is refused. */
function unitOf(root, what) { const u = kidText(root, 'unit'); if (!u) throw new M.DraperError(`This ${what} does not say what unit it is in. Add <unit>cm</unit>, <unit>mm</unit> or <unit>inch</unit> to it.`); if (!Object.hasOwn(TO_CM, u)) throw new M.DraperError(`Unknown unit "${u}".`); return u; }
const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
const polar = (p, L, a) => [p[0] + L * Math.cos(rad(a)), p[1] - L * Math.sin(rad(a))];
const angleTo = (a, b) => { const d = -deg(Math.atan2(b[1] - a[1], b[0] - a[0])); return d < 0 ? d + 360 : d; };

/* ------------------------------------------------------------ measurements */
/* { unit, values: { name: number in the file's unit }, notes }. A value may be a formula on earlier ones. */
export function readMeasurements(text) {
  const root = parseXml(text), notes = [], values = {};
  if (!['smis', 'vit', 'smms', 'vst'].includes(root.name)) throw new M.DraperError('This is not a Seamly2D measurements file.');
  const unit = unitOf(root, 'measurements file'), list = kids(kid(root, 'body-measurements'), 'm').filter((m) => m.attrs.name);
  for (let pass = 0, left = list; left.length && pass < 50; pass++) {
    const later = [];
    for (const m of left) { try { const v = m.attrs.value ?? m.attrs.base; values[m.attrs.name] = v === '' || v === undefined ? 0 : evaluate(v, (n) => values[n]); } catch (e) { if (!(e instanceof FormulaError)) throw e; later.push(m); } }
    if (later.length === left.length) { notes.push(`Measurements that could not be worked out: ${later.map((m) => m.attrs.name).join(', ')}.`); break; }
    left = later;
  }
  return { unit, values, notes, name: kidText(root, 'notes') };
}

/* ------------------------------------------------------------ the drafting calculator */
class Draft {
  constructor(measure, k, ids) { this.k = k; this.ids = ids; this.obj = new Map(); this.vars = new Map(Object.entries(measure)); this.points = new Map(); this.owner = new Map(); this.twice = new Set(); this.lines = new Map(); this.curves = []; this.notes = []; this.missing = new Set(); this.lost = new Map(); }
  point(id, name, p) { this.obj.set(id, { kind: 'point', name, p }); if (!name) return; if (this.owner.has(name) && this.owner.get(name) !== id) this.twice.add(name); this.owner.set(name, id); this.points.set(name, p); }
  /* Drafts of one file may use a point's name twice. "Line_A_B" then means the line that was drawn, not whichever A and B came
     last, so every line a tool draws is kept, in the direction it was drawn, under the names of its ends at the time. */
  draw(from, to) { const a = this.obj.get(from), b = this.obj.get(to); if (a && b && a !== b && a.kind === 'point' && b.kind === 'point') this.lines.set(`${a.name}_${b.name}`, [a.p, b.p]); }
  curve(id, chain, o = {}) { this.obj.set(id, { kind: 'curve', chain, ...o }); if (o.vars) this.curves.push({ chain, ...o }); }
  get(id, kind) { const o = this.obj.get(id); if (!o) throw new FormulaError(`object ${id} is missing`); if (kind && o.kind !== kind) throw new FormulaError(`object ${id} is not a ${kind}`); return o; }
  P(id) { return this.get(id, 'point').p; }
  C(id) { return this.get(id, 'curve'); }
  /* A name in a formula: a measurement, an increment, or something measured off the draft. Names may hold underscores, so
     every way of cutting "Line_A_B" in two is tried against the points there are. */
  look(name, cur) {
    if (name === 'CurrentLength' && cur !== undefined) return cur;
    if (this.vars.has(name)) return this.vars.get(name);
    const pair = (rest) => { const s = rest.split('_'); for (let i = 1; i < s.length; i++) { const a = this.points.get(s.slice(0, i).join('_')), b = this.points.get(s.slice(i).join('_')); if (a && b) return ((this.twice.has(s.slice(0, i).join('_')) || this.twice.has(s.slice(i).join('_'))) && (this.lines.get(rest) || this.lines.get(`${s.slice(i).join('_')}_${s.slice(0, i).join('_')}`))) || [a, b]; } return null; };
    if (name.startsWith('Line_')) { const q = pair(name.slice(5)); if (q) return G.dist(q[0], q[1]); }
    if (name.startsWith('AngleLine_')) { const q = pair(name.slice(10)); if (q) return angleTo(q[0], q[1]); }
    for (let i = this.curves.length - 1; i >= 0; i--) { const v = this.curves[i].vars(name); if (v !== undefined) return v; }
    this.missing.add(name); return undefined;
  }
  num(text, cur) { return evaluate(text, (n) => this.look(n, cur)); }
}
/* The names a curve answers to: its length, the angles at its ends, the lengths of its end handles. */
function curveVars(keys, chain) {
  const first = chain[0], last = chain[chain.length - 1], L = G.chainLength(chain);
  const h1 = G.isLine(first) ? 0 : G.dist(first[0], first[1]), h2 = G.isLine(last) ? 0 : G.dist(last[3], last[2]);
  const a1 = G.segTangent(first, 0), a2 = G.mul(G.segTangent(last, 1), -1), ang = (v) => angleTo([0, 0], v), m = new Map();
  for (const [p, q] of keys) { m.set(`${p}_${q}`, L); m.set(`Angle1${p}_${q}`, ang(a1)); m.set(`Angle2${p}_${q}`, ang(a2)); m.set(`C1Length${p}_${q}`, h1); m.set(`C2Length${p}_${q}`, h2); if (chain.length > 1) chain.forEach((s, i) => {
    const t = `${p}_${q}_Seg_${i + 1}`; m.set(t, G.segLength(s)); m.set(`Angle1${t}`, ang(G.segTangent(s, 0))); m.set(`Angle2${t}`, ang(G.mul(G.segTangent(s, 1), -1)));
    if (!G.isLine(s)) { m.set(`C1Length${t}`, G.dist(s[0], s[1])); m.set(`C2Length${t}`, G.dist(s[3], s[2])); }
  }); }
  return (n) => m.get(n);
}
const bezier = (a, b, c, d) => [a, b, c, d];
/* A path of Bezier curves runs smoothly through its joints: the handle leaving a joint is turned to lie opposite the one that
   arrives, and keeps its length, whatever the point saved for it says. */
function smoothJoints(ch) { for (let i = 1; i < ch.length; i++) { const J = ch[i][0], back = G.sub(J, ch[i - 1][2]), L = G.dist(J, ch[i][1]); if (G.len(back) > 1e-9 && L > 1e-9) ch[i] = [J, G.add(J, G.mul(G.unit(back), L)), ch[i][2], ch[i][3]]; } return ch; }
const CUT_IN = 0.1;                                                  // cm: a curve is never cut nearer than this to either end

function lineCircle(p, q, c, r) {                                    // parameters along p -> q, in length units
  const u = G.unit(G.sub(q, p)), w = G.sub(p, c), b = G.dot(u, w), k = G.dot(w, w) - r * r, D = b * b - k;
  if (D < -1e-9) return []; const s = Math.sqrt(Math.max(0, D)); return [-b - s, -b + s].map((t) => ({ t, p: G.add(p, G.mul(u, t)) }));
}
function circles(a, ra, b, rb) {
  const d = G.dist(a, b); if (d < 1e-9 || d > ra + rb + 1e-9 || d < Math.abs(ra - rb) - 1e-9) return null;
  const x = (ra * ra - rb * rb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, ra * ra - x * x)), u = G.unit(G.sub(b, a)), m = G.add(a, G.mul(u, x)), n = G.perp(u);
  return [G.add(m, G.mul(n, h)), G.sub(m, G.mul(n, h))];
}
const meet = (a, b, c, d) => { const x = G.lineMeet(a, G.sub(b, a), c, G.sub(d, c)); if (!x) throw new FormulaError('two lines that never meet'); return x; };
/* Where a ray from p at an angle first meets a curve. */
function rayCurve(p, ang, chain) {
  const hits = G.chainCrossings(chain, p, polar(p, 1, ang)); if (!hits.length) throw new FormulaError('an axis that misses its curve');
  const ahead = hits.filter((h) => h.u > 1e-6); return (ahead.length ? ahead : hits).sort((a, b) => Math.abs(a.u) - Math.abs(b.u))[0].point;
}
function curveCurve(a, b) {
  const pa = G.chainFlatten(a, 1e-4), pb = G.chainFlatten(b, 1e-4), out = [];
  for (let i = 0; i + 1 < pa.length; i++) for (let j = 0; j + 1 < pb.length; j++) { const x = G.segsCross(pa[i], pa[i + 1], pb[j], pb[j + 1], -1e-9); if (x && !out.some((q) => G.dist(q, x.point) < 1e-3)) out.push(x.point); }
  if (!out.length) throw new FormulaError('two curves that never meet'); return out;
}

const POINT = {
  single: (d, a) => [Number(a.x), Number(a.y)],
  endLine: (d, a) => polar(d.P(a.basePoint), d.num(a.length), d.num(a.angle)),
  alongLine: (d, a) => { const p = d.P(a.firstPoint), q = d.P(a.secondPoint), L = G.dist(p, q); return G.add(p, G.mul(G.unit(G.sub(q, p)), d.num(a.length, L))); },
  normal: (d, a) => { const p = d.P(a.firstPoint), q = d.P(a.secondPoint); return polar(p, d.num(a.length), angleTo(p, q) + 90 + d.num(a.angle || '0')); },
  bisector: (d, a) => { const p = d.P(a.firstPoint), v = d.P(a.secondPoint), q = d.P(a.thirdPoint); let w = angleTo(v, q) - angleTo(v, p); w = ((w % 360) + 360) % 360; if (w > 180) w -= 360; return polar(v, d.num(a.length), angleTo(v, p) + w / 2); },
  shoulder: (d, a) => { const h = lineCircle(d.P(a.p1Line), d.P(a.p2Line), d.P(a.pShoulder), d.num(a.length)); if (!h.length) throw new FormulaError('a shoulder point out of reach'); return h[h.length - 1].p; },
  lineIntersect: (d, a) => meet(d.P(a.p1Line1), d.P(a.p2Line1), d.P(a.p1Line2), d.P(a.p2Line2)),
  pointOfContact: (d, a) => { const p = d.P(a.firstPoint), q = d.P(a.secondPoint), h = lineCircle(p, q, d.P(a.center), d.num(a.radius)); if (!h.length) throw new FormulaError('a circle that misses its line'); const L = G.dist(p, q), on = h.filter((k) => k.t >= -1e-6 && k.t <= L + 1e-6); if (on.length === 1) return on[0].p; return h.slice().sort((x, y) => G.dist(x.p, p) - G.dist(y.p, p))[0].p; },
  height: (d, a) => { const p = d.P(a.p1Line), u = G.unit(G.sub(d.P(a.p2Line), p)); return G.add(p, G.mul(u, G.dot(u, G.sub(d.P(a.basePoint), p)))); },
  triangle: (d, a) => { const f = d.P(a.firstPoint), s = d.P(a.secondPoint), h = lineCircle(d.P(a.axisP1), d.P(a.axisP2), G.lerp(f, s, 0.5), G.dist(f, s) / 2); if (!h.length) throw new FormulaError('a right angle that does not fit'); return h[h.length - 1].p; },
  pointOfIntersection: (d, a) => [d.P(a.firstPoint)[0], d.P(a.secondPoint)[1]],
  lineIntersectAxis: (d, a) => { const b = d.P(a.basePoint); return meet(b, polar(b, 1, d.num(a.angle)), d.P(a.p1Line), d.P(a.p2Line)); },
  curveIntersectAxis: (d, a) => rayCurve(d.P(a.basePoint), d.num(a.angle), d.C(a.curve).chain),
  pointOfIntersectionCircles: (d, a) => { const x = circles(d.P(a.c1Center), d.num(a.c1Radius), d.P(a.c2Center), d.num(a.c2Radius)); if (!x) throw new FormulaError('two circles that never meet'); return x[a.crossPoint === '2' ? 1 : 0]; },
  pointOfIntersectionArcs: (d, a) => { const A = d.C(a.firstArc), B = d.C(a.secondArc); let x = A.r && B.r ? circles(A.c, A.r, B.c, B.r) : null; if (x) { const on = x.filter((q) => G.chainNearest(A.chain, q).d < 1e-3 && G.chainNearest(B.chain, q).d < 1e-3); if (on.length === 1) return on[0]; if (!on.length) x = null; } if (!x) x = curveCurve(A.chain, B.chain); return x[a.crossPoint === '2' && x.length > 1 ? 1 : 0]; },
  pointOfIntersectionCurves: (d, a) => { const x = curveCurve(d.C(a.curve1).chain, d.C(a.curve2).chain); const v = a.vCrossPoint === '2' ? -1 : 1, h = a.hCrossPoint === '2' ? -1 : 1; return x.sort((p, q) => v * (p[1] - q[1]) || h * (p[0] - q[0]))[0]; },
  pointFromCircleAndTangent: (d, a) => tangent(d.P(a.tangent), d.P(a.cCenter), d.num(a.cRadius), a.crossPoint),
  pointFromArcAndTangent: (d, a) => { const A = d.C(a.arc); const both = [tangent(d.P(a.tangent), A.c, A.r, '1'), tangent(d.P(a.tangent), A.c, A.r, '2')], on = both.filter((q) => G.chainNearest(A.chain, q).d < 1e-3); return on.length === 1 ? on[0] : both[a.crossPoint === '2' ? 1 : 0]; },
};
function tangent(p, c, r, which) { const d = G.dist(p, c); if (d <= r) throw new FormulaError('a tangent from inside a circle'); return circles(c, r, G.lerp(p, c, 0.5), d / 2)[which === '2' ? 1 : 0]; }

const CUT = { cutSpline: ['spline', 'Spl'], cutSplinePath: ['splinePath', 'SplPath'], cutArc: ['arc', 'Arc'] };

function runTool(d, el) {
  const a = el.attrs, t = a.type;
  if (el.name === 'point') {
    if (CUT[t]) {
      const c = d.C(a[CUT[t][0]]), L = G.chainLength(c.chain); let at = d.num(a.length, L); if (at < 0) at += L; const in0 = Math.min(CUT_IN / d.k, L / 2); at = Math.max(in0, Math.min(L - in0, at));
      const [x, y] = G.chainSplit(c.chain, at), p = G.chainAt(c.chain, at).point; d.point(a.id, a.name, p);
      // the two parts of a cut curve take the next two numbers, in files whose tools leave those numbers free
      const id = Number(a.id), k = CUT[t][1], pre = k === 'Arc' ? null : k;
      const part = (n, chain, s, e) => { if (!chain.length) return; const o = { s, e, c: c.c, r: c.r, as: k, vars: pre ? curveVars([[pre, `${s}_${e}`]], chain) : undefined }; if (!d.obj.has(String(n)) && !d.ids.has(String(n))) d.curve(String(n), chain, o); else if (o.vars) d.curves.push({ chain, ...o }); };
      part(id + 1, x, c.s, a.name); part(id + 2, y, a.name, c.e); return;
    }
    if (t === 'trueDarts') {
      const b1 = d.P(a.baseLineP1), b2 = d.P(a.baseLineP2), d1 = d.P(a.dartP1), d2 = d.P(a.dartP2), d3 = d.P(a.dartP3);
      const w = G.angleBetween(G.sub(d3, d2), G.sub(d1, d2)), far = G.rotate(b2, d2, w);        // close the dart, draw the base line straight, open it again
      const p1 = meet(b1, far, d1, d2); d.point(a.point1, a.name1, p1); d.point(a.point2, a.name2, G.rotate(p1, d2, -w)); return;
    }
    const f = POINT[t]; if (!f) throw new FormulaError(`the tool "${t}" is not read`);
    const p = f(d, a); if (!p.every(Number.isFinite)) throw new FormulaError('a point with no place'); d.point(a.id, a.name, p); return;
  }
  if (el.name === 'line') return;
  if (el.name === 'spline') {
    const nm = (id) => d.get(id, 'point').name, reg = (kind, chain, s, e) => d.curve(a.id, chain, { s, e, as: kind, vars: curveVars([[kind, `${s}_${e}`], ...(a.duplicate ? [[kind, `${s}_${e}_${a.duplicate}`]] : [])], chain) });
    if (t === 'simpleInteractive') { const p = d.P(a.point1), q = d.P(a.point4); return reg('Spl', [bezier(p, polar(p, d.num(a.length1), d.num(a.angle1)), polar(q, d.num(a.length2), d.num(a.angle2)), q)], nm(a.point1), nm(a.point4)); }
    if (t === 'cubicBezier') return reg('Spl', [bezier(d.P(a.point1), d.P(a.point2), d.P(a.point3), d.P(a.point4))], nm(a.point1), nm(a.point4));
    const pp = kids(el, 'pathPoint');
    if (t === 'pathInteractive') { const v = pp.map((k) => ({ p: d.P(k.attrs.pSpline), n: nm(k.attrs.pSpline), k: k.attrs })), ch = []; for (let i = 0; i + 1 < v.length; i++) ch.push(bezier(v[i].p, polar(v[i].p, d.num(v[i].k.length2), d.num(v[i].k.angle2)), polar(v[i + 1].p, d.num(v[i + 1].k.length1), d.num(v[i + 1].k.angle1)), v[i + 1].p)); if (!ch.length) throw new FormulaError('a curve with one point'); return reg('SplPath', ch, v[0].n, v[v.length - 1].n); }
    if (t === 'cubicBezierPath') { const v = pp.map((k) => k.attrs.pSpline), ch = []; for (let i = 0; i + 3 < v.length; i += 3) ch.push(bezier(...v.slice(i, i + 4).map((k) => d.P(k)))); if (!ch.length) throw new FormulaError('a curve with too few points'); return reg('SplPath', smoothJoints(ch), nm(v[0]), nm(v[Math.floor((v.length - 1) / 3) * 3])); }
    throw new FormulaError('it uses a curve from a very old version; open the file in Seamly2D, save it, and import that');
  }
  if (el.name === 'arc' || el.name === 'elArc') {
    const c = d.P(a.center), cn = d.get(a.center, 'point').name;
    const el2 = el.name === 'elArc', r1 = d.num(el2 ? a.radius1 : a.radius), r2 = el2 ? d.num(a.radius2) : r1; let s = d.num(a.angle1), e;
    if (t === 'arcWithLength') { const L = d.num(a.length); e = s + deg(L / r1); } else { e = d.num(a.angle2); while (e <= s + 1e-9) e += 360; while (e > s + 360 + 1e-9) e -= 360; }
    // angles run anticlockwise on a screen whose y points down: negate them
    let ch = G.arcChain([0, 0], 1, -rad(s), -rad(e)); const rot = el2 ? -rad(d.num(a.rotationAngle || '0')) : 0;
    ch = ch.map((g) => g.map((q) => G.add(c, G.rotate([q[0] * r1, q[1] * r2], [0, 0], rot))));
    const k = el2 ? 'ElArc' : 'Arc', extra = new Map([[`Radius${k}_${cn}_${a.id}`, r1], [`Radius1ElArc_${cn}_${a.id}`, r1], [`Radius2ElArc_${cn}_${a.id}`, r2], [`Angle1${k}_${cn}_${a.id}`, s], [`Angle2${k}_${cn}_${a.id}`, ((e % 360) + 360) % 360]]), base = curveVars([[k, `${cn}_${a.id}`]], ch);
    return d.curve(a.id, ch, { s: `${cn}_arc${a.id}_1`, e: `${cn}_arc${a.id}_2`, c: el2 ? undefined : c, r: el2 ? undefined : r1, vars: (n) => (extra.has(n) ? extra.get(n) : base(n)) });
  }
  if (el.name === 'operation') {
    let f; const C = () => d.P(a.center);
    if (t === 'moving') { const L = d.num(a.length), v = G.sub(polar([0, 0], L, d.num(a.angle)), [0, 0]), w = d.num(a.rotationAngle || '0'); f = (q) => G.add(q, v); if (w) { const src = kids(kid(el, 'source'), 'item').map((k) => d.obj.get(k.attrs.idObject)).filter((o) => o && o.kind === 'point').map((o) => f(o.p)); const b = G.bounds(src), o = a.center && a.center !== '0' ? d.P(a.center) : [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], g = f; f = (q) => G.rotate(g(q), o, -rad(w)); } } else if (t === 'rotation') { const c = C(), w = -rad(d.num(a.angle)); f = (q) => G.rotate(q, c, w); } else if (t === 'flippingByLine' || t === 'flippingByAxis') { const p = t === 'flippingByLine' ? d.P(a.p1Line) : C(), u = t === 'flippingByLine' ? G.unit(G.sub(d.P(a.p2Line), p)) : a.axisType === '1' ? [0, 1] : [1, 0]; f = (q) => { const w = G.sub(q, p); return G.add(p, G.sub(G.mul(u, 2 * G.dot(w, u)), w)); }; } else throw new FormulaError(`the operation "${t}" is not read`);
    const src = kids(kid(el, 'source'), 'item'), dst = kids(kid(el, 'destination'), 'item'), sfx = a.suffix || '';
    src.forEach((k, i) => {
      const o = d.obj.get(k.attrs.idObject), to = dst[i]; if (!to) return; if (!o) { d.lost.set(to.attrs.idObject, 'moved from a lost object'); return; }
      if (o.kind === 'point') d.point(to.attrs.idObject, `${o.name}${sfx}`, f(o.p));
      else { const ch = o.chain.map((s) => s.map(f)), kd = o.as || 'Arc', s = `${o.s}${sfx}`, e = `${o.e}${sfx}`; d.curve(to.attrs.idObject, ch, { s, e, as: kd, c: o.c && f(o.c), r: o.r, vars: kd === 'Arc' ? undefined : curveVars([[kd, `${s}_${e}`]], ch) }); }
    }); return;
  }
  if (el.name === 'tools') return;
  throw new FormulaError(`<${el.name}> is not read`);
}

/* Every number the drafting tools of the file have taken. */
const idsOf = (root) => new Set(kids(root, 'draftBlock', 'draw').flatMap((b) => (kid(b, 'calculation') || { children: [] }).children.map((e) => e.attrs.id)));
/* The lines a point tool draws: from these points to the new one, and for some tools on from it. */
const DRAWN = { to: ['basePoint', 'firstPoint', 'p1Line', 'p1Line1', 'p1Line2', 'pShoulder', 'center'], on: { alongLine: ['secondPoint'], pointOfContact: ['secondPoint'], lineIntersect: ['p2Line1', 'p2Line2'], lineIntersectAxis: ['p2Line'] } };

/* ------------------------------------------------------------ pattern in */
/* readSeamly(text, { measurements: readMeasurements(…) | undefined })
   -> { pattern, notes: [text], missing: [measurement names], drafts: [{ name, points, lines }] } */
export function readSeamly(text, opts = {}) {
  const root = parseXml(text); if (root.name !== 'pattern') throw new M.DraperError('This is not a Seamly2D pattern.');
  const unit = unitOf(root, 'pattern'), k = TO_CM[unit];
  const meas = {}, m = opts.measurements, mk = m ? TO_CM[m.unit] / k : 1; if (m) for (const [n, v] of Object.entries(m.values)) meas[n] = v * mk;
  const d = new Draft(meas, k, idsOf(root)), notes = [...(m ? m.notes : [])], failed = [], pat = M.emptyPattern(kidText(root, 'patternName') || opts.name || 'Imported pattern');
  const desc = kidText(root, 'description'); if (desc) pat.notes = desc;
  if (m) for (const [n, v] of Object.entries(m.values)) if (v) pat.measurements[n] = M.round((v * TO_CM[m.unit]), 3);
  for (const inc of kids(kid(root, 'increments', 'variables'), 'increment', 'variable')) { try { d.vars.set(inc.attrs.name, d.num(inc.attrs.formula)); } catch (e) { if (!(e instanceof FormulaError)) throw e; failed.push(`increment ${inc.attrs.name}: ${e.message}`); } }
  const drafts = [], used = new Set(); let shown = 0;
  for (const block of kids(root, 'draftBlock', 'draw')) {
    const lines = [];
    for (const el of (kid(block, 'calculation') || { children: [] }).children) {
      try { runTool(d, el); if (el.name === 'line') { lines.push([el.attrs.firstPoint, el.attrs.secondPoint]); d.draw(el.attrs.firstPoint, el.attrs.secondPoint); } else if (el.name === 'point') { for (const n of DRAWN.to) d.draw(el.attrs[n], el.attrs.id); if (DRAWN.on[el.attrs.type]) for (const n of DRAWN.on[el.attrs.type]) d.draw(el.attrs.id, el.attrs[n]); } } catch (e) {
        if (!(e instanceof FormulaError)) throw e;
        const ids = [el.attrs.id, ...kids(kid(el, 'destination'), 'item').map((x) => x.attrs.idObject)]; for (const i of ids) d.lost.set(i, e.message);
        const why = /is missing$/.test(e.message) ? null : e.message; if (why && !(e.missing && !d.vars.size && !m)) { if (shown++ < 12) failed.push(`${el.attrs.name || `${el.name} ${el.attrs.id}`}: ${why}`); }
      }
    }
    const link = new Map(); for (const el of (kid(block, 'modeling') || { children: [] }).children) if (el.attrs.idObject) link.set(el.attrs.id, el.attrs.idObject);
    drafts.push({ name: block.attrs.name || '', points: [...d.points].map(([n, p]) => ({ name: n, at: G.mul(p, k) })), lines: lines.filter(([a, b]) => d.obj.has(a) && d.obj.has(b)).map(([a, b]) => [G.mul(d.P(a), k), G.mul(d.P(b), k)]) });
    for (const pc of kids(kid(block, 'pieces', 'details'), 'piece', 'detail')) {
      try { const id = M.freeName((n) => used.has(n), slug(pc.attrs.name || 'piece')); const out = readPiece(d, pc, link, k, notes); used.add(id); pat.pieces[id] = out; } catch (e) { if (!(e instanceof FormulaError || e instanceof M.DraperError)) throw e; notes.push(`Piece "${pc.attrs.name || pc.attrs.id}" was left out: ${e.message}.`); }
    }
  }
  const missing = [...d.missing].filter((n) => !/^(Line|AngleLine|Spl|SplPath|Arc|ElArc|Radius|Angle[12]|C[12]Length)/.test(n) && n !== 'CurrentLength' && !n.startsWith('#'));
  if (failed.length) notes.push(...failed.map((t) => `Not worked out: ${t}.`));
  if (shown > 12) notes.push(`…and ${shown - 12} more.`);
  if (!Object.keys(pat.pieces).length) notes.push('No finished pieces were found in the file.');
  else notes.push('Seamly2D files do not say which edges are sewn together. Pair the seams here.');
  return { pattern: pat, notes, missing, drafts };
}
const slug = (s) => { const t = s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, ''); return t || 'piece'; };

function readPiece(d, pc, link, k, notes) {
  const a = pc.attrs, holder = kid(pc, 'nodes') || pc, items = [], num = (t, def) => { try { return d.num(t); } catch (e) { if (!(e instanceof FormulaError)) throw e; return def; } };
  for (const n of kids(holder, 'node')) {
    if (n.attrs.nodeType === 'Modeling' || n.attrs.excluded === 'true') continue;
    const id = link.get(n.attrs.idObject) || n.attrs.idObject, o = d.obj.get(id);
    if (!o) throw new FormulaError(`it uses something that could not be worked out${d.lost.has(id) ? ` (${d.lost.get(id)})` : ''}`);
    const near = { before: n.attrs.before, after: n.attrs.after, notch: n.attrs.notch === 'true' || n.attrs.passmark === 'true' || (n.attrs.notchType && n.attrs.notch !== 'false') };
    if (o.kind === 'point') items.push({ name: o.name, p: o.p, ...near });
    else items.push(n.attrs.reverse === '1' ? { chain: G.chainReverse(o.chain), s: o.e, e: o.s } : { chain: o.chain, s: o.s, e: o.e });
  }
  if (!items.length) throw new FormulaError('it has no outline');
  // a curve is used from the corner before it to the corner after it, when those corners lie on it
  items.forEach((it, i) => {
    if (!it.chain) return; const prev = items[(i + items.length - 1) % items.length], next = items[(i + 1) % items.length]; let ch = it.chain;
    const on = (q) => { const n = G.chainNearest(ch, q), L = G.chainLength(ch); return n.d * k < 0.05 && n.at * k > 0.02 && n.at < L - 0.02 / k ? n.at : null; };
    if (prev.p) { const at = on(prev.p); if (at !== null) { ch = G.chainSplit(ch, at)[1]; it.s = prev.name; } }
    if (next.p) { const at = on(next.p); if (at !== null) { ch = G.chainSplit(ch, at)[0]; it.e = next.name; } }
    it.chain = ch;
  });
  const flat = []; for (const it of items) { if (it.p) flat.push({ ...it }); else flat.push({ name: it.s, p: G.chainStart(it.chain), chain: it.chain }, { name: it.e, p: G.chainEnd(it.chain) }); }
  const same = (p, q) => G.dist(p, q) * k < 0.005, v = [];
  for (const it of flat) { const last = v[v.length - 1]; if (last && !last.chain && same(last.p, it.p)) { v[v.length - 1] = { ...last, ...it, before: last.before ?? it.before, after: it.after ?? last.after, notch: last.notch || it.notch, name: it.name || last.name }; } else v.push(it); }
  while (v.length > 1 && !v[v.length - 1].chain && same(v[v.length - 1].p, v[0].p)) { const x = v.pop(); v[0] = { ...x, ...v[0], chain: v[0].chain, before: v[0].before ?? x.before, notch: v[0].notch || x.notch }; }
  if (v.length < 2) throw new FormulaError('its outline has fewer than two corners');
  const out = { name: a.name || 'Piece', cut: 1, sa: 1, points: {}, edges: [] }, off = a.seamAllowance === 'false' || a.supplement === '0' || a.seamAllowance === '0';
  out.sa = off ? 0 : M.round(num(a.width || '1', 1) * k, 4);
  trimCorners(v, k, (n, mm) => notes.push(`${out.name}: the two lines at "${n}" cross ${mm.toFixed(1)} mm before it. They now end where they cross.`));
  const names = v.map((x) => { const n = M.freePoint(out, x.name || 'p'); out.points[n] = G.mul(x.p, k); return n; }), scale = (ch) => ch.map((s) => s.map((q) => G.mul(q, k)));
  v.forEach((x, i) => {
    const j = (i + 1) % v.length, e = { id: M.freeEdge(out, `${names[i]}-${names[j]}`), from: names[i], to: names[j] };
    if (x.chain) { const ch = scale(x.chain); ch[ch.length - 1] = [...ch[ch.length - 1].slice(0, -1), out.points[names[j]]]; M.setCurve(e, ch); }
    const w1 = x.after != null ? num(x.after, null) : null, w2 = v[j].before != null ? num(v[j].before, null) : null, w = w1 ?? w2;
    if (!off && w !== null && w >= 0 && Math.abs(w * k - out.sa) > 1e-6) { e.sa = M.round(w * k, 4); if (w1 !== null && w2 !== null && Math.abs(w1 - w2) > 1e-6) notes.push(`${out.name}: "${e.id}" has a seam allowance that changes along the edge; ${e.sa} cm was used throughout.`); }
    if (x.notch) e.notches = [{ id: `n_${names[i]}`, at: 0 }]; out.edges.push(e);
  });
  const mcp = kids(kid(pc, 'data'), 'mcp'), data = kid(pc, 'data'), q = Number((mcp[0] && mcp[0].attrs.cutNumber) || (data && data.attrs.quantity)); if (q > 0) { out.cut = q; if (q > 1) out.mirror = a.forbidFlipping !== 'true'; }
  if (data && data.attrs.letter) out.letter = data.attrs.letter;
  if ((data && data.attrs.onFold === 'true') || (mcp[0] && (mcp[0].attrs.placement === '1' || mcp[0].attrs.onFold === 'true'))) notes.push(`${out.name} is cut on a fold. The file does not say which edge: set it here.`);
  if (a.closed === '0') notes.push(`${out.name} was drawn with an open outline; it is closed here with a straight edge.`);
  const poly = M.outlinePoly(out, 0.05), c = G.polyCentroid(poly), box = G.bounds(poly), g = kid(pc, 'grainline'); let ang = 90, L = Math.max(4, box.h * 0.5), at = null;
  if (g && g.attrs.visible === 'true') { ang = num(g.attrs.rotation || '90', 90); L = num(g.attrs.length || '10', L / k) * k; const s = G.mul([Number(g.attrs.mx) || 0, Number(g.attrs.my) || 0], k); at = [s, polar(s, L, ang)]; if (!G.inPoly(poly, G.lerp(at[0], at[1], 0.5))) at = null; }
  if (!at) { const h = polar([0, 0], Math.min(L, box.h * 0.8) / 2, ang); at = [G.sub(c, h), G.add(c, h)]; }
  out.grain = at.map((p) => p.map((x) => M.round(x)));
  const px = Number(a.mx) || 0, py = Number(a.my) || 0; out.place = [M.round(px * k, 3), M.round(py * k, 3)];
  return out;
}

/* Two neighbouring lines of an outline that cross just short of their shared corner leave a tiny loop there, sometimes with a
   sliver of a line between them. The loop is no part of the cloth: the corner moves to the crossing. Longer loops are left
   alone, and the page says that the outline crosses itself. */
const LOOP = 0.5;                                                    // cm along either line
function trimCorners(v, k, say) {
  const line = (i) => v[i].chain || [[v[i].p, v[(i + 1) % v.length].p]];
  const crossing = (A, B) => { const pa = G.chainFlatten(A, 0.0005 / k), pb = G.chainFlatten(B, 0.0005 / k); for (let s = pa.length - 2; s >= 0; s--) for (let t = 0; t + 1 < pb.length; t++) { const x = G.segsCross(pa[s], pa[s + 1], pb[t], pb[t + 1], 1e-7); if (x) return x.point; } return null; };
  for (let i = 0; i < v.length && v.length > 3; i++) for (const skip of [0, 1]) {
    const n = v.length, m = (i + 1) % n, c = (i + 1 + skip) % n; if (skip && (v[m].chain || G.chainLength(line(m)) * k > LOOP)) continue;
    const A = line(i), B = line(c), hit = v[i].chain || v[c].chain ? crossing(A, B) : null; if (!hit) continue;   // two straight lines only meet at their corner
    const a = G.chainNearest(A, hit).at, b = G.chainNearest(B, hit).at, ra = (G.chainLength(A) - a) * k, rb = b * k; if (ra > LOOP || rb > LOOP || Math.max(ra, rb) < 0.005) continue;
    if (v[i].chain) v[i].chain = G.chainSplit(A, a)[0]; if (v[c].chain) v[c].chain = G.chainSplit(B, b)[1];
    const far = G.dist(hit, v[c].p) * k * 10; v[c].p = hit; if (skip) v.splice(m, 1); say(v[skip && m < c ? c - 1 : c].name || 'a corner', far); break;
  }
}

/* ------------------------------------------------------------ pattern out */
/* A .sm2d file Seamly2D opens and upgrades: one draft block per piece, a base point, every corner as a point at a length and
   angle from it, every curve as an interactive curve. Darts go out as their corners, apex and legs. Seam pairs, notches and
   finishes have no place in the file: `notes` lists what was left behind. */
export function writeSeamly(pat) {
  const notes = [], out = [], n = (x) => String(M.round(x, 6)), q = escapeXml; let id = 0; const next = () => String(++id);
  out.push('<?xml version="1.0" encoding="UTF-8"?>', '<pattern>', '    <version>0.4.8</version>', '    <unit>cm</unit>', '    <author/>', `    <description>${q([pat.name, pat.notes].filter(Boolean).join('. '))}</description>`, '    <notes/>', '    <measurements/>', '    <increments/>');
  let letter = 0; const pre = () => { let k = letter++, s = ''; do { s = String.fromCharCode(65 + (k % 26)) + s; k = Math.floor(k / 26) - 1; } while (k >= 0); return s; };
  let bx = 0;
  for (const [pid, pc] of Object.entries(pat.pieces)) {
    const P = pre(), place = pc.place || [bx, 0], pts = new Map(), calc = [], model = [], nodes = [], box = G.bounds(M.outlinePoly(pc, 0.05)), at = (p) => G.add(p, place);
    const base = at([box.x0 - 2, box.y0 - 2]), bid = next(); calc.push(`<point id="${bid}" mx="0.1" my="0.2" name="${P}0" type="single" x="${n(base[0])}" y="${n(base[1])}"/>`);
    let no = 0; const point = (p) => { const i = next(), w = at(p); calc.push(`<point angle="${n(angleTo(base, w))}" basePoint="${bid}" id="${i}" length="${n(G.dist(base, w))}" lineColor="black" mx="0.1" my="0.2" name="${P}${++no}" type="endLine" typeLine="none"/>`); return i; };
    const corner = (name) => { if (!pts.has(name)) pts.set(name, point(pc.points[name])); return pts.get(name); };
    const useP = (i) => { const j = next(); model.push(`<point id="${j}" idObject="${i}" inUse="true" mx="0.1" my="0.2" type="modeling"/>`); return j; };
    for (const e of pc.edges) {
      corner(e.from); corner(e.to); const sa = M.allowanceOf(pc, e), def = pc.sa != null ? pc.sa : 1, same = Math.abs(sa - def) < 1e-9; let from = corner(e.from);
      const prev = pc.edges[(pc.edges.indexOf(e) + pc.edges.length - 1) % pc.edges.length], psa = M.allowanceOf(pc, prev);
      nodes.push(`<node${same ? '' : ` after="${n(sa)}"`}${Math.abs(psa - def) < 1e-9 ? '' : ` before="${n(psa)}"`} idObject="${useP(from)}" type="NodePoint"/>`);
      if (!e.curve) continue;
      const ch = M.edgeChain(pc, e);
      ch.forEach((s, i) => {
        const to = i === ch.length - 1 ? corner(e.to) : point(s[3]), c = next(), h1 = G.dist(s[0], s[1]), h2 = G.dist(s[3], s[2]);
        calc.push(`<spline angle1="${n(h1 > 1e-9 ? angleTo(s[0], s[1]) : 0)}" angle2="${n(h2 > 1e-9 ? angleTo(s[3], s[2]) : 0)}" color="black" id="${c}" length1="${n(h1)}" length2="${n(h2)}" point1="${from}" point4="${to}" type="simpleInteractive"/>`);
        const mid = next(); model.push(`<spline id="${mid}" idObject="${c}" inUse="true" type="modelingSpline"/>`); nodes.push(`<node idObject="${mid}" reverse="0" type="NodeSpline"/>`); from = to;
      });
    }
    for (const d of pc.darts || []) { const m = M.edgeOf(pc, d.edge), o = corner(d.apex); for (const x of [m.from, m.to]) calc.push(`<line firstPoint="${corner(x)}" id="${next()}" lineColor="black" secondPoint="${o}" typeLine="hair"/>`); }
    const g = pc.grain, w = pc.sa != null ? pc.sa : 1;
    out.push(`    <draw name="${q(M.pieceName(pat, pid))}">`, '        <calculation>', ...calc.map((x) => `            ${x}`), '        </calculation>', '        <modeling>', ...model.map((x) => `            ${x}`), '        </modeling>', '        <details>',
      `            <detail forbidFlipping="false" id="${next()}" inLayout="true" mx="0" my="0" name="${q(M.pieceName(pat, pid))}" seamAllowance="true" united="false" version="2" width="${n(w)}">`,
      `                <data fontSize="0" height="1" letter="${q(pc.letter || '')}" mx="0" my="0" rotation="0" visible="false" width="1"><mcp cutNumber="${pc.cut || 1}" material="0" placement="${M.foldEdges(pc).length ? 1 : 0}"/></data>`,
      '                <patternInfo fontSize="0" height="1" mx="0" my="0" rotation="0" visible="false" width="1"/>',
      `                <grainline arrows="0" length="${n(g ? G.dist(g[0], g[1]) : 10)}" mx="${n(g ? at(g[0])[0] : 0)}" my="${n(g ? at(g[0])[1] : 0)}" rotation="${n(g ? angleTo(g[0], g[1]) : 90)}" visible="${g ? 'true' : 'false'}"/>`,
      '                <nodes>', ...nodes.map((x) => `                    ${x}`), '                </nodes>', '            </detail>', '        </details>', '    </draw>');
    if (!pc.place) bx += box.w + 5;
    if (pc.edges.some((e) => (e.notches || []).length)) notes.push(`${M.pieceName(pat, pid)}: notches are not written.`);
  }
  out.push('</pattern>', '');
  if ((pat.seams || []).length) notes.push('Seam pairs are not written: the file has no place for them.');
  if ((pat.finishes || []).length) notes.push('Edge finishes are not written.');
  return { text: out.join('\n'), notes };
}
export function writeMeasurements(pat) {
  const rows = Object.entries(pat.measurements || {}).filter(([, v]) => Number.isFinite(v)).map(([k, v]) => `        <m name="${escapeXml(k)}" value="${M.round(v, 4)}" description="" full_name=""/>`);
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<vit>', '    <version>0.3.3</version>', '    <read-only>false</read-only>', '    <notes/>', '    <unit>cm</unit>', '    <pm_system>998</pm_system>', '    <personal>', '        <family-name/>', '        <given-name/>', '        <birth-date>1900-01-01</birth-date>', '        <gender>unknown</gender>', '        <email/>', '    </personal>', '    <body-measurements>', ...rows, '    </body-measurements>', '</vit>', ''].join('\n');
}
