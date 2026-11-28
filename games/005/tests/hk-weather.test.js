'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const W = require('../js/hk-weather.js');
const close = (a,b,epsilon=1e-10) => assert.ok(Math.abs(a-b)<=epsilon,a+' versus '+b);

test('fixed climate and astronomy values retain their distinct units, dates and primary provenance', () => {
  const autumn=W.climates.autumn, summer=W.climates.summer;
  assert.deepEqual([autumn.month,autumn.temp,autumn.RH,autumn.monthlyRain],[11,22.2,72,39.3]);
  assert.deepEqual([summer.month,summer.temp,summer.RH,summer.monthlyRain],[6,28.3,82,491.5]);
  assert.equal(autumn.date,'2026-11-26');
  assert.equal(summer.date,'2026-06-21');
  assert.deepEqual([autumn.sunrise,autumn.transit,autumn.sunset],[403,730,1058]);
  assert.deepEqual([summer.sunrise,summer.transit,summer.sunset],[340,745,1150]);
  assert.equal(autumn.sunset-autumn.sunrise,655);
  assert.equal(summer.sunset-summer.sunrise,810);
  assert.ok(Object.isFrozen(W.climates) && Object.values(W.climates).every(Object.isFrozen));
  assert.ok(W.hkoSources.every(source=>source.retrieved==='2026-11-26' && /^https:\/\/www\.(?:hko|weather)\.gov\.hk\//.test(source.url)));
  assert.ok(W.hkoSources.some(source=>source.type==='climatological-normals'));
  assert.ok(W.hkoSources.some(source=>source.date===autumn.date && source.page===1));
  assert.ok(W.hkoSources.some(source=>source.date===summer.date && source.page===1));
});

test('clock text wraps through midnight without consulting a host clock or timezone', () => {
  for (const [minutes,text] of [[0,'00:00'],[403,'06:43'],[1170,'19:30'],[1380,'23:00'],
    [1440,'00:00'],[1505,'01:05'],[-1,'23:59'],[-1440,'00:00'],[1439.6,'00:00']]) {
    assert.equal(W.formatTime(minutes),text);
  }
  for (const invalid of [undefined,null,NaN,Infinity,-Infinity,'390',{}]) {
    assert.equal(W.formatTime(invalid),'19:30');
  }
  const context=vm.createContext({Date:class { constructor() { throw new Error('Host clock used'); } }});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/hk-weather.js'),'utf8'),context);
  assert.equal(context.CupWeather.formatTime(1058),'17:38');
  assert.equal(context.CupWeather.state().timeHKT,'19:30');
  assert.equal(context.CupWeather.state().timezone,'UTC+8');
});

test('scene clock bounds and malformed selectors cannot create invalid lighting or dates', () => {
  for (const key of [undefined,null,'missing','toString','__proto__',['summer'],{}]) {
    const s=W.state(key,NaN);
    assert.equal(s.climateKey,'autumn');
    assert.equal(s.date,'2026-11-26');
    assert.equal(s.minutes,W.defaultMinutes);
  }
  for (const [minutes,expected] of [[-1e9,360],[0,360],[360,360],[1380,1380],[1440,1380],[1e9,1380]]) {
    assert.equal(W.state('summer',minutes).minutes,expected);
    assert.equal(W.state('summer',minutes).date,'2026-06-21');
  }
  for (const invalid of [NaN,Infinity,-Infinity,'730',null]) {
    assert.equal(W.state('autumn',invalid).minutes,1170);
  }
});

test('daylight changes continuously around the published autumn sunrise and sunset', () => {
  const {sunrise,sunset}=W.climates.autumn;
  const read=minute=>W.state('autumn',minute);
  close(read(sunrise-30).daylight,0);
  close(read(sunrise).daylight,0.5);
  close(read(sunrise+30).daylight,1);
  close(read(sunset-30).daylight,1);
  close(read(sunset).daylight,0.5);
  close(read(sunset+30).daylight,0);
  assert.equal(read(sunrise-30).solarStatus,'night');
  assert.equal(read(sunrise-1).solarStatus,'twilight');
  assert.equal(read(sunrise).solarStatus,'day');
  assert.equal(read(sunset).solarStatus,'day');
  assert.equal(read(sunset+1).solarStatus,'twilight');
  assert.equal(read(sunset+30).solarStatus,'night');
  for (const edge of [sunrise-30,sunrise,sunrise+30,sunset-30,sunset,sunset+30]) {
    assert.ok(Math.abs(read(edge-0.001).daylight-read(edge+0.001).daylight)<0.0001);
    assert.ok(Math.abs(read(edge-0.001).warmth-read(edge+0.001).warmth)<0.0001);
  }
});

test('both seasons are bright at solar transit, warm before sunset and dark after twilight', () => {
  for (const key of ['autumn','summer']) {
    const c=W.climates[key], noon=W.state(key,c.transit), evening=W.state(key,c.sunset-30), night=W.state(key,c.sunset+30);
    assert.equal(noon.daylight,1); assert.equal(noon.warmth,0); assert.equal(noon.solarStatus,'day');
    assert.equal(evening.daylight,1); assert.ok(evening.warmth>0.7); assert.equal(evening.solarStatus,'day');
    assert.equal(night.daylight,0); assert.equal(night.warmth,0); assert.equal(night.solarStatus,'night');
    let lastDaylight=0;
    for (let minute=W.minMinutes;minute<=c.transit;minute++) {
      const s=W.state(key,minute);
      assert.ok(s.daylight>=lastDaylight); lastDaylight=s.daylight;
    }
    for (let minute=c.transit;minute<=W.maxMinutes;minute++) {
      const s=W.state(key,minute);
      assert.ok(s.daylight<=lastDaylight); lastDaylight=s.daylight;
      for (const value of [s.daylight,s.warmth]) assert.ok(Number.isFinite(value) && value>=0 && value<=1);
    }
  }
});

test('rain is an explicit visual toggle and never converts a monthly total into hourly weather', () => {
  for (const key of ['autumn','summer']) for (const minutes of [360,730,1058,1380]) {
    const dry=W.state(key,minutes,false), wet=W.state(key,minutes,true);
    assert.equal(dry.rain,0); assert.equal(wet.rain,0.8);
    assert.equal(wet.rainLabel,'雨景示意（可切換）');
    for (const property of ['date','minutes','temp','RH','monthlyRain','daylight','warmth','solarStatus']) {
      assert.equal(wet[property],dry[property]);
    }
    assert.equal(wet.monthlyRain,W.climates[key].monthlyRain);
    assert.equal(wet.live,false);
    assert.match(wet.note,/唔係即時天氣/);
    assert.ok(Object.isFrozen(wet));
  }
  for (const invalid of [undefined,null,'true','false',1,{},NaN]) assert.equal(W.state('autumn',1170,invalid).rain,0);
});

test('procedural street-sign dimensions and colours match the cited HyD specification', () => {
  const s=W.streetSignSpec;
  assert.equal(s.drawing,'H 2206D'); assert.equal(s.unit,'mm');
  assert.deepEqual([s.heightMM,s.widthMinMM,s.widthMaxMM,s.widthStepMM],[324,750,2000,50]);
  assert.deepEqual([s.cornerRadiusMM,s.thicknessMM],[25,3]);
  assert.equal((s.widthMaxMM-s.widthMinMM)%s.widthStepMM,0);
  assert.equal(s.background,'#ffffff'); assert.equal(s.foreground,'#000000'); assert.equal(s.border,'#000000');
  assert.deepEqual([s.capitalHeightMM,s.lowercaseHeightMM,s.numberHeightMM,s.chineseHeightMM],[70,50,50,98]);
  assert.match(s.source.url,/^https:\/\/www\.hyd\.gov\.hk\/.*h2206d\.pdf$/);
  assert.equal(s.source.retrieved,'2026-11-26'); assert.equal(s.source.page,1);
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s.source));
});
