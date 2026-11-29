// Seeded random numbers (mulberry32) so every preset scene and screenshot
// is deterministic: the same seed always builds the same world.
function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick an element of an array with the seeded rng.
function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}
