'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {boot, deps, html} = require('./harness/page');
const {recordingGL} = require('./harness/gl');

function store() {
  const values = new Map();
  return {getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, value)};
}
function setPreset(p, id) {
  const select = p.byId('scene-preset');
  select.value = id;
  select.emit('change');
}
function startWatch(p) {
  p.click('match-setup');
  p.byId('setup-mode').value = 'watch';
  p.click('dialog-done');
  p.frame();
  p.key('q');
}

test('offline seasonal presets change the environment without changing any battle state or RNG', () => {
  const storage = store(), p = boot({storage});
  assert.equal(p.byId('scene-preset').value, deps.environment.DEFAULT_ID);
  assert.deepEqual(p.byId('scene-preset').children.map(option => option.value), deps.environment.PRESETS.map(preset => preset.id));
  p.key('q');
  p.advance(5);
  const before = JSON.stringify(p.match), random = p.match.random.state();
  setPreset(p, 'july-rain');
  p.frame(0);
  assert.equal(p.renderer.environmentId, 'july-rain');
  assert.equal(JSON.stringify(p.match), before);
  assert.equal(p.match.random.state(), random);
  assert.match(p.byId('scene-summary').textContent, /HKT.*離線季節預設/);
  assert.equal(boot({storage}).renderer.environmentId, 'july-rain');
  setPreset(p, 'unrecognised');
  assert.equal(p.renderer.environmentId, deps.environment.DEFAULT_ID);
});

test('district inspection preserves standby and rejects cards, field clicks, deployment and combat keys', () => {
  const p = boot(), field = p.byId('field');
  const before = JSON.stringify(p.match);
  p.key('g');
  p.frame();
  assert.equal(p.renderer.districtView, true);
  assert.equal(p.match.phase, 'ready');
  assert.equal(p.byId('overlay').hidden, true);
  assert.equal(p.byId('coach-panel').hidden, true);
  assert.equal(p.byId('lane-a').disabled, true);
  assert.equal(p.byId('pause-button').disabled, true);
  assert.equal(p.byId('world-labels').hidden, true);
  for (const key of ['q', 'e', 'z', 'x', 'c', 'b', 'f', '1', 'p', 'v']) p.key(key);
  field.emit('click', {clientX:400, clientY:210});
  p.byId('cards').children[1].click();
  p.advance(100);
  assert.equal(JSON.stringify(p.match), before);
  p.key('Escape');
  p.frame();
  assert.equal(p.renderer.districtView, false);
  assert.equal(p.match.phase, 'ready');
  assert.equal(p.byId('district-labels').hidden, true);
  p.key('q');
  assert.equal(p.match.phase, 'playing');
});

test('inspection freezes live play, source dialogs do not resume it, and exit restores the prior pause state', () => {
  const p = boot();
  p.key('q');
  p.advance(20);
  p.click('district-toggle');
  const age = p.match.age, snapshot = JSON.stringify(p.match);
  assert.equal(p.match.phase, 'paused');
  p.advance(100);
  assert.equal(JSON.stringify(p.match), snapshot);
  p.click('scene-source');
  assert.equal(p.byId('dialog').dataset.section, 'scene');
  p.click('dialog-done');
  p.advance(20);
  assert.equal(p.match.age, age);
  assert.equal(p.match.phase, 'paused');
  p.click('district-toggle');
  assert.equal(p.match.phase, 'playing');
  p.advance(10);
  assert.ok(p.match.age > age);
  p.key('p');
  const pausedAge = p.match.age;
  p.key('g');
  p.advance(20);
  p.key('g');
  p.advance(20);
  assert.equal(p.match.phase, 'paused');
  assert.equal(p.match.age, pausedAge);
  assert.equal(p.byId('overlay-title').textContent, 'Match paused');
});

test('district inspection also freezes a replay and restores its playing or paused state independently', () => {
  const p = boot();
  startWatch(p);
  p.advance(300, 250);
  assert.equal(p.match.phase, 'ended');
  const finished = JSON.stringify(p.match);
  p.click('watch-replay');
  p.advance(20);
  p.key('g');
  const position = p.byId('replay-seek').value;
  p.advance(100);
  assert.equal(p.byId('replay-seek').value, position);
  assert.equal(p.byId('replay-strip').hidden, true);
  p.key('g');
  p.advance(20);
  assert.ok(Number(p.byId('replay-seek').value) > Number(position));
  p.key('p');
  const pausedPosition = p.byId('replay-seek').value;
  p.key('g');
  p.advance(20);
  p.key('g');
  p.advance(20);
  assert.equal(p.byId('phase-text').textContent, 'REPLAY PAUSED');
  assert.equal(p.byId('replay-seek').value, pausedPosition);
  p.click('exit-replay');
  p.frame();
  assert.equal(JSON.stringify(p.match), finished);
});

