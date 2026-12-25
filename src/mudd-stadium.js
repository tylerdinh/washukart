/**
 * @fileoverview The Mudd Ball pitch as drawn: turf laid level over Mudd
 * Field, boards that curve up into glass, a goal at either end, honey for
 * boost, and the ball.
 */

import * as THREE from 'three';
import {BALL} from './mudd-match.js';
import {GOAL, PADS, PITCH, curveAt, goalCurveAt, outline} from './mudd-pitch.js';
import {mulberry32} from './rng.js';
import {drawPaw, glowTexture} from './textures.js';

/** The two sides: red defends the west goal, blue the east. Blue is much the lighter, to tell them apart without color. */
export const TEAMS = [
  {name: 'Red', color: '#d3122f', bright: '#ff5a5f'},
  {name: 'Blue', color: '#2fa8ff', bright: '#9fdcff'},
];

/** Where on campus the kickoff spot is. */
const CENTER = {x: -160, z: -309};
/** How far the turf runs past the boards, and how far it stands above the highest ground under it, in meters. */
const EDGE = 0.6;
const LIFT = 0.12;
/** Pixels of painted turf to a meter. */
const TURF_SCALE = 8;
/** Meters between the glass's frames, and between the strings of the nets. */
const FRAME = 6;
const NET = 0.9;
const HONEY = '#ffb21a';

/** @return {boolean} Whether a point on the map is under the pitch or its goals, where no tree or lamp may stand. */
export function onPitch(x, z) {
  return Math.abs(x - CENTER.x) < PITCH.length + GOAL.depth + 2 && Math.abs(z - CENTER.z) < PITCH.width + 2;
}

export class Stadium {
  /** @param {!Object} world The World from world.js. */
  constructor(world) {
    this.group = new THREE.Group();
    this.group.name = 'mudd-ball';
    this.group.visible = false;
    this.group.position.set(CENTER.x, levelOver(world), CENTER.z);
    this.group.add(turf(), skirt(this.group.position.y, world), boards(), glass(), rails());
    for (const team of [0, 1]) this.group.add(goal(team));
    this.pads = PADS.map((pad) => honey(pad));
    this.group.add(...this.pads);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL.radius, 32, 20),
        new THREE.MeshPhongMaterial({map: ballTexture(), shininess: 35, specular: '#665'}));
    this.shadow = blob(BALL.radius * 3.2, '#000', 0.6);
    /** A ring on the turf under where the ball will come down. */
    this.mark = new THREE.Mesh(new THREE.RingGeometry(BALL.radius * 0.82, BALL.radius, 32).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({color: '#fff', transparent: true, opacity: 0.8, depthWrite: false}));
    this.group.add(this.ball, this.shadow, this.mark);
  }

  /** @return {!THREE.Vector3} The kickoff spot, at the height of the turf. */
  get origin() {
    return this.group.position;
  }

  /**
   * Moves the ball and shows which honey is there to take.
   * @param {{x: number, y: number, z: number, wx: number, wy: number, wz: number}} ball
   * @param {?{x: number, z: number}} landing Where it'll come down, if it's in the air.
   * @param {!Array<number>} waits Seconds until each pad is back.
   * @param {number} time Seconds, for bobbing.
   * @param {number} dt
   */
  update(ball, landing, waits, time, dt) {
    this.ball.position.set(ball.x, ball.y, ball.z);
    const turn = Math.hypot(ball.wx, ball.wy, ball.wz);
    if (turn > 1e-3) {
      spinAxis.set(ball.wx / turn, ball.wy / turn, ball.wz / turn);
      this.ball.quaternion.premultiply(spinBy.setFromAxisAngle(spinAxis, turn * dt)).normalize();
    }
    const high = Math.max(0, ball.y - BALL.radius);
    this.shadow.position.set(ball.x, 0.05, ball.z);
    this.shadow.material.opacity = 0.62 / (1 + high * 0.09);
    this.mark.visible = Boolean(landing) && high > 1.2;
    if (this.mark.visible) this.mark.position.set(landing.x, 0.07, landing.z);
    this.pads.forEach((pad, n) => {
      const ready = waits[n] <= 0;
      pad.userData.lit.visible = ready;
      if (!ready) return;
      pad.userData.lit.position.y = pad.userData.rest + Math.sin(time * 2.4 + n) * 0.12;
      pad.userData.lit.rotation.y = time * 1.4 + n;
    });
  }
}

