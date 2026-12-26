# The draper pattern format

A pattern is one JSON file. It is meant to be read and edited by hand or in a chat: lengths are centimetres, and
every point, edge, notch, dart and seam has a name. `/draper` opens it, checks it, changes it, prints it and saves it.

- Code: `draper/model.js` reads, checks and writes it. `draper/walk.js` walks the seams.
- Example: `draper/examples/bodice.json`, shown in full at the end of this page. `tools/draper/make-bodice.mjs` makes it.
- In the page: **file** tab, *copy* gives the JSON; paste an edited version back into the box and use it.

## Coordinates

- Centimetres. `x` goes right, `y` goes **down**, as on a screen.
- A piece is drawn right side up, as it lies on the fabric. Each piece has its own origin; `place` says where the piece
  sits on the table and changes nothing about the piece.
- Every outline is the **stitching line**. The cutting line is worked out from the seam allowances and is never stored.

## The file

| Key | What it is |
|---|---|
| `format`, `version` | `"draper"`, `1`. A newer version is refused, not half-read. |
| `name`, `notes` | Text. |
| `units` | `"cm"`. Required; nothing else is accepted and nothing is assumed. |
| `measurements` | Optional. Names and numbers, for reference. Nothing is computed from them. |
| `pieces` | The pieces, by id. |
| `seams` | Pairs of edges that are sewn together. |
| `finishes` | Edges that are hemmed, faced or bound. Optional. |

### A piece

| Key | What it is |
|---|---|
| `name` | The name on the print. |
| `fabric` | Text: `main`, `lining`, ... |
| `cut` | How many to cut. |
| `mirror` | `true`: the pieces are cut as mirrored pairs. |
| `fold` | The id of the edge that lies on the fold. It gets no seam allowance. |
| `sa` | Seam allowance for every edge that has none of its own. 1 when left out. |
| `place` | `[x, y]`, where the piece sits on the table. An operation that makes a piece, or cuts one in two, lays the new piece clear of the others; nothing else reads it, and the printed pattern does not. |
| `points` | Named points: `"bust_point": [9.2, 27]`. |
| `edges` | The outline, in order. |
| `darts` | Optional. |
| `grain` | Two points. |
| `marks` | Optional: `{ "id": "pocket", "at": [x, y] }`. |

### An edge

`{ "id": "neck", "from": "cf_neck", "to": "neck_point", "curve": [[4, 7.5], [6.6, 4.4]], "sa": 0.6 }`

- The edges make one closed outline: each edge starts at the point where the one before it ended, and the last ends where
  the first started. An outline passes each point once.
- No `curve` means a straight edge. `curve` holds the two handles of a cubic Bezier curve. A longer curve lists handle,
  handle, joint, handle, handle, ... so its length is 2, 5, 8, ...
- `sa` is the seam allowance of this edge only.
- `notches` is a list of `{ "id", "at" }`. `at` is centimetres along the edge **from its `from` point**. Notch ids are
  unique within a piece.

### A dart

`{ "id": "waist_dart", "edge": "waist_mouth", "apex": "bust_point" }`

The mouth of the dart is an edge of the outline, and `apex` names the point inside the piece. The legs run from the ends
of the mouth to the apex. A dart mouth is never listed in a seam or a finish: the walk steps over it, because it closes
when the dart is sewn.

### A seam

```
{
  "id": "side",
  "a": [{ "piece": "front", "edges": ["side"], "start": "underarm" }],
  "b": [{ "piece": "back", "edges": ["side"], "start": "underarm" }],
  "notches": [["fs1", "bs1"]],
  "ease": 0
}
```

- Each side is a list of **runs**. A run is one piece, its edges in walking order, and the point the walk starts from.
- **Both sides are walked from the same end of the seam.** That is what `start` settles: the outline of one piece usually
  runs the other way along the seam.
- A side with several runs crosses several pieces, one after another. A sleeve cap set into an armhole:

```
{
  "id": "armhole_seam",
  "a": [
    { "piece": "front", "edges": ["armhole"], "start": "underarm" },
    { "piece": "back", "edges": ["armhole"], "start": "shoulder_tip" }
  ],
  "b": [{ "piece": "sleeve", "edges": ["cap_front", "cap_back"], "start": "front_underarm" }],
  "ease": 2.5
}
```

