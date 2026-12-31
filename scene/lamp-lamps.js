// scene/lamp-lamps.js — SCENE 5's LAMPS, as data.
//
// THESE ARE STAND-INS, NOT DESIGNS: bars and boxes holding the place of the drawings
// Eva is making. A drawing replaces one by filling in the same record, and nothing
// else in the scene knows what a lamp looks like.
//
//   parts   flat outlines, back to front, as SVG path data. `kind` is 'body'
//           (the iron) or 'glass' (what lights up).
//   lights  where the flames are. One lantern is one entry, two are two.
//   bars    the lantern's corner posts as angles on the ground, for its shadow spokes.
//   post    the post's half width, for the shadow it casts when a lantern hangs
//           out to its side.
//
// Units: the origin is the foot of the post, y runs down, 1 is the frame's own unit
// (lamp-light.js, `layout`).

const rect = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
const lantern = (x, y, u) => [
  { name: 'glass', kind: 'glass', d: rect(x - u * 0.72, y - u, u * 1.44, u * 2) },
  { name: 'frame', kind: 'body', d: [rect(x - u * 0.78, y - u, u * 0.12, u * 2), rect(x + u * 0.66, y - u, u * 0.12, u * 2), rect(x - u * 0.04, y - u, u * 0.08, u * 2), rect(x - u * 0.95, y - u * 1.22, u * 1.9, u * 0.24), rect(x - u * 0.8, y + u, u * 1.6, u * 0.2)].join('') },
];
const post = (top) => ({ name: 'post', kind: 'body', d: rect(-0.0075, top, 0.015, -top) + rect(-0.019, -0.046, 0.038, 0.05) });

const SQUARE = [0.5, 2.64, 3.64, 5.78];
export const LAMPS = {
  single: {
    title: 'stand-in: one lantern', post: 0.0075, bars: SQUARE,
    lights: [{ x: 0, y: -0.535 }],
    parts: [post(-0.488), ...lantern(0, -0.535, 0.045)],
  },
  twin: {
    title: 'stand-in: two lanterns on arms', post: 0.0075, bars: SQUARE,
    lights: [{ x: -0.115, y: -0.525 }, { x: 0.115, y: -0.525 }],
    parts: [post(-0.56), { name: 'arms', kind: 'body', d: rect(-0.119, -0.446, 0.238, 0.008) + rect(-0.119, -0.482, 0.008, 0.04) + rect(0.111, -0.482, 0.008, 0.04) },
      ...lantern(-0.115, -0.525, 0.037), ...lantern(0.115, -0.525, 0.037)],
  },
};
export const LAMP_IDS = Object.keys(LAMPS);
