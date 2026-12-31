import * as THREE from 'three';
import { range } from './util.js';

/** Cuts a convex solid (list of faces) with a plane; keeps the side where n·p < d. */
function clip(faces, n, d, inner) {
  const out = [], rim = [];
  for (const f of faces) {
    const pts = [];
    for (let i = 0; i < f.p.length; i++) {
      const a = f.p[i], b = f.p[(i + 1) % f.p.length];
      const da = n.dot(a) - d, db = n.dot(b) - d;
      if (da <= 0) pts.push(a);
      if (da * db < 0) { const q = a.clone().lerp(b, da / (da - db)); pts.push(q); rim.push(q); }
    }
    if (pts.length > 2) out.push({ p: pts, inner: f.inner });
  }
  if (rim.length > 2) {
    const c = rim.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(rim.length);
    const u = rim[0].clone().sub(c).normalize(), v = n.clone().cross(u);
    const ang = (p) => { const q = p.clone().sub(c); return Math.atan2(q.dot(v), q.dot(u)); };
    rim.sort((a, b) => ang(a) - ang(b));
    out.push({ p: rim, inner });
  }
  return out;
}

function box(s) {
  const c = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]
    .map((p) => new THREE.Vector3(...p).multiplyScalar(s));
  return [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]].map((f) => ({ p: f.map((i) => c[i]), inner: false }));
}

/** Real Voronoi fracture: every piece is the space closest to one random point. */
export function fracture(count, hullPlanes) {
  const sites = Array.from({ length: count }, () =>
    new THREE.Vector3(range(-1, 1), range(-1, 1), range(-1, 1)).normalize().multiplyScalar(Math.cbrt(range(0, 1)) * 0.85));
  let hull = box(1.4);
  for (const [n, d] of hullPlanes) hull = clip(hull, n, d, false);
  const pieces = [];
  for (const s of sites) {
    let cell = hull;
    for (const o of sites) {
      if (o === s) continue;
      const n = o.clone().sub(s).normalize();
      cell = clip(cell, n, n.dot(o.clone().add(s).multiplyScalar(0.5)), true);
    }
    if (cell.length < 4) continue;
    const mid = new THREE.Vector3(); let k = 0;
    for (const f of cell) for (const p of f.p) { mid.add(p); k++; }
    mid.divideScalar(k);
    const make = (inner) => {
      const pos = [];
      for (const f of cell) {
        if (f.inner !== inner) continue;
        for (let i = 1; i < f.p.length - 1; i++) for (const p of [f.p[0], f.p[i], f.p[i + 1]]) pos.push(p.x - mid.x, p.y - mid.y, p.z - mid.z);
      }
      return pos;
    };
    const a = make(false), b = make(true), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b], 3));
    if (a.length) g.addGroup(0, a.length / 3, 0);
    if (b.length) g.addGroup(a.length / 3, b.length / 3, 1);
    g.computeVertexNormals();
    pieces.push({ geo: g, mid });
  }
  return pieces;
}

export function hullPlanes(n) {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, r = Math.sqrt(1 - y * y);
    return [new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), range(0.84, 1.05)];
  });
}
