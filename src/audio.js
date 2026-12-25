/**
 * @fileoverview Sound: a synthesized engine whose pitch follows speed, and
 * short effects, most recorded by Sound Effect Lab (soundeffect-lab.info), with
 * synthesized stand-ins until they load. Browsers only allow audio after a tap
 * or key press, and Safari only counts some of those, so every gesture tries
 * to unlock it.
 */

let ctx = null;
/** How loud the effects are beside the music. */
const EFFECTS = 0.8;
/** Everything heard goes through output; all but the music goes through master first. */
let output = null;
let master = null;
/** A filter over everything, closed down while the player is underwater. */
let muffler = null;
/** The muffler's cutoff in air and underwater, in Hz. */
const CLEAR = 20000;
const UNDERWATER = 520;
let engine = null;
let screech = null;

/** The overall volume, and whether the player has turned effects off. */
const VOLUME = 0.5;
let effectsOn = true;

/** Starts audio, or resumes it if the browser held it back; call from a user gesture. */
export function startAudio() {
  if (ctx) {
    if (ctx.state !== 'running') ctx.resume();
    return;
  }
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  // On iPhones, play through the silent switch as media apps do.
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  ctx = new Context();
  if (ctx.state !== 'running') ctx.resume();
  output = ctx.createGain();
  output.gain.value = VOLUME;
  muffler = ctx.createBiquadFilter();
  muffler.type = 'lowpass';
  muffler.frequency.value = CLEAR;
  output.connect(muffler).connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = effectsOn ? EFFECTS : 0;
  master.connect(output);
  loadSamples();

  const low = ctx.createOscillator();
  const high = ctx.createOscillator();
  low.type = 'sawtooth';
  high.type = 'square';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 600;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  const highGain = ctx.createGain();
  highGain.gain.value = 0.25;
  low.connect(filter);
  high.connect(highGain).connect(filter);
  filter.connect(gain).connect(master);
  low.start();
  high.start();
  engine = {low, high, filter, gain};

  // Tire screech: looping noise through a narrow band, faded in while drifting.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 6;
  band.frequency.value = 1800;
  const screechGain = ctx.createGain();
  screechGain.gain.value = 0;
  source.connect(band).connect(screechGain).connect(master);
  source.start();
  screech = {band, gain: screechGain};
}

/**
 * Turns everything but the music on or off.
 * @param {boolean} on
 */
export function setEffects(on) {
  effectsOn = on;
  if (master) master.gain.value = on ? EFFECTS : 0;
}

/**
 * Muffles everything, as heard from underwater, or clears it again.
 * @param {boolean} on
 */
export function setMuffled(on) {
  muffler?.frequency.setTargetAtTime(on ? UNDERWATER : CLEAR, ctx.currentTime, 0.06);
}

/**
 * Silences everything while the page is hidden, or brings it back.
 * @param {boolean} asleep
 */
export function sleepAudio(asleep) {
  if (!ctx) return;
  if (asleep) ctx.suspend();
  else ctx.resume();
}

/**
 * Fades the tire screech in or out.
 * @param {boolean} on
 * @param {number} tier Mini-turbo tier reached, which raises the pitch.
 */
export function setScreech(on, tier) {
  if (!screech) return;
  const t = ctx.currentTime;
  screech.gain.gain.setTargetAtTime(on ? 0.05 : 0, t, 0.05);
  screech.band.frequency.setTargetAtTime(1500 + tier * 350, t, 0.1);
}

/**
 * Where other modules (the music) connect their sound.
 * @return {?{ctx: !AudioContext, destination: !AudioNode}} Null before start.
 */
export function audioBus() {
  return ctx ? {ctx, destination: output} : null;
}

/**
 * Sets the engine's note.
 * @param {number} speed m/s.
 * @param {number} throttle -1 to 1.
 * @param {boolean} running Whether the engine should be heard at all.
 */
