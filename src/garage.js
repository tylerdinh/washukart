/**
 * @fileoverview The East End garage under Tisch Park, driven through on the
 * Campus Loop by its two official entrances: down the ramp from Forest Park
 * Parkway at Hoyt Drive, through a hall of pillars and parked cars lit by the
 * park's round skylights, and up the ramp to Forsyth at Wrighton Way.
 */

import * as THREE from 'three';
import {Corridor, painted} from './corridor.js';
import {glowTexture} from './textures.js';
import {mulberry32} from './rng.js';

/** How far below the ground the floor lies, and how high the ceiling is over it, in meters. */
const DEPTH = 6.6;
const CEILING = 5;
/** How far through a ramp's descent the ceiling starts: the share of its length that ends at the portal. */
const PORTAL = 0.74;
/** Half the width of the ramps' cutting, of the drive between the pillars, and of the whole hall. */
const CUT = 6.6;
const DRIVE = 6.6;
const HALL = 13;
/** Samples between pillars, between parked cars, and between skylights. */
const PILLAR_EVERY = 4;
const CAR_EVERY = 1.7;
const LIGHT_EVERY = 11;
/** A body this far under the ground is in the garage, rather than on the lawn over it. */
const UNDER = 2;
/** How far from the route's middle a skylight on the lawn must be, in meters. */
const ROAD_ROOM = 11;
/** Height of the parapet round each ramp's cutting. */
const PARAPET = 0.9;

export class Garage {
  /**
   * @param {!Object} track The campus route.
   * @param {!Object} at The route's marks: where its way in starts and
   *     goes under, and where its way out comes up and ends.
   * @param {function(number, number): number} groundAt
   */
  constructor(track, at, groundAt) {
    const [from, to] = [at.garageIn, at.garageOut];
    this.line = new Corridor(track, from, to, HALL);
    this.groundAt = groundAt;
    const n = this.line.length;
    const ground = Array.from({length: n + 1}, (_, s) => groundAt(...this.line.at(s, 0)));
    // The floor follows the lay of the land, smoothed, so it's as deep everywhere.
    const smooth = ground.map((g, s) => {
      const reach = Math.min(12, s, n - s);
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += ground[s + k];
      return sum / (2 * reach + 1);
    });
    const [a, b] = [at.portalIn - from, at.portalOut - from];
    const down = (s) => {
      const u = Math.min(1, s / (a / PORTAL), (n - s) / ((n - b) / PORTAL));
      return u * u * (3 - 2 * u);
    };
    /** @type {!Array<number>} The floor's height at each sample along it. */
    this.floors = smooth.map((g, s) => g - DEPTH * down(s));
    /** The samples it's under the ground between. */
    this.roof = [a, b];
    /** @type {!Array<!Array<!Array<number>>>} The openings its ramps cut in the ground. */
    this.holes = [];
    for (const [s0, s1] of [[0, a], [b, n]]) {
      for (let s = s0; s < s1; s += 3) {
        const e = Math.min(s1, s + 3);
        this.holes.push([this.line.at(s, CUT), this.line.at(e, CUT), this.line.at(e, -CUT), this.line.at(s, -CUT)]);
      }
    }
    this.group = new THREE.Group();
  }

  /** @return {number} The floor's height s samples along. */
  floor(s) {
    const k = Math.min(this.floors.length - 2, Math.max(0, Math.floor(s)));
    return this.floors[k] + (this.floors[k + 1] - this.floors[k]) * (s - k);
  }

  /** @return {boolean} Whether it's under the ground s samples along. */
  covered(s) {
    return s > this.roof[0] && s < this.roof[1];
  }

  /**
   * @param {number} x
   * @param {number} z
   * @param {number} y The height of the body asking.
   * @return {?number} The floor's height, or null for a body not in it.
   */
  heightAt(x, z, y) {
    const at = this.line.locate(x, z);
    if (!at) return null;
    if (!this.covered(at.s)) return Math.abs(at.side) <= CUT ? this.floor(at.s) : null;
    return y < this.groundAt(x, z) - UNDER ? this.floor(at.s) : null;
  }

  /** @return {number} The ceiling's height over a body in it, or Infinity. */
  ceilingAt(x, z, y) {
    const at = this.line.locate(x, z);
    return at && this.covered(at.s) && y < this.groundAt(x, z) - UNDER ? this.floor(at.s) + CEILING : Infinity;
  }

