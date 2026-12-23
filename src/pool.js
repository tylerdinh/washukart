/**
 * @fileoverview The pool in Sumers Recreation Center, driven through on the
 * Campus Loop like a lap: karts drop in through a glass roof that shatters
 * round them, drive the length of its lanes, turn at the far end, and come
 * back up a ramp out of the water and through a window.
 */

import * as THREE from 'three';
import {painted} from './corridor.js';
import {glassPaneTexture} from './textures.js';

/** How deep the water is, and how far the poolside stands above it, in meters. */
const WATER = 5.5;
const POOLSIDE = 0.3;
/**
 * The pool, in meters along its lanes from where karts splash down and across
 * from their middle: eight straight lanes from the starting blocks to the
 * turn, an open basin past them to turn in, and the way back to the window,
 * narrower, up a ramp.
 */
const LANES = {count: 8, start: -49, end: 78, half: 9.2};
const BASIN = 110.8;
const BACK = {half: 6.7, lanes: 5};
/**
 * The ramp out: its length, how far it ends above the water, and how fast it
 * throws karts upward, at least, in m/s, with the hoops along their flight.
 */
const RAMP = {length: 21, over: 2.4, climb: 10.5, hoops: 2};
/** The window out: how high it is, and half its width. */
const WINDOW = {height: 5.8, half: 7.2};
/** Rails that funnel karts on the ramp in through the window: how far back they start, and their half gap, height and top. */
const GUIDES = {length: 9, half: 5.8, height: 0.7, top: 6};
/** How far inside the window a camera starts ducking under its top, in meters. */
const DOORWAY = 12;
/** The glass roof: where it starts along the lanes, its length, half its width and its panes' size. */
const SKYLIGHT = {start: -46, length: 72, half: 12, pane: 4};
/** Panes break within this many meters of a kart, and are whole again after this many seconds. */
const BREAK = {reach: 5, mend: 9};
/** Shards a broken pane throws, how many can fly at once, and how long each lasts. */
const SHARDS = {per: 9, most: 220, life: 1.5};
/** The strings of backstroke flags: where along the lanes, and how high over the poolside. */
const FLAGS = {at: [-39, 68], height: 2.3};
/** Where the lanes' numbers are painted on the bottom. */
const NUMBERS = 12;

export class Pool {
  /**
   * @param {!Object} track The campus route, with its marks.
   * @param {!Object} building The recreation center, from campus.json.
   * @param {function(number, number): number} groundAt
   */
  constructor(track, building, groundAt) {
    this.building = building;
    this.track = track;
    const {splash, lane, poolOut} = track.at;
    const [dx, dz] = [track.x[lane] - track.x[splash], track.z[lane] - track.z[splash]];
    const d = Math.hypot(dx, dz);
    /** Where the lanes are measured from, and the way they run. */
    this.origin = {x: track.x[splash], z: track.z[splash], dx: dx / d, dz: dz / d};
    const ring = building.p;
    const xs = ring.filter((_, i) => i % 2 === 0);
    const zs = ring.filter((_, i) => i % 2 === 1);
    this.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    /** How far along and across the window out is: in the wall itself, near the route's own sample there. */
    this.exit = this.locate(track.x[poolOut], track.z[poolOut]);
    this.exit.along += 4;
    while (this.inside(...this.at(this.exit.along, this.exit.across))) this.exit.along -= 0.02;
    const {start, end, half} = LANES;
    const [near, far] = [this.exit.across - BACK.half, this.exit.across + BACK.half];
    /** @type {!Array<!Array<number>>} The water, as [from, to, left, right] rectangles along and across. */
    this.parts = [[start, end, -half, half], [end, BASIN, -half, far], [this.exit.along + 0.3, end, near, far]];
    /** @type {!Array<!Array<number>>} Its outline, from one side of the window round to the other. */
    this.outline = [[this.exit.along + 0.3, near], [end, near], [end, half], [start, half], [start, -half], [BASIN, -half],
      [BASIN, far], [this.exit.along + 0.3, far]];

    const grounds = [];
    for (let i = 0; i < ring.length; i += 2) grounds.push(groundAt(ring[i], ring[i + 1]));
    /** The roof's height, as every building's is measured. */
    this.roof = Math.max(grounds.reduce((a, g) => a + g, 0) / grounds.length + building.h, Math.max(...grounds) + 3);
    let bottom = -Infinity;
    for (const [a0, a1, c0, c1] of this.parts) {
      for (let u = 0; u <= 1; u += 0.1) {
        for (let v = 0; v <= 1; v += 0.25) bottom = Math.max(bottom, groundAt(...this.at(a0 + (a1 - a0) * u, c0 + (c1 - c0) * v)));
      }
    }
    this.bottom = bottom + 0.2;
    this.water = this.bottom + WATER;
    this.deck = this.water + POOLSIDE;
    this.group = new THREE.Group();
    /** @type {!Array<!Object>} Every pane of glass, in the roof and the window. */
    this.panes = [];
    /** @type {!WeakMap<!Object, !Array<number>>} Where each kart was a step ago, to tell when it goes through glass. */
    this.before = new WeakMap();
    this.shards = [];
  }

