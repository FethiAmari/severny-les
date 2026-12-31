// Build ../lalla-setti.html: Lalla Setti (Tlemcen) drift sprint on the original
// minus-34 engine/car/lighting technique. No RB22 reskin, no GLB fetch, so the
// page is self-contained. Original files are never modified.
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
html = html.slice(0, firstMain) + `<script id="lalla-world-src">${world}</script>\n` + html.slice(firstMain);

// ---------------------------------------------------------------- Lalla transforms (route, dry road, drift physics, HUD, text)
html = applyLalla(html);

fs.writeFileSync(outPath, html);
console.log("wrote", outPath, (fs.statSync(outPath).size / 1048576).toFixed(1) + " MB");
