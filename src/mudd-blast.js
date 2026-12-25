/**
 * @fileoverview The two explosions in Mudd Ball: the big one in the net when
 * a goal goes in, and the one a rammed kart goes up in. Each is a flash, a
 * shockwave, a ball of chunky fire that cools into its side's color, and bits
 * thrown out of it. Everything's made up front and used again, as making or
 * first drawing something in the middle of play stalls a phone.
 */

import * as THREE from 'three';
import {prefersTouch} from './input.js';
import {blob} from './mudd-stadium.js';
import {glowTexture} from './textures.js';

/**
 * How each goes off: lumps of fire, how far they're thrown and how big they
 * get, in meters, and how long they last, in seconds; bits, and how fast
 * they're thrown; how far the shockwave reaches and how long it takes; and how
 * wide the flash is.
 */
const KINDS = {
  goal: {lumps: 28, reach: 8, lump: 3.6, burn: 1.05, bits: 52, throw: 25, wave: 24, spread: 0.6, flash: 18},
  wreck: {lumps: 14, reach: 3.6, lump: 2, burn: 0.75, bits: 22, throw: 14, wave: 8.5, spread: 0.36, flash: 7},
};
/** How many karts can be going up at once. */
const WRECKS = 3;
/** Seconds the flash lasts, and that a bit takes to shrink away at the end. */
const FLASH = 0.12;
const SHRINK = 0.35;
/** Seconds between flashes at the least: more than three a second can set off a seizure. */
const FLASH_GAP = 0.6;
/** The share of it all a phone draws. */
const PHONE = 0.6;
const FALL = 16;
/** Nearer the camera than this, in meters, it all thins out to nothing, so it never hides the player's own kart. */
const CLEAR = 9;
/** What fire starts and ends as; in between it's its side's color, or honey and embers. */
const WHITE = new THREE.Color('#fffbe8');
const SOOT = new THREE.Color('#1d1512');
const HONEY = new THREE.Color('#ffb21a');
const EMBER = new THREE.Color('#d9480f');
const RUBBER = new THREE.Color('#17171a');
const CHROME = new THREE.Color('#d9dde4');

const between = (lo, hi) => lo + Math.random() * (hi - lo);
const dummy = new THREE.Object3D();

