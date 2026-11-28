'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {loadPage} = require('./support/page.js');
const C = require('../js/real-conditions.js');
const D = require('../js/real-data.js');
const T = require('../js/real-tour.js');
const M = require('../js/math.js');
const J = require('../js/journey.js');
const {layout} = require('../js/postcard.js');

const close = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) <= tolerance, a + ' vs ' + b);
const pointClose = (a, b, tolerance) => a.forEach((value, i) => close(value, b[i], tolerance));
function disk() {
  const items = new Map([['nightferry.tutorial.v1', 'done']]);
  return {getItem: key => items.get(key) || null, setItem: (key, value) => items.set(key, value)};
}
function boot(options = {}) {
  const p = loadPage({reduced: true, address: '#seed=852', storage: disk(), ...options});
  p.ready(); p.tick(0); return p;
}
function environment(p, mirror = 2) {
  const draw = p.gl.draws.findLast(item => item.uniforms.uTime && item.uniforms.uMirror?.[0] === mirror);
  assert.ok(draw, 'environment pass ' + mirror + ' must be drawn');
  return draw;
}
function enter(p) {
  p.id('real-mode').emit('click'); p.tick(0); p.ready();
  assert.equal(p.document.body.classList.contains('real-mode'), true);
}
function choose(p, id, value) { const control = p.id(id); control.value = value; control.emit('change'); p.tick(0); }
function seek(p, minute) { const control = p.id('real-time'); control.value = minute; control.emit('input'); p.tick(0); }
function guide(p, subject) { choose(p, 'real-subject', subject); p.id('real-guide').emit('click'); p.tick(0); }
function resources(p) {
  return {programs: p.gl.programs.length, buffers: p.gl.buffers.length, textures: p.gl.textures.length,
    targets: p.gl.framebuffers.length, uploads: [...p.gl.buffers, ...p.gl.textures].map(item => item.uploads)};
}
function sceneSnapshot(p, mirror = 2) {
  const u = environment(p, mirror).uniforms;
  return Object.fromEntries(['uTime', 'uEye', 'uForward', 'uRight', 'uUp', 'uLens', 'uTide', 'uWeather', 'uTwilight']
    .map(name => [name, u[name].slice()]));
}

test('entering reality lazily uploads only its shared world and ferry meshes and reuses the seven programs', () => {
  const p = boot(), before = resources(p), legacyBuffers = new Set(p.gl.buffers);
  assert.equal(before.programs, 7);
  enter(p);
  const real = resources(p), added = p.gl.buffers.filter(buffer => !legacyBuffers.has(buffer));
  assert.equal(real.buffers - before.buffers, 6, 'two world chunks and one reusable ferry chunk');
  assert.equal(real.programs, before.programs); assert.equal(real.textures, before.textures);
  assert.equal(real.targets, before.targets);
  assert.ok(added.every(buffer => buffer.uploads === 1));
  for (const mirror of [-2, 2]) {
    const pass = environment(p, mirror), geometry = p.gl.draws.filter(draw => draw.indexed && draw.target === pass.target);
    assert.equal(geometry.length, 4);
    assert.ok(geometry.every(draw => added.includes(draw.indexBuffer)));
    assert.equal(new Set(geometry.map(draw => draw.indexBuffer)).size, 3, 'both ferries share one mesh');
    assert.ok(geometry.every(draw => draw.winding === (mirror < 0 ? p.gl.CW : p.gl.CCW)));
    assert.ok(geometry.every(draw => draw.uniforms.uOptics[0] === 0));
  }
  assert.ok(p.gl.draws.every(draw => !draw.uniforms.uWeights && !draw.uniforms.uContact), 'no fictional lantern or beacon pass');
  assert.equal(p.gl.draws.filter(draw => !draw.indexed).length, 6, 'same reflection, scene and composite passes');
  for (const id of ['real-heading', 'real-clock-card', 'real-attribution', 'real-panel', 'real-console']) assert.equal(p.id(id).hidden, false);
  assert.equal(p.id('journey-panel').hidden, true);
  assert.match(p.canvas.getAttribute('aria-label'), /政府地理資料/);
  for (let i = 0; i < 3; i++) {
    p.id('real-mode').emit('click'); p.tick(0);
    assert.ok(environment(p, 1));
    p.id('real-mode').emit('click'); p.tick(0);
    assert.ok(environment(p, 2));
  }
  assert.deepEqual(resources(p), real);
  assert.deepEqual(p.errors, []);
});

