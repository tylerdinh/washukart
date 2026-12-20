/**
 * @fileoverview Plans the race route, src/route.json: the shortest way along
 * mapped paths and roads through a list of landmarks, as a closed loop. It
 * then checks the smoothed route keeps clear of every building.
 *
 * Usage: node scripts/route.js
 */

import {readFileSync, writeFileSync} from 'node:fs';
import {buildTrack} from '../src/race.js';

/** The loop, in order: [x, z] near each landmark, snapped to the path network. */
const LANDMARKS = [
  [372, -222.5], // Brookings Hall's front steps.
  [266, -226], // Brookings Quadrangle, through the arch.
  [40, -262], // Between Graham Chapel and Olin Library.
  [60, -75], // Forsyth Boulevard.
  [405, -52], // Forsyth, at the east end.
  [400, -180], // Brookings's front lawn.
];
/**
 * Straight cuts across open lawn, each from where it leaves the route to
 * where it rejoins: as slow as grass, so they pay off only with a boost.
 */
const SHORTCUTS = [
  [[299.8, -225.8], [242, -188.7]], // Across Brookings Quadrangle.
  [[346.6, -36.9], [390.3, -69.3]], // Off Forsyth, across the lawn by the east end.
];
const CLEARANCE = 2.2;

const campus = JSON.parse(readFileSync(new URL('../src/campus.json', import.meta.url), 'utf8'));

const walls = [];
for (const b of campus.buildings) {
  for (let i = 0; i < b.p.length; i += 2) {
    const j = (i + 2) % b.p.length;
    walls.push([b.p[i], b.p[i + 1], b.p[j], b.p[j + 1]]);
  }
}

/** @return {number} Distance to the nearest wall, or 0 inside a building. */
function wallDistance(x, z) {
  for (const b of campus.buildings) {
    if (insideRing(b.p, x, z)) return 0;
  }
  let d = Infinity;
  for (const [ax, az, bx, bz] of walls) {
    if (Math.min(ax, bx) - 30 > x || Math.max(ax, bx) + 30 < x) continue;
    d = Math.min(d, pointToSegment(x, z, ax, az, bx, bz));
  }
  return d;
}

function insideRing(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > z) !== (p[j + 1] > z) &&
        x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) {
      inside = !inside;
    }
  }
  return inside;
}

/** @type {!Map<string, {x: number, z: number, edges: !Array<!Array>}>} */
const nodes = new Map();
const node = (x, z) => {
  const key = `${x},${z}`;
  if (!nodes.has(key)) nodes.set(key, {key, x, z, edges: [], clear: wallDistance(x, z)});
  return nodes.get(key);
};
for (const w of campus.ways) {
  // Wide roads are quicker for karts, so they cost less per meter.
  const cost = w.w >= 8 ? 0.75 : w.t === 'steps' ? 1.6 : 1;
  // Short passages are too tight for a pack of karts; Brookings's arch is long.
  const passageLength = w.passage ? Math.hypot(w.p.at(-2) - w.p[0], w.p.at(-1) - w.p[1]) : 0;
  const squeeze = w.passage && passageLength < 10 ? 25 : 1;
  for (let i = 0; i + 3 < w.p.length; i += 2) {
    // Split long segments so paths that end beside a road can link to it.
    const [ax, az, bx, bz] = w.p.slice(i, i + 4);
    const pieces = Math.ceil(Math.hypot(bx - ax, bz - az) / 3);
    let a = node(ax, az);
    for (let k = 1; k <= pieces; k++) {
      const b = k === pieces ? node(bx, bz) :
          node(Math.round((ax + (bx - ax) * k / pieces) * 10) / 10, Math.round((az + (bz - az) * k / pieces) * 10) / 10);
      // Indoor corridors are mapped too; only real passages go through walls.
      const mid = w.passage ? Infinity : wallDistance((a.x + b.x) / 2, (a.z + b.z) / 2);
      const blocked = mid === 0;
      const hug = mid < 4.5 ? 6 : 1;
      const len = Math.hypot(b.x - a.x, b.z - a.z) * cost * hug * squeeze;
      if (!blocked) {
        a.edges.push([b, len]);
        b.edges.push([a, len]);
      }
      a = b;
    }
  }
}
const all = [...nodes.values()];
// Mapped paths often meet a road or each other without sharing a node, so
// link nodes that nearly touch.
const LINK = 4;
const buckets = new Map();
for (const n of all) {
  const key = `${Math.floor(n.x / LINK)},${Math.floor(n.z / LINK)}`;
  if (!buckets.has(key)) buckets.set(key, []);
  buckets.get(key).push(n);
}
for (const n of all) {
  const cx = Math.floor(n.x / LINK);
  const cz = Math.floor(n.z / LINK);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      for (const m of buckets.get(`${cx + dx},${cz + dz}`) || []) {
        const d = Math.hypot(m.x - n.x, m.z - n.z);
        if (m !== n && d < LINK && n.clear && m.clear) n.edges.push([m, d * 1.5]);
      }
    }
  }
}

/** @return {!Object} The graph node nearest a point. */
function snap([x, z]) {
  let best = null;
  let bestD = Infinity;
  for (const n of all) {
    const d = (n.x - x) ** 2 + (n.z - z) ** 2;
    if (d < bestD && n.edges.length && n.clear > 3) [best, bestD] = [n, d];
  }
  return best;
}

