// WORDMAZE — seeded randomness.
// One job: a tiny deterministic RNG (mulberry32) plus the small helpers the
// maze generator and the game use, so one seed always builds one maze.

/** Deterministic PRNG: same seed, same stream, every run. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, n). */
export function intBelow(rng, n) {
  return Math.floor(rng() * n);
}

/** A copy of `items` shuffled with the seeded RNG. */
export function shuffled(rng, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = intBelow(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** One random element. */
export function pick(rng, items) {
  return items[intBelow(rng, items.length)];
}
