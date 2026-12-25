/**
 * @fileoverview WashU Kart: the main loop, modes (menu, free drive, race),
 * camera, HUD and menus.
 */

import * as THREE from 'three';
import {Driver} from './ai.js';
import {track} from './analytics.js';
import {Rescue, edgeNudge, landsWithin} from './assist.js';
import {hushWind, play, setEffects, setEngine, setMuffled, setScreech, sleepAudio, startAudio} from './audio.js';
import {Course} from './course.js';
import {Drop} from './drop.js';
import {clearPresses, consume, initInput, onGas, onTouch, pollGamepad, prefersTouch, readControls, readPlay, releaseAll, setLayout} from './input.js';
import {ITEMS, Items} from './items.js';
import {AIR_GRAVITY, CHARACTERS, HYPE_TIME, Kart} from './kart.js';
import {MuddBall, onPitch} from './mudd-ball.js';
import {duckMusic, endBurst, playBurst, playMusic, playSong, preloadMusic, resumeMusic, setMusic, setMusicHype, setMusicTempo, sleepMusic} from './music.js';
import {Particles} from './particles.js';
import {Post} from './post.js';
import {SKY_CIRCUIT, advanceProgress, buildTrack, finished, formatTime, halfWidths, leapOf, nearTrack, ordinal,
  profileLength, raceLength, shortcutsOf, standings} from './race.js';
import {Jukebox, VOLUMES} from './soundtrack.js';
import {load as recall, save} from './storage.js';
import {Terrain} from './terrain.js';
import {GRABS, GRADES, countUp} from './tricks.js';
import {Traffic} from './traffic.js';
import {SUNSET_DIRECTION, buildSky, buildWorld} from './world.js';

/** Rendered height in pixels, as on a PS2; the canvas is scaled up smoothly. Held upright, a phone's width is set instead. */
const RENDER_HEIGHT = 480;
const RENDER_WIDTH_UPRIGHT = 420;
/**
 * On a device that can't keep up, the picture is drawn smaller: the frame
 * time, in seconds, that counts as too slow, how many frames it's averaged
 * over, how much smaller each time, and the smallest.
 */
const SLOW = {frame: 1 / 40, over: 90, shrink: 0.8, least: 0.5};
const HAZE = '#d3e3ea';
const SUN_DIRECTION = new THREE.Vector3(0.45, 0.55, 0.7);
const STEP = 1 / 120;
const COUNTDOWN = 3;
/**
 * How good the CPU drivers are at each difficulty: their top speeds relative to
 * the player's, and the most they slow down for a player behind or speed up
 * after one ahead, as fractions of that. Then their lanes across the route.
 */
const DIFFICULTIES = {
  easy: {name: 'Easy', skill: [0.85, 0.79, 0.74, 0.69], wait: 0.12, hurry: 0.05},
  normal: {name: 'Normal', skill: [0.98, 0.96, 0.94, 0.92], wait: 0.1, hurry: 0.12},
  hard: {name: 'Hard', skill: [1.04, 1.02, 1, 0.97], wait: 0.05, hurry: 0.12},
};
const CPU_LANES = [-1.3, 1.3, -0.6, 0.6];
/** Where each racer starts on the grid; the player is index 0 and starts fourth. */
const GRID_SLOTS = [3, 0, 1, 2, 4];
/** In front of Brookings Hall, facing west through its arch. */
const SPAWN = {x: 380, z: -222.6, heading: Math.PI};
/**
 * The courses: each one's name, how many laps a race on it runs, and where
 * its best time is kept, named for the layout so a best on an earlier one
 * doesn't carry over.
 */
const TRACKS = [
  {id: 'loop', name: 'Campus Loop', laps: 2, best: 'washukart.best.loop7'},
  {id: 'sky', name: 'Sky Circuit', laps: 1, best: 'washukart.best.sky5'},
];
/** How much room a CPU driver has either side on the Sky Circuit, in meters: plenty, on a wide deck. */
const SKY_ROOM = 20;
/** The stretch of the Sky Circuit, in samples, over which day turns to sunset. */
const DUSK = {from: 520, to: 960};
/** How far off things fade into the haze: by day, and underwater, where it's blue. */
const FOG = {near: 90, far: 620, under: {color: '#1b86b8', near: 6, far: 75}};
/** Colors of the haze and the light at sunset. */
const EVENING = {haze: '#e59a72', sun: '#ff9d5c', sky: '#e0b6cf', ground: '#8c6f78'};
/** How long the player's view slows as glass shatters round them, in real seconds. */
const SHATTER_SLOWMO = 0.4;

const $ = (id) => document.getElementById(id);

/**
 * @return {!THREE.WebGLRenderer}
 * @throws {!Error} Without WebGL 2, after saying so on the title screen.
 */
function startRenderer() {
  try {
    return new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'});
  } catch (e) {
    showProblem("This browser can't draw 3D. Update it or turn on hardware acceleration.");
    throw e;
  }
}

/** Puts a problem that stops the game on the title screen, in place of its prompt. */
function showProblem(text) {
  $('press').textContent = text;
  $('press').classList.add('problem');
}
const canvas = /** @type {!HTMLCanvasElement} */ ($('scene'));
const renderer = startRenderer();
renderer.setPixelRatio(1);
const post = new Post(renderer);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(HAZE, FOG.near, FOG.far);
/** The menus' field of view, in degrees. */
const FOV = 66;
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.3, 1500);
const sky = buildSky(SUN_DIRECTION);
scene.add(sky);
const particles = new Particles(scene);
/** Seconds the item roulette spins before it lands. */
const ROULETTE = 1.1;
/** Before "Go", the window in which pressing the gas earns a rocket start. */
const ROCKET_WINDOW = 1.05;

const ambient = new THREE.HemisphereLight('#dceeff', '#6b7f4a', 1.9);
scene.add(ambient);
const sun = new THREE.DirectionalLight('#fff0d6', 2.3);
sun.position.copy(SUN_DIRECTION);
scene.add(sun);

/**
 * A kart in the race and what it knows about its race.
 * @typedef {{kart: !Kart, name: string, isPlayer: boolean, driver: ?Driver,
 *     progress: {index: number, lap: number}, item: ?string,
 *     finishTime: ?number, offCourse: number, astray: number}}
 */
let Racer;

/** Where the hints the player has learned are remembered. */
const HINTS_KEY = 'washukart.hints';
/** Where the player's settings are remembered. */
const SETTINGS_KEY = 'washukart.settings';
/** Which way settings are saved: since 2, only the ones the player changed. */
const SETTINGS_VERSION = 2;
/** How the game is set until the player changes it: gentler on a phone's touch controls than on a keyboard. */
const DEFAULTS = prefersTouch() ? {difficulty: 'easy', assist: true, sound: 'all'} :
  {difficulty: 'normal', assist: false, sound: 'all'};
/** What the game is set to: difficulty is a key of DIFFICULTIES. */
const settings = {...DEFAULTS, ...chosenSettings()};
if (!DIFFICULTIES[settings.difficulty]) settings.difficulty = DEFAULTS.difficulty;
/** What can be heard at each sound setting, and what it's called. */
const SOUNDS = {
  all: {name: 'Music and effects', music: true, effects: true},
  effects: {name: 'Effects only', music: false, effects: true},
  off: {name: 'Off', music: false, effects: false},
};
if (!SOUNDS[settings.sound]) settings.sound = 'all';

/** @return {!Object} The settings the player has changed. */
function chosenSettings() {
  const {v, ...saved} = parseSaved(SETTINGS_KEY);
  if (v === SETTINGS_VERSION) return saved;
  // Saved as they stood on a first visit, changed or not, so only the sound can be told for a choice.
  return saved.sound ? {sound: saved.sound} : {};
}

/**
 * @param {string} key
 * @return {!Object} An object remembered as JSON, empty if there's none or it's garbled.
 */
function parseSaved(key) {
  try {
    return JSON.parse(recall(key)) || {};
  } catch {
    return {};
  }
}

/** Where what's switched off on the soundtrack is remembered. */
const SOUNDTRACK_KEY = 'washukart.soundtrack';
/** What plays in Mudd Ball. */
const jukebox = new Jukebox(VOLUMES.flatMap((v) => v.songs), parseSaved(SOUNDTRACK_KEY), Date.now());

const state = {
  /** title, menu, free, countdown, race, results, ball, balldone or paused. */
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
  /** Spots when the player needs putting back on course. */
  rescue: new Rescue(),
  /** Drives the player's kart after it finishes. */
  autopilot: null,
  /** @type {?Drop} The opening scene, over the title screen. */
  drop: null,
  time: 0,
  raceTime: 0,
  countdown: 0,
  placeTimer: 0,
  messageTimer: 0,
  lastLap: 0,
  /** The chase camera's eased heading, and how hard it is shaking. */
  cameraYaw: 0,
  shake: 0,
  /** Whether a song's come on that hasn't been named yet. */
  songDue: false,
  /** When its name comes down again, and what'll take news down, for clearTimeout. */
  songUntil: 0,
  newsTimer: 0,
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
  /** @type {!Object<string, number>} How many times the player has done what each hint teaches. */
  hints: parseSaved(HINTS_KEY),
  /** Whether hype mode was running last frame, and when it was last set off, to flare the meter. */
  wasHyped: false,
  ignitedAt: -Infinity,
  /** Seconds left of the hype-mode hint, and of the one after a bail. */
  hypeHint: 0,
  bailHint: 0,
  /** Seconds until the results show, once the player has finished. */
  resultsIn: 0,
  /** @type {?{names: string, points: number}} The race's best landing. */
  bestTrick: null,
  /** The fastest the player's gone this race, in km/h. */
  topSpeed: 0,
  /** @type {!Array<{x: number, z: number, heading: number}>} Where the player was over the last few seconds of free drive. */
  trail: [],
  /** How much smaller than usual the picture is drawn, and what that did for the frame rate. */
  scale: 1,
  pace: {frames: 0, seconds: 0, before: 0, settled: false},
  /** The hint on screen, as HTML. */
  hintShown: '',
  /** How far day has turned to sunset, 0 to 1, the haze's color for it, and whether the camera is underwater. */
  dusk: null,
  haze: new THREE.Color(HAZE),
  underwater: false,
  /** Real seconds of slow motion left. */
  slowmo: 0,
  /** How far round the chase camera has swung to show a trick, in radians. */
  cameraSwing: 0,
  /** How far the chase camera has moved in for a jump, 0 to 1. */
  airCam: 0,
  /** When the last trick chime played, and how many have on this jump. */
  chimedAt: -Infinity,
  chimes: 0,
  /** @type {?{names: string, points: string, kind: string, time: number}} A landing or bail being called out. */
  trickCallout: null,
  /** When an overtake was last called out. */
  passedAt: -Infinity,
  /** @type {?MuddBall} The Mudd Ball pitch and match, and how many a side play. */
  ball: null,
  side: 2,
  /** The race minimap's fit: scale and offset from map meters to canvas pixels. */
  mapFit: null,
};

/**
 * Hints shown at the moment they're needed: how many times the player must
 * do the thing before each stops showing, and its text for keys and for
 * touch.
 */
