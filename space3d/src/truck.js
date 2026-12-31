import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { glow, range } from './util.js';
import { pbr, boxUV, wrapUV, skinMaps, skinMaterial } from './pbr.js';

export const COLORS = ['#e53935', '#ff9800', '#ffeb3b', '#43a047', '#00bcd4', '#1e88e5', '#8e24aa', '#ec407a', '#263238', '#f5f5f5'];
const K = 0.0145, px = (x) => (210 - x) * K, py = (y) => (206 - y) * K + 1.02, X = (x) => (x - 210) * K;

/** The six trucks. Same names, colours and parts as before. */
export const LEVELS = [
  { name: 'Red Rocket', color: '#d32020', accent: '#ffc107', skin: 8, parts: ['bodyFull', 'wheelBack', 'wheelFront'] },
  { name: 'Blue Thunder', color: '#1465c8', accent: '#ffeb3b', skin: 5, parts: ['body', 'cab', 'wheelBack', 'wheelFront'] },
  { name: 'Green Gator', color: '#2f9a35', accent: '#ff7043', skin: 9, parts: ['chassis', 'body', 'cab', 'wheelBack', 'wheelFront'] },
  { name: 'Yellow Bolt', color: '#fdc60a', accent: '#20242e', skin: 3, parts: ['chassis', 'body', 'cab', 'wheelBack', 'wheelFront', 'lights'] },
  { name: 'Purple Crusher', color: '#7a1fa2', accent: '#00e676', skin: 0, parts: ['chassis', 'body', 'cab', 'wheelBack', 'wheelFront', 'exhaust', 'rollbar'] },
  { name: 'Midnight Blaze', color: '#11161c', accent: '#ff6d00', skin: 6, parts: ['chassis', 'body', 'cab', 'wheelBack', 'wheelFront', 'exhaust', 'spoiler', 'flames'] },
];

// ------------------------------------------------------ mud, soap and water
/** Lets mud and foam stick to every surface of one truck. */
export function makeGrime() {
  const mask = new THREE.DataTexture(new Uint8Array(96 * 48 * 4), 96, 48); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
  const u = { gInv: { value: new THREE.Matrix4() }, gMud: { value: 0 }, gMask: { value: mask }, gUse: { value: 0 }, gWet: { value: 0 } };
  const patch = (m) => {
    if (m.userData.grime || !m.isMeshStandardMaterial) return m;
    m.userData.grime = true;
    const old = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      if (old) old.call(m, s, r);
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 gInv; varying vec3 vG;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 g=vec4(transformed,1.);\n#ifdef USE_INSTANCING\ng=instanceMatrix*g;\n#endif\nvG=(gInv*modelMatrix*g).xyz; }');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vG; uniform float gMud,gUse,gWet; uniform sampler2D gMask;
        float gh(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        float gn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace('#include <metalnessmap_fragment>', /* glsl */ `#include <metalnessmap_fragment>
        float gM=0.,gF=0.; if(gMud+gUse>.001){ float q=gn(vG*2.1)*.55+gn(vG*6.3)*.3+gn(vG*17.)*.15; float amt=gMud*(1.25-.22*vG.y);
          if(gUse>.5){ vec4 k=texture2D(gMask,vec2((vG.z+3.2)/6.4,vG.y/3.8)); amt=k.r*1.1; gF=k.g; }
          gM=smoothstep(.0,.07,amt-q*.95); vec3 mc=mix(vec3(.085,.048,.024),vec3(.20,.125,.07),gn(vG*9.)); diffuseColor.rgb=mix(diffuseColor.rgb,mc,gM);
          float fo=smoothstep(.25,.6,gF+gn(vG*11.)*.35-.2); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.92,.96),fo); gM=max(gM,fo); roughnessFactor=mix(roughnessFactor,mix(.62,.35,fo),gM); metalnessFactor*=1.-gM; }
        roughnessFactor=mix(roughnessFactor,roughnessFactor*.35,gWet*(1.-gM));`)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-gM;\n#endif');
    };
    m.customProgramCacheKey = () => 'grime' + (old ? old.toString().length : 0);
    return m;
  };
  return { u, mask, patch };
}

