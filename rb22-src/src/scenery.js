// Night winter scenery: sky dome, snow ground, pines, distant peaks, floodlights, snowfall.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, barrierLat, samplePoint } from './track-mesh.js';

function canvasTex(w, h, draw, { repeat = null, srgb = true } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function snowGroundTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    const rnd = mulberry32(42);
    g.fillStyle = '#cdd9e8'; g.fillRect(0, 0, w, h);
    // soft wind-blown drifts
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 90;
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        const light = rnd() < 0.5;
        gr.addColorStop(0, light ? 'rgba(236,243,252,0.35)' : 'rgba(150,170,200,0.22)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.beginPath(); g.ellipse(x + dx, y + dy, r, r * 0.55, 0.3, 0, Math.PI * 2); g.fill();
      }
    }
    // sparkle
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`;
      g.fillRect(rnd() * w, rnd() * h, 1.3, 1.3);
    }
  }, { repeat: [70, 70] });
}

function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', stops = null) {
  return canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    if (stops) for (const [o, c] of stops) gr.addColorStop(o, c);
    else { gr.addColorStop(0, inner); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, outer); }
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

// ------------------------------------------------------------------ trees
function colorize(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function makeTreeGeometry(rnd, tiers = 4) {
  const parts = [];
  const trunkH = 2.1;
  const trunk = new THREE.CylinderGeometry(0.14, 0.26, trunkH, 6, 1, true).toNonIndexed();
  trunk.translate(0, trunkH / 2, 0);
  delete trunk.attributes.uv;
  parts.push(colorize(trunk, 0x2a1f17));
  let y = 1.7;
  let rad = 2.15 + rnd() * 0.35;
  const tierH = 2.5 + rnd() * 0.4;
  for (let k = 0; k < tiers; k++) {
    const h = tierH * (1 - k * 0.12);
    const r = rad * (1 - k * 0.20);
    const green = new THREE.ConeGeometry(r, h, 7, 1, true).toNonIndexed();
    green.translate(0, y + h / 2, 0);
    delete green.attributes.uv;
    parts.push(colorize(green, k % 2 === 0 ? 0x123227 : 0x0f2a22));
    // snow load on the upper part of the tier
    const capH = h * 0.48;
    const cap = new THREE.ConeGeometry(r * 0.80, capH, 7, 1, true).toNonIndexed();
    cap.translate(0, y + h - capH / 2 + 0.06, 0);
    delete cap.attributes.uv;
    parts.push(colorize(cap, k === tiers - 1 ? 0xdbe7f5 : 0xc3d3e6));
    y += h * 0.52;
    rad *= 0.80;
  }
  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

function makePeakGeometry() {
  const g = new THREE.ConeGeometry(1, 1, 7, 4, false);
  g.translate(0, 0.5, 0);
  const ng = g.toNonIndexed();
  const pos = ng.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const low = new THREE.Color(0x0c1526), mid = new THREE.Color(0x1c2d4a), snow = new THREE.Color(0xa9bdd8);
  // jitter vertices by height band for a ridge-like silhouette (consistent per y/x sign)
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const c = y < 0.45 ? low.clone().lerp(mid, y / 0.45) : mid.clone().lerp(snow, Math.min(1, (y - 0.45) / 0.22));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    // distort radially
    const x = pos.getX(i), z = pos.getZ(i);
    const n = 1 + 0.22 * Math.sin(x * 12.9898 + z * 78.233 + y * 4.1);
    pos.setX(i, x * n + 0.08 * Math.sin(y * 9.0 + x * 3.0));
    pos.setZ(i, z * n);
    pos.setY(i, y + 0.06 * Math.sin(x * 7.0 + z * 5.0));
  }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  ng.computeVertexNormals();
  return ng;
}

// ------------------------------------------------------------------ main
export function buildScenery(layout, trackQuery) {
  const group = new THREE.Group();
  group.name = 'scenery';
  const rnd = mulberry32(20260222);

  // ---------------------------------------------------------------- sky dome
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1500, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 zen = vec3(0.008, 0.016, 0.040);
          vec3 mid = vec3(0.028, 0.055, 0.115);
          vec3 hor = vec3(0.085, 0.135, 0.225);
          vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, h));
          c = mix(c, zen, smoothstep(0.22, 0.75, h));
          c += vec3(0.03, 0.05, 0.08) * exp(-abs(h) * 14.0); // horizon glow
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
  sky.renderOrder = -10;
  group.add(sky);

  // stars
  {
    const n = 1100;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, e = Math.asin(0.08 + rnd() * 0.92);
      const r = 1380;
      pos[i * 3] = Math.cos(e) * Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(e) * r;
      pos[i * 3 + 2] = Math.cos(e) * Math.sin(a) * r;
      const b = 0.45 + rnd() * 0.55, tint = rnd();
      col[i * 3] = b * (0.85 + 0.15 * tint); col[i * 3 + 1] = b * 0.92; col[i * 3 + 2] = b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    stars.renderOrder = -9;
    group.add(stars);
  }

  // moon + halo
  {
    const moonDir = new THREE.Vector3(-0.45, 0.42, -0.78).normalize();
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xe6eeff, fog: false, depthWrite: false });
    const moon = new THREE.Mesh(new THREE.CircleGeometry(22, 32), moonMat);
    moon.position.copy(moonDir).multiplyScalar(1300);
    moon.lookAt(0, 0, 0);
    moon.renderOrder = -8;
    group.add(moon);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(90, 32), new THREE.MeshBasicMaterial({ map: radialTexture(null, null, [[0, 'rgba(170,200,255,0.55)'], [0.25, 'rgba(120,160,230,0.22)'], [1, 'rgba(80,120,200,0)']]), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    halo.position.copy(moonDir).multiplyScalar(1310);
    halo.lookAt(0, 0, 0);
    halo.renderOrder = -8;
    group.add(halo);
  }

  // ---------------------------------------------------------------- ground
  {
    const groundMat = new THREE.MeshStandardMaterial({ map: snowGroundTexture(), color: 0xffffff, roughness: 0.93, metalness: 0.02 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600, 1, 1), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(330, -0.045, -260);
    ground.receiveShadow = true;
    ground.name = 'ground';
    group.add(ground);
  }

  // ---------------------------------------------------------------- distant peaks
  {
    const peakGeo = makePeakGeometry();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    const cx = 330, cz = -260;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rnd() * 0.18;
      const dist = 720 + rnd() * 240;
      const w = 130 + rnd() * 150, h = 80 + rnd() * 130;
      const m = new THREE.Mesh(peakGeo, mat);
      m.position.set(cx + Math.cos(a) * dist, -8, cz + Math.sin(a) * dist);
      m.scale.set(w, h, w * (0.7 + rnd() * 0.5));
      m.rotation.y = rnd() * Math.PI * 2;
      group.add(m);
      // smaller shoulder peak
      const m2 = new THREE.Mesh(peakGeo, mat);
      m2.position.set(cx + Math.cos(a + 0.07) * (dist - 40), -8, cz + Math.sin(a + 0.07) * (dist - 40));
      m2.scale.set(w * 0.65, h * 0.72, w * 0.55);
      m2.rotation.y = rnd() * 6;
      group.add(m2);
    }
  }

  // ---------------------------------------------------------------- pines (instanced)
  const N = layout.N;
  const trees = [];
  const corridorClear = (px, pz) => {
    let bd = Infinity;
    for (let i = 0; i < N; i += 3) {
      const dx = layout.x[i] - px, dz = layout.z[i] - pz;
      const d = dx * dx + dz * dz;
      if (d < bd) bd = d;
    }
    const i = Math.floor(rnd() * N);
    return Math.sqrt(bd) - barrierLat(layout, i, 1) > 6.5;
  };
  // dense tree belt hugging the track, then scattered forest
  for (let i = 0; i < N; i += 2) {
    for (const side of [1, -1]) {
      const nTrees = 2 + (rnd() < 0.5 ? 1 : 0);
      for (let k = 0; k < nTrees; k++) {
        const off = barrierLat(layout, i, side) + side * (5 + rnd() * 26);
        const p = samplePoint(layout, i * layout.ds + (rnd() - 0.5) * 6, off);
        const p2 = samplePoint(layout, i * layout.ds, off);
        const x = p2.x + (rnd() - 0.5) * 5, z = p2.z + (rnd() - 0.5) * 5;
        // reject if inside corridor of a different part of the track
        const q = trackQuery.query(x, z);
        if (Math.abs(q.lat) < layout.halfWidth + layout.kerbWidth + q.runoff + 5.5) continue;
        trees.push({ x, z, s: 0.8 + rnd() * 0.85, r: rnd() * Math.PI * 2, v: rnd() < 0.5 ? 0 : 1, tint: 0.78 + rnd() * 0.3 });
      }
    }
  }
  let tries = 0;
  while (trees.length < 1750 && tries++ < 9000) {
    const x = 330 + (rnd() - 0.5) * 1250, z = -260 + (rnd() - 0.5) * 1050;
    const q = trackQuery.query(x, z);
    if (Math.abs(q.lat) < layout.halfWidth + layout.kerbWidth + q.runoff + 8) continue;
    trees.push({ x, z, s: 0.85 + rnd() * 0.9, r: rnd() * Math.PI * 2, v: rnd() < 0.5 ? 0 : 1, tint: 0.72 + rnd() * 0.36 });
  }
  {
    const geos = [makeTreeGeometry(mulberry32(7), 4), makeTreeGeometry(mulberry32(19), 5)];
    const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (let v = 0; v < 2; v++) {
      const list = trees.filter((t) => t.v === v);
      const inst = new THREE.InstancedMesh(geos[v], treeMat, list.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      const col = new THREE.Color();
      list.forEach((t, i) => {
        pos.set(t.x, -0.05, t.z); q.setFromAxisAngle(up, t.r); sc.set(t.s, t.s * (0.9 + (t.tint - 0.8) * 0.3), t.s);
        m.compose(pos, q, sc); inst.setMatrixAt(i, m);
        col.setRGB(t.tint, t.tint, t.tint * 1.02); inst.setColorAt(i, col);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.castShadow = true; inst.receiveShadow = false;
      inst.frustumCulled = false;
      group.add(inst);
    }
  }

  // ---------------------------------------------------------------- floodlights
  const masts = [];
  const mastGroup = new THREE.Group();
  group.add(mastGroup);
  const glowTex = radialTexture(null, null, [[0, 'rgba(235,244,255,1)'], [0.18, 'rgba(200,225,255,0.75)'], [0.5, 'rgba(140,180,255,0.22)'], [1, 'rgba(120,160,255,0)']]);
  const poolTex = radialTexture(null, null, [[0, 'rgba(225,238,255,0.75)'], [0.35, 'rgba(180,210,255,0.38)'], [0.7, 'rgba(140,180,240,0.10)'], [1, 'rgba(120,160,240,0)']]);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x283143, metalness: 0.7, roughness: 0.45 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xf2f7ff, fog: false });
  const lampMatWarm = new THREE.MeshBasicMaterial({ color: 0xfff1d6, fog: false });
  {
    const { L } = layout;
    const spacing = 88;
    let idx = 0;
    for (let s = 44; s < L - 30; s += spacing, idx++) {
      const i = Math.round((s / L) * N) % N;
      const side = idx % 2 === 0 ? 1 : -1;
      const lat = barrierLat(layout, i, side) + side * 1.35;
      const p = samplePoint(layout, s, lat);
      const yaw = Math.atan2(-p.tx, -p.tz);
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = yaw;
      const H = 11.5 + (idx % 3) * 0.6;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.19, H, 8), poleMat);
      pole.position.y = H / 2; pole.castShadow = true; g.add(pole);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.6), new THREE.MeshStandardMaterial({ color: 0x8f99aa, roughness: 0.8 }));
      base.position.y = 0.17; g.add(base);
      // arm reaching toward the track (local -X for right-side masts, +X for left)
      const toward = -side;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.10, 0.10), poleMat);
      arm.position.set(toward * 0.7, H - 0.15, 0); g.add(arm);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 2.7), poleMat);
      bar.position.set(toward * 1.45, H - 0.05, 0); bar.rotation.z = toward * 0.38; g.add(bar);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 2.5), idx % 3 === 0 ? lampMatWarm : lampMat);
      lamp.position.set(toward * 1.58, H - 0.17, 0); lamp.rotation.z = toward * 0.38; g.add(lamp);
      // glow sprite
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xd8e6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.95 }));
      spr.position.set(toward * 1.6, H - 0.22, 0); spr.scale.set(6.5, 6.5, 1); g.add(spr);
      // pool of light on the road
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(34, 46), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.42, fog: false, color: idx % 3 === 0 ? 0xfff0dd : 0xcfe2ff }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(toward * (layout.halfWidth * 0.8), 0.06, 0);
      pool.rotation.z = idx * 0.6;
      // plane rotated -PI/2 about X: local X stays world X (across track), local Y -> world -Z (along track)
      g.add(pool);
      pool.renderOrder = 2;
      mastGroup.add(g);
      masts.push({ x: p.x, z: p.z, s, side, y: H - 0.3, lx: p.x + p.rx * toward * 1.5, lz: p.z + p.rz * toward * 1.5, ly: H - 0.25, idx });
    }
  }

  // moving pool of point lights reassigned to the nearest masts
  const NUM_LIGHTS = 6;
  const lights = [];
  for (let i = 0; i < NUM_LIGHTS; i++) {
    const l = new THREE.PointLight(0xd6e6ff, 0, 70, 1.8);
    l.position.set(0, 20, 0);
    group.add(l);
    lights.push(l);
  }
  const nearest = [];
  function updateLights(focus) {
    for (const m of masts) {
      const dx = m.lx - focus.x, dz = m.lz - focus.z;
      m._d = dx * dx + dz * dz;
    }
    nearest.length = 0;
    for (const m of masts) if (m._d < 115 * 115) nearest.push(m);
    nearest.sort((a, b) => a._d - b._d);
    for (let i = 0; i < NUM_LIGHTS; i++) {
      const l = lights[i], m = nearest[i];
      if (!m) { l.intensity = 0; continue; }
      l.position.set(m.lx, m.ly, m.lz);
      // brighter for nearer masts, gentle ramp
      const d = Math.sqrt(m._d);
      l.intensity = 1200 * THREE.MathUtils.clamp(1.35 - d / 120, 0.25, 1);
      l.color.setHex(m.idx % 3 === 0 ? 0xfff0dc : 0xd6e6ff);
    }
  }

  // ---------------------------------------------------------------- falling snow
  const SNOW_N = 2200;
  const SNOW_BOX = { x: 70, y: 34, z: 70 };
  const snowPos = new Float32Array(SNOW_N * 3);
  const snowSeed = new Float32Array(SNOW_N * 3);
  for (let i = 0; i < SNOW_N; i++) {
    snowPos[i * 3] = (rnd() - 0.5) * SNOW_BOX.x;
    snowPos[i * 3 + 1] = rnd() * SNOW_BOX.y;
    snowPos[i * 3 + 2] = (rnd() - 0.5) * SNOW_BOX.z;
    snowSeed[i * 3] = 0.7 + rnd() * 1.0;       // fall speed factor
    snowSeed[i * 3 + 1] = rnd() * Math.PI * 2; // sway phase
    snowSeed[i * 3 + 2] = 0.4 + rnd() * 0.8;   // size factor
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const flakeTex = radialTexture(null, null, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(240,246,255,0.8)'], [1, 'rgba(255,255,255,0)']]);
  const snowPoints = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: flakeTex, size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, color: 0xffffff, blending: THREE.NormalBlending }));
  snowPoints.frustumCulled = false;
  group.add(snowPoints);
  let snowInited = false;
  function updateSnow(dt, time, camPos, speed = 0) {
    const camX = camPos.x, camY = camPos.y, camZ = camPos.z;
    const windX = -2.6 + Math.sin(time * 0.23) * 1.4, windZ = 1.2 + Math.cos(time * 0.17) * 1.1;
    for (let i = 0; i < SNOW_N; i++) {
      const j = i * 3;
      if (!snowInited) { snowPos[j] += camX; snowPos[j + 1] += camY - 12; snowPos[j + 2] += camZ; }
      const fall = (3.2 + speed * 0.05) * snowSeed[j];
      snowPos[j + 1] -= fall * dt;
      snowPos[j] += (windX + Math.sin(time * 1.3 + snowSeed[j + 1]) * 0.9) * dt;
      snowPos[j + 2] += (windZ + Math.cos(time * 1.1 + snowSeed[j + 1]) * 0.7) * dt;
      // wrap around the camera
      let dx = snowPos[j] - camX, dy = snowPos[j + 1] - camY, dz = snowPos[j + 2] - camZ;
      if (dy < -8) dy += SNOW_BOX.y;
      if (dy > SNOW_BOX.y - 8) dy -= SNOW_BOX.y;
      if (dx < -SNOW_BOX.x / 2) dx += SNOW_BOX.x; else if (dx > SNOW_BOX.x / 2) dx -= SNOW_BOX.x;
      if (dz < -SNOW_BOX.z / 2) dz += SNOW_BOX.z; else if (dz > SNOW_BOX.z / 2) dz -= SNOW_BOX.z;
      snowPos[j] = camX + dx; snowPos[j + 1] = camY + dy; snowPos[j + 2] = camZ + dz;
    }
    snowInited = true;
    snowGeo.attributes.position.needsUpdate = true;
  }

  return {
    group, masts, lights, sky, snowPoints,
    update(dt, time, camPos, focus, speed) {
      updateLights(focus);
      updateSnow(dt, time, camPos, speed);
    },
  };
}
