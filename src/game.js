/**
 * @fileoverview WashU Kart: the main loop, modes (menu, free drive, race),
 * camera, HUD and menus.
 */

import * as THREE from 'three';
import {Driver} from './ai.js';
import {track} from './analytics.js';
import {play, setEngine, startAudio, toggleMute} from './audio.js';
import {buildCourse} from './course.js';
import {clearPresses, consume, initInput, prefersTouch, readControls} from './input.js';
import {ITEMS, Items} from './items.js';
import {CHARACTERS, Kart} from './kart.js';
import {Post} from './post.js';
import {advanceProgress, buildTrack, formatTime, ordinal, standings} from './race.js';
import {Terrain} from './terrain.js';
import {Traffic} from './traffic.js';
import {buildSky, buildWorld} from './world.js';

/** Rendered height in pixels, as on a PS2; the canvas is scaled up smoothly. */
const RENDER_HEIGHT = 480;
const HAZE = '#d3e3ea';
const SUN_DIRECTION = new THREE.Vector3(0.45, 0.55, 0.7);
const STEP = 1 / 120;
const LAPS = 2;
const COUNTDOWN = 3;
/** CPU top speeds relative to the player's, and their lanes across the route. */
const CPU_SKILL = [0.98, 0.96, 0.94, 0.92];
const CPU_LANES = [-1.3, 1.3, -0.6, 0.6];
/** Where each racer starts on the grid; the player is index 0 and starts fourth. */
const GRID_SLOTS = [3, 0, 1, 2, 4];
/** In front of Brookings Hall, facing west through its arch. */
const SPAWN = {x: 380, z: -222.6, heading: Math.PI};
const BEST_KEY = 'washukart.best';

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

/**
 * A kart in the race and what it knows about its race.
 * @typedef {{kart: !Kart, name: string, isPlayer: boolean, driver: ?Driver,
 *     progress: {index: number, lap: number}, item: ?string,
 *     finishTime: ?number, offCourse: number}}
 */
let Racer;

