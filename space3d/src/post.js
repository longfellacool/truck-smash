import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { SUN, SUN_COLOR, GLSL_NOISE } from './util.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = 'float depthAt(vec2 u){ return texture2D(tDepth,u).r; } vec3 worldAt(vec2 u,float d){ vec4 p=invVP*vec4(u*2.-1.,d*2.-1.,1.); return p.xyz/p.w; }';

/** Everything between "3D scene" and "film picture". */
export class Post {
  constructor(renderer, scene, camera, tier) {
    Object.assign(this, { renderer, scene, camera, tier });
    const hf = { type: THREE.HalfFloatType };
    this.plain = false; this.makeMain(tier === 0 ? 4 : tier === 1 ? 2 : 0, THREE.UnsignedIntType);
    this.air = new THREE.WebGLRenderTarget(4, 4, hf);
    this.vel = new THREE.WebGLRenderTarget(4, 4, hf);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(64, 64), 0.17, 0.55, 1.3);
    // One super-bright pixel must never flood the whole screen with glow.
    const hp = this.bloom.materialHighPassFilter;
    if (!hp.fragmentShader.includes('65504.0')) throw new Error('bloom shader changed');
    hp.fragmentShader = hp.fragmentShader.replace('65504.0', '6.0');
    this.prevVP = new THREE.Matrix4(); this.VP = new THREE.Matrix4(); this.invVP = new THREE.Matrix4(); this.first = true;
    // Speed of each moving thing on screen.
    this.velMat = new THREE.ShaderMaterial({
      uniforms: { cur: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() }, tDepth: { value: this.main.depthTexture }, size: { value: new THREE.Vector2() } },
      vertexShader: 'uniform mat4 cur,prev; varying vec4 a,b; void main(){ vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\n a=cur*p; b=prev*p; gl_Position=a; }',
      fragmentShader: 'uniform sampler2D tDepth; uniform vec2 size; varying vec4 a,b; void main(){ if(texture2D(tDepth,gl_FragCoord.xy/size).r<gl_FragCoord.z-.0004) discard; gl_FragColor=vec4((a.xy/a.w-b.xy/b.w)*.5,0.,1.); }',
    });
    // Fog you can see light through, plus shafts streaming from the sun.
    this.airMat = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: this.main.depthTexture }, invVP: { value: this.invVP }, cam: { value: new THREE.Vector3() }, sun: { value: SUN }, sunC: { value: SUN_COLOR }, sunUV: { value: new THREE.Vector3() }, t: { value: 0 }, asp: { value: 2 }, fogK: { value: new THREE.Vector4(0.0062, 0.1, 1, 0.85) }, fogAmb: { value: new THREE.Color(0.08, 0.12, 0.288) } },
      vertexShader: VERT, defines: { STEPS: [12, 9, 6, 5][tier], RAYS: [26, 18, 12, 8][tier] },
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 invVP; uniform vec3 cam,sun,sunC,sunUV; uniform float t,asp; uniform vec4 fogK; uniform vec3 fogAmb; ${GLSL_NOISE} ${DEPTH}
        void main(){ float d=depthAt(vUv); vec3 w=worldAt(vUv,min(d,.99995)); vec3 r=w-cam; float L=length(r); r/=L; bool sky=d>.9999; float far=sky?320.:min(L,320.);
          float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          float st=far/float(STEPS),T=1.; vec3 S=vec3(0.); float m=max(0.,dot(r,sun)); float ph=.10+.55*pow(m,8.)+.22*pow(m,2.);
          vec3 lit=sunC*ph*fogK.z+fogAmb;
          for(int i=0;i<STEPS;i++){ vec3 p=cam+r*(st*(float(i)+jit)); float n=n3(p*vec3(.035,.09,.035)+vec3(t*.25,0.,t*.12));
            float den=fogK.x*exp(-max(p.y,0.)*fogK.y)*(.25+1.7*n*n); float a=1.-exp(-den*st); S+=T*a*lit; T*=1.-a; }
          float sh=0.; if(sunUV.z>0.){ vec2 dl=(sunUV.xy-vUv)/float(RAYS)*.92; vec2 u=vUv+dl*jit; float k=1.;
            for(int i=0;i<RAYS;i++){ float o=step(.9999,depthAt(clamp(u,0.,1.))); vec2 q=(u-sunUV.xy)*vec2(asp,1.); sh+=o*k*exp(-dot(q,q)*26.); k*=.965; u+=dl; } sh/=float(RAYS); }
          S+=sunC*sh*fogK.w*sunUV.z; gl_FragColor=vec4(S,T); }`,
    });
    this.outMat = new THREE.ShaderMaterial({
      uniforms: { tMain: { value: this.main.texture }, tDepth: { value: this.main.depthTexture }, tAir: { value: this.air.texture }, tVel: { value: this.vel.texture }, invVP: { value: this.invVP }, prevVP: { value: this.prevVP }, px: { value: new THREE.Vector2() }, blur: { value: 1 }, dtk: { value: 1 }, flash: { value: 0 }, expo: { value: 1.12 }, vig: { value: 0.75 }, t: { value: 0 } },
      vertexShader: VERT, defines: { BLUR: [11, 8, 6, 0][tier] },
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tMain,tDepth,tAir,tVel; uniform mat4 invVP,prevVP; uniform vec2 px; uniform float blur,dtk,flash,t,expo,vig; ${DEPTH}
        vec3 aces(vec3 c){ mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); mat3 b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
          c=a*(c*expo); c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(b*c,0.,1.); }
        void main(){ vec3 c=min(texture2D(tMain,vUv).rgb,vec3(24.));
          #if BLUR > 0
          vec4 o=texture2D(tVel,vUv); vec2 v; if(o.a>.5) v=o.xy; else { vec3 w=worldAt(vUv,min(depthAt(vUv),.9999)); vec4 p=prevVP*vec4(w,1.); v=vUv-(p.xy/p.w*.5+.5); }
          v*=blur*dtk; float l=length(v); v*=min(1.,.045/max(l,1e-5));
          if(l>.0008){ float n=1.,j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5;
            for(int i=0;i<BLUR;i++){ float k=(float(i)+.5+j)/float(BLUR)-.5; vec2 u=clamp(vUv+v*k,0.,1.); if(o.a<.5&&texture2D(tVel,u).a>.5) continue; c+=min(texture2D(tMain,u).rgb,vec3(24.)); n+=1.; } c/=n; }
          #endif
          vec4 a=(texture2D(tAir,vUv+px*vec2(1.5,.5))+texture2D(tAir,vUv+px*vec2(-1.5,-.5))+texture2D(tAir,vUv+px*vec2(.5,-1.5))+texture2D(tAir,vUv+px*vec2(-.5,1.5)))*.25;
          c=c*a.a+a.rgb; c+=flash*vec3(.9,.95,1.2);
          vec2 q=vUv-.5; c*=1.-dot(q,q)*vig; c=aces(c);
          c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
          c+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5)-.5)*.012;
          gl_FragColor=vec4(c,1.); }`,
    });
    this.quad = new FullScreenQuad();
  }

  makeMain(samples, depthType) {
    if (this.main) { this.main.depthTexture.dispose(); this.main.dispose(); }
    const m = this.main = new THREE.WebGLRenderTarget(this.w || 4, this.h || 4, { type: THREE.HalfFloatType, samples });
    m.depthTexture = new THREE.DepthTexture(this.w || 4, this.h || 4, depthType);
    for (const k of ['velMat', 'airMat', 'outMat']) if (this[k]) { const u = this[k].uniforms; u.tDepth.value = m.depthTexture; if (u.tMain) u.tMain.value = m.texture; }
  }

  /** Looks at the picture itself: is there really a world in it? */
  look() {
    const r = this.renderer, W = 24, H = 12, rt = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4);
    const mat = new THREE.ShaderMaterial({ uniforms: { a: { value: this.main.texture }, d: { value: this.main.depthTexture } }, vertexShader: VERT, depthTest: false,
      fragmentShader: 'varying vec2 vUv; uniform sampler2D a,d; void main(){ vec3 c=texture2D(a,vUv).rgb; gl_FragColor=vec4(clamp(dot(c,vec3(1.)),0.,1.),step(texture2D(d,vUv).r,.9999),step(.0001,texture2D(d,vUv).r),1.); }' });
    this.draw(mat, rt); r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    let color = 0, near = 0; for (let i = 0; i < px.length; i += 4) { if (px[i] > 5) color++; if (px[i + 1] > 128 && px[i + 2] > 128) near++; }
    mat.dispose(); rt.dispose(); r.setRenderTarget(null);
    return { color: color / (W * H), near: near / (W * H) };
  }

  /** Tries simpler and simpler ways to draw until one works on this phone. */
  settle() {
    const ways = [[this.main.samples, THREE.UnsignedIntType], [0, THREE.UnsignedIntType], [0, THREE.FloatType], [0, THREE.UnsignedShortType]], log = [];
    for (let i = 0; i < ways.length; i++) {
      if (i) this.makeMain(...ways[i]);
      this.first = true; this.render(1 / 60, 0, 0);
      const s = this.look(); log.push(`${ways[i][0]}/${ways[i][1]}: ${s.color.toFixed(2)} ${s.near.toFixed(2)}`);
      if (s.color > 0.12 && s.near > 0.2) return log.join(', ');
    }
    this.plain = true; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.1;
    return log.join(', ') + ' -> plain';
  }

  setSize(w, h) {
    this.w = w; this.h = h;
    this.main.setSize(w, h); this.bloom.setSize(w, h);
    this.air.setSize(Math.ceil(w * 0.4), Math.ceil(h * 0.4)); this.vel.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.velMat.uniforms.size.value.set(this.vel.width, this.vel.height);
    this.outMat.uniforms.px.value.set(1 / this.air.width, 1 / this.air.height);
  }

  /** Weather and film look for one place. */
  mood({ fog = [0.0062, 0.1, 1, 0.85], amb = [0.08, 0.12, 0.288], expo = 1.12, vig = 0.75, bloom = 0.17 } = {}) {
    this.airMat.uniforms.fogK.value.set(...fog); this.airMat.uniforms.fogAmb.value.setRGB(...amb);
    this.outMat.uniforms.expo.value = expo; this.outMat.uniforms.vig.value = vig; this.bloom.strength = bloom; this.renderer.toneMappingExposure = expo;
  }

  /** Marks something as moving, so it gets its own blur. */
  track(root) {
    root.traverse((o) => {
      if (!o.isMesh || o.userData.prev) return;
      o.userData.prev = new THREE.Matrix4(); o.userData.fresh = true; o.layers.enable(2);
      o.onBeforeRender = (r, s, c, g, m) => {
        if (m !== this.velMat) return;
        m.uniforms.cur.value.multiplyMatrices(this.VP, o.matrixWorld);
        m.uniforms.prev.value.multiplyMatrices(o.userData.fresh ? this.VP : this.prevVP, o.userData.fresh ? o.matrixWorld : o.userData.prev);
        m.uniformsNeedUpdate = true; o.userData.prev.copy(o.matrixWorld); o.userData.fresh = false;
      };
    });
  }

  /** Draws a new place a few things at a time, so loading never freezes the phone. */
  async warm(breathe) {
    const { renderer: r, scene, camera } = this, all = []; camera.updateMatrixWorld();
    scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { all.push([o, o.layers.mask]); o.layers.mask = 0; } });
    for (let i = 0; i < all.length; i += 6) {
      for (const [o, m] of all.slice(i, i + 6)) o.layers.mask = m;
      r.setRenderTarget(this.plain ? null : this.main); r.render(scene, camera); r.setRenderTarget(null);
      for (const [o] of all.slice(i, i + 6)) o.layers.mask = 0;
      await breathe();
    }
    for (const [o, m] of all) o.layers.mask = m;
    this.first = true;
  }

  draw(tex, target) { this.quad.material = tex; this.renderer.setRenderTarget(target); this.quad.render(this.renderer); }

  render(dt, t, flash) {
    const { renderer: r, scene, camera } = this;
    camera.updateMatrixWorld();
    this.VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.invVP.copy(this.VP).invert();
    if (this.plain) { r.setRenderTarget(null); r.render(scene, camera); return; }
    if (this.first) { this.prevVP.copy(this.VP); this.first = false; }
    r.setRenderTarget(this.main); r.render(scene, camera);
    if (this.tier < 3) {
      const bg = scene.background, mask = camera.layers.mask;
      scene.background = null; scene.overrideMaterial = this.velMat; camera.layers.set(2); r.shadowMap.autoUpdate = false;
      r.setRenderTarget(this.vel); r.setClearColor(0, 0); r.clear(); r.render(scene, camera);
      scene.background = bg; scene.overrideMaterial = null; camera.layers.mask = mask; r.shadowMap.autoUpdate = true;
    }
    const s = SUN.clone().multiplyScalar(1000).add(camera.position).project(camera), a = this.airMat.uniforms;
    const front = SUN.dot(camera.getWorldDirection(new THREE.Vector3()));
    a.sunUV.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, THREE.MathUtils.smoothstep(front, 0.35, 0.75)); a.cam.value.copy(camera.position); a.t.value = t; a.asp.value = camera.aspect;
    this.draw(this.airMat, this.air);
    r.autoClear = false; this.bloom.render(r, null, this.main, dt, false); r.autoClear = true;
    const o = this.outMat.uniforms; o.t.value = t % 10; o.flash.value = flash; o.dtk.value = Math.min(1.5, 1 / 60 / Math.max(dt, 0.004)) * 1.1;
    this.draw(this.outMat, null);
    this.prevVP.copy(this.VP);
  }

  dispose() { for (const k of ['main', 'air', 'vel', 'bloom', 'velMat', 'airMat', 'outMat', 'quad']) this[k].dispose(); this.main.depthTexture.dispose(); }
}