export function setEngine(speed, throttle, running) {
  if (!engine) return;
  const t = ctx.currentTime;
  // Shift points: pitch climbs through each gear, then drops.
  const gear = Math.min(3, Math.floor(speed / 9));
  const rev = Math.min(1.4, (speed - gear * 9) / 9);
  const f = 48 + gear * 10 + rev * 42;
  engine.low.frequency.setTargetAtTime(f, t, 0.05);
  engine.high.frequency.setTargetAtTime(f * 2.01, t, 0.05);
  engine.filter.frequency.setTargetAtTime(380 + speed * 30 + Math.max(0, throttle) * 300, t, 0.08);
  engine.gain.gain.setTargetAtTime(running ? 0.09 + Math.max(0, throttle) * 0.07 : 0, t, 0.1);
}

/** @type {?{gain: !GainNode, source: !AudioBufferSourceNode}} The wind blowing now, if any. */
let wind = null;

/**
 * Blows wind past, rising and dying away: low and soft, as loud bright noise
 * sounds like a crowd.
 * @param {number} length Seconds.
 */
function blow(length) {
  hushWind();
  const t = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(220, t);
  filter.frequency.linearRampToValueAtTime(700, t + length * 0.6);
  filter.frequency.linearRampToValueAtTime(260, t + length);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.5, t + length * 0.5);
  gain.gain.linearRampToValueAtTime(0, t + length);
  source.connect(filter).connect(gain).connect(master);
  source.start(t, 0, length);
  wind = {gain, source};
}

/** Stops the wind, as when the drop it blows through is skipped. */
export function hushWind() {
  if (!wind) return;
  const t = ctx.currentTime;
  wind.gain.gain.cancelScheduledValues(t);
  wind.gain.gain.setTargetAtTime(0, t, 0.03);
  wind.source.stop(t + 0.2);
  wind = null;
}

/** Seconds of white noise kept for effects to play slices of. */
const NOISE_LENGTH = 2;
/** @type {?AudioBuffer} */
let noiseSamples = null;

/**
 * White noise, made once: filling a fresh buffer for every effect stalled
 * the frame that played it.
 * @return {!AudioBuffer}
 */
function noiseBuffer() {
  if (noiseSamples) return noiseSamples;
  noiseSamples = ctx.createBuffer(1, ctx.sampleRate * NOISE_LENGTH, ctx.sampleRate);
  const data = noiseSamples.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noiseSamples;
}

/**
 * Each recorded effect's volume: the files are matched in peak level, and
 * the ones heard constantly sit lower.
 */
const SAMPLES = {
  countdown: 0.5, go: 0.55, pickup: 0.5, boost: 0.5, hit: 0.6, bump: 0.45, throw: 0.5,
  finish: 0.5, hop: 0.3, land: 0.5, tier: 0.35, tick: 0.25, rocket: 0.5, lap: 0.5,
  stall: 0.4, trick: 0.55, landed: 0.45, bail: 0.6, grind: 0.35, smash: 0.5, hype: 0.6,
  ding: 0.4, goal: 0.75,
};
/** @type {!Map<string, !AudioBuffer>} */
const samples = new Map();

/** Fetches and decodes the recorded effects in the background. */
function loadSamples() {
  for (const name of Object.keys(SAMPLES)) {
    fetch(new URL(`./sfx/${name}.mp3`, import.meta.url))
        .then((response) => response.arrayBuffer())
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => samples.set(name, buffer))
        .catch(() => {});
  }
}

/**
 * Plays a short effect.
 * @param {string} name countdown, go, pickup, boost, hit, bump, throw, finish, hop,
 *     land, tier, tick, rocket, lap, stall, trick, landed, bail, hype, grind,
 *     smash, ding, glass, splash, horn, wind, chute, shockwave or goal.
 * @param {number=} rate Playback speed, which also shifts the pitch.
 * @param {number=} loudness A share of a recorded effect's usual volume.
 */
