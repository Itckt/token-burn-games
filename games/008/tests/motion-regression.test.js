"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const T = require("../js/terrain");
const S = require("../js/simulation");

const flat = T.buildGrid({ number: 17, heightAt: () => -12 }, 12);
const near = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) <= tolerance, a + " differs from " + b);
function cameraAt(position, yaw = 0) {
  const camera = S.homeCamera(T.PRESETS.alpine);
  S.setMode(camera, "fly");
  camera.position = position.slice();
  camera.yaw = camera.targetYaw = yaw;
  camera.pitch = camera.targetPitch = 0;
  return camera;
}

test("a boosted flight stops before a narrow ridge even when both movement endpoints are clear", () => {
  const ridge = T.buildGrid({ number: 9, heightAt: x => x === 0 ? 100 : 0 }, 144);
  for (const direction of [-1, 1]) {
    const camera = cameraAt([-3 * direction, 90, 20], direction * Math.PI / 2);
    camera.velocity = [67 * direction, 0, 0];
    // Before the fix the frame ended at x = +/-3.7, on the far side of the ridge.
    S.stepCamera(camera, new Set(["KeyW", "ShiftLeft"]), S.MAX_FRAME_DT, ridge);
    near(camera.position[0], -direction * ridge.step * (1 - 88 / 100));
    near(camera.position[1], 90);
    near(camera.position[1] - ridge.surfaceAt(camera.position[0], camera.position[2]), 2);
    assert.deepEqual(camera.velocity, [0, 0, 0]);
    assert.equal(camera.flightLimit, "terrain");
  }
});

test("the first ground contact is independent of 10, 30, 60 and 120 Hz movement steps", () => {
  const ridge = T.buildGrid({ number: 12, heightAt: x => x === 0 ? 100 : 0 }, 144);
  const contacts = [10, 30, 60, 120].map(rate => {
    const camera = cameraAt([-3, 90, 20], Math.PI / 2);
    camera.velocity = [67, 0, 0];
    for (let i = 0; i < rate / 5; i++) S.stepCamera(camera, new Set(["KeyW", "ShiftRight"]), 1 / rate, ridge);
    return camera.position;
  });
  for (const point of contacts) point.forEach((value, axis) => near(value, contacts[0][axis]));
});

test("terrain contact leaves a flyable escape: climb, then pass safely over the ridge", () => {
  const ridge = T.buildGrid({ number: 14, heightAt: x => x === 0 ? 100 : 0 }, 144);
  const camera = cameraAt([-3, 90, 20], Math.PI / 2);
  camera.velocity = [67, 0, 0];
  S.stepCamera(camera, new Set(["KeyW", "ShiftLeft"]), 0.1, ridge);
  for (let i = 0; i < 60; i++) S.stepCamera(camera, new Set(["KeyE"]), 1 / 60, ridge);
  assert.ok(camera.position[1] > 105);
  for (let i = 0; i < 30; i++) S.stepCamera(camera, new Set(["KeyW"]), 1 / 60, ridge);
  assert.ok(camera.position[0] > 3);
  assert.ok(camera.position[1] >= ridge.surfaceAt(camera.position[0], camera.position[2]) + 2);
});

test("X immediately stops flight, overrides held throttle and boost, and releases without residual drift", () => {
  const camera = cameraAt([0, 80, 0]);
  for (let i = 0; i < 30; i++) S.stepCamera(camera, new Set(["KeyW", "ShiftLeft"]), 1 / 60, flat);
  assert.ok(Math.hypot(...camera.velocity) > 60);
  const stopped = camera.position.slice();
  for (const dt of [0, 1 / 120, 0.1]) {
    S.stepCamera(camera, new Set(["KeyW", "KeyE", "ShiftLeft", "KeyX"]), dt, flat);
    assert.deepEqual(camera.position, stopped);
    assert.deepEqual(camera.velocity, [0, 0, 0]);
    assert.equal(camera.flightLimit, "brake");
  }
  S.stepCamera(camera, new Set(), 0.1, flat);
  assert.deepEqual(camera.position, stopped);
  S.stepCamera(camera, new Set(["KeyW"]), 0.1, flat);
  assert.ok(camera.position[2] < stopped[2]);
});

test("X also brakes a skiff while keeping its eye on the selected waterline", () => {
  const camera = cameraAt([0, 80, 0]);
  assert.ok(S.boardSkiff(camera, flat, 0, [[0, 0], [0, -100]]));
  for (let i = 0; i < 20; i++) S.stepCamera(camera, new Set(["KeyW"]), 0.05, flat);
  assert.ok(camera.skiffSpeed > 10);
  const [x, , z] = camera.position;
  S.stepCamera(camera, new Set(["KeyW", "KeyX"]), 0.1, flat, true, 4);
  assert.deepEqual(camera.position, [x, 4 + S.SKIFF_EYE, z]);
  assert.equal(camera.skiffSpeed, 0);
  S.stepCamera(camera, new Set(), 0.1, flat, true, 4);
  assert.deepEqual(camera.position, [x, 4 + S.SKIFF_EYE, z]);
});

