'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const E=require('../js/environment');

test('offline presets distinguish published monthly statistics from illustrated scene weather and HKT time',()=>{
  assert.equal(E.DEFAULT_ID,'november-evening');
  assert.equal(E.PRESETS.length,3);
  const nov=E.getPreset('november-afternoon'), july=E.getPreset('july-rain');
  assert.deepEqual(nov.weather,{temperatureMeanC:22.2,rhMeanPct:72,cloudMeanPct:58,monthlyRainMm:39.3,windKmh:9.9,windFromDeg:90});
  assert.deepEqual(july.weather,{temperatureMeanC:28.9,rhMeanPct:81,cloudMeanPct:72,monthlyRainMm:385.8,windKmh:9.9,windFromDeg:260});
  for(const p of E.PRESETS){
    assert.ok(Object.isFrozen(p) && Object.isFrozen(p.weather) && Object.isFrozen(p.daylight));
    assert.match(p.basis,/1991–2020/);assert.match(p.basis,/唔係當日實測/);
    assert.match(E.describe(p.id),/香港時間/);assert.match(E.describe(p.id),/月平均/);
    assert.ok(p.sourceIds.every(id=>E.SOURCES.some(s=>s.id===id)));
  }
  assert.equal(E.getPreset('outdated-setting'),E.getPreset(E.DEFAULT_ID));
  assert.ok(E.SOURCES.every(s=>s.url.startsWith('https://') && s.notes));
  assert.match(E.SOURCES.find(s=>s.id==='hko-normals').notes,/總量/);
  assert.throws(()=>{nov.weather.temperatureMeanC=99;},TypeError);
});

test('approximate solar light agrees with independent HKO sunrise, transit and sunset rows',()=>{
  for(const p of [E.getPreset('november-afternoon'),E.getPreset('july-rain')]){
    const minutes=key=>p.daylight[key].split(':').map(Number).reduce((h,m)=>h*60+m);
    const rise=E.solarPosition(p.date,minutes('sunrise'));
    const transit=E.solarPosition(p.date,minutes('transit'));
    const set=E.solarPosition(p.date,minutes('sunset'));
    // Published apparent sunrise/set include refraction and the solar disc.
    // This coarse formula models the geometric centre, so compare with a band.
    for(const p of [rise,set]) assert.ok(p.elevation>-1.4 && p.elevation<-.2);
    assert.ok(rise.direction[0]>0 && set.direction[0]<0,'east at sunrise, west at sunset');
    assert.ok(Math.abs(transit.azimuth-180)<2,'solar transit is due south on the selected dates');
    assert.ok(transit.elevation>rise.elevation && transit.elevation>set.elevation);
  }
  const afternoon=E.visual('november-afternoon'), evening=E.visual('november-evening');
  assert.ok(afternoon.sunElevation>24 && afternoon.sunElevation<26);
  assert.ok(afternoon.sun[0]<0 && afternoon.sun[2]>0,'November afternoon light comes from southwest');
  assert.ok(evening.sunElevation<-10 && evening.daylight===0);
  assert.deepEqual(evening.sunColor,[0,0,0],'the below-horizon sun must not light the night city');
});

