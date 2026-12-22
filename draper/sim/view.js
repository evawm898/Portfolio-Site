/* draper/sim/view.js — draws the cloth. three.js, one canvas, redrawn only when something moved. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function hasWebGL() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }

/* The heat map: one hue, dark for nothing to light for most, in the page's own petrol. */
export const RAMP = ['#1b3537', '#1c6b6b', '#2fa3a3', '#86cdc6', '#f3fbf9'];
const TABLE = (() => { const c = RAMP.map((h) => new THREE.Color(h)), t = new Float32Array(3 * 256), m = new THREE.Color(); for (let i = 0; i < 256; i++) { const f = (i / 255) * (RAMP.length - 1), k = Math.min(RAMP.length - 2, Math.floor(f)); m.lerpColors(c[k], c[k + 1], f - k).toArray(t, 3 * i); } return t; })();
/* the same table as a CSS gradient, for the scale under the picture */
export const rampCss = () => { const c = new THREE.Color(), s = Array.from({ length: 18 }, (_, k) => c.fromArray(TABLE, 3 * Math.round((k * 255) / 17)).getStyle()); return `linear-gradient(90deg, ${s.join(', ')})`; };
const PLAIN = ['#cfc9bb', '#8fb3b6'].map((h) => new THREE.Color(h)), BACK = 0.5, MARK = '#a98cc8';      // BACK: how light the wrong side of plain cloth is, against the right side

