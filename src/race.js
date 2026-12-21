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
 *   shortcuts: !Array<!Shortcut>,
 * }}
 */
export let Track;

/**
 * A sanctioned way off the track: a straight run from one route sample to a
 * later one.
 * @typedef {{from: number, to: number, ax: number, az: number, bx: number, bz: number}}
 */
export let Shortcut;

/** How far either side of a shortcut's line still counts as taking it, in meters. */
const SHORTCUT_REACH = 6;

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
  return {x, z, tx, tz, count, step: realStep, length: total, shortcuts: []};
}

/**
 * Turns shortcuts given as pairs of route sample indices into lines between
 * those samples.
 * @param {!Track} track
 * @param {!Array<!Array<number>>} pairs [from, to] sample indices.
 * @return {!Array<!Shortcut>}
 */
export function shortcutsOf(track, pairs) {
  return pairs.map(([from, to]) => ({from, to, ax: track.x[from], az: track.z[from], bx: track.x[to], bz: track.z[to]}));
}

/** Most and least half-width of the track, in meters, and inside passages. */
const MAX_HALF = 5;
const MIN_HALF = 2.6;
const PASSAGE_HALF = 3;
/**
 * Extra half-width in sweeping corners, per radian the route turns across
 * them, and at most: room to swing wide into a drift. Hairpins, turning
 * more than HAIRPIN radians, stay as they are, since a wider hairpin only
 * leaves more inside barrier to clip.
 */
const CORNER_WIDENING = 2;
const MOST_WIDENING = 1.5;
const HAIRPIN = 1.1;
/** Samples either side of a point that its turn is measured across. */
const CORNER_SPAN = 8;

/**
 * Half the track's width at each sample: as wide as the walls beside the
 * route allow, wider through corners, narrowing ahead of tight spots and
 * easing out after them.
 * @param {!Track} track With clearance: each sample's distance to the
 *     nearest wall, or 0 where the route runs through a building's passage.
 * @return {!Float32Array}
 */
export function halfWidths(track) {
  const {clearance, tx, tz} = track;
  const n = clearance.length;
  const raw = clearance.map((c, i) => {
    if (c === 0) return PASSAGE_HALF;
    const [a, b] = [(i - CORNER_SPAN + n) % n, (i + CORNER_SPAN) % n];
    const turn = Math.abs(Math.atan2(tx[a] * tz[b] - tz[a] * tx[b], tx[a] * tx[b] + tz[a] * tz[b]));
    const fade = Math.max(0, Math.min(1, (HAIRPIN + 0.5 - turn) / 0.5));
    const most = MAX_HALF + Math.min(MOST_WIDENING, turn * CORNER_WIDENING) * fade;
    return Math.max(MIN_HALF, Math.min(most, c - 1.2));
  });
  const SPAN = 6;
  const narrowest = raw.map((_, i) => {
    let m = Infinity;
    for (let k = -SPAN; k <= SPAN; k++) m = Math.min(m, raw[(i + k + n) % n]);
    return m;
  });
  return Float32Array.from(narrowest, (_, i) => {
    let sum = 0;
    for (let k = -SPAN; k <= SPAN; k++) sum += narrowest[(i + k + n) % n];
    return sum / (SPAN * 2 + 1);
  });
}

/**
 * The Skyway: a stretch of the route lifted into the sky above campus, as
 * [length in samples, height at its start, height at its end, how it gets
 * there, options] for each piece in turn: ease (smoothly), line
 * (straight), wave (rolling bumps, options.count of them options.amp high,
 * each crest a launch), or gap (open air, nothing to land on). Each gap's
 * far side is lower than its lip, so a kart never meets a wall; one too
 * slow to clear it falls. The landings run long enough to catch a kart at
 * full boost. Other options: open (no rails, so a wide line risks
 * falling), wide (the track's half width there), edgePads (boost pads
 * along alternate outer edges, tempting a kart toward the drop), and on a
 * gap, hoops (how many hang along the boosted flight over it).
 * @type {!Array<!Array<(number|string|null)>>}
 */
export const SKYWAY = [
  [20, 0, 10, 'ease'],
  [6, 10, 10, 'line'],
  [3, 10, 11.3, 'line'],
  [7, null, null, 'gap'],
  [30, 9, 5, 'ease'],
  [6, 5, 5, 'line'],
  [3, 5, 6.3, 'line'],
  [7, null, null, 'gap'],
  [30, 4, 0, 'ease'],
];

/**
 * The Sky Circuit: a loop high over campus built for tricks and drifting.
 * Its shape is a closed curve through points, in meters, set down over the
 * middle of campus clear of its tall buildings: center x and z, and a turn.
 * Its height, above the highest ground under it, is in pieces as SKYWAY's,
 * the last running to the end of the lap: two kickers over gaps down the
 * main straight, a wide downhill sweeper and an S-bend for drifting, a
 * climb to the top, and a big drop down the back straight to the line.
 */
