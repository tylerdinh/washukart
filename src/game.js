/**
 * @fileoverview WashU Kart: the main loop, modes (menu, free drive, race),
 * camera, HUD and menus.
 */

import * as THREE from 'three';
import {Driver} from './ai.js';
import {track} from './analytics.js';
import {isMuted, play, setEngine, setScreech, startAudio, toggleMute} from './audio.js';
import {Course} from './course.js';
import {clearPresses, consume, initInput, prefersTouch, readControls} from './input.js';
import {ITEMS, Items} from './items.js';
import {CHARACTERS, DRIFT_TIERS, Kart, HYPE_TIME, SPARK_COLORS} from './kart.js';
import {duckMusic, playMusic, setMusicHype, setMusicTempo} from './music.js';
import {Particles} from './particles.js';
import {Post} from './post.js';
import {advanceProgress, buildTrack, formatTime, halfWidths, nearTrack, ordinal, shortcutsOf, standings} from './race.js';
import {Terrain} from './terrain.js';
import {Traffic} from './traffic.js';
import {buildSky, buildWorld} from './world.js';

/** Rendered height in pixels, as on a PS2; the canvas is scaled up smoothly. */
const RENDER_HEIGHT = 480;
const HAZE = '#d3e3ea';
const SUN_DIRECTION = new THREE.Vector3(0.45, 0.55, 0.7);
const STEP = 1 / 120;
const LAPS = 3;
const COUNTDOWN = 3;
/** CPU top speeds relative to the player's, and their lanes across the route. */
const CPU_SKILL = [0.98, 0.96, 0.94, 0.92];
const CPU_LANES = [-1.3, 1.3, -0.6, 0.6];
/** Where each racer starts on the grid; the player is index 0 and starts fourth. */
const GRID_SLOTS = [3, 0, 1, 2, 4];
/** In front of Brookings Hall, facing west through its arch. */
const SPAWN = {x: 380, z: -222.6, heading: Math.PI};
// Named for the course, so a best time on an earlier layout doesn't carry over.
const BEST_KEY = 'washukart.best.loop3';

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
  /** title, menu, free, countdown, race, results or paused. */
  mode: 'title',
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
  /** @type {!Map<!Object, number>} When each racer was last robbed of hype. */
  robbed: new Map(),
  /** @type {?{names: string, points: string, kind: string, time: number}} A landing or bail being called out. */
  trickCallout: null,
  /** The standings last frame, to spot overtakes. */
  lastOrder: [],
  /** The race minimap's fit: scale and offset from map meters to canvas pixels. */
  mapFit: null,
};

/** Chevrons on the drift-charge strip, and cells up the hype meter. */
const CHEVRONS = 9;
const HYPE_CELLS = 16;
/** Seconds a landed or bailed jump stays called out. */
const TRICK_CALLOUT = 1.3;
/** Trick points as shown: a trick worth 1 shows as 100. */
const POINTS = 100;
/** Ghosting strength at full speed, and extra while boosting. */
const GHOST_SPEED = 0.45;
const GHOST_BOOST = 0.15;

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
  // The start banner is lettered in the HUD face, so it must be loaded first.
  await document.fonts.load('italic 72px "Russo One"').catch(() => {});
  state.route = buildTrack(route.points, route.step);
  state.route.clearance = route.clearance;
  state.route.shortcuts = shortcutsOf(state.route, route.shortcuts || []);
  // Nothing stands on the track or between it and its barriers.
  const keepClear = nearTrack(state.route, halfWidths(state.route), 2.4);
  const world = buildWorld(campus, new Terrain(terrain), renderer.capabilities.maxTextureSize, keepClear);
  state.world = world;
  scene.add(world.group);
  state.course = new Course(state.route, world);
  scene.add(state.course.group);
  state.items = new Items(scene, world, state.route, state.course.itemRows);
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
  fitRouteMap();
  drawPreviews();
  buildMeters();
  document.body.classList.add('ready');
  $('press').textContent = prefersTouch() ? 'Tap to start' : 'Press Enter';
  $('attribution').textContent = `Map ${campus.attribution}. ${terrain.attribution}.`;
  showBest();
  showSound();
}

