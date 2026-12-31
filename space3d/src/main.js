import { materialSize, pbr } from './pbr.js';
import { makeThumbs } from './thumbs.js';
import * as THREE from 'three';
import { Post } from './post.js';
import { space } from './space.js';
import { build } from './build3.js';
import { smash } from './smash.js';
import { wash } from './wash.js';
import { show } from './show.js';
import { garage, lookOf } from './garage.js';

const $ = (id) => document.getElementById(id), MODES = { space, build, smash, wash, show, garage };
const tell = (kind, a = '', b = '') => { if (window.Game) window.Game.postMessage(JSON.stringify([kind, a, b])); };
const sfx = (n, v = 1) => tell('sfx', n, v);

const SVG = { up: '<path d="M12 20V4M5 11l7-7 7 7"/>', home: '<path d="M3 11.5 12 4l9 7.5M6 10v10h12V10"/>', again: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5"/>', next: '<path d="M4 12h16M13 5l7 7-7 7"/>', wash: '<path d="M4 17v-4l2-5h12l2 5v4zM4 13h16M7.5 17v2M16.5 17v2M8 4.6V3M12 4.6V3M16 4.6V3"/>' };
const svg = (n) => `<svg viewBox="0 0 24 24">${SVG[n]}</svg>`;
/** Buttons and words on top of the 3D picture. */
const ui = {
  clear() { $('ctl').innerHTML = ''; $('panel').className = ''; $('panel').innerHTML = ''; ui.hand(null); },
  reset() { ui.clear(); for (const i of ['stars', 'steps', 'bar', 'count', 'end', 'name', 'slots', 'toys']) { $(i).innerHTML = ''; $(i).className = ''; } $('big').className = ''; $('mud').className = ''; },
  btn({ id, text, svg: s, color, side, size, down, up }) { const old = $('b-' + id); if (old) old.remove(); const b = document.createElement('button'); b.id = 'b-' + id; b.className = side; b.style.cssText = `--s:${size};background:${color}`; b.innerHTML = s ? svg(s) : text; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); down(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { if (!b.classList.contains('down')) return; b.classList.remove('down'); if (up) up(); }); $('ctl').append(b); return b; },
  stars(n, of) { const s = $('stars'); s.className = 'show'; if (s.children.length !== of) s.innerHTML = '<i>★</i>'.repeat(of); [...s.children].forEach((e, i) => e.classList.toggle('on', i < n)); },
  steps(n) { $('steps').className = 'show'; $('steps').innerHTML = ['🧩', '🔧', '🎨', '💥'].map((s, i) => `<i class="${i < n ? 'done' : i === n ? 'on' : ''}">${i < n ? '✓' : s}</i>`).join(''); },
  bar(k) { const b = $('bar'); if (b.className !== 'show') { b.className = 'show'; b.innerHTML = '<u></u>'; } b.firstChild.style.width = (k * 100).toFixed(1) + '%'; },
  count(n) { $('count').className = 'show'; $('count').textContent = `🚗 ${n}`; $('count').classList.remove('hit'); void $('count').offsetWidth; if (n) $('count').classList.add('hit'); },
  big(t, ms) { $('big').textContent = t; $('big').className = 'show' + ($('panel').classList.contains('show') ? ' side' : ''); clearTimeout(ui.bt); ui.bt = setTimeout(() => { $('big').className = ''; }, ms); },
  pop(t) { const e = document.createElement('div'); e.className = 'pop'; e.textContent = t; e.style.left = 30 + Math.random() * 40 + '%'; $('pops').replaceChildren(e); setTimeout(() => e.remove(), 1000); },
  mud() { const m = $('mud'); m.innerHTML = Array.from({ length: 9 }, () => {
    const s = 9 + Math.random() * 20, n = 26, q = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = 24 + Math.random() * 9 + (i % 4 === 0 ? Math.random() * 17 : 0); q.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]); }
    const mid = (a, b) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`, d = 'M' + mid(q[n - 1], q[0]) + q.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, q[(i + 1) % n])}`).join(''), dots = Array.from({ length: 5 }, () => { const a = Math.random() * 6.283, r = 38 + Math.random() * 10; return `<circle cx="${50 + Math.cos(a) * r}" cy="${50 + Math.sin(a) * r}" r="${1 + Math.random() * 3.4}"/>`; }).join('');
    return `<svg viewBox="0 0 100 100" style="left:${Math.random() * 100 - 6}%;top:${Math.random() * 95 - 12}%;width:${s}vh"><g fill="#2c180b"><path d="${d}"/>${dots}</g><path d="${d}" fill="#53331b" transform="translate(5 3) scale(.88)"/><ellipse cx="40" cy="36" rx="9" ry="4.5" fill="#a5835f" opacity=".5" transform="rotate(-28 40 36)"/></svg>`;
  }).join(''); m.className = ''; void m.offsetWidth; m.className = 'show'; },
  hand(p) { const h = $('hint'); if (!p) { if (h.className) h.className = ''; return; } let x, y; if (typeof p === 'string') { const b = $('b-' + p); if (!b) { h.className = ''; return; } const r = b.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height * 0.55; } else { x = (p.x + 1) / 2 * innerWidth; y = (1 - p.y) / 2 * innerHeight; } h.style.transform = `translate(${x - 24}px,${y - 4 + Math.sin(performance.now() / 160) * 7}px)`; h.className = 'show'; },
  panel(html, tap, cls = '') { const p = $('panel'); p.className = 'show ' + cls; p.innerHTML = html; p.onpointerdown = (e) => { e.stopPropagation(); }; p.onclick = (e) => { const b = e.target.closest('b'); if (b) tap(b.dataset, b); }; },
  mark(sel, el) { document.querySelectorAll(sel).forEach((e) => e.classList.toggle('on', e === el)); },
  slots(colors, on, tap) { $('slots').className = 'show'; $('slots').innerHTML = colors.map((c, i) => `<b class="${i === on ? 'on' : ''}" style="background:${c}">${i + 1}</b>`).join(''); [...$('slots').children].forEach((b, i) => { b.onclick = () => tap(i); }); },
  name(words, tap, hold) { const n = $('name'); n.className = 'show'; n.innerHTML = words.map((w, i) => `<b style="background:${i ? '#7e57c2' : '#ff7043'}"></b>`).join(''); [...n.children].forEach((b, i) => { b.textContent = words[i]; let t = 0, held = false; b.onpointerdown = () => { held = false; t = setTimeout(() => { held = true; hold(); }, 700); }; b.onpointerup = () => { clearTimeout(t); if (!held) tap(i); }; b.onpointerleave = () => clearTimeout(t); }); },
  toys(list, tap) { $('toys').className = 'show'; $('toys').innerHTML = list.map(([, e], i) => `<button id="b-toy${i}">${e}</button>`).join(''); [...$('toys').children].forEach((b, i) => { b.onpointerdown = (e) => { e.preventDefault(); b.classList.add('down'); tap(list[i][0]); }; b.onpointerup = b.onpointerleave = () => b.classList.remove('down'); }); },
  end({ title, sub, count, buttons }) { ui.clear(); const e = $('end'); e.className = 'show'; e.innerHTML = `<h1></h1><h2></h2><p><i>★</i><i>★</i><i>★</i></p><h3>🚗 × ${count}</h3><div></div>`; e.children[0].textContent = title; e.children[1].textContent = sub; for (const [k, f] of buttons) { const b = document.createElement('button'); b.id = 'b-' + k; b.innerHTML = svg(k); b.style.background = { home: '#ff7043', again: '#42a5f5', wash: '#29b6f6' }[k]; if (k === 'wash') b.className = 'main'; b.onpointerdown = () => { if (e.dataset.off) return; e.dataset.off = 1; setTimeout(() => delete e.dataset.off, 800); k === 'home' ? tell('home') : f(); }; e.lastChild.append(b); } },
};

