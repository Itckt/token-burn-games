'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/pilot.js');
const Site = require('../src/site-data.js');
const raw = require('../data/osm-western-source.json');
const {boot} = require('./offline-page.js');
const {near} = require('./round.js');

function open(p) {
  const v=p.views.at(-1), render=v.renderPilot;
  let run;
  v.renderPilot=function(r,...args) { run=r; return render.call(this,r,...args); };
  p.id('pilot-open').emit('click'); p.frame(); assert.ok(run);
  return () => run;
}
function timed(p) {
  const b=p.id('dialog-content').querySelectorAll('button').find(b=>b.textContent.includes('Timed'));
  b.emit('click'); p.frame(); assert.equal(b.getAttribute('aria-pressed'),'true');
}

test('the watch uses three source berth positions, water-side mooring pockets and true compass headings',()=>{
  assert.deepEqual(P.stops.map(s=>s.ref),['WD-06','WD-13','WD-24']);
  for (const stop of P.stops) {
    const node=raw.elements.find(n=>n.type==='node' && n.id===stop.osmId);
    assert.deepEqual(stop.coordinates,[node.lon,node.lat]);
    near(Math.hypot(stop.target.x-stop.x,stop.target.z-stop.z),9);
    assert.ok(P.clearance(stop.target).metres>P.hullRadius);
  }
  const r=P.create(), [a,b]=P.stops;
  near(P.knot,1.852/3.6,1e-12);
  assert.equal(P.nextMark(r),a.target);
  const [lon,lat]=Site.geographic(r), [toLon,toLat]=Site.geographic(a.target);
  const expected=Math.atan2((toLon-lon)*Math.cos(Site.origin[1]*Math.PI/180),toLat-lat)*180/Math.PI;
  near(P.bearing(r.yaw),(expected+360)%360);
  Object.assign(r,a.target); r.calls.push({ref:a.ref,time:1});
  assert.equal(P.nextMark(r),P.turningMark,'do not point through the headland to the second berth');
  Object.assign(r,P.turningMark); assert.equal(P.nextMark(r),b.target);
});

test('tying needs uninterrupted braking and alignment; a final partial tick can make the last call',()=>{
  const r=P.create('timed'), stop=P.stops[0];
  Object.assign(r,stop.target,{yaw:stop.yaw+Math.PI/2});
  P.step(r,{brake:true},.1); assert.equal(r.hold,0);
  r.yaw=stop.yaw+Math.PI; P.step(r,{brake:true},.1); near(r.hold,.1);
  P.step(r,{},.1); assert.equal(r.hold,0);
  r.speed=3; P.step(r,{brake:true},.1); assert.equal(r.hold,0);
  r.speed=0;
  for (let i=0;i<11;i++) P.step(r,{brake:true},.1);
  assert.equal(r.calls.length,0);
  P.step(r,{brake:true},.1); assert.equal(r.calls[0].ref,stop.ref);
  const end=P.stops[2],limit=P.watches.timed.limit;
  r.calls.push({ref:P.stops[1].ref,time:40});
  Object.assign(r,end.target,{yaw:end.yaw,hold:P.tieTime-.01,elapsed:limit-.01});
  P.step(r,{brake:true},.1); assert.equal(r.phase,'complete'); near(r.calls[2].time,limit);
  const final=JSON.stringify(r); P.step(r,{throttle:1}); assert.equal(JSON.stringify(r),final);
});

test('the ticket opens a lazy district and a player can reach and moor at the first berth with the helm keys',()=>{
  const p=boot(),v=p.views[0];
  p.id('pick-relay').emit('click'); p.id('scene-golden').emit('click'); p.frame();
  const g=p.matches.at(-1),deck=g.deck,light=v.light,uploads=v.gl.staticUploads;
  assert.equal(v.district,undefined);
  const state=open(p);
  assert.equal(p.id('game').inert,true); assert.equal(g.phase,'paused');
  assert.match(p.id('dialog-content').textContent,/WD-06.*WD-13.*WD-24/);
  assert.ok(p.id('pilot-ticket-art').ink.calls && p.id('pilot-chart').ink.calls);
  assert.equal(v.gl.staticUploads,uploads+4,'shared district and sea, plus launch and berth fittings');
  timed(p); assert.equal(p.id('pilot-clock').textContent,'01:20');
  p.action('開船 · Cast off'); p.frame(); const r=state();
  assert.equal(r.watch,'timed'); assert.equal(p.doc.activeElement,p.id('arena'));
  assert.equal(p.id('pilot-range').textContent,Math.round(P.approach(r).distance)+' m');
  assert.equal(parseInt(p.id('pilot-heading').textContent,10),Math.round(P.bearing(r.yaw))%360);
  p.key('KeyG'); p.key('KeyC'); p.pointer('pointerdown',250,200); p.key('KeyW');
  for (let i=0;i<80 && P.approach(r).distance>18;i++) p.frame(1,100);
  assert.ok(P.approach(r).distance<=18); assert.ok(r.speed>10);
  assert.equal(p.id('pilot-speed').textContent,(r.speed/P.knot).toFixed(1)+' kn');
  p.up('KeyW'); p.key('Space'); p.frame(34,100); p.up('Space');
  assert.equal(r.calls[0].ref,'WD-06'); assert.equal(p.id('pilot-count').textContent,'1 / 3');
  assert.equal(p.id('pilot-ref').textContent,'WD-13'); assert.match(p.id('pilot-course').textContent,/Mark/);
  assert.equal(g.elapsed,0); assert.equal(g.actors[0].shots,0); assert.equal(v.gl.staticUploads,uploads+4);
  p.id('pilot-help').emit('click'); p.action('返回貨場'); p.frame();
  assert.equal(g.phase,'ready'); assert.equal(g.deck,deck); assert.equal(v.light,light);
  assert.equal(p.doc.activeElement,p.id('pilot-open'));
  const map=v.district.map; p.id('courier-open').emit('click'); p.frame();
  assert.equal(v.district.map,map); assert.equal(v.gl.staticUploads,uploads+7,'only the three courier-specific meshes are new');
});

