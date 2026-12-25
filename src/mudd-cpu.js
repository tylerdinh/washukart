/**
 * @fileoverview The Mudd Ball CPU players. Each looks ahead at where the ball
 * is going, works out who on its side gets there first, and either plays the
 * ball or covers for whoever does. All one does is press the same buttons a
 * player has, so it can sit in any seat of a match.
 */

import {BALL, BOOST, GRAVITY, KART, PUSH, SPEED, STEP, cross, dot, idle, moveBall, pull, rightOf, tightest, unit} from './mudd-match.js';
import {GOAL, PADS, PITCH, distance, goalAt, nearest, noSurface} from './mudd-pitch.js';
import {mulberry32} from './rng.js';

/**
 * How each difficulty plays. They all drive the same kart and differ in
 * judgment: seconds between decisions, seconds to notice someone else's
 * touch, how far off shots go in radians (most within one, nearly all within
 * two), how much of a proper run-up they take, how long a straight must be to
 * boost down it in meters, the chance of dithering over a ball and of being
 * ready to flip into it, which hits it much harder, whether they fly up to
 * one, and the highest one they jump for.
 */
export const LEVELS = {
  easy: {think: 0.25, react: 0.4, miss: 0.23, line: 0.5, boost: 35, dither: 0.2, flips: 0, flies: false, high: 2.9},
  normal: {think: 0.13, react: 0.3, miss: 0.15, line: 1, boost: 7, dither: 0.12, flips: 0.2, flies: false, high: 4.6},
  hard: {think: 0.07, react: 0.12, miss: 0.04, line: 1, boost: 7, dither: 0, flips: 1, flies: true, high: 5.5},
};

/** How far ahead the ball is followed, in seconds, and how far apart the moments kept are. */
const AHEAD = {seconds: 4, every: 0.05};
/** Seconds between fresh looks ahead when nobody touches the ball. */
const LOOK_AGAIN = 0.1;
/** The longest a kart backs round to face something, in seconds. */
const SWING = 1.1;
/** Seconds stuck before a kart backs up, and how long it backs up for. */
const STUCK = {after: 0.9, back: 0.8};

/** Choosing who plays the ball: what being on the wrong side of it and having just had it cost, in seconds, and how sure to be to swap. */
const TURNS = {wrongSide: 0.8, justPlayed: 0.7, recent: 1.2, swap: 0.3, locked: 0.6, human: 0.4};
/** How far inside the posts shots are aimed, in meters, and how far off a kart's middle is from the ball's as they meet. */
const POST = 2.7;
const CONTACT = 3.3;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** How fast and far a kart gets from a standstill, every 20th of a second, on gas alone and boosting. */
const RUNS = [false, true].map((boosting) => {
  const run = [];
  let [v, d] = [0, 0];
  for (let i = 0; i < 240; i++) {
    run.push([v, d]);
    v += (v < SPEED.drive ? PUSH.start + (PUSH.end - PUSH.start) * v / SPEED.drive : 0) / 20;
    if (boosting && i < BOOST.tank / BOOST.use * 20) v += BOOST.ground / 20;
    v = Math.min(v, SPEED.most);
    d += v / 20;
  }
  return run;
});

/** @return {number} Seconds a kart needs to drive so far in a straight line, already going at a speed. */
function straightTime(far, speed, boosting) {
  const run = RUNS[boosting ? 1 : 0];
  let from = 0;
  while (from < run.length - 1 && run[from + 1][0] > run[from][0] && run[from][0] < speed) from++;
  let to = from;
  while (to < run.length - 1 && run[to][1] - run[from][1] < far) to++;
  return (to - from) / 20;
}

/** @return {number} The tightest a kart can turn at a speed, as a radius in meters. */
function turnRadius(speed) {
  return 1 / tightest(speed);
}

/** @return {number} Seconds for a kart to get to (x, z), turning included. */
export function timeTo(k, x, z) {
  const [dx, dz] = [x - k.p[0], z - k.p[2]];
  const far = distance(dx, dz);
  const flat = distance(k.f[0], k.f[2]) || 1;
  const facing = far > 0.1 ? (dx * k.f[0] + dz * k.f[2]) / (far * flat) : 1;
  const speed = Math.max(0, dot(k.v, k.f));
  const u = 1 - facing;
  const across = Math.sqrt(Math.max(0, 1 - facing * facing));
  const inside = far < 2 * turnRadius(speed) * across ? 1.1 : 0;
  return u * (0.1 + 0.34 * u + 0.015 * speed) + inside + straightTime(Math.max(0, far - CONTACT), speed, k.boost > 12);
}