const state = {
  /** menu, free, countdown, race, results or paused. */
  mode: 'menu',
  /** The mode to go back to from the pause menu. */
  resume: 'free',
  world: null,
  route: null,
  course: null,
  items: null,
  traffic: null,
  /** @type {!Array<!Racer>} */
  racers: [],
  player: null,
  /** Drives the player's kart after it finishes. */
  autopilot: null,
  time: 0,
  raceTime: 0,
  countdown: 0,
  placeTimer: 0,
  messageTimer: 0,
  lastLap: 0,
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

/** Loads the campus and builds the world, the karts and the race course. */
async function load() {
  // Spelled out so the deploy's version stamp (scripts/stamp.js) finds each URL.
  const [campus, terrain, route] = await Promise.all([
    fetch('src/campus.json').then((r) => r.json()),
    fetch('src/terrain.json').then((r) => r.json()),
    fetch('src/route.json').then((r) => r.json()),
  ]);
  const world = buildWorld(campus, new Terrain(terrain), renderer.capabilities.maxTextureSize);
  state.world = world;
  scene.add(world.group);
  state.route = buildTrack(route.points, route.step);
  state.route.clearance = route.clearance;
  state.course = buildCourse(state.route, world.heightAt);
  state.course.visible = false;
  scene.add(state.course);
  state.items = new Items(scene, world, state.route);
  state.items.group.visible = false;
  state.traffic = new Traffic(scene, world, campus.ways);

  state.racers = CHARACTERS.map((character, i) => {
    const kart = new Kart(character);
    scene.add(kart.mesh);
    kart.mesh.visible = i === 0;
    return {kart, name: character.name, isPlayer: i === 0, driver: null, progress: {index: 0, lap: 0},
      item: null, finishTime: null, offCourse: 0};
  });
  state.player = state.racers[0];
  state.racers.slice(1).forEach((r, i) => {
    r.driver = new Driver(r, state.route, CPU_SKILL[i], CPU_LANES[i]);
  });
  placeAtSpawn();
  document.body.classList.add('ready');
  $('attribution').textContent = `Map ${campus.attribution}. ${terrain.attribution}.`;
  showBest();
  if (localStorage.getItem('washukart.muted') === '1') $('mute').textContent = 'Sound off';
}

/** Puts the player in front of Brookings for free driving. */
function placeAtSpawn() {
  const k = state.player.kart;
  k.reset(SPAWN.x, SPAWN.z, SPAWN.heading);
  k.settle(STEP, state.world);
  k.sync(0);
  placeCamera(1);
}

/** Hides menus and shows the HUD for a mode. */
function enter(mode) {
  startAudio();
  state.mode = mode;
  for (const id of ['menu', 'results', 'pause']) $(id).hidden = true;
  $('hud').hidden = false;
  document.body.classList.toggle('touch', prefersTouch());
  document.body.classList.toggle('racing', mode !== 'free');
  clearPresses();
}

/** Starts free driving. */
function startFree() {
  enter('free');
  for (const r of state.racers) r.kart.mesh.visible = r.isPlayer;
  state.course.visible = false;
  state.items.group.visible = false;
  state.player.item = null;
  placeAtSpawn();
  state.traffic.scatter(state.player.kart.x, state.player.kart.z);
  track('start/free');
}

/** Lines everyone up behind the start and counts down. */
function startRace() {
  enter('countdown');
  const t = state.route;
  state.racers.forEach((r, i) => {
    const slot = GRID_SLOTS[i];
    const index = t.count - 4 - Math.floor(slot / 2) * 4;
    const side = slot % 2 ? 1.8 : -1.8;
    const x = t.x[index] - t.tz[index] * side;
    const z = t.z[index] + t.tx[index] * side;
    r.kart.reset(x, z, Math.atan2(t.tz[index], t.tx[index]));
    r.kart.settle(STEP, state.world);
    r.kart.mesh.visible = true;
    Object.assign(r, {progress: {index, lap: -1}, item: null, finishTime: null, offCourse: 0});
    if (r.driver) r.driver.stuckTime = 0;
  });
  state.course.visible = true;
  state.items.group.visible = true;
  state.items.reset();
  state.traffic.scatter(state.player.kart.x, state.player.kart.z);
  state.raceTime = 0;
  state.countdown = COUNTDOWN + 0.6;
  state.lastLap = 0;
  state.lastCount = null;
  for (const r of state.racers) r.kart.sync(0);
  placeCamera(1);
  track('start/race');
}

/** Opens or closes the pause menu. */
function togglePause() {
  if (state.mode === 'paused') {
    state.mode = state.resume;
    $('pause').hidden = true;
  } else if (['free', 'race', 'countdown'].includes(state.mode)) {
    state.resume = state.mode;
    state.mode = 'paused';
    $('pause').hidden = false;
  }
  clearPresses();
}

/** Goes back to the title menu. */
function toMenu() {
  state.mode = 'menu';
  for (const id of ['hud', 'results', 'pause']) $(id).hidden = true;
  $('menu').hidden = false;
  document.body.classList.remove('racing');
  showBest();
}

/** Shows the best race time on the menu. */
function showBest() {
  const best = Number(localStorage.getItem(BEST_KEY));
  $('best').textContent = best ? `Best: ${formatTime(best)}` : '';
}

/**
 * Puts a racer back on the route where its progress is, facing along it.
 * @param {!Racer} r
 */
function respawn(r) {
  const t = state.route;
  const i = r.progress.index;
  r.kart.reset(t.x[i], t.z[i], Math.atan2(t.tz[i], t.tx[i]));
  r.kart.settle(STEP, state.world);
}

/**
 * Advances the simulation one fixed step.
 * @param {!Object} controls The player's controls.
 */
function step(controls) {
  // After the player finishes, the rest of the field races on behind the results.
  const racing = state.mode === 'race' || state.mode === 'results';
  const world = state.world;
  const active = racing ? state.racers : [state.player];
  const order = racing ? standings(state.racers, state.route) : active;

  for (const r of active) {
    let input = controls;
    if (r.driver || (r.isPlayer && r.finishTime != null)) {
      // The player's kart drives itself after the finish.
      const driver = r.driver || (state.autopilot ||= new Driver(r, state.route, 0.9, 0));
      const thought = driver.think(STEP, state.player, state.racers, r.offCourse);
      input = thought.controls;
      if (thought.respawn) respawn(r);
      if (thought.useItem && r.finishTime == null) useItem(r);
    }
    const impact = r.kart.update(STEP, input, world);
    if (impact > 6 && r.isPlayer) play('bump');
  }
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) active[i].kart.collideWith(active[j].kart);
  }
  if (racing) {
    for (const r of state.racers) {
      r.offCourse = advanceProgress(state.route, r.progress, r.kart.x, r.kart.z);
      if (r.progress.lap >= LAPS && r.finishTime == null) finish(r);
    }
    state.items.update(STEP, order, (event, r) => {
      if (!r.isPlayer) return;
      play(event);
      if (event === 'hit') flash('Spun out!');
    });
  }
  state.traffic.update(STEP, state.player.kart, active.map((r) => r.kart), (kart, speed) => {
    if (speed > 12) kart.spinOut();
    else {
      kart.vx *= 0.5;
      kart.vz *= 0.5;
    }
    if (kart === state.player.kart) {
      play(speed > 12 ? 'hit' : 'bump');
      if (speed > 12) flash('Watch the bikes!');
    }
  });
}

