/* draper/body-view3d.js — the body in 3D, with three.js from this site (dress/vendor, through the page's import map). It is
   loaded only when the body tab asks for it (draper/page-body.js). It draws and turns; what the pencil does is the page's.
   Fingers (and the mouse) turn and zoom through OrbitControls. Nothing is loaded from anywhere else. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* canvas: the page's own. col: { ground, body, line, mark, draw }. Throws when the device gives no WebGL. */
export function make(canvas, col, onChange) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1)); renderer.setClearColor(new THREE.Color(col.ground), 1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 5, 2000), controls = new OrbitControls(camera, canvas);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x30383a, 1.5)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); camera.add(sun); sun.position.set(-0.6, 0.8, 1); scene.add(camera);
  controls.enablePan = true; controls.enableDamping = false; controls.zoomSpeed = 0.8; controls.minDistance = 30; controls.maxDistance = 900;
  let mesh = null, lines = new THREE.Group(), centre = new THREE.Vector3(), size = 80; scene.add(lines);
  const render = () => { renderer.render(scene, camera); if (onChange) onChange(); };
  controls.addEventListener('change', render);
  const home = () => { camera.position.set(centre.x + size * 0.25, centre.y + size * 0.12, centre.z + size * 2.25); controls.target.copy(centre); controls.update(); render(); };
  return {
    setBody(m) {
      if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3)); g.setIndex(new THREE.BufferAttribute(m.index, 1)); g.computeVertexNormals(); g.computeBoundingBox();
      mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: new THREE.Color(col.body), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })); scene.add(mesh);
      g.boundingBox.getCenter(centre); size = g.boundingBox.getSize(new THREE.Vector3()).y; home();
    },
    /* list: [{ pts: [[x, y, z]], colour, dot }] */
    setLines(list) {
      for (const o of [...lines.children]) { lines.remove(o); o.geometry.dispose(); o.material.dispose(); }
      for (const l of list) {
        const flat = new Float32Array(l.pts.length * 3); l.pts.forEach((p, i) => flat.set(p, 3 * i)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(flat, 3));
        lines.add(l.pts.length === 1 || l.dot ? new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(l.colour), size: l.dot || 7, sizeAttenuation: false })) : new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(l.colour) })));
      }
      render();
    },
    /* the ray under a place on the canvas, in CSS px from its corner */
    ray(x, y) { const w = canvas.clientWidth, h = canvas.clientHeight, r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), camera); return { o: r.ray.origin.toArray(), d: r.ray.direction.toArray() }; },
    project(P) { const v = new THREE.Vector3(P[0], P[1], P[2]).project(camera); return [((v.x + 1) / 2) * canvas.clientWidth, ((1 - v.y) / 2) * canvas.clientHeight]; },
    eye() { return camera.position.toArray(); },
    resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); render(); },
    home, render,
    turn(to) { const d = size * 2.3, at = { front: [0, 0, d], back: [0, 0, -d], side: [d, 0, 0] }[to] || [0, 0, d]; camera.position.set(centre.x + at[0], centre.y + at[1], centre.z + at[2]); controls.target.copy(centre); controls.update(); render(); },
    dispose() { controls.dispose(); renderer.dispose(); },
  };
}
