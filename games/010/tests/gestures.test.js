'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {openPage,pointer,ticks,surface}=require('./support/page');

test('a light touch or pen wobble still selects the intended object without rotating the café',()=>{
  for (const device of ['touch','pen']) {
    const p=openPage({reduced:true,pickId:4});
    const before=surface(p).u_camera;
    pointer(p,'pointerdown',240,300,1,device);
    pointer(p,'pointermove',244,302,1,device);
    pointer(p,'pointerup',246,303,1,device);
    ticks(p,100);
    assert.equal(p.gl.reads,1,device+' should be a single deliberate tap');
    assert.equal(p.$('note-title').textContent,'Wall clock');
    assert.deepEqual(surface(p).u_camera,before);
  }
});

test('mouse precision stays unchanged and a release-only touch drag never becomes a selection',()=>{
  for (const [device,distance] of [['mouse',6],['touch',10],['pen',10]]) {
    const p=openPage({reduced:true,pickId:4});
    const before=surface(p).u_camera;
    pointer(p,'pointerdown',240,300,1,device);
    pointer(p,'pointerup',240+distance,300,1,device);
    ticks(p,100);
    assert.equal(p.gl.reads,0,device+' drag must not pick an object');
    assert.notDeepEqual(surface(p).u_camera,before);
    assert.equal(p.$('scene').dataset.dragging,'false');
    assert.equal(p.$('scene').hasPointerCapture(1),false);
  }
});

test('touch drags preserve all travel before the touch threshold is crossed',()=>{
  function move(increments) {
    const p=openPage({reduced:true});
    pointer(p,'pointerdown',240,300,1,'touch');
    for (const x of increments) pointer(p,'pointermove',240+x,300,1,'touch');
    pointer(p,'pointerup',255,300,1,'touch');
    ticks(p,100);
    assert.equal(p.gl.reads,0);
    return surface(p).u_camera;
  }
  const fine=move([2,4,6,8,10,15]), coarse=move([15]);
  assert.ok(fine.every((value,i)=>Math.abs(value-coarse[i])<1e-7));
});
