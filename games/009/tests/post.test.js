"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const D = require("../js/district");
const Post = require("../js/post");
const P = require("../js/physics");
const T = require("../js/track");
const Street = require("../js/street");

const snapshot = name => JSON.parse(fs.readFileSync(path.join(__dirname,"../data",name),"utf8"));

test("WGS84 street and building vertices match the native metre grid throughout the supplied excerpt", () => {
  assert.throws(()=>D.localMetres(22.33,114.16),RangeError);
  const native=snapshot("ssp-native.json");
  for (const [name,field] of [["roads","paths"],["buildings","rings"]]) {
    const byId=new Map(native[name].map(f=>[f.attributes.OBJECTID,f.geometry[field].flat()]));
    for (const feature of snapshot("ssp-"+name+".geojson").features) {
      const xy=byId.get(feature.properties.OBJECTID);
      const pairs=name==="roads" ? feature.geometry.coordinates : feature.geometry.coordinates.flat();
      for (const ll of pairs) {
        const [east,north]=D.localMetres(...ll);
        assert.ok(xy.some(p=>Math.hypot(p[0]-D.DATA.origin[0]-east,p[1]-D.DATA.origin[1]-north)<0.12));
      }
    }
  }
  const addresses=snapshot("ssp-landmarks.json");
  for (const [id,key] of [["pei-ho-market","alsMarket"],["golden-computers","alsGolden"]]) {
    const geo=addresses[key].SuggestedAddress[0].Address.PremisesAddress.GeospatialInformation;
    const point=D.DATA.landmarks.find(b=>b.id===id);
    assert.deepEqual(point.lonLat,[Number(geo.Longitude),Number(geo.Latitude)]);
    const [east,north]=D.localMetres(...point.lonLat);
    assert.ok(Math.hypot(east+D.DATA.origin[0]-point.xy[0],north+D.DATA.origin[1]-point.xy[1])<0.5);
  }
});

test("all eight postal stops snap to their surveyed junction or landmark, in playable order", () => {
  for (const def of D.ROUTES) {
    const r=D.route(def.id), line=D.routeLine(def);
    assert.equal(r.checkpoints.length,4);
    assert.deepEqual(r.course.sections.flatMap(s=>s.postGates || []),r.checkpoints);
    assert.ok(r.course.path.length<100);
    const dense=r.course.sections.reduce((sum,s)=>sum+s.samples.length,0);
    const visual=r.course.sections.reduce((sum,s)=>sum+s.renderDecks[0].length,0);
    assert.ok(visual<dense/4,"straight rendering does not duplicate the fine collision grid");
    for (const gate of r.checkpoints) {
      const xy=gate.landmark ? D.DATA.landmarks.find(p=>p.id===gate.landmark).xy : line.junctions[gate.junction];
      const at=D.distanceOnPath(r.course.path,D.toWorld(xy))*r.metresPerUnit;
      assert.ok(Math.abs(at-gate.metres)<0.5);
      assert.ok(Math.abs(D.distanceOnPath(r.course.path,gate.frame.p)*r.metresPerUnit-gate.metres)<1e-7);
      assert.ok(gate.metres>r.windowMetres && gate.metres<r.playableMetres-r.windowMetres);
      if (gate.index) assert.ok(gate.metres-r.checkpoints[gate.index-1].metres>r.windowMetres*3);
    }
  }
});

function straightRun() {
  const route={metresPerUnit:1,windowMetres:14,bullseyeMetres:4,
    course:{path:[{p:[0,0,0],s:0},{p:[250,0,0],s:250}]},
    checkpoints:[40,100,160,220].map((metres,index)=>({metres,index}))};
  const ball={p:[0,1,0],run:{state:"rolling",time:0}};
  const run=new Post.Run(route,ball);
  return {ball,run,move(x){ball.p[0]=x; run.update();}};
}

test("one press per armed stop with inclusive green and gold edges and early and late misses", () => {
  for (const [distance,expected] of [[-28.01,null],[-28,"early"],[-14.01,"early"],[-14,"stamped"],
    [-4.01,"stamped"],[-4,"perfect"],[0,"perfect"],[4,"perfect"],[4.01,"stamped"],[14,"stamped"]]) {
    const {run,move}=straightRun(); move(40+distance);
    assert.equal(run.stamp()?.kind ?? null,expected);
    assert.equal(run.score,Post.POINTS[expected] || 0);
    const again=run.stamp();
    if (expected) assert.equal(again,null,"the same position cannot stamp the next street");
  }
  const {run,move}=straightRun();
  move(54.01);
  assert.equal(run.marks[0].kind,"missed");
  move(40);
  assert.equal(run.stamp(),null,"backtracking cannot reclaim a stamp");
  move(240);
  assert.equal(run.marks.length,4,"a skipped update can pass several windows");
  assert.equal(run.stamp(),null);
});

test("each route can deliver four perfect stamps using actual physics at different presentation rates", () => {
  for (const def of D.ROUTES) {
    const r=D.route(def.id), world=new P.World(r.course);
    world.spawn(def.speed,0);
    const run=new Post.Run(r,world.timing.latest);
    let frames=0,terminations=0;
    while (world.hasWork && frames++<5000) {
      world.advance(def.id==="apliu" ? 1/30 : 1/55,def.id==="apliu" ? 1 : 0.5);
      if (run.update()) terminations++;
      if (run.next && Math.abs(run.remaining)<r.bullseyeMetres) assert.equal(run.stamp().kind,"perfect");
    }
    assert.equal(world.completed,1); assert.equal(terminations,1);
    assert.equal(run.delivered,true); assert.equal(run.score,400);
    assert.deepEqual(run.marks.map(m=>m.gate.index),[0,1,2,3]);
    assert.equal(run.stamp(),null);
    assert.ok(world.timing.lastReplay.split>0);
  }
});

test("delivery requires three stamps and a physics finish; scores survive a reload without touching workshop saves", () => {
  for (const [hits,state,delivered] of [[2,"finished",false],[3,"finished",true],[4,"off-track",false]]) {
    const {ball,run,move}=straightRun();
    for (let i=0;i<hits;i++) { move(run.next.metres); run.stamp(); }
    ball.run.state=state; assert.equal(run.update(),true);
    assert.equal(run.delivered,delivered);
    assert.equal(run.update(),false);
  }
  let raw=JSON.stringify({tutorial:true,medals:{market:2},postBest:{fukwa:401,bogus:200}});
  const storage={getItem:()=>raw,setItem:(key,value)=>{assert.equal(key,Street.STORAGE_KEY);raw=value;}};
  const store=new Street.Store(storage);
  assert.deepEqual(store.data.postBest,{});
  store.saveLayout(T.PRESETS.hairpin);
  assert.equal(store.recordPost("apliu",360),true);
  for (const [id,score] of [["apliu",240],["apliu",360],["fukwa",-1],["other",200],["fukwa",undefined]]) {
    assert.equal(store.recordPost(id,score),false);
  }
  const loaded=new Street.Store(storage);
  assert.deepEqual(loaded.data.postBest,{apliu:360});
  assert.deepEqual(loaded.layout(),T.PRESETS.hairpin);
  assert.equal(loaded.data.medals.market,2); assert.equal(loaded.data.tutorial,true);
});
