// DOM HUD, minimap, start lights, menus and banners.
export function fmtTime(t) {
  if (t == null || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

export function createHud() {
  const $ = (id) => document.getElementById(id);
  const el = {
    loading: $('loading'), loadingText: $('loadingText'),
    menu: $('menu'), pause: $('pause'), hud: $('hud'),
    lapTime: $('lapTime'), bestTime: $('bestTime'), lastTime: $('lastTime'), lapNum: $('lapNum'),
    speed: $('speed'), gear: $('gear'), rpmFill: $('rpmFill'), rpmTicks: $('rpmTicks'), aeroPill: $('aeroPill'), surfacePill: $('surfacePill'),
    status: $('status'), hints: $('hints'), banner: $('banner'), lights: $('lights'),
    mini: $('minimap'), offTrack: $('offTrack'), touch: $('touch'), bigCount: $('bigCount'),
    btnStart: $('btnStart'), btnCam: $('btnCam'), btnManual: $('btnManual'), btnAssist: $('btnAssist'), btnMute: $('btnMute'),
    btnResume: $('btnResume'), btnRestart: $('btnRestart'), btnCam2: $('btnCam2'),
    menuBest: $('menuBest'), camLabel: $('camLabel'),
  };
  const miniCtx = el.mini ? el.mini.getContext('2d') : null;
  let miniBg = null, miniMap = null;
  let bannerTimer = 0;
  let lastLapStr = '', lastBestStr = '', lastSpeed = -1, lastGear = '', lastRpmPct = -1, lastAero = null, lastSurf = null, lastStatus = '';
  const isCoarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  function buildMinimap(layout, startPoint) {
    const W = 190, H = 190, pad = 16;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < layout.N; i++) {
      minX = Math.min(minX, layout.x[i]); maxX = Math.max(maxX, layout.x[i]);
      minZ = Math.min(minZ, layout.z[i]); maxZ = Math.max(maxZ, layout.z[i]);
    }
    const span = Math.max(maxX - minX, maxZ - minZ);
    const sc = (Math.min(W, H) - pad * 2) / span;
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    miniMap = (x, z) => [W / 2 + (x - cx) * sc, H / 2 + (z - cz) * sc];
    const cv = document.createElement('canvas');
    cv.width = W * 2; cv.height = H * 2;
    const g = cv.getContext('2d'); g.scale(2, 2);
    g.lineJoin = 'round'; g.lineCap = 'round';
    const path = () => { g.beginPath(); for (let i = 0; i <= layout.N; i += 4) { const [px, py] = miniMap(layout.x[i % layout.N], layout.z[i % layout.N]); if (i === 0) g.moveTo(px, py); else g.lineTo(px, py); } g.closePath(); };
    path(); g.strokeStyle = 'rgba(6,10,18,0.85)'; g.lineWidth = 8; g.stroke();
    path(); g.strokeStyle = 'rgba(210,225,245,0.9)'; g.lineWidth = 4.2; g.stroke();
    // corner dots
    g.fillStyle = '#cf122e';
    const [sx, sy] = miniMap(layout.x[0], layout.z[0]);
    g.beginPath(); g.arc(sx, sy, 3.4, 0, Math.PI * 2); g.fill();
    // car
    if (el.mini) el.mini.width = W * 2, el.mini.height = H * 2;
    miniBg = cv; el.mini.style.width = W + 'px'; el.mini.style.height = H + 'px';
    drawMinimap(0, 0, 0, null);
  }

  function drawMinimap(x, z, yaw, q) {
    if (!miniCtx || !miniBg || !miniMap) return;
    const W = 190, H = 190;
    miniCtx.setTransform(2, 0, 0, 2, 0, 0);
    miniCtx.clearRect(0, 0, W, H);
    miniCtx.drawImage(miniBg, 0, 0, W, H);
    const [px, py] = miniMap(x, z);
    // heading: car forward world = (-sin yaw, -cos yaw); map x->x, z->y
    const fx = -Math.sin(yaw), fy = -Math.cos(yaw);
    miniCtx.save();
    miniCtx.translate(px, py);
    miniCtx.rotate(Math.atan2(fy, fx) + Math.PI / 2);
    miniCtx.fillStyle = '#ffc21a';
    miniCtx.strokeStyle = '#0a1020'; miniCtx.lineWidth = 2;
    miniCtx.beginPath(); miniCtx.moveTo(0, -8); miniCtx.lineTo(5.5, 6); miniCtx.lineTo(0, 3.5); miniCtx.lineTo(-5.5, 6); miniCtx.closePath();
    miniCtx.fill(); miniCtx.stroke();
    miniCtx.restore();
    miniCtx.beginPath(); miniCtx.arc(px, py, 13, 0, Math.PI * 2); miniCtx.strokeStyle = 'rgba(255,194,26,0.35)'; miniCtx.lineWidth = 1.5; miniCtx.stroke();
  }

  // rpm ticks in dash
  if (el.rpmTicks) {
    el.rpmTicks.innerHTML = '';
    for (let i = 0; i < 20; i++) {
      const d = document.createElement('i');
      d.style.background = i < 7 ? '#2ee06a' : i < 14 ? '#ffd12e' : i < 17 ? '#ff6a2a' : '#4fb0ff';
      el.rpmTicks.appendChild(d);
    }
  }
  let tickEls = el.rpmTicks ? Array.from(el.rpmTicks.children) : [];

  function setLights(nRed, green = false) {
    if (!el.lights) return;
    el.lights.classList.toggle('on', nRed > 0 || green);
    el.lights.classList.toggle('green', green);
    const cols = el.lights.querySelectorAll('.lamp');
    cols.forEach((c, i) => {
      c.classList.toggle('lit', green || i < nRed);
      c.classList.toggle('go', green);
    });
  }

  function showBanner(text, sub = '', cls = '') {
    if (!el.banner) return;
    el.banner.innerHTML = `<div class="b-main">${text}</div>${sub ? `<div class="b-sub">${sub}</div>` : ''}`;
    el.banner.className = 'show ' + cls;
    bannerTimer = 3.2;
  }

  function showBig(text, sub = '', cls = '') {
    if (!el.bigCount) return;
    if (!text) { el.bigCount.className = ''; el.bigCount.textContent = ''; return; }
    el.bigCount.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
    el.bigCount.className = 'show ' + cls;
  }

  function update(dt, s) {
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) el.banner.classList.remove('show'); }
    const lapStr = fmtTime(s.curLap);
    if (lapStr !== lastLapStr) { lastLapStr = lapStr; el.lapTime.textContent = lapStr; }
    const bestStr = fmtTime(s.bestLap);
    if (bestStr !== lastBestStr) { lastBestStr = bestStr; el.bestTime.textContent = bestStr; el.lastTime.textContent = fmtTime(s.lastLap); }
    el.lapNum.textContent = s.lap;
    const spd = Math.round(Math.abs(s.speed) * 3.6);
    if (spd !== lastSpeed) { lastSpeed = spd; el.speed.textContent = spd; }
    const gtxt = s.reversing ? 'R' : s.manual ? String(s.gear) : String(s.gear);
    if (gtxt !== lastGear) { lastGear = gtxt; el.gear.textContent = gtxt; }
    const pct = Math.max(0, Math.min(1, (s.rpm - 4000) / (15200 - 4000)));
    if (Math.abs(pct - lastRpmPct) > 0.004) {
      lastRpmPct = pct;
      if (el.rpmFill) el.rpmFill.style.width = (pct * 100).toFixed(1) + '%';
      if (tickEls.length) {
        const lit = Math.round(pct * tickEls.length);
        tickEls.forEach((c, i) => c.classList.toggle('lit', i < lit));
      }
      if (el.rpmTicks) el.rpmTicks.classList.toggle('hot', s.rpm > 13800);
    }
    const aero = s.aeroOpen ? 1 : 0;
    if (aero !== lastAero) { lastAero = aero; el.aeroPill.classList.toggle('on', aero === 1); }
    const surf = s.offTrack ? 1 : 0;
    if (surf !== lastSurf) { lastSurf = surf; el.surfacePill.classList.toggle('warn', surf === 1); el.offTrack.classList.toggle('show', surf === 1); }
    const statusTxt = `${s.manual ? 'MANUAL' : 'AUTO'} · TC ${Math.round(s.assist * 100)}% · ${s.camName}`;
    if (statusTxt !== lastStatus) { lastStatus = statusTxt; el.status.textContent = statusTxt; }
    drawMinimap(s.x, s.z, s.yaw);
  }

  function showTouch(show) {
    if (!el.touch) return;
    const on = !!(show || isCoarse);
    el.touch.classList.toggle('show', on);
    document.body.classList.toggle('touch', on);
  }
  function setMenuVisible(v) { el.menu.classList.toggle('hidden', !v); }
  function setPauseVisible(v) { el.pause.classList.toggle('hidden', !v); }
  function setHudVisible(v) { el.hud.classList.toggle('hidden', !v); }
  function setLoading(v, text) { el.loading.classList.toggle('hidden', !v); if (text) el.loadingText.textContent = text; }
  function setHints(v) { if (el.hints) el.hints.classList.toggle('collapsed', !v); }
  function setMenuInfo({ best, manual, assist, camera }) {
    if (el.menuBest) el.menuBest.textContent = best == null ? 'No lap recorded yet' : `Local best: ${fmtTime(best)}`;
    if (el.btnManual) el.btnManual.textContent = `Gearbox: ${manual ? 'Manual' : 'Auto'}`;
    if (el.btnAssist) el.btnAssist.textContent = `Stability assist: ${Math.round(assist * 100)}%`;
    if (el.btnCam) el.btnCam.textContent = `Camera: ${camera}`;
    if (el.btnMute) el.btnMute.textContent = `Sound: ${soundOn ? 'On' : 'Off'}`;
  }
  let soundOn = true;

  return {
    el, buildMinimap, update, setLights, showBanner, showBig, showTouch, drawMinimap,
    setMenuVisible, setPauseVisible, setHudVisible, setLoading, setHints, setMenuInfo,
    setSound(on) { soundOn = on; },
  };
}
