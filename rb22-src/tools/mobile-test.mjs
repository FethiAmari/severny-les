// Mobile / touch smoke test: layout, menu, touch controls, HUD at 390x844.
import { chromium } from 'playwright-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const EDGE = process.env.RB22_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const outDir = path.join(root, 'dev/shots');
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' });
const page = await ctx.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') logs.push('[error] ' + m.text()); });
await page.goto('file:///' + path.join(root, '../rb22.html').replace(/\\/g, '/') + '?test=1');
await page.waitForFunction(() => window.__rb22 && window.__rb22.state === 'menu', null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(outDir, 'mobile-menu.png') });
console.log('menu screenshot');

// Start via touch tap
await page.tap('#btnStart');
await page.waitForFunction(() => window.__rb22.state === 'grid', null, { timeout: 5000 });
await page.evaluate(() => window.__rb22.advance(2.3));
await page.waitForTimeout(1400);
await page.screenshot({ path: path.join(outDir, 'mobile-grid.png') });
console.log('grid', await page.evaluate(() => ({ state: window.__rb22.state, red: window.__rb22.lights.red, touchShown: document.getElementById('touch').classList.contains('show') })));

// Into the race + drive via touch buttons
await page.evaluate(() => { window.__rb22.advance(4.0); window.__rb22.setCam(2); });
const gasBox = await page.locator('#tGas').boundingBox();
await page.touchscreen.tap(gasBox.x + gasBox.width / 2, gasBox.y + gasBox.height / 2);
// pointerdown/up sequence through CDP: use mouse down on the element to emulate a held pointer
const cdp = await ctx.newCDPSession(page);
const pt = { x: gasBox.x + gasBox.width / 2, y: gasBox.y + gasBox.height / 2, id: 1 };
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
await page.waitForTimeout(300);
const held = await page.evaluate(() => ({ gas: window.__rb22.input.touch.gas, throttle: window.__rb22.input.state.throttle, active: document.getElementById('tGas').classList.contains('active') }));
await page.evaluate(() => window.__rb22.advance(2.2));
await page.waitForTimeout(1400);
await page.screenshot({ path: path.join(outDir, 'mobile-drive.png') });
const leftBox = await page.locator('#tLeft').boundingBox();
await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt, { x: leftBox.x + 30, y: leftBox.y + 30, id: 2 }] });
await page.waitForTimeout(200);
const steerHeld = await page.evaluate(() => ({ left: window.__rb22.input.touch.left, steer: window.__rb22.input.state.steer, gas: window.__rb22.input.touch.gas }));
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(400);
const released = await page.evaluate(() => ({ gas: window.__rb22.input.touch.gas, left: window.__rb22.input.touch.left }));
console.log('touch hold', { held, steerHeld, released });
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(outDir, 'mobile-drive2.png') });
const boxes = await page.evaluate(() => { const out = {}; for (const id of ['tLeft', 'tRight', 'tGas', 'tBrake', 'tShift', 'tCam', 'tReset']) { const r = document.getElementById(id).getBoundingClientRect(); out[id] = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; } return { vw: innerWidth, vh: innerHeight, boxes: out, status: document.getElementById('status').textContent }; });
console.log(JSON.stringify(boxes));
console.log('state', await page.evaluate(() => ({ state: window.__rb22.state, kmh: Math.round(window.__rb22.car.speed * 3.6), cam: window.__rb22.camName })));
// landscape phone layout
await page.setViewportSize({ width: 844, height: 390 });
await page.evaluate(() => { const r = window.__rb22; r.setCam(2); r.advance(0.3); });
await page.waitForTimeout(1600);
await page.screenshot({ path: path.join(outDir, 'mobile-landscape.png') });
const land = await page.evaluate(() => { const out = {}; for (const id of ['tLeft', 'tRight', 'tGas', 'tBrake', 'tShift', 'tCam', 'tReset', 'dash', 'pills', 'minimapWrap', 'timing']) { const r = document.getElementById(id).getBoundingClientRect(); out[id] = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; } return out; });
console.log('landscape boxes', JSON.stringify(land));
// start lights in landscape
await page.evaluate(() => { const r = window.__rb22; r.start(); r.advance(2.35); });
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(outDir, 'mobile-landscape-grid.png') });
console.log('errors:', logs.length ? logs : 'none');
await browser.close();
