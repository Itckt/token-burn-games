'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makePage } = require('./support/page.js');
const STORAGE_KEY = 'nightline.kowloon.v1';

function storage(value) {
  const data = new Map(value === undefined ? [] : [[STORAGE_KEY, value]]);
  return { getItem: key => data.get(key) ?? null, setItem: (key, item) => data.set(key, String(item)) };
}
function stored(store) { return JSON.parse(store.getItem(STORAGE_KEY)); }
function tap(p, key) { p.key(key); p.key(key, 'keyup'); }
function click(p, id) { p.id(id).fire('click', { detail: 1 }); }
function latest(p) { return p.samples.at(-1); }
function until(p, predicate, seconds = 120) {
  for (let i = 0; i < seconds * 10 && !predicate(); i++) p.run(1, 100);
  assert.ok(predicate(), 'reached the expected page state');
}
function collectOrigin(p) {
  tap(p, 'KeyV'); p.run(24, 100); tap(p, 'KeyF');
  assert.equal(p.id('album-count').textContent, '1 / 5');
}
function driveShift(p) {
  click(p, 'journey-start');
  assert.equal(p.id('journey-start').hidden, true);
  for (let i = 0; i < 8; i++) tap(p, 'KeyW');
  const coasted = new Set();
  for (let i = 0; i < 3600 && !p.id('journey-result').open; i++) {
    p.run(1, 100);
    const ride = latest(p).ride;
    const origin = ride.nextMark - p.api.route.legLength(ride.last);
    if (ride.berth === null && ride.position - origin >= 100 && !coasted.has(ride.sheet.count)) {
      tap(p, 'KeyC'); coasted.add(ride.sheet.count);
    }
  }
  assert.equal(p.id('journey-result').open, true, 'a real five-leg shift reaches the result dialog');
}

test('the coach never blocks driving, and skipping or replaying it persists across page sessions', () => {
  const store = storage(), p = makePage({ localStorage: store }); p.run();
  assert.equal(p.id('coach').hidden, false);
  assert.ok(!p.id('guide').open && !p.id('album').open && !p.id('journey-result').open);
  tap(p, 'KeyW'); p.run(10, 100);
  assert.equal(p.id('target-value').textContent, '10'); assert.ok(latest(p).ride.position > 0);
  click(p, 'coach-skip');
  assert.equal(p.id('coach').hidden, true); assert.equal(p.doc.activeElement, p.scene);
  assert.equal(stored(store).coachDone, true);
  const again = makePage({ localStorage: store }); again.run();
  assert.equal(again.id('coach').hidden, true);
  click(again, 'coach-replay');
  assert.equal(again.id('coach').hidden, false); assert.equal(again.id('coach-number').textContent, '01');
  assert.equal(stored(store).coachDone, false);
  tap(again, 'KeyW'); again.run(10, 100);
  assert.ok(latest(again).ride.position > 0, 'replayed guidance also allows normal driving');
});

test('the guided first trip really boards, departs, coasts and completes at the next station', () => {
  const store = storage(), p = makePage({ localStorage: store }); p.run();
  click(p, 'coach-action');
  assert.equal(p.id('door-state').textContent, 'Opening');
  until(p, () => p.id('coach-number').textContent === '02');
  click(p, 'coach-action');
  assert.equal(p.id('target-value').textContent, '60');
  assert.equal(latest(p).ride.position, 0, 'the selected target waits for locked doors');
  until(p, () => latest(p).ride.berth === null);
  assert.equal(p.id('coach-number').textContent, '03');
  assert.equal(p.id('coach-action').disabled, true, 'the coasting step waits for enough speed');
  until(p, () => latest(p).ride.position >= 100);
  assert.equal(p.id('coach-action').disabled, false);
  click(p, 'coach-action'); p.run(2, 100);
  assert.equal(latest(p).ride.coasting, true); assert.equal(p.id('coach-number').textContent, '04');
  until(p, () => p.id('coach-number').textContent === '✓');
  assert.equal(latest(p).ride.sheet.count, 1); assert.equal(latest(p).ride.berth, 1);
  assert.ok(latest(p).ride.car.call.station === 1);
  click(p, 'coach-action');
  assert.equal(p.id('coach').hidden, true); assert.equal(stored(store).coachDone, true);
});

