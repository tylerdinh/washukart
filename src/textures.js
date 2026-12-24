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

/** Granite ashlar: even courses of large blocks, close in tone. */
function ashlar(g, size, rng) {
  const course = size / 8;
  g.fillStyle = '#cdb2a1';
  g.fillRect(0, 0, size, size);
  for (let y = 0, row = 0; y < size; y += course, row++) {
    let x = row % 2 ? -course * 0.9 : 0;
    while (x < size) {
      const w = course * (1.5 + rng() * 1.1);
      g.fillStyle = vary(rng() < 0.15 ? '#ad7c6d' : '#bb8b7a', 0.05, rng);
      g.fillRect(x + 1, y + 1, w - 2, course - 2);
      x += w;
    }
  }
  // Fine grain, as granite has.
  speckle(g, size, size, size * 14, rng, 'rgba(255,240,230,0.12)', 'rgba(70,30,20,0.12)');
}

/**
 * Collegiate Gothic granite with a tall pointed window: one bay wide and one
 * story tall per tile, so walls fitted to whole bays show whole windows.
 * @return {!THREE.CanvasTexture}
 */
export function graniteWindowTexture() {
  const rng = mulberry32(11);
  const [c, g] = canvas2d(256, 256);
  ashlar(g, 256, rng);
  const lancet = (x0, x1, top, bottom) => {
    const mid = (x0 + x1) / 2;
    g.beginPath();
    g.moveTo(x0, bottom);
    g.lineTo(x0, top + 26);
    g.quadraticCurveTo(x0, top, mid, top - 14);
    g.quadraticCurveTo(x1, top, x1, top + 26);
    g.lineTo(x1, bottom);
    g.closePath();
  };
  // Limestone surround, then the glass, then a mullion and transom.
  g.fillStyle = '#e8dfcc';
  lancet(86, 170, 62, 212);
  g.fill();
  const glass = g.createLinearGradient(0, 50, 0, 206);
  glass.addColorStop(0, '#7f9cbc');
  glass.addColorStop(0.5, '#3a4f69');
  glass.addColorStop(1, '#1f2b3b');
  g.fillStyle = glass;
  lancet(96, 160, 72, 204);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath();
  g.moveTo(102, 204);
  g.lineTo(126, 90);
  g.lineTo(136, 90);
  g.lineTo(112, 204);
  g.fill();
  g.fillStyle = '#e8dfcc';
  g.fillRect(125, 64, 6, 142);
  g.fillRect(96, 134, 64, 6);
  // Sill.
  g.fillRect(80, 210, 96, 10);
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} The same granite with no window, for base courses and narrow walls. */
export function granitePlainTexture() {
  const rng = mulberry32(12);
  const [c, g] = canvas2d(256, 256);
  ashlar(g, 256, rng);
  return toTexture(c);
}

/**
 * Olin Library's upper floors: granite with a tall, narrow window in a plain
 * limestone frame, one per tile. Modernist where its neighbors are Gothic.
 * @return {!THREE.CanvasTexture}
 */
export function modernSlotTexture() {
  const rng = mulberry32(13);
  const [c, g] = canvas2d(128, 256);
  g.fillStyle = '#cdb2a1';
  g.fillRect(0, 0, 128, 256);
  // Smooth-cut panels rather than rough courses: two per story.
  for (let y = 0; y < 256; y += 128) {
    g.fillStyle = vary('#b78676', 0.04, rng);
    g.fillRect(1, y + 1, 126, 126);
  }
  speckle(g, 128, 256, 1800, rng, 'rgba(255,240,230,0.1)', 'rgba(70,30,20,0.1)');
  g.fillStyle = '#e6dcc8';
  g.fillRect(40, 26, 48, 204);
  const glass = g.createLinearGradient(0, 32, 0, 224);
  glass.addColorStop(0, '#8aa6c2');
  glass.addColorStop(1, '#22303f');
  g.fillStyle = glass;
  g.fillRect(48, 34, 32, 188);
  return toTexture(c);
}

/**
 * A line of carved lettering on limestone.
 * @param {string} text
 * @return {!THREE.CanvasTexture}
 */
