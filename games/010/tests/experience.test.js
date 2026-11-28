'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {openPage,ticks,key,surface}=require('./support/page');
const discovery=require('../js/discovery');

const saveKey='half-past-tea.neighbour.v1', bestKey='half-past-tea.best.v1';
const score=p=>Number(p.$('shift-score').textContent);
const phase=p=>p.$('shift-panel').dataset.phase;

function fillTea(p) {
  const portions=p.$('brew-target').textContent.match(/\d+/g).map(Number);
  assert.equal(portions.length,2,'the customer sees both ingredient quantities');
  for (let n=0;n<portions[0];n++) p.$('pour-tea').click();
  for (let n=0;n<portions[1];n++) p.$('pour-milk').click();
  assert.equal(p.$('brew-count').textContent,'4 / 4');
}
function makeToast(p) {
  const request=p.$('toast-request').textContent;
  for (const group of ['toast-cuts','toast-finishes']) {
    const button=p.$(group).children.find(button=>request.includes(button.textContent));
    assert.ok(button,'an available choice matches '+request); button.click();
  }
}
function countChange(p) {
  const dollars=id=>Number(p.$(id).textContent.replace('$',''));
  let owed=dollars('bill-cash')-dollars('bill-total');
  for (const button of p.$('bill-coins').children) {
    const coin=Number(button.getAttribute('aria-label').match(/\$(\d+)/)[1]);
    while (owed>=coin && !button.disabled) { button.click(); owed-=coin; }
  }
  assert.equal(owed,0,'the printed bill can be paid with the actual available coins');
}
function finishStation(p,kind) {
  p.$('shift-'+kind).click();
  if (kind==='tea') { fillTea(p); p.$('brew-serve').click(); }
  if (kind==='toast') { makeToast(p); p.$('toast-serve').click(); }
  if (kind==='till') { countChange(p); p.$('bill-settle').click(); }
  assert.equal(p.$('shift-'+kind).getAttribute('aria-pressed'),'true',kind+' is actually handed over');
}
function wholeShift(p,mode='relaxed') {
  p.$(mode==='rush' ? 'rush-start' : 'shift-start').click();
  const sequences=[['till','toast','tea'],['toast','tea','till'],['tea','till','toast']];
  sequences.forEach((sequence,index)=>{
    assert.equal(p.$('shift-number').textContent,String(index+1).padStart(2,'0'));
    for (const kind of sequence) finishStation(p,kind);
    if (index<2) {
      assert.equal(phase(p),'customer-done'); assert.equal(p.$('shift-next').hidden,false);
      p.$('shift-next').click();
    }
  });
  assert.equal(phase(p),'complete');
  assert.equal(p.$('shift-summary').hidden,false);
}

test('three real customer orders can be completed in different station orders with one final score',()=>{
  const p=openPage({reduced:true});
  wholeShift(p);
  assert.equal(score(p),1600);
  assert.equal(p.$('summary-score').textContent,'1600');
  assert.equal(p.$('summary-stars').textContent,'★★★');
  assert.match(p.$('summary-detail').textContent,/100%.*9.*\$18/);
  assert.equal(p.$('shift-replay').hidden,false);
  assert.equal(p.$('shift-next').hidden,true);
  assert.deepEqual(p.$('earned-badges').children.map(node=>node.textContent),['第一杯靚茶','新伙記上手','金牌伙記']);
  p.$('shift-replay').click();
  assert.equal(phase(p),'playing'); assert.equal(score(p),0);
  assert.equal(p.$('brew-count').textContent,'0 / 4');
  assert.equal(p.$('best-relaxed').textContent,'最佳 1600');
  assert.deepEqual(p.errors,[]);
});

