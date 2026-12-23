/**
 * @fileoverview The pool in Sumers Recreation Center, driven through on the
 * Campus Loop: karts drop in through a glass roof that shatters round them,
 * drive along the bottom, bend after bend, and climb a ramp out of the water
 * and through the window at the far end.
 */

import * as THREE from 'three';
import {Corridor, painted} from './corridor.js';
import {glassPaneTexture} from './textures.js';

/** How deep the water is, how far the poolside stands above it, and half the pool's width, in meters. */
const WATER = 5.5;
const POOLSIDE = 0.3;
const HALF = 7;
/** Samples from the wall karts fly in over to the pool's edge. */
const EDGE = 4;
/**
 * The ramp out: how many samples it takes, how far it ends above the water,
 * and how fast it throws karts upward, at least, in m/s, with the hoops along
 * their flight.
 */
const RAMP = {length: 14, over: 2.4, climb: 10.5, hoops: 2};
/** The window out: how high it is, and half its width. */
const WINDOW = {height: 5.8, half: 7.2};
/** The glass roof: how far in from the wall it starts, its length, half its width and its panes' size. */
const SKYLIGHT = {start: 8, length: 72, half: 12, pane: 4};
/** Panes break within this many meters of a kart, and are whole again after this many seconds. */
const BREAK = {reach: 5, mend: 9};
/** Shards a broken pane throws, how many can fly at once, and how long each lasts. */
const SHARDS = {per: 9, most: 220, life: 1.5};
const LANE_ROPES = [-4.2, -1.4, 1.4, 4.2];

export class Pool {
  /**
   * @param {!Object} track The campus route.
   * @param {number} from The sample it crosses the building's wall at, high above it.
   * @param {number} to The one it leaves by the window at.
   * @param {!Object} building The recreation center, from campus.json.
   * @param {function(number, number): number} groundAt
   */
  constructor(track, from, to, building, groundAt) {
    this.building = building;
    this.line = new Corridor(track, from, to, HALF + 2);
    const ring = building.p;
    const grounds = [];
    for (let i = 0; i < ring.length; i += 2) grounds.push(groundAt(ring[i], ring[i + 1]));
    /** The roof's height, as every building's is measured. */
    this.roof = Math.max(grounds.reduce((a, g) => a + g, 0) / grounds.length + building.h, Math.max(...grounds) + 3);
    let bottom = -Infinity;
    for (let s = 0; s <= this.line.length; s++) {
      for (const side of [-HALF, 0, HALF]) bottom = Math.max(bottom, groundAt(...this.line.at(s, side)));
    }
    this.bottom = bottom + 0.2;
    this.water = this.bottom + WATER;
    this.deck = this.water + POOLSIDE;
    const xs = ring.filter((_, i) => i % 2 === 0);
    const zs = ring.filter((_, i) => i % 2 === 1);
    this.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    this.group = new THREE.Group();
    /** @type {!Array<!Object>} Every pane of glass, in the roof and the window. */
    this.panes = [];
    /** @type {!WeakMap<!Object, !Array<number>>} Where each kart was a step ago, to tell when it goes through glass. */
    this.before = new WeakMap();
    this.shards = [];
    const [ox, oz] = this.line.at(SKYLIGHT.start / track.step, 0);
    const [ex, ez] = this.line.at((SKYLIGHT.start + SKYLIGHT.length) / track.step, 0);
    const d = Math.hypot(ex - ox, ez - oz);
    /** The glass roof's near edge's middle, and the way it runs. */
    this.sky = {x: ox, z: oz, dx: (ex - ox) / d, dz: (ez - oz) / d};
  }

  /** @return {!Array<!Array<number>>} The opening in the roof, as [x, z] corners. */
  get opening() {
    return [[0, -1], [1, -1], [1, 1], [0, 1]].map(([u, v]) => this.onRoof(u * SKYLIGHT.length, v * SKYLIGHT.half));
  }

  /** The window it leaves by: the line it's cut along, for the wall, with its sill, its head and half its width. */
  get window() {
    const n = this.line.length;
    return {p: [...this.line.at(n - 3, 0), ...this.line.at(n, 0).map((v, k) => v + (v - this.line.at(n - 3, 0)[k]) * 2)],
      sill: this.deck, head: this.deck + WINDOW.height, half: WINDOW.half};
  }

