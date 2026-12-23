/**
 * @fileoverview The Skyway: a stretch of the race lifted off the campus
 * into the sky, a glowing deck with neon rails, kickers and open gaps, and
 * a hoop over each gap to fly through. It gives the ground the height a
 * kart rides on, and says where a kart that falls through a gap belongs.
 */

import * as THREE from 'three';
import {AIR_GRAVITY} from './kart.js';
import {elevation, fitProfile, profileLength} from './race.js';
import {limestoneTexture, pavingTexture} from './textures.js';

/** How far beyond the track's edge the deck and its rails reach, in meters. */
const DECK_EDGE = 2;
/** How far beyond the track's edge the rails stop a kart's middle: the deck's edge, less a kart's radius. */
const RAIL_STOP = DECK_EDGE - 1.1;
/** How far beside the deck a kart that went over the side still counts as having fallen off it. */
const FALL_REACH = 30;
/** How fast a kart in the air is turned onto the deck's line, in radians a second. */
const GUIDE = 0.6;
/** Seconds after touching a rail that a kart keeps turning to run along it. */
const RAIL_TURN = 0.18;
const DECK_THICKNESS = 0.35;
/**
 * How far the deck is drawn above the height karts ride at: a hair, but where
 * it leaves the ground as much as the road there, easing off over so many
 * samples, so neither pokes through the other.
 */
const SURFACE = {deck: 0.03, road: 0.14, over: 10};
/** How far a cut's deck tucks under the main one where they join. */
const TUCK = 0.08;
/** Meters of deck to each repeat of its panels, and of its chevrons, and how fast those run along it, in m/s. */
const PANELS = 18;
const CHEVRONS = {every: 9, speed: 5, share: 0.3, over: 0.03};
/** How many strips across the deck is drawn in where it follows the ground, so it bends with it. */
const STRIPS = 8;
/** Deck slices per route sample, so ramps curve smoothly. */
const SLICES = 4;
const RAIL_HEIGHT = 0.7;
/** A stone deck: how thick it is, its parapet's height and its battlements' height, width and spacing, in meters. */
const STONE = {thick: 1.4, parapet: 0.5, merlon: 1, width: 1, every: 1.9};
/** Meters across each cell of the grid that finds the samples near a point. */
const CELL = 24;
/**
 * A hoop beyond each gap's lip: how far past it, in meters, its radius, and
 * how far apart a chain of them hang. Each hangs where a kart that hit the
 * kicker boosting flies, and one that didn't flies under.
 */
const HOOP = {beyond: 23, radius: 2.4, chain: 14};
/** How fast a kart off a kicker at full boost is going, and climbing, in m/s, and the air's gravity. */
const BOOSTED = {speed: 36, climb: 7.8, gravity: 12};
/** Samples between the boost pads along a deck's outer edges. */
const EDGE_PAD_EVERY = 12;
/**
 * A flight steered to where it comes down: how fast a kart leaves the lip
 * upward, in m/s; the seconds over which the steering takes hold;
 * the most it moves a kart across, in meters, so a pack comes down side by
 * side; how close to the lip it catches one, in meters along and up; and
 * how many seconds before touchdown it lets go.
 */
const AIM = {climb: 13.5, ease: 0.35, lane: 3.2, catch: 16, height: 7, release: 0.3};
/** Samples short of a long flight's lip that a reset puts a racer back at. */
const RUN_UP = 10;
/** Samples between the pads of a row across a deck, as a share of its half width. */
const ROW = [-0.6, 0, 0.6];
/** The boost and hype a kart earns flying through a hoop. */
const HOOP_BOOST = 0.8;
const HOOP_HYPE = 0.06;
/** Seconds a hoop flashes after a kart flies through it, and how much it swells. */
const HOOP_FLASH = {time: 0.4, swell: 0.2};
const HOOP_COLOR = new THREE.Color('#ffd84a');
const HOOP_LIT = new THREE.Color('#ffffff');
/** Samples either side of a gap, or of a kicker, too lively for item boxes. */
const NEAR_GAP = 14;
const NEAR_KICKER = 8;

