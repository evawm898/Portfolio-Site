/* draper/xml.js — just enough XML to read a pattern file, the same in Safari and in Node. No DTDs, no namespaces. */
const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => { if (e[0] !== '#') return e in ENT ? ENT[e] : m; const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : m; });
export const escapeXml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* Returns the root: { name, attrs, children, text }. Throws on anything that is not well formed. */
export function parseXml(src) {
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/\s*([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  const top = { name: '', attrs: {}, children: [], text: '' }, stack = [top]; let last = 0, m;
  const text = (t) => { if (t.includes('<')) throw new Error(`The file is damaged near "${t.trim().slice(0, 40)}".`); stack[stack.length - 1].text += decode(t); };
  while ((m = re.exec(src))) {
    text(src.slice(last, m.index)); last = re.lastIndex;
    if (m[1] !== undefined) stack[stack.length - 1].text += m[1];
    else if (m[2]) { const e = stack.pop(); if (!stack.length || e.name !== m[2]) throw new Error(`The file is damaged: </${m[2]}> does not close <${e.name}>.`); } else if (m[3]) {
      const el = { name: m[3], attrs: {}, children: [], text: '' };
      for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) el.attrs[a[1]] = decode(a[2] ?? a[3]);
      stack[stack.length - 1].children.push(el); if (!m[5]) stack.push(el);
    }
  }
  text(src.slice(last));
  if (stack.length !== 1 || top.children.length !== 1) throw new Error('The file is not complete XML.');
  return top.children[0];
}
export const kids = (el, ...names) => (el ? el.children.filter((c) => names.includes(c.name)) : []);
export const kid = (el, ...names) => kids(el, ...names)[0] || null;
export const kidText = (el, name) => { const k = kid(el, name); return k ? k.text.trim() : ''; };