  /** @return {!Array<number>} The [x, z] of a point on the glass roof, along it from its near edge and across. */
  onRoof(along, across) {
    const {x, z, dx, dz} = this.sky;
    return [x + dx * along + dz * across, z + dz * along - dx * across];
  }

  /** @return {boolean} */
  inside(x, z) {
    const [x0, z0, x1, z1] = this.box;
    if (x < x0 || x > x1 || z < z0 || z > z1) return false;
    const p = this.building.p;
    let inside = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if ((p[i + 1] > z) !== (p[j + 1] > z) &&
          x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    }
    return inside;
  }

  /** @return {?number} How many samples along the pool (x, z) is, or null if it isn't in it. */
  along(x, z) {
    const at = this.inside(x, z) ? this.line.locate(x, z) : null;
    return at && at.s >= EDGE && Math.abs(at.side) <= HALF ? at.s : null;
  }

  /** @return {number} The bottom's height s samples along, up the ramp at the end. */
  floor(s) {
    const u = Math.max(0, Math.min(1, (s - this.line.length + RAMP.length) / RAMP.length));
    return this.bottom + (WATER + RAMP.over) * u * (0.8 + 0.2 * u);
  }

  /** Sends karts off the ramp on a steered flight out of the window, to where the road is ready for them. */
  launch(skyway) {
    const t = this.line.track;
    const [a, b] = [t.at.poolOut, t.at.touchdown];
    const start = new THREE.Vector3(t.x[a], this.floor(this.line.length), t.z[a]);
    skyway.addFlight(a, b, start, skyway.landing(t.x[b], t.z[b]), RAMP.climb, RAMP.hoops);
  }

  /** @return {?number} The height of the poolside or the pool's bottom at (x, z), or null outside. */
  heightAt(x, z) {
    if (!this.inside(x, z)) return null;
    const s = this.along(x, z);
    return s === null ? this.deck : this.floor(s);
  }

  /** @return {?number} The water's surface over (x, z), or null where there's none. */
  waterAt(x, z) {
    const s = this.along(x, z);
    return s !== null && this.floor(s) < this.water ? this.water : null;
  }

  /**
   * Builds the model and its walls.
   * @param {!Object} walls Collision.
   */
  build(walls) {
    const {line} = this;
    const n = line.length;
    const add = (...meshes) => this.group.add(...meshes);
    const basic = (options) => new THREE.MeshBasicMaterial({side: THREE.DoubleSide, ...options});
    const tiles = basic({map: tileTexture()});
    add(line.strip(EDGE, n + 0.01, (s) => [HALF, this.floor(s)], (s) => [-HALF, this.floor(s)], basic({map: laneTexture()}), 14));
    for (const side of [-HALF, HALF]) {
      // Short of the window, whose wall runs a little askew to the pool.
      add(line.strip(EDGE, n - 1, (s) => [side, this.bottom], (s) => [side, this.deck], tiles, 5.8));
      line.wall(walls, EDGE, n, side, () => this.deck - 0.2, () => -Infinity);
    }
    add(this.end(EDGE, tiles));
    walls.add(...line.at(EDGE, HALF), ...line.at(EDGE, -HALF), this.deck - 0.2, -Infinity);

    // The poolside, with the pool cut out of it.
    const ring = [];
    for (let i = 0; i < this.building.p.length; i += 2) ring.push([this.building.p[i], this.building.p[i + 1]]);
    const edge = [];
    for (let s = EDGE; s < n - 0.5; s += 2) edge.push(s);
    edge.push(n - 0.5);
    const hole = [...edge.map((s) => line.at(s, HALF)), ...edge.reverse().map((s) => line.at(s, -HALF))];
    add(new THREE.Mesh(slab(ring, hole, this.deck, 3), basic({map: deckTexture(), color: '#e9edf0'})));
    this.ripples = waterTexture();
    // Up to where the ramp comes out of it.
    let shore = n;
    while (this.floor(shore) > this.water) shore -= 0.1;
    const water = new THREE.Mesh(line.strip(EDGE, shore + 0.3, () => [HALF, this.water], () => [-HALF, this.water],
        null, 9).geometry, basic({map: this.ripples, transparent: true, opacity: 0.62, depthWrite: false}));
    water.renderOrder = 12;
    add(water);
    add(new THREE.Mesh(slab(ring, this.opening, this.roof - 0.4, 4), basic({map: ceilingTexture()})));
    this.ropes(n);
    this.roofAndWindow();
    const {p, half, sill} = this.window;
    const [wx, wz] = line.at(n, 0);
    const d = Math.hypot(p[2] - p[0], p[3] - p[1]);
    const [nx, nz] = [(p[3] - p[1]) / d, -(p[2] - p[0]) / d];
    walls.add(wx + nx * half, wz + nz * half, wx - nx * half, wz - nz * half, sill - 0.6);
  }

