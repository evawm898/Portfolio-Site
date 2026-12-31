// scene/studio-room.js — SCENE 4's room: the camera, the furniture list and the
// perch graph. DOM-free, so the gate runs every rule in Node.
//
// THE ROOM IS MEASURED OFF A PHOTOGRAPH OF THE REAL BAY (docs/studio-scene.md,
// "Against the photograph"): three EQUAL facets turned 34 degrees from one
// another, set back behind a straight reveal; one-over-one sashes; a ceiling of
// three metres twenty and a deep stepped cornice; a low sill. Everything is in
// CENTIMETRES in one world frame:
//
//   x  left (-) to right (+), 0 on the room's centre line
//   y  up, 0 on the floor
//   z  depth, 0 at the front of the room, growing AWAY from the viewer;
//      the back wall is at z = BACK_Z and the bay pushes out past it.
//
// ONE PROJECTION, OWNED HERE. A plain pinhole camera on the centre line, looking
// down +z: screen x = cx + F (x - camX)/(z - camZ), screen y = horizon -
// F (y - camY)/(z - camZ). Every mark — the room, the furniture, the cats, the
// dev overlay and the click hit-test — goes through `view.p`, so a cat's paw
// drawn on a sill is on the sill that was drawn.
//
// THE FURNITURE LIST IS DATA. Each item is a list of primitive parts (box,
// cylinder, disk) and the drawing walks the list; adding a piece of furniture
// is a row here, never a new draw call. The PERCH GRAPH is data too: nodes are
// walkable surfaces with an extent, a height and a facing, and edges are typed
// traversals with a declared rise and run. A cat reaches a surface by walking
// edges and in no other way — see studio-cats.js.

export const ROOM = {
  halfW: 200,          // side walls at x = +/-200
  backZ: 380,          // the back wall plane, either side of the bay
  openX: 139,          // half the bay's opening in that plane
  // THE BAY, left to right: the wall line its windows stand in. The opening's
  // sides run straight back 39 cm (the reveal) before the first facet turns.
  bay: [[-139, 419], [-54, 477], [54, 477], [139, 419]],
  crownY: 300,         // the cornice's foot
  ceilY: 322,
  crownOut: 23,        // how far the cornice stands into the room at the ceiling
  // A WINDOW, in every facet alike: one sash over one, meeting at half height
  win: { glass: 37, casing: 10, y0: 62, y1: 266, meet: 162, head: 278 },
  sillY: 60,           // the sill's walkable top
  // how far the sill reaches in from the wall. In the real room it is a narrow
  // stool; it is deepened here so a cat can stand and turn on it
  sillDepth: 25,
  sillThick: 3.2,
  heaterY: 20,         // the baseboard radiator, round every wall
};

export const CAMERA = { x: 0, y: 136, z: -145 };

// The composition is designed at 16:10 and COVERS the viewport (it bleeds off
// the short side rather than letterboxing), so a phone in portrait sees the
// middle of the room and a wide monitor sees all of it.
const DESIGN_ASPECT = 1.6;

export function createView(w, h) {
  const designW = Math.max(w, h * DESIGN_ASPECT);
  const designH = designW / DESIGN_ASPECT;
  const F = designW * 0.752;    // a phone's main lens, held sideways
  const cx = w / 2;
  const horizon = h / 2 - designH * 0.043;
  const view = {
    w, h, F, cx, horizon,
    // world -> screen; s is pixels per centimetre at that depth.
    p(x, y, z) {
      const d = Math.max(1, z - CAMERA.z);
      const s = F / d;
      return { x: cx + (x - CAMERA.x) * s, y: horizon - (y - CAMERA.y) * s, s };
    },
    scaleAt(z) { return F / Math.max(1, z - CAMERA.z); },
  };
  return view;
}

// ---------------------------------------------------------------- geometry --
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
const norm = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
// The inward normal of a left-to-right bay segment: into the room.
const inward = (d) => [d[1], -d[0]];

/** A left-to-right wall polyline offset into the room by `off`, mitred at the
 *  joints, whichever way each one turns. */
