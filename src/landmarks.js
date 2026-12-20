/**
 * @fileoverview The campus's landmarks and street furniture, placed where
 * OpenStreetMap maps them: sculptures (the bronze "Bunny", George
 * Washington, the Calder), the Olympic Rings, the South 40 clock tower and
 * Brookings's clock (both on St. Louis time), fountains, Francis Field's
 * light towers, lamp posts and benches.
 */

import * as THREE from 'three';
import {BROOKINGS_TOWER} from './buildings.js';
import {glowTexture} from './textures.js';

const BRONZE = () => new THREE.MeshPhongMaterial({color: '#6e5233', shininess: 70, specular: '#c9a26b'});
const GRANITE = () => new THREE.MeshLambertMaterial({color: '#94604f'});
const LIMESTONE = () => new THREE.MeshLambertMaterial({color: '#e3d9c4'});
const STEEL = () => new THREE.MeshPhongMaterial({color: '#c4c9cf', shininess: 120, specular: '#ffffff'});

/**
 * Builds the landmarks and registers the solid ones as obstacles.
 * @param {!Object} campus Parsed campus.json.
 * @param {function(number, number): number} heightAt
 * @param {{addPoint: function(number, number, number)}} obstacles
 * @param {function(!Array<!Array<!Array<number>>>, number, boolean=): !THREE.BufferGeometry} layOn
 *     Lays flat polygons of corners [x, z, u, v] on the ground, and over stair treads unless told not to.
 * @return {{group: !THREE.Group, update: function(number)}}
 */
