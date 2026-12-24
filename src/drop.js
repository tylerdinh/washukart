/**
 * @fileoverview The opening: WashU's hot air balloon from the Great Forest
 * Park Balloon Race circles over Brookings behind the title, carrying a Campus
 * Circulator with the bear on its roof. On the first press the camera flies up
 * to it, for a chance to thank the driver; then the bear leaps off, skydives
 * over campus, opens a parachute and drops into its kart as the menu comes in.
 */

import * as THREE from 'three';

import {BUS_ROOF, busMesh} from './bus.js';
import {POSES} from './rider.js';
import {drawPaw} from './textures.js';

/**
 * The bus's circle: its middle, its height over the kart, how far it swings
 * toward the camera and across the view, for a view as wide as it's high, in
 * meters, and the seconds a lap takes.
 */
const CIRCLE = {x: 392, z: -222.6, up: 42, toward: 22, across: 33, widest: 60, lap: 52};
/** How much bigger than a kart's the bus is. */
const BUS_SCALE = 2.3;
/**
 * The balloon, in the bus's own meters: its radius, how far over the bus's roof
 * its skirt hangs, where its ropes are tied, and its outline from the skirt up,
 * as [out, up] in radii.
 */
const BALLOON = {radius: 4, up: 2.3, ropes: [[2.1, 0.85], [2.1, -0.85], [-1.9, 0.85], [-1.9, -0.85]],
  outline: [[0.17, 0], [0.21, 0.17], [0.46, 0.42], [0.72, 0.72], [0.92, 1.05], [1, 1.4], [0.97, 1.65], [0.82, 1.9], [0.5, 2.08],
    [0.01, 2.15]]};
/** Seconds the bear rides before it leaps by itself, and once it's thanked the driver. */
const RIDE = {most: 2.8, thanked: 1.1};

/** When each part of the drop starts, in seconds, the ride before it slowed or sped to end at the leap. */
const AT = {leap: 0.5, dive: 1.1, flare: 2.0, chute: 2.55, release: 3.6, land: 4.0};
/** Meters over the seat that the parachute opens at, and that it lets go. */
const CHUTE_UP = 15;
const RELEASE_UP = 3;
/** How far the bear springs up off the bus, in meters. */
const SPRING = 2.6;
/**
 * Seconds the camera takes to swoop up to the bus, holds on the landing, and
 * takes to glide back out, or out of a skipped drop; and how far over the bus's
 * roof it goes to follow the bear off it, in meters, and from how far away.
 */
const CAMERA = {swoop: 0.95, hold: 0.95, glide: 2.6, skip: 1.1, over: 1.9, near: 9};
/** Seconds of the bear waving from the kart. */
const WAVE = 2.2;
/** Seconds the kart rocks on its springs as the bear lands in it. */
const ROCK = 0.7;
/** The hips' height standing, and where they are in the seat. */
const LEG = 0.74;
const SEAT = new THREE.Vector3(POSES.seat.x, POSES.seat.y, 0);

/**
 * Where the camera is around the bear through the drop: how far round from
 * behind it and above it, in radians, how far off, the field of view, and how
 * far over the bear it looks.
 */
const SHOTS = [
  {t: 0.0, around: 0.55, above: 0.1, off: 12, fov: 60, over: -0.3},
  {t: 0.6, around: 0.5, above: 0.12, off: 9.5, fov: 62, over: -0.5},
  {t: 1.2, around: 0.2, above: 0.6, off: 6, fov: 74, over: 0},
  {t: 2.0, around: -0.1, above: 0.95, off: 4, fov: 84, over: -0.3},
  {t: 2.6, around: -0.5, above: 0.4, off: 7.5, fov: 74, over: 0.8},
  {t: 3.2, around: -1.0, above: 0.08, off: 11.5, fov: 62, over: 1.8},
  {t: 4.0, around: -1.75, above: 0.2, off: 6.8, fov: 56, over: 0.2},
  {t: 4.7, around: -2.05, above: 0.22, off: 6.2, fov: 54, over: 0.2},
];