test('repeated serving, completed-station buttons and early next-customer clicks cannot earn duplicate credit',()=>{
  const p=openPage({reduced:true}); p.$('shift-start').click();
  finishStation(p,'tea'); assert.equal(score(p),100);
  for (let n=0;n<5;n++) { p.$('brew-serve').click(); p.$('shift-tea').click(); p.$('shift-next').click(); }
  assert.equal(score(p),100); assert.equal(p.$('shift-number').textContent,'01');
  finishStation(p,'toast'); const afterToast=score(p);
  for (let n=0;n<3;n++) { p.$('toast-serve').click(); p.$('shift-toast').click(); }
  assert.equal(score(p),afterToast);
  finishStation(p,'till'); const completed=score(p);
  for (let n=0;n<3;n++) p.$('bill-settle').click();
  assert.equal(score(p),completed); assert.equal(phase(p),'customer-done');
  p.$('shift-next').click();
  assert.equal(p.$('shift-number').textContent,'02');
  assert.equal(p.$('brew-count').textContent,'0 / 4');
});

test('pause prevents serving or editing a prepared cup and resume keeps its ingredients intact',()=>{
  const p=openPage({reduced:true}); p.$('rush-start').click();
  fillTea(p); p.$('shift-pause').click();
  assert.equal(phase(p),'paused'); assert.equal(p.$('brew-bench').inert,true);
  p.$('brew-serve').click(); p.$('brew-undo').click();
  assert.equal(score(p),0); assert.equal(p.$('brew-count').textContent,'4 / 4');
  p.win.tick(30000); assert.equal(p.$('shift-time').textContent,'3:00');
  p.$('shift-pause').click(); assert.equal(p.$('brew-bench').inert,false);
  p.$('brew-serve').click(); assert.equal(score(p),100);
  assert.equal(p.$('shift-tea').getAttribute('aria-pressed'),'true');
});

test('the rush clock stops for help, postcards, hidden tabs and lost focus, with no resume catch-up',()=>{
  const p=openPage({reduced:true}); p.$('rush-start').click();
  p.win.tick(); p.win.tick(5000); assert.equal(p.$('shift-time').textContent,'2:55');
  for (const [open,close] of [['guide-open','guide-close'],['postcard-open','postcard-close']]) {
    p.$(open).click();
    assert.equal(phase(p),'paused');
    p.win.tick(20000); assert.equal(p.$('shift-time').textContent,'2:55');
    p.$(close).click();
    p.win.tick(15000); assert.equal(p.$('shift-time').textContent,'2:55');
  }
  p.doc.hidden=true; p.doc.emit('visibilitychange'); p.win.tick(45000);
  assert.equal(phase(p),'paused'); assert.equal(p.$('shift-time').textContent,'2:55');
  p.doc.hidden=false; p.doc.emit('visibilitychange'); p.win.tick(15000);
  assert.equal(p.$('shift-time').textContent,'2:55');
  p.win.emit('blur'); p.win.tick(10000); assert.equal(phase(p),'paused');
  p.win.emit('focus'); p.win.tick(10000); assert.equal(p.$('shift-time').textContent,'2:55');
  p.win.tick(1000); assert.equal(p.$('shift-time').textContent,'2:54');
});

test('all three customers and their real recipes remain playable through the no-WebGL fallback',()=>{
  const p=openPage({noWebGL:true});
  assert.equal(p.$('scene-error').hidden,false); wholeShift(p,'rush');
  assert.equal(score(p),1960); assert.equal(p.$('summary-stars').textContent,'★★★');
  assert.match(p.$('summary-time').textContent,/360/);
  assert.equal(p.win.frames.size,0);
  assert.deepEqual(p.errors,[]);
});

test('the first guided cup teaches correcting a mistake, then unlocks a real shift',()=>{
  const p=openPage({noWebGL:true});
  assert.equal(p.$('discovery-count').textContent,'0 / 10');
  p.$('learn-start').click();
  assert.equal(p.$('coach-panel').hidden,false);
  assert.match(p.$('coach-title').textContent,/3 格茶/);
  p.$('pour-milk').click(); p.$('pour-milk').click();
  assert.match(p.$('coach-title').textContent,/唔啱比例/);
  p.$('brew-undo').click();
  for (let n=0;n<3;n++) p.$('pour-tea').click();
  assert.match(p.$('coach-title').textContent,/啱晒/);
  p.$('brew-serve').click();
  assert.equal(p.$('coach-action').hidden,false);
  assert.match(p.$('coach-title').textContent,/第一杯靚茶/);
  assert.deepEqual(p.$('earned-badges').children.map(node=>node.textContent),['第一杯靚茶']);
  p.$('coach-action').click();
  assert.equal(p.$('coach-panel').hidden,true); assert.equal(phase(p),'playing');
  assert.equal(p.$('brew-count').textContent,'0 / 4'); assert.equal(score(p),0);
});

