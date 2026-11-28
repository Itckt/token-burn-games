"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const A = require("../js/cartography");
const D = require("../js/eastdam-data");

class Ink {
  constructor() { this.commands = []; this.rects = []; this.labels = []; this.depth = 0; }
  record(name, args) {
    for (const value of args) if (typeof value === "number") assert.ok(Number.isFinite(value), name + " must be finite");
    this.commands.push([name, ...args]);
  }
  beginPath() { this.record("beginPath", []); }
  closePath() { this.record("closePath", []); }
  moveTo(...args) { this.record("moveTo", args); }
  lineTo(...args) { this.record("lineTo", args); }
  arc(...args) { this.record("arc", args); }
  scale(...args) { this.record("scale", args); }
  setLineDash(...args) { this.record("setLineDash", args); }
  fill() { this.record("fill", [this.fillStyle]); }
  stroke() { this.record("stroke", [this.strokeStyle, this.lineWidth]); }
  fillRect(...args) { this.record("fillRect", args); this.rects.push({ color: this.fillStyle, rect: args }); }
  fillText(text, ...args) { this.record("fillText", [text, ...args]); this.labels.push(text); }
  drawImage(...args) { this.record("drawImage", args.slice(1)); }
  save() { this.depth++; }
  restore() { assert.ok(this.depth > 0); this.depth--; }
  createLinearGradient() { return { addColorStop() {} }; }
}
function canvas(width = 800, height = 800) {
  const ink = new Ink();
  return { width, height, ink, getContext: type => type === "2d" ? ink : null };
}
function withCanvas(run) {
  const before = global.document;
  global.document = { createElement: tag => { assert.equal(tag, "canvas"); return canvas(); } };
  try { return run(); } finally {
    if (before === undefined) delete global.document; else global.document = before;
  }
}
function regionalGrid() {
  return {
    segments: 4, side: 5, step: 132, heights: new Float32Array(25).fill(10), splits: new Uint8Array(16),
    surfaceAt: (x, z) => x > 0 && z > 0 ? -2 : 10,
    waterRegions: [
      { level: 60.96, polygon: [[-264, -264], [0, -264], [0, 264], [-264, 264]] },
      { level: 0, polygon: [[0, -264], [264, -264], [264, 264], [0, 264]] }
    ]
  };
}

test("East Dam keeps all official horizontal vertices, real metres and explicit illustrative heights", () => {
  const source = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/east-dam-trail.geojson"), "utf8"));
  const coordinates = source.features[0].geometry.coordinates;
  assert.equal(coordinates.length, 71);
  assert.deepEqual(D.rawTrail, coordinates.map(([lon, lat]) => [lat, lon, null]));
  assert.equal(D.trailElevation, "illustrative");
  assert.equal(D.sourceElevation, false);
  assert.equal(D.horizontalScale, 1);
  assert.ok(Math.abs(D.modelHorizontalLengthMetres - 1401.959) < 0.01);
  assert.ok(D.trail3D.every(p => p.every(Number.isFinite) && Math.max(Math.abs(p[0]), Math.abs(p[2])) < 261));
  for (const point of D.trail) {
    const world = D.project(...point), original = D.unproject(world.x, world.z);
    assert.ok(Math.abs(original.lat - point[0]) < 1e-12 && Math.abs(original.lon - point[1]) < 1e-12);
  }
  assert.match(D.attribution, /香港特別行政區政府.*漁農自然護理署.*CSDI/);
  assert.equal(D.licence.url, source.licence);
});

test("East Dam preset has its own balanced coastal illustration", () => {
  const real = canvas(480, 140), imaginary = canvas(480, 140);
  A.poster(real, "eastdam"); A.poster(imaginary, "harbour");
  assert.equal(real.ink.depth, 0);
  assert.equal(imaginary.ink.depth, 0);
  assert.notDeepEqual(real.ink.commands, imaginary.ink.commands);
  assert.ok(real.ink.commands.some(c => c[0] === "fill" && c[1] === "#72b9b0"), "reservoir is visible");
  assert.ok(real.ink.commands.some(c => c[0] === "fill" && c[1] === "#4f929d"), "separate sea is visible");
});

test("regional atlas water cannot flood the dry sea-side road at the reservoir level", () => withCanvas(() => {
  const grid = regionalGrid(), base = canvas();
  const low = A.floodMap(base, grid, -100), high = A.floodMap(base, grid, 1000);
  assert.equal(low.real, true); assert.equal(low.regional, true);
  assert.equal(low.area, 0); assert.equal(low.volume, 0);
  assert.equal(low.sheet.ink.rects.length, 12, "8 reservoir cells and 4 sea cells, excluding the 4 dry coastal cells");
  assert.deepEqual(low.sheet.ink.rects, high.sheet.ink.rects, "global lake slider cannot change regional water");
  assert.ok(low.sheet.ink.rects.every(({ rect: [x, z] }) => x < 400 || z >= 400));
  const depth = A.depthChart(base, grid, 1000);
  assert.equal(depth.ink.rects.length, 12, "depth chart also respects local water boundaries");
}));

test("regional maps use waterAt and leave undefined or dry regions unpainted", () => withCanvas(() => {
  const grid = regionalGrid();
  grid.surfaceAt = () => -20;
  grid.waterAt = (x, z) => x < 0 && z < 0 ? 0 : -Infinity;
  const painted = A.floodMap(canvas(), grid, 60.96);
  assert.equal(painted.sheet.ink.rects.length, 4);
  assert.ok(painted.sheet.ink.rects.every(({ rect: [x, z] }) => x < 400 && z < 400));
  assert.deepEqual(A.floodMap(null, grid, 60.96), { sheet: null, area: 0, volume: 0, real: true, regional: true });
}));

test("official route, landmark names, north and metre scale remain on top of regional water", () => withCanvas(() => {
  const grid = regionalGrid();
  grid.routePoints = D.trail3D.map(p => [p[0], p[2]]);
  grid.site = { data: D, landmarks: D.landmarks };
  const base = A.atlas({ style: { mapTint: "#365849" } }, grid);
  const result = A.floodMap(base, grid, 60.96);
  for (const sheet of [base, result.sheet]) {
    assert.ok(sheet.ink.labels.includes("S 形六角形岩柱"));
    assert.ok(sheet.ink.labels.includes("100 米 · 1:1"));
    assert.ok(sheet.ink.labels.includes("北 N ↑"));
    assert.equal(sheet.ink.depth, 0);
  }
  const commands = result.sheet.ink.commands;
  const lastWater = commands.findLastIndex(c => c[0] === "fillRect" && c[3] === 200 && c[4] === 200);
  const routeInk = commands.findIndex(c => c[0] === "stroke" && c[1] === "#ffe0a4");
  assert.ok(routeInk > lastWater, "route is redrawn over the water fill");
}));

test("ordinary worlds keep their original exact inundation statistics and triangle painting", () => withCanvas(() => {
  const grid = regionalGrid();
  delete grid.waterRegions;
  grid.heights.fill(-2); grid.surfaceAt = () => -2;
  const flood = A.floodMap(canvas(), grid, 0);
  assert.equal(flood.area, 528 * 528);
  assert.equal(flood.volume, 2 * 528 * 528);
  assert.equal(flood.real, undefined);
  assert.equal(flood.sheet.ink.rects.length, 0, "existing triangle painter is retained");
}));