export function offsetPath(P, off) {
  const segN = [];
  for (let i = 0; i < P.length - 1; i++) segN.push(inward(norm(sub(P[i + 1], P[i]))));
  return P.map((p, i) => {
    if (i === 0) return [p[0] + segN[0][0] * off, p[1] + segN[0][1] * off];
    if (i === P.length - 1) { const n = segN[i - 1]; return [p[0] + n[0] * off, p[1] + n[1] * off]; }
    const a = segN[i - 1], b = segN[i];
    const m = norm([a[0] + b[0], a[1] + b[1]]);
    const k = off / Math.max(0.2, dot(m, a));
    return [p[0] + m[0] * k, p[1] + m[1] * k];
  });
}

export const bayOffset = (off) => offsetPath(ROOM.bay, off);

/** The whole wall's plan, from beside the viewer round the bay and back. */
export function wallPlan(z0 = -60) {
  const { halfW: X, backZ: B, openX: O, bay } = ROOM;
  return [[-X, z0], [-X, B], [-O, B], ...bay, [O, B], [X, B], [X, z0]];
}

/** Distance from a point to the bay's wall line, and where along it. */
export function bayProject(x, z) {
  const P = ROOM.bay;
  let best = { d: Infinity, s: 0, seg: 0, t: 0 };
  let acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    const ab = sub(b, a), L = len(ab);
    const t = Math.max(0, Math.min(1, dot(sub([x, z], a), ab) / (L * L)));
    const q = [a[0] + ab[0] * t, a[1] + ab[1] * t];
    const d = len(sub([x, z], q));
    if (d < best.d) best = { d, s: acc + t * L, seg: i, t };
    acc += L;
  }
  return best;
}

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// ---------------------------------------------------------------- furniture --
// One row per piece; `lamp` marks one that is lit (see LAMPS). A part is one of:
//   { kind:'box',  x0,x1, y0,y1, z0,z1 }
//   { kind:'cyl',  x,z, r, y0,y1 }               a vertical cylinder
//   { kind:'turned', x,z, profile:[[y,r],...] }  a turned column
//   { kind:'limb', pts:[[x,y,z],...], r:[...] }  a tapering leg
//   { kind:'panel', polys:[[[x,y,z],...],...], rim } a cut, bent board; `rim`
//                                                is the edge that catches light
//   { kind:'extrude', x0,x1, profile:[[z,y],...] } a side profile pulled across
//                                                in x, clockwise from its foot
// `tone` names a colour ramp in studio-draw.js. Every part carries the box it
// fills (`bb`), which is what the painter's order reasons with. `node` names the
// perch the piece carries, so a cat standing on it is drawn after it.
const boxOf = (pts, r = 0) => {
  const lo = [0, 1, 2].map(k => Math.min(...pts.map(p => p[k])) - r), hi = [0, 1, 2].map(k => Math.max(...pts.map(p => p[k])) + r);
  return { x0: lo[0], x1: hi[0], y0: lo[1], y1: hi[1], z0: lo[2], z1: hi[2] };
};
const limb = (pts, r, tone, more = {}) => ({ kind: 'limb', pts, r, tone, bb: boxOf(pts, Math.max(...r) * 0.5), ...more });
const turned = (x, z, profile, tone) => {
  const R = Math.max(...profile.map(q => q[1])), ys = profile.map(q => q[0]);
  return { kind: 'turned', x, z, r: R, profile, tone, bb: { x0: x - R, x1: x + R, y0: Math.min(...ys), y1: Math.max(...ys), z0: z - R, z1: z + R } };
};
const cyl = (x, z, r, y0, y1, tone, more = {}) => ({ kind: 'cyl', x, z, r, y0, y1, tone, bb: { x0: x - r, x1: x + r, y0, y1, z0: z - r, z1: z + r }, ...more });
const extrude = (x0, x1, profile, tone, more = {}) => ({ kind: 'extrude', x0, x1, profile, tone,
  bb: { x0, x1, y0: Math.min(...profile.map(q => q[1])), y1: Math.max(...profile.map(q => q[1])), z0: Math.min(...profile.map(q => q[0])), z1: Math.max(...profile.map(q => q[0])) }, ...more });

