/**
 * @fileoverview A kart: arcade driving physics and its low-poly model.
 */

import * as THREE from 'three';
import {FLAIR, FLINGS, POSES, Rider, TILTS, TWEAKS, WHIRLS, blend, comeBack, mirror, nudge} from './rider.js';
import {glowTexture} from './textures.js';
import {Air, GRABS, SPINS, TWEAK_TIME, anyCombo, chooseGrab, directions, grade} from './tricks.js';
import {Surface} from './world.js';

const MAX_SPEED = 31;
const BOOST_SPEED = 42;
/** Top speed in hype mode. */
const HYPE_SPEED = 48;
const ACCEL = 26;
const BOOST_ACCEL = 52;
const BRAKE = 30;
const REVERSE_MAX = 8;
const COAST_DRAG = 4;
const TURN_RATE = 2.4;
const GRIP = 10;
const RADIUS = 1.1;
/**
 * Hitting a wall: the most speed one hit costs, and the speed into the wall
 * that costs it, so a scrape is only a scrape. For a moment after, the kart
 * turns to run along the wall, in radians a second, rather than nosing into it.
 */
const WALL = {loss: 0.2, hard: 14, turn: 4.5, time: 0.18};
const GRAVITY = 22;
/** Gravity once launched off a jump: floatier, to leave time for tricks. */
export const AIR_GRAVITY = 12;
const HOP_SPEED = 3.6;
/**
 * Underwater: how much of its top speed and pull a kart keeps, how much of
 * its speed and fall going in with a splash leaves it, how hard it sinks, in
 * m/s², and how the water slows that, per second.
 */
const WATER = {speed: 0.8, splash: 0.8, plunge: 0.35, sink: 9, drag: 1.6};
/** How far under the surface a kart's floor must be for it to be underwater. */
const AWASH = 0.5;
/** The fastest the ground can lift a kart, in m/s: a ramp at hype speed, with room to spare. */
const MAX_LIFT = 14;
/** How fast the ground must be lifting a kart as it leaves it to count as a jump. */
const JUMP_SPEED = 3;
/** A landed jump's boost: a base, and more per point its tricks scored. */
const TRICK_BOOST = {base: 0.45, perPoint: 0.35, most: 2.4};
/** Seconds of drifting to reach each mini-turbo tier, and each tier's boost. */
export const DRIFT_TIERS = [0.7, 1.45, 2.3];
const DRIFT_BOOSTS = [0.55, 0.95, 1.5];
export const SPARK_COLORS = ['#ffd84a', '#ff8a2a', '#ff3f8e'];
/**
 * How a drift turns, in radians a second: a base rate, and how much the
 * stick tightens or widens it, from a gentle sweep out to no sharper than
 * full steering at speed. How far the back steps out, as a fraction of
 * speed, and how quickly the slide settles, per second.
 */
const DRIFT_TURN = {base: 1.15, steer: 0.55};
const DRIFT_SLIDE = {share: 0.12, settle: 6};
/** After a hop lands, how long a steer can still start a drift. */
const DRIFT_WINDOW = 0.25;
/**
 * Drift boosts fired within this many seconds of the last one ending link
 * into a chain; each link lengthens the boost and earns more hype.
 */
const CHAIN_GAP = 0.8;
const CHAIN_BONUS = 0.12;
const CHAIN_MOST = 4;
/** Hype earned by each drift-boost tier, and by each point of tricks. */
const DRIFT_HYPE = [0.02, 0.035, 0.05];
const TRICK_HYPE = 0.06;
/** Hype earned per second grinding a rail. */
const GRIND_HYPE = 0.06;
/** A small boost for landing a jump square, tricks or not. */
const CLEAN_LANDING = 0.35;
/**
 * How far ahead of the kart's middle its steering wheel stands, over the
 * column the Handlebear whips the kart round, and which way the wheel faces.
 */
const STEERING_COLUMN = 0.52;
const STEERING_FACING = Math.PI / 2 - 0.4;
/**
 * Seconds a rider takes to arc into a grab from wherever it was, and how
 * high the arc lifts, per meter it travels along the kart and at most.
 */
const ENTRY_TIME = 0.3;
const ENTRY_LIFT = {per: 0.45, most: 1};
/** Height above the ground, in meters, from which a falling kart starts to level itself. */
const LEVEL_HEIGHT = 2.6;
/** Seconds of boost a full hype meter gives, and the most it can stretch to. */
export const HYPE_TIME = 6;
const HYPE_MOST = 9;
/** Extra boost, in seconds, and hype for each grade a landing earns. */
const GRADE_BOOST = 0.3;
const GRADE_HYPE = 0.015;
/** Sparkles a second thrown off a kart doing tricks, and the more in hype mode. */
const SPARKLES = 30;
const HYPE_SPARKLES = 45;
/** Where the trick trail streams from: how far behind the middle of the car, and how high. */
const TRAIL = {back: -2.3, low: 0.4};
/** Seconds the rider tumbles head over heels after a bail. */
const BAIL_TUMBLE = 0.9;
/** The height the kart turns about in a flip or roll. */
const RIG_HEIGHT = 0.55;
/**
 * The nose cone: where it starts and ends along the car, its radius at each
 * end, how flat it is, its height at the tub, and how steeply it dips.
 */
const NOSE = {start: 0.55, end: 2.45, base: 0.32, tip: 0.09, flat: 0.7, y: 0.38, droop: 0.09};
/** The front wing, under the tip of the nose. */
const FRONT_WING = {x: 2.25, y: 0.13};
/** The rear wing: how far back it sits and how far out its pointed fins are. */
const WING = {x: -1.6, span: 0.75};
/** Each wheel: along the car, across it, and whether it steers. */
const WHEELS = [[1.55, 0.92, true], [1.55, -0.92, true], [-1.05, 0.92, false], [-1.05, -0.92, false]];

/** Top speed on each surface, as a fraction of the road's. */
const SURFACE_SPEED = {
  [Surface.ROAD]: 1, [Surface.GRASS]: 0.78, [Surface.ROUGH]: 0.6,
  [Surface.SAND]: 0.55, [Surface.WATER]: 0.45, [Surface.STEPS]: 0.85,
};
const DUST = {
  [Surface.GRASS]: '#6f8f45', [Surface.ROUGH]: '#56703a', [Surface.SAND]: '#d8c48e', [Surface.WATER]: '#cfe6f5',
};