test("motion exposes its time cap and rejects non-finite time without corrupting the camera", () => {
  const a = cameraAt([0, 80, 0]), b = cameraAt([0, 80, 0]), keys = new Set(["KeyW"]);
  S.stepCamera(a, keys, 10, flat);
  S.stepCamera(b, keys, S.MAX_FRAME_DT, flat);
  assert.deepEqual(a.position, b.position);
  const position = a.position.slice();
  for (const dt of [NaN, Infinity, -Infinity]) S.stepCamera(a, keys, dt, flat);
  assert.deepEqual(a.position, position);
  assert.ok(a.position.every(Number.isFinite));
});

// These event surfaces test the real navigation module independently of the
// full page, including simultaneous keyboard and two-finger touch input.
function navigationRig() {
  class Target {
    constructor(tagName = "CANVAS", key) {
      this.tagName = tagName;
      this.dataset = { key };
      this.events = new Map();
      this.attributes = new Map();
      this.classList = { add() {}, remove() {} };
    }
    addEventListener(name, fn) {
      if (!this.events.has(name)) this.events.set(name, []);
      this.events.get(name).push(fn);
    }
    emit(name, properties = {}) {
      const event = { target: this, button: 0, defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; }, ...properties };
      for (const fn of this.events.get(name) || []) fn(event);
      return event;
    }
    setAttribute(key, value) { this.attributes.set(key, value); }
    setPointerCapture() {}
    focus() {}
  }
  const window = new Target("WINDOW"), document = new Target("DOCUMENT"), canvas = new Target();
  const padButtons = ["KeyW", "KeyE", "ShiftLeft", "KeyX"].map(key => new Target("BUTTON", key));
  const pad = { querySelectorAll: () => padButtons }, camera = cameraAt([0, 80, 0]);
  const FieldAtlas = { sim: S };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../js/navigation.js"), "utf8"), { window, document, FieldAtlas });
  const navigation = FieldAtlas.navigation.bindNavigation(canvas, pad, {
    getCamera: () => camera, enabled: () => true, switchMode: mode => S.setMode(camera, mode),
    resetView() {}, togglePlayback() {}
  });
  const button = code => padButtons.find(item => item.dataset.key === code);
  return { window, document, canvas, camera, navigation, button };
}

test("touch boost and brake share keyboard state and release cleanly on pointer loss and blur", () => {
  const { window, document, canvas, camera, navigation, button } = navigationRig();
  document.emit("keydown", { target: canvas, code: "ShiftLeft" });
  button("KeyW").emit("pointerdown", { pointerId: 1 });
  button("ShiftLeft").emit("pointerdown", { pointerId: 2 });
  document.emit("keyup", { target: canvas, code: "ShiftLeft" });
  assert.ok(navigation.keys.has("KeyW") && navigation.keys.has("ShiftLeft"));
  for (let i = 0; i < 30; i++) S.stepCamera(camera, navigation.keys, 1 / 60, flat);
  assert.ok(Math.hypot(...camera.velocity) > 60);
  button("ShiftLeft").emit("lostpointercapture", { pointerId: 2 });
  assert.ok(!navigation.keys.has("ShiftLeft"));
  button("KeyX").emit("pointerdown", { pointerId: 3 });
  const position = camera.position.slice();
  S.stepCamera(camera, navigation.keys, 0.1, flat);
  assert.deepEqual(camera.position, position);
  assert.equal(button("KeyX").attributes.get("aria-pressed"), "true");
  window.emit("blur");
  assert.equal(navigation.keys.size, 0);
  assert.equal(button("KeyX").attributes.get("aria-pressed"), "false");
  assert.equal(button("KeyW").attributes.get("aria-pressed"), "false");
});

test("focused buttons keep native scrolling and activation keys while F remains a mode shortcut", () => {
  const { document, canvas, camera, navigation, button } = navigationRig();
  document.emit("keydown", { target: canvas, code: "KeyW" });
  S.stepCamera(camera, navigation.keys, 0.1, flat);
  document.emit("focusin", { target: button("KeyW") });
  assert.equal(navigation.keys.size, 0);
  assert.deepEqual(camera.velocity, [0, 0, 0]);
  for (const code of ["ArrowDown", "ArrowLeft", "Space", "Equal"]) {
    assert.equal(document.emit("keydown", { target: button("KeyW"), code }).defaultPrevented, false);
    assert.equal(navigation.keys.size, 0);
  }
  assert.ok(document.emit("keydown", { target: button("KeyW"), code: "KeyF" }).defaultPrevented);
  assert.equal(camera.mode, "orbit");
});