export function buildLandmarks(campus, heightAt, obstacles, layOn) {
  const group = new THREE.Group();
  const animated = [];
  const place = (object, x, z, yaw = 0, radius = 0) => {
    object.position.set(x, heightAt(x, z), z);
    object.rotation.y = yaw;
    group.add(object);
    if (radius) obstacles.addPoint(x, z, radius);
    return object;
  };
  const named = (name) => campus.features.find((f) => f.n === name);

  for (const f of campus.features) {
    if (!f.at) continue;
    const [x, z] = f.at;
    if (f.n === 'Thinker on a Rock') place(thinkerHare(), x, z, Math.PI * 0.5, 1.8);
    else if (f.n.startsWith('George Washington') || f.n.startsWith('Robert Burns')) place(statue(), x, z, Math.PI / 2, 1.0);
    // Facing south, down Olympian Way.
    else if (f.n === 'Olympic Rings') place(olympicRings(), x, z, Math.PI / 2, 2.2);
    else if (f.n === 'Five Rudders') place(calder(), x, z, 0.6, 1.2);
    else if (f.n === 'The Shade') place(statue(true), x, z, -0.5, 0.8);
    else if (f.n === 'Bisected Circle') place(glassPavilion(), x, z, 0, 2.6);
    else if (f.n === 'Weather Field No. 2') animated.push(place(weatherField(), x, z));
    else if (f.n === 'Swamp Creature Friends') place(swampCreatures(), x, z, 0, 1.4);
    else if (f.k === 'tower:clock') {
      const tower = clockTower();
      place(tower, x, z, 0, 0.6);
      animated.push(tower);
    } else if (f.k === 'fountain') {
      const fountain = roundFountain();
      place(fountain, x, z, 0, 2.3);
      animated.push(fountain);
    } else if (f.k === 'artwork' && Math.abs(x + 476) < 3 && Math.abs(z + 327) < 3) {
      // By Francis Gym: Richard Duhme's bronze "The Bears".
      place(bearStatue(), x, z, Math.PI / 2, 1.3);
    } else if (f.k === 'artwork') {
      place(abstractSculpture(f.n.length + Math.round(x)), x, z, x * 0.1, 1.0);
    }
  }
  for (const f of campus.features) {
    if (f.p) {
      const fountain = shapedFountain(f.p, heightAt);
      group.add(fountain);
      animated.push(fountain);
    }
  }

  const brookings = campus.buildings.find((b) => b.n === 'Brookings Hall');
  if (brookings) {
    let base = Infinity;
    for (let i = 0; i < brookings.p.length; i += 2) base = Math.min(base, heightAt(brookings.p[i], brookings.p[i + 1]));
    // On the tower's west face, over the quad, as on the real one.
    const clock = clockFace(2.1);
    clock.position.set(BROOKINGS_TOWER.x - BROOKINGS_TOWER.hx - 0.08, base - 0.5 + 21, BROOKINGS_TOWER.z);
    clock.rotation.y = -Math.PI / 2;
    group.add(clock);
    animated.push(clock);
  }
  const disc = [];
  for (let k = 0; k < 40; k++) {
    const a = k / 40 * Math.PI * 2;
    disc.push([352 + Math.cos(a) * 2.45, -221.5 + Math.sin(a) * 2.45, (1 + Math.cos(a)) / 2, (1 - Math.sin(a)) / 2]);
  }
  // Above the paths it sits among, and just under the steps that start on it.
  group.add(new THREE.Mesh(layOn([disc], 0.085, false),
      new THREE.MeshLambertMaterial({map: medallionTexture(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8})));

  const field = francisField(campus.areas);
  if (field) {
    for (const [x, z] of field) place(lightTower(), x, z, Math.atan2(z - field.cz, x - field.cx), 0.5);
  }

  group.add(lampPosts(campus.lamps, heightAt));
  group.add(benches(campus.benches, campus.ways, heightAt));

  return {
    group,
    update(time) {
      for (const a of animated) a.userData.update?.(time);
    },
  };
}

/** Builds a mesh and positions it in one call. */
function part(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
}

/**
 * Barry Flanagan's "Thinker on a Rock": a 3.3 m bronze hare sitting on a
 * rock, chin on paw, in the pose of Rodin's Thinker. Faces +x.
 * @return {!THREE.Group}
 */
function thinkerHare() {
  const g = new THREE.Group();
  const bronze = BRONZE();
  const rock = part(new THREE.DodecahedronGeometry(1.0, 0), new THREE.MeshLambertMaterial({color: '#5d5048', flatShading: true}), 0, 0.55, 0);
  rock.scale.set(1.2, 0.75, 1.0);
  g.add(rock);
  const body = part(new THREE.SphereGeometry(0.55, 18, 14), bronze, 0.05, 1.55, 0);
  body.scale.set(0.85, 1.25, 0.75);
  body.rotation.z = -0.35;
  g.add(body);
  for (const z of [0.28, -0.28]) {
    const thigh = part(new THREE.CapsuleGeometry(0.2, 0.55, 4, 10), bronze, 0.35, 1.2, z);
    thigh.rotation.z = Math.PI / 2 - 0.2;
    g.add(thigh);
    g.add(part(new THREE.CapsuleGeometry(0.15, 0.7, 4, 10), bronze, 0.72, 0.95, z));
    const foot = part(new THREE.SphereGeometry(0.16, 10, 8), bronze, 0.85, 0.62, z);
    foot.scale.set(1.8, 0.6, 1);
    g.add(foot);
  }
  // The thinking arm: elbow on the knee, paw under the chin.
  const arm = part(new THREE.CapsuleGeometry(0.12, 0.6, 4, 10), bronze, 0.55, 1.65, 0.22);
  arm.rotation.z = 0.25;
  g.add(arm);
  const other = part(new THREE.CapsuleGeometry(0.12, 0.6, 4, 10), bronze, 0.45, 1.5, -0.3);
  other.rotation.z = -0.9;
  g.add(other);
  const head = new THREE.Group();
  head.position.set(0.55, 2.2, 0);
  head.rotation.z = -0.35;
  g.add(head);
  const skull = part(new THREE.SphereGeometry(0.3, 18, 14), bronze);
  skull.scale.set(1.35, 0.9, 0.85);
  head.add(skull);
  for (const z of [0.12, -0.12]) {
    const ear = part(new THREE.CapsuleGeometry(0.09, 1.0, 4, 10), bronze, -0.25, 0.75, z);
    ear.rotation.z = 0.35;
    ear.rotation.x = Math.sign(z) * 0.12;
    ear.scale.set(1, 1, 0.5);
    head.add(ear);
  }
  return g;
}

/**
 * A bronze figure on a granite pedestal: a standing man in a long coat, or,
 * bowed, Rodin's "The Shade".
 * @param {boolean=} bowed
 * @return {!THREE.Group}
 */
function statue(bowed = false) {
  const g = new THREE.Group();
  const bronze = BRONZE();
  g.add(part(new THREE.BoxGeometry(1.3, 1.6, 1.3), GRANITE(), 0, 0.8, 0));
  g.add(part(new THREE.BoxGeometry(1.5, 0.15, 1.5), LIMESTONE(), 0, 1.65, 0));
  const figure = new THREE.Group();
  figure.position.y = 1.7;
  g.add(figure);
  for (const z of [0.12, -0.12]) figure.add(part(new THREE.CapsuleGeometry(0.1, 0.7, 4, 8), bronze, 0, 0.45, z));
  figure.add(part(new THREE.CylinderGeometry(0.24, 0.36, 0.9, 12), bronze, 0, 1.15, 0));
  figure.add(part(new THREE.CapsuleGeometry(0.22, 0.25, 4, 10), bronze, 0, 1.65, 0));
  for (const z of [0.3, -0.3]) {
    const arm = part(new THREE.CapsuleGeometry(0.075, 0.6, 4, 8), bronze, 0.05, 1.45, z);
    arm.rotation.x = Math.sign(z) * (bowed ? 0.6 : 0.12);
    figure.add(arm);
  }
  const head = part(new THREE.SphereGeometry(0.14, 14, 10), bronze, bowed ? 0.18 : 0, bowed ? 1.92 : 2.03, 0);
  figure.add(head);
  if (bowed) figure.rotation.z = -0.25;
  return g;
}

/** @return {!THREE.Group} A bronze bear, standing on a granite plinth. */
function bearStatue() {
  const g = new THREE.Group();
  const bronze = BRONZE();
  g.add(part(new THREE.BoxGeometry(2.2, 0.8, 1.6), GRANITE(), 0, 0.4, 0));
  const body = part(new THREE.SphereGeometry(0.75, 18, 14), bronze, 0, 1.75, 0);
  body.scale.set(1.5, 0.95, 0.85);
  g.add(body);
  for (const [x, z] of [[0.7, 0.35], [0.7, -0.35], [-0.7, 0.35], [-0.7, -0.35]]) {
    g.add(part(new THREE.CapsuleGeometry(0.2, 0.55, 4, 10), bronze, x, 1.15, z));
  }
  const head = part(new THREE.SphereGeometry(0.42, 18, 14), bronze, 1.3, 2.05, 0);
  g.add(head);
  const snout = part(new THREE.SphereGeometry(0.2, 12, 10), bronze, 1.68, 1.95, 0);
  snout.scale.set(1.3, 0.8, 0.9);
  g.add(snout);
  for (const z of [0.26, -0.26]) g.add(part(new THREE.SphereGeometry(0.13, 10, 8), bronze, 1.2, 2.42, z));
  return g;
}

/**
 * The Olympic Rings on a three-step granite podium, for the 1904 Games
 * held at Francis Field.
 * @return {!THREE.Group}
 */
function olympicRings() {
  const g = new THREE.Group();
  const granite = GRANITE();
  [[4.6, 0.5], [3.4, 1.0], [2.2, 1.5]].forEach(([w, h]) => g.add(part(new THREE.BoxGeometry(1.4, h, w), granite, 0, h / 2, 0)));
  const colors = ['#0081c8', '#000000', '#ee334e', '#fcb131', '#00a651'];
  const spots = [[-1.9, 3.6], [0, 3.6], [1.9, 3.6], [-0.95, 2.75], [0.95, 2.75]];
  spots.forEach(([z, y], i) => {
    const ring = part(new THREE.TorusGeometry(0.85, 0.09, 8, 36),
        new THREE.MeshPhongMaterial({color: colors[i], shininess: 110, specular: '#ffffff'}), 0, y, z);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
  });
  g.add(part(new THREE.BoxGeometry(0.2, 1.2, 0.2), STEEL(), 0, 2.0, 0));
  return g;
}

/** @return {!THREE.Group} Calder's "Five Rudders": black and red plates on a tripod. */
function calder() {
  const g = new THREE.Group();
  const black = new THREE.MeshPhongMaterial({color: '#16161a', shininess: 40, side: THREE.DoubleSide});
  const red = new THREE.MeshPhongMaterial({color: '#c4281c', shininess: 40, side: THREE.DoubleSide});
  for (const a of [0, 2.1, 4.2]) {
    const leg = part(new THREE.BoxGeometry(0.08, 2.6, 0.9), black, Math.cos(a) * 0.7, 1.2, Math.sin(a) * 0.7);
    leg.rotation.y = -a;
    leg.rotation.z = Math.cos(a) * 0.35;
    leg.rotation.x = -Math.sin(a) * 0.35;
    g.add(leg);
  }
  [[0, 2.6, 0, 1.3], [0.8, 3.0, 0.4, 0.8], [-0.7, 2.9, -0.5, 0.9], [0.3, 3.3, -0.8, 0.6], [-0.4, 3.4, 0.7, 0.7]]
      .forEach(([x, y, z, s], i) => {
        const plate = part(new THREE.CircleGeometry(s, 5), i % 2 ? red : black, x, y, z);
        plate.rotation.set(i * 0.7, i * 1.3, 0.2);
        g.add(plate);
      });
  return g;
}

/** @return {!THREE.Group} A round glass pavilion split by a mirrored wall. */
function glassPavilion() {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(2.6, 2.6, 2.3, 32, 1, true),
      new THREE.MeshPhongMaterial({color: '#bcd7e6', transparent: true, opacity: 0.35, shininess: 140, specular: '#fff',
        side: THREE.DoubleSide, depthWrite: false}), 0, 1.15, 0));
  g.add(part(new THREE.BoxGeometry(0.06, 2.3, 5.2), STEEL(), 0, 1.15, 0));
  g.add(part(new THREE.CylinderGeometry(2.65, 2.65, 0.08, 32), STEEL(), 0, 2.32, 0));
  return g;
}

