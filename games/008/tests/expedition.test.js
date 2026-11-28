"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../js/terrain");
const M = require("../js/math");
const E = require("../js/expedition");

const near = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) <= tolerance, a + " differs from " + b);
function course(key = "test-passport") {
  return { key, gates: [
    { center: [0, 20, 0] }, { center: [0, 35, -80] }, { center: [70, 55, -180] }
  ], launch: { position: [0, 20, 65], yaw: 0, pitch: 0 } };
}
function finish(run) {
  while (!run.finished) {
    assert.equal(E.advance(run, run.course.gates[run.collected].center, 0, E.HOLD_SECONDS), true);
  }
  return run;
}
function memoryStorage() {
  const entries = new Map();
  let writes = 0;
  return { entries, get writes() { return writes; },
    getItem: key => entries.get(key) ?? null,
    setItem(key, value) { entries.set(key, value); writes++; } };
}

test("every seeded landscape produces three distinct ordered stations above the playable ground", () => {
  for (const preset of Object.keys(T.PRESETS)) {
    const world = T.createWorld("山海同行🌿", preset), grid = T.buildGrid(world, 36);
    const a = E.buildCourse(world, grid, 4, "fresh"), b = E.buildCourse(world, grid, 4, "fresh");
    assert.deepEqual(a, b);
    assert.equal(a.gates.length, 3);
    assert.equal(new Set(a.gates.map(gate => gate.name)).size, 3);
    let previousZ = a.launch.position[2];
    for (const gate of a.gates) {
      const [x, y, z] = gate.center;
      assert.ok(gate.center.every(Number.isFinite));
      assert.ok(Math.abs(x) < T.HALF && Math.abs(z) < T.HALF);
      assert.ok(z < previousZ, "each station lies farther along the inlet");
      assert.ok(y >= Math.max(4, grid.surfaceAt(x, z)) + 2);
      previousZ = z;
    }
  }
});

test("a passport requires all three stations in order and does not award a later station early", () => {
  const run = E.start(course());
  assert.equal(E.advance(run, run.course.gates[2].center, 0, 2), false);
  assert.equal(run.collected, 0);
  assert.equal(E.advance(run, run.course.gates[0].center, 0, 0.4), false);
  assert.equal(E.advance(run, run.course.gates[0].center, 0, 0.6), true);
  assert.equal(run.collected, 1);
  assert.equal(run.finished, false);
  assert.equal(E.advance(run, run.course.gates[0].center, 0, 2), false);
  assert.equal(run.collected, 1);
  assert.equal(E.advance(run, run.course.gates[2].center, 0, 2), false);
  assert.equal(run.collected, 1);
  assert.equal(E.advance(run, run.course.gates[1].center, 0, 1), true);
  assert.equal(run.collected, 2);
  assert.equal(run.finished, false);
  assert.equal(E.advance(run, run.course.gates[2].center, 0, 1), true);
  assert.equal(run.collected, 3);
  assert.equal(run.finished, true);
});

test("a stamp needs one continuous second: leaving the station or accelerating resets the dwell", () => {
  const run = E.start(course()), station = run.course.gates[0].center;
  E.advance(run, station, 0, 0.6);
  assert.equal(run.collected, 0);
  near(run.hold, 0.6);
  E.advance(run, [E.STAMP_RADIUS + 0.01, station[1], station[2]], 0, 0.1);
  assert.equal(run.hold, 0);
  E.advance(run, station, 0, 0.9);
  assert.equal(run.collected, 0);
  E.advance(run, station, E.MAX_STAMP_SPEED + 0.01, 0.1);
  assert.equal(run.hold, 0);
  E.advance(run, station, 0, 0.9);
  assert.equal(run.collected, 0);
  assert.equal(E.advance(run, station, 0, 0.1), true);
  assert.equal(run.collected, 1);
});

