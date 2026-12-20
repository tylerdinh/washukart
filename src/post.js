/**
 * @fileoverview The finishing pass that gives the PS2-era look: the scene is
 * rendered small, blended with the last frame into ghost trails at speed,
 * its bright parts are blurred into a soft bloom, and the result gets a
 * punchy color grade and vignette before it is scaled up.
 */

import * as THREE from 'three';

const FULLSCREEN_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const GHOST = `
  uniform sampler2D current;
  uniform sampler2D previous;
  uniform float amount;
  varying vec2 vUv;
  void main() {
    gl_FragColor = vec4(mix(texture2D(current, vUv).rgb, texture2D(previous, vUv).rgb, amount), 1.0);
  }`;

const BRIGHT = `
  uniform sampler2D source;
  uniform float threshold;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(source, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor = vec4(c * smoothstep(threshold, threshold + 0.35, l), 1.0);
  }`;

const BLUR = `
  uniform sampler2D source;
  uniform vec2 direction;
  varying vec2 vUv;
  void main() {
    vec3 sum = texture2D(source, vUv).rgb * 0.227;
    sum += texture2D(source, vUv + direction * 1.385).rgb * 0.316;
    sum += texture2D(source, vUv - direction * 1.385).rgb * 0.316;
    sum += texture2D(source, vUv + direction * 3.231).rgb * 0.070;
    sum += texture2D(source, vUv - direction * 3.231).rgb * 0.070;
    gl_FragColor = vec4(sum, 1.0);
  }`;

const COMPOSITE = `
  uniform sampler2D scene;
  uniform sampler2D bloom;
  uniform float strength;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(scene, vUv).rgb + texture2D(bloom, vUv).rgb * strength;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 1.28);
    c = (c - 0.5) * 1.06 + 0.5;
    c *= vec3(1.0, 1.0, 1.04);
    vec2 d = vUv - 0.5;
    c *= 1.0 - dot(d, d) * 0.55;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

export class Post {
  /** @param {!THREE.WebGLRenderer} renderer */
  constructor(renderer) {
    this.renderer = renderer;
    const options = {type: THREE.HalfFloatType};
    this.sceneTarget = new THREE.WebGLRenderTarget(1, 1, {...options, depthBuffer: true});
    this.blurA = new THREE.WebGLRenderTarget(1, 1, options);
    this.blurB = new THREE.WebGLRenderTarget(1, 1, options);
    // Two frames of history, swapped each frame, for the ghost trails.
    this.history = [new THREE.WebGLRenderTarget(1, 1, options), new THREE.WebGLRenderTarget(1, 1, options)];
    this.fresh = true;
    /** How much of the last frame lingers, 0 for none. */
    this.ghost = 0;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.screen = new THREE.Scene();
    this.screen.add(this.quad);
    const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false,
    });
    this.ghostPass = pass(GHOST, {current: {value: null}, previous: {value: null}, amount: {value: 0}});
    this.bright = pass(BRIGHT, {source: {value: null}, threshold: {value: 0.78}});
    this.blur = pass(BLUR, {source: {value: null}, direction: {value: new THREE.Vector2()}});
    this.composite = pass(COMPOSITE, {scene: {value: null}, bloom: {value: null}, strength: {value: 0.55}});
  }

  /**
   * Matches the render targets to the drawing buffer.
   * @param {number} width
   * @param {number} height
   */
  setSize(width, height) {
    this.sceneTarget.setSize(width, height);
    for (const t of this.history) t.setSize(width, height);
    this.fresh = true;
    const w = Math.max(1, Math.round(width / 4));
    const h = Math.max(1, Math.round(height / 4));
    this.blurA.setSize(w, h);
    this.blurB.setSize(w, h);
    this.texel = [1 / w, 1 / h];
  }

  /** Drops the ghost history, after a cut, so the old view doesn't linger. */
  resetHistory() {
    this.fresh = true;
  }

  /**
   * Renders the scene with ghost trails and bloom to the canvas.
   * @param {!THREE.Scene} scene
   * @param {!THREE.Camera} camera
   */
  render(scene, camera) {
    const r = this.renderer;
    r.setRenderTarget(this.sceneTarget);
    r.render(scene, camera);
    const [next, previous] = this.history;
    this.ghostPass.uniforms.amount.value = this.fresh ? 0 : this.ghost;
    this.run(this.ghostPass, {current: this.sceneTarget.texture, previous: previous.texture}, next);
    this.history.reverse();
    this.fresh = false;
    const frame = next.texture;
    this.run(this.bright, {source: frame}, this.blurA);
    for (let i = 0; i < 2; i++) {
      this.blur.uniforms.direction.value.set(this.texel[0] * (i + 1), 0);
      this.run(this.blur, {source: this.blurA.texture}, this.blurB);
      this.blur.uniforms.direction.value.set(0, this.texel[1] * (i + 1));
      this.run(this.blur, {source: this.blurB.texture}, this.blurA);
    }
    this.run(this.composite, {scene: frame, bloom: this.blurA.texture}, null);
  }

  /** Draws one full-screen pass into a target, or the canvas for null. */
  run(material, inputs, target) {
    for (const [k, v] of Object.entries(inputs)) material.uniforms[k].value = v;
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.screen, this.camera);
  }
}
