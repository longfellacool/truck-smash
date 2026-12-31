import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { SUN, SUN_COLOR, GLSL_NOISE, noise3, ridged, range, rnd, pick, smooth, normalMap, tile, glow } from './util.js';

export const LAKE_EVERY = 330, LAKE_LEN = 66, LAKE_W = 24;
export const lakeZ = (k) => -190 - k * LAKE_EVERY;
const lakeMask = (x, z) => {
  const k = Math.round((-z - 190) / LAKE_EVERY);
  if (k < 0) return 0;
  const dz = (z - lakeZ(k)) / LAKE_LEN, dx = x / LAKE_W;
  return 1 - smooth(0.82, 1.05, Math.hypot(dx, dz) + noise3(x * 0.09, 3, z * 0.09) * 0.22 - 0.1);
};

function craters(x, z, cell, depth) {
  let h = 0;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const a = cx + i, b = cz + j;
    const px = (a + 0.2 + 0.6 * noise3(a * 7.3, b * 3.1, 1)) * cell, pz = (b + 0.2 + 0.6 * noise3(a * 2.7, b * 9.2, 5)) * cell;
    const r = cell * (0.16 + 0.24 * noise3(a * 5.1, b * 4.7, 9)), d = Math.hypot(x - px, z - pz) / r;
    if (d < 1.5) h += depth * (d < 1 ? (d * d - 1) * 0.9 + 0.3 * d * d : 0.3 * (1 - (d - 1) / 0.5));
  }
  return h;
}

/** Ground height. The middle stays gentle so it's always easy to drive. */
export function height(x, z) {
  const a = Math.abs(x), far = smooth(13, 60, a);
  let h = (noise3(x * 0.12, 0, z * 0.12) - 0.5) * 0.35;
  h += far * (ridged(x * 0.017, 2, z * 0.017, 5) * 34 - 5) + smooth(11, 26, a) * (1.2 + craters(x, z, 24, 2.6));
  return h - lakeMask(x, z) * (1.1 + Math.max(0, h));
}
export const driveHeight = (x, z) => Math.max(-0.06, height(x, z));

const CH_W = 380, CH_L = 110, CHUNKS = 6;

