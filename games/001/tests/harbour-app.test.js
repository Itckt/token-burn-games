'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {page}=require('./support/page.js');
const {advance,groundPosition,selectInGuide}=require('./support/walk.js');
const {wrapAngle}=require('../src/math.js');
const harbour=require('../src/harbour-places.js');
const data=require('../src/harbour-data.js');
const {PREFIX}=require('../src/challenges.js');
const places=harbour.create();

function openScene(options={},search='?scene=harbour') {
  const h=page({reduced:true,...options});
  h.win.location={search,href:'index.html'+search};
  h.boot();h.settle();
  assert.deepEqual(h.errors,[]);
  assert.equal(h.id('unavailable').hidden,true);
  return h;
}
function followVisibleRoute(h,arrived) {
  const yaw=()=>{const[x,,z]=h.uniform('uForward');return Math.atan2(x,-z);};
  if(h.id('walk-label').textContent==='Start walking')h.id('walk').emit('click');
  let aim=yaw();h.key('KeyW');
  let frames=0;
  for(;frames<18000&&!arrived();frames++) {
    if(frames%2===0) {
      const cue=parseFloat(h.id('route-arrow').style.transform.slice('rotate('.length));
      assert.ok(Number.isFinite(cue));
      const target=wrapAngle(yaw()+cue);
      h.doc.emit('mousemove',{movementX:wrapAngle(target-aim)/.00235,movementY:0});
      aim=target;
    }
    h.tick(1000/30);
  }
  h.up('KeyW');h.key('Escape');h.settle();
  assert.ok(arrived(),'visible route reaches its real-metre destination within ten simulated minutes');
  return frames/30;
}
function startDelivery(h) {
  h.key('KeyJ');assert.ok(h.id('activity-dialog').open);
  assert.match(h.id('delivery-title').textContent,/海旁/);
  h.id('start-delivery').emit('click');h.tick();
}

test('both offline scene entry buttons retain the original campus and identify the real harbour scene',()=>{
  const original=openScene({},'');
  assert.equal(original.id('place-title').textContent,'Banyan Court');
  assert.equal(original.id('scene-campus').getAttribute('aria-pressed'),'true');
  assert.equal(original.id('source-credit').hidden,true);
  original.id('welcome-harbour').emit('click');
  assert.equal(original.win.location.href,'index.html?scene=harbour');
  const h=openScene();
  assert.equal(h.id('place-title').textContent,places[0].name);
  assert.equal(h.id('place-local').textContent,places[0].localName);
  assert.equal(h.id('scene-harbour').getAttribute('aria-pressed'),'true');
  assert.equal(h.id('source-credit').hidden,false);
  assert.match(h.id('source-credit').textContent,/OpenStreetMap/);
  h.id('scene-campus').emit('click');
  assert.equal(h.win.location.href,'index.html?scene=campus');
});

test('harbour field guide opens the current real place, verified links, distinct tours and studies',()=>{
  const h=openScene();h.key('KeyM');
  assert.equal(h.id('guide-dialog').open,true);
  assert.equal(h.id('selected-name').textContent,places[0].name);
  const list=h.id('guide-dialog').querySelector('.guide-list');
  assert.deepEqual(list.children.map(el=>el.dataset.place),places.map(place=>place.id));
  const sources=h.id('guide-dialog').querySelector('.place-sources');
  assert.equal(sources.hidden,false);
  assert.equal(sources.querySelector('a').href,harbour.sources.ferry.url);
  h.id('tab-walks').emit('click');
  assert.equal(h.id('itinerary-name').textContent,harbour.walks[0].name);
  assert.equal(h.id('itinerary-stops').children.length,4);
  h.id('tab-studies').emit('click');
  assert.equal(h.id('study-list').children.length,3);
  h.key('Escape');h.id('source-credit').emit('click');h.settle();
  assert.equal(h.id('reality-dialog').open,true);
  const refs=h.id('reality-sources').querySelectorAll('a');
  assert.ok(refs.some(link=>/amo.gov.hk/.test(link.href)));
  assert.ok(refs.some(link=>/hko.gov.hk/.test(link.href)));
  assert.deepEqual(h.errors,[]);
});

