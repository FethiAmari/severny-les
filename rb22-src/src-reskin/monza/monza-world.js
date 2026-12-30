// Monza golden-hour dressing + lap HUD for the winter engine (minus-34.html).
// Injected as a classic script. Exposes:
//   window.__monzaHud.create()/flash(...)   - lap overlay + wrap fade
//   window.__monzaDress(env)                - procedural scenery builder
// No official logos, trademarks or sponsor marks: all boards are neutral/fictional.
(function () {
  "use strict";

  // ------------------------------------------------------------------ HUD
  const fmtTime = (t) => {
    if (t == null || !isFinite(t)) return "\u2014";
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(3);
  };
  function ensureHud() {
    if (document.getElementById("monzaHud")) return;
    const st = document.createElement("style");
    st.id = "monzaHudStyle";
    st.textContent =
      // Compact lap card: two small rows, never more than ~52vw in portrait.
      "#monzaHud{position:fixed;right:calc(env(safe-area-inset-right,0px) + 8px);top:calc(env(safe-area-inset-top,0px) + 8px);z-index:36;display:none;width:min(52vw,190px);padding:6px 9px 7px;box-sizing:border-box;" +
      "border-radius:9px;background:linear-gradient(160deg,#0a0e16b8,#070a1099);border:1px solid #ffffff17;box-shadow:0 4px 14px #0007;" +
      "color:#f2f4f7;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;pointer-events:none;text-shadow:0 1px 2px #000c;" +
      "backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}" +
      "#monzaHud.on{display:block}" +
      // Base game's top-left elapsed/meters/progress (#distance) duplicates this card in Monza.
      "#note,#distance{display:none!important}" +
      "body.clean #monzaHud{display:none!important}" +
      "#monzaHud .mz-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;white-space:nowrap}" +
      "#monzaHud .mz-lap{font-weight:700;font-size:11px;letter-spacing:.07em;color:#ffcf9e}" +
      "#monzaHud .mz-cur{font-size:17px;font-weight:600;line-height:1.1;letter-spacing:.01em;font-variant-numeric:tabular-nums}" +
      "#monzaHud .mz-sub{display:flex;justify-content:space-between;gap:6px;margin-top:3px;font-size:8.5px;color:#aeb6c2;letter-spacing:.04em;white-space:nowrap}" +
      "#monzaHud .mz-sub b{color:#f4f5f7;font-weight:600;margin-left:2px;font-variant-numeric:tabular-nums}" +
      "#monzaHud .mz-bar{height:2px;margin-top:5px;border-radius:2px;background:#ffffff1c;overflow:hidden}" +
      "#monzaHud .mz-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#d4322c,#ff7a59)}" +
      "#monzaHud[data-state=final] .mz-lap{color:#ffb199}" +
      "@media(max-width:700px){#monzaHud{width:min(54vw,168px);padding:5px 8px 6px}#monzaHud .mz-cur{font-size:15px}#monzaHud .mz-sub{font-size:8px}}" +
      "@media(max-height:500px){#monzaHud{width:min(34vw,170px);top:calc(env(safe-area-inset-top,0px) + 6px);padding:5px 8px 6px}#monzaHud .mz-cur{font-size:15px}#monzaHud .mz-sub{font-size:8px}}" +
      "#monzaFade{position:fixed;inset:0;z-index:34;pointer-events:none;background:radial-gradient(120% 90% at 50% 55%,#101a28f2,#04070df7);opacity:0;transition:opacity .6s ease-out}" +
      "#monzaBanner{position:fixed;left:50%;top:16%;transform:translate(-50%,-50%) scale(.96);z-index:35;pointer-events:none;opacity:0;max-width:92vw;box-sizing:border-box;" +
      "padding:8px 16px;border-radius:999px;background:#0a0e16c4;border:1px solid #ffffff2a;color:#fff;font:700 14px/1 ui-monospace,Consolas,monospace;" +
      "letter-spacing:.12em;text-shadow:0 2px 8px #000;white-space:nowrap}" +
      "#monzaBanner.show{animation:mzBanner 2.2s ease-out forwards}" +
      "@keyframes mzBanner{0%{opacity:0;transform:translate(-50%,-50%) scale(.9)}10%{opacity:1;transform:translate(-50%,-50%) scale(1)}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-56%) scale(1)}}";
    document.head.appendChild(st);
    const wrap = document.createElement("div");
    wrap.id = "monzaHud";
    wrap.innerHTML =
      '<div class="mz-top"><span class="mz-lap" id="mzLap">LAP 1 / 3</span><span class="mz-cur" id="mzCur">0:00.000</span></div>' +
      '<div class="mz-sub"><span>LAST<b id="mzLast">\u2014</b></span><span>BEST<b id="mzBest">\u2014</b></span><span>TOTAL<b id="mzTotal">\u2014</b></span></div>' +
      '<div class="mz-bar"><i id="mzBar"></i></div>';
    document.body.appendChild(wrap);
    const fade = document.createElement("div");
    fade.id = "monzaFade";
    document.body.appendChild(fade);
    const banner = document.createElement("div");
    banner.id = "monzaBanner";
    document.body.appendChild(banner);
    const els = {
      hud: wrap, lap: wrap.querySelector("#mzLap"), cur: wrap.querySelector("#mzCur"),
      last: wrap.querySelector("#mzLast"), best: wrap.querySelector("#mzBest"),
      total: wrap.querySelector("#mzTotal"), bar: wrap.querySelector("#mzBar")
    };
    let lastText = {};
    const put = (key, node, text) => {
      if (lastText[key] === text) return;
      lastText[key] = text;
      node.textContent = text;
    };
    function loop() {
      requestAnimationFrame(loop);
      const c = window.__monzaClock ? window.__monzaClock() : null;
      if (!c || !c.show) {
        if (els.hud.classList.contains("on")) els.hud.classList.remove("on");
        return;
      }
      if (!els.hud.classList.contains("on")) els.hud.classList.add("on");
      els.hud.dataset.state = c.state || "";
      put("lap", els.lap, "LAP " + c.lap + " / " + c.laps);
      put("cur", els.cur, fmtTime(c.cur));
      put("last", els.last, fmtTime(c.last));
      put("best", els.best, fmtTime(c.best));
      put("total", els.total, fmtTime(c.total));
      const frac = Math.max(0, Math.min(1, c.progress || 0));
      if (els.bar) els.bar.style.width = (frac * 100).toFixed(1) + "%";
    }
    requestAnimationFrame(loop);
  }
  const hudApi = {
    create() { ensureHud(); return hudApi; },
    flash(lap, laps, lapTime, final) {
      ensureHud();
      const fade = document.getElementById("monzaFade"), banner = document.getElementById("monzaBanner");
      if (fade && !final) {
        fade.style.transition = "none";
        fade.style.opacity = "0.94";
        void fade.offsetWidth;
        fade.style.transition = "opacity .62s ease-out";
        fade.style.opacity = "0";
      }
      if (banner) {
        banner.textContent = final ? "FINISH" : "LAP " + lap + " / " + laps + "  \xB7  " + fmtTime(lapTime);
        banner.classList.remove("show");
        void banner.offsetWidth;
        banner.classList.add("show");
      }
    }
  };
  window.__monzaHud = hudApi;
  // Golden hour cockpit: dark silhouette, warm rim, bright wheel LCD/LEDs.
  window.__rb22Tune = { hemiIntensity: 0.22, fillIntensity: 0.25, rimIntensity: 0.9, rimColor: 0xffb066, rimPos: [-2.4, 1.2, -2.6], lcdEmissive: 2.6, ledEmissive: 4.2 };

  // ------------------------------------------------------------------ scenery
  window.__monzaDress = function (env) {
    const { T, scene, roadX, roadLevel, roadSurface, roadSlope, monzaRow, monzaGladeWidth, monzaBends, lightUniforms, WORLD_LIGHT } = env;
    const PI = Math.PI, UP = new T.Vector3(0, 1, 0);
    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    const ramp01 = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
    const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    const edgeAt = (s, side) => roadSurface(s, side < 0 ? -0.01 : 0.01).edge;
    // Exact terrain height from the road grid (includes dry grass shoulder, rolling parkland and the cross-slope bank).
    function baseY(s, off) {
      const x = Math.max(-64.9, Math.min(64.9, off));
      return roadSurface(s, x).worldHeight + 0.004;
    }
    function localPose(s, off, y) {
      const k = roadSlope(s);
      return [roadX(s) + off, baseY(s, off) + y, -s, -Math.atan(k)];
    }

    // ---------------- shared unit geometries
    const unitBox = new T.BoxGeometry(1, 1, 1);
    const unitCyl = new T.CylinderGeometry(0.5, 0.5, 1, 10);
    const unitSph = new T.SphereGeometry(0.5, 9, 7);
    const unitCone = new T.CylinderGeometry(0.09, 0.5, 1, 7, 1);
    const unitPlane = new T.PlaneGeometry(1, 1);

    class Builder {
      constructor() {
        this.pos = []; this.nor = []; this.col = []; this.idx = [];
        this.fence = { pos: [], nor: [], uv: [], idx: [] };
        this.signs = [];
      }
      add(geo, matrix, color) {
        const p = geo.attributes.position, n = geo.attributes.normal, index = geo.index;
        const v = new T.Vector3(), nm = new T.Matrix3().getNormalMatrix(matrix);
        const base = this.pos.length / 3;
        const col = typeof color === "function" ? null : color;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(matrix);
          this.pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
          this.nor.push(v.x, v.y, v.z);
          if (col) this.col.push(col[0], col[1], col[2]);
          else { const c = color(i, p); this.col.push(c[0], c[1], c[2]); }
        }
        if (index) for (let i = 0; i < index.count; i++) this.idx.push(base + index.getX(i));
        else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
      }
    }
    const chunks = new Map();
    function chunkAt(s) {
      const key = Math.floor(s / 280);
      let c = chunks.get(key);
      if (!c) { c = { lit: new Builder(), emis: new Builder(), fence: { pos: [], nor: [], uv: [], idx: [] }, signs: [] }; chunks.set(key, c); }
      return c;
    }
    function addGeo(s, target, geo, matrix, color) {
      const c = chunkAt(s);
      (target === "emis" ? c.emis : c.lit).add(geo, matrix, color);
      return c;
    }
    const _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3();
    function matrixAt(px, py, pz, yaw, sx, sy, sz) {
      _q.setFromAxisAngle(UP, yaw);
      return new T.Matrix4().compose(_p.set(px, py, pz), _q, _s.set(sx, sy, sz));
    }
    // y0 = bottom height above local ground
    function box(s, off, y0, w, h, d, color, yawExtra = 0, target = "lit") {
      const [px, py, pz, yaw] = localPose(s, off, y0 + h * 0.5);
      addGeo(s, target, unitBox, matrixAt(px, py, pz, yaw + yawExtra, w, h, d), color);
    }
    function sphere(s, off, y0, w, h, d, color, target = "lit") {
      const [px, py, pz, yaw] = localPose(s, off, y0 + h * 0.5);
      addGeo(s, target, unitSph, matrixAt(px, py, pz, yaw, w, h, d), color);
    }
    function cone(s, off, y0, w, h, d, color) {
      const [px, py, pz, yaw] = localPose(s, off, y0 + h * 0.5);
      addGeo(s, "lit", unitCone, matrixAt(px, py, pz, yaw, w, h, d), color);
    }
    function cyl(s, off, y0, w, h, d, color) {
      const [px, py, pz, yaw] = localPose(s, off, y0 + h * 0.5);
      addGeo(s, "lit", unitCyl, matrixAt(px, py, pz, yaw, w, h, d), color);
    }

    // exclusions (for poplars / masts): {a, b, side, lo, hi} in station / |off|
    const exclusions = [];
    function blocked(s, off) {
      const sd = Math.sign(off) || 1, ab = Math.abs(off);
      for (const e of exclusions) if (s >= e.a && s <= e.b && sd === e.side && ab >= e.lo && ab <= e.hi) return true;
      return false;
    }
    function exclude(a, b, side, lo, hi) { exclusions.push({ a, b, side, lo, hi }); }

    // ---------------- text / textures
    const signSpecs = new Map();
    const texCache = new Map();
    function makeCanvasTex(key) {
      if (texCache.has(key)) return texCache.get(key);
      const spec = signSpecs.get(key);
      const cv = document.createElement("canvas");
      cv.width = spec.cw || 512; cv.height = spec.ch || 128;
      const g = cv.getContext("2d");
      g.fillStyle = spec.bg || "#14181f"; g.fillRect(0, 0, cv.width, cv.height);
      if (spec.stripe) {
        g.fillStyle = spec.stripe;
        g.fillRect(0, 0, cv.width, Math.round(cv.height * 0.11));
        g.fillRect(0, cv.height - Math.round(cv.height * 0.11), cv.width, Math.round(cv.height * 0.11));
      }
      if (spec.border) {
        g.strokeStyle = spec.border; g.lineWidth = Math.max(4, cv.height * 0.045);
        g.strokeRect(g.lineWidth * 0.7, g.lineWidth * 0.7, cv.width - g.lineWidth * 1.4, cv.height - g.lineWidth * 1.4);
      }
      let fs = spec.fs || Math.round(cv.height * 0.58);
      g.font = (spec.font || "italic 900 ") + fs + "px Arial, Helvetica, sans-serif";
      const tw = g.measureText(spec.text).width;
      if (tw > cv.width * 0.86) { fs = Math.floor(fs * cv.width * 0.86 / tw); g.font = (spec.font || "italic 900 ") + fs + "px Arial, Helvetica, sans-serif"; }
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = spec.fg || "#ffffff";
      g.fillText(spec.text, cv.width / 2, cv.height / 2 + (spec.dy || 0));
      const tex = new T.CanvasTexture(cv);
      if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4; tex.needsUpdate = true;
      texCache.set(key, tex);
      return tex;
    }
    function addSign(s, off, yc, w, h, key, spec, yawExtra = 0) {
      if (!signSpecs.has(key)) signSpecs.set(key, spec);
      const [px, py, pz, yaw] = localPose(s, off, yc);
      chunkAt(s).signs.push({ key, matrix: matrixAt(px, py, pz, yaw + yawExtra, w, h, 1), w, h });
    }
    // fence texture (wire grid, alpha cut-out)
    function fenceTexture() {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 64;
      const g = cv.getContext("2d");
      g.clearRect(0, 0, 64, 64);
      g.strokeStyle = "rgba(196,205,216,1)"; g.lineWidth = 2.2;
      const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      for (let i = -64; i <= 128; i += 16) { line(i, 0, i + 64, 64); line(i, 64, i + 64, 0); }
      line(0, 2, 64, 2); line(0, 62, 64, 62); line(2, 0, 2, 64); line(62, 0, 62, 64);
      const tex = new T.CanvasTexture(cv);
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.anisotropy = 4; tex.needsUpdate = true;
      return tex;
    }

    // ---------------- generic structures
    const CONCRETE = [0.115, 0.12, 0.13], CONCRETE2 = [0.20, 0.21, 0.225], STEEL = [0.075, 0.085, 0.10];
    const SEATS = [[0.40, 0.055, 0.045], [0.56, 0.56, 0.54], [0.42, 0.055, 0.05], [0.15, 0.16, 0.18]];

    function stand(a, b, side, innerDist, rows, opts = {}) {
      const tierH = opts.tierH || 0.62, tierD = opts.tierD || 1.15;
      const roofOut = opts.roofOut == null ? 3.2 : opts.roofOut;
      const roofOn = opts.roof !== false;
      const segLen = 12;
      const yRoof = rows * tierH + 3.1;
      let idx = 0;
      for (let s = a; s < b; s += segLen, idx++) {
        const sm = Math.min(b - 0.01, s + segLen * 0.5);
        const len = Math.min(segLen, b - s) - 0.06;
        const edge = edgeAt(sm, side);
        const front = side * (edge + innerDist);
        // tiers
        for (let i = 0; i < rows; i++) {
          const off = front + side * (i + 0.5) * tierD;
          box(sm, off, 0, tierD, (i + 1) * tierH, len, i % 2 ? CONCRETE2 : CONCRETE);
          const seatBase = SEATS[Math.floor(hash(idx * 7.3 + i * 3.1) * SEATS.length)];
          const sc = [seatBase[0] * (0.75 + 0.5 * hash(idx + i * 5.7)), seatBase[1] * (0.75 + 0.5 * hash(idx + i * 5.7)), seatBase[2] * (0.75 + 0.5 * hash(idx + i * 5.7))];
          box(sm, off, (i + 1) * tierH - 0.07, tierD * 0.82, 0.10, len * 0.93, sc);
        }
        // back wall
        const backOff = front + side * (rows * tierD + 0.35);
        box(sm, backOff, 0, 0.55, rows * tierH + 2.3, len, CONCRETE);
        // roof
        if (roofOn) {
          const roofMid = front + side * (rows * tierD * 0.5 - roofOut * 0.32);
          const roofW = rows * tierD + roofOut;
          box(sm, roofMid, yRoof, roofW, 0.34, len + 0.05, STEEL);
          box(sm, front - side * roofOut * 0.86, yRoof - 0.42, 0.30, 0.72, len + 0.06, STEEL);
          // warm underside strip lights
          box(sm, front - side * roofOut * 0.55, yRoof - 0.33, 0.24, 0.10, len * 0.86, [2.3, 1.86, 1.32], 0, "emis");
          // support columns
          box(sm, front - side * roofOut * 0.80, 0, 0.30, yRoof, 0.30, [0.10, 0.11, 0.13]);
        }
      }
      const e0 = edgeAt(Math.min(b, a + 10), side);
      const frontAbs = e0 + innerDist;
      exclude(a - 14, b + 14, side, frontAbs - 1.5, frontAbs + rows * tierD + roofOut + 1.5);
    }

    function pitWall(a, b, offDist) {
      const seg = 12;
      for (let s = a; s < b; s += seg) {
        const sm = Math.min(b - 2, s + seg * 0.5), len = Math.min(seg, b - s) - 0.12;
        const off = offDist + (edgeAt(sm, 1) - edgeAt(a, 1)) * 0.5;
        const abs = edgeAt(sm, 1) + offDist;
        box(sm, abs, 0, 0.30, 1.22, len, [0.34, 0.35, 0.36]);
        box(sm, abs, 1.22, 0.38, 0.08, len, [0.10, 0.11, 0.12]);
      }
      exclude(a - 2, b + 2, 1, edgeAt(a, 1) + offDist - 1.5, edgeAt(a, 1) + offDist + 1.5);
    }

    function pitBuilding(a, b, offDist) {
      const seg = 12, depth = 11.5;
      const doorCols = [[0.34, 0.41, 0.50], [0.46, 0.39, 0.28], [0.20, 0.23, 0.27], [0.40, 0.46, 0.54], [0.50, 0.42, 0.30]];
      let idx = 0;
      for (let s = a; s < b; s += seg, idx++) {
        const sm = s + seg * 0.5, len = seg - 0.08;
        const absFront = edgeAt(sm, 1) + offDist;
        const mid = absFront + depth * 0.5;
        // garage block
        box(sm, mid, 0, depth, 5.0, len, [0.115, 0.12, 0.13]);
        // garage doors (lit) facing the track
        const dc = doorCols[Math.floor(hash(idx * 3.31 + 1.7) * doorCols.length)];
        box(sm, absFront - 0.10, 0.18, 0.14, 3.55, len * 0.78, [dc[0], dc[1], dc[2]], 0, "emis");
        // door frame pillars
        box(sm, absFront - 0.06, 0, 0.34, 5.0, 0.55, [0.06, 0.065, 0.075]);
        box(sm, absFront - 0.06, 4.25, 0.40, 0.75, len, [0.07, 0.075, 0.085]);
        // upper floor
        box(sm, mid + 0.8, 5.0, depth - 2.2, 2.9, len, [0.16, 0.17, 0.185]);
        // continuous window band
        box(sm, absFront + 0.75, 5.75, 0.14, 1.15, len * 0.88, [1.05, 0.86, 0.58], 0, "emis");
        // mullions
        for (const dz of [-3.6, 0, 3.6]) box(sm + dz, absFront + 0.66, 5.6, 0.2, 1.45, 0.18, [0.05, 0.055, 0.065]);
        // roof slab with overhang toward the track
        box(sm, absFront + depth * 0.42, 7.9, depth + 4.6, 0.38, len + 0.06, [0.07, 0.075, 0.085]);
        // eave light strip
        box(sm, absFront - 1.5, 7.78, 0.22, 0.12, len * 0.84, [2.2, 1.86, 1.38], 0, "emis");
        // roof plant / sign wall
        box(sm, mid + 2.5, 8.28, 3.6, 0.7, len * 0.5, [0.085, 0.09, 0.10]);
      }
      exclude(a - 8, b + 8, 1, edgeAt(a, 1) + offDist - 3.5, edgeAt(a, 1) + offDist + depth + 3.5);
    }

    function distanceBoard(s, side, text) {
      const offAbs = edgeAt(s, side) + 3.4;
      const off = side * offAbs;
      box(s - 0.62, off, 0, 0.11, 2.15, 0.11, [0.13, 0.14, 0.16]);
      box(s + 0.62, off, 0, 0.11, 2.15, 0.11, [0.13, 0.14, 0.16]);
      box(s, off, 1.78, 2.06, 1.50, 0.10, [0.07, 0.08, 0.09]);
      addSign(s, off, 2.55, 1.94, 1.38, "dist:" + text, { text, bg: "#f2f1ec", fg: "#111418", border: "#c2221d", font: "900 ", cw: 384, ch: 256, fs: 150, dy: 4 });
    }
    function sponsorStrip(s, side, text, bg, fg, w = 9.0, h = 1.30, elevation = 1.1, offAbsExtra = 0) {
      const offAbs = edgeAt(s, side) + offAbsExtra;
      addSign(s, side * offAbs, elevation, w, h, "sp:" + text + bg, { text, bg, fg, font: "italic 900 ", cw: 768, ch: 128, fs: 82 });
    }
    function rearBoard(s, side, text, bg, fg, offAbs, w = 10, h = 1.6, elevation = 2.4) {
      addSign(s, side * offAbs, elevation, w, h, "sp:" + text + bg, { text, bg, fg, font: "italic 900 ", cw: 768, ch: 128, fs: 82 });
    }

    function fenceRun(side, a, b, offDist, height = 5.0, posts = true) {
      const step = 3.2;
      for (let s = a; s < b; s += step) {
        const s1 = Math.min(b, s + step), sm = (s + s1) * 0.5;
        const c = chunkAt(sm), fb = c.fence;
        const pa = localPose(s, side * (edgeAt(s, side) + offDist), 0);
        const pb = localPose(s1, side * (edgeAt(s1, side) + offDist), 0);
        const base = fb.pos.length / 3;
        fb.pos.push(pa[0], pa[1] - 0.06, pa[2], pa[0], pa[1] + height, pa[2], pb[0], pb[1] - 0.06, pb[2], pb[0], pb[1] + height, pb[2]);
        const k = roadSlope(sm), inv = 1 / Math.hypot(1, k), nx = side * inv, nz = side * k * inv;
        fb.nor.push(nx, 0.05, nz, nx, 0.05, nz, nx, 0.05, nz, nx, 0.05, nz);
        const u0 = s / 2.2, u1 = s1 / 2.2, v1 = height / 2.2;
        fb.uv.push(u0, 0, u0, v1, u1, 0, u1, v1);
        fb.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        if (posts) {
          box(s, side * (edgeAt(s, side) + offDist), 0, 0.10, height + 0.2, 0.10, [0.10, 0.11, 0.13]);
          box(sm, side * (edgeAt(sm, side) + offDist), height - 0.02, 0.07, 0.09, s1 - s + 0.06, [0.13, 0.14, 0.16]);
        }
      }
      exclude(a - 2, b + 2, side, edgeAt(a, side) + offDist - 1.0, edgeAt(a, side) + offDist + 1.0);
    }

    function tyreWall(side, a, b, offDist) {
      for (let s = a; s <= b; s += 1.02) {
        const off = side * (edgeAt(s, side) + offDist);
        box(s, off, 0, 0.80, 0.78, 1.04, [0.032, 0.034, 0.040]);
        const red = Math.floor((s - a) / 2.55) % 2 === 0;
        box(s, off, 0.78, 0.84, 0.11, 1.06, red ? [0.50, 0.055, 0.045] : [0.60, 0.60, 0.58]);
      }
      exclude(a - 2, b + 2, side, edgeAt(a, side) + offDist - 1.2, edgeAt(a, side) + offDist + 1.4);
    }

    function armcoRun(side, a, b, dist = 1.95) {
      for (let s = a; s < b; s += 6) {
        const s1 = Math.min(b, s + 6), sm = (s + s1) * 0.5;
        const e0 = edgeAt(s, side), em = edgeAt(sm, side), e1 = edgeAt(s1, side);
        box(s, side * (e0 + dist + 0.05), 0, 0.13, 0.80, 0.14, [0.15, 0.16, 0.18]);
        box(sm, side * (em + dist), 0.47, 0.08, 0.34, s1 - s + 0.05, [0.43, 0.45, 0.47]);
        box(sm, side * (em + dist + 0.02), 0.46, 0.11, 0.05, s1 - s + 0.05, [0.62, 0.64, 0.66]);
        if (s1 - s > 2) box(sm, side * (em + dist), 0.20, 0.05, 0.12, s1 - s + 0.05, [0.20, 0.21, 0.23]);
      }
    }

    function marshalPost(s, side) {
      const offAbs = edgeAt(s, side) + 7.4;
      const off = side * offAbs;
      box(s, off, 0, 2.3, 2.5, 2.4, [0.25, 0.26, 0.27]);
      box(s, off, 2.5, 2.75, 0.18, 2.85, [0.065, 0.07, 0.08]);
      // window toward the track
      box(s, off - side * 1.16, 1.15, 0.08, 0.72, 1.35, [1.35, 0.72, 0.22], 0, "emis");
      // orange flashing beacon on a short mast
      cyl(s, off, 2.68, 0.07, 2.2, 0.07, [0.12, 0.13, 0.15]);
      sphere(s, off, 4.78, 0.34, 0.34, 0.34, [2.6, 1.15, 0.28], "emis");
      exclude(s - 3, s + 3, side, offAbs - 2.2, offAbs + 2.2);
    }

    function mast(s, side, h = 15.5) {
      let offAbs = edgeAt(s, side) + 11.5;
      if (blocked(s, side * offAbs)) offAbs = edgeAt(s, side) + 17.5;
      if (blocked(s, side * offAbs)) offAbs = edgeAt(s, side) + 24.0;
      const off = side * offAbs;
      cyl(s, off, 0, 0.42, h, 0.42, [0.085, 0.095, 0.11]);
      cyl(s, off, 0, 0.8, 1.2, 0.8, [0.16, 0.17, 0.19]);
      // head frame spans along the track (local z)
      box(s, off, h - 0.05, 0.9, 0.26, 3.8, [0.07, 0.08, 0.095]);
      // lamp panels sit on the track-facing side of the frame
      const [px, py, pz, yaw] = localPose(s, off, h - 0.42);
      const alongX = Math.sin(yaw), alongZ = Math.cos(yaw);     // local +z in world
      const towardX = Math.cos(yaw) * (-side), towardZ = -Math.sin(yaw) * (-side); // local -side*x
      for (let i = 0; i < 5; i++) {
        const dxi = (i - 2) * 0.66;
        addGeo(s, "emis", unitBox,
          matrixAt(px + alongX * dxi + towardX * 0.30, py, pz + alongZ * dxi + towardZ * 0.30, yaw, 0.52, 0.32, 0.42),
          [0.55, 0.42, 0.28]);
      }
      exclude(s - 2, s + 2, side, offAbs - 1.6, offAbs + 1.6);
    }

    function poplar(s, side, offAbs, h = 13) {
      const off = side * offAbs;
      const g = hash(s * 0.731 + offAbs * 1.37);
      const g2 = hash(s * 1.913 + side * 7.7);
      const trunkH = h * 0.34;
      cyl(s, off, 0, 0.36, trunkH, 0.36, [0.075, 0.060, 0.045]);
      const tint = 0.72 + 0.56 * g2;
      const leaf = [0.055 * tint, 0.110 * tint, 0.040 * tint];
      const leaf2 = [0.070 * tint, 0.130 * tint, 0.045 * tint];
      const w = h * (0.17 + 0.05 * g);
      cone(s, off + (g - 0.5) * 0.4, h * 0.16, w, h * 0.56, w, leaf);
      cone(s, off + (g2 - 0.5) * 0.5, h * 0.36, w * 0.88, h * 0.50, w * 0.88, leaf2);
      cone(s, off + (g - 0.5) * -0.3, h * 0.56, w * 0.62, h * 0.46, w * 0.62, leaf);
    }

    function gantry(s, text) {
      const e = edgeAt(s, 1);
      const hw = e + 2.9;
      for (const side of [-1, 1]) {
        box(s, side * hw, 0, 0.72, 7.9, 0.78, [0.075, 0.085, 0.10]);
        box(s, side * hw, 0, 1.25, 0.42, 1.30, [0.13, 0.14, 0.16]);
        // base chevrons (red/white) on tower
        for (let i = 0; i < 5; i++) box(s + 0.42, side * hw, 0.5 + i * 0.62, 0.06, 0.32, 0.86, i % 2 ? [0.62, 0.62, 0.60] : [0.50, 0.055, 0.045]);
      }
      // truss chords
      box(s, 0, 6.15, hw * 2 + 0.8, 0.34, 0.62, [0.07, 0.08, 0.095]);
      box(s, 0, 7.75, hw * 2 + 0.8, 0.30, 0.62, [0.07, 0.08, 0.095]);
      for (let x = -hw + 1.2; x < hw; x += 1.5) box(s, x, 6.25, 0.13, 1.55, 0.34, [0.09, 0.10, 0.12]);
      // sign board facing approaching cars (+z)
      addSign(s + 0.46, 0, 7.05, 6.8, 1.55, "gantry:" + text, { text, bg: "#8f1712", fg: "#f6f2ea", stripe: "#f1ece2", font: "italic 900 ", cw: 768, ch: 176, fs: 110, dy: 2 });
      // starting lights: five pods with red lamps
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 1.05;
        box(s + 0.2, x, 5.55, 0.52, 0.62, 0.34, [0.035, 0.035, 0.04]);
        for (let r = 0; r < 2; r++) {
          const [px, py, pz, yaw] = localPose(s + 0.39, x, 5.95 - r * 0.32);
          addGeo(s, "emis", unitSph, matrixAt(px, py, pz, yaw, 0.24, 0.24, 0.16), [3.6, 0.16, 0.10]);
        }
      }
      exclude(s - 2, s + 2, -1, hw - 1, hw + 1);
      exclude(s - 2, s + 2, 1, hw - 1, hw + 1);
    }

    function bridge(s, text) {
      const e = edgeAt(s, 1), hw = e + 4.0;
      for (const side of [-1, 1]) {
        // stair towers
        box(s, side * hw, 0, 2.6, 8.2, 3.4, [0.095, 0.10, 0.12]);
        box(s, side * hw, 8.2, 3.0, 0.25, 3.8, [0.06, 0.065, 0.08]);
        // stair lights
        box(s + 1.72, side * hw, 3.8, 1.4, 0.16, 0.10, [1.9, 1.45, 0.9], 0, "emis");
      }
      // deck: two chords + vertical posts
      box(s, 0, 6.05, hw * 2, 0.42, 1.45, [0.07, 0.08, 0.10]);
      box(s, 0, 8.05, hw * 2, 0.34, 1.45, [0.07, 0.08, 0.10]);
      for (let x = -hw + 1.0; x <= hw - 1.0; x += 1.6) box(s, x, 6.45, 0.14, 1.62, 1.10, [0.085, 0.095, 0.115]);
      // underside light strips
      for (const x of [-hw * 0.45, hw * 0.45]) box(s, x, 5.92, 2.6, 0.10, 0.30, [2.1, 1.72, 1.2], 0, "emis");
      // bridge name board facing approaching cars
      addSign(s + 0.76, 0, 7.08, 7.0, 1.25, "bridge:" + text, { text, bg: "#10202e", fg: "#eef2f5", stripe: "#c2221d", font: "italic 900 ", cw: 768, ch: 144, fs: 86, dy: 2 });
      exclude(s - 3, s + 3, -1, hw - 2, hw + 2);
      exclude(s - 3, s + 3, 1, hw - 2, hw + 2);
    }

    // =====================================================================
    //  Scene layout (station metres along the corridor)
    // =====================================================================
    const GANTRY_S = 24;

    // --- start/finish & pit complex (right side, +1)
    gantry(GANTRY_S, "MONZA");
    pitWall(18, 592, 3.95);
    pitBuilding(30, 590, 10.2);
    stand(52, 556, -1, 4.0, 10, { tierH: 0.62, tierD: 1.15, roofOut: 3.5 });
    stand(130, 468, 1, 26.8, 7, { tierH: 0.60, tierD: 1.1, roofOut: 2.8 });
    fenceRun(-1, 40, 566, 2.25, 4.6);
    // sponsor boards on the pit wall (facing the track, -x)
    {
      const wallAds = [
        ["VELOCE", "#b3161b", "#f7f2e8"], ["NORD MOTORI", "#12233a", "#f2f4f7"], ["TRE LAGHI", "#0d4f52", "#f0f5f2"],
        ["ACQUA", "#e3e5e4", "#10202c"], ["ROSSO CORSA", "#7d1111", "#f4efe2"], ["GRIGIO", "#1b1e22", "#e8b93a"],
        ["LINEA", "#dfe2e5", "#12161c"], ["LOMBARDIA", "#0f3d2a", "#f1f4ee"], ["SCUDERIA", "#9d1414", "#f5f0e4"]
      ];
      let k = 0;
      for (let s = 76; s < 560; s += 62) {
        const [t, bg, fg] = wallAds[k++ % wallAds.length];
        const offAbs = edgeAt(s, 1) + 3.74;
        addSign(s, offAbs, 0.74, 8.4, 0.86, "sp:" + t + bg, { text: t, bg, fg, font: "italic 900 ", cw: 768, ch: 96, fs: 66 }, -PI / 2);
      }
    }
    // rooftop boards on the pit building (facing track)
    {
      const roofAds = [["VELOCE", "#b3161b", "#f7f2e8"], ["NORD MOTORI", "#12233a", "#f2f4f7"], ["ACQUA", "#dfe3e4", "#10202c"], ["TRE LAGHI", "#0d4f52", "#f0f5f2"]];
      let k = 0;
      for (let s = 90; s < 560; s += 118) {
        const [t, bg, fg] = roofAds[k++ % roofAds.length];
        addSign(s, edgeAt(s, 1) + 10.2 - 0.55, 8.95, 10.5, 1.4, "sp:" + t + bg + "roof", { text: t, bg, fg, font: "italic 900 ", cw: 768, ch: 112, fs: 76 }, -PI / 2);
      }
    }
    // giant neutral boards on the left grandstand roof edge, facing the track
    {
      const backAds = [["MONZA", "#8f1712", "#f6f2ea"], ["VELOCE", "#12233a", "#f2f4f7"], ["TRE LAGHI", "#0d4f52", "#f0f5f2"], ["ROSSO", "#7d1111", "#f4efe2"]];
      let k = 0;
      for (let s = 96; s < 540; s += 112) {
        const [t, bg, fg] = backAds[k++ % backAds.length];
        if (t === "MONZA" && k > 1) continue;
        addSign(s, -(edgeAt(s, -1) + 4.0 + 2.0), 9.45, 11, 1.5, "sp:" + t + bg + "L", { text: t, bg, fg, font: "italic 900 ", cw: 768, ch: 104, fs: 72 }, PI / 2);
      }
    }

    // --- Rettifilo (600..680)
    distanceBoard(330, 1, "300");
    distanceBoard(428, 1, "200");
    distanceBoard(528, 1, "100");
    tyreWall(-1, 582, 702, 7.6);
    tyreWall(1, 582, 702, 7.6);
    fenceRun(-1, 574, 710, 9.6, 5.0);
    fenceRun(1, 574, 710, 9.6, 5.0);
    stand(646, 704, 1, 12.2, 5, { tierH: 0.6, tierD: 1.1, roofOut: 2.6 });
    marshalPost(566, -1);
    marshalPost(712, 1);

    // --- Curva Grande (1000..1320, right; gravel/tyres outside = left)
    tyreWall(-1, 1000, 1336, 8.8);
    fenceRun(-1, 994, 1346, 10.8, 5.2);
    stand(1034, 1290, -1, 14.8, 8, { tierH: 0.62, tierD: 1.15, roofOut: 3.0 });
    marshalPost(990, 1);

    // --- Roggia (1480..1564)
    distanceBoard(1318, 1, "200");
    distanceBoard(1418, 1, "100");
    tyreWall(-1, 1462, 1582, 7.4);
    tyreWall(1, 1462, 1582, 7.4);
    fenceRun(-1, 1454, 1590, 9.3, 5.0);
    fenceRun(1, 1454, 1590, 9.3, 5.0);
    marshalPost(1608, 1);

    // --- Lesmo 1 & 2 (1760..2090, right; outside = left)
    distanceBoard(1548, 1, "200");
    distanceBoard(1652, 1, "100");
    tyreWall(-1, 1752, 2108, 8.9);
    fenceRun(-1, 1744, 2118, 10.9, 5.2);
    stand(1786, 1970, -1, 14.6, 7, { tierH: 0.62, tierD: 1.12, roofOut: 3.0 });
    marshalPost(1724, 1);
    marshalPost(2124, 1);

    // --- Ascari (2600..2742)
    distanceBoard(2318, 1, "300");
    distanceBoard(2418, 1, "200");
    distanceBoard(2516, 1, "100");
    tyreWall(-1, 2580, 2772, 7.3);
    tyreWall(1, 2580, 2772, 7.3);
    fenceRun(-1, 2572, 2782, 9.2, 5.0);
    fenceRun(1, 2572, 2782, 9.2, 5.0);
    stand(2618, 2726, -1, 11.4, 5, { tierH: 0.6, tierD: 1.1, roofOut: 2.6 });
    marshalPost(2562, -1);
    marshalPost(2790, 1);

    // --- Parabolica (3680..4030, right; outside = left)
    distanceBoard(3510, 1, "200");
    distanceBoard(3614, 1, "100");
    tyreWall(-1, 3650, 4076, 11.8);
    fenceRun(-1, 3640, 4088, 13.9, 5.4);
    stand(3740, 4006, -1, 20.0, 9, { tierH: 0.62, tierD: 1.16, roofOut: 3.4 });
    stand(3800, 3924, 1, 10.6, 5, { tierH: 0.6, tierD: 1.1, roofOut: 2.6 });
    marshalPost(3602, 1);
    marshalPost(4096, 1);

    // --- pedestrian bridge over the back straight
    bridge(4690, "AUTODROMO");

    // --- Armco on straights / gaps without gravel
    for (let s = -110; s < env.worldEnd - 40; s += 6) {
      const r = monzaRow(s);
      for (const side of [-1, 1]) {
        if (s > 6 && s < 604 && side === 1) continue;              // pit wall
        if (side === 1 && s > 580 && s < 706) continue;             // Rettifilo gravel
        if (s > 1454 && s < 1590) continue;                         // Roggia gravel
        if (s > 2566 && s < 2788) continue;                         // Ascari gravel
        const g = side < 0 ? r.gl : r.gr;
        if (g > 0.25) continue;
        armcoRun(side, s, Math.min(s + 6, env.worldEnd - 40), 1.55);
      }
    }

    // --- marshal posts along the straights
    for (const [s, side] of [[250, -1], [860, 1], [1240, -1], [1660, -1], [2260, 1], [2420, -1], [2900, 1], [3250, -1], [3480, 1], [4300, 1], [4540, -1], [4900, 1]]) marshalPost(s, side);

    // --- tall floodlight masts around the park
    for (const [s, side, h] of [[20, 1, 17], [150, -1, 16], [440, -1, 16], [600, 1, 16], [970, 1, 15.5], [1290, 1, 15.5], [1440, -1, 15.5], [1640, 1, 15.5], [1960, 1, 15.5], [2150, -1, 15.5], [2360, 1, 15.5], [2790, -1, 15.5], [3040, 1, 15.5], [3320, -1, 15.5], [3560, 1, 15.5], [3660, -1, 16], [4100, -1, 16], [4340, 1, 15.5], [4580, -1, 15.5], [4880, 1, 15.5]]) mast(s, side, h);

    // --- Lombardy poplars in the open park glades
    for (const [ga, gb, gside, gw] of env.monzaGlades) {
      for (const side of gside === 0 ? [-1, 1] : [gside]) {
        for (let s = ga + 10; s < gb - 10; s += 8.2) {
          for (let row = 0; row < 3; row++) {
            const h1 = hash(s * 0.37 + row * 17.3 + side * 5.1);
            if (h1 < 0.30) continue;
            const gap = monzaGladeWidth(s, side);
            const offAbs = edgeAt(s, side) + 11.5 + row * 6.0 + (h1 - 0.5) * 3.2;
            if (offAbs > edgeAt(s, side) + gap + 1.5) continue;
            if (blocked(s, side * offAbs)) continue;
            if (Math.abs(s - GANTRY_S) < 10) continue;
            poplar(s + (h1 - 0.4) * 2.5, side, offAbs, 10.5 + hash(s * 1.7 + row * 3.3 + side) * 6.5);
          }
        }
      }
    }

    // =====================================================================
    //  Build merged chunk meshes
    // =====================================================================
    const LIT_VERT = `attribute vec3 color;
varying vec3 vP, vN, vC;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = color;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
    const LIT_FRAG = `${WORLD_LIGHT}
varying vec3 vP, vN, vC;
void main(){
  vec3 n = normalize(vN);
  vec3 lit = vC * (vec3(0.14, 0.10, 0.06) + winterLight(vP, n));
  gl_FragColor = vec4(winterFog(lit, vP), 1.0);
  #include <colorspace_fragment>
}`;
    const EMIS_FRAG = `${WORLD_LIGHT}
varying vec3 vP, vN, vC;
void main(){
  gl_FragColor = vec4(winterFog(vC, vP), 1.0);
  #include <colorspace_fragment>
}`;
    const SIGN_VERT = `varying vec3 vP; varying vec2 vUv;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vP = wp.xyz; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
    const SIGN_FRAG = `${WORLD_LIGHT}
uniform sampler2D signMap;
varying vec3 vP; varying vec2 vUv;
void main(){
  vec4 t = texture2D(signMap, vUv);
  vec3 lit = t.rgb * (0.92 + 0.22 * clamp(winterLight(vP, vec3(0.0, 0.1, 1.0)).g, 0.0, 1.6));
  gl_FragColor = vec4(winterFog(lit, vP), 1.0);
  #include <colorspace_fragment>
}`;
    const FENCE_VERT = `varying vec3 vP, vN; varying vec2 vUv;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
    const FENCE_FRAG = `${WORLD_LIGHT}
uniform sampler2D fenceMap;
varying vec3 vP, vN; varying vec2 vUv;
void main(){
  vec4 t = texture2D(fenceMap, vUv);
  if (t.a < 0.30) discard;
  vec3 n = normalize(vN);
  vec3 lit = t.rgb * (0.20 + 0.85 * winterLight(vP, n));
  gl_FragColor = vec4(winterFog(lit, vP), 1.0);
  #include <colorspace_fragment>
}`;
    const matLit = new T.ShaderMaterial({ uniforms: { ...lightUniforms }, vertexShader: LIT_VERT, fragmentShader: LIT_FRAG });
    matLit.name = "Monza structures and garlands";
    const matEmis = new T.ShaderMaterial({ uniforms: { ...lightUniforms }, vertexShader: LIT_VERT, fragmentShader: EMIS_FRAG });
    matEmis.name = "Monza lit windows and beacons";
    const matFence = new T.ShaderMaterial({ uniforms: { ...lightUniforms, fenceMap: { value: fenceTexture() } }, vertexShader: FENCE_VERT, fragmentShader: FENCE_FRAG, side: T.DoubleSide });
    matFence.name = "Monza catch fencing";
    const signMats = new Map();
    function signMat(key) {
      let m = signMats.get(key);
      if (!m) {
        m = new T.ShaderMaterial({ uniforms: { ...lightUniforms, signMap: { value: makeCanvasTex(key) } }, vertexShader: SIGN_VERT, fragmentShader: SIGN_FRAG, side: T.DoubleSide });
        m.name = "Monza board " + key;
        signMats.set(key, m);
      }
      return m;
    }

    let meshes = 0;
    function buildMerged(b, mat, name) {
      if (!b.pos.length) return null;
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute("normal", new T.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute("color", new T.Float32BufferAttribute(b.col, 3));
      geo.setIndex(b.idx);
      geo.computeBoundingSphere();
      const mesh = new T.Mesh(geo, mat);
      mesh.name = name;
      scene.add(mesh);
      meshes++;
      return mesh;
    }
    for (const [key, b] of chunks) {
      buildMerged(b.lit, matLit, "Monza dressing " + key);
      buildMerged(b.emis, matEmis, "Monza lights " + key);
      const fb = b.fence;
      if (fb.pos.length) {
        const geo = new T.BufferGeometry();
        geo.setAttribute("position", new T.Float32BufferAttribute(fb.pos, 3));
        geo.setAttribute("normal", new T.Float32BufferAttribute(fb.nor, 3));
        geo.setAttribute("uv", new T.Float32BufferAttribute(fb.uv, 2));
        geo.setIndex(fb.idx);
        geo.computeBoundingSphere();
        const mesh = new T.Mesh(geo, matFence);
        mesh.name = "Monza catch fence " + key;
        scene.add(mesh);
        meshes++;
      }
      for (const sg of b.signs) {
        const mesh = new T.Mesh(unitPlane, signMat(sg.key));
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(sg.matrix);
        mesh.matrixWorldNeedsUpdate = true;
        mesh.name = "Monza board " + sg.key;
        scene.add(mesh);
        meshes++;
      }
    }
    return { meshes, chunks: chunks.size, textures: texCache.size };
  };
})();
