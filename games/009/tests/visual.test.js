"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../js/track");
const C = require("../js/camera");
const {Renderer} = require("../js/render");
const {RecordingGL} = require("./recording-gl");

test("a marble that stops inside the shadow throttle window receives its final shadow pose", () => {
  const gl = new RecordingGL();
  const canvas = {width: 800, height: 600, getContext: () => gl};
  const renderer = new Renderer(canvas), course = T.build(T.PRESETS.empty);
  renderer.course(course);
  const camera = new C.Orbit();
  camera.setCourse(course);
  camera.resize(800, 600, true);
  const view = camera.update(0, true);
  const ball = {p: [-7, 4.5, -3.8], q: [0, 0, 0, 1], color: 0};
  renderer.render(view, [ball], 0, true);
  assert.equal(gl.shadowPasses, 1);
  ball.p[0] += 0.2;
  renderer.render(view, [ball], 16, true);
  assert.equal(gl.shadowPasses, 1, "moving frames still respect the 32 ms cache");
  renderer.render(view, [ball], 17, false);
  assert.equal(gl.shadowPasses, 2, "the transition to rest updates the cached pose");
  assert.ok(Math.abs(renderer.depth.program.uniforms.get("uModel")[12] - ball.p[0]) < 1e-6);
  renderer.render(view, [ball], 30, false);
  assert.equal(gl.shadowPasses, 2, "idle frames reuse the final shadow");
});
