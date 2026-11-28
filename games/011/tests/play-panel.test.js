"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const field = require("../js/field");
const math = require("../js/math");
const storm = require("../js/storm");
const { BEST_KEY, WELCOME_KEY } = require("../js/play-panel");
const { createPage } = require("./support/page");

function storage() {
  const values = new Map();
  return { values, getItem: key => values.get(key) ?? null,
    setItem(key, value) { values.set(key, value); }, removeItem(key) { values.delete(key); } };
}
const status = p => p.get("play-panel").dataset.status;
const score = p => Number.parseInt(p.get("play-score").textContent, 10);
const remaining = p => Number.parseFloat(p.get("play-time").textContent);
function start(p, mode) { p.get("play-" + mode).click(); p.step(); }

function finishTraining(p, hudOnly = false) {
  for (const [round, preset] of ["eye", "wall", "band"].entries()) {
    assert.equal(status(p), "active");
    p.data("probe", preset).click(); p.step();
    const local = field.sample(p.last(), field.preset(preset, p.last()));
    assert.equal(p.get("probe-rain").textContent, local.rain.toFixed(1));
    p.get(hudOnly || !(round % 2) ? "play-hud-submit" : "play-submit").click();
    assert.equal(status(p), "feedback");
    assert.equal(p.get("play-next").hidden, false);
    assert.equal(p.get("play-submit").hidden, true);
    assert.equal(Number(p.get("play-progress").getAttribute("aria-valuenow")), round + 1);
    const earned = score(p), roundText = p.get("play-round").textContent;
    p.get("play-hud-submit").fire("click");
    p.step(8000);
    assert.equal(score(p), earned, "repeated confirmation cannot score twice");
    assert.equal(p.get("play-round").textContent, roundText, "feedback waits for an explicit next click");
    p.get(hudOnly || round % 2 ? "play-hud-next" : "play-next").click(); p.step();
  }
  assert.equal(status(p), "complete");
}

// Choose a wet point independently of the game's scoring grid, then use real
// pointer placement through the camera projection instead of a test hook.
function placeWetPoint(p, range) {
  p.run(160, 16);
  const pose = p.last(), current = storm.readings(pose.strength, pose.time);
  const random = storm.randomSource(5901);
  let best = null, wettest = -1;
  for (let i = 0; i < 6000; i++) {
    const r = (range[0] + random() * (range[1] - range[0])) / field.KM_PER_UNIT;
    const angle = random() * math.TAU, point = { x: r * Math.cos(angle), z: r * Math.sin(angle) };
    const rain = field.sampleMetric(pose, point, "rain", current);
    if (rain > wettest) { wettest = rain; best = point; }
  }
  const camera = { yaw: Math.atan2(pose.back[0], pose.back[2]),
    pitch: Math.asin(pose.back[1]), distance: pose.distance };
  const view = math.cameraFrame(camera, 900 / 420);
  const pixel = math.project(view.vp, [best.x, 0, best.z], 900, 420);
  assert.equal(pixel.visible, true);
  const event = { pointerId: 21, button: 0, clientX: pixel.x, clientY: pixel.y };
  p.get("storm-canvas").fire("pointerdown", event);
  p.get("storm-canvas").fire("pointerup", event);
  assert.equal(p.get("probe-rain").textContent, wettest.toFixed(1));
  return best;
}

test("first-visit teaching freezes the scene, isolates shortcuts and can launch training or free exploration", () => {
  const saved = storage(), p = createPage({ welcome: true, storage: saved });
  p.step();
  assert.equal(p.get("welcome-dialog").open, true);
  assert.equal(p.doc.activeElement, p.get("welcome-start"));
  p.step(90000); p.key("ArrowUp"); p.key(" "); p.key("g");
  assert.equal(p.last().time, 0); assert.equal(p.last().signal, 5);
  assert.equal(p.last().imagery, "cloud"); assert.equal(p.frames.size, 0);
  p.get("welcome-start").click(); p.step();
  assert.equal(p.get("welcome-dialog").open, false);
  assert.equal(status(p), "active"); assert.equal(p.get("play-panel").dataset.mode, "training");
  assert.equal(p.get("play-time").textContent, "唔限時");
  assert.equal(p.get("probe-tray").hidden, false);
  assert.equal(saved.getItem(WELCOME_KEY), "seen");
  p.get("play-exit").click(); p.step();
  const again = createPage({ welcome: true, storage: saved }); again.step();
  assert.equal(again.get("welcome-dialog").open, false);
  again.get("tutorial-open").click();
  assert.equal(again.get("welcome-dialog").open, true);
  again.get("welcome-explore").click(); again.step(); again.step(30);
  assert.equal(again.get("play-menu").hidden, false);
  assert.ok(again.last().time > 0, "choosing free exploration resumes the previous playing state");
});

