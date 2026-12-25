/**
 * @fileoverview A game of Mudd Ball: the ball, the karts and the rules, moved
 * on in fixed steps by what each driver presses. It draws nothing, plays
 * nothing and uses no clock or chance but its own, and everything about a
 * match is plain data in Match.state. So a server can run one, and a player's
 * browser can go back to an earlier state and play the steps since over again.
 *
 * For both to agree to the last bit, only plain arithmetic and Math.sqrt are
 * used on the way: browsers' engines round Math.sin, exp and hypot differently.
 */

import {GOAL, KICKOFFS, PADS, PITCH, RESPAWNS, distance, goalAt, nearest, noSurface} from './mudd-pitch.js';
import {mulberry32} from './rng.js';

/** Seconds a step moves a match on. */
export const STEP = 1 / 120;
export const GRAVITY = 8.5;
/**
 * How much harder a kart is pulled down once it's falling, in m/s², and how
 * fast it must fall to feel all of that. It drops with some weight but jumps
 * as high as ever, and boost can still hold it up, as none of it applies then.
 */
const FALL = {extra: 11, by: 3};

/**
 * The ball: its radius, the share of its speed the air takes each second, its
 * top speed, how much of its fall it bounces back with, how much a surface
 * grips it, and the speed into a surface under which it stops bouncing.
 */
export const BALL = {radius: 2, drag: 0.03, most: 78, bounce: 0.6, grip: 0.36, settle: 0.4};

/** Half a kart's length, height and width for hitting the ball, and how far its middle rides off the ground. */
export const KART = {length: 1.65, height: 0.62, width: 1.0, ride: 0.55};
/** Top speeds in m/s: on the gas, boosting, and the speed at which a kart is going flat out and can wreck others. */
export const SPEED = {drive: 18.4, most: 30, flat: 28.6, flatOff: 27.4};
/** What moves a kart along the ground, in m/s²: gas from a standstill, at top speed, the brakes, and rolling to a stop. */
export const PUSH = {start: 21, end: 2.1, brake: 45, coast: 6.8};
/** Boost: its push on the ground and in the air in m/s², what a tank holds, what a second uses, and what a kickoff starts with. */
export const BOOST = {ground: 12.9, air: 13.8, tank: 100, use: 33.3, start: 34, small: 12};
/** Seconds until a pad comes back, big and small, and how near a kart must come to it. */
const PAD = {big: 10, small: 4, bigReach: 3, smallReach: 2.2, high: 2.5};
/**
 * How tightly a kart turns at full lock, in radians per meter driven, at
 * speeds in m/s: much tighter slow than fast, which works out at a little
 * over two radians a second at most speeds. Then how much more it turns
 * drifting.
 */
const TURN = {lock: [[0, 0.53], [6.5, 0.306], [13, 0.181], [19.5, 0.106], [22.75, 0.085], [30, 0.068]], drift: 1.45};
/**
 * How sideways sliding is gripped away: its share each second, normally and
 * drifting, and the most the tires can manage, in m/s², by how much of the
 * way the kart's going is sideways. Rolling, they hold a turn at any speed;
 * broadside, as after landing askew, they mostly slide.
 */
const GRIP = {normal: 14, drift: 2.2, most: [[0, 75], [0.35, 60], [1, 17]]};
/**
 * Landing: how upright a kart must be to land on its wheels, as the cosine of
 * its lean, how long it takes to settle square, in seconds, and the share of
 * the way there it goes each step meanwhile and after. Then how much of its
 * fall a landing on its side or roof bounces back, the hop that rolls it over
 * once it's come to rest, and how fast it rolls.
 */
const LANDING = {upright: 0.35, settle: 0.28, ease: 0.09, follow: 0.25, bounce: 0.06, hop: 2.4, roll: 8};
/** How a kart turns when its nose or tail catches something: how hard it is to turn, in m², the fastest it's left turning, and the most its spin can throw it up, in m/s. */
const TIP = {inertia: 1.3, most: 8, lift: 1};
/** The slowest a kart can go and still stick to a wall, how hard it comes away in m/s², and the slowest it can go upside down. */
const STICK = {speed: 5, pull: 9, overhead: 16};
/**
 * A jump: its kick in m/s, the push while it's held in m/s² and for how long, and how long
 * after it a second is still there to use; driven off a wall instead, a kart keeps its second until it lands.
 */
const JUMP = {kick: 3.8, hold: 19, time: 0.2, second: 1.45, double: 3.8};
/**
 * A flip: the speed it adds, and how much more of that for one to the side or
 * against the way the kart's going, the faster it goes; how fast it turns, in
 * radians a second, and how long for; and when it cancels a rise or a fall,
 * in seconds in, with what's left of it after each 120th, until it's let drop.
 */
const FLIP = {speed: 6.5, side: 0.9, back: 1.5, turn: 9.5, time: 0.65, catch: 0.15, level: 0.21, float: 0.65, drop: 0.42};
/**
 * Turning in the air: the push at full stick about each axis, in radians per
 * second squared, how fast each settles, per second, which holding the stick
 * holds off for pitch and yaw, the fastest turn, and what the gas adds.
 */
const AIR = {pitch: [12.5, 2.9], yaw: [9.1, 1.9], roll: [38, 4.8], most: 5.5, glide: 0.87};
/**
 * Catching a wall flown into: the slowest a kart must hit it, in m/s, unless
 * it's boosting; the share of that speed it carries on up the wall with; how
 * fast its wheels swing round to the wall, in radians a second; how hard it's
 * drawn in meanwhile, in m/s²; and how long it has to get there, in seconds.
 */
