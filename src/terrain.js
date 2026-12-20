/**
 * @fileoverview The ground's height anywhere on the map, interpolated from
 * the elevation grid in src/terrain.json.
 */

export class Terrain {
  /**
   * @param {{minX: number, minZ: number, spacing: number, cols: number,
   *     rows: number, h: !Array<number>}} data
   */
  constructor(data) {
    this.minX = data.minX;
    this.minZ = data.minZ;
    this.spacing = data.spacing;
    this.cols = data.cols;
    this.rows = data.rows;
    this.h = Float32Array.from(data.h);
  }

  /**
   * Height in meters, bilinear between grid points and held level past the
   * grid's edge.
   * @param {number} x
   * @param {number} z
   * @return {number}
   */
  heightAt(x, z) {
    const gx = Math.min(Math.max((x - this.minX) / this.spacing, 0), this.cols - 1.001);
    const gz = Math.min(Math.max((z - this.minZ) / this.spacing, 0), this.rows - 1.001);
    const c = Math.floor(gx);
    const r = Math.floor(gz);
    const fx = gx - c;
    const fz = gz - r;
    const i = r * this.cols + c;
    const top = this.h[i] + (this.h[i + 1] - this.h[i]) * fx;
    const bottom = this.h[i + this.cols] + (this.h[i + this.cols + 1] - this.h[i + this.cols]) * fx;
    return top + (bottom - top) * fz;
  }

  /**
   * The ground's rise per meter in a direction.
   * @param {number} x
   * @param {number} z
   * @param {number} dx Unit direction.
   * @param {number} dz
   * @return {number}
   */
  slope(x, z, dx, dz) {
    return (this.heightAt(x + dx, z + dz) - this.heightAt(x - dx, z - dz)) / 2;
  }
}
