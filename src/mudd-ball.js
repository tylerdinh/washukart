/**
 * @fileoverview Mudd Ball, karts playing football on Mudd Field, as the
 * player sees it: the karts, the ball camera, the scoreboard, goals played
 * back, and sparks and sound for whatever a Match says happened.
 */

import * as THREE from 'three';
import {Kart} from './kart.js';
import {Blasts} from './mudd-blast.js';
import {Cpu, Forecast, LEVELS, landing, levelOut, pointNose} from './mudd-cpu.js';
import {BALL, BOOST, KART, Match, POINTS, SPEED, STEP, TIMES, WRECKED, dot, unit} from './mudd-match.js';
import {PADS, PITCH, nearest, noSurface} from './mudd-pitch.js';
import {Stadium, TEAMS, blob} from './mudd-stadium.js';

export {onPitch} from './mudd-stadium.js';

/** How long a match lasts, in seconds. */
const LENGTH = 120;
/** How big a kart is drawn: its body then fills the box it hits the ball with. */
const SCALE = 0.78;
/** The players, the first the one at the controls, then opponents and teammates turn about. */
const BEARS = [
  {name: 'You', short: 'You', fur: '#7a4a2a', muzzle: '#d9b48a'},
  {name: 'Cristiano Roarnaldo', short: 'Roarnaldo', fur: '#efebe2', muzzle: '#fbf8f1'},
  {name: 'Lionel Pawssi', short: 'Pawssi', fur: '#5a3a22', muzzle: '#b08458'},
  {name: 'Erling Groowland', short: 'Groowland', fur: '#c08a4e', muzzle: '#ecd2a6'},
  {name: 'Megan Rapawnoe', short: 'Rapawnoe', fur: '#2b2b2e', muzzle: '#c9a27a'},
  {name: 'Marcus Rashfurd', short: 'Rashfurd', fur: '#8d6a48', muzzle: '#e0c49c'},
];
/** The chase camera: how far behind the kart it sits, how high, and how quickly it swings round, per second. */
const CAMERA = {back: 9.2, high: 3.7, swing: 7, room: 0.8, overhead: 7};
/** A wrecked player's camera: seconds it stays on the blast, then takes to glide to where they'll come back. */
const AWAY = {hold: 0.7, glide: 1.7};
/** How the last goal is played back: seconds shown before it and after it, and moments kept a second. */
const REPLAY = {before: 3.4, after: 1.1, rate: 60};
/** How much faster the music plays in overtime. */
const OVERTIME_TEMPO = 1.12;
/** Seconds before a landing that a kart starts leveling out for it: upright already, and the more for being upside down and for each radian a second it's turning. */
const LEVEL_BEFORE = {upright: 0.35, over: 0.5, turning: 0.12};
/** Seconds into a player's first match that each hint comes up, and how long it stays. */
const HINT_AT = {honey: 6, jump: 14, flip: 22};
const HINT_FOR = 5;
/** Seconds the final score stands before the results. */
const FULL_TIME = 2.4;

const $ = (id) => document.getElementById(id);
const spot = noSurface();
const eye = new THREE.Vector3();
const [forward, upward, sideways] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const basis = new THREE.Matrix4();

/** Moves a place inside the pitch's walls, with room for the camera. */
function keepInside(at) {
  for (let i = 0; i < 3; i++) {
    const s = nearest(at.x, at.y, at.z, spot);
    const deep = CAMERA.room - s.depth;
    if (deep <= 0) break;
    at.x += s.x * deep;
    at.y += s.y * deep;
    at.z += s.z * deep;
  }
  return at;
}

