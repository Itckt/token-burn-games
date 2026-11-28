'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {Service,brakingDistance,readBest,saveBest,SAVE_KEY}=require('../minibus/service.js');
const route={stops:[100,550,1050,1580].map(at=>({at}))};
function advance(g,n,dt,throttle,brake) {for (let i=0;i<n;i++) g.step(dt,throttle,brake);}
function run(hz) {
  const g=new Service(route,'express');g.start();
  for (let i=0;g.active && i<hz*180;i++) {
    if (g.inBay && g.speed===0) g.action();
    const braking=g.predictedError>=-.25;
    g.step(1/hz,!braking,braking);
  }
  return g;
}
test('metre-based acceleration, braking forecast, speed cap and coasting agree across frame rates',()=>{
  for (const hz of [30,60,120]) {
    const g=new Service(route);g.start();
    advance(g,hz*8,1/hz,true,false);
    assert.equal(g.speed,15);
    const before=g.distance;
    advance(g,hz*4,1/hz,true,true);
    assert.equal(g.speed,0);assert.ok(Math.abs(g.distance-before-brakingDistance(15))<1e-7);
    g.step(1/30,true,false);const v=g.speed;
    g.step(1/30,false,false);assert.ok(g.speed<v && g.speed>0);
  }
});
test('both timetable physics and perfect-stop scoring work from departure at low and high frame rates',()=>{
  for (const hz of [30,60,120]) {
    const g=run(hz);
    assert.equal(g.phase,'complete');assert.equal(g.calls.length,4);
    assert.equal(g.score,400);assert.ok(g.elapsed<g.rules.limit && g.elapsed>120);
    assert.deepEqual(g.calls.map(c=>c.stop.at),route.stops.map(s=>s.at));
    assert.equal(g.action(),false);
  }
});
test('doors require a full stop in the selected bay, and pausing freezes the dwell and clock',()=>{
  const g=new Service(route,'express');
  assert.equal(g.action(),false);g.start();assert.equal(g.action(),false);
  g.distance=94;assert.equal(g.action(),false);g.distance=95;
  g.speed=.01;assert.equal(g.action(),false);g.speed=0;
  assert.ok(g.action());const points=g.score;assert.ok(points<100 && points>50);
  assert.equal(g.action(),false);g.pause();advance(g,150,1/30,true,false);
  assert.equal(g.elapsed,0);assert.equal(g.dwell,0);assert.equal(g.distance,95);
  g.paused=false;advance(g,60,1/30,false,false);
  assert.equal(g.stop.at,550);assert.equal(g.score,points);
  g.reset('local');g.start();g.distance=92;
  assert.ok(g.action(),'wide local bay accepts an eight-metre stop');
});
test('a missed call has a recoverable approach, a five-second cost and one capped award',()=>{
  const g=new Service(route);g.start();
  while (g.phase==='driving') g.step(.1,true,false);
  assert.equal(g.phase,'missed');assert.equal(g.calls.length,0);
  const at=g.elapsed;g.pause();assert.equal(g.action(),false);
  g.paused=false;assert.ok(g.action());assert.equal(g.elapsed,at+5);
  assert.equal(g.distance,58);assert.equal(g.speed,0);
  while (g.phase==='driving') {
    if (g.cue==='doors') {g.action();break;}
    g.step(.05,g.predictedError<-.2,g.predictedError>=-.2);
  }
  assert.equal(g.calls.length,1);assert.equal(g.score,50);assert.equal(g.calls[0].assisted,true);
  assert.equal(g.action(),false);
});
test('timed services expire, including retry penalties, while local shifts can finish at leisure',()=>{
  const g=new Service(route,'express');g.start();advance(g,620,.25,false,false);
  assert.equal(g.phase,'expired');assert.equal(g.elapsed,155);assert.equal(g.action(),false);
  g.reset('express');g.start();g.phase='missed';g.elapsed=152;g.action();
  assert.equal(g.phase,'expired');assert.equal(g.elapsed,155);
  g.reset('local');g.start();advance(g,1400,.25,false,false);
  assert.equal(g.phase,'driving');assert.equal(g.elapsed,350);
});
test('best tickets are isolated by difficulty, resist malformed saves and survive denied storage for the visit',()=>{
  const values=new Map(),store=()=>({getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)});
  values.set(SAVE_KEY+'express','{"score":999,"elapsed":4}');
  assert.equal(readBest(store,'express'),null);
  const g=run(30),perfect=saveBest(store,g);
  assert.equal(perfect.score,400);assert.deepEqual(readBest(store,'express'),perfect);
  assert.equal(readBest(store,'local'),null);
  g.score=280;assert.deepEqual(saveBest(store,g),perfect);
  g.score=400;g.elapsed+=8;assert.deepEqual(saveBest(store,g),perfect);
  g.elapsed=perfect.elapsed-1;assert.equal(saveBest(store,g).elapsed,g.elapsed);
  const unavailable=()=>{throw Error('blocked');};
  assert.equal(readBest(unavailable,'local'),null);
  assert.equal(saveBest(unavailable,g).sessionOnly,true);
  g.reset('local');assert.equal(saveBest(store,g),null);assert.equal(values.has(SAVE_KEY+'local'),false);
});
