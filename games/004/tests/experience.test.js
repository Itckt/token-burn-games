'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {loadPage} = require('./support/page.js');
const J = require('../js/journey.js');

function disk(seen = true) {
  const items = new Map(seen ? [['nightferry.tutorial.v1', 'done']] : []);
  return {getItem: key => items.get(key) || null, setItem: (key, value) => items.set(key, value)};
}
function live(page) {
  const shader = page.globals.HarbourShaders.environment;
  return page.gl.draws.find(d => page.gl.programs[d.program].fragment === shader && d.uniforms.uMirror[0] === 1).uniforms;
}
function choose(page, id, value) {
  const control = page.id(id); control.value = value; control.emit('change'); page.tick(0);
}
function selectMission(page, id) {
  choose(page, 'mission-select', id);
  page.id('guide-target').emit('click'); page.tick(0);
}
function currentSubject(page) {
  const name = page.id('mission-title').textContent;
  const found = Object.entries(J.subjects).find(([, subject]) => subject.name === name);
  assert.ok(found, 'the commission names a selectable harbour subject');
  return found[0];
}

test('the tutorial responds to real camera and lookout actions, earns the first stamp and stays dismissed on reload', () => {
  const storage = disk(false), p = loadPage({reduced:true, storage}); p.ready(); p.tick();
  assert.equal(p.id('tutorial').hidden, false);
  p.id('tutorial-next').emit('click');
  assert.match(p.id('tutorial-step').textContent, /01 \/ 03/);
  p.canvas.emit('pointerdown', {button:0, pointerId:9, clientX:180, clientY:120});
  p.canvas.emit('pointermove', {pointerId:9, clientX:140, clientY:130});
  p.canvas.emit('pointerup', {pointerId:9}); p.tick();
  assert.match(p.id('tutorial-step').textContent, /02 \/ 03/);
  choose(p, 'lookout', 'junk');
  assert.match(p.id('tutorial-step').textContent, /03 \/ 03/);
  assert.ok(p.id('shutter').classList.contains('ready'));
  p.key('c'); p.tick();
  assert.equal(p.id('tutorial').hidden, true);
  assert.equal(p.document.body.classList.contains('learning'), false);
  assert.equal(p.id('passport-count').textContent, '1 / 6');
  assert.match(p.id('mission-stars').textContent, /★{1,3}/);
  assert.equal(storage.getItem('nightferry.tutorial.v1'), 'done');
  const back = loadPage({reduced:true, storage}); back.ready(); back.tick();
  assert.equal(back.id('tutorial').hidden, true);
  assert.equal(back.id('passport-count').textContent, '1 / 6');
  back.key('h');
  assert.equal(back.id('tutorial').hidden, false, 'help can always reopen after onboarding');
});

test('skipping onboarding persists without inventing progress, and a denied save still permits the button tutorial', () => {
  const storage = disk(false), p = loadPage({reduced:true, storage}); p.ready();
  p.id('tutorial-skip').emit('click');
  assert.equal(p.id('passport-count').textContent, '0 / 6');
  const back = loadPage({reduced:true, storage}); back.ready();
  assert.equal(back.id('tutorial').hidden, true);
  const denied = {getItem() { throw new Error('Denied'); }, setItem() { throw new Error('Quota'); }};
  const local = loadPage({reduced:true, storage:denied}); local.ready(); local.tick();
  for (let step = 0; step < 4; step++) { local.id('tutorial-next').emit('click'); local.tick(); }
  assert.equal(local.id('tutorial').hidden, true);
  assert.equal(local.id('passport-count').textContent, '1 / 6');
  assert.match(local.id('save-state').textContent, /今次仍可照玩/);
  assert.deepEqual(local.errors, []);
});

