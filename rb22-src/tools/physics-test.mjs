// Node test harness for the physics core (no browser required).
import { createCar, stepCar, CAR, resetCar } from '../src/physics.js';

const DT = 1 / 240;
const kmh = (v) => v * 3.6;

function run(label, inputFn, seconds, opts = {}, { startU = 0, startGear = 1 } = {}) {
  const c = createCar();
  c.u = startU; c.gear = startGear;
  c.rpm = CAR.idleRpm + (CAR.maxRpm - CAR.idleRpm) * Math.min(1, startU / (CAR.gearTopSpeeds[startGear - 1] / 3.6));
  const log = [];
  let t = 0, nextLog = 0;
  let maxLat = 0, maxSlip = 0, minU = 1e9, maxU = -1e9;
  for (let i = 0; i < seconds / DT; i++) {
    const inp = inputFn(t, c);
    stepCar(c, inp, DT, null, opts);
    t += DT;
    const latG = (Math.abs(c.ay + c.u * 0)) / 9.81;
    maxLat = Math.max(maxLat, Math.abs(c.ay) / 9.81);
    maxSlip = Math.max(maxSlip, Math.abs(c.slipR));
    maxU = Math.max(maxU, c.u); minU = Math.min(minU, c.u);
    if (t >= nextLog) {
      log.push({ t: +t.toFixed(2), kmh: +kmh(c.u).toFixed(1), gear: c.gear, rpm: Math.round(c.rpm), latG: +(Math.abs(c.ay) / 9.81).toFixed(2), slipR: +c.slipR.toFixed(3), slipF: +c.slipF.toFixed(3), yaw: +(c.r).toFixed(3), aero: +c.aero.toFixed(2), off: Math.hypot(c.x, c.z) });
      nextLog += opts.logEvery ?? 1;
    }
  }
  console.log(`\n== ${label} ==`);
  if (opts.print !== false) for (const r of log) console.log(JSON.stringify(r));
  console.log(`summary: maxKmh=${kmh(maxU).toFixed(1)} minKmh=${kmh(minU).toFixed(1)} maxLatG=${maxLat.toFixed(2)} maxSlipR=${maxSlip.toFixed(2)} dist=${Math.hypot(c.x, c.z).toFixed(1)}m endKmh=${kmh(c.u).toFixed(1)} gear=${c.gear} yaw=${c.r.toFixed(3)}`);
  return { c, log };
}

// 1) acceleration
{
  const marks = {};
  const t0 = Date.now();
  const c = createCar();
  let t = 0;
  for (let i = 0; i < 60 / DT; i++) {
    stepCar(c, { throttle: 1, brake: 0, steer: 0 }, DT);
    t += DT;
    for (const target of [100, 200, 300, 320]) {
      if (!marks[target] && kmh(c.u) >= target) marks[target] = +t.toFixed(2);
    }
  }
  console.log('\nACCEL 0-100/200/300/320:', marks, 'top:', kmh(c.u).toFixed(1), 'km/h at 60s, gear', c.gear, 'aero', c.aero.toFixed(2), `(sim ${Date.now() - t0}ms)`);
}

// 2) braking from ~300 km/h
{
  const c = createCar();
  c.u = 300 / 3.6; c.gear = 7; c.rpm = 14000;
  let t = 0, x0 = c.x, dist = 0;
  let doneAt = null, maxDecel = 0, prevU = c.u;
  for (let i = 0; i < 20 / DT && c.u > 0.5; i++) {
    stepCar(c, { throttle: 0, brake: 1, steer: 0 }, DT);
    t += DT;
    maxDecel = Math.max(maxDecel, (prevU - c.u) / DT / 9.81);
    prevU = c.u;
    dist = Math.hypot(c.x - x0, c.z);
  }
  console.log(`BRAKE 300->0: ${t.toFixed(2)}s, ${dist.toFixed(1)}m, peak ${maxDecel.toFixed(2)}g endU=${c.u.toFixed(2)} gear=${c.gear}`);
}

