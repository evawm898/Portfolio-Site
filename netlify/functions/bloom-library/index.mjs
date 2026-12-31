// The Bloom design library on Netlify: Netlify Blobs under the rules in core.mjs. Nothing is decided here.
//
// BLOOM_LIBRARY_PASSPHRASE is set by Eva in Netlify (Site configuration > Environment variables, scope Functions, every
// deploy context). It is never in this repository, and there is no default: without it the library says it is not set up.
//
// A DEPLOY PREVIEW HAS ITS OWN LIBRARY. Only the production deploy opens the real store, so trying a pull request can
// never touch her designs. An unknown context counts as not production.
import { getStore } from '@netlify/blobs';
import { handleWithCors } from './core.mjs';

export function blobStore(blobs) {
  return {
    /* A read without a tag (Netlify's local server gives none) takes it from the listing: the tag FIRST, then the value,
       so a write in between fails its condition instead of passing it. */
    async get(key) {
      let r = await blobs.getWithMetadata(key, { type: 'json' }), etag = r && r.etag;
      if (r && !etag) {
        const { blobs: list } = await blobs.list({ prefix: key });
        etag = (list.find((b) => b.key === key) || {}).etag;
        r = await blobs.getWithMetadata(key, { type: 'json' });
      }
      return r ? { value: r.data, etag } : null;
    },
    /* a condition that was asked for and cannot be stated is a refusal, never a plain write */
    async set(key, value, when = {}) {
      if ('ifMatch' in when && !when.ifMatch) throw new Error(`no tag to write ${key} against`);
      const r = await blobs.setJSON(key, value, when.ifMatch ? { onlyIfMatch: when.ifMatch } : when.ifNew ? { onlyIfNew: true } : {});
      return !r || r.modified !== false;
    },
    async remove(key) { await blobs.delete(key); },
    async keys(prefix) { const { blobs: list } = await blobs.list({ prefix }); return list.map((b) => b.key); },
  };
}

export default async (req, context) => {
  const where = context?.deploy?.context || process.env.CONTEXT || 'unknown';
  const blobs = getStore({ name: where === 'production' ? 'bloom-library' : 'bloom-library-preview', consistency: 'strong' });
  return handleWithCors(req, {
    store: blobStore(blobs),
    passphrase: process.env.BLOOM_LIBRARY_PASSPHRASE,
    address: context?.ip || req.headers.get('x-nf-client-connection-ip') || 'unknown',
  });
};

export const config = { path: ['/api/library', '/api/library/*'] };
