// RB22 — Northern Forest Ring. Entry point: wires physics, rendering, audio, HUD and race flow.
import * as THREE from 'three';
import { buildLayout, createTrackQuery, TRACK_DEFAULTS } from './track-data.js';
import { buildTrack, samplePoint, barrierLat } from './track-mesh.js';
import { buildScenery } from './scenery.js';
import { CAR, createCar, stepCar, resetCar } from './physics.js';
import { buildCar, CAR_DIMS } from './car-model.js';
import { createEnvironment, createRenderer } from './env.js';
import { GameAudio } from './audio.js';
import { createInput } from './input.js';
import { createHud, fmtTime } from './hud.js';

const params = new URLSearchParams(location.search);
const FIXED = 1 / 120;
const CAM_NAMES = ['COCKPIT', 'T-CAM', 'CHASE'];
const ASSIST_STEPS = [0.25, 0.55, 0.8];
const STORE = {
  get(k, d) { try { const v = localStorage.getItem('rb22.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('rb22.' + k, JSON.stringify(v)); } catch (e) { /* file:// or private mode */ } },
};

const hud = createHud();
const input = createInput();
const audio = new GameAudio();

// ------------------------------------------------------------------ boot (after first paint so the loading screen shows)
hud.setLoading(true, 'Preparing the circuit…');
requestAnimationFrame(() => setTimeout(boot, 30));

let renderer, scene, camera, layout, trackQuery, track, scenery, carRig, carGroup, bodyTilt, sun, hemi, envTex;
let wallMats = [];
let L = 0, halfWidth = 0, kerbWidth = 0;
let state = 'loading';
let prevState = 'race';
let car = null;
let camIndex = 0;
let time = 0;
let raceClock = 0, lapStartTime = 0, curLap = 0, lastLap = null, bestLap = null, lapCount = 1;
let crossings = 0, prevS = 0, lapCut = false, cutWarnT = 0;
let lightsT = 0, lightsRed = 0, lightsGreen = false, lightsGoAt = 4.4;
let gridPose = { x: 0, z: 0, yaw: 0, s: 0, lat: 0 };
let shake = 0, shakeKick = 0, pitchS = 0, rollS = 0, bounceS = 0;
let chaseYaw = 0; const chasePos = new THREE.Vector3(), chaseLook = new THREE.Vector3();
let wallCooldown = 0, prevGear = 1, bigTimer = 0;
let manual = STORE.get('manual', false);
let assistIdx = STORE.get('assistIdx', 1);
let muted = STORE.get('muted', false);
let hintsOn = true;
let testMode = params.has('test');
const visState = { u: 0, speed: 0, steer: 0, steerAngle: 0, gear: 1, rpm: CAR.idleRpm, throttle: 0, brake: 0, aero: 0, aeroOpen: false, manual: false, reversing: false, shiftFlash: 0 };
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

const surfaceAt = (x, z) => {
  const q = trackQuery.query(x, z);
  const a = Math.abs(q.lat);
  if (a <= halfWidth) return { grip: 1, drag: 1, offTrack: false };
  if (a <= halfWidth + kerbWidth && q.kerb) return { grip: 0.94, drag: 1, offTrack: false };
  return { grip: 0.42, drag: 1, extraDrag: 0.075, offTrack: true };
};

function boot() {
  try {
    const canvas = document.getElementById('game');
    renderer = createRenderer(canvas, { shadow: true, pixelRatio: Math.min(window.devicePixelRatio || 1, 1.6) });
    renderer.shadowMap.type = THREE.PCFShadowMap;
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b1526, 0.0046);
    camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.03, 4200);

    layout = buildLayout();
    ({ L, halfWidth, kerbWidth } = layout);
    trackQuery = createTrackQuery(layout);

    // environment map first (uses its own temporary scene)
    envTex = createEnvironment(renderer);
    scene.environment = envTex;
    scene.environmentIntensity = 0.95;

    track = buildTrack(layout);
    scene.add(track.group);
    track.group.traverse((o) => { const m = o.material; if (m && m.isMeshStandardMaterial) m.envMapIntensity = 0.22; });

    scenery = buildScenery(layout, trackQuery);
    scene.add(scenery.group);
    scenery.group.traverse((o) => { const m = o.material; if (m && m.isMeshStandardMaterial) m.envMapIntensity = 0.18; });

    // lights
    hemi = new THREE.HemisphereLight(0x86a8e8, 0x1b2840, 0.62);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xc8dcff, 1.45);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -7.5; sun.shadow.camera.right = 7.5; sun.shadow.camera.top = 7.5; sun.shadow.camera.bottom = -7.5;
    sun.shadow.camera.near = 2; sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025;
    scene.add(sun); scene.add(sun.target);
    // cool fill from the opposite side (no shadow) to keep the livery readable
    const fill = new THREE.DirectionalLight(0x6f93d8, 0.5);
    fill.position.set(-10, 14, -12);
    scene.add(fill);

    // car
    carRig = buildCar();
    carGroup = new THREE.Group();
    bodyTilt = new THREE.Group();
    bodyTilt.add(carRig.group);
    carGroup.add(bodyTilt);
    scene.add(carGroup);

    // physics + settings
    bestLap = STORE.get('bestLap', null);
    if (bestLap != null && !(bestLap > 0)) bestLap = null;
    manual = !!manual;
    CAR.assist = ASSIST_STEPS[Math.max(0, Math.min(ASSIST_STEPS.length - 1, assistIdx | 0))];
    audio.muted = !!muted;
    applyMute();
    car = createCar();
    car.manual = manual;

    // grid slot
    const p = samplePoint(layout, L - 11, 2.1);
    gridPose = { x: p.x, z: p.z, yaw: Math.atan2(-p.tx, -p.tz), s: L - 11, lat: 2.1 };
    resetCar(car, gridPose.x, gridPose.z, gridPose.yaw);
    prevS = gridPose.s;
    carGroup.position.set(car.x, 0, car.z);
    carGroup.rotation.y = car.yaw;
    chaseYaw = car.yaw;
    chasePos.set(car.x + Math.sin(car.yaw) * 6.6, 2.05, car.z + Math.cos(car.yaw) * 6.6);
    chaseLook.set(car.x, 0.6, car.z);

    hud.buildMinimap(layout, { x: 0, z: 0 });
    hud.setMenuInfo({ best: bestLap, manual, assist: CAR.assist, camera: CAM_NAMES[camIndex] });

    // UI wiring
    hud.el.btnStart?.addEventListener('click', () => beginRace());
    hud.el.btnCam?.addEventListener('click', () => { cycleCamera(); refreshMenu(); });
    hud.el.btnManual?.addEventListener('click', () => { toggleManual(); refreshMenu(); });
    hud.el.btnAssist?.addEventListener('click', () => { assistIdx = (assistIdx + 1) % ASSIST_STEPS.length; CAR.assist = ASSIST_STEPS[assistIdx]; STORE.set('assistIdx', assistIdx); refreshMenu(); });
    hud.el.btnMute?.addEventListener('click', () => { toggleMute(); refreshMenu(); });
    hud.el.btnResume?.addEventListener('click', () => { resumeRace(); });
    hud.el.btnRestart?.addEventListener('click', () => { restartRace(); });
    hud.el.btnCam2?.addEventListener('click', () => { cycleCamera(); refreshMenu(); });
    input.bindTouch(document);

    addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', () => { if (document.hidden && (state === 'race' || state === 'grid')) pauseRace(); });
    // resume audio on first user gesture
    const gesture = () => { audio.init(); audio.setMuted(!!muted); };
    addEventListener('pointerdown', gesture, { once: false, passive: true });
    addEventListener('keydown', gesture, { passive: true });

    onResize();
    hud.setLoading(false);
    enterMenu();

    window.__rb22 = {
      car, layout, trackQuery, track, scenery, renderer, scene, camera, audio, input, hud,
      get state() { return state; }, get camName() { return CAM_NAMES[camIndex]; }, get bestLap() { return bestLap; },
      get lapCount() { return lapCount; }, get curLap() { return curLap; }, get lastLap() { return lastLap; },
      get raceClock() { return raceClock; }, CAR_DIMS,
      setState: (s) => { state = s; }, setCam: (i) => { camIndex = ((i % 3) + 3) % 3; }, setCar: (x, z, yaw, u = 0) => { resetCar(car, x, z, yaw); car.u = u; car.gear = u > 25 ? 4 : 1; car.rpm = 9000; prevS = trackQuery.query(x, z).s; chaseYaw = yaw; chasePos.set(x + Math.sin(yaw) * 6.6, 2.0, z + Math.cos(yaw) * 6.6); chaseLook.set(x, 0.6, z); },
      start: () => beginRace(), skipCountdown: () => { lightsGoAt = 0; lightsT = 10; },
      teleportS: (s, lat = 0, u = 0) => { const p = samplePoint(layout, s, lat); window.__rb22.setCar(p.x, p.z, Math.atan2(-p.tx, -p.tz), u); },
      refreshMenu, advance,
    get lights() { return { red: lightsRed, green: lightsGreen, lightsT }; },
      get crossings() { return crossings; }, get lapStartTime() { return lapStartTime; },
    };

    if (params.has('autostart')) { beginRace(); if (testMode) { lightsGoAt = 0.05; lightsT = 10; } }
    lastT = performance.now();
    requestAnimationFrame(frame);
  } catch (err) {
    console.error(err);
    hud.setLoading(true, 'Failed to start: ' + (err && err.message ? err.message : err));
    window.__rb22 = { bootError: String(err && err.stack || err) };
  }
}