/**
 * What a driver wants this frame, from the keyboard, touch or the AI. Drift
 * is also the trick button in the air; hype sets hype mode off once the
 * meter's full; freestyle makes any trick press in hype mode a signature
 * trick, for drivers who can't tap out combos; dirs are the arrow keys
 * held, U, D, L or R, when there are keys.
 * @typedef {{throttle: number, steer: number, drift: boolean, hype: (boolean|undefined),
 *     freestyle: (boolean|undefined), dirs: (!Array<string>|undefined)}}
 */
export let Controls;

/**
 * The look of a racer.
 * @typedef {{name: string, short: string, kart: string, fur: string, muzzle: string}}
 */
export let Character;

/**
 * The racers, all bears. The first is the player's; the CPUs follow in
 * order of skill.
 */
export const CHARACTERS = [
  {name: 'Bear', short: 'You', kart: '#c8102e', fur: '#7a4a2a', muzzle: '#d9b48a'},
  {name: 'Max Bearstappen', short: 'Bearstappen', kart: '#2f6fd6', fur: '#5a3a22', muzzle: '#b08458'},
  {name: 'Charles Leclaw', short: 'Leclaw', kart: '#1f8a5c', fur: '#efebe2', muzzle: '#fbf8f1'},
  {name: 'Oscar Pawstri', short: 'Pawstri', kart: '#f2b705', fur: '#c08a4e', muzzle: '#ecd2a6'},
  {name: 'Sebearstian Vettel', short: 'Vettel', kart: '#8a4fd1', fur: '#2b2b2e', muzzle: '#c9a27a'},
];

export class Kart {
  /**
   * @param {!Character} character
   */
  constructor(character) {
    this.character = character;
    this.x = 0;
    this.z = 0;
    this.y = 0;
    this.vy = 0;
    this.grounded = false;
    /** Whether the kart is in the air off a jump, where it can do tricks. */
    this.launched = false;
    this.air = new Air();
    /** @type {!Array<string>} The names of the tricks on the last landing, and what they scored. */
    this.landed = [];
    this.landedPoints = 0;
    /**
     * The hype meter, 0 to 1, filled by tricks, drift boosts and grinds.
     * Full, it waits for the driver to set off hype mode: a long, faster
     * boost that unlocks the signature tricks.
     */
    this.hype = 0;
    /** Seconds of hype mode left once the meter fills. */
    this.hypeTime = 0;
    /** How many drift boosts in a row have linked. */
    this.chain = 0;
    this.chainTimer = 0;
    /** A short pose the rider strikes, such as a fist pump, and its seconds left. */
    this.gestureName = '';
    this.gestureTime = 0;
    /** @type {?Array} A gesture to strike once this one ends: [name, seconds]. */
    this.nextGesture = null;
    /** The kart's turns as drawn, easing after the physics so a landing never snaps. */
    this.shownSpin = noTurns();
    /** How the kart is tilted to show off a grab, in radians, eased. */
    this.tilt = {pitch: 0, roll: 0};
    /** Seconds left of the rider's tumble after a bail. */
    this.bailTime = 0;
    /** Whether the rider is celebrating a finish. */
    this.cheering = false;
    /** Seconds grinding the rail under the kart, 0 off one. */
    this.grindTime = 0;
    /** Whether a rail was ground this step; the course sets it. */
    this.onRail = false;
    /** @type {?number} The top of the rail under the kart, which it rides on instead of the ground; the course sets it. */
    this.railFloor = null;
    /** Ground height under the kart last step, or NaN before the first. */
    this.lastGround = NaN;
    this.pitch = 0;
    this.roll = 0;
    /** Heading in radians; forward is (cos, sin) in the x-z plane. */
    this.heading = 0;
    this.vx = 0;
    this.vz = 0;
    this.steer = 0;
    /** 1 drifting left, -1 drifting right, 0 not drifting. */
    this.drifting = 0;
    this.driftTime = 0;
    this.driftWindow = 0;
    this.driftHeld = false;
    this.boostTime = 0;
    this.spinTime = 0;
    /** @type {boolean} Whether it's aboard the shuttle, and gives no ground to other karts. */
    this.heavy = false;
    this.stallTime = 0;
    /** @type {?{nx: number, nz: number, time: number}} The wall just hit, the way it faces, and how long it still turns the kart. */
    this.wall = null;
    this.bump = 0;
    this.squash = 0;
    /** How far the model swings into a drift, eased. */
    this.driftAngle = 0;
    /** Extra top-speed multiplier, for CPU skill. */
    this.power = 1;
    this.surface = Surface.ROAD;
    /**
     * What happened this step, for sound, camera and HUD: hop, land, drift,
     * tier, turbo1 to turbo3 (a drift boost of that tier), boost, bonk, spin,
     * trickstart, trickdone (a trick registering mid-air), trick (a clean
     * landing with tricks; see landed), bail
     * (landing mid-trick), charged (the meter filling), hype (hype mode
     * starting), grind (onto a rail), smash (through a barricade or a
     * tree), spring (popped up by a spring pad), hoop (flown through a
     * hoop) and shoved (hype stolen by a rival).
     */
    this.events = [];
    /** Tricks registered so far on the jump under way, from Air.done(). */
    this.tricksDone = 0;
    /** @type {?Object} The rider's pose as its latest grab began, which it arcs away from. */
    this.entryFrom = null;
    /** @type {?Object} Particles to emit into, if any. */
    this.particles = null;
    this.rider = new Rider(character);
    this.mesh = buildKartMesh(character, this.rider.root);
    this.rig = this.mesh.getObjectByName('rig');
    this.mount = this.mesh.getObjectByName('mount');
    this.steering = this.mesh.getObjectByName('steering');
    this.flames = this.mesh.getObjectByName('flames');
    this.shadow = this.mesh.getObjectByName('shadow');
    this.body = this.mesh.getObjectByName('body');
    this.wheels = [];
    this.steerPivots = [];
    this.mesh.traverse((o) => {
      if (o.name === 'wheel') this.wheels.push(o);
      if (o.name === 'steer') this.steerPivots.push(o);
    });
  }

  /** @return {number} Speed along the heading; negative when reversing. */
  get forwardSpeed() {
    return this.vx * Math.cos(this.heading) + this.vz * Math.sin(this.heading);
  }

  /** @return {number} Ground speed in m/s. */
  get speed() {
    return Math.hypot(this.vx, this.vz);
  }

  /** @return {boolean} Whether a boost is running. */
  get boosting() {
    return this.boostTime > 0;
  }

  /** @return {number} The mini-turbo tier the current drift has reached, 0 to 3. */
  get driftTier() {
    return this.drifting ? DRIFT_TIERS.filter((t) => this.driftTime >= t).length : 0;
  }

  /** @return {boolean} Whether a full hype meter's boost is running. */
  get hyped() {
    return this.hypeTime > 0;
  }