  /**
   * Builds the model and its walls.
   * @param {!Object} walls Collision.
   */
  build(walls) {
    const {line} = this;
    const n = line.length;
    const [a, b] = this.roof;
    const add = (...meshes) => this.group.add(...meshes);
    const basic = (options) => new THREE.MeshBasicMaterial({side: THREE.DoubleSide, ...options});
    const floor = (s) => this.floor(s);
    const ground = (s, side) => this.groundAt(...line.at(s, side));

    add(line.strip(0, a, (s) => [CUT, floor(s)], (s) => [-CUT, floor(s)], basic({map: driveTexture()}), 9));
    add(line.strip(b, n, (s) => [CUT, floor(s)], (s) => [-CUT, floor(s)], basic({map: driveTexture()}), 9));
    add(line.strip(a, b, (s) => [HALL, floor(s)], (s) => [-HALL, floor(s)], basic({map: hallTexture()}), CAR_EVERY * 4));
    add(line.strip(a, b, (s) => [HALL, floor(s) + CEILING], (s) => [-HALL, floor(s) + CEILING],
        basic({map: ceilingTexture()}), 8));
    const wall = basic({map: wallTexture()});
    const concrete = new THREE.MeshLambertMaterial({color: '#c9c5bb', side: THREE.DoubleSide});
    for (const side of [-1, 1]) {
      add(line.strip(a, b, (s) => [HALL * side, floor(s)], (s) => [HALL * side, floor(s) + CEILING], wall, 8));
      line.wall(walls, a, b, (DRIVE + 0.2) * side, (s) => ground(s, 0) - UNDER, () => -Infinity);
      for (const [s0, s1] of [[0, a], [b, n]]) {
        const top = (s) => ground(s, CUT * side) + PARAPET;
        add(line.strip(s0, s1, (s) => [CUT * side, floor(s) - 0.2], (s) => [CUT * side, top(s)], concrete));
        add(line.strip(s0, s1, (s) => [(CUT + 0.35) * side, top(s) - PARAPET - 0.6], (s) => [(CUT + 0.35) * side, top(s)], concrete));
        add(line.strip(s0, s1, (s) => [CUT * side, top(s)], (s) => [(CUT + 0.35) * side, top(s)], concrete));
        line.wall(walls, s0, s1, CUT * side, (s) => top(s) + 1, () => -Infinity);
      }
    }
    for (const [s, way] of [[a, 1], [b, -1]]) this.portal(walls, s, way, concrete, wall);
    this.pillars(a, b);
    this.parkCars(a, b);
    this.lights(a, b);
  }

  /** Adds the wall over and beside a way into the hall, with its name on, and the parapet above it. */
  portal(walls, s, way, concrete, wall) {
    const {line} = this;
    const [y, side] = [this.floor(s), CUT];
    const top = this.groundAt(...line.at(s, 0)) + PARAPET;
    const across = (l0, l1, y0, y1, material, back = 0) => {
      const [p, q] = [line.at(s + back, l0), line.at(s + back, l1)];
      const g = new THREE.BufferGeometry().setFromPoints([[p, y0], [q, y0], [q, y1], [p, y0], [q, y1], [p, y1]]
          .map(([[x, z], h]) => new THREE.Vector3(x, h, z)));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
      g.computeVertexNormals();
      this.group.add(new THREE.Mesh(g, material));
    };
    across(-side - 0.35, side + 0.35, y + CEILING - 0.05, top, concrete);
    across(-side - 0.35, side + 0.35, top - PARAPET - 0.6, top, concrete, way * 0.2);
    across(-HALL, -side, y, y + CEILING, wall);
    across(side, HALL, y, y + CEILING, wall);
    const lintel = new THREE.MeshBasicMaterial({map: signTexture(way > 0 ? 'EAST END GARAGE' : 'EXIT  WRIGHTON WAY'),
      side: THREE.DoubleSide});
    // Read from outside on the way in, and from inside on the way out.
    const [l0, l1] = [4.2, -4.2];
    across(l0, l1, y + CEILING - 0.95, y + CEILING - 0.05, lintel, -0.12);
    walls.add(...line.at(s, side), ...line.at(s, -side), top + 1, top - PARAPET - UNDER);
  }

