// Build ../lalla-setti.html: Lalla Setti (Tlemcen) drift sprint on the original
// minus-34 engine/car/lighting technique. Chase camera lazily fetches the
// hosted ../e30.glb (BMW M3 E30, CC-BY-4.0) only on first switch outside.
// Original files are never modified.
// Usage: node tools/build-lalla.mjs
import fs from "node:fs";
import path from "node:path";
import { repo } from "../src-reskin/reskin-core.mjs";
import { applyLalla } from "../src-reskin/lalla/lalla-patches.mjs";

const srcPath = path.join(repo, "minus-34.html");
const outPath = path.join(repo, "lalla-setti.html");
const worldPath = path.join(repo, "rb22-src", "src-reskin", "lalla", "lalla-world.js");

let html = fs.readFileSync(srcPath, "utf8").replace(/\r\n/g, "\n");

// ---------------------------------------------------------------- procedural Lalla Setti dressing + HUD
const world = fs.readFileSync(worldPath, "utf8");
if (/<\/script/i.test(world)) throw new Error("lalla-world.js contains </script");
const mainTag = "<script>(() => {";
const firstMain = html.indexOf(mainTag);
if (firstMain < 0) throw new Error("main script tag not found");
const bundle = fs.readFileSync(path.join(repo, "rb22-src", "assets", "gltf-loader.bundle.js"), "utf8");
if (/<\/script/i.test(bundle)) throw new Error("gltf bundle contains </script");
html = html.slice(0, firstMain) +
  `<script id="rb22-gltf-bundle">window.__rb22MakeGLTF=function(){${bundle}\nreturn RB22GLTF;};</script>\n` +
  `<script id="lalla-world-src">${world}</script>\n` + html.slice(firstMain);

// ---------------------------------------------------------------- Lalla transforms (route, dry road, drift physics, HUD, text)
html = applyLalla(html);

fs.writeFileSync(outPath, html);
console.log("wrote", outPath, (fs.statSync(outPath).size / 1048576).toFixed(1) + " MB");
