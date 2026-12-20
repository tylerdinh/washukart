/**
 * @fileoverview Synthesized sound: an engine whose pitch follows speed, and
 * short effects. Browsers only allow audio after a tap or key press, and
 * Safari only counts some of those, so every gesture tries to unlock it.
 */

let ctx = null;
let master = null;
let engine = null;
let screech = null;
let muted = localStorage.getItem('washukart.muted') === '1';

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
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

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
  return ctx ? {ctx, destination: master} : null;
}

/** @return {boolean} Whether sound is muted. */
export function isMuted() {
  return muted;
}

/** @return {boolean} Whether sound is now muted. */
export function toggleMute() {
  muted = !muted;
  localStorage.setItem('washukart.muted', muted ? '1' : '0');
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
  return muted;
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

/**
 * Plays a short effect.
 * @param {string} name countdown, go, pickup, boost, hit, bump, throw, finish, hop,
 *     land, tier, tick, rocket, lap, stall, trick, landed, bail, hype, grind or smash.
 */
export function play(name) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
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
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    src.connect(filter).connect(g).connect(master);
    src.start(t);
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
  } else if (name === 'hype') {
    tone(95, 0, 0.9, 'sawtooth', 0.2, 60);
    tone(142, 0.02, 0.8, 'sawtooth', 0.12, 80);
    noise(0.9, 250, 900, 0.3);
  }
}
