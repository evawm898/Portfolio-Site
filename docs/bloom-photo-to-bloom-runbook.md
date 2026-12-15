# Photo to bloom: the runbook

The short path from a new flower photo to a validated subset design and its sidecar.
The full record is `docs/bloom-photo-to-bloom-discovery.md` §7–§20; read this runbook first.
Checked against the code on Dec 15. Where the long doc and the code disagree, the code
wins; see "Corrections" at the end.

## Quick reference

| stage | what the file gains | held by |
|---|---|---|
| 1 globals | `controls`: the 46 global schema rows | V1 V2 V3 V5; W1 W2 |
| 2 per-layer | `scopeLayers: "ON"`; `overrides.layers[].offsets` `petalLength` / `petalWidth` / `petalTilt`; `values` `petalCurlMode` / `petalSpineCurve` | V4 V7; W1 W2 |
| 3 outline | `petalOutlineMode: "CURVE"` + `petalOutlineCurve` (global or layer `values`); `sepalOutlineMode` / `sepalOutlineCurve` | V1 V3 (hidden controls); W2 (lifted point) |
| 4 cup / curl | layer `offsets` `petalCup` / `petalSpineCurl` (deltas on the global) | V8; W2 W4; told CUP CLAMPED / FOLD LIMIT |
| 5 ring | layer `values.layerRing` | V9; W2; told HUB GROWN |
| 6 petal count | layer `values.layerPetalCount` | V10; W2 |

Schema owner: `SCHEMA`, `LAYER_SCHEMA`, `SCHEMA_VERSION` (6) in `tools/bloom-photo-census.mjs`.

## 1. Inputs

- **Photos:** one FRONT (face-on or three-quarter) and, if possible, one SIDE. A single
  photo works. A side photo beats a word answer for the profile (§10.2: two of three).
- **Ask the user** only when a value is low confidence AND changes the result a lot. At
  most three questions before the first render. The bank is §3 of the long doc.
  - Q-profile (flat / bowl / cup / globe): only when NO side photo is attached.
  - Q-scale: only when the proportions look wrong at the default 35 mm `petalLength`.
- **Do not commit the photos.** Eva's set carries stock watermarks (her ruling, Nov 4).
  Keep stripped copies (`convert -strip`) in the scratchpad. Commit only the subset, the
  sidecar and a placeholder sheet. Ask before committing any new photo.

## 2. The stages, in the ruled order

Each stage starts from the previous stage's last version and changes nothing else.
Skip a stage the photo shows nothing for.

1. **Globals.** Sets `controls` from the 46 rows (structure, outline law, form, centre, sepals).
   - Bites: a control HIDDEN under the design being built is not applied and is told
     `hidden` (fails V1 V2 V3 V5), e.g. `fringeDepth` with no fringe.
   - Off-schema controls warn W1. `varianceSize` > 0.25 or `varianceForm` > 0.5 warns W2.
   - Measure: whole-flower h:w, and the hub-to-flower ratio for a disc flower.
2. **Per-layer.** `scopeLayers: "ON"` under `placement` RADIAL or SPIRAL, plus `overrides.layers`.
   - Bites: Per-layer ON HIDES `layerSize` and `layerTilt`. Drop both. A layer that does not
     own its length and tilt falls back to the default ramp (0.72, 12), so **every layer
     must own length and tilt**. A zero offset counts as owning.
   - An offset is added to the global: the layer's value is global + offset.
   - `layer` is 0-based in the file. Layer 0 is the OUTER whorl (the page calls it Layer 1).
   - A drawn spine (`petalCurlMode: "CURVE"`, `petalSpineCurve` mode `single`): positive y curls in.
   - A layer's ring follows its owned width (ring = R0 × own width / global width) unless
     it owns a ring (stage 5). Own the width (offset 0 is fine) or the ring on every layer.
   - Measure: closed-body h:w (the inner half of the layers).
3. **Outline.** `petalOutlineMode: "CURVE"` and a curve `{ mode, points }` (`symmetric` or
   `two-sided`; points are `[along, half-width]`, both fractions of the petal length; last point `[1, 0]`).
   - Bites: CURVE hides the law. **Drop `petalBaseTaper`, `petalTipTaper`, `petalTipShape`,
     `petalTipEnd`, the lobes (`lobe*`) and the fringe (`fringe*`).** Naming one fails.
   - A curve with the mode left at LAW is hidden too. A point the build lifts to the
     print floor warns W2: raise it and re-run.
