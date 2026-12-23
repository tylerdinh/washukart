/**
 * @fileoverview E-bike and e-scooter riders: obstacles that ride the mapped
 * paths and bike lanes, turning at junctions. They stay near the player,
 * moving riders that fall far behind to paths up ahead, and topple over
 * when a kart hits them, then get back up.
 */

import * as THREE from 'three';

const RIDERS = 34;
/** Riders farther than this from the player are moved somewhere nearer. */
const KEEP_WITHIN = 260;
const SPAWN_MIN = 60;
const RADIUS = 0.6;
const DOWN_TIME = 3.2;
/** How far over or under a rider a kart passes clear, in meters. */
const CLEAR_OF = 3;
/** How close to the middle of a ramp's cutting a path may pass and still be ridden, in meters. */
const OPENING = 8;

/** Seconds a rider sent flying by a kart in hype mode tumbles before rejoining traffic elsewhere. */
const FLUNG_TIME = 2;
const RIDEABLE = new Set(['footway', 'cycleway', 'path', 'pedestrian', 'service', 'residential', 'unclassified',
  'tertiary']);

const SHIRTS = ['#2f6fd6', '#e0a526', '#1f8a5c', '#d8452b', '#6c4fd1', '#333a44', '#e8e4da', '#0f8b8d'];
const HELMETS = ['#f2f2f2', '#1c1c1c', '#c8102e', '#3a7bd5', '#f2b705'];
const SKIN = ['#f1c9a5', '#d9a47c', '#a86f48', '#7a4b2e', '#5a3622'];

export class Traffic {
  /**
   * @param {!THREE.Scene} scene
   * @param {!Object} world
   * @param {!Array<!Object>} ways From campus.json.
   */
  constructor(scene, world, ways) {
    // No riding over the garage's open ramps.
    const holes = (world.garage?.holes || []).map((h) => [h.reduce((a, p) => a + p[0] / h.length, 0),
      h.reduce((a, p) => a + p[1] / h.length, 0)]);
    ways = ways.filter((w) => !holes.some(([x, z]) => passesNear(w.p, x, z, OPENING)));
    this.world = world;
    this.ways = ways.filter((w) => RIDEABLE.has(w.t) && w.p.length >= 4);
    // Every vertex, by its coordinates, so riders can turn where ways meet.
    this.junctions = new Map();
    this.ways.forEach((w, wi) => {
      for (let i = 0; i < w.p.length; i += 2) {
        const key = `${w.p[i]},${w.p[i + 1]}`;
        if (!this.junctions.has(key)) this.junctions.set(key, []);
        this.junctions.get(key).push([wi, i / 2]);
      }
    });
    this.group = new THREE.Group();
    scene.add(this.group);
    this.riders = [];
    for (let i = 0; i < RIDERS; i++) {
      const scooter = i % 3 === 0;
      const mesh = riderMesh(scooter);
      this.group.add(mesh);
      this.riders.push({mesh, scooter, speed: scooter ? 5 + Math.random() : 6.5 + Math.random() * 2,
        way: 0, seg: 0, t: 0, dir: 1, x: 0, z: 0, heading: 0, down: 0, fall: 0, fallHeading: 0});
    }
    this.placed = false;
  }

  /**
   * Shows or hides every rider.
   * @param {boolean} visible
   */
  setVisible(visible) {
    this.group.visible = visible;
  }

  /**
   * Scatters every rider onto paths around a point.
   * @param {number} x
   * @param {number} z
   */
  scatter(x, z) {
    for (const r of this.riders) this.place(r, x, z, 0);
    this.placed = true;
  }

