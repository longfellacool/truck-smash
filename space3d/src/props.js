import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { pbr, boxUV } from './pbr.js';
import { fracture, hullPlanes } from './fracture.js';
import { glow, noise3, range, rnd, pick } from './util.js';

const V = (...a) => new THREE.Vector3(...a);
const clean = (g) => { g = boxUV(g, 0.6); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
export const merge = (l) => mergeGeometries(l.map(clean));
const rb = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 2, r);

/** Old cars to crush. Each has a straight and a flattened shape. */
export function makeJunk(R) {
  const P = [[-2.1, 0.45], [-2.15, 0.95], [-2.0, 1.12], [-1.1, 1.2], [-0.62, 1.72], [0.85, 1.75], [1.45, 1.22], [2.1, 1.12], [2.18, 0.6], [2.1, 0.42]], s = new THREE.Shape();
  P.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
  const ex = (sh, w, b) => new THREE.ExtrudeGeometry(sh, { depth: w - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, steps: 5 }).translate(0, 0, -(w / 2 - b)).rotateY(Math.PI / 2);
  const g1 = new THREE.Shape([[-1.0, 1.24], [-0.6, 1.64], [0.05, 1.66], [0.05, 1.24]].map((p) => new THREE.Vector2(...p))), g2 = new THREE.Shape([[0.15, 1.24], [0.15, 1.66], [0.82, 1.67], [1.28, 1.24]].map((p) => new THREE.Vector2(...p)));
  const wheels = []; for (const x of [-0.82, 0.82]) for (const z of [-1.35, 1.35]) wheels.push(new THREE.CylinderGeometry(0.4, 0.4, 0.28, 18).rotateZ(Math.PI / 2).translate(x, 0.4, z));
  const shell = clean(ex(s, 1.78, 0.08)), glass = merge([ex(g1, 1.8, 0.01), ex(g2, 1.8, 0.01), rb(1.4, 0.58, 0.04, 0.02).rotateX(-0.86 + Math.PI / 2 - 0.12).translate(0, 1.47, 0.95), rb(1.4, 0.7, 0.04, 0.02).rotateX(0.9).translate(0, 1.5, -1.24)]);
  const trim = merge([...wheels, rb(1.75, 0.16, 0.14).translate(0, 0.58, 2.2), rb(1.75, 0.16, 0.14).translate(0, 0.58, -2.2), rb(1.2, 0.16, 0.05, 0.02).translate(0, 0.86, 2.17)]);
  const flat = (g) => { g = g.clone(); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = noise3(x * 2.1 + 5, y * 1.3, z * 1.9), k = noise3(x * 5, 3, z * 5); p.setXYZ(i, x * (1.08 + 0.2 * (y > 0.8 ? 0.2 : 1) * n) + (k - 0.5) * 0.18, y * (0.2 + 0.24 * n) + (y > 0.8 ? k * 0.2 : 0), z * 1.05 + (n - 0.5) * 0.3); } g.computeVertexNormals(); return g; };
  const flatParts = [flat(shell), flat(glass), flat(trim)];
  const dark = pbr(R, 'rubber'), gl = new THREE.MeshPhysicalMaterial({ color: '#0a1015', roughness: 0.08, clearcoat: 1, envMapIntensity: 1.4 }), cracked = new THREE.MeshStandardMaterial({ color: '#a9bcc4', roughness: 0.55, transparent: true, opacity: 0.85 });
  const paints = ['#b5533c', '#5f86a8', '#c9b458', '#7d9a63', '#c6c3bb', '#8c6d9c'].map((c) => pbr(R, 'junk', { color: c }));
  return {
    make() {
      const g = new THREE.Group(), m = pick(paints);
      for (const [q, t] of [[shell, m], [glass, gl], [trim, dark]]) { const o = new THREE.Mesh(q, t); o.castShadow = o.receiveShadow = true; g.add(o); }
      g.userData.crush = () => { g.children.forEach((o, i) => { o.geometry = flatParts[i]; if (i === 1) o.material = cracked; }); g.scale.y = 2.4; g.userData.flat = true; };
      return g;
    },
  };
}