4. **Per-layer cup and curl.** `petalCup` and `petalSpineCurl` in a layer's `offsets`.
   - Bites: these are DELTAS. The layer does not own them. Effective = global + offset,
     clamped to the registry range (W2 says so).
   - A curl delta on a layer drawn on a CURVE spine builds nothing: V8, a fail.
   - Cup from about 0.5 up reads `CUP CLAMPED` at the tip (told, fine); below the nib it
     warns W4. Effective cup 1.2 can fold a petal at its root, which nothing here checks.
   - Measure: closed-body h:w. Curl moves it; cup moves it by under 0.01.
5. **Ring.** `values.layerRing` on a layer entry: a FRACTION of the hub ring R0, range
   0.10–2.00. It replaces the derived ring. Past 1 the hub grows (told HUB GROWN).
   - Bites: never write `layerRing` in `controls` (the slider is a view; W1).
   - Measure: closed-body h:w (lotus 1.161 → 1.413 against the photo's ≈ 1.45).
6. **Petal count.** `values.layerPetalCount` on a layer entry: an INTEGER 3–40 that
   replaces the global `petalCount` for that whorl. Off-grid or out of range is snapped and told.
   - Bites: fewer feet shrink R0, so every ring (owned ones too) moves with a count edit.
   - Between whorls of different counts the inner whorl starts half its own pitch over.
     Sepals follow the OUTER whorl's count. If every whorl has one count, use `petalCount`.

Stages 2, 4, 5 and 6 are inert (V7) with Per-layer OFF, or under CONTINUOUS or FAN.

## 3. File formats

Both live in `docs/photo-to-bloom/eva-set/<flower>/` (fixed in `tools/bloom-photo-s2.mjs`):
`<flower>-vN.subset.bloom-design.json` and `<flower>-vN.bloom-photo.json`.

**The subset** is an ordinary `bloom-design` v1 envelope naming only some controls.
`readNewDesign` (`bloom-file.js`) composes it over DEFAULTS and reads it with the normal reader.

```json
{ "format": "bloom-design", "version": 1,
  "controls": { "petalCount": 5, "layerCount": 4, "petalWidth": 28, "petalTilt": 45,
                "petalSpineCurl": 60, "petalCup": 1, "scopeLayers": "ON" },
  "overrides": { "layers": [
    { "layer": 2,
      "offsets": { "petalLength": 5, "petalTilt": 15, "petalWidth": -4, "petalCup": 0.2, "petalSpineCurl": 20 },
      "values": { "layerRing": 0.66, "layerPetalCount": 5 } } ] } }
```

(Trimmed from `lotus-v12`. The real file owns length and tilt on all four layers.)

**The sidecar** is `bloom-photo` version 1. It carries no schema version (that is 6, in
the census tool). Nothing in it is ever applied.

```json
{ "format": "bloom-photo", "version": 1,
  "design": "lotus-v12.subset.bloom-design.json",
  "designSha256": "<sha256 of the subset's bytes>",
  "photos": [ { "id": "p1", "role": "three-quarter", "name": "lotus/front" }, { "id": "p2", "role": "side", "name": "lotus/side" } ],
  "questions": [ { "id": "Q-profile", "asked": "...", "answer": "Closed globe / bud",
                   "resolves": ["petalTilt", "petalSpineCurl", "layerTilt"] } ],
  "controls": { "petalCount": { "value": 5, "confidence": "low", "source": "photo",
                                "question": null, "photos": ["p1"] } },
  "layers": [ { "layer": 2, "whorl": "the petals that wrap the bud",
    "offsets": {
      "petalLength": { "offset": 5, "value": 40, "confidence": "low", "source": "photo", "photos": ["p1", "p2"], "reading": "..." },
      "petalCup": { "offset": 0.2, "value": 1.2, "kind": "delta", "global": { "value": 1, "confidence": "medium" },
                    "confidence": "medium", "source": "photo", "photos": ["p1", "p2"], "reading": "..." } },
    "values": { "layerRing": { "value": 0.66, "confidence": "low", "source": "photo", "photos": ["p2"], "reading": "..." } } } ],
  "unmapped": [ { "feature": "colour, veining", "nearest": "nothing", "photos": ["p1", "p2"] } ],
  "revisedFrom": { "design": "lotus-v11.subset.bloom-design.json", "why": "...", "changes": {},
                   "layerChanges": [ { "layer": 2, "field": "values.layerPetalCount", "from": null, "to": 5 } ] } }
```

Sidecar rules, as `bloom-photo-s2.mjs --check` enforces them (S1–S7):

- S1 format, version, `design` is the subset's file name. S2 the sha matches.
- S3 `controls` names EXACTLY the subset's controls, values equal; confidence `low` /
  `medium` / `high`; source `photo` or `answer`. S4 an `answer` names an asked question.
- S5 every cited photo id is declared; a `photo` source cites at least one.
- S6 every version after the first has `revisedFrom` naming the previous file; `changes`
  is EXACTLY the composed difference (`{from, to}` per control) and `layerChanges` exactly
  the layer-field difference (`null` where absent). A first version has no `revisedFrom`.
- S7 `layers` mirrors the subset's layer entries exactly. An offset records `offset` and
  `value` (composed global + offset). A cup or curl offset adds `kind: "delta"` and
  `global: { value, confidence }` (`"default"` if the subset leaves the global unset).
  Every layer field cites a photo. No `layers` when the subset has none.

## 4. The validator

```bash
npm i --no-save three@0.161.0 playwright-core      # once per container
export CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium
node tools/bloom-photo-census.mjs                 # schema line; exits 2 if the census is invalid
node tools/bloom-photo-s2.mjs --check             # every sidecar vs its subset; Node only
node tools/verify-bloom-photo-subset.mjs <file.subset.bloom-design.json> [...]
```

The validator loads each file AS A NEW DESIGN on the real page, onto a deliberately dirty
page. A pass looks like this (real output, about 20 s for two files):

```
PASS  lotus-v12.subset.bloom-design.json — loaded, 9 of 9 named controls applied, 0 notes
        told (page read-out, not a warning): CUP CLAMPED at u 0.9993, asked radius 0.333 mm, drawn 0.750 mm — ...; 28 rows on 4 of 4 parts
PASS  waterlily-v6.subset.bloom-design.json — loaded, 16 of 16 named controls applied, 0 notes, 1 warning(s)
        warn W2: outside the photo schema's own range: outline point(s) LIFTED to the print floor by the build: ...

PHOTO-SUBSET VALIDATOR: PASS
```

Clauses (any one fails the file):

- **V0** the reader did not refuse the file (envelope, version, JSON).
- **V1** zero notes on the page's load record (clamped, snapped, unknown, hidden, ...).
- **V2** the page reads back DEFAULTS plus the file's values on every control.
- **V3** every control the file names is shown on the page.
- **V4** the page's scopes are exactly the file's (none if it has none).
- **V5** the status line says the load was clean.
- **V6** no page error.
- **V7** every layer entry reaches a petal (builder's `layersLive`, `scopedLayers`, `keptLayers`).
- **V8** no spine-curl delta on a layer drawn on a CURVE spine.
- **V9** every `layerRing` is the ring the build placed (clamped to range); no unnamed ring is owned.
- **V10** every `layerPetalCount` is the count built and the azimuths emitted; other whorls emit the global.

Warnings (listed apart, never change the exit code):

- **W1** something off the photo schema: a control, a layer offset, a layer value, or any petal / tier / strand entry.
- **W2** outside a range: a narrowed schema range, an owned or delta sum past the registry
  range, a lifted outline point, a ring past 0.10–2.00, a count off-grid or past 3–40.
- **W4** the cup's fold clamp binds below the petal's nib. (W3 is retired: it is V8.)

TOLD lines (printed, never judged): `CUP CLAMPED`, `FOLD LIMIT`, `HUB GROWN`.

Exit codes: 0 pass (warnings included), 1 any clause fired, 2 nothing to do.

```bash
node tools/verify-bloom-photo-subset.mjs --self                    # 39 fixtures + 2 spawned exit-code legs
node tools/verify-bloom-photo-subset.mjs --self --save /tmp/base.json
node tools/verify-bloom-photo-subset.mjs --negative-control --base /tmp/base.json --mutant=<id>
node tools/verify-bloom-photo-subset.mjs --wrap <old dry-run .subset.json>   # no-envelope files only
```

`--negative-control` runs 9 page mutants and 3 validator mutants, one at a time against
a saved base. It is only needed after changing the validator.

**CI:** validating YOUR subset and `bloom-photo-s2.mjs --check` are NOT in CI; run them by
hand. Only the validator's `--self` (F16 of the design-file gate) and the census run in
`bloom-panel.yml`.

## 5. Checklist for a new photo

1. Get the photos; strip them into the scratchpad. Make `docs/photo-to-bloom/eva-set/<flower>/`.
2. Read the front photo. If there is no side photo, ask Q-profile. Ask Q-scale only if needed.
3. Write `<flower>-v1` (globals only) and its sidecar. List what the bloom cannot build in `unmapped`.
4. Compute the sha and paste it into the sidecar: `sha256sum <subset file>`.
5. Run `--check`, then the validator on the file. Fix until PASS with 0 notes. Read every warning.
6. If there is a side photo, write v2 from it. Record `revisedFrom` and question `outcome`s.
7. Render and measure (below). Write ONE render-feedback version per stage, no more.
8. Move to the next stage only when this one passes and the user has ruled on the sheet.
9. Repeat 4–8 per stage. Never edit an old version; add a new one.

**Versions.** v1 front + answers, v2 + side photo, v3 one render iteration, then up to two
per later stage (reading, render iteration). Numbers may skip (the lotus has no v7). The
tools order versions by NUMBER, so v10 follows v9.

**Render and measure.** The render tool needs a camera entry for the flower: add
`<flower>: { front: { dir, up }, side: { dir, up } }` to `VIEWS` in
`tools/bloom-photo-s2.mjs`, matching the photo angles. Without it the render throws.

```bash
node tools/bloom-photo-s2.mjs <out-dir> --versions <flower>:vN[,<flower>:vM] [--sheet-bare <png>] [--sheet <png> --photos <dir>]
```

It writes `<out-dir>/<flower>-vN-front.png`, `-side.png` and `report.json`. Read
`proportions` there: `petalsHW` (whole flower height / width) and `bodyHW` (the inner half
of the layers). Example: `lotus-v12` reads `petalsHW 0.681`, `bodyHW 1.492`. Measure the
same ratios on the side photo (silhouette height / width in pixels) and compare. Commit
only the `--sheet-bare` sheet (placeholders). No pixel delta is quoted; the look is the user's call.

## 6. Known gaps and open items

- **#499 is FIXED** (`docs/bloom-small-fix-bundle-outcome.md` §3). A loaded width is now
  built. The long doc's §12 and §13.3 still call it live.
- **The outer whorls' splay is the #1 look gap** (§20.7). Lotus whole-flower h:w is 0.681
  against the photo's 1.16. It is a reading miss on per-layer tilt and spine, not a missing control.
- **Disc florets cannot be expressed** (a daisy's centre). Report them as `unmapped`. Never
  fake them with stamens.
- **Also ranked (§20.7):** the sepals' cup (`sepalCup`, off the schema); petal irregularity
  (variance, on the schema, never used); imbrication, tip features under about 1 mm and
  strap-like stamens; colour. The last four cannot be built.
- **Counts were read from 150 px crops** for lotus v12 and water lily v8. Re-reading from
  the full photos was left open (§20.8).
- **No fold or wall check** in the validator; measure by hand near cup 1.2. A sepal-like
  outer whorl stays in the petal controls (ruled, §11.8 b).
- **Pending PR (layer ring, Dec 15), not on main.** The ring gains a DERIVED FLOOR: the
  smallest ring a layer's feet fit (1.60 mm). Asking under it builds at the floor and is
  told "FLOORED". An owned ring past 1 will also PUSH the layers that own no ring out with
  the rim. Check `docs/bloom-layer-ring-outcome.md` if it exists; V9 and stage 5 may change.

## Corrections found while writing

1. **CI.** Discovery `:949` and `:1439` say no workflow's path filter names the validator.
   `.github/workflows/bloom-panel.yml:35-36` and `:53-54` name it and the census, `:95` runs
   the census, and `--self` runs as F16 (`tools/verify-bloom-design-file.mjs:869`).
2. **Counts.** `CLAUDE.md:699` says twenty-one fixtures, five page mutants and two validator
   mutants; discovery `:2871` says eight page mutants. The code has 39 fixtures, 9 page
   mutants and 3 validator mutants (`tools/verify-bloom-photo-subset.mjs:353`, `:449`, `:797`).
3. **Sidecar check.** `CLAUDE.md:712` says S1–S6. The code has S7 (`tools/bloom-photo-s2.mjs:30`, `:130`).
4. **The daisy's count.** Discovery `:2884` says "the global 13". The committed
   `daisy-v7.subset.bloom-design.json:5` has `petalCount` 11; 13 was §18.3's suggestion.
5. **#499.** Discovery `:1520` and §13.3 say the hazard is live. The fixture
   `WIDTH_REFUSED_ON_LOAD` now expects no clause (`tools/verify-bloom-photo-subset.mjs:395`).
6. **A new flower cannot be rendered as shipped.** `tools/bloom-photo-s2.mjs:69` fixes the set
   directory, `:76-80` hardcodes three flowers' cameras and `:229` throws for any other.
7. **Layer numbering.** The docs say "layer 1 included" for the ring (the page's 1-based
   name). The file's `layer` is 0-based (`tools/verify-bloom-photo-subset.mjs:423`).
