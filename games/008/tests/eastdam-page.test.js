"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { mount, html, scripts, root } = require("./support/page");
const { CommandGL } = require("./support/gl");
const T = require("../js/terrain");
const E = require("../js/expedition");
const D = require("../js/eastdam-data");
const M = require("../js/math");
const art = require("../js/cartography");

function frame(page, count = 1, ms = 1000 / 60) {
  page.advance(count, ms);
  assert.ok(page.el("scene-error").hidden, page.el("error-detail").textContent);
  assert.equal(page.frameCount(), 1);
}
function pose(page) {
  return {
    position: page.gl.draws.findLast(d => d.kind === "land" && !d.reflected && d.uniforms.uKind === 0).uniforms.uEye,
    forward: page.gl.draws.findLast(d => d.kind === "sky" && !d.reflected).uniforms.uForward
  };
}
function enter(page) {
  frame(page); page.click("quick-eastdam"); frame(page);
  assert.equal(page.el("place-name").textContent, "萬宜水庫東壩");
  assert.equal(page.el("viewer").dataset.real, "true");
}
function expectedCoordinates(point) {
  const geographic = D.unproject(point[0], point[2]);
  return geographic.lat.toFixed(5) + "°N  " + geographic.lon.toFixed(5) + "°E";
}
function aim(page, target) {
  const camera = pose(page), delta = M.subtract(target, camera.position);
  const yaw = Math.atan2(camera.forward[0], -camera.forward[2]), pitch = Math.asin(camera.forward[1]);
  const nextYaw = Math.atan2(delta[0], -delta[2]), nextPitch = Math.atan2(delta[1], Math.hypot(delta[0], delta[2]));
  const turn = M.wrap(nextYaw - yaw + Math.PI, M.TAU) - Math.PI, canvas = page.el("world");
  page.pointer(canvas, "pointerdown", 9, 200, 200);
  page.pointer(canvas, "pointermove", 9, 200 + turn / 0.004, 200 - (nextPitch - pitch) / 0.004);
  page.pointer(canvas, "pointerup", 9, 200, 200); frame(page, 12, 100);
}
// Follow the actual user controls; never mutate camera state or award a stamp.
function arrive(page, target) {
  let count = 0;
  aim(page, target); page.key("keydown", "KeyW");
  while (Math.hypot(...M.subtract(target, pose(page).position)) > 8 && count++ < 260) {
    const distance = Math.hypot(...M.subtract(target, pose(page).position));
    page.key(distance > 65 ? "keydown" : "keyup", "ShiftLeft");
    frame(page, 1, 100);
    if (count % 18 === 0) {
      page.key("keyup", "KeyW"); page.key("keyup", "ShiftLeft");
      page.key("keydown", "KeyX"); frame(page); page.key("keyup", "KeyX");
      aim(page, target); page.key("keydown", "KeyW");
    }
  }
  page.key("keyup", "KeyW"); page.key("keyup", "ShiftLeft"); page.key("keydown", "KeyX");
  assert.ok(count < 260, "the official-site stop is reachable through normal flight controls");
}

test("East Dam launch, source panel, geographic coordinates, official route restore and legacy return work together", () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, "source coordinates must not reuse the observatory coordinate ID");
  assert.ok(scripts.every(src => /^js\/[a-z0-9-]+\.js$/.test(src) && fs.existsSync(path.join(root, src))), "all runtime scripts remain bundled and offline");
  assert.ok(fs.existsSync(path.join(root, "SOURCES_REAL_HK.md")), "the on-screen source link has its offline document");
  assert.match(html, /id="site-credit"[^>]*>路線 © 香港特別行政區政府（漁護署） · CSDI/);
  const page = mount(); frame(page);
  page.el("lake-level").value = "8"; page.el("lake-level").emit("input"); frame(page);
  page.click("quick-eastdam"); frame(page);
  for (const id of ["real-context", "site-credit", "site-time", "site-weather"]) assert.equal(page.el(id).hidden, false, id);
  assert.equal(page.el("basin-card").hidden, true);
  for (const id of ["lake-level", "trace-runoff", "chart-passage", "depth-chart"]) assert.equal(page.el(id).disabled, true, id);
  assert.ok(page.document.querySelectorAll("[data-wear]").every(button => button.disabled));
  assert.equal(page.el("route-name").textContent, "東壩官方步道 · 示意高程");
  assert.equal(page.el("route-length").textContent, "1402 m");
  assert.equal(page.el("profile-water").style.display, "none");
  assert.equal(page.el("eastdam-coordinates").textContent, expectedCoordinates(pose(page).position));
  assert.match(page.el("site-sun-times").textContent, /日出 06:4\d · 日落 17:3\d/);
  const geographic = page.el("eastdam-coordinates").textContent;
  page.click("study-open"); assert.ok(page.el("observatory").open);
  assert.match(page.el("site-coordinates").textContent, /^X .*Eye/);
  assert.equal(page.el("eastdam-coordinates").textContent, geographic);
  page.click("study-close");
  const firstFact = page.el("site-fact-title").textContent;
  page.click("site-fact-next"); assert.notEqual(page.el("site-fact-title").textContent, firstFact);
  page.click("fly"); page.key("keydown", "KeyW"); frame(page, 15, 100); page.key("keyup", "KeyW"); frame(page, 1, 100);
  assert.notEqual(page.el("eastdam-coordinates").textContent, geographic);
  assert.equal(page.el("eastdam-coordinates").textContent, expectedCoordinates(pose(page).position));
  page.click("plot-route");
  const map = page.el("survey"), rect = map.getBoundingClientRect(), mapFrame = art.mapFrame(rect.width, rect.height, null, true);
  for (const point of [[-20, 20], [50, -40]]) {
    const [px, py] = art.mapPoint(mapFrame, ...point);
    map.emit("click", { clientX: rect.left + px, clientY: rect.top + py });
  }
  assert.equal(page.el("route-name").textContent, "Plotted transect");
  assert.equal(page.el("restore-route").textContent, "返回官方步道");
  page.click("restore-route"); frame(page);
  assert.equal(page.el("route-name").textContent, "東壩官方步道 · 示意高程");
  assert.equal(page.el("route-length").textContent, "1402 m");
  page.document.querySelectorAll("[data-preset]").find(button => button.dataset.preset === "alpine").emit("click"); frame(page);
  assert.equal(page.el("place-name").textContent, "Alder Basin");
  assert.equal(page.el("viewer").dataset.real, "false");
  for (const id of ["real-context", "site-credit", "site-time", "site-weather"]) assert.equal(page.el(id).hidden, true, id);
  assert.equal(page.el("basin-card").hidden, false);
  for (const id of ["lake-level", "trace-runoff", "chart-passage", "depth-chart"]) assert.equal(page.el(id).disabled, false, id);
  assert.equal(page.el("level-readout").textContent, "+8 m");
  assert.equal(page.el("route-name").textContent, "Inlet traverse");
  assert.equal(page.el("profile-water").style.display, "");
});

