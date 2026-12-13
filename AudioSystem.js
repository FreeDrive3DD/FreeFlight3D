import { STORAGE_KEYS } from '../config.js';
import { load, save } from '../utils/storage.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function noiseBuffer(ctx, brown) {
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return buf;
}

/**
 * Procedural audio (Web Audio API, no files): jet engine with afterburner, wind, rain, thunder,
 * landing gear, touchdown, warning beep and menu sounds. The browser only allows sound after a click or key press, so init() runs on the first one.
 */
export class AudioSystem {
  constructor() {
    this.vol = clamp(Number(load(STORAGE_KEYS.volume, '0.7')) || 0.7, 0, 1);
    this.muted = false; this.ctx = null; this.flight = null;
    this.prevGear = true; this.warnT = 0; this.thunderT = 25;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.white = noiseBuffer(this.ctx, false);
    this.brown = noiseBuffer(this.ctx, true);
    this.apply(true);
  }

  apply(now = false) {
    if (!this.ctx) return;
    const v = this.muted ? 0 : this.vol;
    if (now) this.master.gain.value = v; else this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  setVolume(v) { this.vol = clamp(v, 0, 1); save(STORAGE_KEYS.volume, String(this.vol)); this.apply(); }
  toggleMute() { this.muted = !this.muted; this.apply(); }

  // Small node helpers.
  gain(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  filter(type, f, q = 1) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

  /** Continuous sounds for flight. */
  startFlight() {
    if (!this.ctx || this.flight) return;
    const ctx = this.ctx, srcs = [];
    const fbus = this.gain(1);   // all flight sounds go through this so pausing can mute them
    fbus.connect(this.master);
    this.flightBus = fbus;
    const loop = buf => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); srcs.push(s); return s; };
    const voice = (src, ftype, f, q, dest) => { const fl = this.filter(ftype, f, q), g = this.gain(0); src.connect(fl).connect(g).connect(dest); return { f: fl, g }; };

    const eng = this.filter('lowpass', 9000, 0.4);    // cockpit view muffles this bus
    eng.connect(fbus);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = 220; osc.start();
    this.flight = {
      eng, osc, srcs,
      rumble: voice(loop(this.brown), 'lowpass', 150, 1, eng),
      roar: voice(loop(this.white), 'bandpass', 600, 0.7, eng),
      burn: voice(loop(this.white), 'bandpass', 300, 0.5, eng),
      whine: voice(osc, 'lowpass', 1200, 1, eng),
      wind: voice(loop(this.white), 'bandpass', 800, 0.5, fbus),
      rain: voice(loop(this.white), 'bandpass', 3500, 0.4, fbus),
      air: voice(loop(this.brown), 'lowpass', 400, 1, fbus),
    };
    this.flight.air.g.gain.value = 0.07;   // quiet outdoor ambience
    this.prevGear = true; this.warnT = 0; this.thunderT = 25;
  }

  stopFlight() {
    const f = this.flight;
    if (!f) return;
    f.srcs.forEach(s => s.stop());
    f.osc.stop();
    this.flight = null;
  }

  /** s: { throttle, kt, onGround, cockpit, rain, gearDown, touchdown, warn } */
  update(dt, s) {
    const f = this.flight;
    if (!f) return;
    const now = this.ctx.currentTime, T = (p, v, tc = 0.1) => p.setTargetAtTime(v, now, tc);
    const t = s.throttle, sp = Math.min(1, s.kt / 1500), cock = s.cockpit;

    T(f.eng.frequency, cock ? 1700 : 9000, 0.15);
    T(f.rumble.g.gain, 0.25 + 0.45 * t); T(f.rumble.f.frequency, 150 + 250 * t);
    T(f.roar.g.gain, 0.05 + 0.3 * t ** 1.5); T(f.roar.f.frequency, 500 + 1800 * t + 600 * sp);
    T(f.whine.g.gain, 0.02 + 0.05 * t); T(f.osc.frequency, 220 + 380 * t);
    T(f.burn.g.gain, 0.45 * Math.max(0, (t - 0.75) / 0.25));
    T(f.wind.g.gain, s.onGround ? sp * 0.2 : sp ** 1.2 * 0.7); T(f.wind.f.frequency, 400 + 3200 * sp);
    T(f.rain.g.gain, s.rain * 0.22 * (cock ? 0.6 : 1));

    if (s.gearDown !== this.prevGear) { this.gear(); this.prevGear = s.gearDown; }
    if (s.touchdown) this.touchdown(s.touchdown);
    if (s.warn) { this.warnT -= dt; if (this.warnT <= 0) { this.blip(1000, 0.18, 'square', 0.12); this.warnT = 0.5; } } else this.warnT = 0;
    if (s.rain > 0.5) { this.thunderT -= dt; if (this.thunderT <= 0) { this.burst('brown', 3, 'lowpass', 250, 60, 0.8); this.thunderT = 20 + Math.random() * 30; } }
  }

  setPaused(on) { this.flightBus?.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.05); }

  // One-shot sounds.
  blip(freq, dur = 0.06, type = 'triangle', vol = 0.15, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.gain(0.0001);
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  burst(noise, dur, ftype, f0, f1, vol) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime, s = this.ctx.createBufferSource(), f = this.filter(ftype, f0, 0.8), g = this.gain(vol);
    s.buffer = noise === 'brown' ? this.brown : this.white;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t0); s.stop(t0 + dur + 0.05);
  }

  hover() { this.blip(900, 0.03, 'sine', 0.05); }
  click() { this.blip(520, 0.05, 'triangle', 0.12); this.blip(780, 0.07, 'triangle', 0.12, 0.05); }
  switchAircraft() { this.burst('white', 0.35, 'bandpass', 300, 2500, 0.18); this.blip(660, 0.08, 'sine', 0.1); }
  launch() { this.burst('white', 1.2, 'lowpass', 400, 3000, 0.3); [440, 660, 880].forEach((f, i) => this.blip(f, 0.25, 'triangle', 0.12, i * 0.08)); }
  gear() { this.burst('brown', 0.3, 'lowpass', 200, 80, 0.5); this.burst('white', 2.4, 'bandpass', 500, 700, 0.08); }
  touchdown(strength) {
    const v = Math.min(1, strength / 6);
    this.burst('brown', 0.5, 'lowpass', 300, 60, 0.1 + 0.9 * v);
    this.burst('white', 0.15, 'bandpass', 1800, 900, 0.3 * v);
  }
}
