# Draper operations, as text

First draft. Every change to a pattern is one **step**, and every step can be written as one line:

```
slash-spread piece=front from=waist@6 to=armhole@8 amount=3
```

A chat session writes steps; on `/draper` they go into **project, "Add steps from a chat"**. They are done in order. If one cannot be done, the page
stops there and says why; the ones before it stay. The page writes its own edits the same way, pencil included, and "copy the steps" gives them back.

A design is its block and its steps. When the block is corrected, the same steps are done again on the new one. So write steps
that will still make sense on a slightly different block: prefer places on edges (`side@5`) to coordinates where you can.

`draper/steps.js` is the one place these are defined. The gate runs the example at the end, and fails if the tables here and the
code name different operations.

## How to write one

- `operation name=value name=value`, one step to a line. The order of the values does not matter.
- Lengths are **centimetres**, angles degrees. x grows to the right and y **down**, on the piece's own axes.
- A name with a space or one of `= @ : , / #` in it goes in double quotes: `name="lower back"`.
- After `#` the line is a comment. Empty lines, a leading `1.` or `-`, and a code fence are ignored.

| Value | Written | Means |
|---|---|---|
| place on an edge | `side@5` | 5 cm along the edge `side`, from the end the outline reaches first (its `from`) |
| | `side` | its middle |
| a corner | `point:underarm` | |
| nearest place | `12.5,30` | the place on the outline nearest to x, y |
| a dart, where a cut may end in one | `dart:waist_dart` | |
| a point | `12.5,30` | x, y |
| points | `0,10/20,10` | with `/` between. As `line=`, the straight cut through the first two, right across the piece |
| edge of a piece | `front/side` | for pairing |

An operation that cuts an edge names the second part `side_2` and a new stretch between them `side_gap`. To know the names after a few
steps, copy the pattern from the page.

## Operations there are

Values in brackets can be left out.

### Outline

| Step | Values | Does |
|---|---|---|
| `move-point` | `piece point to` | Moves a corner or a dart point. Curve handles beside it go along. |
| `add-point` | `piece at [name]` | A corner on an edge. The outline stays the same. |
| `delete-point` | `piece point` | A corner: the two edges become one. A dart's point or mouth corner: closes the dart. Says which seams it broke. |
| `curve` | `piece edge` | Bends a straight edge, or straightens a curved one. |
| `pull-handle` | `piece edge end to` | Pulls a curve handle out of the edge's `from` or `to` end, to a point. |
| `move-handle` | `piece edge i to` | Moves handle number `i`, counted from 0 along the edge. |
| `delete-handle` | `piece edge i` | Puts a handle away. With both gone the edge is straight. |

### Slash

| Step | Values | Does |
|---|---|---|
| `slash-spread` | `piece from to amount [hold]`, or `line` for `from to` | Cuts right across and moves the sides apart, parallel. Negative overlaps them. `hold` names an edge on the side that stays. |
| `pivot` | `piece open hinge opening [angle hold as apex]` | Cuts from `open` to `hinge` and swings one side about the hinge. `as=dart` with `apex` makes the opening a dart. |

### Darts

| Step | Values | Does |
|---|---|---|
| `move-dart` | `piece dart to [fraction backOff hold as name]` | Transfers a dart. `fraction=0.5` moves half. `as=open` leaves the opening as fullness and not a dart. |
| `open-dart` | `piece at apex width [name]` | Takes a dart out of an edge. |
| `close-dart` | `piece dart [into]` | Lets a dart out. With `into`, folds it away and opens there instead. |
| `true-dart` | `piece dart [match]` | Makes the legs one length: `average`, `from` or `to`. |

### Pieces and seams

| Step | Values | Does |
|---|---|---|
| `split` | `piece from to [through names titles seam sa]`, or `line` for `from to` | Cuts a piece in two and pairs the cut as a seam. |
| `merge` | `seam [id name]` | Makes one piece of two along their seam. |
| `pair` | `a b [id ease swap]` | Makes a seam: `a=front/side b=back/side`, or `b=mirror`. Edges that follow on are joined with `+`: `a=front/waist_centre+waist_side`. `ease` is how much longer b is. `swap=yes` turns b round. |
| `unpair` | `seam` | Removes the pairing. The edges stay. |
| `swap-ends` | `seam` | Turns side b round. |
| `true-seam` | `seam [match at]` | Makes the sides fit, keeping the length of `a`, `b` or `average`, and smooths across the ends. |
| `gather` | `seam ratio` | Side b is gathered into side a and is meant to be `ratio` times as long. It does not change the pieces: spread them for it. |
| `match-point` | `seam at [b name]` | A numbered match point, `at` cm along side a. On b it falls at `b` cm, or at the same share of the way. |
| `closure` | `seam kind [spacing from to why]` | The seam opens: `hooks`, `snaps`, `lacing`, or `zipper` with `why="…"`. Marks each place, in cm from the seam's top. |
| `allowance` | `piece width [edge]` | Seam allowance of an edge, or of the whole piece. |

