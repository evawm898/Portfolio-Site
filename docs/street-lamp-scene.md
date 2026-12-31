# Scene 5: the street lamp

`/scene.html?scene=5`. One lamp on a pavement, and what the dark around it holds. Three rapid clicks put the lamp out and
bring it back lit in a different world.

## Ruled by Eva (Dec 31, 2026)

- **The light**, from the static mockup: "I like the light a lot." Glow, haze, ground pool, broken reflection, snow.
- **Time of day is random**: her answer to "always night, or a day cycle?" was "Random". It is part of the reroll, with no cycle.
- **More worlds**, from the first wired preview: "add more variation in the kind of rain and in the sort of backgrounds and skies
  and the looks and feels... we can go wild with this... any kind of beautiful scene." So the skies have colour and there is a
  place behind the lamp. Both are drawn by code; the lamps are still hers to draw.
- **All of them stay, and more like the woodblock rain**: "keep them all, and add more like the woodblock rain." So there is a
  family of woodblock skies, rains and places, and rain is dealt more often.
- **No moths in rain.** "Bugs really shouldn't be showing up when it's raining." None at all, in any rain.
- From her brief: flat line art with no perspective on any object; no storm, no lightning, no controls, no text; scroll is not
  wind; the lamp performs the change; no moths in snow or by day; the lamplight is the one accent; Eva draws the lamps.

## What a reroll deals

Three clicks draw, in this order: weather, kind of rain or snow, hour, place, sky, ground, lamp. The weather, place, sky and lamp
always change. The rest is dealt from whatever has not been shown for longest, so the same rain does not come back for at least
six rains. About a third of all worlds are rain, and about half of those are woodblock prints.

| | |
|---|---|
| Rain | steady, fine drizzle, downpour, wind-driven, slow heavy drops, in curtains, sun shower |
| Woodblock rain | long lines, silk threads, crossed, an evening squall, broken lines, in ink (only on a pale sky) |
| Snow | still, big soft flakes, blowing, ice glitter, woodblock flakes |
| Also | falling blossom, falling leaves, mist, clear |
| Night | black, deep blue, milky way (with shooting stars), full moon, northern lights, low cloud over a city |
| Dusk | grey, burning sunset, rose, blue hour, storm light, woodblock (red sun) |
| Dawn and day | peach dawn, silver dawn; white sky, sun shower with a rainbow, blue day, late sun, snow sky |
| Woodblock skies | moon, plum night, grey night with an ink cloud, vermilion, jade, dawn with a red sun, ink cloud over bare paper by day |
| Places | open sky, mountains, lake with a railing and a small boat, sea, rooftops, brick wall, one old tree, bare woods, firs, meadow, viaduct with a night train |
| Woodblock places | one great mountain, a timber bridge with people crossing (umbrellas in the wet, lanterns after dark), a crooked pine, printed waves with sails, thatched roofs, reeds and herons |
| Ground | pavement, wet, brick, cobbles, boardwalk, grass, snow, flooded (a mirror) |

What goes with what is data: `GROUNDS` in `lamp-world.js` (weather and ground), `PLACES[…].under` / `.grounds` in `lamp-places.js`,
`SKIES[…].under` / `.only` / `.not` / `.rains` in `lamp-sky.js`. A sky full of stars has no rain or snow falling from it.

A woodblock sky (`block`) has the block's grain over it, a plain cut disc for a sun or moon, and mist as long flat bars. The
woodblock rains and flakes fall only under one (`on` in `lamp-fall.js`); the woodblock places stand under any sky.

## Chosen without a ruling (still Eva's)

| choice | value | where |
|---|---|---|
| hours | night 50 %, dusk 28 %, day 13 %, dawn 9 % | `TIMES` |
| weather, as it comes out | rain 34 %, clear 22, snow 15, blossom 11, mist 10, leaves 8 | `WEATHERS` |
| moths | clear and blossom 3 to 5, mist 6 to 9, leaves 1 to 3 | `MOTHS` |
| scroll | does nothing | no `wheel` method |
| slot | 5 | `scene/registry.js` |
| the change | about 3.7 s, 0.55 s of it fully dark | `OUT`, `IN`, `BEAT` |
| the opening world | always night | `createDealer` |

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
| `lamp-sky.js` | the skies: their colours, and what moves in them |
| `lamp-places.js` | what stands behind the lamp, as flat silhouettes that pale with distance |
| `lamp-prints.js` | the woodblock places |
| `lamp-land.js` | the shapes places share: hills, water, bars of mist |
| `lamp-fall.js` | rain, snow, petals and leaves: they fall everywhere, and the light decides what is seen |
| `lamp-moths.js` | the moths: the koi's trait idea with a light for the ripple, and their own steering |
| `lamp-lamps.js` | the lamps, as data |
| `lamp-kit.js` | the shared colours and small drawing tools |
| `scene-lamp.js` | wiring and the per-frame drawing |

Reduced motion slows what falls and flies, and replaces the flicker with plain fades. The normal flicker stays under three flashes
a second, the threshold for photosensitive viewers.

Flagged, not resolved: scene 4's brass (`#c9a45e`) is close to this scene's lamplight. The nav buttons are
hard to read over the palest skies, as in scenes 3 and 4.

Sheets: `docs/img/scene-lamp-light.jpg` (the first 21 worlds), `docs/img/scene-lamp-woodblock.jpg` (the woodblock family).
Pictures: `node tools/scene-lamp/shot-light.mjs <out.png> [--phone] [--dealt=<seed>]`. Check: `node tools/verify-scene-lamp.mjs`.
