// Capture the title screen of rb22.html (mountDrive menu, untouched art + RB22 credit line).
// Usage: node tools/reskin-shot.mjs [tag]
import { chromium } from "playwright-core";
import path from "path";
import fs from "fs";
const root = process.cwd();
const outDir = path.join(root, "dev", "shots");
fs.mkdirSync(outDir, { recursive: true });
const tag = process.argv[2] || "title";
const browser = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const logs = [];
page.on("pageerror", (e) => logs.push("[pageerror] " + e.message));
await page.goto("file:///" + path.join(root, "../rb22.html").replace(/\\/g, "/") + "?lang=ru", { waitUntil: "commit", timeout: 120000 });
await page.waitForFunction(() => document.body.classList.contains("titleScene"), null, { timeout: 240000 });
await page.waitForFunction(() => !!document.getElementById("rb22Credit"), null, { timeout: 60000 }).catch(() => console.log("credit element missing"));
await page.waitForTimeout(5000);
const info = await page.evaluate(() => {
  const el = document.getElementById("rb22Credit");
  if (!el) return null;
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  return { rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], display: cs.display, text: el.textContent };
});
console.log("credit:", JSON.stringify(info));
await page.screenshot({ path: path.join(outDir, tag + "-title.png"), timeout: 240000 });
const m = await browser.newPage({ viewport: { width: 420, height: 860 } });
await m.goto("file:///" + path.join(root, "../rb22.html").replace(/\\/g, "/") + "?lang=ru", { waitUntil: "commit", timeout: 120000 });
await m.waitForFunction(() => document.body.classList.contains("titleScene"), null, { timeout: 240000 });
await m.waitForFunction(() => !!document.getElementById("rb22Credit"), null, { timeout: 60000 }).catch(() => console.log("mobile credit missing"));
await m.waitForTimeout(4000);
console.log("mobile credit:", JSON.stringify(await m.evaluate(() => {
  const el = document.getElementById("rb22Credit");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], display: getComputedStyle(el).display };
})));
await m.screenshot({ path: path.join(outDir, tag + "-title-mobile.png"), timeout: 240000 });
console.log("errors:", logs.slice(0, 8).join("\n") || "none");
await browser.close();
