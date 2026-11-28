'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const game=require('../js/last-orders.js');
const {createPage}=require('./support/page.cjs');
const {Graphics}=require('./support/graphics.cjs');

function page(options={}) {
  const p=createPage({noGL:true,no2D:true,reduced:true,...options});
  Object.assign(p.byId('van-view'),{clientWidth:640,clientHeight:340});
  p.resize(800,440);
  let stamp=0;
  p.context.performance={now:()=>stamp};
  const step=(dt,draw=true)=>{stamp+=dt*1000;if(draw) p.frame(stamp);};
  const text=id=>p.byId(id).textContent;
  const space=(repeat=false)=>p.key(' ',{target:p.byId('shift-action'),repeat});
  return {...p,step,text,space,start:()=>p.click('shift-action')};
}
function drive(p,index,pace='regular',error=0) {
  const s=game.settings(index,pace),v=s.speed;
  // Sample immediately before the input, between RAF callbacks.
  const brakeTime=(s.target+error-v*v/(2*s.brake))/v;
  p.step(brakeTime-0.1);
  p.step(0.1,false);
  assert.equal(p.space().defaultPrevented,true);
  p.step(v/s.brake+0.05);
}
test('one-button street-plan shift awards five tickets and one best score without WebGL or Canvas 2D',()=>{
  const p=page(),saved=new Map();
  p.context.localStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)};
  assert.equal(p.byId('van-plan').hidden,false);
  assert.equal(p.byId('van-map-toggle').hidden,true);
  assert.equal(p.text('shift-distance-label'),'Approach');assert.equal(p.text('shift-speed'),'27');
  for (let i=0;i<5;i++) {
    p.start();drive(p,i);
    assert.equal(p.byId('last-orders').dataset.phase,i===4?'complete':'receipt');
    assert.equal(p.byId('shift-stops').children[i].dataset.status,'delivered');
    assert.equal(p.byId('van-stamp').hidden,false);
    assert.match(p.text('shift-feedback'),/Dead centre/,'input timing must use the exact keydown instant');
    assert.equal(p.text('van-view-label'),game.courses[i].note);
    const [x,z,w,h]=p.byId('van-plan').getAttribute('viewBox').split(' ').map(Number);
    for (const coord of game.courses[i].landmark.outline) {
      const [east,across]=game.courses[i].local(coord);
      assert.ok(east>=x && east<=x+w && across>=z && across<=z+h);
    }
    assert.equal(p.frames.size,0);
  }
  assert.match(p.text('shift-feedback'),/5\/5 delivered/);
  assert.equal(p.text('shift-best'),'600');assert.equal(p.text('shift-score'),'600');
  assert.equal(saved.get('hk-cup-noodle.last-orders.v1.regular'),'600');
  assert.ok(p.click('shift-easy'));assert.equal(p.text('shift-best'),'000');
  p.start();assert.equal(p.text('shift-speed'),'21');drive(p,0,'easy');
  assert.equal(p.text('shift-score'),'100');
});

test('repeated Space and duplicate brake clicks cannot spill a second order or start the next approach',()=>{
  const p=page();
  p.start();p.step(0.15);
  const initial=p.byId('van-plan').children[0];
  assert.ok(p.space(true).defaultPrevented);
  assert.equal(p.byId('last-orders').dataset.phase,'driving');
  p.space();p.space();p.click('shift-action');p.step(10);
  assert.equal(p.byId('last-orders').dataset.phase,'receipt');
  assert.equal(p.text('shift-stock'),'1 spare order');
  assert.match(p.text('shift-feedback'),/short.*later/);
  assert.equal(p.byId('van-plan').children[0],initial,'static map stays in place during a drive');
  p.space(true);assert.equal(p.byId('last-orders').dataset.phase,'receipt');
  p.start();p.step(100);
  assert.match(p.text('shift-feedback'),/Drove through/);
  assert.equal(p.text('shift-stock'),'0 spare orders');
  p.start();p.step(100);
  assert.equal(p.byId('last-orders').dataset.phase,'failed');
  assert.equal(p.text('shift-score'),'000');
  p.start();assert.equal(p.byId('last-orders').dataset.phase,'driving');
  assert.equal(p.text('shift-stock'),'2 spare orders');
  assert.equal(p.byId('van-stamp').hidden,true);
});