/** Lines of wind past the falling bear: how many, how far out, how long, and the height they stream through. */
const WIND = {count: 46, near: 1.6, far: 6, length: 1.7, span: 16, speed: 44};

const standing = (changes) => ({...POSES.seat, x: 0, y: 0, la: 0.1, lao: 0.25, ra: 0.1, rao: 0.25, ll: 0, llo: 0.1, rl: 0,
  rlo: 0.1, ...changes});
/** The bear's poses on the way down, about its hips. */
const FALL = {
  crouch: standing({bend: -0.55, nod: 0.3, la: -0.9, lao: 0.35, ra: -0.9, rao: 0.35, ll: 0.5, rl: -0.25}),
  tuck: standing({bend: -0.6, nod: 0.15, la: 1.05, lao: 0.15, ra: 1.05, rao: 0.15, ll: 2.3, rl: 2.3}),
  /** Head down, paws swept back. */
  dive: standing({pitch: -2.05, nod: 0.9, la: -0.35, lao: 0.5, ra: -0.35, rao: 0.5, ll: -0.1, llo: 0.12, rl: -0.1, rlo: 0.12}),
  /** Flat, spread to catch the air. */
  flare: standing({pitch: -Math.PI / 2, nod: 0.95, la: 2.1, lao: 1.15, ra: 2.1, rao: 1.15, ll: 0.45, llo: 0.6, rl: 0.45, rlo: 0.6}),
  hang: standing({nod: -0.25, la: 2.9, lao: 0.35, ra: 2.9, rao: 0.35, ll: 0.35, llo: 0.15, rl: 0.1, rlo: 0.15}),
  ready: standing({nod: -0.3, la: 2.2, lao: 0.9, ra: 2.2, rao: 0.9, ll: 1.3, llo: 0.35, rl: 1.3, rlo: 0.35}),
};

const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => THREE.MathUtils.smootherstep(v, 0, 1);

export class Drop {
  /**
   * @param {!THREE.Scene} scene
   * @param {!Object} kart The player's Kart, standing where the bear will land in it.
   * @param {!Object} world
   */
  constructor(scene, kart, world) {
    this.kart = kart;
    this.world = world;
    this.seat = kart.rider.root.parent;
    /** @type {string} waiting behind the title, riding up close, dropping, gliding back out, or over. */
    this.phase = 'over';
    this.time = 0;
    this.bus = beartleBus();
    this.chute = parachute();
    this.wind = streaks();
    /** Carries the bear's rig while it's out of the kart. */
    this.bear = new THREE.Group();
    this.bear.rotation.order = 'YXZ';
    this.chute.visible = this.wind.visible = false;
    scene.add(this.bus, this.bear, this.chute, this.wind);
    this.from = {position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 0};
    this.shot = {position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 0};
    this.leapt = new THREE.Vector3();
    this.home = new THREE.Vector3();
  }

  /** Puts the bear on the bus's roof, its kart waiting empty below. */
  board() {
    this.phase = 'waiting';
    /** The height the kart waits at, which the bus's is measured from. */
    this.ground = this.kart.y;
    this.bear.add(this.kart.rider.root);
  }

  /** @return {boolean} Whether the bear is on the bus, ready to drop. */
  get waiting() {
    return this.phase === 'waiting';
  }

  /** @return {boolean} Whether the driver is there to be thanked, and hasn't been. */
  get thankable() {
    return this.phase === 'riding' && !this.thanked;
  }

  /** @return {boolean} Whether the bear has yet to leap. */
  get riding() {
    return this.phase === 'riding';
  }

