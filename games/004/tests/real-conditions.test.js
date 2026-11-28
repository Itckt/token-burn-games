'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const C = require('../js/real-conditions.js');

function close(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected);
}

test('the offline snapshot names its date, time zone, station, datum and approximate twilight', () => {
  assert.equal(C.date, '2026-11-26');
  assert.equal(C.utcOffset, 8);
  assert.equal(C.utcOffsetMinutes, 480);
  assert.equal(C.sunriseMinute, 6 * 60 + 43);
  assert.equal(C.sunsetMinute, 17 * 60 + 38);
  assert.equal(C.modelDawnMinute, 6 * 60 + 19);
  assert.equal(C.modelTwilightMinute, 18 * 60 + 2);
  assert.equal(C.solar.twilightApproximate, true);
  assert.equal(C.tideDatum.station, 'Quarry Bay');
  assert.equal(C.tideDatum.unit, 'm CD');
  assert.equal(C.tideDatum.chartDatumBelowHongKongPrincipalDatumMetres, 0.146);
  assert.equal(C.sources.length, 7);
  assert.ok(C.sources.every(source => source.url.startsWith('https://www.hko.gov.hk/')));
});

test('hourly tide data retains the official 01–24 convention and all four exact turning points', () => {
  // HKO hourly table, Nov 26. The preceding day's 24:00 anchors this 00:00.
  const published = [2.17, 1.66, 1.13, 0.67, 0.41, 0.40, 0.56, 0.81, 1.04,
    1.26, 1.52, 1.65, 1.66, 1.56, 1.44, 1.42, 1.51, 1.80, 2.18, 2.53,
    2.74, 2.78, 2.81, 2.74, 2.51];
  published.forEach((height, hour) => close(C.tideAt(hour * 60), height));
  for (const [minute, height] of [[268, 0.38], [695, 1.67], [888, 1.42], [1322, 2.81]]) {
    close(C.tideAt(minute), height);
    close(C.sample(minute).tideWorld, height * 0.1);
  }
  assert.equal(C.clockLabel(60), '01:00 HKT');
  assert.equal(C.clockLabel(1440), '24:00 HKT');
  assert.notEqual(C.tideAt(0), C.tideAt(1440));
});

test('interpolated tides stay monotone between observations without invented overshoots', () => {
  for (let i = 0; i < C.tideNodes.length - 1; i++) {
    const a = C.tideNodes[i], b = C.tideNodes[i + 1];
    const low = Math.min(a.metres, b.metres), high = Math.max(a.metres, b.metres);
    const direction = Math.sign(b.metres - a.metres);
    let previous = a.metres;
    for (let step = 1; step <= 64; step++) {
      const value = C.tideAt(a.minute + (b.minute - a.minute) * step / 64);
      assert.ok(value >= low - 1e-12 && value <= high + 1e-12);
      assert.ok((value - previous) * direction >= -1e-12);
      if (direction === 0) close(value, a.metres);
      previous = value;
    }
  }
  for (const turn of C.tideExtrema) {
    const before = C.tideAt(turn.minute - 0.001), after = C.tideAt(turn.minute + 0.001);
    close(before, after, 1e-6);
    assert.ok(turn.kind === 'high' ? before <= turn.metres && after <= turn.metres :
      before >= turn.metres && after >= turn.metres);
  }
});

test('a dated tide clamps at the ends and invalid values cannot poison shader inputs', () => {
  close(C.tideAt(-1e8), 2.17);
  close(C.tideAt(1e8), 2.51);
  close(C.tideAt(Infinity), 2.51);
  close(C.tideAt(-Infinity), 2.17);
  for (const value of [undefined, null, NaN, '1058', {}, [], Symbol('time')]) {
    const sample = C.sample(value);
    assert.equal(sample.minute, 0);
    assert.equal(sample.tideMetres, 2.17);
    assert.ok([...sample.weather, ...sample.twilight, ...sample.sun.direction,
      sample.daylight, sample.sun.elevation, sample.sun.azimuth].every(Number.isFinite));
  }
  assert.equal(C.sample(1321).nextTide.minute, 1322);
  assert.equal(C.sample(1322).nextTide, null);
});

test('the sun rises southeast, transits south and sets southwest in north-negative-Z coordinates', () => {
  const rise = C.sunAt(C.sunriseMinute), noon = C.sunAt(C.solar.transitMinute), set = C.sunAt(C.sunsetMinute);
  assert.ok(rise.azimuthDegrees > 110 && rise.azimuthDegrees < 120);
  assert.ok(set.azimuthDegrees > 240 && set.azimuthDegrees < 250);
  close(noon.azimuthDegrees, 180);
  assert.ok(noon.elevationDegrees > 45 && noon.elevationDegrees < 49);
  assert.ok(Math.abs(rise.elevationDegrees) < 1.2 && Math.abs(set.elevationDegrees) < 1.2);
  assert.ok(rise.direction[0] > 0 && set.direction[0] < 0);
  assert.ok(rise.direction[2] > 0 && set.direction[2] > 0);
  assert.ok(C.sunAt(0).elevation < 0);
  for (let minute = 0; minute <= 1440; minute += 5) {
    const sun = C.sunAt(minute);
    close(Math.hypot(...sun.direction), 1);
    assert.ok(sun.azimuth >= 0 && sun.azimuth <= Math.PI * 2);
  }
});

