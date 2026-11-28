"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const { SITES, LANDMARKS, ASTROPARK_FACILITIES, EARTH_RADIUS_M,
  greatCircle, apparentHeightDeg, landmarkProjection } = require("../js/hk-geography.js");
const near = (actual, expected, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test("Hong Kong sites retain source precision, historical height and unknown Astropark elevation", () => {
  near(SITES.harbour.latitude, 22.293055555555554);
  near(SITES.harbour.longitude, 114.16944444444445);
  assert.equal(SITES.harbour.elevationM, 10.1);
  assert.equal(SITES.harbour.sourceYear, 2018);
  near(SITES.astropark.latitude, 22.376305555555554);
  near(SITES.astropark.longitude, 114.336);
  assert.equal(SITES.astropark.elevationM, null);
  assert.equal(SITES.astropark.sourceYear, null);
  assert.equal(SITES.harbour.hours, 8);
  assert.equal(ASTROPARK_FACILITIES.highPierHeightM, 1.3);
  assert.equal(ASTROPARK_FACILITIES.zoneCount, 3);
  assert.equal(ASTROPARK_FACILITIES.armillaryHeightM, 3.16);
  assert.equal(ASTROPARK_FACILITIES.telescopePierCount, 10);
  assert.equal(ASTROPARK_FACILITIES.binocularApertureMm, 80);
  assert.equal(ASTROPARK_FACILITIES.binocularMagnification, 20);
  for (const item of [...Object.values(SITES), ...LANDMARKS, ASTROPARK_FACILITIES]) {
    assert.ok(Object.isFrozen(item) && Object.isFrozen(item.sourceIds));
    assert.ok(item.sourceIds.length > 0);
  }
});

test("great-circle bearings follow true north, east, south and west, across the date line", () => {
  const origin = { latitude: 0, longitude: 0 };
  for (const [to, bearing] of [[{latitude:1,longitude:0},0], [{latitude:0,longitude:1},90],
    [{latitude:-1,longitude:0},180], [{latitude:0,longitude:-1},270]]) {
    const route = greatCircle(origin, to);
    near(route.bearingDeg, bearing);
    near(route.distanceM, EARTH_RADIUS_M * Math.PI / 180, 1e-7);
  }
  const cross = greatCircle({latitude:0,longitude:179.5}, {latitude:0,longitude:-179.5});
  near(cross.bearingDeg, 90);
  near(cross.distanceM, EARTH_RADIUS_M * Math.PI / 180, 1e-7);
  near(greatCircle(origin, {latitude:0,longitude:90}).distanceM, Math.PI * EARTH_RADIUS_M / 2, 1e-7);
  near(greatCircle(origin, {latitude:0,longitude:180}).distanceM, Math.PI * EARTH_RADIUS_M, 1e-7);
  assert.deepEqual(greatCircle(origin, origin), {bearingDeg:0, distanceM:0});
});

// A separate 3-D Cartesian construction checks the forward-bearing and
// elevation routines without reusing their haversine/angle calculation.
function cartesianObservation(from, target, targetHeight) {
  const rad = value => value * Math.PI / 180;
  const lat = rad(from.latitude), lon = rad(from.longitude);
  const unit = p => {
    const a = rad(p.latitude), b = rad(p.longitude);
    return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
  };
  const a = unit(from), b = unit(target);
  const eye = EARTH_RADIUS_M + (from.elevationM ?? 0) + (from.eyeHeightM ?? 0);
  const radius = EARTH_RADIUS_M + targetHeight;
  const ray = b.map((value, i) => value * radius - a[i] * eye);
  const dot = (u, v) => u.reduce((sum, value, i) => sum + value * v[i], 0);
  const east = dot(ray, [-Math.sin(lon), Math.cos(lon), 0]);
  const north = dot(ray, [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)]);
  const up = dot(ray, a);
  const chord = Math.hypot(...a.map((value, i) => value - b[i]));
  return { bearingDeg: (Math.atan2(east, north) * 180 / Math.PI + 360) % 360,
    elevationDeg: Math.atan2(up, Math.hypot(east, north)) * 180 / Math.PI,
    distanceM: 2 * Math.asin(chord / 2) * EARTH_RADIUS_M };
}

