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
| `pair` | `a b [id ease swap]` | Makes a seam: `a=front/side b=back/side`, or `b=mirror`. `ease` is how much longer b is. `swap=yes` turns b round. |
| `unpair` | `seam` | Removes the pairing. The edges stay. |
| `swap-ends` | `seam` | Turns side b round. |
| `true-seam` | `seam [match at]` | Makes the sides fit, keeping the length of `a`, `b` or `average`, and smooths across the ends. |
| `gather` | `seam ratio` | Side b is gathered into side a and is meant to be `ratio` times as long. It does not change the pieces: spread them for it. |
| `match-point` | `seam at [b name]` | A numbered match point, `at` cm along side a. On b it falls at `b` cm, or at the same share of the way. |
| `allowance` | `piece width [edge]` | Seam allowance of an edge, or of the whole piece. |

### The rest

| Step | Values | Does |
|---|---|---|
| `rename` | `name [piece]` | Names a piece, or the pattern. |
| `replace` | | A whole pattern was pasted. The page writes this one; it cannot be typed. Nothing of the block comes through it. |

## Operations still to be made

The names are proposals. The page refuses them today.

| Step | For | Needed by |
|---|---|---|
| `new-piece piece=peplum rect=90x16 cut=1` | A piece drafted from sizes: peplum, cuff, band, facing strip | Demo A |
| `sleeve piece=sleeve armhole=front/armhole,back/armhole length=60 wrist=22 cap-ease=2` | A sleeve drafted to an armhole | Demo A |
| `overlay piece=front fabric=overlay` | The same piece cut in a second fabric and basted on | Demo A |
| `lengthen-line piece=front line=0,34/20,34` | The lengthen/shorten line every bodice piece must have | both |
| `drill piece=front at=9.2,27` | Drill holes and other marks inside a piece | both |
| `ease seam=shoulder amount=0.4` | Changing the ease of a seam there is already | both |
| `smooth piece=front from=point:shoulder_tip to=point:underarm` | One smooth curve over a line of short edges, after a slash | Demo B |
| `facing piece=front edge=neck width=4` | A facing traced from an edge | |
| `copy-piece piece=front as=lining` | | |
| `finish edges=front/hem,back/hem method="twin needle"` | Hems and edges in the sewing order | both |
| `after seam=hem steps=side` | Fixing the order of two steps | |
| `delete-piece piece=back_2` | | |
| `ease-body width=-10%` | Ease on a whole block, across the body only | |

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
- No lengthen/shorten line yet, and the clear elastic is only in the project's notes.
