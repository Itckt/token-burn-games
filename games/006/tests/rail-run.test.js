'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const R = require('../js/rail-run.js');
const G = require('../js/hk-geography.js');
const E = require('../js/hk-environment.js');
const D = require('../js/rail-diorama.js');
const S = require('../js/hk-scene.js');
const { RecordingGL } = require('./support/recording-gl.js');
const near = (a,b,tol=1e-6) => assert.ok(Math.abs(a-b)<=tol, `${a} vs ${b}`);

test('rail service uses consecutive source vertices, both OSM station records and measured street intersections', () => {
  const context = {window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../data/osm-mtr.js'),'utf8'),context);
  const data = structuredClone(context.window.OSM_MTR), way = data.rail[623], c = R.course;
  assert.equal(way.name,'港鐵觀塘綫');
  assert.deepEqual(R.extract.origin,data.origin);
  assert.deepEqual(R.extract.track,way.pts.slice(12,19));
  for (const [i,name] of ['Kowloon Tong','Lok Fu'].entries()) {
    const s=data.stations.find(s=>s.name_en===name), point=R.railLocal([s.x,s.z]);
    assert.deepEqual(R.extract.stations[i],[s.x,s.z]);
    const actual=R.local(G.getPOI(i ? 'lok-fu' : 'kowloon-tong').position);
    assert.ok(Math.hypot(point[0]-actual[0],point[1]-actual[1])<0.5);
    const mark=c.at(i ? c.length : 0);
    assert.ok(Math.hypot(mark.x-point[0],mark.z-point[1])<10);
  }
  assert.deepEqual(c.points.slice(1,-1),way.pts.slice(13,18).map(R.railLocal));
  near(c.length,1189.623,0.002);
  for (const [i,g] of c.gates.entries()) {
    const road=G.data.roads.find(r=>r.id===g.id), p=c.at(g.metres);
    assert.equal(g.name,i ? 'Junction Road' : 'Waterloo Road');
    near(g.metres,i ? 1091.357 : 325.495,0.002);
    const points=road.points.map(R.local);
    const onSourceEdge=points.slice(1).some((b,j)=>{
      const a=points[j], distance=q=>Math.hypot(q[0]-p.x,q[1]-p.z);
      return Math.abs(distance(a)+distance(b)-Math.hypot(a[0]-b[0],a[1]-b[1]))<1e-7;
    });
    assert.ok(onSourceEdge,g.name+' gate must lie on the source street');
    near(Math.hypot(p.dx,p.dz),1);
  }
});

test('latched controls, braking prediction and a fixed simulation step agree at 30, 60 and 120 Hz', () => {
  function sample(hz) {
    const s=R.create();
    for (const [handle,seconds] of [['power',12],['coast',4],['brake',3]]) {
      R.drive(s,handle);
      for (let i=0;i<seconds*hz;i++) R.advance(s,1/hz);
    }
    return s;
  }
  const a=sample(30), b=sample(60), c=sample(120);
  near(a.metres,b.metres); near(a.metres,c.metres); near(c.elapsed,19);
  near(c.speed,1.06*12-0.047*4-1.36*3);
  const s=R.create(), start=structuredClone(s);
  R.drive(s,'brake'); R.drive(s,'invalid'); R.advance(s,1); assert.deepEqual(s,start);
  R.drive(s,'power'); R.advance(s,60); near(s.elapsed,0.1);
  R.pause(s); const frozen=structuredClone(s); R.drive(s,'power'); R.advance(s,0.1);
  assert.deepEqual(s,frozen); R.pause(s);
  for (let i=0;i<200;i++) R.advance(s,0.1);
  near(s.speed,20);
  const wet={...s,shift:'rain',checks:[{passed:true},{passed:true}]}, dry={...wet,shift:'dusk'};
  near(R.target(wet).brakeIn,R.course.length-wet.metres-400/(2*1.02));
  assert.ok(R.target(wet).brakeIn<R.target(dry).brakeIn);
  R.drive(s,'brake');
  for (let i=0;i<160;i++) R.advance(s,0.1);
  assert.equal(s.speed,0); assert.equal(s.phase,'running','an early stop allows a fresh approach');
  const at=s.metres; R.advance(s,0.1); near(s.metres,at);
  R.drive(s,'power'); R.advance(s,0.1); assert.ok(s.metres>at);
});

test('both shifts award three punches through a complete drive and record the first crossing once', () => {
  for (const shift of Object.keys(R.shifts)) {
    const s=R.create(shift); R.drive(s,'power');
    for (let i=0;i<11000 && s.phase==='running';i++) {
      const t=R.target(s), mid=(t.band[0]+t.band[1])/2, speed=s.speed*3.6;
      if (t.gate) R.drive(s,speed<mid-1 ? 'power' : speed>mid+1 ? 'brake' : 'coast');
      else if (t.brakeIn<0.1 || s.handle==='brake') R.drive(s,'brake');
      else R.drive(s,speed<30 ? 'power' : 'coast');
      R.advance(s,1/60);
    }
    assert.equal(s.phase,'finished'); assert.equal(R.marks(s),3);
    assert.equal(s.checks.length,2); assert.ok(s.stop.passed && Math.abs(s.stop.error)<0.2);
    assert.equal(s.speed,0);
    const result=structuredClone(s);
    R.drive(s,'power'); R.pause(s); R.advance(s,0.1); assert.deepEqual(s,result);
  }
});

test('speed band endpoints are inclusive at ticket precision and an overrun ends the run without a stop mark', () => {
  for (const [kmh,passed] of [[45.9,false],[46,true],[58,true],[58.1,false]]) {
    const s=R.create(); Object.assign(s,{phase:'running',handle:'coast',metres:R.course.gates[0].metres-0.002,speed:kmh/3.6});
    R.advance(s,1/60); assert.deepEqual(s.checks,[{kmh,passed}]);
  }
  const s=R.create('rain'); R.drive(s,'power');
  for (let i=0;i<1600 && s.phase==='running';i++) R.advance(s,0.1);
  assert.equal(s.phase,'finished'); assert.equal(R.marks(s),0);
  assert.ok(s.checks.every(g=>g.kmh===72 && !g.passed));
  assert.ok(!s.stop.passed && s.stop.error>3 && s.stop.error<3.35);
});

test('the corridor uses source roofs, measured heights and a bounded, reusable WebGL 1 scene', () => {
  const gl=new RecordingGL(), canvas={width:1,height:1,clientWidth:1600,clientHeight:900,getContext:()=>gl};
  const map=D.createRenderer(canvas,G), {stats,batches,pois}=map.scene;
  assert.ok(stats.buildings>350 && stats.measured>325 && stats.measured<stats.buildings);
  assert.ok(stats.roads>375 && stats.parks>90 && stats.corners<stats.sourceCorners*0.5);
  assert.ok(stats.triangles<32000 && batches.length<=4);
  for (const b of batches) assert.ok(b.vertices.every(Number.isFinite) && b.vertices.length/17<=60000);
  const poi=pois.find(p=>p.id==='hkbu-wys'), building=G.data.buildings.find(b=>b.id===poi.featureId);
  const terrain=S.sourceTerrain(G.data.terrain,R.local), first=R.local(building.ring[0]);
  const roof=building.height+Math.max(0,building.baseHeight-terrain.at(...first));
  near(poi.position[1],roof+4); near(building.height,63.7);
  const corners=building.ring.map(R.local);
  assert.ok(batches.filter(b=>b.kind==='solid').some(b=>{
    for (let i=0;i<b.vertices.length;i+=17) {
      const v=b.vertices;
      if (v[i+12]===2 && Math.abs(v[i+1]-roof)<0.01 && corners.some(p=>Math.hypot(p[0]-v[i],p[1]-v[i+2])<0.002)) return true;
    }
    return false;
  }),'WYS must appear as a source footprint roof at its measured height');
  const uploads=gl.uploads, shaders=gl.shaders.length;
  for (const shift of Object.values(R.shifts)) {
    const env=E.sample(shift.preset,shift.minute);
    for (const m of [0,325,690,1091,R.course.length]) {
      const p=R.course.at(m), pose=[p.x,p.z,p.dx,p.dz];
      map.render(D.camera(m,false,16/9),{...env,train:pose,checks:[1,-1,0]});
      assert.deepEqual(gl.uniforms.uTrain,pose); assert.deepEqual(gl.uniforms.uSun,env.sun);
      assert.deepEqual(gl.uniforms.uChecks,[1,-1,0]); assert.equal(gl.uniforms.uRain,env.rain);
      assert.ok(gl.draws.length<=4 && gl.draws.every(d=>d.depthWrite && !d.glass));
    }
  }
  assert.equal(gl.uploads,uploads); assert.equal(gl.shaders.length,shaders);
  assert.ok(canvas.width*canvas.height<1052000);
  map.dispose(); assert.equal(gl.buffers.size,0);
});

test('both stations fit the overview and the moving two-car miniature fits phone and desktop follow cameras', () => {
  for (const [w,h] of [[320,280],[920,410],[1200,300]]) {
    const camera=D.camera(0,true,w/h);
    for (const m of [0,...R.course.gates.map(g=>g.metres),R.course.length]) {
      assert.ok(S.projectPoint(camera,D.railPoint(m,0,6),w,h).visible);
      const follow=D.camera(m,false,w/h), p=R.course.at(m);
      for (const end of [-37,0]) for (const side of [-3,3]) {
        assert.ok(S.projectPoint(follow,[p.x+p.dx*end-p.dz*side,7,p.z+p.dz*end+p.dx*side],w,h).visible);
      }
    }
  }
});
