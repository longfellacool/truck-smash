import * as THREE from 'three';
import { SUN, SUN_COLOR, GLSL_NOISE } from './util.js';

/** Paints an HDR nebula once into a cube map: used as sky and as light. */
export function makeSky(renderer, size) {
  const mat = (sun) => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sun: { value: SUN }, sunCol: { value: SUN_COLOR }, disc: { value: sun } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `varying vec3 d; uniform vec3 sun,sunCol; uniform float disc; ${GLSL_NOISE}
      void main(){ vec3 r=normalize(d);
        vec3 q=r*2.2; float w=fbm(q+vec3(3.1)); float c=fbm(q*1.4+w*2.4);
        float cloud=smoothstep(.42,.86,c); float veins=pow(1.-abs(fbm(q*2.6+w*3.)*2.-1.),6.);
        vec3 col=vec3(.008,.012,.035);
        col+=cloud*mix(vec3(.10,.24,.75),vec3(.95,.18,.62),smoothstep(.35,.7,w))*1.15;
        col+=veins*cloud*vec3(1.5,.75,.45)*1.1;
        col+=pow(max(0.,1.-abs(r.y-.12)*2.2),3.)*vec3(.10,.20,.38)*.8;
        vec3 g=floor(r*170.); float s=h13(g); vec3 o=fract(r*170.)-.5;
        col+=step(.9965,s)*smoothstep(.42,.0,length(o))*mix(vec3(.7,.85,1.),vec3(1.,.8,.6),h13(g+3.))*(1.+9.*fract(s*7919.));
        float m=max(0.,dot(r,sun));
        col+=sunCol*(pow(m,14.)*.16+pow(m,160.)*.7+smoothstep(.9991,.9996,m)*disc);
        gl_FragColor=vec4(col,1.); }`,
  });
  const ball = new THREE.SphereGeometry(10, 32, 24);
  const all = [], bake = (px, disc) => {
    const rt = new THREE.WebGLCubeRenderTarget(px, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(ball, mat(disc)));
    new THREE.CubeCamera(1, 100, rt).update(renderer, s);
    all.push(rt); return rt.texture;
  };
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromCubemap(bake(128, 6)).texture;
  return { background: bake(size, 16), env, dispose: () => { all.forEach((t) => t.dispose()); env.dispose(); } };
}

/** A planet with a thin glowing shell of scattered light around it. */
export function makePlanet({ r, colors, bands, ring }) {
  const g = new THREE.Group();
  const light = new THREE.Vector3(0.8, 0.42, 0.42).normalize();
  const u = { sun: { value: light }, a: { value: new THREE.Color(colors[0]) }, b: { value: new THREE.Color(colors[1]) }, bands: { value: bands } };
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec3 n,p; void main(){ n=normalize(mat3(modelMatrix)*normal); p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `varying vec3 n,p; uniform vec3 sun,a,b; uniform float bands; ${GLSL_NOISE}
      void main(){ float t=fbm(vec3(p.x*3.,p.y*bands,p.z*3.)+fbm(p*5.)*.9);
        vec3 c=mix(a,b,smoothstep(.3,.7,t)); float l=dot(normalize(n),sun);
        gl_FragColor=vec4(c*(smoothstep(-.12,.7,l)*1.7+.012),1.); }`,
  })));
  // Ray-marched single scattering through a shell of air.
  const R = r * 1.13;
  g.add(new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { sun: { value: light }, center: { value: new THREE.Vector3() }, r: { value: r }, R: { value: R } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: /* glsl */ `varying vec3 w; uniform vec3 sun,center; uniform float r,R;
      vec2 hit(vec3 o,vec3 d,float k){ float b=dot(o,d),c=dot(o,o)-k*k,h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
      void main(){ vec3 o=cameraPosition-center,d=normalize(w-cameraPosition);
        vec2 e=hit(o,d,R),s=hit(o,d,r*.997); float a=max(e.x,0.),b=e.y; if(s.x>0.&&s.x<1e8) b=min(b,s.x);
        float H=(R-r)*.24,st=(b-a)/8.,view=0.; vec3 sum=vec3(0.); vec3 beta=vec3(.22,.52,1.25)/H*.42;
        for(int i=0;i<8;i++){ vec3 p=o+d*(a+st*(float(i)+.5)); float len=length(p),h=len-r,den=exp(-max(h,0.)/H)*st; view+=den;
          float mu=dot(p/len,sun); float lit=smoothstep(-.18,.22,mu); float path=den/st*H/max(mu+.25,.12);
          sum+=den*lit*exp(-beta*(view+path)); }
        float m=dot(d,sun); gl_FragColor=vec4(sum*beta*(.75*(1.+m*m)+.35)*1.5,1.); }`,
  })));
  if (ring) {
    const geo = new THREE.RingGeometry(r * 1.35, r * 2.2, 96, 1);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { r: { value: r } },
      vertexShader: 'varying float q; uniform float r; void main(){ q=length(position.xy)/r; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying float q; ${GLSL_NOISE} void main(){ float b=n3(vec3(q*38.,1.,1.))*.6+n3(vec3(q*9.,2.,1.))*.6;
        float e=smoothstep(1.35,1.42,q)*smoothstep(2.2,2.05,q); gl_FragColor=vec4(vec3(1.,.82,.62)*1.1,b*e*.75); }`,
    }));
    m.rotation.set(-1.25, 0.25, 0);
    g.add(m);
  }
  g.traverse((o) => o.layers.set(0));
  g.userData.shell = g.children[1].material.uniforms.center.value;
  return g;
}
