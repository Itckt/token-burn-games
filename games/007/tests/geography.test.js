"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const geography = require("../js/geography.js");
const provenance = require("../data/geography-provenance.json");

const near = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be within ${tolerance} of ${expected}`);
const pointNear = (a, b, tolerance) => a.forEach((value, i) => near(value, b[i], tolerance));

function ringArea(ring) {
  const [x0, y0] = ring[0];
  return Math.abs(ring.slice(1).reduce((area, b, i) => {
    const a = ring[i];
    return area + (a[0] - x0) * (b[1] - y0) - (b[0] - x0) * (a[1] - y0);
  }, 0) / 2);
}

function onSegment(point, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(point[0] - a[0] - t * dx, point[1] - a[1] - t * dy);
}

function strictlyCrosses(a, b, c, d) {
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < -1e-8 && side(c, d, a) * side(c, d, b) < -1e-8;
}

test("two finite north-up HK1980 extracts contain real named roads and complete landmark footprints", () => {
  assert.equal(geography.CRS, "EPSG:2326");
  assert.equal(geography.SNAPSHOT_DATE, "2026-11-26");
  assert.deepEqual(geography.SCENES.map(scene => scene.id), ["tst", "ymt"]);
  const sourceIds = new Set(geography.SOURCES.map(source => source.id));
  const allLandmarks = new Set();
  for (const scene of geography.SCENES) {
    assert.equal(geography.getScene(scene.id), scene);
    assert.ok(scene.zh && scene.en);
    const [xmin, ymin, xmax, ymax] = scene.bounds;
    assert.ok(xmin > 800000 && ymin > 800000 && xmax > xmin && ymax > ymin);
    const checkPoint = point => {
      assert.ok(Array.isArray(point) && point.length === 2 && point.every(Number.isFinite));
      assert.ok(point[0] >= xmin && point[0] <= xmax && point[1] >= ymin && point[1] <= ymax,
        `${scene.id}: ${point} lies outside the crop`);
    };
    assert.equal(new Set(scene.roads.map(road => road.id)).size, scene.roads.length);
    assert.equal(new Set(scene.buildings.map(building => building.id)).size, scene.buildings.length);
    for (const road of scene.roads) {
      assert.ok(road.zh && road.en && road.paths.length);
      checkPoint(road.labelPoint);
      let labelDistance = Infinity;
      for (const line of road.paths) {
        assert.ok(line.length >= 2);
        line.forEach(checkPoint);
        for (let i = 1; i < line.length; i++) {
          assert.notDeepEqual(line[i], line[i - 1]);
          labelDistance = Math.min(labelDistance, onSegment(road.labelPoint, line[i - 1], line[i]));
        }
      }
      assert.ok(labelDistance < 0.08, `${road.en}: rounded label anchor must remain on its road`);
    }
    const ids = new Set(scene.landmarks.map(landmark => landmark.id));
    for (const building of scene.buildings) {
      assert.ok(building.rings.length);
      for (const ring of building.rings) {
        assert.ok(ring.length >= 4);
        ring.forEach(checkPoint);
        assert.deepEqual(ring[0], ring.at(-1));
        assert.ok(ringArea(ring) > 0.1, building.id + " needs a nondegenerate footprint");
        // Simplification must not create a bow-tie or other crossing outline.
        for (let i = 0; i < ring.length - 1; i++) for (let j = i + 2; j < ring.length - 1; j++) {
          if (i === 0 && j === ring.length - 2) continue;
          assert.equal(strictlyCrosses(ring[i], ring[i + 1], ring[j], ring[j + 1]), false,
            building.id + " must preserve simple polygon topology");
        }
      }
      if (building.landmarkId) assert.ok(ids.has(building.landmarkId));
    }
    for (const landmark of scene.landmarks) {
      assert.ok(!allLandmarks.has(landmark.id));
      allLandmarks.add(landmark.id);
      checkPoint(landmark.point);
      assert.ok(landmark.zh && landmark.en && landmark.facts.length >= 1);
      assert.ok(landmark.sourceIds.includes("buildings"));
      assert.ok(landmark.sourceIds.every(id => sourceIds.has(id)));
      assert.ok(scene.buildings.some(building => building.landmarkId === landmark.id));
    }
  }
  assert.deepEqual([...allLandmarks], ["clocktower", "starferry", "culturalcentre", "spacemuseum", "artmuseum", "theatre", "redbrick"]);
  const names = id => geography.getScene(id).roads.map(road => road.en);
  for (const name of ["SALISBURY ROAD", "NATHAN ROAD", "CANTON ROAD", "KOWLOON PARK DRIVE"]) assert.ok(names("tst").includes(name));
  for (const name of ["WATERLOO ROAD", "SHANGHAI STREET", "RECLAMATION STREET", "NATHAN ROAD"]) assert.ok(names("ymt").includes(name));
});

test("landmark anchors retain the independently retrieved source locations and metre-scale relationships", () => {
  const tst = geography.getScene("tst"), ymt = geography.getScene("ymt");
  const at = (scene, id) => scene.landmarks.find(landmark => landmark.id === id).point;
  // Original CSDI polygon centroids, captured 2026-11-26: their feature IDs are
  // recorded below and in the provenance file, not guessed latitude/longitude.
  pointNear(at(tst, "clocktower"), [835512.0, 817186.3], 0.05);
  pointNear(at(tst, "starferry"), [835402.8, 817185.8], 0.05);
  pointNear(at(tst, "spacemuseum"), [835768.2, 817259.8], 0.05);
  pointNear(at(ymt, "theatre"), [835476.5, 819269.2], 0.05);
  pointNear(at(ymt, "redbrick"), [835523.2, 819259.8], 0.05);
  assert.ok(at(tst, "starferry")[0] < at(tst, "clocktower")[0]);
  assert.ok(at(tst, "clocktower")[0] < at(tst, "culturalcentre")[0]);
  assert.ok(at(tst, "culturalcentre")[0] < at(tst, "spacemuseum")[0]);
  near(geography.distance(at(ymt, "theatre"), at(ymt, "redbrick")), 47.638, 0.01);
  const clock = tst.buildings.find(building => building.id === "building-250731");
  assert.equal(clock.landmarkId, "clocktower");
  // Approximately seven-metre sides, rotated in the HK1980 grid. A ten-metre
  // axis-aligned bounding box must not silently replace its true footprint.
  assert.equal(clock.rings[0].length, 5);
  for (let i = 1; i < 5; i++) {
    const metres = geography.distance(clock.rings[0][i - 1], clock.rings[0][i]);
    assert.ok(metres > 6.8 && metres < 7.3);
  }
  assert.ok(ringArea(clock.rings[0]) > 48 && ringArea(clock.rings[0]) < 52);
  const sharedNodes = [
    [tst, "SALISBURY ROAD", "NATHAN ROAD", [835801.6, 817310.4]],
    [tst, "SALISBURY ROAD", "CANTON ROAD", [835515, 817282]],
    [ymt, "WATERLOO ROAD", "SHANGHAI STREET", [835501.8, 819311]],
    [ymt, "WATERLOO ROAD", "RECLAMATION STREET", [835452.3, 819301.8]],
    [ymt, "WATERLOO ROAD", "NATHAN ROAD", [835627.7, 819335.2]]
  ];
  for (const [scene, first, second, point] of sharedNodes) {
    for (const name of [first, second]) {
      assert.ok(scene.roads.find(road => road.en === name).paths.flat().some(p => p[0] === point[0] && p[1] === point[1]),
        `${name} must retain its source road-junction vertex`);
    }
  }
});

test("projection centres the crop and preserves a single metre scale at wide and narrow sizes", () => {
  const scene = { bounds: [0, 0, 100, 50] };
  pointNear(geography.project(scene, [0, 0]), [24, 338]);
  pointNear(geography.project(scene, [100, 50]), [576, 62]);
  pointNear(geography.project(scene, [50, 25]), [300, 200]);
  for (const [width, height, padding] of [[600, 400, 24], [320, 240, 20], [220, 500, 12], [1200, 240, 0]]) {
    for (const real of geography.SCENES) {
      const [xmin, ymin, xmax, ymax] = real.bounds;
      const center = [(xmin + xmax) / 2, (ymin + ymax) / 2];
      const c = geography.project(real, center, width, height, padding);
      pointNear(c, [width / 2, height / 2]);
      const east = geography.project(real, [center[0] + 10, center[1]], width, height, padding);
      const north = geography.project(real, [center[0], center[1] + 10], width, height, padding);
      assert.ok(east[0] > c[0] && north[1] < c[1]);
      near(east[0] - c[0], c[1] - north[1]);
      near(east[1], c[1]);
      near(north[0], c[0]);
      for (const corner of [[xmin, ymin], [xmax, ymax]]) {
        const pixel = geography.project(real.id, corner, width, height, padding);
        assert.ok(pixel[0] >= padding - 1e-8 && pixel[0] <= width - padding + 1e-8);
        assert.ok(pixel[1] >= padding - 1e-8 && pixel[1] <= height - padding + 1e-8);
      }
    }
  }
});

test("native distance and projection reject invalid data instead of placing corrupted markers", () => {
  assert.equal(geography.distance([835000, 817000], [835003, 817004]), 5);
  assert.equal(geography.distance([835000, 817000], [835000, 817000]), 0);
  assert.equal(geography.distance([-3, -4], [0, 0]), 5);
  for (const id of ["", "other", "constructor", "__proto__", null, 0, {}]) assert.equal(geography.getScene(id), null);
  for (const point of [null, [], [1], [1, 2, 3], [NaN, 1], [Infinity, 2], ["1", 2]]) {
    assert.throws(() => geography.distance(point, [0, 0]), TypeError);
    assert.throws(() => geography.distance([0, 0], point), TypeError);
    assert.throws(() => geography.project("tst", point), TypeError);
  }
  for (const scene of [null, "missing", {}, { bounds: [0, 0, 0, 1] }, { bounds: [0, 0, 1, Infinity] }]) {
    assert.throws(() => geography.project(scene, [0, 0]), TypeError);
  }
  for (const size of [[0, 400, 24], [48, 400, 24], [600, 48, 24], [600, 400, -1], [NaN, 400, 24], [600, Infinity, 24]]) {
    assert.throws(() => geography.project("tst", [835512, 817186], ...size), RangeError);
  }
});

test("every shipped source feature is traceable to local provenance and official EPSG2326 queries", () => {
  assert.equal(provenance.crs, geography.CRS);
  assert.equal(provenance.units, "metres");
  assert.equal(provenance.snapshotDate, geography.SNAPSHOT_DATE);
  assert.deepEqual(provenance.sources, geography.SOURCES);
  assert.deepEqual(provenance.attribution, geography.ATTRIBUTION);
  assert.match(geography.ATTRIBUTION.en, /Government of the Hong Kong Special Administrative Region/);
  assert.match(geography.ATTRIBUTION.en, /CSDI Portal/);
  assert.match(geography.ATTRIBUTION.en, /Intellectual property rights/);
  assert.equal(provenance.licence.url, "https://portal.csdi.gov.hk/csdi-webpage/doc/TNC");
  assert.equal(new Set(geography.SOURCES.map(source => source.id)).size, geography.SOURCES.length);
  for (const source of geography.SOURCES) {
    assert.ok(source.zh && source.en && source.provider);
    assert.equal(new URL(source.url).protocol, "https:");
  }
  for (const scene of geography.SCENES) {
    const record = provenance.scenes.find(item => item.id === scene.id);
    assert.deepEqual(record.bounds, scene.bounds);
    for (const url of [record.roadQueryUrl, record.buildingQueryUrl]) {
      const query = new URL(url);
      assert.equal(query.hostname, "portal.csdi.gov.hk");
      assert.equal(query.searchParams.get("returnGeometry"), "true");
      assert.equal(query.searchParams.get("outSR"), "2326");
      assert.equal(query.searchParams.get("inSR"), "2326");
    }
    for (const road of scene.roads) {
      assert.ok(record.roadFeatureIds[road.id].length > 0);
      assert.ok(record.roadFeatureIds[road.id].every(feature => Number.isInteger(feature.objectId) && feature.streetCentrelineId));
    }
    assert.equal(record.buildingFeatures.length, scene.buildings.length);
    for (const building of scene.buildings) {
      const feature = record.buildingFeatures.find(item => item.id === building.id);
      assert.equal(building.id, "building-" + feature.objectId);
      assert.ok(Number.isInteger(feature.buildingId) && feature.geoRefNo);
      assert.equal(feature.retainedVertices, building.rings.reduce((sum, ring) => sum + ring.length, 0));
      assert.ok(feature.originalVertices >= feature.retainedVertices);
    }
    for (const landmark of scene.landmarks) {
      const marker = record.markerDerivation.find(item => item.id === landmark.id);
      const feature = record.buildingFeatures.find(item => item.objectId === marker.sourceObjectId);
      assert.ok(feature);
      assert.match(marker.method, /centroid/);
      assert.match(marker.method, /not an entrance/);
    }
  }
});

test("data remains immutable in both CommonJS and a plain offline script context", () => {
  assert.ok(Object.isFrozen(geography.SCENES));
  assert.ok(Object.isFrozen(geography.SCENES[0].buildings[0].rings[0][0]));
  assert.throws(() => { geography.SCENES[0].landmarks[0].point[0] = 0; }, TypeError);
  assert.throws(() => { geography.SOURCES.push({}); }, TypeError);
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/geography.js"), "utf8"), context);
  assert.equal(context.TwistGeography.SCENES.length, 2);
  assert.equal(context.TwistGeography.getScene("ymt").landmarks[0].id, "theatre");
  assert.equal(context.TwistGeography.distance([1, 2], [4, 6]), 5);
});
