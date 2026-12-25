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
 * Once started, a grab plays out for at least lock seconds, button or not:
 * long enough for the pose to be struck, or for the axis it drives to come
 * once round, so tricks can't be tapped out and cut short.
 * A grab that drives an axis turns the kart that way while it's held, from
 * drivesFrom seconds in, for drivesFor seconds if set, and with no value of
 * its own is named and scored by those turns instead. A grab that ends is
 * over at lock seconds, held or not: its rider is back in the seat by then.
 * Ascendant grabs are the hardest of the signature tricks, spelled with
 * four taps, and never handed out for free.
 * @typedef {{name: string, value: number, perSecond: number, lock: number,
 *     signature: (boolean|undefined), ascendant: (boolean|undefined),
 *     drives: (string|undefined), drivesFrom: (number|undefined),
 *     drivesFor: (number|undefined), ends: (boolean|undefined)}}
 */
export let Grab;

/** @type {!Object<string, !Grab>} Keyed by the rider pose each strikes. */
export const GRABS = {
  handstand: {name: 'Handstand', value: 1, perSecond: 2, lock: 0.35},
  superman: {name: 'Superman', value: 1.1, perSecond: 2, lock: 0.35},
  canCan: {name: 'Can-Can', value: 0.8, perSecond: 1.6, lock: 0.35},
  nacNac: {name: 'Nac-Nac', value: 0.8, perSecond: 1.6, lock: 0.35},
  lazyBoy: {name: 'Lazy Boy', value: 0.9, perSecond: 1.8, lock: 0.35},
  heelClicker: {name: 'Heel Clicker', value: 0.9, perSecond: 1.8, lock: 0.35},
  cliffhanger: {name: 'Cliffhanger', value: 1.1, perSecond: 2, lock: 0.4},
  cordova: {name: 'Cordova', value: 1, perSecond: 2, lock: 0.4},
  rockSolid: {name: 'Rock Solid', value: 1.2, perSecond: 2.2, lock: 0.4},
  master: {name: 'Ursa Major', value: 3, perSecond: 5, lock: 0.5, signature: true},
  kite: {name: 'Bearly Hanging', value: 1.6, perSecond: 3, lock: 0.5, signature: true},
  bigBang: {name: 'Bearsplosion', value: 2.6, perSecond: 4.5, lock: 0.5, signature: true},
  supernova: {name: 'Unbearable', value: 10, perSecond: 12, lock: 1.4, signature: true, ascendant: true, drives: 'whip',
    drivesFrom: 0.55},
  salmonRun: {name: 'Salmon Run', value: 14, perSecond: 12, lock: 1.65, signature: true, ascendant: true,
    drives: 'tumble', drivesFrom: 0.25},
  bearsDen: {name: "Bear's Den", value: 20, perSecond: 18, lock: 1.68, signature: true, ascendant: true, ends: true,
    drives: 'twirl', drivesFrom: 0.35, drivesFor: 1},
  teddyBody: {name: 'Teddy Body', value: 2.4, perSecond: 4, lock: 0.8, signature: true, drives: 'prop', drivesFrom: 0.15},
  bearHug: {name: 'Bear Hug', value: 2.4, perSecond: 4, lock: 0.85, signature: true, drives: 'dive', drivesFrom: 0.2},
  handlebear: {name: 'Handlebear', value: 2.8, perSecond: 4.5, lock: 0.65, signature: true, drives: 'tailwhip',
    drivesFrom: 0.15},
  redBearon: {name: 'Red Bearon', value: 2.6, perSecond: 4.2, lock: 1, signature: true, drives: 'loop', drivesFrom: 0.2},
  orbearit: {name: 'Orbearit', value: 2.6, perSecond: 4.5, lock: 0.8, signature: true},
  kickflip: {name: 'Pandamonium', value: 0, perSecond: 0, lock: 0.7, signature: true, drives: 'kick'},
  star: {name: 'Polar Star', value: 0, perSecond: 0, lock: 0.55, signature: true, drives: 'star'},
  tornado: {name: 'Bearnado', value: 0, perSecond: 0, lock: 0.6, signature: true, drives: 'tornado'},
};

