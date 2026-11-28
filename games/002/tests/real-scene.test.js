"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {boot}=require("./offline-page.js");
const Art=require("../src/art.js");
const Site=require("../src/site-data.js");
const Environment=require("../src/environment.js");

const location={latitude:Site.origin[1],longitude:Site.origin[0],axisBearing:Site.axisBearing};
const distanceToSegment=(p,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],length=dx*dx+dz*dz;
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(length||1)));
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);
};

test("rendered streets retain the offline map's coordinates, scale, lanes and geographic bearing",()=>{
  assert.equal(Art.realScene.axisBearing,Site.axisBearing);
  assert.equal(Art.realScene.metresPerUnit,2);
  assert.ok(Art.realScene.roads.length>20);
  for (const road of Art.realScene.roads) {
    const source=Site.roads.find(r=>r.id===road.sourceId);
    assert.ok(source,"every rendered road has a source feature");
    assert.equal(road.width,road.lanes*3.25/Site.metresPerUnit);
    const points=source.local.map(([x,z])=>[x/Site.metresPerUnit,z/Site.metresPerUnit]);
    for (const point of road.points) {
      const distance=Math.min(...points.slice(1).map((p,i)=>distanceToSegment(point,points[i],p)));
      assert.ok(distance<1e-5,"view cropping never moves a road off its surveyed polyline");
    }
  }
  const road=Art.realScene.labels.find(r=>r.en==="Shing Sai Road");
  const source=Site.roadLabels.find(r=>r.name==="Shing Sai Road");
  assert.equal(road.x,source.local[0]/2);
  assert.equal(road.z,source.local[1]/2);
  assert.ok(road.z<-20,"the real road stays landward, beyond the game close-up");
  for (const prop of Art.realScene.props) assert.ok(Math.abs(prop.x)>15 || Math.abs(prop.z)>9,"scenery stays off the symmetric playfield");
});

test("environment changes reuse meshes, preserve one live shadow and ignore equivalent presets",()=>{
  const p=boot(),view=p.views[0],gl=view.gl;
  const noon=Environment.getPreset("nov-noon",location),golden=Environment.getPreset("nov-golden",location);
  const meshes=gl.staticUploads,initialTextures=gl.textures.length,initialPrograms=gl.programs.length;
  assert.equal(view.setEnvironment(noon),false);
  assert.equal(gl.textures.length,initialTextures);
  assert.equal(gl.programs.length,initialPrograms);
  const oldMap=view.map;
  assert.equal(view.setEnvironment(golden),true);
  assert.equal(oldMap.tex.deleted,true);
  assert.equal(gl.textures.filter(t=>!t.deleted).length,1);
  assert.ok(view.environment.sunDirection[1]<.25);
  const light=view.light,map=view.map;
  const tint={render:{...golden.render,waterDeep:[.1,.2,.3]}};
  assert.equal(view.setEnvironment(tint),true);
  assert.equal(view.light,light);
  assert.equal(view.map,map,"colour-only edits do not rebuild the shadow");
  for (let i=0;i<4;i++) view.setEnvironment(i%2 ? golden : noon);
  p.frame();
  assert.equal(gl.staticUploads,meshes);
  assert.equal(gl.textures.filter(t=>!t.deleted).length,1);
});

test("a failed shadow replacement cleans its texture and leaves the old complete lighting state usable",()=>{
  const p=boot(),view=p.views[0],gl=view.gl;
  const old={map:view.map,light:view.light,environment:view.environment,key:view.environmentKey};
  gl.options.failCompile=true;
  assert.throws(()=>view.setEnvironment(Environment.getPreset("nov-golden",location)),/shader compile error/);
  gl.options.failCompile=false;
  assert.equal(view.map,old.map);
  assert.equal(view.light,old.light);
  assert.equal(view.environment,old.environment);
  assert.equal(view.environmentKey,old.key);
  assert.equal(old.map.tex.deleted,undefined);
  assert.equal(gl.textures.filter(t=>!t.deleted).length,1);
  assert.equal(gl.programs.at(-1).deleted,true,"a failed optional shadow shader cannot leak its program");
  assert.equal(gl.fb,null);
  assert.throws(()=>view.setEnvironment({render:{sunDirection:[NaN,1,0]}}),/Invalid environment/);
  assert.equal(view.map,old.map);
  p.frame();
  assert.ok(gl.draws>0,"rendering can continue after a failed optional environment change");
});

