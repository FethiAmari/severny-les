// Simplified plant simulation of the arcade drift-assist controller.
// Plant (NOT the full engine): yawAcc = M/Iz - 0.8*yawRate;
// betaDot = aLat/spd - yawRate - 0.55*beta (tyre self-aligning decay).
// Run: node tools/lalla-drift-test.mjs
import { DRIFT_ASSIST_SRC } from "../src-reskin/lalla/lalla-patches.mjs";

const lallaDriftAssist = new Function(DRIFT_ASSIST_SRC + "\nreturn lallaDriftAssist;")();
const DEG = 180 / Math.PI;
let fails = 0;
const check = (name, ok, detail) => {
  console.log((ok ? "PASS" : "FAIL"), name, detail);
  if (!ok) fails++;
};

function run({ on = true, spd = 15, entryRaw = -0.8 } = {}) {
  const c = { beta: 0, yawRate: 0 };
  const h = 1 / 240;
  let maxBeta = 0, hold = [], exitBeta = null, flip = 0, activeSeen = false;
  for (let t = 0; t < 6; t += h) {
    // 0-0.4s handbrake+steer-in entry; 0.4-3.4 hold (gas, slight steer-in);
    // 3.4+ exit: counter-steer, lift, handbrake off
    const inp = t < 0.4
      ? { raw: entryRaw, gas: 0.4, hand: 1, brake: 0, spd, reverse: false, crashing: false, on }
      : t < 3.4
        ? { raw: entryRaw * 0.55, gas: 0.85, hand: 0, brake: 0, spd, reverse: false, crashing: false, on }
        : { raw: -entryRaw * 0.8, gas: 0, hand: 0, brake: 0, spd, reverse: false, crashing: false, on };
    const o = lallaDriftAssist(c, inp, h);
    if (o.active) activeSeen = true;
    const aLat = o.L / 1445;
    c.yawRate += (o.M / 2480 - 0.8 * c.yawRate) * h;
    c.beta += (aLat / spd - c.yawRate - 0.55 * c.beta) * h;
    maxBeta = Math.max(maxBeta, Math.abs(c.beta));
    if (t > 1.4 && t < 3.4) hold.push(Math.abs(c.beta) * DEG);
    if (t >= 3.4) flip = Math.max(flip, -Math.sign(entryRaw) * -c.beta * DEG); // overshoot past 0
    if (Math.abs(t - 4.9) < h) exitBeta = Math.abs(c.beta) * DEG;
  }
  hold.sort((a, b) => a - b);
  return { maxBeta: maxBeta * DEG, holdMed: hold[hold.length >> 1], exitBeta, activeSeen, endBeta: c.beta * DEG };
}

for (const spd of [10, 15, 22]) {
  const r = run({ spd });
  check(`spd ${spd} entry+active`, r.activeSeen, JSON.stringify(r));
  check(`spd ${spd} hold 24-46deg`, r.holdMed > 24 && r.holdMed < 46, "median " + r.holdMed.toFixed(1));
  check(`spd ${spd} never past 52deg`, r.maxBeta < 52, "max " + r.maxBeta.toFixed(1));
  check(`spd ${spd} exit <10deg by +1.5s`, r.exitBeta < 10, "exit " + r.exitBeta.toFixed(1));
}
const left = run({ entryRaw: 0.8 });
check("opposite direction holds", left.holdMed > 24 && left.maxBeta < 52, JSON.stringify(left));
const off = run({ on: false });
check("toggle OFF = zero assist", !off.activeSeen && off.maxBeta < 0.01, JSON.stringify(off));

console.log(fails ? fails + " FAILURES" : "ALL PASS");
process.exit(fails ? 1 : 0);