/** Fits the whole race route into the minimap canvas, with a margin. */
function fitRouteMap() {
  const t = state.route;
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.count; i++) {
    x0 = Math.min(x0, t.x[i]);
    x1 = Math.max(x1, t.x[i]);
    z0 = Math.min(z0, t.z[i]);
    z1 = Math.max(z1, t.z[i]);
  }
  const size = $('minimap').width;
  const scale = (size - 24) / Math.max(x1 - x0, z1 - z0);
  state.mapFit = {scale, ox: (size - (x1 - x0) * scale) / 2 - x0 * scale, oz: (size - (z1 - z0) * scale) / 2 - z0 * scale};
}

/** Draws the menu's course outline and campus snapshot. */
function drawPreviews() {
  const t = state.route;
  const f = state.mapFit;
  const k = 200 / $('minimap').width;
  let d = '';
  for (let i = 0; i < t.count; i += 2) {
    d += `${i ? 'L' : 'M'}${((t.x[i] * f.scale + f.ox) * k).toFixed(1)},${((t.z[i] * f.scale + f.oz) * k).toFixed(1)} `;
  }
  $('route-preview').querySelector('path').setAttribute('d', `${d}Z`);
  $('route-length').textContent = `${(t.length / 1000).toFixed(1)} km, ${LAPS} laps`;
  const c = /** @type {!HTMLCanvasElement} */ ($('campus-preview'));
  const g = c.getContext('2d');
  const ground = state.world.ground;
  // The main campus, from the athletic fields to Brookings.
  const s = state.world.pxPerM;
  const [minX, minZ] = state.world.bounds;
  g.drawImage(ground, (-600 - minX) * s, (-460 - minZ) * s, 1100 * s, 635 * s, 0, 0, c.width, c.height);
}

/** Builds the race-progress markers, the drift-charge chevrons and the hype meter. */
function buildMeters() {
  $('progress').innerHTML = state.racers.map((r) =>
    `<i class="${r.isPlayer ? 'you' : ''}" style="--c:${r.kart.character.kart}"></i>`).join('');
  $('charge').innerHTML = '<i></i>'.repeat(CHEVRONS);
  $('hype').querySelector('.cells').innerHTML = '<i></i>'.repeat(HYPE_CELLS);
  $('hype').querySelector('.word').innerHTML = [...'HYPE'].map((c) => `<i>${c}</i>`).join('');
}

/** Puts the player in front of Brookings for free driving. */
function placeAtSpawn() {
  const k = state.player.kart;
  k.reset(SPAWN.x, SPAWN.z, SPAWN.heading);
  k.settle(STEP, state.world);
  k.sync(0);
  state.cameraYaw = k.heading;
  placeCamera(1);
  post.resetHistory();
}

/** Hides menus and shows the HUD for a mode. */
function enter(mode) {
  startAudio();
  duckMusic(false);
  state.mode = mode;
  for (const id of ['title', 'menu', 'results', 'pause']) $(id).hidden = true;
  $('hud').hidden = false;
  document.body.classList.toggle('touch', prefersTouch());
  document.body.classList.toggle('racing', mode !== 'free');
  clearPresses();
}