/** @return {!THREE.Group} Swamp creatures: a few friendly green figures with big eyes. */
function swampCreatures() {
  const g = new THREE.Group();
  const white = new THREE.MeshPhongMaterial({color: '#ffffff', shininess: 60});
  const black = new THREE.MeshPhongMaterial({color: '#111'});
  [[0, 0, 1.0, '#5f9e4a'], [1.3, 0.4, 0.7, '#7ab648'], [-1.1, 0.6, 0.8, '#3f8a5a']].forEach(([x, z, s, c]) => {
    const body = part(new THREE.SphereGeometry(s * 0.7, 18, 14), new THREE.MeshPhongMaterial({color: c, shininess: 50}), x, s * 0.7, z);
    body.scale.y = 1.25;
    g.add(body);
    for (const dz of [0.22, -0.22]) {
      g.add(part(new THREE.SphereGeometry(s * 0.2, 12, 10), white, x + s * 0.55, s * 1.25, z + dz * s));
      g.add(part(new THREE.SphereGeometry(s * 0.1, 8, 6), black, x + s * 0.72, s * 1.27, z + dz * s));
    }
  });
  return g;
}

/**
 * A modern sculpture for an unnamed artwork: stacked, turned steel forms,
 * varied by seed.
 * @return {!THREE.Group}
 */