const HINTS = {
  drive: {learned: 2, keys: '<kbd class="arrow">↑</kbd> to drive, <kbd class="arrow">←</kbd> <kbd class="arrow">→</kbd> to steer',
    touch: 'Slide left thumb to steer'},
  rocket: {learned: 1, keys: '<kbd class="arrow">↑</kbd> on the last red light for a rocket start',
    touch: 'Tap <b>Drift</b> on the last red light for a rocket start'},
  drift: {learned: 3, keys: 'Hold <kbd>Enter</kbd> and steer to drift. Let go to boost',
    touch: 'Hold <b>Drift</b> and steer. Let go to boost'},
  item: {learned: 2, keys: '<kbd>E</kbd> to use it', touch: 'Tap <b>Item</b>'},
  air: {learned: 3, keys: '<kbd class="arrow">←</kbd> <kbd class="arrow">→</kbd> to spin, <kbd>Enter</kbd> to grab. Let go to land',
    touch: 'Slide: spin. <b>Drift</b>: grab. Let go to land'},
  bail: {learned: Infinity, keys: 'Let go before you land', touch: 'Let go before you land'},
  charged: {learned: 2, keys: 'Hype is full! Press <kbd>F</kbd>', touch: 'Hype is full! Tap <b>Hype</b>'},
  hype: {learned: 2, keys: 'In the air, tap <kbd class="arrow">↓</kbd> <kbd class="arrow">↑</kbd> <kbd>Enter</kbd>',
    touch: 'In the air, tap <b>Drift</b>'},
  kickoff: {learned: 2, keys: '<kbd class="arrow">↑</kbd> to drive, <kbd class="arrow">←</kbd> <kbd class="arrow">→</kbd> to steer. Hit the ball in the blue goal',
    touch: 'Slide left thumb to steer. Hit the ball in the blue goal'},
  honey: {learned: 2, keys: 'Hold <kbd>Left click</kbd> to use honey and speed up', touch: 'Hold <b>Honey</b> to speed up'},
  jump: {learned: 2, keys: '<kbd>Right click</kbd> to jump at a high ball', touch: '<b>Jump</b> at a high ball'},
  flip: {learned: 3, keys: '<kbd>Right click</kbd> again with a direction to flip into the ball', touch: '<b>Jump</b> twice to flip into the ball'},
  lost: {learned: Infinity, keys: 'Off course! Press <kbd>R</kbd>', touch: 'Off course!'},
};
/** Seconds the hype-mode hint stays up, and the one after a bail. */
const HYPE_HINT = 4;
const BAIL_HINT = 2.5;
/** Seconds into a race, or a free drive, that the driving hint goes, and the drifting one after it. */
const DRIVE_HINT = 5;
const DRIFT_HINT = 18;

/** Cells up the hype meter. */
const HYPE_CELLS = 16;
/** Seconds the hype meter and the screen's edges flare as hype mode is set off. */
const IGNITE = 0.6;
/** Seconds of hype mode left when the meter starts blinking that it's running out. */
const HYPE_ENDING = 1.5;
/** Seconds a landing's grade stays stamped on screen, long enough to read after a big trick. */
const GRADE_STAMP = 1.2;
/**
 * Real seconds of slow motion as a hype-mode trick starts, and as an
 * Ascendant one does, and how fast the game runs through it.
 */
const SLOWMO = 0.5;
const SLOWMO_ASCENDANT = 0.9;
const SLOWMO_SPEED = 0.45;
/** Semitones up from the first, for the chime of each trick in a combo: a major pentatonic run. */
const CHIME_STEPS = [0, 2, 4, 7, 9, 12, 14];
/** Hoops come in strings, so each rings softer than a landing, whose sound it shares. */
const HOOP_LOUDNESS = 0.35;
/** Seconds within which tricks registering together share one chime. */
const CHIME_GAP = 0.08;
/** How far round the camera swings, in radians, to show a hype-mode trick. */
const CAMERA_SWING = 0.75;
/** Seconds a landed or bailed jump stays called out. */
const TRICK_CALLOUT = 1.3;
/** Whether the player's device asks for less motion. */
const STILL = window.matchMedia('(prefers-reduced-motion: reduce)');
/** Seconds between callouts of overtakes, so a scrap for a place isn't shouted over. */
const PASS_NEWS = 4;
/** Trick points as shown: a trick worth 1 shows as 100. */
const POINTS = 100;
/** Ghosting strength at full speed, and extra while boosting. */
const GHOST_SPEED = 0.45;
const GHOST_BOOST = 0.15;

/**
 * Sizes the drawing buffer to a fixed low height, or upright a fixed low
 * width, matching the window's shape, and never finer than the screen.
 */
function resize() {
  const [width, height] = [canvas.clientWidth, canvas.clientHeight];
  if (!width || !height) return;
  const fit = height <= width ? RENDER_HEIGHT / height : RENDER_WIDTH_UPRIGHT / width;
  const k = Math.min(window.devicePixelRatio || 1, fit) * state.scale;
  const w = Math.round(width * k);
  const h = Math.round(height * k);
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  railHeight = $('progress')?.clientHeight || 0;
}

/**
 * Draws the picture smaller on a device too slow for it. If that doesn't
 * help, as when a phone saving power holds every page to 30 frames a
 * second, the size goes back and stays.
 * @param {number} dt Seconds the last frame took.
 */
function keepPace(dt) {
  const pace = state.pace;
  if (pace.settled) return;
  pace.frames++;
  pace.seconds += dt;
  if (pace.frames < SLOW.over) return;
  const average = pace.seconds / pace.frames;
  Object.assign(pace, {frames: 0, seconds: 0});
  if (pace.before && average > pace.before * 0.92) {
    state.scale /= SLOW.shrink;
    pace.settled = true;
  } else if (average > SLOW.frame && state.scale > SLOW.least) {
    state.scale *= SLOW.shrink;
    pace.before = average;
  } else {
    pace.before = 0;
    return;
  }
  resize();
}

/** Loads the campus and builds the world, the karts and the race course. */
async function load() {
  // Spelled out so the deploy's version stamp (scripts/stamp.js) finds each URL.
  const [campus, terrain, route] = await Promise.all([
    fetch('src/campus.json').then((r) => r.json()),
    fetch('src/terrain.json').then((r) => r.json()),
    fetch('src/route.json').then((r) => r.json()),
  ]);
  // The start banner is lettered in the logo's face, so it must be loaded first.
  await document.fonts.load('80px "Mayro Kart Retro"').catch(() => {});
  state.route = buildTrack(route.points, route.step);
  state.route.clearance = route.clearance;
  state.route.at = route.at;
  state.route.shortcuts = shortcutsOf(state.route, route.shortcuts || []);
  const sky = buildTrack(SKY_CIRCUIT.points, 2, true);
  Object.assign(sky, {line: SKY_CIRCUIT.line, finish: SKY_CIRCUIT.finish, clearance: new Array(sky.count).fill(SKY_ROOM)});
  const {cut} = SKY_CIRCUIT;
  sky.shortcuts = shortcutsOf(sky, [[cut.from, cut.to]]);
  // Nothing stands on the track or between it and its barriers, on either course.
  const landing = profileLength(SKY_CIRCUIT.profile) - 14;
  const ground = {count: sky.count - landing, x: sky.x.slice(landing), z: sky.z.slice(landing)};
  // The lawn over the garage keeps its trees.
  const {at, x, z, count} = state.route;
  const half = halfWidths(state.route);
  const open = Array.from({length: count}, (_, i) => i).filter((i) => i < at.portalIn || i > at.portalOut);
  const pick = (a) => Float32Array.from(open, (i) => a[i]);
  const onTrack = [nearTrack({count: open.length, x: pick(x), z: pick(z)}, pick(half), 2.4),
    nearTrack(ground, new Float32Array(ground.count).fill(SKY_CIRCUIT.field.half), 2.4)];
  const leap = leapOf(state.route);
  const keepClear = (x, z) => onPitch(x, z) || onTrack.some((near) => near(x, z)) || state.route.shortcuts.some((s) => nearLine(s, x, z)) ||
      nearLine(leap, x, z);
  const world = buildWorld(campus, new Terrain(terrain), renderer.capabilities.maxTextureSize, keepClear, state.route);
  state.world = world;
  scene.add(world.group);
  const courses = [new Course(state.route, world), new Course(sky, world, SKY_CIRCUIT)];
  state.tracks = TRACKS.map((track, n) => {
    const route = [state.route, sky][n];
    const course = courses[n];
    scene.add(course.group);
    const items = new Items(scene, world, route, course.itemRows);
    items.group.visible = false;
    return {...track, route, course, items};
  });
  state.traffic = new Traffic(scene, world, campus.ways);

  state.racers = CHARACTERS.map((character, i) => {
    const kart = new Kart(character);
    kart.particles = particles;
    scene.add(kart.mesh);
    kart.mesh.visible = i === 0;
    return {kart, name: character.name, isPlayer: i === 0, driver: null, progress: {index: 0, lap: 0},
      item: null, finishTime: null, offCourse: 0, astray: 0};
  });
  state.player = state.racers[0];
  state.racers.slice(1).forEach((r, i) => {
    r.driver = new Driver(r, state.route, 1, CPU_LANES[i]);
  });
  state.ball = new MuddBall({scene, world, camera, particles, play, flash, ticker, learn, playBurst, endBurst, setMusicTempo, cut: () => post.resetHistory(),
    shake: (jolt) => {
      if (!STILL.matches) state.shake = Math.max(state.shake, jolt);
      return state.shake;
    }});
  state.drop = new Drop(scene, state.player.kart, world);
  setDifficulty(settings.difficulty);
  setSound(settings.sound);
  showOptions();
  warmShaders();
  selectTrack(state.tracks[0]);
  placeAtSpawn();
  state.drop.board();
  buildMeters();
  document.body.classList.add('ready');
  // The title theme plays from the start, if the browser allows sound
  // before a click or key press; if not, the first one starts it.
  startAudio();
  playMusic('title');
  $('press').textContent = onTouch() ? 'Tap to start' : 'Press Enter';
  $('about-map').textContent = campus.attribution;
  $('about-terrain').textContent = terrain.attribution.replace(/^Elevation: /, '');
  showBest();
}

/** How far either side of a shortcut's line nothing may stand, in meters. */
const SHORTCUT_ROOM = 4;

/** @return {boolean} Whether a point is in the way of a shortcut. */
function nearLine({ax, az, bx, bz}, x, z) {
  const [dx, dz] = [bx - ax, bz - az];
  const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
  return t > 0 && t < 1 && Math.hypot(x - ax - dx * t, z - az - dz * t) < SHORTCUT_ROOM;
}

/**
 * Sets how fast the CPU drivers are.
 * @param {string} level A key of DIFFICULTIES.
 */
function setDifficulty(level) {
  settings.difficulty = level;
  state.racers.slice(1).forEach((r, i) => {
    r.driver.skill = DIFFICULTIES[level].skill[i];
    r.driver.wait = DIFFICULTIES[level].wait;
    r.driver.hurry = DIFFICULTIES[level].hurry;
  });
}

/** @param {string} level A key of SOUNDS. */
function setSound(level) {
  settings.sound = level;
  setMusic(SOUNDS[level].music);
  setEffects(SOUNDS[level].effects);
}