  /**
   * Flies the camera up to the bus, wherever it is, the bear soon to leap.
   * @param {!THREE.PerspectiveCamera} camera
   */
  begin(camera) {
    this.phase = 'riding';
    this.time = 0;
    this.swoop = 0;
    this.ride = RIDE.most;
    this.thanked = false;
    this.kart.mesh.updateWorldMatrix(true, false);
    this.home.copy(SEAT).applyMatrix4(this.kart.mesh.matrixWorld);
    this.hold(camera);
  }

  /** Thanks the driver, and gets going. */
  thank() {
    this.thanked = true;
    this.ride = Math.min(this.ride, RIDE.thanked);
  }

  /** Seats the bear and lets the camera glide straight out from where it is. */
  skip(camera) {
    this.takeSeat();
    this.hold(camera);
    this.phase = 'gliding';
    this.time = 0;
    this.glide = CAMERA.skip;
    // Past the landing's rocking and waving.
    this.landed = AT.land + WAVE;
  }

  /** Ends the scene at once, the bear in its seat, for a race to begin. */
  stop() {
    this.takeSeat();
    this.phase = 'over';
    this.bus.visible = false;
  }

  /** Remembers where the camera is, to move on from. */
  hold(camera) {
    this.from.position.copy(camera.position);
    this.from.target.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(40));
    this.from.fov = camera.fov;
  }

  takeSeat() {
    if (this.kart.rider.root.parent !== this.seat) {
      this.seat.add(this.kart.rider.root);
      Object.assign(this.kart.rider.pose, POSES.absorb);
      this.kart.rider.apply();
    }
    this.kart.cheering = false;
    this.kart.squash = 0;
    this.chute.visible = this.wind.visible = false;
  }

  /**
   * Flies the bus, and the bear and the camera with it once the drop is on.
   * @param {number} dt
   * @param {number} now Seconds, for idle motion.
   * @param {!THREE.PerspectiveCamera} camera Already set to the menus' own view, which this takes over from.
   * @param {function(string)} onEvent Told 'leap', 'chute' and 'land' as they happen, and 'done' once the landing's been seen.
   */
  update(dt, now, camera, onEvent) {
    this.flyBus(now, camera.aspect);
    if (this.phase === 'over') return;
    if (this.phase === 'waiting') {
      this.rideBus(now, dt);
      return;
    }
    const was = this.time;
    if (this.phase === 'riding') {
      this.time += (AT.leap - this.time) * Math.min(1, dt / this.ride);
      this.ride -= dt;
      if (this.ride <= 0) {
        this.time = AT.leap;
        this.phase = 'dropping';
      }
    } else {
      this.time += dt;
    }
    this.swoop += dt;
    const passed = (t) => was < t && this.time >= t;
    if (this.phase === 'gliding') {
      this.view(camera, this.from, null, smooth(this.time / this.glide));
      this.settle(this.time + this.landed, dt, now);
      this.blowAway(this.time + this.landed);
      if (this.time >= this.glide) this.phase = 'over';
      return;
    }
    if (this.phase === 'riding') {
      this.rideBus(now, dt);
    } else if (this.time < AT.land) {
      if (passed(AT.leap)) {
        this.leapt.copy(this.bear.position);
        this.turned = this.bear.rotation.y;
        onEvent('leap');
      }
      if (passed(AT.chute)) onEvent('chute');
      this.fall(this.time, dt);
    } else {
      if (passed(AT.land)) {
        this.takeSeat();
        this.kart.cheering = true;
        this.kart.puffs(16, '#d9d4cc', 1.3);
        onEvent('land');
      }
      this.settle(this.time, dt, now);
    }
    this.blowAway(this.time);
    this.frame(this.time, camera.aspect);
    this.view(camera, this.from, this.shot, smooth(this.swoop / CAMERA.swoop));
    const out = this.time - AT.land - CAMERA.hold;
    if (out < 0) return;
    this.hold(camera);
    onEvent('done');
    this.phase = 'gliding';
    this.time = 0;
    this.glide = CAMERA.glide;
    this.landed = AT.land + CAMERA.hold;
  }

  /** Carries the bus round its circle, bobbing. */
  flyBus(now, aspect) {
    const a = now / CIRCLE.lap * Math.PI * 2;
    const across = Math.min(CIRCLE.widest, CIRCLE.across * aspect);
    this.bus.visible = true;
    this.bus.position.set(CIRCLE.x + Math.sin(a) * CIRCLE.toward, this.ground + CIRCLE.up + Math.sin(now * 0.9) * 0.8,
        CIRCLE.z + Math.cos(a) * across);
    this.bus.rotation.y = -Math.atan2(-Math.sin(a) * across, Math.cos(a) * CIRCLE.toward);
    this.bus.rotation.z = Math.sin(now * 0.7) * 0.03;
  }

  /** Stands the bear on the bus's roof, waving, and crouching as it's about to go. */
  rideBus(now, dt) {
    this.bus.updateWorldMatrix(true, false);
    this.bus.localToWorld(this.bear.position.set(0.9, BUS_ROOF, 0));
    this.bear.position.y += LEG;
    this.bear.rotation.set(0, this.bus.rotation.y, 0);
    const going = this.phase === 'riding' && this.ride < 0.3;
    const wave = Math.sin(now * (this.phase === 'riding' && this.thanked ? 13 : 6)) * 0.4;
    this.kart.rider.update(going ? FALL.crouch : standing({nod: 0.1, ra: 2.7 + wave, rao: 0.5, look: -0.3}), dt);
  }

  /** Places the bear on its way down, t seconds in. */
  fall(t, dt) {
    const {position, rotation} = this.bear;
    const {leapt, home, kart} = this;
    // Quickly clear of the bus, then easing in over the kart.
    const across = 1 - (1 - clamp((t - AT.leap) / (AT.release - AT.leap))) ** 2.4;
    position.x = leapt.x + (home.x - leapt.x) * across;
    position.z = leapt.z + (home.z - leapt.z) * across;
    const open = home.y + CHUTE_UP;
    if (t < AT.chute) {
      const u = (t - AT.leap) / (AT.chute - AT.leap);
      position.y = leapt.y + (open - leapt.y) * u ** 1.7 + SPRING * Math.sin(Math.PI * Math.min(1, u * 2.6));
    } else if (t < AT.release) {
      // As fast as it was falling, then slowed by the canopy to a float.
      const u = (t - AT.chute) / (AT.release - AT.chute);
      position.y = home.y + RELEASE_UP + (CHUTE_UP - RELEASE_UP) * (1 - u) ** 2.6;
    } else {
      position.y = home.y + RELEASE_UP * (1 - ((t - AT.release) / (AT.land - AT.release)) ** 2);
    }

    let turn = -kart.heading - this.turned;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const sway = t > AT.chute && t < AT.release ? Math.sin((t - AT.chute) * 6) * 0.16 : 0;
    // One front flip off the roof.
    const flip = -2 * Math.PI * smooth((t - AT.leap - 0.08) / (AT.dive - AT.leap));
    rotation.set(sway, this.turned + turn * smooth((t - AT.leap) / 0.9), t < AT.flare ? flip : 0);

    const flutter = Math.sin(t * 34) * 0.07;
    let pose = FALL.ready;
    if (t < AT.dive - 0.12) pose = FALL.tuck;
    else if (t < AT.flare) pose = {...FALL.dive, la: FALL.dive.la + flutter, ra: FALL.dive.ra - flutter};
    else if (t < AT.chute) pose = {...FALL.flare, la: FALL.flare.la + flutter * 2, ra: FALL.flare.ra - flutter * 2};
    else if (t < AT.release) pose = {...FALL.hang, ll: 0.3 + Math.sin(t * 7) * 0.3, rl: 0.3 - Math.sin(t * 7) * 0.3};
    kart.rider.update(pose, dt, 20);

    const falling = clamp((t - AT.dive) / 0.4) * clamp((AT.chute + 0.12 - t) / 0.2);
    this.wind.visible = falling > 0;
    if (this.wind.visible) blow(this.wind, position, t, falling);
  }

  /** Rocks the kart on its springs, the bear standing up in it to wave, then sitting down. */
  settle(t, dt, now) {
    const since = t - AT.land;
    const rock = clamp(1 - since / ROCK);
    this.kart.squash = 0.34 * rock * rock * Math.cos(since * 17);
    if (since > WAVE) this.kart.cheering = false;
    this.kart.sync(now, dt);
  }

  /** Opens the parachute over the bear, and lets it drift off once it's let go. */
  blowAway(t) {
    const since = t - AT.chute;
    const gone = t - AT.release;
    this.chute.visible = since > 0 && gone < 1.4;
    if (!this.chute.visible) return;
    // Snaps open past its full size, and settles.
    const open = 1 - Math.exp(-since * 9) * Math.cos(since * 15);
    this.chute.scale.set(open, 0.7 + 0.3 * open, open);
    if (gone < 0) {
      this.chute.position.copy(this.bear.position);
      this.chute.rotation.set(this.bear.rotation.x, this.bear.rotation.y, 0);
    } else {
      this.chute.position.set(this.home.x + gone * gone * 5, this.home.y + RELEASE_UP + gone * 7, this.home.z - gone * 3);
      this.chute.rotation.z = -gone * 0.5;
      this.chute.scale.multiplyScalar(Math.max(0.01, 1 - (gone / 1.4) ** 3));
    }
  }

  /** Works out the drop's own camera, t seconds in, standing further off on an upright screen. */
  frame(t, aspect) {
    const at = (t < AT.land ? this.bear.position : this.home).clone();
    const s = shotAt(t);
    const a = this.kart.heading + s.around;
    // On an upright screen, far enough off to fit the bus, and aimed at it until the bear's away.
    const narrow = aspect < 1 ? 1 : 0;
    const aboard = narrow * (1 - smooth((t - AT.leap) / 0.8));
    const off = s.off * (1 + 0.3 * narrow + (0.95 / aspect - 1.3) * aboard);
    at.x += (this.bus.position.x - at.x) * 0.75 * aboard;
    at.z += (this.bus.position.z - at.z) * 0.75 * aboard;
    const flat = Math.cos(s.above) * off;
    const {position, target} = this.shot;
    position.set(at.x - Math.cos(a) * flat, at.y + Math.sin(s.above) * off, at.z - Math.sin(a) * flat);
    position.y = Math.max(position.y, this.world.groundAt(position.x, position.z) + 1);
    // Over the bus rather than through it.
    const bus = this.bus.position;
    const near = clamp((CAMERA.near - Math.hypot(position.x - bus.x, position.z - bus.z)) / 3);
    if (this.phase === 'dropping') position.y += Math.max(0, bus.y + BUS_ROOF * BUS_SCALE + CAMERA.over - position.y) * near;
    target.set(at.x, at.y + s.over, at.z);
    this.shot.fov = s.fov;
  }

  /**
   * Sets the camera partway from one view to another.
   * @param {!THREE.PerspectiveCamera} camera
   * @param {{position: !THREE.Vector3, target: !THREE.Vector3, fov: number}} from
   * @param {?{position: !THREE.Vector3, target: !THREE.Vector3, fov: number}} to Or null for the view the camera has now.
   * @param {number} f
   */
  view(camera, from, to, f) {
    const position = to ? to.position : camera.position.clone();
    const target = to ? to.target :
      camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(170));
    const fov = to ? to.fov : camera.fov;
    camera.position.lerpVectors(from.position, position, f);
    // Rises before it draws away, clear of the trees.
    if (!to) camera.position.y = from.position.y + (position.y - from.position.y) * Math.sqrt(f);
    camera.lookAt(new THREE.Vector3().lerpVectors(from.target, target, f));
    camera.fov = from.fov + (fov - from.fov) * f;
    camera.updateProjectionMatrix();
  }
}