// ------------------------------------------------------------------ helpers / state changes
function applyMute() {
  if (audio.ready) audio.setMuted(!!muted);
  hud.setSound(!muted);
  if (hud.el.btnMute) hud.el.btnMute.textContent = `Sound: ${muted ? 'Off' : 'On'}`;
}
function toggleMute() {
  muted = !muted; STORE.set('muted', muted);
  if (!audio.ready) audio.init();
  applyMute();
}
function toggleManual() {
  manual = !manual; STORE.set('manual', manual);
  car.manual = manual; CAR.manual = manual;
}
function cycleCamera() { camIndex = (camIndex + 1) % CAM_NAMES.length; }
function refreshMenu() { hud.setMenuInfo({ best: bestLap, manual, assist: CAR.assist, camera: CAM_NAMES[camIndex] }); }

function enterMenu() {
  state = 'menu';
  hud.setMenuVisible(true); hud.setPauseVisible(false); hud.setHudVisible(false); hud.showTouch(false);
  hud.showBig(null); hud.setLights(0, false);
  carRig.parts.driver.visible = true;
  refreshMenu();
}

function beginRace() {
  audio.init(); audio.resume();
  hud.setMenuVisible(false); hud.setPauseVisible(false); hud.setHudVisible(true);
  hud.showTouch(input.state.usingTouch || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches));
  resetCar(car, gridPose.x, gridPose.z, gridPose.yaw);
  car.manual = manual; car.assist = CAR.assist;
  prevS = gridPose.s; prevGear = 1;
  raceClock = 0; lapStartTime = 0; curLap = 0; lastLap = null; lapCount = 1; crossings = 0; lapCut = false;
  lightsT = 0; lightsRed = 0; lightsGreen = false;
  lightsGoAt = 4.4 + Math.random() * 0.9;
  hud.setLights(0, false);
  hud.setHudVisible(true);
  state = 'grid';
  hud.showBig(null); bigTimer = 0;
  input.clearEdges();
  audio.beep(440, 0.08, 0.08, 'square'); // "lights on" cue
}

