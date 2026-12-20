/**
 * @fileoverview WashU Kart entry point.
 */

import {track} from './analytics.js';

const canvas = /** @type {!HTMLCanvasElement} */ (document.getElementById('scene'));
const ctx = canvas.getContext('2d');

/** Sizes the canvas backing store to the window and redraws. */
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.fillStyle = '#1d3b2a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

window.addEventListener('resize', resize);
resize();
track('boot');
