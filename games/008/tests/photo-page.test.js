"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { mount, html } = require("./support/page");
const { CommandGL } = require("./support/gl");
const T = require("../js/terrain");
const P = require("../js/photo");
const M = require("../js/math");
const world = T.createWorld("film", "eastdam"), stations = P.buildStations(world.site, T.buildGrid(world));

function frame(page, count = 1, ms = 1000 / 60) {
  page.advance(count, ms);
  assert.ok(page.el("scene-error").hidden, page.el("error-detail").textContent);
  assert.equal(page.frameCount(), 1);
}
function begin(page, level) {
  page.el("photo-level").value = level;
  page.click("photo-start"); frame(page);
  assert.equal(page.el("viewer").dataset.mode, "photo");
  assert.equal(page.el("photo-desk").hidden, false);
}
const sky = page => page.gl.draws.findLast(d => d.kind === "sky" && !d.reflected);
function composeWithControls(page, st) {
  const canvas = page.el("world"), forward = sky(page).uniforms.uForward;
  const d = M.subtract(st.target, st.eye), horizontal = Math.hypot(d[0], d[2]);
  const lens = Math.round(24 * st.fill * Math.hypot(...d) ** 2 / (st.height * horizontal));
  page.el("photo-lens").value = String(lens); page.el("photo-lens").emit("input");
  const offset = Math.atan((st.anchor - 0.5) * 36 / lens);
  const yaw = Math.atan2(d[0], -d[2]) - offset, pitch = Math.atan2(d[1], horizontal * Math.cos(offset));
  const turn = M.wrap(yaw - Math.atan2(forward[0], -forward[2]) + Math.PI, M.TAU) - Math.PI;
  const sensitivity = 0.004 * 24 / lens;
  page.pointer(canvas, "pointerdown", 4, 150, 120);
  page.pointer(canvas, "pointermove", 4, 150 + turn / sensitivity, 120 - (pitch - Math.asin(forward[1])) / sensitivity);
  page.pointer(canvas, "pointerup", 4, 150, 120);
  frame(page, 8, 100);
  assert.equal(page.el("photo-cue").dataset.ready, "true", st.id + " can be framed with normal controls");
}

test("the featured roll visits three real trail positions, changes optical zoom and prints exactly the viewfinder crop", () => {
  const records = new Map(), storage = { getItem: k => records.get(k), setItem: (k, v) => records.set(k, v) };
  const p = mount({ storage }); frame(p);
  assert.equal(p.el("place-name").textContent, "Alder Basin");
  assert.match(html, /\(c\) OpenStreetMap contributors/);
  p.click("quick-expedition");
  begin(p, "assignment");
  assert.equal(p.el("site-credit").hidden, false); assert.equal(p.el("clock").textContent, "09:10");
  assert.ok(p.el("touch-flight").hidden && p.el("probe").disabled);
  const original = sky(p).uniforms.uFrustum[1], allocations = [p.gl.buffers.length, p.gl.textures.length];
  p.el("world").emit("wheel", { deltaMode: 0, deltaY: -300 }); frame(p, 1, 100);
  const zoomed = sky(p).uniforms.uFrustum[1];
  assert.ok(zoomed < original);
  for (const draw of p.gl.draws.filter(d => d.kind === "sky" && d.reflected).slice(-2)) {
    assert.equal(draw.uniforms.uFrustum[1], zoomed, "both water reflections use the new lens");
  }
  assert.deepEqual([p.gl.buffers.length, p.gl.textures.length], allocations);
  p.key("keydown", "Space", " ", { repeat: true }); frame(p);
  assert.match(p.el("photo-roll").textContent, /餘 5/);
  p.key("keydown", "Space", " "); p.key("keyup", "Space"); frame(p);
  assert.match(p.el("photo-roll").textContent, /餘 4/);
  assert.match(p.el("photo-feedback").textContent, /未收錄/);
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i], negative = p.el("negative-" + i);
    const draw = p.gl.draws.findLast(d => d.kind === "land" && !d.reflected);
    assert.deepEqual(draw.uniforms.uEye, st.eye);
    assert.equal(p.el("photo-subject").textContent, st.name);
    composeWithControls(p, st);
    if (i === 1) p.click("photo-action");
    else { p.key("keydown", "Space", " "); p.key("keyup", "Space"); }
    frame(p);
    assert.equal(negative.ink.images, 1); assert.equal(negative.ink.sheet, p.el("world"));
    const [, , w, h] = sky(p).viewport, crop = P.filmFrame(w, h, st.startLens);
    assert.deepEqual(negative.ink.sheetRect, [crop.x, crop.y, crop.w, crop.h, 0, 0, 360, 240]);
    assert.match(p.el("exposure-" + i).textContent, /HKT · \d+ mm · (100|9\d) 分/);
    assert.equal(p.el("photo-lens").disabled, true);
    if (i < 2) {
      p.gl.draws.length = 0;
      p.click("photo-action"); frame(p);
      assert.deepEqual(p.gl.draws.filter(d => d.kind === "water").map(d => d.uniforms.uLevel), [0]);
      assert.ok(!p.gl.draws.some(d => d.reflected && d.uniforms.uLevel === 60.96), "the hidden upper reservoir costs no reflection pass");
    }
  }
  assert.match(p.el("photo-roll").textContent, /3 \/ 3.*餘 1/);
  assert.match(p.el("photo-feedback").textContent, /三景入冊.*同級最高/);
  assert.ok(Number(records.get("field-atlas.east-dam-film.v1.assignment")) >= 294);
  p.click("photo-exit"); frame(p);
  assert.ok(p.el("photo-desk").hidden && p.el("film-frame").hidden);
  assert.equal(p.el("viewer").dataset.mode, "fly"); assert.equal(p.el("probe").disabled, false);
  const standardFrustum = Math.tan(26 * Math.PI / 180);
  assert.ok(Math.abs(sky(p).uniforms.uFrustum[1] - standardFrustum) < 1e-12);
});

