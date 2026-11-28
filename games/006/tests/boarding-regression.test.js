'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/ride.js');
const P = require('../js/passengers.js');
const dt = 1 / 60;

function until(s, predicate, seconds = 120) {
  for (let i = 0; i < seconds * 60 && !predicate(); i++) R.advance(s, dt);
  assert.ok(predicate(), 'reached the expected operating state');
}
function selectSpeed(s, target = 80) {
  while (s.target < target) R.command(s, 'faster');
}

test('automatic doors wait for a busy exchange after the five-second minimum', () => {
  const s = R.createRide();
  s.car.destinations = [P.CAPACITY, 0, 0, 0, 0];
  R.command(s, 'doors'); selectSpeed(s);
  R.advance(s, R.DOOR_TIME + R.DWELL_TIME);
  assert.equal(s.phase, 'dwell'); assert.equal(s.dwell, 0);
  assert.equal(s.door, 1); assert.equal(s.position, 0);
  assert.ok(s.car.destinations[0] > 0, 'the remaining alighters keep the doors open');
  until(s, () => s.phase === 'closing', 30);
  assert.equal(s.car.destinations[0], 0);
  assert.equal(s.car.call.alighted, P.CAPACITY);
  assert.equal(s.car.call.boarded, s.car.call.queue.length);
  assert.equal(s.car.call.crossing, null);
  assert.equal(P.load(s.car), s.car.call.queue.length);
  R.advance(s, R.DOOR_TIME);
  assert.equal(s.phase, 'ready'); assert.equal(s.door, 0); assert.equal(s.speed, 0);
  R.advance(s, dt);
  assert.equal(s.berth, null); assert.ok(s.speed > 0);
});

test('an empty exchange and a full carriage with a waiting queue both keep only the minimum dwell', () => {
  for (const full of [false, true]) {
    const s = R.createRide();
    if (full) s.car.destinations = [0, P.CAPACITY, 0, 0, 0];
    else { s.car.destinations.fill(0); s.car.call.queue = []; }
    R.command(s, 'doors'); selectSpeed(s);
    R.advance(s, R.DOOR_TIME + R.DWELL_TIME - dt);
    assert.equal(s.phase, 'dwell'); assert.equal(s.door, 1);
    R.advance(s, dt);
    assert.equal(s.phase, 'closing'); assert.equal(s.car.call.crossing, null);
    if (full) {
      assert.equal(P.load(s.car), P.CAPACITY);
      assert.equal(s.car.call.boarded, 0);
      assert.ok(s.car.call.queue.length > 0, 'people who cannot board do not hold the train forever');
    }
    R.advance(s, R.DOOR_TIME + dt);
    assert.equal(s.berth, null); assert.ok(s.speed > 0);
  }
});

test('an explicit early close finishes one crossing and reopening continues the same exchange', () => {
  const s = R.createRide();
  s.car.destinations = [12, 0, 0, 0, 0];
  const call = s.car.call;
  R.command(s, 'doors'); R.advance(s, R.DOOR_TIME + dt);
  assert.equal(call.crossing.boarding, false);
  R.command(s, 'doors'); R.advance(s, R.DOOR_TIME);
  assert.equal(s.phase, 'ready'); assert.equal(call.alighted, 1);
  assert.equal(s.car.destinations[0], 11); assert.equal(call.crossing, null);
  R.command(s, 'doors');
  until(s, () => s.phase === 'ready', 20);
  assert.equal(s.car.call, call);
  assert.equal(call.alighted, 12); assert.equal(s.car.destinations[0], 0);
  assert.equal(call.boarded, call.queue.length);
  assert.equal(P.load(s.car), call.queue.length);
});

test('ordinary generated passengers finish alighting before every automatic departure over five laps', () => {
  const s = R.createRide(); selectSpeed(s);
  let departures = 0;
  for (let i = 0; i < 1800 * 60 && departures < 25; i++) {
    const berth = s.berth;
    R.advance(s, dt);
    if (berth !== null && s.berth === null && s.sheet.count > 0) {
      departures++;
      assert.equal(s.car.destinations[berth], 0, 'no passenger misses station call ' + s.sheet.count);
      assert.equal(s.car.call.crossing, null);
      assert.ok(P.load(s.car) <= P.CAPACITY);
    }
  }
  assert.equal(departures, 25);
});

test('precision duty enables manual stops, and choosing assisted stops clears the incompatible duty', () => {
  const s = R.createRide();
  assert.equal(s.manual, false);
  assert.equal(R.selectDuty(s, 'mark'), '');
  assert.equal(s.manual, true); assert.equal(s.duty, 'mark');
  R.command(s, 'pause');
  assert.match(R.command(s, 'mode'), /Resume/);
  assert.deepEqual([s.manual, s.duty], [true, 'mark']);
  R.command(s, 'pause'); R.command(s, 'mode');
  assert.deepEqual([s.manual, s.duty], [false, 'free']);
  R.selectDuty(s, 'mark'); selectSpeed(s, 50); R.advance(s, dt);
  assert.match(R.command(s, 'mode'), /berthed/);
  assert.deepEqual([s.manual, s.duty], [true, 'mark']);
  until(s, () => R.brakeCue(s) === 'Brake now');
  R.command(s, 'brake'); until(s, () => s.berth === 1);
  assert.equal(s.sheet.entries[0].duty.card, 'mark');
  assert.equal(s.sheet.entries[0].duty.passed, true);
});
