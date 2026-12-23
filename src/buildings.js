/**
 * @fileoverview Turns building footprints into textured meshes: Collegiate
 * Gothic granite with limestone trim and battlements on campus, brick houses
 * with gabled roofs around it, and arches wherever a mapped passage runs
 * through a wall. Walls are also registered for collision.
 */

import * as THREE from 'three';
import {
  brickPlainTexture, brickWindowTexture, carvedSignTexture, flatRoofTexture, glassWallTexture,
  granitePlainTexture, graniteWindowTexture, limestoneTexture, limestoneWindowTexture, modernSlotTexture,
  roofTexture, steelPanelTexture,
} from './textures.js';

/** Half the width of an arch cut where a path passes through a building. */
const ARCH_HALF = 4;
const ARCH_HEIGHT = 5.5;
/** Wall texture tiles: one window bay wide, one story tall. */
const BAY = 4;
const STORY = 3.6;
/** Walls narrower than this get plain stone rather than a squeezed window. */
const MIN_BAY = 2.6;
/** How far the plain base course rises above the ground. */
const PLINTH = 0.9;
/** Plain wall texture tiles, in meters. */
const PLAIN_TILE = 3.2;
const MERLON_SPACING = 1.9;

const CAMPUS_KINDS = new Set(['university', 'dormitory', 'school', 'church', 'yes', 'apartments', 'grandstand', 'parking']);
const HOUSE_KINDS = new Set(['detached', 'house', 'residential', 'semidetached_house']);

/** Brookings Hall's central tower, which rises over its arch. */
export const BROOKINGS_TOWER = {x: 320.5, z: -223.2, hx: 9.5, hz: 8.5, top: 27};

/**
 * The East End's modern buildings, by name, and what their walls are: the
 * Kemper's polished stainless steel, glass pavilions, and pale limestone.
 */
const MODERN = {
  'Mildred Lane Kemper Art Museum': 'steel',
  'Sumers Welcome Center': 'glass',
  'Schnuck Pavilion': 'glass',
  'Weil Hall': 'limestone',
  'Jubel Hall': 'limestone',
  'McKelvey Hall': 'limestone',
};
/** How far a slate roof rises behind the parapet, and how far it steps in. */
const MANSARD_RISE = 3.4;
const MANSARD_INSET = 3.2;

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
 * @param {?Object=} pool The Pool, whose building takes a hole in its roof and a window out.
 * @return {!THREE.Group}
 */
