'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {makePage,html,read}=require('./support/page.js');

// Exercise the actual page, control paths and frame scheduler. The separate
// geometry test sends the full diorama to the recording WebGL host.
function desk(options={}) {
  const p=makePage(options), canvas=p.id('rail-canvas');
  canvas.clientWidth=860; canvas.clientHeight=400;
  let creations=0, draws=0, latest;
  p.api.railDiorama.createRenderer=()=>{
    creations++;
    return { scene:{pois:[]}, project:(c,pos)=>p.api.hkScene.projectPoint(c,pos,860,400),
      render:(camera,env)=>{latest={camera,env};draws++;},dispose(){} };
  };
  function open() {p.id('rail-open').fire('click');p.run(3);}
  return {...p,canvas,open,creations:()=>creations,draws:()=>draws,latest:()=>latest};
}
function driveTicket(p) {
  p.key('KeyW');
  let braking=false;
  for (let i=0;i<1600 && p.id('rail-again').hidden;i++) {
    p.run(1,100);
    const target=p.id('rail-next').textContent, speed=Number(p.id('rail-speed').textContent);
    const distance=parseFloat(p.id('rail-distance').textContent);
    let key;
    if (target.includes('窩打老道')) key=speed<52 ? 'KeyW' : 'KeyC';
    else if (target.includes('聯合道')) {
      if (distance>170) key=speed<52 ? 'KeyW' : 'KeyC';
      else key=speed>32 ? 'Space' : speed<30 ? 'KeyW' : 'KeyC';
    } else {
      braking ||= p.id('rail-hint').textContent.includes('而家按 Space');
      key=braking ? 'Space' : speed<31 ? 'KeyW' : 'KeyC';
    }
    if (p.id('rail-again').hidden) p.key(key);
  }
}

test('the feature opens from the offline chart, freezes the cab, and latches keyboard and touch controls', () => {
  const p=desk(); p.run(); assert.equal(p.creations(),0); assert.equal(p.frames.size,0);
  p.key('KeyW'); p.run(20); const cab=p.samples.at(-1).ride, cabDraws=p.samples.length;
  p.open(); assert.equal(p.creations(),1); assert.equal(p.frames.size,0);
  assert.equal(p.id('rail-view').getAttribute('aria-pressed'),'true');
  assert.equal(p.canvas,p.doc.activeElement);
  assert.equal(p.id('rail-speed').textContent,'00'); assert.match(p.id('rail-next').textContent,/46–58/);
  assert.equal(p.id('rail-distance').textContent,'325 m');
  p.id('rail-power').fire('click',{detail:1}); p.run(60,100);
  assert.equal(p.id('rail-view').getAttribute('aria-pressed'),'false');
  assert.ok(Number(p.id('rail-speed').textContent)>20);
  p.key('KeyC'); p.run(4); assert.equal(p.id('rail-coast').getAttribute('aria-pressed'),'true');
  const speed=Number(p.id('rail-speed').textContent);
  p.key('ArrowDown'); p.run(12,100); assert.ok(Number(p.id('rail-speed').textContent)<speed);
  p.key('KeyP'); p.run(); assert.equal(p.frames.size,0);
  const elapsed=p.id('rail-time').textContent, pose=p.latest().env.train.slice();
  p.key('KeyW'); p.run(4,600000); assert.equal(p.id('rail-time').textContent,elapsed);
  assert.deepEqual(p.latest().env.train,pose); assert.equal(p.samples.length,cabDraws);
  p.key('Escape'); p.run(); assert.equal(p.id('rail-dialog').open,false);
  assert.equal(p.samples.at(-1).ride.position,cab.position); assert.equal(p.samples.at(-1).ride.target,cab.target);
  p.open(); assert.equal(p.creations(),1); assert.equal(p.id('rail-resume').hidden,false);
  assert.deepEqual(p.latest().env.train,pose);
  p.id('rail-resume').fire('click'); p.run(3,100); assert.notDeepEqual(p.latest().env.train,pose);
});