const TABLE = { x: 0, z: 418, r: 27, y: 66 };
const CHAIR = { x: 56, z: 408, r: 20, y: 45, turn: 0.5 };
const CHAISE = { x0: 137, x1: 198, z0: 236, z1: 372, y: 40 };
const SIDE = { x: -183, z: 332, r: 16, y: 58 };

export const FURNITURE = [
  { id: 'table', node: 'table', z: TABLE.z, parts: table(TABLE) },
  { id: 'chairL', node: 'chairL', z: CHAIR.z, parts: chair(-CHAIR.x, CHAIR.z, -1) },
  { id: 'chairR', node: 'chairR', z: CHAIR.z, parts: chair(CHAIR.x, CHAIR.z, +1) },
  { id: 'chaise', node: 'chaise', z: 300, parts: chaise(CHAISE) },
  { id: 'sideTable', z: SIDE.z, parts: sideTable(SIDE) },
  { id: 'tableLamp', z: SIDE.z - 0.5, lamp: 'table', parts: tableLamp(SIDE) },
  { id: 'floorLamp', z: 377, lamp: 'floor', parts: floorLamp() },
];

// THE TWO LAMPS, one on each side of the room and at different heights: where the
// bulb is, how wide the light opens above and below it (the tangent of the angle
// the shade lets out), how much comes through its sides, how far it carries, and
// how strong it is. The tall one's shade is thin, and washes the wall of pictures.
export const LAMPS = [
  { id: 'table', x: SIDE.x, y: SIDE.y + 38, z: SIDE.z, up: 0.92, down: 1.35, side: 0.28, reach: 70, power: 1.42 },
  { id: 'floor', x: 174, y: 151, z: 356, up: 1.05, down: 1.5, side: 0.50, reach: 90, power: 1.62 },
];

// THE ART, AS DATA. Each piece is a rectangle on a side wall: which wall, where
// along it (z) and how high (y), what frames it, how wide its mat is, and which
// of a few brushed ideas is in it. A later session makes one of these answer a
// click, so each has a name and nothing else knows how many there are.
export const ART = [
  { id: 'above-lamp', wall: -1, z: [306, 356], y: [124, 190], frame: 'gilt', mat: 6, idea: 'hills' },
  { id: 'beside-lamp', wall: -1, z: [268, 296], y: [138, 176], frame: 'woodDark', mat: 4, idea: 'stem' },
  { id: 'tall', wall: 1, z: [288, 334], y: [104, 172], frame: 'woodDark', mat: 7, idea: 'stem' },
  { id: 'over-tall', wall: 1, z: [292, 332], y: [180, 208], frame: 'gilt', mat: 3, idea: 'hills' },
  { id: 'upper-middle', wall: 1, z: [250, 280], y: [152, 194], frame: 'gilt', mat: 4, idea: 'vessel' },
  { id: 'lower-middle', wall: 1, z: [246, 280], y: [106, 144], frame: 'wood', mat: 5, idea: 'blocks' },
  { id: 'wide', wall: 1, z: [192, 240], y: [122, 158], frame: 'woodDark', mat: 5, idea: 'water' },
  { id: 'small-high', wall: 1, z: [210, 240], y: [168, 206], frame: 'wood', mat: 4, idea: 'branch' },
];

// A TILT-TOP TEA TABLE: a painted round top on a turned column and three
// curved feet.
function table({ x, z, r, y }) {
  const foot = (deg) => {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const path = [[2, 13], [6, 15.5], [11, 14.5], [16, 9], [20, 4], [24, 2.2], [27, 2]];
    return limb(path.map(([d, h]) => [x + c * d, h, z + s * d]), [3, 2.7, 2.2, 1.8, 1.7, 1.9, 2.3], 'woodDark');
  };
  return [
    foot(150), foot(32), foot(-76),
    turned(x, z, [[10, 3.2], [13, 4], [16, 3.6], [19, 2.9], [20, 4.2], [22, 4.4], [23, 3], [25, 3.6], [29, 4.6], [31, 4], [32, 3], [33, 4.3], [35, 4.3], [36, 3], [40, 3.3], [52, 2.8], [55, 2.7], [56, 4], [57.5, 4], [58, 3], [63, 5]], 'woodDark'),
    cyl(x, z, r, y - 2.6, y, 'lacquer', { inlay: true }),
  ];
}

