'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const data=require('../data/yau-ma-tei-osm.json'), map=require('../js/neighbourhood');
const M=require('../js/math'), G=require('../js/mesh'), run=require('../js/delivery');
const district=require('../js/district-model'), view=require('../js/district-view');
const {RecordingGL}=require('./support/graphics'), {rasterize}=require('./support/raster');
const climate=require('../js/hk-climate');
const town=district.town();

test('the tabletop preserves the individual OSM ways within 35 cm and meshes the two mapped sites in place',()=>{
  const source=data.ways.filter(w=>w.highway);
  assert.deepEqual(district.roads.map(r=>r.wayId).sort(),source.map(w=>w.id).sort());
  let before=0, after=0;
  for (const road of district.roads) {
    const points=source.find(w=>w.id===road.wayId).coordinates.map(map.project);
    assert.deepEqual(road.points[0],points[0]); assert.deepEqual(road.points.at(-1),points.at(-1));
    before+=points.length; after+=road.points.length;
    for (const [x,z] of points) {
      const gap=Math.min(...road.points.slice(1).map(([bx,bz],i)=>{
        const [ax,az]=road.points[i], dx=bx-ax, dz=bz-az;
        const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
        return Math.hypot(x-ax-t*dx,z-az-t*dz);
      }));
      assert.ok(gap<=.35001);
    }
  }
  assert.ok(after<before*.7);
  for (const f of data.areas) {
    const ring=f.coordinates.slice(0,-1).map(map.project);
    assert.deepEqual(district.parks.find(p=>p.id===f.id).ring,ring);
    const y=f.id==='temple-site' ? .32 : .27, verts=town[0].vertices;
    for (const [x,z] of ring) {
      let found=false;
      for (let i=0;i<verts.length;i+=G.STRIDE) {
        if (Math.hypot(verts[i]-x,verts[i+1]-y,verts[i+2]-z)<1e-4) { found=true; break; }
      }
      assert.ok(found,'mapped corner in the rendered site mesh');
    }
  }
});
test('long approaches clip cleanly at the plinth without joining the two ends of Temple Street',()=>{
  const {west,east,north,south}=district.bounds;
  const crossing=district.clip([[west-10,0],[east+10,1],[east+10,2],[west-10,1]]);
  assert.equal(crossing.length,4);
  assert.ok(crossing.every(([x,z])=>x>=west && x<=east && z>=north && z<=south));
  assert.equal(district.clip([[west-3,0],[west-4,2],[west-5,0]]).length,0);
  const ends=district.roads.filter(r=>r.id==='temple-street');
  assert.equal(ends.length,2);
  assert.ok(ends.some(r=>r.points.every(p=>p[1]<-25)));
  assert.ok(ends.some(r=>r.points.every(p=>p[1]>30)));
});
test('the town, bicycle and widest delivery trail fit three 16-bit batches and a 12k triangle budget',()=>{
  const bike=district.courier();
  for (const rules of Object.values(run.modes)) for (const [i,margin] of rules.tolerance.entries()) {
    const meshes=[...town,...district.markings(i,margin),...bike];
    assert.equal(meshes.length,3);
    assert.ok(meshes.reduce((n,b)=>n+b.indices.length/3,0)<12000);
    for (const b of meshes) {
      assert.ok(b.indices instanceof Uint16Array && b.vertices instanceof Float32Array);
      assert.ok(b.vertices.every(Number.isFinite));
      assert.ok(b.indices.every(k=>k<b.vertices.length/G.STRIDE));
    }
  }
});
test('the camera frames all stops on phones and desktops and keeps the bicycle in view on each bend',()=>{
  for (const [width,height] of [[290,175],[360,480],[760,360],[1050,355]]) {
    const wide=district.camera(width,height);
    for (let d=0;d<=run.path.at(-1).metres;d+=3) {
      const p=run.sample(d), lookAhead=run.sample(d+4);
      for (const matrix of [wide,district.trackingCamera(wide,lookAhead,1)]) {
        const screen=M.project([p.x,4,p.z],matrix,width,height);
        assert.ok(screen.x>10 && screen.x<width-10 && screen.y>10 && screen.y<height-10);
        assert.ok(Math.abs(screen.depth)<1);
      }
    }
    assert.equal(district.trackingCamera(wide,run.sample(0),0),wide);
  }
});
test('CPU depth rendering leaves each target visible and at least 85% of each route marking clear',()=>{
  const w=760,h=360, camera=district.camera(w,h);
  for (const [i,stop] of run.stops.entries()) {
    const marking=district.markings(i,run.modes.guided.tolerance[i]);
    const alone=rasterize(marking,camera,w,h), scene=rasterize([...town,...marking],camera,w,h);
    const ink=image=>image.ids.reduce((n,id)=>n+Number(id===3),0);
    assert.ok(ink(alone)>120 && ink(scene)/ink(alone)>.85);
    const at=M.project([stop.point.x,.3,stop.point.z],camera,w,h);
    assert.equal(scene.at(at.x,at.y),3,'handoff stripe at '+stop.short);
  }
});
test('the moving bike uses cached buffers, daylight shadows and the actual ENU solar direction',()=>{
  const gl=new RecordingGL({width:760,height:360}), engine=view.createGPU(gl);
  const camera=district.camera(760,360), state=run.depart(run.fresh());
  const sky=minutes=>({info:climate.summary(climate.create('autumn',minutes)),rain:0});
  const day=sky(930), draw=(s,light)=>engine.draw(camera,s,run.sample(s.metres),light,true);
  const allocations=gl.resources.length, uploads=gl.uploads.length;
  draw(state,day); assert.deepEqual(gl.draws.map(d=>d.name),['shadow','district','district','district']);
  for (let i=1;i<=60;i++) draw(run.tick(state,i/12),day);
  assert.equal(gl.draws.filter(d=>d.name==='shadow').length,1);
  assert.equal(gl.draws.filter(d=>d.name==='district').length,61*3);
  const uniforms=gl.program.uniforms, [e,n,u]=day.info.solar.directionENU;
  assert.deepEqual(uniforms.u_sun,[e,u,-n]); assert.ok(uniforms.u_roll>0); assert.equal(uniforms.u_night,0);
  draw(state,sky(8*60)); assert.equal(gl.draws.filter(d=>d.name==='shadow').length,2);
  draw(state,{...sky(1380),rain:1});
  assert.equal(uniforms.u_night,1); assert.equal(uniforms.u_rain,1);
  assert.equal(gl.draws.filter(d=>d.name==='shadow').length,2);
  assert.equal(gl.uploads.length,uploads); assert.equal(gl.resources.length,allocations);
  assert.equal(gl.reads,0); engine.dispose(); engine.dispose();
  assert.ok(gl.resources.every(r=>r.deleted));
});