test('hidden tabs and context recovery preserve the watch but release helm keys and button latches',()=>{
  const p=boot(),state=open(p); p.action('開船 · Cast off'); p.frame();
  const r=state(); p.id('pilot-ahead').emit('click'); p.key('ArrowRight'); p.frame(4,80);
  assert.ok(r.speed>0); assert.equal(p.id('pilot-ahead').getAttribute('aria-pressed'),'true');
  assert.equal(p.id('pilot-starboard').getAttribute('aria-pressed'),'true');
  p.doc.hidden=true; p.doc.emit('visibilitychange'); const saved=JSON.stringify(r);
  assert.equal(p.pending(),0); p.frame(1,60000);
  p.doc.hidden=false; p.doc.emit('visibilitychange'); p.frame();
  p.id('arena').emit('webglcontextlost'); p.id('arena').emit('webglcontextrestored'); p.frame(4,200);
  assert.match(p.id('dialog-title').textContent,/Paused/); assert.equal(JSON.stringify(r),saved);
  assert.equal(p.views.length,2); assert.equal(p.pending(),0);
  const speed=r.speed,t=r.elapsed;
  p.action('繼續 · Resume'); p.frame(1,60000); near(r.elapsed,t);
  p.frame(1,60000); near(r.elapsed,t+.1); assert.ok(r.speed<speed,'boat coasts, not stuck on the throttle');
  for (const id of ['ahead','starboard']) assert.equal(p.id('pilot-'+id).getAttribute('aria-pressed'),'false');
  p.id('motion').emit('click'); const clock=p.views[1].clock; p.frame(3);
  assert.equal(p.views[1].clock,clock); assert.ok(r.elapsed>t+.1);
  p.win.emit('blur'); p.frame(); assert.equal(p.pending(),0); assert.match(p.id('dialog-title').textContent,/Paused/);
});

test('a failed pilot shadow is retryable; an expired watch can restart and a complete log survives restoration',()=>{
  const p=boot(),v=p.views[0],gl=v.gl,arenaMap=v.map;
  gl.options.failCompile=true; p.id('pilot-open').emit('click'); p.frame();
  assert.equal(p.matches[0].phase,'ready'); assert.equal(p.id('overlay').hidden,true);
  assert.equal(v.map,arenaMap); assert.equal(v.district.map,null);
  assert.match(p.id('combat-feedback').textContent,/pilot ticket again/);
  const uploads=gl.staticUploads; gl.options.failCompile=false;
  const state=open(p); assert.equal(gl.staticUploads,uploads);
  timed(p); p.action('開船 · Cast off'); p.frame(); state().elapsed=P.watches.timed.limit-.01;
  p.frame(1,100); assert.equal(state().phase,'expired'); assert.match(p.id('dialog-title').textContent,/Time up/);
  p.action('再試 · Retry'); p.frame(); const r=state(); assert.equal(r.calls.length,0); near(r.elapsed,0);
  for (const s of P.stops) {
    Object.assign(r,s.target,{yaw:s.yaw}); p.key('Space'); p.frame(13,100); p.up('Space');
  }
  assert.equal(r.phase,'complete'); assert.equal(p.id('pilot-count').textContent,'3 / 3');
  const text=p.id('dialog-content').textContent;
  p.id('arena').emit('webglcontextlost'); p.id('arena').emit('webglcontextrestored'); p.frame();
  assert.match(p.id('dialog-title').textContent,/Watch complete/); assert.equal(p.id('dialog-content').textContent,text);
  p.action('返回貨場'); p.key('Enter',{target:p.id('arena')}); p.frame(3);
  assert.equal(p.matches[0].phase,'playing'); assert.ok(p.matches[0].elapsed>0);
});
