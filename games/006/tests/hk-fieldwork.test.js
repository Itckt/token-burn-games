'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../js/hk-fieldwork.js');
const G = require('../js/hk-geography.js');
const E = require('../js/hk-environment.js');
const D = require('../js/daylight.js');

test('fieldwork clues refer to real bundled features in the stated geographic order', () => {
  const [station, campus, lokfu, track] = F.TASKS.map(task => G.getPOI(task.poi));
  assert.ok(station && campus && lokfu && track);
  assert.equal(station.source.featureId, 'node/1634974083');
  assert.ok(G.distance(station.position, campus.position) > 650 && G.distance(station.position, campus.position) < 700);
  assert.equal(G.direction(campus.position, lokfu.position), '東');
  assert.ok(G.bearing(campus.position, lokfu.position) > 65 && G.bearing(campus.position, lokfu.position) < 75);
  assert.ok(track.position[1] < campus.position[1]);
  assert.equal(track.trackLength, 400); assert.equal(track.trackLanes, 8);
  assert.equal(campus.levels, 13); assert.equal(campus.height, 63.7);
  assert.ok(Math.abs(campus.topHeight - campus.baseHeight - campus.height) < 1e-9);
});

test('four correct observations complete one field trip, while wrong and missing picks preserve progress', () => {
  const state = F.create();
  assert.equal(F.observe(state, F.TASKS[0].poi).ok, false);
  F.start(state);
  assert.equal(F.observe(state, null).ok, false); assert.equal(state.attempts, 0);
  assert.equal(F.observe(state, 'not-a-real-place').ok, false); assert.equal(state.step, 0);
  for (const [i, task] of F.TASKS.entries()) {
    assert.equal(F.current(state).id, task.id);
    if (i) {
      const before = state.notes.slice();
      assert.equal(F.observe(state, F.TASKS[i - 1].poi).ok, false);
      assert.deepEqual(state.notes, before); assert.equal(state.step, i);
    }
    const result = F.observe(state, task.poi);
    assert.equal(result.ok, true); assert.equal(result.finished, i === F.TASKS.length - 1);
    assert.equal(state.notes.length, i + 1);
  }
  assert.equal(state.active, false); assert.equal(state.completed, true);
  assert.equal(F.current(state), null);
  assert.equal(F.observe(state, F.TASKS.at(-1).poi).ok, false);
});

test('replay and storage restore keep unique earned notes without restoring an unfinished trip', () => {
  const state = F.create({ notes: ['campus','campus','untrusted',null,'interchange'], completed: false });
  assert.deepEqual(state.notes, ['campus','interchange']);
  F.start(state); F.observe(state, F.TASKS[0].poi); F.cancel(state);
  assert.equal(state.notes.length, 2); assert.equal(state.active, false);
  F.start(state);
  for (const task of F.TASKS) F.observe(state, task.poi);
  const saved = F.serialize(state), restored = F.create(saved);
  assert.equal(saved.version, 1); assert.equal(restored.completed, true);
  assert.equal(restored.active, false); assert.equal(restored.step, 0);
  assert.equal(restored.notes.length, 4);
  F.start(restored); assert.equal(restored.step, 0); assert.equal(restored.attempts, 0);
  for (const task of F.TASKS) F.observe(restored, task.poi);
  assert.equal(restored.notes.length, 4);
  assert.deepEqual(F.create({ notes: 'invalid' }).notes, []);
});

test('the cab can opt into real Hong Kong light and return to its unchanged original shifts', () => {
  const clock = D.createClock(), original = D.sunlight(clock);
  const applied = D.setHongKong(clock, 'november', 17 * 60 + 38);
  assert.equal(D.clockLabel(clock), '17:38');
  assert.equal(clock.hongKong.date, '2026-11-26');
  assert.deepEqual(D.sunlight(clock), applied.cabSun);
  assert.notDeepEqual(D.sunlight(clock), original);
  D.nextShift(clock);
  assert.equal(clock.hongKong, undefined); assert.equal(D.clockLabel(clock), '23:58');
  assert.deepEqual(D.sunlight(clock), [0, 0, ...D.sunlight(clock).slice(2)]);
});

test('Hong Kong cab midnight changes the civil date and month without depending on device timezone', () => {
  const clock = D.createClock();
  D.setHongKong(clock, 'november', 1439);
  for (let i = 0; i < 600; i++) D.advance(clock);
  assert.equal(clock.hongKong.date, '2026-11-27'); assert.equal(D.clockLabel(clock), '00:00');
  assert.equal(E.sample('november', clock.tick / 600, clock.hongKong.date).events.kind, 'approximation');
  clock.hongKong.date = '2026-11-30'; clock.tick = 1440 * 600 - 1;
  D.advance(clock);
  const sample = E.sample('november', clock.tick / 600, clock.hongKong.date);
  assert.equal(sample.date, '2026-12-01'); assert.equal(sample.normal.month, 12);
  assert.ok(D.sunlight(clock).every(Number.isFinite));
});