/** @return {!Object<string, number>} The camera's place t seconds in, on a smooth curve through SHOTS. */
function shotAt(t) {
  let i = 0;
  while (i < SHOTS.length - 2 && t >= SHOTS[i + 1].t) i++;
  const [a, b] = [SHOTS[i], SHOTS[i + 1]];
  const [before, after] = [SHOTS[Math.max(0, i - 1)], SHOTS[Math.min(SHOTS.length - 1, i + 2)]];
  const span = b.t - a.t;
  const u = clamp((t - a.t) / span);
  const out = {};
  for (const key of Object.keys(a)) {
    const into = (b[key] - before[key]) / (b.t - before.t || span) * span;
    const from = (after[key] - a[key]) / (after.t - a.t || span) * span;
    out[key] = (2 * u ** 3 - 3 * u ** 2 + 1) * a[key] + (u ** 3 - 2 * u ** 2 + u) * into +
        (3 * u ** 2 - 2 * u ** 3) * b[key] + (u ** 3 - u ** 2) * from;
  }
  return out;
}

/** @return {!THREE.Group} The Beartle Bus: a Campus Circulator on wheels, hung from WashU's balloon, facing +x. */
function beartleBus() {
  const g = busMesh('CIRCULATOR');
  const rubber = new THREE.MeshLambertMaterial({color: '#232326'});
  for (const x of [1.55, -1.35]) {
    for (const z of [0.9, -0.9]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 16).rotateX(Math.PI / 2), rubber);
      wheel.position.set(x, 0.32, z);
      g.add(wheel);
    }
  }
  const {radius, up, outline} = BALLOON;
  const curve = new THREE.SplineCurve(outline.map(([x, y]) => new THREE.Vector2(x * radius, y * radius)));
  const envelope = new THREE.LatheGeometry(curve.getPoints(30), 36);
  // The colors go by height rather than along the outline, so its bands lie where they're drawn.
  const [at, uv] = [envelope.attributes.position, envelope.attributes.uv];
  const top = outline.at(-1)[1] * radius;
  for (let i = 0; i < at.count; i++) uv.setY(i, at.getY(i) / top);
  const balloon = new THREE.Mesh(envelope, new THREE.MeshLambertMaterial({map: balloonTexture(), side: THREE.DoubleSide}));
  balloon.position.y = BUS_ROOF + up;
  g.add(balloon);
  const rope = [];
  for (const [x, z] of BALLOON.ropes) {
    const k = outline[0][0] * radius / Math.hypot(x, z);
    rope.push(x, BUS_ROOF, z, x * k, BUS_ROOF + up, z * k);
  }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(rope, 3)),
      new THREE.LineBasicMaterial({color: '#3a2a20'})));
  g.scale.setScalar(BUS_SCALE);
  return g;
}