export function makeWorld(scene, tier) {
  const rockN = normalMap(256, (u, v) => tile(u, v, 6) + tile(u, v, 17, 4) * 0.5 + tile(u, v, 46, 8) * 0.28, 5);
  const ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, normalMap: rockN, normalScale: new THREE.Vector2(1.1, 1.1), envMapIntensity: 0.7 });
  const chunks = [];
  const low = new THREE.Color('#4a4f78'), high = new THREE.Color('#a79bb8'), warm = new THREE.Color('#8a6a72'), frost = new THREE.Color('#bfe0f0'), col = new THREE.Color();
  const fill = (m, i) => {
    m.userData.i = i;
    const p = m.geometry.attributes.position, c = m.geometry.attributes.color, uv = m.geometry.attributes.uv;
    for (let k = 0; k < p.count; k++) {
      const s = m.userData.bx[k], x = s, z = m.userData.bz[k] - i * CH_L, h = height(x, z);
      p.setXYZ(k, x, h, z); uv.setXY(k, x / 9, z / 9);
      col.copy(low).lerp(high, smooth(-2, 24, h)).lerp(warm, noise3(x * 0.03, 8, z * 0.03) * 0.6);
      const near = lakeMask(x * 0.92, z); col.lerp(frost, Math.min(0.8, near));
      col.multiplyScalar(0.75 + 0.4 * noise3(x * 0.4, 1, z * 0.4));
      c.setXYZ(k, col.r, col.g, col.b);
    }
    p.needsUpdate = c.needsUpdate = uv.needsUpdate = true;
    m.geometry.computeVertexNormals();
    m.geometry.computeBoundingSphere();
  };
  for (let i = 0; i < CHUNKS; i++) {
    const g = new THREE.PlaneGeometry(2, CH_L, 84, 38).rotateX(-Math.PI / 2);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    const m = new THREE.Mesh(g, ground);
    m.userData.bx = Float32Array.from({ length: g.attributes.position.count }, (_, k) => {
      const t = g.attributes.position.getX(k); return Math.sign(t) * (Math.abs(t) * 0.35 + Math.abs(t) ** 2.6 * 0.65) * CH_W / 2;
    });
    m.userData.bz = Float32Array.from({ length: g.attributes.position.count }, (_, k) => g.attributes.position.getZ(k));
    m.receiveShadow = true; fill(m, i - 1); scene.add(m); chunks.push(m);
  }

  // Blocky rocks, displaced with ridges and craters.
  const rockGeo = (detail, s, smoothness = 0) => {
    const g = new THREE.BoxGeometry(1.5, 1.5, 1.5, detail, detail, detail).toNonIndexed();
    const p = g.attributes.position, v = new THREE.Vector3(), pits = Array.from({ length: 5 }, () => new THREE.Vector3(range(-1, 1), range(-1, 1), range(-1, 1)).normalize());
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      const n = v.clone().normalize(), r = THREE.MathUtils.lerp(v.length(), 1, 0.55 + smoothness);
      let d = (ridged(n.x * 1.3 + s, n.y * 1.3, n.z * 1.3, 4) - 0.4) * 0.55 + (noise3(n.x * 6 + s, n.y * 6, n.z * 6) - 0.5) * 0.12;
      for (const q of pits) { const a = n.distanceTo(q) / 0.42; if (a < 1.3) d += a < 1 ? (a * a - 1) * 0.2 : 0.05; }
      p.setXYZ(k, n.x * (r + d), n.y * (r + d), n.z * (r + d));
    }
    g.computeVertexNormals();
    return g;
  };
  const rockMat = new THREE.MeshStandardMaterial({ color: '#7d7793', roughness: 0.88, normalMap: rockN, normalScale: new THREE.Vector2(1.6, 1.6), flatShading: true, envMapIntensity: 0.8 });

  // Thousands of rocks, a handful of draw calls.
  const SPAN = 460, fields = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  const place = (f, i, z) => {
    const side = rnd() < 0.5 ? -1 : 1, x = side * (f.min + rnd() ** 1.8 * (f.max - f.min));
    const s = range(f.s0, f.s1) * (rnd() < 0.06 ? 2.2 : 1);
    pos.set(x, height(x, z) + s * 0.15, z); scl.set(s * range(0.7, 1.3), s * range(0.6, 1.1), s * range(0.7, 1.3));
    f.mesh.setMatrixAt(i, m4.compose(pos, q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)), scl));
    f.z[i] = z; f.mesh.instanceMatrix.needsUpdate = true;
  };
  const field = (geo, n, min, max, s0, s1, shadow) => {
    const mesh = new THREE.InstancedMesh(geo, rockMat, n);
    mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.layers.set(1);
    const f = { mesh, min, max, s0, s1, z: new Float32Array(n) };
    for (let i = 0; i < n; i++) { place(f, i, 20 - rnd() * SPAN); const t = 0.35 + rnd() * 0.7; mesh.setColorAt(i, new THREE.Color(t * 1.05, t, t * 1.1)); }
    scene.add(mesh); fields.push(f);
  };
  const many = [1, 0.7, 0.45, 0.3][tier];
  for (let v = 0; v < 3; v++) field(rockGeo(3, v * 5.3), Math.floor(1100 * many), 10, 95, 0.12, 0.7, false);
  for (let v = 0; v < 2; v++) field(rockGeo(9, 20 + v * 3.7), Math.floor(70 * many), 15, 100, 1.4, 4.2, true);

  // Ice: sunlight bleeds through the thin parts.
  const iceMat = new THREE.MeshStandardMaterial({ color: '#8fd4f2', roughness: 0.16, metalness: 0, flatShading: true, envMapIntensity: 1.3, normalMap: rockN, normalScale: new THREE.Vector2(0.25, 0.25) });
  iceMat.onBeforeCompile = (s) => {
    s.uniforms.sunW = { value: SUN }; s.uniforms.sunC = { value: SUN_COLOR };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vThin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvThin=clamp(position.y*.3+.35,0.,1.); vec4 wp=vec4(position,1.);\n#ifdef USE_INSTANCING\nwp=instanceMatrix*wp;\n#endif\nvW=(modelMatrix*wp).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying float vThin; uniform vec3 sunW,sunC; ${GLSL_NOISE}`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        vec3 Vw=normalize(cameraPosition-vW); vec3 Nw=inverseTransformDirection(normal,viewMatrix);
        float through=pow(clamp(dot(Vw,-normalize(sunW+Nw*.55)),0.,1.),2.2)*2.6+.22*clamp(.5-.5*dot(Nw,sunW),0.,1.);
        float cloudy=.55+.7*n3(vW*2.3);
        totalEmissiveRadiance+=through*(vThin*.85+.15)*cloudy*mix(vec3(.05,.42,.85),vec3(.65,1.05,1.),vThin)*sunC*2.1;`);
  };
  const shard = (h, r, lean, turn) => {
    const g = mergeGeometries([new THREE.CylinderGeometry(r * 0.82, r, h, 6, 5).translate(0, h / 2, 0), new THREE.ConeGeometry(r * 0.82, h * 0.42, 6, 1).translate(0, h * 1.21, 0)]);
    return g.rotateZ(lean).rotateY(turn);
  };
  const iceGeo = mergeGeometries([shard(1.9, 0.42, 0.05, 0), shard(1.2, 0.3, 0.42, 1), shard(1.0, 0.26, -0.5, 0.4), shard(0.8, 0.24, 0.62, 3.4), shard(1.35, 0.27, -0.3, 4.6)]);
  const ice = new THREE.InstancedMesh(iceGeo, iceMat, 90), iceZ = new Float32Array(90);
  ice.frustumCulled = false; ice.castShadow = true;
  const placeIce = (i, z) => {
    // Clusters gather round the frozen lakes.
    const k = Math.max(0, Math.round((-z - 190) / LAKE_EVERY));
    if (rnd() < 0.6) z = lakeZ(k) + range(-1, 1) * LAKE_LEN;
    const x = pick([-1, 1]) * range(12.5, rnd() < 0.7 ? 26 : 50), s = range(0.9, 2.6);
    ice.setMatrixAt(i, m4.compose(pos.set(x, height(x, z) - 0.3, z), q.setFromEuler(e.set(0, rnd() * 6, 0)), scl.setScalar(s)));
    iceZ[i] = z; ice.instanceMatrix.needsUpdate = true;
  };
  for (let i = 0; i < 90; i++) placeIce(i, -rnd() * SPAN);
  scene.add(ice);

  // Frozen lake: a true mirrored picture of the world.
  let lake = null;
  if (tier < 3) {
    const g = new THREE.PlaneGeometry(LAKE_W * 2.6, LAKE_LEN * 2.6);
    lake = new Reflector(g, {
      textureWidth: [768, 512, 320][tier], textureHeight: [432, 288, 180][tier], clipBias: 0.02, multisample: 0,
      shader: {
        name: 'Ice', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, sun: { value: SUN } },
        vertexShader: 'uniform mat4 textureMatrix; varying vec4 u; varying vec3 w; void main(){ u=textureMatrix*vec4(position,1.); vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
        fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform vec3 color,sun; varying vec4 u; varying vec3 w; ${GLSL_NOISE}
          float crack(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=vec2(h13(vec3(i+g,1.)),h13(vec3(i+g,2.))); float d=length(g+o-f); if(d<a){b=a;a=d;} else if(d<b) b=d; } return smoothstep(.05,.0,b-a); }
          void main(){ vec2 wob=vec2(n3(w*1.7)-.5,n3(w*1.7+9.)-.5)*.018; vec2 uv=u.xy/u.w+wob;
            vec3 r=texture2D(tDiffuse,uv).rgb*.5+texture2D(tDiffuse,uv+vec2(.004,.007)).rgb*.25+texture2D(tDiffuse,uv-vec2(.004,-.003)).rgb*.25;
            r=min(r,vec3(1.6)); vec3 v=normalize(cameraPosition-w); float fr=.22+.78*pow(1.-max(v.y,0.),4.);
            float c=crack(w.xz*.16+n3(w*.5)*.5)*.8+crack(w.xz*.5+3.)*.3; float snow=smoothstep(.55,.8,fbm(w*.13));
            vec3 base=mix(vec3(.012,.07,.13),vec3(.05,.22,.32),n3(w*.2))+c*vec3(.18,.42,.5);
            vec3 col=mix(base,r,fr*(1.-snow*.75))+snow*vec3(.20,.25,.33);
            gl_FragColor=vec4(col,1.); }`,
      },
    });
    lake.rotation.x = -Math.PI / 2; lake.position.y = -0.05;
    scene.add(lake);
  }

  // Metal gates and a big ship, covered in panels, vents and pipes.
  const brushed = normalMap(256, (u, v) => noise3(u * 3, v * 256, 2) * 0.5 + noise3(u * 9, v * 128, 5) * 0.3, 1.2);
  brushed.repeat.set(1, 3);
  const metal = new THREE.MeshPhysicalMaterial({ color: '#aeb7c6', metalness: 0.95, roughness: 0.38, anisotropy: 0.85, normalMap: brushed, normalScale: new THREE.Vector2(0.3, 0.3) });
  const dark = new THREE.MeshStandardMaterial({ color: '#434a5a', metalness: 0.8, roughness: 0.5 });
  const greeble = (n, spot, k) => {
    const kinds = [
      new THREE.BoxGeometry(1, 1, 1),
      mergeGeometries([-0.36, -0.12, 0.12, 0.36].map((y) => new THREE.BoxGeometry(1, 0.13, 1.2).translate(0, y, 0)).concat(new THREE.BoxGeometry(1.1, 1.05, 0.7))),
      mergeGeometries([-0.3, 0, 0.3].map((y) => new THREE.CylinderGeometry(0.11, 0.11, 1.7, 7).rotateZ(Math.PI / 2).translate(0, y, 0.45))),
    ];
    return kinds.map((g, t) => {
      const count = Math.floor(n * [0.6, 0.22, 0.18][t]), mesh = new THREE.InstancedMesh(g, t === 0 ? metal : dark, count);
      for (let i = 0; i < count; i++) {
        const s = spot();
        scl.set(range(0.3, 1.5) * k, range(0.25, 1.1) * k, range(0.12, 0.5) * k);
        mesh.setMatrixAt(i, m4.compose(s.p, q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), s.n), scl));
        const c = range(0.5, 1.05); mesh.setColorAt(i, new THREE.Color(c, c, c * 1.05));
      }
      return mesh;
    });
  };
  const gates = [];
  const hues = ['#38e8ff', '#ff4fd0', '#ffb13b'];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(), R = 14.5;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(R, 1.25, 8, 44, Math.PI), metal); arch.scale.z = 1.5; arch.castShadow = true;
    const strip = new THREE.Mesh(new THREE.TorusGeometry(R - 1.22, 0.13, 6, 60, Math.PI), glow(hues[i], 4));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.2, 0.09, 6, 60, Math.PI), glow(hues[i], 3)); rim.position.z = 1.95;
    g.add(arch, strip, rim, ...greeble(230, () => {
      const a = range(0.02, Math.PI - 0.02), b = range(-0.5, Math.PI + 0.5);
      const n = new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b));
      return { n, p: new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0).add(n.clone().multiply(new THREE.Vector3(1.2, 1.2, 1.8))) };
    }, 1));
    g.position.set(0, -1, -75 - i * 165); scene.add(g); gates.push(g);
  }

  const ship = new THREE.Group();
  const hull = [[0, 0, 0, 15, 7, 78], [0, 5.5, 16, 9, 5, 36], [0, 9.5, 24, 5, 5, 12], [-11, -1, 22, 8, 5, 30], [11, -1, 22, 8, 5, 30], [0, 0, -44, 8, 4, 14]];
  for (const [x, y, z, w, h, l] of hull) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), metal); b.position.set(x, y, z); ship.add(b);
  }
  ship.add(...greeble([1500, 1000, 600, 350][tier], () => {
    const [x, y, z, w, h, l] = pick(hull), f = Math.floor(rnd() * 5);
    const n = new THREE.Vector3(...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]][f]);
    const p = new THREE.Vector3(range(-0.48, 0.48) * w, range(-0.46, 0.46) * h, range(-0.48, 0.48) * l);
    if (n.x) p.x = n.x * w / 2; if (n.y) p.y = n.y * h / 2; if (n.z) p.z = n.z * l / 2;
    return { n, p: p.add(new THREE.Vector3(x, y, z)) };
  }, 1.7));
  const eng = glow('#4fb8ff', 5);
  for (const [x, y, r] of [[-11, -1, 1.9], [11, -1, 1.9], [-3.4, 0, 2.3], [3.4, 0, 2.3]]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, 1.2, 20).rotateX(Math.PI / 2), eng); d.position.set(x, y, x * x > 100 ? 37.4 : 39.6); ship.add(d);
  }
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.22, 0.5), glow('#ffd9a0', 3), 160);
  for (let i = 0; i < 160; i++) lamps.setMatrixAt(i, m4.makeTranslation(pick([-1, 1]) * 7.65, pick([-1.6, 0.6, 1.9]), range(-36, 36)));
  ship.add(lamps);
  ship.traverse((o) => { o.layers.set(1); });
  scene.add(ship);

  return {
    rockGeo, rockMat, iceMat, iceGeo, metal, dark, brushed, greeble, ship,
    /** Moves everything that fell behind back to the front. */
    update(z, t) {
      const first = Math.floor(-z / CH_L) - 1;
      for (const m of chunks) if (m.userData.i < first) { fill(m, m.userData.i + CHUNKS); break; }
      for (const f of fields) for (let i = 0; i < f.z.length; i++) if (f.z[i] > z + 24) place(f, i, f.z[i] - SPAN);
      for (let i = 0; i < 90; i++) if (iceZ[i] > z + 24) placeIce(i, z - SPAN + rnd() * 40);
      for (const g of gates) if (g.position.z > z + 30) g.position.z -= 495;
      if (lake) lake.position.z = lakeZ(Math.max(0, Math.ceil((-z - 190 - LAKE_LEN * 1.35) / LAKE_EVERY)));
      ship.position.set(-62 + Math.sin(t * 0.05) * 14, 58 + Math.sin(t * 0.3) * 1.5, z - 190 - Math.sin(t * 0.07) * 40);
      ship.rotation.set(0.05, -0.3, Math.sin(t * 0.2) * 0.04 + 0.12);
    },
  };
}
