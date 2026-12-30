// Procedural RB22-style 2026 F1 car — exterior + cockpit + animated parts.
// Model faces -Z (nose at negative z), ground at y = 0. Axles at z = -1.70 / +1.70.
import * as THREE from 'three';
import { CAR } from './physics.js';

export const CAR_DIMS = {
  frontAxleZ: -1.70, rearAxleZ: 1.70,
  frontTrack: 0.80, rearTrack: 0.78,
  wheelRadius: 0.36,
  frontTireW: 0.28, rearTireW: 0.375,
  eye: new THREE.Vector3(0, 0.852, 0.10),
  wheelPos: new THREE.Vector3(0, 0.665, -0.405),
};

const NAVY = 0x0c1d4a;
const RED = 0xcf0a2c;
const YELLOW = 0xffc21a;

function canvasTex(w, h, draw, { srgb = true, repeat = null } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function carbonTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#0c0e12'; g.fillRect(0, 0, w, h);
    const s = 16;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
      const odd = ((x / s) + (y / s)) % 2 === 0;
      const grd = g.createLinearGradient(x, y, x + s, y + s);
      if (odd) { grd.addColorStop(0, '#1a1e26'); grd.addColorStop(0.5, '#10131a'); grd.addColorStop(1, '#1c212b'); }
      else { grd.addColorStop(0, '#0f1217'); grd.addColorStop(0.5, '#191d25'); grd.addColorStop(1, '#0b0d11'); }
      g.fillStyle = grd; g.fillRect(x, y, s, s);
    }
  }, { repeat: [2, 2] });
}

function sidewallTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    const text = 'RB22   ·   SLICK   ·   RB22   ·   SLICK   ·   ';
    const R = 196;
    g.font = '700 40px system-ui, Arial, sans-serif';
    g.fillStyle = 'rgba(240,240,245,0.92)';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = (Math.PI * 2) / text.length;
    for (let i = 0; i < text.length; i++) {
      g.save();
      g.rotate(i * step);
      g.translate(0, -R);
      g.fillText(text[i], 0, 0);
      g.restore();
    }
    g.strokeStyle = 'rgba(207,10,44,0.9)'; g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, 160, 0, Math.PI * 2); g.stroke();
  });
}

function textDecalTexture(text, { color = '#ffffff', font = 'italic 900 150px Arial, sans-serif', w = 1024, h = 256 } = {}) {
  return canvasTex(w, h, (g) => {
    g.clearRect(0, 0, w, h);
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = color; g.fillText(text, w / 2, h / 2 + 6);
  });
}

function helmetTexture() {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#0c1d4a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#cf0a2c';
    g.beginPath(); g.moveTo(0, 40); g.bezierCurveTo(160, 10, 330, 150, w, 90); g.lineTo(w, 140); g.bezierCurveTo(340, 200, 150, 70, 0, 95); g.fill();
    g.fillStyle = '#ffc21a';
    g.beginPath(); g.moveTo(0, 180); g.lineTo(w, 205); g.lineTo(w, 225); g.lineTo(0, 200); g.fill();
    g.fillStyle = '#ffffff'; g.font = '900 54px Arial'; g.textAlign = 'center'; g.fillText('1', 256, 165);
  });
}

// ------------------------------------------------------------------ geometry helpers
function ringLoft(sections, material, { n = 30, caps = true } = {}) {
  const pos = [], idx = [];
  const m = sections.length;
  for (let s = 0; s < m; s++) {
    const sec = sections[s];
    const e = sec.e ?? 3.0, w = sec.w, h = sec.h, y = sec.y, z = sec.z, xo = sec.x ?? 0;
    const flat = sec.flat ?? 0.55, round = sec.round ?? 0.85;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const px = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / e) * w;
      let py = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / e) * h;
      if (py < 0) py *= flat;
      if (py > 0) py *= round;
      pos.push(xo + px, y + py, z);
    }
  }
  for (let s = 0; s < m - 1; s++) for (let i = 0; i < n; i++) {
    const a = s * n + i, b = s * n + (i + 1) % n, c = (s + 1) * n + i, d = (s + 1) * n + (i + 1) % n;
    idx.push(a, c, b, b, c, d);
  }
  if (caps) {
    for (const [s, flip] of [[0, true], [m - 1, false]]) {
      const sec = sections[s];
      const ci = pos.length / 3;
      pos.push(sec.x ?? 0, sec.y, sec.z);
      for (let i = 0; i < n; i++) {
        const a = s * n + i, b = s * n + (i + 1) % n;
        if (flip) idx.push(ci, a, b); else idx.push(ci, b, a);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

// Lofted wing / plate element along the X axis.
function wingSurface({ span, chord, zLE, yLE, sweep = 0, rise = 0, camber = 0.02, arch = 0, n = 22, m = 8, material, flip = 0 }) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = (u - 0.5) * span, q = Math.abs(x) / (span / 2);
    for (let j = 0; j <= m; j++) {
      const t = j / m;
      const z = zLE + chord * t + sweep * q * q;
      const y = yLE + rise * t + camber * Math.sin(t * Math.PI) + arch * q * q * (1 - 0.5 * t);
      pos.push(x, y, z);
      uv.push(u * 4, t);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = i * (m + 1) + j, b = (i + 1) * (m + 1) + j, c = a + 1, d = b + 1;
    if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, c, b, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = true;
  return mesh;
}

// Vertical plate whose outline is given in (z, y) world metres, extruded along X by thickness.
function plateZY(pointsZY, thickness, material) {
  const shape = new THREE.Shape();
  pointsZY.forEach(([z, y], i) => { if (i === 0) shape.moveTo(z, y); else shape.lineTo(z, y); });
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); // shape x -> world z, extrusion -> -x
  g.translate(thickness / 2, 0, 0);
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = true;
  return mesh;
}

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function strut(parent, a, b, r, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A), len = d.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  mesh.position.copy(A).add(B).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function tubeAlong(parent, pts, r, mat, seg = 56, radial = 12) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, radial, false), mat);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

