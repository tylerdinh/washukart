/**
 * @fileoverview The soundtrack: tracks from "Somewhat Good: Karts", a
 * royalty-free collection from itch.io, streamed from src/music and routed
 * through the sound bus so hype mode can fire them up.
 */

import {audioBus} from './audio.js';

const VOLUME = 0.55;
/** Seconds to fade one track out and the next in. */
const FADE = 0.6;

/**
 * Which file plays for each part of the game. A list takes turns, one per
 * play.
 * @type {!Object<string, (string|!Array<string>)>}
 */
const TRACKS = {
  menu: 'choose-your-racer',
  free: 'ghost-trials',
  race: ['highway-hustle', 'karts'],
  won: 'you-won',
  lost: 'you-lost',
  results: 'race-results',
};

/** Tracks that play once, and what follows them. */
const THEN = {won: 'results', lost: 'results'};

/** @type {?string} */
let playing = null;
/** @type {?{audio: !HTMLAudioElement, gain: !GainNode}} */
let current = null;
let raceTurn = 0;
let hype = false;
/**
 * The chain every track plays into: a volume for ducking, then shelves that
 * lift the bass and top end in hype mode, and a crowd cheering beside it.
 * @type {?{bus: !Object, out: !GainNode, low: !BiquadFilterNode, high: !BiquadFilterNode, crowd: !GainNode}}
 */
let chain = null;

/** @return {?Object} The chain, built on the sound bus the first time it's running. */
function ensureChain() {
  const bus = audioBus();
  if (!bus) return null;
  if (chain?.bus.ctx === bus.ctx) return chain;
  const ctx = bus.ctx;
  const out = ctx.createGain();
  out.gain.value = VOLUME;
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
  // Swells, as a crowd's cheering comes in waves.
  const swell = ctx.createOscillator();
  const depth = ctx.createGain();
  swell.frequency.value = 0.4;
  depth.gain.value = 0.03;
  swell.connect(depth).connect(crowd.gain);
  src.connect(band).connect(crowd).connect(bus.destination);
  src.start();
  swell.start();
  chain = {bus, out, low, high, crowd};
  return chain;
}

/**
 * Fades to a track, or to silence.
 * @param {?string} name menu, free, race, won, lost, results, or null.
 */
export function playMusic(name) {
  if (name === playing) return;
  const c = ensureChain();
  if (!c) return;
  playing = name;
  setMusicHype(false);
  const ctx = c.bus.ctx;
  if (current) {
    const old = current;
    old.gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4);
    setTimeout(() => old.audio.pause(), FADE * 1000 + 200);
    current = null;
  }
  if (!name) return;
  let file = TRACKS[name];
  if (Array.isArray(file)) file = file[raceTurn++ % file.length];
  const audio = new Audio(new URL(`./music/${file}.mp3`, import.meta.url).href);
  audio.loop = !THEN[name];
  // Sped up for the final lap the arcade way, pitch and all.
  audio.preservesPitch = false;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(1, ctx.currentTime, FADE / 4);
  ctx.createMediaElementSource(audio).connect(gain).connect(c.out);
  if (THEN[name]) audio.addEventListener('ended', () => playing === name && playMusic(THEN[name]));
  audio.play().catch(() => {});
  current = {audio, gain};
}

/**
 * Speeds the music up or back down, as for the final lap.
 * @param {number} multiplier
 */
export function setMusicTempo(multiplier) {
  if (current) current.audio.playbackRate = multiplier;
}

/**
 * Turns the music down while paused, and back up after.
 * @param {boolean} ducked
 */
export function duckMusic(ducked) {
  if (chain) chain.out.gain.setTargetAtTime(ducked ? VOLUME * 0.35 : VOLUME, chain.bus.ctx.currentTime, 0.1);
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
  chain.crowd.gain.setTargetAtTime(on ? 0.06 : 0, t, ease);
}
