"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const vm = require("node:vm");
const environment = require("../js/environment.js");

test("all twelve climate records preserve HKO Observatory 1991–2020 normals and their units", () => {
  // Independently transcribed table rows: mean C, mean RH %, monthly rain mm,
  // mean cloud %. Source: HKO normals.htm Tables 4, 5, 2 and 6 respectively.
  const expected = [
    [16.5, 74, 33.2, 62], [17.1, 79, 38.9, 72], [19.5, 82, 75.3, 77],
    [23.0, 83, 153.0, 77], [26.3, 83, 290.6, 76], [28.3, 82, 491.5, 77],
    [28.9, 81, 385.8, 72], [28.7, 81, 453.2, 70], [27.9, 78, 321.4, 66],
    [25.7, 73, 120.3, 58], [22.2, 72, 39.3, 58], [18.2, 70, 28.8, 57]
  ];
  assert.equal(environment.MONTHS.length, 12);
  assert.equal(environment.NORMAL_PERIOD, "1991–2020");
  assert.match(environment.CLIMATE_LABEL, /1991–2020.*平均/);
  assert.match(environment.SOURCE_URL, /^https:\/\/www\.hko\.gov\.hk\//);
  expected.forEach((row, index) => {
    const climate = environment.getClimate(index + 1);
    assert.equal(climate.month, index + 1);
    assert.ok(climate.name);
    assert.deepEqual([climate.temperatureC, climate.relativeHumidityPercent, climate.rainfallMm, climate.cloudPercent], row);
  });
  assert.equal(Math.round(environment.MONTHS.reduce((total, month) => total + month.rainfallMm, 0) * 10) / 10, 2431.3);
  // The published annual normal is 2431.2 mm: independently rounded monthly
  // entries sum to 2431.3 mm. Do not "correct" a monthly source value to fit it.
});

test("climate data cannot be changed by one view and invalid month inputs fail explicitly", () => {
  assert.ok(Object.isFrozen(environment.MONTHS));
  assert.throws(() => environment.MONTHS.push({}), TypeError);
  for (let month = 1; month <= 12; month++) {
    const climate = environment.getClimate(month);
    assert.ok(Object.isFrozen(climate));
    assert.throws(() => { climate.temperatureC = 100; }, TypeError);
  }
  for (const bad of [0, 13, -1, 1.5, "1", null, undefined, NaN, Infinity, {}]) {
    assert.throws(() => environment.getClimate(bad), RangeError);
  }
});

test("Hong Kong device time is UTC+8 across midnight, year boundaries and leap day", () => {
  const fixtures = [
    ["2026-11-26T15:59:59Z", { year: 2026, month: 11, day: 26, weekday: 4, hour: 23, minute: 59, second: 59 }],
    ["2026-11-26T16:05:09Z", { year: 2026, month: 11, day: 27, weekday: 5, hour: 0, minute: 5, second: 9 }],
    ["2026-12-31T16:00:00Z", { year: 2027, month: 1, day: 1, weekday: 5, hour: 0, minute: 0, second: 0 }],
    ["2024-02-28T16:00:00Z", { year: 2024, month: 2, day: 29, weekday: 4, hour: 0, minute: 0, second: 0 }],
    ["2024-02-29T16:00:00Z", { year: 2024, month: 3, day: 1, weekday: 5, hour: 0, minute: 0, second: 0 }],
    ["1969-12-31T16:00:00Z", { year: 1970, month: 1, day: 1, weekday: 4, hour: 0, minute: 0, second: 0 }]
  ];
  for (const [iso, expected] of fixtures) {
    const date = new Date(iso), before = date.getTime();
    assert.deepEqual(environment.hongKongParts(date), { ...expected, utcOffsetMinutes: 480 });
    assert.equal(date.getTime(), before);
  }
  const crossRealmDate = vm.runInNewContext('new Date("2026-11-26T16:05:09Z")');
  assert.deepEqual(environment.hongKongParts(crossRealmDate), environment.hongKongParts(new Date(crossRealmDate.getTime())));
  assert.match(environment.CLOCK_LABEL, /裝置時鐘/);
});

test("Hong Kong time rejects invalid dates and date-shaped objects instead of displaying NaN", () => {
  for (const bad of [null, 0, "2026-01-01", {}, { getTime: () => 0 }]) {
    assert.throws(() => environment.hongKongParts(bad), TypeError);
  }
  for (const bad of [new Date(NaN), new Date(8640000000000000)]) {
    assert.throws(() => environment.hongKongParts(bad), RangeError);
  }
});

test("time labels keep zero padding and validate requested clock fields", () => {
  assert.equal(environment.formatTime({ hour: 0, minute: 5 }), "00:05");
  assert.equal(environment.formatTime({ hour: 23, minute: 59, second: 9 }, true), "23:59:09");
  assert.equal(environment.formatTime(environment.hongKongParts(new Date("2026-01-01T00:00:00Z")), true), "08:00:00");
  for (const bad of [undefined, null, "12:00"]) assert.throws(() => environment.formatTime(bad), TypeError);
  for (const bad of [-1, 24, 1.5, "1", NaN, Infinity]) assert.throws(() => environment.formatTime({ hour: bad, minute: 0 }), RangeError);
  for (const bad of [-1, 60, 0.5, "0", undefined, NaN]) assert.throws(() => environment.formatTime({ hour: 0, minute: bad }), RangeError);
  assert.throws(() => environment.formatTime({ hour: 0, minute: 0 }, true), RangeError);
  assert.throws(() => environment.formatTime({ hour: 0, minute: 0, second: 60 }, true), RangeError);
  assert.throws(() => environment.formatTime({ hour: 0, minute: 0 }, "yes"), TypeError);
});

test("illustrative lighting varies continuously through a day without using rainfall as a probability", () => {
  assert.deepEqual(environment.sceneLight(0), { phase: "night", label: "夜景", daylight: 0, glow: 1, warmth: 0,
    solarAvailable: false, isDaylight: null });
  assert.equal(environment.sceneLight(7).phase, "dawn");
  assert.equal(environment.sceneLight(7).daylight, 0.5);
  assert.equal(environment.sceneLight(12).daylight, 1);
  assert.equal(environment.sceneLight(18).phase, "dusk");
  assert.equal(environment.sceneLight(18).daylight, 0.5);
  assert.deepEqual(environment.sceneLight(23, 59), environment.sceneLight(0));
  const phases = new Set();
  let previous = environment.sceneLight(0);
  for (let minute = 0; minute < 24 * 60; minute++) {
    const light = environment.sceneLight(Math.floor(minute / 60), minute % 60);
    phases.add(light.phase);
    for (const value of [light.daylight, light.glow, light.warmth]) assert.ok(Number.isFinite(value) && value >= 0 && value <= 1);
    assert.equal(light.daylight + light.glow, 1);
    assert.ok(Math.abs(light.daylight - previous.daylight) < 0.013, "no visible jump at a phase boundary");
    previous = light;
  }
  assert.deepEqual([...phases].sort(), ["dawn", "day", "dusk", "night"]);
  assert.match(environment.LIGHTING_NOTE, /美術模擬.*唔代表.*實測光度/);
  for (const bad of [-1, 24, 1.5, "7", undefined, NaN, Infinity]) assert.throws(() => environment.sceneLight(bad), RangeError);
  for (const bad of [-1, 60, 0.5, "0", null, NaN, Infinity]) assert.throws(() => environment.sceneLight(7, bad), RangeError);
});

test("all 365 embedded solar days match the preserved official CSV without a network request", () => {
  const bytes = readFileSync(join(__dirname, "../data/hko-solar-2026.csv"));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), "04eee41ff5d8e0eb249539735233e2619ee767b70d82ff60ed323aa0d024f4bb");
  const lines = bytes.toString("utf8").trim().split(/\r?\n/);
  assert.equal(lines.shift(), "YYYY-MM-DD,RISE,TRAN.,SET");
  assert.equal(lines.length, 365);
  assert.equal(environment.SOLAR2026.length, 12);
  assert.ok(Object.isFrozen(environment.SOLAR2026));
  const toMinutes = value => {
    assert.match(value, /^\d\d:\d\d$/);
    const [hours, minutes] = value.split(":").map(Number);
    return hours * 60 + minutes;
  };
  lines.forEach((line, index) => {
    const [iso, rise, transit, set] = line.split(",");
    const [year, month, day] = iso.split("-").map(Number);
    assert.equal(iso, new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10));
    const expected = { year, month, day, rise: toMinutes(rise), transit: toMinutes(transit), set: toMinutes(set) };
    const events = environment.getSolar(month, day, year);
    assert.deepEqual(events, expected, iso);
    assert.ok(Object.isFrozen(events));
    assert.ok(events.rise < events.transit && events.transit < events.set);
    assert.equal(environment.SOLAR2026[month - 1].length, environment.daysInMonth(month, year) * 3);
    assert.ok(Object.isFrozen(environment.SOLAR2026[month - 1]));
  });
  // Separate published Almanac / HKO press anchors, not derived from the JS.
  assert.deepEqual(environment.getSolar(1, 15), { year: 2026, month: 1, day: 15, rise: 425, transit: 753, set: 1080 });
  assert.deepEqual(environment.getSolar(2, 15), { year: 2026, month: 2, day: 15, rise: 415, transit: 757, set: 1100 });
  assert.deepEqual(environment.getSolar(11, 26), { year: 2026, month: 11, day: 26, rise: 403, transit: 730, set: 1058 });
});

