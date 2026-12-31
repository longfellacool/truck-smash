import * as THREE from 'three';

/** Snow and dust: positions are worked out entirely on the graphics chip. */
export function makeSnow(n) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); s[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, k: { value: 400 } },
    vertexShader: /* glsl */ `attribute float s; uniform float t,k; uniform vec3 c; varying float a; void main(){ vec3 B=vec3(70.,26.,90.);
      vec3 p=position*B+vec3(sin(t*.6+s*40.)*1.4+t*1.2,-t*(1.+s*1.6),t*2.); vec3 o=c+vec3(-35.,-2.,-78.); p=o+mod(p-o,B);
      vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(k*(.03+.05*s*s)/-v.z,1.,14.); a=smoothstep(90.,40.,-v.z)*smoothstep(1.,4.,-v.z)*(.3+.7*s); }`,
    fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.62,.8,1.)*smoothstep(.5,.1,d)*a*.8,1.); }',
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.layers.set(1);
  return o;
}

/** Dust, ice spray and sparks. Each puff is written once, then flies by itself on the GPU. */
export class Puffs {
  constructor(n) {
    this.n = n; this.i = 0;
    const g = this.g = new THREE.BufferGeometry();
    const at = (k, w) => { const a = new THREE.BufferAttribute(new Float32Array(n * w), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.p = at('position', 3); this.v = at('v', 3); this.c = at('c', 4); this.b = at('b', 4);
    this.b.array.fill(-99);
    const mk = (add) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { t: { value: 0 }, k: { value: 400 } }, defines: { ADD: add ? 1 : 0 },
      vertexShader: /* glsl */ `attribute vec3 v; attribute vec4 c,b; uniform float t,k; varying vec4 col; void main(){ float a=(t-b.x)/b.y; bool on=(c.a>.5)==(ADD==1)&&a>=0.&&a<1.;
        float s=t-b.x; vec3 p=position+v*(1.-exp(-s*1.6))/1.6; p.y-=b.w*s*s*.5; p.y=max(p.y,.03); vec4 w=viewMatrix*vec4(p,1.); gl_Position=on?projectionMatrix*w:vec4(2.,2.,2.,1.);
        gl_PointSize=clamp(k*b.z*(ADD==1?1.-a*.7:1.+a*3.5)/-w.z,1.,ADD==1?26.:120.); col=vec4(c.rgb,(1.-a)*(ADD==1?1.:.34)*smoothstep(ADD==1?3.:5.,ADD==1?8.:13.,-w.z)); }`,
      fragmentShader: 'varying vec4 col; void main(){ float d=length(gl_PointCoord-.5); float e=smoothstep(.5,ADD==1?.05:.0,d); gl_FragColor=ADD==1?vec4(col.rgb*e*col.a,1.):vec4(col.rgb,e*col.a); }',
    });
    this.meshes = [new THREE.Points(g, mk(false)), new THREE.Points(g, mk(true))];
    for (const m of this.meshes) { m.frustumCulled = false; m.layers.set(1); }
  }

  /** color may be brighter than 1 for sparks (add = true). */
  emit(x, y, z, vx, vy, vz, color, size, life, gravity, add, now) {
    const i = this.i; this.i = (i + 1) % this.n;
    this.p.setXYZ(i, x, y, z); this.v.setXYZ(i, vx, vy, vz); this.c.setXYZW(i, color.r, color.g, color.b, add ? 1 : 0); this.b.setXYZW(i, now, life, size, gravity);
    this.dirty = true;
  }

  update(t, k) {
    for (const m of this.meshes) { m.material.uniforms.t.value = t; m.material.uniforms.k.value = k; }
    if (this.dirty) for (const a of [this.p, this.v, this.c, this.b]) a.needsUpdate = true;
    this.dirty = false;
  }
}
