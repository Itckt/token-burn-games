"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../js/eastdam");
const D = require("../js/eastdam-data");
const EM = require("../js/eastdam-meshes");
const T = require("../js/terrain");
const M = require("../js/math");

const world = E.createWorld("東壩原貌"), grid = T.buildGrid(world, 144);

test("East Dam keeps every official horizontal trail vertex at one metre per world unit", () => {
  assert.equal(world.routePoints.length, 71);
  assert.equal(world.site.trail3D.length, D.sourceVertexCount);
  assert.equal(world.site.metadata.horizontalScale, 1);
  for (let i = 0; i < D.rawTrail.length; i++) {
    const p = D.project(...D.rawTrail[i]);
    assert.deepEqual(world.routePoints[i], [p.x, p.z]);
    const ll = D.unproject(...world.routePoints[i]);
    assert.ok(Math.abs(ll.lat - D.rawTrail[i][0]) < 1e-12);
    assert.ok(Math.abs(ll.lon - D.rawTrail[i][1]) < 1e-12);
    assert.ok(T.inSurvey(world.routePoints[i]));
  }
  assert.match(world.site.metadata.elevation, /illustrative.*not a DEM/);
  assert.match(world.site.metadata.extentNote, /Po Pin Chau.*outside/);
});

test("changing the East Dam seed cannot move the real road, mountains or terrain diagonals", () => {
  const other = E.createWorld("完全唔同嘅種子");
  assert.notEqual(world.foliageNumber, other.foliageNumber);
  assert.equal(world.number, other.number);
  const a = T.buildGrid(world, 48), b = T.buildGrid(other, 48);
  assert.deepEqual(a.heights, b.heights);
  assert.deepEqual(a.splits, b.splits);
  assert.deepEqual(world.routePoints, other.routePoints);
  assert.deepEqual(world.waterRegions, other.waterRegions);
  assert.equal(world.style.snow, 1000);
  assert.equal(world.style.canopy, "broadleaf");
});

test("East Dam separates the elevated reservoir from the buffer pool and sea", () => {
  assert.equal(world.waterAt(-250, -200), 60.96);
  assert.equal(world.waterAt(100, 100), 0);
  assert.equal(world.waterAt(250, 180), 0);
  const crest = world.site.crest[9];
  assert.equal(world.waterAt(crest[0], crest[2]), -Infinity);
  assert.ok(world.heightAt(crest[0], crest[2]) > E.RESERVOIR + 3.5);
  assert.equal(world.waterAt(265, 0), -Infinity);
  assert.equal(world.waterAt(0, -265), -Infinity);
  assert.match(world.site.metadata.waterNote, /not a current tide/);
  assert.equal(world.site.metadata.damLengthMetres, 485);
  assert.equal(world.site.metadata.damStructuralHeightMetres, 106);
});

test("convex water patches are finite, remain inside the core and never overlap different levels", () => {
  for (const region of world.waterRegions) {
    assert.equal(region.polygon.length, 3);
    for (const p of region.polygon) assert.ok(T.inSurvey(p));
    const [a, b, c] = region.polygon;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    assert.ok(area > 1e-7);
  }
  for (let z = -264; z <= 264; z += 8) for (let x = -264; x <= 264; x += 8) {
    const levels = new Set(world.waterRegions.filter(r => E.inside(r.polygon, x, z)).map(r => r.level));
    assert.ok(levels.size <= 1, `two different water surfaces at ${x},${z}`);
    const h = world.heightAt(x, z);
    assert.ok(Number.isFinite(h));
    // A missed joining polygon used to leave a deep, dry crack beside the NE bank.
    if (h < -0.3) assert.ok(Number.isFinite(world.waterAt(x, z)), `unfilled shoreline at ${x},${z}`);
  }
});

test("the collision mesh follows narrow paths instead of interpolating the adjacent cliff through them", () => {
  for (const road of world.site.roads) {
    for (const p of E.resample(road.points, 2.1)) {
      assert.ok(Math.abs(world.heightAt(p[0], p[2]) - p[1]) < 0.20, road.name + " design profile");
      assert.ok(Math.abs(grid.surfaceAt(p[0], p[2]) - p[1]) < 1.20, road.name + " grid shoulder");
      assert.equal(world.excludesFoliage(p[0], p[2]), true, "the marked path remains clear");
    }
  }
});

