"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../js/terrain");
const S = require("../js/simulation");
const Q = require("../js/survey");
const P = require("../js/probe");
const R = require("../js/relay");
const E = require("../js/expedition");
const HK = require("../js/hk-sun");
const D = require("../js/eastdam-data");
const createRenderer = require("../js/renderer");
const { CommandGL } = require("./support/gl");
const world = T.createWorld("TEST-REAL", "eastdam"), grid = T.buildGrid(world, 72);
const items = T.scatter(world, grid, 50);
function setup(options = {}) {
  const gl = new CommandGL(options);
  const canvas = { width: 300, height: 150, getContext: () => gl };
  const renderer = createRenderer(canvas);
  renderer.resize(900, 600);
  renderer.loadWorld(world, grid, items);
  return { gl, renderer, camera: S.homeCamera(world.style) };
}
const layers = { water: true, trees: true, shadows: true, level: 0 };
test("fixed real sites coexist with the unchanged five generative presets", () => {
  assert.deepEqual(Object.keys(T.PRESETS), ["alpine", "canyon", "fjord", "caldera", "harbour"]);
  assert.deepEqual(Object.keys(T.SITES), ["eastdam"]);
  assert.equal(T.SITES.eastdam, world.style);
  assert.deepEqual(T.createWorld("other", "eastdam").routePoints, world.routePoints);
});
function wetPoint(level) {
  for (let z = -240; z <= 240; z += 12) for (let x = -240; x <= 240; x += 12) {
    if (grid.waterAt(x, z) === level && grid.surfaceAt(x, z) < level - 3) return [x, z];
  }
  throw new Error("No valid water point for " + level);
}

test("real scene retains all official route bends in metres and clears the rendered terrain", () => {
  const points = Q.inletPath(world), route = Q.buildRoute(grid, points);
  assert.equal(points.length, 71);
  assert.ok(Math.abs(route.length - D.sourceLengthMetres) < 0.01);
  for (const point of points) assert.ok(route.samples.some(p => Math.hypot(p.x - point[0], p.z - point[1]) < 1e-7));
  for (const sample of route.samples) {
    assert.ok(sample.altitude >= sample.height + Q.CLEARANCE - 1e-7);
    assert.ok(sample.altitude >= grid.waterAt(sample.x, sample.z) + Q.CLEARANCE - 1e-7);
  }
  const relay = R.buildCourse(grid, route);
  assert.equal(relay.gates.length, 8);
  assert.ok(relay.gates.every(g => g.center.every(Number.isFinite)));
});

test("both local water levels drive probes, flight clearance and skiff boarding", () => {
  for (const level of [0, 60.96]) {
    const [x, z] = wetPoint(level);
    const reading = P.cast(grid, [x, level + 30, z], [0, -1, 0], 0);
    assert.equal(reading.kind, "water");
    assert.ok(Math.abs(reading.distance - 30) < 1e-8);
    assert.ok(Math.abs(reading.depth - (level - grid.surfaceAt(x, z))) < 1e-8);
    const bed = P.cast(grid, [x, level + 30, z], [0, -1, 0], null);
    assert.equal(bed.kind, "ground");
    assert.ok(bed.distance > reading.distance);
    const camera = S.homeCamera(world.style);
    S.setMode(camera, "fly"); camera.position = [x, level - 1, z];
    S.stepCamera(camera, new Set(), 0, grid, true, 0);
    assert.ok(camera.position[1] >= level + 2);
    assert.equal(S.boardSkiff(camera, grid, 0), true);
    assert.ok(Math.abs(camera.position[1] - level - S.SKIFF_EYE) < 1e-8);
    assert.equal(camera.mode, "skiff");
    S.stepCamera(camera, new Set(), 0.1, grid, false, 0);
    assert.equal(camera.mode, "fly");
  }
});

test("real water metadata survives a derived grid and uses rendered, not analytic, bed height", () => {
  const derived = grid.withHeights(grid.heights.slice());
  assert.equal(derived.site, world.site);
  assert.equal(derived.waterRegions, world.waterRegions);
  const [x, z] = wetPoint(60.96);
  assert.equal(derived.waterAt(x, z), 60.96);
  const dryBed = derived.withHeights(new Float32Array(derived.heights.length).fill(100));
  assert.equal(P.cast(dryBed, [x, 140, z], [0, -1, 0], 0).kind, "ground");
  assert.equal(S.boardSkiff(S.homeCamera(world.style), dryBed, 0), false);
});

