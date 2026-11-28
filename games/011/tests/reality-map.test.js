"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const geo = require("../js/geography.js");
const history = require("../js/history.js");
const map = require("../js/reality-map.js");

const close = (a, b, epsilon = 1e-8) => assert.ok(Math.abs(a - b) < epsilon, `${a} differs from ${b}`);

test("atlas projection, pointer zoom and resize preserve the geographic point under the cursor", () => {
  for (const kind of ["city", "local", "region"]) {
    const view = map.fit(kind, 900, 560);
    const source = { lat: 22.3019444444, lon: 114.1741666667 };
    const screen = map.toScreen(view, source), recovered = map.fromScreen(view, screen.x, screen.y);
    close(source.lat, recovered.lat); close(source.lon, recovered.lon);
    const before = map.fromScreen(view, 230, 165);
    map.zoom(view, .6, 230, 165);
    const after = map.fromScreen(view, 230, 165);
    close(before.lat, after.lat); close(before.lon, after.lon);
    const centre = { cx: view.cx, cz: view.cz }, zoomRatio = view.unit / view.baseUnit;
    map.resize(view, 390, 460);
    close(view.cx, centre.cx); close(view.cz, centre.cz); close(view.unit / view.baseUnit, zoomRatio);
    const scale = map.scale(view);
    close(scale.km, scale.pixels * view.unit);
    assert.ok(scale.pixels > 0 && scale.pixels <= 110.000001);
  }
});

test("atlas pan moves a map point with the finger and invalid zoom input cannot poison the view", () => {
  const view = map.fit("city", 390, 460), place = geo.ORIGIN;
  const before = map.toScreen(view, place);
  map.pan(view, 45, -20);
  const after = map.toScreen(view, place);
  close(after.x - before.x, 45); close(after.y - before.y, -20);
  const previous = JSON.stringify(view);
  for (const factor of [NaN, Infinity, 0, -1]) map.zoom(view, factor);
  assert.equal(JSON.stringify(view), previous);
  map.zoom(view, 1e-9); close(view.unit, view.baseUnit / 8);
  map.zoom(view, 1e9); close(view.unit, view.baseUnit * 3);
});

test("all moments of the historical day fit the regional map on desktop and portrait screens", () => {
  for (const [width, height] of [[1100, 560], [390, 460]]) {
    const view = map.fit("region", width, height);
    for (let minute = 0; minute <= 1440; minute += 30) {
      const location = history.at(minute), p = map.toScreen(view, location);
      assert.ok(p.x >= 10 && p.x <= width - 10, "storm horizontally clipped at " + minute);
      assert.ok(p.y >= 50 && p.y <= height - 45, "storm vertically clipped at " + minute);
    }
  }
});

test("map picking returns an actual visible place and scale presets do not expose hidden stations", () => {
  const hko = geo.PLACES.find(p => p.id === "hko");
  assert.ok(hko, "verified HKO station must be present in the atlas");
  const view = map.fit("city", 900, 560), p = map.toScreen(view, hko);
  assert.equal(map.pick(view, p.x, p.y).id, "hko");
  assert.equal(map.pick(view, -10000, -10000), null);
  assert.ok(map.places("local").some(p => p.id === "waglan"));
  assert.ok(!map.places("region").some(p => p.id === "waglan"));
});

test("historic sunrise and sunset control only the map palette, with both long nights remaining dark", () => {
  assert.equal(map.daylight(0), 0); assert.equal(map.daylight(1440), 0);
  assert.equal(map.daylight(780), 1);
  close(map.daylight(history.DAYLIGHT.sunrise), .5);
  close(map.daylight(history.DAYLIGHT.sunset), .5);
  assert.notEqual(map.palette(70).water, map.palette(780).water);
  const original = JSON.stringify(history.OBSERVATIONS);
  for (let minute = 0; minute <= 1440; minute += 5) map.palette(minute);
  assert.equal(JSON.stringify(history.OBSERVATIONS), original);
});