function restartRace() {
  hud.setPauseVisible(false);
  beginRace();
}
function pauseRace() {
  if (state !== 'race' && state !== 'grid') return;
  prevState = state; state = 'paused';
  hud.setPauseVisible(true);
  audio.resume();
}
function resumeRace() {
  if (state !== 'paused') return;
  state = prevState;
  hud.setPauseVisible(false);
  input.clearEdges();
  lastT = performance.now();
}

function resetToTrack() {
  if (state !== 'race') return;
  const q = trackQuery.query(car.x, car.z);
  const p = samplePoint(layout, q.s, Math.max(-halfWidth * 0.5, Math.min(halfWidth * 0.5, q.lat * 0.3)));
  resetCar(car, p.x, p.z, Math.atan2(-p.tx, -p.tz));
  prevS = q.s;
  if (crossings > 0) { lapCut = true; cutWarnT = 2.5; }
  chaseYaw = car.yaw;
  shakeKick = 0.35;
  hud.showBig('RESET', 'back on track');
  bigTimer = 1.2;
}

// ------------------------------------------------------------------ simulation
function stepSim(h, inp, firstSub) {
  if (state === 'grid') {
    // free-rev on the grid, locked in place (no auto-reverse while waiting for lights out)
    const prevRpm = car.rpm;
    stepCar(car, { steer: 0, throttle: inp.throttle, brake: 0 }, h, surfaceAt);
    car.x = gridPose.x; car.z = gridPose.z; car.yaw = gridPose.yaw;
    car.u = 0; car.v = 0; car.r = 0; car.speed = 0;
    car.reversing = false; car.reverseHold = 0; car.gear = 1; car.shiftTimer = 0;
    car.throttle = inp.throttle; car.brake = inp.brake;
    // throttle blips the engine against the limiter while stationary
    if (inp.throttle > 0.05) car.rpm = Math.min(13900, prevRpm + 9500 * inp.throttle * (1 - prevRpm / 15000) * h);
    else car.rpm = Math.max(CAR.idleRpm, prevRpm - 7000 * h);
    return;
  }
  if (state !== 'race') return;
  stepCar(car, {
    steer: inp.steer, throttle: inp.throttle, brake: inp.brake,
    shiftUp: firstSub && inp.shiftUp, shiftDown: firstSub && inp.shiftDown,
  }, h, surfaceAt);

  // ---------------------------------------------------------------- walls
  const q = trackQuery.query(car.x, car.z);
  const wallLimit = halfWidth + kerbWidth + q.runoff + 0.02;
  if (Math.abs(q.lat) > wallLimit) {
    const side = Math.sign(q.lat);
    const latC = side * wallLimit;
    const dx = q.rx * (latC - q.lat), dz = q.rz * (latC - q.lat);
    car.x += dx; car.z += dz;
    // impact strength from velocity into the wall
    const sinY = Math.sin(car.yaw), cosY = Math.cos(car.yaw);
    const vx = -sinY * car.u + cosY * car.v, vz = -cosY * car.u - sinY * car.v;
    const into = (vx * q.rx + vz * q.rz) * side; // + = moving toward the wall
    const tang = vx * q.tx + vz * q.tz;
    if (into > 0.5 && wallCooldown <= 0) {
      wallCooldown = 0.35;
      const impact = Math.min(1, into / 26 + Math.abs(tang) / 120);
      shakeKick = Math.max(shakeKick, 0.25 + impact * 0.9);
      audio.impact(impact);
      if (impact > 0.35 && bigTimer <= 0 && into > 6) { hud.showBig('CONTACT', 'wall'); bigTimer = 0.8; }
    }
    // reflect velocity
    const vn = vx * q.rx + vz * q.rz, vt = vx * q.tx + vz * q.tz;
    const vnNew = -vn * 0.18;
    const vtNew = vt * (1 - 0.12 * Math.min(1, Math.abs(into) / 12));
    const uNew = vtNew * cosY * -0 + 0; // convert below
    // world (vx,vz) -> body (u,v): forward=(-sinY,-cosY), right=(cosY,-sinY)
    const wx = q.tx * vtNew + q.rx * vnNew, wz = q.tz * vtNew + q.rz * vnNew;
    car.u = wx * -sinY + wz * -cosY;
    car.v = wx * cosY + wz * -sinY;
    car.r *= 0.5;
    // nudge heading along the wall so the car slides instead of sticking
    const tIdx = q.i;
    const desiredYaw = Math.atan2(-q.tx * Math.sign(vt || 1), -q.tz * Math.sign(vt || 1));
    let d = desiredYaw - car.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    car.yaw += Math.max(-0.06, Math.min(0.06, d * 0.35));
    car.speed = Math.hypot(car.u, car.v);
  }

  // ---------------------------------------------------------------- lap counting
  const s = q.s;
  if (prevS > L * 0.72 && s < L * 0.28) {
    // forward crossing of the start/finish line
    crossings++;
    if (crossings === 1) {
      lapStartTime = raceClock; // timer starts at the line
      lapCut = false;
    } else {
      const lt = raceClock - lapStartTime;
      lastLap = lt;
      if (!lapCut && lt > 15) {
        if (bestLap == null || lt < bestLap) {
          bestLap = lt; STORE.set('bestLap', bestLap);
          hud.showBanner('NEW BEST LAP', fmtTime(lt), 'best');
        } else {
          hud.showBanner(`LAP ${lapCount} COMPLETE`, `${fmtTime(lt)}  ·  ${(lt - bestLap >= 0 ? '+' : '') + (lt - bestLap).toFixed(3)}`, '');
        }
        audio.beep(880, 0.16, 0.14, 'triangle'); audio.beep(1320, 0.22, 0.12, 'triangle');
      } else {
        hud.showBanner('LAP NOT COUNTED', lapCut ? 'reset was used on this lap' : 'lap under the minimum time', 'warn');
      }
      lapCount++;
      lapStartTime = raceClock; lapCut = false;
      if (hud.el.lapNum) hud.el.lapNum.textContent = lapCount;
    }
  } else if (prevS < L * 0.28 && s > L * 0.72 && crossings > 0) {
    crossings--; // reversed over the line
  }
  prevS = s;
}

