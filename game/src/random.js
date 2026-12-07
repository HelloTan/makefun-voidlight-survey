// Seeded randomness for Voidlight Survey. The whole simulation draws from one
// mulberry32 stream per seed: resetWorld in world.js builds the galaxy from it
// and the particles draw from it, so the same seed always builds the same
// galaxy and the same screenshot scenes always render the same frame. Nothing
// here reads Math.random: a run must be reproducible.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from the stream. */
export function randomInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** A value in [min, max) from the stream. */
export function randomRange(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one entry of an array from the stream. */
export function randomPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
