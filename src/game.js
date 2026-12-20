/**
 * @fileoverview WashU Kart: the main loop, modes (menu, free drive, race),
 * camera, HUD and menus.
 */

import * as THREE from 'three';
import {Driver} from './ai.js';
import {track} from './analytics.js';
import {play, setEngine, setScreech, startAudio, toggleMute} from './audio.js';
import {buildCourse} from './course.js';
import {clearPresses, consume, initInput, prefersTouch, readControls} from './input.js';
import {ITEMS, Items} from './items.js';
import {CHARACTERS, Kart} from './kart.js';
import {duckMusic, playMusic, setMusicTempo} from './music.js';
import {Particles} from './particles.js';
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
const particles = new Particles(scene);
/** Seconds the item roulette spins before it lands. */
const ROULETTE = 1.1;
/** Before "Go", the window in which pressing the gas earns a rocket start. */
const ROCKET_WINDOW = 0.55;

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
  /** The chase camera's eased heading, and how hard it is shaking. */
  cameraYaw: 0,
  shake: 0,
  /** Seconds left on the player's item roulette. */
  roulette: 0,
  rouletteTick: 0,
  /** When the gas went down during the countdown, in seconds before "Go". */
  gasAt: null,
  lapStart: 0,
  /** @type {!Array<number>} The player's lap times. */
  laps: [],
  wrongWay: 0,
  lastPlace: 0,
  towerKey: '',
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
    kart.particles = particles;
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
  state.cameraYaw = k.heading;
  placeCamera(1);
}

/** Hides menus and shows the HUD for a mode. */
function enter(mode) {
  startAudio();
  duckMusic(false);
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
  playMusic('race');
  setMusicTempo(1);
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
  // Silence for the countdown; the race theme starts on "Go".
  playMusic(null);
  state.lastLap = 0;
  state.lastCount = null;
  Object.assign(state, {gasAt: null, lapStart: 0, laps: [], roulette: 0, wrongWay: 0, lastPlace: 0, towerKey: '',
    cameraYaw: state.player.kart.heading});
  $('splits').innerHTML = '';
  $('lights').className = 'lights on';
  for (const light of $('lights').children) light.className = '';
  for (const r of state.racers) r.kart.sync(0);
  placeCamera(1);
  track('start/race');
}

/** Opens or closes the pause menu. */
function togglePause() {
  if (state.mode === 'paused') {
    state.mode = state.resume;
    $('pause').hidden = true;
    duckMusic(false);
  } else if (['free', 'race', 'countdown'].includes(state.mode)) {
    state.resume = state.mode;
    state.mode = 'paused';
    $('pause').hidden = false;
    duckMusic(true);
  }
  clearPresses();
}

/** Goes back to the title menu. */
function toMenu() {
  duckMusic(false);
  playMusic('menu');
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
    r.kart.update(STEP, input, world);
    const events = r.kart.events.splice(0);
    if (r.isPlayer) playerEvents(events);
  }
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) active[i].kart.collideWith(active[j].kart);
  }
  if (racing) {
    for (const r of state.racers) {
      const lap = r.progress.lap;
      r.offCourse = advanceProgress(state.route, r.progress, r.kart.x, r.kart.z);
      if (r.isPlayer && r.progress.lap > lap && lap >= 0 && r.progress.lap <= LAPS) completeLap();
      if (r.progress.lap >= LAPS && r.finishTime == null) finish(r);
    }
    state.items.update(STEP, order, (event, r) => {
      if (!r.isPlayer) return;
      if (event === 'pickup') {
        state.roulette = ROULETTE;
      } else {
        play(event);
        state.shake = Math.max(state.shake, 0.5);
        flash('Spun out!');
      }
    });
  }
  state.traffic.update(STEP, state.player.kart, active.map((r) => r.kart), (kart, speed, scooter) => {
    if (speed > 12) kart.spinOut();
    else {
      kart.vx *= 0.5;
      kart.vz *= 0.5;
    }
    if (kart === state.player.kart) {
      play(speed > 12 ? 'hit' : 'bump');
      state.shake = Math.max(state.shake, speed > 12 ? 0.5 : 0.25);
      flash(scooter ? 'You hit an e-scooter!' : 'You hit an e-biker!');
    }
  });
}

