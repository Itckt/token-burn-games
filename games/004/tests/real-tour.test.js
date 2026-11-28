'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const T = require('../js/real-tour.js');
const D = require('../js/real-data.js');
const C = require('../js/real-conditions.js');
const World = require('../js/real-world.js');
const M = require('../js/math.js');

function close(a, b, tolerance = 1e-8) { assert.ok(Math.abs(a - b) <= tolerance, a + ' vs ' + b); }
function pointClose(a, b, tolerance = 1e-8) { a.forEach((value, i) => close(value, b[i], tolerance)); }
function inPolygon(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > point[1]) !== (b[1] > point[1]) &&
        point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function distanceOnRoute(point) {
  let accumulated = 0, nearest = {distance: Infinity, travelled: 0};
  for (let i = 1; i < D.ferry.route.length; i++) {
    const a = D.ferry.route[i - 1], b = D.ferry.route[i];
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    const u = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / (length * length)));
    const distance = Math.hypot(point[0] - a[0] - dx * u, point[1] - a[1] - dz * u);
    if (distance < nearest.distance) nearest = {distance, travelled: accumulated + length * u};
    accumulated += length;
  }
  return {...nearest, total: accumulated};
}
function projection(state, aspect, point) {
  const shot = T.camera(state, aspect), basis = M.cameraBasis(shot.eye, shot.aim, shot.up);
  const effectiveFov = 2 * Math.atan(Math.tan(shot.fov / 2) / state.magnification);
  const matrix = M.multiply(M.perspective(effectiveFov, aspect, shot.near, 2000), M.viewMatrix(shot.eye, basis));
  const [x, y, , w] = M.transform(matrix, [...point, 1]);
  return [x / w, y / w, w];
}

test('the real harbour clock runs at visible 30×, clamps long frames and stops on this date at 24:00', () => {
  const state = T.createState(), start = state.minute;
  assert.equal(state.rate, 30);
  for (let i = 0; i < 10; i++) T.advance(state, 0.1);
  close(state.minute - start, 0.5);
  const beforeGap = state.minute;
  T.advance(state, 50);
  close(state.minute - beforeGap, 0.06);
  const frozen = state.minute;
  state.playing = false;
  for (const dt of [0, -1, NaN, Infinity, 0.1, 50]) T.advance(state, dt);
  close(state.minute, frozen);
  assert.equal(T.seek(state, NaN), false);
  assert.equal(T.seek(state, Infinity), false);
  close(state.minute, frozen);
  T.seek(state, 1439.99); state.playing = true; T.advance(state, 0.1);
  assert.equal(state.minute, 1440);
  assert.equal(state.playing, false);
  T.advance(state, 10);
  assert.equal(state.minute, 1440);
  T.seek(state, -1);
  assert.equal(state.minute, 0);
  assert.equal(T.createState(true).playing, false);
});

test('drag fractions and optical magnification preserve sensitivity while camera easing works when paused', () => {
  for (const power of [1, 2, 4]) {
    const a = T.createState(true), b = T.createState(true);
    a.glass = a.magnification = b.glass = b.magnification = power;
    T.drag(a, 60, -30, 600, 300); T.drag(b, 120, -60, 1200, 600);
    close(a.targetYaw, b.targetYaw); close(a.targetPitch, b.targetPitch);
    close(a.targetYaw * power, 0.26); close(a.targetPitch * power, -0.18);
    close(a.yaw, a.targetYaw); close(a.pitch, a.targetPitch);
  }
  const a = T.createState(), b = T.createState();
  a.playing = b.playing = false;
  for (const state of [a, b]) { T.look(state, 0.3, -0.2); T.zoom(state, 1); }
  assert.equal(T.turning(a), true);
  const time = a.minute;
  T.advance(a, 0.1);
  for (let i = 0; i < 10; i++) T.advance(b, 0.01);
  for (const field of ['yaw', 'pitch', 'magnification']) close(a[field], b[field]);
  close(a.minute, time);
  assert.ok(a.magnification > 1 && a.magnification < 2);
  for (let i = 0; i < 40; i++) T.advance(a, 0.1);
  assert.equal(T.turning(a), false);
  assert.equal(a.magnification, 2);
});