  /** @return {number} Top speed on asphalt, for gauges. */
  static get topSpeed() {
    return MAX_SPEED;
  }

  /**
   * Places the kart at rest.
   * @param {number} x
   * @param {number} z
   * @param {number} heading
   * @param {number=} floor The height of the floor to stand on, where
   *     there's more than one; otherwise the ground.
   */
  reset(x, z, heading, floor = Infinity) {
    /** Which floor a kart just set down belongs on, until it's settled there. */
    this.setDown = floor;
    /** @type {boolean} Whether the kart is underwater. */
    this.submerged = false;
    /** @type {boolean} Whether the course is steering the kart's flight. */
    this.steered = false;
    Object.assign(this, {x, z, heading, vx: 0, vz: 0, y: -100, vy: 0, drifting: 0, driftTime: 0, driftWindow: 0,
      boostTime: 0, spinTime: 0, stallTime: 0, steer: 0, grounded: false, launched: false, lastGround: NaN,
      driftAngle: 0, hype: 0, hypeTime: 0, chain: 0, chainTimer: 0, gestureTime: 0, cheering: false, grindTime: 0,
      onRail: false, railFloor: null, wall: null, nextGesture: null, shownSpin: noTurns(),
      tilt: {pitch: 0, roll: 0}, bailTime: 0, power: 1});
    this.air.reset();
  }

  /** Starts a boost lasting at least the given time. */
  boost(seconds) {
    if (!this.boosting) this.events.push('boost');
    this.boostTime = Math.max(this.boostTime, seconds);
  }

  /** Stalls the engine for a moment, as after a botched rocket start. */
  stall(seconds) {
    this.stallTime = seconds;
  }

  /**
   * Spins the kart out, as when hit by an item or a rider, or bailing a
   * trick. It costs some hype and breaks any drift chain.
   * @param {string=} event The event to report: spin or bail.
   */
  spinOut(event = 'spin') {
    if (this.spinTime > 0) return;
    this.spinTime = 1.1;
    this.drifting = 0;
    this.boostTime = 0;
    this.chain = 0;
    this.chainTimer = 0;
    this.air.reset();
    if (!this.hyped) this.hype = Math.max(0, this.hype - 0.25);
    if (event === 'bail') this.bailTime = BAIL_TUMBLE;
    this.events.push(event);
    this.puffs(10, '#d9d4cc', 1.2);
  }

  /**
   * Has the rider strike a short pose.
   * @param {string} name A key of POSES in rider.js, such as pump or release.
   * @param {number} seconds
   */
  gesture(name, seconds) {
    this.gestureName = name;
    this.gestureTime = seconds;
    this.nextGesture = null;
  }

  /**
   * Fills the hype meter, which waits full for the driver to set hype mode
   * off. In hype mode, more hype stretches it instead.
   * @param {number} amount Fraction of the meter.
   */
  addHype(amount) {
    if (this.hyped) {
      this.hypeTime = Math.min(HYPE_MOST, this.hypeTime + amount * 4);
      return;
    }
    const was = this.hype;
    this.hype = Math.min(1, this.hype + amount);
    if (this.hype >= 1 && was < 1) this.events.push('charged');
  }

  /** @return {boolean} Whether the hype meter is full and waiting to be set off. */
  get charged() {
    return this.hype >= 1 && !this.hyped;
  }

  /** Sets hype mode off: a long, faster boost that unlocks the signature tricks. */
  startHype() {
    this.hypeTime = HYPE_TIME;
    this.boost(HYPE_TIME);
    this.events.push('hype');
    this.gesture('stand', 1.1);
  }

  /**
   * Grinds the rail under the kart for a step, filling the hype meter.
   * @param {number} dt
   */
  grind(dt) {
    if (!this.grindTime) this.events.push('grind');
    this.grindTime += dt;
    this.onRail = true;
    this.addHype(GRIND_HYPE * dt);
  }

