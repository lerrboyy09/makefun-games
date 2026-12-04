// audio.js — every sound in Neon Harbour GP is synthesized with WebAudio.
// No sound files, no network: an engine hum from detuned oscillators, skid
// from filtered noise, and beeps/jingles from short oscillator envelopes.

export class RaceAudio {
  constructor() {
    this.ctx = null;      // created on the first user gesture
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidSrc = null;
    this.skidGain = null;
    this.skidFilter = null;
  }

  // Call from a click / keydown. Safe to call repeatedly.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      // Engine: two detuned sawtooths through a low-pass filter.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineOsc2.start();
      // Skid: looping white noise through a band-pass filter.
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.skidSrc = this.ctx.createBufferSource();
      this.skidSrc.buffer = buf;
      this.skidSrc.loop = true;
      this.skidFilter = this.ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 900;
      this.skidFilter.Q.value = 1.2;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSrc.connect(this.skidFilter);
      this.skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      this.skidSrc.start();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    if (this.skidGain) this.skidGain.gain.value = 0;
  }

  // Continuous engine note: pitch and loudness follow the player's speed.
  // speed01 is 0..1 of top speed, throttle is 0..1, offTrack adds roughness.
  engine(speed01, throttle, offTrack) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const base = 52 + speed01 * 165 + (throttle > 0.05 ? 14 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(base * 1.494, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(320 + speed01 * 1500 + (offTrack ? 500 : 0), t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.028 + throttle * 0.05 + speed01 * 0.02, t, 0.09);
  }

  engineOff() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(0, t, 0.1);
  }

  // amount 0..1: how hard the tyres are sliding.
  skid(amount) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.skidGain.gain.setTargetAtTime(Math.min(0.09, amount * 0.11), t, 0.05);
  }

  // One short tone. Used for countdown beeps, lap chimes, UI clicks.
  blip(freq, dur, type = 'sine', vol = 0.12, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  countdownBeep(final) {
    this.blip(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.1);
  }

  lapChime() {
    this.blip(660, 0.16, 'sine', 0.12);
    this.blip(880, 0.22, 'sine', 0.12, 0.12);
  }

  // Rising whoosh for the boost: noise burst swept upward.
  boost() {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = this.ctx.sampleRate * 0.7;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.5;
    filter.frequency.setValueAtTime(300, t0);
    filter.frequency.exponentialRampToValueAtTime(3200, t0 + 0.6);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t0);
  }

  // Finish fanfare: a short rising arpeggio.
  fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => this.blip(f, 0.34, 'triangle', 0.14, i * 0.13));
  }

  bump() {
    this.blip(140, 0.12, 'sawtooth', 0.1);
  }
}
