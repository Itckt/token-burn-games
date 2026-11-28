"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const T = require("../js/terrain");
const G = require("../js/meshes");
const M = require("../js/math");

test("the four original presets keep their uploaded terrain, diagonals and scatter for an existing seed", () => {
  // Recorded from the original ZIP, before adding the reservoir preset.
  const original = {
    alpine: "38f8c7e95e13ccde0382f944496166ba71efb76e3dc3ce70a8dd2bd2058761e5",
    canyon: "db0b2a77168853166b3a639a1132ec7f37a32666d279f1478b631a2b0930ce8f",
    fjord: "b24d76d0b2d66cd15e82ad2651c301ccdcea73e826616dcf6abca57add36771e",
    caldera: "4f394b47166e040eacc6c4b3e67c30f231af94e5289c4ba1532f5db9a9352dc1"
  };
  for (const [id, expected] of Object.entries(original)) {
    const world = T.createWorld("KT-0427", id), grid = T.buildGrid(world, 24);
    const items = T.scatter(world, grid, 250);
    const actual = createHash("sha256").update(Buffer.from(grid.heights.buffer))
      .update(Buffer.from(grid.splits)).update(JSON.stringify(items)).digest("hex");
    assert.equal(actual, expected, id + " retains the original seeded landscape");
  }
});

test("the fictional Hong Kong reservoir replays with broadleaf woodland, dry hills and deep water", () => {
  assert.match(T.PRESETS.harbour.region, /虛構/);
  assert.equal(T.PRESETS.harbour.canopy, "broadleaf");
  for (const seed of ["KT-0427", "放學去行山", "Last-Minibus"]) {
    const world = T.createWorld(seed, "harbour"), grid = T.buildGrid(world, 48);
    const replay = T.buildGrid(T.createWorld(seed, "harbour"), 48);
    assert.deepEqual(grid.heights, replay.heights);
    assert.deepEqual(grid.splits, replay.splits);
    const range = T.heightRange(grid);
    assert.ok(range.low < -4 && range.high > 40 && range.high < world.style.snow - 20);
    const items = T.scatter(world, grid, 1000);
    assert.ok(items.trees.length > 70 && items.rocks.length > 0);
    assert.deepEqual(items, T.scatter(world, replay, 1000));
    for (const mesh of [G.land(world, grid), G.forest(world, items.trees), G.stones(world, items.rocks)]) {
      assert.ok(mesh.length > 0 && mesh.length % (3 * G.STRIDE) === 0);
      assert.ok(mesh.every(Number.isFinite));
    }
  }
});

test("broadleaf crowns have a wide canopy, finite outward faces and a buried trunk", () => {
  const world = T.createWorld("行山", "harbour");
  const tree = { x: 7, y: 3, z: -13, height: 6, width: 1.2, angle: 1.7, tint: 0.4 };
  const mesh = G.forest(world, [tree]);
  let low = Infinity, high = -Infinity, spread = 0, downwardFaces = 0;
  for (let i = 0; i < mesh.length; i += 3 * G.STRIDE) {
    const [a, b, c] = [0, 9, 18].map(j => mesh.slice(i + j, i + j + 3));
    const areaNormal = M.cross(M.subtract(b, a), M.subtract(c, a));
    assert.ok(Math.hypot(...areaNormal) > 1e-5, "no collapsed canopy or trunk faces");
    const normal = mesh.slice(i + 3, i + 6);
    assert.ok(M.dot(normal, M.normalize(areaNormal)) > 0.99999, "stored normals follow face winding");
    if (normal[1] < -0.1) downwardFaces++;
    for (const p of [a, b, c]) {
      low = Math.min(low, p[1]); high = Math.max(high, p[1]);
      spread = Math.max(spread, Math.hypot(p[0] - tree.x, p[2] - tree.z));
    }
  }
  assert.ok(low < tree.y && Math.abs(high - tree.y - tree.height) < 1e-6);
  assert.ok(spread > tree.width * 1.4 && downwardFaces > 0, "broad closed canopy is visible from below");
  assert.equal(G.forest(world, []).length, 0);
});

test("decorative backdrop triangles cannot become uncollidable mountains inside survey corners", () => {
  const cornerRadius = Math.SQRT2 * T.HALF;
  for (const id of Object.keys(T.PRESETS)) {
    for (const seed of [T.DEFAULT_SEED, "Last-Minibus"]) {
      const mesh = G.horizon(T.createWorld(seed, id));
      for (let i = 0; i < mesh.length; i += 3 * G.STRIDE) {
        const points = [0, 9, 18].map(j => [mesh[i + j], mesh[i + j + 2]]);
        for (let j = 0; j < 3; j++) {
          const a = points[j], b = points[(j + 1) % 3];
          const dx = b[0] - a[0], dz = b[1] - a[1], length2 = dx * dx + dz * dz;
          const t = length2 ? M.clamp(-(a[0] * dx + a[1] * dz) / length2, 0, 1) : 0;
          const radius = Math.hypot(a[0] + t * dx, a[1] + t * dz);
          assert.ok(radius > cornerRadius + 8, id + " backdrop stays beyond every survey corner");
        }
      }
    }
  }
});
