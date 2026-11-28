'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const G = require('../js/hk-geography.js');
const D = G.data;

function near(actual, expected, tolerance, message) {
  assert.ok(Math.abs(actual - expected) <= tolerance, message || `${actual} is within ${tolerance} of ${expected}`);
}
function samePoint(a, b) { return a[0] === b[0] && a[1] === b[1]; }
function sphericalDistance(a, b) {
  const rad = Math.PI / 180, lat1 = a[1] * rad, lat2 = b[1] * rad;
  const x = Math.sin((lat2 - lat1) / 2), y = Math.sin((b[0] - a[0]) * rad / 2);
  return 2 * 6371008.8 * Math.asin(Math.sqrt(x * x + Math.cos(lat1) * Math.cos(lat2) * y * y));
}
function area(ring) {
  const p = ring.map(G.project);
  let sum = 0;
  for (let i = 1; i < p.length; i++) sum += p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1];
  return Math.abs(sum / 2);
}
function validPoint(p) {
  assert.equal(p.length, 2);
  assert.ok(p.every(Number.isFinite));
  assert.ok(p[0] > 113 && p[0] < 115 && p[1] > 21 && p[1] < 23,
    'coordinates keep longitude first, latitude second, in Hong Kong');
}
function validRing(ring) {
  assert.ok(ring.length >= 4);
  assert.deepEqual(ring[0], ring.at(-1));
  ring.forEach(validPoint);
  assert.ok(area(ring) > 0.001, 'surface has positive non-degenerate area');
}

