"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../js/street");
const T = require("../js/track");
const P = require("../js/physics");
const {near} = require("./numeric");

function memoryStorage(raw = null) {
  let value = raw;
  return {
    writes: 0,
    getItem(key) { assert.equal(key,S.STORAGE_KEY); return value; },
    setItem(key, text) { assert.equal(key,S.STORAGE_KEY); this.writes++; value = text; }
  };
}
function runner(number = 1) {
  return {number, run:{state:"rolling",time:0}};
}
function finish(ball, time) { ball.run = {state:"finished",time}; }
function runCourse(layout, speed) {
  const world = new P.World(T.build(layout));
  assert.ok(world.spawn(speed));
  const ball = world.followBall;
  for (let i=0; i<20/P.DT && ball.run.state === "rolling"; i++) world.step();
  return {world,ball};
}

test("delivery unlocks only the next stop, and a session judges its one tracked launch exactly once", () => {
  const storage = memoryStorage(), store = new S.Store(storage), session = new S.Session(store);
  const first = S.MISSIONS[0], second = S.MISSIONS[1], layout = T.PRESETS[first.layout];
  assert.ok(session.unlocked(0));
  assert.equal(session.unlocked(1),false);
  assert.equal(session.select("delivery",second.id,T.PRESETS[second.layout]),false);
  assert.equal(session.mode,"free");
  assert.ok(session.select("delivery",first.id,layout));
  const a = runner(5), b = runner(6);
  assert.ok(session.launch(a,7,layout));
  assert.equal(session.launch(b,10,layout),false);
  assert.equal(session.select("delivery","missing",layout),false);
  assert.equal(session.select("delivery",second.id,T.PRESETS[second.layout]),false);
  assert.equal(session.update(),null);
  finish(b,5);
  assert.equal(session.update(),null,"an unrelated marble cannot complete this challenge");
  finish(a,7.2);
  const result = session.update();
  assert.equal(result.number,5);
  assert.equal(result.speed,7);
  assert.equal(result.stars,3);
  assert.equal(store.data.medals[first.id],3);
  const writes = storage.writes;
  assert.equal(session.update(),null);
  assert.equal(storage.writes,writes,"reading a completed attempt does not award or save it again");
  assert.ok(session.unlocked(1));
  assert.equal(session.unlocked(2),false);
  assert.ok(session.select("delivery",second.id,T.PRESETS[second.layout]));
});

test("delivery medals reward a completed run, its deadline and low launch effort without rewarding failures", () => {
  const mission = S.MISSIONS[0];
  const finished = time => ({state:"finished",time});
  assert.equal(S.evaluate("delivery",mission,finished(mission.deadline),mission.economy).stars,3);
  assert.equal(S.evaluate("delivery",mission,finished(mission.deadline),mission.economy+0.1).stars,2);
  assert.equal(S.evaluate("delivery",mission,finished(mission.deadline+0.01),mission.economy).stars,1);
  assert.equal(S.evaluate("delivery",mission,finished(1),mission.cap+0.1).stars,0);
  for (const state of ["rolling","off-track","timed-out","stalled"]) {
    assert.deepEqual(S.evaluate("delivery",mission,{state,time:1},7),{stars:0,delta:null});
  }
  for (const time of [NaN,Infinity,-1]) assert.equal(S.evaluate("delivery",mission,finished(time),7).stars,0);
  for (const speed of [NaN,Infinity,-0.1]) assert.equal(S.evaluate("delivery",mission,finished(1),speed).stars,0);
});

test("precision awards the same medal for early and late arrivals at each published tolerance", () => {
  const challenge = S.PRECISION[0];
  for (const [error,stars] of [[0,3],[0.10,3],[0.10001,2],[0.25,2],[0.25001,1],[0.5,1],[0.50001,0]]) {
    for (const sign of [-1,1]) {
      const result = S.evaluate("precision",challenge,{state:"finished",time:challenge.target+sign*error},7);
      assert.equal(result.stars,stars,`error ${sign*error}`);
      near(result.delta,sign*error);
    }
  }
  assert.equal(S.evaluate("precision",challenge,{state:"finished",time:challenge.target},challenge.cap+0.1).stars,0);
  assert.deepEqual(S.evaluate("precision",challenge,{state:"stalled",time:challenge.target},7),{stars:0,delta:null});
});

