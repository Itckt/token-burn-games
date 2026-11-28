"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {workshop, openBlueprint, edit, speed} = require("./workshop-harness");
const S = require("../js/street");
const B = require("../js/blueprint");
const T = require("../js/track");

function memoryStorage() {
  let raw = null;
  return {
    getItem(key) { assert.equal(key, S.STORAGE_KEY); return raw; },
    setItem(key, value) { assert.equal(key, S.STORAGE_KEY); raw = value; },
    data() { return JSON.parse(raw || "{}"); }
  };
}
function route(w, id) {
  return w.id("street-routes").children.find(button => button.dataset.challenge === id);
}
function mode(w, name) {
  w.doc.querySelectorAll("[data-street-mode]").find(button => button.dataset.streetMode === name).click();
}
function launchMarket(w) {
  route(w, "market").click();
  w.id("contract-launch").click();
}
function layout(w) {
  openBlueprint(w);
  const result = B.decode(w.id("blueprint-export").value);
  w.id("blueprint-close").click();
  return result;
}
function importLayout(w, value) {
  openBlueprint(w);
  edit(w, "blueprint-input", B.encode(value));
  w.id("blueprint-load").click();
}

// These tests drive the actual page callbacks. Pure scoring boundaries and the
// physics of the seven routes are covered separately in street.test.js.
test("the guided first delivery teaches launch and follow, awards medals, and unlocks the next route", () => {
  const storage = memoryStorage(), w = workshop({localStorage: storage});
  assert.equal(w.id("first-run").hidden, false);
  assert.equal(route(w, "lion").disabled, true);
  w.id("guide-action").click();
  assert.equal(w.id("play-panel").hidden, false);
  assert.equal(w.id("track-name").textContent, T.PRESETS.hairpin.name);
  assert.equal(w.id("speed").value, "7");
  assert.match(w.id("guide-title").textContent, /1 \/ 3/);
  w.id("guide-action").click();
  assert.equal(w.id("in-play").textContent, "1");
  assert.match(w.id("guide-title").textContent, /2 \/ 3/);
  w.id("guide-action").click();
  assert.equal(w.id("view-name").textContent, "Follow marble");
  assert.match(w.id("guide-title").textContent, /3 \/ 3/);
  w.settle();
  assert.equal(w.id("finished").textContent, "1");
  assert.match(w.id("feedback-title").textContent, /★★★.*外賣送到/);
  assert.equal(storage.data().medals.market, 3);
  assert.equal(w.id("street-stamps").textContent, "3 / 12");
  assert.equal(route(w, "lion").disabled, false);
  assert.equal(route(w, "kowloon").disabled, true);
  assert.equal(w.id("first-run").hidden, true);
  assert.equal(storage.data().tutorial, true);
  assert.equal(w.id("feedback-next").hidden, false);
  w.id("feedback-next").click();
  assert.equal(w.id("contract-title").textContent, S.MISSIONS[1].name);
  assert.equal(w.id("speed").value, "7");
  assert.equal(w.id("in-play").textContent, "0");
  assert.equal(w.id("finished").textContent, "0");
  assert.equal(w.id("run-feedback").hidden, true);
  assert.equal(storage.data().medals.market, 3);
  assert.equal(w.id("contract-launch").disabled, false);
});

test("delivery launch limits, pause, clear, replay and retry preserve one contract without duplicate awards", () => {
  const storage = memoryStorage(), w = workshop({localStorage: storage});
  route(w, "market").click();
  speed(w, 11.1);
  w.id("contract-launch").click();
  assert.equal(w.id("in-play").textContent, "0");
  assert.match(w.id("toast").textContent, /上限.*11/);
  assert.equal(storage.data().medals.market, undefined);
  speed(w, 7);
  w.id("contract-launch").click();
  w.id("drop").click();
  assert.equal(w.id("in-play").textContent, "1");
  assert.match(w.id("toast").textContent, /一單一粒/);
  w.tick(30);
  w.id("pause").click();
  const held = w.id("stage-clock").textContent;
  w.tick(100);
  assert.equal(w.id("stage-clock").textContent, held);
  assert.equal(w.id("contract-launch").disabled, true);
  w.id("clear").click();
  assert.match(w.id("stage-mode").textContent, /街市第一單/);
  assert.equal(w.id("contract-launch").disabled, false);
  assert.equal(storage.data().medals.market, undefined);
  w.id("pause").click();
  w.id("contract-launch").click();
  speed(w, 10); // Changing the next launch must not alter this delivery's 7 m/s snapshot.
  w.settle();
  assert.equal(storage.data().medals.market, 3);
  assert.match(w.id("feedback-detail").textContent, /7 m\/s 起步/);
  w.id("feedback-replay").click();
  assert.equal(w.id("replay-transport").hidden, false);
  assert.equal(w.id("contract-launch").disabled, true);
  w.settle();
  assert.equal(storage.data().medals.market, 3);
  assert.equal(w.id("street-stamps").textContent, "3 / 12");
  const replayTime = w.id("replay-time").textContent;
  const resultTitle = w.id("feedback-title").textContent;
  speed(w, 12);
  w.id("feedback-retry").click();
  assert.match(w.id("toast").textContent, /上限.*11/);
  assert.equal(w.id("replay-transport").hidden, false, "a rejected retry must preserve the previous replay");
  assert.equal(w.id("replay-time").textContent, replayTime);
  assert.equal(w.id("feedback-title").textContent, resultTitle);
  assert.equal(w.id("run-feedback").hidden, false);
  assert.equal(w.id("finished").textContent, "1");
  speed(w, 7);
  w.id("feedback-retry").click();
  assert.equal(w.id("replay-transport").hidden, true);
  assert.equal(w.id("in-play").textContent, "1");
  assert.match(w.id("stage-mode").textContent, /街市第一單/);
  w.settle();
  assert.equal(w.id("street-stamps").textContent, "3 / 12");
  assert.equal(w.id("contract-launch").disabled, false);
});

