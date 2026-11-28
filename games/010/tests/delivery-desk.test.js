'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {html,openPage}=require('./support/page');
const fs=require('node:fs'), path=require('node:path');
const phase=p=>p.$('delivery-room').dataset.phase;
const click=(p,id)=>p.$(id).click();
function until(p,condition,limit=1800) {
  for (let i=0;i<limit;i++) {
    if (condition()) return;
    p.win.tick(40);
  }
  assert.fail('condition not reached, docket phase '+phase(p));
}
function deliver(p,i) {
  click(p,'run-action');
  until(p,()=>Number(p.$('run-distance').textContent)<=Number(p.$('run-brakedist').textContent));
  assert.equal(phase(p),'riding');
  if (i===1) p.$('run-stage').click(); else click(p,'run-action');
  assert.equal(phase(p),'braking'); assert.equal(p.$('run-action').getAttribute('aria-disabled'),'true');
  until(p,()=>phase(p)!=='braking');
  assert.equal(phase(p),i===2 ? 'complete' : 'delivered');
}

test('the opening docket has a real address, a playable goal, a local indoor entrance and visible OSM credit',()=>{
  const p=openPage({reduced:true});
  assert.equal(phase(p),'ready'); assert.equal(p.$('run-stop').textContent,'街市街 × 廟街');
  assert.equal(p.$('run-number').textContent,'01 / 03'); assert.equal(p.$('run-length').textContent,'234 m');
  assert.equal(p.$('run-distance').textContent,'46'); assert.match(p.$('run-help-en').textContent,/Brake.*green/);
  assert.equal(p.$('shop-link').getAttribute('href'),'#shop-desk');
  assert.ok(!p.$('run-canvas').hidden && p.$('run-plan').hidden);
  assert.equal(p.$('run-stop-0').getAttribute('aria-current'),'step');
  assert.match(html,/<small>\(c\) OpenStreetMap contributors<\/small>/);
  const readme=fs.readFileSync(path.join(__dirname,'../README.md'),'utf8');
  assert.match(readme,/^## Round 1 \(Codex\)/m); assert.match(readme,/\(c\) OpenStreetMap contributors/);
  assert.deepEqual(p.errors,[]);
});

test('the entire delivery can be played using the 2D fallback, including receipts, replay and separate saved bests',()=>{
  const saved=new Map(), storage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,String(v))};
  const p=openPage({noWebGL:true,storage});
  assert.ok(p.$('run-canvas').hidden && !p.$('run-plan').hidden);
  assert.equal(p.$('run-plan').paper.depth,0); assert.ok(p.$('run-camera').hidden);
  click(p,'run-express');
  assert.ok(p.$('brake-scale').hidden); assert.equal(p.$('run-express').getAttribute('aria-pressed'),'true');
  for (let i=0;i<3;i++) {
    deliver(p,i);
    assert.equal(p.$('run-stop-'+i).dataset.mark,'served');
    assert.equal(p.$('run-pin-'+i).textContent,'✓');
    assert.equal(p.$('earned-badges').children.length,Number(i===2));
  }
  const score=Number(p.$('run-score').textContent);
  assert.ok(score>660 && score<=750); assert.equal(p.$('run-receipt').children.length,3);
  assert.ok(!p.$('run-receipt').hidden && p.$('trip-meter').hidden);
  assert.equal(p.win.frames.size,0); assert.equal(p.$('run-best').textContent,'最佳 '+score);
  const next=openPage({noWebGL:true,storage});
  assert.equal(next.$('earned-badges').children[0].textContent,'街坊送茶員');
  assert.equal(next.$('discovery-count').textContent,'0 / 10');
  assert.equal(next.$('run-best').textContent,'最佳 —'); click(next,'run-express');
  assert.equal(next.$('run-best').textContent,'最佳 '+score);
  click(p,'run-action'); assert.equal(phase(p),'riding'); assert.equal(p.$('run-score').textContent,'0');
  assert.ok(p.$('run-receipt').hidden && !p.$('trip-meter').hidden);
});

