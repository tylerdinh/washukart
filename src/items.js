/**
 * @fileoverview Items, themed on WashU: rows of item boxes across the track
 * hand out one at a time. Whispers Boba is a boost and Bear Bucks three. A
 * Turkey Leg flies straight ahead and a Bronze Bunny hops after the racer
 * one place up, spinning out whoever they hit; a Lemonade Slick left behind
 * does the same to whoever drives through it. A WILD Couch towed behind
 * takes one hit, Forest's Roar spins out everyone ahead, and an Olympic
 * Torch carries a racer at the back a long way, untouchable.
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
  bucks: {name: 'Bear Bucks', does: '3 speed boosts', uses: 3, odds: [0, 0.2]},
  leg: {name: 'Turkey Leg', does: 'Throw it ahead', uses: 1, odds: [0.3, 0.1]},
  bunny: {name: 'Bronze Bunny', does: 'Hits the kart ahead', uses: 1, odds: [0.05, 0.15]},
  lemonade: {name: 'Lemonade Slick', does: 'Drop it behind', uses: 1, odds: [0.3, 0.05]},
  couch: {name: 'WILD Couch', does: 'Blocks one hit', uses: 1, odds: [0.15, 0.05]},
  roar: {name: "Forest's Roar", does: 'Spins all ahead', uses: 1, odds: [0, 0.1]},
  torch: {name: 'Olympic Torch', does: 'Long boost', uses: 1, odds: [0, 0.2]},
};

/** Where the boxes in a row sit across the track, as fractions of its half width. */
const ROW_OFFSETS = [-0.66, -0.22, 0.22, 0.66];
const TOKEN_RESPAWN = 3;
/** Seconds of boost from a boba, and from each of three Bear Bucks. */
const BOBA_BOOST = 1.6;
const BUCK_BOOST = 1.1;
const LEG_SPEED = 46;
const LEG_LIFE = 3.5;
/** The Bronze Bunny: how fast it hops, how sharply it turns after its target, in radians a second, and for how long. */
const BUNNY_SPEED = 40;
const BUNNY_TURN = 3;
const BUNNY_LIFE = 6;
const SLICK_LIFE = 30;
/** Seconds a WILD Couch stays in tow if nothing hits it. */
const COUCH_LIFE = 15;
/** Seconds of boost from the Olympic Torch, untouchable throughout. */
const TORCH_TIME = 3;
/** How far over or under a box a kart can be and still take it, in meters. */
const REACH_UP = 3;

