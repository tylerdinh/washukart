/**
 * @fileoverview Items, themed on WashU: rows of item boxes across the track
 * hand out one at a time. Whispers Boba is a boost, or three of them. A Half
 * & Half from the Bear's Den flies straight ahead and the Bunny hops after
 * the racer one place up, spinning out whoever they hit; Underpass Paint
 * left behind does the same to whoever drives through it. A WILD Couch towed
 * behind takes one hit, a Bear Roar spins out everyone ahead, and the Campus
 * Circulator, the shuttle bus, carries a racer at the back a long way,
 * untouchable, knocking karts out of its way.
 */

import * as THREE from 'three';
import {glowTexture} from './textures.js';

/**
 * Each item: its name, what it does in a few words, how many times it can be used, and its odds of
 * turning up for the racer in first and in last, blended between for the
 * places in between. Leaders get things to defend with, trailers things to
 * catch up with.
 * @type {!Object<string, {name: string, does: string, uses: number, odds: !Array<number>}>}
 */
export const ITEMS = {
  boba: {name: 'Whispers Boba', does: 'Speed boost', uses: 1, odds: [0.2, 0.15]},
  bobas: {name: 'Whispers Boba', does: '3 speed boosts', uses: 3, odds: [0, 0.2]},
  tenders: {name: 'Half & Half', does: 'Throw it ahead', uses: 1, odds: [0.3, 0.1]},
  bunny: {name: 'The Bunny', does: 'Chases the kart ahead', uses: 1, odds: [0.05, 0.15]},
  paint: {name: 'Underpass Paint', does: 'Drop it behind', uses: 1, odds: [0.3, 0.05]},
  couch: {name: 'WILD Couch', does: 'Blocks one hit', uses: 1, odds: [0.15, 0.05]},
  roar: {name: 'Bear Roar', does: 'Spins all ahead', uses: 1, odds: [0, 0.1]},
  shuttle: {name: 'Campus Circulator', does: 'Knocks karts aside', uses: 1, odds: [0, 0.2]},
};

/** Where the boxes in a row sit across the track, as fractions of its half width. */
const ROW_OFFSETS = [-0.66, -0.22, 0.22, 0.66];
const TOKEN_RESPAWN = 3;
/** Seconds of boost from a single boba, and from each of three. */
const BOBA_BOOST = 1.6;
const BOBAS_BOOST = 1.1;
const TENDERS_SPEED = 46;
const TENDERS_LIFE = 3.5;
/** The Bunny: how fast it hops, how sharply it turns after its target, in radians a second, and for how long. */
const BUNNY_SPEED = 40;
const BUNNY_TURN = 3;
const BUNNY_LIFE = 6;
const PAINT_LIFE = 30;
/** Seconds a WILD Couch stays in tow if nothing hits it. */
const COUCH_LIFE = 15;
/** Seconds aboard the Campus Circulator, untouchable throughout, and how close a kart it knocks aside is, in meters. */
const SHUTTLE_TIME = 3;
const SHUTTLE_REACH = 2.9;
/** How far over or under a box a kart can be and still take it, in meters. */
const REACH_UP = 3;

/** Seconds a Bear Roar's shockwave takes to spread, and how far it spreads, for show. */
const ROAR_TIME = 0.7;
const ROAR_REACH = 30;
const UP = new THREE.Vector3(0, 1, 0);

export class Items {
  /**
   * @param {!THREE.Scene} scene
   * @param {!Object} world
   * @param {!Object} track The race route, with its half widths.
   * @param {!Array<number>} rows Route samples where rows of boxes stand.
   */
  constructor(scene, world, track, rows) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.tokens = [];
    this.time = 0;
    this.clear();

