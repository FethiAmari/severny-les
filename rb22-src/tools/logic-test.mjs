// Headless functional test using window.__rb22.advance (deterministic sim, no rendering waits).
import { chromium } from 'playwright-core';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const EDGE = process.env.RB22_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('file:///' + path.join(root, '../rb22.html').replace(/\\/g, '/') + '?test=1');
await page.waitForFunction(() => window.__rb22 && window.__rb22.state === 'menu', null, { timeout: 60000 });

const results = await page.evaluate(() => {
  const r = window.__rb22, out = {};
  const info = () => { const c = r.car, q = r.trackQuery.query(c.x, c.z); return { state: r.state, kmh: +(c.speed * 3.6).toFixed(1), s: +q.s.toFixed(1), lat: +q.lat.toFixed(2), gear: c.gear, rpm: Math.round(c.rpm), lap: r.lapCount, cur: +r.curLap.toFixed(2), last: r.lastLap, best: r.bestLap, cross: r.crossings, awe: c.aeroOpen }; };

  // --- 1. menu -> grid countdown -> race
  r.start();
  out.afterStart = r.state;
  r.advance(2.2); out.midCountdown = { state: r.state, red: r.lights.red, lightsOn: document.getElementById('lights').classList.contains('on'), lit: document.querySelectorAll('#lights .lamp.lit').length };
  r.advance(1.5); out.lateCountdown = { state: r.state, red: r.lights.red, lit: document.querySelectorAll('#lights .lamp.lit').length };
  // free rev on grid + holding brake must not engage reverse
  r.advance(0.7, { throttle: 1 }); out.gridRev = { state: r.state, rpm: Math.round(r.car.rpm), kmh: +(r.car.speed * 3.6).toFixed(1), reversing: r.car.reversing };
  r.advance(1.0, { brake: 1 }); out.gridBrakeHold = { reversing: r.car.reversing, state: r.state };
  r.advance(2.5); out.afterCountdown = { state: r.state, red: r.lights.red, lightsOn: document.getElementById('lights').classList.contains('on') };
  out.raceStart = info();

  // --- 2. launch + line crossing
  r.advance(2.0, { throttle: 1 }); out.launch2s = info();
  r.advance(1.0, { throttle: 1 }); out.launch3s = info();
  out.hud = { speed: document.getElementById('speed').textContent, gear: document.getElementById('gear').textContent, time: document.getElementById('lapTime').textContent };

  // --- 3. autopilot lap
  const L = r.layout.L;
  function driveLap(maxT = 190) {
    let t = 0, minLat = 0, maxLat = 0, crashed = 0, maxKmh = 0;
    while (t < maxT) {
      const c = r.car, q = r.trackQuery.query(c.x, c.z);
      // look ahead for curvature -> target speed
      let kAhead = 0, kNear = 0;
      for (let d = 0; d <= 70; d += 7) { const kk = Math.abs(r.trackQuery.query(...(() => { const p = r.trackQuery.pointAt(q.s + d + 6, 0); return [p.x, p.z]; })()).k); kAhead = Math.max(kAhead, kk); if (d <= 20) kNear = Math.max(kNear, kk); }
      const target = Math.sqrt(1.55 * 9.81 / Math.max(kAhead, 0.0025)) * 0.86;
      const cur = c.speed;
      let throttle = 0, brake = 0;
      if (cur > target + 2.5) brake = Math.min(1, (cur - target) / 6); else throttle = cur < target - 1 ? 1 : 0.35;
      // steering toward look-ahead point on centerline
      const dist = 10 + cur * 0.32;
      const p = r.trackQuery.pointAt(q.s + dist, 0);
      const desired = Math.atan2(-(p.x - c.x), -(p.z - c.z));
      let d = desired - c.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const steer = Math.max(-1, Math.min(1, d * 2.2));
      r.advance(0.05, { throttle, brake, steer });
      t += 0.05;
      minLat = Math.min(minLat, q.lat); maxLat = Math.max(maxLat, q.lat); maxKmh = Math.max(maxKmh, c.speed * 3.6);
      if (r.lapCount > 1) break;
    }
    return { t: +t.toFixed(1), lap: r.lapCount, last: r.lastLap, best: r.bestLap, minLat: +minLat.toFixed(2), maxLat: +maxLat.toFixed(2), maxKmh: Math.round(maxKmh) };
  }
  out.lap1 = driveLap();
  out.hudAfterLap = { time: document.getElementById('lapTime').textContent, best: document.getElementById('bestTime').textContent, last: document.getElementById('lastTime').textContent, lap: document.getElementById('lapNum').textContent, banner: document.getElementById('banner').textContent };
  // second lap: drive until the next crossing (lapCount already 2)
  out.lap2 = (() => { const r0 = r.lapCount; r.advance(0.1, { throttle: 1 }); return { lapNow: r.lapCount, best: r.bestLap }; })();
  out.storedBest = (() => { try { return JSON.parse(localStorage.getItem('rb22.bestLap')); } catch (e) { return 'err'; } })();

  // --- 4. reset to track + invalidated lap
  r.advance(1.0, { throttle: 0.5 });
  r.setState('race');
  // move off line via teleport, then press R
  r.teleportS(600, 9, 0);
  r.advance(0.2);
  const beforeR = r.trackQuery.query(r.car.x, r.car.z).lat;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR' }));
  // handleAction is processed in frame loop; emulate via a tiny wait done outside. (skip: test reset via API in next section)

  // --- 5. wall collision containment: point car at barrier at speed
  r.teleportS(700, 5, 0);
  const p0 = r.trackQuery.pointAt(700, 0);
  const q0 = r.trackQuery.query(r.car.x, r.car.z);
  r.setCar(r.car.x, r.car.z, Math.atan2(-q0.rx, -q0.rz), 35); // heading right, toward the wall
  let maxLat = 0;
  for (let i = 0; i < 60; i++) { r.advance(0.05, { throttle: 0.5 }); const q = r.trackQuery.query(r.car.x, r.car.z); maxLat = Math.max(maxLat, Math.abs(q.lat)); if (q.lat < 2) break; }
  const qEnd = r.trackQuery.query(r.car.x, r.car.z);
  out.wall = { maxLat: +maxLat.toFixed(2), endLat: +qEnd.lat.toFixed(2), limit: +(r.layout.halfWidth + r.layout.kerbWidth + qEnd.runoff + 0.02).toFixed(2), endKmh: +(r.car.speed * 3.6).toFixed(1) };

  // --- 6. off-track snow
  r.teleportS(900, 10.5, 0);
  r.advance(0.05);
  out.snowGrip = r.car.lastSurface;
  r.advance(3, { throttle: 1 });
  out.snowAccel = { kmh: +(r.car.speed * 3.6).toFixed(1), surf: r.car.lastSurface };
  r.teleportS(920, 0, 0);
  r.advance(3, { throttle: 1 });
  out.asphaltAccel = { kmh: +(r.car.speed * 3.6).toFixed(1), surf: r.car.lastSurface };

  // --- 7. reverse
  r.advance(2, { brake: 0 });
  r.car.u = 0; r.car.v = 0; r.car.r = 0; r.car.reversing = false; r.car.reverseHold = 0;
  r.advance(0.8, { brake: 1 });
  out.reverse = { reversing: r.car.reversing, kmh: +(r.car.speed * 3.6).toFixed(1), gear: r.car.gear };
  r.advance(1.5, { throttle: 1 });
  out.reverseExit = { reversing: r.car.reversing, kmh: +(r.car.speed * 3.6).toFixed(1) };

  // --- 8. aero open at high speed on straight
  r.teleportS(120, 0, 55);
  r.car.gear = 6; r.car.rpm = 12000;
  r.advance(2.0, { throttle: 1 });
  out.aero = { open: r.car.aeroOpen, aero: +r.car.aero.toFixed(2), kmh: +(r.car.speed * 3.6).toFixed(1) };

  // --- 9. manual gearbox: rev limiter in 1st, then shift up
  r.teleportS(60, 0, 0); r.car.manual = true; r.car.gear = 1; r.car.reversing = false; r.car.rpm = 4000;
  r.advance(8, { throttle: 1 });
  out.manual1st = { gear: r.car.gear, kmh: +(r.car.speed * 3.6).toFixed(1), rpm: Math.round(r.car.rpm) };
  r.advance(0.1, { throttle: 1, shiftUp: true });
  out.manualShift = { gear: r.car.gear, kmh: +(r.car.speed * 3.6).toFixed(1) };
  r.advance(4, { throttle: 1 });
  out.manual2nd = { gear: r.car.gear, kmh: +(r.car.speed * 3.6).toFixed(1), rpm: Math.round(r.car.rpm) };
  r.car.manual = false;
  return out;
});
console.log(JSON.stringify(results, null, 1));

