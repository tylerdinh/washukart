/**
 * @fileoverview The race course laid over the campus: a painted track with
 * rumble-strip curbs along the route, barriers along its edges with gaps
 * where the shortcuts leave, arrow boards at the corners, boost pads, jump
 * ramps, grind rails, dirt tracks across the shortcuts behind barricades
 * that only a boosting kart can smash, and the start and finish gantry.
 * Its barriers, ramps and surface only count while it's shown, so free
 * driving still has the run of the campus.
 */

import * as THREE from 'three';
import {halfWidths, nearTrack} from './race.js';
import {asphaltTexture} from './textures.js';
import {Surface} from './world.js';

/** How high each layer of the course sits above the ground, in meters. */
const LIFT = {dirt: 0.115, track: 0.12, line: 0.125, pad: 0.13};
const CURB_WIDTH = 0.9;
const EDGE_LINE = 0.25;
/** How far outside the track's edge the barriers stand. */
const BARRIER_OFFSET = 1.6;
const DIRT_HALF = 2.4;
/** A boost pad's half length and half width, and how long its boost lasts. */
const PAD = {halfLength: 1.6, halfWidth: 1.2, boost: 1.1};
/** A ramp's length, lip height, half width and the bevel down its sides. */
const RAMP = {length: 5, height: 1.2, halfWidth: 1.7, bevel: 0.8};
/** Samples of route before a ramp where its boost pad sits. */
const PAD_BEFORE_RAMP = 7;
/** Item box rows per lap. */
const ITEM_ROWS = 5;
/**
 * A grind rail: its length, the height a kart rides it at, how far either
 * side of it a kart still rides it, the run up at its start, gentle enough
 * not to throw a kart at full boost into the air, and the bevel down the
 * run up's sides.
 */
const RAIL = {length: 24, height: 0.55, reach: 0.8, ramp: 7, bevel: 0.8};
/**
 * A barricade of boxes across a shortcut: its half width and depth, the
 * speed a boosting kart must reach to smash it, and how long until it's
 * stacked again.
 */
const BARRICADE = {halfWidth: 3.2, depth: 0.9, smash: 24, restack: 8};
/** A kart's radius, for barricade hits. */
const KART_RADIUS = 1.1;

/** The race course. */
export class Course {
  /**
   * @param {!Object} track The route, from buildTrack, with its clearance.
   * @param {!Object} world The campus, from buildWorld.
   */
  constructor(track, world) {
    this.track = track;
    this.world = world;
    this.group = new THREE.Group();
    this.half = halfWidths(track);
    track.half = this.half;
    /** Whether a point is on the track or its curbs, anywhere round the lap. */
    this.onCourse = nearTrack(track, this.half, BARRIER_OFFSET - 0.2);
    this.pads = [];
    this.padTexture = padTexture();
    /** When each kart last took a boost pad, so one pad gives one boost. */
    this.padTimes = new Map();
    this.time = 0;

    // Shortcuts first, so the track wins where the two meet.
    this.layShortcuts();
    this.paveTrack();
    this.addBarriers();
    this.addCornerBoards();
    this.addBoostsAndRamps();
    this.rails = [];
    this.addRails();
    this.barricades = [];
    this.addBarricades();
    this.itemRows = this.chooseItemRows();
    this.group.add(gantry(track, world));
    this.show(false);
  }

  /**
   * Shows or hides the course, and turns its barriers, ramps and surface on
   * or off with it.
   * @param {boolean} on
   */
  show(on) {
    this.group.visible = on;
    this.world.setCourse(on);
  }

  /**
   * A line beside the route, offset sideways from the middle. Where a tight
   * turn would fold it back on itself, it holds still until the turn passes.
   * @param {number} side 1 for the left edge, -1 for the right.
   * @param {function(number): number} offset Meters from the middle at each sample.
   * @return {!Array<!Array<number>>} [x, z] at each sample.
   */
  edge(side, offset) {
    const t = this.track;
    const out = [];
    for (let i = 0; i < t.count; i++) {
      const d = offset(i) * side;
      const p = [t.x[i] + t.tz[i] * d, t.z[i] - t.tx[i] * d];
      const prev = out[i - 1];
      if (prev && (p[0] - prev[0]) * t.tx[i] + (p[1] - prev[1]) * t.tz[i] < 0.05) out.push(prev);
      else out.push(p);
    }
    return out;
  }