/** @return {!THREE.LatheGeometry} A drop of honey, about a meter high. */
function drop() {
  return new THREE.LatheGeometry([[0, -0.5], [0.3, -0.38], [0.38, -0.12], [0.22, 0.2], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 8);
}

/** @return {!THREE.ShaderMaterial} A bubble seen only at its rim. */
function waveMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {color: {value: new THREE.Color()}, strength: {value: 0}},
    vertexShader: `
      varying float rim;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        rim = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-at.xyz)));
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float strength;
      varying float rim;
      void main() {
        gl_FragColor = vec4(color, strength * pow(rim, 3.5));
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

/**
 * Fire, in lumps: hottest where it faces the eye, cooling in patches from
 * white through its hot color and its side's to soot, and burning away in
 * holes. Solid all the while, so lumps over one another cost a phone little;
 * close to the camera it thins out in dots.
 */
function fireMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {white: {value: WHITE}, soot: {value: SOOT}},
    vertexShader: `
      attribute vec3 hot;
      attribute vec3 cool;
      attribute vec2 burn;
      varying vec3 vHot;
      varying vec3 vCool;
      varying vec3 vAt;
      varying float vBurn;
      varying float vFacing;
      varying float vNear;
      float lumps(vec3 p) {
        return sin(p.x * 3.1 + p.y * 1.7) * sin(p.y * 2.9 - p.z * 2.1) * sin(p.z * 3.3 + p.x * 1.3);
      }
      void main() {
        vHot = hot;
        vCool = cool;
        vBurn = burn.x;
        vAt = position + burn.y;
        vec3 p = position * (1.0 + 0.34 * lumps(vAt * 1.25 - vec3(0.0, burn.x * 1.6, 0.0)));
        vec4 at = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        vec3 n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * position);
        vFacing = max(0.0, dot(n, normalize(-at.xyz)));
        vNear = clamp((length(at.xyz) - 3.0) / ${(CLEAR - 3).toFixed(1)}, 0.0, 1.0);
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      uniform vec3 white;
      uniform vec3 soot;
      varying vec3 vHot;
      varying vec3 vCool;
      varying vec3 vAt;
      varying float vBurn;
      varying float vFacing;
      varying float vNear;
      void main() {
        vec2 dot = mod(gl_FragCoord.xy, 4.0);
        if (fract(dot.x * 0.5 + dot.y * 0.25 + floor(dot.x * 0.5) * 0.125 + floor(dot.y * 0.5) * 0.0625) >= vNear) discard;
        vec3 p = vAt * 4.0 + vec3(0.0, -vBurn * 5.0, 0.0);
        float patches = sin(p.x + 1.7 * sin(p.y * 1.3)) * sin(p.y + 1.5 * sin(p.z * 1.1)) * sin(p.z + 1.6 * sin(p.x * 1.2));
        float heat = 1.18 - vBurn * 1.35 + patches * 0.3 * smoothstep(0.05, 0.4, vBurn) + (vFacing - 0.6) * 0.45;
        if (heat < 0.02) discard;
        vec3 c = heat > 0.8 ? mix(vHot, white, min(1.0, (heat - 0.8) * 5.0))
            : heat > 0.42 ? mix(vCool, vHot, (heat - 0.42) / 0.38)
            : mix(soot, vCool, heat / 0.42);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** One explosion's worth of parts, to set off again and again. */
class Blast {
  constructor(kind) {
    this.kind = {...KINDS[kind]};
    const phone = prefersTouch();
    if (phone) for (const part of ['lumps', 'bits']) this.kind[part] = Math.round(this.kind[part] * PHONE);
    this.age = Infinity;
    this.group = new THREE.Group();
    this.group.visible = false;
    const {lumps, bits} = this.kind;
    this.fire = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, phone ? 2 : 4), fireMaterial(), lumps);
    for (const [name, size] of [['hot', 3], ['cool', 3], ['burn', 2]]) {
      this.fire.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(lumps * size), size));
    }
    this.junk = new THREE.InstancedMesh(kind === 'wreck' ? new THREE.BoxGeometry(1, 0.35, 0.6) : drop(), new THREE.MeshLambertMaterial(), bits);
    // A wreck throws its wheels, a goal drops of honey.
    this.tires = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 12), new THREE.MeshLambertMaterial(), 4);
    this.tires.visible = kind === 'wreck';
    for (const mesh of [this.fire, this.junk, this.tires]) mesh.frustumCulled = false;
    for (const mesh of [this.junk, this.tires]) {
      for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, WHITE);
    }
    this.wave = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), waveMaterial());
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
    this.glare = blob(1, '#fff', 1);
    this.glare.material.blending = THREE.AdditiveBlending;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTexture(), transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending}));
    this.group.add(this.fire, this.junk, this.tires, this.wave, this.ring, this.glare, this.flash);
    this.lumps = Array.from({length: lumps}, () => ({}));
    this.bits = Array.from({length: bits + 4}, () => ({p: [0, 0, 0], v: [0, 0, 0], turn: [0, 0, 0], spin: [0, 0, 0]}));
  }

  /**
   * Sets it off.
   * @param {!Array<number>} at Where, on the pitch.
   * @param {!Array<number>} push Which way it all leans, in m/s.
   * @param {{color: string, bright: string}} side Whose colors it's in.
   * @param {boolean} flash Whether it may flash.
   */
  fireOff(at, push, side, flash) {
    const {kind} = this;
    const [color, bright] = [new THREE.Color(side.color), new THREE.Color(side.bright)];
    Object.assign(this, {age: 0, at: [...at]});
    this.group.visible = true;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.flashes = flash && !calm;
    this.wave.visible = this.ring.visible = !calm;
    const lean = push.map((a) => a / kind.throw);
    const {hot, cool, burn} = this.fire.geometry.attributes;
    this.lumps.forEach((lump, i) => {
      const [a, up] = [between(0, Math.PI * 2), between(-0.25, 1)];
      const flat = Math.sqrt(1 - up * up);
      const far = kind.reach * between(0.25, 1);
      Object.assign(lump, {
        to: [Math.cos(a) * flat + lean[0], up + lean[1], Math.sin(a) * flat + lean[2]].map((n) => n * far),
        size: kind.lump * between(0.55, 1) * (1.25 - 0.5 * far / kind.reach), wait: between(0, 0.09), burn: kind.burn * between(0.6, 1),
        turn: between(0, 6),
      });
      (i % 3 ? bright : HONEY).toArray(hot.array, i * 3);
      (i % 3 ? color : EMBER).toArray(cool.array, i * 3);
      burn.setY(i, between(0, 20));
    });
    hot.needsUpdate = cool.needsUpdate = true;
    this.bits.forEach((bit, i) => {
      const tire = i >= kind.bits;
      const [a, up] = [between(0, Math.PI * 2), between(0.15, 1)];
      const v = kind.throw * between(0.35, 1);
      const flat = Math.sqrt(1 - up * up);
      Object.assign(bit, {
        p: [...at], v: [Math.cos(a) * flat * v + push[0], up * v + push[1], Math.sin(a) * flat * v + push[2]],
        turn: [between(0, 6), between(0, 6), 0], spin: [between(-14, 14), between(-14, 14), between(-14, 14)],
        size: tire ? 1 : kind.lump * between(0.12, 0.24), life: between(1.2, 2.1),
      });
      if (tire) this.tires.setColorAt(i - kind.bits, RUBBER);
      else this.junk.setColorAt(i, this.tires.visible ? [color, color, CHROME, RUBBER][i % 4] : [color, bright, HONEY, HONEY][i % 4]);
    });
    this.junk.instanceColor.needsUpdate = this.tires.instanceColor.needsUpdate = true;
    this.wave.position.fromArray(at);
    this.wave.material.uniforms.color.value.copy(bright);
    this.ring.position.set(at[0], 0.08, at[2]);
    this.ring.material.color.copy(bright);
    this.glare.position.set(at[0], 0.07, at[2]);
    this.glare.material.color.copy(bright);
    this.flash.position.fromArray(at);
  }

  /**
   * Moves it on, until there's nothing left of it.
   * @param {number} dt Seconds.
   * @param {!THREE.Vector3} eye Where the camera is, on the pitch.
   */
  update(dt, eye) {
    if (!this.group.visible) return;
    this.age += dt;
    const {age, kind, at} = this;
    const {burn} = this.fire.geometry.attributes;
    let left = age < kind.spread;
    this.lumps.forEach((lump, i) => {
      const t = Math.min(1, Math.max(0, (age - lump.wait) / lump.burn));
      const out = 1 - (1 - t) ** 3;
      const size = t < 1 ? lump.size * (t < 0.2 ? Math.sqrt(t / 0.2) : 1 - 0.45 * (t - 0.2) / 0.8) : 0;
      dummy.position.set(at[0] + lump.to[0] * out, Math.max(0.2, at[1] + lump.to[1] * out), at[2] + lump.to[2] * out);
      dummy.rotation.set(lump.turn, lump.turn + t * 2, 0);
      dummy.scale.setScalar(Math.max(0.0001, size));
      dummy.updateMatrix();
      this.fire.setMatrixAt(i, dummy.matrix);
      burn.setX(i, t);
      left ||= t < 1;
    });
    this.bits.forEach((bit, i) => {
      const {p, v} = bit;
      v[1] -= FALL * dt;
      for (const n of [0, 1, 2]) {
        p[n] += v[n] * dt;
        bit.turn[n] += bit.spin[n] * dt;
      }
      if (p[1] < 0.2) {
        p[1] = 0.2;
        v[1] = Math.abs(v[1]) * 0.4;
        for (const n of [0, 2]) v[n] *= 0.6;
        bit.spin = bit.spin.map((a) => a * 0.5);
      }
      dummy.position.fromArray(p);
      dummy.rotation.set(...bit.turn);
      const near = Math.min(1, Math.max(0, (Math.hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z) - 3) / (CLEAR - 3)));
      dummy.scale.setScalar(Math.max(0.0001, bit.size * near * Math.min(1, (bit.life - age) / SHRINK)));
      dummy.updateMatrix();
      if (i < kind.bits) this.junk.setMatrixAt(i, dummy.matrix);
      else this.tires.setMatrixAt(i - kind.bits, dummy.matrix);
      left ||= age < bit.life;
    });
    for (const mesh of [this.fire, this.junk, this.tires]) mesh.instanceMatrix.needsUpdate = true;
    burn.needsUpdate = true;

    const t = Math.min(1, age / kind.spread);
    const out = 1 - (1 - t) ** 2.5;
    this.wave.scale.setScalar(0.1 + kind.wave * 0.75 * out);
    this.wave.material.uniforms.strength.value = 0.85 * (1 - t);
    this.ring.scale.setScalar(0.1 + kind.wave * out);
    this.ring.material.opacity = 0.9 * (1 - t);
    this.glare.scale.setScalar(kind.wave * 1.7);
    this.glare.material.opacity = 0.8 * Math.max(0, 1 - age / (kind.burn * 0.8));
    this.flash.scale.setScalar(kind.flash * (0.7 + 0.5 * age / FLASH));
    this.flash.material.opacity = Math.max(0, 1 - age / FLASH);
    this.flash.visible = this.flashes && age < FLASH;
    this.group.visible = left;
  }
}

