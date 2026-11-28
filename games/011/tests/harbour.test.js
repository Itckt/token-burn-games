"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const geo = require("../js/geography");
const world = require("../js/harbour-world");
const mesh = require("../js/harbour-mesh");
const voyage = require("../js/harbour-voyage");
const view = require("../js/harbour-view");
const chart = require("../js/harbour-chart");
const math = require("../js/math");
const { TestGL } = require("./support/webgl");
const data = world.load();
const near = (a,b,tolerance=1e-7) => assert.ok(Math.abs(a-b) < tolerance, a+" differs from "+b);

test("the harbour preserves metre scale, surveyed structure elevations, courtyards and surface streets", () => {
  assert.deepEqual(world.metres(world.place("clock-tower")), [0,0]);
  const ferry = world.metres(world.place("star-ferry"));
  near(Math.hypot(...ferry),geo.distance(world.place("clock-tower"),world.place("star-ferry"))*1000,.001);
  assert.ok(ferry[0]<-75 && ferry[0]>-76);
  assert.ok(data.buildings.length>1500 && data.roads.length>400);
  assert.ok(data.roads.every(r=>r.kind!=="Tunnel"));
  assert.ok(data.roads.some(r=>r.name==="NATHAN ROAD"));
  assert.ok(data.roads.some(r=>r.name==="SALISBURY ROAD"));
  const ids = new Map(geo.BUILDINGS.map(b=>[b.sourceFeatureId,b]));
  let before=0, after=0;
  for (const b of data.buildings) {
    const raw=ids.get(b.id);
    assert.equal(b.base,raw.baseHeightM); assert.equal(b.top,raw.topHeightM);
    assert.equal(b.rings.length,1+(raw.holes?.length || 0));
    before+=raw.points.length; after+=b.rings[0].length;
  }
  assert.ok(after < before*.45, "distant curves should not retain all source vertices");
  for (const b of [data.buildings.find(b=>b.id===250731), data.buildings.find(b=>b.id===211257),
    data.buildings.find(b=>b.id===251461), data.buildings.find(b=>!Number.isFinite(b.top)||!Number.isFinite(b.base))]) {
    const {vertices}=mesh.city({land:[],roads:[],buildings:[b]});
    const ys=Array.from(vertices.filter((_,i)=>i%mesh.stride===1));
    if (Number.isFinite(b.top) && Number.isFinite(b.base)) {
      near(Math.max(...ys),b.top,.0001); near(Math.min(...ys),b.base,.0001);
    } else assert.equal(Math.max(...ys),Math.min(...ys),"unmeasured structures have flat footprints");
  }
});

test("roof triangles cover a concave footprint and leave its courtyard open in either winding", () => {
  const outline=[[0,0],[9,0],[9,3],[5,3],[5,8],[0,8]], hole=[[1,1],[3,1],[3,2],[1,2]];
  for (const rings of [[outline,hole],[outline.toReversed(),hole.toReversed()]]) {
    let area=0;
    world.tessellate(rings,(a,b,c)=>{
      const twice=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
      assert.ok(twice<0); area+=-twice/2;
      const x=(a[0]+b[0]+c[0])/3,z=(a[1]+b[1]+c[1])/3;
      assert.ok(world.inside(x,z,outline) && !world.inside(x,z,hole));
    });
    near(area,50);
  }
});

test("the course uses real landmark anchors and every sampling circle and connecting leg clears the shore", () => {
  let from=voyage.spawn;
  for (const mark of voyage.route) {
    const [x,z]=world.metres(mark.anchor);
    near(mark.x,x+mark.east); near(mark.z,z+mark.south);
    assert.ok(world.navigable(data,mark.x,mark.z,mark.radius+8));
    for (let i=0;i<=40;i++) assert.ok(world.navigable(data,from.x+(mark.x-from.x)*i/40,from.z+(mark.z-from.z)*i/40));
    from=mark;
  }
  assert.ok(!world.navigable(data,0,0));
  assert.ok(!world.navigable(data,world.ferry.x,world.ferry.z));
  assert.ok(!world.navigable(data,world.waters[2]+2,110));
  assert.deepEqual(voyage.route.map(m=>m.record.id),["waglan-gust","hko-pressure","quarry-level"]);
});

