// Junta tudo num único HTML que roda sem internet.
import { build } from 'esbuild'; import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2021', write: false, legalComments: 'inline' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script'); mkdirSync('dist', { recursive: true });
writeFileSync('dist/mare-brava.html', readFileSync('src/template.html', 'utf8').replace('/*BUNDLE*/', () => js)); console.log('dist/mare-brava.html', (js.length / 1024 | 0) + ' KB');
