import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Air, GRADES, RETURN_TIME, SPINS, TAP_WINDOW, TWEAK_TIME, grade, score} from '../src/tricks.js';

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

test('a grab held long is tweaked, a spin and a flip make a cork, and tricking to the ground is late', () => {
  const air = new Air();
  air.start('superman');
  fly(air, TWEAK_TIME + 0.05, {held: true});
  fly(air, RETURN_TIME + 0.05);
  fly(air, 0.75 / SPINS.yaw.rate, {steer: 1});
  fly(air, 0.3);
  fly(air, 1.05 / SPINS.pitch.rate, {down: true});
  fly(air, 0.15);
  const {bailed, names} = air.land();
  assert.equal(bailed, false);
  assert.deepEqual(names, ['Tweaked Superman', 'Cork 360', 'Full']);
});

test('pressing again on the way back to the seat transfers into the next grab, and pays', () => {
  const air = new Air();
  air.start('handstand');
  fly(air, 0.3, {held: true});
  fly(air, RETURN_TIME / 2);
  assert.equal(air.start('superman'), true, 'mid-return');
  fly(air, 0.3, {held: true});
  fly(air, RETURN_TIME + 0.05);
  const {names, points} = air.land();
  assert.deepEqual(names, ['Handstand', 'Superman', 'Transfer']);
  assert.ok(points > score([{key: 'handstand', held: 0.3}, {key: 'superman', held: 0.3}], {}));
  assert.equal(grade(0), 0);
  assert.equal(grade(GRADES.at(-1)[0]), GRADES.length);
});

test('two quick taps spell a combo, but keys held at takeoff and slow taps do not', () => {
  const air = new Air();
  /** Presses a direction for a tenth of a second, with the gas held throughout. */
  const tap = (dir) => {
    air.track(['U', dir]);
    fly(air, 0.1);
    air.track(['U']);
    fly(air, 0.1);
  };
  // Holding up off the lip and tapping down once is no combo: a plain grab.
  air.track(['U']);
  fly(air, 0.3);
  air.track(['D']);
  assert.equal(air.combo(), null);

  air.reset();
  air.track(['U']);
  tap('L');
  tap('R');
  assert.equal(air.combo(), 'star', 'steer taps count with the gas held');
  assert.equal(air.combo(), null, 'spent once used');

  // Rolling straight from one direction to another counts as two taps.
  air.track(['D']);
  fly(air, 0.1);
  air.track(['U']);
  assert.equal(air.combo(), 'bigBang');

  tap('L');
  fly(air, 2 * TAP_WINDOW);
  tap('R');
  assert.equal(air.combo(), null, 'too slow');

  // The longest combo spelled wins: a whole turn of the stick.
  air.track([]);
  for (const dir of ['U', 'R', 'D', 'L']) {
    air.track([dir]);
    fly(air, 0.1);
    air.track([]);
    fly(air, 0.1);
  }
  assert.equal(air.combo(), 'supernova');
});

test('up flips backward only when pressed in the air, not the gas held off the lip', () => {
  const air = new Air();
  air.track(['U']);
  fly(air, 1);
  assert.equal(air.angle.back, 0);

  air.track([]);
  air.track(['U']);
  fly(air, 0.75 / SPINS.back.rate);
  air.track([]);
  fly(air, RETURN_TIME + 0.3);
  assert.deepEqual(air.land().names, ['Backflip']);
});