/** Reacts to what the player's kart did this step: sounds and camera shake. */
function playerEvents(events) {
  for (const e of events) {
    if (e === 'bonk') {
      play('bump');
      state.shake = Math.max(state.shake, 0.35);
    } else if (e === 'land') {
      play('land');
      state.shake = Math.max(state.shake, 0.12);
    } else if (e === 'hop' || e === 'tier' || e === 'boost') {
      play(e);
    }
  }
}

/** Records the player's lap time when it crosses the line. */
function completeLap() {
  const time = state.raceTime - state.lapStart;
  state.lapStart = state.raceTime;
  state.laps.push(time);
  const best = Math.min(...state.laps);
  $('splits').innerHTML = state.laps.map((t, i) =>
    `<li class="${t === best && state.laps.length > 1 ? 'best' : ''}">Lap ${i + 1}  ${formatTime(t)}</li>`).join('');
  play('lap');
  if (state.laps.length === LAPS - 1) callout(`Lap ${state.laps.length}  ${formatTime(time)}`);
}

/**
 * Shows a smaller line of text above the middle of the screen.
 * @param {string} text
 */
function callout(text) {
  const el = $('callout');
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

/**
 * Moves the highlight in whichever menu is open with the arrow keys, and
 * picks the highlighted entry with Enter.
 */
function navigateMenu() {
  const open = ['menu', 'results', 'pause'].map($).find((el) => !el.hidden);
  if (!open) return;
  const buttons = [...open.querySelectorAll('.menu-list button')];
  let i = buttons.findIndex((b) => b.classList.contains('selected'));
  if (i < 0) select(buttons[(i = 0)]);
  const move = (consume('down') ? 1 : 0) - (consume('up') ? 1 : 0);
  if (move) {
    select(buttons[(i + move + buttons.length) % buttons.length]);
    play('tick');
  }
  if (consume('confirm')) {
    const chosen = buttons.find((b) => b.classList.contains('selected'));
    if (chosen && document.body.classList.contains('ready')) chosen.click();
  }
}

/** Highlights one menu entry and clears its siblings. */
function select(button) {
  for (const b of button.parentElement.children) b.classList.toggle('selected', b === button);
}

/** Records a racer crossing the finish line for the last time. */
function finish(r) {
  r.finishTime = state.raceTime;
  if (!r.isPlayer) return;
  play('finish');
  playMusic(null);
  setTimeout(() => state.mode === 'results' && playMusic('menu'), 2800);
  const place = standings(state.racers, state.route).indexOf(r) + 1;
  flash(place === 1 ? 'You win!' : 'Finish!', 3);
  callout(`${ordinal(place)} place  ·  ${formatTime(r.finishTime)}`);
  const best = Number(localStorage.getItem(BEST_KEY));
  if (!best || r.finishTime < best) localStorage.setItem(BEST_KEY, String(r.finishTime));
  track(`race-finish/${place}`);
  setTimeout(showResults, 2600);
}

/** Uses a racer's item. */
function useItem(r) {
  const item = state.items.use(r);
  // An espresso's boost sounds through the kart's own boost event.
  if (item && item !== 'espresso' && r.isPlayer) play('throw');
}

/** Shows the results card, and keeps it current as CPU racers finish. */
function showResults() {
  if (state.mode !== 'race') return;
  state.mode = 'results';
  state.resume = 'race';
  $('results').hidden = false;
  clearPresses();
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
 * Moves the chase camera behind the player. The camera's heading trails the
 * kart's, so turns and drifts swing the kart across the view, and it pulls
 * back and widens during boosts.
 * @param {number} blend 0 to 1; 1 snaps into place.
 * @param {number=} dt Seconds since the last frame, for easing and shake.
 */
function placeCamera(blend, dt = 0) {
  const k = state.player.kart;
  let turn = k.heading - state.cameraYaw;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const lag = k.drifting ? 9 : 8;
  state.cameraYaw += blend === 1 ? turn : turn * Math.min(1, dt * lag);
  const yaw = state.cameraYaw;
  const back = 6.2 + Math.min(k.speed, 36) * 0.035 + (k.boosting ? 0.6 : 0);
  const cx = k.x - Math.cos(yaw) * back;
  const cz = k.z - Math.sin(yaw) * back;
  // Never dip below the ground behind the kart on a slope.
  const floor = state.world.heightAt(cx, cz) + 1.2;
  camera.position.x += (cx - camera.position.x) * blend;
  camera.position.z += (cz - camera.position.z) * blend;
  camera.position.y += (Math.max(k.y + 3.1, floor) - camera.position.y) * blend;
  state.shake = Math.max(0, state.shake - dt * 2.2);
  const jolt = state.shake * state.shake;
  // Look ahead along the camera's own heading, so a drifting kart stays
  // centered and shows its angle.
  camera.lookAt(k.x + Math.cos(yaw) * 6 + (Math.random() - 0.5) * jolt, k.y + 1.5 + (Math.random() - 0.5) * jolt,
      k.z + Math.sin(yaw) * 6 + (Math.random() - 0.5) * jolt);
  // In portrait, widen the view so the road ahead still fits side to side.
  const base = camera.aspect >= 1 ? 66 :
    Math.min(100, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(70) / 2) / camera.aspect) * 180 / Math.PI);
  const fov = base + (k.boosting ? 8 : 0) + Math.min(k.speed, 36) * 0.12;
  camera.fov += (fov - camera.fov) * Math.min(1, blend * 2);
  camera.updateProjectionMatrix();
}

