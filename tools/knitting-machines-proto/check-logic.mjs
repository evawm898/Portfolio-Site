#!/usr/bin/env node
// check-logic.mjs — does /knitting-machines.html show what a real machine does?
//   NODE_PATH=/opt/node22/lib/node_modules node tools/knitting-machines-proto/check-logic.mjs [options]
//
// 1 · THE MODEL. What every animation and notation panel means to show is written out by hand as a program (lib/km-programs.mjs),
//     expanded needle by needle and step by step by a machine on paper (lib/km-machine.mjs: loops on every needle, in the hook, on
//     the latch, the stem or the spring; needles at rest, half way, at clearing or transfer height; the racking; the carrier),
//     and held to the machine rules: a loop on one needle at a time; a transfer only to the needle opposite at the current
//     racking, leaving the delivering hook empty; racking only with nothing half handed over; yarn only to a needle raised to
//     tuck or clearing height; a knit knocks over all of its needle's old loops, a tuck keeps them, a miss leaves the needle
//     down with the float behind; no more than two loops knitted through at once; no carrier over a needle raised for something
//     else; a held loop stays where it is; a loop on an upper bed is worked again in the very next pass.
//     The sweater of Animation 8, which the page works out by rule, is run again op by op and held to the same rules.
// 2 · THE DRAWINGS. Every animation is stepped through and read back twice: off the meshes of its 3D view (K.state) and off its
//     loop map (K.mapState). Each needle's diary, what it holds, how high it rises each time and what comes and goes while
//     it is up, in order, has to be the model's, and so do the order in which needles are fed, the transfers and the racking.
//     The loops that carry a letter have to carry it all the way through: on the loop map in their ring, and in the view from the side
//     whenever the needle shown there holds them, the pointer on their own yarn, where it lies on that needle.
//     Animation 5 (every needle that passes the feeder), Animation 8 (every loop of the sweater after every pass, on the
//     bed map and on the machine), the warp needles of Animation 9 and the compound needle have readers of their own.
// 3 · THE NOTATION. Every pass panel is read back from its drawing (which dots hold how many loops, which the yarn loops round,
//     arcs over or passes, where each arrow goes) and compared with the model; so are the three rule cards of section 10.
//
// options: --only='cycle;hold' (players, or parts of names; 'notation' for all the panels)   --print=cycle (write out a program's steps)   --diary (what was read)
// --jobs=4   --list=60   --json=FILE   --negative-control
import fs from 'node:fs'; import path from 'node:path';
import { serve, launch, openPage, setVariant, REPO } from './lib/km-harness.mjs';
import { run, rules, diaries, write, order, print, nameOf, needle, backSide } from './lib/km-machine.mjs';
import { PROGRAMS, PANELS, CARDS, WARP, RING, COMPOUND, sweater } from './lib/km-programs.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return [m[1], m[2] ?? true]; }));
const JOBS = +(arg.jobs || 4), only = arg.only ? String(arg.only).split(';').map(o => o.trim().toLowerCase()) : null;
const wanted = (player, name = '') => !only || only.some(o => o === player || name.toLowerCase().includes(o));
const PITCH = 5.08;

// ------------------------------------------------------------------------------------------------
// 1 · the model held to the rules
// ------------------------------------------------------------------------------------------------
export function model() {
  const out = [];
  for (const p of PROGRAMS) { p.steps = run(p.program); p.want = { ...order(p.steps), diary: diaries(p.steps), floats: p.steps.filter(s => s.float).map(s => ({ id: s.at, fresh: s.fresh, old: s.old })) }; for (const b of rules(p.steps)) out.push({ part: 'model', task: p.name, rule: b.rule, what: `step ${b.step} (${p.steps[b.step].what}): ${b.what}` }); }
  return out;
}

