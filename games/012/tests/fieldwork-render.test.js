"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { application, html } = require("./fixtures.js");
const { LANDMARKS, SITES, landmarkProjection } = require("../js/hk-geography.js");
const { projectHorizontal, openingScene, PIXELS_PER_DEGREE } = require("../js/fieldwork.js");
const { observerAt, observe, degrees } = require("../js/sky.js");
function near(actual, expected, eps = 1e-7) { assert.ok(Math.abs(actual - expected) <= eps, actual + " != " + expected); }
function change(p, id, value, event = "input") { p.get(id).value = String(value); p.get(id).emit(event); }

test("the original harbour SVG uses sourced landmark bearings and heights with readable foreground ticks", () => {
  const p = application({ classic: true }); p.get("field-open").click();
  assert.ok(html.indexOf('id="field-ground"') < html.indexOf('id="field-grid"'), "Compass labels must be painted after the ground");
  for (let index = 0; index < LANDMARKS.length; index++) {
    const landmark = LANDMARKS[index], projection = landmarkProjection(SITES.harbour, landmark);
    const point = projectHorizontal(projection.bearingDeg, projection.elevationDeg, 200, 5);
    const node = p.get("field-buildings").children[index], label = node.children.at(-1);
    assert.equal(node.getAttribute("display"), "inline");
    near(Number(label.getAttribute("x")), point.x);
    const path = node.children[1].getAttribute("d");
    assert.ok(path.includes(String(point.y)), "Published building height must reach the calculated top");
    assert.match(p.get("field-landmarks").children[index].children[1].textContent, new RegExp(projection.bearingDeg.toFixed(1).replace(".", "\\.") + "°"));
    p.get("field-landmarks").children[index].click();
    near(parseFloat(p.get("field-bearing-value").textContent), projection.bearingDeg, .051);
    p.get("sky-close").click(); p.get("field-open").click();
  }
});

test("the sunset marker keeps its label inside the right edge and exposes changing accessible text", () => {
  const p = application(); p.get("field-open").click();
  const job = openingScene(), sight = observe("sun", observerAt(job.day, SITES.harbour));
  const expected = projectHorizontal(degrees(sight.azimuth), degrees(sight.altitude), 200, 5);
  const sun = p.get("field-targets").children[1], disk = sun.children[1], label = sun.children[2];
  near(Number(disk.getAttribute("cx")), expected.x); near(Number(disk.getAttribute("cy")), expected.y);
  near(Number(disk.getAttribute("r")), degrees(sight.diameter) * PIXELS_PER_DEGREE / 2);
  assert.equal(label.getAttribute("text-anchor"), "end");
  assert.ok(Number(label.getAttribute("x")) < expected.x);
  assert.equal(p.get("field-targets").children.filter(node => node.getAttribute("display") === "inline").length, 1);
  assert.match(p.get("field-view-title").textContent, /文化中心.*2026-01-01 17:36 HKT/);
  assert.match(p.get("field-view-description").textContent, /244\.1.*理想|244\.1.*仰角/);
  const before = p.get("field-view-title").textContent;
  p.get("field-right").click(); assert.notEqual(p.get("field-view-title").textContent, before);
});

test("one-degree touch nudges wrap north, clamp elevation and leave the observation time alone", () => {
  const p = application(); p.get("field-open").click();
  const originalTime = p.get("sky-time").textContent, originalDate = p.get("sky-date").textContent;
  change(p, "field-bearing", 0); p.get("field-left").click();
  assert.equal(p.get("field-bearing-value").textContent, "359.0°");
  p.get("field-right").click(); assert.equal(p.get("field-bearing-value").textContent, "0.0°");
  change(p, "field-elevation", 90); p.get("field-up").click();
  assert.equal(p.get("field-elevation-value").textContent, "90.0°");
  change(p, "field-elevation", -10); p.get("field-down").click();
  assert.equal(p.get("field-elevation-value").textContent, "-10.0°");
  assert.equal(p.get("sky-time").textContent, originalTime); assert.equal(p.get("sky-date").textContent, originalDate);
  near(Number(p.get("field-horizon").getAttribute("y1")), 180 - 10 * PIXELS_PER_DEGREE);
});

test("climate scenarios change only illustrated clouds and keep the factual monthly normals labelled", () => {
  const p = application({ offline: true }); p.get("field-open").click();
  const visibleClouds = () => p.get("field-clouds").children.filter(node => node.getAttribute("display") !== "none").length;
  assert.equal(visibleClouds(), 6);
  assert.match(p.get("field-weather-summary").textContent, /1 月常態：16\.5 °C.*74%.*62%.*33\.2 mm/);
  const skyTime = p.get("sky-time").textContent, altitude = p.get("sky-alt").textContent;
  change(p, "field-weather", "clear", "change"); assert.equal(visibleClouds(), 0);
  assert.equal(p.get("sky-time").textContent, skyTime); assert.equal(p.get("sky-alt").textContent, altitude);
  p.get("field-mission-cards").children[2].click();
  change(p, "field-weather", "normal", "change"); assert.equal(visibleClouds(), 8);
  assert.match(p.get("field-weather-summary").textContent, /6 月常態：28\.3 °C.*77%.*491\.5 mm/);
  assert.match(html, /1991–2020 月平均/); assert.match(html, /唔係當日天氣、預報或觀星成功率/);
});