/** The Skyway. */
export class Skyway {
  /**
   * @param {!Object} track The route, from buildTrack.
   * @param {!Object} world The campus, from buildWorld.
   * @param {!Float32Array} half The track's half width at each sample.
   * @param {number} start The route sample it lifts off at.
   * @param {!Array<!Array>} profile Its pieces, as SKYWAY in race.js.
   * @param {?number=} base A height its profile is measured up from, rather
   *     than the ground under it, so the deck runs level over hills.
   * @param {?Object=} cut A cut across it, as SKY_CIRCUIT's in race.js.
   */
  constructor(track, world, half, start, profile, base = null, cut = null) {
    this.track = track;
    this.world = world;
    this.half = half;
    this.start = start;
    this.profile = profile;
    this.base = base;
    this.length = profileLength(profile);
    this.group = new THREE.Group();
    /** @type {!Array<{x: number, z: number, i: number}>} Where its boost pads are, for the course to fire. */
    this.pads = [];
    /** @type {!Array<!Object>} Its cuts, from addCut. */
    this.cuts = [];
    /**
     * Its hoops, facing along the route, and how far each still has to go in its flash, from 1 to 0.
     * @type {!Array<{center: !THREE.Vector3, tx: number, tz: number, ring: !THREE.Mesh, flash: number}>}
     */
    this.hoops = [];
    /** @type {!WeakMap<!Object, !Array<number>>} Which side of each hoop each kart was last on. */
    this.hoopSides = new WeakMap();
    /** @type {!Array<!Object>} Its steered flights: the samples each leaves from, and where it comes down. */
    this.flights = [];
    /** @type {!WeakMap<!Object, {flight: !Object, lane: number, age: number}>} The flight each kart is on. */
    this.flying = new WeakMap();
    const t = track;
    const ids = Array.from({length: this.length + 1}, (_, k) => (start + k) % t.count);
    const xs = ids.map((i) => t.x[i]);
    const zs = ids.map((i) => t.z[i]);
    const reach = Math.max(...ids.map((i) => half[i])) + DECK_EDGE + 2;
    this.box = [Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach];
    /** @type {!Map<string, !Array<number>>} Samples into the Skyway, by grid cell. */
    this.cells = new Map();
    for (let k = 0; k <= this.length; k++) {
      const key = `${Math.floor(xs[k] / CELL)},${Math.floor(zs[k] / CELL)}`;
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(k);
    }
    if (cut) this.addCut(cut);
    this.build();
    for (const c of this.cuts) this.buildCut(c);
  }

  /** @return {?number} The deck's height s samples in, above its base or the ground; null over a gap. */
  elevation(s) {
    return elevation(this.profile, s);
  }

  /** @return {number} The height of the deck's top at (x, z), h above its base or the ground there. */
  top(x, z, h) {
    return (this.base ?? this.world.groundAt(x, z)) + h;
  }

  /** @return {number} The route sample s samples into the Skyway. */
  sample(s) {
    return (this.start + Math.floor(s)) % this.track.count;
  }

