/* draper/formula.js — works out the arithmetic in a Seamly2D attribute ("Line_A_B/2 + 1.5"). Names are looked up by the
   caller. Nothing is ever run as code. Angles: sin, cos … take radians, sinD, cosD … degrees, as in Seamly2D. */
const R = Math.PI / 180;
const FN = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  sinD: (x) => Math.sin(x * R), cosD: (x) => Math.cos(x * R), tanD: (x) => Math.tan(x * R), asinD: (x) => Math.asin(x) / R, acosD: (x) => Math.acos(x) / R, atanD: (x) => Math.atan(x) / R,
  degTorad: (x) => x * R, radTodeg: (x) => x / R,
  log2: Math.log2, log10: Math.log10, log: Math.log10, ln: Math.log, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs, rint: (x) => { const f = Math.floor(x), d = x - f; return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1; }, sign: (x) => (x < 0 ? -1 : x > 0 ? 1 : 0), r2cm: (x) => Math.round(x * 100) / 100,
  fmod: (a, b) => a % b, min: (...a) => Math.min(...a), max: (...a) => Math.max(...a), sum: (...a) => a.reduce((x, y) => x + y, 0), avg: (...a) => a.reduce((x, y) => x + y, 0) / a.length,
};
export class FormulaError extends Error { constructor(m, name) { super(m); this.missing = name || null; } }

export function evaluate(text, lookup) {
  const src = String(text ?? '').trim(); if (src === '') throw new FormulaError('empty formula');
  if (/^[+-]?\d+(\.\d+)?$/.test(src)) return Number(src);
  const toks = []; const re = /\s*(?:(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\.\d+)|([\p{L}_#@$'"][\p{L}\p{N}\p{M}_#@$'".]*)|(<=|>=|==|!=|&&|\|\||[-+*/^()<>?:;,=]))/uy;
  let at = 0;
  while (at < src.length) { re.lastIndex = at; const m = re.exec(src); if (!m) { if (/^\s*$/.test(src.slice(at))) break; throw new FormulaError(`cannot read "${src}"`); } at = re.lastIndex; toks.push(m[1] ? { n: Number(m[1]) } : m[2] ? { id: m[2] } : { op: m[3] }); }
  let i = 0; const op = (...o) => toks[i] && o.includes(toks[i].op) && toks[i++].op, need = (o) => { if (!op(o)) throw new FormulaError(`"${o}" expected in "${src}"`); };
  const ternary = () => { const c = or(); if (!op('?')) return c; const a = ternary(); need(':'); const b = ternary(); return c ? a : b; };
  const or = () => { let a = and(); while (op('||')) { const b = and(); a = a || b ? 1 : 0; } return a; };
  const and = () => { let a = cmp(); while (op('&&')) { const b = cmp(); a = a && b ? 1 : 0; } return a; };
  const cmp = () => { let a = plus(), o; while ((o = op('<', '>', '<=', '>=', '==', '!='))) { const b = plus(); a = { '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b, '==': a === b, '!=': a !== b }[o] ? 1 : 0; } return a; };
  const plus = () => { let a = times(), o; while ((o = op('+', '-'))) { const b = times(); a = o === '+' ? a + b : a - b; } return a; };
  const times = () => { let a = sign(), o; while ((o = op('*', '/'))) { const b = sign(); a = o === '*' ? a * b : a / b; } return a; };
  const sign = () => { if (op('-')) return -sign(); if (op('+')) return sign(); return pow(); };
  const pow = () => { const a = atom(); return op('^') ? a ** sign() : a; };
  const atom = () => {
    const t = toks[i++]; if (!t) throw new FormulaError(`"${src}" stops early`);
    if (t.n !== undefined) return t.n;
    if (t.id) {
      if (toks[i] && toks[i].op === '(') { const f = FN[t.id]; if (!f) throw new FormulaError(`unknown function "${t.id}"`); i++; const a = [ternary()]; while (op(';', ',')) a.push(ternary()); need(')'); return f(...a); }
      if (t.id === '_pi') return Math.PI; if (t.id === '_e') return Math.E;
      const v = lookup(t.id); if (v === undefined || v === null) throw new FormulaError(`"${t.id}" is not known`, t.id); return v;
    }
    if (t.op === '(') { const v = ternary(); need(')'); return v; }
    throw new FormulaError(`cannot read "${src}"`);
  };
  const v = ternary(); if (i < toks.length) throw new FormulaError(`cannot read "${src}"`);
  if (!Number.isFinite(v)) throw new FormulaError(`"${src}" has no finite value`);
  return v;
}
