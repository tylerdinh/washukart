import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {SKY_CIRCUIT, advanceProgress, buildTrack, elevation, fallBack, finished, fitProfile, profileLength, skywayProfile,
  standings} from '../src/race.js';

// A 400 m square loop, sampled every 2 m, running clockwise from (0, 0).
const track = buildTrack([[0, 0], [100, 0], [100, 100], [0, 100]], 2);

test('progress counts laps forward and back over the line, but not shortcuts', () => {
  const p = {index: track.count - 3, lap: 0};
  advanceProgress(track, p, track.x[2], track.z[2]);
  assert.deepEqual(p, {index: 2, lap: 1});

  advanceProgress(track, p, track.x[track.count - 2], track.z[track.count - 2]);
  assert.deepEqual(p, {index: track.count - 2, lap: 0}, 'backing over the line takes the lap away');

  // Cutting across the middle of the loop to its far side counts for nothing.
  const far = Math.floor(track.count / 2);
  advanceProgress(track, p, track.x[far], track.z[far]);
  assert.deepEqual(p, {index: track.count - 2, lap: 0});
});

test('finishers rank by time, everyone else by distance covered', () => {
  const racer = (name, lap, index, finishTime = null) => ({name, progress: {lap, index}, finishTime});
  const order = standings([
    racer('behind', 1, 10), racer('slow finish', 2, 0, 95), racer('ahead', 1, 50), racer('fast finish', 2, 0, 90),
  ], track).map((r) => r.name);
  assert.deepEqual(order, ['fast finish', 'slow finish', 'ahead', 'behind']);
});

test('a shortcut across a corner carries progress to where it rejoins, lap and all', () => {
  // From the middle of the last side, across the start corner, to the middle of the first.
  const from = track.count - 25;
  const to = 25;
  const cut = {...track, shortcuts: [{from, to, ax: track.x[from], az: track.z[from], bx: track.x[to], bz: track.z[to]}]};
  const p = {index: from, lap: 0};
  let last = -1;
  // In steps shorter than a sample, as karts take, so progress often stands still.
  const steps = 400;
  for (let k = 1; k <= steps; k++) {
    const x = track.x[from] + (track.x[to] - track.x[from]) * k / steps;
    const z = track.z[from] + (track.z[to] - track.z[from]) * k / steps;
    assert.ok(advanceProgress(cut, p, x, z) < 1, 'a racer on the shortcut is never off course');
    const covered = p.lap * track.count + p.index;
    assert.ok(covered >= last, 'progress never goes backward along the shortcut');
    last = covered;
  }
  assert.deepEqual(p, {index: to, lap: 1});
});

test('a one-way course ends at its finish, with no way to win by going backward', () => {
  const run = {...buildTrack([[0, 0], [100, 0], [200, 50]], 2, true), finish: 90};
  assert.ok(Math.hypot(run.x.at(-1) - 200, run.z.at(-1) - 50) < 0.01, 'it runs to its last point');
  const p = {index: 3, lap: 0};
  advanceProgress(run, p, run.x[0] - 5, run.z[0]);
  assert.deepEqual(p, {index: 0, lap: 0}, 'backing off the start is no lap, back or forward');
  p.index = 89;
  assert.equal(finished(p, run, 1), false);
  advanceProgress(run, p, run.x[92], run.z[92]);
  assert.equal(finished(p, run, 1), true);
  p.index = run.count - 2;
  advanceProgress(run, p, run.x.at(-1), run.z.at(-1));
  assert.deepEqual(p, {index: run.count - 1, lap: 0}, 'and it stops at its end');
});

test('neither sky road puts a wall in front of a kart, and each has room for all its pieces', () => {
  const run = buildTrack(SKY_CIRCUIT.points, 2, true);
  const sky = SKY_CIRCUIT.profile;
  assert.ok(profileLength(sky) < SKY_CIRCUIT.finish && SKY_CIRCUIT.finish < run.count - 40, 'it lands, finishes, then pulls up');
  const {points, step, clearance, at} = JSON.parse(readFileSync(new URL('../src/route.json', import.meta.url), 'utf8'));
  assert.equal(clearance.length, buildTrack(points, step).count, 'route.json is in step with the route');
  const skyway = skywayProfile(at);
  assert.equal(profileLength(skyway), at.poolIn - at.liftOff);
  assert.ok(skyway.every(([length]) => length > 0));
  const cut = SKY_CIRCUIT.cut;
  const across = Math.hypot(run.x[cut.to] - run.x[cut.from], run.z[cut.to] - run.z[cut.from]);
  const cutProfile = fitProfile(cut.profile, Math.round(across / run.step));
  for (const profile of [skyway, sky, cutProfile]) climbsOnlyByRamps(profile);
  // The cut meets the deck at the height of the deck at each end.
  assert.ok(Math.abs(elevation(cutProfile, 0) - elevation(sky, cut.from)) < 0.1);
  assert.ok(Math.abs(elevation(cutProfile, profileLength(cutProfile) - 1e-6) - elevation(sky, cut.to)) < 0.3);
  assert.equal(elevation(skyway, profileLength(skyway) + 1), 0);
});

/** Walks a profile, failing on any step up, or a gap whose far side isn't below its lip. */
function climbsOnlyByRamps(profile) {
  const length = profileLength(profile);
  const ds = 0.01;
  let last = elevation(profile, 0);
  let lip = 0;
  for (let s = 0; s < length; s += ds) {
    const h = elevation(profile, s);
    if (h == null) {
      if (last != null) lip = last;
    } else if (last == null) {
      assert.ok(h < lip - 1, `landing at ${s.toFixed(2)} is ${h.toFixed(2)}, lip was ${lip.toFixed(2)}`);
    } else {
      // At most a steep ramp's rise per 2 m sample; never a step up.
      assert.ok(h - last <= 0.5 * 2 * ds + 1e-9, `step up at ${s.toFixed(2)}`);
    }
    last = h;
  }
}

test('a racer who falls off a deck goes back short of where they left it, and never over a gap they had cleared', () => {
  const deck = [[40, 5, 5, 'line'], [20, 0, 0, 'gap'], [40, 5, 5, 'line']];
  assert.equal(fallBack(deck, 30, 14), 16, 'over the side: back a way');
  assert.equal(fallBack(deck, 50, 14), 61, 'down the gap: just past it');
  assert.equal(fallBack(deck, 66, 14), 60, 'soon after the gap: no farther back than its far edge');
  assert.equal(fallBack(deck, 5, 14), 0, 'soon after the start: no farther back than that');
});
