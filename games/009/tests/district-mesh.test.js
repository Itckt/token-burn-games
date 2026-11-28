"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../js/district-mesh");
const M = require("../js/math");
const {near} = require("./numeric");

const rectangle=(x,z,w,h)=>[[x,0,z],[x+w,0,z],[x+w,0,z+h],[x,0,z+h]];
function scene(buildings=[]) {
  return {id:"fixture",metresPerUnit:8,bounds:{min:[-4,0,-4],max:[12,8,12]},
    roads:[{id:"street",name:"Example Street",points:[[-4,0,-1],[4,0,-1],[12,0,2]],width:1.2}],
    buildings,landmarks:[{id:"station",p:[-2,0,-0.25],kind:"mtr"}]};
}
function roofArea(built,height) {
  let result=0;
  for (const mesh of built.chunks) {
    const v=mesh.vertices;
    for (let i=0; i<mesh.indices.length; i+=3) {
      const vertices=Array.from(mesh.indices.subarray(i,i+3),index=>Array.from(v.subarray(index*9,index*9+9)));
      if (!vertices.every(p=>Math.abs(p[1]-height)<1e-6 && p[4]>0.999)) continue;
      result+=Math.abs(D.area(vertices));
    }
  }
  return result;
}

test("concave footprint roofs cover the source outline exactly in either winding", () => {
  const polygon=[[0,0,0],[4,0,0],[4,0,1],[1,0,1],[1,0,3],[0,0,3],[0,0,0]];
  for (const outline of [polygon,polygon.slice().reverse()]) {
    const triangles=D.triangulate(outline);
    near(triangles.reduce((sum,t)=>sum+Math.abs(D.area(t)),0),6);
    for (const triangle of triangles) {
      const center=M.mul(triangle.reduce((sum,p)=>M.add(sum,p),[0,0,0]),1/3);
      assert.ok(center[0]<=1 || center[2]<=1,"the concave cutout stays empty");
    }
    const built=D.build(scene([{id:"L",rings:[outline],base:0,height:3}]));
    near(roofArea(built,3),6,1e-6);
  }
});

test("a courtyard is never bridged by fallback triangulation and supplied roof triangles are respected", () => {
  const outer=rectangle(0,0,4,4), hole=rectangle(1,1,2,2);
  const building={id:"court",rings:[outer,hole],height:3,base:0};
  near(roofArea(D.build(scene([building])),3),0);
  const roof=[];
  for (const [x,z,w,h] of [[0,0,4,1],[0,3,4,1],[0,1,1,2],[3,1,1,2]]) {
    roof.push(...D.triangulate(rectangle(x,z,w,h)));
  }
  near(roofArea(D.build(scene([{...building,roofTriangles:roof}])),3),12,1e-6);
});

test("city details remain deterministic, finite, metre-scaled and separate from the input data", () => {
  const input=scene([{id:"tenement",rings:[rectangle(0,0,1.2,1.6)],base:0.25,height:3.75}]);
  const before=JSON.stringify(input), first=D.build(input), second=D.build(input);
  assert.equal(JSON.stringify(input),before);
  assert.deepEqual(first,second);
  assert.equal(first.stats.roads,1);
  assert.equal(first.stats.buildings,1);
  assert.ok(first.stats.detailQuads>30);
  assert.ok(first.chunks.some(c=>c.material==="window"));
  assert.ok(first.chunks.some(c=>c.material==="emissive"));
  const road=first.chunks.find(c=>c.material==="road");
  for (let i=0; i<road.vertices.length; i+=9) near(road.vertices[i+1],0.04/8,1e-7);
  for (const mesh of first.chunks) {
    assert.ok(mesh.vertices.every(Number.isFinite));
    for (let i=0; i<mesh.vertices.length; i+=9) {
      near(Math.hypot(...mesh.vertices.subarray(i+3,i+6)),1,2e-6);
      assert.ok(mesh.vertices.subarray(i+6,i+9).every(v=>v>=0 && v<=1));
    }
    assert.ok(mesh.indices.every(index=>index<mesh.vertices.length/9));
  }
});

