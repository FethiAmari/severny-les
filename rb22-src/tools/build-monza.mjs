// Build ../monza.html: Monza golden-hour reskin of the original winter game
// (../minus-34.html), on top of the RB22 reskin. Original files are never modified.
// Usage: node tools/build-monza.mjs
import fs from "node:fs";
import path from "node:path";
import { repo, applyReskin } from "../src-reskin/reskin-core.mjs";
import { applyMonza } from "../src-reskin/monza/monza-patches.mjs";

const srcPath = path.join(repo, "minus-34.html");
const outPath = path.join(repo, "monza.html");
const worldPath = path.join(repo, "rb22-src", "src-reskin", "monza", "monza-world.js");

let html = applyReskin(fs.readFileSync(srcPath, "utf8"));

// ---------------------------------------------------------------- procedural Monza dressing + HUD
let world = fs.readFileSync(worldPath, "utf8");
if (/<\/script/i.test(world)) throw new Error("monza-world.js contains </script");
const bundleTag = '<script id="rb22-gltf-bundle">';
if (html.indexOf(bundleTag) < 0) throw new Error("rb22-gltf-bundle tag not found");
html = html.replace(bundleTag, () => `<script id="monza-world-src">${world}</script>\n` + bundleTag);

// ---------------------------------------------------------------- Monza transforms (route, wet road, rain, laps, HUD, text)
html = applyMonza(html);

if (/<\/script/i.test(world)) throw new Error("monza-world.js contains </script");
fs.writeFileSync(outPath, html);
console.log("wrote", outPath, (fs.statSync(outPath).size / 1048576).toFixed(1) + " MB");
