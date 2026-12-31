import * as THREE from 'three';
import { SUN, SUN_COLOR, ease, glow } from './util.js';
import { makeTruck, COLORS } from './truck.js';
import { makeField } from './studio.js';
import { pbr } from './pbr.js';
import { V, lights, wetFloor, Fx, HUES, pose, jolt } from './kit.js';
import { workshop } from './build3.js';
import { skinThumbs } from './thumbs.js';
import { show } from './show.js';

const FACES = ['🚫', '🦈', '👀', '👁️'], TOPS = ['🚫', '🔺', '🦖', '👑', '🚀'], WHEELS = ['⚙️', '🍩', '🍉', '🍕'];

/** What the 3D truck needs, from a saved truck [color, skin, face, top, wheels, first, last, custom]. */
export const lookOf = (d, names) => ({ color: COLORS[d[0]] || COLORS[6], accent: ['#ffeb3b', '#fdc60a'].includes(COLORS[d[0]]) ? '#1e88e5' : '#ffc107', skin: d[1], face: d[2], top: d[3], wheels: d[4], name: d[7] || `${names[0][d[5]]} ${names[1][d[6]]}` });

/** Make your own monster truck. */
export async function garage(E, { crew, slot = 0, names }) {
  const { renderer: R, tier, breathe, tell, sfx, ui, post } = E; SUN.set(0.5, 0.8, -0.35).normalize(); SUN_COLOR.setRGB(1, 0.95, 0.88);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 2, 0.3, 200); camera.layers.enable(1);
  const sky = makeField(R, 'studio', 128); scene.environment = sky.env; scene.environmentIntensity = 0.85; scene.background = new THREE.Color('#161a24'); const Li = lights(scene, E, { color: '#fff2e0', power: 2.7, fill: 0.5, size: 11, far: 60 }); Li.follow(0, 0, 0);
  post.mood({ fog: [0.0022, 0.02, 0.6, 0], amb: [0.1, 0.11, 0.13], expo: 1.0, vig: 0.65, bloom: 0.15 }); workshop(scene, E); wetFloor(scene, E, 60, 60, { amount: 0.6 }); await breathe();
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.5, 0.22, 72), [pbr(R, 'dark'), pbr(R, 'plate', { repeat: 3 }), pbr(R, 'dark')]); deck.position.y = 0.11; deck.receiveShadow = deck.castShadow = true; const ring = new THREE.Mesh(new THREE.TorusGeometry(4.42, 0.05, 8, 90).rotateX(Math.PI / 2), glow('#38d6ff', 2.2)); ring.position.y = 0.2; scene.add(deck, ring);
  const fx = new Fx(scene, E, 700), st = { t: 0, x: 0, y: 0.22, z: 0, v: 0, yaw: -0.6, spin: 0, vy: 0, air: false, power: 0.2, hold: 0, tab: 0, busy: false }; let truck = null, builds = 0;
  const cur = () => crew[slot], look = () => lookOf(cur(), names), save = () => tell('truck', slot, JSON.stringify(cur())), sayName = () => tell('say', look().name + '!');
  function rebuild(whole = true) { const d = cur(), l = look(); if (truck && !whole) for (const id of ['body', 'cab', 'top']) truck.setPaint(id, l.color, l.skin); else { if (truck) { scene.remove(truck.root); E.trash(truck.root); truck.dispose(); } truck = makeTruck(R, l, tier); scene.add(truck.root); post.track(truck.root); builds++; } post.first = true; void d; }
  function changed(snd, whole) { rebuild(whole); hop(); sfx(snd); tell('buzz'); save(); const c = new THREE.Color(look().color); fx.burst(34, V(0, 2, 0), c, { size: 0.12, speed: 8, life: 0.8, gravity: 9, spread: 1.6 }); slots(); }
  const hop = () => { if (!st.air) { st.air = true; st.vy = 4.6; } st.spin = 1; };
  const slots = () => { ui.slots(crew.map((d) => lookOf(d, names).color), slot, (i) => { slot = i; tell('slot', i); rebuild(); hop(); sfx('honk', 0.7); sayName(); render(); }); };
  function render() {
    const d = cur(), thumbs = skinThumbs(E), body = st.tab === 0 ? COLORS.map((c, i) => `<b class="blob ${d[0] === i ? 'on' : ''}" data-v="${i}" style="background:${c}"></b>`) : st.tab === 1 ? thumbs.map((s, i) => `<b class="skin ${d[1] === i ? 'on' : ''}" data-v="${i}" style="background-image:url(${s})"></b>`) : [FACES, TOPS, WHEELS][st.tab - 2].map((s, i) => `<b class="pic ${d[st.tab] === i ? 'on' : ''}" data-v="${i}">${s}</b>`);
    ui.panel(`<div class="tabs">${['🎨', '✨', '👀', '👑', '🍩'].map((s, i) => `<b class="${i === st.tab ? 'on' : ''}" data-tab="${i}">${s}</b>`).join('')}</div><div class="grid ${st.tab < 2 ? 'c4' : 'c3'} big">${body.join('')}</div>`, (q) => {
      if (q.tab !== undefined) { st.tab = +q.tab; sfx('tap'); render(); return; } cur()[st.tab] = +q.v; changed(st.tab < 2 ? 'splat' : 'clunk', st.tab > 1); render(); }, 'garage');
    ui.btn({ id: 'dice', text: '🎲', color: '#ffa726', side: 'panelL', size: 19, down: () => { const r = (n) => Math.floor(Math.random() * n); Object.assign(cur(), [r(COLORS.length), r(14), 1 + r(3), 1 + r(4), r(4)]); changed('mega', true); render(); } }); ui.btn({ id: 'go', text: 'GO!', color: '#43a047', side: 'panel', size: 21, down: () => { if (st.busy) return; st.busy = true; leave(); E.go(show, { look: look() }); } });
    ui.name(d[7] ? [d[7]] : [names[0][d[5]], names[1][d[6]]], (i) => { if (!d[7]) { d[5 + i] = (d[5 + i] + 1) % names[i].length; sfx('bubble'); save(); render(); } sayName(); }, () => tell('name', slot, d[7] || ''));
  }
  const leave = () => { save(); E.snap(`truck_${slot}`, () => { st.yaw = 0; st.y = 0.22; pose(truck, st, 0.001); }, { pos: V(6.9, 2.8, -6.6), look: V(0, 1.85, 0), fov: 34 }); };
  let tap = null; const down = (p) => { tap = { x: p.x, m: 0 }; }, move = (p) => { if (!tap) return; const dx = p.x - tap.x; tap.x = p.x; tap.m += Math.abs(dx); st.yaw += dx * 2.6; st.hold = 1.5; }, up = () => { if (tap && tap.m < 0.05) { hop(); sfx('honk'); } tap = null; };
  function step(dt) {
    st.t += dt; st.hold -= dt; if (!tap && st.hold < 0) st.yaw += dt * 0.35; if (st.spin > 0) { st.yaw += dt * 6 * st.spin; st.spin = Math.max(0, st.spin - dt * 1.1); } if (st.air) { st.vy -= 16 * dt; st.y += st.vy * dt; if (st.y < 0.22) { st.y = 0.22; st.air = false; jolt(st, -1.6); fx.burst(10, V(0, 0.4, 0), HUES.dust, { size: 0.4, speed: 5, gravity: 0.4, spread: 1.8 }); } }
    deck.rotation.y = st.yaw; const wide = camera.aspect < 2 ? 2 / camera.aspect : 1; camera.position.set(11.4 * wide, 3.5 + Math.sin(st.t * 0.5) * 0.08, -4.6); camera.lookAt(0, 1.95, -2.05); pose(truck, st, dt); fx.step(dt, camera);
  }
  rebuild(); slots(); render(); tell('say', 'Make your own monster truck!');
  E.setName = (text) => { cur()[7] = text; save(); sfx('ding'); render(); sayName(); };
  return { scene, camera, step, st, down, move, up, leave, dispose() { truck.dispose(); sky.dispose(); E.setName = null; }, T: { crew, render, look, get builds() { return builds; } } };
}
