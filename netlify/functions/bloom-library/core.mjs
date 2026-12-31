// The Bloom design library: every rule, no host. The Netlify adapter (index.mjs) hands in the store, the passphrase
// and the caller's address; tools/verify-bloom-library.mjs hands in its own. See docs/bloom-library.md.
//
// ONE BLOB PER DESIGN (`design/<id>`): name, times, the thumbnail and the design file as TEXT, exactly as the page
// wrote it. One blob is one atomic write, so an entry can never have a new name over an old design. The text is never
// parsed and re-written: what comes back is what was sent, byte for byte.
//
// THE PASSPHRASE is the one secret, and it lives in the host's environment. A right one buys a signed token that
// expires; the token's key is derived from the passphrase with scrypt, so changing the passphrase signs every device out.
import crypto from 'node:crypto';

export const ENTRY_MAX_BYTES = 256 * 1024;            // the design file, the largest part of an entry (a plain one is about 10 KB)
export const THUMB_MAX_CHARS = 24 * 1024;             // the thumbnail, as a data URL
export const MAX_ENTRIES = 200;                       // trash included; keeps the list under the host's 6 MB response limit
export const NAME_MAX = 80;
export const TRASH_DAYS = 30;
export const TOKEN_DAYS = 180;
export const TRIES_MAX = 8;                           // passphrase tries per address, right or wrong, until one is right
export const TRIES_WINDOW_MS = 15 * 60 * 1000;
export const TRIES_MAX_ALL = 100;                     // and over every address together, per hour
export const TRIES_ALL_WINDOW_MS = 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const BODY_MAX_BYTES = 1024 * 1024;
const ID_RE = /^[a-z0-9]{16,40}$/;
const THUMB_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const ORIGINS = ['https://eva-maskalenko.com', 'https://www.eva-maskalenko.com'];

export const limits = { entryMaxBytes: ENTRY_MAX_BYTES, maxEntries: MAX_ENTRIES, nameMax: NAME_MAX, trashDays: TRASH_DAYS, tokenDays: TOKEN_DAYS, thumbMaxChars: THUMB_MAX_CHARS };

/* ---------- the passphrase and the token ---------- */
const clean = (s) => (typeof s === 'string' ? s.normalize('NFKC').trim() : '');
export function samePassphrase(given, wanted) {
  const a = clean(given).slice(0, 1024), b = clean(wanted);
  if (!b) return false;
  const k = crypto.randomBytes(32);                   // both hashed to one length, so the comparison leaks neither
  const h = (s) => crypto.createHmac('sha256', k).update(s).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}
let keyFor = null, key = null;                        // scrypt is slow on purpose; once per instance and passphrase
function tokenKey(passphrase) {
  const p = clean(passphrase);
  if (keyFor !== p) { key = crypto.scryptSync(p, 'bloom-library token v1', 32); keyFor = p; }
  return key;
}
const sign = (body, passphrase) => crypto.createHmac('sha256', tokenKey(passphrase)).update(body).digest('base64url');
export function makeToken(passphrase, now) {
  const exp = now + TOKEN_DAYS * DAY;
  const body = Buffer.from(JSON.stringify({ v: 1, exp, n: crypto.randomBytes(8).toString('hex') })).toString('base64url');
  return { token: `${body}.${sign(body, passphrase)}`, expires: exp };
}
export function tokenOk(token, passphrase, now) {
  if (typeof token !== 'string' || token.length > 512) return false;
  const [body, mac, more] = token.split('.');
  if (!body || !mac || more !== undefined) return false;
  const want = Buffer.from(sign(body, passphrase)), got = Buffer.from(mac);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return false;
  try { const t = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); return t.v === 1 && Number.isFinite(t.exp) && t.exp > now; } catch { return false; }
}

/* ---------- answers ---------- */
function answer(status, body, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
}
const refuse = (status, code, error, more = {}, headers = {}) => answer(status, { code, error, ...more }, headers);

