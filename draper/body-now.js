/* draper/body-now.js — the one body in hand. The body tab draws style lines on it, the block is laid on it, and the drape hangs
   the garment on it (draper/drape.js, garmentBody): all three ask here, so a preview is never made on another body.

   It is the scan picked on the body tab once its units and its up axis are said; otherwise the body from the block's own
   measurements (draper/body.js, fromMeasurements); otherwise the PLACEHOLDER. Nothing is stored: a scan stays in this page's
   memory until the page is closed, and no part of it is written anywhere. No DOM. */
import * as B from './body.js';
import { DraperError } from './model.js';

/* the scan picked on the body tab: { mesh, name } and what was said about it */
export const picked = { scan: null, units: '', up: '', turned: false, levels: {} };
let memo = { key: '', body: null, said: '', values: null };

/* The measurements the block was drafted from, or the PLACEHOLDER ones. */
export function measurementsOf(block) { const m = (block && block.measurements) || {}; return ['bust', 'waist'].every((k) => Number(m[k]) > 0) ? { units: 'cm', values: m, source: 'the block' } : B.PLACEHOLDER; }
export const keyOf = (block) => (picked.scan ? JSON.stringify(['scan', picked.scan.name, picked.scan.mesh.index.length, picked.units, picked.up, picked.turned, picked.levels]) : JSON.stringify(measurementsOf(block)));
/* { body, key, said, values, fresh }: `said` is why the body is not the one asked for, if it is not; `fresh` is true the first
   time this body is handed out. */
export function bodyNow(block) {
  const key = keyOf(block); if (key === memo.key && memo.body) return { ...memo, fresh: false };
  const ms = measurementsOf(block); let body, said = '';
  try {
    if (picked.scan && picked.units && picked.up) body = B.fromScan(picked.scan.mesh, { units: picked.units, up: picked.up, turned: picked.turned, levels: picked.levels });
    else { body = B.fromMeasurements(ms); if (picked.scan) said = 'Say the units of the scan and which way is up; until then the body from the measurements is shown.'; }
  } catch (e) { if (!(e instanceof DraperError)) throw e; said = `! ${e.message}`; body = B.fromMeasurements(B.PLACEHOLDER); }
  memo = { key, body, said, values: ms.values }; return { ...memo, fresh: true };
}
export const forget = () => { memo = { key: '', body: null, said: '', values: null }; };
/* a short name for a body's key, for the page to show that two tabs hold the same body */
export const stamp = (key) => { let h = 5381; for (let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) >>> 0; return `${key.length}-${h.toString(36)}`; };