/**
 * Each way the kart turns in the air: how fast, in turns a second; what a
 * whole turn scores; what a given number of turns is called; and whether it
 * only ever turns one way, whatever the stick says.
 * @type {!Object<string, {rate: number, value: number, name: function(number): string, oneWay: (boolean|undefined)}>}
 */
export const SPINS = {
  yaw: {rate: 1.8, value: 1, name: (n) => String(n * 360)},
  pitch: {rate: 1.6, value: 1.3, oneWay: true,
    name: (n) => ['Frontflip', 'Double Frontflip', 'Triple Frontflip'][n - 1] || `${n}x Frontflip`},
  /** Flipped over backwards, from a fresh press of up in the air. */
  back: {rate: 1.6, value: 1.3, oneWay: true,
    name: (n) => ['Backflip', 'Double Backflip', 'Triple Backflip'][n - 1] || `${n}x Backflip`},
  /**
   * Whirled round flat by the bear hanging off the tail in the Unbearable:
   * part of that trick, so neither named nor scored on its own.
   */
  whip: {rate: 1.3, value: 0, oneWay: true, name: () => ''},
  roll: {rate: 1.8, value: 1.2, name: (n) => ['Barrel Roll', 'Double Barrel Roll', 'Triple Barrel Roll'][n - 1] ||
    `${n}x barrel roll`},
  /** The kart flipped over under a rider who stays upright above it. */
  kick: {rate: 1.7, value: 2.4, oneWay: true,
    name: (n) => (n === 1 ? 'Pandamonium' : `${n}x Pandamonium`)},
  /** Hype mode's flat spins, twice as fast, the rider standing tall through them. */
  star: {rate: 2.6, value: 3, oneWay: true, name: (n) => `Polar Star ${n * 360}`},
  /** Hype mode's tumbling front flips, the rider stretched out flying. */
  tornado: {rate: 2.2, value: 3.4, oneWay: true, name: (n) => (n === 1 ? 'Bearnado' : `${n}x Bearnado`)},
  /*
   * The rest are parts of signature tricks, so neither named nor scored on
   * their own. Under a rider who stays upright: the kart backflipping, for
   * the Salmon Run, twice round in the time it's locked; barrel-rolling, for
   * the Bear's Den; and whipped flat round its steering column, for the
   * Handlebear. Turning with the rider on board: barrel-rolling, for the
   * Teddy Body; front-flipping, for the Bear Hug; and looping backward, for
   * the Red Bearon.
   */
  tumble: {rate: 1.5, value: 0, oneWay: true, name: () => ''},
  twirl: {rate: 2, value: 0, oneWay: true, name: () => ''},
  prop: {rate: 2, value: 0, oneWay: true, name: () => ''},
  dive: {rate: 1.8, value: 0, oneWay: true, name: () => ''},
  loop: {rate: 1.4, value: 0, oneWay: true, name: () => ''},
  tailwhip: {rate: 2, value: 0, oneWay: true, name: () => ''},
};

/**
 * How a landing rates, by what its tricks scored: each grade's name, and
 * the points it takes. The higher the grade, the bigger the payoff.
 */
export const GRADES = [[3, 'Nice'], [6, 'Sick'], [10, 'Insane'], [16, 'Legendary'], [25, 'Godlike'], [40, 'Ascendant']];

/**
 * @param {number} points What a landing's tricks scored.
 * @return {number} Its grade: 0 for none, 1 for Nice up to 6 for Ascendant.
 */
export function grade(points) {
  return GRADES.filter(([least]) => points >= least).length;
}

