/**
 * @fileoverview Builds the drivable campus from src/campus.json: the painted
 * ground, extruded buildings (with arches where paths pass through them),
 * trees, and the collision and surface data the karts drive on.
 */

import * as THREE from 'three';
import {buildBuildings} from './buildings.js';
import {Garage} from './garage.js';
import {buildLandmarks} from './landmarks.js';
import {Pool} from './pool.js';
import {mulberry32} from './rng.js';
import {Terrain} from './terrain.js';
import {
  asphaltTexture, glowTexture, groundDetailTexture, leafTexture, limestoneTexture, pavingTexture, skyTexture,
  sunsetTexture,
} from './textures.js';

/** Ground texture resolution, in pixels per meter. */
const PX_PER_M = 2;
/** Collision grid cell size, in meters. */
const CELL = 12;

/** Driving surfaces, as stored in the surface map's red channel. */
export const Surface = {GRASS: 0, ROAD: 1, ROUGH: 2, SAND: 3, WATER: 4, STEPS: 5};

const AREA_STYLE = {
  grass: {fill: '#6c9a4b', surface: Surface.GRASS},
  pitch: {fill: '#5f9d48', surface: Surface.GRASS},
  garden: {fill: '#5d8f3e', surface: Surface.ROUGH},
  scrub: {fill: '#4f7d38', surface: Surface.ROUGH},
  wood: {fill: '#3f6a30', surface: Surface.ROUGH},
  sand: {fill: '#dfcf9c', surface: Surface.SAND},
  track: {fill: '#b4573f', surface: Surface.ROAD},
  water: {fill: '#4f9fd2', surface: Surface.WATER},
  plaza: {fill: '#d9cfbd', surface: Surface.ROAD},
  parking: {fill: '#8d9095', surface: Surface.ROAD},
};
const AREA_ORDER = ['grass', 'pitch', 'wood', 'scrub', 'garden', 'sand', 'track', 'water', 'parking', 'plaza'];

const PATHS = new Set(['footway', 'cycleway', 'path', 'steps', 'corridor', 'pedestrian']);
const LAWN = '#6c9a4b';
const PATH_COLOR = '#ddd3c0';
const ASPHALT = '#5a5d63';

/**
 * Everything the game needs to know about the campus.
 * @typedef {{
 *   group: !THREE.Group,
 *   bounds: !Array<number>,
 *   ground: !HTMLCanvasElement,
 *   pxPerM: number,
 *   heightAt: function(number, number, number=): number,
 *   groundAt: function(number, number): number,
 *   waterAt: function(number, number): ?number,
 *   ceilingAt: function(number, number, number): number,
 *   slope: function(number, number, number, number, number=): number,
 *   normalAt: function(number, number): !THREE.Vector3,
 *   layOn: function(!Array<!Array<!Array<number>>>, number, boolean=): !THREE.BufferGeometry,
 *   update: function(number),
 *   surfaceAt: function(number, number, number=): number,
 *   collide: function(!Object, number): ?{nx: number, nz: number},
 *   blocked: function(number, number, number, number=): boolean,
 *   placeAt: function(number, number): string,
 *   course: function(boolean=): !CourseLayer,
 *   setCourse: function(?CourseLayer),
 *   garage: ?Garage,
 *   pool: ?Pool,
 * }}
 */
export let World;

/** How far below the ground a body must be to count as under it, in the garage. */
const UNDER = 2;

/**
 * A race course's own barriers, ramps and track surface, which count only
 * while it's the course set out. A course in the sky lifts karts on it
 * clear of the campus's walls and trees.
 * @typedef {{
 *   addBarrier: function(number, number, number, number),
 *   addRamp: function(function(number, number): number),
 *   paveCourse: function(!Array<!Array<!Array<number>>>, number),
 * }}
 */
export let CourseLayer;

/** Where the sun sets: just over the horizon, straight ahead of a kart leaping off Brookings's tower. */
export const SUNSET_DIRECTION = new THREE.Vector3(-0.975, 0.1, 0.2);
/** How high above the ground a course's barriers stop a kart: a jump clears them. */
const BARRIER_TOP = 5;
/** How far above the ground a kart on a course in the sky clears the campus's walls and trees. */
const SKY_CLEAR = 6;

/** How far a landmark may be moved to clear the race, and the room it needs around it, in meters. */
const ASIDE = {most: 12, step: 0.5, room: 2.2};

/**
 * @param {!Array<number>} at [x, z].
 * @param {function(number, number): boolean} keepClear
 * @return {?Array<number>} The nearest place out of the way, or null if there's none near.
 */
function stepAside([x, z], keepClear) {
  const around = Array.from({length: 24}, (_, k) => [Math.cos(k * Math.PI / 12), Math.sin(k * Math.PI / 12)]);
  for (let r = ASIDE.step; r <= ASIDE.most; r += ASIDE.step) {
    for (const [dx, dz] of around) {
      const [px, pz] = [x + dx * r, z + dz * r];
      if (!around.some(([ex, ez]) => keepClear(px + ex * ASIDE.room, pz + ez * ASIDE.room))) return [px, pz];
    }
  }
  return null;
}

/**
 * Builds the campus.
 * @param {!Object} campus Parsed src/campus.json.
 * @param {!Terrain} terrain
 * @param {number} maxTexture The renderer's largest texture size.
 * @param {function(number, number): boolean=} keepClear Where no trees,
 *     lamps, benches or statues may stand, such as on the race track.
 * @param {?Object=} route The campus route, whose garage and pool are built
 *     along it, with its at marks from route.json.
 * @return {!World}
 */