/** What every CPU player knows: where the ball is going, when each kart can get to it, and whose ball it is on each side. */
export class Forecast {
  /** @param {!Array<number>=} humans The seats people are in, whom teammates leave the ball to when it's close. */
  constructor(humans = []) {
    this.humans = humans;
    /** @type {!Array<{t: number, x: number, y: number, z: number}>} */
    this.moments = [];
    this.madeAt = -Infinity;
    this.touch = null;
    /** @type {!Array<!Object>} The first moment each kart could be at the ball. */
    this.meets = [];
    /** Whose ball it is on each side, and who's last back, as seats. */
    this.first = [-1, -1];
    this.last = [-1, -1];
  }

  /**
   * @param {!Object} state A match's state.
   * @return {!Array<{t: number, x: number, y: number, z: number}>} The ball
   *     from now on, t in seconds from now, as far as the next goal.
   */
  look(state) {
    const touch = state.touches[0]?.tick;
    const age = (state.tick - this.madeAt) * STEP;
    if (age < LOOK_AGAIN && age >= 0 && touch === this.touch) return this.moments;
    this.madeAt = state.tick;
    this.touch = touch;
    this.moments = [];
    const b = {...state.ball};
    const steps = Math.round(AHEAD.every * 60);
    for (let t = 0; t < AHEAD.seconds; t += AHEAD.every) {
      this.moments.push({t, x: b.x, y: b.y, z: b.z});
      if (goalAt(b.x, BALL.radius)) break;
      for (let i = 0; i < steps; i++) moveBall(b, 1 / 60);
    }
    this.meets = state.karts.map((k) => this.meet(k));
    for (const team of [0, 1]) this.share(state, team);
    return this.moments;
  }

  /** @return {!Object} The first moment a kart could be at the ball, low enough to hit, or the last one seen. */
  meet(k) {
    let last = null;
    for (const m of this.moments) {
      if (m.y > REACH) continue;
      last = m;
      if (timeTo(k, m.x, m.z) <= m.t) return m;
    }
    const end = last || this.moments[this.moments.length - 1];
    return {...end, t: Math.max(end.t, timeTo(k, end.x, end.z))};
  }

  /** Settles whose ball it is on a side and who's last back, not changing its mind over nothing. */
  share(state, team) {
    const side = team ? -1 : 1;
    const seats = state.karts.map((_, i) => i).filter((i) => state.karts[i].team === team && state.karts[i].wrecked <= 0);
    const cost = (i) => {
      const [k, m] = [state.karts[i], this.meets[i]];
      const far = distance(m.x - k.p[0], m.z - k.p[2]) || 1;
      const wrong = Math.max(0, -(m.x - k.p[0]) * side / far);
      const had = state.touches.some((t) => t.kart === i && (state.tick - t.tick) * STEP < TURNS.recent);
      return m.t + wrong * TURNS.wrongSide + (had ? TURNS.justPlayed : 0) - (this.humans.includes(i) ? TURNS.human : 0);
    };
    const costs = new Map(seats.map((i) => [i, cost(i)]));
    const best = seats.reduce((a, i) => (a < 0 || costs.get(i) < costs.get(a) ? i : a), -1);
    const now = this.first[team];
    const held = costs.has(now) && (costs.get(best) > costs.get(now) - TURNS.swap ||
        (this.meets[now].t < TURNS.locked && !this.humans.includes(now)));
    this.first[team] = held ? now : best;
    const home = (i) => distance(state.karts[i].p[0] + side * PITCH.length, state.karts[i].p[2]) - (i === this.last[team] ? 8 : 0);
    this.last[team] = seats.filter((i) => i !== this.first[team]).reduce((a, i) => (a < 0 || home(i) < home(a) ? i : a), -1);
  }
}

/** The highest ball anyone's counted as able to get to, in meters. */
const REACH = 4.6;

/**
 * The stick that turns a kart in the air to point its nose one way with its
 * roof another, stopping as it gets there.
 * @param {!Object} k A kart from a match's state.
 * @param {!Array<number>} way Where to point the nose; a unit vector.
 * @param {!Array<number>=} up Where to point the roof.
 * @return {{pitch: number, steer: number, roll: number}}
 */