/** Seconds a released grab takes to get the rider back in the seat. */
export const RETURN_TIME = 0.25;
/** A let-go turn past this fraction of a turn carries on round; short of it, it unwinds. */
const CARRY = 0.3;
/** How fast a held turn spins up to full rate, in turns per second squared. */
const SPIN_UP = 10;
/** How stiffly a let-go turn settles onto a whole turn, per second. */
const SETTLE = 13;
/** How far off square, in turns, a landing can be and still snap straight. */
const SQUARE = 0.14;
/**
 * How far off square, in turns, a landing can be and still be saved: the
 * kart is set straight, facing forward, and only the whole turns finished
 * count.
 */
const FORGIVE = 0.3;
/** How far back to the seat a let-go grab must be to land it: all but in. */
const SEATED = 0.8;
/**
 * Seconds a direction must be held before it turns the kart, so the quick
 * taps that spell a combo don't jerk it round.
 */
export const SPIN_HOLD = 0.12;
/** What each repeat of a trick on one jump is worth, relative to the last. */
const REPEAT = 0.5;
/** Bonus per extra kind of trick on one jump. */
const VARIETY = 0.25;
/** Points for each transfer: going straight from one grab into a different one. */
const TRANSFER = 0.6;
/** Seconds a grab must be held to be tweaked: pushed further, for a bonus. */
export const TWEAK_TIME = 0.7;
const TWEAK_BONUS = 0.5;
/** Bonus per whole spin taken off axis, mixed with a flip (a cork) or a roll (a rodeo). */
const OFF_AXIS = 0.6;
/** A trick worked within this many seconds of touching down is late, and worth this much more. */
const LATE = 0.3;
const LATE_BONUS = 1.3;

/**
 * The signature tricks, by the directions tapped, in order, just before the
 * trick button in hype mode: U, D, L and R for up, down, left and right.
 * The Ascendant three take four taps: a whole turn of the stick either way
 * for the Unbearable and the Bear's Den, and up-down twice for the Salmon Run.
 * @type {!Object<string, string>}
 */
export const COMBOS = {
  UU: 'master', DU: 'bigBang', DD: 'kickflip', UD: 'tornado', LR: 'star', RL: 'kite',
  LL: 'orbearit', RR: 'teddyBody', UL: 'handlebear', UR: 'bearHug', DR: 'redBearon',
  URDL: 'supernova', ULDR: 'bearsDen', UDUD: 'salmonRun',
};
/**
 * @return {string} A signature trick picked at random, for players who can't
 *     tap combos. The Ascendant ones have to be earned.
 */
export function anyCombo() {
  const keys = Object.values(COMBOS).filter((key) => !GRABS[key].ascendant);
  return keys[Math.floor(Math.random() * keys.length)];
}

/** Seconds a combo can take per tap, from its first tap to the trick button. */
export const TAP_WINDOW = 0.4;

/**
 * The directions held, for combos.
 * @param {number} throttle -1 to 1.
 * @param {number} steer -1 (right) to 1 (left).
 * @return {!Array<string>} Any of U, D, L and R.
 */
export function directions(throttle, steer) {
  const held = [];
  if (throttle) held.push(throttle > 0 ? 'U' : 'D');
  if (Math.abs(steer) > 0.3) held.push(steer > 0 ? 'L' : 'R');
  return held;
}

/**
 * The grab a press asks for, by the direction held.
 * @param {number} steer -1 (right) to 1 (left).
 * @param {boolean} down Whether down is held.
 * @param {boolean=} up Whether up has been pressed in the air: the gas held
 *     off the lip doesn't count.
 * @return {string} A key of GRABS.
 */
export function chooseGrab(steer, down, up = false) {
  const side = Math.abs(steer) > 0.3 ? Math.sign(steer) : 0;
  if (down) return side > 0 ? 'heelClicker' : side < 0 ? 'nacNac' : 'lazyBoy';
  if (up) return side > 0 ? 'cordova' : side < 0 ? 'rockSolid' : 'cliffhanger';
  return side > 0 ? 'superman' : side < 0 ? 'canCan' : 'handstand';
}

/**
 * What a jump's tricks are worth. Repeats count for less, and mixing kinds
 * of trick earns a bonus.
 * @param {!Array<{key: string, held: number}>} grabs
 * @param {!Object<string, number>} turns Whole turns landed about each axis.
 * @param {number=} transfers Times one grab went straight into another.
 * @return {number}
 */