/* ---------- entries ---------- */
export function cleanName(raw) {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return [...raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('');
}
const head = (r) => ({ id: r.id, name: r.name, created: r.created, updated: r.updated, rev: r.rev, schema: r.schema, bytes: r.bytes, thumb: r.thumb, trashedAt: r.trashedAt ?? null });
/* the design file must BE one: its own format line and a whole version number. Which versions can be opened is the page's to say. */
function checkDesign(text) {
  if (typeof text !== 'string' || !text) return { bad: refuse(400, 'design', 'There is no design in this save.') };
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes > ENTRY_MAX_BYTES) return { bad: refuse(413, 'too-big', `This design is ${Math.ceil(bytes / 1024)} KB. The library holds designs up to ${ENTRY_MAX_BYTES / 1024} KB.`, { limits }) };
  let doc = null;
  try { doc = JSON.parse(text); } catch { /* said below */ }
  if (!doc || doc.format !== 'bloom-design' || !Number.isInteger(doc.version) || !doc.controls || typeof doc.controls !== 'object') return { bad: refuse(400, 'design', 'This is not a Bloom design file.') };
  return { bytes, schema: doc.version };
}
const checkThumb = (t) => (typeof t === 'string' && t.length <= THUMB_MAX_CHARS && THUMB_RE.test(t) ? t : null);

/* ---------- counting tries ----------
   A try is COUNTED BEFORE the passphrase is looked at, with a compare-and-set, so a burst of parallel guesses cannot
   all read the same count. The right passphrase clears its own address. */
async function takeTry(store, k, max, windowMs, now) {
  for (let i = 0; i < 12; i++) {
    const cur = await store.get(k);
    const old = cur && cur.value && now - cur.value.since < windowMs ? cur.value : { n: 0, since: now };
    if (old.n >= max) return { ok: false, wait: Math.max(1, Math.ceil((old.since + windowMs - now) / 1000)) };
    if (await store.set(k, { n: old.n + 1, since: old.since }, cur ? { ifMatch: cur.etag } : { ifNew: true })) return { ok: true };
  }
  return { ok: false, wait: 5 };                      // too much contention to count: refuse rather than let it through
}
const addressKey = (a) => 'tries/' + crypto.createHash('sha256').update(String(a)).digest('hex').slice(0, 32);

async function pool(items, n, fn) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}

/* store: get(key) -> {value, etag} | null · set(key, value, {ifMatch}|{ifNew}|{}) -> boolean (false: the condition failed)
          remove(key) · keys(prefix) -> [key] */