/** Has a number that's just changed spring back to its size from a bigger one. */
function pop(el) {
  el.animate({scale: [1.35, 1]}, {duration: 300, easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-pop')});
}

/** @return {{x: number, y: number, z: number}} A place some share of the way from one to another. */
function mix(a, b, share) {
  return {x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share, z: a.z + (b.z - a.z) * share};
}

export class MuddBall {
  /**
   * @param {{scene: !THREE.Scene, world: !Object, camera: !THREE.PerspectiveCamera, particles: !Object,
   *     play: function(string, number=, number=), flash: function(string, number=),
   *     ticker: function(string, boolean=), learn: function(string), shake: function(number): number, cut: function(),
   *     playBurst: function(string), endBurst: function(), setMusicTempo: function(number)}} game
   *     The parts of the game it draws and sounds through.
   */
  constructor(game) {
    this.game = game;
    this.stadium = new Stadium(game.world);
    this.blasts = new Blasts();
    this.stadium.group.add(this.blasts.group);
    game.scene.add(this.stadium.group);
    /** @type {!Array<!Kart>} The karts as drawn, by seat. */
    this.karts = [];
    /** @type {!Map<string, !Kart>} Every kart made so far, by its bear and side, to use again. */
    this.garage = new Map();
    this.shadows = [];
    this.match = null;
    /** Whether the camera keeps the ball in view, rather than what's ahead of the kart. */
    this.ballCam = true;
    /** What shows the boost left: the gauge, or on touch the Boost button. */
    this.gauges = document.querySelectorAll('.honey, .ball-pads [data-touch=item]');
    /** Whether the results are due. */
    this.finished = false;
  }

  /** @return {!Object} The player's kart in the match. */
  get me() {
    return this.match.state.karts[0];
  }

  /**
   * Starts a match, the player on the red side.
   * @param {{size: number, difficulty: string}} options Players a side, and a key of LEVELS.
   */
  start({size, difficulty}) {
    this.size = size;
    document.body.classList.remove('replaying');
    $('goal-card').classList.remove('show');
    this.blasts.clear();
    const seed = Math.floor(Math.random() * 2 ** 31);
    this.match = new Match({size, seconds: LENGTH, seed});
    this.forecast = new Forecast([0]);
    this.cpus = this.match.state.karts.map((k, i) => (i ? new Cpu(i, LEVELS[difficulty], seed) : null));
    this.seat(size * 2);
    this.stadium.group.visible = true;
    /** @type {!Array<!Object>} The last few seconds, to play a goal back from. */
    this.film = [];
    Object.assign(this, {spare: 0, time: 0, finished: false, over: 0, gasHeld: false, wasJumping: false,
      yaw: Math.atan2(this.me.f[2], this.me.f[0]), playing: false, boosted: 0});
    this.view = {x: 0, y: 0, z: 0};
    /** What the camera was last told, to hold it there while the player's wrecked. */
    this.aimed = null;
    /** Where the camera set off from to where the player will come back, and what it was looking at. */
    this.left = null;
    this.cut();
  }

  /** Puts the match away. */
  end() {
    this.stadium.group.visible = false;
    this.blasts.clear();
    $('goal-card').classList.remove('show');
    for (const kart of this.karts) kart.mesh.visible = false;
    for (const shadow of this.shadows) shadow.visible = false;
    this.match = null;
  }

  /** Makes and paints karts for a number of players. */
  seat(count) {
    this.cast = Array.from({length: count}, (_, i) => {
      const team = i < count / 2 ? 0 : 1;
      const place = team ? i - count / 2 : i;
      return {...BEARS[place * 2 + team], team};
    });
    this.cast.forEach((bear, i) => {
      const key = `${bear.name}/${bear.team}`;
      if (!this.garage.has(key)) {
        const kart = new Kart({name: bear.name, short: bear.short, kart: TEAMS[bear.team].color, fur: bear.fur, muzzle: bear.muzzle});
        kart.mesh.scale.setScalar(SCALE);
        kart.shadow.visible = false;
        this.game.scene.add(kart.mesh);
        this.garage.set(key, kart);
      }
      if (!this.shadows[i]) {
        this.shadows[i] = blob(4.6, '#000', 0.55);
        this.stadium.group.add(this.shadows[i]);
      }
    });
    for (const kart of this.garage.values()) kart.mesh.visible = false;
    this.karts = this.cast.map((bear) => this.garage.get(`${bear.name}/${bear.team}`));
    this.shadows.forEach((shadow, i) => (shadow.visible = i < count));
  }

  /**
   * Plays a frame.
   * @param {number} dt Seconds.
   * @param {!Object} pressed What the player's pressing, from readPlay.
   * @param {boolean} assist Whether to help fly and flip.
   * @param {boolean} skip Whether the player wants past a replay.
   */
  frame(dt, pressed, assist, skip) {
    const {state} = this.match;
    if (skip && state.phase === 'replay') this.match.endReplay();
    this.time += dt;
    this.spare = Math.min(this.spare + dt, 0.1);
    while (this.spare >= STEP) {
      this.spare -= STEP;
      const inputs = this.cpus.map((cpu) => (cpu ? cpu.play(this.match, this.forecast) : this.steer(pressed, assist)));
      this.match.step(inputs);
      if (this.me.boosting) this.boosted += STEP;
      if (this.boosted > 0.5) {
        this.boosted = -Infinity;
        this.game.learn('honey');
      }
      if (state.tick % Math.round(1 / STEP / REPLAY.rate) === 0 && ['play', 'goal'].includes(state.phase)) this.record();
      for (const event of this.match.takeEvents()) this.react(event);
    }
    this.draw(dt);
    if (state.phase === 'over') {
      this.over += dt;
      this.finished = this.over > FULL_TIME;
    }
  }

  /** Turns what the player presses into an input for their kart. */
  steer({throttle, steer, stick, roll, jump, boost, drift}, assist) {
    const k = this.me;
    const input = {throttle, steer, pitch: -stick, roll: 0, jump, boost, drift};
    const again = jump && !this.wasJumping;
    this.wasJumping = jump;
    if (k.grounded) {
      // Gas held from before a jump is only gas: it doesn't tip the nose until it's let go and pressed again.
      this.gasHeld = stick > 0;
      return input;
    }
    if (stick <= 0) this.gasHeld = false;
    const b = this.match.state.ball;
    const to = [b.x - k.p[0], b.y - k.p[1], b.z - k.p[2]];
    const far = Math.sqrt(dot(to, to));
    if (again && k.spare) {
      const flat = Math.hypot(k.f[0], k.f[2]) || 1;
      const [fx, fz] = [k.f[0] / flat, k.f[2] / flat];
      const n = Math.hypot(to[0], to[2]) || 1;
      const ahead = (to[0] * fx + to[2] * fz) / n;
      // With help, a flip near the ball goes into it.
      if (assist && far < 8 && ahead > 0) Object.assign(input, {pitch: -ahead, steer: (to[0] * fz - to[2] * fx) / n});
      return input;
    }
    if (this.gasHeld) input.pitch = 0;
    if (roll) input.roll = roll;
    else if (drift) Object.assign(input, {roll: -steer, steer: 0});
    const boosting = boost && k.boost > 0;
    const land = landing(k);
    // Boosting, it's being flown, unless that's into a wall with the ball nowhere near; and tipped by the ball, it's setting up a flick.
    const flown = (boosting && (far < 6 || Math.abs(land.up[1]) > 0.6)) || (input.pitch && k.spare && far < 4.5);
    if (!roll && !drift && !flown && input.pitch <= 0 && this.aboutToLand(k, land)) {
      // The gas and the nose going down share a key, so holding it doesn't stop a kart landing on its wheels.
      const level = levelOut(k, land);
      return Object.assign(input, level, Math.abs(steer) > 0.3 ? {steer} : {});
    }
    if (roll || input.pitch || Math.abs(steer) > 0.3) return input;
    if (assist && boosting) Object.assign(input, pointNose(k, this.leadBall(k, to, far)));
    else if (assist) Object.assign(input, levelOut(k, land));
    return input;
  }

  /** @return {boolean} Whether a kart in the air has only just time left to bring its wheels round to where it'll land. */
  aboutToLand(k, {t, up}) {
    return t < LEVEL_BEFORE.upright + LEVEL_BEFORE.over * (1 - dot(k.u, up)) / 2 + LEVEL_BEFORE.turning * Math.sqrt(dot(k.w, k.w));
  }

  /** @return {!Array<number>} The way to point the nose to fly into the ball, a little over it to stay up. */
  leadBall(k, to, far) {
    const {ball} = this.match.state;
    const t = Math.min(1.2, far / 22);
    return unit([to[0] + (ball.vx - k.v[0] * 0.5) * t, to[1] + (ball.vy - k.v[1] * 0.4) * t + 1.5 + 4 * t,
      to[2] + (ball.vz - k.v[2] * 0.5) * t]);
  }

  /** Keeps a moment of play for a replay. */
  record() {
    const {karts, ball, pads} = this.match.state;
    this.film.push({
      ball: {...ball},
      pads: [...pads],
      karts: karts.map((k) => ({p: [...k.p], v: [...k.v], f: [...k.f], u: [...k.u], steer: k.steer, boosting: k.boosting,
        wrecked: k.wrecked, grounded: k.grounded, flip: k.flip, drifting: k.drifting, flat: k.flat})),
    });
    if (this.film.length > (REPLAY.before + TIMES.goal) * REPLAY.rate) this.film.shift();
  }

  /** Draws the match as it stands, or the goal being played back. */
  draw(dt) {
    const {state} = this.match;
    const replay = state.phase === 'replay';
    if (replay !== this.playing) {
      this.playing = replay;
      /** Who's wrecked in the film so far, so it blows them up as they go. */
      this.gone = null;
      this.blasts.clear();
      this.cut();
      document.body.classList.toggle('replaying', replay);
    }
    let {ball, karts, pads} = state;
    if (replay) {
      // From before the goal to just after it, the film running on past that.
      const done = 1 - state.timer / TIMES.replay;
      const goalAt = this.film.length - TIMES.goal * REPLAY.rate;
      const from = Math.max(0, goalAt - REPLAY.before * REPLAY.rate);
      const at = Math.min(this.film.length - 1, Math.round(from + done * (REPLAY.before + REPLAY.after) * REPLAY.rate));
      const shot = this.film[at];
      if (shot) ({ball, karts, pads} = shot);
      if (at >= goalAt && !this.inGoal) this.blowUp(this.film[Math.min(at, this.film.length - 1)].ball, state.goal.team);
      this.inGoal = at >= goalAt;
      karts.forEach((k, i) => {
        if (k.wrecked > 0 && this.gone && !this.gone[i]) this.blasts.wreck(k.p, k.v, TEAMS[this.cast[i].team]);
      });
      this.gone = karts.map((k) => k.wrecked > 0);
    } else {
      this.inGoal = state.phase === 'goal';
    }
    this.stadium.ball.visible = !this.inGoal;
    this.stadium.shadow.visible = !this.inGoal;
    const landing = replay || state.phase !== 'play' ? null : this.landing();
    this.stadium.update(ball, landing, pads, this.time, state.phase === 'over' ? 0 : dt);
    karts.forEach((k, i) => this.pose(k, i, dt));
    if (replay) this.watch(ball, dt);
    else this.follow(dt);
    this.blasts.update(state.phase === 'over' ? 0 : dt, eye.subVectors(this.game.camera.position, this.stadium.origin));
    this.scoreboard();
  }

  /** @return {?Object} Where the ball will next touch the turf, if it's on its way down to it. */
  landing() {
    return this.forecast.look(this.match.state).find((m) => m.y < BALL.radius + 0.35) || null;
  }

  /** Stands a kart's model where the match has it. */
  pose(k, i, dt) {
    const kart = this.karts[i];
    const {origin} = this.stadium;
    kart.mesh.visible = k.wrecked <= 0;
    this.shadows[i].visible = kart.mesh.visible;
    if (!kart.mesh.visible) return;
    // At full time everyone stops where they are.
    const live = this.match.state.phase !== 'over';
    const speed = live ? dot(k.v, k.f) : 0;
    // The model animates its wheels, flames and rider from these; where it stands is set after.
    Object.assign(kart, {steer: k.steer, heading: 0, vx: speed, vz: 0, boostTime: live && k.boosting ? 1 : 0,
      drifting: k.drifting ? Math.sign(k.steer) : 0, cheering: this.cheers(i)});
    kart.squash *= Math.exp(-dt * 9);
    kart.sync(this.time, dt);
    forward.fromArray(k.f);
    upward.fromArray(k.u);
    sideways.crossVectors(forward, upward);
    kart.mesh.quaternion.setFromRotationMatrix(basis.makeBasis(forward, upward, sideways));
    const [x, y, z] = [0, 1, 2].map((n) => k.p[n] - k.u[n] * KART.ride);
    kart.mesh.position.set(origin.x + x, origin.y + y, origin.z + z);
    const shadow = this.shadows[i];
    shadow.position.set(k.p[0], 0.045, k.p[2]);
    shadow.material.opacity = 0.6 / (1 + Math.max(0, k.p[1] - 0.6) * 0.3);
    if (live && (k.boosting || k.flat)) this.trail(k, i);
  }

  /** @return {boolean} Whether a player's side has just scored, or won. */
  cheers(i) {
    const {phase, goal, score} = this.match.state;
    const {team} = this.cast[i];
    return phase === 'goal' ? goal.team === team : phase === 'over' && score[team] > score[1 - team];
  }

  /** Leaves honey sparks behind a boost, and streaks behind a kart flat out. */
  trail(k, i) {
    const {origin} = this.stadium;
    const back = [0, 1, 2].map((n) => k.p[n] - k.f[n] * 1.7);
    const at = {x: origin.x + back[0], y: origin.y + back[1], z: origin.z + back[2]};
    if (k.boosting) {
      this.game.particles.spark({...at, vx: k.v[0] * 0.3 - k.f[0] * 5, vy: k.v[1] * 0.3 - k.f[1] * 5 + 0.6,
        vz: k.v[2] * 0.3 - k.f[2] * 5, gravity: 3, life: 0.4, size: 0.9, color: Math.random() < 0.5 ? '#ffb21a' : '#ff7a1a'});
    }
    if (k.flat && Math.random() < 0.6) {
      this.game.particles.spark({...at, vx: 0, vy: 0, vz: 0, life: 0.5, size: 0.7, color: TEAMS[this.cast[i].team].bright});
    }
  }

  /** Starts the camera afresh, with no swing from where it was. */
  cut() {
    this.snap = true;
    this.game.cut();
  }

  /** Follows the player's kart, on the far side of it from the ball, or behind it. */
  follow(dt) {
    let k = this.me;
    // After a goal, it's the blast in the net that's worth watching, whichever camera's on.
    const b = this.match.state.ball;
    const {camera} = this.game;
    const gone = k.wrecked > 0 ? WRECKED - k.wrecked : 0;
    if (k.wrecked > 0 && gone < AWAY.hold) {
      // Held where it was, still shaking from the blast.
      if (this.aimed) this.aim(...this.aimed, dt);
      this.left = null;
      return;
    }
    if (k.wrecked > 0) {
      // Then on to where they'll come back, to be there and settled when they do.
      const side = k.team ? -1 : 1;
      this.left ||= {from: camera.position.clone().sub(this.stadium.origin), at: {...this.view}};
      k = {...k, p: [k.spot[0] * side, KART.ride, k.spot[1] * side], v: [0, 0, 0], f: [side, 0, 0], grounded: true, boosting: false};
    }
    const [dx, dz] = [b.x - k.p[0], b.z - k.p[2]];
    const flat = Math.hypot(dx, dz);
    const watching = this.ballCam || this.inGoal;
    let want = this.yaw;
    // Under the ball the way to it spins round, so the camera holds the way it was facing.
    let hurry = 1;
    if (watching) {
      want = Math.atan2(dz, dx);
      hurry = Math.min(1, Math.max(0.04, (flat - 1.5) / CAMERA.overhead));
    } else {
      const speed = Math.hypot(k.v[0], k.v[2]);
      if (Math.hypot(k.f[0], k.f[2]) > 0.3) want = Math.atan2(k.f[2], k.f[0]);
      if (!k.grounded && speed > 4) want = Math.atan2(k.v[2], k.v[0]);
    }
    const turn = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += this.snap ? turn : turn * (1 - Math.exp(-dt * CAMERA.swing * hurry));
    const wide = camera.aspect < 1;
    const back = CAMERA.back * (wide ? 1.15 : 1) + Math.sqrt(dot(k.v, k.v)) * 0.03;
    // A ball overhead is looked up at from lower down.
    const rise = watching ? Math.max(0, Math.atan2(b.y - k.p[1] - 1, Math.max(4, flat))) : 0;
    const high = CAMERA.high * (wide ? 1.2 : 1) - Math.min(2.4, rise * 3.4);
    const x = k.p[0] - Math.cos(this.yaw) * back;
    const z = k.p[2] - Math.sin(this.yaw) * back;
    const y = k.p[1] + high;
    // Looking past the kart toward the ball, never so far up or down that the kart leaves the picture.
    const from = keepInside({x, y, z});
    // Squeezed up against the kart by a wall, it rises and looks down, to keep the kart in the picture.
    const squeeze = Math.max(0, 1 - Math.hypot(from.x - k.p[0], from.z - k.p[2]) / back);
    from.y += squeeze * 6;
    const reach = (watching ? Math.min(flat, 16) : 9) * (1 - squeeze);
    const pitch = watching ? Math.min(0.55, Math.max(-0.25, rise)) : 0;
    this.aimed = [from, {x: k.p[0] + Math.cos(this.yaw) * reach,
      y: k.p[1] + (1.3 + Math.tan(pitch) * (reach + back * 0.7)) * (1 - squeeze), z: k.p[2] + Math.sin(this.yaw) * reach},
    wide ? 88 : 64, k.boosting ? 7 : 0];
    if (gone) {
      const u = Math.min(1, (gone - AWAY.hold) / AWAY.glide);
      const eased = u * u * (3 - 2 * u);
      this.aimed.splice(0, 2, ...[this.left.from, this.left.at].map((old, i) => mix(old, this.aimed[i], eased)));
      this.snap = true;
    }
    this.aim(...this.aimed, dt);
  }

  /** Watches a goal played back, from up beside the pitch and round behind the ball. */
  watch(ball, dt) {
    const side = this.match.state.goal.team ? -1 : 1;
    const x = Math.min(PITCH.length - 6, Math.max(-PITCH.length + 6, ball.x - side * 15));
    this.aim({x, y: Math.max(6, ball.y + 4), z: ball.z * 0.6 + (ball.z > 0 ? -13 : 13)}, {x: ball.x, y: ball.y, z: ball.z},
        this.game.camera.aspect < 1 ? 80 : 56, 0, dt * 0.45);
  }

  /** Eases the camera to a place on the pitch, kept inside its walls, looking at another. */
  aim(from, at, fov, extra, dt) {
    const {camera} = this.game;
    const {origin} = this.stadium;
    keepInside(from);
    const ease = this.snap ? 1 : 1 - Math.exp(-dt * 13);
    for (const axis of ['x', 'y', 'z']) {
      camera.position[axis] += (origin[axis] + from[axis] - camera.position[axis]) * ease;
      this.view[axis] += (at[axis] - this.view[axis]) * (this.snap ? 1 : 1 - Math.exp(-dt * 11));
    }
    const jolt = this.game.shake(0) ** 2;
    camera.lookAt(origin.x + this.view.x + (Math.random() - 0.5) * jolt, origin.y + this.view.y + (Math.random() - 0.5) * jolt,
        origin.z + this.view.z + (Math.random() - 0.5) * jolt);
    camera.fov += (fov + extra - camera.fov) * (this.snap ? 1 : Math.min(1, dt * 6));
    camera.updateProjectionMatrix();
    this.snap = false;
  }

  /** Swaps between watching the ball and looking where the kart's headed. */
  swapCamera() {
    this.ballCam = !this.ballCam;
    this.game.play('tick');
  }

  /** Shows the score, the clock, the boost left, and which way the ball is when it's out of sight. */
  scoreboard() {
    const {score, clock, overtime, phase, ball} = this.match.state;
    const show = (id, text) => {
      if ($(id).textContent !== text) $(id).textContent = text;
    };
    show('score-red', String(score[0]));
    show('score-blue', String(score[1]));
    const t = overtime ? Math.floor(clock) : Math.ceil(clock);
    show('score-clock', `${overtime ? '+' : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    $('score').classList.toggle('late', !overtime && clock <= 10);
    const boost = Math.round(this.me.boost);
    show('honey-left', String(boost));
    const share = (boost / BOOST.tank).toFixed(2);
    if (this.shownBoost !== share) {
      // Boosting, the gauge keeps right up; filled at a pad, it sweeps round.
      const swept = share > this.shownBoost ? '300ms' : '0ms';
      this.shownBoost = share;
      for (const el of this.gauges) {
        el.style.transitionDuration = swept;
        el.style.setProperty('--honey', share);
      }
    }
    this.pointToBall(phase === 'play' && this.me.wrecked <= 0 ? ball : null);
  }

  /** Points an arrow at the screen's edge toward a ball that's out of view. */
  pointToBall(ball) {
    const {camera} = this.game;
    const {origin} = this.stadium;
    const el = $('ball-arrow');
    if (!ball) {
      el.hidden = true;
      return;
    }
    const at = forward.set(origin.x + ball.x, origin.y + ball.y, origin.z + ball.z).applyMatrix4(camera.matrixWorldInverse);
    const behind = at.z > 0;
    at.applyMatrix4(camera.projectionMatrix);
    const seen = !behind && Math.abs(at.x) < 0.97 && Math.abs(at.y) < 0.97;
    el.hidden = seen;
    if (seen) return;
    let [x, y] = behind ? [-at.x, -at.y] : [at.x, at.y];
    const k = 0.8 / Math.max(Math.abs(x), Math.abs(y), 1e-3);
    [x, y] = [x * k, y * k];
    el.style.transform = `translate(${(x * 50).toFixed(1)}vw, ${(-y * 50).toFixed(1)}vh) rotate(${Math.atan2(-y * innerHeight, x * innerWidth).toFixed(2)}rad)`;
  }

  /** Sounds, sparks and callouts for something that happened. */
  react(e) {
    const {play, flash, ticker, learn, shake} = this.game;
    const mine = e.kart === 0;
    const {state} = this.match;
    if (e.type === 'count') {
      flash(String(e.left), 0.8);
      play('countdown');
    } else if (e.type === 'kickoff') {
      this.film = [];
      $('goal-card').classList.remove('show');
      this.game.endBurst();
      this.cut();
      this.yaw = Math.atan2(this.me.f[2], this.me.f[0]);
      flash(state.overtime ? 'Overtime' : String(TIMES.kickoff), 0.8);
      play('countdown');
    } else if (e.type === 'go') {
      flash('Go!', 0.7, 0, 'green');
      learn('kickoff');
      play('go');
    } else if (e.type === 'land') {
      this.karts[e.kart].squash = Math.min(0.3, e.speed * 0.022);
    } else if (e.type === 'hit') {
      const hard = Math.min(1, e.speed / 45);
      play('bump', 1.25 - hard * 0.55, this.loudness(e, 0.6 + hard * 0.9));
      if (hard > 0.55) play('hit', 0.8, this.loudness(e, hard * 0.7));
      this.burst(e, Math.round(4 + hard * 16), 4 + hard * 9, ['#fff3cf', '#ffd27a', '#8a5a2c']);
      if (mine) {
        shake(0.12 + hard * 0.4);
      }
      if (mine && e.shot) ticker('Shot on goal');
    } else if (e.type === 'bounce') {
      if (e.speed > 6) play('land', 0.8, this.loudness(state.ball, Math.min(0.8, e.speed / 40)));
    } else if (e.type === 'save') {
      const own = this.cast[e.kart].team === 0;
      if (mine) flash('Save!', 1, 0, 'blue');
      else ticker(`${this.cast[e.kart].short} saved it`, !own);
      if (own) play('landed');
    } else if (e.type === 'goal') {
      this.scored(e);
    } else if (e.type === 'wreck') {
      play('smash', 1, this.loudness(e, 1));
      this.blasts.wreck([e.x, e.y, e.z], state.karts[e.kart].v, TEAMS[this.cast[e.kart].team]);
      this.burst(e, 30, 13, ['#ffffff', '#ff7a1a', '#3a3a40']);
      this.smoke(e, 7, 1.6);
      if (e.by === 0) {
        ticker(`Wrecked ${this.cast[e.kart].short}`);
        shake(0.45);
      }
      if (mine) {
        shake(0.9);
        ticker(`${this.cast[e.by].short} wrecked you`, true);
      }
    } else if (e.type === 'overtime') {
      this.game.setMusicTempo(OVERTIME_TEMPO);
    } else if (e.type === 'clock') {
      play('tick', 1, 2);
    } else if (e.type === 'over') {
      this.whistle(e.winner);
    } else if (mine) {
      this.reactToMine(e, play, learn, shake);
    }
  }

  /** What only matters when it's the player's own kart. */
  reactToMine(e, play, learn, shake) {
    if (e.type === 'jump') {
      play('hop');
      learn('jump');
    } else if (e.type === 'flip') {
      play('trick', 1.2, 0.7);
      learn('flip');
    } else if (e.type === 'land') {
      play('land', 1, Math.min(1, e.speed / 9));
      shake(Math.min(0.25, e.speed / 40));
    } else if (e.type === 'pad') {
      play(e.big ? 'pickup' : 'ding', 1, e.big ? 1 : 0.6);
      if (e.big) pop($('honey-left'));
      const [x, z] = PADS[e.pad];
      this.burst({x, y: 0.8, z}, e.big ? 18 : 6, 5, ['#ffb21a', '#ffe08a']);
    } else if (e.type === 'flat') {
      play('boost', 1.3, 0.6);
    } else if (e.type === 'bump') {
      play('bump');
      shake(0.25);
    }
  }

  /** Calls out a goal. */
  scored(e) {
    const {play, flash, shake} = this.game;
    const {touches} = this.match.state;
    flash('Goal!', 1.8, 0, 'gold');
    pop($(e.team ? 'score-blue' : 'score-red'));
    // With nobody on the side to credit, it's down to whoever put it in their own net.
    const own = e.kart < 0;
    const seat = own ? touches[0]?.kart : e.kart;
    if (seat != null) {
      const bear = this.cast[seat];
      const helper = own || e.assist < 0 ? '' : this.cast[e.assist].short;
      const kmh = String(Math.round(e.speed * 3.6));
      // One line for a screen reader, which can't see whose colors the card is in.
      $('goal-said').textContent = `${TEAMS[e.team].name} goal. ${bear.name}${own ? ', own goal' : `, ${kmh} km/h`}${helper && `, assist ${helper}`}`;
      // The card's for whoever scored, and nobody did if it went in off its own side.
      if (!own) {
        const facts = [helper && `Assist ${helper}`, `${kmh} km/h`].filter(Boolean);
        $('goal-card').dataset.edge = TEAMS[bear.team].name.toLowerCase();
        // Joined so that a line breaks between them, never inside one.
        $('goal-card').innerHTML = `<b>${bear.name}</b><span>${facts.map((fact) => fact.replaceAll(' ', '\u00a0')).join(' · ')}</span>`;
        $('goal-card').classList.add('show');
      }
    }
    // The music's for a goal worth celebrating.
    if (e.team === 0) this.game.playBurst('goal');
    else play('bail');
    shake(0.9);
    this.blowUp(e, e.team);
  }

  /** Sets off the explosion for a goal, as it's scored and again as it's played back. */
  blowUp(at, team) {
    const {bright, color} = TEAMS[team];
    this.game.play('goal', 1, this.playing ? 0.6 : 1.2);
    this.blasts.score(at, TEAMS[team]);
    this.burst(at, 70, 24, [color, bright, '#ffffff', '#ffd84a']);
    this.smoke(at, 16, 4.5);
  }

  /** Leaves smoke hanging where something went up. */
  smoke({x, y, z}, count, size) {
    const {origin} = this.stadium;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = size * (0.4 + Math.random());
      this.game.particles.puff({x: origin.x + x, y: origin.y + Math.max(0.5, y), z: origin.z + z, vx: Math.cos(a) * v, vy: size * (0.3 + Math.random()),
        vz: Math.sin(a) * v, drag: 1.6, gravity: -0.6, life: 0.8 + Math.random() * 0.7, size: size * 0.7, grow: size, fade: 0.4, color: i % 2 ? '#5a5048' : '#8b8178'});
    }
  }

  /** Ends the match. */
  whistle(winner) {
    const {play, flash} = this.game;
    play('go', 0.8);
    play(winner === 0 ? 'hype' : 'stall');
    flash(`${TEAMS[winner].name} wins!`, FULL_TIME, 0, TEAMS[winner].name.toLowerCase());
  }

  /** @return {number} How loud something is from where the player is. */
  loudness({x, y, z}, full) {
    const [px, py, pz] = this.me.p;
    return full / (1 + Math.hypot(x - px, y - py, z - pz) / 30);
  }

  /** Throws sparks out from a place on the pitch. */
  burst({x, y, z}, count, speed, colors) {
    const {origin} = this.stadium;
    for (let i = 0; i < count; i++) {
      const [a, up] = [Math.random() * Math.PI * 2, Math.random() * 2 - 0.6];
      const v = speed * (0.4 + Math.random() * 0.6);
      const flat = Math.sqrt(Math.max(0, 1 - Math.min(1, up * up)));
      this.game.particles.spark({x: origin.x + x, y: origin.y + y, z: origin.z + z, vx: Math.cos(a) * flat * v, vy: up * v,
        vz: Math.sin(a) * flat * v, gravity: 9, drag: 1.4, life: 0.5 + Math.random() * 0.6, size: 0.4 + speed * 0.03,
        color: colors[i % colors.length]});
    }
  }

  /** @return {?string} The hint the player needs most now, a key of the game's HINTS. */
  hintFor(learned) {
    const {phase} = this.match.state;
    const k = this.me;
    if (phase === 'kickoff') return learned('kickoff') ? null : 'kickoff';
    if (phase !== 'play' || k.wrecked > 0) return null;
    const name = Object.keys(HINT_AT).find((n) => this.time > HINT_AT[n] && this.time < HINT_AT[n] + HINT_FOR);
    return name && !learned(name) && (name !== 'honey' || k.boost > 0) ? name : null;
  }

  /** @return {!Array<!Object>} Everyone's name, side and doings, best first. */
  table() {
    const rows = this.match.state.karts.map(({stats, team}, i) => ({...stats, team, you: i === 0, name: this.cast[i].name, short: this.cast[i].short,
      points: Object.entries(POINTS).reduce((sum, [key, worth]) => sum + stats[key] * worth, 0)}));
    return rows.sort((a, b) => b.points - a.points || b.touches - a.touches);
  }

  /** @return {number} How fast the player's going, as a share of a race kart's top speed, for the engine's note. */
  get revs() {
    return Math.abs(dot(this.me.v, this.me.f)) / SPEED.most;
  }
}