test('Space acts once, an early brake explains how to recover and a guided handoff signals the braking window',()=>{
  const p=openPage({noWebGL:true}), button=p.$('run-action');
  const key=(target,repeat=false)=>target.emit('keydown',{key:' ',repeat});
  assert.ok(key(button).defaultPrevented); assert.equal(phase(p),'riding');
  assert.ok(key(button,true).defaultPrevented); assert.equal(phase(p),'riding');
  key(p.$('run-stage')); until(p,()=>phase(p)==='missed');
  assert.match(p.$('run-help').textContent,/早停.*m.*遲/);
  assert.match(p.$('run-help-en').textContent,/Too early/);
  key(button); until(p,()=>button.dataset.cue==='true');
  assert.match(p.$('run-help-en').textContent,/Brake now/);
  key(button); until(p,()=>phase(p)==='delivered');
  assert.ok(Number(p.$('run-score').textContent)<=200,'first-try bonus spent on that cup');
  click(p,'run-exit'); assert.equal(phase(p),'ready'); assert.equal(p.win.frames.size,0);
});

test('a missed automatic stop has late feedback and never issues a receipt until a successful handoff',()=>{
  const p=openPage({noWebGL:true});
  click(p,'run-action'); until(p,()=>phase(p)==='missed');
  assert.match(p.$('run-help').textContent,/過咗站.*m.*早/);
  assert.equal(p.$('run-stop-0').dataset.mark,'current'); assert.equal(p.$('run-score').textContent,'0');
  assert.equal(p.$('run-road-en').textContent,'MARKET STREET');
  deliver(p,0); assert.equal(p.$('run-stop-0').dataset.mark,'served');
});

test('blur, hidden tabs, help, café focus and manual pause freeze the bike until an explicit resume',()=>{
  const p=openPage({noWebGL:true});
  click(p,'run-action'); p.win.tick(); p.win.tick(100);
  const interruptions=[
    [()=>p.win.emit('blur'),()=>p.win.emit('focus')],
    [()=>{p.doc.hidden=true; p.doc.emit('visibilitychange');},()=>{p.doc.hidden=false; p.doc.emit('visibilitychange');}],
    [()=>click(p,'guide-open'),()=>click(p,'guide-close')],
    [()=>p.$('shift-start').emit('focusin'),()=>p.$('run-action').focus()],
    [()=>click(p,'run-pause'),()=>{}]
  ];
  for (const [leave,back] of interruptions) {
    const position=p.$('run-rider').style.left;
    leave(); assert.equal(phase(p),'paused'); assert.equal(p.win.frames.size,0);
    back(); p.win.tick(60000); assert.equal(p.$('run-rider').style.left,position);
    click(p,'run-action'); assert.equal(phase(p),'riding');
    p.win.tick(90000); assert.equal(p.$('run-rider').style.left,position);
    p.win.tick(100); assert.notEqual(p.$('run-rider').style.left,position);
  }
});

test('the café rush clock is held while cycling and can resume the original order',()=>{
  const p=openPage({noWebGL:true});
  click(p,'rush-start'); p.win.tick(); click(p,'pour-tea');
  click(p,'run-action'); assert.equal(p.$('shift-panel').dataset.phase,'paused');
  for (let i=0;i<150;i++) p.win.tick(40);
  assert.equal(p.$('shift-time').textContent,'3:00'); assert.ok(p.$('brew-bench').inert);
  click(p,'shop-link'); assert.equal(phase(p),'paused');
  assert.equal(p.$('shift-panel').dataset.phase,'playing'); assert.equal(p.$('brew-count').textContent,'1 / 4');
  p.win.tick(); p.win.tick(1000); assert.equal(p.$('shift-time').textContent,'2:59');
});

test('reading a delivery receipt keeps a concurrent indoor shift paused until returning to the counter',()=>{
  const p=openPage({noWebGL:true}); click(p,'rush-start'); deliver(p,0);
  assert.equal(p.$('shift-panel').dataset.phase,'paused');
  p.win.tick(10000); assert.equal(p.$('shift-time').textContent,'3:00');
  p.$('shift-tea').emit('focusin');
  assert.equal(p.$('shift-panel').dataset.phase,'playing');
  assert.equal(phase(p),'delivered');
});