test("harbour landmarks match independent Cartesian sightlines and lie on the correct side of south", () => {
  const expectedBands = {ifc2:[225,235,1250,1450], centralPlaza:[160,170,1400,1600], cheungKong:[205,215,1650,1850]};
  for (const landmark of LANDMARKS) {
    const p = landmarkProjection(SITES.harbour, landmark);
    const reference = cartesianObservation(SITES.harbour, landmark, landmark.heightM);
    near(p.distanceM, greatCircle(landmark, SITES.harbour).distanceM, 1e-7);
    near(p.distanceM, reference.distanceM, 1e-6);
    near(p.bearingDeg, reference.bearingDeg, 1e-8);
    near(p.elevationDeg, reference.elevationDeg, 1e-8);
    const [minBearing,maxBearing,minDistance,maxDistance] = expectedBands[landmark.id];
    assert.ok(p.bearingDeg > minBearing && p.bearingDeg < maxBearing);
    assert.ok(p.distanceM > minDistance && p.distanceM < maxDistance);
    assert.ok(p.elevationDeg > 8 && p.elevationDeg < 20);
    assert.ok(p.baseElevationAssumed && p.approximate);
    assert.equal(p.observerElevationAssumed, false);
    assert.ok(p.baseElevationDeg < 0);
    near(p.heightAngleDeg, p.elevationDeg - p.baseElevationDeg);
  }
});

test("angular building height responds to height, distance and an explicit observer eye height", () => {
  const nearAngle = apparentHeightDeg(1000,100);
  assert.ok(nearAngle > 5.70 && nearAngle < 5.73);
  assert.ok(apparentHeightDeg(1000,200) > nearAngle);
  assert.ok(apparentHeightDeg(2000,100) < nearAngle);
  assert.equal(apparentHeightDeg(1000,0), 0);
  const normal = landmarkProjection(SITES.harbour, LANDMARKS[0]);
  const taller = landmarkProjection({...SITES.harbour,eyeHeightM:1.6}, LANDMARKS[0]);
  assert.ok(taller.elevationDeg < normal.elevationDeg);
  const customBase = landmarkProjection(SITES.harbour, {...LANDMARKS[0],baseElevationM:25,baseElevationAssumed:false});
  assert.equal(customBase.baseElevationAssumed, false);
  assert.ok(customBase.elevationDeg > normal.elevationDeg);
});

test("unknown elevations stay explicit and degenerate headings remain finite", () => {
  const unknown = landmarkProjection(SITES.astropark, LANDMARKS[0]);
  assert.equal(unknown.observerElevationAssumed, true);
  assert.ok(unknown.approximate);
  const top = {latitude:0,longitude:0,heightM:20};
  const colocated = landmarkProjection({latitude:0,longitude:0}, top);
  assert.equal(colocated.distanceM, 0);
  assert.equal(colocated.bearingDeg, 0);
  assert.equal(colocated.elevationDeg, 90);
  assert.equal(colocated.heightAngleDeg, 90);
  const polar = greatCircle({latitude:90,longitude:0}, {latitude:89,longitude:90});
  assert.ok(Number.isFinite(polar.bearingDeg) && Number.isFinite(polar.distanceM));
});

test("invalid geography and height inputs fail before they can create invalid drawing coordinates", () => {
  for (const bad of [{latitude:91,longitude:0}, {latitude:0,longitude:181},
    {latitude:NaN,longitude:0}, {latitude:0,longitude:Infinity}, {latitude:"22",longitude:114}]) {
    assert.throws(() => greatCircle(bad, SITES.harbour), RangeError);
  }
  assert.throws(() => greatCircle(null, SITES.harbour), TypeError);
  assert.throws(() => apparentHeightDeg(-1,20), RangeError);
  assert.throws(() => apparentHeightDeg(100,-20), RangeError);
  assert.throws(() => apparentHeightDeg(Infinity,20), RangeError);
  assert.throws(() => landmarkProjection({...SITES.harbour,elevationM:NaN}, LANDMARKS[0]), RangeError);
  assert.throws(() => landmarkProjection(SITES.harbour, {...LANDMARKS[0],heightM:-1}), RangeError);
});

test("geography works as a local classic script and each numeric source has a documented source record", () => {
  const filename = path.join(__dirname,"..","js","hk-geography.js");
  const source = fs.readFileSync(filename,"utf8");
  const context = vm.createContext({});
  new vm.Script(source).runInContext(context);
  assert.equal(context.OrbitAtlas.hkGeography.SITES.harbour.elevationM, 10.1);
  assert.equal(context.OrbitAtlas.hkGeography.LANDMARKS.length, 3);
  assert.doesNotMatch(source,/https?:\/\/|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|\bimport\s*\(/);
  const docs = fs.readFileSync(path.join(__dirname,"..","docs","HK_GEOGRAPHY.md"),"utf8");
  for (const item of [...Object.values(SITES), ...LANDMARKS, ASTROPARK_FACILITIES]) {
    for (const id of item.sourceIds) assert.ok(docs.includes(id), "Undocumented source: " + id);
  }
});
