/**
 * @fileoverview The soundtrack: tracks from "Somewhat Good: Karts", a
 * royalty-free collection from itch.io, and one for Mudd Ball, streamed from
 * src/music and routed through the sound bus so hype mode can fire them up.
 */

import {audioBus} from './audio.js';

const VOLUME = 0.55;
/** Seconds to fade one track out and the next in. */
const FADE = 0.6;
/** Seconds before a song ends to start loading the next. */
const LOAD_AHEAD = 20;

/** @type {!Object<string, string>} Which file plays for each part of the game. */
const TRACKS = {
  title: 'karts',
  menu: 'choose-your-racer',
  free: 'ghost-trials',
  race: 'highway-hustle',
  sky: 'rainbow-way',
  goal: 'goal',
  won: 'you-won',
  lost: 'you-lost',
  results: 'race-results',
};


/** Tracks that play once, and what follows them. */
const THEN = {won: 'results', lost: 'results'};

/** @type {!Map<string, !HTMLAudioElement>} Tracks loaded ahead of time, to start the moment they're called for. */
const ready = new Map();

/** @type {?string} */
let playing = null;
/** @type {?{audio: !HTMLAudioElement, gain: !GainNode}} */
let current = null;
/** @type {?{audio: !HTMLAudioElement, gain: !GainNode}} A burst of music playing over the track, such as a goal's. */
let burst = null;
let hype = false;
/** Whether the player wants music at all, and whether it's turned down for a pause. */
let wanted = true;
/** How fast songs play, kept from one to the next. */
let tempo = 1;
let ducked = false;
/**
 * The chain every track plays into: a volume for ducking, then shelves that
 * lift the bass and top end in hype mode, and a crowd cheering beside it.
 * @type {?{bus: !Object, out: !GainNode, low: !BiquadFilterNode, high: !BiquadFilterNode, crowd: !GainNode}}
 */
let chain = null;

/** @return {number} How loud the music should be now. */
function level() {
  return wanted ? VOLUME * (ducked ? 0.35 : 1) : 0;
}

/** @return {?Object} The chain, built on the sound bus the first time it's running. */
function ensureChain() {
  const bus = audioBus();
  if (!bus) return null;
  if (chain?.bus.ctx === bus.ctx) return chain;
  const ctx = bus.ctx;
  const out = ctx.createGain();
  out.gain.value = level();
  const low = ctx.createBiquadFilter();
  low.type = 'lowshelf';
  low.frequency.value = 140;
  const high = ctx.createBiquadFilter();
  high.type = 'highshelf';
  high.frequency.value = 5000;
  out.connect(low).connect(high).connect(bus.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1300;
  band.Q.value = 0.6;
  const crowd = ctx.createGain();
  crowd.gain.value = 0;
  // Swells, as a crowd's cheering comes in waves. The swell scales the
  // crowd's level rather than adding to it, so a silent crowd stays silent.
  const waves = ctx.createGain();
  waves.gain.value = 1;
  const swell = ctx.createOscillator();
  const depth = ctx.createGain();
  swell.frequency.value = 0.4;
  depth.gain.value = 0.4;
  swell.connect(depth).connect(waves.gain);
  src.connect(band).connect(crowd).connect(waves).connect(bus.destination);
  src.start();
  swell.start();
  chain = {bus, out, low, high, crowd};
  return chain;
}

/** @return {!HTMLAudioElement} The player for a track, or for a song by its file's name. */
function player(name) {
  return new Audio(new URL(`./music/${TRACKS[name] || name}.mp3`, import.meta.url).href);
}

/**
 * Loads tracks ahead of time, so they start on cue on a slow connection.
 * @param {!Array<string>} names As in playMusic.
 */
export function preloadMusic(names) {
  if (!wanted) return;
  for (const name of names) {
    if (ready.has(name)) continue;
    const audio = player(name);
    audio.preload = 'auto';
    audio.load();
    ready.set(name, audio);
  }
}

/**
 * Fades to a track, or to silence.
 * @param {?string} name title, menu, free, race (the Campus Loop), sky (the Sky Circuit), won, lost,
 *     results, or null.
 */
export function playMusic(name) {
  if (name !== playing) start(name, TRACKS[name] && !THEN[name], () => THEN[name] && playMusic(THEN[name]));
}

/**
 * Fades to a song, which plays once through at the tempo set.
 * @param {string} id Its file's name in src/music.
 * @param {function()} onEnd Called when it plays out, but not if something else comes on first.
 * @param {function(): ?string} upNext The song to follow, asked for near the end, to load it ahead.
 */
export function playSong(id, onEnd, upNext) {
  start(id, false, onEnd, true);
  if (!current) return;
  setMusicTempo(tempo);
  const {audio} = current;
  const loadNext = () => {
    if (!(audio.duration - audio.currentTime < LOAD_AHEAD)) return;
    audio.removeEventListener('timeupdate', loadNext);
    const next = upNext();
    if (next && !navigator.connection?.saveData) preloadMusic([next]);
  };
  audio.addEventListener('timeupdate', loadNext);
}

/** Fades from whatever's playing to a track or song, which can wait, silent, for a burst of music to finish. */
function start(name, loop, onEnd, afterBurst = false) {
  const c = ensureChain();
  if (!c) return;
  playing = name;
  if (!afterBurst) endBurst();
  setMusicHype(false);
  const ctx = c.bus.ctx;
  if (current) {
    const old = current;
    old.gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4);
    setTimeout(() => old.audio.pause(), FADE * 1000 + 200);
    current = null;
  }
  if (!name) return;
  const audio = ready.get(name) || player(name);
  // Each player can feed the sound bus only once.
  ready.delete(name);
  audio.loop = loop;
  // Sped up for the final lap without going up in key.
  audio.preservesPitch = true;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  if (!burst) gain.gain.setTargetAtTime(1, ctx.currentTime, FADE / 4);
  ctx.createMediaElementSource(audio).connect(gain).connect(c.out);
  audio.addEventListener('ended', () => current?.audio === audio && onEnd());
  audio.play().catch(() => {});
  current = {audio, gain};
}

