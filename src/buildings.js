/**
 * @fileoverview Turns building footprints into textured meshes: Collegiate
 * Gothic granite with limestone trim and battlements on campus, brick houses
 * with gabled roofs around it, and arches wherever a mapped passage runs
 * through a wall. Walls are also registered for collision.
 */

import * as THREE from 'three';
import {
  brickWindowTexture, flatRoofTexture, graniteWindowTexture, limestoneTexture, roofTexture,
} from './textures.js';

/** Half the width of an arch cut where a path passes through a building. */
const ARCH_HALF = 4;
const ARCH_HEIGHT = 5.5;
/** Wall texture tiles: one window bay wide, one story tall. */
const BAY = 4;
const STORY = 3.6;
const MERLON_SPACING = 1.9;

const CAMPUS_KINDS = new Set(['university', 'dormitory', 'school', 'church', 'yes', 'apartments', 'grandstand', 'parking']);
const HOUSE_KINDS = new Set(['detached', 'house', 'residential', 'semidetached_house']);

/** Brookings Hall's central tower, which rises over its arch. */
const BROOKINGS_TOWER = {x: 320.5, z: -223.2, hx: 9.5, hz: 8.5, top: 27};

/** Triangles waiting to become one mesh. */
class Bin {
  constructor() {
    this.pos = [];
    this.uv = [];
    this.col = [];
  }

  /** Adds a vertex. */
  vertex(x, y, z, u, v, c) {
    this.pos.push(x, y, z);
    this.uv.push(u, v);
    this.col.push(c.r, c.g, c.b);
  }

  /** Adds a quad from four corners, each [x, y, z, u, v], in order. */
  quad(a, b, c, d, color) {
    for (const p of [a, b, c, a, c, d]) this.vertex(p[0], p[1], p[2], p[3], p[4], color);
  }

  /**
   * @param {!THREE.Material} material
   * @return {?THREE.Mesh}
   */
  mesh(material) {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, material);
  }
}

/**
 * Builds every building.
 * @param {!Array<!Object>} buildings Footprints from campus.json.
 * @param {!Array<{p: !Array<number>}>} passages Lines that cut arches.
 * @param {{add: function(number, number, number, number)}} walls Collision.
 * @param {function(number, number): number} heightAt Ground height.
 * @param {function(): number} rng
 * @return {!THREE.Group}
 */
