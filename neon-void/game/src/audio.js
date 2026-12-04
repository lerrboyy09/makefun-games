// NEON VOID — sound. Every sound is synthesised with WebAudio: no
// audio files, no network. A tiny chiptune arpeggio quickens with the
// wave; the FEVER jingle and the boss sting are the cabinet's voice.

export function createAudio() {
  return {
    context: null,
    master: null,
    musicTimer: 0,
    musicStep: 0,
    muted: false,
  };
}

export function ensureAudio(audio) {
  if (audio.context) {
    if (audio.context.state === 'suspended') audio.context.resume();
    return;
  }
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audio.context = new Context();
    audio.master = audio.context.createGain();
    audio.master.gain.value = 0.16;
    audio.master.connect(audio.context.destination);
  } catch {
    audio.context = null;
  }
}

function tone(audio, frequency, duration, type, volume, slideTo) {
  if (!audio.context || audio.muted) return;
  const now = audio.context.currentTime;
  const osc = audio.context.createOscillator();
  const gain = audio.context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function noise(audio, duration, volume, lowpass) {
  if (!audio.context || audio.muted) return;
  const now = audio.context.currentTime;
  const length = Math.max(1, Math.floor(audio.context.sampleRate * duration));
  const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = audio.context.createBufferSource();
  source.buffer = buffer;
  const filter = audio.context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = audio.context.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  source.start(now);
}

export function playShot(audio) {
  tone(audio, 880, 0.08, 'square', 0.10, 220);
}

export function playExplosion(audio, big = false) {
  noise(audio, big ? 0.5 : 0.25, big ? 0.5 : 0.3, big ? 900 : 1400);
  tone(audio, big ? 120 : 180, big ? 0.4 : 0.2, 'sawtooth', 0.16, 40);
}

export function playHit(audio) {
  tone(audio, 160, 0.3, 'sawtooth', 0.25, 50);
  noise(audio, 0.2, 0.3, 800);
}

export function playGraze(audio) {
  tone(audio, 1560, 0.05, 'sine', 0.08, 1900);
}

export function playPowerup(audio) {
  tone(audio, 523, 0.09, 'square', 0.12);
  setTimeout(() => tone(audio, 784, 0.12, 'square', 0.12), 70);
}

export function playFever(audio) {
  const notes = [523, 659, 784, 1046, 1318];
  notes.forEach((note, i) => setTimeout(() => tone(audio, note, 0.14, 'square', 0.14), i * 80));
}

export function playBoss(audio) {
  tone(audio, 98, 0.7, 'sawtooth', 0.22, 49);
  tone(audio, 147, 0.7, 'sawtooth', 0.14, 73);
}

export function playRecord(audio) {
  const notes = [523, 659, 784, 1046, 784, 1046, 1318, 1568];
  notes.forEach((note, i) => setTimeout(() => tone(audio, note, 0.16, 'triangle', 0.16), i * 110));
}

// The chiptune: a minor arpeggio whose step shortens as the wave climbs,
// so the music itself tells you the cabinet is getting faster.
const BASS = [110, 0, 130.8, 0, 98, 0, 146.8, 0];
const ARP = [220, 261.6, 329.6, 392, 329.6, 261.6, 392, 523.2];

export function updateMusic(audio, state, dt) {
  if (!audio.context || audio.muted) return;
  if (state.phase !== 'playing') return;
  audio.musicTimer -= dt;
  if (audio.musicTimer > 0) return;
  const stepTime = Math.max(0.11, 0.22 - state.wave * 0.008);
  audio.musicTimer = stepTime;
  const step = audio.musicStep % 8;
  audio.musicStep += 1;
  const bass = BASS[step];
  if (bass) tone(audio, bass, 0.2, 'triangle', 0.10);
  const note = ARP[(audio.musicStep * 3) % ARP.length];
  tone(audio, note * (state.feverActive ? 1.5 : 1), 0.1, 'square', 0.045);
}
