// RB22 physics core — pure JS, no rendering deps.
// Arcade-sim F1 model: power-limited RWD, aero downforce/drag with active aero,
// combined-slip friction ellipse, load transfer, 8-speed auto/manual gearbox.
//
// Body frame: u = forward speed (m/s), v = lateral speed (m/s, + right),
// r = yaw rate (rad/s, + left). Heading yaw maps local -Z to world.

export const CAR = {
  mass: 798,            // kg (car + driver)
  a: 1.80,              // CoG -> front axle (m)
  b: 1.60,              // CoG -> rear axle (m)
  cgHeight: 0.30,
  Iz: 1080,             // yaw inertia kg m^2
  wheelRadius: 0.36,

  power: 750e3,         // W (ICE + ERS)
  powerTaper: [70, 99, 0.30], // full power until 70 m/s, tapered by 30% at 99 m/s
  maxTractionForce: 12500, // N at very low speed (torque cap)

  rho: 1.225,
  claNormal: 4.3,       // lift coefficient * area (downforce)
  cdaNormal: 1.45,
  claAero: 2.0,         // active aero open (low drag / low downforce)
  cdaAero: 0.98,
  frontAeroShare: 0.46,

  mu: 1.62,             // base tire friction
  loadSensitivity: 0.055, // mu falls slightly with load
  pacejkaB: 8.6,
  pacejkaC: 1.45,
  brakeMu: 1.55,
  brakeBias: 0.58,      // front share
  engineBrake: 900,     // N at lift-off (scaled by gear)

  rolling: 0.012,       // rolling resistance coefficient
  aeroOpenSpeed: 46,    // m/s
  aeroCloseSpeed: 40,

  idleRpm: 4000,
  shiftUpRpm: 14600,
  shiftDownRpm: 10200,
  maxRpm: 15200,
  shiftTime: 0.055,
  gearTopSpeeds: [104, 136, 168, 200, 232, 264, 297, 345], // km/h @ maxRpm

  steerRate: 3.2,
  steerReturn: 5.5,
  steerLock: 0.42,      // rad at standstill
  steerLatRef: 38,      // m/s^2 reference for speed-sensitive lock
  steerLockHigh: 0.020, // min lock at top speed

  assist: 0.55,         // 0 = raw, 1 = strong stability help
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const sign = (x) => (x < 0 ? -1 : 1);

export function createCar(state = {}) {
  return {
    // pose
    x: state.x ?? 0, z: state.z ?? 0, yaw: state.yaw ?? 0,
    // body velocities
    u: 0, v: 0, r: 0,
    // last accelerations (for camera / load transfer)
    ax: 0, ay: 0, ar: 0,
    // inputs
    steer: 0, steerAngle: 0,
    throttle: 0, brake: 0,
    // drivetrain
    gear: 1, reversing: false, reverseHold: 0,
    rpm: CAR.idleRpm, shiftTimer: 0, manual: false,
    aero: 0, aeroOpen: false, aeroLock: 0,
    // aggregates for HUD/camera
    speed: 0, slipF: 0, slipR: 0, fzf: 0, fzr: 0,
    downforce: 0, drag: 0,
    gearTopKmh: CAR.gearTopSpeeds,
    shiftFlash: 0,
    lastSurface: 1,
  };
}

// Surface: { grip (0..1+), drag (extra multiplier >=1), offTrack (bool) }
const DEFAULT_SURFACE = { grip: 1, drag: 1, offTrack: false };

export function stepCar(c, input, dt, surfaceAt, opts = {}) {
  const P = opts.params || CAR;
  dt = Math.min(Math.max(dt, 1e-4), 1 / 30);
  const surf = (surfaceAt ? surfaceAt(c.x, c.z) : null) || DEFAULT_SURFACE;
  c.lastSurface = surf.grip;
  const gripMul = surf.grip;

  // ---------------------------------------------------------------- steering
  const targetSteer = clamp(input.steer || 0, -1, 1);
  const steerRate = Math.abs(targetSteer) > Math.abs(c.steer) && targetSteer * c.steer >= 0 ? P.steerRate : P.steerReturn;
  c.steer += clamp(targetSteer - c.steer, -steerRate * dt, steerRate * dt);

  const spd0 = Math.hypot(c.u, c.v);
  // Speed-sensitive lock: full steering input asks for a cornering load a bit
  // below the current grip limit, so keyboard/gamepad full lock stays drivable.
  const downForLock = 0.5 * P.rho * P.claNormal * spd0 * spd0;
  const latLimit = P.brakeMu * 9.81 * Math.min(1, gripMul) * (1 + downForLock / (P.mass * 9.81));
  const lockTarget = ((P.a + P.b) * latLimit * 0.88) / Math.max(spd0 * spd0, 1);
  const lock = clamp(lockTarget, P.steerLockHigh, P.steerLock);
  c.steerAngle = c.steer * lock * (c.reversing ? -1 : 1);
  const delta = c.steerAngle;

  // ---------------------------------------------------------------- pedals
  let gas = clamp(input.throttle || 0, 0, 1);
  let brk = clamp(input.brake || 0, 0, 1);

  // Auto reverse: hold brake at standstill.
  if (!c.reversing) {
    if (brk > 0.5 && gas < 0.1 && Math.abs(c.u) < 0.6) c.reverseHold += dt;
    else c.reverseHold = 0;
    if (c.reverseHold > 0.4) {
      c.reversing = true; c.reverseHold = 0; c.gear = 1; c.shiftTimer = 0;
    }
  } else if (gas > 0.5 && c.u > -0.7) {
    // pressing the forward pedal while rolling backwards lightly is a brake,
    // releasing back to standstill returns to forward drive
    if (c.u > -0.6) { c.reversing = false; c.reverseHold = 0; }
  }
  if (c.reversing && brk < 0.05 && gas < 0.05) { /* coast */ }
  if (c.reversing) { const t = gas; gas = brk; brk = t; } // in reverse, gas pedal (S) drives backwards

  c.throttle = gas; c.brake = brk;

  // ---------------------------------------------------------------- aero
  const speed = spd0;
  // Active aero: opens on throttle on straights, closes on brake / steering.
  const straight = Math.abs(c.steer) < 0.18 && Math.abs(delta) < 0.035;
  const wantOpen = gas > 0.85 && straight && speed > P.aeroOpenSpeed && !c.reversing;
  const mustClose = brk > 0.05 || speed < P.aeroCloseSpeed || Math.abs(c.steer) > 0.45;
  if (wantOpen && !mustClose) c.aeroOpen = true;
  else if (mustClose || speed < P.aeroCloseSpeed) c.aeroOpen = false;
  c.aero += clamp((c.aeroOpen ? 1 : 0) - c.aero, -dt / 0.28, dt / 0.28);

  const v2 = speed * speed;
  const cla = mix(P.claNormal, P.claAero, c.aero);
  const cda = mix(P.cdaNormal, P.cdaAero, c.aero);
  const down = 0.5 * P.rho * cla * v2;
  const drag = 0.5 * P.rho * cda * v2;
  c.downforce = down; c.drag = drag;

  // ---------------------------------------------------------------- loads
  const L = P.a + P.b;
  const mg = P.mass * 9.81;
  const FzfStatic = mg * P.b / L;
  const FzrStatic = mg * P.a / L;
  // Use previous longitudinal acceleration for load transfer (explicit, stable).
  const transfer = P.mass * clamp(c.ax, -45, 35) * P.cgHeight / L;
  let Fzf = FzfStatic + down * P.frontAeroShare - transfer;
  let Fzr = FzrStatic + down * (1 - P.frontAeroShare) + transfer;
  Fzf = Math.max(180, Fzf); Fzr = Math.max(180, Fzr);
  c.fzf = Fzf; c.fzr = Fzr;

  // Load-sensitive friction: mu drops slightly as load rises.
  const muAt = (Fz) => P.mu * gripMul * (1 - P.loadSensitivity * (Fz / 4000 - 1));
  const muF = Math.max(0.25, muAt(Fzf));
  const muR = Math.max(0.25, muAt(Fzr));

  // ---------------------------------------------------------------- gearbox
  const topSpeeds = P.gearTopSpeeds;
  const gearTop = (g) => topSpeeds[g - 1] / 3.6; // m/s
  const absU = Math.abs(c.u);
  let revLimiter = 1; // manual gearbox: hitting the limiter cuts drive

  if (!c.reversing) {
    const rpmFor = (g, sp) => clamp(P.idleRpm + (P.maxRpm - P.idleRpm) * (sp / gearTop(g)), P.idleRpm, P.maxRpm + 400);
    if (c.shiftTimer > 0) {
      c.shiftTimer -= dt;
    } else if (c.manual) {
      c.rpm = rpmFor(c.gear, absU);
      if (input.shiftUp && c.gear < 8 && c.shiftTimer <= 0) { c.gear++; c.shiftTimer = P.shiftTime; c.shiftFlash = 1; }
      else if (input.shiftDown && c.gear > 1) { c.gear--; c.shiftTimer = P.shiftTime; c.shiftFlash = 1; }
    } else {
      c.rpm = rpmFor(c.gear, absU);
      if (c.gear < 8 && c.rpm > P.shiftUpRpm && c.throttle > 0.05 && c.shiftTimer <= 0) {
        c.gear++; c.shiftTimer = P.shiftTime; c.shiftFlash = 1;
      } else if (c.gear > 1 && c.rpm < P.shiftDownRpm && c.shiftTimer <= 0) {
        // downshift only if the lower gear wouldn't over-rev badly
        const nextRpm = rpmFor(c.gear - 1, absU);
        if (nextRpm < P.maxRpm + 200) { c.gear--; c.shiftTimer = P.shiftTime * 0.8; c.shiftFlash = 1; }
      }
    }
    // rpm during a shift: blend to the new gear target
    if (c.shiftTimer > 0) c.rpm = mix(c.rpm, rpmFor(c.gear, absU), 0.25);
    c.rpm = clamp(c.rpm + (c.throttle > 0.05 && absU < 3 ? 6000 * c.throttle * (1 - c.rpm / 14000) : 0) * dt, P.idleRpm - 500, P.maxRpm + 300);
    if (c.manual && c.shiftTimer <= 0 && c.rpm > P.shiftUpRpm + 200) revLimiter = 0.08;
  } else {
    c.rpm = clamp(P.idleRpm + (P.maxRpm - P.idleRpm) * 0.55 * (absU / 22), P.idleRpm, P.maxRpm);
  }
  c.shiftFlash = Math.max(0, c.shiftFlash - dt * 4);

  // ---------------------------------------------------------------- engine force
  let Fdrive = 0; // along +forward of car
  const driven = c.reversing ? -1 : 1;
  if (c.shiftTimer <= 0 || c.reversing) {
    const taperT = smoothstep(P.powerTaper[0], P.powerTaper[1], absU);
    const power = P.power * (1 - P.powerTaper[2] * taperT);
    const rpmFactor = 0.72 + 0.28 * clamp((c.rpm - 4000) / 8000, 0, 1); // a little torque fill low down
    const lowCap = P.maxTractionForce * (c.reversing ? 0.55 : 1);
    let force = Math.min(lowCap, (power * rpmFactor) / Math.max(absU, 4));
    if (c.reversing) force *= 1 - smoothstep(9, 13, absU);
    Fdrive = gas * force * driven * revLimiter;
  }
  // Traction control-ish cut when rear is sliding too much under power.
  const tcCut = 1 - 0.6 * P.assist * smoothstep(0.12, 0.34, Math.abs(c.slipR)) * clamp(gas * 1.2, 0, 1);
  Fdrive *= tcCut;

  // ---------------------------------------------------------------- tire lateral
  const fLat = (alpha) => {
    const a = Math.abs(alpha);
    const peak = Math.sin(P.pacejkaC * Math.atan(P.pacejkaB * 0.135));
    return (Math.sin(P.pacejkaC * Math.atan(P.pacejkaB * a)) / peak) * sign(alpha);
  };

  const absUc = Math.abs(c.u);
  const vb = Math.abs(c.u) > 0.3 ? c.u : (c.u >= 0 ? 0.3 : -0.3);
  const signU = sign(vb);
  // front axle velocity in car frame, then rotate into wheel frame
  // Yawing left (+r) moves the nose left (negative lateral) and the tail right.
  const vfLat = c.v - P.a * c.r;
  const cosD = Math.cos(delta), sinD = Math.sin(delta);
  const latW = vfLat * cosD - vb * sinD;
  const longW = vb * cosD + vfLat * sinD;
  const alphaF = Math.atan2(latW, Math.abs(longW) + 0.6);
  const alphaR = Math.atan2(c.v + P.b * c.r, Math.abs(vb) + 0.6);
  c.slipF = alphaF; c.slipR = alphaR;

  let FyF = -muF * Fzf * fLat(alphaF) * cosD;
  let FyR = -muR * Fzr * fLat(alphaR);

  // Stability assist: gentle yaw damping when the rear steps out beyond
  // what the steering asks for (helps keyboard / gamepad drivers).
  const rDesired = (vb * Math.tan(delta)) / (L + 0.0012 * vb * vb);
  const slide = Math.abs(alphaR) - 0.16;
  let MAssist = 0;
  if (slide > 0 && P.assist > 0) {
    // if sliding, cap rear lateral force recovery and damp yaw
    const k = P.assist * smoothstep(0.16, 0.5, Math.abs(alphaR));
    FyR *= 1 - 0.22 * k;
    const rOver = c.r - rDesired;
    MAssist = -k * P.Iz * 5.5 * rOver;
    // mild automatic countersteer toward the slide direction
    FyF *= 1 - 0.10 * k;
  }

  // ---------------------------------------------------------------- longitudinal forces
  const motion = Math.abs(c.u) > 0.25 ? sign(c.u) : (c.reversing ? -1 : 1);
  // Brake force (opposes current/target motion)
  const brakeDemand = brk * P.brakeMu * gripMul * (Fzf + Fzr);
  const FxFb = -motion * brakeDemand * P.brakeBias;
  const FxRb = -motion * brakeDemand * (1 - P.brakeBias);
  // Engine braking when off throttle (forward gears only)
  const engBrake = !c.reversing ? (1 - gas) * P.engineBrake * (0.4 + c.rpm / P.maxRpm) : 0;
  // Rear axle: drive + brake + engine brake share the friction ellipse
  let FxF = FxFb - motion * engBrake * 0.3;
  let FxR = Fdrive + FxRb - motion * engBrake * 0.7;

  // Combined slip: longitudinal force is capped by what is left of each axle's
  // friction circle after the lateral force has taken its share.
  const capF = muF * Fzf;
  const capR = muR * Fzr;
  const availF = Math.sqrt(Math.max(0, capF * capF - FyF * FyF));
  const availR = Math.sqrt(Math.max(0, capR * capR - FyR * FyR));
  // Braking is slightly more forgiving than cornering (brakeMu) but still combined-slip limited
  const bAvailF = Math.sqrt(Math.max(0, (P.brakeMu * gripMul * Fzf) ** 2 - FyF * FyF));
  const bAvailR = Math.sqrt(Math.max(0, (P.brakeMu * gripMul * Fzr) ** 2 - FyR * FyR));
  if (gas > 0.05 && Math.abs(Fdrive) > availR + 50) {
    // power oversteer cue: rear is using all its grip for drive
    c.slipR = sign(c.slipR || FyR || 1) * Math.max(Math.abs(c.slipR), 0.22 + 0.2 * (1 - availR / Math.max(1, capR + 0)));
  }
  FxF = clamp(FxF, -bAvailF, Math.max(availF, 0));
  FxR = clamp(FxR, -bAvailR, Math.max(availR, 0));

  // Off-track penalty: extra speed-proportional drag (snow plough)
  const snowDrag = surf.extraDrag ? surf.extraDrag * speed * P.mass : 0;

  // Sum body forces
  const forwardSign = Math.abs(c.u) > 0.05 ? sign(c.u) : 0;
  const Fx = FxF + FxR - forwardSign * drag - forwardSign * P.rolling * mg
    + FyF * sinD - forwardSign * snowDrag;

  // Low-speed: when nearly stopped and no throttle, hold still against tiny forces
  const lowBlend = smoothstep(1.2, 4.0, speed);

  c.ax = Fx / P.mass;
  c.ay = (FyF + FyR) / P.mass;

  // Body frame acceleration
  const du = c.ax - c.v * c.r;
  const dv = c.ay + c.u * c.r;

  // Yaw dynamics
  const M = -P.a * FyF + P.b * FyR + MAssist;
  const dr = M / P.Iz;

  // Low speed kinematic blend (prevents jitter when parking)
  let rNew = c.r + dr * dt;
  let vNew = c.v + dv * dt;
  if (lowBlend < 1) {
    const rKin = (vb * Math.tan(delta)) / L;
    rNew = mix(rKin, rNew, lowBlend);
    vNew = mix(vNew * lowBlend, vNew, lowBlend);
  }

  let uNew = c.u + du * dt;

  // Stop creep: if rolling slowly with no pedals, bleed to zero
  if (Math.abs(uNew) < 0.35 && gas < 0.02 && Math.abs(vNew) < 1.2 && speed < 1.0) {
    uNew *= 0.82; vNew *= 0.82; rNew *= 0.8;
  }
  // Aero drag must never push the car backwards
  if (!c.reversing) {
    if (c.u > 0 && uNew < 0 && gas < 0.02) uNew = 0;
    if (c.u < 0 && uNew > 0 && gas < 0.02 && brk < 0.02) uNew = 0;
  }

  // Clamp sanity
  uNew = clamp(uNew, -30, 130);
  vNew = clamp(vNew, -40, 40);
  rNew = clamp(rNew, -3.2, 3.2);
  c.u = uNew; c.v = vNew; c.r = rNew;

  // Integrate pose
  const sinY = Math.sin(c.yaw), cosY = Math.cos(c.yaw);
  // forward = (-sinY, -cosY), right = (cosY, -sinY)
  c.x += (-sinY * c.u + cosY * c.v) * dt;
  c.z += (-cosY * c.u - sinY * c.v) * dt;
  c.yaw += c.r * dt;
  // wrap yaw
  if (c.yaw > Math.PI) c.yaw -= Math.PI * 2;
  else if (c.yaw < -Math.PI) c.yaw += Math.PI * 2;

  c.speed = Math.hypot(c.u, c.v);
  c.ar = dr;
  return c;
}

// Reset pose/velocity (used for respawn / reset-to-track)
export function resetCar(c, x, z, yaw) {
  c.x = x; c.z = z; c.yaw = yaw;
  c.u = 0; c.v = 0; c.r = 0; c.ax = 0; c.ay = 0; c.ar = 0;
  c.steer = 0; c.steerAngle = 0; c.steerAngle = 0;
  c.gear = 1; c.reversing = false; c.reverseHold = 0; c.rpm = CAR.idleRpm;
  c.shiftTimer = 0; c.aero = 0; c.aeroOpen = false;
  return c;
}
