'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const harbour=require('../src/harbour-places.js');
const {Challenges,PREFIX}=require('../src/challenges.js');
const {Notebook,PREFIX:STAMP_PREFIX}=require('../src/notebook.js');
const {PREFIX:STUDY_PREFIX}=require('../src/photo-studies.js');
const FieldGuide=require('../src/field-guide.js');
const {page}=require('./support/page.js');
const sim=require('../src/simulation.js');

const ids=['ferry','clock','culture','space','art','garden','avenue'];
function anchors() {
  return Object.fromEntries(ids.map((id,index)=>[id,{
    point:[index*30,0],view:[index*30,15,0,.1],stampAt:[index*30,10],
    studyTarget:[index*30,8,0],geo:{lat:22.29,lng:114.16+index*.0001}
  }]));
}
function fixture() {
  return {
    id:'harbour',storageNamespace:'harbour',tutorialPlace:'ferry',
    places:harbour.create(anchors()),walks:harbour.walks,challengeConfig:harbour.challengeConfig,
    bounds:{west:-10,east:200,north:-10,south:30},colliders:[],
    paths:[],pools:[],beds:[],trees:[],buildings:[],surfaces:[]
  };
}
function memory() {
  const values=new Map();
  return {values,getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value))};
}
function at(world,id) {const [x,z]=world.places.find(p=>p.id===id).stamp.at;return{x,z};}

test('all seven real landmarks carry original observation marks and direct primary sources',()=>{
  const places=harbour.create(anchors());
  assert.deepEqual(places.map(p=>p.id),ids);
  assert.equal(new Set(places.map(p=>p.localName)).size,7);
  assert.equal(new Set(places.map(p=>JSON.stringify(p.stamp.strokes))).size,7);
  for(const place of places) {
    assert.equal(place.realPlace,true);assert.equal(place.gameMarker,true);
    assert.ok(place.guide.length>50 && place.sources.length>=1);
    for(const source of place.sources) {
      const url=new URL(source.url);
      assert.equal(url.protocol,'https:');
      assert.match(url.hostname,/(?:gov\.hk|space\.museum|avenueofstars\.com\.hk|discoverhongkong\.com)$/);
    }
    for(const stroke of place.stamp.strokes) assert.ok(stroke.flat().every(n=>Number.isFinite(n)&&Math.abs(n)<=1));
  }
  assert.match(places.find(p=>p.id==='space').guide,/23 米直徑係館內/);
  assert.match(places.find(p=>p.id==='ferry').guide,/遊戲設置/);
  assert.match(places.find(p=>p.id==='avenue').guide,/冇複製真人手印/);
});

test('georeferenced landmark anchors stay distinct from copied game observation and camera anchors',()=>{
  const original=anchors(), places=harbour.create(original);
  assert.deepEqual(places.filter(p=>p.study).map(p=>p.id),['clock','space','art']);
  places[0].point[0]=999;places[0].view[0]=998;places[0].stamp.at[0]=997;places[0].geo.lat=0;
  assert.equal(original.ferry.point[0],0);assert.equal(original.ferry.view[0],0);
  assert.equal(original.ferry.stampAt[0],0);assert.equal(original.ferry.geo.lat,22.29);
  original.clock.studyTarget=null;
  assert.equal(harbour.create(original).find(p=>p.id==='clock').study,undefined);
  delete original.ferry;
  assert.throws(()=>harbour.create(original),/Missing harbour anchors for ferry/);
});

test('the default catalogue preserves the supplied real-metre coordinate anchors',()=>{
  const data=require('../src/harbour-data.js'),places=harbour.create();
  for(const place of places) {
    const anchor=data.points[place.id];
    assert.deepEqual(place.point,anchor.point);
    assert.deepEqual(place.view,anchor.view);
    assert.deepEqual(place.stamp.at,anchor.stampAt);
    assert.deepEqual(place.geo,{latitude:anchor.latitude,longitude:anchor.longitude});
    const roundtrip=data.unproject(...place.point);
    assert.ok(Math.abs(roundtrip.latitude-anchor.latitude)<1e-9);
    assert.ok(Math.abs(roundtrip.longitude-anchor.longitude)<1e-9);
  }
  assert.ok(places.find(p=>p.id==='avenue').stamp.at[0]-places[0].stamp.at[0]>500);
});

