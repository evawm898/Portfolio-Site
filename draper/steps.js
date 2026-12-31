/* draper/steps.js — a design as a list of steps. Pure.

   A STEP is { op, …arguments }: one operation from draper/ops.js with everything it was given. A design is a block and the
   steps done to it, so the same steps can be done again on a corrected block. Every step also has a TEXT FORM, one line a
   chat session can write and a person can read (docs/draper-ops.md):

     slash-spread piece=front from=waist@6 to=armhole@8 amount=3

   format(step) writes it, parse(text) reads it, and the two are inverse for every step except `replace`. */
import * as M from './model.js';
import * as O from './ops.js';
import * as K from './make.js';
import * as D from './derive.js';
import * as X from './trace.js';

const fail = (m) => { throw new M.DraperError(m); };
/* What a place in the list takes. id: a name. loc: a place on an outline. end: a place, or a dart. xy: a point in cm. */
const req = (kind) => ({ kind }), may = (kind) => ({ kind, may: true });
export const OPS = {
  'move-point': { run: O.movePoint, args: { piece: req('id'), point: req('id'), to: req('xy') } },
  'add-point': { run: O.addPoint, args: { piece: req('id'), at: req('loc'), name: may('id') } },
  'delete-point': { run: O.deletePoint, args: { piece: req('id'), point: req('id') } },
  curve: { run: O.toggleCurve, args: { piece: req('id'), edge: req('id') } },
  'pull-handle': { run: O.pullHandle, args: { piece: req('id'), edge: req('id'), end: req('from|to'), to: req('xy') } },
  'move-handle': { run: O.moveHandle, args: { piece: req('id'), edge: req('id'), i: req('num'), to: req('xy') } },
  'delete-handle': { run: O.deleteHandle, args: { piece: req('id'), edge: req('id'), i: req('num') } },
  'slash-spread': { run: O.slashSpread, args: { piece: req('id'), from: may('loc'), to: may('loc'), line: may('xys'), amount: req('num'), hold: may('id') } },
  pivot: { run: O.slashPivot, args: { piece: req('id'), open: req('loc'), hinge: req('loc'), opening: may('num'), angle: may('num'), hold: may('id'), as: may('dart'), apex: may('xy') } },
  'move-dart': { run: O.transferDart, args: { piece: req('id'), dart: req('id'), to: req('loc'), fraction: may('num'), backOff: may('num'), hold: may('id'), as: may('open'), name: may('id') } },
  'open-dart': { run: O.openDart, args: { piece: req('id'), at: req('loc'), apex: req('xy'), width: req('num'), name: may('id') } },
  'close-dart': { run: O.closeDart, args: { piece: req('id'), dart: req('id'), into: may('loc') } },
  'true-dart': { run: O.trueDart, args: { piece: req('id'), dart: req('id'), match: may('average|from|to') } },
  split: { run: O.splitPiece, args: { piece: req('id'), from: may('end'), to: may('end'), line: may('xys'), through: may('xys'), names: may('ids'), titles: may('ids'), seam: may('id'), sa: may('num') } },
  merge: { run: O.mergePieces, args: { seam: req('id'), id: may('id'), name: may('id') } },
  'true-seam': { run: O.trueSeam, args: { seam: req('id'), match: may('a|b|average'), at: may('end|start') } },
  allowance: { run: O.addSeamAllowance, args: { piece: req('id'), edge: may('id'), width: req('num') } },
  pair: { run: O.addSeam, args: { a: req('side'), b: req('mirror/side'), id: may('id'), ease: may('num'), swap: may('yes') } },
  unpair: { run: O.removeSeam, args: { seam: req('id') } },
  'swap-ends': { run: O.swapEnds, args: { seam: req('id') } },
  gather: { run: O.gatherSeam, args: { seam: req('id'), ratio: req('num') } },
  'match-point': { run: O.matchPoint, args: { seam: req('id'), at: req('num'), b: may('num'), name: may('id') } },
  rename: { run: O.rename, args: { piece: may('id'), name: req('id') } },
  rect: { run: K.rect, args: { piece: req('id'), width: req('num'), height: req('num'), fold: may('left|right|top|bottom'), cut: may('num'), fabric: may('id'), name: may('id'), sa: may('num'), grain: may('length|cross|bias') } },
  flounce: { run: K.flounce, args: { piece: req('id'), inner: req('num'), depth: req('num'), sweep: may('num'), fold: may('yes'), cut: may('num'), fabric: may('id'), name: may('id'), sa: may('num') } },
  cuff: { run: K.cuff, args: { piece: req('id'), length: req('num'), depth: req('num'), blank: req('face|folded'), overlap: may('num'), cut: may('num'), fabric: may('id'), name: may('id'), sa: may('num') } },
  facing: { run: K.facing, args: { piece: req('id'), edges: req('ids'), width: req('num'), as: may('id'), name: may('id'), fabric: may('id'), cut: may('num'), sa: may('num') } },
  sleeve: { run: K.sleeve, args: { piece: req('id'), front: req('side'), back: req('side'), length: req('num'), wrist: req('num'), ease: may('num'), height: may('num'), cut: may('num'), fabric: may('id'), name: may('id'), sa: may('num') } },
  'copy-piece': { run: K.copyPiece, args: { piece: req('id'), as: req('id'), name: may('id'), fabric: may('id'), cut: may('num') } },
  'delete-piece': { run: K.deletePiece, args: { piece: req('id') } },
  'lengthen-line': { run: K.lengthenLine, args: { piece: req('id'), line: req('xys'), name: may('id') } },
  lengthen: { run: K.lengthen, args: { piece: req('id'), by: req('num'), on: may('id') } },
  drill: { run: K.drill, args: { piece: req('id'), at: req('xy'), name: may('id') } },
  ease: { run: K.easeSeam, args: { seam: req('id'), amount: req('num') } },
  finish: { run: K.finishEdges, args: { edges: req('sides'), method: req('id'), id: may('id') } },
  note: { run: K.note, args: { text: req('id'), about: may('id'), choice: may('id') } },
  blank: { run: K.setBlank, args: { piece: req('id'), as: req('face|folded') } },
  lining: { run: D.lining, args: { piece: req('id'), as: may('id'), ease: may('num'), shorter: may('num') } },
  interfacing: { run: D.interfacing, args: { piece: req('id'), edges: may('ids'), width: may('num'), as: may('id') } },
  closure: { run: D.closure, args: { seam: req('id'), kind: req('hooks|snaps|lacing|zipper'), spacing: may('num'), from: may('num'), to: may('num'), why: may('id') } },
  'traced-piece': { run: X.tracedPiece, args: { piece: req('id'), points: req('xys'), curve: may('ids'), name: may('id'), grain: may('xys'), long: may('x|y'), sa: may('num'), inset: may('num'), cut: may('num'), fabric: may('id') } },
  replace: { run: O.replaceAll, args: { pattern: req('pattern') } },
};
/* What a new pattern with a different outline would do is the operation's business; what is missing from the step is ours. */
export function run(pat, step) {
  const o = OPS[step.op] || fail(`There is no operation "${step.op}".`); check(step, o); const { op, ...a } = step, r = o.run(pat, a);
  if (op !== 'replace' && r.pattern !== pat) for (const t of O.keepApart(pat, r.pattern)) r.report.notes.push(t);   // a piece that grew onto its neighbour is moved clear, and the step says so
  return r;
}
function check(step, o) {
  for (const k of Object.keys(step)) if (k !== 'op' && !o.args[k]) fail(`"${step.op}" does not take "${k}". It takes ${Object.keys(o.args).join(', ')}.`);
  if (o.args.line && o.args.line.may && !step.line && !(step.from && step.to)) fail(`"${step.op}" needs from and to, or line.`);
  for (const [k, v] of Object.entries(o.args)) if (step[k] === undefined && !v.may) fail(`"${step.op}" needs ${k}.`);
}
/* Do the steps on a block. A step that cannot be done is left out and reported, and the rest go on.
   { pattern, log: [{ step, ok, error, broken, notes, before }] } where before is the pattern the step met. */
