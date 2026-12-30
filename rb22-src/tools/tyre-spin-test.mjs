// Regression test: RB22 tyres must spin with road speed.
// Bug: the GLB merges all four tyre corners into the sidewall/hub/disc
// meshes and the reskin had no spin code at all, so the tyres looked
// static while driving. Run: node tools/tyre-spin-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src-reskin", "rb22-reskin.js"),
  "utf8"
);
const radius = Number(src.match(/tyreRadius:\s*([\d.]+)/)[1]);
const gain = Number(src.match(/roadSteerGain:\s*([\d.]+)/)[1]);
const max = Number(src.match(/roadSteerMax:\s*([\d.]+)/)[1]);
const spinSrc = src.match(/function spinStep\(angle, speed, dt, radius\) \{[\s\S]*?\n    \}/)[0];
const spinStep = new Function(spinSrc + "; return spinStep;")();

let fail = 0;
const check = (name, got, want, tol = 1e-9) => {
  const ok = Math.abs(got - want) <= tol;
  console.log(`${name} -> ${got.toFixed(4)} (want ${want.toFixed(4)}) ${ok ? "ok" : "FAIL"}`);
  if (!ok) fail++;
};

// 1 s at 20 m/s in 60 steps: angle = v*t/r regardless of frame rate
let a = 0;
for (let i = 0; i < 60; i++) a = spinStep(a, 20, 1 / 60, radius);
check("60fps 20m/s 1s", a, 20 / radius, 1e-6);
// same second at 30 fps gives the same angle (no 60fps assumption)
let b = 0;
for (let i = 0; i < 30; i++) b = spinStep(b, 20, 1 / 30, radius);
check("30fps 20m/s 1s", b, a, 1e-6);
// standstill and reverse
check("standstill", spinStep(1.5, 0, 1 / 60, radius), 1.5);
check("reverse -5m/s", spinStep(0, -5, 0.05, radius), -5 * 0.05 / radius);
// pause/tab-switch gap is clamped to 0.1 s, clock reset does not rewind
check("dt clamp", spinStep(0, 30, 5, radius), 30 * 0.1 / radius);
check("dt negative", spinStep(2, 30, -1, radius), 2);
// road-wheel yaw: small vs rim, capped at hairpin lock
const yawDeg = (raw) => Math.max(-max, Math.min(max, raw * gain)) * 180 / Math.PI;
check("yaw corner raw=1", yawDeg(1), gain * 180 / Math.PI, 1e-6);
check("yaw cap raw=8.6", yawDeg(8.6), max * 180 / Math.PI, 1e-6);
if (max * 180 / Math.PI > 30) { console.error("road lock cap over 30 deg"); fail++; }

if (fail) { console.error(fail + " tyre cases failed"); process.exit(1); }
console.log("tyre spin: all cases pass");
