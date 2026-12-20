/**
 * @fileoverview The bear driving each kart: a jointed rig, the poses it
 * strikes for tricks and gestures, and easing between them.
 */

import * as THREE from 'three';

/**
 * Joint angles and the hips' place on the kart. The hips are the rig's
 * root; pitch, roll and yaw turn the whole bear about them. Each limb has
 * a swing (0 hangs straight down, PI/2 points forward, PI points up) and an
 * out (how far it spreads away from the body). Left is the kart's -z side.
 * @typedef {{
 *   x: number, y: number, pitch: number, roll: number, yaw: number,
 *   bend: number, lean: number, look: number, nod: number, tilt: number,
 *   la: number, lao: number, ra: number, rao: number,
 *   ll: number, llo: number, rl: number, rlo: number,
 * }}
 */
export let Pose;

/** @type {!Pose} Seated, both paws on the wheel. */
const SEAT = {x: -0.42, y: 0.5, pitch: 0, roll: 0, yaw: 0, bend: 0, lean: 0, look: 0, nod: 0, tilt: 0,
  la: 1.22, lao: -0.18, ra: 1.22, rao: -0.18, ll: 1.42, llo: 0.05, rl: 1.42, rlo: 0.05};

const pose = (changes) => ({...SEAT, ...changes});

/** @type {!Object<string, !Pose>} */
export const POSES = {
  seat: SEAT,
  /** Hunched low over the wheel, for boosts. */
  tuck: pose({bend: -0.38, nod: 0.32, la: 1.38, ra: 1.38}),
  /** Curled up tight, for flips. */
  ball: pose({y: 0.6, bend: -0.7, nod: 0.15, la: 1.5, lao: 0.1, ra: 1.5, rao: 0.1, ll: 2.3, rl: 2.3}),
  /** Upside down on the cockpit rim, legs split. */
  handstand: pose({x: -0.3, y: 1.9, roll: Math.PI, nod: -0.35, la: Math.PI, lao: 0.5, ra: Math.PI, rao: 0.5,
    ll: 0, llo: 0.38, rl: 0, rlo: 0.38}),
  /** Stretched out flat behind the wheel, legs over the rear wing. */
  superman: pose({x: -0.8, y: 1.2, pitch: -Math.PI / 2, nod: 0.9, la: Math.PI - 0.1, lao: 0.1, ra: Math.PI - 0.1,
    rao: 0.1, ll: 0, llo: 0.15, rl: 0, rlo: 0.15}),
  /** One leg kicked out over the side. */
  canCan: pose({y: 0.75, lean: 0.15, look: -0.2, ll: 1.3, llo: 1.4}),
  /** One leg swung back over the rear, looking back past it. */
  nacNac: pose({x: -0.35, y: 0.85, lean: -0.2, look: 0.4, rl: -1.1, rlo: 0.9}),
  /** Lying back, paws behind the head, feet up on the nose. */
  lazyBoy: pose({y: 0.6, bend: 1.1, nod: -0.3, la: 3.1, lao: 1.0, ra: 3.1, rao: 1.0, ll: 1.9, rl: 1.9}),
  /** Both feet thrown up over the nose between the arms. */
  heelClicker: pose({x: -0.3, y: 0.9, bend: -0.1, la: 1.3, ra: 1.3, ll: 2.0, llo: 0, rl: 2.0, rlo: 0}),
  /** Standing on the nose, roaring at the sky. */
  totem: pose({x: 0.75, y: 1.2, bend: 0.12, nod: 0.55, la: 3.0, lao: 0.5, ra: 3.0, rao: 0.5,
    ll: 0, llo: 0.1, rl: 0, rlo: 0.1}),
  /** Leapt clear above the kart, knees up, while it flips over beneath. */
  kickflip: pose({x: -0.3, y: 1.9, nod: 0.1, la: 2.2, lao: 1.0, ra: 2.2, rao: 1.0, ll: 2.2, llo: 0.2, rl: 2.2, rlo: 0.2}),
  /** Crouched on the seat, arms out, riding a rail. */
  balance: pose({x: -0.45, y: 1.0, bend: -0.25, la: 0.3, lao: 1.35, ra: 0.3, rao: 1.35, ll: 0.3, llo: 0.15,
    rl: 0.3, rlo: 0.15}),
  /** Flying out behind the kart, hanging on to the rear wing. */
  kite: pose({x: -2.39, y: 1.26, pitch: -Math.PI / 2, nod: 0.9, la: Math.PI, lao: 0.12, ra: Math.PI, rao: 0.12,
    ll: 0, llo: 0.3, rl: 0, rlo: 0.3}),
  /** Standing on the seat, arms thrown up. */
  stand: pose({x: -0.45, y: 1.13, bend: 0.12, nod: 0.5, la: 3.0, lao: 0.6, ra: 3.0, rao: 0.6,
    ll: 0, llo: 0.1, rl: 0, rlo: 0.1}),
  /** Standing, arms straight out to the sides. */
  plane: pose({x: -0.45, y: 1.13, nod: 0.1, la: 0.1, lao: 1.45, ra: 0.1, rao: 1.45, ll: 0, llo: 0.12, rl: 0, rlo: 0.12}),
  /** One paw on the wheel, the other flung out and up. */
  reach: pose({lean: 0.25, look: -0.3, ra: 2.35, rao: 1.15}),
  /** A paw punched straight up. */
  pump: pose({nod: 0.25, ra: 2.95, rao: 0.15}),
  /** Following through on a throw over the shoulder. */
  release: pose({look: 0.2, bend: -0.15, ra: 1.7, rao: 0.1}),
};

