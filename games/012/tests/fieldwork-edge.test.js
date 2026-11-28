"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { WIDTH, HEIGHT, PIXELS_PER_DEGREE, STORAGE_KEY, FIELD_JOBS, projectHorizontal,
  angleDifference, shadowAt, skyPalette, assessCapture, readJournal, FieldJournal, openingScene } = require("../js/fieldwork.js");
const { SITES } = require("../js/hk-geography.js");
const { HKO_SITE, lookupByDate, officialEventDay } = require("../js/hk-reference.js");
const { observerAt, observe, degrees, localDate } = require("../js/sky.js");
const { MIN_DAYS, MAX_DAYS } = require("../js/time.js");

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);
}
function aimAt(job, day = job.day) {
  const sight = observe(job.target, observerAt(day, SITES[job.siteId]));
  return { snapshot: { siteId: job.siteId, target: job.target, day },
    bearing: degrees(sight.azimuth), elevation: degrees(sight.altitude) };
}

test("the angular field wraps through north without a discontinuity inside the 90-degree view", () => {
  const point = projectHorizontal(1, 7, 359, 5);
  near(point.deltaAzimuth, 2);
  near(point.deltaAltitude, 2);
  near(point.x, WIDTH / 2 + 2 * PIXELS_PER_DEGREE);
  near(point.y, HEIGHT / 2 - 2 * PIXELS_PER_DEGREE);
  assert.equal(point.visible, true);
  for (const azimuth of [1 - 720, 1 - 360, 1 + 360, 1 + 720]) {
    assert.deepEqual(projectHorizontal(azimuth, 7, 359, 5), point);
  }
  assert.deepEqual(projectHorizontal(1, 7, -1, 5), point);
  near(angleDifference(359, 1), -2);
  near(angleDifference(180, 0), -180);
  near(angleDifference(-180, 0), -180);
});

test("horizontal projection includes exact frame edges and rejects points just outside them", () => {
  const halfHeight = HEIGHT / (2 * PIXELS_PER_DEGREE);
  for (const sign of [-1, 1]) {
    const corner = projectHorizontal(180 + sign * 45, 20 + sign * halfHeight, 180, 20);
    near(corner.x, sign === -1 ? 0 : WIDTH);
    near(corner.y, sign === -1 ? HEIGHT : 0);
    assert.equal(corner.visible, true);
    assert.equal(projectHorizontal(180 + sign * (45 + 1e-6), 20, 180, 20).visible, false);
    assert.equal(projectHorizontal(180, 20 + sign * (halfHeight + 1e-6), 180, 20).visible, false);
  }
  const horizon = projectHorizontal(200, 0, 200, 5);
  near(horizon.y, HEIGHT / 2 + 5 * PIXELS_PER_DEGREE);
  const zenith = projectHorizontal(0, 90, 0, 90);
  near(zenith.x, WIDTH / 2); near(zenith.y, HEIGHT / 2);
});

test("projection rejects nonnumeric and nonfinite coordinates without leaking NaN into SVG", () => {
  for (const invalid of [NaN, Infinity, -Infinity, undefined, null, "0", {}]) {
    for (let index = 0; index < 4; index++) {
      const angles = [180, 30, 180, 30]; angles[index] = invalid;
      assert.equal(projectHorizontal(...angles), null);
    }
  }
});

test("a vertical rod casts its shadow opposite the Sun with the correct length and cardinal components", () => {
  const cases = [[0, 0, -1], [90, -1, 0], [180, 0, 1], [270, 1, 0]];
  for (const [azimuth, east, north] of cases) {
    const shadow = shadowAt(45, azimuth);
    near(shadow.lengthM, 1);
    near(shadow.eastM, east); near(shadow.northM, north);
    near(shadow.directionDeg, (azimuth + 180) % 360);
    const doubled = shadowAt(45, azimuth, 2);
    near(doubled.lengthM, 2 * shadow.lengthM);
    near(doubled.eastM, 2 * shadow.eastM); near(doubled.northM, 2 * shadow.northM);
    assert.deepEqual(shadowAt(45, azimuth - 360), shadow);
  }
  near(shadowAt(30, 90).lengthM, Math.sqrt(3));
  near(shadowAt(60, 90).lengthM, 1 / Math.sqrt(3));
});

test("shadow geometry handles the horizon, zenith and invalid rod heights", () => {
  for (const altitude of [-90, -0.001, 0, 90.001, NaN, Infinity]) assert.equal(shadowAt(altitude, 180), null);
  for (const height of [-1, 0, NaN, Infinity, "1"]) assert.equal(shadowAt(45, 180, height), null);
  for (const azimuth of [NaN, Infinity, undefined]) assert.equal(shadowAt(45, azimuth), null);
  const overhead = shadowAt(90, 45);
  near(overhead.lengthM, 0, 1e-12);
  for (const altitude of [1e-9, 0.1, 89.999, 90]) {
    const shadow = shadowAt(altitude, 114);
    assert.ok(Object.values(shadow).every(Number.isFinite));
    near(Math.hypot(shadow.eastM, shadow.northM) / (shadow.lengthM || 1), shadow.lengthM ? 1 : 0);
  }
});