const CATCH = {from: 5, keep: 0.65, turn: 11, pull: 40, time: 0.4};
/** How far over a kart hitting a wall counts as roof first, as the cosine of its lean. */
const ROOF_FIRST = -0.8;
/** @return {boolean} Whether a surface facing some way is a wall, or enough of the curve below it, to catch. */
const steep = (n) => n[1] > -0.6 && n[1] < 0.92;
/** Seconds a wrecked kart is gone. */
export const WRECKED = 3;
/** What a kart weighs against a ball weighing 1, and how long until the same kart's next hit gets the extra punch, in seconds. */
const HIT = {mass: 6, again: 0.1};
/**
 * The extra punch a hit puts on the ball beyond what the two bodies would do
 * alone: a share of how fast they meet, by that speed in m/s. It's sent from
 * the kart's middle to the ball's, flattened, so ordinary hits go up the pitch
 * rather than into the air, and with less of the way the kart faces, so
 * catching the ball off center turns it more.
 */
const PUNCH = {share: [[0, 0.65], [6.5, 0.65], [30, 0.55], [60, 0.3]], most: 60, flat: 0.35, ahead: 0.65};
/** Seconds of countdown, of celebration after a goal, and how long its replay lasts. */
export const TIMES = {kickoff: 3, goal: 2.6, replay: 4.5};
/** How hard a goal throws the karts near it, and how far it reaches. */
const BLAST = {speed: 22, reach: 26};
/** What a player's doings are worth on the scoreboard. */
export const POINTS = {goals: 5, assists: 3, saves: 3, shots: 1, wrecks: 1};
/**
 * Seconds before a goal that a teammate's touch counts as an assist, ahead that
 * a ball is judged a shot, and since the scoring side's last touch that a ball
 * the other side then knocks in is an own goal.
 */
const CREDIT = {assist: 6, shot: 2.6, own: 4};
/** How far into its own half a side must stop a ball for it to be a save, in meters. */
const SAVE_FROM = 18;
/** The longest play goes on after the clock runs out with the ball still up, in seconds. */
const EXTRA = 8;

/**
 * What a driver presses. Steer is 1 for left; pitch is 1 to lift the nose;
 * roll is 1 to roll right.
 * @typedef {{throttle: number, steer: number, pitch: number, roll: number, jump: boolean, boost: boolean,
 *     drift: boolean}}
 */
export let Input;

/** @return {!Input} Nothing pressed. */
export function idle() {
  return {throttle: 0, steer: 0, pitch: 0, roll: 0, jump: false, boost: false, drift: false};
}

/** @return {!Input} An input as it would come through a network: each stick in one byte. */
function sendable(input) {
  const byte = (v) => Math.round(clamp(v, -1, 1) * 127) / 127;
  return {...input, throttle: byte(input.throttle), steer: byte(input.steer), pitch: byte(input.pitch), roll: byte(input.roll)};
}

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => {
  const d = Math.sqrt(dot(a, a)) || 1;
  return [a[0] / d, a[1] / d, a[2] / d];
};
/** @return {number} A value read off a line through points [at, value], held level past its ends. */
function along(points, at) {
  if (at <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [[a, from], [b, to]] = [points[i - 1], points[i]];
    if (at < b) return from + (to - from) * (at - a) / (b - a);
  }
  return points[points.length - 1][1];
}

/** @return {number} How tightly a kart can turn at a speed, in radians per meter. */
export const tightest = (speed) => along(TURN.lock, Math.abs(speed));

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** Adds b, times s, to a in place. */
const add = (a, b, s = 1) => {
  a[0] += b[0] * s;
  a[1] += b[1] * s;
  a[2] += b[2] * s;
};
/** @return {number} How hard a kart in the air is pulled down, in m/s². */
export const pull = (k) => GRAVITY + (k.boosting ? 0 : FALL.extra * clamp(-k.v[1] / FALL.by, 0, 1));
/** The kart's right, from the way it faces and its up. */
export const rightOf = (k) => cross(k.f, k.u);

const spot = noSurface();

/**
 * Moves a ball through the air and off the pitch's surfaces.
 * @param {!Object} b A ball: x, y, z, its velocity vx, vy, vz and its spin wx, wy, wz.
 * @param {number} dt Seconds.
 * @return {number} How hard it hit something, in m/s, or 0.
 */
