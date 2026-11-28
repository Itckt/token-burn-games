"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {Renderer,visibleRange}=require("../js/render");
const C=require("../js/camera"),D=require("../js/district");
const {RecordingGL}=require("./recording-gl");

test("the full map uses eleven or fewer batches; a street-level camera skips distant index ranges without new buffers",()=>{
  const scene=D.scene(),route=D.route("apliu"),gl=new RecordingGL();
  const renderer=new Renderer({width:960,height:600,getContext:()=>gl});
  renderer.course(route.course);
  const stats=renderer.setEnvironment(scene), buffers=new Set(gl.buffers);
  assert.equal(stats.buildings,498); assert.equal(stats.detailBuildings,498);
  assert.ok(stats.vertices<325000); assert.ok(stats.chunks<=11);
  const view=half=>C.matrices(route.checkpoints[2].frame.p,-0.38,1.13,half,1.6,150);
  const city=()=>gl.screenDraws.filter(d=>d.kind>=4);
  renderer.render(view(100),[],0,false);
  assert.equal(city().length,stats.chunks);
  assert.equal(city().reduce((sum,d)=>sum+d.count/3,0),stats.triangles);
  renderer.render(view(7),[],16,false);
  const nearby=city().reduce((sum,d)=>sum+d.count/3,0);
  assert.ok(nearby>0 && nearby<stats.triangles/3);
  assert.ok(city().some(d=>d.offset>0));
  assert.deepEqual(gl.buffers,buffers);
  renderer.setEnvironment(null); renderer.render(view(7),[],32,false);
  assert.equal(city().length,0);
});

test("close-up culling keeps roofs and signs that project into the view from outside a block",()=>{
  const v=C.matrices([0,0,0],0,0,5,1,150);
  assert.equal(visibleRange({center:[10,0,0],extent:[5.1,2,1]},v),true);
  assert.equal(visibleRange({center:[0,-8,0],extent:[1,4,2]},v),true);
  assert.equal(visibleRange({center:[10,0,0],extent:[4.8,2,1]},v),false);
  assert.equal(visibleRange({center:[0,-8,0],extent:[1,1,2]},v),false);
  assert.equal(visibleRange({},v),true,"streets and shared ground remain present");
});