const spinAxis = new THREE.Vector3();
const spinBy = new THREE.Quaternion();

/** @return {number} A height clear of all the ground the pitch covers. */
function levelOver(world) {
  let top = -Infinity;
  for (let x = -PITCH.length - GOAL.depth - 1; x <= PITCH.length + GOAL.depth + 1; x += 4) {
    for (let z = -PITCH.width - 1; z <= PITCH.width + 1; z += 4) {
      top = Math.max(top, world.groundAt(CENTER.x + x, CENTER.z + z));
    }
  }
  return top + LIFT;
}

/** The turf: mown stripes, chalk, mud where it's played on most, and each side's color before its goal. */
function turf() {
  const [w, d] = [(PITCH.length + GOAL.depth) * 2, (PITCH.width + EDGE) * 2];
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.round(w * TURF_SCALE), Math.round(d * TURF_SCALE)];
  const g = c.getContext('2d');
  g.scale(TURF_SCALE, TURF_SCALE);
  g.translate(w / 2, d / 2);
  const rng = mulberry32(40);
  const stripe = 6;
  for (let i = 0, x = -w / 2; x < w / 2; x += stripe, i++) {
    g.fillStyle = i % 2 ? '#4f8a35' : '#5c9a3e';
    g.fillRect(x, -d / 2, stripe, d);
  }
  for (const team of [0, 1]) {
    const side = team ? 1 : -1;
    const fade = g.createLinearGradient(side * (PITCH.length - 24), 0, side * (PITCH.length + GOAL.depth), 0);
    fade.addColorStop(0, `${TEAMS[team].color}00`);
    fade.addColorStop(1, `${TEAMS[team].color}b0`);
    g.fillStyle = fade;
    g.fillRect(side > 0 ? 0 : -w / 2, -d / 2, w / 2, d);
  }
  // Mudd Field lives up to its name down the middle and in the goalmouths.
  for (let i = 0; i < 520; i++) {
    const mouth = rng() < 0.45;
    const x = mouth ? (rng() < 0.5 ? -1 : 1) * (PITCH.length - rng() ** 2 * 16) : (rng() + rng() - 1) * 46;
    const z = (rng() + rng() - 1) * (mouth ? 13 : 20);
    g.fillStyle = `rgba(${84 + rng() * 26}, ${58 + rng() * 18}, ${30 + rng() * 14}, ${0.1 + rng() * 0.22})`;
    g.beginPath();
    g.ellipse(x, z, 0.4 + rng() * 2.4, 0.3 + rng() * 1.1, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(255, 255, 255, 0.86)';
  g.lineWidth = 0.4;
  const lines = new Path2D();
  lines.moveTo(0, -PITCH.width);
  lines.lineTo(0, PITCH.width);
  lines.moveTo(12, 0);
  lines.arc(0, 0, 12, 0, Math.PI * 2);
  for (const side of [-1, 1]) {
    lines.moveTo(side * PITCH.length, -GOAL.width);
    lines.lineTo(side * PITCH.length, GOAL.width);
    lines.moveTo(side * PITCH.length, -17);
    lines.lineTo(side * (PITCH.length - 13), -17);
    lines.lineTo(side * (PITCH.length - 13), 17);
    lines.lineTo(side * PITCH.length, 17);
  }
  g.stroke(lines);
  g.fillStyle = 'rgba(255, 255, 255, 0.8)';
  drawPaw(g, 0, 0, 0.17);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({map}));
  mesh.name = 'turf';
  return mesh;
}