// ------------------------------------------------------------------ per-frame camera
function angleLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function updateCamera(dt, hideDriverRef) {
  if (!camera) return;
  const mode = CAM_NAMES[camIndex];
  const asp = camera.aspect || 1.6;
  let fovT = 60, hideDriver = false, near = 0.06;
  if (state === 'menu' || state === 'loading') {
    const ang = time * 0.22 + 0.75;
    const r = 7.6;
    camera.position.set(car.x + Math.sin(ang) * r, 1.75 + Math.sin(time * 0.31) * 0.25, car.z + Math.cos(ang) * r);
    camera.up.set(0, 1, 0);
    camera.lookAt(car.x - Math.sin(car.yaw) * 0.3, 0.48, car.z - Math.cos(car.yaw) * 0.3);
    fovT = 40;
    hideDriver = false;
  } else if (mode === 'COCKPIT') {
    hideDriver = true; near = 0.025;
    tmpV.copy(CAR_DIMS.eye); bodyTilt.localToWorld(tmpV);
    camera.position.copy(tmpV);
    bodyTilt.getWorldQuaternion(tmpQ);
    camera.quaternion.copy(tmpQ);
    camera.rotateY(-car.steer * 0.10);
    camera.rotateZ(-car.ay * 0.0035 + car.steer * 0.012);
    camera.rotateX(-0.03);
    fovT = 75 + Math.min(15, car.speed * 0.18);
  } else if (mode === 'T-CAM') {
    tmpV.set(0, 1.045, 0.42); bodyTilt.localToWorld(tmpV);
    camera.position.copy(tmpV);
    bodyTilt.getWorldQuaternion(tmpQ);
    camera.quaternion.copy(tmpQ);
    camera.rotateY(-car.steer * 0.07);
    camera.rotateX(-0.075);
    fovT = 70 + Math.min(15, car.speed * 0.16);
  } else {
    const yawT = car.reversing && car.speed > 1 ? car.yaw : car.yaw;
    chaseYaw = angleLerp(chaseYaw, yawT, Math.min(1, dt * 4.2));
    const fx = -Math.sin(chaseYaw), fz = -Math.cos(chaseYaw);
    const narrowK = Math.max(0, 1.1 - asp);
    const dist = (6.1 + Math.min(1.3, car.speed * 0.011)) * (1 + narrowK * 0.45);
    const h = (1.92 + Math.min(0.45, car.speed * 0.0045)) * (1 + narrowK * 0.3);
    tmpV.set(car.x - fx * dist, h, car.z - fz * dist);
    chasePos.lerp(tmpV, 1 - Math.exp(-dt * 7));
    tmpV.set(car.x + fx * 2.4, 0.72, car.z + fz * 2.4);
    chaseLook.lerp(tmpV, 1 - Math.exp(-dt * 10));
    camera.position.copy(chasePos);
    camera.up.set(0, 1, 0);
    camera.lookAt(chaseLook);
    if (car.steer) camera.rotateZ(-car.steer * 0.025);
    fovT = 58 + Math.min(19, car.speed * 0.17);
  }
  // portrait / narrow screens: widen the vertical FOV so the horizontal view stays usable
  if (asp < 1.15 && state !== 'menu' && state !== 'loading') {
    const widen = (base, cap) => Math.min(cap, (360 / Math.PI) * Math.atan(Math.tan((base * Math.PI) / 360) / Math.max(0.45, asp / 1.15)));
    fovT = widen(fovT, mode === 'CHASE' ? 88 : 98);
  }
  // camera shake (speed rumble + off-track + impacts)
  const off = car.lastSurface < 0.9 && car.speed > 3;
  const rumble = 0.0011 * Math.pow(car.speed / 35, 2) + (off ? 0.012 * Math.min(1, car.speed / 22) : 0);
  shake += (rumble - shake) * Math.min(1, dt * 7);
  shakeKick *= Math.exp(-dt * 6.5);
  const amp = shake + shakeKick * 0.05;
  if (amp > 0.0002 && (state === 'race' || state === 'grid')) {
    camera.position.x += (Math.random() - 0.5) * amp * 2;
    camera.position.y += (Math.random() - 0.5) * amp * 2;
    camera.position.z += (Math.random() - 0.5) * amp * 2;
    camera.rotateZ((Math.random() - 0.5) * amp * 0.35);
    camera.rotateX((Math.random() - 0.5) * amp * 0.25);
  }
  if (Math.abs(camera.fov - fovT) > 0.02) {
    camera.fov += (fovT - camera.fov) * Math.min(1, dt * 4.5);
  }
  if (Math.abs(camera.near - near) > 1e-4) camera.near = near;
  camera.updateProjectionMatrix();
  hideDriverRef.value = hideDriver;
}

