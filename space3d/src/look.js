// Developer page: shows trucks in the studio.
import * as THREE from 'three';
import { makeTruck, LEVELS } from './truck.js';
import { makeField } from './studio.js';
import { Post } from './post.js';
import { SUN } from './util.js';
import { pbr } from './pbr.js';
window.look = (l, cam = [-6.5, 2.6, -6.5]) => {
  const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') }); r.shadowMap.enabled = true; r.toneMapping = THREE.NoToneMapping; r.setSize(800, 400, false);
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(40, 2, 0.3, 500); c.layers.enable(1); SUN.set(-0.5, 0.75, -0.45).normalize();
  const f = makeField(r, 'studio', 256); s.background = f.background; s.environment = f.env;
  const d = new THREE.DirectionalLight('#fff2e0', 2.6); d.position.copy(SUN).multiplyScalar(20); d.castShadow = true; d.shadow.mapSize.setScalar(2048); d.shadow.normalBias = 0.03; Object.assign(d.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); s.add(d);
  const g = new THREE.Mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), pbr(r, 'concrete', { repeat: 12 })); g.receiveShadow = true; s.add(g);
  const t = makeTruck(r, typeof l === 'number' ? LEVELS[l] : l, 0); s.add(t.root); if (l.mud) t.grime.u.gMud.value = l.mud; t.sync();
  c.position.set(...cam); c.lookAt(0, 1.75, 0); const p = new Post(r, s, c, 0); p.setSize(800, 400); p.mood({ fog: [0, 0.1, 1, 0], amb: [0, 0, 0], expo: 1 }); p.render(1 / 60, 0, 0); console.log('calls', r.info.render.calls);
};
