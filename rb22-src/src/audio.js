// Procedural WebAudio: V6 turbo-hybrid engine, hybrid whine, wind, tyre scrub, snow rumble, UI beeps.
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.masterVolume = 0.6;
  }

  init() {
    if (this.ready) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch (e) { return; }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.masterVolume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 20; comp.ratio.value = 5; comp.attack.value = 0.005; comp.release.value = 0.18;
    this.master.connect(comp); comp.connect(ctx.destination);

    // ---------------------------------------------------------- engine
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0.0001;
    this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 600; this.engFilter.Q.value = 2.2;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 1.7); }
    shaper.curve = curve;
    this.engGain.connect(this.engFilter); this.engFilter.connect(shaper); shaper.connect(this.master);

    this.oscs = [];
    const mk = (type, freq, gain, detune = 0) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
      const g = ctx.createGain(); g.gain.value = gain;
      o.connect(g); g.connect(this.engGain); o.start();
      this.oscs.push({ o, g, base: freq });
      return o;
    };
    this.oscMain = mk('sawtooth', 200, 0.5);
    this.oscMain2 = mk('sawtooth', 200, 0.35, 11);
    this.oscSub = mk('square', 100, 0.28, -6);
    this.oscHi = mk('sawtooth', 400, 0.16, 5);

    // hybrid MGU-K whine
    this.whine = ctx.createOscillator(); this.whine.type = 'sawtooth'; this.whine.frequency.value = 3000;
    this.whineFilter = ctx.createBiquadFilter(); this.whineFilter.type = 'bandpass'; this.whineFilter.frequency.value = 3200; this.whineFilter.Q.value = 6;
    this.whineGain = ctx.createGain(); this.whineGain.gain.value = 0.0001;
    this.whine.connect(this.whineFilter); this.whineFilter.connect(this.whineGain); this.whineGain.connect(this.master);
    this.whine.start();

    // turbo whistle
    this.turbo = ctx.createOscillator(); this.turbo.type = 'sine'; this.turbo.frequency.value = 5000;
    this.turboGain = ctx.createGain(); this.turboGain.gain.value = 0.0001;
    this.turbo.connect(this.turboGain); this.turboGain.connect(this.master); this.turbo.start();

    // ---------------------------------------------------------- noise source
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };

    // wind
    this.windSrc = noise();
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 420; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.0001;
    this.windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.master);

    // tyre scrub
    this.scrubSrc = noise();
    this.scrubFilter = ctx.createBiquadFilter(); this.scrubFilter.type = 'bandpass'; this.scrubFilter.frequency.value = 1350; this.scrubFilter.Q.value = 2.4;
    this.scrubGain = ctx.createGain(); this.scrubGain.gain.value = 0.0001;
    this.scrubSrc.connect(this.scrubFilter); this.scrubFilter.connect(this.scrubGain); this.scrubGain.connect(this.master);

    // snow / off-track rumble
    this.snowSrc = noise();
    this.snowFilter = ctx.createBiquadFilter(); this.snowFilter.type = 'lowpass'; this.snowFilter.frequency.value = 520; this.snowFilter.Q.value = 0.8;
    this.snowGain = ctx.createGain(); this.snowGain.gain.value = 0.0001;
    this.snowSrc.connect(this.snowFilter); this.snowFilter.connect(this.snowGain); this.snowGain.connect(this.master);

    this.ready = true;
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.masterVolume, this.ctx.currentTime, 0.03);
  }

  update(s, dt) {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = Math.max(1200, s.rpm || 0);
    const thr = Math.max(0, Math.min(1, s.throttle || 0));
    const spd = Math.max(0, s.speed || 0);
    const active = s.active ? 1 : 0;
    // V6 firing frequency: rpm/60 * 3, plus harmonics
    const f = (rpm / 60) * 3;
    const fMain = f * 0.5;
    this.oscMain.frequency.setTargetAtTime(fMain, t, 0.015);
    this.oscMain2.frequency.setTargetAtTime(fMain * 1.004, t, 0.015);
    this.oscSub.frequency.setTargetAtTime(fMain * 0.5, t, 0.015);
    this.oscHi.frequency.setTargetAtTime(fMain * 2.01, t, 0.015);
    const load = 0.22 + 0.55 * thr;
    this.engGain.gain.setTargetAtTime((0.035 + 0.11 * load) * active, t, 0.03);
    this.engFilter.frequency.setTargetAtTime(320 + 2400 * thr + rpm * 0.14, t, 0.04);
    this.engFilter.Q.setTargetAtTime(1.5 + thr * 3.0, t, 0.05);

    // hybrid whine
    const wh = (rpm / 15200) * 5200 + 1400;
    this.whine.frequency.setTargetAtTime(wh, t, 0.02);
    this.whineFilter.frequency.setTargetAtTime(wh * 1.2, t, 0.03);
    this.whineGain.gain.setTargetAtTime((0.006 + 0.020 * thr) * (rpm / 15200 + 0.2) * active, t, 0.04);
    this.turbo.frequency.setTargetAtTime(1800 + (rpm / 15200) * 5200 + thr * 1800, t, 0.03);
    this.turboGain.gain.setTargetAtTime(0.012 * thr * (0.3 + rpm / 15200) * active, t, 0.05);

    // wind + tyre + snow
    const spdN = Math.min(1.4, spd / 95);
    this.windFilter.frequency.setTargetAtTime(300 + spd * 14, t, 0.08);
    this.windGain.gain.setTargetAtTime((0.05 * spdN * spdN + 0.01 * spdN) * active, t, 0.08);
    const slip = Math.max(Math.abs(s.slipF || 0), Math.abs(s.slipR || 0));
    const scrubAmt = Math.max(0, Math.min(1, (slip - 0.09) * 3.2)) * Math.min(1, spd / 14);
    this.scrubFilter.frequency.setTargetAtTime(900 + slip * 900 + spd * 4, t, 0.05);
    this.scrubGain.gain.setTargetAtTime(0.075 * scrubAmt * active, t, 0.04);
    const snow = s.offTrack ? Math.min(1, spd / 9) : 0;
    this.snowFilter.frequency.setTargetAtTime(360 + spd * 8, t, 0.05);
    this.snowGain.gain.setTargetAtTime(0.16 * snow * active, t, 0.05);
  }

  // one-shot: short noise burst with filter sweep (used for shift pops and impacts)
  burst(freq = 800, dur = 0.09, gain = 0.25, type = 'bandpass', q = 1.2) {
    if (!this.ready || !this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = freq; flt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(t, Math.random()); src.stop(t + dur + 0.02);
  }

  shift(up = true) {
    this.burst(up ? 1500 : 1000, 0.07, 0.22, 'bandpass', 2.0);
  }

  impact(strength = 1) {
    this.burst(160, 0.22, Math.min(0.5, 0.18 + strength * 0.2), 'lowpass', 0.8);
  }

  beep(freq = 660, dur = 0.14, gain = 0.16, type = 'sine') {
    if (!this.ready || !this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.03);
  }
}