// ------------------------------------------------------------------ start-light countdown
function advanceCountdown(dt, quiet) {
  lightsT += dt;
  const nRed = Math.min(5, Math.floor((lightsT - 0.5) / 0.62) + 1);
  if (lightsT < 0.5) {
    if (lightsRed !== 0) { lightsRed = 0; hud.setLights(0, false); }
  } else if (lightsRed < nRed && nRed <= 5 && lightsT < lightsGoAt) {
    lightsRed = nRed; hud.setLights(lightsRed, false); if (!quiet) audio.beep(520, 0.09, 0.13, 'square');
  }
  if (lightsT >= lightsGoAt) {
    // lights out — go!
    lightsGreen = false; lightsRed = 0; hud.setLights(0, false); if (!quiet) audio.beep(990, 0.3, 0.2, 'square');
    state = 'race'; raceClock = 0; lapStartTime = 0; curLap = 0; crossings = 0; lapCount = 1; lastLap = null;
    wallCooldown = 0; acc = 0;
  }
}

// ------------------------------------------------------------------ test hook: deterministic simulation without rendering
function advance(seconds, ctrl = {}) {
  const inp = { steer: ctrl.steer || 0, throttle: ctrl.throttle || 0, brake: ctrl.brake || 0, shiftUp: !!ctrl.shiftUp, shiftDown: !!ctrl.shiftDown };
  if (ctrl.shiftUp) { inp.shiftUp = true; }
  let first = true;
  const steps = Math.max(1, Math.round(seconds / FIXED));
  for (let k = 0; k < steps; k++) {
    if (state === 'grid') advanceCountdown(FIXED, true);
    if (state === 'race') raceClock += FIXED;
    if (state === 'race' || state === 'grid') {
      stepSim(FIXED, inp, first);
      if (wallCooldown > 0) wallCooldown -= FIXED;
    }
    first = false;
    if (bigTimer > 0) { bigTimer -= FIXED; if (bigTimer <= 0) hud.showBig(null); }
    if (cutWarnT > 0) cutWarnT -= FIXED;
  }
  if (state === 'race') curLap = crossings > 0 ? raceClock - lapStartTime : raceClock;
  if (car.gear !== prevGear) prevGear = car.gear;
  carGroup.position.set(car.x, 0, car.z); carGroup.rotation.y = car.yaw;
  chaseYaw = car.yaw;
  const fx = -Math.sin(car.yaw), fz = -Math.cos(car.yaw);
  chasePos.set(car.x - fx * 6.5, 2.0, car.z - fz * 6.5);
  chaseLook.set(car.x + fx * 2.4, 0.72, car.z + fz * 2.4);
  camIndex = 2;
}