export function buildWorld(campus, terrain, maxTexture, keepClear = () => false, route = null) {
  const clear = (flat) => flat.filter((v, i) => !keepClear(flat[i - i % 2], flat[i - i % 2 + 1]));
  campus = {
    ...campus,
    ways: [...campus.ways, ...pathLinks(campus.ways, campus.bounds)],
    trees: clear(campus.trees),
    lamps: clear(campus.lamps),
    benches: clear(campus.benches),
    features: campus.features.flatMap((f) => {
      if (!f.at || !keepClear(...f.at)) return [f];
      // Landmarks step aside for the race; a lamp or a bench just goes.
      const at = f.n && stepAside(f.at, keepClear);
      return at ? [{...f, at}] : [];
    }),
  };
  const [minX, minZ, maxX, maxZ] = campus.bounds;
  const grids = groundGrids(campus.bounds, (x, z) => terrain.heightAt(x, z));
  const inside = (x, z) => x >= minX && x <= maxX && z >= minZ && z <= maxZ;
  // Everything stands on the ground as drawn, so nothing sinks into it or floats over it.
  const groundAt = (x, z) => (inside(x, z) ? grids[0].heightAt(x, z) : terrain.heightAt(x, z));
  // The course set out, whose barriers, ramps and track surface count; null in free drive.
  let active = null;
  const garage = route && new Garage(route, route.at, groundAt);
  const rec = route && campus.buildings.find((b) => b.n === 'Sumers Recreation Center');
  const pool = rec ? new Pool(route, rec, groundAt) : null;
  if (garage) grids[0].holes = garage.holes;
  // A body's own height, when given, tells the garage's floor from the lawn over it.
  const heightAt = (x, z, at = Infinity) => {
    let lift = 0;
    if (active) for (const ramp of active.ramps) lift += ramp(x, z);
    // A deck passing over the garage or the pool hides them.
    const floor = lift > UNDER ? null : garage?.heightAt(x, z, at) ?? pool?.heightAt(x, z);
    return floor ?? groundAt(x, z) + lift;
  };
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const scale = Math.min(PX_PER_M, maxTexture / Math.max(width, depth));
  const group = new THREE.Group();
  const rng = mulberry32(2026);

  const passages = campus.ways.filter((w) => w.passage).map((w) => ({p: extend(w.p, 10)}));
  const segments = new SegmentGrid(minX, minZ, width, depth, groundAt);

  group.add(groundMesh(paintGround(campus, scale, false), campus.bounds, grids));
  // The minimap and menus get their own coarser copy, with every road and path.
  const ground = paintGround(campus, 1, true);
  const steps = [];
  group.add(roadMeshes(campus.ways, grids, steps, keepClear));
  const layOn = (polys, lift, overSteps = true) => {
    const {pos, uv, normal} = layAcross(polys, grids, overSteps ? steps : [], lift);
    return flatGeometry(pos, uv, normal);
  };
  const surface = paintSurface(campus);

  group.add(buildBuildings(campus.buildings, passages, segments, groundAt, rng, pool));
  for (const place of [garage, pool]) {
    if (!place) continue;
    place.build(segments);
    group.add(place.group);
  }
  const trees = treeMeshes(campus.trees, segments, groundAt, rng);
  group.add(trees.trunk, trees.canopy);
  const knocked = new Knocked(trees, group);
  group.add(boundaryHedge(campus.bounds, groundAt));
  const landmarks = buildLandmarks(campus, groundAt, segments, layOn);
  group.add(landmarks.group);

  const named = campus.buildings.filter((b) => b.n).map((b) => ({name: b.n, ...centroid(b.p), ring: b.p}));
  const streets = campus.ways.filter((w) => w.n && !PATHS.has(w.t));

  return {
    group,
    bounds: campus.bounds,
    ground,
    pxPerM: 1,
    garage,
    pool,
    heightAt,
    /** @return {?number} The water's surface over (x, z), or null where there's none to sink in. */
    waterAt: (x, z) => pool?.waterAt(x, z) ?? null,
    /** @return {number} The height of whatever's over a body at (x, y, z), if it's under cover. */
    ceilingAt: (x, z, y) => Math.min(garage?.ceilingAt(x, z, y) ?? Infinity, pool?.ceilingAt(x, z, y) ?? Infinity),
    /** @return {number} The ground's height, ignoring the race course's ramps. */
    groundAt,
    /** @return {number} The ground's rise per meter in a unit direction. */
    slope(x, z, dx, dz, y) {
      return (heightAt(x + dx, z + dz, y) - heightAt(x - dx, z - dz, y)) / 2;
    },
    normalAt(x, z) {
      return inside(x, z) ? new THREE.Vector3(...grids[0].normalAt(x, z)) : new THREE.Vector3(0, 1, 0);
    },
    /**
     * Lays flat convex polygons of corners [x, z, u, v] on the ground, lift
     * meters above it, and over stair treads unless overSteps is false.
     */
    layOn,
    /** Animates clocks, fountains and weather vanes, and trees knocked flying. */
    update(time) {
      landmarks.update(time);
      knocked.update(time);
    },
    /**
     * Knocks flying every tree a body at (x, z) overlaps, as a boosting kart
     * does, clearing them out of its way.
     * @param {number} x
     * @param {number} z
     * @param {number} radius The body's.
     * @param {number} vx The body's velocity, which the trees take with them.
     * @param {number} vz
     * @param {number} y The body's height.
     * @return {number} How many were knocked.
     */
    smash(x, z, radius, vx, vz, y) {
      let count = 0;
      for (const item of segments.near(x, z)) {
        const tag = item[5];
        if (!tag || tag.down || y < item[6] || y > item[7] || Math.hypot(item[0] - x, item[1] - z) > radius + item[4]) continue;
        knocked.knock(tag, vx, vz);
        count++;
      }
      return count;
    },
    /**
     * The surface at (x, z): the course's where it's paved, else the
     * campus's. A body high on a course's deck drives on road, whatever
     * lies far below, as does one in the garage or the pool.
     * @param {number} x
     * @param {number} z
     * @param {number=} y The body's height, if it has one.
     * @return {number} A Surface.
     */
    surfaceAt(x, z, y = -Infinity) {
      if (active && y - groundAt(x, z) > SKY_CLEAR) return Surface.ROAD;
      if (garage?.heightAt(x, z, y) != null || pool?.heightAt(x, z) != null) return Surface.ROAD;
      const px = Math.floor(x - minX);
      const pz = Math.floor(z - minZ);
      if (px < 0 || pz < 0 || px >= surface.width || pz >= surface.height) return Surface.ROUGH;
      const i = pz * surface.width + px;
      const paved = active?.surface[i];
      return paved != null && paved !== NO_SURFACE ? paved : surface.data[i];
    },
    collide(body, radius) {
      const aloft = active?.sky && body.y - groundAt(body.x, body.z) > SKY_CLEAR;
      const hit = aloft ? null : segments.collide(body, radius, campus.bounds);
      return (active && active.barriers.collide(body, radius, campus.bounds)) || hit;
    },
    /**
     * Makes a race course's layer of barriers, ramps and surface.
     * @param {boolean=} sky Whether the course is in the sky, above the campus.
     * @return {!CourseLayer}
     */
    course(sky = false) {
      const layer = {sky, ramps: [], barriers: new SegmentGrid(minX, minZ, maxX - minX, maxZ - minZ, groundAt),
        surface: new Uint8Array(surface.data.length).fill(NO_SURFACE)};
      return {
        layer,
        /** Adds a barrier from (ax, az) to (bx, bz). */
        addBarrier(ax, az, bx, bz) {
          layer.barriers.add(ax, az, bx, bz, Math.max(groundAt(ax, az), groundAt(bx, bz)) + BARRIER_TOP);
        },
        /** Adds a ramp: a function giving its height above the ground at (x, z). */
        addRamp(ramp) {
          layer.ramps.push(ramp);
        },
        /** Gives the course's convex polygons, corners [x, z, ...], a surface. */
        paveCourse(polys, kind) {
          const g = surface.canvas.getContext('2d', {willReadFrequently: true});
          g.setTransform(1, 0, 0, 1, -minX, -minZ);
          g.clearRect(minX, minZ, surface.width, surface.height);
          g.fillStyle = '#fff';
          for (const poly of polys) fillRing(g, poly.flatMap(([x, z]) => [x, z]));
          const alpha = g.getImageData(0, 0, surface.width, surface.height).data;
          for (let i = 0; i < layer.surface.length; i++) if (alpha[i * 4 + 3] > 127) layer.surface[i] = kind;
        },
      };
    },
    /**
     * Sets a race course out, so its barriers, ramps and surface count, or
     * none, for free driving.
     * @param {?CourseLayer} course
     */
    setCourse(course) {
      active = course ? course.layer : null;
    },
    /** @return {boolean} Whether a circle at (x, z), y high if given, overlaps a wall or tree. */
    blocked(x, z, radius, y) {
      const probe = {x, z, y};
      segments.collide(probe, radius, campus.bounds);
      return probe.x !== x || probe.z !== z;
    },
    placeAt(x, z, y = Infinity) {
      if (garage?.ceilingAt(x, z, y) < Infinity) return 'East End Garage';
      for (const b of named) {
        if (Math.abs(b.x - x) < 90 && Math.abs(b.z - z) < 90 && distanceToRing(b.ring, x, z) < 10) return b.name;
      }
      let best = '';
      let bestD = 9;
      for (const w of streets) {
        const d = distanceToLine(w.p, x, z, false);
        if (d < bestD + w.w / 2) {
          bestD = d - w.w / 2;
          best = w.n;
        }
      }
      return best;
    },
  };
}

/**
 * Paints lawns, areas, paths, roads and soft shadows into one canvas, used
 * as the ground texture and the minimap.
 * @return {!HTMLCanvasElement}
 */
