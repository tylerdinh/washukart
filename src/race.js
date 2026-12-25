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
 *   open: boolean, line: number, finish: number,
 * }}
 * An open track runs once from its start to its end rather than round in
 * laps: line is the sample of its start line and finish that of its finish.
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
 * Samples a Catmull-Rom curve through the points at equal spacing, closed
 * unless it's open.
 * Sample 0 is the first point; the tangent (tx, tz) is a unit vector in the
 * direction of travel, and the left-hand normal is (tz, -tx).
 * @param {!Array<!Array<number>>} points [x, z] control points, in order.
 * @param {number} step Distance between samples.
 * @param {boolean=} open Whether it runs from the first point to the last
 *     and stops there.
 * @return {!Track}
 */
export function buildTrack(points, step, open = false) {
  const n = points.length;
  const dense = [];
  const PER_SEGMENT = 64;
  const point = (i) => points[open ? Math.max(0, Math.min(n - 1, i)) : (i + n) % n];
  for (let i = 0; i < (open ? n - 1 : n); i++) {
    const [p0, p1, p2, p3] = [point(i - 1), point(i), point(i + 1), point(i + 2)];
    for (let k = 0; k < PER_SEGMENT; k++) {
      const t = k / PER_SEGMENT;
      dense.push([catmullRom(p0[0], p1[0], p2[0], p3[0], t), catmullRom(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  if (open) dense.push(points[n - 1]);
  const cumulative = [0];
  for (let i = 1; i < dense.length + (open ? 0 : 1); i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cumulative.at(-1);
  // An open curve has a sample at each end; a closed one's last leads back to its first.
  const pieces = Math.round(total / step);
  const count = open ? pieces + 1 : pieces;
  const realStep = total / pieces;
  const x = new Float32Array(count);
  const z = new Float32Array(count);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = i * realStep;
    while (j < cumulative.length - 2 && cumulative[j + 1] < s) j++;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const f = (s - cumulative[j]) / (cumulative[j + 1] - cumulative[j]);
    x[i] = a[0] + (b[0] - a[0]) * f;
    z[i] = a[1] + (b[1] - a[1]) * f;
  }
  const tx = new Float32Array(count);
  const tz = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const [before, after] = open ? [Math.max(0, i - 1), Math.min(count - 1, i + 1)] : [(i - 1 + count) % count, (i + 1) % count];
    const dx = x[after] - x[before];
    const dz = z[after] - z[before];
    const len = Math.hypot(dx, dz);
    tx[i] = dx / len;
    tz[i] = dz / len;
  }
  return {x, z, tx, tz, count, step: realStep, length: total, shortcuts: [], open, line: 0, finish: open ? count - 1 : 0};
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

/** Meters short of where the Mudd Field shortcut meets the track that its last ramp ends. */
const LEAP_SHORT = 28;

/**
 * The leap off the end of the campus route's first shortcut: over the track
 * where the two meet, to come down on it further along.
 * @param {!Track} track With its shortcuts and marks.
 * @return {{ax: number, az: number, bx: number, bz: number, dx: number, dz: number, to: number}} The ramp's
 *     lip, the landing, the way the shortcut runs, and the route sample at the landing.
 */
export function leapOf({shortcuts: [cut], at, x, z}) {
  const len = Math.hypot(cut.bx - cut.ax, cut.bz - cut.az);
  const [dx, dz] = [(cut.bx - cut.ax) / len, (cut.bz - cut.az) / len];
  const to = at.leapDown;
  return {ax: cut.bx - dx * LEAP_SHORT, az: cut.bz - dz * LEAP_SHORT, bx: x[to], bz: z[to], dx, dz, to};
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
 * The Skyway: the stretch of the campus route lifted into the sky, from the
 * garage's ramp on Forsyth to the big ramp facing Sumers Recreation Center,
 * which skywayProfile adds, as
 * [length in samples, height at its start, height at its end, how it gets
 * there, options] for each piece in turn: ease (smoothly), line
 * (straight), climb (ever steeper), wave (rolling bumps, options.count of
 * them options.amp high, each crest a launch), or gap (open air, nothing to
 * land on). Each gap's far side is lower than its lip, so a kart never meets
 * a wall; one too slow to clear it falls. The landings run long enough to
 * catch a kart at full boost. One piece's length may be null, to fill
 * whatever is left. Other options: open (no rails, so a wide line risks
 * falling), wide (the track's half width there), edgePads (boost pads along
 * alternate outer edges, tempting a kart toward the drop), boosts (a row of
 * pads across it every so many samples), stone (built of Brookings's own
 * limestone, with battlements for rails), and on a gap,
 * hoops (how many hang along the boosted flight over it) and aim (a flight
 * steered to come down so many samples past the gap, however fast it left).
 * @type {!Array<!Array<(number|string|null)>>}
 */
const SKYWAY = [
  [20, 0, 10, 'ease'], [10, 10, 10, 'line'], [3, 10, 11.3, 'line'], [7, null, null, 'gap'], [30, 9, 5, 'ease'],
  [46, 5, 5, 'wave', {amp: 1.2, count: 4}], [10, 5, 5, 'line'],
  [32, 5, 13, 'ease'], [10, 13, 13, 'line'], [3, 13, 14.4, 'line'], [9, null, null, 'gap', {hoops: 2}],
  [40, 11.5, 6, 'ease'], [30, 6, 6, 'line', {open: true, edgePads: true}],
  [20, 6, 11, 'ease'], [8, 11, 11, 'line'], [3, 11, 12.4, 'line'], [9, null, null, 'gap', {hoops: 2}],
  // Out over the south fields: an S-bend with no rails, swinging round to face the recreation center.
  [28, 9.5, 7, 'ease'], [null, 7, 7, 'line', {open: true, edgePads: true}], [10, 7, 7, 'line'],
];
/** The ramp at the Skyway's end: its length in samples, and how high it goes from and to. */
const LAUNCH = {length: 46, from: 7, to: 29};

/**
 * The whole Skyway, ending in the ramp that throws karts into the pool.
 * @param {{liftOff: number, lip: number, poolIn: number, splash: number}} at Route samples, from route.json.
 * @return {!Array<!Array<(number|string|null)>>}
 */
export function skywayProfile(at) {
  return [
    ...fitProfile(SKYWAY, at.lip - at.liftOff - LAUNCH.length),
    [LAUNCH.length, LAUNCH.from, LAUNCH.to, 'climb', {boosts: 16}],
    [at.poolIn - at.lip, null, null, 'gap', {aim: at.splash - at.poolIn, hoops: 3}],
  ];
}

/**
 * The Sky Circuit: a one-way run from high over campus to the ground. A lap
 * of kickers, a wide downhill sweeper and an S-bend for drifting leads out
 * over the East End, up one huge ramp and off the top; a long fall ends on
 * top of Brookings Hall's tower, where a last ramp throws the karts west over the
 * Quad, into the sunset, to the lawn by Olin Library and round Graham
 * Chapel to the finish on Mudd Field. Past it the road loops back across
 * the field for the karts to wind down, and fades out into the grass.
 * Its shape is a curve through points, and its deck's height, above base, is
 * in pieces as SKYWAY's; past the last piece it runs on the ground.
 */
export const SKY_CIRCUIT = {
  points: [[232, -48], [190, -49.5], [150, -50], [-30, -50], [-100, -20], [-130, 50], [-100, 120], [-20, 150], [70, 130],
    [130, 80], [190, 110], [270, 130], [340, 90], [362, 10], [385, -52], [450, -88], [525, -62], [600, -40], [668, -72],
    [716, -88], [744, -122], [748, -163], [732, -200], [704, -219], [680, -223.2], [620, -223.2], [560, -223.2],
    [510, -223.2], [425, -223.2], [341, -223.2], [320, -223.2], [299, -223.2], [232, -219.6], [165, -216], [132, -209],
    [98, -207], [66, -213], [42, -228], [27, -250],
    [12, -275], [-10, -299], [-42, -318], [-85, -331], [-135, -337],
    [-185, -338], [-226, -335], [-252, -324], [-260, -309], [-250, -297], [-225, -292], [-190, -293], [-150, -297],
    [-115, -302], [-85, -306]],
  /** The samples of its start line and its finish. */
  line: 16,
  finish: 1292,
  /** The sample the road starts to widen at as it comes onto Mudd Field, and half its width there. */
  field: {from: 1226, half: 9.5},
  /** The height its deck is measured up from, in the campus's own meters: clear of the roofs it passes over. */
  base: 31,
  profile: [
    // The mega jump: a tall kicker over a long gap with hoops, landing on a long downhill, for big combos early.
    [57, 20, 20, 'line'], [4, 20, 23, 'line'], [24, null, null, 'gap', {hoops: 3}], [54, 16, 9, 'ease'],
    [60, 9, 6, 'ease', {open: true, wide: 11, edgePads: true}], [49, 6, 6, 'line', {open: true, wide: 11}],
    [60, 6, 18, 'ease'], [30, 18, 18, 'line'],
    [74, 18, 18, 'line', {open: true, wide: 11}], [83, 18, 12, 'wave', {amp: 1.4, count: 6}],
    // Out over the East End.
    [6, 12, 12, 'line'], [3, 12, 13.4, 'line'], [9, null, null, 'gap', {hoops: 2}], [45, 10.5, 5, 'ease'],
    [92, 5, 5, 'line', {open: true, wide: 11, edgePads: true}], [76, 5, 5, 'wave', {amp: 1.3, count: 5}],
    [60, 5, 12, 'ease'], [57, 12, 12, 'line', {wide: 10}],
    // The huge ramp, the fall, the top of Brookings's tower, between its turrets, and the leap into the sunset.
    [85, 12, 52, 'climb', {boosts: 20}], [85, null, null, 'gap', {aim: 3, hoops: 4, wide: 4}],
    [10, 11.9, 11.9, 'line', {stone: true, wide: 4}], [11, 11.9, 18.9, 'line', {stone: true, wide: 4}],
    [65, null, null, 'gap', {aim: 4, hoops: 3, wide: 4}],
  ],
  /**
   * A cut across the inside of the downhill sweeper: a narrow deck with no
   * rails from one route sample straight to another, with its own profile
   * along it, in 2 m samples: a kicker over a gap halfway, so only a kart
   * with speed makes it across.
   */
  cut: {from: 139, to: 258, half: 2.8, profile: [
    [40, 9, 8.4, 'line'], [3, 8.4, 9.4, 'line'], [6, null, null, 'gap'], [null, 7.6, 6.9, 'ease'],
  ]},
};

/**
 * A profile whose one piece of no set length fills whatever is left.
 * @param {!Array<!Array<(number|string|null)>>} profile
 * @param {number} count Samples the whole of it runs.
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
      return from + (to - from) * (how === 'ease' ? u * u * (3 - 2 * u) : how === 'climb' ? u * u : u);
    }
    at += length;
  }
  return 0;
}

/**
 * Where on a raised deck a racer that came off it goes back: some way short
 * of where it left, but never the far side of a gap it's already over. Down a
 * gap, it goes just past it, as there may be no run-up to clear it with.
 * @param {!Array<!Array<(number|string|null)>>} profile Pieces, as SKYWAY.
 * @param {number} s Samples from its start that the racer had got to.
 * @param {number} back How many samples to set it back.
 * @return {number} Samples from the deck's start.
 */
export function fallBack(profile, s, back) {
  if (elevation(profile, s) === null) {
    let end = 0;
    for (const [length] of profile) {
      end += length;
      if (s < end) return end + 1;
    }
  }
  for (let n = 1; n <= back; n++) {
    if (s - n < 0 || elevation(profile, s - n) === null) return s - n + 1;
  }
  return s - back;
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
  let offCut = Infinity;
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
    if (ahead <= 0) {
      offCut = off;
      continue;
    }
    const next = progress.index + ahead;
    if (next >= track.count) progress.lap++;
    progress.index = next % track.count;
    return off;
  }
  let best = 0;
  let bestD = Infinity;
  for (let k = -BEHIND; k <= AHEAD; k++) {
    if (track.open && (progress.index + k < 0 || progress.index + k >= track.count)) continue;
    const i = (((progress.index + k) % track.count) + track.count) % track.count;
    const d = (track.x[i] - x) ** 2 + (track.z[i] - z) ** 2;
    if (d < bestD) [best, bestD] = [k, d];
  }
  const distance = Math.sqrt(bestD);
  // Still on the shortcut, no further along it than last time: the road beside it is no guide.
  if (offCut < distance) return offCut;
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
 * @param {!Progress} progress
 * @param {!Track} track
 * @param {number} laps How many a race on a closed track runs.
 * @return {boolean} Whether a racer has come as far as the finish.
 */
export function finished(progress, track, laps) {
  return track.open ? progress.index >= track.finish : progress.lap >= laps;
}

/**
 * @param {!Track} track
 * @param {number} laps How many a race on a closed track runs.
 * @return {number} Meters from the start line to the finish.
 */
export function raceLength(track, laps) {
  return track.open ? (track.finish - track.line) * track.step : track.length * laps;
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