    this.boxMaterial = boxMaterial();
    const glow = new THREE.SpriteMaterial({map: glowTexture(), color: '#ffffff', blending: THREE.AdditiveBlending,
      depthWrite: false, opacity: 0.55});
    const geometry = new THREE.BoxGeometry(1.25, 1.25, 1.25);
    for (const i of rows) {
      for (const fraction of ROW_OFFSETS) {
        const offset = fraction * track.half[i];
        const x = track.x[i] - track.tz[i] * offset;
        const z = track.z[i] + track.tx[i] * offset;
        const mesh = new THREE.Group();
        const box = new THREE.Mesh(geometry, this.boxMaterial);
        box.rotation.set(0.5, 0, 0.6);
        mesh.add(box);
        const halo = new THREE.Sprite(glow);
        halo.scale.setScalar(2.8);
        mesh.add(halo);
        const y = world.heightAt(x, z, track.floor[i]) + 1.3;
        mesh.position.set(x, y, z);
        this.group.add(mesh);
        this.tokens.push({mesh, box, x, y, z, hiddenFor: 0, phase: Math.random() * 6});
      }
    }
  }

  /** Empties the track of everything thrown, dropped, towed and spreading. */
  clear() {
    for (const {owner} of this.shuttles || []) owner.kart.heavy = false;
    for (const list of [this.tenders, this.bunnies, this.paint, this.couches, this.shuttles, this.roars, this.cups]) {
      for (const thing of list || []) thing.mesh.removeFromParent();
    }
    this.tenders = [];
    this.bunnies = [];
    this.paint = [];
    this.couches = [];
    /** @type {!Array<{owner: !Object, mesh: !THREE.Object3D, age: number, hit: !Set<!Object>}>} Shuttles, and who each has knocked aside. */
    this.shuttles = [];
    this.roars = [];
    /** @type {!Array<{owner: !Object, mesh: !THREE.Object3D}>} Cups of boba circling whoever holds three. */
    this.cups = [];
  }

  /** Shows every token again and clears the track. */
  reset() {
    for (const t of this.tokens) {
      t.hiddenFor = 0;
      t.mesh.visible = true;
    }
    this.clear();
  }

  /**
   * Hits a racer with an item: a towed couch takes it instead, and a racer
   * aboard the Campus Circulator shrugs it off.
   * @param {!Object} r
   * @param {function(string, !Object)} onEvent Told 'hit', or 'blocked' when a couch took it.
   * @return {boolean} Whether anything stopped the item.
   */
  strike(r, onEvent) {
    if (this.shuttles.some((s) => s.owner === r)) return true;
    const couch = this.couches.find((c) => c.owner === r);
    if (couch) {
      this.remove(this.couches, couch);
      onEvent('blocked', r);
      return true;
    }
    r.kart.spinOut();
    onEvent('hit', r);
    return true;
  }

  /**
   * Advances tokens and items, and resolves pickups and hits.
   * @param {number} dt
   * @param {!Array<!Object>} racers In place order, first to last.
   * @param {function(string, !Object)} onEvent Called with 'pickup', 'hit' or 'blocked'.
   */
  update(dt, racers, onEvent) {
    this.time += dt;
    // The boxes shimmer through the colors together.
    this.boxMaterial.color.setHSL((this.time * 0.15) % 1, 0.75, 0.62);
    for (const t of this.tokens) {
      if (t.hiddenFor > 0) {
        t.hiddenFor -= dt;
        t.mesh.visible = t.hiddenFor <= 0;
        continue;
      }
      t.box.rotation.y = this.time * 1.6 + t.phase;
      t.mesh.position.y = t.y + Math.sin(this.time * 2 + t.phase) * 0.15;
      for (const [place, r] of racers.entries()) {
        if (r.item || r.finishTime != null) continue;
        if (Math.hypot(r.kart.x - t.x, r.kart.z - t.z) > 1.9 || Math.abs(r.kart.y - t.y) > REACH_UP) continue;
        r.item = roll(place / Math.max(1, racers.length - 1));
        r.uses = ITEMS[r.item].uses;
        t.hiddenFor = TOKEN_RESPAWN;
        t.mesh.visible = false;
        onEvent('pickup', r);
        break;
      }
    }

    const hitWhoever = (thing, reach, grounded = false) => {
      for (const r of racers) {
        if (r === thing.owner && thing.age < 0.6) continue;
        if (grounded && !r.kart.grounded) continue;
        if (Math.abs(r.kart.y - thing.y) > REACH_UP) continue;
        if (Math.hypot(r.kart.x - thing.x, r.kart.z - thing.z) < reach) return this.strike(r, onEvent);
      }
      return false;
    };

    for (const tray of [...this.tenders]) {
      tray.age += dt;
      this.fly(tray, dt);
      tray.mesh.position.set(tray.x, tray.y + 0.8, tray.z);
      tray.mesh.rotation.y += dt * 14;
      if (tray.age > TENDERS_LIFE || hitWhoever(tray, 1.6)) this.remove(this.tenders, tray);
    }

    for (const bunny of [...this.bunnies]) {
      bunny.age += dt;
      const target = bunny.target?.kart;
      if (target) {
        // Turning after its target, never sharper than a bunny can.
        const want = Math.atan2(target.z - bunny.z, target.x - bunny.x);
        const have = Math.atan2(bunny.vz, bunny.vx);
        const off = Math.atan2(Math.sin(want - have), Math.cos(want - have));
        const turn = Math.max(-BUNNY_TURN * dt, Math.min(BUNNY_TURN * dt, off));
        const speed = Math.hypot(bunny.vx, bunny.vz);
        bunny.vx = Math.cos(have + turn) * speed;
        bunny.vz = Math.sin(have + turn) * speed;
      }
      this.fly(bunny, dt);
      const hop = Math.abs(Math.sin(bunny.age * 9)) * 0.9;
      bunny.mesh.position.set(bunny.x, bunny.y + 0.35 + hop, bunny.z);
      bunny.mesh.rotation.y = -Math.atan2(bunny.vz, bunny.vx);
      if (bunny.age > BUNNY_LIFE || hitWhoever(bunny, 1.7)) this.remove(this.bunnies, bunny);
    }

    for (const spill of [...this.paint]) {
      spill.age += dt;
      if (spill.age > PAINT_LIFE || hitWhoever(spill, 1.9, true)) this.remove(this.paint, spill);
    }

    // Towed, circling and carried things keep up with their racers.
    for (const couch of [...this.couches]) {
      couch.age += dt;
      const k = couch.owner.kart;
      const [cos, sin] = [Math.cos(k.heading), Math.sin(k.heading)];
      couch.mesh.position.set(k.x - cos * 3.1, k.y + 0.45 + Math.sin(couch.age * 5) * 0.08, k.z - sin * 3.1);
      couch.mesh.rotation.y = -k.heading;
      if (couch.age > COUCH_LIFE) this.remove(this.couches, couch);
    }
    for (const cup of [...this.cups]) {
      const r = cup.owner;
      if (r.item !== 'bobas' || cup.index >= r.uses) {
        this.remove(this.cups, cup);
        continue;
      }
      const a = this.time * 3 + cup.index * Math.PI * 2 / 3;
      cup.mesh.position.set(r.kart.x + Math.cos(a) * 1.9, r.kart.y + 1.3, r.kart.z + Math.sin(a) * 1.9);
    }
    for (const r of racers) {
      if (r.item === 'bobas' && !this.cups.some((c) => c.owner === r)) {
        for (let index = 0; index < r.uses; index++) {
          const mesh = cupMesh();
          this.group.add(mesh);
          this.cups.push({owner: r, index, mesh});
        }
      }
    }
    for (const shuttle of [...this.shuttles]) {
      shuttle.age += dt;
      const k = shuttle.owner.kart;
      for (const r of racers) {
        if (r === shuttle.owner || shuttle.hit.has(r) || Math.abs(r.kart.y - k.y) > REACH_UP) continue;
        if (Math.hypot(r.kart.x - k.x, r.kart.z - k.z) > SHUTTLE_REACH) continue;
        shuttle.hit.add(r);
        this.strike(r, onEvent);
      }
      k.heavy = shuttle.age <= SHUTTLE_TIME;
      if (!k.heavy) this.remove(this.shuttles, shuttle);
    }
    for (const roar of [...this.roars]) {
      roar.age += dt;
      const f = roar.age / ROAR_TIME;
      roar.mesh.scale.setScalar(1 + f * ROAR_REACH);
      roar.mesh.material.opacity = 0.8 * (1 - f);
      if (f >= 1) this.remove(this.roars, roar);
    }
  }

  /** Moves a thrown item along, bouncing it off walls. */
  fly(thing, dt) {
    thing.x += thing.vx * dt;
    thing.z += thing.vz * dt;
    thing.y = this.world.heightAt(thing.x, thing.z, thing.y);
    const hit = this.world.collide(thing, 0.4);
    if (hit) {
      const into = thing.vx * hit.nx + thing.vz * hit.nz;
      thing.vx -= 2 * into * hit.nx;
      thing.vz -= 2 * into * hit.nz;
    }
  }

  /**
   * Uses the racer's item, if it has one, or one of its uses.
   * @param {!Object} racer
   * @param {!Array<!Object>} racers In place order, first to last.
   * @param {function(string, !Object)} onEvent Told of racers hit or saved, as in update.
   * @return {?string} The item used.
   */
  use(racer, racers, onEvent) {
    const item = racer.item;
    if (!item) return null;
    racer.uses = (racer.uses || 1) - 1;
    if (racer.uses <= 0) racer.item = null;
    const k = racer.kart;
    const fx = Math.cos(k.heading);
    const fz = Math.sin(k.heading);
    const place = racers.indexOf(racer);
    const launch = (mesh, speed) => {
      this.group.add(mesh);
      const v = speed + Math.max(0, k.forwardSpeed);
      return {mesh, owner: racer, age: 0, x: k.x + fx * 3, y: k.y, z: k.z + fz * 3, vx: fx * v, vz: fz * v};
    };
    if (item === 'boba') {
      k.boost(BOBA_BOOST);
    } else if (item === 'bobas') {
      k.boost(BOBAS_BOOST);
    } else if (item === 'tenders') {
      this.tenders.push(launch(tendersMesh(), TENDERS_SPEED));
    } else if (item === 'bunny') {
      this.bunnies.push({...launch(bunnyMesh(), BUNNY_SPEED), target: place > 0 ? racers[place - 1] : null});
    } else if (item === 'paint') {
      const x = k.x - fx * 3.2;
      const z = k.z - fz * 3.2;
      const mesh = paintMesh();
      mesh.position.set(x, this.world.heightAt(x, z, k.y) + 0.12, z);
      mesh.quaternion.setFromUnitVectors(UP, this.world.normalAt(x, z));
      this.group.add(mesh);
      this.paint.push({mesh, owner: racer, age: 0, x, y: mesh.position.y, z});
    } else if (item === 'couch') {
      for (const old of this.couches.filter((c) => c.owner === racer)) this.remove(this.couches, old);
      const mesh = couchMesh();
      this.group.add(mesh);
      this.couches.push({mesh, owner: racer, age: 0});
    } else if (item === 'roar') {
      for (const r of racers.slice(0, Math.max(0, place))) this.strike(r, onEvent);
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 40).rotateX(Math.PI / 2),
          new THREE.MeshBasicMaterial({color: '#ffd84a', transparent: true, depthWrite: false}));
      mesh.position.set(k.x, k.y + 0.8, k.z);
      this.group.add(mesh);
      this.roars.push({mesh, age: 0});
    } else if (item === 'shuttle') {
      k.boost(SHUTTLE_TIME);
      for (const old of this.shuttles.filter((t) => t.owner === racer)) this.remove(this.shuttles, old);
      // Part of the kart's own body, so it leans, flips and hides with it.
      const mesh = shuttleMesh();
      k.body.add(mesh);
      this.shuttles.push({mesh, owner: racer, age: 0, hit: new Set()});
    }
    return item;
  }

  remove(list, thing) {
    thing.mesh.removeFromParent();
    list.splice(list.indexOf(thing), 1);
  }
}