function abstractSculpture(seed) {
  const g = new THREE.Group();
  const steel = STEEL();
  g.add(part(new THREE.BoxGeometry(1.4, 0.4, 1.4), GRANITE(), 0, 0.2, 0));
  let y = 0.4;
  for (let i = 0; i < 3; i++) {
    const s = 0.9 - i * 0.2;
    const block = part((seed + i) % 2 ? new THREE.TorusGeometry(s * 0.6, s * 0.18, 8, 24) : new THREE.BoxGeometry(s, s * 1.2, s * 0.3),
        steel, 0, y + s * 0.6, 0);
    block.rotation.set((seed % 5) * 0.3 + i, i * 0.9, 0);
    g.add(block);
    y += s * 1.1;
  }
  return g;
}

/**
 * "Weather Field No. 2": a grid of tall poles, each topped by a weather vane
 * that turns with the wind.
 * @return {!THREE.Group}
 */
function weatherField() {
  const g = new THREE.Group();
  const steel = STEEL();
  const vanes = [];
  const arrow = new THREE.Shape();
  [[0.7, 0], [0.2, 0.18], [0.2, 0.05], [-0.6, 0.05], [-0.75, 0.25], [-0.75, -0.25], [-0.6, -0.05], [0.2, -0.05], [0.2, -0.18]]
      .forEach(([x, y], i) => (i ? arrow.lineTo(x, y) : arrow.moveTo(x, y)));
  const vaneGeometry = new THREE.ShapeGeometry(arrow);
  for (let i = 0; i < 6; i++) {
    for (let k = 0; k < 6; k++) {
      const x = (i - 2.5) * 3.2;
      const z = (k - 2.5) * 3.2;
      g.add(part(new THREE.CylinderGeometry(0.05, 0.06, 5, 6), steel, x, 2.5, z));
      const vane = part(vaneGeometry, new THREE.MeshPhongMaterial({color: '#c9a44a', side: THREE.DoubleSide, shininess: 90}),
          x, 5.05, z);
      vane.rotation.x = Math.PI / 2;
      vane.userData.phase = i * 0.7 + k * 0.4;
      g.add(vane);
      vanes.push(vane);
    }
  }
  g.userData.update = (t) => {
    for (const v of vanes) v.rotation.z = 0.8 + Math.sin(t * 0.3 + v.userData.phase) * 0.5;
  };
  return g;
}

