/**
 * @fileoverview Items: paw tokens across the race route hand out one item at
 * a time. An espresso is a boost, a dining tray flies straight ahead and
 * spins out whoever it hits, and a soda spill left behind does the same to
 * whoever drives through it.
 */

import * as THREE from 'three';
import {glowTexture} from './textures.js';

export const ITEMS = {
  espresso: {icon: '☕', name: 'Espresso'},
  tray: {icon: '🍽️', name: 'Dining tray'},
  spill: {icon: '🥤', name: 'Soda spill'},
};

/** Meters between rows of tokens along the route, and offsets across it. */
const ROW_SPACING = 230;
const ROW_OFFSETS = [-2.4, -0.8, 0.8, 2.4];
const TOKEN_RESPAWN = 3;
const TRAY_SPEED = 46;
const TRAY_LIFE = 3.5;
const SPILL_LIFE = 30;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Item odds by place, from first to last: leaders get things to defend with,
 * trailers get boosts to catch up.
 */
const ODDS_FIRST = {espresso: 0.1, tray: 0.45, spill: 0.45};
const ODDS_LAST = {espresso: 0.6, tray: 0.3, spill: 0.1};

export class Items {
  /**
   * @param {!THREE.Scene} scene
   * @param {!Object} world
   * @param {!Object} track The race route.
   */
  constructor(scene, world, track) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.tokens = [];
    this.trays = [];
    this.spills = [];
    this.time = 0;

    const coin = tokenMaterials();
    const glow = new THREE.SpriteMaterial({map: glowTexture(), color: '#ffcf5a', blending: THREE.AdditiveBlending,
      depthWrite: false, opacity: 0.7});
    const geometry = new THREE.CylinderGeometry(0.75, 0.75, 0.18, 28);
    const step = Math.round(ROW_SPACING / track.step);
    for (let i = Math.round(120 / track.step); i < track.count - 20; i += step) {
      for (const offset of ROW_OFFSETS) {
        const x = track.x[i] - track.tz[i] * offset;
        const z = track.z[i] + track.tx[i] * offset;
        const mesh = new THREE.Group();
        const disc = new THREE.Mesh(geometry, coin);
        disc.rotation.x = Math.PI / 2;
        mesh.add(disc);
        const halo = new THREE.Sprite(glow);
        halo.scale.setScalar(2.6);
        mesh.add(halo);
        mesh.position.set(x, world.heightAt(x, z) + 1.1, z);
        this.group.add(mesh);
        this.tokens.push({mesh, disc, x, z, hiddenFor: 0, phase: Math.random() * 6});
      }
    }

