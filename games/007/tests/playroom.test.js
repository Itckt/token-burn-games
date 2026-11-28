"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const cube = require("../js/cube.js");
const math = require("../js/math.js");
const arcade = require("../js/arcade.js");
const { boot } = require("./page-harness.js");
const { memoryStorage } = require("./helpers.js");
const { slots, applyNet } = require("./papernet.js");
const plainNet = Object.fromEntries(Object.keys(slots).map(face => [face, Array(9).fill(face)]));

function verifyPosition(page, moves) {
  const expected = applyNet(plainNet, moves);
  assert.equal(Number(page.text("turn-count")), moves.length);
  for (const face of page.get("cube-net").children) {
    assert.deepEqual(face.children.map(tile => tile.textContent), expected[face.style.gridArea]);
  }
}

function modifier(page, suffix = "") {
  for (const [id, selected] of [["prime", suffix === "'"], ["half", suffix === "2"]]) {
    if ((page.get(id).getAttribute("aria-pressed") === "true") !== selected) page.click(id);
  }
}

function turn(page, move, control = "key") {
  modifier(page, move.slice(1));
  if (control === "button") page.get("face-grid").children[cube.FACES.indexOf(move[0])].click();
  else if (control === "net") page.get("cube-net").children.find(face => face.style.gridArea === move[0]).click();
  else page.key(move[0], page.canvas);
}

function start(page, level) {
  page.click("mode-" + level.mode);
  page.get("challenge-level").value = level.id;
  page.get("challenge-level").emit("change");
  page.click("challenge-start");
  page.settle();
  verifyPosition(page, level.setup);
}

test("the first visit teaches four real committed moves, rejects a wrong face and restores the borrowed cube", () => {
  const store = memoryStorage(), page = boot({ storage: store, tutorial: true, gl: null });
  assert.equal(page.get("tour-card").hidden, false);
  assert.match(page.text("tour-step"), /1\s*\/\s*4/);
  verifyPosition(page, []);
  page.key("F", page.canvas);
  page.settle();
  verifyPosition(page, []);
  const tutorial = ["R", "R'", "U2", "U2"];
  for (let index = 0; index < tutorial.length; index++) {
    page.click("tour-action");
    assert.equal(Number(page.text("turn-count")), index, "steps advance at commit, not at click");
    page.settle();
    if (index < tutorial.length - 1) {
      verifyPosition(page, tutorial.slice(0, index + 1));
      assert.match(page.text("tour-step"), new RegExp((index + 2) + "\\s*\\/\\s*4"));
    }
  }
  if (!page.get("tour-card").hidden) page.click("tour-exit");
  page.settle();
  verifyPosition(page, cube.STARTER);
  assert.equal(page.get("tour-card").hidden, true);
  assert.ok(store.getItem("twistlab.tour.v1"));
  const reopened = boot({ storage: store, tutorial: true, gl: null });
  assert.equal(reopened.get("tour-card").hidden, true);
  verifyPosition(reopened, cube.STARTER);
});

test("skipping or replaying the tutorial cancels partial work and preserves the last committed free-play position", () => {
  const page = boot({ gl: null });
  turn(page, "F2");
  page.settle();
  const original = [...cube.STARTER, "F2"];
  turn(page, "L");
  page.frame(0);
  page.frame(60); // Borrow only committed history, not this unfinished turn.
  page.click("tour-start");
  page.click("tour-action");
  page.frame(0);
  page.frame(70);
  page.click("tour-exit");
  page.settle();
  verifyPosition(page, original);
  page.click("tour-start");
  page.click("tour-action");
  page.settle();
  page.click("tour-retry");
  page.settle();
  verifyPosition(page, []);
  assert.match(page.text("tour-step"), /1\s*\/\s*4/);
  page.click("tour-exit");
  page.settle();
  verifyPosition(page, original);
});

