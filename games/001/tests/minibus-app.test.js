'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {page,html,root}=require('./support/page.js'),{SAVE_KEY}=require('../minibus/service.js');
function open(options={}) {
  const h=page({entry:'minibus.html',...options}).boot();h.settle();
  assert.equal(h.id('graphics-error').hidden,true,h.id('graphics-detail').textContent);
  assert.deepEqual(h.errors,[]);return h;
}
const step=(h,n,ms=1000/30)=>{for(let i=0;i<n;i++)h.tick(ms);};
function start(h,mode) {
  h.id('choose-'+mode).emit('click');h.settle();
  h.id('depart').emit('click');h.tick();
  assert.equal(h.id('next-stop-board').hidden,false);
  assert.equal(h.doc.activeElement,h.canvas);
}
test('both entry surfaces link to the local service and all of its runtime assets resolve offline',()=>{
  for (const id of ['scene-minibus','welcome-minibus']) assert.match(html,new RegExp('id="'+id+'"[^>]*href="minibus.html"'));
  const entry=fs.readFileSync(path.join(root,'minibus.html'),'utf8');
  assert.match(entry,/connect-src 'none'/);assert.match(entry,/\(c\) OpenStreetMap contributors/);
  assert.match(entry,/src="data\/osm-kowloon-tong.js"/);
  assert.doesNotMatch(entry,/<script[^>]*\btype=['"]module/);
  for (const [,ref] of entry.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    if (ref.startsWith('data:')) continue;
    assert.doesNotMatch(ref,/^(?:[\w+.-]+:|\/)|\.\./);
    assert.ok(fs.statSync(path.join(root,ref)).isFile(),ref);
    if (ref.endsWith('.js') || ref.endsWith('.css')) {
      const code=fs.readFileSync(path.join(root,ref),'utf8');
      assert.doesNotMatch(code,/\b(?:fetch|importScripts|sendBeacon|import)\s*\(|\bnew\s+(?:WebSocket|XMLHttpRequest|Worker)\b|@import\s/);
    }
  }
  assert.match(entry,/href="index.html"/);
  const readme=fs.readFileSync(path.join(root,'README.md'),'utf8');
  assert.match(readme,/^## Round 1 \(Codex\)$/m);assert.match(readme,/\(c\) OpenStreetMap contributors/);
});
test('the local map and 3D bus render on arrival, sleep at rest and change the actual sun for the express shift',()=>{
  const h=open(), draws=h.gl.draws.length, buffers=h.gl.buffers.length, sun=h.uniform('uSun').slice();
  assert.equal(h.frames.size,0);assert.equal(h.id('bus-map').pen.counts.drawImage,1);
  assert.match(h.id('scene-time').textContent,/16:30 HKT/);
  assert.equal(h.id('throttle').disabled,true);
  assert.equal(h.id('street-english').textContent,'Kent Road');
  assert.deepEqual(h.id('bus-map').pen.text.slice(0,4),['1','2','3','4']);
  assert.ok(h.gl.draws.filter(d=>!d.offscreen).length<=6);h.tick(2500);
  assert.equal(h.gl.draws.length,draws);
  h.id('choose-express').emit('click');h.settle();
  assert.notDeepEqual(h.uniform('uSun'),sun);assert.ok(h.uniform('uNight')[0]>.45);
  assert.match(h.id('scene-time').textContent,/17:38 HKT/);
  start(h,'express');const uploads=h.gl.uploads.length;
  h.key('ArrowUp');step(h,120);h.up('ArrowUp');
  assert.ok(Number(h.id('speed').textContent)>25);
  assert.equal(h.gl.buffers.length,buffers);assert.equal(h.gl.uploads.length,uploads);
});
test('a full express service can be driven from the braking forecast and door prompts, saved and replayed',async ()=>{
  const store=new Map(),h=open({storage:store,audio:{}}),id=h.id;
  assert.equal(h.audioContexts.length,0);
  id('bell-switch').emit('click');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(id('bell-switch').getAttribute('aria-pressed'),'true');
  const notes=h.audioContexts[0].sources;
  assert.deepEqual(notes.map(n=>n.frequency.value),[698.46,880]);
  start(h,'express');
  let throttle=false,brake=false;
  const seen=new Set();
  for (let frame=0;frame<4800 && id('trip-ticket').hidden;frame++) {
    const cue=id('drive-cue').dataset.cue;
    if (cue==='doors') {
      h.up('KeyW');h.up('KeyS');throttle=false;brake=false;
      h.key('Space');h.tick(1000/30);
      assert.equal(id('drive-cue').dataset.cue,'boarding');seen.add(id('stop-name').textContent);
    } else if (cue!=='boarding') {
      assert.notEqual(cue,'missed','an open braking window is reachable from the previous frame');
      const mark=parseFloat(id('dock-pointer').style.left);
      if (!id('dock-guide').hidden && mark>=49 && !brake) {
        h.up('KeyW');h.key('KeyS');throttle=false;brake=true;
      } else if (!brake && !throttle) {h.key('KeyW');throttle=true;}
    }
    h.tick(1000/30);
  }
  assert.equal(id('ticket-heading').textContent,'到總站喇！');
  assert.equal(seen.size,4);assert.equal(id('call-results').children.length,4);
  assert.equal(notes.length,10,'one two-note bell per successful stop plus its initial preview');
  const best=JSON.parse(store.get(SAVE_KEY+'express'));
  assert.ok(best.elapsed>125 && best.elapsed<155);
  assert.ok(best.score>=360);assert.equal(store.has(SAVE_KEY+'local'),false);
  assert.equal(h.frames.size,0);
  id('replay').emit('click');h.tick();
  assert.equal(id('stop-name').textContent,'森麻實道');
  assert.equal(id('trip-clock').textContent,'2:35');assert.equal(id('trip-ticket').hidden,true);
  const next=open({storage:store});next.id('choose-express').emit('click');next.settle();
  assert.match(next.id('best-record').textContent,new RegExp(String(best.score)));
});
test('touch pedals, recovery, help, visibility and focus all use the same live shift',()=>{
  const h=open({coarse:true,denyStorage:true}),id=h.id;
  start(h,'local');
  id('doors').emit('click');h.tick();assert.match(id('drive-cue').textContent,/marked bay/);
  id('throttle').emit('pointerdown',{pointerId:4});step(h,80);id('brake').emit('pointerdown',{pointerId:8});step(h,3);
  id('brake').emit('pointercancel',{pointerId:8});h.tick();
  assert.equal(id('brake').getAttribute('aria-pressed'),'false');
  for (let i=0;i<600 && id('drive-cue').dataset.cue!=='missed';i++)h.tick(1000/30);
  assert.equal(id('drive-cue').dataset.cue,'missed');
  assert.equal(id('speed').textContent,'0');id('doors').emit('click');h.tick();
  assert.equal(id('stop-distance').textContent,'42 m');assert.equal(id('throttle').getAttribute('aria-pressed'),'false');
  h.key('KeyH');h.tick();assert.equal(id('bus-help').open,true);
  const frozen=id('trip-clock').textContent;step(h,100,250);
  assert.equal(id('trip-clock').textContent,frozen);assert.equal(h.frames.size,0);
  h.key('Escape',{key:'Escape'});assert.equal(id('bus-help').open,false);
  id('resume').emit('click');h.tick();
  h.win.emit('blur');h.settle();assert.equal(id('pause-panel').hidden,false);
  h.win.emit('focus');id('resume').emit('click');h.tick();
  h.doc.hidden=true;h.doc.emit('visibilitychange');assert.equal(h.frames.size,0);
  h.doc.hidden=false;h.doc.emit('visibilitychange');h.settle();
  assert.equal(id('pause-panel').hidden,false);
  id('leave-shift').emit('click');h.settle();assert.equal(id('departure').hidden,false);
});
test('WebGL interruption and retry preserve the stop and clock on a mediump device',()=>{
  const h=open({highp:false,derivatives:false,maxSize:512});
  start(h,'express');h.key('KeyW');step(h,100);h.up('KeyW');h.tick();
  const gap=h.id('stop-distance').textContent, t=h.id('trip-clock').textContent;
  h.gl.lost=true;h.canvas.emit('webglcontextlost');h.tick(4000);
  assert.equal(h.id('graphics-error').hidden,false);assert.equal(h.id('pause').disabled,true);
  h.id('retry-view').emit('click');assert.equal(h.frames.size,0);
  h.gl.lost=false;h.canvas.emit('webglcontextrestored');h.settle();
  assert.equal(h.id('graphics-error').hidden,true);assert.equal(h.id('pause-panel').hidden,false);
  h.id('resume').emit('click');h.tick();
  assert.equal(h.id('trip-clock').textContent,t);assert.ok(Math.abs(parseInt(h.id('stop-distance').textContent)-parseInt(gap))<=1);
  assert.equal(h.gl.draws.some(d=>d.offscreen),false);assert.deepEqual(h.errors,[]);
});
test('missing graphics leave the atlas link and manual usable, and a timed-out shift can restart',()=>{
  const off=page({entry:'minibus.html',webgl:false}).boot();off.settle();
  assert.equal(off.id('graphics-error').hidden,false);assert.equal(off.id('depart').disabled,true);
  off.id('open-help').emit('click');assert.ok(off.id('bus-help').open);
  const h=open(),id=h.id;start(h,'express');step(h,622,250);
  assert.equal(id('ticket-heading').textContent,'快班已收車');assert.equal(h.frames.size,0);
  id('new-shift').emit('click');h.tick();start(h,'local');
  assert.equal(id('stop-count').textContent,'1 / 4');assert.equal(id('trip-clock').textContent,'0:00');
});