function paintGround(campus, scale, withWays) {
  const [minX, minZ, maxX, maxZ] = campus.bounds;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((maxX - minX) * scale);
  canvas.height = Math.ceil((maxZ - minZ) * scale);
  const g = canvas.getContext('2d');
  g.setTransform(scale, 0, 0, scale, -minX * scale, -minZ * scale);
  g.fillStyle = LAWN;
  g.fillRect(minX, minZ, maxX - minX, maxZ - minZ);
  mottle(g, campus.bounds);

  for (const kind of AREA_ORDER) {
    g.fillStyle = AREA_STYLE[kind].fill;
    for (const a of campus.areas) if (a.t === kind) fillRing(g, a.p);
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // In 3D the roads and paths are their own geometry; painted underneath
  // too, their soft edges would show as halos.
  for (const w of withWays ? campus.ways : []) {
    g.strokeStyle = PATHS.has(w.t) ? '#b9ad97' : '#c9c4ba';
    g.lineWidth = w.w + (PATHS.has(w.t) ? 0.6 : 1.4);
    strokeLine(g, w.p);
  }
  for (const w of withWays ? campus.ways : []) {
    if (!PATHS.has(w.t)) continue;
    g.strokeStyle = PATH_COLOR;
    g.lineWidth = w.w;
    strokeLine(g, w.p);
  }
  for (const w of withWays ? campus.ways : []) {
    if (PATHS.has(w.t)) continue;
    g.strokeStyle = ASPHALT;
    g.lineWidth = w.w;
    strokeLine(g, w.p);
  }
  g.strokeStyle = '#e8c547';
  g.lineWidth = 0.3;
  g.setLineDash([3, 3]);
  for (const w of withWays ? campus.ways : []) {
    if (w.w >= 10) strokeLine(g, w.p);
  }
  g.setLineDash([]);
  // Shadows fall to the northeast, away from a low southwestern sun.
  g.fillStyle = 'rgba(20, 40, 20, 0.28)';
  for (const b of campus.buildings) {
    g.save();
    g.translate(Math.min(b.h * 0.25, 5), -Math.min(b.h * 0.25, 5));
    fillRing(g, b.p);
    g.restore();
  }
  for (let i = 0; i < campus.trees.length; i += 2) {
    g.beginPath();
    g.arc(campus.trees[i] + 1.2, campus.trees[i + 1] - 1.2, 2.6, 0, Math.PI * 2);
    g.fill();
  }
  return canvas;
}

/** Scatters faint light and dark speckles over the lawn so it isn't flat. */
function mottle(g, [minX, minZ, maxX, maxZ]) {
  const rng = mulberry32(7);
  for (let i = 0; i < 60000; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(255,255,220,0.06)' : 'rgba(0,40,0,0.07)';
    const s = 0.5 + rng() * 2;
    g.fillRect(minX + rng() * (maxX - minX), minZ + rng() * (maxZ - minZ), s, s);
  }
}

/** Marks the race course's surface map where the course doesn't change the surface. */
const NO_SURFACE = 255;

/**
 * Paints the driving surface at one pixel per meter and reads it back.
 * @return {{data: !Uint8Array, width: number, height: number, canvas: !HTMLCanvasElement}}
 */
function paintSurface(campus) {
  const [minX, minZ, maxX, maxZ] = campus.bounds;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(maxX - minX);
  canvas.height = Math.ceil(maxZ - minZ);
  const g = canvas.getContext('2d', {willReadFrequently: true});
  g.setTransform(1, 0, 0, 1, -minX, -minZ);
  const code = (s) => `rgb(${s * 50},0,0)`;
  g.fillStyle = code(Surface.GRASS);
  g.fillRect(minX, minZ, maxX - minX, maxZ - minZ);
  for (const kind of AREA_ORDER) {
    g.fillStyle = code(AREA_STYLE[kind].surface);
    for (const a of campus.areas) if (a.t === kind) fillRing(g, a.p);
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const w of campus.ways) {
    g.strokeStyle = code(w.t === 'steps' ? Surface.STEPS : Surface.ROAD);
    g.lineWidth = w.t === 'steps' ? w.w : w.w + 1;
    strokeLine(g, w.p);
  }
  const rgba = g.getImageData(0, 0, canvas.width, canvas.height).data;
  const data = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < data.length; i++) data[i] = Math.round(rgba[i * 4] / 50);
  return {data, width: canvas.width, height: canvas.height, canvas};
}

/** Ground mesh cell size on campus and beyond it, in meters. */
const GROUND_CELL = 6;
const BEYOND_CELL = 60;
/** How far the lawn beyond the campus reaches from its center, in meters. */
const BEYOND_REACH = 2500;

/**
 * The ground as drawn: a grid on the campus, and a coarser one around it,
 * lowered a little so the hedge hides the seam.
 * @return {!Array<!GroundGrid>}
 */
function groundGrids([minX, minZ, maxX, maxZ], heightAt) {
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const cols = Math.ceil(width / GROUND_CELL);
  const rows = Math.ceil(depth / GROUND_CELL);
  const campus = new GroundGrid(heightAt, minX, minZ, cols, rows, width / cols, depth / rows, 0, null);
  // The beyond grid's lines meet the campus edge, so whole cells cover it.
  const innerCols = Math.ceil(width / BEYOND_CELL);
  const innerRows = Math.ceil(depth / BEYOND_CELL);
  const cw = width / innerCols;
  const cd = depth / innerRows;
  const ex = Math.ceil((BEYOND_REACH - width / 2) / cw);
  const ez = Math.ceil((BEYOND_REACH - depth / 2) / cd);
  const beyond = new GroundGrid(heightAt, minX - ex * cw, minZ - ez * cd, innerCols + 2 * ex, innerRows + 2 * ez,
      cw, cd, 0.4, [ex, ez, ex + innerCols, ez + innerRows]);
  return [campus, beyond];
}

/**
 * A stretch of ground as drawn: the terrain sampled at the corners of a grid
 * of cells, each split corner to corner into two flat triangles. Whatever is
 * laid on it is cut along the same creases, so it keeps a constant height
 * above it rather than being poked through where the ground bends.
 */
