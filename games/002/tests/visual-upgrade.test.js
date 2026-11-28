"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {boot}=require("./offline-page.js");
const Art=require("../src/art.js");
const {STRIDE}=require("../src/mesh.js");
const Effects=require("../src/effects.js");
const {RULES}=require("../src/game.js");

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} differs from ${b}`);

test("the aiming guide stops at the same cover padding as bolts and exposes their finite range",()=>{
  const p=boot(), trace=p.api.view.traceAim;
  const cover=trace({x:-10,z:-3.45,yaw:Math.PI/2},[0,0,-3.45]);
  assert.equal(cover.blocked,true);
  near(cover.x,-5.95-4.25/2-0.06);
  near(cover.z,-3.45);
  const open=trace({x:-10,z:7,yaw:Math.PI/2},[50,0,7]);
  assert.equal(open.blocked,false);
  assert.equal(open.rangeLimited,true);
  near(open.distance,RULES.shotSpeed*RULES.shotLife);
  const edge=trace({x:10,z:7,yaw:Math.PI/2},[50,0,7]);
  assert.equal(edge.blocked,true);
  near(edge.x,p.api.arena.halfW-0.06);
  assert.equal(trace({x:0,z:0,yaw:0},[Infinity,0,0]),null);
  assert.equal(trace({x:0,z:0,yaw:0},null),null);
  assert.equal(trace({x:0,z:0,yaw:0},[0,0,0]).distance,0);
});

test("identity and aim markers stay above the raised signal pad while the geometry stays cached",()=>{
  const p=boot(), view=p.views[0], rings=[];
  const ring=view.batch.ring;
  view.batch.ring=function(...args) { rings.push(args); return ring.apply(this,args); };
  p.id("pick-signal").emit("click");
  const g=p.matches.at(-1), player=g.actors[0];
  player.x=0; player.z=0;
  p.key("Enter");
  p.frame();
  const target=view.locate(2,0,0);
  p.pointer("pointermove",target.x,target.y);
  rings.length=0;
  const uploads=view.gl.staticUploads;
  p.frame(3);
  let padTop=-Infinity;
  const pads=Art.signalPads();
  for (let i=1;i<pads.length;i+=STRIDE) padTop=Math.max(padTop,pads[i]);
  const identity=rings.filter(r=>r[0]===0 && r[2]===0 && (r[3]===0.92 || r[3]===1.08));
  const aim=rings.filter(r=>r[3]===0.28);
  assert.ok(identity.length>0 && aim.length>0);
  for (const r of [...identity,...aim]) assert.ok(r[1]>padTop,"marker is above capture surface");
  const effects=Effects.create();
  Effects.emit(effects,{type:"pulse",x:0,z:0,team:0});
  Effects.emit(effects,{type:"chainReward",x:0,z:0,team:0});
  rings.length=0;
  view.render(g,effects,0,null,null);
  const bursts=rings.filter(r=>Math.abs(r[3]-0.42)<1e-6);
  assert.equal(bursts.length,2);
  for (const r of bursts) assert.ok(r[1]>padTop,"pulse and teamwork rings are above capture surface");
  assert.equal(view.gl.staticUploads,uploads);
});

test("the procedural waterfront has bounded finite geometry and a ferry beyond the playable deck",()=>{
  const world=Art.world();
  const triangles=world.length/(3*STRIDE);
  assert.ok(triangles>17432 && triangles<24000,"modest scenery triangle budget");
  assert.ok(world.every(Number.isFinite));
  assert.deepEqual(world,Art.world(),"scenery needs no runtime randomness or downloads");
  // Geometry-only ferry reaches the front harbour, outside walkable play space.
  assert.ok(world.some((v,i)=>i%STRIDE===2 && v>10 && v<13 && world[i-2]>5 && world[i-2]<12 && world[i-1]>-1));
});

test("new muzzle and teamwork feedback is bounded, expires, and reduced motion leaves match time running",()=>{
  const effects=Effects.create(17);
  for (let i=0;i<100;i++) {
    Effects.emit(effects,{type:"shot",x:0,z:0,yaw:0,team:0});
    Effects.emit(effects,{type:"chainReward",x:0,z:0,team:0});
  }
  assert.ok(effects.flashes.length<=18);
  assert.ok(effects.bits.length<=Effects.MAX && effects.rings.length<=24);
  assert.ok(effects.rings.some(r=>r.gold));
  Effects.step(effects,1);
  assert.equal(effects.bits.length+effects.rings.length+effects.flashes.length,0);
  const p=boot(), view=p.views[0], g=p.matches[0];
  p.key("Enter"); p.frame(2);
  view.reducedMotion=true;
  const clock=view.clock, elapsed=g.elapsed;
  p.frame(4);
  assert.equal(view.clock,clock);
  assert.ok(g.elapsed>elapsed);
});
