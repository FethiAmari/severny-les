// Regression test: the RB22 steering wheel must actually turn.
// Bug: steerGain was -0.105 against st.angle (the game's hand/grip angle,
// cruise up to +/-2.24 rad), so the wheel moved only ~3-13 degrees and
// looked like a static 3D model. Run: node tools/steer-angle-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src-reskin", "rb22-reskin.js"),
  "utf8"
);
const gain = Number(src.match(/steerGain:\s*(-?[\d.]+)/)[1]);
const max = Number(src.match(/steerMax:\s*([\d.]+)/)[1]);
const rimSrc = src.match(/function rimAngle\(raw, direct\) \{[\s\S]*?\n    \}/)[0];
const rimAngle = new Function(rimSrc + "; return rimAngle;")();

const deg = (raw, direct = false) =>
  Math.max(-max, Math.min(max, rimAngle(raw, direct) * gain)) * 180 / Math.PI;

const cases = [
  // [raw st.angle, directRim, min |deg|, max |deg|]
  [0, false, 0, 0],
  [0.5, false, 25, 32],     // gentle corner
  [1.0, false, 52, 62],     // normal corner: sedan rim turns ~57 deg
  [2.24, false, 90, 102],   // full cruise lock
  [8.6, false, 150, 160],   // parking wind-up capped at F1 lock, no multi-turn
  [Math.PI, true, 150, 160] // simple-steer directRim full lock, capped
];
let fail = 0;
for (const [raw, direct, lo, hi] of cases) {
  const d = deg(raw, direct), a = Math.abs(d);
  const ok = a >= lo && a <= hi && (raw === 0 || Math.sign(d) === -Math.sign(raw));
  console.log(`angle=${raw.toFixed(2)} direct=${direct} -> wheel ${d.toFixed(1)} deg ${ok ? "ok" : "FAIL"}`);
  if (!ok) fail++;
}
if (fail) { console.error(fail + " steering cases failed"); process.exit(1); }
console.log("steering wheel angle: all cases pass");