export function play(name, rate = 1, loudness = 1) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const sample = samples.get(name);
  if (sample) {
    const src = ctx.createBufferSource();
    src.buffer = sample;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = SAMPLES[name] * loudness;
    src.connect(g).connect(master);
    src.start(t);
    return;
  }
  const tone = (freq, start, length, type = 'square', volume = 0.15, slideTo = freq) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t + start);
    o.frequency.exponentialRampToValueAtTime(slideTo, t + start + length);
    g.gain.setValueAtTime(volume, t + start);
    g.gain.exponentialRampToValueAtTime(0.001, t + start + length);
    o.connect(g).connect(master);
    o.start(t + start);
    o.stop(t + start + length);
  };
  const noise = (length, from, to, volume = 0.25) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    src.connect(filter).connect(g).connect(master);
    src.start(t, Math.random() * (NOISE_LENGTH - length), length);
  };
  if (name === 'countdown') tone(440, 0, 0.25);
  else if (name === 'go') tone(880, 0, 0.6);
  else if (name === 'pickup') [660, 880, 1320].forEach((f, i) => tone(f, i * 0.06, 0.12, 'triangle', 0.12));
  else if (name === 'boost') noise(0.6, 400, 3000, 0.3);
  else if (name === 'hit') {
    tone(300, 0, 0.5, 'sawtooth', 0.15, 60);
    noise(0.3, 800, 200, 0.3);
  } else if (name === 'bump') noise(0.15, 200, 80, 0.35);
  else if (name === 'throw') noise(0.25, 1500, 500, 0.2);
  else if (name === 'finish') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.3, 'triangle', 0.14));
  else if (name === 'hop') tone(220, 0, 0.12, 'triangle', 0.1, 420);
  else if (name === 'land') noise(0.12, 300, 90, 0.25);
  else if (name === 'tier') [988, 1319].forEach((f, i) => tone(f, i * 0.05, 0.12, 'triangle', 0.09));
  else if (name === 'tick') tone(1200, 0, 0.03, 'square', 0.05);
  else if (name === 'ding') tone(1046 * rate, 0, 0.25, 'triangle', 0.1);
  else if (name === 'rocket') {
    noise(0.8, 300, 4000, 0.35);
    [523, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.18, 'square', 0.08));
  } else if (name === 'lap') [784, 988].forEach((f, i) => tone(f, i * 0.1, 0.2, 'triangle', 0.12));
  else if (name === 'stall') tone(120, 0, 0.5, 'sawtooth', 0.12, 50);
  else if (name === 'trick') noise(0.3, 600, 2400, 0.18);
  else if (name === 'landed') [659, 988, 1319].forEach((f, i) => tone(f, i * 0.05, 0.14, 'triangle', 0.1));
  else if (name === 'bail') {
    tone(330, 0, 0.4, 'sawtooth', 0.12, 90);
    noise(0.35, 700, 150, 0.3);
  } else if (name === 'grind') {
    noise(0.5, 5000, 2500, 0.2);
    tone(1760, 0, 0.4, 'sawtooth', 0.03, 1500);
  } else if (name === 'smash') {
    noise(0.45, 1200, 200, 0.45);
    [0, 0.05, 0.11].forEach((t0) => tone(180, t0, 0.12, 'square', 0.1, 90));
  } else if (name === 'glass') {
    noise(0.7, 7000, 3500, 0.5);
    // Shards ringing as they fall.
    for (let i = 0; i < 14; i++) {
      tone(2200 + Math.random() * 4200, 0.02 + Math.random() * 0.5, 0.12 + Math.random() * 0.2, 'triangle', 0.05);
    }
  } else if (name === 'splash') {
    noise(0.9, 1800, 260, 0.6);
    tone(160, 0, 0.35, 'sine', 0.2, 55);
  } else if (name === 'shockwave' || name === 'goal') {
    tone(170, 0, 0.8, 'sine', 0.45, 36);
    noise(0.7, 500, 120, 0.4);
    noise(0.5, 900, 3200, 0.12);
  } else if (name === 'wind') {
    blow(1.9);
  } else if (name === 'chute') {
    noise(0.22, 2400, 300, 0.6);
    tone(150, 0, 0.18, 'sine', 0.35, 70);
  } else if (name === 'horn') {
    [0, 0.22].forEach((t0, i) => [349, 440].forEach((f) => tone(f, t0, i ? 0.45 : 0.14, 'sawtooth', 0.32)));
  } else if (name === 'hype') {
    tone(95, 0, 0.9, 'sawtooth', 0.2, 60);
    tone(142, 0.02, 0.8, 'sawtooth', 0.12, 80);
    noise(0.9, 250, 900, 0.3);
  }
}