  /**
   * Where a point is along the Skyway.
   * @param {number} x
   * @param {number} z
   * @param {number=} margin How far beyond the track's edge still counts.
   * @return {?{s: number, side: number, i: number}} Samples from its start,
   *     meters left of its middle and the nearest route sample, or null if
   *     the point is off the deck's footprint.
   */
  locate(x, z, margin = DECK_EDGE) {
    const [x0, z0, x1, z1] = this.box;
    const out = margin - DECK_EDGE;
    if (x < x0 - out || x > x1 + out || z < z0 - out || z > z1 + out) return null;
    const t = this.track;
    let best = -1;
    let bestD = Infinity;
    const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    const reach = Math.ceil(margin / CELL) + 1;
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        for (const k of this.cells.get(`${cx + dx},${cz + dz}`) || []) {
          const i = this.sample(k);
          const d = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = k;
          }
        }
      }
    }
    if (best < 0) return null;
    const i = this.sample(best);
    const along = (x - t.x[i]) * t.tx[i] + (z - t.z[i]) * t.tz[i];
    const side = (x - t.x[i]) * t.tz[i] - (z - t.z[i]) * t.tx[i];
    const s = best + along / t.step;
    if (s < 0 || s > this.length) return null;
    if (Math.abs(side) > this.half[i] + margin) return null;
    return {s, side, i};
  }

  /**
   * @param {number} x
   * @param {number} z
   * @return {number} How high the deck lifts the ground at (x, z); 0 off
   *     it and over its gaps.
   */
  heightAt(x, z) {
    const at = this.locate(x, z);
    const h = at ? this.elevation(at.s) : null;
    const deck = h === null ? 0 : this.top(x, z, h) - this.world.groundAt(x, z);
    const cut = this.onCut(x, z);
    return cut ? Math.max(deck, this.top(x, z, cut.h) - this.world.groundAt(x, z)) : deck;
  }

  /**
   * Notes a cut: a narrow deck with no rails straight from one route sample
   * to another, rising and falling by its own profile along it.
   * @param {{from: number, to: number, half: number, profile: !Array<!Array>}} cut
   */
  addCut({from, to, half, profile}) {
    const t = this.track;
    const [ax, az, bx, bz] = [t.x[from], t.z[from], t.x[to], t.z[to]];
    const length = Math.hypot(bx - ax, bz - az);
    const fitted = fitProfile(profile, Math.round(length / t.step));
    this.cuts.push({ax, az, dx: (bx - ax) / length, dz: (bz - az) / length, length, half, profile: fitted,
      n: profileLength(fitted)});
  }

  /** Builds a cut's deck, from where it leaves the main deck to where it's back under it. */
  buildCut(cut) {
    const t = this.track;
    const {ax, az, length, half, profile: fitted} = cut;
    /** The main deck's top at a point, or null off it. */
    const main = (x, z) => {
      const at = this.locate(x, z);
      const h = at ? this.elevation(at.s) : null;
      return h === null ? null : this.top(x, z, h);
    };
    const point = (s, side, h) => {
      const along = s / cut.n * length;
      const [px, pz] = [ax + cut.dx * along + cut.dz * side, az + cut.dz * along - cut.dx * side];
      const under = main(px, pz);
      const p = new THREE.Vector3(px, under === null ? this.top(px, pz, h) : under - TUCK, pz);
      p.joined = under !== null;
      return p;
    };
    const [deck, kicker] = this.deckMaterials;
    const [chevrons, hot] = this.chevronMaterials;
    const belly = new THREE.MeshBasicMaterial({color: '#141a33', side: THREE.DoubleSide});
    let at = 0;
    for (const [n, from0, to0, how] of fitted) {
      if (how !== 'gap') {
        const tops = [];
        const sides = [];
        const uv = [];
        const marks = [];
        const marksUv = [];
        const steps = Math.max(1, n * SLICES);
        for (let k = 0; k < steps; k++) {
          const [a, b] = [at + n * k / steps, at + n * (k + 1) / steps];
          const [ha, hb] = [elevation(fitted, Math.min(a + 1e-6, at + n - 1e-6)) + 0.03,
            elevation(fitted, Math.max(b - 1e-6, at + 1e-6)) + 0.03];
          const [la, ra, lb, rb] = [point(a, half, ha), point(a, -half, ha), point(b, half, hb), point(b, -half, hb)];
          // Hidden under the main deck.
          if (la.joined && ra.joined && lb.joined && rb.joined) continue;
          tops.push(la, lb, rb, la, rb, ra);
          // Its panels as near square as the main deck's.
          const [u0, u1] = [a * t.step / (half * 2), b * t.step / (half * 2)];
          uv.push(0, u0, 0, u1, 1, u1, 0, u0, 1, u1, 1, u0);
          const w = half * CHEVRONS.share * 1.4;
          const [ca, da, cb, db] = [point(a, w, ha), point(a, -w, ha), point(b, w, hb), point(b, -w, hb)];
          if (![ca, da, cb, db].some((p) => p.joined)) {
            for (const p of [ca, da, cb, db]) p.y += CHEVRONS.over;
            marks.push(ca, cb, db, ca, db, da);
            const [v0, v1] = [a * t.step / CHEVRONS.every * 2, b * t.step / CHEVRONS.every * 2];
            marksUv.push(0, v0, 0, v1, 1, v1, 0, v0, 1, v1, 1, v0);
          }
          const down = (p) => p.clone().setY(p.y - DECK_THICKNESS);
          sides.push(la, down(la), down(lb), la, down(lb), lb, ra, rb, down(rb), ra, down(rb), down(ra),
            down(la), down(ra), down(rb), down(la), down(rb), down(lb));
        }
        const g = new THREE.BufferGeometry().setFromPoints(tops);
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        const rising = to0 > from0 && how === 'line';
        const top = new THREE.Mesh(g, rising ? kicker : deck);
        top.material.side = THREE.DoubleSide;
        this.group.add(top, new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(sides), belly));
        this.addChevrons(marks, marksUv, rising ? hot : chevrons);
      }
      at += n;
    }
  }

  /**
   * @param {number} x
   * @param {number} z
   * @param {number=} margin How far beyond a cut's edge still counts.
   * @return {?{h: ?number, cut: !Object, side: number}} The cut (x, z) is
   *     on, its deck's height above the base there (null over its gap), and
   *     how far off its middle; null if on none.
   */
  onCut(x, z, margin = 0) {
    for (const cut of this.cuts) {
      const [rx, rz] = [x - cut.ax, z - cut.az];
      const along = rx * cut.dx + rz * cut.dz;
      const side = rx * cut.dz - rz * cut.dx;
      if (along < 0 || along > cut.length || Math.abs(side) > cut.half + margin) continue;
      return {h: elevation(cut.profile, along / cut.length * cut.n), cut, side};
    }
    return null;
  }

  /**
   * Where a kart on the ground under or beside the Skyway, having fallen
   * through a gap or over the side, goes back up to.
   * @param {number} x
   * @param {number} z
   * @return {?number} The route sample to put it back on, past any gap it
   *     fell through; null if (x, z) isn't under or beside the deck.
   */
  fallAt(x, z) {
    const at = this.locate(x, z, DECK_EDGE + FALL_REACH);
    if (!at) return null;
    const h = this.elevation(at.s);
    if (h !== null) {
      const lifted = this.top(x, z, h) - this.world.groundAt(x, z);
      return lifted > 1.2 ? this.sample(Math.min(this.length, Math.ceil(at.s) + 2)) : null;
    }
    let end = 0;
    for (const [length] of this.profile) {
      end += length;
      if (at.s < end) return this.sample(end + 1);
    }
    return null;
  }

  /**
   * Where a racer reset on one of the long flights goes back to: short of its
   * ramp's lip, so a reset never skips it.
   * @param {number} i A route sample.
   * @return {number} The sample to set it down at; i itself off those flights.
   */
  runUp(i) {
    const flight = this.flights.find((f) => i >= f.a && i < f.b);
    return flight ? flight.a - RUN_UP : i;
  }

  /**
   * Eases a kart flying off a kicker round onto the deck's line, so a long
   * jump on a gently bending route still comes down on the landing.
   * @param {!Object} k The Kart.
   * @param {number} dt
   */
  guide(k, dt) {
    if (this.aim(k, dt) || !k.launched) return;
    // Over a cut, along the cut; otherwise along the deck.
    const cut = this.onCut(k.x, k.z, 3);
    const at = cut ? null : this.locate(k.x, k.z, DECK_EDGE + 3);
    if (!cut && !at) return;
    const t = this.track;
    const speed = Math.hypot(k.vx, k.vz);
    const want = cut ? Math.atan2(cut.cut.dz, cut.cut.dx) : Math.atan2(t.tz[at.i], t.tx[at.i]);
    let turn = want - Math.atan2(k.vz, k.vx);
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    // Drifting off the middle, aim back toward it.
    turn += Math.max(-0.15, Math.min(0.15, (cut ? cut.side : at.side) * 0.03));
    const step = Math.max(-GUIDE * dt, Math.min(GUIDE * dt, turn));
    const heading = Math.atan2(k.vz, k.vx) + step;
    k.vx = Math.cos(heading) * speed;
    k.vz = Math.sin(heading) * speed;
    k.heading += step;
  }

  /**
   * Steers a kart on one of the long flights so it comes down where the
   * flight ends, however fast or crooked it left.
   * @param {!Object} k The Kart.
   * @param {number} dt
   * @return {boolean} Whether it's on one.
   */
  aim(k, dt) {
    if (!k.launched) {
      this.flying.delete(k);
      k.steered = false;
      return false;
    }
    let on = this.flying.get(k);
    if (!on) {
      const past = (f) => (k.x - f.start.x) * f.dx + (k.z - f.start.z) * f.dz;
      const flight = this.flights.find((f) => Math.abs(k.y - f.start.y) < AIM.height && past(f) > -3 && past(f) < AIM.catch &&
          Math.hypot(k.x - f.start.x, k.z - f.start.z) < AIM.catch && k.vx * f.dx + k.vz * f.dz > 0);
      if (!flight) return false;
      const side = (k.x - flight.start.x) * flight.side.x + (k.z - flight.start.z) * flight.side.z;
      on = {flight, lane: Math.max(-1, Math.min(1, side / flight.half)) * AIM.lane, age: 0};
      this.flying.set(k, on);
      // Every kart gets the air the ramp promises, however fast it took it, so
      // the hoops hang on its way.
      k.vy = flight.climb;
    }
    k.steered = true;
    on.age += dt;
    const {to, side} = on.flight;
    const drop = Math.max(0, k.vy * k.vy + 2 * AIR_GRAVITY * (k.y - to.y));
    const left = Math.max(0.05, (k.vy + Math.sqrt(drop)) / AIR_GRAVITY);
    const hold = Math.min(1, on.age / AIM.ease);
    // On its line by now: steered to the last instant, it would brake to a stop over the spot.
    if (left < AIM.release) return true;
    k.vx += ((to.x + side.x * on.lane - k.x) / left - k.vx) * hold;
    k.vz += ((to.z + side.z * on.lane - k.z) / left - k.vz) * hold;
    const turn = Math.atan2(k.vz, k.vx) - k.heading;
    k.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 6);
    return true;
  }

  /**
   * Plans a steered flight over a gap: from its lip to the middle of the
   * track past its far side, on the deck there or on the ground.
   * @param {number} from Samples in to the lip.
   * @param {number} to Samples in to where it comes down.
   * @param {number} lip The lip's height above the base.
   * @param {number} hoops How many to hang along it.
   */
  planFlight(from, to, lip, hoops) {
    const t = this.track;
    const i = (this.start + to) % t.count;
    const h = to <= this.length ? this.elevation(to) : null;
    const y = h === null ? this.landing(t.x[i], t.z[i]) : this.top(t.x[i], t.z[i], h);
    this.addFlight(this.sample(from), i, this.point(from, 0, lip), y, AIM.climb, hoops);
  }

  /** @return {number} What a kart falling at (x, z), off the deck, comes down on: the water or the ground. */
  landing(x, z) {
    return this.world.waterAt(x, z) ?? this.world.groundAt(x, z);
  }

  /**
   * Adds a steered flight.
   * @param {number} a The route sample its lip is at.
   * @param {number} b The one it comes down at, in the middle of the track.
   * @param {!THREE.Vector3} start The lip's middle.
   * @param {number} y The height it comes down at.
   * @param {number} climb How fast karts leave the lip upward, in m/s.
   * @param {number} hoops How many to hang along it.
   */
  addFlight(a, b, start, y, climb, hoops) {
    const t = this.track;
    const to = new THREE.Vector3(t.x[b], y, t.z[b]);
    const time = (climb + Math.sqrt(climb ** 2 + 2 * AIR_GRAVITY * (start.y - y))) / AIR_GRAVITY;
    const [dx, dz] = [to.x - start.x, to.z - start.z];
    const d = Math.hypot(dx, dz);
    const [ux, uz] = [dx / d, dz / d];
    // Its left, as the deck's.
    this.flights.push({a, b, start, to, climb, dx: ux, dz: uz, side: {x: uz, z: -ux}, half: this.half[a]});
    for (let n = 1; n <= hoops; n++) {
      const u = n / (hoops + 1);
      const at = start.clone().lerp(to, u);
      at.y = start.y + 0.6 + climb * time * u - AIR_GRAVITY / 2 * (time * u) ** 2;
      this.addHoop(at, ux, uz);
    }
  }

  /**
   * Keeps a kart on the deck: the rails stop one at deck height, though a
   * kart flying above them carries on over.
   * @param {!Object} k The Kart.
   */
  contain(k) {
    const at = this.locate(k.x, k.z, DECK_EDGE + 3);
    if (!at) return;
    const h = this.elevation(at.s);
    if (h === null || this.open(at.s) || k.y > this.top(k.x, k.z, h) + RAIL_HEIGHT + 0.4) return;
    const limit = this.half[at.i] + RAIL_STOP;
    const over = Math.abs(at.side) - limit;
    if (over <= 0 || over > 3) return;
    const t = this.track;
    const side = Math.sign(at.side);
    // The deck's left, as a unit vector: (tz, -tx).
    const [nx, nz] = [t.tz[at.i] * side, -t.tx[at.i] * side];
    k.x -= nx * over;
    k.z -= nz * over;
    const out = k.vx * nx + k.vz * nz;
    if (out > 0) {
      k.vx -= 1.3 * out * nx;
      k.vz -= 1.3 * out * nz;
      // As off any wall, the kart turns to run along it rather than sticking.
      k.wall = {nx: -nx, nz: -nz, time: RAIL_TURN};
      if (out > 6) k.events.push('bonk');
    }
  }

  /** @return {boolean} Whether route sample i runs on or over the Skyway. */
  covers(i) {
    const k = (i - this.start + this.track.count) % this.track.count;
    return k <= this.length;
  }

  /**
   * @param {number} i A route sample.
   * @return {boolean} Whether the deck there runs steady: away from gaps and
   *     kickers, where item boxes can sit.
   */
  calm(i) {
    const k = (i - this.start + this.track.count) % this.track.count;
    let at = 0;
    for (const [length, from, to, how] of this.profile) {
      const near = how === 'gap' ? NEAR_GAP : how === 'line' && to > from ? NEAR_KICKER : -1;
      if (near >= 0 && k > at - near && k < at + length + near) return false;
      at += length;
    }
    return true;
  }

  /**
   * A point on the Skyway s samples in, side meters left of its middle, at
   * the deck's height there.
   * @return {!THREE.Vector3}
   */
  point(s, side, h) {
    const t = this.track;
    const i = this.sample(s);
    const j = (i + 1) % t.count;
    const f = s - Math.floor(s);
    const x = t.x[i] + (t.x[j] - t.x[i]) * f;
    const z = t.z[i] + (t.z[j] - t.z[i]) * f;
    const tx = t.tx[i] + (t.tx[j] - t.tx[i]) * f;
    const tz = t.tz[i] + (t.tz[j] - t.tz[i]) * f;
    const [px, pz] = [x + tz * side, z - tx * side];
    return new THREE.Vector3(px, this.top(px, pz, h), pz);
  }

  /** @return {number} The deck's half width s samples in, rails included. */
  width(s) {
    return this.half[this.sample(s)] + DECK_EDGE;
  }

  /** Lays the glowing chevrons that run along the middle of a deck. */
  addChevrons(points, uv, material) {
    if (!points.length) return;
    const g = new THREE.BufferGeometry().setFromPoints(points);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(g, material);
    mesh.renderOrder = 1;
    this.group.add(mesh);
  }

  /** @return {number} How far the deck is drawn above where karts ride, s samples in. */
  lift(s) {
    if (this.base !== null) return SURFACE.deck;
    return SURFACE.road + (SURFACE.deck - SURFACE.road) * Math.min(1, s / SURFACE.over);
  }

  /** Builds the deck, its rails, the hoops over the gaps and the boost pads. */
  build() {
    const deck = new THREE.MeshBasicMaterial({map: deckTexture()});
    const kicker = new THREE.MeshBasicMaterial({map: deckTexture('#6f5a80')});
    const glowing = (color) => new THREE.MeshBasicMaterial({map: chevronTexture(color), transparent: true, depthWrite: false,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4});
    this.chevronMaterials = [glowing('#8fe0ff'), glowing('#ff9a3c')];
    const belly = new THREE.MeshBasicMaterial({color: '#141a33'});
    const rails = [new THREE.MeshBasicMaterial({color: '#ff2e3c'}), new THREE.MeshBasicMaterial({color: '#28e08a'})];
    const glow = new THREE.MeshBasicMaterial({color: '#7fd8ff', transparent: true, opacity: 0.35,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide});
    this.deckMaterials = [deck, kicker];
    let at = 0;
    let lip = 0;
    for (const [length, from, to, how, options] of this.profile) {
      if (how === 'gap' && options?.aim != null) {
        this.planFlight(at, at + length + options.aim, lip, options.hoops);
      } else if (how === 'gap') {
        const hoops = options?.hoops ?? 1;
        for (let n = 1; n <= hoops; n++) {
          const beyond = hoops === 1 ? HOOP.beyond : HOOP.chain * n;
          this.hoop(at + beyond / this.track.step, lip + hoopRise(beyond));
        }
      } else {
        lip = to;
        const rising = to > from && (how === 'line' || how === 'climb');
        if (options?.stone) this.stoneSlab(at, at + length, rising);
        else this.slab(at, at + length, rising ? kicker : deck, belly, rails, glow);
      }
      at += length;
    }
    // Boost pads on the flat before each kicker.
    at = 0;
    this.profile.forEach(([length, , , how], n) => {
      const next = this.profile[n + 1];
      if (how === 'line' && next && next[2] > next[1] && next[3] === 'line') this.pads.push(this.padAt(at + length - 3));
      if (next?.[3] === 'climb') this.padRow(at + length - 3);
      at += length;
    });
    // Boost pads alternating along the outer edges of pieces that call for them.
    at = 0;
    for (const [length, , , , options] of this.profile) {
      if (options?.edgePads) {
        let side = 1;
        for (let s = at + 6; s < at + length - 4; s += EDGE_PAD_EVERY) {
          this.pads.push(this.padAt(s, side * (this.half[this.sample(s)] - 2.2)));
          side = -side;
        }
      }
      if (options?.boosts) for (let s = at + options.boosts; s < at + length - 6; s += options.boosts) this.padRow(s);
      at += length;
    }
  }

  /** Lays boost pads right across the deck s samples in, so none can be missed. */
  padRow(s) {
    for (const across of ROW) this.pads.push(this.padAt(s, across * this.half[this.sample(s)]));
  }

  /** @return {?Object} The options of the profile piece s samples in, if it has any. */
  options(s) {
    let at = 0;
    for (const piece of this.profile) {
      if (s < at + piece[0]) return piece[4] || null;
      at += piece[0];
    }
    return null;
  }

  /** @return {boolean} Whether the deck s samples in has no rails, so a kart can go over the edge. */
  open(s) {
    return Boolean(this.options(s)?.open);
  }

  /**
   * Adds a stretch of deck built like a castle roof: flagstones between
   * battlements, with glowing chevrons only where it's a ramp.
   */
  stoneSlab(s0, s1, rising) {
    const t = this.track;
    this.stone ||= {flags: new THREE.MeshLambertMaterial({map: pavingTexture(), side: THREE.DoubleSide}),
      wall: new THREE.MeshLambertMaterial({map: limestoneTexture(), side: THREE.DoubleSide})};
    const h = (s) => this.elevation(Math.min(Math.max(s, s0 + 1e-6), s1 - 1e-6)) + SURFACE.deck;
    const ribbon = (left, right, material, tile, steps = Math.round((s1 - s0) * 2)) => {
      const points = [];
      const uv = [];
      for (let k = 0; k < steps; k++) {
        const [a, b] = [s0 + (s1 - s0) * k / steps, s0 + (s1 - s0) * (k + 1) / steps];
        const [la, lb, rb, ra] = [left(a), left(b), right(b), right(a)];
        points.push(la, lb, rb, la, rb, ra);
        const [u0, u1, v] = [a * t.step / tile, b * t.step / tile, la.distanceTo(ra) / tile];
        uv.push(u0, 0, u1, 0, u1, v, u0, 0, u1, v, u0, v);
      }
      const g = new THREE.BufferGeometry().setFromPoints(points);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      this.group.add(new THREE.Mesh(g, material));
    };
    const line = (side, up) => (s) => this.point(s, side * this.width(s), h(s) + up);
    ribbon(line(1, 0), line(-1, 0), this.stone.flags, 3.2);
    ribbon(line(1, -STONE.thick), line(-1, -STONE.thick), this.stone.wall, 3.2);
    const blocks = [];
    for (const side of [1, -1]) {
      ribbon(line(side, -STONE.thick), line(side, STONE.parapet), this.stone.wall, 3.2);
      for (let s = s0 + 0.5; s < s1; s += STONE.every / t.step) blocks.push([s, side]);
    }
    const merlons = new THREE.InstancedMesh(new THREE.BoxGeometry(STONE.width, STONE.merlon + 0.3, 0.5), this.stone.wall, blocks.length);
    const m = new THREE.Matrix4();
    blocks.forEach(([s, side], n) => {
      const i = this.sample(s);
      const p = line(side, STONE.parapet + STONE.merlon / 2 - 0.15)(s);
      m.makeRotationY(-Math.atan2(t.tz[i], t.tx[i])).setPosition(p);
      merlons.setMatrixAt(n, m);
    });
    this.group.add(merlons);
    if (!rising) return;
    const marks = [];
    const uv = [];
    const share = CHEVRONS.share * 1.2;
    const mark = (side) => (s) => this.point(s, side * this.width(s) * share, h(s) + CHEVRONS.over);
    const steps = Math.round((s1 - s0) * 2);
    for (let k = 0; k < steps; k++) {
      const [a, b] = [s0 + (s1 - s0) * k / steps, s0 + (s1 - s0) * (k + 1) / steps];
      marks.push(mark(1)(a), mark(1)(b), mark(-1)(b), mark(1)(a), mark(-1)(b), mark(-1)(a));
      const [v0, v1] = [a * t.step / CHEVRONS.every * 2, b * t.step / CHEVRONS.every * 2];
      uv.push(0, v0, 0, v1, 1, v1, 0, v0, 1, v1, 1, v0);
    }
    this.addChevrons(marks, uv, this.chevronMaterials[1]);
  }

  /** Adds the deck from s0 to s1 samples in: a slab with a rail along each side. */
  slab(s0, s1, top, belly, rails, glow) {
    const steps = Math.max(1, Math.round((s1 - s0) * SLICES));
    const tops = [];
    const sides = [];
    const unders = [];
    const railQuads = [[], []];
    const glows = [];
    const uv = [];
    const marks = [];
    const marksUv = [];
    const t = this.track;
    for (let n = 0; n < steps; n++) {
      const [a, b] = [s0 + (s1 - s0) * n / steps, s0 + (s1 - s0) * (n + 1) / steps];
      // A hair inside each end, so a piece meets its neighbor cleanly.
      const ha = this.elevation(Math.min(a + 1e-6, s1 - 1e-6));
      const hb = this.elevation(Math.max(b - 1e-6, s0 + 1e-6));
      const [wa, wb] = [this.width(a), this.width(b)];
      const corners = (s, w, h) => [this.point(s, w, h), this.point(s, -w, h)];
      const [la, ra] = corners(a, wa, ha + this.lift(a));
      const [lb, rb] = corners(b, wb, hb + this.lift(b));
      const [u0, u1] = [a * t.step / PANELS, b * t.step / PANELS];
      const strips = this.base === null ? STRIPS : 1;
      for (let k = 0; k < strips; k++) {
        const [p, q] = [k / strips, (k + 1) / strips];
        const across = (s, w, h, f) => this.point(s, w * (1 - 2 * f), h + this.lift(s));
        const [pa, pb, qb, qa] = [across(a, wa, ha, p), across(b, wb, hb, p), across(b, wb, hb, q), across(a, wa, ha, q)];
        tops.push(pa, pb, qb, pa, qb, qa);
        uv.push(p, u0, p, u1, q, u1, p, u0, q, u1, q, u0);
      }
      const share = CHEVRONS.share;
      const [ca, da] = corners(a, wa * share, ha + this.lift(a) + CHEVRONS.over);
      const [cb, db] = corners(b, wb * share, hb + this.lift(b) + CHEVRONS.over);
      marks.push(ca, cb, db, ca, db, da);
      const [v0, v1] = [a * t.step / CHEVRONS.every, b * t.step / CHEVRONS.every];
      marksUv.push(0, v0, 0, v1, 1, v1, 0, v0, 1, v1, 1, v0);
      const down = (p) => p.clone().setY(p.y - DECK_THICKNESS);
      sides.push(la, down(la), down(lb), la, down(lb), lb, ra, rb, down(rb), ra, down(rb), down(ra));
      unders.push(down(la), down(ra), down(rb), down(la), down(rb), down(lb));
      for (const [k, [pa, pb]] of [[la, lb], [ra, rb]].entries()) {
        if (this.open((a + b) / 2)) break;
        // Left open where a cut comes through.
        if (this.onCut(pa.x, pa.z, 0.4) || this.onCut(pb.x, pb.z, 0.4)) continue;
        const up = (p) => p.clone().setY(p.y + RAIL_HEIGHT);
        railQuads[k].push(pa, up(pa), up(pb), pa, up(pb), pb);
      }
      // A faint glow hanging under the deck, so it reads as floating.
      const [ga, gb] = [this.point(a, 0, ha - 1.4), this.point(b, 0, hb - 1.4)];
      const across = (p, s, w) => {
        const i = this.sample(s);
        return [p.clone().add(new THREE.Vector3(t.tz[i] * w, 0, -t.tx[i] * w)),
          p.clone().add(new THREE.Vector3(-t.tz[i] * w, 0, t.tx[i] * w))];
      };
      const [gal, gar] = across(ga, a, wa * 0.8);
      const [gbl, gbr] = across(gb, b, wb * 0.8);
      glows.push(gal, gbl, gbr, gal, gbr, gar);
    }
    const mesh = (points, material, uvs) => {
      const g = new THREE.BufferGeometry().setFromPoints(points);
      if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      const m = new THREE.Mesh(g, material);
      this.group.add(m);
      return m;
    };
    const deckMesh = mesh(tops, top, uv);
    deckMesh.material.side = THREE.DoubleSide;
    this.addChevrons(marks, marksUv, this.chevronMaterials[top === this.deckMaterials[1] ? 1 : 0]);
    mesh(sides, belly).material.side = THREE.DoubleSide;
    mesh(unders, belly);
    railQuads.forEach((quads, k) => (mesh(quads, rails[k]).material.side = THREE.DoubleSide));
    mesh(glows, glow).renderOrder = 2;
  }

  /**
   * Adds a neon hoop s samples in, its middle h above the deck's base, for
   * karts to fly through.
   */
  hoop(s, h) {
    const t = this.track;
    const i = this.sample(s);
    this.addHoop(this.point(s, 0, h), t.tx[i], t.tz[i]);
  }

  /** Hangs a hoop at a point, facing along (tx, tz). */
  addHoop(center, tx, tz) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(HOOP.radius, 0.3, 10, 40),
        new THREE.MeshBasicMaterial({color: HOOP_COLOR}));
    ring.position.copy(center);
    ring.rotation.y = -Math.atan2(tz, tx) + Math.PI / 2;
    this.group.add(ring);
    this.hoops.push({center, tx, tz, ring, flash: 0});
  }

  /**
   * Rewards a kart flying through a hoop with a boost and some hype.
   * @param {!Object} k The Kart.
   */
  passHoops(k) {
    const last = this.hoopSides.get(k) || [];
    this.hoops.forEach((h, n) => {
      const [dx, dz] = [k.x - h.center.x, k.z - h.center.z];
      const ahead = dx * h.tx + dz * h.tz;
      // Crossed the hoop's plane this step, inside its ring.
      if (last[n] < 0 && ahead >= 0 && k.launched) {
        const side = dx * h.tz - dz * h.tx;
        if (Math.hypot(side, k.y + 0.6 - h.center.y) < HOOP.radius) {
          k.boost(HOOP_BOOST);
          k.addHype(HOOP_HYPE);
          k.events.push('hoop');
          h.flash = 1;
        }
      }
      last[n] = ahead;
    });
    this.hoopSides.set(k, last);
  }

  /** @return {{x: number, y: number, z: number, i: number}} A boost pad s samples in, drawn on the deck. */
  padAt(s, side = 0) {
    const t = this.track;
    const i = this.sample(s);
    const h = this.elevation(s) + this.lift(s) + 0.05;
    const [l, w] = [1.6, 1.4];
    const quad = [this.point(s - l / t.step, side + w, h), this.point(s + l / t.step, side + w, h),
      this.point(s + l / t.step, side - w, h), this.point(s - l / t.step, side - w, h)];
    const g = new THREE.BufferGeometry().setFromPoints([quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]]);
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    this.padMeshes ||= [];
    this.padMeshes.push(g);
    const center = this.point(s, side, h);
    return {x: center.x, y: center.y, z: center.z, i};
  }

  /**
   * Draws the deck's boost pads with the course's pad material.
   * @param {!THREE.Material} material
   */
  paintPads(material) {
    for (const g of this.padMeshes || []) {
      const m = new THREE.Mesh(g, material);
      m.material.side = THREE.DoubleSide;
      // Over the chevrons under it, and never flickering through the deck far off.
      Object.assign(m.material, {polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8});
      m.renderOrder = 2;
      this.group.add(m);
    }
  }

  /**
   * Runs the chevrons along the deck, and plays out the hoops' flashes.
   * @param {number} time Seconds.
   */
  update(time) {
    const dt = time - (this.updated ?? time);
    this.updated = time;
    for (const h of this.hoops) {
      if (h.flash <= 0) continue;
      h.flash = Math.max(0, h.flash - dt / HOOP_FLASH.time);
      h.ring.scale.setScalar(1 + HOOP_FLASH.swell * Math.sin(h.flash * Math.PI));
      h.ring.material.color.lerpColors(HOOP_COLOR, HOOP_LIT, h.flash);
    }
    for (const m of this.chevronMaterials) m.map.offset.y = -(time * CHEVRONS.speed / CHEVRONS.every) % 1;
  }
}