test("the optional geographic overview fits the pool footprint and restores the unchanged match camera",()=>{
  const p=boot({width:1363,height:750}),view=p.views[0],normal=Array.from(view.vp),uploads=view.gl.staticUploads;
  assert.equal(view.sceneOverview,false);
  assert.equal(view.setSceneOverview(true),true);
  const pool=Site.landmarks.find(f=>f.kind==="pool-building");
  for (const [x,z] of pool.local) {
    const point=view.locate(x/2,4,z/2);
    assert.ok(point.x>5 && point.x<view.width-5 && point.y>5 && point.y<view.height-5,"complete roof outline fits the overview");
  }
  const road=view.locate(2,.1,-23.5),arena=view.locate(0,0,0);
  assert.ok(road.y>0 && road.y<view.height && arena.y>0 && arena.y<view.height);
  assert.equal(view.setSceneOverview(true),false);
  assert.equal(view.setSceneOverview(false),true);
  assert.deepEqual(Array.from(view.vp),normal);
  assert.equal(view.gl.staticUploads,uploads);
});

test("easterly-wind wave features advect west in actual render uniforms and stop under reduced motion",()=>{
  const p=boot(),view=p.views[0],gl=view.gl,writes=[];
  const original=gl.uniform3fv;
  gl.uniform3fv=function(location,value) {
    if (location.name==="uWaterOffset") writes.push(Array.from(value));
    return original.call(this,location,value);
  };
  p.key("Enter");
  const match=p.matches.at(-1),effects=p.api.effects.create();
  view.clock=0;
  view.render(match,effects,0,null,null);
  view.render(match,effects,2,null,null);
  const [first,second]=writes.slice(-2),shift=[second[0]-first[0],second[2]-first[2]];
  const flow=[view.environment.windDirection[0],view.environment.windDirection[2]];
  assert.ok(shift[0]*flow[0]+shift[1]*flow[1]>.1,"the field travels toward the wind's flow-to vector");
  const start=Site.geographic(0,0),end=Site.geographic(shift[0]*Site.metresPerUnit,shift[1]*Site.metresPerUnit);
  assert.ok(end[0]<start[0],"an easterly moves a feature west in geographic longitude");
  assert.ok(Math.abs(end[1]-start[1])<1e-8,"an easterly does not invent a north-south drift");
  // Any static wave texture sampled in this translating coordinate field has
  // this invariant. Use two frequencies to distinguish forward/backward phase.
  const pattern=(point,offset)=>{
    const x=point[0]-offset[0],z=point[1]-offset[2];
    const along=x*flow[0]+z*flow[1],across=x*flow[1]-z*flow[0];
    return Math.cos(along*5.7+Math.sin(across*1.07)*.73)+Math.sin(along*2.37+across*.49)*.2;
  };
  const anchor=[2.3,23.1],moved=[anchor[0]+shift[0],anchor[1]+shift[1]],opposite=[anchor[0]-shift[0],anchor[1]-shift[1]];
  assert.ok(Math.abs(pattern(anchor,first)-pattern(moved,second))<1e-10,"the same feature retains its phase after moving west");
  assert.ok(Math.abs(pattern(anchor,first)-pattern(opposite,second))>.05,"eastward movement does not track that feature");
  view.reducedMotion=true;
  view.render(match,effects,3,null,null);
  assert.deepEqual(writes.at(-1),second);
});
