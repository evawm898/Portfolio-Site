/* draper/page-layout.js — the "layout" panel of /draper: the cloth on hand for each fabric the pattern is cut from, the pieces
   laid on it (draper/nest.js), whether it fits, and what could be done when it does not. The cloth is kept in the project as
   stock[role] (draper/project.js). Nothing here leaves the device. */
import * as G from './geom.js';
import * as M from './model.js';
import * as N from './nest.js';

let memo = { pat: null, key: '', out: null };                        // the last layout, so drawing the panel again does not lay it again
function laid(pat, stock) {
  const key = JSON.stringify(stock); if (memo.pat === pat && memo.key === key) return memo.out;
  const out = {}; for (const role of N.rolesOf(pat)) { const s = stock[role]; if (!s || !(Number(s.width_cm) > 0)) { out[role] = { r: null, fixes: [] }; continue; } try { const r = N.nestRole(pat, role, s); out[role] = { r, fixes: N.suggest(pat, s, r) }; } catch (e) { if (!(e instanceof M.DraperError)) throw e; out[role] = { r: null, fixes: [], error: e.message }; } }
  memo = { pat, key, out }; return out;
}
const tone = (n) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${n}`).trim() || '#888';
const short = (name, room) => (name.length * 6 <= room ? name : name.split(/[\s,]+/).map((w) => w.slice(0, 3)).join(' ').slice(0, Math.max(2, Math.floor(room / 6))));

/* The cloth, running down the panel: selvedges, fold, every piece with its name and grain arrow; what lies past the end in plum. */
function drawing(pat, r, wide) {
  const end = r.length_cm, long = Math.max(r.used_cm, end || 0, 10), pad = 14, s = Math.min((wide - 2 * pad) / r.laid_cm, 620 / long), W = Math.round(r.laid_cm * s + 2 * pad), H = Math.round(long * s + 34), k = Math.min(3, window.devicePixelRatio || 1);
  const cv = document.createElement('canvas'); cv.width = W * k; cv.height = H * k; cv.style.cssText = `display:block;width:${W}px;height:${H}px;max-width:100%;margin:8px 0`; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `The ${r.role} cloth with its pieces laid on it. ${N.say(r)}`); cv.dataset.layout = r.role;
  const c = cv.getContext('2d'), X = (x) => pad + x * s, Y = (y) => 18 + y * s, ink = tone('ink'), dim = tone('dim'), plum = tone('plum'), petrol = tone('petrol');
  c.scale(k, k); c.font = '10px ui-monospace, monospace'; c.textBaseline = 'middle';
  c.fillStyle = tone('raised'); c.fillRect(X(0), Y(0), r.laid_cm * s, (end || long) * s);
  if (end && r.used_cm > end) { c.globalAlpha = 0.18; c.fillStyle = plum; c.fillRect(X(0), Y(end), r.laid_cm * s, (r.used_cm - end) * s); c.globalAlpha = 1; }
  c.strokeStyle = dim; c.lineWidth = 1; c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(0), Y(long)); c.moveTo(X(0), Y(0)); c.lineTo(X(r.laid_cm), Y(0)); if (!r.fold_x) { c.moveTo(X(r.laid_cm), Y(0)); c.lineTo(X(r.laid_cm), Y(long)); } c.stroke();
  c.fillStyle = dim; c.textAlign = 'left'; c.fillText(r.fold_x ? 'selvedges' : 'selvedge', X(0), 8); c.textAlign = 'right'; c.fillText(r.fold_x ? 'fold' : 'selvedge', X(r.laid_cm), 8);
  if (r.fold_x) { c.setLineDash([8, 3, 2, 3]); c.strokeStyle = petrol; c.beginPath(); c.moveTo(X(r.fold_x), Y(0)); c.lineTo(X(r.fold_x), Y(long)); c.stroke(); c.setLineDash([]); }
  if (end) { c.strokeStyle = r.used_cm > end ? plum : dim; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(X(0), Y(end)); c.lineTo(X(r.laid_cm), Y(end)); c.stroke(); c.setLineDash([]); c.fillStyle = r.used_cm > end ? plum : dim; c.textAlign = 'left'; c.fillText(`end of the cloth, ${(end / 100).toFixed(2)} m`, X(0) + 3, Y(end) + (r.used_cm > end ? -7 : 8)); }
  for (const p of r.placed) {
    const over = end && p.outline.some((q) => q[1] > end + 1e-6), b = G.bounds(p.outline), col = over ? plum : ink;
    c.beginPath(); p.outline.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.closePath(); c.fillStyle = tone('ground'); c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = over ? 1.6 : 1.1; c.stroke();
    let at = G.polyCentroid(p.outline); if (!G.inPoly(p.outline, at)) at = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    if (p.grain) {                                                   // the grain arrow, beside the name
      const [a, e] = p.grain, u = G.unit(G.sub(e, a)), len = Math.min(G.dist(a, e), Math.max(4, (Math.abs(u[1]) > 0.5 ? b.h : b.w) * 0.5)), m = [at[0] - (Math.abs(u[1]) > 0.5 ? Math.min(b.w * 0.3, 3.2 / s * 3) : 0), at[1] + (Math.abs(u[1]) > 0.5 ? 0 : Math.min(b.h * 0.3, 9 / s))], p0 = G.sub(m, G.mul(u, len / 2)), p1 = G.add(m, G.mul(u, len / 2)), n = G.perp(u), hd = 4 / s;
      c.strokeStyle = petrol; c.lineWidth = 1; c.beginPath(); c.moveTo(X(p0[0]), Y(p0[1])); c.lineTo(X(p1[0]), Y(p1[1]));
      for (const [q, d] of [[p1, -1], [p0, 1]]) for (const w of [1, -1]) { c.moveTo(X(q[0]), Y(q[1])); c.lineTo(X(q[0] + u[0] * d * hd + n[0] * w * hd * 0.5), Y(q[1] + u[1] * d * hd + n[1] * w * hd * 0.5)); }
      c.stroke();
    }
    const room = b.w * s - 6, name = short(M.pieceName(pat, p.piece), room), tag = [p.flip && r.layout === 'open' ? 'turned over' : '', p.on_fold ? 'on fold' : p.layers === 2 ? 'x2' : ''].filter(Boolean).join(', ');
    c.fillStyle = col; c.textAlign = 'center'; if (b.h * s > 12) c.fillText(name, X(at[0]) + (p.grain ? Math.min(10, room / 6) : 0), Y(at[1]) - (tag && b.h * s > 26 && room > tag.length * 6.5 + 14 ? 6 : 0)); if (tag && b.h * s > 26 && room > tag.length * 6.5 + 14) { c.fillStyle = dim; c.fillText(tag, X(at[0]) + (p.grain ? Math.min(10, room / 6) : 0), Y(at[1]) + 6); }
  }
  c.fillStyle = dim; c.textAlign = 'left'; c.fillText(`${r.laid_cm.toFixed(0)} cm${r.fold_x ? ' (folded)' : ''} across, ${(r.used_cm / 100).toFixed(2)} m used`, X(0), H - 7);
  return cv;
}

export default {
  id: 'layout', title: 'layout',
  panel(ctx) {
    const { S, h, button, field, pick } = ctx, pat = S.pat, pr = S.pr, out = [];
    if (!pat || !Object.keys(pat.pieces).length) return [h('p', { class: 'dp-note' }, 'There is no pattern to lay out.')];
    pr.stock ||= {}; const stock = pr.stock, res = laid(pat, stock), body = document.getElementById('body'), wide = Math.max(240, Math.min(560, (body ? body.clientWidth : 360) - 28));
    const set = (role, k, v) => { stock[role] ||= {}; if (v === '' || v == null || (typeof v === 'number' && !(v > 0))) delete stock[role][k]; else stock[role][k] = v; ctx.keep(); ctx.panel(); };
    const num = (role, k, label, unit) => { const i = h('input', { type: 'number', inputmode: 'decimal', min: 1, step: 1, value: stock[role] && stock[role][k] != null ? stock[role][k] : '', id: `stock-${role}-${k}`, onchange: () => set(role, k, parseFloat(i.value)) }); return field(`${label}, ${unit}`, i); };
    const tick = (role, k, label) => h('label', { class: 'dp-check' }, h('input', { type: 'checkbox', checked: !!(stock[role] && stock[role][k]), id: `stock-${role}-${k}`, onchange: (e) => set(role, k, e.target.checked) }), label);
    const roles = N.rolesOf(pat); let need = 0, all = true;
    for (const role of roles) {
      const { r, fixes, error } = res[role], card = (pr.cards || []).find((c) => c.role === role), s = stock[role] || {}, ids = Object.keys(pat.pieces).filter((id) => N.roleOf(pat.pieces[id]) === role);
      out.push(h('h2', {}, `${M.label(role)} cloth${card ? `: ${card.card.name}` : ''}`), h('p', { class: 'dp-note' }, `${ids.length} ${ids.length === 1 ? 'piece' : 'pieces'}: ${ids.map((id) => M.pieceName(pat, id)).join(', ')}.`));
      out.push(h('div', { class: 'dp-pair', style: 'display:grid;grid-template-columns:1fr 1fr;gap:8px' }, num(role, 'width_cm', 'Width', 'cm'), num(role, 'length_cm', 'Length on hand', 'cm')));
      out.push(tick(role, 'nap', 'One way only: nap, sheen or a one-way print'), tick(role, 'crosswise_ok', 'Pieces may be cut across the cloth'), pick('Laid', [['auto', 'whichever is shorter'], ['lengthwise', 'folded lengthwise'], ['open', 'open, single layer']], s.folded || 'auto', (v) => set(role, 'folded', v === 'auto' ? '' : v), `stock-${role}-folded`));
      if (!r) { all = false; out.push(h('p', { class: 'dp-say', 'data-result': role }, error ? `! ${error}` : 'Give the width of the cloth to lay the pieces on it.')); continue; }
      need += r.used_cm; all = all && r.ok && r.length_cm != null;
      out.push(h('p', { class: 'dp-say', 'data-result': role, id: `result-${role}` }, N.say(r)), drawing(pat, r, wide));
      if (r.notes.length) out.push(h('p', { class: 'dp-note' }, r.notes.join('\n')));
      if (fixes.length) out.push(h('h2', { style: 'font-size:15px' }, 'What could be done'), h('ul', { class: 'dp-list', 'data-fixes': role }, fixes.map((f) => h('li', { style: 'padding:8px 2px', 'data-fix': f.id },
        h('div', { style: 'white-space:pre-line;overflow-wrap:anywhere' }, f.text), h('small', { style: `display:block;color:${tone('dim')}` }, [f.fits ? 'With this it fits.' : 'Not enough on its own.', f.taste ? 'A taste call.' : '', f.steps ? `${f.steps.length} ${f.steps.length === 1 ? 'step' : 'steps'} on the pattern.` : ''].filter(Boolean).join(' ')),
        (f.steps || f.set) && h('div', { class: 'dp-row' }, button('apply', () => { if (f.steps) ctx.attempt(() => { for (const st of f.steps) ctx.act(st); return true; }); else { Object.assign((stock[role] ||= {}), f.set); ctx.keep(); ctx.panel(); } }, { id: `apply-${role}-${f.id.replace(/\W+/g, '-')}` }))))));
    }
    if (roles.length > 1) out.unshift(h('p', { class: 'dp-lead', id: 'layoutAll' }, all ? `Every cloth fits. ${(need / 100).toFixed(2)} m in all.` : `${roles.filter((k) => res[k].r && res[k].r.ok && res[k].r.length_cm != null).length} of ${roles.length} cloths fit.`));
    out.push(h('p', { class: 'dp-note' }, 'Pieces are laid by their cutting lines, grain along the length, 0.5 cm apart and 1 cm in from each selvedge. The layout works but is not the shortest possible: laying the pieces by hand can save a few cm.'));
    return out;
  },
};