test('optical stops clamp and malformed control input cannot leave the camera with an undefined magnification', () => {
  const state = T.createState(true);
  for (const power of [2, 4, 4]) { T.zoom(state, 1); assert.equal(state.glass, power); }
  for (const power of [2, 1, 1]) { T.zoom(state, -1); assert.equal(state.glass, power); }
  for (const direction of [0, NaN, Infinity, -Infinity]) {
    const before = {...state}; T.zoom(state, direction); assert.deepEqual(state, before);
  }
  for (const [yaw, pitch] of [[NaN, 0.1], [0.1, Infinity], [-Infinity, 0]]) {
    const before = {...state}; T.look(state, yaw, pitch); assert.deepEqual(state, before);
  }
  for (const args of [[NaN, 10, 600, 300], [10, Infinity, 600, 300], [10, 10, 0, 300], [10, 10, 600, -1]]) {
    const before = {...state}; T.drag(state, ...args); assert.deepEqual(state, before);
  }
});

test('both ferry berths stay distinct overnight and positions remain continuous at opening and closing', () => {
  const first = D.ferry.route[0], last = D.ferry.route.at(-1);
  for (const minute of [0, 389, 390, 390.5, 1410, 1410.001, 1440]) {
    const outbound = T.ferryPose(minute, 0), returning = T.ferryPose(minute, 1);
    pointClose([outbound.x, outbound.z], first, 1e-6);
    pointClose([returning.x, returning.z], last, 1e-6);
    assert.equal(outbound.running, false); assert.equal(returning.running, false);
  }
  for (const minute of [390, 400, 410, 1410]) for (const index of [0, 1]) {
    const before = T.ferryPose(minute - 1e-5, index), after = T.ferryPose(minute + 1e-5, index);
    assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 0.001);
  }
  const north = T.ferryPose(400), south = T.ferryPose(410);
  pointClose([north.x, north.z], last);
  pointClose([south.x, south.z], first);
  assert.equal(T.ferryPose(391.001).running, true);
  assert.equal(T.ferryPose(391.001).destination, '尖沙咀');
  assert.equal(T.ferryPose(401.001).destination, '中環七號碼頭');
});

test('ferry progress follows route distance at a constant model speed and all vessels use metre-to-world tide scale', () => {
  const reference = distanceOnRoute(D.ferry.route[0]);
  close(T.routeLengthMetres, reference.total / D.scale);
  for (const fraction of [0, 0.03, 0.12, 0.3, 0.6, 0.85, 1]) {
    const pose = T.alongRoute(fraction), measured = distanceOnRoute([pose.x, pose.z]);
    close(measured.distance, 0);
    close(measured.travelled / measured.total, fraction);
    const outward = T.ferryPose(391 + fraction * T.travelMinutes);
    pointClose([outward.x, outward.z], [pose.x, pose.z]);
  }
  for (const minute of [0, 268, 695, 888, 1020, 1322, 1440]) for (const index of [0, 1]) {
    const pose = T.ferryPose(minute, index);
    close(pose.y, C.tideAt(minute) / D.metresPerUnit);
    assert.ok([pose.x, pose.y, pose.z, pose.angle].every(Number.isFinite));
  }
});

test('opposing ferries have a passing lane and every animated approach remains over the sourced harbour water', () => {
  const a = T.ferryPose(395.5, 0), b = T.ferryPose(395.5, 1);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 1, 'opposing hulls must not occupy the same water');
  for (let minute = 390; minute <= 410; minute += 0.05) for (const index of [0, 1]) {
    const boat = T.ferryPose(minute, index);
    assert.equal(D.land.some(polygon => inPolygon([boat.x, boat.z], polygon.points)), false,
      'ferry ' + index + ' crosses land at ' + minute);
  }
});

