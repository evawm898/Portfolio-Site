// stretches of yarn at many moments -> a track: only the moments a cubic needs to come back within tol
import { at, writeTrack, readTrack } from '../../../knitting-machines-yarn.js';
export function thin(s, frames, tol) {            // s: the moments (ascending); frames: Float64Array(w) each
  const n = frames.length, w = frames[0].length; if (n === 1) return [0];
  const same = frames.every(f => f.every((v, i) => Math.abs(v - frames[0][i]) < tol / 2)); if (same) return [0];
  let K = [0, n - 1];
  for (;;) {
    const tr = { k: K.map(j => s[j]), v: Float64Array.from(K.flatMap(j => Array.from(frames[j]))), w }, o = new Float64Array(w), worst = new Map(); let g = 0;
    for (let j = 0; j < n; j++) {
      while (g < K.length - 2 && K[g + 1] <= j) g++; at(tr, s[j], o); let e = 0;
      for (let i = 0; i < w; i += 3) e = Math.max(e, w === 1 ? Math.abs(o[0] - frames[j][0]) : Math.hypot(o[i] - frames[j][i], o[i + 1] - frames[j][i + 1], o[i + 2] - frames[j][i + 2]));
      if (e > tol) { const q = worst.get(g); if (!q || q[0] < e) worst.set(g, [e, j]); }
    }
    const add = [...worst.values()].map(q => q[1]).filter(j => !K.includes(j)); if (!add.length) return K;
    K = [...K, ...add].sort((a, b) => a - b);
  }
}
export function track(s, frames, tol = 0.02, Q) { const K = thin(s, frames, tol); return writeTrack(K.map(j => s[j]), K.flatMap(j => Array.from(frames[j])), frames[0].length / 3, Q); }
export function curve(s, v, tol) { const K = thin(s, v.map(x => [x]), tol); return { k: K.map(j => +s[j].toFixed(4)), v: K.map(j => +v[j].toFixed(4)) }; }
export { readTrack };
