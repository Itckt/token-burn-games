"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const F=require("../src/courier.js");
const D=require("../src/district.js");
const Art=require("../src/art.js");
const Site=require("../src/site-data.js");
const Game=require("../src/game.js");
const Bots=require("../src/bots.js");
const raw=require("../data/osm-western-source.json");
const {near}=require("./round.js");
const nodes=new Map(raw.elements.filter(f=>f.type==="node").map(f=>[f.id,f]));
const ways=new Map(raw.elements.filter(f=>f.type==="way").map(f=>[f.id,f]));

test("the postal route follows a connected sequence of directed source ways in local metres",()=>{
  const r=Math.PI/180;
  let distance=0,last;
  for (const id of F.wayIds) {
    const way=ways.get(id);
    assert.equal(way.tags.oneway,"yes");
    if (last) assert.equal(last,way.nodes[0],"ways meet on the same OSM node");
    const segments=F.segments.filter(s=>s.road.osmId===id);
    assert.equal(segments.length,way.nodes.length-1);
    for (const [i,s] of segments.entries()) {
      const a=nodes.get(way.nodes[i]),b=nodes.get(way.nodes[i+1]);
      const h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;
      distance+=12742017.6*Math.asin(Math.sqrt(h));
      const [lon,lat]=Site.geographic(F.position((s.start+s.end)/2));
      near(lon,(a.lon+b.lon)/2,1e-9);near(lat,(a.lat+b.lat)/2,1e-9);
      near(s.end,distance,.01);
    }
    last=way.nodes.at(-1);
  }
  assert.equal(Math.round(F.finish),840);
  assert.ok(F.finish<F.length);
  assert.deepEqual(F.position(-1),F.position(0));
  assert.deepEqual(F.position(F.length+200),F.position(F.length));
});

test("signed stop positions, traffic controls and facility anchors resolve to the supplied extract",()=>{
  assert.deepEqual(F.stops.map(s=>s.source),["way/557673787","node/6195914153","way/343405532"]);
  for (const [i,stop] of F.stops.entries()) {
    if (i) assert.ok(stop.at>F.stops[i-1].at);
    const p=F.position(stop.at),side=F.position(stop.at,stop.side*F.lane);
    near(Math.hypot(p.x-side.x,p.z-side.z),F.lane,1e-8);
    if (stop.source.startsWith("way")) {
      const f=Site.landmarks.find(f=>f.id===stop.source);
      assert.deepEqual(stop.anchor,f.labelPosition);
      const source=Site.localMetres(stop.anchor), lateral=(source.x-p.x)*(-Math.cos(p.yaw))+(source.z-p.z)*Math.sin(p.yaw);
      assert.equal(Math.sign(lateral),stop.side);
      assert.ok(Math.hypot(source.x-p.x,source.z-p.z)<38);
    } else {
      const node=nodes.get(6195914153);
      assert.deepEqual(stop.anchor,[node.lon,node.lat]);
      near(Math.hypot(p.x-Site.localMetres(stop.anchor).x,p.z-Site.localMetres(stop.anchor).z),0,1e-7);
    }
  }
  for (const [id,lon,lat,ref] of D.crossings) {
    const n=nodes.get(id);
    assert.deepEqual([lon,lat,ref],[n.lon,n.lat,n.tags.ref]);
    assert.ok(n.tags.highway==="traffic_signals" || n.tags.railway==="level_crossing");
  }
});

test("district streets retain shared junctions and simplify within 65 centimetres",()=>{
  const uses=new Map();
  for (const r of Site.roads) for (const p of r.local) uses.set(p.join(","),(uses.get(p.join(","))||0)+1);
  function segmentDistance(p,a,b) {
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);
  }
  assert.equal(D.roads.length,64);
  let original=0,kept=0;
  for (const {feature,points} of D.roads) {
    const metres=points.map(p=>p.map(x=>x*Site.metresPerUnit));
    original+=feature.local.length;kept+=points.length;
    assert.deepEqual(metres[0],feature.local[0]);assert.deepEqual(metres.at(-1),feature.local.at(-1));
    for (const p of feature.local) {
      const gap=Math.min(...metres.slice(1).map((b,i)=>segmentDistance(p,metres[i],b)));
      assert.ok(gap<=.650001);
      if (uses.get(p.join(","))>1) assert.ok(metres.some(q=>q[0]===p[0] && q[1]===p[1]));
    }
  }
  assert.ok(kept<original*.70);
});

test("all three building footprints reach the GPU geometry at the documented scale and height",()=>{
  const world=D.world(),vertices=new Set();
  function key(x,y,z) { return [x,y,z].map(v=>Math.round(v*1000)).join(","); }
  for (let i=0;i<world.length;i+=10) vertices.add(key(world[i],world[i+1],world[i+2]));
  for (const f of Site.landmarks.filter(f=>f.tags.building)) {
    const top=f.kind==="pool-building" ? 2.15 : D.heightMetres(f)/Site.metresPerUnit;
    for (const [x,z] of f.local) assert.ok(vertices.has(key(Math.fround(x/2),Math.fround(top),Math.fround(z/2))),f.id);
  }
  const office=Site.landmarks.find(f=>f.kind==="port-office");
  const pool=Site.landmarks.find(f=>f.kind==="pool-building"), plaque=Art.realScene.labels.find(p=>p.id===pool.id);
  assert.deepEqual([plaque.x,plaque.z],pool.labelLocal.map(v=>v/Site.metresPerUnit));
  assert.equal(ways.get(office.osmId).tags["building:levels"],"1");
  assert.equal(D.heightMetres(office),3.5);
  assert.equal(D.heightMetres({tags:{height:"17.5","building:levels":"2"}}),17.5);
  assert.ok(world.length/30<16000);
  for (const mesh of [world,D.drone(),D.gate(true),D.gate(false)]) {
    assert.ok(mesh.length>0 && mesh.length%30===0 && mesh.every(Number.isFinite));
  }
});