/**
 * Picks an item for a racer at a place between 0 (first) and 1 (last).
 * @return {string}
 */
function roll(place) {
  let r = Math.random();
  for (const [name, {odds: [first, last]}] of Object.entries(ITEMS)) {
    r -= first + (last - first) * place;
    if (r <= 0) return name;
  }
  return 'boba';
}

const shiny = (color, shininess = 90) => new THREE.MeshPhongMaterial({color, shininess, specular: '#ffffff'});

/** @return {!THREE.Group} A Half & Half: a paper tray of chicken tenders and fries. */
function tendersMesh() {
  const g = new THREE.Group();
  const paper = new THREE.MeshPhongMaterial({color: '#f4f0e6', side: THREE.DoubleSide, flatShading: true});
  const stripe = new THREE.MeshPhongMaterial({color: '#c8202c', side: THREE.DoubleSide, flatShading: true});
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.6, 0.36, 4, 1, true).rotateY(Math.PI / 4), paper);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.77, 0.14, 4, 1, true).rotateY(Math.PI / 4), stripe);
  band.position.y = 0.11;
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.04, 0.85), paper);
  base.position.y = -0.17;
  g.add(tray, band, base);
  const crust = shiny('#b8691f', 30);
  for (const [x, y, z, turn] of [[-0.28, 0.16, -0.22, 0.2], [-0.22, 0.2, 0.2, -0.25], [-0.26, 0.36, 0, 0.1]]) {
    const tender = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.42, 4, 8).rotateZ(Math.PI / 2), crust);
    tender.position.set(x, y, z);
    tender.rotation.set(0, turn, 0.12);
    tender.scale.y = 0.8;
    g.add(tender);
  }
  const potato = shiny('#f2c546', 30);
  for (let i = 0; i < 11; i++) {
    const fry = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.62, 0.085), potato);
    fry.position.set(0.2 + (i % 3) * 0.13, 0.22 + (i % 2) * 0.08, -0.36 + Math.floor(i / 3) * 0.22);
    fry.rotation.set(((i * 7) % 5 - 2) * 0.16, i, ((i * 3) % 5 - 2) * 0.14);
    g.add(fry);
  }
  g.scale.setScalar(1.15);
  return g;
}