export function score(grabs, turns, transfers = 0) {
  const {base, multiplier} = tally(grabs, turns, transfers);
  return base * multiplier;
}

/**
 * A jump's tricks, added up: their base value, and the multiplier that
 * mixing kinds of trick earns.
 * @param {!Array<{key: string, held: number}>} grabs
 * @param {!Object<string, number>} turns Whole turns about each axis.
 * @param {number=} transfers Times one grab went straight into another.
 * @return {{base: number, multiplier: number}}
 */
export function tally(grabs, turns, transfers = 0) {
  const seen = new Map();
  let points = TRANSFER * transfers;
  for (const {key, held} of grabs) {
    if (!GRABS[key].value) continue;
    const repeats = seen.get(key) || 0;
    seen.set(key, repeats + 1);
    const tweak = held >= TWEAK_TIME ? TWEAK_BONUS : 0;
    points += (GRABS[key].value + GRABS[key].perSecond * held + tweak) * REPEAT ** repeats;
  }
  for (const [axis, n] of Object.entries(turns)) {
    if (!n || !SPINS[axis].value) continue;
    seen.set(axis, 1);
    points += SPINS[axis].value * n;
  }
  if (turns.yaw && (turns.pitch || turns.back || turns.roll)) points += OFF_AXIS * turns.yaw;
  return {base: points, multiplier: 1 + VARIETY * Math.max(0, seen.size - 1)};
}

/**
 * Names a jump's tricks: grabs held long enough are tweaked, and a spin
 * mixed with a flip is a cork, with a roll a rodeo.
 * @param {!Array<{key: string, held: number}>} grabs
 * @param {!Object<string, number>} turns Whole turns about each axis.
 * @param {number=} transfers Times one grab went straight into another.
 * @return {!Array<string>}
 */
export function describe(grabs, turns, transfers = 0) {
  const names = grabs.filter(({key}) => GRABS[key].value)
      .map(({key, held}) => (held >= TWEAK_TIME ? 'Tweaked ' : '') + GRABS[key].name);
  if (transfers) names.push(transfers > 1 ? `${transfers}x Transfer` : 'Transfer');
  const off = turns.yaw && (turns.pitch ? 'pitch' : turns.back ? 'back' : turns.roll ? 'roll' : null);
  for (const axis of Object.keys(SPINS)) {
    if (!turns[axis] || axis === off || !SPINS[axis].value) continue;
    names.push(axis === 'yaw' && off ? `${off === 'pitch' ? 'Cork' : 'Rodeo'} ${turns.yaw * 360}` :
      SPINS[axis].name(turns[axis]));
  }
  return names;
}

/** @return {!Object<string, number>} A zero for every axis the kart turns about. */
function zeroes() {
  return Object.fromEntries(Object.keys(SPINS).map((axis) => [axis, 0]));
}

/** The tricks done in one stretch of air. */
export class Air {
  constructor() {
    /** @type {?{key: string, t: number, back: number}} The grab under way; back is -1 while held. */
    this.grab = null;
    /** @type {!Array<{key: string, held: number}>} Grabs finished on this jump. */
    this.grabs = [];
    /** How far the kart has turned about each axis, in turns, signed. */
    this.angle = zeroes();
    /** How fast it's turning about each axis, in turns a second. */
    this.spin = zeroes();
    /** How many times one grab has gone straight into another this jump. */
    this.transfers = 0;
    /** @type {!Object<string, ?number>} The whole turn each let-go axis is settling on, chosen as it's let go. */
    this.goal = {};
    /** Seconds in the air, and when a trick was last being worked. */
    this.time = 0;
    this.lastInput = -Infinity;
    /** @type {!Array<{dir: string, time: number}>} Directions tapped this jump, for combos. */
    this.taps = [];
    /** @type {?Array<string>} The directions last held; null until the jump's first look. */
    this.holding = null;
    /** Whether up has been pressed since takeoff and is still held: the gas held off the lip isn't. */
    this.upFresh = false;
    /** The stick's direction in the air, and how long it's been held. */
    this.stick = '';
    this.stickTime = 0;
  }