/** Every explosion on a pitch. */
export class Blasts {
  constructor() {
    this.group = new THREE.Group();
    this.sinceFlash = Infinity;
    this.goal = new Blast('goal');
    this.wrecks = Array.from({length: WRECKS}, () => new Blast('wreck'));
    this.group.add(...this.all.map((blast) => blast.group));
  }

  /** @return {!Array<!Blast>} */
  get all() {
    return [this.goal, ...this.wrecks];
  }

  /** @return {boolean} Whether it's long enough since the last flash for another. */
  mayFlash() {
    if (this.sinceFlash < FLASH_GAP) return false;
    this.sinceFlash = 0;
    return true;
  }

  /** A goal, thrown back out of the net the ball went into. */
  score({x, y, z}, side) {
    this.goal.fireOff([x, Math.max(2.5, y), z], [x > 0 ? -9 : 9, 3, 0], side, this.mayFlash());
  }

  /** A kart rammed, carrying on some of the way it was going. */
  wreck([x, y, z], v, side) {
    const oldest = this.wrecks.reduce((a, b) => (b.age > a.age ? b : a));
    oldest.fireOff([x, y + 0.5, z], [v[0] * 0.3, 3, v[2] * 0.3], side, this.mayFlash());
  }

  /**
   * @param {number} dt Seconds.
   * @param {!THREE.Vector3} eye Where the camera is, on the pitch.
   */
  update(dt, eye) {
    this.sinceFlash += dt;
    for (const blast of this.all) blast.update(dt, eye);
  }

  /** Clears away whatever's still going off. */
  clear() {
    for (const blast of this.all) Object.assign(blast, {age: Infinity}).group.visible = false;
  }
}