test('all six stamps can be collected through the page controls, export is separate and duplicate shots do not inflate progress', () => {
  const storage = disk(), p = loadPage({reduced:true, storage, address:'#seed=852'}); p.ready(); p.tick();
  selectMission(p, 'red-sail');
  p.key('p');
  assert.equal(p.id('postcard-dialog').open, true);
  assert.equal(p.id('passport-count').textContent, '0 / 6', 'PNG export must not submit a commission');
  p.id('close-postcard').emit('click'); p.tick();
  p.key('c'); p.tick(); p.key('c'); p.tick();
  assert.equal(p.id('passport-count').textContent, '1 / 6');
  assert.match(p.id('toast').textContent, /已經儲到/);
  selectMission(p, 'tram-stop');
  p.key('c'); assert.equal(p.id('passport-count').textContent, '1 / 6');
  p.key('n'); p.tick(); p.key('c'); p.tick();
  assert.equal(p.id('passport-count').textContent, '2 / 6');
  selectMission(p, 'night-bloom');
  p.key('n'); p.tick(); p.key('c');
  assert.equal(p.id('passport-count').textContent, '2 / 6', 'the wrong lantern formation cannot count');
  p.key('n'); p.tick(); p.key('c'); p.tick();
  assert.equal(p.id('passport-count').textContent, '3 / 6');
  selectMission(p, 'mist-beacon');
  p.key('c'); assert.equal(p.id('passport-count').textContent, '3 / 6');
  choose(p, 'weather', 'mist'); p.key('c'); p.tick();
  assert.equal(p.id('passport-count').textContent, '4 / 6');
  selectMission(p, 'cargo-landing');
  p.key('n'); p.tick(); p.key('c'); p.tick();
  assert.equal(p.id('passport-count').textContent, '5 / 6');
  selectMission(p, 'time-signal');
  p.key('n'); p.tick(); p.key('c'); p.tick();
  assert.equal(p.id('passport-count').textContent, '6 / 6');
  assert.match(p.id('journey-title').textContent, /完成/);
  assert.match(p.id('toast').textContent, /六枚集齊/);
  for (const mission of J.missions) assert.ok(p.id('stamp-' + mission.subject).classList.contains('collected'));
  const back = loadPage({reduced:true, storage}); back.ready();
  assert.equal(back.id('passport-count').textContent, '6 / 6');
  assert.equal(Object.keys(JSON.parse(storage.getItem(J.storageKey)).stamps).length, 6);
});

test('timed play locks speed, seeking, event jumps and seed changes while pause cannot compose or submit a shot', () => {
  const p = loadPage({reduced:true, storage:disk(), address:'#seed=852'}); p.ready(); p.tick();
  p.speeds[2].emit('click');
  p.id('start-challenge').emit('click'); p.tick(0);
  assert.equal(p.speeds[1].getAttribute('aria-pressed'), 'true');
  for (const control of [p.id('timeline'), p.id('regenerate'), p.id('next-event'), ...p.speeds]) assert.equal(control.disabled, true);
  choose(p, 'lookout', currentSubject(p));
  const before = live(p).uTime[0];
  p.key('s'); p.key('n'); p.key('g');
  p.id('timeline').value = 900; p.id('timeline').emit('input');
  p.tick(0);
  assert.equal(live(p).uTime[0], before);
  assert.equal(p.speeds[1].getAttribute('aria-pressed'), 'true');
  assert.equal(p.location.hash, '#seed=852');
  p.location.hash = '#seed=99'; p.win.emit('hashchange');
  assert.equal(p.location.hash, '#seed=852', 'editing the address cannot change an active commission skyline');
  p.key(' '); p.tick(0);
  const paused = live(p), time = p.id('challenge-progress').value;
  p.key('2'); p.key('b'); p.key('l'); p.key('r'); p.key('w'); p.key('t'); p.key('ArrowRight');
  p.canvas.emit('pointerdown', {button:0, pointerId:7, clientX:150, clientY:100});
  p.canvas.emit('pointermove', {pointerId:7, clientX:50, clientY:30});
  p.key('c'); p.tick(0);
  assert.deepEqual(live(p).uEye, paused.uEye);
  assert.deepEqual(live(p).uForward, paused.uForward);
  assert.equal(p.id('challenge-score').textContent, '0 分');
  p.tick(5000);
  assert.equal(p.id('challenge-progress').value, time);
  assert.equal(p.frames.size, 0);
  assert.equal(p.id('shutter').disabled, true);
  assert.ok(p.routes.every(route => route.disabled));
  p.id('end-challenge').emit('click'); p.tick();
  assert.equal(p.id('flight-label').textContent, 'PAUSED');
  assert.equal(p.speeds[2].getAttribute('aria-pressed'), 'true', 'the pre-run speed returns');
  assert.equal(p.id('timeline').disabled, false);
  assert.ok(p.routes.every(route => !route.disabled));
});

