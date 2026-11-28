"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const cube = require("../js/cube.js");
const cross = require("../js/cross.js");
const arcade = require("../js/arcade.js");
const { parse } = require("../js/notation.js");
const { slots, applyNet } = require("./papernet.js");
const { seeded, memoryStorage } = require("./helpers.js");

const original = Object.fromEntries(Object.entries(slots).map(([face, names]) =>
  [face, names.map(piece => ({ color: face, piece }))]));

function paperReport(moves, level) {
  const net = applyNet(original, moves);
  if (level.target.type === "cross") {
    const face = level.target.face;
    const matched = slots[face].filter((name, i) => name.length === 2 &&
      net[face][i].piece === name && net[face][i].color === face).length;
    return { won: matched === 4, matched, total: 4 };
  }
  const target = applyNet(original, level.target.moves || []);
  let matched = 0;
  for (const face of Object.keys(slots)) for (let i = 0; i < 9; i++) {
    if (net[face][i].color === target[face][i].color) matched++;
  }
  return { won: matched === 54, matched, total: 54 };
}

test("all nine immutable levels start unfinished and their reference routes independently reach their goals", () => {
  assert.equal(arcade.LEVELS.route.length, 6);
  assert.equal(arcade.LEVELS.pattern.length, 3);
  assert.equal(new Set(arcade.ALL_LEVELS.map(level => level.id)).size, 9);
  assert.deepEqual(arcade.ALL_LEVELS, [...arcade.LEVELS.route, ...arcade.LEVELS.pattern]);
  for (const level of arcade.ALL_LEVELS) {
    assert.equal(arcade.getLevel(level.id), level);
    assert.ok(level.title && level.eyebrow && level.description);
    assert.ok(Object.isFrozen(level) && Object.isFrozen(level.setup) && Object.isFrozen(level.reference));
    assert.ok(Object.isFrozen(level.target));
    assert.deepEqual(parse(level.setup.join(" ")), level.setup);
    assert.deepEqual(parse(level.reference.join(" ")), level.reference);
    assert.equal(level.par, level.reference.length);
    assert.ok(level.par > 0);
    assert.equal(paperReport(level.setup, level).won, false, level.id + " must offer a real task");
    assert.equal(paperReport([...level.setup, ...level.reference], level).won, true, level.id);
    const pieces = cube.apply(cube.create(), level.setup);
    assert.deepEqual(arcade.evaluate(pieces, level), paperReport(level.setup, level));
    if (level.target.type === "cross") assert.equal(cross.route(pieces, level.target.face).length, level.par);
  }
  for (const bad of ["", "route-0", "route-10", "constructor", null, undefined, 1, {}]) {
    assert.throws(() => arcade.getLevel(bad), RangeError);
    assert.throws(() => arcade.evaluate(cube.create(), bad), RangeError);
  }
});

test("goal progress agrees with paper stickers after varied turns, rather than trusting history length", () => {
  for (const [index, level] of arcade.ALL_LEVELS.entries()) {
    const pieces = cube.apply(cube.create(), level.setup), history = level.setup.slice();
    for (const move of cube.scramble(35, seeded(100 + index))) {
      history.push(move);
      cube.turn(pieces, move);
      assert.deepEqual(arcade.evaluate(pieces, level.id), paperReport(history, level), level.id + " " + move);
    }
  }
});

test("a cross requires correctly aligned side colors, while unrelated pieces can remain mixed", () => {
  for (const level of arcade.ALL_LEVELS.filter(level => level.target.type === "cross")) {
    const face = level.target.face, opposite = face === "U" ? "D" : "U";
    const spun = cube.turn(cube.create(), face);
    assert.ok(cube.facelets(spun)[face].every(color => color === face));
    assert.deepEqual(arcade.evaluate(spun, level), { won: false, matched: 0, total: 4 });
    const unrelated = cube.turn(cube.create(), opposite);
    assert.equal(cube.isSolved(unrelated), false);
    assert.deepEqual(arcade.evaluate(unrelated, level), { won: true, matched: 4, total: 4 });
  }
});

