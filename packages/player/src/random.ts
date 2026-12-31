/** Random numbers that come out the same every time, so a frame never depends on when it is drawn. */

const toUnit = (bits: number): number => (bits >>> 0) / 2 ** 32;

/** mulberry32: a replacement for Math.random that starts over with each seed. */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return toUnit(t ^ (t >>> 14));
  };
}

/** The same number for the same n, in any order. */
export function randomAt(n: number): number {
  let t = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  t ^= t >>> 13;
  t = Math.imul(t, 0xc2b2ae35);
  return toUnit(t ^ (t >>> 16));
}
