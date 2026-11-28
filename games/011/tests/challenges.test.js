"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const challenges = require("../js/challenges");
const storm = require("../js/storm");
const field = require("../js/field");

function snapshot(session) {
  return { ...storm.makeState(), ...challenges.setup(session).pose, playing: false };
}

// Locate a strong echo independently with seeded samples, then refine around
// that sample. Tests do not depend on the implementation's polar grid choices.
function findWetPoint(state, range) {
  const random = storm.randomSource(0x19ab04), current = storm.readings(state.strength, state.time);
  let best = { point: null, rain: -1 };
  function consider(point) {
    const km = Math.hypot(point.x, point.z) * field.KM_PER_UNIT;
    if (km < range.min || km > range.max) return;
    const rain = field.sampleMetric(state, point, "rain", current);
    if (rain > best.rain) best = { point, rain };
  }
  for (let i = 0; i < 14000; i++) {
    const radius = (range.min + random() * (range.max - range.min)) / field.KM_PER_UNIT;
    const angle = random() * Math.PI * 2;
    consider({ x: radius * Math.cos(angle), z: radius * Math.sin(angle) });
  }
  for (const size of [0.1, 0.03, 0.01]) {
    const origin = best.point;
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
      consider({ x: origin.x + x * size, z: origin.z + z * size });
    }
  }
  return best.point;
}

test("training evaluates real eye, eyewall and rainband observations and advances only after feedback", () => {
  const session = challenges.create("training");
  assert.equal(session.remaining, null);
  const first = snapshot(session);
  const missed = challenges.submit(session, first, { x: 6, z: 0 });
  assert.equal(missed.accepted, true); assert.equal(missed.passed, false);
  assert.equal(session.status, "active"); assert.equal(session.results.length, 0);
  assert.equal(challenges.advance(session), false);
  assert.match(missed.message, /60\.0 km/);
  const records = [];
  for (const [round, name] of ["eye", "wall", "band"].entries()) {
    assert.equal(session.round, round);
    const state = snapshot(session), before = structuredClone(state);
    const point = field.preset(name, state), pointBefore = { ...point };
    const result = challenges.submit(session, state, point);
    assert.equal(result.passed, true); assert.equal(result.advanceable, true);
    if (round === 0) assert.equal(result.points, 100, "training retries must not deduct points");
    assert.deepEqual(result.local, field.sample(state, point));
    assert.ok(result.points >= 50 && result.points <= 100);
    assert.equal(session.status, "feedback");
    const score = session.score;
    assert.equal(challenges.submit(session, state, point).accepted, false);
    assert.equal(session.score, score); assert.equal(session.results.length, round + 1);
    assert.deepEqual(state, before); assert.deepEqual(point, pointBefore);
    records.push(result.local);
    assert.equal(challenges.advance(session), true);
  }
  assert.ok(records[0].wind < records[1].wind / 10);
  assert.ok(records[0].pressure < records[1].pressure);
  assert.ok(records[2].km >= 45 && records[2].rain > 0);
  assert.equal(session.status, "complete"); assert.equal(challenges.setup(session), null);
  assert.equal(challenges.advance(session), false);
  const summary = challenges.summary(session);
  assert.equal(summary.completed, 3); assert.equal(summary.finished, true);
  assert.ok(summary.total <= summary.maxScore);
});

test("missing probes, nonfinite points and changed snapshots cannot earn points or reset the timer", () => {
  for (const mode of ["training", "rain"]) {
    const session = challenges.create(mode), state = snapshot(session);
    challenges.tick(session, 7.25);
    const remaining = session.remaining;
    for (const point of [null, {}, { x: NaN, z: 0 }, { x: 0, z: Infinity }, { x: "0", z: 0 }, { x: 12.1, z: 0 }]) {
      const result = challenges.submit(session, state, point);
      assert.equal(result.accepted, false); assert.equal(result.code, "invalid-point");
    }
    const point = field.preset("eye", state);
    for (const key of ["time", "signal", "strength", "phase", "rainTravel"]) {
      for (const value of [state[key] + 0.1, NaN, Infinity, undefined]) {
        const result = challenges.submit(session, { ...state, [key]: value }, point);
        assert.equal(result.accepted, false); assert.equal(result.code, "state-changed");
      }
    }
    assert.equal(session.attempts, 0); assert.equal(session.score, 0);
    assert.equal(session.results.length, 0); assert.equal(session.remaining, remaining);
  }
});

test("training thresholds require the intended region even when another region has stronger rain", () => {
  const session = challenges.create();
  let state = snapshot(session);
  assert.equal(challenges.submit(session, state, { x: 0.6001, z: 0 }).passed, false);
  assert.equal(challenges.submit(session, state, { x: 0.6, z: 0 }).passed, true);
  challenges.advance(session); state = snapshot(session);
  assert.equal(challenges.submit(session, state, { x: 0, z: 0 }).passed, false);
  assert.equal(challenges.submit(session, state, field.preset("band", state)).passed, false);
  assert.equal(challenges.submit(session, state, field.preset("wall", state)).passed, true);
  challenges.advance(session); state = snapshot(session);
  assert.equal(challenges.submit(session, state, field.preset("wall", state)).passed, false);
  const band = field.preset("band", state);
  assert.equal(challenges.submit(session, state, band).passed, true);
});