test("all field missions stay on their named HKT date and can be completed with half-degree controls", () => {
  assert.equal(new Set(FIELD_JOBS.map(job => job.id)).size, FIELD_JOBS.length);
  assert.deepEqual(openingScene(), { siteId: FIELD_JOBS[0].siteId, target: FIELD_JOBS[0].target, day: FIELD_JOBS[0].day });
  const winter = lookupByDate("2026-01-01"), summer = lookupByDate("2026-06-21");
  near(FIELD_JOBS[0].day, officialEventDay(winter.date, winter.sun.set) - 15 / 1440);
  near(FIELD_JOBS[2].day, officialEventDay(summer.date, summer.sun.transit));
  for (const job of FIELD_JOBS) {
    assert.equal(localDate(job.day, HKO_SITE).toISOString().split("T")[0], job.date);
    for (const minutes of [-5, -1, 0, 1, 5]) {
      const aim = aimAt(job, job.day + minutes / 1440);
      assert.ok(aim.elevation > 0, "The complete mission window must have a target above the ideal horizon");
      const result = assessCapture(job.id, aim.snapshot,
        Math.round(aim.bearing * 2) / 2, Math.min(90, Math.round(aim.elevation * 2) / 2));
      assert.equal(result.ok, true, job.id + ": " + result.reason);
    }
  }
});

test("capture tolerance includes exact angular and five-minute boundaries despite floating-point roundoff", () => {
  for (const job of FIELD_JOBS) for (const minutes of [-5, 5]) {
    const aim = aimAt(job, job.day + minutes / 1440);
    for (const da of [-4, 4]) {
      // Keep the aiming elevation inside the actual slider range near the zenith.
      const de = aim.elevation + 3 <= 90 ? 3 : -3;
      assert.equal(assessCapture(job.id, aim.snapshot, aim.bearing + da, aim.elevation + de).ok, true,
        `${job.id}: exactly ${da} degrees azimuth, ${de} degrees elevation, ${minutes} minutes`);
    }
    assert.equal(assessCapture(job.id, aim.snapshot, aim.bearing + 4.00001, aim.elevation).ok, false);
    assert.equal(assessCapture(job.id, aim.snapshot, aim.bearing, aim.elevation - 3.00001).ok, false);
  }
  for (const job of FIELD_JOBS) for (const minutes of [-5.001, 5.001]) {
    const aim = aimAt(job, job.day + minutes / 1440);
    assert.equal(assessCapture(job.id, aim.snapshot, aim.bearing, aim.elevation).ok, false);
  }
});

test("capture requires the named site, target and actual year, even when the view is perfectly aligned", () => {
  const job = FIELD_JOBS[0], aim = aimAt(job);
  for (const change of [
    { siteId: "cape" }, { siteId: "hko" }, { siteId: "astropark" }, { siteId: "constructor" },
    { target: "moon" }, { target: "earth" }, { target: "constructor" },
    { day: job.day - 365 }, { day: job.day + 365 }, { day: MIN_DAYS }, { day: MAX_DAYS }
  ]) {
    assert.equal(assessCapture(job.id, { ...aim.snapshot, ...change }, aim.bearing, aim.elevation).ok, false);
  }
  for (const jobId of [null, "", "constructor", "toString"]) {
    assert.equal(assessCapture(jobId, aim.snapshot, aim.bearing, aim.elevation).ok, false);
  }
  for (const invalid of [NaN, Infinity, undefined, null, "9496"]) {
    assert.equal(assessCapture(job.id, { ...aim.snapshot, day: invalid }, aim.bearing, aim.elevation).ok, false);
    assert.equal(assessCapture(job.id, aim.snapshot, invalid, aim.elevation).ok, false);
    assert.equal(assessCapture(job.id, aim.snapshot, aim.bearing, invalid).ok, false);
  }
  for (const turns of [-720, -360, 360, 720]) {
    assert.equal(assessCapture(job.id, aim.snapshot, aim.bearing + turns, aim.elevation).ok, true);
  }
});

test("twilight colors stay finite across their threshold values and at out-of-range solar altitudes", () => {
  for (const altitude of [-90, -18, -6, 0, 12, 90, NaN, undefined]) {
    const palette = skyPalette(altitude);
    for (const color of [palette.top, palette.bottom]) {
      const channels = color.match(/^rgb\((\d+),(\d+),(\d+)\)$/);
      assert.ok(channels, color);
      assert.ok(channels.slice(1).map(Number).every(value => value >= 0 && value <= 255));
    }
  }
  assert.equal(skyPalette(-19).name, "夜晚");
  assert.equal(skyPalette(-3).name, "民用暮光");
  assert.equal(skyPalette(12).name, "日間");
});

test("the field journal rejects malformed badges and preserves valid captures when storage becomes unavailable", () => {
  const ids = FIELD_JOBS.map(job => job.id);
  const encoded = JSON.stringify({ version: 1, captured: [ids[0], "constructor", ids[0], null, ids[1]] });
  assert.deepEqual(readJournal(encoded), ids.slice(0, 2));
  for (const raw of [null, undefined, "", "{", "[]", "{}", "null", '{"version":2,"captured":[]}']) {
    assert.deepEqual(readJournal(raw), []);
  }
  let saved = encoded, blocked = false, writes = 0;
  const storage = {
    getItem(key) { assert.equal(key, STORAGE_KEY); if (blocked) throw new Error("Storage denied"); return saved; },
    setItem(key, value) { assert.equal(key, STORAGE_KEY); if (blocked) throw new Error("Storage denied"); saved = value; writes++; }
  };
  const journal = new FieldJournal(storage);
  assert.deepEqual(journal.captured, ids.slice(0, 2));
  assert.equal(journal.record("constructor"), false);
  assert.equal(writes, 0);
  blocked = true;
  assert.equal(journal.record(ids[2]), true);
  assert.equal(journal.persistent, false);
  assert.deepEqual(journal.captured, ids);
  blocked = false;
  assert.equal(journal.record(ids[2]), false);
  assert.equal(journal.persistent, true);
  assert.deepEqual(readJournal(saved), ids);
});