test('harbour delivery uses its own places, soft target, text and save namespace',()=>{
  const world=fixture(), saved=memory();
  saved.values.set(PREFIX+'delivery','campus-record-untouched');
  const game=new Challenges(world,()=>saved);
  assert.equal(game.status.targetSeconds,360);
  assert.equal(game.start('delivery',at(world,'ferry')).type,'start');
  assert.equal(game.target.id,'ferry');assert.match(game.status.clue,/真實店舖/);
  assert.match(game.interact(at(world,'ferry')).message,/香港藝術館/);
  game.step(at(world,'ferry'),300);
  assert.equal(game.status.phase,'delivery');assert.equal(game.status.targetName,'香港藝術館');
  assert.match(game.interact(at(world,'art')).message,/星光大道/);
  assert.equal(game.target.id,'avenue');
  assert.equal(game.interact(at(world,'avenue')).result.stars,3,'300 seconds is within the harbour target');
  assert.equal(saved.values.get(PREFIX+'delivery'),'campus-record-untouched');
  assert.equal(JSON.parse(saved.values.get(harbour.challengeConfig.prefix+'delivery')).mode,'delivery');
  const reopened=new Challenges(world,()=>saved);reopened.start('delivery',at(world,'ferry'));
  assert.equal(reopened.status.best.elapsed,300);
});

test('harbour clue answers are ordered real landmarks and hints reset between steps',()=>{
  const world=fixture(),game=new Challenges(world);
  game.start('trail',at(world,'ferry'));
  assert.match(game.status.clue,/紅磚高塔/);assert.equal(game.target.id,'clock');
  assert.equal(game.interact(at(world,'space')),null);
  game.hint();game.interact(at(world,'clock'));
  assert.equal(game.status.revealed,false);assert.match(game.status.clue,/白色蛋殼/);
  game.interact(at(world,'space'));assert.match(game.status.clue,/電影人/);
  assert.equal(game.interact(at(world,'avenue')).result.stars,2);
});

test('world-specific guide tours, source links and notebook/study namespaces work without campus IDs',()=>{
  const world=fixture(),storage=new Map([[STAMP_PREFIX+'garden','1']]),h=page({storage});
  const state=sim.makeState(world.places[0].view);
  const actions={invalidate(){},notify(){},travel(){},walk(){},frame(){}};
  const guide=new FieldGuide(h.doc,world,state,actions);
  guide.open(world.places[0]);
  assert.equal(h.id('walk-choices').children.length,harbour.walks.length);
  assert.equal(h.id('walk-choices').children[0].textContent,harbour.walks[0].name);
  guide.sections.show('walks');
  assert.equal(h.id('itinerary-stops').children.length,4);
  assert.equal(guide.book.stamps.size,0,'original Fern Garden must not become a Salisbury Garden stamp');
  assert.equal(guide.book.prefix,STAMP_PREFIX+'harbour.');
  assert.equal(guide.sections.album.prefix,STUDY_PREFIX+'harbour.');
  guide.select(world.places[0]);
  assert.equal(guide.sourceLinks.hidden,false);
  assert.equal(guide.sourceLinks.querySelectorAll('a').length,world.places[0].sources.length);
  assert.equal(guide.sourceLinks.querySelector('a').href,harbour.sources.ferry.url);
  guide.book.collect('garden');
  assert.equal(storage.get(STAMP_PREFIX+'harbour.garden'),'1');
  assert.equal(storage.get(STAMP_PREFIX+'garden'),'1');
  storage.set(STAMP_PREFIX+'harbour.ferry','1');
  h.win.emit('storage',{key:STAMP_PREFIX+'harbour.ferry'});
  assert.ok(guide.book.stamps.has('ferry'));
  storage.set(STUDY_PREFIX+'harbour.clock','1');
  h.win.emit('storage',{key:STUDY_PREFIX+'harbour.clock'});
  assert.ok(guide.sections.album.entries.has('clock'));
});

test('the original notebook default namespace remains backwards compatible',()=>{
  const saved=memory();saved.values.set(STAMP_PREFIX+'garden','1');
  const original=new Notebook([{id:'garden'}],()=>saved);
  assert.equal(original.prefix,STAMP_PREFIX);assert.ok(original.stamps.has('garden'));
});