/** People in the stands. They bounce by themselves on the graphics chip. */
export function makeCrowd(spots, tier) {
  const keep = [1, 0.75, 0.5, 0.3][tier], list = spots.filter(() => rnd() < keep);
  const body = new THREE.CapsuleGeometry(0.24, 0.42, 3, tier < 2 ? 8 : 5).translate(0, 0.42, 0), head = new THREE.SphereGeometry(0.17, tier < 2 ? 10 : 6, tier < 2 ? 8 : 5).translate(0, 0.98, 0), arms = mergeGeometries([-1, 1].map((s) => new THREE.CapsuleGeometry(0.07, 0.42, 2, 5).rotateZ(-s * 0.35).translate(s * 0.34, 0.98, 0)));
  const u = { t: { value: 0 }, wild: { value: 0.3 } }, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), out = new THREE.Group();
  const mat = (arm) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.85 }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { cT: u.t, cW: u.wild }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float cT,cW;').replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat id=dot(instanceMatrix[3].xyz,vec3(3.1,1.7,5.3)); ${arm ? 'transformed.y-=.5*(1.-smoothstep(.2,.7,cW+.35*sin(id*7.)));' : ''} transformed.y+=abs(sin(cT*(3.+3.*cW)+id))*(.06+.32*cW);`); }; m.customProgramCacheKey = () => 'crowd' + arm; return m; };
  const shirts = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#fb8c00', '#8e24aa', '#eceff1', '#26c6da', '#37474f'], skins = ['#f1c27d', '#8d5524', '#ffdbac', '#c68642', '#5b3a21', '#e0ac69'];
  const who = list.map(() => [pick(shirts), pick(skins)]);
  for (const [g, k, arm] of [[body, 0, 0], [head, 1, 0], [arms, 1, 1]]) {
    const m = new THREE.InstancedMesh(g, mat(arm), list.length); list.forEach(([x, y, z, a], i) => { q.setFromAxisAngle(V(0, 1, 0), a); m.setMatrixAt(i, m4.compose(V(x, y, z), q, V(1, range(0.85, 1.1), 1))); m.setColorAt(i, c.set(who[i][k])); });
    m.frustumCulled = false; m.layers.set(1); out.add(m);
  }
  out.userData.u = u; return out;
}

export function makeTrees(R, spots, tier) {
  const leaf = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, vertexColors: true }), trunk = pbr(R, 'bark'), g = new THREE.Group(), kinds = [0, 1, 2].map((k) => {
    const l = []; for (let i = 0; i < (tier < 2 ? 9 : 5); i++) { const r = range(0.8, 1.35), b = new THREE.IcosahedronGeometry(r, tier < 2 ? 3 : 1), p = b.attributes.position, v = V(); for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j); v.multiplyScalar(0.72 + 0.55 * noise3(v.x * 3 + k * 9 + i, v.y * 3, v.z * 3)); p.setXYZ(j, v.x, v.y, v.z); } b.translate(range(-1.1, 1.1), 3.2 + range(-0.7, 1.4), range(-1.1, 1.1)); l.push(b); }
    const o = mergeGeometries(l), p = o.attributes.position, c = new Float32Array(p.count * 3); o.computeVertexNormals();
    for (let j = 0; j < p.count; j++) { const h = Math.min(1, Math.max(0, (p.getY(j) - 2) / 3.4)), n = noise3(p.getX(j) * 4, p.getY(j) * 4, p.getZ(j) * 4); c[j * 3] = (0.05 + 0.13 * h) * (0.6 + n); c[j * 3 + 1] = (0.12 + 0.24 * h) * (0.6 + n * 0.9); c[j * 3 + 2] = 0.035 * (0.6 + n); } o.setAttribute('color', new THREE.BufferAttribute(c, 3)); return o;
  }), wood = clean(new THREE.CylinderGeometry(0.16, 0.28, 3.4, 9).translate(0, 1.5, 0)), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  const T = new THREE.InstancedMesh(wood, trunk, spots.length), L = kinds.map((k, i) => new THREE.InstancedMesh(k, leaf, Math.ceil((spots.length - i) / 3)));
  spots.forEach(([x, y, z], i) => { m4.compose(V(x, y, z), q.setFromAxisAngle(V(0, 1, 0), rnd() * 6), V(1, 1, 1).multiplyScalar(range(1.1, 2.1))); T.setMatrixAt(i, m4); L[i % 3].setMatrixAt(Math.floor(i / 3), m4); });
  for (const m of [T, ...L]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.layers.set(1); g.add(m); } return g;
}

