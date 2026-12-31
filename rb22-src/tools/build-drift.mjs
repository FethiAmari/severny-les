// Build ../drift.html: Drift Park · Severny, a dry drift circuit for the original
// winter engine (../minus-34.html) with the original BMW car and cockpit (NO RB22
// reskin). Original files are never modified.
// Usage: node tools/build-drift.mjs
import fs from "node:fs";
import path from "node:path";
import { repo } from "../src-reskin/reskin-core.mjs";
import { applyDrift, DRIFT_INFO } from "../src-reskin/drift/drift-patches.mjs";

const srcPath = path.join(repo, "minus-34.html");
const outPath = path.join(repo, "drift.html");
const worldPath = path.join(repo, "rb22-src", "src-reskin", "drift", "drift-world.js");

let html = fs.readFileSync(srcPath, "utf8").replace(/\r\n/g, "\n");
const world = fs.readFileSync(worldPath, "utf8");
if (/<\/script/i.test(world)) throw new Error("drift-world.js contains </script");

// ---------------------------------------------------------------- procedural drift-park dressing + HUD
const mainTag = "<script>(() => {";
const firstMain = html.indexOf(mainTag);
if (firstMain < 0) throw new Error("main script tag not found");
html = html.slice(0, firstMain) + `<script id="drift-world-src">${world}</script>\n` + html.slice(firstMain);

// ---------------------------------------------------------------- drift transforms (route, dry road, physics, laps, HUD, text)
html = applyDrift(html);
fs.writeFileSync(outPath, html);
console.log("drift route", DRIFT_INFO);
console.log("wrote", outPath, (fs.statSync(outPath).size / 1048576).toFixed(1) + " MB");
