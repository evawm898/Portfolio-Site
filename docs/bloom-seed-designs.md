# The four starter designs

Four finished designs. The first three were made from the controls the page already had; the lily of the valley came with
the nodding stem (`docs/bloom-nodding-stem.md`), and is not in the picture below. They are the first
entries of the design library (`docs/bloom-library.md`): open the library while it is empty and press **Add the starter
designs**.

![Front, side and three-quarter views](img/seed-designs.png)

| | exported triangles | of the 2,000,000 cap | STL | open edges | pieces | validator |
|---|---|---|---|---|---|---|
| Bone lily | 1,866,134 | 93.3% | 89.0 MB | 0 | 1 | pass |
| Ribbed bell | 316,828 | 15.8% | 15.1 MB | 0 | 1 | pass |
| Lace lotus | 219,224 | 11.0% | 10.5 MB | 0 | 1 | pass, without its lace (see below) |
| Lily of the valley | 179,466 | 9.0% | 8.6 MB | 0 | 1 | pass |

Nothing has been printed. "Pieces" is the connectedness gate's own flood fill at its 0.6 mm cell.

## What each one is, and what is missing from the idea

**Bone lily.** A headless umbel of six florets, six strap petals each, curling right back; six long coiled stamens and a
style per floret; BONE texture.
- The texture covers every part it can reach, so the stem is porous too. There is no "petals only".
- It is close to the cap because the pores use whatever room is left. Its STL takes 2.5 minutes to export on this machine.
- 0 self-crossings outside the style's three-lobed tip, whose lobes share one point by design (every style in the generator
  does this). Measured on the coarse mesh; the full-detail one was not.

**Ribbed bell.** Five petals fused into a tube for the lower quarter, lobes free and flaring, soft ribs at their
defaults, one tier of sepals, three toothed leaves on the stem.
- **It does not droop.** It was made before the stem could arch, and stands upright. Arch would tip it over now.
- **The sepals are not toothed.** Teeth exist for leaves only.
- The ribs also run over the sepals and the leaves.
- 0 self-crossings.

**Lace lotus.** The four whorls of the photo study's lotus v12 (4 / 5 / 5 / 3 petals), Voronoi lace, and twelve stamens
braided into one centre.
- **Lace cannot be limited to one whorl.** It is on for every petal or for none, so the inner petals are lace as well,
  not solid. Limiting it would be a new feature and was not added.
- Cup is 0.9 instead of v12's 1.0: at 1.0 the lace touched itself in 96 places, at 0.9 in 16, each 0.002 mm deep.
- It is the slowest to open: two builds of about 15 seconds each here, on a machine with no graphics card. The lace on
  curved petals is the cost.
- `tools/verify-bloom-photo-subset.mjs` stops with HARNESS INVALID on any cupped design that has lace (it compares the
  fold clamp's rows with the rows the lace leaves). That is a limit of the validator, not of the design, and is not fixed
  here. The lotus passes with the two lace controls taken out, and the lace version passes export and connectedness.

The validator's only other remarks are W1, "off the photo schema": the photo workflow does not use textures, umbels or
coils. They are warnings by its own rules.

## Files

- `designs/seed/source/*.subset.bloom-design.json`: written by hand, only the controls that matter.
- `designs/seed/*.bloom-design.json`: the complete files, made from the sources; what the library and the page's own Load use.
- `designs/seed/index.json`: names, pictures and the numbers above.

`node tools/bloom-seed-designs.mjs` rebuilds them, `--check` holds the committed files to their sources, `--sheet <png>`
draws the picture. `bloom-library.yml` checks that the button saves all four once and that each opens with nothing to report (P11).