/** Records a racer crossing the finish line for the last time. */
function finish(r) {
  r.finishTime = state.raceTime;
  if (!r.isPlayer) return;
  play('finish');
  const place = standings(state.racers, state.route).indexOf(r) + 1;
  flash(place === 1 ? 'You win!' : `Finished ${ordinal(place)}`, 3);
  const best = Number(localStorage.getItem(BEST_KEY));
  if (!best || r.finishTime < best) localStorage.setItem(BEST_KEY, String(r.finishTime));
  track(`race-finish/${place}`);
  setTimeout(showResults, 2600);
}

/** Uses a racer's item. */
function useItem(r) {
  const item = state.items.use(r);
  if (item && r.isPlayer) play(item === 'espresso' ? 'boost' : 'throw');
}

/** Shows the results card, and keeps it current as CPU racers finish. */
function showResults() {
  if (state.mode !== 'race') return;
  state.mode = 'results';
  state.resume = 'race';
  $('results').hidden = false;
  renderResults();
}

function renderResults() {
  const rows = standings(state.racers, state.route).map((r, i) => {
    const time = r.finishTime != null ? formatTime(r.finishTime) : 'racing…';
    return `<li class="${r.isPlayer ? 'you' : ''}"><span>${ordinal(i + 1)}</span><span>${r.name}${r.isPlayer ? ' (you)' : ''}</span><span>${time}</span></li>`;
  });
  $('results-list').innerHTML = rows.join('');
  const best = Number(localStorage.getItem(BEST_KEY));
  $('results-best').textContent = best ? `Your best: ${formatTime(best)}` : '';
}

/**
 * Shows a big message in the middle of the screen.
 * @param {string} text
 * @param {number=} seconds
 */
function flash(text, seconds = 1.4) {
  const el = $('message');
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  state.messageTimer = seconds;
}

/**
 * Moves the chase camera behind the player.
 * @param {number} blend 0 to 1; 1 snaps into place.
 */
function placeCamera(blend) {
  const k = state.player.kart;
  const back = 6.2 + Math.min(k.speed, 30) * 0.05;
  const cx = k.x - Math.cos(k.heading) * back;
  const cz = k.z - Math.sin(k.heading) * back;
  // Never dip below the ground behind the kart on a slope.
  const floor = state.world.heightAt(cx, cz) + 1.2;
  camera.position.x += (cx - camera.position.x) * blend;
  camera.position.z += (cz - camera.position.z) * blend;
  camera.position.y += (Math.max(k.y + 3.1, floor) - camera.position.y) * blend;
  camera.lookAt(k.x + Math.cos(k.heading) * 6, k.y + 1.5, k.z + Math.sin(k.heading) * 6);
  // In portrait, widen the view so the road ahead still fits side to side.
  const base = camera.aspect >= 1 ? 66 :
    Math.min(100, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(70) / 2) / camera.aspect) * 180 / Math.PI);
  const fov = base + (k.boosting ? 10 : 0) + Math.min(k.speed, 30) * 0.15;
  camera.fov += (fov - camera.fov) * Math.min(1, blend * 2);
  camera.updateProjectionMatrix();
}