test("solar lookup validates calendar dates and never substitutes 2026 for another year", () => {
  for (const [month, day, year] of [[1, 1, 2025], [12, 31, 2027], [2, 29, 2024], [2, 29, 2000]]) {
    assert.equal(environment.getSolar(month, day, year), null);
  }
  for (const args of [[0, 1], [13, 1], [1, 0], [1, 32], [4, 31], [2, 29], [2, 29, 1900],
    ["1", 1], [1, "1"], [1, 1, "2026"], [1, 1, 0], [1, 1, 10000], [1, 1, NaN], [1, 1.5]]) {
    assert.throws(() => environment.getSolar(...args), RangeError);
  }
  assert.equal(environment.daysInMonth(2, 1900), 28);
  assert.equal(environment.daysInMonth(2, 2000), 29);
  assert.equal(environment.daysInMonth(2, 2026), 28);
  const local = environment.hongKongParts(new Date("2026-01-14T16:00:00Z"));
  assert.deepEqual(environment.getSolar(local.month, local.day, local.year), environment.getSolar(1, 15));
  const nextYear = environment.hongKongParts(new Date("2026-12-31T16:00:00Z"));
  assert.equal(environment.getSolar(nextYear.month, nextYear.day, nextYear.year), null);
});

test("lighting follows exact solar day boundaries while identifying its illustrative dawn and dusk blends", () => {
  for (const solar of [environment.getSolar(1, 15), environment.getSolar(6, 21), environment.getSolar(11, 26)]) {
    const at = time => environment.sceneLight(Math.floor(time / 60), time % 60, solar);
    assert.equal(at(solar.rise - 1).isDaylight, false);
    assert.equal(at(solar.rise).isDaylight, true);
    assert.equal(at(solar.set - 1).isDaylight, true);
    assert.equal(at(solar.set).isDaylight, false);
    assert.equal(at(solar.rise).phase, "dawn");
    assert.equal(at(solar.set).phase, "dusk");
    assert.equal(at(solar.rise).daylight, 0.5);
    assert.equal(at(solar.set).daylight, 0.5);
    assert.equal(at(solar.transit).daylight, 1);
    assert.equal(at(0).daylight, 0);
    assert.equal(at(1439).daylight, 0);
    let previous = at(0);
    for (let minute = 1; minute < 1440; minute++) {
      const light = at(minute);
      assert.equal(light.solarAvailable, true);
      assert.ok(light.daylight >= 0 && light.daylight <= 1 && light.glow >= 0 && light.glow <= 1);
      assert.ok(Math.abs(light.daylight - previous.daylight) < 0.026);
      previous = light;
    }
  }
  assert.notEqual(environment.sceneLight(6, 0, environment.getSolar(1, 15)).daylight,
    environment.sceneLight(6, 0, environment.getSolar(6, 21)).daylight);
  for (const bad of ["06:00", 1, false]) assert.throws(() => environment.sceneLight(12, 0, bad), TypeError);
  for (const bad of [{}, { rise: NaN, transit: 720, set: 1000 }, { rise: 400, transit: 300, set: 1000 },
    { rise: 400, transit: 720, set: 720 }, { rise: 400, transit: 720, set: 1440 }]) {
    assert.throws(() => environment.sceneLight(12, 0, bad), RangeError);
  }
});

test("the environment module boots as a classic offline script and never uses host-local date getters", () => {
  const source = readFileSync(join(__dirname, "../js/environment.js"), "utf8");
  class NoLocalDate extends Date {}
  for (const method of ["getFullYear", "getMonth", "getDate", "getDay", "getHours", "getMinutes", "getSeconds"]) {
    NoLocalDate.prototype[method] = () => { throw Error("Host timezone must not be read"); };
  }
  const browser = { Date: NoLocalDate };
  vm.runInNewContext(source, browser, { filename: "environment.js" });
  assert.equal(typeof browser.TwistEnvironment.hongKongParts, "function");
  const parts = browser.TwistEnvironment.hongKongParts(new NoLocalDate("2026-11-26T16:05:09Z"));
  assert.equal(browser.TwistEnvironment.formatTime(parts, true), "00:05:09");
  assert.equal(parts.day, 27);
  assert.equal(browser.TwistEnvironment.getClimate(11).temperatureC, 22.2);
  assert.equal(browser.TwistEnvironment.sceneLight(12).daylight, 1);
  assert.equal(browser.TwistEnvironment.getSolar(11, 26).rise, 403);
});