export function buildBuildings(buildings, passages, walls, heightAt, rng, pool = null) {
  const bins = {
    granite: new Bin(), brickRed: new Bin(), brickTan: new Bin(), brickWhite: new Bin(),
    granitePlain: new Bin(), brickRedPlain: new Bin(), brickTanPlain: new Bin(), brickWhitePlain: new Bin(),
    trim: new Bin(), flat: new Bin(), slate: new Bin(), shingle: new Bin(),
    steel: new Bin(), glass: new Bin(), limestone: new Bin(), slots: new Bin(), soffit: new Bin(),
  };
  const extras = new THREE.Group();
  const merlons = [];
  const pinnacles = [];
  const white = new THREE.Color(1, 1, 1);

  for (const b of buildings) {
    const ring = ccw(b.p);
    if (b.n === 'Olin Library') {
      olinLibrary(ring, heightAt, walls, bins, extras);
      continue;
    }
    const tiny = b.h < 5;
    const modern = MODERN[b.n];
    const campus = !tiny && !modern && (CAMPUS_KINDS.has(b.k) || Boolean(b.n));
    const worship = b.n && /Chapel|Church/.test(b.n);
    const house = HOUSE_KINDS.has(b.k);
    const obb = (house || worship || campus) ? orientedBox(ring) : null;
    // Long narrow halls take a gabled roof; anything else on campus gets a
    // slate roof that slopes up from behind its parapet.
    const gabled = obb && obb.fill > (campus && !worship ? 0.88 : 0.82) && (!campus || obb.halfWidth < 11);

    const tint = new THREE.Color().setHSL(0.04 + rng() * 0.03, 0.15, 0.9 + rng() * 0.1);
    let wallName;
    if (tiny) wallName = 'trim';
    else if (modern) wallName = modern;
    else if (campus || worship) wallName = 'granite';
    else wallName = ['brickRed', 'brickTan', 'brickWhite'][Math.floor(rng() * 3)];
    const wallBin = bins[wallName];
    // The same material without windows, where there is one.
    const plainBin = bins[`${wallName}Plain`] || wallBin;
    const banded = campus && !gabled;
    const rise = gabled ? Math.min(obb.halfWidth * (house ? 0.75 : 1.1), worship ? 10 : house ? 4 : 7) : 0;
    // On a slope the foundation sinks below the low side and the roof is
    // measured from the average ground, as a real building's would be.
    const grounds = [];
    for (let i = 0; i < ring.length; i += 2) grounds.push(heightAt(ring[i], ring[i + 1]));
    const base = Math.min(...grounds) - 0.5;
    const average = grounds.reduce((a, g) => a + g, 0) / grounds.length;
    const top = Math.max(average + b.h, Math.max(...grounds) + 3);
    const eave = gabled ? Math.max(base + 3.5, top - rise * 0.6) : top;
    const bandStart = banded ? Math.max(eave - 1.4, base + 2.6) : eave;

    // Windows sit on a plain base course and fill whole stories up to the
    // trim, so no window row is cut by the ground or the band.
    const plinthTop = plainBin === wallBin ? base : Math.min(average + PLINTH, bandStart - 1);
    const floors = Math.max(1, Math.round((bandStart - plinthTop) / STORY));
    const floorHeight = (bandStart - plinthTop) / floors;
    const color = tiny ? new THREE.Color('#b9b4aa') : modern ? white : tint;

    const pooled = pool?.building === b ? pool.window : null;
    walk(ring, pooled ? [pooled] : passages, (ax, az, bx, bz, s0, s1, arched, u, len) => {
      const bottom = pooled && arched ? pooled.head : arched ? heightAt((ax + bx) / 2, (az + bz) / 2) + ARCH_HEIGHT : base;
      // Whole window bays across each wall, restarting at every corner.
      const bays = len >= MIN_BAY ? Math.max(1, Math.round(len / BAY)) : 0;
      const quad = (bin, y0, y1, u0, u1, v0, v1, c) => {
        if (y1 > y0) bin.quad([ax, y0, az, u0, v0], [bx, y0, bz, u1, v0], [bx, y1, bz, u1, v1], [ax, y1, az, u0, v1], c);
      };
      const plain = (bin, y0, y1, c) => quad(bin, y0, y1, (u + s0) / PLAIN_TILE, (u + s1) / PLAIN_TILE,
          (y0 - base) / PLAIN_TILE, (y1 - base) / PLAIN_TILE, c);
      if (pooled && arched) plain(plainBin, base, pooled.sill, color);
      plain(plainBin, bottom, Math.min(plinthTop, bandStart), color);
      const from = Math.max(bottom, plinthTop);
      if (bays) {
        quad(wallBin, from, bandStart, s0 / len * bays, s1 / len * bays,
            (from - plinthTop) / floorHeight, floors, color);
      } else {
        plain(plainBin, from, bandStart, color);
      }
      if (banded) plain(bins.trim, Math.max(bandStart, bottom), eave, white);
      if (!arched) walls.add(ax, az, bx, bz, eave);
    }, pooled?.half);

    if (pooled) {
      flatRoof(ring, eave, bins.flat, pool.opening);
      battlements(ring, eave, merlons);
    } else if (gabled) {
      gableRoof(obb, eave, rise, base, house ? bins.shingle : bins.slate, plainBin, tint);
      if (worship || (campus && b.n)) gablePinnacles(obb, eave, rise, pinnacles);
    } else if (banded && eave - base >= 6) {
      mansardRoof(ring, eave, Math.min(MANSARD_INSET, (obb ? obb.halfWidth : 8) * 0.45), bins.slate, bins.flat);
      if (eave - base >= 9) battlements(ring, eave, merlons);
    } else {
      flatRoof(ring, eave, bins.flat);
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
    granitePlain: lambert(granitePlainTexture()),
    brickRedPlain: lambert(brickPlainTexture('#9c4a36')),
    brickTanPlain: lambert(brickPlainTexture('#c2a27a')),
    brickWhitePlain: lambert(brickPlainTexture('#e6e1d6')),
    trim: lambert(limestone),
    flat: lambert(flatRoofTexture()),
    slate: lambert(roofTexture('#5f7868')),
    shingle: lambert(roofTexture('#5a4a42')),
    steel: new THREE.MeshPhongMaterial({map: steelPanelTexture(), vertexColors: true, side: THREE.DoubleSide,
      shininess: 140, specular: '#ffffff'}),
    glass: new THREE.MeshPhongMaterial({map: glassWallTexture(), vertexColors: true, side: THREE.DoubleSide,
      shininess: 120, specular: '#cfe6ff'}),
    limestone: lambert(limestoneWindowTexture()),
    slots: lambert(modernSlotTexture()),
    // Shaded evenly: lit from below, it would pick up the lawn's green.
    soffit: new THREE.MeshBasicMaterial({map: limestone, vertexColors: true, color: '#b9b0a0', side: THREE.DoubleSide}),
  };
  for (const [name, bin] of Object.entries(bins)) {
    const mesh = bin.mesh(materials[name]);
    if (mesh) group.add(mesh);
  }
  if (merlons.length) group.add(merlonMesh(merlons, limestone));
  if (pinnacles.length) group.add(pinnacleMesh(pinnacles, limestone));
  group.add(turrets(BROOKINGS_TOWER, heightAt, materials.granite, limestone));
  group.add(extras);
  return group;
}

/**
 * Calls back for each stretch of wall around a ring, leaving arches where a
 * passage crosses an edge.
 * @param {!Array<number>} ring
 * @param {!Array<{p: !Array<number>}>} passages
 * @param {function(number, number, number, number, number, number, boolean, number, number)} fn
 *     Receives the stretch's ends, its start and end along the edge, whether
 *     it spans an arch, the distance around the ring to the edge's start (for
 *     texture continuity), and the whole edge's length.
 * @param {number=} half Half each arch's width.
 */
function walk(ring, passages, fn, half = ARCH_HALF) {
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
    return Math.min(gap, perimeter - gap) < half;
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
      for (const edge of [a - half, a + half]) {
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
          az + (bz - az) * s1 / len, s0, s1, inArch(starts[i] + (s0 + s1) / 2), starts[i], len);
    }
  }
}

