/**
 * @fileoverview Builds the drivable campus from src/campus.json: the painted
 * ground, extruded buildings (with arches where paths pass through them),
 * trees, and the collision and surface data the karts drive on.
 */

import * as THREE from 'three';
import {buildBuildings} from './buildings.js';
import {buildLandmarks} from './landmarks.js';
import {mulberry32} from './rng.js';
import {Terrain} from './terrain.js';
import {
  asphaltTexture, glowTexture, groundDetailTexture, leafTexture, limestoneTexture, pavingTexture, skyTexture,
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
 *   terrain: !Terrain,
 *   heightAt: function(number, number): number,
 *   update: function(number),
 *   surfaceAt: function(number, number): number,
 *   collide: function(!Object, number): ?{nx: number, nz: number},
 *   blocked: function(number, number, number): boolean,
 *   placeAt: function(number, number): string,
 * }}
 */
export let World;

/**
 * Builds the campus.
 * @param {!Object} campus Parsed src/campus.json.
 * @param {!Terrain} terrain
 * @param {number} maxTexture The renderer's largest texture size.
 * @return {!World}
 */
export function buildWorld(campus, terrain, maxTexture) {
  const heightAt = (x, z) => terrain.heightAt(x, z);
  const [minX, minZ, maxX, maxZ] = campus.bounds;
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const scale = Math.min(PX_PER_M, maxTexture / Math.max(width, depth));
  const group = new THREE.Group();
  const rng = mulberry32(2026);

  const passages = campus.ways.filter((w) => w.passage).map((w) => ({p: extend(w.p, 10)}));
  const segments = new SegmentGrid(minX, minZ, width, depth);

  group.add(groundMesh(paintGround(campus, scale, false), campus.bounds, heightAt));
  // The minimap and menus get their own coarser copy, with every road and path.
  const ground = paintGround(campus, 1, true);
  group.add(roadMeshes(campus.ways, heightAt));
  const surface = paintSurface(campus);

  group.add(buildBuildings(campus.buildings, passages, segments, heightAt, rng));
  group.add(...treeMeshes(campus.trees, segments, heightAt, rng));
  group.add(boundaryHedge(campus.bounds, heightAt));
  const landmarks = buildLandmarks(campus, heightAt, segments);
  group.add(landmarks.group);

  const named = campus.buildings.filter((b) => b.n).map((b) => ({name: b.n, ...centroid(b.p), ring: b.p}));
  const streets = campus.ways.filter((w) => w.n && !PATHS.has(w.t));

  return {
    group,
    bounds: campus.bounds,
    ground,
    pxPerM: 1,
    terrain,
    heightAt,
    /** Animates clocks, fountains and weather vanes. */
    update: landmarks.update,
    surfaceAt(x, z) {
      const px = Math.floor(x - minX);
      const pz = Math.floor(z - minZ);
      if (px < 0 || pz < 0 || px >= surface.width || pz >= surface.height) return Surface.ROUGH;
      return surface.data[pz * surface.width + px];
    },
    collide(body, radius) {
      return segments.collide(body, radius, campus.bounds);
    },
    /** @return {boolean} Whether a circle at (x, z) overlaps a wall or tree. */
    blocked(x, z, radius) {
      const probe = {x, z};
      segments.collide(probe, radius, campus.bounds);
      return probe.x !== x || probe.z !== z;
    },
    placeAt(x, z) {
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

/**
 * Paints the driving surface at one pixel per meter and reads it back.
 * @return {{data: !Uint8Array, width: number, height: number}}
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
  return {data, width: canvas.width, height: canvas.height};
}

/** @return {!THREE.Mesh} The textured ground, shaped to the terrain, plus a lawn beyond it. */
function groundMesh(canvas, [minX, minZ, maxX, maxZ], heightAt) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const detail = groundDetailTexture();
  const shaped = (w, d, cx, cz, cell, drop) => {
    const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / cell), Math.ceil(d / cell));
    g.rotateX(-Math.PI / 2);
    g.translate(cx, 0, cz);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)) - drop);
    g.computeVertexNormals();
    return g;
  };
  const mesh = new THREE.Mesh(shaped(maxX - minX, maxZ - minZ, (minX + maxX) / 2, (minZ + maxZ) / 2, 6, 0),
      withDetail(new THREE.MeshLambertMaterial({map: texture}), detail));
  mesh.renderOrder = GroundLayer.LAWN;
  const beyond = new THREE.Mesh(shaped(5000, 5000, (minX + maxX) / 2, (minZ + maxZ) / 2, 60, 0.4),
      withDetail(new THREE.MeshLambertMaterial({color: LAWN}), detail));
  beyond.renderOrder = GroundLayer.BEYOND;
  mesh.add(beyond);
  return mesh;
}

