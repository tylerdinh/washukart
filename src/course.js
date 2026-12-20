/**
 * @fileoverview What marks the race route in the world: glowing chevrons
 * along the ground and a start and finish gantry.
 */

import * as THREE from 'three';

const CHEVRON_SPACING = 16;

/** A chevron's two arms, each a convex quad, pointing along +x. */
const CHEVRON_ARMS = [
  [[0.9, 0], [-0.3, 1.1], [-0.75, 1.1], [0.3, 0]],
  [[0.9, 0], [0.3, 0], [-0.75, -1.1], [-0.3, -1.1]],
];

/**
 * Builds the course markers for a route.
 * @param {!Object} track The route, from buildTrack.
 * @param {!Object} world The campus, from buildWorld.
 * @return {!THREE.Group}
 */
export function buildCourse(track, world) {
  const group = new THREE.Group();
  const step = Math.round(CHEVRON_SPACING / track.step);
  const arms = [];
  for (let i = step; i < track.count - step / 2; i += step) {
    const [tx, tz] = [track.tx[i], track.tz[i]];
    for (const arm of CHEVRON_ARMS) {
      arms.push(arm.map(([sx, sy]) => [track.x[i] + sx * tx - sy * tz, track.z[i] + sx * tz + sy * tx, 0, 0]));
    }
  }
  const material = new THREE.MeshBasicMaterial({color: '#ffd24a', transparent: true, opacity: 0.85, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4});
  group.add(new THREE.Mesh(world.layOn(arms, 0.15), material));
  group.add(gantry(track, world));
  return group;
}

/** @return {!THREE.Group} The start and finish gantry, with a checkered line. */
function gantry(track, world) {
  const group = new THREE.Group();
  const x = track.x[0];
  const z = track.z[0];
  const y = world.heightAt(x, z);
  group.position.set(x, y, z);
  group.rotation.y = -Math.atan2(track.tz[0], track.tx[0]);
  const HALF = 7;

  // A sponsor-style banner: deep blue, checkered edges, yellow italic caps.
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#18306e';
  g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 128; i++) {
    g.fillStyle = (i + Math.floor(i / 64)) % 2 ? '#111' : '#fff';
    g.fillRect((i % 64) * 16, i < 64 ? 0 : 112, 16, 16);
  }
  g.fillStyle = '#f2d031';
  g.font = 'italic 800 72px "Barlow Condensed", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('START / FINISH', 512, 66);
  const banner = new THREE.CanvasTexture(c);
  banner.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1.75),
      new THREE.MeshLambertMaterial({map: banner, side: THREE.DoubleSide}));
  sign.position.set(0, 5.2, 0);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);
  const pole = new THREE.MeshPhongMaterial({color: '#d9dde3', shininess: 80});
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 12), pole);
    post.position.set(0, 3.1 - 1, side * HALF);
    group.add(post);
  }

  const check = document.createElement('canvas');
  check.width = 16;
  check.height = 4;
  const cg = check.getContext('2d');
  for (let i = 0; i < 64; i++) {
    cg.fillStyle = (i % 16 + Math.floor(i / 16)) % 2 ? '#151515' : '#f4f4f4';
    cg.fillRect(i % 16, Math.floor(i / 16), 1, 1);
  }
  const checkTexture = new THREE.CanvasTexture(check);
  checkTexture.magFilter = THREE.NearestFilter;
  checkTexture.colorSpace = THREE.SRGBColorSpace;
  checkTexture.rotation = Math.PI / 2;
  // Laid on the road in world space, so it follows the camber across it.
  const [tx, tz] = [track.tx[0], track.tz[0]];
  const corners = [[-0.8, -HALF], [0.8, -HALF], [0.8, HALF], [-0.8, HALF]]
      .map(([a, b]) => [x + a * tx - b * tz, z + a * tz + b * tx, (a + 0.8) / 1.6, (HALF - b) / (HALF * 2)]);
  const line = new THREE.Mesh(world.layOn([corners], 0.14),
      new THREE.MeshLambertMaterial({map: checkTexture, polygonOffset: true, polygonOffsetFactor: -4}));
  return new THREE.Group().add(group, line);
}
