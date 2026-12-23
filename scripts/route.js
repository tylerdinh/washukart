/**
 * @fileoverview Lays out the campus route, src/route.json: a closed loop
 * through hand-placed points, with how far each sample is from the nearest
 * wall, and where the route goes underground, takes off and dives into the
 * pool. It checks that the parts on open ground keep clear of every building.
 *
 * Usage: node scripts/route.js
 */

import {readFileSync, writeFileSync} from 'node:fs';
import {buildTrack} from '../src/race.js';

/**
 * The loop, in order, as [x, z], or [x, z, mark] where a set piece starts or
 * ends. Garage: the East End garage by its two official entrances, the
 * ramps mapped in OpenStreetMap (ways 846607741 and 846607743), each with
 * its portal where the parking_entrance node is: in from Forest Park Parkway
 * at Hoyt Drive, and out to Forsyth at Wrighton Way. Skyway: over
 * Forsyth, out over the south fields and round to a ramp facing Sumers
 * Recreation Center, whose lip throws karts over its wall and through its
 * roof to a splash. Pool: through Sumers to the window in its south-facing
 * wall, and a flight out of it to touchdown. Leap: where karts come down off
 * the ramp at the end of the Mudd Field shortcut.
 */
const POINTS = [
  [372, -222.5], [388, -223], [404, -225], [419, -228.5], [432, -235], [440, -247.5], [442.7, -265], [443.2, -285],
  [443.7, -305], [444.2, -325], [444.8, -345], [446.5, -365], [450, -383], [452.5, -399], [448, -413.5], [436, -420.5],
  [424.5, -414.5], [422, -401], [427.5, -386], [433, -371.4, 'garageIn'], [431.2, -353], [429.2, -335],
  [427.3, -316.7, 'portalIn'], [426, -298], [429, -278], [439, -258.5], [456, -242], [472, -226], [480, -206], [477, -184],
  [463, -168], [443, -156], [424.5, -142], [412.5, -122.5], [406.4, -100.1, 'portalOut'], [404.5, -83.5], [402.6, -67],
  [400.8, -50.8, 'garageOut'], [398, -41], [390.5, -34], [378, -32.3], [358, -35.5, 'liftOff'],
  [330, -39.3], [298, -43], [240, -50], [180, -57.2], [115, -65], [49, -73], [0, -79], [-60, -86.4],
  [-125, -94.2], [-190, -102], [-260, -111], [-330, -120.5], [-364, -121], [-394, -110], [-419, -92],
  [-447, -77], [-480, -70], [-512, -66], [-538, -68.5], [-555, -80], [-560.6, -99.6], [-557.3, -128], [-553.6, -159],
  [-549.9, -190.9, 'lip'], [-545.4, -229], [-540.9, -266.8, 'poolIn'], [-537.5, -296], [-534, -325, 'splash'],
  [-531.3, -347.3], [-528.7, -369.7, 'lane'], [-526.7, -386.6], [-524.6, -404.4], [-517.0, -419.7], [-502.4, -423.7], [-489.3, -416.4], [-485.1, -401.8], [-486.7, -388.9],
  [-488.2, -376.1, 'poolOut'], [-483, -355], [-476.8, -330],
  [-470, -303, 'touchdown'], [-464, -279], [-453, -262], [-434, -254], [-396, -259], [-372, -268], [-346, -277], [-320, -281], [-293, -287],
  [-262, -304], [-225, -325], [-180, -337], [-130, -338], [-85, -328], [-50, -309], [-20, -287], [8, -269],
  [32, -250.5, 'leapDown'], [60, -245.5], [92, -241], [114, -221], [139, -202], [170, -187], [205, -178.6], [220, -178.4],
  [231, -181.2], [237.8, -180.9], [242.4, -187.5], [243.2, -199], [248.5, -212], [263, -223], [283, -226.6], [299, -225.4], [313, -223.85], [328, -222.15], [350, -221.6],
];
/**
 * Straight cuts across open lawn, each from where it leaves the route to
 * where it rejoins: as slow as grass, so they pay off only with a boost.
 */
