import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Cpu, Forecast, LEVELS, levelOut} from '../src/mudd-cpu.js';
import {BALL, GRAVITY, Match, STEP, idle, moveBall} from '../src/mudd-match.js';
import {GOAL, PITCH} from '../src/mudd-pitch.js';
import {mulberry32} from '../src/rng.js';

/** A match past its countdown, with the karts it needs. */
function underWay(options = {}) {
  const match = new Match({size: 1, seconds: 60, seed: 5, ...options});
  while (match.state.phase === 'kickoff') match.step(match.state.karts.map(idle));
  match.takeEvents();
  return match;
}

/** Plays a match on for some seconds with nobody pressing anything. */
function wait(match, seconds) {
  for (let t = 0; t < seconds; t += STEP) match.step(match.state.karts.map(idle));
}

/** Puts the karts in far corners, out of the ball's way. */
function clear({state}) {
  state.karts.forEach((k, i) => (k.p = [i ? 50 : -50, 0.55, i ? 34 : -34]));
}

test('however hard the ball is hit, it stays in the pitch, and never gains energy off a wall', () => {
  const rng = mulberry32(11);
  // Its spin counts too: a wall can turn one into the other.
  const energy = (b) => (b.vx ** 2 + b.vy ** 2 + b.vz ** 2 + 0.4 * BALL.radius ** 2 * (b.wx ** 2 + b.wy ** 2 + b.wz ** 2)) / 2 +
      GRAVITY * b.y;
  const between = (lo, hi) => lo + rng() * (hi - lo);
  for (let n = 0; n < 150; n++) {
    const b = {x: between(-60, 60), y: between(2, 17), z: between(-36, 36), vx: between(-70, 70), vy: between(-50, 50),
      vz: between(-70, 70), wx: 0, wy: 0, wz: 0};
    for (let t = 0; t < 4; t += STEP) {
      const before = energy(b);
      moveBall(b, STEP);
      // Being pushed back out of a wall can lift it a little.
      assert.ok(energy(b) < before + GRAVITY * 0.8, `gained ${energy(b) - before}`);
      assert.ok(Math.abs(b.x) < PITCH.length + GOAL.depth && Math.abs(b.z) < PITCH.width && b.y > 1.5 && b.y < PITCH.height);
    }
  }
});

test('however a kart comes down, landing never speeds it up or throws it back into the air', () => {
  const rng = mulberry32(23);
  const between = (lo, hi) => lo + rng() * (hi - lo);
  for (let n = 0; n < 120; n++) {
    const match = underWay();
    clear(match);
    // Out from under it, and short of the far wall: landing on the ball or driving up the boards is another matter.
    match.state.ball.z = 30;
    const k = match.state.karts[0];
    const [a, b] = [between(0, 6.28), between(0, 6.28)];
    Object.assign(k, {p: [-50, 4, 0], v: [between(0, 28), between(-18, 0), 0], w: [between(-5, 5), between(-5, 5), between(-5, 5)],
      f: [Math.cos(a), Math.sin(a), 0], u: [-Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b)], grounded: false});
    const flat = k.v[0];
    let landed = false;
    for (let t = 0; t < 3.6; t += STEP) {
      const falling = k.v[1];
      match.step(match.state.karts.map(idle));
      landed ||= k.v[1] > falling;
      if (landed) assert.ok(k.v[1] < 3.2, `thrown up at ${k.v[1]}`);
      assert.ok(Math.hypot(k.v[0], k.v[2]) < flat + 0.5, `went from ${flat} to ${Math.hypot(k.v[0], k.v[2])}`);
    }
    assert.ok(k.grounded && k.u[1] > 0.95, 'back on its wheels');
  }
});

test('a kart balanced on its roof in the air still brings its wheels round before it lands', () => {
  const match = underWay();
  clear(match);
  match.state.ball.z = 30;
  const k = match.state.karts[0];
  Object.assign(k, {p: [-30, 9, 0], v: [15, 0, 0], w: [0, 0, 0], f: [1, 0, 0], u: [0, -1, 0], grounded: false});
  while (!k.grounded) {
    match.step(match.state.karts.map((_, i) => (i ? idle() : {...idle(), ...levelOut(k)})));
    assert.equal(k.over, null, 'came down on its roof');
  }
});

test('a kart flown into a wall gets its wheels on it, whichever way up it hits, and gains no speed from it', () => {
  const rng = mulberry32(31);
  for (let n = 0; n < 150; n++) {
    const match = underWay();
    clear(match);
    match.state.ball.z = -30;
    const k = match.state.karts[0];
    const [turn, tilt, roll] = [rng() * 2 - 1, rng() * 2 - 1, rng() * 6.28];
    const f = [Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)];
    const level = [Math.cos(turn), 0, -Math.sin(turn)];
    const over = [f[1] * level[2], f[2] * level[0] - f[0] * level[2], -f[1] * level[0]];
    const u = [0, 1, 2].map((a) => over[a] * Math.cos(roll) + level[a] * Math.sin(roll));
    Object.assign(k, {p: [0, 11, 34], v: [rng() * 10, 0, 14 + rng() * 14], f, u, grounded: false, spare: false});
    let energy = Infinity;
    let caught = false;
    for (let t = 0; t < 1 && !k.grounded; t += STEP) {
      match.step(match.state.karts.map(idle));
      const now = (k.v[0] ** 2 + k.v[1] ** 2 + k.v[2] ** 2) / 2 + GRAVITY * k.p[1];
      if (k.wall && !caught) assert.ok(now < energy + 1, `gained ${now - energy}`);
      caught ||= Boolean(k.wall);
      energy = now;
    }
    assert.ok(k.grounded && k.u[2] < -0.3, `wheels never got to the wall, roof facing ${k.u}`);
  }
});