/** Starts free driving. */
function startFree() {
  enter('free');
  for (const r of state.racers) r.kart.mesh.visible = r.isPlayer;
  state.course.show(false);
  state.items.group.visible = false;
  state.player.item = null;
  placeAtSpawn();
  state.traffic.scatter(state.player.kart.x, state.player.kart.z);
  playMusic('free');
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
  state.course.show(true);
  state.items.group.visible = true;
  state.items.reset();
  state.traffic.scatter(state.player.kart.x, state.player.kart.z);
  state.raceTime = 0;
  state.countdown = COUNTDOWN + 0.6;
  // Silence for the countdown; the race theme starts on "Go".
  playMusic(null);
  state.lastLap = 0;
  state.lastCount = null;
  Object.assign(state, {gasAt: null, lapStart: 0, laps: [], roulette: 0, wrongWay: 0, lastPlace: 0, lastOrder: [],
    cameraYaw: state.player.kart.heading, robbed: new Map()});
  for (const r of state.racers) if (r.driver) r.driver.grudge = null;
  post.resetHistory();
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

/** Goes to the main menu, from the title screen or after a race. */
function toMenu() {
  duckMusic(false);
  playMusic('menu');
  state.mode = 'menu';
  for (const id of ['title', 'hud', 'results', 'pause']) $(id).hidden = true;
  $('menu').hidden = false;
  document.body.classList.remove('racing');
  showBest();
  clearPresses();
}

/** Goes back to the title screen. */
function toTitle() {
  state.mode = 'title';
  $('menu').hidden = true;
  $('title').hidden = false;
  clearPresses();
}

/** Shows the best race time on the menu. */
function showBest() {
  const best = Number(localStorage.getItem(BEST_KEY));
  $('best').textContent = best ? ledTime(best) : '--:--.--';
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
    for (let j = i + 1; j < active.length; j++) {
      if (active[i].kart.collideWith(active[j].kart) && racing) shove(active[i], active[j]);
    }
  }
  if (racing) {
    for (const r of state.racers) {
      const lap = r.progress.lap;
      r.offCourse = advanceProgress(state.route, r.progress, r.kart.x, r.kart.z);
      if (r.isPlayer && r.progress.lap > lap && lap >= 0 && r.progress.lap <= LAPS) completeLap();
      if (r.progress.lap >= LAPS && r.finishTime == null) finish(r);
    }
    state.course.update(STEP, active);
    state.items.update(STEP, order, (event, r) => {
      if (!r.isPlayer) return;
      if (event === 'pickup') {
        state.roulette = ROULETTE;
      } else {
        play(event);
        state.shake = Math.max(state.shake, 0.5);
        ticker('Spun out', true);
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
      ticker(scooter ? 'You hit an e-scooter!' : 'You hit an e-biker!', true);
    }
  });
}

/** Hype a boosting kart takes from a rival it bumps, and how often one rival can be robbed. */
const STEAL = 0.15;
const STEAL_COOLDOWN = 1.5;
/** Seconds a CPU robbed by the player stays out for payback. */
const GRUDGE = 25;

/**
 * Lets a boosting kart that bumps a rival take some of its hype. A CPU the
 * player robs holds a grudge.
 * @param {!Racer} a
 * @param {!Racer} b
 */
function shove(a, b) {
  const [hitter, victim] = a.kart.boosting && !b.kart.boosting ? [a, b] :
    b.kart.boosting && !a.kart.boosting ? [b, a] : [null, null];
  if (!hitter || victim.kart.hype <= 0 || state.time - (state.robbed.get(victim) ?? -Infinity) < STEAL_COOLDOWN) return;
  state.robbed.set(victim, state.time);
  const taken = Math.min(STEAL, victim.kart.hype);
  victim.kart.hype -= taken;
  hitter.kart.addHype(taken);
  if (victim.isPlayer) {
    play('bump');
    ticker(`${hitter.kart.character.short} stole your hype`, true);
  } else if (hitter.isPlayer) {
    play('pickup');
    ticker(`Hype stolen from ${victim.kart.character.short}`);
    if (victim.driver) {
      if (!victim.driver.grudge) ticker(`${victim.kart.character.short} wants payback`, true);
      victim.driver.grudge = {target: hitter, time: GRUDGE};
    }
  }
}

/** The color tricks are called out in. */
const TRICK_COLOR = '#7ef0ff';

/** Reacts to what the player's kart did this step: sounds, callouts and camera shake. */
function playerEvents(events) {
  const k = state.player.kart;
  for (const e of events) {
    if (e === 'bonk') {
      play('bump');
      state.shake = Math.max(state.shake, 0.35);
    } else if (e === 'land') {
      play('land');
      state.shake = Math.max(state.shake, 0.12);
    } else if (e === 'hop' || e === 'tier') {
      play(e);
    } else if (e === 'boost') {
      play(e);
      sparkle(state.player.kart);
    } else if (e === 'trickstart') {
      play('trick');
    } else if (e === 'trick') {
      play('landed');
      state.trickCallout = {names: k.landed.join(' + '), points: formatPoints(k.landedPoints), kind: 'landed',
        time: TRICK_CALLOUT};
    } else if (e === 'bail') {
      play('bail');
      state.shake = Math.max(state.shake, 0.5);
      state.trickCallout = {names: k.landed.join(' + '), points: 'Bailed', kind: 'bailed', time: TRICK_CALLOUT};
    } else if (e === 'grind') {
      play('grind');
      pill('Rail grind', TRICK_COLOR);
    } else if (e === 'smash') {
      play('smash');
      state.shake = Math.max(state.shake, 0.6);
      pill('Smashed through');
    } else if (e === 'hype') {
      play('hype');
      state.shake = Math.max(state.shake, 0.7);
      flash('Hype!', 1.2);
      sparkle(k);
    } else if (e.startsWith('turbo')) {
      const tier = Number(e.slice(5));
      const name = ['Drift boost', 'Big drift boost', 'Max drift boost'][tier - 1];
      pill(k.chain > 1 ? `${name}  ×${k.chain}` : name, SPARK_COLORS[tier - 1]);
    } else if (e === 'spin') {
      state.shake = Math.max(state.shake, 0.4);
    }
  }
}

/** Records the player's lap time when it crosses the line. */
function completeLap() {
  const time = state.raceTime - state.lapStart;
  state.lapStart = state.raceTime;
  state.laps.push(time);
  play('lap');
  ticker(`Lap ${state.laps.length}  ${formatTime(time)}`);
}

/**
 * Calls out what just earned the player something.
 * @param {string} text
 * @param {string=} color The boost's color; gold by default.
 */
function pill(text, color = '#ffd43b') {
  const el = $('pill');
  el.style.setProperty('--boost', color);
  restart(el, text);
}

/**
 * Shows a smaller event line at the bottom of the screen.
 * @param {string} text
 * @param {boolean=} bad Whether it cost the player, which shows it in red.
 */
function ticker(text, bad = false) {
  const el = $('ticker');
  el.classList.toggle('bad', bad);
  restart(el, text);
}

/**
 * Sets an element's text and replays its show animation. The text goes in
 * a span of its own, which is what takes a gradient fill.
 */
function restart(el, text) {
  el.replaceChildren(Object.assign(document.createElement('span'), {textContent: text}));
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

/** A burst of glitter around a kart as a boost kicks in. */
function sparkle(k) {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 3 + Math.random() * 5;
    particles.spark({x: k.x, y: k.y + 0.8, z: k.z, vx: k.vx * 0.8 + Math.cos(a) * v, vy: 1 + Math.random() * 4,
      vz: k.vz * 0.8 + Math.sin(a) * v, gravity: 6, drag: 1.5, life: 0.5 + Math.random() * 0.4,
      size: 0.35 + Math.random() * 0.3, color: ['#ffffff', '#ff9ad5', '#ffd84a', '#9ad8ff'][i % 4]});
  }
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

/** Highlights one menu entry, clears its siblings, and shows its preview. */
function select(button) {
  for (const b of button.parentElement.children) b.classList.toggle('selected', b === button);
  const pane = button.dataset.pane;
  if (!pane) return;
  for (const p of document.querySelectorAll('.preview .pane')) p.hidden = p.dataset.pane !== pane;
}

/** Records a racer crossing the finish line for the last time. */
function finish(r) {
  r.finishTime = state.raceTime;
  r.kart.cheering = true;
  if (!r.isPlayer) return;
  play('finish');
  const place = standings(state.racers, state.route).indexOf(r) + 1;
  // A podium finish gets the winning tune; either way the results theme follows.
  playMusic(place <= 3 ? 'won' : 'lost');
  flash(place === 1 ? 'You win!' : 'Finish', 3);
  ticker(`${ordinal(place)} place in ${formatTime(r.finishTime)}`);
  const best = Number(localStorage.getItem(BEST_KEY));
  if (!best || r.finishTime < best) localStorage.setItem(BEST_KEY, String(r.finishTime));
  track(`race-finish/${place}`);
  setTimeout(showResults, 2600);
}

/** Uses a racer's item. */
function useItem(r) {
  const item = state.items.use(r);
  if (item && item !== 'espresso') r.kart.gesture('release', 0.35);
  // An espresso's boost sounds through the kart's own boost event.
  if (item && item !== 'espresso' && r.isPlayer) play('throw');
  if (item && r.isPlayer) ticker({espresso: 'Espresso', tray: 'Tray thrown', spill: 'Soda spilled'}[item]);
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
    const time = r.finishTime != null ? `<span class="led">${ledTime(r.finishTime)}</span>` : '<span>Racing</span>';
    // A CPU out for payback is marked as a rival.
    const rival = r.driver?.grudge ? ' <em class="rival">Rival</em>' : '';
    return `<li class="${r.isPlayer ? 'you' : ''}"><span>${ordinal(i + 1)}</span><span>${r.name}${r.isPlayer ? ' (you)' : ''}${rival}</span>${time}</li>`;
  });
  $('results-list').innerHTML = rows.join('');
  const best = Number(localStorage.getItem(BEST_KEY));
  $('results-best').textContent = best ? `Your best: ${formatTime(best)}` : '';
}

