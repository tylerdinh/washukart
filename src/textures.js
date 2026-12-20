/**
 * @fileoverview Painted textures, made on canvases at load so the game ships
 * no image files: stone and brick walls with windows, roofs, ground grain,
 * leaves and the sky.
 */

import * as THREE from 'three';
import {mulberry32} from './rng.js';

/**
 * Wraps a canvas as a tiling, filtered texture.
 * @param {!HTMLCanvasElement} canvas
 * @param {boolean=} color Whether it holds colors (sRGB) rather than data.
 * @return {!THREE.CanvasTexture}
 */
function toTexture(canvas, color = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** @return {!Array} A canvas and its 2D context. */
function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/**
 * Shifts a hex color's lightness by a random amount.
 * @return {string}
 */
function vary(hex, amount, rng) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, (rng() - 0.5) * amount);
  return `#${c.getHexString()}`;
}

/** Scatters fine speckles for surface grain. */
function speckle(g, w, h, count, rng, light = 'rgba(255,255,255,0.08)', dark = 'rgba(0,0,0,0.1)') {
  for (let i = 0; i < count; i++) {
    g.fillStyle = rng() < 0.5 ? light : dark;
    g.fillRect(rng() * w, rng() * h, 1 + rng() * 1.5, 1 + rng() * 1.5);
  }
}

/**
 * Lays courses of stone blocks with mortar lines over the whole canvas.
 * @param {!Array<string>=} accents Occasional colors mixed in among the base.
 */
function stoneCourses(g, w, h, base, mortar, course, rng, accents = []) {
  g.fillStyle = mortar;
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += course) {
    let x = -rng() * 30;
    while (x < w) {
      const bw = course * (1.4 + rng() * 1.6);
      const tone = accents.length && rng() < 0.45 ? accents[Math.floor(rng() * accents.length)] : base;
      g.fillStyle = vary(tone, 0.12, rng);
      g.fillRect(x + 1, y + 1, bw - 1.5, course - 1.5);
      x += bw;
    }
  }
}

/**
 * Collegiate Gothic granite with a pointed-arch window, one bay (4 m wide,
 * 3.6 m tall) per tile.
 * @return {!THREE.CanvasTexture}
 */
export function graniteWindowTexture() {
  const rng = mulberry32(11);
  const [c, g] = canvas2d(128, 128);
  stoneCourses(g, 128, 128, '#c79a85', '#d9c7b6', 18, rng, ['#b98a7a', '#d3a48c', '#a99b94', '#c98f74']);
  speckle(g, 128, 128, 1400, rng, 'rgba(255,255,255,0.1)', 'rgba(60,20,10,0.12)');
  // Limestone surround, then glass, under a pointed arch.
  const arch = (x0, x1, y0, y1) => {
    const mid = (x0 + x1) / 2;
    g.beginPath();
    g.moveTo(x0, y1);
    g.lineTo(x0, y0 + 14);
    g.quadraticCurveTo(x0, y0, mid, y0 - 8);
    g.quadraticCurveTo(x1, y0, x1, y0 + 14);
    g.lineTo(x1, y1);
    g.closePath();
  };
  g.fillStyle = '#ebe2d0';
  arch(40, 88, 30, 106);
  g.fill();
  const glass = g.createLinearGradient(0, 24, 0, 100);
  glass.addColorStop(0, '#8fb0d1');
  glass.addColorStop(0.45, '#3f5672');
  glass.addColorStop(1, '#1d2836');
  g.fillStyle = glass;
  arch(46, 82, 36, 100);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.beginPath();
  g.moveTo(50, 100);
  g.lineTo(62, 40);
  g.lineTo(68, 40);
  g.lineTo(56, 100);
  g.fill();
  g.fillStyle = '#ebe2d0';
  g.fillRect(62.5, 30, 3, 72);
  g.fillRect(46, 66, 36, 3);
  g.fillRect(36, 104, 56, 6);
  return toTexture(c);
}

/**
 * Brick with a white-framed sash window, one bay per tile.
 * @param {string} brick Base brick color.
 * @return {!THREE.CanvasTexture}
 */