/**
 * @param {number} beyond Meters past a kicker's lip.
 * @return {number} How high above the lip a kart leaving it at full boost
 *     has its middle there.
 */
function hoopRise(beyond) {
  const t = beyond / BOOSTED.speed;
  return 0.6 + BOOSTED.climb * t - BOOSTED.gravity / 2 * t * t;
}

/** The sharpness of the deck's textures seen at a slant. */
const ANISOTROPY = 8;

/**
 * @param {string=} fill The panels' color.
 * @return {!THREE.CanvasTexture} The deck: dark glass panels edged in light,
 *     u across it and v along it, with a white line down each side.
 */
function deckTexture(fill = '#4a5a8a') {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#2b3558';
  g.fillRect(0, 0, size, size);
  const cell = size / 8;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const [x, y] = [i * cell, j * cell];
      g.fillStyle = fill;
      g.fillRect(x + 4, y + 4, cell - 8, cell - 8);
      // Every other panel a shade lighter, so the deck shows its speed.
      if ((i + j) % 2) {
        g.fillStyle = 'rgba(160, 200, 255, 0.07)';
        g.fillRect(x + 4, y + 4, cell - 8, cell - 8);
      }
      g.strokeStyle = 'rgba(127, 216, 255, 0.4)';
      g.lineWidth = 3;
      g.strokeRect(x + 7, y + 7, cell - 14, cell - 14);
    }
  }
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 30, size);
  g.fillRect(size - 30, 0, 30, size);
  const texture = new THREE.CanvasTexture(c);
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  return texture;
}

/**
 * @param {string} color
 * @return {!THREE.CanvasTexture} A chevron pointing along v, on nothing.
 */
function chevronTexture(color) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(20, 390);
  g.lineTo(256, 170);
  g.lineTo(492, 390);
  g.lineTo(492, 300);
  g.lineTo(256, 80);
  g.lineTo(20, 300);
  g.fill();
  const texture = new THREE.CanvasTexture(c);
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  return texture;
}