export function buildBuildings(buildings, passages, walls, heightAt, rng) {
  const bins = {
    granite: new Bin(), brickRed: new Bin(), brickTan: new Bin(), brickWhite: new Bin(),
    trim: new Bin(), flat: new Bin(), slate: new Bin(), shingle: new Bin(),
  };
  const merlons = [];
  const white = new THREE.Color(1, 1, 1);

  for (const b of buildings) {
    const ring = ccw(b.p);
    const tiny = b.h < 5;
    const campus = !tiny && (CAMPUS_KINDS.has(b.k) || Boolean(b.n));
    const worship = b.n && /Chapel|Church/.test(b.n);
    const house = HOUSE_KINDS.has(b.k);
    const obb = (house || worship) ? orientedBox(ring) : null;
    const gabled = obb && obb.fill > 0.82;

    const tint = new THREE.Color().setHSL(0.04 + rng() * 0.03, 0.15, 0.9 + rng() * 0.1);
    let wallBin;
    if (tiny) wallBin = bins.trim;
    else if (campus || worship) wallBin = bins.granite;
    else wallBin = [bins.brickRed, bins.brickTan, bins.brickWhite][Math.floor(rng() * 3)];
    const banded = campus && !gabled;
    const rise = gabled ? Math.min(obb.halfWidth * 0.75, worship ? 9 : 4) : 0;
    // On a slope the foundation sinks below the low side and the roof is
    // measured from the average ground, as a real building's would be.
    const grounds = [];
    for (let i = 0; i < ring.length; i += 2) grounds.push(heightAt(ring[i], ring[i + 1]));
    const base = Math.min(...grounds) - 0.5;
    const average = grounds.reduce((a, g) => a + g, 0) / grounds.length;
    const top = Math.max(average + b.h, Math.max(...grounds) + 3);
    const eave = gabled ? Math.max(base + 3.5, top - rise * 0.6) : top;
    const bandStart = banded ? Math.max(eave - 1.4, base + 2.6) : eave;

    walk(ring, passages, (ax, az, bx, bz, s0, s1, arched, u) => {
      const bottom = arched ? heightAt((ax + bx) / 2, (az + bz) / 2) + ARCH_HEIGHT : base;
      const wall = (bin, y0, y1, color) => {
        if (y1 <= y0) return;
        const u0 = (u + s0) / BAY;
        const u1 = (u + s1) / BAY;
        const v0 = (y0 - base) / STORY;
        const v1 = (y1 - base) / STORY;
        bin.quad([ax, y0, az, u0, v0], [bx, y0, bz, u1, v0], [bx, y1, bz, u1, v1], [ax, y1, az, u0, v1], color);
      };
      wall(wallBin, bottom, bandStart, tiny ? new THREE.Color('#b9b4aa') : tint);
      if (banded) wall(bins.trim, Math.max(bandStart, bottom), eave, white);
      if (!arched) walls.add(ax, az, bx, bz);
    });

    if (gabled) {
      gableRoof(obb, eave, rise, base, worship ? bins.slate : bins.shingle, wallBin, tint);
    } else {
      flatRoof(ring, eave, bins.flat);
      if (banded && eave - base >= 9) battlements(ring, eave, merlons);
    }
    if (b.n === 'Brookings Hall') tower(BROOKINGS_TOWER, eave, base, bins, merlons);
  }

  const lambert = (map, extra = {}) => new THREE.MeshLambertMaterial({map, vertexColors: true, side: THREE.DoubleSide, ...extra});
  const limestone = limestoneTexture();
  const group = new THREE.Group();
  const materials = {
    granite: lambert(graniteWindowTexture()),
    brickRed: lambert(brickWindowTexture('#9c4a36')),
    brickTan: lambert(brickWindowTexture('#c2a27a')),
    brickWhite: lambert(brickWindowTexture('#e6e1d6')),
    trim: lambert(limestone),
    flat: lambert(flatRoofTexture()),
    slate: lambert(roofTexture('#56606a')),
    shingle: lambert(roofTexture('#5a4a42')),
  };
  for (const [name, bin] of Object.entries(bins)) {
    const mesh = bin.mesh(materials[name]);
    if (mesh) group.add(mesh);
  }
  if (merlons.length) group.add(merlonMesh(merlons, limestone));
  group.add(turrets(BROOKINGS_TOWER, heightAt, materials.granite, limestone));
  return group;
}

/**
 * Calls back for each stretch of wall around a ring, leaving arches where a
 * passage crosses an edge.
 * @param {!Array<number>} ring
 * @param {!Array<{p: !Array<number>}>} passages
 * @param {function(number, number, number, number, number, number, boolean, number)} fn
 *     Receives the stretch's ends, its start and end along the edge, whether
 *     it spans an arch, and the distance around the ring to the edge's start,
 *     for texture continuity.
 */
function walk(ring, passages, fn) {
  const n = ring.length / 2;
  const starts = [];
  let perimeter = 0;
  for (let i = 0; i < n; i++) {
    starts.push(perimeter);
    perimeter += Math.hypot(ring[((i + 1) % n) * 2] - ring[i * 2], ring[((i + 1) % n) * 2 + 1] - ring[i * 2 + 1]);
  }
  // Arches as intervals of distance around the outline, so one can span a
  // corner: mapped passages often end exactly on one.
  const arches = [];
  for (let i = 0; i < n; i++) {
    const [ax, az] = [ring[i * 2], ring[i * 2 + 1]];
    const [bx, bz] = [ring[((i + 1) % n) * 2], ring[((i + 1) % n) * 2 + 1]];
    const len = Math.hypot(bx - ax, bz - az);
    for (const p of passages) {
      for (const t of crossings(p.p, ax, az, bx, bz)) {
        const at = starts[i] + t * len;
        if (!arches.some((a) => Math.abs(a - at) < 1)) arches.push(at);
      }
    }
  }
  const inArch = (d) => arches.some((a) => {
    const gap = Math.abs(d - a);
    return Math.min(gap, perimeter - gap) < ARCH_HALF;
  });

  for (let i = 0; i < n; i++) {
    const ax = ring[i * 2];
    const az = ring[i * 2 + 1];
    const bx = ring[((i + 1) % n) * 2];
    const bz = ring[((i + 1) % n) * 2 + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (!len) continue;
    // Split the edge wherever it enters or leaves an arch.
    const cuts = [0, len];
    for (const a of arches) {
      for (const edge of [a - ARCH_HALF, a + ARCH_HALF]) {
        for (const wrapped of [edge, edge - perimeter, edge + perimeter]) {
          const local = wrapped - starts[i];
          if (local > 0 && local < len) cuts.push(local);
        }
      }
    }
    cuts.sort((p, q) => p - q);
    for (let k = 0; k + 1 < cuts.length; k++) {
      const [s0, s1] = [cuts[k], cuts[k + 1]];
      if (s1 - s0 < 1e-3) continue;
      fn(ax + (bx - ax) * s0 / len, az + (bz - az) * s0 / len, ax + (bx - ax) * s1 / len,
          az + (bz - az) * s1 / len, s0, s1, inArch(starts[i] + (s0 + s1) / 2), starts[i]);
    }
  }
}

/** Adds a flat roof over a ring. */
function flatRoof(ring, y, bin) {
  const n = ring.length / 2;
  const contour = [];
  for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(ring[i * 2], ring[i * 2 + 1]));
  const white = new THREE.Color(1, 1, 1);
  for (const tri of THREE.ShapeUtils.triangulateShape(contour, [])) {
    for (const k of tri) bin.vertex(contour[k].x, y, contour[k].y, contour[k].x / 6, contour[k].y / 6, white);
  }
}

