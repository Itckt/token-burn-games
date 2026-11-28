'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const J = require('../js/journey.js');
const R = require('../js/ride.js');
const C = require('../js/camera.js');
const S = require('../js/shuttle.js');
const dt = 1 / 60;

function until(ride, predicate, each = () => {}) {
  for (let i = 0; i < 60 * 480 && !predicate(); i++) { R.advance(ride, dt); each(); }
  assert.ok(predicate(), 'reached the expected point in the journey');
}
function drive(ride, target = 80) {
  while (ride.target < target) R.command(ride, 'faster');
}
function view(preset) {
  const camera = C.createCamera();
  C.setView(camera, preset); C.advance(camera, 5);
  return camera;
}

test('journey storage accepts only known keepsakes and a valid completed best score', () => {
  for (const corrupt of [null, false, 'broken', [], { best: Infinity }, { best: 501 }, { best: -1 }, { best: '450' }]) {
    const state = J.create(corrupt);
    assert.equal(state.best, 0); assert.equal(state.active, false); assert.equal(state.result, null);
  }
  const state = J.create({ best: 417, stamps: ['lion', 'kowloon', 'lion', '__proto__', null], score: 500, active: true });
  assert.equal(state.best, 417); assert.equal(state.score, 0); assert.equal(state.active, false);
  assert.deepEqual(state.stamps, ['kowloon', 'lion']);
  const saved = J.serialize(state);
  assert.deepEqual(saved, { version: 1, best: 417, stamps: ['kowloon', 'lion'] });
  saved.stamps.push('court'); assert.equal(state.stamps.length, 2);
});

test('a five-stop shift starts only at a station and preserves the current route and keepsakes', () => {
  const ride = R.createRide(), state = J.create({ best: 400, stamps: ['kowloon'] });
  R.command(ride, 'pause'); assert.match(J.start(state, ride), /繼續/); assert.equal(state.active, false);
  R.command(ride, 'pause'); drive(ride); R.advance(ride, dt);
  assert.match(J.start(state, ride), /月台/); assert.equal(state.active, false);
  until(ride, () => ride.sheet.count === 1);
  const at = ride.position;
  assert.equal(J.start(state, ride), '');
  assert.equal(state.startCount, 1); assert.equal(state.startStation, 1); assert.equal(ride.position, at);
  assert.equal(state.best, 400); assert.deepEqual(state.stamps, ['kowloon']);
  assert.equal(J.update(state, ride), null, 'earlier arrivals are not counted as a new challenge leg');
});

test('journey scoring gives readable timing, comfort and distance-scaled economy components', () => {
  const entry = { number: 1, from: 0, to: 1, seconds: 42, booked: 42,
    drawn: 1.8, returned: 0.6, quality: { peakBrake: 1.60, peakSide: 1.05 } };
  const perfect = J.scoreLeg(entry);
  assert.deepEqual(perfect.points, { timing: 40, comfort: 30, energy: 30 }); assert.equal(perfect.score, 100);
  assert.equal(perfect.energyGoal, 1.2);
  for (const seconds of [37, 47]) assert.equal(J.scoreLeg({ ...entry, seconds }).points.timing, 40);
  for (const seconds of [36, 48]) assert.equal(J.scoreLeg({ ...entry, seconds }).points.timing, 38);
  const rough = J.scoreLeg({ ...entry, seconds: 70, drawn: 4.2,
    quality: { peakBrake: 2.60, peakSide: 2.05 } });
  assert.deepEqual(rough.points, { timing: 0, comfort: 0, energy: 0 });
  const longer = J.scoreLeg({ ...entry, from: 2, to: 3, drawn: 528 / 360, returned: 0 });
  assert.equal(longer.points.energy, 30); assert.ok(longer.energyGoal > perfect.energyGoal);
  assert.equal(J.scoreLeg({ ...entry, quality: null }).points.comfort, 0);
  assert.equal(J.scoreLeg({ ...entry, drawn: NaN }).points.energy, 0);
});

