'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {root, html, loadPage} = require('./support/page.js');
const Geo = require('../mong-kok/map.js');
const Models = require('../mong-kok/models.js');
const Game = require('../mong-kok/shift.js');
const Render = require('../mong-kok/renderer.js');
const M = require('../js/math.js');
const Conditions = require('../js/real-conditions.js');
const entry = 'mong-kok/index.html';
const scope = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'data/osm-mong-kok.js'),'utf8'),scope);
const raw = JSON.parse(JSON.stringify(scope.window.OSM_MONG_KOK));
const district = Geo.create(raw), route = district.route, stops = district.stops;
const close = (a,b,tolerance=1e-6) => assert.ok(Math.abs(a-b)<=tolerance,`${a} vs ${b}`);
function boot(options={}) {
  const p=loadPage({entry,canvasId:'district',...options});
  p.tick(0);
  return p;
}
function memory() {
  const values=new Map();
  return {getItem:key=>values.get(key)??null,setItem:(key,v)=>values.set(key,String(v))};
}
function inside(x,z,plan) {
  return plan.length>=3 && plan.every((p,i)=>{
    const q=plan[(i+1)%plan.length];
    return (q[0]-p[0])*(z-p[1])-(q[1]-p[1])*(x-p[0])<0;
  });
}

test('Mong Kok is a linked local classic-script chapter with the supplied map and visible credits',()=>{
  const page=fs.readFileSync(path.join(root,entry),'utf8');
  assert.match(html,/id="street-shift"[^>]*href="mong-kok\/index.html"/);
  assert.match(html,/777 m · \(c\) OpenStreetMap contributors/);
  assert.match(page,/class="return" href="\.\.\/index.html"/);
  assert.match(page,/<p class="credit">\(c\) OpenStreetMap contributors/);
  const readme=fs.readFileSync(path.join(root,'README.md'),'utf8').split('## Round 1 (Codex)')[1];
  assert.match(readme,/\(c\) OpenStreetMap contributors/);
  for(const [,ref] of page.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    if(ref==='data:,') continue;
    assert.match(ref,/^[\w./-]+$/);
    assert.ok(fs.statSync(path.resolve(root,'mong-kok',ref)).isFile());
  }
  for(const [tag,src] of page.matchAll(/<script\s+defer src="([^"]+)"><\/script>/g)) {
    assert.doesNotMatch(tag,/\basync\b|type="module"/);
    assert.doesNotMatch(fs.readFileSync(path.resolve(root,'mong-kok',src),'utf8'),
      /\b(?:fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon\s*\(|import\s*\()/);
  }
  assert.ok(page.indexOf('data/osm-mong-kok.js')<page.indexOf('src="app.js"'));
});

test('street geometry retains projected metre coordinates, endpoints and sub-metre simplification error',()=>{
  assert.deepEqual(district.origin,{lat:22.318151,lon:114.170399});
  assert.equal(district.roads.length,1176);
  for(const [i,road] of district.roads.entries()) {
    assert.deepEqual(road.pts,raw.roads[i].pts);
    assert.deepEqual(road.points[0],road.pts[0]);assert.deepEqual(road.points.at(-1),road.pts.at(-1));
    if(road.points.length<2) continue;
    for(const p of road.pts) {
      assert.ok(road.points.slice(1).some((q,j)=>Geo.lineDistance(p,road.points[j],q)<=.750001));
    }
  }
  const sample=[[0,0],[1,.05],[2,0],[3,3],[4,3.1],[5,3]];
  assert.deepEqual(Geo.simplify(sample,.2),[sample[0],sample[2],sample[3],sample[5]]);
});

test('the itinerary follows connected OSM carriageways and uses the station, market junction and tower anchors',()=>{
  assert.deepEqual([...new Set(route.segments.map(s=>s.road.name_en))],
    ['Luen Wan Street','Yim Po Fong Street','Argyle Street','Shanghai Street']);
  for(const [i,s] of route.segments.entries()) {
    assert.equal(s.road.walk,false);
    if(i) assert.deepEqual(s.a,route.segments[i-1].b);
    const pts=s.road.pts;
    assert.ok(pts.some((p,j)=>j>0 && ((p===s.a && pts[j-1]===s.b) || (p===s.b && pts[j-1]===s.a))));
  }
  assert.deepEqual(stops.map(s=>s.anchor),[[205.5,-393],[13.1,-149.2],[-187.9,-57.1]]);
  assert.deepEqual(stops.map(s=>s.pose.street),['聯運街','亞皆老街','上海街']);
  close(stops[2].metres,777.2,.2);
  for(const s of stops) assert.ok(Geo.nearestOnRoute(route,s.anchor,s.street).distance<45);
  const first=route.segments[0], p=Geo.poseAt(route,20);
  assert.ok((p.x-first.a[0])*first.dz-(p.z-first.a[1])*first.dx>1,'travels on the left');
  for(let m=1;m<route.length;m+=.5) {
    const a=Geo.poseAt(route,m-.5), b=Geo.poseAt(route,m);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<=.50001,'no position jump at a change of road width');
    assert.ok(Math.cos(a.angle-b.angle)>.96,'no snapping through turns');
  }
});