test('dated weather, tide, ferry poses and clock hands reach both passes without rebuilding GPU resources', () => {
  const p = boot({width: 900, height: 600}); enter(p);
  const original = resources(p);
  for (const [minute, weather] of [[0, 'clear'], [268, 'seasonal'], [695, 'clear'], [888, 'drizzle'], [1058, 'seasonal'], [1082, 'clear'], [1322, 'drizzle'], [1440, 'seasonal']]) {
    seek(p, minute); choose(p, 'real-weather', weather);
    const expected = C.sample(minute, weather);
    const hour = minute % 720 / 720 * Math.PI * 2, hand = minute % 60 / 60 * Math.PI * 2;
    for (const mirror of [-2, 2]) {
      const pass = environment(p, mirror), scenery = p.gl.draws.filter(draw => draw.target === pass.target);
      assert.equal(pass.uniforms.uTime[0], minute * 60);
      for (const draw of scenery) {
        close(draw.uniforms.uTide[0], expected.tideWorld);
        assert.deepEqual(draw.uniforms.uWeather, expected.weather);
        assert.deepEqual(draw.uniforms.uTwilight, expected.twilight);
        assert.equal(draw.uniforms.uMirror[0], mirror);
      }
      for (const draw of scenery.filter(item => item.indexed)) {
        assert.equal(draw.uniforms.uSolarTime[0], minute * 60);
        assert.equal(draw.uniforms.uTime, undefined, 'building time must not masquerade as an environment draw');
        pointClose(draw.uniforms.uHands, [Math.sin(hour), Math.cos(hour), Math.sin(hand), Math.cos(hand)]);
        assert.deepEqual(draw.uniforms.uBallLift, [0]);
        assert.deepEqual(draw.uniforms.uHoist, [0, 0]);
        assert.deepEqual(draw.uniforms.uCabin, [0, 0]);
      }
      for (const [index, uniform] of [[0, 'uFerryWake'], [1, 'uLaunchWake']]) {
        const boat = T.ferryPose(minute, index);
        if (boat.running) pointClose(pass.uniforms[uniform], [boat.x, boat.z, Math.cos(boat.travelAngle), Math.sin(boat.travelAngle)]);
        else assert.ok(pass.uniforms[uniform][0] > 1000 && pass.uniforms[uniform][1] > 1000, 'a moored ferry has no moving wake');
        assert.ok(scenery.some(draw => draw.uniforms.uModel && draw.uniforms.uModel.every((value, i) =>
          Math.abs(value - [boat.x, boat.y, boat.z, boat.angle][i]) < 1e-8)));
      }
      assert.ok(pass.uniforms.uJunkWake[0] > 1000 && pass.uniforms.uJunkWake[1] > 1000);
    }
    const finish = p.gl.draws.at(-1).uniforms;
    close(finish.uRain[0], expected.weather[1]);
    assert.ok(finish.uRain[1] >= 0 && finish.uRain[1] < 20000, 'cosmetic rainfall uses its own bounded animation clock');
    assert.equal(p.id('real-clock').textContent, C.clockLabel(minute));
    assert.match(p.id('real-tide').textContent, new RegExp(expected.tideMetres.toFixed(2).replace('.', '\\.') + ' m CD'));
    assert.match(p.id('real-weather-readout').textContent, /情景|氣候/);
    assert.deepEqual(resources(p), original);
  }
});

