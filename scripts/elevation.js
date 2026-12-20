/**
 * @fileoverview Builds src/terrain.json, the ground's height on a regular
 * grid over the map, from the USGS 3DEP 10 m elevation model through the
 * OpenTopoData API. Heights are meters above the lowest point.
 *
 * Usage: node scripts/elevation.js
 */

import {readFileSync, writeFileSync} from 'node:fs';
import {round, unproject} from './geo.js';

const ENDPOINT = 'https://api.opentopodata.org/v1/ned10m';
const SPACING = 16;
/** The API takes 100 points a request and one request a second. */
const BATCH = 100;

const campus = JSON.parse(readFileSync(new URL('../src/campus.json', import.meta.url), 'utf8'));
const [minX, minZ, maxX, maxZ] = campus.bounds;
const cols = Math.ceil((maxX - minX) / SPACING) + 1;
const rows = Math.ceil((maxZ - minZ) / SPACING) + 1;
const points = [];
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) points.push(unproject(minX + c * SPACING, minZ + r * SPACING));
}

const heights = [];
for (let i = 0; i < points.length; i += BATCH) {
  const locations = points.slice(i, i + BATCH).map(([lat, lon]) => `${lat.toFixed(6)},${lon.toFixed(6)}`).join('|');
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${ENDPOINT}?locations=${locations}`, {headers: {'User-Agent': 'campus-map-builder/1.0'}});
    if (res.ok) {
      const body = await res.json();
      heights.push(...body.results.map((r) => r.elevation));
      break;
    }
    if (attempt > 5) throw new Error(`OpenTopoData ${res.status}`);
    await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
  }
  process.stderr.write(`\r${Math.min(i + BATCH, points.length)} / ${points.length}`);
  await new Promise((r) => setTimeout(r, 1100));
}
const base = Math.min(...heights);
writeFileSync(new URL('../src/terrain.json', import.meta.url), JSON.stringify({
  attribution: 'Elevation: USGS 3DEP, via OpenTopoData',
  minX, minZ, spacing: SPACING, cols, rows, base: round(base),
  h: heights.map((h) => round(h - base)),
}));
console.error(`\n${cols} x ${rows} grid, ${round(Math.max(...heights) - base)} m of relief`);
