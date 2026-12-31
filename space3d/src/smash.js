import * as THREE from 'three';
import { SUN, SUN_COLOR, NUM, ease, range, rnd, smooth, noise3, glow } from './util.js';
import { makeTruck, LEVELS } from './truck.js';
import { makeField } from './studio.js';
import { pbr, boxUV } from './pbr.js';
import { makeJunk, makeCrowd, makeTrees, merge, confetti } from './props.js';
import { V, clamp, lights, Fx, HUES, pose, jolt } from './kit.js';
import { wash } from './wash.js';

const END = -560, RAMPS = [[-1, -120], [4, -245], [-4, -330], [0, -455]], RW = 7, RL = 9, RH = 2.3;
const roll = (x, z) => (noise3(x * 0.018 + 4, 1, z * 0.018) - 0.35) * 26 + (noise3(x * 0.06, 3, z * 0.06) - 0.5) * 3;
/** Flat track, dirt banks at the sides, rolling hills beyond. */
const land = (x, z) => { const a = Math.abs(x); return smooth(11, 13.5, a) * 0.9 - smooth(14, 17, a) * 0.5 + smooth(18, 75, a) * Math.max(-1, roll(x, z)) + (a < 11 ? (noise3(x * 0.4, 7, z * 0.4) - 0.5) * 0.12 : 0); };
const rampAt = (x, z) => { for (const [rx, rz] of RAMPS) if (Math.abs(x - rx) < RW / 2 + 0.6 && z < rz && z > rz - RL) return (rz - z) / RL * RH; return 0; };

