// EMBERFALL — audio.js
// One job: every sound, synthesised live with WebAudio. No audio files,
// no network, nothing to load. The context is created on the first user
// gesture (a click or a key), so the game stays silent until it is played.

EF.audio = { ctx: null, master: null, muted: false, crackleTimer: null };

EF.ensureAudio = function () {
  if (EF.audio.ctx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    EF.audio.ctx = new AC();
    EF.audio.master = EF.audio.ctx.createGain();
    EF.audio.master.gain.value = 0.35;
    EF.audio.master.connect(EF.audio.ctx.destination);
  } catch (e) { /* no audio on this machine: the game plays on silently */ }
};

// A short tone: an oscillator that slides from f0 to f1 and fades out.
EF.tone = function (f0, f1, dur, type, vol, delay) {
  const a = EF.audio;
  if (!a.ctx || a.muted) return;
  const t0 = a.ctx.currentTime + (delay || 0);
  const osc = a.ctx.createOscillator();
  const gain = a.ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  gain.gain.setValueAtTime(vol || 0.2, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(a.master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
};

// A burst of filtered noise: chops, hits, fire crackle.
EF.noise = function (dur, vol, freq, delay) {
  const a = EF.audio;
  if (!a.ctx || a.muted) return;
  const t0 = a.ctx.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(a.ctx.sampleRate * dur));
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  const filter = a.ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = freq || 1200;
  const gain = a.ctx.createGain();
  gain.gain.setValueAtTime(vol || 0.2, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter); filter.connect(gain); gain.connect(a.master);
  src.start(t0);
};

EF.playSound = function (name) {
  if (!EF.audio.ctx || EF.audio.muted) return;
  switch (name) {
    case 'chop': EF.noise(0.09, 0.5, 900); EF.tone(180, 90, 0.08, 'triangle', 0.25); break;
    case 'mine': EF.noise(0.07, 0.45, 2400); EF.tone(320, 140, 0.06, 'square', 0.12); break;
    case 'pick': EF.tone(660, 880, 0.12, 'sine', 0.22); break;
    case 'hit': EF.noise(0.12, 0.5, 700); EF.tone(140, 60, 0.14, 'sawtooth', 0.25); break;
    case 'swing': EF.noise(0.12, 0.12, 1800); break;
    case 'bite': EF.noise(0.16, 0.55, 500); EF.tone(220, 70, 0.2, 'sawtooth', 0.3); break;
    case 'growl':
      EF.tone(95, 70, 0.7, 'sawtooth', 0.16);
      EF.tone(140, 90, 0.7, 'sawtooth', 0.08, 0.05);
      break;
    case 'howl':
      // One long howl rising, holding, falling — three wolves answer.
      EF.tone(420, 780, 1.1, 'sine', 0.14);
      EF.tone(780, 620, 0.9, 'sine', 0.11, 1.05);
      EF.tone(620, 380, 1.0, 'sine', 0.09, 1.9);
      EF.tone(500, 820, 0.9, 'sine', 0.06, 0.5);
      break;
    case 'dawn':
      EF.tone(523, 523, 0.25, 'sine', 0.18);
      EF.tone(659, 659, 0.25, 'sine', 0.18, 0.22);
      EF.tone(784, 784, 0.4, 'sine', 0.2, 0.44);
      break;
    case 'rescue':
      EF.tone(392, 392, 0.3, 'triangle', 0.2);
      EF.tone(523, 523, 0.3, 'triangle', 0.2, 0.28);
      EF.tone(659, 659, 0.3, 'triangle', 0.2, 0.56);
      EF.tone(784, 784, 0.7, 'triangle', 0.22, 0.84);
      break;
    case 'death':
      EF.tone(220, 110, 1.2, 'sine', 0.22);
      EF.tone(165, 82, 1.4, 'sine', 0.14, 0.2);
      break;
    case 'craft': EF.tone(440, 660, 0.1, 'triangle', 0.2); EF.tone(660, 880, 0.14, 'triangle', 0.18, 0.09); break;
    case 'click': EF.tone(700, 700, 0.05, 'square', 0.08); break;
  }
};

// A quiet fire crackle while a campfire burns: short random pops, timed
// by the main loop, never a looped file.
EF.crackle = function (g) {
  const a = EF.audio;
  if (!a.ctx || a.muted) return;
  const burning = g.structures.some((s) => s.kind === 'campfire' && s.lit);
  if (!burning) return;
  if (Math.random() < 0.35) EF.noise(0.03 + Math.random() * 0.04, 0.05 + Math.random() * 0.08, 1400 + Math.random() * 1600);
};

// The low night drone: two slow detuned sines, started once at dusk and
// stopped at dawn. Quiet, so it sits under everything else.
EF.nightDrone = { nodes: null };
EF.startDrone = function () {
  const a = EF.audio;
  if (!a.ctx || a.muted || EF.nightDrone.nodes) return;
  const o1 = a.ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55;
  const o2 = a.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 55.7;
  const gain = a.ctx.createGain(); gain.gain.value = 0;
  gain.gain.linearRampToValueAtTime(0.05, a.ctx.currentTime + 4);
  o1.connect(gain); o2.connect(gain); gain.connect(a.master);
  o1.start(); o2.start();
  EF.nightDrone.nodes = { o1, o2, gain };
};
EF.stopDrone = function () {
  const a = EF.audio;
  const n = EF.nightDrone.nodes;
  if (!a.ctx || !n) return;
  n.gain.gain.linearRampToValueAtTime(0, a.ctx.currentTime + 2);
  const stop = () => { try { n.o1.stop(); n.o2.stop(); } catch (e) {} };
  setTimeout(stop, 2200);
  EF.nightDrone.nodes = null;
};
