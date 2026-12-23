/**
 * @fileoverview The race course laid over the campus: a painted track with
 * rumble-strip curbs along the route, barriers along its edges with gaps
 * where the shortcuts leave, arrow boards at the corners, boost pads, jump
 * ramps, grind rails, dirt tracks across the shortcuts behind barricades
 * that only a boosting kart can smash, the Skyway lifting the race into the
 * sky, and the gantries at the start and the finish.
 * Its barriers, ramps and surface only count while it's shown, so free
 * driving still has the run of the campus.
 */

import * as THREE from 'three';
import {BROOKINGS_TOWER} from './buildings.js';
import {halfWidths, leapOf, nearTrack, skywayProfile} from './race.js';
import {Skyway} from './skyway.js';
import {asphaltTexture, limestoneTexture} from './textures.js';
import {Surface} from './world.js';

/** How high each layer of the course sits above the ground, in meters. */
const LIFT = {dirt: 0.115, track: 0.12, line: 0.125, pad: 0.13};
/** Lighter and cooler than the campus roads, so the track stands out from them. */
const TRACK_TINT = new THREE.Color(1.35, 1.38, 1.5);
const CURB_WIDTH = 0.9;
const EDGE_LINE = 0.25;
/** How far outside the track's edge the barriers stand. */
const BARRIER_OFFSET = 1.6;
const DIRT_HALF = 2.4;
/** A boost pad's half length and half width, and how long its boost lasts. */
const PAD = {halfLength: 1.6, halfWidth: 1.2, boost: 1.1};
/** A ramp's length, lip height, half width and the bevel down its sides. */
const RAMP = {length: 5, height: 1.2, halfWidth: 1.7, bevel: 0.8};
/** The one the Mudd Field shortcut leaps off, how fast karts leave it upward, in m/s, and the hoops over the track. */
const LEAP = {length: 13, height: 3.4, halfWidth: 2.8, bevel: 1, climb: 13, hoops: 2};
/** Samples of route before a ramp where its boost pad sits. */
const PAD_BEFORE_RAMP = 7;
/** Item box rows per lap, besides the ones in the garage and the pool. */
const ITEM_ROWS = 5;
/** Samples past the landing out of the pool kept clear of springs and rails. */
const CLEAR_LANDING = 22;
/** How far along the garage and the pool their rows of item boxes and of boost pads are. */
const INDOOR_ROWS = {garage: {items: 0.55, pads: [0.36]}, pool: {items: 0.5, pads: [0.36, 0.87]}};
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
/** How far over or under something on the course a kart can be and still touch it: the road crosses over the garage. */
const SAME_LEVEL = 3;
/** A kart's radius, for barricade hits. */
const KART_RADIUS = 1.1;
/**
 * A spring pad: its half length and half width, how fast it pops a kart up
 * (about a second and a half of air in the sky, a little over a second on
 * the ground, where straights are shorter), how long before it pops the
 * same kart again, how fast one in the air is turned along the road, and the
 * most it's turned in toward the middle, in radians.
 */
const SPRING = {halfLength: 1.6, halfWidth: 1.6, pop: 9, groundPop: 7, again: 0.8, turn: 0.9, inward: 0.15};
/** The golf cart: its speed along its beat, in m/s, how close a kart's middle comes to hit it, and how long it's gone once sent flying. */
const CART = {speed: 3.2, reach: 1.9, away: 4};
/** A puddle's radius, in meters. */
const PUDDLE = 2.4;
/** Samples a flight off a spring pad or side kicker needs clear ahead, in the sky and on the ground. */
const FLIGHT = 22;
const GROUND_FLIGHT = 15;
/** How far down the tower's walls the brackets under its landing start, in meters. */
const BRACKET = 5;
/** A course in the sky's half width, unless a piece of it says otherwise. */
const SKY_HALF = 7;
/** Samples before the last flight's end that the ground under it is paved from. */
const TOUCHDOWN = 14;
/** Samples over which a one-way course's road fades in where karts land on it, and out at its end. */
const FADE = {in: 9, out: 26};

/** The race course. */
export class Course {
  /**
   * @param {!Object} track The route, from buildTrack, with its clearance.
   * @param {!Object} world The campus, from buildWorld.
   * @param {?{profile: !Array<!Array>, base: number, cut: ?Object, field: !Object}=} sky
   *     For a course that starts in the sky: its deck's profile, as SKYWAY's
   *     in race.js, the height that's measured from, and a cut across it, as
   *     SKY_CIRCUIT's.
   */
  constructor(track, world, sky = null) {
    this.track = track;
    this.world = world;
    this.sky = Boolean(sky);
    /** The course's own barriers, ramps and surface, set out while it's shown. */
    this.layer = world.course(this.sky);
    this.group = new THREE.Group();
    this.half = sky ? skyHalves(track.count, sky) : halfWidths(track);
    track.half = this.half;
    /** Whether a point is on the track or its curbs, anywhere round the lap. */
    this.onCourse = nearTrack(track, this.half, BARRIER_OFFSET - 0.2);
    this.pads = [];
    this.padTexture = padTexture();
    /** When each kart last took a boost pad, so one pad gives one boost. */
    this.padTimes = new Map();
    this.time = 0;

    this.rails = [];
    this.barricades = [];
    this.taken = [];
    if (sky) {
      this.addSkyRun(sky);
      this.paveTrack();
      this.addBarriers();
    } else {
      this.addSkyway();
      // Shortcuts first, so the track wins where the two meet.
      this.layShortcuts();
      this.paveTrack();
      this.addBarriers();
      this.addCornerBoards();
      this.addBoostsAndRamps();
      this.addIndoorPads();
      this.addBarricades();
      this.addCutRamp();
      this.addLeap();
      this.hairpin = this.tightest();
      this.addCart();
      this.addPuddles();
    }
    if (sky) this.addSideKickers();
    this.addRails();
    this.springs = [];
    this.springTimes = new Map();
    /** @type {!Set<!Object>} Karts in the air off a spring pad. */
    this.sprung = new Set();
    this.addSprings();
    this.itemRows = this.chooseItemRows();
    this.group.add(gantry(track, track.line, world, (x, z) => this.floorAt(x, z), this.sky));
    if (track.open) this.group.add(gantry(track, track.finish, world, (x, z) => this.floorAt(x, z), false, true));
    /** The height of the road at each sample, for setting karts down on the right floor. */
    track.floor = Float32Array.from({length: track.count}, (_, i) => this.roadAt(i));
    this.show(false);
  }