test('daylight follows the dated solar window and dawn/dusk weights keep their distinct directions', () => {
  assert.deepEqual(C.lightAt(C.modelDawnMinute), {daylight: 0, twilight: [0, 0]});
  assert.deepEqual(C.lightAt(C.modelTwilightMinute), {daylight: 0, twilight: [0, 0]});
  assert.deepEqual(C.lightAt(C.sunriseMinute).twilight, [0, 1]);
  assert.deepEqual(C.lightAt(C.sunsetMinute).twilight, [1, 0]);
  assert.deepEqual(C.lightAt(730), {daylight: 1, twilight: [0, 0]});
  assert.ok(C.lightAt(1060).daylight > C.lightAt(1070).daylight);
  for (let minute = 0; minute <= 1440; minute += 0.5) {
    const light = C.lightAt(minute);
    assert.ok([light.daylight, ...light.twilight].every(value => value >= 0 && value <= 1));
    assert.ok(light.twilight[0] + light.twilight[1] <= 1);
  }
});

test('seasonal and comparison weather scenes are deterministic, finite and explicitly not observations', () => {
  const seasonal = C.sample(1058), clear = C.sample(1058, 'clear'), drizzle = C.sample(1058, 'drizzle');
  assert.equal(seasonal.live, false);
  assert.equal(seasonal.temperatureC, 22.2);
  assert.equal(seasonal.windKph, 9.9);
  assert.equal(seasonal.windFromDegrees, 90);
  assert.equal(seasonal.relativeHumidityPercent, 72);
  assert.equal(seasonal.cloudAmountPercent, 58);
  assert.match(seasonal.weatherReferenceLabel, /氣候參考/);
  assert.match(clear.weatherReferenceLabel, /非當日觀測/);
  assert.match(drizzle.weatherReferenceLabel, /非當日觀測/);
  assert.ok(clear.weather[0] < seasonal.weather[0] && seasonal.weather[0] < drizzle.weather[0]);
  assert.equal(clear.weather[1], 0);
  assert.ok(drizzle.weather[1] > 0);
  assert.ok(drizzle.visibilityKm < clear.visibilityKm);
  for (const id of Object.keys(C.weatherProfiles)) {
    const a = C.sample(1070.25, id), b = C.sample(1070.25, id);
    assert.deepEqual(a, b);
    assert.ok(a.weather.slice(0, 2).every(value => value >= 0 && value <= 1));
    assert.ok(a.weather[2] >= -0.66 && a.weather[2] <= 1);
    a.weather[0] = 999; a.twilight[0] = 999; a.sun.direction[0] = 999;
    assert.deepEqual(C.sample(1070.25, id), b);
  }
  for (const id of ['', 'unknown', '__proto__', 'constructor', null]) {
    assert.deepEqual(C.sample(1058, id), seasonal);
  }
});

test('climate normals retain their units and separation from the synthetic weather parameters', () => {
  assert.equal(C.climate.period, '1991–2020');
  assert.equal(C.climate.november.monthlyRainfallMm, 39.3);
  assert.equal(C.climate.november.wetDaysAtLeastPointOneMm, 5.7);
  assert.equal(C.climate.july.monthlyRainfallMm, 385.8);
  assert.equal(C.climate.july.wetDaysAtLeastPointOneMm, 18.43);
  assert.equal(C.climate.july.meanTemperatureC, 28.9);
  assert.equal(C.climate.july.prevailingWindFromDegrees, 260);
  assert.ok(Object.isFrozen(C.hourlyTides) && Object.isFrozen(C.tideExtrema[0]));
  assert.ok(Object.isFrozen(C.climate.november) && Object.isFrozen(C.weatherProfiles.drizzle));
  assert.ok(Object.isFrozen(C.solar) && Object.isFrozen(C.sources[0]));
});

test('the same standalone script loads in a plain offline browser global without imports or a network', () => {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(require.resolve('../js/real-conditions.js'), 'utf8'), context);
  assert.equal(context.HarbourRealConditions.date, C.date);
  close(context.HarbourRealConditions.tideAt(1322), 2.81);
  assert.equal(context.HarbourRealConditions.sample(1058).clockLabel, '17:38 HKT');
});