export function moveBall(b, dt) {
  const slow = 1 - BALL.drag * dt;
  b.vx *= slow;
  b.vy = b.vy * slow - GRAVITY * dt;
  b.vz *= slow;
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
  if (speed > BALL.most) {
    const k = BALL.most / speed;
    b.vx *= k;
    b.vy *= k;
    b.vz *= k;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  let hardest = 0;
  // Twice, for a ball in a corner that touches two surfaces at once.
  for (let i = 0; i < 2; i++) {
    const s = nearest(b.x, b.y, b.z, spot);
    const deep = BALL.radius - s.depth;
    if (deep <= 0) break;
    b.x += s.x * deep;
    b.y += s.y * deep;
    b.z += s.z * deep;
    hardest = Math.max(hardest, bounce(b, s, dt));
  }
  return hardest;
}

/** Bounces a ball off a surface it's touching. */
function bounce(b, s, dt) {
  const into = -(b.vx * s.x + b.vy * s.y + b.vz * s.z);
  if (into <= 0) return 0;
  const back = into * (1 + (into > BALL.settle ? BALL.bounce : 0));
  b.vx += s.x * back;
  b.vy += s.y * back;
  b.vz += s.z * back;
  // Grip pulls the slide where it touches toward zero, trading speed for spin.
  const r = BALL.radius;
  const along = b.vx * s.x + b.vy * s.y + b.vz * s.z;
  const sx = b.vx - along * s.x - r * (b.wy * s.z - b.wz * s.y);
  const sy = b.vy - along * s.y - r * (b.wz * s.x - b.wx * s.z);
  const sz = b.vz - along * s.z - r * (b.wx * s.y - b.wy * s.x);
  const slide = Math.sqrt(sx * sx + sy * sy + sz * sz);
  if (slide > 1e-6) {
    const j = Math.min(slide * 2 / 7, BALL.grip * back + 4 * dt) / slide;
    b.vx -= sx * j;
    b.vy -= sy * j;
    b.vz -= sz * j;
    const turn = 2.5 / r * j;
    b.wx += (s.y * sz - s.z * sy) * turn;
    b.wy += (s.z * sx - s.x * sz) * turn;
    b.wz += (s.x * sy - s.y * sx) * turn;
  }
  return into;
}

export class Match {
  /**
   * @param {{size: number, seconds: number, seed: number}} options Players a
   *     side, how long a game lasts, and what its chances are drawn from.
   */
  constructor({size, seconds, seed}) {
    const karts = Array.from({length: size * 2}, (_, i) => ({
      team: i < size ? 0 : 1,
      stats: {goals: 0, assists: 0, saves: 0, shots: 0, wrecks: 0, touches: 0},
    }));
    /** Everything about the match: plain data, so it can be copied, sent and gone back to. */
    this.state = {
      tick: 0,
      seed,
      size,
      /** kickoff, play, goal, replay or over. */
      phase: 'kickoff',
      /** Seconds left of the phase, for those that end on their own. */
      timer: TIMES.kickoff,
      clock: seconds,
      overtime: false,
      /** Seconds played on since the clock ran out. */
      extra: 0,
      /** Whether the ball has been hit since kickoff, which starts the clock. */
      live: false,
      score: [0, 0],
      ball: {},
      karts,
      /** @type {!Array<number>} Seconds until each pad is back, 0 for ready. */
      pads: PADS.map(() => 0),
      /** Each kart's last touch since kickoff, newest first: when, and whether it was counted as a shot. */
      touches: [],
      /** The side whose goal the ball is on its way into, or -1. */
      bound: -1,
      /** @type {?{team: number, kart: number, assist: number, speed: number}} The last goal. */
      goal: null,
    };
    /** What happened since the events were last taken: for sound, sparks and the scoreboard. */
    this.events = [];
    this.kickOff();
  }

  /** @return {!Array<!Object>} What happened since this was last called. */
  takeEvents() {
    return this.events.splice(0);
  }

  /** @return {number} A chance from 0 to 1, the same for the same match at the same step. */
  chance() {
    const s = this.state;
    s.seed = (s.seed + 1) | 0;
    return mulberry32(s.seed)();
  }

  /** Sets everyone and the ball out for a kickoff. */
  kickOff() {
    const s = this.state;
    s.ball = {x: 0, y: BALL.radius, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0};
    Object.assign(s, {phase: 'kickoff', timer: TIMES.kickoff, live: false, touches: [], bound: -1, pads: PADS.map(() => 0)});
    const spots = [...KICKOFFS];
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(this.chance() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    s.karts.forEach((k, i) => this.place(k, spots[i % s.size], true));
    this.events.push({type: 'kickoff'});
  }

  /** Stands a kart on the ground at a place given for the side defending -x, facing the middle. */
  place(k, [x, z], atBall) {
    const side = k.team ? -1 : 1;
    const [px, pz] = [x * side, z * side];
    const d = distance(px, pz) || 1;
    Object.assign(k, {
      p: [px, KART.ride, pz], v: [0, 0, 0], w: [0, 0, 0],
      f: atBall ? [-px / d, 0, -pz / d] : [side, 0, 0], u: [0, 1, 0],
      steer: 0, boost: BOOST.start, boosting: false, grounded: true, flat: false, drifting: false,
      /** Whether jump was down last step, seconds since leaving the ground, and seconds the first jump has been held. */
      held: k.held || false, aloft: 0, rising: -1, jumped: false,
      /** Whether the second jump or flip is still there to use. */
      spare: true,
      /** Seconds left of a flip, and the axis it turns on. */
      flip: 0, axis: [0, 0, 0],
      wrecked: 0, hitAt: -1, bumped: 0,
      /** Where it'll come back if it's wrecked, as in RESPAWNS. */
      spot: RESPAWNS[0],
      /** Seconds left of settling onto its wheels after a landing. */
      settling: 0,
      /** The way out of a wall it's catching, if it is, and seconds left to. */
      wall: null,
      catching: 0,
      /** @type {?Array<number>} The way up it's rolling itself back to, off its side or roof. */
      over: null,
    });
  }

  /**
   * Moves the match on one step.
   * @param {!Array<!Input>} inputs One for each kart.
   */
  step(inputs) {
    const s = this.state;
    s.tick++;
    if (s.phase === 'over') return;
    if (s.phase === 'kickoff') {
      // Held through the countdown, jump isn't a press at "Go".
      s.karts.forEach((k, i) => (k.held = inputs[i].jump));
      const before = Math.ceil(s.timer);
      s.timer -= STEP;
      if (s.timer <= 0) {
        s.phase = 'play';
        this.events.push({type: 'go'});
      } else if (Math.ceil(s.timer) !== before) {
        this.events.push({type: 'count', left: Math.ceil(s.timer)});
      }
      return;
    }
    if (s.phase === 'replay') {
      s.timer -= STEP;
      if (s.timer <= 0) this.endReplay();
      return;
    }
    s.karts.forEach((k, i) => this.moveKart(k, i, sendable(inputs[i])));
    this.meetKarts();
    if (s.phase === 'goal') {
      s.timer -= STEP;
      if (s.timer <= 0) Object.assign(s, {phase: 'replay', timer: TIMES.replay});
      return;
    }
    for (let i = 0; i < s.karts.length; i++) this.hitBall(s.karts[i], i);
    const hard = moveBall(s.ball, STEP);
    if (hard > 2) this.events.push({type: 'bounce', speed: hard});
    this.watchPads();
    const goal = goalAt(s.ball.x, BALL.radius);
    if (goal) this.score(goal > 0 ? 0 : 1);
    else this.runClock();
  }

  /** Ends the replay of a goal, by itself or because everyone skipped it, and kicks off again or ends the match. */
  endReplay() {
    const s = this.state;
    if (!s.overtime && s.clock > 0) this.kickOff();
    else if (s.score[0] === s.score[1]) this.goToOvertime();
    else this.finish();
  }

  /** Runs the clock down. At nothing left, play goes on until the ball comes down, then ends or goes to overtime. */
  runClock() {
    const s = this.state;
    if (!s.live) return;
    if (s.overtime) {
      s.clock += STEP;
      return;
    }
    const before = Math.ceil(s.clock);
    s.clock = Math.max(0, s.clock - STEP);
    const left = Math.ceil(s.clock);
    if (left !== before && left <= 10) this.events.push({type: 'clock', left});
    if (s.clock > 0) return;
    s.extra += STEP;
    if (s.ball.y > BALL.radius + 0.08 && s.extra < EXTRA) return;
    if (s.score[0] !== s.score[1]) {
      this.finish();
      return;
    }
    this.goToOvertime();
  }

  /** Kicks off again, with the next goal to win. */
  goToOvertime() {
    this.state.overtime = true;
    this.events.push({type: 'overtime'});
    this.kickOff();
  }

  finish() {
    this.state.phase = 'over';
    this.events.push({type: 'over', winner: this.state.score[0] > this.state.score[1] ? 0 : 1});
  }

  /** Counts a goal for a team, credits it, and throws everyone near it clear. */
  score(team) {
    const s = this.state;
    const b = s.ball;
    s.score[team]++;
    const latest = s.touches.find((t) => s.karts[t.kart].team === team);
    const own = latest && s.touches[0] !== latest && (s.tick - latest.tick) * STEP > CREDIT.own;
    const scorer = own ? undefined : latest;
    const helper = scorer && s.touches.find((t) => t.kart !== scorer.kart && s.karts[t.kart].team === team &&
        t.tick <= scorer.tick && (s.tick - t.tick) * STEP < CREDIT.assist);
    if (scorer) {
      s.karts[scorer.kart].stats.goals++;
      // A goal is a shot, whether or not it looked like one off the kart.
      if (!scorer.counted) s.karts[scorer.kart].stats.shots++;
    }
    if (helper) s.karts[helper.kart].stats.assists++;
    s.goal = {team, kart: scorer ? scorer.kart : -1, assist: helper ? helper.kart : -1,
      speed: distance(b.vx, b.vy, b.vz)};
    for (const k of s.karts) {
      if (k.wrecked > 0) continue;
      const away = [k.p[0] - b.x, k.p[1] - b.y + 2, k.p[2] - b.z];
      const d = Math.sqrt(dot(away, away)) || 1;
      if (d > BLAST.reach) continue;
      add(k.v, away, BLAST.speed * (1 - d / BLAST.reach) / d);
      k.grounded = false;
      k.w = [away[2] / d * 4, 0, -away[0] / d * 4];
    }
    Object.assign(s, {phase: 'goal', timer: TIMES.goal});
    this.events.push({type: 'goal', ...s.goal, x: b.x, y: b.y, z: b.z});
  }

  /** Brings pads back, and gives a kart over one its boost. */
  watchPads() {
    const s = this.state;
    for (let n = 0; n < PADS.length; n++) {
      if (s.pads[n] > 0) s.pads[n] = Math.max(0, s.pads[n] - STEP);
    }
    for (let i = 0; i < s.karts.length; i++) {
      const k = s.karts[i];
      if (k.wrecked > 0 || k.boost >= BOOST.tank || k.p[1] > PAD.high) continue;
      for (let n = 0; n < PADS.length; n++) {
        const [x, z, big] = PADS[n];
        const reach = big ? PAD.bigReach : PAD.smallReach;
        if (s.pads[n] > 0 || Math.abs(k.p[0] - x) > reach || distance(k.p[0] - x, k.p[2] - z) > reach) continue;
        k.boost = big ? BOOST.tank : Math.min(BOOST.tank, k.boost + BOOST.small);
        s.pads[n] = big ? PAD.big : PAD.small;
        this.events.push({type: 'pad', kart: i, pad: n, big});
      }
    }
  }

  /** Moves one kart on by a step. */
  moveKart(k, i, input) {
    if (k.wrecked > 0) {
      k.held = input.jump;
      k.wrecked -= STEP;
      if (k.wrecked > 0) return;
      this.place(k, k.spot, false);
      this.events.push({type: 'back', kart: i});
    }
    const pressed = input.jump && !k.held;
    k.held = input.jump;
    k.bumped = Math.max(0, k.bumped - STEP);
    k.steer += (input.steer - k.steer) * Math.min(1, STEP * 14);
    k.boosting = input.boost && k.boost > 0;
    if (k.boosting) k.boost = Math.max(0, k.boost - BOOST.use * STEP);
    if (k.grounded) this.drive(k, i, input, pressed);
    else this.fly(k, i, input, pressed);

    const speed = Math.sqrt(dot(k.v, k.v));
    if (speed > SPEED.most) add(k.v, k.v, SPEED.most / speed - 1);
    const flat = speed > (k.flat ? SPEED.flatOff : SPEED.flat);
    if (flat && !k.flat) this.events.push({type: 'flat', kart: i});
    k.flat = flat;
    add(k.p, k.v, STEP);
    this.touchDown(k, i);
    this.fend(k);
  }

  /** Drives a kart with its wheels on a surface, whose way up is the kart's own. */
  drive(k, i, input, pressed) {
    const r = rightOf(k);
    let ahead = dot(k.v, k.f);
    let across = dot(k.v, r);
    const off = dot(k.v, k.u);
    k.drifting = input.drift && Math.abs(ahead) > 4;
    const throttle = k.boosting ? 1 : input.throttle;
    if (throttle && ahead * throttle < -0.5) {
      ahead += Math.sign(throttle) * PUSH.brake * STEP;
    } else if (throttle) {
      // Past what the gas alone can reach, holding it keeps the speed a boost gave.
      const share = Math.abs(ahead) / SPEED.drive;
      if (share < 1) ahead += throttle * (PUSH.start + (PUSH.end - PUSH.start) * share) * STEP;
    } else {
      ahead -= Math.sign(ahead) * Math.min(Math.abs(ahead), PUSH.coast * STEP);
    }
    if (k.boosting) ahead += BOOST.ground * STEP;
    const sideways = Math.abs(across) / (Math.abs(ahead) + Math.abs(across) + 1e-6);
    const grip = Math.min(Math.abs(across) * (k.drifting ? GRIP.drift : GRIP.normal), along(GRIP.most, sideways));
    across -= Math.sign(across) * Math.min(Math.abs(across), grip * STEP);
    const turn = k.steer * tightest(ahead) * (k.drifting ? TURN.drift : 1) * ahead;
    k.v = [0, 1, 2].map((n) => k.f[n] * ahead + r[n] * across + k.u[n] * off);
    k.w = [k.u[0] * turn, k.u[1] * turn, k.u[2] * turn];
    spin(k);
    // Down the slope of a wall, and held to it while going fast enough to stick.
    k.v[1] -= GRAVITY * STEP;
    if ((k.u[1] < 0.2 && Math.abs(ahead) < STICK.speed) || (k.u[1] < -0.3 && Math.abs(ahead) < STICK.overhead)) {
      add(k.v, k.u, STICK.pull * 0.12);
      this.leave(k);
      return;
    }
    if (pressed) {
      add(k.v, k.u, JUMP.kick);
      this.leave(k);
      k.rising = 0;
      k.jumped = true;
      this.events.push({type: 'jump', kart: i});
    }
  }

  /** Marks a kart as off the ground. */
  leave(k) {
    Object.assign(k, {grounded: false, aloft: 0, rising: -1, drifting: false, jumped: false});
  }

  /** Flies a kart: gravity, boost, turning, and its second jump or flip. */
  fly(k, i, input, pressed) {
    k.aloft += STEP;
    k.drifting = false;
    k.v[1] -= pull(k) * STEP;
    if (k.rising >= 0) {
      if (input.jump && k.rising < JUMP.time) {
        add(k.v, k.u, JUMP.hold * STEP);
        k.rising += STEP;
      } else {
        k.rising = -1;
      }
    }
    if (k.boosting) add(k.v, k.f, BOOST.air * STEP);
    else if (input.throttle) add(k.v, k.f, input.throttle * AIR.glide * STEP);
    if (pressed && k.spare && (!k.jumped || k.aloft < JUMP.second) && k.flip <= 0) this.jumpAgain(k, i, input);
    if (k.flip > 0) {
      k.flip -= STEP;
      // It catches the kart's rise, then holds it up against falling.
      const into = FLIP.time - k.flip;
      if (into > FLIP.catch && (into < FLIP.level || (into < FLIP.drop && k.v[1] < 0))) k.v[1] *= FLIP.float;
      k.w = k.flip > 0 ? [...k.axis] : k.axis.map((a) => a * 0.15);
      spin(k);
      return;
    }
    if (k.wall) {
      const lean = dot(k.u, k.wall);
      const swing = lean > ROOF_FIRST ? cross(k.u, k.wall) : k.f;
      const size = Math.sqrt(dot(swing, swing)) || 1;
      k.w = swing.map((a) => a * CATCH.turn * (lean < 0 ? 1 / size : Math.min(1 / size, 2)));
      add(k.v, k.wall, -CATCH.pull * STEP);
      k.catching -= STEP;
      if (k.catching <= 0) k.wall = null;
      spin(k);
      return;
    }
    if (k.over) {
      // Rolling back over, it keeps on until it's nearly there.
      const off = dot(k.u, k.over);
      const way = off < -0.95 ? k.f : unit(cross(k.u, k.over));
      k.w = way.map((a) => a * LANDING.roll);
      if (off > 0.9) k.over = null;
      spin(k);
      return;
    }
    const r = rightOf(k);
    const [pitch, yaw, roll] = [dot(k.w, r), dot(k.w, k.u), dot(k.w, k.f)];
    const ease = (now, stick, [push, settle], held) => now + (stick * push - now * settle * (1 - held)) * STEP;
    const p = ease(pitch, input.pitch, AIR.pitch, Math.abs(input.pitch));
    const y = ease(yaw, input.steer, AIR.yaw, Math.abs(input.steer));
    const o = ease(roll, input.roll, AIR.roll, 0);
    k.w = [0, 1, 2].map((n) => r[n] * p + k.u[n] * y + k.f[n] * o);
    const fast = Math.sqrt(dot(k.w, k.w));
    if (fast > AIR.most) k.w = k.w.map((a) => a * AIR.most / fast);
    spin(k);
  }

  /** Uses a kart's second jump: straight up with the stick let go, or a flip the way it's pushed. */
  jumpAgain(k, i, input) {
    k.spare = false;
    k.rising = -1;
    k.wall = null;
    const [x, z] = [-input.pitch, -input.steer];
    const pushed = distance(x, z);
    if (pushed < 0.4) {
      add(k.v, k.u, JUMP.double);
      this.events.push({type: 'jump', kart: i});
      return;
    }
    // Flat along the ground, whichever way the nose points.
    const flat = distance(k.f[0], k.f[2]) || 1;
    const ahead = [k.f[0] / flat, 0, k.f[2] / flat];
    const right = [-ahead[2], 0, ahead[0]];
    const way = [0, 1, 2].map((n) => (ahead[n] * x + right[n] * z) / pushed);
    const going = dot(k.v, ahead);
    const fast = Math.min(1, Math.abs(going) / SPEED.most);
    const against = x * going < 0 && Math.abs(going) > 1;
    add(k.v, ahead, x / pushed * FLIP.speed * (against ? 1 + FLIP.back * fast : 1));
    add(k.v, right, z / pushed * FLIP.speed * (1 + FLIP.side * fast));
    // Turning over the way it goes: about the axis that takes up toward it.
    k.axis = cross([0, 1, 0], way).map((a) => a * FLIP.turn);
    k.flip = FLIP.time;
    this.events.push({type: 'flip', kart: i});
  }

  /** Keeps a kart's wheels on the surface it drives on, lands one coming down, and rights one that lands wrong. */
  touchDown(k, i) {
    const s = nearest(k.p[0], k.p[1], k.p[2], spot);
    const n = [s.x, s.y, s.z];
    const deep = KART.ride - s.depth;
    const upright = dot(k.u, n);
    if (k.grounded) {
      if (upright < LANDING.upright) {
        // Something it's run into rather than onto, such as a goalpost.
        if (deep > 0) this.stop(k, n, deep, 0.2);
        return;
      }
      if (deep < -0.3) {
        this.leave(k);
        return;
      }
      add(k.p, n, deep);
      const speed = Math.sqrt(dot(k.v, k.v));
      add(k.v, n, -dot(k.v, n));
      const kept = Math.sqrt(dot(k.v, k.v));
      // Coming onto a curve bends the way it's going without costing speed.
      if (k.settling <= 0 && kept > 1 && speed / kept < 1.005) add(k.v, k.v, speed / kept - 1);
      k.settling = Math.max(0, k.settling - STEP);
      this.stand(k, n, k.settling > 0 ? LANDING.ease : LANDING.follow);
      return;
    }
    const into = -dot(k.v, n);
    // On the curve its nose and tail touch before its middle does.
    const across = steep(n) && upright > 0.9 && into > 0 && deep > -0.3;
    if (deep <= 0 && !across) return;
    // Just jumped: still leaving the surface it's near.
    if (into < 0 && k.aloft < 0.1) return;
    if (upright > LANDING.upright) {
      add(k.p, n, deep);
      if (steep(n) && into > CATCH.from) this.bend(k, n, into);
      else if (into > 0) add(k.v, n, into);
      Object.assign(k, {grounded: true, spare: true, flip: 0, rising: -1, over: null, wall: null, settling: upright < 0.98 ? LANDING.settle : 0});
      if (into > 2.5) this.events.push({type: 'land', kart: i, speed: into});
      return;
    }
    if (k.wall) {
      this.stop(k, n, deep, 0);
      return;
    }
    // On its side or its roof: it skids to rest, then hops and rolls itself back over.
    this.stop(k, n, deep, LANDING.bounce);
    k.flip = 0;
    for (const axis of [0, 1, 2]) k.v[axis] -= (k.v[axis] - n[axis] * dot(k.v, n)) * 1.5 * STEP;
    k.over = n;
    if (into < 3 && dot(k.v, n) < LANDING.hop) add(k.v, n, LANDING.hop - dot(k.v, n));
  }

  /** Keeps a kart's nose and tail out of the walls. */
  fend(k) {
    for (const end of [1, -1]) {
      const reach = end * (KART.length - 0.45);
      const s = nearest(k.p[0] + k.f[0] * reach, k.p[1] + k.f[1] * reach, k.p[2] + k.f[2] * reach, spot);
      const deep = 0.45 - s.depth;
      const n = [s.x, s.y, s.z];
      if (deep <= 0 || (k.grounded && dot(k.u, n) > LANDING.upright)) continue;
      if (!k.grounded && this.catchWall(k, n)) {
        add(k.p, n, deep);
        continue;
      }
      if (k.grounded || k.flip > 0) {
        this.stop(k, n, deep, 0.05);
        continue;
      }
      // Only the end that's caught is stopped: the rest keeps falling, which tips the kart over it.
      add(k.p, n, deep);
      const arm = cross(k.f, n).map((a) => a * reach);
      const into = -dot(k.v, n) - dot(k.w, arm);
      if (into <= 0) continue;
      const push = into / (1 + dot(arm, arm) / TIP.inertia);
      const rise = dot(k.v, n);
      add(k.v, n, Math.min(push, Math.max(0, TIP.lift - rise)));
      add(k.w, arm, push / TIP.inertia);
      const fast = Math.sqrt(dot(k.w, k.w));
      if (fast > TIP.most) k.w = k.w.map((x) => x * TIP.most / fast);
    }
  }

  /**
   * Has a kart that's flown into a wall, or the curve at its foot, swing its
   * wheels onto it, some of its speed bent to go the way its nose will point.
   * @return {boolean} Whether it's catching the wall.
   */
  catchWall(k, n) {
    if (!steep(n)) return false;
    const into = -dot(k.v, n);
    if (k.wall) {
      if (into > 0) add(k.v, n, into);
      k.wall = n;
      return true;
    }
    if ((into < CATCH.from && !(k.boosting && into > 0)) || this.inMouth(k)) return false;
    this.bend(k, n, into);
    Object.assign(k, {wall: n, catching: CATCH.time, flip: 0, rising: -1, over: null});
    return true;
  }

  /** Stops a kart going into a wall, and sends some of that speed the way its nose will point with its wheels there. */
  bend(k, n, into) {
    const before = dot(k.v, k.v);
    const lean = dot(k.u, n);
    // Its roof swung round to face out of the wall, or, roof first, the kart rolled over where it is.
    const [from, share] = lean > ROOF_FIRST ? [[0, 1, 2].map((a) => k.u[a] + n[a]), dot(k.f, n) / (1 + lean)] : [n, dot(k.f, n)];
    const nose = unit([0, 1, 2].map((a) => k.f[a] - from[a] * share));
    // Only what's going along the ground is bent: a fall onto the curve is just a landing.
    const bent = Math.max(0, -(k.v[0] * n[0] + k.v[2] * n[2])) * CATCH.keep;
    add(k.v, n, into);
    add(k.v, nose, bent);
    const after = dot(k.v, k.v);
    if (after > before) k.v = k.v.map((a) => a * Math.sqrt(before / after));
  }

  /** @return {boolean} Whether a kart is in front of a goal's opening, where there are only posts to hit. */
  inMouth({p: [x, y, z]}) {
    return Math.abs(x) <= PITCH.length && Math.abs(z) < GOAL.width && y < GOAL.height;
  }

  /** Pushes a kart out of something and takes away its speed into it. */
  stop(k, n, deep, bounciness) {
    add(k.p, n, deep);
    const into = -dot(k.v, n);
    if (into > 0) add(k.v, n, into * (1 + bounciness));
  }

  /** Turns a kart toward standing square on a surface. */
  stand(k, n, share) {
    k.u = unit([0, 1, 2].map((a) => k.u[a] + (n[a] - k.u[a]) * share));
    square(k);
  }

  /** Bumps karts that run into each other, and wrecks one hit flat out by the other side. */
  meetKarts() {
    const {karts} = this.state;
    for (let i = 0; i < karts.length; i++) {
      for (let j = i + 1; j < karts.length; j++) {
        const [a, b] = [karts[i], karts[j]];
        if (a.wrecked > 0 || b.wrecked > 0) continue;
        const hit = overlap(a, b);
        if (!hit) continue;
        const {n, deep} = hit;
        const closing = dot(a.v, n) - dot(b.v, n);
        if (closing > 0) {
          const wreck = (hitter, victim, way) => hitter.flat && hitter.team !== victim.team &&
              dot(hitter.f, n) * way > 0.6 && dot(hitter.v, n) * way > dot(victim.v, n) * way;
          const [byA, byB] = [wreck(a, b, 1), wreck(b, a, -1)];
          if (byA) this.wreck(j, i);
          if (byB) this.wreck(i, j);
          if (byA || byB) continue;
          // They share what they had between them, and come apart a little.
          const hitter = dot(a.v, n) > -dot(b.v, n) ? 1 : -1;
          add(a.v, n, -closing * 0.55);
          add(b.v, n, closing * 0.55);
          if (closing > 5 && a.bumped <= 0 && b.bumped <= 0) {
            // A good knock shoves whoever was hit, and lifts their wheels.
            const victim = hitter > 0 ? b : a;
            add(victim.v, n, hitter * Math.min(4, closing * 0.2));
            if (victim.grounded) {
              victim.v[1] += Math.min(2.5, closing * 0.12);
              this.leave(victim);
            }
            this.events.push({type: 'bump', kart: i, other: j, speed: closing});
          }
          a.bumped = b.bumped = 0.25;
        }
        add(a.p, n, -deep / 2);
        add(b.p, n, deep / 2);
      }
    }
  }

  /** Takes a wrecked kart out for a while. */
  wreck(victim, by) {
    const {karts} = this.state;
    const k = karts[victim];
    k.wrecked = WRECKED;
    k.spot = RESPAWNS[Math.floor(this.chance() * RESPAWNS.length)];
    k.boosting = false;
    k.flat = false;
    karts[by].stats.wrecks++;
    this.events.push({type: 'wreck', kart: victim, by, x: k.p[0], y: k.p[1], z: k.p[2]});
  }

  /** Has a kart hit the ball, if it's touching it. */
  hitBall(k, i) {
    if (k.wrecked > 0) return;
    const s = this.state;
    const b = s.ball;
    const away = [b.x - k.p[0], b.y - k.p[1], b.z - k.p[2]];
    if (dot(away, away) > 17) return;
    const r = rightOf(k);
    // The nearest point of the kart's box to the ball's middle.
    const at = [clamp(dot(away, k.f), -KART.length, KART.length), clamp(dot(away, k.u), -KART.height, KART.height),
      clamp(dot(away, r), -KART.width, KART.width)];
    const arm = [0, 1, 2].map((n) => k.f[n] * at[0] + k.u[n] * at[1] + r[n] * at[2]);
    const gap = [away[0] - arm[0], away[1] - arm[1], away[2] - arm[2]];
    const d = Math.sqrt(dot(gap, gap));
    if (d >= BALL.radius) return;
    const n = d > 1e-4 ? gap.map((a) => a / d) : [...k.u];
    const deep = BALL.radius - d;
    b.x += n[0] * deep;
    b.y += n[1] * deep;
    b.z += n[2] * deep;
    // How the kart's body is moving where they touch, its own turning included, against the ball's middle.
    const moving = cross(k.w, arm);
    const rel = [k.v[0] + moving[0] - b.vx, k.v[1] + moving[1] - b.vy, k.v[2] + moving[2] - b.vz];
    const closing = dot(rel, n);
    if (closing <= 0) return;
    const push = closing * HIT.mass / (HIT.mass + 1);
    const kick = [n[0] * push, n[1] * push, n[2] * push];
    add(k.v, n, -push / HIT.mass);
    // The kart grips the ball's skin, dragging it along and setting it spinning.
    const skin = cross([b.wx, b.wy, b.wz], n).map((a) => -a * BALL.radius);
    const slip = [0, 1, 2].map((a) => rel[a] - n[a] * closing - skin[a]);
    const grip = 2 / 7;
    add(kick, slip, grip);
    const turn = cross(n, slip).map((a) => -a * grip * 2.5 / BALL.radius);
    b.wx += turn[0];
    b.wy += turn[1];
    b.wz += turn[2];
    const fresh = (s.tick - k.hitAt) * STEP > HIT.again || k.hitAt < 0;
    if (fresh) {
      const met = [k.v[0] + n[0] * push / HIT.mass - b.vx, k.v[1] + n[1] * push / HIT.mass - b.vy, k.v[2] + n[2] * push / HIT.mass - b.vz];
      const speed = Math.min(PUNCH.most, Math.sqrt(dot(met, met)));
      const way = [away[0], away[1] * PUNCH.flat, away[2]];
      add(way, k.f, -dot(way, k.f) * (1 - PUNCH.ahead));
      add(kick, unit(way), speed * along(PUNCH.share, speed));
    }
    k.hitAt = s.tick;
    b.vx += kick[0];
    b.vy += kick[1];
    b.vz += kick[2];
    if (fresh) this.touched(k, i, Math.sqrt(dot(kick, kick)), [k.p[0] + arm[0], k.p[1] + arm[1], k.p[2] + arm[2]]);
  }

  /** Notes who touched the ball, and whether it was a shot or a save. */
  touched(k, i, speed, at) {
    const s = this.state;
    s.live = true;
    k.stats.touches++;
    const wasBound = s.bound;
    s.bound = this.boundFor();
    const shot = s.bound === 1 - k.team;
    const fresh = shot && wasBound !== s.bound;
    if (fresh) k.stats.shots++;
    // Dribbled in, it's still the one shot.
    const counted = fresh || (shot && Boolean(s.touches.find((t) => t.kart === i)?.counted));
    // Turning away a ball from the far half is no save.
    if (wasBound === k.team && s.bound !== k.team && s.ball.x * (k.team ? -1 : 1) < -SAVE_FROM) {
      k.stats.saves++;
      this.events.push({type: 'save', kart: i});
    }
    s.touches = [{kart: i, tick: s.tick, counted}, ...s.touches.filter((t) => t.kart !== i)];
    this.events.push({type: 'hit', kart: i, speed, shot, x: at[0], y: at[1], z: at[2]});
  }

  /** @return {number} The side whose goal the ball will go into if nobody touches it, or -1. */
  boundFor() {
    const b = {...this.state.ball};
    for (let t = 0; t < CREDIT.shot; t += 1 / 60) {
      moveBall(b, 1 / 60);
      const goal = goalAt(b.x, BALL.radius);
      if (goal) return goal > 0 ? 1 : 0;
    }
    return -1;
  }
}

/** Turns a kart by its spin for a step. */
function spin(k) {
  for (const axis of [k.f, k.u]) {
    const [x, y, z] = cross(k.w, axis);
    axis[0] += x * STEP;
    axis[1] += y * STEP;
    axis[2] += z * STEP;
  }
  k.u = unit(k.u);
  square(k);
}

/** Keeps the way a kart faces square to its up. */
function square(k) {
  const lean = dot(k.f, k.u);
  k.f = unit([k.f[0] - k.u[0] * lean, k.f[1] - k.u[1] * lean, k.f[2] - k.u[2] * lean]);
}

/**
 * Whether two karts overlap, each taken as a pair of balls, nose and tail.
 * @return {?{n: !Array<number>, deep: number}} The way from a to b, and how far they overlap.
 */
function overlap(a, b) {
  const [reach, radius] = [0.75, 0.98];
  const apart = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]];
  if (dot(apart, apart) > 4 * (reach + radius) * (reach + radius)) return null;
  let best = null;
  for (const s of [reach, -reach]) {
    for (const t of [reach, -reach]) {
      const gap = [0, 1, 2].map((n) => b.p[n] + b.f[n] * t - a.p[n] - a.f[n] * s);
      const d = Math.sqrt(dot(gap, gap));
      const deep = radius * 2 - d;
      if (deep > 0 && (!best || deep > best.deep)) best = {n: d > 1e-4 ? gap.map((g) => g / d) : [1, 0, 0], deep};
    }
  }
  return best;
}
