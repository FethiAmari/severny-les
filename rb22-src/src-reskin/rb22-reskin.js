// RB22 cockpit reskin for the winter engine (minus-34.html).
// Injected as a classic script before the game bundle; exposes
// window.__rb22BuildInterior(env) which buildInterior() calls first.
// The GLB (Dave Love, CC-BY-4.0) is fetched as the external, shrunk
// rb22.glb next to the page (light build; hosted only, file:// cannot
// fetch it), the GLTFLoader bundle is in window.__rb22MakeGLTF().
// Nothing here touches world/physics.
(function () {
  "use strict";

  // CC-BY-4.0 attribution for the 3D model: shown on the title screen only.
  (function addCredit() {
    if (document.getElementById("rb22Credit")) return;
    const el = document.createElement("div");
    el.id = "rb22Credit";
    el.innerHTML =
      'Fan-made, unofficial · RB22 model: <a href="https://sketchfab.com/3d-models/2026-redbull-rb22-0a3d24a58e0549d591a5a48c22eec383" target="_blank" rel="noopener">"2026 Redbull RB22"</a> by ' +
      '<a href="https://sketchfab.com/Tyler_Dave" target="_blank" rel="noopener">Dave Love</a>, ' +
      '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC-BY-4.0</a> · Not affiliated with Red Bull or F1.';
    const st = document.createElement("style");
    st.textContent =
      "#rb22Credit{display:none;position:fixed;right:16px;bottom:54px;z-index:40;max-width:min(400px,42vw);text-align:right;" +
      "font:500 10px/1.4 system-ui,Segoe UI,Arial,sans-serif;color:#ffffff8c;text-shadow:0 1px 2px #000c;pointer-events:auto;letter-spacing:.01em}" +
      "#rb22Credit a{color:#ffffffb8;text-decoration:underline;text-underline-offset:2px}" +
      "#rb22Credit a:hover{color:#fff}" +
      "body.titleScene #rb22Credit{display:block}" +
      "@media(max-width:700px){#rb22Credit{right:10px;bottom:56px;max-width:58vw;font-size:9px}}";
    document.head.appendChild(st);
    // The game rebuilds document.body on scene changes, so re-attach on title.
    const ensure = () => {
      if (!document.getElementById("rb22Credit") && document.body) document.body.appendChild(el);
    };
    new MutationObserver(() => { if (document.body.classList.contains("titleScene")) ensure(); })
      .observe(document.body, { attributes: true, attributeFilter: ["class"] });
    if (document.body.classList.contains("titleScene")) ensure();
  })();

  const CFG = {
    // lighting (linear HDR; the FX shader applies filmic rolloff afterwards)
    hemiSky: 0x9fb6dc, hemiGround: 0x14161c, hemiIntensity: 0.37,
    env: true, envIntensity: 0.95,
    fillColor: 0xfff0dc, fillIntensity: 0.45, fillPos: [1.4, 2.4, 1.6],
    rimColor: 0x8aa4d8, rimIntensity: 0.30, rimPos: [-2.4, 1.6, -2.6],
    lampTarget: [0, 0.58, -0.95], shadowExtent: 2.55, shadowExtentY: 2.0,
    exposureScale: 1.3,
    // steering wheel: st.angle is the original game's hand/grip angle (cruise
    // target up to +/-2.24 rad), and the sedan rim turns by rimFromGrip(angle)
    // (~1 rad in a normal corner, ~1.68 rad at full cruise lock). The old
    // -0.105 gain turned the RB22 wheel only ~3-13 degrees, which read as a
    // static model. Use the same grip curve, sign-flipped for the RB22 pivot
    // axis, capped at an F1-style lock instead of the sedan's parking turns.
    steerGain: -1, steerMax: 2.7,
    // tyres: the GLB merges all four corners into the sidewall/hub/disc
    // meshes (Object_11..14) with no spin code, so they looked static.
    // Axle centres/radius measured from the GLB vertex clusters (model
    // space, +z = nose): front (+/-0.775, 0.322, 1.701) width ~0.35,
    // rear (+/-0.736, 0.324, -1.701) width ~0.41, radius 0.354 both.
    tyreRadius: 0.354,
    tyreCorners: [
      { x: 0.775, y: 0.322, z: 1.701, front: true },
      { x: -0.775, y: 0.322, z: 1.701, front: true },
      { x: 0.736, y: 0.324, z: -1.701, front: false },
      { x: -0.736, y: 0.324, z: -1.701, front: false }
    ],
    // road-wheel yaw from the same grip angle: far smaller than rim angle,
    // capped at an F1 hairpin lock (~27 deg)
    roadSteerGain: 0.16, roadSteerMax: 0.48,
    // rendered spin-rate cap (rad/s): true rate at 250 km/h is ~196 rad/s
    // (31 rev/s), which strobes/back-spins at 30-60 fps. Capping the
    // rendered rate and fading in a blur tread/ring at speed reads as
    // smooth motion blur like a real camera; below ~33 km/h it is exact.
    tyreSpinMax: 26,
    // emissives
    lcdEmissive: 2.05, ledEmissive: 3.4, kersEmissive: 2.4,
    // model-space constants (root-local frame: +z = nose, +y = up, metres)
    // The steering wheel (rim face, LCD, LEDs, buttons) lies in the model x/y
    // plane at z = 0.66..0.80, so it spins about model +z through the hub
    // centre. steerAxis is applied in pivot-local space (= root-local, the
    // model's own axes have already been rotated by root.rotation.y = PI).
    pivot: [0, 0.578, 0.723],
    steerAxis: [0, 0, 1]
  };

  const ENV_VERT = `
varying vec3 vDir;
void main(){
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
  const ENV_FRAG = `
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float up = clamp(d.y, -1.0, 1.0);
  vec3 sky = mix(vec3(.055,.065,.085), vec3(.018,.030,.065), smoothstep(0.0, 0.95, up));
  vec3 ground = vec3(.080,.090,.110);
  vec3 c = mix(ground, sky, smoothstep(-0.10, 0.05, up));
  // low warm haze towards the road ahead (-z) and the verge
  c += vec3(.085,.065,.040) * exp(-abs(up) * 7.0) * (0.45 + 0.55 * clamp(-d.z, 0.0, 1.0));
  // broad overhead floodlight band
  float band = smoothstep(0.50, 0.92, up) * smoothstep(0.95, 0.30, abs(d.x));
  c += vec3(.50,.56,.68) * band * 0.55;
  // warm lamp glints ahead / to the sides: gives paint and metal a highlight
  c += vec3(5.0,2.7,1.15) * pow(max(0.0, dot(d, normalize(vec3( 0.22, 0.20,-0.95)))), 55.0);
  c += vec3(2.8,2.3,1.6)  * pow(max(0.0, dot(d, normalize(vec3(-0.42, 0.26,-0.87)))), 80.0);
  c += vec3(1.8,2.1,2.8)  * pow(max(0.0, dot(d, normalize(vec3( 0.92, 0.42, 0.10)))), 22.0);
  c += vec3(.9,1.0,1.2)   * pow(max(0.0, dot(d, normalize(vec3(-0.75, 0.55, 0.35)))), 30.0);
  gl_FragColor = vec4(c, 1.0);
}`;

  // Draws the full 512x512 LCD canvas for a car state. The mesh samples
  // u in [0.0445,0.9555], v in [0.2345,0.7655] (flipY=false), i.e. the 466x272
  // window at (23,120) - about 93x54 mm panel aspect.
  function paintLcd(g, st) {
    const kmh = Math.max(0, Math.round((st.speed || 0) * 3.6));
    const rpm = Math.max(0, st.rpm || 0);
    const gear = st.gear === undefined ? 0 : st.gear;
    const gas = Math.min(1, Math.max(0, st.gas || 0));
    const brake = Math.min(1, Math.max(0, st.brake || 0));
    const rf = Math.min(1, Math.max(0, (rpm - 2300) / (6650 - 2300)));
    const red = rf >= 0.90;
    const blink = red && ((((st.t || 0) * 9) | 0) & 1) === 0;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#02050a";
    g.fillRect(0, 0, 512, 512);
    g.save();
    g.translate(23, 120);

    const grd = g.createLinearGradient(0, 0, 0, 272);
    grd.addColorStop(0, "#0c1826");
    grd.addColorStop(0.55, "#060d16");
    grd.addColorStop(1, "#03070d");
    g.fillStyle = grd;
    g.fillRect(0, 0, 466, 272);
    g.fillStyle = "#1f3c5c";
    g.fillRect(6, 3, 454, 3);

    g.textAlign = "center";
    g.textBaseline = "alphabetic";

    // ---- gear (left column, centre x 64)
    g.fillStyle = "#7b9cbb";
    g.font = "700 22px Arial, Helvetica, sans-serif";
    g.fillText("GEAR", 64, 42);
    const gearTxt = gear === 0 ? "N" : gear < 0 ? "R" : String(gear);
    g.font = "900 178px Arial, Helvetica, sans-serif";
    g.fillStyle = blink ? "#82b8ff" : red ? "#ff4b3a" : "#f3f8ff";
    g.fillText(gearTxt, 64, 198);

    g.fillStyle = "#1c3046";
    g.fillRect(130, 20, 2, 232);

    // ---- speed + rpm (middle column, centre x 232)
    g.fillStyle = "#7b9cbb";
    g.font = "700 22px Arial, Helvetica, sans-serif";
    g.fillText("KM/H", 232, 42);
    g.fillStyle = "#f3f8ff";
    const speedTxt = String(kmh);
    const sp = speedTxt.length <= 2 ? 112 : speedTxt.length === 3 ? 86 : 66;
    g.font = "900 " + sp + "px Arial, Helvetica, sans-serif";
    g.fillText(speedTxt, 232, 146);

    const segs = 14, sw = 11, gap = 3, barW = segs * sw + (segs - 1) * gap;
    const bx = Math.round(232 - barW / 2), by = 164, bh = 24;
    for (let i = 0; i < segs; i++) {
      const on = (i + 0.5) / segs <= rf;
      const f = i / (segs - 1);
      let col;
      if (red) col = blink ? "#6aa8ff" : "#ff3b30";
      else if (f < 0.5) col = "#22e06a";
      else if (f < 0.78) col = "#ffc233";
      else col = "#ff4b3a";
      g.fillStyle = on ? col : "#101c29";
      g.fillRect(bx + i * (sw + gap), by, sw, bh);
    }
    g.fillStyle = "#86a3c0";
    g.font = "700 21px Arial, Helvetica, sans-serif";
    g.fillText("RPM " + Math.round(rpm / 10) * 10, 232, 232);

    g.fillStyle = "#1c3046";
    g.fillRect(334, 20, 2, 232);

    // ---- throttle / brake (right column x 342..464)
    g.textAlign = "left";
    g.fillStyle = "#7b9cbb";
    g.font = "700 22px Arial, Helvetica, sans-serif";
    g.fillText("THR", 342, 42);
    g.fillText("BRK", 342, 124);
    const tw = 122, th = 26;
    g.fillStyle = "#0e1a27";
    g.fillRect(342, 52, tw, th);
    g.fillStyle = "#27e070";
    g.fillRect(342, 52, tw * gas, th);
    g.fillStyle = "#0e1a27";
    g.fillRect(342, 134, tw, th);
    g.fillStyle = "#ff4638";
    g.fillRect(342, 134, tw * brake, th);
    g.fillStyle = "#e8f1fb";
    g.font = "900 30px Arial, Helvetica, sans-serif";
    g.fillText("RB22", 342, 208);
    g.fillStyle = "#5d7c9c";
    g.font = "700 16px Arial, Helvetica, sans-serif";
    g.fillText("FAN MODE", 342, 234);
    g.restore();
  }

  window.__rb22PaintLcd = paintLcd;

  window.__rb22BuildInterior = function (env) {
    const T = env.T, room = env.room, cabin = env.cabin, renderer = env.renderer;
    const getDetail = env.getDetail, lanternColors = env.lanternColors, roseLampColor = env.roseLampColor;
    const tune = Object.assign({}, CFG, window.__rb22Tune || {});
    const PI = Math.PI;
    if (!window.__rb22MakeGLTF) return null;

    // live rear-view mirrors: one rear camera (same setup as the original winter
    // car) rendered into a wide target; each mirror glass samples its own crop.
    const world = env.world, updRoad = env.updRoad, cacheFog = env.cacheFog, updForest = env.updForest;
    const lightUniforms = env.lightUniforms, getOriginS = env.getOriginS || (() => 0);
    const mirrorTarget = new T.WebGLRenderTarget(640, 208, { type: T.HalfFloatType });
    const mirrorCam = new T.PerspectiveCamera(43, 640 / 208, 0.15, 75);
    const backAim = new T.Quaternion().setFromEuler(new T.Euler(-0.112, PI, 0, "YXZ"));
    const mirrorArm = new T.Vector3(0.0, 0.76, -0.35);

    const root = new T.Group();
    root.name = "RB22_Car";
    cabin.add(root);

    // ------------------------------------------------------------------ lights
    function makeSun(size) {
      const a = new T.DirectionalLight(0xffffff, 1);
      a.castShadow = true;
      a.userData.fullShadowSize = size;
      const d = getDetail();
      const edge = d.compactShadows ? 640 : size;
      a.shadow.mapSize.set(edge, edge);
      Object.assign(a.shadow.camera, {
        left: -tune.shadowExtent, right: tune.shadowExtent,
        bottom: -tune.shadowExtentY, top: tune.shadowExtentY,
        near: 0.1, far: 18
      });
      a.shadow.camera.updateProjectionMatrix();
      a.shadow.normalBias = 0.004;
      a.shadow.bias = -0.0006;
      a.shadow.radius = 2;
      a.target.position.set(tune.lampTarget[0], tune.lampTarget[1], tune.lampTarget[2]);
      room.add(a, a.target);
      return a;
    }
    const lampsInside = [makeSun(1024), makeSun(1024)];
    const hemi = new T.HemisphereLight(tune.hemiSky, tune.hemiGround, tune.hemiIntensity);
    hemi.position.set(0, 1.6, 0);
    room.add(hemi);
    const fill = new T.DirectionalLight(tune.fillColor, tune.fillIntensity);
    fill.position.set(tune.fillPos[0], tune.fillPos[1], tune.fillPos[2]);
    fill.target.position.set(0, 0.5, -0.7);
    room.add(fill, fill.target);
    const rimLight = new T.DirectionalLight(tune.rimColor, tune.rimIntensity);
    rimLight.position.set(tune.rimPos[0], tune.rimPos[1], tune.rimPos[2]);
    rimLight.target.position.set(0, 0.55, -0.9);
    room.add(rimLight, rimLight.target);

    // Simple night-road studio environment for reflections on paint, carbon and chrome.
    if (tune.env) {
      try {
        const pmrem = new T.PMREMGenerator(renderer);
        const es = new T.Scene();
        const sphere = new T.Mesh(
          new T.SphereGeometry(10, 32, 16),
          new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: ENV_VERT, fragmentShader: ENV_FRAG })
        );
        es.add(sphere);
        const rt = pmrem.fromScene(es, 0.03, 0.1, 50);
        room.environment = rt.texture;
        room.environmentIntensity = tune.envIntensity;
        sphere.geometry.dispose();
        sphere.material.dispose();
        pmrem.dispose();
      } catch (err) {
        console.warn("RB22 env failed", err);
      }
    }

    // ------------------------------------------------------------- steering wheel
    const steerAxis = new T.Vector3().fromArray(tune.steerAxis).normalize();
    const pivot = new T.Group();
    pivot.name = "RB22_SteerPivot";
    const wheelNames = ["Object_16", "Object_17", "Object_18", "Object_25", "Object_26", "Object_27", "Object_28"];
    const state = {
      loaded: false,
      pivot,
      lcd: null, lcdKey: "",
      ledMat: null, kersMat: null, lcdMat: null
    };

    // Same grip-to-rim curve the original sedan wheel uses (rimFromGrip in
    // minus-34.html), so the RB22 wheel turns as far as the game intends.
    // directRim states already carry a rim angle, so they skip the curve.
    function rimAngle(raw, direct) {
      if (direct) return raw;
      const p = Math.abs(raw);
      const upper = 0.025 + Math.min(p, 1.25) + 0.442 * Math.tanh(Math.max(0, p - 1.25) / 0.442);
      return Math.sign(raw) * (upper - 0.025 + Math.max(0, p - 3.55));
    }
    function poseSteer(st) {
      const raw = Number.isFinite(st && st.angle) ? st.angle : 0;
      let a = rimAngle(raw, !!(st && st.directRim)) * tune.steerGain;
      if (a > tune.steerMax) a = tune.steerMax;
      else if (a < -tune.steerMax) a = -tune.steerMax;
      state.steer = a;
      state.steerDeg = Math.round(a * 180 / PI);
      state.raw = raw;
      pivot.quaternion.setFromAxisAngle(steerAxis, a);
      poseTyres(st, raw);
    }
    // Tyre spin integrates actual speed over time: angle += v*dt/r.
    // dt is clamped so tab-switch/pause gaps and clock resets cannot jump
    // the wheels; reverse (gear < 0, st.speed is unsigned) spins backwards.
    function spinStep(angle, speed, dt, radius, maxRate) {
      const step = Math.max(0, Math.min(0.1, dt || 0));
      let rate = (speed || 0) / radius;
      if (maxRate > 0) rate = Math.max(-maxRate, Math.min(maxRate, rate));
      return angle + rate * step;
    }
    function poseTyres(st, raw) {
      if (!state.tyres || !state.tyres.length) return;
      const now = Number.isFinite(st && st.t) ? st.t : performance.now() / 1000;
      const dt = state.tyreT === undefined ? 0 : now - state.tyreT;
      state.tyreT = now;
      const speed = (Number.isFinite(st && st.speed) ? st.speed : 0) * ((st && st.gear) < 0 ? -1 : 1);
      state.tyreAngle = spinStep(state.tyreAngle || 0, speed, dt, tune.tyreRadius, tune.tyreSpinMax);
      // blur tread/ring fade in with speed so lettering strobe is covered
      if (state.tyreBlur) {
        const b = Math.max(0, Math.min(1, (Math.abs(speed) - 14) / 30));
        state.tyreBlur.tread.opacity = 0.42 * b;
        state.tyreBlur.ring.opacity = 0.6 * b;
      }
      // model +z = nose: positive rotation.x rolls the top of the tyre
      // toward the nose, i.e. forward. Positive raw angle = steering left;
      // model +x is the car's left (root is rotated PI), and positive
      // rotation.y turns the wheel nose toward +x, i.e. left.
      let yaw = raw * tune.roadSteerGain;
      if (yaw > tune.roadSteerMax) yaw = tune.roadSteerMax;
      else if (yaw < -tune.roadSteerMax) yaw = -tune.roadSteerMax;
      state.roadYawDeg = Math.round(yaw * 180 / PI);
      for (const t of state.tyres) {
        t.spin.rotation.x = state.tyreAngle;
        if (t.front) t.yaw.rotation.y = yaw;
      }
    }
    state.loaded = false;
    state.tune = tune;

    // ------------------------------------------------------------------ LCD canvas
    // The quad samples v in [0.2345, 0.7655] and u in [0.0445, 0.9555] of a
    // square texture (flipY=false): the visible 466x272 window is centred at
    // (23, 120) on a 512x512 canvas, which matches the ~93x54 mm panel aspect.
    function drawLcd(st) {
      const c = state.lcd;
      if (!c) return;
      const g = c.g;
      const kmh = Math.max(0, Math.round((st.speed || 0) * 3.6));
      const rpm = Math.max(0, st.rpm || 0);
      const gear = st.gear === undefined ? 0 : st.gear;
      const gas = Math.min(1, Math.max(0, st.gas || 0));
      const brake = Math.min(1, Math.max(0, st.brake || 0));
      const rf = Math.min(1, Math.max(0, (rpm - 2300) / (6650 - 2300)));
      const red = rf >= 0.90;
      const blink = red && ((((st.t || 0) * 9) | 0) & 1) === 0;
      const key = gear + "|" + kmh + "|" + Math.round(rpm / 25) + "|" + Math.round(gas * 12) + "|" + Math.round(brake * 12) + "|" + (blink ? 1 : 0);
      if (key === state.lcdKey) return;
      state.lcdKey = key;
      paintLcd(g, st);
      c.tex.needsUpdate = true;
    }

    function updateDash(st) {
      if (!state.loaded) return;
      // shift LEDs above the LCD
      if (state.ledMat) {
        const rpm = st.rpm || 0;
        const rf = Math.min(1, Math.max(0, (rpm - 2500) / (6600 - 2500)));
        const m = state.ledMat;
        let r, gg, b, k;
        if (rf < 0.52) { r = 0.10; gg = 1.0; b = 0.26; k = 0.45 + 1.1 * (rf / 0.52); }
        else if (rf < 0.80) { r = 1.0; gg = 0.52; b = 0.06; k = 1.4 + 1.4 * ((rf - 0.52) / 0.28); }
        else if (rf < 0.93) { r = 1.0; gg = 0.10; b = 0.05; k = 2.6 + 1.2 * ((rf - 0.80) / 0.13); }
        else {
          const flash = 0.65 + 0.35 * Math.sin((st.t || 0) * 46);
          r = 0.28; gg = 0.52; b = 1.0; k = (4.2 + 1.6 * flash) * tune.ledEmissive / 3.4;
        }
        m.emissive.setRGB(r, gg, b);
        m.emissiveIntensity = k * tune.ledEmissive / 2.6;
      }
      if (state.kersMat) {
        const gas = Math.min(1, Math.max(0, st.gas || 0));
        state.kersMat.emissive.setRGB(0.07, 0.32, 1.0);
        state.kersMat.emissiveIntensity = (0.35 + 1.9 * gas) * tune.kersEmissive / 2.4;
      }
      drawLcd(st);
    }

    // ------------------------------------------------------------------ lamps fx
    const warm = new T.Color(16756581), cold = new T.Color(16185599);
    const shellQ = new T.Quaternion(), toLocal = new T.Quaternion(), shellAxes = new T.Euler();
    const tmpLocal = new T.Vector3();
    function updateLamps(st) {
      const d = getDetail();
      const rPitch = +(st.roadPitch || 0), bPitch = +(st.bodyPitch || 0), bRoll = +(st.bodyRoll || 0), rRoll = +(st.roadRoll || 0);
      shellQ.setFromEuler(shellAxes.set(rPitch + bPitch, -(st.body || 0), rRoll + bRoll, "YXZ"));
      toLocal.copy(shellQ).invert();
      const sx = +(st.x || 0), sy = +(st.y || 0), ss = +(st.s || 0), sRoadY = +(st.roadY || 0);
      const sorted = st.sorted || [];
      for (let i = 0; i < lampsInside.length; i++) {
        const L = lampsInside[i], lp = sorted[i];
        const edge = d.compactShadows ? 640 : L.userData.fullShadowSize;
        if (L.shadow.mapSize.x !== edge) {
          L.shadow.mapSize.set(edge, edge);
          L.shadow.map?.dispose();
          L.shadow.map = null;
          L.shadow.needsUpdate = true;
        }
        if (!lp || lp.w < 0) {
          L.intensity = 0;
          continue;
        }
        tmpLocal.set(lp.x - sx, lp.y - 1 - sRoadY, lp.z + ss).applyQuaternion(toLocal);
        const dist = tmpLocal.length();
        L.position.copy(tmpLocal.normalize().multiplyScalar(5)).add(L.target.position);
        L.color.copy(lp.w >= 3 ? lanternColors[Math.min(lanternColors.length - 1, lp.w - 3)] : lp.w === 2 ? roseLampColor : lp.w ? warm : cold);
        L.intensity = 312 / (dist * dist + 6) * (1 - T.MathUtils.smoothstep(dist, 23, 37));
        if (d.mobileDrive) L.intensity *= 1 - T.MathUtils.smoothstep(dist, 28, 32);
        L.intensity *= tune.exposureScale;
      }
    }

    // ---------------------------------------------------------------- live mirrors
    function renderMirror(st, rear) {
      if (!state.mirrorReady || !world || !updRoad || !updForest || !lightUniforms) return;
      const sx = +st.x, ss = +st.s;
      if (!isFinite(sx) || !isFinite(ss)) return;
      const d = getDetail();
      const compact = rear !== "full" && d.mirror;
      const w = compact ? 320 : 640, h = compact ? 104 : 208;
      if (mirrorTarget.width !== w || mirrorTarget.height !== h) mirrorTarget.setSize(w, h);
      const far = compact ? 46 : 75;
      if (mirrorCam.far !== far) { mirrorCam.far = far; mirrorCam.updateProjectionMatrix(); }
      mirrorCam.quaternion.multiplyQuaternions(shellQ, backAim);
      mirrorCam.position.copy(mirrorArm).applyQuaternion(shellQ);
      mirrorCam.position.x += sx;
      mirrorCam.position.y += (+st.ht || 0) + (+st.roadY || 0);
      mirrorCam.position.z += getOriginS() - ss;
      const fog = lightUniforms.fogLimit.value, samples = lightUniforms.fogSamples.value;
      const prevTarget = renderer.getRenderTarget();
      try {
        lightUniforms.fogLimit.value = compact ? 42 : 70;
        lightUniforms.fogSamples.value = compact ? 1 : samples;
        updRoad(st.t, ss, mirrorCam);
        cacheFog(mirrorCam);
        renderer.setRenderTarget(mirrorTarget);
        if (rear === "full") renderer.render(world, mirrorCam);
        else updForest.renderRear(renderer, mirrorCam, compact);
      } finally {
        lightUniforms.fogLimit.value = fog;
        lightUniforms.fogSamples.value = samples;
        renderer.setRenderTarget(prevTarget);
      }
    }

    // ------------------------------------------------------------------ GLB load
    function makeLcdMaterial() {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const g = canvas.getContext("2d");
      const tex = new T.CanvasTexture(canvas);
      tex.flipY = false;
      tex.colorSpace = T.SRGBColorSpace;
      tex.wrapS = T.ClampToEdgeWrapping;
      tex.wrapT = T.RepeatWrapping;
      tex.minFilter = T.LinearFilter;
      tex.magFilter = T.LinearFilter;
      tex.generateMipmaps = false;
      tex.anisotropy = 4;
      const mat = new T.MeshStandardMaterial({
        map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: tune.lcdEmissive,
        roughness: 0.35, metalness: 0.0, side: T.DoubleSide
      });
      mat.name = "rb22_lcd_dynamic";
      state.lcd = { canvas, g, tex };
      state.lcdKey = "";
      return mat;
    }

    function onLoaded(gltf) {
      const scene = gltf.scene;
      root.rotation.y = PI;
      root.add(scene);
      root.updateMatrixWorld(true);
      pivot.position.set(tune.pivot[0], tune.pivot[1], tune.pivot[2]);
      root.add(pivot);
      root.updateMatrixWorld(true);

      const meshes = {};
      const matDone = new Set();
      const lcdMat = makeLcdMaterial();
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const n = o.name;
        meshes[n] = o;
        const m = o.material;
        if (!m) return;
        // shared materials: process once
        if (!matDone.has(m.uuid)) {
          matDone.add(m.uuid);
          m.envMapIntensity = 1.0;
          // fully metallic surfaces turn black without an environment; room.environment
          // now supplies one, but a little diffuse keeps the halo/pedals readable.
          if (m.isMeshStandardMaterial) {
            if (m.metalness >= 0.95 && m.map) m.metalness = 0.72;
            if (m.metalness >= 0.95 && !m.map) { m.metalness = 0.55; m.roughness = Math.max(0.28, m.roughness); }
            if (m.roughness < 0.2) m.roughness = 0.22;
          }
        }
        const transparent = m.transparent === true;
        o.castShadow = !transparent && n !== "Object_6" && n !== "Object_26" && n !== "Object_25" && n !== "Object_27";
        o.receiveShadow = !transparent;
      });

      // Hide the baked-in driver helmet: it is merged into Object_9
      // (redbull_paint, yellow halves x +/-0.127, y 0.606..0.797,
      // z -0.032..0.088 in model space) with visor decal in Object_21
      // and lower rim in Object_6. The driver-eye camera sits at
      // z ~ -0.08, right behind it, so it filled the centre frame.
      // Drop triangles whose centroid falls in the helmet box; the
      // surrounding cockpit paint, headrest (Object_4, behind) and
      // belts (Object_23, below) stay.
      {
        const rootInv = new T.Matrix4().copy(root.matrixWorld).invert();
        const toRoot = new T.Matrix4(), v3 = new T.Vector3();
        let removed = 0;
        for (const n of ["Object_6", "Object_9", "Object_21"]) {
          const mesh = meshes[n];
          if (!mesh || !mesh.geometry.index) continue;
          const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index.array;
          toRoot.multiplyMatrices(rootInv, mesh.matrixWorld);
          const kept = [];
          for (let i = 0; i < idx.length; i += 3) {
            let cx = 0, cy = 0, cz = 0;
            for (let k = 0; k < 3; k++) {
              v3.fromBufferAttribute(pos, idx[i + k]).applyMatrix4(toRoot);
              cx += v3.x; cy += v3.y; cz += v3.z;
            }
            cx /= 3; cy /= 3; cz /= 3;
            if (Math.abs(cx) <= 0.132 && cy >= 0.595 && cy <= 0.805 && cz >= -0.045 && cz <= 0.105) {
              removed++;
            } else {
              kept.push(idx[i], idx[i + 1], idx[i + 2]);
            }
          }
          geo.setIndex(kept);
        }
        state.helmetTrisRemoved = removed;
      }

      // steering wheel parts are re-parented to the pivot
      state.wheelParts = [];
      for (const n of wheelNames) if (meshes[n]) { pivot.attach(meshes[n]); state.wheelParts.push(n); }
      if (state.wheelParts.length !== wheelNames.length)
        console.warn("RB22 steering wheel parts missing:", wheelNames.filter((n) => !meshes[n]));

      // Procedural gloved hands (the GLB driver has no arms). Parented to the
      // steering pivot so they rotate with the wheel, gripping at 9 and 3
      // o'clock: wheel Object_16 spans x +/-0.134, height 0.491..0.665
      // around pivot [0, 0.578, 0.723], face tilted by the steer axis.
      // Dark glove/suit silhouette with red accent, no external assets.
      {
        const glove = new T.MeshStandardMaterial({ color: 0x14161f, roughness: 0.85, metalness: 0.0 });
        const suit = new T.MeshStandardMaterial({ color: 0x10131d, roughness: 0.92, metalness: 0.0 });
        const accent = new T.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.6, metalness: 0.0 });
        const capsule = (a, b, r, mat) => {
          const va = new T.Vector3(...a), vb = new T.Vector3(...b);
          const dir = vb.clone().sub(va), len = dir.length();
          const m = new T.Mesh(new T.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 10), mat);
          m.position.copy(va).add(vb).multiplyScalar(0.5);
          m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
          m.receiveShadow = true;
          return m;
        };
        state.hands = [];
        for (const side of [1, -1]) {
          const hand = new T.Group();
          hand.name = side > 0 ? "RB22_HandL" : "RB22_HandR";
          const palm = new T.Mesh(new T.SphereGeometry(1, 20, 14), glove);
          palm.scale.set(0.040, 0.054, 0.027);
          palm.position.set(side * 0.132, -0.005, -0.030);
          palm.rotation.x = -0.53;
          palm.receiveShadow = true;
          hand.add(palm);
          // four fingers wrapping over the front of the grip
          for (let i = 0; i < 4; i++) {
            const y = -0.036 + i * 0.024;
            hand.add(capsule([side * 0.110, y, 0.020], [side * 0.150, y - 0.005, -0.014], 0.0105, glove));
          }
          // thumb on the inner face, knuckle accent, forearm to the tub
          hand.add(capsule([side * 0.104, -0.048, -0.036], [side * 0.128, -0.014, 0.006], 0.012, glove));
          const knuckle = new T.Mesh(new T.SphereGeometry(1, 14, 10), accent);
          knuckle.scale.set(0.030, 0.014, 0.012);
          knuckle.position.set(side * 0.138, 0.048, -0.022);
          knuckle.rotation.x = -0.53;
          hand.add(knuckle);
          hand.add(capsule([side * 0.142, -0.042, -0.052], [side * 0.205, -0.230, -0.350], 0.043, suit));
          hand.add(capsule([side * 0.178, -0.060, -0.070], [side * 0.238, -0.235, -0.345], 0.011, accent));
          pivot.add(hand);
          state.hands.push(hand);
        }
      }

      // tyres: split the merged sidewall/hub/disc meshes (Object_11..14)
      // into per-corner groups at the axle centres so they can spin (and
      // the fronts yaw). Triangles are assigned by centroid quadrant in
      // model space; the four clusters are disjoint in the GLB, and the
      // inboard brake-duct/suspension carbon stays static as it should.
      // Rotating the real geometry also rotates the sidewall lettering,
      // which is the visible spin cue from the cockpit.
      state.tyres = tune.tyreCorners.map((c) => {
        const yaw = new T.Group();
        yaw.name = "RB22_TyreYaw";
        yaw.position.set(c.x, c.y, c.z);
        const spin = new T.Group();
        spin.name = "RB22_TyreSpin";
        yaw.add(spin);
        root.add(yaw);
        return { yaw, spin, front: c.front, sx: Math.sign(c.x), sz: Math.sign(c.z) };
      });
      root.updateMatrixWorld(true);
      const toRoot = new T.Matrix4(), rootInv = new T.Matrix4().copy(root.matrixWorld).invert();
      const v3 = new T.Vector3();
      let tyreTris = 0;
      for (const n of ["Object_11", "Object_12", "Object_13", "Object_14"]) {
        const mesh = meshes[n];
        if (!mesh || !mesh.geometry.index) {
          console.warn("RB22 tyre mesh missing/unindexed:", n);
          continue;
        }
        const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index.array;
        toRoot.multiplyMatrices(rootInv, mesh.matrixWorld);
        const buckets = state.tyres.map(() => []);
        for (let i = 0; i < idx.length; i += 3) {
          let cx = 0, cz = 0;
          for (let k = 0; k < 3; k++) {
            v3.fromBufferAttribute(pos, idx[i + k]).applyMatrix4(toRoot);
            cx += v3.x; cz += v3.z;
          }
          const t = state.tyres.findIndex((c) => Math.sign(cx) === c.sx && Math.sign(cz) === c.sz);
          if (t >= 0) buckets[t].push(idx[i], idx[i + 1], idx[i + 2]);
        }
        buckets.forEach((bucket, t) => {
          if (!bucket.length) return;
          tyreTris += bucket.length / 3;
          const sub = geo.clone();
          sub.setIndex(bucket);
          sub.computeBoundingSphere();
          const part = new T.Mesh(sub, mesh.material);
          part.name = n + "_tyre" + t;
          part.castShadow = mesh.castShadow;
          part.receiveShadow = mesh.receiveShadow;
          part.position.copy(mesh.position);
          part.quaternion.copy(mesh.quaternion);
          part.scale.copy(mesh.scale);
          mesh.parent.add(part);
          state.tyres[t].spin.attach(part);
        });
        mesh.parent.remove(mesh);
      }
      state.tyreTris = tyreTris;
      if (!tyreTris) console.warn("RB22 tyres: no triangles split, wheels will not spin");

      // Speed blur overlays (opacity driven in poseTyres): a translucent
      // tread band + red sidewall ring on the yaw group (not spinning), so
      // at speed the tyre reads as smooth blur instead of strobing letters.
      {
        const treadMat = new T.MeshBasicMaterial({
          color: 0x0a0a0c, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide
        });
        const ringMat = new T.MeshBasicMaterial({
          color: 0xc8102e, transparent: true, opacity: 0, depthWrite: false
        });
        state.tyreBlur = { tread: treadMat, ring: ringMat };
        state.tyres.forEach((t, i) => {
          const width = t.front ? 0.35 : 0.41;
          const tread = new T.Mesh(
            new T.CylinderGeometry(tune.tyreRadius + 0.002, tune.tyreRadius + 0.002, width, 40, 1, true),
            treadMat
          );
          tread.name = "RB22_TyreBlur" + i;
          tread.rotation.z = PI / 2;
          tread.renderOrder = 3;
          t.yaw.add(tread);
          const ring = new T.Mesh(new T.TorusGeometry(0.265, 0.016, 8, 44), ringMat);
          ring.name = "RB22_TyreRing" + i;
          ring.rotation.y = PI / 2;
          ring.position.x = t.sx * (width / 2 + 0.002);
          ring.renderOrder = 3;
          t.yaw.add(ring);
        });
      }

      // shift LED strip
      if (meshes.Object_27) {
        const m = meshes.Object_27.material.clone();
        m.emissiveMap = m.map;
        m.emissive = new T.Color(0x22ff66);
        m.emissiveIntensity = 1.0;
        m.color = new T.Color(0x111111);
        m.needsUpdate = true;
        meshes.Object_27.material = m;
        meshes.Object_27.castShadow = false;
        state.ledMat = m;
      }
      // ERS / blue strip
      if (meshes.Object_25) {
        const m = meshes.Object_25.material.clone();
        m.map = null;
        m.color = new T.Color(0x061020);
        m.emissive = new T.Color(0x1a6bff);
        m.emissiveIntensity = 2.0;
        m.needsUpdate = true;
        meshes.Object_25.material = m;
        meshes.Object_25.castShadow = false;
        state.kersMat = m;
      }
      // mirrors: the mirror glass (Object_29) shows the live rear camera,
      // cropped per side; the outboard glass edge (Object_20) stays dark.
      if (meshes.Object_29) {
        const o = meshes.Object_29;
        const g = o.geometry, p = g.attributes.position, uv = g.attributes.uv;
        if (p && uv && world && updRoad && updForest && lightUniforms) {
          const v3 = new T.Vector3();
          o.updateMatrixWorld(true);
          for (let i = 0; i < uv.count; i++) {
            v3.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
            const u0 = uv.getX(i), v0 = uv.getY(i);
            // right side of the car (game +x) shows the rear-right part of the
            // panorama, left side the rear-left part; V is flipped because the
            // render target has v=0 at the bottom.
            uv.setXY(i, v3.x > 0 ? 0.50 - 0.42 * u0 : 0.50 + 0.42 * u0, -v0);
          }
          uv.needsUpdate = true;
          const m = new T.MeshBasicMaterial({ map: mirrorTarget.texture, color: 0xaab6c4, side: T.DoubleSide });
          m.name = "rb22_live_mirror";
          o.material = m;
          o.castShadow = false;
          o.receiveShadow = false;
          state.mirrorReady = true;
        } else {
          const m = o.material.clone();
          m.color.setHex(0x121924);
          m.metalness = 0.92;
          m.roughness = 0.08;
          m.envMapIntensity = 1.3;
          m.needsUpdate = true;
          o.material = m;
        }
      }
      if (meshes.Object_20) {
        const m = meshes.Object_20.material.clone();
        m.map = null;
        m.color.setHex(0x1c2735);
        m.metalness = 0.92;
        m.roughness = 0.08;
        m.envMapIntensity = 1.5;
        m.needsUpdate = true;
        meshes.Object_20.material = m;
      }

      // LCD
      if (meshes.Object_26) {
        meshes.Object_26.material = lcdMat;
        meshes.Object_26.castShadow = false;
        meshes.Object_26.receiveShadow = false;
        meshes.Object_26.renderOrder = 2;
        state.lcdMat = lcdMat;
      }

      state.loaded = true;
      state.loadMs = Math.round(performance.now());
      updateCar2.movingParts = [pivot, ...state.tyres.map((t) => t.spin)];
      globalThis.__rb22Rig = state;
      // prime the display with the current state on the next frame
      state.lcdKey = "";
    }

    function loadError(err) {
      state.loaded = false;
      state.loadError = String(err && err.message || err);
      console.error("RB22 model failed to load:", err);
      let el = document.getElementById("rb22LoadError");
      if (!el) {
        el = document.createElement("div");
        el.id = "rb22LoadError";
        el.style.cssText = "position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:60;" +
          "max-width:min(520px,88vw);padding:12px 16px;border-radius:10px;background:#1a0505e6;" +
          "color:#ffd9d4;font:600 14px/1.45 system-ui,Segoe UI,Arial,sans-serif;text-align:center";
        document.body.appendChild(el);
      }
      el.textContent = "RB22 model (rb22.glb) failed to load: " + state.loadError +
        ". This build must be hosted (GitHub Pages / Vercel) with rb22.glb next to the page — opening the file directly will not work.";
    }

    function boot() {
      try {
        globalThis.__rb22Three = T;
        const gl = globalThis.__rb22GLTF || (globalThis.__rb22GLTF = window.__rb22MakeGLTF());
        const loader = new gl.GLTFLoader();
        // Relative path: works at domain root and under a Pages subpath,
        // and the browser caches rb22.glb across rb22.html / monza.html.
        // One automatic retry with a cache-busting URL: a deploy swap or
        // a dropped connection mid-download otherwise leaves the fallback
        // helmet up for the whole session with no way to recover.
        const attempt = (url) => fetch(url)
          .then((r) => { if (!r.ok) throw new Error("rb22.glb HTTP " + r.status); return r.arrayBuffer(); })
          .then((buf) => new Promise((resolve, reject) => loader.parse(buf, "", resolve, reject)));
        attempt("rb22.glb")
          .catch(() => attempt("rb22.glb?retry=1"))
          .then(onLoaded)
          .catch(loadError);
      } catch (err) {
        loadError(err);
      }
    }

    // ------------------------------------------------------------------ rig API
    function updateCar2(st, rear) {
      poseSteer(st);
      updateDash(st);
      updateLamps(st);
      if (rear) renderMirror(st, rear);
    }
    updateCar2.pose = poseSteer;
    updateCar2.preview = (s) => { poseSteer(s); updateDash(s); };
    updateCar2.setMirrors = () => {};
    updateCar2.movingParts = [];
    updateCar2.step = () => {};
    updateCar2.reset = () => { state.lcdKey = ""; };
    updateCar2.checkpoint = () => () => {};

    boot();
    return updateCar2;
  };
})();