export function pointNose(k, way, up = [0, 1, 0]) {
  const r = rightOf(k);
  let off = cross(k.f, way);
  // Facing dead away, any way round will do.
  if (dot(k.f, way) < -0.95) off = k.u;
  // Past halfway over the lean seems to shrink again, down to nothing on its roof, so there it rolls as hard as it can.
  const lean = dot(cross(k.u, up), k.f);
  const over = dot(k.u, up) < 0 && Math.abs(dot(k.f, up)) < 0.8 ? (lean < 0 ? -1 : 1) : lean;
  const stick = (error, turning) => clamp(error * 4.5 - turning * 0.75, -1, 1);
  return {
    pitch: stick(dot(off, r), dot(k.w, r)),
    steer: stick(dot(off, k.u), dot(k.w, k.u)),
    roll: stick(over, dot(k.w, k.f)),
  };
}

const spot = noSurface();

/** How far ahead a kart's fall is looked along for where it'll land, and in what steps, in seconds. */
const FALLING = {ahead: 1.5, step: 0.05};

/**
 * Where a kart in the air will land, left to itself.
 * @param {!Object} k A kart from a match's state.
 * @return {{t: number, up: !Array<number>, v: !Array<number>}} Seconds until
 *     then, Infinity if that's a way off, the way out of the surface, and how
 *     it'll be going.
 */
export function landing(k) {
  const p = [...k.p];
  const v = [...k.v];
  const {step} = FALLING;
  for (let t = 0; t < FALLING.ahead; t += step) {
    const s = nearest(p[0], p[1], p[2], spot);
    // A surface it's already leaving, such as the turf under a jump, isn't the one.
    if (s.depth < KART.ride + 0.3 && v[0] * s.x + v[1] * s.y + v[2] * s.z < 0) return {t, up: [s.x, s.y, s.z], v};
    v[1] -= pull({v, boosting: k.boosting}) * step;
    for (let n = 0; n < 3; n++) p[n] += v[n] * step;
  }
  return {t: Infinity, up: [0, 1, 0], v};
}

/**
 * The stick that brings a kart down on its wheels: roof away from whatever
 * it's coming down on, nose the way it'll go from there, which is up a wall
 * it's heading straight at.
 * @param {!Object} k A kart from a match's state.
 * @param {!Object=} land Where it'll land, from landing.
 * @return {{pitch: number, steer: number, roll: number}}
 */
export function levelOut(k, {up, v} = landing(k)) {
  const off = dot(v, up);
  const on = [v[0] - up[0] * off, v[1] - up[1] * off, v[2] - up[2] * off];
  // Whatever goes into a wall comes out up it; into the turf, it's only lost.
  for (let n = 0; n < 3; n++) on[n] -= off * ((n === 1 ? 1 : 0) - up[1] * up[n]);
  const way = dot(on, on) > 9 ? unit(on) : unit(cross(up, rightOf(k)));
  return pointNose(k, way, up);
}

/** One CPU player. */
export class Cpu {
  /**
   * @param {number} seat Which kart in the match it drives.
   * @param {!Object} level One of LEVELS.
   * @param {number=} seed What its slips are drawn from: its own, so a match plays out the same from its inputs alone.
   */
  constructor(seat, level, seed = 1) {
    this.chance = mulberry32(seed * 31 + seat);
    this.seat = seat;
    this.level = level;
    this.wait = 0;
    this.stuck = 0;
    this.backing = 0;
    /** @type {?Object} What it's decided to do: where to be, when, and whether it's playing the ball. */
    this.plan = null;
    /** How its aim is off for now, -1 to 1, redrawn with every touch. */
    this.error = 0;
    this.touch = null;
    /** Whether it's ready to flip into the ball this time. */
    this.flips = false;
    /** Seconds left of backing round to face something too close to turn to. */
    this.swing = 0;
    /** Seconds it'll go on dithering over a ball. */
    this.dither = 0;
    /** Seconds into a jump at the ball, or -1. */
    this.leap = -1;
  }

