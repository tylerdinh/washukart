/**
 * @fileoverview A kart: arcade driving physics and its low-poly model.
 */

import * as THREE from 'three';
import {glowTexture} from './textures.js';
import {Surface} from './world.js';

const MAX_SPEED = 25;
const BOOST_SPEED = 34;
const ACCEL = 16;
const BRAKE = 28;
const REVERSE_MAX = 8;
const COAST_DRAG = 5;
const TURN_RATE = 2.3;
const GRIP = 9;
const DRIFT_GRIP = 2.2;
const RADIUS = 1.1;
/** Drift time, in seconds, to reach each boost tier. */
const DRIFT_TIERS = [0.8, 1.7];
const DRIFT_BOOSTS = [0.55, 1.1];
const SPARK_COLORS = ['#ffd84a', '#ff5b3a'];

/** Top speed on each surface, as a fraction of the road's. */
const SURFACE_SPEED = {
  [Surface.ROAD]: 1, [Surface.GRASS]: 0.78, [Surface.ROUGH]: 0.6,
  [Surface.SAND]: 0.55, [Surface.WATER]: 0.45, [Surface.STEPS]: 0.85,
};
const GRAVITY = 22;

/**
 * What a driver wants this frame, from the keyboard, touch or the AI.
 * @typedef {{throttle: number, steer: number, drift: boolean}}
 */
export let Controls;

/**
 * The look of a racer.
 * @typedef {{name: string, kart: string, fur: string, muzzle: string, ears: string}}
 */
export let Character;

