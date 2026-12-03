#!/usr/bin/env node
// shoot.mjs — screenshots of Field Notes No. 11, "Pick by Pick" (/narrow-webbing.html).
//   NODE_PATH=/opt/node22/lib/node_modules node tools/narrow-webbing-proto/shoot.mjs <dir>
// Each hero animation (Animation 1, and Animation 2 in mode 1) at three scrubber positions — the start of
// a cycle, beat-up and shed change — set through the page's own stage buttons, so each shot is a state a
// visitor can reach. Then every other figure once, and the page at 390 px. Nothing here is committed.
import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
import { serve, REPO } from './serve.mjs';
const { chromium } = createRequire(REPO + '/tools/x.mjs')('playwright');
const { findChromium } = await import(REPO + '/tools/chromium-harness.mjs');
const dir = process.argv[2]; if (!dir) { console.error('usage: shoot.mjs <dir>'); process.exit(2); }
fs.mkdirSync(dir, { recursive: true });
const { server, base } = serve();
const b = await chromium.launch({ executablePath: findChromium() });
const shot = async (page, sel, name) => { await page.$eval(sel, e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(250); await (await page.$(sel)).screenshot({ path: path.join(dir, name) }); console.log(name); };
{
  const page = await b.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(`${base}/narrow-webbing.html`); await page.waitForTimeout(500);
  for (const key of ['cycle', 'double']) {
    const sel = `[data-nw="${key}"]`;
    await page.$eval(sel, e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400);
    // move into cycle 3 so the cloth below the fell has picks woven during the run
    await page.$eval(`${sel} [data-nw-scrub]`, e => { e.value = '340'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    for (const [n, label] of [[1, 'start'], [5, 'beat-up'], [6, 'shed-change']]) {
      await page.click(`${sel} [data-nw-stage="${n}"]`);
      await shot(page, sel, `anim-${key === 'cycle' ? 1 : 2}-${label}.png`);
    }
  }
  for (const [k, name] of [['anatomy', 'diagram-a'], ['machine', 'diagram-b'], ['edges', 'diagram-c'], ['systems', 'edge-systems'], ['variants', 'variants'], ['tension', 'anim-3'], ['vs', 'diagram-d'], ['examples', 'examples'], ['calc', 'calc']]) await shot(page, `[data-nw="${k}"]`, `${name}.png`);
  await shot(page, '.nw-minis', 'single-weft-minis.png');
  await page.click('[data-nw-mode="3"]'); await shot(page, '[data-nw="double"]', 'anim-2-mode-3-todo.png');
  await page.close();
}
{
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(`${base}/narrow-webbing.html`); await page.waitForTimeout(500);
  for (const k of ['anatomy', 'cycle', 'double']) await shot(page, `[data-nw="${k}"]`, `phone-${k}.png`);
  await page.close();
}
await b.close(); server.close();
