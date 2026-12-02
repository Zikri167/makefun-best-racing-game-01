// AURORA GP — seeded randomness.
//
// Everything in the game that looks random (tree placement, crowd colours, AI line wander,
// particle jitter) draws from one seeded generator, so a given seed always builds the same
// circuit and the same screenshot scenes. The generator is mulberry32: tiny, fast, and good
// enough for decoration and driving variation.

export function createRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomRange(rng, low, high) {
  return low + rng() * (high - low);
}

export function randomInt(rng, low, highInclusive) {
  return low + Math.floor(rng() * (highInclusive - low + 1));
}

export function randomPick(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}