/** Remembers the settings and shows them on the Options page. */
function saveSettings() {
  const chosen = Object.entries(settings).filter(([key, value]) => value !== DEFAULTS[key]);
  save(SETTINGS_KEY, JSON.stringify({...Object.fromEntries(chosen), v: SETTINGS_VERSION}));
  showOptions();
}

/** Shows each setting under its name on the Options page. */
function showOptions() {
  $('set-difficulty').querySelector('small').textContent = DIFFICULTIES[settings.difficulty].name;
  $('set-assist').querySelector('small').textContent = settings.assist ? 'On' : 'Off';
  $('set-sound').querySelector('small').textContent = SOUNDS[settings.sound].name;
  // iPhones don't let a page fill the screen; there, adding it to the home screen does.
  $('set-full').hidden = !document.fullscreenEnabled;
  $('set-full').querySelector('small').textContent = document.fullscreenElement ? 'On' : 'Off';
}

/** @return {string} The key after one in an object, going round. */
function nextKey(object, key) {
  const keys = Object.keys(object);
  return keys[(keys.indexOf(key) + 1) % keys.length];
}

/** Opens the Options page over the menu it was picked from, which comes back after. */
function openOptions(from) {
  state.optionsFrom = from;
  $(from).hidden = true;
  $('options').hidden = false;
  clearPresses();
}

/** Opens a page off the main menu: the courses to race on, or how many play a side in a match. */
function openPage(id) {
  $('menu').hidden = true;
  $(id).hidden = false;
  if (id === 'races') lendPreview($(id));
  // From the top, rather than on the Back it was last left by.
  select($(id).querySelector('.menu-list button'));
  clearPresses();
}

/** Goes back to the main menu from one of its pages. */
function closePage(id) {
  $(id).hidden = true;
  $('menu').hidden = false;
  lendPreview($('menu'));
  clearPresses();
}

/**
 * Puts a song on, says which, and has the next one follow it.
 * @param {?Song} song None, for silence, if every song's switched off.
 */
function putOn(song) {
  if (!song) {
    playMusic(null);
    hideSong();
    showSoundtrack();
    return;
  }
  playSong(song.id, playNext, () => jukebox.peek()?.id);
  const banner = $('now-playing');
  // The Soundtrack page marks what's playing itself, and with the music off there's nothing to name.
  state.songDue = SOUNDS[settings.sound].music && $('soundtrack').hidden;
  banner.querySelector('b').textContent = song.title;
  banner.querySelector('small').textContent = song.artist;
  if ('mediaSession' in navigator && window.MediaMetadata) {
    navigator.mediaSession.metadata = new MediaMetadata({title: song.title, artist: song.artist, album: volumeOf(song).name});
    navigator.mediaSession.setActionHandler('nexttrack', playNext);
    navigator.mediaSession.setActionHandler('previoustrack', () => putOn(jukebox.previous()));
  }
  showSoundtrack();
}

/** Names a song that's just come on. In a match that waits for play, so it's never up with a countdown or a goal. */
function nameSong() {
  const banner = $('now-playing');
  const now = performance.now();
  if (onTheBall() && state.ball.match.state.phase !== 'play') {
    state.songUntil = 0;
  } else if (state.songDue) {
    state.songDue = false;
    state.songUntil = now + SONG_TIME;
  }
  banner.classList.toggle('show', now < state.songUntil);
}

/** Takes the song's name down, on screen and on a phone's lock screen, once the jukebox is done. */
function hideSong() {
  state.songDue = false;
  state.songUntil = 0;
  $('now-playing').classList.remove('show');
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = null;
  for (const action of ['nexttrack', 'previoustrack']) navigator.mediaSession.setActionHandler(action, null);
}

/** @return {!Object} The volume a song's on. */
function volumeOf(song) {
  return VOLUMES.find((v) => v.songs.includes(song));
}

/** Moves on to the next song. */
function playNext() {
  putOn(jukebox.next());
}

/** @return {boolean} Whether the jukebox has the music now: in a match, or on its own page. */
function jukeboxOn() {
  return state.mode === 'ball' || !$('soundtrack').hidden || (state.mode === 'paused' && state.resume === 'ball');
}

/** Fills the Soundtrack page: shuffling, then each volume's songs, with whether each is on. */
function buildSoundtrack() {
  const rows = VOLUMES.map((v) => `<h3 class="keys-head">${v.name}</h3>` + v.songs.map((s) =>
    `<button data-song="${s.id}">${s.title}<small></small></button>`).join('')).join('');
  $('songs').innerHTML = `<button id="next-song">Next Song<small></small></button><button id="set-shuffle">Shuffle<small></small></button>${rows}` +
      '<button id="soundtrack-back">Back</button>';
  $('next-song').addEventListener('click', playNext);
  $('set-shuffle').addEventListener('click', () => {
    jukebox.setShuffle(!jukebox.shuffle);
    saveSoundtrack();
  });
  for (const button of document.querySelectorAll('[data-song]')) {
    button.addEventListener('click', () => flipSong(button.dataset.song));
  }
  $('soundtrack-back').addEventListener('click', closeSoundtrack);
}

/** Switches a song on or off, moving on if it was playing, or starting up if nothing was. */
function flipSong(id) {
  const silent = !jukebox.now || !jukebox.isOn(jukebox.now.id);
  jukebox.toggle(id);
  if (silent || (jukebox.now.id === id && !jukebox.isOn(id))) playNext();
  saveSoundtrack();
}

/** Remembers what's switched off and whether it shuffles. */
function saveSoundtrack() {
  save(SOUNDTRACK_KEY, JSON.stringify({off: [...jukebox.off], shuffle: jukebox.shuffle}));
  showSoundtrack();
}

/** Shows what's on and what's playing on the Soundtrack page. */
function showSoundtrack() {
  $('set-shuffle').querySelector('small').textContent = jukebox.shuffle ? 'On' : 'Off';
  for (const button of document.querySelectorAll('[data-song]')) {
    const {song} = button.dataset;
    const on = jukebox.isOn(song);
    button.querySelector('small').textContent = !on ? 'Off' : jukeboxOn() && jukebox.now?.id === song ? 'Playing' : 'On';
    button.classList.toggle('off', !on);
  }
  $('pause-soundtrack').querySelector('small').textContent = jukebox.now && jukebox.isOn(jukebox.now.id) ? jukebox.now.title : '';
}

/** Opens the Soundtrack page over the menu it was picked from, the soundtrack playing in place of the menu's music. */
function openSoundtrack(from) {
  state.soundtrackFrom = from;
  $(from).hidden = true;
  $('soundtrack').hidden = false;
  duckMusic(false);
  if (!onTheBall()) {
    setMusicTempo(1);
    playNext();
  }
  showSoundtrack();
  clearPresses();
}

/** Closes the Soundtrack page, back to the music that was on. */
function closeSoundtrack() {
  $('soundtrack').hidden = true;
  $(state.soundtrackFrom).hidden = false;
  if (state.mode === 'paused') duckMusic(true);
  if (!onTheBall()) playMusic(state.mode === 'paused' ? raceMusic() : 'menu');
  if (!onTheBall()) hideSong();
  clearPresses();
}

/** @return {?string} The music for the race or free drive that's paused, or null during its countdown. */
function raceMusic() {
  if (state.resume === 'free') return 'free';
  return state.resume === 'countdown' ? null : state.track.id === 'sky' ? 'sky' : 'race';
}

/** Closes the Options page. */
function closeOptions() {
  $('options').hidden = true;
  $(state.optionsFrom).hidden = false;
  clearPresses();
}

/**
 * Compiles the shaders of everything in the scene, hidden things too, so
 * nothing that first shows mid-race, like boost flames as hype mode sets
 * off, stalls a frame while the GPU compiles it.
 */
function warmShaders() {
  const hidden = [];
  scene.traverse((o) => {
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
  });
  // Shaders differ by what they draw to: compile them for the post pass's target, where the scene is drawn.
  renderer.setRenderTarget(post.sceneTarget);
  renderer.compile(scene, camera);
  renderer.setRenderTarget(null);
  for (const o of hidden) o.visible = false;
}

/** Fits the whole race route into the minimap canvas, with a margin. */
function fitRouteMap() {
  state.mapFit = mapFit(state.route);
}

/**
 * Races on a course from now on: its route, course and items, with the CPU
 * drivers following it and the minimap fitted to it.
 * @param {!Object} track One of state.tracks.
 */
function selectTrack(track) {
  for (const other of state.tracks) {
    other.course.show(false);
    other.items.group.visible = false;
  }
  Object.assign(state, {track, route: track.route, course: track.course, items: track.items, autopilot: null});
  for (const r of state.racers) if (r.driver) r.driver.track = track.route;
  fitRouteMap();
}

/** @return {{scale: number, ox: number, oz: number}} How to fit a route into the minimap. */
function mapFit(t) {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.count; i++) {
    x0 = Math.min(x0, t.x[i]);
    x1 = Math.max(x1, t.x[i]);
    z0 = Math.min(z0, t.z[i]);
    z1 = Math.max(z1, t.z[i]);
  }
  const size = $('minimap').width;
  const scale = (size - 24) / Math.max(x1 - x0, z1 - z0);
  return {scale, ox: (size - (x1 - x0) * scale) / 2 - x0 * scale, oz: (size - (z1 - z0) * scale) / 2 - z0 * scale};
}

/** Builds the race-progress markers and the hype meter. */
function buildMeters() {
  $('progress').innerHTML = state.racers.map((r) =>
    `<i class="${r.isPlayer ? 'you' : ''}" style="--c:${r.kart.character.kart}"></i>`).join('');
  $('hype').querySelector('.cells').innerHTML = Array.from({length: HYPE_CELLS}, (_, n) => `<i style="--n:${n}"></i>`).join('');
}

/** Puts the player in front of Brookings for free driving. */
function placeAtSpawn() {
  const k = state.player.kart;
  k.reset(SPAWN.x, SPAWN.z, SPAWN.heading);
  // Long enough to lie along the slope it's parked on.
  k.settle(1, state.world);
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
  if (mode !== 'ball') putBallAway();
  for (const id of ['title', 'menu', 'results', 'pause', 'options', 'races', 'sides', 'soundtrack']) $(id).hidden = true;
  $('hud').hidden = false;
  document.body.classList.remove('sheet');
  document.body.classList.toggle('racing', !['free', 'ball'].includes(mode));
  document.body.classList.toggle('ballgame', mode === 'ball');
  // Nothing a race left on screen when it was quit comes along.
  $('lights').className = 'lights';
  $('wrong-way').hidden = true;
  document.body.classList.remove('hype-ready', 'hype-ignite', 'has-item');
  state.drop.stop();
  setDusk(0);
  clearPresses();
}

/**
 * @return {boolean} Whether a race on a course in the sky is under way:
 *     the campus's riders keep to the ground and stay out of it.
 */
function inSky() {
  return state.mode !== 'free' && Boolean(state.track?.course?.sky);
}

/** Starts free driving. */
function startFree() {
  enter('free');
  for (const r of state.racers) r.kart.mesh.visible = r.isPlayer;
  state.course.show(false);
  // Nothing towed, worn or won in a race comes along.
  state.items.clear();
  state.items.group.visible = false;
  Object.assign(state.player, {item: null, finishTime: null});
  state.raceTime = 0;
  state.trail = [];
  state.rescue.reset();
  placeAtSpawn();
  state.traffic.setVisible(true);
  state.traffic.scatter(state.player.kart.x, state.player.kart.z);
  playMusic('free');
  track('start/free');
}