// 3) step steer at speed (constant throttle to hold speed)
for (const speed of [120, 200, 280]) {
  const c = createCar();
  c.u = speed / 3.6;
  c.gear = Math.max(1, Math.min(8, CAR.gearTopSpeeds.findIndex((s) => s >= speed) + 1));
  c.rpm = 12000;
  let maxLat = 0;
  for (let i = 0; i < 6 / DT; i++) {
    const t = i * DT;
    stepCar(c, { throttle: 0.45, brake: 0, steer: t > 0.5 ? 1 : 0 }, DT);
    maxLat = Math.max(maxLat, Math.abs(c.ay) / 9.81);
  }
  console.log(`STEP STEER ${speed} km/h: after 5s u=${kmh(c.u).toFixed(0)}km/h r=${c.r.toFixed(3)} v=${c.v.toFixed(2)} latG=${(Math.abs(c.ay)/9.81).toFixed(2)} maxLatG=${maxLat.toFixed(2)} slipR=${c.slipR.toFixed(3)} spin=${Math.abs(c.slipR) > 0.6 ? 'YES' : 'no'}`);
}

// 4) full throttle corner exit from 80 km/h with full lock
{
  const c = createCar();
  c.u = 80 / 3.6; c.gear = 2; c.rpm = 11000;
  let ok = true;
  for (let i = 0; i < 5 / DT; i++) {
    stepCar(c, { throttle: 1, brake: 0, steer: 1 }, DT);
    if (Math.abs(c.r) > 2.5) ok = false;
  }
  console.log(`POWER CORNER 80 km/h: u=${kmh(c.u).toFixed(0)} r=${c.r.toFixed(2)} slipR=${c.slipR.toFixed(2)} slipF=${c.slipF.toFixed(2)} x=${c.x.toFixed(0)} z=${c.z.toFixed(0)} stable=${ok}`);
}

// 5) slalom at 200 km/h
{
  const c = createCar();
  c.u = 200 / 3.6; c.gear = 5; c.rpm = 12500;
  let maxLat = 0;
  for (let i = 0; i < 8 / DT; i++) {
    const t = i * DT;
    const s = Math.sin(t * 2.6) > 0 ? 1 : -1;
    stepCar(c, { throttle: 0.4, brake: 0, steer: s * (Math.sin(t * 2.6) * 0.9) }, DT);
    maxLat = Math.max(maxLat, Math.abs(c.ay) / 9.81);
  }
  console.log(`SLALOM 200 km/h: u=${kmh(c.u).toFixed(0)} km/h maxLatG=${maxLat.toFixed(2)} slipR=${c.slipR.toFixed(2)} r=${c.r.toFixed(2)} yawOK=${Number.isFinite(c.yaw)}`);
}

// 6) reverse
{
  const c = createCar();
  for (let i = 0; i < 1 / DT; i++) stepCar(c, { throttle: 0, brake: 1, steer: 0 }, DT);
  const rev = c.reversing;
  for (let i = 0; i < 3 / DT; i++) stepCar(c, { throttle: 0, brake: 1, steer: 0 }, DT);
  console.log(`REVERSE: engaged=${rev} u=${c.u.toFixed(2)} (${kmh(c.u).toFixed(1)} km/h)`);
  for (let i = 0; i < 2 / DT; i++) stepCar(c, { throttle: 1, brake: 0, steer: 0 }, DT);
  console.log(`REVERSE->FWD: reversing=${c.reversing} u=${c.u.toFixed(2)} kmh=${kmh(c.u).toFixed(1)} gear=${c.gear}`);
}

// 7) surface grip effect: snow corner at 100 km/h
{
  const snow = () => ({ grip: 0.34, extraDrag: 0.35, offTrack: true });
  const c = createCar();
  c.u = 100 / 3.6; c.gear = 3; c.rpm = 12000;
  let maxLat = 0;
  for (let i = 0; i < 3 / DT; i++) {
    stepCar(c, { throttle: 0.3, brake: 0, steer: 1 }, DT, snow);
    maxLat = Math.max(maxLat, Math.abs(c.ay) / 9.81);
  }
  console.log(`SNOW corner 100 km/h: u=${kmh(c.u).toFixed(0)} maxLatG=${maxLat.toFixed(2)} slipR=${c.slipR.toFixed(2)}`);
}
