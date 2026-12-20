/**
 * @fileoverview Air tricks and what they score. In the air, holding a
 * direction turns the kart: left or right spins it flat, down flips it, and
 * down with left or right rolls it. Pressing the trick button strikes a
 * grab, picked by the direction held, for as long as it's held. Land square
 * with the rider back in the seat, or bail.
 * Kept free of three.js so it runs under Node for tests.
 */

/**
 * A grab: a pose the rider holds on the kart, scoring more the longer it's
 * held. Signature grabs replace the others while the hype meter is full.
 * A grab that drives an axis turns the kart that way while it's held, and
 * is named and scored by those turns instead.
 * @typedef {{name: string, value: number, perSecond: number, signature: (boolean|undefined),
 *     drives: (string|undefined)}}
 */
export let Grab;

/** @type {!Object<string, !Grab>} Keyed by the rider pose each strikes. */
export const GRABS = {
  handstand: {name: 'Handstand', value: 1, perSecond: 2},
  superman: {name: 'Superman', value: 1.1, perSecond: 2},
  canCan: {name: 'Can-can', value: 0.8, perSecond: 1.6},
  nacNac: {name: 'Nac-nac', value: 0.8, perSecond: 1.6},
  lazyBoy: {name: 'Lazy boy', value: 0.9, perSecond: 1.8},
  heelClicker: {name: 'Heel clicker', value: 0.9, perSecond: 1.8},
  totem: {name: 'Totem', value: 1.6, perSecond: 3, signature: true},
  kite: {name: 'Kite', value: 1.6, perSecond: 3, signature: true},
  kickflip: {name: 'Kickflip', value: 0, perSecond: 0, signature: true, drives: 'kick'},
};

/**
 * Each way the kart turns in the air: how fast, in turns a second; what a
 * whole turn scores; and what a given number of turns is called.
 * @type {!Object<string, {rate: number, value: number, name: function(number): string}>}
 */
export const SPINS = {
  yaw: {rate: 1.8, value: 1, name: (n) => String(n * 360)},
  pitch: {rate: 1.6, value: 1.3, name: (n) => ['Front flip', 'Double front flip', 'Triple front flip'][n - 1] ||
    `${n}x front flip`},
  roll: {rate: 1.8, value: 1.2, name: (n) => ['Barrel roll', 'Double barrel roll', 'Triple barrel roll'][n - 1] ||
    `${n}x barrel roll`},
  /** The kart flipped over under a rider who stays upright above it. */
  kick: {rate: 1.7, value: 2.4, name: (n) => ['Kickflip', 'Double kickflip', 'Triple kickflip'][n - 1] ||
    `${n}x kickflip`},
};

/** Seconds a released grab takes to get the rider back in the seat. */
export const RETURN_TIME = 0.25;
/** A let-go turn past this fraction of a turn carries on round; short of it, it unwinds. */
const CARRY = 0.3;
/** How far off square, in turns, a landing can be and still snap straight. */
const SQUARE = 0.14;
/** What each repeat of a trick on one jump is worth, relative to the last. */
const REPEAT = 0.5;
/** Bonus per extra kind of trick on one jump. */
const VARIETY = 0.25;

/**
 * The grab a press asks for.
 * @param {number} steer -1 (right) to 1 (left).
 * @param {boolean} down Whether down is held.
 * @param {boolean} hyped Whether the signature grabs are unlocked.
 * @return {string} A key of GRABS.
 */
export function chooseGrab(steer, down, hyped) {
  const side = Math.abs(steer) > 0.3 ? Math.sign(steer) : 0;
  if (hyped) return down ? 'kickflip' : side ? 'kite' : 'totem';
  if (down) return side > 0 ? 'heelClicker' : side < 0 ? 'nacNac' : 'lazyBoy';
  return side > 0 ? 'superman' : side < 0 ? 'canCan' : 'handstand';
}

/**
 * What a jump's tricks are worth. Repeats count for less, and mixing kinds
 * of trick earns a bonus.
 * @param {!Array<{key: string, held: number}>} grabs
 * @param {!Object<string, number>} turns Whole turns landed about each axis.
 * @return {number}
 */
export function score(grabs, turns) {
  const {base, multiplier} = tally(grabs, turns);
  return base * multiplier;
}

/**
 * A jump's tricks, added up: their base value, and the multiplier that
 * mixing kinds of trick earns.
 * @param {!Array<{key: string, held: number}>} grabs
 * @param {!Object<string, number>} turns Whole turns about each axis.
 * @return {{base: number, multiplier: number}}
 */
export function tally(grabs, turns) {
  const seen = new Map();
  let points = 0;
  for (const {key, held} of grabs) {
    if (GRABS[key].drives) continue;
    const repeats = seen.get(key) || 0;
    seen.set(key, repeats + 1);
    points += (GRABS[key].value + GRABS[key].perSecond * held) * REPEAT ** repeats;
  }
  for (const [axis, n] of Object.entries(turns)) {
    if (!n) continue;
    seen.set(axis, 1);
    points += SPINS[axis].value * n;
  }
  return {base: points, multiplier: 1 + VARIETY * Math.max(0, seen.size - 1)};
}

