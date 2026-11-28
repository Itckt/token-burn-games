'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Challenges,PREFIX,DELIVERY_TARGET,SPILL_PER_METRE,catalogue}=require('../src/challenges.js');
const {create}=require('../src/campus.js');
const {Planner}=require('../src/navigation.js');
const {canWalk}=require('../src/collision.js');

function world() {
  const ids=['arcade','library','garden','court','pool','terrace'];
  return {
    bounds:{west:-5,east:65,north:-5,south:5},colliders:[],
    places:ids.map((id,index)=>({id,name:id,stamp:{at:[index*10,0]}}))
  };
}
function store(values=new Map()) {
  return {values,getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,String(value))};
}
function position(game,id) {
  const [x,z]=game.places.get(id).stamp.at;
  return {x,z};
}
function complete(game,mode,{elapsed=30,hints=0,fullness=100}={}) {
  game.start(mode,position(game,mode==='delivery'?'arcade':'court'));
  if (mode==='delivery') game.interact(position(game,'arcade'));
  game.step(position(game,mode==='delivery'?'arcade':'court'),elapsed);
  if (mode==='delivery') game.run.fullness=fullness;
  const order=mode==='delivery'?['library','garden']:['court','pool','terrace'];
  let event;
  for (const [index,id] of order.entries()) {
    if (mode==='trail' && index<hints) game.hint();
    event=game.interact(position(game,id));
  }
  return event;
}

test('challenge definitions use existing reachable campus presses in the intended order',()=>{
  const campus=create(), planner=new Planner(campus), game=new Challenges(campus);
  for (const definition of catalogue) {
    let from=campus.places[0].view.slice(0,2);
    assert.ok(game.start(definition.id,{x:from[0],z:from[1]}));
    for (const id of definition.stops) {
      const target=game.places.get(id), route=planner.find(from,target.stamp.at);
      assert.ok(route?.length,id+' has an on-foot route');
      for (const point of route) {
        assert.ok(canWalk(...from,...point,campus),id+' route clears colliders');
        from=point;
      }
      assert.equal(game.target.id,id);
      assert.ok(game.interact({x:from[0],z:from[1]}));
    }
    assert.equal(game.status.phase,'complete');
    assert.equal(game.target,null);
  }
});

test('milk tea starts timing at pickup, requires ordered physical deliveries and preserves the result',()=>{
  const game=new Challenges(world()), start=position(game,'garden');
  assert.equal(game.start('unknown',start),null);
  assert.equal(game.start('delivery',{x:NaN,z:0}),null);
  assert.equal(game.start('delivery',start).type,'start');
  assert.equal(game.status.phase,'pickup');
  game.step(start,80,{fast:true});
  assert.equal(game.status.elapsed,0);
  assert.equal(game.interact(start),null);
  assert.equal(game.interact(position(game,'arcade')).type,'pickup');
  assert.equal(game.target.id,'library');
  game.step(position(game,'arcade'),20);
  assert.equal(game.status.elapsed,20);
  assert.equal(game.interact(position(game,'garden')),null);
  assert.equal(game.interact(position(game,'library')).type,'progress');
  assert.equal(game.status.completed,2);
  const done=game.interact(position(game,'garden'));
  assert.equal(done.type,'complete');
  assert.equal(done.result.stars,3);
  assert.equal(game.status.completed,3);
  assert.equal(game.active,false);
  game.step(start,100,{fast:true});
  assert.equal(game.status.elapsed,20);
  assert.equal(game.interact(start),null);
  done.result.stars=1;
  assert.equal(game.status.result.stars,3,'event results cannot mutate the stored result');
});

test('interactions require a clear approach and cannot reach a press through a wall',()=>{
  const campus=world();
  campus.colliders.push({kind:'box',x:.7,z:0,w:.08,d:3});
  const game=new Challenges(campus);
  game.start('delivery',{x:1.2,z:0});
  assert.equal(game.interact({x:1.2,z:0}),null);
  assert.equal(game.interact({x:1.651,z:0}),null);
  assert.equal(game.interact({x:Infinity,z:0}),null);
  assert.equal(game.interact({x:-.5,z:0}).type,'pickup');
});

test('paused gameplay freezes time and tea; resuming never counts paused displacement',()=>{
  const game=new Challenges(world()), state={x:0,z:0};
  game.start('delivery',state); game.interact(state);
  state.x=1; game.step(state,1,{fast:true});
  const before=game.status;
  state.x=20; game.step(state,500,{paused:true,fast:true});
  assert.equal(game.status.elapsed,before.elapsed);
  assert.equal(game.status.fullness,before.fullness);
  game.step(state,1,{fast:true});
  assert.equal(game.status.fullness,before.fullness,'holding Shift in place never spills tea');
  assert.equal(game.status.elapsed,before.elapsed+1);
  state.x=21; game.step(state,NaN,{fast:true});
  assert.equal(game.status.fullness,before.fullness);
  game.step(state,0,{fast:true});
  assert.equal(game.status.fullness,before.fullness);
});

