# /hand — one slant or two (Jan 1, 2027)

Resume point for a fresh session. Read this before touching `hand-families.js`, `stem-3` in `hand-stand.js`, or the `mid` / `along` / `downs` columns of the letter list.

## The brief (Eva, Jan 1)

- The new small-letter target, 27.7, is the middle of two groups that hardly overlap (her figures, read off `#/picks`): i f r h l j t k at 27 to 42, weighted mean 30.8
  (1,583 stems); m p a d n b q u at 20 to 28, weighted mean 24.1 (1,697 stems). One target turns an m right and a t left, both away from how she writes them.
- Is the gap real, or is the shoulder of an arch read as part of its stem? Test it on l t i against m n.
- If it is real: two targets, one a group, and what each of the 52 would be turned by. **Apply neither. Show both.**
- The context counts she wanted are for the small t, f, r and s (the capitals can only begin a word).

## What was found about the reader

- **The fault she suspected exists.** `stemOf` takes the stroke from where the pen turns down to where it turns up or goes flat (50 degrees). On strokes drawn at 28: a straight
  stem reads 27.5 to 28; the leg of an arch 22 to 26.6, the rounder the shoulder the further off; an i with a wide foot 23.
- **The middle half of the same stroke does not have it**: 28 in every one of those, and every letter of the test writing at its own slant, u and a among them (17.7 and 19.4
  whole for 20). The straightest half was tried too: as right on average, and twice as scattered when the hand wobbles.
- It is `stem-3`. `stem-2` stays as it was: what is in `#/picks`' first section is still read whole.
- On joined test words made at one slant and cut by the page's cutter (six runs of 104, at 24, 28 and 31): the groups come out within 0.5 of each other, l t i against m n within
  0.8, and the stem of an h up to 2 more than its arch (4 to 6 read whole). That is how exact the comparison is.

## The comparisons (`twoSlants`)

Each read whole and by the middle half: l t i against m n; the same inside one writing of one word; h k l t against b d (tall, straight, no shoulder, so the fault cannot make that
gap); the stem of an h against its own arch; the two groups, in all and inside words. What is left by the middle half is the writing.

**From her 52 choices alone, one example a letter:** l t i and m n 5.0 apart whole, 4.1 by the middle half; h k l t and b d 14.6 and 12.9; the groups 8.8 and 5.1; her h's stem is 17
degrees from its own arch. So part is the reading and more of it is her hand. The real figures are on `#/picks`, in her browser.

## Shown, not applied

- `#/picks`, "One slant, or two?", and "copy as text": the comparisons, both targets each way of reading, and every choice under both. Also `tools/hand-target.mjs`.
- Capitals have one target either way. A y has no vote; it is shown by the arch letters' slant because it goes down like a u. k K M N y Y are still held.
- The letter list holds the middle half, the lean down the stem in five stretches and every downstroke, so another way of grouping can be tried without asking her again.

## To apply two, once she has said yes

As in `docs/hand-slant-target-plan.md`, with `IN_USE` at `stem-3` for both, `slantTarget(ch)` answering by `familyOf(ch)`, and the system slant in the file as
two figures (`slant` is one number today; whatever reads it must be told which letter it is for).

## Checks

S54 (Node) and P50 (the page) in `tools/verify-hand.mjs`, with nine planted faults.