  /** @return {!THREE.Mesh} The wall across the pool's shallow end. */
  end(s, material) {
    const [[ax, az], [bx, bz]] = [this.line.at(s, HALF), this.line.at(s, -HALF)];
    const [y0, y1] = [this.bottom, this.deck];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(
        [ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2.4, 0, 2.4, 1, 0, 0, 2.4, 1, 0, 1], 2));
    return new THREE.Mesh(g, material);
  }

  /** Strings the lane ropes along the water, and lights along the walls under it. */
  ropes(n) {
    const rope = new THREE.MeshBasicMaterial({map: ropeTexture(), side: THREE.DoubleSide});
    const lamp = new THREE.MeshBasicMaterial({color: '#e8fbff', side: THREE.DoubleSide});
    const end = n - RAMP.length;
    for (const side of LANE_ROPES) {
      this.group.add(this.line.strip(EDGE, end, () => [side - 0.09, this.water + 0.03], () => [side + 0.09, this.water + 0.03], rope, 2),
          this.line.strip(EDGE, end, () => [side, this.water - 0.08], () => [side, this.water + 0.12], rope, 2));
    }
    const disc = new THREE.CircleGeometry(0.32, 16);
    for (let s = EDGE + 4; s < end; s += 7) {
      for (const side of [-1, 1]) {
        const [x, z] = this.line.at(s, side * (HALF - 0.06));
        const [ix, iz] = this.line.at(s, 0);
        const mesh = new THREE.Mesh(disc, lamp);
        mesh.position.set(x, this.bottom + 2.4, z);
        mesh.lookAt(ix, this.bottom + 2.4, iz);
        this.group.add(mesh);
      }
    }
  }

  /** Glazes the roof over the pool and the window out of it, pane by pane. */
  roofAndWindow() {
    const flat = new THREE.Quaternion();
    const cols = Math.round(SKYLIGHT.half * 2 / SKYLIGHT.pane);
    const rows = Math.round(SKYLIGHT.length / SKYLIGHT.pane);
    const [w, l] = [SKYLIGHT.half * 2 / cols, SKYLIGHT.length / rows];
    const heading = Math.atan2(this.sky.dz, this.sky.dx);
    flat.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, -heading, 'YXZ'));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const [x, z] = this.onRoof((r + 0.5) * l, (c + 0.5) * w - SKYLIGHT.half);
        this.panes.push({at: new THREE.Vector3(x, this.roof + 0.35, z), q: flat, w: l, h: w, broken: 0});
      }
    }
    this.roofPanes = this.panes.length;
    const {sill, head, half} = this.window;
    const n = this.line.length;
    const i = this.line.from + n;
    const upright = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, -Math.atan2(this.line.track.tz[i], this.line.track.tx[i]) + Math.PI / 2, 0));
    for (let c = 0; c < 5; c++) {
      const [x, z] = this.line.at(n, (c + 0.5) * half * 2 / 5 - half);
      this.panes.push({at: new THREE.Vector3(x, (sill + head) / 2, z), q: upright, w: half * 2 / 5, h: head - sill, broken: 0});
    }
    this.glass = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshPhongMaterial({map: glassPaneTexture(),
      transparent: true, side: THREE.DoubleSide, depthWrite: false, shininess: 140, specular: '#ffffff'}), this.panes.length);
    this.glass.frustumCulled = false;
    this.glass.renderOrder = 13;
    this.panes.forEach((_, k) => this.setPane(k, true));
    this.group.add(this.glass);
    this.shardMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.28), new THREE.MeshPhongMaterial({color: '#dff4ff',
      transparent: true, opacity: 0.75, shininess: 160, specular: '#ffffff'}), SHARDS.most);
    this.shardMesh.frustumCulled = false;
    this.shardMesh.count = 0;
    this.group.add(this.shardMesh);
  }

  /** Shows a pane, or takes it away. */
  setPane(k, whole) {
    const p = this.panes[k];
    const size = whole ? new THREE.Vector3(p.w, p.h, 1) : new THREE.Vector3(0, 0, 0);
    this.glass.setMatrixAt(k, new THREE.Matrix4().compose(p.at, p.q, size));
    this.glass.instanceMatrix.needsUpdate = true;
  }

  /**
   * Breaks the glass karts go through, telling each with a glass event,
   * flies the shards and mends the panes in time.
   * @param {number} dt
   * @param {!Array<!Object>} karts
   */
  update(dt, karts) {
    this.ripples.offset.x += dt * 0.05;
    this.ripples.offset.y += dt * 0.03;
    for (const k of karts) this.crash(k);
    this.panes.forEach((p, k) => {
      if (p.broken <= 0) return;
      p.broken -= dt;
      if (p.broken <= 0) this.setPane(k, true);
    });
    this.flyShards(dt);
  }

  /** Breaks whatever glass a kart has just gone through. */
  crash(k) {
    const last = this.before.get(k);
    this.before.set(k, [k.x, k.y, k.z]);
    if (!last || Math.abs(k.x - this.sky.x) > 160 || Math.abs(k.z - this.sky.z) > 160) return;
    const roof = this.roof + 0.35;
    const through = last[1] > roof && k.y <= roof && this.inside(k.x, k.z);
    const n = this.line.length;
    const [wx, wz] = this.line.at(n, 0);
    const i = this.line.from + n;
    const past = (x, z) => (x - wx) * this.line.track.tx[i] + (z - wz) * this.line.track.tz[i];
    const out = past(last[0], last[2]) < 0 && past(k.x, k.z) >= 0 && Math.hypot(k.x - wx, k.z - wz) < WINDOW.half + 1;
    if (!through && !out) return;
    let hit = false;
    this.panes.forEach((p, at) => {
      if (p.broken > 0 || (at >= this.roofPanes) !== out) return;
      // A pane counts as near by its nearest edge, not its middle.
      if (Math.hypot(p.at.x - k.x, p.at.z - k.z) > BREAK.reach) return;
      hit = true;
      p.broken = BREAK.mend;
      this.setPane(at, false);
      for (let m = 0; m < SHARDS.per; m++) this.throwShard(p, k);
    });
    if (hit) k.events.push('glass');
  }

  /** Throws a shard off a pane, carried along with the kart that broke it. */
  throwShard(p, k) {
    if (this.shards.length >= SHARDS.most) this.shards.shift();
    const at = p.at.clone().add(new THREE.Vector3((Math.random() - 0.5) * p.w, 0, (Math.random() - 0.5) * p.w));
    this.shards.push({at, v: new THREE.Vector3(k.vx * (0.5 + Math.random() * 0.6) + (Math.random() - 0.5) * 9,
        k.vy * 0.7 + Math.random() * 7, k.vz * (0.5 + Math.random() * 0.6) + (Math.random() - 0.5) * 9),
    spin: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), size: 0.5 + Math.random() * 1.3,
    life: SHARDS.life});
  }

  /** Moves the shards in the air. */
  flyShards(dt) {
    if (!this.shards.length && !this.shardMesh.count) return;
    this.shards = this.shards.filter((s) => (s.life -= dt) > 0);
    const [m, q] = [new THREE.Matrix4(), new THREE.Quaternion()];
    this.shards.forEach((s, n) => {
      s.v.y -= 16 * dt;
      s.at.addScaledVector(s.v, dt);
      s.spin.x += 9 * dt;
      s.spin.y += 7 * dt;
      m.compose(s.at, q.setFromEuler(s.spin), new THREE.Vector3(s.size, s.size * 0.25, s.size));
      this.shardMesh.setMatrixAt(n, m);
    });
    this.shardMesh.count = this.shards.length;
    this.shardMesh.instanceMatrix.needsUpdate = true;
  }
}