/** The keys of a Pose, in a fixed order. */
const KEYS = Object.keys(SEAT);

/** A bear in its seat, able to move between poses. */
export class Rider {
  /**
   * @param {!Object} character The racer's colors: fur, muzzle and kart.
   */
  constructor(character) {
    this.pose = {...SEAT};
    const fur = new THREE.MeshLambertMaterial({color: character.fur});
    const muzzle = new THREE.MeshLambertMaterial({color: character.muzzle});
    const jersey = new THREE.MeshLambertMaterial({color: new THREE.Color(character.kart).multiplyScalar(0.75)});
    const black = new THREE.MeshPhongMaterial({color: '#18181b', shininess: 40});
    const eyeWhite = new THREE.MeshPhongMaterial({color: '#ffffff', shininess: 60});
    const add = (parent, geometry, material, x, y, z) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };

    this.root = new THREE.Group();
    this.torso = new THREE.Group();
    this.root.add(this.torso);
    add(this.torso, new THREE.CapsuleGeometry(0.27, 0.3, 4, 12), jersey, 0, 0.42, 0);

    this.head = new THREE.Group();
    this.head.position.set(0.02, 1.0, 0);
    this.torso.add(this.head);
    add(this.head, new THREE.SphereGeometry(0.42, 22, 16), fur, 0, 0, 0);
    add(this.head, new THREE.SphereGeometry(0.19, 16, 12), muzzle, 0.33, -0.1, 0).scale.set(1.1, 0.8, 1);
    add(this.head, new THREE.SphereGeometry(0.065, 10, 8), black, 0.52, -0.03, 0);
    for (const z of [0.15, -0.15]) {
      add(this.head, new THREE.SphereGeometry(0.085, 12, 10), eyeWhite, 0.32, 0.12, z);
      add(this.head, new THREE.SphereGeometry(0.045, 8, 6), black, 0.39, 0.13, z);
    }
    for (const z of [0.27, -0.27]) {
      add(this.head, new THREE.SphereGeometry(0.15, 14, 10), fur, -0.05, 0.36, z);
      add(this.head, new THREE.SphereGeometry(0.08, 10, 8), muzzle, 0.03, 0.37, z);
    }

    /** Swing first, then spread: a limb's spread keeps its sense however it swings. */
    const limb = (parent, x, y, z, radius, length, end, material) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      pivot.rotation.order = 'ZXY';
      parent.add(pivot);
      add(pivot, new THREE.CapsuleGeometry(radius, length, 4, 8), material, 0, -(length / 2 + radius), 0);
      add(pivot, new THREE.SphereGeometry(end, 10, 8), fur, 0, -(length + radius * 2 + end * 0.3), 0);
      return pivot;
    };
    this.arms = [-1, 1].map((s) => limb(this.torso, 0.16, 0.56, s * 0.21, 0.08, 0.5, 0.09, jersey));
    this.legs = [-1, 1].map((s) => limb(this.root, 0.05, 0, s * 0.14, 0.1, 0.38, 0.12, fur));
    this.apply();
  }

  /**
   * Eases toward a pose.
   * @param {!Pose} target
   * @param {number} dt
   * @param {number=} rate How quickly, per second.
   */
  update(target, dt, rate = 12) {
    const k = 1 - Math.exp(-rate * dt);
    for (const key of KEYS) this.pose[key] += (target[key] - this.pose[key]) * k;
    this.apply();
  }

  /** Sets the joints from this.pose. */
  apply() {
    const p = this.pose;
    this.root.position.set(p.x, p.y, 0);
    this.root.rotation.set(p.roll, p.yaw, p.pitch);
    this.torso.rotation.set(p.lean, 0, p.bend);
    this.head.rotation.set(p.tilt, p.look, p.nod);
    const limbs = [[this.arms[0], p.la, p.lao], [this.arms[1], p.ra, p.rao],
      [this.legs[0], p.ll, p.llo], [this.legs[1], p.rl, p.rlo]];
    limbs.forEach(([pivot, swing, out], i) => pivot.rotation.set((i % 2 ? -1 : 1) * out, 0, swing));
  }
}

/**
 * A pose's mirror image, left for right.
 * @param {!Pose} p
 * @return {!Pose}
 */
export function mirror(p) {
  return {...p, roll: -p.roll, yaw: -p.yaw, lean: -p.lean, look: -p.look, tilt: -p.tilt,
    la: p.ra, lao: p.rao, ra: p.la, rao: p.lao, ll: p.rl, llo: p.rlo, rl: p.ll, rlo: p.llo};
}

/**
 * A copy of a pose with changes, for overlays such as leaning into turns.
 * @param {!Pose} base
 * @param {!Object<string, number>} changes Amounts to add.
 * @return {!Pose}
 */
export function nudge(base, changes) {
  const out = {...base};
  for (const [key, value] of Object.entries(changes)) out[key] += value;
  return out;
}
