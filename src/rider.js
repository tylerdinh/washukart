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

/*
 * Every pose keeps the bear clear of the kart's bodywork and its limbs at
 * their own lengths: the tricks are absurd, but a strong enough bear could
 * do every one. The kart's parts, in the seat's frame: the tub about 0.5
 * up, the seat back 0.8, the steering wheel's rim 1.09 up at 0.52 forward,
 * the rear wing 1.1 up at 1.6 back, its fins' pointed tips at 2.0 back.
 */

/** @type {!Object<string, !Pose>} */
export const POSES = {
  seat: SEAT,
  /** Hunched low over the wheel, for boosts. */
  tuck: pose({bend: -0.38, nod: 0.32, la: 1.38, ra: 1.38}),
  /** Knees bent low, soaking up a landing. */
  absorb: pose({y: 0.45, bend: -0.35, nod: 0.3, la: 1.2, ra: 1.2, ll: 1.6, rl: 1.6}),
  /** Curled up tight, hugging the knees, for flips. */
  ball: pose({y: 0.85, bend: -0.6, nod: 0.15, la: 1.05, lao: 0.15, ra: 1.05, rao: 0.15, ll: 2.3, rl: 2.3}),
  /** Upside down on the steering wheel, both paws on its rim, legs split. */
  handstand: pose({x: 0.36, y: 2.34, roll: Math.PI, nod: -0.35, la: Math.PI, lao: -0.1, ra: Math.PI, rao: -0.1,
    ll: 0, llo: 0.38, rl: 0, rlo: 0.38}),
  /** Stretched out flat above the kart, paws on the wheel, legs out over the rear wing. */
  superman: pose({x: -0.5, y: 1.45, pitch: -Math.PI / 2, nod: 0.9, la: 2.37, lao: 0.1, ra: 2.37, rao: 0.1,
    ll: 0, llo: 0.15, rl: 0, rlo: 0.15}),
  /** One leg kicked out over the side. */
  canCan: pose({y: 0.8, lean: 0.15, look: -0.2, ll: 1.3, llo: 1.4}),
  /** One leg swung back high over the rear wheel, looking back past it. */
  nacNac: pose({x: -0.35, y: 1.3, lean: -0.2, look: 0.4, rl: -1.1, rlo: 1.25}),
  /** Lying back over the seat back, paws behind the head, feet up toward the nose. */
  lazyBoy: pose({y: 0.85, bend: 0.7, nod: -0.2, la: 3.1, lao: 1.0, ra: 3.1, rao: 1.0, ll: 1.9, rl: 1.9}),
  /** Both feet thrown up over the nose between the arms. */
  heelClicker: pose({x: -0.3, y: 0.9, bend: -0.1, la: 1.3, ra: 1.3, ll: 2.0, llo: 0, rl: 2.0, rlo: 0}),
  /**
   * Ursa Major: a one-paw handstand on the steering wheel, pirouetting, the
   * other paw flung out and the legs split wide.
   */
  master: pose({x: 0.36, y: 2.34, roll: Math.PI, nod: -0.4, la: Math.PI, lao: -0.15, ra: 0.5, rao: 1.45,
    ll: 0, llo: 0.55, rl: 0, rlo: 0.55}),
  /** Bearsplosion: sprung out of the seat into a star jump, arms and legs flung wide, head back. */
  bigBang: pose({x: -0.35, y: 2.55, bend: 0.2, nod: 0.6, la: 2.6, lao: 1.5, ra: 2.6, rao: 1.5,
    ll: 0.3, llo: 1.5, rl: 0.3, rlo: 1.5}),
  /**
   * Unbearable, hanging off the kart's tail by a paw on each of the rear
   * wing's pointed fins, flung straight out behind as the kart whirls round.
   */
  whip: pose({x: -2.81, y: 1.83, pitch: -Math.PI / 2, nod: 1.1, la: 2.19, lao: 0.9, ra: 2.19, rao: 0.9,
    ll: 0, llo: 0.1, rl: 0, rlo: 0.1}),
  /** Pandamonium: leapt high over the kart, tucked tight to backflip while it kickflips beneath. */
  kickflip: pose({x: -0.3, y: 2.85, bend: -0.45, nod: 0.3, la: 1.9, lao: 0.5, ra: 1.9, rao: 0.5, ll: 2.4, llo: 0.1,
    rl: 2.4, rlo: 0.1}),
  /**
   * Polar Star: up on one foot on the seat in a figure skater's scratch
   * spin, arms wrapped tight across the chest, the free foot tucked at the knee.
   */
  star: pose({x: -0.45, y: 1.18, nod: 0.3, la: 1.3, lao: -0.5, ra: 1.3, rao: -0.5, ll: 0, llo: 0.05,
    rl: 1.3, rlo: -0.35}),
  /** Bearnado: dived out flat above the tumbling kart, arms ahead, legs together, to barrel-roll. */
  tornado: pose({x: 0.1, y: 3.3, pitch: -Math.PI / 2, nod: 1.0, la: Math.PI, lao: 0.15, ra: Math.PI, rao: 0.15,
    ll: 0, llo: 0.08, rl: 0, rlo: 0.08}),
  /** Crouched on the seat, arms out, riding a rail. */
  balance: pose({x: -0.45, y: 1.0, bend: -0.25, la: 0.3, lao: 1.35, ra: 0.3, rao: 1.35, ll: 0.3, llo: 0.15,
    rl: 0.3, rlo: 0.15}),
  /**
   * Bearly Hanging: paws gripping the rear wing's back edge, the body flung
   * up and back above the kart like a flag in the wind.
   */
  kite: pose({x: -2.38, y: 2.27, pitch: -2.09, nod: 1.2, la: 2.32, lao: 0.12, ra: 2.32, rao: 0.12,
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

/** Unbearable starts tucked in the seat; its own motion takes it from there. */
POSES.supernova = POSES.ball;

/**
 * Each grab pushed further, for a tweak: the rider eases from the grab's
 * pose toward this the longer it's held.
 * @type {!Object<string, !Pose>}
 */
export const TWEAKS = {
  handstand: {...POSES.handstand, llo: 0.85, rlo: 0.85, nod: -0.6},
  superman: {...POSES.superman, y: 1.6, pitch: -Math.PI / 2 - 0.2, nod: 1.15, la: 2.2, ra: 2.2, llo: 0.5, rlo: 0.5},
  canCan: {...POSES.canCan, y: 0.85, lean: 0.3, ll: 2.3, llo: 1.7, ra: 2.8, rao: 0.6},
  nacNac: {...POSES.nacNac, y: 1.4, lean: -0.35, look: 0.9, rl: -1.7, rlo: 1.5},
  lazyBoy: {...POSES.lazyBoy, y: 0.95, bend: 0.8, ll: 2.4, llo: -0.15, rl: 2.4, rlo: -0.15},
  heelClicker: {...POSES.heelClicker, y: 1.15, bend: 0.1, ll: 2.5, rl: 2.5, la: 0.5, lao: 1.3, ra: 0.5, rao: 1.3},
  // The legs straddle flat into rotor blades.
  master: {...POSES.master, ra: 1.2, rao: 1.55, llo: 1.5, rlo: 1.5, nod: -0.7},
  // One paw lets go, waving.
  kite: {...POSES.kite, llo: 0.55, rlo: 0.55, ra: 2.9, rao: 0.9},
  bigBang: {...POSES.bigBang, nod: 0.8, lao: 1.65, rao: 1.65, llo: 1.65, rlo: 1.65},
};

/**
 * Each grab's own motion while held, growing as it's tweaked: legs
 * scissoring, fluttering, kicking, heels clicking, and the hype-mode
 * tricks' spins and flips.
 * @type {!Object<string, function(number, number, number): !Object<string, number>>}
 *     Changes to add to the pose, from the time in seconds, how far
 *     tweaked, 0 to 1, and how long the grab has been held.
 */
export const FLAIR = {
  handstand: (t, f) => ({llo: Math.sin(t * 8) * 0.25 * f, rlo: -Math.sin(t * 8) * 0.25 * f}),
  superman: (t, f) => ({ll: Math.sin(t * 15) * 0.3 * f, rl: -Math.sin(t * 15) * 0.3 * f}),
  canCan: (t, f) => ({ll: Math.sin(t * 11) * 0.4 * f, ra: Math.sin(t * 9) * 0.3 * f}),
  nacNac: (t, f) => ({rl: Math.sin(t * 7) * 0.3 * f, look: Math.sin(t * 7) * 0.15 * f}),
  lazyBoy: (t, f) => ({ll: Math.sin(t * 6) * 0.2 * f, rl: Math.sin(t * 6 + 1) * 0.2 * f, nod: Math.sin(t * 3) * 0.1}),
  heelClicker: (t, f) => ({llo: Math.abs(Math.sin(t * 12)) * 0.3 * f, rlo: Math.abs(Math.sin(t * 12)) * 0.3 * f}),
  // Pirouetting on the one paw, faster as it's tweaked, legs scissoring.
  master: (t, f, held) => ({yaw: held * MASTER_SPIN * (1 + f), ll: Math.sin(t * 10) * 0.3 * f,
    rl: -Math.sin(t * 10) * 0.3 * f}),
  // Streaming out behind like a flag in the wind.
  kite: (t, f) => ({y: Math.sin(t * 9) * 0.08, roll: Math.sin(t * 7) * 0.25, ll: Math.sin(t * 13) * 0.35,
    rl: -Math.sin(t * 13) * 0.35}),
  // Balled up for a beat, bursting into the star, then cartwheeling like a pinwheel.
  bigBang: (t, f, held) => {
    const burst = Math.min(1, Math.max(0, (held - BANG_WINDUP) / 0.08));
    return {...toward(POSES.bigBang, POSES.ball, 1 - burst), roll: Math.max(0, held - BANG_WINDUP - 0.15) * PINWHEEL};
  },
  // Unbearable: a backflip out of the seat, a catch on the tail as the kart whirls, legs flapping in the wind.
  supernova: (t, f, held) => {
    const p = unbearable(held);
    if (held >= CATCH) {
      p.ll += Math.sin(t * 14) * 0.3;
      p.rl -= Math.sin(t * 14) * 0.3;
    }
    return toward(POSES.supernova, p, 1);
  },
  // Arms out wide, then pulled in tight, spinning up against the kart as a skater does.
  star: (t, f, held) => {
    const wide = 1 - Math.min(1, held / SKATE_TUCK);
    return {yaw: -skated(held), la: 0.2 * wide, ra: 0.2 * wide, lao: 1.9 * wide, rao: 1.9 * wide};
  },
  // Barrel-rolling along its own length above the tumbling kart.
  tornado: (t, f, held) => ({roll: held * CORKSCREW, ll: Math.sin(t * 16) * 0.2, rl: -Math.sin(t * 16) * 0.2}),
  // Backflipping, tucked tight, while the kart kickflips beneath.
  kickflip: (t, f, held) => ({pitch: held * BACKFLIP}),
};

/**
 * How the kart tilts to show off each grab when fully tweaked: [pitch,
 * roll] in radians, nose up and left side up positive.
 * @type {!Object<string, !Array<number>>}
 */
export const TILTS = {
  handstand: [-0.1, 0], superman: [-0.25, 0], canCan: [0, 0.35], nacNac: [0.1, -0.35], lazyBoy: [0.3, 0],
  heelClicker: [0.35, 0], master: [-0.1, 0], kite: [0.25, 0], bigBang: [0, 0.3],
};

/** How fast the rider pirouettes in Ursa Major, in radians a second. */
const MASTER_SPIN = 9;
/** Seconds the Bearsplosion stays balled up before it bursts. */
const BANG_WINDUP = 0.12;
/** How fast the Bearsplosion's star cartwheels, in radians a second. */
const PINWHEEL = 9;
/**
 * How fast the Polar Star's scratch spin turns against the kart, in radians
 * a second, arms out and pulled in, and how long pulling them in takes.
 */
const SKATE_WIDE = 8;
const SKATE_TIGHT = 26;
const SKATE_TUCK = 0.35;

/**
 * @param {number} held Seconds into the Polar Star.
 * @return {number} How far round it has spun, speeding up as the arms come in.
 */
function skated(held) {
  const t = Math.min(held, SKATE_TUCK);
  const tucking = SKATE_WIDE * t + (SKATE_TIGHT - SKATE_WIDE) / (2 * SKATE_TUCK) * t * t;
  return tucking + SKATE_TIGHT * Math.max(0, held - SKATE_TUCK);
}
/** How fast the Bearnado barrel-rolls, in radians a second. */
const CORKSCREW = 13;
/** How fast the Pandamonium's backflip turns, in radians a second. */
const BACKFLIP = 11;

/**
 * The joints a grab's own motion turns round and round, by grab. Out of
 * the grab, they unwind the short way instead of all the way back.
 * @type {!Object<string, !Array<string>>}
 */
export const WHIRLS = {master: ['yaw'], star: ['yaw'], kickflip: ['pitch'], tornado: ['roll'], bigBang: ['roll'],
  supernova: ['pitch']};

/** How high the rider springs above the seat as it lets go of a grab, and as it's flung back from the tail. */
const LIFT = 0.7;
const FLING = 1.9;

/**
 * Grabs whose way back to the seat is itself a turn: the Unbearable's
 * front flip off the fins. Their whirling joints aren't unwound until the
 * rider is back in.
 * @type {!Set<string>}
 */
export const FLINGS = new Set(['supernova']);

/**
 * Where a rider letting go of a grab heads, back into the seat from above,
 * knees up, rather than through the bodywork. Flung back from the
 * Unbearable's fins, it stays behind the kart until it has risen clear,
 * and front-flips three quarters of the way round, legs over its head, into
 * the seat.
 * @param {string} key The grab let go.
 * @param {number} high 1 as it lets go, down to 0 back in the seat.
 * @return {!Pose}
 */
export function comeBack(key, high) {
  const fling = key === 'supernova';
  const p = nudge(POSES.seat, {y: (fling ? FLING : LIFT) * high, ll: 0.7 * high, rl: 0.7 * high});
  // Pushed off backwards a little, so the head swings up clear of the wing.
  if (fling) {
    p.x += (POSES.whip.x - 0.5 - POSES.seat.x) * high * high;
    p.pitch = FLIP_TURN - 1.5 * Math.PI;
  }
  return p;
}

/** When the Unbearable's backflip leaves the seat, tucked, and when it catches the tail, in seconds held. */
const CROUCH = 0.1;
const CATCH = 0.55;
/** How far round the Unbearable's backflip turns before the catch: one and three quarter turns. */
const FLIP_TURN = 3.5 * Math.PI;
/** How far above a straight line from the seat to the fins the backflip arcs, at its peak. */
const FLIP_ARC = 2.3;

/**
 * Where the Unbearable has the rider, by how long it's been held: tucked
 * in the seat, a backflip and three quarters up and over the rear wing,
 * then hanging off the wing's fins as the kart whirls round.
 * @param {number} held Seconds.
 * @return {!Pose}
 */
function unbearable(held) {
  const from = POSES.ball;
  const to = POSES.whip;
  if (held < CROUCH) return {...from};
  if (held < CATCH) {
    const u = (held - CROUCH) / (CATCH - CROUCH);
    // Clear of the tail early while still high, peaking early and easing down onto the fins.
    return {...POSES.ball, x: from.x + (to.x - from.x) * Math.sqrt(u),
      y: from.y + (to.y - from.y) * u + 6.75 * FLIP_ARC * u * (1 - u) ** 2,
      // Round in time for the body to have caught up by the catch, the head clear of the wing.
      pitch: FLIP_TURN * Math.min(1, u / 0.8)};
  }
  // A backflip and three quarters round leaves the bear facing the kart, so the hold keeps that turn.
  return {...to, pitch: FLIP_TURN};
}

/** The keys of a Pose, in a fixed order. */
const KEYS = Object.keys(SEAT);

/**
 * How quickly each joint follows, relative to the hips. The hips lead and
 * the whole body's turns lag a little behind, so a bear springs up before
 * it flips over; the head lags most, for follow-through.
 */
const FOLLOW = {
  x: 1, y: 1.1, pitch: 0.72, roll: 0.72, yaw: 0.72, bend: 0.85, lean: 0.85, look: 0.6, nod: 0.6, tilt: 0.6,
  la: 0.95, lao: 0.95, ra: 0.95, rao: 0.95, ll: 0.9, llo: 0.9, rl: 0.9, rlo: 0.9,
};
/** Damping below critical, so joints overshoot a touch and settle. */
const DAMPING = 0.62;
/** The longest step the springs take, in seconds, so long frames stay stable. */
const SPRING_STEP = 1 / 120;

/** A bear in its seat, able to move between poses. */
export class Rider {
  /**
   * @param {!Object} character The racer's colors: fur, muzzle and kart.
   */
  constructor(character) {
    this.pose = {...SEAT};
    /** How fast each joint is moving. */
    this.velocity = Object.fromEntries(KEYS.map((key) => [key, 0]));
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
   * Springs toward a pose, each joint at its own pace.
   * @param {!Pose} target
   * @param {number} dt
   * @param {number=} stiffness How quickly the hips follow, per second.
   */
  update(target, dt, stiffness = 16) {
    const steps = Math.max(1, Math.ceil(dt / SPRING_STEP));
    const h = dt / steps;
    for (let n = 0; n < steps; n++) {
      for (const key of KEYS) {
        const w = stiffness * FOLLOW[key];
        const v = this.velocity[key] + (w * w * (target[key] - this.pose[key]) - 2 * DAMPING * w * this.velocity[key]) * h;
        this.velocity[key] = v;
        this.pose[key] += v * h;
      }
    }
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
 * A pose partway to another.
 * @param {!Pose} a
 * @param {!Pose} b
 * @param {number} f 0 for a, 1 for b.
 * @return {!Pose}
 */
export function blend(a, b, f) {
  const out = {};
  for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * f;
  return out;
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

/**
 * The changes that take one pose partway to another, for nudge.
 * @param {!Pose} from
 * @param {!Pose} to
 * @param {number} f 0 for none, 1 for all the way.
 * @return {!Object<string, number>}
 */
function toward(from, to, f) {
  return Object.fromEntries(KEYS.map((key) => [key, (to[key] - from[key]) * f]));
}