test("a challenge completes on its winning boundary and extra rapid input cannot spoil the completed cube", () => {
  const store = memoryStorage(), page = boot({ storage: store, gl: null });
  start(page, arcade.getLevel("route-1"));
  turn(page, "R'");
  turn(page, "F"); // An extra tap arrives before the winning move has committed.
  for (const elapsed of [0, 80, 80, 29]) page.frame(elapsed);
  assert.equal(page.get("challenge-result").hidden, true);
  assert.equal(new arcade.Progress(store).get("route-1"), null);
  page.frame(1);
  page.settle();
  verifyPosition(page, ["R", "R'"]);
  assert.equal(page.text("challenge-turns"), "1");
  assert.equal(page.get("challenge-result").hidden, false);
  assert.deepEqual(new arcade.Progress(store).get("route-1"), { stars: 3, turns: 1 });
  page.key("U", page.canvas);
  page.settle();
  verifyPosition(page, ["R", "R'"]);
});

test("all nine levels finish through the shared keyboard, face buttons and net with exact goals and retained bests", () => {
  const store = memoryStorage(), page = boot({ storage: store, gl: null });
  for (const [index, level] of arcade.ALL_LEVELS.entries()) {
    start(page, level);
    for (const move of level.reference) {
      turn(page, move, ["key", "button", "net"][index % 3]);
      page.settle();
    }
    verifyPosition(page, [...level.setup, ...level.reference]);
    assert.equal(page.get("challenge-result").hidden, false, level.id);
    assert.equal(Number(page.text("challenge-turns")), level.reference.length);
    assert.deepEqual(new arcade.Progress(store).get(level.id), { stars: 3, turns: level.reference.length });
    if (level.mode === "pattern") {
      assert.equal(page.get("pattern-preview").hidden, false);
      assert.equal(page.get("target-net").children.length, 6);
    }
  }
  const reopened = boot({ storage: store, gl: null });
  start(reopened, arcade.getLevel("pattern-2"));
  assert.match(reopened.text("challenge-stars"), /★★★/);
  assert.equal(reopened.text("challenge-turns"), "0");
});

test("revealing a hint leaves the cube alone, caps that attempt at one star and retry clears the assistance", () => {
  const store = memoryStorage(), page = boot({ storage: store, gl: null });
  const level = arcade.getLevel("route-1");
  start(page, level);
  page.click("challenge-hint");
  verifyPosition(page, level.setup);
  assert.equal(page.get("challenge-hint-text").hidden, false);
  assert.equal(page.get("challenge-apply").hidden, false);
  page.click("challenge-apply");
  page.settle();
  assert.deepEqual(new arcade.Progress(store).get(level.id), { stars: 1, turns: 1 });
  page.click("challenge-retry");
  page.settle();
  verifyPosition(page, level.setup);
  assert.equal(page.get("challenge-hint-text").hidden, true);
  turn(page, "R'", "net");
  page.settle();
  assert.deepEqual(new arcade.Progress(store).get(level.id), { stars: 3, turns: 1 });
});

test("retry and mode changes retire partial turns and keep assisted features locked during an attempt", () => {
  const page = boot({ gl: null, workers: false });
  const first = arcade.getLevel("route-2");
  start(page, first);
  for (const id of ["solve", "scramble", "undo", "algorithm-play", "trial-start", "checkpoint-restore"]) {
    assert.equal(page.get(id).disabled, true, id);
  }
  for (const key of ["S", "Z", " "]) page.key(key, page.canvas);
  verifyPosition(page, first.setup);
  turn(page, "R");
  page.frame(0);
  page.frame(65);
  page.click("challenge-retry");
  page.settle();
  verifyPosition(page, first.setup);
  assert.equal(page.text("challenge-turns"), "0");
  turn(page, "F");
  page.frame(0);
  page.frame(60);
  start(page, arcade.getLevel("pattern-1"));
  page.settle();
  verifyPosition(page, []);
  page.click("mode-free");
  page.settle();
  assert.equal(page.get("challenge-toolbar").hidden, true);
  assert.equal(page.get("scramble").disabled, false);
  turn(page, "B");
  page.settle();
  assert.equal(page.text("last-turn"), "B");
});