test('a real coasting lap earns a completed score, ends at its origin and cannot auto-depart or count twice', () => {
  const ride = R.createRide(), state = J.create();
  assert.equal(J.start(state, ride), ''); drive(ride);
  const coasted = new Set(), events = [];
  until(ride, () => !state.active, () => {
    const event = J.update(state, ride); if (event) events.push(event);
    const from = ride.nextMark - R.legLength(ride.last);
    if (ride.berth === null && ride.position - from >= 100 && !coasted.has(ride.sheet.count)) {
      R.command(ride, 'coast'); coasted.add(ride.sheet.count);
    }
  });
  assert.equal(state.legs.length, 5); assert.equal(events.length, 5);
  assert.deepEqual(events.map(event => event.type), ['arrived', 'arrived', 'arrived', 'arrived', 'finished']);
  assert.equal(ride.berth, 0); assert.equal(ride.target, 0); assert.equal(state.result.endStation, state.startStation);
  assert.ok(state.score >= 450 && state.score <= 500, 'an attainable coasting strategy earns a gold result');
  assert.ok(state.result.netEnergy < 6); assert.equal(state.result.grade, '九龍金牌司機');
  assert.equal(state.result.newBest, true); assert.equal(state.best, state.score);
  const result = structuredClone(state.result);
  assert.equal(J.update(state, ride), null); R.advance(ride, 15);
  assert.equal(ride.berth, 0); assert.deepEqual(state.result, result);
  assert.equal(J.start(state, ride), ''); assert.equal(state.score, 0); assert.equal(state.result, null);
  assert.equal(state.best, result.score);
});

test('five-stop shifts can start elsewhere, and cancel preserves only the best score and stamps', () => {
  const ride = R.createRide(), state = J.create({ best: 500, stamps: ['court'] });
  drive(ride); until(ride, () => ride.sheet.count === 1);
  assert.equal(J.start(state, ride), '');
  until(ride, () => !state.active, () => J.update(state, ride));
  assert.equal(state.result.startStation, 1); assert.equal(state.result.endStation, 1);
  assert.equal(state.legs[0].number, 2); assert.equal(state.legs.at(-1).number, 6);
  assert.equal(state.result.newBest, false); assert.equal(state.best, 500);
  J.start(state, ride); J.cancel(state); R.advance(ride, 10);
  assert.equal(J.update(state, ride), null); assert.equal(state.score, 0); assert.equal(state.result, null);
  assert.equal(state.best, 500); assert.deepEqual(state.stamps, ['court']);
});

test('all five batched arrival records score once, in route order', () => {
  const ride = R.createRide(), state = J.create();
  J.start(state, ride); drive(ride); until(ride, () => ride.sheet.count === 5);
  const event = J.update(state, ride);
  assert.equal(event.type, 'finished'); assert.deepEqual(state.legs.map(leg => leg.number), [1, 2, 3, 4, 5]);
  assert.equal(J.update(state, ride), null); assert.equal(state.legs.length, 5);
});

test('station stamps require the actual view to settle and cannot be duplicated', () => {
  const ride = R.createRide(), state = J.create(), camera = C.createCamera();
  assert.equal(J.capture(state, ride, camera).ok, false);
  C.setView(camera, 'platform');
  assert.equal(J.capture(state, ride, camera).ok, false, 'a pending preset is not yet a view of the platform');
  C.advance(camera, 5);
  const first = J.capture(state, ride, camera);
  assert.equal(first.ok, true); assert.equal(first.id, 'kowloon');
  assert.equal(J.capture(state, ride, camera).ok, false); assert.equal(state.stamps.length, 1);
  ride.paused = true; ride.berth = 1; ride.position = R.STATIONS[1].at;
  assert.equal(J.capture(state, ride, camera).id, 'campus', 'a paused view can still collect a visible keepsake');
  assert.equal(J.capture(state, ride, { yaw: 2.28, pitch: 0, seat: 1 }).ok, false);
});