test('tea loss depends on actual running distance at every frame rate, with no walking penalty',()=>{
  const results=[];
  for (const fps of [30,60,144]) {
    const game=new Challenges(world()), state={x:0,z:0};
    game.start('delivery',state); game.interact(state);
    for (let i=0;i<fps*2;i++) {
      state.x+=3/fps;
      game.step(state,1/fps,{fast:false});
    }
    assert.equal(game.status.fullness,100);
    for (let i=0;i<fps*2;i++) {
      state.x+=6/fps;
      game.step(state,1/fps,{fast:true});
    }
    results.push(game.status);
    assert.ok(Math.abs(game.status.fullness-(100-12*SPILL_PER_METRE))<1e-8);
    assert.ok(Math.abs(game.status.elapsed-4)<1e-8);
  }
  assert.ok(Math.abs(results[0].fullness-results[2].fullness)<1e-8);
});

test('passing the soft delivery target notifies once and still permits completion',()=>{
  const game=new Challenges(world()), state=position(game,'arcade');
  game.start('delivery',state); game.interact(state);
  const late=game.step(state,DELIVERY_TARGET+1);
  assert.equal(late.type,'late');
  assert.equal(game.step(state,1),null);
  game.interact(position(game,'library'));
  assert.equal(game.interact(position(game,'garden')).result.stars,2);
  complete(game,'delivery',{elapsed:400,fullness:0});
  assert.equal(game.status.result.stars,1);
  assert.equal(game.status.phase,'complete');
});

test('Cantonese clues reveal one at a time; repeated hints only count once per clue',()=>{
  const game=new Challenges(world());
  game.start('trail',position(game,'court'));
  const first=game.status;
  assert.equal(first.revealed,false);
  assert.match(first.clue,/紅磚/);
  assert.equal(game.interact(position(game,'terrace')),null);
  assert.equal(game.hint().type,'hint');
  game.hint();
  assert.equal(game.status.hints,1);
  assert.equal(game.status.revealed,true);
  game.interact(position(game,'court'));
  assert.equal(game.status.revealed,false);
  assert.match(game.status.clue,/圓門/);
  game.interact(position(game,'pool'));
  assert.match(game.status.clue,/紙鳶/);
  const end=game.interact(position(game,'terrace'));
  assert.equal(end.type,'complete');
  assert.equal(end.result.hints,1);
  assert.equal(end.result.stars,2);
  assert.equal(game.hint(),null);
});

test('cancel on travel ends a run without awards and a fresh start resets timer and hints',()=>{
  const saved=store(), game=new Challenges(world(),()=>saved);
  game.start('trail',position(game,'court')); game.hint();
  const event=game.cancel('轉咗觀景點，今次任務已收起。');
  assert.equal(event.type,'cancel');
  assert.equal(game.status.phase,'cancelled');
  assert.equal(game.active,false);
  game.step(position(game,'pool'),30,{fast:true});
  assert.equal(game.interact(position(game,'court')),null);
  assert.equal(saved.values.size,0);
  assert.equal(game.cancel(),null);
  game.start('trail',position(game,'pool'));
  assert.equal(game.status.hints,0);
  assert.equal(game.status.elapsed,0);
  assert.equal(game.status.step,0);
});

test('best results survive reopen, stay separate from existing stamps and reject worse open-tab writes',()=>{
  const saved=store();
  saved.values.set('campus-atlas.stamp.v1.arcade','1');
  const a=new Challenges(world(),()=>saved), b=new Challenges(world(),()=>saved);
  complete(a,'delivery',{elapsed:45,fullness:100});
  const best=a.status.best;
  complete(b,'delivery',{elapsed:60,fullness:80});
  assert.deepEqual(b.status.best,best);
  assert.deepEqual(JSON.parse(saved.values.get(PREFIX+'delivery')),best);
  complete(b,'trail',{elapsed:25,hints:2});
  assert.equal(b.status.best.stars,1);
  const reopen=new Challenges(world(),()=>saved);
  reopen.start('delivery',{x:0,z:0});
  assert.deepEqual(reopen.status.best,best);
  reopen.start('trail',{x:0,z:0});
  assert.equal(reopen.status.best.stars,1);
  assert.equal(saved.values.get('campus-atlas.stamp.v1.arcade'),'1');
  const snapshot=reopen.status.best;
  snapshot.stars=3;
  assert.equal(reopen.status.best.stars,1);
});

test('blocked, full and malformed storage keep challenges playable with honest save status',()=>{
  const fail=()=>{throw Error('storage unavailable');};
  for (const storage of [fail,()=>null,()=>({getItem:fail,setItem:fail}),()=>({getItem:()=>null,setItem:fail})]) {
    const game=new Challenges(world(),storage);
    assert.equal(complete(game,'trail').type,'complete');
    assert.equal(game.status.saved,false);
    assert.equal(game.status.best.stars,3);
    assert.equal(game.status.completed,3);
  }
  for (const raw of ['{broken','null','[]','1',JSON.stringify({mode:'trail',stars:99,score:1000,elapsed:0,fullness:100,hints:0}),
    JSON.stringify({mode:'delivery',stars:3,score:1000,elapsed:-1,fullness:100,hints:0})]) {
    const saved=store(new Map([[PREFIX+'trail',raw]]));
    const game=new Challenges(world(),()=>saved);
    game.start('trail',{x:0,z:0});
    assert.equal(game.status.best,null);
    assert.equal(complete(game,'trail').type,'complete');
    assert.equal(game.status.best.stars,3);
    assert.equal(game.status.saved,true);
  }
});