export class ClothView {
  constructor(canvas, layer) {
    this.canvas = canvas; this.layer = layer; this.dirty = true; this.labels = [];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); this.renderer.setClearColor('#060707');
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(24, 1, 0.01, 20);
    this.sky = new THREE.HemisphereLight('#ffffff', '#9aa5a5'); this.sun = new THREE.DirectionalLight('#ffffff'); this.sun.position.set(1.5, 3, 2); this.scene.add(this.sky, this.sun); this.light(false);
    this.controls = new OrbitControls(this.camera, canvas); this.controls.enableDamping = false; this.controls.addEventListener('change', () => { this.dirty = true; });
    this.cloth = null; this.body = null; this.seam = null; this.marks = null; this.back = { value: BACK };
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(canvas); this.resize();
  }
  /* plain cloth is lit from one side, so that folds show; under the heat map the light is nearly even, so that the colours read true */
  light(plain) { this.sky.intensity = plain ? 1.1 : 2.1; this.sun.intensity = plain ? 2.8 : 1.5; }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return; const r = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.framing) this.look(...this.framing); this.dirty = true;
  }

  /* cloth: { spots, point, index (three spots per triangle) }; pieceOf(spot) → 0, 1; seams: lines of point numbers in order;
     body: a collider; names: [{ text, spots }], written under those spots. The cloths here are laid out with their pattern
     face down, so triangles are turned over: the outside is the right side.
     The cloth is pushed back a little in depth so the seam line shows on it, and the body three times as far, so the
     1.5 mm between them never closes where a surface is seen edge on. The body is also drawn 2 mm smaller than it is: cloth
     bends over a sharp edge in straight pieces, and the edge would stand out between them. */
  set({ spots, point, index, pieceOf = () => 0, seams = [], body = null, names = [] }) {
    this.mark(null); for (const o of [this.cloth, this.body, this.seam]) if (o) { this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    this.point = point; this.spots = spots; this.index = index; const g = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(3 * spots), 3), col = new THREE.BufferAttribute(new Float32Array(3 * spots), 3); at.setUsage(THREE.DynamicDrawUsage); col.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', at); g.setAttribute('color', col); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(index, (_, q) => index[q % 3 === 0 ? q : q % 3 === 1 ? q + 1 : q - 1]), 1));
    const stuff = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    stuff.onBeforeCompile = (s) => { s.uniforms.back = this.back; s.fragmentShader = `uniform float back;\n${s.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= back;'); }; this.cloth = new THREE.Mesh(g, stuff); this.cloth.frustumCulled = false; this.scene.add(this.cloth);
    this.plain = new Float32Array(3 * spots); for (let v = 0; v < spots; v++) PLAIN[pieceOf(v)].toArray(this.plain, 3 * v); this.paint(null);
    this.body = null; if (body) { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(body.positions, 3)); b.setIndex(Array.from(body.indices)); b.computeVertexNormals(); const at = b.attributes.position.array, way = b.attributes.normal.array; for (let i = 0; i < at.length; i++) at[i] -= 2e-3 * way[i]; const flat = b.toNonIndexed(); flat.computeVertexNormals(); b.dispose(); this.body = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ color: '#3a4142', flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 })); this.scene.add(this.body); }
    this.seam = null; this.seamAt = seams.flatMap((line) => Array.from(line).slice(1).flatMap((q, k) => [line[k], q])); if (this.seamAt.length) { const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * this.seamAt.length), 3)); this.seam = new THREE.LineSegments(s, new THREE.LineBasicMaterial({ color: '#e9ecec' })); this.seam.frustumCulled = false; this.scene.add(this.seam); }
    for (const l of this.labels) l.el.remove(); this.labels = names.map(({ text, spots: under }) => { const el = document.createElement('span'); el.className = 'dr__tag'; el.textContent = text; el.style.visibility = 'hidden'; this.layer.append(el); return { el, under }; });
    this.dirty = true;
  }
  /* centre and half-size of what has to be in view, and the side to see it from */
  look(centre, size, from) {
    this.framing = [centre, size, from]; const v = (this.camera.fov * Math.PI) / 360, half = Math.min(v, Math.atan(Math.tan(v) * this.camera.aspect)), d = (1.08 * size) / Math.sin(half), dir = new THREE.Vector3(...from).normalize();
    this.controls.target.set(...centre); this.camera.position.set(...centre).addScaledVector(dir, d); this.camera.near = d / 50; this.camera.far = 6 * d; this.camera.updateProjectionMatrix(); this.controls.update(); this.dirty = true;
  }
  move(x) {
    const g = this.cloth.geometry, p = g.attributes.position, a = p.array, { point, spots } = this;
    for (let v = 0; v < spots; v++) { const i = 3 * point[v], o = 3 * v; a[o] = x[i]; a[o + 1] = x[i + 1]; a[o + 2] = x[i + 2]; }
    p.needsUpdate = true; g.computeVertexNormals();
    if (this.seam) { const s = this.seam.geometry.attributes.position; this.seamAt.forEach((q, k) => { s.array[3 * k] = x[3 * q]; s.array[3 * k + 1] = x[3 * q + 1]; s.array[3 * k + 2] = x[3 * q + 2]; }); s.needsUpdate = true; }
    this.dirty = true;
  }
  /* values: one number per spot, 0 to 1 on the ramp; null for plain cloth, whose wrong side is drawn darker */
  paint(values) {
    this.back.value = values ? 1 : BACK; this.light(!values);
    const c = this.cloth.geometry.attributes.color; if (!values) c.array.set(this.plain); else for (let v = 0; v < this.spots; v++) { const k = 3 * Math.max(0, Math.min(255, Math.round(255 * values[v]))); c.array[3 * v] = TABLE[k]; c.array[3 * v + 1] = TABLE[k + 1]; c.array[3 * v + 2] = TABLE[k + 2]; }
    c.needsUpdate = true; this.dirty = true;
  }
  /* at: places to point out, seen through the cloth; null for none */
  mark(at) {
    if (this.marks) { this.scene.remove(this.marks); this.marks.geometry.dispose(); this.marks.material.dispose(); this.marks = null; this.dirty = true; } if (!at?.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); this.marks = new THREE.Points(g, new THREE.PointsMaterial({ color: MARK, size: 4 * this.renderer.getPixelRatio(), sizeAttenuation: false, depthTest: false })); this.marks.frustumCulled = false; this.scene.add(this.marks); this.dirty = true;
  }
  draw(force = false) {
    if (!this.dirty && !force) return; this.dirty = false; this.renderer.render(this.scene, this.camera); if (!this.labels.length) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, p = this.cloth.geometry.attributes.position, q = new THREE.Vector3();
    for (const { el, under } of this.labels) {
      const at = under.map((v) => { q.fromBufferAttribute(p, v).project(this.camera); return [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h]; }), mid = at[at.length >> 1][0], x = Math.min(w - 30, Math.max(30, mid));
      let y = 0; for (const [a, b] of at) if (Math.abs(a - x) < 32) y = Math.max(y, b); el.style.transform = `translate(${x.toFixed(1)}px, ${Math.min(h - 22, y + 6).toFixed(1)}px) translate(-50%, 0)`; el.style.visibility = '';
    }
  }
}