/** The racers. The first is the player's. */
export const CHARACTERS = [
  {name: 'Bear', kart: '#c8102e', fur: '#7a4a2a', muzzle: '#d9b48a', ears: 'round'},
  {name: 'Squirrel', kart: '#1f8a5c', fur: '#8c8580', muzzle: '#e8e0d6', ears: 'tuft'},
  {name: 'Duck', kart: '#f2b705', fur: '#f4f1e8', muzzle: '#f08a24', ears: 'none'},
  {name: 'Fox', kart: '#2f6fd6', fur: '#d4682a', muzzle: '#f5ede0', ears: 'point'},
  {name: 'Raccoon', kart: '#8a4fd1', fur: '#77787d', muzzle: '#2c2c30', ears: 'round'},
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
    /** Ground height under the kart last step, or NaN before the first. */
    this.lastGround = NaN;
    this.pitch = 0;
    this.roll = 0;
    /** Heading in radians; forward is (cos, sin) in the x-z plane. */
    this.heading = 0;
    this.vx = 0;
    this.vz = 0;
    this.steer = 0;
    this.drifting = 0;
    this.driftTime = 0;
    this.boostTime = 0;
    this.spinTime = 0;
    this.bump = 0;
    /** Extra top-speed multiplier, for CPU skill. */
    this.power = 1;
    this.surface = Surface.ROAD;
    this.mesh = buildKartMesh(character);
    this.sparks = this.mesh.getObjectByName('sparks');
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

  /**
   * Places the kart at rest.
   * @param {number} x
   * @param {number} z
   * @param {number} heading
   */
  reset(x, z, heading) {
    Object.assign(this, {x, z, heading, vx: 0, vz: 0, y: -100, vy: 0, drifting: 0, driftTime: 0,
      boostTime: 0, spinTime: 0, steer: 0, grounded: false, lastGround: NaN});
  }

  /** Starts a boost lasting at least the given time. */
  boost(seconds) {
    this.boostTime = Math.max(this.boostTime, seconds);
  }

  /** Spins the kart out, as when hit by an item. */
  spinOut() {
    if (this.spinTime > 0) return;
    this.spinTime = 1.1;
    this.drifting = 0;
    this.boostTime = 0;
  }

  /**
   * Advances the physics.
   * @param {number} dt Seconds.
   * @param {!Controls} input
   * @param {!Object} world The World from world.js.
   * @return {number} Impact speed if the kart hit something, else 0.
   */
  update(dt, input, world) {
    this.surface = world.surfaceAt(this.x, this.z);
    const spinning = this.spinTime > 0;
    const throttle = spinning ? 0 : input.throttle;
    const steerIn = spinning ? 0 : input.steer;
    this.steer += (steerIn - this.steer) * Math.min(1, dt * 10);

    let f = this.forwardSpeed;
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    let lateral = -this.vx * sin + this.vz * cos;

    const grounded = this.grounded;
    const top = (this.boosting ? BOOST_SPEED : MAX_SPEED * SURFACE_SPEED[this.surface]) * this.power;
    if (this.boosting) f = Math.min(Math.max(f, 0) + ACCEL * 2.2 * dt, top);
    else if (throttle > 0) f = f < top ? Math.min(f + ACCEL * throttle * dt, top) : Math.max(top, f - COAST_DRAG * 2 * dt);
    else if (throttle < 0) f = f > 0 ? f - BRAKE * dt : Math.max(f - ACCEL * 0.6 * dt, -REVERSE_MAX);
    else f -= Math.sign(f) * Math.min(Math.abs(f), COAST_DRAG * dt);
    if (spinning) f *= Math.exp(-2.5 * dt);
    // Hills pull the kart along their slope.
    if (grounded) f -= 9.8 * 0.7 * world.terrain.slope(this.x, this.z, cos, sin) * dt;

    // Drifting: a hop starts it, the steer direction locks in, and holding it
    // charges a boost that fires on release.
    if (input.drift && !spinning && grounded && !this.drifting && Math.abs(steerIn) > 0.3 && f > 10) {
      this.drifting = Math.sign(steerIn);
      this.driftTime = 0;
      this.vy += 3.2;
      this.grounded = false;
    }
    if (this.drifting && (!input.drift || f < 7 || spinning)) {
      const tier = DRIFT_TIERS.filter((t) => this.driftTime >= t).length;
      if (tier && !spinning) this.boost(DRIFT_BOOSTS[tier - 1]);
      this.drifting = 0;
    }

    let yawRate;
    if (this.drifting) {
      this.driftTime += dt * (1 + 0.5 * Math.abs(this.steer));
      yawRate = this.drifting * (1.45 + 0.9 * this.steer * this.drifting) * (f > 0 ? 1 : 0);
    } else {
      const speedFactor = Math.min(1, Math.abs(f) / 5) * (1 - 0.3 * Math.min(1, Math.abs(f) / MAX_SPEED));
      yawRate = this.steer * TURN_RATE * speedFactor * Math.sign(f || 1);
    }
    if (spinning) {
      this.spinTime -= dt;
      yawRate = 0;
    }
    // Steering counts as turning left for positive input; heading grows
    // clockwise seen from above because +z is south.
    this.heading -= yawRate * dt;

    lateral *= Math.exp(-(this.drifting ? DRIFT_GRIP : GRIP) * dt);
    if (this.drifting) lateral += this.drifting * f * 0.35 * dt * 4;
    const nc = Math.cos(this.heading);
    const ns = Math.sin(this.heading);
    this.vx = nc * f - ns * lateral;
    this.vz = ns * f + nc * lateral;

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.boostTime = Math.max(0, this.boostTime - dt);

    let impact = 0;
    const hit = world.collide(this, RADIUS);
    if (hit) {
      const into = this.vx * hit.nx + this.vz * hit.nz;
      if (into < 0) {
        this.vx -= 1.35 * into * hit.nx;
        this.vz -= 1.35 * into * hit.nz;
        this.vx *= 0.8;
        this.vz *= 0.8;
        impact = -into;
        if (impact > 6) this.drifting = 0;
      }
    }
    this.settle(dt, world);
    if (this.surface === Surface.STEPS && this.grounded) this.bump += Math.abs(f) * 0.004 * Math.random();
    this.bump = Math.max(0, this.bump - dt * 3) + impact * 0.04;
    return impact;
  }

  /**
   * Moves the kart up and down with the ground. A grounded kart carries the
   * ground's vertical speed, so cresting a rise fast enough lifts it into
   * the air until gravity brings it back.
   */
  settle(dt, world) {
    const ground = world.heightAt(this.x, this.z);
    const followSpeed = Number.isNaN(this.lastGround) ? 0 : (ground - this.lastGround) / dt;
    this.lastGround = ground;
    this.vy -= GRAVITY * dt;
    this.y += this.vy * dt;
    // Small dips are followed rather than flown over.
    const stick = this.grounded && this.y - ground < 0.06;
    if (this.y <= ground || stick) {
      if (!this.grounded && this.vy < -8) this.bump += Math.min(1, -this.vy * 0.04);
      this.y = ground;
      this.vy = followSpeed;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    const k = Math.min(1, dt * 10);
    this.pitch += (Math.atan(world.terrain.slope(this.x, this.z, cos, sin)) - this.pitch) * k;
    this.roll += (Math.atan(world.terrain.slope(this.x, this.z, -sin, cos)) - this.roll) * k;
  }

  /**
   * Pushes two karts apart if they overlap.
   * @param {!Kart} other
   * @return {boolean} Whether they touched.
   */
  collideWith(other) {
    const dx = other.x - this.x;
    const dz = other.z - this.z;
    const d = Math.hypot(dx, dz);
    if (d >= RADIUS * 2 || d === 0) return false;
    const nx = dx / d;
    const nz = dz / d;
    const push = (RADIUS * 2 - d) / 2;
    this.x -= nx * push;
    this.z -= nz * push;
    other.x += nx * push;
    other.z += nz * push;
    const rel = (other.vx - this.vx) * nx + (other.vz - this.vz) * nz;
    if (rel < 0) {
      this.vx += rel * nx * 0.6;
      this.vz += rel * nz * 0.6;
      other.vx -= rel * nx * 0.6;
      other.vz -= rel * nz * 0.6;
    }
    return true;
  }

  /**
   * Moves the model to match the physics.
   * @param {number} time Seconds since start, for wobble.
   */
  sync(time) {
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.order = 'YZX';
    this.mesh.rotation.z = this.pitch;
    this.mesh.rotation.x = -this.roll;
    this.shadow.position.y = Math.min(0, (this.lastGround || this.y) - this.y) + 0.04;
    this.shadow.material.opacity = 0.55 / (1 + Math.max(0, this.y - (this.lastGround || this.y)) * 0.6);
    let yaw = -this.heading;
    if (this.spinTime > 0) yaw += (1.1 - this.spinTime) * Math.PI * 3.6;
    if (this.drifting) yaw += this.drifting * 0.32;
    this.mesh.rotation.y = yaw;
    this.body.rotation.x = -this.steer * 0.08 * Math.min(1, this.speed / 10);
    this.body.position.y = Math.sin(time * 40) * 0.015 * Math.min(1, this.speed / 5) + this.bump * 0.2;
    const spin = this.forwardSpeed / 0.33;
    for (const w of this.wheels) w.rotation.y -= spin * 0.016;
    for (const p of this.steerPivots) p.rotation.y = this.steer * 0.35;

    const tier = this.drifting ? DRIFT_TIERS.filter((t) => this.driftTime >= t).length : 0;
    this.sparks.visible = tier > 0;
    if (tier) {
      const outside = this.drifting;
      this.sparks.children.forEach((s, i) => {
        s.material.color.set(SPARK_COLORS[tier - 1]);
        s.scale.setScalar((0.35 + Math.random() * 0.45) * (i % 3 === 0 ? 1.2 : 0.8));
        s.position.y = 0.15 + Math.random() * 0.3;
        // Sparks fly from the outside wheels of the drift.
        s.visible = Math.sign(s.position.z) === outside || Math.random() < 0.3;
      });
    }
    this.flames.visible = this.boosting;
    if (this.boosting) {
      for (const f of this.flames.children) {
        f.scale.set(0.9 + Math.random() * 0.6, 0.5 + Math.random() * 0.3, 1);
      }
    }
  }
}

/** @type {?THREE.Texture} */
let glow = null;

/**
 * Builds a kart with its driver, facing +x.
 * @param {!Character} c
 * @return {!THREE.Group}
 */
function buildKartMesh(c) {
  glow ||= glowTexture();
  const paint = new THREE.MeshPhongMaterial({color: c.kart, shininess: 90, specular: '#666'});
  const chrome = new THREE.MeshPhongMaterial({color: '#c9ced6', shininess: 120, specular: '#fff'});
  const rubber = new THREE.MeshLambertMaterial({color: '#232326'});
  const black = new THREE.MeshPhongMaterial({color: '#18181b', shininess: 40});
  const fur = new THREE.MeshLambertMaterial({color: c.fur});
  const muzzle = new THREE.MeshLambertMaterial({color: c.muzzle});
  const jersey = new THREE.MeshLambertMaterial({color: new THREE.Color(c.kart).multiplyScalar(0.75)});
  const eyeWhite = new THREE.MeshPhongMaterial({color: '#ffffff', shininess: 60});
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'body';
  group.add(body);

  const add = (parent, geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // The tub: a side profile extruded across the kart, with rounded edges.
  const profile = new THREE.Shape();
  [[-1.05, 0.18], [1.0, 0.18], [1.3, 0.32], [1.18, 0.48], [0.5, 0.6], [0.22, 0.52], [-0.5, 0.46],
    [-0.72, 0.82], [-1.0, 0.8], [-1.12, 0.42]].forEach(([x, y], i) => (i ? profile.lineTo(x, y) : profile.moveTo(x, y)));
  const tub = new THREE.ExtrudeGeometry(profile, {depth: 1.0, bevelEnabled: true, bevelThickness: 0.1,
    bevelSize: 0.08, bevelSegments: 3, curveSegments: 4});
  tub.translate(0, 0, -0.5);
  add(body, tub, paint, 0, 0, 0);
  for (const z of [0.7, -0.7]) {
    add(body, new THREE.CapsuleGeometry(0.17, 1.0, 4, 10), paint, 0.05, 0.32, z).rotation.z = Math.PI / 2;
  }
  add(body, new THREE.CapsuleGeometry(0.09, 1.3, 4, 8), black, 1.42, 0.24, 0).rotation.x = Math.PI / 2;
  add(body, new THREE.BoxGeometry(0.4, 0.3, 0.7), black, -1.05, 0.42, 0);
  for (const z of [0.42, -0.42]) {
    add(body, new THREE.CylinderGeometry(0.05, 0.065, 0.4, 10), chrome, -1.3, 0.36, z).rotation.z = Math.PI / 2;
  }
  // Rear wing on two struts.
  add(body, new THREE.BoxGeometry(0.42, 0.06, 1.5), paint, -1.22, 1.08, 0).rotation.z = 0.12;
  for (const z of [0.35, -0.35]) add(body, new THREE.BoxGeometry(0.06, 0.32, 0.06), black, -1.15, 0.9, z);
  for (const z of [0.75, -0.75]) add(body, new THREE.BoxGeometry(0.46, 0.3, 0.05), paint, -1.22, 1.1, z);
  add(body, new THREE.CylinderGeometry(0.035, 0.035, 0.45, 6), black, 0.42, 0.75, 0).rotation.z = 0.9;
  add(body, new THREE.TorusGeometry(0.17, 0.035, 6, 16), black, 0.52, 0.92, 0).rotation.y = Math.PI / 2 - 0.4;

  // The driver.
  add(body, new THREE.CapsuleGeometry(0.27, 0.3, 4, 12), jersey, -0.42, 0.92, 0);
  for (const z of [0.25, -0.25]) {
    const arm = add(body, new THREE.CapsuleGeometry(0.08, 0.5, 4, 8), jersey, 0.05, 0.98, z * 0.85);
    arm.rotation.z = Math.PI / 2 - 0.35;
    add(body, new THREE.SphereGeometry(0.09, 10, 8), fur, 0.42, 0.93, z * 0.6);
  }
  const head = new THREE.Group();
  head.position.set(-0.4, 1.5, 0);
  body.add(head);
  add(head, new THREE.SphereGeometry(0.42, 22, 16), fur, 0, 0, 0);
  const duck = c.name === 'Duck';
  if (duck) {
    add(head, new THREE.SphereGeometry(0.2, 16, 10), muzzle, 0.42, -0.08, 0).scale.set(1.4, 0.38, 1.1);
  } else {
    const snout = add(head, new THREE.SphereGeometry(0.19, 16, 12), muzzle, 0.33, -0.1, 0);
    snout.scale.set(c.name === 'Fox' ? 1.6 : 1.1, 0.8, 1);
    add(head, new THREE.SphereGeometry(0.065, 10, 8), black, c.name === 'Fox' ? 0.62 : 0.52, -0.03, 0);
  }
  for (const z of [0.15, -0.15]) {
    add(head, new THREE.SphereGeometry(0.085, 12, 10), eyeWhite, 0.32, 0.12, z);
    add(head, new THREE.SphereGeometry(0.045, 8, 6), black, 0.39, 0.13, z);
  }
  if (c.ears === 'round') {
    for (const z of [0.27, -0.27]) {
      add(head, new THREE.SphereGeometry(0.15, 14, 10), fur, -0.05, 0.36, z);
      add(head, new THREE.SphereGeometry(0.08, 10, 8), muzzle, 0.03, 0.37, z);
    }
  } else if (c.ears === 'point' || c.ears === 'tuft') {
    for (const z of [0.2, -0.2]) {
      add(head, new THREE.ConeGeometry(0.13, 0.38, 10), fur, -0.05, 0.45, z).rotation.x = -Math.sign(z) * 0.3;
    }
  }
  if (c.name === 'Raccoon') {
    add(head, new THREE.TorusGeometry(0.3, 0.07, 6, 18, Math.PI), black, 0.18, 0.12, 0).rotation.set(0, Math.PI / 2, 0);
  }
  if (c.name === 'Squirrel' || c.name === 'Raccoon') {
    const tail = new THREE.Group();
    tail.position.set(-1.0, 1.0, 0);
    body.add(tail);
    for (let i = 0; i < 5; i++) {
      const ringed = c.name === 'Raccoon' && i % 2;
      add(tail, new THREE.SphereGeometry(0.28 - i * 0.02, 12, 10), ringed ? black : fur,
          -0.15 - Math.sin(i * 0.5) * 0.25, i * 0.25, 0);
    }
  }
  if (c.name === 'Fox') {
    add(body, new THREE.ConeGeometry(0.22, 0.9, 12), fur, -1.25, 0.95, 0).rotation.z = 1.2;
  }

  for (const [x, z, front] of [[0.78, 0.72, true], [0.78, -0.72, true], [-0.72, 0.78, false], [-0.72, -0.78, false]]) {
    const r = front ? 0.3 : 0.36;
    const w = front ? 0.28 : 0.38;
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    pivot.name = front ? 'steer' : '';
    group.add(pivot);
    const wheel = new THREE.Group();
    wheel.rotation.x = Math.PI / 2;
    wheel.name = 'wheel';
    pivot.add(wheel);
    add(wheel, new THREE.CylinderGeometry(r, r, w, 18), rubber, 0, 0, 0);
    add(wheel, new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 12), chrome, 0, 0, 0);
    add(wheel, new THREE.BoxGeometry(r * 0.9, w + 0.03, 0.06), black, 0, 0, 0);
  }

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({map: glow, color: '#000', transparent: true, opacity: 0.55, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2}));
  shadow.position.y = 0.03;
  shadow.name = 'shadow';
  group.add(shadow);

  const sparks = new THREE.Group();
  sparks.name = 'sparks';
  for (const z of [0.75, -0.75]) {
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map: glow, blending: THREE.AdditiveBlending, depthWrite: false}));
      s.position.set(-1.0 - i * 0.25, 0.2, z);
      sparks.add(s);
    }
  }
  group.add(sparks);

  const flames = new THREE.Group();
  flames.name = 'flames';
  for (const z of [0.22, -0.22]) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({map: glow, color: '#ff9a3c', blending: THREE.AdditiveBlending,
      depthWrite: false}));
    f.position.set(-1.6, 0.36, z * 1.9);
    flames.add(f);
  }
  group.add(flames);
  return group;
}
