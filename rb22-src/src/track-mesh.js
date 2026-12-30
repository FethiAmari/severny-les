// Track geometry: asphalt ribbon, edge lines, kerbs, barriers, start line + gantry.
import * as THREE from 'three';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function canvasTex(w, h, draw, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// deterministic rng for textures / placement
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function asphaltTexture() {
  return canvasTex(512, 1024, (g, w, h) => {
    const rnd = mulberry32(1337);
    g.fillStyle = '#252a32'; g.fillRect(0, 0, w, h);
    // subtle bands across the width (racing line darker)
    const line = g.createLinearGradient(0, 0, w, 0);
    line.addColorStop(0.0, 'rgba(10,12,16,0.25)');
    line.addColorStop(0.18, 'rgba(12,14,18,0.08)');
    line.addColorStop(0.36, 'rgba(8,10,13,0.42)');
    line.addColorStop(0.5, 'rgba(6,8,10,0.5)');
    line.addColorStop(0.64, 'rgba(8,10,13,0.40)');
    line.addColorStop(0.84, 'rgba(12,14,18,0.10)');
    line.addColorStop(1.0, 'rgba(10,12,16,0.25)');
    g.fillStyle = line; g.fillRect(0, 0, w, h);
    // aggregate speckle
    for (let i = 0; i < 26000; i++) {
      const x = rnd() * w, y = rnd() * h, s = 0.6 + rnd() * 1.6;
      const v = 30 + rnd() * 60;
      g.fillStyle = `rgba(${v},${v + 4},${v + 10},${0.25 + rnd() * 0.35})`;
      g.fillRect(x, y, s, s);
    }
    // snow dusting near both edges (seamless in y: use periodic blobs)
    for (let i = 0; i < 260; i++) {
      const edge = rnd() < 0.5 ? 0 : 1;
      const x = edge === 0 ? rnd() * 70 : w - rnd() * 70;
      const y = rnd() * h, r = 8 + rnd() * 34;
      for (const dy of [-h, 0, h]) {
        const grd = g.createRadialGradient(x, y + dy, 0, x, y + dy, r);
        const a = 0.10 + rnd() * 0.22 * (1 - Math.abs(x - (edge === 0 ? 0 : w)) / 80);
        grd.addColorStop(0, `rgba(226,236,248,${a})`);
        grd.addColorStop(0.6, `rgba(200,215,235,${a * 0.5})`);
        grd.addColorStop(1, 'rgba(200,215,235,0)');
        g.fillStyle = grd;
        g.beginPath(); g.ellipse(x, y + dy, r, r * 1.6, 0, 0, Math.PI * 2); g.fill();
      }
    }
    // faint salt streaks along the driving line
    g.strokeStyle = 'rgba(210,224,240,0.05)'; g.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const x = 120 + rnd() * 270;
      g.beginPath(); g.moveTo(x, 0);
      g.bezierCurveTo(x + 18, h * 0.3, x - 18, h * 0.7, x + 6, h);
      g.stroke();
    }
    // cracks
    g.strokeStyle = 'rgba(5,6,8,0.35)'; g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      let x = rnd() * w, y = rnd() * h;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 50; y += rnd() * 40; g.lineTo(x, y); }
      g.stroke();
    }
  }, { repeat: [1, 1], aniso: 12 });
}

function barrierTexture() {
  return canvasTex(2048, 128, (g, w, h) => {
    g.fillStyle = '#e9edf3'; g.fillRect(0, 0, w, h);
    // red caps top/bottom
    g.fillStyle = '#c9122e'; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 14, w, 14);
    g.fillStyle = '#0c1d4a'; g.fillRect(0, 16, w, 8);
    // diagonal red chevrons (every 128 px)
    g.fillStyle = 'rgba(207,18,46,0.9)';
    for (let x = -80; x < w + 80; x += 128) {
      g.beginPath();
      g.moveTo(x, h - 14); g.lineTo(x + 40, h - 14); g.lineTo(x + 96, 24); g.lineTo(x + 56, 24); g.closePath(); g.fill();
    }
    // text panels: 4 slots of 512 px
    g.font = '900 40px Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
    const labels = ['NORTHERN FOREST RING', 'RB22', 'WINTER NIGHT SERIES', 'RB22'];
    labels.forEach((t, i) => {
      const cx = 256 + i * 512, cy = h * 0.55;
      const tw = g.measureText(t).width;
      g.fillStyle = 'rgba(8,16,36,0.94)';
      g.fillRect(cx - tw / 2 - 18, cy - 27, tw + 36, 46);
      g.fillStyle = i === 1 || i === 3 ? '#ffc21a' : '#f2f6fb';
      g.fillText(t, cx, cy - 3);
    });
    // grime along bottom
    const gr = g.createLinearGradient(0, h - 46, 0, h);
    gr.addColorStop(0, 'rgba(20,26,36,0)'); gr.addColorStop(1, 'rgba(20,26,36,0.45)');
    g.fillStyle = gr; g.fillRect(0, h - 46, w, 46);
  }, { repeat: [1, 1], aniso: 8 });
}

