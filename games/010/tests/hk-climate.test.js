'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const climate=require('../js/hk-climate');
const near=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<=tolerance,actual+' vs '+expected);

test('all twelve HKO climate normals retain their period, units and observation source',()=>{
  assert.deepEqual(climate.months.map(month=>month.month),Array.from({length:12},(_,i)=>i+1));
  for (const month of climate.months) {
    assert.equal(month.period,'1991–2020'); assert.equal(month.station,'香港天文台');
    assert.match(month.label,/非即時天氣/);
    assert.ok(month.meanTemperature>0 && month.meanTemperature<40);
    assert.ok(month.meanHumidity>=0 && month.meanHumidity<=100);
    assert.ok(month.monthlyRainfall>=0 && month.rainDays>=0 && month.rainDays<=31);
    assert.ok(climate.sources.some(source=>source.id===month.sourceId));
  }
  const june=climate.months[5], november=climate.months[10];
  assert.equal(june.meanTemperature,28.3); assert.equal(june.monthlyRainfall,491.5); assert.equal(june.meanHumidity,82);
  assert.equal(november.meanTemperature,22.2); assert.equal(november.monthlyRainfall,39.3); assert.equal(november.meanHumidity,72);
  assert.equal(climate.months.find(month=>month.monthlyRainfall===Math.max(...climate.months.map(m=>m.monthlyRainfall))),june);
});

test('preset summaries keep official HKO sunrise and sunset separate from approximate solar positions',()=>{
  const reference=[
    ['winter','2026-12-22','06:59','17:45',646],
    ['summer','2026-06-21','05:40','19:10',810],
    ['autumn','2026-11-26','06:43','17:38',655]
  ];
  for (const [id,date,rise,set,length] of reference) {
    const state=climate.create(id), info=climate.summary(state);
    assert.equal(info.date,date); assert.equal(info.sunriseText,rise); assert.equal(info.sunsetText,set);
    assert.equal(info.dayLengthMinutes,length); assert.equal(info.solar.approximate,true);
    assert.equal(info.preset.sourceId,'hko-almanac-2026'); assert.equal(info.solar.sourceId,'noaa-solar');
    assert.equal(info.time,'15:30'); assert.equal(info.solar.night,0);
    assert.match(info.timeLabel,/遊戲時間/);
    assert.equal(climate.summary(climate.setMinutes(state,info.preset.sunset+45)).solar.night,1);
  }
  const initial=climate.create();
  assert.equal(initial.preset,'autumn'); assert.equal(initial.date,'2026-11-26'); assert.equal(initial.minutes,930);
  assert.equal(climate.timeZone.utcOffsetHours,8);
});

test('solar geometry agrees near the official horizon times and summer evenings stay lighter than autumn evenings',()=>{
  for (const preset of climate.presets) {
    const rise=climate.solarPosition(preset.date,preset.sunrise), set=climate.solarPosition(preset.date,preset.sunset);
    // The HKO upper-limb/refraction event occurs around geometric altitude -0.833°.
    // The bundled NOAA expression is deliberately an approximation, not that ephemeris.
    near(rise.altitude,-.833,.65); near(set.altitude,-.833,.65);
    assert.ok(rise.azimuth>0 && rise.azimuth<180); assert.ok(set.azimuth>180 && set.azimuth<360);
    for (const time of [0,6*60,12*60,15*60+30,18*60,23*60+59]) {
      const sun=climate.solarPosition(preset.date,time);
      near(Math.hypot(...sun.directionENU),1);
      near(sun.directionENU[2],Math.sin(sun.altitude*Math.PI/180));
      assert.ok(sun.azimuth>=0 && sun.azimuth<360 && sun.night>=0 && sun.night<=1);
      near(sun.night+sun.daylight,1);
    }
  }
  const summer=climate.solarPosition('2026-06-21',18*60), autumn=climate.solarPosition('2026-11-26',18*60);
  assert.ok(summer.altitude>13 && summer.altitude<15); assert.equal(summer.night,0);
  assert.ok(autumn.altitude<-5 && autumn.altitude>-6); assert.ok(autumn.night>.95);
  assert.ok(climate.solarPosition('2026-11-26',15*60+30).directionENU[0]<0,'afternoon sun is in the western sky');
});

test('changing café time and month is immutable, bounded and independent of system time-zone settings',()=>{
  const initial=climate.create(), snapshot=JSON.stringify(initial);
  assert.equal(climate.setMinutes(initial,NaN),initial); assert.equal(climate.setMinutes(initial,Infinity),initial);
  assert.equal(climate.setMinutes(initial,'19:00'),initial); assert.equal(climate.setMinutes(initial,930),initial);
  assert.equal(climate.setMinutes(initial,-10).minutes,0); assert.equal(climate.setMinutes(initial,9999).minutes,1439);
  assert.equal(climate.setMinutes(initial,930.6).minutes,931);
  for (const text of ['24:00','12:60','-1:30','tomorrow','','15:3','15:30:00']) assert.equal(climate.setTime(initial,text),initial);
  assert.equal(climate.setTime(initial,'03:30').minutes,210);
  const evening=climate.setTime(initial,'18:00'), summer=climate.setPreset(evening,'summer');
  assert.equal(summer.minutes,1080); assert.equal(summer.date,'2026-06-21');
  assert.equal(climate.setPreset(initial,'not-a-preset'),initial); assert.equal(JSON.stringify(initial),snapshot);
  const before=JSON.stringify(climate.summary(summer)), original=process.env.TZ;
  try {
    process.env.TZ='America/New_York';
    assert.equal(JSON.stringify(climate.summary(summer)),before);
    process.env.TZ='Asia/Tokyo';
    assert.equal(JSON.stringify(climate.summary(summer)),before);
  } finally {
    if (original===undefined) delete process.env.TZ; else process.env.TZ=original;
  }
});

test('clock hands and formatting follow chosen HKT minutes, while malformed dates never yield NaN positions',()=>{
  assert.deepEqual(climate.wallClockAngles(0),{hour:0,minute:0});
  assert.deepEqual(climate.wallClockAngles(930),{hour:105,minute:180});
  assert.deepEqual(climate.wallClockAngles(1439),{hour:359.5,minute:354});
  assert.equal(climate.displayHHMM(0),'00:00'); assert.equal(climate.displayHHMM(1439),'23:59');
  for (const value of [NaN,Infinity,-1,1440,null,'930']) {
    assert.equal(climate.wallClockAngles(value),null);
    assert.equal(climate.displayHHMM(value),'--:--');
    assert.equal(climate.solarPosition('2026-11-26',value),null);
  }
  for (const date of ['',null,'2026-02-29','2026-13-01','2026-11-31','2026-1-1']) {
    assert.equal(climate.solarPosition(date,930),null);
  }
  assert.ok(Number.isFinite(climate.solarPosition('2028-02-29',930).altitude));
});