test('solar calculation validates calendar input, handles leap years and never needs the host clock or random state',()=>{
  assert.ok(Number.isFinite(E.solarPosition('2024-02-29',720).elevation));
  assert.ok(Number.isFinite(E.solarPosition('2000-02-29',720).elevation));
  for(const date of ['2025-02-29','1900-02-29','2026-04-31','2026-00-01','not-a-date']){
    assert.throws(()=>E.solarPosition(date,720),RangeError);
  }
  for(const minutes of [-1,1440,Infinity,NaN]) assert.throws(()=>E.solarPosition('2026-11-26',minutes),RangeError);
  assert.throws(()=>E.solarPosition('2026-11-26',720,91,114),RangeError);
  class FixedDate extends Date {
    constructor(...args){assert.ok(args.length,'ambient wall-clock reads are forbidden');super(...args);}
    static now(){throw new Error('wall clock read');}
  }
  const math=Object.create(Math);math.random=()=>{throw new Error('random read');};
  const context={module:{exports:{}},Date:FixedDate,Math:math,fetch:()=>{throw new Error('network read');}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/environment.js'),'utf8'),context);
  for(const p of E.PRESETS){
    const a=context.module.exports.visual(p.id), b=context.module.exports.visual(p.id);
    assert.equal(JSON.stringify(a),JSON.stringify(b));
    assert.ok(Math.abs(Math.hypot(...a.sun)-1)<1e-10);
  }
});

test('meteorological wind comes from the named bearing and drives rain in the opposite world direction',()=>{
  const north=E.windVector(0),east=E.windVector(90),south=E.windVector(180),west=E.windVector(270);
  assert.ok(north[2]>.999 && east[0]<-.999 && south[2]<-.999 && west[0]>.999);
  const rain=E.visual('july-rain');
  assert.ok(rain.rain>0 && rain.wetness>0);
  assert.ok(rain.rainFlow[0]>0 && rain.rainFlow[2]<0,'260° wind carries rain towards east-northeast');
  assert.equal(E.visual('november-afternoon').rain,0);
  const untouched=E.visual('july-rain');rain.ambient[0]=9;
  assert.equal(JSON.stringify(E.visual('july-rain')),JSON.stringify(untouched));
});

// Keep this regression alongside the environment feature: it checks actual
// WebGL API contracts, draw ordering and camera behavior, not rendered pixels.
function rendererFixture(reduced=false){
  const {deps,root}=require('./harness/page'), {recordingGL}=require('./harness/gl');
  const g=recordingGL(),events=[],media={matches:reduced,addEventListener(t,fn){this.listener=fn;},removeEventListener(){}};
  g.gl.clear=mask=>events.push({clear:mask});
  const Rift={...deps},canvas={clientWidth:900,clientHeight:480,getContext:()=>g.gl,toDataURL:()=> 'data:image/png;base64,AA=='};
  vm.runInNewContext(fs.readFileSync(path.join(root,'js/renderer.js'),'utf8'),{Rift,window:{devicePixelRatio:1,matchMedia:()=>media}});
  const renderer=new Rift.Renderer(canvas),draw=renderer.draw.bind(renderer);
  renderer.draw=(name,...args)=>{events.push({draw:name});return draw(name,...args);};
  events.length=0;
  return {renderer,g,events,media,deps};
}

test('real city depth cannot occlude the combat board and district inspection draws only geographic scenery',()=>{
  const {renderer,g,events,deps}=rendererFixture(true),s=deps.battle.create({ai:false});
  const before=JSON.stringify(s);
  for(const preset of E.PRESETS){
    renderer.setEnvironment(preset.id);
    events.length=0;renderer.render(s,1,1,1/60);
    const city=events.findIndex(e=>e.draw==='city'),board=events.findIndex(e=>e.draw==='board');
    const depth=events.findIndex(e=>e.clear===g.gl.DEPTH_BUFFER_BIT);
    assert.ok(city<depth && depth<board,'clear only depth after city, before combat');
    for(const view of [0,1]){
      renderer.targetView=view;renderer.setDistrictView(true);
      events.length=0;renderer.render(s,2,1,1/60);
      assert.deepEqual(events.filter(e=>e.draw).map(e=>e.draw),['city']);
      assert.equal(renderer.districtView,true);
      assert.equal(renderer.siteAt(0,0),null);
      const expected=deps.arena.districtCamera(renderer.width,renderer.height,view);
      const point=[0,deps.place.GROUND_Y,0],p=deps.math.transformPoint(expected.vp,point);
      const actual=renderer.project(...point);
      assert.ok(Math.abs(actual[0]-(p[0]+1)/2)<1e-7 && Math.abs(actual[1]-(1-p[1])/2)<1e-7);
    }
    renderer.setDistrictView(false);
    renderer.render(s,3,1,1/60);
    const [x,y]=renderer.project(0,.16,deps.battle.LANES[0]);
    assert.equal(renderer.laneAt(x*2-1,1-y*2),0,'leaving inspection restores normal board picking');
  }
  assert.equal(JSON.stringify(s),before);
});

test('rain remains one cached draw, respects live reduced motion, and keeps the wet-season lighting',()=>{
  const {renderer,g,events,media,deps}=rendererFixture(),s=deps.battle.create({ai:false});
  const uploads=g.uploads.length;
  renderer.setEnvironment('july-rain');renderer.setDistrictView(true);
  renderer.render(s,10,1,1/60);
  assert.equal(events.filter(e=>e.draw==='rain').length,1);
  assert.equal(g.programs[0].values.get('uWetness')[0],E.visual('july-rain').wetness);
  assert.deepEqual(g.programs[0].values.get('uRainFlow'),E.visual('july-rain').rainFlow);
  media.listener({matches:true});events.length=0;renderer.render(s,20,1,1/60);
  assert.ok(!events.some(e=>e.draw==='rain'));
  assert.equal(renderer.weatherTime,0);
  assert.equal(g.programs[0].values.get('uWetness')[0],E.visual('july-rain').wetness);
  media.listener({matches:false});events.length=0;renderer.render(s,21,1,1/60);
  assert.equal(events.filter(e=>e.draw==='rain').length,1);
  renderer.setEnvironment('november-afternoon');events.length=0;renderer.render(s,22,1,1/60);
  assert.ok(!events.some(e=>e.draw==='rain'));
  assert.equal(g.uploads.length,uploads,'preset changes must not rebuild static geometry');
});