test('three punches, actual readings, visible results, replay and fastest perfect ticket work in both shifts', () => {
  const values=new Map(), storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
  const p=desk({localStorage:storage}); p.run(); p.open();
  for (const shift of ['dusk','rain']) {
    const select=p.id('rail-shift'); select.value=shift; select.fire('change'); p.run();
    assert.equal(p.id('rail-best').textContent,'—');
    assert.equal(p.latest().env.rain,Number(shift==='rain'));
    driveTicket(p);
    assert.equal(p.id('rail-marks').textContent,'3 / 3'); assert.equal(p.id('rail-again').hidden,false);
    assert.equal(p.id('rail-ticket-title').textContent,'三格齊印！');
    assert.equal(p.id('rail-curtain').hidden,false);
    assert.match(p.id('rail-feedback').textContent,/新最佳/);
    assert.ok(p.id('rail-checklist').children.every(r=>r.classList.contains('passed')));
    assert.match(p.id('rail-checklist').children[0].textContent,/達標 [0-9]+\.[0-9] km\/h/);
    assert.equal(p.id('rail-best').textContent,p.id('rail-time').textContent);
    const minute=Number(p.id('rail-time').textContent.split(':')[0]);
    assert.equal(p.latest().env.timeLabel,p.api.hkEnvironment.timeLabel(p.api.railRun.shifts[shift].minute+minute));
    assert.equal(p.frames.size,0); p.id('rail-again').fire('click'); p.run();
    assert.equal(p.id('rail-marks').textContent,'0 / 3'); assert.equal(p.id('rail-speed').textContent,'00');
  }
  const record=JSON.parse(values.get('nightline.signal-run.v1'));
  assert.ok(record.dusk>60 && record.rain>60);
  const reload=desk({localStorage:storage});
  assert.match(reload.id('rail-best').textContent,/\d+:\d\d\.\d/); assert.equal(reload.id('rail-marks').textContent,'0 / 3');
});

test('an overspeed run shows each missed check, finishes and never replaces a personal best', () => {
  const storage={getItem:()=>'{bad json',setItem:()=>{throw Error('storage unavailable');}};
  const p=desk({localStorage:storage}); p.run(); p.open(); p.key('KeyW');
  for (let i=0;i<350 && p.id('rail-next').textContent.includes('窩打老道');i++) p.run(1,100);
  assert.match(p.id('rail-feedback').textContent,/高過上限/);
  assert.equal(p.id('rail-flash').hidden,false);
  p.run(34,100); assert.equal(p.id('rail-flash').hidden,true);
  p.run(600,100);
  assert.equal(p.id('rail-curtain-title').textContent,'越過停車位');
  assert.equal(p.id('rail-marks').textContent,'0 / 3'); assert.equal(p.id('rail-best').textContent,'—');
  assert.equal(p.frames.size,0); assert.equal(p.id('rail-power').disabled,true);
  assert.ok(p.id('rail-checklist').children.every(r=>r.classList.contains('missed')));
});

test('visibility, context restoration, native form keys and cancelling loading keep the same service', () => {
  const p=desk({storageError:true}); p.run();
  p.id('rail-open').fire('click'); p.run(); p.id('rail-close').fire('click'); p.run(3);
  assert.equal(p.creations(),0);
  p.open(); const select=p.id('rail-shift'); select.focus();
  assert.equal(p.key('ArrowDown').defaultPrevented,false); assert.equal(p.frames.size,0);
  p.id('rail-power').focus(); assert.equal(p.key('Space').defaultPrevented,false);
  p.canvas.focus(); p.key('KeyW'); p.run(70,100); const pose=p.latest().env.train.slice();
  p.doc.hidden=true; p.doc.fire('visibilitychange'); p.run(4,600000); assert.equal(p.frames.size,0);
  p.doc.hidden=false; p.doc.fire('visibilitychange'); p.run(); assert.deepEqual(p.latest().env.train,pose);
  assert.equal(p.id('rail-resume').hidden,false);
  p.id('rail-resume').fire('click'); p.run(); assert.equal(p.canvas.fire('webglcontextlost').defaultPrevented,true);
  assert.equal(p.frames.size,0); assert.match(p.id('rail-curtain-title').textContent,/圖像連線中斷/);
  p.key('KeyW'); p.run(); assert.equal(p.id('rail-power').disabled,true);
  p.canvas.fire('webglcontextrestored'); p.run(3);
  assert.equal(p.creations(),2); assert.deepEqual(p.latest().env.train,pose); assert.equal(p.id('rail-resume').hidden,false);
  p.id('rail-again').fire('click'); p.run(); assert.equal(p.id('rail-shift').disabled,false);
  const noGL=makePage({gl:null,capture:false}); noGL.id('rail-open').fire('click'); noGL.run(3);
  assert.match(noGL.id('rail-curtain-title').textContent,/WebGL/); assert.equal(noGL.id('rail-power').disabled,true);
  noGL.id('rail-close').fire('click'); assert.equal(noGL.id('rail-dialog').open,false);
  assert.match(html,/\(c\) OpenStreetMap contributors/);
  assert.equal(noGL.id('hk-osm-credit').getAttribute('href'),'SOURCES.md');
  assert.equal(noGL.id('hk-government-credit').getAttribute('href'),'data/SOURCES.md');
  assert.match(read('README.md'),/## Round 1 \(Codex\)[\s\S]*\(c\) OpenStreetMap contributors/);
});