/** Draw order of the ground layers, each also pulled toward the camera a little more. */
const GroundLayer = {BEYOND: 1, LAWN: 2, CURB: 3, PATH: 4, ROAD: 5, LINE: 6};
/** How far each layer floats above the terrain, in meters. */
const LIFT = {[GroundLayer.CURB]: 0.04, [GroundLayer.PATH]: 0.07, [GroundLayer.ROAD]: 0.08, [GroundLayer.LINE]: 0.1};

/**
 * Roads and paths as textured ribbons draped on the terrain, with round
 * joins, curbs along the roads, dashed center lines on the wide roads, and
 * stairs. Textures run along each ribbon, so paving lines up with its path.
 * @return {!THREE.Group}
 */
function roadMeshes(ways, heightAt) {
  const curb = {pos: [], uv: []};
  const paths = {pos: [], uv: []};
  const roads = {pos: [], uv: []};
  const lines = [];
  const treads = [];
  const risers = [];
  for (const w of ways) {
    const path = PATHS.has(w.t);
    if (!path) ribbon(curb, w.p, w.w + 1.2, heightAt, LIFT[GroundLayer.CURB], 4, 4);
    if (w.t === 'steps') stairs(treads, risers, densify(w.p, 3), w.w, heightAt);
    else if (path) ribbon(paths, w.p, w.w, heightAt, LIFT[GroundLayer.PATH], 1.6, 0);
    else ribbon(roads, w.p, w.w, heightAt, LIFT[GroundLayer.ROAD], 9, 9);
    if (w.w >= 10) dashes(lines, densify(w.p, 3), 0.28, 3, 3, heightAt);
  }
  const group = new THREE.Group();
  const layer = (pos, uv, material, order) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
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
  layer(curb.pos, curb.uv, flat(GroundLayer.CURB, {color: '#b9b2a6'}), GroundLayer.CURB);
  layer(paths.pos, paths.uv, flat(GroundLayer.PATH, {map: pavingTexture()}), GroundLayer.PATH);
  layer(roads.pos, roads.uv, flat(GroundLayer.ROAD, {map: asphaltTexture()}), GroundLayer.ROAD);
  layer(lines, planar(lines, (x, y, z) => [x / 4, -z / 4]), flat(GroundLayer.LINE, {color: '#e9c440'}), GroundLayer.LINE);
  const stone = limestoneTexture();
  layer(treads, planar(treads, (x, y, z) => [x / 1.6, -z / 1.6]), flat(GroundLayer.PATH, {map: stone}), GroundLayer.PATH);
  layer(risers, planar(risers, (x, y, z) => [(x + z) / 1.6, y / 0.6]), flat(GroundLayer.PATH, {map: stone, color: '#cfc6b4',
    side: THREE.DoubleSide}), GroundLayer.PATH);
  return group;
}

/** @return {!Array<number>} The polyline with no segment longer than max. */
function densify(p, max) {
  const out = [p[0], p[1]];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
    const pieces = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / max));
    for (let k = 1; k <= pieces; k++) out.push(ax + (bx - ax) * k / pieces, az + (bz - az) * k / pieces);
  }
  return out;
}

/**
 * Appends a polyline of the given width as triangles draped on the terrain,
 * with round joins at its mapped vertices, and texture coordinates that run
 * along it.
 * @param {{pos: !Array<number>, uv: !Array<number>}} out
 * @param {!Array<number>} mapped The polyline as mapped.
 * @param {number} width
 * @param {function(number, number): number} heightAt
 * @param {number} lift Height above the terrain.
 * @param {number} along Meters per texture tile along the line.
 * @param {number} across Meters per tile across it, or 0 to fit one tile to the width.
 */
function ribbon(out, mapped, width, heightAt, lift, along, across) {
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
  const vertex = (x, z, u, v) => {
    out.pos.push(x, heightAt(x, z) + lift, z);
    out.uv.push(u, v);
  };
  for (let i = 0; i + 3 < mapped.length; i += 2) {
    const [ux, uz] = dirs[i / 2];
    const nx = -uz;
    const nz = ux;
    const segment = dist[i / 2 + 1] - dist[i / 2];
    const pieces = Math.max(1, Math.ceil(segment / 3));
    for (let k = 0; k < pieces; k++) {
      const s0 = dist[i / 2] + segment * k / pieces;
      const s1 = dist[i / 2] + segment * (k + 1) / pieces;
      const x0 = mapped[i] + ux * (s0 - dist[i / 2]);
      const z0 = mapped[i + 1] + uz * (s0 - dist[i / 2]);
      const x1 = mapped[i] + ux * (s1 - dist[i / 2]);
      const z1 = mapped[i + 1] + uz * (s1 - dist[i / 2]);
      const corners = [[x0 + nx * h, z0 + nz * h, s0, h], [x1 + nx * h, z1 + nz * h, s1, h],
        [x1 - nx * h, z1 - nz * h, s1, -h], [x0 - nx * h, z0 - nz * h, s0, -h]];
      for (const c of [0, 1, 2, 0, 2, 3]) {
        const [x, z, s, side] = corners[c];
        vertex(x, z, s / along, vOf(side));
      }
    }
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
    for (let k = 0; k < sides; k++) {
      vertex(cx, cz, dist[i / 2] / along, vOf(0));
      vertex(...at((k + 1) / sides * Math.PI * 2));
      vertex(...at(k / sides * Math.PI * 2));
    }
  }
}

