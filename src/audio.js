/**
 * @fileoverview Synthesized sound: an engine whose pitch follows speed, and
 * short effects. Browsers only allow audio after a tap or key press, so
 * start() is called from one.
 */

let ctx = null;
let master = null;
let engine = null;
let muted = localStorage.getItem('washukart.muted') === '1';

/** Starts audio; call from a user gesture. */
export function startAudio() {
  if (ctx) return;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  ctx = new Context();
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
  const rev = (speed - gear * 9) / 9;
  const f = 48 + gear * 10 + rev * 42;
  engine.low.frequency.setTargetAtTime(f, t, 0.05);
  engine.high.frequency.setTargetAtTime(f * 2.01, t, 0.05);
  engine.filter.frequency.setTargetAtTime(380 + speed * 30 + Math.max(0, throttle) * 300, t, 0.08);
  engine.gain.gain.setTargetAtTime(running ? 0.09 + Math.max(0, throttle) * 0.07 : 0, t, 0.1);
}

/**
 * Plays a short effect.
 * @param {string} name countdown, go, pickup, boost, hit, bump, finish.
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
}
