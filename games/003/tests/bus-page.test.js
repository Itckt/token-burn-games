'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {boot, root} = require('./harness/page');
const {recordingGL} = require('./harness/gl');
const fs = require('node:fs'), path = require('node:path');

function change(p, id, value) {
  const menu = p.byId(id);
  menu.value = value;
  menu.emit('change');
}
function driveFromCues(p) {
  p.click('bus-action');
  for (let frame = 0; frame < 2000 && p.renderer.busRun.phase === 'running'; frame++) {
    const guidance = p.byId('bus-guidance').textContent;
    if (guidance.includes('Brake now') || guidance.includes('Depart')) p.key(' ');
    p.frame(1000/30);
  }
}

test('the driving controls leave the battle, hand and RNG frozen, then restore live or paused play', () => {
  const p = boot();
  p.key('3'); p.key('q'); p.advance(12);
  p.click('bus-tab');
  const match = JSON.stringify(p.match), random = p.match.random.state();
  assert.equal(p.byId('bus-panel').hidden,false);
  assert.equal(p.byId('bus-tab').getAttribute('aria-pressed'),'true');
  assert.equal(p.byId('bus-destination-en').textContent,'Fessenden Road');
  assert.equal(p.byId('bus-stops').children.length,3);
  assert.equal(p.byId('bus-range').textContent,'距站牌 33 m');
  assert.ok(p.byId('lane-a').disabled);
  assert.equal(p.doc.activeElement,p.byId('bus-action'));
  assert.equal(p.key(' ',{target:p.byId('bus-action')}).defaultPrevented,false,'allow the native Space-to-click activation');
  assert.equal(p.renderer.busRun.phase,'ready','a native button must not also issue a keydown command');
  for (const key of ['1','q','e','x','f','c']) p.key(key);
  p.byId('field').emit('click',{clientX:382,clientY:210});
  p.key(' '); p.advance(90);
  assert.ok(p.renderer.busRun.speed>0);
  assert.equal(JSON.stringify(p.match),match);
  assert.equal(p.match.random.state(),random);
  p.key('p');
  const paused = structuredClone(p.renderer.busRun);
  p.advance(30);
  assert.deepEqual(p.renderer.busRun,paused);
  p.key('Escape');
  assert.equal(p.byId('bus-panel').hidden,true);
  assert.equal(p.match.phase,'playing');
  assert.equal(p.byId('deploy-name').textContent,'Prism Wasp');
  p.key('p'); p.click('bus-tab'); p.frame();
  assert.equal(p.renderer.busRun.phase,'paused');
  p.click('battle-tab');
  assert.equal(p.match.phase,'paused');
});

test('the timed duty can be won from on-screen cues alone, records its result and offers a fresh run', () => {
  const values = new Map(), storage = {getItem:k=>values.get(k) ?? null,setItem:(k,v)=>values.set(k,v)};
  const p = boot({storage});
  p.byId('field').clientWidth=320; p.byId('field').clientHeight=260;
  p.click('bus-tab');
  change(p,'bus-duty','timetable');
  assert.equal(p.byId('bus-time').textContent,'1:00');
  assert.match(p.byId('bus-goal').textContent,/4 米/);
  driveFromCues(p);
  assert.equal(p.renderer.busRun.phase,'complete');
  assert.equal(p.byId('bus-destination-en').textContent,'3 / 3 stops served');
  assert.ok(p.byId('bus-stops').children.every(row=>row.dataset.state==='served'));
  assert.match(p.byId('bus-best').textContent,/最快班次/);
  assert.ok(Number(values.get('rift-relay.bus.timetable'))<60);
  assert.equal(p.match.phase,'ready');
  const best = p.byId('bus-best').textContent;
  p.key(' ');
  assert.equal(p.renderer.busRun.phase,'ready');
  assert.equal(p.renderer.busRun.served.length,0);
  assert.equal(p.byId('bus-best').textContent,best);
  const again=boot({storage});
  again.click('bus-tab');
  assert.match(again.byId('bus-best').textContent,/335 米/,'practice has a separate record');
  change(again,'bus-duty','timetable');
  assert.equal(again.byId('bus-best').textContent,best);
  const otherTab = (Number(values.get('rift-relay.bus.timetable')) - .5).toFixed(1);
  values.set('rift-relay.bus.timetable',otherTab);
  driveFromCues(again);
  assert.equal(values.get('rift-relay.bus.timetable'),otherTab);
  assert.ok(again.byId('bus-best').textContent.includes(otherTab));
});

test('a missed stop can be retried by touch and a paused service can change duty after resetting', () => {
  const p = boot({storage:{getItem(){throw Error('unavailable');},setItem(){throw Error('unavailable');}}});
  p.click('bus-tab'); p.click('bus-action'); p.advance(35,250);
  assert.equal(p.renderer.busRun.phase,'missed');
  assert.equal(p.byId('bus-duty').disabled,true);
  assert.match(p.byId('bus-action').textContent,/Retry/);
  const missedAt = p.renderer.busRun.elapsed;
  p.click('bus-action');
  assert.equal(p.renderer.busRun.elapsed,missedAt+3);
  assert.equal(p.renderer.busRun.misses,1);
  p.click('pause-button');
  p.click('bus-reset');
  assert.equal(p.byId('bus-duty').disabled,false);
  change(p,'bus-duty','timetable');
  driveFromCues(p);
  assert.equal(p.renderer.busRun.phase,'complete');
  assert.match(p.byId('bus-best').textContent,/最快班次/);
});

