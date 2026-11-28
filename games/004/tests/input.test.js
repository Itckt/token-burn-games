'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const F = require('../js/flight.js');
const M = require('../js/math.js');

const close = (actual, expected, tolerance = 1e-7) =>
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected);

test('dragging follows the visible lens at different viewport sizes, lookout fields and optical powers', () => {
  for (const subject of ['route', 'wheel', 'lanterns', 'junk']) {
    for (const [width, height] of [[390, 700], [1280, 720], [1920, 1080]]) {
      for (const power of [1, 2, 4]) {
        const state = F.createFlight(true);
        if (subject === 'junk') F.chooseRoute(state, 2);
        F.chooseLookout(state, subject);
        F.setGlass(state, power);
        const before = F.camera(state);
        assert.equal(F.dragLook(state, width * 0.01, height * 0.01, width, height), true);
        F.advance(state, 0);
        const shot = F.camera(state), basis = M.cameraBasis(shot.eye, shot.aim, shot.up);
        const oldCenter = M.subtract(before.aim, shot.eye), depth = M.dot(oldCenter, basis.forward);
        const lens = F.lensFor(shot.fov, width / height, state.magnification);
        // A 1% drag displaces the previous centre by 1% of the view (2% NDC).
        close(M.dot(oldCenter, basis.right) / depth / lens[0], -0.02, 0.0011);
        close(M.dot(oldCenter, basis.up) / depth / lens[1], -0.02, 0.0011);
      }
    }
  }
});

test('invalid pointer deltas and collapsed viewports cannot poison the camera', () => {
  const state = F.createFlight(true), before = F.camera(state);
  for (const invalid of [NaN, Infinity, -Infinity, undefined]) {
    assert.equal(F.look(state, invalid, 0), false);
    assert.equal(F.look(state, 0, invalid), false);
    assert.equal(F.dragLook(state, invalid, 5, 400, 300), false);
    assert.equal(F.dragLook(state, 5, invalid, 400, 300), false);
    assert.equal(F.dragLook(state, 5, 5, invalid, 300), false);
    assert.equal(F.dragLook(state, 5, 5, 400, invalid), false);
  }
  for (const size of [0, -1]) {
    assert.equal(F.dragLook(state, 5, 5, size, 300), false);
    assert.equal(F.dragLook(state, 5, 5, 400, size), false);
  }
  F.advance(state, 0);
  assert.deepEqual(F.camera(state), before);
  assert.ok(F.dragLook(state, 12, -8, 400, 300));
  F.advance(state, 0);
  assert.ok(F.camera(state).aim.every(Number.isFinite));
});

test('directional zoom stays at the ends, keyboard zoom still cycles and interrupted zoom remains continuous', () => {
  const paused = F.createFlight(true);
  assert.equal(F.stepGlass(paused, -1), false);
  for (const power of [2, 4]) {
    assert.equal(F.stepGlass(paused, 1), true);
    assert.equal(paused.glass, power);
    assert.equal(paused.magnification, power);
  }
  assert.equal(F.stepGlass(paused, 1), false);
  F.cycleGlass(paused);
  assert.equal(paused.glass, 1);
  for (const power of [0, 3, -1, NaN, Infinity, '2']) assert.equal(F.setGlass(paused, power), false);
  for (const direction of [0, NaN, Infinity, undefined]) assert.equal(F.stepGlass(paused, direction), false);
  const state = F.createFlight();
  F.setGlass(state, 4);
  F.advance(state, 0.1);
  const halfway = state.magnification;
  assert.ok(halfway > 1 && halfway < 4);
  F.setGlass(state, 1);
  assert.equal(state.magnification, halfway);
  F.advance(state, 0.1);
  assert.ok(state.magnification > 1 && state.magnification < halfway);
});

test('nearby subjects settle promptly, interrupted turns stay continuous and route travel keeps its slower pace', () => {
  const state = F.createFlight();
  state.playing = false;
  const first = F.camera(state);
  F.chooseLookout(state, 'wheel');
  assert.deepEqual(F.camera(state), first);
  for (let i = 0; i < 5; i++) F.advance(state, 0.1);
  const displayed = F.camera(state);
  F.chooseLookout(state, 'timehouse');
  assert.deepEqual(F.camera(state), displayed);
  for (let i = 0; i < 10; i++) F.advance(state, 0.1);
  assert.equal(state.transition, null);
  assert.deepEqual(F.camera(state).aim, F.lookoutPoint('timehouse', state.worldTime));
  F.chooseRoute(state, 2);
  for (let i = 0; i < 10; i++) F.advance(state, 0.1);
  assert.ok(state.transition, 'cross-harbour travel remains gradual');
  for (let i = 0; i < 10; i++) F.advance(state, 0.1);
  assert.equal(state.transition, null);
  assert.equal(state.worldTime, 0);
});