test("three observation rounds give retry feedback, explicit next steps, persistent scores and a clean replay", () => {
  const saved = storage(), p = createPage({ reducedMotion: true, storage: saved });
  start(p, "training");
  p.get("play-hint-toggle").click();
  assert.equal(p.get("play-hint").hidden, false);
  assert.equal(p.get("play-hint-toggle").getAttribute("aria-expanded"), "true");
  p.get("play-submit").click();
  assert.equal(status(p), "active"); assert.equal(score(p), 0);
  assert.match(p.get("play-feedback").textContent, /60\.0 km/);
  assert.equal(p.get("play-next").hidden, true);
  p.step(120000); assert.equal(p.get("play-time").textContent, "唔限時");
  finishTraining(p);
  assert.equal(p.get("play-results").hidden, false);
  assert.equal(p.get("play-retry").hidden, false);
  assert.ok(score(p) >= 250 && score(p) <= 300);
  const earned = score(p), high = JSON.parse(saved.getItem(BEST_KEY));
  assert.equal(high.training, earned); assert.equal(high.rain, 0);
  for (let i = 0; i < 3; i++) assert.match(p.get("play-result-" + i).textContent, /\d+ \/ 100/);
  p.get("play-retry").click(); p.step();
  assert.equal(status(p), "active"); assert.equal(score(p), 0);
  assert.equal(p.get("play-round").textContent, "第 1 / 3 關");
  assert.equal(p.get("play-hint").hidden, true);
  assert.equal(p.get("play-results").hidden, true);
  assert.match(p.get("play-best").textContent, new RegExp("觀測任務 " + earned + " / 300"));
  p.get("play-exit").click(); p.step();
  const reload = createPage({ reducedMotion: true, storage: saved });
  assert.match(reload.get("play-best").textContent, new RegExp("觀測任務 " + earned + " / 300"));
});

test("returning from a mission restores the sandbox, camera, probe, split, layers, light, radar and drift readout", () => {
  const p = createPage({ reducedMotion: true }); p.step();
  p.input("signal", 3); p.input("light-time", 1125); p.data("speed", "0.5").click();
  p.key("d"); p.key("w"); p.get("storm-canvas").fire("wheel", { deltaY: -40, deltaMode: 0 });
  p.key("b"); p.data("site", "campus").click(); p.key("c"); p.input("compare-position", 31);
  p.key("x"); p.input("section-bearing", 55); p.input("section-distance", 24);
  p.key("p"); p.data("probe", "band").click(); p.get("drift-release").click();
  p.data("layer", "grid").click(); p.run(160, 16);
  const before = p.last(), location = p.get("probe-location").textContent;
  const drift = p.get("drift-summary").textContent;
  start(p, "training");
  p.key("o"); p.key("b"); p.key("c"); p.input("compare-position", 77);
  p.input("light-time", 60); p.data("site", "pier").click();
  p.data("layer", "clouds").click(); p.data("layer", "grid").click();
  p.key("x"); p.input("section-bearing", 185); p.input("section-distance", -36);
  p.data("horizon", "60").click();
  p.get("workspace-toggle").click();
  p.run(80, 16); p.get("play-hud-exit").click(); p.step();
  assert.equal(p.get("play-menu").hidden, false); assert.equal(p.get("play-session").hidden, true);
  assert.deepEqual(p.last(), before);
  assert.equal(p.get("probe-location").textContent, location);
  assert.equal(p.get("compare-position").value, "31"); assert.equal(p.get("stage").style["--split"], "31%");
  assert.equal(p.get("light-time").value, "1125");
  assert.equal(p.get("section-bearing").value, "55");
  assert.equal(p.get("section-distance").value, "24");
  for (const [layer, checked] of Object.entries(before.layers)) assert.equal(p.data("layer", layer).checked, checked);
  assert.equal(p.data("site", "campus").getAttribute("aria-pressed"), "true");
  assert.equal(p.get("drift-result").hidden, false); assert.equal(p.get("drift-summary").textContent, drift);
  assert.equal(p.doc.body.dataset.workspace, "advanced");
  assert.equal(p.get("workspace-toggle").getAttribute("aria-expanded"), "true");
  assert.equal(p.doc.activeElement, p.get("play-training"));
  assert.equal(p.data("horizon", "30").getAttribute("aria-pressed"), "true");
  assert.equal(p.data("horizon", "60").getAttribute("aria-pressed"), "false");
  p.get("drift-release").click();
  assert.equal(p.get("drift-summary").textContent, drift,
    "the next release must use the restored duration, not only restore its button label");
});