test("large districts split 16-bit mesh buffers without losing geometry or exceeding the detail budget", () => {
  const buildings=Array.from({length:140},(_,i)=>({id:"block-"+i,
    rings:[rectangle((i%14)*2,Math.floor(i/14)*2,1.4,1.4)],base:0,height:5}));
  const input=scene(buildings);
  input.bounds.max=[30,7,24];
  const built=D.build(input);
  assert.equal(built.stats.buildings,140);
  assert.ok(built.stats.vertices>65535);
  assert.ok(built.stats.detailQuads<=D.MAX_DETAIL_QUADS);
  for (const chunk of built.chunks) {
    assert.ok(chunk.vertices.length/9<=D.MAX_VERTICES);
    assert.ok(chunk.indices instanceof Uint16Array);
    assert.ok(chunk.indices.every(index=>index<chunk.vertices.length/9));
  }
});

test("changing the model scale preserves real proportions and the same authored facade detail", () => {
  const input=scene([{id:"scale-reference",rings:[rectangle(0,0,1.5,2)],height:3,base:0.25}]);
  const larger=JSON.parse(JSON.stringify(input));
  larger.metresPerUnit=4;
  const twice=p=>p.map(v=>v*2);
  larger.bounds={min:twice(larger.bounds.min),max:twice(larger.bounds.max)};
  for (const road of larger.roads) { road.points=road.points.map(twice); road.width*=2; }
  for (const building of larger.buildings) {
    building.rings=building.rings.map(r=>r.map(twice)); building.height*=2; building.base*=2;
  }
  for (const landmark of larger.landmarks) landmark.p=twice(landmark.p);
  const small=D.build(input), big=D.build(larger);
  assert.deepEqual(big.stats,small.stats);
  for (let k=0; k<small.chunks.length; k++) {
    const a=small.chunks[k], b=big.chunks[k];
    assert.deepEqual(a.indices,b.indices);
    for (let i=0; i<a.vertices.length; i++) near(b.vertices[i],a.vertices[i]*(i%9<3 ? 2 : 1),1e-6);
  }
});

test("malformed footprints and zero-length roads are skipped without corrupting valid city geometry", () => {
  const input=scene([{id:"bad",rings:[[[NaN,0,0],[1,0,0],[0,0,1]]],height:3},
    {id:"zero",rings:[rectangle(0,0,1,1)],height:0}]);
  input.roads.push({id:"point",points:[[1,0,1],[1,0,1]],width:1});
  input.roads.push({id:"width",points:[[0,0,0],[1,0,1]],width:NaN});
  const built=D.build(input);
  assert.equal(built.stats.buildings,0);
  assert.equal(built.stats.roads,1);
  assert.ok(built.chunks.every(c=>c.vertices.every(Number.isFinite)));
  assert.throws(()=>D.build({...input,bounds:{min:[0,0,0],max:[NaN,0,0]}}),TypeError);
});

test("the complete supplied Sham Shui Po snapshot keeps every footprint within the city geometry budget", () => {
  const District=require("../js/district"), actual=District.scene(), built=D.build(actual);
  assert.equal(built.stats.buildings,actual.buildings.length);
  assert.equal(built.stats.roads,actual.roads.length);
  assert.equal(built.stats.detailBuildings,actual.buildings.length,"the detail allowance reaches every building part");
  assert.ok(built.stats.vertices<400000,"city geometry stays below the 400k vertex budget");
  assert.ok(built.stats.chunks<=12,"opaque scenery needs at most twelve material batches");
  for (const chunk of built.chunks) {
    assert.ok(chunk.vertices.every(Number.isFinite));
    assert.ok(chunk.vertices.length/9<=D.MAX_VERTICES);
    assert.ok(chunk.indices.every(index=>index<chunk.vertices.length/9));
  }
  for (let i=0; i<actual.buildings.length; i++) {
    const source=District.DATA.buildings[i], model=actual.buildings[i];
    near(model.height*actual.metresPerUnit,source.topHeight-source.baseHeight,1e-7);
    near(model.base*actual.metresPerUnit+District.DATA.groundDatum,source.baseHeight,1e-7);
  }
});
