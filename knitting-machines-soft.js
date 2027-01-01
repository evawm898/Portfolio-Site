// Field Notes No. 05, "Needle by Needle": the 3D drawings where the browser has no WebGL.
//
// The same scene, the same meshes, drawn by a small renderer of our own: every triangle is turned into pixels here, the
// nearest one wins (a depth buffer), and each corner is shaded by the page's own lights. It knows what these scenes use
// and nothing more: orthographic and perspective cameras, plain or per-point colours, smooth normals, planes that cut the scene open.
const SRGB = new Uint8ClampedArray(4097); for (let i = 0; i <= 4096; i++) { const c = i / 4096; SRGB[i] = Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)); }
const BUF = new WeakMap(); let S = new Float32Array(0), C = new Float32Array(0), D = new Float32Array(0);
const room = n => { if (S.length < n * 3) { const m = Math.ceil(n * 1.3); S = new Float32Array(m * 3); C = new Float32Array(m * 3); D = new Float32Array(m * 8); } };
export function render(ctx, v, scene, cam) {
  // drawn at twice the size and scaled down while that is cheap: smooth edges
  const ss = v.w * v.h * 4 < 2.4e6 ? 2 : 1, W = v.w * ss, H = v.h * ss; let B = BUF.get(v); if (!B || B.W !== W || B.H !== H) { const c = document.createElement('canvas'); c.width = W; c.height = H; BUF.set(v, B = { W, H, c, x: c.getContext('2d'), z: new Float32Array(W * H), img: new ImageData(W, H) }); }
  const px = B.img.data, Z = B.z, bg = scene.background; Z.fill(-1e9); { const u = new Uint32Array(px.buffer), g = q => SRGB[Math.round(Math.min(1, q) * 4096)]; u.fill((255 << 24 | g(bg.b) << 16 | g(bg.g) << 8 | g(bg.r)) >>> 0); }
  scene.updateMatrixWorld(); const e = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements, far = !!cam.isPerspectiveCamera, planes = v.clip || [], L = [];
  scene.traverse(o => { if (o.isLight) L.push(o); }); const hemi = L.find(l => l.isHemisphereLight), suns = L.filter(l => l.isDirectionalLight).map(l => { const n = Math.hypot(l.position.x, l.position.y, l.position.z); return [l.position.x / n, l.position.y / n, l.position.z / n, l.intensity]; });
  // the way to the eye, for a highlight on steel
  const ex = cam.matrixWorld.elements[8], ey = cam.matrixWorld.elements[9], ez = cam.matrixWorld.elements[10], draw = o => {
    if (!o.visible) return; for (const c of o.children) draw(c); if (!o.isMesh || !o.geometry?.attributes.position || (o.material.transparent && o.material.opacity < 0.6)) return;
    if (!o.isInstancedMesh) { one(o, o.matrixWorld.elements, o.material.color); return; }
    // (many copies of one part, each with its own place and colour)
    const W = o.matrixWorld.elements, I = o.instanceMatrix.array, q = o.instanceColor?.array;
    for (let i = 0; i < o.count; i++) { const E = new Float64Array(16), L = I.subarray(i * 16, i * 16 + 16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) E[c * 4 + r] = W[r] * L[c * 4] + W[4 + r] * L[c * 4 + 1] + W[8 + r] * L[c * 4 + 2] + W[12 + r] * L[c * 4 + 3]; one(o, E, q ? { r: q[i * 3], g: q[i * 3 + 1], b: q[i * 3 + 2] } : o.material.color); }
  }, one = (o, m, k) => {
    const g = o.geometry, P = g.attributes.position.array, Q = g.attributes.normal?.array, K = o.material.vertexColors ? g.attributes.color.array : null, ix = g.index?.array, from = g.drawRange.start || 0, n = Math.min(ix ? ix.length : P.length / 3, g.drawRange.count === Infinity ? 1e9 : from + g.drawRange.count), mat = o.material, both = mat.side === 2, inside = K && mat.userData.cut, metal = mat.metalness || 0;
    let top = 0; if (ix) for (let i = from; i < n; i++) { if (ix[i] > top) top = ix[i]; } else top = n - 1; const N = top + 1; room(N); const np = planes.length, flip = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0 ? -1 : 1;
    for (let i = 0; i < N; i++) {
      const a = i * 3, x = P[a], y = P[a + 1], z = P[a + 2], X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], T = m[2] * x + m[6] * y + m[10] * z + m[14];
      const cx = e[0] * X + e[4] * Y + e[8] * T + e[12], cy = e[1] * X + e[5] * Y + e[9] * T + e[13], cz = e[2] * X + e[6] * Y + e[10] * T + e[14], w = far ? Math.max(1e-3, -cz) : 1; S[a] = ((p[0] * cx + p[8] * cz + p[12]) / w + 1) / 2 * W; S[a + 1] = (1 - (p[5] * cy + p[9] * cz + p[13]) / w) / 2 * H; S[a + 2] = far ? 1 / w : cz;        // (in perspective, depth as 1 / distance: that runs evenly across a triangle on the screen)
      for (let j = 0; j < np; j++) { const q = planes[j]; D[i * 8 + j] = q.normal.x * X + q.normal.y * Y + q.normal.z * T + q.constant; }
      let nx = 0, ny = 1, nz = 0; if (Q) { nx = m[0] * Q[a] + m[4] * Q[a + 1] + m[8] * Q[a + 2]; ny = m[1] * Q[a] + m[5] * Q[a + 1] + m[9] * Q[a + 2]; nz = m[2] * Q[a] + m[6] * Q[a + 1] + m[10] * Q[a + 2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (both && nx * ex + ny * ey + nz * ez < 0) { nx = -nx; ny = -ny; nz = -nz; } }
      let I = hemi ? hemi.intensity * (0.34 + 0.24 * (ny * 0.5 + 0.5)) * 0.5 : 0.3, sp = 0; for (const s of suns) { const d = nx * s[0] + ny * s[1] + nz * s[2]; if (d > 0) { I += d * s[3] * 0.3; if (metal) { const hx = s[0] + ex, hy = s[1] + ey, hz = s[2] + ez, h = (nx * hx + ny * hy + nz * hz) / Math.hypot(hx, hy, hz); if (h > 0) sp += h ** 14 * s[3] * 0.16 * metal; } } }
      I *= 1 - 0.9 * metal; C[a] = (K ? K[a] : k.r) * I + sp; C[a + 1] = (K ? K[a + 1] : k.g) * I + sp; C[a + 2] = (K ? K[a + 2] : k.b) * I + sp;
    }
    for (let t = from; t + 2 < n; t += 3) {
      const i0 = ix ? ix[t] : t, i1 = ix ? ix[t + 1] : t + 1, i2 = ix ? ix[t + 2] : t + 2, a = i0 * 3, b = i1 * 3, c = i2 * 3, x0 = S[a], y0 = S[a + 1], x1 = S[b], y1 = S[b + 1], x2 = S[c], y2 = S[c + 1], ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0), behind = ar * flip > 0;
      if (ar === 0 || (!both && behind)) continue;       // (seen from behind; the screen's y runs down)
      const flat = behind && inside ? [K[a] * inside, K[a + 1] * inside, K[a + 2] * inside] : null;       // (the inside of a yarn that is cut through)
      let cut = 0, gone = false; for (let j = 0; j < np; j++) { const u = D[i0 * 8 + j] < 0, w = D[i1 * 8 + j] < 0, q = D[i2 * 8 + j] < 0; if (u && w && q) { gone = true; break; } if (u || w || q) cut |= 1 << j; } if (gone) continue;
      const lx = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), hx = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), ly = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), hy = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2) - 0.5)); if (lx > hx || ly > hy) continue;
      const q = 1 / ar, ax = (y1 - y2) * q, ay = (x2 - x1) * q, bx = (y2 - y0) * q, by = (x0 - x2) * q;
      for (let y = ly; y <= hy; y++) {
        const dy = y + 0.5 - y2; let w0 = ax * (lx + 0.5 - x2) + ay * dy, w1 = bx * (lx + 0.5 - x2) + by * dy, o = y * W + lx;
        for (let x = lx; x <= hx; x++, o++, w0 += ax, w1 += bx) {
          const w2 = 1 - w0 - w1; if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue; const z = w0 * S[a + 2] + w1 * S[b + 2] + w2 * S[c + 2]; if (z <= Z[o]) continue;
          if (cut) { let out = false; for (let j = 0; j < np; j++) if (cut >> j & 1 && w0 * D[i0 * 8 + j] + w1 * D[i1 * 8 + j] + w2 * D[i2 * 8 + j] < 0) { out = true; break; } if (out) continue; }
          Z[o] = z; const f = o * 4, r = flat ? flat[0] : w0 * C[a] + w1 * C[b] + w2 * C[c], gg = flat ? flat[1] : w0 * C[a + 1] + w1 * C[b + 1] + w2 * C[c + 1], bb = flat ? flat[2] : w0 * C[a + 2] + w1 * C[b + 2] + w2 * C[c + 2]; px[f] = SRGB[r >= 1 ? 4096 : r * 4096 | 0]; px[f + 1] = SRGB[gg >= 1 ? 4096 : gg * 4096 | 0]; px[f + 2] = SRGB[bb >= 1 ? 4096 : bb * 4096 | 0];
        }
      }
    }
  };
  draw(scene); B.x.putImageData(B.img, 0, 0); ctx.imageSmoothingQuality = 'high'; ctx.clearRect(0, 0, v.w, v.h); ctx.drawImage(B.c, 0, 0, W, H, 0, 0, v.w, v.h);
}
