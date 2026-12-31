import * as THREE from 'three';
import { SUN, SUN_COLOR, GLSL_NOISE, ease, glow, range, rnd } from './util.js';
import { makeSky, makePlanet } from './sky.js';
import { makeWorld, driveHeight, height } from './world.js';
import { makeTruck } from './truck.js';
import { fracture, hullPlanes } from './fracture.js';
import { Post } from './post.js';
import { makeSnow, Puffs } from './particles.js';

const $ = (id) => document.getElementById(id);
const tell = (kind, a = '', b = '') => { if (window.Game) window.Game.postMessage(JSON.stringify([kind, a, b])); };
const sfx = (n, v = 1) => tell('sfx', n, v);
const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];

/** Picks a starting level for this phone's graphics chip. 0 = best, 3 = lightest. */
function chipTier(gl) {
  const x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const adreno = +(/Adreno.*?(\d{3})/.exec(n) || [])[1], mali = +(/Mali-G(\d+)/.exec(n) || [])[1];
  let t = 1;
  if (/swiftshader|llvmpipe|software|emulator|translator/i.test(n)) t = 3;
  else if (adreno) t = adreno >= 730 ? 0 : adreno >= 640 ? 1 : adreno >= 610 ? 2 : 3;
  else if (/Immortalis|Xclipse/.test(n) || mali >= 700) t = 0;
  else if (mali) t = mali >= 76 && mali < 100 ? 1 : mali >= 610 ? 1 : 2;
  else if (/PowerVR/.test(n)) t = 2;
  return [t, n];
}

