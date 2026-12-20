/**
 * @fileoverview WashU Kart: the main loop, camera, HUD and menus.
 */

import * as THREE from 'three';
import {track} from './analytics.js';
import {CHARACTERS, Kart} from './kart.js';
import {Post} from './post.js';
import {Terrain} from './terrain.js';
import {buildSky, buildWorld} from './world.js';
import {clearPresses, consume, initInput, prefersTouch, readControls} from './input.js';

/** Rendered height in pixels, as on a PS2; the canvas is scaled up smoothly. */
const RENDER_HEIGHT = 480;
const HAZE = '#d3e3ea';
const SUN_DIRECTION = new THREE.Vector3(0.45, 0.55, 0.7);
const STEP = 1 / 120;
/** In front of Brookings Hall, facing west through its arch. */
const SPAWN = {x: 380, z: -222.6, heading: Math.PI};

const $ = (id) => document.getElementById(id);
const canvas = /** @type {!HTMLCanvasElement} */ ($('scene'));
const renderer = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'});
renderer.setPixelRatio(1);
const post = new Post(renderer);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(HAZE, 90, 620);
const camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.3, 1500);
const sky = buildSky(SUN_DIRECTION);
scene.add(sky);

scene.add(new THREE.HemisphereLight('#dceeff', '#6b7f4a', 1.9));
const sun = new THREE.DirectionalLight('#fff0d6', 2.3);
sun.position.copy(SUN_DIRECTION);
scene.add(sun);

const state = {
  mode: 'menu',
  world: null,
  player: null,
  karts: [],
  time: 0,
  placeTimer: 0,
};

/** Sizes the drawing buffer to a fixed low height, matching the window's shape. */
function resize() {
  const k = Math.min(1, RENDER_HEIGHT / window.innerHeight);
  const w = Math.round(window.innerWidth * k);
  const h = Math.round(window.innerHeight * k);
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

/** Loads the campus and builds the world, showing progress on the menu. */
async function load() {
  // Spelled out so the deploy's version stamp (scripts/stamp.js) finds each URL.
  const [campus, terrain] = await Promise.all([
    fetch('src/campus.json').then((r) => r.json()),
    fetch('src/terrain.json').then((r) => r.json()),
  ]);
  state.world = buildWorld(campus, new Terrain(terrain), renderer.capabilities.maxTextureSize);
  scene.add(state.world.group);
  state.player = new Kart(CHARACTERS[0]);
  state.karts = [state.player];
  scene.add(state.player.mesh);
  state.player.reset(SPAWN.x, SPAWN.z, SPAWN.heading);
  state.player.sync(0);
  placeCamera(1);
  document.body.classList.add('ready');
  $('attribution').textContent = `Map ${campus.attribution}. ${terrain.attribution}.`;
}

/** Starts free driving. */
function startFree() {
  state.mode = 'free';
  $('menu').hidden = true;
  $('hud').hidden = false;
  document.body.classList.toggle('touch', prefersTouch());
  clearPresses();
  track('start/free');
}

/**
 * Moves the chase camera behind the player.
 * @param {number} blend 0 to 1; 1 snaps into place.
 */
function placeCamera(blend) {
  const k = state.player;
  const back = 6.2 + Math.min(k.speed, 30) * 0.05;
  const cx = k.x - Math.cos(k.heading) * back;
  const cz = k.z - Math.sin(k.heading) * back;
  camera.position.x += (cx - camera.position.x) * blend;
  camera.position.z += (cz - camera.position.z) * blend;
  camera.position.y += (k.y + 3.1 - camera.position.y) * blend;
  camera.lookAt(k.x + Math.cos(k.heading) * 6, k.y + 1.5, k.z + Math.sin(k.heading) * 6);
  const fov = 66 + (k.boosting ? 10 : 0) + Math.min(k.speed, 30) * 0.15;
  camera.fov += (fov - camera.fov) * Math.min(1, blend * 2);
  camera.updateProjectionMatrix();
}

/** Draws the north-up minimap around the player. */
function drawMinimap() {
  const map = /** @type {!HTMLCanvasElement} */ ($('minimap'));
  const g = map.getContext('2d');
  const w = state.world;
  const span = 300;
  const s = w.pxPerM;
  const k = state.player;
  const [minX, minZ] = w.bounds;
  g.imageSmoothingEnabled = true;
  g.fillStyle = '#7aa653';
  g.fillRect(0, 0, map.width, map.height);
  g.drawImage(w.ground, (k.x - minX - span / 2) * s, (k.z - minZ - span / 2) * s, span * s, span * s,
      0, 0, map.width, map.height);
  const toMap = (x, z) => [(x - k.x) / span * map.width + map.width / 2, (z - k.z) / span * map.height + map.height / 2];
  for (const other of state.karts) {
    if (other === k) continue;
    const [mx, my] = toMap(other.x, other.z);
    g.fillStyle = other.character.kart;
    g.beginPath();
    g.arc(mx, my, 4, 0, Math.PI * 2);
    g.fill();
  }
  g.save();
  g.translate(map.width / 2, map.height / 2);
  g.rotate(k.heading);
  g.fillStyle = '#c8102e';
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(8, 0);
  g.lineTo(-6, 5.5);
  g.lineTo(-3, 0);
  g.lineTo(-6, -5.5);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** Updates the HUD text. */
function updateHud(dt) {
  const k = state.player;
  $('speed').textContent = Math.round(k.speed * 3.6);
  state.placeTimer -= dt;
  if (state.placeTimer <= 0) {
    state.placeTimer = 0.3;
    const place = state.world.placeAt(k.x, k.z);
    const el = $('place');
    if (place && el.textContent !== place) el.textContent = place;
    el.classList.toggle('faded', !place);
  }
  drawMinimap();
}

let last = performance.now();
let accumulator = 0;

/** One animation frame. */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!state.world) return;
  if (state.mode === 'free') {
    if (consume('respawn')) state.player.reset(SPAWN.x, SPAWN.z, SPAWN.heading);
    accumulator += dt;
    const controls = readControls();
    while (accumulator >= STEP) {
      state.player.update(STEP, controls, state.world);
      state.time += STEP;
      accumulator -= STEP;
    }
    for (const k of state.karts) k.sync(state.time);
    placeCamera(1 - Math.exp(-dt * 8));
    updateHud(dt);
  } else {
    // Idle on the menu: a slow sweep across Brookings's front lawn.
    const t = now / 1000;
    const x = 470 + Math.sin(t * 0.07) * 25;
    const z = -222 + Math.sin(t * 0.05) * 60;
    camera.position.set(x, state.world.heightAt(x, z) + 4, z);
    camera.lookAt(320, state.world.heightAt(320, -223) + 14, -223);
    if (consume('confirm')) startFree();
  }
  sky.position.copy(camera.position);
  post.render(scene, camera);
}

window.addEventListener('resize', resize);
resize();
initInput();
$('play-free').addEventListener('click', startFree);
load().catch((e) => {
  $('loading').textContent = 'The campus failed to load. Refresh to try again.';
  throw e;
});
requestAnimationFrame(frame);
if (location.hostname === 'localhost') window.__debug = state;
track('boot');