// ------------------------------------------------------------------ main loop
let lastT = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (!(dt > 0)) dt = 1 / 60;
  dt = Math.min(dt, 0.05);
  time += dt;

  // ---------------------------------------------------------------- input + global actions
  const inp = input.read();
  const ed = input.takeEdges();
  for (const act of ed.actions) handleAction(act, inp);
  inp.shiftUp = ed.shiftUp; inp.shiftDown = ed.shiftDown;

  if (state === 'paused') {
    // still render, nothing simulates
  } else if (state === 'grid') {
    advanceCountdown(dt, false);
  }

  // ---------------------------------------------------------------- physics substeps
  if (state === 'race' || state === 'grid') {
    acc += dt;
    let n = 0;
    const maxSteps = 8;
    while (acc >= FIXED && n < maxSteps) {
      if (state === 'race') raceClock += FIXED;
      stepSim(FIXED, inp, n === 0);
      acc -= FIXED; n++;
    }
    if (acc > FIXED * maxSteps) acc = 0;
    if (wallCooldown > 0) wallCooldown -= dt;
    if (state === 'race') {
      const tEnd = raceClock - (crossings > 0 ? lapStartTime : 0);
      curLap = crossings > 0 ? raceClock - lapStartTime : raceClock;
      // gear shift sound
      if (car.gear !== prevGear) { if (car.gear > prevGear) audio.shift(true); else audio.shift(false); prevGear = car.gear; }
    }
  }

  // ---------------------------------------------------------------- timers / UI ephemeral
  if (bigTimer > 0) { bigTimer -= dt; if (bigTimer <= 0) { hud.showBig(null); } }
  if (cutWarnT > 0) cutWarnT -= dt;

  // ---------------------------------------------------------------- car visuals
  const speed = car.speed;
  carGroup.position.set(car.x, 0, car.z);
  carGroup.rotation.y = car.yaw;
  const pitchT = Math.max(-0.035, Math.min(0.035, car.ax * 0.0011));
  const rollT = Math.max(-0.032, Math.min(0.032, car.ay * 0.0012));
  pitchS += (pitchT - pitchS) * Math.min(1, dt * 7);
  rollS += (rollT - rollS) * Math.min(1, dt * 7);
  bounceS = 0.0025 * Math.sin(time * 21) * Math.min(1, speed / 30) + 0.004 * Math.sin(time * 7.3) * Math.min(1, speed / 60);
  bodyTilt.rotation.x = pitchS;
  bodyTilt.rotation.z = rollS;
  bodyTilt.position.y = bounceS;
  const visualSteer = car.steerAngle; // wheel steering angle (rad)

  const hideRef = { value: false };
  updateCamera(dt, hideRef);

  Object.assign(visState, {
    u: car.u, speed: car.speed, steer: car.steer, steerAngle: visualSteer,
    gear: car.gear, rpm: car.rpm, throttle: car.throttle, brake: car.brake,
    aero: car.aero, aeroOpen: car.aeroOpen, manual: car.manual, reversing: car.reversing, shiftFlash: car.shiftFlash,
  });
  // wheels shouldn't spin while locked on the grid
  if (state === 'grid') visState.u = 0;
  carRig.update(visState, dt, { driver: !hideRef.value });

  // shadow + headlights follow the car
  sun.position.set(car.x + 14, 32, car.z + 11);
  sun.target.position.set(car.x, 0, car.z);
  sun.target.updateMatrixWorld();

  // scenery + light pool
  scenery.update(dt, time, camera.position, { x: car.x, z: car.z }, speed);
  // 3D gantry lamps mirror the start-light state
  for (let i = 0; i < track.lights.length; i++) {
    const l = track.lights[i];
    const lit = (state === 'grid') && i < lightsRed;
    l.mat.emissiveIntensity = lit ? 3.4 : 0.03;
    l.mat.color.setHex(lit ? 0xff3a30 : 0x1a0505);
  }

  // audio
  audio.update({
    rpm: car.rpm, throttle: state === 'grid' || state === 'race' ? car.throttle : 0,
    speed: state === 'race' || state === 'paused' ? car.speed : 0,
    slipF: car.slipF, slipR: car.slipR, offTrack: car.lastSurface < 0.9,
    active: state === 'race' || state === 'grid',
  }, dt);

  // HUD
  if (state !== 'menu') {
    hud.update(dt, {
      curLap, bestLap, lastLap, lap: lapCount, speed: state === 'grid' ? 0 : car.speed, gear: car.gear,
      rpm: car.rpm, aeroOpen: car.aeroOpen, offTrack: car.lastSurface < 0.9 && state === 'race', manual: car.manual,
      assist: CAR.assist, camName: CAM_NAMES[camIndex], x: car.x, z: car.z, yaw: car.yaw, reversing: car.reversing,
    });
  }

  renderer.render(scene, camera);
}

function handleAction(act, inp) {
  if (act === 'mute') { toggleMute(); }
  if (state === 'menu') {
    if (act === 'confirm') beginRace();
    else if (act === 'camera') { cycleCamera(); refreshMenu(); }
    else if (act === 'manual') { toggleManual(); refreshMenu(); }
    return;
  }
  if (act === 'pause') {
    if (state === 'paused') resumeRace(); else pauseRace();
    return;
  }
  if (state === 'paused') {
    if (act === 'confirm') resumeRace();
    return;
  }
  if (act === 'camera') cycleCamera();
  else if (act === 'reset') resetToTrack();
  else if (act === 'manual') toggleManual();
  else if (act === 'help') { hintsOn = !hintsOn; hud.setHints(hintsOn); }
}

function onResize() {
  if (!renderer) return;
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(w, h, false);
  if (camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
}
