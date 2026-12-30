// Bundle three's GLTFLoader into a classic script that binds to the game's
// already-bundled three namespace (globalThis.__rb22Three) at runtime.
// Usage: node tools/build-gltf-bundle.mjs
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const out = path.join(root, "assets", "gltf-loader.bundle.js");

const res = await build({
  entryPoints: [path.join(here, "gltf-entry.js")],
  bundle: true,
  format: "iife",
  globalName: "RB22GLTF",
  minify: true,
  write: false,
  target: "es2020",
  nodePaths: [path.join(root, "node_modules")],
  plugins: [
    {
      name: "three-shim",
      setup(b) {
        b.onResolve({ filter: /^three$/ }, () => ({ path: "three", namespace: "three-shim" }));
        b.onLoad({ filter: /.*/, namespace: "three-shim" }, () => ({
          contents: "module.exports = (typeof globalThis !== 'undefined' ? globalThis : window).__rb22Three;",
          loader: "js"
        }));
      }
    }
  ]
});
fs.writeFileSync(out, res.outputFiles[0].text);
console.log("wrote", out, (res.outputFiles[0].text.length / 1024).toFixed(0) + " KB");
