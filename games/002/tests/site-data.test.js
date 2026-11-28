"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const site = require("../src/site-data.js");
const raw = require("../data/osm-western-source.json");
const elements = new Map(raw.elements.map(element => [`${element.type}/${element.id}`, element]));
const directFeatures = [site.boundary, ...site.coastline, ...site.water, ...site.roads, ...site.landmarks];

function sourceCoordinates(element) {
  if (element.type === "node") return [[element.lon, element.lat]];
  return element.nodes.map(id => {
    const node = elements.get(`node/${id}`);
    assert.ok(node, `missing source node ${id}`);
    return [node.lon, node.lat];
  });
}
function near(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);
}
function distance(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}
function inside(point, ring) {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > point[1]) !== (b[1] > point[1]) &&
        point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) result = !result;
  }
  return result;
}
function edgeKey(a, b) { return [a, b].sort((x, y) => x - y).join("/"); }

test("bounded OSM snapshot resolves every reference and retains source revisions, dates and attribution", () => {
  assert.equal(elements.size, raw.elements.length, "source IDs are unique");
  assert.equal(site.meta.retrievedDate, raw.provenance.retrievedDate);
  assert.equal(site.meta.license, "ODbL 1.0");
  assert.equal(site.meta.attributionURL, raw.attribution);
  assert.equal(site.meta.licenseURL, raw.license);
  const endOfRetrievalDay = Date.parse(`${raw.provenance.retrievedDate}T23:59:59Z`);
  for (const element of raw.elements) {
    assert.ok(Number.isInteger(element.id) && element.id > 0);
    assert.ok(Number.isInteger(element.version) && element.version > 0);
    assert.ok(Number.isFinite(Date.parse(element.timestamp)));
    assert.ok(Date.parse(element.timestamp) <= endOfRetrievalDay, `${element.type}/${element.id} has a future revision`);
    if (element.type === "node") {
      assert.ok(element.lon > 114 && element.lon < 115 && element.lat > 22 && element.lat < 23);
    } else if (element.type === "way") {
      assert.ok(element.nodes.length >= 2);
      for (const id of element.nodes) assert.ok(elements.has(`node/${id}`));
    } else {
      for (const member of element.members) assert.ok(elements.has(`${member.type}/${member.ref}`));
    }
  }
  for (const receipt of raw.provenance.sources) {
    assert.match(receipt.url, /^https:\/\/api\.openstreetmap\.org\/api\/0\.6\//);
    assert.match(receipt.sha256, /^[a-f0-9]{64}$/);
    assert.ok(receipt.bytes > 0 && receipt.bytes < 2_000_000);
    if (receipt.url.includes("bbox=")) {
      const [west, south, east, north] = new URL(receipt.url).searchParams.get("bbox").split(",").map(Number);
      assert.ok(east - west < 0.01 && north - south < 0.01, "only bounded local extracts are bundled");
    }
  }
});

test("all runtime source features preserve original coordinates, metadata and selected tags", () => {
  for (const feature of directFeatures) {
    const source = elements.get(feature.id);
    assert.ok(source, feature.id);
    assert.equal(feature.osmId, source.id);
    assert.equal(feature.version, source.version);
    assert.equal(feature.timestamp, source.timestamp);
    for (const [key, value] of Object.entries(feature.tags)) assert.equal(value, source.tags[key]);
    if (source.type !== "relation") {
      const original = sourceCoordinates(source);
      if (feature.id === "way/1117392693") {
        const retained = original.filter(point => point[0] <= 114.140);
        assert.deepEqual(feature.coordinates, retained);
        const first = original.findIndex(point => point[0] === retained[0][0] && point[1] === retained[0][1]);
        assert.deepEqual(original.slice(first, first + retained.length), retained, "trimmed coast keeps a consecutive source segment");
      } else assert.deepEqual(feature.coordinates, original, feature.id);
    }
    if (feature.geometryType === "Polygon") assert.deepEqual(feature.coordinates[0], feature.coordinates.at(-1));
    assert.ok(feature.coordinates.some(point => point[0] === feature.labelPosition[0] && point[1] === feature.labelPosition[1]), "labels retain a real source vertex");
    feature.coordinates.forEach((point, index) => {
      const local = site.localMetres(point);
      near(feature.local[index][0], local.x);
      near(feature.local[index][1], local.z);
    });
  }
  for (const label of site.roadLabels) {
    const road = site.roads.find(feature => feature.id === label.sourceId);
    assert.equal(label.name, road.name);
    assert.equal(label.nameZh, road.nameZh);
    assert.ok(road.coordinates.some(point => point[0] === label.coordinates[0] && point[1] === label.coordinates[1]));
  }
});

test("Green Island closes the actual two-way relation without replacing its outline", () => {
  const island = site.landmarks.find(feature => feature.kind === "island");
  const relation = elements.get("relation/16171714");
  assert.equal(island.id, "relation/16171714");
  assert.deepEqual(island.sourceWays, relation.members.map(member => `${member.type}/${member.ref}`));
  assert.ok(relation.members.every(member => member.role === "outer"));
  const first = sourceCoordinates(elements.get(island.sourceWays[0]));
  const second = sourceCoordinates(elements.get(island.sourceWays[1]));
  assert.deepEqual(first.at(-1), second[0]);
  assert.deepEqual(second.at(-1), first[0]);
  assert.deepEqual(island.coordinates, [...first, ...second.slice(1)]);
  assert.equal(island.coordinates.length, 148);
  assert.equal(island.nameZh, "青洲");
});

test("quay land removes the exact shared harbour edges and does not fill the bay", () => {
  const land = site.landRings[0];
  assert.equal(land.derived, true);
  assert.deepEqual(land.sourceIds, ["way/343471180", "way/912162259"]);
  const expected = new Set();
  for (const id of land.sourceIds) {
    const ids = elements.get(id).nodes;
    for (let i = 1; i < ids.length; i++) {
      const edge = edgeKey(ids[i - 1], ids[i]);
      if (expected.has(edge)) expected.delete(edge); else expected.add(edge);
    }
  }
  const actual = new Set(land.nodeIds.slice(1).map((id, i) => edgeKey(land.nodeIds[i], id)));
  assert.deepEqual(actual, expected, "derived land adds no invented shoreline edges");
  assert.equal(land.nodeIds[0], land.nodeIds.at(-1));
  assert.deepEqual(land.coordinates[0], land.coordinates.at(-1));
  land.nodeIds.forEach((id, index) => assert.deepEqual(land.coordinates[index], sourceCoordinates(elements.get(`node/${id}`))[0]));
  const area = Math.abs(land.local.slice(1).reduce((sum, point, i) => sum + land.local[i][0] * point[1] - point[0] * land.local[i][1], 0)) / 2;
  near(area, 32767.658252, 0.01);
  const bayPoint = site.localMetres(114.1334, 22.2886);
  assert.ok(inside([bayPoint.x, bayPoint.z], site.boundary.local));
  assert.ok(inside([bayPoint.x, bayPoint.z], site.water[0].local));
  assert.equal(inside([bayPoint.x, bayPoint.z], land.local), false, "the site's harbour remains water");
});

test("local metre projection round-trips real vertices and keeps distance at scene scale", () => {
  for (const feature of directFeatures) for (const point of feature.coordinates) {
    const local = site.localMetres(point);
    const restored = site.geographic(local.x, local.z);
    near(restored[0], point[0], 1e-11);
    near(restored[1], point[1], 1e-11);
    near(Math.hypot(local.x, local.z), distance(site.origin, point), 0.15);
    const world = site.toStage(point);
    near(world.x * site.metresPerUnit, local.x, 1e-9);
    near(world.z * site.metresPerUnit, local.z, 1e-9);
  }
  const p = site.geographic(100, 0);
  const sea = site.geographic(0, 100);
  assert.ok(p[0] < site.origin[0] && p[1] < site.origin[1], "+X runs southwest");
  assert.ok(sea[0] < site.origin[0] && sea[1] > site.origin[1], "+Z points northwest to sea");
  near(site.seawardBearing, (site.axisBearing + 90) % 360);
  near(site.axisBearing, 226.09498184526342, 1e-9);
});

test("the two-metre stage crop stays on the real quay with the coast on its sea side", () => {
  assert.equal(site.metresPerUnit, 2);
  assert.equal(site.stage.widthMetres, 54.8);
  assert.equal(site.stage.depthMetres, 32.6);
  assert.equal(site.stage.authoredCrop, true);
  assert.equal(site.stage.coastNodeId, 8473527456);
  assert.deepEqual(site.stage.coastReference, sourceCoordinates(elements.get("node/8473527456"))[0]);
  const coast = site.localMetres(site.stage.coastReference);
  near(coast.x, 0, 0.001);
  near(coast.z, 18, 0.001);
  for (const x of [-27.4, 0, 27.4]) for (const z of [-16.3, 0, 16.3]) {
    assert.ok(inside([x, z], site.landRings[0].local), `stage sample ${x},${z} lies on the quay`);
    assert.equal(inside([x, z], site.water[0].local), false);
  }
  const offshore = [coast.x, coast.z + 3];
  assert.equal(inside(offshore, site.landRings[0].local), false);
});

test("real street names, source junctions and the Shing Sai Road curve remain connected", () => {
  for (const name of ["Shing Sai Road", "Fung Mat Road", "Sai Cheung Street North", "Hill Road", "Hill Road Flyover", "Connaught Road West", "Connaught Road West flyover"]) {
    assert.ok(site.roads.some(road => road.name === name), name);
  }
  const south = elements.get("way/89595507"), crossing = elements.get("way/23398724"), shingSai = elements.get("way/35927984");
  assert.equal(south.nodes[0], 420038962);
  assert.equal(crossing.nodes.at(-1), 420038962);
  assert.equal(shingSai.nodes[0], 420038962);
  const corridor = [1195616464, 1195616465, 1195616466, 50891096].map(id => elements.get(`way/${id}`));
  for (let i = 1; i < corridor.length; i++) assert.equal(corridor[i - 1].nodes.at(-1), corridor[i].nodes[0]);
  const roadPoint = sourceCoordinates(elements.get("node/420039039"))[0];
  assert.deepEqual(roadPoint, [114.1317198, 22.286903]);
  const local = site.localMetres(roadPoint);
  near(local.x, 4.12, 0.01);
  near(local.z, -46.71, 0.01);
});

test("landmarks retain measured tags and geographic separation from the playable crop", () => {
  const byId = new Map(site.landmarks.map(feature => [feature.id, feature]));
  assert.equal(byId.get("way/184798478").nameZh, "西區副食品批發市場");
  assert.equal(byId.get("way/184705829").tags.building, "industrial");
  assert.equal(byId.get("way/343405532").tags.depot, "tram");
  assert.equal(byId.get("node/9573479758").tags.ele, "89");
  assert.equal(byId.get("node/5701459927").tags.height, "17.5");
  const peak = byId.get("node/9573479758");
  const lighthouse = byId.get("node/5701459927");
  near(distance(site.origin, peak.coordinates[0]), 1912.85, 0.1);
  near(distance(site.origin, lighthouse.coordinates[0]), 2123.98, 0.1);
  assert.ok(peak.local[0][0] > 1500 && peak.local[0][1] > 1100, "the island is not pulled into the near scene");
});

test("the geography module runs offline in a plain browser script and is deeply immutable", () => {
  const context = vm.createContext({ fetch() { throw new Error("network request in offline module"); } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/site-data.js"), "utf8"), context);
  const browser = context.Slipwake.siteData;
  assert.deepEqual(JSON.parse(JSON.stringify(browser.boundary)), site.boundary);
  near(browser.toStage(site.stage.coastReference).z, 9, 0.001);
  function checkFrozen(value) {
    if (!value || (typeof value !== "object" && typeof value !== "function")) return;
    assert.ok(Object.isFrozen(value));
    Object.values(value).forEach(checkFrozen);
  }
  checkFrozen(site);
  assert.throws(() => { site.boundary.coordinates[0][0] = 0; }, TypeError);
  assert.throws(() => { site.origin[0] = 0; }, TypeError);
});
