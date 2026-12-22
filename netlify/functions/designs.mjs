// Shared "Flower designs" gallery — the NETLIFY adapter.
//
// Every rule (validation, rate limit, owner tokens, the storage layout) lives in
// api-lib/designs-core.mjs, shared with the Cloudflare Pages Function
// (functions/api/designs.js). This file only supplies what is Netlify's own: the
// Blobs store and the client-IP header.
//
// Since the move to Cloudflare Pages (docs/cloudflare-move.md) this function serves
// DEPLOY PREVIEWS (and production, until the domain switches). The page now calls
// /api/designs; netlify.toml rewrites that path to this function, so the same client
// code runs on both hosts. /.netlify/functions/designs still answers directly.
//
// Deploy-context isolation + a clean launch store.
//
// `CONTEXT` is Netlify's deploy-context env var (production | deploy-preview |
// branch-deploy | dev), available to Functions at runtime. Deploy previews and
// branch deploys use a SEPARATE store, so testing on a PR preview never touches
// the public gallery. We only switch to the preview store for an EXPLICIT
// non-production context — an unknown/missing CONTEXT falls back to the production
// store, so production can never silently read/write the empty preview store (a
// preview leaking to prod would be far less harmful than that).
//
// The PRODUCTION store is `flower-gallery` — a FRESH namespace. The pre-launch
// test-saves made on earlier deploy previews landed in the old, now-unused
// `flower-designs` store; starting production from `flower-gallery` means the
// public gallery launched empty/clean without needing to delete those records.
import { getStore } from '@netlify/blobs';
import { handleDesigns } from '../../api-lib/designs-core.mjs';

const DEPLOY_CONTEXT = process.env.CONTEXT || '';
const IS_PREVIEW_CONTEXT = DEPLOY_CONTEXT === 'deploy-preview' || DEPLOY_CONTEXT === 'branch-deploy' || DEPLOY_CONTEXT === 'dev';
const STORE_NAME = IS_PREVIEW_CONTEXT ? 'flower-gallery-preview' : 'flower-gallery';

function clientIp(req) {
  return (
    req.headers.get('x-nf-client-connection-ip') ||
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown'
  );
}

export default async (req) => {
  const blobs = getStore({ name: STORE_NAME, consistency: 'strong' });
  const store = {
    getJSON: (key) => blobs.get(key, { type: 'json' }),
    setJSON: (key, value) => blobs.setJSON(key, value),   // Blobs has no expiry; the TTL hint is ignored
    delete: (key) => blobs.delete(key),
  };
  return handleDesigns(req, { store, clientId: clientIp(req) });
};