test('geographic runtime is the complete offline JSON snapshot with separate source licences', () => {
  const extract = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/hk-kowloon.json'), 'utf8'));
  assert.deepEqual(D, extract);
  assert.equal(D.metadata.retrievedOn, '2026-11-26');
  assert.deepEqual(D.bounds, [114.172, 22.3295, 114.191, 22.344]);
  assert.equal(D.buildings.length, 2451);
  assert.equal(D.roads.length, 2656);
  assert.equal(D.parks.length, 328);
  assert.equal(D.pois.length, 11);
  for (const kind of ['buildings', 'roads', 'parks', 'pois']) assert.equal(D.metadata.counts[kind], D[kind].length);
  assert.equal(D.metadata.sources.osm.licence, 'ODbL 1.0');
  assert.equal(D.metadata.sources['landsd-building'].licence, 'CSDI Terms and Conditions of Use');
  assert.equal(D.metadata.attribution.length, 2);
  assert.deepEqual(G.ROAD_SOURCES, D.metadata.sources.osm.urls);
  for (const source of [D.metadata.sources.osm, D.metadata.sources['landsd-building']]) {
    for (const file of source.files) assert.match(file.sha256, /^[0-9a-f]{64}$/);
    for (const url of source.urls) assert.match(url, /^https:\/\/(api\.openstreetmap\.org|portal\.csdi\.gov\.hk)\//);
  }
});

test('WGS84 projection preserves local metre scale, east/north and round trips over the full map', () => {
  assert.deepEqual(G.project(D.origin), [0, 0]);
  const east = G.project([D.origin[0] + 0.001, D.origin[1]]);
  const north = G.project([D.origin[0], D.origin[1] + 0.001]);
  near(east[0], 103.015, 0.02); near(east[1], 0, 1e-10);
  near(north[0], 0, 1e-10); near(north[1], 110.735, 0.02);
  const [west, south, eastBound, northBound] = D.bounds;
  for (const p of [[west, south], [west, northBound], [eastBound, south], [eastBound, northBound], ...D.pois.map(poi => poi.position)]) {
    const restored = G.unproject(G.project(p));
    near(restored[0], p[0], 1e-12); near(restored[1], p[1], 1e-12);
    const ellipsoidal = G.distance(D.origin, p), spherical = sphericalDistance(D.origin, p);
    near(ellipsoidal, spherical, Math.max(0.02, spherical * 0.0035),
      'local ellipsoidal metres agree with an independent spherical check within the expected Earth-model difference');
    assert.equal(G.insideBounds(p), true);
  }
  assert.equal(G.insideBounds([west - 0.00001, south]), false);
  assert.equal(G.insideBounds([eastBound, northBound + 0.00001]), false);
  for (const bad of [null, {}, [], [NaN, 22], [114, Infinity], ['114', 22]]) {
    assert.throws(() => G.project(bad), TypeError);
    assert.throws(() => G.unproject(bad), TypeError);
  }
});

test('map distances and compass headings give meaningful real landmark relationships', () => {
  const kt = G.getPOI('kowloon-tong'), a2 = G.getPOI('kowloon-a2'), wys = G.getPOI('hkbu-wys');
  const lok = G.getPOI('lok-fu'), ground = G.getPOI('kowloon-tsai-ground');
  assert.deepEqual(kt.position, D.origin);
  near(G.distance(kt.position, a2.position), 219.31, 0.02);
  near(G.distance(kt.position, wys.position), 677.84, 0.02);
  near(G.distance(kt.position, lok.position), 1177.17, 0.02);
  assert.equal(G.direction(kt.position, lok.position), '東');
  assert.equal(G.direction(kt.position, ground.position), '東南');
  near(G.bearing(kt.position, lok.position), 84.49, 0.01);
  near(G.bearing(lok.position, kt.position), 264.49, 0.01);
  assert.equal(G.getPOI('invented-station'), null);
});

test('government buildings preserve source footprints, holes, identifiers and unknown heights', () => {
  assert.equal(new Set(D.buildings.map(b => b.id)).size, D.buildings.length);
  let holes = 0, known = 0, missing = 0;
  for (const b of D.buildings) {
    validRing(b.ring);
    for (const hole of b.holes || []) { validRing(hole); holes++; }
    assert.equal(b.source.dataset, 'landsd-building');
    assert.equal(b.source.featureId, String(b.source.objectId));
    assert.ok(Number.isInteger(b.source.buildingId));
    assert.ok(b.source.csuid);
    assert.ok(b.source.url.endsWith('/' + b.source.objectId));
    if (b.height === null) {
      missing++;
      assert.equal(b.heightSource, 'not supplied');
      assert.ok(b.baseHeight === null || b.topHeight === null || b.topHeight < b.baseHeight);
    } else {
      known++;
      assert.ok(Number.isFinite(b.baseHeight) && Number.isFinite(b.topHeight));
      near(b.height, b.topHeight - b.baseHeight, 0.00001);
      assert.ok(b.height > 0 && b.height < 150);
    }
  }
  assert.equal(holes, 54); assert.equal(known, 2164); assert.equal(missing, 287);
});

test('projected government footprint areas independently agree with the source HK1980 areas', () => {
  for (const id of ['landsd-building-293980', 'landsd-building-91635', 'landsd-building-337609']) {
    const b = D.buildings.find(item => item.id === id);
    const planar = area(b.ring) - (b.holes || []).reduce((sum, hole) => sum + area(hole), 0);
    near(planar, b.sourceArea, b.sourceArea * 0.0005,
      `${id} retains actual scale and shape after the source service's coordinate conversion`);
  }
});

test('terrain is a licensed numeric LandsD DTM extract with its original datum, age and uncertainty', () => {
  const t = D.terrain, source = t.source;
  assert.equal(t.kind, 'landsd-dtm');
  assert.equal(source.datasetId, 'landsd_rcd_1638158088368_93806');
  assert.equal(source.rasterDataType, 'Int32', 'the source is a numeric elevation band, not an 8-bit display image');
  assert.deepEqual(source.rasterSize, [12751, 9601]);
  assert.equal(source.archiveBytes, 24206651);
  assert.equal(source.archiveSHA256, '6dbcdfb50bbc4bc520828eec574e5235c887b02cfeaff3dd24d85e87621bd1af');
  assert.match(source.verticalDatum, /EPSG:5738.*Hong Kong Principal Datum/);
  assert.equal(source.originalResolutionMetres, 5);
  assert.equal(source.accuracyMetres, 5); assert.equal(source.accuracyConfidencePercent, 90);
  assert.deepEqual(source.photographDates, ['2014-01', '2014-02', '2015-01']);
  assert.equal(source.revision, '2019-03'); assert.equal(source.retrievedOn, '2026-11-26');
  assert.equal(source.licence, 'CSDI Terms and Conditions of Use');
  assert.deepEqual(D.metadata.sources['landsd-dtm'], source);
  assert.match(t.limitations.join(' '), /not a bare-earth/);
  assert.equal(t.processing.missingValueFillApplied, false);
});

test('terrain sample centres cover all source features with finite mPD values and correct north-to-south indexing', () => {
  const t = D.terrain;
  assert.equal(t.cols, 134); assert.equal(t.rows, 117);
  assert.equal(t.heights.length, t.cols * t.rows); assert.equal(t.heights.length, 15678);
  assert.equal(t.noDataCount, 0);
  assert.ok(t.heights.every(value => Number.isFinite(value) && value !== t.source.rasterNoDataValue));
  assert.equal(Math.min(...t.heights), 3); assert.equal(Math.max(...t.heights), 365.64);
  assert.deepEqual(t.origin, [t.bounds[0], t.bounds[3]]);
  near(t.origin[0] + (t.cols - 1) * t.step[0], t.bounds[2], 1e-12);
  near(t.origin[1] - (t.rows - 1) * t.step[1], t.bounds[1], 1e-12);
  const [left, bottom, right, top] = t.processing.warpPixelOuterExtent;
  near(left + t.step[0] / 2, t.origin[0], 1e-12);
  near(top - t.step[1] / 2, t.origin[1], 1e-12);
  near(right - t.step[0] / 2, t.bounds[2], 1e-12);
  near(bottom + t.step[1] / 2, t.bounds[1], 1e-12);
  near(G.distance(t.origin, [t.origin[0] + t.step[0], t.origin[1]]), t.sampleSpacingMetres[0], 1e-7);
  near(G.distance(t.origin, [t.origin[0], t.origin[1] - t.step[1]]), t.sampleSpacingMetres[1], 1e-7);
  assert.ok(t.sampleSpacingMetres.every(value => value > 19.8 && value < 20.1));
  for (const b of D.buildings) for (const p of b.ring) {
    assert.ok(p[0] >= t.bounds[0] && p[0] <= t.bounds[2] && p[1] >= t.bounds[1] && p[1] <= t.bounds[3],
      'the numeric terrain buffer also covers full building footprints crossing the map crop');
  }
  // Independently queried native GeoTIFF corner cells using gdallocationinfo,
  // not the renderer or the resampled file. Small differences are expected from
  // bilinear reduction of the original 5 m cells to about 20 m samples.
  for (const [index, nativeMPD] of [[0, 368], [133, 57], [15544, 6], [15677, 6]]) {
    near(t.heights[index], nativeMPD, 3);
  }
});

test('terrain elevations agree with native source checks at real landmarks instead of building roof heights', () => {
  const t = D.terrain;
  function sample(position) {
    const x = (position[0] - t.origin[0]) / t.step[0], y = (t.origin[1] - position[1]) / t.step[1];
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const at = (column, row) => t.heights[row * t.cols + column];
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) +
      (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  }
  // Fixed native 5 m source values queried directly at these WGS84 coordinates.
  // The Node tests do not require GDAL, the full TIFF or any new dependency.
  for (const [id, nativeMPD] of [['kowloon-tong', 22], ['kowloon-a2', 22], ['hkbu-wys', 31],
    ['lok-fu', 30], ['kowloon-tsai-ground', 36], ['hkbu-shaw-building', 51]]) {
    near(sample(G.getPOI(id).position), nativeMPD, 3, id + ' retains the source terrain level');
  }
  const wys = G.getPOI('hkbu-wys');
  near(sample(wys.position), 31, 0.02);
  assert.ok(Math.abs(sample(wys.position) - wys.topHeight) > 60, 'a tall building does not create a terrain hill');
});

test('OSM roads and park surfaces retain actual source IDs and do not fabricate road widths', () => {
  for (const category of ['roads', 'parks']) assert.equal(new Set(D[category].map(item => item.id)).size, D[category].length);
  for (const road of D.roads) {
    assert.ok(road.points.length >= 2);
    road.points.forEach(p => { validPoint(p); assert.equal(G.insideBounds(p), true); });
    assert.ok(G.lineLength(road.points) > 0);
    assert.match(road.source.featureId, /^way\/\d+$/);
    assert.equal(road.source.url, 'https://www.openstreetmap.org/' + road.source.featureId);
    if ('width' in road) { assert.ok(road.width > 0); assert.equal(road.widthSource, 'OSM width tag (m)'); }
  }
  for (const park of D.parks) {
    validRing(park.ring);
    assert.ok(park.ring.every(G.insideBounds));
    assert.equal(park.source.dataset, 'osm');
  }
  for (const kind of ['pitch', 'track', 'playground', 'stadium', 'park']) assert.ok(D.parks.some(p => p.kind === kind));
  assert.ok(D.parks.some(p => p.kind === 'pitch' && p.sport === 'soccer'));
});

test('WYS current name, source height datum and LCSD track specification remain distinct facts', () => {
  const wys = G.getPOI('hkbu-wys'), ground = G.getPOI('kowloon-tsai-ground');
  assert.equal(wys.name, 'Dr. Wu Yee Sun Building'); assert.equal(wys.chinese, '伍宜孫博士大樓');
  assert.equal(wys.source.objectId, 293980); assert.equal(wys.source.buildingId, 1810086312);
  assert.equal(wys.levels, 13); assert.equal(wys.baseHeight, 30.3); assert.equal(wys.topHeight, 94);
  assert.equal(wys.height, 63.7); assert.notEqual(wys.height, wys.topHeight);
  assert.match(wys.positionSource, /centroid/);
  assert.ok(wys.referenceURLs.some(url => url.startsWith('https://eo.hkbu.edu.hk/')));
  assert.equal(ground.source.featureId, 'way/99728337');
  assert.equal(ground.trackLength, 400); assert.equal(ground.trackLanes, 8);
  assert.ok(ground.referenceURLs.some(url => url.startsWith('https://www.lcsd.gov.hk/')));
  assert.match(ground.positionSource, /not an entrance/);
  for (const poi of D.pois) {
    assert.equal(G.insideBounds(poi.position), true);
    if (poi.featureId) assert.ok([...D.buildings, ...D.parks].some(feature => feature.id === poi.featureId));
  }
});

test('walking tour consists entirely of connected original pedestrian source segments', () => {
  const route = D.walkRoute;
  assert.equal(route.points.length, 87); assert.equal(route.segments.length, 20);
  assert.equal(route.nodeIds.length, route.points.length);
  assert.equal(route.nodes.length, route.points.length);
  assert.equal(route.edgeWayIds.length, route.points.length - 1);
  assert.deepEqual(route.sourceWayIds, [...new Set(route.edgeWayIds)]);
  for (let i = 0; i < route.points.length; i++) {
    assert.deepEqual(route.nodes[i].position, route.points[i]);
    assert.equal(route.nodes[i].id, route.nodeIds[i]);
    assert.equal(route.nodes[i].source.featureId, 'node/' + route.nodeIds[i]);
    assert.equal(G.insideBounds(route.points[i]), true);
  }
  for (let i = 0; i < route.edgeWayIds.length; i++) {
    const sourceId = 'way/' + route.edgeWayIds[i], from = route.points[i], to = route.points[i + 1];
    const sourceParts = D.roads.filter(road => road.source.featureId === sourceId);
    assert.ok(sourceParts.length > 0);
    assert.ok(sourceParts.some(road => road.points.some((p, index) => index > 0 &&
      ((samePoint(road.points[index - 1], from) && samePoint(p, to)) ||
       (samePoint(road.points[index - 1], to) && samePoint(p, from))))),
    'each tour edge is a pair of consecutive points on its source way, without invented connections');
  }
  near(G.lineLength(route.points), route.lengthMetres, 0.001);
  near(route.lengthMetres, 1003.926, 0.001);
  assert.ok(route.lengthMetres > G.distance(route.points[0], route.points.at(-1)) * 2);
});

test('walking tour segments cover the line and expose stairs, crossings and elevated passages', () => {
  const route = D.walkRoute;
  let end = 0;
  const forbidden = new Set(['no', 'private', 'customers', 'delivery']);
  for (const part of route.segments) {
    assert.equal(part.fromIndex, end); assert.ok(part.toIndex > part.fromIndex); end = part.toIndex;
    assert.equal(part.startMetres, route.cumulativeMetres[part.fromIndex]);
    assert.equal(part.endMetres, route.cumulativeMetres[part.toIndex]);
    assert.ok(['footway', 'pedestrian', 'path', 'steps', 'living_street'].includes(part.kind));
    assert.equal(forbidden.has(part.access), false); assert.equal(forbidden.has(part.foot), false);
    assert.ok(part.label && part.labelSource);
    for (let i = part.fromIndex; i < part.toIndex; i++) assert.equal(part.source.featureId, 'way/' + route.edgeWayIds[i]);
  }
  assert.equal(end, route.points.length - 1);
  for (const node of route.nodes) {
    assert.equal(forbidden.has(node.tags.access), false); assert.equal(forbidden.has(node.tags.foot), false);
  }
  assert.ok(route.segments.some(part => part.kind === 'steps'));
  assert.ok(route.segments.some(part => part.bridge && part.level === '3'));
  assert.ok(route.segments.some(part => part.crossing === 'unmarked'));
  assert.ok(route.segments.some(part => part.name === 'Waterloo Road'));
  assert.ok(route.segments.some(part => part.name === 'Junction Road'));
  assert.match(route.limitations.join(' '), /唔係無障礙/);
});

test('route sampling reaches exact original nodes, interpolates adjacent edges and selects the current segment', () => {
  const route = D.walkRoute;
  for (let i = 0; i < route.points.length; i++) {
    const sample = G.routeSample(route.cumulativeMetres[i]);
    assert.deepEqual(sample.position, route.points[i]);
    assert.equal(sample.metres, route.cumulativeMetres[i]);
    near(sample.progress, sample.metres / route.lengthMetres, 1e-12);
  }
  for (let i = 0; i < route.points.length - 1; i++) {
    const sample = G.routeSample((route.cumulativeMetres[i] + route.cumulativeMetres[i + 1]) / 2);
    near(sample.position[0], (route.points[i][0] + route.points[i + 1][0]) / 2, 1e-12);
    near(sample.position[1], (route.points[i][1] + route.points[i + 1][1]) / 2, 1e-12);
    assert.ok(sample.segment.fromIndex <= i && sample.segment.toIndex > i);
  }
  for (const part of route.segments) assert.equal(G.routeSample(part.startMetres).segment, part);
});

test('route sampling clamps input and ends at the actual source node without a centroid shortcut', () => {
  const route = D.walkRoute;
  for (const input of [-1000, NaN, Infinity, -Infinity, null, '10']) {
    const sample = G.routeSample(input);
    assert.deepEqual(sample.position, route.points[0]);
    assert.equal(sample.metres, 0); assert.equal(sample.progress, 0);
    assert.ok(sample.position.every(Number.isFinite));
  }
  for (const input of [route.lengthMetres, route.lengthMetres + 0.01, 1e9]) {
    const sample = G.routeSample(input);
    assert.deepEqual(sample.position, [114.1823904, 22.3365179]);
    assert.equal(sample.metres, route.lengthMetres); assert.equal(sample.progress, 1);
    assert.equal(sample.segment, route.segments.at(-1));
  }
  assert.equal(route.nodeIds.at(-1), '13136320581');
  assert.equal(route.nodes.at(-1).tags.entrance, undefined);
  const gap = G.distance(route.points.at(-1), G.getPOI('hkbu-wys').position);
  assert.ok(gap > 3 && gap < 5, 'the source endpoint is kept even though the POI centroid is nearby');
  const original = route.points[0].slice();
  G.routeSample(0).position[0] = 0;
  assert.deepEqual(route.points[0], original, 'sample callers cannot mutate stored route coordinates');
});

test('browser geography loads as local classic scripts without fetch, imports or runtime dependencies', () => {
  let requests = 0;
  const context = vm.createContext({ Nightline: {}, fetch() { requests++; throw new Error('offline'); } });
  for (const name of ['hk-geodata.js', 'hk-geography.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', name), 'utf8'), context, { filename: name });
  }
  const browser = context.Nightline.geography;
  assert.equal(requests, 0);
  assert.equal(browser.data.buildings.length, 2451);
  assert.deepEqual(Array.from(browser.project(D.origin)), [0, 0]);
  assert.deepEqual(Array.from(browser.routeSample(1e9).position), [114.1823904, 22.3365179]);
  assert.equal(browser.getPOI('hkbu-wys').height, 63.7);
});