export function brickWindowTexture(brick) {
  const rng = mulberry32(brick.length * 97 + brick.charCodeAt(1));
  const [c, g] = canvas2d(128, 128);
  g.fillStyle = '#cfc4b4';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0, row = 0; y < 128; y += 6, row++) {
    for (let x = row % 2 ? -8 : 0; x < 128; x += 16) {
      g.fillStyle = vary(brick, 0.14, rng);
      g.fillRect(x + 0.6, y + 0.6, 15, 5);
    }
  }
  speckle(g, 128, 128, 500, rng);
  g.fillStyle = '#f4f1ea';
  g.fillRect(42, 34, 44, 62);
  const glass = g.createLinearGradient(0, 38, 0, 92);
  glass.addColorStop(0, '#9fbad4');
  glass.addColorStop(1, '#2a3646');
  g.fillStyle = glass;
  g.fillRect(46, 38, 36, 54);
  g.fillStyle = '#f4f1ea';
  g.fillRect(46, 63, 36, 3);
  g.fillRect(62.5, 38, 3, 54);
  g.fillStyle = '#3c4a3a';
  g.fillRect(30, 34, 10, 62);
  g.fillRect(88, 34, 10, 62);
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} A glass curtain wall with slim mullions, one bay per tile. */
export function glassWallTexture() {
  const [c, g] = canvas2d(128, 128);
  const sky = g.createLinearGradient(0, 0, 128, 128);
  sky.addColorStop(0, '#a9cbe4');
  sky.addColorStop(0.5, '#5d86ab');
  sky.addColorStop(1, '#2f4a66');
  g.fillStyle = sky;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.moveTo(10, 128);
  g.lineTo(60, 0);
  g.lineTo(80, 0);
  g.lineTo(30, 128);
  g.fill();
  g.fillStyle = '#d8dde2';
  for (const x of [0, 64]) g.fillRect(x, 0, 4, 128);
  for (const y of [0, 64]) g.fillRect(0, y, 128, 3);
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} Polished stainless-steel panels, as on the Kemper Art Museum. */
export function steelPanelTexture() {
  const rng = mulberry32(43);
  const [c, g] = canvas2d(128, 128);
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 64) {
      const panel = g.createLinearGradient(x, y, x + 64, y + 32);
      const v = 185 + Math.floor(rng() * 40);
      panel.addColorStop(0, `rgb(${v},${v + 4},${v + 8})`);
      panel.addColorStop(0.5, `rgb(${v + 25},${v + 28},${v + 30})`);
      panel.addColorStop(1, `rgb(${v - 30},${v - 26},${v - 22})`);
      g.fillStyle = panel;
      g.fillRect(x + 1, y + 1, 62, 30);
    }
  }
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} Pale limestone with wide modern windows. */
export function limestoneWindowTexture() {
  const rng = mulberry32(47);
  const [c, g] = canvas2d(128, 128);
  stoneCourses(g, 128, 128, '#e4dac6', '#cfc3ab', 22, rng);
  const glass = g.createLinearGradient(0, 30, 0, 96);
  glass.addColorStop(0, '#8fb0d1');
  glass.addColorStop(1, '#25374c');
  g.fillStyle = glass;
  g.fillRect(12, 34, 104, 58);
  g.fillStyle = '#5b6168';
  for (const x of [12, 46, 80, 114]) g.fillRect(x, 34, 2, 58);
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} Smooth limestone, for trim and battlements. */
export function limestoneTexture() {
  const rng = mulberry32(5);
  const [c, g] = canvas2d(64, 64);
  stoneCourses(g, 64, 64, '#e9dfcb', '#d3c6ae', 16, rng);
  speckle(g, 64, 64, 300, rng);
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} Slate or shingle courses for pitched roofs. */
export function roofTexture(base) {
  const rng = mulberry32(base.charCodeAt(2) * 13);
  const [c, g] = canvas2d(64, 64);
  g.fillStyle = '#222';
  g.fillRect(0, 0, 64, 64);
  for (let y = 0, row = 0; y < 64; y += 8, row++) {
    for (let x = row % 2 ? -5 : 0; x < 64; x += 10) {
      g.fillStyle = vary(base, 0.12, rng);
      g.fillRect(x + 0.5, y + 0.5, 9.5, 7.5);
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(x + 0.5, y + 6, 9.5, 2);
    }
  }
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} Gravel and tar for flat roofs. */
export function flatRoofTexture() {
  const rng = mulberry32(17);
  const [c, g] = canvas2d(64, 64);
  g.fillStyle = '#6d6c68';
  g.fillRect(0, 0, 64, 64);
  speckle(g, 64, 64, 1400, rng, 'rgba(255,255,255,0.14)', 'rgba(0,0,0,0.2)');
  return toTexture(c);
}