/**
 * WashU's balloon as it flies in the Great Forest Park Balloon Race: red, a
 * blue band with white panels round it, gold swags and a white skirt, with a
 * paw print where the university's shield goes.
 * @return {!THREE.CanvasTexture} From its skirt at the bottom to its crown at the top.
 */
function balloonTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 512;
  const g = c.getContext('2d');
  const [w, h] = [c.width, c.height];
  const [gores, panels] = [24, 3];
  /** How far down the picture a share of the balloon's height from its skirt is. */
  const down = (share) => h * (1 - share);
  g.fillStyle = '#cf1f2b';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1f4fa8';
  g.fillRect(0, down(0.78), w, down(0.5) - down(0.78));
  // Each gore bulges, so it's lit across its middle.
  for (let i = 0; i < gores; i++) {
    const x = i * w / gores;
    const shade = g.createLinearGradient(x, 0, x + w / gores, 0);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0.28)');
    shade.addColorStop(0.5, 'rgba(255, 255, 255, 0.1)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
    g.fillStyle = shade;
    g.fillRect(x, 0, w / gores + 1, h);
  }
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  for (let i = 0; i < panels; i++) {
    const [middle, half] = [(i + 0.5) * w / panels, w * 0.095];
    const [y0, y1] = [down(0.785), down(0.495)];
    g.fillStyle = '#f7f5f0';
    g.fillRect(middle - half, y0, half * 2, y1 - y0);
    g.fillStyle = '#a51417';
    drawPaw(g, middle - half * 0.66, (y0 + y1) / 2 + 4, 1.05);
    g.fillStyle = '#1d1d1f';
    g.font = '600 88px Georgia, "Times New Roman", serif';
    g.fillText('WashU', middle - half * 0.4, (y0 + y1) / 2 + 4, half * 1.32);
  }
  g.strokeStyle = '#e2b23a';
  g.lineWidth = 9;
  g.beginPath();
  for (let i = 0; i < gores; i++) g.ellipse((i + 0.5) * w / gores, down(0.335), w / gores / 2, 20, 0, Math.PI, 0, true);
  g.stroke();
  g.fillStyle = '#f7f5f0';
  g.fillRect(0, down(0.08), w, h);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** @return {!THREE.Group} An open parachute in red, white and green, its lines drawn in to the origin. */