test("fast fly-bys do not stamp; a deliberate stop inside the radius does", () => {
  const run = E.start(course());
  for (let z = 40; z >= -40; z -= 2.6) {
    assert.equal(E.advance(run, [0, 20, z], 26, 0.1), false);
  }
  assert.equal(run.collected, 0);
  assert.equal(run.hold, 0);
  const boundary = [E.STAMP_RADIUS, 20, 0];
  E.advance(run, boundary, E.MAX_STAMP_SPEED, 0.9);
  assert.equal(run.collected, 0);
  assert.equal(E.advance(run, boundary, 0, 0.1), true);
  assert.equal(run.collected, 1);
});

test("waiting at launch does not start the clock, and zero-time pauses preserve time and partial stamps", () => {
  const run = E.start(course());
  E.advance(run, run.course.launch.position, 0, 5);
  assert.equal(run.started, false);
  assert.equal(run.elapsed, 0);
  E.advance(run, [0, 20, 60], 10, 0.25);
  assert.equal(run.started, true);
  near(run.elapsed, 0.25);
  E.advance(run, run.course.gates[0].center, 0, 0.6);
  const paused = structuredClone(run);
  for (const dt of [0, -10, NaN, Infinity]) {
    assert.equal(E.advance(run, [0, 20, 65], 67, dt), false);
    assert.deepEqual(run, paused);
  }
  assert.equal(E.advance(run, run.course.gates[0].center, 0, 0.4), true);
  near(run.elapsed, 1.25);
  assert.equal(run.collected, 1);
});

test("station dwell and completed times agree across frame rates, and a finished passport is immutable", () => {
  const runs = [10, 30, 60, 120].map(hz => {
    const run = E.start(course());
    for (const gate of run.course.gates) {
      const before = run.collected;
      for (let i = 0; i < hz; i++) E.advance(run, gate.center, 0, 1 / hz);
      assert.equal(run.collected, before + 1);
    }
    assert.equal(run.finished, true);
    near(run.elapsed, 3);
    return run;
  });
  for (const run of runs) {
    const completed = structuredClone(run);
    assert.equal(E.advance(run, [100, 80, 100], 67, 90), false);
    assert.deepEqual(run, completed);
  }
});

test("unfinished attempts never write a record; completed retries retain the fastest time", () => {
  const storage = memoryStorage();
  let records = E.readRecords(storage);
  const partial = E.start(course());
  E.advance(partial, partial.course.gates[0].center, 0, 1);
  const pending = E.saveRecord(storage, records, partial);
  assert.equal(pending.saved, false);
  assert.deepEqual(pending.records, []);
  assert.equal(storage.writes, 0);
  assert.equal(storage.entries.size, 0);
  for (const extra of [7, 12, 5]) {
    const run = E.start(course());
    E.advance(run, run.course.launch.position, 10, extra);
    finish(run);
    const saved = E.saveRecord(storage, records, run);
    assert.equal(saved.saved, true);
    records = saved.records;
  }
  assert.equal(storage.writes, 3);
  assert.equal(records.length, 1);
  assert.equal(records[0].completions, 3);
  near(records[0].best, 8);
  assert.deepEqual(E.readRecords(storage), records);
  assert.ok(storage.entries.has(E.STORAGE_KEY));
});

test("denied or absent local storage preserves the completed session result without throwing", () => {
  const denied = {
    getItem() { throw new Error("Storage denied"); },
    setItem() { throw new Error("Quota exceeded or file access denied"); }
  };
  for (const storage of [denied, null, undefined]) {
    assert.deepEqual(E.readRecords(storage), []);
    const run = finish(E.start(course()));
    const saved = E.saveRecord(storage, [], run);
    assert.equal(saved.saved, false);
    assert.equal(saved.records.length, 1);
    assert.equal(saved.records[0].key, run.course.key);
    near(saved.records[0].best, 3);
    assert.equal(saved.records[0].completions, 1);
    assert.equal(run.finished, true);
  }
});