test("pattern targets keep an exact six-face arrangement and returned preview arrays cannot mutate goals", () => {
  for (const level of arcade.LEVELS.pattern) {
    const expected = applyNet(original, level.target.moves);
    const preview = arcade.targetFacelets(level);
    for (const face of cube.FACES) assert.deepEqual(preview[face], expected[face].map(tile => tile.color));
    preview.U.fill("X");
    assert.notDeepEqual(arcade.targetFacelets(level).U, preview.U);
    const finished = cube.apply(cube.create(), level.target.moves);
    assert.equal(arcade.evaluate(finished, level).won, true);
    assert.equal(arcade.evaluate(cube.turn(finished, "U"), level).won, false);
    assert.equal(arcade.evaluate(cube.create(), level).won, false);
    assert.ok(Object.isFrozen(level.target.moves));
  }
  assert.equal(arcade.targetFacelets("route-4"), null);
  const checker = arcade.targetFacelets("pattern-2");
  for (const face of cube.FACES) {
    assert.ok([0, 2, 4, 6, 8].every(index => checker[face][index] === face));
    assert.equal(new Set([1, 3, 5, 7].map(index => checker[face][index])).size, 1);
    assert.notEqual(checker[face][1], face);
  }
});

test("hints safely reach every goal after wrong turns, without mutating the live cube or caller history", () => {
  for (const [index, level] of arcade.ALL_LEVELS.entries()) {
    for (const extras of [[], cube.scramble(9, seeded(500 + index))]) {
      const history = Object.freeze([...level.setup, ...extras]);
      const pieces = cube.apply(cube.create(), history), before = cube.clone(pieces);
      const route = arcade.hint(pieces, level, history);
      assert.deepEqual(pieces, before);
      assert.ok(route.every(move => cube.ALL_MOVES.includes(move)));
      assert.equal(paperReport([...history, ...route], level).won, true, level.id);
      cube.apply(pieces, route);
      assert.equal(arcade.evaluate(pieces, level).won, true);
      assert.deepEqual(arcade.hint(pieces, level, [...history, ...route]), []);
    }
  }
});

test("bad or stale full-solve histories fail before changing the puzzle, while cross hints do not need history", () => {
  const pieces = cube.turn(cube.create(), "R"), before = cube.clone(pieces);
  for (const bad of [null, "R", ["U"], ["X"], ["R", undefined], Array(2)]) {
    assert.throws(() => arcade.hint(pieces, "route-1", bad));
    assert.deepEqual(pieces, before);
  }
  for (const level of arcade.ALL_LEVELS.filter(level => level.target.type === "cross")) {
    const current = cube.apply(cube.create(), level.setup);
    const route = arcade.hint(current, level);
    assert.equal(paperReport([...level.setup, ...route], level).won, true);
  }
});

test("star thresholds use an honest reference budget and any revealed hint limits the award to one", () => {
  for (const level of arcade.ALL_LEVELS) {
    for (const turns of [1, level.par]) assert.equal(arcade.stars(level, turns, 0), 3);
    for (const turns of [level.par + 1, level.par + 2]) assert.equal(arcade.stars(level.id, turns), 2);
    assert.equal(arcade.stars(level, level.par + 3), 1);
    for (const used of [true, 1, 6]) assert.equal(arcade.stars(level, 1, used), 1);
    assert.equal(arcade.stars(level, level.par, false), 3);
  }
  for (const bad of [0, -1, 1.5, "1", NaN, Infinity]) assert.throws(() => arcade.stars("route-1", bad), RangeError);
  for (const bad of [-1, 1.5, "0", NaN, Infinity]) assert.throws(() => arcade.stars("route-1", 1, bad), RangeError);
});

