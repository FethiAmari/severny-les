// Generates a preview SVG + stats for the circuit layout.
import fs from 'fs';
import { buildLayout, createTrackQuery } from '../src/track-data.js';

const L = buildLayout();
const q = createTrackQuery(L);
let minR = Infinity, minI = 0, maxK = 0;
for (let i = 0; i < L.N; i++) {
  const k = Math.abs(L.k[i]);
  if (k > maxK) { maxK = k; minR = 1 / k; minI = i; }
}
// corners: local maxima of |k| above 1/150
const corners = [];
for (let i = 0; i < L.N; i++) {
  const a = Math.abs(L.k[(i - 1 + L.N) % L.N]), b = Math.abs(L.k[i]), c = Math.abs(L.k[(i + 1) % L.N]);
  if (b > a && b > c && b > 1 / 160) corners.push({ s: i * L.ds, r: 1 / b, dir: L.k[i] > 0 ? 'L' : 'R' });
}
// merge close corners
const merged = [];
for (const c of corners) {
  const last = merged[merged.length - 1];
  if (last && c.s - last.s < 40) { if (c.r < last.r) Object.assign(last, c); } else merged.push({ ...c });
}
console.log(`Length: ${(L.L / 1000).toFixed(3)} km, samples ${L.N}, ds ${L.ds.toFixed(2)} m`);
console.log(`Tightest radius: ${minR.toFixed(1)} m at s=${(minI * L.ds).toFixed(0)} (${L.k[minI] > 0 ? 'L' : 'R'})`);
console.log('Corners:', merged.map((c, i) => `T${i + 1} ${c.dir} R=${c.r.toFixed(0)}m @${c.s.toFixed(0)}m`).join(' | '));
// self proximity check: min distance between samples >80m apart along track
let minSep = Infinity, sepInfo = null;
for (let i = 0; i < L.N; i += 2) for (let j = i + 40; j < L.N; j += 2) {
  if (L.N - j + i < 40) continue;
  const d = Math.hypot(L.x[i] - L.x[j], L.z[i] - L.z[j]);
  if (d < minSep) { minSep = d; sepInfo = [i * L.ds, j * L.ds]; }
}
console.log(`Min separation between distant track parts: ${minSep.toFixed(1)} m at s=${sepInfo[0].toFixed(0)} / ${sepInfo[1].toFixed(0)}`);

// SVG
let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
for (let i = 0; i < L.N; i++) { minX = Math.min(minX, L.x[i]); maxX = Math.max(maxX, L.x[i]); minZ = Math.min(minZ, L.z[i]); maxZ = Math.max(maxZ, L.z[i]); }
const pad = 40, W = 1100, sc = Math.min((W - pad * 2) / (maxX - minX), 600 / (maxZ - minZ));
const ox = pad - minX * sc, oz = pad - minZ * sc;
const X = (x) => (x * sc + ox).toFixed(1), Z = (z) => (z * sc + oz).toFixed(1);
let path = '';
for (let i = 0; i <= L.N; i++) { const j = i % L.N; path += (i ? ' L' : 'M') + X(L.x[j]) + ',' + Z(L.z[j]); }
let inner = '', outer = '';
for (let i = 0; i <= L.N; i++) {
  const j = i % L.N, hw = L.halfWidth;
  inner += (i ? ' L' : 'M') + X(L.x[j] - L.rx[j] * hw) + ',' + Z(L.z[j] - L.rz[j] * hw);
  outer += (i ? ' L' : 'M') + X(L.x[j] + L.rx[j] * hw) + ',' + Z(L.z[j] + L.rz[j] * hw);
}
let kerbs = '';
for (let i = 0; i < L.N; i += 2) {
  if (!L.kerb[i]) continue;
  const side = L.k[i] > 0 ? 1 : -1, hw = L.halfWidth + L.kerbWidth / 2;
  kerbs += `<line x1="${X(L.x[i] + L.rx[i] * hw * side)}" y1="${Z(L.z[i] + L.rz[i] * hw * side)}" x2="${X(L.x[(i + 2) % L.N] + L.rx[i] * hw * side)}" y2="${Z(L.z[(i + 2) % L.N] + L.rz[i] * hw * side)}" stroke="${L.k[i] > 0 ? '#e33' : '#39f'}" stroke-width="3"/>`;
}
let marks = '';
merged.forEach((c, i) => {
  const p = q.pointAt(c.s, 0);
  marks += `<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="4" fill="#ff0"/><text x="${X(p.x) + 6}" y="${Z(p.z) - 6}" fill="#ff0" font-size="13">T${i + 1} R${c.r.toFixed(0)}</text>`;
});
const st = q.pointAt(0, 0);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="640" style="background:#0c1420">
<path d="${inner}" fill="none" stroke="#fff" stroke-width="1" opacity=".5"/>
<path d="${outer}" fill="none" stroke="#fff" stroke-width="1" opacity=".5"/>
<path d="${path}" fill="none" stroke="#5cf" stroke-width="${(L.ds * sc * 1.2).toFixed(1)}" opacity=".55"/>
${kerbs}${marks}
<circle cx="${X(st.x)}" cy="${Z(st.z)}" r="6" fill="#0f0"/><text x="${X(st.x) + 8}" y="${Z(st.z) + 4}" fill="#0f0" font-size="14">START</text>
${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => { const s = k * 400; if (s > L.L) return ''; const p = q.pointAt(s, 0); return `<text x="${X(p.x)}" y="${Z(p.z)}" fill="#aaa" font-size="11">${s}m</text>`; }).join('')}
</svg>`;
fs.writeFileSync(new URL('./layout.svg', import.meta.url), svg);
console.log('wrote layout.svg');
