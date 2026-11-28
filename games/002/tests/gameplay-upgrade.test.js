"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../src/game.js");
const A = require("../src/arena.js");
const Bots = require("../src/bots.js");
const Deck = require("../src/deck.js");
const Supply = require("../src/supply.js");
const {round,ticks,place,near} = require("./round.js");

function quiet(options={}) {
  const g=round(options);
  for (const a of g.actors) place(a,...A.homes[a.team][a.id%3]);
  place(g.actors[0],0,0);
  return g;
}
function volley(g,count=1) {
  const shooter=g.actors[3];
  place(shooter,3,0);
  g.shots=[];
  for (let i=0;i<count;i++) {
    shooter.fireCd=0;
    assert.ok(G.fire(g,shooter,-Math.PI/2));
    Object.assign(g.shots.at(-1),{x:0.8+i*0.05,z:0,vx:-20,vz:0});
  }
  G.step(g,{},0.05);
}

test("holding movement carries through the final fraction of a dash without a dead frame", () => {
  const g=quiet(), p=g.actors[0], total=10*G.RULES.step;
  G.step(g,{mx:1,dash:true});
  ticks(g,9,{mx:1});
  near(p.x,G.RULES.dashSpeed*G.RULES.dashTime+G.RULES.speed*(total-G.RULES.dashTime));
  assert.equal(p.dashLeft,0);
  assert.ok(p.speed<G.RULES.dashSpeed && p.speed>G.RULES.speed);
  G.step(g,{mx:1});
  near(p.speed,G.RULES.speed);
});

test("the final dash tick splits a fading supply boost and still slides safely along cover", () => {
  const g=quiet(), p=g.actors[0];
  Object.assign(p,{dashLeft:0.01,dashX:1,dashZ:0,boostLeft:0.025});
  G.step(g,{mx:1},0.05);
  near(p.x,0.01*G.RULES.dashSpeed+G.RULES.speed*(0.04+0.015*(Supply.RULES.speedFactor-1)));
  near(p.speed,p.x/0.05);
  const box=A.blocks[0], edge=box.x-box.w/2-A.radius;
  place(p,edge-0.1,box.z);
  Object.assign(p,{dashLeft:0.01,dashX:1,dashZ:0,boostLeft:0});
  G.step(g,{mz:1},0.05);
  near(p.x,edge);
  near(p.z,box.z+0.04*G.RULES.speed);
  assert.ok(A.walkable(p.x,p.z,A.radius-1e-6));
});

test("a crewmate settled on a station makes a small spacing correction instead of a full-speed jump", () => {
  const g=quiet({mode:"signal",bots:true}), [p,ally]=g.actors;
  place(ally,0,0); place(p,1.29,0);
  for (const a of g.actors) { a.fireCd=100; a.pulseCd=100; }
  const intent=Bots.intent(g,ally,G.RULES.step);
  assert.ok(intent.mx<0 && intent.pace>0 && intent.pace<0.05);
  G.step(g);
  assert.ok(ally.speed>0 && ally.speed<0.2);
  assert.ok(Math.hypot(ally.x,ally.z)<0.01);
});

test("one vane activation earns one crew-chain stamp even when it returns several volleys", () => {
  const g=quiet(), p=g.actors[0];
  assert.ok(G.raiseVane(g,p));
  volley(g,3);
  assert.equal(p.returns,3);
  assert.equal(g.chain.progress,1);
  volley(g,2);
  assert.equal(p.returns,5);
  assert.equal(g.chain.progress,1);
  p.vaneCd=0;
  assert.ok(G.raiseVane(g,p));
  volley(g);
  assert.equal(g.chain.progress,2);
  assert.equal(g.events.filter(e=>e.type==="chainProgress").length,2);
});