/** @return {!Array<!Object>} Nodes on the cheapest way from a to b. */
function shortest(a, b) {
  const dist = new Map([[a.key, 0]]);
  const prev = new Map();
  const heap = [[0, a]];
  while (heap.length) {
    let bi = 0;
    for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[bi][0]) bi = i;
    const [d, n] = heap[bi];
    heap[bi] = heap[heap.length - 1];
    heap.pop();
    if (n === b) break;
    if (d > dist.get(n.key)) continue;
    for (const [m, len] of n.edges) {
      const nd = d + len;
      if (nd < (dist.get(m.key) ?? Infinity)) {
        dist.set(m.key, nd);
        prev.set(m.key, n);
        heap.push([nd, m]);
      }
    }
  }
  if (!prev.has(b.key)) throw new Error(`No path to ${b.key}`);
  const path = [b];
  while (path[0] !== a) path.unshift(prev.get(path[0].key));
  return path;
}

/** Douglas-Peucker simplification of an open polyline of {x, z}. */
function simplify(pts, tolerance) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let worst = 0;
  let wi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = pointToSegment(pts[i].x, pts[i].z, a.x, a.z, b.x, b.z);
    if (d > worst) [worst, wi] = [d, i];
  }
  if (worst <= tolerance) return [a, b];
  return simplify(pts.slice(0, wi + 1), tolerance).slice(0, -1).concat(simplify(pts.slice(wi), tolerance));
}

function pointToSegment(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

const stops = LANDMARKS.map(snap);
let loop = [];
for (let i = 0; i < stops.length; i++) {
  const leg = shortest(stops[i], stops[(i + 1) % stops.length]);
  loop = loop.concat(loop.length ? leg.slice(1) : leg);
}
loop.pop();
let points = simplify(loop, 1.2);
// Catmull-Rom overshoots between points that are very close together.
points = points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) > 3);
// Long chords let the spline bulge sideways at their ends, into buildings.
const route = [];
for (let i = 0; i < points.length; i++) {
  const a = points[i];
  const b = points[(i + 1) % points.length];
  const pieces = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 12);
  for (let k = 0; k < pieces; k++) {
    route.push([Math.round((a.x + (b.x - a.x) * k / pieces) * 10) / 10,
      Math.round((a.z + (b.z - a.z) * k / pieces) * 10) / 10]);
  }
}

const passages = campus.ways.filter((w) => w.passage);
const nearPassage = (x, z) => passages.some((w) => {
  for (let k = 0; k + 3 < w.p.length; k += 2) {
    if (pointToSegment(x, z, w.p[k], w.p[k + 1], w.p[k + 2], w.p[k + 3]) < 12) return true;
  }
  return false;
});

/** How far from walls the line keeps, where there is room. */
const ROOM = 3.2;

// First smooth out the jogs the path network forces, wherever nothing is in
// the way, so the track flows; points near walls stay put, or the curve
// between them would cut toward the wall.
const SMOOTHING = 16;
for (let pass = 0; pass < SMOOTHING; pass++) {
  for (let i = 0; i < route.length; i++) {
    const p = route[i];
    if (nearPassage(p[0], p[1])) continue;
    const a = route[(i - 1 + route.length) % route.length];
    const b = route[(i + 1) % route.length];
    const moved = [p[0] + ((a[0] + b[0]) / 2 - p[0]) * 0.5, p[1] + ((a[1] + b[1]) / 2 - p[1]) * 0.5];
    const d = wallDistance(...moved);
    if (d < ROOM + 1.5 || wallDistance(...p) < ROOM + 1.5) continue;
    p[0] = Math.round(moved[0] * 10) / 10;
    p[1] = Math.round(moved[1] * 10) / 10;
  }
}

// Then ease the line away from walls it passes close to, where there is room.
for (const p of route) {
  if (nearPassage(p[0], p[1])) continue;
  for (let pass = 0; pass < 3; pass++) {
    const d = wallDistance(p[0], p[1]);
    if (d >= ROOM || d === 0) break;
    let best = null;
    let bestD = Infinity;
    for (const [ax, az, bx, bz] of walls) {
      const wd = pointToSegment(p[0], p[1], ax, az, bx, bz);
      if (wd < bestD) [bestD, best] = [wd, [ax, az, bx, bz]];
    }
    const [ax, az, bx, bz] = best;
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz || 1)));
    const ox = p[0] - (ax + dx * t);
    const oz = p[1] - (az + dz * t);
    const moved = [p[0] + ox / d * (ROOM - d), p[1] + oz / d * (ROOM - d)];
    if (wallDistance(...moved) <= d) break;
    p[0] = Math.round(moved[0] * 10) / 10;
    p[1] = Math.round(moved[1] * 10) / 10;
  }
}

const trackShape = buildTrack(route, 2);
let tight = 0;
const clearance = [];
for (let i = 0; i < trackShape.count; i++) {
  const x = trackShape.x[i];
  const z = trackShape.z[i];
  const d = wallDistance(x, z);
  clearance.push(Math.round(Math.min(d, 9) * 10) / 10);
  if (nearPassage(x, z)) continue;
  if (d < CLEARANCE) {
    tight++;
    console.error(`Tight at s=${Math.round(i * trackShape.step)}: (${x.toFixed(1)}, ${z.toFixed(1)}) ${d.toFixed(1)} m`);
  }
}
// Clearance per sample of the route as the game samples it (buildTrack at 2 m),
// so CPU drivers keep to the middle where walls are close.
const nearest = ([x, z]) => {
  let best = 0;
  for (let i = 1; i < trackShape.count; i++) {
    if (Math.hypot(trackShape.x[i] - x, trackShape.z[i] - z) < Math.hypot(trackShape.x[best] - x, trackShape.z[best] - z)) {
      best = i;
    }
  }
  return best;
};
const shortcuts = SHORTCUTS.map(([a, b]) => [nearest(a), nearest(b)]);
writeFileSync(new URL('../src/route.json', import.meta.url), JSON.stringify({points: route, step: 2, clearance, shortcuts}));
console.log(`${route.length} points, ${Math.round(trackShape.length)} m, ${tight} tight samples`);