test('actual real-camera lenses and shader projection match photo framing across aspect ratios and optical stops', () => {
  const p = boot(); enter(p);
  for (const [width, height] of [[960, 540], [390, 700]]) {
    p.canvas.clientWidth = width; p.canvas.clientHeight = height; p.win.emit('resize'); p.tick(0);
    guide(p, 'clock');
    const reference = T.createState(true); T.guide(reference, 'clock');
    for (const power of [1, 2, 4]) {
      if (power > 1) { p.id('real-glass').emit('click'); p.tick(0); }
      reference.glass = reference.magnification = power;
      const aspect = p.canvas.width / p.canvas.height, shot = T.camera(reference, aspect);
      const half = Math.tan(shot.fov / 2) / power;
      for (const mirror of [-2, 2]) pointClose(environment(p, mirror).uniforms.uLens, [half * aspect, half]);
      const uniform = environment(p).uniforms;
      pointClose(uniform.uEye, shot.eye);
      const geometry = p.gl.draws.find(draw => draw.uniforms.uSolarTime && draw.uniforms.uMirror[0] === 2);
      const target = T.target('clock'), centre = M.transform(geometry.uniforms.uProjection, [...target, 1]);
      const framed = T.framing(reference, aspect);
      close(centre[0] / centre[3], framed.x, 2e-5); close(centre[1] / centre[3], framed.y, 2e-5);
      const edge = M.add(uniform.uEye, M.scale(M.add(uniform.uForward, M.scale(uniform.uRight, uniform.uLens[0])), 50));
      const clip = M.transform(geometry.uniforms.uProjection, [...edge, 1]);
      close(clip[0] / clip[3], 1, 2e-5);
      const nearPoint = M.add(uniform.uEye, M.scale(uniform.uForward, shot.near));
      const nearClip = M.transform(geometry.uniforms.uProjection, [...nearPoint, 1]);
      close(nearClip[2] / nearClip[3], -1, 5e-5);
      assert.equal(p.id('real-shutter').classList.contains('ready'), framed.ready);
    }
  }
});

test('phone guides fit cultural buildings in the actual frame and map the same camera position after resizing', () => {
  const p = boot({width: 360, height: 800}); enter(p);
  const map = p.id('real-map'), arcs = [], originalArc = map.ink.arc.bind(map.ink);
  map.ink.arc = (...args) => { arcs.push(args); originalArc(...args); };
  const reference = T.createState(true);
  function check(subject) {
    T.guide(reference, subject);
    const aspect = p.canvas.width / p.canvas.height, shot = T.camera(reference, aspect);
    pointClose(environment(p).uniforms.uEye, shot.eye);
    assert.equal(T.framing(reference, aspect).ready, true);
    assert.equal(p.id('real-shutter').classList.contains('ready'), true);
    const bounds = D.bounds, k = Math.min((map.width - 32) / (bounds.maxX - bounds.minX), (map.height - 32) / (bounds.maxZ - bounds.minZ));
    pointClose(arcs.at(-1).slice(0, 2), [map.width / 2 + (shot.eye[0] - (bounds.minX + bounds.maxX) / 2) * k,
      map.height / 2 + (shot.eye[2] - (bounds.minZ + bounds.maxZ) / 2) * k]);
  }
  for (const subject of ['culturalCentre', 'spaceMuseum']) {
    guide(p, subject); check(subject); p.key('c'); p.tick(0);
  }
  assert.equal(p.id('real-count').textContent, '2 / 6');
  p.canvas.clientWidth = 1000; p.canvas.clientHeight = 600; p.win.emit('resize'); p.tick(0);
  check('spaceMuseum');
  assert.equal(p.id('real-count').textContent, '2 / 6');
});

test('the original flight, time, weather, lookout and passport survive real exploration and a return trip', () => {
  const storage = disk(), p = boot({storage});
  p.id('guide-target').emit('click'); p.tick(0); p.key('c'); p.tick(0);
  assert.equal(p.id('passport-count').textContent, '1 / 6');
  p.key('4'); p.id('timeline').value = 250; p.id('timeline').emit('input'); p.tick(0);
  p.key('2'); p.id('timeline').value = 375; p.id('timeline').emit('input'); p.tick(0);
  choose(p, 'weather', 'mist'); choose(p, 'lighting', 'blue'); choose(p, 'lookout', 'timehouse');
  p.key('b'); p.tick(0);
  const original = sceneSnapshot(p, 1), originalSave = storage.getItem(J.storageKey);
  const fields = ['elapsed', 'duration', 'glass-power', 'passport-count', 'play-label'];
  const labels = fields.map(id => p.id(id).textContent), route = p.routes.map(button => button.getAttribute('aria-pressed'));
  const originalTimeline = p.id('timeline').value, originalHash = p.location.hash;
  enter(p); seek(p, 730); choose(p, 'real-weather', 'drizzle'); guide(p, 'clock');
  p.key('c'); p.tick(0); assert.equal(p.id('real-count').textContent, '1 / 6');
  p.key('4'); p.tick(0); p.key('b'); p.tick(0);
  for (const key of ['g', 's', 'w', 't', 'l', 'n']) p.key(key);
  p.id('real-mode').emit('click'); p.tick(0);
  assert.deepEqual(sceneSnapshot(p, 1), original);
  assert.deepEqual(fields.map(id => p.id(id).textContent), labels);
  assert.deepEqual(p.routes.map(button => button.getAttribute('aria-pressed')), route);
  assert.equal(p.id('timeline').value, originalTimeline);
  assert.equal(p.id('weather').value, 'mist'); assert.equal(p.id('lighting').value, 'blue');
  assert.equal(p.id('lookout').value, 'timehouse');
  assert.equal(p.location.hash, originalHash); assert.equal(storage.getItem(J.storageKey), originalSave);
  assert.deepEqual(JSON.parse(storage.getItem(T.key)).stamps, ['clock']);
  assert.equal(p.id('journey-panel').hidden, false);
  enter(p);
  assert.equal(environment(p).uniforms.uTime[0], 730 * 60);
  assert.equal(p.id('real-view-aerial').getAttribute('aria-pressed'), 'true');
  assert.equal(p.id('real-count').textContent, '1 / 6');
  assert.equal(p.id('real-weather').value, 'drizzle');
});