test("records keep a delivery's highest medal and a precision route's smallest absolute error", () => {
  const storage = memoryStorage(), store = new S.Store(storage);
  for (const stars of [2,1,3,0,2]) store.remember("delivery","market",{stars,delta:0});
  assert.equal(store.data.medals.market,3);
  store.remember("precision","tea",{stars:2,delta:-0.18});
  store.remember("precision","tea",{stars:1,delta:0.4});
  assert.deepEqual(store.data.precision.tea,{stars:2,error:0.18});
  store.remember("precision","tea",{stars:3,delta:0.05});
  store.remember("precision","tea",{stars:2,delta:-0.05});
  store.remember("precision","tea",{stars:0,delta:null});
  assert.deepEqual(store.data.precision.tea,{stars:3,error:0.05});
  const restored = new S.Store(storage);
  assert.equal(restored.data.medals.market,3);
  assert.deepEqual(restored.data.precision.tea,{stars:3,error:0.05});
});

test("changed track geometry, cancel and retry reset cannot award an old attempt", () => {
  const store = new S.Store(memoryStorage()), session = new S.Session(store);
  const mission = S.MISSIONS[0], layout = T.PRESETS[mission.layout];
  const changed = {...layout,height:layout.height+0.1};
  const reordered = {...layout,pieces:[...layout.pieces].reverse()};
  assert.notEqual(S.fingerprint(changed),S.fingerprint(layout));
  assert.notEqual(S.fingerprint(reordered),S.fingerprint(layout));
  assert.equal(S.fingerprint({...layout,name:"另一個名稱"}),S.fingerprint(layout));
  assert.ok(session.select("delivery",mission.id,layout));
  for (const other of [changed,reordered]) {
    const wrong = runner();
    assert.equal(session.launch(wrong,7,other),false);
    finish(wrong,7.2);
    assert.equal(session.update(),null);
  }
  const cancelled = runner();
  assert.ok(session.launch(cancelled,7,layout));
  session.cancel();
  finish(cancelled,7.2);
  assert.equal(session.update(),null);
  assert.equal(session.mode,"free");
  assert.deepEqual(store.data.medals,{});
  assert.ok(session.select("delivery",mission.id,layout));
  const reset = runner(2);
  assert.ok(session.launch(reset,7,layout));
  session.reset();
  finish(reset,7.2);
  assert.equal(session.update(),null);
  assert.deepEqual(store.data.medals,{});
  assert.equal(session.mode,"delivery");
  assert.ok(session.launch(runner(3),7,layout));
});

test("failed attempts remain actionable results without saving medals or unlocking a stop", () => {
  const storage = memoryStorage(), store = new S.Store(storage), session = new S.Session(store);
  const mission = S.MISSIONS[0], layout = T.PRESETS[mission.layout];
  session.select("delivery",mission.id,layout);
  for (const state of ["off-track","stalled","timed-out"]) {
    const ball = runner();
    assert.ok(session.launch(ball,7,layout));
    ball.run = {state,time:6.5};
    assert.deepEqual(session.update(),{stars:0,delta:null,state,time:6.5,speed:7,number:1});
    assert.equal(session.unlocked(1),false);
    assert.deepEqual(store.data.medals,{});
  }
  assert.equal(storage.writes,0);
});

test("a saved custom layout preserves piece order, uphill ramps, fractional height and a Cantonese name", () => {
  const storage = memoryStorage(), store = new S.Store(storage);
  const layout = {name:"九龍塘 / 放學飛橋",height:5.725,pieces:["rise","drive","jump","left","brake"]};
  store.data.tutorial = true;
  store.data.sound = true;
  assert.ok(store.saveLayout(layout));
  const restored = new S.Store(storage);
  assert.deepEqual(restored.layout(),layout);
  assert.equal(restored.data.tutorial,true);
  assert.equal(restored.data.sound,true);
  const copy = restored.layout();
  copy.pieces.pop();
  assert.deepEqual(restored.layout(),layout,"decoding a stored layout returns an independent copy");
});

