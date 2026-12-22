import fs from 'node:fs'; import { readClip } from '../../../knitting-machines-yarn.js'; import { Plain, Row } from './window.mjs';
const clip = readClip(JSON.parse(fs.readFileSync(process.argv[2]))), pl = new Plain(clip);
const r = new Row({ plain: pl, n: 7, free: [2, 4], passes: [{ dir: 1 }, { dir: -1 }] });
console.log('ends', r.T, r.end); let worst = 0; for (let t = 0.02; t < r.end; t += 0.02) for (let c = -2; c <= 2; c++) for (let k = 0; k < 7; k++) { const a = r.at(c, k, t - 0.02), b = r.at(c, k, t); if (!a || !b) continue; let m = 0; for (let i = 0; i < a.length; i += 3) m = Math.max(m, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2])); if (m > worst) { worst = m; console.log('t', t.toFixed(2), 'c', c, 'k', k, 'step', m.toFixed(3)); } }