test('the challenge clock charges slow visible frames but excludes hidden tabs, postcard previews and lost graphics', () => {
  const p = loadPage({reduced:true, storage:disk()}); p.ready(); p.tick();
  p.id('start-challenge').emit('click'); p.tick(0); p.tick(5000);
  assert.equal(p.id('challenge-progress').value, 85, 'one five-second visible frame must use five challenge seconds');
  assert.ok(live(p).uTime[0] < 1, 'the cinematic simulation still safely clamps the same slow frame');
  p.document.hidden = true; p.document.emit('visibilitychange'); p.tick(60000);
  p.document.hidden = false; p.document.emit('visibilitychange'); p.tick();
  assert.equal(p.id('challenge-progress').value, 85);
  p.key('p'); p.tick(60000);
  assert.equal(p.id('challenge-progress').value, 85);
  p.id('close-postcard').emit('click'); p.tick();
  assert.equal(p.id('challenge-progress').value, 85);
  p.canvas.emit('webglcontextlost'); p.tick(60000);
  assert.equal(p.id('shutter').disabled, true);
  p.canvas.emit('webglcontextrestored'); p.tick(); p.ready();
  assert.equal(p.id('challenge-progress').value, 85);
  assert.equal(p.id('timeline').disabled, true, 'restoration must reapply timed-play locks');
  p.tick(1000);
  assert.equal(p.id('challenge-progress').value, 84);
  assert.deepEqual(p.errors, []);
});

test('pausing mid-turn freezes the actual composition until the challenge clock resumes', () => {
  const p = loadPage({storage:disk()}); p.ready(); p.tick();
  p.id('start-challenge').emit('click'); p.tick();
  choose(p, 'lookout', currentSubject(p)); p.tick(100);
  p.key(' '); p.tick(0);
  const before = live(p).uForward, remaining = p.id('challenge-progress').value;
  p.tick(10000); p.win.emit('resize'); p.tick(0);
  assert.deepEqual(live(p).uForward, before);
  assert.equal(p.id('challenge-progress').value, remaining);
  assert.equal(p.frames.size, 0);
  p.key(' '); p.tick(0); p.tick(100);
  assert.notDeepEqual(live(p).uForward, before);
  assert.ok(p.id('challenge-progress').value < remaining);
});

test('graphics recovery while tutorial help is open restores its prior playback without a stale hidden teaching state', () => {
  const p = loadPage({storage:disk()}); p.ready(); p.tick();
  p.id('start-challenge').emit('click'); p.tick();
  p.key('h'); p.tick();
  assert.equal(p.id('tutorial').hidden, false);
  assert.equal(p.id('flight-label').textContent, 'PAUSED');
  const remaining = p.id('challenge-progress').value;
  p.tick(5000);
  assert.equal(p.id('challenge-progress').value, remaining);
  p.canvas.emit('webglcontextlost'); p.tick(5000);
  p.canvas.emit('webglcontextrestored'); p.tick(); p.ready();
  assert.equal(p.id('tutorial').hidden, true);
  assert.equal(p.document.body.classList.contains('learning'), false, 'the mobile chart must no longer be hidden');
  assert.equal(p.id('flight-label').textContent, 'IN FLIGHT');
  assert.equal(p.id('challenge-progress').value, remaining);
  p.key(' '); p.tick();
  p.key('h'); p.tick(); p.id('tutorial-close').emit('click'); p.tick();
  assert.equal(p.id('flight-label').textContent, 'PAUSED', 'closing later help preserves an explicitly paused game');
});

test('three photographed page commissions conclude once, restore controls and persist their best score', () => {
  const storage = disk(), p = loadPage({reduced:true, storage, address:'#seed=852'}); p.ready(); p.tick();
  p.speeds[0].emit('click');
  p.id('start-challenge').emit('click'); p.tick(0);
  const submitted = new Set();
  for (let i = 0; i < 3; i++) {
    const subject = currentSubject(p);
    assert.equal(submitted.has(subject), false); submitted.add(subject);
    choose(p, 'lookout', subject);
    assert.ok(p.id('shutter').classList.contains('ready'), p.id('shot-status').textContent);
    p.key('c'); p.tick(0);
    assert.match(p.id('challenge-count').textContent, new RegExp('已交 ' + (i + 1) + ' / 3'));
    if (i < 2) { p.key('c'); p.tick(0); assert.match(p.id('challenge-count').textContent, new RegExp('已交 ' + (i + 1) + ' / 3')); }
  }
  assert.equal(p.id('challenge-result').hidden, false);
  assert.match(p.id('result-title').textContent, /三張相交齊/);
  assert.equal(p.id('flight-label').textContent, 'PAUSED');
  assert.equal(p.speeds[0].getAttribute('aria-pressed'), 'true');
  assert.equal(p.id('regenerate').disabled, false);
  assert.equal(p.id('timeline').disabled, false);
  const score = p.id('challenge-score').textContent;
  p.key('c'); p.tick(0); p.tick(10000);
  assert.equal(p.id('challenge-score').textContent, score);
  assert.equal(p.id('passport-count').textContent, '0 / 6', 'challenge does not award event stamps');
  assert.equal(JSON.parse(storage.getItem(J.storageKey)).bestScore, Number.parseInt(score, 10));
  p.speeds[2].emit('click');
  p.id('back-passport').emit('click'); p.tick();
  assert.equal(p.id('passport-view').hidden, false);
  assert.equal(p.id('challenge-view').hidden, true);
  assert.equal(p.speeds[2].getAttribute('aria-pressed'), 'true', 'closing the result must not restore stale speed a second time');
  const back = loadPage({reduced:true, storage}); back.ready();
  assert.match(back.id('record-label').textContent, new RegExp(Number.parseInt(score, 10) + ' 分'));
  assert.equal(back.id('challenge-view').hidden, true);
});

