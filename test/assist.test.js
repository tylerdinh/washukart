import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PATIENCE, Rescue, edgeNudge} from '../src/assist.js';
import {buildTrack} from '../src/race.js';

const DT = 1 / 120;
const fine = {x: 0, z: 0, speed: 20, trying: true, offCourse: 0, along: 1};

/** Runs a rescue for some seconds, the racer's state given for each moment. */
function watch(seconds, at) {
  const rescue = new Rescue();
  for (let t = 0; t < seconds; t += DT) {
    const why = rescue.update(DT, {...fine, ...at(t)});
    if (why) return [why, t];
  }
  return [null];
}

test('a kart rattling in place is stuck however fast it says it is, and one moving or parked is not', () => {
  const [why, when] = watch(5, (t) => ({x: Math.sin(t * 90), speed: 12}));
  assert.equal(why, 'stuck');
  assert.ok(Math.abs(when - PATIENCE.stuck) < 0.1);
  assert.deepEqual(watch(5, (t) => ({x: t * 4, speed: 4})), [null], 'slow, but getting somewhere');
  assert.deepEqual(watch(5, () => ({speed: 0, trying: false})), [null], 'parked');
});

test('a brief trip off course or spin around is left alone; a long one is not', () => {
  const moving = (t) => ({x: t * 20});
  assert.deepEqual(watch(9, (t) => ({...moving(t), offCourse: t % 3 < 2 ? 40 : 0})), [null]);
  assert.equal(watch(9, (t) => ({...moving(t), offCourse: 40}))[0], 'lost');
  assert.equal(watch(9, (t) => ({...moving(t), along: -1}))[0], 'turned');
});

test('the nudge steers back from either edge, leaves the middle alone, and never outdoes full steering', () => {
  const track = buildTrack([[0, 0], [400, 0], [400, 400], [0, 400]], 2);
  track.half = new Float32Array(track.count).fill(5);
  // Along the first side, heading +x, with +z to the right. Steering left is positive.
  const i = Array.from(track.x).findIndex((x, k) => x > 200 && Math.abs(track.tz[k]) < 0.05);
  const heading = Math.atan2(track.tz[i], track.tx[i]);
  const nudge = (off, turn = 0) => edgeNudge(track, i, {x: track.x[i], z: track.z[i] + off, heading: heading + turn, speed: 25});
  assert.ok(nudge(4.5) > 0.1, 'too far right: left');
  assert.ok(nudge(-4.5) < -0.1, 'too far left: right');
  assert.ok(Math.abs(nudge(0)) < 0.05);
  assert.ok(Math.abs(nudge(4.5, 0.9)) < 1, 'the player can overrule it');
  assert.equal(nudge(30), 0, 'off on their own');
});
