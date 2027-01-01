// Simplified plant simulation of the arcade drift-assist controller.
// Plant (NOT the full engine): yawAcc = M/Iz - 0.8*yawRate;
// betaDot = aLat/spd - yawRate - 0.55*beta (tyre self-aligning decay).
// Inputs are binary keyboard values (steer +-1, gas 0/1, Space handbrake 0/1),
// matching minus-34 keyboard read(): steer KeyA/KeyD, gas KeyW, handbrake Space.
// Run: node tools/lalla-drift-test.mjs
import { DRIFT_ASSIST_SRC } from "../src-reskin/lalla/lalla-patches.mjs";
import { routeSource } from "../src-reskin/lalla/lalla-route.mjs";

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
  check("governor auto-brakes 97km/h entry", fo.F < 0 && fo.capSpd >= 11.1 && fo.capSpd <= 15.3, "F " + Math.round(fo.F) + " cap " + (fo.capSpd * 3.6).toFixed(0) + "km/h");
  const slow = { beta: -0.6, yawRate: 0.7 };
  let so = null;
  for (let t = 0; t < 1; t += 1 / 240)
    so = lallaDriftAssist(slow, { raw: 1, gas: 1, hand: 1, brake: 0, spd: 11, reverse: false, crashing: false, on: true }, 1 / 240);
  check("governor sustains at 40km/h", so.F > 0, "F " + Math.round(so.F));
}
// Road-following: real Lalla centreline, plant integrates position along
// velocity direction phi = body + beta; beta/yaw plant as above.
{
  const route = new Function(
    "endless", "smoothEdge", "mix", "min", "max", "cos", "sin", "sqrt", "abs", "PI",
    routeSource() + "\nreturn { roadX, roadSlope };"
  )(false,
    (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); },
    (a, b, t) => a + (b - a) * t,
    Math.min, Math.max, Math.cos, Math.sin, Math.sqrt, Math.abs, Math.PI);
  const { roadX, roadSlope } = route;
  const roadInp = (c, spd) => {
    const look = Math.min(45, Math.max(15, spd * 1.2)), sA = c.s + look, kA = roadSlope(sA), nA = 1 / Math.hypot(1, kA);
    return { off: c.x - roadX(c.s), k: roadSlope(c.s), kA, dx: roadX(sA) - c.x, ds: look, nx: nA, ns: -kA * nA, look, half: 4.86 };
  };
  function runRoad({ s0, off0, spd, dir, sEnd, raw = dir }) {
    const c = { beta: 0, yawRate: 0, s: s0, x: roadX(s0) + off0, body: Math.atan(roadSlope(s0)) };
    const h = 1 / 240;
    let maxOff = 0, hold = [], laneOff = [], exitBeta = null, t = 0, exitT = null;
    while (t < 40) {
      const drifting = c.s < sEnd;
      if (!drifting && exitT === null) exitT = t;
      const inp = drifting
        ? { raw, gas: 1, hand: 1, brake: 0, spd, reverse: false, crashing: false, on: true, road: roadInp(c, spd) }
        : { raw: 0, gas: 1, hand: 0, brake: 0, spd, reverse: false, crashing: false, on: true, road: roadInp(c, spd) };
      const o = lallaDriftAssist(c, inp, h);
      c.yawRate += (o.M / 2480 - 0.8 * c.yawRate) * h;
      c.beta += ((o.L / 1445) / spd - c.yawRate - 0.55 * c.beta) * h;
      c.body += c.yawRate * h;
      const phi = c.body + c.beta;
      c.x += spd * Math.sin(phi) * h;
      c.s += spd * Math.cos(phi) * h;
      const offN = (c.x - roadX(c.s)) / Math.hypot(1, roadSlope(c.s));
      if (drifting) {
        maxOff = Math.max(maxOff, Math.abs(offN));
        if (t > 1.5) hold.push(Math.abs(c.beta) * DEG);
        if (c.s > sEnd - 70) laneOff.push(offN);
      }
      if (exitT !== null && t > exitT + 1.5) { exitBeta = Math.abs(c.beta) * DEG; break; }
      t += h;
    }
    hold.sort((a, b) => a - b); laneOff.sort((a, b) => a - b);
    return { maxOff, holdMed: hold[hold.length >> 1], laneMed: laneOff[laneOff.length >> 1], exitBeta, endS: c.s };
  }
  // Plateau bend 1 (right, station 225-345): wide and narrow entries.
  for (const [spd, off0] of [[15, -3], [22, -3], [22, 3], [15, 3]]) {
    const r = runRoad({ s0: 170, off0, spd, dir: 1, sEnd: 430 });
    check(`road right bend spd${spd} entry off${off0} stays on road`, r.maxOff < 4.86, "maxOff " + r.maxOff.toFixed(2) + "m");
    check(`road right bend spd${spd} entry off${off0} slip hold 25-48deg`, r.holdMed > 25 && r.holdMed < 48, "median " + r.holdMed.toFixed(1));
    check(`road right bend spd${spd} entry off${off0} exit <12deg`, r.exitBeta < 12, "exit " + r.exitBeta.toFixed(1));
  }
  // Cliff bend 2 (left, station 610-730): wide entry both speeds.
  for (const spd of [15, 22]) {
    const r = runRoad({ s0: 560, off0: 3, spd, dir: -1, sEnd: 830 });
    check(`road left bend spd${spd} wide entry stays on road`, r.maxOff < 4.86, "maxOff " + r.maxOff.toFixed(2) + "m");
    check(`road left bend spd${spd} slip hold 25-48deg`, r.holdMed > 25 && r.holdMed < 48, "median " + r.holdMed.toFixed(1));
  }
  // Steering chooses line: full steer -> lane +2.5, partial steer -> +1.0.
  const full = runRoad({ s0: 170, off0: 0, spd: 15, dir: 1, sEnd: 430 });
  check("lane follows full steer to +2.5m", Math.abs(full.laneMed - 2.5) < 1.3, "laneMed " + full.laneMed.toFixed(2));
  const part = runRoad({ s0: 170, off0: 0, spd: 15, dir: 1, sEnd: 430, raw: 0.4 });
  check("lane follows partial steer to +1.0m", Math.abs(part.laneMed - 1.0) < 1.3, "laneMed " + part.laneMed.toFixed(2));
  // Normal driving: free in middle, soft wall only near edge.
  {
    const mid = { beta: 0, yawRate: 0, s: 170, x: roadX(170), body: Math.atan(roadSlope(170)) };
    const oMid = lallaDriftAssist(mid, { raw: 0, gas: 1, hand: 0, brake: 0, spd: 15, reverse: false, crashing: false, on: true, road: roadInp(mid, 15) }, 1 / 240);
    check("normal driving centre = no force", oMid.L === 0 && oMid.F === 0 && oMid.M === 0, JSON.stringify(oMid));
    const edge = { beta: 0, yawRate: 0, s: 170, x: roadX(170) + 4.2, body: Math.atan(roadSlope(170)) + 0.3 };
    const oEdge = lallaDriftAssist(edge, { raw: 0, gas: 1, hand: 0, brake: 0, spd: 15, reverse: false, crashing: false, on: true, road: roadInp(edge, 15) }, 1 / 240);
    check("normal driving at edge = zero (no self-slide)", oEdge.L === 0 && oEdge.F === 0 && oEdge.M === 0, JSON.stringify(oEdge));
    const oOff = lallaDriftAssist(edge, { raw: 1, gas: 1, hand: 1, brake: 0, spd: 15, reverse: false, crashing: false, on: false, road: roadInp(edge, 15) }, 1 / 240);
    check("toggle OFF with road = zero", oOff.L === 0 && oOff.F === 0 && oOff.M === 0, JSON.stringify(oOff));
  }
}