  /**
   * Advances the physics.
   * @param {number} dt Seconds.
   * @param {!Controls} input
   * @param {!Object} world The World from world.js.
   * @return {number} Impact speed if the kart hit something, else 0.
   */
  update(dt, input, world) {
    this.surface = world.surfaceAt(this.x, this.z, this.y);
    const spinning = this.spinTime > 0;
    this.stallTime = Math.max(0, this.stallTime - dt);
    const throttle = spinning || this.stallTime > 0 ? 0 : input.throttle;
    const steerIn = spinning ? 0 : input.steer;
    if (!this.onRail) this.grindTime = 0;
    this.onRail = false;
    if (input.hype && this.charged && !spinning) this.startHype();
    this.steer += (steerIn - this.steer) * Math.min(1, dt * 12);

    let f = this.forwardSpeed;
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    let lateral = -this.vx * sin + this.vz * cos;
    const grounded = this.grounded;

    const surface = SURFACE_SPEED[this.surface] * (this.submerged ? WATER.speed : 1);
    // Wheels in the air can't drive or brake, which leaves down free to pick a trick.
    const powered = grounded || !this.launched;
    // On a flight steered to its landing, the course sets the speed.
    const steered = this.steered && this.launched;
    if (steered) {
      f = Math.max(f, 0);
    } else if (this.boosting) {
      // A boost shrugs off most of the grass and dirt.
      const top = (this.hyped ? HYPE_SPEED : BOOST_SPEED) * Math.max(surface, this.submerged ? 0 : 0.9) * this.power;
      f = Math.min(Math.max(f, 0) + BOOST_ACCEL * dt, top);
    } else if (powered) {
      const top = MAX_SPEED * surface * this.power;
      if (throttle > 0 && f < top) {
        // Strong off the line, tapering toward top speed.
        const ratio = Math.max(0, f) / top;
        f = Math.min(f + ACCEL * throttle * (1.2 - 0.9 * ratio ** 1.5) * dt, top);
      } else if (throttle > 0) {
        f = Math.max(top, f - COAST_DRAG * 2.5 * dt);
      } else if (throttle < 0) {
        f = f > 0 ? f - BRAKE * dt : Math.max(f - ACCEL * 0.5 * dt, -REVERSE_MAX);
      } else {
        f -= Math.sign(f) * Math.min(Math.abs(f), COAST_DRAG * dt);
      }
    }
    if (spinning && !steered) f *= Math.exp(-2.5 * dt);
    // Hills pull the kart along their slope.
    if (grounded) f -= 9.8 * 0.7 * world.slope(this.x, this.z, cos, sin, this.y) * dt;

    this.updateDrift(dt, input, steerIn, f, spinning);

    let yawRate;
    if (this.drifting) {
      // Locked into the drift's direction: steering tightens or widens it.
      const line = DRIFT_TURN.base + DRIFT_TURN.steer * this.steer * this.drifting;
      yawRate = this.drifting * line * Math.min(1, f / 12);
    } else {
      const speedFactor = Math.min(1, Math.abs(f) / 5) * (1 - 0.3 * Math.min(1, Math.abs(f) / MAX_SPEED));
      // A little steering in the air, so hops can line up a drift.
      // Off a jump, the stick turns tricks instead of the kart.
      const air = this.launched ? 0 : 0.6;
      yawRate = this.steer * TURN_RATE * speedFactor * Math.sign(f || 1) * (grounded ? 1 : air);
    }
    if (spinning) {
      this.spinTime -= dt;
      yawRate = 0;
    }
    // Steering counts as turning left for positive input; heading grows
    // clockwise seen from above because +z is south.
    this.heading -= yawRate * dt;

    if (this.drifting) {
      // The back steps out: the kart slides toward the outside of the turn.
      const target = this.drifting * f * DRIFT_SLIDE.share;
      lateral += (target - lateral) * (1 - Math.exp(-DRIFT_SLIDE.settle * dt));
    } else if (!steered) {
      lateral *= Math.exp(-GRIP * dt);
    }
    const nc = Math.cos(this.heading);
    const ns = Math.sin(this.heading);
    this.vx = nc * f - ns * lateral;
    this.vz = ns * f + nc * lateral;

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.boostTime = Math.max(0, this.boostTime - dt);
    this.chainTimer = Math.max(0, this.chainTimer - dt);
    this.gestureTime = Math.max(0, this.gestureTime - dt);
    if (!this.gestureTime && this.nextGesture) this.gesture(...this.nextGesture);
    if (this.bailTime > 0) {
      this.bailTime -= dt;
      // The tumble ends a whole turn round, which looks the same as none.
      if (this.bailTime <= 0) {
        this.bailTime = 0;
        this.rider.pose.pitch += Math.PI * 2;
      }
    }
    if (this.hyped) {
      this.hypeTime -= dt;
      if (this.hyped) this.boostTime = Math.max(this.boostTime, Math.min(this.hypeTime, 0.25));
      else this.hype = 0;
    }

    let impact = 0;
    // Boosting, trees in the way go flying instead of stopping the kart.
    if (this.boosting && world.smash(this.x, this.z, RADIUS, this.vx, this.vz, this.y)) this.events.push('smash');
    const hit = world.collide(this, RADIUS);
    if (hit) {
      const into = this.vx * hit.nx + this.vz * hit.nz;
      if (into < 0) {
        this.vx -= 1.35 * into * hit.nx;
        this.vz -= 1.35 * into * hit.nz;
        impact = -into;
        const keep = 1 - WALL.loss * Math.min(1, impact / WALL.hard);
        this.vx *= keep;
        this.vz *= keep;
        this.wall = {nx: hit.nx, nz: hit.nz, time: WALL.time};
        if (impact > 6) {
          this.drifting = 0;
          this.chain = 0;
          this.chainTimer = 0;
          this.events.push('bonk');
          this.puffs(4, '#cfc8bc', 0.8);
        }
      }
    }
    this.turnAlongWall(dt, throttle, spinning);
    this.settle(dt, world);
    if (this.surface === Surface.STEPS && this.grounded) this.bump += Math.abs(f) * 0.004 * Math.random();
    this.bump = Math.max(0, this.bump - dt * 3) + impact * 0.04;
    // Squash (or stretch, below zero) springs back.
    this.squash *= Math.exp(-dt * 9);
    this.emit(dt, f);
    return impact;
  }

  /**
   * Turns a kart nosing into a wall it just hit to run along it, so it slides
   * on by instead of sticking. Head on, it goes the way the driver steers.
   */
  turnAlongWall(dt, throttle, spinning) {
    if (!this.wall) return;
    this.wall.time -= dt;
    const {nx, nz, time} = this.wall;
    if (time <= 0) this.wall = null;
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    const facing = cos * nx + sin * nz;
    if (facing >= 0 || throttle < 0 || spinning) return;
    const swing = cos * nz - sin * nx;
    const way = Math.abs(swing) < 0.3 && Math.abs(this.steer) > 0.2 ? -Math.sign(this.steer) : Math.sign(swing || 1);
    this.heading += way * WALL.turn * -facing * dt;
  }

  /**
   * Hops, drifts, mini-turbos and tricks. Pressing drift hops; landing with
   * a steer held locks a drift that way; holding it climbs through the spark
   * tiers; letting go fires the reached tier's boost. In the air off a jump,
   * pressing it strikes a grab picked by the direction held, and the
   * direction held turns the kart through spins, flips and rolls.
   */
  updateDrift(dt, input, steerIn, f, spinning) {
    const pressed = input.drift && !this.driftHeld;
    this.driftHeld = input.drift;
    const down = input.throttle < 0;
    if (this.launched && !this.grounded && !spinning) {
      this.air.track(input.dirs || directions(input.throttle, steerIn));
      // In hype mode, two quick taps before the press call a signature trick;
      // with no way to tap, any press does.
      const combo = pressed && this.hyped ? this.air.combo() || (input.freestyle ? anyCombo() : null) : null;
      const grab = combo || chooseGrab(steerIn, down, this.air.upFresh);
      if (pressed && this.air.start(grab)) {
        this.events.push('trickstart');
        this.entryFrom = {...this.rider.pose};
      }
      const height = this.y - this.lastGround;
      const pull = this.vy < 0 ? Math.max(0, Math.min(1, 1 - height / LEVEL_HEIGHT)) : 0;
      this.air.update(dt, input.drift, steerIn, down, pull);
      const done = this.air.done();
      if (done > this.tricksDone) this.events.push('trickdone');
      this.tricksDone = done;
    } else {
      this.tricksDone = 0;
    }
    if (pressed && this.grounded && !spinning && f > 5) {
      this.vy = HOP_SPEED;
      this.grounded = false;
      this.hopping = true;
      this.events.push('hop');
    }
    this.driftWindow = Math.max(0, this.driftWindow - dt);
    const canStart = input.drift && !this.drifting && !spinning && this.grounded && f > 9 &&
        Math.abs(steerIn) > 0.25 && this.driftWindow > 0;
    if (canStart) {
      this.drifting = Math.sign(steerIn);
      this.driftTime = 0;
      this.events.push('drift');
    }
    if (!this.drifting) return;
    if (!input.drift || f < 6 || spinning) {
      const tier = this.driftTier;
      this.drifting = 0;
      if (tier && !spinning && input.drift === false) this.turbo(tier);
      return;
    }
    const before = this.driftTier;
    // A tight line charges fastest, easing wide charges slowly, and off the
    // track the tires find little to bite on.
    const line = this.steer * this.drifting;
    const bite = this.surface === Surface.ROAD || this.surface === Surface.STEPS ? 1 : 0.4;
    this.driftTime += dt * (0.5 + Math.max(0, line) - 0.2 * Math.max(0, -line)) * bite;
    if (this.driftTier > before) this.events.push('tier');
  }