function parachute() {
  const g = new THREE.Group();
  const [radius, up] = [2.7, 3.1];
  const canopy = new THREE.SphereGeometry(radius, 20, 7, 0, Math.PI * 2, 0, Math.PI * 0.44).toNonIndexed();
  const colors = ['#c3141d', '#f6f2ea', '#007360', '#f6f2ea'].map((v) => new THREE.Color(v));
  const at = canopy.attributes.position;
  const tint = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i += 3) {
    const [x, z] = [0, 1, 2].reduce((sum, k) => [sum[0] + at.getX(i + k), sum[1] + at.getZ(i + k)], [0, 0]);
    const gore = Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI * 2) * 10) % colors.length;
    for (let k = 0; k < 3; k++) colors[gore].toArray(tint, (i + k) * 3);
  }
  canopy.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  const cloth = new THREE.Mesh(canopy, new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide}));
  cloth.scale.y = 0.75;
  cloth.position.y = up;
  g.add(cloth);
  const rim = [Math.sin(Math.PI * 0.44) * radius, up + Math.cos(Math.PI * 0.44) * radius * 0.75];
  const lines = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    lines.push(Math.cos(a) * rim[0], rim[1], Math.sin(a) * rim[0], 0, 1.1, Math.sign(Math.sin(a) || 1) * 0.3);
  }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)),
      new THREE.LineBasicMaterial({color: '#f6f2ea'})));
  return g;
}

/** @return {!THREE.LineSegments} The wind's lines, each with its own place around the bear. */
function streaks() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WIND.count * 6), 3).setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({color: '#ffffff', transparent: true, depthWrite: false}));
  lines.frustumCulled = false;
  lines.userData.places = Array.from({length: WIND.count}, () => ({a: Math.random() * Math.PI * 2,
    r: WIND.near + Math.random() * (WIND.far - WIND.near), y: Math.random() * WIND.span}));
  return lines;
}

/** Streams the wind up past the bear, as strong as given. */
function blow(lines, {x, y, z}, t, strength) {
  const p = lines.geometry.attributes.position;
  lines.userData.places.forEach((w, i) => {
    const up = (w.y + t * WIND.speed) % WIND.span - WIND.span / 2;
    const [px, pz] = [x + Math.cos(w.a) * w.r, z + Math.sin(w.a) * w.r];
    p.setXYZ(i * 2, px, y + up, pz);
    p.setXYZ(i * 2 + 1, px, y + up + WIND.length, pz);
  });
  p.needsUpdate = true;
  lines.material.opacity = 0.5 * strength;
}