test('initial selection and hints give no free stamps, and ten deliberate visits unlock the regular seat',()=>{
  const p=openPage({noWebGL:true});
  assert.equal(p.$('discovery-count').textContent,'0 / 10');
  assert.equal(p.$('discovery-progress-track').getAttribute('aria-valuenow'),'0');
  p.$('guide-open').click(); p.$('guide-close').click();
  p.$('discovery-hint').click(); p.$('explore-start').click();
  assert.equal(p.$('discovery-count').textContent,'0 / 10');
  for (let i=0;i<10;i++) {
    p.$('object-list').children[i].click();
    p.$('object-list').children[i].click();
    assert.equal(p.$('discovery-count').textContent,(i+1)+' / 10');
  }
  assert.equal(p.$('discovery-title').textContent,'熟客留位');
  assert.equal(p.$('discovery-progress').style.width,'100%');
  assert.equal(p.$('discovery-hint').disabled,true);
  assert.equal(p.$('discovery-stamps').children.filter(s=>s.className.includes('is-stamped')).length,10);
});

test('saved stamps, service badges and the best result restore across page loads',()=>{
  const values=new Map(), storage={getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,value)};
  const p=openPage({noWebGL:true,storage}); wholeShift(p);
  p.$('object-list').children[5].click();
  const saved=discovery.unpack(values.get(saveKey));
  assert.deepEqual(saved.visited,[1,6,9,10]);
  assert.equal(JSON.parse(values.get(bestKey)).relaxed,1600);
  const next=openPage({noWebGL:true,storage});
  assert.equal(next.$('discovery-count').textContent,'4 / 10');
  assert.equal(next.$('best-relaxed').textContent,'最佳 1600');
  assert.equal(next.$('earned-badges').children.length,3);
  assert.equal(next.$('shift-panel').hidden,true,'a finished result must not start another shift');
});

test('blocked or corrupted storage cannot prevent a complete fallback shift',()=>{
  const stores=[
    {getItem(){throw new Error('Storage blocked');},setItem(){throw new Error('Storage blocked');}},
    {getItem:key=>key===saveKey ? '{"version":1,"visited":[1,1],"awards":[]}' : '{bad json',setItem(){}}
  ];
  for (const storage of stores) {
    const p=openPage({noWebGL:true,storage});
    assert.equal(p.$('discovery-count').textContent,'0 / 10');
    wholeShift(p); assert.equal(score(p),1600);
    assert.deepEqual(p.errors,[]);
  }
});

test('held camera arrows move on animation frames, stop on release or blur, and zoom takes manual control',()=>{
  for (const reduced of [false,true]) {
    const p=openPage({reduced}), canvas=p.$('scene');
    canvas.focus();
    canvas.emit('keydown',{key:'ArrowRight'});
    ticks(p,20); const during=surface(p).u_camera;
    ticks(p,20); assert.notDeepEqual(surface(p).u_camera,during);
    canvas.emit('keyup',{key:'ArrowRight'}); ticks(p,100);
    const after=surface(p).u_camera; ticks(p,20);
    assert.deepEqual(surface(p).u_camera,after);
    canvas.emit('keydown',{key:'ArrowLeft'}); ticks(p,5); canvas.emit('blur'); ticks(p,100);
    const blurred=surface(p).u_camera; ticks(p,20);
    assert.deepEqual(surface(p).u_camera,blurred);
    p.$('orbit').click(); assert.equal(p.$('orbit').getAttribute('aria-pressed'),'true');
    p.$('zoom-in').click(); assert.equal(p.$('orbit').getAttribute('aria-pressed'),'false');
    const press=key(p,'ArrowUp'); assert.equal(press.defaultPrevented,true);
    ticks(p,100); const tapped=surface(p).u_camera; ticks(p,10);
    assert.deepEqual(surface(p).u_camera,tapped);
  }
});
