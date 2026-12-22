// Shared "Flower designs" gallery — the CLOUDFLARE PAGES adapter, served at /api/designs.
//
// Every rule (validation, rate limit, owner tokens, the storage layout) lives in
// api-lib/designs-core.mjs, shared with the Netlify function. This file only supplies
// what is Cloudflare's own: the Workers KV namespace and the client-IP header.
//
// Setup (docs/cloudflare-move.md): bind a KV namespace to this project under the
// variable name FLOWER_DESIGNS (Settings > Bindings), then redeploy.
//
// KV is eventually consistent: a save is visible at once where it was made and may take
// up to a minute elsewhere, and two saves at the same instant can overwrite each other's
// index entry (KV has no compare-and-set). Both are acceptable for a small hobby gallery
// and are the price of the free plan; the 500-design cap and the per-client rate limit
// keep the exposure small.
import { handleDesigns, json } from '../../api-lib/designs-core.mjs';

// The IP is hashed before it is used as a key: the rate-limit record needs to tell clients
// apart, not to remember who they were.
async function clientId(req) {
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(digest).slice(0, 16), (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function onRequest({ request, env }) {
  const kv = env.FLOWER_DESIGNS;
  if (!kv) return json(503, { error: 'The gallery storage is not connected yet.' });
  const store = {
    getJSON: (key) => kv.get(key, { type: 'json' }),
    // KV's smallest expiry is 60 s; the core never asks for less.
    setJSON: (key, value, opts) => kv.put(key, JSON.stringify(value), opts && opts.ttlSeconds ? { expirationTtl: opts.ttlSeconds } : undefined),
    delete: (key) => kv.delete(key),
  };
  return handleDesigns(request, { store, clientId: await clientId(request) });
}