// A FLOWER-BACKED CHAIR at (cx, cz), facing the table: `side` -1 sits on the
// table's left, its back on its own left. The back is one bent board standing
// round the outer rim of a round seat, cut as a flower between two leaves: it
// is laid out on a cylinder (s along the bend, y up) and wrapped.
function chair(cx, cz, side) {
  const { r, y: seat } = CHAIR;
  const wrap = (s, y) => {
    // the chair is turned a little out from the table, so its back shows us
    // its face
    const R = r - 1.2 + 0.13 * (y - seat), a = s / R - CHAIR.turn;
    return [cx + side * R * Math.cos(a), y, cz - R * Math.sin(a)];
  };
  const lobe = (s0, y0, q, n = 22) => Array.from({ length: n }, (_, i) => { const a = -i / n * Math.PI * 2; return [s0 + q * Math.cos(a), y0 + q * Math.sin(a)]; });
  const lobes = [[-9, 68.5, 6.6], [9, 68.5, 6.6], [-7.2, 78, 6.6], [7.2, 78, 6.6], [0, 82.5, 6.8]];
  const flower = [
    ...lobes.map(([s, y, q]) => lobe(s, y, q)),
    [[-3.4, seat - 1], [-3, 56], [-8, 64], [-9, 78], [0, 84], [9, 78], [8, 64], [3, 56], [3.4, seat - 1]],
  ];
  // the flower's rim: each lobe's own arc where no other lobe covers it
  const rim = lobes.map(([s, y, q], k) => lobe(s, y, q, 40).filter(([a, b]) => lobes.every(([s2, y2, q2], j) => j === k || Math.hypot(a - s2, b - y2) > q2 - 0.1) && b > 63));
  // a leaf: up the outside of the board, curling to a tip, hollow inside
  const leaf = (sg) => {
    const c = [[15, seat - 2], [21, 50], [24.5, 58], [25, 67], [22.5, 74], [19, 78.5], [16.6, 79.5], [15.8, 76], [15.6, 69], [14.4, 61], [11, 53.5], [6, 48], [4, seat - 2]];
    return c.map(([s, y]) => [sg * s, y]);
  };
  const board = (polys, rims) => {
    const P = polys.map(poly => poly.map(([s, y]) => wrap(s, y)));
    return { kind: 'panel', polys: P, rim: rims.filter(q => q.length > 2).map(q => q.map(([s, y]) => wrap(s, y))), tone: 'wood', bb: boxOf(P.flat()) };
  };
  // s runs toward the viewer as it grows
  const leg = (dx, dz) => limb([[cx + dx * 10.5, seat - 3, cz + dz * 10.5], [cx + dx * 14.5, 1.4, cz + dz * 14.5]], [2.1, 1.7], 'woodDark');
  return [
    leg(-1, 1), leg(1, 1), leg(-1, -1), leg(1, -1),
    board([leaf(-1)], [leaf(-1).slice(1, 8)]),
    board(flower, rim),
    cyl(cx, cz, r, seat - 3.4, seat, 'wood'),
    board([leaf(1)], [leaf(1).slice(1, 8)]),
  ];
}