test("the helm turns at rest, accelerates and brakes in consistent real units across frame rates", () => {
  function follow(fps) {
    const s=voyage.create();
    for (const [duration,input] of [[.5,{right:true}],[2,{power:true}],[1.5,{brake:true}]]) {
      for (let i=0;i<duration*fps;i++) voyage.advance(s,1/fps,input,data);
    }
    return s;
  }
  const reference=follow(60);
  for (const fps of [20,30,120]) {
    const s=follow(fps);
    for (const k of ["x","z","speed","heading","elapsed"]) near(s[k],reference[k]);
    assert.ok(s.x>voyage.spawn.x+8 && s.speed<1);
  }
  near(voyage.SAMPLE_SPEED,6*1852/3600);
  const saved=structuredClone(reference);
  for (const dt of [NaN,Infinity,-1,0]) voyage.advance(reference,dt,{power:true},data);
  assert.deepEqual(reference,saved);
});

test("a launch cannot tunnel into the seawall and can turn back into open water", () => {
  const s=Object.assign(voyage.create(),{x:15,z:112,heading:0,speed:16});
  for (let i=0;i<150;i++) {
    voyage.advance(s,.05,{power:true},data);
    assert.ok(world.navigable(data,s.x,s.z));
  }
  assert.ok(s.contact && s.bumps===1); assert.ok(s.z>74);
  for (let i=0;i<150;i++) voyage.advance(s,.05,{course:Math.PI,power:true},data);
  assert.ok(!s.contact && s.z>135 && s.speed>12);
});

test("each fix needs an uninterrupted slow dwell, awards points once and freezes the radio break", () => {
  const t=voyage.route[0], s=Object.assign(voyage.create("watch"),{x:t.x,z:t.z,speed:13});
  voyage.advance(s,.05,{power:true},data);
  assert.equal(s.dwell,0); assert.equal(voyage.phase(s),"brake");
  s.speed=0;
  voyage.advance(s,.2,{},data); assert.ok(s.dwell>0);
  s.x=t.x+t.radius+1; voyage.advance(s,.1,{},data);
  assert.equal(s.dwell,0);
  s.x=t.x; s.z=t.z;
  for (let i=0;i<10;i++) voyage.advance(s,.2,{brake:true},data);
  assert.equal(s.status,"report"); assert.equal(s.results.length,1); assert.ok(s.score>85);
  const saved=structuredClone(s);
  voyage.advance(s,300,{power:true},data); assert.deepEqual(s,saved);
  assert.ok(voyage.next(s)); assert.ok(!voyage.next(s));
  assert.equal(s.leg,1); assert.equal(s.dwell,0); assert.equal(s.elapsed,saved.elapsed);
});

test("all three stations can be reached on a 90-second watch using only the helm", () => {
  for (const fps of [30,60,120]) {
    const s=voyage.create("watch");
    for (let i=0;i<fps*90 && s.status==="sailing";i++) {
      const course=voyage.bearing(s,voyage.route[s.leg]), d=voyage.distance(s);
      const turn=Math.abs(Math.atan2(Math.sin(course-s.heading),Math.cos(course-s.heading)));
      voyage.advance(s,1/fps,{course,power:d>11 && turn<.55,brake:d<=11 || turn>.55},data);
      if (s.status==="report") voyage.next(s);
    }
    assert.equal(s.status,"complete"); assert.ok(s.elapsed>30 && s.elapsed<60);
    assert.deepEqual(s.results.map(r=>r.id),voyage.route.map(t=>t.id));
    assert.ok(s.results.every(r=>r.points>=0 && r.points<=100 && r.knots<=6));
    assert.equal(s.score,s.results.reduce((total,r)=>total+r.points,0));
  }
});

