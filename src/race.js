/**
 * @fileoverview Race bookkeeping that needs no rendering: the sampled route,
 * progress and lap counting along it, and standings.
 * Kept free of three.js so it runs under Node for tests and layout checks.
 */

/**
 * @typedef {{
 *   x: !Float32Array, z: !Float32Array,
 *   tx: !Float32Array, tz: !Float32Array,
 *   count: number, step: number, length: number,
 * }}
 */
export let Track;

/**
 * Samples a closed Catmull-Rom curve through the points at equal spacing.
 * Sample 0 is the first point; the tangent (tx, tz) is a unit vector in the
 * direction of travel, and the left-hand normal is (tz, -tx).
 * @param {!Array<!Array<number>>} points [x, z] control points, in order.
 * @param {number} step Distance between samples.
 * @return {!Track}
 */
export function buildTrack(points, step) {
  const n = points.length;
  const dense = [];
  const PER_SEGMENT = 64;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < PER_SEGMENT; k++) {
      const t = k / PER_SEGMENT;
      dense.push([catmullRom(p0[0], p1[0], p2[0], p3[0], t), catmullRom(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  const cumulative = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cumulative[dense.length];
  const count = Math.round(total / step);
  const realStep = total / count;
  const x = new Float32Array(count);
  const z = new Float32Array(count);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = i * realStep;
    while (cumulative[j + 1] < s) j++;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const f = (s - cumulative[j]) / (cumulative[j + 1] - cumulative[j]);
    x[i] = a[0] + (b[0] - a[0]) * f;
    z[i] = a[1] + (b[1] - a[1]) * f;
  }
  const tx = new Float32Array(count);
  const tz = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const dx = x[(i + 1) % count] - x[(i - 1 + count) % count];
    const dz = z[(i + 1) % count] - z[(i - 1 + count) % count];
    const len = Math.hypot(dx, dz);
    tx[i] = dx / len;
    tz[i] = dz / len;
  }
  return {x, z, tx, tz, count, step: realStep, length: total};
}

/**
 * One coordinate of a uniform Catmull-Rom spline.
 * @return {number}
 */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

/**
 * A racer's place along the route.
 * @typedef {{index: number, lap: number}}
 */
export let Progress;

/**
 * Moves a racer's progress to the route sample nearest it, searching only a
 * little behind and ahead of where it was. A racer far from the route, or
 * one that cut across campus to a point beyond the search, keeps its old
 * progress until it rejoins the course. Passing sample 0 going forward adds
 * a lap; backing over it takes the lap away again.
 * @param {!Track} track
 * @param {!Progress} progress Updated in place.
 * @param {number} x
 * @param {number} z
 * @param {number=} reach How far from the route still counts, in meters.
 * @return {number} Distance from the nearest searched sample.
 */
export function advanceProgress(track, progress, x, z, reach = 30) {
  const BEHIND = 10;
  const AHEAD = 30;
  let best = 0;
  let bestD = Infinity;
  for (let k = -BEHIND; k <= AHEAD; k++) {
    const i = (((progress.index + k) % track.count) + track.count) % track.count;
    const d = (track.x[i] - x) ** 2 + (track.z[i] - z) ** 2;
    if (d < bestD) [best, bestD] = [k, d];
  }
  const distance = Math.sqrt(bestD);
  if (distance > reach) return distance;
  const next = progress.index + best;
  if (next >= track.count) progress.lap++;
  if (next < 0) progress.lap--;
  progress.index = ((next % track.count) + track.count) % track.count;
  return distance;
}

/**
 * @param {!Progress} progress
 * @param {!Track} track
 * @return {number} Meters covered since the start line was first crossed.
 */
export function covered(progress, track) {
  return (progress.lap * track.count + progress.index) * track.step;
}

/**
 * Orders racers for the standings: finishers by finish time, then everyone
 * else by distance covered.
 * @param {!Array<{progress: !Progress, finishTime: ?number}>} racers
 * @param {!Track} track
 * @return {!Array} The same racers, in place order.
 */
export function standings(racers, track) {
  return [...racers].sort((a, b) => {
    const af = a.finishTime != null;
    const bf = b.finishTime != null;
    if (af && bf) return a.finishTime - b.finishTime;
    if (af !== bf) return af ? -1 : 1;
    return covered(b.progress, track) - covered(a.progress, track);
  });
}

/**
 * @param {number} n
 * @return {string} 1st, 2nd, 3rd, 4th...
 */
export function ordinal(n) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return `${n}${suffix}`;
}

/**
 * Formats seconds as m:ss.cc for race clocks.
 * @param {number} t
 * @return {string}
 */
export function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