// A SMALL ROUND SIDE TABLE against the left-hand wall, for the lamp. Not a perch.
function sideTable({ x, z, r, y }) {
  const leg = (deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return limb([[x + c * 6, y - 3, z + s * 6], [x + c * 9, y * 0.5, z + s * 9], [x + c * 13, 1, z + s * 13]], [1.7, 1.4, 1.2], 'woodDark'); };
  return [leg(75), leg(195), leg(-45), cyl(x, z, r, y - 2.6, y, 'wood')];
}
// a lamp with a turned foot and a drum shade; and a tall one, its pole coming up
// from behind the chaise and leaning out over the end of it. (The foot of the
// tall one is behind the chaise and is not drawn.)
function shade(x, z, y0, y1, r0, r1) { return turned(x, z, [[y0, r0], [y1, r1]], 'shade'); }
function tableLamp({ x, z, y }) {
  return [
    turned(x, z, [[y, 6.5], [y + 1.6, 6.5], [y + 2.6, 3], [y + 7, 6.2], [y + 13, 8.4], [y + 19, 6.4], [y + 24, 2.6], [y + 27, 1.6], [y + 31, 1.3]], 'lacquer'),
    shade(x, z, y + 28, y + 50, 16, 11),
  ];
}
function floorLamp() {
  return [
    limb([[181, 30, 377], [181, 100, 376], [180, 128, 372], [177, 140, 363], [174, 141, 356]], [1.3, 1.2, 1.1, 1.1, 1], 'woodDark'),
    shade(174, 356, 139, 163, 17, 11.5),
  ];
}

// A SMALL CHAISE against the right-hand wall: a frame on short feet, a
// cushion, a scrolled end toward the bay and a low back along the wall.
function chaise({ x0, x1, z0, z1, y }) {
  const feet = [];
  for (const x of [x0 + 5, x1 - 5]) for (const z of [z0 + 6, z1 - 8]) feet.push(limb([[x, 12, z], [x, 5, z], [x, 0.8, z]], [2.8, 2, 1.4], 'woodDark'));
  const arc = (cz, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cz + r * Math.cos(a), cy + r * Math.sin(a)]; });
  return [
    ...feet,
    extrude(x0 + 1, x1, [[z0 + 2, 11], [z0 + 1, 17], [z0 + 2, 21], [z1 - 1, 21], [z1, 11], [z1 - 40, 13], [z0 + 40, 13]], 'woodDark'),
    // the scrolled end: up from the frame, over in a roll, back down
    extrude(x0 + 1, x1, [[z1 - 18, 20], [z1 - 17, 38], [z1 - 15, 52], ...arc(z1 - 9.5, 60, 8.5, 200, -40, 14), [z1 - 4, 46], [z1 - 3, 20]], 'uph'),
    // the low back, falling away toward the viewer
    extrude(x1 - 8, x1, [[z0 + 12, 36], [z0 + 26, 43], [z0 + 50, 48.5], [z0 + 84, 54], [z1 - 18, 61], [z1 - 16, 36]], 'uphDark'),
    // the cushion, its front edge rolled
    extrude(x0, x1 - 7, [[z0 + 3, 20.5], ...arc(z0 + 7, y - 7, 7, 200, 90, 8), [z1 - 17, y], [z1 - 17, 20.5]], 'uph', { seat: true }),
  ];
}

// ---------------------------------------------------------------- the graph --
// A node's `area` is where the cat's ROOT (the ground point under its body
// centre) may stand, already inset from the surface edge so paws stay on it.
// Kinds:
//   rect   { x0,x1, z0,z1 }
//   disk   { x, z, r }
//   ledge  { path:[[x,z],...] }   a centreline the root walks along
//   poly   { pts:[[x,z],...] }    the floor
// `facing` is the heading (radians, atan2(dz, dx)) a cat settles toward when
// nothing else decides it; null means "keep whatever it arrived with".
// `comfy` marks a surface a cat will fall asleep on.

const SILL_LINE = bayOffset(12.5);

