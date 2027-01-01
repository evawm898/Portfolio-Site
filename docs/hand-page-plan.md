# /hand — the page drill (Jan 1, 2027)

Resume point for a fresh session. Read this before touching `hand-page.js`, `hand-page-view.js`, `hand-page-store.js` or `#/page`.

## The brief (Eva, Jan 1)

- Her letters are fine; her page was hard to read. The faults were baselines that drift, lines that collide, uneven word spaces.
- One sentence over several lines, three stages in ONE session: ruled at four x-heights, the same with faint rules, no rules.
- Measure the baseline, the line spacing and the word spaces. Score no letter.
- The target is geometry, never her median or best decile: a line fails when its ascenders would touch the line above's descenders.
  Her ascenders and descenders together are 3.9 x-heights.
- The progress chart shows raw measurements, never scores.
- The chooser, its storage and the target file are not touched by the drill.

## What was built

| file | what |
|---|---|
| `hand-page.js` | pure: the sentences, the stages, reading a page, the targets, the weekly charts |
| `hand-page-store.js` | the sessions, in a database of their own (`em-hand-page`) |
| `hand-page-view.js` | where a session starts, what a written one shows, its charts |
| `hand.js`, `hand.html`, `hand.css` | the routes `#/page`, `#/page/1` to `3`, `#/page/<id>`, `#/progress/page`; the writing surface is the drills' own |
| `hand-ink.js` | two optional hooks: how many rows to rule, and how strongly to draw them |

**A database of its own** because everything filed with the attempts is read as a letter by something: the catalogue, the chooser's
measure of her hand, the learning that cuts her words. It also leaves the first database's version alone. The sessions are in the
export and come back from it; "delete all attempts" does not delete them, and they do not count toward the daily target.

## How a page is read

1. Lines are found by the pen returning to the left. Not from the rules, so all three stages are read alike.
2. Words are matched to the sentence she was given, by the gaps. A whole number of its lines may be missing at the end.
3. A word's baseline is where most of its low points sit.
4. **Drift:** each word from the rule it was meant for. An even float over the whole page is taken out and said. With no rules the intended
   line is the written line's own level.
5. **Spacing:** baseline to baseline, and the closest any word comes to one above it. At 3.9 or less the line fails.
6. **Word space:** the gap read upright in the body of the letters, and how much the gaps vary. It has no target; a gap no wider than the
   widest gap inside a word is said, because there the words run together.

**The unit is the ruled x-height (4 mm), in all three stages.**

## Measured on written-out test pages (no page of hers has been read yet)

- 264 pages, every line and word found. Baseline error: standard deviation 0.013 x-heights, worst 0.1. Variation of gaps: within 0.06 on most.
- The match accepts a page up to a miss of 0.35. The right sentence reads 0.235 at most, one word left out 0.30 at most, another sentence
  0.21 to 0.44. **So one skipped word, or another sentence of the same length, may not be noticed.**

## Decisions made without a ruling

- Both 3.9 and 4 are taken in ruled x-heights. If her 3.9 was counted in her own letter height (about 0.89 of the ruled one), her
  letters reach about 3.5 ruled and the test is stricter than real touching. So the page also says where ink really met.
- At a pitch of four the room is 0.1 x-height: 0.4 mm shared by two lines. Her recorded drift is about 0.09 (middle) and 0.06 (best), so most
  lines will fail at first. That follows from the two numbers, and is not softened.
- A session lasts 30 minutes without a stroke; then the next starts at the ruled page. Ink left unfinished is kept with its session.
- Twelve sentences, in turn. On a small screen the sentence is cut to the lines that fit.

## Checks

S49 (Node) and P49 (the page) in `tools/verify-hand.mjs`, with ten planted faults.