test("two bounded water meshes use their own reflected planes and one geographic sun", () => {
  const { gl, renderer, camera } = setup();
  renderer.render(camera, 16.5, 0, layers);
  const water = gl.draws.filter(d => d.kind === "water");
  assert.equal(water.length, 2);
  assert.deepEqual(water.map(d => d.uniforms.uLevel).sort((a,b) => a-b), [0,60.96]);
  assert.equal(gl.framebuffers.length, 4); // legacy target, two real planes, one shadow map
  const expectedSun = HK.direction(16.5, world.site);
  for (const draw of gl.draws.filter(d => d.uniforms.uSun)) assert.deepEqual(draw.uniforms.uSun, expectedSun);
  for (const surface of water) {
    const reflected = gl.draws.find(d => d.reflected && d.kind === "land" && d.uniforms.uLevel === surface.uniforms.uLevel);
    assert.ok(reflected);
    assert.equal(surface.uniforms.uHasMirror, 1);
    assert.deepEqual(surface.uniforms.uMirrorVP, reflected.uniforms.uVP);
    assert.ok(Math.abs(reflected.uniforms.uEye[1] - (2 * surface.uniforms.uLevel - camera.position[1])) < 1e-8);
  }
  const allocations = [gl.buffers.length, gl.textures.length, gl.framebuffers.length];
  gl.draws.length = 0;
  renderer.render(camera, 16.5, 0.02, layers);
  assert.equal(gl.draws.some(d => d.reflected), false);
  assert.deepEqual([gl.buffers.length, gl.textures.length, gl.framebuffers.length], allocations);
  const sky = gl.draws.find(d => d.kind === "sky");
  assert.equal(sky.uniforms.uCloud, 0.59);
  assert.deepEqual(sky.uniforms.uWeather, [0,0]); // clouds do not manufacture fog or rain
  renderer.dispose();
  assert.ok(gl.buffers.every(b => b.deleted));
  assert.ok(gl.textures.every(t => t.deleted));
  assert.ok(gl.framebuffers.every(f => f.deleted));
});

test("regional reflection failure keeps both waters visible and switching presets frees extra targets", () => {
  const { gl, renderer, camera } = setup({ reflections: false });
  renderer.render(camera, 9, 0, layers);
  assert.equal(gl.draws.filter(d => d.kind === "water").length, 2);
  assert.ok(gl.draws.filter(d => d.kind === "water").every(d => d.uniforms.uHasMirror === 0));
  assert.equal(gl.draws.some(d => d.reflected), false);
  const extra = gl.framebuffers.slice(1,3);
  const old = T.createWorld(), oldGrid = T.buildGrid(old, 16);
  renderer.loadWorld(old, oldGrid, T.scatter(old,oldGrid,10));
  assert.ok(extra.every(f => f.deleted));
  gl.draws.length = 0;
  renderer.render(S.homeCamera(old.style), 16.5, 0.04, layers);
  assert.equal(gl.draws.filter(d => d.kind === "water").length, 1);
  assert.equal(gl.draws.find(d => d.kind === "sky").uniforms.uCloud, 0);
  assert.deepEqual(gl.draws.find(d => d.kind === "land").uniforms.uSun, S.sunDirection(16.5));
  renderer.dispose();
});

test("East Dam passport visits factual landmarks and seed changes never move the stops", () => {
  const course = E.buildCourse(world, grid);
  assert.deepEqual(course.gates.map(g=>g.name), ["藍色錨形紀念碑","S 形六角形岩柱","海蝕洞觀賞點"]);
  const run = E.start(course);
  for (const gate of course.gates) {
    assert.ok(gate.center[1] >= grid.surfaceAt(gate.center[0],gate.center[2]) + 20 - 1e-8);
    for (let i=0;i<10;i++) E.advance(run,gate.center,0,.1);
  }
  assert.equal(run.finished,true);
  assert.equal(run.collected,3);
  const other = T.createWorld("DIFFERENT-FOLIAGE","eastdam");
  const otherCourse = E.buildCourse(other,T.buildGrid(other,72));
  assert.deepEqual(otherCourse.gates,course.gates);
  assert.equal(otherCourse.key,course.key);
});
