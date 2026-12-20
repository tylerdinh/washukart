/**
 * @fileoverview Builds src/campus.json, the drivable map, from OpenStreetMap:
 * building footprints, roads and paths, lawns and other ground areas, and
 * trees around the Danforth Campus and the South 40. Coordinates are meters
 * east (x) and south (z) of the map's center, so north is -z as in three.js.
 *
 * Map data (c) OpenStreetMap contributors, under the ODbL.
 *
 * Usage: node scripts/osm.js [raw.json ...]
 *   With paths, reads saved Overpass responses instead of fetching one.
 */

import {readFileSync, writeFileSync} from 'node:fs';
import {BBOX, ORIGIN, project, round} from './geo.js';

const ENDPOINT = 'https://overpass-api.de/api/interpreter';

const QUERY = `[out:json][timeout:90];
(
  way["building"](${BBOX});
  relation["building"](${BBOX});
  way["highway"](${BBOX});
  way["leisure"](${BBOX});
  way["landuse"](${BBOX});
  way["natural"](${BBOX});
  way["amenity"="parking"](${BBOX});
  node["natural"="tree"](${BBOX});
  node["tourism"="artwork"](${BBOX});
  node["historic"="memorial"](${BBOX});
  node["amenity"~"^(fountain|bench)$"](${BBOX});
  way["amenity"="fountain"](${BBOX});
  node["man_made"="tower"](${BBOX});
  node["highway"="street_lamp"](${BBOX});
);
out geom;`;

/** Ground areas worth drawing, by the tag that marks them. */
const AREA_KINDS = {
  'landuse=grass': 'grass',
  'landuse=recreation_ground': 'grass',
  'landuse=flowerbed': 'garden',
  'leisure=garden': 'garden',
  'leisure=park': 'grass',
  'leisure=pitch': 'pitch',
  'leisure=track': 'track',
  'leisure=playground': 'sand',
  'leisure=swimming_pool': 'water',
  'leisure=outdoor_seating': 'plaza',
  'natural=scrub': 'scrub',
  'natural=shrubbery': 'scrub',
  'natural=grassland': 'grass',
  'natural=sand': 'sand',
  'natural=water': 'water',
  'natural=wood': 'wood',
  'landuse=forest': 'wood',
  'amenity=parking': 'parking',
  'highway=pedestrian': 'plaza',
};

/** Line widths in meters, by highway type. */
const ROAD_WIDTHS = {
  primary: 14, primary_link: 8, secondary: 12, secondary_link: 7, tertiary: 10,
  unclassified: 8, residential: 8, service: 5, pedestrian: 6,
  footway: 3, cycleway: 3, path: 2.5, steps: 3, corridor: 3,
};

/** Fallback heights in meters when a building has no level count. */
const HEIGHTS = {
  university: 16, dormitory: 14, apartments: 12, school: 10, church: 14,
  detached: 8, house: 8, residential: 9, garage: 3.5, parking: 11,
  grandstand: 6, shed: 3, commercial: 8, retail: 6, service: 5,
};

/**
 * Projects a geometry and drops points within half a meter of the last kept
 * one, flattened to [x0, z0, x1, z1, ...].
 * @param {!Array<{lat: number, lon: number}>} geometry
 * @param {boolean} closed Whether the last point repeats the first.
 * @return {!Array<number>}
 */
function flatten(geometry, closed) {
  const out = [];
  const pts = closed ? geometry.slice(0, -1) : geometry;
  for (const g of pts) {
    const [x, z] = project(g.lat, g.lon);
    const n = out.length;
    if (n && Math.hypot(x - out[n - 2], z - out[n - 1]) < 0.5) continue;
    out.push(x, z);
  }
  return out;
}

/**
 * Joins a multipolygon's outer member ways into closed rings.
 * @param {!Object} relation
 * @return {!Array<!Array<{lat: number, lon: number}>>}
 */
function outerRings(relation) {
  const parts = relation.members.filter((m) => m.role === 'outer' && m.geometry).map((m) => m.geometry.slice());
  const rings = [];
  const same = (a, b) => a.lat === b.lat && a.lon === b.lon;
  while (parts.length) {
    let ring = parts.shift();
    let grown = true;
    while (!same(ring[0], ring[ring.length - 1]) && grown) {
      grown = false;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const end = ring[ring.length - 1];
        if (same(p[0], end)) ring = ring.concat(p.slice(1));
        else if (same(p[p.length - 1], end)) ring = ring.concat(p.slice(0, -1).reverse());
        else continue;
        parts.splice(i, 1);
        grown = true;
        break;
      }
    }
    if (same(ring[0], ring[ring.length - 1])) rings.push(ring);
  }
  return rings;
}