class GroundGrid {
  /**
   * @param {function(number, number): number} heightAt
   * @param {number} x0 West edge.
   * @param {number} z0 North edge.
   * @param {number} cols
   * @param {number} rows
   * @param {number} cw Cell width.
   * @param {number} cd Cell depth.
   * @param {number} drop How far below the terrain it lies.
   * @param {?Array<number>} hole Cells [i0, j0, i1, j1) left out, where another grid lies.
   */
  constructor(heightAt, x0, z0, cols, rows, cw, cd, drop, hole) {
    Object.assign(this, {x0, z0, cols, rows, cw, cd, hole});
    /** @type {!Array<!Array<!Array<number>>>} Convex openings [x, z] cut through the ground, as over the garage's ramps. */
    this.holes = [];
    const stride = cols + 1;
    this.h = new Float32Array(stride * (rows + 1));
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) this.h[j * stride + i] = heightAt(x0 + i * cw, z0 + j * cd) - drop;
    }
    // Smooth normals from the neighboring corners, so draped ribbons shade like the ground under them.
    this.normals = new Float32Array(this.h.length * 3);
    const n = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const at = (a, b) => this.h[Math.min(Math.max(b, 0), rows) * stride + Math.min(Math.max(a, 0), cols)];
        const dx = (at(i + 1, j) - at(i - 1, j)) / ((Math.min(i + 1, cols) - Math.max(i - 1, 0)) * cw);
        const dz = (at(i, j + 1) - at(i, j - 1)) / ((Math.min(j + 1, rows) - Math.max(j - 1, 0)) * cd);
        n.set(-dx, 1, -dz).normalize().toArray(this.normals, (j * stride + i) * 3);
      }
    }
  }

  /** @return {boolean} Whether cell (i, j) is left out. */
  skips(i, j) {
    const o = this.hole;
    return o !== null && i >= o[0] && i < o[2] && j >= o[1] && j < o[3];
  }

  /**
   * The corners of the triangle under (x, z) and their weights.
   * @return {!Array<number>} Corner index, weight, three times over.
   */
  weights(x, z) {
    const gx = (x - this.x0) / this.cw;
    const gz = (z - this.z0) / this.cd;
    const i = Math.min(Math.max(Math.floor(gx), 0), this.cols - 1);
    const j = Math.min(Math.max(Math.floor(gz), 0), this.rows - 1);
    const fx = gx - i;
    const fz = gz - j;
    const k = j * (this.cols + 1) + i;
    const far = k + this.cols + 2;
    return fx >= fz ? [k, 1 - fx, k + 1, fx - fz, far, fz] : [k, 1 - fz, k + this.cols + 1, fz - fx, far, fx];
  }

  /** @return {number} The drawn ground's height at (x, z). */
  heightAt(x, z) {
    const [a, wa, b, wb, c, wc] = this.weights(x, z);
    return this.h[a] * wa + this.h[b] * wb + this.h[c] * wc;
  }

  /**
   * Appends the drawn ground's point and normal at (x, z), raised by lift.
   * @param {!Array<number>} pos
   * @param {!Array<number>} normal
   */
  pushPoint(x, z, lift, pos, normal) {
    const [a, wa, b, wb, c, wc] = this.weights(x, z);
    const n = this.normals;
    pos.push(x, this.h[a] * wa + this.h[b] * wb + this.h[c] * wc + lift, z);
    for (let d = 0; d < 3; d++) normal.push(n[a * 3 + d] * wa + n[b * 3 + d] * wb + n[c * 3 + d] * wc);
  }

  /** @return {!Array<number>} The drawn ground's smoothed normal at (x, z). */
  normalAt(x, z) {
    const [a, wa, b, wb, c, wc] = this.weights(x, z);
    const n = this.normals;
    const out = [0, 1, 2].map((d) => n[a * 3 + d] * wa + n[b * 3 + d] * wb + n[c * 3 + d] * wc);
    const len = Math.hypot(...out);
    return out.map((v) => v / len);
  }

  /**
   * @param {!Array<number>} bounds [minX, minZ, maxX, maxZ] the texture spans.
   * @return {!THREE.BufferGeometry}
   */
  geometry([minX, minZ, maxX, maxZ]) {
    const {cols, rows} = this;
    const pos = [];
    const uv = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const x = this.x0 + i * this.cw;
        const z = this.z0 + j * this.cd;
        pos.push(x, this.h[j * (cols + 1) + i], z);
        uv.push((x - minX) / (maxX - minX), 1 - (z - minZ) / (maxZ - minZ));
      }
    }
    const index = [];
    // Normals of the corners added round the holes.
    const extra = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (this.skips(i, j)) continue;
        const k = j * (cols + 1) + i;
        const far = k + cols + 2;
        const [xa, za] = [this.x0 + i * this.cw, this.z0 + j * this.cd];
        const cell = [[xa, za], [xa + this.cw, za], [xa + this.cw, za + this.cd], [xa, za + this.cd]];
        if (!this.holes.some((h) => boxesMeet(h, cell))) {
          index.push(k, far, k + 1, k, k + cols + 1, far);
          continue;
        }
        for (const half of [[cell[0], cell[2], cell[1]], [cell[0], cell[3], cell[2]]]) {
          for (const piece of cutOut([half], this.holes)) {
            const first = pos.length / 3;
            for (const [x, z] of piece) {
              this.pushPoint(x, z, 0, pos, extra);
              uv.push((x - minX) / (maxX - minX), 1 - (z - minZ) / (maxZ - minZ));
            }
            for (let v = 1; v + 1 < piece.length; v++) index.push(first, first + v, first + v + 1);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([...this.normals, ...extra], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
  }

  /**
   * Cuts a flat convex polygon along this grid's cells and creases, passing
   * each piece that lies on it to emit.
   * @param {!Array<!Array<number>>} poly Corners, each [x, z, ...attributes].
   * @param {function(!Array<!Array<number>>)} emit
   */
  cut(poly, emit) {
    const xs = poly.map((p) => p[0]);
    const zs = poly.map((p) => p[1]);
    const cell = (v, origin, size, count) => Math.min(Math.max(Math.floor((v - origin) / size), 0), count - 1);
    const i0 = cell(Math.min(...xs), this.x0, this.cw, this.cols);
    const i1 = cell(Math.max(...xs), this.x0, this.cw, this.cols);
    const j0 = cell(Math.min(...zs), this.z0, this.cd, this.rows);
    const j1 = cell(Math.max(...zs), this.z0, this.cd, this.rows);
    for (let i = i0; i <= i1; i++) {
      const xa = this.x0 + i * this.cw;
      const column = clipPolygon(clipPolygon(poly, (p) => p[0] - xa), (p) => xa + this.cw - p[0]);
      if (column.length < 3) continue;
      for (let j = j0; j <= j1; j++) {
        if (this.skips(i, j)) continue;
        const za = this.z0 + j * this.cd;
        const square = clipPolygon(clipPolygon(column, (p) => p[1] - za), (p) => za + this.cd - p[1]);
        if (square.length < 3) continue;
        const crease = (p) => (p[0] - xa) / this.cw - (p[1] - za) / this.cd;
        for (const half of [clipPolygon(square, crease), clipPolygon(square, (p) => -crease(p))]) {
          if (half.length < 3) continue;
          if (this.holes.length) cutOut([half], this.holes).forEach(emit);
          else emit(half);
        }
      }
    }
  }
}

/**
 * Clips a convex polygon to where side(p) >= 0, interpolating every attribute.
 * @param {!Array<!Array<number>>} poly
 * @param {function(!Array<number>): number} side Linear in the corner's x and z.
 * @return {!Array<!Array<number>>}
 */
function clipPolygon(poly, side) {
  const out = [];
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k];
    const b = poly[(k + 1) % poly.length];
    const sa = side(a);
    const sb = side(b);
    if (sa >= 0) out.push(a);
    if ((sa >= 0) !== (sb >= 0)) {
      const t = sa / (sa - sb);
      out.push(a.map((v, d) => v + (b[d] - v) * t));
    }
  }
  return out;
}

/**
 * Cuts convex holes out of convex polygons.
 * @param {!Array<!Array<!Array<number>>>} polys
 * @param {!Array<!Array<!Array<number>>>} holes
 * @return {!Array<!Array<!Array<number>>>} What's left, in convex pieces wound as they were.
 */
function cutOut(polys, holes) {
  for (const hole of holes) {
    const next = [];
    for (const poly of polys) {
      if (!boxesMeet(poly, hole)) {
        next.push(poly);
        continue;
      }
      let left = poly;
      for (const side of innerSides(hole)) {
        const off = clipPolygon(left, (p) => -side(p));
        if (off.length >= 3) next.push(off);
        left = clipPolygon(left, side);
        if (left.length < 3) break;
      }
    }
    polys = next;
  }
  return polys;
}

/** @return {!Array<function(!Array<number>): number>} For each edge of a convex polygon, a function positive on its inner side. */
function innerSides(corners) {
  const edges = corners.map((a, k) => {
    const b = corners[(k + 1) % corners.length];
    return (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  });
  const sign = Math.sign(edges[0](corners[2])) || 1;
  return edges.map((f) => (p) => sign * f(p));
}

/**
 * A stair tread: its corners, wound like a ribbon's, and its height.
 * @typedef {{corners: !Array<!Array<number>>, y: number}}
 */
let Tread;

/** How far markings laid across a stair tread sit above it, in meters. */
const ON_TREAD = 0.02;

/**
 * Lays flat convex polygons on the drawn ground, lift above it, and across
 * any stair treads they reach, just above those.
 * @param {!Array<!Array<!Array<number>>>} polys Corners [x, z, u, v].
 * @param {!Array<!GroundGrid>} grids
 * @param {!Array<!Tread>} steps
 * @param {number} lift
 * @return {{pos: !Array<number>, uv: !Array<number>, normal: !Array<number>}}
 */
function layAcross(polys, grids, steps, lift) {
  const out = {pos: [], uv: [], normal: []};
  const sides = steps.map(({corners}) => innerSides(corners));
  for (const poly of polys.map(facingUp)) {
    let rest = [poly];
    steps.forEach((step, i) => {
      const next = [];
      for (const piece of rest) {
        if (!boxesMeet(piece, step.corners)) {
          next.push(piece);
          continue;
        }
        // The part on the tread, then the parts off each of its edges.
        let on = piece;
        for (const side of sides[i]) on = clipPolygon(on, side);
        if (on.length >= 3) {
          for (let k = 1; k + 1 < on.length; k++) {
            for (const [x, z, u, v] of [on[0], on[k], on[k + 1]]) {
              out.pos.push(x, step.y + ON_TREAD, z);
              out.uv.push(u, v);
              out.normal.push(0, 1, 0);
            }
          }
        }
        let left = piece;
        for (const side of sides[i]) {
          const off = clipPolygon(left, (p) => -side(p));
          if (off.length >= 3) next.push(off);
          left = clipPolygon(left, side);
          if (left.length < 3) break;
        }
      }
      rest = next;
    });
    drape(rest, grids, lift, out);
  }
  return out;
}

/** @return {boolean} Whether two polygons' bounding boxes overlap. */
function boxesMeet(p, q) {
  const box = (r) => [Math.min(...r.map((c) => c[0])), Math.min(...r.map((c) => c[1])),
    Math.max(...r.map((c) => c[0])), Math.max(...r.map((c) => c[1]))];
  const [a, b] = [box(p), box(q)];
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
}

/** @return {!Array<!Array<number>>} The polygon wound counterclockwise as seen from above, so it faces up. */
function facingUp(poly) {
  let area = 0;
  for (let k = 0; k < poly.length; k++) {
    const [a, b] = [poly[k], poly[(k + 1) % poly.length]];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area > 0 ? poly.slice().reverse() : poly;
}

/**
 * Lays flat convex polygons on the drawn ground at a constant height above it.
 * @param {!Array<!Array<!Array<number>>>} polys Corners [x, z, u, v], wound either way.
 * @param {!Array<!GroundGrid>} grids
 * @param {number} lift
 * @param {{pos: !Array<number>, uv: !Array<number>, normal: !Array<number>}=} out Appended to.
 * @return {{pos: !Array<number>, uv: !Array<number>, normal: !Array<number>}} out.
 */
function drape(polys, grids, lift, out = {pos: [], uv: [], normal: []}) {
  for (const poly of polys.map(facingUp)) {
    for (const grid of grids) {
      grid.cut(poly, (piece) => {
        for (let k = 1; k + 1 < piece.length; k++) {
          for (const [x, z, u, v] of [piece[0], piece[k], piece[k + 1]]) {
            grid.pushPoint(x, z, lift, out.pos, out.normal);
            out.uv.push(u, v);
          }
        }
      });
    }
  }
  return out;
}

/**
 * @param {!Array<number>} pos
 * @param {!Array<number>} uv
 * @param {?Array<number>} normal Computed from the faces when null.
 * @return {!THREE.BufferGeometry}
 */
function flatGeometry(pos, uv, normal) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  else g.computeVertexNormals();
  return g;
}

/** @return {!THREE.Mesh} The textured ground, plus a lawn beyond it. */
function groundMesh(canvas, bounds, [campus, beyond]) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const detail = groundDetailTexture();
  const mesh = new THREE.Mesh(campus.geometry(bounds), withDetail(new THREE.MeshLambertMaterial({map: texture}), detail));
  mesh.renderOrder = GroundLayer.LAWN;
  const lawn = new THREE.Mesh(beyond.geometry(bounds), withDetail(new THREE.MeshLambertMaterial({color: LAWN}), detail));
  lawn.renderOrder = GroundLayer.BEYOND;
  mesh.add(lawn);
  return mesh;
}