function sidewall() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.translate(256, 256); g.fillStyle = '#e9e6dc'; g.font = '700 58px F, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [t, a0] of [['TRUCK SMASH', -Math.PI / 2], ['MONSTER 66', Math.PI / 2]]) [...t].forEach((ch, i) => { g.save(); g.rotate(a0 + (i - (t.length - 1) / 2) * 0.2 + Math.PI / 2); g.fillText(ch, 0, -206); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function snackTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const disc = (r, k) => { g.fillStyle = k; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); };
  if (kind === 1) { disc(128, '#d9a05b'); disc(112, '#f48fb1'); for (let i = 0; i < 26; i++) { const a = i * 0.96, r = 50 + (i % 3) * 22; g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(a * 3); g.fillStyle = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#ffffff'][i % 5]; g.fillRect(-9, -3, 18, 6); g.restore(); } disc(34, '#5d4037'); }
  if (kind === 2) { disc(128, '#2e7d32'); disc(114, '#dcedc8'); disc(102, '#ef5350'); g.fillStyle = '#212121'; for (let i = 0; i < 14; i++) { const a = i * 0.9, r = 34 + (i % 2) * 34; g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 5, 9, a, 0, 7); g.fill(); } }
  if (kind === 3) { disc(128, '#d08a3e'); disc(110, '#ffd54f'); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3, r = i % 2 ? 76 : 44; g.fillStyle = '#d32f2f'; g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 18, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let wallTex = null; const snackTex = {};

/** look: { color, accent, skin, face, top, wheels, parts, paints: { part: [color, skin] } } */
export function makeTruck(R, look, tier = 0) {
  const { color = '#8e24aa', accent = '#ffc107', skin = 0, face = 0, top = 0, wheels = 0, paints = {} } = look;
  const extras = look.parts || ['chassis', 'body', 'cab', 'exhaust', 'wheelBack', 'wheelFront', 'jets'];
  const has = (n) => extras.includes(n), one = has('bodyFull');
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const grime = makeGrime(), G = grime.patch;
  const M = {
    steel: G(pbr(R, 'steel', { physical: true, anisotropy: 0.8, envMapIntensity: 1.15 })), dark: G(pbr(R, 'dark')), rubber: G(pbr(R, 'rubber')), plate: G(pbr(R, 'plate')),
    chrome: G(new THREE.MeshPhysicalMaterial({ color: '#e8ecf2', metalness: 1, roughness: 0.12, anisotropy: 0.6, envMapIntensity: 1.1 })),
    glass: G(new THREE.MeshPhysicalMaterial({ color: '#060b10', metalness: 0, roughness: 0.03, clearcoat: 1, envMapIntensity: 1.6 })),
    trim: G(new THREE.MeshStandardMaterial({ color: '#0c0d10', roughness: 0.55 })), accent: G(new THREE.MeshPhysicalMaterial({ color: accent, roughness: 0.35, metalness: 0.2, clearcoat: 1 })),
    head: glow('#fff2c8', 3.4), tail: glow('#ff2414', 2.4), amber: glow('#ff9a1f', 2), white: G(new THREE.MeshPhysicalMaterial({ color: '#f4f1ea', roughness: 0.18, clearcoat: 1 })), black: G(new THREE.MeshPhysicalMaterial({ color: '#050505', roughness: 0.08, clearcoat: 1 })),
  };
  const res = [2048, 1024, 1024, 512][tier], bakes = new Map();
  const paintFor = (c, s) => {
    const key = c + '|' + s;
    if (!bakes.has(key)) { const light = new THREE.Color(c).getHSL({}).l > 0.5; const maps = skinMaps(R, s, c, light ? '#15181d' : '#f4f4f4', res); bakes.set(key, { maps, mat: G(skinMaterial(maps, s)) }); }
    return bakes.get(key).mat;
  };

  // --- parts: each can fly off, be dragged or be painted by itself
  const parts = {}, homes = {
    chassis: [0, 1.05, 0], body: [0, 2.0, 0], bodyFull: [0, 2.3, 0], cab: [0, 2.95, px(250)], exhaust: [0, 2.9, px(186)], lights: [0, 3.72, px(240)], rollbar: [0, 2.85, px(126)],
    spoiler: [0, 3.0, px(40)], flames: [0, 2.0, px(330)], wheelBack: [0, 1, px(105)], wheelFront: [0, 1, px(315)], jets: [0, 2, px(8)], face: [0, 2.2, px(350)], top: [0, 3.6, px(230)],
  };
  const part = (id) => { const g = new THREE.Group(); g.name = id; g.position.set(...homes[id]); g.userData = { home: g.position.clone(), id }; (id.startsWith('wheel') ? root : body).add(g); return (parts[id] = g); };
  const put = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat), h = g.userData.home; m.position.set(x, y, z); if (h) m.position.sub(h); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
  const rod = (a, b, r, mat, g, n = 10) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A); const m = put(g, new THREE.CylinderGeometry(r, r, d.length(), n), mat, ...A.clone().lerp(B, 0.5).toArray()); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; };
  const extrude = (shape, w, bevel) => new THREE.ExtrudeGeometry(shape, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: tier < 2 ? 5 : 3, curveSegments: tier < 2 ? 22 : 12 }).translate(0, 0, -(w / 2 - bevel)).rotateY(Math.PI / 2);
  /** Painted panels keep truck coordinates, so the wrap lines up everywhere. */
  const panel = (g, geo, x = 0, y = 0, z = 0) => { const h = g.userData.home, q = wrapUV(geo.translate(x, y, z)).translate(-h.x, -h.y, -h.z); const m = new THREE.Mesh(q, null); m.castShadow = m.receiveShadow = true; m.userData.paint = true; g.add(m); return m; };

  // Frame, axles, springs
  const ch = part('chassis');
  for (const s of [-1, 1]) {
    put(ch, rbox(0.16, 0.24, 4.7), M.dark, s * 0.55, 1.62, 0);
    rod([s * 0.55, 1.5, 0.35], [s * 0.72, 1.02, px(105) - 0.1], 0.06, M.accent, ch); rod([s * 0.55, 1.5, -0.35], [s * 0.72, 1.02, px(315) + 0.1], 0.06, M.accent, ch);
    for (const z of [px(105), px(315)]) {
      const pts = Array.from({ length: 70 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.6) * 0.15, i / 69 * 0.78, Math.sin(i * 0.6) * 0.15));
      put(ch, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), tier < 2 ? 130 : 70, 0.032, 6), M.accent, s * 0.82, 1.08, z);
      rod([s * 0.82, 1.0, z], [s * 0.82, 1.9, z], 0.07, M.chrome, ch); rod([s * 0.62, 1.0, z + 0.3], [s * 0.72, 1.95, z + 0.12], 0.055, M.steel, ch);
    }
    rod([s * 1.12, 1.42, 0.75], [s * 1.12, 1.42, -0.75], 0.065, M.steel, ch); for (const z of [0.6, -0.6]) rod([s * 0.55, 1.6, z], [s * 1.12, 1.42, z], 0.045, M.steel, ch);
  }
  for (const z of [px(105), px(315)]) { rod([-1.05, 1, z], [1.05, 1, z], 0.13, M.dark, ch, 14); put(ch, new THREE.SphereGeometry(0.3, 18, 12), M.steel, 0, 1, z); }
  rod([0, 1.1, px(105)], [0, 1.1, px(315)], 0.07, M.steel, ch); put(ch, rbox(0.7, 0.5, 0.9), M.dark, 0, 1.45, 0); for (const z of [1.9, 0.9, -0.9, -1.9]) put(ch, rbox(1.1, 0.12, 0.16), M.dark, 0, 1.64, z);

  // Body
  const b = part(one ? 'bodyFull' : 'body');
  const S = new THREE.Shape(); S.moveTo(X(30), py(100)); S.lineTo(X(300), py(100)); S.quadraticCurveTo(X(350), py(101), X(380), py(111)); S.quadraticCurveTo(X(397), py(118), X(397), py(134));
  S.lineTo(X(396), py(154)); S.lineTo(X(378), py(158)); S.absarc(X(315), py(206), 78 * K, 0.66, Math.PI - 0.66, false); S.lineTo(X(166), py(160)); S.absarc(X(105), py(206), 78 * K, 0.66, Math.PI - 0.66, false); S.lineTo(X(24), py(156)); S.lineTo(X(24), py(106)); S.closePath();
  panel(b, extrude(S, 2.36, 0.09));
  for (const s of [-1, 1]) for (const z of [105, 315]) put(b, new THREE.TorusGeometry(80 * K, 0.075, 8, tier < 2 ? 30 : 18, Math.PI * 0.62).rotateZ(Math.PI * 0.19).rotateY(Math.PI / 2), M.trim, s * 1.17, py(206), px(z));
  panel(b, rbox(0.95, 0.2, 1.0, 0.09), 0, py(96), px(338)); put(b, rbox(0.75, 0.1, 0.06), M.black, 0, py(94), px(373));
  put(b, new THREE.BoxGeometry(1.9, 0.05, 2.35), M.plate, 0, py(98.6), px(112)); for (const s of [-1, 1]) { panel(b, rbox(0.14, 0.26, 2.42, 0.05), s * 1.08, py(94), px(112)); rod([s * 1.08, py(82), px(190)], [s * 1.08, py(82), px(36)], 0.035, M.chrome, b); } panel(b, rbox(2.2, 0.26, 0.12, 0.05), 0, py(94), px(30));
  // Nose: grille, lamps, bumper, winch
  put(b, rbox(1.35, 0.42, 0.1), M.black, 0, py(133), px(397)); for (let i = 0; i < 6; i++) put(b, rbox(1.32, 0.028, 0.05, 0.01), M.chrome, 0, py(122 + i * 4.6), px(401.5));
  for (const s of [-1, 1]) {
    put(b, new THREE.CylinderGeometry(0.2, 0.2, 0.14, 24).rotateX(Math.PI / 2), M.chrome, s * 0.92, py(131), px(397)); put(b, new THREE.SphereGeometry(0.16, 18, 12).scale(1, 1, 0.45), M.head, s * 0.92, py(131), px(402));
    put(b, rbox(0.26, 0.09, 0.05), M.amber, s * 0.92, py(149), px(398)); put(b, rbox(0.24, 0.34, 0.06), M.tail, s * 0.98, py(122), px(23)); put(b, rbox(0.3, 0.4, 0.05), M.chrome, s * 0.98, py(122), px(24.5));
    put(b, rbox(0.05, 0.05, 0.24, 0.02), M.chrome, s * 1.2, py(116), px(222)); for (let i = 0; i < 4; i++) put(b, rbox(0.04, 0.028, 0.46, 0.01), M.black, s * 1.185, py(113 + i * 4), px(322));
    for (let i = 0; i < 5; i++) { const m = put(b, rbox(0.05, 0.11, 0.17, 0.02), i % 2 ? M.dark : M.steel, s * 1.19, py(141), px(178 + i * 15)); m.scale.y = 0.7 + (i % 3) * 0.35; }
  }
  for (const [x, f] of [[404, -1], [18, 1]]) { rod([-1.1, py(154), px(x)], [1.1, py(154), px(x)], 0.12, M.chrome, b, 16); for (const s of [-1, 1]) { put(b, new THREE.SphereGeometry(0.12, 14, 10), M.chrome, s * 1.1, py(154), px(x)); rod([s * 0.55, py(154), px(x)], [s * 0.55, py(160), px(x) - f * 0.4], 0.07, M.dark, b); put(b, new THREE.TorusGeometry(0.09, 0.03, 8, 16), M.tail === 0 ? M.dark : M.accent, s * 0.6, py(160), px(x) + f * 0.12); } }

  // Cab
  const c = one ? b : part('cab');
  const C = new THREE.Shape(); C.moveTo(X(196), py(103)); C.lineTo(X(198), py(46)); C.quadraticCurveTo(X(199), py(36), X(210), py(35)); C.lineTo(X(260), py(35)); C.quadraticCurveTo(X(268), py(36), X(272), py(43)); C.lineTo(X(302), py(103)); C.closePath();
  panel(c, extrude(C, 2.0, 0.1));
  const W = new THREE.Shape(); W.moveTo(X(211), py(92)); W.lineTo(X(211), py(49)); W.quadraticCurveTo(X(212), py(45), X(217), py(45)); W.lineTo(X(259), py(45)); W.lineTo(X(284), py(92)); W.closePath();
  put(c, extrude(W, 2.02, 0.012), M.glass);
  const wsA = Math.atan2(30 * K, 60 * K);
  put(c, rbox(1.66, 0.78, 0.05, 0.05), M.glass, 0, py(70), px(295.4), wsA); put(c, rbox(1.5, 0.5, 0.05, 0.05), M.glass, 0, py(68), px(195.6)); put(c, rbox(1.74, 0.86, 0.03, 0.05), M.trim, 0, py(70), px(294.4), wsA);
  for (const s of [-1, 1]) { rod([s * 0.45, py(95), px(310)], [s * 0.1, py(78), px(301.5)], 0.014, M.trim, c, 6); put(c, rbox(0.1, 0.24, 0.16), M.trim, s * 1.18, py(88), px(284)); put(c, rbox(0.02, 0.19, 0.12, 0.008), M.chrome, s * 1.18, py(88), px(278.4)); rod([s * 1, py(94), px(282)], [s * 1.16, py(90), px(283)], 0.022, M.trim, c, 6); }
  for (let i = 0; i < 5; i++) put(c, rbox(0.12, 0.045, 0.1, 0.02), M.amber, -0.6 + i * 0.3, py(33), px(262));

  if (has('exhaust')) { const e = part('exhaust'); for (const s of [-1, 1]) { rod([s * 0.86, py(103), px(184)], [s * 0.86, py(22), px(184)], 0.085, M.chrome, e, 16); rod([s * 0.86, py(84), px(184)], [s * 0.86, py(48), px(184)], 0.12, M.steel, e, 16); rod([s * 0.86, py(24), px(184)], [s * 0.86, py(14), px(178)], 0.1, M.chrome, e, 16); put(e, new THREE.SphereGeometry(0.08, 10, 8), M.black, s * 0.86, py(13), px(177.6)); } }
  if (has('lights')) { const l = part('lights'); rod([-0.85, py(27), px(238)], [0.85, py(27), px(238)], 0.045, M.dark, l); for (const s of [-1, 1]) rod([s * 0.8, py(35), px(238)], [s * 0.8, py(26), px(238)], 0.04, M.dark, l); for (let i = 0; i < 5; i++) { put(l, new THREE.CylinderGeometry(0.17, 0.12, 0.18, 20).rotateX(Math.PI / 2 + Math.PI), M.dark, -0.72 + i * 0.36, py(19), px(240)); put(l, new THREE.SphereGeometry(0.145, 16, 10).scale(1, 1, 0.4), M.head, -0.72 + i * 0.36, py(19), px(247)); } }
  if (has('rollbar')) { const r = part('rollbar'); for (const z of [96, 152]) { rod([-0.85, py(98), px(z)], [-0.85, py(46), px(z)], 0.07, M.accent, r); rod([0.85, py(98), px(z)], [0.85, py(46), px(z)], 0.07, M.accent, r); rod([-0.85, py(46), px(z)], [0.85, py(46), px(z)], 0.07, M.accent, r); for (const s of [-1, 1]) put(r, new THREE.SphereGeometry(0.075, 12, 8), M.accent, s * 0.85, py(46), px(z)); } for (const s of [-1, 1]) { rod([s * 0.85, py(46), px(96)], [s * 0.85, py(46), px(152)], 0.06, M.accent, r); rod([s * 0.85, py(98), px(96)], [s * 0.85, py(46), px(152)], 0.045, M.accent, r); put(r, new THREE.CylinderGeometry(0.15, 0.12, 0.15, 18).rotateX(-Math.PI / 2), M.dark, s * 0.45, py(36), px(152)); put(r, new THREE.SphereGeometry(0.13, 14, 10).scale(1, 1, 0.4), M.head, s * 0.45, py(36), px(157)); } }
  if (has('spoiler')) { const s = part('spoiler'); const w = new THREE.Shape(); w.moveTo(-0.5, 0.12); w.quadraticCurveTo(0.1, 0.2, 0.55, -0.04); w.quadraticCurveTo(0, 0.02, -0.5, 0.05); w.closePath(); panel(s, extrude(w, 2.5, 0.02), 0, py(56), px(44)); for (const k of [-1, 1]) { put(s, rbox(0.05, 0.75, 0.3), M.dark, k * 0.7, py(80), px(46)); put(s, rbox(0.04, 0.34, 1.1, 0.02), M.accent, k * 1.27, py(55), px(44)); } }
  if (has('flames')) { const f = part('flames'), t = flameDecal(); for (const s of [-1, 1]) { const m = put(f, new THREE.PlaneGeometry(2.15, 0.86), new THREE.MeshPhysicalMaterial({ map: t, transparent: true, roughness: 0.25, clearcoat: 1, polygonOffset: true, polygonOffsetFactor: -2 }), s * 1.186, py(129), px(322), 0, s * Math.PI / 2, 0); if (s < 0) m.scale.x = -1; m.userData.solo = true; m.castShadow = false; } }

  // Jets
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, p: { value: 0.3 } },
    vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 u; uniform float t,p; void main(){ float k=1.-u.y; float f=.75+.25*sin(t*60.+k*22.); vec3 c=mix(vec3(.25,.65,1.7),vec3(1.7,.7,.25),k); gl_FragColor=vec4(c*(1.2+1.8*p)*pow(clamp(1.-k,0.,1.),1.7)*f,1.); }',
  });
  const flames = [], flame = (g, r, x, y, z) => { const f = put(g, new THREE.ConeGeometry(r, 1, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), flameMat, x, y, z); f.castShadow = f.receiveShadow = false; f.userData.solo = true; flames.push(f); };
  if (has('jets')) { const j = part('jets'); for (const s of [-1, 1]) { put(j, new THREE.LatheGeometry([[0.2, -0.3], [0.24, -0.1], [0.33, 0.24], [0.36, 0.3], [0.3, 0.26], [0.2, -0.1]].map((p) => new THREE.Vector2(...p)), 24).rotateX(Math.PI / 2), M.steel, s * 0.5, py(134), px(10)); put(j, new THREE.CircleGeometry(0.22, 20), glow('#7fd0ff', 2.4), s * 0.5, py(134), px(12)); flame(j, 0.26, s * 0.5, py(134), px(4)); } }

  // Face and toppers
  const eyes = [];
  if (face) {
    const f = part('face');
    const eye = (x, y, z, r, iris) => { const e = new THREE.Group(); e.position.set(x, y, z).sub(f.userData.home); e.userData.solo = true; f.add(e); for (const [q, m, k] of [[r, M.white, 0], [r * 0.6, new THREE.MeshPhysicalMaterial({ color: iris, roughness: 0.15, clearcoat: 1 }), 0.5], [r * 0.38, M.black, 0.78]]) { const o = new THREE.Mesh(new THREE.SphereGeometry(q, 24, 16), m); o.position.z = -r * k; o.castShadow = true; e.add(o); } eyes.push(e); };
    if (face === 1) {
      for (const s of [-1, 1]) { eye(s * 0.72, py(100), px(352), 0.27, '#ff6f00'); put(f, rbox(0.54, 0.1, 0.26), M.black, s * 0.7, py(85), px(356), 0.1, 0, s * 0.42); }
      put(f, rbox(2.0, 0.62, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: '#5a0808', roughness: 0.4 }), 0, py(134), px(401)); for (let i = 0; i < 9; i++) for (const d of [1, -1]) put(f, new THREE.ConeGeometry(0.115, 0.32, 4), M.white, -0.86 + i * 0.215, py(134) + d * 0.18, px(409), 0, 0.78, d > 0 ? Math.PI : 0);
    } else if (face === 2) { for (const s of [-1, 1]) eye(s * 0.5, py(80), px(340), 0.42, '#29b6f6'); } else eye(0, py(74), px(336), 0.6, '#7cb342');
  }
  if (top) {
    const t = part('top'), gold = G(new THREE.MeshPhysicalMaterial({ color: '#ffb52e', metalness: 1, roughness: 0.18 }));
    if (top === 1) { const f = new THREE.Shape(); f.moveTo(X(204), py(38)); f.quadraticCurveTo(X(206), py(6), X(186), py(-18)); f.quadraticCurveTo(X(246), py(-10), X(264), py(38)); panel(t, extrude(f, 0.22, 0.08)); }
    if (top === 2) for (let i = 0; i < 10; i++) { const r = i > 6; put(t, new THREE.ConeGeometry(0.16, 0.62, 7), M.accent, 0, py(r ? 22 : 84), px(r ? 212 + (i - 7) * 22 : 40 + i * 21), 0.3); }
    if (top === 3) { put(t, new THREE.LatheGeometry([[0.44, -0.16], [0.5, -0.16], [0.54, 0.16], [0.48, 0.16], [0.44, -0.16]].map((p) => new THREE.Vector2(...p)), 28), gold, 0, py(24), px(236)); for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7; put(t, new THREE.ConeGeometry(0.15, 0.44, 6), gold, Math.cos(a) * 0.5, py(1), px(236) + Math.sin(a) * 0.5); put(t, new THREE.IcosahedronGeometry(0.07, 0), glow(['#ff2244', '#2299ff', '#22ee77'][i % 3], 1.2), Math.cos(a) * 0.55, py(24), px(236) + Math.sin(a) * 0.55); } }
    if (top === 4) { put(t, new THREE.CapsuleGeometry(0.32, 1.3, 6, 24).rotateX(Math.PI / 2), M.white, 0, py(72), px(112)); put(t, new THREE.SphereGeometry(0.325, 20, 14).scale(1, 1, 1.5), M.accent, 0, py(72), px(156)); for (let i = 0; i < 3; i++) { const a = i * 2.09 + Math.PI / 2; put(t, rbox(0.05, 0.42, 0.5), M.accent, Math.cos(a) * 0.45, py(72) + Math.sin(a) * 0.45, px(62), 0, 0, a - Math.PI / 2); } put(t, new THREE.CylinderGeometry(0.2, 0.27, 0.24, 18).rotateX(-Math.PI / 2), M.steel, 0, py(72), px(50)); for (const z of [90, 136]) put(t, rbox(0.6, 0.3, 0.1), M.dark, 0, py(92), px(z)); flame(t, 0.26, 0, py(72), px(42)); }
  }

  // Wheels: deep-dish rims, chevron tread, white letters
  const spin = [];
  wallTex = wallTex || sidewall();
  const letters = G(new THREE.MeshStandardMaterial({ map: wallTex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, depthWrite: false }));
  const L = (l, n = 40) => new THREE.LatheGeometry(l.map((p) => new THREE.Vector2(...p)), tier < 2 ? n : 26);
  const tyre = L([[0.5, -0.38], [0.6, -0.45], [0.76, -0.47], [0.88, -0.42], [0.93, -0.3], [0.94, 0], [0.93, 0.3], [0.88, 0.42], [0.76, 0.47], [0.6, 0.45], [0.5, 0.38]]).rotateZ(Math.PI / 2);
  const dish = L([[0.1, 0.1], [0.3, 0.08], [0.44, 0.16], [0.47, 0.38], [0.55, 0.45], [0.585, 0.43], [0.585, 0.36]]).rotateZ(-Math.PI / 2);
  if (wheels && !snackTex[wheels]) snackTex[wheels] = snackTexture(wheels);
  for (const id of ['wheelBack', 'wheelFront']) {
    const g = part(id);
    for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.x = s * 1.4; w.userData = { solo: true, side: s }; g.add(w); spin.push(w);
      const q = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; w.add(m); return m; };
      q(tyre, M.rubber); const rim = q(dish, M.chrome); if (s < 0) rim.rotation.y = Math.PI; rim.userData.rim = true;
      const wall = q(new THREE.RingGeometry(0.62, 0.9, 40, 1), letters, s * 0.474, 0, 0, 0, s * Math.PI / 2); { const uv = wall.geometry.attributes.uv, p = wall.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.84 + 0.5, p.getY(i) / 1.84 + 0.5); } wall.castShadow = false;
      if (wheels) q(new THREE.CircleGeometry(0.5, 32), new THREE.MeshStandardMaterial({ map: snackTex[wheels], roughness: 0.6 }), s * 0.42, 0, 0, 0, s * Math.PI / 2);
      else { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const sp = q(rbox(0.09, 0.42, 0.13, 0.03), M.steel, s * 0.2, Math.cos(a) * 0.27, Math.sin(a) * 0.27, a); sp.rotation.z = 0; } q(new THREE.CylinderGeometry(0.12, 0.14, 0.2, 18).rotateZ(Math.PI / 2), M.accent, s * 0.26); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; q(new THREE.CylinderGeometry(0.024, 0.024, 0.05, 6).rotateZ(Math.PI / 2), M.dark, s * 0.455, Math.cos(a) * 0.535, Math.sin(a) * 0.535); } }
      const n = 22, lugs = []; for (let i = 0; i < n * 2; i++) { const a = (i >> 1) / n * Math.PI * 2 + (i & 1 ? Math.PI / n : 0), k = i & 1 ? 1 : -1; const l = boxUV(rbox(0.46, 0.11, 0.115, 0.025)); l.rotateY(k * 0.42).translate(k * 0.225, 0.965, 0).rotateX(a); lugs.push(l); const e = boxUV(rbox(0.07, 0.2, 0.12, 0.02)); e.translate(k * 0.455, 0.86, 0).rotateX(a); lugs.push(e); }
      q(mergeGeometries(lugs), M.rubber);
      mergeStatic(w);
    }
  }
  const painted = (id) => paints[id] || paints[id === 'cab' ? 'body' : id] || [color, skin];
  function setPaint(id, col, sk) { const g = parts[id]; if (!g) return; if (id.startsWith('wheel')) { const m = G(new THREE.MeshPhysicalMaterial({ color: col, metalness: 0.75, roughness: 0.22, clearcoat: 1 })); g.traverse((o) => { if (o.userData.rim) o.material = m; }); return; } const mat = paintFor(col, sk); g.traverse((o) => { if (o.userData.paint) o.material = mat; }); }
  for (const id in parts) { if (!id.startsWith('wheel')) mergeStatic(parts[id]); if (parts[id].children.some((o) => o.userData.paint)) setPaint(id, ...painted(id)); }
  for (const id of ['wheelBack', 'wheelFront']) if (paints[id]) setPaint(id, ...paints[id]);

  return {
    root, body, parts, spin, flames, flameMat, eyes, grime, setPaint, paintFor,
    /** Call once per frame after moving the truck. */
    sync() { root.updateMatrixWorld(); grime.u.gInv.value.copy(root.matrixWorld).invert(); },
    dispose() { for (const k of bakes.values()) k.maps.dispose(); grime.mask.dispose(); },
  };
}

