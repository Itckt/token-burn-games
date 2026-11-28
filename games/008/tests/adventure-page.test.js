"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { mount } = require("./support/page");
const { CommandGL } = require("./support/gl");
const T = require("../js/terrain"), E = require("../js/expedition"), M = require("../js/math");

function frame(page, count = 1, ms = 1000 / 60) {
  page.advance(count, ms);
  assert.ok(page.el("scene-error").hidden, page.el("error-detail").textContent);
  assert.equal(page.frameCount(), 1);
}
function pose(page) {
  return {
    position: page.gl.draws.findLast(d => d.kind === "land" && !d.reflected && d.uniforms.uKind === 0).uniforms.uEye,
    forward: page.gl.draws.findLast(d => d.kind === "sky" && !d.reflected).uniforms.uForward
  };
}
function aim(page, point) {
  const camera = pose(page), a = M.subtract(point, camera.position);
  const yaw = Math.atan2(camera.forward[0], -camera.forward[2]), pitch = Math.asin(camera.forward[1]);
  const nextYaw = Math.atan2(a[0], -a[2]), nextPitch = Math.atan2(a[1], Math.hypot(a[0], a[2]));
  const delta = M.wrap(nextYaw - yaw + Math.PI, M.TAU) - Math.PI, canvas = page.el("world");
  page.pointer(canvas, "pointerdown", 9, 200, 200);
  page.pointer(canvas, "pointermove", 9, 200 + delta / .004, 200 - (nextPitch - pitch) / .004);
  page.pointer(canvas, "pointerup", 9, 200, 200);
  frame(page, 15, 100);
}
// Use the public keyboard/pointer controls, never inject a camera or award a stamp.
function arrive(page, target) {
  aim(page, target);
  page.key("keydown", "KeyW");
  let frames = 0;
  while (Math.hypot(...M.subtract(target, pose(page).position)) > 8 && frames++ < 220) {
    frame(page, 1, 100);
    if (frames % 20 === 0) {
      page.key("keyup", "KeyW"); page.key("keydown", "KeyX"); frame(page);
      page.key("keyup", "KeyX"); aim(page, target); page.key("keydown", "KeyW");
    }
  }
  page.key("keyup", "KeyW"); page.key("keydown", "KeyX");
  assert.ok(frames < 220, "the player can reach the station using flight controls");
}
function harbour(page) {
  page.click("quick-harbour"); frame(page);
  assert.equal(page.el("place-name").textContent, "獅嶺水塘");
  const world = T.createWorld(T.DEFAULT_SEED, "harbour");
  return E.buildCourse(world, T.buildGrid(world));
}

test("the Hong Kong shortcut, three-station flight, finish and reopened passport work through index.html", () => {
  const stored = new Map(), storage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) };
  const page = mount({ storage }); frame(page);
  const course = harbour(page);
  page.click("quick-expedition"); frame(page);
  assert.equal(page.el("viewer").dataset.mode, "fly");
  assert.ok(!page.el("expedition-marker").hidden);
  for (let i = 0; i < 3; i++) {
    arrive(page, course.gates[i].center);
    frame(page, 12, 100); page.key("keyup", "KeyX");
    assert.equal(page.el("stamp-" + i).dataset.collected, "true");
    assert.match(page.el("stamp-" + i).getAttribute("aria-label"), /已蓋印/);
  }
  assert.match(page.el("expedition-title").textContent, /三枚齊集/);
  assert.match(page.el("expedition-result").textContent, /紀錄已儲存/);
  assert.ok(!page.el("expedition-retry").hidden && page.el("expedition-marker").hidden);
  assert.equal(JSON.parse(stored.get(E.STORAGE_KEY))[0].completions, 1);
  page.gl.draws.length = 0; frame(page);
  assert.ok(page.gl.draws.every(d => d.kind !== "gate"));
  const fresh = mount({ storage }); frame(fresh); harbour(fresh);
  fresh.click("quick-expedition"); frame(fresh);
  assert.match(fresh.el("expedition-guidance").textContent, /已完成 1 次 · 最快/);
  assert.equal(fresh.el("stamp-0").dataset.collected, "false");
});

