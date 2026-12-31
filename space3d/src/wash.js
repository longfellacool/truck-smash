import * as THREE from 'three';
import { SUN, SUN_COLOR, ease, range, rnd, glow } from './util.js';
import { makeTruck, LEVELS } from './truck.js';
import { makeField } from './studio.js';
import { pbr } from './pbr.js';
import { merge } from './props.js';
import { V, lights, wetFloor, Fx, HUES, pose, onPlane } from './kit.js';
import { build } from './build3.js';
import { show } from './show.js';

const W = 96, H = 48;

/** Scrub the mud into foam, then hose it off until the paint shines. */
export async function wash(E, { look, level = null }) {
  const { renderer: R, tier, breathe, tell, sfx, player, ui, post } = E;
  SUN.set(0.6, 0.76, -0.25).normalize(); SUN_COLOR.setRGB(1, 1, 1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 2, 0.3, 200); camera.layers.enable(1);
  const sky = makeField(R, 'studio', 128); scene.environment = sky.env; scene.background = new THREE.Color('#16303a'); scene.environmentIntensity = 0.85;
  const Li = lights(scene, E, { color: '#f2fbff', power: 2.4, sky: '#d8f4ff', ground: '#4a6670', fill: 0.6, size: 11, far: 60 }); Li.follow(0, 0, 0);
  post.mood({ fog: [0.006, 0.05, 0.5, 0], amb: [0.13, 0.19, 0.22], expo: 1.0, vig: 0.6, bloom: 0.14 });
  const mesh = (g, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
  mesh(new THREE.PlaneGeometry(50, 50).rotateX(-Math.PI / 2), pbr(R, 'concrete', { repeat: 11 }), 0, 0, 0); const wet = wetFloor(scene, E, 50, 50, { amount: 0.95, puddles: 0.5 });
  mesh(new THREE.PlaneGeometry(40, 9), pbr(R, 'tiles', { repeat: 5 }), -4.6, 4.5, 0, Math.PI / 2); for (const s of [-1, 1]) mesh(new THREE.PlaneGeometry(14, 9), pbr(R, 'tiles', { repeat: 3 }), 0, 4.5, s * 11, s > 0 ? Math.PI : 0);
  for (const y of [1.4, 5.6]) mesh(new THREE.BoxGeometry(0.1, 0.35, 40), new THREE.MeshStandardMaterial({ color: '#ff7043', roughness: 0.4 }), -4.52, y, 0); for (const z of [-6, 0, 6]) mesh(new THREE.BoxGeometry(0.12, 0.2, 4), glow('#dff6ff', 2.4), -4.4, 7.4, z).castShadow = false;
  const steel = pbr(R, 'steel'), brushes = []; for (const z of [-5.6, 5.6]) { const g = new THREE.Group(); g.position.set(-0.2, 0, z); const n = 420, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.16, 0.9).translate(0, 0, 0.45), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); for (let i = 0; i < n; i++) { q.setFromAxisAngle(V(0, 1, 0), i * 2.4); im.setMatrixAt(i, m4.compose(V(0, 0.4 + i / n * 4.2, 0), q, V(1, 1, 1))); im.setColorAt(i, new THREE.Color(Math.floor(i / n * 9) % 2 ? '#ff5a3c' : '#2f7bff')); } im.castShadow = true; g.add(im, new THREE.Mesh(merge([new THREE.CylinderGeometry(0.16, 0.16, 5.2, 14).translate(0, 2.6, 0)]), steel)); scene.add(g); post.track(g); brushes.push(g); }
  await breathe();
  const truck = makeTruck(R, look, tier); scene.add(truck.root); post.track(truck.root);
  const fx = new Fx(scene, E, 1300), st = { t: 0, x: 0, y: 0, z: 14, v: 0, stage: 'in', T: 0, idle: 0, snd: 0, wet: 0, left: 1, leaving: false };
  const G = truck.grime, d = G.mask.image.data; G.u.gUse.value = 1; for (let i = 0; i < W * H; i++) { d[i * 4] = 215; d[i * 4 + 1] = 0; d[i * 4 + 3] = 255; } G.mask.needsUpdate = true;
  // Where the truck is, seen from the side: only these cells count.
  const cells = []; for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) { const z = (i + 0.5) / W * 6.4 - 3.2, y = (j + 0.5) / H * 3.8; if (Math.abs(z) < 2.7 && y > 0.25 && y < (z > -1.2 && z < 0.4 ? 3.3 : 2.4)) cells.push((j * W + i) * 4); }
  // Foam bubbles stuck to the truck
  truck.root.position.set(0, 0, 0); truck.root.updateMatrixWorld(true); const pts = [], v = V(); truck.root.traverse((o) => { if (!o.isMesh || o.material.transparent) return; const p = o.geometry.attributes.position, n = Math.min(260, Math.ceil(p.count / 90)); for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, Math.floor(rnd() * p.count)).applyMatrix4(o.matrixWorld); if (v.x > 0.35) pts.push(v.clone()); } });
  const foam = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshPhysicalMaterial({ color: '#f3fbff', roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.86, envMapIntensity: 1.2 }), Math.min(pts.length, [900, 650, 420, 240][tier])), size = Array.from({ length: foam.count }, () => range(0.07, 0.24)), m4 = new THREE.Matrix4(); foam.frustumCulled = false; foam.castShadow = true; scene.add(foam); pts.sort(() => rnd() - 0.5);
  // Tools
  const sponge = new THREE.Group(); { const m = new THREE.Mesh(merge([new THREE.BoxGeometry(0.5, 0.8, 1.2)]), pbr(R, 'dirt', { color: '#ffd21f' })); m.material.map = null; m.material.color.set('#ffcf1a'); m.castShadow = true; sponge.add(m); scene.add(sponge); sponge.visible = false; }
  const hose = new THREE.Group(); hose.add(new THREE.Mesh(merge([new THREE.CylinderGeometry(0.12, 0.2, 0.9, 18).rotateZ(Math.PI / 2), new THREE.BoxGeometry(0.16, 0.7, 0.2).translate(0.35, -0.4, 0)]), pbr(R, 'steel', { color: '#ff6a4a' }))); hose.visible = false; scene.add(hose);
  let finger = null; const hit = V(1.3, 1.6, 0);
  const at = (p) => { if (onPlane(camera, p, V(1, 0, 0), V(1.3, 0, 0), hit)) { hit.y = Math.max(0.1, Math.min(3.6, hit.y)); hit.z = Math.max(-3.4, Math.min(3.4, hit.z)); } };
  function rub(k) {
    const cx = (hit.z + 3.2) / 6.4 * W, cy = hit.y / 3.8 * H, r = 10; for (let j = Math.max(0, cy - r | 0); j < Math.min(H, cy + r); j++) for (let i = Math.max(0, cx - r | 0); i < Math.min(W, cx + r); i++) { const q = 1 - Math.hypot(i - cx, j - cy) / r; if (q <= 0) continue; const o = (j * W + i) * 4, a = Math.min(1, q * 2) * k; if (st.stage === 'soap') { d[o] = Math.max(0, d[o] - a * 255); d[o + 1] = Math.min(255, d[o + 1] + a * 330); } else { d[o + 1] = Math.max(0, d[o + 1] - a * 255); d[o] = 0; } } G.mask.needsUpdate = true;
    let left = 0; for (const o of cells) if (st.stage === 'soap' ? d[o] > 60 : d[o + 1] > 60) left++; st.left = left / cells.length;
    if (st.left > 0.06) return; if (st.stage === 'soap') { for (let i = 0; i < W * H; i++) { d[i * 4] = 0; d[i * 4 + 1] = 235; } next('rinse', 'Bubbles! Now spray it with water!'); sfx('ding'); } else { d.fill(0); st.left = 0; next('clean', `Wow! So shiny! Great job, ${player}!`); sfx('yay'); tell('buzz'); fx.burst(60, V(1.4, 2.2, 0), [HUES.gold, HUES.white], { size: 0.09, speed: 9, glow: true, life: 1.4, gravity: 3, spread: 2 }); }
    G.mask.needsUpdate = true;
  }
  const next = (s, say) => { st.stage = s; st.T = 0; st.idle = 0; tell('say', say); if (s === 'clean') { document.getElementById('bar').className = ''; ui.big('SO SHINY!', 3000); setTimeout(done, 1700); } else ui.bar(0); };
  function done() {
    const nxt = level === null ? () => E.go(show, { look }) : level + 1 < LEVELS.length ? () => E.go(build, { level: level + 1, paints: E.saved(level + 1) }) : () => tell('puzzle', 0);
    ui.btn({ id: 'again', svg: 'again', color: '#8d6e63', side: 'left', size: 24, down: () => E.go(wash, { look, level }) }); ui.btn({ id: 'next', svg: 'next', color: '#43a047', side: 'right', size: 30, down: () => { if (!st.leaving) { st.leaving = true; nxt(); } } });
  }
  const touch = (p, m) => { st.idle = 0; finger = p; at(p); if (st.stage === 'soap') { rub(0.1 + m * 3); if (st.snd <= 0) { st.snd = 0.15; sfx(rnd() < 0.3 ? 'bubble' : 'scrub', 0.6); } } };

  function step(dt) {
    st.t += dt; st.T += dt; st.idle += dt; st.snd -= dt; const wide = camera.aspect < 2 ? 2 / camera.aspect : 1, swing = st.stage === 'clean' ? Math.min(1, st.T / 2.5) : 0, a = swing * 0.62; camera.position.set(Math.cos(a) * 10.6 * wide, 2.9 + swing * 0.5, -Math.sin(a) * 10.6 * wide - 0.4); camera.lookAt(0, 1.72, 0);
    if (st.stage === 'in') { const z = st.z; st.z *= 1 - ease(2.6, dt); st.v = (z - st.z) / dt; if (st.z < 0.06) { st.z = 0; st.v = 0; next('soap', 'So much mud! Scrub scrub scrub!'); } }
    if (finger && st.stage === 'rinse') { rub(dt * 5); if (st.snd <= 0) { st.snd = 0.34; sfx('spray', 0.5); } for (let i = 0; i < 9; i++) { const k = rnd(); fx.puffs.emit(4.2 + (hit.x - 4.2) * k, 1.2 + (hit.y - 1.2) * k + 0.25 * Math.sin(k * 3.1), 1.2 + (hit.z - 1.2) * k, -9, range(-0.3, 0.3), 0, HUES.water, 0.075, 0.16, 0, true, fx.t); } fx.burst(5, hit, HUES.water, { size: 0.07, speed: 5, glow: true, life: 0.5, gravity: 10, drift: [2, 0, 0], spread: 0.25 }); }
    if (finger && st.stage === 'soap' && rnd() < 0.5) fx.burst(1, hit, HUES.foam, { size: 0.09, speed: 1.6, life: 1.6, gravity: -0.5, drift: [0.8, 1, 0], spread: 0.4 });
    st.wet += ((st.stage === 'rinse' || st.stage === 'clean' ? 1 : 0) - st.wet) * ease(1.5, dt); G.u.gWet.value = st.wet; if (st.stage === 'rinse' && rnd() < 0.6) { const p = pts[Math.floor(rnd() * pts.length)]; fx.puffs.emit(p.x, p.y, p.z, 0, -1, 0, HUES.water, 0.05, 0.7, 9, true, fx.t); }
    sponge.visible = !!finger && st.stage === 'soap'; hose.visible = st.stage === 'rinse'; if (finger) { sponge.position.lerp(V(1.75, hit.y, hit.z), ease(30, dt)); sponge.rotation.x = Math.sin(st.t * 14) * 0.2; } hose.position.set(4.6, 1.15, 1.25); hose.lookAt(hit); hose.rotateY(Math.PI / 2);
    for (let i = 0; i < foam.count; i++) { const p = pts[i], o = ((Math.min(H - 1, p.y / 3.8 * H | 0)) * W + Math.max(0, Math.min(W - 1, (p.z + 3.2) / 6.4 * W | 0))) * 4, f = d[o + 1] / 255, s = size[i] * Math.max(0.0001, f * 1.25 - 0.2) * (1 + 0.08 * Math.sin(st.t * 5 + i)); foam.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(p.x + 0.03, p.y, p.z + st.z)); } foam.instanceMatrix.needsUpdate = true;
    for (const b of brushes) b.rotation.y += dt * (st.stage === 'in' ? 9 : 1.5); if (st.stage === 'clean' && rnd() < 0.3) fx.burst(1, V(1.3, range(0.6, 3.2), range(-2.6, 2.6)), HUES.white, { size: 0.16, speed: 0.4, glow: true, life: 0.7, gravity: 0, spread: 0.1 });
    pose(truck, st, dt); fx.step(dt, camera); if (st.stage === 'soap' || st.stage === 'rinse') ui.bar(1 - st.left); let h = null; if (st.idle > 2.2 && (st.stage === 'soap' || st.stage === 'rinse')) { const o = cells.find((k) => (st.stage === 'soap' ? d[k] : d[k + 1]) > 60); if (o !== undefined) { const i = o / 4; h = V(1.3, (Math.floor(i / W) + 0.5) / H * 3.8, ((i % W) + 0.5) / W * 6.4 - 3.2 + Math.sin(st.t * 6) * 0.5).project(camera); } } ui.hand(h);
  }
  sfx('rev', 0.6);
  return { scene, camera, step, st, down: (p) => touch(p, 0.05), move: (p, m) => touch(p, m), up: () => { finger = null; }, dispose() { truck.dispose(); sky.dispose(); }, T: { touch, d } };
}