  /**
   * @param {!Object} match The Match.
   * @param {!Forecast} forecast
   * @return {!Object} The Input to play this step.
   */
  play(match, forecast) {
    const s = match.state;
    const k = s.karts[this.seat];
    const input = idle();
    if (k.wrecked > 0 || s.phase !== 'play') {
      Object.assign(this, {plan: null, wait: 0, leap: -1, stuck: 0, backing: 0, dither: 0, swing: 0});
      return input;
    }
    forecast.look(s);
    this.wait -= STEP;
    this.dither -= STEP;
    // Someone else's touch takes a moment to sink in; until then it plays the ball that was.
    const news = s.touches[0];
    const unaware = news && news.kart !== this.seat && (s.tick - news.tick) * STEP < this.level.react;
    if (!this.plan || (this.wait <= 0 && !unaware)) {
      this.wait = this.level.think;
      this.decide(match, k, forecast);
    }
    this.plan.at -= STEP;
    if (!k.grounded) this.fly(s, k, input);
    else this.drive(s, k, input);
    return input;
  }

  /** Decides what to do: play the ball, or cover for a teammate. */
  decide(match, k, forecast) {
    const s = match.state;
    const touch = s.touches[0]?.tick ?? -1;
    if (touch !== this.touch) {
      this.touch = touch;
      // Drawn once a play, not every moment, so a shot is off rather than shaky. Three draws make middling errors likeliest.
      this.error = ((this.chance() + this.chance() + this.chance()) * 2 - 3) * this.level.miss;
      if (this.chance() < this.level.dither) this.dither = 0.45;
      this.flips = this.chance() < this.level.flips;
    }
    const side = k.team ? -1 : 1;
    if (forecast.first[k.team] !== this.seat) {
      this.plan = this.cover(s, side, forecast.last[k.team] === this.seat);
      this.fetchBoost(s, k, side);
      return;
    }
    const mine = this.pick(k, forecast);
    const end = forecast.moments[forecast.moments.length - 1];
    if (goalAt(end.x, BALL.radius) === -side) {
      // It's going in: get to it first, or failing that to where it'll cross the line.
      this.plan = mine.t < end.t ? this.strike(k, mine, side) :
          {play: true, x: -side * PITCH.length, y: end.y, z: end.z, shot: [side, 0], at: end.t};
      return;
    }
    this.plan = this.strike(k, mine, side);
  }

  /** @return {!Object} The moment to play the ball at: as soon as it's in reach, or for one who flies, up in the air. */
  pick(k, forecast) {
    const {high, flies} = this.level;
    for (const m of forecast.moments) {
      if (m.y > high && !(flies && m.y < 13 && k.boost > 45)) continue;
      if (timeTo(k, m.x, m.z) <= m.t) return m;
    }
    return forecast.meets[this.seat];
  }

  /** Plays the ball toward the goal, or out of its own end. */
  strike(k, m, side) {
    const [dx, dz] = [m.x - k.p[0], m.z - k.p[2]];
    const out = side * PITCH.length - m.x;
    let shot;
    if (m.x * side < -PITCH.length * 0.45) {
      // Deep in its own end, straight away from its goal will do.
      shot = [side * (PITCH.length + 6) + m.x, m.z];
    } else {
      // The way it's already going at the ball, if that's between the posts; the nearer post if not.
      const straight = dx * side > 0.5 ? m.z + dz / dx * out : 0;
      const inside = GOAL.width - POST;
      shot = [out, clamp(straight, -inside, inside) - m.z];
    }
    const d = distance(shot[0], shot[1]) || 1;
    const [x, z] = [shot[0] / d, shot[1] / d];
    // Turned by a small angle, near enough, so long shots miss and close ones go in.
    const [ex, ez] = [x - z * this.error, z + x * this.error];
    const e = distance(ex, ez);
    return {play: true, x: m.x, y: m.y, z: m.z, shot: [ex / e, ez / e], at: m.t};
  }

  /** Backs up whoever's on the ball: close behind for what comes loose, or as the last one back, between it and the goal. */
  cover(s, side, last) {
    const b = s.ball;
    const goal = -side * PITCH.length;
    const alone = s.size < 3;
    if (last) {
      const [dx, dz] = [b.x - goal, b.z];
      const d = distance(dx, dz) || 1;
      const out = clamp(d * (alone ? 0.55 : 0.45), 8, 55);
      return {play: false, x: goal + dx / d * out, y: 0, z: dz / d * out - Math.sign(b.z) * 4, at: 1.2, guard: true};
    }
    const x = side * Math.max(b.x * side - (b.x * side < -10 ? 30 : 22), -PITCH.length + 6);
    return {play: false, x, y: 0, z: b.z - Math.sign(b.z || 1) * 10, at: 1.2};
  }