### New pieces

A new piece is laid to the right of the others. Its edges and corners have fixed names, given here, so a later step can pair them.

| Step | Values | Does |
|---|---|---|
| `rect` | `piece width height [fold cut fabric name sa grain]` | A rectangle: a peplum, a band, a tie. Edges `top right bottom left`, corners `nw ne se sw`. `fold=left` (or `right top bottom`) puts that edge on the fold, so the piece is half of what is cut. `grain=length`, `cross` or `bias`. |
| `flounce` | `piece inner depth [sweep fold cut fabric name sa]` | A ring or part of one, from the length of its inner edge and its depth. `sweep=360` is a full circle, `180` a half circle. `fold=yes` drafts half of it on the fold; a full circle has to be. Edges `inner end_b outer end_a`. |
| `cuff` | `piece length depth blank [overlap cut fabric name sa]` | A cuff or band. `blank=folded`: one piece twice the depth, with its fold line drawn. `blank=face`: the face only, cut again for the inside. It has to be said which. `overlap` adds a lap for snaps or hooks. Edges `top` (sewn on), `overlap_top`, `right bottom left`. |
| `sleeve` | `piece front back length wrist [ease height cut fabric name sa]` | A set-in sleeve drafted to two armholes: `front=front/armhole back=back/armhole`. The cap is as long as the armholes plus `ease` (2 cm when left out), and the ease is stored on the seam. `height` is the cap height; left out, a third of the armhole. Makes the cap seam and the underarm seam, three match points, and a lengthen/shorten line. Edges `cap_back cap_front underarm_front wrist underarm_back`. |
| `facing` | `piece edges width [as name fabric cut sa]` | A facing for one edge or several that follow on (`edges=neck`): the strip of the piece within `width` of them. It is paired with the edge it faces. Edges: the faced ones, then `end_b inner end_a`. |
| `lining` | `piece [as ease shorter]` | The piece again in fabric `lining`, less its facing; hem 2 cm shorter; `ease` is a pleat at the centre. |
| `interfacing` | `piece [edges width as]` | Interfacing for the whole piece, or a strip `width` wide (2.5) along `edges`. |
| `traced-piece` | `piece points [curve name grain long sa inset cut fabric]` | A piece from an outline traced in cm (the trace tab writes this). `curve`: points, counted from 0, that start a curved stretch. `inset`: seam allowance the paper includes; the outline moves in by it. Without `grain` it is assumed along `long` (x or y) and flagged. |
| `blank` | `piece as` | Says what a cuff or band is: `as=face` or `as=folded`. |
| `copy-piece` | `piece as [name fabric cut]` | The same outline again as a new piece: an overlay, a lining, a sleeve taken from a block. Its seams are not copied. |
| `delete-piece` | `piece` | Removes a piece, and the seams and finishes it was in. |

### Marks inside a piece

| Step | Values | Does |
|---|---|---|
| `lengthen-line` | `piece line [name]` | A lengthen/shorten line across the piece, trimmed to the outline. Every bodice piece has one. |
| `lengthen` | `piece by [on]` | Makes the piece `by` cm longer at its lengthen/shorten line (negative: shorter). Everything past the line moves; edges that cross it are redrawn between their ends, and a dart that crosses it gets longer. `on` names the line when there are several. |
| `drill` | `piece at [name]` | A drill hole: a pocket corner, a placement. Dart points get one without being asked, 1.3 cm inside the tip. |

### The rest

| Step | Values | Does |
|---|---|---|
| `ease` | `seam amount` | How much longer side b is meant to be, in cm. |
| `finish` | `edges method [id]` | Edges that are hemmed, bound, faced or left raw: `edges=front/hem,back/hem method="twin needle"`. They get a step in the sewing order. |
| `note` | `text [about] [choice]` | Writes a decision, or a remark, into the list of steps. It changes nothing in the pattern. `about` is what was decided and `choice` the answer taken: `note about=taste-ease choice=close text="How much ease. Chosen: close. 6 cm at the bust."`. `choice=-` takes the answer back, and the question is open again. Every taste choice made on the page is written this way, so the history says what was chosen and what it costs, and undo takes it back. |
| `rename` | `name [piece]` | Names a piece, or the pattern. |
| `replace` | | A whole pattern was pasted. The page writes this one; it cannot be typed. Nothing of the block comes through it. |