/** @return {!THREE.BufferGeometry} A level polygon with a hole in it. */
function slab(ring, hole, y, tile) {
  const outer = ring.map(([x, z]) => new THREE.Vector2(x, z));
  const inner = hole.map(([x, z]) => new THREE.Vector2(x, z));
  if (THREE.ShapeUtils.isClockWise(outer)) outer.reverse();
  if (!THREE.ShapeUtils.isClockWise(inner)) inner.reverse();
  const all = [...outer, ...inner];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap((p) => [p.x, y, p.y]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(all.flatMap((p) => [p.x / tile, p.y / tile]), 2));
  g.setIndex(THREE.ShapeUtils.triangulateShape(outer, [inner]).flat());
  g.computeVertexNormals();
  return g;
}

/** @return {!THREE.CanvasTexture} Small blue tiles, lighter toward the top. */
function tileTexture() {
  return painted(128, 128, (g) => {
    const fill = g.createLinearGradient(0, 0, 0, 128);
    fill.addColorStop(0, '#7fd6ee');
    fill.addColorStop(1, '#2a8fc4');
    g.fillStyle = fill;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (let k = 0; k < 128; k += 16) {
      g.fillRect(k, 0, 1.5, 128);
      g.fillRect(0, k, 128, 1.5);
    }
    g.fillStyle = '#12355c';
    g.fillRect(0, 0, 128, 12);
  });
}