const SHORTCUTS = [
  [[-290, -288.5], [-22, -288.5]], // Along the foot of Mudd Field.
  [[242, -201], [299, -225.8]], // Across Brookings Quadrangle.
];
/** The least the middle of the route may keep from a wall, on open ground. */
const CLEARANCE = 2.2;
/** The clearance recorded where nothing stands in the way, in meters. */
const OPEN = 9;
/** Samples either side of a wall crossed by a set piece that take its open clearance too. */
const EASE = 8;
/** Samples before and after a ramp on which the route is lined up with it. */
const APPROACH = 26;

const campus = JSON.parse(readFileSync(new URL('../src/campus.json', import.meta.url), 'utf8'));

/** @return {number} Distance to the nearest wall, or 0 inside a building. */
function wallDistance(x, z) {
  let d = Infinity;
  for (const {p} of campus.buildings) {
    let inside = false;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      if ((p[i + 1] > z) !== (p[j + 1] > z) &&
          x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
      d = Math.min(d, pointToSegment(x, z, p[i], p[i + 1], p[j], p[j + 1]));
    }
    if (inside) return 0;
  }
  return d;
}

/** @return {number} */
function pointToSegment(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

const passages = campus.ways.filter((w) => w.passage);
const nearPassage = (x, z) => passages.some(({p}) => {
  for (let k = 0; k + 3 < p.length; k += 2) {
    if (pointToSegment(x, z, p[k], p[k + 1], p[k + 2], p[k + 3]) < 12) return true;
  }
  return false;
});

const points = POINTS.map(([x, z]) => [x, z]);
const track = buildTrack(points, 2);
/** Half the width of a ramp's cutting, with its parapet, in meters. */
const CUTTING = 7;
/** @return {number} Distance from a point on the ground to the garage's open ramps. */
function rampDistance(x, z) {
  const marks = Object.fromEntries(POINTS.filter((p) => p[2]).map((p) => [p[2], p]));
  const [a, b, c, d] = ['garageIn', 'portalIn', 'portalOut', 'garageOut'].map((k) => marks[k]);
  return Math.min(pointToSegment(x, z, a[0], a[1], b[0], b[1]), pointToSegment(x, z, c[0], c[1], d[0], d[1])) - CUTTING;
}
const nearest = ([x, z]) => {
  let best = 0;
  for (let i = 1; i < track.count; i++) {
    if (Math.hypot(track.x[i] - x, track.z[i] - z) < Math.hypot(track.x[best] - x, track.z[best] - z)) best = i;
  }
  return best;
};
const at = Object.fromEntries(POINTS.filter((p) => p[2]).map((p) => [p[2], nearest(p)]));

let tight = 0;
const clearance = [];
for (let i = 0; i < track.count; i++) {
  const [x, z] = [track.x[i], track.z[i]];
  const within = (from, to) => i >= from - EASE && i <= to + EASE;
  if (within(at.garageIn, at.garageOut) || within(at.liftOff, at.poolOut)) {
    clearance.push(OPEN);
    continue;
  }
  // Where it heads into a ramp or out of one, the ramp is the way on, not in the way.
  const leaving = Math.min(Math.abs(i - at.garageIn), Math.abs(i - at.garageOut)) < APPROACH;
  const d = Math.min(wallDistance(x, z), leaving ? Infinity : rampDistance(x, z));
  clearance.push(Math.round(Math.min(d, OPEN) * 10) / 10);
  if (d < CLEARANCE && !nearPassage(x, z)) {
    tight++;
    console.error(`Tight at sample ${i}: (${x.toFixed(1)}, ${z.toFixed(1)}) ${d.toFixed(1)} m`);
  }
}
const shortcuts = SHORTCUTS.map(([a, b]) => [nearest(a), nearest(b)]);
writeFileSync(new URL('../src/route.json', import.meta.url), JSON.stringify({points, step: 2, clearance, shortcuts, at}));
console.log(`${points.length} points, ${Math.round(track.length)} m, ${tight} tight samples`, at, shortcuts);