test("challenge snapshots lock weather, speed, timeline and notebook recall but allow camera and map inspection", () => {
  const p = createPage({ reducedMotion: true }); p.step();
  p.data("capture", "A").click(); start(p, "training");
  const before = p.last();
  for (const id of ["signal", "viewport-signal", "signal-up", "signal-down", "cycle-time", "cycle-play"]) {
    assert.equal(p.get(id).disabled, true, id);
  }
  assert.equal(p.data("recall", "A").disabled, true);
  for (const speed of ["0.5", "1", "2"]) assert.equal(p.data("speed", speed).disabled, true);
  p.key("ArrowDown"); p.key("ArrowUp"); p.key(" ");
  p.data("recall", "A").click(); p.data("stage", "0").click(); p.data("speed", "2").click();
  p.input("signal", 1); p.key("d"); p.key("g"); p.run(120, 16);
  for (const key of ["time", "signal", "strength", "phase", "rainTravel", "speed"]) assert.equal(p.last()[key], before[key]);
  assert.equal(p.get("signal").value, String(before.signal));
  assert.equal(p.last().imagery, "wind"); assert.notDeepEqual(p.last().back, before.back);
  p.data("probe", "eye").click(); p.get("play-submit").click();
  assert.equal(status(p), "feedback"); assert.equal(p.get("signal").disabled, true);
  p.get("play-exit").click();
  assert.equal(p.get("signal").disabled, false); assert.equal(p.data("recall", "A").disabled, false);
});

test("the 60-second challenge counts actual active time independently of playback speed and explicit pauses", () => {
  for (const speed of ["0.5", "2"]) {
    const p = createPage({ reducedMotion: true }); p.data("speed", speed).click(); start(p, "rain");
    const frozen = p.last();
    p.step(2500); assert.equal(remaining(p), 58, "display rounds 57.5 seconds up, not the clamped simulation step");
    assert.equal(p.last().time, frozen.time); assert.equal(p.last().phase, frozen.phase);
    p.data("probe", "band").click();
    const location = p.get("probe-location").textContent, rain = p.get("probe-rain").textContent;
    p.get("play-pause").click(); p.step(90000);
    assert.equal(remaining(p), 58); assert.equal(p.get("play-submit").disabled, true);
    assert.equal(p.get("play-pause-cover").hidden, false);
    assert.equal(p.data("probe", "eye").disabled, true);
    p.data("probe", "eye").click();
    const canvas = p.get("storm-canvas"), tap = { pointerId: 42, button: 0, clientX: 450, clientY: 210 };
    canvas.fire("pointerdown", tap); canvas.fire("pointerup", tap);
    p.key("ArrowRight", { target: canvas, shiftKey: true }); p.step(90000);
    assert.equal(p.get("probe-location").textContent, location);
    assert.equal(p.get("probe-rain").textContent, rain);
    assert.equal(p.last().time, frozen.time); assert.equal(remaining(p), 58);
    p.key(" "); p.step(90000); p.step(500);
    assert.equal(remaining(p), 57); assert.equal(p.get("play-submit").disabled, false);
    assert.equal(p.get("play-pause-cover").hidden, true);
    assert.equal(p.data("probe", "eye").disabled, false);
    p.data("probe", "band").click(); p.get("play-hud-submit").click();
    assert.equal(status(p), "feedback"); const held = remaining(p);
    p.step(90000); assert.equal(remaining(p), held);
    p.get("play-hud-next").click(); p.step(90000); assert.equal(remaining(p), held);
    p.step(1000); assert.equal(remaining(p), held - 1);
  }
});

test("native and fallback fullscreen keep completed mission replay and exit within the visible viewport", async () => {
  for (const fullscreen of ["native", undefined]) {
    const p = createPage({ reducedMotion: true, fullscreen }); p.step();
    start(p, "training");
    await p.get("expand").click().done;
    const viewport = p.get("viewport");
    assert.ok(p.doc.fullscreenElement === viewport || viewport.classList.contains("is-expanded"));
    finishTraining(p, true);
    const retry = p.get("play-hud-retry");
    assert.equal(retry.hidden, false); assert.ok(viewport.contains(retry));
    assert.equal(p.doc.activeElement, retry, "the last next button must focus a visible replay control");
    retry.click(); p.step();
    assert.equal(status(p), "active"); assert.equal(score(p), 0);
    assert.equal(retry.hidden, true); assert.equal(p.get("play-hud-submit").hidden, false);
    p.get("play-hud-exit").click(); p.step();
    assert.equal(p.get("play-session").hidden, true);
    assert.equal(p.doc.activeElement, p.get("storm-canvas"));
    assert.ok(p.doc.fullscreenElement === viewport || viewport.classList.contains("is-expanded"));
  }
});

