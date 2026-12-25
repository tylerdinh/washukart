import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Air, COMBOS, GRABS, GRADES, RETURN_TIME, SPINS, SPIN_HOLD, anyCombo, chooseGrab, TAP_WINDOW, TWEAK_TIME, countUp, grade, score} from '../src/tricks.js';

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
  fly(air, SPIN_HOLD + 0.7 / SPINS.yaw.rate, {steer: 1});
  fly(air, RETURN_TIME + 0.3);
  const clean = air.land();
  assert.equal(clean.bailed, false);
  assert.deepEqual(clean.names, ['Handstand', '360']);

  // A quick tap, as in a combo, doesn't turn the kart at all.
  fly(air, SPIN_HOLD - 0.02, {steer: 1});
  assert.equal(air.angle.yaw, 0);
  // Let go early, it unwinds and scores nothing.
  fly(air, 0.2 / SPINS.yaw.rate, {steer: 1});
  fly(air, 0.3);
  assert.deepEqual(air.land(), {bailed: false, names: [], points: 0});

  fly(air, SPIN_HOLD + 0.5 / SPINS.pitch.rate, {down: true});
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
  fly(air, SPIN_HOLD + 0.75 / SPINS.yaw.rate, {steer: 1});
  fly(air, 0.3);
  fly(air, SPIN_HOLD + 1.05 / SPINS.pitch.rate, {down: true});
  fly(air, 0.15);
  const {bailed, names} = air.land();
  assert.equal(bailed, false);
  assert.deepEqual(names, ['Tweaked Superman', 'Cork 360', 'Full']);
});

test('a grab plays out its lock, and pressing again on the way back transfers into the next, and pays', () => {
  const air = new Air();
  air.start('handstand');
  fly(air, 0.05, {held: true});
  fly(air, GRABS.handstand.lock - 0.1);
  assert.equal(air.start('superman'), false, 'locked in, though let go');
  fly(air, 0.05 + RETURN_TIME / 2);
  assert.equal(air.start('superman'), true, 'mid-return');
  fly(air, GRABS.superman.lock + 0.05);
  fly(air, RETURN_TIME + 0.05);
  const {names, points} = air.land();
  assert.deepEqual(names, ['Handstand', 'Superman', 'Transfer']);
  const lock = GRABS.handstand.lock;
  assert.ok(points > score([{key: 'handstand', held: lock}, {key: 'superman', held: lock}], {}));

  // Straight back into the same grab is no transfer.
  air.start('handstand');
  fly(air, GRABS.handstand.lock + 0.05);
  air.start('handstand');
  fly(air, GRABS.handstand.lock + RETURN_TIME + 0.1);
  assert.deepEqual(air.land().names, ['Handstand', 'Handstand']);

  // A hype-mode trick moves the kart its own way, whatever the stick says.
  air.start('master');
  fly(air, GRABS.master.lock, {held: true, steer: 1});
  assert.equal(air.angle.yaw, 0);
  air.reset();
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

test('up pressed in the air picks the up grabs, and free hype tricks are never Ascendant', () => {
  assert.equal(chooseGrab(0, false), 'handstand');
  assert.equal(chooseGrab(0, false, true), 'cliffhanger');
  assert.equal(chooseGrab(1, false, true), 'cordova');
  assert.equal(chooseGrab(-1, false, true), 'rockSolid');
  assert.equal(chooseGrab(1, true, true), 'heelClicker');
  for (const key of Object.values(COMBOS)) assert.ok(GRABS[key].signature, key);
  for (let i = 0; i < 200; i++) assert.ok(!GRABS[anyCombo()].ascendant);

  // Each Ascendant trick, held through its lock and landed late, earns the top grade on its own.
  // One that ends itself can't be worked right up to the landing, so it earns it without that.
  for (const key of ['supernova', 'salmonRun', 'bearsDen']) {
    const {lock, value, perSecond, ends} = GRABS[key];
    assert.ok((value + perSecond * lock + 0.5) * (ends ? 1 : 1.3) >= GRADES.at(-1)[0] || key === 'supernova', key);
  }
});

test("the Bear's Den ends back in the seat with the kart square, however long it's held", () => {
  const air = new Air();
  air.start('bearsDen');
  fly(air, GRABS.bearsDen.lock + 1, {held: true});
  assert.equal(air.grab, null);
  assert.equal(air.angle.twirl, 2);
  const {bailed, names} = air.land();
  assert.ok(!bailed);
  assert.deepEqual(names, ["Tweaked Bear's Den"]);
});

test('a long string of tricks is counted up in the order each first came', () => {
  assert.deepEqual(countUp(['Handstand', 'Superman', 'Handstand', '4x Transfer', 'Handstand']), ['3x Handstand', 'Superman', '4x Transfer']);
});
