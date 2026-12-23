/**
 * @fileoverview Help for drivers still finding their feet: a nudge back
 * toward the middle at the track's edge, letting go of a trick in time to
 * land it, and spotting when a racer is stuck,
 * lost or turned around and needs putting back on course. Free of three.js,
 * so it runs under Node for tests.
 */

/** How far from the middle, as a fraction of the track's half width, the nudge starts and reaches full strength. */
const EDGE = {start: 0.35, full: 0.9};
/** The strongest nudge, as a share of full steering: less than the player's own, who can always overrule it. */
const NUDGE = 0.7;
/** How much of the nudge is left when the player is steering the other way on purpose, and how hard that is. */
const YIELD = {to: 0.35, steer: 0.25};
/** Meters past the track's edge beyond which a driver is off on their own, and left to it. */
const LET_GO = 3;
/** How far ahead the nudge aims, in seconds of travel and at least, in meters. */
const LOOK = {seconds: 0.55, least: 8};

/**
 * Steers a kart near the track's edge back toward its middle. It fades out
 * once the kart is pointing back in, so it never weaves.
 * @param {!Object} track The route, with its half widths.
 * @param {number} index The route sample the kart is at.
 * @param {{x: number, z: number, heading: number, speed: number}} kart
 * @param {number=} steer The player's own steering, -1 (right) to 1 (left).
 * @return {number} Steering to add to the player's, -1 (right) to 1 (left).
 */
export function edgeNudge(track, index, kart, steer = 0) {
  const half = track.half[index];
  const off = (kart.z - track.z[index]) * track.tx[index] - (kart.x - track.x[index]) * track.tz[index];
  const ahead = index + Math.round(Math.max(LOOK.least, kart.speed * LOOK.seconds) / track.step);
  const target = track.open ? Math.min(track.count - 1, ahead) : ahead % track.count;
  if (Math.abs(off) > half + LET_GO) return 0;
  const want = Math.atan2(track.z[target] - kart.z, track.x[target] - kart.x);
  const turn = Math.atan2(Math.sin(want - kart.heading), Math.cos(want - kart.heading));
  // Pointed well away from the track, the player means it, or is turning round.
  if (Math.abs(turn) > 1.4) return 0;
  const near = Math.max(0, Math.min(1, (Math.abs(off) / half - EDGE.start) / (EDGE.full - EDGE.start)));
  // A corner coming up counts too: missing it is how the edge is reached.
  const missing = Math.min(1, Math.abs(turn) / 0.5);
  const nudge = Math.max(-1, Math.min(1, -turn * 3)) * NUDGE * Math.max(near, missing);
  return Math.abs(steer) > YIELD.steer && steer * nudge < 0 ? nudge * YIELD.to : nudge;
}

/** Seconds between looks ahead along a jump. */
const GLANCE = 0.05;

/**
 * Whether a kart in the air comes down soon, looking ahead along its flight
 * so the far side of a gap is seen coming.
 * @param {{x: number, y: number, z: number, vx: number, vy: number, vz: number}} kart
 * @param {number} gravity
 * @param {number} seconds
 * @param {function(number, number): number} heightAt The ground's height at a point.
 * @return {boolean}
 */
export function landsWithin(kart, gravity, seconds, heightAt) {
  for (let t = GLANCE; t <= seconds + 1e-6; t += GLANCE) {
    const y = kart.y + kart.vy * t - gravity * t * t / 2;
    if (y <= heightAt(kart.x + kart.vx * t, kart.z + kart.vz * t)) return true;
  }
  return false;
}

/** Seconds of each kind of trouble before a racer is put back on course. */
export const PATIENCE = {stuck: 1.6, lost: 2.5, turned: 4};
/**
 * A kart trying to move that stays within this many meters is stuck: its
 * speed can't tell, since one wedged in a corner still spins its wheels or
 * rattles in place. Farther than LOST from the route, it's lost.
 */
const STUCK_WITHIN = 2.5;
const LOST = 24;

/** Watches one racer for trouble it can't easily get out of alone. */
export class Rescue {
  constructor() {
    this.reset();
  }

  /** Forgets any trouble so far. */
  reset() {
    this.time = {stuck: 0, lost: 0, turned: 0};
    /** @type {?{x: number, z: number}} Where the racer was when it last got anywhere. */
    this.anchor = null;
  }

  /**
   * @param {number} dt
   * @param {{x: number, z: number, speed: number, trying: boolean, offCourse: number, along: number}} racer
   *     Where it is, its speed, whether it's on the gas or the brake, its distance from the route, and how
   *     far it faces along it, -1 to 1.
   * @return {?string} The trouble it needs rescuing from: stuck, lost or turned.
   */
  update(dt, {x, z, speed, trying, offCourse, along}) {
    if (!this.anchor || Math.hypot(x - this.anchor.x, z - this.anchor.z) > STUCK_WITHIN) {
      this.anchor = {x, z};
      this.time.stuck = 0;
    }
    const now = {
      stuck: trying,
      lost: offCourse > LOST,
      turned: along < -0.3 && speed > 3,
    };
    for (const kind of Object.keys(now)) {
      this.time[kind] = now[kind] ? this.time[kind] + dt : 0;
      if (this.time[kind] < PATIENCE[kind]) continue;
      this.reset();
      return kind;
    }
    return null;
  }
}
