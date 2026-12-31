// Simplified plant simulation of the arcade drift-assist controller.
// Plant (NOT the full engine): yawAcc = M/Iz - 0.8*yawRate;
// betaDot = aLat/spd - yawRate - 0.55*beta (tyre self-aligning decay).
// Inputs are binary keyboard values (steer +-1, gas 0/1, Space handbrake 0/1),
// matching minus-34 keyboard read(): steer KeyA/KeyD, gas KeyW, handbrake Space.
// Run: node tools/lalla-drift-test.mjs
import { DRIFT_ASSIST_SRC } from "../src-reskin/lalla/lalla-patches.mjs";

const lallaDriftAssist = new Function(DRIFT_ASSIST_SRC + "\nreturn lallaDriftAssist;")();
const DEG = 180 / Math.PI;
let fails = 0;
const check = (name, ok, detail) => {
  console.log((ok ? "PASS" : "FAIL"), name, detail);
  if (!ok) fails++;
};

// Keyboard sequence: entry phase, hold phase, optional latch phase
// (Space held + full counter-steer: must stay latched), exit phase
// (Space released + straighten).
function run({ on = true, spd = 15, dir = -1, entry = "hand", latch = false } = {}) {
  const c = { beta: 0, yawRate: 0 };
  const h = 1 / 240;
  let maxBeta = 0, hold = [], exitBeta = null, activeSeen = false, latchActive = false, entryT = null;
  const tExit = latch ? 4.6 : 3.4;
  for (let t = 0; t < tExit + 2.6; t += h) {
    let inp;
    if (t < 0.4) {
      inp = entry === "hand"
        ? { raw: dir, gas: 1, hand: 1, brake: 0, spd, reverse: false, crashing: false, on }
        : { raw: dir, gas: 1, hand: 0, brake: 0, spd, reverse: false, crashing: false, on };
    } else if (t < 3.4) {
      inp = { raw: dir, gas: 1, hand: 1, brake: 0, spd, reverse: false, crashing: false, on };
    } else if (latch && t < tExit) {
      inp = { raw: -dir, gas: 1, hand: 1, brake: 0, spd, reverse: false, crashing: false, on };
    } else {
      inp = { raw: 0, gas: 1, hand: 0, brake: 0, spd, reverse: false, crashing: false, on };
    }
    const o = lallaDriftAssist(c, inp, h);
    if (o.active && !activeSeen) entryT = t;
    if (o.active) activeSeen = true;
    if (latch && t > 4.2 && t < tExit && o.active) latchActive = true;
    const aLat = o.L / 1445;
    c.yawRate += (o.M / 2480 - 0.8 * c.yawRate) * h;
    c.beta += (aLat / spd - c.yawRate - 0.55 * c.beta) * h;
    maxBeta = Math.max(maxBeta, Math.abs(c.beta));
    if (t > 1.4 && t < 3.4) hold.push(Math.abs(c.beta) * DEG);
    if (Math.abs(t - (tExit + 1.5)) < h) exitBeta = Math.abs(c.beta) * DEG;
  }
  hold.sort((a, b) => a - b);
  return { maxBeta: maxBeta * DEG, holdMed: hold[hold.length >> 1], exitBeta, activeSeen, latchActive, entryT, endBeta: c.beta * DEG };
}

for (const spd of [6, 10, 15, 22]) {
  const r = run({ spd });
  check(`spd ${spd} Space+steer entry`, r.activeSeen && r.entryT < 0.4, JSON.stringify(r));
  check(`spd ${spd} hold 32-48deg`, r.holdMed > 32 && r.holdMed < 48, "median " + r.holdMed.toFixed(1));
  check(`spd ${spd} never past 55deg`, r.maxBeta < 55, "max " + r.maxBeta.toFixed(1));
  check(`spd ${spd} exit <10deg by +1.5s`, r.exitBeta < 10, "exit " + r.exitBeta.toFixed(1));
}
const power = run({ spd: 9, entry: "power" });
check("full W+full steer entry at 9 m/s, no pre-slip", power.activeSeen && power.holdMed > 32, JSON.stringify(power));
const latched = run({ spd: 15, latch: true });
check("Space held + counter-steer stays latched", latched.latchActive, JSON.stringify(latched));
check("latched exit after release+straighten", latched.exitBeta < 10, "exit " + latched.exitBeta.toFixed(1));
const right = run({ dir: 1 });
check("opposite direction holds", right.holdMed > 32 && right.maxBeta < 55, JSON.stringify(right));
const off = run({ on: false });
check("toggle OFF = zero assist", !off.activeSeen && off.maxBeta < 0.01, JSON.stringify(off));

// Smooth package: tighter radius, ramped angle, speed governor.
{
  const c = { beta: 0, yawRate: 0 }; let o = null, rampT = null;
  for (let t = 0; t < 3; t += 1 / 240) {
    o = lallaDriftAssist(c, { raw: 1, gas: 1, hand: 1, brake: 0, spd: 15, reverse: false, crashing: false, on: true }, 1 / 240);
    c.yawRate += (o.M / 2480 - 0.8 * c.yawRate) / 240;
    c.beta += ((o.L / 1445) / 15 - c.yawRate - 0.55 * c.beta) / 240;
    if (rampT === null && Math.abs(c.beta) > 0.35) rampT = t; // 20deg
  }
  const radius = 15 / o.turn;
  check("radius at 15 m/s tight <22m", radius < 22, "radius " + radius.toFixed(1) + "m turn " + o.turn.toFixed(2));
  check("angle ramps in 0.15-0.9s to 20deg", rampT > 0.15 && rampT < 0.9, "rampT " + rampT.toFixed(2));
  const fast = { beta: -0.6, yawRate: 0.7 };
  let fo = null;
  for (let t = 0; t < 1; t += 1 / 240)
    fo = lallaDriftAssist(fast, { raw: 1, gas: 1, hand: 1, brake: 0, spd: 27, reverse: false, crashing: false, on: true }, 1 / 240);
  check("governor auto-brakes 97km/h entry", fo.F < 0 && fo.capSpd <= 21.5, "F " + Math.round(fo.F) + " cap " + (fo.capSpd * 3.6).toFixed(0) + "km/h");
  const slow = { beta: -0.6, yawRate: 0.7 };
  let so = null;
  for (let t = 0; t < 1; t += 1 / 240)
    so = lallaDriftAssist(slow, { raw: 1, gas: 1, hand: 1, brake: 0, spd: 15, reverse: false, crashing: false, on: true }, 1 / 240);
  check("governor sustains at 54km/h", so.F > 0, "F " + Math.round(so.F));
}
console.log(fails ? fails + " FAILURES" : "ALL PASS");
process.exit(fails ? 1 : 0);