  /** Lines the drive with pillars, striped at bumper height. */
  pillars(a, b) {
    const spots = [];
    for (let s = a + 2; s < b - 1; s += PILLAR_EVERY) spots.push([s, DRIVE + 0.55], [s, -DRIVE - 0.55]);
    const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, CEILING, 0.7),
        new THREE.MeshBasicMaterial({map: pillarTexture()}), spots.length);
    const m = new THREE.Matrix4();
    spots.forEach(([s, side], n) => {
      const [x, z] = this.line.at(s, side);
      const i = this.line.from + Math.round(s);
      m.makeRotationY(-Math.atan2(this.line.track.tz[i], this.line.track.tx[i]));
      m.setPosition(x, this.floor(s) + CEILING / 2, z);
      post.setMatrixAt(n, m);
    });
    this.group.add(post);
  }

  /** Parks cars nose in along both walls, with a few bays left empty. */
  parkCars(a, b) {
    const rng = mulberry32(790);
    const colors = ['#8c1f28', '#e8e8e6', '#2b3b52', '#6f757c', '#1d1f22', '#b9bdc2', '#2f5d46', '#c08a2e'];
    const spots = [];
    for (let s = a + 3; s < b - 3; s += CAR_EVERY) {
      for (const side of [-1, 1]) if (rng() < 0.72) spots.push([s, side, colors[Math.floor(rng() * colors.length)]]);
    }
    const parts = [[new THREE.BoxGeometry(4.2, 0.7, 1.75), 0.62, true], [new THREE.BoxGeometry(2.2, 0.6, 1.55), 1.25, false],
      [new THREE.BoxGeometry(4.3, 0.3, 1.5), 0.25, false]];
    const m = new THREE.Matrix4();
    for (const [geometry, y, tinted] of parts) {
      const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({color: tinted ? '#ffffff' : '#15181d'}), spots.length);
      spots.forEach(([s, side, color], n) => {
        const [x, z] = this.line.at(s, side * (HALL - 2.7));
        const i = this.line.from + Math.round(s);
        m.makeRotationY(-Math.atan2(this.line.track.tz[i], this.line.track.tx[i]) + Math.PI / 2);
        m.setPosition(x, this.floor(s) + y, z);
        mesh.setMatrixAt(n, m);
        if (tinted) mesh.setColorAt(n, new THREE.Color(color));
      });
      this.group.add(mesh);
    }
  }

  /** @return {boolean} Whether the route passes over a point on the lawn above. */
  underRoad(x, z) {
    const t = this.line.track;
    const {from, length} = this.line;
    for (let i = 0; i < t.count; i++) {
      if ((i < from || i > from + length) && Math.hypot(t.x[i] - x, t.z[i] - z) < ROAD_ROOM) return true;
    }
    return false;
  }

  /** The park's round skylights: bright in the ceiling, with a shaft of daylight under each, and glass on the lawn above. */
  lights(a, b) {
    const sky = new THREE.MeshBasicMaterial({color: '#e9f6ff'});
    const rim = new THREE.MeshLambertMaterial({color: '#d9d5ca'});
    const shaft = new THREE.MeshBasicMaterial({map: shaftTexture(), color: '#cfe9ff', transparent: true, opacity: 0.16, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide});
    const pool = new THREE.MeshBasicMaterial({map: glowTexture(), color: '#bfe2ff', transparent: true, opacity: 0.5,
      depthWrite: false, blending: THREE.AdditiveBlending});
    const add = (geometry, material, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
    };
    const disc = new THREE.CircleGeometry(1.9, 24);
    for (let s = a + 6; s < b - 4; s += LIGHT_EVERY) {
      const [x, z] = this.line.at(s, 0);
      const [y, lawn] = [this.floor(s), this.groundAt(x, z)];
      add(disc.clone().rotateX(Math.PI / 2), sky, x, y + CEILING - 0.03, z);
      add(new THREE.CylinderGeometry(1.9, 3, CEILING, 20, 1, true), shaft, x, y + CEILING / 2, z);
      add(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), pool, x, y + 0.05, z);
      if (this.underRoad(x, z)) continue;
      add(new THREE.CylinderGeometry(2.1, 2.1, 0.3, 24), rim, x, lawn, z);
      add(disc.clone().rotateX(-Math.PI / 2), sky, x, lawn + 0.17, z);
    }
  }
}