test("shutter requests cancel on interruptions, a spent roll can retry, and a text contact sheet works without 2D", () => {
  const p = mount({ touch: true, no2d: true }); frame(p); begin(p, "assignment");
  p.click("photo-action"); p.click("quick-pause"); frame(p, 1, 2000); p.click("photo-action");
  p.click("quick-pause"); frame(p); assert.match(p.el("photo-roll").textContent, /餘 5/);
  p.click("photo-action"); p.click("guide-open"); frame(p); p.click("guide-close"); frame(p);
  p.click("photo-action"); p.window.emit("blur"); p.window.emit("focus"); frame(p);
  p.click("photo-action"); p.document.hidden = true; p.document.emit("visibilitychange");
  p.document.hidden = false; p.document.emit("visibilitychange"); frame(p);
  p.click("photo-action"); p.el("world").emit("webglcontextlost");
  assert.ok(p.el("photo-desk").hidden && p.el("photo-start").disabled);
  p.gl = new CommandGL(); p.el("world").emit("webglcontextrestored"); frame(p, 1, 10000);
  assert.match(p.el("photo-roll").textContent, /餘 5/);
  for (let i = 0; i < 5; i++) { p.click("photo-action"); frame(p); }
  assert.match(p.el("photo-feedback").textContent, /底片用完/); assert.match(p.el("photo-roll").textContent, /餘 0/);
  p.click("photo-action"); frame(p);
  assert.match(p.el("photo-roll").textContent, /0 \/ 3.*餘 5/);
  composeWithControls(p, stations[0]); p.click("photo-action"); frame(p);
  assert.equal(p.el("print-0").dataset.image, "false"); assert.match(p.el("exposure-0").textContent, /09:10 HKT/);
  p.el("world").emit("webglcontextlost"); p.gl = new CommandGL(); p.el("world").emit("webglcontextrestored"); frame(p);
  assert.match(p.el("photo-roll").textContent, /1 \/ 3.*餘 4/);
  p.click("quick-reset"); frame(p); assert.equal(p.el("viewer").dataset.mode, "orbit"); assert.ok(p.el("photo-desk").hidden);
  p.click("photo-start"); p.click("quick-harbour"); frame(p);
  assert.equal(p.el("place-name").textContent, "獅嶺水塘"); assert.ok(p.el("photo-desk").hidden);
  const failed = mount({ webgl: false });
  assert.ok(failed.el("photo-start").disabled && failed.el("photo-level").disabled);
  failed.click("photo-start"); assert.equal(failed.frameCount(), 0);
});
