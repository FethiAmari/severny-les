// Dev car viewer bundle (+ optional watch that also rebuilds ../rb22.html).
//   node tools/dev-build.mjs            one-off viewer bundle
//   node tools/dev-build.mjs --watch    watch viewer + rb22.html
import { build, context } from 'esbuild';
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const viewerOpts = {
  entryPoints: [path.join(root, 'dev/viewer.js')],
  bundle: true, format: 'iife', outfile: path.join(root, 'dev/viewer.bundle.js'),
  sourcemap: false, target: 'es2020', logLevel: 'info',
};
const gameOpts = {
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true, format: 'iife', outfile: path.join(root, 'dev/_game.bundle.js'),
  sourcemap: false, target: 'es2020', logLevel: 'info',
};

if (!process.argv.includes('--watch')) {
  await build(viewerOpts);
} else {
  await build(viewerOpts);
  const rebuild = () => spawnSync(process.execPath, [path.join(root, 'tools/build-rb22.mjs')], { stdio: 'inherit' });
  rebuild();
  const vctx = await context({ ...viewerOpts, plugins: [{ name: 'on-end', setup(b) { b.onEnd((r) => { if (!r.errors.length) console.log('[viewer] rebuilt'); }); } }] });
  const gctx = await context({ ...gameOpts, plugins: [{ name: 'on-end', setup(b) { b.onEnd((r) => { if (!r.errors.length) rebuild(); }); } }] });
  await vctx.watch();
  await gctx.watch();
  console.log('watching dev/viewer.js and src/main.js — Ctrl+C to stop');
}