test("the official S-column marker is kept separate from inferred model placements and memorial facts", () => {
  const marker = D.project(22.364098222222225, 114.37497);
  const s = world.site.landmarks.find(p => p.id === "s-columns");
  assert.ok(Math.abs(s.position[0] - marker.x) < 1e-8);
  assert.ok(Math.abs(s.position[2] - marker.z) < 1e-8);
  assert.match(s.positioning, /official-web-marker/);
  assert.match(world.site.landmarks.find(p => p.id === "blue-dolos").positioning, /approximate/);
  assert.equal(world.site.stops.length, 3);
  assert.match(world.site.stops[0].note, /紀念.*殉職/);
  for (const p of world.site.landmarks) {
    assert.ok(p.label && p.labelEn && p.source);
    assert.ok(p.position.every(Number.isFinite));
    assert.ok(T.inSurvey([p.position[0], p.position[2]]));
  }
});

test("the cave mouth is grounded against a hillside instead of floating beyond the boardwalk", () => {
  const c = world.site.cave, forward = world.site.caveDirection, across = [forward[2], -forward[0]];
  assert.ok(world.heightAt(c[0], c[2]) > 0 && world.heightAt(c[0], c[2]) < 1.1, "entrance floor stays above illustrative sea level");
  for (const side of [-5, 5]) assert.ok(world.heightAt(c[0] + across[0] * side, c[2] + across[1] * side) > 0,
    "both feet of the arch meet the shore");
  // Check the actual interpolated collision/render grid across the whole mouth,
  // not only the centre of the analytic height function. A former narrow notch
  // left a tall triangle directly in front of the black arch and approach.
  for (let side = -3.9; side <= 3.9; side += 0.65) for (let depth = -5; depth <= 1; depth += 0.5) {
    const x = c[0] + across[0] * side + forward[0] * depth;
    const z = c[2] + across[1] * side + forward[2] * depth;
    assert.ok(grid.surfaceAt(x, z) < 1.3, `grid intrudes into cave mouth at ${side},${depth}`);
  }
  assert.ok(world.heightAt(c[0] + forward[0] * 22, c[2] + forward[2] * 22) > 20, "a backing hillside supports the cave silhouette");
  assert.equal(world.waterAt(c[0], c[2]), -Infinity);
});

test("East Dam structure batches have finite oriented geometry and a bounded offline mesh budget", () => {
  const mesh = EM.build(world, grid);
  assert.equal(EM.STRIDE, 9);
  assert.ok(mesh.length > 1000 && mesh.length % 27 === 0);
  assert.ok(mesh.length / 27 < 40000, "one modest static batch, not thousands of individual draw calls");
  for (let i = 0; i < 100 * 27; i += 27) assert.ok(mesh[i + 4] > 0.9, "crest paving faces upward for back-face culling");
  let blue = false, lightTuff = false;
  for (let i = 0; i < mesh.length; i += 27) {
    const [a, b, c] = [0, 9, 18].map(j => mesh.subarray(i + j, i + j + 3));
    const normal = mesh.subarray(i + 3, i + 6), faceNormal = M.cross(M.subtract(b, a), M.subtract(c, a));
    assert.ok(Math.hypot(...faceNormal) > 1e-7, "no collapsed triangles after Float32 conversion");
    assert.ok(M.dot(normal, M.normalize(faceNormal)) > 0.999, "stored normals match winding");
    for (let j = 0; j < 27; j++) assert.ok(Number.isFinite(mesh[i + j]));
    for (const p of [a, b, c]) assert.ok(T.inSurvey([p[0], p[2]]));
    const color = mesh.subarray(i + 6, i + 9);
    assert.ok(color.every(v => v >= 0 && v <= 1));
    blue ||= color[2] > color[0] * 3 && color[2] > 0.6;
    lightTuff ||= color[0] > 0.70 && color[0] > color[2] * 1.2;
  }
  assert.ok(blue && lightTuff, "the blue memorial and pale rhyolitic columns remain recognisable");
  assert.deepEqual(EM.build(world, grid), mesh);
  assert.equal(EM.build(T.createWorld(), grid).length, 0);
});