- `"b": "mirror"` joins the edge to the same edge of the piece's own mirror image, as in a centre back seam.
- `notches` pairs a notch on side a with a notch on side b.
- `ease` is how much longer side b is meant to be, in cm.
- A notch whose id is a number is a numbered match point, and the number is drawn beside it, on screen and on paper. Give both sides the
  same number: `"notches": [["1", "1"]]`.
- `gather` is how many times longer side b is meant to be, such as `1.8`. Use one or the other. The ratio stays when side a changes length.
- `after` lists seams or finishes that must be sewn first. Use it only where the construction order needs correcting.
- `name` and `note` are text. The note is printed with the step.

### A finish

`{ "id": "neckline", "method": "bind or face", "runs": [ ... ] }` with the same runs as a seam side. `after` and `note`
work as on a seam.

## The seam walk

Each side is measured along the stitching line, with darts closed. A seam is flagged when:

- side b minus side a minus `ease` is more than **3 mm** either way;
- two paired notches are more than 3 mm apart, measured from the start of the seam. Where the seam has ease, the notches
  may drift by up to that ease;
- a named notch, edge or point is missing.

## The operations

Every operation takes a pattern and returns a new one with a report. The report lists every seam that matched before and
does not match now. An operation that cannot be done says why and changes nothing. They are in `draper/ops.js`.

| Operation | What happens to the seams |
|---|---|
| Move a dart (`slashPivot` with a dart) | Slashes to the dart point, closes the dart, opens it at the new place. Every seam keeps its length. |
| Slash and pivot (`slashPivot` with a hinge) | Opens the edge at the cut. That edge gets longer by the opening and is reported if it is in a seam. |
| Slash and spread (`slashSpread`) | Both cut edges get longer by the amount, or shorter if it is negative. Reported. |
| Add a dart (`openDart`) | The edge gets shorter by the width of the dart. Reported. |
| Let out a dart (`closeDart`) | The edge gets longer by the width of the dart. Reported. |
| True a dart (`trueDart`) | Makes the legs one length. |
| Split a piece (`splitPiece`) | The cut becomes a new seam with a notch. Seams and finishes over the old piece now run over both. A cut that ends in a dart takes the dart into the seam. |
| Merge two pieces (`mergePieces`) | The seam between them is gone. Other seams follow the merged piece. A `mirror` seam becomes a fold. |
| True a seam (`trueSeam`) | Matches the two lengths and smooths the edges that cross the ends of the seam. |
| Seam allowance (`addSeamAllowance`) | Sets it for an edge, a piece or the whole pattern. |

A place on an outline is `{ "edge", "at" }` in cm from the start of the edge, `{ "point" }` or `{ "xy" }`.

## What the format cannot hold

- A dart with two points (a fisheye dart), or a hole inside a piece. A piece has one outline.
- Formulas. A pattern is numbers. A different size is a different file.
- A seam allowance that changes along one edge. Split the edge instead.

## Seamly2D files

`draper/seamly.js` reads `.sm2d` and `.val` patterns and `.smis` and `.vit` measurements, and writes `.sm2d`. It was
written from the file format. No Seamly2D or Valentina source code was read or copied.

**Reading** brings the outlines, curves, seam allowances, notches, grainlines and cut quantities. Every formula is worked out once and the
result is stored. If the pattern needs a measurements file, open both files together.

- The file does not say which edges are sewn together. Pair them in the page (**check** tab) or in the JSON.
- A dart arrives as corners of the outline.
- Two lines that cross within 5 mm of their shared corner are trimmed to the crossing, and the page says which corner.
- Curves saved by versions from before about 2016 (`simple` and `path` curves) are not read. Open the pattern in
  Seamly2D, save it, and import it again.
- A piece that cannot be worked out is left out, and the page says which and why.

**Writing** gives every piece as points and curves with its allowances and grainline. Seam pairs, notches and
finishes are not written; the page says so. The file uses an older version number that Seamly2D and Valentina upgrade when
they open it.

**The unit must be in the file.** A pattern or measurements file without `<unit>` is refused.

