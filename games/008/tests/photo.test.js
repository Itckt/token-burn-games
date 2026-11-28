"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const P = require("../js/photo");
const T = require("../js/terrain");
const M = require("../js/math");
const S = require("../js/simulation");
const D = require("../js/eastdam-data");
const EM = require("../js/eastdam-meshes");
const G = require("../js/meshes");
const { triangleRaycast } = require("./support/geometry");

const world = T.createWorld("film", "eastdam"), grid = T.buildGrid(world);
const stations = P.buildStations(world.site, grid);
const close = (a, b, epsilon = 1e-7) => assert.ok(Math.abs(a - b) < epsilon, a + " vs " + b);

function compose(station) {
  const d = M.subtract(station.target, station.eye), range = Math.hypot(...d), horizontal = Math.hypot(d[0], d[2]);
  const lens = Math.round(24 * station.fill * range ** 2 / (station.height * horizontal));
  const offset = Math.atan((station.anchor - 0.5) * 36 / lens);
  return { position: station.eye.slice(), yaw: Math.atan2(d[0], -d[2]) - offset,
    pitch: Math.atan2(d[1], horizontal * Math.cos(offset)), lens };
}

test("the three tripods sit on the raw AFCD line, in trail order with a clear view of each model", () => {
  const file = path.resolve(__dirname, "../data/east-dam-trail.geojson");
  const coords = JSON.parse(fs.readFileSync(file)).features[0].geometry.coordinates;
  const mesh = EM.build(world, grid), bedHit = triangleRaycast(grid, 0.35);
  assert.ok(mesh.length / 27 < 30000);
  assert.deepEqual(stations.map(s => Math.round(s.metres)), [0, 1165, 1386]);
  for (const st of stations) {
    const a = coords[st.vertex], b = coords[st.vertex + 1], ll = D.unproject(st.eye[0], st.eye[2]);
    close(ll.lon, M.lerp(a[0], b[0], st.fraction), 1e-10);
    close(ll.lat, M.lerp(a[1], b[1], st.fraction), 1e-10);
    close(st.eye[1] - grid.surfaceAt(st.eye[0], st.eye[2]), 2.4);
    const delta = M.subtract(st.target, st.eye), ray = M.normalize(delta);
    let first = Infinity, tint;
    // Find the first front-facing structure triangle through the photographic subject.
    for (let i = 0; i < mesh.length; i += 27) {
      const a = mesh.subarray(i, i + 3), ab = M.subtract(mesh.subarray(i + 9, i + 12), a);
      const ac = M.subtract(mesh.subarray(i + 18, i + 21), a), p = M.cross(ray, ac), det = M.dot(ab, p);
      if (det <= 1e-9) continue;
      const s = M.subtract(st.eye, a), q = M.cross(s, ab);
      const u = M.dot(s, p) / det, v = M.dot(ray, q) / det, t = M.dot(ac, q) / det;
      if (u >= 0 && v >= 0 && u + v <= 1 && t >= 0.35 && t < first) {
        first = t; tint = mesh.subarray(i + 6, i + 9);
      }
    }
    assert.ok(first < bedHit(st.eye, ray) && Math.abs(first - Math.hypot(...delta)) < 12, st.id);
    if (st.id === "memorial") assert.ok(tint[2] > tint[0] * 3, "painted blue face");
    if (st.id === "columns") assert.ok(tint[0] > 0.7 && tint[2] < 0.6, "pale tuff face");
    if (st.id === "cave") assert.ok(Math.max(...tint) < 0.1, "shaded cave mouth");
  }
});