/** Joins everything that shares a material: one draw instead of forty. */
export function mergeStatic(g) {
  const by = new Map();
  for (const m of [...g.children]) {
    if (!m.isMesh || m.isInstancedMesh || m.userData.solo) continue;
    const key = m.userData.paint ? 'paint' : m.userData.rim ? 'rim' : m.material.uuid;
    if (!by.has(key)) by.set(key, []); by.get(key).push(m);
  }
  for (const list of by.values()) {
    const geos = list.map((m) => {
      m.updateMatrix(); let q = m.geometry; q = q.index ? q.toNonIndexed() : q.clone(); q.applyMatrix4(m.matrix);
      if (!m.userData.paint && !(m.material.map && !m.material.userData.keep)) q = boxUV(q, 0.7);
      for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
      return q;
    });
    const o = new THREE.Mesh(mergeGeometries(geos), list[0].material); o.castShadow = list[0].castShadow; o.receiveShadow = true; o.userData = { paint: list[0].userData.paint, rim: list[0].userData.rim };
    for (const m of list) g.remove(m); g.add(o);
  }
}

function flameDecal() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 205; const g = c.getContext('2d');
  const tongue = (k, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(512, 0); const n = 5; for (let i = 0; i < n; i++) { const y0 = i * 205 / n, h = 205 / n, tip = 512 - (200 + (i * 137 % 290)) * k; g.bezierCurveTo(440, y0 + 4, tip + 130, y0 + h * 0.1, tip, y0 + h * 0.45); g.bezierCurveTo(tip + 120, y0 + h * 0.6, 400, y0 + h * 0.7, 512 - 90 * k, y0 + h); } g.lineTo(512, 205); g.fill(); };
  tongue(1, '#c21500'); tongue(0.8, '#ff6a00'); tongue(0.55, '#ffc21a'); tongue(0.3, '#fff3b0');
  const fade = g.createLinearGradient(430, 0, 506, 0); fade.addColorStop(0, '#000'); fade.addColorStop(1, '#0000'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = fade; g.fillRect(0, 0, 512, 205);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