/** The bank round the pitch, down to the lawn it stands level over. */
function skirt(top, world) {
  const [x, z] = [PITCH.length + GOAL.depth, PITCH.width + EDGE];
  const corners = [[-x, -z], [x, -z], [x, z], [-x, z], [-x, -z]];
  const pos = [];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [corners[i], corners[i + 1]];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
    const at = (t) => {
      const [px, pz] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      return [px, world.groundAt(CENTER.x + px, CENTER.z + pz) - top - 0.3, pz];
    };
    for (let j = 0; j < n; j++) {
      const [p, q] = [at(j / n), at((j + 1) / n)];
      pos.push(...p, p[0], 0, p[2], ...q, ...q, p[0], 0, p[2], q[0], 0, q[2]);
    }
  }
  return surface(pos, new THREE.MeshLambertMaterial({color: '#5a4630', side: THREE.DoubleSide}));
}

/** Where a wall's inside is at a point round the outline: u from 0 at the floor to 1 at the top of its curve. */
function onCurve({x, z, nx, nz}, u) {
  const r = curveAt(z, nx * nx);
  const a = u * Math.PI / 2;
  const into = r * (1 - Math.sin(a));
  return [x + nx * into, r * (1 - Math.cos(a)), z + nz * into];
}

/** Whether a point round the outline is across a goal's mouth. */
const inMouth = (p) => Math.abs(p.nx) > 0.99 && Math.abs(p.z) < GOAL.width;

/** The boards at the foot of the walls, curving up from the turf, in the colors of the side they're on. */
function boards() {
  const points = outline(2);
  const panels = points.map((p, i) => [p, points[(i + 1) % points.length]])
      .filter(([p, q]) => !inMouth({...p, z: (p.z + q.z) / 2}));
  return banded(panels, onCurve, (p, q) => TEAMS[p.x + q.x < 0 ? 0 : 1]);
}

/**
 * Curved boards in bands: turf-green at the foot, navy above, with a stripe
 * of a side's color along the top.
 * @param {!Array<!Array<!Object>>} panels Each from one point of an outline to the next.
 * @param {function(!Object, number): !Array<number>} curve A point on the curve up from one of those, from 0 at its foot to 1.
 * @param {function(!Object, !Object): !Object} teamOf Whose stripe a panel has.
 * @return {!THREE.Mesh}
 */
function banded(panels, curve, teamOf) {
  const [pos, color] = [[], []];
  const bands = 7;
  const shade = new THREE.Color();
  for (const [p, q] of panels) {
    for (let j = 0; j < bands; j++) {
      const [a, b, c, d] = [curve(p, j / bands), curve(q, j / bands), curve(q, (j + 1) / bands), curve(p, (j + 1) / bands)];
      pos.push(...a, ...c, ...b, ...a, ...d, ...c);
      shade.set(j < 2 ? '#4a7f33' : j === bands - 1 ? teamOf(p, q).color : j % 2 ? '#3a62a8' : '#2c4f8f');
      for (let v = 0; v < 6; v++) color.push(shade.r, shade.g, shade.b);
    }
  }
  const mesh = surface(pos, new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide}));
  mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return mesh;
}

/** The glass over the boards, faint enough to see the campus through. */
function glass() {
  const points = outline(3);
  const pos = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const mouth = inMouth({...p, z: (p.z + q.z) / 2});
    const [a, b] = [p, q].map((o) => (mouth ? GOAL.height : curveAt(o.z, o.nx * o.nx)));
    pos.push(p.x, a, p.z, q.x, b, q.z, q.x, PITCH.height, q.z, p.x, a, p.z, q.x, PITCH.height, q.z, p.x, PITCH.height, p.z);
  });
  return surface(pos, new THREE.MeshBasicMaterial({color: '#cfe8ff', transparent: true, opacity: 0.07, side: THREE.DoubleSide,
    depthWrite: false}));
}

/** The frames that hold the glass, and the ropes over the top. */
function rails() {
  const pos = [];
  const points = outline(FRAME);
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    if (!inMouth(p)) pos.push(p.x, curveAt(p.z, p.nx * p.nx), p.z, p.x, PITCH.height, p.z);
    for (const y of [PITCH.height * 0.55, PITCH.height]) pos.push(p.x, y, p.z, q.x, y, q.z);
  });
  for (let x = -PITCH.length + FRAME * 2; x < PITCH.length; x += FRAME * 2) {
    const z = PITCH.width - Math.max(0, Math.abs(x) - PITCH.length + PITCH.corner);
    pos.push(x, PITCH.height, -z, x, PITCH.height, z);
  }
  return strings(pos, '#eaf4ff', 0.42);
}