export const SKY_CIRCUIT = {
  points: [[0, 0], [180, 0], [250, -30], [280, -100], [250, -170], [170, -200], [80, -180], [20, -130],
    [-40, -160], [-120, -180], [-190, -140], [-210, -60], [-160, 0], [-80, 10]],
  at: [150, -50, Math.PI],
  profile: [
    // The mega jump: a tall kicker over a long gap with hoops, landing on a long downhill, for the
    // biggest combos on the track.
    [16, 20, 20, 'line'], [4, 20, 23, 'line'], [24, null, null, 'gap', {hoops: 3}], [54, 16, 9, 'ease'],
    [60, 9, 6, 'ease', {open: true, wide: 11, edgePads: true}], [49, 6, 6, 'line', {open: true, wide: 11}],
    [60, 6, 18, 'ease'], [30, 18, 18, 'line'],
    [74, 18, 18, 'line', {open: true, wide: 11}], [83, 18, 12, 'wave', {amp: 1.4, count: 6}],
    [82, 12, 24, 'ease'], [6, 24, 24, 'line'],
    [3, 24, 25.4, 'line'], [9, null, null, 'gap', {hoops: 3}], [null, 22, 20, 'ease'],
  ],
  /**
   * A cut across the inside of the downhill sweeper: a narrow deck with no
   * rails from one route sample straight to another, with its own profile
   * along it, in 2 m samples: a kicker over a gap halfway, so only a kart
   * with speed makes it across.
   */
  cut: {from: 98, to: 217, half: 2.8, profile: [
    [40, 9, 8.4, 'line'], [3, 8.4, 9.4, 'line'], [6, null, null, 'gap'], [null, 7.6, 6.9, 'ease'],
  ]},
};

/** @return {!Array<!Array<number>>} The Sky Circuit's control points, set down over campus. */
export function skyCircuitPoints() {
  const [cx, cz, a] = SKY_CIRCUIT.at;
  return SKY_CIRCUIT.points.map(([x, z]) => [cx + x * Math.cos(a) - z * Math.sin(a), cz + x * Math.sin(a) + z * Math.cos(a)]);
}

/**
 * A profile whose last piece, of no set length, runs to the end of a lap.
 * @param {!Array<!Array<(number|string|null)>>} profile
 * @param {number} count Samples in the lap.
 * @return {!Array<!Array<(number|string|null)>>}
 */
export function fitProfile(profile, count) {
  const set = profile.reduce((sum, [length]) => sum + (length ?? 0), 0);
  return profile.map(([length, ...rest]) => [length ?? count - set, ...rest]);
}

/**
 * @param {!Array<!Array<(number|string|null)>>} profile Pieces, as SKYWAY.
 * @return {number} How many samples the profile runs.
 */
export function profileLength(profile) {
  return profile.reduce((sum, [length]) => sum + length, 0);
}

/**
 * A profile's height above the ground some way along it.
 * @param {!Array<!Array<(number|string|null)>>} profile Pieces, as SKYWAY.
 * @param {number} s Samples from its start; may be fractional.
 * @return {?number} Meters, 0 off either end, or null over a gap.
 */
export function elevation(profile, s) {
  if (s < 0) return 0;
  let at = 0;
  for (const [length, from, to, how, options] of profile) {
    if (s < at + length) {
      if (how === 'gap') return null;
      const u = (s - at) / length;
      if (how === 'wave') return from + (to - from) * u + options.amp / 2 * (1 - Math.cos(2 * Math.PI * options.count * u));
      return from + (to - from) * (how === 'ease' ? u * u * (3 - 2 * u) : u);
    }
    at += length;
  }
  return 0;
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
 * @param {!Track} track
 * @param {!Float32Array} half The track's half width at each sample.
 * @param {number} margin How far beyond the track's edge still counts.
 * @return {function(number, number): boolean} Whether a point is on the
 *     track or within margin of its edge.
 */
export function nearTrack(track, half, margin) {
  const CELL = 16;
  const cells = new Map();
  for (let i = 0; i < track.count; i++) {
    const key = `${Math.floor(track.x[i] / CELL)},${Math.floor(track.z[i] / CELL)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }
  return (x, z) => {
    const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const i of cells.get(`${cx + dx},${cz + dz}`) || []) {
          if (Math.hypot(track.x[i] - x, track.z[i] - z) < half[i] + margin) return true;
        }
      }
    }
    return false;
  };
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
 * progress until it rejoins the course. On one of the track's shortcuts,
 * progress moves along the route as far as the racer has come along the
 * shortcut. Passing sample 0 going forward adds a lap; backing over it takes
 * the lap away again.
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
  for (const cut of track.shortcuts || []) {
    const span = (cut.to - cut.from + track.count) % track.count;
    const rel = (progress.index - cut.from + track.count) % track.count;
    const along = rel <= span ? rel : rel - track.count;
    if (along < -BEHIND || along > span) continue;
    const dx = cut.bx - cut.ax;
    const dz = cut.bz - cut.az;
    const t = ((x - cut.ax) * dx + (z - cut.az) * dz) / (dx * dx + dz * dz);
    const off = Math.abs((x - cut.ax) * dz - (z - cut.az) * dx) / Math.hypot(dx, dz);
    if (t < 0 || t > 1 || off > SHORTCUT_REACH) continue;
    const ahead = Math.round(t * span) - along;
    if (ahead <= 0) continue;
    const next = progress.index + ahead;
    if (next >= track.count) progress.lap++;
    progress.index = next % track.count;
    return off;
  }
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