// Flat ribbon in the XZ plane (top + bottom faces), half-width as fn(z)
function ribbonXZ(z0, z1, halfWidthAt, y, thickness, material, segs = 12) {
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= segs; i++) {
    const z = z0 + (z1 - z0) * (i / segs), hw = halfWidthAt(z);
    pos.push(-hw, y, z, hw, y, z);
    uv.push(0, i / segs, 1, i / segs);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d); // top
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

function mirrorTexture() {
  return canvasTex(128, 64, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, "#0b1526"); grd.addColorStop(0.45, "#31496e"); grd.addColorStop(0.52, "#8397b8"); grd.addColorStop(0.56, "#c8d4e6"); grd.addColorStop(0.62, "#5e708e"); grd.addColorStop(1, "#101b2e");
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(255,255,255,0.75)";
    for (let i = 0; i < 5; i++) g.fillRect(8 + i * 26, 8, 10, 3);
    g.fillStyle = "rgba(10,20,40,0.55)"; g.fillRect(0, 44, w, 3);
  });
}

// ------------------------------------------------------------------ wheels
function makeWheel(mats, { rear = false, side = 1 } = {}) {
  const R = CAR_DIMS.wheelRadius;
  const w = rear ? CAR_DIMS.rearTireW : CAR_DIMS.frontTireW;
  const hw = w / 2;
  const pivot = new THREE.Group();
  const flip = new THREE.Group();
  const spin = new THREE.Group();
  pivot.add(flip); flip.add(spin);
  if (side < 0) flip.rotation.y = Math.PI;

  const prof = [
    [0.238, -hw * 0.82], [0.292, -hw], [0.328, -hw * 0.98], [0.350, -hw * 0.82],
    [R, -hw * 0.58], [R, hw * 0.58], [0.350, hw * 0.82], [0.328, hw * 0.98], [0.292, hw], [0.238, hw * 0.82],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const tireGeo = new THREE.LatheGeometry(prof, 44);
  tireGeo.rotateZ(-Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mats.rubber);
  tire.castShadow = true; tire.receiveShadow = true;
  spin.add(tire);

  // sidewall lettering on both faces
  const ringGeo = new THREE.RingGeometry(0.255, 0.342, 48);
  const ringMat = new THREE.MeshBasicMaterial({ map: mats.sidewall, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [1, -1]) {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.y = s * Math.PI / 2;
    ring.position.x = s * (hw + 0.0018);
    if (s < 0) ring.scale.x = -1;
    spin.add(ring);
  }

  // rim / aero wheel cover (outer face at +X)
  const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.236, 0.246, w * 0.92, 36), mats.rimDark);
  cover.rotation.z = Math.PI / 2; cover.castShadow = true; spin.add(cover);

  const face = new THREE.Group(); face.position.x = hw * 0.92; spin.add(face);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.012, 40), mats.rim);
  disc.rotation.z = Math.PI / 2; disc.position.x = 0.006; face.add(disc);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.132, 0.022, 32), mats.rimDark);
  dish.rotation.z = Math.PI / 2; dish.position.x = 0.012; face.add(dish);
  const accent = new THREE.Mesh(new THREE.TorusGeometry(0.186, 0.007, 8, 48), mats.red);
  accent.rotation.y = Math.PI / 2; accent.position.x = 0.014; face.add(accent);
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.03, 6), mats.yellow);
  nut.rotation.z = Math.PI / 2; nut.position.x = 0.024; face.add(nut);
  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.009, 8, 36), mats.rim);
  hubRing.rotation.y = Math.PI / 2; hubRing.position.x = 0.018; face.add(hubRing);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.15, 0.018), mats.rim);
    blade.position.set(0.014, Math.cos(a) * 0.128, Math.sin(a) * 0.128);
    blade.rotation.x = a;
    face.add(blade);
  }

  // brake glow
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x2a2119, emissive: 0xff3c08, emissiveIntensity: 0, metalness: 0.6, roughness: 0.5 });
  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.034, 28), brakeMat);
  brake.rotation.z = Math.PI / 2; brake.position.x = -0.02; spin.add(brake);

  return { pivot, flip, spin, brakeMat, side, rear, w };
}

