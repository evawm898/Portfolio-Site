/* hand-lessons.js — the /hand curriculum as plain data.

   Edit freely: nothing here is logic. A lesson is a stroke FAMILY (one motor
   pattern), not a slice of the alphabet. Each lesson is a warm-up rhythm drill,
   then its letters, then the letters in a word.

   A drill:
     id       unique inside its lesson
     kind     'rhythm' | 'letter' | 'word'
     text     what is written for ONE repetition ('l', 'tilt', 'llllll')
     reps     how many repetitions to ask for (settings may override)
     note     one line of guidance shown on the drill screen
   A lesson:
     id, title, family, ready (false = listed but not playable yet), drills[]
     scoring  'consistency' (default) | 'signature' (L9: speed + shape only)
     slantRuns 'split' (lessons L4 on): slant runs also end at a corner, so a v's
              two arms are read apart (hand-score.js, slantOf)
     hanging  'ruled' (lessons L4 on): a letter with no point resting on the
              baseline (j) is measured from the ruled line and left out of
              baseline drift (hand-score.js, heightsOf)
     words    'gaps' (lessons L7 on): a word drill's repetitions are cut at the
              writing's own break between letter gaps and word gaps, so joined
              letters count (hand-score.js, segment)
     variant  a bake-off candidate's name (L6), what the ranking calls it
     pair     a drill read against another drill's latest attempt: how
              distinguishable the two forms are (rn/m, cl/d, vv/w)

   `zones` says where each glyph lives on the ruled lines. The scoring engine
   does NOT need it (it finds the body by itself); the feedback copy reads it to
   say "height" rather than "x-height" for an all-ascender letter like l. */

export const ZONES = {
  x: 'acemnorsuvwxz',      // body only
  asc: 'bdhklt',           // rises above the x-line
  desc: 'gpqy',            // falls below the baseline
  both: 'fj',              // f: ascender (+ descender in some hands); j: dot + descender
  dot: 'ij',               // carries a dot
};