test("pausing preserves time and position, while an active expired watch retains only completed fixes", () => {
  const s=voyage.create("watch");
  voyage.advance(s,.2,{power:true},data);
  assert.ok(voyage.pause(s)); const held=structuredClone(s);
  voyage.advance(s,600,{power:true},data); assert.deepEqual(s,held);
  assert.ok(voyage.resume(s)); voyage.advance(s,200,{},data);
  assert.equal(s.status,"expired"); assert.equal(s.elapsed,90); assert.deepEqual(s.results,[]);
  assert.ok(!voyage.next(s) && !voyage.resume(s));
  // The deadline can cut a physics step in two on a delayed display frame.
  // Credit only the time that was actually available to finish the sample.
  const target=voyage.route[0];
  for (const [needed,expected] of [[.011,0],[.003,1]]) {
    const late=Object.assign(voyage.create("watch"),{x:target.x,z:target.z,elapsed:89.996,dwell:target.dwell-needed});
    voyage.advance(late,.016,{},data);
    assert.equal(late.status,"expired"); assert.equal(late.elapsed,90); assert.equal(late.results.length,expected);
  }
  const training=voyage.create(); voyage.advance(training,100,{},data);
  assert.equal(training.status,"sailing"); assert.ok(voyage.distance(training)>80);
});

test("the chart and cameras keep the launch and harbour fixes legible at desktop and phone sizes", () => {
  const s=voyage.create();
  for (const [width,height] of [[1100,430],[340,215],[285,245]]) {
    const v=chart.fit(width,height);
    for (const point of [s,...voyage.route]) {
      const [x,y]=chart.pixel(v,point.x,point.z);
      assert.ok(x>0 && y>0 && x<width && y<height);
      const back=chart.position(v,x,y); near(back.x,point.x); near(back.z,point.z);
    }
    for (const overview of [false,true]) {
      const {vp}=view.camera(s,width/height,overview);
      assert.ok(math.project(vp,[s.x,3,s.z],width,height).visible);
      assert.ok(math.project(vp,[0,40,0],width,height).visible);
    }
    const {vp}=view.camera(s,width/height,false,true);
    for (const mark of voyage.route) assert.ok(math.project(vp,[mark.x,2,mark.z],width,height).visible);
  }
});

test("water, reflections, the two vessels and three buoys reuse bounded static WebGL geometry", () => {
  const gl=new TestGL(), canvas={width:960,height:420,getContext:()=>gl};
  const renderer=view.makeRenderer(canvas,data), s=voyage.create();
  const count=gl.resources.length;
  for (const time of [0,7.5]) renderer.render(s,view.camera(s,960/420,false),time);
  assert.equal(gl.draws.length,16);
  const [mirror,city,ferry,sea,...craft]=gl.draws.slice(0,8);
  assert.equal(mirror.attrs.aPosition.buffer,city.attrs.aPosition.buffer);
  assert.ok(mirror.count<city.count/3);
  assert.equal(mirror.uniforms.uMirror,-1); assert.equal(city.uniforms.uMirror,1);
  assert.equal(sea.blended,true); assert.equal(sea.count,6); assert.equal(craft.length,4);
  assert.deepEqual(ferry.uniforms.uOffset,[world.ferry.x,0,world.ferry.z]);
  assert.ok(gl.draws.slice(0,8).reduce((n,d)=>n+d.count/3,0)<60000);
  assert.ok(gl.draws.every(d=>d.depthTest));
  assert.equal(gl.resources.length,count); assert.equal(gl.uploads,0);
  renderer.dispose(); renderer.dispose(); assert.ok(gl.resources.every(r=>r.deleted));
  assert.equal(view.makeRenderer({getContext:()=>null},data),null);
  for (const failure of ["compile","link"]) {
    const failedGL=new TestGL(failure);
    assert.throws(()=>view.makeRenderer({getContext:()=>failedGL},data));
    assert.ok(failedGL.resources.every(r=>r.deleted));
  }
});
