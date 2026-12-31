import * as THREE from 'three';
import { glow, range, rnd } from './util.js';

const COLORS = ['#e53935', '#ff9800', '#ffeb3b', '#43a047', '#00bcd4', '#1e88e5', '#8e24aa', '#ec407a', '#37474f'];
const K = 0.0145; // same side view as the flat trucks, in metres

function paintTexture(kind, base) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 512, 256);
  const light = new THREE.Color(base).getHSL({}).l > 0.5, ink = light ? '#263238' : '#ffffff';
  if (kind === 1) ['#f44336', '#ff9800', '#ffeb3b', '#4caf50', '#2196f3', '#9c27b0', '#f44336', '#ff9800', '#ffeb3b', '#4caf50', '#2196f3', '#9c27b0']
    .forEach((k, i) => { g.fillStyle = k; g.beginPath(); g.moveTo(i * 48 + 40, 0); g.lineTo(i * 48 + 90, 0); g.lineTo(i * 48 - 10, 256); g.lineTo(i * 48 - 60, 256); g.fill(); });
  if (kind === 2) {
    g.fillStyle = '#2b1a16'; g.fillRect(0, 0, 512, 256); g.lineJoin = 'round';
    const l = []; for (let i = 0; i < 9; i++) { let x = rnd() * 512, y = 0; const p = [[x, y]]; while (y < 256) { x += range(-50, 50); y += range(22, 48); p.push([x, y]); } l.push(p); }
    for (const [w, k] of [[13, '#ff3d00'], [7, '#ff9100'], [3, '#ffea00']]) { g.strokeStyle = k; g.lineWidth = w; for (const p of l) { g.beginPath(); p.forEach((q) => g.lineTo(...q)); g.stroke(); } }
  }
  g.fillStyle = ink;
  if (kind === 3) for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(i * 46, 0); g.lineTo(i * 46 + 20, 0); g.lineTo(i * 46 - 8, 140); g.fill(); g.beginPath(); g.moveTo(i * 46 + 22, 256); g.lineTo(i * 46 + 42, 256); g.lineTo(i * 46 + 30, 120); g.fill(); }
  if (kind === 4) for (let i = 0; i < 50; i++) { g.beginPath(); g.arc((i % 10) * 52 + rnd() * 20, Math.floor(i / 10) * 54 + 20, 10 + rnd() * 8, 0, 7); g.fill(); }
  if (kind === 5) { g.fillStyle = light ? '#263238' : '#ffeb3b'; for (let i = 0; i < 40; i++) { const x = (i % 10) * 52 + rnd() * 16 + 14, y = Math.floor(i / 10) * 64 + 24; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 7 : 16, a = k * Math.PI / 5; g.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r); } g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

function snackTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const disc = (r, k) => { g.fillStyle = k; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); };
  if (kind === 1) { disc(128, '#d9a05b'); disc(112, '#f48fb1'); for (let i = 0; i < 26; i++) { const a = i * 0.24 * 4, r = 50 + (i % 3) * 22; g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(a * 3); g.fillStyle = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#ffffff'][i % 5]; g.fillRect(-9, -3, 18, 6); g.restore(); } disc(34, '#5d4037'); }
  if (kind === 2) { disc(128, '#2e7d32'); disc(114, '#dcedc8'); disc(102, '#ef5350'); g.fillStyle = '#212121'; for (let i = 0; i < 14; i++) { const a = i * 0.9, r = 34 + (i % 2) * 34; g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 5, 9, a, 0, 7); g.fill(); } }
  if (kind === 3) { disc(128, '#d08a3e'); disc(110, '#ffd54f'); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3, r = i % 2 ? 76 : 44; g.fillStyle = '#d32f2f'; g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 18, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const px = (x) => (210 - x) * K; // nose points to -z
const py = (y) => (206 - y) * K + 1.02;

/** His own truck from the garage, built in 3D. cfg = [color, pattern, face, top, wheels]. */
export function makeTruck(cfg, world) {
  const [color, pattern, face, top, wheels] = cfg, base = COLORS[color] || COLORS[6];
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const add = (geo, mat, x = 0, y = 0, z = 0, to = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; to.add(m); return m; };
  const paint = new THREE.MeshPhysicalMaterial({ map: paintTexture(pattern, base), roughness: 0.34, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 });
  const { metal, dark } = world;
  const chrome = new THREE.MeshPhysicalMaterial({ color: '#dfe5ee', metalness: 1, roughness: 0.4, anisotropy: 0.95, anisotropyRotation: Math.PI / 2, normalMap: world.brushed, normalScale: new THREE.Vector2(0.25, 0.25) });
  const extrude = (shape, w, bevel) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -(w / 2 - bevel)).rotateY(Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv; // paint wraps from the side view
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getZ(i) / 5.6 + p.getX(i) * 0.02, (p.getY(i) - 1.5) / 2 + Math.abs(p.getX(i)) * 0.03);
    return g;
  };
  // Shape x is measured towards the nose, then turned to face -z.
  const X = (x) => (x - 210) * K, S = new THREE.Shape();
  S.moveTo(X(30), py(100)); S.lineTo(X(300), py(100)); S.lineTo(X(378), py(114)); S.quadraticCurveTo(X(396), py(118), X(396), py(134));
  S.lineTo(X(396), py(156)); S.lineTo(X(374), py(160)); S.absarc(X(315), py(206), 74 * K, 0.68, Math.PI - 0.68, false);
  S.lineTo(X(164), py(160)); S.absarc(X(105), py(206), 74 * K, 0.68, Math.PI - 0.68, false); S.lineTo(X(24), py(158)); S.lineTo(X(24), py(106)); S.closePath();
  add(extrude(S, 2.35, 0.07), paint);
  const C = new THREE.Shape();
  C.moveTo(X(198), py(104)); C.lineTo(X(198), py(44)); C.quadraticCurveTo(X(199), py(36), X(208), py(36)); C.lineTo(X(262), py(36)); C.lineTo(X(300), py(104)); C.closePath();
  add(extrude(C, 1.95, 0.07), paint);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0d2233', metalness: 0.3, roughness: 0.05, envMapIntensity: 2 });
  const W = new THREE.Shape(); W.moveTo(X(212), py(92)); W.lineTo(X(212), py(48)); W.lineTo(X(260), py(48)); W.lineTo(X(283), py(92)); W.closePath();
  add(extrude(W, 1.99, 0.01), glass);
  add(new THREE.BoxGeometry(1.6, 0.6, 0.04), glass, 0, py(70), -X(197) + 0.0);
  // Truck bed, frame, bumpers
  add(new THREE.BoxGeometry(1.95, 0.06, 2.3), dark, 0, py(99), px(112));
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.16, 0.2, 2.35), paint, s * 1.05, py(96), px(112));
  add(new THREE.BoxGeometry(1.3, 0.28, 4.2), metal, 0, py(168), 0);
  add(new THREE.CapsuleGeometry(0.15, 2.2, 4, 10).rotateZ(Math.PI / 2), chrome, 0, py(158), px(404));
  add(new THREE.CapsuleGeometry(0.15, 2.2, 4, 10).rotateZ(Math.PI / 2), chrome, 0, py(158), px(18));
  // Panels, vents and pipes
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) { const m = add(box, i % 3 ? dark : metal, s * 1.2, py(132 + (i % 3) * 10), px(182 + i * 7)); m.scale.set(0.07, range(0.08, 0.16), range(0.12, 0.3)); }
    for (let i = 0; i < 4; i++) { const m = add(box, dark, s * 1.19, py(112 + i * 4), px(52)); m.scale.set(0.06, 0.03, 0.7); }
    for (let i = 0; i < 2; i++) add(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8).rotateX(Math.PI / 2), chrome, s * (1.22 + i * 0.05), py(154 - i * 8), px(210));
    add(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 12), chrome, s * 0.82, py(66), px(186));
    add(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 12), dark, s * 0.82, py(30), px(186));
    add(new THREE.BoxGeometry(0.3, 0.16, 0.05), glow('#ff2a2a', 3.5), s * 0.88, py(114), px(22));
    add(new THREE.SphereGeometry(0.15, 14, 10), glow('#fff4c8', 4), s * 0.8, py(130), px(394));
  }
  // Jets
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, p: { value: 0.3 } },
    vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 u; uniform float t,p; void main(){ float k=1.-u.y; float f=.75+.25*sin(t*60.+k*22.); vec3 c=mix(vec3(.25,.65,1.7),vec3(1.7,.7,.25),k); gl_FragColor=vec4(c*(1.2+1.8*p)*pow(clamp(1.-k,0.,1.),1.7)*f,1.); }',
  });
  const flames = [];
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.34, 0.24, 0.55, 20, 1, true).rotateX(Math.PI / 2), chrome, s * 0.5, py(136), px(12)).material.side = THREE.DoubleSide;
    add(new THREE.CircleGeometry(0.27, 20), glow('#7fd0ff', 2.6), s * 0.5, py(136), px(14));
    const f = add(new THREE.ConeGeometry(0.27, 1, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), flameMat, s * 0.5, py(136), px(6)); f.castShadow = false; flames.push(f);
  }
  // Face
  const white = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.1, clearcoat: 1 }), black = new THREE.MeshStandardMaterial({ color: '#0a0a0a', roughness: 0.2 });
  const eye = (x, y, z, r, iris) => {
    const e = new THREE.Group(); e.position.set(x, y, z); body.add(e);
    add(new THREE.SphereGeometry(r, 22, 16), white, 0, 0, 0, e);
    add(new THREE.SphereGeometry(r * 0.6, 18, 12), new THREE.MeshStandardMaterial({ color: iris, roughness: 0.2 }), 0, 0, -r * 0.5, e);
    add(new THREE.SphereGeometry(r * 0.38, 14, 10), black, 0, 0, -r * 0.78, e); return e;
  };
  const eyes = [];
  if (face === 1) {
    for (const s of [-1, 1]) { eyes.push(eye(s * 0.72, py(104), px(340), 0.27, '#ff6f00')); add(box, black, s * 0.72, py(84), px(344)).scale.set(0.62, 0.1, 0.3); body.children.at(-1).rotation.z = s * 0.4; }
    add(new THREE.BoxGeometry(1.9, 0.5, 0.1), new THREE.MeshStandardMaterial({ color: '#7f1010' }), 0, py(138), px(398));
    for (let i = 0; i < 9; i++) for (const d of [1, -1]) { const t = add(new THREE.ConeGeometry(0.11, 0.27, 5), white, -0.85 + i * 0.21, py(138) + d * 0.15, px(403)); if (d > 0) t.rotation.z = Math.PI; }
  } else if (face === 2) { for (const s of [-1, 1]) eyes.push(eye(s * 0.55, py(92), px(330), 0.42, '#29b6f6')); } else if (face === 3) eyes.push(eye(0, py(86), px(326), 0.6, '#7cb342'));
  // Toppers
  const gold = new THREE.MeshPhysicalMaterial({ color: '#ffc545', metalness: 1, roughness: 0.22 });
  if (top === 1) { const f = new THREE.Shape(); f.moveTo(X(204), py(40)); f.quadraticCurveTo(X(206), py(6), X(188), py(-16)); f.quadraticCurveTo(X(246), py(-8), X(262), py(40)); add(extrude(f, 0.2, 0.05), paint); }
  if (top === 2) for (let i = 0; i < 10; i++) { const roof = i > 6; const m = add(new THREE.ConeGeometry(0.15, 0.55, 6), gold, 0, py(roof ? 26 : 88), px(roof ? 210 + (i - 7) * 22 : 40 + i * 21)); m.rotation.x = 0.3; }
  if (top === 3) { add(new THREE.CylinderGeometry(0.52, 0.46, 0.32, 20, 1, true), gold, 0, py(24), px(232)).material.side = THREE.DoubleSide; for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7; add(new THREE.ConeGeometry(0.15, 0.42, 5), gold, Math.cos(a) * 0.48, py(1), px(232) + Math.sin(a) * 0.48); add(new THREE.SphereGeometry(0.06, 8, 6), glow(['#ff3355', '#33aaff', '#33ff88'][i % 3], 3), Math.cos(a) * 0.52, py(24), px(232) + Math.sin(a) * 0.52); } }
  if (top === 4) {
    const r = new THREE.Group(); r.position.set(0, py(74), px(112)); body.add(r);
    add(new THREE.CylinderGeometry(0.3, 0.3, 1.6, 18).rotateX(Math.PI / 2), chrome, 0, 0, 0, r); add(new THREE.ConeGeometry(0.3, 0.6, 18).rotateX(-Math.PI / 2), glow('#ff3b30', 0.8), 0, 0, -1.1, r);
    const f = add(new THREE.ConeGeometry(0.26, 1, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), flameMat, 0, 0, 0.8, r); f.castShadow = false; flames.push(f);
  }
  // Wheels
  const rubber = new THREE.MeshStandardMaterial({ color: '#16161a', roughness: 0.85 }), R = 1.0, spin = [];
  const tyre = new THREE.LatheGeometry([[0.5, -0.4], [0.8, -0.44], [0.95, -0.34], [0.97, 0], [0.95, 0.34], [0.8, 0.44], [0.5, 0.4]].map((p) => new THREE.Vector2(...p)), 30).rotateZ(Math.PI / 2);
  const rim = new THREE.LatheGeometry([[0.02, 0.24], [0.16, 0.26], [0.22, 0.16], [0.44, 0.2], [0.55, 0.42]].map((p) => new THREE.Vector2(...p)), 30).rotateZ(-Math.PI / 2);
  const snack = wheels ? new THREE.MeshStandardMaterial({ map: snackTexture(wheels), roughness: 0.6 }) : null;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0);
  for (const s of [-1, 1]) for (const z of [px(105), px(315)]) {
    const w = new THREE.Group(); w.position.set(s * 1.38, R, z); root.add(w);
    add(tyre, rubber, 0, 0, 0, w);
    const r = add(rim, chrome, 0, 0, 0, w); if (s < 0) r.rotation.y = Math.PI;
    if (snack) { const d = add(new THREE.CircleGeometry(0.56, 28), snack, s * 0.43, 0, 0, w); d.rotation.y = s * Math.PI / 2; }
    else for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; add(new THREE.SphereGeometry(0.05, 8, 6), dark, s * 0.27, Math.cos(a) * 0.32, Math.sin(a) * 0.32, w); }
    const knobs = new THREE.InstancedMesh(box, rubber, 44); knobs.castShadow = true;
    for (let i = 0; i < 44; i++) { const a = i / 22 * Math.PI * 2 + (i > 21 ? 0.14 : 0); q.setFromAxisAngle(ax, a); knobs.setMatrixAt(i, m4.compose(new THREE.Vector3(i > 21 ? 0.21 : -0.21, Math.cos(a) * 0.97, Math.sin(a) * 0.97), q, new THREE.Vector3(0.4, 0.13, 0.15))); }
    w.add(knobs); spin.push(w);
  }
  return { root, body, spin, flames, flameMat, eyes };
}