export const NODES = {
  floor: {
    id: 'floor', y: 0, comfy: false, facing: null,
    area: { kind: 'poly', pts: [[-184, 188], [184, 188], [184, 212], [124, 212], [124, 420], [50, 450], [-50, 450], [-124, 420], [-124, 366], [-184, 366]] },
    // somewhere not under the table or a chair to settle on
    avoid: [{ x0: -124, x1: 124, z0: 372, z1: 460 }, { x0: -200, x1: -158, z0: 306, z1: 380 }],
  },
  chairL: { id: 'chairL', y: CHAIR.y, comfy: true, facing: -Math.PI / 2, area: { kind: 'rect', x0: -62, x1: -48, z0: 402, z1: 414 } },
  chairR: { id: 'chairR', y: CHAIR.y, comfy: true, facing: -Math.PI / 2, area: { kind: 'rect', x0: 48, x1: 62, z0: 402, z1: 414 } },
  table: { id: 'table', y: TABLE.y, comfy: false, facing: null, area: { kind: 'disk', x: TABLE.x, z: TABLE.z, r: 11 } },
  chaise: { id: 'chaise', y: CHAISE.y, comfy: true, facing: Math.PI, area: { kind: 'rect', x0: 150, x1: 176, z0: 254, z1: 334 } },
  sill: { id: 'sill', y: ROOM.sillY, comfy: true, facing: null, area: { kind: 'ledge', path: SILL_LINE, ends: 27 } },
};

// EDGES. `launch` is where the root stands to go (null for the floor: derived
// from the standoff law at route time), `land` is where the FOREPAWS come down.
// rise and run are DERIVED from those and declared alongside, so a row cannot
// say one thing and do another — the gate re-derives both.
//   up      a gathered jump
//   down    a step-off and drop
//   across  a near-level step over a gap: the forepaws step onto the far
//           side and the hind paws follow onto the near edge; the settle
//           walks them the rest of the way on
//
// The standoff law: launched from the floor, the forepaws gather STANDOFF_K x
// rise short of the target's near edge, so a high jump is taken from further
// back. Off furniture the source's own edge decides the standoff.
export const STANDOFF_K = 0.42;
export const FORE_TOE_U = 12;   // forepaws ahead of the root, standing
export const HIND_TOE_U = -12;
export const BODY_SPAN = FORE_TOE_U - HIND_TOE_U;

const E = (id, from, to, type, launch, land, aim) => ({ id, from, to, type, launch, land, aim: aim || null });

const RAW_EDGES = [
  // floor <-> chairs, taken diagonally over the seat's open side (a jump
  // straight into the room's depth reads as a column from behind)
  E('floor>chairL', 'floor', 'chairL', 'up', null, [-62, 412], { edge: [-36, 389.1] }),
  E('chairL>floor', 'chairL', 'floor', 'down', [-53, 410], [-14, 377]),
  E('floor>chairR', 'floor', 'chairR', 'up', null, [62, 412], { edge: [36, 389.1] }),
  E('chairR>floor', 'chairR', 'floor', 'down', [53, 410], [14, 377]),
  // chairs <-> table, across the short gap
  E('chairL>table', 'chairL', 'table', 'up', [-50, 411], [2, 411]),
  E('table>chairL', 'table', 'chairL', 'down', [-10, 411], [-62, 411]),
  E('chairR>table', 'chairR', 'table', 'up', [50, 411], [-2, 411]),
  E('table>chairR', 'table', 'chairR', 'down', [10, 411], [62, 411]),
  // chairs <-> sill, the centre facet, taken obliquely so the body fits on it
  E('chairL>sill', 'chairL', 'sill', 'up', [-50, 412], [-12, 474]),
  E('sill>chairL', 'sill', 'chairL', 'down', [-18, 464], [-62, 406]),
  E('chairR>sill', 'chairR', 'sill', 'up', [50, 412], [12, 474]),
  E('sill>chairR', 'sill', 'chairR', 'down', [18, 464], [62, 406]),
  // table <-> sill, nearly level, and on the slant: a cat is as long as the
  // sill is deep
  E('table>sill', 'table', 'sill', 'across', [-12, 425], [19, 456]),
  E('sill>table', 'sill', 'table', 'across', [27, 464.5], [3, 440.5]),
  // a straight drop off the table
  E('table>floor', 'table', 'floor', 'down', [6, 427], [-34, 372]),
  // floor <-> chaise, from its open side
  E('floor>chaise', 'floor', 'chaise', 'up', null, [170, 285], { edge: [137, 285] }),
  E('chaise>floor', 'chaise', 'floor', 'down', [151, 300], [104, 300]),
  // chaise <-> sill, round the opening's corner to the right facet
  E('chaise>sill', 'chaise', 'sill', 'up', [150, 334], [98, 436]),
  E('sill>chaise', 'sill', 'chaise', 'down', [104, 424], [154, 322]),
  // floor <-> sill directly, the left facet: legal, high, and dispreferred
  E('floor>sill', 'floor', 'sill', 'up', null, [-94.8, 445.5], { edge: [-95.1, 418.7] }),
  E('sill>floor', 'sill', 'floor', 'down', [-95, 433], [-97, 378]),
];

