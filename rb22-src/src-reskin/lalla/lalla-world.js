// Lalla Setti normal-road dressing + HUD for the winter engine (minus-34.html).
// Injected as a classic script. Exposes:
//   window.__lallaHud.create()/flash(...)   - lap overlay + wrap fade
//   window.__lallaDress(env)                - procedural scenery builder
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
    if (document.getElementById("lallaHud")) return;
    const st = document.createElement("style");
    st.id = "lallaHudStyle";
    st.textContent =
      // Compact lap card: two small rows, never more than ~52vw in portrait.
      "#lallaHud{position:fixed;right:calc(env(safe-area-inset-right,0px) + 8px);top:calc(env(safe-area-inset-top,0px) + 8px);z-index:36;display:none;width:min(52vw,190px);padding:6px 9px 7px;box-sizing:border-box;" +
      "border-radius:9px;background:linear-gradient(160deg,#0a0e16b8,#070a1099);border:1px solid #ffffff17;box-shadow:0 4px 14px #0007;" +
      "color:#f2f4f7;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;pointer-events:none;text-shadow:0 1px 2px #000c;" +
      "backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}" +
      "#lallaHud.on{display:block}" +
      // Base game's top-left elapsed/meters/progress (#distance) duplicates this card in Lalla.
      "#note,#distance{display:none!important}" +
      "body.clean #lallaHud{display:none!important}" +
      "#lallaHud .mz-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;white-space:nowrap}" +
      "#lallaHud .mz-lap{font-weight:700;font-size:11px;letter-spacing:.07em;color:#ffcf9e}" +
      "#lallaHud .mz-cur{font-size:17px;font-weight:600;line-height:1.1;letter-spacing:.01em;font-variant-numeric:tabular-nums}" +
      "#lallaHud .mz-sub{display:flex;justify-content:space-between;gap:6px;margin-top:3px;font-size:8.5px;color:#aeb6c2;letter-spacing:.04em;white-space:nowrap}" +
      "#lallaHud .mz-sub b{color:#f4f5f7;font-weight:600;margin-left:2px;font-variant-numeric:tabular-nums}" +
      "#lallaHud .mz-bar{height:2px;margin-top:5px;border-radius:2px;background:#ffffff1c;overflow:hidden}" +
      "#lallaHud .mz-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#d4322c,#ff7a59)}" +
      "#lallaHud[data-state=final] .mz-lap{color:#ffb199}" +
      "@media(max-width:700px){#lallaHud{width:min(54vw,168px);padding:5px 8px 6px}#lallaHud .mz-cur{font-size:15px}#lallaHud .mz-sub{font-size:8px}}" +
      "@media(max-height:500px){#lallaHud{width:min(34vw,170px);top:calc(env(safe-area-inset-top,0px) + 6px);padding:5px 8px 6px}#lallaHud .mz-cur{font-size:15px}#lallaHud .mz-sub{font-size:8px}}" +
      "#lallaFade{position:fixed;inset:0;z-index:34;pointer-events:none;background:radial-gradient(120% 90% at 50% 55%,#101a28f2,#04070df7);opacity:0;transition:opacity .6s ease-out}" +
      "#lallaBanner{position:fixed;left:50%;top:16%;transform:translate(-50%,-50%) scale(.96);z-index:35;pointer-events:none;opacity:0;max-width:92vw;box-sizing:border-box;" +
      "padding:8px 16px;border-radius:999px;background:#0a0e16c4;border:1px solid #ffffff2a;color:#fff;font:700 14px/1 ui-monospace,Consolas,monospace;" +
      "letter-spacing:.12em;text-shadow:0 2px 8px #000;white-space:nowrap}" +
      "#lallaBanner.show{animation:mzBanner 2.2s ease-out forwards}" +
      "@keyframes mzBanner{0%{opacity:0;transform:translate(-50%,-50%) scale(.9)}10%{opacity:1;transform:translate(-50%,-50%) scale(1)}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-56%) scale(1)}}" +
      "#lallaDriftPill{position:fixed;left:50%;bottom:18%;transform:translateX(-50%);z-index:36;display:none;padding:7px 22px;border-radius:999px;" +
      "background:linear-gradient(160deg,#ff7a2fd9,#d4322cd9);border:1px solid #ffd9b0;color:#fff;font:800 20px/1 ui-monospace,Consolas,monospace;" +
      "letter-spacing:.28em;text-shadow:0 2px 6px #0009;pointer-events:none;box-shadow:0 6px 22px #0008}" +
      "#lallaDriftPill.on{display:block}" +
      "#lallaDriftHint{position:fixed;left:50%;bottom:11%;transform:translateX(-50%);z-index:36;display:none;max-width:94vw;box-sizing:border-box;" +
      "padding:8px 16px;border-radius:999px;background:#0a0e16c4;border:1px solid #ffffff2a;color:#ffe2c4;" +
      "font:700 14px/1.3 ui-monospace,Consolas,monospace;letter-spacing:.04em;text-align:center;pointer-events:none;text-shadow:0 2px 8px #000}" +
      "#lallaDriftHint.on{display:block}";
    document.head.appendChild(st);
    const wrap = document.createElement("div");
    wrap.id = "lallaHud";
    wrap.innerHTML =
      '<div class="mz-top"><span class="mz-lap" id="mzLap">LALLA SETTI</span><span class="mz-cur" id="mzCur">0:00.000</span></div>' +
      '<div class="mz-sub"><span>SECTOR<b id="mzLast">\u2014</b></span><span>BEST<b id="mzBest">\u2014</b></span><span>TOTAL<b id="mzTotal">\u2014</b></span></div>' +
      '<div class="mz-bar"><i id="mzBar"></i></div>';
    document.body.appendChild(wrap);
    const fade = document.createElement("div");
    fade.id = "lallaFade";
    document.body.appendChild(fade);
    const banner = document.createElement("div");
    banner.id = "lallaBanner";
    document.body.appendChild(banner);
    const driftPill = document.createElement("div");
    driftPill.id = "lallaDriftPill";
    driftPill.textContent = "DRIFT";
    document.body.appendChild(driftPill);
    const driftHint = document.createElement("div");
    driftHint.id = "lallaDriftHint";
    driftHint.textContent = "Steer + Space + W gas to drift \u2014 hold Space to keep drifting";
    const rotateHint = document.createElement("div");
    rotateHint.id = "lallaDriftHint";
    rotateHint.textContent = "Rotate phone to landscape for a wider view";
    document.body.appendChild(rotateHint);
    document.body.appendChild(driftHint);
    let hintStart = 0, hintDone = false;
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
      const c = window.__lallaClock ? window.__lallaClock() : null;
      if (!c || !c.show) {
        if (els.hud.classList.contains("on")) els.hud.classList.remove("on");
        driftPill.classList.remove("on");
        driftHint.classList.remove("on");
        rotateHint.classList.remove("on");
        return;
      }
      rotateHint.classList.toggle("on", window.innerHeight > window.innerWidth);
      const drifting = !!window.__lallaDriftActive;
      driftPill.classList.toggle("on", drifting);
      if (!hintStart) hintStart = performance.now();
      if (drifting) hintDone = true;
      driftHint.classList.toggle("on", !hintDone && performance.now() - hintStart < 14000);
      if (!els.hud.classList.contains("on")) els.hud.classList.add("on");
      els.hud.dataset.state = c.state || "";
      put("lap", els.lap, window.__lallaDriftActive ? "DRIFT" : "ROAD " + Math.round((c.progress || 0) * 100) + "%");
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
      const fade = document.getElementById("lallaFade"), banner = document.getElementById("lallaBanner");
      if (fade && !final) {
        fade.style.transition = "none";
        fade.style.opacity = "0.94";
        void fade.offsetWidth;
        fade.style.transition = "opacity .62s ease-out";
        fade.style.opacity = "0";
      }
      if (banner) {
        banner.textContent = "FINISH  \xB7  " + fmtTime(lapTime);
        banner.classList.remove("show");
        void banner.offsetWidth;
        banner.classList.add("show");
      }
    }
  };
  window.__lallaHud = hudApi;

  // ------------------------------------------------------------------ drift assist setting
  // Default ON; persisted in localStorage. Row is FIRST child of pause
  // #preferences (directly under Cockpit anti-aliasing, above Controls),
  // styled like Manual shifting. The pause menu DOM is rebuilt by the engine
  // after this script runs, which wiped the old appended toggle, so a light
  // interval re-inserts the row whenever it is missing or misplaced.
  try { window.__lallaDriftAssistOn = localStorage.getItem("lalla.driftAssist") !== "0"; }
  catch (e) { window.__lallaDriftAssistOn = true; }
  (function driftToggle() {
    if (!document.getElementById("lallaDriftAssistCss")) {
      const st = document.createElement("style");
      st.id = "lallaDriftAssistCss";
      st.textContent =
        ".north #pause #preferences button#lallaDriftAssist{gap:12px;height:clamp(38px,6vh,48px);min-height:38px}" +
        ".north #lallaDriftAssist small{font-size:13px;color:#c2c7d0}" +
        ".north #lallaDriftAssist i{display:block;width:32px;height:18px;border-radius:20px;position:relative;background:#ffffff25;flex:none}" +
        ".north #lallaDriftAssist i:after{content:'';position:absolute;inset:3px auto auto 3px;width:12px;height:12px;background:#ddd;border-radius:50%;transition:transform .15s}" +
        ".north #lallaDriftAssist[aria-pressed=true] i{background:#ffbf85}" +
        ".north #lallaDriftAssist[aria-pressed=true] i:after{transform:translateX(14px);background:#241c15}" +
        ".north #lallaDriftAssist[aria-pressed=true] :is(svg:first-child,small){color:#ffc991}";
      (document.head || document.documentElement).appendChild(st);
    }
    const ensure = () => {
      const nav = document.getElementById("preferences");
      if (!nav) return;
      let b = document.getElementById("lallaDriftAssist");
      if (!b) {
        b = document.createElement("button");
        b.id = "lallaDriftAssist";
        b.type = "button";
        b.innerHTML = "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 17c5 0 5-9 10-9h6M15 5l5 3-5 3\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\"/></svg>" +
          "<span>Drift assist</span><small aria-hidden=\"true\"></small><i aria-hidden=\"true\"></i>";
        b.addEventListener("click", () => {
          window.__lallaDriftAssistOn = !window.__lallaDriftAssistOn;
          try { localStorage.setItem("lalla.driftAssist", window.__lallaDriftAssistOn ? "1" : "0"); } catch (e) {}
          paint();
        });
      }
      var paint = () => {
        b.setAttribute("aria-pressed", window.__lallaDriftAssistOn ? "true" : "false");
        b.querySelector("small").textContent = window.__lallaDriftAssistOn ? "On" : "Off";
      };
      paint();
      if (b.parentNode !== nav || nav.firstElementChild !== b) nav.insertBefore(b, nav.firstElementChild);
    };
    ensure();
    setInterval(ensure, 500);
  })();

  // ------------------------------------------------------------------ analog touch controls
  // Left: horizontal steering slider (relative drag, deadzone + fine centre
  // curve, spring return). Right: vertical GAS/BRAKE sliders (relative drag,
  // return to 0) + HAND button above GAS. Shown only on coarse pointers
  // while the driving HUD is up (__lallaClock show). Engine touch buttons are
  // left untouched; these overlay them and publish window.__lallaAnalog for
  // the input patch to consume. DOM ids: lallaAnalog, lallaSteer,
  // lallaSteerThumb, lallaGas, lallaBrake, lallaHand.
  window.__lallaAnalog = { steer: 0, gas: 0, brake: 0, hand: 0, active: false };
  (function analogControls() {
    const A = window.__lallaAnalog;
    const touchCapable = () => !!((window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || (navigator && navigator.maxTouchPoints > 0) || "ontouchstart" in window);
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    let root = null, els = null, shown = false, rafId = 0, lastTick = 0;
    // Cached visual travel (px) refreshed on show/resize, not per move.
    let steerVis = 90, pedalVis = 90;
    const ctl = {
      steer: { id: null, sx: 0, travel: 100, vel: 0, spring: false },
      gas: { id: null, sy: 0, startVal: 0, travel: 100, vel: 0, spring: false },
      brake: { id: null, sy: 0, startVal: 0, travel: 100, vel: 0, spring: false },
      hand: { id: null }
    };
    function refreshActive() {
      A.active = ctl.steer.id != null || ctl.gas.id != null || ctl.brake.id != null ||
        ctl.hand.id != null || A.steer !== 0 || A.gas !== 0 || A.brake !== 0 || A.hand !== 0;
    }
    function paintSteer() {
      if (els) els.steerThumb.style.transform = "translate(-50%,-50%) translateX(" + (A.steer * steerVis).toFixed(1) + "px)";
    }
    function paintPedal(name) {
      if (!els) return;
      const v = A[name];
      els[name + "Thumb"].style.transform = "translate(-50%,0) translateY(" + (-v * pedalVis).toFixed(1) + "px)";
      els[name + "Fill"].style.transform = "scaleY(" + v.toFixed(3) + ")";
    }
    function setVal(name, v) {
      v = name === "steer" ? clamp(v, -1, 1) : clamp(v, 0, 1);
      if (A[name] === v) { refreshActive(); return; }
      A[name] = v;
      if (name === "steer") paintSteer(); else if (name !== "hand") paintPedal(name);
      refreshActive();
    }
    // Critically damped return-to-zero springs (steer omega 13, pedals 16).
    function tick(now) {
      rafId = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000));
      lastTick = now;
      let busy = false;
      for (const name of ["steer", "gas", "brake"]) {
        const c = ctl[name];
        if (!c.spring || c.id != null) continue;
        const omega = name === "steer" ? 13 : 16;
        const exp = Math.exp(-omega * dt);
        const change = A[name];
        const temp = (c.vel + omega * change) * dt;
        c.vel = (c.vel - omega * temp) * exp;
        let v = (change + temp) * exp;
        if (Math.abs(v) < 0.002 && Math.abs(c.vel) < 0.05) { v = 0; c.vel = 0; c.spring = false; }
        else busy = true;
        setVal(name, v);
      }
      refreshActive();
      if (busy) rafId = requestAnimationFrame(tick);
    }
    function startSpring(name) {
      const c = ctl[name];
      c.spring = A[name] !== 0;
      if (c.spring && !rafId) { lastTick = performance.now(); rafId = requestAnimationFrame(tick); }
      refreshActive();
    }
    function bindSlider(name, el) {
      const c = ctl[name];
      el.addEventListener("pointerdown", (e) => {
        if (c.id != null) return;
        e.preventDefault();
        c.id = e.pointerId; c.spring = false; c.vel = 0;
        c.sx = e.clientX; c.sy = e.clientY; c.startVal = A[name];
        c.travel = name === "steer"
          ? Math.max(70, el.clientWidth * 0.36)
          : Math.max(70, el.clientHeight * 0.72);
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
        el.classList.add("la-down");
        refreshActive();
      });
      el.addEventListener("pointermove", (e) => {
        if (e.pointerId !== c.id) return;
        e.preventDefault();
        if (name === "steer") {
          let raw = clamp((e.clientX - c.sx) / c.travel, -1, 1);
          const mag = Math.abs(raw);
          // Deadzone 0.04, rescaled, then fine centre curve x^1.6.
          raw = mag < 0.04 ? 0 : Math.sign(raw) * Math.pow((mag - 0.04) / 0.96, 1.6);
          setVal("steer", raw);
        } else {
          let raw = clamp(c.startVal + (c.sy - e.clientY) / c.travel, 0, 1);
          raw = raw < 0.02 ? 0 : (raw - 0.02) / 0.98;
          setVal(name, raw);
        }
      });
      const release = (e) => {
        if (e.pointerId !== c.id) return;
        c.id = null;
        el.classList.remove("la-down");
        startSpring(name);
      };
      el.addEventListener("pointerup", release);
      el.addEventListener("pointercancel", release);
      el.addEventListener("lostpointercapture", release);
      el.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    function ensureDom() {
      if (!document.body) return;
      if (root) { // engine rebuilds DOM; keep analog last/on top
        if (root.parentNode !== document.body || document.body.lastElementChild !== root) document.body.appendChild(root);
        const stEl = document.getElementById("lallaAnalogCss");
        if (!stEl) { root = null; els = null; }
        else return;
      }
      const st = document.createElement("style");
      st.id = "lallaAnalogCss";
      st.textContent =
        "#lallaAnalog{position:fixed;inset:0;z-index:80;display:none;pointer-events:none;" +
        "font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:#f2f4f7;-webkit-user-select:none;user-select:none}" +
        "#lallaAnalog.on{display:block}" +
        "#lallaAnalog .la-ctl{position:absolute;pointer-events:auto;touch-action:none;box-sizing:border-box;" +
        "border:1px solid #ffffff2e;background:#0a0e1659;backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);" +
        "box-shadow:0 4px 14px #0006;text-shadow:0 1px 2px #000c}" +
        "#lallaAnalog .la-ctl.la-down{background:#0a0e1699;border-color:#ffcf9e88}" +
        "#lallaAnalog .la-label{position:absolute;left:0;right:0;text-align:center;font-size:10px;font-weight:800;letter-spacing:.18em;pointer-events:none}" +
        // Steering: bottom-left horizontal slider.
        "#lallaSteer{left:calc(env(safe-area-inset-left,0px) + 12px);bottom:calc(env(safe-area-inset-bottom,0px) + 14px);" +
        "width:min(46vw,320px);height:72px;border-radius:36px;background:#0a0e164d}" +
        "#lallaSteer .la-track{position:absolute;left:30px;right:30px;top:50%;height:6px;margin-top:-3px;border-radius:3px;background:#ffffff30;pointer-events:none}" +
        "#lallaSteer .la-centre{position:absolute;left:50%;top:50%;width:2px;height:18px;margin:-9px 0 0 -1px;background:#ffffff66;pointer-events:none}" +
        "#lallaSteer .la-arrow{position:absolute;top:50%;transform:translateY(-50%);font-size:16px;color:#ffcf9e;pointer-events:none}" +
        "#lallaSteerThumb{position:absolute;left:50%;top:50%;width:52px;height:52px;border-radius:50%;pointer-events:none;" +
        "background:radial-gradient(circle at 35% 30%,#ffffff,#dfe6ee 72%);border:1px solid #ffffffaa;box-shadow:0 3px 10px #0009;transform:translate(-50%,-50%)}" +
        // Pedals: bottom-right vertical sliders, brake left of gas.
        "#lallaGas,#lallaBrake{bottom:calc(env(safe-area-inset-bottom,0px) + 10px);width:78px;height:clamp(150px,42vh,205px);border-radius:39px;background:transparent;border-color:transparent;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none}" +
        "#lallaGas{right:calc(env(safe-area-inset-right,0px) + 12px)}" +
        "#lallaBrake{right:calc(env(safe-area-inset-right,0px) + 92px)}" +
        "#lallaGas .la-fill,#lallaBrake .la-fill{position:absolute;left:50%;bottom:8px;width:8px;height:calc(100% - 16px);margin-left:-4px;" +
        "border-radius:4px;transform-origin:50% 100%;transform:scaleY(0);pointer-events:none}" +
        "#lallaGas .la-fill{background:linear-gradient(0deg,#2e9e5b,#7fe0a8)}" +
        "#lallaBrake .la-fill{background:linear-gradient(0deg,#c22e28,#ff8a70)}" +
        "#lallaGas .la-thumb,#lallaBrake .la-thumb{position:absolute;left:50%;bottom:8px;width:48px;height:48px;border-radius:50%;pointer-events:none;z-index:2;" +
        "background:radial-gradient(circle at 35% 30%,#ffffff,#dfe6ee 72%);border:1px solid #ffffffaa;box-shadow:0 3px 10px #0009;transform:translate(-50%,0)}" +
        "#lallaGas .la-label,#lallaBrake .la-label{bottom:2px;top:auto}" +
        "#lallaAnalog .la-arc{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}" +
        "#lallaAnalog .la-pedal{position:absolute;left:50%;top:10px;transform:translateX(-50%);width:22px;height:30px;border:2px solid #ffffff99;border-radius:5px 5px 9px 9px;pointer-events:none}" +
        // Handbrake: hold button directly above gas.
        "#lallaHand{right:calc(env(safe-area-inset-right,0px) + 12px);" +
        "bottom:calc(env(safe-area-inset-bottom,0px) + 10px + clamp(150px,42vh,205px) + 8px);" +
        "width:64px;height:48px;border-radius:24px}" +
        "#lallaHand .la-label{top:50%;transform:translateY(-50%);font-size:11px}" +
        "#lallaHand.la-down{background:#d4322cb8;border-color:#ffd9b0}" +
        // Keep the CAM button clear of the handbrake in landscape touch.
        "body.lalla-analog-on #touch{display:none!important}" +
        "#lallaSteer .la-label{top:5px}" +
        "@media(max-height:520px){body.lalla-analog-on #lallaCamBtn{bottom:calc(36% + 58px)!important}}";
      document.head.appendChild(st);
      root = document.createElement("div");
      root.id = "lallaAnalog";
      root.setAttribute("aria-hidden", "true");
      root.innerHTML =
        '<div class="la-ctl" id="lallaSteer"><div class="la-track"></div><div class="la-centre"></div>' +
        '<span class="la-arrow" style="left:9px">&#9664;</span><span class="la-arrow" style="right:9px">&#9654;</span><span class="la-label">STEER</span>' +
        '<div id="lallaSteerThumb"></div></div>' +
        '<div class="la-ctl" id="lallaBrake"><svg class="la-arc" viewBox="0 0 78 205" preserveAspectRatio="none"><path d="M52 196 Q14 110 44 16" fill="none" stroke="#0a0e1688" stroke-width="17" stroke-linecap="round"/><path d="M52 196 Q14 110 44 16" fill="none" stroke="#ff5040aa" stroke-width="7" stroke-linecap="round"/></svg><span class="la-pedal"></span><div class="la-fill" id="lallaBrakeFill"></div>' +
        '<div class="la-thumb" id="lallaBrakeThumb"></div><span class="la-label">BRAKE</span></div>' +
        '<div class="la-ctl" id="lallaGas"><svg class="la-arc" viewBox="0 0 78 205" preserveAspectRatio="none"><path d="M26 196 Q64 110 34 16" fill="none" stroke="#0a0e1688" stroke-width="17" stroke-linecap="round"/><path d="M26 196 Q64 110 34 16" fill="none" stroke="#35d06baa" stroke-width="7" stroke-linecap="round"/></svg><span class="la-pedal"></span><div class="la-fill" id="lallaGasFill"></div>' +
        '<div class="la-thumb" id="lallaGasThumb"></div><span class="la-label">GAS</span></div>' +
        '<div class="la-ctl" id="lallaHand"><span class="la-label">HAND</span></div>';
      document.body.appendChild(root);
      els = {
        steer: root.querySelector("#lallaSteer"), steerThumb: root.querySelector("#lallaSteerThumb"),
        gas: root.querySelector("#lallaGas"), gasThumb: root.querySelector("#lallaGasThumb"), gasFill: root.querySelector("#lallaGasFill"),
        brake: root.querySelector("#lallaBrake"), brakeThumb: root.querySelector("#lallaBrakeThumb"), brakeFill: root.querySelector("#lallaBrakeFill"),
        hand: root.querySelector("#lallaHand")
      };
      bindSlider("steer", els.steer);
      bindSlider("gas", els.gas);
      bindSlider("brake", els.brake);
      const hand = ctl.hand;
      els.hand.addEventListener("pointerdown", (e) => {
        if (hand.id != null) return;
        e.preventDefault();
        hand.id = e.pointerId;
        try { els.hand.setPointerCapture(e.pointerId); } catch (err) {}
        els.hand.classList.add("la-down");
        setVal("hand", 1);
      });
      const handRelease = (e) => {
        if (e.pointerId !== hand.id) return;
        hand.id = null;
        els.hand.classList.remove("la-down");
        setVal("hand", 0);
      };
      els.hand.addEventListener("pointerup", handRelease);
      els.hand.addEventListener("pointercancel", handRelease);
      els.hand.addEventListener("lostpointercapture", handRelease);
      els.hand.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    function resetAll() {
      for (const name of ["steer", "gas", "brake", "hand"]) {
        ctl[name].id = null;
        if (ctl[name].spring != null) { ctl[name].spring = false; ctl[name].vel = 0; }
        setVal(name, 0);
      }
      if (els) for (const k of ["steer", "gas", "brake", "hand"]) els[k].classList.remove("la-down");
      refreshActive();
    }
    // Cheap 100 ms visibility poll: coarse pointer + driving HUD visible.
    setInterval(() => {
      ensureDom();
      if (!root) return;
      const c = window.__lallaClock ? window.__lallaClock() : null;
      const want = touchCapable() && !!(c && c.show) &&
        !(document.body && document.body.classList.contains("clean"));
      if (want === shown) return;
      shown = want;
      root.classList.toggle("on", shown);
      document.body.classList.toggle("lalla-analog-on", shown);
      if (shown) {
        steerVis = Math.max(40, els.steer.clientWidth / 2 - 36);
        pedalVis = Math.max(40, els.gas.clientHeight - 56);
        paintSteer(); paintPedal("gas"); paintPedal("brake");
      } else resetAll();
    }, 100);
  })();

  // ------------------------------------------------------------------ chase camera (BMW M3 E30 exterior)
  // Model: "[FREE] BMW M3 E30" by Martin Trafas, CC-BY-4.0 (THIRD_PARTY.md).
  // e30.glb is fetched lazily on first switch to chase; cockpit players
  // download nothing. Toggle: key C or CAM button. Choice persisted.
  window.__lallaChaseOn = false;
  (function chaseCam() {
    let mode = "cockpit"; let carLights = null, contact = null;
    try { if (localStorage.getItem("lalla.camera") === "chase") mode = "chase"; } catch (e) {}
    let env = null, root = null, wheels = [], tailMat = null;
    let loading = false, loaded = false, failed = false;
    let spin = 0, lastT = null;
    // Camera / visual-car spring state (critically damped, velocity kept).
    // All temps preallocated on first pose: no per-frame allocation.
    let tmp = null, fx = null, needSnap = true;
    let camPos = null, camVel = null, camYaw = 0, camYawVel = 0;
    let lookPos = null, lookVel = null, fovCur = 60, fovVel = 0;
    let carVis = null, carVisVel = null, carQuat = null, carAngVel = null;
    let prevHeading = null, yawRateEst = 0, prevSpeed = null, accelSm = 0;
    let rollSm = 0, rollVel = 0, pitchSm = 0, pitchVel = 0;
    let prevTarget = null, carVel = null;
    const btn = document.createElement("button");
    btn.id = "lallaCamBtn"; btn.type = "button";
    btn.textContent = "CAM";
    btn.setAttribute("aria-label", "Toggle outside camera");
    btn.style.cssText = "position:fixed;right:calc(env(safe-area-inset-right,0px) + 10px);bottom:36%;z-index:37;" +
      "width:52px;height:52px;border-radius:50%;border:1px solid #ffffff33;background:#0a0e16b8;color:#fff;" +
      "font:800 12px/1 ui-monospace,Consolas,monospace;letter-spacing:.08em;cursor:pointer;touch-action:manipulation";
    const paint = () => {
      btn.textContent = loading ? "LOADING" : (mode === "chase" ? "COCKPIT" : "CHASE");
      btn.style.width = "auto"; btn.style.padding = "0 14px"; btn.style.borderRadius = "999px";
      btn.setAttribute("aria-pressed", mode === "chase" ? "true" : "false");
      window.__lallaChaseOn = mode === "chase" && loaded;
      if (root) root.visible = window.__lallaChaseOn; if (contact) contact.visible = window.__lallaChaseOn;
      if (fx && !window.__lallaChaseOn) { fx.smoke.visible = false; fx.skid.visible = false; }
    };
    function banner(msg) {
      ensureHud();
      const b = document.getElementById("lallaBanner");
      if (b) { b.textContent = msg; b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); }
    }
    function buildRig(gltf) {
      const T = env.T;
      root = new T.Group(); root.name = "E30_ChaseCar"; root.visible = false;
      const inner = gltf.scene;
      inner.rotation.y = Math.PI; // model nose is +z, engine forward is -z
      root.add(inner);
      const hemi = new T.HemisphereLight(0xffe3c0, 0x3d3226, 0.95);
      const sun = new T.DirectionalLight(0xffc98a, 2.8);
      const rim = new T.DirectionalLight(0x9fc4e8, 1.1);
      carLights = { hemi, sun, rim };
      env.scene.add(hemi, sun, sun.target, rim, rim.target);
      // Soft contact shadow blob under car (engine has no shadow maps here).
      const sc = document.createElement("canvas"); sc.width = sc.height = 128;
      const sg = sc.getContext("2d");
      const sgrad = sg.createRadialGradient(64, 64, 8, 64, 64, 62);
      sgrad.addColorStop(0, "rgba(0,0,0,0.55)"); sgrad.addColorStop(0.7, "rgba(0,0,0,0.28)"); sgrad.addColorStop(1, "rgba(0,0,0,0)");
      sg.fillStyle = sgrad; sg.fillRect(0, 0, 128, 128);
      contact = new T.Mesh(new T.PlaneGeometry(2.6, 5.2),
        new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false, fog: false }));
      contact.rotation.x = -Math.PI / 2; contact.renderOrder = 3; contact.visible = false;
      env.scene.add(contact);
      inner.updateMatrixWorld(true);
      // Wheel corner groups (rim/tire/disc/caliper per corner, centres
      // x=+-0.70, y=0.311, z=+1.350 front / -1.241 rear in model space).
      const groups = [];
      inner.traverse((o) => { if (/RIM|TIRE|Brake_disc|Brembo/.test(o.name || "") && o.children.length) groups.push(o); });
      const corners = new Map();
      for (const g of groups) {
        const p = new T.Vector3(); g.getWorldPosition(p);
        // world here is model space (root at origin, inner yaw PI flips x/z)
        const mx = -p.x, mz = -p.z;
        const key = (mx < 0 ? "L" : "R") + (mz > 0 ? "F" : "R");
        if (!corners.has(key)) corners.set(key, { x: mx, z: mz, parts: [] });
        corners.get(key).parts.push(g);
      }
      wheels = [];
      for (const [key, c] of corners) {
        const pivot = new T.Group(); pivot.position.set(c.x, 0.311, c.z); pivot.rotation.order = "YXZ";
        const spinner = new T.Group(); pivot.add(spinner); inner.add(pivot);
        for (const g of c.parts) {
          const spins = !/Brembo/.test(g.name);
          (spins ? spinner : pivot).attach(g);
          g.position.set(0, 0, 0); g.quaternion.identity(); g.scale.set(1, 1, 1);
        }
        wheels.push({ pivot, spinner, front: key[1] === "F" });
      }
      inner.traverse((o) => {
        if (o.isMesh) {
          o.frustumCulled = false;
          const m = o.material;
          if (m) {
            m.fog = false; // no fog wash on the hero car
            if ("envMapIntensity" in m) m.envMapIntensity = 1.25;
            if ("roughness" in m && !/TIRE/.test(o.name || "")) m.roughness = Math.min(m.roughness ?? 0.5, 0.42);
            if ("metalness" in m) m.metalness = Math.min(m.metalness ?? 0, 0.35);
            if ("clearcoat" in m) { m.clearcoat = 0.7; m.clearcoatRoughness = 0.25; }
            if (m.color && /TIRE/.test(o.name || "")) m.color.multiplyScalar(0.55);
            m.needsUpdate = true;
          }
          if (m && /TAILLIGHT/.test(m.name || "")) tailMat = m;
          if (m && /WINDOWS|LENS/.test(m.name || "")) { m.transparent = true; m.opacity = 0.55; }
        }
      });
      env.scene.add(root);
      loaded = true;
    }
    function ensureLoad() {
      if (loaded || loading) return;
      failed = false;
      if (!env) { banner("CHASE CAMERA LOADING..."); return; }
      loading = true; paint(); banner("CHASE CAMERA LOADING...");
      const fail = (err) => {
        loading = false; failed = true; mode = "cockpit"; paint();
        const why = String((err && err.message) || err || "unknown").slice(0, 90);
        banner(location.protocol === "file:" ? "CHASE NEEDS HOSTED / LOCALHOST PAGE" : "E30 MODEL FAILED: " + why);
        console.error("E30 chase model failed:", err);
      };
      try {
        // GLTF bundle reads the engine three namespace from __rb22Three
        // (reskin boot sets it; Lalla must too, else bundle throws).
        globalThis.__rb22Three = env.T;
        const gl = globalThis.__rb22GLTF || (globalThis.__rb22GLTF = window.__rb22MakeGLTF());
        const loader = new gl.GLTFLoader();
        const timeout = (p) => Promise.race([p, new Promise((_, reject) =>
          setTimeout(() => reject(new Error("e30.glb load timeout 15s")), 15000))]);
        const attempt = (url) => timeout(fetch(url)
          .then((r) => { if (!r.ok) throw new Error("e30.glb HTTP " + r.status); return r.arrayBuffer(); })
          .then((buf) => new Promise((resolve, reject) => loader.parse(buf, "", resolve, reject))));
        attempt("e30.glb").catch(() => attempt("e30.glb?retry=1"))
          .then((gltf) => { buildRig(gltf); loading = false; paint(); banner("CHASE CAMERA"); })
          .catch(fail);
      } catch (err) { fail(err); }
    }
    function toggle() {
      mode = mode === "chase" ? "cockpit" : "chase";
      if (mode === "chase") needSnap = true; // no swoop from stale springs
      try { localStorage.setItem("lalla.camera", mode); } catch (e) {}
      paint();
      banner(mode === "chase" ? "CHASE CAMERA LOADING..." : "COCKPIT CAMERA");
      if (mode === "chase") ensureLoad();
      paint();
    }
    btn.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
    const onKey = (e) => {
      if ((e.code === "KeyC" || e.key === "c" || e.key === "C") && !e.repeat &&
          !e.ctrlKey && !e.metaKey && !e.altKey &&
          !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) {
        e.preventDefault(); e.stopPropagation(); toggle();
      }
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("keydown", onKey, true);
    // Engine rebuilds menus/DOM; keep CAM button + Controls row present.
    const ensureUi = () => {
      if (document.body && btn.parentNode !== document.body) document.body.appendChild(btn);
      const dl = document.querySelector("#keySheet dl");
      if (dl && !document.getElementById("lallaCamControlRow")) {
        const dt = document.createElement("dt"); dt.id = "lallaCamControlRow";
        dt.textContent = "Camera (cockpit / chase)";
        const dd = document.createElement("dd"); dd.textContent = "C  /  CAM button";
        dl.append(dt, dd);
      }
    };
    ensureUi();
    setInterval(ensureUi, 500);
    // --- spring helpers (exact critically damped, result in shared _spring)
    const _spring = { v: 0, vel: 0 };
    const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const wrapPi = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    function spring(cur, vel, target, omega, dt) {
      const exp = Math.exp(-omega * dt);
      const change = cur - target;
      const temp = (vel + omega * change) * dt;
      _spring.vel = (vel - omega * temp) * exp;
      _spring.v = target + (change + temp) * exp;
      return _spring;
    }
    // Velocity-feedforward variant: without it a critically damped spring
    // tracking a moving target lags 2v/omega behind (13 m at 30 m/s for the
    // camera), so the specified distance would never hold. ff<1 keeps a
    // deliberate slice of lag.
    function springFF(cur, vel, target, targetVel, ff, omega, dt) {
      // target is the end-of-step position; reconstruct step-start error so
      // target motion is not double-counted. Partial ff leaves steady lag
      // eP = -2(1-ff)*targetVel/omega.
      const exp = Math.exp(-omega * dt);
      const eP = -2 * (1 - ff) * targetVel / omega;
      const d0 = cur - (target - targetVel * dt) - eP;
      const dVel = vel - targetVel;
      const temp = (dVel + omega * d0) * dt;
      _spring.vel = targetVel + (dVel - omega * temp) * exp;
      _spring.v = target + eP + (d0 + temp) * exp;
      return _spring;
    }
    function springVec(cur, vel, target, targetVel, ff, omegaXZ, omegaY, dt) {
      let r = springFF(cur.x, vel.x, target.x, targetVel.x, ff, omegaXZ, dt); cur.x = r.v; vel.x = r.vel;
      r = springFF(cur.y, vel.y, target.y, targetVel.y, ff, omegaY, dt); cur.y = r.v; vel.y = r.vel;
      r = springFF(cur.z, vel.z, target.z, targetVel.z, ff, omegaXZ, dt); cur.z = r.v; vel.z = r.vel;
    }

    // --- tyre smoke + skid marks (chase only, pooled, preallocated)
    // Smoke: 240-point pool, spawn gated by |beta|>0.18 & speed>6, rate
    // halved/quartered when frame time exceeds 28/45 ms. Skids: 600 ribbon
    // segments ring buffer, 8 s fade in shader (birth attribute).
    function buildFx(T) {
      if (fx || !env || !env.scene) return;
      const cv = document.createElement("canvas");
      cv.width = cv.height = 64;
      const g = cv.getContext("2d");
      for (const [x, y, r, a] of [[32, 32, 30, 0.28], [22, 26, 18, 0.18], [42, 38, 20, 0.18], [30, 44, 16, 0.15]]) {
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, "rgba(255,255,255," + a + ")");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
      }
      const tex = new T.CanvasTexture(cv);
      const N = 240, SEG = 600;
      const sPos = new Float32Array(N * 3), sSize = new Float32Array(N), sAlpha = new Float32Array(N);
      const sGeo = new T.BufferGeometry();
      const dyn = T.DynamicDrawUsage || 35048;
      const aPos = new T.BufferAttribute(sPos, 3); aPos.setUsage(dyn);
      const aSize = new T.BufferAttribute(sSize, 1); aSize.setUsage(dyn);
      const aAlpha = new T.BufferAttribute(sAlpha, 1); aAlpha.setUsage(dyn);
      sGeo.setAttribute("position", aPos);
      sGeo.setAttribute("aSize", aSize);
      sGeo.setAttribute("aAlpha", aAlpha);
      const sMat = new T.ShaderMaterial({
        uniforms: { uMap: { value: tex }, uScale: { value: 420 } },
        vertexShader:
          "attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale;" +
          "void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0);" +
          "gl_PointSize = aSize * uScale / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }",
        fragmentShader:
          "uniform sampler2D uMap; varying float vA;" +
          "void main(){ float a = texture2D(uMap, gl_PointCoord).a * vA;" +
          "if (a < 0.003) discard; gl_FragColor = vec4(vec3(0.82, 0.84, 0.86), a); }",
        transparent: true, depthWrite: false
      });
      const smoke = new T.Points(sGeo, sMat);
      smoke.frustumCulled = false;
      smoke.renderOrder = 20;
      smoke.visible = false;
      const kPos = new Float32Array(SEG * 4 * 3), kBirth = new Float32Array(SEG * 4).fill(-1e4);
      const kIdx = new Uint32Array(SEG * 6);
      for (let i = 0; i < SEG; i++) {
        const v = i * 4, j = i * 6;
        kIdx[j] = v; kIdx[j + 1] = v + 1; kIdx[j + 2] = v + 2;
        kIdx[j + 3] = v + 1; kIdx[j + 4] = v + 3; kIdx[j + 5] = v + 2;
      }
      const kGeo = new T.BufferGeometry();
      const kaPos = new T.BufferAttribute(kPos, 3); kaPos.setUsage(dyn);
      const kaBirth = new T.BufferAttribute(kBirth, 1); kaBirth.setUsage(dyn);
      kGeo.setAttribute("position", kaPos);
      kGeo.setAttribute("aBirth", kaBirth);
      kGeo.setIndex(new T.BufferAttribute(kIdx, 1));
      const kMat = new T.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader:
          "attribute float aBirth; uniform float uTime; varying float vA;" +
          "void main(){ vA = clamp(1.0 - (uTime - aBirth) / 8.0, 0.0, 1.0) * 0.55;" +
          "gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "varying float vA;" +
          "void main(){ if (vA < 0.003) discard; gl_FragColor = vec4(vec3(0.02, 0.02, 0.02), vA); }",
        transparent: true, depthWrite: false, side: T.DoubleSide
      });
      const skid = new T.Mesh(kGeo, kMat);
      skid.frustumCulled = false;
      skid.renderOrder = 4;
      env.scene.add(skid, smoke);
      fx = {
        smoke, skid, sMat, kMat, aPos, aSize, aAlpha, kaPos, kaBirth,
        sPos, sSize, sAlpha, kPos, kBirth, N, SEG,
        vel: new Float32Array(N * 3), life: new Float32Array(N),
        maxLife: new Float32Array(N), size0: new Float32Array(N),
        cursor: 0, spawnAcc: 0, spawnSide: 0, skidCursor: 0, wasAlive: false,
        last: [{ x: 0, z: 0, valid: false }, { x: 0, z: 0, valid: false }]
      };
    }
    function clearFx() {
      if (!fx) return;
      fx.life.fill(0); fx.sAlpha.fill(0); fx.sSize.fill(0);
      fx.aAlpha.needsUpdate = true; fx.aSize.needsUpdate = true;
      fx.kBirth.fill(-1e4); fx.kaBirth.needsUpdate = true;
      fx.last[0].valid = fx.last[1].valid = false;
      fx.spawnAcc = 0; fx.wasAlive = false;
      fx.smoke.visible = false;
    }
    function updateFx(st, dtRaw, dt, drifting, beta, absSpeed, groundY) {
      if (!fx) return;
      fx.kMat.uniforms.uTime.value = st.t;
      fx.skid.visible = true;
      // spawn
      if (drifting && dt > 0) {
        const intensity = clampN((Math.abs(beta) - 0.18) / 0.35, 0, 1) * clampN(absSpeed / 14, 0, 1);
        const quality = dtRaw > 0.045 ? 0.25 : dtRaw > 0.028 ? 0.5 : 1;
        fx.spawnAcc += (15 + 45 * intensity) * quality * dt;
        while (fx.spawnAcc >= 1) {
          fx.spawnAcc -= 1;
          const i = fx.cursor;
          fx.cursor = (fx.cursor + 1) % fx.N;
          fx.spawnSide ^= 1;
          const w = fx.spawnSide ? tmp.wheelR : tmp.wheelL;
          const j = i * 3;
          fx.sPos[j] = w.x + (Math.random() - 0.5) * 0.24;
          fx.sPos[j + 1] = groundY + 0.16 + Math.random() * 0.12;
          fx.sPos[j + 2] = w.z + (Math.random() - 0.5) * 0.24;
          fx.vel[j] = -carVel.x * 0.22 + tmp.right.x * (Math.random() - 0.5) * 1.2;
          fx.vel[j + 1] = 0.7 + Math.random() * 1.1;
          fx.vel[j + 2] = -carVel.z * 0.22 + tmp.right.z * (Math.random() - 0.5) * 1.2;
          fx.maxLife[i] = fx.life[i] = 0.7 + Math.random() * 0.8;
          fx.size0[i] = 0.30 + Math.random() * 0.35;
        }
      } else fx.spawnAcc = 0;
      // integrate smoke
      let anyAlive = false;
      const drag = Math.exp(-1.4 * dt);
      for (let i = 0; i < fx.N; i++) {
        if (fx.life[i] <= 0) { if (fx.sAlpha[i] !== 0) { fx.sAlpha[i] = 0; fx.sSize[i] = 0; } continue; }
        fx.life[i] -= dt;
        if (fx.life[i] <= 0) { fx.sAlpha[i] = 0; fx.sSize[i] = 0; continue; }
        anyAlive = true;
        const j = i * 3, frac = 1 - fx.life[i] / fx.maxLife[i];
        fx.vel[j] *= drag; fx.vel[j + 2] *= drag;
        fx.vel[j + 1] = fx.vel[j + 1] * drag + 0.55 * dt;
        fx.sPos[j] += fx.vel[j] * dt;
        fx.sPos[j + 1] += fx.vel[j + 1] * dt;
        fx.sPos[j + 2] += fx.vel[j + 2] * dt;
        fx.sSize[i] = fx.size0[i] * (1 + 1.7 * frac);
        fx.sAlpha[i] = 0.16 * Math.sin(Math.PI * frac);
      }
      if (anyAlive || fx.wasAlive) {
        fx.aPos.needsUpdate = true; fx.aSize.needsUpdate = true; fx.aAlpha.needsUpdate = true;
      }
      fx.wasAlive = anyAlive;
      fx.smoke.visible = anyAlive;
      // lay skid ribbons at rear wheels
      if (!drifting) { fx.last[0].valid = fx.last[1].valid = false; return; }
      const wheels2 = [tmp.wheelL, tmp.wheelR];
      for (let s = 0; s < 2; s++) {
        const c = wheels2[s], last = fx.last[s];
        if (!last.valid) { last.x = c.x; last.z = c.z; last.valid = true; continue; }
        const dx = c.x - last.x, dz = c.z - last.z;
        if (dx * dx + dz * dz < 0.1225) continue; // lay every ~0.35 m
        const seg = fx.skidCursor;
        fx.skidCursor = (fx.skidCursor + 1) % fx.SEG;
        const v = seg * 12, hw = 0.13, y = groundY + 0.02;
        const rx = tmp.right.x * hw, rz = tmp.right.z * hw;
        fx.kPos[v] = last.x - rx; fx.kPos[v + 1] = y; fx.kPos[v + 2] = last.z - rz;
        fx.kPos[v + 3] = last.x + rx; fx.kPos[v + 4] = y; fx.kPos[v + 5] = last.z + rz;
        fx.kPos[v + 6] = c.x - rx; fx.kPos[v + 7] = y; fx.kPos[v + 8] = c.z - rz;
        fx.kPos[v + 9] = c.x + rx; fx.kPos[v + 10] = y; fx.kPos[v + 11] = c.z + rz;
        const b = seg * 4;
        fx.kBirth[b] = fx.kBirth[b + 1] = fx.kBirth[b + 2] = fx.kBirth[b + 3] = st.t;
        fx.kaPos.needsUpdate = true;
        fx.kaBirth.needsUpdate = true;
        last.x = c.x; last.z = c.z;
      }
    }

    window.__lallaChase = {
      setEnv(e) { env = e; if (mode === "chase") ensureLoad(); paint(); },
      pose(o) {
        if (mode !== "chase") {
          if (root) root.visible = false;
          if (fx) { fx.smoke.visible = false; fx.skid.visible = false; }
          window.__lallaChaseOn = false;
          return;
        }
        if (!loaded) { ensureLoad(); return; }
        window.__lallaChaseOn = true;
        const { st, wc, T, renderOriginS, bodyOrientation } = o;
        if (!tmp) {
          tmp = {
            target: new T.Vector3(), desired: new T.Vector3(), lookT: new T.Vector3(),
            desiredVel: new T.Vector3(), lookVelV: new T.Vector3(),
            fwd: new T.Vector3(), back: new T.Vector3(), right: new T.Vector3(),
            wheelL: new T.Vector3(), wheelR: new T.Vector3(), err: new T.Vector3(),
            qErr: new T.Quaternion(), qInv: new T.Quaternion(), qDq: new T.Quaternion(),
            qOverlay: new T.Quaternion(), euler: new T.Euler(), lastFov: -1
          };
          camPos = new T.Vector3(); camVel = new T.Vector3();
          lookPos = new T.Vector3(); lookVel = new T.Vector3();
          carVis = new T.Vector3(); carVisVel = new T.Vector3();
          carQuat = new T.Quaternion(); carAngVel = new T.Vector3();
          prevTarget = new T.Vector3(); carVel = new T.Vector3();
        }
        // --- timing / snap detection (restart, teleport, mode switch)
        let dtRaw = lastT == null ? 0 : st.t - lastT;
        let snap = needSnap || lastT == null || dtRaw < 0 || dtRaw > 0.25;
        if (snap) dtRaw = 1 / 60;
        lastT = st.t;
        const dt = Math.min(Math.max(dtRaw, 0), 0.05);
        const speed = st.speed || 0, absSpeed = Math.abs(speed);
        if (dtRaw > 0) spin += speed * Math.min(dtRaw, 0.1) / 0.311;
        const beta = Number.isFinite(st.beta) ? clampN(st.beta, -0.95, 0.95) : 0;
        const target = tmp.target.set(st.x, (st.roadY || 0) + (st.ht || 0), renderOriginS - st.s);
        if (!snap && carVis.distanceToSquared(target) > 144) snap = true;
        tmp.fwd.set(0, 0, -1).applyQuaternion(bodyOrientation);
        const heading = Math.atan2(-tmp.fwd.x, -tmp.fwd.z);
        // yaw rate: engine field if present, else heading derivative
        let yawRate;
        if (Number.isFinite(st.yawRate)) yawRate = st.yawRate;
        else {
          if (!snap && prevHeading != null && dtRaw > 0) {
            const raw = clampN(wrapPi(heading - prevHeading) / dtRaw, -3, 3);
            yawRateEst += (raw - yawRateEst) * (1 - Math.exp(-dt * 10));
          }
          yawRate = yawRateEst;
        }
        prevHeading = heading;
        // car velocity estimate (for smoke drift-back)
        if (!snap && dtRaw > 0) {
          const k = 1 - Math.exp(-dt * 8);
          carVel.x += ((target.x - prevTarget.x) / dtRaw - carVel.x) * k;
          carVel.y += ((target.y - prevTarget.y) / dtRaw - carVel.y) * k;
          carVel.z += ((target.z - prevTarget.z) / dtRaw - carVel.z) * k;
        }
        prevTarget.copy(target);

        // --- visual car interpolation: critically damped spring toward
        // physics state (small lag softens low-fps judder); y stays direct
        // for ground contact.
        if (snap) {
          carVis.copy(target); carVisVel.set(0, 0, 0);
          carQuat.copy(bodyOrientation); carAngVel.set(0, 0, 0);
          carVel.set(0, 0, 0); yawRateEst = 0;
          rollSm = pitchSm = rollVel = pitchVel = 0;
          prevSpeed = speed; accelSm = 0;
          clearFx();
        } else {
          let r = springFF(carVis.x, carVisVel.x, target.x, carVel.x, 1, 18, dt); carVis.x = r.v; carVisVel.x = r.vel;
          r = springFF(carVis.z, carVisVel.z, target.z, carVel.z, 1, 18, dt); carVis.z = r.v; carVisVel.z = r.vel;
          carVis.y = target.y; carVisVel.y = 0;
          // quaternion PD spring (critically damped, substepped at low fps)
          const omega = 15, steps = dt > 0.02 ? 2 : 1, h = dt / steps;
          for (let i = 0; i < steps; i++) {
            tmp.qErr.copy(bodyOrientation).multiply(tmp.qInv.copy(carQuat).invert());
            if (tmp.qErr.w < 0) { tmp.qErr.x *= -1; tmp.qErr.y *= -1; tmp.qErr.z *= -1; tmp.qErr.w *= -1; }
            const w = clampN(tmp.qErr.w, -1, 1), s = Math.sqrt(Math.max(0, 1 - w * w));
            const angle = 2 * Math.acos(w);
            if (s < 1e-4) tmp.err.set(tmp.qErr.x * 2, tmp.qErr.y * 2, tmp.qErr.z * 2);
            else tmp.err.set(tmp.qErr.x / s * angle, tmp.qErr.y / s * angle, tmp.qErr.z / s * angle);
            carAngVel.addScaledVector(tmp.err, omega * omega * h)
              .addScaledVector(carAngVel, -2 * omega * h);
            const av = carAngVel.length();
            if (av > 1e-5) {
              tmp.qDq.setFromAxisAngle(tmp.err.copy(carAngVel).multiplyScalar(1 / av), av * h);
              carQuat.premultiply(tmp.qDq).normalize();
            }
          }
          // --- body roll / pitch overlay
          const rollT = clampN(-yawRate * speed * 0.0045, -0.06, 0.06);
          if (prevSpeed != null && dtRaw > 0) {
            const rawAccel = clampN((speed - prevSpeed) / dtRaw, -12, 12);
            accelSm += (rawAccel - accelSm) * (1 - Math.exp(-dt * 7));
          }
          prevSpeed = speed;
          const pitchT = clampN(accelSm * 0.006, -0.04, 0.04);
          r = spring(rollSm, rollVel, rollT, 7, dt); rollSm = r.v; rollVel = r.vel;
          r = spring(pitchSm, pitchVel, pitchT, 6, dt); pitchSm = r.v; pitchVel = r.vel;
        }
        root.position.copy(carVis);
        root.position.y = target.y + Math.abs(rollSm) * 0.3;
        tmp.qOverlay.setFromEuler(tmp.euler.set(pitchSm, 0, rollSm));
        root.quaternion.copy(carQuat).multiply(tmp.qOverlay);
        root.visible = true;
        if (carLights) {
          carLights.sun.position.set(carVis.x - 18, target.y + 22, carVis.z - 10);
          carLights.sun.target.position.copy(carVis);
          carLights.rim.position.set(carVis.x + 14, target.y + 9, carVis.z + 16);
          carLights.rim.target.position.copy(carVis);
        }
        if (contact) {
          contact.visible = true;
          contact.position.set(carVis.x, target.y + 0.03, carVis.z);
          contact.rotation.z = heading;
        }
        for (const w of wheels) {
          w.spinner.rotation.x = spin;
          if (w.front) w.pivot.rotation.y = -(st.delta || 0);
        }
        if (tailMat) tailMat.emissiveIntensity = 0.35 + 2.4 * Math.min(1, st.brake || 0);
        root.updateMatrixWorld();

        // --- chase camera: yaw spring lagging heading, pulled toward the
        // velocity side in drift (target yaw = heading - beta*0.55) so the
        // car's side shows; distance 5.8 m pulling back to 7.5 m with
        // speed, height 1.85 m; position/look/FOV all critically damped.
        const yawT = heading - beta * 0.72;
        if (snap) { camYaw = yawT; camYawVel = 0; }
        else {
          const omega = Math.abs(beta) > 0.18 ? 2.1 : 3.2;
          const exp = Math.exp(-omega * dt);
          // partial FF (0.85): steady extra lag -2*0.15*yawRate/omega
          const eP = -2 * 0.15 * yawRate / omega;
          const d0 = wrapPi(camYaw - (yawT - yawRate * dt)) - eP;
          const dVel = camYawVel - yawRate;
          const temp = (dVel + omega * d0) * dt;
          camYawVel = yawRate + (dVel - omega * temp) * exp;
          camYaw = yawT + eP + (d0 + temp) * exp;
        }
        tmp.back.set(Math.sin(camYaw), 0, Math.cos(camYaw));
        tmp.fwd.set(-Math.sin(heading), 0, -Math.cos(heading));
        tmp.right.set(Math.cos(heading), 0, -Math.sin(heading));
        const dist = 4.7 + 0.9 * clampN(absSpeed / 34, 0, 1);
        tmp.desired.copy(carVis).addScaledVector(tmp.back, dist);
        tmp.desired.y = target.y + 1.42;
        // desired-point velocity: car velocity + rotation of the back offset
        tmp.desiredVel.copy(carVel);
        tmp.desiredVel.x += Math.cos(camYaw) * camYawVel * dist;
        tmp.desiredVel.z += -Math.sin(camYaw) * camYawVel * dist;
        // look ahead into the bend: ahead along heading, offset toward turn
        const ahead = 4.2 + Math.min(2.2, absSpeed * 0.06);
        const side = clampN(-yawRate * 2.0, -2.6, 2.6);
        tmp.lookT.copy(carVis).addScaledVector(tmp.fwd, ahead).addScaledVector(tmp.right, side);
        tmp.lookT.y = target.y + 1.05;
        tmp.lookVelV.copy(carVel)
          .addScaledVector(tmp.right, -ahead * yawRate)
          .addScaledVector(tmp.fwd, side * yawRate);
        const fovT = 60 + 6 * clampN(absSpeed / 38, 0, 1);
        if (snap) {
          camPos.copy(tmp.desired); camVel.set(0, 0, 0);
          lookPos.copy(tmp.lookT); lookVel.set(0, 0, 0);
          fovCur = fovT; fovVel = 0;
        } else {
          springVec(camPos, camVel, tmp.desired, tmp.desiredVel, 0.94, 4.5, 6, dt);
          springVec(lookPos, lookVel, tmp.lookT, tmp.lookVelV, 1, 6, 6, dt);
          const r = spring(fovCur, fovVel, fovT, 2.2, dt); fovCur = r.v; fovVel = r.vel;
        }
        wc.position.copy(camPos);
        wc.lookAt(lookPos);
        wc.fov = fovCur; // absolute from stored base, never compounded
        if (Math.abs(fovCur - tmp.lastFov) > 0.001) {
          tmp.lastFov = fovCur;
          wc.updateProjectionMatrix();
        }
        wc.updateMatrixWorld();

        // --- smoke / skids at rear wheels (root-local +-0.70, z +1.241)
        buildFx(T);
        if (fx) {
          root.localToWorld(tmp.wheelL.set(-0.70, 0.28, 1.241));
          root.localToWorld(tmp.wheelR.set(0.70, 0.28, 1.241));
          fx.sMat.uniforms.uScale.value =
            window.innerHeight * Math.min(window.devicePixelRatio || 1, 2) * 0.5 /
            Math.tan(fovCur * Math.PI / 360);
          updateFx(st, dtRaw, dt, Math.abs(beta) > 0.18 && absSpeed > 6, beta, absSpeed, target.y);
        }
        needSnap = false;
      }
    };
    paint();
  })();

  // ------------------------------------------------------------------ scenery
  window.__lallaDress = function (env) {
    window.__lallaChase?.setEnv(env);
    const { T, scene, roadX, roadLevel, roadSurface, roadSlope, lallaRow, lallaGladeWidth, lallaBends, lightUniforms, WORLD_LIGHT } = env;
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
    //  Plateau start by the mausoleum, hairpin switchbacks down the cliff,
    //  valley + Tlemcen on -x, rocky cliff on +x, cable car crossing mid-run.
    // =====================================================================
    const ENTRANCE_S = 24;
    // normal road entrance: direction sign only, no start arch

    // --- mausoleum landmark on the plateau (cliff side, near start)
    {
      const s = 105, off = edgeAt(s, 1) + 24;
      box(s, off, 0, 13, 5.2, 13, [0.52, 0.50, 0.45]);
      box(s, off, 5.2, 13.6, 0.5, 13.6, [0.06, 0.30, 0.24]);
      sphere(s, off, 5.4, 8.6, 5.6, 8.6, [0.10, 0.42, 0.34]);
      cyl(s, off, 10.6, 0.22, 2.4, 0.22, [0.65, 0.55, 0.25]);
      sphere(s, off, 12.8, 0.55, 0.55, 0.55, [1.5, 1.15, 0.45], "emis");
      // minaret
      box(s + 9, off + 4, 0, 2.0, 15, 2.0, [0.50, 0.48, 0.43]);
      box(s + 9, off + 4, 11.5, 2.7, 0.5, 2.7, [0.06, 0.30, 0.24]);
      cone(s + 9, off + 4, 15, 2.5, 3.4, 2.5, [0.10, 0.42, 0.34]);
      // arched windows facing the road (emissive warm)
      for (let i = -2; i <= 2; i++) box(s + i * 2.4, off - 6.55, 1.2, 0.1, 2.6, 1.1, [1.6, 1.05, 0.5], 0, "emis");
      exclude(s - 12, s + 16, 1, off - 9, off + 9);
    }

    // --- signs (neutral text only)
    addSign(150, -(edgeAt(150, -1) + 3.2), 2.2, 7.5, 1.5, "ls:plateau",
      { text: "LALLA SETTI", bg: "#0d4f3a", fg: "#f4f1e6", stripe: "#c8a24a", font: "900 ", cw: 768, ch: 144, fs: 92 });
    addSign(2620, -(edgeAt(2620, -1) + 3.2), 2.2, 7.5, 1.5, "ls:tlemcen",
      { text: "TLEMCEN", bg: "#0d4f3a", fg: "#f4f1e6", stripe: "#c8a24a", font: "900 ", cw: 768, ch: 144, fs: 104 });
    addSign(1300, edgeAt(1300, 1) + 3.0, 2.0, 6.4, 1.3, "ls:viewpoint",
      { text: "LALLA SETTI", bg: "#0d4f3a", fg: "#f4f1e6", stripe: "#c8a24a", font: "900 ", cw: 768, ch: 144, fs: 92 });
    // bend warning signs (station, outside side, advisory km/h)
    for (const [s, side, txt] of [[150, 1, "40"], [545, -1, "35"], [740, 1, "40"], [1115, -1, "35"],
                                  [1318, 1, "40"], [1745, -1, "35"], [1940, 1, "40"], [2345, -1, "45"]])
      distanceBoard(s, side, txt);

    // normal road: no circuit tyre walls; guardrail + rock cut instead

    // --- metal guardrail on the valley side only; rocky cut slope on +x
    for (let s = -90; s < env.worldEnd - 40; s += 6) {
      armcoRun(-1, s, Math.min(s + 6, env.worldEnd - 40), 1.6);
      armcoRun(1, s, Math.min(s + 6, env.worldEnd - 40), 1.6);
    }
    // --- viewpoint parking laybys on the valley side: asphalt patch,
    //     low concrete barrier, streetlight (lamps come from roadLamps)
    for (const s of [520, 1085, 1620, 2180]) {
      const off = -(edgeAt(s, -1) + 3.4);
      box(s, off, -0.02, 6.4, 0.10, 34, [0.075, 0.073, 0.070]);
      box(s, off - 3.1, 0, 0.45, 0.55, 34, [0.40, 0.39, 0.36]);
      cyl(s - 14, off + 2.6, 0, 0.09, 6.2, 0.09, [0.16, 0.17, 0.19]);
      box(s - 14, off + 1.6, 6.1, 2.0, 0.12, 0.35, [0.16, 0.17, 0.19]);
      box(s - 14, off + 0.8, 5.95, 0.55, 0.14, 0.30, [1.5, 1.05, 0.5], 0, "emis");
      exclude(s - 20, s + 20, -1, Math.abs(off) - 4, Math.abs(off) + 5);
    }
    // --- plateau leisure park near the mausoleum: lawn, small lake,
    //     cafe terrace block, cable-car top station
    {
      const s = 150, off = edgeAt(s, 1) + 34;
      box(s, off, -0.05, 30, 0.12, 46, [0.10, 0.20, 0.07]);
      box(s + 6, off + 6, 0.02, 13, 0.10, 18, [0.10, 0.28, 0.38]);
      box(s - 14, off - 4, 0, 10, 3.6, 14, [0.50, 0.46, 0.40]);
      box(s - 14, off - 4, 3.6, 11, 0.35, 15, [0.30, 0.16, 0.10]);
      for (let i = 0; i < 4; i++) box(s - 14, off - 11.2, 0.8, 0.08, 1.8, 1.6, [1.4, 0.95, 0.45], 0, "emis");
      // playground hints
      box(s + 16, off - 8, 0, 0.25, 2.6, 0.25, [0.55, 0.12, 0.08]);
      box(s + 16, off - 5, 0, 0.25, 2.6, 0.25, [0.10, 0.25, 0.55]);
      box(s + 16, off - 6.5, 2.5, 0.2, 0.2, 3.4, [0.60, 0.45, 0.08]);
      // cable-car top station (plateau side)
      box(70, edgeAt(70, -1) + 26, 0, 16, 7, 20, [0.46, 0.44, 0.41]);
      box(70, edgeAt(70, -1) + 26, 7, 17.5, 0.5, 21.5, [0.12, 0.30, 0.26]);
      box(70, edgeAt(70, -1) + 17.8, 2.2, 12, 3.2, 0.15, [1.2, 0.85, 0.45], 0, "emis");
      exclude(40, 190, 1, off - 18, off + 18);
    }

    // --- cable car: line crossing the road mid-run + valley line
    {
      const cs = 1035;
      for (const [off, h] of [[-58, 30], [46, 24]]) {
        cyl(cs, off, -6, 1.1, h, 1.1, [0.14, 0.15, 0.17]);
        box(cs, off, h - 6.4, 5.5, 0.5, 0.5, [0.14, 0.15, 0.17]);
      }
      for (const dz of [-2.2, 2.2]) box(cs + dz, -6, 21.5, 118, 0.09, 0.09, [0.05, 0.05, 0.06]);
      for (let i = 0; i < 6; i++) {
        const off = -48 + i * 17, y = 20.5 - Math.abs(i - 2.5) * 0.7;
        cyl(cs + (i % 2 ? 2.2 : -2.2), off, y - 1.6, 0.09, 1.8, 0.09, [0.10, 0.10, 0.11]);
        box(cs + (i % 2 ? 2.2 : -2.2), off, y - 4.3, 2.0, 2.5, 2.0, i % 2 ? [0.55, 0.10, 0.07] : [0.45, 0.47, 0.50]);
        box(cs + (i % 2 ? 2.2 : -2.2), off, y - 3.4, 2.06, 0.8, 2.06, [1.2, 0.85, 0.45], 0, "emis");
      }
      // valley line running beside the descent
      for (let s = 500; s < 2300; s += 450) {
        cyl(s, -52, -14, 1.0, 34, 1.0, [0.14, 0.15, 0.17]);
        box(s, -52, 19.4, 0.5, 0.5, 5.5, [0.14, 0.15, 0.17]);
        box(s + 225, -52, 19.8, 0.09, 0.09, 452, [0.05, 0.05, 0.06]);
        for (let i = 0; i < 3; i++) {
          const gs = s + 90 + i * 140;
          cyl(gs, -52, 17.9, 0.09, 1.9, 0.09, [0.10, 0.10, 0.11]);
          box(gs, -52, 15.2, 2.0, 2.5, 2.0, i % 2 ? [0.45, 0.47, 0.50] : [0.55, 0.10, 0.07]);
        }
      }
    }

    // --- Tlemcen below: hazy city blocks + minarets on the valley side
    for (let s = 240; s < 2750; s += 150) {
      for (let i = 0; i < 14; i++) {
        const h1 = hash(s * 0.91 + i * 13.7), h2 = hash(s * 1.37 + i * 7.1);
        const bs = s + (h1 - 0.5) * 130, off = -(92 + h2 * 70);
        const bh = 7 + h1 * 15;
        const warm = 0.34 + h2 * 0.16;
        box(bs, off, -40, 9 + h2 * 12, bh, 9 + h1 * 10, [warm, warm * 0.92, warm * 0.78]);
        if (i % 5 === 0) box(bs, off, -40 + bh * 0.55, 9.4 + h2 * 12, 0.7, 9.4 + h1 * 10, [1.1, 0.78, 0.42], 0, "emis");
      }
      if (Math.floor(s / 150) % 3 === 0) {
        const off = -(105 + hash(s) * 40);
        box(s, off, -40, 2.2, 30, 2.2, [0.46, 0.44, 0.39]);
        cone(s, off, -10, 3.0, 5.5, 3.0, [0.10, 0.38, 0.30]);
      }
    }

    // tall Mansourah-like minaret standing over the city haze
    box(1500, -150, -40, 4.5, 58, 4.5, [0.48, 0.44, 0.38]);
    box(1500, -150, 18, 5.6, 1.0, 5.6, [0.10, 0.38, 0.30]);
    // --- pine forest + cliff rocks
    for (const [ga, gb, gside, gw] of env.lallaGlades) {
      for (const side of gside === 0 ? [-1, 1] : [gside]) {
        for (let s = ga + 10; s < gb - 10; s += 7.6) {
          for (let row = 0; row < 3; row++) {
            const h1 = hash(s * 0.37 + row * 17.3 + side * 5.1);
            if (h1 < (side > 0 ? 0.22 : 0.42)) continue;
            const gap = lallaGladeWidth(s, side);
            const offAbs = edgeAt(s, side) + 11.0 + row * 5.2 + (h1 - 0.5) * 3.0;
            if (offAbs > edgeAt(s, side) + gap + 6) continue;
            if (blocked(s, side * offAbs)) continue;
            if (Math.abs(s - ENTRANCE_S) < 10) continue;
            poplar(s + (h1 - 0.4) * 2.5, side, offAbs, 8.5 + hash(s * 1.7 + row * 3.3 + side) * 5.5);
          }
          if (side > 0 && hash(s * 2.9) > 0.55) {
            const offAbs = edgeAt(s, 1) + 7.5 + hash(s * 1.3) * 5;
            if (!blocked(s, offAbs)) cone(s, offAbs, -0.4, 2.6 + hash(s) * 2.4, 2.2 + hash(s * 3.1) * 2.6, 2.6, [0.20, 0.15, 0.11]);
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
    matLit.name = "Lalla structures and garlands";
    const matEmis = new T.ShaderMaterial({ uniforms: { ...lightUniforms }, vertexShader: LIT_VERT, fragmentShader: EMIS_FRAG });
    matEmis.name = "Lalla lit windows and beacons";
    const matFence = new T.ShaderMaterial({ uniforms: { ...lightUniforms, fenceMap: { value: fenceTexture() } }, vertexShader: FENCE_VERT, fragmentShader: FENCE_FRAG, side: T.DoubleSide });
    matFence.name = "Lalla catch fencing";
    const signMats = new Map();
    function signMat(key) {
      let m = signMats.get(key);
      if (!m) {
        m = new T.ShaderMaterial({ uniforms: { ...lightUniforms, signMap: { value: makeCanvasTex(key) } }, vertexShader: SIGN_VERT, fragmentShader: SIGN_FRAG, side: T.DoubleSide });
        m.name = "Lalla board " + key;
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
      buildMerged(b.lit, matLit, "Lalla dressing " + key);
      buildMerged(b.emis, matEmis, "Lalla lights " + key);
      const fb = b.fence;
      if (fb.pos.length) {
        const geo = new T.BufferGeometry();
        geo.setAttribute("position", new T.Float32BufferAttribute(fb.pos, 3));
        geo.setAttribute("normal", new T.Float32BufferAttribute(fb.nor, 3));
        geo.setAttribute("uv", new T.Float32BufferAttribute(fb.uv, 2));
        geo.setIndex(fb.idx);
        geo.computeBoundingSphere();
        const mesh = new T.Mesh(geo, matFence);
        mesh.name = "Lalla catch fence " + key;
        scene.add(mesh);
        meshes++;
      }
      for (const sg of b.signs) {
        const mesh = new T.Mesh(unitPlane, signMat(sg.key));
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(sg.matrix);
        mesh.matrixWorldNeedsUpdate = true;
        mesh.name = "Lalla board " + sg.key;
        scene.add(mesh);
        meshes++;
      }
    }
    return { meshes, chunks: chunks.size, textures: texCache.size };
  };
})();