test('the coach guides guard working through passenger exchange, locked doors, the bell and actual departure', () => {
  const p = makePage(); p.run(); tap(p, 'KeyJ');
  click(p, 'coach-action');
  assert.equal(p.id('door-state').textContent, 'Opening');
  until(p, () => p.id('coach-number').textContent === '02');
  assert.equal(p.id('coach-action').disabled, true);
  assert.match(p.id('coach-action').textContent, /等街坊上落/);
  assert.equal(latest(p).ride.position, 0); assert.equal(p.id('target-value').textContent, '0');
  until(p, () => p.id('coach-action').textContent === 'D 關門');
  const waiting = latest(p).ride;
  assert.equal(waiting.car.call.boarded, waiting.car.call.queue.length);
  assert.equal(waiting.car.destinations[waiting.berth], 0); assert.equal(waiting.car.call.crossing, null);
  assert.equal(p.id('coach-action').disabled, false);
  click(p, 'coach-action');
  assert.equal(p.id('door-state').textContent, 'Closing'); assert.equal(p.id('coach-action').disabled, true);
  until(p, () => p.id('coach-action').textContent === 'B 響鐘放行');
  assert.equal(latest(p).ride.door, 0); assert.equal(latest(p).ride.position, 0);
  assert.equal(p.id('coach-action').disabled, false);
  click(p, 'coach-action');
  assert.equal(p.id('coach-action').textContent, '設定 60 km/h');
  click(p, 'coach-action');
  assert.equal(p.id('target-value').textContent, '60');
  until(p, () => latest(p).ride.berth === null);
  assert.ok(latest(p).ride.position > 0); assert.equal(latest(p).ride.guard.bells, 1);
  assert.equal(latest(p).ride.door, 0); assert.equal(p.id('coach-number').textContent, '03');
});

test('F captures the settled visible platform, clears its held state and saves only one copy of the stamp', () => {
  const store = storage(), p = makePage({ localStorage: store }); p.run();
  tap(p, 'KeyF'); assert.equal(p.id('album-count').textContent, '0 / 5');
  tap(p, 'KeyV'); tap(p, 'KeyF');
  assert.equal(p.id('album-count').textContent, '0 / 5', 'a view destination is not yet a visible platform');
  p.run(24, 100);
  assert.equal(p.id('stamp-capture').hidden, false);
  p.key('KeyF'); assert.equal(p.id('album-count').textContent, '1 / 5');
  p.key('KeyF', 'keyup');
  assert.equal(p.id('stamp-capture').classList.contains('pressed'), false);
  assert.deepEqual(stored(store).journey.stamps, ['kowloon']);
  tap(p, 'KeyF'); assert.equal(p.id('album-count').textContent, '1 / 5');
  click(p, 'album-open');
  assert.equal(p.id('album').open, true); assert.equal(p.doc.activeElement, p.id('album-close'));
  const cards = p.id('stamp-grid').children;
  assert.equal(cards.length, 5); assert.equal(cards.filter(card => card.classList.contains('collected')).length, 1);
  tap(p, 'Escape'); assert.equal(p.id('album').open, false); assert.equal(p.doc.activeElement, p.scene);
  const restored = makePage({ localStorage: store }); restored.run();
  assert.equal(restored.id('album-count').textContent, '1 / 5');
  assert.equal(latest(restored).ride.position, 0, 'the stamp is persistent, not a hidden train save');
});