// ------------------------------------------------------------------ main builder
export function buildCar(matsIn = null) {
  const car = new THREE.Group();
  car.name = 'RB22';
  const carbonMap = carbonTexture();
  const sidewall = sidewallTexture();
  const mats = matsIn || {
    navy: new THREE.MeshPhysicalMaterial({ color: NAVY, metalness: 0.35, roughness: 0.40, clearcoat: 1.0, clearcoatRoughness: 0.14, envMapIntensity: 0.85 }),
    navyMatte: new THREE.MeshPhysicalMaterial({ color: NAVY, metalness: 0.2, roughness: 0.58, clearcoat: 0.4, clearcoatRoughness: 0.4, envMapIntensity: 0.7 }),
    red: new THREE.MeshPhysicalMaterial({ color: RED, metalness: 0.3, roughness: 0.34, clearcoat: 1.0, clearcoatRoughness: 0.12, envMapIntensity: 0.85 }),
    yellow: new THREE.MeshPhysicalMaterial({ color: YELLOW, metalness: 0.35, roughness: 0.32, clearcoat: 1.0, envMapIntensity: 0.85 }),
    carbon: new THREE.MeshPhysicalMaterial({ map: carbonMap, color: 0x8f96a3, metalness: 0.4, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 0.6, side: THREE.DoubleSide }),
    carbonDark: new THREE.MeshPhysicalMaterial({ color: 0x0b0d11, metalness: 0.3, roughness: 0.52, clearcoat: 0.45, clearcoatRoughness: 0.35, envMapIntensity: 0.5, side: THREE.DoubleSide }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0a0a0c, metalness: 0.0, roughness: 0.86 }),
    rim: new THREE.MeshPhysicalMaterial({ color: 0x262b34, metalness: 0.85, roughness: 0.28, clearcoat: 0.8 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x0a0c10, metalness: 0.6, roughness: 0.5 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.85, roughness: 0.35 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x040507, metalness: 0.2, roughness: 0.75, side: THREE.DoubleSide }),
    pad: new THREE.MeshStandardMaterial({ color: 0x0a1328, metalness: 0.05, roughness: 0.92 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xa8bdd6, metalness: 0.95, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.6 }),
    suit: new THREE.MeshStandardMaterial({ color: 0x0a1530, roughness: 0.88 }),
    glove: new THREE.MeshStandardMaterial({ color: 0x0c1630, roughness: 0.8 }),
    sidewall,
  };
  mats.navy.side = THREE.DoubleSide; mats.red.side = THREE.DoubleSide; mats.yellow.side = THREE.DoubleSide;
  mats.navyMatte.side = THREE.DoubleSide;

  const add = (mesh, parent = car) => { mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };

  // ------------------------------------------------ monocoque / nose / tail
  const bodySections = [
    { z: -2.92, w: 0.045, h: 0.040, y: 0.215, e: 2.2 },
    { z: -2.78, w: 0.075, h: 0.058, y: 0.235, e: 2.3 },
    { z: -2.50, w: 0.118, h: 0.078, y: 0.265, e: 2.5 },
    { z: -2.10, w: 0.165, h: 0.098, y: 0.305, e: 2.6 },
    { z: -1.65, w: 0.220, h: 0.124, y: 0.342, e: 2.8 },
    { z: -1.15, w: 0.285, h: 0.155, y: 0.380, e: 3.0 },
    { z: -0.72, w: 0.345, h: 0.185, y: 0.402, e: 3.4 },
    { z: -0.30, w: 0.380, h: 0.195, y: 0.400, e: 3.8 },
    { z: 0.20, w: 0.380, h: 0.195, y: 0.395, e: 3.8 },
    { z: 0.70, w: 0.330, h: 0.200, y: 0.385, e: 3.4 },
    { z: 1.20, w: 0.250, h: 0.185, y: 0.365, e: 3.1 },
    { z: 1.70, w: 0.170, h: 0.150, y: 0.345, e: 2.8 },
    { z: 2.15, w: 0.105, h: 0.100, y: 0.330, e: 2.6 },
    { z: 2.40, w: 0.055, h: 0.055, y: 0.325, e: 2.4 },
  ];
  add(ringLoft(bodySections, mats.navy, { n: 36, caps: true }));
  // red nose tip
  add(ringLoft([
    { z: -2.955, w: 0.028, h: 0.026, y: 0.208, e: 2.0 },
    { z: -2.90, w: 0.052, h: 0.045, y: 0.216, e: 2.2 },
    { z: -2.82, w: 0.082, h: 0.062, y: 0.236, e: 2.3 },
  ], mats.red, { n: 30, caps: true }));

  // engine cover + airbox: red roll-hoop/airbox, navy cover
  const coverAll = [
    { z: 0.20, w: 0.070, h: 0.095, y: 0.770, e: 2.6 },
    { z: 0.32, w: 0.130, h: 0.155, y: 0.755, e: 2.8 },
    { z: 0.56, w: 0.200, h: 0.200, y: 0.675, e: 3.0 },
    { z: 0.95, w: 0.235, h: 0.230, y: 0.575, e: 3.0 },
    { z: 1.40, w: 0.215, h: 0.185, y: 0.475, e: 2.9 },
    { z: 1.85, w: 0.150, h: 0.115, y: 0.405, e: 2.7 },
    { z: 2.22, w: 0.080, h: 0.065, y: 0.365, e: 2.5 },
  ];
  add(ringLoft(coverAll.slice(0, 3), mats.red, { n: 30, caps: true }));
  add(ringLoft(coverAll.slice(2), mats.navy, { n: 30, caps: true }));
  // airbox intake mouth
  {
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.064, 24), mats.dark);
    mouth.scale.set(1.0, 1.08, 1);
    mouth.position.set(0, 0.842, 0.196);
    mouth.rotation.y = Math.PI;
    car.add(mouth);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.009, 8, 28), mats.red);
    lip.position.set(0, 0.842, 0.197); car.add(lip);
  }
  // shark fin with red top edge
  {
    const fin = plateZY([
      [0.98, 0.845], [1.40, 0.705], [1.85, 0.560], [2.30, 0.455],
      [2.30, 0.385], [1.85, 0.470], [1.40, 0.590], [0.98, 0.730],
    ], 0.020, mats.navy);
    add(fin);
    const edge = plateZY([
      [1.00, 0.870], [1.40, 0.730], [1.85, 0.585], [2.30, 0.478],
      [2.30, 0.448], [1.85, 0.552], [1.40, 0.698], [1.00, 0.838],
    ], 0.024, mats.red);
    add(edge);
  }

  // sidepods
  const podSections = [
    { z: -0.24, w: 0.110, h: 0.100, y: 0.372, e: 3.4, flat: 0.80 },
    { z: 0.05, w: 0.185, h: 0.145, y: 0.352, e: 3.8, flat: 0.80 },
    { z: 0.45, w: 0.232, h: 0.160, y: 0.332, e: 4.0, flat: 0.80 },
    { z: 0.85, w: 0.220, h: 0.125, y: 0.303, e: 3.8, flat: 0.80 },
    { z: 1.25, w: 0.165, h: 0.082, y: 0.278, e: 3.4, flat: 0.82 },
    { z: 1.60, w: 0.092, h: 0.042, y: 0.254, e: 3.0, flat: 0.85 },
  ];
  for (const side of [1, -1]) {
    const xs = side * 0.478;
    const secs = podSections.map((s) => ({ ...s, x: xs }));
    add(ringLoft(secs, mats.navy, { n: 32, caps: true }));
    // inlet mouth
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.094, 22), mats.dark);
    mouth.scale.set(0.88, 1.06, 1);
    mouth.position.set(xs, 0.376, -0.246);
    mouth.rotation.y = Math.PI;
    car.add(mouth);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.012, 8, 26), mats.navy);
    lip.scale.set(0.88, 1.06, 1);
    lip.position.set(xs, 0.376, -0.247);
    car.add(lip);
    // sidepod decal
    const tex = textDecalTexture(side > 0 ? 'Red Bull' : 'RB22', { font: side > 0 ? 'italic 900 160px Arial' : 'italic 900 190px Arial' });
    const dm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.115), dm);
    decal.position.set(side * 0.708, 0.345, 0.56);
    decal.rotation.y = side * Math.PI / 2;
    car.add(decal);
    // small red trim line near pod exit
    const trim = add(new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.30), mats.red));
    trim.position.set(side * 0.69, 0.295, 0.80);
    trim.rotation.y = side * -0.06;
  }

  // floor, plank, diffuser
  {
    const carbonFloor = mats.carbonDark;
    const floor = ribbonXZ(-0.95, 1.86, (z) => 0.50 + 0.06 * Math.min(1, Math.max(0, (z + 0.4) / 1.0)) - 0.03 * Math.max(0, (z - 1.3) / 0.56), 0.050, 0.03, carbonFloor, 14);
    add(floor);
    // light-grey floor edge highlight
    for (const side of [1, -1]) {
      const edge = ribbonXZ(-0.9, 1.84, () => 0.012, 0.052, 0.01, mats.navyMatte, 8);
      edge.position.x = side * 0.555;
      add(edge);
    }
    // plank
    const plank = add(new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.016, 1.5), new THREE.MeshStandardMaterial({ color: 0x6b5a3a, roughness: 0.85 })));
    plank.position.set(0, 0.036, 0.25);
    // diffuser
    add(plateZY([[1.74, 0.06], [2.34, 0.27], [2.34, 0.04], [1.74, 0.04]], 0.94, mats.carbonDark));
    for (const sx of [-0.42, -0.22, 0, 0.22, 0.42]) {
      const st = plateZY([[1.76, 0.06], [2.34, 0.265], [2.34, 0.19], [2.02, 0.06]], 0.018, mats.carbonDark);
      st.position.x = sx;
      add(st);
    }
    // floor edge fences
    for (const side of [1, -1]) for (const zz of [-0.55, 0.25, 1.0]) {
      const fence = plateZY([[zz, 0.055], [zz + 0.42, 0.135], [zz + 0.42, 0.055]], 0.014, mats.carbonDark);
      fence.position.x = side * 0.575;
      add(fence);
    }
  }

  // ------------------------------------------------ front wing
  const frontWing = new THREE.Group();
  car.add(frontWing);
  {
    frontWing.add(add(wingSurface({ span: 1.86, chord: 0.29, zLE: -2.93, yLE: 0.080, sweep: 0.085, rise: 0.030, camber: 0.015, arch: 0.025, n: 26, m: 8, material: mats.navy })));
    frontWing.add(add(wingSurface({ span: 1.82, chord: 0.185, zLE: -2.70, yLE: 0.108, sweep: 0.095, rise: 0.050, camber: 0.014, arch: 0.035, n: 24, m: 6, material: mats.red })));
    frontWing.add(add(wingSurface({ span: 1.74, chord: 0.165, zLE: -2.575, yLE: 0.142, sweep: 0.10, rise: 0.055, camber: 0.012, arch: 0.032, n: 24, m: 6, material: mats.navy })));
    frontWing.add(add(wingSurface({ span: 1.62, chord: 0.145, zLE: -2.465, yLE: 0.178, sweep: 0.105, rise: 0.055, camber: 0.010, arch: 0.028, n: 22, m: 6, material: mats.navy })));
    for (const side of [1, -1]) {
      const ep = plateZY([[-2.975, 0.06], [-2.925, 0.145], [-2.745, 0.21], [-2.47, 0.255], [-2.38, 0.24], [-2.40, 0.075], [-2.63, 0.055]], 0.026, mats.red);
      ep.position.x = side * 0.94;
      frontWing.add(ep);
      const foot = add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.60), mats.carbonDark));
      foot.position.set(side * 0.91, 0.042, -2.66);
      frontWing.add(foot);
      strut(frontWing, [side * 0.095, 0.095, -2.75], [side * 0.058, 0.215, -2.79], 0.015, mats.carbonDark);
    }
  }

  // ------------------------------------------------ rear wing (active aero flap)
  const rearWing = new THREE.Group();
  car.add(rearWing);
  let drsFlap = null;
  {
    const halfW = 0.50;
    rearWing.add(add(wingSurface({ span: halfW * 2, chord: 0.25, zLE: 2.05, yLE: 0.790, sweep: 0.03, rise: 0.05, camber: 0.02, arch: 0, n: 18, m: 8, material: mats.navy })));
    // active upper flap hinged at its leading edge
    drsFlap = new THREE.Group();
    drsFlap.position.set(0, 0.862, 2.285);
    rearWing.add(drsFlap);
    drsFlap.add(add(wingSurface({ span: halfW * 2 - 0.02, chord: 0.17, zLE: 0, yLE: 0, sweep: 0.025, rise: 0.135, camber: 0.018, arch: 0, n: 18, m: 8, material: mats.navy })));
    // rear-facing "Red Bull" panel on the flap
    const rbTex = textDecalTexture('Red Bull', { font: 'italic 900 172px Arial', w: 1024, h: 256 });
    const rbMat = new THREE.MeshBasicMaterial({ map: rbTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    const rbDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.70, 0.175), rbMat);
    rbDecal.position.set(0, 0.068, 0.173);
    rbDecal.rotation.x = -0.15;
    drsFlap.add(rbDecal);
    // endplates
    for (const side of [1, -1]) {
      const ep = plateZY([[2.00, 0.60], [1.99, 0.80], [2.05, 0.965], [2.18, 1.045], [2.46, 1.045], [2.53, 1.005], [2.53, 0.90], [2.38, 0.84], [2.34, 0.62]], 0.028, mats.navy);
      ep.position.x = side * (halfW + 0.014);
      rearWing.add(ep);
      const tex = textDecalTexture('RB22', { font: 'italic 900 170px Arial', w: 512, h: 256 });
      const dm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.118), dm);
      decal.position.set(side * (halfW + 0.014 + 0.016), 0.885, 2.26);
      decal.rotation.y = side * Math.PI / 2;
      rearWing.add(decal);
      const strip = add(new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.030, 0.35), mats.red));
      strip.position.set(side * (halfW + 0.014), 1.04, 2.335);
      rearWing.add(strip);
    }
    // swan-neck pylons
    for (const side of [1, -1]) {
      const pyl = plateZY([[1.86, 0.46], [1.99, 0.775], [2.15, 0.795], [2.28, 0.795], [2.23, 0.73], [2.07, 0.52], [1.98, 0.44]], 0.026, mats.carbonDark);
      pyl.position.x = side * 0.085;
      rearWing.add(pyl);
    }
    // rain light
    const rainMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1010, emissiveIntensity: 1.6 });
    const rain = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, 0.02), rainMat);
    rain.position.set(0, 0.455, 2.44); car.add(rain);
    rearWing.userData.rainMat = rainMat;
  }
  // exhaust
  {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.16, 20, 1, true), mats.metal);
    ex.rotation.x = Math.PI / 2; ex.position.set(0, 0.385, 2.40); car.add(ex);
    const exIn = new THREE.Mesh(new THREE.CircleGeometry(0.043, 20), mats.dark);
    exIn.position.set(0, 0.385, 2.33); exIn.rotation.y = Math.PI; car.add(exIn);
  }

  // ------------------------------------------------ halo
  {
    const pts = [
      [-0.250, 0.60, 0.30], [-0.310, 0.692, 0.19], [-0.325, 0.775, -0.04], [-0.290, 0.830, -0.29],
      [-0.165, 0.850, -0.43], [0.0, 0.857, -0.478], [0.165, 0.850, -0.43],
      [0.290, 0.830, -0.29], [0.325, 0.775, -0.04], [0.310, 0.692, 0.19], [0.250, 0.60, 0.30],
    ];
    tubeAlong(car, pts, 0.027, mats.navy, 72, 12);
    const pylon = plateZY([[-0.575, 0.555], [-0.535, 0.56], [-0.445, 0.826], [-0.483, 0.845]], 0.05, mats.navy);
    add(pylon);
    for (const side of [1, -1]) {
      const foot = add(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.22), mats.navy));
      foot.position.set(side * 0.265, 0.605, 0.25);
    }
  }

  // ------------------------------------------------ cockpit interior
  {
    // dark opening / floor around the driver
    const tub = add(new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.66), mats.dark));
    tub.rotation.x = -Math.PI / 2; tub.position.set(0, 0.596, -0.12);
    tub.receiveShadow = true;
    // padded side bolsters
    for (const side of [1, -1]) {
      const pad = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.060, 0.36, 6, 14), mats.pad));
      pad.rotation.x = Math.PI / 2;
      pad.scale.set(0.80, 1, 1.05);
      pad.position.set(side * 0.198, 0.628, 0.02);
    }
    // headrest behind the helmet
    const headrest = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.24, 6, 16), mats.pad));
    headrest.rotation.z = Math.PI / 2; headrest.scale.set(1, 1, 0.72);
    headrest.position.set(0, 0.745, 0.252);
    // dash cowl ahead of the wheel
    const cowl = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.46, 5, 16), mats.pad));
    cowl.rotation.z = Math.PI / 2; cowl.scale.set(1, 1, 0.85);
    cowl.position.set(0, 0.598, -0.59);
    // inner cockpit walls (dash face)
    const dash = add(ringLoft([
      { z: -0.735, w: 0.255, h: 0.045, y: 0.565, e: 3.4 },
      { z: -0.64, w: 0.250, h: 0.060, y: 0.575, e: 3.4 },
      { z: -0.56, w: 0.235, h: 0.048, y: 0.585, e: 3.2 },
    ], mats.navy, { n: 24, caps: true }));
  }

  // mirrors
  const mirrorMat = new THREE.MeshBasicMaterial({ map: mirrorTexture() });
  for (const side of [1, -1]) {
    const g = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.066, 0.032), mats.navy);
    housing.castShadow = true; g.add(housing);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.108, 0.048), mirrorMat);
    glass.position.set(0, 0, 0.0175); g.add(glass);
    g.position.set(side * 0.475, 0.685, -0.495);
    g.rotation.y = side * -0.24;
    car.add(g);
    strut(car, [side * 0.35, 0.625, -0.48], [side * 0.435, 0.678, -0.492], 0.012, mats.navy);
  }

  // ------------------------------------------------ wheels + suspension
  const wheels = {
    FL: makeWheel(mats, { rear: false, side: -1 }), FR: makeWheel(mats, { rear: false, side: 1 }),
    RL: makeWheel(mats, { rear: true, side: -1 }), RR: makeWheel(mats, { rear: true, side: 1 }),
  };
  wheels.FL.pivot.position.set(-CAR_DIMS.frontTrack, 0.36, CAR_DIMS.frontAxleZ);
  wheels.FR.pivot.position.set(CAR_DIMS.frontTrack, 0.36, CAR_DIMS.frontAxleZ);
  wheels.RL.pivot.position.set(-CAR_DIMS.rearTrack, 0.36, CAR_DIMS.rearAxleZ);
  wheels.RR.pivot.position.set(CAR_DIMS.rearTrack, 0.36, CAR_DIMS.rearAxleZ);
  for (const w of Object.values(wheels)) car.add(w.pivot);

  for (const side of [1, -1]) {
    const fz = CAR_DIMS.frontAxleZ, fh = side * 0.715;
    strut(car, [side * 0.185, 0.455, fz - 0.19], [fh, 0.495, fz], 0.013, mats.carbonDark);
    strut(car, [side * 0.205, 0.445, fz + 0.19], [fh, 0.490, fz + 0.02], 0.013, mats.carbonDark);
    strut(car, [side * 0.165, 0.225, fz - 0.16], [fh, 0.275, fz], 0.013, mats.carbonDark);
    strut(car, [side * 0.185, 0.215, fz + 0.18], [fh, 0.270, fz + 0.02], 0.013, mats.carbonDark);
    strut(car, [fh, 0.262, fz + 0.04], [side * 0.175, 0.43, fz - 0.02], 0.011, mats.carbonDark);
    strut(car, [side * 0.235, 0.35, fz - 0.22], [fh, 0.352, fz], 0.009, mats.metal);
    const rz = CAR_DIMS.rearAxleZ, rh = side * 0.675;
    strut(car, [side * 0.150, 0.435, rz - 0.17], [rh, 0.470, rz - 0.02], 0.014, mats.carbonDark);
    strut(car, [side * 0.165, 0.425, rz + 0.19], [rh, 0.465, rz + 0.02], 0.014, mats.carbonDark);
    strut(car, [side * 0.120, 0.230, rz - 0.16], [rh, 0.270, rz - 0.02], 0.014, mats.carbonDark);
    strut(car, [side * 0.140, 0.220, rz + 0.20], [rh, 0.265, rz + 0.03], 0.014, mats.carbonDark);
    strut(car, [rh, 0.258, rz + 0.04], [side * 0.130, 0.425, rz + 0.02], 0.012, mats.carbonDark);
    strut(car, [side * 0.140, 0.345, rz - 0.22], [rh, 0.345, rz - 0.02], 0.018, mats.metal);
    strut(car, [side * 0.120, 0.360, rz], [rh, 0.360, rz], 0.026, mats.metal);
    const duct = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 0.10), mats.carbonDark));
    duct.position.set(side * 0.645, 0.28, fz - 0.02);
  }

  // ------------------------------------------------ driver (helmet + shoulders)
  const driver = new THREE.Group();
  car.add(driver);
  const helmetMat = new THREE.MeshPhysicalMaterial({ map: helmetTexture(), metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.9 });
  const helmet = new THREE.Group();
  {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.125, 28, 22), helmetMat);
    shell.scale.set(0.95, 1.02, 1.10);
    shell.castShadow = true;
    helmet.add(shell);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.127, 24, 10, Math.PI * 0.66, Math.PI * 0.68, Math.PI * 0.29, Math.PI * 0.25), new THREE.MeshPhysicalMaterial({ color: 0x05070c, metalness: 0.9, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.5 }));
    helmet.add(visor);
    const strip = new THREE.Mesh(new THREE.SphereGeometry(0.128, 24, 4, Math.PI * 0.64, Math.PI * 0.72, Math.PI * 0.285, Math.PI * 0.045), new THREE.MeshBasicMaterial({ color: 0xdfe6f2 }));
    helmet.add(strip);
    helmet.position.set(0, 0.772, 0.065);
  }
  driver.add(helmet);
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.25, 4, 12), mats.suit);
  shoulders.rotation.z = Math.PI / 2; shoulders.position.set(0, 0.668, 0.20); driver.add(shoulders);

  // ------------------------------------------------ steering wheel + arms
  const wheelPivot = new THREE.Group();
  wheelPivot.position.copy(CAR_DIMS.wheelPos);
  wheelPivot.rotation.x = -0.32;
  car.add(wheelPivot);
  const steeringWheel = new THREE.Group();
  wheelPivot.add(steeringWheel);

  const dispCv = document.createElement('canvas'); dispCv.width = 384; dispCv.height = 160;
  const dispCtx = dispCv.getContext('2d');
  const dispTex = new THREE.CanvasTexture(dispCv); dispTex.colorSpace = THREE.SRGBColorSpace;
  const ledCv = document.createElement('canvas'); ledCv.width = 384; ledCv.height = 40;
  const ledCtx = ledCv.getContext('2d');
  const ledTex = new THREE.CanvasTexture(ledCv); ledTex.colorSpace = THREE.SRGBColorSpace;
  {
    const W = steeringWheel;
    const bodyShape = roundedRectShape(0.305, 0.116, 0.028);
    const bodyG = new THREE.ExtrudeGeometry(bodyShape, { depth: 0.018, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 8 });
    bodyG.translate(0, 0, -0.010);
    const bodyMesh = new THREE.Mesh(bodyG, mats.carbonDark); bodyMesh.castShadow = true;
    W.add(bodyMesh);
    for (const side of [1, -1]) {
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.072, 6, 12), mats.rubber);
      grip.position.set(side * 0.157, -0.004, 0.004);
      grip.rotation.z = side * 0.10;
      W.add(grip);
    }
    // raised instrument pod on the wheel face
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.216, 0.112, 0.008), mats.carbonDark);
    bezel.position.set(0, 0.006, 0.015);
    W.add(bezel);
    const ledPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.198, 0.0215), new THREE.MeshBasicMaterial({ map: ledTex }));
    ledPlane.position.set(0, 0.042, 0.0196);
    W.add(ledPlane);
    const dispPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.188, 0.078), new THREE.MeshBasicMaterial({ map: dispTex }));
    dispPlane.position.set(0, -0.007, 0.0196);
    W.add(dispPlane);
    const btnCols = [0xe8b400, 0xd01818, 0x1f6fd1, 0xe8e8e8, 0x1b1d22, 0xd01818, 0xe8b400];
    const btnPos = [[-0.110, 0.026], [-0.110, -0.026], [-0.128, 0.0], [0.110, 0.026], [0.110, -0.026], [0.128, 0.0], [0.0, -0.046]];
    btnPos.forEach(([bx, by], i) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.010, 12), new THREE.MeshStandardMaterial({ color: btnCols[i], roughness: 0.5, metalness: 0.2 }));
      b.rotation.x = Math.PI / 2; b.position.set(bx, by, 0.0195);
      W.add(b);
    });
    for (const side of [1, -1]) {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.016, 12), mats.metal);
      k.rotation.x = Math.PI / 2; k.position.set(side * 0.052, 0.050, 0.0205);
      W.add(k);
    }
    // steering column
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.22, 12), mats.carbonDark);
    col.rotation.x = Math.PI / 2; col.position.set(0, 0.0, -0.125);
    W.add(col);
  }

  const armSleeves = [];
  for (const side of [1, -1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.045, 1, 12, 1), mats.suit);
    sleeve.castShadow = true;
    car.add(sleeve);
    armSleeves.push({ side, mesh: sleeve });
    const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.030, 0.045, 5, 12), mats.glove);
    glove.castShadow = true;
    steeringWheel.add(glove);
    glove.position.set(side * 0.150, -0.004, 0.024);
    glove.rotation.z = Math.PI / 2;
    glove.rotation.y = side * 0.22;
  }

  const parts = { wheels, drsFlap, helmet, driver, steeringWheel, wheelPivot, rainMat: rearWing.userData.rainMat, dispCtx, dispTex, ledCtx, ledTex, mats };

  const tmpV = new THREE.Vector3(), tmpA = new THREE.Vector3();
  let lastDisp = '';
  function update(state, dt = 0.016, opts = {}) {
    const steerNorm = state.steer || 0;
    const visSteer = state.steerAngle || 0;
    for (const k of ['FL', 'FR']) wheels[k].pivot.rotation.y = visSteer;
    const spinDelta = ((state.u || 0) * dt) / CAR_DIMS.wheelRadius;
    for (const k of ['FL', 'FR', 'RL', 'RR']) {
      const w = wheels[k];
      w.spin.rotation.x += spinDelta * (w.side < 0 ? -1 : 1);
    }
    if (drsFlap) drsFlap.rotation.x = -(state.aero || 0) * 0.62;
    const heat = THREE.MathUtils.clamp((state.brake || 0) * Math.min(1, (state.speed || 0) / 18), 0, 1);
    for (const w of Object.values(wheels)) w.brakeMat.emissiveIntensity += (heat * 3.2 - w.brakeMat.emissiveIntensity) * Math.min(1, dt * 5);
    steeringWheel.rotation.z = steerNorm * 2.05;
    // arms follow the grips
    car.updateMatrixWorld(true);
    for (const { side, mesh } of armSleeves) {
      tmpA.set(side * 0.20, 0.615, 0.34);
      tmpV.set(side * 0.150, -0.004, 0.020).applyMatrix4(steeringWheel.matrixWorld);
      car.worldToLocal(tmpV);
      const d = tmpV.clone().sub(tmpA);
      mesh.position.copy(tmpA).add(tmpV).multiplyScalar(0.5);
      mesh.scale.set(1, d.length(), 1);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
    driver.visible = opts.driver !== false;
    const gearTxt = state.reversing ? 'R' : String(state.gear ?? 1);
    const speedTxt = String(Math.round(Math.abs(state.speed || 0) * 3.6));
    const rpm = state.rpm || 0;
    const key = gearTxt + '|' + speedTxt + '|' + Math.round(rpm / 120) + '|' + (state.aeroOpen ? 1 : 0) + '|' + (state.manual ? 1 : 0);
    if (key !== lastDisp || opts.forceDisplay) {
      lastDisp = key;
      drawDisplay(dispCtx, { gearTxt, speedTxt, rpm, aero: state.aeroOpen, throttle: state.throttle || 0, brake: state.brake || 0, manual: state.manual });
      dispTex.needsUpdate = true;
      drawLeds(ledCtx, rpm, state.shiftFlash || 0);
      ledTex.needsUpdate = true;
    }
  }
  return { group: car, parts, update, mats };
}