/** @return {!THREE.Group} The bronze bunny from beside Olin Library, hopping. */
function bunnyMesh() {
  const g = new THREE.Group();
  const bronze = shiny('#b5813f', 110);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bronze);
  body.scale.set(1.15, 0.95, 0.85);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), bronze);
  head.position.set(0.38, 0.42, 0);
  g.add(body, head);
  for (const z of [0.09, -0.09]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.55, 4, 6), bronze);
    ear.position.set(0.3, 0.9, z);
    ear.rotation.z = 0.25;
    g.add(ear);
  }
  g.scale.setScalar(1.4);
  return g;
}

/** @return {!THREE.Group} Wet paint in club-ad colors, as on the South 40 Underpass, and the can it came from. */
function paintMesh() {
  const g = new THREE.Group();
  [['#ffd21f', 1.65, 0, 0], ['#12a150', 0.72, 0.85, 0.75], ['#e8262f', 0.62, -0.95, 0.5], ['#2f8df0', 0.55, 0.1, -1.05]]
      .forEach(([color, radius, x, z], i) => {
        const blob = new THREE.Mesh(blobGeometry(radius, i), new THREE.MeshPhongMaterial({color, shininess: 140,
          specular: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true,
          polygonOffsetFactor: -4 - i}));
        blob.position.set(x, i * 0.01, z);
        blob.renderOrder = i;
        g.add(blob);
      });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.62, 14).rotateZ(Math.PI / 2), shiny('#dfe3e8', 140));
  can.position.set(-0.2, 0.3, 0.1);
  can.rotation.y = 0.5;
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.3, 14, 1, true).rotateZ(Math.PI / 2), shiny('#a51417', 60));
  const inside = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.64, 14).rotateZ(Math.PI / 2), shiny('#ffd21f', 140));
  can.add(label, inside);
  g.add(can);
  return g;
}