/**
 * Draws a speedometer in a chrome bezel: an arc that fills with speed, a red
 * zone near the top, a needle, and the speed in km/h in chrome numerals. It
 * glows while boosting.
 */
function drawGauge() {
  const c = /** @type {!HTMLCanvasElement} */ ($('gauge'));
  const g = c.getContext('2d');
  const k = state.player.kart;
  const kmh = k.speed * 3.6;
  const max = 140;
  const cx = c.width / 2;
  const cy = c.height - 14;
  const r = 96;
  const from = Math.PI * 0.95;
  const to = Math.PI * 2.05;
  const angle = (v) => from + (to - from) * Math.min(1, v / max);
  g.clearRect(0, 0, c.width, c.height);
  g.lineCap = 'butt';
  // Bezel and face.
  const bezel = g.createLinearGradient(0, cy - r, 0, cy);
  bezel.addColorStop(0, '#ffffff');
  bezel.addColorStop(0.45, '#c9d5e3');
  bezel.addColorStop(0.5, '#5d6e86');
  bezel.addColorStop(1, '#dfe8f2');
  g.lineWidth = 26;
  g.strokeStyle = '#0b1222';
  g.beginPath();
  g.arc(cx, cy, r, from - 0.06, to + 0.06);
  g.stroke();
  g.lineWidth = 22;
  g.strokeStyle = bezel;
  g.beginPath();
  g.arc(cx, cy, r, from - 0.05, to + 0.05);
  g.stroke();
  g.lineWidth = 14;
  g.strokeStyle = '#101830';
  g.beginPath();
  g.arc(cx, cy, r, from, to);
  g.stroke();
  g.strokeStyle = 'rgba(255, 40, 60, 0.55)';
  g.beginPath();
  g.arc(cx, cy, r, angle(110), to);
  g.stroke();
  // The speed itself.
  const fill = g.createLinearGradient(cx - r, 0, cx + r, 0);
  fill.addColorStop(0, '#7fd8ff');
  fill.addColorStop(0.6, '#ffd84a');
  fill.addColorStop(1, '#ff3f3f');
  g.strokeStyle = k.boosting ? '#ff9a2a' : fill;
  g.shadowColor = k.boosting ? '#ff9a2a' : '#7fd8ff';
  g.shadowBlur = k.boosting ? 18 : 8;
  g.lineWidth = 9;
  g.beginPath();
  g.arc(cx, cy, r, from, angle(kmh));
  g.stroke();
  g.shadowBlur = 0;
  g.fillStyle = '#fff';
  g.font = 'italic 700 11px "DM Sans", sans-serif';
  g.textAlign = 'center';
  for (let v = 0; v <= max; v += 20) {
    const a = angle(v);
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    g.lineTo(cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18));
    g.stroke();
    g.fillText(String(v), cx + Math.cos(a) * (r - 28), cy + Math.sin(a) * (r - 28) + 4);
  }
  g.strokeStyle = '#ff2a3a';
  g.shadowColor = '#ff2a3a';
  g.shadowBlur = 6;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.cos(angle(kmh)) * (r - 10), cy + Math.sin(angle(kmh)) * (r - 10));
  g.stroke();
  g.shadowBlur = 0;
  // Chrome numerals.
  const digits = g.createLinearGradient(0, cy - 50, 0, cy - 12);
  digits.addColorStop(0, '#ffffff');
  digits.addColorStop(0.45, '#e8eef6');
  digits.addColorStop(0.5, '#8d9db3');
  digits.addColorStop(1, '#ffffff');
  g.font = 'italic 700 40px "DM Sans", sans-serif';
  g.lineWidth = 6;
  g.lineJoin = 'round';
  g.strokeStyle = '#05070d';
  g.strokeText(String(Math.round(kmh)), cx, cy - 14);
  g.fillStyle = digits;
  g.fillText(String(Math.round(kmh)), cx, cy - 14);
  g.font = 'italic 700 12px "DM Sans", sans-serif';
  g.lineWidth = 4;
  g.strokeText('KM/H', cx, cy + 2);
  g.fillStyle = '#ffd84a';
  g.fillText('KM/H', cx, cy + 2);
}