export const LESSONS = [
  {
    id: 'L0', title: 'Warm-up rhythm', family: 'rhythm', ready: false,
    drills: [
      { id: 'i6', kind: 'rhythm', text: 'iiiiii', reps: 4, note: 'Even spacing, even height.' },
      { id: 'm6', kind: 'rhythm', text: 'mmmmmm', reps: 4, note: 'Arches the same width every time.' },
      { id: 'ovals', kind: 'rhythm', text: 'oooooo', reps: 4, note: 'Continuous overlapping ovals.' },
    ],
  },
  {
    id: 'L1', title: 'Stems', family: 'stems', ready: true,
    drills: [
      { id: 'warm', kind: 'rhythm', text: 'llllll', reps: 4, note: 'Pull straight down. Same slant, same gap, every stem.' },
      { id: 'i', kind: 'letter', text: 'i', reps: 8, note: 'Stem from the dashed line to the baseline, then the dot.' },
      { id: 'l', kind: 'letter', text: 'l', reps: 8, note: 'One pull from the ascender to the baseline.' },
      { id: 't', kind: 'letter', text: 't', reps: 8, note: 'Stem shorter than l. Cross it on the dashed line.' },
      { id: 'tilt', kind: 'word', text: 'tilt', reps: 6, note: 'Keep the four stems parallel and evenly spaced.' },
    ],
  },
  {
    id: 'L2', title: 'Branching off a stem', family: 'branch', ready: true,
    drills: [
      { id: 'warm', kind: 'rhythm', text: 'nnnnnn', reps: 4, note: 'Branch from inside the stem. Arches the same height and width.' },
      { id: 'n', kind: 'letter', text: 'n', reps: 8, note: 'Stem to the baseline, back up inside it, then over in one arch.' },
      { id: 'm', kind: 'letter', text: 'm', reps: 8, note: 'Two arches the same width, each branching from inside a leg.' },
      { id: 'h', kind: 'letter', text: 'h', reps: 8, note: 'An ascender stem, then the n arch from the same place.' },
      { id: 'r', kind: 'letter', text: 'r', reps: 8, note: 'Branch as for n, and stop at the shoulder.' },
      { id: 'b', kind: 'letter', text: 'b', reps: 8, note: 'An ascender stem, branch, and close the bowl back into the stem.' },
      { id: 'p', kind: 'letter', text: 'p', reps: 8, note: 'Stem down to the dotted line, back up, branch, close the bowl.' },
      { id: 'word', kind: 'word', text: 'hymn', reps: 6, note: 'Every branch at one height; the y falls to the dotted line.' },
    ],
  },
  {
    id: 'L3', title: 'The o-family', family: 'o', ready: true,
    drills: [
      { id: 'warm', kind: 'rhythm', text: 'oooooo', reps: 4, note: 'Anticlockwise from about 1 o’clock. The same width every time, each closing where it began.' },
      { id: 'o', kind: 'letter', text: 'o', reps: 8, note: 'Start just right of the top, go anticlockwise, close where you began.' },
      { id: 'c', kind: 'letter', text: 'c', reps: 8, note: 'The o, stopped short: from 1 o’clock round to about 5.' },
      { id: 'e', kind: 'letter', text: 'e', reps: 8, note: 'Across the middle first, then up, over and round like a c.' },
      { id: 'a', kind: 'letter', text: 'a', reps: 8, note: 'The o’s bowl, then back up and a stem down its right side.' },
      { id: 'd', kind: 'letter', text: 'd', reps: 8, note: 'The same bowl; the stem rises to the ascender line first.' },
      { id: 'g', kind: 'letter', text: 'g', reps: 8, note: 'The bowl, then the stem to the dotted line and a hook to the left.' },
      { id: 'q', kind: 'letter', text: 'q', reps: 8, note: 'The bowl, then a straight stem down to the dotted line.' },
      { id: 'word', kind: 'word', text: 'dog', reps: 6, note: 'Three bowls the same width, all turning the same way.' },
    ],
  },
  {
    id: 'L4', title: 'Diagonals', family: 'diag', ready: true, slantRuns: 'split', hanging: 'ruled',
    drills: [
      { id: 'warm', kind: 'rhythm', text: 'vvvvvv', reps: 4, note: 'Two straight diagonals meeting at a point on the baseline. Up at the angle you came down.' },
      { id: 'v', kind: 'letter', text: 'v', reps: 8, note: 'Down to a point on the baseline, back up at the same angle.' },
      { id: 'w', kind: 'letter', text: 'w', reps: 8, note: 'Your usual w for now — L6 measures which construction you are most consistent at.' },
      { id: 'x', kind: 'letter', text: 'x', reps: 8, note: 'Down to the right, then down to the left across it, crossing at mid-height.' },
      { id: 'y', kind: 'letter', text: 'y', reps: 8, note: 'A v’s first arm, then one long diagonal through the baseline to the dotted line.' },
      { id: 'k', kind: 'letter', text: 'k', reps: 8, note: 'An ascender stem, then the arm in to the stem at mid-height and out to the baseline.' },
      { id: 'z', kind: 'letter', text: 'z', reps: 8, note: 'Across the top, the diagonal down to the left, across the baseline.' },
      { id: 'word', kind: 'word', text: 'zway', reps: 6, note: 'Every diagonal at one angle, the w’s and the y’s alike.' },
    ],
  },
  {
    id: 'L5', title: 'Remaining', family: 'rest', ready: true, slantRuns: 'split', hanging: 'ruled',
    drills: [
      { id: 's', kind: 'letter', text: 's', reps: 8, note: 'One stroke: in from the top right, the spine across the middle, out at the bottom left.' },
      { id: 'f', kind: 'letter', text: 'f', reps: 8, note: 'Over the top and down the stem to the baseline, then the bar on the dashed line.' },
      { id: 'j', kind: 'letter', text: 'j', reps: 8, note: 'From the dashed line down to the dotted line, hook to the left, then the dot.' },
      { id: 'u', kind: 'letter', text: 'u', reps: 8, note: 'Down, round the bottom, up to the dashed line, then straight down the right side.' },
    ],
  },
  {
    id: 'L6', title: 'Problem letters', family: 'problem', ready: true, slantRuns: 'split', hanging: 'ruled',
    /* A BAKE-OFF, not a lesson with an answer: every candidate is drilled, and
       the lesson page ranks them by shape scatter (how alike the repetitions
       are). Which w is kept is decided by that measurement, not here. */
    bakeoff: [
      { id: 'w', label: 'w', drills: ['w-sharp', 'w-round', 'w-rise'] },
      { id: 'amp', label: '&', drills: ['amp-e', 'amp-3'] },
    ],
    drills: [
      { id: 'w-sharp', kind: 'letter', text: 'w', reps: 8, note: 'Sharp, built from your own v: down, up, down, up, every turn a point.', variant: 'sharp' },
      { id: 'w-round', kind: 'letter', text: 'w', reps: 8, note: 'Round, at full height: the turns at the baseline rounded, the middle up to the dashed line.', variant: 'round' },
      { id: 'w-rise', kind: 'letter', text: 'w', reps: 8, note: 'Sharp, with a rising final stroke: the last arm lifts past the dashed line.', variant: 'rising' },
      { id: 'amp-e', kind: 'letter', text: '&', reps: 8, note: 'The epsilon form opening to the right (ε), then the stroke through it.', variant: 'opening right' },
      { id: 'amp-3', kind: 'letter', text: '&', reps: 8, note: 'The epsilon form opening to the left (like a 3), then the stroke through it.', variant: 'opening left' },
    ],
  },
  {
    id: 'L7', title: 'Joins in context', family: 'joins', ready: true, slantRuns: 'split', hanging: 'ruled', words: 'gaps',
    drills: [
      { id: 'th', kind: 'word', text: 'th', reps: 6, note: 'Join or lift — whichever you do, do it the same way every time.' },
      { id: 'ch', kind: 'word', text: 'ch', reps: 6, note: 'The c’s tail leads into the h’s stem, or stops short of it: one or the other.' },
      { id: 'ck', kind: 'word', text: 'ck', reps: 6, note: 'The c and the k at one height; the k’s arm clear of the c.' },
      { id: 'qu', kind: 'word', text: 'qu', reps: 6, note: 'The q’s stem straight to the dotted line, the u beside it at full height.' },
      { id: 'fi', kind: 'word', text: 'fi', reps: 6, note: 'The f’s bar can lead into the i: the dot still goes on last.' },
      { id: 'fl', kind: 'word', text: 'fl', reps: 6, note: 'Two ascenders side by side, parallel and the same height.' },
      { id: 'rn', kind: 'word', text: 'rn', reps: 6, note: 'Must not read as m: the r stops at its shoulder and the gap shows.', pair: 'm' },
      { id: 'm', kind: 'word', text: 'm', reps: 6, note: 'Read against your rn: two arches from one stem.', pair: 'rn' },
      { id: 'cl', kind: 'word', text: 'cl', reps: 6, note: 'Must not read as d: the c stays open and the l stands apart.', pair: 'd' },
      { id: 'd', kind: 'word', text: 'd', reps: 6, note: 'Read against your cl: the bowl closes into the stem.', pair: 'cl' },
      { id: 'vv', kind: 'word', text: 'vv', reps: 6, note: 'Must not read as w: two separate points.', pair: 'w' },
      { id: 'w', kind: 'word', text: 'w', reps: 6, note: 'Read against your vv: one letter, joined in the middle.', pair: 'vv' },
    ],
  },
  {
    id: 'L8', title: 'Word endings and full words', family: 'words', ready: true, slantRuns: 'split', hanging: 'ruled', words: 'gaps',
    drills: [
      { id: 'ing', kind: 'word', text: '-ing', reps: 6, note: 'The end of a word: i, n, then the g down to the dotted line; the dot last.' },
      { id: 'ed', kind: 'word', text: '-ed', reps: 6, note: 'The e’s bar level, the d’s stem up to the ascender line.' },
      { id: 'ly', kind: 'word', text: '-ly', reps: 6, note: 'The l and the y at one slant.' },
      { id: 'the', kind: 'word', text: 'the', reps: 6, note: 'The word you write most: the same width every time.' },
      { id: 'quick', kind: 'word', text: 'quick', reps: 6, note: 'Five letters, one rhythm: the q’s and k’s stems parallel.' },
    ],
  },
  {
    id: 'L9', title: 'Signature', family: 'signature', ready: true, scoring: 'signature',
    drills: [{ id: 'sig', kind: 'word', text: 'signature', reps: 8, note: 'Your own signature, at its own speed, a wide space between each. Over the time limit, a repetition does not count.' }],
  },
];

/* A lesson-wide scoring option (slantRuns) is copied onto each of its drills,
   which is what the scoring engine reads. */
for (const l of LESSONS) for (const key of ['slantRuns', 'hanging', 'words', 'scoring']) if (l[key]) for (const d of l.drills) d[key] = l[key];

export function findLesson(id) { return LESSONS.find((l) => l.id === id) || null; }
export function findDrill(lessonId, drillId) {
  const l = findLesson(lessonId);
  return l ? l.drills.find((d) => d.id === drillId) || null : null;
}
export function drillKey(lessonId, drillId) { return `${lessonId}/${drillId}`; }

/* Letters per repetition, for the spacing metric: a drill's text with the
   hyphen of a word-ending prompt removed. */
export function lettersOf(drill) { return drill.text.replace(/^-/, '').length; }
