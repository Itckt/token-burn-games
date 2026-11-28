'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname,'../js/guide.js'),'utf8');
const storageKey = 'hk-cup-noodle.guide.v1';

function createGuide({stored, denyRead = false, denyWrite = false, denyAccess = false, noStorage = false} = {}) {
  const nodes = new Map();
  for (const id of ['quick-start','guide-title','guide-copy','guide-progress','guide-action','guide-next','guide-skip','guide-open']) {
    const listeners = new Map(), attributes = new Map();
    nodes.set(id, {
      hidden:false, disabled:false, dataset:{}, textContent:'',
      setAttribute(name,value) { attributes.set(name,value); },
      getAttribute(name) { return attributes.get(name); },
      addEventListener(name,callback) { listeners.set(name,callback); },
      click() { if (!this.disabled) listeners.get('click')?.(); },
      focus() { this.focused = true; }
    });
  }
  const saved = new Map(stored === undefined ? [] : [[storageKey,stored]]), actions = [];
  const storage = {
    getItem(key) { if (denyRead) throw new Error('Storage denied'); return saved.get(key) ?? null; },
    setItem(key,value) { if (denyWrite) throw new Error('Storage quota'); saved.set(key,value); }
  };
  const sandbox = {document:{getElementById:id => nodes.get(id)}};
  if (denyAccess) Object.defineProperty(sandbox,'localStorage',{get() { throw new Error('SecurityError'); }});
  else if (!noStorage) sandbox.localStorage = storage;
  const context = vm.createContext(sandbox);
  vm.runInContext(source,context,{filename:'guide.js'});
  const guide = context.CupGuide.mount({
    onLesson() { actions.push('lesson'); },
    onBench() { actions.push('bench'); },
    onChallenge(mode) { actions.push(mode); }
  });
  return {guide, actions, saved, node:id => nodes.get(id)};
}

test('the three actionable steps open the lesson, fit bench and first order without skipping ahead', () => {
  const p = createGuide();
  assert.equal(p.guide.active,true);
  assert.equal(p.guide.step,0);
  assert.match(p.node('guide-title').textContent,/杯底/);
  assert.match(p.node('guide-progress').textContent,/1 \/ 3/);
  p.node('guide-action').click();
  assert.deepEqual(p.actions,['lesson']);
  assert.equal(p.guide.step,0);
  p.node('guide-next').click();
  assert.equal(p.guide.step,1);
  assert.match(p.node('guide-copy').textContent,/88.*94 mm/);
  p.node('guide-action').click();
  assert.deepEqual(p.actions,['lesson','bench']);
  p.node('guide-next').click();
  assert.equal(p.guide.step,2);
  assert.equal(p.node('guide-next').textContent,'完成教學');
  p.node('guide-action').click();
  assert.deepEqual(p.actions,['lesson','bench','orders']);
  assert.equal(p.guide.active,false);
  assert.equal(p.saved.get(storageKey),'complete');
  assert.equal(p.node('guide-open').getAttribute('aria-expanded'),'false');
  // A hidden guide cannot launch a second order through a stale click.
  p.node('guide-action').click();
  p.node('guide-next').click();
  assert.deepEqual(p.actions,['lesson','bench','orders']);
  assert.equal(p.guide.step,2);
});

test('skip and completion are remembered, and reopening always offers the first step again', () => {
  const p = createGuide();
  p.node('guide-next').click();
  p.node('guide-skip').click();
  assert.equal(p.guide.active,false);
  assert.equal(p.saved.get(storageKey),'dismissed');
  assert.equal(p.node('guide-open').focused,true);
  p.node('guide-open').click();
  assert.equal(p.guide.active,true);
  assert.equal(p.guide.step,0);
  assert.equal(p.node('guide-open').getAttribute('aria-expanded'),'true');
  for (let i=0; i<3; i++) p.node('guide-next').click();
  assert.equal(p.saved.get(storageKey),'complete');
  assert.deepEqual(p.actions,[]);
  for (const stored of ['complete','dismissed']) {
    const returning = createGuide({stored});
    assert.equal(returning.guide.active,false);
    returning.guide.open();
    assert.equal(returning.guide.active,true);
    assert.equal(returning.guide.step,0);
    returning.guide.close();
    assert.equal(returning.guide.active,false);
  }
});

test('corrupt, unavailable and blocked storage cannot prevent the tutorial or first order from working', () => {
  const cases = [{stored:'{broken'}, {stored:'true'}, {stored:''}, {noStorage:true},
    {denyAccess:true}, {denyRead:true}, {denyWrite:true}, {denyRead:true,denyWrite:true}];
  for (const options of cases) {
    const p = createGuide(options);
    assert.equal(p.guide.active,true);
    p.node('guide-next').click();
    p.node('guide-next').click();
    assert.doesNotThrow(() => p.node('guide-action').click());
    assert.deepEqual(p.actions,['orders']);
    assert.equal(p.guide.active,false);
    assert.doesNotThrow(() => { p.guide.open(); p.node('guide-skip').click(); });
  }
});