/** @return {!THREE.CanvasTexture} The bottom: pale tiles, dark lane lines along u, and WASHU across them. */
function laneTexture() {
  return painted(512, 512, (g) => {
    g.fillStyle = '#54bfe0';
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = 'rgba(255, 255, 255, 0.22)';
    for (let k = 0; k < 512; k += 32) {
      g.fillRect(k, 0, 2, 512);
      g.fillRect(0, k, 512, 2);
    }
    g.fillStyle = '#143a66';
    for (let lane = 0; lane < 5; lane++) g.fillRect(0, 512 * (lane + 0.5) / 5 - 7, 512, 14);
    g.fillStyle = 'rgba(255, 255, 255, 0.9)';
    g.beginPath();
    g.moveTo(230, 206);
    g.lineTo(300, 256);
    g.lineTo(230, 306);
    g.lineTo(230, 276);
    g.lineTo(262, 256);
    g.lineTo(230, 236);
    g.fill();
  });
}

/** @return {!THREE.CanvasTexture} The hall's ceiling: pale panels between steel beams. */
function ceilingTexture() {
  return painted(64, 64, (g) => {
    g.fillStyle = '#b9c3c9';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#8a979f';
    g.fillRect(0, 0, 64, 7);
    g.fillRect(0, 0, 7, 64);
  });
}

/** @return {!THREE.CanvasTexture} The poolside's pale nonslip tiles. */
function deckTexture() {
  return painted(64, 64, (g) => {
    g.fillStyle = '#d5dade';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(90, 110, 125, 0.35)';
    for (let k = 0; k < 64; k += 16) {
      g.fillRect(k, 0, 1, 64);
      g.fillRect(0, k, 64, 1);
    }
  });
}

/** @return {!THREE.CanvasTexture} Red and white floats on a rope. */
function ropeTexture() {
  return painted(64, 4, (g) => {
    g.fillStyle = '#c8121a';
    g.fillRect(0, 0, 32, 4);
    g.fillStyle = '#ffffff';
    g.fillRect(32, 0, 32, 4);
  });
}

/** @return {!THREE.CanvasTexture} The water's surface: a net of light over blue. */
function waterTexture() {
  return painted(256, 256, (g) => {
    g.fillStyle = '#2fa3d6';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(235, 252, 255, 0.75)';
    g.lineWidth = 3;
    // Wavy lines that meet themselves at the edges, so the texture tiles.
    for (let row = 0; row < 8; row++) {
      for (const flip of [false, true]) {
        g.beginPath();
        for (let x = 0; x <= 256; x += 4) {
          const y = row * 32 + 16 + Math.sin(x / 256 * Math.PI * 2 * 4 + row * 1.7) * 13;
          if (flip) g.lineTo(y, x);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
  });
}