/**
 * Neutral grain laid over the whole ground: grass blades, paving joints and
 * grit. Averages mid-gray so it can be multiplied in at double strength.
 * @return {!THREE.CanvasTexture}
 */
export function groundDetailTexture() {
  const rng = mulberry32(23);
  const [c, g] = canvas2d(256, 256);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 100 + Math.floor(rng() * 70);
    g.fillStyle = `rgb(${v},${v},${v})`;
    const x = rng() * 256;
    const y = rng() * 256;
    g.fillRect(x, y, 1, 1 + rng() * 3);
  }
  g.globalAlpha = 0.18;
  for (let i = 0; i < 40; i++) {
    const v = rng() < 0.5 ? 150 : 105;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath();
    g.arc(rng() * 256, rng() * 256, 8 + rng() * 24, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  return toTexture(c, false);
}

/** @return {!THREE.CanvasTexture} Worn asphalt with patches and cracks. */
export function asphaltTexture() {
  const rng = mulberry32(37);
  const [c, g] = canvas2d(256, 256);
  g.fillStyle = '#56585d';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 30; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(30,30,34,0.18)' : 'rgba(120,120,120,0.12)';
    g.beginPath();
    g.ellipse(rng() * 256, rng() * 256, 10 + rng() * 40, 6 + rng() * 20, rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  speckle(g, 256, 256, 9000, rng, 'rgba(255,255,255,0.13)', 'rgba(0,0,0,0.22)');
  g.strokeStyle = 'rgba(25,25,28,0.5)';
  g.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    let x = rng() * 256;
    let y = rng() * 256;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) g.lineTo(x += (rng() - 0.5) * 30, y += (rng() - 0.5) * 30);
    g.stroke();
  }
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} Concrete paving squares, for campus walks. */
export function pavingTexture() {
  const rng = mulberry32(41);
  const [c, g] = canvas2d(128, 128);
  g.fillStyle = '#b7ab98';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      g.fillStyle = vary('#dcd2bf', 0.06, rng);
      g.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  speckle(g, 128, 128, 2500, rng, 'rgba(255,255,255,0.1)', 'rgba(0,0,0,0.08)');
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} Clumps of leaves, for tree canopies. */
export function leafTexture() {
  const rng = mulberry32(29);
  const [c, g] = canvas2d(128, 128);
  g.fillStyle = '#8a8a8a';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    const v = 90 + Math.floor(rng() * 120);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath();
    g.ellipse(rng() * 128, rng() * 128, 2 + rng() * 3, 1 + rng() * 2, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  return toTexture(c, false);
}

/**
 * The sky, as an equirectangular canvas: a blue gradient down to a pale
 * horizon, with soft clouds in the band just above it.
 * @return {!THREE.CanvasTexture}
 */
export function skyTexture() {
  const rng = mulberry32(31);
  const [c, g] = canvas2d(2048, 512);
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#2f6fc0');
  sky.addColorStop(0.32, '#6fa6dc');
  sky.addColorStop(0.49, '#d6e6ef');
  sky.addColorStop(0.5, '#dfe9e6');
  sky.addColorStop(1, '#b8c9b0');
  g.fillStyle = sky;
  g.fillRect(0, 0, 2048, 512);
  const puff = (x, y, r, a) => {
    for (const dx of [-2048, 0, 2048]) {
      const grad = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      grad.addColorStop(0, `rgba(255,255,255,${a})`);
      grad.addColorStop(0.6, `rgba(250,250,255,${a * 0.5})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(x + dx, y, r * 2.2, r, 0, 0, Math.PI * 2);
      g.fill();
    }
  };
  for (let i = 0; i < 26; i++) {
    const x = rng() * 2048;
    const y = 120 + rng() * 110;
    const size = 18 + rng() * 26 * (y / 230);
    for (let k = 0; k < 7; k++) {
      puff(x + (rng() - 0.5) * size * 5, y + (rng() - 0.5) * size * 0.8, size * (0.6 + rng() * 0.7), 0.55);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** @return {!THREE.CanvasTexture} A soft round glow, for the sun and sparks. */
export function glowTexture() {
  const [c, g] = canvas2d(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,250,235,0.8)');
  grad.addColorStop(0.5, 'rgba(255,240,210,0.2)');
  grad.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
