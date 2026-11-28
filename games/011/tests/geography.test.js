"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const geo = require("../js/geography");
const sources = require("../data/geography-sources.json");
const close = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);
const place = id => geo.PLACES.find(p => p.id === id);

function inside(point, ring) {
  const x = point.lon, y = point.lat;
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) yes = !yes;
  }
  return yes;
}

function area(ring) {
  const origin = ring[0];
  let value = 0;
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i];
    value += (a[0] - origin[0]) * (b[1] - origin[1]) - (b[0] - origin[0]) * (a[1] - origin[1]);
  }
  return value / 2;
}

test("geography uses real kilometres, north-up orientation and reversible regional coordinates", () => {
  assert.deepEqual(geo.project(geo.ORIGIN), { x: 0, z: 0 });
  const north = geo.project({ lat: geo.ORIGIN.lat + 1, lon: geo.ORIGIN.lon });
  close(north.x, 0);
  close(-north.z, 111.1950802335329, 1e-7);
  assert.ok(geo.project({ lat: geo.ORIGIN.lat, lon: geo.ORIGIN.lon + .01 }).x > 1);
  assert.ok(geo.project({ lat: geo.ORIGIN.lat, lon: geo.ORIGIN.lon - .01 }).x < -1);
  // A missed ten-kilometres-per-unit conversion would fail both local anchors.
  close(geo.distance(place("hko"), place("waglan")), 18.8136609281, 1e-7);
  assert.ok(geo.distance(place("hko"), place("clock-tower")) > 1.04);
  assert.ok(geo.distance(place("hko"), place("clock-tower")) < 1.05);
  for (const original of [...geo.PLACES, { lat: 21.0, lon: 117.7 }, { lat: 23.2, lon: 110.6 }]) {
    const projected = geo.project(original), restored = geo.unproject(projected);
    close(restored.lat, original.lat, 1e-10); close(restored.lon, original.lon, 1e-10);
    close(Math.hypot(projected.x, projected.z), geo.distance(geo.ORIGIN, original), 1e-8);
  }
  assert.equal(geo.project({ lat: NaN, lon: 114 }), null);
  assert.equal(geo.unproject({ x: Infinity, z: 0 }), null);
});

test("all geographic view edges fit portrait and landscape canvases without changing the scale", () => {
  for (const kind of ["city", "local", "region"]) for (const [width, height] of [[340, 550], [1200, 680]]) {
    const view = geo.fit(kind, width, height, 28);
    const [west, south, east, north] = geo.EXTENTS[kind];
    assert.ok(view.unit > 0);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      for (const location of [[west + (east - west) * t, south], [west + (east - west) * t, north],
        [west, south + (north - south) * t], [east, south + (north - south) * t]]) {
        const screen = geo.toScreen(view, location);
        assert.ok(screen.x >= 28 - 1e-7 && screen.x <= width - 28 + 1e-7);
        assert.ok(screen.y >= 28 - 1e-7 && screen.y <= height - 28 + 1e-7);
        const restored = geo.fromScreen(view, screen.x, screen.y);
        close(restored.lon, location[0], 1e-9); close(restored.lat, location[1], 1e-9);
      }
    }
    const hko = geo.toScreen(view, place("hko"));
    assert.equal(geo.pick(view, hko.x, hko.y, [place("hko")], 20).id, "hko");
    assert.equal(geo.pick(view, hko.x + 21, hko.y, [place("hko")], 20), null);
  }
  assert.equal(geo.fit("city", 0, 600), null);
});

test("the actual Tsim Sha Tsui street network retains five named junctions", () => {
  const endpoints = name => geo.ROADS.filter(r => r.en === name).flatMap(r => [r.points[0], r.points.at(-1)]);
  for (const [a, b] of [["NATHAN ROAD", "SALISBURY ROAD"], ["NATHAN ROAD", "HAIPHONG ROAD"],
    ["NATHAN ROAD", "CAMERON ROAD"], ["CANTON ROAD", "SALISBURY ROAD"], ["CHATHAM ROAD SOUTH", "SALISBURY ROAD"]]) {
    const points = endpoints(a), neighbours = new Set(endpoints(b).map(p => p.join(",")));
    assert.ok(points.some(p => neighbours.has(p.join(","))), `${a} must meet ${b} at its source coordinate`);
  }
  const nathan = geo.ROADS.filter(r => r.en === "NATHAN ROAD").flatMap(r => r.points);
  assert.ok(Math.max(...nathan.map(p => p[1])) - Math.min(...nathan.map(p => p[1])) > .017);
  assert.ok(geo.ROADS.every(r => r.source === "landsd-roads" && Number.isInteger(r.sourceFeatureId)));
  assert.equal(geo.ROADS.length, sources.counts.roads);
});