    this.trayGeometry = new THREE.CylinderGeometry(0.55, 0.45, 0.08, 20);
    this.trayMaterial = new THREE.MeshPhongMaterial({color: '#f3efe6', shininess: 70});
    this.spillGeometry = new THREE.CircleGeometry(1.9, 24).rotateX(-Math.PI / 2);
    this.spillMaterial = new THREE.MeshPhongMaterial({color: '#5a2414', shininess: 120, specular: '#ffffff',
      transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4});
  }

  /** Shows every token again and clears thrown and spilled items. */
  reset() {
    for (const t of this.tokens) {
      t.hiddenFor = 0;
      t.mesh.visible = true;
    }
    for (const thing of [...this.trays, ...this.spills]) this.group.remove(thing.mesh);
    this.trays = [];
    this.spills = [];
  }

  /**
   * Advances tokens, trays and spills, and resolves pickups and hits.
   * @param {number} dt
   * @param {!Array<!Object>} racers In place order, first to last.
   * @param {function(string, !Object)} onEvent Called with 'pickup' or 'hit'.
   */
  update(dt, racers, onEvent) {
    this.time += dt;
    for (const t of this.tokens) {
      if (t.hiddenFor > 0) {
        t.hiddenFor -= dt;
        t.mesh.visible = t.hiddenFor <= 0;
        continue;
      }
      t.disc.rotation.z = this.time * 2.4 + t.phase;
      t.mesh.position.y = this.world.heightAt(t.x, t.z) + 1.1 + Math.sin(this.time * 2 + t.phase) * 0.15;
      for (const [place, r] of racers.entries()) {
        if (r.item || r.finishTime != null) continue;
        if (Math.hypot(r.kart.x - t.x, r.kart.z - t.z) > 1.9) continue;
        r.item = roll(place / Math.max(1, racers.length - 1));
        t.hiddenFor = TOKEN_RESPAWN;
        t.mesh.visible = false;
        onEvent('pickup', r);
        break;
      }
    }

    for (const tray of [...this.trays]) {
      tray.age += dt;
      tray.x += tray.vx * dt;
      tray.z += tray.vz * dt;
      const hit = this.world.collide(tray, 0.4);
      if (hit) {
        const into = tray.vx * hit.nx + tray.vz * hit.nz;
        tray.vx -= 2 * into * hit.nx;
        tray.vz -= 2 * into * hit.nz;
      }
      tray.mesh.position.set(tray.x, this.world.heightAt(tray.x, tray.z) + 0.7, tray.z);
      tray.mesh.rotation.y += dt * 18;
      let gone = tray.age > TRAY_LIFE;
      for (const r of racers) {
        if (r === tray.owner && tray.age < 0.4) continue;
        if (Math.hypot(r.kart.x - tray.x, r.kart.z - tray.z) < 1.6) {
          r.kart.spinOut();
          onEvent('hit', r);
          gone = true;
          break;
        }
      }
      if (gone) this.remove(this.trays, tray);
    }

    for (const spill of [...this.spills]) {
      spill.age += dt;
      let gone = spill.age > SPILL_LIFE;
      for (const r of racers) {
        if (r === spill.owner && spill.age < 1) continue;
        if (Math.hypot(r.kart.x - spill.x, r.kart.z - spill.z) < 1.9 && r.kart.grounded) {
          r.kart.spinOut();
          onEvent('hit', r);
          gone = true;
          break;
        }
      }
      if (gone) this.remove(this.spills, spill);
    }
  }

  /**
   * Uses the racer's item, if it has one.
   * @param {!Object} racer
   * @return {?string} The item used.
   */
  use(racer) {
    const item = racer.item;
    if (!item) return null;
    racer.item = null;
    const k = racer.kart;
    const fx = Math.cos(k.heading);
    const fz = Math.sin(k.heading);
    if (item === 'espresso') {
      k.boost(1.6);
    } else if (item === 'tray') {
      const mesh = new THREE.Mesh(this.trayGeometry, this.trayMaterial);
      this.group.add(mesh);
      const speed = TRAY_SPEED + Math.max(0, k.forwardSpeed);
      this.trays.push({mesh, owner: racer, age: 0, x: k.x + fx * 2, z: k.z + fz * 2, vx: fx * speed, vz: fz * speed});
    } else {
      const x = k.x - fx * 2.8;
      const z = k.z - fz * 2.8;
      const mesh = new THREE.Mesh(this.spillGeometry, this.spillMaterial);
      mesh.position.set(x, this.world.heightAt(x, z) + 0.12, z);
      mesh.quaternion.setFromUnitVectors(UP, this.world.normalAt(x, z));
      this.group.add(mesh);
      this.spills.push({mesh, owner: racer, age: 0, x, z});
    }
    return item;
  }

  remove(list, thing) {
    this.group.remove(thing.mesh);
    list.splice(list.indexOf(thing), 1);
  }
}

/**
 * Picks an item for a racer at a place between 0 (first) and 1 (last).
 * @return {string}
 */
function roll(place) {
  let r = Math.random();
  for (const name of Object.keys(ITEMS)) {
    r -= ODDS_FIRST[name] + (ODDS_LAST[name] - ODDS_FIRST[name]) * place;
    if (r <= 0) return name;
  }
  return 'espresso';
}

/** @return {!Array<!THREE.Material>} A gold-rimmed token with a paw print on each face. */
function tokenMaterials() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e5b432';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#c8102e';
  g.beginPath();
  g.arc(64, 64, 54, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(64, 78, 20, 17, 0, 0, Math.PI * 2);
  g.fill();
  for (const [x, y, r] of [[38, 52, 9], [53, 38, 9.5], [75, 38, 9.5], [90, 52, 9]]) {
    g.beginPath();
    g.ellipse(x, y, r * 0.85, r, 0, 0, Math.PI * 2);
    g.fill();
  }
  const face = new THREE.CanvasTexture(c);
  face.colorSpace = THREE.SRGBColorSpace;
  const shiny = {shininess: 100, specular: '#ffffff'};
  const rim = new THREE.MeshPhongMaterial({color: '#e5b432', ...shiny});
  const side = new THREE.MeshPhongMaterial({map: face, ...shiny});
  return [rim, side, side];
}