test("hidden pages, help, tutorial, focus loss and graphics interruptions never spend challenge time", () => {
  const p = createPage({ reducedMotion: true }); start(p, "rain");
  const canvas = p.get("storm-canvas");
  const interruptions = [
    [() => { p.doc.hidden = true; p.doc.fire("visibilitychange"); }, () => { p.doc.hidden = false; p.doc.fire("visibilitychange"); }],
    [() => p.get("help-open").click(), () => p.get("help-close").click()],
    [() => p.get("tutorial-open").click(), () => p.get("welcome-start").click()],
    [() => p.win.fire("blur"), () => p.win.fire("focus")],
    [() => canvas.fire("webglcontextlost"), () => canvas.fire("webglcontextrestored")],
    [() => p.win.fire("pagehide", { persisted: true }), () => p.win.fire("pageshow")]
  ];
  for (const [block, unblock] of interruptions) {
    p.step(1000); const left = remaining(p), round = p.get("play-round").textContent;
    block(); p.step(120000); assert.equal(remaining(p), left);
    unblock(); p.step(120000); assert.equal(remaining(p), left);
    assert.equal(p.get("play-round").textContent, round);
    assert.equal(p.get("play-submit").disabled, false);
    p.step(1000); assert.equal(remaining(p), left - 1);
  }
  assert.equal(status(p), "active"); assert.equal(score(p), 0);
});

test("timed stations use pointer samples, distinct snapshots, visible results and reset correctly after timeout", () => {
  const p = createPage({ reducedMotion: true, storage: storage() }); start(p, "rain");
  const times = [];
  for (const range of [[45, 75], [60, 95], [75, 110]]) {
    times.push(p.last().time);
    placeWetPoint(p, range);
    p.get("play-submit").click();
    assert.equal(status(p), "feedback"); assert.match(p.get("play-feedback").textContent, /測站量到/);
    p.get("play-next").click(); p.step();
  }
  assert.equal(new Set(times).size, 3); assert.equal(status(p), "complete");
  assert.ok(score(p) >= 250 && score(p) <= 300);
  assert.equal(p.get("play-results").hidden, false);
  p.get("play-retry").click(); p.step();
  assert.equal(score(p), 0); assert.equal(remaining(p), 60);
  p.data("probe", "band").click(); p.get("play-submit").click();
  const earned = score(p); p.get("play-next").click(); p.step(); p.step(60000);
  assert.equal(status(p), "expired"); assert.equal(remaining(p), 0); assert.equal(score(p), earned);
  assert.match(p.get("play-result-1").textContent, /未完成/);
  assert.equal(p.get("play-submit").hidden, true); assert.equal(p.get("play-retry").hidden, false);
  p.get("play-retry").click(); p.step();
  assert.equal(status(p), "active"); assert.equal(remaining(p), 60); assert.equal(score(p), 0);
});

test("unavailable WebGL gives a usable sandbox exit and blocked storage keeps completed scores for this page", () => {
  const offline = createPage({ noWebGL: true, welcome: true, storageDenied: true });
  assert.equal(offline.get("welcome-dialog").open, true);
  for (const id of ["welcome-start", "play-training", "play-rain"]) assert.equal(offline.get(id).disabled, true);
  offline.get("welcome-explore").click(); offline.input("signal", 8);
  assert.equal(offline.get("welcome-dialog").open, false);
  assert.equal(offline.get("signal-output").textContent, "08");
  assert.equal(offline.get("play-session").hidden, true); assert.equal(offline.frames.size, 0);
  const p = createPage({ reducedMotion: true, storageDenied: true });
  start(p, "training"); finishTraining(p);
  const earned = score(p);
  assert.match(p.get("play-best").textContent, /今次頁面有效，瀏覽器未能保存/);
  p.get("play-exit").click();
  assert.match(p.get("play-best").textContent, new RegExp("觀測任務 " + earned + " / 300"));
  start(p, "training"); assert.equal(score(p), 0);
  assert.match(p.get("play-best").textContent, new RegExp("觀測任務 " + earned + " / 300"));
});