/** Olin Library's proportions, in meters. */
const OLIN = {
  /** The glass ground story, and how far it sits back behind the piers. */
  ground: 5, recess: 4.3,
  /** Height of the roof above the average ground, and of the limestone fascia. */
  height: 15, fascia: 1.2,
  /** The screened glass top floor on the east and west sides. */
  screen: 4.2,
  pierSpacing: 7, finSpacing: 1.2,
};

/**
 * Adds a box's four sides to a bin, centered at (x, z), turned to an angle.
 * @param {number} hw Half width along the angle.
 * @param {number} hd Half depth across it.
 */
function box(bin, x, z, y0, y1, hw, hd, angle, color, tile = 2) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]);
  for (let i = 0; i < 4; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % 4];
    const len = Math.hypot(bx - ax, bz - az) / tile;
    bin.quad([ax, y0, az, 0, y0 / tile], [bx, y0, bz, len, y0 / tile], [bx, y1, bz, len, y1 / tile],
        [ax, y1, az, 0, y1 / tile], color);
  }
}

/**
 * John M. Olin Library: a 1962 modernist block in red granite and limestone.
 * A recessed glass ground story sits behind a line of granite piers (its
 * enclosed arcade), the granite floors above cantilever over it, the top
 * floor's east and west sides are glass behind limestone fins, and a plain
 * limestone fascia caps a flat roof. The main entrance faces south.
 */