  /** Fires a drift's mini-turbo, linking it into a chain if the last one just ended. */
  turbo(tier) {
    this.chain = this.chainTimer > 0 ? this.chain + 1 : 1;
    const links = Math.min(this.chain, CHAIN_MOST) - 1;
    const length = DRIFT_BOOSTS[tier - 1] * (1 + CHAIN_BONUS * links);
    this.events.push(`turbo${tier}`);
    this.boost(length);
    this.chainTimer = this.boostTime + CHAIN_GAP;
    if (tier > 1) this.gesture('pump', 0.45);
    this.addHype(DRIFT_HYPE[tier - 1] * (1 + 0.5 * links));
  }

  /** Ends a jump: a clean landing pays out its tricks, a landing mid-trick bails. */
  land() {
    const {bailed, names, points} = this.air.land();
    if (bailed) {
      this.landed = names;
      this.spinOut('bail');
      return;
    }
    if (this.spinTime > 0) return;
    // The rider soaks up the landing, then celebrates any tricks.
    this.gesture('absorb', 0.2);
    if (!names.length) {
      this.boost(CLEAN_LANDING);
      return;
    }
    this.nextGesture = ['pump', 0.45];
    this.landed = names;
    this.landedPoints = points;
    this.landedGrade = grade(points);
    this.events.push('trick');
    // The higher the grade, the bigger the payoff.
    this.boost(Math.min(TRICK_BOOST.most, TRICK_BOOST.base + TRICK_BOOST.perPoint * points) +
        GRADE_BOOST * this.landedGrade);
    this.addHype(points * TRICK_HYPE + GRADE_HYPE * this.landedGrade);
  }

  /** Spawns sparks, flames and dust for what the kart is doing. */
  emit(dt, f) {
    const p = this.particles;
    if (!p) return;
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    const at = (along, side, up) => [this.x + cos * along - sin * side, this.y + up, this.z + sin * along + cos * side];
    if (this.launched && this.air.busy) {
      // Tricking: a trail of sparkles streaming off the back of the car, a
      // rainbow of them in hype mode, kept low and behind so the rider
      // stays in clear view.
      const rate = this.hyped ? HYPE_SPARKLES : SPARKLES;
      for (let n = Math.floor(rate * dt + Math.random()); n > 0; n--) {
        const [x, y, z] = at(TRAIL.back, (Math.random() - 0.5) * 1.4, TRAIL.low + Math.random() * 0.6);
        const color = this.hyped ? `hsl(${Math.round(this.air.time * 360 + Math.random() * 90) % 360}, 100%, 65%)` :
          ['#ffffff', '#fff3b0', '#ffd84a'][n % 3];
        p.spark({x, y, z, vx: this.vx * 0.55 + (Math.random() - 0.5) * 2, vy: Math.random() * 1.5 - 0.5,
          vz: this.vz * 0.55 + (Math.random() - 0.5) * 2, gravity: 3, drag: 1.5, life: 0.3 + Math.random() * 0.3,
          size: 0.22 + Math.random() * 0.14, color});
      }
    }
    const tier = this.driftTier;
    if (tier && Math.random() < 0.6) {
      // Sparks spray out from the outside rear wheel, carried along with the
      // kart so they burst beside it rather than trail behind.
      const [x, y, z] = at(-0.75, this.drifting * 0.8, 0.15);
      const side = this.drifting * (2 + Math.random() * 3);
      const back = 2 + Math.random() * 3;
      p.spark({x, y, z, vx: this.vx * 0.85 - cos * back - sin * side, vy: 1.5 + Math.random() * 2.5,
        vz: this.vz * 0.85 - sin * back + cos * side, gravity: 14, life: 0.14 + Math.random() * 0.1,
        size: 0.3 + tier * 0.07, color: SPARK_COLORS[tier - 1]});
    }
    if (this.boosting) {
      for (const side of [-0.42, 0.42]) {
        const [x, y, z] = at(-1.55, side, 0.36);
        p.spark({x, y, z, vx: -cos * 6 + this.vx * 0.6, vy: 0.4, vz: -sin * 6 + this.vz * 0.6, life: 0.18,
          size: 0.7, grow: -0.4, color: Math.random() < 0.5 ? '#ffb347' : '#ff6a2a'});
      }
    }
    if (this.submerged && Math.random() < 0.5) {
      const [x, y, z] = at(-1.2, (Math.random() - 0.5) * 1.4, 0.5);
      p.puff({x, y, z, vx: this.vx * 0.3, vy: 2.5 + Math.random() * 2, vz: this.vz * 0.3, drag: 1, life: 0.9, size: 0.16,
        grow: 0.3, fade: 0.8, color: '#e6fbff'});
    }
    const dust = DUST[this.surface];
    if (dust && this.grounded && Math.abs(f) > 7 && Math.random() < Math.abs(f) * dt * 1.6) {
      const [x, y, z] = at(-0.8, (Math.random() < 0.5 ? -1 : 1) * 0.8, 0.2);
      p.puff({x, y, z, vx: -cos * 1.5, vy: 0.8, vz: -sin * 1.5, drag: 2, life: 0.7, size: 0.5, grow: 1.2,
        fade: 0.5, color: dust});
    }
  }