/** The floor's launch spot for an edge, from the standoff law. */
export function standoffLaunch(edge, k = STANDOFF_K) {
  const rise = NODES[edge.to].y - NODES[edge.from].y;
  const [ex, ez] = edge.aim.edge;
  const d = norm(sub(edge.land, edge.aim.edge));
  const back = k * rise + FORE_TOE_U;
  return [ex - d[0] * back, ez - d[1] * back];
}

export const EDGES = RAW_EDGES.map((e) => {
  const launch = e.launch || standoffLaunch(e);
  const d = sub(e.land, launch);
  const rise = NODES[e.to].y - NODES[e.from].y;
  return {
    ...e,
    launch,
    heading: Math.atan2(d[1], d[0]),
    rise,
    run: len(d),
    kind: e.type,
  };
});

export const edgeById = (id) => EDGES.find(e => e.id === id) || null;

// ------------------------------------------------------------ node helpers --
export function ledgeLength(path) {
  let L = 0;
  for (let i = 0; i < path.length - 1; i++) L += len(sub(path[i + 1], path[i]));
  return L;
}

export function ledgeAt(path, s) {
  let acc = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const L = len(sub(path[i + 1], path[i]));
    if (s <= acc + L || i === path.length - 2) {
      const t = Math.max(0, Math.min(1, (s - acc) / L));
      const a = path[i], b = path[i + 1];
      return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, heading: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    acc += L;
  }
  const p = path[path.length - 1];
  return { x: p[0], z: p[1], heading: 0 };
}

export function ledgeProject(path, x, z) {
  let best = { d: Infinity, s: 0 }, acc = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], ab = sub(b, a), L = len(ab);
    const t = Math.max(0, Math.min(1, dot(sub([x, z], a), ab) / (L * L)));
    const d = Math.hypot(x - (a[0] + ab[0] * t), z - (a[1] + ab[1] * t));
    if (d < best.d) best = { d, s: acc + t * L };
    acc += L;
  }
  return best;
}

/** Is (x, z) somewhere the cat's root may stand on this node? */
export function rootAllowed(nodeId, x, z, slack = 0) {
  const n = NODES[nodeId], a = n.area;
  switch (a.kind) {
    case 'rect': return x >= a.x0 - slack && x <= a.x1 + slack && z >= a.z0 - slack && z <= a.z1 + slack;
    case 'disk': return Math.hypot(x - a.x, z - a.z) <= a.r + slack;
    case 'ledge': {
      const pr = ledgeProject(a.path, x, z);
      const L = ledgeLength(a.path);
      return pr.d <= 8 + slack && pr.s >= a.ends - 4 - slack && pr.s <= L - a.ends + 4 + slack;
    }
    case 'poly': return pointInPoly(x, z, a.pts);
    default: return false;
  }
}

/** Is (x, z) on the SURFACE itself (where a paw may rest)? Looser than root. */
export function onSurface(nodeId, x, z) {
  switch (nodeId) {
    case 'floor': return (Math.abs(x) < 195 && z > 0 && z < 372 && Math.hypot(x - SIDE.x, z - SIDE.z) > SIDE.r) || (z >= 372 && z < 452 && bayProject(x, z).d > 14 && Math.abs(x) < 128);
    case 'chairL': return Math.hypot(x + CHAIR.x, z - CHAIR.z) <= CHAIR.r + 0.5;
    case 'chairR': return Math.hypot(x - CHAIR.x, z - CHAIR.z) <= CHAIR.r + 0.5;
    case 'table': return Math.hypot(x - TABLE.x, z - TABLE.z) <= TABLE.r;
    case 'chaise': return x >= CHAISE.x0 && x <= CHAISE.x1 - 8 && z >= CHAISE.z0 + 2 && z <= CHAISE.z1 - 18;
    // in the bay, within sillDepth of the wall, behind the back wall's plane
    case 'sill': return bayProject(x, z).d <= ROOM.sillDepth && z >= ROOM.backZ && Math.abs(x) <= ROOM.openX;
    default: return false;
  }
}