test('an offscreen café stops drawing and scrolling away from a delivery pauses it without catch-up',()=>{
  const p=openPage({intersections:true});
  p.$('stage').intersect(false); const draws=p.gl.draws.length;
  p.win.tick(1000); assert.equal(p.gl.draws.length,draws);
  click(p,'run-action'); p.win.tick(); p.win.tick(100);
  const mark=p.$('run-rider').style.left;
  p.$('delivery-room').intersect(false); assert.equal(phase(p),'paused');
  assert.equal(p.win.frames.size,0); p.win.tick(10000);
  p.$('delivery-room').intersect(true); assert.equal(p.$('run-rider').style.left,mark);
  p.$('stage').intersect(true); p.win.tick(); assert.ok(p.gl.draws.length>draws);
});

test('street names follow the bike through real turns and world lighting stays in sync with the café',()=>{
  const p=openPage({reduced:true}), gl=p.$('run-canvas').gl;
  assert.equal(p.$('run-camera').getAttribute('aria-pressed'),'false');
  const wide=gl.program.uniforms.u_camera;
  click(p,'run-light'); p.win.tick();
  assert.equal(p.$('run-clock').textContent,p.$('shop-time').textContent);
  assert.equal(p.$('run-map').dataset.night,'true'); assert.equal(gl.program.uniforms.u_night,1);
  click(p,'world-morning'); p.win.tick(); assert.equal(p.$('run-clock').textContent,'09:00 HKT');
  deliver(p,0); click(p,'run-action');
  until(p,()=>p.$('run-road-en').textContent==='SHANGHAI STREET');
  assert.deepEqual(gl.program.uniforms.u_camera,wide); assert.equal(gl.program.uniforms.u_roll,0);
  click(p,'run-camera'); assert.notDeepEqual(gl.program.uniforms.u_camera,wide);
  click(p,'run-camera'); assert.deepEqual(gl.program.uniforms.u_camera,wide);
  assert.ok(p.$('run-guided').disabled && p.$('run-express').disabled);
});

test('graphics loss mid-route switches to a playable plan and restores the bike at the same metres',()=>{
  const p=openPage({reduced:true}); click(p,'run-action'); p.win.tick(); p.win.tick(120);
  const canvas=p.$('run-canvas'), before=p.$('run-distance').textContent;
  assert.ok(canvas.emit('webglcontextlost').defaultPrevented);
  assert.ok(canvas.hidden && !p.$('run-plan').hidden);
  assert.equal(p.$('run-distance').textContent,before);
  until(p,()=>Number(p.$('run-distance').textContent)<35);
  const current=p.$('run-distance').textContent, phaseBefore=phase(p);
  canvas.gl=null; canvas.emit('webglcontextrestored');
  assert.ok(!canvas.hidden && p.$('run-plan').hidden); assert.equal(phase(p),phaseBefore);
  assert.equal(p.$('run-distance').textContent,current); assert.match(p.$('run-map-kind').textContent,/3D/);
  assert.deepEqual(p.errors,[]);
});

test('a denied WebGL context or incomplete district shadow target leaves the delivery controls usable',()=>{
  for (const options of [{denyWebGL:true},{incomplete:true}]) {
    const p=openPage(options), canvas=p.$('run-canvas');
    assert.ok(canvas.hidden && !p.$('run-plan').hidden);
    if (canvas.gl) assert.ok(canvas.gl.resources.every(r=>r.deleted));
    click(p,'run-action'); assert.equal(phase(p),'riding');
    p.win.tick(); p.win.tick(100); assert.equal(p.$('run-road-en').textContent,'MARKET STREET');
  }
});

test('invalid or inaccessible storage leaves the full run playable and retains its session score',()=>{
  const storage={getItem:()=> '99000',setItem:()=>{ throw new Error('storage unavailable'); }};
  const p=openPage({noWebGL:true,storage});
  assert.equal(p.$('run-best').textContent,'最佳 —');
  for (let i=0;i<3;i++) deliver(p,i);
  assert.equal(p.$('run-best').textContent,'本次最佳 '+p.$('run-score').textContent);
  assert.deepEqual(p.errors,[]);
});