/**
 * Lines everyone up behind the start and counts down.
 * @param {!Object=} course One of state.tracks; the last one raced by default.
 */
function startRace(course = state.track) {
  enter('countdown');
  selectTrack(course);
  // Out first, so karts on a course in the sky settle onto its deck.
  state.course.show(true);
  const t = state.route;
  document.body.classList.toggle('one-way', t.open);
  state.racers.forEach((r, i) => {
    const slot = GRID_SLOTS[i];
    const index = (t.line - 4 - Math.floor(slot / 2) * 4 + t.count) % t.count;
    const side = slot % 2 ? 2.1 : -2.1;
    const x = t.x[index] - t.tz[index] * side;
    const z = t.z[index] + t.tx[index] * side;
    r.kart.reset(x, z, Math.atan2(t.tz[index], t.tx[index]), t.floor[index]);
    r.kart.settle(STEP, state.world);
    r.kart.mesh.visible = true;
    Object.assign(r, {progress: {index, lap: t.open ? 0 : -1}, item: null, finishTime: null, offCourse: 0, astray: 0});
    if (r.driver) r.driver.stuckTime = 0;
  });
  state.items.group.visible = true;
  state.items.reset();
  state.traffic.setVisible(!inSky());
  state.traffic.scatter(state.player.kart.x, state.player.kart.z);
  state.raceTime = 0;
  state.countdown = COUNTDOWN + 0.6;
  // Silence for the countdown; the race theme starts on "Go".
  playMusic(null);
  state.lastLap = 0;
  state.lastCount = null;
  state.rescue.reset();
  Object.assign(state, {resultsIn: 0, bestTrick: null, topSpeed: 0, bailHint: 0, hypeHint: 0, trickCallout: null});
  Object.assign(state, {gasAt: null, lapStart: 0, laps: [], roulette: 0, wrongWay: 0, lastPlace: 0,
    cameraYaw: state.player.kart.heading, robbed: new Map()});
  for (const r of state.racers) if (r.driver) r.driver.grudge = null;
  post.resetHistory();
  $('lights').className = 'lights on';
  for (const light of $('lights').children) light.className = '';
  for (const r of state.racers) r.kart.sync(0);
  placeCamera(1);
  track(`start/${state.track.id}`);
}

/**
 * Kicks off a game of Mudd Ball against CPU players.
 * @param {number=} side Players a side; as many as last time by default.
 */
function startBall(side = state.side) {
  enter('ball');
  state.side = side;
  for (const r of state.racers) r.kart.mesh.visible = false;
  placeAtSpawn();
  state.course.show(false);
  state.items.clear();
  state.items.group.visible = false;
  state.traffic.setVisible(false);
  state.shake = 0;
  state.ball.start({size: side, difficulty: settings.difficulty});
  setMusicTempo(1);
  playNext();
  endBurst();
  preloadMusic(['won', 'lost', 'goal']);
  track(`start/ball-${side}`);
}

/** Clears the pitch off Mudd Field, if it's out. */
function putBallAway() {
  if (!state.ball?.match) return;
  state.ball.end();
  hideSong();
  state.player.kart.mesh.visible = true;
  document.body.classList.remove('ballgame', 'replaying');
}

/** @return {boolean} Whether Mudd Ball is what's being played, paused or not. */
function onTheBall() {
  return Boolean(state.ball?.match) && (['ball', 'balldone'].includes(state.mode) ||
      (state.mode === 'paused' && state.resume === 'ball'));
}

/** Plays a frame of Mudd Ball. */
function ballFrame(dt) {
  const {ball} = state;
  if (state.mode === 'paused') return;
  const skip = ['confirm', 'jump', 'item', 'boost'].filter(consume).length > 0;
  if (['hype', 'camera'].filter(consume).length) ball.swapCamera();
  state.shake = Math.max(0, state.shake - dt * 2.2);
  ball.frame(dt, readPlay(), settings.assist, skip && state.mode === 'ball');
  particles.update(dt);
  drawHint(dt);
  state.messageTimer -= dt;
  if (state.messageTimer <= 0) $('message').classList.remove('show');
  if (ball.finished && state.mode === 'ball') showBallResults();
}

/** Shows how a game of Mudd Ball came out. */
function showBallResults() {
  state.mode = 'balldone';
  const {score} = state.ball.match.state;
  const won = score[0] > score[1];
  hideSong();
  playMusic(won ? 'won' : 'lost');
  const rows = state.ball.table().map((r) => `<li class="${r.you ? 'you' : ''} ${r.team ? 'blue' : 'red'}"><span>${r.points}</span>` +
      `<span><i>${r.name.slice(0, -r.short.length)}</i>${r.short}</span><span class="doings">${r.goals}</span><span class="doings">${r.assists}</span>` +
      `<span class="doings">${r.saves}</span><span class="doings">${r.shots}</span></li>`);
  fill($('results-list'), `<li class="columns"><span>Pts</span><span></span><span class="doings">Goals</span>` +
      `<span class="doings">Assists</span><span class="doings">Saves</span><span class="doings">Shots</span></li>${rows.join('')}`);
  const [red, blue] = $('final-score').children;
  [red.textContent, blue.textContent] = score;
  $('final-score').setAttribute('aria-label', `Final score: red ${score[0]}, blue ${score[1]}`);
  fill($('results-cards'), '');
  showResultsMenu(true);
  $('results').hidden = false;
  track(`ball-finish/${won ? 'won' : 'lost'}`);
  clearPresses();
}

/** Words the results' menu for a race or for Mudd Ball, which has no time to share. */
function showResultsMenu(ball) {
  $('again').textContent = ball ? 'Play Again' : 'Race Again';
  $('share').hidden = ball;
  $('results').classList.toggle('ball-results', ball);
}

/** Opens or closes the pause menu. */
function togglePause() {
  if (state.mode === 'paused') {
    state.mode = state.resume;
    $('pause').hidden = true;
    duckMusic(false);
  } else if (['free', 'race', 'countdown', 'ball'].includes(state.mode)) {
    state.resume = state.mode;
    state.mode = 'paused';
    $('pause-soundtrack').hidden = state.resume !== 'ball';
    $('pause').hidden = false;
    lendPreview($('pause'));
    select($('resume'));
    duckMusic(true);
  }
  clearPresses();
}

/** Goes to the main menu, from the title screen or after a race. */
function toMenu() {
  duckMusic(false);
  playMusic('menu');
  putBallAway();
  state.mode = 'menu';
  setDusk(0);
  for (const id of ['hud', 'results', 'pause', 'options', 'races', 'sides']) $(id).hidden = true;
  // The title stays up behind the menu, its logo gliding into the corner.
  dockLogo(true);
  $('menu').hidden = false;
  lendPreview($('menu'));
  document.body.classList.remove('racing', 'sheet');
  showBest();
  clearPresses();
}

/** Leaves the title screen: by way of the Beartle Bus the first time, straight to the menu after that. */
function leaveTitle() {
  if (!state.drop.waiting) {
    toMenu();
    return;
  }
  state.mode = 'drop';
  dockLogo(true);
  state.drop.begin(camera);
  $('press').innerHTML = `<kbd>${onTouch() ? 'Tap' : 'Enter'}</kbd>`;
  $('title').classList.add('riding');
  clearPresses();
}

/** A press during the ride thanks the driver, who honks back; one during the drop skips the rest. */
function pressInDrop() {
  if (state.drop.thankable) {
    state.drop.thank();
    $('title').classList.remove('riding');
    ticker('Thanked the driver');
    play('horn');
  } else if (!state.drop.riding) {
    skipDrop();
  }
}

/** Cuts the drop short: the bear in its kart, and the menu. */
function skipDrop() {
  $('title').classList.remove('riding');
  state.drop.skip(camera);
  hushWind();
  toMenu();
}

/** Sounds out the drop, and brings the menu in once the bear has landed. */
function dropEvent(event) {
  if (event === 'leap') {
    $('title').classList.remove('riding');
    play('wind');
  } else if (event === 'chute') play('chute');
  else if (event === 'land') {
    play('land');
    play('bump');
  } else if (event === 'done') {
    toMenu();
  }
}

/** Goes back to the title screen. */
function toTitle() {
  state.mode = 'title';
  playMusic('title');
  $('menu').hidden = true;
  dockLogo(false);
  $('press').textContent = onTouch() ? 'Tap to start' : 'Press Enter';
  clearPresses();
}

/**
 * Shows the title screen, its logo docked in the corner for the menus or
 * centered for the title, gliding from wherever it was.
 * @param {boolean} docked
 */