async function start({ truck: cfg = [6, 0, 1, 1, 0], player = 'Isaiah', tier = 0, test = false } = {}) {
  const canvas = $('c');
  // Loading in small bites keeps the phone responsive.
  const breathe = () => (test ? null : new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))));
  await breathe();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const [chip, chipName] = chipTier(renderer.getContext());
  if (!test) tier = Math.max(tier, chip);
  console.log('space chip:', chipName, 'level', tier);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 2, 0.3, 3200);
  camera.layers.enable(1);
  const sky = makeSky(renderer, test ? 512 : [768, 640, 512, 320][tier]);
  await breathe();
  scene.background = sky.background; scene.environment = sky.env; scene.environmentIntensity = 0.75;

  const sun = new THREE.DirectionalLight(SUN_COLOR, 4.6);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(tier < 2 ? 1536 : 768); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 40, bottom: -26, near: 1, far: 190 });
  sun.shadow.camera.layers.enable(1);
  const fill = new THREE.HemisphereLight('#7fa0ff', '#4a3358', 0.75), pop = new THREE.PointLight('#7fd0ff', 0, 40, 1.6);
  // A soft light behind the truck, so his paint job always shows.
  const key = new THREE.PointLight('#dfe8ff', 62, 26, 1.5);
  scene.add(sun, sun.target, fill, pop, key);

  const planets = [
    [makePlanet({ r: 230, colors: ['#e8a765', '#7a3f4e'], bands: 9, ring: true }), new THREE.Vector3(-620, 330, -1150)],
    [makePlanet({ r: 90, colors: ['#2a6fb0', '#e6eee0'], bands: 4 }), new THREE.Vector3(700, 390, -1100)],
  ];
  for (const [p] of planets) scene.add(p);

  await breathe();
  const world = makeWorld(scene, tier);
  await breathe();
  const truck = makeTruck(cfg, world);
  scene.add(truck.root);
  let post = new Post(renderer, scene, camera, tier); post.track(truck.root);

  const snow = makeSnow([5000, 3500, 2000, 1000][tier]), puffs = new Puffs(1400);
  scene.add(snow, ...puffs.meshes);

  await breathe();
  // ------------------------------------------------ things to smash
  const lava = new THREE.MeshStandardMaterial({ color: '#2a1a18', roughness: 0.9, flatShading: true });
  lava.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; ${GLSL_NOISE}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat q=pow(1.-abs(fbm(vO*5.)*2.-1.),5.); totalEmissiveRadiance+=mix(vec3(1.1,.12,.02),vec3(3.6,1.5,.3),q)*(q*1.2+.12);');
  };
  const icy = new THREE.MeshStandardMaterial({ color: '#c8f4ff', emissive: '#4fd0ff', emissiveIntensity: 0.55, roughness: 0.2, flatShading: true });
  const rockSmash = world.rockMat, iceSmash = world.iceMat;
  const sets = [0, 1, 2].map(() => fracture(15, hullPlanes(26)));
  const bigRocks = [40, 44, 49].map((s) => world.rockGeo(tier < 2 ? 14 : 8, s));
  const targets = [], shards = [];
  let nextZ = -46;
  const spawn = () => {
    const ice = rnd() < 0.38, lane = [-6, 0, 6][Math.floor(rnd() * 3)], x = lane + range(-0.8, 0.8), s = ice ? range(1.25, 1.6) : range(1.5, 2.1);
    const m = new THREE.Mesh(ice ? world.iceGeo : bigRocks[Math.floor(rnd() * 3)], ice ? iceSmash : rockSmash);
    m.scale.setScalar(s); m.position.set(x, driveHeight(x, nextZ) + (ice ? -0.2 : s * 0.62), nextZ); m.rotation.y = rnd() * 6; m.castShadow = true;
    scene.add(m); targets.push({ m, ice, s }); nextZ -= range(20, 30);
  };

  const burst = (n, at, color, size, speed, life, grav, add) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28, u = rnd() * 0.9 + 0.1, k = speed * range(0.35, 1);
      puffs.emit(at.x + range(-1, 1), at.y + range(-0.5, 0.8), at.z + range(-1, 1), Math.cos(a) * k, u * k, Math.sin(a) * k - st.v * 0.4, color, size * range(0.6, 1.4), life * range(0.6, 1.2), grav, add, st.t);
    }
  };
  const C = { dust: new THREE.Color(0.3, 0.26, 0.35), ice: new THREE.Color(0.34, 0.48, 0.62), spark: new THREE.Color(4, 1.7, 0.4), blue: new THREE.Color(0.6, 2, 3.6), gold: new THREE.Color(3.4, 2.4, 0.5), pink: new THREE.Color(3.4, 0.7, 2.5) };

  const st = { t: 0, x: 0, z: 0, v: 0, y: 0, vy: 0, air: false, steer: 0, want: 0, roll: 0, pitch: 0, stars: 0, boost: 0, power: 0, zap: 0, shake: 0, flash: 0, size: 1, engine: 0, said: 0, camX: 0, camRoll: 0, idle: 0 };
  const bolts = [];

  function smash(i, hit) {
    const { m, ice, s } = targets[i], at = m.position.clone();
    targets.splice(i, 1); scene.remove(m);
    const set = sets[Math.floor(rnd() * 3)], g = new THREE.Group(); scene.add(g);
    const list = set.map(({ geo, mid }) => {
      const p = new THREE.Mesh(geo, ice ? [iceSmash, icy] : [rockSmash, lava]); p.castShadow = true;
      p.scale.setScalar(s * 0.95); p.position.copy(mid).multiplyScalar(s).add(at); if (ice) p.position.y += s * 0.8;
      const d = mid.clone().normalize(); g.add(p);
      return { p, v: d.multiplyScalar(range(5, 11)).add(new THREE.Vector3((at.x - st.x) * 1.1, range(3, 8), -st.v * (hit ? 1.05 : 0.6))), w: new THREE.Vector3(range(-7, 7), range(-7, 7), range(-7, 7)) };
    });
    post.track(g); shards.push({ g, list, t: 0 });
    burst(ice ? 34 : 22, at, ice ? C.ice : C.dust, 0.34, 11, 1.1, 5, false);
    burst(26, at, ice ? C.blue : C.spark, 0.12, 20, 0.8, 9, true);
    pop.position.copy(at).y += 5; pop.position.z -= 5; pop.color.set(ice ? '#7fe0ff' : '#ffa04a'); pop.intensity = 90;
    st.shake = hit ? 0.55 : 0.3; if (hit && !st.air) { st.air = true; st.vy = 4.6; }
    sfx(ice ? 'crack' : 'crunch'); sfx('boom', 0.35); tell('buzz');
    if (st.boost <= 0) {
      st.stars++; draw();
      if (st.stars >= 8) boost(); else tell('say', NUM[st.stars] + '!');
    }
  }
  function boost() {
    st.boost = 9; st.flash = 0.05; sfx('mega'); tell('say', `Eight! Rocket power! Go ${player}!`); $('big').textContent = 'ROCKET POWER!'; $('big').className = 'show';
    burst(60, truck.root.position, C.gold, 0.16, 26, 1.3, 5, true); burst(40, truck.root.position, C.pink, 0.16, 26, 1.3, 5, true);
    setTimeout(() => { $('big').className = ''; }, 2200);
  }
  const draw = () => { [...$('stars').children].forEach((e, i) => e.classList.toggle('on', i < (st.boost > 0 ? Math.ceil(st.boost / 9 * 8) : st.stars))); };

  // ------------------------------------------------ controls
  function zap() {
    st.idle = 0; if (st.zap > 0) return; st.zap = 0.22; sfx('laser', 0.7);
    // Lasers find the nearest rock by themselves: little hands can't miss.
    let best = null; for (const k of targets) { const d = st.z - k.m.position.z; if (d > 5 && d < 95 && !k.locked && (!best || d < st.z - best.m.position.z)) best = k; }
    if (best) best.locked = true;
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(boltGeo, boltMat); m.position.set(st.x + s * 1.1, st.y + 1.9, st.z - 2.6); m.layers.enable(2); scene.add(m); post.track(m);
      bolts.push({ m, k: best, t: 0, last: s === 1 });
    }
  }
  const boltGeo = new THREE.CapsuleGeometry(0.075, 2.6, 4, 8).rotateX(Math.PI / 2), boltMat = glow('#5dffb0', 6);
  function jump() { st.idle = 0; if (st.air) return; st.air = true; st.vy = 11; sfx('boing', 0.7); }
  const press = (id, f) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); f(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => b.classList.remove('down')); };
  press('zap', zap); press('jump', jump);
  let finger = null;
  const steer = (e) => { st.idle = 0; st.want = THREE.MathUtils.clamp((e.clientX / innerWidth - 0.5) * 24, -8, 8); };
  canvas.addEventListener('pointerdown', (e) => { finger = e.pointerId; steer(e); });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId === finger) steer(e); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { if (e.pointerId === finger) finger = null; });

  // ------------------------------------------------ one moment of the game
  function step(dt) {
    st.t += dt; st.idle += dt; st.zap -= dt;
    const boosting = st.boost > 0;
    if (boosting) { st.boost -= dt; draw(); if (st.boost <= 0) { st.stars = 0; draw(); } }
    st.power += ((boosting ? 1 : 0.22) - st.power) * ease(3, dt);
    st.size += ((boosting ? 1.3 : 1) - st.size) * ease(4, dt);
    st.v += ((boosting ? 44 : 25) - st.v) * ease(st.t < 3 ? 0.9 : 1.6, dt);
    const dx = (st.want - st.x) * ease(3.4, dt); st.x += dx; st.z -= st.v * dt;
    const turn = THREE.MathUtils.clamp(dx / Math.max(dt, 0.001) / 14, -1, 1); st.steer += (turn - st.steer) * ease(8, dt);

    const gy = driveHeight(st.x, st.z), ahead = driveHeight(st.x, st.z - 1.8), behind = driveHeight(st.x, st.z + 1.8);
    if (st.air) {
      st.vy -= 15 * dt; st.y += st.vy * dt;
      if (st.y <= gy) { st.y = gy; st.air = false; if (st.vy < -5) { sfx('thump', 0.8); tell('buzz'); st.shake = Math.max(st.shake, 0.3); for (let i = 0; i < 26; i++) puffs.emit(st.x + range(-1.6, 1.6), gy + 0.2, st.z + range(-2, 2), range(-9, 9), range(1, 4), range(-9, 5) - st.v * 0.4, C.dust, 0.5, 1, 1, false, st.t); } }
    } else st.y += (gy - st.y) * ease(22, dt);
    const pitch = st.air ? THREE.MathUtils.clamp(st.vy * 0.035, -0.3, 0.35) : Math.atan2(ahead - behind, 3.6);
    st.pitch += (pitch - st.pitch) * ease(9, dt); st.roll += (st.steer * 0.11 - st.roll) * ease(7, dt);
    const { root, body } = truck;
    root.position.set(st.x, st.y, st.z); root.scale.setScalar(st.size); root.rotation.set(st.pitch + st.power * 0.05, -st.steer * 0.42, 0, 'YXZ');
    body.rotation.set(Math.sin(st.t * 7) * 0.012, 0, st.roll); body.position.y = Math.sin(st.t * 13) * 0.025 + 0.04;
    for (const w of truck.spin) w.rotation.x -= st.v * dt / (1.02 * st.size);
    for (const f of truck.flames) f.scale.set(1, 1, 0.7 + st.power * 3.4 + Math.sin(st.t * 50) * 0.12);
    truck.flameMat.uniforms.t.value = st.t; truck.flameMat.uniforms.p.value = st.power;
    for (const e of truck.eyes) e.rotation.set(Math.sin(st.t * 2) * 0.3, Math.cos(st.t * 1.7) * 0.4, 0);

    // Dust from the tyres, or spray from the ice.
    if (!st.air) for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, onIce = height(st.x, st.z) < -0.4; puffs.emit(st.x + s * 1.4, st.y + 0.15, st.z + 1.9, s * range(0.5, 3), range(0.8, onIce ? 5 : 2.6), range(1, 5) - st.v * 0.25, onIce ? C.ice : C.dust, onIce ? 0.14 : 0.32, onIce ? 0.6 : 1, onIce ? 7 : 0.4, false, st.t); }
    if (boosting) for (let i = 0; i < 2; i++) puffs.emit(st.x + range(-0.7, 0.7), st.y + 1.9, st.z + 3.4, range(-3, 3), range(-1, 3), range(2, 9), i ? C.gold : C.blue, 0.1, 0.7, 3, true, st.t);

    while (nextZ > st.z - 240) spawn();
    for (let i = targets.length - 1; i >= 0; i--) {
      const { m, s } = targets[i], dz = st.z - m.position.z;
      if (dz < -14) { scene.remove(m); targets.splice(i, 1); } else if (Math.abs(dz) < 2.4 + s * 0.7 && Math.abs(m.position.x - st.x) < (1.6 + s * 0.8) * st.size && st.y < m.position.y + s * 0.9) smash(i, true);
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.t += dt; b.m.position.z -= 150 * dt;
      const alive = b.k && targets.includes(b.k);
      if (alive) { const p = b.k.m.position, k = ease(16, dt); b.m.position.x += (p.x - b.m.position.x) * k; b.m.position.y += (p.y + 0.4 - b.m.position.y) * k; if (b.m.position.z < p.z + 1) { smash(targets.indexOf(b.k), false); b.t = 9; } } else if (b.k) b.t = 9;
      if (b.t > 0.9) { scene.remove(b.m); bolts.splice(i, 1); }
    }
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i]; s.t += dt;
      for (const o of s.list) {
        o.v.y -= 11 * dt; o.p.position.addScaledVector(o.v, dt); o.p.rotation.x += o.w.x * dt; o.p.rotation.y += o.w.y * dt; o.p.rotation.z += o.w.z * dt;
        const g = driveHeight(o.p.position.x, o.p.position.z) + 0.25; if (o.p.position.y < g) { o.p.position.y = g; o.v.y *= -0.4; o.v.x *= 0.7; o.v.z *= 0.72; o.w.multiplyScalar(0.6); }
        if (s.t > 2) o.p.scale.multiplyScalar(1 - Math.min(1, dt * 3));
      }
      if (s.t > 3.2) { scene.remove(s.g); shards.splice(i, 1); }
    }
    pop.intensity *= 1 - ease(7, dt); st.flash *= 1 - ease(4, dt); st.shake *= 1 - ease(5, dt);

    // Low, swinging chase camera. It starts at the front so he sees the face.
    const intro = 1 - THREE.MathUtils.smootherstep(st.t, 1.3, 3.4), swing = Math.sin(st.t * 0.45) * 1.5;
    st.camX += (st.x * 0.78 + st.steer * -1.8 + swing - st.camX) * ease(3.2, dt);
    const back = 9.2 + st.power * 1.6, ang = intro * 2.65, cx = st.x + (st.camX - st.x) * (1 - intro);
    const low = 2.75 + Math.sin(st.t * 0.33) * 0.45 + st.y * 0.55;
    camera.position.set(cx + Math.sin(ang) * back * 0.86, Math.max(low, driveHeight(cx, st.z + back) + 1.2), st.z + Math.cos(ang) * back);
    const k = st.shake; camera.position.x += Math.sin(st.t * 61) * k * 0.3; camera.position.y += Math.sin(st.t * 53) * k * 0.3;
    camera.up.set(Math.sin(st.camRoll), Math.cos(st.camRoll), 0); st.camRoll += (-st.steer * 0.09 - st.camRoll) * ease(4, dt);
    camera.lookAt(st.x * 0.9 * (1 - intro) + st.x * intro, 2.3 + st.y * 0.6, st.z - 9 * (1 - intro));
    const fov = 60 + st.power * 17; if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }

    sun.target.position.set(st.x, 0, st.z - 14); sun.position.copy(sun.target.position).addScaledVector(SUN, 100);
    key.position.set(st.x + 1.5, st.y + 5, camera.position.z);
    for (const [p, o] of planets) { p.position.set(o.x + st.x * 0.98, o.y, o.z + st.z); p.userData.shell.copy(p.position); p.children[0].rotation.y = st.t * 0.01; }
    world.update(st.z, st.t);
    const ps = post.main.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    snow.material.uniforms.t.value = st.t; snow.material.uniforms.c.value.copy(camera.position); snow.material.uniforms.k.value = ps; puffs.update(st.t, ps);
    if (st.t - st.engine > 0.15) { st.engine = st.t; tell('engine', Math.min(1, st.v / 46)); }
    $('hint').className = st.t > 3.6 && st.idle > 4 ? 'show' : '';
  }

  // ------------------------------------------------ size and speed
  let dpr = 1, slow = 0, frames = 0, last = 0, sum = 0;
  const cap = [1.5, 1.15, 0.9, 0.75][tier];
  function fit() {
    const s = Math.min(devicePixelRatio || 1, cap) * dpr, w = Math.max(2, Math.round(innerWidth * s)), h = Math.max(2, Math.round(innerHeight * s));
    renderer.setSize(w, h, false); post.setSize(w, h); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.first = true;
  }
  addEventListener('resize', fit); fit();
  function frame(now) {
    requestAnimationFrame(frame);
    const ms = last ? now - last : 16; last = now;
    if (ms < 400) { sum += ms; frames++; }
    // Slower phone? Draw a little less sharply, then remember a lighter setting for next time.
    if (frames >= 50) { const avg = sum / frames; sum = frames = 0; console.log('space', tier, dpr.toFixed(2), Math.round(1000 / avg) + ' fps', Math.round(-st.z) + ' m'); if (st.t > 4 && avg > 27) { if (dpr > 0.62) { dpr *= 0.86; fit(); } else if (++slow === 2 && tier < 3) tell('tier', tier + 1); } }
    const dt = Math.min(0.05, ms / 1000); step(dt); post.render(dt, st.t, st.flash);
  }
  world.update(0, 0);
  step(1 / 60);
  await breathe();
  if (!test) await renderer.compileAsync(scene, camera);
  await breathe();
  const gl = renderer.getContext();
  console.log('space check:', post.settle(), '| error', gl.getError(), '|', gl.getParameter(gl.VERSION), '| float', !!gl.getExtension('EXT_color_buffer_float'), '| half', !!gl.getExtension('EXT_color_buffer_half_float'), '| calls', renderer.info.render.calls);
  $('stars').innerHTML = '<i>★</i>'.repeat(8); document.body.classList.add('ready');
  tell('say', `Space smash! Drive, ${player}!`); sfx('rev');
  canvas.addEventListener('webglcontextlost', () => tell('fail', 'lost'));
  if (test) window.T = { st, step, zap, jump, targets, shards, camera, scene, renderer, world, info: () => renderer.info, plain: () => { post.look = () => ({ color: 0, near: 0 }); return post.settle(); }, draw: (dt) => post.render(dt, st.t, st.flash) }; else requestAnimationFrame(frame);
}

$('home').addEventListener('pointerdown', (e) => { e.stopPropagation(); tell('home'); });
window.startGame = (o) => start(o).catch((e) => { console.error('space failed', e && e.stack); tell('fail', String(e)); });
tell('ready');