/** Draw order of the ground layers, each also pulled toward the camera a little more. */
const GroundLayer = {BEYOND: 1, LAWN: 2, CURB: 3, PATH: 4, ROAD: 5, LINE: 6};
/** How far each layer floats above the terrain, in meters. */
const LIFT = {[GroundLayer.CURB]: 0.04, [GroundLayer.PATH]: 0.06, [GroundLayer.ROAD]: 0.08, [GroundLayer.LINE]: 0.1};
/** How far apart overlapping paths are stacked, so one cleanly covers the other where they meet. */
const PATH_LEVEL_STEP = 0.002;
/** The most path levels that fit between the path and road lifts. */
const PATH_LEVELS = 9;

/**
 * Gives each path a level, different from those of the paths it overlaps.
 * @param {!Array<!Object>} paths
 * @return {!Map<!Object, number>}
 */
function pathLevels(paths) {
  const boxes = paths.map((w) => {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < w.p.length; i += 2) {
      box[0] = Math.min(box[0], w.p[i] - w.w / 2);
      box[1] = Math.min(box[1], w.p[i + 1] - w.w / 2);
      box[2] = Math.max(box[2], w.p[i] + w.w / 2);
      box[3] = Math.max(box[3], w.p[i + 1] + w.w / 2);
    }
    return box;
  });
  const level = new Map();
  paths.forEach((w, i) => {
    const taken = new Set();
    for (let j = 0; j < i; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      if (a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]) continue;
      if (linesTouch(w.p, paths[j].p, (w.w + paths[j].w) / 2)) taken.add(level.get(paths[j]));
    }
    let k = 0;
    while (taken.has(k) && k < PATH_LEVELS - 1) k++;
    level.set(w, k);
  });
  return level;
}

/** @return {boolean} Whether two polylines come within reach of each other. */
function linesTouch(p, q, reach) {
  for (let i = 0; i < p.length; i += 2) {
    if (distanceToLine(q, p[i], p[i + 1], false) < reach) return true;
  }
  for (let i = 0; i < q.length; i += 2) {
    if (distanceToLine(p, q[i], q[i + 1], false) < reach) return true;
  }
  for (let i = 0; i + 3 < p.length; i += 2) {
    for (let j = 0; j + 3 < q.length; j += 2) {
      if (segmentsCross(p.slice(i, i + 4), q.slice(j, j + 4))) return true;
    }
  }
  return false;
}

/** @return {boolean} Whether segments [ax, az, bx, bz] and [cx, cz, dx, dz] cross. */
function segmentsCross([ax, az, bx, bz], [cx, cz, dx, dz]) {
  const side = (px, pz, qx, qz, rx, rz) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
  return side(ax, az, bx, bz, cx, cz) * side(ax, az, bx, bz, dx, dz) < 0 &&
      side(cx, cz, dx, dz, ax, az) * side(cx, cz, dx, dz, bx, bz) < 0;
}

/**
 * Roads and paths as textured ribbons draped on the terrain, with round
 * joins, curbs along the roads, dashed center lines on the wide roads, and
 * stairs. Textures run along each ribbon, so paving lines up with its path.
 * @param {!Array<!Object>} ways
 * @param {!Array<!GroundGrid>} grids
 * @param {!Array<!Tread>} steps Gets every stair tread.
 * @param {function(number, number): boolean} keepClear Where the race track
 *     runs, which stairs give way to.
 * @return {!THREE.Group}
 */
function roadMeshes(ways, grids, steps, keepClear) {
  const groundAt = (x, z) => grids[0].heightAt(x, z);
  const level = pathLevels(ways.filter((w) => PATHS.has(w.t) && w.t !== 'steps'));
  const curb = [];
  const paths = Array.from({length: Math.max(0, ...level.values()) + 1}, () => []);
  const roads = [];
  const lines = [];
  const treads = [];
  const walls = [];
  for (const w of ways) {
    const path = PATHS.has(w.t);
    if (!path) ribbon(curb, w.p, w.w + 1.2, 4, 4);
    if (w.t === 'steps') {
      stairs(treads, walls, steps, w.p, w.w, groundAt, keepClear);
      // Paving under them, for where the stairs give way.
      ribbon(paths[0], w.p, w.w, 1.6, 0);
    }
    else if (path) ribbon(paths[level.get(w)], w.p, w.w, 1.6, 0);
    else ribbon(roads, w.p, w.w, 9, 9);
    if (w.w >= 10) dashes(lines, w.p, 0.28, 3, 3);
  }
  const group = new THREE.Group();
  const layer = (pos, uv, material, order, normal = null) => {
    const mesh = new THREE.Mesh(flatGeometry(pos, uv, normal), material);
    mesh.renderOrder = order;
    group.add(mesh);
  };
  const planar = (pos, uvOf) => {
    const uv = [];
    for (let i = 0; i < pos.length; i += 3) uv.push(...uvOf(pos[i], pos[i + 1], pos[i + 2]));
    return uv;
  };
  // Coplanar layers are told apart by depth offset, nearest-drawn last.
  const flat = (order, options) => new THREE.MeshLambertMaterial({
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 * order, ...options,
  });
  const draped = (tris, material, order) => {
    const {pos, uv, normal} = drape(tris, grids, LIFT[order]);
    layer(pos, uv, material, order, normal);
  };
  draped(curb, flat(GroundLayer.CURB, {color: '#b9b2a6'}), GroundLayer.CURB);
  const paving = {pos: [], uv: [], normal: []};
  paths.forEach((polys, k) => drape(polys, grids, LIFT[GroundLayer.PATH] + k * PATH_LEVEL_STEP, paving));
  layer(paving.pos, paving.uv, flat(GroundLayer.PATH, {map: pavingTexture()}), GroundLayer.PATH, paving.normal);
  draped(roads, flat(GroundLayer.ROAD, {map: asphaltTexture()}), GroundLayer.ROAD);
  draped(lines, flat(GroundLayer.LINE, {color: '#e9c440'}), GroundLayer.LINE);
  const stone = limestoneTexture();
  layer(treads, planar(treads, (x, y, z) => [x / 1.6, -z / 1.6]), flat(GroundLayer.PATH, {map: stone}), GroundLayer.PATH);
  layer(walls, planar(walls, (x, y, z) => [(x + z) / 1.6, y / 0.6]), flat(GroundLayer.PATH, {map: stone, color: '#cfc6b4',
    side: THREE.DoubleSide}), GroundLayer.PATH);
  return group;
}

