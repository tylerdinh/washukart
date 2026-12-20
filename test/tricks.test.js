import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Air, RETURN_TIME, SPINS, score} from '../src/tricks.js';

/** Runs a jump's clock forward in small steps with the controls held. */
function fly(air, seconds, {held = false, steer = 0, down = false} = {}) {
  for (let t = 0; t < seconds; t += 0.01) air.update(0.01, held, steer, down);
}

test('a jump pays only landed square with the rider back in the seat', () => {
  const air = new Air();
  air.start('handstand');
  fly(air, 0.5, {held: true});
  assert.equal(air.land().bailed, true, 'still upside down');

  // A spin let go most of the way round carries on to a whole turn.
  air.start('handstand');
  fly(air, 0.5, {held: true});
  fly(air, 0.7 / SPINS.yaw.rate, {steer: 1});
  fly(air, RETURN_TIME + 0.3);
  const clean = air.land();
  assert.equal(clean.bailed, false);
  assert.deepEqual(clean.names, ['Handstand', '360']);

  // Let go early, it unwinds and scores nothing.
  fly(air, 0.2 / SPINS.yaw.rate, {steer: 1});
  fly(air, 0.3);
  assert.deepEqual(air.land(), {bailed: false, names: [], points: 0});

  fly(air, 0.5 / SPINS.pitch.rate, {down: true});
  assert.equal(air.land().bailed, true, 'upside down mid-flip');

  const once = score([{key: 'superman', held: 0}], {});
  assert.equal(score([{key: 'superman', held: 0}, {key: 'superman', held: 0}], {}), once * 1.5);
  assert.ok(score([{key: 'superman', held: 0}], {yaw: 1}) > once + SPINS.yaw.value);
});
