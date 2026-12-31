import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], protocolTimeout: 900000 });
const crew = [[6, 0, 1, 1, 0, 0, 0, ''], [8, 2, 3, 2, 0, 0, 0, ''], [5, 1, 2, 3, 1, 0, 0, '']];
for (const mode of ['garage', 'build', 'space', 'smash', 'show', 'wash']) { const p = await b.newPage(); await p.setViewport({ width: 800, height: 360 }); p.on('console', (m) => { if (/space (made|compiled|warm|mode|check)/.test(m.text())) console.log(mode, m.text()); });
  await p.evaluateOnNewDocument(() => { window.Game = { postMessage() {} }; }); await p.goto('file://' + new URL('../assets/space/index.html', import.meta.url).pathname);
  await p.evaluate((o) => startGame(o), { tier: 3, test: false, mode, args: { level: 0, crew, slot: 0 }, names: [['Mega'], ['Taco']], truck: crew[0] }); await p.waitForFunction(() => document.body.classList.contains('ready'), { timeout: 100000 }); await p.close(); }
await b.close();