/**
 * Appends a polyline of the given width as flat polygons, with round joins
 * at its mapped vertices, and texture coordinates that run along it.
 * @param {!Array<!Array<!Array<number>>>} out Polygons of corners [x, z, u, v].
 * @param {!Array<number>} mapped The polyline as mapped.
 * @param {number} width
 * @param {number} along Meters per texture tile along the line.
 * @param {number} across Meters per tile across it, or 0 to fit one tile to the width.
 */
function ribbon(out, mapped, width, along, across) {
  const h = width / 2;
  // Distance along the line at each mapped vertex, and the line's direction there.
  const dist = [0];
  const dirs = [];
  for (let i = 0; i + 3 < mapped.length; i += 2) {
    const dx = mapped[i + 2] - mapped[i];
    const dz = mapped[i + 3] - mapped[i + 1];
    const len = Math.hypot(dx, dz) || 1;
    dist.push(dist[dist.length - 1] + len);
    dirs.push([dx / len, dz / len]);
  }
  dirs.push(dirs[dirs.length - 1] || [1, 0]);
  // Across is measured from the left edge, which takes v = 0.
  const vOf = (side) => (across ? (h - side) / across : (h - side) / width);
  for (let i = 0; i + 3 < mapped.length; i += 2) {
    const [ux, uz] = dirs[i / 2];
    const nx = -uz;
    const nz = ux;
    const [x0, z0, x1, z1] = mapped.slice(i, i + 4);
    const [s0, s1] = [dist[i / 2], dist[i / 2 + 1]];
    out.push([[x0 + nx * h, z0 + nz * h, s0, h], [x1 + nx * h, z1 + nz * h, s1, h],
      [x1 - nx * h, z1 - nz * h, s1, -h], [x0 - nx * h, z0 - nz * h, s0, -h]]
        .map(([x, z, s, side]) => [x, z, s / along, vOf(side)]));
  }
  // Round joins at the mapped vertices, textured to continue the ribbon.
  for (let i = 0; i < mapped.length; i += 2) {
    const [cx, cz] = [mapped[i], mapped[i + 1]];
    const [ux, uz] = dirs[i / 2];
    const sides = width > 6 ? 14 : 8;
    const at = (a) => {
      const ox = Math.cos(a) * h;
      const oz = Math.sin(a) * h;
      return [cx + ox, cz + oz, (dist[i / 2] + ox * ux + oz * uz) / along, vOf(ox * -uz + oz * ux)];
    };
    const join = [];
    for (let k = sides; k > 0; k--) join.push(at(k / sides * Math.PI * 2));
    out.push(join);
  }
}

/** How much each stair step rises, and how deep its treads are, in meters. */
const RISE = 0.15;
const RUN = 0.4;
/** How far stair treads keep above the ground, clear of the paths meeting them. */
const STAIR_CLEARANCE = 0.09;

/**
 * Appends a flight of stone stairs along a polyline: even steps wherever the
 * ground climbs, with landings between them, every tread clear of the ground
 * under it, and stone sides down to the ground.
 * @param {!Array<number>} treads
 * @param {!Array<number>} walls Risers and sides.
 * @param {!Array<!Tread>} tops Gets each tread's outline and height.
 * @param {!Array<number>} p The polyline.
 * @param {number} width
 * @param {function(number, number): number} groundAt
 * @param {function(number, number): boolean} keepClear Where no steps may stand.
 */
function stairs(treads, walls, tops, p, width, groundAt, keepClear) {
  const h = width / 2;
  const pieces = [];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = p.slice(i, i + 4);
    const len = Math.hypot(bx - ax, bz - az);
    if (!len) continue;
    const nx = -(bz - az) / len * h;
    const nz = (bx - ax) / len * h;
    const count = Math.max(1, Math.round(len / RUN));
    for (let k = 0; k < count; k++) {
      const [x0, z0] = [ax + (bx - ax) * k / count, az + (bz - az) * k / count];
      const [x1, z1] = [ax + (bx - ax) * (k + 1) / count, az + (bz - az) * (k + 1) / count];
      // Left start, left end, right end, right start.
      const corners = [[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]];
      let top = -Infinity;
      for (const [x, z] of [...corners, [x0, z0], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]]) {
        top = Math.max(top, groundAt(x, z));
      }
      pieces.push({corners, top, y: 0});
    }
  }
  if (!pieces.length) return;
  // Climb from the lower end, changing level only by whole steps.
  const climb = pieces[0].top <= pieces[pieces.length - 1].top ? pieces : pieces.slice().reverse();
  let y = climb[0].top + STAIR_CLEARANCE;
  for (const piece of climb) {
    const need = piece.top + STAIR_CLEARANCE;
    if (need > y) y += Math.ceil((need - y) / RISE - 1e-6) * RISE;
    else y -= Math.floor((y - need) / RISE) * RISE;
    piece.y = y;
  }
  const wall = ([ax, az], [bx, bz], aLow, bLow, aTop, bTop) => {
    walls.push(ax, aLow, az, bx, bLow, bz, bx, bTop, bz, ax, aLow, az, bx, bTop, bz, ax, aTop, az);
  };
  const below = ([x, z]) => groundAt(x, z) - 0.1;
  pieces.forEach(({corners: [a, b, c, d], y}, k) => {
    if ([a, b, c, d].some(([x, z]) => keepClear(x, z))) return;
    treads.push(a[0], y, a[1], b[0], y, b[1], c[0], y, c[1], a[0], y, a[1], c[0], y, c[1], d[0], y, d[1]);
    tops.push({corners: [a, b, c, d], y});
    wall(a, b, below(a), below(b), y, y);
    wall(d, c, below(d), below(c), y, y);
    const before = k ? pieces[k - 1].y : -Infinity;
    if (before !== y) wall(d, a, Math.max(before, below(d)), Math.max(before, below(a)), y, y);
    if (k === pieces.length - 1) wall(c, b, below(c), below(b), y, y);
  });
}

/** Appends dashes along a polyline: on for one length, off for another. */
function dashes(out, p, width, on, off) {
  let phase = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
    const len = Math.hypot(bx - ax, bz - az);
    if (!len) continue;
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    const nx = -uz * width / 2;
    const nz = ux * width / 2;
    let s = 0;
    while (s < len) {
      const cycle = phase % (on + off);
      const remaining = cycle < on ? on - cycle : on + off - cycle;
      const step = Math.min(remaining, len - s);
      if (cycle < on) {
        const x0 = ax + ux * s;
        const z0 = az + uz * s;
        const x1 = ax + ux * (s + step);
        const z1 = az + uz * (s + step);
        out.push([[x0 + nx, z0 + nz, 0, 0], [x1 + nx, z1 + nz, 0, 0], [x1 - nx, z1 - nz, 0, 0], [x0 - nx, z0 - nz, 0, 0]]);
      }
      s += step;
      phase += step;
    }
  }
}

/**
 * Multiplies a fine tiling grain into a material, at two scales so the
 * repeat doesn't show, in world space so it lines up across meshes.
 * @param {!THREE.Material} material
 * @param {!THREE.Texture} detail Mid-gray on average.
 * @return {!THREE.Material}
 */
