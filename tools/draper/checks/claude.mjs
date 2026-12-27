/* Q: the loop with a chat (draper/claude.js): the description, reading an answer, the trial and its diff. */
export default async function ({ ok, near, throws, load, fixture }) {
  const [M, T, C, W] = await Promise.all(['model.js', 'steps.js', 'claude.js', 'walk.js'].map(load)), DEMOS = (await load('examples/demos.js')).default;
  const pr = JSON.parse(JSON.stringify(DEMOS[0])), block = pr.block.pattern, steps = T.parse(fixture('demos/demo-a-steps.txt')); pr.steps = steps;
  const pat = T.replay(block, steps).pattern, text = C.describe({ project: pr, pattern: pat, review: { errors: [{ text: 'An invented error.' }], warnings: [], asks: [{ question: 'Shaped or rectangular peplum?' }] } });
  ok(Object.keys(pat.pieces).every((id) => text.includes(`  ${id} "`)) && pat.seams.every((s) => text.includes(`  ${s.id}: a `)), 'Q1 the description names every piece and every seam');
  ok(steps.every((s) => text.includes(T.format(s))) && text.includes(`STEPS SO FAR (${steps.length})`), 'Q2 … every step so far, as text');
  ok(pr.cards.every((c) => text.includes(c.card.name)) && /gather 1\.8/.test(text) && /ease 2\.5/.test(text) && text.includes('An invented error.') && text.includes('Shaped or rectangular peplum?'), 'Q3 … the fabric cards, each gather ratio and ease, the open warnings and questions');
  ok(Object.keys(T.OPS).filter((k) => k !== 'replace').every((k) => new RegExp(`^  ${k} `, 'm').test(text)) && /```steps/.test(text), 'Q4 … and how to answer: every operation with its values');
  /* Demo A's references have no picture, so one with a picture and words and one with a picture alone are added here: the words go, the picture never does */
  const shown = { ...pr, references: [...pr.references, { id: 'r-a', name: 'Sketch one', text: 'An invented note about a sleeve.', image: 'data:image/png;base64,AAAA' }, { id: 'r-b', name: 'Sketch two', text: '', image: 'data:image/png;base64,BBBB' }] }, withPics = C.describe({ project: shown, pattern: pat });
  ok(text.length < 16000 && !/data:image|base64/.test(text) && !/data:image|base64/.test(withPics) && withPics.includes('- Sketch one: An invented note about a sleeve.') && withPics.includes('- Sketch two: (a picture, no words)'), 'Q5 it is compact (under 16,000 characters for Demo A) and carries no picture', String(text.length));
  ok(pr.references.length >= 2 && pr.references.every((r) => r.text && text.includes(`- ${r.name}: ${r.text}`)) && /PLACEHOLDER/.test(text), 'Q6 the references are there in words, and the placeholder measurements are still called placeholders');
  const answer = 'Here is the change.\n\n```steps\n# longer in the body\nlengthen piece=front by=2\nlengthen piece=back by=2\n```\nThat keeps the side seams equal.';
  { const s = C.readEdit(answer); ok(s.length === 2 && s[0].op === 'lengthen' && s[1].piece === 'back', 'Q7 the steps are read out of an answer, words round them and all');
    ok(C.readEdit('1. lengthen piece=front by=2\nAnd then:\n- lengthen piece=back by=2').length === 2 && C.readEdit('no steps here').length === 0, 'Q8 … with or without a fenced block');
    ok(throws(() => C.readEdit('```steps\nlengthen piece=front\n```'), /Line 1: "lengthen" needs by/), 'Q9 a step that cannot be read is named by its line'); }
  { const t = C.trial(block, C.readEdit(answer)), before = JSON.stringify(block);
    ok(t.ok && t.done === 2 && t.walkOk && JSON.stringify(block) === before, 'Q10 a trial does the steps on a copy: the pattern is untouched');
    ok(t.diff.pieces.changed.join() === 'front,back' && t.diff.lines.some((l) => /Front: .*centre front \+2/.test(l.replace(/_/g, ' '))) && !t.diff.seams.broken.length, 'Q11 the diff says which pieces change and by how much', t.diff.lines.join(' | '));
    const one = C.trial(block, C.readEdit('lengthen piece=front by=2')); ok(one.diff.seams.broken.join() === 'side' && one.diff.lines.some((l) => /^! Seam side no longer walks/.test(l)) && !one.walkOk, 'Q12 a change that breaks a seam says so');
    const bad = C.trial(block, C.readEdit('lengthen piece=front by=2\nlengthen piece=nope by=2\nlengthen piece=back by=2')); ok(!bad.ok && bad.done === 1 && bad.failed.n === 2 && /No piece "nope"/.test(bad.failed.error), 'Q13 a step that cannot be done stops the edit there and is named');
    const add = C.trial(block, C.readEdit('rect piece=tie width=80 height=6 cut=2')); ok(add.diff.pieces.added.join() === 'tie' && add.diff.lines.some((l) => /^\+ New piece Tie: 80 x 6 cm, cut 2/.test(l)), 'Q14 a new piece is listed with its size');
    ok(C.diff(block, block).lines.join() === 'Nothing would change.', 'Q15 no change is said to be no change');
    const applied = T.replay(block, t.steps).pattern, back = T.replay(block, []).pattern; ok(JSON.stringify(applied) === JSON.stringify(t.pattern) && JSON.stringify(back) === before, 'Q16 accepting gives exactly the pattern that was shown, and without the steps the pattern is the block again'); }
}
