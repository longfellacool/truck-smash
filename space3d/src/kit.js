import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { SUN, GLSL_NOISE, ease, range, rnd } from './util.js';
import { Puffs } from './particles.js';

export const V = (...a) => new THREE.Vector3(...a);
export const clamp = THREE.MathUtils.clamp;

/** Sun or key light with a shadow that follows the action. */
export function lights(scene, E, { color = '#ffffff', power = 3, sky = '#bcd6ff', ground = '#6b5440', fill = 0.6, size = 26, far = 160 } = {}) {
  const sun = new THREE.DirectionalLight(color, power), h = new THREE.HemisphereLight(sky, ground, fill), pop = new THREE.PointLight('#ffa04a', 0, 40, 1.6);
  sun.castShadow = true; sun.shadow.mapSize.setScalar([2048, 1536, 1024, 768][E.tier]); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far }); sun.shadow.camera.layers.enable(1);
  scene.add(sun, sun.target, h, pop);
  return { sun, pop, follow(x, y, z) { sun.target.position.set(x, y, z); sun.position.copy(sun.target.position).addScaledVector(SUN, far * 0.55); } };
}

/** A shiny floor that mirrors the scene, mixed over a normal floor. */
export function wetFloor(scene, E, w, h, { tint = [0.03, 0.035, 0.045], amount = 0.55, puddles = 0 } = {}) {
  if (E.tier > 2) return null;
  const m = new Reflector(new THREE.PlaneGeometry(w, h), { textureWidth: [768, 512, 384][E.tier], textureHeight: [432, 288, 216][E.tier], clipBias: 0.01, multisample: 0,
    shader: { name: 'Wet', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tint: { value: V(...tint) }, k: { value: amount }, pud: { value: puddles } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 u; varying vec3 w; void main(){ u=textureMatrix*vec4(position,1.); vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 color,tint; uniform float k,pud; varying vec4 u; varying vec3 w; ${GLSL_NOISE}
        void main(){ vec2 wob=vec2(n3(w*3.)-.5,n3(w*3.+9.)-.5)*.012,uv=u.xy/u.w+wob; vec3 r=texture2D(tDiffuse,uv).rgb*.4; r+=texture2D(tDiffuse,uv+vec2(.006,.004)).rgb*.2+texture2D(tDiffuse,uv-vec2(.006,.004)).rgb*.2+texture2D(tDiffuse,uv+vec2(-.003,.009)).rgb*.2;
          vec3 v=normalize(cameraPosition-w); float f=.25+.75*pow(1.-max(v.y,0.),3.); float a=k*f*mix(1.,smoothstep(.42,.62,fbm(w*.5)),pud); gl_FragColor=vec4(min(r,vec3(3.))+tint*.3,clamp(a,0.,1.)); }` } });
  m.material.transparent = true; m.material.depthWrite = false; m.rotation.x = -Math.PI / 2; m.position.y = 0.012; scene.add(m); return m;
}

export const HUES = { dust: new THREE.Color(0.42, 0.31, 0.21), smoke: new THREE.Color(0.16, 0.16, 0.17), mud: new THREE.Color(0.1, 0.058, 0.03), fire: new THREE.Color(4.5, 1.7, 0.35), gold: new THREE.Color(3.2, 2.2, 0.5), water: new THREE.Color(0.5, 0.75, 0.95), foam: new THREE.Color(0.9, 0.95, 1), white: new THREE.Color(1.5, 1.5, 1.5) };

/** Particles and things that fly through the air. */
export class Fx {
  constructor(scene, E, n = 1500) { this.scene = scene; this.E = E; this.puffs = new Puffs(n); scene.add(...this.puffs.meshes); this.fly = []; this.t = 0; }

  burst(n, at, color, { size = 0.3, speed = 8, life = 1, gravity = 6, glow = false, up = 0.6, drift = [0, 0, 0], spread = 0.6 } = {}) {
    for (let i = 0; i < n; i++) { const a = rnd() * 6.283, k = speed * range(0.3, 1), u = rnd() * 0.9 + 0.1; const c = Array.isArray(color) ? color[Math.floor(rnd() * color.length)] : color;
      this.puffs.emit(at.x + range(-spread, spread), at.y + range(-spread, spread) * 0.6, at.z + range(-spread, spread), Math.cos(a) * k + drift[0], u * k * up * 1.6 + drift[1], Math.sin(a) * k + drift[2], c, size * range(0.6, 1.4), life * range(0.6, 1.2), gravity, glow, this.t); }
  }

  /** Throws an object. ground: height function or number. */
  toss(o, v, { spin = 7, ground = 0, life = 3.4, bounce = 0.4, r = 0.3 } = {}) { this.E.post.track(o); this.fly.push({ o, v, w: V(range(-spin, spin), range(-spin, spin), range(-spin, spin)), ground, life, bounce, r, t: 0 }); }

  step(dt, camera) {
    this.t += dt;
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const f = this.fly[i], p = f.o.position; f.t += dt; f.v.y -= 15 * dt; p.addScaledVector(f.v, dt); f.o.rotation.x += f.w.x * dt; f.o.rotation.y += f.w.y * dt; f.o.rotation.z += f.w.z * dt;
      const g = (typeof f.ground === 'function' ? f.ground(p.x, p.z) : f.ground) + f.r; if (p.y < g) { p.y = g; f.v.y = Math.abs(f.v.y) * f.bounce; f.v.x *= 0.72; f.v.z *= 0.72; f.w.multiplyScalar(0.55); }
      if (f.t > f.life - 0.7) f.o.scale.multiplyScalar(1 - Math.min(1, dt * 4)); if (f.t > f.life) { f.o.parent && f.o.parent.remove(f.o); this.fly.splice(i, 1); }
    }
    this.puffs.update(this.t, this.E.post.main.height / (2 * Math.tan(camera.fov * Math.PI / 360)));
  }
}

/** Moves the truck model to match a simple driving state. */
export function pose(truck, s, dt) {
  const { root, body } = truck;
  root.position.set(s.x, s.y, s.z); root.scale.setScalar(s.size || 1); root.rotation.set(s.pitch || 0, s.yaw || 0, 0, 'YXZ');
  s.bump = (s.bump || 0) + ((s.bumpV = (s.bumpV || 0) + (-(s.bump || 0) * 170 - (s.bumpV || 0) * 11) * dt)) * dt;
  body.rotation.set((s.lean || 0) + Math.sin(s.t * 7) * 0.008, 0, s.roll || 0); body.position.y = clamp(s.bump, -0.22, 0.3) + Math.sin(s.t * 31) * 0.006;
  for (const w of truck.spin) w.rotation.x -= s.v * dt / (0.98 * (s.size || 1));
  for (const f of truck.flames) f.scale.set(1, 1, 0.5 + (s.power || 0) * 3 + Math.sin(s.t * 50) * 0.1);
  truck.flameMat.uniforms.t.value = s.t; truck.flameMat.uniforms.p.value = s.power || 0;
  for (const e of truck.eyes) e.rotation.set(Math.sin(s.t * 2) * 0.3, Math.cos(s.t * 1.7) * 0.4, 0);
  truck.sync();
}
export const jolt = (s, k) => { s.bumpV = (s.bumpV || 0) + k; };

/** Where a finger touches a flat plane in the world. */
export function onPlane(camera, p, normal, point, out = V()) {
  const r = new THREE.Raycaster(); r.setFromCamera(p, camera); r.layers.enable(1);
  return r.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point), out);
}
export function hits(camera, p, list) { const r = new THREE.Raycaster(); r.setFromCamera(p, camera); return r.intersectObjects(list, true); }
export { ease };