// --- key-driven reset test through the real loop (wait for a few frames)
await page.evaluate(() => { const r = window.__rb22; r.start(); r.skipCountdown(); });
await page.waitForFunction(() => window.__rb22.state === 'race', null, { timeout: 8000 });
await page.evaluate(() => { const r = window.__rb22; r.teleportS(600, 9, 0); });
await page.waitForTimeout(600);
const before = await page.evaluate(() => ({ lat: window.__rb22.trackQuery.query(window.__rb22.car.x, window.__rb22.car.z).lat, cut: false }));
await page.keyboard.press('KeyR');
await page.waitForFunction(() => Math.abs(window.__rb22.trackQuery.query(window.__rb22.car.x, window.__rb22.car.z).lat) < 2.5, null, { timeout: 8000 }).catch(() => {});
const after = await page.evaluate(() => ({ lat: window.__rb22.trackQuery.query(window.__rb22.car.x, window.__rb22.car.z).lat, kmh: window.__rb22.car.speed * 3.6, big: document.getElementById('bigCount').textContent }));
console.log('reset key test', { beforeLat: +before.lat.toFixed(2), afterLat: +after.lat.toFixed(2), kmh: +after.kmh.toFixed(1), big: after.big });

// pause / resume via keyboard
await page.keyboard.press('KeyP');
await page.waitForFunction(() => window.__rb22.state === 'paused', null, { timeout: 8000 });
await page.keyboard.press('Enter');
await page.waitForFunction(() => window.__rb22.state === 'race', null, { timeout: 8000 });
console.log('pause/resume ok');
const camBefore = await page.evaluate(() => window.__rb22.camName);
await page.keyboard.press('KeyC');
await page.waitForFunction((prev) => window.__rb22.camName !== prev, camBefore, { timeout: 8000 });
console.log('camera cycle ok', camBefore, '->', await page.evaluate(() => window.__rb22.camName));
console.log('errors:', errs.length ? errs : 'none');
await browser.close();
