const SCALE_HZ = [
  146.83, 164.81, 185.0, 220.0, 246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33,
];

export class CalmAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.reverb = null;
    this.delay = null;
    this.droneGain = null;
    this.droneFilter = null;
    this.padGain = null;
    this.padFilter = null;
    this.lastNoteAt = 0;
    this.started = false;
    this.enabled = false;
    this.running = true;
    this.voice = 'bowls';
    this.volume = 0.7;
  }

  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;

    const ctx = new AC();
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    comp.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(comp);
    this.master = master;

    // 2.8 s stereo algorithmic impulse response reverb
    const len = Math.floor(ctx.sampleRate * 2.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.7);
        const n = Math.random() * 2 - 1;
        lp = lp * 0.72 + n * 0.28;
        ch[i] = lp * env * 0.7;
      }
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.55;
    verb.connect(verbOut);
    verbOut.connect(master);
    this.reverb = verb;

    // Filtered feedback delay
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.39;
    const dFilter = ctx.createBiquadFilter();
    dFilter.type = 'lowpass';
    dFilter.frequency.value = 2200;
    const dFb = ctx.createGain();
    dFb.gain.value = 0.36;
    const dOut = ctx.createGain();
    dOut.gain.value = 0.28;
    delay.connect(dFilter);
    dFilter.connect(dFb);
    dFb.connect(delay);
    dFilter.connect(dOut);
    dOut.connect(master);
    dOut.connect(verb);
    this.delay = delay;

    // Warm drone bed for bowls & chimes
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 260;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.0001;
    [73.42, 110.0, 146.83].forEach((f, idx) => {
      const o = ctx.createOscillator();
      o.type = idx === 0 ? 'sine' : 'triangle';
      o.frequency.value = f * (idx === 2 ? 1.002 : 1);
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.14 : 0.045;
      o.connect(g);
      g.connect(droneFilter);
      o.start();
    });
    droneFilter.connect(droneGain);
    droneGain.connect(master);
    droneGain.connect(verb);
    this.droneGain = droneGain;
    this.droneFilter = droneFilter;

    // Continuous Dmaj9 ocean pad + brownian breath noise
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 420;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.0001;
    [146.83, 185.0, 220.0, 277.18, 329.63].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 === 0 ? 'sine' : 'triangle';
      o.frequency.value = f * (1 + (i - 2) * 0.0018);
      const g = ctx.createGain();
      g.gain.value = 0.032;
      o.connect(g);
      g.connect(padFilter);
      o.start();
    });

    const nLen = ctx.sampleRate * 3;
    const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nd = nBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < nLen; i++) {
      last = (last + 0.025 * (Math.random() * 2 - 1)) / 1.025;
      nd[i] = last * 2.5;
    }
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    nSrc.loop = true;
    const nG = ctx.createGain();
    nG.gain.value = 0.055;
    nSrc.connect(nG);
    nG.connect(padFilter);
    nSrc.start();

    padFilter.connect(padGain);
    padGain.connect(master);
    padGain.connect(verb);
    this.padGain = padGain;
    this.padFilter = padFilter;

    this.started = true;
    return true;
  }

  _targetMasterGain() {
    return Math.max(0.0001, 0.45 * this.volume);
  }

  setEnabled(on, running = this.running) {
    this.enabled = on;
    this.running = running;
    if (on) {
      if (!this.init()) return false;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(running ? this._targetMasterGain() : 0.0001, t, 0.22);
      this.applyVoice();
    } else if (this.ctx) {
      this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.18);
    }
    return true;
  }

  syncRun(running) {
    this.running = running;
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    if (running) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.master.gain.setTargetAtTime(this._targetMasterGain(), t, 0.2);
      this.applyVoice();
    } else {
      this.master.gain.setTargetAtTime(0.0001, t, 0.18);
    }
  }

  setVoice(voice) {
    this.voice = voice;
    this.applyVoice();
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (!this.ctx || !this.enabled || !this.running) return;
    this.master.gain.setTargetAtTime(this._targetMasterGain(), this.ctx.currentTime, 0.08);
  }

  applyVoice() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const isPad = this.voice === 'ambient_pad';
    const isChimes = this.voice === 'chimes';
    this.droneGain.gain.setTargetAtTime(isPad ? 0.0001 : isChimes ? 0.09 : 0.22, t, 0.35);
    this.padGain.gain.setTargetAtTime(isPad ? 0.55 : 0.0001, t, 0.45);
  }

  modulate(speedNorm, heightNorm) {
    if (!this.ctx || !this.enabled || !this.running) return;
    const t = this.ctx.currentTime;
    this.droneFilter.frequency.setTargetAtTime(180 + heightNorm * 280, t, 0.25);
    this.padFilter.frequency.setTargetAtTime(240 + heightNorm * 580 + speedNorm * 160, t, 0.45);
  }

  trigger(angleNorm, speedNorm) {
    if (!this.ctx || !this.enabled || !this.running) return;
    if (this.voice === 'ambient_pad') return;

    const t = this.ctx.currentTime;
    const cooldown = this.voice === 'chimes' ? 0.45 : 0.9;
    if (t - this.lastNoteAt < cooldown) return;
    this.lastNoteAt = t;

    const idx = Math.max(0, Math.min(SCALE_HZ.length - 1, Math.floor(angleNorm * SCALE_HZ.length)));
    const freq = SCALE_HZ[idx];

    const out = this.ctx.createGain();
    out.gain.value = 0.0001;
    out.connect(this.master);
    out.connect(this.reverb);
    if (this.voice === 'chimes') out.connect(this.delay);

    if (this.voice === 'bowls') {
      const dur = 3.8;
      const peak = 0.08 + 0.06 * speedNorm;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      o1.type = 'sine';
      o1.frequency.value = freq * 0.5;
      o2.type = 'sine';
      o2.frequency.value = freq * 0.5 * 2.756;
      g2.gain.value = 0.22;
      o1.connect(out);
      o2.connect(g2);
      g2.connect(out);
      out.gain.setValueAtTime(0.0001, t);
      out.gain.linearRampToValueAtTime(peak, t + 0.14);
      out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o1.start(t);
      o2.start(t);
      o1.stop(t + dur + 0.1);
      o2.stop(t + dur + 0.1);
    } else {
      const dur = 1.9;
      const peak = 0.065 + 0.055 * speedNorm;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      o1.type = 'sine';
      o1.frequency.value = freq;
      o2.type = 'triangle';
      o2.frequency.value = freq * 3.0;
      g2.gain.value = 0.09;
      o1.connect(out);
      o2.connect(g2);
      g2.connect(out);
      out.gain.setValueAtTime(0.0001, t);
      out.gain.linearRampToValueAtTime(peak, t + 0.015);
      out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o1.start(t);
      o2.start(t);
      o1.stop(t + dur + 0.1);
      o2.stop(t + dur + 0.1);
    }
  }

  getDebugState() {
    return {
      started: this.started,
      enabled: this.enabled,
      running: this.running,
      voice: this.voice,
      volume: this.volume,
      contextState: this.ctx ? this.ctx.state : 'uninitialized',
    };
  }
}