  /** Forgets the jump. */
  reset() {
    this.grab = null;
    this.grabs = [];
    this.angle = zeroes();
    this.spin = zeroes();
    this.transfers = 0;
    this.goal = {};
    this.time = 0;
    this.lastInput = -Infinity;
    this.taps = [];
    this.holding = null;
    this.upFresh = false;
    this.stick = '';
    this.stickTime = 0;
  }

  /**
   * Notes the directions held, counting each fresh press as a tap, whatever
   * else is held: the gas held through a jump doesn't hide a steer. Whatever
   * is held at takeoff isn't a tap.
   * @param {!Array<string>} dirs From directions().
   */
  track(dirs) {
    if (this.holding) {
      for (const dir of dirs) if (!this.holding.includes(dir)) this.taps.push({dir, time: this.time});
    }
    this.upFresh = dirs.includes('U') && (this.upFresh || Boolean(this.holding && !this.holding.includes('U')));
    this.holding = dirs;
  }

  /**
   * The signature trick the last taps spell out, the longest that fits, if
   * they came quickly enough. A combo, once used, is spent.
   * @return {?string} A key of GRABS, or null.
   */
  combo() {
    const spelled = Object.keys(COMBOS)
        .filter((dirs) => {
          const taps = this.taps.slice(-dirs.length);
          return taps.length === dirs.length && taps.map((t) => t.dir).join('') === dirs &&
            this.time - taps[0].time <= TAP_WINDOW * dirs.length;
        })
        .sort((a, b) => b.length - a.length)[0];
    if (!spelled) return null;
    this.taps = [];
    return COMBOS[spelled];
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
    if (this.grab?.back < 0) return false;
    // Pressed again on the way back to the seat, it goes straight into the
    // next grab: a transfer, if that's a different one.
    if (this.grab) {
      this.grabs.push({key: this.grab.key, held: this.grab.t});
      if (this.grab.key !== key) this.transfers++;
    }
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
    this.time += dt;
    const g = this.grab;
    if (g && g.back < 0) {
      if ((held && !GRABS[g.key].ends) || g.t < GRABS[g.key].lock) g.t += dt;
      else g.back = 0;
    } else if (g) {
      g.back += dt;
      if (g.back >= RETURN_TIME) {
        this.grabs.push({key: g.key, held: g.t});
        this.grab = null;
      }
    }
    const side = Math.abs(steer) > 0.3 ? Math.sign(steer) : 0;
    const up = this.upFresh && !down;
    const stick = down ? (side ? 'roll' : 'pitch') : side ? 'yaw' : up ? 'back' : '';
    this.stickTime = stick === this.stick ? this.stickTime + dt : 0;
    this.stick = stick;
    const on = this.grab;
    // A hype-mode trick moves the kart its own way: the stick turns it
    // only through normal grabs, and between tricks.
    const owned = on?.back < 0 && GRABS[on.key].signature;
    const driven = new Set(stick && !owned && this.stickTime >= SPIN_HOLD ? [stick] : []);
    const drive = on && GRABS[on.key];
    const from = drive?.drivesFrom || 0;
    const kicking = on?.back < 0 && on.t >= from && on.t < from + (drive.drivesFor ?? Infinity) && drive.drives;
    if (kicking) driven.add(kicking);
    if (side || down || up || this.grab?.back < 0) this.lastInput = this.time;
    for (const axis of Object.keys(SPINS)) {
      const a = this.angle[axis];
      let v = this.spin[axis];
      if (driven.has(axis)) {
        const want = (SPINS[axis].oneWay ? 1 : side) * SPINS[axis].rate;
        v += Math.max(-SPIN_UP * dt, Math.min(SPIN_UP * dt, want - v));
        this.goal[axis] = null;
      } else {
        // Let go, a turn glides on round or eases back, whichever is nearer,
        // settling like a damped spring. Near the ground it settles harder.
        // The goal is fixed as it's let go, so momentum can't carry it on
        // into another turn.
        if (this.goal[axis] == null) {
          const turns = Math.abs(a);
          const whole = Math.floor(turns);
          this.goal[axis] = (turns - whole > CARRY ? whole + 1 : whole) * Math.sign(a);
        }
        const target = this.goal[axis];
        const k = SETTLE * (1 + 3 * pull);
        v += (k * k * (target - a) - 2 * k * v) * dt;
        const most = SPINS[axis].rate * (1 + 3 * pull);
        v = Math.max(-most, Math.min(most, v));
        if (Math.abs(target - a) < 1e-3 && Math.abs(v) < 0.05) {
          this.angle[axis] = target;
          this.spin[axis] = 0;
          continue;
        }
      }
      this.spin[axis] = v;
      this.angle[axis] = a + v * dt;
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
    const grabs = this.grab ? [...this.grabs, {key: this.grab.key, held: this.grab.t}] : this.grabs;
    return describe(grabs, this.turnsSoFar(), this.transfers);
  }

  /**
   * @return {number} How many tricks have registered on this jump so far:
   *     each grab once it's struck, each transfer, and each whole turn.
   */
  done() {
    const struck = this.grab && this.grab.t >= GRABS[this.grab.key].lock ? 1 : 0;
    const turns = Object.entries(this.turnsSoFar()).reduce((sum, [axis, n]) => sum + (SPINS[axis].value ? n : 0), 0);
    return this.grabs.length + struck + this.transfers + turns;
  }

  /** @return {!Object<string, number>} Whole turns about each axis so far, counted as they pass. */
  turnsSoFar() {
    const turns = {};
    for (const axis of Object.keys(SPINS)) turns[axis] = Math.floor(Math.abs(this.angle[axis]) + SQUARE);
    return turns;
  }

  /** @return {{base: number, multiplier: number}} What the tricks so far would score, landed now. */
  tally() {
    const grabs = this.grab ? [...this.grabs, {key: this.grab.key, held: this.grab.t}] : this.grabs;
    return tally(grabs, this.turnsSoFar(), this.transfers);
  }

  /**
   * Ends the jump. A landing is clean with the rider back in the seat, or
   * nearly, and the kart within a little of square, or saved, set straight
   * facing forward, if a little further off; anything else bails and scores
   * nothing. Tricks worked right up to a clean landing are late,
   * and worth more.
   * @return {{bailed: boolean, names: !Array<string>, points: number}} Names
   *     are of the tricks tried, bailed or not.
   */
  land() {
    if (this.grab && this.returning >= SEATED) {
      this.grabs.push({key: this.grab.key, held: this.grab.t});
      this.grab = null;
    }
    const turns = {};
    let square = !this.grab;
    for (const axis of Object.keys(SPINS)) {
      const a = Math.abs(this.angle[axis]);
      const whole = Math.round(a);
      const off = Math.abs(a - whole);
      // Square, it counts; a little further off, it's set straight and only
      // the turns finished count; further still, it bails.
      turns[axis] = off <= SQUARE ? whole : Math.floor(a);
      if (off > FORGIVE) square = false;
    }
    const names = describe(this.grabs, turns, this.transfers);
    let points = square ? score(this.grabs, turns, this.transfers) : 0;
    if (points && this.time - this.lastInput < LATE) {
      points *= LATE_BONUS;
      names.push('Full');
    }
    const result = {bailed: !square, names, points};
    this.reset();
    return result;
  }
}

/**
 * Counts up tricks done more than once in a string of them, so a long one can be taken in at a glance.
 * @param {!Array<string>} names In the order they were done.
 * @return {!Array<string>} Each once, where it first came, such as "4x Handstand".
 */
export function countUp(names) {
  const counts = new Map();
  for (const name of names) counts.set(name, (counts.get(name) || 0) + 1);
  return [...counts].map(([name, n]) => (n > 1 ? `${n}x ${name}` : name));
}
