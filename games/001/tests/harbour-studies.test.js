'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../src/harbour-world.js');
const sim=require('../src/simulation.js');
const M=require('../src/math.js');
const {RADIUS,atLookout,assess}=require('../src/photo-studies.js');
const {firstHit}=require('./support/sightline.js');

test('harbour photo subjects are visible mesh surfaces from each safe lookout and its walkable edges',()=>{
  const world=create(),studies=world.places.filter(place=>place.study);
  assert.deepEqual(studies.map(place=>place.id),['clock','space','art']);
  for(const place of studies) {
    let checked=0;
    for(let i=-1;i<12;i++) {
      const state=sim.makeState(place.view),radius=i<0?0:RADIUS-.001;
      state.x+=radius*Math.cos(i*M.TAU/12);state.z+=radius*Math.sin(i*M.TAU/12);
      if(!sim.canStand(state.x,state.z,world))continue;
      if(atLookout(state,world)!==place)continue;
      const eye=sim.eyePosition(state,world),target=place.study.target,hit=firstHit(world,eye,target);
      assert.ok(Math.abs(hit.t-1)<.001,place.id+' visible subject from lookout edge '+i+'; first hit '+hit.t);
      const [dx,dy,dz]=M.sub(target,eye);
      state.yaw=Math.atan2(dx,-dz);state.pitch=Math.atan2(dy,Math.hypot(dx,dz));
      assert.ok(Math.abs(state.pitch)<=sim.PITCH_LIMIT);
      state.night=place.study.light==='night';state.light=Number(state.night);
      for(const aspect of [.5,1,2.4])assert.equal(assess(state,world,place.study.zoom,aspect).ready,true);
      checked++;
    }
    assert.ok(checked>=7,place.id+' has a usable lookout rather than a single exact coordinate');
  }
});