/** Streaks rushing out from the middle of the screen while boosting or flat out. */
function drawSpeedLines() {
  const c = /** @type {!HTMLCanvasElement} */ ($('speedlines'));
  const k = state.player.kart;
  const playing = ['free', 'race', 'results'].includes(state.mode);
  const strength = !playing ? 0 : k.boosting ? 1 : Math.max(0, (k.speed - Kart.topSpeed * 0.92) / 3) * 0.35;
  const g = c.getContext('2d');
  if (c.width !== Math.round(window.innerWidth / 2)) {
    c.width = Math.round(window.innerWidth / 2);
    c.height = Math.round(window.innerHeight / 2);
  }
  g.clearRect(0, 0, c.width, c.height);
  if (strength <= 0) return;
  const cx = c.width / 2;
  const cy = c.height * 0.45;
  const reach = Math.hypot(cx, cy);
  g.strokeStyle = `rgba(255, 255, 255, ${0.35 * strength})`;
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2;
    const r0 = reach * (0.45 + Math.random() * 0.35);
    const r1 = r0 + reach * (0.15 + Math.random() * 0.3);
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.stroke();
  }
}

/** Lists every racer in place order down the side of the screen. */
function drawTower(order) {
  const key = order.map((r) => r.name).join();
  if (key === state.towerKey) return;
  state.towerKey = key;
  $('tower').innerHTML = order.map((r, i) =>
    `<li class="${r.isPlayer ? 'you' : ''}"><b>${i + 1}</b><i style="background:${r.kart.character.kart}"></i>${r.name}</li>`).join('');
}

/** Spins the item box through every item before landing on the one won. */
function drawItem(dt) {
  const r = state.player;
  const box = $('item');
  if (state.roulette > 0) {
    state.roulette -= dt;
    state.rouletteTick -= dt;
    if (state.rouletteTick <= 0) {
      // Ticks slow down as the roulette winds down.
      state.rouletteTick = 0.05 + (1 - state.roulette / ROULETTE) * 0.12;
      const icons = Object.values(ITEMS);
      box.innerHTML = `<span class="icon">${icons[Math.floor(Math.random() * icons.length)].icon}</span>`;
      box.className = 'item spinning';
      play('tick');
    }
    if (state.roulette <= 0) {
      box.dataset.shown = '';
      play('pickup');
    }
    return;
  }
  const item = r.item ? ITEMS[r.item] : null;
  const shown = item ? r.item : '';
  if (box.dataset.shown === shown && !box.classList.contains('spinning')) return;
  box.dataset.shown = shown;
  box.innerHTML = item ? `<span class="icon">${item.icon}</span><span class="label">${item.name}</span>` : '';
  box.className = item ? 'item full' : 'item';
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
  drawGauge();
  drawSpeedLines();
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
      if (lap === LAPS && state.lastLap) {
        flash('Final lap!', 1.8);
        setMusicTempo(1.12);
      }
      state.lastLap = lap;
    }
    const order = standings(state.racers, state.route);
    const place = order.indexOf(r) + 1;
    const position = $('position');
    if (place !== state.lastPlace) {
      position.innerHTML = `${place}<small>${ordinal(place).slice(-2)}</small>`;
      position.className = `position p${place}`;
      if (state.lastPlace) {
        void position.offsetWidth;
        position.classList.add('pop');
      }
      state.lastPlace = place;
    }
    drawTower(order);
    $('clock').textContent = formatTime(r.finishTime ?? state.raceTime);
    drawItem(dt);
    $('off-course').hidden = !(state.mode === 'race' && r.offCourse > 18 && r.finishTime == null);
    // Wrong way: heading against the route for a moment, while moving.
    const t = state.route;
    const i = r.progress.index;
    const along = Math.cos(k.heading) * t.tx[i] + Math.sin(k.heading) * t.tz[i];
    state.wrongWay = state.mode === 'race' && along < -0.3 && k.speed > 3 ? state.wrongWay + dt : 0;
    $('wrong-way').hidden = state.wrongWay < 0.7;
    if (state.mode === 'results') renderResults();
  }
  state.messageTimer -= dt;
  if (state.messageTimer <= 0) $('message').classList.remove('show');
  drawMinimap();
}