/** Seconds Forest's Roar's shockwave takes to spread, and how far it spreads, for show. */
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
    this.flame = new THREE.SpriteMaterial({map: glowTexture(), color: '#ff9a3c', blending: THREE.AdditiveBlending,
      depthWrite: false});
  }

  /** Empties the track of everything thrown, dropped, towed and spreading. */
  clear() {
    for (const list of [this.legs, this.bunnies, this.slicks, this.couches, this.torches, this.roars, this.coins]) {
      for (const thing of list || []) this.group.remove(thing.mesh);
    }
    this.legs = [];
    this.bunnies = [];
    this.slicks = [];
    this.couches = [];
    this.torches = [];
    this.roars = [];
    /** @type {!Array<{owner: !Object, mesh: !THREE.Object3D}>} Bear Bucks circling whoever holds them. */
    this.coins = [];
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
   * carrying the Olympic Torch shrugs it off.
   * @param {!Object} r
   * @param {function(string, !Object)} onEvent Told 'hit', or 'blocked' when a couch took it.
   * @return {boolean} Whether anything stopped the item.
   */
  strike(r, onEvent) {
    if (this.torches.some((t) => t.owner === r)) return true;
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

    for (const leg of [...this.legs]) {
      leg.age += dt;
      this.fly(leg, dt);
      leg.mesh.position.set(leg.x, leg.y + 0.8, leg.z);
      leg.mesh.rotation.y += dt * 14;
      if (leg.age > LEG_LIFE || hitWhoever(leg, 1.6)) this.remove(this.legs, leg);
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

    for (const slick of [...this.slicks]) {
      slick.age += dt;
      if (slick.age > SLICK_LIFE || hitWhoever(slick, 1.9, true)) this.remove(this.slicks, slick);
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
    for (const coin of [...this.coins]) {
      const r = coin.owner;
      if (r.item !== 'bucks' || coin.index >= r.uses) {
        this.remove(this.coins, coin);
        continue;
      }
      const a = this.time * 3 + coin.index * Math.PI * 2 / 3;
      coin.mesh.position.set(r.kart.x + Math.cos(a) * 1.9, r.kart.y + 1.3, r.kart.z + Math.sin(a) * 1.9);
      coin.mesh.rotation.y = -a;
    }
    for (const r of racers) {
      if (r.item === 'bucks' && !this.coins.some((c) => c.owner === r)) {
        for (let index = 0; index < r.uses; index++) {
          const mesh = coinMesh();
          this.group.add(mesh);
          this.coins.push({owner: r, index, mesh});
        }
      }
    }
    for (const torch of [...this.torches]) {
      torch.age += dt;
      const k = torch.owner.kart;
      torch.mesh.position.set(k.x, k.y + 2.6, k.z);
      torch.fire.scale.setScalar(1.3 + Math.random() * 0.5);
      if (torch.age > TORCH_TIME) this.remove(this.torches, torch);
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
    } else if (item === 'bucks') {
      k.boost(BUCK_BOOST);
    } else if (item === 'leg') {
      this.legs.push(launch(legMesh(), LEG_SPEED));
    } else if (item === 'bunny') {
      this.bunnies.push({...launch(bunnyMesh(), BUNNY_SPEED), target: place > 0 ? racers[place - 1] : null});
    } else if (item === 'lemonade') {
      const x = k.x - fx * 3.2;
      const z = k.z - fz * 3.2;
      const mesh = slickMesh();
      mesh.position.set(x, this.world.heightAt(x, z, k.y) + 0.12, z);
      mesh.quaternion.setFromUnitVectors(UP, this.world.normalAt(x, z));
      this.group.add(mesh);
      this.slicks.push({mesh, owner: racer, age: 0, x, y: mesh.position.y, z});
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
    } else if (item === 'torch') {
      k.boost(TORCH_TIME);
      const {mesh, fire} = torchMesh(this.flame);
      this.group.add(mesh);
      this.torches.push({mesh, fire, owner: racer, age: 0});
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
  for (const [name, {odds: [first, last]}] of Object.entries(ITEMS)) {
    r -= first + (last - first) * place;
    if (r <= 0) return name;
  }
  return 'boba';
}

const shiny = (color, shininess = 90) => new THREE.MeshPhongMaterial({color, shininess, specular: '#ffffff'});

/** @return {!THREE.Group} A roast turkey leg, bone and all. */
function legMesh() {
  const g = new THREE.Group();
  const meat = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), shiny('#9a4f1c', 60));
  meat.scale.set(1.45, 1, 1);
  meat.position.x = 0.2;
  const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 8).rotateZ(Math.PI / 2), shiny('#f1e6cf', 30));
  bone.position.x = -0.45;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), bone.material);
  knob.position.x = -0.75;
  g.add(meat, bone, knob);
  return g;
}

/** @return {!THREE.Group} The bronze bunny from beside Olin Library, hopping. */
function bunnyMesh() {
  const g = new THREE.Group();
  const bronze = shiny('#8a6233', 110);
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
  return g;
}

/** @return {!THREE.Group} A puddle of frozen lemonade with lemon slices in it. */
function slickMesh() {
  const g = new THREE.Group();
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.9, 24).rotateX(-Math.PI / 2),
      new THREE.MeshPhongMaterial({color: '#f3d64a', shininess: 140, specular: '#ffffff', transparent: true, opacity: 0.88,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4}));
  g.add(puddle);
  const peel = shiny('#f2c21b', 60);
  const pith = shiny('#fff8d6', 20);
  for (const [x, z] of [[0.6, 0.3], [-0.5, 0.6], [0.1, -0.7]]) {
    const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 14), peel);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14), pith);
    slice.position.set(x, 0.03, z);
    inner.position.set(x, 0.035, z);
    g.add(slice, inner);
  }
  return g;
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

/** @return {!THREE.Mesh} A gold Bear Buck, a paw stamped on it. */
function coinMesh() {
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 18).rotateX(Math.PI / 2),
      new THREE.MeshPhongMaterial({color: '#f2c230', shininess: 160, specular: '#fff6c2', emissive: '#4a3300'}));
  return coin;
}

/**
 * @param {!THREE.SpriteMaterial} flame
 * @return {{mesh: !THREE.Group, fire: !THREE.Sprite}} The Olympic torch held high, alight.
 */
function torchMesh(flame) {
  const mesh = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.07, 0.9, 10), shiny('#d9b24a', 150));
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.16, 0.2, 12), handle.material);
  cup.position.y = 0.5;
  const fire = new THREE.Sprite(flame);
  fire.position.y = 0.95;
  mesh.add(handle, cup, fire);
  return {mesh, fire};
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
