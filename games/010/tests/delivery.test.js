'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const source=require('../data/yau-ma-tei-osm.json'), map=require('../js/neighbourhood');
const run=require('../js/delivery');
function near(a,b,epsilon=1e-7) { assert.ok(Math.abs(a-b)<epsilon,`${a} vs ${b}`); }

test('every ridden edge and every hand-off resolve to original OSM nodes, including the run-out',()=>{
  const ways=new Map(source.ways.map(w=>[w.id,w]));
  let length=0;
  for (const [i,p] of run.path.entries()) {
    const w=ways.get(p.wayId), j=w.nodeIds.indexOf(p.id);
    assert.ok(w.highway && j>=0);
    assert.deepEqual([p.x,p.z],map.project(w.coordinates[j]));
    if (i) {
      const previous=w.nodeIds.indexOf(run.path[i-1].id);
      assert.equal(Math.abs(j-previous),1,'edge follows consecutive nodes of '+w.sourceId);
      length+=map.distance(w.coordinates[j],w.coordinates[previous]);
      assert.ok(p.metres>run.path[i-1].metres);
    }
    near(p.metres,length,.002);
  }
  assert.deepEqual(run.stops.map(s=>s.point.id),[1625210063,1636768897,1636768900]);
  assert.equal(run.path[0].id,6550976193);
  assert.deepEqual(run.stops.map((s,i)=>Math.round(s.metres-(i ? run.stops[i-1].metres : 0))),[46,139,49]);
  near(run.stops[2].metres,233.73,.01);
  assert.ok(run.path.at(-1).metres-run.stops[2].metres>45);
});

test('position and heading follow the actual bends on both sides of each shared junction',()=>{
  const roads=new Set();
  for (let i=1;i<run.path.length;i++) {
    const a=run.path[i-1], b=run.path[i], p=run.sample((a.metres+b.metres)/2);
    near(p.x,(a.x+b.x)/2); near(p.z,(a.z+b.z)/2);
    near(p.yaw,Math.atan2(b.x-a.x,b.z-a.z));
    assert.equal(p.road.id,b.wayId); roads.add(p.road.name);
  }
  assert.deepEqual([...roads],['Market Street','Shanghai Street','Public Square Street']);
  assert.deepEqual(run.sample(-10),run.sample(0));
  assert.deepEqual(run.sample(Infinity),run.sample(run.path.at(-1).metres));
});

function stopAt(state,offset=0) {
  const start=run.depart(state);
  let low=0,high=90;
  for (let i=0;i<55;i++) {
    const middle=(low+high)/2;
    if (run.prediction(run.tick(start,middle))<offset) low=middle; else high=middle;
  }
  const pressing=run.tick(start,(low+high)/2);
  assert.equal(pressing.phase,'riding');
  return run.tick(run.brake(pressing),60);
}
test('both difficulties can earn three once-only precision receipts and a perfect 750',()=>{
  for (const mode of Object.keys(run.modes)) {
    let state=run.fresh(mode);
    for (let i=0;i<3;i++) {
      state=stopAt(state);
      assert.equal(state.phase,i===2 ? 'complete' : 'delivered');
      assert.equal(state.score,250*(i+1)); assert.equal(state.receipts.length,i+1);
      near(state.receipts[i].error,0); assert.ok(state.receipts[i].firstTry);
      assert.equal(run.tick(state,20),state); assert.equal(run.brake(state),state);
    }
    const replay=run.depart(state);
    assert.equal(replay.leg,0); assert.equal(replay.score,0); assert.deepEqual(replay.receipts,[]);
    assert.equal(replay.mode,mode);
  }
});
test('an early stop is recoverable and retries charge only the current stop its first-try bonus',()=>{
  const first=stopAt(run.fresh()), second=run.depart(first);
  const early=run.tick(run.brake(second),1);
  assert.equal(early.phase,'missed'); assert.equal(early.score,250); assert.equal(early.leg,1);
  assert.ok(early.metres<run.stops[1].metres-100);
  const retry=run.depart(early);
  assert.ok(retry.metres>first.metres && retry.metres<run.stops[1].metres-25);
  const landed=stopAt(early,1.4);
  assert.equal(landed.phase,'delivered'); assert.equal(landed.receipts[1].points,150);
  assert.equal(landed.receipts[1].firstTry,false); near(landed.receipts[1].error,1.4);
  assert.deepEqual(landed.receipts[0],first.receipts[0]); assert.equal(stopAt(landed).score,650);
});
test('the displayed stopping distance equals the final offset at different frame rates',()=>{
  for (const duration of [.7,3.2,7.5]) {
    const start=run.depart(run.fresh()), single=run.tick(start,duration);
    for (const fps of [20,60,144]) {
      let state=start;
      const n=Math.round(duration*fps);
      for (let i=0;i<n;i++) state=run.tick(state,duration/n);
      near(state.metres,single.metres); near(state.speed,single.speed);
      const projected=run.prediction(state);
      state=run.brake(state);
      for (let i=0;i<fps*5;i++) state=run.tick(state,1/fps);
      near(state.metres-run.stops[0].metres,projected);
      assert.equal(state.speed,0);
    }
  }
});
test('running past a stop brakes automatically on a mapped edge even across a long frame',()=>{
  let state=run.fresh('express');
  for (let i=0;i<3;i++) {
    const start=run.depart(state), one=run.tick(start,90);
    let many=start;
    for (let j=0;j<3000 && many.phase!=='missed';j++) many=run.tick(many,1/60);
    assert.equal(many.phase,'missed'); assert.equal(one.phase,'missed'); assert.equal(one.automatic,true);
    near(one.metres,many.metres); assert.ok(one.metres<run.path.at(-1).metres);
    assert.ok(one.metres>run.stops[i].metres+run.tolerance(one));
    assert.equal(one.score,start.score); assert.equal(one.receipts.length,i);
    state=stopAt(one);
  }
  assert.equal(state.score,600);
});
test('turns get faster and narrower and a marginal guided handoff misses on express',()=>{
  for (const {speed,tolerance} of Object.values(run.modes)) {
    assert.ok(speed[0]<speed[1] && speed[1]<speed[2]);
    assert.ok(tolerance[0]>tolerance[1] && tolerance[1]>tolerance[2]);
  }
  assert.equal(stopAt(run.fresh('guided'),3).phase,'delivered');
  assert.equal(stopAt(run.fresh('express'),3).phase,'missed');
  const idle=run.fresh('unknown');
  assert.equal(idle.mode,'guided');
  for (const dt of [-2,0,NaN,Infinity]) assert.equal(run.tick(idle,dt),idle);
});
