'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {running,advance,groundPosition,walkToCue,selectInGuide}=require('./support/walk.js');
const {places}=require('../src/campus.js');
const {PREFIX}=require('../src/challenges.js');
const PREFERENCES='campus-atlas.visitor.v1';

function start(h,mode) {
  h.key('KeyJ');
  assert.ok(h.id('activity-dialog').open);
  h.id('start-'+mode).emit('click');
  h.tick();
  assert.equal(h.id('activity-dialog').open,false);
  assert.equal(h.id('experience-card').hidden,false);
}
function walkMissionLeg(h,id) {
  const place=places.find(p=>p.id===id);
  assert.equal(h.id('route-name').textContent,place.name);
  if(h.id('walk-label').textContent==='Start walking') h.id('walk').emit('click');
  walkToCue(h,()=>h.id('route-card').hidden);
  const [x,z]=groundPosition(h);
  assert.ok(Math.hypot(x-place.stamp.at[0],z-place.stamp.at[1])<1.7);
  h.key('KeyE');h.tick();
}

test('first-visit tutorial advances through look, walk, stamp and a successful photograph',()=>{
  const storage=new Map(),h=running({storage,reduced:true});
  assert.equal(h.id('welcome').hidden,false);
  h.id('tutorial-start').emit('click');h.tick();
  assert.equal(h.id('welcome').hidden,true);
  assert.match(h.id('experience-tag').textContent,/1 \/ 4/);
  h.doc.emit('mousemove',{movementX:220,movementY:0});advance(h,30);
  assert.match(h.id('experience-tag').textContent,/2 \/ 4/);
  h.key('KeyW');advance(h,90);h.up('KeyW');h.tick();
  assert.match(h.id('experience-tag').textContent,/3 \/ 4/);
  walkToCue(h,()=>h.id('route-card').hidden);
  h.key('KeyE');h.settle();
  assert.match(h.id('experience-tag').textContent,/4 \/ 4/);
  assert.match(h.id('stamp-count').textContent,/1 of 7/);
  h.key('KeyC');h.settle();h.key('Space');h.settle();
  assert.ok(h.id('print-dialog').open);
  assert.match(h.id('experience-tag').textContent,/完成新手/);
  assert.equal(JSON.parse(storage.get(PREFERENCES)).tutorialDone,true);
  h.key('Escape');h.key('Escape');h.settle();
  const reopened=running({storage,reduced:true});
  assert.equal(reopened.id('welcome').hidden,true);
  assert.deepEqual(h.errors,[]);
});

test('delivery can be walked end to end by visible directions and saves a separate complete result',()=>{
  const storage=new Map(),h=running({storage,reduced:true});
  start(h,'delivery');
  assert.match(h.id('experience-time').textContent,/拎餐後/);
  for(const id of ['arcade','library','garden']) walkMissionLeg(h,id);
  h.settle();
  assert.match(h.id('experience-tag').textContent,/完成/);
  assert.equal(h.id('route-card').hidden,true);
  const record=JSON.parse(storage.get(PREFIX+'delivery'));
  assert.equal(record.mode,'delivery');assert.equal(record.stars,3);
  assert.equal(record.fullness,100);assert.ok(record.elapsed>0);
  h.id('experience-action').emit('click');h.settle();
  assert.equal(h.id('activity-dialog').open,true);
  assert.equal(h.id('activity-result').hidden,false);
  assert.match(h.id('result-detail').textContent,/奶茶保留 100%/);
  assert.equal(h.id('result-stars').textContent,'★★★');
  assert.deepEqual(h.errors,[]);
});

test('mission timer pauses in menus, camera, blur and stopped walking, then resumes deliberately',()=>{
  const h=running({reduced:true});start(h,'delivery');
  walkMissionLeg(h,'arcade');
  assert.equal(h.id('experience-paused').hidden,false);
  const frozen=h.id('experience-time').textContent, quality=h.id('experience-quality').textContent;
  advance(h,180);
  assert.equal(h.id('experience-time').textContent,frozen);
  h.id('walk').emit('click');advance(h,90);
  assert.notEqual(h.id('experience-time').textContent,frozen);
  h.key('KeyJ');h.settle();
  const afterWalking=h.id('experience-time').textContent;
  advance(h,180);
  assert.equal(h.id('experience-time').textContent,afterWalking);
  assert.equal(h.id('experience-paused').hidden,false);
  h.id('activity-resume').emit('click');advance(h,75);
  assert.notEqual(h.id('experience-time').textContent,afterWalking);
  h.key('KeyC');h.settle();
  const camera=h.id('experience-time').textContent;
  advance(h,180);
  assert.equal(h.id('experience-time').textContent,camera);
  h.key('Escape');h.settle();
  h.id('walk').emit('click');advance(h,75);h.win.emit('blur');h.settle();
  const blur=h.id('experience-time').textContent;
  advance(h,240);h.win.emit('focus');h.settle();
  assert.equal(h.id('experience-time').textContent,blur);
  assert.equal(h.id('experience-quality').textContent,quality,'stationary running never loses tea');
  assert.deepEqual(h.errors,[]);
});