  /** @return {number} The road's height at route sample i: the deck's, the garage's or pool's floor, or the ground. */
  roadAt(i) {
    const t = this.track;
    const [x, z] = [t.x[i], t.z[i]];
    const {garage, pool} = this.world;
    if (!this.sky && garage && i >= t.at.garageIn && i <= t.at.garageOut) return garage.floor(i - t.at.garageIn);
    if (!this.sky && pool && i > t.at.poolIn && i <= t.at.poolOut) return pool.heightAt(x, z) ?? this.floorAt(x, z);
    return this.floorAt(x, z);
  }

  /** @return {boolean} Whether route sample i runs through the garage or the pool. */
  indoors(i) {
    const at = !this.sky && this.track.at;
    return Boolean(at) && ((i >= at.garageIn && i <= at.garageOut) || (i >= at.poolIn && i <= at.poolOut));
  }

  /** @return {boolean} Whether route sample i runs on open ground, where the track is painted on it. */
  laid(i) {
    if (this.sky) return i >= this.skyway.length - TOUCHDOWN;
    // The garage's last sample is where its ramp meets the road again.
    return (!this.indoors(i) || i === this.track.at.garageOut) && !this.skyway.covers(i);
  }

  /**
   * Shows or hides the course, and turns its barriers, ramps and surface on
   * or off with it.
   * @param {boolean} on
   */
  show(on) {
    this.group.visible = on;
    this.world.setCourse(on ? this.layer : null);
  }

  /**
   * @return {number} The height of what a kart drives on at (x, z): the
   *     ground, or the Skyway's deck where it runs.
   */
  floorAt(x, z) {
    return this.world.groundAt(x, z) + this.skyway.heightAt(x, z);
  }

  /**
   * Lays the course's deck in the sky, level over the hills below.
   * @param {{profile: !Array<!Array>, base: number, cut: ?Object}} sky
   */
  addSkyRun({profile, base, cut}) {
    const t = this.track;
    this.skyway = new Skyway(t, this.world, this.half, 0, profile, base, cut);
    this.layer.addRamp((x, z) => this.skyway.heightAt(x, z));
    this.group.add(this.skyway.group);
    this.skyway.paintPads(new THREE.MeshBasicMaterial({map: this.padTexture}));
    for (const {x, y, z, i} of this.skyway.pads) {
      this.pads.push({x, y, z, tx: t.tx[i], tz: t.tz[i]});
      this.taken.push(i);
    }
    this.addBrackets();
  }