/**
 * A goal's walls from above: in along one side, round the back and out along the other.
 * @return {!Array<{past: number, z: number, nx: number, nz: number}>} Points, how far past the goal line and
 *     across, each with the way in from the wall there.
 */
function goalPlan() {
  const {width, depth, curve} = GOAL;
  const half = [];
  for (let n = 0; n <= 8; n++) half.push({past: (depth - curve) * n / 8, z: width, nx: 0, nz: -1});
  for (let n = 1; n <= 6; n++) {
    const a = n / 6 * Math.PI / 2;
    half.push({past: depth - curve + Math.sin(a) * curve, z: width - curve + Math.cos(a) * curve, nx: -Math.sin(a), nz: -Math.cos(a)});
  }
  return [...half, ...half.map((p) => ({...p, z: -p.z, nz: -p.nz})).reverse()];
}

/**
 * A goal's inside, cut across some way past its line: from the middle of the
 * floor out and up one side, over the roof and down the other.
 * @return {!Array<!Array<number>>} Points as [y, z].
 */
function ring(past) {
  const full = goalCurveAt(past);
  // Into the curve up the back, it draws in from every side.
  const into = Math.max(0, past - (GOAL.depth - GOAL.curve));
  const curve = Math.sqrt(Math.max(0, full * full - into * into));
  const [low, high, wide] = [full - curve, GOAL.height - full + curve, GOAL.width - full + curve];
  const half = [];
  for (let n = 0; n <= 8; n++) half.push([low, (wide - curve) * n / 8]);
  for (let n = 1; n <= 6; n++) half.push([low + curve - Math.cos(n / 6 * Math.PI / 2) * curve, wide - curve + Math.sin(n / 6 * Math.PI / 2) * curve]);
  half.push([(low + high) / 2, wide]);
  for (let n = 0; n <= 4; n++) half.push([high - curve + Math.sin(n / 4 * Math.PI / 2) * curve, wide - curve + Math.cos(n / 4 * Math.PI / 2) * curve]);
  for (let n = 1; n <= 10; n++) half.push([high, (wide - curve) * (1 - n / 10)]);
  return [...half, ...half.slice(0, -1).reverse().map(([y, z]) => [y, -z])];
}

/** A goal: a frame in its side's color, with a net. */
function goal(team) {
  const side = team ? 1 : -1;
  const group = new THREE.Group();
  const [x0, x1] = [side * PITCH.length, side * (PITCH.length + GOAL.depth)];
  const {width, height} = GOAL;
  const paint = new THREE.MeshPhongMaterial({color: TEAMS[team].color, emissive: TEAMS[team].color, emissiveIntensity: 0.35,
    shininess: 80});
  const bar = (length, x, y, z, across) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, length, 12), paint);
    m.position.set(x, y, z);
    if (across) m.rotation.x = Math.PI / 2;
    group.add(m);
  };
  bar(height + 0.3, x0, height / 2, width + 0.3, false);
  bar(height + 0.3, x0, height / 2, -width - 0.3, false);
  bar(width * 2 + 1.2, x0, height + 0.3, 0, true);
  // Boards as far up as the curve goes, then net.
  const plan = goalPlan();
  group.add(banded(plan.slice(1).map((q, n) => [plan[n], q]), (p, u) => {
    const curve = goalCurveAt(p.past);
    const a = u * Math.PI / 2;
    const into = curve * (1 - Math.sin(a));
    return [x0 + side * (p.past + p.nx * into), curve * (1 - Math.cos(a)), p.z + p.nz * into];
  }, () => TEAMS[team]));
  const net = [];
  const slices = [0, 0.75, 1.5, 2.25, 3, GOAL.depth - GOAL.curve, ...[0.25, 0.5, 0.75, 1].map((u) => GOAL.depth - GOAL.curve +
      GOAL.curve * Math.sin(u * Math.PI / 2))].map((past) => ring(past).map(([y, z]) => [x0 + side * past, y, z]));
  for (let n = 1; n < slices.length; n++) {
    for (let k = 1; k < slices[n].length; k++) {
      const [a, b, d] = [slices[n - 1][k - 1], slices[n][k - 1], slices[n - 1][k]];
      if (Math.max(a[1], b[1], d[1]) > GOAL.curve + 0.01) net.push(...a, ...b, ...a, ...d);
    }
  }
  // The flat of the back, inside its curves.
  const [low, high, wide] = [GOAL.curve, height - GOAL.curve, width - GOAL.curve];
  for (let z = -wide; z <= wide + 0.01; z += NET) net.push(x1, low, z, x1, high, z);
  for (let y = low; y <= high + 0.01; y += NET) net.push(x1, y, -wide, x1, y, wide);
  group.add(strings(net, '#ffffff', 0.5));
  return group;
}

