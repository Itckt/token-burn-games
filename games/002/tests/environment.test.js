"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Environment = require("../src/environment.js");
const {near} = require("./round.js");
const {HKO_REFERENCE:HKO} = Environment;
const root=path.resolve(__dirname,"..");
const localMinute = minute => Date.UTC(2026,10,26,0,minute-8*60);

test("November presets retain the published HKO normals with explicit climate and monthly rainfall labels", () => {
  // Independent fixture: HKO monthly normals 1991–2020, Tables 2/4/5/6/7.
  // https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm
  for (const id of ["nov-noon","nov-golden"]) {
    const p=Environment.getPreset(id), c=p.climate;
    assert.equal(c.period,"1991–2020");
    assert.equal(c.kind,"climatological-normal");
    assert.deepEqual([c.month,c.temperatureC,c.relativeHumidityPct,c.monthlyRainfallMm,c.cloudCoverPct,c.windFromDegrees,c.windSpeedKmh],
      [11,22.2,72,39.3,58,90,9.9]);
    assert.equal(c.station,"Hong Kong Observatory");
    assert.equal(p.render.windSpeedMps,2.75);
    assert.match(Environment.describe(p),/月雨量 39.3 mm/);
    assert.match(Environment.describe(p),/1991–2020/);
    assert.match(Environment.describe(p),/並非即時天氣/);
    assert.match(Environment.describe(p),/光色及海浪屬美術演繹/);
  }
});

test("the solar model agrees with the independent HKO 26 November 2026 sunrise, transit and sunset table", () => {
  // HKO Almanac 2026: 26-Nov sunrise 06:43, transit 12:10, sunset 17:38 HKT.
  // https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf
  // NOAA's -0.833° geometric-centre threshold includes the usual approximate
  // horizon refraction and solar radius; it does not include local mountains.
  const sun = minute => Environment.solarPosition(localMinute(minute),HKO.latitude,HKO.longitude);
  function crossing(start,end,value,increasing) {
    for (let i=0;i<38;i++) {
      const middle=(start+end)/2;
      if ((value(sun(middle))<0)===increasing) start=middle;
      else end=middle;
    }
    return (start+end)/2;
  }
  const sunrise=crossing(6*60,7*60,s=>s.elevation+0.833,true);
  const transit=crossing(12*60,12*60+30,s=>s.hourAngle,true);
  const sunset=crossing(17*60,18*60,s=>s.elevation+0.833,false);
  near(sunrise,6*60+43,1.5);
  near(transit,12*60+10,1.5);
  near(sunset,17*60+38,1.5);
  assert.ok(sun(transit).elevation>46 && sun(transit).elevation<48);
  assert.ok(sun(0).elevation<0);
});

test("the fixed Hong Kong afternoon Sun is lower and further west, with finite unit lighting directions", () => {
  const noon=Environment.getPreset("nov-noon",{...HKO,axisBearing:90});
  const late=Environment.getPreset("nov-golden",{...HKO,axisBearing:90});
  assert.equal(noon.dateUTC,"2026-11-26T04:00:00.000Z");
  assert.equal(late.dateUTC,"2026-11-26T08:30:00.000Z");
  assert.ok(noon.solar.elevation>46 && noon.solar.elevation<48);
  assert.ok(noon.solar.azimuth>175 && noon.solar.azimuth<180);
  assert.ok(late.solar.elevation>12 && late.solar.elevation<15);
  assert.ok(late.solar.azimuth>239 && late.solar.azimuth<242);
  assert.ok(late.solar.direction[0]<0,"late Sun is west of the observer");
  assert.ok(late.solar.direction[2]>0,"late Sun remains south of the observer");
  assert.ok(late.render.sunDirection[1]<noon.render.sunDirection[1]);
  assert.notDeepEqual(late.render.skyColor,noon.render.skyColor);
  assert.notDeepEqual(late.render.waterShallow,noon.render.waterShallow);
  for (const p of [noon,late]) {
    assert.equal(p.solar.refractionApplied,false);
    near(Math.hypot(...p.solar.direction),1,1e-12);
    near(Math.hypot(...p.render.sunDirection),1,1e-12);
    for (const color of ["sunColor","ambientGround","ambientSky","skyColor","hazeColor","waterDeep","waterShallow","waterFoam"]) {
      assert.equal(p.render[color].length,3);
      assert.ok(p.render[color].every(x=>Number.isFinite(x) && x>=0 && x<=1),color);
    }
  }
});

