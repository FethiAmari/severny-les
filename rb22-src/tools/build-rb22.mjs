// Bundle src/main.js (+three) and inline it into template.html -> ../rb22.html
import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.resolve(root, '../rb22.html');

const result = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  target: ['es2020'],
  legalComments: 'none',
  logLevel: 'warning',
});
let js = result.outputFiles[0].text;
// never let the inline script terminate early
js = js.replace(/<\/script/gi, '<\\/script');
const template = fs.readFileSync(path.join(root, 'template.html'), 'utf8');
const marker = '/*__BUNDLE__*/';
if (!template.includes(marker)) throw new Error('template marker missing');
const html = template.replace(marker, () => js);
fs.writeFileSync(outFile, html, 'utf8');
console.log(`built ${outFile}  (${(html.length / 1024 / 1024).toFixed(2)} MB, js ${(js.length / 1024).toFixed(0)} KB)`);