test('clue trail reveals routes only on demand and accepts E even at an already collected stamp',()=>{
  const storage=new Map([['campus-atlas.stamp.v1.court','1']]),h=running({storage,reduced:true});
  start(h,'trail');
  assert.equal(h.id('route-card').hidden,true);
  assert.equal(h.id('experience-hint').hidden,false);
  const first=h.id('experience-copy').textContent;
  h.key('KeyE');h.tick();
  assert.equal(h.id('experience-copy').textContent,first,'E away from the press cannot solve a clue');
  for(const id of ['court','pool','terrace']) {
    if(id==='court') h.key('KeyH'); else h.id('experience-hint').emit('click');
    h.tick();
    assert.equal(h.id('experience-hint').hidden,true);
    walkMissionLeg(h,id);
    if(id!=='terrace') {
      assert.equal(h.id('route-card').hidden,true);
      assert.equal(h.id('experience-hint').hidden,false);
    }
  }
  h.settle();
  const record=JSON.parse(storage.get(PREFIX+'trail'));
  assert.equal(record.hints,3);assert.equal(record.stars,1);
  assert.match(h.id('experience-tag').textContent,/完成/);
  assert.deepEqual(h.errors,[]);
});

test('switching activities replaces directions and changing viewpoints cancels the active mission',()=>{
  const h=running({reduced:true});start(h,'delivery');
  assert.equal(h.id('route-name').textContent,places.find(p=>p.id==='arcade').name);
  h.key('KeyJ');h.id('start-trail').emit('click');h.tick();
  assert.equal(h.id('route-card').hidden,true);
  assert.match(h.id('experience-tag').textContent,/九龍尋景/);
  h.id('experience-hint').emit('click');h.tick();
  assert.equal(h.id('route-name').textContent,places[0].name);
  selectInGuide(h,places.find(p=>p.id==='terrace'));
  h.id('travel').emit('click');h.key('Escape');h.settle();
  assert.equal(h.id('experience-card').hidden,true);
  assert.equal(h.id('route-card').hidden,true);
  assert.match(h.id('toast').textContent,/起點/);
  start(h,'delivery');h.key('Escape');h.id('reset').emit('click');h.settle();
  assert.equal(h.id('experience-card').hidden,true);
  assert.equal(h.id('route-card').hidden,true);
  assert.deepEqual(h.errors,[]);
});

test('stopped walking ignores fresh WASD input and resumes only on an explicit start',()=>{
  const h=running(), initial=groundPosition(h);
  h.key('KeyW'); advance(h,30); h.up('KeyW'); h.settle();
  assert.deepEqual(groundPosition(h),initial);
  h.id('walk').emit('click'); h.key('KeyW'); advance(h,15); h.key('Escape'); h.settle();
  const stopped=groundPosition(h);
  h.key('KeyD'); h.key('ShiftLeft'); advance(h,30); h.up('KeyD'); h.up('ShiftLeft'); h.settle();
  assert.deepEqual(groundPosition(h),stopped);
  h.id('walk').emit('click'); h.key('KeyW'); advance(h,15); h.up('KeyW'); h.key('Escape');h.settle();
  assert.notDeepEqual(groundPosition(h),stopped);
});

test('comfort preferences persist, native range keys are not consumed, and corrupt settings still boot',()=>{
  const storage=new Map(),h=running({storage});
  h.id('settings').emit('click');
  h.id('look-speed').value='1.7';h.id('look-speed').emit('input');
  h.id('steady-camera').checked=true;h.id('steady-camera').emit('change');
  const native=h.key('ArrowLeft',{target:h.id('look-speed')});
  assert.equal(native.defaultPrevented,false);
  h.key('Escape');h.settle();
  const reopened=running({storage});
  assert.equal(reopened.id('look-speed').value,'1.7');
  assert.equal(reopened.id('steady-camera').checked,true);
  const bad=running({storage:new Map([['campus-atlas.visitor.v1','{damaged']])});
  assert.equal(bad.errors.length,0);
  assert.equal(bad.id('look-speed').value,'1');
});