test('a paused court view can collect its stamp but the wrong direction cannot', () => {
  const store = storage(), p = makePage({ localStorage: store }); p.run();
  for (let i = 0; i < 8; i++) tap(p, 'KeyW');
  until(p, () => latest(p).ride.position >= 150);
  tap(p, 'KeyP'); tap(p, 'KeyV'); p.run(24, 100);
  const position = latest(p).ride.position;
  tap(p, 'KeyF'); assert.equal(p.id('album-count').textContent, '0 / 5');
  tap(p, 'KeyR'); p.run(24, 100); tap(p, 'KeyF');
  assert.equal(p.id('album-count').textContent, '1 / 5');
  assert.deepEqual(stored(store).journey.stamps, ['court']);
  assert.equal(latest(p).ride.position, position); assert.equal(latest(p).ride.paused, true);
});

test('missing, blocked and corrupted storage never prevent driving or collecting keepsakes', () => {
  const corrupt = storage('{unfinished');
  const quota = { getItem: () => null, setItem() { throw new Error('Quota exceeded'); } };
  for (const options of [{}, { storageError: true }, { localStorage: quota }, { localStorage: corrupt }]) {
    const p = makePage(options); p.run();
    assert.equal(p.id('album-count').textContent, '0 / 5');
    collectOrigin(p); click(p, 'coach-skip'); tap(p, 'KeyW'); p.run(5, 100);
    assert.ok(latest(p).ride.position > 0); assert.equal(p.id('album-count').textContent, '1 / 5');
    if (options.localStorage !== corrupt) assert.match(p.id('save-status').textContent, /暫存/);
  }
  assert.deepEqual(stored(corrupt).journey.stamps, ['kowloon'], 'a successful write repairs unusable JSON');
  const restored = makePage({ localStorage: corrupt }); restored.run();
  assert.equal(restored.id('album-count').textContent, '1 / 5'); assert.equal(restored.id('coach').hidden, true);
});

test('opening the album freezes time and releases dragging, keyboard look and repeating throttle input', () => {
  const p = makePage(); p.run();
  for (let i = 0; i < 3; i++) tap(p, 'KeyW'); p.run(20, 100);
  p.key('ArrowRight'); p.run(2, 100);
  const faster = p.button('faster');
  faster.fire('pointerdown', { button: 0, pointerId: 11 });
  p.scene.fire('pointerdown', { button: 0, pointerId: 12, clientX: 20, clientY: 20 });
  click(p, 'album-open');
  assert.equal(p.frames.size, 0); assert.equal(faster.hasPointerCapture(11), false);
  assert.equal(faster.classList.contains('pressed'), false); assert.equal(p.scene.hasPointerCapture(12), false);
  const before = latest(p), target = p.id('target-value').textContent;
  p.run(5, 60000); tap(p, 'KeyW');
  assert.equal(latest(p), before); assert.equal(p.id('target-value').textContent, target);
  tap(p, 'Escape'); p.run();
  assert.equal(p.doc.activeElement, p.scene); assert.equal(latest(p).ride.time, before.ride.time);
  const goal = latest(p).camera.goalYaw;
  p.run(12, 100);
  assert.equal(latest(p).camera.goalYaw, goal, 'the released look key cannot keep turning after dismissal');
  assert.ok(latest(p).ride.time - before.ride.time < 1.21, 'the hidden interval never advances the ride clock');
  assert.equal(p.id('target-value').textContent, target, 'the released throttle cannot restart its timer');
});

