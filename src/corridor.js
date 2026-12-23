/**
 * @fileoverview A stretch of the race route with a floor of its own, under
 * the ground or indoors, and the strips of surface that line it: what the
 * garage and the pool are both built from.
 */

import * as THREE from 'three';

export class Corridor {
  /**
   * @param {!Object} track The route, from buildTrack.
   * @param {number} from The route sample it starts at.
   * @param {number} to The one it ends at.
   * @param {number} reach How far either side of the route it can matter, in meters.
   */
  constructor(track, from, to, reach) {
    this.track = track;
    this.from = from;
    /** How many samples it runs. */
    this.length = to - from;
    this.reach = reach;
    const xs = Array.from(track.x.slice(from, to + 1));
    const zs = Array.from(track.z.slice(from, to + 1));
    this.box = [Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach];
  }

  /**
   * Where a point is along it.
   * @param {number} x
   * @param {number} z
   * @return {?{s: number, side: number}} Samples from its start, and meters
   *     left of its middle; null out of its reach.
   */
  locate(x, z) {
    const [x0, z0, x1, z1] = this.box;
    if (!(x >= x0 && x <= x1 && z >= z0 && z <= z1)) return null;
    const t = this.track;
    let best = 0;
    let bestD = Infinity;
    for (let k = 0; k <= this.length; k++) {
      const d = (t.x[this.from + k] - x) ** 2 + (t.z[this.from + k] - z) ** 2;
      if (d < bestD) [best, bestD] = [k, d];
    }
    const i = this.from + best;
    const [dx, dz] = [x - t.x[i], z - t.z[i]];
    const s = best + (dx * t.tx[i] + dz * t.tz[i]) / t.step;
    const side = dx * t.tz[i] - dz * t.tx[i];
    return s < 0 || s > this.length || Math.abs(side) > this.reach ? null : {s, side};
  }

  /** @return {!Array<number>} The [x, z] s samples along and side meters left of the middle. */
  at(s, side) {
    const t = this.track;
    const k = Math.min(this.length, Math.max(0, s));
    const i = this.from + Math.min(this.length - 1, Math.floor(k));
    const f = this.from + k - i;
    const mix = (a) => a[i] + (a[i + 1] - a[i]) * f;
    return [mix(t.x) + mix(t.tz) * side, mix(t.z) - mix(t.tx) * side];
  }

  /**
   * A ribbon along it between two lines, each a side and a height that may
   * change along the way.
   * @param {number} s0
   * @param {number} s1
   * @param {function(number): !Array<number>} a [side, y] of one edge, s samples along.
   * @param {function(number): !Array<number>} b The other's.
   * @param {!THREE.Material} material
   * @param {number=} tile Meters per texture tile along it; across, the texture fits once.
   * @return {!THREE.Mesh}
   */
  strip(s0, s1, a, b, material, tile = 8) {
    const pos = [];
    const uv = [];
    const steps = Math.max(1, Math.round(s1 - s0));
    const corner = (line, s, v) => {
      const [side, y] = line(s);
      const [x, z] = this.at(s, side);
      return [x, y, z, s * this.track.step / tile, v];
    };
    for (let k = 0; k < steps; k++) {
      const [p, q] = [s0 + (s1 - s0) * k / steps, s0 + (s1 - s0) * (k + 1) / steps];
      const quad = [corner(a, p, 0), corner(a, q, 0), corner(b, q, 1), corner(b, p, 1)];
      for (const n of [0, 1, 2, 0, 2, 3]) {
        pos.push(...quad[n].slice(0, 3));
        uv.push(...quad[n].slice(3));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return new THREE.Mesh(g, material);
  }

  /**
   * Walls a line along it for collision.
   * @param {{add: function(number, number, number, number, number=, number=)}} walls
   * @param {number} s0
   * @param {number} s1
   * @param {number} side
   * @param {function(number): number} top The height each piece stops at, s samples along.
   * @param {function(number): number} foot The height each starts from.
   */
  wall(walls, s0, s1, side, top, foot) {
    for (let s = s0; s < s1; s += 2) {
      const e = Math.min(s1, s + 2);
      walls.add(...this.at(s, side), ...this.at(e, side), top((s + e) / 2), foot((s + e) / 2));
    }
  }
}

/**
 * @param {number} width
 * @param {number} height
 * @param {function(!CanvasRenderingContext2D)} paint
 * @return {!THREE.CanvasTexture} A repeating texture painted on a canvas.
 */
export function painted(width, height, paint) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  paint(c.getContext('2d'));
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