**How it was checked.** `tools/draper/compare-valentina.mjs` runs Valentina 0.7.52 over its own sample patterns and compares 126 pieces.
Valentina's corners lie on the outline read here to 0.03 mm (median), and to 0.3 mm in all but two pieces: a sample of a bug in
Valentina, and a curve that runs 2.5 mm past its corner, which is trimmed here. The drafted points behind them agree too: 26 of 3,434 are more than 0.05 mm
apart, none of them traced to this reader.

Going the other way, 20 of the 126 have some stretch of our line more than 0.2 mm from Valentina's. In those Valentina has taken
something off the outline: a corner where a curve arrives almost level with the next line (1 to 3 mm), or a dart drawn as a slit
from the edge (centimetres). The reader keeps what was drafted. If an outline comes in crossing itself, the page says so.

A bodice written from here opened in Valentina with its stitching line within 0.05 mm. **Seamly2D itself was not available and has not
been tried.**

## The smallest pattern

```json
{
  "format": "draper",
  "version": 1,
  "name": "Square",
  "units": "cm",
  "pieces": {
    "square": {
      "name": "Square",
      "cut": 1,
      "points": { "a": [0, 0], "b": [10, 0], "c": [10, 10], "d": [0, 10] },
      "edges": [
        { "id": "top", "from": "a", "to": "b" },
        { "id": "right", "from": "b", "to": "c" },
        { "id": "bottom", "from": "c", "to": "d" },
        { "id": "left", "from": "d", "to": "a" }
      ],
      "grain": [[5, 8], [5, 2]]
    }
  },
  "seams": []
}
```

## Worked example: the basic bodice

Front and back to the waist, no sleeve, for an 88 cm bust and a 68 cm waist. What to look for:

- `front.centre_front` is the **fold**, so the front is cut once and that edge has no allowance.
- `back` is cut as a mirrored pair, and its centre back seam is `"b": "mirror"`.
- The waist is three edges on each piece: `waist_side`, the dart mouth `waist_mouth`, and `waist_centre`. The `waist`
  finish lists the first and the last and steps over the mouth.
- The shoulder of the back is 13.0 cm and the front 12.6 cm; `"ease": 0.4` says that is intended.
- The side seams are both 19.53 cm, with notch `fs1` against `bs1` 10 cm below the underarm.

