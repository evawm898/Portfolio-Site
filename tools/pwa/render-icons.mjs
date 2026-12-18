// Rasterise the SVGs make-icons.py wrote to opaque PNGs at their exact pixel size (device scale 1).
import { createRequire } from 'module';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const jobs = JSON.parse(fs.readFileSync(path.join(here, '.build.json'), 'utf8'));
const browser = await chromium.launch();
for (const j of jobs) {
  const page = await browser.newPage({ viewport: { width: j.size, height: j.size }, deviceScaleFactor: 1 });
  await page.setContent(`<style>html,body{margin:0;background:#060707}svg{display:block}</style>` + fs.readFileSync(j.svg, 'utf8'));
  await page.screenshot({ path: j.png, omitBackground: false });
  await page.close();
}
await browser.close();
