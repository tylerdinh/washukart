/**
 * @fileoverview The map's area and its projection from latitude and
 * longitude to meters, shared by the scripts that bake map data.
 */

/** South, west, north, east. */
export const BBOX = [38.6400, -90.3180, 38.6520, -90.2995];

const LAT0 = (BBOX[0] + BBOX[2]) / 2;
const LON0 = (BBOX[1] + BBOX[3]) / 2;
const M_PER_LAT = 110540;
const M_PER_LON = 111320 * Math.cos(LAT0 * Math.PI / 180);

/** The map's center, [lat, lon]. */
export const ORIGIN = [LAT0, LON0];

/** @return {number} The value to a tenth of a meter. */
export function round(v) {
  return Math.round(v * 10) / 10;
}

/**
 * Projects a latitude and longitude to map meters: x east, z south.
 * @return {!Array<number>} [x, z]
 */
export function project(lat, lon) {
  return [round((lon - LON0) * M_PER_LON), round(-(lat - LAT0) * M_PER_LAT)];
}

/**
 * The inverse of project.
 * @return {!Array<number>} [lat, lon]
 */
export function unproject(x, z) {
  return [LAT0 - z / M_PER_LAT, LON0 + x / M_PER_LON];
}