  /** Sends a kart that's low on boost by way of a pad near where it's going. */
  fetchBoost(s, k, side) {
    if (k.boost > 40) return;
    const {plan} = this;
    const straight = distance(plan.x - k.p[0], plan.z - k.p[2]);
    let best = null;
    let least = plan.guard ? 10 : 22;
    PADS.forEach(([x, z, big], n) => {
      if (s.pads[n] > 0 || x * side > s.ball.x * side + 5) return;
      const way = distance(x - k.p[0], z - k.p[2]) + distance(plan.x - x, plan.z - z) - straight - (big ? 12 : 0);
      if (way < least) {
        least = way;
        best = [x, z];
      }
    });
    if (best) Object.assign(plan, {x: best[0], z: best[1], pad: true, guard: false});
  }

  /** Drives toward what it's decided on. */
  drive(s, k, input) {
    this.leap = -1;
    const {plan, level} = this;
    const r = rightOf(k);
    let [x, z] = [plan.x, plan.z];
    let hurry = 1;
    const toBall = distance(plan.x - k.p[0], plan.z - k.p[2]);
    if (plan.play) {
      const [sx, sz] = plan.shot;
      // Round to the point on the shot's line as far from the kart as from the ball: driving at that
      // traces a curve that comes out behind the ball, pointing the right way.
      const [dx, dz] = [plan.x - sx * CONTACT - k.p[0], plan.z - sz * CONTACT - k.p[2]];
      const run = dx * sx + dz * sz;
      const d = distance(dx, dz);
      const speed = Math.max(5, dot(k.v, k.f));
      let back = run > 0.25 ? Math.min(22, d * d / (2 * run)) : 22;
      if (back < 0.8 * turnRadius(speed)) back = 0;
      const lined = d < 3 || (d < 14 && run > d * 0.95 && k.f[0] * sx + k.f[2] * sz > 0.9);
      if (!lined) {
        back *= level.line;
        x -= sx * (CONTACT + back);
        z -= sz * (CONTACT + back);
      }
      x = clamp(x, -PITCH.length + 2, PITCH.length - 2);
      z = clamp(z, -PITCH.width + 2, PITCH.width - 2);
    }
    const to = [x - k.p[0], KARTS_EYE - k.p[1], z - k.p[2]];
    const ahead = dot(to, k.f);
    const across = dot(to, r);
    const far = Math.sqrt(ahead * ahead + across * across) || 1;
    const speed = dot(k.v, k.f);
    input.steer = ahead > 0 ? clamp(-across / far * 3.4, -1, 1) : across > 0 ? -1 : 1;

    if (plan.play) {
      // A ball that's still coming down is worth waiting for; one on the ground is there to be hit.
      const need = plan.at > 0.05 ? toBall / plan.at : SPEED.most;
      hurry = plan.y > 3 ? clamp((need - speed) / 3 + 0.4, -0.4, 1) : 1;
    } else if (!plan.pad) {
      hurry = clamp(far / 9 - speed / 26, -1, 1);
      if (far < 3) {
        // There: turn to face the ball and wait.
        const b = [s.ball.x - k.p[0], 0, s.ball.z - k.p[2]];
        const d = distance(b[0], b[2]) || 1;
        const facing = dot(b, k.f) / d;
        input.steer = facing > 0.95 ? 0 : clamp(-dot(b, r) / d * 3, -1, 1);
        hurry = facing > 0.95 || speed > 3 ? 0 : 0.3;
      }
    }
    if (this.dither > 0 && s.live) hurry = Math.min(hurry, 0);
    // A sharp turn at speed takes a drift.
    if (ahead < far * 0.35 && speed > 9) input.drift = true;
    // A place inside the turning circle would only be circled forever: brake to turn tighter,
    // and if it's too close even for that, back round to face it.
    const share = Math.abs(across) / far;
    if (far > 2 && far < 2 * turnRadius(Math.max(5, speed)) * share && hurry > 0) {
      if (far < 2 * turnRadius(5) * share + 0.5) this.swing = SWING;
      else if (speed > 6) hurry = -1;
    }
    this.swing -= STEP;
    if (ahead > far * 0.9) this.swing = 0;
    if (this.swing > 0) Object.assign(input, {steer: speed > 1 ? input.steer : -input.steer, drift: false});
    if (this.swing > 0) hurry = -1;
    input.throttle = hurry;
    const straight = ahead > far * 0.93;
    input.boost = straight && hurry > 0.9 && speed < SPEED.most - 1 &&
        (plan.play ? !s.live || toBall > level.boost : far > Math.max(30, level.boost) && k.boost > 40);

    if (this.swing <= 0) this.free(k, input, speed);
    if (plan.play && this.backing <= 0) this.jumpIn(s, k, input, straight);
  }

