import * as THREE from 'three';
import { SUN, SUN_COLOR, ease, range, glow } from './util.js';
import { makeTruck, LEVELS, COLORS, mergeStatic } from './truck.js';
import { makeField } from './studio.js';
import { pbr } from './pbr.js';
import { merge } from './props.js';
import { V, clamp, lights, wetFloor, Fx, HUES, pose, jolt, onPlane, hits } from './kit.js';
import { skinThumbs } from './thumbs.js';
import { smash } from './smash.js';

/** The workshop: a garage with tool chests, tyres and warm lamps. */
export function workshop(scene, E, { wall = true } = {}) {
  const R = E.renderer, g = new THREE.Group(), add = (geo, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const floor = add(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), pbr(R, 'concrete', { repeat: 14 }), 0, 0, 0); floor.castShadow = false;
  if (wall) {
    const w = add(new THREE.PlaneGeometry(60, 12), pbr(R, 'concrete', { repeat: 6, color: '#8f97a6' }), -8.5, 6, 0, Math.PI / 2); w.castShadow = false;
    const red = pbr(R, 'steel', { color: '#ff5340' }), steel = pbr(R, 'steel'), rub = pbr(R, 'rubber'), wood = pbr(R, 'wood'), box = (a, b, c) => merge([new THREE.BoxGeometry(a, b, c)]);
    for (const [z, h] of [[-9, 2.6], [-5.8, 3.4], [8.2, 2.9]]) { add(box(1.2, h, 2.6), red, -7.6, h / 2, z); for (let i = 0; i < h * 2.4 - 1; i++) { add(box(0.06, 0.05, 2.0), steel, -6.95, 0.35 + i * 0.42, z); } }
    const tyre = merge([new THREE.TorusGeometry(0.72, 0.34, 12, 28).rotateX(Math.PI / 2)]); for (const [z, n] of [[4.9, 4], [6.6, 2], [-12, 5]]) for (let i = 0; i < n; i++) add(tyre, rub, -7.3 + range(-0.1, 0.1), 0.34 + i * 0.62, z);
    add(box(0.9, 0.12, 6), wood, -8, 5.2, 1); for (let i = 0; i < 9; i++) add(merge([new THREE.CylinderGeometry(0.22, 0.22, 0.6, 16)]), pbr(R, 'steel', { color: COLORS[i] }), -7.9, 5.56, -1.4 + i * 0.6);
    for (let i = 0; i < 7; i++) { const t = add(box(0.06, 0.9 - (i % 3) * 0.2, 0.13), steel, -8.4, 3.8, -1.6 + i * 0.7); add(merge([new THREE.TorusGeometry(0.13, 0.05, 8, 14, 4.6).rotateY(Math.PI / 2)]), steel, -8.4, 3.8 + 0.5 - (i % 3) * 0.1, t.position.z); }
    for (const z of [-7, 0.5, 8]) add(new THREE.BoxGeometry(0.12, 0.16, 5), glow('#ffe3b8', 2.2), -8.3, 7.4, z).castShadow = false;
  }
  mergeStatic(g); scene.add(g); return g;
}

const ORDER = ['build', 'bolt', 'paint'];