  /** @return {{along: number, across: number}} A point in meters along the lanes and across them, to the right. */
  locate(x, z) {
    const {x: ox, z: oz, dx, dz} = this.origin;
    return {along: (x - ox) * dx + (z - oz) * dz, across: -(x - ox) * dz + (z - oz) * dx};
  }

  /** @return {!Array<number>} The [x, z] of a point along the lanes and across them. */
  at(along, across) {
    const {x, z, dx, dz} = this.origin;
    return [x + dx * along - dz * across, z + dz * along + dx * across];
  }

  /** @return {!Array<!Array<number>>} The opening in the roof, as [x, z] corners. */
  get opening() {
    const {start, length, half} = SKYLIGHT;
    return [[start, -half], [start + length, -half], [start + length, half], [start, half]].map((p) => this.at(...p));
  }

  /** The window it leaves by: a line through it, for the wall, with its sill, its head and half its width. */
  get window() {
    const {along, across} = this.exit;
    return {p: [...this.at(along + 5, across), ...this.at(along - 5, across)], sill: this.deck, head: this.deck + WINDOW.height,
      half: WINDOW.half};
  }

  /** @return {boolean} Whether (x, z) is inside the building. */
  inside(x, z) {
    const [x0, z0, x1, z1] = this.box;
    if (!(x >= x0 && x <= x1 && z >= z0 && z <= z1)) return false;
    const p = this.building.p;
    let inside = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if ((p[i + 1] > z) !== (p[j + 1] > z) &&
          x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    }
    return inside;
  }

  /** @return {number} The bottom's height at a point in the pool, up the ramp on the way out. */
  floor(along, across) {
    if (across < this.exit.across - BACK.half) return this.bottom;
    const u = Math.max(0, Math.min(1, (this.exit.along + RAMP.length - along) / RAMP.length));
    return this.bottom + (WATER + RAMP.over) * u * (0.8 + 0.2 * u);
  }

  /** @return {?number} The bottom's height at (x, z), or null out of the pool. */
  bottomAt(x, z) {
    const {along, across} = this.locate(x, z);
    const wet = this.parts.some(([a0, a1, c0, c1]) => along >= a0 && along <= a1 && across >= c0 && across <= c1);
    return wet ? this.floor(along, across) : null;
  }

  /** @return {?number} The height of the poolside or the pool's bottom at (x, z), or null outside. */
  heightAt(x, z) {
    return this.inside(x, z) ? this.bottomAt(x, z) ?? this.deck : null;
  }

  /** @return {?number} The water's surface over (x, z), or null where there's none. */
  waterAt(x, z) {
    const bottom = this.inside(x, z) ? this.bottomAt(x, z) : null;
    return bottom !== null && bottom < this.water ? this.water : null;
  }

  /**
   * @param {number} x
   * @param {number} z
   * @param {number} y The height of the kart being followed.
   * @return {number} How high a camera at (x, z) can go while it's in the hall: the ceiling, or the top of the window
   *     as it follows a kart out. Infinity outside, or over the roof.
   */
  ceilingAt(x, z, y) {
    if (y > this.roof || !this.inside(x, z)) return Infinity;
    const {along, across} = this.locate(x, z);
    const leaving = Math.abs(across - this.exit.across) < WINDOW.half + 2 && along < this.exit.along + DOORWAY;
    return leaving ? this.deck + WINDOW.height : this.roof - 0.4;
  }

  /** Sends karts off the ramp on a steered flight out of the window, to where the road is ready for them. */
  launch(skyway) {
    const t = this.track;
    const [a, b] = [t.at.poolOut, t.at.touchdown];
    const start = new THREE.Vector3(t.x[a], this.floor(this.exit.along, this.exit.across), t.z[a]);
    skyway.addFlight(a, b, start, skyway.landing(t.x[b], t.z[b]), RAMP.climb, RAMP.hoops);
  }

