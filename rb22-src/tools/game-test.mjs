// Visual smoke test of ../rb22.html in headless Edge. Uses the deterministic sim hook for driving states
// (SwiftShader renders far below real time), then waits for a rendered frame before each screenshot.
import { chromium } from 'playwright-core';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const EDGE = process.env.RB22_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const outDir = path.join(root, 'dev/shots');
fs.mkdirSync(outDir, { recursive: true });
const only = process.argv.slice(2);
const W = Number(process.env.RB22_W || 1280), H = Number(process.env.RB22_H || 720);

const browser = await chromium.launch({
  executablePath: EDGE, headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
const url = 'file:///' + path.join(root, '../rb22.html').replace(/\\/g, '/') + '?test=1';
const t0 = Date.now();
await page.goto(url);
await page.waitForFunction(() => window.__rb22 && (window.__rb22.state === 'menu' || window.__rb22.bootError), null, { timeout: 60000 });
console.log('boot', ((Date.now() - t0) / 1000).toFixed(1) + 's');
const sleep = (ms) => page.waitForTimeout(ms);
const frames = async (n = 2) => { await page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => { k++; if (k >= n) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n); };
const shot = async (name) => { if (only.length && !only.includes(name)) return; await page.screenshot({ path: path.join(outDir, `game-${name}.png`) }); console.log('shot', name); };
const info = async () => page.evaluate(() => { const r = window.__rb22, c = r.car, q = r.trackQuery.query(c.x, c.z); return { state: r.state, kmh: +(c.speed * 3.6).toFixed(0), gear: c.gear, s: +q.s.toFixed(0), lat: +q.lat.toFixed(1), lap: r.lapCount, cam: r.camName, off: c.lastSurface < 0.9 }; });

await sleep(1200);
await shot('menu');

await page.click('#btnStart');
await sleep(200);
await page.evaluate(() => window.__rb22.advance(2.35));
await frames(2);
await shot('grid-lights');
console.log('grid', await info());

await page.evaluate(() => { window.__rb22.advance(4.2); window.__rb22.advance(2.7, { throttle: 1 }); window.__rb22.setCam(0); });
await frames(2);
await shot('cockpit-drive');
console.log('cockpit', await info());

await page.evaluate(() => { window.__rb22.setCam(1); window.__rb22.advance(0.6, { throttle: 1 }); });
await frames(2);
await shot('tcam-drive');

await page.evaluate(() => { window.__rb22.setCam(2); window.__rb22.advance(1.2, { throttle: 1 }); });
await frames(2);
await shot('chase-drive');
console.log('chase', await info());

// cornering shots at speed
const spots = [
  ['t4-chase', 1300, 30, 2, 0.9],
  ['esses-chase', 640, 52, 2, 0.8],
  ['t13-chase', 2700, 22, 2, 0.8],
  ['t4-cockpit', 1300, 30, 0, 0.9],
  ['t4-tcam', 1300, 30, 1, 0.9],
  ['snow-offtrack', 880, 14, 2, 0.9],
];
for (const [name, s, u, cam, adv] of spots) {
  await page.evaluate(({ s, u, cam, adv }) => {
    const r = window.__rb22;
    r.teleportS(s, cam === 0 ? 0 : (name => 0)(), u);
    r.car.gear = u > 45 ? 4 : u > 25 ? 3 : 2; r.car.rpm = 11500;
    r.setCam(cam);
    r.advance(adv, { throttle: name === 'snow-offtrack' ? 1 : 0.55 });
    r.setCam(cam);
  }, { name, s, u, cam, adv });
  await frames(2);
  await shot(name);
  console.log(name, await info());
}

// snow off-track: put the car on the snow strip
await page.evaluate(() => { const r = window.__rb22; const p = r.trackQuery.pointAt(905, 12.5); r.setCar(p.x, p.z, r.car.yaw, 22); r.setCam(2); r.advance(0.5, { throttle: 1 }); });
await frames(2);
await shot('offtrack');
console.log('offtrack', await info());

// force a lap banner for the screenshot
await page.evaluate(() => {
  const r = window.__rb22;
  r.teleportS(r.layout.L - 40, 0, 45);
  r.advance(3.0, { throttle: 1 });
});
await frames(2);
await shot('lap-banner');
console.log('afterCross', await info());

console.log('errors:', logs.length ? logs.slice(0, 10) : 'none');
await browser.close();