/**
 * Appends a flight of stairs along a polyline: level treads every 0.4 m,
 * each at the higher end's height so none sinks into the slope, with risers
 * between them.
 */
function stairs(treads, risers, p, width, heightAt) {
  const RUN = 0.4;
  const h = width / 2;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
    const len = Math.hypot(bx - ax, bz - az);
    if (!len) continue;
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    const nx = -uz * h;
    const nz = ux * h;
    const steps = Math.max(1, Math.round(len / RUN));
    for (let k = 0; k < steps; k++) {
      const s0 = len * k / steps;
      const s1 = len * (k + 1) / steps;
      const x0 = ax + ux * s0;
      const z0 = az + uz * s0;
      const x1 = ax + ux * s1;
      const z1 = az + uz * s1;
      const h0 = heightAt(x0, z0);
      const h1 = heightAt(x1, z1);
      const y = Math.max(h0, h1) + 0.06;
      treads.push(x0 + nx, y, z0 + nz, x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz,
          x0 + nx, y, z0 + nz, x1 - nx, y, z1 - nz, x0 - nx, y, z0 - nz);
      // The riser faces down the slope, at the tread's lower edge.
      const [rx, rz, low] = h1 > h0 ? [x0, z0, Math.min(h0, h1) - 0.1] : [x1, z1, Math.min(h0, h1) - 0.1];
      risers.push(rx + nx, low, rz + nz, rx - nx, low, rz - nz, rx - nx, y, rz - nz,
          rx + nx, low, rz + nz, rx - nx, y, rz - nz, rx + nx, y, rz + nz);
    }
  }
}

/** Appends dashes along a polyline: on for one length, off for another. */
function dashes(out, p, width, on, off, heightAt) {
  const lift = LIFT[GroundLayer.LINE];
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
        const y0 = heightAt(x0, z0) + lift;
        const y1 = heightAt(x1, z1) + lift;
        out.push(x0 + nx, y0, z0 + nz, x1 + nx, y1, z1 + nz, x1 - nx, y1, z1 - nz,
            x0 + nx, y0, z0 + nz, x1 - nx, y1, z1 - nz, x0 - nx, y0, z0 - nz);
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
 * The sky dome and the sun. Keep it centered on the camera.
 * @param {!THREE.Vector3} sunDirection
 * @return {!THREE.Group}
 */
export function buildSky(sunDirection) {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1300, 48, 24),
      new THREE.MeshBasicMaterial({map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false}));
  dome.renderOrder = -2;
  group.add(dome);
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: '#fff4dc', blending: THREE.AdditiveBlending, fog: false, depthWrite: false,
  }));
  sun.position.copy(sunDirection).normalize().multiplyScalar(1200);
  sun.scale.setScalar(420);
  sun.renderOrder = -1;
  group.add(sun);
  return group;
}

/**
 * Trees as two instanced meshes, trunks and leafy canopies of a few lumps
 * each; every tree is also a round obstacle.
 * @return {!Array<!THREE.InstancedMesh>}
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
    segments.addPoint(x, z, 0.45 * s);
  }
  return [trunk, canopy];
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
   */
  constructor(minX, minZ, width, depth) {
    this.minX = minX;
    this.minZ = minZ;
    this.cols = Math.ceil(width / CELL) + 1;
    this.rows = Math.ceil(depth / CELL) + 1;
    /** @type {!Array<?Array<!Array<number>>>} */
    this.cells = new Array(this.cols * this.rows).fill(null);
  }

  /** Adds a wall from (ax, az) to (bx, bz). */
  add(ax, az, bx, bz) {
    this.insert([ax, az, bx, bz, 0], Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz));
  }

  /** Adds a round obstacle. */
  addPoint(x, z, r) {
    this.insert([x, z, x, z, r], x - r, z - r, x + r, z + r);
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
   * Pushes a body {x, z} out of any wall or obstacle it overlaps.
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
    for (const [ax, az, bx, bz, pr] of items) {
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