test('the court and ridge keepsakes use visible route windows, camera direction and lap-relative positions', () => {
  const ride = R.createRide(), state = J.create(), camera = view('front'); ride.berth = null;
  ride.position = 153 + 3 * R.LENGTH;
  assert.equal(J.capture(state, ride, view('left')).ok, false);
  assert.equal(J.capture(state, ride, { ...camera, pitch: -0.8 }).ok, false);
  assert.equal(J.capture(state, ride, camera).id, 'court');
  ride.position = 1560 + 11 * R.LENGTH;
  assert.equal(J.capture(state, ride, view('platform')).ok, false);
  assert.equal(J.capture(state, ride, camera).id, 'lion');
  assert.deepEqual(state.stamps, ['court', 'lion']);
});

test('the court stamp follows the landmark bearing as the train passes, rather than a broad right-facing preset', () => {
  const ride = R.createRide(); ride.berth = null;
  const camera = view('front');
  ride.position = 128;
  assert.equal(J.capture(J.create(), ride, { ...camera, yaw: 1.35 }).ok, false,
    'at 128 m the court is almost straight ahead, outside a camera turned too far right');
  // Approximate bearings from the geometry sight-line review, independent of
  // the collection code. The court moves from ahead to alongside the cab.
  for (const [at, yaw] of [[128, 0.11], [153, 0.25], [170, 0.57], [180, 1.06]]) {
    for (const lap of [0, 7]) {
      ride.position = at + lap * R.LENGTH;
      assert.equal(J.capture(J.create(), ride, { ...camera, yaw }).id, 'court');
      assert.equal(J.capture(J.create(), ride, { ...camera, yaw: yaw - 1.0 }).ok, false,
        'looking away from the court does not earn a stamp');
      assert.equal(J.capture(J.create(), ride, { ...camera, yaw, pitch: 0.6 }).ok, false,
        'looking above the court does not earn a stamp');
    }
  }
  ride.position = 180;
  assert.equal(J.capture(J.create(), ride, camera).ok, false,
    'near the end of the collection window the driver must turn right to keep the court in view');
});

test('the passing-shuttle stamp needs a nearby real car in the left view, rather than merely a viaduct', () => {
  const ride = R.createRide(), state = J.create(), camera = view('left');
  ride.berth = null; ride.position = 153;
  assert.equal(J.capture(state, ride, camera, []).ok, false);
  assert.equal(J.capture(state, ride, camera, [{ at: ride.position + 80 }]).ok, false);
  let traffic = [];
  for (let t = 0; t < S.HEADWAY; t += 0.05) {
    const candidates = S.carsAt(ride.position, t);
    if (candidates.some(car => Math.abs(car.at - ride.position) <= 12)) { traffic = candidates; break; }
  }
  assert.ok(traffic.length > 0);
  const found = J.opportunity(state, ride, camera, traffic);
  assert.equal(found.id, 'shuttle'); assert.equal(found.ready, true);
  assert.equal(J.capture(state, ride, camera, traffic).id, 'shuttle');
  assert.equal(J.capture(state, ride, camera, traffic).ok, false);
});

test('completing the stamp collection survives a new session without storing the train state', () => {
  const state = J.create({ stamps: ['kowloon', 'court', 'campus', 'shuttle'] });
  const ride = R.createRide(); ride.berth = null; ride.position = 1600;
  const last = J.capture(state, ride, view('front'));
  assert.equal(last.id, 'lion'); assert.equal(last.complete, true);
  const restored = J.create(J.serialize(state));
  assert.equal(restored.stamps.length, 5); assert.equal(restored.active, false);
  const done = J.opportunity(restored, ride, view('front'));
  assert.equal(done.id, null); assert.equal(done.ready, false); assert.match(done.title, /齊晒/);
  assert.equal(J.capture(restored, ride, view('front')).ok, false);
});
