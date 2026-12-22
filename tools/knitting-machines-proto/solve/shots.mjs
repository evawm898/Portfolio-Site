// node shots.mjs file.json out.png frames=1,5,9 az=180 el=20 dist=60 cols=4
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
const Y = path.dirname(new URL(import.meta.url).pathname), REPO = '/home/user/Portfolio-Site'; const { chromium } = createRequire(REPO + '/tools/x.mjs')('playwright'); const { findChromium } = await import(REPO + '/tools/chromium-harness.mjs');
const [file, out, ...rest] = process.argv.slice(2), o = Object.fromEntries(rest.map(s => { const [k, v] = s.split('='); return [k, v]; }));
const F = JSON.parse(fs.readFileSync(file)); let pick = o.frames ? o.frames.split(",").map(v => Math.min(F.length - 1, +v)) : Array.from({ length: +(o.count || 12) }, (_, i) => Math.round(i * (F.length - 1) / (+(o.count || 12) - 1)));
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], p = u.startsWith('/y/') ? path.join(Y, u.slice(3)) : path.join(REPO, u); if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': /js$/.test(p) ? 'text/javascript' : 'text/html' }); fs.createReadStream(p).pipe(r); }); await new Promise(k => srv.listen(0, k));
const b = await chromium.launch({ executablePath: findChromium(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage(); pg.on('pageerror', e => console.log('ERR', e.message)); await pg.goto(`http://localhost:${srv.address().port}/y/view.html`); await pg.waitForFunction(() => window.ready);
const num = k => o[k] == null ? undefined : +o[k]; const tiles = []; const views = (o.views || '').split(';').filter(Boolean).map(v => v.split(',').map(Number));
for (const i of pick) for (const v of views.length ? views : [[num('az'), num('el')]]) { const u = await pg.evaluate(([f, q]) => window.draw(f, q), [F[i], { az: v[0], el: v[1], dist: v[2] || num('dist'), fov: num('fov'), at: o.at ? o.at.split(',').map(Number) : undefined, w: num('w'), h: num('h'), nobed: !!o.nobed, beds: o.beds ? o.beds.split('') : undefined }]); const p = `${out}.${tiles.length}.png`; fs.writeFileSync(p, Buffer.from(u.split(',')[1], 'base64')); tiles.push([p, `#${i} X=${F[i].X}`]); }
await b.close(); srv.close();
execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
T=[a.split('|') for a in sys.argv[3:]]; c=int(sys.argv[2]); I=[Image.open(p) for p,_ in T]; w,h=I[0].size; R=(len(I)+c-1)//c; S=Image.new('RGB',(c*w,R*h))
for i,(im,(p,t)) in enumerate(zip(I,T)):
    S.paste(im,((i%c)*w,(i//c)*h)); ImageDraw.Draw(S).text(((i%c)*w+6,(i//c)*h+6),t,fill=(255,255,255))
S.save(sys.argv[1])
`, out, o.cols || '4', ...tiles.map(t => t.join('|'))]); for (const [p] of tiles) fs.unlinkSync(p);
