/* draper/guard.js: when the page asks for a project file, and the words it uses. S1 … Every number expected here is written
   down or counted by hand; the thresholds are restated, so a changed constant is seen. */
export default async function ({ ok, load }) {
  const G = await load('guard.js'), DAY = 24 * 60 * 60 * 1000, T0 = 1800000000000;
  const pr = (steps, o = {}) => ({ steps: Array.from({ length: steps }, () => ({ op: 'rename', name: 'x' })), references: [], cards: [], notes: '', block: { version: 1 }, ...o });
  const now = (steps, stamp, t = T0, o = {}) => G.facts(pr(steps, o), stamp, t);

  ok(G.PROMPT_STEPS === 10 && G.PROMPT_DAYS === 3 && G.DAY_MS === DAY, 'S1 the thresholds are 10 steps and 3 days');
  { const f = G.facts(pr(2, { draft: { steps: [{}, {}, {}] }, block: { version: 4 } }), 'k', 5); ok(f.steps === 5 && f.block === 4 && f.touched && f.stamp === 'k' && f.t === 5, 'S2 the steps of a block correction count with the design\'s', JSON.stringify(f)); ok(!now(0, 'a').touched && now(0, 'a', T0, { notes: 'n' }).touched, 'S3 a project with nothing in it is untouched; a note touches it'); }
  // words for an age
  ok([[0, 'just now'], [59000, 'just now'], [60000, '1 minute ago'], [59 * 60000, '59 minutes ago'], [3600000, '1 hour ago'], [23 * 3600000 + 59 * 60000, '23 hours ago'], [DAY, '1 day ago'], [3 * DAY + 5 * 3600000, '3 days ago'], [3 * DAY + 13 * 3600000, '3 days ago'], [40 * DAY, '40 days ago']].every(([ms, t]) => G.ago(ms) === t), 'S4 an age is said in minutes, hours, then whole days', G.ago(3 * DAY));
  // the line
  ok(G.exportedLine(null, now(4, 'a')) === 'Never saved to a file.', 'S5 a project that was never saved says so');
  { const rec = G.record(now(4, 'a', T0)); ok(JSON.stringify(rec) === JSON.stringify({ at: T0, stamp: 'a', steps: 4, block: 1 }), 'S6 the record holds the time, the stamp, the step count and the block version', JSON.stringify(rec));
    ok(G.exportedLine(rec, now(4, 'a', T0 + 2 * 3600000)) === 'Last saved to a file: 2 hours ago. The file is up to date.', 'S7 unchanged since: up to date', G.exportedLine(rec, now(4, 'a', T0 + 2 * 3600000)));
    ok(G.exportedLine(rec, now(16, 'b', T0 + 3 * DAY + 1000)) === 'Last saved to a file: 3 days ago, 12 steps since.', 'S8 "3 days ago, 12 steps since"', G.exportedLine(rec, now(16, 'b', T0 + 3 * DAY + 1000)));
    ok(G.exportedLine(rec, now(5, 'b', T0 + 60000)) === 'Last saved to a file: 1 minute ago, 1 step since.', 'S9 one step is "1 step"');
    ok(G.exportedLine(rec, now(4, 'c', T0 + DAY)) === 'Last saved to a file: 1 day ago, changed since.' && G.exportedLine(rec, now(2, 'c', T0 + DAY)) === 'Last saved to a file: 1 day ago, changed since.', 'S10 a change that is not a step (or steps undone) is "changed since"');
    ok(/^Saved to a file before, the day was not written down\. The file is up to date\.$/.test(G.exportedLine('a', now(4, 'a'))) && /changed since\.$/.test(G.exportedLine('a', now(4, 'b'))), 'S11 a record from before the time was kept still says whether the file is up to date'); }
  // when it is due
  { const rec = G.record(now(4, 'a', T0));
    ok(G.due(rec, now(4, 'a', T0 + 30 * DAY)) === '', 'S12 an old file of an unchanged project is not asked for again');
    ok(G.due(rec, now(13, 'b', T0 + 1000)) === '' && G.due(rec, now(14, 'b', T0 + 1000)) === '10 steps since the last project file.', 'S13 nine steps since: nothing; ten: asked', G.due(rec, now(14, 'b', T0 + 1000)));
    ok(G.due(rec, now(5, 'b', T0 + 3 * DAY)) === '' && G.due(rec, now(5, 'b', T0 + 3 * DAY + 1)) === '' + 'The last project file is 3 days old and the project has changed.' && /5 days old/.test(G.due(rec, now(5, 'b', T0 + 5 * DAY + 7))), 'S14 a changed project whose file is more than three days old: asked', G.due(rec, now(5, 'b', T0 + 3 * DAY + 1)));
    ok(G.due(rec, now(4, 'b', T0 + 1000, { block: { version: 2 } })) === 'The block was corrected since the last project file.', 'S15 a finished block correction: asked');
    ok(G.due(null, now(9, 'a')) === '' && G.due(null, now(10, 'a')) === '10 steps and the project is in no file.' && G.due(null, now(0, 'a')) === '' && G.due(null, now(1, 'a', T0, { block: { version: 2 } })) === 'The block was corrected and the project is in no file.', 'S16 never saved: asked at ten steps or a corrected block, not for an untouched project', G.due(null, now(10, 'a'))); }
  // put off
  { const rec = G.record(now(0, 'a', T0)), later = now(10, 'b', T0 + 1000);
    ok(G.ask(rec, now(10, 'b', T0 + 1000)) !== '' && G.ask(rec, later, later) === '' && G.ask(rec, now(14, 'c', T0 + 2000), later) === '', 'S17 "not now" holds while fewer than five more steps are done');
    ok(G.AGAIN_STEPS === 5 && G.ask(rec, now(15, 'd', T0 + 3000), later) === '15 steps since the last project file.' && G.ask(rec, now(10, 'e', T0 + 3000, { block: { version: 2 } }), later) !== '', 'S18 and ends after five more, or when the block is corrected', G.ask(rec, now(15, 'd', T0 + 3000), later));
    ok(G.ask(rec, now(0, 'a', T0 + 9 * DAY), null) === '' && G.ask(G.record(now(15, 'd', T0 + 4000)), now(15, 'd', T0 + 5000), later) === '', 'S19 after a file is saved nothing is asked'); }
  ok(/agreed not to clear/.test(G.keptWords(true)) && /may clear it: Safari clears a page that has not been opened for about a week/.test(G.keptWords(false)) && /does not say/.test(G.keptWords(null)) && [true, false, null].map(G.keptWords).every((t, i, a) => a.indexOf(t) === i), 'S20 the three answers a browser can give about keeping the data are three different sentences');
  ok(G.READ_ONLY === 'This project is open in another tab. This tab is read-only.', 'S21 the read-only notice is worded as agreed');
  ok([G.READ_ONLY, G.FREED, G.keptWords(false), G.exportedLine(G.record(now(4, 'a')), now(16, 'b', T0 + 3 * DAY)), G.due(null, now(10, 'a'))].every((t) => !/[\u2013\u2014]|!!|\bplease\b/i.test(t)), 'S22 plain wording');
}
