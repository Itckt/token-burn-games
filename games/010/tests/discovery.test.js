'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const discovery=require('../js/discovery');
const world=require('../js/world');

test('a fresh stamp card is empty and every one of the ten café objects earns exactly one stamp',()=>{
  assert.deepEqual(discovery.ids,world.notes.map(note=>note.id));
  const initial=discovery.fresh();
  assert.equal(discovery.count(initial),0);
  assert.equal(discovery.reached(initial),false);
  let card=initial;
  for (const id of [...discovery.ids].reverse()) {
    const before=card;
    card=discovery.visit(card,id);
    assert.notEqual(card,before);
    assert.equal(discovery.has(card,id),true);
    assert.equal(discovery.visit(card,id),card,'a repeated visit cannot earn an extra stamp');
    if (discovery.count(card)<10) assert.equal(discovery.reached(card),false);
  }
  assert.deepEqual(initial,discovery.fresh(),'visited cards never mutate previous snapshots');
  assert.equal(discovery.count(card),10);
  assert.equal(discovery.reached(card),true);
  assert.deepEqual(card.visited,discovery.ids);
  assert.deepEqual(card.awards,[],'exploring does not claim service achievements');
});

test('background ids, unknown objects, text ids and invalid numbers never grant discovery credit',()=>{
  const card=discovery.fresh();
  for (const id of [0,11,-1,1.5,'1',NaN,Infinity,null,undefined,{},'constructor']) {
    assert.equal(discovery.visit(card,id),card);
  }
  assert.equal(discovery.count(card),0);
});

test('service achievements are independent, idempotent and a perfect shift includes completion',()=>{
  const initial=discovery.visit(discovery.fresh(),8);
  let card=discovery.award(initial,'perfect-shift');
  assert.deepEqual(card.awards,['first-shift','perfect-shift']);
  assert.deepEqual(card.visited,[8]);
  assert.deepEqual(initial.awards,[]);
  assert.equal(discovery.award(card,'perfect-shift'),card);
  assert.equal(discovery.award(card,'first-shift'),card);
  assert.equal(discovery.award(card,'regular'),card);
  card=discovery.award(card,'first-tea');
  assert.deepEqual(card.awards,['first-tea','first-shift','perfect-shift']);
  assert.equal(discovery.reached(card),false);
});

test('a saved card restores stamps and awards without sharing arrays with the source state',()=>{
  let card=discovery.fresh();
  for (const id of discovery.ids) card=discovery.visit(card,id);
  card=discovery.award(discovery.award(card,'first-tea'),'perfect-shift');
  const restored=discovery.unpack(discovery.pack(card));
  assert.deepEqual(restored,card);
  assert.notEqual(restored.visited,card.visited);
  assert.notEqual(restored.awards,card.awards);
  assert.equal(discovery.reached(restored),true);
  assert.deepEqual(discovery.unpack('{"version":1,"visited":[10,3,1],"awards":["first-shift","first-tea"]}'),
    {visited:[1,3,10],awards:['first-tea','first-shift']});
});

test('corrupt, stale, duplicate and impossible saved cards are rejected instead of granting stamps',()=>{
  const wrong=[null,undefined,'',false,{},'null','[]','{',
    JSON.stringify({version:2,visited:[],awards:[]}),
    JSON.stringify({version:1,visited:[1,1],awards:[]}),
    JSON.stringify({version:1,visited:[0],awards:[]}),
    JSON.stringify({version:1,visited:[11],awards:[]}),
    JSON.stringify({version:1,visited:['1'],awards:[]}),
    JSON.stringify({version:1,visited:[],awards:['first-tea','first-tea']}),
    JSON.stringify({version:1,visited:[],awards:['constructor']}),
    JSON.stringify({version:1,visited:[],awards:['perfect-shift']}),
    JSON.stringify({version:1,visited:[],awards:null}),
    JSON.stringify({version:1,visited:null,awards:[]})];
  for (const raw of wrong) assert.equal(discovery.unpack(raw),null);
  assert.throws(()=>discovery.pack({visited:[1,1],awards:[]}),RangeError);
  assert.throws(()=>discovery.pack({visited:[],awards:['perfect-shift']}),RangeError);
});
