// Takes the little skin photos for the paint shelf: node build.mjs && node skins.mjs && node build.mjs
import puppeteer from 'puppeteer-core'; import { writeFileSync } from 'node:fs';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], protocolTimeout: 900000 }), p = await b.newPage();
await p.evaluateOnNewDocument(() => { window.Game = { postMessage() {} }; }); await p.goto('file://' + new URL('../assets/space/index.html', import.meta.url).pathname);
await p.evaluate(() => startGame({ tier: 0, test: true, mode: 'build', args: { level: 0 } }));
writeFileSync('src/skins.json', JSON.stringify(await p.evaluate(() => T.makeThumbs(T.E)))); await b.close();