test('coincident building anchors share an envelope and all tagged heights keep the street metre scale',()=>{
  assert.equal(district.buildings.length,1071);
  assert.equal(district.buildings.filter(b=>b.taggedHeight).length,724);
  const drawn=new Set();
  for(const [i,b] of district.buildings.entries()) {
    const record=raw.buildings[i];
    assert.deepEqual(record.pts,[[b.x,b.z],[b.x,b.z]]);
    if(record.h) assert.equal(b.height,record.h);
    assert.ok(Number.isFinite(b.height) && b.height>0);
    if(b.plan.length<3) continue;
    const key=[b.x,b.z].join(',');
    assert.ok(!drawn.has(key));drawn.add(key);
    assert.ok(b.plan.every(([x,z])=>Math.hypot(x-b.x,z-b.z)<56));
    const area=b.plan.reduce((sum,p,j)=>{const q=b.plan[(j+1)%b.plan.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
    assert.ok(area<-.25,'nondegenerate clockwise envelope');
  }
  assert.ok(drawn.size>=1030);
  const station=district.buildings.find(b=>b.station), tower=district.buildings.find(b=>b.tower);
  assert.ok(station.plan.length>=4 && !station.taggedHeight);
  assert.equal(tower.height,255);assert.ok(tower.taggedHeight && tower.plan.length>=4);
});

test('the static street mesh fits one Uint16 batch with finite, unit-length surface normals and a 255 m crown',()=>{
  const world=Models.buildWorld(district);
  assert.equal(world.length,1);
  assert.ok(world[0].indices.length/3<32000);
  let crown=false;
  for(const mesh of [...world,...Models.buildBus(),...Models.buildDoor(),...Models.buildPassenger()]) {
    assert.ok(mesh.vertices.every(Number.isFinite));assert.ok(mesh.indices instanceof Uint16Array);
    assert.ok(mesh.indices.every(i=>i<mesh.vertices.length/12));
    for(let i=0;i<mesh.vertices.length;i+=12) {
      const v=mesh.vertices;
      close(Math.hypot(v[i+3],v[i+4],v[i+5]),1,1e-5);
      if(v[i+1]===255 && Math.hypot(v[i]+187.9,v[i+2]+57.1)<28) crown=true;
      if(v[i+8]===-3) assert.ok(v[i+4]>.99,'road surface faces the sky');
    }
  }
  assert.ok(crown);
});

test('the chase camera can see the whole bus around the real corners in portrait and landscape',()=>{
  for(let m=0;m<stops[2].metres+8;m+=2) {
    const bus=Geo.poseAt(route,m);
    for(const speed of [0,14]) {
      const back=Geo.poseAt(route,m-10.8-speed*.20);
      for(const t of [0,.25,.5,.75,1]) {
        assert.ok(!district.buildings.some(b=>inside(M.mix(bus.x,back.x,t),M.mix(bus.z,back.z,t),b.plan)),'clear sightline');
      }
      for(const aspect of [.6,2]) {
        const matrix=Render.view(route,m,aspect,false,speed).matrix;
        for(const dx of [-1.05,1.05]) for(const dz of [-3.25,3.25]) for(const y of [.1,2.66]) {
          const c=Math.cos(bus.angle),s=Math.sin(bus.angle);
          const clip=M.transform(matrix,[bus.x+dx*c+dz*s,y,bus.z-dx*s+dz*c,1]);
          assert.ok(clip[3]>0 && Math.abs(clip[0]/clip[3])<.95 && Math.abs(clip[1]/clip[3])<.95);
        }
      }
    }
  }
  for(const aspect of [.6,2]) {
    const matrix=Render.view(route,0,aspect,true,0).matrix;
    for(const [x,y,z] of [[-187.9,255,-57.1],...stops.map(s=>[s.pose.x,3,s.pose.z])]) {
      const clip=M.transform(matrix,[x,y,z,1]);assert.ok(Math.max(Math.abs(clip[0]),Math.abs(clip[1]))<clip[3]);
    }
  }
});

test('throttle, coasting and brake priority give consistent metre-scale motion at different frame rates',()=>{
  const runs=[30,60,120].map(hz=>{
    const s=Game.create(stops);Game.start(s);
    for(let i=0;i<2*hz;i++) Game.advance(s,1/hz,true);
    const speed=s.speed; Game.advance(s,.1);assert.ok(s.speed<speed);
    for(let i=0;i<hz*2;i++) Game.advance(s,1/hz,true,true);
    close(s.speed,0);return s.metres;
  });
  close(runs[0],runs[1]);close(runs[2],runs[1],.015);
  const s=Game.create(stops,'express');Game.start(s);Game.advance(s,4,true);
  close(Game.remaining(s),91);assert.ok(s.metres<.2);
  const before={...s};Game.advance(s,NaN,true);Game.advance(s,-1);assert.deepEqual(s,before);
});

test('doors require an active stationary bus in the current bay and award just one accuracy grade',()=>{
  const s=Game.create(stops);assert.equal(Game.openDoors(s),false);Game.start(s);
  assert.equal(Game.openDoors(s),false);
  s.metres=stops[0].metres;s.speed=2;assert.equal(Game.openDoors(s),false);assert.equal(Game.cue(s),'brake');
  s.speed=0;assert.equal(Game.cue(s),'doors');assert.ok(Game.openDoors(s));assert.equal(Game.openDoors(s),false);
  assert.equal(s.scores[0].points,100);
  Game.advance(s,.8,true);Game.pause(s);Game.advance(s,60,true);close(s.doorTime,.8);
  Game.resume(s);Game.advance(s,.8,true);assert.equal(s.stop,1);close(s.speed,0);
  s.metres=stops[1].metres+Game.allowance(s); assert.ok(Game.openDoors(s));assert.equal(s.scores[1].points,53);
});

test('overshooting offers a bounded retry, shrinking bays and a five-second Express penalty',()=>{
  for(const mode of ['practice','express']) {
    const s=Game.create(stops,mode);Game.start(s);s.metres=stops[0].metres+Game.allowance(s)+.01;
    Game.advance(s,.1);assert.equal(s.phase,'missed');
    const before=s.elapsed;Game.advance(s,120,true);close(s.elapsed,before);Game.retry(s);
    close(s.metres,stops[0].metres-38);close(s.elapsed,before+(mode==='express'?5:0));
    const firstWindow=Game.allowance(s); s.metres=stops[0].metres;
    assert.ok(Game.openDoors(s));assert.equal(s.scores[0].points,88);
    Game.advance(s,2);assert.ok(Game.allowance(s)<firstWindow);
  }
  const s=Game.create(stops,'express');s.phase='missed';s.elapsed=92;Game.retry(s);
  assert.equal(s.outcome,'timeout');assert.equal(s.phase,'result');close(Game.remaining(s),0);
});

test('both shifts can be completed through pedals and doors without changing the simulated position',()=>{
  for(const mode of ['practice','express']) {
    const s=Game.create(stops,mode);Game.start(s);
    for(let i=0;i<7200 && s.phase!=='result';i++) {
      const left=Game.distanceLeft(s), slow=left<s.speed*s.speed/11+.09*s.speed+.30;
      if(Game.cue(s)==='doors' && Math.abs(left)<1) Game.openDoors(s);
      Game.advance(s,1/60,!slow,slow);
    }
    assert.equal(s.outcome,'complete');assert.equal(s.scores.length,3);
    assert.ok(s.scores.every(grade=>grade.error<1 && grade.misses===0));
    assert.ok(s.elapsed<95);assert.ok(Game.total(s)>=280);
  }
});

test('the last accepted boarding freezes the time bonus, and expiry before boarding yields a partial result',()=>{
  const s=Game.create(stops,'express');Game.start(s);
  for(let i=0;i<3;i++) {
    s.metres=stops[i].metres;if(i===2) s.elapsed=94.95;
    assert.ok(Game.openDoors(s));Game.advance(s,2);
  }
  assert.equal(s.outcome,'complete');close(s.elapsed,94.95);assert.equal(Game.total(s),300);
  const late=Game.create(stops,'express');Game.start(late);Game.advance(late,120);
  assert.equal(late.outcome,'timeout');assert.equal(Game.openDoors(late),false);
});

test('personal bests survive replay, stay separate by difficulty and tolerate denied or damaged storage',()=>{
  const disk=memory(), s=Game.create(stops);
  s.scores=[{points:90},{points:94},{points:88}];s.outcome='complete';
  assert.deepEqual(Game.record(disk,s),{best:272,saved:true});
  s.scores=[];assert.equal(Game.record(disk,s).best,272);assert.equal(Game.readBest(disk,'express'),0);
  const denied={getItem(){throw Error('private');},setItem(){throw Error('private');}};
  assert.deepEqual(Game.record(denied,s),{best:0,saved:false});
  for(const garbage of ['not a number','Infinity','-1','400','3.2']) assert.equal(Game.readBest({getItem:()=>garbage},'practice'),0);
});

test('the live page renders dated light, an active bay and passengers without re-uploading the district',()=>{
  const p=boot({width:960,height:540});p.ready();
  const before=p.gl.buffers.length, uploads=p.gl.buffers.map(b=>b.uploads);
  assert.equal(p.gl.programs.length,2);assert.ok(p.gl.draws.length<=7);
  const world=p.gl.draws.find(d=>d.indexed);
  assert.ok(world.count>50000);assert.equal(world.uniforms.uBaySize[0],12);
  const sun=Conditions.sunAt(Conditions.sunsetMinute-5).direction;
  world.uniforms.uSun.forEach((v,i)=>close(v,sun[i]));
  assert.equal(p.id('street-en').textContent,'Luen Wan Street');
  assert.equal(p.id('route-length').textContent,'0.78 km');assert.equal(p.frames.size,0);
  const old=world.uniforms.uProjection;
  p.key('v');p.tick(0);assert.notDeepEqual(p.gl.draws.find(d=>d.indexed).uniforms.uProjection,old);
  p.key('Enter');p.tick(0);p.key('w');p.tick(160);
  assert.ok(p.gl.draws[1].uniforms.uDay[0]<world.uniforms.uDay[0]);
  assert.equal(p.gl.buffers.length,before);assert.deepEqual(p.gl.buffers.map(b=>b.uploads),uploads);
  assert.deepEqual(p.errors,[]);
});

test('keyboard, pointer cancellation, pause, blur and a hidden tab share one clock and never leave a pedal down',()=>{
  const p=boot();p.ready();
  p.id('difficulty').value='express';p.id('difficulty').emit('change');p.tick(0);
  p.key('Enter');p.tick(0);assert.equal(p.id('timer').textContent,'1:35');
  p.key('ArrowUp',{target:p.id('difficulty')});p.tick(100);assert.equal(p.id('speed').textContent,'00');
  p.id('gas').emit('pointerdown',{button:0,pointerId:4});p.tick(200);p.tick(200);
  assert.ok(Number(p.id('speed').textContent)>0);
  p.id('gas').emit('pointercancel',{pointerId:4});p.tick(100);assert.equal(p.id('gas').classList.contains('held'),false);
  p.key('w');p.tick(200);p.win.emit('blur');p.tick(0);
  const speed=p.id('speed').textContent,clock=p.id('timer').textContent;
  assert.match(p.id('notice-label').textContent,/PAUSED/);assert.equal(p.frames.size,0);
  p.document.hidden=true;p.document.emit('visibilitychange');p.tick(120000);
  p.document.hidden=false;p.document.emit('visibilitychange');p.tick(0);
  assert.equal(p.id('timer').textContent,clock);
  p.id('notice-action').emit('click');p.tick(0);assert.equal(p.id('speed').textContent,speed);
  assert.equal(p.id('gas').classList.contains('held'),false);assert.ok(p.id('curtain').hidden);
  p.key(' ');p.tick(0);assert.match(p.id('signal').textContent,/Reach the marked bay/);
  p.id('shift-help').open=true;p.id('shift-help').emit('toggle');p.tick(0);
  assert.equal(p.frames.size,0);assert.equal(p.id('notice-label').textContent,'PAUSED');
  p.id('notice-action').emit('click');p.tick(0);assert.equal(p.id('shift-help').open,false);
  p.key('p');p.tick(0);assert.equal(p.frames.size,0);
});

test('all three stops, scoring, replay and persistent records work from the actual on-screen controls',()=>{
  const storage=memory(), p=boot({storage,width:400,height:550});p.ready();
  p.id('difficulty').value='express';p.id('difficulty').emit('change');p.tick(0);
  p.id('start').emit('click');p.tick(0);
  let held=null;
  for(let i=0;i<650 && p.id('curtain').hidden;i++) {
    const speed=Number(p.id('speed').textContent)/3.6, left=parseInt(p.id('distance').textContent,10);
    const wanted=p.id('gas').disabled?null:left<=speed*speed/11+speed*.26+1.5?'brake':'gas';
    if(held!==wanted || (wanted && !p.id(wanted).classList.contains('held'))) {
      if(held) p.id(held).emit('pointerup',{pointerId:8});
      if(wanted) p.id(wanted).emit('pointerdown',{button:0,pointerId:8});
      held=wanted;
    }
    if(p.id('doors').classList.contains('available')) p.id('doors').emit('click');
    p.tick(160);
  }
  assert.equal(p.id('notice-label').textContent,'SHIFT COMPLETE');
  assert.equal(p.id('stop-count').textContent,'3 / 3');
  assert.match(p.id('grade-2').textContent,/✓ \d+/);const best=p.id('best').textContent;
  p.id('notice-action').emit('click');p.tick(0);assert.ok(!p.id('setup').hidden);
  assert.equal(p.id('grade-0').textContent,'—');assert.equal(p.id('best').textContent,best);
  const again=boot({storage});again.id('difficulty').value='express';again.id('difficulty').emit('change');again.tick(0);
  assert.equal(again.id('best').textContent,best);
});

test('context loss pauses a shift, restores the same location and releases resources on a failed upload',()=>{
  const p=boot();p.ready();p.key('Enter');p.tick(0);p.key('w');p.tick(200);
  const bus=p.gl.draws[1].uniforms.uBus;
  const lost=p.canvas.emit('webglcontextlost');assert.ok(lost.defaultPrevented);assert.equal(p.frames.size,0);
  assert.ok(p.id('gas').disabled);p.tick(20000);
  p.canvas.emit('webglcontextrestored');p.tick(0);p.ready();
  assert.equal(p.id('notice-label').textContent,'PAUSED');assert.deepEqual(p.gl.draws[1].uniforms.uBus,bus);
  const failed=boot({missingBufferAt:4});assert.equal(failed.canvas.dataset.status,'unavailable');
  assert.ok([...failed.gl.programs,...failed.gl.buffers].every(h=>h.deleted));
  assert.equal(failed.frames.size,0);assert.ok(failed.id('start').disabled);
});

test('the harbour field book guides the next uncollected landmark and connects a full book to the street shift',()=>{
  const p=loadPage({reduced:true});p.ready();p.id('real-mode').emit('click');p.tick(0);
  assert.ok(p.id('real-next-subject').hidden && p.id('real-book-complete').hidden);
  p.id('real-guide').emit('click');
  for(let i=0;i<6;i++) {
    p.key('c');p.tick(0);assert.equal(p.id('real-count').textContent,(i+1)+' / 6');
    if(i<5) {
      assert.equal(p.id('real-next-subject').hidden,false);p.id('real-next-subject').emit('click');p.tick(0);
      assert.equal(p.id('real-next-subject').hidden,true);
    }
  }
  assert.equal(p.id('real-book-complete').hidden,false);assert.equal(p.id('real-book-complete').href,entry);
  p.id('real-mode').emit('click');p.id('start-challenge').emit('click');
  assert.ok(p.id('street-shift').emit('click').defaultPrevented);
  p.id('end-challenge').emit('click');assert.equal(p.id('street-shift').emit('click').defaultPrevented,false);
});