test("charge is spent only while boosting and a swept ring crossing recharges its own lane once",()=>{
  const r=F.create(),ring=F.rings[0];
  r.charge=1;r.distance=ring.at-.03;
  r.offset=ring.side*F.lane;r.side=ring.side;
  F.step(r,{boost:true},.05);
  assert.equal(r.caught,1);assert.equal(r.ringIndex,1);near(r.charge,3.95,1e-8);
  assert.equal(r.notice.gain,3);
  F.step(r,{boost:true,brake:true},.05);
  near(r.charge,3.95,1e-8);assert.equal(r.boosting,false);assert.equal(r.caught,1);
  const miss=F.create();
  miss.distance=ring.at-.03;miss.charge=.005;
  F.step(miss,{side:-ring.side,boost:true},.05);
  assert.equal(miss.ringIndex,1);assert.equal(miss.caught,0);assert.equal(miss.notice.kind,"bypass");
  assert.equal(miss.charge,0);
  F.step(miss,{boost:true},.05);assert.equal(miss.boosting,false);
  const almostFull=F.create();
  Object.assign(almostFull,{charge:5.75,distance:ring.at-.03,offset:ring.side*F.lane,side:ring.side});
  F.step(almostFull);assert.equal(almostFull.charge,F.capacity);assert.equal(almostFull.notice.gain,.25);
});

test("handoffs require the signed lane and the selected shift's distance window",()=>{
  const stop=F.stops[0];
  for (const [shift,accepted] of [["regular",true],["express",false]]) {
    const r=F.create(shift);r.distance=stop.at-7;r.side=stop.side;r.offset=stop.side*F.lane;
    F.step(r,{post:true});assert.equal(r.slips.length,Number(accepted));
    assert.equal(r.notice.kind,accepted ? "posted" : "early");
  }
  const r=F.create();
  r.distance=stop.at-.1;r.charge=0;r.side=-stop.side;r.offset=-stop.side*F.lane;
  F.step(r,{post:true});assert.equal(r.notice.kind,"lane");assert.equal(r.slips.length,0);
  r.side=stop.side;r.offset=stop.side*F.lane;
  F.step(r,{post:true});assert.equal(r.slips[0].grade,"clean");assert.equal(r.charge,2);
  F.step(r,{post:true});assert.equal(r.slips.length,1);
});

test("an overshoot can be recovered in place and costs time on the clock",()=>{
  const r=F.create("express"),stop=F.stops[0];
  r.distance=stop.at+F.shifts.express.window-.05;
  F.step(r,{});assert.equal(r.waiting,true);assert.equal(r.speed,0);
  const at=r.distance,t=r.elapsed,charge=r.charge;
  for (let i=0;i<45;i++) F.step(r,{boost:true,side:stop.side});
  assert.equal(r.distance,at);assert.equal(r.charge,charge);assert.ok(r.elapsed>t+.7);
  F.step(r,{post:true});assert.equal(r.slips[0].grade,"recovered");assert.equal(r.waiting,false);
  F.step(r,{});assert.ok(r.distance>at);
});

test("the last handoff can win at the horn and an expired manifest is immutable to further inputs",()=>{
  for (const post of [true,false]) {
    const r=F.create("express"),stop=F.stops[2];
    r.slips=[{time:12,grade:"posted"},{time:38,grade:"clean"}];
    r.elapsed=r.limit-.005;r.distance=stop.at-.01;r.side=stop.side;r.offset=stop.side*F.lane;
    F.step(r,{post},.1);near(r.elapsed,r.limit,1e-9);
    assert.equal(r.phase,post ? "delivered" : "expired");assert.equal(r.slips.length,post ? 3 : 2);
    const state=JSON.stringify(r);
    F.step(r,{post:true,boost:true,side:1});assert.equal(JSON.stringify(r),state);
  }
});

test("a regular shift can be flown at cruise and expert timing rewards routing through charge rings",()=>{
  function fly(shift,boost) {
    const r=F.create(shift);
    for (let i=0;i<6000 && r.phase==="flying";i++) {
      const stop=F.stops[r.slips.length],ring=F.rings[r.ringIndex],next=ring?.at<stop.at ? ring : stop;
      F.step(r,{side:next.side,boost,post:Math.abs(r.distance-stop.at)<.35});
    }
    return r;
  }
  const cruise=fly("regular",false),late=fly("express",false),fast=fly("express",true);
  assert.equal(cruise.phase,"delivered");assert.equal(late.phase,"expired");
  assert.equal(fast.phase,"delivered");assert.ok(fast.elapsed<late.limit-2);
  assert.equal(fast.caught,F.rings.length);assert.deepEqual(fast.slips.map(s=>s.grade),["clean","clean","clean"]);
});

test("rival skill changes tracking and firing cadence while crewmates and the default retain standard handling",()=>{
  const sample=(difficulty,id)=>{
    const g=Game.createMatch({seed:17,difficulty});Game.start(g);
    const a=g.actors[id],first=Bots.intent(g,a,1/60);
    assert.ok(first);Game.fire(g,a);
    return [a.think,Math.abs(a.spread),a.fireCd];
  };
  const friendly=sample("friendly",3),standard=sample("standard",3),expert=sample("expert",3);
  for (let i=0;i<3;i++) assert.ok(friendly[i]>standard[i] && standard[i]>expert[i]);
  assert.deepEqual(sample("friendly",1),sample("expert",1));
  assert.deepEqual(sample(undefined,3),standard);
  assert.equal(Game.createMatch({difficulty:"unknown"}).difficulty,"standard");
});
