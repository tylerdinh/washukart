/**
 * @fileoverview The soundtrack, synthesized as it plays: an upbeat race theme
 * and a laid-back menu theme, both original. A small sequencer schedules
 * each sixteenth note a little ahead so timing stays tight.
 */

import {audioBus} from './audio.js';

/** Seconds of notes to schedule ahead, and how often to top that up. */
const LOOKAHEAD = 0.12;
const TICK_MS = 25;
const VOLUME = 0.32;

const _ = null;

/**
 * The race theme: E minor, i–VI–VII–V, at 150 BPM. Each bar is 16 sixteenth
 * notes; melody and bass are MIDI note numbers, null for a rest.
 */
const RACE = {
  bpm: 150,
  chords: [[52, 55, 59], [48, 52, 55], [50, 54, 57], [47, 51, 54]],
  bass: [40, 36, 38, 35],
  melody: [
    // A: the hook.
    [76, _, 74, _, 71, _, 74, _, 76, _, 79, _, 78, _, 74, _],
    [72, _, 74, _, 76, _, 72, _, 67, _, 72, _, 74, _, 76, _],
    [78, _, 76, _, 74, _, 78, _, 81, _, 78, _, 74, _, 69, _],
    [75, _, 78, _, 83, _, 81, _, 78, _, _, 75, 78, _, 71, _],
    // B: climbing sixteenths.
    [64, 67, 71, 76, 71, 67, 64, 67, 71, 76, 79, 76, 71, 67, 71, 76],
    [60, 64, 67, 72, 67, 64, 60, 64, 67, 72, 76, 72, 67, 64, 67, 72],
    [62, 66, 69, 74, 69, 66, 62, 66, 69, 74, 78, 74, 69, 66, 69, 74],
    [71, _, 75, _, 78, _, 83, _, 81, 78, 75, 71, 75, 78, 81, 83],
  ],
  kick: [0, 4, 8, 12],
  snare: [4, 12],
  hats: [0, 2, 4, 6, 8, 10, 12, 14],
  lead: 'square',
};

/** The menu theme: Em7–Cmaj7–Am7–B7, slower and softer. */
const MENU = {
  bpm: 100,
  chords: [[52, 55, 59, 62], [48, 52, 55, 59], [45, 48, 52, 55], [47, 51, 54, 57]],
  bass: [40, 36, 33, 35],
  melody: [
    [_, _, 71, _, _, _, 74, _, 76, _, _, _, 74, _, 71, _],
    [_, _, 67, _, _, _, 71, _, 72, _, _, _, 71, _, _, _],
    [_, _, 69, _, 72, _, 76, _, _, _, 74, _, 72, _, 69, _],
    [_, _, 71, _, _, _, 75, _, 78, _, _, _, 75, _, _, _],
  ],
  kick: [0, 8, 10],
  snare: [4, 12],
  hats: [2, 6, 10, 14],
  lead: 'triangle',
};

const SONGS = {race: RACE, menu: MENU};

let song = null;
let tempo = 1;
let step = 0;
let nextTime = 0;
let timer = 0;
let bus = null;
let out = null;
let noise = null;

/**
 * Plays a song from the top, or stops the music.
 * @param {?string} name race, menu, or null for silence.
 */
export function playMusic(name) {
  const next = name ? SONGS[name] : null;
  if (next === song) return;
  song = next;
  tempo = 1;
  step = 0;
  if (!song) {
    clearInterval(timer);
    timer = 0;
    return;
  }
  const b = audioBus();
  if (!b) {
    song = null;
    return;
  }
  if (!out || bus !== b) {
    bus = b;
    out = b.ctx.createGain();
    out.gain.value = VOLUME;
    out.connect(b.destination);
    noise = b.ctx.createBuffer(1, b.ctx.sampleRate, b.ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  nextTime = b.ctx.currentTime + 0.05;
  clearInterval(timer);
  timer = setInterval(schedule, TICK_MS);
}

/**
 * Speeds the music up or back down, as for the final lap.
 * @param {number} multiplier
 */
export function setMusicTempo(multiplier) {
  tempo = multiplier;
}

/**
 * Turns the music down while paused, and back up after.
 * @param {boolean} ducked
 */
export function duckMusic(ducked) {
  if (out) out.gain.setTargetAtTime(ducked ? VOLUME * 0.35 : VOLUME, bus.ctx.currentTime, 0.1);
}

/** Schedules every sixteenth note that falls within the lookahead. */
function schedule() {
  if (!song) return;
  const ctx = bus.ctx;
  // A suspended context (a hidden tab) shouldn't pile up a backlog.
  if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.05;
  while (nextTime < ctx.currentTime + LOOKAHEAD) {
    playStep(step, nextTime);
    nextTime += 60 / (song.bpm * tempo) / 4;
    step = (step + 1) % (song.melody.length * 16);
  }
}

/** Plays everything on one sixteenth note. */
function playStep(n, t) {
  const bar = Math.floor(n / 16);
  const s = n % 16;
  const chord = bar % song.chords.length;
  const sixteenth = 60 / (song.bpm * tempo) / 4;
  if (song.kick.includes(s)) kick(t);
  if (song.snare.includes(s)) snare(t);
  if (song.hats.includes(s)) hat(t, s % 4 === 2 ? 0.09 : 0.05);
  if (s % 2 === 0) {
    // Octave-jumping eighth-note bass.
    const root = song.bass[chord] + (s % 4 === 2 ? 12 : 0);
    tone(root, t, sixteenth * 1.8, 'sawtooth', 0.22, 700);
  }
  if (s === 0 || s === 8) {
    for (const note of song.chords[chord]) tone(note + 12, t, sixteenth * 7.5, 'triangle', 0.045, 2400);
  }
  const lead = song.melody[bar][s];
  if (lead != null) {
    tone(lead, t, sixteenth * 1.7, song.lead, 0.07, 3200, true);
  }
}

/** @return {number} Frequency in Hz of a MIDI note. */
function hz(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

/** One enveloped note through a low-pass filter, with optional vibrato. */
function tone(note, t, length, type, volume, cutoff, vibrato = false) {
  const ctx = bus.ctx;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = hz(note);
  if (vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 6;
    depth.gain.value = hz(note) * 0.006;
    lfo.connect(depth).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + length + 0.05);
  }
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  g.gain.exponentialRampToValueAtTime(volume * 0.6, t + length * 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(filter).connect(g).connect(out);
  o.start(t);
  o.stop(t + length + 0.02);
}

function kick(t) {
  const ctx = bus.ctx;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.7, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.2);
}

/** A burst of filtered noise, for snares and hats. */
function burst(t, length, type, freq, volume) {
  const ctx = bus.ctx;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  src.connect(filter).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + length);
}

function snare(t) {
  burst(t, 0.16, 'bandpass', 1900, 0.35);
  tone(50, t, 0.08, 'triangle', 0.12, 1200);
}

function hat(t, volume) {
  burst(t, 0.04, 'highpass', 7500, volume);
}
