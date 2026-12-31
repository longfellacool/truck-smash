import * as THREE from 'three';
import { SUN, SUN_COLOR, GLSL_NOISE } from './util.js';

const FIELDS = {
  // Bright afternoon with soft clouds.
  day: `vec3 z=vec3(.12,.30,.78),h=vec3(.62,.76,.92); float y=max(r.y,0.); vec3 c=mix(h,z,pow(y,.55))*1.05;
    if(r.y>0.){ vec2 q=r.xz/(r.y+.16)*1.5; float a=fbm(vec3(q,1.)),b=fbm(vec3(q*2.3+a,4.)); float k=smoothstep(.47,.74,a*.75+b*.35)*smoothstep(.0,.16,r.y); float lit=.72+.5*smoothstep(.3,.75,b)+.6*pow(max(dot(r,sun),0.),6.); c=mix(c,vec3(1.02,1.,.98)*lit,k*.92); }
    else c=mix(h*.8,vec3(.20,.15,.10),smoothstep(0.,-.12,r.y)); float m=max(dot(r,sun),0.); c+=sunCol*(pow(m,10.)*.16+pow(m,220.)*1.4+smoothstep(.9993,.9997,m)*disc);`,
  // Photo studio: big soft light panels, so paint and chrome gleam.
  studio: `vec3 c=mix(vec3(.05,.055,.07),vec3(.16,.17,.2),smoothstep(-.3,.9,r.y)); vec3 a=abs(r); vec2 q=r.xz/max(r.y,.001);
    if(r.y>.15){ c+=3.2*smoothstep(.62,.55,abs(q.x))*smoothstep(1.9,1.8,abs(q.y)); c+=1.6*smoothstep(.25,.2,abs(abs(q.x)-1.5))*smoothstep(2.6,2.5,abs(q.y)); }
    vec2 w=r.zy/max(abs(r.x),.001); c+=vec3(1.5,1.6,1.8)*smoothstep(.75,.7,abs(w.x))*smoothstep(.12,.16,w.y)*smoothstep(.7,.64,w.y); vec2 v=r.xy/max(abs(r.z),.001); c+=vec3(1.8,1.5,1.2)*smoothstep(.12,.09,abs(abs(v.x)-.7))*smoothstep(-.1,0.,v.y)*smoothstep(.95,.9,v.y); c*=r.y<-.05?.35:1.;`,
  // Night arena: dark stands and a ring of floodlights.
  arena: `vec3 c=mix(vec3(.035,.03,.10),vec3(.004,.005,.02),smoothstep(-.05,.7,r.y)); float an=atan(r.x,r.z); vec2 g=vec2(fract(an*6./3.14159)-.5,(r.y-.42)*6.); c+=vec3(6.,6.4,7.)*smoothstep(.22,.12,max(abs(g.x),abs(g.y)*.8)); c+=vec3(.30,.08,.35)*exp(-abs(r.y-.12)*9.)*.6; if(r.y<0.) c=vec3(.06,.045,.035);`,
};

/** Paints an HDR surrounding once; it lights the scene and shows in reflections. */
export function makeField(renderer, kind, size, light = SUN_COLOR) {
  const mat = (disc) => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN }, sunCol: { value: light }, disc: { value: disc } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun,sunCol; uniform float disc; ${GLSL_NOISE} void main(){ vec3 r=normalize(d); ${FIELDS[kind]} gl_FragColor=vec4(c,1.); }`,
  });
  const ball = new THREE.SphereGeometry(10, 32, 24);
  const shoot = (px, disc) => { const rt = new THREE.WebGLCubeRenderTarget(px, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), s = new THREE.Scene(); s.add(new THREE.Mesh(ball, mat(disc))); new THREE.CubeCamera(1, 100, rt).update(renderer, s); return rt; };
  const pm = new THREE.PMREMGenerator(renderer), a = shoot(128, 5), env = pm.fromCubemap(a.texture), bg = shoot(size, 14); a.dispose(); pm.dispose();
  return { background: bg.texture, env: env.texture, dispose() { bg.dispose(); env.dispose(); } };
}