test('a kart driven into a goal goes up its curved back and out over its roof, without being stopped', () => {
  for (const [z, turn] of [[0, 0], [6, 0], [2, 0.38]]) {
    const match = underWay();
    clear(match);
    match.state.ball.z = 30;
    const k = match.state.karts[0];
    const f = [Math.cos(turn), 0, Math.sin(turn)];
    Object.assign(k, {p: [50, 0.55, z], v: f.map((a) => a * 18), f, u: [0, 1, 0]});
    let highest = 0;
    let left = false;
    for (let t = 0; t < 3 && !left; t += STEP) {
      match.step([{...idle(), throttle: 1}, idle()]);
      if (k.p[0] > PITCH.length) {
        assert.ok(Math.hypot(...k.v) > 12, `slowed to ${Math.hypot(...k.v)}`);
        highest = Math.max(highest, k.p[1]);
      }
      left = highest > GOAL.height - 1 && k.p[0] < PITCH.length;
    }
    assert.ok(left, `got ${highest} m up, and was left at ${k.p}`);
  }
});

test('a goal counts only once the whole ball is over the line, for the side attacking that end', () => {
  const match = underWay();
  clear(match);
  Object.assign(match.state.ball, {x: PITCH.length + BALL.radius - 0.2, y: BALL.radius, z: 0});
  match.step(match.state.karts.map(idle));
  assert.deepEqual(match.state.score, [0, 0]);
  match.state.ball.vx = 30;
  wait(match, 0.1);
  assert.deepEqual(match.state.score, [1, 0]);
  assert.equal(match.state.phase, 'goal');
});

test('at the end of the clock play goes on until the ball lands; level, it goes to overtime, where a goal wins', () => {
  const match = underWay();
  clear(match);
  const s = match.state;
  Object.assign(s, {clock: 0.05, live: true});
  Object.assign(s.ball, {y: 9, vy: 2});
  wait(match, 0.5);
  assert.equal(s.phase, 'play', 'still in the air');
  wait(match, 2);
  assert.ok(s.overtime);
  while (s.phase === 'kickoff') match.step(s.karts.map(idle));
  clear(match);
  Object.assign(s.ball, {x: -PITCH.length, vx: -40});
  wait(match, 0.3);
  assert.deepEqual(s.score, [0, 1]);
  match.endReplay();
  assert.equal(s.phase, 'over');
});

test('an equalizer after the clock runs out goes to overtime rather than ending the match', () => {
  const match = underWay();
  clear(match);
  const s = match.state;
  Object.assign(s, {clock: 0, live: true, score: [0, 1]});
  Object.assign(s.ball, {x: PITCH.length, y: 4, vx: 40});
  wait(match, 0.2);
  assert.deepEqual(s.score, [1, 1]);
  match.endReplay();
  assert.equal(s.phase, 'kickoff');
  assert.ok(s.overtime);
});

test('a ball its own side knocks in long after the other last touched it is an own goal', () => {
  const match = underWay({size: 2});
  const s = match.state;
  match.touched(s.karts[0], 0, 10, [0, 0, 0]);
  s.tick += 2 / STEP;
  match.touched(s.karts[2], 2, 10, [0, 0, 0]);
  match.score(0);
  assert.equal(s.goal.kart, 0, 'a shot that only glanced off a defender');
  s.tick += 3 / STEP;
  match.score(0);
  assert.equal(s.goal.kart, -1);
});

test('a pass still counts as an assist, and the goal as a shot, however many touches the scorer takes', () => {
  const match = underWay({size: 2});
  const s = match.state;
  Object.assign(s.ball, {x: PITCH.length - 4, z: 0, vx: 1});
  match.touched(s.karts[1], 1, 10, [0, 0, 0]);
  s.ball.vx = 40;
  for (let i = 0; i < 9; i++) match.touched(s.karts[0], 0, 10, [0, 0, 0]);
  match.score(0);
  assert.equal(s.goal.assist, 1);
  assert.equal(s.karts[0].stats.goals, 1);
  assert.equal(s.karts[0].stats.shots, 1);
});

test('a match picked up from a copy of its state plays out the same', () => {
  const script = (i) => ({...idle(), throttle: 1, steer: Math.sin(i / 70), boost: i % 300 < 150, jump: i % 170 < 12, pitch: -1});
  const play = (match) => {
    for (let i = 0; i < 2400; i++) match.step(match.state.karts.map((_, n) => script(i + n * 40)));
    return match.state;
  };
  const first = underWay({size: 2});
  const copy = new Match({size: 2, seconds: 60, seed: 0});
  copy.state = structuredClone(first.state);
  assert.deepEqual(play(copy), play(first));
});

test('a CPU player left alone with the ball nearly always scores, wherever it starts', () => {
  let scored = 0;
  const starts = 40;
  for (let n = 0; n < starts; n++) {
    const match = underWay({seconds: 60, seed: n + 1});
    match.state.karts[1].wrecked = Infinity;
    Object.assign(match.state.ball, {x: n % 2 ? 25 : -20, z: (n % 5 - 2) * 8});
    const [cpu, forecast] = [new Cpu(0, LEVELS.normal, n + 1), new Forecast()];
    for (let t = 0; t < 60 && match.state.phase === 'play'; t += STEP) match.step([cpu.play(match, forecast), idle()]);
    scored += match.state.score[0];
  }
  assert.ok(scored >= starts * 0.65, `scored from ${scored} of ${starts}`);
});