/**
 * A clock face whose hands show the time in St. Louis.
 * @param {number} radius
 * @return {!THREE.Group} Faces +z.
 */
function clockFace(radius) {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efe7d2';
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a2a2a';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#2a2a2a';
  for (let h = 0; h < 12; h++) {
    const a = h / 12 * Math.PI * 2;
    ctx.fillRect(64 + Math.sin(a) * 50 - 2.5, 64 - Math.cos(a) * 50 - 2.5, 5, 5);
  }
  const face = new THREE.CanvasTexture(c);
  face.colorSpace = THREE.SRGBColorSpace;
  g.add(new THREE.Mesh(new THREE.CircleGeometry(radius, 32), new THREE.MeshLambertMaterial({map: face})));
  const ring = part(new THREE.TorusGeometry(radius, radius * 0.07, 6, 32), new THREE.MeshPhongMaterial({color: '#b8873a', shininess: 90}));
  g.add(ring);
  const hand = (length, width) => {
    const pivot = new THREE.Group();
    pivot.position.z = 0.04;
    pivot.add(part(new THREE.BoxGeometry(width, length, 0.03), new THREE.MeshLambertMaterial({color: '#1b1b1b'}), 0, length / 2, 0));
    g.add(pivot);
    return pivot;
  };
  const hours = hand(radius * 0.5, radius * 0.08);
  const minutes = hand(radius * 0.8, radius * 0.05);
  const format = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Chicago', hour: 'numeric', minute: 'numeric', hourCycle: 'h23'});
  g.userData.update = () => {
    const [h, m] = format.format(new Date()).split(':').map(Number);
    minutes.rotation.z = -m / 60 * Math.PI * 2;
    hours.rotation.z = -((h % 12) + m / 60) / 12 * Math.PI * 2;
  };
  g.userData.update();
  return g;
}