  /**
   * Builds the model and its walls.
   * @param {!Object} walls Collision.
   */
  build(walls) {
    const add = (...meshes) => this.group.add(...meshes);
    const basic = (options) => new THREE.MeshBasicMaterial({side: THREE.DoubleSide, ...options});
    const {start, end, half, count} = LANES;
    const {along: out, across: middle} = this.exit;
    const [near, far] = [middle - BACK.half, middle + BACK.half];
    const flat = () => this.bottom;

    // The bottom: the lanes, the basin they open into, and the way back up the ramp.
    add(this.sheet(start, end, -half, half, flat, basic({map: laneTexture(count)}), 14));
    add(this.sheet(end, BASIN, -half, far, flat, basic({map: basinTexture()}), 8, 8));
    const slope = (a) => this.floor(a, middle);
    add(this.sheet(out - 0.02, end, near, far, slope, basic({map: laneTexture(BACK.lanes, true)}), 14));
    const numbers = basic({map: paintedNumbers(count), transparent: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -4});
    add(this.sheet(NUMBERS, NUMBERS + 3.4, -half, half, () => this.bottom + 0.02, numbers));

    const tiles = basic({map: tileTexture()});
    this.outline.forEach(([a0, c0], k) => {
      const next = this.outline[k + 1];
      if (!next) return;
      add(this.upright([a0, c0], next, this.bottom, this.deck, tiles, 5.8));
      walls.add(...this.at(a0, c0), ...this.at(...next), this.deck - 0.2, -Infinity);
    });
    // Which way to turn, on the far wall.
    add(this.upright([BASIN - 0.05, -half + 1], [BASIN - 0.05, middle - 9], this.bottom + 1.2, this.bottom + 3.4,
        basic({map: turnTexture()}), 5));

    // The poolside, with the pool cut out of it, and the ceiling over it all.
    const ring = [];
    for (let i = 0; i < this.building.p.length; i += 2) ring.push([this.building.p[i], this.building.p[i + 1]]);
    add(new THREE.Mesh(slab(ring, this.outline.map((p) => this.at(...p)), this.deck, 3), basic({map: deckTexture(), color: '#e9edf0'})));
    add(new THREE.Mesh(slab(ring, this.opening, this.roof - 0.4, 4), basic({map: ceilingTexture()})));

    this.ripples = waterTexture();
    const surface = basic({map: this.ripples, transparent: true, opacity: 0.62, depthWrite: false});
    // Up to where the ramp comes out of it.
    let shore = out;
    while (slope(shore) > this.water) shore += 0.1;
    for (const [a0, a1, c0, c1] of [this.parts[0], this.parts[1], [shore - 0.5, end, near, far]]) {
      const sheet = this.sheet(a0, a1, c0, c1, () => this.water, surface, 9, 9);
      sheet.renderOrder = 12;
      add(sheet);
    }
    this.lanes();
    this.blocks();
    this.roofAndWindow();
    const [l, r] = [this.at(out, middle - WINDOW.half), this.at(out, middle + WINDOW.half)];
    walls.add(...l, ...r, this.deck - 0.6);
    // The ramp is as wide as the window, so without these its edges lead into the wall beside it.
    const lip = this.floor(out, middle);
    for (const side of [-1, 1]) {
      const [p, q] = [[out + GUIDES.length, middle + side * BACK.half], [out + 0.1, middle + side * GUIDES.half]];
      walls.add(...this.at(...p), ...this.at(...q), lip + GUIDES.top, -Infinity);
      add(this.upright(p, q, lip, lip + GUIDES.height, basic({map: turnTexture()}), 5));
    }
  }