  /**
   * Quads between two lines along the whole loop, with texture coordinates
   * running along the route.
   * @param {!Array<!Array<number>>} a
   * @param {!Array<!Array<number>>} b
   * @param {number} along Meters per texture tile along the route.
   * @param {function(number): !Array<number>} across Texture v at a and at b for each sample.
   * @return {!Array<!Array<!Array<number>>>}
   */
  strip(a, b, along, across) {
    const t = this.track;
    const quads = [];
    for (let i = 0; i < t.count; i++) {
      const j = (i + 1) % t.count;
      const [u0, u1] = [i * t.step / along, (i + 1) * t.step / along];
      const [va0, vb0] = across(i);
      const [va1, vb1] = across(j);
      quads.push([[...a[i], u0, va0], [...a[j], u1, va1], [...b[j], u1, vb1], [...b[i], u0, vb0]]);
    }
    return quads;
  }

  /** Lays the track surface, its edge lines and the curbs, and makes it all fast going. */
  paveTrack() {
    const h = (i) => this.half[i];
    const left = this.edge(1, h);
    const right = this.edge(-1, h);
    const surface = this.strip(left, right, 9, (i) => [0, this.half[i] * 2 / 9]);
    const asphalt = asphaltTexture();
    // Lighter and cooler than the campus roads, so the track stands out from them.
    this.lay(surface, LIFT.track, new THREE.MeshLambertMaterial({map: asphalt, color: new THREE.Color(1.35, 1.38, 1.5)}), 7);

    const lines = [];
    const curbs = [];
    for (const side of [1, -1]) {
      const edge = side > 0 ? left : right;
      lines.push(...this.strip(edge, this.edge(side, (i) => h(i) - EDGE_LINE), 4, () => [0, 1]));
      curbs.push(...this.strip(edge, this.edge(side, (i) => h(i) + CURB_WIDTH), 3, () => [0, 1]));
    }
    this.lay(lines, LIFT.line, new THREE.MeshLambertMaterial({color: '#f1f1ec'}), 8);
    this.lay(curbs, LIFT.track, new THREE.MeshLambertMaterial({map: curbTexture()}), 7);
    this.world.paveCourse([...surface, ...curbs], Surface.ROAD);
  }

  /**
   * Adds a mesh of polygons laid on the ground.
   * @param {!Array<!Array<!Array<number>>>} polys
   * @param {number} lift
   * @param {!THREE.Material} material
   * @param {number} order Draw order among the ground's layers.
   * @param {boolean=} overSteps Whether it runs over stair treads, or under them.
   * @return {!THREE.Mesh}
   */
  lay(polys, lift, material, order, overSteps = false) {
    Object.assign(material, {polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 * order});
    const mesh = new THREE.Mesh(this.world.layOn(polys, lift, overSteps), material);
    mesh.renderOrder = order;
    this.group.add(mesh);
    return mesh;
  }

  /** Lays a dirt track along each shortcut, as slow as grass, so it pays off only with a boost. */
  layShortcuts() {
    const dirt = [];
    for (const cut of this.track.shortcuts) {
      const len = Math.hypot(cut.bx - cut.ax, cut.bz - cut.az);
      const [ux, uz] = [(cut.bx - cut.ax) / len, (cut.bz - cut.az) / len];
      const [nx, nz] = [uz * DIRT_HALF, -ux * DIRT_HALF];
      dirt.push([[cut.ax + nx, cut.az + nz, 0, 0], [cut.bx + nx, cut.bz + nz, len / 6, 0],
        [cut.bx - nx, cut.bz - nz, len / 6, 1], [cut.ax - nx, cut.az - nz, 0, 1]]);
    }
    this.lay(dirt, LIFT.dirt, new THREE.MeshLambertMaterial({map: dirtTexture()}), 6);
    this.world.paveCourse(dirt, Surface.GRASS);
  }

  /**
   * @param {number} i A route sample.
   * @param {number} gap How many samples either side.
   * @return {?number} Which side (1 left, -1 right) a shortcut leaves or
   *     rejoins the route near sample i, or null if none does.
   */
  shortcutSide(i, gap) {
    const t = this.track;
    for (const cut of t.shortcuts) {
      for (const end of [cut.from, cut.to]) {
        const d = Math.abs(((i - end) % t.count + t.count + t.count / 2) % t.count - t.count / 2);
        if (d > gap) continue;
        const [dx, dz] = [cut.bx - cut.ax, cut.bz - cut.az];
        return dx * t.tz[end] - dz * t.tx[end] > 0 ? 1 : -1;
      }
    }
    return null;
  }