/** A flag with black and white squares. */
function checker(w, h) { const c = document.createElement('canvas'); c.width = w * 32; c.height = h * 32; const g = c.getContext('2d'); for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { g.fillStyle = (i + j) % 2 ? '#101010' : '#f5f5f5'; g.fillRect(i * 32, j * 32, 32, 32); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function sign(text, bg, fg = '#fff') { const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 128); g.font = '700 92px F, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg; g.fillText(text, 512, 70); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

/** Drive the finished truck: mud, ramps, junk cars, and a big BOOM. */
export async function smash(E, { level = 0, paints = {} }) {
  const { renderer: R, tier, breathe, tell, sfx, player, ui, post } = E, L = LEVELS[level];
  SUN.set(0.62, 0.5, -0.45).normalize(); SUN_COLOR.setRGB(1, 0.86, 0.66);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 2, 0.3, 1500); camera.layers.enable(1);
  const sky = makeField(R, 'day', [768, 640, 512, 256][tier]); scene.background = sky.background; scene.environment = sky.env; scene.environmentIntensity = 0.62;
  await breathe();
  const Li = lights(scene, E, { color: '#ffe7c4', power: 4.2, sky: '#a9c8ff', ground: '#7a5a3c', fill: 0.35, size: 27 });
  post.mood({ fog: [0.0016, 0.045, 0.7, 0.5], amb: [0.17, 0.21, 0.29], expo: 0.98, vig: 0.55, bloom: 0.12 });

  // Ground
  const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
  const strip = (x0, x1, nx, m, uv, lift = 0) => { const g = new THREE.PlaneGeometry(1, 1, nx, 340), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = x0 + (p.getX(i) + 0.5) * (x1 - x0), z = 330 - (p.getY(i) + 0.5) * 1130; p.setXYZ(i, x, land(x, z) + lift, z); u.setXY(i, x * uv, z * uv); } g.computeVertexNormals(); const o = mesh(g, m); o.castShadow = false; if (p.count && g.attributes.normal.getY(0) < 0) { g.index.array.reverse(); g.computeVertexNormals(); } return o; };
  const dirt = pbr(R, 'dirt', { envMapIntensity: 0.6 }), grass = pbr(R, 'grass', { envMapIntensity: 0.5 });
  strip(-17, 17, 40, dirt, 1 / 9); strip(-240, -16, 46, grass, 1 / 5); strip(16, 240, 46, grass, 1 / 5);
  await breathe();

  // Muddy, shiny puddles
  const mudM = pbr(R, 'mud', { transparent: true, physical: true, envMapIntensity: 1.5, polygonOffset: true, polygonOffsetFactor: -2 }), puds = [[2, -55, 5, 8], [-4, -88, 4, 7], [5, -175, 5, 9], [-3, -215, 6, 9], [0, -290, 7, 8], [3, -385, 5, 10], [-5, -415, 5, 8], [0, -505, 7, 9]];
  mudM.alphaMap = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128); for (let i = 0; i < 128 * 128; i++) { const x = (i % 128) / 64 - 1, y = Math.floor(i / 128) / 64 - 1, d = Math.hypot(x, y) + (noise3(x * 3, y * 3, 5) - 0.5) * 0.5, v = 255 * (1 - smooth(0.72, 0.8, d)); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); return new THREE.CanvasTexture(c); })();
  for (const [x, z, w, l] of puds) { const o = mesh(new THREE.PlaneGeometry(w * 2, l * 2, 8, 10).rotateX(-Math.PI / 2), mudM, x, 0.09, z); o.castShadow = false; }
  

  // Ramps, tyre walls, trees, stands, arches
  const wood = pbr(R, 'wood'), plate = pbr(R, 'plate'), steel = pbr(R, 'steel'), rubber = pbr(R, 'rubber');
  for (const [x, z] of RAMPS) {
    const a = Math.atan2(RH, RL), len = Math.hypot(RH, RL), d = mesh(merge([new THREE.BoxGeometry(RW, 0.16, len)]), plate, x, RH / 2, z - RL / 2); d.rotation.x = a;
    const l = []; for (let i = 0; i < 5; i++) { const k = (i + 0.7) / 5; for (const s of [-1, 1]) l.push(new THREE.BoxGeometry(0.28, RH * k, 0.28).translate(s * (RW / 2 - 0.25), RH * k / 2 - 0.05, -RL * k)); l.push(new THREE.BoxGeometry(RW - 0.5, 0.16, 0.16).translate(0, RH * k * 0.5, -RL * k)); } mesh(merge(l), wood, x, 0, z);
    const st = new THREE.MeshStandardMaterial({ map: checker(14, 1), roughness: 0.6 }); for (const s of [-1, 1]) { const e = mesh(new THREE.BoxGeometry(0.3, 0.3, len), new THREE.MeshStandardMaterial({ color: '#ffc61a', roughness: 0.5 }), x + s * RW / 2, RH / 2 + 0.12, z - RL / 2); e.rotation.x = a; } mesh(new THREE.BoxGeometry(RW, 0.5, 0.1), st, x, RH - 0.25, z - RL - 0.02);
  }
  { const g = merge([0, 1, 2].map((i) => new THREE.TorusGeometry(0.42, 0.2, 8, 16).rotateX(Math.PI / 2).translate(0, 0.2 + i * 0.38, 0))), n = Math.floor(620 / 1.9) * 2, im = new THREE.InstancedMesh(g, rubber, n), m4 = new THREE.Matrix4(), c = new THREE.Color(); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, z = 20 - (i >> 1) * 1.9, x = s * 14.2; im.setMatrixAt(i, m4.makeTranslation(x, land(x, z), z)); im.setColorAt(i, (i >> 1) % 8 < 2 ? c.setRGB(9, 9, 9) : (i >> 1) % 8 > 3 && (i >> 1) % 8 < 6 ? c.setRGB(12, 0.6, 0.4) : c.setRGB(1, 1, 1)); } im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.layers.set(1); scene.add(im); }
  await breathe();
  const trees = []; while (trees.length < [190, 130, 80, 40][tier]) { const x = (rnd() < 0.5 ? -1 : 1) * range(24, 120), z = range(200, -760); if (Math.abs(x) < 42 && (z < END + 90 && z > END - 30 || z > -40)) continue; trees.push([x, land(x, z) - 0.2, z]); } scene.add(makeTrees(R, trees, tier));
  await breathe();
  const spots = [], bench = [], conc = pbr(R, 'concrete');
  for (const [z0, z1] of [[26, -42], [END + 62, END - 26]]) for (const s of [-1, 1]) for (let r = 0; r < 7; r++) { const x = s * (19 + r * 1.5), y = 0.8 + r * 0.85; bench.push(new THREE.BoxGeometry(1.5, y + 1.6, z0 - z1).translate(x, (y - 1.6) / 2, (z0 + z1) / 2)); for (let z = z1 + 0.6; z < z0; z += 0.95) if (rnd() < 0.86) spots.push([x, y, z + range(-0.15, 0.15), s > 0 ? -Math.PI / 2 : Math.PI / 2]); }
  mesh(merge(bench), conc); const crowd = makeCrowd(spots, tier); scene.add(crowd);
  const arch = (z, text, bg) => { mesh(merge([-1, 1].flatMap((s) => [new THREE.BoxGeometry(1.1, 9.4, 1.1).translate(s * 13, 4.7, 0)]).concat(new THREE.BoxGeometry(27, 0.5, 1.2).translate(0, 9.3, 0), new THREE.BoxGeometry(27, 0.4, 1.2).translate(0, 6.6, 0))), steel, 0, 0, z); for (const k of [1, -1]) { const b = mesh(new THREE.PlaneGeometry(25, 2.5), new THREE.MeshStandardMaterial({ map: sign(text, bg), roughness: 0.7 }), 0, 7.95, z + k * 0.62); if (k < 0) b.rotation.y = Math.PI; } };
  arch(-16, 'TRUCK SMASH', '#c62828'); arch(END, 'FINISH', '#111111'); const line = mesh(new THREE.PlaneGeometry(22, 4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: checker(22, 4), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.1, END); line.castShadow = false;
  const flags = []; for (let z = -30; z > END; z -= 34) for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.07, 0.09, 6, 8), steel, s * 15.8, 3.2, z); const f = mesh(new THREE.PlaneGeometry(1.9, 1.2, 10, 1).translate(0.95, 0, 0), new THREE.MeshStandardMaterial({ color: ['#e53935', '#fdd835', '#1e88e5', '#43a047'][(-z / 34 | 0) % 4], side: THREE.DoubleSide, roughness: 0.8 }), s * 15.8, 5.5, z); flags.push(f); }

  // Junk cars
  const junk = makeJunk(R), cars = [], put = (x, z, ry = 0, y = 0) => { const g = junk.make(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g); cars.push({ g, x, z, done: false }); };
  for (const [x, z] of [[4, -70], [-5, -104]]) put(x, z, Math.PI / 2 + range(-0.3, 0.3)); for (const [x, z] of [[-1, -146], [-1, -149.6], [-1, -153.2], [4, -271], [4, -274.6], [-4, -356], [-4, -359.6], [-4, -363.2], [-4, -366.8], [0, -481], [0, -484.6], [0, -488.2]]) put(x + range(-0.3, 0.3), z, Math.PI / 2 + range(-0.12, 0.12)); for (const [x, z] of [[-6, -190], [6, -205], [0, -228], [6, -305], [-6, -318], [6, -398], [-6, -432], [5, -525], [-5, -530]]) put(x, z, rnd() * 6);
  await breathe();

  const truck = makeTruck(R, { color: L.color, accent: L.accent, skin: L.skin, paints, parts: ['chassis', ...L.parts.filter((p) => p !== 'chassis'), 'jets'] }, tier); scene.add(truck.root); post.track(truck.root);
  const fx = new Fx(scene, E, 1700), st = { t: 0, x: 0, y: 0, z: 0, v: 0, vy: 0, air: false, want: 0, steer: 0, turbo: false, power: 0, n: 0, mud: 0, inMud: false, done: 0, boom: false, shake: 0, camX: 0, camZ: 10, engine: 0, idle: 0, flash: 0, pitch: 0, roll: 0 };
  ui.btn({ id: 'jump', svg: 'up', color: '#ffa726', side: 'left', size: 28, down: jump }); ui.btn({ id: 'turbo', text: 'GO!', color: '#43a047', side: 'right', size: 35, down: () => { st.turbo = true; st.idle = 0; sfx('rev', 0.5); }, up: () => { st.turbo = false; } });
  function jump() { st.idle = 0; if (st.air || st.done) return; st.air = true; st.vy = 9.5; sfx('boing', 0.7); }
  const steer = (p) => { st.idle = 0; st.want = clamp(p.x * 13, -8.5, 8.5); }, WORDS = ['SMASH!', 'CRUNCH!', 'BOOM!', 'WOW!', 'CRASH!'];
  function crush(c) {
    c.done = true; st.n++; c.g.userData.crush(); c.sq = 1; sfx('crunch'); tell('buzz'); st.shake = 0.4; crowd.userData.u.wild.value = 1; const at = V(c.x, 1.1, c.z);
    fx.burst(26, at, [HUES.fire, HUES.gold], { size: 0.08, speed: 13, glow: true, life: 0.7, gravity: 14, drift: [0, 2, -st.v * 0.5] }); fx.burst(18, at, HUES.dust, { size: 0.5, speed: 7, life: 1.1, gravity: 1, drift: [0, 0, -st.v * 0.3] });
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(bits[i % 3], i % 2 ? steel : rubber); m.position.copy(at); m.castShadow = true; scene.add(m); fx.toss(m, V(range(-8, 8), range(5, 11), -st.v * range(0.5, 1.1)), { ground: land, life: 2.2, r: 0.12 }); }
    if (!st.air) { st.air = true; st.vy = 4; } jolt(st, 1.5); ui.pop(WORDS[Math.floor(Math.random() * 5)]); ui.count(st.n); if (st.n <= 8) tell('say', NUM[st.n] + '!');
  }
  const bits = [merge([new THREE.BoxGeometry(0.5, 0.06, 0.3)]), merge([new THREE.TorusGeometry(0.28, 0.1, 6, 14)]), merge([new THREE.BoxGeometry(0.16, 0.16, 0.7)])];
  function explode() {
    st.boom = true; st.v = 0; sfx('boom'); tell('engine', -1); tell('buzz'); st.shake = 1.2; st.flash = 0.05; const c = V(st.x, st.y + 1.7, st.z);
    fx.burst(80, c, [HUES.fire, HUES.gold], { size: 0.24, speed: 19, glow: true, life: 1, gravity: 6 }); fx.burst(60, c, HUES.smoke, { size: 0.9, speed: 9, life: 2.4, gravity: -1.2 }); fx.burst(90, V(st.x, 7, st.z), confetti, { size: 0.12, speed: 13, glow: true, life: 2.8, gravity: 4, spread: 4 });
    Li.pop.color.set('#ff9a3c'); Li.pop.position.set(st.x, 6, st.z + 4); Li.pop.intensity = 160; truck.root.updateMatrixWorld(true);
    for (const id in truck.parts) { const p = truck.parts[id], list = id.startsWith('wheel') ? [...p.children] : [p]; for (const o of list) { const d = o.getWorldPosition(V()).sub(c); scene.attach(o); d.y = Math.abs(d.y) * 0.4; d.normalize(); fx.toss(o, d.multiplyScalar(range(5, 9)).add(V(range(-2, 2), range(8, 13), range(-2, 3))), { ground: land, life: 60, spin: 5, r: id.startsWith('wheel') ? 0.95 : 0.5, bounce: 0.45 }); } }
    crowd.userData.u.wild.value = 1.2; tell('done', level); setTimeout(() => tell('say', `Great job, ${player}! Smash on!`), 900);
    setTimeout(() => ui.end({ title: `GREAT JOB, ${player.toUpperCase()}!`, sub: 'SMASH ON!', count: st.n, buttons: [['home'], ['again', () => E.go(smash, { level, paints })], ['wash', () => E.go(wash, { look: { color: L.color, accent: L.accent, skin: L.skin, paints, parts: ['chassis', ...L.parts.filter((p) => p !== 'chassis')] }, level })]] }), 2600);
  }

  function step(dt) {
    st.t += dt; st.idle += dt; const go = st.t > 2.6 && !st.done;
    if (!st.boom) st.v += ((st.done ? 4 : go ? (st.turbo ? 35 : 21) : 0) - st.v) * ease(st.turbo ? 2 : 1.3, dt); st.power += ((st.turbo ? 1 : 0.1) - st.power) * ease(4, dt);
    const dx = (st.want - st.x) * ease(2.9, dt) * Math.min(1, st.v / 8); st.x += dx; st.z -= st.v * dt; const turn = clamp(dx / Math.max(dt, 0.001) / 12, -1, 1); st.steer += (turn - st.steer) * ease(8, dt);
    const base = land(st.x, st.z), gy = Math.max(base, rampAt(st.x, st.z)), was = rampAt(st.x, st.z + st.v * dt);
    if (!st.air && was > RH * 0.8 && rampAt(st.x, st.z) === 0) { st.air = true; st.vy = 4.5 + st.v * 0.24; sfx('whoosh'); sfx('honk', 0.5); crowd.userData.u.wild.value = 1; }
    if (st.air) { st.vy -= 16 * dt; st.y += st.vy * dt; if (st.y <= gy) { st.y = gy; st.air = false; if (st.vy < -5) { sfx('thump'); tell('buzz'); jolt(st, st.vy * 0.22); st.shake = Math.max(st.shake, 0.35); fx.burst(30, V(st.x, gy + 0.2, st.z), HUES.dust, { size: 0.6, speed: 9, up: 0.3, life: 1.2, gravity: 0.6, drift: [0, 0, -st.v * 0.4], spread: 1.6 }); } } } else st.y += (gy - st.y) * ease(24, dt);
    const slope = st.air ? clamp(st.vy * 0.032, -0.28, 0.34) : Math.atan2(Math.max(land(st.x, st.z - 1.7), rampAt(st.x, st.z - 1.7)) - Math.max(land(st.x, st.z + 1.7), rampAt(st.x, st.z + 1.7)), 3.4); st.pitch += (slope - st.pitch) * ease(9, dt); st.yaw = -st.steer * 0.4; st.roll += (st.steer * 0.12 - st.roll) * ease(7, dt); st.lean = st.power * 0.05 + (go ? 0 : Math.sin(st.t * 24) * 0.006);
    if (!st.boom) { pose(truck, st, dt); truck.grime.u.gMud.value += (st.mud - truck.grime.u.gMud.value) * ease(4, dt); }

    const inMud = !st.air && puds.some(([x, z, w, l]) => ((st.x - x) / (w + 0.8)) ** 2 + ((st.z - z) / (l + 1)) ** 2 < 0.8); if (inMud && !st.inMud) { sfx('splat'); tell('buzz'); st.mud = Math.min(0.95, st.mud + 0.16); ui.mud(); } st.inMud = inMud;
    if (!st.air && st.v > 3) for (const s of [-1, 1]) for (let i = 0; i < (inMud ? 3 : 1); i++) fx.puffs.emit(st.x + s * 1.5, st.y + 0.2, st.z + range(0, 2.2), s * range(0.5, inMud ? 6 : 2), range(0.8, inMud ? 8 : 2.2), range(0, 4) - st.v * 0.25, inMud ? HUES.mud : HUES.dust, inMud ? 0.17 : 0.42, inMud ? 0.8 : 1.3, inMud ? 14 : 0.2, false, fx.t);
    for (const c of cars) { if (!c.done && Math.abs(st.z - c.z) < 3.1 && Math.abs(st.x - c.x) < 3.1 && st.y < 2.4) crush(c); if (c.sq) { c.g.scale.y += (1 - c.g.scale.y) * ease(22, dt); if (c.g.scale.y < 1.01) c.sq = 0; } }
    if (!st.done && st.z < END) { st.done = 0.001; sfx('yay'); st.turbo = false; ui.clear(); fx.burst(60, V(0, 8, END), confetti, { size: 0.12, speed: 11, glow: true, life: 2.4, gravity: 4, spread: 7 }); } if (st.done) { st.done += dt; if (st.done > 1.5 && !st.boom) explode(); }
    crowd.userData.u.t.value = st.t; crowd.userData.u.wild.value += (0.25 - crowd.userData.u.wild.value) * ease(0.5, dt); Li.pop.intensity *= 1 - ease(3, dt); st.flash *= 1 - ease(4, dt); st.shake *= 1 - ease(5, dt);
    flags.forEach((f, i) => { if (Math.abs(f.position.z - st.z) > 90) return; const p = f.geometry.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(st.t * 7 - p.getX(k) * 3 + i) * 0.16 * p.getX(k)); p.needsUpdate = true; });

    // Starts at the nose, swings behind, stays low; pulls round for the finale.
    const intro = 1 - THREE.MathUtils.smootherstep(st.t, 1.1, 3.0), fin = st.boom ? 1 : 0; st.fin = (st.fin || 0) + (fin - (st.fin || 0)) * ease(1.6, dt); st.camX += (st.x * 0.8 - st.steer * 1.4 + Math.sin(st.t * 0.5) * 0.9 - st.camX) * ease(3, dt);
    const ang = intro * 2.5 + st.fin * 1.0, back = 9 + st.power * 1.4 + st.fin * 6, cx = st.x + (st.camX - st.x) * (1 - intro), k = st.shake; camera.position.set(cx + Math.sin(ang) * back, Math.max(2.7 + st.y * 0.72 + st.fin * 1.6, land(cx, st.z + back) + 1.3), st.z + Math.cos(ang) * back); camera.position.x += Math.sin(st.t * 61) * k * 0.3; camera.position.y += Math.sin(st.t * 53) * k * 0.3;
    camera.up.set(-st.steer * 0.07, 1, 0).normalize(); camera.lookAt(st.x, 2 + st.y * 0.95 + st.fin, st.z - 8 * (1 - intro) * (1 - st.fin)); const fov = 56 + st.power * 15; if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
    Li.follow(st.x, 0, st.z - 14 * (1 - intro)); fx.step(dt, camera); if (!st.boom && st.t - st.engine > 0.15) { st.engine = st.t; tell('engine', clamp(st.v / 36, 0, 1)); }
    ui.bar(clamp(-st.z / -END, 0, 1)); ui.hand(go && !st.turbo && st.idle > 5 ? 'turbo' : null);
  }
  ui.count(0); tell('say', `Go ${player}! Smash the cars!`); sfx('rev');
  return { scene, camera, step, st, down: steer, move: steer, get flash() { return st.flash; }, dispose() { truck.dispose(); sky.dispose(); }, T: { cars, jump, explode, truck } };
}
