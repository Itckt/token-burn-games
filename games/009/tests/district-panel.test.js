"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const UI = require("../js/district-panel");
const M = require("../js/math");

test("street labels project with column-major camera matrices and reject clipping or points behind the camera", () => {
  const identity = M.identity();
  assert.deepEqual(UI.projectPoint(identity, [0, 0, 0], 800, 600), {x: 400, y: 300, depth: 0});
  assert.deepEqual(UI.projectPoint(identity, [-0.5, 0.5, 0.2], 800, 600), {x: 200, y: 150, depth: 0.2});
  for (const p of [[2, 0, 0], [0, -2, 0], [0, 0, 2], [NaN, 0, 0]]) assert.equal(UI.projectPoint(identity, p, 800, 600), null);
  const behind = M.identity(); behind[15] = -1;
  assert.equal(UI.projectPoint(behind, [0, 0, 0], 800, 600), null);
  assert.equal(UI.projectPoint(identity, [0, 0, 0], 0, 600), null);
  const moved = M.identity(); moved[12] = 0.25;
  assert.equal(UI.projectPoint(moved, [0, 0, 0], 800, 600).x, 500);
});

test("projected street labels avoid controls, feedback and one another, with a fixed maximum", () => {
  const matrix = M.identity();
  const crowd = [
    {id: "ordinary", p: [0, 0, 0], width: 120, height: 42, priority: 2},
    {id: "route", p: [0, 0, 0], width: 120, height: 42, priority: 0},
    {id: "heading", p: [0, 0.8, 0]},
    {id: "transport", p: [0, -0.8, 0]},
    {id: "edge", p: [-0.98, 0, 0]}
  ];
  assert.deepEqual(UI.visibleLabels(crowd, matrix, 800, 600).map(v => v.item.id), ["route"]);
  const blocked = [{left: 320, right: 480, top: 230, bottom: 330}];
  assert.equal(UI.visibleLabels(crowd, matrix, 800, 600, blocked).length, 0);
  const many = [];
  for (let row = 0; row < 5; row++) for (let col = 0; col < 8; col++) {
    many.push({p: [-0.88 + col * 0.25, 0.55 - row * 0.25, 0], width: 90, height: 30});
  }
  const visible = UI.visibleLabels(many, matrix, 1200, 1000);
  assert.equal(visible.length, UI.MAX_LABELS);
  for (let i = 0; i < visible.length; i++) for (let j = i + 1; j < visible.length; j++) {
    const a = visible[i].box, b = visible[j].box;
    assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
  }
});

test("decimal scene hours show real minutes instead of treating tenths as clock minutes", () => {
  assert.equal(UI.formatTime(17.1), "17:06");
  assert.equal(UI.formatTime(6), "06:00");
  assert.equal(UI.formatTime(20), "20:00");
  assert.equal(UI.formatTime(NaN), "--:--");
});

test("the actual district panel exposes source scale and weather controls, then restores the held workshop", () => {
  const {workshop} = require("./workshop-harness");
  const w = workshop();
  w.id("pause").click(); w.id("drop").click();
  assert.equal(w.id("in-play").textContent, "1");
  w.id("district-open").click(); w.tick();
  assert.equal(w.id("gl-error").hidden, true, w.id("error-detail").textContent);
  assert.equal(w.id("district-panel").hidden, false);
  assert.equal(w.id("district-overlay").hidden, false);
  assert.equal(w.id("district-credit").hidden, false);
  assert.match(w.id("district-credit").textContent, /地政總署.*CSDI/);
  assert.match(w.id("district-source-counts").textContent, /建築物部分／輪廓 \d+/);
  assert.match(w.id("district-distance").textContent, /街道原線 \d+ m \/ 圓角賽道 \d+ m/);
  assert.match(w.id("district-suggested-speed").textContent, /模型單位\/s/);
  assert.match(w.id("district-map-scale").textContent, /1 單位 = 4 米/);
  assert.ok(w.id("district-minimap").pen.copies > 0);
  const labels = w.id("district-overlay").children.filter(label => !label.hidden);
  assert.ok(labels.length > 0 && labels.length <= UI.MAX_LABELS);
  w.id("district-weather").children.find(button => button.dataset.districtWeather === "july-rain").click();
  assert.equal(w.id("district-overlay").classList.contains("district-rainy"), true);
  assert.equal(w.id("district-climate-temperature").textContent, "28.9°C");
  assert.match(w.id("district-climate-heading").textContent, /1991–2020 · 7 月氣候平均/);
  const clock = w.id("district-clock");
  assert.equal(clock.getAttribute("min"), "6"); assert.equal(clock.getAttribute("max"), "22");
  clock.value = "17.1"; clock.fire("input");
  assert.equal(w.id("district-clock-value").textContent, "2026-07-15 · 17:06");
  assert.match(w.id("district-solar").textContent, /太陽高度 .*° · 方位 .*°/);
  assert.equal(w.id("district-heading-leave").textContent, "返回工房");
  w.id("district-heading-leave").click();
  assert.equal(w.id("district-panel").hidden, true);
  assert.equal(w.id("district-overlay").hidden, true);
  assert.equal(w.id("district-credit").hidden, true);
  assert.equal(w.id("in-play").textContent, "1");
  assert.equal(w.id("sim-state").textContent, "Physics paused");
});