/** The tricks done in one stretch of air. */
export class Air {
  constructor() {
    /** @type {?{key: string, t: number, back: number}} The grab under way; back is -1 while held. */
    this.grab = null;
    /** @type {!Array<{key: string, held: number}>} Grabs finished on this jump. */
    this.grabs = [];
    /** How far the kart has turned about each axis, in turns, signed. */
    this.angle = {yaw: 0, pitch: 0, roll: 0, kick: 0};
  }

  /** Forgets the jump. */
  reset() {
    this.grab = null;
    this.grabs = [];
    this.angle = {yaw: 0, pitch: 0, roll: 0, kick: 0};
  }

  /** @return {boolean} Whether anything is under way: a grab, or the kart turned. */
  get busy() {
    return Boolean(this.grab) || Object.values(this.angle).some((a) => a !== 0);
  }

  /**
   * Starts a grab unless one is under way.
   * @param {string} key
   * @return {boolean} Whether it started.
   */
  start(key) {
    if (this.grab) return false;
    this.grab = {key, t: 0, back: -1};
    return true;
  }

  /**
   * Advances the jump.
   * @param {number} dt
   * @param {boolean} held Whether the trick button is held.
   * @param {number} steer -1 (right) to 1 (left).
   * @param {boolean} down Whether down is held.
   * @param {number=} pull 0 to 1: how near the ground is. Near it, the kart
   *     levels itself faster, so a landing is easier to get square.
   */
  update(dt, held, steer, down, pull = 0) {
    const g = this.grab;
    if (g && g.back < 0) {
      if (held) g.t += dt;
      else g.back = 0;
    } else if (g) {
      g.back += dt;
      if (g.back >= RETURN_TIME) {
        this.grabs.push({key: g.key, held: g.t});
        this.grab = null;
      }
    }
    const side = Math.abs(steer) > 0.3 ? Math.sign(steer) : 0;
    const driven = new Set([down ? (side ? 'roll' : 'pitch') : side ? 'yaw' : null]);
    const kicking = this.grab?.back < 0 && GRABS[this.grab.key].drives;
    if (kicking) driven.add(kicking);
    for (const axis of Object.keys(SPINS)) {
      const a = this.angle[axis];
      if (driven.has(axis)) {
        this.angle[axis] = a + (axis === 'pitch' || axis === 'kick' ? 1 : side) * SPINS[axis].rate * dt;
        continue;
      }
      const step = SPINS[axis].rate * (1 + 2 * pull) * dt;
      // Let go, a turn carries on round or unwinds, whichever is nearer.
      const turns = Math.abs(a);
      const whole = Math.floor(turns);
      const target = (turns - whole > CARRY ? whole + 1 : whole) * Math.sign(a);
      this.angle[axis] = Math.abs(target - a) <= step ? target : a + Math.sign(target - a) * step;
    }
  }

  /**
   * @return {number} For a grab let go, how far back to the seat the rider
   *     is, 0 to 1; 0 while it's held or with no grab.
   */
  get returning() {
    const g = this.grab;
    return g && g.back >= 0 ? Math.min(1, g.back / RETURN_TIME) : 0;
  }

  /**
   * @return {!Array<string>} Names of the tricks so far, with whole turns
   *     counted as they pass.
   */
  names() {
    const named = ({key}) => !GRABS[key].drives;
    const names = this.grabs.filter(named).map(({key}) => GRABS[key].name);
    if (this.grab && named(this.grab)) names.push(GRABS[this.grab.key].name);
    for (const axis of Object.keys(SPINS)) {
      const n = Math.floor(Math.abs(this.angle[axis]) + SQUARE);
      if (n) names.push(SPINS[axis].name(n));
    }
    return names;
  }

  /** @return {{base: number, multiplier: number}} What the tricks so far would score, landed now. */
  tally() {
    const grabs = this.grab ? [...this.grabs, {key: this.grab.key, held: this.grab.t}] : this.grabs;
    const turns = {};
    for (const axis of Object.keys(SPINS)) turns[axis] = Math.floor(Math.abs(this.angle[axis]) + SQUARE);
    return tally(grabs, turns);
  }

  /**
   * Ends the jump. A landing is clean with the rider back in the seat, or
   * nearly, and the kart within a little of square; anything else bails
   * and scores nothing.
   * @return {{bailed: boolean, names: !Array<string>, points: number}} Names
   *     are of the tricks tried, bailed or not.
   */
  land() {
    if (this.grab && this.returning >= 0.5) {
      this.grabs.push({key: this.grab.key, held: this.grab.t});
      this.grab = null;
    }
    const turns = {};
    let square = !this.grab;
    for (const axis of Object.keys(SPINS)) {
      const a = Math.abs(this.angle[axis]);
      turns[axis] = Math.round(a);
      if (Math.abs(a - turns[axis]) > SQUARE) square = false;
    }
    const names = this.grabs.filter(({key}) => !GRABS[key].drives).map(({key}) => GRABS[key].name)
        .concat(Object.entries(turns).filter(([, n]) => n)
        .map(([axis, n]) => SPINS[axis].name(n)));
    const result = {bailed: !square, names, points: square ? score(this.grabs, turns) : 0};
    this.reset();
    return result;
  }
}