  /**
   * A sheet level across the lanes, whose height may change along them.
   * @param {number} a0 Where it runs from and to, along and across.
   * @param {number} a1
   * @param {number} c0
   * @param {number} c1
   * @param {function(number): number} y Its height at each point along.
   * @param {!THREE.Material} material
   * @param {number=} along Meters per texture tile along it, or 0 to fit one tile to it.
   * @param {number=} across The same across it.
   * @return {!THREE.Mesh}
   */
  sheet(a0, a1, c0, c1, y, material, along = 0, across = 0) {
    const pos = [];
    const uv = [];
    const steps = Math.max(1, Math.round((a1 - a0) / 2));
    const corner = (a, c) => {
      const [x, z] = this.at(a, c);
      return [x, y(a), z, along ? a / along : (a - a0) / (a1 - a0), across ? c / across : (c1 - c) / (c1 - c0)];
    };
    for (let k = 0; k < steps; k++) {
      const [p, q] = [a0 + (a1 - a0) * k / steps, a0 + (a1 - a0) * (k + 1) / steps];
      const quad = [corner(p, c0), corner(q, c0), corner(q, c1), corner(p, c1)];
      for (const n of [0, 1, 2, 0, 2, 3]) {
        pos.push(...quad[n].slice(0, 3));
        uv.push(...quad[n].slice(3));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return new THREE.Mesh(g, material);
  }

  /** @return {!THREE.Mesh} A wall between two [along, across] points, its texture tile meters long and as high as it is. */
  upright(p, q, y0, y1, material, tile) {
    const [[ax, az], [bx, bz]] = [this.at(...p), this.at(...q)];
    const u = Math.hypot(bx - ax, bz - az) / tile;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(
        [ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, u, 0, u, 1, 0, 0, u, 1, 0, 1], 2));
    return new THREE.Mesh(g, material);
  }

  /** Strings the lane ropes along the water and the backstroke flags over it, and sets lights along its walls. */
  lanes() {
    const rope = new THREE.MeshBasicMaterial({map: ropeTexture(), side: THREE.DoubleSide});
    const {start, end, half, count} = LANES;
    const {along: out, across: middle} = this.exit;
    const string = (a0, a1, c) => {
      const top = () => this.water + 0.05;
      this.group.add(this.sheet(a0, a1, c - 0.11, c + 0.11, top, rope, 2));
      this.group.add(this.upright([a0, c], [a1, c], this.water - 0.1, this.water + 0.14, rope, 2));
    };
    for (let k = 1; k < count; k++) string(start, end - 2, -half + 2 * half * k / count);
    for (let k = 1; k < BACK.lanes; k++) {
      string(out + RAMP.length + 1, end - 2, middle - BACK.half + 2 * BACK.half * k / BACK.lanes);
    }

    const flags = new THREE.MeshBasicMaterial({map: flagTexture(), transparent: true, side: THREE.DoubleSide, alphaTest: 0.4});
    const pole = new THREE.MeshLambertMaterial({color: '#d9dde3'});
    for (const a of FLAGS.at) {
      const y = this.deck + FLAGS.height;
      this.group.add(this.upright([a, -half - 0.8], [a, half + 0.8], y - 0.7, y, flags, 4));
      for (const c of [-half - 0.8, half + 0.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, FLAGS.height, 8), pole);
        const [x, z] = this.at(a, c);
        post.position.set(x, this.deck + FLAGS.height / 2, z);
        this.group.add(post);
      }
    }

    const lamp = new THREE.MeshBasicMaterial({color: '#e8fbff', side: THREE.DoubleSide});
    const disc = new THREE.CircleGeometry(0.32, 16);
    for (let a = start + 8; a < end; a += 14) {
      for (const side of [-1, 1]) {
        const mesh = new THREE.Mesh(disc, lamp);
        const [x, z] = this.at(a, side * (half - 0.06));
        const [ix, iz] = this.at(a, 0);
        mesh.position.set(x, this.bottom + 2.4, z);
        mesh.lookAt(ix, this.bottom + 2.4, iz);
        this.group.add(mesh);
      }
    }
  }

  /** Stands a numbered starting block at the head of each lane. */
  blocks() {
    const {start, half, count} = LANES;
    const white = new THREE.MeshLambertMaterial({color: '#f3f5f7'});
    const heading = -Math.atan2(this.origin.dz, this.origin.dx);
    const texture = numberTexture(count);
    for (let k = 0; k < count; k++) {
      const [x, z] = this.at(start - 0.9, -half + 2 * half * (k + 0.5) / count);
      const map = texture.clone();
      map.repeat.x = 1 / count;
      map.offset.x = k / count;
      const face = new THREE.MeshBasicMaterial({map});
      const block = new THREE.Mesh(new THREE.BoxGeometry(1, 0.75, 1), [white, face, white, white, white, white]);
      block.position.set(x, this.deck + 0.37, z);
      block.rotation.y = heading;
      this.group.add(block);
    }
  }