test('the real five-stop result stops auto-departure and close or replay preserves best scores and stamps', () => {
  for (const finish of ['result-close', 'journey-replay']) {
    const store = storage(), p = makePage({ localStorage: store }); p.run();
    click(p, 'coach-skip'); collectOrigin(p); tap(p, 'KeyR'); p.run(24, 100);
    driveShift(p);
    const completed = latest(p).ride;
    assert.equal(completed.sheet.count, 5); assert.equal(completed.berth, 0);
    assert.equal(completed.target, 0); assert.equal(completed.speed, 0);
    const score = Number(p.id('result-score').textContent), rows = p.id('result-breakdown').children;
    assert.ok(score > 0 && score <= 500); assert.equal(rows.length, 5);
    assert.equal(rows.reduce((total, row) => total + parseInt(row.children[1].textContent, 10), 0), score);
    assert.equal(stored(store).journey.best, score); assert.deepEqual(stored(store).journey.stamps, ['kowloon']);
    assert.equal(p.doc.activeElement, p.id('result-title'));
    const frame = latest(p); p.run(5, 60000); tap(p, 'KeyW');
    assert.equal(latest(p), frame); assert.equal(p.id('target-value').textContent, '0');
    click(p, finish); p.run(200, 100);
    assert.equal(p.id('journey-result').open, false); assert.equal(latest(p).ride.sheet.count, 5);
    assert.equal(latest(p).ride.berth, 0); assert.equal(latest(p).ride.target, 0);
    assert.match(p.id('journey-best').textContent, new RegExp(String(score)));
    assert.equal(p.id('album-count').textContent, '1 / 5');
    if (finish === 'journey-replay') {
      assert.equal(p.id('journey-live').hidden, false); assert.equal(p.id('journey-score').textContent, '0');
      assert.equal(p.id('journey-stops').children.filter(stop => stop.classList.contains('done')).length, 0);
    } else assert.equal(p.id('journey-start').hidden, false);
    const restored = makePage({ localStorage: store }); restored.run();
    assert.match(restored.id('journey-best').textContent, new RegExp(String(score)));
    assert.equal(restored.id('album-count').textContent, '1 / 5'); assert.equal(restored.id('journey-start').hidden, false);
  }
});

test('pointer taps change speed once, holds repeat, and releasing preserves only a still-held keyboard alias', () => {
  const p = makePage(); p.run(); const faster = p.button('faster');
  faster.fire('pointerdown', { button: 0, pointerId: 1 });
  assert.equal(p.id('target-value').textContent, '10');
  faster.fire('pointerup', { pointerId: 1 }); faster.fire('click', { detail: 1 });
  assert.equal(p.id('target-value').textContent, '10', 'the compatibility click does not double a pointer tap');
  p.run(5, 100); assert.equal(p.id('target-value').textContent, '10');
  faster.fire('pointerdown', { button: 0, pointerId: 2 }); p.run(1, 360); p.run(1, 140);
  assert.equal(p.id('target-value').textContent, '40');
  faster.fire('pointerup', { pointerId: 2 }); faster.fire('click', { detail: 1 });
  p.run(5, 140); assert.equal(p.id('target-value').textContent, '40');
  assert.equal(faster.classList.contains('pressed'), false); assert.equal(faster.hasPointerCapture(2), false);
  p.key('KeyW'); faster.fire('pointerdown', { button: 0, pointerId: 3 });
  faster.fire('pointerup', { pointerId: 3 }); faster.fire('click', { detail: 1 });
  assert.equal(faster.classList.contains('pressed'), true, 'the real keyboard alias is still held');
  p.key('KeyW', 'keyup'); assert.equal(faster.classList.contains('pressed'), false);
});

test('pointer cancellation, lost capture, window blur and hidden tabs all stop throttle repetition', () => {
  for (const release of ['pointercancel', 'lostpointercapture', 'blur', 'hidden']) {
    const p = makePage(); p.run(); const faster = p.button('faster');
    faster.fire('pointerdown', { button: 0, pointerId: 9 }); p.run(1, 360);
    assert.equal(p.id('target-value').textContent, '20');
    if (release === 'blur') p.win.fire('blur');
    else if (release === 'hidden') { p.doc.hidden = true; p.doc.fire('visibilitychange'); }
    else faster.fire(release, { pointerId: 9 });
    p.run(10, 140);
    assert.equal(p.id('target-value').textContent, '20', release + ' must not leave a live speed timer');
    assert.equal(faster.classList.contains('pressed'), false); assert.equal(faster.hasPointerCapture(9), false);
  }
});