// ------------------------------------------------------------------------------------------------
// 2 · a drawing read back. Both kinds of record are brought into one form first: at every sample, for every needle, how far its
// head is out (u) and the courses of the loops on it, the oldest first
// ------------------------------------------------------------------------------------------------
const courseOf = y => { const n = +/^c(\d+)$/.exec(y)?.[1]; return String(n > 20 ? n - 40 : n); };
const number = l => { const id = []; for (const bed of 'FBUO') l.map((q, i) => [q, i]).filter(([q]) => q.bed === bed).sort((a, b) => a[0].x - b[0].x).forEach(([, i], k) => { id[i] = nameOf(bed, k); }); return id; };
// what is on a needle is a list of marks: on the machine a course's yarn is one, so a loop is known by its course ('1'); on a
// loop map every loop has a name of its own ('1.F3')
const short = mark => mark.split('.')[0];
// slack: how long a loop may be on its way from one needle to the other (on the loop map it is seen crossing over)
export function fromSolid(rec) {
  const id = number(rec[0].solid.needles), q0 = rec[0].solid.needles[0], up = { half: -q0.piv, clear: -q0.spoon, transfer: -q0.spring };
  return { what: '3D', pitch: PITCH, rest: -1.5, mm: 1, slack: 0.3, height: u => u >= up.transfer - 0.05 ? 'transfer height' : u >= up.clear ? 'clearing height' : u >= up.half ? 'half way' : 'low', frames: rec.map(({ t, solid: s, floats }) => ({ t, floats, rack: ((s.beds.B || s.beds.U || [0])[0]) / PITCH, eyes: s.eyelets, beds: s.beds, N: Object.fromEntries(s.needles.map((q, i) => [id[i], { x: q.x, u: q.u, on: q.on.flatMap(o => Array(o.n).fill(courseOf(o.y))) }])) })) };
}
// back: the bed the upper row of the map stands for
export function fromMap(rec, back = 'B') {
  const m0 = rec[0].map, id = number(m0.needles.map(q => ({ ...q, bed: q.bed === 'B' ? back : q.bed }))), F = m0.needles.filter(q => q.bed === 'F').sort((a, b) => a.x - b.x), pitch = (F[F.length - 1].x - F[0].x) / (F.length - 1), L = n => m0.levels.find(l => l.s.startsWith(n))?.y, rest = L('rest'), clear = L('clear'), mm = (clear - rest) / 16.8, tuck = L('tuck'), top = L('transfer');
  const near = (u, l) => l !== undefined && Math.abs(u - l) < 2.5;
  return { what: 'loop map', pitch, rest, mm, slack: 2.6, height: u => near(u, top) ? 'transfer height' : near(u, clear) ? 'clearing height' : u > rest + 5 * mm && u < clear - 2 * mm && (tuck === undefined || near(u, tuck)) ? 'half way' : u > rest + 3 * mm ? `${((u - rest) / mm - 1.5).toFixed(1)} mm out, at none of the heights` : 'low', frames: rec.map(({ t, map: s }) => ({ t, rack: s.rack / pitch, eyes: s.eyelets, N: Object.fromEntries(s.needles.map((q, i) => { const front = q.bed === 'F'; return [id[i], { x: q.x, u: q.u, on: s.loops.filter(l => !l.off && Math.abs(l.x - q.x) < 0.2 * pitch && (front ? l.y >= q.y - 2 : l.y <= q.y + 2)).sort((a, b) => front ? b.y - a.y : a.y - b.y).map(l => l.id) }]; })) })) };
}
const minus = (a, b) => { const l = b.slice(); return a.filter(x => { const i = l.indexOf(x); if (i < 0) return true; l.splice(i, 1); return false; }); };
export function readBack(task, D) {
  const { frames: F, pitch, rest, mm, slack } = D, want = task.want, out = [], ids = Object.keys(F[0].N), diary = {}, feeds = [], moves = [], racks = [], on = {};
  const say = (rule, who, t, what) => { const o = out.find(o => o.rule === rule && o.who === who && t - o.t1 < 0.4); if (o) { o.t1 = t; o.n++; return; } out.push({ part: 'drawing', task: task.name, view: D.what, rule, who, t, t1: t, n: 1, what }); };
  const raised = (f, id, by = 0.5) => f.N[id].u > rest + by * mm, across = (f, id) => { let w = null; for (const o in f.N) if (backSide(o[0]) !== backSide(id[0])) { const d = Math.abs(f.N[o].x - f.N[id].x); if (d < 0.45 * pitch && (!w || d < w.d)) w = { id: o, d }; } return w; };
  // (a change that lasts for one sample is a loop seen half way over the hook)
  for (const id of ids) { const l = on[id] = F.map(f => f.N[id].on.slice()); for (let i = 1; i < l.length - 1; i++) if (l[i].join() !== l[i - 1].join() && l[i].join() !== l[i + 1].join()) l[i] = l[i - 1]; }
  // (plating: a second yarn goes into every hook with the first. Its loops are drawn 20 courses lower in name; each must be on its needle
  // together with the first yarn's loop of the same row, and each new loop must have one. They are then left out: the program counts stitches.
  // The loop map draws one ring a stitch)
  if (task.ply && D.what === '3D') for (const id of ids) { const l = on[id], near = (i, mark) => { for (let j = 0; j < l.length; j++) if (Math.abs(F[j].t - F[i].t) <= slack && l[j].includes(mark)) return true; return false; }, twin = m => { const [c, ...k] = m.split('.'); return [+c < -10 ? +c + 20 : +c - 20, ...k].join('.'); };
    l.forEach((marks, i) => { for (const m of marks) { const c = +short(m); if (c < -10 ? !near(i, twin(m)) : c > 0 && !near(i, twin(m))) say('plating', id, F[i].t, c < -10 ? `the second yarn is on ${id} without the first` : `a loop on ${id} is of the first yarn alone`); } });
    on[id] = l.map(marks => marks.filter(m => +short(m) >= -10)); }
  if (process.env.KMDBG && D.what === '3D') { let last = ''; F.forEach(f => { const l = ids.map(id => id + ':' + f.N[id].on.join('') + '@' + f.N[id].u.toFixed(0)).join(' '), k = ids.map(id => f.N[id].on.join('')).join('|'); if (k !== last) console.log('DBG', f.t.toFixed(2), l); last = k; }); }
  // was the mark on this needle a moment ago; will it be, in a moment?
  const had = (id, mark, i) => { for (let j = i; j >= 0 && F[i].t - F[j].t <= slack; j--) if (on[id][j].includes(mark)) return true; return false; }, gets = (id, mark, i) => { for (let j = i; j < F.length && F[j].t - F[i].t <= slack; j++) if (on[id][j].includes(mark)) return true; return false; };
  for (const id of ids) {
    const d = diary[id] = { first: on[id][0].map(short), rises: [] }; let R = null;
    F.forEach((f, i) => {
      const q = f.N[id], p = i ? F[i - 1].N[id] : q, up = raised(f, id, 0.25); if (up && !R) d.rises.push(R = { peak: q.u, ev: [], first: i === 0, t: f.t, over: null }); if (R) R.peak = Math.max(R.peak, q.u);
      if (R && raised(f, id, 3)) for (const e of f.eyes) if (Math.abs(e.x - q.x) < 0.3 * pitch) R.over = f.t;
      if (i) {
        const came = minus(on[id][i], on[id][i - 1]), went = minus(on[id][i - 1], on[id][i]), o = came.length || went.length ? across(f, id) : null;
        for (const c of came) {
          const given = o && had(o.id, c, i); if (!R) { say('feed', id, f.t, `a loop comes onto ${id} while it is at rest`); continue; } R.ev.push((given ? '<' : '+') + short(c));
          if (given) { if (!raised(F[i - 1], o.id, 3)) say('transfer', id, f.t, `${id} takes a loop from ${o.id}, which is not raised`); if (o.d > 0.36 * pitch) say('transfer', id, f.t, `${id} takes a loop from ${o.id}, which stands ${(o.d / pitch).toFixed(2)} of a needle to one side`); } else { feeds.push({ id, i }); if (!f.eyes.some(e => Math.abs(e.x - q.x) < 3 * pitch)) say('feed', id, f.t, `yarn is laid on ${id} with no carrier near it`); }
        }
        if (went.length > 1 && !(o && gets(o.id, went[0], i))) went.reverse(); for (const c of went) { const given = o && gets(o.id, c, i); if (!R) { say('loop lost', id, f.t, `a loop leaves ${id} while it is at rest`); continue; } R.ev.push((given ? '>' : '-') + short(c)); if (given) { moves.push({ id: id + '>' + o.id, i }); if (on[id][i].length) say('transfer', id, f.t, `${id} hands a loop to ${o.id} and still holds ${on[id][i].length}`); } else if (!on[id][i].length) say('loop lost', id, f.t, `a loop leaves ${id} and nothing is drawn through it`); }
        if (R && !up && Math.abs(q.u - rest) < 0.25 * mm && Math.abs(q.u - p.u) < 0.1 * mm) {
          const n = R.ev.filter(e => e[0] === '-').length; if (n > 2) say('stack', id, f.t, `${id} knits through ${n} loops at once`); if (R.over !== null && !R.ev.some(e => e[0] === '+')) say('carrier', id, R.over, `a carrier passes over ${id} while it is raised, and does not feed it`); R = null;
        }
      }
    });
    if (R) R.last = true; d.rises = d.rises.filter(r => r.ev.length || !(r.first || r.last)); for (const r of d.rises) r.h = D.height(r.peak);
  }
  // the racking: with every needle down
  F.forEach((f, i) => { const r = f.rack, q = Math.round(r); if (Math.abs(r - q) < 0.02 && racks[racks.length - 1] !== q) racks.push(q); if (i && Math.abs(r - F[i - 1].rack) > 0.005) for (const id of ids) if (raised(f, id) && raised(F[i - 1], id)) say('racking', id, f.t, `the back bed racks while ${id} is raised`); });
  // the eyelet of the carrier runs in the gap, and goes along with the carriage: no jumps
  F.forEach((f, i) => { f.eyes.forEach((e, k) => { if (D.what === '3D' && (e.z > 0.05 || e.z < -5.05)) say('carrier place', 'carrier', f.t, `the eyelet runs at z ${e.z.toFixed(1)}, outside the gap between the beds`); const p = i && F[i - 1].eyes[k], dt = i ? f.t - F[i - 1].t : 0; if (p && p.by === e.by && F[i - 1].eyes.length === f.eyes.length && Math.abs(e.x - p.x) > (1.2 * (task.rate || 1) * dt + 0.1) * pitch) say('carrier place', 'carrier', f.t, `the carrier jumps ${(Math.abs(e.x - p.x) / pitch).toFixed(1)} needles`); }); });
  // needle by needle against the model
  const tell = d => write({ first: d.first, rises: d.rises });
  for (const id of new Set([...Object.keys(want.diary), ...ids])) { const w = want.diary[id], g = diary[id], empty = q => !q || (!q.first.length && !q.rises.length); if (empty(w) && empty(g)) continue; if (!w || !g || !(w.first.join() === g.first.join() && w.rises.length === g.rises.length && w.rises.every((r, i) => r.ev.join() === g.rises[i].ev.join() && (r.h === g.rises[i].h || g.rises[i].first)))) out.push({ part: 'drawing', task: task.name, view: D.what, rule: 'diary', who: id, t: 0, n: 1, what: `${id} should be: ${w ? tell(w) : 'not in the program'}. It is drawn: ${g ? tell(g) : 'not at all'}` }); }
  const seq = (name, w, g) => { if (w.join() !== g.join()) out.push({ part: 'drawing', task: task.name, view: D.what, rule: name, who: '', t: 0, n: 1, what: `${name} should go ${w.join(' ') || 'nowhere'}; drawn ${g.join(' ') || 'nothing'}` }); };
  seq('feeding', want.feeds, feeds.sort((a, b) => a.i - b.i).map(q => q.id)); seq('handing over', want.moves, moves.sort((a, b) => a.i - b.i).map(q => q.id)); if (ids.some(id => backSide(id[0]))) seq('racking', want.racks, racks);
  // the float past a needle that misses lies behind its loop (further from the operator)
  if (task.floats) task.floats.forEach((q, j) => { const l = F.map(f => f.floats && f.floats[j]).filter(v => v !== null && v !== undefined); if (!l.length) out.push({ part: 'drawing', task: task.name, view: D.what, rule: 'float', who: q.id, t: 0, n: 1, what: `no float is drawn past ${q.id}` }); else if (Math.max(...l) > -0.2) out.push({ part: 'drawing', task: task.name, view: D.what, rule: 'float', who: q.id, t: 0, n: l.length, what: `the float past ${q.id} should lie behind its loop; it is ${Math.max(...l).toFixed(1)} mm in front of it` }); });
  return { out: out.map(({ t1, ...o }) => o), diary };
}

