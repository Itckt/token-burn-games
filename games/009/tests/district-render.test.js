"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../js/track");
const C = require("../js/camera");
const {Renderer} = require("../js/render");
const {RecordingGL} = require("./recording-gl");

const scene={id:"optional-district",metresPerUnit:8,bounds:{min:[-12,0,-8],max:[8,6,8]},
  roads:[{id:"road",points:[[-12,0,-3],[8,0,-3]],width:1}],
  buildings:[{id:"house",height:3,base:0,rings:[[[0,0,0],[1,0,0],[1,0,1.5],[0,0,1.5]]]}],landmarks:[]};
const weather={light:[-0.7,0.25,0.4],ambient:0.38,direct:0.80,shadow:0.72,
  sunColor:[1,0.72,0.51],sky:[0.25,0.34,0.41],fog:{color:[0.4,0.45,0.5],density:0.02},wetness:0.8,night:true};
function setup() {
  const gl=new RecordingGL(), canvas={width:800,height:600,getContext:()=>gl};
  const renderer=new Renderer(canvas), course=T.build(T.PRESETS.empty), camera=new C.Orbit();
  renderer.course(course); camera.setCourse(course); camera.resize(800,600,true);
  const view=camera.update(0,true), balls=[{p:[-7,4.5,-3.8],q:[0,0,0,1],color:0}];
  return {gl,renderer,course,view,balls};
}

test("atmosphere settings leave the original workshop renderer, buffers and shadow camera unchanged", () => {
  const {gl,renderer,view,balls}=setup(), buffers=new Set(gl.buffers), light=Array.from(renderer.lightVP);
  renderer.setAtmosphere(weather);
  renderer.render(view,balls,0,false);
  assert.deepEqual(gl.buffers,buffers);
  assert.deepEqual(Array.from(renderer.lightVP),light);
  assert.equal(gl.programs.length,2);
  assert.equal(gl.screenDraws.filter(d=>d.kind===1).length,1);
  assert.equal(gl.screenDraws.filter(d=>d.kind===0).length,2);
  assert.equal(renderer.lit.program.uniforms.get("uEnvironment")[0],0);
});

test("district geometry has separate draw batches, receives track shadows and leaves ghost and course picking independent", () => {
  const {gl,renderer,view,balls,course}=setup(), meshes=renderer.pickMeshes;
  const stats=renderer.setEnvironment(scene), buffers=new Set(gl.buffers);
  assert.ok(stats.vertices>100);
  assert.equal(renderer.setEnvironment(scene),stats);
  assert.deepEqual(gl.buffers,buffers,"reusing the same scene does not allocate again");
  renderer.render(view,balls,0,false,[-6,4.5,-3.8]);
  assert.equal(renderer.pickMeshes,meshes);
  assert.equal(renderer.parts.length,course.sections.length);
  assert.equal(gl.shadowDraws,course.sections.length+balls.length,"city buildings are not added to the dynamic shadow map");
  assert.equal(gl.screenDraws.filter(d=>d.kind===1).length,0,"the workshop grid is absent");
  assert.equal(gl.screenDraws.filter(d=>d.kind===3).length,1,"the ghost retains its own material");
  assert.ok(gl.screenDraws.some(d=>d.kind===5 && d.shadows===1),"roads receive track and marble shadows");
  assert.ok(gl.screenDraws.some(d=>d.kind===6 && d.shadows===0),"windows use city facade lighting");
  assert.equal(renderer.lit.program.uniforms.get("uEnvironment")[0],1);
});

test("sun and wetness changes reuse city geometry, rebuild the light matrix, and fully restore workshop resources on exit", () => {
  const {gl,renderer,view,balls}=setup(), originalBuffers=new Set(gl.buffers), originalLight=Array.from(renderer.lightVP);
  renderer.setEnvironment(scene);
  const cityBuffers=new Set(gl.buffers), initialLight=Array.from(renderer.lightVP);
  renderer.setAtmosphere(weather);
  assert.deepEqual(gl.buffers,cityBuffers);
  assert.notDeepEqual(Array.from(renderer.lightVP),initialLight);
  renderer.render(view,balls,0,false);
  const uniforms=renderer.lit.program.uniforms;
  assert.equal(uniforms.get("uWetness")[0],0.8);
  assert.equal(uniforms.get("uNight")[0],1);
  assert.deepEqual(uniforms.get("uFogColor"),weather.fog.color);
  renderer.setEnvironment(null);
  assert.deepEqual(gl.buffers,originalBuffers);
  assert.deepEqual(Array.from(renderer.lightVP),originalLight);
  renderer.render(view,balls,20,false);
  assert.equal(gl.screenDraws.filter(d=>d.kind===1).length,1);
  assert.equal(gl.screenDraws.filter(d=>d.kind>=4).length,0);
  assert.equal(uniforms.get("uEnvironment")[0],0);
});

test("an invalid replacement scene preserves the current environment and invalid atmosphere inputs stay finite", () => {
  const {gl,renderer,view,balls}=setup();
  renderer.setEnvironment(scene);
  const buffers=new Set(gl.buffers);
  assert.throws(()=>renderer.setEnvironment({...scene,bounds:null}),TypeError);
  assert.equal(renderer.environmentData,scene);
  assert.deepEqual(gl.buffers,buffers);
  renderer.setAtmosphere({light:[0,0,0],ambient:NaN,direct:Infinity,fog:{color:[NaN,0,0],density:-1},wetness:5,night:NaN});
  renderer.render(view,balls,0,false);
  assert.ok(Array.from(renderer.lightVP).every(Number.isFinite));
  assert.equal(renderer.lit.program.uniforms.get("uWetness")[0],1);
  assert.equal(renderer.lit.program.uniforms.get("uFogDensity")[0],0);
});