// ------------------------------------------------------------- stadium toys
export function makeToys(R) {
  const std = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.4, ...o });
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const rind = canvas(512, 256, (g) => { g.fillStyle = '#5fae48'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#1f5f26'; for (let i = 0; i < 10; i++) { g.beginPath(); for (let y = 0; y <= 256; y += 8) g.lineTo(i * 51 + 14 + noise3(i, y * 0.05, 1) * 22, y); for (let y = 256; y >= 0; y -= 8) g.lineTo(i * 51 + 32 + noise3(i, y * 0.05, 7) * 22, y); g.fill(); } });
  const egg = canvas(256, 256, (g) => { g.fillStyle = '#f6ecd2'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 26; i++) { g.fillStyle = pick(['#6fbf73', '#8fd694', '#4f9d6b']); g.beginPath(); g.ellipse(rnd() * 256, rnd() * 256, range(8, 20), range(8, 18), rnd() * 3, 0, 7); g.fill(); } });
  const wrapT = canvas(256, 256, (g) => { g.fillStyle = '#8e3fc4'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#ffe14d'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc((i % 7) * 40 + (Math.floor(i / 7) % 2) * 20 + 10, Math.floor(i / 7) * 42 + 20, 8, 0, 7); g.fill(); } });
  const M = { rind: std('#fff', { map: rind }), flesh: new THREE.MeshPhysicalMaterial({ color: '#f0353f', roughness: 0.25, clearcoat: 0.8, flatShading: true }), egg: std('#fff', { map: egg, roughness: 0.6 }), shell: std('#f6ecd2', { side: THREE.DoubleSide, flatShading: true }), dough: std('#cf8d45', { roughness: 0.7 }), pink: std('#f77fb4', { roughness: 0.2, clearcoat: 1 }), duck: std('#ffd21a', { roughness: 0.3, clearcoat: 1 }), beak: std('#ff7a1a'), black: std('#0a0a0a', { roughness: 0.1 }), gift: std('#fff', { map: wrapT }), bow: std('#ffd830', { metalness: 0.5, roughness: 0.25 }) };
  const sets = [0, 1].map(() => fracture(13, hullPlanes(24))), G = (...l) => { const g = new THREE.Group(); for (const [geo, m, x = 0, y = 0, z = 0] of l) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); } return g; };
  const sph = (r, x = 1, y = 1, z = 1) => new THREE.SphereGeometry(r, 26, 18).scale(x, y, z);
  const spr = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.12, 3, 6).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.4 }), 60), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 60; i++) { const a = rnd() * 6.28, b = range(0.35, 1.9), rr = 0.78 + Math.cos(b) * 0.42; spr.setMatrixAt(i, m4.compose(V(Math.cos(a) * rr, 0.45 + Math.sin(b) * 0.43, Math.sin(a) * rr), q.setFromEuler(e.set(rnd(), rnd() * 6, 0)), V(1, 1, 1))); spr.setColorAt(i, new THREE.Color(pick(['#ffffff', '#ff4f6d', '#ffe04a', '#49d1ff', '#7dff8a']))); }
  const make = {
    melon: () => G([sph(0.9, 1, 0.92, 1.15), M.rind, 0, 0.8]), donut: () => { const g = G([new THREE.TorusGeometry(0.78, 0.4, 18, 36).rotateX(Math.PI / 2), M.dough, 0, 0.4], [new THREE.TorusGeometry(0.78, 0.42, 18, 36, Math.PI * 2).rotateX(Math.PI / 2).scale(1, 0.75, 1), M.pink, 0, 0.5]); g.add(spr.clone()); return g; },
    duck: () => G([sph(0.8, 0.95, 0.8, 1.2), M.duck, 0, 0.68], [sph(0.52), M.duck, 0, 1.55, -0.6], [sph(0.26, 1.2, 0.45, 1.3), M.beak, 0, 1.46, -1.15], [sph(0.08), M.black, 0.24, 1.7, -1.0], [sph(0.08), M.black, -0.24, 1.7, -1.0], [new THREE.ConeGeometry(0.32, 0.7, 14).rotateX(0.9), M.duck, 0, 1.0, 1.0], [sph(0.42, 0.35, 0.7, 1.2), M.duck, 0.76, 0.8, 0.1], [sph(0.42, 0.35, 0.7, 1.2), M.duck, -0.76, 0.8, 0.1]),
    present: () => G([rb(1.5, 1.3, 1.5), M.gift, 0, 0.65], [rb(1.62, 0.34, 1.62), M.gift, 0, 1.36], [rb(0.26, 1.56, 1.66, 0.02), M.bow, 0, 0.78], [rb(1.66, 1.56, 0.26, 0.02), M.bow, 0, 0.78], [new THREE.TorusGeometry(0.28, 0.09, 8, 20), M.bow, 0.28, 1.76], [new THREE.TorusGeometry(0.28, 0.09, 8, 20), M.bow, -0.28, 1.76]),
    egg: () => { const g = new THREE.SphereGeometry(0.8, 28, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.8; p.setXYZ(i, p.getX(i) * (1 - y * 0.18), p.getY(i) * 1.28, p.getZ(i) * (1 - y * 0.18)); } g.computeVertexNormals(); return G([g, M.egg, 0, 1.0]); },
  };
  const inside = { melon: [M.rind, M.flesh], donut: [M.pink, M.dough], present: [M.gift, M.bow], egg: [M.egg, M.shell] };
  return { make, pieces: (kind) => pick(sets).map(({ geo, mid }) => { const m = new THREE.Mesh(geo, inside[kind]); m.castShadow = true; m.position.copy(mid); return m; }) };
}