export function replay(block, steps) {
  let pattern = M.clone(block); const log = [];
  for (const step of steps) { const before = pattern; try { const r = run(pattern, step); pattern = r.pattern; log.push({ step, before, ok: true, broken: r.report.broken, notes: r.report.notes }); } catch (e) { if (!(e instanceof M.DraperError)) throw e; log.push({ step, before, ok: false, error: e.message, broken: [], notes: [] }); } }
  return { pattern, log };
}

/* ------------------------------------------------------------ the text form */
const PLAIN = /^[^\s"=@:,/#]+$/, quote = (s) => (PLAIN.test(String(s)) ? String(s) : JSON.stringify(String(s)));
const place = (v) => (v.dart != null ? `dart:${quote(v.dart)}` : v.point != null ? `point:${quote(v.point)}` : v.xy ? v.xy.join(',') : `${quote(v.edge)}${v.at != null ? `@${v.at}` : ''}`);
const WRITE = { id: quote, num: String, xy: (v) => (Array.isArray(v) ? v.join(',') : `point:${quote(v)}`), xys: (v) => v.map((q) => q.join(',')).join('/'), ids: (v) => v.map(quote).join(','), loc: place, end: place, side: (v) => `${quote(v.piece)}/${quote(v.edge)}`, sides: (v) => v.map((q) => `${quote(q.piece)}/${quote(q.edge)}`).join(','), 'mirror/side': (v) => (v === 'mirror' ? 'mirror' : WRITE.side(v)), yes: () => 'yes' };
export function format(step) {
  if (step.op === 'replace') return `replace pattern=${quote(step.pattern.name || 'Untitled')}`;
  const o = OPS[step.op]; if (!o) return `${step.op} ?`; return [step.op, ...Object.entries(o.args).filter(([k]) => step[k] !== undefined).map(([k, v]) => `${k}=${(WRITE[v.kind] || String)(step[k])}`)].join(' ');
}
/* One value cut into its parts: names (quoted or bare), and the marks between them. */
function parts(text, key) {
  const out = [], re = /"(?:[^"\\]|\\.)*"|[@:,/]|[^@:,/"]+/gy; let m, end = 0; while ((m = re.exec(text))) { out.push(m[0][0] === '"' ? { name: JSON.parse(m[0]) } : /^[@:,/]$/.test(m[0]) ? { mark: m[0] } : { name: m[0], bare: true }); end = re.lastIndex; }
  if (end !== text.length || !out.length) fail(`${key}=${text} cannot be read.`); return out;
}
const numOf = (p, key) => { const n = p && p.bare ? Number(p.name) : NaN; return Number.isFinite(n) ? n : fail(`${key} needs a number.`); };
const shape = (p) => p.map((q) => q.mark || 'n').join('');
function readPlace(p, key, darts) {
  const s = shape(p); if (s === 'n:n' && p[0].name === 'point') return { point: p[2].name }; if (s === 'n:n' && p[0].name === 'dart' && darts) return { dart: p[2].name };
  if (s === 'n@n') return { edge: p[0].name, at: numOf(p[2], key) }; if (s === 'n,n') return { xy: [numOf(p[0], key), numOf(p[2], key)] }; if (s === 'n') return { edge: p[0].name };
  return fail(`${key} needs a place: edge@cm, point:name${darts ? ', dart:name' : ''} or x,y.`);
}
const READ = {
  id: (p, k) => (shape(p) === 'n' ? p[0].name : fail(`${k} needs a name. A name with a space or a mark in it goes in quotes.`)), num: (p, k) => (shape(p) === 'n' ? numOf(p[0], k) : fail(`${k} needs a number.`)),
  xy: (p, k) => (shape(p) === 'n:n' && p[0].name === 'point' ? p[2].name : shape(p) === 'n,n' ? [numOf(p[0], k), numOf(p[2], k)] : fail(`${k} needs x,y in cm.`)),
  xys: (p, k) => { if (!/^n,n(\/n,n)*$/.test(shape(p))) fail(`${k} needs points: x,y/x,y`); const n = p.filter((q) => !q.mark).map((q) => numOf(q, k)); return Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i], n[2 * i + 1]]); },
  ids: (p, k) => (/^n(,n)*$/.test(shape(p)) ? p.filter((q) => !q.mark).map((q) => q.name) : fail(`${k} needs names with commas between.`)), loc: (p, k) => readPlace(p, k, false), end: (p, k) => readPlace(p, k, true),
  sides: (p, k) => { if (!/^n\/n(,n\/n)*$/.test(shape(p))) fail(`${k} needs piece/edge, with commas between.`); const n = p.filter((q) => !q.mark).map((q) => q.name); return Array.from({ length: n.length / 2 }, (_, i) => ({ piece: n[2 * i], edge: n[2 * i + 1] })); },
  side: (p, k) => (shape(p) === 'n/n' ? { piece: p[0].name, edge: p[2].name } : fail(`${k} needs piece/edge.`)), 'mirror/side': (p, k) => (shape(p) === 'n' && p[0].name === 'mirror' ? 'mirror' : READ.side(p, k)), yes: () => true, pattern: () => fail('A whole pattern cannot be written as a step. Paste it under file.'),
};
/* The steps in a text: one to a line. Empty lines, a leading "1." or "-", and anything after # are ignored. */
export function parse(text) {
  const steps = [];
  String(text).replace(/^\s*```\w*\s*$/gm, '').split(/\r?\n/).forEach((raw, n) => {
    const line = raw.replace(/("(?:[^"\\]|\\.)*")|#.*$/g, (m, q) => q || '').replace(/^\s*(?:\d+[.)]\s+|[-*]\s+)?/, '').trim(); if (!line) return;
    try {
      const m = /^(\S+)\s*(.*)$/.exec(line), o = OPS[m[1]] || fail(`There is no operation "${m[1]}".`), step = { op: m[1] }, re = /([A-Za-z]+)=((?:"(?:[^"\\]|\\.)*"|[^\s"])+)\s*/gy; let k, end = 0;
      while ((k = re.exec(m[2]))) { const a = o.args[k[1]]; if (!a) fail(`"${m[1]}" does not take "${k[1]}". It takes ${Object.keys(o.args).join(', ')}.`); if (step[k[1]] !== undefined) fail(`${k[1]} is given twice.`); const p = parts(k[2], k[1]); if (READ[a.kind]) step[k[1]] = READ[a.kind](p, k[1]); else { const v = READ.id(p, k[1]); if (!a.kind.split('|').includes(v)) fail(`${k[1]} is one of: ${a.kind.split('|').join(', ')}.`); step[k[1]] = v; } end = re.lastIndex; }
      if (end !== m[2].length) fail(`"${m[2].slice(end)}" cannot be read. Write name=value.`); check(step, o); steps.push(step);
    } catch (e) { if (!(e instanceof M.DraperError)) throw e; fail(`Line ${n + 1}: ${e.message}`); }
  });
  return steps;
}
