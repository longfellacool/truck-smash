import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// Every surface is a small recipe: colour, height, roughness and metal at a
// point. The graphics chip bakes each recipe into a full set of PBR maps.
const LIB = /* glsl */ `
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float tn(vec2 p,float w){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); 
  float a=h2(mod(i,w)),b=h2(mod(i+vec2(1,0),w)),c=h2(mod(i+vec2(0,1),w)),d=h2(mod(i+1.,w)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float tf(vec2 u,float w){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*tn(u*w,w); w*=2.; a*=.5; } return s; }
vec3 cell(vec2 p,float w){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),k=mod(i+g,w); vec2 o=vec2(h2(k),h2(k+17.)); float d=length(g+o*.8+.1-f); if(d<a){b=a;a=d;id=h2(k+5.);} else if(d<b)b=d; } return vec3(a,b,id); }
float box(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float star(vec2 p,float r){ float a=atan(p.x,p.y),s=6.28318/5.; a=mod(a+s*.5,s)-s*.5; vec2 q=length(p)*vec2(cos(a),abs(sin(a))); return dot(q-vec2(r*.42,.0)*1.,vec2(.59,.81))-r*.1; }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
`;

const quad = new FullScreenQuad();

/** recipe: GLSL body that sets c (colour), h (height), r (rough), m (metal), e (glow), ao at uv u. */
export function bake(renderer, recipe, { w = 512, h = w, strength = 2, uniforms = {}, glow = false } = {}) {
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { px: { value: new THREE.Vector2(1 / w, 1 / h) }, k: { value: strength }, pass: { value: 0 }, ...uniforms },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform vec2 px; uniform float k; uniform int pass; ${Object.entries(uniforms).map(([n, u]) => `uniform ${u.value.isColor ? 'vec3' : 'float'} ${n};`).join(' ')} ${LIB}
      void surf(vec2 u,out vec3 c,out float h,out float r,out float m,out vec3 e,out float ao){ c=vec3(.5); h=0.; r=.6; m=0.; e=vec3(0.); ao=1.; ${recipe} }
      void main(){ vec3 c,e; float h,r,m,ao; surf(vUv,c,h,r,m,e,ao);
        if(pass==0) gl_FragColor=vec4(c,1.); else if(pass==2) gl_FragColor=vec4(ao,clamp(r,.03,1.),m,1.); else if(pass==3) gl_FragColor=vec4(e,1.);
        else { float x,y,q; vec3 z; surf(vUv+vec2(px.x,0.),z,x,q,q,z,q); surf(vUv+vec2(0.,px.y),z,y,q,q,z,q); vec3 n=normalize(vec3((h-x)*k/px.x*.02,(h-y)*k/px.y*.02,1.)); gl_FragColor=vec4(n*.5+.5,1.); } }`,
  });
  const old = renderer.getRenderTarget(), out = [];
  for (const pass of glow ? [0, 1, 2, 3] : [0, 1, 2]) {
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, colorSpace: pass === 0 || pass === 3 ? THREE.SRGBColorSpace : THREE.NoColorSpace });
    mat.uniforms.pass.value = pass; quad.material = mat; renderer.setRenderTarget(rt); quad.render(renderer); out.push(rt);
  }
  renderer.setRenderTarget(old); mat.dispose();
  const [a, n, o, g] = out;
  return { map: a.texture, normalMap: n.texture, orm: o.texture, glow: g && g.texture, dispose: () => out.forEach((t) => t.dispose()) };
}

const RECIPES = {
  dirt: [`float a=tf(u,5.),b=tf(u+.3,22.); vec3 s=cell(u*26.,26.); float peb=smoothstep(.32,.18,s.x)*step(.72,s.z); vec3 s2=cell(u*60.,60.); float grit=smoothstep(.4,.2,s2.x)*step(.6,s2.z);
    float rut=sin(u.x*6.2832*2.)*.5+.5; h=a*.55+b*.35+peb*.34+grit*.1; c=mix(lin(vec3(.36,.24,.16)),lin(vec3(.64,.47,.33)),a*.7+b*.4); c=mix(c,lin(vec3(.62,.56,.5))*(.6+.6*s.z),peb*.8); r=.93-.1*peb; ao=.6+.4*smoothstep(.2,.7,a+peb*.3);`, 1024, 1.6],
  mud: [`float a=tf(u,4.),b=tf(u+.5,12.); h=a*.8+b*.25; float wet=smoothstep(.52,.4,a); c=mix(lin(vec3(.30,.19,.11)),lin(vec3(.17,.10,.06)),wet); r=mix(.6,.08,wet); h=max(h,.42);`, 512, 2.2],
  grass: [`float a=tf(u,6.),b=tn(u*vec2(90.,220.),220.)*tn(u*vec2(200.,70.),200.); h=a*.4+b*.6; c=mix(lin(vec3(.20,.31,.10)),lin(vec3(.47,.58,.22)),a*.6+b*.7); r=.95; ao=.55+.45*b;`, 512, 1.8],
  rubber: [`float a=tf(u,12.); h=a*.12+tn(u*180.,180.)*.08; c=vec3(.018,.018,.02)*(1.+a); r=.72+.2*a; float d=smoothstep(.45,.75,tf(u+.2,5.)); c=mix(c,vec3(.075,.06,.048),d*.5);`, 256, 1],
  steel: [`float a=tn(u*vec2(4.,256.),256.),b=tf(u,8.); h=a*.12; c=vec3(.56,.58,.62)*(.8+.25*b); r=.24+.2*a+.12*b; m=1.; float s=smoothstep(.72,.8,tn(u*vec2(120.,3.)+b*3.,120.)); r+=s*.12;`, 512, 0.8],
  dark: [`float b=tf(u,9.),g=tn(u*160.,160.); h=g*.18+b*.1; c=vec3(.035,.038,.045)*(.8+.5*b); r=.5+.25*b; m=.55; float w=smoothstep(.62,.72,tf(u+.4,7.)); c=mix(c,vec3(.22,.21,.2),w*.35); r-=w*.12;`, 256, 1],
  rust: [`float a=tf(u,6.),b=tf(u+.37,18.); float q=smoothstep(.36,.6,a*.7+b*.4); h=b*.4*q; c=mix(lin(vec3(.36,.36,.37)),mix(lin(vec3(.33,.13,.06)),lin(vec3(.72,.34,.13)),b),q); r=mix(.42,.95,q); m=mix(.9,.1,q);`, 512, 1.8],
  plate: [`vec2 p=u*10.,i=floor(p),f=fract(p)-.5; float t=mod(i.x+i.y,2.)<.5?.785:-.785; f=mat2(cos(t),-sin(t),sin(t),cos(t))*f; float d=length(f*vec2(1.,3.6))-.4; float b=smoothstep(.06,-.1,d); h=b*.5; float n=tf(u,9.); c=vec3(.5,.52,.55)*(.65+.4*b+.2*n); r=.45-.18*b+.2*n; m=1.;`, 512, 1.6],
  concrete: [`float a=tf(u,5.),b=tf(u+.2,30.); h=a*.2+b*.12; c=vec3(.24,.24,.25)*(.65+.7*a); r=.55+.35*b; float st=smoothstep(.55,.42,a); r-=st*.32; c*=1.-st*.3;`, 512, 1],
  tiles: [`vec2 p=u*vec2(8.,8.),f=abs(fract(p)-.5); float g=smoothstep(.485,.46,max(f.x,f.y)),n=tf(u,7.),id=h2(floor(p)); h=g*.5+n*.03; c=mix(vec3(.13,.14,.15),mix(vec3(.50,.72,.78),vec3(.62,.82,.86),id)*(.8+.2*n),g); r=mix(.9,.12+.12*n,g); ao=.55+.45*g;`, 512, 1.8],
  wood: [`float i=floor(u.y*5.),y=fract(u.y*5.); float g=tf(vec2(u.x*.25+h2(vec2(i,3.)),u.y),16.),ring=.5+.5*sin(g*60.+u.y*40.); float s=smoothstep(.0,.04,y)*smoothstep(1.,.96,y); h=s*.5+ring*.07; c=mix(lin(vec3(.40,.26,.15)),lin(vec3(.70,.50,.31)),ring*.4+g*.6)*(.75+.4*h2(vec2(i,1.)))*(.4+.6*s); r=.8;`, 512, 1.6],
  junk: [`float a=tf(u,4.),b=tf(u+.3,20.); float q=smoothstep(.50,.60,a*.75+b*.3); vec3 P=vec3(.62); h=b*.12*q-(q>.02&&q<.5?.05:0.); c=mix(P*(.75+.35*b),mix(lin(vec3(.35,.14,.07)),lin(vec3(.62,.30,.12)),b),q); r=mix(.42+.2*b,.95,q); m=mix(.1,.15,q);`, 512, 1.6],
  bark: [`float a=tf(u*vec2(1.,1.),8.); h=a; c=mix(lin(vec3(.25,.17,.11)),lin(vec3(.45,.33,.22)),a); r=.95;`, 128, 3],
};
const cache = new Map(); let shrink = 0;
/** Lighter phones get half-size materials. */
export const materialSize = (tier) => { shrink = tier > 1 ? 1 : 0; };


/** A real-world material by name, with its own PBR maps. */
export function pbr(renderer, name, { repeat = 1, color = '#ffffff', physical = false, ...rest } = {}) {
  let t = cache.get(name + repeat);
  if (!t) {
    let src = cache.get(name);
    if (!src) { const [g, w, strength] = RECIPES[name]; src = bake(renderer, g, { w: w >> shrink, strength }); cache.set(name, src); }
    // The same picture on the graphics chip, used at another size.
    t = {}; for (const k of ['map', 'normalMap', 'orm']) { const q = t[k] = src[k].clone(); q.isRenderTargetTexture = true; Object.assign(renderer.properties.get(q), renderer.properties.get(src[k])); q.repeat.setScalar(repeat); }
    cache.set(name + repeat, t);
  }
  const M = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new M({ map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm, roughness: 1, metalness: 1, color, ...rest });
  m.userData.keep = true;
  return m;
}

/** Gives any shape sensible texture coordinates, in metres. */
export function boxUV(g, scale = 1) {
  if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i));
    const [a, b] = x > y && x > z ? [p.getZ(i), p.getY(i)] : y > z ? [p.getZ(i), p.getX(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = a * scale; uv[i * 2 + 1] = b * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ------------------------------------------------------------- truck skins
// p is in metres along the truck: x runs nose to tail, y runs from the sills
// up over the roof and hood.
const S = {
  0: 'c=A; float f=h2(floor(u*vec2(900.,450.))); c*=.92+.16*f; r=.32; m=.35;', // metal-flake paint
  1: 'float t=fract((p.x+p.y*.7)*.42)*6.; vec3 K[6]; K[0]=vec3(.85,.03,.03);K[1]=vec3(1.,.28,.01);K[2]=vec3(1.,.75,.02);K[3]=vec3(.05,.55,.08);K[4]=vec3(.02,.22,.85);K[5]=vec3(.32,.03,.6); int i=int(t); c=K[i]; float q=fract(t); c=mix(c,vec3(1.),smoothstep(.95,.97,q)*.9); r=.28; m=.2;',
  2: 'vec3 v=cell(p*2.6+tf(u,5.)*.8,64.); float k=smoothstep(.16,.02,v.y-v.x),n=tf(u+.2,14.); h=(1.-k)*.5+n*.25; c=mix(vec3(.022,.018,.018)*(1.+n*2.),vec3(.4,.03,0.),k); r=.85; e=mix(vec3(.9,.06,0.),vec3(1.,.55,.08),smoothstep(.4,1.,k))*k; over=0.;',
  3: 'float w=p.x*2.6+sin(p.y*3.)*.45+tf(u,6.)*1.3; float t=abs(fract(w)-.5)*2.; float k=smoothstep(.62,.68,t+abs(p.y-1.3)*.16-.1); c=mix(A,B,k); r=.3; m=.15;',
  4: 'vec3 v=cell(p*3.4,64.); float k=smoothstep(.34+.12*v.z,.31+.12*v.z,v.x); c=mix(A,B,k); r=.3; m=.15;',
  5: 'vec2 g=p*1.9,i=floor(g),f=fract(g)-.5; f+=(vec2(h2(i),h2(i+9.))-.5)*.35; float a=h2(i+3.)*6.; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f; float k=smoothstep(.02,.0,star(f,.36)); c=mix(A,B,k); r=mix(.3,.18,k); m=mix(.2,.8,k);',
  6: 'vec2 g=p*26.,i=floor(g),f=fract(g); float t=mod(i.x+floor(i.y),4.); bool v=t<2.; float b=v?sin(f.x*3.14):sin(f.y*3.14); h=b*.05; c=vec3(.004)+vec3(.022)*b*(v?1.:.4); c+=A*.012; r=v?.4:.6; m=0.;',
  7: 'float a=tf(u*vec2(1.,.5)+.1,7.),b=tf(u*vec2(1.,.5)+.6,9.); c=lin(vec3(.45,.47,.28)); c=mix(c,lin(vec3(.23,.29,.15)),smoothstep(.49,.5,a)); c=mix(c,lin(vec3(.35,.24,.15)),smoothstep(.55,.56,b)); c=mix(c,vec3(.02),smoothstep(.62,.63,a*.6+b*.5)); r=.75; over=.4;',
  8: 'float x=p.x-.5,n=tf(vec2(u.x*1.2,u.y*2.4),9.); float t=x*.62+abs(fract(p.y*1.55+n*.5)-.5)*2.2-n*1.1; float a=smoothstep(1.25,1.2,t),b=smoothstep(.85,.6,t),d=smoothstep(.45,.1,t); c=mix(A,vec3(.75,.04,.01),a); c=mix(c,vec3(1.,.3,.01),b); c=mix(c,vec3(1.,.8,.08),d); float ln=smoothstep(.05,.0,abs(t-1.22)); c=mix(c,vec3(.9),ln*.6); r=.25; m=.25;',
  9: 'vec2 g=p*vec2(3.6,5.); g.x+=mod(floor(g.y),2.)*.5; vec2 f=fract(g)-.5,i=floor(g); float d=length(f*vec2(1.,1.15)+vec2(0.,-.12)); h=smoothstep(.62,.1,d)*.8; c=A*(.45+.9*h)*(.8+.4*h2(i)); c=mix(c,B*.6,smoothstep(1.,.3,p.y)*.35); r=.38+.3*(1.-h); m=.12; ao=.5+.5*h;',
  10: 'float a=tf(u*vec2(2.,1.),6.),b=tf(u*vec2(2.,1.)+.37,22.); float q=smoothstep(.47,.56,a*.75+b*.3+smoothstep(.9,.1,p.y)*.12); h=b*.3*q-smoothstep(.0,.3,q)*smoothstep(.6,.3,q)*.2; c=mix(A*(.55+.4*b),mix(lin(vec3(.30,.12,.06)),lin(vec3(.70,.33,.13)),b),q); r=mix(.55,.96,q); m=mix(.15,.1,q); over=.2;',
  11: 'float a=tf(u*vec2(2.,1.)+.1,5.),b=tf(u*vec2(2.,1.)+a*.6,8.); c=mix(vec3(.004,.006,.03),vec3(.10,.015,.22),smoothstep(.35,.6,a)); c+=vec3(.55,.05,.32)*pow(smoothstep(.45,.75,b),2.); c+=vec3(.02,.25,.6)*pow(smoothstep(.5,.8,1.-b),2.)*.7; vec3 s=cell(p*13.,512.); float k=smoothstep(.09,.0,s.x)*step(.55,s.z); c+=k; e=vec3(.8,.9,1.)*k+vec3(.25,.02,.2)*smoothstep(.5,.75,b)*.3; r=.2; m=.3;',
  12: 'float n=tf(u,6.); c=vec3(.78,.8,.84); r=.05+.05*n; m=1.;',
  13: 'float n=tf(u,6.),f=h2(floor(u*vec2(700.,350.))); c=vec3(.95,.60,.16)*(.94+.12*f); r=.14+.1*n; m=1.;',
};
export const SKIN_COUNT = 14;
/** Clear lacquer on top: glossy skins get it, rust and lava don't. */
const COAT = { 2: 0, 6: 1, 7: 0.1, 10: 0.05, 12: 0, 13: 0.3 };

const SKIN_WRAP = /* glsl */ `vec2 p=u*vec2(7.2,3.6); float over=1.; `;
const SKIN_END = /* glsl */ `
  // Panel gaps, rivets, scratches and road grime make it read as a real truck.
  float side=smoothstep(2.35,2.3,p.y); float g=0.;
  float zz=p.x-3.7; // metres from the middle, nose is negative
  g=max(g,smoothstep(.016,.007,abs(zz+.03))*step(.75,p.y)*side); g=max(g,smoothstep(.016,.007,abs(zz+1.12))*step(.95,p.y)*step(p.y,1.72));
  g=max(g,smoothstep(.014,.006,abs(p.y-.83))*step(-1.12,zz)*step(zz,-.03)); g=max(g,smoothstep(.014,.006,abs(p.y-1.42))*step(.2,zz)*step(zz,2.6)*.8);
  h-=g*.5; ao*=1.-g*.8; c*=1.-g*.75;
  vec2 rv=vec2(fract(zz*5.)-.5,(p.y-1.55)*5.); float rr=smoothstep(.16,.08,length(rv))*step(.2,zz)*step(zz,2.6); h+=rr*.25;
  float sc=smoothstep(.80,.86,tn(vec2(u.x*14.+u.y*9.,u.y*420.),4096.))*smoothstep(.5,.65,tf(u+.7,5.)); r=mix(r,min(1.,r+.25),sc*over); c=mix(c,c*1.25+.02,sc*.25*over);
  float gr=smoothstep(.75,.0,p.y)*tf(u*vec2(2.,1.)+.33,10.); c=mix(c,vec3(.13,.095,.065),gr*.5*over); r=mix(r,.9,gr*.6*over);
`;

export function skinMaps(renderer, skin, color, accent, w = 1024) {
  return bake(renderer, SKIN_WRAP + '{' + S[skin] + '}' + SKIN_END, { w, h: w / 2, strength: 1.5, glow: skin === 2 || skin === 11, uniforms: { A: { value: new THREE.Color(color) }, B: { value: new THREE.Color(accent) } } });
}

export function skinMaterial(maps, skin) {
  const coat = COAT[skin] ?? 1;
  return new THREE.MeshPhysicalMaterial({
    map: maps.map, normalMap: maps.normalMap, roughnessMap: maps.orm, metalnessMap: maps.orm, aoMap: maps.orm, roughness: 1, metalness: 1,
    clearcoat: coat, clearcoatRoughness: 0.06, envMapIntensity: 1.1, ...(maps.glow ? { emissiveMap: maps.glow, emissive: new THREE.Color(skin === 2 ? 2.6 : 0.8, skin === 2 ? 2.6 : 0.8, skin === 2 ? 2.6 : 0.8) } : {}),
  });
}

/** Cuts wide triangles along the truck's centre line, so the wrap can fold there. */
function splitMiddle(g) {
  const P = g.attributes.position, N = g.attributes.normal, pos = [], nor = [];
  const v = (i) => [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)], add = (...l) => { for (const q of l) { pos.push(q[0], q[1], q[2]); nor.push(q[3], q[4], q[5]); } };
  const cut = (a, b) => { const t = a[0] / (a[0] - b[0]); return a.map((k, i) => k + (b[i] - k) * t); };
  for (let i = 0; i < P.count; i += 3) {
    const t = [v(i), v(i + 1), v(i + 2)], s = t.map((q) => Math.sign(Math.abs(q[0]) < 1e-5 ? 0 : q[0]));
    if (!(s.includes(1) && s.includes(-1))) { add(...t); continue; }
    if (s.includes(0)) { const k = s.indexOf(0), a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m = cut(b, c); add(a, b, m, a, m, c); continue; }
    const k = s.findIndex((q, j) => s[(j + 1) % 3] === s[(j + 2) % 3]), a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m = cut(a, b), n = cut(a, c); add(a, m, n, m, b, c, m, c, n);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return o;
}

/** Unrolls the truck body like a sheet of vinyl wrap, so skins never smear. */
export function wrapUV(g) {
  g = splitMiddle(g.index ? g.toNonIndexed() : g);
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i), nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = n.getZ(i);
    let a = z + 3.7, b = y - 1.0 + (1.2 - x);
    if (Math.abs(nz) > nx && Math.abs(nz) > ny * 1.4) { a = z + 3.7 + Math.sign(nz) * (1.2 - x); b = y - 1.0; }
    uv[i * 2] = a / 7.2; uv[i * 2 + 1] = b / 3.6;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
