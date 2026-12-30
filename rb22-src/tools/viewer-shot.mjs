// Screenshot dev/viewer.html from several angles with headless Edge + Playwright.
import { chromium } from 'playwright-core';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EDGE = process.env.RB22_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const views = process.argv.slice(2).length ? process.argv.slice(2) : ['side', 'front34', 'rear34', 'cockpit', 'chase'];
const outDir = path.resolve(__dirname, '../dev/shots');
import fs from 'fs';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text()); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
const url = 'file:///' + path.resolve(__dirname, '../dev/viewer.html').replace(/\\/g, '/');
await page.goto(url);
await page.waitForFunction(() => window.__viewer, null, { timeout: 20000 }).catch(() => console.log('viewer not ready'));
await page.waitForTimeout(400);
for (const v of views) {
  await page.evaluate((name) => window.__viewer && window.__viewer.setView(name), v);
  await page.waitForTimeout(250);
  const file = path.join(outDir, `${v}.png`);
  await page.screenshot({ path: file });
  console.log('shot', file);
}
await browser.close();