function withDetail(material, detail) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap = {value: detail};
    shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWorldXZ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldXZ = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D detailMap;\nvarying vec2 vWorldXZ;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          // Grass gets full blades and mowing stripes; other ground just a little grain.
          float green = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 8.0, 0.0, 1.0);
          float blades = texture2D(detailMap, vWorldXZ / 3.0).r * 2.0;
          float stripe = mix(0.94, 1.05, step(0.5, fract((vWorldXZ.x * 0.94 + vWorldXZ.y * 0.34) / 12.0)));
          diffuseColor.rgb *= mix(mix(1.0, blades, 0.35), blades * stripe, green);`);
  };
  return material;
}

/**
 * The sky dome and the sun. Keep it centered on the camera. Its setSunset,
 * from 0 to 1, fades the day sky into a sunset and moves the sun to
 * SUNSET_DIRECTION.
 * @param {!THREE.Vector3} sunDirection
 * @return {!THREE.Group}
 */
export function buildSky(sunDirection) {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1300, 48, 24),
      new THREE.MeshBasicMaterial({map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false}));
  dome.renderOrder = -3;
  group.add(dome);
  const dusk = new THREE.Mesh(dome.geometry, new THREE.MeshBasicMaterial({map: sunsetTexture(), side: THREE.BackSide,
    fog: false, depthWrite: false, transparent: true, opacity: 0}));
  dusk.renderOrder = -2;
  dusk.visible = false;
  group.add(dusk);
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: '#fff4dc', blending: THREE.AdditiveBlending, fog: false, depthWrite: false,
  }));
  sun.renderOrder = -1;
  group.add(sun);
  // The setting sun's own disc, low and huge.
  const disc = new THREE.Mesh(new THREE.CircleGeometry(95, 40), new THREE.MeshBasicMaterial({color: '#fff0b8', fog: false,
    depthWrite: false, transparent: true, opacity: 0}));
  disc.position.copy(SUNSET_DIRECTION).normalize().multiplyScalar(1190);
  disc.lookAt(0, 0, 0);
  disc.renderOrder = -1;
  group.add(disc);
  const [day, evening] = [new THREE.Color('#fff4dc'), new THREE.Color('#ff9a4a')];
  group.setSunset = (u) => {
    dusk.visible = u > 0;
    dusk.material.opacity = u;
    disc.material.opacity = u;
    disc.visible = u > 0;
    sun.position.copy(sunDirection).normalize().lerp(SUNSET_DIRECTION, u).normalize().multiplyScalar(1200);
    sun.scale.setScalar(420 + 700 * u);
    sun.material.color.lerpColors(day, evening, u);
  };
  group.setSunset(0);
  return group;
}

/**
 * Trees as two instanced meshes, trunks and leafy canopies of a few lumps
 * each; every tree is also a round obstacle, tagged with its index so it
 * can be knocked down.
 * @return {{trunk: !THREE.InstancedMesh, canopy: !THREE.InstancedMesh}}
 */
function treeMeshes(trees, segments, heightAt, rng) {
  const count = trees.length / 2;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.32, 3.4, 7).translate(0, 1.7, 0),
      new THREE.MeshLambertMaterial({color: '#6a4c36'}), count);
  const canopy = new THREE.InstancedMesh(canopyGeometry(),
      new THREE.MeshLambertMaterial({map: leafTexture()}), count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = trees[i * 2];
    const z = trees[i * 2 + 1];
    const s = 0.8 + rng() * 0.6;
    q.setFromAxisAngle(up, rng() * Math.PI * 2);
    const y = heightAt(x, z) - 0.2;
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
    trunk.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, y + 3.4 * s, z), q, new THREE.Vector3(s, s * (0.9 + rng() * 0.4), s));
    canopy.setMatrixAt(i, m);
    c.setHSL(0.22 + rng() * 0.08, 0.5 + rng() * 0.2, 0.42 + rng() * 0.12);
    canopy.setColorAt(i, c);
    segments.addPoint(x, z, 0.45 * s, {tree: i, down: false}, y + 6.5 * s);
  }
  return {trunk, canopy};
}

/** Seconds a knocked tree flies before it's gone, and until it grows back. */
const FLIGHT = 2.5;
const REGROW = 25;

/**
 * Trees knocked flying: each is hidden where it stood, and a copy tumbles
 * away off screen until it's gone; later the tree is back.
 */
class Knocked {
  /**
   * @param {{trunk: !THREE.InstancedMesh, canopy: !THREE.InstancedMesh}} trees
   * @param {!THREE.Group} group Where the flying copies go.
   */
  constructor(trees, group) {
    this.trees = trees;
    this.group = group;
    /** @type {!Array<!Object>} */
    this.flying = [];
    /** @type {!Array<!Object>} */
    this.down = [];
    this.last = null;
  }

  /**
   * Knocks one tree flying along a velocity.
   * @param {{tree: number, down: boolean}} tag The tree's obstacle tag.
   */
  knock(tag, vx, vz) {
    const {trunk, canopy} = this.trees;
    const i = tag.tree;
    const [mt, mc] = [new THREE.Matrix4(), new THREE.Matrix4()];
    trunk.getMatrixAt(i, mt);
    canopy.getMatrixAt(i, mc);
    tag.down = true;
    this.down.push({tag, mt, mc, back: (this.last ?? 0) + REGROW});
    const gone = new THREE.Matrix4().makeScale(0, 0, 0);
    trunk.setMatrixAt(i, gone);
    canopy.setMatrixAt(i, gone);
    trunk.instanceMatrix.needsUpdate = true;
    canopy.instanceMatrix.needsUpdate = true;

    // The copy pivots about the trunk's foot, so it tumbles like a felled tree.
    const copy = new THREE.Group();
    const base = new THREE.Vector3().setFromMatrixPosition(mt);
    copy.position.copy(base);
    const color = new THREE.Color();
    canopy.getColorAt(i, color);
    for (const [mesh, m, material] of [[trunk, mt, trunk.material],
      [canopy, mc, canopy.material.clone()]]) {
      const part = new THREE.Mesh(mesh.geometry, material);
      part.applyMatrix4(new THREE.Matrix4().makeTranslation(-base.x, -base.y, -base.z).multiply(m));
      if (mesh === canopy) part.material.color = color;
      copy.add(part);
    }
    this.group.add(copy);
    const speed = Math.hypot(vx, vz) || 1;
    const side = (Math.random() - 0.5) * 10;
    this.flying.push({copy, t: 0,
      v: new THREE.Vector3(vx * 0.9 - vz / speed * side, 11 + Math.random() * 6, vz * 0.9 + vx / speed * side),
      spin: new THREE.Vector3(Math.random() * 8 - 4, Math.random() * 6 - 3, Math.random() * 8 - 4)});
  }

  /** Flies knocked trees off, and grows back the ones whose time is up. */
  update(time) {
    const dt = this.last == null ? 0 : Math.min(0.1, time - this.last);
    this.last = time;
    for (const f of this.flying) {
      f.t += dt;
      f.v.y -= 22 * dt;
      f.copy.position.addScaledVector(f.v, dt);
      f.copy.rotation.x += f.spin.x * dt;
      f.copy.rotation.y += f.spin.y * dt;
      f.copy.rotation.z += f.spin.z * dt;
      if (f.t > FLIGHT) {
        this.group.remove(f.copy);
        for (const part of f.copy.children) if (part.material !== this.trees.trunk.material) part.material.dispose();
      }
    }
    this.flying = this.flying.filter((f) => f.t <= FLIGHT);
    const {trunk, canopy} = this.trees;
    for (const d of this.down) {
      if (time < d.back) continue;
      trunk.setMatrixAt(d.tag.tree, d.mt);
      canopy.setMatrixAt(d.tag.tree, d.mc);
      trunk.instanceMatrix.needsUpdate = true;
      canopy.instanceMatrix.needsUpdate = true;
      d.tag.down = false;
    }
    this.down = this.down.filter((d) => d.tag.down);
  }
}

/**
 * A canopy of overlapping leafy lumps, with normals pointing out from the
 * canopy's middle so the lumps shade as one soft mass.
 * @return {!THREE.BufferGeometry}
 */
function canopyGeometry() {
  const lumps = [[0, 1.2, 0, 2.0], [1.3, 0.7, 0.4, 1.4], [-1.1, 0.8, -0.6, 1.5], [0.2, 0.6, 1.3, 1.3],
    [-0.4, 0.5, -1.4, 1.2], [0.1, 2.4, 0.2, 1.3]];
  const pos = [];
  const uv = [];
  for (const [x, y, z, r] of lumps) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.attributes.position;
    const t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      uv.push(t.getX(i) * 2, t.getY(i) * 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const normals = [];
  for (let i = 0; i < pos.length; i += 3) {
    const v = new THREE.Vector3(pos[i], pos[i + 1] - 1.2, pos[i + 2]).normalize();
    normals.push(v.x, v.y, v.z);
  }
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

/** @return {!THREE.InstancedMesh} A hedge around the edge of the map, following the ground. */
function boundaryHedge([minX, minZ, maxX, maxZ], heightAt) {
  const LENGTH = 4;
  const spots = [];
  for (let x = minX; x < maxX; x += LENGTH) spots.push([x + LENGTH / 2, minZ, 0], [x + LENGTH / 2, maxZ, 0]);
  for (let z = minZ; z < maxZ; z += LENGTH) spots.push([minX, z + LENGTH / 2, Math.PI / 2], [maxX, z + LENGTH / 2, Math.PI / 2]);
  const hedge = new THREE.InstancedMesh(new THREE.BoxGeometry(LENGTH + 0.3, 2.2, 1.6),
      new THREE.MeshLambertMaterial({map: leafTexture(), color: '#6f9c4f'}), spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([x, z, angle], i) => {
    m.makeRotationY(angle).setPosition(x, heightAt(x, z) + 0.6, z);
    hedge.setMatrixAt(i, m);
  });
  return hedge;
}

/**
 * A grid of wall segments and round obstacles for collision.
 */
class SegmentGrid {
  /**
   * @param {number} minX
   * @param {number} minZ
   * @param {number} width
   * @param {number} depth
   * @param {function(number, number): number} groundAt
   */
  constructor(minX, minZ, width, depth, groundAt) {
    this.groundAt = groundAt;
    this.minX = minX;
    this.minZ = minZ;
    this.cols = Math.ceil(width / CELL) + 1;
    this.rows = Math.ceil(depth / CELL) + 1;
    /** @type {!Array<?Array<!Array<number>>>} */
    this.cells = new Array(this.cols * this.rows).fill(null);
  }

  /**
   * Adds a wall from (ax, az) to (bx, bz). A body over its top or under its
   * foot, by default just below the ground, passes it by.
   */
  add(ax, az, bx, bz, top = Infinity, foot = Math.min(this.groundAt(ax, az), this.groundAt(bx, bz)) - UNDER) {
    this.insert([ax, az, bx, bz, 0, null, foot, top], Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz));
  }

  /**
   * Adds a round obstacle.
   * @param {?Object=} tag What it is, for things that can be knocked down;
   *     its down flag takes it out of the way.
   */
  addPoint(x, z, r, tag = null, top = Infinity, foot = this.groundAt(x, z) - UNDER) {
    this.insert([x, z, x, z, r, tag, foot, top], x - r, z - r, x + r, z + r);
  }

  /** @return {!Array<!Array>} The walls and obstacles in the cell holding (x, z). */
  near(x, z) {
    const c = Math.floor((x - this.minX) / CELL);
    const r = Math.floor((z - this.minZ) / CELL);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return [];
    return this.cells[r * this.cols + c] || [];
  }

  insert(item, x0, z0, x1, z1) {
    // Padded so a body near a cell's edge still meets walls just across it.
    const pad = 3;
    x0 -= pad;
    z0 -= pad;
    x1 += pad;
    z1 += pad;
    const c0 = Math.max(0, Math.floor((x0 - this.minX) / CELL));
    const c1 = Math.min(this.cols - 1, Math.floor((x1 - this.minX) / CELL));
    const r0 = Math.max(0, Math.floor((z0 - this.minZ) / CELL));
    const r1 = Math.min(this.rows - 1, Math.floor((z1 - this.minZ) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * this.cols + c;
        (this.cells[i] ||= []).push(item);
      }
    }
  }

  /**
   * Pushes a body {x, z}, at height y if it has one, out of any wall or obstacle it overlaps.
   * @return {?{nx: number, nz: number}} The push direction of the deepest
   *     contact, or null if nothing was touched.
   */
  collide(body, radius, [minX, minZ, maxX, maxZ]) {
    let hit = null;
    const edge = 2;
    if (body.x < minX + edge) [body.x, hit] = [minX + edge, {nx: 1, nz: 0}];
    if (body.x > maxX - edge) [body.x, hit] = [maxX - edge, {nx: -1, nz: 0}];
    if (body.z < minZ + edge) [body.z, hit] = [minZ + edge, {nx: 0, nz: 1}];
    if (body.z > maxZ - edge) [body.z, hit] = [maxZ - edge, {nx: 0, nz: -1}];
    const c = Math.floor((body.x - this.minX) / CELL);
    const r = Math.floor((body.z - this.minZ) / CELL);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return hit;
    const items = this.cells[r * this.cols + c];
    if (!items) return hit;
    let deepest = 0;
    for (const [ax, az, bx, bz, pr, tag, foot, top] of items) {
      if (tag?.down || body.y < foot || body.y > top) continue;
      const dx = bx - ax;
      const dz = bz - az;
      const lenSq = dx * dx + dz * dz;
      const t = lenSq ? Math.max(0, Math.min(1, ((body.x - ax) * dx + (body.z - az) * dz) / lenSq)) : 0;
      const ox = body.x - (ax + dx * t);
      const oz = body.z - (az + dz * t);
      const d = Math.hypot(ox, oz);
      const reach = radius + pr;
      if (d >= reach || d === 0) continue;
      const nx = ox / d;
      const nz = oz / d;
      body.x += nx * (reach - d);
      body.z += nz * (reach - d);
      if (reach - d > deepest) {
        deepest = reach - d;
        hit = {nx, nz};
      }
    }
    return hit;
  }
}

/**
 * Lengthens a polyline at both ends, since mapped passages often stop short
 * of the walls they run through.
 * @return {!Array<number>}
 */
function extend(p, by) {
  const out = p.slice();
  const n = p.length;
  const stretch = (ix, iz, jx, jz) => {
    const len = Math.hypot(p[ix] - p[jx], p[iz] - p[jz]) || 1;
    return [p[ix] + (p[ix] - p[jx]) / len * by, p[iz] + (p[iz] - p[jz]) / len * by];
  };
  [out[0], out[1]] = stretch(0, 1, 2, 3);
  [out[n - 2], out[n - 1]] = stretch(n - 2, n - 1, n - 4, n - 3);
  return out;
}

/** How far short of another way a path may stop and still be joined to it, in meters. */
const LINK_GAP = 6;

/**
 * Short paths across the grass where a path on campus stops just short of
 * another way, so walks meet the paths and roads they lead to.
 * @param {!Array<!Object>} ways
 * @param {!Array<number>} bounds
 * @return {!Array<!Object>}
 */
function pathLinks(ways, [minX, minZ, maxX, maxZ]) {
  const boxes = ways.map((w) => {
    const xs = w.p.filter((v, i) => i % 2 === 0);
    const zs = w.p.filter((v, i) => i % 2 === 1);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  });
  const links = [];
  ways.forEach((w, i) => {
    if (!PATHS.has(w.t)) return;
    for (const e of [0, w.p.length - 2]) {
      const [x, z] = [w.p[e], w.p[e + 1]];
      if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
      let best = null;
      ways.forEach((o, j) => {
        const box = boxes[j];
        const reach = w.w / 2 + o.w / 2 + LINK_GAP;
        if (j === i || x < box[0] - reach || x > box[2] + reach || z < box[1] - reach || z > box[3] + reach) return;
        const near = nearestOnLine(o.p, x, z);
        const gap = near.d - o.w / 2 - w.w / 2;
        if (!best || gap < best.gap) best = {gap, x: near.x, z: near.z};
      });
      if (best && best.gap > 0 && best.gap < LINK_GAP) {
        links.push({t: 'footway', w: Math.min(w.w, 3), p: [x, z, best.x, best.z]});
      }
    }
  });
  return links;
}

/** @return {{d: number, x: number, z: number}} The point on a polyline nearest (x, z), and how far. */
function nearestOnLine(p, x, z) {
  let best = {d: Infinity, x, z};
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = p.slice(i, i + 4);
    const lenSq = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / lenSq));
    const [nx, nz] = [ax + (bx - ax) * t, az + (bz - az) * t];
    const d = Math.hypot(x - nx, z - nz);
    if (d < best.d) best = {d, x: nx, z: nz};
  }
  return best;
}

/** @return {{x: number, z: number}} */
function centroid(p) {
  let x = 0;
  let z = 0;
  for (let i = 0; i < p.length; i += 2) {
    x += p[i];
    z += p[i + 1];
  }
  return {x: x / (p.length / 2), z: z / (p.length / 2)};
}

/** @return {number} Distance from a point to a polyline or closed ring. */
function distanceToLine(p, x, z, closed) {
  let best = Infinity;
  const n = p.length / 2;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const ax = p[i * 2];
    const az = p[i * 2 + 1];
    const bx = p[((i + 1) % n) * 2];
    const bz = p[((i + 1) % n) * 2 + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** @return {number} Distance to a building, or 0 if inside it. */
function distanceToRing(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > z) !== (p[j + 1] > z) &&
        x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) {
      inside = !inside;
    }
  }
  return inside ? 0 : distanceToLine(p, x, z, true);
}

function fillRing(g, p) {
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath();
  g.fill();
}

function strokeLine(g, p) {
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
}