/** Draws the north-up minimap around the player, with the route and rivals in a race. */
function drawMinimap() {
  const map = /** @type {!HTMLCanvasElement} */ ($('minimap'));
  const g = map.getContext('2d');
  const w = state.world;
  const racing = state.mode !== 'free';
  const span = racing ? 420 : 300;
  const s = w.pxPerM;
  const k = state.player.kart;
  const [minX, minZ] = w.bounds;
  g.fillStyle = '#7aa653';
  g.fillRect(0, 0, map.width, map.height);
  g.drawImage(w.ground, (k.x - minX - span / 2) * s, (k.z - minZ - span / 2) * s, span * s, span * s,
      0, 0, map.width, map.height);
  const toMap = (x, z) => [(x - k.x) / span * map.width + map.width / 2, (z - k.z) / span * map.height + map.height / 2];
  if (racing) {
    const t = state.route;
    g.strokeStyle = 'rgba(255, 205, 60, 0.9)';
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i <= t.count; i += 3) g.lineTo(...toMap(t.x[i % t.count], t.z[i % t.count]));
    g.stroke();
    for (const r of state.racers) {
      if (r.isPlayer) continue;
      const [mx, my] = toMap(r.kart.x, r.kart.z);
      g.fillStyle = r.kart.character.kart;
      g.strokeStyle = '#fff';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(mx, my, 5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  }
  g.save();
  g.translate(map.width / 2, map.height / 2);
  g.rotate(k.heading);
  g.fillStyle = '#c8102e';
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(9, 0);
  g.lineTo(-6, 6);
  g.lineTo(-3, 0);
  g.lineTo(-6, -6);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** Updates the HUD. */
function updateHud(dt) {
  const r = state.player;
  const k = r.kart;
  $('speed').textContent = Math.round(k.speed * 3.6);
  state.placeTimer -= dt;
  if (state.placeTimer <= 0) {
    state.placeTimer = 0.3;
    const place = state.world.placeAt(k.x, k.z);
    const el = $('place');
    if (place && el.textContent !== place) el.textContent = place;
    el.classList.toggle('faded', !place);
  }
  if (state.mode !== 'free') {
    const lap = Math.min(LAPS, Math.max(1, r.progress.lap + 1));
    $('lap').textContent = `Lap ${lap}/${LAPS}`;
    if (state.mode === 'race' && lap > state.lastLap) {
      if (lap === LAPS && state.lastLap) flash('Final lap!');
      state.lastLap = lap;
    }
    const place = standings(state.racers, state.route).indexOf(r) + 1;
    $('position').innerHTML = `${place}<small>${ordinal(place).slice(-2)}</small>`;
    $('clock').textContent = formatTime(r.finishTime ?? state.raceTime);
    const item = r.item ? ITEMS[r.item] : null;
    $('item').innerHTML = item ? `<span class="icon">${item.icon}</span><span class="label">${item.name}</span>` : '';
    $('item').classList.toggle('full', Boolean(item));
    $('off-course').hidden = !(state.mode === 'race' && r.offCourse > 18 && r.finishTime == null);
    if (state.mode === 'results') renderResults();
  }
  state.messageTimer -= dt;
  if (state.messageTimer <= 0) $('message').classList.remove('show');
  drawMinimap();
}

/** Runs the countdown before a race; true once it has finished. */
function countDown(dt) {
  state.countdown -= dt;
  const n = Math.ceil(state.countdown - 0.6);
  if (n !== state.lastCount) {
    state.lastCount = n;
    if (n > 0) {
      flash(String(n), 0.9);
      play('countdown');
    } else {
      flash('Go!', 0.9);
      play('go');
      return true;
    }
  }
  return false;
}

let last = performance.now();
let accumulator = 0;

/** One animation frame. */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!state.world) return;
  if (consume('pause')) togglePause();
  if (consume('mute')) $('mute').textContent = toggleMute() ? 'Sound off' : 'Sound on';

  const driving = ['free', 'race', 'results'].includes(state.mode);
  if (state.mode === 'countdown' && countDown(dt)) state.mode = 'race';
  if (driving) {
    if (consume('respawn')) {
      if (state.mode === 'free') placeAtSpawn();
      else if (state.player.finishTime == null) respawn(state.player);
    }
    if (consume('item') && state.mode === 'race' && state.player.finishTime == null) useItem(state.player);
    accumulator += dt;
    const controls = readControls();
    while (accumulator >= STEP) {
      step(controls);
      state.time += STEP;
      if (state.mode !== 'free') state.raceTime += STEP;
      accumulator -= STEP;
    }
  }
  if (state.mode === 'menu') {
    // Idle on the menu: a slow sweep across Brookings's front lawn.
    const t = now / 1000;
    const x = 470 + Math.sin(t * 0.07) * 25;
    const z = -222 + Math.sin(t * 0.05) * 60;
    camera.position.set(x, state.world.heightAt(x, z) + 4, z);
    camera.lookAt(320, state.world.heightAt(320, -223) + 14, -223);
    if (consume('confirm')) startRace();
  } else {
    for (const r of state.racers) if (r.kart.mesh.visible) r.kart.sync(state.time);
    if (state.mode !== 'paused') placeCamera(1 - Math.exp(-dt * 8));
    updateHud(dt);
  }
  const k = state.player.kart;
  setEngine(k.speed, readControls().throttle, ['free', 'race', 'countdown', 'results'].includes(state.mode));
  state.world.update(now / 1000);
  sky.position.copy(camera.position);
  post.render(scene, camera);
}

window.addEventListener('resize', resize);
resize();
initInput();
$('play-race').addEventListener('click', startRace);
$('play-free').addEventListener('click', startFree);
$('again').addEventListener('click', startRace);
$('results-free').addEventListener('click', startFree);
$('results-menu').addEventListener('click', toMenu);
$('resume').addEventListener('click', togglePause);
$('restart').addEventListener('click', () => (state.resume === 'free' ? startFree() : startRace()));
$('quit').addEventListener('click', toMenu);
$('pause-button').addEventListener('click', togglePause);
$('mute').addEventListener('click', () => ($('mute').textContent = toggleMute() ? 'Sound off' : 'Sound on'));
load().catch((e) => {
  $('loading').textContent = 'The campus failed to load. Refresh to try again.';
  throw e;
});
requestAnimationFrame(frame);
if (location.hostname === 'localhost') window.__debug = Object.assign(state, {step});
track('boot');
