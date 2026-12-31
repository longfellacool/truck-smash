import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], protocolTimeout: 900000 }), p = await b.newPage();
await p.setViewport({ width: 480, height: 240 }); await p.evaluateOnNewDocument(() => { window.Game = { postMessage() {} }; }); await p.goto('file://' + new URL('../assets/space/index.html', import.meta.url).pathname);
await p.evaluate(() => startGame({ tier: 2, test: true, mode: 'build', args: { level: 0 }, names: [['Mega'], ['Taco']], truck: [6, 0, 1, 1, 0, 0, 0, ''] }));
const look = { color: '#1465c8', accent: '#ffeb3b', skin: 5, name: 'X' }, crew = [[6, 0, 1, 1, 0, 0, 0, ''], [8, 2, 3, 2, 0, 0, 0, ''], [5, 1, 2, 3, 1, 0, 0, '']];
for (const [m, a] of [['smash', { level: 0 }], ['wash', { look, level: 0 }], ['garage', { crew, names: [['Mega'], ['Taco']] }], ['show', { look }], ['space', { look }], ['build', { level: 0 }]]) { const o = []; for (let r = 0; r < 4; r++) o.push(await p.evaluate(async (m, a) => { await T.go(m, a); for (let i = 0; i < 40; i++) T.step(1 / 60); T.draw(1 / 60); const q = T.E.renderer.info.memory; return q.geometries + '/' + q.textures; }, m, a)); console.log(m, o.join('  ')); }
await b.close();