/** Queues a battlement block every couple of meters along each roof edge. */
function battlements(ring, y, out) {
  const n = ring.length / 2;
  for (let i = 0; i < n; i++) {
    const ax = ring[i * 2];
    const az = ring[i * 2 + 1];
    const bx = ring[((i + 1) % n) * 2];
    const bz = ring[((i + 1) % n) * 2 + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const count = Math.floor(len / MERLON_SPACING);
    const angle = -Math.atan2(bz - az, bx - ax);
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      out.push([ax + (bx - ax) * t, y, az + (bz - az) * t, angle]);
    }
  }
}

/** @return {!THREE.InstancedMesh} Every battlement block. */
function merlonMesh(list, texture) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.55),
      new THREE.MeshLambertMaterial({map: texture}), list.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const s = new THREE.Vector3(1, 1, 1);
  list.forEach(([x, y, z, angle], i) => {
    q.setFromAxisAngle(up, angle);
    m.compose(new THREE.Vector3(x, y + 0.5, z), q, s);
    mesh.setMatrixAt(i, m);
  });
  return mesh;
}

/**
 * Adds a gabled roof over a footprint's oriented box: two slopes meeting at
 * a ridge along the long side, with wall-textured triangles closing the ends.
 */
function gableRoof(obb, eave, rise, base, roofBin, wallBin, tint) {
  const {cx, cz, ux, uz, halfLength, halfWidth} = obb;
  const vx = -uz;
  const vz = ux;
  const over = 0.45;
  const at = (u, v, y) => [cx + ux * u + vx * v, y, cz + uz * u + vz * v];
  const L = halfLength + over;
  const W = halfWidth + over;
  const drop = over * rise / halfWidth;
  const slope = Math.hypot(W, rise + drop);
  const white = new THREE.Color(1, 1, 1);
  for (const side of [-1, 1]) {
    const e0 = at(-L, side * W, eave - drop);
    const e1 = at(L, side * W, eave - drop);
    const r1 = at(L, 0, eave + rise);
    const r0 = at(-L, 0, eave + rise);
    roofBin.quad([...e0, 0, 0], [...e1, 2 * L / 2.5, 0], [...r1, 2 * L / 2.5, slope / 2.5],
        [...r0, 0, slope / 2.5], white);
  }
  for (const end of [-halfLength, halfLength]) {
    const a = at(end, -halfWidth, eave);
    const b = at(end, halfWidth, eave);
    const top = at(end, 0, eave + rise);
    wallBin.vertex(...a, 0, (eave - base) / STORY, tint);
    wallBin.vertex(...b, 2 * halfWidth / BAY, (eave - base) / STORY, tint);
    wallBin.vertex(...top, halfWidth / BAY, (eave + rise - base) / STORY, tint);
  }
}

/**
 * Adds Brookings Hall's tower above its roof.
 * @param {!Object} t The tower's footprint and height above the hall's base.
 * @param {number} roof Where the tower starts: the hall's roof.
 * @param {number} base The hall's base, which window rows count up from.
 */
