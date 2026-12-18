// Contact sheet of every icon at ACTUAL pixel size (device scale 1), plus how a phone will mask the two big ones.
import { createRequire } from 'module';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const b64 = f => 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'icons', f)).toString('base64');
const cell = (f, w, label, style = '') => `<figure><img src="${b64(f)}" width="${w}" height="${w}" style="${style}"><figcaption>${label}</figcaption></figure>`;
const html = `<style>
body{margin:0;padding:28px;background:#232727;color:#e9ecec;font:12px/1.4 "IBM Plex Mono",monospace;width:1100px}
h2{font:500 12px "IBM Plex Mono",monospace;color:#8b9494;margin:26px 0 12px;letter-spacing:.08em;text-transform:uppercase}
.row{display:flex;gap:26px;align-items:flex-end;flex-wrap:wrap}
figure{margin:0}figcaption{margin-top:6px;color:#a7afaf}img{display:block}
.ios{border-radius:22.37%}.circle{border-radius:50%}.sq{border-radius:12%}
</style>
<h2>Actual size (1 px = 1 device px)</h2>
<div class="row">
${cell('apple-touch-icon.png', 180, 'apple-touch-icon.png 180x180')}
${cell('icon-192.png', 192, 'icon-192.png')}
${cell('icon-512.png', 512, 'icon-512.png')}
</div>
<div class="row" style="margin-top:20px">
${cell('icon-maskable-512.png', 512, 'icon-maskable-512.png (as shipped, full bleed)')}
${cell('favicon-32.png', 32, 'favicon-32.png 32x32')}
</div>
<h2>How a phone shows them (simulated masks — iOS rounds the corners itself)</h2>
<div class="row">
${cell('apple-touch-icon.png', 180, 'iOS home screen', 'border-radius:40px')}
${cell('icon-maskable-512.png', 180, 'Android maskable: circle', 'border-radius:50%')}
${cell('icon-maskable-512.png', 180, 'Android maskable: squircle', 'border-radius:30%')}
${cell('icon-maskable-512.png', 180, 'maskable with the 80% safe zone drawn', 'outline:1px dashed #6fb7ae;outline-offset:-18px')}
</div>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1156, height: 900 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.screenshot({ path: path.join(root, 'docs/pwa-icons-preview.png'), fullPage: true });
await browser.close();
