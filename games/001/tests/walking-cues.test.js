'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {nextTurn}=require('../src/navigation.js');
const {running,selectInGuide}=require('./support/walk.js');
const {places}=require('../src/campus.js');

test('turn previews measure the walking path to a meaningful bend and respect east/south axes',()=>{
  assert.deepEqual(nextTurn([0,0],[[0,-6],[0,-6],[0,-12],[5,-12]]),{metres:12,direction:'right'});
  assert.deepEqual(nextTurn([1,1],[[4,5],[8,2]]),{metres:5,direction:'left'});
  assert.deepEqual(nextTurn([0,0],[[2,0],[-3,0]]),{metres:2,direction:'back'});
  assert.equal(nextTurn([0,0],[[0,0],[7,0],[10,.1]]),null);
  assert.equal(nextTurn([0,0],[]),null);
});
test('the walking route card shows the library turn and clears it for a direct route',()=>{
  const h=running({reduced:true});
  selectInGuide(h,places.find(p=>p.id==='library'));h.id('follow-route').emit('click');h.tick();
  assert.equal(h.id('route-turn').hidden,false);
  assert.equal(h.id('route-turn').textContent,'Turn right in 22 m');
  h.key('KeyX');h.tick();assert.equal(h.id('route-card').hidden,true);
  selectInGuide(h,places.find(p=>p.id==='tower'));h.id('follow-route').emit('click');h.tick();
  assert.equal(h.id('route-card').hidden,false);assert.equal(h.id('route-turn').hidden,true);
});
