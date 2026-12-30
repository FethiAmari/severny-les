// Track centerline sampling + fast nearest-point queries (pure data, no meshes).
import * as THREE from 'three';

// Control points [x, z] in driving order (clockwise loop, start straight heads -Z).
// "Northern Forest Ring" — ~2.9 km flowing winter circuit.
export const TRACK_POINTS = [
  [0, 30],
  [0, -60],
  [0, -190],
  [-4, -320],
  [12, -450],   // T1 braking
  [70, -545],
  [165, -590],
  [270, -575],  // T2
  [355, -520],
  [440, -472],  // esses
  [530, -440],
  [615, -370],
  [665, -270],  // T3 fast sweeper
  [670, -170],
  [640, -85],   // T4 hairpin
  [570, -40],
  [495, -60],
  [445, -135],
  [420, -235],  // north back straight
  [395, -345],
  [350, -420],  // T5
  [280, -430],
  [225, -385],  // T6
  [195, -300],
  [175, -190],  // south back straight
  [160, -80],
  [145, 10],    // T7
  [110, 60],
  [55, 72],
  [15, 55],
];

export const TRACK_DEFAULTS = {
  halfWidth: 6.6,      // road half width (m)
  kerbWidth: 1.3,
  samples: 1400,
  startCoord: [0, -20],
  cornerKerbMin: 0.0045, // |curvature| (1/m) above which kerbs appear
};

export function buildLayout(opts = {}) {
  const o = { ...TRACK_DEFAULTS, ...opts };
  const pts2 = o.points || TRACK_POINTS;
  const curve = new THREE.CatmullRomCurve3(
    pts2.map((p) => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal');
  curve.arcLengthDivisions = 4000;
  const L = curve.getLength();
  const N = o.samples;
  const ds = L / N;
  const raw = curve.getSpacedPoints(N); // N+1 points, last == first
  raw.pop();

  // per-sample tangent / right / signed curvature (smoothed)
  const tx = new Float32Array(N), tz = new Float32Array(N);
  const rx = new Float32Array(N), rz = new Float32Array(N);
  const kRaw = new Float32Array(N), k = new Float32Array(N);
  const px = new Float32Array(N), pz = new Float32Array(N);
  for (let i = 0; i < N; i++) { px[i] = raw[i].x; pz[i] = raw[i].z; }
  for (let i = 0; i < N; i++) {
    const a = (i - 2 + N) % N, b = (i + 2) % N;
    let dx = px[b] - px[a], dz = pz[b] - pz[a];
    const m = Math.hypot(dx, dz) || 1;
    dx /= m; dz /= m;
    tx[i] = dx; tz[i] = dz;
    rx[i] = -dz; rz[i] = dx; // right-hand side of travel
  }
  // yaw from forward vector: forward = (-sinθ, -cosθ)
  const yawOf = (i) => Math.atan2(-tx[i], -tz[i]);
  for (let i = 0; i < N; i++) {
    const a = (i - 3 + N) % N, b = (i + 3) % N;
    let d = yawOf(b) - yawOf(a);
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    kRaw[i] = d / (6 * ds); // + = left turn
  }
  // smooth curvature (gaussian-ish window)
  const win = 10;
  for (let i = 0; i < N; i++) {
    let s = 0, w = 0;
    for (let j = -win; j <= win; j++) {
      const g = 1 - Math.abs(j) / (win + 1);
      s += kRaw[(i + j + N) % N] * g; w += g;
    }
    k[i] = s / w;
  }

  // roll arrays so sample 0 sits at the start/finish line
  let sIdx = 0, best = Infinity;
  for (let i = 0; i < N; i++) {
    const d = (px[i] - o.startCoord[0]) ** 2 + (pz[i] - o.startCoord[1]) ** 2;
    if (d < best) { best = d; sIdx = i; }
  }
  const roll = (arr) => { const out = new arr.constructor(N); for (let i = 0; i < N; i++) out[i] = arr[(i + sIdx) % N]; return out; };
  const P = roll(px), Q = roll(pz), TX = roll(tx), TZ = roll(tz), RX = roll(rx), RZ = roll(rz), K = roll(k);
  const layout = { N, L, ds, x: P, z: Q, tx: TX, tz: TZ, rx: RX, rz: RZ, k: K, halfWidth: o.halfWidth, kerbWidth: o.kerbWidth, cornerKerbMin: o.cornerKerbMin };
  layout.kerb = new Uint8Array(N);
  for (let i = 0; i < N; i++) layout.kerb[i] = Math.abs(K[i]) > o.cornerKerbMin ? 1 : 0;
  // widen kerbs a bit around corner entries/exits
  const kern = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (layout.kerb[i]) for (let j = -8; j <= 8; j++) kern[(i + j + N) % N] = 1;
  }
  layout.kerb = kern;
  // runoff distance to barrier: more at fast corners & braking zones
  layout.runoff = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const kk = Math.min(1, Math.abs(K[i]) / 0.02);
    layout.runoff[i] = 4.2 + 4.5 * kk + (layout.kerb[i] ? 1.5 : 0);
  }
  return layout;
}

