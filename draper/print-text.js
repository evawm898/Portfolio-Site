/* draper/print-text.js — a text as a PDF: the sewing instructions on letter or A4, in the standard Helvetica, wrapped, with
   page numbers and 1.5 cm margins. Written directly, as draper/print.js writes the pattern sheets; no library. Pure. */
import { PAPER, PT } from './print.js';

export const MARGIN = 1.5, SIZE = 10, LEAD = 13.5;
const n3 = (x) => { const s = (Math.round(x * 1000) / 1000).toFixed(3).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
/* Text in Helvetica's own encoding; anything outside it prints as "?". */
const winAnsi = (s) => [...String(s)].map((c) => { const k = c.codePointAt(0); return k >= 32 && k <= 126 ? c : k >= 0xa1 && k <= 0xff ? String.fromCharCode(k) : ({ '\u2013': '\x96', '\u2014': '\x97', '\u2018': '\x91', '\u2019': '\x92', '\u201c': '\x93', '\u201d': '\x94', '\u2022': '\x95', '\u2212': '-', '\u2264': '<=', '\u2265': '>=' })[c] || (c === '\u00a0' ? ' ' : '?'); }).join('');
const esc = (s) => winAnsi(s).replace(/[\\()]/g, (c) => `\\${c}`);
/* Helvetica's widths, in thousandths of the size, near enough to wrap by: a line is never set wider than this says. */
const W = (c) => (/[ijl.,:;'|!]/.test(c) ? 278 : /[ftI ()[\]/\\-]/.test(c) ? 333 : /[mMW%@]/.test(c) ? 889 : /[wA-HJ-LN-VX-Z]/.test(c) ? 722 : 556);
export const textWidth = (s, size = SIZE) => ([...s].reduce((a, c) => a + W(c), 0) * size) / 1000;

/* The lines of the page: each line of the text wrapped to `width` points; a wrapped line keeps its own indent. */
export function wrap(text, width, size = SIZE) {
  const out = [];
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const indent = /^ */.exec(raw)[0], hang = /^(\s*(?:\d+\.|-)\s+)/.exec(raw), pad = hang ? ' '.repeat(hang[1].length) : indent;
    let line = ''; const words = raw.trim().split(/\s+/).filter(Boolean); if (!words.length) { out.push(''); continue; }
    let lead = indent;
    for (const w of words) { const t = line === '' ? w : `${line} ${w}`; if (line !== '' && textWidth(lead + t, size) > width) { out.push(lead + line); lead = pad; line = w; } else line = t; }
    out.push(lead + line);
  }
  return out;
}

/* { bytes, pages, lines }. opts: { paper: 'a4' | 'letter', title } */
export function instructionsPdf(text, opts = {}) {
  const paper = PAPER[opts.paper || 'a4'] || PAPER.a4, PW = paper.w * PT, PH = paper.h * PT, m = MARGIN * PT, lines = wrap(text, PW - 2 * m), per = Math.max(1, Math.floor((PH - 2 * m - LEAD) / LEAD));
  const title = opts.title || lines.find((l) => l.trim()) || 'Instructions', count = Math.max(1, Math.ceil(lines.length / per)), objs = [], add = (s) => { objs.push(s); return objs.length; };
  add(''); add(''); const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'), kids = [];
  for (let p = 0; p < count; p++) {
    const c = ['BT', `${n3(LEAD)} TL`, `${n3(m)} ${n3(PH - m - SIZE)} Td`];
    for (const l of lines.slice(p * per, (p + 1) * per)) { const head = /^(\d+\. |[A-Z][A-Z ]+$)/.test(l) || (p === 0 && l === lines[0]); c.push(`/${head ? 'F2' : 'F1'} ${SIZE} Tf (${esc(l)}) Tj T*`); }
    const foot = `${title.trim()}   page ${p + 1} of ${count}`; c.push('ET', `BT /F1 8 Tf 0.35 g ${n3(PW - m - textWidth(foot, 8))} ${n3(m * 0.55)} Td (${esc(foot)}) Tj ET`);
    const body = c.join('\n'), stream = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n3(PW)} ${n3(PH)}] /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> /Contents ${stream} 0 R >>`));
  }
  objs[0] = '<< /Type /Catalog /Pages 2 0 R >>'; objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const info = add(`<< /Title (${esc(title.trim())}) /Producer (draper) >>`);
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const at = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return { bytes, pages: count, lines, perPage: per };
}