test("invalid saved fields fall back independently while valid progress survives", () => {
  const data = S.safeData({
    layout:"LF1/4/SX/Bad track",
    medals:{market:3,lion:-1,kowloon:1.5,podium:9,unknown:3},
    precision:{tea:{stars:3,error:0.05},lemon:{stars:3,error:-1},toast:{stars:4,error:0.01},unknown:{stars:3,error:0}},
    tutorial:"true", sound:true
  });
  assert.equal(data.layout,null);
  assert.deepEqual(data.medals,{market:3});
  assert.deepEqual(data.precision,{tea:{stars:3,error:0.05}});
  assert.equal(data.tutorial,false);
  assert.equal(data.sound,true);
  for (const bad of [null,undefined,false,12,"text"]) {
    assert.equal(S.safeData(bad).layout,null);
    assert.deepEqual(S.safeData(bad).medals,{});
  }
});

test("corrupt or oversized saved JSON can recover on the next real save", () => {
  for (const raw of ["{broken", "x".repeat(12001)]) {
    const storage = memoryStorage(raw), store = new S.Store(storage);
    assert.equal(store.layout(),null);
    assert.equal(store.available,true,"bad content must not disable working browser storage");
    assert.ok(store.saveLayout(T.PRESETS.hairpin));
    const recovered = new S.Store(storage);
    assert.deepEqual(recovered.layout(),T.PRESETS.hairpin);
    assert.equal(recovered.available,true);
  }
});

test("disabled storage and a quota failure keep play, in-session progress and layout recovery usable", () => {
  const unavailable = [undefined,{getItem(){throw new Error("storage disabled");},setItem(){throw new Error("unexpected write");}}];
  for (const storage of unavailable) {
    const store = new S.Store(storage);
    assert.equal(store.available,false);
    assert.equal(store.saveLayout(T.PRESETS.podium),false);
    assert.deepEqual(store.layout(),T.PRESETS.podium);
    store.remember("delivery","market",{stars:3,delta:0});
    assert.equal(store.data.medals.market,3);
    assert.ok(new S.Session(store).unlocked(1));
  }
  let writes = 0;
  const quota = new S.Store({getItem(){return null;},setItem(){writes++;throw new Error("quota exceeded");}});
  assert.equal(quota.available,true);
  quota.remember("delivery","market",{stars:2,delta:0});
  assert.equal(quota.available,false);
  quota.remember("delivery","market",{stars:3,delta:0});
  assert.equal(quota.data.medals.market,3);
  assert.equal(writes,1,"failing persistence does not repeatedly throw during play");
});

test("all four delivery missions earn three stars on actual unmodified preset physics and unlock in order", () => {
  const store = new S.Store(memoryStorage()), session = new S.Session(store);
  const speeds = [7,5,9.5,10];
  for (const [index,mission] of S.MISSIONS.entries()) {
    const layout = T.PRESETS[mission.layout];
    assert.ok(session.unlocked(index));
    assert.ok(session.select("delivery",mission.id,layout));
    const world = new P.World(T.build(layout));
    assert.ok(world.spawn(speeds[index]));
    const ball = world.followBall;
    assert.ok(session.launch(ball,speeds[index],layout));
    for (let i=0; i<20/P.DT && ball.run.state === "rolling"; i++) world.step();
    assert.equal(ball.run.state,"finished",mission.id);
    assert.equal(world.completed,1);
    assert.ok(ball.run.split > 0 && ball.run.split < ball.run.time);
    assert.equal(session.update().stars,3,mission.id);
    assert.equal(store.data.medals[mission.id],3);
  }
  assert.equal(Object.values(store.data.medals).reduce((sum,n)=>sum+n,0),12);
});

test("all three precision routes have a physically achievable three-star arrival", () => {
  const store = new S.Store(memoryStorage()), session = new S.Session(store), speeds = [6,7,10];
  for (const [index,challenge] of S.PRECISION.entries()) {
    const layout = T.PRESETS[challenge.layout];
    assert.ok(session.select("precision",challenge.id,layout),"precision practice does not require delivery unlocks");
    const {ball} = runCourse(layout,speeds[index]);
    assert.equal(ball.run.state,"finished",challenge.id);
    assert.equal(S.evaluate("precision",challenge,ball.run,speeds[index]).stars,3,challenge.id);
    assert.ok(Math.abs(ball.run.time-challenge.target) <= 0.1);
  }
});