  /**
   * Low striped barriers just outside the curbs, except where walls already
   * line the route, where a shortcut leaves or rejoins it, and wherever one
   * would stand on the track: inside tight turns, and where another part of
   * the course runs close by.
   */
  addBarriers() {
    const t = this.track;
    const spots = [];
    for (const side of [1, -1]) {
      let run = [];
      for (let i = 0; i <= t.count; i++) {
        const k = i % t.count;
        const d = (this.half[k] + BARRIER_OFFSET) * side;
        const [x, z] = [t.x[k] + t.tz[k] * d, t.z[k] - t.tx[k] * d];
        const walled = t.clearance[k] < this.half[k] + BARRIER_OFFSET + 0.8;
        const last = run[run.length - 1];
        const jump = last && Math.hypot(x - last[0], z - last[1]) > t.step * 2.5;
        const open = !walled && this.shortcutSide(k, 9) !== side && !this.onCourse(x, z) && !jump;
        if (open && i < t.count) run.push([x, z]);
        if (!open || i === t.count) {
          for (let r = 2; r < run.length; r += 2) {
            const [a, b] = [run[r - 2], run[r]];
            if (!this.onCourse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) spots.push([a, b]);
          }
          run = open ? [[x, z]] : [];
        }
      }
    }
    const geometry = new THREE.BoxGeometry(1, 0.9, 0.45);
    const blocks = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), spots.length);
    const m = new THREE.Matrix4();
    const red = new THREE.Color('#d0262d');
    const white = new THREE.Color('#f2f0ea');
    spots.forEach(([[ax, az], [bx, bz]], n) => {
      // Where a fold in the line stood still, a block would have no length.
      const len = Math.max(0.3, Math.hypot(bx - ax, bz - az));
      const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
      m.makeRotationY(-Math.atan2(bz - az, bx - ax)).scale(new THREE.Vector3(len + 0.05, 1, 1));
      m.setPosition(x, this.world.groundAt(x, z) + 0.2, z);
      blocks.setMatrixAt(n, m);
      blocks.setColorAt(n, n % 2 ? red : white);
      this.world.addBarrier(ax, az, bx, bz);
    });
    this.group.add(blocks);
  }

  /** @return {number} How far the route turns, in radians, from sample a to sample b; positive to the right. */
  turn(a, b) {
    const t = this.track;
    const [i, j] = [(a + t.count) % t.count, b % t.count];
    const d = Math.atan2(t.tz[j], t.tx[j]) - Math.atan2(t.tz[i], t.tx[i]);
    return Math.atan2(Math.sin(d), Math.cos(d));
  }

  /** Arrow boards on the outside of every sharp corner, facing the karts coming into it. */
  addCornerBoards() {
    const t = this.track;
    const SPAN = 8;
    const sharp = (i) => Math.abs(this.turn(i - SPAN, i + SPAN)) > 0.7;
    const right = boardTexture(true);
    const left = boardTexture(false);
    const back = new THREE.MeshLambertMaterial({color: '#3b3f46'});
    const post = new THREE.MeshLambertMaterial({color: '#9aa0a8'});
    for (let i = 0; i < t.count; i++) {
      if (!sharp(i) || sharp(i - 1)) continue;
      // The corner's apex: where it turns hardest.
      let apex = i;
      for (let k = i; sharp(k); k++) {
        if (Math.abs(this.turn(k - SPAN, k + SPAN)) > Math.abs(this.turn(apex - SPAN, apex + SPAN))) apex = k;
      }
      apex %= t.count;
      const turn = this.turn(apex - SPAN, apex + SPAN);
      const outside = turn > 0 ? 1 : -1;
      const d = this.half[apex] + BARRIER_OFFSET + 1.4;
      if (t.clearance[apex] && t.clearance[apex] < d + 1) continue;
      const x = t.x[apex] + t.tz[apex] * d * outside;
      const z = t.z[apex] - t.tx[apex] * d * outside;
      const before = (apex - 12 + t.count) % t.count;
      // The board's ends, across the way karts come at it.
      const [ex, ez] = [-t.tz[before] * 1.8, t.tx[before] * 1.8];
      if (this.onCourse(x, z) || this.onCourse(x + ex, z + ez) || this.onCourse(x - ex, z - ez)) continue;
      const face = new THREE.MeshLambertMaterial({map: turn > 0 ? right : left});
      const board = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 0.12), [back, back, back, back, face, back]);
      panel.position.y = 1.35;
      board.add(panel);
      for (const s of [-1.3, 1.3]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 8), post);
        leg.position.set(s, 0.6, -0.08);
        board.add(leg);
      }
      board.position.set(x, this.world.groundAt(x, z) - 0.1, z);
      board.rotation.y = Math.atan2(-t.tx[before], -t.tz[before]);
      this.group.add(board);
      const [ax, az] = [Math.cos(board.rotation.y) * 1.7, -Math.sin(board.rotation.y) * 1.7];
      this.world.addBarrier(x - ax, z - az, x + ax, z + az);
    }
  }

  /**
   * @param {number} i A route sample.
   * @param {number} length How many samples on from it.
   * @return {boolean} Whether the route runs straight, wide and level from
   *     sample i, clear of the start, the shortcuts and stairs.
   */
  clearStraight(i, length) {
    const t = this.track;
    if (i < 30 || i + length > t.count - 30) return false;
    for (let k = i; k <= i + length; k++) {
      if (Math.abs(this.turn(i, k)) > 0.12 || this.half[k] < 4 || this.shortcutSide(k, 14) !== null) return false;
      if (this.world.surfaceAt(t.x[k], t.z[k]) === Surface.STEPS) return false;
    }
    return true;
  }

  /**
   * Up to three jump ramps, each with a boost pad lined up before it, then
   * boost pads on the other long straights.
   */
  addBoostsAndRamps() {
    const t = this.track;
    const taken = [];
    const free = (i, room) => taken.every((j) => Math.abs(i - j) > room);
    const lane = (i, offset) => [t.x[i] + t.tz[i] * offset, t.z[i] - t.tx[i] * offset];
    let side = 1;
    let ramps = 0;
    for (let i = 0; i < t.count && ramps < 3; i += 3) {
      if (!this.clearStraight(i, 26) || !free(i, 55)) continue;
      const offset = side * this.half[i] * 0.45;
      this.addPad(...lane(i, offset), i);
      this.addRamp(...lane(i + PAD_BEFORE_RAMP, offset), i + PAD_BEFORE_RAMP);
      taken.push(i);
      side = -side;
      ramps++;
    }
    for (let i = 0; i < t.count; i += 3) {
      if (!this.clearStraight(i, 20) || !free(i, 70)) continue;
      this.addPad(...lane(i + 6, side * this.half[i] * 0.4), i + 6);
      taken.push(i);
      side = -side;
    }
    this.taken = taken;
    this.lay(this.pads.map((p) => p.corners), LIFT.pad,
        new THREE.MeshBasicMaterial({map: this.padTexture}), 9, true);
  }

  /** Adds a boost pad centered at (x, z), lined up with route sample i. */
  addPad(x, z, i) {
    const t = this.track;
    const [tx, tz] = [t.tx[i], t.tz[i]];
    const corner = (a, b) => [x + a * tx - b * tz, z + a * tz + b * tx];
    const {halfLength: l, halfWidth: w} = PAD;
    const corners = [[...corner(-l, -w), 0, 0], [...corner(l, -w), 1, 0], [...corner(l, w), 1, 1], [...corner(-l, w), 0, 1]];
    this.pads.push({x, z, tx, tz, corners});
  }

  /**
   * Adds a jump ramp rising along route sample i's direction from (x, z),
   * both the model and the rise karts drive up.
   */
  addRamp(x, z, i) {
    const t = this.track;
    const [tx, tz] = [t.tx[i], t.tz[i]];
    const {length: L, height: H, halfWidth: w, bevel: b} = RAMP;
    const rise = (s, l) => {
      if (s < 0 || s > L) return 0;
      const side = Math.abs(l);
      if (side > w + b) return 0;
      return H * (s / L) * (side <= w ? 1 : 1 - (side - w) / b);
    };
    const reach = L + w + b;
    this.world.addRamp((px, pz) => {
      const [dx, dz] = [px - x, pz - z];
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) return 0;
      return rise(dx * tx + dz * tz, -dx * tz + dz * tx);
    });

    const at = (s, l) => {
      const [px, pz] = [x + s * tx - l * tz, z + s * tz + l * tx];
      return [px, this.world.groundAt(px, pz) + rise(Math.min(s, L - 1e-3), l) + 0.02, pz];
    };
    const pos = [];
    const uv = [];
    const lanes = [-w - b, -w, w, w + b];
    const STEPS = 5;
    for (let k = 0; k < STEPS; k++) {
      const [s0, s1] = [L * k / STEPS, L * (k + 1) / STEPS];
      for (let c = 0; c + 1 < lanes.length; c++) {
        const [l0, l1] = [lanes[c], lanes[c + 1]];
        const quad = [[s0, l0], [s1, l0], [s1, l1], [s0, l1]];
        for (const q of [0, 1, 2, 0, 2, 3]) {
          const [s, l] = quad[q];
          pos.push(...at(s, l));
          uv.push(s / L, (l + w + b) / (2 * (w + b)));
        }
      }
    }
    // The lip's face, down to the ground.
    for (let c = 0; c + 1 < lanes.length; c++) {
      const top0 = at(L, lanes[c]);
      const top1 = at(L, lanes[c + 1]);
      const [bot0, bot1] = [[top0[0], top0[1] - rise(L - 1e-3, lanes[c]) - 0.3, top0[2]],
        [top1[0], top1[1] - rise(L - 1e-3, lanes[c + 1]) - 0.3, top1[2]]];
      pos.push(...top0, ...bot0, ...bot1, ...top0, ...bot1, ...top1);
      uv.push(1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    this.group.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({map: rampTexture(), side: THREE.DoubleSide})));
  }

  /** @return {!Array<number>} Route samples for rows of item boxes, spread round the lap, clear of the rest. */
  chooseItemRows() {
    const t = this.track;
    const rows = [];
    for (let r = 0; r < ITEM_ROWS; r++) {
      const ideal = Math.round((r + 0.45) / ITEM_ROWS * t.count);
      for (let k = 0; k < 60; k++) {
        const i = ideal + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 2;
        const busy = this.taken.some((j) => i > j - 6 && i < j + 16) || this.shortcutSide(i, 10) !== null ||
            this.world.surfaceAt(t.x[i], t.z[i]) === Surface.STEPS || i < 20 || i > t.count - 10;
        if (!busy) {
          rows.push(i);
          break;
        }
      }
    }
    return rows;
  }

  /**
   * Two grind rails on straights clear of the pads and ramps, to one side
   * of the track, each with a run up to climb on by.
   */
  addRails() {
    const t = this.track;
    const metal = new THREE.MeshPhongMaterial({color: '#d7dbe2', shininess: 110, specular: '#ffffff'});
    const post = new THREE.MeshLambertMaterial({color: '#2a2a2e'});
    const stripes = new THREE.MeshLambertMaterial({map: stripeTexture()});
    let side = -1;
    for (let i = 40; i < t.count - 40 && this.rails.length < 2; i += 3) {
      const length = Math.ceil(RAIL.length / t.step);
      if (!this.clearStraight(i, length) || !this.taken.every((j) => Math.abs(i - j) > 35)) continue;
      const offset = side * this.half[i] * 0.5;
      const [tx, tz] = [t.tx[i], t.tz[i]];
      const [x, z] = [t.x[i] + tz * offset, t.z[i] - tx * offset];
      const rail = {x, z, tx, tz};
      this.rails.push(rail);
      this.taken.push(i);
      side = -side;
      const rise = (s) => (s < 0 || s > RAIL.length ? 0 : RAIL.height * Math.min(1, s / RAIL.ramp));
      // Only the run up is part of the ground, with its sides beveled, so a
      // kart crossing the rail rides over a gentle bump rather than a step.
      // On the rail itself, rideRail holds the kart up.
      this.world.addRamp((px, pz) => {
        const [dx, dz] = [px - x, pz - z];
        if (Math.abs(dx) > RAIL.ramp + 3 || Math.abs(dz) > RAIL.ramp + 3) return 0;
        const s = dx * tx + dz * tz;
        const side = Math.abs(-dx * tz + dz * tx);
        if (s < 0 || s > RAIL.ramp || side > RAIL.reach + RAIL.bevel) return 0;
        return rise(s) * Math.min(1, (RAIL.reach + RAIL.bevel - side) / RAIL.bevel);
      });
      // The pipe runs just under a riding kart's floor.
      const at = (s) => {
        const [px, pz] = [x + tx * s, z + tz * s];
        return new THREE.Vector3(px, this.world.groundAt(px, pz) + rise(Math.min(s, RAIL.length)) + 0.08, pz);
      };
      const points = [at(-0.3), at(0), at(RAIL.ramp)];
      for (let s = RAIL.ramp + 2; s < RAIL.length; s += 2) points.push(at(s));
      points.push(at(RAIL.length));
      const pipe = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, 0.08, 8), metal);
      this.group.add(pipe);
      for (let s = RAIL.ramp; s <= RAIL.length; s += 4) {
        const top = at(s);
        const ground = top.y - RAIL.height - 0.08;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, top.y - ground), post);
        leg.position.set(top.x, (top.y + ground) / 2, top.z);
        this.group.add(leg);
      }
      const end = at(RAIL.length);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, RAIL.height + 0.15, 0.5), stripes);
      cap.position.set(end.x + tx * 0.25, end.y - (RAIL.height + 0.15) / 2 + 0.08, end.z + tz * 0.25);
      cap.rotation.y = -Math.atan2(tz, tx);
      this.group.add(cap);
    }
  }

  /**
   * A wall of moving boxes across each shortcut, just off the track: drive
   * into it boosting flat out and it flies apart; otherwise it stops you.
   */
  addBarricades() {
    const box = new THREE.MeshLambertMaterial({map: boxTexture()});
    for (const cut of this.track.shortcuts) {
      const len = Math.hypot(cut.bx - cut.ax, cut.bz - cut.az);
      const [dx, dz] = [(cut.bx - cut.ax) / len, (cut.bz - cut.az) / len];
      let s = 0;
      while (s < len / 2 && this.onCourse(cut.ax + dx * s, cut.az + dz * s)) s += 0.5;
      s += 3;
      const [x, z] = [cut.ax + dx * s, cut.az + dz * s];
      const boxes = [];
      const size = 1.05;
      const across = Math.floor(BARRICADE.halfWidth * 2 / size);
      for (let row = 0; row < 2; row++) {
        for (let k = 0; k < across - row; k++) {
          const l = (k - (across - row - 1) / 2) * size;
          const [px, pz] = [x - dz * l, z + dx * l];
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(size * 0.96, size * 0.8, size * 0.9), box);
          const home = new THREE.Vector3(px, this.world.groundAt(px, pz) + size * 0.4 + row * size * 0.8, pz);
          mesh.position.copy(home);
          mesh.rotation.y = -Math.atan2(dz, dx) + (Math.random() - 0.5) * 0.12;
          this.group.add(mesh);
          boxes.push({mesh, home, turn: mesh.rotation.y, v: new THREE.Vector3(), spin: new THREE.Vector3()});
        }
      }
      this.barricades.push({x, z, dx, dz, boxes, down: 0});
    }
  }

  /**
   * Smashes a barricade, or stops a kart that hits it without the speed.
   * @param {!Object} b The barricade.
   * @param {!Object} k The kart.
   */
  hitBarricade(b, k) {
    const [rx, rz] = [k.x - b.x, k.z - b.z];
    const along = rx * b.dx + rz * b.dz;
    const side = -rx * b.dz + rz * b.dx;
    const reach = BARRICADE.depth / 2 + KART_RADIUS;
    if (Math.abs(side) > BARRICADE.halfWidth + 0.5 || Math.abs(along) > reach) return;
    if (k.boosting && k.speed > BARRICADE.smash) {
      b.down = BARRICADE.restack;
      for (const piece of b.boxes) {
        const spread = (Math.random() - 0.5) * 8;
        piece.v.set(k.vx * 0.7 - b.dz * spread, 4 + Math.random() * 6, k.vz * 0.7 + b.dx * spread);
        piece.spin.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5);
      }
      k.events.push('smash');
      k.addHype(0.06);
      return;
    }
    const out = Math.sign(along) || -1;
    k.x += b.dx * (out * reach - along);
    k.z += b.dz * (out * reach - along);
    const into = (k.vx * b.dx + k.vz * b.dz) * out;
    if (into < 0) {
      k.vx -= 1.3 * into * b.dx * out;
      k.vz -= 1.3 * into * b.dz * out;
      if (-into > 6) k.events.push('bonk');
    }
  }

  /** Flies smashed boxes apart, and stacks them again once the coast is clear. */
  updateBarricade(b, dt) {
    if (b.down <= 0) return;
    b.down -= dt;
    for (const piece of b.boxes) {
      const m = piece.mesh;
      if (b.down <= 0) {
        m.position.copy(piece.home);
        m.rotation.set(0, piece.turn, 0);
        m.visible = true;
        continue;
      }
      if (BARRICADE.restack - b.down > 1.6) {
        m.visible = false;
        continue;
      }
      piece.v.y -= 22 * dt;
      m.position.addScaledVector(piece.v, dt);
      const floor = this.world.groundAt(m.position.x, m.position.z) + 0.4;
      if (m.position.y < floor) {
        m.position.y = floor;
        piece.v.multiplyScalar(0.5);
        piece.v.y = Math.abs(piece.v.y) * 0.3;
      }
      m.rotation.x += piece.spin.x * dt;
      m.rotation.y += piece.spin.y * dt;
      m.rotation.z += piece.spin.z * dt;
    }
  }

  /**
   * Keeps a kart riding a rail on it: centered over the pipe, pointing
   * along it, and grinding.
   */
  rideRail(rail, k, dt) {
    const [rx, rz] = [k.x - rail.x, k.z - rail.z];
    const along = rx * rail.tx + rz * rail.tz;
    const side = -rx * rail.tz + rz * rail.tx;
    if (along < RAIL.ramp - 0.5 || along > RAIL.length || Math.abs(side) > RAIL.reach || k.vy > 3) return;
    const ground = this.world.groundAt(k.x, k.z);
    if (!k.grindTime && k.y - ground < RAIL.height * 0.8) return;
    k.railFloor = ground + RAIL.height;
    const pull = Math.min(1, dt * 10);
    k.x += rail.tz * side * pull;
    k.z -= rail.tx * side * pull;
    const across = -k.vx * rail.tz + k.vz * rail.tx;
    k.vx += rail.tz * across * pull;
    k.vz -= rail.tx * across * pull;
    let turn = Math.atan2(rail.tz, rail.tx) - k.heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    // A kart that hits the rail backwards rides it backwards.
    if (Math.abs(turn) > Math.PI / 2) turn = Math.atan2(Math.sin(turn + Math.PI), Math.cos(turn + Math.PI));
    k.heading += turn * Math.min(1, dt * 6);
    k.grind(dt);
  }

  /**
   * Scrolls the boost pads' arrows and gives a boost to each kart that rolls
   * over one.
   * @param {number} dt
   * @param {!Array<!Object>} racers
   */
  update(dt, racers) {
    this.time += dt;
    this.padTexture.offset.x = -this.time * 1.8;
    for (const b of this.barricades) this.updateBarricade(b, dt);
    for (const r of racers) {
      const k = r.kart;
      for (const rail of this.rails) this.rideRail(rail, k, dt);
      for (const b of this.barricades) if (b.down <= 0) this.hitBarricade(b, k);
      if (!k.grounded || this.time - (this.padTimes.get(k) ?? -1) < 0.6) continue;
      for (const p of this.pads) {
        const [dx, dz] = [k.x - p.x, k.z - p.z];
        if (Math.abs(dx * p.tx + dz * p.tz) > PAD.halfLength + 0.4) continue;
        if (Math.abs(-dx * p.tz + dz * p.tx) > PAD.halfWidth + 0.4) continue;
        k.boost(PAD.boost);
        this.padTimes.set(k, this.time);
        break;
      }
    }
  }
}

