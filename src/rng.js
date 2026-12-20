/**
 * @fileoverview A small seeded random generator, so the campus and its
 * textures look the same on every visit.
 */

/**
 * @param {number} seed
 * @return {function(): number} Returns values in [0, 1).
 */
export function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