function kerbTexture() {
  return canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#e8ecf2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#cc122c'; g.fillRect(0, 0, w, h / 2);
    // rubber marks
    const rnd = mulberry32(9);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(10,10,14,${0.05 + rnd() * 0.12})`;
      g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 16, 2 + rnd() * 8);
    }
  }, { repeat: [1, 1], aniso: 4 });
}

function checkerTexture() {
  return canvasTex(256, 64, (g, w, h) => {
    const nx = 16, ny = 4, cw = w / nx, ch = h / ny;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#f4f7fb' : '#0a0c10';
      g.fillRect(x * cw, y * ch, cw, ch);
    }
  });
}

function gantrySignTexture() {
  return canvasTex(1024, 160, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0e2256'); bg.addColorStop(1, '#071230');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#cf122e'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
    g.font = 'italic 900 78px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; g.fillText('NORTHERN FOREST RING', w / 2, h / 2 + 4);
    g.font = '700 24px Arial'; g.fillStyle = '#ffc21a';
    g.fillText('RB22  ·  WINTER NIGHT SERIES', w / 2, h - 30);
  }, { aniso: 8 });
}

function billboardTexture(lines, { bg = '#0c1d4a', accent = '#cf0a2c', w = 512, h = 128 } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = accent; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#f4f7fb'; g.font = 'italic 900 62px Arial, sans-serif';
    g.fillText(lines[0], w / 2, lines[1] ? h * 0.40 : h / 2);
    if (lines[1]) { g.fillStyle = '#ffc21a'; g.font = '700 26px Arial'; g.fillText(lines[1], w / 2, h * 0.76); }
  });
}

// ribbon: two lateral boundaries per sample, constant y values (flat strip)
function flatRibbon(layout, latA, latB, y, { vScale = 1, uSpan = [0, 1], yB = null, step = 1 } = {}) {
  const { N, ds, x, z, rx, rz } = layout;
  const pos = [], uv = [], idx = [];
  const count = Math.ceil(N / step);
  for (let k = 0; k <= count; k++) {
    const i = (k * step) % N;
    const la = typeof latA === 'function' ? latA(i) : latA;
    const lb = typeof latB === 'function' ? latB(i) : latB;
    pos.push(x[i] + rx[i] * la, y, z[i] + rz[i] * la);
    pos.push(x[i] + rx[i] * lb, yB ?? y, z[i] + rz[i] * lb);
    const v = (k * step * ds) / vScale;
    uv.push(uSpan[0], v, uSpan[1], v);
  }
  for (let k = 0; k < count; k++) {
    const a = k * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function barrierLat(layout, i, side) {
  return side * (layout.halfWidth + layout.kerbWidth + layout.runoff[i] + 0.9);
}

export function buildTrack(layout) {
  const group = new THREE.Group();
  group.name = 'track';
  const { N, ds, x, z, rx, rz, tx, tz, halfWidth: hw, kerbWidth: kw, L } = layout;

  // ---------------------------------------------------------------- road
  const asphalt = asphaltTexture();
  const roadMat = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.72, metalness: 0.08, color: 0xbfc6d2 });
  const road = new THREE.Mesh(flatRibbon(layout, -hw, hw, 0.02, { vScale: 14 }), roadMat);
  road.receiveShadow = true;
  road.name = 'road';
  group.add(road);

  // snow shoulder merging road into the terrain (slightly raised white strip)
  const shoulderMat = new THREE.MeshStandardMaterial({ color: 0xbccde2, roughness: 0.92, metalness: 0.0 });
  for (const side of [1, -1]) {
    const inner = side * (hw + 0.02);
    const outer = (i) => barrierLat(layout, i, side) + 0.6;
    const g = flatRibbon(layout, inner, outer, 0.012, { vScale: 10 });
    const m = new THREE.Mesh(g, shoulderMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // ---------------------------------------------------------------- edge lines
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xeef2f8, roughness: 0.55, metalness: 0.0, emissive: 0x8894a8, emissiveIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const side of [1, -1]) {
    const a = side * (hw - 0.20), b = side * (hw - 0.08);
    const m = new THREE.Mesh(flatRibbon(layout, Math.min(a, b), Math.max(a, b), 0.032), lineMat);
    group.add(m);
  }

  // ---------------------------------------------------------------- kerbs
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTexture(), roughness: 0.6, metalness: 0.0, emissive: 0x353a44, emissiveIntensity: 0.25, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const side of [1, -1]) {
    const pos = [], uv = [], idx = [];
    let vcount = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      if (!(layout.kerb[i] && layout.kerb[j])) continue;
      const h = 0.035, h2 = 0.085;
      const la = side * hw, lb = side * (hw + kw);
      const quad = [
        [x[i] + rx[i] * la, 0.03, z[i] + rz[i] * la, 0, 0],
        [x[i] + rx[i] * lb, h2, z[i] + rz[i] * lb, 1, 0],
        [x[j] + rx[j] * la, 0.03, z[j] + rz[j] * la, 0, 1],
        [x[j] + rx[j] * lb, h2, z[j] + rz[j] * lb, 1, 1],
      ];
      const kv = (i * ds) / 2.4;
      for (const [px, py, pz, u, v] of quad) { pos.push(px, py, pz); uv.push(u, v + kv); }
      idx.push(vcount, vcount + 1, vcount + 2, vcount + 1, vcount + 3, vcount + 2);
      vcount += 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, kerbMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // ---------------------------------------------------------------- barriers
  const barTex = barrierTexture();
  const barMat = new THREE.MeshStandardMaterial({ map: barTex, roughness: 0.68, metalness: 0.05, emissive: 0xffffff, emissiveMap: barTex, emissiveIntensity: 0.16, side: THREE.DoubleSide });
  for (const side of [1, -1]) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const k = i % N;
      const lat = barrierLat(layout, k, side);
      const bx = x[k] + rx[k] * lat, bz = z[k] + rz[k] * lat;
      pos.push(bx, -0.1, bz, bx, 1.10, bz);
      const v = (i * ds) / 24.0;
      uv.push(v, 0, v, 1);
    }
    for (let i = 0; i < N; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, barMat);
    m.receiveShadow = true;
    group.add(m);
    // snow cap on barrier top
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd2dfee, roughness: 0.9 });
    const cap = new THREE.Mesh(flatRibbon(layout, (i) => barrierLat(layout, i, side) - 0.05, (i) => barrierLat(layout, i, side) + 0.05, 1.125, { vScale: 6 }), capMat);
    group.add(cap);
    // snow bank at barrier base (inner wedge)
    const bankMat = new THREE.MeshStandardMaterial({ color: 0xb6c8de, roughness: 0.95 });
    const bank = new THREE.Mesh(flatRibbon(layout, (i) => barrierLat(layout, i, side) - side * 1.5, (i) => barrierLat(layout, i, side) + side * 0.06, 0.03, { vScale: 8, yB: 0.55 }), bankMat);
    bank.receiveShadow = true;
    group.add(bank);
  }

  // ---------------------------------------------------------------- start/finish line + grid slots
  {
    const checker = checkerTexture();
    const pos = [], uv = [], idx = [];
    const s0 = L - 0.9, s1 = 0.9;
    // build quads by sampling across s range
    const steps = 2;
    for (let k = 0; k < steps; k++) {
      const sa = s0 + ((s1 - s0) * k) / steps, sb = s0 + ((s1 - s0) * (k + 1)) / steps;
      const P = (s, lat) => {
        const p = samplePoint(layout, s, lat);
        return [p.x, 0.034, p.z];
      };
      const p0 = P(sa, -hw), p1 = P(sa, hw), p2 = P(sb, -hw), p3 = P(sb, hw);
      const base = pos.length / 3;
      pos.push(...p0, ...p1, ...p2, ...p3);
      uv.push(0, k / steps * 0.25, 1, k / steps * 0.25, 0, (k + 1) / steps * 0.25, 1, (k + 1) / steps * 0.25);
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: checker, roughness: 0.55, emissive: 0xffffff, emissiveMap: checker, emissiveIntensity: 0.22 });
    const line = new THREE.Mesh(g, mat);
    group.add(line);

    // grid slot markings (white brackets)
    const slotMat = new THREE.MeshBasicMaterial({ color: 0xdfe6f2, transparent: true, opacity: 0.75 });
    for (let k = 0; k < 8; k++) {
      const s = L - 11 - k * 8.5;
      const lat = (k % 2 === 0 ? 1 : -1) * 2.1;
      const p = samplePoint(layout, s, lat);
      const grp = new THREE.Group();
      grp.position.set(p.x, 0.033, p.z);
      grp.rotation.y = Math.atan2(-p.tx, -p.tz);
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.14), slotMat);
      bar.rotation.x = -Math.PI / 2; bar.position.z = -2.65; grp.add(bar);
      for (const sx of [-1, 1]) {
        const side = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.9), slotMat);
        side.rotation.x = -Math.PI / 2; side.position.set(sx * 1.24, 0, -2.2); grp.add(side);
      }
      group.add(grp);
    }
  }

  // ---------------------------------------------------------------- start gantry
  const gantry = new THREE.Group();
  gantry.name = 'gantry';
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x1a2233, metalness: 0.7, roughness: 0.4 });
  {
    const p0 = samplePoint(layout, 0, 0);
    gantry.position.set(p0.x, 0, p0.z);
    gantry.rotation.y = Math.atan2(-p0.tx, -p0.tz);
    const hwGate = hw + 2.4, H = 7.4;
    for (const side of [1, -1]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.55, H, 0.55), gantryMat);
      tower.position.set(side * hwGate, H / 2, 0); tower.castShadow = true; gantry.add(tower);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.9), new THREE.MeshStandardMaterial({ color: 0xcf122e, roughness: 0.6 }));
      foot.position.set(side * hwGate, 0.25, 0); gantry.add(foot);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(hwGate * 2 + 0.55, 0.55, 0.7), gantryMat);
    beam.position.set(0, H, 0); beam.castShadow = true; gantry.add(beam);
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(hwGate * 2 + 0.55, 0.22, 0.5), gantryMat);
    beam2.position.set(0, H + 0.55, 0); gantry.add(beam2);
    for (let k = -5; k <= 5; k++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.5, 0.1), gantryMat);
      d.position.set(k * 1.35, H + 0.28, 0); d.rotation.z = 0.6; gantry.add(d);
    }
    // sign boards on both faces (readable from the grid at -Z side and from the run-off side)
    const signTex = gantrySignTexture();
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.85, roughness: 0.5 });
    for (const s of [1, -1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(hwGate * 1.9, 1.7), signMat);
      sign.position.set(0, H + 1.55, s * 0.16);
      if (s < 0) sign.rotation.y = Math.PI;
      gantry.add(sign);
      const back = new THREE.Mesh(new THREE.BoxGeometry(hwGate * 1.9 + 0.2, 1.86, 0.10), gantryMat);
      back.position.set(0, H + 1.55, s * 0.10); gantry.add(back);
    }
  }
  // start lights (5 pods hanging under the beam, facing the grid side = local -Z)
  const lights = [];
  {
    const podMat = new THREE.MeshStandardMaterial({ color: 0x07090d, roughness: 0.6, metalness: 0.3 });
    for (let k = 0; k < 5; k++) {
      const px = (k - 2) * 1.05;
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.34), podMat);
      pod.position.set(px, 6.45, 0); gantry.add(pod);
      const mat = new THREE.MeshStandardMaterial({ color: 0x1a0505, emissive: 0xff1515, emissiveIntensity: 0.03, roughness: 0.3 });
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.21, 24), mat);
      lamp.position.set(px, 6.45, -0.176); lamp.rotation.y = Math.PI;
      gantry.add(lamp);
      const lampB = lamp.clone(); lampB.position.z = 0.176; lampB.rotation.y = 0; gantry.add(lampB);
      lights.push({ mat, front: lamp, back: lampB });
      const hang = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.35, 0.06), gantryMat);
      hang.position.set(px, 6.93, 0); gantry.add(hang);
    }
  }
  group.add(gantry);

  // ---------------------------------------------------------------- trackside billboards
  {
    const boards = [
      { s: 90, side: -1, lines: ['RB22', 'RED BULL RACING · FAN CONCEPT'], w: 6.2 },
      { s: 210, side: 1, lines: ['NORTHERN FOREST RING', '2.8 KM · 14 TURNS'], w: 6.0 },
      { s: 360, side: -1, lines: ['WINTER NIGHT SERIES', 'ROUND 1'], w: 5.6 },
      { s: 520, side: 1, lines: ['RB22', 'POWERED BY ERS 2026'], w: 5.2 },
      { s: 700, side: -1, lines: ['SLICK · SNOW · SPEED', 'STAY ON THE TRACK'], w: 5.6 },
      { s: 1130, side: 1, lines: ['NORTHERN FOREST RING', 'TURN 4 LATE BRAKE'], w: 5.4 },
      { s: 1330, side: -1, lines: ['RB22', 'AERO MODE ACTIVE'], w: 5.0 },
      { s: 1650, side: 1, lines: ['WINTER NIGHT SERIES', 'SECTOR 2'], w: 5.4 },
      { s: 1830, side: -1, lines: ['NORTHERN FOREST RING', 'FOREST SECTION'], w: 5.6 },
      { s: 2260, side: 1, lines: ['RB22', 'FAN-MADE CONCEPT'], w: 5.0 },
      { s: 2430, side: -1, lines: ['WINTER NIGHT SERIES', 'FINAL SECTOR'], w: 5.4 },
      { s: 2640, side: 1, lines: ['NORTHERN FOREST RING', 'TURN 12 · HAIRPIN'], w: 5.6 },
    ];
    const postMat = gantryMat;
    const texCache = new Map();
    for (const b of boards) {
      const key = b.lines.join('|') + b.w;
      let tex = texCache.get(key);
      if (!tex) { tex = billboardTexture(b.lines, { w: 640, h: 160 }); texCache.set(key, tex); }
      const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.72, roughness: 0.55 });
      // locate at barrier line, slightly inside
      const fi = (((b.s % L) + L) % L) / ds;
      const i = Math.round(fi) % N;
      const lat = barrierLat(layout, i, b.side) - b.side * 0.55;
      const p = samplePoint(layout, b.s, lat);
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = Math.atan2(-p.tx, -p.tz);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.w * 0.25), mat);
      board.position.set(0, 1.72, 0);
      // Plane normal +Z by default; the track lies toward -lat*right => local +X for side=+1... rotate so face looks at road
      board.rotation.y = b.side > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(board);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, b.w * 0.25 + 0.08, b.w + 0.08), postMat);
      back.position.set(b.side * 0.06, 1.72, 0);
      g.add(back);
      for (const sz of [-b.w * 0.32, b.w * 0.32]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 0.12), postMat);
        post.position.set(0, 0.8, sz); g.add(post);
      }
      group.add(g);
    }
  }

  return { group, road, lights, roadMat };
}

export function samplePoint(layout, s, lat = 0) {
  const { N, L, ds, x, z, rx, rz, tx, tz, k } = layout;
  const fi = ((((s % L) + L) % L) / ds);
  const i0 = Math.floor(fi) % N, i1 = (i0 + 1) % N, f = fi - Math.floor(fi);
  const bx = x[i0] * (1 - f) + x[i1] * f, bz = z[i0] * (1 - f) + z[i1] * f;
  const brx = rx[i0] * (1 - f) + rx[i1] * f, brz = rz[i0] * (1 - f) + rz[i1] * f;
  return { x: bx + brx * lat, z: bz + brz * lat, tx: tx[i0], tz: tz[i0], rx: brx, rz: brz, k: k[i0] };
}