test('the ferry hull and roof camera remain continuous at both terminal reversals and polyline corners', () => {
  const state = T.createState(true); T.chooseView(state, 'crossing');
  const breaks = [390, 391, 400, 401, 410, 1410];
  let distance = 0;
  for (let i = 1; i < D.ferry.route.length - 1; i++) {
    distance += Math.hypot(D.ferry.route[i][0] - D.ferry.route[i - 1][0], D.ferry.route[i][1] - D.ferry.route[i - 1][1]);
    const fraction = distance / (T.routeLengthMetres * D.scale);
    breaks.push(391 + fraction * T.travelMinutes, 401 + (1 - fraction) * T.travelMinutes);
  }
  for (const minute of breaks) {
    state.minute = minute - 0.00001; const before = T.camera(state);
    state.minute = minute + 0.00001; const after = T.camera(state);
    assert.ok(Math.hypot(...M.subtract(after.eye, before.eye)) < 0.01, 'camera jumps at minute ' + minute);
    const first = M.normalize(M.subtract(before.aim, before.eye)), second = M.normalize(M.subtract(after.aim, after.eye));
    assert.ok(M.dot(first, second) > 0.9999, 'camera heading snaps at minute ' + minute);
    for (const index of [0, 1]) {
      const a = T.ferryPose(minute - 0.00001, index), b = T.ferryPose(minute + 0.00001, index);
      assert.ok(Math.hypot(Math.cos(a.angle) - Math.cos(b.angle), Math.sin(a.angle) - Math.sin(b.angle)) < 0.01,
        'a double-ended hull must not spin at a reversal');
    }
  }
  state.minute = 400; const arriving = T.camera(state);
  state.minute = 400.5; const duringDwell = T.camera(state);
  state.minute = 401; const departing = T.camera(state);
  pointClose([arriving.eye[0], arriving.eye[2]], [departing.eye[0], departing.eye[2]]);
  pointClose([arriving.eye[0], arriving.eye[2]], [duringDwell.eye[0], duringDwell.eye[2]]);
  assert.ok(M.dot(M.normalize(M.subtract(arriving.aim, arriving.eye)), M.normalize(M.subtract(departing.aim, departing.eye))) < -0.99);
});

test('the interpreted roof camera clears the vessel and stationary shore views are outside either berth', () => {
  const state = T.createState(true); T.chooseView(state, 'crossing');
  for (const minute of [390, 395, 400, 400.5, 405, 410, 1410]) {
    state.minute = minute;
    const boat = T.ferryPose(minute), shot = T.camera(state), c = Math.cos(boat.angle), s = Math.sin(boat.angle);
    const dx = shot.eye[0] - boat.x, dz = shot.eye[2] - boat.z;
    close(dx * c + dz * s, 1.52); close(dz * c - dx * s, 0);
    assert.ok(shot.eye[1] - boat.y > World.ferryDimensions.heightMetres * D.scale);
    assert.ok(shot.aim[1] > shot.eye[1], 'both travel directions look above the opaque roofs');
    assert.ok(Number.isFinite(boat.travelAngle) && Number.isFinite(boat.lookAngle));
    const reversing = boat.destination === '中環七號碼頭';
    close(Math.cos(boat.travelAngle - boat.angle), reversing ? -1 : 1);
  }
  const radius = Math.hypot(World.ferryDimensions.lengthMetres, World.ferryDimensions.beamMetres) * D.scale / 2;
  for (const view of ['tst', 'central']) {
    T.chooseView(state, view); const shot = T.camera(state);
    assert.ok(D.land.some(polygon => inPolygon([shot.eye[0], shot.eye[2]], polygon.points)), view + ' should be on land');
    for (const index of [0, 1]) {
      const boat = T.ferryPose(390, index);
      assert.ok(Math.hypot(shot.eye[0] - boat.x, shot.eye[2] - boat.z) > radius);
    }
  }
});

