# /hand: ready to choose

Eva, Dec 30: the cuts are good; five things before she can choose her letters.
No figure of hers is in this file: what was measured on her writing is in the
report to her.

## 1. Her corrections of the cuts

**They were saved.** A word she accepts or changes is stored on the specimen
(`cuts`), learned from, and never flagged. Checked in a browser with her own
words: said right, left, exported, all there. Two things made it look otherwise:

- An accepted cut and a changed one carried the same mark, `by: 'her'`, so
  nothing in an export said which was which.
- The letters got that mark only when the worker had cut every word again, some
  seconds later. An export made before that carried the correction on the word
  and the old letters under it.

Now:

- A correction says `how`: `accepted` or `corrected`; which letters she `moved`;
  and the cut that was `before` her (`saidOf`, hand-fix.js). It is judged against
  what the page first showed her, however often she returns to the word. A word
  the page could not cut is all hers.
- The copy she has just judged is cut again on the spot (`recutWords`,
  hand-cut.js), so its letters carry `by`, `how` and `moved` at once.
- An export counts them (`checked`), and the page of cuts and the export line
  say the count.
- Corrections from before this do not know which they were. All the copies of a
  sheet said right with one tap were stored in one instant, so those are known to
  be accepted; the rest are `checked`, and nothing more is claimed.

## 2. Which words next (`nextWords`, hand-coverage.js)

1. The twelve she asked for by name.
2. The capitals pass (3 below).
3. While a word on the list holds a letter with fewer than `LETTER_N` (12) clean
   examples in words, the word that brings the most of those, the emptiest letter
   counting most. No gain in contexts comes near it, and her own words wait.
4. The contexts, as before.

The list in her export was the one she had finished. A finished list stays in the
settings until the next is begun; the page does not offer it again. An unfinished
list chosen by the old order is chosen again.

## 3. The capitals pass (`capitalWords`)

Every capital begins `CAPITAL_WORDS` (3) different words, those already written
counted: names, months, days, places and words that open a sentence, all in
hand-words.js. Every capital comes round once before any comes twice. A word is
preferred when its second letter is new after that capital, when it brings
letters she has hardly written, when it is one of hers, and when it is short. A
struck word is replaced by another with the same capital.

## 4. The chooser

- **Ready** is 12 clean examples in her words, in any context. The rest can be
  looked at and say how many they have.
- **Order**: i l t · n m h r b p · o c e a d g q · v w x y k z · s f j u, then the
  capitals. The letters of a family stand side by side over the one being chosen,
  each drawn from its most typical example, all at one scale.
- **Several forms** (`multiForm`): a letter whose width varies by 40 % of its mean
  or more, and b h i r, which she named. Its letters are laid out in two groups by
  shape (`formsInWords`): the two examples nearest to all the rest, everything
  else to the nearer. The page says how clear the split is (silhouette; 0.5 is
  clear), and how much of the width is only where the letter stands: a last letter
  runs out into a tail. She can tap one example of each form and have the rest
  sorted to those, or say it is one form (`settings.formSeeds`).
- The groups are numbered anew each time, so a form picked from them is known
  again by its shape (`pickedForm`), not its number.

## 5. The inner screen

Home names the screen in hand and says that the other one's measurement is not
its. Capture asks before the first word and goes to the ruler first. The skip
still holds for one sitting only.

## Checks

S45 (Node) and P41 (the page), with planted faults for each; S34 and P34 for the
order and what is ready.

## Decided without a ruling

- 12 clean examples make a letter ready (the bar the chooser already used for a
  form she wrote alone).
- "Several times" for a capital is three words, so 12 examples.
- Two groups are suggested, never three; tapping makes up to three.
- A letter that is not ready can still be picked.
