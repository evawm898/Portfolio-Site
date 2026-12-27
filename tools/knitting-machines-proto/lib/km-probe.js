// km-probe.js — runs inside the page (check-geometry.mjs and check-logic.mjs add it with addScriptTag).
//
// It is handed every 3D view as the page is about to draw it (PROBE.view in knitting-machines-3d.js) and
// measures the very meshes that would be drawn: each yarn by the centreline its tube was swept along, each
// piece of steel by its own triangles. Nothing here imports the module's own clearances (SC, YC, BED_C, its
// sdNeedle): an error in those would otherwise hide itself.
//
// Units: the scene's (mm in the needle views).
(() => {
  const K = (window.__kmp = {});
  // ---------------------------------------------------------------------------------------------
  // solids: a geometry's triangles, split into connected closed (or open) shells, each with a box tree
  // ---------------------------------------------------------------------------------------------
  const SOLIDS = new WeakMap();
  const LEAF = 6;
  function buildTree(T) {
    const n = T.length / 9, idx = new Uint32Array(n), cen = new Float32Array(n * 3), box = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      idx[i] = i;
      for (let a = 0; a < 3; a++) {
        const p = T[i * 9 + a], q = T[i * 9 + 3 + a], r = T[i * 9 + 6 + a];
        box[i * 6 + a] = Math.min(p, q, r); box[i * 6 + 3 + a] = Math.max(p, q, r); cen[i * 3 + a] = (p + q + r) / 3;
      }
    }
    const nodes = [];   // [minx,miny,minz,maxx,maxy,maxz, left | -1-start, right | count]
    const make = (s, e) => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], c = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let i = s; i < e; i++) { const k = idx[i]; for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], box[k * 6 + a]); b[a + 3] = Math.max(b[a + 3], box[k * 6 + 3 + a]); c[a] = Math.min(c[a], cen[k * 3 + a]); c[a + 3] = Math.max(c[a + 3], cen[k * 3 + a]); } }
      const me = nodes.length; nodes.push(null);
      if (e - s <= LEAF) { nodes[me] = [...b, -1 - s, e - s]; return me; }
      let ax = 0; for (let a = 1; a < 3; a++) if (c[a + 3] - c[a] > c[ax + 3] - c[ax]) ax = a;
      const sub = Array.from(idx.subarray(s, e)).sort((p, q) => cen[p * 3 + ax] - cen[q * 3 + ax]); idx.set(sub, s);
      const m = (s + e) >> 1, l = make(s, m), r = make(m, e);
      nodes[me] = [...b, l, r]; return me;
    };
    make(0, n);
    const N = new Float64Array(nodes.length * 8); nodes.forEach((d, i) => N.set(d, i * 8));
    const S = new Float32Array(T.length); for (let i = 0; i < n; i++) S.set(T.subarray(idx[i] * 9, idx[i] * 9 + 9), i * 9);
    return { N, T: S, n };
  }
  function solidsOf(geo) {
    let r = SOLIDS.get(geo); if (r) return r;
    const pos = geo.attributes.position, ix = geo.index, nt = (ix ? ix.count : pos.count) / 3;
    const T = new Float32Array(nt * 9);
    for (let i = 0; i < nt * 3; i++) { const k = ix ? ix.getX(i) : i; T[i * 3] = pos.getX(k); T[i * 3 + 1] = pos.getY(k); T[i * 3 + 2] = pos.getZ(k); }
    // weld by position, union the triangles that share a vertex, count each edge
    const vid = new Map(), id = new Int32Array(nt * 3), par = [];
    const find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let i = 0; i < nt * 3; i++) { const key = `${Math.round(T[i * 3] * 5e3)},${Math.round(T[i * 3 + 1] * 5e3)},${Math.round(T[i * 3 + 2] * 5e3)}`; let v = vid.get(key); if (v === undefined) { v = par.length; vid.set(key, v); par.push(v); } id[i] = v; }
    for (let i = 0; i < nt; i++) { const a = find(id[i * 3]), b = find(id[i * 3 + 1]); par[a] = b; const c = find(id[i * 3 + 2]); par[find(b)] = c; }
    const groups = new Map();
    for (let i = 0; i < nt; i++) { const g = find(id[i * 3]); let l = groups.get(g); if (!l) groups.set(g, l = []); l.push(i); }
    r = [];
    for (const l of groups.values()) {
      const E = new Map(); let ok = 0;
      const t = [];
      for (const i of l) {
        const v = [id[i * 3], id[i * 3 + 1], id[i * 3 + 2]];
        if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
        t.push(i);
        for (let e = 0; e < 3; e++) { const a = v[e], b = v[(e + 1) % 3], key = a < b ? a + '_' + b : b + '_' + a; E.set(key, (E.get(key) || 0) + 1); }
      }
      for (const c of E.values()) if (c !== 2) ok++;
      const S = new Float32Array(t.length * 9); t.forEach((i, k) => S.set(T.subarray(i * 9, i * 9 + 9), k * 9));
      if (!t.length) continue;
      const tree = buildTree(S);
      r.push({ closed: ok === 0, tree, box: Array.from(tree.N.subarray(0, 6)) });
    }
    SOLIDS.set(geo, r);
    return r;
  }
  // squared distance from p to triangle (Ericson)
  const triD2 = (T, o, px, py, pz) => {
    const ax = T[o], ay = T[o + 1], az = T[o + 2], abx = T[o + 3] - ax, aby = T[o + 4] - ay, abz = T[o + 5] - az, acx = T[o + 6] - ax, acy = T[o + 7] - ay, acz = T[o + 8] - az;
    const apx = px - ax, apy = py - ay, apz = pz - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    let qx, qy, qz;
    if (d1 <= 0 && d2 <= 0) { qx = 0; qy = 0; qz = 0; }
    else {
      const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
      if (d3 >= 0 && d4 <= d3) { qx = abx; qy = aby; qz = abz; }
      else {
        const vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); qx = abx * v; qy = aby * v; qz = abz * v; }
        else {
          const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
          if (d6 >= 0 && d5 <= d6) { qx = acx; qy = acy; qz = acz; }
          else {
            const vb = d5 * d2 - d1 * d6;
            if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); qx = acx * w; qy = acy * w; qz = acz * w; }
            else {
              const va = d3 * d6 - d5 * d4;
              if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); qx = abx + w * (acx - abx); qy = aby + w * (acy - aby); qz = abz + w * (acz - abz); }
              else { const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; qx = abx * v + acx * w; qy = aby * v + acy * w; qz = abz * v + acz * w; }
            }
          }
        }
      }
    }
    const x = apx - qx, y = apy - qy, z = apz - qz; return x * x + y * y + z * z;
  };
  const STK = new Int32Array(256);
  // nearest distance from p to the shell, no further than lim (else lim)
  function near(tree, px, py, pz, lim) {
    const { N, T } = tree; let best = lim * lim, sp = 0; STK[sp++] = 0;
    while (sp) {
      const o = STK[--sp] * 8;
      const dx = Math.max(N[o] - px, 0, px - N[o + 3]), dy = Math.max(N[o + 1] - py, 0, py - N[o + 4]), dz = Math.max(N[o + 2] - pz, 0, pz - N[o + 5]);
      if (dx * dx + dy * dy + dz * dz >= best) continue;
      const l = N[o + 6];
      if (l < 0) { const s = -1 - l, c = N[o + 7]; for (let i = s; i < s + c; i++) { const d = triD2(T, i * 9, px, py, pz); if (d < best) best = d; } }
      else { STK[sp++] = l; STK[sp++] = N[o + 7]; }
    }
    return Math.sqrt(best);
  }
  const DIRS = [[0.8017, 0.2673, 0.5345], [-0.3482, 0.8704, 0.3482], [0.2182, -0.4364, 0.8729]];
  function crossings(tree, px, py, pz, d) {
    const { N, T } = tree; let c = 0, sp = 0; STK[sp++] = 0;
    const ix = 1 / d[0], iy = 1 / d[1], iz = 1 / d[2];
    while (sp) {
      const o = STK[--sp] * 8;
      let a = (N[o] - px) * ix, b = (N[o + 3] - px) * ix, lo = Math.min(a, b), hi = Math.max(a, b);
      a = (N[o + 1] - py) * iy; b = (N[o + 4] - py) * iy; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
      a = (N[o + 2] - pz) * iz; b = (N[o + 5] - pz) * iz; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
      if (hi < Math.max(lo, 0)) continue;
      const l = N[o + 6];
      if (l >= 0) { STK[sp++] = l; STK[sp++] = N[o + 7]; continue; }
      const s = -1 - l, n = N[o + 7];
      for (let i = s; i < s + n; i++) {
        const q = i * 9, e1x = T[q + 3] - T[q], e1y = T[q + 4] - T[q + 1], e1z = T[q + 5] - T[q + 2], e2x = T[q + 6] - T[q], e2y = T[q + 7] - T[q + 1], e2z = T[q + 8] - T[q + 2];
        const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x, det = e1x * hx + e1y * hy + e1z * hz;
        if (Math.abs(det) < 1e-14) continue;
        const f = 1 / det, sx = px - T[q], sy = py - T[q + 1], sz = pz - T[q + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue;
        const kx = sy * e1z - sz * e1y, ky = sz * e1x - sx * e1z, kz = sx * e1y - sy * e1x, v = f * (d[0] * kx + d[1] * ky + d[2] * kz); if (v < 0 || u + v > 1) continue;
        if (f * (e2x * kx + e2y * ky + e2z * kz) > 1e-9) c++;
      }
    }
    return c;
  }
  // signed: negative inside a closed shell
  function signed(solid, px, py, pz, lim) {
    const b = solid.box;
    if (px < b[0] - lim || px > b[3] + lim || py < b[1] - lim || py > b[4] + lim || pz < b[2] - lim || pz > b[5] + lim) return lim;
    const inBox = px >= b[0] && px <= b[3] && py >= b[1] && py <= b[4] && pz >= b[2] && pz <= b[5];
    let ins = false;
    if (solid.closed && inBox) { let v = 0; for (const d of DIRS) v += crossings(solid.tree, px, py, pz, d) & 1; ins = v >= 2; }
    const d = near(solid.tree, px, py, pz, ins ? 1e3 : lim);
    return ins ? -d : d;
  }
  K.solidsOf = solidsOf; K.signed = signed;

  // ---------------------------------------------------------------------------------------------
  // reading a scene: what is drawn, yarn and steel apart
  // ---------------------------------------------------------------------------------------------
  const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  // which of its fellows a named part is: its parent's name and number (needle 3 of the front needles)
  const label = m => {
    const p = m.parent && m.parent.isScene ? null : m.parent, own = m.name || m.type;
    let g = p; while (g && !g.name && g.parent && !g.parent.isScene) g = g.parent;
    if (!g || !g.name) return own;
    const sibs = g.parent ? g.parent.children.filter(c => c.name === g.name) : [g];
    return `${g.name}${sibs.length > 1 ? ' ' + (sibs.indexOf(g) + 1) : ''} ${own}`;
  };
  const mul = (e, x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
  // a tube's centreline in the scene's space, read off the tube itself: each ring of its corners is averaged, so what is
  // measured is where the drawn tube is, whatever path it says it was swept along. (Two rings at each end close it.)
  // vis: how bright each point is drawn, 0 to 1; own: the same against the brightest place of this yarn; plum: is it drawn in the followed loop's colour?
  function centreline(m) {
    const { sides, r } = m.userData.tube, g = m.geometry, P = g.attributes.position.array, C = g.attributes.color && g.attributes.color.array, s = sides + 1, n = g.drawRange.count / (sides * 6) - 3, e = m.matrixWorld.elements;
    const X = new Float64Array(n * 3), vis = new Float64Array(n), plum = new Uint8Array(n); let top = 1e-6, off = 0;
    for (let i = 0; i < n; i++) {
      const o = (i + 2) * s * 3; let x = 0, y = 0, z = 0; for (let j = 0; j < sides; j++) { x += P[o + j * 3]; y += P[o + j * 3 + 1]; z += P[o + j * 3 + 2]; } x /= sides; y /= sides; z /= sides;
      for (let j = 0; j < sides; j++) off = Math.max(off, Math.abs(Math.hypot(P[o + j * 3] - x, P[o + j * 3 + 1] - y, P[o + j * 3 + 2] - z) - r));
      X.set(mul(e, x, y, z), i * 3); vis[i] = C ? Math.max(C[o], C[o + 1], C[o + 2]) : 1; plum[i] = C && C[o] > C[o + 1] ? 1 : 0; top = Math.max(top, vis[i]);
    }
    const seen = vis.map(v => v / 0.35), own = vis.map(v => v / top); for (let i = 0; i < n; i++) vis[i] = Math.min(1, vis[i] / (0.6 * top));
    return { X, n, closed: false, r, vis, seen, own, plum, off, dark: top < 0.007 };          // (seen: against petrol, the darkest yarn there is)
  }
  const lineOf = m => centreline(m);
  K.read = scene => {
    scene.updateMatrixWorld(true);
    const yarn = [], steel = [], fabric = [];
    scene.traverse(m => {
      if (!m.isMesh || !m.geometry || !shown(m) || m.userData.chrome) return;
      if (m.isInstancedMesh) {
        const cnt = m.count, M = m.instanceMatrix.array, W = m.matrixWorld.elements;
        for (let i = 0; i < cnt; i++) {
          const L = M.subarray(i * 16, i * 16 + 16), e = new Float64Array(16);
          for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) e[c * 4 + r] = W[r] * L[c * 4] + W[4 + r] * L[c * 4 + 1] + W[8 + r] * L[c * 4 + 2] + W[12 + r] * L[c * 4 + 3];
          if (m.userData.yarn) {
            const g = m.geometry.parameters, X = new Float64Array(72);
            for (let k = 0; k < 24; k++) { const a = k / 24 * 2 * Math.PI, v = mul(e, g.radius * Math.cos(a), g.radius * Math.sin(a), 0); X.set(v, k * 3); }
            yarn.push({ name: `${m.name} #${i}`, line: { key: 'i' + Math.random(), X, n: 24, closed: true, r: g.tube }, mesh: m, mat: m.material });
          } else steel.push({ name: `${m.name} #${i + 1}`, mesh: m, e, geo: m.geometry });
        }
        return;
      }
      if (m.userData.tube) yarn.push({ name: label(m), line: lineOf(m), mesh: m, mat: m.material });
      else if (m.userData.fabric) fabric.push(m);
      else steel.push({ name: label(m), mesh: m, e: m.matrixWorld.elements, geo: m.geometry });
    });
    for (const s of steel) {
      // (every part is placed by rotation and translation, some with a scale: the inverse handles both)
      const e = s.e, a = e[0], b = e[1], c = e[2], d = e[4], f = e[5], g = e[6], h = e[8], i = e[9], j = e[10];
      const det = a * (f * j - g * i) - d * (b * j - c * i) + h * (b * g - c * f), q = 1 / det;
      const I = [(f * j - g * i) * q, (c * i - b * j) * q, (b * g - c * f) * q, (g * h - d * j) * q, (a * j - c * h) * q, (c * d - a * g) * q, (d * i - f * h) * q, (b * h - a * i) * q, (a * f - b * d) * q];
      s.I = I; s.t = [e[12], e[13], e[14]];
      const sx = Math.hypot(a, b, c), sy = Math.hypot(d, f, g), sz = Math.hypot(h, i, j);
      s.scale = Math.min(sx, sy, sz); s.uniform = Math.max(sx, sy, sz) - s.scale < 1e-6;
      s.solids = solidsOf(s.geo);
      // the part's box in the scene
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const o of s.solids) for (let k = 0; k < 8; k++) { const v = mul(e, o.box[k & 1 ? 3 : 0], o.box[k & 2 ? 4 : 1], o.box[k & 4 ? 5 : 2]); for (let z = 0; z < 3; z++) { lo[z] = Math.min(lo[z], v[z]); hi[z] = Math.max(hi[z], v[z]); } }
      s.lo = lo; s.hi = hi;
    }
    return { yarn, steel, fabric };
  };
  // signed distance from a scene point to a part (in scene units; parts with a non-uniform scale are
  // measured in their own frame and scaled by the smallest factor, so the answer errs on the near side)
  K.toPart = (s, x, y, z, lim) => {
    const dx = x - s.t[0], dy = y - s.t[1], dz = z - s.t[2], I = s.I;
    const px = I[0] * dx + I[3] * dy + I[6] * dz, py = I[1] * dx + I[4] * dy + I[7] * dz, pz = I[2] * dx + I[5] * dy + I[8] * dz;
    let best = lim / s.scale;
    for (const o of s.solids) { const d = signed(o, px, py, pz, best > 0 ? Math.min(best, lim / s.scale) : lim / s.scale); if (d < best) best = d; }
    return best * s.scale;
  };

  // ---------------------------------------------------------------------------------------------
  // the measurements on one drawn frame
  // ---------------------------------------------------------------------------------------------
  const CFG = (K.cfg = {
    marginSteel: 0.05,   // of the yarn's radius: how much more than touching a yarn must keep from steel
    slack: 1e-3,         // numerical slack on every distance bar (mm)
    selfArc: 3.5,        // yarn against itself: points nearer than this many radii along it are one bend, judged by its radius
    bendMin: 1.0,        // tightest bend of the centreline, in yarn radii (tighter, the tube folds through itself)
    segMin: 0.1,         // shortest piece of a drawn centreline, in yarn radii
    corner: 0.12,        // how far a drawn corner may stand off the smooth curve through it, in yarn radii (piece x turn / 8)
    step: 0.3,           // sampling along a centreline for the steel test, in yarn radii
    dark: 0.5,           // how bright a yarn must be drawn while it is among the needles, against its own brightest place
    alike: 0.5,          // how far the yarn at a needle nothing has touched yet may lie from the same yarn at the others (mm)
    stir: 0.3,           // how far a yarn may move from one sample to the next while every part of the machine stands still (mm)
    drag: 4,             // and how much further for each mm the part that moves most has moved
  });
  const segseg = (X, a, b, Y, c, d) => {
    // closest distance between two segments (squared), and where on the first
    const px = X[a], py = X[a + 1], pz = X[a + 2], ux = X[b] - px, uy = X[b + 1] - py, uz = X[b + 2] - pz;
    const qx = Y[c], qy = Y[c + 1], qz = Y[c + 2], vx = Y[d] - qx, vy = Y[d + 1] - qy, vz = Y[d + 2] - qz;
    const wx = px - qx, wy = py - qy, wz = pz - qz, A = ux * ux + uy * uy + uz * uz, E = vx * vx + vy * vy + vz * vz, F = vx * wx + vy * wy + vz * wz;
    let s, t;
    if (A < 1e-12 && E < 1e-12) { s = t = 0; }
    else if (A < 1e-12) { s = 0; t = Math.min(1, Math.max(0, F / E)); }
    else {
      const C = ux * wx + uy * wy + uz * wz;
      if (E < 1e-12) { t = 0; s = Math.min(1, Math.max(0, -C / A)); }
      else {
        const B = ux * vx + uy * vy + uz * vz, den = A * E - B * B;
        s = den > 1e-12 ? Math.min(1, Math.max(0, (B * F - C * E) / den)) : 0;
        t = (B * s + F) / E;
        if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -C / A)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (B - C) / A)); }
      }
    }
    const x = wx + ux * s - vx * t, y = wy + uy * s - vy * t, z = wz + uz * s - vz * t;
    return [x * x + y * y + z * z, px + ux * s, py + uy * s, pz + uz * s];
  };
  const STEEL_CACHE = new WeakMap();
  // out: every breach on this frame, the worst place of each pair
  // clip: the planes the view is cut open with. Where it is cut off at its sides (a piece of a wider fabric), what lies outside is not
  // seen, and a yarn that goes out has no length of its own in the picture
  K.measure = (scene, clip = []) => {
    const S = K.read(scene), out = [], ys = S.yarn, sides = clip.filter(p => Math.abs(p.normal.x) > 0.5);
    if (sides.length) for (const y of ys) { const { X, n, vis, seen, own } = y.line; if (!vis) continue; for (let i = 0; i < n; i++) if (sides.some(p => p.normal.x * X[i * 3] + p.normal.y * X[i * 3 + 1] + p.normal.z * X[i * 3 + 2] + p.constant < 0)) { vis[i] = seen[i] = 0; own[i] = 1; y.line.dark = true; } }
    if (K.plant) K.plant(S);                              // (the negative control: a fault put into the frame)
    const push = (rule, a, b, v, bar, at) => out.push({ rule, a, b, v, bar, at });
    // -- each yarn on its own: bunching
    for (const y of ys) {
      const { X, n, closed, r } = y.line, m = closed ? n : n - 1;
      if (y.line.self) { for (const o of y.line.self) push(o.rule, y.name, '', o.v, o.bar, o.at); }
      else {
        const L = new Float64Array(m), D = new Float64Array(m * 3), mine = [];
        let len = 0, smin = 1e9, smAt = 0;
        for (let i = 0; i < m; i++) {
          const a = i * 3, b = ((i + 1) % n) * 3, x = X[b] - X[a], v = X[b + 1] - X[a + 1], w = X[b + 2] - X[a + 2], l = Math.hypot(x, v, w);
          L[i] = l; len += l; D[a] = x / (l || 1); D[a + 1] = v / (l || 1); D[a + 2] = w / (l || 1);
          if (l < smin && (closed || (i > 0 && i < m - 1))) { smin = l; smAt = i; }
        }
        // (its length as it is seen: a stretch that has faded out counts for as much as is left of it)
        { const w = y.line.vis; let l = 0; for (let i = 0; i < m; i++) l += L[i] * (w ? (w[i] + w[(i + 1) % n]) / 2 : 1); y.line.len = y.line.dark ? null : l; } if (y.line.off > 0.02 * r) mine.push({ rule: 'segment', v: 0, bar: CFG.segMin, at: [X[0], X[1], X[2]] });
        if (smin < CFG.segMin * r) mine.push({ rule: 'segment', v: smin / r, bar: CFG.segMin, at: [X[smAt * 3], X[smAt * 3 + 1], X[smAt * 3 + 2]] });
        // the tightest bend: the turn over a stretch one radius either side, so one short piece of a
        // polyline cannot hide a corner and a rounded corner cannot be read as a sharp one
        const acc = new Float64Array(m + 1); for (let i = 0; i < m; i++) acc[i + 1] = acc[i] + L[i];
        let bend = 1e9, bAt = 0, gap = 0, gAt = 0;
        const dirAt = i => { const k = ((i % m) + m) % m; return [D[k * 3], D[k * 3 + 1], D[k * 3 + 2]]; };
        for (let i = closed ? 0 : 1; i < (closed ? m : m); i++) {
          // the corner at vertex i, between pieces i-1 and i
          const p = dirAt(i - 1), q = dirAt(i), c = Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])), th = Math.acos(c);
          if (th < 0.05) continue;
          // the whole turn within one radius of it, along the yarn
          let turn = th, run = 0;
          for (let s = 1, back = L[((i - 1) % m + m) % m], fwd = L[i % m]; s < 12; s++) {
            let any = false;
            if (back < r && (closed || i - 1 - s >= 0)) { const u = dirAt(i - 1 - s), w = dirAt(i - s); turn += Math.acos(Math.min(1, Math.max(-1, u[0] * w[0] + u[1] * w[1] + u[2] * w[2]))); back += L[((i - 1 - s) % m + m) % m]; any = true; }
            if (fwd < r && (closed || i + s < m)) { const u = dirAt(i + s - 1), w = dirAt(i + s); turn += Math.acos(Math.min(1, Math.max(-1, u[0] * w[0] + u[1] * w[1] + u[2] * w[2]))); fwd += L[(i + s) % m]; any = true; }
            run = Math.min(back, r) + Math.min(fwd, r);
            if (!any) break;
          }
          const rad = run / turn / r;
          if (rad < bend) { bend = rad; bAt = i; }
          { const l = Math.max(L[((i - 1) % m + m) % m], L[i % m]) * th / 8; if (l > gap) { gap = l; gAt = i; } }
        }
        if (bend < CFG.bendMin) mine.push({ rule: 'bend', v: bend, bar: CFG.bendMin, at: [X[(bAt % n) * 3], X[(bAt % n) * 3 + 1], X[(bAt % n) * 3 + 2]] });
        if (gap > CFG.corner * r) mine.push({ rule: 'corner', v: gap / r, bar: CFG.corner, at: [X[(gAt % n) * 3], X[(gAt % n) * 3 + 1], X[(gAt % n) * 3 + 2]] });
        // a box per run of pieces, for the pair tests
        const B = [], RUN = 12;
        for (let i = 0; i < m; i += RUN) { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; const e = Math.min(m, i + RUN); for (let k = i; k <= e; k++) { const o = (k % n) * 3; for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], X[o + a]); b[a + 3] = Math.max(b[a + 3], X[o + a]); } } B.push({ b, i, e }); }
        y.line.boxes = B; y.line.acc = acc; y.line.self = mine; y.line.L = L;
        for (const o of mine) push(o.rule, y.name, '', o.v, o.bar, o.at);
      }
    }
    // -- a yarn that goes dark in the middle of the picture. (Below the beds the oldest row may go out as a new one
    // is made; a warp yarn goes out at the top of its guide)
    const xs = S.steel.filter(s => /^front needle \d+ stem and hook$/.test(s.name)).map(s => s.t[0]).sort((a, b) => a - b);
    if (xs.length > 2) {
      const pitch = (xs[xs.length - 1] - xs[0]) / (xs.length - 1), x0 = xs[0] - 0.5 * pitch, x1 = xs[xs.length - 1] + 0.5 * pitch;
      for (const y of ys) {
        const { X, n, own } = y.line; if (!own || /^yarn from the/.test(y.name)) continue; let v = CFG.dark, at = null;
        for (let i = 0; i < n; i++) { const o = i * 3; if (own[i] >= v || X[o] < x0 || X[o] > x1 || X[o + 1] < -8 || (X[o + 1] > 6 && Math.min(i, n - 1 - i) < 14)) continue; v = own[i]; at = [X[o], X[o + 1], X[o + 2]]; }
        if (at) push('dark', y.name, '', v, CFG.dark, at);
      }
    }
    // -- yarn against steel
    for (const y of ys) {
      const { X, n, boxes, r } = y.line, bar = r * (1 + CFG.marginSteel) - CFG.slack, h = CFG.step * r;
      let memo = STEEL_CACHE.get(y.line); if (!memo) STEEL_CACHE.set(y.line, memo = new Map());
      for (const s of S.steel) {
        const id = s.mesh.uuid + s.name, mk = Array.prototype.map.call(s.e, v => Math.round(v * 1e5)).join();
        const had = memo.get(id);
        if (had && had.mk === mk) { if (had.o) push('steel', y.name, s.name, had.o.v, had.o.bar, had.o.at); continue; }
        let worst = bar, at = null;
        for (const { b, i, e } of boxes) {
          if (b[0] > s.hi[0] + bar || b[3] < s.lo[0] - bar || b[1] > s.hi[1] + bar || b[4] < s.lo[1] - bar || b[2] > s.hi[2] + bar || b[5] < s.lo[2] - bar) continue;
          for (let k = i; k < e; k++) {
            const o = k * 3, q = ((k + 1) % n) * 3, l = y.line.L[k], c = Math.max(1, Math.ceil(l / h));
            for (let j = 0; j < c; j++) {
              const f = j / c, x = X[o] + (X[q] - X[o]) * f, v = X[o + 1] + (X[q + 1] - X[o + 1]) * f, w = X[o + 2] + (X[q + 2] - X[o + 2]) * f;
              if (x < s.lo[0] - bar || x > s.hi[0] + bar || v < s.lo[1] - bar || v > s.hi[1] + bar || w < s.lo[2] - bar || w > s.hi[2] + bar) continue;
              const d = K.toPart(s, x, v, w, bar);
              if (d < worst) { worst = d; at = [x, v, w]; }
            }
          }
        }
        const o = at ? { v: worst / r, bar: 1 + CFG.marginSteel, at } : null;
        memo.set(id, { mk, o });
        if (o) push('steel', y.name, s.name, o.v, o.bar, o.at);
      }
    }
    // -- yarn against yarn. Two tubes that meet end to end are one yarn cut for its colour: near the join
    // they are measured as one yarn against itself
    const ends = ys.map(y => { const { X, n, closed } = y.line; return closed ? null : [[X[0], X[1], X[2]], [X[n * 3 - 3], X[n * 3 - 2], X[n * 3 - 1]]]; });
    const joined = (i, j) => { const o = []; if (!ends[i] || !ends[j] || i === j) return o; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) if (Math.hypot(ends[i][a][0] - ends[j][b][0], ends[i][a][1] - ends[j][b][1], ends[i][a][2] - ends[j][b][2]) < 0.05) o.push([a, b]); return o; };
    for (let i = 0; i < ys.length; i++) for (let j = i; j < ys.length; j++) {
      const A = ys[i].line, B = ys[j].line, bar = A.r + B.r - CFG.slack, b2 = bar * bar, same = i === j, jn = joined(i, j), arc = CFG.selfArc * Math.max(A.r, B.r);
      if (same && A.yy !== undefined) { if (A.yy) push('yarn', ys[i].name, ys[j].name, A.yy.v, A.yy.bar, A.yy.at); continue; }
      let worst = b2, at = null;
      for (const p of A.boxes) for (const q of B.boxes) {
        if (same && q.i < p.i) continue;
        const a = p.b, b = q.b; if (a[0] > b[3] + bar || b[0] > a[3] + bar || a[1] > b[4] + bar || b[1] > a[4] + bar || a[2] > b[5] + bar || b[2] > a[5] + bar) continue;
        for (let k = p.i; k < p.e; k++) for (let l = same ? Math.max(q.i, k + 1) : q.i; l < q.e; l++) {
          if (same) { let d = A.acc[l] - A.acc[k + 1]; if (A.closed) d = Math.min(d, A.len - A.acc[l + 1] + A.acc[k]); if (d < arc) continue; }
          else if (jn.length) { let skip = false; for (const [ea, eb] of jn) { const da = ea ? A.len - A.acc[k + 1] : A.acc[k], db = eb ? B.len - B.acc[l + 1] : B.acc[l]; if (da + db < arc) { skip = true; break; } } if (skip) continue; }
          const r = segseg(A.X, k * 3, ((k + 1) % A.n) * 3, B.X, l * 3, ((l + 1) % B.n) * 3);
          if (r[0] < worst) { worst = r[0]; at = [r[1], r[2], r[3]]; }
        }
      }
      const o = at ? { v: Math.sqrt(worst) / (A.r + B.r), bar: 1, at } : null;
      if (same) A.yy = o;
      if (o) push('yarn', ys[i].name, ys[j].name, o.v, o.bar, o.at);
    }
    return { out, S };
  };

  // a row that hangs untouched is the same at every needle, and stays as it was until its needle, or one beside it, moves (or a yarn's guide).
  // (Once a needle has made its stitch and is back at rest, the fabric under it has gone down by a row, and draws on the loops up to three
  // needles away that have made none: short rows)
  // (S: how the program begins, before the first thing that is shown; if its front needles are not at rest there, there is nothing to say)
  const RODS = /^(front|back|back upper|front upper) needle \d+ stem and hook$|guide eyelet$/, rods = S => S.steel.filter(s => RODS.test(s.name));
  K.first = S => {
    const F = rods(S).filter(s => /^front needle/.test(s.name)).sort((a, b) => a.t[0] - b.t[0]), n = F.length; if (n < 5 || F.some(s => Math.abs(s.t[1] - F[0].t[1]) > 0.02)) return null;
    const pitch = (F[n - 1].t[0] - F[0].t[0]) / (n - 1), H = pitch * 0.48, all = rods(S).map(s => [s.name, s.t.slice()]), mid = F.slice(1, -1).map(s => s.t[0]), at = mid.map(x => K.near1(S, x, H)); if (at.some(q => q.length < 6)) return null;
    // the needle whose yarn is most like all the others' is the one they are held against
    let best = [1e9, 0]; at.forEach((A, i) => { const w = at.reduce((m, B) => m + K.apart(B, A, H), 0); if (w < best[0]) best = [w, i]; }); return { pitch, H, all, mid, ref: at[best[1]], touched: new Set(), up: new Set(), done: new Set() };
  };
  // the yarn round a needle's place, from the hooks to the first row below them: pieces [x, y, z, x, y, z], x from the needle
  K.near1 = (S, x0, H) => { const q = []; for (const y of S.yarn) { if (/^yarn from the/.test(y.name)) continue; const { X, n, vis } = y.line; for (let i = 0; i < n - 1; i++) { const a = i * 3; if (Math.abs(X[a] - x0) > H || Math.abs(X[a + 3] - x0) > H || X[a + 1] < -6 || (vis && !vis[i])) continue; q.push([X[a] - x0, X[a + 1], X[a + 2], X[a + 3] - x0, X[a + 4], X[a + 5]]); } } return q; };
  // the furthest any of A's points is from B (points near the cut, where B's yarn may go on outside, do not count)
  K.apart = (A, B, H = 1e9) => { let w = 0; for (const a of A) { if (Math.abs(a[0]) > H - 0.45 || a[1] < -5.4) continue; let b2 = 1e9; for (const b of B) { const ux = b[3] - b[0], uy = b[4] - b[1], uz = b[5] - b[2], wx = a[0] - b[0], wy = a[1] - b[1], wz = a[2] - b[2], t = Math.min(1, Math.max(0, (ux * wx + uy * wy + uz * wz) / (ux * ux + uy * uy + uz * uz || 1))), d = (wx - ux * t) ** 2 + (wy - uy * t) ** 2 + (wz - uz * t) ** 2; if (d < b2) b2 = d; } if (b2 > w) w = b2; } return Math.sqrt(w); };
  K.alike = (S, F0) => {
    const now = new Map(rods(S).map(s => [s.name, s.t])), out = []; for (const [n, t] of F0.all) { const u = now.get(n), far = u ? Math.hypot(u[0] - t[0], u[1] - t[1], u[2] - t[2]) : 1e9; if (far > 0.3) F0.touched.add(t[0]); if (far > 5) F0.up.add(n); else if (far < 0.05 && F0.up.has(n)) F0.done.add(t[0]); }
    F0.mid.forEach((x, i) => { if ([...F0.touched].some(m => Math.abs(m - x) < 1.6 * F0.pitch) || [...F0.done].some(m => Math.abs(m - x) < 3.6 * F0.pitch)) return; const A = K.near1(S, x, F0.H), d = Math.max(K.apart(A, F0.ref, F0.H), K.apart(F0.ref, A, F0.H)); if (d > CFG.alike) out.push({ rule: 'alike', a: `the loops at needle ${i + 2}`, b: '', v: d, bar: CFG.alike, at: [x, 0, 0] }); });
    return out;
  };

  // how far the drawn yarn moved between two frames: the furthest any point of one is from the other, both
  // ways (a yarn sliding along itself has not moved)
  // (a yarn that is being fed: one of its ends is where the yarn from the carrier comes in)
  const fedOf = ys => { const f = ys.filter(y => /^yarn from the/.test(y.name)); for (const y of ys) { const { X, n } = y.line; y.fed = f.includes(y) || f.some(q => [0, q.line.n - 1].some(i => [0, n - 1].some(j => Math.hypot(q.line.X[i * 3] - X[j * 3], q.line.X[i * 3 + 1] - X[j * 3 + 1], q.line.X[i * 3 + 2] - X[j * 3 + 2]) < 0.05))); } return ys; };
  const cloud = ys => { const pts = [], own = []; ys.forEach((y, yi) => { const { X, n } = y.line; for (let i = 0; i < n; i++) { pts.push(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]); own.push(yi); } }); return { P: Float64Array.from(pts), own, ys }; };
  function grid(ys, cell) {
    const G = new Map(); const k3 = (a, b, c) => a * 73856093 ^ b * 19349663 ^ c * 83492791;
    ys.forEach((y, yi) => {
      const { X, n, closed } = y.line, m = closed ? n : n - 1;
      for (let i = 0; i < m; i++) {
        const o = i * 3, q = ((i + 1) % n) * 3, c = [0, 1, 2].map(a => Math.floor((X[o + a] + X[q + a]) / 2 / cell)), k = k3(...c);
        let l = G.get(k); if (!l) G.set(k, l = []); l.push(yi, i);
      }
    });
    return { near(x, y, z, lim) {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell), R = Math.ceil(lim / cell); let best = lim * lim;
      for (let r = 0; r <= R; r++) {
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
          if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== r) continue;
          const l = G.get(k3(cx + a, cy + b, cz + c)); if (!l) continue;
          for (let i = 0; i < l.length; i += 2) { const Y = ys[l[i]].line, X = Y.X, o = l[i + 1] * 3, q = ((l[i + 1] + 1) % Y.n) * 3; const ux = X[q] - X[o], uy = X[q + 1] - X[o + 1], uz = X[q + 2] - X[o + 2], wx = x - X[o], wy = y - X[o + 1], wz = z - X[o + 2]; const t = Math.min(1, Math.max(0, (ux * wx + uy * wy + uz * wz) / (ux * ux + uy * uy + uz * uz || 1))); const d = (wx - ux * t) ** 2 + (wy - uy * t) ** 2 + (wz - uz * t) ** 2; if (d < best) best = d; }
        }
        if (best <= ((r - 0.5) * cell) ** 2 && r > 0) break;
      }
      return Math.sqrt(best);
    } };
  }
  K.moved = (A, B, lim = 1.5) => {
    const ga = grid(A, 0.6), gb = grid(B, 0.6); let w = 0, at = null, who = '';
    const run = (ys, g) => ys.forEach(y => { const { X, n } = y.line; for (let i = 0; i < n; i += 2) { if (y.line.seen && y.line.seen[i] < 0.12) continue; const d = g.near(X[i * 3], X[i * 3 + 1], X[i * 3 + 2], lim); if (d > w) { w = d; at = [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]]; who = y.name; } } });
    run(A, gb); run(B, ga); return { d: w, at, who };
  };
  // nothing moves by itself: how far the part of the machine that moved most went between two samples (the corners of its box)
  K.pose = S => new Map(S.steel.map(s => { const b = s.solids[0] && s.solids.reduce((m, o) => m.map((v, i) => i < 3 ? Math.min(v, o.box[i]) : Math.max(v, o.box[i])), [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]), q = []; if (b) for (let k = 0; k < 8; k++) q.push(mul(s.e, b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1], b[k & 4 ? 5 : 2])); return [s.name, q]; }));
  K.went = (A, B) => { let w = 0; for (const [n, q] of B) { const p = A.get(n); if (!p) { w = 1e9; break; } for (let k = 0; k < q.length; k++) w = Math.max(w, Math.hypot(q[k][0] - p[k][0], q[k][1] - p[k][1], q[k][2] - p[k][2])); } return w; };
  // ---------------------------------------------------------------------------------------------
  // stepping a player: every sample drawn by the page itself, measured, never put on the screen.
  // between two samples whose yarn moved more than cfg.hop, the time between them is halved (down to
  // 1/2^deep of the step): the fast moments (knock-over, transfer, a join between passes) are sampled as
  // finely as they move, and a yarn that still jumps at the finest step is a snap.
  // ---------------------------------------------------------------------------------------------
  // a scene's moments, as the player's own time 0..1: no further apart than dt in the machine's time (needle pitches the
  // carriage or the cylinder has gone; a needle's cycle is 9.25 of them). parts: [[from, to, dt], ...], in the machine's time
  K.times = ({ player, parts }) => {
    const { list, at0, total } = window.__km[player].scene.now_.time, out = []; list.forEach((q, i) => { for (let j = 0; j < q.t.length - 1; j++) { const a = q.t[j], b = q.t[j + 1], T = f => at0[i] + (q.at[j] + (q.at[j + 1] - q.at[j]) * f) * q.sum / total, cut = [a, b]; for (const [x, y] of parts) for (const v of [x, y]) if (v > a && v < b) cut.push(v); cut.sort((x, y) => x - y); for (let c = 0; c < cut.length - 1; c++) { const m = (cut[c] + cut[c + 1]) / 2, p = parts.find(([x, y]) => m >= x && m <= y); if (!p) continue; const n = Math.max(1, Math.ceil((cut[c + 1] - cut[c]) / p[2])); for (let k = 0; k < n; k++) out.push(T((cut[c] + (cut[c + 1] - cut[c]) * k / n - a) / (b - a || 1))); } } });
    out.push(1 - 1e-9); return out.map(t => Math.min(1 - 1e-9, Math.max(0, t + 1e-12)));
  };
  K.hop = 0.35; K.deep = 6; K.extra = 3;
  K.run = async ({ player, ts, wrap = false, only = null }) => {
    const mod = await import('/knitting-machines-3d.js');
    const p = window.__km[player]; p.userPaused = true; p.pause();
    let frame = null;
    // (how the program begins, and what has been touched since: kept while its moments are measured one after another from the first on)
    const going = K.start && K.start.of === p.scene.cloth && K.start.t === ts[0], first = (going ? K.start : (K.start = { of: p.scene.cloth, v: {} })).v; let starting = !going && ts[0] < 1e-6; K.start.t = ts[ts.length - 1];
    mod.PROBE.view = (v, scene) => {
      const id = v.host.dataset.km3d;
      if (only && !only.includes(id)) return false;
      if (starting) { if (!frame.scenes.has(scene)) { frame.scenes.add(scene); first[id] = K.first((K.began ||= {})[id] = K.read(scene)); } return false; }
      if (!frame.scenes.has(scene)) { frame.scenes.add(scene); const M = K.measure(scene, v.clip); if (first[id]) M.out.push(...K.alike(M.S, first[id])); frame.v[id] = { out: M.out, ys: K.freeze(fedOf(M.S.yarn)), pose: K.pose(M.S) }; }
      return false;
    };
    const at = t => { frame = { t, v: {}, scenes: new Set() }; p.seek(t); const f = frame; f.scenes = null; return f; };
    const rec = [];                                 // { t, view: { out, len } }
    const keep = (f, hops) => { const o = { t: f.t, v: {} }; for (const id in f.v) o.v[id] = { out: f.v[id].out, len: f.v[id].ys.map(y => [y.name, y.line.len, y.fed]), hop: hops && hops[id] }; rec.push(o); };
    const hops = (a, b) => { const o = {}; for (const id in b.v) if (a.v[id] && a.v[id].ys.length && b.v[id].ys.length) { const m = K.moved(a.v[id].ys, b.v[id].ys); if (m.d > K.hop) o[id] = { d: m.d, at: m.at, who: m.who, dt: b.t - a.t }; } return o; };
    // (a drawing that jumps everywhere could be halved for ever: after K.extra frames a stretch, a move seen
    // between two neighbouring samples is reported as it stands, with the time between them)
    let left = K.extra * ts.length;
    const step = (a, b, d) => {
      const h = hops(a, b), n = Object.keys(h).length;
      if (n && d > 0 && left > 0) { left--; const m = at((a.t + b.t) / 2); step(a, m, d - 1); step(m, b, d - 1); }
      else keep(b, n ? h : null);
    };
    if (starting) { const q = p.scene, m = q.cloth.when(0); frame = { t: -1, v: {}, scenes: new Set() }; p.seek(0); frame.scenes = new Set(); q.api.draw(m, q.now, q.drawn[q.key]); starting = false; for (const id in first) if (first[id]) keep({ t: 0, v: { [id]: { out: K.alike(K.began[id], first[id]), ys: [] } } }); }
    let last = at(ts[0]); keep(last);
    // (time running back to 0 is the join to the next pass: one hop, nothing to halve)
    for (let i = 1; i < ts.length; i++) {
      const f = at(ts[i]);
      for (const id in f.v) if (last.v[id] && f.v[id].ys.length && last.v[id].ys.length) { const w = K.went(last.v[id].pose, f.v[id].pose), m = K.moved(last.v[id].ys, f.v[id].ys), bar = CFG.stir + CFG.drag * w; if (m.d > bar) f.v[id].out.push({ rule: 'stir', a: m.who, b: '', v: m.d, bar: +bar.toFixed(2), at: m.at }); }
      if (f.t < last.t) keep(f, hops(last, f)); else step(last, f, K.deep); last = f;
    }
    mod.PROBE.view = null;
    return rec;
  };
  // a close-up of one place in one view at one moment, drawn by the page's own renderer, the place ringed
  K.shot = async ({ player, t, view, at, w = 5 }) => {
    const mod = await import('/knitting-machines-3d.js'); const p = window.__km[player]; let V = null;
    mod.PROBE.view = (v, scene, cam) => { if (v.host.dataset.km3d === view) V = { v, scene, cam }; return false; };
    p.userPaused = true; p.pause(); p.seek(t); mod.PROBE.view = null;
    if (!V || !at) return null;
    const { v, scene, cam } = V; cam.updateMatrixWorld(true);
    // the spot on the view, as a share of it, and a window round it
    const e = cam.matrixWorldInverse.elements, q = cam.projectionMatrix.elements;
    const x = e[0] * at[0] + e[4] * at[1] + e[8] * at[2] + e[12], y = e[1] * at[0] + e[5] * at[1] + e[9] * at[2] + e[13], z = e[2] * at[0] + e[6] * at[1] + e[10] * at[2] + e[14];
    const W = q[3] * x + q[7] * y + q[11] * z + q[15], nx = (q[0] * x + q[4] * y + q[8] * z + q[12]) / W, ny = (q[1] * x + q[5] * y + q[9] * z + q[13]) / W;
    const fw = 1000 * w, fh = fw * v.h / v.w, cw = 1000, ch = cw * v.h / v.w;
    cam.setViewOffset(fw, fh, (nx + 1) / 2 * fw - cw / 2, (1 - ny) / 2 * fh - ch / 2, cw, ch);
    v.render(scene);
    const c = document.createElement('canvas'); c.width = v.w; c.height = v.h; const g = c.getContext('2d'); g.drawImage(v.canvas, 0, 0);
    g.strokeStyle = '#ff5a5a'; g.lineWidth = 2; g.beginPath(); g.arc(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.13, 0, 7); g.stroke();
    cam.clearViewOffset();
    return c.toDataURL('image/png');
  };
  // ---------------------------------------------------------------------------------------------
  // layout of the 3D views: each label's words against the drawing's own pixels, the other labels and the
  // panel; and the working parts (hooks, latches, the yarn on the needles, a feeding eyelet) inside the panel
  // ---------------------------------------------------------------------------------------------
  const GROUND = () => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-ground').trim() || '#060707'; c.fillRect(0, 0, 1, 1); return c.getImageData(0, 0, 1, 1).data; };
  const seen = el => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; const c = getComputedStyle(el); return c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05; };
  // the words' own box: their line box less the leading above the capitals and below the baseline
  // the box of a label's ink, not of its line: from the tallest letter's top to the lowest one's foot, by the font's own measures
  let pen = null;
  const words = t => {
    const r = t.getBoundingClientRect(), k = r.height, box = { l: r.left, r: r.right, t: r.top + k * 0.2, b: r.bottom - k * 0.18, s: t.textContent.trim().slice(0, 60) }, M = t.getScreenCTM && t.getScreenCTM(), n = M && t.getNumberOfChars(); if (!n || Math.abs(M.b) > 1e-6) return box;
    const cs = getComputedStyle(t), y = i => t.getStartPositionOfChar(i).matrixTransform(M).y; pen ??= document.createElement('canvas').getContext('2d'); pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const m = pen.measureText(t.textContent);
    return { ...box, t: y(0) - m.actualBoundingBoxAscent * M.d, b: y(n - 1) + m.actualBoundingBoxDescent * M.d };
  };
  const cross = (a, b) => Math.min(Math.min(a.r, b.r) - Math.max(a.l, b.l), Math.min(a.b, b.b) - Math.max(a.t, b.t));
  K.layout3D = async ({ player, t }) => {
    const mod = await import('/knitting-machines-3d.js'), p = window.__km[player], views = [];
    p.userPaused = true; p.pause();
    mod.PROBE.view = (v, scene, cam) => { views.push({ v, scene, cam }); };
    p.seek(t); mod.PROBE.view = null;
    await null; await null; await new Promise(r => setTimeout(r));
    const G = GROUND(), out = [];
    for (const { v, scene, cam } of views) {
      const id = v.host.dataset.km3d, box = v.host.getBoundingClientRect(), hb = v.canvas.getBoundingClientRect(); if (!hb.width) continue;      // (the drawing's own box; the title has a strip above it)
      const push = (rule, a, b, val) => out.push({ view: id, rule, a, b, v: val });
      const T = [...v.host.querySelectorAll('svg text, .km-3d__vt')].filter(e => e.textContent.trim() && seen(e)).map(words);
      const ctx = v.canvas.getContext('2d'), k = v.canvas.width / hb.width;
      T.forEach((a, i) => {
        const off = Math.max(box.left - a.l, a.r - box.right, box.top - a.t, a.b - box.bottom); if (off > 0.5) push('label cut', a.s, '', off);
        for (const b of T.slice(i + 1)) { const c = cross(a, b); if (c > 0.5) push('label on label', a.s, b.s, c); }
        const x = Math.max(0, Math.floor((a.l - hb.left) * k)), y = Math.max(0, Math.floor((a.t - hb.top) * k)), w = Math.min(v.canvas.width, Math.ceil((a.r - hb.left) * k)) - x, h = Math.min(v.canvas.height, Math.ceil((a.b - hb.top) * k)) - y;      // (a title stands above the canvas, not on it)
        if (w < 1 || h < 1) return;
        const D = ctx.getImageData(x, y, w, h).data; let n = 0; for (let q = 0; q < D.length; q += 4) if (D[q + 3] > 8 && Math.max(Math.abs(D[q] - G[0]), Math.abs(D[q + 1] - G[1]), Math.abs(D[q + 2] - G[2])) > 14) n++;
        const f = n / (D.length / 4); if (f > 0.01) push('label on part', a.s, '', f);
      });
      // the working parts
      cam.updateMatrixWorld(true);
      const at = q => { const w = q.project(cam); return [(w.x + 1) / 2 * hb.width, (1 - w.y) / 2 * hb.height]; };
      const V = scene.position.constructor, needles = [];
      scene.updateMatrixWorld(true);
      scene.traverse(m => {
        if (!m.isMesh || !shown(m)) return;
        if (m.name === 'stem and hook') needles.push(m);
      });
      const cut = m => (v.clip || []).some(pl => pl.distanceToPoint(new V().setFromMatrixPosition(m.matrixWorld)) < 0);
      let xs = [1e9, -1e9];
      for (const m of needles) {
        if (m.userData.chrome || cut(m)) continue;
        const X = new V().setFromMatrixPosition(m.matrixWorld).x; xs = [Math.min(xs[0], X), Math.max(xs[1], X)];
        const P = m.geometry.attributes.position, o = [0, 0]; let worst = 0;
        m.userData.kmpTip ??= (() => { let hi = -1e9; for (let i = 0; i < P.count; i++) hi = Math.max(hi, P.getY(i)); const l = []; for (let i = 0; i < P.count; i += 7) if (P.getY(i) > hi - 3) l.push(i); return l; })();
        for (const i of m.userData.kmpTip) { const q = at(new V(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(m.matrixWorld)); worst = Math.max(worst, -q[0], q[0] - hb.width, -q[1], q[1] - hb.height); }
        if (worst > 0) push('part cut', label(m).replace(/ stem and hook$/, ' hook'), '', worst);
      }
      scene.traverse(m => {
        if (m.name !== 'carrier eyelet' || !shown(m) || m.userData.chrome) return;
        const w = new V().setFromMatrixPosition(m.matrixWorld); if (w.x < xs[0] - 1 || w.x > xs[1] + 1) return;
        const q = at(w.clone()), d = Math.max(-q[0], q[0] - hb.width, -q[1], q[1] - hb.height); if (d > 0) push('part cut', 'carrier eyelet', '', d);
      });
    }
    return out;
  };
  // ---------------------------------------------------------------------------------------------
  // the 2D drawings
  // ---------------------------------------------------------------------------------------------
  const figs = () => [...document.querySelectorAll('main svg, article svg, section svg')].filter((s, i, a) => a.indexOf(s) === i && !s.closest('.km-3d') && !s.closest('button') && seen(s) && s.getBoundingClientRect().width > 40);
  const nameOf = s => { const f = s.closest('[data-km]') || s.closest('figure') || s.parentElement; const own = [...s.attributes].find(a => a.name.startsWith('data-') && a.name !== 'data-kmp'); const c = s.closest('[data-unlock],[data-km-order]'); return [f && f.dataset && f.dataset.km || f && f.className || '?', own ? own.name.replace('data-', '') : (s.getAttribute('class') || ''), c ? (c.dataset.unlock || c.dataset.kmOrder) : ''].filter(Boolean).join(' · '); };
  K.svgs = () => { document.querySelectorAll('svg[data-kmp]').forEach(s => s.removeAttribute('data-kmp')); return figs().map((s, i) => { s.setAttribute('data-kmp', i); return { i, name: nameOf(s), hash: s.innerHTML.length + ':' + s.innerHTML.slice(0, 0) }; }); };
  // which of them a player moves
  K.moves = ({ player }) => { const p = window.__km[player]; p.userPaused = true; p.pause(); const A = figs(); p.seek(0.137); const a = A.map(s => s.innerHTML); p.seek(0.61); const b = figs(); return A.map((s, i) => (b.includes(s) && s.innerHTML !== a[i] ? +s.getAttribute('data-kmp') : -1)).filter(i => i >= 0); };
  K.seek = ({ player, t }) => { const p = window.__km[player]; p.userPaused = true; p.pause(); p.seek(t); };
  // each drawing's words: against each other, the drawing's own frame and the panel that holds it. Their boxes
  // come back so the drawing's pixels under them (words hidden) can be looked at
  K.text2D = ({ ids, animated }) => ids.map(i => {
    const s = document.querySelector(`svg[data-kmp="${i}"]`), out = []; if (!s || !seen(s)) return null;
    const sb = s.getBoundingClientRect(), box = { l: sb.left, r: sb.right, t: sb.top, b: sb.bottom };
    // (an animation has to be seen whole; a still figure may be scrolled along)
    let pan = null; for (let q = s.parentElement; q && q !== document.body; q = q.parentElement) { const o = getComputedStyle(q); if (/auto|scroll|hidden/.test(o.overflowX)) { pan = q; break; } }
    if (pan && animated) { const pb = pan.getBoundingClientRect(); const off = Math.max(pb.left - sb.left, sb.right - pb.right); if (off > 1) out.push({ rule: 'drawing cut', a: 'the drawing', b: 'its panel', v: off }); }
    const T = [...s.querySelectorAll('text')].filter(e => e.textContent.trim() && seen(e)).map(words);
    T.forEach((a, k) => {
      const off = Math.max(box.l - a.l, a.r - box.r, box.t - a.t, a.b - box.b); if (off > 0.5) out.push({ rule: 'label cut', a: a.s, b: '', v: off });
      for (const b of T.slice(k + 1)) { const c = cross(a, b); if (c > 0.6) out.push({ rule: 'label on label', a: a.s, b: b.s, v: c }); }
    });
    return { i, out, T: T.map(a => ({ s: a.s, x: a.l - sb.left, y: a.t - sb.top, w: a.r - a.l, h: a.b - a.t })), w: sb.width, h: sb.height };
  });
  // the yarns in a 2D drawing: strokes in a yarn's colour, no thinner than a yarn is drawn
  const YARN_CSS = ['--ink', '--color-plum', '--color-indigo', '--color-mint'];
  const rgb = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = '#000'; x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).join(); };
  let YC = null;
  // the sharpest corner of a path: how far its direction turns, in degrees, where one piece of it meets the next (each piece is a line or a
  // smooth curve). Short pieces of a line are taken together until they are 1.5 long: rounded to a tenth, a shorter one has no direction to speak of
  const SIZE = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, A: 7, Z: 0 };
  K.corner = d => {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = v => Math.hypot(v[0], v[1]), first = (...l) => l.find(v => len(v) > 1e-3) || [0, 0], w = { v: 0, at: null }; let p = [0, 0], from = p, was = null, run = null;
    const meet = (dir, at) => { if (was && len(dir) > 1e-3) { const v = Math.abs(Math.atan2(was[0] * dir[1] - was[1] * dir[0], was[0] * dir[0] + was[1] * dir[1])) * 180 / Math.PI; if (v > w.v) { w.v = v; w.at = at; } } }, end = () => { if (run && len(sub(p, run)) > 0.5) { const q = sub(p, run); meet(q, run); was = q; } run = null; };
    for (const c of d.match(/[a-zA-Z][^a-zA-Z]*/g) || []) {
      let k = c[0].toUpperCase(); const rel = c[0] !== k, n = (c.slice(1).match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) || []).map(Number), by = SIZE[k]; if (by === undefined) return null;
      for (let i = 0; i < Math.max(1, by ? n.length / by : 1); i++) {
        const q = n.slice(i * by, (i + 1) * by), at = j => [q[j] + (rel ? p[0] : 0), q[j + 1] + (rel ? p[1] : 0)];
        if (k === 'M') { end(); p = from = at(0); was = null; k = 'L'; continue; }
        if ('LHVZ'.includes(k)) { const e = k === 'L' ? at(0) : k === 'H' ? [q[0] + (rel ? p[0] : 0), p[1]] : k === 'V' ? [p[0], q[0] + (rel ? p[1] : 0)] : from; run ||= p; p = e; if (len(sub(p, run)) >= 1.5) { const v = sub(p, run); meet(v, run); was = v; run = null; } continue; }
        end(); let a, b, e;
        if (k === 'C') { const x = at(0), y = at(2); e = at(4); a = first(sub(x, p), sub(y, p), sub(e, p)); b = first(sub(e, y), sub(e, x), sub(e, p)); }
        else if (k === 'Q') { const x = at(0); e = at(2); a = first(sub(x, p), sub(e, p)); b = first(sub(e, x), sub(e, p)); }
        else { e = at(5); let [rx, ry] = q; const f = q[2] * Math.PI / 180, C = Math.cos(f), S = Math.sin(f), h = [(p[0] - e[0]) / 2, (p[1] - e[1]) / 2], x = C * h[0] + S * h[1], y = -S * h[0] + C * h[1], g = Math.sqrt(x * x / (rx * rx) + y * y / (ry * ry)); if (g > 1) { rx *= g; ry *= g; } const m = (q[3] === q[4] ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x))), cx = m * rx * y / ry, cy = -m * ry * x / rx, s = q[4] ? 1 : -1, tan = (X, Y) => { const u = -s * (Y - cy) * rx / ry, v = s * (X - cx) * ry / rx; return [C * u - S * v, S * u + C * v]; }; a = tan(x, y); b = tan(-x, -y); }
        meet(a, p); was = b; p = e;
      }
    }
    end(); return w;
  };
  const SEEN = new Map();
  K.yarn2D = ({ ids }) => {
    YC ??= YARN_CSS.map(v => rgb(getComputedStyle(document.documentElement).getPropertyValue(v).trim()));
    const res = {};
    for (const i of ids) {
      const s = document.querySelector(`svg[data-kmp="${i}"]`); if (!s) continue;
      const list = [];
      s.querySelectorAll('path, polyline, line, circle, ellipse').forEach((e, n) => {
        if (e.closest('[data-steel], [data-mark], defs, clipPath, mask, marker, .km-legend')) return;
        const c = getComputedStyle(e), mine = !!e.closest('[data-yarn]'), loop = e.closest('[data-loop]'); const box = e.getBoundingClientRect(); if (c.stroke === 'none' || c.display === 'none' || c.visibility === 'hidden' || !(box.width || box.height)) return; let o = 1; for (let q = e; q && q !== s; q = q.parentElement) o *= +getComputedStyle(q).opacity; if (o < 0.12) return;
        const w = parseFloat(c.strokeWidth); if (!(w >= 1.6)) return;
        const m = c.stroke.match(/[\d.]+/g); if (!m || !mine && !YC.includes(m.slice(0, 3).map(Math.round).join())) return;
        const T = s.getScreenCTM().inverse().multiply(e.getScreenCTM()), cl = e.closest('[clip-path]'), cr = cl && document.querySelector(cl.getAttribute('clip-path').slice(4, -1) + ' rect'), x0 = cr ? +cr.getAttribute('x') : -1e9, x1 = cr ? x0 + +cr.getAttribute('width') : 1e9;      // (what a clip path hides is not there)
        // (a stroke measured before, and drawn the same: most of a drawing stands still from one moment to the next. The same stroke gives
        // the same list of points, by which run2D knows that it has not moved)
        const key = [e.tagName, w, c.fill === 'none' ? 0 : 1, x0, x1, ...[T.a, T.b, T.c, T.d, T.e, T.f].map(v => v.toFixed(4)), ...['d', 'points', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry'].map(q => e.getAttribute(q))].join('|'), old = SEEN.get(key), tell = q => list.push({ n, tag: e.tagName, w, loop: loop && loop.dataset.loop, faint: o < 0.25 || q.L < 5 * w, x0, x1, ...q });
        if (old !== undefined) { if (old) tell(old); return; }
        const L = e.getTotalLength ? e.getTotalLength() : 0; if (L < 3 * w) { SEEN.set(key, null); return; }
        // points along it, a new one at every M (a path may hold several pieces of yarn)
        const d = Math.max(0.35, w / 4), N = Math.min(2400, Math.ceil(L / d)), P = []; let prev = null, cur = [];
        for (let k = 0; k <= N; k++) { const q = e.getPointAtLength(L * k / N).matrixTransform(T); if (q.x < x0 || q.x > x1) { if (cur.length) { P.push(cur); cur = []; } prev = null; continue; } if (prev && Math.hypot(q.x - prev.x, q.y - prev.y) > 2.5 * L / N) { P.push(cur); cur = []; } cur.push([q.x, q.y]); prev = q; } P.push(cur);
        // the tightest bend, over a stretch of the stroke's own width
        let bend = 1e9, at = null; const r = w / 2, st = L / N, K1 = Math.max(1, Math.round(r / st));
        for (const c1 of P) for (let k = K1; k < c1.length - K1; k++) { const a = c1[k - K1], b = c1[k], q = c1[k + K1], u = [b[0] - a[0], b[1] - a[1]], v = [q[0] - b[0], q[1] - b[1]], th = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])); if (th > 0.05) { const R = (Math.hypot(...u) + Math.hypot(...v)) / 2 / (2 * Math.tan(Math.min(th, 3.1) / 2)) * 1 / r; if (R < bend) { bend = R; at = b; } } }
        const turn = e.tagName === 'path' ? K.corner(e.getAttribute('d')) : null;
        const now = { bend, at, turn, L, P: P.flat(), disc: e.tagName === 'ellipse' && c.fill !== 'none' ? T.a * e.rx.baseVal.value : 0 }; if (now.disc) now.disc = { x: T.a * e.cx.baseVal.value + T.c * e.cy.baseVal.value + T.e, y: T.b * e.cx.baseVal.value + T.d * e.cy.baseVal.value + T.f, a: now.disc, b: T.d * e.ry.baseVal.value }; if (SEEN.size > 6000) SEEN.clear(); SEEN.set(key, now); tell(now);
      });
      res[i] = list;
    }
    return res;
  };
  K.TURN = 15;
  // a 2D animation's yarn through time: bends tighter than the stroke's own half width, corners of more than K.TURN degrees, and
  // strokes that jump
  K.run2D = async ({ player, ids, ts, hop = 6, deep = 3 }) => {
    const mod = await import('/knitting-machines-3d.js'), p = window.__km[player]; p.userPaused = true; p.pause(); const rec = [];
    // (by: which carrier's yarn a loop map is drawing, where there are several. When another carrier takes over, the yarn drawn is another yarn:
    // it has not jumped. The loops are still followed one by one)
    const at = t => { p.seek(t); const y = K.yarn2D({ ids }), o = { t, y, by: Object.fromEntries(ids.map(i => [i, document.querySelector(`svg[data-kmp="${i}"] .km-map__carrier`)?.dataset.by || ''])) }; return o; };
    // how far a drawing's yarn moved, in its own units: furthest point of either frame from the other
    // (A, B: lists of strokes; a stroke that is in both, unchanged, has not moved. The nearest point is looked for in a grid of CELL units first:
    // only where there is none that near are all of them gone through)
    // (what lies under a filled ring, the disc that carries a loop's letter, cannot be seen, so it is not there: under, for either frame)
    const CELL = 6, far = (A, B, odd = new Set(), [x0, x1] = [-1e9, 1e9], under = [[], []]) => {
      const n = l => l.reduce((a, q) => a + q.length, 0); if (!n(A) || !n(B)) return 0; let w = 0;
      for (const [X, Y, discs] of [[A, B, under[0]], [B, A, under[1]]]) {
        const same = new Set(Y), G = new Map(), at = (x, y) => Math.floor(x / CELL) * 100003 + Math.floor(y / CELL); let ready = false;
        for (const P of X) {
          if (odd.has(P) || same.has(P)) continue; if (!ready) { for (const Q of Y) for (const q of Q) { const k = at(q[0], q[1]), l = G.get(k); if (l) l.push(q); else G.set(k, [q]); } ready = true; }
          for (let i = 0; i < P.length; i += 3) {
            const [x, y] = P[i]; if (discs.some(o => ((x - o.x) / o.a) ** 2 + ((y - o.y) / o.b) ** 2 < 0.98)) continue; let b = Math.min(x - x0, x1 - x) ** 2, near = 1e18; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const q of G.get(at(x + u * CELL, y + v * CELL)) || []) { const d = (x - q[0]) ** 2 + (y - q[1]) ** 2; if (d < near) near = d; }
            if (near > CELL * CELL && b > w) for (const Q of Y) for (const q of Q) { const d = (x - q[0]) ** 2 + (y - q[1]) ** 2; if (d < near) near = d; }
            b = Math.min(b, near); if (b > w) w = b;
          }
        }
      }
      return Math.sqrt(w);
    };
    // (a loop map's loops are followed one by one: a loop that is there in both moments may not have jumped. A new one
    // appears on the yarn, an old one fades as it leaves its needle; what is all but faded is gone)
    const mid = P => P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length], [0, 0]);
    const hops = (a, b) => { const o = {}; for (const i of ids) {
      const all = [a.y[i] || [], b.y[i] || []], was = new Map(all[0].filter(l => l.loop).map(l => [l.loop, l])), now = new Set(all[1].map(l => l.loop)), odd = new Set(all[0].filter(l => l.faint || l.loop && !now.has(l.loop)).concat(all[1].filter(l => l.faint || l.loop && !was.has(l.loop))).map(l => l.P)); let w = a.by[i] !== b.by[i] ? 0 : far(all[0].map(l => l.P), all[1].map(l => l.P), odd, all.flat().map(l => [l.x0, l.x1]).find(q => q[0] > -1e9), all.map(q => q.map(l => l.disc).filter(Boolean))), who = 'yarn';
      for (const l of all[1]) if (l.loop && was.has(l.loop) && l.P.length && was.get(l.loop).P.length) { const p = mid(l.P), q = mid(was.get(l.loop).P), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > w) { w = d; who = 'loop ' + l.loop; } } if (w > hop) o[i] = { v: w, who };
    } return o; };
    const keep = (f, h) => rec.push({ t: f.t, bend: Object.fromEntries(ids.map(i => [i, (f.y[i] || []).filter(l => l.bend < 1).map(l => ({ n: l.n, tag: l.tag, v: l.bend, at: l.at }))])), turn: Object.fromEntries(ids.map(i => [i, (f.y[i] || []).filter(l => l.turn && l.turn.v > K.TURN).map(l => ({ n: l.n, ...l.turn }))])), hop: h });
    // (at the finest step: is it a jump, or does it only go fast? A jump stays, however short the time; a move gets shorter)
    const top = h => Math.max(0, ...Object.values(h).map(q => q.v)), jump = (a, b, h) => { for (let i = 0; i < 9 && top(h); i++) { const m = at((a.t + b.t) / 2), l = hops(a, m), r = hops(m, b); if (top(l) >= top(r)) { b = m; h = l; } else { a = m; h = r; } } return h; };
    const step = (a, b, d) => { const h = hops(a, b); if (d > 0 && Object.keys(h).length) { const m = at((a.t + b.t) / 2); step(a, m, d - 1); step(m, b, d - 1); } else keep(b, Object.keys(h).length ? jump(a, b, h) : h); };
    // (the 3D views beside the drawing are not painted meanwhile)
    mod.PROBE.view = () => false; let last = at(ts[0]); keep(last, {});
    for (let i = 1; i < ts.length; i++) { const f = at(ts[i]); step(last, f, deep); last = f; }
    mod.PROBE.view = null; return rec;
  };

  // ---------------------------------------------------------------------------------------------
  // which loops are on which needles, read off the drawn meshes (check-logic.mjs)
  //
  // A needle's stem runs from its hook back into the bed. A yarn is ON the needle when it passes over that line: it crosses the
  // plane down the needle's middle on the hook's side of the stem, behind the hook's front. (A yarn that only lies near a needle,
  // in the gap past its hook, does not.) Crossings one way and back again cancel, so a yarn that doubles over a needle counts by
  // the turns that hold.
  // How high a needle stands is said by its own parts: half way, its rivet is out of the bed and the latch's spoon is not (a loop
  // on it lies on the open latch); at clearing height the spoon is out too (the loop is behind the latch); at transfer height
  // the whole transfer spring is out. u: how far its head is out, over the bed's edge
  // ---------------------------------------------------------------------------------------------
  const BED_OF = { front: 'F', back: 'B', 'back upper': 'U', 'front upper': 'O' }, bedId = (name, what) => name.endsWith(' ' + what) ? BED_OF[name.slice(0, -what.length - 1)] : undefined;
  const reach = m => (m.userData.kmpR ??= (() => { const P = m.geometry.attributes.position, b = [1e9, -1e9]; for (let i = 0; i < P.count; i++) { b[0] = Math.min(b[0], P.getY(i)); b[1] = Math.max(b[1], P.getY(i)); } return b; })());
  K.state = scene => {
    const S = K.read(scene), out = { needles: [], eyelets: [], guides: [], beds: {} }, V = scene.position.constructor, groups = [], from = {};
    scene.traverse(g => { const b = bedId(g.name, 'bed'); if (b) { const e = g.matrixWorld.elements; from[b] = [e[12], e[13], e[14]]; if (shown(g)) out.beds[b] = from[b]; } else if (bedId(g.name, 'needle') && shown(g)) groups.push(g); });
    const bb = S.yarn.map(y => { const { X, n } = y.line, b = [1e9, -1e9]; for (let i = 0; i < n; i++) { const x = X[i * 3]; if (x < b[0]) b[0] = x; if (x > b[1]) b[1] = x; } return b; });
    for (const g of groups) {
      const e = g.matrixWorld.elements, ax = [e[0], e[1], e[2]], au = [e[4], e[5], e[6]], an = [e[8], e[9], e[10]], t = [e[12], e[13], e[14]], bed = bedId(g.name, 'needle'), o = from[bed] || [0, 0, 0];
      const part = n => g.children.find(c => c.name === n), latch = g.children.find(c => c.isGroup || c.type === 'Group'), tip = reach(part('stem and hook'))[1], piv = part('rivet').position.y, spoon = piv - Math.max(...latch.children.map(c => reach(c)[1])), spring = reach(part('transfer spring'))[0], on = [];
      S.yarn.forEach((y, yi) => {
        if (bb[yi][1] < t[0] - 1 || bb[yi][0] > t[0] + 1) return;
        const { X, n, closed } = y.line, m = closed ? n : n - 1; let net = 0, sa = 0, c = 0; const at = []; let px = (X[0] - t[0]) * ax[0] + (X[1] - t[1]) * ax[1] + (X[2] - t[2]) * ax[2];
        for (let i = 0; i < m; i++) {
          const q = ((i + 1) % n) * 3, qx = (X[q] - t[0]) * ax[0] + (X[q + 1] - t[1]) * ax[1] + (X[q + 2] - t[2]) * ax[2];
          if (px < 0 !== qx < 0) {
            const f = px / (px - qx), o = i * 3, x = X[o] + (X[q] - X[o]) * f - t[0], v = X[o + 1] + (X[q + 1] - X[o + 1]) * f - t[1], w = X[o + 2] + (X[q + 2] - X[o + 2]) * f - t[2], a = x * au[0] + v * au[1] + w * au[2], b = x * an[0] + v * an[1] + w * an[2];
            if (a < tip && a > -60 && b > -0.35 && b < 7) { net += qx > px ? 1 : -1; sa += a; c++; at.push([x + t[0], v + t[1], w + t[2], i]); }
          }
          px = qx;
        }
        if (net) on.push({ y: y.name, n: Math.abs(net), a: sa / c, at });
      });
      on.sort((p, q) => p.a - q.a);                       // (the furthest from the hook first: the oldest)
      out.needles.push({ bed, x: t[0], z: t[2], u: (t[0] - o[0]) * au[0] + (t[1] - o[1]) * au[1] + (t[2] - o[2]) * au[2], piv, spoon, spring, on });
    }
    scene.traverse(m => { if (!shown(m) || (m.name !== 'carrier eyelet' && m.name !== 'guide eyelet')) return; const p = new V().setFromMatrixPosition(m.matrixWorld), z = m.name === 'guide eyelet' ? out.guides : out.eyelets; z.push({ x: p.x, y: p.y, z: p.z, by: m.parent?.userData.by }); });       // (by: which carrier it is, where one takes over from another)
    out.lines = S.yarn.map(y => ({ y: y.name, X: y.line.X, n: y.line.n, plum: y.line.plum })); return out;
  };
  // a float: where the yarn `fresh` lies past the needle at x, and where the loop `held` that this needle keeps hangs beside it.
  // Which of them is nearer the front (+z)? Asked once the float has come down past the loop's head, to where its legs are (level: on
  // bare needles nothing draws the yarn down yet: there the float lies level with the loop's head, in front of the hook that holds it)
  const floatOf = (st, x, fresh, held, level = false) => {
    const A = st.lines.find(l => l.y === fresh), B = st.lines.find(l => l.y === held); if (!A || !B) return null; let y = 0, z = 0, n = 0; for (let i = 0; i < A.n; i++) if (Math.abs(A.X[i * 3] - x) < 0.6) { y += A.X[i * 3 + 1]; z += A.X[i * 3 + 2]; n++; } if (!n) return null; y /= n; z /= n; let top = -1e9; for (let i = 0; i < B.n; i++) if (Math.abs(B.X[i * 3] - x) < 2.3) top = Math.max(top, B.X[i * 3 + 1]); if (level) { const q = st.needles.find(q => q.bed === 'F' && Math.abs(q.x - x) < 0.5); if (!q || !q.on.some(o => o.y === held)) return null; let w = 0, m = 0; for (let i = 0; i < B.n; i++) if (Math.abs(B.X[i * 3] - x) < 0.6) { w += B.X[i * 3 + 2]; m++; } return m ? z - w / m : null; } if (y > top - 1.5) return null;
    let w = 0, m = 0; for (let i = 0; i < B.n; i++) { const d = Math.abs(B.X[i * 3] - x); if (d > 0.5 && d < 2.3 && Math.abs(B.X[i * 3 + 1] - y) < 2.5) { w += B.X[i * 3 + 2]; m++; } } return m ? z - w / m : null;
  };
  // the same off a loop map: needles (their hooks' heights over the bed's edge, in pixels), rings, the carrier's mark, the names of the heights
  K.mapState = host => {
    const svg = host.querySelector('svg'), num = (e, a) => +e.getAttribute(a), shift = e => { const m = /translate\((-?[\d.]+)[ ,]+(-?[\d.]+)\)/.exec(e.getAttribute('transform') || ''); return m ? [+m[1], +m[2]] : [0, 0]; }, on = e => { for (let q = e; q && q !== svg; q = q.parentNode) if (q.style && q.style.display === 'none') return false; return true; };
    const edges = [...svg.querySelectorAll('.km-map__edge')].map(l => ({ y: num(l, 'y1'), dx: shift(l.parentNode)[0] })).sort((a, b) => b.y - a.y), words = [...svg.querySelectorAll('.km-map__t')].map(t => ({ y: num(t, 'y') - 3.5, s: t.textContent })), levels = [...svg.querySelectorAll('.km-map__level')].map(l => { const y = num(l, 'y1'), t = words.filter(w => Math.abs(w.y - y) < 1); return { y: edges[0].y - y, s: t.map(w => w.s).join(' ') }; });
    const labels = [...svg.querySelectorAll('.km-map__n')].filter(on).map(t => ({ x: num(t, 'x'), y: num(t, 'y'), s: t.textContent }));
    const needles = [...svg.querySelectorAll('.km-map__needle')].filter(on).map(g => { const l = g.querySelector('line'), x = num(l, 'x1'), y1 = num(l, 'y1'), y2 = num(l, 'y2'), front = y1 > y2, y = y2 + (front ? -4 : 4), e = edges[front ? 0 : 1].y, t = labels.filter(q => Math.abs(q.x - x) < 1 && (front ? q.y > e : q.y < e))[0]; return { bed: front ? 'F' : 'B', x, y, u: front ? e - y : y - e, no: t && t.s }; });
    const loops = [...svg.querySelectorAll('.km-map__loop')].filter(on).map(g => { const [x, y] = shift(g), f = g.querySelector('g').style.opacity; return { id: g.dataset.loop, x, y, off: f !== '' && +f < 0.999 }; }), car = svg.querySelector('.km-map__carrier');
    return { needles, loops, levels, rack: edges[1] ? edges[1].dx : 0, eyelets: car && on(car) ? [{ x: shift(car)[0], by: car.dataset.by || undefined }] : [] };
  };
  // the letters: on a loop map, each loop's own; in the view from the side, the needles that stand in the cut with what they hold (and
  // where on the picture it lies over them), and for every letter shown where its pointer ends, on which yarn, which yarn lies in front there,
  // and how far away each yarn can be seen (nothing in front of it) within 30 px; a yarn's name with a * is the part of it drawn in plum, the followed loop. (The words are put in their places after the drawing is made.)
  const lettersOf = host => [...host.querySelectorAll('.km-map__loop')].filter(g => g.style.display !== 'none' && !(+(g.querySelector('g').style.opacity || 1) < 0.3)).map(g => ({ id: g.dataset.loop, s: g.querySelector('text').textContent }));
  const cutOf = (v, scene, cam) => {
    const st = K.state(scene), V = scene.position.constructor, seen = q => (v.clip || []).every(p => p.distanceToPoint(q) >= 0), box = v.canvas.getBoundingClientRect(), px = q => { const w = q.clone().project(cam); return [(w.x + 1) / 2 * box.width, (1 - w.y) / 2 * box.height, w.z]; }; cam.updateMatrixWorld(true);
    const yarns = st.lines.filter(l => /^c\d+$/.test(l.y)).map(l => { const run = []; let top = null; for (let i = 0; i < l.n; i++) { const q = new V(l.X[i * 3], l.X[i * 3 + 1], l.X[i * 3 + 2]); if (!seen(q)) { run.push(null); continue; } const at = px(q); at.push(l.y + (l.plum && l.plum[i] ? '*' : '')); run.push(at); if (!top || at[1] < top[1]) top = at; } return { y: l.y, run, top }; }).filter(l => l.top);
    return { needles: st.needles.map(q => ({ bed: q.bed, x: q.x, on: q.on.map(o => ({ y: o.y, n: o.n, a: o.a, px: o.at.map(p => [...px(new V(...p)), p[3]]) })) })), yarns, w: box.width, h: box.height, r: 0.4 * box.height * cam.zoom / (cam.top - cam.bottom) };
  };
  const inFront = (cut, x, y, r = cut.r) => {
    const near = [], seen = {}; for (const l of cut.yarns) for (let i = 0; i < l.run.length - 1; i++) { const a = l.run[i], b = l.run[i + 1]; if (a && b && Math.hypot(a[0] - x, a[1] - y) < 40) near.push([a[3], a, b, i]); }
    const front = (x, y) => { let w = null; for (const [n, a, b, i] of near) { const ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); if (Math.hypot(a[0] + ux * t - x, a[1] + uy * t - y) > r) continue; const z = a[2] + (b[2] - a[2]) * t; if (!w || z < w.z) w = { z, n, i }; } return w; };
    for (const [n, a] of near) { const d = Math.hypot(a[0] - x, a[1] - y); if (d < 30 && !(seen[n] <= d) && front(a[0], a[1])?.n === n) seen[n] = d; } const f = front(x, y); return { front: f && f.n, i: f && f.i, seen };
  };
  const pointed = (host, cut) => [...host.querySelectorAll('.km3-lab')].filter(g => g.style.display !== 'none' && /^[A-H]$/.test(g.textContent.trim())).map(g => { const d = g.querySelector('circle'), x = +d.getAttribute('cx'), y = +d.getAttribute('cy'); let w = null; for (const l of cut.yarns) for (let i = 0; i < l.run.length - 1; i++) { const a = l.run[i], b = l.run[i + 1]; if (!a || !b) continue; const ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))), e = Math.hypot(a[0] + ux * t - x, a[1] + uy * t - y); if (!w || e < w.d) w = { d: e, y: l.y }; } return { s: g.textContent.trim(), line: d.style.display !== 'none', at: [x, y], ...w, ...inFront(cut, x, y) }; });
  // both, at every one of the player's times ts. floats: [[needle's place in the front bed, the float's yarn, the loop's yarn], ...].
  // side: the view from the side, whose letters are read
  K.states = async ({ player, ts, view = null, map = false, floats = [], side = null }) => {
    const mod = view && await import('/knitting-machines-3d.js'), p = window.__km[player], rec = [], host = map && document.querySelector(`[data-km="${player}"] .km-an__map`); p.userPaused = true; p.pause(); let f = null;
    const flank = side && document.querySelector(`[data-km3d="${side}"]`); if (view) mod.PROBE.view = (v, scene, cam) => { if (side && v.host === flank && !f.cut) f.cut = cutOf(v, scene, cam); if (v.host.dataset.km3d === view && !f.solid) { f.solid = K.state(scene); if (floats.length) { const F = f.solid.needles.filter(q => q.bed === 'F').sort((a, b) => a.x - b.x); f.floats = floats.map(([k, a, b, level]) => floatOf(f.solid, F[k].x, a, b, level)); } delete f.solid.lines; } return false; };
    for (const T of ts) { f = { T, t: 0 }; p.seek(T); f.t = p.scene.now.t; if (host) { f.map = K.mapState(host); f.map.letters = lettersOf(host); } if (f.cut) { await null; await null; const { yarns, ...cut } = f.cut; for (const q of cut.needles) for (const o of q.on) o.open = o.px.map(([x, y, , i]) => { const w = inFront(f.cut, x, y, 1.7 * f.cut.r); return (w.front || '').replace('*', '') === o.y && Math.abs(w.i - i) < 20; }); f.cut = { ...cut, letters: pointed(flank, f.cut), heads: Object.fromEntries(yarns.map(l => [l.y, l.top])) }; } rec.push(f); }
    if (view) mod.PROBE.view = null; return rec;
  };
  // ---------------------------------------------------------------------------------------------
  // the sweater's two drawings, at rest between two passes: the loops on the bed map and on the machine, each on the needle nearest to it
  // ---------------------------------------------------------------------------------------------
  K.sweater = async ({ ts }) => {
    const mod = await import('/knitting-machines-3d.js'), p = window.__km.garment, rec = [], host = document.querySelector('[data-km="garment"] .km-an__map'); p.userPaused = true; p.pause(); let f = null;
    const solid = scene => {
      let bars = null; const cars = []; scene.traverse(m => { if (m.name === 'needles and loops') bars = m; if (m.name === 'carrier' && !m.isMesh) cars.push(m.position.x); }); const P = bars.geometry.attributes.position, C = bars.geometry.attributes.color, n = bars.geometry.drawRange.count, stems = [], loops = [];
      for (let i = 0; i + 36 <= n; i += 36) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let j = i; j < i + 36; j++) for (let k = 0; k < 3; k++) { const v = P.array[j * 3 + k]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } const mid = lo.map((v, k) => (v + hi[k]) / 2), size = hi.map((v, k) => v - lo[k]); if (Math.abs(size[0] - 3.4) < 0.05 && Math.abs(size[1] - 3) < 0.05) loops.push({ at: mid }); else stems.push({ x: mid[0], y: [lo[1], hi[1]], z: [lo[2], hi[2]] }); } void C;
      // a stem's bed: which side of the gap it lies on, and whether it is steep (a lower bed) or nearly level (an upper one). Its head is its upper end, at the gap
      for (const q of stems) { const front = q.z[0] + q.z[1] > -5, steep = q.y[1] - q.y[0] > 8; q.bed = front ? (steep ? 'F' : 'O') : steep ? 'B' : 'U'; q.head = [q.y[1], front ? q.z[0] : q.z[1]]; }
      const by = {}; for (const q of stems) (by[q.bed] ||= []).push(q); for (const b in by) by[b].sort((a, c) => a.x - c.x).forEach((q, k) => { q.k = k; });
      return { loops: loops.map(({ at }) => { let w = null; for (const q of stems) { const d = Math.hypot(q.x - at[0], q.head[0] - at[1], q.head[1] - at[2]); if (!w || d < w.d) w = { d, id: q.bed + q.k }; } return w; }), cars, x: Object.fromEntries(Object.entries(by).map(([b, l]) => [b, l[0].x])) };
    };
    const flat = () => {
      const svg = host.querySelector('svg'), rows = {}, all = [...svg.querySelectorAll('.km-beds__needle')].map(e => { const m = /M(-?[\d.]+),(-?[\d.]+) V(-?[\d.]+)/.exec(e.getAttribute('d')); return { x: +m[1], y: +m[2], y2: +m[3] }; }); for (const q of all) (rows[Math.round(q.y)] ||= []).push(q); const ys = Object.keys(rows).map(Number).sort((a, b) => a - b), names = ys.length === 4 ? 'UFBO' : 'BF'; ys.forEach((y, i) => rows[y].sort((a, b) => a.x - b.x).forEach((q, k) => { q.id = names[i] + k; }));
      const loops = [...svg.querySelectorAll('.km-beds__loop')].filter(e => e.style.display !== 'none').map(e => { const x = +e.getAttribute('cx'), y = +e.getAttribute('cy'); let w = null; for (const q of all) { const d = Math.hypot(q.x - x, (y - q.y2) * 0.5); if (!w || d < w.d) w = { d, id: q.id }; } return { ...w, name: e.dataset.loop }; });
      return { loops };
    };
    mod.PROBE.view = (v, scene) => { if (v.host.dataset.km3d === 'garment-main' && !f.solid) f.solid = solid(scene); return false; };
    for (const T of ts) { f = { T }; p.seek(T); f.t = p.scene.now.t; f.map = flat(); rec.push(f); } mod.PROBE.view = null; return rec;
  };
  // the two needles of section 02: which loop is where on each, read off the meshes. in the hook: between the rivet (or the slider's step) and the hook
  K.compound = async ({ ts }) => {
    const mod = await import('/knitting-machines-3d.js'), p = window.__km.compound, rec = []; p.userPaused = true; p.pause(); let f = null;
    mod.PROBE.view = (v, scene) => { if (v.host.dataset.km3d !== 'compound' || f.on) return false; const S = K.read(scene); f.on = {}; for (const [k, name] of [['latch', 'latch needle'], ['compound', 'compound needle']]) { let g = null, sl = null; scene.traverse(o => { if (o.name === name) g = o; }); const e = g.matrixWorld.elements, au = [e[4], e[5], e[6]], an = [e[8], e[9], e[10]], ax = [e[0], e[1], e[2]], t = [e[12], e[13], e[14]]; g.traverse(o => { if (o.name === 'slider') sl = o; }); const l = f.on[k] = [];
      for (const y of S.yarn) { const { X, n, closed } = y.line; let net = 0, a = 0, c = 0; for (let i = 0; i < (closed ? n : n - 1); i++) { const P = [i, (i + 1) % n].map(j => [X[j * 3] - t[0], X[j * 3 + 1] - t[1], X[j * 3 + 2] - t[2]]), d = P.map(q => q[0] * ax[0] + q[1] * ax[1] + q[2] * ax[2]); if (d[0] < 0 === d[1] < 0) continue; const w = d[0] / (d[0] - d[1]), q = P[0].map((v, j) => v + (P[1][j] - v) * w), b = q[0] * an[0] + q[1] * an[1] + q[2] * an[2], h = q[0] * au[0] + q[1] * au[1] + q[2] * au[2]; if (b > 0 && b < 6 && h < 1.5 && h > -30) { net += d[1] > d[0] ? 1 : -1; a += h; c++; } } if (net) l.push({ y: y.name, a: a / c }); } if (sl) f.slide = sl.position.y; } return false; };
    for (const T of ts) { f = { T }; p.seek(T); f.t = p.scene.now.t; f.i = p.scene.now.i; rec.push(f); } mod.PROBE.view = null; return rec;
  };
  // ---------------------------------------------------------------------------------------------
  // a notation panel read back off its drawing: two rows of dots (needles), a yarn, arrows
  // ---------------------------------------------------------------------------------------------
  K.panels = async ({ pick, sel }) => {
    if (pick && pick.tab) document.querySelector(`[data-km="notation"] [role="tab"][data-act="${pick.tab}"]`).click();
    if (pick && pick.preset) { window.__km.howto.minichart.load(pick.preset); const c = document.querySelector(`[data-km="minichart"] .km-mc__cell[data-r="${pick.row}"][data-k="0"]`); c.focus(); c.dispatchEvent(new Event('pointerleave')); }
    await null;
    return [...document.querySelectorAll(sel)].map(svg => {
      const dots = [...svg.querySelectorAll('circle')].filter(c => Math.abs(+c.getAttribute('r') - 3.4) < 0.3).map(c => ({ x: +c.getAttribute('cx'), y: +c.getAttribute('cy'), full: c.getAttribute('fill') !== 'none' }));
      const ys = [...new Set(dots.map(d => Math.round(d.y)))].sort((a, b) => a - b), rowOf = d => (Math.round(d.y) === ys[0] ? 'B' : 'F');
      const row = { F: [], B: [] }; for (const d of dots) row[ys.length < 2 ? 'F' : rowOf(d)].push(d); for (const b of ['F', 'B']) row[b].sort((p, q) => p.x - q.x);
      const pitch = row.F.length > 1 ? row.F[1].x - row.F[0].x : 22;
      const times = [...svg.querySelectorAll('text')].map(t => ({ s: t.textContent, x: +t.getAttribute('x'), y: +t.getAttribute('y') })).filter(t => /^×\d/.test(t.s));
      for (const d of dots) { const t = times.find(t => Math.abs(t.x - d.x) < pitch * 0.6 && Math.abs(t.y - d.y) < 16); d.count = d.full ? (t ? +t.s.slice(1) : 1) : 0; d.sweep = 0; }
      // strokes: a straight two-point line is an arrow's shaft, the rest is yarn
      let dir = 0; const moves = [];
      for (const e of svg.querySelectorAll('path')) {
        const d = e.getAttribute('d') || '', w = parseFloat(e.getAttribute('stroke-width') || '0'); if (e.getAttribute('fill') !== 'none' && e.getAttribute('fill') != null || !w || e.getAttribute('stroke') === 'none') continue;
        const nums = d.match(/-?\d+(\.\d+)?/g) || [];
        if (/^M[^CQ]*L[^CQLM]*$/.test(d.trim()) && nums.length === 4) {
          const [xa, ya, xb, yb] = nums.map(Number); if (Math.abs(ya - yb) < 20) continue;
          const near = (x, y) => { let w = null; for (const b of ['F', 'B']) row[b].forEach((q, k) => { const r = Math.hypot(q.x - x, q.y - y); if (!w || r < w.r) w = { r, id: b + (k + 1) }; }); return w.id; };
          moves.push([near(xa, ya), near(xb, yb)]); continue;
        }
        if (!/[CQAH]/.test(d)) continue;
        const L = e.getTotalLength(), N = Math.ceil(L / 0.5); if (L < pitch) continue; let p = e.getPointAtLength(0); const p0 = p;
        for (let i = 1; i <= N; i++) { const q = e.getPointAtLength(L * i / N); for (const o of dots) { if (Math.abs(p.x - o.x) > pitch * 0.46 || Math.abs(p.y - o.y) > 14) continue; const a = Math.atan2(p.y - o.y, p.x - o.x), b = Math.atan2(q.y - o.y, q.x - o.x); let t = b - a; while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; o.sweep += t; } p = q; }
        if (Math.abs(p.x - p0.x) > pitch) dir = Math.sign(p.x - p0.x);
      }
      const out = b => row[b].map(d => ({ count: d.count, yarn: Math.abs(d.sweep) > 2.05 * Math.PI ? 'K' : Math.abs(d.sweep) > 1.25 * Math.PI ? 'T' : '.' }));
      return { F: out('F'), B: out('B'), moves, dir, rack: row.F.length && row.B.length ? Math.round((row.B[0].x - row.F[0].x) / pitch) : 0 };
    });
  };
  // ---------------------------------------------------------------------------------------------
  // the three rule cards of section 10, read back: a lower and an upper bed, the loops on their needles (oldest first; one with
  // no letter is a 'loop'), and an arrow from one needle to another
  // ---------------------------------------------------------------------------------------------
  K.cards = () => Object.fromEntries([...document.querySelectorAll('[data-km="rules"] [data-rule]')].map(card => {
    const svg = card.querySelector('svg'), num = (e, a) => +e.getAttribute(a), near = (l, f) => l.reduce((w, q) => { const d = f(q); return !w || d < w.d ? { q, d } : w; }, null);
    const beds = [...svg.querySelectorAll('rect')].map(r => ({ x: num(r, 'x'), y: num(r, 'y'), w: num(r, 'width') })), y0 = Math.min(...beds.map(b => b.y)), rows = [beds.filter(b => b.y > y0 + 1), beds.filter(b => b.y <= y0 + 1)].map(l => l.sort((a, b) => a.x - b.x));
    const paths = [...svg.querySelectorAll('path')].map(e => e.getAttribute('d')), hooks = paths.map(d => /^M(-?[\d.]+),(-?[\d.]+) V(-?[\d.]+)/.exec(d)).filter(Boolean).map(m => ({ x: +m[1], y: +m[3], up: +m[3] > +m[2] }));
    const words = [...svg.querySelectorAll('text')].map(t => ({ x: num(t, 'x'), y: num(t, 'y'), s: t.textContent })), rings = [...svg.querySelectorAll('ellipse')].map(e => { const x = num(e, 'cx'), y = num(e, 'cy'), t = words.find(t => Math.abs(t.x - x) < 1 && Math.abs(t.y - y) < 6); return { x, y, s: t ? t.s : 'loop' }; });
    const arrows = paths.map(d => /^M(-?[\d.]+),(-?[\d.]+) L(-?[\d.]+),(-?[\d.]+)$/.exec(d)).filter(Boolean).map(m => m.slice(1).map(Number));
    return [card.dataset.rule, rows[0].map((low, i) => {
      const up = rows[1][i], N = [low, up].map((b, j) => hooks.filter(h => h.up === !!j && h.x > b.x - 0.5 && h.x < b.x + b.w + 0.5).sort((a, c) => a.x - c.x).map((h, k) => ({ ...h, bed: j ? 'up' : 'low', k: k + 1, on: [] }))), all = N.flat(), x1 = Math.min(low.x, up.x), x2 = Math.max(low.x + low.w, up.x + up.w), mid = (N[0][0].y + N[1][0].y) / 2, here = x => x > x1 && x < x2;
      for (const r of rings) if (here(r.x)) near(all.filter(n => (n.bed === 'up') === r.y < mid), n => Math.abs(n.x - r.x)).q.on.push(r); for (const n of all) n.on.sort((a, b) => Math.abs(b.y - n.y) - Math.abs(a.y - n.y));
      const a = arrows.find(a => here(a[0])), at = (x, y) => near(all.filter(n => (n.bed === 'up') === y < mid), n => Math.abs(n.x - x)).q, from = a && at(a[0], a[1]), to = a && at(a[2], a[3]);
      return { low: N[0].map(n => n.on.map(r => r.s)), up: N[1].map(n => n.on.map(r => r.s)), go: a ? [from.bed, from.k, to.k] : null, apart: a ? Math.abs(from.x - to.x) / (low.w / N[0].length) : 0, rack: Math.round((N[1][0].x - N[0][0].x) / (low.w / N[0].length)) };
    })];
  }));
  // the faults the negative control plants in a drawn frame: each must be found, by its own rule
  K.faults = {
    // a stretch of yarn carried into the nearest needle's stem
    steel: S => { const s = S.steel.find(o => o.name.endsWith('stem and hook')), y = K.mine(S, s); y.line = K.bent(y.line, p => { const q = [s.t[0], s.t[1], s.t[2]], d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), k = Math.max(0, 1 - d / 6) ** 0.5; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; }); },
    // one yarn laid along another
    yarn: S => { const [a, b] = S.yarn.filter(y => y.line.n > 20); const X = b.line.X.slice(), r = b.line.r * 0.6; for (let i = 0; i < b.line.n; i++) X[i * 3 + 1] += r; a.line = { key: 'plant', X, n: b.line.n, closed: b.line.closed, r: a.line.r }; },
    // a fold tighter than the yarn is thick
    bend: S => { const y = S.yarn.find(y => y.line.n > 30), X = y.line.X.slice(), n = y.line.n, m = n >> 1, r = y.line.r; for (let i = m; i < n; i++) { const o = i * 3; X[o] = y.line.X[(2 * m - i > 0 ? 2 * m - i : 0) * 3]; X[o + 1] = y.line.X[(2 * m - i > 0 ? 2 * m - i : 0) * 3 + 1] + 0.5 * r; X[o + 2] = y.line.X[(2 * m - i > 0 ? 2 * m - i : 0) * 3 + 2]; } y.line = { key: 'plant', X, n, closed: false, r }; },
    // one point pulled out of line
    corner: S => { const y = S.yarn.find(y => y.line.n > 30), X = y.line.X.slice(), m = (y.line.n >> 1) * 3; X[m + 1] += 0.9 * y.line.r; y.line = { ...y.line, key: 'plant', X, self: null, yy: undefined, boxes: null }; },
    // a yarn gone black over the needles
    dark: S => { const among = l => { for (let i = 20; i < l.n - 20; i++) if (l.X[i * 3] > 8 && l.X[i * 3] < 24 && l.X[i * 3 + 1] > -4 && l.X[i * 3 + 1] < 3) return i; return 0; }, y = S.yarn.find(y => y.line.own && !/^yarn from the/.test(y.name) && among(y.line)), own = Float64Array.from(y.line.own), m = among(y.line); for (let i = m - 4; i < m + 4; i++) own[i] = 0.05; y.line = { ...y.line, key: 'plant', own, self: null, yy: undefined, boxes: null }; },
    // two points run together
    segment: S => { const y = S.yarn.find(y => y.line.n > 30), X = y.line.X.slice(), m = (y.line.n >> 1) * 3; for (let a = 0; a < 3; a++) X[m + a] = X[m - 3 + a] + 0.02 * (X[m + a] - X[m - 3 + a]); y.line = { ...y.line, key: 'plant', X, self: null, yy: undefined, boxes: null }; },
  };
  K.mine = (S, s) => { let w = null; for (const y of S.yarn) for (let i = 0; i < y.line.n; i++) { const d = Math.hypot(y.line.X[i * 3] - s.t[0], y.line.X[i * 3 + 1] - s.t[1], y.line.X[i * 3 + 2] - s.t[2]); if (!w || d < w.d) w = { d, y }; } return w.y; };
  K.bent = (l, f) => { const X = l.X.slice(); for (let i = 0; i < l.n; i++) { const q = f([X[i * 3], X[i * 3 + 1], X[i * 3 + 2]]); X[i * 3] = q[0]; X[i * 3 + 1] = q[1]; X[i * 3 + 2] = q[2]; } return { key: 'plant', X, n: l.n, closed: l.closed, r: l.r }; };
  // one frame measured clean and with a fault in it: the breaches the fault added
  K.control = async ({ player, t, fault }) => {
    const mod = await import('/knitting-machines-3d.js'), p = window.__km[player]; p.userPaused = true; p.pause();
    const go = plant => { let o = null; K.plant = plant; mod.PROBE.view = (v, scene) => { if (!o) o = K.measure(scene).out; return false; }; p.seek(t); mod.PROBE.view = null; K.plant = null; return new Map(o.map(q => [[q.rule, q.a, q.b].join('|'), q.v])); };
    p.seek(0); const a = go(null); p.seek(0); const b = go(K.faults[fault]);
    return [...b].filter(([k, v]) => !a.has(k) || Math.abs(a.get(k) - v) > 0.02).map(([k]) => k);
  };
  // a frozen copy of a frame's centrelines (the page reuses its tubes)
  K.freeze = ys => ys.map(y => ({ name: y.name, fed: y.fed, line: { seen: y.line.seen, X: y.line.X, n: y.line.n, closed: y.line.closed, r: y.line.r, len: y.line.len } }));
})();