function dockLogo(docked) {
  const title = $('title');
  const logo = title.querySelector('.logo');
  const first = logo.getBoundingClientRect();
  title.hidden = false;
  title.classList.toggle('docked', docked);
  const last = logo.getBoundingClientRect();
  // Coming back from a race the title was hidden, so there's nothing to glide from.
  if (!first.width || !last.width) return;
  logo.animate([
    {transformOrigin: 'top left', transform: `translate(${first.left - last.left}px, ${first.top - last.top}px) ` +
      `scale(${first.width / last.width})`},
    {transformOrigin: 'top left', transform: 'none'},
  ], {duration: 600, easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-out')});
}

/** Shows the best time on each course, on the menu and on its button. */
function showBest() {
  for (const track of state.tracks || []) {
    const best = Number(recall(track.best));
    for (const el of document.querySelectorAll(`[data-best=${track.id}]`)) el.textContent = best ? formatTime(best) : 'No time yet';
  }
}

/** Seconds between the places remembered in free drive, how many are kept, and the least speed worth remembering, in m/s. */
const TRAIL = {every: 1, keep: 4, speed: 6};

/**
 * Puts the player back on course if they're stuck, lost or turned around;
 * in free drive, only if they're stuck.
 * @param {!Object} controls The player's controls.
 * @param {{x: number, z: number}} from Where they were a step ago.
 * @param {boolean} racing
 */
function watchPlayer(controls, from, racing) {
  const {kart, progress, offCourse} = state.player;
  const {x, z, heading} = kart;
  if (!racing && kart.grounded && kart.speed > TRAIL.speed && state.time - (state.trail.at(-1)?.time ?? -Infinity) > TRAIL.every) {
    state.trail.push({x, y: kart.y, z, heading, time: state.time});
    if (state.trail.length > TRAIL.keep) state.trail.shift();
  }
  const t = state.route;
  const i = progress.index;
  const stranded = state.rescue.update(STEP, {
    x, z,
    speed: Math.hypot(x - from.x, z - from.z) / STEP,
    trying: controls.throttle !== 0 && kart.spinTime <= 0 && kart.stallTime <= 0,
    offCourse: racing ? offCourse : 0,
    along: racing ? Math.cos(heading) * t.tx[i] + Math.sin(heading) * t.tz[i] : 1,
  });
  if (stranded) rescuePlayer();
}

/** How fast a racer put back on course is already going, in m/s. */
const RESPAWN_SPEED = 12;

/**
 * Puts a racer back on the route where its progress is, facing along it.
 * @param {!Racer} r
 */
function respawn(r) {
  const t = state.route;
  // Clear of the very end of a one-way course's deck.
  const i = Math.max(t.open ? 4 : 0, state.course.skyway.runUp(r.progress.index));
  r.progress.index = i;
  const {hype} = r.kart;
  r.kart.reset(t.x[i], t.z[i], Math.atan2(t.tz[i], t.tx[i]), t.floor[i]);
  r.kart.hype = hype;
  // Already rolling, so losing a moment doesn't also cost getting up to speed.
  r.kart.vx = t.tx[i] * RESPAWN_SPEED;
  r.kart.vz = t.tz[i] * RESPAWN_SPEED;
  r.kart.settle(STEP, state.world);
}

/** How far beyond the edge of the road a racer still gets along it, in meters: just past the barriers, or in the wider garage and pool. */
const ROAM = {beside: 4, indoors: 8};
/** Seconds a racer can stay farther off than that before they're put back. */
const ASTRAY = 1;
/** What coming off the course costs: how far back a racer goes, in samples, and how long they sit there, in seconds. */
const SET_BACK = {samples: 14, hold: 1.2};

/** @return {number} How far from the middle of the road at route sample i still counts as on the course, in meters. */
function roomAt(i) {
  return state.route.half[i] + (state.course.indoors(i) ? ROAM.indoors : ROAM.beside);
}

/**
 * Puts a racer that came off the course back on it, short of where it left
 * and from a standstill, so leaving is never the quicker way.
 * @param {!Racer} r
 */
function setBack(r) {
  const {skyway} = state.course;
  const i = r.progress.index;
  r.progress.index = skyway.overhead(i) ? skyway.backFrom(i, SET_BACK.samples) : Math.max(0, i - SET_BACK.samples);
  respawn(r);
  Object.assign(r, {astray: 0});
  Object.assign(r.kart, {vx: 0, vz: 0});
  r.kart.stall(SET_BACK.hold);
  if (!r.isPlayer) return;
  state.rescue.reset();
  play('bail');
  showBack();
}

/** Brings the camera round behind a player just put back, and says so. */
function showBack() {
  state.cameraYaw = state.player.kart.heading;
  placeCamera(1);
  post.resetHistory();
  ticker('Back on course');
}

/** Puts the player back on course, or in free drive, back where they were a little earlier. */
function rescuePlayer() {
  state.rescue.reset();
  const k = state.player.kart;
  if (state.mode === 'free') {
    // Back to where it was a few seconds ago, before the trouble.
    const {x, y, z, heading} = state.trail[0] || SPAWN;
    state.trail = [];
    k.reset(x, z, heading, y);
    k.settle(STEP, state.world);
  } else if (!k.grounded || state.player.offCourse > roomAt(state.player.progress.index)) {
    // Asked for on the way down, it costs what the fall would have.
    setBack(state.player);
    return;
  } else {
    respawn(state.player);
  }
  showBack();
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
  const from = {x: state.player.kart.x, z: state.player.kart.z};

  for (const r of active) {
    let input = controls;
    if (r.driver || (racing && r.finishTime != null)) {
      // The player's kart drives itself after the finish.
      const driver = r.driver || (state.autopilot ||= new Driver(r, state.route, 0.9, 0));
      const thought = driver.think(STEP, state.player, state.racers, r.offCourse);
      input = thought.controls;
      if (thought.respawn) respawn(r);
      if (thought.useItem && r.finishTime == null) useItem(r);
    } else if (settings.assist && r.kart.launched) {
      input = helpLand(r.kart, controls);
    } else if (settings.assist && racing && r.kart.grounded && !r.kart.drifting) {
      const nudge = edgeNudge(state.route, r.progress.index, r.kart, controls.steer);
      input = {...controls, steer: Math.max(-1, Math.min(1, controls.steer + nudge))};
    }
    r.kart.update(STEP, input, world);
    const events = r.kart.events.splice(0);
    if (r.isPlayer) playerEvents(events);
  }
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      if (active[i].kart.collideWith(active[j].kart) && racing) {
        ram(active[i], active[j]);
        shove(active[i], active[j]);
      }
    }
  }
  if (racing) {
    for (const r of state.racers) {
      const lap = r.progress.lap;
      // On its wheels off the road, a racer gets no further along the course; in the air it may just be on a jump.
      r.offCourse = advanceProgress(state.route, r.progress, r.kart.x, r.kart.z, r.kart.grounded ? roomAt(r.progress.index) : undefined);
      if (r.isPlayer && r.progress.lap > lap && lap >= 0 && r.progress.lap <= state.track.laps) completeLap();
      if (r.finishTime == null && finished(r.progress, state.route, state.track.laps)) finish(r);
    }
    state.course.update(STEP, active);
    for (const r of active) {
      const k = r.kart;
      const i = r.progress.index;
      const fell = k.grounded && state.course.skyway.overhead(i) && k.y < state.world.groundAt(k.x, k.z) + 0.5;
      r.astray = k.grounded && r.finishTime == null && r.offCourse > roomAt(i) ? r.astray + STEP : 0;
      if (fell || r.astray > ASTRAY) setBack(r);
    }
    state.items.update(STEP, order, itemEvent);
  }
  const me = state.player;
  if (!racing || me.finishTime == null) watchPlayer(controls, from, racing);
  const karts = active.map((r) => r.kart);
  if (!inSky()) state.traffic.update(STEP, state.player.kart, karts, (kart, speed, scooter, flung) => {
    if (flung) {
      if (kart === state.player.kart) {
        play('smash');
        state.shake = Math.max(state.shake, 0.3);
      }
      return;
    }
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

/** Seconds before touchdown that the assist lets go of the controls: enough for the rider to get back in the seat. */
const LET_GO_BEFORE = 0.45;

/** @return {number} The height a kart coming down over (x, z) from y lands at: the ground, a deck, or the water. */
function landingAt(x, z, y) {
  return Math.max(state.world.heightAt(x, z, y), state.world.waterAt(x, z) ?? -Infinity);
}

/**
 * Lets go of a trick for the player in time to land it. Once let go, it
 * stays so until they press again, so the kart comes down square.
 * @param {!Kart} kart
 * @param {!Object} controls
 * @return {!Object} The controls to use.
 */
function helpLand(kart, controls) {
  if (kart.vy > 0 || !landsWithin(kart, AIR_GRAVITY, LET_GO_BEFORE, (x, z) => landingAt(x, z, kart.y))) return controls;
  return {...controls, steer: 0, drift: false, throttle: Math.max(0, controls.throttle), dirs: []};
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
    ticker(`You stole ${victim.kart.character.short}'s hype`);
    if (victim.driver) victim.driver.grudge = {target: hitter, time: GRUDGE};
  }
}

/**
 * A kart in hype mode rams a rival out of its way: popped into the air and
 * spun out.
 * @param {!Racer} a
 * @param {!Racer} b
 */
function ram(a, b) {
  const [hitter, victim] = a.kart.hyped && !b.kart.hyped ? [a, b] : b.kart.hyped && !a.kart.hyped ? [b, a] : [];
  if (!hitter || victim.kart.spinTime > 0) return;
  victim.kart.spinOut();
  victim.kart.vy = 7;
  victim.kart.grounded = false;
  if (hitter.isPlayer) {
    play('smash');
    ticker(`Rammed ${victim.kart.character.short}`);
  }
}


/** Reacts to what the player's kart did this step: sounds, callouts and camera shake. */
function playerEvents(events) {
  const k = state.player.kart;
  for (const e of events) {
    if (e === 'bonk') {
      play('bump');
      buzz(25);
      state.shake = Math.max(state.shake, 0.35);
    } else if (e === 'land') {
      play('land');
      state.shake = Math.max(state.shake, 0.12);
    } else if (e === 'hop' || e === 'tier') {
      play(e);
    } else if (e === 'boost') {
      play(e);
      sparkle(state.player.kart);
    } else if (e === 'trickdone') {
      // A chime for each trick as it registers, a step up the scale each
      // time; tricks landing together share one.
      if (state.time - state.chimedAt >= CHIME_GAP) {
        play('ding', 2 ** (CHIME_STEPS[Math.min(state.chimes, CHIME_STEPS.length - 1)] / 12));
        state.chimes++;
        state.chimedAt = state.time;
      }
    } else if (e === 'trickstart') {
      play('trick');
      const grab = k.air.grab && GRABS[k.air.grab.key];
      if (grab?.signature) {
        // The Ascendant tricks hold the moment longer, and hit harder.
        state.slowmo = grab.ascendant ? SLOWMO_ASCENDANT : SLOWMO;
        state.shake = Math.max(state.shake, grab.ascendant ? 0.6 : 0.3);
      }
    } else if (e === 'trick') {
      learn('air');
      if (k.landedPoints > (state.bestTrick?.points || 0)) {
        state.bestTrick = {names: joinTricks(countUp(k.landed)), points: k.landedPoints};
      }
      play('landed');
      state.trickCallout = {names: joinTricks(k.landed), points: formatPoints(k.landedPoints), kind: 'landed',
        time: TRICK_CALLOUT};
      if (k.landedGrade) {
        // The grade slams on; the top ones shake the screen and burst.
        flash(`${GRADES[k.landedGrade - 1][1]}!`, GRADE_STAMP, k.landedGrade);
        if (k.landedGrade >= 3) {
          state.shake = Math.max(state.shake, 0.25 * k.landedGrade);
          sparkle(k);
          play('hype');
        }
      }
    } else if (e === 'bail') {
      if (!learned('air')) state.bailHint = BAIL_HINT;
      buzz(60);
      play('bail');
      state.shake = Math.max(state.shake, 0.5);
      state.trickCallout = {names: joinTricks(k.landed), points: 'Bailed', kind: 'bailed', time: TRICK_CALLOUT};
    } else if (e === 'grind') {
      play('grind');
    } else if (e === 'smash') {
      play('smash');
      state.shake = Math.max(state.shake, 0.6);
    } else if (e === 'glass') {
      play('glass');
      buzz(60);
      state.slowmo = Math.max(state.slowmo, SHATTER_SLOWMO);
      state.shake = Math.max(state.shake, 0.9);
    } else if (e === 'splash') {
      play('splash');
      splash(k);
      if (k.submerged) state.shake = Math.max(state.shake, 0.6);
    } else if (e === 'cart') {
      play('bail');
      ticker('Hit the golf cart', true);
    } else if (e === 'spring') {
      play('hop');
    } else if (e === 'hoop') {
      play('landed', 1, HOOP_LOUDNESS);
    } else if (e === 'charged') {
      play('landed');
    } else if (e === 'hype') {
      if (!learned('hype')) state.hypeHint = HYPE_HINT;
      learn('hype');
      learn('charged');
      play('hype');
      state.shake = Math.max(state.shake, 0.7);
      // Stamped like a top grade: the same lettering and rainbow.
      flash('Hype!', GRADE_STAMP, 'hype');
      sparkle(k);
    } else if (e.startsWith('turbo')) {
      learn('drift');
    } else if (e === 'spin') {
      state.shake = Math.max(state.shake, 0.4);
    }
  }
  // Down again, the next jump's chimes start back at the bottom.
  if (!k.launched) state.chimes = 0;
}

/** Buzzes the phone for a knock, where it can. */
function buzz(ms) {
  if (onTouch()) navigator.vibrate?.(ms);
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
 * Shows a smaller event line at the bottom of the screen.
 * @param {string} text
 * @param {boolean=} bad Whether it cost the player, which shows it in red.
 */
function ticker(text, bad = false) {
  const el = $('ticker');
  el.classList.toggle('bad', bad);
  // More news while there's some up takes its place, rather than flying in again.
  el.replaceChildren(Object.assign(document.createElement('span'), {textContent: text}));
  el.classList.add('show');
  clearTimeout(state.newsTimer);
  state.newsTimer = setTimeout(() => el.classList.remove('show'), NEWS_TIME);
}

/**
 * Sets an element's text and replays its show animation. The text goes in
 * a span of its own, which is what takes a gradient fill.
 */
function restart(el, text) {
  const span = Object.assign(document.createElement('span'), {textContent: text});
  span.dataset.text = text;
  el.replaceChildren(span);
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

/** Throws up a ring of spray where a kart goes into the water or comes out of it. */
function splash(k) {
  const y = state.world.waterAt(k.x, k.z) ?? k.y;
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2;
    const v = 3 + Math.random() * 5;
    particles.puff({x: k.x + Math.cos(a), y, z: k.z + Math.sin(a), vx: Math.cos(a) * v + k.vx * 0.3, vy: 5 + Math.random() * 7,
      vz: Math.sin(a) * v + k.vz * 0.3, gravity: 18, drag: 0.6, life: 0.8 + Math.random() * 0.4, size: 0.4 + Math.random() * 0.4,
      grow: 0.8, fade: 0.85, color: '#dff6ff'});
  }
}

/**
 * Turns day to sunset.
 * @param {number} u 0 for day to 1 for the sun going down.
 */
function setDusk(u) {
  if (u === state.dusk) return;
  state.dusk = u;
  sky.setSunset(u);
  const mix = (light, day, evening) => light.lerpColors(new THREE.Color(day), new THREE.Color(evening), u);
  mix(sun.color, '#fff0d6', EVENING.sun);
  mix(ambient.color, '#dceeff', EVENING.sky);
  mix(ambient.groundColor, '#6b7f4a', EVENING.ground);
  mix(state.haze, HAZE, EVENING.haze);
  sun.position.copy(SUN_DIRECTION).normalize().lerp(SUNSET_DIRECTION, u * 0.8);
  scene.fog.color.copy(state.haze);
}

/** Sets the light for where the player is: evening falling along the Sky Circuit, and the blue of the pool. */
function setLight() {
  const {progress, kart} = state.player;
  if (state.mode === 'race' && state.route.open) {
    setDusk(THREE.MathUtils.smoothstep(progress.index, DUSK.from, DUSK.to));
  }
  const water = state.world.waterAt(camera.position.x, camera.position.z);
  const under = water != null && camera.position.y < water;
  if (under !== state.underwater) {
    state.underwater = under;
    Object.assign(scene.fog, under ? {near: FOG.under.near, far: FOG.under.far} : {near: FOG.near, far: FOG.far});
    scene.fog.color.copy(under ? new THREE.Color(FOG.under.color) : state.haze);
  }
  setMuffled(kart.submerged && ['race', 'free', 'results'].includes(state.mode));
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
 * Moves the highlight in whichever menu is open with the arrow keys, picks
 * the highlighted entry with Enter, and goes back with Shift. Left and right
 * turn the pages of the tricks.
 */
function navigateMenu() {
  const open = ['soundtrack', 'options', 'races', 'sides', 'menu', 'results', 'pause'].map($).find((el) => !el.hidden);
  if (!open) return;
  // Shift, the item key, is the back button on every menu, as Esc is.
  const back = consume('item');
  const turn = (consume('right') ? 1 : 0) - (consume('left') ? 1 : 0);
  if (turn && open.contains($('preview')) && !document.querySelector('.pane[data-pane=tricks]').hidden) turnTricks(turn);
  if (document.body.classList.contains('sheet')) {
    if (back) document.body.classList.remove('sheet');
    return;
  }
  const buttons = [...open.querySelectorAll('.menu-list button:not([hidden])')];
  let i = buttons.findIndex((b) => b.classList.contains('selected'));
  if (i < 0) select(buttons[(i = 0)]);
  // The results' choices sit side by side, so left and right go through them too.
  const move = (consume('down') ? 1 : 0) - (consume('up') ? 1 : 0) || (open.id === 'results' ? turn : 0);
  if (move) {
    const to = buttons[(i + move + buttons.length) % buttons.length];
    select(to);
    to.scrollIntoView({block: 'nearest'});
    play('tick');
  }
  if (consume('confirm')) {
    const chosen = buttons.find((b) => b.classList.contains('selected'));
    if (chosen && document.body.classList.contains('ready')) chosen.click();
  }
  if (back) {
    if (open.id === 'soundtrack') closeSoundtrack();
    else if (open.id === 'options') closeOptions();
    else if (['races', 'sides'].includes(open.id)) closePage(open.id);
    else if (open.id === 'menu') toTitle();
    else if (open.id === 'pause') togglePause();
    else toMenu();
  }
}

/** Screens with no room for a page beside the menu; the same test as in style.css. */
const SMALL_SCREEN = window.matchMedia('(max-width: 760px), (max-height: 480px)');

/** Highlights one menu entry, clears its siblings, and shows its preview. */
function select(button) {
  for (const b of button.parentElement.children) b.classList.toggle('selected', b === button);
  if ($('preview').parentElement.contains(button)) showPane(button.dataset.pane);
}

/** Shows one page in the preview, or none. */
function showPane(pane) {
  for (const p of document.querySelectorAll('.preview .pane')) p.hidden = p.dataset.pane !== pane;
}

/** Puts the preview, which the main and pause menus share, beside one of them. */
function lendPreview(menu) {
  menu.append($('preview'));
  showPane(menu.querySelector('.menu-list .selected')?.dataset.pane);
}

/** Shows one page of the tricks, by its tab. */
function showTricks(tab) {
  for (const t of document.querySelectorAll('#trick-tabs [data-tab]')) t.setAttribute('aria-pressed', String(t === tab));
  for (const p of document.querySelectorAll('.pane .trick-page')) p.hidden = p.dataset.page !== tab.dataset.tab;
}

/** Turns to the next page of the tricks, or with -1 the one before, round past the ends. */
function turnTricks(by) {
  const tabs = [...document.querySelectorAll('#trick-tabs [data-tab]')];
  const i = tabs.findIndex((t) => t.getAttribute('aria-pressed') === 'true');
  showTricks(tabs[(i + by + tabs.length) % tabs.length]);
  play('tick');
}

/** How long news stays up, and the name of a song that's come on, in milliseconds. */
const NEWS_TIME = 1900;
const SONG_TIME = 4500;

/** Seconds from the player's finish to the results, to take the moment in. */
const RESULTS_AFTER = 2.6;

/** Records a racer crossing the finish line for the last time. */
function finish(r) {
  r.finishTime = state.raceTime;
  r.kart.cheering = true;
  if (!r.isPlayer) return;
  play('finish');
  const place = standings(state.racers, state.route).indexOf(r) + 1;
  // A podium finish gets the winning tune; either way the results theme follows.
  playMusic(place <= 3 ? 'won' : 'lost');
  flash(place === 1 ? 'You win!' : 'Finish', 3, 0, place === 1 ? 'gold' : '');
  ticker(`${ordinal(place)} place in ${formatTime(r.finishTime)}`);
  const best = Number(recall(state.track.best));
  state.record = !best || r.finishTime < best;
  if (state.record) save(state.track.best, r.finishTime);
  track(`race-finish/${place}`);
  state.resultsIn = RESULTS_AFTER;
}

/**
 * Reacts to an item's doings, for the player: a pickup spins the roulette,
 * a hit spins the kart out, and a towed couch taking a hit is a save.
 * @param {string} event 'pickup', 'hit' or 'blocked'.
 * @param {!Object} r The racer it happened to.
 */
function itemEvent(event, r) {
  if (!r.isPlayer) return;
  if (event === 'pickup') {
    state.roulette = ROULETTE;
  } else if (event === 'blocked') {
    play('bump');
    ticker('The couch took the hit');
  } else {
    play('hit');
    state.shake = Math.max(state.shake, 0.5);
  }
}

/** Uses a racer's item. */
function useItem(r) {
  const item = state.items.use(r, standings(state.racers, state.route), itemEvent);
  if (!item) return;
  // Boosts sound through the kart's own boost event.
  if (['tenders', 'bunny', 'paint'].includes(item)) {
    r.kart.gesture('release', 0.35);
    if (r.isPlayer) play('throw');
  } else if (item === 'roar') {
    r.kart.gesture('pump', 0.8);
    if (r.isPlayer) {
      play('shockwave');
      state.shake = Math.max(state.shake, 0.6);
    }
  } else if (item === 'shuttle') {
    r.kart.gesture('pump', 3);
    if (r.isPlayer) play('horn');
  } else if (item === 'couch' && r.isPlayer) {
    play('pickup');
  }
  if (!r.isPlayer) return;
  learn('item');
}

/** Shows the results card, and keeps it current as CPU racers finish. */
function showResults() {
  state.mode = 'results';
  state.resume = 'race';
  showResultsMenu(false);
  // Afresh, so a new best makes its entrance each time.
  fill($('results-cards'), '');
  $('results').hidden = false;
  clearPresses();
  renderResults();
  if (state.record) play('landed');
}

/** @type {!WeakMap<!Element, string>} */
const filled = new WeakMap();

/** Puts HTML in an element if it isn't what's there: the results are drawn every frame, and mostly nothing's changed. */
function fill(el, html) {
  if (filled.get(el) === html) return;
  filled.set(el, html);
  el.innerHTML = html;
}

/** Draws a race's results as they stand. */
function renderResults() {
  const rows = standings(state.racers, state.route).map((r, i) => {
    const time = r.finishTime != null ? `<span class="time">${formatTime(r.finishTime)}</span>` : '<span>Racing</span>';
    return `<li class="${r.isPlayer ? 'you' : ''}"><span>${ordinal(i + 1)}</span><span>${r.isPlayer ? 'You' : r.name}</span>${time}</li>`;
  });
  fill($('results-list'), rows.join(''));
  const best = Number(recall(state.track.best));
  const trick = state.bestTrick;
  const stats = [
    [state.record ? 'New best time' : best ? `Best ${formatTime(best)}` : 'Time', formatTime(state.player.finishTime)],
    ['Top speed', `${Math.round(state.topSpeed)} km/h`],
  ];
  if (trick) stats.push(['Best trick', `${formatPoints(trick.points)} pts`]);
  const cells = stats.map(([what, much]) => `<div><dt>${what}</dt><dd>${much}</dd></div>`).join('');
  fill($('results-cards'),
      `<div class="card stats${state.record ? ' record' : ''}" data-edge="gold"><dl>${cells}</dl>${trick ? `<p>${trick.names}</p>` : ''}</div>`);
}

/** Shares the race just finished, or where sharing isn't built in, copies it. */
async function shareResult() {
  const place = standings(state.racers, state.route).indexOf(state.player) + 1;
  const text = `I came ${ordinal(place)} on the ${state.track.name} in WashU Kart, in ${formatTime(state.player.finishTime)}. Beat that:`;
  const url = 'https://tylerdinh.github.io/washukart/';
  try {
    if (navigator.share && onTouch()) await navigator.share({text, url});
    else {
      await navigator.clipboard.writeText(`${text} ${url}`);
      $('share').textContent = 'Copied!';
      setTimeout(() => ($('share').textContent = 'Share'), 1500);
    }
  } catch {
    // Backed out of, or not allowed: nothing was shared.
  }
}

/** @return {boolean} Whether a landing's grade is still stamped on screen. */
function stamped() {
  return state.messageTimer > 0 && !['0', 'hype'].includes($('message').dataset.grade);
}

/**
 * Shows a big message in the middle of the screen.
 * @param {string} text
 * @param {number=} seconds
 * @param {(number|string)=} grade A trick grade, 1 to 6, which styles the message: the higher, the
 *     louder; or 'hype', stamped like a top grade.
 * @param {string=} tone Its color: gold, green, blue or red; otherwise white.
 */
function flash(text, seconds = 1.4, grade = 0, tone = '') {
  $('message').dataset.tone = tone;
  $('message').dataset.grade = String(grade);
  $('message').style.setProperty('--for', `${seconds}s`);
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
  // For a hype-mode trick the camera swings round to the side to show it.
  const showing = k.launched && k.air.grab && GRABS[k.air.grab.key].signature;
  state.cameraSwing += ((showing ? CAMERA_SWING : 0) - state.cameraSwing) * Math.min(1, dt * 3);
  const yaw = state.cameraYaw + state.cameraSwing;
  // In the air, close in above the kart and keep up with it, so a trick
  // fills the view.
  state.airCam += ((k.launched ? 1 : 0) - state.airCam) * Math.min(1, dt * 4);
  const air = state.airCam;
  blend = 1 - (1 - blend) ** (1 + air * 2);
  let back = (8.2 + Math.min(k.speed, 42) * 0.035 + (k.boosting ? 0.6 : 0)) * (1 - air * 0.3);
  // Pull in short of any wall behind the kart, so the camera never ends up
  // inside a building.
  for (let d = 1; d <= back; d += 0.5) {
    if (state.world.blocked(k.x - Math.cos(yaw) * d, k.z - Math.sin(yaw) * d, 0.6, k.y)) {
      back = Math.max(2, d - 0.6);
      break;
    }
  }
  const cx = k.x - Math.cos(yaw) * back;
  const cz = k.z - Math.sin(yaw) * back;
  // Never dip below the ground behind the kart on a slope.
  const floor = state.world.heightAt(cx, cz, k.y) + 1.2;
  const ceiling = state.world.ceilingAt(cx, cz, k.y) - 0.5;
  camera.position.x += (cx - camera.position.x) * blend;
  camera.position.z += (cz - camera.position.z) * blend;
  // Underwater it stays low, under the surface with the kart.
  const lift = k.submerged ? 2.6 : 3.9 + air * 1.4;
  const before = camera.position.y;
  camera.position.y += (Math.min(Math.max(k.y + lift, floor), ceiling) - camera.position.y) * blend;
  // The camera trails its mark, so what's over it now counts too: ducked under at once, or, if it's well above, dropped to.
  const room = state.world.ceilingAt(camera.position.x, camera.position.z, k.y) - 0.5;
  if (camera.position.y > room) camera.position.y = Math.max(room, Math.min(camera.position.y, before - DUCK * dt));
  state.shake = Math.max(0, state.shake - dt * 2.2);
  const jolt = state.shake * state.shake;
  // Look ahead along the camera's own heading, so a drifting kart stays
  // centered and shows its angle.
  camera.lookAt(k.x + Math.cos(yaw) * 7 + (Math.random() - 0.5) * jolt, k.y + 1.3 + (Math.random() - 0.5) * jolt,
      k.z + Math.sin(yaw) * 7 + (Math.random() - 0.5) * jolt);
  // In portrait, widen the view so the road ahead still fits side to side.
  const base = camera.aspect >= 1 ? 66 :
    Math.min(100, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(70) / 2) / camera.aspect) * 180 / Math.PI);
  const fov = base + ((k.boosting ? 8 : 0) + Math.min(k.speed, 36) * 0.12) * (1 - air * 0.6);
  camera.fov += (fov - camera.fov) * Math.min(1, blend * 2);
  camera.updateProjectionMatrix();
}

/** How fast the camera drops to get under a ceiling it's above, in m/s. */
const DUCK = 25;

/** How close a rival comes to the camera, in meters, before it's hidden rather than block the view. */
const IN_THE_WAY = 4.2;

/** Hides any rival right in front of the camera, where it would cover the player's own kart. */
function clearView() {
  for (const {kart, isPlayer} of state.racers) {
    if (!isPlayer) kart.mesh.visible = camera.position.distanceTo(kart.mesh.position) > IN_THE_WAY;
  }
}

/**
 * Ghost trails grow with speed, as on PS2-era racers, and fade in the air
 * so a kart turning through tricks stays crisp.
 * @param {!Object} k The player's Kart.
 * @return {number}
 */
function ghostTrail(k) {
  const fast = ['free', 'race', 'results'].includes(state.mode) ? Math.max(0, (k.speed - 12) / 24) : 0;
  return (Math.min(1, fast) * GHOST_SPEED + (k.boosting ? GHOST_BOOST : 0)) * (1 - state.airCam * 0.8);
}

/** Shows the speed and the race clock, the speed in yellow while boosting. */
function drawReadout() {
  const r = state.player;
  const k = r.kart;
  if (r.finishTime == null) state.topSpeed = Math.max(state.topSpeed, k.speed * 3.6);
  const kmh = String(Math.round(k.speed * 3.6));
  const value = $('speed-value');
  if (value.textContent !== kmh) value.textContent = kmh;
  value.parentElement.parentElement.classList.toggle('boost', k.boosting);
  if (state.mode !== 'free') $('time-total').textContent = formatTime(r.finishTime ?? state.raceTime);
}

/** Lights cells up the hype meter, and drains them while hype mode runs. */
function drawHype() {
  const k = state.player.kart;
  const el = $('hype');
  const fill = k.hyped ? Math.min(1, k.hypeTime / HYPE_TIME) : k.hype;
  const lit = Math.round(fill * HYPE_CELLS);
  [...el.querySelector('.cells').children].forEach((c, i) => c.classList.toggle('on', i < lit));
  el.classList.toggle('full', k.hyped);
  // Set off, the meter and the screen's edges flare for a moment; near the end of hype mode the meter blinks.
  if (k.hyped && !state.wasHyped) state.ignitedAt = state.time;
  state.wasHyped = k.hyped;
  const igniting = k.hyped && state.time - state.ignitedAt < IGNITE;
  el.classList.toggle('ignite', igniting);
  el.classList.toggle('ending', k.hyped && k.hypeTime < HYPE_ENDING);
  document.body.classList.toggle('hype-ignite', igniting);
  // Full and waiting to be set off: the meter, and the screen's edges, pulse in rainbow.
  document.body.classList.toggle('hype-ready', k.charged && state.mode !== 'results');
}

/** @return {string} Trick points as shown, rounded to tens with thousands separators. */
function formatPoints(points) {
  return (Math.round(points * POINTS / 10) * 10).toLocaleString('en-US');
}

/**
 * Joins trick names with plus signs, so a long string breaks only between
 * tricks, never inside a name.
 * @param {!Array<string>} names
 * @return {string}
 */
function joinTricks(names) {
  return names.map((name) => name.replaceAll(' ', '\u00a0')).join('\u00a0+ ');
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
    names = joinTricks(air.names());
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

/** @return {boolean} Whether the player has done what a hint teaches often enough. */
function learned(name) {
  return (state.hints[name] || 0) >= HINTS[name].learned;
}

/** Counts the player doing what a hint teaches. */
function learn(name) {
  if (learned(name)) return;
  state.hints[name] = (state.hints[name] || 0) + 1;
  save(HINTS_KEY, JSON.stringify(state.hints));
}

/** @return {?string} The hint the player needs most right now, a key of HINTS. */
function pickHint() {
  const {kart, item, offCourse} = state.player;
  const t = state.raceTime;
  if (state.mode === 'countdown') return !learned('drive') ? 'drive' : !learned('rocket') ? 'rocket' : null;
  if (state.mode !== 'free' && (state.mode !== 'race' || state.player.finishTime != null)) return null;
  if (state.bailHint > 0) return 'bail';
  if (kart.launched) return learned('air') ? null : 'air';
  if (state.mode === 'race' && offCourse > 24) return 'lost';
  if (state.hypeHint > 0) return 'hype';
  if (kart.charged && !learned('charged')) return 'charged';
  if (item && state.roulette <= 0 && !learned('item')) return 'item';
  if (t < DRIVE_HINT && !learned('drive')) return 'drive';
  return t < DRIFT_HINT && !learned('drift') ? 'drift' : null;
}

/** Shows the hint for the moment, until the player has done what it teaches often enough. */
function drawHint(dt) {
  const pick = onTheBall() ? () => state.ball.hintFor(learned) : pickHint;
  state.hypeHint = Math.max(0, state.hypeHint - dt);
  state.bailHint = Math.max(0, state.bailHint - dt);
  const name = pick();
  const html = name ? `<span>${HINTS[name][onTouch() ? 'touch' : 'keys']}</span>` : '';
  if (html !== state.hintShown) {
    state.hintShown = html;
    $('hint').innerHTML = html;
  }
}

/** The progress rail's height in pixels, read when the window resizes rather than every frame. */
let railHeight = 0;

/** Moves each racer's marker up the progress rail. */
function drawProgress() {
  const total = raceLength(state.route, state.track.laps);
  const markers = $('progress').children;
  // Hidden on the title screen, the rail measures nothing until a race first shows it.
  if (!railHeight) railHeight = $('progress').clientHeight;
  state.racers.forEach((r, i) => {
    const done = r.finishTime != null ? 1 :
      Math.min(1, Math.max(0, (r.progress.lap * state.route.count + r.progress.index - state.route.line) * state.route.step / total));
    // Moved by transform rather than bottom, so the rail never relayouts the page.
    markers[i].style.transform = `translateY(calc(50% - ${(done * railHeight).toFixed(1)}px))`;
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
  const shown = r.item ? `${r.item}${r.uses}` : '';
  if (box.dataset.shown === shown && !box.classList.contains('spinning')) return;
  box.dataset.shown = shown;
  document.body.classList.toggle('has-item', Boolean(r.item));
  name.textContent = !r.item ? '' : r.uses > 1 ? `${ITEMS[r.item].name} ×${r.uses}` : ITEMS[r.item].name;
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
    for (let i = 0; i < t.count; i += 2) g.lineTo(...at(t.x[i], t.z[i]));
    if (!t.open) g.closePath();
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
  drawHype();
  drawTricks(dt);
  state.placeTimer -= dt;
  if (state.placeTimer <= 0) {
    state.placeTimer = 0.3;
    const place = state.world.placeAt(k.x, k.z, k.y);
    const el = $('place');
    if (place && el.textContent !== place) el.textContent = place;
    el.classList.toggle('faded', !place);
  }
  if (state.mode !== 'free') {
    const {laps} = state.track;
    const lap = Math.min(laps, Math.max(1, r.progress.lap + 1));
    $('lap-value').textContent = `${lap}/${laps}`;
    if (state.mode === 'race' && lap > state.lastLap) {
      if (lap === laps && state.lastLap) {
        // A grade still stamped on screen keeps its moment; the news goes in the ticker instead.
        if (stamped()) ticker('Final lap');
        else flash('Final lap', 1.8);
        setMusicTempo(1.15);
      }
      state.lastLap = lap;
    }
    const order = standings(state.racers, state.route);
    const place = order.indexOf(r) + 1;
    if (place !== state.lastPlace) {
      if (state.lastPlace && state.mode === 'race' && r.finishTime == null) {
        const other = place < state.lastPlace ? order[place] : order[place - 2];
        if (other && state.time - state.passedAt > PASS_NEWS) {
          state.passedAt = state.time;
          ticker(place < state.lastPlace ? `Passed ${other.kart.character.short}` : `${other.kart.character.short} passed you`,
              place > state.lastPlace);
        }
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
    // Wrong way: heading against the route for a moment, while moving.
    const t = state.route;
    const i = r.progress.index;
    const along = Math.cos(k.heading) * t.tx[i] + Math.sin(k.heading) * t.tz[i];
    state.wrongWay = state.mode === 'race' && along < -0.3 && k.speed > 3 ? state.wrongWay + dt : 0;
    $('wrong-way').hidden = state.wrongWay < 0.7;
    if (state.mode === 'results') renderResults();
  }
  drawHint(dt);
  state.messageTimer -= dt;
  if (state.messageTimer <= 0) $('message').classList.remove('show');
  drawMinimap();
}

/**
 * Runs the countdown: three red lights, then green for "Go". Pressing the
 * gas just as the last light comes on gives a rocket start; holding it from
 * the first light stalls the engine, for a player who knows better.
 * @return {boolean} Whether the race has started.
 */
function countDown(dt) {
  state.countdown -= dt;
  const toGo = state.countdown - 0.6;
  const gas = onGas();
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
  flash('Go!', 0.9, 0, 'green');
  play('go');
  playMusic(state.track.id === 'sky' ? 'sky' : 'race');
  preloadMusic(['won', 'lost']);
  learn('drive');
  const k = state.player.kart;
  if (state.gasAt != null && state.gasAt <= ROCKET_WINDOW) {
    k.boost(1.2);
    learn('rocket');
    play('rocket');
  } else if (state.gasAt != null && state.gasAt > COUNTDOWN - 0.5 && learned('rocket')) {
    // Only once they've had a rocket start: a beginner holds the gas from the off, and shouldn't pay for it.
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

/**
 * The menus' own view: a slow, high flight round the front of Brookings,
 * above the trees on its lawn.
 * @param {number} t Seconds.
 */
function idleCamera(t) {
  const a = Math.sin(t * 0.035) * 0.55;
  const x = 320 + Math.cos(a) * 175;
  const z = -223 + Math.sin(a) * 175;
  camera.position.set(x, state.world.groundAt(x, z) + 30, z);
  camera.lookAt(320, state.world.groundAt(320, -223) + 12, -223);
  camera.fov = FOV;
  camera.updateProjectionMatrix();
}

/** One animation frame. */
function frame(now) {
  requestAnimationFrame(frame);
  const before = last;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!state.world) return;
  pollGamepad();
  if (consume('pause')) {
    if (document.body.classList.contains('sheet')) document.body.classList.remove('sheet');
    else if (!$('soundtrack').hidden) closeSoundtrack();
    else if (!$('options').hidden) closeOptions();
    else if (!$('races').hidden) closePage('races');
    else if (!$('sides').hidden) closePage('sides');
    else if (state.mode === 'menu') toTitle();
    else if (state.mode === 'drop') skipDrop();
    else if (['results', 'balldone'].includes(state.mode)) toMenu();
    else togglePause();
  }
  if (consume('mute')) {
    setSound(nextKey(SOUNDS, settings.sound));
    saveSettings();
    ticker(`Sound: ${SOUNDS[settings.sound].name.toLowerCase()}`);
  }
  setLayout(state.mode === 'ball', jukeboxOn());
  nameSong();
  const nextSong = consume('nextsong');
  const lastSong = consume('lastsong');
  // In the air in a match, the same keys roll the kart.
  const songsFree = jukeboxOn() && (state.mode !== 'ball' || state.ball.me.grounded);
  if (songsFree && nextSong) playNext();
  else if (songsFree && lastSong) putOn(jukebox.previous());
  if (document.body.dataset.mode !== state.mode) document.body.dataset.mode = state.mode;

  const driving = ['free', 'race', 'results'].includes(state.mode);
  if (state.mode === 'countdown' && countDown(dt)) state.mode = 'race';
  if (driving) {
    if (consume('item') && state.mode === 'race' && state.player.finishTime == null && state.roulette <= 0) {
      useItem(state.player);
    }
    // Slow motion for a moment as a hype-mode trick starts.
    state.slowmo = Math.max(0, state.slowmo - dt);
    accumulator += dt * (state.slowmo > 0 ? SLOWMO_SPEED : 1);
    const controls = readControls(state.player.kart.launched);
    if (consume('reset') && state.player.finishTime == null && state.mode !== 'results') rescuePlayer();
    // F with the meter full sets hype mode off; a quick tap between frames
    // still counts. Enter presses are for driving here, not for whatever
    // menu comes next.
    if (consume('hype')) controls.hype = true;
    consume('confirm');
    while (accumulator >= STEP) {
      step(controls);
      state.time += STEP;
      state.raceTime += STEP;
      accumulator -= STEP;
    }
    if (state.resultsIn > 0 && state.mode === 'race') {
      state.resultsIn -= dt;
      if (state.resultsIn <= 0) showResults();
    }
    keepPace((now - before) / 1000);
  }
  if (['title', 'drop', 'menu'].includes(state.mode)) {
    idleCamera(now / 1000);
    if (state.mode === 'menu') navigateMenu();
    else if (consume('confirm')) (state.mode === 'drop' ? pressInDrop : leaveTitle)();
    state.drop.update(dt, now / 1000, camera, dropEvent);
    particles.update(dt);
  } else if (onTheBall()) {
    if (state.mode !== 'ball') navigateMenu();
    ballFrame(dt);
    if (state.mode === 'ball') keepPace((now - before) / 1000);
  } else {
    if (state.mode === 'paused' || state.mode === 'results') navigateMenu();
    for (const r of state.racers) if (r.kart.mesh.visible) r.kart.sync(state.time, dt);
    if (state.mode !== 'paused') {
      placeCamera(1 - Math.exp(-dt * 8), dt);
      if (state.mode !== 'free') clearView();
      particles.update(dt);
    }
    updateHud(dt);
  }
  const k = state.player.kart;
  const running = ['free', 'race', 'countdown', 'results'].includes(state.mode);
  if (onTheBall()) setEngine(state.ball.revs * Kart.topSpeed, readControls().throttle, state.mode === 'ball');
  else setEngine(k.speed, readControls().throttle, running);
  setScreech(running && k.drifting !== 0 && k.grounded, k.driftTier);
  setMusicHype(running && k.hyped);
  particles.setView(camera, renderer.domElement.height);
  setLight();
  state.world.update(now / 1000);
  sky.position.copy(camera.position);
  post.ghost = ghostTrail(k);
  post.render(scene, camera);
}

window.addEventListener('resize', resize);
resize();
initInput();
for (const tab of document.querySelectorAll('#trick-tabs [data-tab]')) tab.addEventListener('click', () => showTricks(tab));
buildSoundtrack();
for (const button of document.querySelectorAll('.menu-list button')) {
  button.addEventListener('pointerenter', () => select(button));
  button.addEventListener('click', () => select(button));
}
// On a phone, where there's no room beside the menu, these open over it.
for (const button of document.querySelectorAll('.menu-list :is([data-pane=controls], [data-pane=tricks], [data-pane=about])')) {
  button.addEventListener('click', () => {
    if (!SMALL_SCREEN.matches) return;
    document.body.classList.add('sheet');
    $('preview').scrollTop = 0;
  });
}
$('sheet-back').addEventListener('click', () => document.body.classList.remove('sheet'));
$('show-options').addEventListener('click', () => openOptions('menu'));
$('pause-options').addEventListener('click', () => openOptions('pause'));
$('options-back').addEventListener('click', closeOptions);
$('show-soundtrack').addEventListener('click', () => openSoundtrack('options'));
$('pause-soundtrack').addEventListener('click', () => openSoundtrack('pause'));
$('set-difficulty').addEventListener('click', () => {
  setDifficulty(nextKey(DIFFICULTIES, settings.difficulty));
  saveSettings();
});
$('set-assist').addEventListener('click', () => {
  settings.assist = !settings.assist;
  saveSettings();
});
$('set-sound').addEventListener('click', () => {
  setSound(nextKey(SOUNDS, settings.sound));
  saveSettings();
});
$('set-full').addEventListener('click', () => {
  const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  change.catch(() => {});
});
document.addEventListener('fullscreenchange', showOptions);
$('share').addEventListener('click', shareResult);
// Browsers only allow sound after a tap or key press, and Safari ignores
// some kinds, so every gesture tries to unlock it until it is running.
const wake = () => {
  startAudio();
  // The title theme plays on through the bear's drop.
  if (['title', 'drop'].includes(state.mode)) playMusic('title');
  else if (state.mode === 'menu' && $('soundtrack').hidden) playMusic('menu');
  resumeMusic();
};
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  window.addEventListener(type, wake, {capture: true, passive: true});
}
$('play-race').addEventListener('click', () => startRace(state.tracks[0]));
$('play-sky').addEventListener('click', () => startRace(state.tracks[1]));
$('play-free').addEventListener('click', startFree);
$('show-races').addEventListener('click', () => openPage('races'));
$('races-back').addEventListener('click', () => closePage('races'));
$('play-ball').addEventListener('click', () => openPage('sides'));
for (const button of document.querySelectorAll('[data-side]')) {
  button.addEventListener('click', () => startBall(Number(button.dataset.side)));
}
$('sides-back').addEventListener('click', () => closePage('sides'));
$('again').addEventListener('click', () => (state.mode === 'balldone' ? startBall() : startRace()));
$('results-menu').addEventListener('click', toMenu);
$('resume').addEventListener('click', togglePause);
$('restart').addEventListener('click', () => ({free: startFree, ball: startBall}[state.resume] || startRace)());
$('quit').addEventListener('click', toMenu);
$('pause-button').addEventListener('click', togglePause);
$('title').addEventListener('click', () => {
  if (!state.world) return;
  if (state.mode === 'title') leaveTitle();
  else if (state.mode === 'drop') pressInDrop();
});
// Out of sight, the game waits, silent.
document.addEventListener('visibilitychange', () => {
  releaseAll();
  if (document.hidden && state.mode !== 'paused') togglePause();
  sleepMusic(document.hidden);
  sleepAudio(document.hidden);
});
canvas.addEventListener('webglcontextlost', (e) => {
  // Kept from being final, so the browser can give the picture back.
  e.preventDefault();
  if (state.mode !== 'paused') togglePause();
});
load().catch((e) => {
  showProblem('The campus failed to load. Refresh to try again.');
  throw e;
});
requestAnimationFrame(frame);
if (location.hostname === 'localhost') window.__debug = Object.assign(state, {step, useItem, rescuePlayer, camera});
track('boot');
