// audio.js — every sound in Cloudpost Courier is synthesised here with
// WebAudio: a puttering engine whose note follows the throttle, wind that
// rises with airspeed, a chime for a ring flown through, a thud for a
// touchdown and a small fanfare for a finished delivery. No audio files.

'use strict';

const SoundEngine = {
  ctx: null,
  muted: false,
  _engineOsc: null,
  _engineSub: null,
  _engineGain: null,
  _engineFilter: null,
  _windGain: null,

  // Must be called from a user gesture at least once.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    // Engine: two detuned oscillators through a low-pass filter.
    this._engineOsc = ctx.createOscillator();
    this._engineOsc.type = 'sawtooth';
    this._engineSub = ctx.createOscillator();
    this._engineSub.type = 'square';
    this._engineFilter = ctx.createBiquadFilter();
    this._engineFilter.type = 'lowpass';
    this._engineFilter.frequency.value = 320;
    this._engineGain = ctx.createGain();
    this._engineGain.gain.value = 0;
    this._engineOsc.connect(this._engineFilter);
    this._engineSub.connect(this._engineFilter);
    this._engineFilter.connect(this._engineGain);
    this._engineGain.connect(ctx.destination);
    this._engineOsc.start();
    this._engineSub.start();

    // Wind: looped noise through a band-pass filter.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 640;
    band.Q.value = 0.6;
    this._windGain = ctx.createGain();
    this._windGain.gain.value = 0;
    noise.connect(band);
    band.connect(this._windGain);
    this._windGain.connect(ctx.destination);
    noise.start();
  },

  setMuted(m) {
    this.muted = m;
    if (this._engineGain) this._engineGain.gain.value = 0;
    if (this._windGain) this._windGain.gain.value = 0;
  },

  // Called every frame with the plane's state.
  update(throttle, speed, engineRunning) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = engineRunning ? 0.25 + throttle * 0.95 : 0;
    const freq = 42 + rpm * 68 + speed * 0.35;
    this._engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
    this._engineSub.frequency.setTargetAtTime(freq * 0.5, t, 0.08);
    this._engineFilter.frequency.setTargetAtTime(240 + rpm * 950, t, 0.1);
    this._engineGain.gain.setTargetAtTime(engineRunning ? 0.028 + rpm * 0.075 : 0, t, 0.09);
    const wind = Math.min(0.16, (speed * speed) / 26000);
    this._windGain.gain.setTargetAtTime(wind, t, 0.15);
  },

  _blip(freq, at, dur, type, gain) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    const start = ctx.currentTime + at;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  },

  chime() {
    this._blip(987, 0, 0.35, 'sine', 0.16);
    this._blip(1318, 0.07, 0.45, 'sine', 0.14);
  },

  thud(strength) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const len = ctx.sampleRate * 0.25;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 160;
    const g = ctx.createGain();
    g.gain.value = Math.min(0.7, 0.2 + strength * 0.16);
    src.connect(low);
    low.connect(g);
    g.connect(ctx.destination);
    src.start();
  },

  fanfare() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this._blip(f, i * 0.13, 0.5, 'triangle', 0.15));
  },
};