/**
 * Formats seconds for the LED face, which needs a fixed width: mm:ss.cc.
 * @param {number} t
 * @return {string}
 */
function ledTime(t) {
  return formatTime(t).padStart(8, '0');
}

/**
 * Shows a big message in the middle of the screen.
 * @param {string} text
 * @param {number=} seconds
 */
function flash(text, seconds = 1.4) {
  restart($('message'), text);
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
  // Pull back and up in the air, so a trick shows whole.
  const air = k.launched ? 1 : 0;
  let back = 7.2 + Math.min(k.speed, 36) * 0.035 + (k.boosting ? 0.6 : 0) + air * 2;
  // Pull in short of any wall behind the kart, so the camera never ends up
  // inside a building.
  for (let d = 1; d <= back; d += 0.5) {
    if (state.world.blocked(k.x - Math.cos(yaw) * d, k.z - Math.sin(yaw) * d, 0.6)) {
      back = Math.max(2, d - 0.6);
      break;
    }
  }
  const cx = k.x - Math.cos(yaw) * back;
  const cz = k.z - Math.sin(yaw) * back;
  // Never dip below the ground behind the kart on a slope.
  const floor = state.world.heightAt(cx, cz) + 1.2;
  camera.position.x += (cx - camera.position.x) * blend;
  camera.position.z += (cz - camera.position.z) * blend;
  camera.position.y += (Math.max(k.y + 3.9 + air, floor) - camera.position.y) * blend;
  state.shake = Math.max(0, state.shake - dt * 2.2);
  const jolt = state.shake * state.shake;
  // Look ahead along the camera's own heading, so a drifting kart stays
  // centered and shows its angle.
  camera.lookAt(k.x + Math.cos(yaw) * 7 + (Math.random() - 0.5) * jolt, k.y + 1.3 + (Math.random() - 0.5) * jolt,
      k.z + Math.sin(yaw) * 7 + (Math.random() - 0.5) * jolt);
  // In portrait, widen the view so the road ahead still fits side to side.
  const base = camera.aspect >= 1 ? 66 :
    Math.min(100, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(70) / 2) / camera.aspect) * 180 / Math.PI);
  const fov = base + (k.boosting ? 8 : 0) + Math.min(k.speed, 36) * 0.12;
  camera.fov += (fov - camera.fov) * Math.min(1, blend * 2);
  camera.updateProjectionMatrix();
}