test("film framing agrees with an independent projection through the rendering matrix in portrait and landscape", () => {
  for (const st of stations) for (const [w, h] of [[960, 460], [360, 640], [600, 600]]) {
    const cam = compose(st), run = P.start([st], "assignment"), reading = P.measure(run, cam);
    const crop = P.filmFrame(w, h, cam.lens);
    close(crop.w / crop.h, 1.5);
    assert.ok(crop.x > 0 && crop.y > 0 && crop.w + crop.x <= w && crop.h + crop.y <= h);
    const view = M.view(cam.position, M.basis(M.direction(cam.yaw, cam.pitch)));
    const vp = M.multiply(M.perspective(crop.fov, w / h, 0.35, 1200), view);
    const projected = point => {
      const clip = axis => vp[axis] * point[0] + vp[4 + axis] * point[1] + vp[8 + axis] * point[2] + vp[12 + axis];
      return [((1 + clip(0) / clip(3)) * w / 2 - crop.x) / crop.w, ((1 - clip(1) / clip(3)) * h / 2 - crop.y) / crop.h];
    };
    const [u, v] = projected(st.target);
    close(reading.u, u, 0.0001); close(reading.v, v, 0.0001);
    assert.ok(reading.ready && reading.points === 100, "full marks are attainable with whole-mm lens stops");
    const edge = offset => projected([st.target[0], st.target[1] + offset, st.target[2]])[1];
    close(reading.height, edge(-st.height / 2) - edge(st.height / 2), 0.0001);
    const missed = P.measure(run, { ...cam, yaw: cam.yaw + Math.PI });
    assert.ok(missed.behind && !missed.ready && missed.points === 0);
  }
});

test("wide and telephoto controls change the lens while the tripod stays fixed", () => {
  const cam = S.homeCamera(world.style);
  S.setMode(cam, "photo"); cam.position = stations[1].eye.slice();
  S.zoom(cam, -20000); assert.equal(cam.lens, 105);
  S.zoom(cam, 20000); assert.equal(cam.lens, 24);
  const eye = cam.position.slice(), yaw = cam.yaw;
  S.stepCamera(cam, new Set(["KeyW", "Space", "ArrowRight", "Equal"]), 0.1, grid);
  assert.deepEqual(cam.position, eye); assert.ok(cam.yaw > yaw && cam.lens > 24);
  S.setMode(cam, "fly");
  S.stepCamera(cam, new Set(["KeyE"]), 0.1, grid);
  assert.ok(cam.position[1] > eye[1]);
});

test("the two film stocks enforce framing, exposure limits, ordered review and a win on the last exposure", () => {
  const run = P.start(stations, "assignment"), walk = P.start(stations, "walk");
  const off = { ...compose(stations[0]), yaw: stations[0].yaw + Math.PI };
  for (let i = 0; i < 7; i++) P.expose(walk, off, 550);
  assert.equal(walk.phase, "aim"); assert.equal(walk.total, 0); assert.equal(walk.photos.length, 0);
  const slightlyWide = { ...compose(stations[0]), lens: 27 };
  assert.ok(P.measure(walk, slightlyWide).ready);
  assert.equal(P.measure(run, slightlyWide).ready, false);
  P.expose(run, off, 550); P.expose(run, off, 550);
  for (const st of stations) {
    const shot = P.expose(run, compose(st), st.minute);
    assert.ok(shot.ready); assert.equal(P.expose(run, off, 550), null);
    assert.equal(run.phase, st === stations.at(-1) ? "complete" : "review");
    assert.equal(P.next(run), st !== stations.at(-1));
  }
  assert.equal(run.used, 5); assert.equal(run.total, run.photos.reduce((n, shot) => n + shot.points, 0));
  assert.deepEqual(run.photos.map(p => p.id), stations.map(st => st.id));
  const empty = P.start(stations, "assignment");
  for (let i = 0; i < 5; i++) P.expose(empty, off, 550);
  assert.equal(empty.phase, "empty");
  assert.equal(P.expose(empty, compose(stations[0]), 550), null); assert.equal(empty.used, 5);
});

test("the high reservoir preserves shallow bed relief in the existing texture and the bay has its own palette", () => {
  const tile = G.landscapeTexture(grid, [], 64), unit = 528 / tile.size;
  let shallow = 0, deep = 0;
  for (let z = 0; z < tile.size; z++) for (let x = 0; x < tile.size; x++) {
    const px = (x + 0.5) * unit - 264, pz = (z + 0.5) * unit - 264;
    if (grid.waterAt(px, pz) !== 60.96) continue;
    const bed = grid.surfaceAt(px, pz), i = 4 * (z * tile.size + x);
    const decoded = (20 * tile.data[i] + 8 * tile.data[i+2] + 64 * tile.data[i+3]) / 255 - 16;
    close(bed, decoded, 0.13);
    if (60.96 - bed < 3) shallow++;
    if (60.96 - bed > 15) deep++;
  }
  assert.ok(shallow > 0 && deep > 0);
  assert.notDeepEqual(world.waterRegions.find(r => r.kind === "sea").deep, world.style.deep);
});
