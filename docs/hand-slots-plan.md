# /hand — context slots, and the slant shown (Jan 1, 2027)

Resume point for a fresh session. Read this before touching `hand-slots.js`, `hand-slots-view.js`, `hand-shear.js`, `settings.targetSlots`, the
`slots` of `hand-target-hand.json` or `#/picks`.

**[Later on Jan 1: the four she meant are the SMALL t f r s, which stand anywhere in a word; they come first on `#/picks` and in its text now,
each with its neighbours counted one side at a time too (`sidesText`). The capitals can only ever begin a word.]**

**[Later on Jan 1: she looked at the pairs and ruled. The slant is read from the stem now: `docs/hand-stem-and-height-plan.md`.]**

## The brief (Eva, Jan 1)

1. The target file had one entry a letter. A letter keeps as many forms as it has genuinely distinct neighbours; T, F, R and S matter most.
2. Her 51 picks must not be lost, and nothing may look different until she adds a form.
3. The chooser shows the context classes that occur in her words with enough examples to be real: the classes already derived, none made up.
   Every slot starts as "same as my main form". She never has to answer 26 letters times 5 contexts, and can always put a slot back.
4. Start with T, F, R and S: which classes, how many examples each.
5. The slant: show each pick turned 8 degrees or more beside itself unturned. Change nothing until she has looked.

## How it works

- **A slot** is how the letter before is left and how the letter after is entered (`hand-coverage.js`'s cell), by the classes of `hand-context.js`.
- **Her picks were not moved or copied.** `settings.targetPicks[letter]` is the main form, as before. A slot with nothing stored is the main form.
- **What she adds** is `settings.targetSlots[letter][key]`: an entry like a pick, or `{ main: true }` for a slot put back. The second exists so that a file
  that still holds the old form lets it go.
- **The key names the neighbours** ("start>aeo"), not the class number. Classes are numbered again whenever they are derived, and a form she chose must go on
  meaning the letters she chose it for. A form whose letters are no longer one class is kept, stays in the file, and is listed apart.
- **The file is version 3:** each letter has `slots: [{ before, after, n, form }]`, and `form: null` means the main form. A file from before has none, which
  means the same. A change of slots is a new revision; a new count of examples is not.
- **Where:** under the letter in `#/choose`; the table for T, F, R and S (then every other letter) and the slant on `#/picks`. From an export:
  `node tools/hand-target.mjs <export.json> [--letters=TFRS] [--sheet=pairs.html]`.

## Found on the way

- **Every capital in her words is the first letter of its word.** A word here is a capital at most first (`isWord`), so a capital's slots differ only by the letter
  after it. A capital anywhere else (initials, a word in capitals) cannot be captured yet.
- **The capitals pass asked for three words a capital, each with another second letter, written four times.** For these four it picks The, Tuesday, To; Friday,
  February, For; Rachel, Read, Rome; September, Sunday, So. So most of their slots can hold four examples or so, all of one word.
- **The slant is read from capitals with no straight stem too.** S, Q, C, G, O and U are read off the steep parts of their curves and turned by that number. Only
  the diagonals are left out. `#/picks` says so beside each, and gives the middle slant without them, and the slant of the capitals in her words.

## Decisions made without a ruling

- A slot is offered from 4 clean examples (one word, written its four times) and called thin under 8, her own figure for a cell. At 8 alone, a capital would hardly
  have a slot to offer. Under 4 it is listed and not offered.
- A doubtful cut counts for nothing.
- The slot's own form is turned to the system slant like any pick. The shear was not changed.

## Checks

S50 (Node) and P50 (the page) in `tools/verify-hand.mjs`, with eleven planted faults.
