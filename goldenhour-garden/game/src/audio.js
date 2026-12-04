// GOLDENHOUR GARDEN — sound: small WebAudio synth, no files, no network.
// Every effect is a few oscillators + a noise buffer, built on first use.

let ctx = null;
let muted = false;
export function setMuted(m) { muted = m; }
function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', vol = 0.12, when = 0, slideTo = null) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(dur, vol = 0.1, filterFreq = 1200, when = 0) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + when;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = filterFreq; f.Q.value = 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}

export const sfx = {
  till() { noise(0.12, 0.16, 500); tone(140, 0.1, 'triangle', 0.08); },
  plant() { tone(320, 0.12, 'sine', 0.1, 0, 520); noise(0.08, 0.08, 900); },
  water() { noise(0.35, 0.12, 2400); tone(660, 0.2, 'sine', 0.04, 0, 880); },
  harvest() { tone(880, 0.1, 'sine', 0.12); tone(1318, 0.16, 'sine', 0.12, 0.08); noise(0.1, 0.06, 5000, 0.08); },
  bloom() { tone(523, 0.18, 'sine', 0.1); tone(659, 0.18, 'sine', 0.1, 0.07); tone(784, 0.28, 'sine', 0.12, 0.14); },
  shoo() { tone(300, 0.12, 'square', 0.06, 0, 180); noise(0.1, 0.08, 700); },
  buy() { tone(1046, 0.1, 'triangle', 0.1); tone(1568, 0.14, 'triangle', 0.08, 0.06); },
  pest() { tone(220, 0.2, 'sawtooth', 0.05, 0, 160); tone(180, 0.2, 'sawtooth', 0.05, 0.1, 120); },
  day() { tone(392, 0.25, 'sine', 0.09); tone(523, 0.25, 'sine', 0.09, 0.12); tone(659, 0.4, 'sine', 0.1, 0.24); },
  festival() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.11, i * 0.13));
  },
  click() { tone(700, 0.05, 'sine', 0.06); },
};
