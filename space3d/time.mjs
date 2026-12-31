// How long each stage takes to open: node time.mjs [tier]
import puppeteer from 'puppeteer-core';
const tier = +(process.argv[2] ?? 3), b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], protocolTimeout: 900000 });
const crew = [[6, 0, 1, 1, 0, 0, 0, ''], [8, 2, 3, 2, 0, 0, 0, ''], [5, 1, 2, 3, 1, 0, 0, '']];
for (const mode of ['space', 'garage', 'build', 'show']) {
  const p = await b.newPage(); await p.setViewport({ width: 800, height: 360 });
  await p.evaluateOnNewDocument(() => {
    window.log = []; window.Game = { postMessage() {} }; const P = WebGL2RenderingContext.prototype, t = window.cost = { link: 0, links: 0, draw: 0, draws: 0, read: 0, tex: 0, texMB: 0, mip: 0 };
    const wrap = (n, k, c) => { const f = P[n]; P[n] = function (...a) { const s = performance.now(), r = f.apply(this, a); t[k] += performance.now() - s; if (c) t[c]++; return r; }; };
    wrap('linkProgram', 'link', 'links'); wrap('getProgramParameter', 'link'); wrap('getProgramInfoLog', 'link'); wrap('getShaderInfoLog', 'link'); for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(n, 'draw', 'draws'); wrap('readPixels', 'read'); wrap('texImage2D', 'tex'); wrap('texSubImage2D', 'tex'); wrap('generateMipmap', 'mip');
  });
  await p.goto('file://' + new URL('../assets/space/index.html', import.meta.url).pathname); const t0 = Date.now();
  await p.evaluate((o) => startGame(o), { tier, test: false, mode, args: { level: 0, crew, slot: 0 }, names: [['Mega'], ['Taco']], truck: crew[0] });
  await p.waitForFunction(() => document.body.classList.contains('ready'), { timeout: 600000 }).catch((e) => console.log(String(e)));
  console.log(mode, ((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(await p.evaluate(() => Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, Math.round(v)]))))); await p.close();
}
await b.close();