test("an actual return, focus assist and completed pass combine into one energy reward", () => {
  const g=quiet({mode:"relay"}), [p,ally,,foe]=g.actors;
  G.step(g);
  assert.equal(g.relay.carrier,0);
  G.raiseVane(g,p); volley(g,2);
  assert.equal(g.chain.progress,1);
  g.shots=[];
  G.focus(g,foe.id);
  assert.equal(g.chain.progress,1,"marking alone pays no stamp");
  G.hurt(g,ally,foe,100);
  assert.equal(p.assists,1);
  assert.equal(g.chain.progress,2);
  place(ally,2,0);
  assert.ok(G.passCore(g,p,Math.PI/2));
  assert.equal(g.chain.progress,2,"releasing a pass alone pays no stamp");
  ticks(g,10);
  assert.equal(p.completions,1);
  assert.deepEqual(g.chain,{progress:0,goal:3,rewards:1,lastAction:"pass"});
  assert.equal(g.deck.energy,Deck.RULES.initial+1);
  const award=g.events.find(e=>e.type==="chainReward");
  assert.deepEqual([award.action,award.energyGained,award.energy,award.atCap,award.source,award.team],
    ["pass",1,5,false,0,0]);
  assert.deepEqual([award.x,award.z],[p.x,p.z]);
  assert.ok(g.events.every((e,i)=>!i || e.id===g.events[i-1].id+1));
  const read=[];
  const last=G.eventsSince(g,0,e=>read.push(e.id));
  assert.equal(last,g.sequence);
  assert.equal(new Set(read).size,read.length);
});

test("a full energy bank still completes the chain without overfilling or hiding a delayed reward", () => {
  const g=quiet(), [p,ally]=g.actors;
  g.deck.energy=Deck.RULES.capacity;
  for (const foe of g.actors.slice(3)) {
    G.focus(g,foe.id);
    G.hurt(g,ally,foe,100);
  }
  assert.equal(g.chain.rewards,1);
  assert.equal(g.chain.progress,0);
  assert.equal(g.deck.energy,Deck.RULES.capacity);
  const award=g.events.find(e=>e.type==="chainReward");
  assert.equal(award.energyGained,0);
  assert.equal(award.atCap,true);
  G.playCard(g,0);
  assert.equal(g.deck.energy,Deck.RULES.capacity-Deck.cards.fork.cost);
  assert.equal(p.assists,3);
});

test("self KOs, missed passes and interceptions cannot farm crew-chain energy", () => {
  const g=quiet({mode:"relay"}), [p,ally,,foe]=g.actors;
  G.focus(g,foe.id); G.hurt(g,p,foe,100);
  assert.equal(g.chain.progress,0);
  G.step(g);
  assert.equal(g.relay.carrier,0);
  place(g.actors[4],2,0); place(ally,4,0);
  G.passCore(g,p,Math.PI/2); ticks(g,10);
  assert.equal(g.relay.carrier,4);
  assert.equal(g.chain.progress,0);
  const missed=quiet({mode:"relay"});
  G.step(missed);
  G.passCore(missed,missed.actors[0],Math.PI/2);
  ticks(missed,45);
  assert.equal(missed.relay.state,"dropped");
  assert.equal(missed.chain.progress,0);
});

test("chain progress pauses with the match, survives a knockout and resets on a new round", () => {
  const g=quiet(), [p,,,foe]=g.actors;
  G.raiseVane(g,p); volley(g);
  G.pause(g);
  const saved=JSON.stringify(g);
  ticks(g,20,{vane:true,fire:true});
  assert.equal(JSON.stringify(g),saved);
  G.pause(g);
  g.shots=[]; p.vaneLeft=0;
  G.hurt(g,foe,p,100);
  assert.equal(g.chain.progress,1);
  ticks(g,Math.round(G.RULES.respawnTime/G.RULES.step));
  assert.equal(g.chain.progress,1);
  assert.deepEqual(G.createMatch().chain,{progress:0,goal:3,rewards:0,lastAction:null});
});

test("a winning assist keeps the final knockout and end events last after rewarding the chain", () => {
  const g=quiet({target:3}), [p,ally]=g.actors;
  for (const foe of g.actors.slice(3)) {
    G.focus(g,foe.id); G.hurt(g,ally,foe,100);
  }
  assert.equal(g.winner,0);
  assert.equal(g.chain.rewards,1);
  assert.deepEqual(g.events.slice(-3).map(e=>e.type),["chainReward","ko","end"]);
  assert.equal(p.assists,3);
});