function tower(t, roof, base, bins, merlons) {
  const corners = [[t.x - t.hx, t.z - t.hz], [t.x + t.hx, t.z - t.hz], [t.x + t.hx, t.z + t.hz], [t.x - t.hx, t.z + t.hz]];
  const ring = corners.flat();
  const white = new THREE.Color(1, 1, 1);
  const top = base + t.top;
  const band = top - 1.4;
  const v = (y) => (y - base) / STORY;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i];
    const [bx, bz] = corners[(i + 1) % 4];
    const len = Math.hypot(bx - ax, bz - az);
    bins.granite.quad([ax, roof, az, 0, v(roof)], [bx, roof, bz, len / BAY, v(roof)],
        [bx, band, bz, len / BAY, v(band)], [ax, band, az, 0, v(band)], white);
    bins.trim.quad([ax, band, az, 0, v(band)], [bx, band, bz, len / BAY, v(band)],
        [bx, top, bz, len / BAY, v(top)], [ax, top, az, 0, v(top)], white);
  }
  flatRoof(ring, top, bins.flat);
  battlements(ring, top, merlons);
}

/** @return {!THREE.Group} Octagonal turrets at the tower's corners. */
function turrets(t, heightAt, granite, limestone) {
  const group = new THREE.Group();
  const ground = heightAt(t.x, t.z) - 0.5;
  const height = t.top + 4;
  const body = granite.clone();
  body.map = granite.map.clone();
  body.map.repeat.set(2.5, height / STORY);
  body.vertexColors = false;
  const cap = new THREE.MeshLambertMaterial({map: limestone});
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = t.x + sx * t.hx;
    const z = t.z + sz * t.hz;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, height, 8), body);
    shaft.position.set(x, ground + height / 2, z);
    group.add(shaft);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.0, 1.4, 8), cap);
    crown.position.set(x, ground + height + 0.7, z);
    group.add(crown);
  }
  return group;
}

/**
 * The smallest rectangle around a footprint, tried along each edge's
 * direction.
 * @return {{cx: number, cz: number, ux: number, uz: number,
 *     halfLength: number, halfWidth: number, fill: number}}
 *     Center, unit long axis, half sizes, and how much of the box the
 *     footprint fills.
 */
function orientedBox(ring) {
  const n = ring.length / 2;
  let best = null;
  for (let i = 0; i < n; i++) {
    const dx = ring[((i + 1) % n) * 2] - ring[i * 2];
    const dz = ring[((i + 1) % n) * 2 + 1] - ring[i * 2 + 1];
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const ux = dx / len;
    const uz = dz / len;
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (let k = 0; k < n; k++) {
      const u = ring[k * 2] * ux + ring[k * 2 + 1] * uz;
      const v = -ring[k * 2] * uz + ring[k * 2 + 1] * ux;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = {area, ux, uz, u0, u1, v0, v1};
  }
  let {ux, uz, u0, u1, v0, v1} = best;
  if (v1 - v0 > u1 - u0) {
    [ux, uz] = [-uz, ux];
    [u0, u1, v0, v1] = [v0, v1, -u1, -u0];
  }
  const cu = (u0 + u1) / 2;
  const cv = (v0 + v1) / 2;
  return {
    cx: cu * ux - cv * uz,
    cz: cu * uz + cv * ux,
    ux, uz,
    halfLength: (u1 - u0) / 2,
    halfWidth: (v1 - v0) / 2,
    fill: Math.abs(ringArea(ring)) / best.area,
  };
}

/** @return {number} Signed area of a ring. */
function ringArea(p) {
  let area = 0;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    area += p[i] * p[j + 1] - p[j] * p[i + 1];
  }
  return area / 2;
}

/** @return {!Array<number>} The ring with a consistent winding. */
function ccw(p) {
  if (ringArea(p) < 0) return p;
  const out = [];
  for (let i = p.length - 2; i >= 0; i -= 2) out.push(p[i], p[i + 1]);
  return out;
}

/**
 * Where a polyline crosses the segment from a to b.
 * @return {!Array<number>} Fractions along a-b of each crossing.
 */
function crossings(line, ax, az, bx, bz) {
  const out = [];
  for (let i = 0; i + 3 < line.length; i += 2) {
    const t = segmentIntersection(ax, az, bx, bz, line[i], line[i + 1], line[i + 2], line[i + 3]);
    if (t != null) out.push(t);
  }
  return out;
}

/** @return {?number} Fraction along the first segment where it meets the second. */
function segmentIntersection(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax;
  const rz = bz - az;
  const sx = dx - cx;
  const sz = dz - cz;
  const denom = rx * sz - rz * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / denom;
  const u = ((cx - ax) * rz - (cz - az) * rx) / denom;
  // A little slack, so a line through a corner still meets one of its edges.
  const e = 1e-6;
  return t >= -e && t <= 1 + e && u >= -e && u <= 1 + e ? Math.min(1, Math.max(0, t)) : null;
}