test("explicit UTC, Hong Kong offset, timestamp and Date inputs identify the same solar instant", () => {
  const timestamp=Date.UTC(2026,10,26,4,0,0);
  const expected=Environment.solarPosition(timestamp,HKO.latitude,HKO.longitude);
  for (const value of ["2026-11-26T04:00:00Z","2026-11-26T12:00:00+08:00",new Date(timestamp)]) {
    assert.deepEqual(Environment.solarPosition(value,HKO.latitude,HKO.longitude),expected);
  }
  const midnight=Environment.solarPosition("2026-11-26T00:00:00+08:00",HKO.latitude,HKO.longitude);
  assert.equal(midnight.instantUTC,"2026-11-25T16:00:00.000Z");
  assert.ok(midnight.elevation<0);
});

test("host timezone and host wall clock cannot move an offline environment preset", () => {
  const source=fs.readFileSync(path.join(root,"src/environment.js"),"utf8");
  const originalZone=process.env.TZ, outputs=[];
  try {
    for (const [zone,offset] of [["Asia/Hong_Kong",-480],["America/New_York",300],["Pacific/Honolulu",600]]) {
      process.env.TZ=zone;
      const scope=vm.createContext({});
      assert.equal(vm.runInContext("new Date('2026-11-26T08:30:00Z').getTimezoneOffset()",scope),offset);
      vm.runInContext(source,scope);
      outputs.push(JSON.stringify(scope.Slipwake.environment.getPreset("nov-golden")));
    }
  } finally {
    if (originalZone===undefined) delete process.env.TZ;
    else process.env.TZ=originalZone;
  }
  assert.equal(outputs[0],outputs[1]);
  assert.equal(outputs[1],outputs[2]);
  class FixedInputsOnlyDate extends Date {
    constructor(...args) { if (!args.length) throw Error("Host wall clock must not be read"); super(...args); }
    static now() { throw Error("Host wall clock must not be read"); }
  }
  const math=Object.create(Math);
  math.random=()=>{ throw Error("A fixed environment must not draw random values"); };
  const scope=vm.createContext({Date:FixedInputsOnlyDate,Math:math});
  vm.runInContext(source,scope);
  const actual=scope.Slipwake.environment.getPreset("nov-golden");
  assert.equal(JSON.stringify(actual),JSON.stringify(Environment.getPreset("nov-golden")));
});

test("the quay transform preserves compass directions and easterly wind flows west rather than east", () => {
  const east=[1,0,0], north=[0,0,-1], up=[0,1,0];
  const identity=Environment.toArena(east,90);
  near(identity[0],1); near(identity[1],0); near(identity[2],0);
  const northAlongX=Environment.toArena(north,0);
  near(northAlongX[0],1); near(northAlongX[2],0);
  Environment.toArena(up,226.094981845).forEach((value,i)=>near(value,up[i],1e-12));
  const bearing=226.094981845, angle=bearing*Math.PI/180;
  // A world vector pointing along the surveyed +X quay becomes arena +X.
  const alongQuay=[Math.sin(angle),0,-Math.cos(angle)];
  const rotated=Environment.toArena(alongQuay,bearing);
  near(rotated[0],1); near(rotated[2],0);
  const intoSea=[Math.cos(angle),0,Math.sin(angle)];
  const sea=Environment.toArena(intoSea,bearing);
  near(sea[0],0); near(sea[2],1);
  const west=Environment.windVector(90);
  near(west[0],-1); near(west[2],0);
  const p=Environment.getPreset("nov-noon",{axisBearing:bearing});
  assert.ok(p.render.windDirection[0]>0 && p.render.windDirection[2]>0);
  near(Math.hypot(...p.render.windDirection),1,1e-12);
  Environment.toArena(east,bearing+360).forEach((value,i)=>near(value,Environment.toArena(east,bearing)[i],1e-12));
});