/** @return {!THREE.BufferGeometry} A flat splat with a lobed edge, a different one for each seed. */
function blobGeometry(radius, seed) {
  const shape = new THREE.Shape();
  const points = 40;
  for (let i = 0; i <= points; i++) {
    const a = i / points * Math.PI * 2;
    const r = radius * (1 + 0.13 * Math.sin(a * 5 + seed * 2) + 0.08 * Math.sin(a * 8 + seed));
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/** @return {!THREE.Group} An inflatable couch in WashU red, towed behind as a shield. */
function couchMesh() {
  const g = new THREE.Group();
  const vinyl = shiny('#b5121b', 140);
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.2, 4, 10).rotateX(Math.PI / 2), vinyl);
  const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.2, 4, 10).rotateX(Math.PI / 2), vinyl);
  back.position.set(-0.35, 0.42, 0);
  g.add(seat, back);
  for (const z of [0.82, -0.82]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.45, 4, 8).rotateZ(Math.PI / 2), vinyl);
    arm.position.set(-0.05, 0.25, z);
    g.add(arm);
  }
  return g;
}

/** @return {!THREE.Group} A cup of milk tea, tapioca pearls at the bottom and a fat straw through the lid. */
function cupMesh() {
  const g = new THREE.Group();
  const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.62, 14), shiny('#d3a273', 120));
  const pearls = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.23, 0.18, 14), shiny('#2b1710', 120));
  pearls.position.y = -0.22;
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), shiny('#f6f2ea', 140));
  lid.position.y = 0.31;
  lid.scale.y = 0.5;
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.6, 8), shiny('#c8202c', 90));
  straw.position.set(0.05, 0.6, 0);
  straw.rotation.z = -0.2;
  g.add(tea, pearls, lid, straw);
  return g;
}