test('real controls route keyboard, pointer, zoom, recenter and shutter actions to the visible world', () => {
  const p = boot({width: 960, height: 540}); enter(p);
  const reference = T.createState(true);
  for (const [index, view] of T.views.entries()) {
    p.key(String(index + 1)); p.tick(0); T.chooseView(reference, view);
    assert.equal(p.id('real-view-' + view).getAttribute('aria-pressed'), 'true');
    pointClose(environment(p).uniforms.uEye, T.camera(reference, p.canvas.width / p.canvas.height).eye);
  }
  p.key('c'); p.tick(0); assert.equal(p.id('real-count').textContent, '0 / 6', 'aerial is not a landmark photograph');
  guide(p, 'clock'); const centred = environment(p).uniforms.uForward.slice();
  p.key('c', {target: p.id('real-subject')});
  assert.equal(p.id('real-count').textContent, '0 / 6', 'typing in a form cannot trigger a shutter');
  p.canvas.emit('pointerdown', {button: 0, pointerId: 7, clientX: 800, clientY: 250});
  p.canvas.emit('pointermove', {pointerId: 7, clientX: 100, clientY: 250});
  p.canvas.emit('pointerup', {pointerId: 7}); p.tick(0);
  assert.notDeepEqual(environment(p).uniforms.uForward, centred);
  p.id('real-shutter').emit('click'); p.tick(0);
  assert.equal(p.id('real-count').textContent, '0 / 6');
  p.key('r'); p.tick(0); pointClose(environment(p).uniforms.uForward, centred);
  p.key('c'); p.tick(0); assert.equal(p.id('real-count').textContent, '1 / 6');
  const lens = environment(p).uniforms.uLens.slice();
  const wheel = p.canvas.emit('wheel', {deltaY: -100, timeStamp: 1000}); p.tick(0);
  assert.equal(wheel.defaultPrevented, true);
  pointClose(environment(p).uniforms.uLens, lens.map(value => value / 2));
  const native = p.canvas.emit('wheel', {deltaY: -100, timeStamp: 1500, ctrlKey: true});
  assert.equal(native.defaultPrevented, false);
  p.id('real-glass').emit('click'); p.tick(0);
  assert.equal(p.id('real-glass').textContent, '望遠 4×');
  p.key('b'); p.tick(0); pointClose(environment(p).uniforms.uLens, lens);
  p.key('ArrowRight'); p.tick(0); p.tick(100); p.win.emit('keyup', {key: 'ArrowRight'});
  assert.notDeepEqual(environment(p).uniforms.uForward, centred);
  p.key('r'); p.tick(0); pointClose(environment(p).uniforms.uForward, centred);
  p.key('m'); assert.equal(p.document.body.classList.contains('focus-mode'), true);
  p.key('m'); assert.equal(p.document.body.classList.contains('focus-mode'), false);
});

