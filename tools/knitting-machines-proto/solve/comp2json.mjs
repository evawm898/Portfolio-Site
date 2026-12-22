import fs from 'node:fs'; import { compose } from './verify.mjs'; import { P } from './rig.mjs';
const xs = process.argv[4].split(',').map(Number), back = process.argv[5] === 'back';
fs.writeFileSync(process.argv[3], JSON.stringify(xs.map(x => { const { needles, course } = compose(x * P); if (back) for (let k = 0; k < 7; k++) needles.push({ x: k * P + 1.27, u: -1.5, th: 0.41, bed: 'B' }); return { X: +(x).toFixed(2), eye: [x * P, 6.4, -2.6], needles, yarns: course.map((c, i) => ({ id: i ? 'c' + i : 'new', p: c.q.flat() })) }; })));
