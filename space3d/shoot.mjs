// Plays the 3D game in a browser and saves pictures. node shoot.mjs [tier]
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
const tier = +(process.argv[2] || 0), only = process.argv[3];
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
const p = await b.newPage(); const bad = [];
p.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) bad.push(m.text().slice(0, 1500)); }); p.on('console', (m) => { if (m.text().startsWith('space')) console.log(m.text()); }); p.on('pageerror', (e) => bad.push('PAGE ' + e.stack));
await p.setViewport({ width: 800, height: 360 });
await p.evaluateOnNewDocument(() => { window.msgs = []; window.Game = { postMessage: (m) => window.msgs.push(m) }; });
await p.goto('file://' + new URL('../assets/space/index.html', import.meta.url).pathname);
mkdirSync('shots', { recursive: true });
const trucks = [[6, 0, 1, 1, 0], [5, 1, 2, 3, 1], [8, 2, 3, 4, 3]];
await p.evaluate((o) => window.startGame(o), { truck: trucks[+(process.argv[4] || 0)], tier, test: true });
if (process.env.PLAIN) await p.evaluate(() => T.plain());
const run = (s, act) => p.evaluate((s, act) => { for (let i = 0; i < s * 60; i++) { if (act === 'chase' && T.targets[0]) { const n = T.targets.find((k) => k.m.position.z < T.st.z - 3); if (n) T.st.want = n.m.position.x; } if (act === 'zap' && i % 50 === 0) T.zap(); T.step(1 / 60); if (i > s * 60 - 4) T.draw(1 / 60); } return { z: T.st.z, stars: T.st.stars, boost: T.st.boost, calls: T.info().render.calls, tris: T.info().render.triangles }; }, s, act);
const shot = async (n) => { await p.screenshot({ path: `shots/${n}.png` }); };
const plan = [['intro', 1.0], ['drive', 3.6], ['zap', 1.05, 'zap'], ['smash', 3, 'chase'], ['lake', 1.6], ['lake2', 1.2], ['boost', 14, 'chase'], ['later', 9, 'zap'], ['jump', 0.1]];
for (const [n, s, act] of plan) { if (n === 'jump') await p.evaluate(() => T.jump()); const i = await run(n === 'jump' ? 0.5 : s, act); if (n === 'boost') { let g = 0; while (g++ < 60 && await p.evaluate(() => T.st.boost < 7)) await run(0.25, 'chase'); } await shot(`${n}-${tier}`); console.log(n, JSON.stringify(i)); if (n === 'zap' && !tier) { await p.addStyleTag({ content: 'body.pic>:not(#c){display:none!important}' }); await p.evaluate(() => document.body.classList.add('pic')); await p.screenshot({ path: 'shots/clean.png' }); await p.evaluate(() => document.body.classList.remove('pic')); } if (n === only) break; }
console.log('messages', await p.evaluate(() => [...new Set(msgs.map((m) => JSON.parse(m)[0] + ':' + (JSON.parse(m)[0] === 'engine' ? '' : JSON.parse(m)[1])))].join(' | ')));
console.log(bad.length ? 'PROBLEMS\n' + [...new Set(bad)].join('\n---\n') : 'no errors');
await b.close();
