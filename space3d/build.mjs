// Packs the 3D game into one offline page: ../assets/space/index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'chrome90', write: false, legalComments: 'none' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const font = readFileSync('../assets/fonts/Fredoka.ttf').toString('base64');
mkdirSync('../assets/space', { recursive: true });
const html = readFileSync('src/index.html', 'utf8').replace('__FONT__', () => font).replace('__JS__', () => js);
writeFileSync('../assets/space/index.html', html);
console.log('packed', Math.round(html.length / 1024), 'KB');
