import * as THREE from 'three';
import saved from './skins.json';
import { makeField } from './studio.js';
import { skinMaps, skinMaterial, SKIN_COUNT, boxUV } from './pbr.js';

const TINT = ['#8e24aa', '#ffffff', '#333333', '#ff7a00', '#1e88e5', '#1465c8', '#222222', '#6b7a45', '#c11b1b', '#2f9a35', '#3f7fae', '#3a1d8a', '#dddddd', '#ffb52e'];
/** The finished photos, taken once by skins.mjs so phones don't have to. */
export const skinThumbs = () => saved;

/** Little photos of every skin, made with the real materials. */
export function makeThumbs(E) {
  const R = E.renderer, S = 112, s = new THREE.Scene(), c = new THREE.PerspectiveCamera(30, 1, 0.1, 50), f = makeField(R, 'studio', 32); s.environment = f.env; c.position.set(0, 0, 5.2);
  const g = boxUV(new THREE.SphereGeometry(1.2, 40, 28), 0.34), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.62 + p.getX(i) * 0.13, 0.33 + p.getY(i) * 0.13);
  const m = new THREE.Mesh(g), d = new THREE.DirectionalLight('#fff', 2.4); d.position.set(-2, 3, 4); s.add(m, d);
  const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, type: THREE.UnsignedByteType }), px = new Uint8Array(S * S * 4), cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), old = R.getRenderTarget(), col = R.getClearColor(new THREE.Color()), al = R.getClearAlpha();
  const done = [];
  for (let i = 0; i < SKIN_COUNT; i++) {
    const t = skinMaps(R, i, TINT[i], new THREE.Color(TINT[i]).getHSL({}).l > 0.5 ? '#15181d' : '#f4f4f4', 256), mt = skinMaterial(t, i); mt.map.repeat.set(1, 1); m.material = mt;
    R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(s, c); R.readRenderTargetPixels(rt, 0, 0, S, S, px);
    const im = x.createImageData(S, S); for (let y = 0; y < S; y++) for (let k = 0; k < S; k++) { const a = ((S - 1 - y) * S + k) * 4, b = (y * S + k) * 4; for (let q = 0; q < 3; q++) im.data[b + q] = Math.pow(Math.min(1, px[a + q] / 255), 1 / 2.2) * 255; im.data[b + 3] = px[a + 3]; }
    x.putImageData(im, 0, 0); done.push(cv.toDataURL('image/webp', 0.86)); t.dispose(); mt.dispose();
  }
  R.setRenderTarget(old); R.setClearColor(col, al); rt.dispose(); f.dispose(); g.dispose(); return done;
}