/** @return {!THREE.CanvasTexture} Light fading out down a shaft. */
function shaftTexture() {
  return painted(4, 64, (g) => {
    const fill = g.createLinearGradient(0, 0, 0, 64);
    fill.addColorStop(0, '#8a8a8a');
    fill.addColorStop(0.55, '#262626');
    fill.addColorStop(1, '#000000');
    g.fillStyle = fill;
    g.fillRect(0, 0, 4, 64);
  });
}

/** @return {!THREE.CanvasTexture} A ramp's ribbed concrete, with arrows pointing along u and yellow edges. */
function driveTexture() {
  return painted(256, 256, (g) => {
    g.fillStyle = '#6d7078';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let x = 0; x < 256; x += 16) g.fillRect(x, 0, 5, 256);
    g.fillStyle = '#f2c230';
    g.fillRect(0, 8, 256, 7);
    g.fillRect(0, 241, 256, 7);
    arrow(g, 128);
  });
}

/** Paints an arrow along u, its middle at v. */
function arrow(g, v) {
  g.fillStyle = 'rgba(255, 255, 255, 0.85)';
  g.fillRect(60, v - 5, 90, 10);
  g.beginPath();
  g.moveTo(150, v - 20);
  g.lineTo(196, v);
  g.lineTo(150, v + 20);
  g.fill();
}

/** @return {!THREE.CanvasTexture} The hall's floor: the drive down the middle, with parking bays each side. */
function hallTexture() {
  return painted(256, 512, (g) => {
    g.fillStyle = '#4c4f57';
    g.fillRect(0, 0, 256, 512);
    g.fillStyle = '#5b5f69';
    const edge = 512 * (HALL - DRIVE) / (2 * HALL);
    g.fillRect(0, edge, 256, 512 - 2 * edge);
    g.fillStyle = '#f2c230';
    g.fillRect(0, edge, 256, 4);
    g.fillRect(0, 512 - edge - 4, 256, 4);
    g.fillStyle = '#dfe3e8';
    for (let x = 0; x < 256; x += 128) {
      g.fillRect(x, 0, 4, edge - 14);
      g.fillRect(x, 512 - edge + 14, 4, edge - 14);
    }
    arrow(g, 256);
  });
}

/** @return {!THREE.CanvasTexture} Ribbed concrete with a line of strip lights each side of the drive. */
function ceilingTexture() {
  return painted(128, 256, (g) => {
    g.fillStyle = '#3e4149';
    g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#33363d';
    for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 12, 256);
    g.fillStyle = '#fff6da';
    for (const v of [78, 172]) g.fillRect(18, v, 76, 5);
  });
}

/** @return {!THREE.CanvasTexture} Painted concrete, WashU red below and pale above. */
function wallTexture() {
  return painted(128, 128, (g) => {
    g.fillStyle = '#7d8088';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#a51417';
    g.fillRect(0, 84, 128, 24);
    g.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let x = 0; x < 128; x += 64) g.fillRect(x, 0, 2, 128);
    g.fillRect(0, 118, 128, 10);
  });
}

/** @return {!THREE.CanvasTexture} A pillar, with hazard stripes at bumper height. */
function pillarTexture() {
  return painted(64, 256, (g) => {
    g.fillStyle = '#b3b5ba';
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = '#f2c230';
    g.fillRect(0, 186, 64, 50);
    g.fillStyle = '#1b1b1d';
    for (let k = -50; k < 64; k += 28) {
      g.beginPath();
      g.moveTo(k, 236);
      g.lineTo(k + 14, 236);
      g.lineTo(k + 64, 186);
      g.lineTo(k + 50, 186);
      g.fill();
    }
  });
}

/** @return {!THREE.CanvasTexture} A lit sign over the way in or out. */
function signTexture(text) {
  return painted(1024, 110, (g) => {
    g.fillStyle = '#0f3d2a';
    g.fillRect(0, 0, 1024, 110);
    g.fillStyle = '#ffffff';
    g.font = 'italic 900 78px Saira, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 512, 60);
  });
}