  /** Puts a rider on a random way at a fitting distance from (x, z). */
  place(r, x, z, minDistance) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const wi = Math.floor(Math.random() * this.ways.length);
      const p = this.ways[wi].p;
      const seg = Math.floor(Math.random() * (p.length / 2 - 1));
      const d = Math.hypot(p[seg * 2] - x, p[seg * 2 + 1] - z);
      if (d < minDistance || d > KEEP_WITHIN * 0.9) continue;
      Object.assign(r, {way: wi, seg, t: Math.random(), dir: Math.random() < 0.5 ? 1 : -1, down: 0, fall: 0});
      this.locate(r);
      return;
    }
  }

  /**
   * Moves riders along, keeps them near the player, and knocks over any a
   * kart drives into.
   * @param {number} dt
   * @param {!Object} focus The player's kart.
   * @param {!Array<!Object>} karts
   * @param {function(!Object, number, boolean, boolean)} onHit Called with a
   *     kart that hit a rider, the impact speed, whether the rider was on a
   *     scooter, and whether the kart, boosting, sent them flying.
   */
  update(dt, focus, karts, onHit) {
    if (!this.placed) this.scatter(focus.x, focus.z);
    for (const r of this.riders) {
      if (Math.hypot(r.x - focus.x, r.z - focus.z) > KEEP_WITHIN) {
        this.place(r, focus.x, focus.z, SPAWN_MIN);
        continue;
      }
      if (r.flung) {
        // Sent flying: tumbling up and away, then back in traffic elsewhere.
        const f = r.flung;
        f.t += dt;
        f.vy -= 22 * dt;
        r.x += f.vx * dt;
        r.z += f.vz * dt;
        f.y += f.vy * dt;
        f.spin += f.turn * dt;
        if (f.t > FLUNG_TIME) {
          r.flung = null;
          this.place(r, focus.x, focus.z, SPAWN_MIN);
          continue;
        }
        this.draw(r);
        continue;
      }
      if (r.down > 0) {
        r.down -= dt;
        r.fall = Math.min(1, r.fall + dt * 4);
        if (r.down <= 0) r.fall = 0;
      } else {
        this.ride(r, dt);
      }
      for (const k of karts) {
        // One in the garage is under the rider, not in the way.
        if (Math.abs(k.y - r.y) > CLEAR_OF) continue;
        const dx = r.x - k.x;
        const dz = r.z - k.z;
        if (r.down > 0 || dx * dx + dz * dz > (RADIUS + 1.1) ** 2) continue;
        const speed = k.speed;
        if (k.boosting) {
          r.flung = {t: 0, y: 0, vx: k.vx * 0.9, vy: 12 + Math.random() * 5, vz: k.vz * 0.9, spin: 0,
            turn: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 6)};
          onHit(k, speed, r.scooter, true);
          break;
        }
        r.down = DOWN_TIME;
        r.fallHeading = Math.atan2(dz, dx);
        // Knocked a little way along the hit.
        const push = Math.min(3, speed * 0.12);
        r.x += Math.cos(r.fallHeading) * push;
        r.z += Math.sin(r.fallHeading) * push;
        onHit(k, speed, r.scooter, false);
      }
      this.draw(r);
    }
  }

  /** Advances a rider along its way, turning at junctions and ends. */
  ride(r, dt) {
    let left = r.speed * dt;
    for (let guard = 0; left > 0 && guard < 8; guard++) {
      const p = this.ways[r.way].p;
      const ax = p[r.seg * 2];
      const az = p[r.seg * 2 + 1];
      const len = Math.hypot(p[r.seg * 2 + 2] - ax, p[r.seg * 2 + 3] - az) || 0.01;
      const room = (r.dir > 0 ? 1 - r.t : r.t) * len;
      if (left < room) {
        r.t += r.dir * left / len;
        left = 0;
        break;
      }
      left -= room;
      // At a vertex: maybe turn onto another way that meets here.
      const vertex = r.dir > 0 ? r.seg + 1 : r.seg;
      const options = (this.junctions.get(`${p[vertex * 2]},${p[vertex * 2 + 1]}`) || [])
          .filter(([wi]) => wi !== r.way);
      const last = p.length / 2 - 1;
      const atEnd = vertex === 0 || vertex === last;
      if (options.length && (atEnd || Math.random() < 0.35)) {
        const [wi, vi] = options[Math.floor(Math.random() * options.length)];
        const n = this.ways[wi].p.length / 2 - 1;
        const dir = vi === 0 ? 1 : vi === n ? -1 : (Math.random() < 0.5 ? 1 : -1);
        Object.assign(r, {way: wi, dir, seg: dir > 0 ? vi : vi - 1, t: dir > 0 ? 0 : 1});
      } else if (atEnd) {
        r.dir = -r.dir;
        r.t = r.dir > 0 ? 0 : 1;
        r.seg = Math.min(Math.max(vertex - (r.dir > 0 ? 0 : 1), 0), last - 1);
      } else {
        r.seg = r.dir > 0 ? r.seg + 1 : r.seg - 1;
        r.t = r.dir > 0 ? 0 : 1;
      }
    }
    this.locate(r);
  }

  /** Sets a rider's position and heading from its place on its way, keeping right. */
  locate(r) {
    const p = this.ways[r.way].p;
    const ax = p[r.seg * 2];
    const az = p[r.seg * 2 + 1];
    const bx = p[r.seg * 2 + 2];
    const bz = p[r.seg * 2 + 3];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const ux = (bx - ax) / len * r.dir;
    const uz = (bz - az) / len * r.dir;
    const keep = Math.min(1.2, this.ways[r.way].w * 0.25);
    r.x = ax + (bx - ax) * r.t - uz * keep;
    r.z = az + (bz - az) * r.t + ux * keep;
    const heading = Math.atan2(uz, ux);
    let turn = heading - r.heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    r.heading += turn * 0.25;
  }

  /** Moves a rider's model, toppled over if it was hit, tumbling if sent flying. */
  draw(r) {
    const m = r.mesh;
    r.y = this.world.heightAt(r.x, r.z);
    m.position.set(r.x, r.y + (r.flung?.y ?? 0), r.z);
    m.rotation.order = 'YXZ';
    if (r.flung) {
      m.rotation.x = r.flung.spin;
    } else if (r.down > 0) {
      m.rotation.y = -r.fallHeading;
      m.rotation.x = r.fall * Math.PI / 2 * 0.95;
    } else {
      m.rotation.y = -r.heading;
      m.rotation.x = 0;
    }
  }
}