test('the integrated 30× clock pauses, discards hidden gaps, reaches 24:00 and explicitly restarts from midnight', () => {
  const p = boot(); enter(p); seek(p, 1020);
  p.key(' '); p.tick(0);
  const start = environment(p).uniforms.uTime[0];
  for (let i = 0; i < 10; i++) p.tick(100);
  close(environment(p).uniforms.uTime[0] - start, 30, 1e-6);
  p.key(' '); p.tick(0);
  const paused = environment(p).uniforms.uTime[0], draws = p.gl.totalDraws;
  p.tick(60000); assert.equal(p.gl.totalDraws, draws); assert.equal(p.frames.size, 0);
  p.key(' '); p.tick(0); close(environment(p).uniforms.uTime[0], paused);
  p.tick(100); const beforeHidden = environment(p).uniforms.uTime[0];
  p.document.hidden = true; p.document.emit('visibilitychange'); p.tick(120000);
  assert.equal(p.frames.size, 0);
  p.document.hidden = false; p.document.emit('visibilitychange'); p.tick(0);
  close(environment(p).uniforms.uTime[0], beforeHidden);
  p.tick(100); close(environment(p).uniforms.uTime[0] - beforeHidden, 3, 1e-6);
  seek(p, 1439.99); p.tick(100);
  assert.equal(environment(p).uniforms.uTime[0], 86400);
  assert.equal(p.id('real-play').getAttribute('aria-pressed'), 'false');
  assert.equal(p.id('real-clock').textContent, '24:00 HKT');
  assert.equal(p.frames.size, 0);
  p.id('real-play').emit('click'); p.tick(0);
  assert.equal(environment(p).uniforms.uTime[0], 0);
  assert.equal(p.id('real-clock').textContent, '00:00 HKT');
});

test('real PNG postcards include the dated HKT caption and source attribution without awarding stamps or advancing time', () => {
  const p = boot({width: 900, height: 540}); enter(p); seek(p, 1058); guide(p, 'clock');
  p.id('real-play').emit('click'); p.tick(0);
  const time = environment(p).uniforms.uTime[0], count = p.id('real-count').textContent;
  p.key('p');
  const preview = p.id('postcard-preview'), dialog = p.id('postcard-dialog'), save = p.id('save-postcard');
  assert.equal(dialog.open, true); assert.equal(save.hidden, false);
  assert.equal(preview.ink.image, p.canvas);
  assert.ok(preview.ink.words.some(word => word.includes('2026-11-26') && word.includes('17:38 HKT')));
  assert.ok(preview.ink.words.some(word => /HKSAR Government/.test(word) && /HKO/.test(word) && /Wikidata CC0/.test(word)));
  assert.equal(p.blobUrls.get(save.href).type, 'image/png');
  assert.match(save.download, /20261126-real-victoria-harbour-17-38/);
  const expected = layout(p.canvas.width, p.canvas.height);
  assert.equal(preview.width, expected.width);
  assert.equal(preview.height, expected.height + Math.ceil(expected.smallSize * 1.8));
  assert.equal(p.id('real-count').textContent, count);
  const draws = p.gl.totalDraws;
  for (const key of [' ', '1', 'c', 'p']) p.key(key);
  p.id('real-mode').emit('click'); p.tick(60000);
  assert.equal(p.gl.totalDraws, draws); assert.equal(p.frames.size, 0);
  assert.equal(p.document.body.classList.contains('real-mode'), true);
  p.id('close-postcard').emit('click'); p.tick(0);
  assert.equal(p.blobUrls.size, 0); assert.equal(save.href, '');
  assert.equal(environment(p).uniforms.uTime[0], time);
  p.tick(100); close(environment(p).uniforms.uTime[0] - time, 3, 1e-6);
});