export async function handle(req, { store, passphrase, address = 'unknown', now = Date.now() }) {
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/library\/?/, '').split('/').filter(Boolean);
  const [id, act] = parts;
  const m = req.method;
  const set = clean(passphrase) !== '';

  if (m === 'GET' && id === 'status' && parts.length === 1) return answer(200, { library: 'bloom', configured: set, limits });
  if (!set) return refuse(503, 'not-configured', 'The library is not set up: BLOOM_LIBRARY_PASSPHRASE is missing on the host.');

  let body = null;
  if (m === 'POST' || m === 'PUT') {
    const text = await req.text();
    if (Buffer.byteLength(text, 'utf8') > BODY_MAX_BYTES) return refuse(413, 'too-big', `This design is over the library's ${ENTRY_MAX_BYTES / 1024} KB limit.`, { limits });
    if (text) { try { body = JSON.parse(text); } catch { return refuse(400, 'json', 'The request is not JSON.'); } }
    if (body === null || typeof body !== 'object' || Array.isArray(body)) body = {};
  }

  if (m === 'POST' && id === 'login' && parts.length === 1) {
    const mine = addressKey(address);
    for (const [k, max, win] of [[mine, TRIES_MAX, TRIES_WINDOW_MS], ['tries/all', TRIES_MAX_ALL, TRIES_ALL_WINDOW_MS]]) {
      const t = await takeTry(store, k, max, win, now);
      if (!t.ok) return refuse(429, 'too-many-tries', `Too many tries. Wait ${t.wait >= 90 ? Math.ceil(t.wait / 60) + ' minutes' : t.wait + ' seconds'} and try again.`, { wait: t.wait }, { 'retry-after': String(t.wait) });
    }
    if (!samePassphrase(body.passphrase, passphrase)) return refuse(401, 'wrong-passphrase', 'That is not the passphrase.');
    await store.remove(mine);
    return answer(200, makeToken(passphrase, now));
  }

  /* ---- everything below needs the token ---- */
  const bearer = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!tokenOk(bearer, passphrase, now)) return refuse(401, 'signed-out', 'This device is signed out of the library.');

  const read = async (i) => store.get('design/' + i);
  const expired = (r) => r.trashedAt && now - r.trashedAt > TRASH_DAYS * DAY;
  const GONE = () => refuse(404, 'gone', 'That design is not in the library.');

  if (m === 'GET' && !id) {
    const keys = await store.keys('design/');
    const all = (await pool(keys, 24, async (k) => { const e = await store.get(k); return e && e.value; })).filter(Boolean);
    for (const r of all.filter(expired)) await store.remove('design/' + r.id);
    const kept = all.filter((r) => !expired(r));
    return answer(200, {
      entries: kept.filter((r) => !r.trashedAt).sort((a, b) => b.updated - a.updated || (a.id < b.id ? -1 : 1)).map(head),
      trash: kept.filter((r) => r.trashedAt).sort((a, b) => b.trashedAt - a.trashedAt).map(head),
      limits, now,
    });
  }

  /* CREATE. The page makes the id, so a save whose answer was lost can be sent again and is the same entry, not a second one. */
  if (m === 'POST' && (!id || (act === 'duplicate' && parts.length === 2))) {
    let from = null;
    if (act === 'duplicate') { const e = ID_RE.test(id) ? await read(id) : null; if (!e || expired(e.value)) return GONE(); from = e.value; }
    const newId = body.id;
    if (typeof newId !== 'string' || !ID_RE.test(newId)) return refuse(400, 'id', 'This save has no id.');
    const name = cleanName(from && !body.name ? `${from.name} copy` : body.name);
    if (!name) return refuse(400, 'name', 'Give the design a name.');
    const design = from ? from.design : body.design;
    const d = checkDesign(design); if (d.bad) return d.bad;
    const rec = { id: newId, name, created: now, updated: now, rev: 1, schema: d.schema, bytes: d.bytes, thumb: from ? from.thumb : checkThumb(body.thumb), trashedAt: null, design };
    const there = await read(newId);
    if (there) return there.value.design === design ? answer(200, { entry: head(there.value) }) : refuse(409, 'changed', 'A different design already has this id.', { entry: head(there.value) });
    if ((await store.keys('design/')).length >= MAX_ENTRIES) return refuse(507, 'full', `The library is full: it holds ${MAX_ENTRIES} designs, the trash included.`, { limits });
    if (!(await store.set('design/' + newId, rec, { ifNew: true }))) return refuse(409, 'changed', 'This design was just saved from somewhere else.');
    return answer(201, { entry: head(rec) });
  }

  if (!id || !ID_RE.test(id) || parts.length > 2) return refuse(404, 'gone', 'There is nothing at this address.');
  const cur = await read(id);
  if (!cur || expired(cur.value)) return GONE();
  const rec = cur.value;
  /* every change is a compare-and-set on what was just read: two devices at once cannot both win in silence */
  const write = async (next, status = 200) => ((await store.set('design/' + id, next, { ifMatch: cur.etag }))
    ? answer(status, { entry: head(next) }) : refuse(409, 'changed', 'This design was just changed from somewhere else.'));

  if (m === 'GET' && !act) return answer(200, { entry: head(rec), design: rec.design });
  if (m === 'PUT' && !act) {
    const next = { ...rec };
    if (body.name !== undefined) { next.name = cleanName(body.name); if (!next.name) return refuse(400, 'name', 'Give the design a name.'); }
    if (body.design !== undefined) {
      const d = checkDesign(body.design); if (d.bad) return d.bad;
      if (body.design === rec.design && !rec.trashedAt) return answer(200, { entry: head(rec) });   // the same save, sent twice
      if (rec.trashedAt) return refuse(409, 'in-trash', 'This design is in the trash. Restore it, or save this one as a copy.', { entry: head(rec) });
      if (body.rev !== rec.rev) return refuse(409, 'changed', 'This design was changed on another device since you opened it.', { entry: head(rec) });
      Object.assign(next, { design: body.design, bytes: d.bytes, schema: d.schema, thumb: checkThumb(body.thumb) || rec.thumb, updated: now, rev: rec.rev + 1 });
    }
    return write(next);
  }
  if (m === 'DELETE' && !act) return rec.trashedAt ? answer(200, { entry: head(rec) }) : write({ ...rec, trashedAt: now });
  if (m === 'POST' && act === 'restore') return write({ ...rec, trashedAt: null });
  return refuse(405, 'method', 'The library does not do that.');
}

/* ---------- the page may be served from another host than this function (docs/bloom-library.md, "Two hosts") ---------- */
export async function handleWithCors(req, ctx) {
  const origin = req.headers.get('origin');
  const cors = ORIGINS.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
  let res;
  try { res = await handle(req, ctx); } catch (e) {
    console.error('bloom-library:', e && e.stack ? e.stack : e);
    res = refuse(500, 'server', 'The library had a problem. Nothing was changed.');
  }
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
}