/**
 * The South 40's steel clock tower: a slim post with a four-faced clock on
 * top, which students call the "loli-clock".
 * @return {!THREE.Group}
 */
function clockTower() {
  const g = new THREE.Group();
  const steel = STEEL();
  g.add(part(new THREE.CylinderGeometry(0.8, 1.0, 0.5, 16), LIMESTONE(), 0, 0.25, 0));
  g.add(part(new THREE.CylinderGeometry(0.22, 0.3, 8.5, 12), steel, 0, 4.5, 0));
  g.add(part(new THREE.BoxGeometry(1.9, 1.9, 1.9), new THREE.MeshPhongMaterial({color: '#3a3f46', shininess: 80}), 0, 9.6, 0));
  const roof = part(new THREE.ConeGeometry(1.45, 1.0, 4), steel, 0, 11.05, 0);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const face = clockFace(0.78);
    const a = i * Math.PI / 2;
    face.position.set(Math.sin(a) * 0.96, 9.6, Math.cos(a) * 0.96);
    face.rotation.y = a;
    g.add(face);
    faces.push(face);
  }
  g.userData.update = () => faces.forEach((f) => f.userData.update());
  return g;
}

/** Spray for a fountain: a jet and glowing droplets that rise and fall. */
function spray(height) {
  const g = new THREE.Group();
  const material = new THREE.SpriteMaterial({map: glowTexture(), color: '#e8f6ff', transparent: true, opacity: 0.8,
    depthWrite: false});
  const drops = [];
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(material);
    s.userData.phase = i / 18;
    s.userData.angle = i * 2.4;
    g.add(s);
    drops.push(s);
  }
  g.add(part(new THREE.CylinderGeometry(0.06, 0.12, height, 8), new THREE.MeshPhongMaterial({color: '#dff2ff',
    transparent: true, opacity: 0.6, shininess: 120}), 0, height / 2, 0));
  g.userData.update = (t) => {
    for (const d of drops) {
      const k = (t * 0.6 + d.userData.phase) % 1;
      const r = k * 1.1;
      d.position.set(Math.cos(d.userData.angle) * r, height * (1 - (k * 2 - 1) ** 2) * 0.6 + height * 0.4 * (1 - k), Math.sin(d.userData.angle) * r);
      d.scale.setScalar(0.5 + k * 0.4);
    }
  };
  return g;
}

const waterMaterial = () => new THREE.MeshPhongMaterial({color: '#3f86b8', shininess: 140, specular: '#ffffff',
  transparent: true, opacity: 0.9});

/** @return {!THREE.Group} A round stone basin with a jet. */
function roundFountain() {
  const g = new THREE.Group();
  const stone = LIMESTONE();
  stone.side = THREE.DoubleSide;
  g.add(part(new THREE.CylinderGeometry(2.2, 2.3, 0.6, 32, 1, true), stone, 0, 0.3, 0));
  g.add(part(new THREE.TorusGeometry(2.25, 0.12, 6, 32).rotateX(Math.PI / 2), stone, 0, 0.6, 0));
  g.add(part(new THREE.CircleGeometry(2.2, 32).rotateX(-Math.PI / 2), waterMaterial(), 0, 0.45, 0));
  g.add(part(new THREE.CylinderGeometry(0.35, 0.5, 1.0, 12), stone, 0, 0.5, 0));
  const jet = spray(2.4);
  jet.position.y = 1.0;
  g.add(jet);
  g.userData.update = jet.userData.update;
  return g;
}