export function carvedSignTexture(text) {
  const [c, g] = canvas2d(1024, 64);
  g.fillStyle = '#e3d8c3';
  g.fillRect(0, 0, 1024, 64);
  g.font = '600 44px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillText(text, 513, 35);
  g.fillStyle = '#6f6656';
  g.fillText(text, 512, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Brick in running bond, at about real scale. */
function brickwork(g, size, brick, rng) {
  g.fillStyle = '#d2c7b8';
  g.fillRect(0, 0, size, size);
  const rowH = size / 32;
  const brickW = rowH * 2.8;
  for (let y = 0, row = 0; y < size; y += rowH, row++) {
    for (let x = row % 2 ? -brickW / 2 : 0; x < size; x += brickW) {
      g.fillStyle = vary(brick, 0.08, rng);
      g.fillRect(x + 1, y + 1, brickW - 1.5, rowH - 1.5);
    }
  }
}

/**
 * Brick with a white sash window and dark shutters, one bay per tile.
 * @param {string} brick Base brick color.
 * @return {!THREE.CanvasTexture}
 */
export function brickWindowTexture(brick) {
  const rng = mulberry32(brick.length * 97 + brick.charCodeAt(1));
  const [c, g] = canvas2d(256, 256);
  brickwork(g, 256, brick, rng);
  g.fillStyle = '#3b4434';
  g.fillRect(70, 70, 20, 120);
  g.fillRect(166, 70, 20, 120);
  g.fillStyle = '#f4f1ea';
  g.fillRect(92, 66, 72, 128);
  const glass = g.createLinearGradient(0, 72, 0, 188);
  glass.addColorStop(0, '#9fb7cf');
  glass.addColorStop(1, '#2a3646');
  g.fillStyle = glass;
  g.fillRect(98, 72, 60, 116);
  g.fillStyle = '#f4f1ea';
  g.fillRect(98, 126, 60, 5);
  g.fillRect(126, 72, 4, 116);
  g.fillRect(86, 192, 84, 8);
  return toTexture(c);
}

/** @return {!THREE.CanvasTexture} Plain brick, for base courses and narrow walls. */
export function brickPlainTexture(brick) {
  const rng = mulberry32(brick.length * 31 + 7);
  const [c, g] = canvas2d(256, 256);
  brickwork(g, 256, brick, rng);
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
 * Grass, as a neutral gray multiplied over the lawn colors: dense short
 * blades leaning every which way, averaging mid-gray.
 * @return {!THREE.CanvasTexture}
 */
export function groundDetailTexture() {
  const rng = mulberry32(23);
  const [c, g] = canvas2d(256, 256);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  g.lineCap = 'round';
  for (let i = 0; i < 14000; i++) {
    const v = 92 + Math.floor(rng() * 80);
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = 0.8 + rng() * 0.8;
    const x = rng() * 256;
    const y = rng() * 256;
    const a = -Math.PI / 2 + (rng() - 0.5) * 1.2;
    const len = 2 + rng() * 4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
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

/**
 * One concrete slab of a campus walk: u runs along the path and v across it,
 * so each tile spans the walk's full width with a joint at its end.
 * @return {!THREE.CanvasTexture}
 */
export function pavingTexture() {
  const rng = mulberry32(41);
  const [c, g] = canvas2d(128, 128);
  g.fillStyle = '#d8cfbe';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 18; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(90,80,60,0.05)';
    g.beginPath();
    g.ellipse(rng() * 128, rng() * 128, 10 + rng() * 26, 6 + rng() * 14, rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  speckle(g, 128, 128, 2200, rng, 'rgba(255,255,255,0.1)', 'rgba(0,0,0,0.07)');
  // The joint at the slab's end, and the slightly worn edges along the sides.
  g.fillStyle = 'rgba(70,62,50,0.55)';
  g.fillRect(0, 0, 3, 128);
  g.fillStyle = 'rgba(70,62,50,0.18)';
  g.fillRect(0, 0, 128, 5);
  g.fillRect(0, 123, 128, 5);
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

/** @return {!THREE.CanvasTexture} The sky at sunset: violet overhead, burning orange along the horizon, with clouds lit from below. */
export function sunsetTexture() {
  const rng = mulberry32(17);
  const [c, g] = canvas2d(2048, 512);
  const sky = g.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [[0, '#2a2a63'], [0.2, '#5a3f86'], [0.34, '#b4527f'], [0.43, '#f0744f'], [0.485, '#ffb454'],
    [0.5, '#ffd27a'], [0.52, '#c98a66'], [1, '#5d5560']]) sky.addColorStop(at, color);
  g.fillStyle = sky;
  g.fillRect(0, 0, 2048, 512);
  for (let i = 0; i < 46; i++) {
    const [x, y] = [rng() * 2048, 90 + rng() * 135];
    const [w, h] = [90 + rng() * 260, 3 + rng() * 9];
    for (const dx of [-2048, 0, 2048]) {
      for (const [color, lift] of [['rgba(96, 52, 110, 0.5)', -h * 0.6], ['rgba(255, 170, 110, 0.6)', h * 0.4]]) {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(x + dx, y + lift, w, h, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** @return {!THREE.CanvasTexture} A pane of clear glass in a white frame, with a glint across it. */
export function glassPaneTexture() {
  const [c, g] = canvas2d(128, 128);
  g.fillStyle = 'rgba(190, 232, 250, 0.32)';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255, 255, 255, 0.4)';
  g.beginPath();
  g.moveTo(20, 108);
  g.lineTo(80, 14);
  g.lineTo(104, 14);
  g.lineTo(44, 108);
  g.fill();
  g.strokeStyle = 'rgba(245, 248, 250, 1)';
  g.lineWidth = 9;
  g.strokeRect(2, 2, 124, 124);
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

/**
 * Draws a paw print in the current fill.
 * @param {!CanvasRenderingContext2D} g
 * @param {number} x Its middle.
 * @param {number} y
 * @param {number} scale 1 for one about 65 pixels across.
 */
export function drawPaw(g, x, y, scale) {
  for (const [dx, dy, rx, ry] of [[0, 12, 19, 16], [-24, -12, 7.2, 8.5], [-10, -26, 7.7, 9], [10, -26, 7.7, 9], [24, -12, 7.2, 8.5]]) {
    g.beginPath();
    g.ellipse(x + dx * scale, y + dy * scale, rx * scale, ry * scale, 0, 0, Math.PI * 2);
    g.fill();
  }
}