/** Shows the speed and the race clock, the speed in yellow while boosting. */
function drawReadout() {
  const r = state.player;
  const k = r.kart;
  const kmh = String(Math.round(k.speed * 3.6));
  const value = $('speed-value');
  if (value.textContent !== kmh) value.textContent = kmh;
  value.parentElement.parentElement.classList.toggle('boost', k.boosting);
  if (state.mode !== 'free') $('time-total').textContent = formatTime(r.finishTime ?? state.raceTime);
}

/**
 * Lights chevrons up the charge rail: climbing through the tier colors while
 * a drift charges, and draining while the boost it earned runs.
 */
function drawCharge() {
  const k = state.player.kart;
  let lit = 0;
  let color = SPARK_COLORS[0];
  if (k.drifting) {
    lit = Math.min(CHEVRONS, Math.floor(k.driftTime / DRIFT_TIERS[2] * CHEVRONS));
    color = SPARK_COLORS[Math.max(0, k.driftTier - 1)];
  } else if (k.boosting) {
    lit = Math.ceil(Math.min(1, k.boostTime / 1.5) * CHEVRONS);
    color = '#ffb13b';
  }
  [...$('charge').children].forEach((c, i) => {
    c.classList.toggle('on', i < lit);
    c.style.setProperty('--c', color);
  });
}