test('help, backgrounding and graphics loss park the bus and preserve the suspended battle', () => {
  const p = boot(); p.key('q'); p.advance(8); p.click('bus-tab'); p.key(' '); p.advance(35);
  p.key('?');
  assert.equal(p.byId('dialog').open,true);
  assert.equal(p.renderer.busRun.phase,'paused');
  const position = p.renderer.busRun.meters;
  p.key(' '); p.advance(15);
  p.click('dialog-done');
  assert.equal(p.renderer.busRun.meters,position);
  p.key(' '); p.doc.hidden=true; p.doc.emit('visibilitychange'); p.frame(40000);
  p.doc.hidden=false; p.doc.emit('visibilitychange'); p.frame();
  assert.equal(p.renderer.busRun.phase,'paused');
  assert.equal(p.renderer.busRun.meters,position);
  p.click('bus-action'); p.byId('field').emit('webglcontextlost'); p.frame(5000);
  assert.equal(p.byId('bus-action').disabled,true);
  p.byId('field').emit('webglcontextrestored'); p.frame();
  assert.equal(p.renderer.busRun.phase,'paused');
  assert.equal(p.renderer.busRun.meters,position);
  p.click('battle-tab');
  assert.equal(p.match.phase,'paused','an interrupted session requires an explicit battle resume');
});

test('switching from a replay to the bus preserves the replay cursor, orders and prior playback state', () => {
  const p=boot();
  p.click('match-setup'); change(p,'setup-mode','watch'); p.click('dialog-done');
  p.key('q'); p.advance(240,250); p.click('watch-replay'); p.advance(16);
  const position=p.byId('replay-seek').value;
  p.click('bus-tab'); p.click('bus-action'); p.advance(120);
  assert.equal(p.byId('replay-seek').value,position);
  p.click('battle-tab');
  assert.equal(p.byId('phase-text').textContent,'REPLAY');
  p.advance(15);
  assert.ok(Number(p.byId('replay-seek').value)>Number(position));
  p.key('p'); p.click('bus-tab'); p.key('Escape');
  assert.equal(p.byId('phase-text').textContent,'REPLAY PAUSED');
});

test('the actual offline script entry draws headlights, road paint, bays and bus from cached meshes across views and weather', () => {
  const g=recordingGL(), p=boot({entry:true,gl:g.gl}), events=[];
  const proto=p.context.Rift.Renderer.prototype, draw=proto.draw;
  let renderer;
  proto.draw=function(name,...args) { renderer=this; events.push(name); return draw.call(this,name,...args); };
  const uploads=g.uploads.length;
  p.click('bus-tab'); p.frame();
  assert.deepEqual(events,['city','bus-road','bus-bay','bus-bay','bus-bay','bus']);
  const lamps=g.programs[0].values.get('uHeadlights');
  assert.ok(Math.abs(Math.hypot(lamps[2],lamps[3])-1)<1e-6);
  p.click('bus-action'); p.advance(90);
  assert.notDeepEqual(g.programs[0].values.get('uHeadlights'),lamps);
  const match=JSON.stringify(renderer.busRun);
  p.key('v'); change(p,'scene-preset','july-rain'); events.length=0; p.frame(0);
  assert.equal(JSON.stringify(renderer.busRun),match);
  assert.equal(renderer.busOverview,true);
  assert.equal(events.at(-1),'rain');
  assert.equal(g.uploads.length,uploads);
  assert.equal(g.draws.at(-1).framebuffer,null);
  p.key('Escape'); p.frame();
  assert.ok(events.includes('board'));
  assert.deepEqual(g.programs[0].values.get('uHeadlights'),[0,0,0,0]);
  assert.equal(p.byId('map-attribution').querySelector('a').textContent,'(c) OpenStreetMap contributors');
  assert.match(fs.readFileSync(path.join(root,'README.md'),'utf8'),/\(c\) OpenStreetMap contributors/);
});

test('reduced motion uses a fixed overview while the vehicle and stop readout still move', () => {
  const p=boot({reduced:true}); p.click('bus-tab'); p.frame();
  const vp=p.renderer.camera.vp, before=p.byId('bus-range').textContent;
  p.key('v'); p.click('bus-view'); p.key(' '); p.advance(100);
  assert.equal(p.byId('bus-view').disabled,true);
  assert.deepEqual(p.renderer.camera.vp,vp);
  assert.notEqual(p.byId('bus-range').textContent,before);
  assert.ok(p.byId('bus-pins').children.filter(pin=>pin.className==='bus-stop-pin').every(pin=>!pin.hidden));
});

test('a stationary district camera reuses label layout and refreshing the viewport reprojects it', () => {
  const p=boot(), project=p.renderer.project.bind(p.renderer);
  let calls=0;
  p.renderer.project=(...args)=>{calls++;return project(...args);};
  p.key('g'); p.frame();
  const first=calls;
  assert.ok(first>3);
  p.advance(30);
  assert.equal(calls,first);
  p.byId('field').clientWidth=700;
  p.frame(); assert.ok(calls>first);
});