test("mission visits restore custom work, and editing during delivery cancels its award", () => {
  const storage = memoryStorage(), w = workshop({localStorage: storage});
  const custom = {name: "九龍塘 / 放學飛橋", height: 5.725, pieces: ["rise", "drive", "jump", "left", "brake"]};
  importLayout(w, custom);
  const saved = storage.data().layout;
  route(w, "market").click();
  assert.equal(storage.data().layout, saved, "selecting a mission must not overwrite custom work");
  w.id("street-free").click();
  assert.deepEqual(layout(w), custom);
  launchMarket(w);
  w.tick(30);
  w.id("piece-grid").children[0].click();
  assert.match(w.id("stage-mode").textContent, /自由工房/);
  assert.equal(w.id("street-contract").hidden, true);
  assert.equal(w.id("in-play").textContent, "0");
  assert.equal(storage.data().medals.market, undefined);
  w.id("drop").click();
  w.settle();
  assert.equal(storage.data().medals.market, undefined, "a finish on the edited course cannot earn a mission medal");
  assert.equal(route(w, "lion").disabled, true);
});

test("precision mode uses the actual adjusted launch speed and saves the measured arrival error", () => {
  const storage = memoryStorage(), w = workshop({localStorage: storage});
  mode(w, "precision");
  route(w, "tea").click();
  assert.match(w.id("stage-goal").textContent, /7\.30/);
  const adjust = delta => w.doc.querySelectorAll("[data-speed-delta]").find(b => b.dataset.speedDelta === String(delta)).click();
  for (let i = 0; i < 10; i++) adjust(-0.1);
  assert.equal(w.id("speed").value, "6");
  adjust(0.1);
  assert.equal(w.id("speed").value, "6.1");
  adjust(-0.1);
  w.id("contract-launch").click();
  w.settle();
  const result = storage.data().precision.tea;
  assert.equal(result.stars, 3);
  assert.ok(result.error <= 0.1);
  assert.match(w.id("feedback-title").textContent, /★★★.*(?:早咗|遲咗|準時)/);
  assert.match(w.id("precision-best").textContent, /個人最佳誤差/);
  assert.deepEqual(storage.data().medals, {}, "precision practice must not unlock delivery missions");
});

test("reload restores the last custom layout and completed guide while preserving delivery medals", () => {
  const storage = memoryStorage(), first = workshop({localStorage: storage});
  launchMarket(first);
  first.settle();
  first.id("guide-dismiss").click();
  first.id("street-free").click();
  const custom = {name: "放學返屋企", height: 3.125, pieces: ["straight", "rise", "brake"]};
  importLayout(first, custom);
  const second = workshop({localStorage: storage});
  assert.deepEqual(layout(second), custom);
  assert.equal(second.id("first-run").hidden, true);
  assert.equal(second.id("street-stamps").textContent, "3 / 12");
  assert.equal(route(second, "lion").disabled, false);
  assert.equal(second.id("undo").disabled, true);
  assert.match(second.id("save-status").textContent, /自動保留/);
});

test("unavailable persistence and throwing optional audio still permit a complete delivery", () => {
  const storage = {getItem() { throw new Error("blocked storage"); }, setItem() { throw new Error("blocked storage"); }};
  const w = workshop({localStorage: storage});
  w.window.AudioContext = class { constructor() { throw new Error("audio disabled"); } };
  w.id("sound-toggle").click();
  assert.equal(w.id("sound-toggle").getAttribute("aria-pressed"), "true");
  assert.match(w.id("save-status").textContent, /保存不可用/);
  launchMarket(w);
  w.settle();
  assert.equal(w.id("finished").textContent, "1");
  assert.equal(w.id("street-stamps").textContent, "3 / 12");
  assert.equal(route(w, "lion").disabled, false);
  assert.equal(w.id("gl-error").hidden, true);
});


test("the prechallenge custom track survives edits and reload, and restoring it is undoable", () => {
  const storage = memoryStorage(), first = workshop({localStorage: storage});
  const custom = {name: "荃灣 / 回家線", height: 4.375, pieces: ["straight", "rise", "left", "drive", "brake"]};
  importLayout(first, custom);
  route(first, "market").click();
  first.id("piece-grid").children[0].click();
  const edited = layout(first);
  assert.notDeepEqual(edited, custom);
  assert.equal(storage.data().layout, B.encode(edited));
  assert.equal(storage.data().backup, B.encode(custom));
  const reopened = workshop({localStorage: storage});
  assert.deepEqual(layout(reopened), edited, "reload resumes the current edited route");
  assert.equal(reopened.id("restore-layout").hidden, false);
  assert.equal(reopened.id("restore-layout").disabled, false);
  reopened.id("restore-layout").click();
  assert.deepEqual(layout(reopened), custom, "the original workshop is retained independently");
  assert.equal(storage.data().layout, B.encode(custom));
  assert.equal(reopened.id("restore-layout").hidden, true);
  assert.equal(reopened.id("undo").disabled, false);
  reopened.id("undo").click();
  assert.deepEqual(layout(reopened), edited, "restoring is one ordinary undoable edit");
  assert.equal(storage.data().backup, B.encode(custom));
  assert.equal(reopened.id("restore-layout").hidden, false);
});
