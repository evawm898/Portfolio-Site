# M7: derived pieces and instructions — notes

Files: `draper/derive.js` (lining, interfacing, closure), `draper/instruct.js` (instructions, instructionsText, validOrder, clothOf),
`draper/print-text.js` (instructionsPdf), `draper/page-sew.js` (the "sew" tab). Checks: `tools/draper/checks/instruct.mjs` I1–I46,
`tools/draper/e2e/instruct.mjs` ES0–ES4. Nothing below was measured on cloth: every constant is ordinary practice and is named in the code.

## Ordering rules

The order starts from `buildGraph` in `draper/order.js` (darts before lines over their mouths; a seam before the seam that crosses its
end; a seam before the finish it ends on; the pattern's `after`). `instruct.js` groups and ranks on top of that:

| Rank | What | Rule |
|---|---|---|
| 0 | interfacing | first, while every piece is flat |
| 1 | overlay | a piece in fabric `overlay` with `from` is basted to its base before any dart or seam; a dart they share is one step, sewn through both |
| 2 | stay-stitch | curved `neck*` edges of pieces that are lace, sheer, under 100 g/m², or under such an overlay. Never knits |
| 3 | darts | |
| 4 | seams | the pattern's own order, except the rules below |
| 5–6 | lining | lining darts, "make up the lining" (the shell's seams again on the lining pieces), then the seams that join lining to facing |
| 7 | hems and other finishes | |
| 8 | closure | last: hardware goes through finished edges |

Seam rules:
- A facing goes on as soon as the seam at its ends (the shoulder) is sewn. Facings that meet there are joined and sewn as ONE step.
- A sleeve with 2 cm of cap ease or more, in a woven, is set in the round: after side and underarm, and it is the last seam.
- A knit sleeve, or one with less than 2 cm, goes in flat: cap first, then side and underarm.
- A cuff goes on after the underarm seam. A cuff with a lap opens at that seam, which stops 7 cm above the wrist (a third of the seam if that is less). Its ends are closed straight after its seam.
- A gathered edge is gathered inside its own step, before it is joined.

A finish whose every edge is inside a seam (Demo A's `waist`) has nothing left to do; it is named in the step of the last seam that covers it.
`validOrder` holds an order valid when every seam, finish and dart is in exactly one step and nothing precedes what it needs. It does not
insist on the ring rule (a flat sleeve is a choice), and a seam that is an opening may come last.

## Seam finish table

Cloth is read from the fabric card of the piece's `fabric` role (`clothOf`): knit = `kind` knit; lace = `kind` lace; sheer = the note says sheer, or
at most 80 g/m²; heavy = 250 g/m² up; "may stay raw" = the note says it does not run or fray. No card: a woven that frays, and the notes say so.

| Seam | Stitch | Allowances |
|---|---|---|
| knit | stretch stitch, or zigzag 1 mm wide 2.5 mm long | left as cut if the card says it does not run, else zigzagged together |
| enclosed (facing, cuff or band, lining) | straight 2.5 mm | trimmed to 0.6 cm and clipped; none |
| sheer on both sides, plain seam | straight | French seam: 0.6 cm from the edge wrong sides together, trim to 0.3, then (allowance − 0.6) from the fold |
| any piece has a lining | straight | pressed open, left as cut |
| heavy woven, unlined, plain seam | straight | pressed open, each allowance bound |
| woven, gathered or eased 1 cm or more, or sheer to opaque | straight | both trimmed to 0.6 cm and zigzagged together |
| woven, plain seam | straight | pressed open, each zigzagged |
| lace overlay | as its base | sewn as one with the base |

The first row that fits is used. Hems: knit = one turn of the allowance, twin needle or zigzag, raw allowed when the card says so; woven = 0.5 cm
then the rest of the allowance; sheer, or an allowance of 1 cm or less = half the allowance twice. No step names any machine but a regular
sewing machine (check I23).

## Constants: all ordinary practice, none measured

- `derive.js`: hooks and eyes first 0.6 cm below the top, then every 2.5 cm; snaps every 4 cm; lacing loops every 2.5 cm. Count = floor((opening − 0.6) / spacing) + 1.
  Lining hem 2 cm shorter; interfacing keeps 0.3 cm of allowance; an interfacing strip is 2.5 cm wide when no width is given.
- `instruct.js` `SET`: stitch 2.5 mm; basting and gathering 4 mm; gathering rows 0.4 and 0.8 cm from the cut edge; overlay basted 0.5 cm from the
  cut edge; stay-stitch 0.2 cm inside the allowance; enclosed allowances trimmed to 0.6 cm; first hem turn 0.5 cm; cap ease 2 cm for "in the round";
  cuff slit 7 cm; 80 / 100 / 250 g/m² for sheer / unstable / heavy.
- `print-text.js`: 10 pt Helvetica, 13.5 pt leading, 1.5 cm margins.

Every other number in a step is the pattern's: walk lengths, gather ratio, ease, allowance, `seam.hardware`.

## What is approximate

- `lining` with `shorter`: the hem's corners move straight up, so a slanted side seam ends a hair off its own line.
- `lining` with `ease`: added as a pleat at the fold or the centre edge (the edge moves out). A piece with no fold and no edge named centre refuses it.
- Facing subtraction works when the facing was made by `facing` and not changed since, and no dart lies beside the faced edge. Otherwise the
  lining is the whole piece and the note says so, starting with "!".
- `interfacing` of a folded blank is the whole blank (both halves); its note says so.
- Hardware marks sit on the stitching line. On a seam to its own mirror image they are labelled "hook/eye n" once.
- Closure places are measured from the seam's top (the higher end on the page); `seam.opening.top` records which end that is.
- The PDF wraps by approximate Helvetica widths that err wide, so lines break a little early.
- The cuff's opening (7 cm of the underarm seam) is a rule of the instructions, not something drawn in the pattern.
- Facing ends are not seams in the pattern; the facing step reads them off the facing pieces' end edges.
- "Make up the lining" lists only the shell seams whose pieces all have linings.
- The pull-on check (the opening against the widest part) is only a note; no measurement is compared here.
- The page was driven in Chromium only. Safari and a real Pencil were not tried.

## Decisions for Eva

1. Lace over a darted bodice: baste first, then sew each dart once through both layers. The other way: dart each layer, then baste.
2. Demo A's cuff opens at the underarm seam, 7 cm, with the French seam stopped there. A bound slit is the other way.
3. The chiffon cap into the crepe-and-lace armhole is a plain seam, trimmed and zigzagged together, not a French seam.
4. The default opening is the whole seam: Demo A's centre back, 41.0 cm, takes 17 hooks at 2.5 cm. A shorter opening needs `from` and `to`.
5. Knit edges default to one turn and a twin needle or zigzag; raw is offered where the card says the knit does not run. Demo B's notes leave this open.
6. Clear elastic goes into every gathered seam of a knit, not only where the project's notes ask.
7. Necks are stay-stitched although the lace is already basted on.
8. 80 / 100 / 250 g/m² and 2 cm of cap ease are placeholders.
9. Demo A's steps file does not set the closure. Once `closure` is a step, add `closure seam=centre_back kind=hooks` to it.

## Demo A, with `closure seam=centre_back kind=hooks`

```
Demo A: peplum blouse: instructions

CUT
Main: Ivory crepe
- Front: cut 1 on the fold; grain arrow parallel to the selvedge.
- Back: cut 2 as a mirrored pair; grain arrow parallel to the selvedge.
- Cuff: cut 2 alike; grain arrow parallel to the selvedge; a folded blank, fold along its line.
- Peplum front: cut 1 on the fold; grain arrow parallel to the selvedge.
- Peplum back: cut 2 alike; grain arrow parallel to the selvedge.
- Front facing: cut 1 on the fold; grain arrow parallel to the selvedge.
- Back facing: cut 2 as a mirrored pair; grain arrow parallel to the selvedge.

Other: Ivory chiffon
- Sleeve: cut 2 as a mirrored pair; grain arrow parallel to the selvedge.

Overlay: Ivory cotton lace
- Front, lace: cut 1 on the fold; grain arrow parallel to the selvedge.
- Back, lace: cut 2 as a mirrored pair; grain arrow parallel to the selvedge.
- Peplum front, lace: cut 1 on the fold; grain arrow parallel to the selvedge.
- Peplum back, lace: cut 2 alike; grain arrow parallel to the selvedge.

BEFORE SEWING
- Equipment: a regular sewing machine with straight stitch, zigzag and, for knits, a stretch stitch or a twin needle. Nothing else is needed.
- Print at 100 % and measure the test square before cutting.
- Copy every match-point number, dart, drill hole and placement cross from the paper to the cloth before lifting the paper.
- Ivory crepe: The base under the lace. Opaque. Frays: enclose or zigzag the edges.
- Ivory chiffon: Sheer. Slips while it is cut and sewn. Narrow seams and hems.
- Ivory chiffon: use a fine needle (60 or 70) and cut it in one layer.
- Ivory cotton lace: Cotton, open, scalloped on both selvedges. Hardly stretches: cut it like a woven, on top of the base.

SEW
1. Baste the overlay to the base
   Lay Front, lace right side up on the right side of Front, edges and match points level. Baste all round, 0.5 cm from the cut edge: 83.6 cm. Lay Back, lace right side up on the right side of Back, edges and match points level. Baste all round, 0.5 cm from the cut edge: 120.7 cm on each. Lay Peplum front, lace right side up on the right side of Peplum front, edges and match points level. Baste all round, 0.5 cm from the cut edge: 83.0 cm. Lay Peplum back, lace right side up on the right side of Peplum back, edges and match points level. Baste all round, 0.5 cm from the cut edge: 95.4 cm on each.
   Stitch: straight stitch, 4 mm (basting).
   Seam finish: none: the basting stays inside the allowances.
   Why: Ivory cotton lace is sewn as one with the base, so it is fixed to it before any dart or seam; basting inside the allowance never shows.

2. Stay-stitch the necklines
   Front, neck: 11.3 cm, 0.2 cm inside the allowance from the stitching line, from the shoulder to the centre. Repeat on the other side. Back, neck: 7.9 cm, 0.2 cm inside the allowance from the stitching line, from the shoulder to the centre. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm, through one piece.
   Seam finish: none.
   Why: A curved neck edge in lace or light cloth stretches as soon as it is handled; a row of stitching beside the line holds its length until the facing is on. After basting the overlay: the lace is on, so the stay-stitch holds both layers.

3. Front: waist dart
   Fold the dart right sides together so its two legs meet, 5.0 cm apart at the edge. Stitch from the edge to the point, 16.2 cm, running off the fold at the point; tie the threads. Press it towards the centre. Front, lace is basted on: the dart is sewn once, through both layers. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: none: a dart is a fold.
   Why: Darts are sewn while the piece is flat, and before any seam that crosses their mouths.

4. Back: waist dart
   Fold the dart right sides together so its two legs meet, 3.4 cm apart at the edge. Stitch from the edge to the point, 17.1 cm, running off the fold at the point; tie the threads. Press it towards the centre. Back, lace is basted on: the dart is sewn once, through both layers. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: none: a dart is a fold.
   Why: Darts are sewn while the piece is flat, and before any seam that crosses their mouths.

5. Shoulder
   Pin Front to Back, right sides together, and sew 12.6 cm with a 1.5 cm allowance. Back is 0.4 cm longer than Front: ease it in along the seam, stretching Front to it as you sew, with no pleat. Front and Back each carry the overlay basted on: handle the two layers as one. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: press open and zigzag each allowance.
   Why: Nothing has to be sewn before this seam; it is done now, while its pieces are easiest to reach. Ivory crepe is a woven that frays: a straight seam, with each cut edge zigzagged.

6. Neck facing
   Join Front facing and Back facing at their ends, where shoulder is: 4.2 cm and 4.0 cm. Press open. Pin the facing to Front and Back, right sides together, seams matched, and sew 11.3 cm + 7.9 cm with a 1.0 cm allowance. Front and Back each carry the overlay basted on: handle the two layers as one. Trim the allowance to 0.6 cm and clip into the curve. Press the allowance towards the facing and stitch it to the facing, close to the seam (understitch). Turn the facing in and press. Repeat on the other side. Front facing: zigzag its inner edge, 16.2 cm. Back facing: zigzag its inner edge, 12.7 cm.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: none on the seam: trimmed to 0.6 cm, clipped and understitched.
   Why: After shoulder: the facings are joined where this seam is, and lie over it. After the stay-stitching: the neck is stay-stitched before it is handled. Understitching keeps the facing from rolling to the outside. The seam is enclosed, so its allowances are only trimmed.

7. Side
   Pin Front to Back, right sides together, and sew 19.5 cm with a 1.5 cm allowance. Front and Back each carry the overlay basted on: handle the two layers as one. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: press open and zigzag each allowance.
   Why: Nothing has to be sewn before this seam; it is done now, while its pieces are easiest to reach. Ivory crepe is a woven that frays: a straight seam, with each cut edge zigzagged.

8. Sleeve underarm
   Fold Sleeve WRONG sides together and pin its two edges. Sew 35.8 cm, 0.6 cm from the cut edge. Trim to 0.3 cm, press the seam to one side, fold the cloth right sides together on the seam and press. Sew again 0.9 cm from the fold: this is the stitching line, and the first allowance is closed inside. Stop 7.0 cm above the wrist and backstitch: the rest of the seam, 7.0 cm of its 42.8 cm, is the opening of Cuff. Turn its two allowances under twice and stitch them. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: French seam: the allowances are closed inside the seam.
   Why: Nothing has to be sewn before this seam; it is done now, while its pieces are easiest to reach. The cuff laps, so it needs an opening; leaving the end of this seam open gives one without cutting the sleeve. Ivory chiffon is sheer and frays: a French seam hides the allowance, which would show through any other finish.

9. Cuff seam
   Sleeve: run two rows, 0.4 and 0.8 cm from the cut edge, 4 mm straight stitch, between match points 4 and 5, leaving long threads. Pull the bobbin threads to gather 40.0 cm to 22.0 cm (1.82 to 1) and spread the gathers evenly. Pin Cuff to Sleeve, right sides together, and sew 22.0 cm with a 1.0 cm allowance, gathered side up. Match points 4 and 5 meet their own numbers. Cuff is longer than the seam by its lap, which stays free past the opening. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: none: trim the allowances to 0.6 cm and clip the curves; the seam ends up inside.
   Why: Sleeve underarm closes this edge into a ring, so it is sewn in the round. The edge is gathered before it is joined, so the fullness can be spread evenly between the match points. The allowances are closed in between two layers, so they cannot fray out and need only to lie flat.

10. Cuff ends
   Fold Cuff along its fold line, right sides together, and stitch across each end with a 1.0 cm allowance. Trim, turn right side out and press. Turn under the 1.0 cm allowance of the free long edge, 24.0 cm, and stitch it down over the seam from the right side, so the seam's allowance is closed in. The pattern says: sew the ends right sides together before turning; two snaps on the overlap. Repeat on the other one.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: none: every edge is closed inside.
   Why: Cuff seam ends on this line and has to be sewn before the line crosses it. The ends are closed after the long seam, so that seam's allowance can be pressed inside before the piece is shut.

11. Waist front
   Peplum front: run two rows, 0.4 and 0.8 cm from the cut edge, 4 mm straight stitch, between match points 6 and 7, leaving long threads. Pull the bobbin threads to gather 33.5 cm to 18.6 cm (1.8 to 1) and spread the gathers evenly. Pin Front to Peplum front, right sides together, and sew 18.6 cm with a 1.5 cm allowance, gathered side up. Match points 6 and 7 meet their own numbers. Front and Peplum front each carry the overlay basted on: handle the two layers as one. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: trim both allowances to 0.6 cm and zigzag them together.
   Why: The dart on this line (Front waist dart) is closed first. The edge is gathered before it is joined, so the fullness can be spread evenly between the match points. A gathered or eased seam cannot be pressed open; the woven cloth frays, so the edges are zigzagged.

12. Waist back
   Peplum back: run two rows, 0.4 and 0.8 cm from the cut edge, 4 mm straight stitch, between match points 8 and 9, leaving long threads. Pull the bobbin threads to gather 31.7 cm to 17.6 cm (1.8 to 1) and spread the gathers evenly. Pin Back to Peplum back, right sides together, and sew 17.6 cm with a 1.5 cm allowance, gathered side up. Match points 8 and 9 meet their own numbers. Back and Peplum back each carry the overlay basted on: handle the two layers as one. Repeat on the other side. The pattern lists "waist" as an edge to finish (hem, or join a skirt). Nothing is left of it: the whole edge is inside this seam and the one before.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: trim both allowances to 0.6 cm and zigzag them together.
   Why: The dart on this line (Back waist dart) is closed first. The edge is gathered before it is joined, so the fullness can be spread evenly between the match points. A gathered or eased seam cannot be pressed open; the woven cloth frays, so the edges are zigzagged.

13. Peplum side
   Pin Peplum front to Peplum back, right sides together, and sew 16.0 cm with a 1.5 cm allowance. Peplum front and Peplum back each carry the overlay basted on: handle the two layers as one. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: press open and zigzag each allowance.
   Why: Nothing has to be sewn before this seam; it is done now, while its pieces are easiest to reach. Ivory crepe is a woven that frays: a straight seam, with each cut edge zigzagged.

14. Peplum centre back
   Pin the two Peplum back pieces, right sides together, and sew 16.0 cm with a 1.5 cm allowance. Peplum back carries the overlay basted on: handle the two layers as one.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: press open and zigzag each allowance.
   Why: Nothing has to be sewn before this seam; it is done now, while its pieces are easiest to reach. Ivory crepe is a woven that frays: a straight seam, with each cut edge zigzagged.

15. Sleeve into the armhole
   Pin Front and Back to Sleeve, right sides together, and sew 43.2 cm with a 1.0 cm allowance. Match points 1, 2 and 3 meet their own numbers. Ease 2.5 cm of cap between match points 1 and 3: run one row of 4 mm stitches in the cap's allowance there, draw it up until the cap fits the armhole without a pleat, and sew with the sleeve up. The sleeve goes in the round: turn the sleeve right side out, put it inside the armhole of the body turned wrong side out, underarm seam to side seam. Front and Back each carry the overlay basted on: handle the two layers as one. Repeat on the other side.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: trim both allowances to 0.6 cm and zigzag them together.
   Why: Shoulder ends on this line and has to be sewn before the line crosses it. Side closes this edge into a ring, so it is sewn in the round. Sleeve underarm closes this edge into a ring, so it is sewn in the round. The cap has 2.5 cm of ease, 2 cm or more, which needs the armhole closed to shape it. A gathered or eased seam cannot be pressed open; the woven cloth frays, so the edges are zigzagged.

16. Peplum hem
   Press 0.5 cm to the wrong side, then 2.0 cm more, so the cut edge is inside: 65.2 cm on each half. Stitch close to the inner fold. Peplum front and Peplum back each carry the overlay basted on: handle the two layers as one. The pattern says: double-turned hem, straight stitch.
   Stitch: straight stitch, 2.5 mm.
   Seam finish: none: the cut edge is inside the double turn.
   Why: Peplum side ends on this line and has to be sewn before the line crosses it. Peplum centre back ends on this edge. The hem is done after every seam that ends on it. A double turn closes the cut edge in, because the cloth frays.

17. Centre back: the opening
   The opening is 41.0 cm, the whole seam. Back carries the overlay basted on: handle the two layers as one. On each edge turn the 1.5 cm allowance to the wrong side along the stitching line, zigzag its cut edge and stitch it down. Fold the facing's end in level with the edge and catch it by hand. Sew 17 hooks to the inside of the right-hand edge and 17 eyes to the left-hand edge, so the two edges meet. From the top of the seam they sit at 0.6, 3.1, 5.6, 8.1, 10.6, 13.1, 15.6, 18.1, 20.6, 23.1, 25.6, 28.1, 30.6, 33.1, 35.6, 38.1, 40.6 cm. Each place is a marked cross on the pattern pieces.
   Stitch: straight stitch, 2.5 mm, for the edges; the hardware by hand, with doubled thread.
   Seam finish: zigzag the cut edge of each turned allowance.
   Why: After neck facing: the hardware is sewn through the finished edge. The closure is last: it is sewn through finished edges, over the facing. Hooks and eyes because zippers and buttonholes are avoided; one every 2.5 cm keeps a close edge from gaping (ordinary practice, not measured).

NOTES
- Stitch lengths, the distance of gathering and basting rows from the edge, and the spacing of hooks and snaps are ordinary practice, not measurements of this cloth. Try each on a scrap first.
```

## Demo B

```
Knit top block, demo: instructions

CUT
Main: Black viscose jersey
- Front, ruched: cut 1 on the fold; grain arrow parallel to the selvedge.
- Back: cut 1 on the fold; grain arrow parallel to the selvedge.

BEFORE SEWING
- Equipment: a regular sewing machine with straight stitch, zigzag and, for knits, a stretch stitch or a twin needle. Nothing else is needed.
- Print at 100 % and measure the test square before cutting.
- Copy every match-point number, dart, drill hole and placement cross from the paper to the cloth before lifting the paper.
- Black viscose jersey: Heavy for its thickness, so a long piece grows as it hangs. Does not run: edges may stay raw.
- Black viscose jersey: use a ballpoint or stretch needle.

SEW
1. Shoulder
   Pin Back to Front, ruched, right sides together, and sew 23.2 cm with a 1.5 cm allowance. Match point 3 meets its own number. Repeat on the other side.
   Stitch: stretch stitch, or a zigzag 1 mm wide and 2.5 mm long.
   Seam finish: none: leave the allowances as cut.
   Why: Nothing has to be sewn before this seam; it is done now, while its pieces are easiest to reach. Black viscose jersey is a knit: a straight stitch would break when the seam stretches. Its card says it does not run, so the allowances need no finish.

2. Side
   Front, ruched: run two rows, 0.4 and 0.8 cm from the cut edge, 4 mm straight stitch, between match points 1 and 2, leaving long threads. Pull the bobbin threads to gather 50.8 cm to 37.6 cm (1.35 to 1) and spread the gathers evenly. Cut clear elastic and mark 37.6 cm on it, the finished length of the seam. Sew it into the allowance with the seam, stretched to nothing more than flat, so the gathers cannot drop. The project's notes ask for this. Pin Back to Front, ruched, right sides together, and sew 37.6 cm with a 1.5 cm allowance, gathered side up. Match points 1 and 2 meet their own numbers. Repeat on the other side.
   Stitch: stretch stitch, or a zigzag 1 mm wide and 2.5 mm long.
   Seam finish: none: leave the allowances as cut.
   Why: Nothing has to be sewn before this seam; it is done now, while its pieces are easiest to reach. The edge is gathered before it is joined, so the fullness can be spread evenly between the match points. Black viscose jersey is a knit: a straight stitch would break when the seam stretches. Its card says it does not run, so the allowances need no finish.

3. Neckline
   Turn the 1.0 cm allowance to the wrong side once, 21.7 cm on each half, and stitch it from the right side. Black viscose jersey does not run, so this edge may also stay raw: then cut the 1.0 cm allowance off. The pattern says: turn under and zigzag, or leave raw.
   Stitch: twin needle, or a zigzag.
   Seam finish: none: the cut edge of the turned allowance stays raw.
   Why: Shoulder ends on this line and has to be sewn before the line crosses it. A knit edge has to stretch: a twin needle or a zigzag stretches with it, and one turn keeps the edge thin.

4. Armhole
   Turn the 2.0 cm allowance to the wrong side once, 56.1 cm on each half, and stitch it from the right side. Black viscose jersey does not run, so this edge may also stay raw: then cut the 2.0 cm allowance off. The pattern says: turn under and zigzag.
   Stitch: twin needle, or a zigzag.
   Seam finish: none: the cut edge of the turned allowance stays raw.
   Why: Shoulder ends on this line and has to be sewn before the line crosses it. Side ends on this edge. A knit edge has to stretch: a twin needle or a zigzag stretches with it, and one turn keeps the edge thin.

5. Hem
   Turn the 2.0 cm allowance to the wrong side once, 42.3 cm on each half, and stitch it from the right side. Black viscose jersey does not run, so this edge may also stay raw: then cut the 2.0 cm allowance off. The pattern says: twin needle or zigzag.
   Stitch: twin needle, or a zigzag.
   Seam finish: none: the cut edge of the turned allowance stays raw.
   Why: Side ends on this line and has to be sewn before the line crosses it. A knit edge has to stretch: a twin needle or a zigzag stretches with it, and one turn keeps the edge thin.

NOTES
- No closure is set: the garment is pulled on. Check that every opening passes the widest part it goes over, by measurement.
- Stitch lengths, the distance of gathering and basting rows from the edge, and the spacing of hooks and snaps are ordinary practice, not measurements of this cloth. Try each on a scrap first.
```
