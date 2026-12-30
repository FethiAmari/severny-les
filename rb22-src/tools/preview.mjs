// Screenshot the RB22 GLB from a given camera. Usage:
//   node tools/preview.mjs <name> "eye=0,0.86,0.08&fov=55&yaw=0&pitch=-0.08"
// Multiple shots: node tools/preview.mjs shot1 "..." shot2 "..."
import { chromium } from "playwright-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const outDir = path.join(root, "dev", "shots");
fs.mkdirSync(outDir, { recursive: true });

const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".png": "image/png", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const f = path.join(root, u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const args = process.argv.slice(2);
const shots = [];
for (let i = 0; i < args.length; i += 2) shots.push([args[i], args[i + 1] || ""]);

const browser = await chromium.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"]
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on("console", (m) => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 200)); });
page.on("pageerror", (e) => console.log("[pageerror]", e.message.slice(0, 200)));
for (const [name, query] of shots) {
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${port}/tools/model-preview.html?${query}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.__error);
  if (err) { console.log(name, "ERROR", err); continue; }
  await page.waitForTimeout(1500);
  const file = path.join(outDir, name + ".png");
  await page.screenshot({ path: file, timeout: 60000 });
  console.log(name, "in", ((Date.now() - t0) / 1000).toFixed(1) + "s", "->", file);
}
await browser.close();
server.close();