// ------------------------------------------------------------------------------------------------
// the letters. Which loop a needle holds is known by its course and, from the program, by the order in which the loops come to it
// ------------------------------------------------------------------------------------------------
export function readLetters(task, rec) {
  const out = [], L = task.letters, say = (view, rule, who, t, what) => { const o = out.find(o => o.view === view && o.rule === rule && o.who === who); if (o) { o.n++; return; } out.push({ part: 'drawing', task: task.name, view, rule, who, t, n: 1, what }); };
  // on the loop map every loop has a name of its own: its course, and the needle that made it
  for (const { t, map } of rec) if (map) for (const { id, s } of map.letters) { const [c, q] = id.split('.'), name = `c${c}.${+q.slice(1) + 1}`, want = L[name] || ''; if (s !== want) say('loop map', 'letter', name, t, want ? `the loop ${name} is ${want}; its ring says ${s || 'nothing'}` : `the loop ${name} has no letter; its ring says ${s}`); }
  if (!task.side || !rec.some(f => f.cut)) return out;
  const held = {}, ids = number(rec[0].solid.needles); for (const s of task.steps) for (const bed of s.beds) s[bed].forEach((l, k) => { const h = held[bed + (k + 1)] ||= []; for (const c of l) if (!h.includes(c)) h.push(c); });
  // (a yarn is a loop on its needle once it lies above the latch's rivet: until then it only rests on the open latch. The letter may come
  // LATE needle pitches of the carriage's way after that)
  const LATE = 0.25, laid = new Map(); for (const f of rec) {
    if (!f.cut) continue; const need = new Map(), shown = f.cut.letters.map(l => l.s);
    f.cut.needles.forEach(q => { const i = f.solid.needles.findIndex(o => o.bed === q.bed && Math.abs(o.x - q.x) < 0.3); if (i < 0) return; const id = ids[i], now = [];
      for (const o of q.on) { const c = 'c' + courseOf(o.y), l = (held[id] || []).filter(h => h.split('.')[0] === c).slice(0, o.n); for (const h of l) { if (o.a > f.solid.needles[i].piv && !laid.has(id + h)) laid.set(id + h, f === rec[0] ? -9 : f.t); if (f.t - laid.get(id + h) >= LATE) now.push([h, o.px.filter((_, i) => !o.open || o.open[i])]); } }
      for (const [h, px] of now) if (L[h]) { const w = need.get(h); if (w) w.px.push(...px); else need.set(h, { s: L[h], id, px: [...px] }); } });
    // (a loop both needles are in, half handed over, may be pointed at on either)
    for (const [h, { s, id, px }] of need) {
      const l = f.cut.letters.find(l => l.s === s); if (!l) { say('from the side', 'letter', s, f.t, `${id} stands in the cut and holds the loop ${h}, but ${s} is not shown (${shown.join(' ') || 'no letter'} is)`); continue; } if (!l.line) continue;
      const off = Math.min(...px.map(p => Math.hypot(p[0] - l.at[0], p[1] - l.at[1]))); if (!(l.d < 6 && l.y.replace('c', '') === h.split('.')[0].slice(1))) say('from the side', 'letter', s, f.t, `${s} is the loop ${h}; its pointer ends ${l.d.toFixed(0)} px from the yarn ${l.y}`); else if (off > 12 && off < 1e9) say('from the side', 'letter', s, f.t, `${s} is the loop ${h} on ${id}; its pointer ends ${off.toFixed(0)} px from where it lies on that needle`);
    }
    // (and on a needle or off it, the pointer ends where nothing lies in front of the loop, as long as there is such a place near by. A is
    // the followed loop, in plum: its pointer ends on plum)
    for (const l of f.cut.letters) if (l.line && l.seen) { let own = Object.keys(L).filter(h => L[h] === l.s).map(h => 'c' + (+h.split('.')[0].slice(1))); const plum = own.map(y => y + '*').filter(y => l.s === 'A' && l.seen[y] !== undefined); own = plum.length ? plum : own.flatMap(y => [y, y + '*']); if (own.length && !own.includes(l.front) && own.some(y => l.seen[y] !== undefined)) say('from the side', 'letter', l.s, f.t, `${l.s} is a loop of the yarn ${own.join(' / ')}; its pointer ends on ${l.front ? 'the yarn ' + l.front + ', which lies in front of it' : 'nothing'}, though it can be seen ${Math.min(...own.map(y => l.seen[y] ?? 1e9)).toFixed(0)} px away`); }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// readers of their own
// ------------------------------------------------------------------------------------------------
// Animation 5: needles come past the feeder one after another. Each is followed from sample to sample; every one that goes all the way
// past must rise to clearing height, take the feeder's yarn, and knock its old loop over
export function readRing(name, D, name1) {
  const { frames: F, pitch, rest, mm } = D, out = [], say = (rule, what) => { if (!out.some(o => o.rule === rule && o.what.replace(/[\d.]+/g, '#') === what.replace(/[\d.]+/g, '#'))) out.push({ part: 'drawing', task: name, view: D.what, rule, t: 0, n: 1, what }); }; let live = [], done = 0;
  const near = 4.2 * pitch, end = q => { if (!q.from || q.x < near) return; done++; const w = [`+${RING.to}`, `-${RING.from}`].join(' '), g = q.ev.join(' '); if (g !== w) say('knit', `a needle that passes the feeder should go ${w}; one goes ${g || 'nothing'}`); if (D.height(q.peak) !== 'clearing height') say('height', `a needle at the feeder should rise to clearing height; one rises to ${D.height(q.peak)}`); if (q.first.join() !== RING.from || q.on.join() !== RING.to) say('loops', `a needle should come with ${RING.from} and leave with ${RING.to}; one comes with ${q.first.join('+') || 'nothing'} and leaves with ${q.on.join('+') || 'nothing'}`); };
  let last = null; F.forEach((f, i) => {
    if (last !== null && f.t - last > 0.5) { live = []; } last = f.t; const next = [];
    for (const q of Object.values(f.N)) { let o = live.find(o => !o.taken && Math.abs(o.x - q.x) < 0.45 * pitch); if (!o) o = { from: i > 0 && q.x < -near, x: q.x, was: q.on.slice() }; o.taken = true; o.x = q.x; if (q.x < -near || !o.ev && q.x <= near) { Object.assign(o, { first: q.on.slice(), on: q.on.slice(), was: q.on.slice(), ev: [], peak: q.u }); next.push(o); continue; } if (q.x > near || !o.ev) { next.push(o); continue; } o.peak = Math.max(o.peak, q.u); if (q.on.join() === o.was.join() && q.on.join() !== o.on.join()) { for (const c of minus(q.on, o.on)) o.ev.push('+' + c); for (const c of minus(o.on, q.on)) o.ev.push('-' + c); o.on = q.on.slice(); } o.was = q.on.slice(); next.push(o); }
    for (const o of live) if (!o.taken) end(o); live = next; for (const o of live) o.taken = false;
  });
  void rest; void mm; if (done < 3) say('needles', `only ${done} needles were followed past the feeder`); return { out, done, name1 };
}
// Animation 9's warp panel: all needles together, and each new loop the yarn that is due
export function readWarp(rec) {
  const out = [], say = (rule, what) => out.push({ part: 'drawing', task: 'Animation 9 · warp', view: '3D', rule, t: 0, n: 1, what }), id = number(rec[0].solid.needles), got = {}, q0 = rec[0].solid.needles[0]; let rises = 0, up = false, spread = 0, peak = 0;
  for (const { solid: s } of rec) { const u = s.needles.map(q => q.u); spread = Math.max(spread, Math.max(...u) - Math.min(...u)); const high = Math.min(...u) > -q0.spoon; peak = Math.max(peak, ...u); if (high && !up) rises++; up = high; s.needles.forEach((q, i) => { const l = got[id[i]] ||= [], w = q.on.flatMap(o => Array(o.n).fill(+/\d+$/.exec(o.y)[0] - 2)); const t = [...new Set(w)].sort((a, b) => a - b).join('+'); if (l[l.length - 1] !== t) l.push(t); }); }
  if (spread > 0.01) say('needles', `warp needles rise together; drawn up to ${spread.toFixed(1)} mm apart`); if (rises !== WARP.rows) say('needles', `${WARP.rows} rows, so ${WARP.rows} rises to clearing height; ${rises} are drawn`); if (peak >= -q0.spring) say('needles', 'the warp needles rise to transfer height');
  for (let k = 0; k < WARP.n; k++) { const w = WARP.holds(k), t = [String(w[0])]; for (let i = 1; i < w.length; i++) t.push([w[i - 1], w[i]].sort((a, b) => a - b).join('+'), String(w[i])); const g = got['F' + (k + 1)].filter((v, i, l) => v !== l[i - 1]); if (g.join(' ') !== t.join(' ')) say('loops', `needle ${k + 1} should hold yarns ${t.join(', then ')}; drawn ${g.join(', then ')}`); }
  return out;
}
export function readCompound(rec) {
  // (on the slider: between its tongues' tips, which shut the hook, and the step behind them)
  const out = [], where = (k, a, slide) => k === 'latch' ? (a > -7.2 ? 'hook' : 'stem') : a > slide - 0.6 ? 'hook' : a > slide - 4.5 ? 'slider' : 'stem';
  for (const { i, latch, compound } of COMPOUND) { const F = rec.filter(f => f.i === i).slice(-3), say = what => { if (!out.some(o => o.what === what)) out.push({ part: 'drawing', task: 'Compound needle', view: '3D', rule: 'loops', t: 0, n: 1, what }); }; for (const f of F) for (const [k, want] of [['latch', latch], ['compound', compound]]) { const g = f.on[k].map(o => [/loop ([AB])/.exec(o.y)?.[1] || o.y, where(k, o.a, f.slide)]).sort(), t = l => l.map(q => q.join(' in the ')).join(', ') || 'none'; if (JSON.stringify(g) !== JSON.stringify(want)) say(`step ${i + 1}: the ${k} needle should hold ${t(want)}; drawn ${t(g)}`); } }
  return out;
}
export function readSweater(beds, rec, { after }) {
  const out = [], say = (view, i, rule, what) => { const o = out.find(o => o.view === view && o.rule === rule); if (o) { o.n++; return; } out.push({ part: 'drawing', task: `Animation 8, ${beds} beds`, view, rule, t: i, n: 1, what: `after pass ${i}: ${what}` }); };
  for (const f of rec) {
    const i = Math.round(f.t); if (i < 1 || i > after.length || Math.abs(f.t - i) > 1e-6) continue; const s = after[i - 1], want = Object.entries(s.on).flatMap(([id, l]) => l.map(() => id)).sort().join(' ');
    for (const [view, l] of [['bed map', f.map.loops], ['3D', f.solid.loops]]) { const got = l.map(q => q.id).sort().join(' '); if (got !== want) { const a = want.split(' '), b = got.split(' '); say(view, i, 'loops', `${a.length} loops should be on needles, ${b.length} are drawn; missing ${minus(a, b).slice(0, 6).join(' ') || 'none'}, not in the program ${minus(b, a).slice(0, 6).join(' ') || 'none'}`); } }
    if (f.solid.x.B !== undefined && Math.abs((f.solid.x.B - f.solid.x.F) / PITCH - s.rack) > 0.05) say('3D', i, 'racking', `the back bed should stand ${s.rack} needles over; drawn ${((f.solid.x.B - f.solid.x.F) / PITCH).toFixed(2)}`);
    f.solid.cars.forEach((x, c) => { const at = (x - f.solid.x.F) / PITCH; if (Math.abs(at - s.at[c + 1]) > 0.05) say('3D', i, 'carriers', `carrier ${c + 1} should wait at ${s.at[c + 1]}; drawn at ${at.toFixed(1)}`); });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// the page stepped through
// ------------------------------------------------------------------------------------------------
// edits: a changed copy of the page's code (the negative control); pick: which animations
export async function drawing(runs, { edits = {}, pick = wanted, quiet = false } = {}) {
  const S = await serve(edits), out = [], failed = [], errs = [], q = [], times = (page, player, parts) => page.evaluate(a => window.__kmp.times(a), { player, parts });
  const stretches = async (page, a) => { const l = []; for (let i = 0; i < a.ts.length; i += 150) l.push(...await page.evaluate(x => window.__kmp.states(x), { ...a, ts: a.ts.slice(i, i + 150) })); return l; };
  for (const p of PROGRAMS) if (pick(p.player, p.name)) q.push({ name: p.name, cost: p.view ? 3 : 1, async go(page) {
    await setVariant(page, p.player, p.variant || {}); p.floats = p.want.floats.map(f => ({ ...f })); const ts = await times(page, p.player, [[0, 1e6, p.player === 'weftwarp' ? 0.02 : 0.12]]), rec = await stretches(page, { player: p.player, ts, view: p.view, map: p.map, side: p.side, floats: p.view ? p.floats.map(f => [needle(f.id).k, f.fresh, f.old, !!p.level]) : [] });
    out.push(...readLetters(p, rec)); for (const D of [p.view && fromSolid(rec), p.map && fromMap(rec, p.program.beds?.includes('U') ? 'U' : 'B')]) if (D) { const task = D.what === '3D' ? p : { ...p, floats: null }, r = readBack(task, D); out.push(...r.out); if (arg.diary) for (const id in r.diary) if (r.diary[id].first.length || r.diary[id].rises.length) console.log(`    ${p.name} | ${D.what} | ${id} ${write(r.diary[id])}`); }
  } });
  if (pick('circ', 'Animation 5')) q.push({ name: 'Animation 5', cost: 4, async go(page) {
    const ts = await times(page, 'circ', [[0, 24, 0.12], [140, 1e6, 0.12]]), rec = await stretches(page, { player: 'circ', ts, view: 'circ-main', map: true }), yarn = y => y.replace('yarn ', ''), half = 6 * PITCH;
    const solid = { ...fromSolid(rec), frames: rec.map(f => ({ t: f.t, half, N: Object.fromEntries(f.solid.needles.map((n, i) => [i, { x: n.x, u: n.u, on: n.on.flatMap(o => Array(o.n).fill(yarn(o.y))) }])) })) }, m = fromMap(rec), w = m.pitch, L = 'ABCD', c0 = +rec[0].map.loops[0].id.split('.')[0];
    out.push(...readRing('Animation 5', solid).out); const flat = { ...m, frames: rec.map((f, i) => { const x0 = f.map.eyelets[0]?.x ?? 0; return { t: f.t, half: 6 * w, N: Object.fromEntries(Object.entries(m.frames[i].N).map(([id, n]) => [id, { ...n, x: n.x - x0, on: n.on.map(c => L[((+short(c) % 4) + 4) % 4]) }])) }; }) }; void c0; out.push(...readRing('Animation 5', flat).out);
  } });
  if (pick('weftwarp', 'Animation 9 · warp')) q.push({ name: 'Animation 9 · warp', cost: 2, async go(page) { const ts = await times(page, 'weftwarp', [[0, 1e6, 0.02]]); out.push(...readWarp(await stretches(page, { player: 'weftwarp', ts, view: 'warp' }))); } });
  if (pick('compound', 'Compound needle')) q.push({ name: 'Compound needle', cost: 1, async go(page) { const ts = await times(page, 'compound', [[0, 1e6, 0.05]]); out.push(...readCompound(await page.evaluate(x => window.__kmp.compound(x), { ts }))); } });
  for (const [beds, use] of [[4, 'four'], [2, 'two']]) if (pick('garment', 'Animation 8')) q.push({ name: `Animation 8, ${beds} beds`, cost: 3, async go(page) { await setVariant(page, 'garment', { use }); const ts = await times(page, 'garment', [[0, 1e6, 1]]); ts[ts.length - 1] = 1; out.push(...readSweater(beds, await page.evaluate(x => window.__kmp.sweater(x), { ts }), runs[beds])); } });
  q.sort((a, b) => b.cost - a.cost); let done = 0; const total = q.length;
  await Promise.all(Array.from({ length: Math.min(JOBS, total) }, async () => { const b = await launch('soft'), { page, errs: e } = await openPage(b, S.url); while (q.length) { const j = q.shift(), t0 = Date.now(); try { await j.go(page); } catch (x) { failed.push(j.name + ': ' + String(x.message || x).split('\n')[0]); } done++; if (!quiet) console.log(`  [drawing ${done}/${total}] ${j.name} (${((Date.now() - t0) / 1000).toFixed(0)} s)`); } errs.push(...e); await b.close(); }));
  S.close(); return { out, failed, errs };
}

// ------------------------------------------------------------------------------------------------
// 3 · the notation panels
// ------------------------------------------------------------------------------------------------
const panelWanted = name => !only || only.some(o => o === 'notation' || name.toLowerCase().includes(o));
export async function notation({ edits = {}, pick = panelWanted } = {}) {
  const S = await serve(edits), b = await launch('off'), { page, errs } = await openPage(b, S.url, { gl: 'off' }), out = [], failed = [];
  for (const P of PANELS) {
    if (!pick(P.name)) continue;
    try {
      const got = await page.evaluate(a => window.__kmp.panels(a), { pick: P.pick, sel: P.sel }), want = P.want();
      if (got.length !== want.length) { out.push({ part: 'notation', task: P.name, rule: 'passes', what: `${want.length} passes expected, ${got.length} drawn` }); continue; }
      want.forEach((w, i) => { for (const d of comparePass(w, got[i])) out.push({ part: 'notation', task: P.name, rule: d.rule, what: `pass ${i + 1}: ${d.what}` }); });
    } catch (x) { failed.push(P.name + ': ' + String(x.message || x).split('\n')[0]); }
  }
  if (pick('§10 rule cards')) try { const got = await page.evaluate(() => window.__kmp.cards()); for (const k in CARDS) for (const w of compareCard(CARDS[k], got[k])) out.push({ part: 'notation', task: '§10 rule card ' + k, rule: 'card', what: w }); } catch (x) { failed.push('rule cards: ' + String(x.message || x).split('\n')[0]); }
  await b.close(); S.close(); return { out, failed, errs };
}
// want: { kind, dir, F: [counts], B: [counts], yarn: { F: 'K.T', B: '...' }, moves: [[from, to]] }; got: read off the drawing
export function comparePass(w, g) {
  const o = [];
  for (const bed of ['F', 'B']) w[bed].forEach((c, k) => { const d = g[bed][k]; if (!d) o.push({ rule: 'needles', what: `${nameOf(bed, k)} is not drawn` }); else if (d.count !== c) o.push({ rule: 'loops', what: `${nameOf(bed, k)} should hold ${c}, drawn with ${d.count}` }); });
  if (w.kind === 'knit') {
    for (const bed of ['F', 'B']) w.yarn[bed].split('').forEach((a, k) => { const d = g[bed][k] ? g[bed][k].yarn : '.', say = { K: 'knit', T: 'tuck on', '.': 'pass' }; if (d !== a) o.push({ rule: 'yarn', what: `the yarn should ${say[a]} ${nameOf(bed, k)}; it is drawn to ${say[d]} it` }); });
    if (g.dir && w.dir && g.dir !== w.dir) o.push({ rule: 'direction', what: `the pass should run ${w.dir > 0 ? 'left to right' : 'right to left'}` });
  } else {
    const a = w.moves.map(m => m.join('→')).sort().join(', '), b = g.moves.map(m => m.join('→')).sort().join(', ');
    if (a !== b) o.push({ rule: 'moves', what: `the loops should go ${a || 'nowhere'}; the arrows say ${b || 'nothing'}` });
    if ((w.rack || 0) !== g.rack) o.push({ rule: 'racking', what: `the back bed should stand racked ${w.rack || 0}, drawn at ${g.rack}` });
  }
  return o;
}
// a rule card: its little pictures, each { low: [loops on each lower needle], up: [...], go: [from bed, needle, needle] }
export function compareCard(w, g) { const t = q => `below ${q.low.map(l => l.join('+') || '·').join(' ')} / above ${q.up.map(l => l.join('+') || '·').join(' ')} / the arrow ${q.go ? `${q.go[0]} ${q.go[1]} → ${q.go[2]}` : 'none'} / racked ${q.rack}`; if (!g || g.length !== w.length) return [`${w.length} pictures expected, ${g ? g.length : 0} drawn`]; return w.flatMap((q, i) => [...(t(q) === t(g[i]) ? [] : [`picture ${i + 1} should be ${t(q)}; drawn ${t(g[i])}`]), ...(g[i].apart > 0.1 ? [`picture ${i + 1}: the arrow joins needles that stand ${g[i].apart.toFixed(2)} of a needle apart`] : [])]); }

// ------------------------------------------------------------------------------------------------
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const t0 = Date.now(), M = model(); let R = [];
  if (arg.print) { for (const p of PROGRAMS.filter(p => p.player === arg.print || p.name === arg.print)) console.log(`\n${p.name}\n${print(p.steps)}`); process.exit(0); }
  if (arg['negative-control']) { const m = await import('./lib/km-negative.mjs'); process.exitCode = await m.logic({ fromSolid, fromMap, readBack, readLetters, comparePass, compareCard, readRing, readWarp, readCompound, readSweater, drawing, notation, model }); }
  else {
    const W = await sweater(path.join(REPO, 'knitting-machines-sweater.js')); R.push(...M, ...W.out);
    const [D, P] = await Promise.all([drawing(W.runs), notation()]); R.push(...D.out, ...P.out);
    const failed = [...D.failed, ...P.failed], errs = [...new Set([...D.errs, ...P.errs])], names = [...new Set(R.map(r => r.part + ' · ' + r.task))]; console.log('');
    for (const n of names) { const l = R.filter(r => r.part + ' · ' + r.task === n), by = {}; l.forEach(r => { by[r.rule] = (by[r.rule] || 0) + 1; }); console.log(`${n}: ${l.length}  (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', ')})`); }
    console.log(''); const list = +(arg.list || 60), shown = {}; let all = 0;
    for (const r of R) { const k = r.part + r.task + r.view + r.rule; shown[k] = (shown[k] || 0) + 1; if (shown[k] > 4) continue; if (++all > list) break; console.log(`  ${r.part} | ${r.task}${r.view ? ' | ' + r.view : ''} | ${r.rule}${r.t ? ` | t ${(+r.t).toFixed(2)}` : ''} | ${r.what}`); }
    if (failed.length) console.log('NOT MEASURED:\n  ' + failed.join('\n  ')); if (errs.length) console.log('page errors:\n  ' + errs.slice(0, 6).join('\n  '));
    const bad = R.length + failed.length + errs.length; if (arg.json) fs.writeFileSync(String(arg.json), JSON.stringify(R));
    console.log(`\n${bad ? bad + ' VIOLATIONS' : 'NO VIOLATIONS'}: ${PROGRAMS.length} programs, Animation 5, the sweater on 4 and on 2 beds, the warp panel, the compound needle, ${PANELS.length} notation panels and ${Object.keys(CARDS).length} rule cards (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    process.exitCode = bad ? 1 : 0;
  }
}
