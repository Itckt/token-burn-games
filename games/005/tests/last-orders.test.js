'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const game=require('../js/last-orders.js');
const scene=require('../js/van-scene.js');
const geo=require('../js/hk-geography.js');
const math=require('../js/math.js');
const {STRIDE}=require('../js/meshes.js');
const {createPage,html,read}=require('./support/page.cjs');

const roads=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/hk-roads-source.geojson'),'utf8'));
const features=new Map(roads.features.map(f=>[f.id,f]));
const close=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
function distanceToLine(p,line) {
  return Math.min(...line.slice(1).map((q,i)=>game.nearest(p,line[i],q).distance));
}
function land(run,offset=0) {
  const s=game.settings(run.index,run.pace);
  const trigger=s.target+offset-s.speed*s.speed/(2*s.brake);
  const atTrigger=game.advance(run,trigger/s.speed);
  return game.advance(game.brake(atTrigger),30);
}

test('each van and bay follow connected source roads in local metres with a physical left-hand lane',()=>{
  assert.equal(new Set(game.courses.map(c=>c.landmark.id)).size,5);
  for (const c of game.courses) {
    const rawLines=c.roads.map(id=>features.get(Math.abs(id)).geometry.coordinates.map(c.local));
    const s=game.settings(game.courses.indexOf(c),'regular');
    assert.ok(c.startM>=0 && c.bayM+s.halfBay+game.stoppingDistance(s.speed,s.brake)+1<c.lengthM);
    for (let m=0;m<c.approach+20;m+=0.4) {
      const p=c.pose(m,0),van=c.pose(m);
      assert.ok(Math.min(...rawLines.map(line=>distanceToLine([p.x,p.z],line)))<=1.51,c.street.nameEN);
      close(Math.hypot(van.x-p.x,van.z-p.z),game.laneM);
      close((van.z-p.z)*p.dx-(van.x-p.x)*p.dz,-game.laneM);
      const next=c.pose(m+0.01);
      assert.ok(Math.hypot(next.x-van.x,next.z-van.z)<0.025,'no sideways jump at a survey vertex');
    }
    const first=c.local(c.line[0]),last=c.local(c.line.at(-1));
    close(Math.hypot(last[0]-first[0],last[1]-first[1]),geo.distance(c.line[0],c.line.at(-1)));
    const projected=c.local(c.landmark.roadAnchor),bay=c.pose(c.approach,0);
    assert.ok(Math.hypot(bay.x-projected[0],bay.z-projected[1])<=Math.abs(c.bayOffset)+1.5);
  }
});

test('clipped street meshes retain crossing features, survey IDs and the 1.5 m source tolerance',()=>{
  assert.deepEqual(scene.clip([-8,2],[19,2],{x0:-3,x1:4,z0:0,z1:4}),[[-3,2],[4,2]]);
  assert.equal(scene.clip([-8,8],[19,8],{x0:-3,x1:4,z0:0,z1:4}),null);
  for (const c of game.courses) {
    const lines=scene.streetSegments(c);
    assert.ok(lines.some(s=>s.main) && lines.some(s=>!s.main));
    for (const s of lines) {
      const raw=features.get(s.id).geometry.coordinates.map(c.local);
      for (const p of [s.a,s.c,[(s.a[0]+s.c[0])/2,(s.a[1]+s.c[1])/2]]) {
        assert.ok(distanceToLine(p,raw)<=1.51,c.street.nameEN+' feature '+s.id);
      }
    }
  }
});

test('both paces offer achievable stops, and each regular bay gives less time to make the next delivery',()=>{
  let previous=Infinity;
  for (const [i,c] of game.courses.entries()) {
    const normal=game.settings(i,'regular'),easy=game.settings(i,'easy');
    assert.ok(easy.speed<normal.speed && easy.halfBay>normal.halfBay);
    const windowSeconds=normal.halfBay*2/normal.speed;
    assert.ok(windowSeconds<previous && windowSeconds>0.49);
    previous=windowSeconds;
    assert.ok(c.approach-normal.halfBay-game.stoppingDistance(normal.speed,normal.brake)>25);
    for (const pace of ['regular','easy']) {
      const departure=game.depart({...game.newShift(pace),delivered:i});
      const landed=land(departure);
      close(landed.distance,c.approach);
      assert.equal(landed.result.grade,'perfect');
    }
  }
});