## Operations still to be made

The names are proposals. The page refuses them today.

| Step | For |
|---|---|
| `smooth piece=front from=point:shoulder_tip to=point:underarm` | One smooth curve over a line of short edges, after a slash |
| `after seam=hem steps=side` | Fixing the order of two steps |
| `ease-body width=-10%` | Ease on a whole block, across the body only |
| `pleat piece=skirt at=waist@8 depth=3` | A pleat with its fold lines |
| `collar piece=collar neck=front/neck,back/neck stand=3 fall=5` | A collar drafted to a neckline |
| `pocket piece=front at=6,30 width=12 depth=14` | A patch pocket and its placement |

## Example: Demo B

From the knit block in `tools/draper/demos/demo-b-boat-neck-top.json` to a boat-neck top with flutter sleeves cut in one with the body and a
front ruched into the back. **Every number is an example**, on PLACEHOLDER measurements. It shows the vocabulary; it is not the finished draft.

```steps
# The boat neck: out along the shoulder, and up at the centre
move-point piece=front point=neck_point to=10.5,1.305
move-point piece=back point=neck_point to=10.5,1.305
move-point piece=front point=cf_neck to=0,3.8
move-point piece=back point=cb_neck to=0,2.6
move-handle piece=front edge=neck i=0 to=5,3.8
move-handle piece=front edge=neck i=1 to=9.4,2.9
move-handle piece=back edge=neck i=0 to=5,2.6
move-handle piece=back edge=neck i=1 to=9.2,2.1
# The sleeve, in one with the body
add-point piece=front at=armhole@9 name=sleeve_under
add-point piece=back at=armhole@9 name=sleeve_under
curve piece=front edge=armhole
curve piece=back edge=armhole
curve piece=front edge=armhole_2
curve piece=back edge=armhole_2
move-point piece=front point=shoulder_tip to=32,10
move-point piece=back point=shoulder_tip to=32,10
move-point piece=front point=underarm to=20,26
move-point piece=back point=underarm to=20,26
move-point piece=front point=sleeve_under to=28.5,22.5
move-point piece=back point=sleeve_under to=28.5,22.5
pull-handle piece=front edge=armhole_2 end=from to=25,22
pull-handle piece=back edge=armhole_2 end=from to=25,22
pull-handle piece=front edge=armhole_2 end=to to=20.3,23
pull-handle piece=back edge=armhole_2 end=to to=20.3,23
# The flutter
pivot piece=front open=armhole@6.5 hinge=shoulder@11 opening=5 hold=centre_front
pivot piece=back open=armhole@6.5 hinge=shoulder@11 opening=5 hold=centre_back
# The ruched front: longer, then gathered into the back
slash-spread piece=front line=-5,51/40,51 amount=4.4
slash-spread piece=front line=-5,43/40,43 amount=4.4
slash-spread piece=front line=-5,35/40,35 amount=4.4
gather seam=side ratio=1.35
match-point seam=side at=2 b=2
match-point seam=side at=35.6 b=48.8
match-point seam=shoulder at=11
# Allowances and names
allowance piece=front edge=armhole width=2
rename piece=front name="Front, ruched"
```

What it gives, and what is left:

- Both seams walk. The front side seam is 50.8 cm gathered into 37.6 cm, between match points 1 and 2.
- The neck is 43.4 cm round and has to pass a head of 56 cm: 29 % stretch. The viscose jersey card gives 60 % across, the test jersey 50 %.
- The sleeve edge has two corners where the flutter was opened. That needs `smooth`.
- The clear elastic is only in the project's notes.

## Example: Demo A

`tools/draper/demos/demo-a-steps.txt` drafts the peplum blouse from the bodice block of `demo-a-peplum-blouse.json`: a sleeve with its cap ease, a folded
cuff with a lap, two gathered peplum pieces, neck facings and the lace overlay pieces. Every seam walks, every gathered seam has its ratio and a match
point at each end of the gathers on both pieces. The gate runs it (`tools/draper/verify-mega.mjs`, A).
