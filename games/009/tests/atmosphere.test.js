"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../js/atmosphere");
const {near} = require("./numeric");

const november = hour => A.sunPosition({year: 2026, month: 11, day: 26, hour});
function bisect(fn, low, high, rising = true) {
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if ((fn(mid) < 0) === rising) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

test("the approximate sun agrees with HKO's 26 November 2026 sunrise, transit and sunset within four minutes", () => {
  // HKO reference: 06:43 / 12:10 / 17:38 HKT at the Observatory, sea level.
  // Sunrise/set use centre altitude −0.833°, allowing for the upper limb and refraction.
  const rise = bisect(h => november(h).altitude + 0.833, 5, 8);
  const set = bisect(h => november(h).altitude + 0.833, 16, 19, false);
  const noon = bisect(h => november(h).azimuth - 180, 11, 13);
  for (const [actual, expected] of [[rise, 6 + 43 / 60], [noon, 12 + 10 / 60], [set, 17 + 38 / 60]]) {
    assert.ok(Math.abs(actual - expected) * 60 < 4, `calculated ${actual}, reference ${expected}`);
  }
  const transit = november(noon);
  near(transit.azimuth, 180, 1e-7);
  assert.ok(transit.altitude > 46 && transit.altitude < 48);
});

test("sun vectors use east/up/south and low afternoon sun produces the correctly directed longer shadow", () => {
  const morning = november(9), afternoon = november(14), dusk = november(17.1);
  assert.ok(morning.light[0] > 0 && morning.light[1] > 0 && morning.light[2] > 0);
  assert.ok(afternoon.light[0] < 0 && afternoon.light[1] > 0 && afternoon.light[2] > 0);
  assert.ok(dusk.altitude > 0 && dusk.altitude < afternoon.altitude);
  const groundShadowPerMetre = sun => [-sun.light[0] / sun.light[1], -sun.light[2] / sun.light[1]];
  const noonShadow = groundShadowPerMetre(afternoon), duskShadow = groundShadowPerMetre(dusk);
  assert.ok(duskShadow[0] > 0 && duskShadow[1] < 0, "a southwest sun casts a northeast shadow");
  assert.ok(Math.hypot(...duskShadow) > Math.hypot(...noonShadow) * 3);
  for (const sun of [morning, afternoon, dusk, november(20)]) near(Math.hypot(...sun.light), 1, 1e-12);
});

test("calendar validation respects Gregorian leap years and rejects malformed dates, times and coordinates", () => {
  const base = {year: 2026, month: 11, day: 26, hour: 14};
  for (const year of [2000, 2024, 2028]) {
    assert.equal(A.sunPosition({...base, year, month: 2, day: 29}).dayOfYear, 60);
    assert.equal(A.sunPosition({...base, year, month: 3, day: 1}).dayOfYear, 61);
  }
  for (const year of [1900, 2026, 2100]) assert.throws(() => A.sunPosition({...base, year, month: 2, day: 29}), RangeError);
  assert.equal(A.sunPosition({...base, month: 3, day: 1}).dayOfYear, 60);
  for (const bad of [
    {year: NaN}, {year: 2026.5}, {year: 0}, {month: 0}, {month: 13}, {month: 4, day: 31},
    {day: 0}, {hour: 24}, {hour: -1}, {hour: Infinity}, {hour: "14"},
    {latitude: 90.1}, {latitude: NaN}, {latitude: null}, {longitude: -180.1}, {timezone: 15}, {timezone: null}
  ]) assert.throws(() => A.sunPosition({...base, ...bad}), RangeError);
  assert.throws(() => A.sunPosition(null), TypeError);
  // No browser date parsing or machine timezone is used by this calculation.
  assert.deepEqual(A.sunPosition(base), A.sunPosition({...base, ...A.REFERENCE}));
});

test("cloudy rain is authored separately from monthly climate, and custom hours still use physical sunlight", () => {
  const wet = A.environment("july-rain"), dry = A.environment("nov-afternoon");
  assert.equal(wet.climate.monthlyRainMm, 385.8);
  assert.equal(dry.climate.monthlyRainMm, 39.3);
  assert.equal(wet.rain, 0.65);
  assert.equal(dry.rain, 0);
  assert.ok(wet.wetness > dry.wetness && wet.direct < dry.direct);
  const moved = A.environment("nov-afternoon", 17.1, {latitude: 22.3295, longitude: 114.162, timezone: 8});
  const exact = A.sunPosition({year: 2026, month: 11, day: 26, hour: 17.1, latitude: 22.3295, longitude: 114.162, timezone: 8});
  assert.deepEqual(moved.sun, exact);
  assert.deepEqual(moved.light, exact.light);
  assert.ok(moved.direct < dry.direct);
  assert.throws(() => A.environment("missing"), RangeError);
  assert.throws(() => A.environment("nov-afternoon", NaN), RangeError);
  assert.throws(() => A.environment("nov-afternoon", 14, null), TypeError);
});

test("night keeps the real sun below the horizon and supplies explicitly artificial readable fill", () => {
  const night = A.environment("night");
  assert.equal(night.night, true);
  assert.ok(night.sun.altitude < 0 && night.sun.light[1] < 0);
  assert.equal(night.lightSource, "night-fill");
  assert.ok(night.light[1] > 0 && night.ambient >= 0.25 && night.direct > 0);
  near(Math.hypot(...night.light), 1, 1e-12);
  const midday = A.environment("night", 14);
  assert.equal(midday.night, false, "the hour override changes sunlight even on the night preset");
  assert.equal(midday.lightSource, "sun");
  assert.ok(midday.ambient > night.ambient);
});

test("all returned renderer values stay finite and caller edits cannot change the preset definitions", () => {
  for (const preset of A.PRESETS) for (const hour of [0, 6, 12, 18, 23.99]) {
    const e = A.environment(preset.id, hour);
    const numbers = [...e.light, ...e.sky, ...e.sunColor, ...e.fog.color, e.fog.density, e.ambient, e.direct, e.shadow, e.rain, e.wetness];
    assert.ok(numbers.every(Number.isFinite));
    assert.ok(numbers.every(value => value >= -1 && value <= 1));
  }
  const first = A.environment("nov-dusk");
  first.light.fill(0); first.sky.fill(0); first.fog.color.fill(0);
  const second = A.environment("nov-dusk");
  near(Math.hypot(...second.light), 1);
  assert.ok(second.sky.some(value => value > 0));
  assert.ok(second.fog.color.some(value => value > 0));
  assert.equal(A.CLIMATE[5].meanC, 26.3);
  assert.equal(A.CLIMATE[5].rhPercent, 83);
  assert.equal(A.CLIMATE[11].cloudPercent, 58);
});