test('north and metric scale follow the active map projection instead of a fixed screen direction', () => {
  const p = boot();
  p.key('g');
  p.frame();
  assert.equal(p.byId('district-scale').hidden, false);
  assert.match(p.byId('district-scale-text').textContent, /\d+ m · 東西向/);
  const shown = p.byId('district-labels').children.filter(node => !node.hidden);
  assert.ok(shown.length > 0 && shown.length <= 9);
  assert.ok(shown.every(node => /translate\(/.test(node.style.transform)));
  // Rotate the actual projection used by the UI: north now points to screen right.
  p.renderer.project = (x, y, z) => [.5 - z / 50, .5 - x / 50];
  p.frame();
  assert.equal(p.byId('district-north-arrow').style.transform, 'rotate(90.00deg)');
  assert.equal(p.byId('district-scale-line').style.transform, 'rotate(-90.00deg)');
  const meters = Number.parseFloat(p.byId('district-scale-text').textContent);
  const pixels = Number.parseFloat(p.byId('district-scale-line').style.width);
  assert.ok(Math.abs(pixels - meters / deps.place.METERS_PER_UNIT / 50 * p.byId('field').clientHeight) < .11);
});

test('map credit remains visible in play and source details distinguish geometry, estimates and monthly normals', () => {
  const p = boot();
  assert.match(html, /© OpenStreetMap contributors/);
  assert.equal(p.byId('map-attribution').hidden, false);
  assert.match(p.byId('world-scale-note').textContent, /虛構競技台另設比例/);
  p.click('scene-source');
  const content = p.byId('dialog-content').textContent;
  assert.match(content, /OpenStreetMap/);
  assert.match(content, /冇樓高資料.*推算或示意/);
  assert.match(content, /唔係當日實測/);
  assert.match(content, /月雨量唔代表.*一日/);
  assert.match(content, /唔會連線下載/);
  assert.match(content, /日出06:43 HKT/);
  assert.match(content, /太陽上中天12:10 HKT/);
  assert.match(content, /日落17:38 HKT/);
  assert.ok(p.byId('dialog-content').querySelector('a').getAttribute('href').startsWith('https://'));
  p.click('dialog-done');
  assert.equal(p.match.phase, 'ready');
  setPreset(p, 'july-rain');
  p.click('scene-source');
  const summer = p.byId('dialog-content').textContent;
  assert.match(summer, /日出05:48 HKT/);
  assert.match(summer, /太陽上中天12:29 HKT/);
  assert.match(summer, /日落19:10 HKT/);
  const lists = [...p.byId('dialog-content').descendants()].filter(node => node.className === 'scene-feature-list');
  const rows = lists[0].children.map(node => node.textContent);
  assert.equal(rows.filter(text => text.startsWith('聯合道 ·')).length, 1, 'one named road should not be listed for every OSM segment');
});

test('map road labels use two readable language lines and named road segments are deduplicated', () => {
  const p = boot();
  const labels = p.byId('district-labels').children.filter(node => node.className.includes('geo-road'));
  const roadNames = deps.sceneUI.namedRoads(deps.place.ROADS);
  assert.equal(labels.length, roadNames.length);
  assert.ok(labels.length < deps.place.ROADS.length);
  for (const node of labels) {
    const road = roadNames.find(road => road.id === node.dataset.feature), label = node.children[0];
    assert.equal(label.children[0].textContent, road.name);
    assert.equal(label.querySelector('small').textContent, road.en);
  }
  p.byId('field').clientWidth = 320;
  p.byId('field').clientHeight = 230;
  p.key('g');
  p.frame();
  const visible = p.byId('district-labels').children.filter(node => !node.hidden);
  assert.ok(visible.length <= 5);
  assert.ok(visible.some(node => node.dataset.feature === 'joint-sports-centre'));
  assert.ok(visible.some(node => node.dataset.feature === 'bu-bridge'));
  assert.ok(visible.some(node => node.dataset.feature === 'academic-community-hall'));
});

test('the actual local script entry renders district inspection and returns to the same live battle', () => {
  const gl = recordingGL(), p = boot({entry:true, gl:gl.gl});
  p.key('q');
  p.advance(5);
  const time = p.byId('time').textContent, energy = p.byId('energy-number').textContent;
  p.key('g');
  p.frame();
  assert.equal(p.byId('overlay').hidden, true);
  assert.equal(p.byId('district-scale').hidden, false);
  assert.match(p.byId('district-scale-text').textContent, /\d+ m/);
  setPreset(p, 'july-rain');
  p.advance(5);
  p.key('e');
  assert.equal(p.byId('time').textContent, time);
  assert.equal(p.byId('energy-number').textContent, energy);
  assert.equal(p.byId('phase-text').textContent, '街區檢視 · 已暫停');
  p.key('g');
  p.frame();
  assert.equal(p.byId('phase-text').textContent, 'LIVE MATCH');
  assert.equal(p.byId('scene-preset').value, 'july-rain');
  assert.equal(gl.draws.at(-1).framebuffer, null);
});

test('tab hiding during inspection cancels automatic resume and graphics recovery retains the chosen scene', () => {
  const p = boot(), field = p.byId('field');
  setPreset(p, 'july-rain');
  p.key('q');
  p.key('g');
  const age = p.match.age;
  p.doc.hidden = true;
  p.doc.emit('visibilitychange');
  p.frame(30000);
  p.doc.hidden = false;
  p.doc.emit('visibilitychange');
  p.frame();
  p.key('g');
  assert.equal(p.match.phase, 'paused');
  assert.equal(p.match.age, age);
  p.key('g');
  field.emit('webglcontextlost');
  field.emit('webglcontextrestored');
  p.frame();
  assert.equal(p.renderer.environmentId, 'july-rain');
  assert.equal(p.renderer.districtView, true);
  p.key('g');
  assert.equal(p.match.phase, 'paused');
});