function drawDisplay(g, { gearTxt, speedTxt, rpm, aero, throttle = 0, brake = 0, manual = false }) {
  const w = g.canvas.width, h = g.canvas.height;
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0e1219'); bg.addColorStop(1, '#05070b');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#1d2533'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  const rpmFrac = Math.min(1, Math.max(0, (rpm - 4000) / (15200 - 4000)));
  const segs = 22;
  for (let i = 0; i < segs; i++) {
    const on = i / segs < rpmFrac;
    let col = '#1c2430';
    if (on) col = i < 9 ? '#27e06a' : i < 16 ? '#f2c21a' : i < 19 ? '#ff5a1f' : '#4aa8ff';
    g.fillStyle = col;
    g.fillRect(16 + i * 16.0, 13, 12, 11);
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.font = '900 94px Arial, sans-serif';
  g.fillText(gearTxt, 76, 90);
  g.fillStyle = '#7f8da3'; g.font = '700 19px Arial'; g.fillText('GEAR', 76, 141);
  g.fillStyle = '#ffffff'; g.font = '900 70px Arial, sans-serif';
  g.fillText(speedTxt, 238, 84);
  g.fillStyle = '#7f8da3'; g.font = '700 20px Arial'; g.fillText('KM/H', 238, 130);
  if (aero) { g.fillStyle = '#18b35a'; g.fillRect(306, 132, 62, 22); g.fillStyle = '#04150b'; g.font = '800 16px Arial'; g.fillText('AERO', 337, 144); }
  if (manual) { g.fillStyle = '#3a4a66'; g.fillRect(306, 132, 62, 22); g.fillStyle = '#dbe6ff'; g.font = '800 15px Arial'; g.fillText('MANUAL', 337, 144); }
  g.fillStyle = '#152033'; g.fillRect(300, 80, 26, 7); g.fillRect(332, 80, 26, 7);
  g.fillStyle = '#27e06a'; g.fillRect(300, 80, 26 * throttle, 7);
  g.fillStyle = '#ff3b30'; g.fillRect(332, 80, 26 * brake, 7);
}

function drawLeds(g, rpm, flash) {
  const w = g.canvas.width, h = g.canvas.height;
  g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h);
  const frac = (rpm - 8500) / (14400 - 8500);
  const n = 12, lit = Math.floor(Math.max(0, Math.min(1, frac)) * n);
  const blink = flash > 0.05 ? (Math.floor(flash * 12) % 2 === 0) : true;
  for (let i = 0; i < n; i++) {
    const on = i < lit && blink;
    let col = '#0f141c';
    if (on) col = i < 5 ? '#26e05f' : i < 9 ? '#ff2d2d' : '#38a8ff';
    g.fillStyle = col;
    const bw = w / n - 6;
    g.fillRect(3 + i * (w / n), 6, bw, h - 12);
  }
}

export { sidewallTexture, carbonTexture, textDecalTexture };
