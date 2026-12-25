# M2 part 1: blocks from measurements

Dec 24–25, 2026. Files: `draper/blocks.js` (pure), `draper/page-blocks.js` (the "blocks" tab), one line in `draper/panels.js`,
`tools/draper/checks/blocks.mjs` (K1–K72), `tools/draper/e2e/blocks.mjs` (EK1–EK12).

## What was built

- `MEASURES`: 20 measurements, each with a label, one sentence on how to take it, cm, a range, and the blocks that need it
  (`needed(kind, fabric)`). Three are optional and derived when left out: across front, across back, skirt length.
- `draftBlock({ kind, fabric, measurements: { units: 'cm', values }, ease, options })` → `{ pattern, report }`.
  - `bodice` woven: front on the fold, back cut as a pair with a centre back seam (hooks and eyes), waist darts front and back.
  - `bodice` knit: to the hip, both on the fold, no darts, 0.9 × the body across, full length.
  - `skirt`: front on the fold; woven back with a centre back seam for the opening and one dart on each piece; knit on the fold, no darts.
  - `sleeve`: the bodice plus a sleeve drafted to its armholes by the existing `sleeve` operation. `set`: bodice, sleeve and skirt
    (`options.skirt: false` leaves the skirt out). No waist seam joins bodice and skirt.
  - The report has four lists: `measured`, `authored`, `solved`, `assumed`. `reportLines(report)` gives them as plain lines.
- Refusals (a `DraperError`, nothing drafted): no units or units other than cm; a woven block without bust / waist / hip ease; a
  measurement outside its range, even an unused one; every missing measurement named at once; a bust point outside the front; an
  across-chest wider than shoulders or bust allow.
- The tab: kind, fabric, the measurement form (only what the block needs, or all), "load the placeholder body" (labelled PLACEHOLDER,
  also written into the pattern's notes), ease fields empty until typed or "use the suggestion 8 / 4", "draft the block"
  (`ctx.start`), and the report. Measurements are kept only in localStorage under `draper.measurements`.

## Drafting rules (every authored constant)

Woven bodice
- Quarter width = (girth + ease) / 4. The side seam sits 0.5 cm towards the back (front quarter + 0.5, back − 0.5), at bust and waist.
- Neck: width neck/6 + 1, front depth neck/6 + 1.7, back 0.4 wider, rising neck/16. These reproduce the hand-drafted example.
- Shoulder slope 19.4° front, 18.6° back; front shoulder = the measurement, back + 0.4 ease (stored on the seam).
- Bust point at (bust span / 2, bust height) from the neck point; the front dart points at it. Back dart centred at 47 % of the back
  width, ending 3 cm below the underarm level.
- Side seam: as long as back length − armhole depth − 0.5; the front underarm is placed so both sides are one length. Waist rises
  1.5 cm at the front side, 0.5 at the back.
- Waist shaping per quarter q = (bust+ease)/4 − (waist+ease)/4: 17 % at the side (2.5 max), 25 % at the centre back (2 max), the
  rest in the dart, solved so the waist edges with darts closed are exactly the target. A dart stops at 24 % of its piece; the rest
  goes to the side and is flagged. q under 1 cm: no darts.
- Armholes: scooped to the across width (measured / 2, or shoulder tip − 1.15 front, − 1.3 back), level into the underarm.
- Lengthen/shorten line 40 % of the side seam above the waist, kept below the bust point, same height on both side seams.

Knit bodice: 0.9 × girth / 4 at bust, waist, hip (`ease.across` percent overrides); neck neck/6 + 1.2 wide, + 1 deeper in front,
2 at the back; shoulder 20.4° both; side curve through waist and hip; hem allowance 2. The neck opening is checked against the head.

Skirt: hip split evenly, waist split as the bodice (± 0.5); waist rises 1 cm at the side; 40 % of the shaping at the side (4 max),
rest in one dart per piece (5 cm and 24 % max, excess to the side, flagged); dart length 0.5 / 0.7 × waist-to-hip; front dart at
bust span / 2 so it meets the bodice dart; hem 2.5 woven, 2 knit; lengthen line 40 % of the way from hip to hem; match point at the hip.

Sleeve: length = arm length; cap ease 2 woven / 0 knit; wrist ease 8 woven (no opening: the hand must pass) / 2 knit; cap height a
third of the armhole (the operation's own); wanted upper-arm ease 5 woven / 0 knit, checked and reported, never drafted to.

## Seen working

- `node tools/draper/verify-mega.mjs --only=blocks`: 93 passed. Two invented bodies (88/70/94 and 104/88/112), woven and knit, all
  four kinds: valid, zero warnings, every seam walks, widths and waists equal the hand-worked values, darts and markings as required.
- `node tools/draper/e2e-mega.mjs --only=blocks`: 26 passed at 382 × 618 and 626 × 890. Screenshots looked at: pieces laid out without
  overlap, form and report readable, no sideways scroll.
- `node tools/draper/verify-draper.mjs --no-browser`: 192 passed (privacy check included).

## Approximate

- The curves (neck, armhole, waist, hip) are proportions taken from the one hand-drafted example, not fitted to a body. No toile exists.
- Shoulder slope is fixed; sloping, square or forward shoulders are fit corrections.
- The knit front is as long as the back: a full bust may pull it up.
- One skirt dart per piece. A large hip-waist difference curves the side seam strongly; the report flags it.
- On placeholder body A the woven sleeve is 0.9 cm narrower than arm + 5 (flagged); the knit sleeve must stretch 14 % round the arm.
- Height and underbust are stored but drive nothing yet.
- At small zoom the piece names "Skirt front" / "Skirt back" run into each other on the canvas (the view's labels, not the pieces).

## Decisions for Eva

1. Woven ease suggestion is bust 8 / waist 4 / hip 4; hip ease is required too for a woven skirt.
2. "sleeve" drafts the bodice with it, since a sleeve belongs to its armholes.
3. The woven skirt back has a centre back seam with the opening (hooks and eyes), not a fold.
4. Skirt length 60 cm when not measured, reported as assumed.
5. Sleeve choices that are not asked in the form: cap ease 2, wrist ease 8, upper-arm ease 5 (woven); 0 / 2 / 0 (knit). They can be
   passed in `ease` and are listed under "chosen".
6. Darts under 1 cm a quarter are not drafted; a dart is capped at 24 % of its piece.
7. The block dart points at the bust point itself; the report says to stitch 2 cm short.
8. Across front and back are optional and derived from neck and shoulder when not measured.
