#!/usr/bin/env node
/* bloom-library-dev.mjs — the site with its design library, on this machine: the repo's files plus the real function
   (netlify/functions/bloom-library/index.mjs) over Netlify's own local Blobs server. Nothing leaves the machine.

     BLOOM_LIBRARY_PASSPHRASE="a trial phrase" node tools/bloom-library-dev.mjs [--port 8899] [--store <dir>]

   Needs `npm install` (the function's dependency, @netlify/blobs). `netlify dev` does the same with more in the way;
   tools/verify-bloom-library.mjs imports startLibrarySite, so the gate drives exactly this. */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };

/* fn: the function's folder (a mutated copy in the gate). serve(p) may return replacement text for a file. */
export async function startLibrarySite({ port = 0, passphrase, store = null, fn = path.join(ROOT, 'netlify/functions/bloom-library'), serve = null, context = 'dev' } = {}) {
  const { BlobsServer } = await import('@netlify/blobs/server');
  const dir = store || fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-library-'));
  const blobs = new BlobsServer({ directory: dir, token: 'local' });
  const at = await blobs.start();
  const edgeURL = `http://localhost:${at.port}`;
  const blobsContext = Buffer.from(JSON.stringify({ edgeURL, uncachedEdgeURL: edgeURL, siteID: 'local-site', token: 'local', primaryRegion: 'us-east-2' })).toString('base64');
  const { default: handler } = await import(pathToFileURL(path.join(fn, 'index.mjs')).href);
  const site = { passphrase };
  const server = http.createServer(async (req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/api/library' || p.startsWith('/api/library/')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      process.env.NETLIFY_BLOBS_CONTEXT = blobsContext;    // per request, so two sites can run in one process
      if (site.passphrase === undefined) delete process.env.BLOOM_LIBRARY_PASSPHRASE; else process.env.BLOOM_LIBRARY_PASSPHRASE = site.passphrase;
      const r = new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
      const out = await handler(r, { ip: req.headers['x-test-ip'] || req.socket.remoteAddress, deploy: { context } });
      res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
    let file = p.endsWith('/') ? p + 'index.html' : p;
    if (!path.extname(file) && fs.existsSync(path.join(ROOT, file + '.html'))) file += '.html';
    const own = serve && serve(file);
    fs.readFile(path.join(ROOT, file), (err, data) => {
      if (err && own == null) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(own ?? data);
    });
  });
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  return { dir, blobsContext, port: server.address().port, async stop() { server.closeAllConnections?.(); server.close(); await blobs.stop(); if (!store) fs.rmSync(dir, { recursive: true, force: true }); } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const s = await startLibrarySite({ port: Number(arg('--port', 8899)), store: arg('--store', null), passphrase: process.env.BLOOM_LIBRARY_PASSPHRASE });
  console.log(`http://127.0.0.1:${s.port}/bloom   library: ${process.env.BLOOM_LIBRARY_PASSPHRASE ? 'set up' : 'NOT set up (BLOOM_LIBRARY_PASSPHRASE is missing)'}   store: ${s.dir}`);
}