/**
 * Lights cells up the hype meter and the letters above it a quarter at a
 * time, and drains them while hype mode runs.
 */
function drawHype() {
  const k = state.player.kart;
  const el = $('hype');
  const fill = k.hyped ? Math.min(1, k.hypeTime / HYPE_TIME) : k.hype;
  const lit = Math.round(fill * HYPE_CELLS);
  [...el.querySelector('.cells').children].forEach((c, i) => c.classList.toggle('on', i < lit));
  [...el.querySelector('.word').children].forEach((c, i) => c.classList.toggle('on', k.hyped || fill >= (i + 1) / 4));
  el.classList.toggle('full', k.hyped);
}

/** @return {string} Trick points as shown, rounded to tens with thousands separators. */
function formatPoints(points) {
  return (Math.round(points * POINTS / 10) * 10).toLocaleString('en-US');
}

/**
 * The trick string: the tricks on the jump under way with their points and
 * multiplier, then, for a moment after the landing, the total in green or
 * the bail in red.
 */
function drawTricks(dt) {
  const air = state.player.kart.air;
  let names = '';
  let points = '';
  let kind = '';
  const callout = state.trickCallout;
  if (callout && callout.time > 0) {
    callout.time -= dt;
    ({names, points, kind} = callout);
  } else if (air.busy || air.grabs.length) {
    names = air.names().join(' + ');
    const {base, multiplier} = air.tally();
    if (base > 0) points = `${formatPoints(base)} × ${Number(multiplier.toFixed(2))}`;
  }
  const el = $('tricks');
  if ($('trick-names').textContent !== names) $('trick-names').textContent = names;
  if ($('trick-points').textContent !== points) $('trick-points').textContent = points;
  if (el.dataset.kind !== kind) {
    el.dataset.kind = kind;
    el.classList.remove('pop');
    void el.offsetWidth;
    if (kind) el.classList.add('pop');
  }
}

/** Moves each racer's marker up the progress rail. */
function drawProgress() {
  const total = state.route.length * LAPS;
  const markers = $('progress').children;
  state.racers.forEach((r, i) => {
    const done = r.finishTime != null ? 1 :
      Math.min(1, Math.max(0, (r.progress.lap * state.route.count + r.progress.index) * state.route.step / total));
    markers[i].style.bottom = `${(done * 100).toFixed(2)}%`;
  });
}