test("corrupt and malformed saved data is ignored while valid records survive", () => {
  for (const text of ["broken json", "null", "{}", "42", '"a string"']) {
    assert.deepEqual(E.readRecords({ getItem: () => text }), []);
  }
  const data = [null, false, 7, "wrong", {},
    { key: "valid", best: 18.4, completions: 2 },
    { key: "negative", best: -2, completions: 1 },
    { key: "number-as-text", best: "8", completions: 1 },
    { key: "no-result", best: null, completions: 1 },
    { key: "fractional-count", best: 3, completions: 1.5 },
    { key: "zero-count", best: 3, completions: 0 },
    { key: "x".repeat(600), best: 3, completions: 1 }];
  assert.deepEqual(E.readRecords({ getItem: () => JSON.stringify(data) }), [data[5]]);
});

test("seed, weathering, water level and preset keep separate records; replay uses the same key", () => {
  const world = T.createWorld("獅嶺放學", "harbour"), grid = T.buildGrid(world, 32);
  const otherSeed = T.createWorld("獅嶺週末", "harbour"), otherPreset = T.createWorld(world.seed, "alpine");
  const courses = [
    E.buildCourse(world, grid, 0, "fresh"),
    E.buildCourse(otherSeed, T.buildGrid(otherSeed, 32), 0, "fresh"),
    E.buildCourse(world, grid, 0, "worn"),
    E.buildCourse(world, grid, 8, "fresh"),
    E.buildCourse(otherPreset, T.buildGrid(otherPreset, 32), 0, "fresh")
  ];
  assert.equal(new Set(courses.map(item => item.key)).size, courses.length);
  const replay = T.createWorld(world.seed, world.id);
  assert.equal(E.buildCourse(replay, T.buildGrid(replay, 32), 0, "fresh").key, courses[0].key);
  const storage = memoryStorage();
  let records = [];
  for (const item of courses) records = E.saveRecord(storage, records, finish(E.start(item))).records;
  const restored = E.readRecords(storage);
  assert.equal(restored.length, courses.length);
  assert.ok(restored.every(record => record.completions === 1));
  assert.deepEqual(new Set(restored.map(record => record.key)), new Set(courses.map(item => item.key)));
});

test("marker projection stays finite and within the HUD across every bearing and steep camera pitches", () => {
  for (let degree = -360; degree <= 360; degree += 5) {
    for (const pitch of [-1.48, -0.6, 0, 0.6, 1.48]) {
      const camera = { position: [12, 24, -16], yaw: degree * Math.PI / 180, pitch };
      for (const aspect of [0, 0.45, 1, 16 / 9, 4]) {
        const marker = E.markerPosition(camera, [40, 34, 18], aspect);
        assert.ok(Number.isFinite(marker.x) && Number.isFinite(marker.y));
        assert.ok(marker.x >= 7 && marker.x <= 93 && marker.y >= 17 && marker.y <= 82);
        assert.equal(typeof marker.behind, "boolean");
        assert.equal(typeof marker.edge, "boolean");
      }
      const forward = M.direction(camera.yaw, camera.pitch);
      const ahead = camera.position.map((value, axis) => value + forward[axis] * 60);
      const centered = E.markerPosition(camera, ahead, 16 / 9);
      near(centered.x, 50); near(centered.y, 50);
      assert.equal(centered.behind, false);
      assert.equal(centered.edge, false);
    }
  }
});

test("offscreen station markers indicate the correct side, above, below and behind", () => {
  const camera = { position: [0, 0, 0], yaw: 0, pitch: 0 };
  assert.equal(E.markerPosition(camera, [-100, 0, -10], 1).x, 7);
  assert.equal(E.markerPosition(camera, [100, 0, -10], 1).x, 93);
  assert.equal(E.markerPosition(camera, [0, 100, -10], 1).y, 17);
  assert.equal(E.markerPosition(camera, [0, -100, -10], 1).y, 82);
  const behind = E.markerPosition(camera, [0, 0, 100], 1);
  assert.equal(behind.behind, true);
  assert.equal(behind.edge, true);
  const coincident = E.markerPosition(camera, camera.position, 1);
  assert.ok(Number.isFinite(coincident.x) && Number.isFinite(coincident.y));
});