test('guided landmarks and all public views produce finite nondegenerate cameras throughout the day', () => {
  const state = T.createState(true);
  for (const f of T.features) {
    T.look(state, 0.7, 0.3); T.zoom(state, 1);
    assert.equal(T.guide(state, f.id), true);
    assert.equal(state.selected, f.id); assert.equal(state.view, 'feature');
    assert.equal(state.magnification, 1); assert.equal(state.yaw, 0); assert.equal(state.pitch, 0);
    const point = T.target(f.id), anchor = D.landmarks.find(item => item.id === f.id);
    close(point[0], anchor.x); close(point[2], anchor.z);
    assert.equal(T.framing(state, 16 / 9).ready, true, f.id + ' guided wide view should be usable');
  }
  for (const view of T.views) for (const minute of [0, 390, 391.5, 400, 1020, 1322, 1440]) {
    assert.equal(T.chooseView(state, view), true); T.seek(state, minute);
    for (const [yaw, pitch] of [[0, 0], [Math.PI, 1.1], [-Math.PI, -1.1]]) {
      T.reset(state); T.look(state, yaw, pitch);
      const shot = T.camera(state), basis = M.cameraBasis(shot.eye, shot.aim, shot.up);
      assert.ok([...shot.eye, ...shot.aim, ...shot.up, shot.fov, shot.near].every(Number.isFinite));
      assert.ok(shot.fov > 0 && shot.fov < Math.PI);
      assert.ok(shot.near > 0 && shot.near < 100);
      for (const axis of [basis.forward, basis.right, basis.up]) close(Math.hypot(...axis), 1);
      close(M.dot(basis.right, basis.up), 0);
    }
  }
  const before = {...state};
  assert.equal(T.chooseView(state, 'unknown'), false);
  assert.equal(T.guide(state, '__proto__'), false);
  assert.deepEqual(state, before);
});

test('wide cultural buildings automatically fit both a phone portrait and a wide guided view', () => {
  const state = T.createState(true);
  for (const id of ['culturalCentre', 'spaceMuseum']) for (const aspect of [0.45, 1.5, 16 / 9, 2.4]) {
    T.guide(state, id);
    const shot = T.camera(state, aspect), point = T.target(id), f = T.feature(id);
    assert.equal(T.framing(state, aspect).ready, true, id + ' at aspect ' + aspect);
    for (const side of [-1, 1]) {
      const edge = projection(state, aspect, [point[0] + side * f.width * D.scale / 2, point[1], point[2]]);
      assert.ok(Math.abs(edge[0]) < 0.95 && edge[2] > shot.near, id + ' horizontal edge must fit');
    }
  }
  for (const view of T.views) {
    T.chooseView(state, view);
    assert.deepEqual(T.camera(state, 0.45), T.camera(state, 2.4), 'only guided camera position adapts to screen aspect');
  }
});

test('photo stamps require visible framing, reject aerial and cropped portrait scenes, and never duplicate', () => {
  const state = T.createState(true);
  assert.deepEqual(state.stamps, []);
  T.guide(state, 'ifc2');
  assert.deepEqual(state.stamps, [], 'guiding is not a photograph');
  T.look(state, Math.PI, 0);
  assert.equal(T.capture(state, 16 / 9).ready, false);
  assert.deepEqual(state.stamps, []);
  T.reset(state); T.look(state, 0, 1.1);
  assert.equal(T.capture(state, 16 / 9).ready, false);
  T.chooseView(state, 'aerial');
  assert.equal(T.capture(state, 16 / 9).ready, false);
  assert.deepEqual(state.stamps, []);
  T.guide(state, 'culturalCentre');
  state.glass = state.magnification = 4;
  assert.equal(T.capture(state, 0.4).ready, false, 'manual 4x crop must not receive a full-landmark stamp');
  assert.deepEqual(state.stamps, []);
  for (const f of T.features) {
    T.guide(state, f.id);
    assert.equal(T.capture(state, 16 / 9).ready, true);
    T.capture(state, 16 / 9);
  }
  assert.deepEqual(state.stamps, T.features.map(f => f.id));
});

test('photo coordinates match an independent camera projection across aspect ratios and zoom', () => {
  for (const aspect of [0.55, 1, 16 / 9, 2.4]) for (const power of [1, 2, 4]) {
    const state = T.createState(true); T.guide(state, 'clock');
    state.glass = state.magnification = power;
    T.look(state, 0.11, -0.08);
    const expected = projection(state, aspect, T.target('clock')), framed = T.framing(state, aspect);
    // Renderer matrices are Float32; subpixel rounding grows at the 4x stop.
    close(framed.x, expected[0], 1e-5); close(framed.y, expected[1], 1e-5);
    close(framed.depth, expected[2], 1e-5);
  }
});