test('harbour tutorial routes to the ferry observation marker and saves a harbour stamp',()=>{
  const storage=new Map(),h=openScene({storage});
  h.id('tutorial-start').emit('click');h.tick();
  h.doc.emit('mousemove',{movementX:220,movementY:0});advance(h,30);
  assert.match(h.id('experience-tag').textContent,/2 \/ 4/);
  h.key('KeyW');advance(h,90);h.up('KeyW');h.tick();
  assert.match(h.id('experience-tag').textContent,/3 \/ 4/);
  assert.match(h.id('experience-copy').textContent,/天星碼頭/);
  assert.equal(h.id('route-name').textContent,places[0].name);
  followVisibleRoute(h,()=>h.id('route-card').hidden);
  h.key('KeyE');h.settle();
  assert.match(h.id('experience-tag').textContent,/4 \/ 4/);
  assert.equal(storage.get('campus-atlas.stamp.v1.harbour.ferry'),'1');
  assert.equal(storage.has('campus-atlas.stamp.v1.court'),false);
  h.key('KeyC');h.settle();h.key('Space');h.settle();
  assert.equal(h.id('print-dialog').open,true);
  assert.match(h.id('experience-tag').textContent,/完成新手/);
  assert.deepEqual(h.errors,[]);
});

test('full harbour delivery follows real-metre routes within its own six-minute target and reopens its score',()=>{
  const storage=new Map([[PREFIX+'delivery','original-campus-score']]),h=openScene({storage});
  startDelivery(h);
  let walkingSeconds=0;
  for(const id of ['ferry','art','avenue']) {
    const place=places.find(place=>place.id===id);
    assert.equal(h.id('route-name').textContent,place.name);
    walkingSeconds+=followVisibleRoute(h,()=>h.id('route-card').hidden);
    const[x,z]=groundPosition(h);
    assert.ok(Math.hypot(x-place.stamp.at[0],z-place.stamp.at[1])<1.7);
    h.key('KeyE');h.tick();
    if(id==='ferry')assert.match(h.id('experience-time').textContent,/6:00/);
  }
  h.settle();
  assert.ok(walkingSeconds>150,'the test walks the full-scale waterfront, not a campus-distance shortcut');
  const record=JSON.parse(storage.get(harbour.challengeConfig.prefix+'delivery'));
  assert.equal(record.mode,'delivery');assert.equal(record.stars,3);
  assert.equal(record.fullness,100);assert.ok(record.elapsed>150&&record.elapsed<360);
  assert.equal(storage.get(PREFIX+'delivery'),'original-campus-score');
  assert.match(h.id('experience-tag').textContent,/完成/);
  const reopened=openScene({storage});reopened.key('KeyJ');
  assert.match(reopened.id('delivery-best').textContent,/★★★/);
  assert.deepEqual(h.errors,[]);
});

test('real-place travel and reset use harbour viewpoints and cancel an active harbour task',()=>{
  const h=openScene(),target=places.find(place=>place.id==='space');
  startDelivery(h);h.key('Escape');
  selectInGuide(h,target);h.id('travel').emit('click');h.key('Escape');h.settle();
  assert.deepEqual(groundPosition(h),target.view.slice(0,2));
  assert.equal(h.id('place-title').textContent,target.name);
  assert.equal(h.id('place-local').textContent,target.localName);
  assert.equal(h.id('place-index').textContent,'04 / 07');
  assert.equal(h.id('experience-card').hidden,true);
  h.id('reset').emit('click');h.settle();
  assert.deepEqual(groundPosition(h),data.points.ferry.view.slice(0,2));
  assert.equal(h.id('place-title').textContent,places[0].name);
  assert.equal(h.id('place-index').textContent,'01 / 07');
  assert.match(h.id('toast').textContent,/天星碼頭/);
  assert.deepEqual(h.errors,[]);
});