/** Spins the item name through every item before landing on the one won. */
function drawItem(dt) {
  const r = state.player;
  const box = $('item');
  const name = $('item-name');
  if (state.roulette > 0) {
    state.roulette -= dt;
    state.rouletteTick -= dt;
    if (state.rouletteTick <= 0) {
      // Ticks slow down as the roulette winds down.
      state.rouletteTick = 0.05 + (1 - state.roulette / ROULETTE) * 0.12;
      const all = Object.values(ITEMS);
      name.textContent = all[Math.floor(Math.random() * all.length)].name;
      box.className = 'item race-only spinning';
      play('tick');
    }
    if (state.roulette <= 0) {
      box.dataset.shown = '';
      play('pickup');
    }
    return;
  }
  const shown = r.item || '';
  if (box.dataset.shown === shown && !box.classList.contains('spinning')) return;
  box.dataset.shown = shown;
  name.textContent = r.item ? ITEMS[r.item].name : '';
  box.className = `item race-only${r.item ? '' : ' empty'}`;
}

/**
 * Draws the minimap: in a race, the whole route as a white outline with a
 * dot for every racer; in free drive, the ground around the player.
 */
function drawMinimap() {
  const map = /** @type {!HTMLCanvasElement} */ ($('minimap'));
  const g = map.getContext('2d');
  const k = state.player.kart;
  g.clearRect(0, 0, map.width, map.height);
  if (state.mode === 'free') {
    const w = state.world;
    const span = 320;
    const s = w.pxPerM;
    const [minX, minZ] = w.bounds;
    g.save();
    g.beginPath();
    g.arc(map.width / 2, map.height / 2, map.width / 2 - 6, 0, Math.PI * 2);
    g.clip();
    g.drawImage(w.ground, (k.x - minX - span / 2) * s, (k.z - minZ - span / 2) * s, span * s, span * s,
        0, 0, map.width, map.height);
    g.restore();
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(map.width / 2, map.height / 2, map.width / 2 - 6, 0, Math.PI * 2);
    g.stroke();
    arrow(g, map.width / 2, map.height / 2, k.heading);
    return;
  }
  const t = state.route;
  const f = state.mapFit;
  const at = (x, z) => [x * f.scale + f.ox, z * f.scale + f.oz];
  g.lineJoin = 'round';
  for (const [width, color] of [[8, 'rgba(0, 0, 0, 0.55)'], [3.5, '#fff']]) {
    g.lineWidth = width;
    g.strokeStyle = color;
    g.beginPath();
    for (let i = 0; i <= t.count; i += 2) g.lineTo(...at(t.x[i % t.count], t.z[i % t.count]));
    g.stroke();
  }
  for (const r of state.racers) {
    if (r.isPlayer) continue;
    const [x, y] = at(r.kart.x, r.kart.z);
    g.fillStyle = r.kart.character.kart;
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, 6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  arrow(g, ...at(k.x, k.z), k.heading);
}

/** Draws the player's arrow on a minimap. */
function arrow(g, x, y, heading) {
  g.save();
  g.translate(x, y);
  g.rotate(heading);
  g.fillStyle = '#ff3b30';
  g.strokeStyle = '#fff';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(11, 0);
  g.lineTo(-7, 7);
  g.lineTo(-3, 0);
  g.lineTo(-7, -7);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** Updates the HUD. */
function updateHud(dt) {
  const r = state.player;
  const k = r.kart;
  drawReadout();
  drawCharge();
  drawHype();
  drawTricks(dt);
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
    $('lap-value').textContent = `${lap}/${LAPS}`;
    if (state.mode === 'race' && lap > state.lastLap) {
      if (lap === LAPS && state.lastLap) {
        flash('Final lap', 1.8);
        setMusicTempo(1.06);
      }
      state.lastLap = lap;
    }
    const order = standings(state.racers, state.route);
    const place = order.indexOf(r) + 1;
    if (place !== state.lastPlace) {
      if (state.lastPlace && state.mode === 'race' && r.finishTime == null) {
        const other = place < state.lastPlace ? order[place] : order[place - 2];
        if (other) ticker(place < state.lastPlace ? `Passed ${other.kart.character.short}` : `${other.kart.character.short} passed you`, place > state.lastPlace);
      }
      $('place-num').textContent = String(place);
      $('place-suffix').textContent = ordinal(place).slice(-2);
      $('place-of').textContent = `/${state.racers.length}`;
      const pos = $('position');
      pos.className = `pos race-only p${place}`;
      if (state.lastPlace) {
        void pos.offsetWidth;
        pos.classList.add('pop');
      }
      state.lastPlace = place;
    }
    drawProgress();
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
    pill('Rocket start');
  } else if (state.gasAt != null && state.gasAt > COUNTDOWN - 0.5) {
    k.stall(0.9);
    play('stall');
    ticker('Too early', true);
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
  if (consume('pause')) {
    if (state.mode === 'menu') toTitle();
    else togglePause();
  }
  if (consume('mute')) flipSound();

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
  if (state.mode === 'title' || state.mode === 'menu') {
    // Idle on the menus: a slow sweep across Brookings's front lawn.
    const t = now / 1000;
    const x = 470 + Math.sin(t * 0.07) * 25;
    const z = -222 + Math.sin(t * 0.05) * 60;
    camera.position.set(x, state.world.heightAt(x, z) + 4, z);
    camera.lookAt(320, state.world.heightAt(320, -223) + 14, -223);
    if (state.mode === 'menu') navigateMenu();
    else if (consume('confirm')) toMenu();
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
  setMusicHype(running && k.hyped);
  particles.setView(camera, renderer.domElement.height);
  state.world.update(now / 1000);
  sky.position.copy(camera.position);
  // Ghost trails grow with speed, as on PS2-era racers.
  const fast = ['free', 'race', 'results'].includes(state.mode) ? Math.max(0, (k.speed - 12) / 24) : 0;
  post.ghost = Math.min(1, fast) * GHOST_SPEED + (k.boosting ? GHOST_BOOST : 0);
  post.render(scene, camera);
}

window.addEventListener('resize', resize);
resize();
initInput();
document.body.classList.toggle('touch', prefersTouch());
for (const button of document.querySelectorAll('.menu-list button')) {
  button.addEventListener('pointerenter', () => select(button));
}
// Browsers only allow sound after a tap or key press, and Safari ignores
// some kinds, so every gesture tries to unlock it until it is running.
const wake = () => {
  startAudio();
  if (state.mode === 'menu') playMusic('menu');
};
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  window.addEventListener(type, wake, {capture: true, passive: true});
}
$('play-race').addEventListener('click', startRace);
$('play-free').addEventListener('click', startFree);
$('again').addEventListener('click', startRace);
$('results-free').addEventListener('click', startFree);
$('results-menu').addEventListener('click', toMenu);
$('resume').addEventListener('click', togglePause);
$('restart').addEventListener('click', () => (state.resume === 'free' ? startFree() : startRace()));
$('quit').addEventListener('click', toMenu);
$('pause-button').addEventListener('click', togglePause);
/** Shows the sound setting on the main and pause menus. */
function showSound() {
  const label = isMuted() ? 'Off' : 'On';
  for (const id of ['sound-state', 'sound-detail', 'mute-state']) $(id).textContent = label;
}

/** Flips the sound and shows the new setting. */
function flipSound() {
  toggleMute();
  showSound();
}
$('mute').addEventListener('click', flipSound);
$('sound').addEventListener('click', flipSound);
$('title').addEventListener('click', () => state.mode === 'title' && state.world && toMenu());
load().catch((e) => {
  $('press').textContent = 'The campus failed to load. Refresh to try again.';
  throw e;
});
requestAnimationFrame(frame);
if (location.hostname === 'localhost') window.__debug = Object.assign(state, {step});
track('boot');
