"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const H = require("../js/hk-sun");
const S = require("../js/simulation");
const M = require("../js/math");
const T = require("../js/terrain");
const Q = require("../js/survey");
const O = require("../js/observatory");

const close = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) <= tolerance, a + " differs from " + b);
const flat = () => T.buildGrid({ number: 13, heightAt: () => -10 }, 16);
function fly(position) {
  const camera = S.homeCamera(T.PRESETS.alpine);
  S.setMode(camera, "fly");
  camera.position = position.slice();
  return camera;
}

test("offline climate and astronomy metadata keeps its date, baseline, reference station and primary sources", () => {
  const reference = H.REFERENCE;
  assert.equal(reference.capturedDate, "2026-11-26");
  assert.equal(reference.climatePeriod, "1991–2020");
  assert.equal(reference.climateStation, "Hong Kong Observatory");
  assert.equal(reference.utcOffset, 8);
  assert.equal(reference.dailyNormals.meanC, 20.9);
  assert.equal(reference.dailyNormals.relativeHumidityPct, 73);
  assert.equal(reference.dailyNormals.cloudPct, 59);
  assert.equal(reference.monthlyNormals.rainMm, 39.3);
  assert.deepEqual([reference.astronomyReference.sunrise, reference.astronomyReference.noon,
    reference.astronomyReference.sunset], ["06:43", "12:10", "17:38"]);
  assert.match(reference.astronomyReference.station, /Observatory headquarters/);
  assert.match(reference.dailyNormals.aggregation, /five-day/);
  assert.ok(Object.isFrozen(reference) && Object.isFrozen(reference.dailyNormals));
  for (const url of Object.values(reference.sourceURLs)) assert.match(url, /^https:\/\/www\.(?:hko\.gov\.hk|gml\.noaa\.gov)\//);
});

test("legacy sun vectors stay bit-for-bit stable and ordinary preset metadata does not opt in", () => {
  // Frozen legacy values keep the original procedural scenes unchanged.
  assert.deepEqual(S.sunDirection(6), [-0.4396340092390482, 0, -0.8981770081227867]);
  assert.deepEqual(S.sunDirection(12), [-0.04935316450960716, 0.5204515530104025, -0.8524637506204868]);
  for (const hour of [0, 6, 12, 16.5, 18, 23.99]) {
    assert.deepEqual(S.sunDirection(hour, { id: "alpine", latitude: 22.3 }), S.sunDirection(hour));
    assert.deepEqual(S.lighting(hour, null), S.lighting(hour));
  }
});

test("Hong Kong's November sun rises in the east, culminates in the south and sets in the southwest", () => {
  const site = H.DEFAULT_SITE, events = H.solarEvents(site);
  const morning = H.position(9, site), noon = H.position(events.noonMinutes / 60, site), evening = H.position(16.5, site);
  assert.ok(morning.direction[0] > 0 && morning.azimuth > 110 && morning.azimuth < 150);
  close(noon.azimuth, 180, 0.01);
  close(noon.elevation, 46.83, 0.1);
  assert.ok(noon.direction[2] > 0, "south points along positive world Z");
  assert.ok(evening.direction[0] < 0 && evening.azimuth > 230 && evening.azimuth < 250);
  assert.ok(H.position(0, site).elevation < -80);
  for (let minute = 0; minute < 1440; minute++) {
    const sun = H.direction(minute / 60, site);
    assert.ok(sun.every(Number.isFinite));
    close(Math.hypot(...sun), 1, 1e-12);
  }
});

test("published HKO sunrise and sunset are reproduced within two minutes at the stated reference coordinates", () => {
  const reference = H.REFERENCE.astronomyReference, result = H.solarEvents(reference);
  close(result.sunriseMinutes, reference.sunriseMinutes, 2);
  close(result.noonMinutes, reference.noonMinutes, 2);
  close(result.sunsetMinutes, reference.sunsetMinutes, 2);
  const eastDam = H.solarEvents();
  close(eastDam.sunriseMinutes, 402, 1);
  close(eastDam.noonMinutes, 730, 1);
  close(eastDam.sunsetMinutes, 1058, 1);
  close(eastDam.daylightMinutes, 656, 1);
  for (const minute of [eastDam.sunriseMinutes, eastDam.sunsetMinutes]) {
    close(H.position(minute / 60).elevation, H.SUNRISE_ELEVATION, 1e-7);
  }
});

test("dates change the solar season, validate leap days, and give explicit polar-day and polar-night results", () => {
  const november = H.solarEvents(), summer = H.solarEvents({ ...H.DEFAULT_SITE, date: "2026-06-21" });
  assert.ok(summer.daylightMinutes > november.daylightMinutes + 140);
  assert.ok(summer.sunriseMinutes < november.sunriseMinutes && summer.sunsetMinutes > november.sunsetMinutes);
  assert.ok(H.direction(12, { date: "2024-02-29" }).every(Number.isFinite));
  assert.ok(H.direction(12, { date: "2000-02-29" }).every(Number.isFinite));
  for (const date of ["2026-02-29", "2100-02-29", "2026-11-31", "2026-13-01", "26/11/2026"]) {
    assert.throws(() => H.direction(12, { date }), RangeError);
  }
  for (const [date, expected] of [["2026-06-21", 1440], ["2026-12-21", 0]]) {
    const result = H.solarEvents({ ...H.DEFAULT_SITE, latitude: 80, date });
    assert.equal(result.sunriseMinutes, null);
    assert.equal(result.sunsetMinutes, null);
    assert.equal(result.daylightMinutes, expected);
  }
  for (const site of [{ latitude: NaN }, { latitude: 91 }, { longitude: 181 }, { utcOffset: Infinity }]) {
    assert.throws(() => H.solarEvents(site), RangeError);
  }
  assert.throws(() => H.direction(NaN), RangeError);
});

test("solar results are independent of the computer timezone and use the explicit Hong Kong clock", () => {
  const source = fs.readFileSync(path.join(__dirname, "../js/hk-sun.js"), "utf8");
  const previous = process.env.TZ;
  let outputs;
  try {
    outputs = [["UTC", 0], ["America/Los_Angeles", 480], ["Asia/Hong_Kong", -480]].map(([zone, offset]) => {
      process.env.TZ = zone;
      assert.equal(new Date("2026-11-26T09:00:00Z").getTimezoneOffset(), offset);
      const module = { exports: {} };
      vm.runInNewContext(source, { module });
      return JSON.stringify([module.exports.direction(9), module.exports.solarEvents()]);
    });
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
  assert.equal(outputs[0], outputs[1]);
  assert.equal(outputs[0], outputs[2]);
  assert.deepEqual(H.direction(9), H.direction(33));
  const utcNine = H.position(9, { ...H.DEFAULT_SITE, utcOffset: 0 });
  assert.ok(utcNine.azimuth > 240, "09:00 UTC is a late-afternoon solar position in Hong Kong");
});

test("the real-site opt-in feeds the same sun into lighting while retaining night and noon colour ranges", () => {
  for (const site of [H.DEFAULT_SITE, { ...H.DEFAULT_SITE, id: "another-real-place", real: true }]) {
    for (const hour of [0, 6.25, 12, 16.5, 18]) {
      assert.deepEqual(S.sunDirection(hour, site), H.direction(hour, site));
      assert.deepEqual(S.lighting(hour, site).sun, H.direction(hour, site));
      for (const color of [S.lighting(hour, site).high, S.lighting(hour, site).low]) {
        assert.ok(color.every(component => component >= 0 && component <= 1));
      }
    }
    assert.equal(S.lighting(0, site).day, 0);
    assert.equal(S.lighting(12, site).day, 1);
    assert.ok(S.lighting(6.25, site).day < S.lighting(6.25).day);
  }
});

test("observatory daylight uses the selected date and distinguishes solar-centre visibility from published limb times", () => {
  const grid = T.buildGrid({ number: 17, heightAt: () => 0 }, 4), eye = [0, 3, 0];
  const november = O.sunWindows(grid, eye, H.DEFAULT_SITE);
  const summer = O.sunWindows(grid, eye, { ...H.DEFAULT_SITE, date: "2026-06-21" });
  assert.equal(november.windows.length, 1);
  assert.ok(november.minutes > 640 && november.minutes < 660);
  assert.ok(summer.minutes > november.minutes + 140);
  const events = H.solarEvents();
  assert.ok(november.windows[0].start > events.sunriseMinutes);
  assert.ok(november.windows[0].end < events.sunsetMinutes);
  assert.deepEqual(O.sunWindows(grid, eye, null), O.sunWindows(grid, eye));
});

test("the observatory panel updates its solar cache on date changes and Face the sun uses that context", () => {
  class Element {
    constructor() {
      this.events = new Map(); this.attributes = new Map(); this.dataset = {};
      this.open = false; this.disabled = false;
      this.style = { values: {}, setProperty(key, value) { this.values[key] = value; } };
    }
    addEventListener(name, fn) { this.events.set(name, fn); }
    emit(name) { this.events.get(name)?.({ target: this }); }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    showModal() { this.open = true; }
    close() { this.open = false; }
    focus() {}
  }
  const elements = new Map(), byId = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const grid = T.buildGrid({ number: 19, heightAt: () => 0 }, 4);
  const state = { site: { ...H.DEFAULT_SITE }, grid, camera: { position: [0, 3, 0], yaw: 0, pitch: 0 },
    world: { style: { name: "East Dam" }, seed: "reference" }, level: 0, hour: 12 + 10 / 60,
    route: Q.buildRoute(grid, [[0, 20], [0, -20]]), distance: 0 };
  const FieldAtlas = { observatory: O, sim: S, math: M, survey: Q };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../js/observatory-panel.js"), "utf8"), { FieldAtlas });
  let visited;
  const panel = FieldAtlas.observatoryPanel.bind(byId, { scene: () => state,
    holdMinute: minute => { state.hour = minute / 60; }, visit: pose => { visited = pose; }, clearInput() {} });
  byId("study-open").emit("click");
  const november = byId("sun-duration").textContent;
  const markerX = parseFloat(byId("skyline-sun").style.values["--sun-x"]);
  assert.ok(markerX > 49 && markerX < 51, "the November noon marker is in the southern half of the skyline");
  state.site.date = "2026-06-21";
  panel.refresh();
  assert.notEqual(byId("sun-duration").textContent, november);
  // Use a view within the manual camera's pitch limits; summer solar noon
  // in Hong Kong can be almost directly overhead.
  state.hour = 9;
  panel.refresh();
  byId("face-sun").emit("click");
  assert.ok(visited);
  close(M.dot(M.direction(visited.yaw, visited.pitch), H.direction(state.hour, state.site)), 1, 1e-7);
  assert.equal(byId("observatory").open, false);
});

test("a real-site home view can use its own focus without moving the original presets", () => {
  const style = { ...T.PRESETS.alpine, start: [72, 80, 110], focus: [0, 20, -50] };
  const camera = S.homeCamera(style);
  assert.deepEqual(camera.focus, style.focus);
  assert.notEqual(camera.focus, style.focus);
  close(M.dot(M.direction(camera.yaw, camera.pitch), M.normalize(M.subtract(style.focus, style.start))), 1);
  S.stepCamera(camera, new Set(), 1 / 60, flat());
  camera.position.forEach((value, axis) => close(value, style.start[axis]));
  assert.deepEqual(S.homeCamera(T.PRESETS.alpine).focus, [-7, 31, -51]);
});

test("flight clears each local water surface and does not put an imaginary lake over dry low ground", () => {
  const grid = flat();
  grid.waterAt = x => x < -10 ? 0 : x > 10 ? 32 : -Infinity;
  for (const [x, visible, expected] of [[-20, true, 2], [20, true, 34], [0, true, -8], [20, false, -8]]) {
    const camera = fly([x, -30, 0]);
    S.stepCamera(camera, new Set(), 0, grid, visible, 8);
    assert.equal(camera.position[1], expected);
  }
  assert.equal(S.waterSurface(grid, 0, 0, 8), -Infinity);
  assert.equal(S.waterSurface(grid, 20, 0, 8), 32);
  assert.equal(S.waterSurface(flat(), 20, 0, 8), 8);
});

test("regional skiffs board a valid sea or reservoir plane and fail without mutating the camera when no water exists", () => {
  const grid = flat();
  grid.waterAt = x => x < -10 ? 0 : x > 10 ? 32 : -Infinity;
  for (const [x, expected] of [[-20, 0], [20, 32]]) {
    const camera = fly([x, 70, 0]);
    assert.equal(S.boardSkiff(camera, grid, 8), true);
    assert.equal(camera.position[0], x);
    assert.equal(camera.position[1], expected + S.SKIFF_EYE);
    assert.equal(camera.mode, "skiff");
  }
  const shore = fly([0, 70, 0]);
  assert.equal(S.boardSkiff(shore, grid, 8), true);
  const level = grid.waterAt(shore.position[0], shore.position[2]);
  assert.ok(Number.isFinite(level));
  assert.equal(shore.position[1], level + S.SKIFF_EYE);
  grid.waterAt = () => -Infinity;
  const dry = fly([0, 70, 0]), before = structuredClone(dry);
  assert.equal(S.boardSkiff(dry, grid, 8), false);
  assert.deepEqual(dry, before);
});

test("skiffs stop at dry strips and different water planes, can reverse away and transfer to flight if drained", () => {
  const grid = flat();
  for (const waterAt of [x => x < 0 || x > 0.3 ? 0 : -Infinity, x => x < 0 ? 0 : 20]) {
    grid.waterAt = waterAt;
    const camera = fly([-0.4, 70, 0]);
    assert.equal(S.boardSkiff(camera, grid, 0), true);
    camera.yaw = camera.targetYaw = Math.PI / 2;
    camera.skiffSpeed = 12;
    S.stepCamera(camera, new Set(["KeyW"]), 0.1, grid);
    assert.ok(camera.position[0] < 0 && camera.position[0] > -1e-6);
    assert.equal(camera.position[1], S.SKIFF_EYE);
    assert.equal(camera.skiffLimit, "Water boundary");
    assert.equal(camera.skiffSpeed, 0);
    const stopped = camera.position[0];
    S.stepCamera(camera, new Set(["KeyS"]), 0.1, grid);
    assert.ok(camera.position[0] < stopped);
    grid.waterAt = () => -Infinity;
    S.stepCamera(camera, new Set(), 0, grid);
    assert.equal(camera.mode, "fly");
  }
});