/** @return {!THREE.Group} A fountain pool in its mapped shape, with a stone rim and a jet. */
function shapedFountain(p, heightAt) {
  const g = new THREE.Group();
  const n = p.length / 2;
  let cx = 0;
  let cz = 0;
  let low = Infinity;
  for (let i = 0; i < n; i++) {
    cx += p[i * 2] / n;
    cz += p[i * 2 + 1] / n;
    low = Math.min(low, heightAt(p[i * 2], p[i * 2 + 1]));
  }
  const y = low + 0.35;
  const contour = [];
  for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(p[i * 2], p[i * 2 + 1]));
  const pos = [];
  for (const tri of THREE.ShapeUtils.triangulateShape(contour, [])) {
    for (const k of tri) pos.push(contour[k].x, y, contour[k].y);
  }
  const water = new THREE.BufferGeometry();
  water.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  water.computeVertexNormals();
  const surface = new THREE.Mesh(water, waterMaterial());
  surface.material.side = THREE.DoubleSide;
  g.add(surface);
  const rim = [];
  for (let i = 0; i < n; i++) {
    const [ax, az, bx, bz] = [p[i * 2], p[i * 2 + 1], p[((i + 1) % n) * 2], p[((i + 1) % n) * 2 + 1]];
    rim.push(ax, low - 0.3, az, bx, low - 0.3, bz, bx, y + 0.2, bz, ax, low - 0.3, az, bx, y + 0.2, bz, ax, y + 0.2, az);
  }
  const rimGeometry = new THREE.BufferGeometry();
  rimGeometry.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3));
  rimGeometry.computeVertexNormals();
  const stone = LIMESTONE();
  stone.side = THREE.DoubleSide;
  g.add(new THREE.Mesh(rimGeometry, stone));
  const jet = spray(2.0);
  jet.position.set(cx, y, cz);
  g.add(jet);
  g.userData.update = jet.userData.update;
  return g;
}

/** @return {!HTMLCanvasElement} A granite medallion: rings of polished stone around a compass star. */
function medallionTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const rings = ['#7d4a3e', '#c9b9a0', '#8e5848', '#d8cbb2', '#6f4237'];
  rings.forEach((color, i) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(128, 128, 128 - i * 22, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = '#e8dcc4';
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    const r = i % 2 ? 22 : 40;
    g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
  }
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The four corners just outside Francis Field's running track, for its
 * light towers.
 * @return {?Array<!Array<number>>} With cx and cz set to the field's middle.
 */
function francisField(areas) {
  let best = null;
  for (const a of areas) {
    if (a.t !== 'track') continue;
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < a.p.length; i += 2) {
      x0 = Math.min(x0, a.p[i]);
      x1 = Math.max(x1, a.p[i]);
      z0 = Math.min(z0, a.p[i + 1]);
      z1 = Math.max(z1, a.p[i + 1]);
    }
    const size = (x1 - x0) * (z1 - z0);
    if ((!best || size > best.size) && Math.abs((x0 + x1) / 2 + 450) < 120) best = {size, x0, z0, x1, z1};
  }
  if (!best || best.size < 4000) return null;
  const m = 8;
  const corners = [[best.x0 - m, best.z0 - m], [best.x1 + m, best.z0 - m], [best.x1 + m, best.z1 + m], [best.x0 - m, best.z1 + m]];
  corners.cx = (best.x0 + best.x1) / 2;
  corners.cz = (best.z0 + best.z1) / 2;
  return corners;
}