/** Build it, bolt it, paint it. */
export async function build(E, { level = 0, paints = {} }) {
  const { renderer, tier, breathe, tell, sfx, player, ui, post } = E, L = LEVELS[level];
  SUN.set(0.55, 0.78, -0.32).normalize(); SUN_COLOR.setRGB(1, 0.95, 0.86);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 2, 0.3, 200); camera.layers.enable(1);
  const sky = makeField(renderer, 'studio', 128); scene.environment = sky.env; scene.background = new THREE.Color('#1a1e28'); scene.environmentIntensity = 0.8;
  await breathe();
  const Li = lights(scene, E, { color: '#fff1dc', power: 2.6, sky: '#dfe8ff', ground: '#6b5a48', fill: 0.55, size: 11, far: 60 }); Li.follow(0, 0, 0);
  workshop(scene, E); wetFloor(scene, E, 60, 60, { amount: 0.42 });
  await breathe();
  post.mood({ fog: [0.0022, 0.02, 0.6, 0], amb: [0.1, 0.11, 0.13], expo: 1.0, vig: 0.6, bloom: 0.14 });
  const truck = makeTruck(renderer, { color: L.color, accent: L.accent, skin: L.skin, parts: L.parts.includes('chassis') ? L.parts : ['chassis', ...L.parts], paints }, tier);
  const at = V(0, 0, 1.75); truck.root.position.copy(at); scene.add(truck.root); post.track(truck.root);
  const fx = new Fx(scene, E, 900), st = { t: 0, stage: 'build', stageT: 0, idle: 0, x: 0, y: 0, z: at.z, v: 0, alive: -1, yaw: 0, spin: 0, left: 0, leaving: false };

  // Pieces wait in a floating tray on the right; see-through ghosts show where they go.
  const holo = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, hot: { value: 0 } }, vertexShader: 'varying vec3 n,v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 n,v; uniform float t,hot; void main(){ float f=pow(1.-abs(dot(normalize(n),v)),1.6); gl_FragColor=vec4(mix(vec3(.10,.42,.85),vec3(.35,1.,.45),hot)*(f*.9+.13)*(.65+.35*sin(t*5.)),1.); }' });
  const pieces = L.parts.map((id) => {
    const g = truck.parts[id], ghost = new THREE.Group(); ghost.position.copy(g.userData.home).add(at);
    g.traverse((o) => { if (!o.isMesh || o.material === truck.flameMat) return; const m = new THREE.Mesh(o.geometry, holo); let p = o; const mx = new THREE.Matrix4(); o.updateMatrix(); mx.copy(o.matrix); while ((p = p.parent) && p !== g) { p.updateMatrix(); mx.premultiply(p.matrix); } m.applyMatrix4(mx); ghost.add(m); });
    scene.add(ghost); const b = new THREE.Box3().setFromObject(ghost), s = b.getSize(V());
    return { id, g, ghost, size: s, placed: false, squash: 0, scale: 0.4 };
  });
  const order = [...pieces].sort(() => Math.random() - 0.5), view = V(), mid = V(0, 1.9, at.z);
  let tray = [];
  const place = () => { // work out the tray grid for this screen shape
    camera.updateMatrixWorld(); camera.getWorldDirection(view); const n = order.length, cols = n > 3 ? 2 : 1, rows = Math.ceil(n / cols), hy = Math.tan(camera.fov * Math.PI / 360), d = mid.clone().sub(camera.position).dot(view), ch = 2 * hy * d * 1.56 / 2 / rows, cw = 2 * hy * d * camera.aspect * 0.62 / 2 / cols;
    tray = order.map((p, i) => { const c = i % cols, r = Math.floor(i / cols); p.trayScale = Math.min(0.8, cw * 0.86 / Math.max(p.size.z, p.size.x * 0.6, 0.4), ch * 0.86 / Math.max(p.size.y, 0.4)); return onPlane(camera, new THREE.Vector2(0.36 + 0.62 * (c + 0.5) / cols, 0.72 - 1.56 * (r + 0.5) / rows), view, mid) || V(); });
  };
  let drag = null; const grab = V();

  const steps = () => ui.steps(ORDER.indexOf(st.stage));
  const same = (a, b) => a === b || (a.startsWith('wheel') && b.startsWith('wheel'));
  function drop(p) {
    let best = null, bd = 9; const q = p.g.getWorldPosition(V()).project(camera);
    for (const s of pieces) if (!s.taken && same(p.id, s.id)) { const h = s.ghost.position.clone().project(camera), d = Math.hypot((h.x - q.x) * camera.aspect, h.y - q.y); if (d < bd) { bd = d; best = s; } }
    if (best && bd < 0.62) {
      best.taken = true; best.ghost.visible = false; p.placed = true; p.slot = best; p.squash = 1; jolt(st, -1.6); if (best.id !== p.id) p.g.userData.id = best.id;
      sfx('clunk'); tell('buzz'); fx.burst(26, best.ghost.position, [HUES.gold, HUES.fire], { size: 0.07, speed: 7, glow: true, life: 0.7, gravity: 9 });
      if (pieces.every((x) => x.placed)) { setTimeout(() => sfx('yay'), 250); setTimeout(() => tell('cheer'), 1000); setTimeout(() => go('bolt'), 2400); }
    } else sfx('boing', 0.5);
  }

  // Shiny bolts to twist
  const chrome = new THREE.MeshPhysicalMaterial({ color: '#eef1f5', metalness: 1, roughness: 0.14 }), bolts = [], ringM = glow('#ffd83a', 1.6), greenM = glow('#3dff7a', 1.4);
  const wrench = new THREE.Group(); { const m = pbr(renderer, 'steel', { color: '#ff4a38' }); wrench.add(new THREE.Mesh(merge([new THREE.TorusGeometry(0.3, 0.09, 8, 24, 5).rotateZ(0.65), new THREE.BoxGeometry(0.2, 1.5, 0.12).translate(0, -1.05, 0), new THREE.TorusGeometry(0.17, 0.07, 8, 18).translate(0, -1.9, 0)]), m)); wrench.rotation.order = 'YXZ'; wrench.rotation.y = Math.PI / 2; wrench.visible = false; scene.add(wrench); }
  let turning = null;
  function makeBolts() {
    const hex = merge([new THREE.CylinderGeometry(0.27, 0.27, 0.22, 6), new THREE.CylinderGeometry(0.34, 0.34, 0.06, 24).translate(0, -0.12, 0), new THREE.CylinderGeometry(0.12, 0.12, 0.7, 14).translate(0, -0.4, 0)]);
    for (const [x, y, z] of [[1.98, 1, 1.52], [1.98, 1, -1.52], [1.3, 2.08, 2.25], [1.3, 2.1, -0.55]]) {
      const g = new THREE.Group(); g.rotation.z = -Math.PI / 2; const m = new THREE.Mesh(hex, chrome), r = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 36).rotateX(Math.PI / 2), ringM); m.castShadow = true; g.add(m, r); g.position.set(x, y, z + at.z); scene.add(g); bolts.push({ g, m, r, x, p: 0, shown: 0 });
    }
  }
  const boltAt = (p) => { let b = null, bd = 0.42; for (const k of bolts) { if (k.p >= 1) continue; const q = k.g.position.clone().project(camera), d = Math.hypot((q.x - p.x) * camera.aspect, q.y - p.y); if (d < bd) { bd = d; b = k; } } return b; };
  const angle = (b, p) => { const q = b.g.position.clone().project(camera); return Math.atan2(p.y - q.y, (p.x - q.x) * camera.aspect); };
  function twist(b, k) {
    if (b.p >= 1 || st.stage !== 'bolt') return; const a = Math.floor(b.p * 4); b.p = Math.min(1, b.p + k);
    if (b.p >= 1) { sfx('ding'); tell('buzz'); b.r.material = greenM; fx.burst(22, b.g.position, HUES.gold, { size: 0.06, speed: 6, glow: true, life: 0.6 }); if (turning === b) turning = null; if (bolts.every((x) => x.p >= 1)) { st.alive = 0; setTimeout(() => sfx('rev'), 300); ui.big('VROOM!', 1500); } } else if (Math.floor(b.p * 4) > a) sfx('ratchet');
  }

  // Paint
  const brush = { color: L.color === COLORS[0] ? COLORS[5] : COLORS[0] }, saved = { ...paints };
  const save = () => tell('paint', level, JSON.stringify(saved));
  function paint(id, color, skin) { truck.setPaint(id, color, skin); saved[id] = [color, skin]; }
  function brushTap(p) {
    const h = hits(camera, p, [truck.root]).find((x) => { let o = x.object; while (o && !(o.userData && o.userData.id)) o = o.parent; x.id = o && o.userData.id; return x.id && x.object.material !== truck.flameMat; }); if (!h) return;
    const id = { exhaust: 'body', lights: 'cab', rollbar: 'body', flames: 'body', chassis: 'wheelFront' }[h.id] || h.id, real = truck.parts[id] ? id : 'bodyFull'; sfx('splat'); tell('buzz'); jolt(st, 0.8);
    const old = saved[real] || saved.body || [L.color, L.skin]; paint(real, brush.color, real.startsWith('wheel') ? 0 : old[1]); if (real.startsWith('wheel')) for (const w of ['wheelBack', 'wheelFront']) paint(w, brush.color, 0);
    const c = new THREE.Color(brush.color); fx.burst(30, h.point, c, { size: 0.12, speed: 5, life: 0.7, gravity: 12 }); save();
  }
  function wrapAll(skin) { sfx('splat'); sfx('whoosh', 0.6); st.spin = 1; const base = brush.color; for (const id of ['body', 'cab', 'bodyFull', 'spoiler']) if (truck.parts[id]) paint(id, base, skin); fx.burst(50, V(1.4, 2, at.z), new THREE.Color(base), { size: 0.12, speed: 7, life: 0.8, gravity: 9, spread: 1.6 }); save(); }
  function paintPanel() {
    ui.panel(`<div class="grid c5">${COLORS.map((c, i) => `<b class="blob" data-c="${i}" style="background:${c}"></b>`).join('')}</div><div class="grid c4 skins">${skinThumbs(E).map((s, i) => `<b class="skin" data-s="${i}" style="background-image:url(${s})"></b>`).join('')}</div>`, (d, el) => {
      if (d.c !== undefined) { brush.color = COLORS[d.c]; sfx('tap'); ui.mark('.blob', el); } else if (d.s !== undefined) { wrapAll(+d.s); ui.mark('.skin', el); } st.idle = 0;
    });
    ui.mark('.blob', document.querySelectorAll('.blob')[COLORS.indexOf(brush.color)]);
    ui.btn({ id: 'go', text: 'GO!', color: '#43a047', side: 'panel', size: 21, down: leave });
  }
  function leave() { if (st.leaving) return; st.leaving = true; st.spin = 0; save(); sfx('rev'); E.snap(`level_${level}`, () => { truck.root.rotation.y = 0; truck.sync(); }, hero); E.go(smash, { level, paints: saved }); }
  const hero = { pos: V(7.4, 2.7, -4.6), look: V(0, 1.75, at.z), fov: 34 };

  function go(stage) {
    if (st.leaving) return; st.stage = stage; st.stageT = 0; st.idle = 0; steps();
    if (stage === 'bolt') { makeBolts(); ui.big('Tighten the bolts!', 2200); tell('say', 'Tighten the bolts!'); }
    if (stage === 'paint') { for (const b of bolts) b.g.visible = false; paintPanel(); ui.big('Paint it!', 2000); tell('say', 'Now paint it!'); }
  }
  const views = { build: [V(12.6, 3.7, -1.6), V(0, 1.95, -0.75)], bolt: [V(10.4, 2.6, 0.4), V(0, 1.6, 1.75)], paint: [V(10.6, 3.5, -4.6), V(0, 1.75, 0.35)] }, cam = { p: views.build[0].clone().add(V(4, 1, -3)), l: views.build[1].clone() };
  let ready = false, lastA = 0, tap = null;
  const onDown = (p) => {
    st.idle = 0; tap = { x: p.x, y: p.y, moved: 0 };
    if (st.stage === 'build') { let b = null, bd = 0.3; for (const k of order) { if (k.placed) continue; const q = k.g.getWorldPosition(V()).project(camera), d = Math.hypot((q.x - p.x) * camera.aspect * 0.7, q.y - p.y); if (d < bd) { bd = d; b = k; } } if (b) { drag = b; onPlane(camera, p, view, mid, grab); sfx('pop'); } } else if (st.stage === 'bolt') { turning = boltAt(p); if (turning) { lastA = angle(turning, p); } }
  };
  const onMove = (p) => {
    st.idle = 0; if (!tap) return; const d = Math.hypot(p.x - tap.x, p.y - tap.y), dx = p.x - (tap.lx ?? tap.x); tap.moved = Math.max(tap.moved, d); tap.lx = p.x;
    if (drag) onPlane(camera, p, view, mid, grab); if (turning) { const a = angle(turning, p); let k = a - lastA; while (k > Math.PI) k -= 2 * Math.PI; while (k < -Math.PI) k += 2 * Math.PI; lastA = a; twist(turning, Math.abs(k) / 6.283 * 0.9 + Math.abs(dx) * 0.3); }
    if (st.stage === 'paint' && tap.moved > 0.06) st.yaw += dx * 2.4;
  };
  const onUp = (p) => { if (drag) { const d = drag; drag = null; drop(d); } else if (tap && tap.moved < 0.06) { if (st.stage === 'bolt') { const b = boltAt(tap); if (b) twist(b, 0.34); } else if (st.stage === 'paint') brushTap(tap); } turning = null; tap = null; };

  const kq = V();
  function step(dt) {
    st.t += dt; st.stageT += dt; st.idle += dt; holo.uniforms.t.value = st.t; holo.uniforms.hot.value = drag ? 1 : 0;
    const [vp, vl] = views[st.stage], wide = camera.aspect < 2 ? 2 / camera.aspect : 1; cam.p.lerp(kq.copy(vp).sub(vl).multiplyScalar(wide).add(vl), ease(2.4, dt)); cam.l.lerp(vl, ease(2.4, dt)); camera.position.copy(cam.p); camera.position.y += Math.sin(st.t * 0.5) * 0.06; camera.lookAt(cam.l);
    if (st.stage === 'build' && (!ready || st.t < 3)) { const s = camera.position.clone(); camera.position.copy(vp).sub(vl).multiplyScalar(wide).add(vl); camera.lookAt(vl); place(); camera.position.copy(s); camera.lookAt(cam.l); camera.updateMatrixWorld(); camera.getWorldDirection(view); if (!ready) order.forEach((p, i) => p.g.position.copy(tray[i]).sub(at)); ready = true; }
    order.forEach((p, i) => {
      if (p.placed && p.squash <= 0 && st.stage !== 'build') return;
      const goal = p.placed ? p.slot.g.userData.home : drag === p ? kq.copy(grab).sub(at) : kq.copy(tray[i]).sub(at).add(V(0, Math.sin(st.t * 1.6 + i * 1.7) * 0.05, 0)); if (drag === p) goal.y += 0.35;
      p.g.position.lerp(goal, ease(p.placed ? 26 : drag === p ? 30 : 9, dt)); const s = p.placed || drag === p ? 1 : p.trayScale; p.scale += (s - p.scale) * ease(11, dt); if (p.squash > 0) p.squash = Math.max(0, p.squash - dt * 2.4); const w = 0.14 * Math.sin(p.squash * 9.4) * p.squash;
      p.g.scale.set(p.scale * (1 - w), p.scale * (1 + w), p.scale * (1 - w)); const spin = p.placed || drag === p ? 0 : Math.sin(st.t * 0.7 + i) * 0.35; p.g.rotation.y += (spin - p.g.rotation.y) * ease(8, dt); if (p.placed && p.squash <= 0) { p.g.position.copy(p.slot.g.userData.home); p.g.scale.setScalar(1); p.g.rotation.y = 0; }
    });
    for (const b of bolts) { b.shown += (b.p - b.shown) * ease(14, dt); b.g.position.x = b.x + (1 - b.shown) * 0.42; b.m.rotation.y = b.shown * 16; b.r.scale.setScalar(b.p >= 1 ? 0.8 : 1 + 0.12 * Math.sin(st.t * 6)); }
    wrench.visible = !!turning && st.stage === 'bolt'; if (turning) { wrench.position.copy(turning.g.position); wrench.position.x += 0.14; wrench.rotation.z = turning.shown * 16; }
    if (st.alive >= 0) { st.alive += dt; if (st.alive > 0.3 && st.alive < 2.2) { jolt(st, Math.sin(st.alive * 30) * 1.2); for (const s of [-0.86, 0.86]) if (Math.random() < 0.6) fx.puffs.emit(s, truck.parts.exhaust ? 4 : 1.4, at.z + (truck.parts.exhaust ? 0.4 : 3), range(-0.4, 0.4), range(1, 2.4), range(0, 1.4), HUES.smoke, 0.35, 1.4, -0.6, false, fx.t); } if (st.alive > 2.7) { st.alive = -1; go('paint'); } }
    if (st.spin > 0) { st.yaw += dt * 5.2 * st.spin; st.spin = Math.max(0, st.spin - dt * 0.75); }
    if (st.stage === 'paint') st.yaw += dt * 0.12 * (tap ? 0 : 1);
    st.left = st.alive > 0.3 ? 1 : 0; pose(truck, st, dt); fx.step(dt, camera);
    let hand = null; if (st.idle > 3 && !st.leaving) { const f = (st.idle * 0.45) % 1; if (st.stage === 'build') { const i = order.findIndex((p) => !p.placed); if (i >= 0) { const s = pieces.find((k) => !k.taken && same(k.id, order[i].id)); hand = tray[i].clone().lerp(s.ghost.position, Math.min(1, f * 1.4)).project(camera); } } else if (st.stage === 'bolt') { const b = bolts.find((k) => k.p < 1); if (b) hand = b.g.position.clone().project(camera); } else hand = st.idle > 9 ? 'go' : V(0.9, 1.9, at.z).project(camera); } ui.hand(hand);
  }
  steps(); ui.big(L.name, 2300); tell('say', `${L.name}! Build your truck!`);
  return { scene, camera, step, st, down: onDown, move: onMove, up: onUp, dispose() { truck.dispose(); sky.dispose(); }, resize() { if (st.stage === 'build') ready = false; },
    T: { pieces, bolts, twist, go, wrapAll, brushTap, leave, snapAll() { for (const p of pieces) if (!p.placed) { const s = pieces.find((k) => !k.taken && same(k.id, p.id)); s.taken = true; s.ghost.visible = false; p.placed = true; p.slot = s; p.squash = 0.2; } }, boltAll() { for (const b of bolts) twist(b, 1); } } };
}