test('an approach or braking manoeuvre waits across help, hidden tabs and a visit to the cup lab',()=>{
  const p=page();
  p.start();p.step(2);
  for (const reason of ['help','hidden','lab','key']) {
    if(reason==='help') p.click('help-open');
    if(reason==='hidden') {p.document.hidden=true;p.document.emit('visibilitychange');}
    if(reason==='lab') p.click('hero-play');
    if(reason==='key') p.key('p',{target:p.byId('shift-action')});
    const metres=p.text('shift-metres'),speed=p.text('shift-speed');
    assert.equal(p.byId('shift-pause').getAttribute('aria-pressed'),'true',reason);
    p.step(100);
    assert.equal(p.text('shift-metres'),metres);assert.equal(p.text('shift-speed'),speed);
    if(reason==='help') p.click('help-close');
    if(reason==='hidden') {p.document.hidden=false;p.document.emit('visibilitychange');}
    p.step(10);assert.equal(p.text('shift-metres'),metres);
    p.click('shift-pause');
    if(reason==='lab') p.space(); // Also cover braking while suspended.
    p.step(0.05);
  }
  p.step(10);
  assert.equal(p.text('shift-stock'),'1 spare order');
});

test('live braking cue crosses the actual bay boundaries and a native control keeps the lesson clock independent',()=>{
  const p=page(),s=game.settings(0,'regular');
  p.click('play');p.step(0);p.step(1);
  p.start();p.step(0.5);
  assert.equal(p.text('play-text'),'Play lesson');
  assert.equal(p.byId('shift-easy').disabled,true);
  const first=(s.target-s.halfBay-s.speed*s.speed/(2*s.brake))/s.speed;
  p.step(first-0.51);
  assert.equal(p.byId('last-orders').dataset.cue,'early');
  p.step(0.02);assert.equal(p.byId('last-orders').dataset.cue,'in');
  assert.match(p.text('shift-feedback'),/Brake now/);
  assert.equal(p.key(' ',{target:p.byId('shift-sound')}).defaultPrevented,false);
  assert.equal(p.byId('last-orders').dataset.phase,'driving');
  p.step(2*s.halfBay/s.speed+0.02);assert.equal(p.byId('last-orders').dataset.cue,'late');
  p.space();p.step(10);
  assert.match(p.text('shift-feedback'),/long.*earlier/);
  p.click('lab-link');p.click('mode-lesson');p.click('play');
  p.step(0);p.step(0.5);
  assert.equal(p.text('play-text'),'Pause lesson');
});

test('focus leaving the cab holds the clock and a denied score store still yields a replayable shift',()=>{
  const p=page();
  p.context.localStorage={getItem(){throw new Error('denied');},setItem(){throw new Error('denied');}};
  p.start();drive(p,0);
  p.start();p.step(1);p.document.emit('focusin',{target:p.byId('diameter')});
  p.step(90);assert.equal(p.byId('shift-pause').getAttribute('aria-pressed'),'true');
  p.click('shift-pause');
  for(let i=0;i<3;i++) {p.step(20);if(i<2) p.start();}
  assert.equal(p.byId('last-orders').dataset.phase,'failed');
  assert.equal(p.text('shift-best-label'),'Session best');
  assert.equal(p.text('shift-best'),'100');
  p.start();assert.equal(p.text('shift-score'),'000');assert.equal(p.text('shift-best'),'100');
});

test('street-plan switch and WebGL recovery keep the same ticket, bay and stopped clock',()=>{
  const p=page(),canvas=p.byId('van-view');
  // Give the van its own context, as the two canvases have in a browser.
  let gl=new Graphics();
  canvas.getContext=kind=>kind==='webgl'?gl:null;
  canvas.emit('webglcontextrestored');assert.equal(p.byId('van-plan').hidden,true);
  assert.ok(gl.draws.length);
  p.start();p.click('van-map-toggle');assert.equal(p.byId('van-plan').hidden,false);
  p.step(4);const pos=p.byId('van-plan').children.at(-1).getAttribute('transform');
  p.click('van-map-toggle');assert.equal(canvas.hidden,false);
  assert.ok(canvas.emit('webglcontextlost').defaultPrevented);
  assert.equal(p.byId('van-plan').children.at(-1).getAttribute('transform'),pos);
  assert.equal(p.byId('shift-pause').getAttribute('aria-pressed'),'true');
  const metres=p.text('shift-metres');p.step(30);
  gl=new Graphics();canvas.emit('webglcontextrestored');
  assert.equal(p.byId('van-plan').hidden,true);assert.equal(p.text('shift-metres'),metres);
  assert.equal(p.byId('shift-pause').getAttribute('aria-pressed'),'true');
  p.click('shift-pause');
  const s=game.settings(0,'regular');
  p.step((s.target-s.speed**2/(2*s.brake))/s.speed-4);p.space();p.step(10);
  assert.equal(p.text('shift-score'),'100');
});