// No self-slide: straight no-input, gentle bend, brief tap, partial inputs.
{
  const cases = [
    ["straight no input", { raw: 0, gas: 0, hand: 0 }],
    ["gentle bend gas+partial steer", { raw: 0.4, gas: 0.7, hand: 0 }],
    ["full gas partial steer", { raw: 0.6, gas: 1, hand: 0 }],
    ["handbrake no steer", { raw: 0, gas: 0.5, hand: 1 }],
    ["handbrake small steer", { raw: 0.2, gas: 0.5, hand: 1 }],
  ];
  for (const [name, inp] of cases) {
    const c = { beta: 0, yawRate: 0 }; let any = false;
    for (let t = 0; t < 3; t += 1 / 240) {
      const o = lallaDriftAssist(c, { ...inp, brake: 0, spd: 15, reverse: false, crashing: false, on: true }, 1 / 240);
      if (o.M || o.L || o.F || o.active) any = true;
    }
    check("no self-slide: " + name, !any, "");
  }
  // Brief 0.08s tap must not enter; sustained does (covered above).
  const c = { beta: 0, yawRate: 0 }; let any = false;
  for (let t = 0; t < 1; t += 1 / 240) {
    const inp = t < 0.08 ? { raw: 1, gas: 1, hand: 1 } : { raw: 0, gas: 0, hand: 0 };
    const o = lallaDriftAssist(c, { ...inp, brake: 0, spd: 15, reverse: false, crashing: false, on: true }, 1 / 240);
    if (o.active) any = true;
  }
  check("brief tap does not enter drift", !any, "");
}
console.log(fails ? fails + " FAILURES" : "ALL PASS");
process.exit(fails ? 1 : 0);