/**
 * One rider and their ride, merged into a single vertex-colored mesh facing
 * +x: an e-bike with a seated rider, or a scooter with a standing one.
 * @param {boolean} scooter
 * @return {!THREE.Mesh}
 */
function riderMesh(scooter) {
  const parts = [];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const shirt = pick(SHIRTS);
  const skin = pick(SKIN);
  const helmet = pick(HELMETS);
  const part = (geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) => {
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    parts.push([geometry, new THREE.Color(color)]);
  };
  const dark = '#24262b';
  if (scooter) {
    part(new THREE.BoxGeometry(0.85, 0.07, 0.2), '#3b3f46', 0, 0.16, 0);
    part(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), dark, 0.42, 0.11, 0, Math.PI / 2);
    part(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), dark, -0.42, 0.11, 0, Math.PI / 2);
    part(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6), '#9aa1ab', 0.42, 0.65, 0, 0, 0, -0.12);
    part(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), dark, 0.48, 1.13, 0, Math.PI / 2);
    part(new THREE.CapsuleGeometry(0.09, 0.62, 4, 8), '#3b4a63', 0, 0.58, 0.1);
    part(new THREE.CapsuleGeometry(0.09, 0.62, 4, 8), '#3b4a63', 0, 0.58, -0.1);
    part(new THREE.CapsuleGeometry(0.19, 0.45, 4, 10), shirt, 0.04, 1.25, 0);
    part(new THREE.CapsuleGeometry(0.06, 0.45, 4, 8), shirt, 0.26, 1.28, 0.17, 0, 0, -1.1);
    part(new THREE.CapsuleGeometry(0.06, 0.45, 4, 8), shirt, 0.26, 1.28, -0.17, 0, 0, -1.1);
    part(new THREE.SphereGeometry(0.15, 12, 10), skin, 0.06, 1.72, 0);
    part(new THREE.SphereGeometry(0.165, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), helmet, 0.06, 1.75, 0);
  } else {
    for (const x of [0.55, -0.55]) {
      part(new THREE.TorusGeometry(0.33, 0.05, 6, 18), dark, x, 0.36, 0);
      part(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), '#9aa1ab', x, 0.36, 0, Math.PI / 2);
    }
    part(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 6), shirt === '#333a44' ? '#d8452b' : '#333a44', 0, 0.62, 0, 0, 0, Math.PI / 2 - 0.15);
    part(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6), '#333a44', -0.2, 0.58, 0, 0, 0, 0.5);
    part(new THREE.BoxGeometry(0.35, 0.12, 0.14), '#2b2b2b', -0.12, 0.45, 0);
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), dark, 0.48, 0.82, 0, 0, 0, -0.3);
    part(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), dark, 0.56, 1.06, 0, Math.PI / 2);
    part(new THREE.BoxGeometry(0.22, 0.06, 0.18), '#1c1c1c', -0.25, 0.95, 0);
    for (const z of [0.1, -0.1]) part(new THREE.CapsuleGeometry(0.08, 0.5, 4, 8), '#3b4a63', -0.05, 0.75, z, 0, 0, 0.9);
    part(new THREE.CapsuleGeometry(0.18, 0.42, 4, 10), shirt, -0.08, 1.33, 0, 0, 0, -0.45);
    for (const z of [0.17, -0.17]) part(new THREE.CapsuleGeometry(0.055, 0.45, 4, 8), shirt, 0.25, 1.22, z, 0, 0, -1.2);
    part(new THREE.SphereGeometry(0.15, 12, 10), skin, 0.16, 1.73, 0);
    part(new THREE.SphereGeometry(0.165, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), helmet, 0.16, 1.76, 0);
  }
  const pos = [];
  const normal = [];
  const color = [];
  for (const [g, c] of parts) {
    const flat = g.index ? g.toNonIndexed() : g;
    pos.push(...flat.attributes.position.array);
    normal.push(...flat.attributes.normal.array);
    for (let i = 0; i < flat.attributes.position.count; i++) color.push(c.r, c.g, c.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({vertexColors: true}));
}

/** @return {boolean} Whether a polyline of flat coordinates passes within reach of a point. */
function passesNear(p, x, z, reach) {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [dx, dz] = [p[i + 2] - p[i], p[i + 3] - p[i + 1]];
    const t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t) < reach) return true;
  }
  return false;
}