  /** Spawns a burst of smoke around the kart. */
  puffs(count, color, size) {
    if (!this.particles) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.puff({x: this.x, y: this.y + 0.6, z: this.z, vx: Math.cos(a) * 3, vy: 1 + Math.random() * 2,
        vz: Math.sin(a) * 3, drag: 3, life: 0.8, size, grow: 1.5, fade: 0.7, color});
    }
  }

  /**
   * Goes into the water with a splash, which lands any jump and takes some
   * speed, or comes out of it.
   */
  wade(world, y) {
    const water = world.waterAt(this.x, this.z);
    const under = water != null && y < water - AWASH;
    if (under === this.submerged) return;
    this.submerged = under;
    this.events.push('splash');
    if (!under || this.grounded) return;
    this.vx *= WATER.splash;
    this.vz *= WATER.splash;
    this.vy *= WATER.plunge;
    if (this.launched) this.land();
    this.launched = false;
  }

  /**
   * Moves the kart up and down with the ground. A grounded kart carries the
   * ground's vertical speed, so cresting a rise fast enough lifts it into
   * the air until gravity brings it back.
   */
  settle(dt, world) {
    const fresh = Number.isNaN(this.lastGround);
    const ground = Math.max(world.heightAt(this.x, this.z, fresh ? this.setDown : this.y), this.railFloor ?? -Infinity);
    this.railFloor = null;
    this.wade(world, fresh ? ground : this.y);
    // Capped, so a sudden step in the ground can't fling the kart skyward.
    const followSpeed = Number.isNaN(this.lastGround) ? 0 : Math.min(MAX_LIFT, (ground - this.lastGround) / dt);
    // A kart over the pool levels off for the water, not for the bottom.
    const water = this.submerged ? null : world.waterAt(this.x, this.z);
    this.lastGround = Math.max(ground, water ?? -Infinity);
    if (this.submerged) this.vy = (this.vy - WATER.sink * dt) * Math.exp(-WATER.drag * dt);
    else this.vy -= (this.launched ? AIR_GRAVITY : GRAVITY) * dt;
    this.y += this.vy * dt;
    // Small dips are followed rather than flown over.
    const stick = this.grounded && this.y - ground < 0.06;
    if (this.y <= ground || stick) {
      if (!this.grounded) {
        if (this.vy < -4) {
          this.squash = Math.min(0.35, -this.vy * 0.03);
          this.events.push('land');
        }
        if (this.hopping) this.driftWindow = DRIFT_WINDOW;
        this.hopping = false;
        if (this.launched) this.land();
        this.launched = false;
      }
      this.y = ground;
      this.vy = followSpeed;
      this.grounded = true;
    } else {
      if (this.grounded && this.vy > JUMP_SPEED) {
        this.launched = true;
        // Stretch off the lip, the rider crouched to spring into a trick.
        this.squash = -0.14;
        this.gesture('tuck', 0.16);
      }
      this.grounded = false;
    }
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    const k = Math.min(1, dt * 10);
    this.pitch += (Math.atan(world.slope(this.x, this.z, cos, sin, this.y)) - this.pitch) * k;
    this.roll += (Math.atan(world.slope(this.x, this.z, -sin, cos, this.y)) - this.roll) * k;
  }

  /**
   * Pushes two karts apart if they overlap. One aboard the shuttle gives no
   * ground, so the other takes all of it.
   * @param {!Kart} other
   * @return {boolean} Whether they touched.
   */
  collideWith(other) {
    const dx = other.x - this.x;
    const dz = other.z - this.z;
    const d = Math.hypot(dx, dz);
    if (d >= RADIUS * 2 || d === 0 || Math.abs(other.y - this.y) > RADIUS * 2) return false;
    const nx = dx / d;
    const nz = dz / d;
    const push = RADIUS * 2 - d;
    const mine = this.heavy === other.heavy ? 0.5 : this.heavy ? 0 : 1;
    const theirs = 1 - mine;
    this.x -= nx * push * mine;
    this.z -= nz * push * mine;
    other.x += nx * push * theirs;
    other.z += nz * push * theirs;
    const rel = (other.vx - this.vx) * nx + (other.vz - this.vz) * nz;
    if (rel < 0) {
      this.vx += rel * nx * 1.2 * mine;
      this.vz += rel * nz * 1.2 * mine;
      other.vx -= rel * nx * 1.2 * theirs;
      other.vz -= rel * nz * 1.2 * theirs;
    }
    return true;
  }

  /**
   * Moves the model to match the physics.
   * @param {number} time Seconds since start, for wobble.
   * @param {number} dt Seconds since the last sync, for easing.
   */
  sync(time, dt = 1 / 60) {
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.order = 'YZX';
    this.mesh.rotation.z = this.pitch;
    this.mesh.rotation.x = -this.roll;
    this.shadow.position.y = Math.min(0, (this.lastGround || this.y) - this.y) + 0.04;
    this.shadow.material.opacity = 0.55 / (1 + Math.max(0, this.y - (this.lastGround || this.y)) * 0.6);
    const swing = this.drifting * (0.3 + 0.1 * this.steer * this.drifting);
    this.driftAngle += (swing - this.driftAngle) * Math.min(1, dt * 9);
    let yaw = -this.heading + this.driftAngle;
    if (this.spinTime > 0) yaw += (1.1 - this.spinTime) * Math.PI * 3.6;
    this.mesh.rotation.y = yaw;
    // Lean out of turns and drifts, and squash on landing.
    this.body.rotation.x = -(this.steer * 0.08 + this.drifting * 0.06) * Math.min(1, this.speed / 10);
    this.body.position.y = Math.sin(time * 40) * 0.015 * Math.min(1, this.speed / 5) + this.bump * 0.2;
    this.body.scale.set(1 + this.squash * 0.4, 1 - this.squash, 1 + this.squash * 0.4);
    const spin = this.forwardSpeed / 0.33;
    for (const w of this.wheels) w.rotation.y -= spin * dt;
    for (const p of this.steerPivots) p.rotation.y = this.steer * 0.35;
    this.syncTrick(time, dt);
    this.flames.visible = this.boosting;
    if (this.boosting) {
      for (const f of this.flames.children) f.scale.set(1.2 + Math.random() * 0.8, 0.6 + Math.random() * 0.4, 1);
    }
  }

  /**
   * Turns the kart through its spins, flips and rolls, and moves the rider
   * into the pose for whatever the kart is doing.
   */
  syncTrick(time, dt) {
    const shown = this.shownSpin;
    const k = 1 - Math.exp(-dt * 30);
    for (const axis of Object.keys(shown)) {
      const target = this.air.angle[axis];
      // A landing zeroes the physics' turns; whole turns drawn already look the same as none.
      if (target === 0) shown[axis] -= Math.round(shown[axis]);
      shown[axis] += (target - shown[axis]) * k;
    }
    const grab = this.air.grab;
    const tilt = grab && grab.back < 0 ? TILTS[grab.key] : null;
    const tweak = grab ? Math.min(1, grab.t / TWEAK_TIME) : 0;
    const ease = 1 - Math.exp(-dt * 8);
    this.tilt.pitch += ((tilt ? tilt[0] * tweak : 0) - this.tilt.pitch) * ease;
    this.tilt.roll += ((tilt ? tilt[1] * tweak : 0) - this.tilt.roll) * ease;
    const turn = Math.PI * 2;
    const whip = shown.tailwhip * turn;
    this.rig.rotation.set((shown.roll + shown.kick + shown.twirl + shown.prop) * turn + this.tilt.roll,
        (shown.yaw + shown.star + shown.whip) * turn + whip,
        -(shown.pitch + shown.tornado - shown.back + shown.dive - shown.loop - shown.tumble) * turn + this.tilt.pitch);
    // Leapt clear of the kart, or running on it, the rider stays upright as it flips or rolls beneath.
    this.mount.rotation.x = -(shown.kick + shown.twirl) * turn;
    this.mount.rotation.y = -whip;
    this.mount.rotation.z = (shown.tornado - shown.tumble) * turn;
    // The Handlebear whips the kart round its steering column, not its middle,
    // so the kart is shifted to keep the column still, and the rider, handstanding
    // on the wheel, is shifted back to stay put. The wheel turns free on its
    // column, staying in the rider's paws.
    this.steering.rotation.y = STEERING_FACING - whip;
    const sideways = STEERING_COLUMN * Math.sin(whip);
    const along = STEERING_COLUMN * (1 - Math.cos(whip));
    this.rig.position.set(along, RIG_HEIGHT, sideways);
    this.mount.position.set(-(along * Math.cos(whip) - sideways * Math.sin(whip)), RIG_HEIGHT,
        -(along * Math.sin(whip) + sideways * Math.cos(whip)));
    // Out of a whirling grab, the rider turns back the short way to wherever it's heading, so held
    // half turns, such as a handstand's, stay put. A bail's tumble unwinds itself.
    const target = this.riderPose(time);
    const g = this.air.grab;
    const held = (g && (g.back < 0 || FLINGS.has(g.key)) && WHIRLS[g.key]) || [];
    for (const joint of this.bailTime > 0 ? [] : new Set(Object.values(WHIRLS).flat())) {
      if (held.includes(joint)) continue;
      const off = this.rider.pose[joint] - target[joint];
      this.rider.pose[joint] = target[joint] + Math.atan2(Math.sin(off), Math.cos(off));
    }
    // Heading back to the seat, the rider snaps in, so it's sat down by touchdown.
    this.rider.update(target, dt, this.air.returning > 0 ? 34 : this.air.busy || this.launched ? 22 : 15);
  }

  /** @return {!Object} The pose the rider is heading for, a Pose from rider.js. */
  riderPose(time) {
    const {grab, angle, spin} = this.air;
    if (grab && grab.back < 0) {
      // Held longer, the grab is pushed further, with its own motion.
      const f = Math.min(1, grab.t / TWEAK_TIME);
      const base = TWEAKS[grab.key] ? blend(POSES[grab.key], TWEAKS[grab.key], f) : POSES[grab.key];
      const pose = FLAIR[grab.key] ? nudge(base, FLAIR[grab.key](time, f, grab.t, this.shownSpin)) : {...base};
      // Going somewhere new on the kart, the rider arcs up over the bodywork
      // on the way, rather than straight through it, and eases into the new
      // pose as it goes, rather than swinging its limbs round where it was.
      // The Unbearable's backflip out of the seat carries itself.
      const from = this.entryFrom;
      if (from && grab.t < ENTRY_TIME && grab.key !== 'supernova') {
        const u = grab.t / ENTRY_TIME;
        const far = Math.hypot(pose.x - from.x, pose.z - from.z);
        pose.y += Math.min(ENTRY_LIFT.most, ENTRY_LIFT.per * far) * Math.sin(Math.PI * u);
        const eased = u * u * (3 - 2 * u);
        for (const key of Object.keys(pose)) {
          if (key !== 'y') pose[key] = from[key] + (pose[key] - from[key]) * eased;
        }
      }
      return pose;
    }
    if (grab) {
      // From far out along or beside the kart, the way back arcs higher, clear of the bodywork.
      const back = comeBack(grab.key, 1 - this.air.returning);
      const now = this.rider.pose;
      back.y += Math.min(ENTRY_LIFT.most, ENTRY_LIFT.per * Math.hypot(now.x - back.x, now.z - back.z));
      return back;
    }
    if (this.bailTime > 0) {
      // Thrown head over heels out of the seat, paws flailing, and back down.
      const p = 1 - this.bailTime / BAIL_TUMBLE;
      return nudge(POSES.ball, {pitch: -Math.PI * 2 * p * p * (3 - 2 * p), y: Math.sin(p * Math.PI) * 1.8,
        x: Math.sin(p * Math.PI) * 0.4, la: Math.sin(time * 14) * 0.9, ra: Math.cos(time * 12) * 0.9, lao: 0.6, rao: 0.6});
    }
    // Mid-turn, not once a whole turn is done.
    const turning = (axis) => Math.abs(spin[axis]) > 0.05 || Math.abs(angle[axis] - Math.round(angle[axis])) > 0.02;
    // Spinning, the rider leans out against the turn, harder the faster it goes.
    const flipping = Math.abs(spin.pitch) + Math.abs(spin.back);
    if (turning('pitch') || turning('back')) return nudge(POSES.ball, {bend: -0.15 * flipping, nod: 0.1 * flipping});
    if (turning('roll')) return nudge(angle.roll > 0 ? mirror(POSES.reach) : POSES.reach, {lean: -0.12 * spin.roll});
    if (turning('yaw')) return nudge(POSES.plane, {lean: -0.14 * spin.yaw, look: 0.2 * spin.yaw});
    if (this.grindTime > 0) return nudge(POSES.balance, {lean: Math.sin(time * 5) * 0.12, roll: Math.sin(time * 5) * 0.06});
    if (this.spinTime > 0) {
      // Dazed: head lolling, paws flailing.
      return nudge(POSES.seat, {tilt: Math.sin(time * 9) * 0.35, look: Math.cos(time * 7) * 0.5,
        la: 0.9 + Math.sin(time * 13) * 0.8, ra: 0.9 + Math.cos(time * 11) * 0.8, lao: 0.5, rao: 0.5});
    }
    if (this.gestureTime > 0) return POSES[this.gestureName];
    if (this.cheering) {
      const wave = Math.sin(time * 9) * 0.35;
      return nudge(POSES.stand, {la: wave, ra: -wave});
    }
    const pace = Math.min(1, this.speed / 10);
    return nudge(this.boosting ? POSES.tuck : POSES.seat, {
      lean: -(this.steer * 0.12 + this.drifting * 0.22) * pace,
      look: (this.steer * 0.3 + this.drifting * 0.35) * pace,
    });
  }
}

