# Scene 5: the street lamp

`/scene.html?scene=5`. One lamp on a pavement, and what the dark around it holds. Three rapid clicks put the lamp out and
bring it back lit in a different world.

## Ruled by Eva (Dec 31, 2026)

- **The light**, from the static mockup: "I like the light a lot." Glow, haze, ground pool, broken reflection, snow.
- **Time of day is random**: her answer to "always night, or a day cycle?" was "Random". Built as a fourth pool of the
  reroll (night, dusk, day), with no cycle.
- From her brief: flat line art with no perspective on any object; no storm, no lightning, no controls, no text; scroll is not
  wind; the lamp performs the change; no moths in snow or by day; one accent token; Eva draws every asset.

## Chosen without a ruling (still Eva's)

| choice | value | where |
|---|---|---|
| how often | night 60 %, dusk 30 %, day 10 % | `TIMES` |
| weather shares | rain 30, clear 25, snow 25, overcast 20 | `WEATHERS` |
| what can lie under what | the table below | `GROUNDS` |
| scroll | does nothing | no `wheel` method |
| slot | 5 | `scene/registry.js` |
| the change | about 3.7 s, 0.55 s of it fully dark | `OUT`, `IN`, `BEAT` |
| moths | clear 3 to 5, overcast 6 to 9, rain 2 to 3 | `MOTHS` |
| the opening world | always night | `drawWorld` |

| | dry | wet | brick | snow-covered |
|---|---|---|---|---|
| clear | yes | yes, just after rain | yes | yes, a cold night without moths |
| overcast | yes | yes | yes | yes, no moths |
| rain | no | yes | yes, wet | no |
| snow | no | no | no | yes |

A reroll draws the weather first and always changes it, then draws a ground it allows. The lamp changes every time too.

## Two departures from the brief

- **The post's shadow.** A light on top of its own post cannot throw that post's shadow. That lamp gets soft spokes from the
  lantern's corner bars. A lantern hanging out on an arm does throw the post's shadow, away from itself.
- **"One light source."** A lamp says where its lights are, so a drawing with two lanterns is two.

## The lamp drawings

`scene/lamp-lamps.js` holds two stand-ins, `single` and `twin`. They are bars and boxes, not designs. A drawing replaces one by
filling the same record; nothing else changes, and a third lamp is one more record.

Each SVG needs named groups: `post`, `arms` (if any), `frame`, `glass`, `finials` (if any), and a small dot named `light` at each
flame. Filled outlines rather than strokes, straight-on, standing on the bottom edge.

## Files

| file | owns |
|---|---|
| `lamp-world.js` | what a reroll can draw, the triple click, the dark beat (pure) |
| `lamp-light.js` | the light, and the still picture it falls on, painted once per world and size |
| `lamp-fall.js` | rain and snow: they fall everywhere, and the light decides what is seen |
| `lamp-moths.js` | the moths: the koi's trait idea with a light for the ripple, and their own steering |
| `lamp-lamps.js` | the lamps, as data |
| `scene-lamp.js` | wiring and the per-frame drawing |

Reduced motion slows what falls and flies, and replaces the flicker with plain fades. The normal flicker stays under three flashes
a second, the threshold for photosensitive viewers.

Flagged, not resolved: scene 4's brass (`#c9a45e`) is close to this scene's lamplight.