test('timeout exposes a stable result and immediately restores the original playback controls', () => {
  const p = loadPage({reduced:true, storage:disk()}); p.ready(); p.tick();
  p.id('start-challenge').emit('click'); p.tick(0); p.tick(90000);
  assert.equal(p.id('challenge-clock').textContent, '00:00');
  assert.equal(p.id('challenge-result').hidden, false);
  assert.match(p.id('result-title').textContent, /夠鐘/);
  assert.equal(p.id('flight-label').textContent, 'PAUSED');
  assert.equal(p.id('timeline').disabled, false);
  const result = p.id('result-copy').textContent;
  p.tick(90000); p.key('c'); p.tick();
  assert.equal(p.id('result-copy').textContent, result);
  assert.equal(p.id('shutter').disabled, true);
});

test('wheel zoom respects endpoints and native browser gestures, while paused challenge help returns keyboard focus safely', () => {
  const p = loadPage({reduced:true, storage:disk()}); p.ready(); p.tick();
  const wheel = (deltaY, timeStamp, extra = {}) => p.canvas.emit('wheel', {deltaY, timeStamp, ...extra});
  assert.equal(wheel(-120, 0).defaultPrevented, true); p.tick();
  assert.equal(p.id('glass-power').textContent, '2×');
  wheel(-120, 40); p.tick();
  assert.equal(p.id('glass-power').textContent, '2×', 'one wheel burst must not race through all zoom levels');
  wheel(-120, 200); p.tick();
  assert.equal(p.id('glass-power').textContent, '4×');
  wheel(-120, 400); p.tick();
  assert.equal(p.id('glass-power').textContent, '4×', 'zooming in at the maximum must not wrap back to wide');
  wheel(120, 600); p.tick();
  assert.equal(p.id('glass-power').textContent, '2×');
  wheel(120, 800); p.tick();
  assert.equal(p.id('glass-power').textContent, '1×');
  wheel(120, 1000); p.tick();
  assert.equal(p.id('glass-power').textContent, '1×', 'zooming out at the minimum must not wrap to a close-up');
  assert.equal(wheel(-120, 1200, {ctrlKey:true}).defaultPrevented, false);
  assert.equal(wheel(-120, 1201, {metaKey:true}).defaultPrevented, false);
  assert.equal(p.id('glass-power').textContent, '1×');
  wheel(-120, 1210); p.tick();
  assert.equal(p.id('glass-power').textContent, '2×', 'native browser zoom must not consume the game zoom cooldown');
  p.id('start-challenge').emit('click'); p.tick(); p.key(' '); p.tick();
  const pausedPower = p.id('glass-power').textContent;
  assert.equal(wheel(-120, 2000).defaultPrevented, false); p.tick();
  assert.equal(p.id('glass-power').textContent, pausedPower);
  assert.equal(p.id('flight-label').textContent, 'PAUSED');
  p.canvas.focused = false;
  p.key('h'); p.tick();
  assert.equal(p.id('tutorial').hidden, false);
  assert.equal(p.id('tutorial-next').focused, true);
  const escape = p.key('Escape', {target:p.id('tutorial-next')}); p.tick();
  assert.equal(escape.defaultPrevented, true);
  assert.equal(p.id('tutorial').hidden, true);
  assert.equal(p.canvas.focused, true, 'closing help returns keyboard control to the scene');
  assert.equal(p.id('flight-label').textContent, 'PAUSED', 'help must preserve the pre-existing pause');
});