test('braking integrates constant deceleration up to rest at 30 Hz, 144 Hz and across a stalled frame',()=>{
  const start=game.advance(game.depart(game.newShift()),5.5);
  const braking=game.brake(start),s=game.settings(0,'regular');
  const expected=start.distance+start.speed**2/(2*s.brake);
  assert.equal(game.brake(braking),braking);
  for (const dt of [1/30,1/144,14]) {
    let run=braking;
    while (run.phase==='braking') {
      const next=game.advance(run,dt);
      assert.ok(next.distance>=run.distance && next.speed<=run.speed && next.speed>=0);
      if(next.phase==='braking') close(next.distance+next.speed**2/(2*s.brake),expected);
      run=next;
    }
    close(run.distance,expected);
    assert.equal(run.speed,0);
    for (const seconds of [NaN,-5,0,Infinity,100]) assert.equal(game.advance(run,seconds),run);
  }
});

test('the stripe endpoints and the one-metre centre include both edges and keep signed miss feedback',()=>{
  const run=game.depart(game.newShift()),s=game.settings(0,'regular');
  for (const sign of [-1,1]) {
    for (const [offset,grade,points] of [[1,'perfect',100],[1.001,'delivered',70],[s.halfBay,'delivered',70],[s.halfBay+0.001,'miss',0]]) {
      const landed=land(run,sign*offset);
      assert.equal(landed.result.grade,grade);
      close(landed.result.error,sign*offset);
      assert.equal(landed.result.points,points);
      assert.equal(landed.delivered,Number(grade!=='miss'));
    }
  }
});

test('five stamped tickets earn 600 once; retries consume stock, reset the streak and stay on the missed street',()=>{
  let run=game.newShift();
  for (let i=0;i<5;i++) {
    run=land(game.depart(run));
    assert.equal(run.result.points,100+i*10);
    assert.equal(run.tickets.length,i+1);
  }
  assert.equal(run.phase,'complete');assert.equal(run.score,600);assert.equal(game.depart(run),run);
  run=land(game.depart(game.newShift()));
  for (let i=0;i<3;i++) {
    const start=game.depart(run);
    run=i===1 ? land(start,-10) : game.advance(start,1000);
    assert.equal(run.delivered,1);assert.equal(run.index,1);assert.equal(run.score,100);
    assert.equal(run.spares,Math.max(0,1-i));assert.equal(run.combo,0);
    assert.equal(run.result.passed,i!==1);
  }
  assert.equal(run.phase,'failed');assert.equal(game.depart(run),run);
});

test('source landmark plans remain at their mapped position, nearby infill clears streets, and triangle counts stay bounded',()=>{
  for (const c of game.courses) {
    const {mesh,shops,lines,ring}=scene.block(c);
    assert.deepEqual(ring,c.landmark.outline.slice(0,-1).map(c.local));
    for (const shop of shops) for(const s of lines) {
      assert.ok(game.nearest([shop.x,shop.z],s.a,s.c).distance>=shop.radius+s.half,'infill must leave the street open');
    }
    const allMeshes=[mesh,scene.van(),scene.bay(c,game.settings(game.courses.indexOf(c),'easy').halfBay),scene.marker()];
    assert.ok(allMeshes.reduce((n,m)=>n+m.indices.length/3,0)<4500);
    for (const m of allMeshes) {
      const n=m.vertices.length/STRIDE;
      assert.ok(n<=65536 && m.vertices.every(Number.isFinite) && m.indices.every(i=>i<n));
      for (let i=0;i<m.indices.length;i+=3) {
        const tri=[0,1,2].map(k=>Array.from(m.vertices.slice(m.indices[i+k]*STRIDE,m.indices[i+k]*STRIDE+3)));
        assert.ok(Math.hypot(...math.cross(math.sub(tri[1],tri[0]),math.sub(tri[2],tri[0])))>1e-7);
      }
    }
    if (['mei-ho-house','lui-seng-chun'].includes(c.landmark.id)) {
      const top=(c.landmark.id==='mei-ho-house'?6:4)*3.2+0.08;
      const edge=[];
      for(let i=0;i<mesh.vertices.length;i+=STRIDE) if(Math.abs(mesh.vertices[i+1]-top)<1e-4) edge.push([mesh.vertices[i],mesh.vertices[i+2]]);
      for(const p of ring) assert.ok(edge.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<1e-4),'roof must trace original boundary');
    }
    if (c.landmark.id==='sam-tung-uk') {
      const ridge=new Set();
      for(let i=0;i<mesh.vertices.length;i+=STRIDE) if(Math.abs(mesh.vertices[i+1]-5.1)<1e-4) ridge.add([mesh.vertices[i],mesh.vertices[i+2]].join('/'));
      assert.equal(ridge.size,6,'three individual hall ridges inside the protected site');
    }
  }
});