/** A round, friendly baby dinosaur with half an eggshell for a hat. */
export function makeDino(color) {
  const g = new THREE.Group(), sk = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.3 }), belly = new THREE.MeshStandardMaterial({ color: '#fff0cf', roughness: 0.6 }), gold = new THREE.MeshStandardMaterial({ color: '#ffb300', roughness: 0.5 }), wh = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.1, clearcoat: 1 }), bk = new THREE.MeshPhysicalMaterial({ color: '#050505', roughness: 0.05 }), shell = new THREE.MeshStandardMaterial({ color: '#f6ecd2', roughness: 0.7, side: THREE.DoubleSide });
  const a = (geo, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; g.add(o); return o; }, s = (r, x = 1, y = 1, z = 1) => new THREE.SphereGeometry(r, 20, 14).scale(x, y, z);
  a(s(0.52, 1, 1.05, 1.1), sk, 0, 0.72, 0.05); a(s(0.42, 0.85, 1, 0.8), belly, 0, 0.68, -0.24); a(s(0.44, 1, 0.92, 1.12), sk, 0, 1.42, -0.2); a(s(0.26, 1.15, 0.7, 1), sk, 0, 1.3, -0.56);
  for (const k of [-1, 1]) { a(s(0.13), wh, k * 0.22, 1.56, -0.52); a(s(0.075), bk, k * 0.23, 1.57, -0.61); a(s(0.03), bk, k * 0.08, 1.38, -0.81); a(new THREE.CapsuleGeometry(0.07, 0.18, 3, 8), sk, k * 0.44, 0.88, -0.3, -0.9, k * 0.5); }
  a(new THREE.ConeGeometry(0.3, 1.0, 14), sk, 0, 0.55, 0.72, 1.85); for (let i = 0; i < 5; i++) a(new THREE.ConeGeometry(0.11, 0.26, 6), gold, 0, [1.8, 1.35, 1.02, 0.78, 0.66][i], [0.12, 0.34, 0.56, 0.82, 1.06][i], 0.9 + i * 0.15);
  const legs = [-1, 1].map((k) => a(new THREE.CapsuleGeometry(0.16, 0.22, 4, 10), sk, k * 0.26, 0.24, 0)); a(new THREE.SphereGeometry(0.4, 16, 6, 0, 6.3, 0, 1.25), shell, 0, 1.6, -0.12, 0.15);
  g.userData.legs = legs; return g;
}

/** Shiny pieces for celebrations. */
export const confetti = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb', '#ff6e40'].map((c) => new THREE.Color(c).multiplyScalar(1.3));
export { glow };