test("four station locations preserve the official instrument coordinates and source precision", () => {
  const dms = (d, m, s) => d + m / 60 + s / 3600;
  for (const [id, lat, lon, source] of [
    ["hko", dms(22, 18, 7), dms(114, 10, 27), "hko2018-stations"],
    ["waglan", dms(22, 10, 56), dms(114, 18, 12), "hko2018-wind"],
    ["quarry-bay", dms(22, 17, 28), dms(114, 12, 48), "hko-tide-stations"],
    ["tai-po-kau", dms(22, 26, 33), dms(114, 11, 2), "hko-tide-stations"]
  ]) {
    const station = place(id);
    close(station.lat, lat); close(station.lon, lon);
    assert.equal(station.type, "station"); assert.equal(station.source, source);
    assert.match(station.sourceUrl, /^https:\/\/www\.hko\.gov\.hk\//);
  }
  // The pier is a geographic landmark, not the older Star Ferry anemometer.
  assert.equal(place("star-ferry").type, "landmark");
  assert.ok(geo.distance(place("star-ferry"), { lat: dms(22, 17, 35), lon: dms(114, 10, 7) }) > .04);
});

test("official landmark anchors agree with the actual building outlines and dimensions", () => {
  for (const id of ["clock-tower", "space-museum", "cultural-centre", "star-ferry"]) {
    assert.ok(geo.BUILDINGS.some(b => inside(place(id), b.points) && !(b.holes || []).some(h => inside(place(id), h))), id);
  }
  const tower = geo.BUILDINGS.find(b => b.sourceFeatureId === 250731);
  assert.match(tower.en, /Railway Clock Tower/);
  const projected = tower.points.map(p => { const q = geo.project(p); return [q.x, q.z]; });
  const squareMetres = Math.abs(area(projected)) * 1e6;
  assert.ok(squareMetres > 45 && squareMetres < 55, `actual seven-metre-wide footprint: ${squareMetres} m²`);
  assert.ok(place("clock-tower").lon < place("cultural-centre").lon);
  assert.ok(place("cultural-centre").lon < place("space-museum").lon);
  assert.ok(place("kowloon-park").lat > place("clock-tower").lat);
});

test("coast topology puts the harbour in water while retaining Hong Kong's main land masses", () => {
  const local = geo.LAND.filter(p => p.level === "local");
  const onLand = point => local.some(p => inside(point, p.points) && !(p.holes || []).some(h => inside(point, h)));
  for (const point of [place("hko"), place("clock-tower"), { lon: 114.175, lat: 22.275 },
    { lon: 113.95, lat: 22.26 }, { lon: 113.914, lat: 22.307 }, { lon: 113.98, lat: 22.40 }, { lon: 114.17, lat: 22.45 }]) {
    assert.equal(onLand(point), true, JSON.stringify(point));
  }
  assert.equal(onLand({ lon: 114.17, lat: 22.285 }), false, "Victoria Harbour must remain sea");
  assert.equal(onLand({ lon: 114.3, lat: 22.10 }), false, "open sea south of Hong Kong must remain sea");
  assert.ok(local.every(p => p.views.includes("city") && p.views.includes("local") && !p.views.includes("region")));
  assert.ok(geo.LAND.filter(p => p.level === "region").every(p => p.source === "naturalearth" && p.views.length === 1 && p.views[0] === "region"));
});

test("bundled vector extracts are finite closed polygons with valid courtyard holes and provenance", () => {
  for (const name of ["LAND", "ROADS", "BUILDINGS", "PLACES"]) {
    const items = geo[name];
    assert.equal(new Set(items.map(item => item.id)).size, items.length, name + " identifiers");
    for (const item of items) assert.ok(geo.SOURCES[item.source], item.source);
  }
  let holes = 0;
  for (const group of [geo.LAND, geo.BUILDINGS]) for (const polygon of group) {
    for (const ring of [polygon.points, ...(polygon.holes || [])]) {
      assert.ok(ring.length >= 4);
      assert.deepEqual(ring[0], ring.at(-1));
      assert.ok(Math.abs(area(ring)) > 1e-13);
      for (const [lon, lat] of ring) {
        assert.ok(Number.isFinite(lon) && lon >= 108.5 && lon <= 119.5);
        assert.ok(Number.isFinite(lat) && lat >= 18 && lat <= 26.5);
      }
    }
    for (const hole of polygon.holes || []) {
      assert.ok(inside({ lon: hole[0][0], lat: hole[0][1] }, polygon.points));
      if (polygon.source === "landsd-buildings") holes++;
    }
  }
  assert.equal(holes, 17);
  assert.equal(sources.retrieved, "2026-11-26");
  assert.equal(sources.counts.buildingPolygons, geo.BUILDINGS.length);
  for (const snapshot of Object.values(sources.rawSnapshots)) assert.match(snapshot.sha256, /^[a-f0-9]{64}$/);
});

test("the atlas data loads as an offline classic script without a network or module loader", () => {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/geography.js"), "utf8"), context);
  assert.equal(context.Isobar.geography.ROADS.length, geo.ROADS.length);
  assert.equal(context.Isobar.geography.BUILDINGS.length, geo.BUILDINGS.length);
  assert.equal(context.Isobar.geography.PLACES.find(p => p.id === "hko").lat, geo.ORIGIN.lat);
});