/**
 * Runs the countdown: three red lights, then green for "Go". Pressing the
 * gas just as the last light comes on gives a rocket start; holding it from
 * the first light stalls the engine.
 * @return {boolean} Whether the race has started.
 */
function countDown(dt) {
  state.countdown -= dt;
  const toGo = state.countdown - 0.6;
  const gas = readControls().throttle > 0;
  if (!gas) state.gasAt = null;
  else if (state.gasAt == null) state.gasAt = toGo;
  const n = Math.ceil(toGo);
  if (n === state.lastCount) return false;
  state.lastCount = n;
  const lights = $('lights');
  if (n > 0) {
    lights.children[COUNTDOWN - n].className = 'red';
    flash(String(n), 0.9);
    play('countdown');
    return false;
  }
  lights.className = 'lights on go';
  setTimeout(() => (lights.className = 'lights'), 900);
  flash('Go!', 0.9);
  play('go');
  playMusic('race');
  const k = state.player.kart;
  if (state.gasAt != null && state.gasAt <= ROCKET_WINDOW) {
    k.boost(1.2);
    play('rocket');
    callout('Rocket start!');
  } else if (state.gasAt != null && state.gasAt > COUNTDOWN - 0.5) {
    k.stall(0.9);
    play('stall');
    callout('Too early!');
  }
  // CPU drivers get a rocket start some of the time.
  for (const r of state.racers) if (r.driver && Math.random() < 0.4) r.kart.boost(0.8);
  return true;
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
    if (consume('item') && state.mode === 'race' && state.player.finishTime == null && state.roulette <= 0) {
      useItem(state.player);
    }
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
    navigateMenu();
  } else {
    if (state.mode === 'paused' || state.mode === 'results') navigateMenu();
    for (const r of state.racers) if (r.kart.mesh.visible) r.kart.sync(state.time, dt);
    if (state.mode !== 'paused') {
      placeCamera(1 - Math.exp(-dt * 8), dt);
      particles.update(dt);
    }
    updateHud(dt);
  }
  const k = state.player.kart;
  const running = ['free', 'race', 'countdown', 'results'].includes(state.mode);
  setEngine(k.speed, readControls().throttle, running);
  setScreech(running && k.drifting !== 0 && k.grounded, k.driftTier);
  particles.setView(camera, renderer.domElement.height);
  state.world.update(now / 1000);
  sky.position.copy(camera.position);
  post.render(scene, camera);
}

window.addEventListener('resize', resize);
resize();
initInput();
document.body.classList.toggle('touch', prefersTouch());
for (const button of document.querySelectorAll('.menu-list button')) {
  button.addEventListener('pointerenter', () => select(button));
}
// Browsers only allow sound after a tap or key press, so the menu theme
// starts on the first one.
const wake = () => {
  startAudio();
  if (state.mode === 'menu') playMusic('menu');
};
window.addEventListener('pointerdown', wake, {once: true});
window.addEventListener('keydown', wake, {once: true});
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
