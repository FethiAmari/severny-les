// Build ../rb22.html: the original winter game (../minus-34.html) with the
// RB22 cockpit reskin injected. The original files are never modified.
// Usage: node tools/build-reskin.mjs
import fs from "node:fs";
import path from "node:path";
import { repo, applyReskin } from "../src-reskin/reskin-core.mjs";

const srcPath = path.join(repo, "minus-34.html");
const outPath = path.join(repo, "rb22.html");

const html = applyReskin(fs.readFileSync(srcPath, "utf8"));
fs.writeFileSync(outPath, html);
console.log("wrote", outPath, (fs.statSync(outPath).size / 1048576).toFixed(1) + " MB");