  /** Glazes the roof over the pool and the window out of it, pane by pane. */
  roofAndWindow() {
    const {start, length, half: wide, pane} = SKYLIGHT;
    const [rows, cols] = [Math.round(length / pane), Math.round(wide * 2 / pane)];
    const [l, w] = [length / rows, wide * 2 / cols];
    const heading = Math.atan2(this.origin.dz, this.origin.dx);
    const level = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, -heading, 'YXZ'));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const [x, z] = this.at(start + (r + 0.5) * l, (c + 0.5) * w - wide);
        this.panes.push({at: new THREE.Vector3(x, this.roof + 0.35, z), q: level, w: l, h: w, broken: 0});
      }
    }
    this.roofPanes = this.panes.length;
    const {sill, head, half} = this.window;
    const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -heading + Math.PI / 2, 0));
    for (let c = 0; c < 5; c++) {
      const [x, z] = this.at(this.exit.along, this.exit.across + (c + 0.5) * half * 2 / 5 - half);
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
    if (!last || !(Math.abs(k.x - this.origin.x) < 160 && Math.abs(k.z - this.origin.z) < 160)) return;
    const roof = this.roof + 0.35;
    const through = last[1] > roof && k.y <= roof && this.inside(k.x, k.z);
    const [was, is] = [this.locate(last[0], last[2]), this.locate(k.x, k.z)];
    const out = was.along > this.exit.along && is.along <= this.exit.along &&
        Math.abs(is.across - this.exit.across) < WINDOW.half + 1;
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

/** Paints pale pool tiles over a square canvas. */
function tiled(g, size, color = '#54bfe0') {
  g.fillStyle = color;
  g.fillRect(0, 0, size, size);
  g.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let k = 0; k < size; k += size / 16) {
    g.fillRect(k, 0, 2, size);
    g.fillRect(0, k, size, 2);
  }
}

/**
 * @param {number} count
 * @param {boolean=} back Whether they're swum the other way, against u.
 * @return {!THREE.CanvasTexture} The bottom under the lanes: a dark line down
 *     the middle of each, along u, and arrows showing the way.
 */
function laneTexture(count, back = false) {
  return painted(1024, 1024, (g) => {
    tiled(g, 1024);
    const lane = 1024 / count;
    g.fillStyle = '#143a66';
    for (let k = 0; k < count; k++) g.fillRect(0, lane * (k + 0.5) - lane * 0.09, 1024, lane * 0.18);
    g.fillStyle = 'rgba(255, 255, 255, 0.92)';
    const way = back ? -1 : 1;
    for (const v of [512 - lane / 2, 512 + lane / 2]) {
      g.beginPath();
      for (const [n, [x, y]] of [[-60, -0.36], [20, -0.36], [90, 0], [20, 0.36], [-60, 0.36], [10, 0]].entries()) {
        g[n ? 'lineTo' : 'moveTo'](512 + x * way, v + y * lane);
      }
      g.fill();
    }
  });
}

/** @return {!THREE.CanvasTexture} The turning basin's plain tiles. */
function basinTexture() {
  return painted(512, 512, (g) => tiled(g, 512, '#4db6da'));
}

/** @return {!THREE.CanvasTexture} The lanes' numbers side by side, white on WashU red, for the starting blocks. */
function numberTexture(count) {
  return painted(128 * count, 128, (g) => {
    g.fillStyle = '#a51417';
    g.fillRect(0, 0, 128 * count, 128);
    g.fillStyle = '#ffffff';
    g.font = '900 112px Saira, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let k = 0; k < count; k++) g.fillText(String(k + 1), 128 * k + 64, 70);
  });
}

/** @return {!THREE.CanvasTexture} The lanes' numbers for the bottom, a column of them across the lanes, read facing along u. */
function paintedNumbers(count) {
  return painted(128, 128 * count, (g) => {
    g.fillStyle = 'rgba(255, 255, 255, 0.95)';
    g.font = '900 120px Saira, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let k = 0; k < count; k++) {
      g.save();
      g.translate(64, 128 * k + 64);
      g.rotate(Math.PI / 2);
      g.fillText(String(k + 1), 0, 6);
      g.restore();
    }
  });
}

/** @return {!THREE.CanvasTexture} Yellow and black arrows along u. */
function turnTexture() {
  return painted(128, 64, (g) => {
    g.fillStyle = '#1b1b1d';
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = '#ffd21f';
    g.beginPath();
    for (const [n, [x, y]] of [[24, 6], [64, 6], [100, 32], [64, 58], [24, 58], [60, 32]].entries()) g[n ? 'lineTo' : 'moveTo'](x, y);
    g.fill();
  });
}

/** @return {!THREE.CanvasTexture} Pennants in WashU red and green, hanging point down. */
function flagTexture() {
  return painted(256, 48, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 4);
    for (let k = 0; k < 8; k++) {
      g.fillStyle = ['#a51417', '#ffffff', '#0f6b4a', '#ffffff'][k % 4];
      g.beginPath();
      g.moveTo(k * 32 + 3, 2);
      g.lineTo(k * 32 + 29, 2);
      g.lineTo(k * 32 + 16, 46);
      g.fill();
    }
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