test("the no-WebGL path reveals a usable net and repeated fast taps remain ordered and bounded", () => {
  const page = boot({ gl: null });
  start(page, arcade.getLevel("route-1"));
  assert.equal(page.get("render-error").hidden, false);
  assert.equal(page.document.activeElement, page.get("cube-net"));
  assert.equal(page.get("advanced-tools").open, true);
  turn(page, "R'", "net");
  page.settle();
  assert.equal(page.get("challenge-result").hidden, false);
  page.click("mode-free");
  page.click("reset-cube");
  modifier(page, "");
  for (const move of ["R", "U", "F", "L", "B", "D"]) page.key(move, page.canvas);
  page.settle();
  assert.deepEqual(page.moves(), ["R", "U", "F", "L"]);
  verifyPosition(page, ["R", "U", "F", "L"]);
});

test("rapid projected 3D taps and keyboard taps queue the same two turns while a layer is already moving", () => {
  function tapFront(page) {
    const rect = page.canvas.getBoundingClientRect();
    const camera = new math.Orbit().frame(rect.width / rect.height);
    const [x, y, , w] = math.transform(camera.vp, [0, 0, 1.503, 1]);
    const event = { button: 0, pointerId: 12,
      clientX: rect.left + (1 + x / w) * rect.width / 2,
      clientY: rect.top + (1 - y / w) * rect.height / 2 };
    page.canvas.emit("pointerdown", event);
    page.canvas.emit("pointerup", event);
  }
  for (const control of ["3D", "keyboard"]) {
    const page = boot();
    page.click("reset-cube");
    page.settle();
    const tap = control === "3D" ? () => tapFront(page) : () => page.key("F", page.canvas);
    tap();
    page.frame(0);
    page.frame(65);
    tap();
    assert.match(page.text("pending-turns"), /排隊 1 步/);
    page.settle();
    assert.deepEqual(page.moves(), ["F", "F"], control + " must not silently drop a quick second tap");
    verifyPosition(page, ["F", "F"]);
    page.key("R", page.canvas, { isComposing: true });
    page.settle();
    verifyPosition(page, ["F", "F"]);
  }
});

test("the tutorial selects the required direction, rejects a wrong modifier, and restores the player's prior modifier", () => {
  const page = boot({ gl: null });
  modifier(page, "2");
  page.click("tour-start");
  assert.equal(page.get("half").getAttribute("aria-pressed"), "false");
  assert.equal(page.get("prime").getAttribute("aria-pressed"), "false");
  page.get("face-grid").children[cube.FACES.indexOf("R")].click();
  page.settle();
  assert.equal(page.get("prime").getAttribute("aria-pressed"), "true");
  assert.equal(page.get("half").getAttribute("aria-pressed"), "false");
  page.click("prime"); // Incorrectly turn the direction back to clockwise.
  page.key("R", page.canvas);
  page.settle();
  verifyPosition(page, ["R"]);
  assert.match(page.text("tour-step"), /2\s*\/\s*4/);
  page.click("tour-action");
  page.settle();
  verifyPosition(page, ["R", "R'"]);
  assert.equal(page.get("half").getAttribute("aria-pressed"), "true");
  assert.equal(page.get("prime").getAttribute("aria-pressed"), "false");
  page.click("tour-exit");
  page.settle();
  verifyPosition(page, cube.STARTER);
  assert.equal(page.get("half").getAttribute("aria-pressed"), "true");
  assert.equal(page.get("prime").getAttribute("aria-pressed"), "false");
});