test('the street view batches four draws, caps resolution and reuses buffers and the sign atlas across frames',()=>{
  const p=createPage({rendererOnly:true,dpr:3}),canvas=p.byId('van-view'),gl=p.gl;
  Object.assign(canvas,{clientWidth:980,clientHeight:450});
  const renderer=new p.context.VanRenderer(canvas);
  const run=game.depart(game.newShift());
  renderer.render(run,false);
  const first=gl.uploads,tex=gl.texture,block=renderer.buffers.block;
  assert.ok(canvas.width<=1440 && canvas.height<=850);
  assert.equal(gl.draws.length,4);assert.equal(gl.textureUploads,1);assert.ok(tex.mipmaps);
  assert.ok(tex.image.ink.text.includes('荔枝角道'));
  const view=gl.draws[0].uniforms.uView;
  assert.equal(gl.draws[3].uniforms.uBrake,0);
  renderer.render(game.advance(run,0.7),false);
  assert.notDeepEqual(gl.draws[0].uniforms.uView,view);assert.equal(gl.uploads,first);
  renderer.render(game.brake(run),false);
  assert.equal(gl.draws[3].uniforms.uBrake,1);
  assert.deepEqual(gl.draws[3].uniforms.uCab,[game.courses[0].pose(0).x,game.courses[0].pose(0).z,game.courses[0].pose(0).yaw]);
  renderer.render(run,true);const still=gl.draws[0].uniforms.uView;
  renderer.render(game.advance(run,1.5),true);
  assert.deepEqual(gl.draws[0].uniforms.uView,still);
  for (let i=1;i<5;i++) {
    renderer.render(game.depart({...game.newShift(),delivered:i}),false);
    assert.equal(gl.draws.length,4);assert.equal(gl.texture,tex);assert.equal(renderer.buffers.block,block);
    assert.equal(gl.draws[0].uniforms.uDay,game.courses[i].lighting.daylight);
    assert.equal(gl.textureUploads,i+1);assert.equal(gl.uploads,first+i*4);
  }
  renderer.render({...run,index:4,pace:'easy'},false);
  assert.equal(gl.uploads,first+18,'only the two bay buffers change on a pace change');
});

test('arrival cameras frame the landmark roof and the van on a phone and a wide display',()=>{
  for(const c of game.courses) {
    const van=c.pose(c.approach),site=c.landmark;
    const ring=(site.outline.length?site.outline:[site.coord]).map(c.local);
    const height=site.id==='mei-ho-house'?19.28:site.id==='lui-seng-chun'?12.88:5.1;
    const points=[[van.x-2.6,0.2,van.z],[van.x+2.6,4,van.z],...ring.flatMap(([x,z])=>[[x,0,z],[x,height,z]])];
    const north=c.local([site.coord[0],site.coord[1]+0.0001]),centre=c.local(site.coord);
    const delta=math.unit(math.sub(north,centre));close(math.dot(delta,c.north),1);
    for(const [width,height] of [[300,240],[660,370],[1120,370]]) {
      const vp=scene.arrivalCamera(c,van,width,height);
      for(const p of points) {
        const [x,y,z]=math.project(vp,p,width,height);
        assert.ok(x>width*0.025 && x<width*0.985 && y>height*0.055 && y<height*0.95 && z>-1 && z<1,site.nameEN);
      }
    }
  }
});

test('opening frame, input help, local CSS and both map credits ship with the double-click entry',()=>{
  const credit='(c) OpenStreetMap contributors';
  assert.ok(html.indexOf('id="last-orders"')<html.indexOf('id="cup-lab"'));
  assert.ok(html.includes(credit) && read('README.md').includes(credit));
  assert.match(html,/Lands Department \/ AMO, Hong Kong SAR Government/);
  assert.match(html,/<dialog[^>]*>[\s\S]*?Last Orders[\s\S]*?<kbd>Space<\/kbd>[\s\S]*?<kbd>P<\/kbd>/);
  assert.doesNotMatch(read('shift.css'),/@import\b|url\s*\(/i);
});