/** @return {!THREE.CanvasTexture} Yellow and black hazard stripes. */
function stripeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffd21f';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#1b1b1d';
  for (let k = -64; k < 128; k += 24) {
    g.beginPath();
    g.moveTo(k, 0);
    g.lineTo(k + 12, 0);
    g.lineTo(k + 12 - 64, 64);
    g.lineTo(k - 64, 64);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

/** @return {!THREE.CanvasTexture} A cardboard moving box, taped shut, with a this-way-up mark. */
function boxTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#b98a55';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0, 0, 0, 0.12)';
  for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 64, 1);
  g.fillStyle = '#d9c7a0';
  g.fillRect(27, 0, 10, 64);
  g.strokeStyle = '#3a2a1a';
  g.lineWidth = 3;
  for (const x of [10, 50]) {
    g.beginPath();
    g.moveTo(x, 44);
    g.lineTo(x, 22);
    g.moveTo(x - 6, 28);
    g.lineTo(x, 22);
    g.lineTo(x + 6, 28);
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}

/** @return {!THREE.CanvasTexture} Red and white rumble-strip blocks, one of each per tile. */
function curbTexture() {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 1;
  const g = c.getContext('2d');
  g.fillStyle = '#d0262d';
  g.fillRect(0, 0, 1, 1);
  g.fillStyle = '#f4f2ec';
  g.fillRect(1, 0, 1, 1);
  const texture = new THREE.CanvasTexture(c);
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** @return {!THREE.CanvasTexture} Packed earth with tire ruts, u running along the track. */
function dirtTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#9a7650';
  g.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(60,40,20,0.25)' : 'rgba(220,190,150,0.2)';
    g.fillRect(Math.random() * 128, Math.random() * 64, 2 + Math.random() * 3, 1 + Math.random() * 2);
  }
  g.fillStyle = 'rgba(70,48,28,0.35)';
  for (const y of [18, 42]) g.fillRect(0, y, 128, 5);
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** @return {!THREE.CanvasTexture} Glowing arrows pointing along u, for scrolling over a boost pad. */
function padTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const fill = g.createLinearGradient(0, 0, 0, 128);
  fill.addColorStop(0, '#ff7a1a');
  fill.addColorStop(0.5, '#ffd23f');
  fill.addColorStop(1, '#ff7a1a');
  g.fillStyle = '#2a1a3a';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = fill;
  for (const x0 of [0, 64]) {
    g.beginPath();
    g.moveTo(x0 + 8, 12);
    g.lineTo(x0 + 34, 12);
    g.lineTo(x0 + 60, 64);
    g.lineTo(x0 + 34, 116);
    g.lineTo(x0 + 8, 116);
    g.lineTo(x0 + 34, 64);
    g.closePath();
    g.fill();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** @return {!THREE.CanvasTexture} Orange with white chevrons up the ramp, u running up it. */
function rampTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ef6a1d';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#fff6e8';
  g.lineWidth = 7;
  for (const x of [20, 60, 100]) {
    g.beginPath();
    g.moveTo(x - 14, 6);
    g.lineTo(x, 32);
    g.lineTo(x - 14, 58);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * @param {boolean} right Whether the corner turns right.
 * @return {!THREE.CanvasTexture} A corner board: black chevrons on yellow, pointing into the turn.
 */
function boardTexture(right) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 90;
  const g = c.getContext('2d');
  g.fillStyle = '#ffd21f';
  g.fillRect(0, 0, 256, 90);
  g.fillStyle = '#16161a';
  for (const x of [40, 110, 180]) {
    const d = right ? 1 : -1;
    const cx = right ? x : 256 - x;
    g.beginPath();
    g.moveTo(cx - 22 * d, 8);
    g.lineTo(cx + 2 * d, 8);
    g.lineTo(cx + 34 * d, 45);
    g.lineTo(cx + 2 * d, 82);
    g.lineTo(cx - 22 * d, 82);
    g.lineTo(cx + 10 * d, 45);
    g.closePath();
    g.fill();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** @return {!THREE.Group} The start and finish gantry, with a checkered line. */
function gantry(track, world) {
  const group = new THREE.Group();
  const x = track.x[0];
  const z = track.z[0];
  const y = world.groundAt(x, z);
  group.position.set(x, y, z);
  group.rotation.y = -Math.atan2(track.tz[0], track.tx[0]);
  const HALF = 7;

  // A sponsor-style banner: deep blue, checkered edges, yellow italic caps.
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#18306e';
  g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 128; i++) {
    g.fillStyle = (i + Math.floor(i / 64)) % 2 ? '#111' : '#fff';
    g.fillRect((i % 64) * 16, i < 64 ? 0 : 112, 16, 16);
  }
  g.fillStyle = '#f2d031';
  g.font = 'italic 72px "Russo One", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('START / FINISH', 512, 66);
  const banner = new THREE.CanvasTexture(c);
  banner.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1.75),
      new THREE.MeshLambertMaterial({map: banner, side: THREE.DoubleSide}));
  sign.position.set(0, 5.2, 0);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);
  const pole = new THREE.MeshPhongMaterial({color: '#d9dde3', shininess: 80});
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 12), pole);
    post.position.set(0, 3.1 - 1, side * HALF);
    group.add(post);
  }

  const check = document.createElement('canvas');
  check.width = 16;
  check.height = 4;
  const cg = check.getContext('2d');
  for (let i = 0; i < 64; i++) {
    cg.fillStyle = (i % 16 + Math.floor(i / 16)) % 2 ? '#151515' : '#f4f4f4';
    cg.fillRect(i % 16, Math.floor(i / 16), 1, 1);
  }
  const checkTexture = new THREE.CanvasTexture(check);
  checkTexture.magFilter = THREE.NearestFilter;
  checkTexture.colorSpace = THREE.SRGBColorSpace;
  checkTexture.rotation = Math.PI / 2;
  // Laid on the road in world space, so it follows the camber across it.
  const [tx, tz] = [track.tx[0], track.tz[0]];
  const corners = [[-0.8, -HALF], [0.8, -HALF], [0.8, HALF], [-0.8, HALF]]
      .map(([a, b]) => [x + a * tx - b * tz, z + a * tz + b * tx, (a + 0.8) / 1.6, (HALF - b) / (HALF * 2)]);
  const line = new THREE.Mesh(world.layOn([corners], 0.14),
      new THREE.MeshLambertMaterial({map: checkTexture, polygonOffset: true, polygonOffsetFactor: -4}));
  return new THREE.Group().add(group, line);
}