test("rain rounds use distinct frozen snapshots and reward an accurate allowed placement over a dry one", () => {
  const session = challenges.create("rain"), times = [];
  for (let round = 0; round < 3; round++) {
    const task = challenges.setup(session), state = snapshot(session);
    times.push(state.time);
    challenges.tick(session, 4);
    const remaining = session.remaining;
    const outside = challenges.submit(session, state, { x: 0, z: 0 });
    assert.equal(outside.advanceable, false); assert.equal(session.status, "active");
    assert.equal(outside.code, "outside-annulus"); assert.equal(session.remaining, remaining);
    const point = findWetPoint(state, task.range);
    const result = challenges.submit(session, state, point);
    assert.equal(result.code, "scored"); assert.equal(result.advanceable, true);
    assert.equal(result.passed, true); assert.ok(result.points >= 85 && result.points <= 100);
    assert.ok(result.local.km >= task.range.min && result.local.km <= task.range.max);
    assert.equal(session.results.length, round + 1);
    challenges.tick(session, 100);
    assert.equal(session.remaining, remaining, "reading feedback must not consume playing time");
    challenges.advance(session);
  }
  assert.equal(new Set(times).size, 3);
  assert.equal(session.status, "complete");
  assert.equal(challenges.summary(session).badge, "金章觀測員");
  assert.equal(challenges.summary(session).completed, 3);

  const weak = challenges.create("rain"), task = challenges.setup(weak), state = snapshot(weak);
  let dry = null;
  for (let angle = 0; angle < 360; angle++) {
    const r = (task.range.min + task.range.max) / 20;
    const point = { x: r * Math.cos(angle), z: r * Math.sin(angle) };
    if (field.sample(state, point).rain < 0.1) { dry = point; break; }
  }
  assert.ok(dry);
  const result = challenges.submit(weak, state, dry);
  assert.equal(result.advanceable, true, "a legal low-scoring station is still a completed attempt");
  assert.equal(result.passed, false); assert.ok(result.points <= 11);
  assert.equal(challenges.advance(weak), true); assert.equal(weak.round, 1);
});

test("the active clock is independent of simulation speed and freezes for pause, feedback and invalid deltas", () => {
  const one = challenges.create("rain"), fragmented = challenges.create("rain");
  for (const delta of [NaN, Infinity, -20, 0]) assert.equal(challenges.tick(one, delta), false);
  assert.equal(one.remaining, 60);
  challenges.tick(one, 30, false); assert.equal(one.remaining, 60);
  challenges.tick(one, 29.5);
  for (let frame = 0; frame < 1770; frame++) challenges.tick(fragmented, 1 / 60);
  assert.ok(Math.abs(fragmented.remaining - one.remaining) < 1e-8);
  assert.equal(challenges.tick(one, 30.5), true);
  assert.equal(challenges.tick(fragmented, 30.5), true);
  for (const session of [one, fragmented]) {
    assert.equal(session.status, "expired"); assert.equal(session.remaining, 0);
    assert.equal(challenges.setup(session), null);
    assert.equal(challenges.tick(session, 1), false);
    assert.equal(challenges.advance(session), false);
    assert.equal(challenges.summary(session).finished, false);
    assert.equal(challenges.summary(session).completed, 0);
  }
  const training = challenges.create();
  challenges.tick(training, 6000); assert.equal(training.status, "active");
  assert.equal(training.elapsed, 0);
});

test("time running out preserves actual completed stations without granting unfinished rounds", () => {
  const session = challenges.create("rain"), state = snapshot(session);
  const point = findWetPoint(state, challenges.setup(session).range);
  challenges.submit(session, state, point); challenges.advance(session);
  const score = session.score;
  challenges.tick(session, 500);
  const summary = challenges.summary(session);
  assert.equal(summary.status, "expired"); assert.equal(summary.total, score);
  assert.equal(summary.completed, 1); assert.equal(summary.finished, false);
  assert.equal(summary.badge, "繼續觀測"); assert.equal(summary.remaining, 0);
  assert.match(summary.description, /1／3/);
  assert.equal(challenges.submit(session, state, point).accepted, false);
  assert.equal(session.score, score);
});

test("new sessions, setups and result summaries do not leak mutable state between replays", () => {
  const session = challenges.create(), another = challenges.create();
  const setup = challenges.setup(session), state = snapshot(session);
  setup.pose.phase = 123; setup.point.x = 123;
  assert.notEqual(challenges.setup(session).pose.phase, 123);
  assert.notEqual(challenges.setup(another).point.x, 123);
  challenges.submit(session, state, { x: 0, z: 0 });
  const summary = challenges.summary(session);
  summary.results[0].point.x = 100;
  summary.results[0].local.wind = -100;
  assert.equal(session.results[0].point.x, 0);
  assert.ok(session.results[0].local.wind > 0);
  assert.equal(another.score, 0); assert.deepEqual(another.results, []);
  assert.throws(() => challenges.create("unknown"), RangeError);
});

test("the challenge module also loads as offline classic scripts without Node or network APIs", () => {
  const context = vm.createContext({});
  for (const file of ["math", "lighting", "storm", "field", "lifecycle", "challenges"]) {
    vm.runInContext(readFileSync(join(__dirname, "../js", file + ".js"), "utf8"), context, { filename: file + ".js" });
  }
  assert.equal(context.Isobar.challenges.LIMIT_SECONDS, 60);
  const session = context.Isobar.challenges.create("training");
  const pose = context.Isobar.challenges.setup(session).pose;
  const result = context.Isobar.challenges.submit(session, pose, { x: 0, z: 0 });
  assert.equal(result.passed, true); assert.equal(result.points, 100);
});