```json
{
  "format": "draper",
  "version": 1,
  "name": "Basic bodice",
  "units": "cm",
  "notes": "Close-fitting bodice block, front and back, to the waist. No sleeve. Bust ease 8 cm, waist ease 4 cm.",
  "measurements": { "bust": 88, "waist": 68, "back_length": 41, "front_length": 43, "shoulder": 12.6 },
  "pieces": {
    "front": {
      "name": "Front",
      "fabric": "main",
      "cut": 1,
      "fold": "centre_front",
      "sa": 1.5,
      "place": [0, 0],
      "points": {
        "cf_neck": [0, 7.5], "neck_point": [6.8, 0], "shoulder_tip": [18.682, 4.194], "underarm": [24.5, 22], "side_waist": [23.5, 41.5],
        "dart_side": [11.7, 43], "dart_centre": [6.7, 43], "cf_waist": [0, 43], "bust_point": [9.2, 27]
      },
      "edges": [
        { "id": "neck", "from": "cf_neck", "to": "neck_point", "curve": [[4, 7.5], [6.6, 4.4]], "sa": 1 },
        { "id": "shoulder", "from": "neck_point", "to": "shoulder_tip" },
        {
          "id": "armhole",
          "from": "shoulder_tip",
          "to": "underarm",
          "curve": [[15.9, 12.3], [17.6, 21.6]],
          "sa": 1,
          "notches": [{ "id": "fa1", "at": 14 }]
        },
        { "id": "side", "from": "underarm", "to": "side_waist", "notches": [{ "id": "fs1", "at": 10 }] },
        { "id": "waist_side", "from": "side_waist", "to": "dart_side", "curve": [[20, 41.32], [15, 43]] },
        { "id": "waist_mouth", "from": "dart_side", "to": "dart_centre" },
        { "id": "waist_centre", "from": "dart_centre", "to": "cf_waist" },
        { "id": "centre_front", "from": "cf_waist", "to": "cf_neck" }
      ],
      "darts": [
        { "id": "waist_dart", "edge": "waist_mouth", "apex": "bust_point" }
      ],
      "grain": [[2.5, 36], [2.5, 14]],
      "lines": [{ "id": "lengthen", "kind": "lengthen", "a": [0, 33], "b": [23.9359, 33] }]
    },
    "back": {
      "name": "Back",
      "fabric": "main",
      "cut": 2,
      "mirror": true,
      "sa": 1.5,
      "place": [31, 2.2],
      "points": {
        "cb_neck": [0, 0], "neck_point": [7.2, -2.2], "shoulder_tip": [19.523, 1.941], "underarm": [23.5, 21], "side_waist": [22.5, 40.5],
        "dart_side": [12.6, 41], "dart_centre": [9.2, 41], "cb_waist": [1.5, 41], "shoulder_blade": [10.9, 24]
      },
      "edges": [
        { "id": "neck", "from": "cb_neck", "to": "neck_point", "curve": [[4, 0], [6.4, -0.6]], "sa": 1 },
        { "id": "shoulder", "from": "neck_point", "to": "shoulder_tip" },
        {
          "id": "armhole",
          "from": "shoulder_tip",
          "to": "underarm",
          "curve": [[17.2, 10], [17.6, 20.6]],
          "sa": 1,
          "notches": [{ "id": "ba1", "at": 13 }, { "id": "ba2", "at": 13.8 }]
        },
        { "id": "side", "from": "underarm", "to": "side_waist", "notches": [{ "id": "bs1", "at": 10 }] },
        { "id": "waist_side", "from": "side_waist", "to": "dart_side", "curve": [[19.5, 40.35], [16, 41]] },
        { "id": "waist_mouth", "from": "dart_side", "to": "dart_centre" },
        { "id": "waist_centre", "from": "dart_centre", "to": "cb_waist" },
        { "id": "centre_back", "from": "cb_waist", "to": "cb_neck" }
      ],
      "darts": [
        { "id": "waist_dart", "edge": "waist_mouth", "apex": "shoulder_blade" }
      ],
      "grain": [[4, 34], [4, 12]],
      "lines": [{ "id": "lengthen", "kind": "lengthen", "a": [1.2073, 33], "b": [22.8846, 33] }]
    }
  },
  "seams": [
    {
      "id": "shoulder",
      "a": [{ "piece": "front", "edges": ["shoulder"], "start": "neck_point" }],
      "b": [{ "piece": "back", "edges": ["shoulder"], "start": "neck_point" }],
      "ease": 0.4
    },
    {
      "id": "side",
      "a": [{ "piece": "front", "edges": ["side"], "start": "underarm" }],
      "b": [{ "piece": "back", "edges": ["side"], "start": "underarm" }],
      "notches": [["fs1", "bs1"]]
    },
    {
      "id": "centre_back",
      "a": [{ "piece": "back", "edges": ["centre_back"], "start": "cb_neck" }],
      "b": "mirror",
      "note": "A woven bodice this close needs an opening. Leave this seam open and close it with hooks and eyes."
    }
  ],
  "finishes": [
    {
      "id": "neckline",
      "method": "bind or face",
      "runs": [{ "piece": "front", "edges": ["neck"], "start": "cf_neck" }, { "piece": "back", "edges": ["neck"], "start": "neck_point" }]
    },
    {
      "id": "armhole",
      "method": "bind or face",
      "runs": [{ "piece": "front", "edges": ["armhole"], "start": "underarm" }, { "piece": "back", "edges": ["armhole"], "start": "shoulder_tip" }]
    },
    {
      "id": "waist",
      "method": "hem, or join a skirt",
      "runs": [
        { "piece": "front", "edges": ["waist_centre", "waist_side"], "start": "cf_waist" },
        { "piece": "back", "edges": ["waist_side", "waist_centre"], "start": "side_waist" }
      ]
    }
  ]
}
```

The waist dart moved to the side seam (**change** tab, *Move a dart*) closes 5 cm at the waist and opens 4.6 cm
at the side. All three seams still walk to the same lengths.
