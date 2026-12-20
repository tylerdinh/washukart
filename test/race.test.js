import assert from 'node:assert/strict';
import {test} from 'node:test';
import {advanceProgress, buildTrack, standings} from '../src/race.js';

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
