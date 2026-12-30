// Unified input: keyboard, gamepad (standard mapping) and on-screen touch buttons.
export function createInput() {
  const keys = new Set();
  const edges = new Set();
  const touch = { left: false, right: false, gas: false, brake: false };
  const state = {
    throttle: 0, brake: 0, steer: 0, shiftUp: false, shiftDown: false,
    usingTouch: false, usingPad: false,
  };
  let padPrev = [];
  const actions = new Set();

  const KEY_ACTIONS = {
    KeyC: 'camera', KeyR: 'reset', KeyP: 'pause', Escape: 'pause', Enter: 'confirm',
    KeyM: 'manual', KeyU: 'mute', KeyH: 'help', Space: 'confirm',
  };
  const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

  addEventListener('keydown', (e) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    state.usingTouch = false;
    const act = KEY_ACTIONS[e.code];
    if (act) actions.add(act);
    if (e.code === 'KeyE' || e.code === 'PageUp') edges.add('shiftUp');
    if (e.code === 'KeyQ' || e.code === 'PageDown') edges.add('shiftDown');
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); });
  addEventListener('blur', () => { keys.clear(); });

  function bindTouch(root = document) {
    const bind = (id, on, off) => {
      const el = root.getElementById ? root.getElementById(id) : root.querySelector('#' + id);
      if (!el) return;
      const down = (e) => { e.preventDefault(); state.usingTouch = true; on(); el.classList.add('active'); };
      const up = (e) => { if (e) e.preventDefault(); off(); el.classList.remove('active'); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };
    bind('tLeft', () => { touch.left = true; }, () => { touch.left = false; });
    bind('tRight', () => { touch.right = true; }, () => { touch.right = false; });
    bind('tGas', () => { touch.gas = true; }, () => { touch.gas = false; });
    bind('tBrake', () => { touch.brake = true; }, () => { touch.brake = false; });
    const cam = root.getElementById ? root.getElementById('tCam') : root.querySelector('#tCam');
    if (cam) cam.addEventListener('pointerdown', (e) => { e.preventDefault(); actions.add('camera'); });
    const rst = root.getElementById ? root.getElementById('tReset') : root.querySelector('#tReset');
    if (rst) rst.addEventListener('pointerdown', (e) => { e.preventDefault(); actions.add('reset'); });
    const shift = root.getElementById ? root.getElementById('tShift') : root.querySelector('#tShift');
    if (shift) {
      shift.addEventListener('pointerdown', (e) => { e.preventDefault(); edges.add('shiftUp'); state.usingTouch = true; });
      shift.addEventListener('contextmenu', (e) => { e.preventDefault(); edges.add('shiftDown'); });
    }
  }

  function readPad() {
    state.usingPad = false;
    if (!navigator.getGamepads) return null;
    let pad = null;
    try {
      const pads = navigator.getGamepads();
      for (const p of pads) if (p && p.connected) { pad = p; break; }
    } catch (e) { return null; }
    if (!pad) return null;
    state.usingPad = true;
    const b = pad.buttons || [];
    const pressed = (i) => !!(b[i] && b[i].pressed);
    const val = (i) => (b[i] ? b[i].value : 0);
    const st = (pad.axes[0] || 0);
    const dz = Math.abs(st) < 0.12 ? 0 : st;
    const steer = Math.sign(dz) * Math.pow(Math.abs(dz), 1.35);
    const gas = Math.max(val(7), pressed(0) ? 0 : 0);
    const brk = Math.max(val(6), pressed(0) ? 0 : 0);
    // edge detection on buttons: A(0) camera? use Y(3)=camera, B(1)=reset, X(2)=shift up, RB(5)=shift up, LB(4)=shift down, Start(9)=pause
    const edge = (i, name) => { const now = pressed(i); if (now && !padPrev[i]) actions.add(name); };
    edge(3, 'camera'); edge(1, 'reset'); edge(9, 'pause');
    if (pressed(5) && !padPrev[5]) edges.add('shiftUp');
    if (pressed(4) && !padPrev[4]) edges.add('shiftDown');
    if (pressed(2) && !padPrev[2]) actions.add('manual');
    if (pressed(0) && !padPrev[0]) actions.add('confirm');
    padPrev = b.map((x) => x.pressed);
    return { steer, gas, brk };
  }

  function read() {
    const pad = readPad();
    const left = keys.has('KeyA') || keys.has('ArrowLeft') || touch.left;
    const right = keys.has('KeyD') || keys.has('ArrowRight') || touch.right;
    const gasKey = keys.has('KeyW') || keys.has('ArrowUp') || touch.gas;
    const brkKey = keys.has('KeyS') || keys.has('ArrowDown') || touch.brake;
    let steer = (right ? 1 : 0) - (left ? 1 : 0);
    let throttle = gasKey ? 1 : 0;
    let brake = brkKey ? 1 : 0;
    if (pad) {
      if (Math.abs(pad.steer) > 0.01) steer = pad.steer;
      throttle = Math.max(throttle, pad.gas);
      brake = Math.max(brake, pad.brk);
    }
    state.steer = Math.max(-1, Math.min(1, steer));
    state.throttle = Math.max(0, Math.min(1, throttle));
    state.brake = Math.max(0, Math.min(1, brake));
    state.shiftUp = edges.has('shiftUp');
    state.shiftDown = edges.has('shiftDown');
    return state;
  }

  function takeEdges() {
    const out = { shiftUp: edges.has('shiftUp'), shiftDown: edges.has('shiftDown'), actions: new Set(actions) };
    edges.clear();
    actions.clear();
    return out;
  }
  function consumeAction(name) {
    if (actions.has(name)) { actions.delete(name); return true; }
    return false;
  }
  function clearEdges() { edges.clear(); actions.clear(); }

  addEventListener('contextmenu', (e) => {
    if (state.usingTouch) e.preventDefault();
  });

  return { read, takeEdges, consumeAction, clearEdges, bindTouch, state, keys, touch };
}