export function createTrackQuery(layout) {
  const { N, L, ds, x, z, tx, tz, rx, rz } = layout;
  const cell = 14;
  const grid = new Map();
  const key = (cx, cz) => cx * 100003 + cz;
  for (let i = 0; i < N; i++) {
    const cx = Math.floor(x[i] / cell), cz = Math.floor(z[i] / cell);
    const kk = key(cx, cz);
    let arr = grid.get(kk);
    if (!arr) { arr = []; grid.set(kk, arr); }
    arr.push(i);
  }
  const wrapI = (i) => ((i % N) + N) % N;
  const wrapS = (s) => ((s % L) + L) % L;

  function nearestIndex(px, pz) {
    const cx = Math.floor(px / cell), cz = Math.floor(pz / cell);
    let bi = -1, bd = Infinity;
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const arr = grid.get(key(cx + ox, cz + oz));
      if (!arr) continue;
      for (let j = 0; j < arr.length; j++) {
        const i = arr[j];
        const d = (x[i] - px) ** 2 + (z[i] - pz) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
    }
    if (bi < 0 || bd > 40 * 40) {
      for (let i = 0; i < N; i += 2) {
        const d = (x[i] - px) ** 2 + (z[i] - pz) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
    }
    return bi;
  }

  // Returns nearest point info on the centerline
  function query(px, pz) {
    const i = nearestIndex(px, pz);
    const dx = px - x[i], dz = pz - z[i];
    const along = dx * tx[i] + dz * tz[i];
    const lat = dx * rx[i] + dz * rz[i];
    const s = wrapS(i * ds + along);
    // interpolate curvature/runoff to s roughly
    const fi = (i + along / ds + N) % N;
    const i0 = Math.floor(fi) % N, i1 = (i0 + 1) % N, f = fi - Math.floor(fi);
    return {
      i, s, lat, along,
      k: layout.k[i0] * (1 - f) + layout.k[i1] * f,
      kerb: layout.kerb[i0] || layout.kerb[i1],
      runoff: layout.runoff[i0] * (1 - f) + layout.runoff[i1] * f,
      tx: tx[i], tz: tz[i], rx: rx[i], rz: rz[i],
    };
  }

  // World position at arc length s, lateral offset lat (+ right)
  function pointAt(s, lat = 0) {
    const fi = wrapS(s) / ds;
    const i0 = Math.floor(fi) % N, i1 = (i0 + 1) % N, f = fi - Math.floor(fi);
    const bx = x[i0] * (1 - f) + x[i1] * f;
    const bz = z[i0] * (1 - f) + z[i1] * f;
    const brx = rx[i0] * (1 - f) + rx[i1] * f;
    const brz = rz[i0] * (1 - f) + rz[i1] * f;
    return { x: bx + brx * lat, z: bz + brz * lat, tx: tx[i0], tz: tz[i0], k: layout.k[i0] };
  }
  return { query, pointAt, nearestIndex };
}