test("progress persists per level, prefers more stars then fewer turns, and owns every returned record", () => {
  const storage = memoryStorage(), progress = new arcade.Progress(storage);
  assert.equal(progress.memoryOnly, false);
  assert.equal(progress.get("route-1"), null);
  assert.deepEqual(progress.record("route-1", 1, 8), { stars: 1, turns: 8 });
  assert.deepEqual(progress.record("route-1", 2, 3), { stars: 2, turns: 3 });
  assert.deepEqual(progress.record("route-1", 1, 1), { stars: 2, turns: 3 });
  assert.deepEqual(progress.record("route-1", 2, 2), { stars: 2, turns: 2 });
  const best = progress.record("route-1", 3, 1);
  best.stars = 0;
  progress.get("route-1").turns = 100;
  assert.deepEqual(progress.get("route-1"), { stars: 3, turns: 1 });
  progress.record("pattern-2", 3, 6);
  assert.equal(storage.items.size, 2);
  const reopened = new arcade.Progress(storage);
  assert.deepEqual(reopened.get("route-1"), { stars: 3, turns: 1 });
  assert.deepEqual(reopened.get("pattern-2"), { stars: 3, turns: 6 });
  assert.equal(reopened.get("route-2"), null);
});

test("invalid results and corrupt records cannot forge stars or damage neighboring levels", () => {
  const storage = memoryStorage(), progress = new arcade.Progress(storage);
  progress.record("route-1", 3, 1);
  const before = [...storage.items.entries()];
  for (const [stars, turns] of [[0, 1], [4, 1], [1.5, 1], ["3", 1], [1, 0], [1, "1"], [3, 2], [2, 4], [1, Infinity]]) {
    assert.throws(() => progress.record("route-1", stars, turns), RangeError);
    assert.deepEqual([...storage.items.entries()], before);
  }
  assert.throws(() => progress.record("not-a-level", 1, 1), RangeError);
  progress.record("route-2", 2, 3);
  const key = [...storage.items.keys()][1];
  for (const junk of ["{", "null", "[]", "true", "{}", '{"stars":3,"turns":999}', '{"stars":0,"turns":1}',
    '{"stars":3,"turns":0}', '{"stars":1,"turns":"1"}', '{"stars":"3","turns":1}']) {
    storage.setItem(key, junk);
    const reopened = new arcade.Progress(storage);
    assert.equal(reopened.get("route-2"), null);
    assert.deepEqual(reopened.get("route-1"), { stars: 3, turns: 1 });
    assert.equal(reopened.memoryOnly, false, "corrupt data alone does not mean storage is blocked");
  }
});

test("blocked storage keeps records in memory, accepts later retries, and never overwrites a better other-tab best", () => {
  const deny = () => { throw Error("storage unavailable"); };
  for (const storage of [undefined, { getItem: deny, setItem: deny }]) {
    const progress = new arcade.Progress(storage);
    assert.ok(progress.memoryOnly);
    assert.deepEqual(progress.record("route-1", 3, 1), { stars: 3, turns: 1 });
    progress.sync();
    assert.deepEqual(progress.get("route-1"), { stars: 3, turns: 1 });
  }
  const storage = memoryStorage(), first = new arcade.Progress(storage), second = new arcade.Progress(storage);
  const allowed = storage.setItem;
  storage.setItem = deny;
  first.record("route-1", 3, 1);
  assert.ok(first.memoryOnly);
  storage.setItem = allowed;
  first.record("route-1", 1, 9); // A worse retry still saves the unsaved best.
  assert.equal(first.memoryOnly, false);
  assert.deepEqual(second.record("route-1", 2, 3), { stars: 3, turns: 1 });
  second.record("pattern-2", 3, 6);
  assert.deepEqual(first.sync("twistlab.arcade.v1.pattern-2"), ["pattern-2"]);
  assert.deepEqual(first.get("pattern-2"), { stars: 3, turns: 6 });
  assert.deepEqual(first.sync("twistlab.checkpoint.v1.1"), []);
  assert.deepEqual(new arcade.Progress(storage).get("route-1"), { stars: 3, turns: 1 });
});