  /** Stone brackets under the ends of the landing on Brookings's tower, where it reaches out past the walls. */
  addBrackets() {
    const t = this.track;
    const tower = BROOKINGS_TOWER;
    const ends = [];
    let at = 0;
    for (const [length, , , , options] of this.skyway.profile) {
      if (options?.stone) ends.push(at, at + length);
      at += length;
    }
    if (!ends.length) return;
    const material = new THREE.MeshLambertMaterial({map: limestoneTexture(), side: THREE.DoubleSide});
    for (const [s, wall] of [[Math.min(...ends), tower.x + tower.hx], [Math.max(...ends), tower.x - tower.hx]]) {
      const inward = s === Math.min(...ends) ? 0.01 : -0.01;
      const [x, z] = [t.x[s], t.z[s]];
      const w = this.skyway.width(s);
      const tip = this.skyway.top(x, z, this.skyway.elevation(s + inward)) - 1;
      const root = this.skyway.top(x, z, this.skyway.elevation(Math.min(...ends) + 0.01)) - 1;
      const pos = [];
      const uv = [];
      const quad = (...corners) => {
        for (const n of [0, 1, 2, 0, 2, 3]) {
          pos.push(...corners[n]);
          uv.push(corners[n][0] / 3.2 + corners[n][2] / 3.2, corners[n][1] / 3.2);
        }
      };
      // Stepped like corbels: each course reaches a third of the way out from the one below.
      const COURSES = 4;
      for (let k = 0; k < COURSES; k++) {
        const out = wall + (x - wall) * (k + 1) / COURSES;
        const [y0, y1] = [root - BRACKET * (1 - k / COURSES), root + (tip - root) * (k + 1) / COURSES];
        quad([wall, y0, z - w], [out, y0, z - w], [out, y1, z - w], [wall, y1, z - w]);
        quad([wall, y0, z + w], [out, y0, z + w], [out, y1, z + w], [wall, y1, z + w]);
        quad([out, y0, z - w], [out, y0, z + w], [out, y1, z + w], [out, y1, z - w]);
        quad([wall, y0, z - w], [out, y0, z - w], [out, y0, z + w], [wall, y0, z + w]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      this.group.add(new THREE.Mesh(g, material));
    }
  }

  /** Lifts the race into the sky, from Forsyth to the wall of the recreation center. */
  addSkyway() {
    const t = this.track;
    /** @type {!Skyway} */
    this.skyway = new Skyway(t, this.world, this.half, t.at.liftOff, skywayProfile(t.at));
    this.world.pool?.launch(this.skyway);
    this.layer.addRamp((x, z) => this.skyway.heightAt(x, z));
    this.group.add(this.skyway.group);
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
   * Quads between two lines along the route, wherever it's laid on open
   * ground, with texture coordinates
   * running along the route.
   * @param {!Array<!Array<number>>} a
   * @param {!Array<!Array<number>>} b
   * @param {number} along Meters per texture tile along the route.
   * @param {function(number): !Array<number>} across Texture v at a and at b for each sample.
   * @param {function(number): boolean=} only Which samples to take.
   * @return {!Array<!Array<!Array<number>>>}
   */
  strip(a, b, along, across, only = (i) => this.fading(i) === null) {
    const t = this.track;
    const quads = [];
    for (let i = 0; i < (t.open ? t.count - 1 : t.count); i++) {
      if (!this.laid(i) || !only(i)) continue;
      const j = (i + 1) % t.count;
      const [u0, u1] = [i * t.step / along, (i + 1) * t.step / along];
      const [va0, vb0] = across(i);
      const [va1, vb1] = across(j);
      quads.push([[...a[i], u0, va0], [...a[j], u1, va1], [...b[j], u1, vb1], [...b[i], u0, vb0]]);
    }
    return quads;
  }

  /** @return {?number} How solid the road is at sample i as it fades in or out, 0 to 1, or null where it doesn't. */
  fading(i) {
    if (!this.sky) return null;
    const from = i - (this.skyway.length - TOUCHDOWN);
    const left = this.track.count - 1 - i;
    if (from < FADE.in) return Math.max(0, from / FADE.in);
    return left < FADE.out ? left / FADE.out : null;
  }

  /** Lays the ends of a one-way course's road, dissolving into the grass, and makes them road to drive on too. */
  fadeEnds(left, right, asphalt) {
    const t = this.track;
    const start = this.skyway.length - TOUCHDOWN;
    for (const [from, to, faded] of [[start, start + FADE.in, true], [t.count - 1 - FADE.out, t.count - 1, false]]) {
      const quads = [];
      for (let i = from; i < to; i++) {
        const [u0, u1] = [(i - from) / (to - from), (i + 1 - from) / (to - from)];
        quads.push([[...left[i], u0, 0], [...left[i + 1], u1, 0], [...right[i + 1], u1, 1], [...right[i], u0, 1]]);
      }
      const material = new THREE.MeshLambertMaterial({map: fadeTexture(asphalt.image, (to - from) * t.step, this.half[to - 1] * 2, faded),
        color: TRACK_TINT, transparent: true, depthWrite: false});
      this.lay(quads, LIFT.track, material, 7);
      this.layer.paveCourse(quads, Surface.ROAD);
    }
  }

  /** Lays the track surface, its edge lines and the curbs, and makes it all fast going. */
  paveTrack() {
    const h = (i) => this.half[i];
    const left = this.edge(1, h);
    const right = this.edge(-1, h);
    const surface = this.strip(left, right, 9, (i) => [0, this.half[i] * 2 / 9]);
    const asphalt = asphaltTexture();
    this.lay(surface, LIFT.track, new THREE.MeshLambertMaterial({map: asphalt, color: TRACK_TINT}), 7);
    if (this.sky) this.fadeEnds(left, right, asphalt);

    const lines = [];
    const curbs = [];
    for (const side of [1, -1]) {
      const edge = side > 0 ? left : right;
      lines.push(...this.strip(edge, this.edge(side, (i) => h(i) - EDGE_LINE), 4, () => [0, 1]));
      curbs.push(...this.strip(edge, this.edge(side, (i) => h(i) + CURB_WIDTH), 3, () => [0, 1]));
    }
    this.lay(lines, LIFT.line, new THREE.MeshLambertMaterial({color: '#f1f1ec'}), 8);
    this.lay(curbs, LIFT.track, new THREE.MeshLambertMaterial({map: curbTexture()}), 7);
    this.layer.paveCourse([...surface, ...curbs], Surface.ROAD);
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
    const [long, ...rest] = this.track.shortcuts;
    // The long one's dirt ends at the ramp it leaps off.
    const {ax: bx, az: bz} = leapOf(this.track);
    for (const cut of [{...long, bx, bz}, ...rest]) {
      const len = Math.hypot(cut.bx - cut.ax, cut.bz - cut.az);
      const [ux, uz] = [(cut.bx - cut.ax) / len, (cut.bz - cut.az) / len];
      const [nx, nz] = [uz * DIRT_HALF, -ux * DIRT_HALF];
      dirt.push([[cut.ax + nx, cut.az + nz, 0, 0], [cut.bx + nx, cut.bz + nz, len / 6, 0],
        [cut.bx - nx, cut.bz - nz, len / 6, 1], [cut.ax - nx, cut.az - nz, 0, 1]]);
    }
    this.lay(dirt, LIFT.dirt, new THREE.MeshLambertMaterial({map: dirtTexture()}), 6);
    this.layer.paveCourse(dirt, Surface.GRASS);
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
        const open = !walled && this.shortcutSide(k, 9) !== side && !this.onCourse(x, z) && !jump && this.laid(k) &&
            this.fading(k) === null &&
            !this.skyway.covers(k);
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
      this.layer.addBarrier(ax, az, bx, bz);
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
      if (this.skyway.covers(apex) || this.indoors(apex)) continue;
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
      this.layer.addBarrier(x - ax, z - az, x + ax, z + az);
    }
  }

  /**
   * @param {number} i A route sample.
   * @param {number} length How many samples on from it.
   * @param {number=} minHalf The narrowest the track may get, half across.
   * @param {number=} maxTurn The most the route may turn, in radians.
   * @return {boolean} Whether the route runs straight, wide and level from
   *     sample i, clear of the start, the shortcuts and stairs.
   */
  clearStraight(i, length, minHalf = 4, maxTurn = 0.12) {
    const t = this.track;
    if (i < 30 || i + length > t.count - 30) return false;
    for (let k = i; k <= i + length; k++) {
      if (Math.abs(this.turn(i, k)) > maxTurn || this.half[k] < minHalf || this.shortcutSide(k, 14) !== null) return false;
      if (this.world.surfaceAt(t.x[k % t.count], t.z[k % t.count]) === Surface.STEPS) return false;
      if (this.skyway?.covers(k % t.count) || this.indoors(k % t.count)) return false;
    }
    return true;
  }

  /**
   * Spring pads on straight, steady stretches, each popping a kart into the
   * air for tricks.
   */
  addSprings() {
    const t = this.track;
    const want = this.sky ? 4 : 3;
    const spots = [];
    for (let i = 30; i < t.count - FLIGHT && spots.length < want; i += 3) {
      const fits = this.sky ? this.steady(i, FLIGHT, 0.45) : this.clearStraight(i, GROUND_FLIGHT, 3.2, 0.18);
      if (!fits || !this.taken.every((j) => Math.abs(i - j) > 24)) continue;
      spots.push(i);
      this.taken.push(i);
    }
    const [aloft, grounded] = [[], []];
    spots.forEach((i, n) => {
      const offset = (n % 2 ? 1 : -1) * this.half[i] * 0.4;
      const [tx, tz] = [t.tx[i], t.tz[i]];
      const [x, z] = [t.x[i] + tz * offset, t.z[i] - tx * offset];
      this.springs.push({x, y: this.floorAt(x, z), z, tx, tz, pop: this.sky ? SPRING.pop : SPRING.groundPop});
      const corner = (a, b) => [x + a * tx - b * tz, z + a * tz + b * tx];
      const {halfLength: l, halfWidth: w} = SPRING;
      (this.skyway.covers(i) ? aloft : grounded).push(
          [[...corner(-l, -w), 0, 0], [...corner(l, -w), 1, 0], [...corner(l, w), 1, 1], [...corner(-l, w), 0, 1]]);
    });
    // Both sides drawn: a flat quad laid by hand on the sky's deck can face either way.
    const material = () => new THREE.MeshBasicMaterial({map: springTexture(), side: THREE.DoubleSide, polygonOffset: true,
      polygonOffsetFactor: -2, polygonOffsetUnits: -8});
    for (const quad of aloft) {
      const mesh = new THREE.Mesh(flatQuad(quad.map(([x, z, u, v]) => [x, this.floorAt(x, z) + 0.08, z, u, v])), material());
      mesh.renderOrder = 2;
      this.group.add(mesh);
    }
    if (grounded.length) this.lay(grounded, LIFT.pad, material(), 9, true);
  }

  /** Two kickers on one side of the deck, for a kart that wants more air, in the sky. */
  addSideKickers() {
    const t = this.track;
    let side = 1;
    let added = 0;
    for (let i = 30; i < t.count - FLIGHT && added < 2; i += 3) {
      if (!this.steady(i, FLIGHT, 0.2) || !this.taken.every((j) => Math.abs(i - j) > 30)) continue;
      const offset = side * this.half[i] * 0.5;
      this.addRamp(t.x[i] + t.tz[i] * offset, t.z[i] - t.tx[i] * offset, i);
      this.taken.push(i);
      side = -side;
      added++;
    }
  }

  /**
   * @param {number} i A route sample.
   * @param {number} length How many samples on from it.
   * @param {number} turn The most the route may turn across them, in radians.
   * @return {boolean} Whether a deck in the sky runs steady and near level
   *     from sample i: no gaps or kickers, little rise or fall.
   */
  steady(i, length, turn) {
    const h = this.skyway.elevation(i);
    for (let k = i; k <= i + length; k++) {
      if (Math.abs(this.turn(i, k)) > turn || !this.skyway.calm(k % this.track.count)) return false;
      const here = this.skyway.elevation(k);
      if (here === null || Math.abs(here - h) > 0.6) return false;
    }
    return true;
  }

  /**
   * @param {number} i A route sample.
   * @param {number} length How many samples on from it.
   * @return {boolean} Whether a deck in the sky runs straight, level and
   *     steady from sample i, for a rail.
   */
  flatStraight(i, length) {
    const h = this.skyway.elevation(i);
    for (let k = i; k <= i + length; k++) {
      if (Math.abs(this.turn(i, k)) > 0.1 || !this.skyway.calm(k)) return false;
      if (this.skyway.elevation(k) === null || Math.abs(this.skyway.elevation(k) - h) > 0.01) return false;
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
    // One more on the ground to take the Skyway's climb at speed.
    // A full row of them launches the Skyway's climb.
    const climb = (this.skyway.start - 6 + t.count) % t.count;
    for (const across of [-0.6, 0, 0.6]) this.addPad(...lane(climb, across * this.half[climb]), climb);
    taken.push(climb);
    this.taken = taken;
    const material = new THREE.MeshBasicMaterial({map: this.padTexture});
    this.lay(this.pads.map((p) => p.corners), LIFT.pad, material, 9, true);
    this.skyway.paintPads(material);
    for (const {x, y, z, i} of this.skyway.pads) this.pads.push({x, y, z, tx: t.tx[i], tz: t.tz[i]});
  }

  /** Adds a boost pad centered at (x, z), lined up with route sample i. */
  addPad(x, z, i) {
    const t = this.track;
    const [tx, tz] = [t.tx[i], t.tz[i]];
    const corner = (a, b) => [x + a * tx - b * tz, z + a * tz + b * tx];
    const {halfLength: l, halfWidth: w} = PAD;
    const corners = [[...corner(-l, -w), 0, 0], [...corner(l, -w), 1, 0], [...corner(l, w), 1, 1], [...corner(-l, w), 0, 1]];
    this.pads.push({x, y: this.roadAt(i), z, tx, tz, corners});
  }

  /**
   * Adds a jump ramp rising along route sample i's direction from (x, z),
   * both the model and the rise karts drive up.
   * @param {number} x
   * @param {number} z
   * @param {number} i
   * @param {?Array<number>=} along Another direction for it, as a unit vector.
   * @param {{length: number, height: number, halfWidth: number, bevel: number}=} shape
   */
  addRamp(x, z, i, along = null, shape = RAMP) {
    const t = this.track;
    const [tx, tz] = along || [t.tx[i], t.tz[i]];
    const {length: L, height: H, halfWidth: w, bevel: b} = shape;
    const rise = (s, l) => {
      if (s < 0 || s > L) return 0;
      const side = Math.abs(l);
      if (side > w + b) return 0;
      return H * (s / L) * (side <= w ? 1 : 1 - (side - w) / b);
    };
    const reach = L + w + b;
    this.layer.addRamp((px, pz) => {
      const [dx, dz] = [px - x, pz - z];
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) return 0;
      return rise(dx * tx + dz * tz, -dx * tz + dz * tx);
    });

    const at = (s, l) => {
      const [px, pz] = [x + s * tx - l * tz, z + s * tz + l * tx];
      return [px, this.floorAt(px, pz) + rise(Math.min(s, L - 1e-3), l) + 0.02, pz];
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

  /** Rows of boost pads across the garage's and the pool's floors. */
  addIndoorPads() {
    const t = this.track;
    const {garageIn, garageOut, poolIn, poolOut, touchdown} = t.at;
    // Nothing to bounce or trip a kart where it lands out of the window.
    this.taken.push(touchdown, touchdown + CLEAR_LANDING);
    const material = new THREE.MeshBasicMaterial({map: this.padTexture, side: THREE.DoubleSide});
    for (const [from, to, {pads}] of [[garageIn, garageOut, INDOOR_ROWS.garage], [poolIn, poolOut, INDOOR_ROWS.pool]]) {
      for (const share of pads) {
        const i = Math.round(from + (to - from) * share);
        for (const across of [-0.55, 0.55]) {
          const [x, z] = [t.x[i] + t.tz[i] * across * this.half[i], t.z[i] - t.tx[i] * across * this.half[i]];
          this.addPad(x, z, i);
          const {corners} = this.pads.at(-1);
          const y = this.roadAt(i) + 0.05;
          this.group.add(new THREE.Mesh(flatQuad(corners.map(([px, pz, u, v]) => [px, y, pz, u, v])), material));
        }
      }
    }
  }

  /** @return {!Array<number>} Route samples for rows of item boxes, spread round the lap, clear of the rest. */
  chooseItemRows() {
    const t = this.track;
    const rows = [];
    if (!this.sky) {
      const {garageIn, garageOut, poolIn, poolOut} = t.at;
      rows.push(Math.round(garageIn + (garageOut - garageIn) * INDOOR_ROWS.garage.items),
          Math.round(poolIn + (poolOut - poolIn) * INDOOR_ROWS.pool.items));
    }
    // On the ground, rows just before and after the hairpin, and the rest spread round.
    const bracket = this.hairpin == null ? [] : [this.hairpin - 14, this.hairpin + 16];
    const ideals = [...bracket];
    for (let r = 0; ideals.length < ITEM_ROWS + bracket.length && r < ITEM_ROWS; r++) {
      const ideal = Math.round((r + 0.45) / ITEM_ROWS * t.count);
      if (bracket.every((b) => Math.abs(ideal - b) > 50)) ideals.push(ideal);
    }
    for (const ideal of ideals.slice(0, ITEM_ROWS)) {
      for (let k = 0; k < 60; k++) {
        const i = ideal + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 2;
        const busy = this.taken.some((j) => i > j - 6 && i < j + 16) || this.shortcutSide(i, 10) !== null ||
            this.world.surfaceAt(t.x[i], t.z[i]) === Surface.STEPS || i < 20 || i > t.count - 10 ||
            this.indoors(i) || (this.sky ? !this.skyway.calm(i) || i > t.finish - 20 : this.skyway.covers(i));
        if (!busy) {
          rows.push(i);
          break;
        }
      }
    }
    return rows;
  }

  /** @return {number} The route sample at the apex of the tightest corner, away from the start. */
  tightest() {
    const t = this.track;
    let best = 40;
    for (let i = 40; i < t.count - 40; i++) {
      if (this.indoors(i) || this.skyway.covers(i)) continue;
      if (Math.abs(this.turn(i - 8, i + 8)) > Math.abs(this.turn(best - 8, best + 8))) best = i;
    }
    return best;
  }

  /** A ramp in the long shortcut's dirt, so a kart boosting through it gets air to trick in. */
  addCutRamp() {
    const t = this.track;
    const long = [...t.shortcuts].sort((a, b) => (b.to - b.from) - (a.to - a.from))[0];
    if (!long) return;
    const len = Math.hypot(long.bx - long.ax, long.bz - long.az);
    const [dx, dz] = [(long.bx - long.ax) / len, (long.bz - long.az) / len];
    const at = len * 0.45;
    this.addRamp(long.ax + dx * at, long.az + dz * at, long.from, [dx, dz]);
  }

  /**
   * The big ramp that ends the Mudd Field shortcut, and the steered flight
   * off it, over the track and down onto it further along.
   */
  addLeap() {
    const {ax, az, bx, bz, dx, dz, to} = leapOf(this.track);
    this.addRamp(ax - dx * LEAP.length, az - dz * LEAP.length, to, [dx, dz], LEAP);
    const start = new THREE.Vector3(ax, this.world.groundAt(ax, az) + LEAP.height, az);
    // From and to one sample: the lip is off the route, so a reset under the flight stays where it was.
    this.skyway.addFlight(to, to, start, this.skyway.landing(bx, bz), LEAP.climb, LEAP.hoops);
  }

  /**
   * A golf cart shuttling back and forth across the inside of the tightest
   * corner. The inside line is shorter, but the cart owns it; a kart that
   * hits it spins out, unless it's boosting, when the cart goes flying.
   */
  addCart() {
    const t = this.track;
    const i = this.hairpin;
    const inside = this.turn(i - 8, i + 8) > 0 ? -1 : 1;
    const along = (offset) => [t.x[i] + t.tz[i] * offset * inside, t.z[i] - t.tx[i] * offset * inside];
    this.cart = {from: along(this.half[i] * 0.15), to: along(this.half[i] * 0.95), u: 0, dir: 1, flung: null,
      mesh: golfCart()};
    this.group.add(this.cart.mesh);
  }

  /** Moves the golf cart along its beat, flies it if it's been hit hard, and spins out karts that hit it. */
  updateCart(dt, racers) {
    const c = this.cart;
    if (!c) return;
    const m = c.mesh;
    if (c.flung) {
      const f = c.flung;
      f.t += dt;
      f.v.y -= 22 * dt;
      m.position.addScaledVector(f.v, dt);
      m.rotation.x += f.spin * dt;
      m.rotation.z += f.spin * 0.7 * dt;
      if (f.t > CART.away) {
        c.flung = null;
        m.rotation.set(0, 0, 0);
      }
      return;
    }
    c.u += c.dir * CART.speed * dt / Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]);
    if (c.u > 1 || c.u < 0) {
      c.dir = -c.dir;
      c.u = Math.max(0, Math.min(1, c.u));
    }
    const [x, z] = [c.from[0] + (c.to[0] - c.from[0]) * c.u, c.from[1] + (c.to[1] - c.from[1]) * c.u];
    m.position.set(x, this.world.groundAt(x, z), z);
    m.rotation.y = -Math.atan2(c.to[1] - c.from[1], c.to[0] - c.from[0]) + (c.dir < 0 ? Math.PI : 0);
    for (const r of racers) {
      const k = r.kart;
      if (Math.hypot(k.x - x, k.z - z) > CART.reach || Math.abs(k.y - m.position.y) > SAME_LEVEL) continue;
      if (k.boosting) {
        c.flung = {t: 0, v: new THREE.Vector3(k.vx * 0.8, 13, k.vz * 0.8), spin: 7};
        k.events.push('smash');
      } else {
        k.spinOut();
        k.events.push('cart');
      }
      return;
    }
  }

  /** Puddles on the inside of a few corners: cutting tight through one costs speed. */
  addPuddles() {
    const t = this.track;
    const spots = [];
    for (let i = 40; i < t.count - 40 && spots.length < 3; i += 4) {
      const turn = this.turn(i - 8, i + 8);
      if (Math.abs(turn) < 0.6 || Math.abs(i - this.hairpin) < 40 || spots.some((j) => Math.abs(i - j) < 60)) continue;
      if (this.skyway.covers(i) || this.indoors(i) || this.shortcutSide(i, 12) !== null) continue;
      spots.push(i);
    }
    const polys = spots.map((i) => {
      const inside = this.turn(i - 8, i + 8) > 0 ? -1 : 1;
      const offset = this.half[i] * 0.55 * inside;
      const [x, z] = [t.x[i] + t.tz[i] * offset, t.z[i] - t.tx[i] * offset];
      return Array.from({length: 14}, (_, n) => {
        const a = n / 14 * Math.PI * 2;
        const r = PUDDLE * (0.85 + 0.15 * Math.sin(a * 3 + i));
        return [x + Math.cos(a) * r, z + Math.sin(a) * r, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5];
      });
    });
    if (!polys.length) return;
    this.layer.paveCourse(polys, Surface.WATER);
    this.lay(polys, LIFT.line + 0.01, new THREE.MeshLambertMaterial({color: '#3f8fd6', transparent: true,
      opacity: 0.8}), 11);
  }

  /**
   * Two grind rails on straights clear of the pads and ramps, to one side
   * of the track, each with a run up to climb on by.
   */
  addRails() {
    const t = this.track;
    // Gold, and thick enough to pick out from the road a way off.
    const metal = new THREE.MeshPhongMaterial({color: '#ffc928', emissive: '#5a3a00', shininess: 110, specular: '#ffffff'});
    const post = new THREE.MeshLambertMaterial({color: '#2a2a2e'});
    const stripes = new THREE.MeshLambertMaterial({map: stripeTexture()});
    let side = -1;
    for (let i = 40; i < t.count - 40 && this.rails.length < (this.sky ? 4 : 2); i += 3) {
      const length = Math.ceil(RAIL.length / t.step);
      const fits = this.sky ? this.flatStraight(i, length) : this.clearStraight(i, length);
      if (!fits || !this.taken.every((j) => Math.abs(i - j) > 35)) continue;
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
      this.layer.addRamp((px, pz) => {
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
        return new THREE.Vector3(px, this.floorAt(px, pz) + rise(Math.min(s, RAIL.length)) + 0.08, pz);
      };
      const points = [at(-0.3), at(0), at(RAIL.ramp)];
      for (let s = RAIL.ramp + 2; s < RAIL.length; s += 2) points.push(at(s));
      points.push(at(RAIL.length));
      const pipe = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, 0.13, 10), metal);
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
      k.addHype(0.03);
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

  /** Pops a kart on a spring pad up into the air, where it can trick. */
  spring(k) {
    if (!k.grounded || this.time - (this.springTimes.get(k) ?? -Infinity) < SPRING.again) return;
    for (const p of this.springs) {
      const [dx, dz] = [k.x - p.x, k.z - p.z];
      if (Math.abs(k.y - p.y) > SAME_LEVEL || Math.abs(dx * p.tx + dz * p.tz) > SPRING.halfLength + 0.4) continue;
      if (Math.abs(-dx * p.tz + dz * p.tx) > SPRING.halfWidth + 0.4) continue;
      k.vy = p.pop;
      k.grounded = false;
      k.launched = true;
      k.events.push('spring');
      this.springTimes.set(k, this.time);
      this.sprung.add(k);
      return;
    }
  }

  /**
   * Turns a kart in the air off a spring pad along with the road, since it
   * can't steer and a bend would put it into the barrier.
   * @param {!Object} r The racer.
   * @param {number} dt
   */
  carry({kart: k, progress}, dt) {
    if (!this.sprung.has(k)) return;
    if (!k.launched) {
      this.sprung.delete(k);
      return;
    }
    const t = this.track;
    const i = progress.index;
    const side = (k.x - t.x[i]) * t.tz[i] - (k.z - t.z[i]) * t.tx[i];
    const inward = Math.max(-SPRING.inward, Math.min(SPRING.inward, side * 0.03));
    let turn = Math.atan2(t.tz[i], t.tx[i]) + inward - Math.atan2(k.vz, k.vx);
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    // One bounced backward, or thrown clear of the road, is on its own.
    if (Math.abs(turn) > Math.PI / 2 || Math.abs(side) > this.half[i] + BARRIER_OFFSET) return;
    const step = Math.max(-SPRING.turn * dt, Math.min(SPRING.turn * dt, turn));
    const [cos, sin] = [Math.cos(step), Math.sin(step)];
    [k.vx, k.vz] = [k.vx * cos - k.vz * sin, k.vx * sin + k.vz * cos];
    k.heading += step;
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
    const ground = this.floorAt(k.x, k.z);
    if (k.y < ground - SAME_LEVEL) return;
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
    this.skyway.update(this.time);
    for (const b of this.barricades) this.updateBarricade(b, dt);
    this.updateCart(dt, racers);
    if (!this.sky) this.world.pool?.update(dt, racers.map((r) => r.kart));
    for (const r of racers) {
      const k = r.kart;
      for (const rail of this.rails) this.rideRail(rail, k, dt);
      this.skyway.guide(k, dt);
      this.skyway.contain(k);
      for (const b of this.barricades) if (b.down <= 0) this.hitBarricade(b, k);
      this.skyway.passHoops(k);
      this.spring(k);
      this.carry(r, dt);
      if (!k.grounded || this.time - (this.padTimes.get(k) ?? -1) < 0.6) continue;
      for (const p of this.pads) {
        const [dx, dz] = [k.x - p.x, k.z - p.z];
        if (Math.abs(k.y - p.y) > SAME_LEVEL || Math.abs(dx * p.tx + dz * p.tz) > PAD.halfLength + 0.4) continue;
        if (Math.abs(-dx * p.tz + dz * p.tx) > PAD.halfWidth + 0.4) continue;
        k.boost(PAD.boost);
        this.padTimes.set(k, this.time);
        break;
      }
    }
  }
}

/**
 * The half width of a course in the sky at each sample: as its profile's
 * pieces call for, easing from one to the next.
 * @param {number} count Samples in the course.
 * @param {{profile: !Array<!Array>, field: {from: number, half: number}}} sky
 * @return {!Float32Array}
 */
function skyHalves(count, {profile, field}) {
  const raw = Float32Array.from({length: count}, (_, i) => (i < field.from ? SKY_HALF : field.half));
  let at = 0;
  for (const [length, , , , options] of profile) {
    for (let k = at; k < at + length && k < count; k++) raw[k] = options?.wide ?? SKY_HALF;
    at += length;
  }
  const EASE = 10;
  return Float32Array.from(raw, (_, i) => {
    let sum = 0;
    for (let k = -EASE; k <= EASE; k++) sum += raw[Math.max(0, Math.min(count - 1, i + k))];
    return sum / (EASE * 2 + 1);
  });
}

/**
 * @param {!Array<!Array<number>>} corners Four [x, y, z, u, v] corners.
 * @return {!THREE.BufferGeometry} The quad they make.
 */
function flatQuad(corners) {
  const order = [0, 1, 2, 0, 2, 3];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((n) => corners[n].slice(0, 3)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((n) => corners[n].slice(3)), 2));
  g.computeVertexNormals();
  return g;
}

/** @return {!THREE.Group} A campus golf cart: white body, green canopy on posts, four wheels, facing +x. */
function golfCart() {
  const group = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({color: '#f1f1ec'});
  const green = new THREE.MeshLambertMaterial({color: '#1f7a52'});
  const black = new THREE.MeshLambertMaterial({color: '#1c1c1f'});
  const add = (geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    group.add(m);
  };
  add(new THREE.BoxGeometry(2.4, 0.7, 1.3), white, 0, 0.65, 0);
  add(new THREE.BoxGeometry(0.6, 0.5, 1.2), white, 0.85, 1.2, 0);
  add(new THREE.BoxGeometry(0.5, 0.5, 1.1), green, -0.4, 1.2, 0);
  add(new THREE.BoxGeometry(2.5, 0.08, 1.4), green, 0, 2.15, 0);
  for (const [x, z] of [[1.05, 0.6], [1.05, -0.6], [-1.05, 0.6], [-1.05, -0.6]]) {
    add(new THREE.BoxGeometry(0.06, 1.2, 0.06), black, x, 1.55, z);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 12), black);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x * 0.85, 0.3, z * 1.12);
    group.add(wheel);
  }
  return group;
}

