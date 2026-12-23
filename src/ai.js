/**
 * @fileoverview CPU drivers: they steer for a point a little way along the
 * race route, keep to their own line across it, ease off for sharp turns,
 * use items when they help, throw a trick off most jumps, and get put
 * back on course if they're stuck.
 */

import {AIR_GRAVITY} from './kart.js';
import {covered} from './race.js';

/** How the AI's top speed bends toward the player's distance, per meter of gap. */
const CATCH_UP = 1 / 160;

/** How fast a driver rolls away from a one-way course's finish, in m/s, and how many samples short of its end it has stopped. */
const WIND_DOWN = {speed: 26, stop: 34};

export class Driver {
  /**
   * @param {!Object} racer The racer this drives: {kart, progress, item}.
   * @param {!Object} track The race route, from buildTrack.
   * @param {number} skill Top speed relative to the player's, around 1.
   * @param {number} lane Preferred offset from the route's middle, meters.
   */
  constructor(racer, track, skill, lane) {
    this.racer = racer;
    this.track = track;
    this.skill = skill;
    this.lane = lane;
    /** The most it slows down for a player behind, and speeds up after one ahead, as fractions of its speed. */
    this.wait = 0.1;
    this.hurry = 0.12;
    this.stuckTime = 0;
    this.itemTimer = 2 + Math.random() * 4;
    this.wobble = Math.random() * 10;
    /** What to do on the jump under way, and how far into it; null on the ground. */
    this.plan = null;
    /** @type {?{target: !Object, time: number}} A racer this one wants payback on, and for how many more seconds. */
    this.grudge = null;
  }

  /**
   * Chooses this step's controls.
   * @param {number} dt
   * @param {!Object} player The player's racer.
   * @param {!Array<!Object>} racers Everyone, for item decisions.
   * @param {number} distance How far the kart is from the route.
   * @return {{controls: {throttle: number, steer: number, drift: boolean}, useItem: boolean, respawn: boolean}}
   */
  think(dt, player, racers, distance) {
    const {kart, progress} = this.racer;
    const t = this.track;
    this.wobble += dt * 0.4;

    const gap = covered(player.progress, t) - covered(progress, t);
    kart.power = this.skill * (1 + Math.max(-this.wait, Math.min(this.hurry, gap * CATCH_UP)));

    const ahead = Math.round((6 + kart.speed * 0.5) / t.step);
    const i = t.open ? Math.min(t.count - 1, progress.index + ahead) : (progress.index + ahead) % t.count;
    // Each driver drifts slowly around its own lane, so the pack spreads out,
    // closing to the middle where the route passes close to a wall.
    const room = t.clearance ? Math.min(1, Math.max(0, (t.clearance[i] - 2.6) / 2)) : 1;
    let offset = this.lane * (0.6 + 0.4 * Math.sin(this.wobble)) * room;
    // Holding a grudge, it lines up on its target when close, to ram it.
    if (this.grudge && (this.grudge.time -= dt) <= 0) this.grudge = null;
    const foe = this.grudge?.target.kart;
    if (foe && Math.hypot(foe.x - kart.x, foe.z - kart.z) < 30) {
      offset = -(foe.x - t.x[i]) * t.tz[i] + (foe.z - t.z[i]) * t.tx[i];
    }
    const tx = t.x[i] + t.tz[i] * -offset;
    const tz = t.z[i] + t.tx[i] * offset;
    const want = Math.atan2(tz - kart.z, tx - kart.x);
    let diff = want - kart.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));

    // Steering left lowers the heading (see Kart.update), hence the minus.
    const steer = Math.max(-1, Math.min(1, -diff * 2.4));
    let throttle = 1;
    if (Math.abs(diff) > 0.55 && kart.speed > 14) throttle = 0;
    if (Math.abs(diff) > 1.0 && kart.speed > 8) throttle = -0.6;

    // Past a one-way course's finish it winds down, slower and slower, to a stop by the road's end.
    const over = t.open && progress.index > t.finish;
    if (over) {
      const last = t.count - WIND_DOWN.stop;
      const left = Math.max(0, Math.min(1, (last - progress.index) / (last - t.finish)));
      const pace = left > 0 ? 4 + (WIND_DOWN.speed - 4) * left : 0;
      throttle = kart.speed > pace + 6 ? -0.5 : kart.speed > pace ? 0 : pace && 0.4;
    }

    this.stuckTime = !over && kart.speed < 1.5 ? this.stuckTime + dt : 0;
    const respawn = this.stuckTime > 1.6 || distance > 28;
    if (respawn) this.stuckTime = 0;

    // A full hype meter goes off straight away.
    const controls = {throttle, steer, drift: false, hype: kart.charged, freestyle: true};
    this.trick(dt, controls);
    return {controls, useItem: this.wantsItem(dt, racers, diff), respawn};
  }

  /**
   * Off a jump big enough, usually does a trick: a spin, a flip or a grab,
   * let go in time to land it.
   * @param {number} dt
   * @param {{throttle: number, steer: number, drift: boolean}} controls Changed in place.
   */
  trick(dt, controls) {
    const kart = this.racer.kart;
    if (!kart.launched || kart.grounded) {
      this.plan = null;
      return;
    }
    if (!this.plan) {
      // Roughly how long the kart will be up, from how fast it left the ground.
      const airtime = 2 * kart.vy / AIR_GRAVITY;
      const pick = Math.floor(Math.random() * 4);
      // Hype mode's tricks lock the rider in longer.
      this.plan = airtime < (kart.hyped ? 1.2 : 0.9) || Math.random() < 0.2 ? {t: 0, skip: true} :
        {t: 0, steer: pick === 0 ? (Math.random() < 0.5 ? -1 : 1) : 0, down: pick === 1, grab: pick >= 2,
          spin: pick === 3 ? (Math.random() < 0.5 ? -1 : 1) : 0};
    }
    const p = this.plan;
    p.t += dt;
    // In the air the stick turns the kart through tricks, so hold it still.
    controls.steer = 0;
    if (p.skip || p.t < 0.05) return;
    const holding = p.t < 0.45;
    controls.drift = p.grab && holding;
    controls.throttle = p.down && holding ? -1 : controls.throttle;
    controls.steer = holding ? p.steer || p.spin : 0;
  }

  /** Decides whether to use the item it holds now. */
  wantsItem(dt, racers, diff) {
    const {item, kart} = this.racer;
    if (!item) return false;
    this.itemTimer -= dt;
    if (['boba', 'bobas', 'shuttle'].includes(item)) return Math.abs(diff) < 0.15 && this.itemTimer < 0;
    if (item === 'couch' || item === 'roar') return this.itemTimer < 0;
    const fx = Math.cos(kart.heading);
    const fz = Math.sin(kart.heading);
    for (const other of racers) {
      if (other === this.racer) continue;
      const dx = other.kart.x - kart.x;
      const dz = other.kart.z - kart.z;
      const d = Math.hypot(dx, dz);
      const along = (dx * fx + dz * fz) / (d || 1);
      if (item === 'tenders' && d < 35 && along > 0.95) return true;
      if (item === 'bunny' && d < 60 && along > 0.5) return true;
      if (item === 'paint' && d < 14 && along < -0.6) return true;
    }
    return this.itemTimer < -8;
  }
}