/** @return {!THREE.Group} A stadium light tower: a tall pole with a bank of lamps facing inward. */
function lightTower() {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.3, 0.5, 24, 10), new THREE.MeshLambertMaterial({color: '#8c9198'}), 0, 12, 0));
  const frame = part(new THREE.BoxGeometry(0.4, 2.6, 4.2), new THREE.MeshLambertMaterial({color: '#4a4f56'}), -0.5, 24.5, 0);
  g.add(frame);
  const lamp = new THREE.MeshBasicMaterial({color: '#fff7d6'});
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) g.add(part(new THREE.BoxGeometry(0.1, 0.55, 0.8), lamp, -0.75, 23.5 + r * 0.85, -1.5 + c * 1.0));
  }
  return g;
}

/** @return {!THREE.Group} Every mapped lamp post: a dark post with a glowing lantern. */
function lampPosts(lamps, heightAt) {
  const count = lamps.length / 2;
  const post = new THREE.CylinderGeometry(0.07, 0.11, 4, 8).translate(0, 2, 0);
  const cap = new THREE.ConeGeometry(0.32, 0.35, 8).translate(0, 4.75, 0);
  const posts = new THREE.InstancedMesh(mergeGeometries([post, cap]),
      new THREE.MeshPhongMaterial({color: '#1f2a24', shininess: 50}), count);
  const lanterns = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.15, 0.55, 8).translate(0, 4.3, 0),
      new THREE.MeshBasicMaterial({color: '#fff1c4'}), count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    m.makeTranslation(lamps[i * 2], heightAt(lamps[i * 2], lamps[i * 2 + 1]), lamps[i * 2 + 1]);
    posts.setMatrixAt(i, m);
    lanterns.setMatrixAt(i, m);
  }
  const group = new THREE.Group();
  group.add(posts, lanterns);
  return group;
}

/**
 * Every mapped bench: wooden slats on iron legs, turned to sit alongside
 * the nearest path.
 * @return {!THREE.InstancedMesh}
 */
function benches(list, ways, heightAt) {
  const count = list.length / 2;
  const wood = '#8a5a34';
  const iron = '#2a2c30';
  const parts = [
    [new THREE.BoxGeometry(1.8, 0.06, 0.45).translate(0, 0.45, 0), wood],
    [new THREE.BoxGeometry(1.8, 0.4, 0.05).translate(0, 0.78, -0.22), wood],
  ];
  for (const x of [-0.75, 0.75]) parts.push([new THREE.BoxGeometry(0.06, 0.45, 0.45).translate(x, 0.22, 0), iron]);
  const geometry = mergeGeometries(parts.map(([g]) => g), parts.map(([, c]) => c));
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({vertexColors: true}), count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const x = list[i * 2];
    const z = list[i * 2 + 1];
    m.makeRotationY(-pathAngle(ways, x, z)).setPosition(x, heightAt(x, z), z);
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

/** @return {number} The direction of the path segment nearest a point. */
function pathAngle(ways, x, z) {
  let best = 0;
  let bestD = Infinity;
  for (const w of ways) {
    for (let i = 0; i + 3 < w.p.length; i += 2) {
      const [ax, az, bx, bz] = [w.p[i], w.p[i + 1], w.p[i + 2], w.p[i + 3]];
      if (Math.min(ax, bx) - 15 > x || Math.max(ax, bx) + 15 < x) continue;
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < bestD) [bestD, best] = [d, Math.atan2(dz, dx)];
    }
  }
  return best;
}

/**
 * Joins geometries into one non-indexed geometry, optionally painting each
 * a flat vertex color.
 * @param {!Array<!THREE.BufferGeometry>} list
 * @param {!Array<string>=} colors
 * @return {!THREE.BufferGeometry}
 */
function mergeGeometries(list, colors) {
  const pos = [];
  const normal = [];
  const color = [];
  list.forEach((g, i) => {
    const flat = g.index ? g.toNonIndexed() : g;
    pos.push(...flat.attributes.position.array);
    normal.push(...flat.attributes.normal.array);
    if (colors) {
      const c = new THREE.Color(colors[i]);
      for (let k = 0; k < flat.attributes.position.count; k++) color.push(c.r, c.g, c.b);
    }
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  if (colors) out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return out;
}
