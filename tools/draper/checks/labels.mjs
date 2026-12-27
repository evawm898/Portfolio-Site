/* The words on errors and warnings, and what holds the export (Eva, Dec 26). L1 … */
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ok, load, REPO, SRC }) {
  const R = await load('rules.js'), T = await load('steps.js');
  ok(R.LABEL.error === 'Blocks export' && R.LABEL.warning === 'Check' && R.LABEL.error !== R.LABEL.warning, 'L1 the two fixed words are "Blocks export" and "Check"');
  ok(R.errorCount(0) === '0 errors' && R.errorCount(1) === '1 error' && R.errorCount(2) === '2 errors', 'L2 the count is said in words, at zero too');
  const demo = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-peplum-blouse.json'), 'utf8')), text = fs.readFileSync(path.join(REPO, 'tools/draper/demos/demo-a-steps.txt'), 'utf8');
  const build = (drop) => T.replay(demo.block.pattern, T.parse(text.split('\n').filter((l) => !drop.some((r) => r.test(l))).join('\n'))).pattern;
  const whole = build([]), short = build([/^match-point seam=peplum_side/, /^match-point seam=waist_front/]);
  const a = R.exportBlock(whole), b = R.exportBlock(short), rb = R.review(short);
  ok(a.blocked === false && a.count === 0 && a.reasons.length === 0, 'L3 Demo A whole: nothing blocks, the count is 0 and no reason is listed', JSON.stringify(a));
  ok(b.blocked === true && b.count === 2 && b.reasons.length === 2 && b.reasons.map((x) => x.code).sort().join() === 'match-gather,match-missing', 'L4 a gathered seam and a plain seam without match points: blocked, counted 2, one reason each', JSON.stringify(b.reasons.map((x) => x.code)));
  ok(b.reasons.map((x) => x.text).join('|') === rb.errors.map((x) => x.text).join('|') && rb.warnings.every((w) => !b.reasons.some((x) => x.text === w.text)), 'L5 the reasons are the review\'s errors, in order, and never a warning');
  /* every place that shows an error or a warning takes the word from the one owner */
  const src = (f) => fs.readFileSync(path.join(SRC, f), 'utf8'), rev = src('page-review.js'), main = src('../draper.js'), css = src('../draper.css');
  ok(/LABEL\.error/.test(rev) && /LABEL\.warning/.test(rev) && /LABEL\.error/.test(main) && /LABEL\.warning/.test(main) && !/['"`]Blocks export['"`]/.test(rev + main) , 'L6 the page takes both words from draper/rules.js and writes neither itself');
  ok(/\.dp-tag--block\s*\{[^}]*background:\s*var\(--color-ink\)/.test(css) && /\.dp-tag--check\s*\{[^}]*border-style:\s*dashed/.test(css) && !/#[0-9a-f]{3,6}\b[^;]*;[^}]*\}/i.test(css.slice(css.indexOf('.dp-tag'))), 'L7 the tags differ by fill and outline, in the site\'s own tokens');
}
