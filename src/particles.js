/**
 * @fileoverview Short-lived particles: drift sparks, boost flames, dust and
 * smoke. All particles of a blend mode draw as one point cloud, so hundreds
 * cost a single draw call.
 */

import * as THREE from 'three';

const VERTEX = `
  attribute float size;
  attribute float alpha;
  attribute vec3 tint;
  uniform float scale;
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    vAlpha = alpha;
    vTint = tint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;

const FRAGMENT = `
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float soft = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(vTint, vAlpha * soft);
  }`;

/** One blend mode's pool of particles. */
class Pool {
  constructor(scene, max, blending) {
    this.max = max;
    this.next = 0;
    this.items = Array.from({length: max}, () => ({life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      size: 0, grow: 0, gravity: 0, drag: 0, color: new THREE.Color(), fade: 1}));
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
    this.size = new THREE.BufferAttribute(new Float32Array(max), 1);
    this.alpha = new THREE.BufferAttribute(new Float32Array(max), 1);
    this.tint = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
    for (const a of [this.position, this.size, this.alpha, this.tint]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.position);
    g.setAttribute('size', this.size);
    g.setAttribute('alpha', this.alpha);
    g.setAttribute('tint', this.tint);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: {scale: {value: 300}},
      transparent: true, depthWrite: false, blending,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
  }

  spawn(p) {
    const item = this.items[this.next];
    this.next = (this.next + 1) % this.max;
    const {color = '#ffffff', ...motion} = p;
    Object.assign(item, {age: 0, grow: 0, gravity: 0, drag: 0, fade: 1}, motion);
    item.color.set(color);
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const p = this.items[i];
      if (p.age >= p.life) {
        // At no size too, or a phone still fills in every clear pixel of it.
        this.alpha.array[i] = this.size.array[i] = 0;
        continue;
      }
      p.age += dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = Math.min(1, p.age / p.life);
      this.position.array.set([p.x, p.y, p.z], i * 3);
      this.size.array[i] = p.size + p.grow * t;
      this.alpha.array[i] = p.fade * (1 - t);
      this.tint.array.set([p.color.r, p.color.g, p.color.b], i * 3);
    }
    for (const a of [this.position, this.size, this.alpha, this.tint]) a.needsUpdate = true;
  }
}

export class Particles {
  /** @param {!THREE.Scene} scene */
  constructor(scene) {
    this.glow = new Pool(scene, 500, THREE.AdditiveBlending);
    this.smoke = new Pool(scene, 300, THREE.NormalBlending);
  }

  /**
   * Matches point sizes to the camera, so a particle's size is in meters.
   * @param {!THREE.PerspectiveCamera} camera
   * @param {number} height Drawing buffer height in pixels.
   */
  setView(camera, height) {
    const scale = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    this.glow.material.uniforms.scale.value = scale;
    this.smoke.material.uniforms.scale.value = scale;
  }

  /** Adds a glowing particle (sparks, flames). */
  spark(p) {
    this.glow.spawn(p);
  }

  /** Adds a soft opaque particle (dust, smoke). */
  puff(p) {
    this.smoke.spawn(p);
  }

  /** @param {number} dt */
  update(dt) {
    this.glow.update(dt);
    this.smoke.update(dt);
  }
}