/** @return {number} A building's height in meters. */
function buildingHeight(tags) {
  const levels = parseFloat(tags['building:levels']);
  if (levels > 0) return round(levels * 3.6 + 1.5);
  if (tags.building in HEIGHTS) return HEIGHTS[tags.building];
  return tags.name ? 14 : 9;
}

/** Fetches the Overpass response, backing off while the server is busy. */
async function fetchRaw() {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'campus-map-builder/1.0'},
      body: new URLSearchParams({data: QUERY}),
    });
    if (res.ok) return res.json();
    console.error(`Overpass ${res.status}; retrying`);
    await new Promise((r) => setTimeout(r, 15000 * 2 ** attempt));
  }
  throw new Error('Overpass kept failing');
}

const files = process.argv.slice(2);
const raw = files.length ?
  {elements: files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')).elements)} : await fetchRaw();

const buildings = [];
const ways = [];
const areas = [];
const trees = [];
const lamps = [];
const benches = [];
/** Statues, sculptures, fountains and towers, by name or kind. */
const features = [];
const seen = new Set();

for (const e of raw.elements) {
  const tags = e.tags || {};
  if (seen.has(`${e.type}${e.id}`)) continue;
  seen.add(`${e.type}${e.id}`);
  if (e.type === 'node') {
    const at = project(e.lat, e.lon);
    if (tags.natural === 'tree') trees.push(...at);
    else if (tags.highway === 'street_lamp') lamps.push(...at);
    else if (tags.amenity === 'bench') benches.push(...at);
    else {
      const kind = tags.amenity === 'fountain' ? 'fountain' : tags.man_made === 'tower' ? `tower:${tags['tower:type'] || ''}` :
        tags.tourism === 'artwork' ? 'artwork' : tags.historic === 'memorial' && tags.memorial !== 'plaque' ? 'memorial' : null;
      if (kind) features.push({k: kind, n: tags.name || '', at});
    }
    continue;
  }
  if (tags.amenity === 'fountain' && e.geometry) {
    features.push({k: 'fountain', n: tags.name || '', p: flatten(e.geometry, true)});
    continue;
  }
  if (tags.building) {
    // Canopies and shelters have nothing to drive into.
    if (['roof', 'construction'].includes(tags.building)) continue;
    const rings = e.type === 'relation' ? outerRings(e) : [e.geometry];
    for (const ring of rings) {
      const p = flatten(ring, true);
      if (p.length < 6) continue;
      const b = {k: tags.building, h: buildingHeight(tags), p};
      if (tags.name) b.n = tags.name;
      buildings.push(b);
    }
    continue;
  }
  if (e.type !== 'way') continue;
  const closed = e.geometry.length > 3 && e.geometry[0].lat === e.geometry.at(-1).lat &&
      e.geometry[0].lon === e.geometry.at(-1).lon;
  const areaKey = Object.keys(AREA_KINDS).find((k) => {
    const [key, value] = k.split('=');
    return tags[key] === value;
  });
  if (areaKey && closed && (tags.highway !== 'pedestrian' || tags.area === 'yes')) {
    areas.push({t: AREA_KINDS[areaKey], p: flatten(e.geometry, true)});
    continue;
  }
  if (tags.highway in ROAD_WIDTHS) {
    // Tunnels run underground, except passages through buildings.
    if (tags.tunnel && tags.tunnel !== 'building_passage') continue;
    if (Number(tags.layer) < 0) continue;
    const w = {t: tags.highway, w: ROAD_WIDTHS[tags.highway], p: flatten(e.geometry, false)};
    if (tags.tunnel === 'building_passage') w.passage = 1;
    if (tags.name) w.n = tags.name;
    if (w.p.length >= 4) ways.push(w);
  }
}

const [minX, minZ] = project(BBOX[2], BBOX[1]);
const [maxX, maxZ] = project(BBOX[0], BBOX[3]);
const campus = {
  attribution: '© OpenStreetMap contributors',
  origin: ORIGIN,
  bounds: [minX, minZ, maxX, maxZ],
  buildings, ways, areas, trees, lamps, benches, features,
};
writeFileSync(new URL('../src/campus.json', import.meta.url), JSON.stringify(campus));
console.log(`${buildings.length} buildings, ${ways.length} ways, ${areas.length} areas, ${trees.length / 2} trees, ` +
    `${lamps.length / 2} lamps, ${benches.length / 2} benches, ${features.length} features`);
