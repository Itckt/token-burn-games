"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const scenery = require("../js/scenery.js");

test("scene clocks wrap the actual selected minute over a twelve-hour dial", () => {
  assert.deepEqual(scenery.clockHands(0), { hour: 0, minute: 0 });
  assert.deepEqual(scenery.clockHands(720), { hour: 0, minute: 0 });
  assert.deepEqual(scenery.clockHands(15), { hour: 7.5, minute: 90 });
  assert.deepEqual(scenery.clockHands(13 * 60 + 30), { hour: 45, minute: 180 });
  assert.deepEqual(scenery.clockHands(-15), { hour: 352.5, minute: 270 });
  assert.deepEqual(scenery.clockHands(15.5), { hour: 7.75, minute: 93 });
  for (const invalid of [NaN, Infinity, -Infinity, "720", undefined, null]) {
    assert.throws(() => scenery.clockHands(invalid), RangeError);
  }
});

test("static scene markup cannot turn untrusted scene or time input into HTML", () => {
  for (const id of ["<script>", "__proto__", "constructor", "TST", "", null]) {
    assert.throws(() => scenery.markup(id), RangeError);
  }
  for (const minutes of [NaN, Infinity, "0)\" onload=\"alert(1)"]) {
    assert.throws(() => scenery.markup("tst", minutes), RangeError);
  }
  for (const id of scenery.SCENES) {
    const svg = scenery.markup(id);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /preserveAspectRatio="xMidYMax meet"/);
    assert.match(svg, /aria-hidden="true"/);
    assert.doesNotMatch(svg, /<(?:script|image|foreignObject|iframe|animate|set)\b|\son[a-z]+=|(?:href|src)=|@(?:HOUR|MINUTE)@/i);
    for (const resource of svg.matchAll(/url\(([^)]+)\)/g)) assert.match(resource[1], /^#[a-z-]+$/);
    assert.equal(svg, scenery.markup(id, 720));
  }
});

test("both clock hands use the same centre and follow scene time without a loop", () => {
  const svg = scenery.markup("tst", 18 * 60 + 45);
  assert.match(svg, /<g transform="translate\(170 280\)">/);
  assert.match(svg, /id="scene-hour-hand"[^>]*transform="rotate\(202\.5\)"/);
  assert.match(svg, /id="scene-minute-hand"[^>]*transform="rotate\(270\)"/);
  assert.doesNotMatch(scenery.markup("ymt", 0), /scene-(?:hour|minute)-hand/);
  const source = fs.readFileSync(path.join(__dirname, "../js/scenery.js"), "utf8");
  assert.doesNotMatch(source, /\b(?:requestAnimationFrame|setInterval|setTimeout|fetch|XMLHttpRequest)\s*\(/);
});

test("the documented tower and rod retain the 44-to-7 height ratio", () => {
  const size = scenery.CLOCK_TOWER;
  assert.equal((size.base - size.bodyTop) / size.pixelsPerMetre, 44);
  assert.equal((size.bodyTop - size.rodTop) / size.pixelsPerMetre, 7);
  // The rotated map bounding box is deliberately not used as facade width.
  assert.equal(size.frontagePixels / size.pixelsPerMetre, 7);
  const svg = scenery.markup("tst");
  assert.match(svg, /data-body-height-m="44" data-rod-height-m="7"/);
  assert.match(svg, /M170 127v56/);
});

test("the two places have distinct documented architectural and bilingual details", () => {
  const tst = scenery.markup("tst"), ymt = scenery.markup("ymt");
  for (const landmark of ["clock-tower", "hkcc", "space-museum"]) assert.ok(tst.includes(`data-landmark="${landmark}"`));
  for (const landmark of ["ymt-theatre", "red-brick-building"]) assert.ok(ymt.includes(`data-landmark="${landmark}"`));
  assert.match(tst, /Salisbury Road[\s\S]*梳士巴利道/);
  assert.match(ymt, /Waterloo Road[\s\S]*窩打老道/);
  assert.match(ymt, /scene-ridge-chimney/);
  assert.match(ymt, /scene-masks/);
  assert.match(ymt, /scene-verandah/);
  assert.match(ymt, /scene-iron/);
  assert.match(tst, /scene-dome/);
});

test("scenery also works as a local classic browser script without CommonJS", () => {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/scenery.js"), "utf8"), context);
  assert.equal(typeof context.TwistScenery.markup, "function");
  assert.equal(context.TwistScenery.markup("tst", 90), scenery.markup("tst", 90));
});
