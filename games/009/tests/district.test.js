"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path");
const D=require("../js/district"), T=require("../js/track"), M=require("../js/math"), P=require("../js/physics");
const near=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} ≠ ${expected}`);

test("packaged source data and offline JS agree, with explicit measured heights and fallback flags",()=>{
  const native=JSON.parse(fs.readFileSync(path.join(__dirname,"../data/ssp-native.json"),"utf8"));
  assert.equal(native.crs,"EPSG:2326");
  assert.equal(D.DATA.roads.length,55);
  assert.equal(D.DATA.buildings.length,498);
  assert.equal(new Set(D.DATA.buildings.map(b=>b.id)).size,D.DATA.buildings.length);
  assert.equal(D.DATA.buildings.filter(b=>b.heightFallback).length,2);
  for(const b of D.DATA.buildings){
    const source=native.buildings.find(f=>f.attributes.OBJECTID===b.objectId);
    assert.ok(source,"source OBJECTID exists");
    assert.ok(Number.isFinite(b.baseHeight));assert.ok(b.topHeight>b.baseHeight);assert.ok(b.heightSource);
    if(!b.heightFallback){near(b.baseHeight,source.attributes.BaseHeight);near(b.topHeight,source.attributes.TopHeight);}
    else assert.equal(source.attributes.TopHeight,null);
    assert.equal(b.rings.length,source.geometry.rings.length);
    for(let r=0;r<b.rings.length;r++){
      assert.equal(b.rings[r].length,source.geometry.rings[r].length);
      for(let i=0;i<b.rings[r].length;i++)for(let k=0;k<2;k++)near(b.rings[r][i][k],source.geometry.rings[r][i][k],0.000011);
    }
  }
  const roads=JSON.parse(fs.readFileSync(path.join(__dirname,"../data/ssp-roads.geojson"),"utf8"));
  assert.equal(roads.features.length,54,"one clipped display path must not be advertised as an extra source road");
});

test("HK1980 projection preserves east/north direction and uniform horizontal/vertical metre scale",()=>{
  assert.deepEqual(D.toWorld(D.DATA.origin),[0,0,-0]);
  const east=[D.DATA.origin[0]+100,D.DATA.origin[1]], north=[D.DATA.origin[0],D.DATA.origin[1]+100];
  near(D.toWorld(east)[0],25); near(D.toWorld(north)[2],-25);
  near(D.toWorld(D.DATA.origin,D.DATA.groundDatum+100)[1],25);
  for(const source of D.DATA.landmarks){
    const out=D.toSurvey(D.toWorld(source.xy,47.3));near(out[0],source.xy[0]);near(out[1],source.xy[1]);near(out[2],47.3);
  }
  const scene=D.scene(), tower=scene.buildings.find(b=>b.baseHeight===16.8&&b.topHeight===44.4);
  assert.ok(tower,"Golden Centre upper tower should retain its podium offset");
  near(tower.base,(16.8-4)/4);near(tower.height,(44.4-16.8)/4);
  assert.throws(()=>D.toWorld([NaN,1]),TypeError);
  assert.throws(()=>D.scene({...D.DATA,crs:"EPSG:4326"}),TypeError);
});

test("both routes use contiguous identified source segments and distinguish street distance from rounded track",()=>{
  const expected={apliu:467.8394101116,fukwa:437.7431275181};
  for(const def of D.ROUTES){
    const route=D.route(def.id), line=D.routeLine(def);
    near(route.distanceMetres,expected[def.id],1e-7);
    assert.equal(route.sourceIds.length,5);
    assert.ok(route.playableMetres<route.distanceMetres);
    assert.ok(route.playableMetres>route.distanceMetres*0.96);
    for(let i=0;i<2;i++){
      const end=i?route.course.sections.at(-1).samples.at(-1):route.course.sections[0].samples[0];
      const xy=D.toSurvey(end.p), source=i?line.points.at(-1):line.points[0];
      near(xy[0],source[0]);near(xy[1],source[1]);
    }
  }
  assert.throws(()=>D.routeLine({segments:[[1810264457,false],[1810264431,false]]}),/Disconnected/);
  assert.throws(()=>D.route("invented"),/Unknown/);
});

test("geographic course joins, gates, and banked frames remain finite, continuous and orthonormal",()=>{
  for(const def of D.ROUTES){
    const course=D.route(def.id).course;
    assert.equal(course.sections[0].type,"launch");assert.equal(course.sections.at(-1).type,"finish");
    let previous=null,total=0;
    for(const section of course.sections){
      near(section.startDistance,total);total+=section.length;
      if(previous) near(M.length(M.sub(previous.p,section.samples[0].p)),0);
      assert.equal(section.decks.length,1);
      for(const f of section.samples){
        for(const p of [f.p,f.t,f.n,f.b]) assert.ok(p.every(Number.isFinite));
        near(M.length(f.t),1);near(M.length(f.n),1);near(M.length(f.b),1);
        near(M.dot(f.t,f.n),0);near(M.dot(f.t,f.b),0);near(M.dot(f.n,f.b),0);
      }
      previous=section.samples.at(-1);
    }
    near(total,course.length);
    assert.ok(course.landmarks.length>=4);
    assert.ok(course.sections.some(s=>s.split));
  }
});

test("rounded routes and both channel edges clear source building footprints at the rail's elevation",()=>{
  for(const def of D.ROUTES)for(const section of D.route(def.id).course.sections)for(const frame of section.samples){
    for(const side of [-1.045,0,1.045]){
      const xy=D.toSurvey(T.point(frame,0,0,side));
      for(const b of D.DATA.buildings){
        if(b.baseHeight<xy[2]&&b.topHeight>xy[2]) assert.equal(D.inside(xy,b.rings[0]),false,`${def.id} intersects ${b.id}`);
      }
    }
  }
});

test("both recommended launch speeds complete actual geographic physics with a valid split and replay",()=>{
  for(const def of D.ROUTES){
    const world=new P.World(D.route(def.id).course);
    world.spawn(def.speed,0);
    while(world.hasWork)world.step();
    assert.equal(world.completed,1,def.id);
    const replay=world.timing.lastReplay;
    assert.equal(replay.state,"finished");
    assert.ok(replay.time>20&&replay.time<35,def.id+" is calibrated for a manageable run");
    assert.ok(replay.split>0&&replay.split<replay.time);
    assert.ok(replay.path.length>10);
  }
});

test("gentle source curves retain intermediate vertices instead of silently replacing a street with a chord",()=>{
  const points=Array.from({length:15},(_,i)=>[i*2,0,0.002*i*i]);
  const samples=D.roundedPath(points);
  for(const p of points) assert.ok(samples.some(s=>Math.hypot(s.p[0]-p[0],s.p[2]-p[2])<1e-8));
});