function olinLibrary(ring, heightAt, walls, bins, extras) {
  const white = new THREE.Color(1, 1, 1);
  const grounds = [];
  for (let i = 0; i < ring.length; i += 2) grounds.push(heightAt(ring[i], ring[i + 1]));
  const base = Math.min(...grounds) - 0.5;
  const average = grounds.reduce((a, g) => a + g, 0) / grounds.length;
  const soffit = average + OLIN.ground;
  const top = average + OLIN.height;
  const fasciaBottom = top - OLIN.fascia;
  const screenBottom = fasciaBottom - OLIN.screen;
  const n = ring.length / 2;

  // The glass ground story, set back behind the arcade. Its line is the wall
  // karts bump into; the piers stand free in front of it.
  const inner = offsetRing(ring, OLIN.recess);
  for (let i = 0; i < n; i++) {
    const [ax, az, bx, bz] = [inner[i * 2], inner[i * 2 + 1], inner[((i + 1) % n) * 2], inner[((i + 1) % n) * 2 + 1]];
    const len = Math.hypot(bx - ax, bz - az);
    bins.glass.quad([ax, base, az, 0, 0], [bx, base, bz, len / 3.5, 0], [bx, soffit, bz, len / 3.5, (soffit - base) / 5],
        [ax, soffit, az, 0, (soffit - base) / 5], white);
    walls.add(ax, az, bx, bz);
  }
  // The arcade's limestone ceiling.
  flatRoof(ring, soffit, bins.soffit);

  let south = null;
  for (let i = 0; i < n; i++) {
    const [ax, az, bx, bz] = [ring[i * 2], ring[i * 2 + 1], ring[((i + 1) % n) * 2], ring[((i + 1) % n) * 2 + 1]];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.5) continue;
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    // Outward is to the right of travel for this winding.
    const ox = -uz;
    const oz = ux;
    const angle = Math.atan2(uz, ux);

    const piers = Math.round(len / OLIN.pierSpacing);
    for (let k = 0; k < piers; k++) {
      const t = (k + 0.5) / piers * len;
      const px = ax + ux * t - ox * 0.7;
      const pz = az + uz * t - oz * 0.7;
      box(bins.granitePlain, px, pz, base, soffit, 0.55, 0.55, angle, white);
      walls.addPoint(px, pz, 0.8);
    }

    const sideways = Math.abs(ox) > 0.7;
    const slotsTop = sideways ? screenBottom : fasciaBottom;
    const bays = Math.max(1, Math.round(len / 2.2));
    const floors = Math.max(1, Math.round((slotsTop - soffit) / 3.6));
    bins.slots.quad([ax, soffit, az, 0, 0], [bx, soffit, bz, bays, 0], [bx, slotsTop, bz, bays, floors],
        [ax, slotsTop, az, 0, floors], white);
    if (sideways) {
      bins.glass.quad([ax, screenBottom, az, 0, 0], [bx, screenBottom, bz, len / 3.5, 0],
          [bx, fasciaBottom, bz, len / 3.5, 0.8], [ax, fasciaBottom, az, 0, 0.8], white);
      const fins = Math.floor(len / OLIN.finSpacing);
      for (let k = 1; k < fins; k++) {
        const t = k / fins * len;
        box(bins.trim, ax + ux * t + ox * 0.45, az + uz * t + oz * 0.45, screenBottom, fasciaBottom, 0.12, 0.45, angle, white);
      }
    }
    // The fascia stands a little proud of the wall.
    const fx = ox * 0.25;
    const fz = oz * 0.25;
    bins.trim.quad([ax + fx, fasciaBottom, az + fz, 0, 0], [bx + fx, fasciaBottom, bz + fz, len / 3.2, 0],
        [bx + fx, top, bz + fz, len / 3.2, 0.4], [ax + fx, top, az + fz, 0, 0.4], white);
    if (oz > 0.7 && (!south || len > south.len)) south = {ax, az, ux, uz, ox, oz, len, angle};
  }
  flatRoof(offsetRing(ring, -0.25), top, bins.flat);

  if (!south) return;
  // The south entrance: a cantilevered limestone canopy, with the name
  // lettered on the fascia above it.
  const mx = south.ax + south.ux * south.len / 2;
  const mz = south.az + south.uz * south.len / 2;
  box(bins.trim, mx + south.ox * 1.2, mz + south.oz * 1.2, soffit - 0.6, soffit - 0.2, 6, 2.2, south.angle, white);
  bins.trim.quad([mx - south.ux * 6 + south.ox * 3.4, soffit - 0.2, mz - south.uz * 6 + south.oz * 3.4, 0, 0],
      [mx + south.ux * 6 + south.ox * 3.4, soffit - 0.2, mz + south.uz * 6 + south.oz * 3.4, 4, 0],
      [mx + south.ux * 6 - south.ox * 1, soffit - 0.2, mz + south.uz * 6 - south.oz * 1, 4, 1.5],
      [mx - south.ux * 6 - south.ox * 1, soffit - 0.2, mz - south.uz * 6 - south.oz * 1, 0, 1.5], white);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(26, 0.9),
      new THREE.MeshLambertMaterial({map: carvedSignTexture('JOHN M. OLIN LIBRARY')}));
  sign.position.set(mx + south.ox * 0.27, fasciaBottom + OLIN.fascia / 2, mz + south.oz * 0.27);
  sign.rotation.y = Math.atan2(south.ox, south.oz);
  extras.add(sign);
}

/** Adds a flat roof over a ring, less an opening of [x, z] corners if there is one. */
function flatRoof(ring, y, bin, opening = null) {
  const n = ring.length / 2;
  const contour = [];
  for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(ring[i * 2], ring[i * 2 + 1]));
  const white = new THREE.Color(1, 1, 1);
  const holes = opening ? [opening.map(([x, z]) => new THREE.Vector2(x, z))] : [];
  if (opening) {
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    if (!THREE.ShapeUtils.isClockWise(holes[0])) holes[0].reverse();
  }
  const all = contour.concat(...holes);
  for (const tri of THREE.ShapeUtils.triangulateShape(contour, holes)) {
    for (const k of tri) bin.vertex(all[k].x, y, all[k].y, all[k].x / 6, all[k].y / 6, white);
  }
}