/** @return {!THREE.CanvasTexture} A spring pad: green, coiled, with an arrow pointing along u. */
function springTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#0f3d2a';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#28e08a';
  g.lineWidth = 6;
  for (let r = 18; r < 64; r += 14) {
    g.beginPath();
    g.arc(64, 64, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(98, 64);
  g.lineTo(64, 36);
  g.lineTo(64, 54);
  g.lineTo(30, 54);
  g.lineTo(30, 74);
  g.lineTo(64, 74);
  g.lineTo(64, 92);
  g.closePath();
  g.fill();
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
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

/**
 * The road's end, u along it once: asphalt breaking up into nothing.
 * @param {!HTMLCanvasElement} asphalt
 * @param {number} length The stretch's length and width, in meters.
 * @param {number} width
 * @param {boolean} fadeIn Whether it fades in along u, rather than out.
 * @return {!THREE.CanvasTexture}
 */
function fadeTexture(asphalt, length, width, fadeIn) {
  const PER_METER = 24;
  const TILE = 9;
  const c = document.createElement('canvas');
  c.width = Math.round(length * PER_METER);
  c.height = Math.round(width * PER_METER);
  const g = c.getContext('2d');
  const tile = TILE * PER_METER;
  for (let x = 0; x < c.width; x += tile) for (let y = 0; y < c.height; y += tile) g.drawImage(asphalt, x, y, tile, tile);
  g.globalCompositeOperation = 'destination-out';
  const [solid, gone] = fadeIn ? [c.width, 0] : [0, c.width];
  const fade = g.createLinearGradient(solid, 0, gone, 0);
  fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  fade.addColorStop(0.35, 'rgba(0, 0, 0, 0.15)');
  fade.addColorStop(0.95, 'rgba(0, 0, 0, 1)');
  g.fillStyle = fade;
  g.fillRect(0, 0, c.width, c.height);
  // Tufts of grass coming through, thicker toward the end.
  for (let n = 0; n < 2600; n++) {
    const u = Math.sqrt(Math.random());
    g.globalAlpha = 0.25 + 0.5 * u;
    g.beginPath();
    g.ellipse(solid + (gone - solid) * u, Math.random() * c.height, 4 + Math.random() * 16, 2 + Math.random() * 6, 0, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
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

/** The title logo's font, as on the title screen. */
const LOGO_FONT = '"Mayro Kart Retro", "Saira", sans-serif';

/**
 * Paints the start and finish banner: the game's logo, as on the title
 * screen, on deep blue between checkered edges.
 * @param {!HTMLCanvasElement=} c A canvas to paint over, or a new one.
 * @return {!HTMLCanvasElement}
 */
function paintBanner(c = document.createElement('canvas')) {
  c.width = 2048;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#18306e';
  g.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 128; i++) {
    g.fillStyle = (i + Math.floor(i / 64)) % 2 ? '#111' : '#fff';
    g.fillRect((i % 64) * 32, i < 64 ? 0 : 224, 32, 32);
  }
  g.lineJoin = 'round';
  g.textBaseline = 'middle';
  const top = `138px ${LOGO_FONT}`;
  const main = `212px ${LOGO_FONT}`;
  g.font = top;
  const topWidth = g.measureText('WASHU').width;
  g.font = main;
  const mainWidth = g.measureText('KART').width;
  const gap = 44;
  const left = 1024 - (topWidth + gap + mainWidth) / 2;
  const y = 136;

  // WASHU: white over a heavy ink outline, tipped back a little.
  g.save();
  g.translate(left + topWidth / 2, y);
  g.rotate(-0.05);
  g.font = top;
  g.textAlign = 'center';
  g.strokeStyle = '#111';
  g.lineWidth = 26;
  g.strokeText('WASHU', 0, 0);
  g.fillStyle = '#fff';
  g.fillText('WASHU', 0, 0);
  g.restore();

  // KART: an offset ink shadow, a white keyline, and the beveled red fill.
  const x = left + topWidth + gap;
  g.font = main;
  g.textAlign = 'left';
  g.strokeStyle = '#111';
  g.lineWidth = 40;
  g.strokeText('KART', x + 6, y + 8);
  g.strokeStyle = '#fff';
  g.lineWidth = 20;
  g.strokeText('KART', x, y);
  const red = g.createLinearGradient(0, y - 80, 0, y + 80);
  red.addColorStop(0, '#ff6b5e');
  red.addColorStop(0.45, '#e01b24');
  red.addColorStop(0.55, '#8e0a12');
  red.addColorStop(1, '#c3141d');
  g.fillStyle = red;
  g.fillText('KART', x, y);
  return c;
}

/**
 * A gantry over the start or the finish, with a checkered line under it.
 * @param {!Object} track
 * @param {number} i The route sample it stands at.
 * @param {!Object} world
 * @param {function(number, number): number} floorAt
 * @param {boolean} sky Whether it stands on a deck in the sky.
 * @param {boolean=} flagged Whether it's a finish of its own, dressed with checkered flags.
 * @return {!THREE.Group}
 */
function gantry(track, i, world, floorAt, sky, flagged = false) {
  const group = new THREE.Group();
  const x = track.x[i];
  const z = track.z[i];
  const y = floorAt(x, z);
  group.position.set(x, y, z);
  group.rotation.y = -Math.atan2(track.tz[i], track.tx[i]);
  const HALF = 7;

  const banner = new THREE.CanvasTexture(paintBanner());
  banner.colorSpace = THREE.SRGBColorSpace;
  banner.anisotropy = 4;
  // The logo's font may still be loading; the banner is painted again once it's in.
  document.fonts.load(`80px ${LOGO_FONT}`).then(() => {
    paintBanner(banner.image);
    banner.needsUpdate = true;
  });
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
  const [tx, tz] = [track.tx[i], track.tz[i]];
  const corners = [[-0.8, -HALF], [0.8, -HALF], [0.8, HALF], [-0.8, HALF]]
      .map(([a, b]) => [x + a * tx - b * tz, z + a * tz + b * tx, (a + 0.8) / 1.6, (HALF - b) / (HALF * 2)]);
  // On a deck in the sky the line is a flat quad just above it; on the
  // ground it's draped over the ground's own triangles.
  const lay = sky ? flatQuad(corners.map(([px, pz, u, v]) => [px, floorAt(px, pz) + 0.07, pz, u, v])) :
    world.layOn([corners], 0.14);
  const line = new THREE.Mesh(lay,
      new THREE.MeshLambertMaterial({map: checkTexture, polygonOffset: true, polygonOffsetFactor: -4,
        side: THREE.DoubleSide}));
  if (flagged) flags(group, checkTexture, pole, HALF);
  return new THREE.Group().add(group, line);
}

/** Flies checkered flags off tall poles in a line down each side of a finish. */
function flags(group, texture, pole, half) {
  const cloth = new THREE.MeshLambertMaterial({map: texture, side: THREE.DoubleSide});
  const flag = new THREE.PlaneGeometry(3.4, 2.1, 10, 1);
  // A ripple along the cloth, more toward its free end.
  const p = flag.attributes.position;
  for (let n = 0; n < p.count; n++) {
    const along = (p.getX(n) + 1.7) / 3.4;
    p.setZ(n, Math.sin(along * 7) * 0.28 * along);
  }
  flag.computeVertexNormals();
  for (const along of [-18, -9, 0, 9]) {
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 9, 10), pole);
      post.position.set(along, 3.5, side * (half + 1.4));
      const f = new THREE.Mesh(flag, cloth);
      f.position.set(along + 1.8, 6.8, side * (half + 1.4));
      group.add(post, f);
    }
  }
}