/** @return {!Object<string, number>} No turn about any of the axes the kart spins on. */
function noTurns() {
  return Object.fromEntries(Object.keys(SPINS).map((axis) => [axis, 0]));
}

/** @type {?THREE.Texture} */
let glow = null;

/**
 * Builds a kart with its driver, facing +x. Everything but the shadow hangs
 * off a group named rig, which turns about the kart's middle for tricks.
 * @param {!Character} c
 * @param {!THREE.Object3D} driver The rider's rig, to seat in the kart.
 * @return {!THREE.Group}
 */
function buildKartMesh(c, driver) {
  glow ||= glowTexture();
  const paint = new THREE.MeshPhongMaterial({color: c.kart, shininess: 90, specular: '#666'});
  const chrome = new THREE.MeshPhongMaterial({color: '#c9ced6', shininess: 120, specular: '#fff'});
  const rubber = new THREE.MeshLambertMaterial({color: '#232326'});
  const black = new THREE.MeshPhongMaterial({color: '#18181b', shininess: 40});
  const group = new THREE.Group();
  const rig = new THREE.Group();
  rig.name = 'rig';
  rig.position.y = RIG_HEIGHT;
  group.add(rig);
  const frame = new THREE.Group();
  frame.position.y = -RIG_HEIGHT;
  rig.add(frame);
  const body = new THREE.Group();
  body.name = 'body';
  frame.add(body);

  const add = (parent, geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // A long, low open-wheeler: the cockpit tub and its seat back, a tapering
  // nose with a wide front wing, sidepods, an engine cover running back to
  // a tall rear wing with pointed fins at the tail.
  const profile = new THREE.Shape();
  [[-1.12, 0.18], [0.55, 0.18], [0.55, 0.6], [0.22, 0.52], [-0.5, 0.46], [-0.72, 0.82], [-1.0, 0.8],
    [-1.12, 0.5]].forEach(([x, y], i) => (i ? profile.lineTo(x, y) : profile.moveTo(x, y)));
  const tub = new THREE.ExtrudeGeometry(profile, {depth: 0.8, bevelEnabled: true, bevelThickness: 0.08,
    bevelSize: 0.07, bevelSegments: 3, curveSegments: 4});
  tub.translate(0, 0, -0.4);
  add(body, tub, paint, 0, 0, 0);
  // The nose dips from the tub down to the front wing, which hangs off it on two pylons.
  const length = NOSE.end - NOSE.start;
  const nose = new THREE.CylinderGeometry(NOSE.tip, NOSE.base, length, 14).rotateZ(-Math.PI / 2)
      .scale(1, NOSE.flat, 1).translate(length / 2, 0, 0).rotateZ(-NOSE.droop);
  add(body, nose, paint, NOSE.start, NOSE.y, 0);
  add(body, new THREE.BoxGeometry(0.42, 0.05, 2.0), black, FRONT_WING.x, FRONT_WING.y, 0);
  for (const z of [1.0, -1.0]) {
    add(body, new THREE.BoxGeometry(0.46, 0.22, 0.04), paint, FRONT_WING.x, FRONT_WING.y + 0.06, z);
  }
  for (const z of [0.12, -0.12]) {
    add(body, new THREE.BoxGeometry(0.16, 0.16, 0.03), black, FRONT_WING.x - 0.12, FRONT_WING.y + 0.08, z);
  }
  for (const z of [0.55, -0.55]) {
    add(body, new THREE.CapsuleGeometry(0.2, 1.0, 4, 10), paint, -0.35, 0.35, z).rotation.z = Math.PI / 2;
  }
  const cover = new THREE.CylinderGeometry(0.18, 0.36, 0.9, 12).rotateZ(Math.PI / 2).scale(1, 0.9, 1);
  add(body, cover, paint, -1.45, 0.55, 0);
  add(body, new THREE.CylinderGeometry(0.06, 0.07, 0.3, 10), chrome, -2.0, 0.5, 0).rotation.z = Math.PI / 2;
  // Rear wing on two struts, between pointed fins.
  add(body, new THREE.BoxGeometry(0.42, 0.06, 1.5), paint, WING.x, 1.08, 0).rotation.z = 0.12;
  for (const z of [0.3, -0.3]) add(body, new THREE.BoxGeometry(0.06, 0.5, 0.06), black, WING.x + 0.08, 0.82, z);
  const fin = new THREE.Shape();
  [[0.25, -0.18], [-0.25, -0.18], [-0.4, 0.22], [0.15, 0.15]].forEach(([x, y], i) => (i ? fin.lineTo(x, y) : fin.moveTo(x, y)));
  const finGeometry = new THREE.ExtrudeGeometry(fin, {depth: 0.05, bevelEnabled: false}).translate(0, 0, -0.025);
  for (const z of [WING.span, -WING.span]) add(body, finGeometry, paint, WING.x, 1.1, z);
  add(body, new THREE.CylinderGeometry(0.035, 0.035, 0.45, 6), black, 0.42, 0.75, 0).rotation.z = 0.9;
  const steering = add(body, new THREE.TorusGeometry(0.17, 0.035, 6, 16), black, STEERING_COLUMN, 0.92, 0);
  steering.name = 'steering';
  steering.rotation.y = STEERING_FACING;

  // The rider hangs off a mount at the height the kart turns about, so it can
  // be turned back against the kart.
  const mount = new THREE.Group();
  mount.name = 'mount';
  mount.position.y = RIG_HEIGHT;
  body.add(mount);
  const seat = new THREE.Group();
  seat.position.y = -RIG_HEIGHT;
  mount.add(seat);
  seat.add(driver);

  // Big exposed wheels on suspension arms, well out from the body.
  for (const [x, z, front] of WHEELS) {
    const r = front ? 0.33 : 0.4;
    const w = front ? 0.32 : 0.45;
    add(frame, new THREE.BoxGeometry(0.07, 0.05, Math.abs(z) - 0.3), black, x, r, Math.sign(z) * (Math.abs(z) + 0.3) / 2);
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    pivot.name = front ? 'steer' : '';
    frame.add(pivot);
    const wheel = new THREE.Group();
    wheel.rotation.x = Math.PI / 2;
    wheel.name = 'wheel';
    pivot.add(wheel);
    add(wheel, new THREE.CylinderGeometry(r, r, w, 20), rubber, 0, 0, 0);
    add(wheel, new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 12), chrome, 0, 0, 0);
    add(wheel, new THREE.BoxGeometry(r * 0.9, w + 0.03, 0.06), black, 0, 0, 0);
  }

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.7).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({map: glow, color: '#000', transparent: true, opacity: 0.55, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2}));
  shadow.position.set(0.25, 0.03, 0);
  shadow.name = 'shadow';
  group.add(shadow);

  const flames = new THREE.Group();
  flames.name = 'flames';
  for (const z of [0.22, -0.22]) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({map: glow, color: '#ff9a3c', blending: THREE.AdditiveBlending,
      depthWrite: false}));
    f.position.set(-2.2, 0.5, z * 0.6);
    flames.add(f);
  }
  frame.add(flames);
  return group;
}