/** @type {?THREE.Group} The shuttle, built once and copied for each ride. */
let shuttleModel = null;

/** @return {!THREE.Group} The campus shuttle bus, worn over a kart facing +x, its driver's head out of the roof. */
function shuttleMesh() {
  if (!shuttleModel) {
    shuttleModel = new THREE.Group();
    const face = (width, draw) => new THREE.MeshPhongMaterial({map: busTexture(width, draw), shininess: 80, specular: '#777777'});
    const glass = '#1b2733';
    const side = face(512, (g) => {
      g.fillStyle = glass;
      for (let x = 18; x < 490; x += 80) g.fillRect(x, 16, 70, 44);
      g.fillStyle = '#ffffff';
      g.font = 'italic 900 40px Arial, sans-serif';
      g.fillText('CIRCULATOR', 256, 91);
    });
    const front = face(256, (g) => {
      g.fillStyle = glass;
      g.fillRect(20, 14, 216, 50);
      g.fillStyle = '#fff3b0';
      g.fillRect(16, 100, 38, 18);
      g.fillRect(202, 100, 38, 18);
    });
    const back = face(256, (g) => {
      g.fillStyle = glass;
      g.fillRect(36, 12, 184, 42);
      g.fillStyle = '#ffffff';
      g.font = 'italic 900 32px Arial, sans-serif';
      g.fillText('CIRCULATOR', 128, 88);
      g.fillStyle = '#ff3b30';
      g.fillRect(10, 106, 34, 16);
      g.fillRect(212, 106, 34, 16);
    });
    const roof = shiny('#f4f4f1', 60);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(4.7, 1.2, 1.96), [front, back, roof, roof, side, side]);
    shell.position.set(0.1, 0.92, 0);
    shuttleModel.add(shell);
  }
  return shuttleModel.clone();
}

/**
 * @param {number} width
 * @param {function(!CanvasRenderingContext2D)} draw Adds windows, lights and lettering, centered on the point given.
 * @return {!THREE.CanvasTexture} One face of the shuttle: white over a WashU red band.
 */
function busTexture(width, draw) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4f1';
  g.fillRect(0, 0, width, 128);
  g.fillStyle = '#a51417';
  g.fillRect(0, 70, width, 40);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  draw(g);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** @return {!THREE.MeshPhongMaterial} A glassy item box with a white paw print on every face. */
function boxMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const fill = g.createRadialGradient(64, 64, 10, 64, 64, 90);
  fill.addColorStop(0, 'rgba(255,255,255,0.35)');
  fill.addColorStop(1, 'rgba(255,255,255,0.7)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 8;
  g.strokeRect(4, 4, 120, 120);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(64, 76, 19, 16, 0, 0, Math.PI * 2);
  g.fill();
  for (const [x, y, r] of [[40, 52, 8.5], [54, 38, 9], [74, 38, 9], [88, 52, 8.5]]) {
    g.beginPath();
    g.ellipse(x, y, r * 0.85, r, 0, 0, Math.PI * 2);
    g.fill();
  }
  const face = new THREE.CanvasTexture(c);
  face.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshPhongMaterial({map: face, transparent: true, opacity: 0.85, shininess: 120,
    specular: '#ffffff', emissive: '#333333'});
}