/**
 * Adds a slate roof that rises from just inside the walls (behind any
 * battlements) to a flat top stepped in from every side. Works for any
 * footprint, since it only needs the outline offset inward.
 */
function mansardRoof(ring, eave, inset, slopeBin, topBin) {
  const lip = 0.6;
  const outer = offsetRing(ring, lip);
  const inner = offsetRing(ring, Math.max(inset, lip + 0.5));
  const n = ring.length / 2;
  const white = new THREE.Color(1, 1, 1);
  const top = eave + MANSARD_RISE;
  let u = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const len = Math.hypot(outer[j * 2] - outer[i * 2], outer[j * 2 + 1] - outer[i * 2 + 1]);
    const slope = Math.hypot(MANSARD_RISE, inset) / 2.5;
    slopeBin.quad([outer[i * 2], eave, outer[i * 2 + 1], u / 2.5, 0], [outer[j * 2], eave, outer[j * 2 + 1], (u + len) / 2.5, 0],
        [inner[j * 2], top, inner[j * 2 + 1], (u + len) / 2.5, slope], [inner[i * 2], top, inner[i * 2 + 1], u / 2.5, slope], white);
    u += len;
  }
  // The flat strip between the parapet and the slope, and the top.
  flatRoof(ring, eave - 0.05, topBin);
  flatRoof(inner, top, topBin);
}

/**
 * The outline moved inward by a distance, mitering each corner and capping
 * how far a sharp corner can reach.
 * @return {!Array<number>}
 */
function offsetRing(ring, d) {
  const n = ring.length / 2;
  // The winding decides which side of every edge is inside.
  const sign = ringArea(ring) < 0 ? -1 : 1;
  const normal = (i) => {
    const j = (i + 1) % n;
    const dx = ring[j * 2] - ring[i * 2];
    const dz = ring[j * 2 + 1] - ring[i * 2 + 1];
    const len = Math.hypot(dx, dz) || 1;
    return [-dz / len * sign, dx / len * sign];
  };
  const out = [];
  for (let i = 0; i < n; i++) {
    const [ax, az] = normal((i - 1 + n) % n);
    const [bx, bz] = normal(i);
    let mx = ax + bx;
    let mz = az + bz;
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml;
    mz /= ml;
    const reach = Math.min(d / Math.max(0.5, mx * bx + mz * bz), d * 1.6);
    out.push(ring[i * 2] + mx * reach, ring[i * 2 + 1] + mz * reach);
  }
  return out;
}

/** Queues limestone pinnacles at the four corners of a gabled hall. */
function gablePinnacles(obb, eave, rise, out) {
  const {cx, cz, ux, uz, halfLength, halfWidth} = obb;
  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) {
      out.push([cx + ux * su * halfLength - uz * sv * halfWidth, eave, cz + uz * su * halfLength + ux * sv * halfWidth,
        rise * 0.7 + 2.5]);
    }
  }
}

/** @return {!THREE.InstancedMesh} Every pinnacle: a slim shaft with a spire. */
function pinnacleMesh(list, texture) {
  const shaft = new THREE.CylinderGeometry(0.45, 0.55, 1, 8).translate(0, 0.5, 0);
  const spire = new THREE.ConeGeometry(0.5, 1, 8).translate(0, 1.5, 0);
  const pos = [...shaft.toNonIndexed().attributes.position.array, ...spire.toNonIndexed().attributes.position.array];
  const uv = [...shaft.toNonIndexed().attributes.uv.array, ...spire.toNonIndexed().attributes.uv.array];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({map: texture}), list.length);
  const m = new THREE.Matrix4();
  list.forEach(([x, y, z, height], i) => {
    m.makeScale(1, height / 2, 1).setPosition(x, y, z);
    mesh.setMatrixAt(i, m);
  });
  return mesh;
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
    wallBin.vertex(...a, 0, (eave - base) / PLAIN_TILE, tint);
    wallBin.vertex(...b, 2 * halfWidth / PLAIN_TILE, (eave - base) / PLAIN_TILE, tint);
    wallBin.vertex(...top, halfWidth / PLAIN_TILE, (eave + rise - base) / PLAIN_TILE, tint);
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
