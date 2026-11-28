'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const E=require('../src/hk-environment.js');
const close=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<=tolerance,actual+' vs '+expected);

test('offline climate values retain their HKO period, units, rain-day threshold and annual rounding',()=>{
  assert.equal(E.NORMALS.length,12);
  assert.equal(E.DEFINITIONS.period,'1991–2020');
  assert.equal(E.DEFINITIONS.rainDayThresholdMm,.1);
  assert.equal(E.DEFINITIONS.climateStation,'Hong Kong Observatory headquarters');
  assert.equal(E.ANNUAL.rainfallMm,2431.2);
  close(E.NORMALS.reduce((sum,month)=>sum+month.rainfallMm,0),E.ANNUAL.rainfallMm,.2);
  for(const [i,row] of E.NORMALS.entries()) {
    assert.equal(row.month,i+1);
    assert.ok(row.meanMinTempC<row.meanTempC && row.meanTempC<row.meanMaxTempC);
    assert.ok(row.rainDays>=0 && row.rainDays<31 && row.relativeHumidityPct<=100);
    assert.ok(Object.isFrozen(row));
  }
  assert.deepEqual(E.climate(6),{month:6,meanTempC:28.3,meanMaxTempC:30.7,meanMinTempC:26.5,
    rainfallMm:491.5,rainDays:19.33,relativeHumidityPct:82,cloudPct:77});
  assert.deepEqual(E.climate(12),{month:12,meanTempC:18.2,meanMaxTempC:20.4,meanMinTempC:16.2,
    rainfallMm:28.8,rainDays:5.30,relativeHumidityPct:70,cloudPct:57});
  assert.ok(E.SOURCES.every(source=>source.retrieved==='2026-11-26' && /^https:\/\//.test(source.url)));
  close(E.LOCATION.latitude,22+17/60+35/3600);
  close(E.LOCATION.longitude,114+10/60+7/3600);
  for(const bad of [0,13,1.5,NaN,'6']) assert.throws(()=>E.climate(bad),RangeError);
});

test('Hong Kong sunrise, transit and sunset agree with independent HKO 2026 calendar samples',()=>{
  // Published HKT times, independently retrieved 2026-11-26:
  // https://www.hko.gov.hk/en/gts/astron2026/files/2026cal06.pdf
  // https://www.hko.gov.hk/en/gts/astron2026/files/2026cal09.pdf
  // https://www.weather.gov.hk/en/gts/astron2026/files/2026cal11.pdf
  // https://www.weather.gov.hk/en/gts/astron2026/files/2026cal12.pdf
  const published=[
    ['2026-06-21',340,745,1150],
    ['2026-09-23',372,736,1099],
    ['2026-11-26',403,730,1058],
    ['2026-12-21',418,741,1064]
  ];
  for(const [date,rise,noon,set] of published) {
    const day=E.daylight(date);
    close(day.sunriseMinutes,rise,5);close(day.noonMinutes,noon,5);close(day.sunsetMinutes,set,5);
    close(day.daylightMinutes,day.sunsetMinutes-day.sunriseMinutes);
    assert.ok(day.sunriseMinutes<day.noonMinutes && day.noonMinutes<day.sunsetMinutes);
    close(E.solar({date,minutes:day.sunriseMinutes}).elevationDeg,-.833,.02);
    close(E.solar({date,minutes:day.sunsetMinutes}).elevationDeg,-.833,.02);
  }
  assert.ok(E.daylight('2026-06-21').daylightMinutes>E.daylight('2026-12-21').daylightMinutes+150);
});

test('solar direction uses east/up/south, keeps azimuth quadrants and crosses north at Hong Kong summer noon',()=>{
  const date='2026-12-21';
  const morning=E.solar({date,minutes:9*60}),evening=E.solar({date,minutes:16*60});
  assert.ok(morning.direction[0]>0 && evening.direction[0]<0);
  assert.ok(morning.azimuthDeg>90 && morning.azimuthDeg<180);
  assert.ok(evening.azimuthDeg>180 && evening.azimuthDeg<270);
  const winter=E.solar({date,minutes:E.daylight(date).noonMinutes});
  assert.ok(winter.direction[2]>0 && winter.elevationDeg>43 && winter.elevationDeg<45);
  const summerDate='2026-06-21';
  const summer=E.solar({date:summerDate,minutes:E.daylight(summerDate).noonMinutes});
  assert.ok(summer.direction[2]<0,'the midsummer Sun passes north of the Hong Kong zenith');
  assert.ok(summer.elevationDeg>88 && summer.elevationDeg<90);
  for(let minutes=0;minutes<1440;minutes+=7) {
    const sun=E.solar({date:'2026-03-20',minutes});
    close(Math.hypot(...sun.direction),1);
    assert.ok(sun.azimuthDeg>=0 && sun.azimuthDeg<360);
    assert.ok(sun.elevationDeg>=-90 && sun.elevationDeg<=90);
    assert.ok(sun.nightMix>=0 && sun.nightMix<=1);
    close(sun.nightMix+sun.daylightFactor,1);
  }
});

test('day, civil twilight and night blend continuously without a sunset lighting jump',()=>{
  const date='2026-11-26',day=E.daylight(date);
  const noon=E.solar({date,minutes:day.noonMinutes}),midnight=E.solar({date,minutes:0});
  assert.equal(noon.phase,'day');assert.equal(noon.nightMix,0);
  assert.equal(midnight.phase,'night');assert.equal(midnight.nightMix,1);
  const sunset=E.solar({date,minutes:day.sunsetMinutes});
  assert.equal(sunset.phase,'twilight');assert.equal(sunset.phaseLabel,'暮色');
  const dawn=E.solar({date,minutes:day.sunriseMinutes});
  assert.equal(dawn.phaseLabel,'晨光');
  let previous=0;
  for(let minute=day.sunsetMinutes-50;minute<=day.sunsetMinutes+50;minute++) {
    const blend=E.solar({date,minutes:minute}).nightMix;
    assert.ok(blend>=previous && blend-previous<.04);
    previous=blend;
  }
  assert.equal(previous,1);
});

test('calendar validation rejects rollover dates and accepts Gregorian leap days',()=>{
  assert.equal(E.sample({date:'2024-02-29',minutes:0}).day,29);
  assert.equal(E.sample({date:'2000-02-29',minutes:1439}).timeLabel,'23:59');
  for(const date of ['2026-02-29','1900-02-29','2100-02-29','2026-04-31','2026-13-01','2026-00-01',
    '2026-11-00','2026-11-32','2026-2-03','2026-11-26T00:00:00Z','invalid']) {
    assert.throws(()=>E.sample({date}),RangeError,date);
  }
  for(const minutes of [-1,1440,Infinity,NaN,'990']) assert.throws(()=>E.sample({minutes}),RangeError);
  assert.throws(()=>E.sample({condition:'live'}),RangeError);
  assert.ok(Number.isFinite(E.solar({year:2024,month:2,day:29,minutes:720}).elevationDeg));
});

test('UTC timestamps convert to HKT across midnight, year and leap-day boundaries without host time zones',()=>{
  const fixtures=[
    [Date.UTC(2026,10,25,15,59,59),'2026-11-25',1439],
    [Date.UTC(2026,10,25,16),'2026-11-26',0],
    [Date.UTC(2026,11,31,16),'2027-01-01',0],
    [Date.UTC(2024,1,28,16),'2024-02-29',0],
    [Date.UTC(2024,1,29,16),'2024-03-01',0]
  ];
  for(const [timestamp,date,minutes] of fixtures) {
    const result=E.fromTimestamp(timestamp);
    assert.equal(result.date,date);assert.equal(result.minutes,minutes);assert.equal(result.utcOffsetMinutes,480);
  }
  const modulePath=path.resolve(__dirname,'../src/hk-environment.js');
  const timestamp=Date.UTC(2026,10,25,16), expected=E.fromTimestamp(timestamp);
  const code='require("node:assert/strict").deepEqual(require('+JSON.stringify(modulePath)+').fromTimestamp('+timestamp+'),'+JSON.stringify(expected)+')';
  for(const TZ of ['UTC','America/Los_Angeles','Asia/Hong_Kong']) {
    // Compare inside each isolated runtime. Inherited handles also work on
    // Windows desktops that disallow creating child-process capture pipes.
    const child=spawnSync(process.execPath,['-e',code],{env:{...process.env,TZ},stdio:'inherit'});
    assert.equal(child.status,0,String(child.error || TZ));
  }
  for(const value of [NaN,Infinity,-Infinity,'2026-11-26']) assert.throws(()=>E.fromTimestamp(value),RangeError);
});

test('presets are explicit offline scenarios and changing rain never changes the underlying solar geometry',()=>{
  const initial=E.sample();
  assert.equal(initial.date,'2026-11-26');assert.equal(initial.timeLabel,'16:30');
  assert.equal(initial.isLive,false);assert.match(initial.notice,/唔係即時天氣/);
  const rainy=E.sample({...E.DEFAULT,condition:'shower'});
  assert.deepEqual(rainy.solar,initial.solar);assert.deepEqual(rainy.climate,initial.climate);
  for(const preset of E.PRESETS) {
    const result=E.sample(preset);
    assert.equal(result.condition,preset.condition);
    assert.equal(result.climate.month,result.month);assert.equal(result.isLive,false);
  }
  assert.ok(E.PRESETS.some(preset=>preset.id==='summer-shower'));
  assert.ok(E.PRESETS.some(preset=>preset.id==='winter-clear'));
  const snapshot=JSON.stringify(E.NORMALS);E.sample({date:'2026-02-01',minutes:90});
  assert.equal(JSON.stringify(E.NORMALS),snapshot);
});