/** Picks a starting level for this phone's graphics chip. 0 = best, 3 = lightest. */
function chipTier(gl) {
  const x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const adreno = +(/Adreno.*?(\d{3})/.exec(n) || [])[1], mali = +(/Mali-G(\d+)/.exec(n) || [])[1]; let t = 1;
  if (/swiftshader|llvmpipe|software|emulator|translator/i.test(n)) t = 3; else if (adreno) t = adreno >= 730 ? 0 : adreno >= 640 ? 1 : adreno >= 610 ? 2 : 3; else if (/Immortalis|Xclipse/.test(n) || mali >= 700) t = 0; else if (mali) t = mali >= 76 && mali < 100 ? 1 : mali >= 610 ? 1 : 2; else if (/PowerVR/.test(n)) t = 2;
  return [t, n];
}

const T4 = ['steel', 'dark', 'rubber', 'plate'], NEEDS = new Map([[space, T4], [build, [...T4, 'concrete', 'wood']], [garage, [...T4, 'concrete', 'wood']], [show, [...T4, 'dirt', 'concrete', 'junk']], [smash, [...T4, 'dirt', 'grass', 'mud', 'concrete', 'junk', 'bark']], [wash, [...T4, 'concrete', 'tiles']]]);
const T0 = performance.now(), since = () => ((performance.now() - T0) / 1000).toFixed(1) + 's';
async function start({ mode = 'space', args = {}, player = 'Isaiah', tier = 0, test = false, paints = {}, names = [['Mega'], ['Truck']], truck } = {}) {
  const canvas = $('c'), breathe = () => (test ? null : new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))); await breathe();
  await Promise.race([document.fonts.load('700 40px F'), new Promise((r) => setTimeout(r, 1500))]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }), [chip, chipName] = chipTier(renderer.getContext()); if (!test) tier = Math.max(tier, chip); console.log('space chip:', chipName, 'level', tier);
  materialSize(tier); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
  const post = new Post(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), tier); let checked = false, dpr = 1, slow = 0, frames = 0, last = 0, sum = 0, busy = false; const cap = [1.5, 1.15, 0.9, 0.75][tier];
  if (truck) args.look = lookOf(truck, names); args.names = names;

  const E = { renderer, post, tier, test, breathe, tell, sfx, player, ui, mode: null, setName: null, saved: (l) => paints[l] || {},
    /** Frees the graphics memory of things we no longer show. */
    trash(root) { root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material || [])) { if (m.userData.keep) continue; for (const k in m) if (m[k] && (m[k].isCanvasTexture || m[k].isDataTexture)) m[k].dispose(); m.dispose(); } if (o.isLight && o.shadow) o.shadow.dispose(); if (o.isReflector) o.dispose(); }); },
    /** Moves to another part of the game without reloading. */
    async go(next, a = {}) {
      if (busy) return; busy = true; document.body.classList.remove('ready'); if (!test) await new Promise((r) => setTimeout(r, 260)); const old = E.mode; E.mode = null; if (old) { E.trash(old.scene); old.dispose(); } ui.reset(); tell('engine', -1); await breathe();
      // One material at a time, so the phone stays awake while loading.
      for (const n of NEEDS.get(next) || []) { pbr(renderer, n); await breathe(); }
      const m = await next(E, { names, ...a }); console.log('space made', since()); post.scene = m.scene; post.camera = m.camera; post.first = true; E.mode = m; fit(); m.step(1 / 60); await breathe();
      if (!test) { if (!post.plain) renderer.setRenderTarget(post.main); const c = renderer.compileAsync(m.scene, m.camera); renderer.setRenderTarget(null); await c; } console.log('space compiled', since(), 'programs', renderer.info.programs.length); await breathe(); if (!test) { await post.warm(breathe); console.log('space warm', since(), 'programs', renderer.info.programs.length); } if (!checked) { checked = true; const gl = renderer.getContext(); console.log('space check:', post.settle(), '| error', gl.getError(), '| calls', renderer.info.render.calls); } else post.render(1 / 60, 0, 0);
      console.log('space mode', next.name, 'geometries', renderer.info.memory.geometries, 'textures', renderer.info.memory.textures, 'programs', renderer.info.programs.length, 'at', since()); last = 0; frames = sum = 0; busy = false; document.body.classList.add('ready');
    },
    /** Takes a clean photo of the truck for the home screen. */
    snap(key, before, { pos, look, fov }) {
      const m = E.mode; if (!m) return; const c = m.camera, s = [c.position.clone(), c.quaternion.clone(), c.fov, c.aspect]; before(); const w = post.w, h = post.h; renderer.setSize(480, 330, false); post.setSize(480, 330); c.position.copy(pos); c.up.set(0, 1, 0); c.fov = fov; c.aspect = 480 / 330; c.lookAt(look); c.updateProjectionMatrix(); post.first = true; post.outMat.uniforms.blur.value = 0; post.render(1 / 60, 1, 0); post.outMat.uniforms.blur.value = 1; tell('snap', key, canvas.toDataURL('image/jpeg', 0.86)); c.position.copy(s[0]); c.quaternion.copy(s[1]); c.fov = s[2]; c.aspect = s[3]; c.updateProjectionMatrix(); renderer.setSize(w, h, false); post.setSize(w, h); post.first = true;
    } };
  function fit() { const s = Math.min(devicePixelRatio || 1, cap) * dpr, w = Math.max(2, Math.round(innerWidth * s)), h = Math.max(2, Math.round(innerHeight * s)); renderer.setSize(w, h, false); post.setSize(w, h); const m = E.mode; if (m) { m.camera.aspect = innerWidth / innerHeight; m.camera.updateProjectionMatrix(); if (m.resize) m.resize(); } post.first = true; }
  addEventListener('resize', fit);
  let finger = null, lx = 0, ly = 0; const P = (e) => new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), call = (k, ...a) => { if (E.mode && !busy && E.mode[k]) E.mode[k](...a); };
  canvas.addEventListener('pointerdown', (e) => { if (finger !== null && e.isPrimary === false) return; finger = e.pointerId; const p = P(e); lx = p.x; ly = p.y; call('down', p); }); canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== finger) return; const p = P(e), m = Math.hypot(p.x - lx, p.y - ly); lx = p.x; ly = p.y; call('move', p, m); }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { if (e.pointerId !== finger) return; finger = null; call('up', P(e)); });
  function frame(now) {
    requestAnimationFrame(frame); const ms = last ? now - last : 16; last = now; const m = E.mode; if (!m || busy) return; if (ms < 400) { sum += ms; frames++; }
    // Slower phone? Draw a little less sharply, then remember a lighter setting for next time.
    if (frames >= 50) { const avg = sum / frames; sum = frames = 0; console.log('space', tier, dpr.toFixed(2), Math.round(1000 / avg) + ' fps'); if (m.st.t > 4 && avg > 27) { if (dpr > 0.62) { dpr *= 0.86; fit(); } else if (++slow === 2 && tier < 3) tell('tier', tier + 1); } }
    const dt = Math.min(0.05, ms / 1000); m.step(dt); post.render(dt, m.st.t, m.flash || 0);
  }
  $('home').addEventListener('pointerdown', () => { if (!busy && E.mode && E.mode.leave) E.mode.leave(); });
  canvas.addEventListener('webglcontextlost', () => tell('fail', 'lost')); window.setName = (t) => E.setName && E.setName(t);
  await E.go(MODES[mode], args);
  if (test) window.T = { E, makeThumbs, MODES, get m() { return E.mode; }, get st() { return E.mode.st; }, go: (n, a) => E.go(MODES[n], a), step: (dt) => E.mode.step(dt), draw: (dt) => post.render(dt, E.mode.st.t, E.mode.flash || 0), renderer }; else requestAnimationFrame(frame);
}

window.startGame = (o) => start(o).catch((e) => { console.error('space failed', e && e.stack); tell('fail', String(e)); });
$('home').addEventListener('pointerdown', (e) => { e.stopPropagation(); setTimeout(() => tell('home'), 30); });
tell('ready');