test("East Dam's three real-site stations can be collected in order and show their place-specific notes", () => {
  const page = mount(); enter(page);
  const world = T.createWorld(T.DEFAULT_SEED, "eastdam"), course = E.buildCourse(world, T.buildGrid(world));
  page.click("quick-expedition"); frame(page);
  assert.match(page.el("expedition-title").textContent, /藍色錨形紀念碑/);
  for (let i = 0; i < course.gates.length; i++) {
    assert.match(page.el("stamp-" + i).getAttribute("aria-label"), new RegExp(course.gates[i].name));
    arrive(page, course.gates[i].center); frame(page, 12, 100); page.key("keyup", "KeyX");
    assert.equal(page.el("stamp-" + i).dataset.collected, "true");
    assert.equal(page.el("announcement").textContent, course.gates[i].note);
  }
  assert.match(page.el("expedition-guidance").textContent, /東壩三站完成.*官方步道/);
  assert.equal(page.el("expedition-result").hidden, false);
  page.click("expedition-end"); page.click("tour"); frame(page, 2, 100);
  assert.equal(page.el("viewer").dataset.mode, "tour");
  assert.equal(page.el("tour-progress").hidden, false);
  assert.equal(page.el("site-credit").hidden, false);
});

test("graphics context loss restores the real site, source context, disabled experiments and active stamp course", () => {
  const page = mount(); enter(page);
  page.click("quick-expedition"); frame(page);
  page.key("keydown", "KeyW"); frame(page, 7, 100); page.key("keyup", "KeyW");
  page.key("keydown", "KeyX"); frame(page); page.key("keyup", "KeyX");
  const eye = pose(page).position, title = page.el("expedition-title").textContent, coordinates = page.el("eastdam-coordinates").textContent;
  page.el("world").emit("webglcontextlost");
  assert.equal(page.frameCount(), 0);
  assert.equal(page.el("scene-error").hidden, false);
  assert.equal(page.el("expedition-hud").hidden, true);
  for (const id of ["quick-eastdam", "quick-expedition", "quick-relay", "study-open", "lake-level"]) assert.equal(page.el(id).disabled, true, id);
  page.gl = new CommandGL({ highp: false }); page.el("world").emit("webglcontextrestored"); frame(page, 1, 30000);
  assert.deepEqual(pose(page).position, eye);
  assert.equal(page.el("expedition-title").textContent, title);
  assert.equal(page.el("eastdam-coordinates").textContent, coordinates);
  assert.equal(page.el("real-context").hidden, false);
  assert.equal(page.el("site-credit").hidden, false);
  assert.equal(page.el("basin-card").hidden, true);
  for (const id of ["lake-level", "trace-runoff", "chart-passage", "depth-chart"]) assert.equal(page.el(id).disabled, true, id);
  assert.equal(page.el("quick-eastdam").disabled, false);
  assert.equal(page.el("expedition-hud").hidden, false);
  assert.equal(page.el("stamp-0").dataset.collected, "false");
});

test("the real scene works without 2D canvases and all new launch controls disable when WebGL fails", () => {
  const page = mount({ no2d: true }); enter(page);
  assert.equal(page.el("plot-route").disabled, true);
  assert.equal(page.el("site-credit").hidden, false);
  assert.match(page.el("eastdam-coordinates").textContent, /22\.\d+°N  114\.\d+°E/);
  page.click("quick-expedition"); frame(page);
  assert.equal(page.el("expedition-hud").hidden, false);
  const off = mount({ webgl: false });
  assert.match(off.el("error-detail").textContent, /WebGL is unavailable/);
  for (const id of ["quick-eastdam", "quick-harbour", "quick-expedition", "quick-relay", "tutorial-start", "quick-reset", "quick-pause"]) assert.equal(off.el(id).disabled, true, id);
  off.click("quick-eastdam");
  assert.equal(off.el("real-context").hidden, true);
  assert.equal(off.el("site-credit").hidden, true);
  assert.equal(off.frameCount(), 0);
  off.click("guide-open"); assert.equal(off.el("guide").open, true);
});