test('context restoration keeps the real time, lens, atmosphere, view and session stamps while unavailable controls stay inert', () => {
  const p = boot(); enter(p); guide(p, 'clock'); p.key('c'); p.tick(0);
  seek(p, 695); choose(p, 'real-weather', 'drizzle'); p.id('real-view-crossing').emit('click'); p.tick(0);
  p.key('b'); p.tick(0);
  const before = sceneSnapshot(p), oldBuffers = new Set(p.gl.buffers);
  const event = p.canvas.emit('webglcontextlost');
  assert.equal(event.defaultPrevented, true); assert.equal(p.canvas.dataset.status, 'unavailable');
  for (const id of ['real-mode', 'real-subject', 'real-guide', 'real-shutter', 'real-time', 'real-weather', 'real-play', 'real-glass', ...T.views.map(view => 'real-view-' + view)]) {
    assert.equal(p.id(id).disabled, true, id);
  }
  p.id('real-time').value = 50; p.id('real-time').emit('input');
  p.id('real-mode').emit('click'); p.key('c'); p.key('p'); p.key(' ');
  assert.equal(p.frames.size, 0);
  p.canvas.emit('webglcontextrestored'); p.tick(0); p.ready();
  assert.deepEqual(sceneSnapshot(p), before);
  assert.equal(p.id('real-count').textContent, '1 / 6');
  assert.equal(p.id('real-time').value, 695);
  assert.equal(p.id('real-view-crossing').getAttribute('aria-pressed'), 'true');
  assert.equal(p.id('real-mode').disabled, false);
  assert.ok(p.gl.draws.filter(draw => draw.indexed).every(draw => !oldBuffers.has(draw.indexBuffer)));
  const restored = resources(p);
  p.id('real-mode').emit('click'); p.tick(0); p.id('real-mode').emit('click'); p.tick(0);
  assert.deepEqual(resources(p), restored);
  assert.deepEqual(p.errors, []);
});

test('denied storage still permits real exploration and stamps while a working store restores only this passport', () => {
  const denied = {getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }};
  const p = boot({storage: denied}); enter(p); guide(p, 'wheel'); p.key('c'); p.tick(0);
  assert.equal(p.id('real-count').textContent, '1 / 6');
  assert.match(p.id('real-save-status').textContent, /未能儲存|關頁後會重設/);
  p.id('real-mode').emit('click'); p.tick(0); enter(p);
  assert.equal(p.id('real-count').textContent, '1 / 6'); assert.deepEqual(p.errors, []);
  const storage = disk(), first = boot({storage}); enter(first); guide(first, 'clock'); first.key('c'); first.tick(0);
  const returned = boot({storage}); assert.equal(returned.id('passport-count').textContent, '0 / 6');
  enter(returned); assert.equal(returned.id('real-count').textContent, '1 / 6');
  guide(returned, 'clock'); returned.key('c'); returned.tick(0);
  assert.equal(returned.id('real-count').textContent, '1 / 6');
});

test('unavailable graphics and a failed lazy world allocation disable reality without leaking uploaded resources', () => {
  for (const options of [{noWebGL: true}, {no2D: true}]) {
    const p = loadPage(options);
    assert.equal(p.canvas.dataset.status, 'unavailable');
    for (const id of ['real-mode', 'real-time', 'real-guide', 'real-shutter', 'real-play']) assert.equal(p.id(id).disabled, true);
    p.id('real-mode').emit('click'); p.key('c');
    assert.equal(p.document.body.classList.contains('real-mode'), false);
    assert.equal(p.frames.size, 0);
  }
  const p = boot(), create = p.gl.createBuffer.bind(p.gl);
  let calls = 0;
  p.gl.createBuffer = () => ++calls === 2 ? null : create();
  p.id('real-mode').emit('click'); p.tick(0);
  assert.equal(p.canvas.dataset.status, 'unavailable');
  assert.match(p.id('error-title').textContent, /could not be drawn/);
  assert.ok(p.errors.some(error => /allocation failed/.test(error)));
  assert.ok([...p.gl.programs, ...p.gl.buffers, ...p.gl.textures].every(resource => resource.deleted));
  assert.equal(p.id('real-mode').disabled, true); assert.equal(p.frames.size, 0);
});

test('a running original challenge cannot escape into reality and absent PNG support does not pause the real clock', () => {
  const p = boot(); p.id('start-challenge').emit('click'); p.tick(0);
  assert.equal(p.id('real-mode').disabled, true);
  p.id('real-mode').emit('click'); p.tick(0);
  assert.equal(p.document.body.classList.contains('real-mode'), false);
  assert.ok(environment(p, 1));
  p.id('end-challenge').emit('click'); p.tick(0);
  assert.equal(p.id('real-mode').disabled, false); enter(p);
  const unavailable = boot({noDialog: true}); enter(unavailable);
  assert.equal(unavailable.id('postcard').hidden, true);
  unavailable.id('real-play').emit('click'); unavailable.tick(0);
  const time = environment(unavailable).uniforms.uTime[0];
  unavailable.key('p'); unavailable.tick(100);
  close(environment(unavailable).uniforms.uTime[0] - time, 3, 1e-6);
  assert.equal(unavailable.frames.size, 1);
});