test('occlusion stops at the photographed target and handles rays parallel to a building face', () => {
  const eye = [0, 2, 0], point = [0, 2, 10];
  assert.equal(T.segmentBox(eye, point, {min: [-1, 0, 4], max: [1, 4, 6]}), true);
  assert.equal(T.segmentBox(eye, point, {min: [-1, 0, 12], max: [1, 4, 15]}), false,
    'a building behind the subject must not block the photograph');
  assert.equal(T.segmentBox(eye, point, {min: [-1, 0, -6], max: [1, 4, -4]}), false);
  assert.equal(T.segmentBox(eye, point, {min: [1, 0, 4], max: [2, 4, 6]}), false);
  assert.equal(T.segmentBox(eye, point, {min: [-1, 3, 4], max: [1, 5, 6]}), false);
});

test('actual landmark occlusion rejects a covered target while all six guided water views stay photographable', () => {
  const ifc = T.anchor('ifc2'), wheel = T.target('wheel'), dims = World.landmarkDimensions.ifc2;
  const eye = [ifc.x + (ifc.x - wheel[0]) * 0.5, wheel[1], ifc.z + (ifc.z - wheel[2]) * 0.5];
  const ifcBox = {min: [ifc.x - dims.widthMetres * D.scale / 2, World.landTop, ifc.z - dims.depthMetres * D.scale / 2],
    max: [ifc.x + dims.widthMetres * D.scale / 2, World.landTop + dims.heightMetres * D.scale, ifc.z + dims.depthMetres * D.scale / 2]};
  assert.equal(T.segmentBox(eye, wheel, ifcBox), true);
  assert.equal(T.obscured({eye, aim: wheel}, 'wheel'), true);
  const candidate = T.createState(true);
  candidate.view = 'crossing'; candidate.selected = 'spaceMuseum'; candidate.minute = 395;
  T.look(candidate, -0.32, -0.24);
  const result = T.capture(candidate, 1.7);
  assert.equal(result.blocked, true, 'museum is framed but covered from this ferry position');
  assert.equal(result.ready, false); assert.deepEqual(candidate.stamps, []);
  for (const f of T.features) {
    T.guide(candidate, f.id);
    assert.equal(T.obscured(T.camera(candidate, 16 / 9), f.id), false, f.id);
    assert.equal(T.capture(candidate, 16 / 9).ready, true, f.id);
  }
  assert.equal(candidate.stamps.length, 6);
});

test('denied or malformed storage preserves a session and only known unique stamp ids are restored', () => {
  const denied = {getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }};
  for (const store of [undefined, null, denied, {get getItem() { throw new Error('denied'); }}]) {
    assert.deepEqual(T.read(store), []);
  }
  for (const data of ['{', 'null', '5', '[]', '{"version":2,"stamps":["ifc2"]}', '{"version":1,"stamps":"ifc2"}']) {
    assert.deepEqual(T.read({getItem() { return data; }}), []);
  }
  const filtered = T.read({getItem() { return JSON.stringify({version: 1,
    stamps: ['clock', 'clock', '__proto__', 'missing', 4, null, 'ifc2']}); }});
  assert.deepEqual(filtered, ['clock', 'ifc2']);
  const state = T.createState(true); state.stamps = filtered.slice();
  assert.equal(T.save(denied, state), false); assert.equal(T.save(undefined, state), false);
  assert.deepEqual(state.stamps, filtered);
  const memory = new Map(), store = {getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value)};
  assert.equal(T.save(store, state), true);
  assert.deepEqual(JSON.parse(memory.get(T.key)), {version: 1, stamps: ['clock', 'ifc2']});
  assert.deepEqual(T.read(store), state.stamps);
  assert.notEqual(T.read(store), state.stamps);
});

function recordedCanvas(width, height) {
  const ink = {arcs: [], strokes: [], texts: []};
  let path = [], dash = [];
  const ctx = {
    beginPath() { path = []; }, closePath() {}, fill() {}, fillRect() {},
    moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); },
    arc(x, y, radius) { ink.arcs.push({x, y, radius, color: this.fillStyle}); },
    stroke() { ink.strokes.push({points: path.map(p => p.slice()), dash: dash.slice(), color: this.strokeStyle}); },
    fillText(text, x, y) { ink.texts.push({text, x, y}); }, setLineDash(value) { dash = value.slice(); }
  };
  return {width, height, ink, getContext(type) { assert.equal(type, '2d'); return ctx; }};
}

