'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {boot, deps} = require('./harness/page');

function memory() {
  const values = new Map();
  return {getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, value)};
}

test('a setup click in its own padding keeps the draft, while the real backdrop cancels it', () => {
  const p = boot(), dialog = p.byId('dialog');
  p.click('match-setup');
  const roster = p.byId('setup-roster').children;
  roster.find(button => button.dataset.card === 'tender').click();
  dialog.getBoundingClientRect = () => ({left:100, top:60, right:500, bottom:540, width:400, height:480});
  dialog.emit('click', {target:dialog, clientX:110, clientY:70});
  assert.equal(dialog.open, true);
  p.click('dialog-done');
  p.frame();
  assert.equal(p.match.deck[0], 'tender');
  p.click('match-setup');
  roster.find(button => button.dataset.card === 'skiff').click();
  dialog.emit('click', {target:dialog, clientX:50, clientY:200});
  assert.equal(dialog.open, false);
  assert.equal(p.match.deck[0], 'tender', 'cancel must not apply the unconfirmed draft');
});

test('IME composition and focused native fields never spend energy or swallow their own keys', () => {
  const p = boot();
  for (const extra of [{isComposing:true}, {keyCode:229},
    {target:p.doc.createElement('input')}, {target:p.doc.createElement('textarea')},
    {target:p.doc.createElement('select')}, {target:{isContentEditable:true}}]) {
    assert.equal(p.key('q', extra).defaultPrevented, false);
    assert.equal(p.key('1', extra).defaultPrevented, false);
  }
  assert.equal(p.match.phase, 'ready');
  assert.deepEqual(p.match.deployed, [0, 0]);
  assert.equal(p.key('q').defaultPrevented, true);
  assert.equal(p.match.deployed[0], 1);
});

test('the Cantonese coach advances only on real accepted actions and never blocks a normal opening', () => {
  const storage = memory(), p = boot({storage});
  assert.match(p.byId('coach-title').textContent, /^①/);
  assert.match(p.byId('coach-goal').textContent, /兩座訊號塔/);
  p.key('z');
  assert.match(p.byId('coach-title').textContent, /^①/, 'a rejected guard is not a lesson completion');
  p.key('4');
  assert.match(p.byId('coach-title').textContent, /^②/);
  p.key('q');
  assert.equal(p.match.phase, 'playing');
  assert.match(p.byId('coach-title').textContent, /^③/);
  assert.equal(p.byId('notice').dataset.kind, 'success');
  p.key('q');
  assert.match(p.byId('coach-title').textContent, /^③/);
  assert.equal(p.byId('notice').dataset.kind, 'error');
  p.key('z');
  assert.equal(p.byId('coach-restart').hidden, false);
  assert.equal(p.byId('coach-skip').hidden, true);
  assert.match(p.byId('coach-copy').textContent, /3 分鐘/);
  assert.equal(boot({storage}).byId('coach-steps').hidden, true);
  p.click('coach-restart');
  assert.match(p.byId('coach-title').textContent, /^①/);
  assert.equal(p.match.phase, 'playing', 'restarting help does not restart or pause the match');
});

test('skipping help persists without storage being required and changing format refreshes the visible objective', () => {
  for (const storage of [memory(), {getItem(){throw Error('blocked');}, setItem(){throw Error('blocked');}}]) {
    const p = boot({storage});
    p.click('coach-skip');
    assert.equal(p.match.phase, 'ready');
    p.click('match-setup');
    p.byId('setup-mode').value = 'rush';
    p.click('dialog-done');
    p.frame();
    assert.match(p.byId('coach-copy').textContent, /每輪只可得 1 分/);
    assert.match(p.byId('coach-copy').textContent, /90 秒/);
    p.click('coach-restart');
    p.key('q');
    assert.match(p.byId('coach-title').textContent, /^③/, 'the default selected card is a valid opening');
    p.key('p');
    p.click('overlay-second');
    assert.match(p.byId('coach-title').textContent, /^①/, 'an unfinished lesson resets with a fresh match');
  }
});

test('selected stats and readiness stay accurate through card swaps, energy recovery and pause', () => {
  const p = boot();
  p.key('4');
  assert.match(p.byId('intel-stats').textContent, /156 HP/);
  assert.match(p.byId('intel-stats').textContent, /46 \/ 2.05 秒/);
  p.key('q');
  const mortar = p.byId('cards').children[3];
  const ready = [...mortar.descendants()].find(node => node.className === 'card-ready');
  assert.equal(ready.textContent, '仲要 7 秒');
  p.key('p');
  assert.equal(ready.textContent, '已暫停');
  p.advance(60);
  assert.equal(ready.textContent, '已暫停');
  p.key('p');
  p.advance(440);
  assert.equal(ready.textContent, '可以出牌');
  p.key('f');
  assert.equal(p.byId('intel-stats').hidden, true);
  p.key('3');
  assert.equal(p.byId('intel-stats').hidden, false);
  assert.match(p.byId('intel-stats').textContent, /88 HP/);
});

test('footbridge hotkeys issue the same order as the controls and expose a clear cooldown', () => {
  const p = boot();
  p.key('q');
  const crew = deps.transit.candidate(p.match, 0, 1);
  assert.ok(crew);
  const before = p.match.energy[0];
  p.key('b');
  assert.equal(crew.lane, 0);
  assert.equal(p.match.energy[0], before - deps.transit.COST);
  assert.equal(p.match.transit.moved[0], 1);
  assert.match(p.byId('notice').textContent, /B → A 轉線成功/);
  p.key('c');
  assert.equal(p.match.transit.moved[0], 1);
  assert.match(p.byId('notice').textContent, /recharging/);
  p.key('p');
  p.click('overlay-second');
  p.key('q');
  p.click('transfer-b');
  assert.equal(p.match.transit.moved[0], 1);
});

test('a replay hides the coach and a practice branch can resume the lesson without changing the film', () => {
  const p = boot();
  p.key('q');
  p.advance(1300, 250);
  assert.equal(p.match.phase, 'ended');
  const final = JSON.stringify(p.match);
  p.click('watch-replay');
  assert.equal(p.byId('coach-panel').hidden, true);
  p.key('2');
  assert.match(p.byId('coach-title').textContent, /^③/);
  p.click('take-over');
  p.frame();
  assert.equal(p.byId('coach-panel').hidden, false);
  p.key('z');
  assert.equal(p.byId('coach-steps').hidden, true);
  p.click('return-original');
  p.click('exit-replay');
  p.frame();
  assert.equal(JSON.stringify(p.match), final);
});
