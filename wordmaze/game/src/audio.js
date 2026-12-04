// WORDMAZE — sound.
// One job: tiny WebAudio synth blips for steps, collapses, clears and wins.
// No audio files, no network; silence until the player first interacts.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function audio() {
  if (ctx === null) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, when = 0) {
  if (muted) return;
  const ac = audio();
  if (ac === null) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** A soft step up the scale as the word grows. */
export function playStep(wordLength) {
  const scale = [262, 294, 330, 349, 392, 440, 494, 523, 587, 659, 698, 784, 880];
  tone(scale[Math.min(wordLength - 1, scale.length - 1)], 0.12, 'sine', 0.12);
}

/** A low thud when the path collapses. */
export function playCollapse() {
  tone(160, 0.25, 'sawtooth', 0.14);
  tone(90, 0.35, 'square', 0.1, 0.05);
}

/** A bright arpeggio when a level clears. */
export function playClear() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.14, i * 0.09));
}

/** A longer fanfare for solving all three mazes. */
export function playWin() {
  [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'triangle', 0.14, i * 0.11));
}

/** A dull knock for bumping a wall. */
export function playBump() {
  tone(120, 0.08, 'square', 0.06);
}