/** A rest spot on a node near (x, z), with the heading a cat would settle to. */
export function restSpot(nodeId, x, z, heading) {
  const n = NODES[nodeId], a = n.area;
  if (a.kind === 'ledge') {
    const L = ledgeLength(a.path);
    const pr = ledgeProject(a.path, x, z);
    const s = Math.max(a.ends, Math.min(L - a.ends, pr.s));
    const q = ledgeAt(a.path, s);
    // along the ledge, whichever way the cat is already more nearly facing
    const h = Math.cos(heading - q.heading) >= 0 ? q.heading : q.heading + Math.PI;
    return { x: q.x, z: q.z, heading: h, s };
  }
  if (a.kind === 'rect') {
    return { x: Math.max(a.x0, Math.min(a.x1, x)), z: Math.max(a.z0, Math.min(a.z1, z)), heading };
  }
  if (a.kind === 'disk') {
    const d = Math.hypot(x - a.x, z - a.z);
    const k = d > a.r ? a.r / d : 1;
    return { x: a.x + (x - a.x) * k, z: a.z + (z - a.z) * k, heading };
  }
  // floor: stay where you are unless that is under the furniture
  for (const b of n.avoid || []) {
    if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return { x, z: b.z0 - 6, heading };
  }
  return { x, z, heading };
}

/** A path for the root across one node, from a point to a point. */
export function nodePath(nodeId, from, to) {
  const a = NODES[nodeId].area;
  if (a.kind !== 'ledge') return [from, to];
  const p0 = ledgeProject(a.path, from[0], from[1]);
  const p1 = ledgeProject(a.path, to[0], to[1]);
  const pts = [from];
  const n = Math.max(2, Math.ceil(Math.abs(p1.s - p0.s) / 8));
  for (let i = 1; i < n; i++) {
    const q = ledgeAt(a.path, p0.s + (p1.s - p0.s) * i / n);
    pts.push([q.x, q.z]);
  }
  pts.push(to);
  return pts;
}

// ------------------------------------------------------------ route finding --
// Dijkstra over the graph. A jump costs more the higher it goes and that cost
// grows faster than the rise, which is what makes the two-stage route (floor
// -> chair -> sill) cheaper than the one high jump most of the time. `jitter`
// perturbs each edge's cost per plan, so "most of the time" is not "always".
export function jumpCost(edge) {
  const r = Math.abs(edge.rise) / 30;
  if (edge.type === 'up') return 0.8 + 0.8 * Math.pow(r, 2.5);
  if (edge.type === 'down') return 0.8 + 0.5 * r * r;
  return 0.9;
}

export function route(fromNode, toNode, { blocked = [], jitter = null } = {}) {
  if (fromNode === toNode) return [];
  const dist = new Map([[fromNode, 0]]);
  const prev = new Map();
  const open = new Set([fromNode]);
  while (open.size) {
    let u = null, best = Infinity;
    for (const n of open) if (dist.get(n) < best) { best = dist.get(n); u = n; }
    open.delete(u);
    if (u === toNode) break;
    for (const e of EDGES) {
      if (e.from !== u) continue;
      if (blocked.includes(e.to)) continue;
      const c = jumpCost(e) * (jitter ? jitter(e) : 1);
      const nd = best + c;
      if (nd < (dist.has(e.to) ? dist.get(e.to) : Infinity)) {
        dist.set(e.to, nd); prev.set(e.to, e); open.add(e.to);
      }
    }
  }
  if (!prev.has(toNode)) return null;
  const legs = [];
  for (let n = toNode; n !== fromNode; n = prev.get(n).from) legs.unshift(prev.get(n));
  return legs;
}