test('the north-up map preserves metre scale on wide and tall canvases and shares the sun orientation', () => {
  const state = T.createState(true);
  for (const [width, height] of [[800, 180], [180, 400], [320, 220]]) {
    const canvas = recordedCanvas(width, height); T.drawMap(canvas, state);
    const markers = canvas.ink.arcs.slice(0, T.features.length);
    const get = id => markers[T.features.findIndex(f => f.id === id)];
    assert.ok(get('clock').y < get('ifc2').y, 'Kowloon must be north/up of Hong Kong Island');
    assert.ok(get('spaceMuseum').x > get('clock').x, 'east must appear on the right');
    const a = D.landmarks.find(f => f.id === 'ifc2'), b = D.landmarks.find(f => f.id === 'clock');
    const kx = (get('clock').x - get('ifc2').x) / (b.x - a.x);
    const kz = (get('clock').y - get('ifc2').y) / (b.z - a.z);
    close(kx, kz);
    for (const marker of markers) assert.ok(marker.x >= 16 && marker.x <= width - 16 && marker.y >= 16 && marker.y <= height - 16);
    const route = canvas.ink.strokes.find(stroke => stroke.dash.length === 2);
    assert.equal(route.points.length, D.ferry.route.length);
    close(Math.hypot(route.points.at(-1)[0] - route.points[0][0], route.points.at(-1)[1] - route.points[0][1]),
      Math.hypot(D.ferry.route.at(-1)[0] - D.ferry.route[0][0], D.ferry.route.at(-1)[1] - D.ferry.route[0][1]) * kx);
    const bar = canvas.ink.strokes.find(stroke => stroke.points.length === 2 &&
      stroke.points[0][0] === 15 && stroke.points[0][1] === height - 13);
    close(bar.points[1][0] - bar.points[0][0], 500 / D.metresPerUnit * kx);
    assert.ok(canvas.ink.texts.some(text => text.text === 'N ↑'));
  }
  T.chooseView(state, 'aerial');
  const shot = T.camera(state), basis = M.cameraBasis(shot.eye, shot.aim, shot.up);
  pointClose(basis.right, [1, 0, 0]); pointClose(basis.up, [0, 0, -1]);
  const rise = C.sunAt(C.sunriseMinute).direction, set = C.sunAt(C.sunsetMinute).direction;
  assert.ok(M.dot(rise, basis.right) > 0 && M.dot(set, basis.right) < 0);
  assert.ok(M.dot(rise, basis.up) < 0 && M.dot(set, basis.up) < 0, 'both winter horizons lie to the south');
  assert.doesNotThrow(() => T.drawMap({getContext() { return null; }}, state));
});

test('the map camera marker uses the same adaptive phone guide position as the visible scene', () => {
  const state = T.createState(true); T.guide(state, 'culturalCentre');
  assert.notDeepEqual(T.camera(state, 0.45).eye, T.camera(state, 1.5).eye);
  for (const aspect of [0.45, 1.5, 2.4]) {
    const canvas = recordedCanvas(520, 370); T.drawMap(canvas, state, aspect);
    const marker = canvas.ink.arcs.at(-1), eye = T.camera(state, aspect).eye, bounds = D.bounds;
    const k = Math.min((canvas.width - 32) / (bounds.maxX - bounds.minX), (canvas.height - 32) / (bounds.maxZ - bounds.minZ));
    close(marker.x, canvas.width / 2 + (eye[0] - (bounds.minX + bounds.maxX) / 2) * k);
    close(marker.y, canvas.height / 2 + (eye[2] - (bounds.minZ + bounds.maxZ) / 2) * k);
  }
});

test('the tour loads as an offline classic script with the existing plain-script dependencies', () => {
  const context = vm.createContext({HarbourMath: M, HarbourRealData: D, HarbourRealConditions: C, HarbourRealWorld: World});
  vm.runInContext(readFileSync(require.resolve('../js/real-tour.js'), 'utf8'), context);
  const tour = context.HarbourRealTour, state = tour.createState(true);
  assert.equal(tour.guide(state, 'clock'), true);
  assert.equal(tour.capture(state, 16 / 9).ready, true);
  assert.equal(state.stamps[0], 'clock');
});
