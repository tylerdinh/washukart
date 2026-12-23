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
 * ends. Garage: down the ramp at the foot of Brookings's lawn, round under
 * Tisch Park, and up the garage's real ramp onto Forsyth. Skyway: over
 * Forsyth and Francis Field to the wall of Sumers Recreation Center. Pool:
 * through Sumers to the window in its south-facing wall.
 */
const POINTS = [
  [372, -222.5], [388, -220.6], [404, -218.6, 'garageIn'], [422, -216.3], [440, -214], [470, -210], [493, -203.5],
  [507, -190], [506, -173], [493, -161.5], [472, -160.5], [450, -159.5], [432, -150], [420, -131], [411.5, -107], [407, -85],
  [402.5, -63], [400, -51, 'garageOut'], [393, -41.5], [378, -37], [358, -37.5, 'liftOff'],
  [330, -39.3], [298, -43], [240, -50], [180, -57.2], [115, -65], [49, -73], [0, -79], [-60, -86.4],
  [-125, -94.2], [-190, -102], [-260, -111], [-330, -120], [-390, -128], [-440, -139], [-482, -158], [-512, -186],
  [-528, -216], [-536, -244], [-537.5, -264, 'poolIn'],
  [-535, -290], [-531, -320], [-527, -350], [-522, -380], [-515, -401], [-503, -410.5], [-492.5, -405], [-488.5, -391],
  [-487.6, -376.6, 'poolOut'], [-484, -352], [-476, -331], [-461, -314], [-440, -302.5], [-416, -296], [-390, -290],
  [-355, -284.5], [-322, -281], [-293, -287],
  [-262, -304], [-225, -325], [-180, -337], [-130, -338], [-85, -328], [-50, -309], [-20, -287], [8, -269],
  [32, -250.5], [60, -245.5], [92, -241], [114, -221], [139, -202], [170, -187], [205, -178.6], [220, -178.4],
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
  const d = wallDistance(x, z);
  clearance.push(Math.round(Math.min(d, OPEN) * 10) / 10);
  if (d < CLEARANCE && !nearPassage(x, z)) {
    tight++;
    console.error(`Tight at sample ${i}: (${x.toFixed(1)}, ${z.toFixed(1)}) ${d.toFixed(1)} m`);
  }
}
const shortcuts = SHORTCUTS.map(([a, b]) => [nearest(a), nearest(b)]);
writeFileSync(new URL('../src/route.json', import.meta.url), JSON.stringify({points, step: 2, clearance, shortcuts, at}));
console.log(`${points.length} points, ${Math.round(track.length)} m, ${tight} tight samples`, at, shortcuts);