  /** Backs a kart up when it's been trying to go and hasn't been. */
  free(k, input, speed) {
    if (this.backing > 0) {
      this.backing -= STEP;
      Object.assign(input, {throttle: -1, steer: -input.steer, boost: false, drift: false});
      return;
    }
    this.stuck = Math.abs(input.throttle) > 0.3 && Math.abs(speed) < 1.5 ? this.stuck + STEP : 0;
    if (this.stuck > STUCK.after) Object.assign(this, {stuck: 0, backing: STUCK.back});
  }

  /** Jumps at a ball that's off the ground, or into a flip at one that's right ahead. */
  jumpIn(s, k, input, straight) {
    const b = s.ball;
    const {level, plan} = this;
    if (k.u[1] < 0.9 || !straight) return;
    const to = [b.x - k.p[0], b.y - k.p[1], b.z - k.p[2]];
    const far = distance(to[0], to[2]);
    const closing = far > 0.1 ? ((k.v[0] - b.vx) * to[0] + (k.v[2] - b.vz) * to[2]) / far : 0;
    const meet = closing > 1 ? (far - 3) / closing : Infinity;
    const y = b.y + b.vy * meet - GRAVITY / 2 * meet * meet;
    if (level.flies && plan.y > 5.5 && plan.at > 0.7 && plan.at < 2 && k.boost > 40 && this.canFly(k, plan)) {
      input.jump = true;
      this.leap = 0;
      this.flying = true;
    } else if (y > 3 && y < level.high && meet < 0.5 && meet > 0.1) {
      input.jump = true;
      this.leap = 0;
      this.flying = false;
    } else if (this.flips && y < 3 && meet < 0.28 && meet > 0.05 && closing > 6) {
      input.jump = true;
      this.leap = 0;
      this.flying = false;
    }
  }

  /** @return {!Array<number>} The push a kart needs from now on to be at its plan's ball in time, in m/s². */
  needs(k, plan) {
    const t = Math.max(0.15, plan.at);
    return [0, 1, 2].map((n) => {
      const gap = [plan.x - plan.shot[0] * 2.2, plan.y - 0.7, plan.z - plan.shot[1] * 2.2][n] - k.p[n];
      return 2 * (gap - k.v[n] * t) / (t * t) + (n === 1 ? GRAVITY : 0);
    });
  }

  /** Whether a kart on the ground could fly to its plan's ball in time on the boost it has. */
  canFly(k, plan) {
    const push = this.needs({p: k.p, v: [k.v[0], 7, k.v[2]]}, plan);
    return dot(push, push) < 160 && k.boost > plan.at * BOOST.use * 0.8;
  }

  /** In the air: flies at the ball, flips into it, or levels out to land. */
  fly(s, k, input) {
    const b = s.ball;
    const {plan} = this;
    if (this.leap >= 0) {
      this.leap += STEP;
      input.jump = this.leap < 0.18;
      const to = [b.x - k.p[0], b.y - k.p[1], b.z - k.p[2]];
      const d = Math.sqrt(dot(to, to)) || 1;
      if (this.flying && plan.play && plan.at > -0.1) {
        const push = this.needs(k, plan);
        const need = Math.sqrt(dot(push, push));
        const way = need > 2 ? unit(push) : to.map((v) => v / d);
        Object.assign(input, pointNose(k, way));
        input.boost = need > 4 && dot(k.f, way) > 0.8;
        return;
      }
      if (this.flips && this.leap > 0.22 && k.spare && d < 5.2) {
        // Into the ball, whichever way it is from the nose.
        const flat = distance(k.f[0], k.f[2]) || 1;
        const [fx, fz] = [k.f[0] / flat, k.f[2] / flat];
        const n = distance(to[0], to[2]) || 1;
        input.jump = true;
        input.pitch = -(to[0] * fx + to[2] * fz) / n;
        input.steer = (to[0] * fz - to[2] * fx) / n;
        return;
      }
      if (this.leap > 1.2) this.leap = -1;
    }
    Object.assign(input, levelOut(k));
  }
}

/** How high off the ground a kart aims when it drives, so one on a wall heads down it. */
const KARTS_EYE = 0.55;