test("the environment accepts an explicit site anchor without changing its geographic solar data when only the deck turns", () => {
  const site={latitude:22.287231368700,longitude:114.131433819869,axisBearing:226.094981845};
  const rotated=Environment.getPreset("nov-noon",site);
  const eastFacing=Environment.getPreset("nov-noon",{...site,axisBearing:90});
  assert.deepEqual(rotated.location,site);
  assert.deepEqual(rotated.solar,eastFacing.solar);
  assert.notDeepEqual(rotated.render.sunDirection,eastFacing.render.sunDirection);
  near(rotated.render.sunDirection[1],eastFacing.render.sunDirection[1]);
  site.latitude=0; site.axisBearing=0;
  assert.equal(rotated.location.latitude,22.287231368700);
  assert.equal(rotated.location.axisBearing,226.094981845);
});

test("unknown preset selections recover safe defaults, while ambiguous dates and invalid solar coordinates are rejected", () => {
  for (const id of ["unknown","constructor","__proto__",null,14,{}]) {
    const p=Environment.getPreset(id,{latitude:NaN,longitude:181,axisBearing:Infinity});
    assert.equal(p.id,"nov-noon");
    assert.deepEqual(p.location,Environment.DEFAULT_LOCATION);
    assert.ok(p.render.sunDirection.every(Number.isFinite));
  }
  assert.equal(Environment.getPreset("nov-golden",null).id,"nov-golden");
  for (const date of [undefined,null,NaN,Infinity,new Date(NaN),"not a date","2026-11-26",
    "2026-11-26T12:00:00","2026-02-30T04:00:00Z","2026-11-26T24:00:00Z","1799-12-31T00:00:00Z","2201-01-01T00:00:00Z"]) {
    assert.throws(()=>Environment.solarPosition(date),RangeError,String(date));
  }
  for (const [lat,lon] of [[91,114],[-91,114],[22,181],[22,NaN],["22",114]]) {
    assert.throws(()=>Environment.solarPosition("2026-11-26T04:00:00Z",lat,lon),RangeError);
  }
  assert.throws(()=>Environment.toArena([1,NaN,0],90),RangeError);
  assert.throws(()=>Environment.windVector(Infinity),RangeError);
  for (const lat of [-90,90]) {
    assert.ok(Environment.solarPosition("2026-11-26T04:00:00Z",lat,0).direction.every(Number.isFinite));
  }
});

test("source metadata, climate normals and computed preset trees are immutable between rounds", () => {
  const p=Environment.getPreset("nov-noon");
  const original=JSON.stringify(p);
  for (const value of [Environment.SOURCES,Environment.SOURCES[0],Environment.PRESETS,
    Environment.PRESETS["nov-noon"],Environment.NOVEMBER_NORMALS,p,p.location,p.solar,p.solar.direction,p.render,p.render.skyColor]) {
    assert.ok(Object.isFrozen(value));
  }
  assert.throws(()=>{ p.climate.temperatureC=100; },TypeError);
  assert.throws(()=>{ p.render.sunDirection[0]=NaN; },TypeError);
  assert.throws(()=>Environment.PRESETS["nov-noon"].style.skyColor.push(1),TypeError);
  assert.equal(JSON.stringify(Environment.getPreset("nov-noon")),original);
  assert.equal(Environment.SOURCES.length,6);
  assert.ok(Environment.SOURCES.every(source=>/^https:\/\/(www\.hko\.gov\.hk|aa\.usno\.navy\.mil|gml\.noaa\.gov)\//.test(source.url)));
});