test("a finished tutorial can enter the first street challenge and a timed trial cannot be replaced by mode buttons", () => {
  const page = boot({ gl: null, tutorial: true });
  for (let index = 0; index < 4; index++) { page.click("tour-action"); page.settle(); }
  page.click("tour-action");
  page.settle();
  assert.equal(page.get("tour-card").hidden, true);
  assert.equal(page.get("mode-route").getAttribute("aria-pressed"), "true");
  assert.equal(page.get("challenge-start").hidden, true);
  verifyPosition(page, ["R"]);
  turn(page, "R'");
  page.settle();
  assert.equal(page.get("challenge-result").hidden, false);
  page.click("mode-free");
  page.click("trial-start");
  const before = page.moves();
  for (const id of ["mode-free", "mode-route", "mode-pattern", "tour-start"]) {
    assert.equal(page.get(id).disabled, true, id);
    page.get(id).emit("click"); // Controller guards still hold if an event is dispatched directly.
    assert.deepEqual(page.moves(), before);
  }
  page.key("L", page.canvas);
  page.frame(0);
  page.frame(70);
  page.click("reset-cube");
  page.settle();
  verifyPosition(page, []);
  assert.equal(page.get("trial-stage").hidden, true);
  assert.equal(page.intervals.size, 0);
  assert.equal(page.get("mode-route").disabled, false);
  start(page, arcade.getLevel("route-2"));
});

test("challenge bests stay usable within the page when storage is absent or its property getter throws", () => {
  for (const options of [{ gl: null }, { gl: null, get storage() { throw Error("denied origin"); } }]) {
    const page = boot(options);
    start(page, arcade.getLevel("route-1"));
    turn(page, "R'");
    page.settle();
    assert.match(page.text("challenge-result"), /紀錄暫時只留喺今次開啟/);
    assert.equal(page.text("challenge-stars"), "★★★");
    page.click("challenge-retry");
    page.settle();
    assert.equal(page.text("challenge-stars"), "★★★");
    const reopened = boot(options);
    start(reopened, arcade.getLevel("route-1"));
    assert.equal(reopened.text("challenge-stars"), "☆☆☆");
  }
});

test("hiding the page mid-challenge preserves its turn boundary and resumed queued input cannot pass the winning goal", () => {
  const page = boot({ gl: null });
  start(page, arcade.getLevel("route-1"));
  turn(page, "R'");
  turn(page, "F");
  page.frame(0);
  page.frame(80);
  page.document.hidden = true;
  page.document.emit("visibilitychange");
  page.frame(60000);
  verifyPosition(page, ["R"]);
  assert.equal(page.get("challenge-result").hidden, true);
  page.document.hidden = false;
  page.document.emit("visibilitychange");
  for (const elapsed of [0, 80, 29]) page.frame(elapsed);
  assert.equal(page.get("challenge-result").hidden, true);
  page.frame(1);
  page.settle();
  verifyPosition(page, ["R", "R'"]);
  assert.equal(page.text("challenge-turns"), "1");
  assert.equal(page.get("challenge-result").hidden, false);
});

test("modifier and tracking refreshes cannot unlock the net in challenge previews or completed challenges", () => {
  const page = boot({ gl: null });
  const netButtons = page.get("cube-net").children;
  assert.equal(netButtons.length, 6);
  function checkLocked(moves) {
    assert.ok(netButtons.every(button => button.disabled));
    for (const button of netButtons) button.click();
    page.settle();
    verifyPosition(page, moves);
  }
  function refreshControls(moves, name) {
    page.click("prime");
    checkLocked(moves);
    page.click("half");
    checkLocked(moves);
    page.get("tracked-piece").value = name;
    page.get("tracked-piece").emit("change");
    checkLocked(moves);
  }
  page.click("mode-route");
  checkLocked(["R"]);
  refreshControls(["R"], "URF");
  page.click("challenge-start");
  turn(page, "R'", "net");
  page.settle();
  assert.equal(page.get("challenge-result").hidden, false);
  checkLocked(["R", "R'"]);
  refreshControls(["R", "R'"], "DF");
  page.click("mode-free");
  page.settle();
  assert.ok(netButtons.every(button => !button.disabled));
  verifyPosition(page, ["R", "R'"]);
});