/** A boost pad: a drop of honey on the turf, or a whole pot. */
function honey([x, z, big]) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const size = big ? 2.6 : 1.3;
  const base = new THREE.Mesh(new THREE.CircleGeometry(size, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({color: '#6b4a12', transparent: true, opacity: 0.55, depthWrite: false}));
  base.position.y = 0.03;
  const lit = new THREE.Group();
  const gold = new THREE.MeshPhongMaterial({color: HONEY, emissive: '#c87400', emissiveIntensity: 0.65, shininess: 120});
  if (big) {
    const clay = new THREE.MeshPhongMaterial({color: '#b5542a', shininess: 40});
    const profile = [[0, 0], [0.75, 0], [1.05, 0.5], [1.05, 1], [0.75, 1.45], [0.88, 1.65]].map(([a, b]) => new THREE.Vector2(a, b));
    const pot = new THREE.Mesh(new THREE.LatheGeometry(profile, 20), clay);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 8).scale(1, 0.4, 1), gold);
    top.position.y = 1.6;
    lit.add(pot, top);
  } else {
    const drop = [[0, 0], [0.34, 0.1], [0.44, 0.38], [0.28, 0.75], [0, 1.15]].map(([a, b]) => new THREE.Vector2(a, b));
    lit.add(new THREE.Mesh(new THREE.LatheGeometry(drop, 14), gold));
  }
  const shine = blob(size * 2.6, HONEY, 0.75);
  shine.material.blending = THREE.AdditiveBlending;
  shine.position.y = 0.06 - (big ? 0.35 : 0.3);
  lit.add(shine);
  group.add(base, lit);
  Object.assign(group.userData, {lit, rest: big ? 0.35 : 0.3});
  return group;
}

/** @type {?THREE.Texture} */
let glow = null;

/** A soft round patch lying on the turf, for shadows and glows. */
export function blob(size, color, opacity) {
  glow ||= glowTexture();
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({map: glow, color, transparent: true, opacity, depthWrite: false}));
}

/** The ball's skin: cream leather in wide bands stitched together, stamped with paws and spattered with mud. */
function ballTexture() {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 256];
  const g = c.getContext('2d');
  const rng = mulberry32(7);
  g.fillStyle = '#f4ead2';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#7a3f1d';
  g.fillRect(0, 104, 512, 48);
  for (const x of [0, 256]) g.fillRect(x - 20, 0, 40, 256);
  g.fillRect(492, 0, 20, 256);
  g.strokeStyle = '#2c1709';
  g.lineWidth = 3;
  g.setLineDash([8, 6]);
  for (const y of [100, 156]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }
  g.fillStyle = '#2c1709';
  for (const x of [128, 384]) for (const y of [56, 200]) drawPaw(g, x, y, 0.95);
  g.fillStyle = '#f4ead2';
  for (const x of [128, 384]) drawPaw(g, x, 128, 0.5);
  for (let i = 0; i < 130; i++) {
    g.fillStyle = `rgba(74, 48, 24, ${0.15 + rng() * 0.4})`;
    g.beginPath();
    g.arc(rng() * 512, rng() * 256, 1 + rng() ** 3 * 13, 0, Math.PI * 2);
    g.fill();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

/** A mesh from loose triangles. */
function surface(pos, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

/** Thin lines from loose pairs of ends. */
function strings(pos, color, opacity) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({color, transparent: true, opacity, depthWrite: false}));
}