/**
 * Plays a short burst of music in place of the track, which comes back after.
 * @param {string} name As in playMusic, such as goal.
 */
export function playBurst(name) {
  const c = ensureChain();
  if (!c || !wanted) return;
  endBurst();
  const ctx = c.bus.ctx;
  const audio = ready.get(name) || player(name);
  ready.delete(name);
  const gain = ctx.createGain();
  ctx.createMediaElementSource(audio).connect(gain).connect(c.out);
  burst = {audio, gain};
  current?.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  audio.addEventListener('ended', () => burst?.audio === audio && endBurst());
  audio.play().catch(() => {});
  // Ready for the next one.
  preloadMusic([name]);
}

/** Fades out a burst of music, if one's playing, and brings the track back. */
export function endBurst() {
  if (!burst) return;
  const {audio, gain} = burst;
  burst = null;
  const t = chain.bus.ctx.currentTime;
  gain.gain.setTargetAtTime(0, t, FADE / 4);
  setTimeout(() => audio.pause(), FADE * 1000 + 200);
  current?.gain.gain.setTargetAtTime(1, t, FADE / 2);
}

/**
 * Starts the track that should be playing if the browser held it back
 * because nothing on the page had been clicked or pressed yet.
 */
export function resumeMusic() {
  if (current?.audio.paused) current.audio.play().catch(() => {});
}

/**
 * Speeds the music up, as for the final lap, or back down.
 * @param {number} multiplier
 */
export function setMusicTempo(multiplier) {
  tempo = multiplier;
  if (current) current.audio.playbackRate = multiplier;
}

/**
 * Turns the music down while paused, and back up after.
 * @param {boolean} down
 */
export function duckMusic(down) {
  ducked = down;
  if (chain) chain.out.gain.setTargetAtTime(level(), chain.bus.ctx.currentTime, 0.1);
}

/**
 * Turns the music on or off.
 * @param {boolean} on
 */
export function setMusic(on) {
  wanted = on;
  duckMusic(ducked);
}

/**
 * Stops the track where it is while the page is hidden, or carries on.
 * @param {boolean} asleep
 */
export function sleepMusic(asleep) {
  if (asleep) endBurst();
  if (asleep) current?.audio.pause();
  else resumeMusic();
}

/**
 * Fires the music up for hype mode, or settles it back down: heavier bass, a
 * brighter top and a crowd cheering underneath.
 * @param {boolean} on
 */
export function setMusicHype(on) {
  if (on === hype || !chain) return;
  hype = on;
  const t = chain.bus.ctx.currentTime;
  const ease = on ? 0.15 : 0.6;
  chain.low.gain.setTargetAtTime(on ? 8 : 0, t, ease);
  chain.high.gain.setTargetAtTime(on ? 4 : 0, t, ease);
  chain.crowd.gain.setTargetAtTime(on && wanted ? 0.06 : 0, t, ease);
}