test("paused, unfocused, hidden and lost-graphics time cannot award a partly held stamp", () => {
  const page = mount(); frame(page);
  const course = harbour(page); page.click("quick-expedition"); frame(page);
  arrive(page, course.gates[0].center); frame(page, 3, 100);
  const hold = page.el("expedition-hold").value, eye = pose(page).position;
  assert.ok(hold > 0 && hold < 1);
  page.click("quick-pause"); frame(page);
  const clock = page.el("clock").textContent;
  frame(page, 4, 10000);
  assert.equal(page.el("expedition-hold").value, hold);
  assert.equal(page.el("clock").textContent, clock);
  assert.deepEqual(pose(page).position, eye);
  page.click("quick-pause"); frame(page, 1, 12000);
  assert.equal(page.el("clock").textContent, clock);
  assert.equal(page.el("expedition-hold").value, hold);
  page.window.emit("blur"); page.key("keydown", "KeyW"); frame(page, 2, 8000);
  assert.deepEqual(pose(page).position, eye);
  page.window.emit("focus"); frame(page, 1, 8000);
  assert.equal(page.el("expedition-hold").value, hold);
  page.document.hidden = true; page.document.emit("visibilitychange"); page.advance(1, 10000);
  page.document.hidden = false; page.document.emit("visibilitychange"); frame(page);
  assert.equal(page.el("expedition-hold").value, hold);
  page.el("world").emit("webglcontextlost");
  assert.ok(page.el("expedition-hud").hidden && page.el("quick-expedition").disabled);
  page.gl = new CommandGL(); page.el("world").emit("webglcontextrestored"); frame(page, 1, 9000);
  assert.equal(page.el("expedition-hold").value, hold);
  assert.equal(page.el("stamp-0").dataset.collected, "false");
  frame(page, 10, 100);
  assert.equal(page.el("stamp-0").dataset.collected, "true");
});

test("relay time consumes the same capped simulation time as movement after stalled frames", () => {
  const page = mount(); frame(page);
  page.click("quick-relay"); frame(page);
  page.key("keydown", "KeyW"); frame(page, 12, 100); page.key("keyup", "KeyW");
  const normalEye = pose(page).position, normalTime = page.el("relay-clock").textContent;
  page.click("quick-relay"); frame(page);
  page.key("keydown", "KeyW"); frame(page, 12, 450); page.key("keyup", "KeyW");
  assert.deepEqual(pose(page).position, normalEye);
  assert.equal(page.el("relay-clock").textContent, normalTime);
  assert.equal(normalTime, "0:01.2");
});

test("three-step coaching resumes a paused player, observes real actions and gives way to challenges", () => {
  const page = mount({ touch: true }); frame(page);
  page.click("quick-pause"); page.click("tutorial-start"); frame(page);
  assert.equal(page.el("quick-pause").getAttribute("aria-pressed"), "false");
  const canvas = page.el("world");
  page.pointer(canvas, "pointerdown", 2, 100, 100);
  page.pointer(canvas, "pointermove", 2, 160, 100);
  page.pointer(canvas, "pointerup", 2, 160, 100); frame(page, 10, 100);
  assert.equal(page.el("tutorial-progress").value, 1);
  page.key("keydown", "KeyW"); frame(page, 9, 100); page.key("keyup", "KeyW");
  assert.equal(page.el("tutorial-progress").value, 2);
  const brake = page.el("touch-flight").querySelectorAll("[data-key]").find(b => b.dataset.key === "KeyX");
  page.pointer(brake, "pointerdown", 7, 5, 5); frame(page);
  assert.equal(page.el("tutorial-progress").value, 3);
  page.pointer(brake, "pointerup", 7, 5, 5);
  page.click("quick-expedition"); frame(page);
  assert.ok(page.el("tutorial-hud").hidden && !page.el("expedition-hud").hidden);
  page.click("quick-relay"); frame(page);
  assert.ok(page.el("expedition-hud").hidden && !page.el("relay-hud").hidden);
  page.click("quick-reset"); frame(page);
  assert.equal(page.el("viewer").dataset.mode, "orbit");
  assert.ok(page.el("relay-hud").hidden);
});

test("pending terrain and lake edits launch the latest expedition and invalidate an old course cleanly", () => {
  const page = mount({ no2d: true }); frame(page);
  page.click("quick-harbour");
  page.el("lake-level").value = "8"; page.el("lake-level").emit("input");
  page.click("quick-expedition"); frame(page);
  assert.equal(page.el("place-name").textContent, "獅嶺水塘");
  assert.ok(!page.el("expedition-hud").hidden);
  const world = T.createWorld(T.DEFAULT_SEED, "harbour"), course = E.buildCourse(world, T.buildGrid(world), 8);
  assert.deepEqual(pose(page).position, course.launch.position);
  page.el("lake-level").value = "-2"; page.el("lake-level").emit("input"); frame(page);
  assert.ok(page.el("expedition-hud").hidden && !page.el("quick-expedition").disabled);
  assert.ok(page.el("expedition-marker").hidden);
  const failed = mount({ webgl: false });
  for (const id of ["quick-expedition", "quick-relay", "tutorial-start", "quick-reset", "quick-pause", "quick-harbour"]) {
    assert.ok(failed.el(id).disabled, id);
  }
  failed.click("guide-open"); assert.ok(failed.el("guide").open);
});
