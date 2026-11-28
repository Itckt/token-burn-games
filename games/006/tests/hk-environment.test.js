'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../js/hk-environment.js');
const near = (a, b, epsilon = 1e-8) => assert.ok(Math.abs(a - b) <= epsilon, a + ' vs ' + b);

test('offline Hong Kong scenarios retain the exact HKO monthly normals and distinguish them from a forecast', () => {
  for (const [id, date, temperature, humidity, rain, cloud, wet] of [
    ['november','2026-11-26',22.2,72,39.3,58,0],
    ['june','2026-06-21',28.3,82,491.5,77,1],
    ['january','2026-01-15',16.5,74,33.2,62,0]
  ]) {
    const scene = E.sample(id), normal = scene.normal;
    assert.equal(scene.date, date);
    assert.deepEqual([normal.meanTemperatureC, normal.relativeHumidityPercent, normal.monthlyRainfallMM,
      normal.cloudPercent], [temperature, humidity, rain, cloud]);
    assert.equal(normal.period, '1991–2020'); assert.equal(scene.cloud, cloud / 100); assert.equal(scene.rain, wet);
    assert.match(scene.note, /月平均.*唔係當日實況/);
    assert.ok(Object.isFrozen(normal) && Object.isFrozen(E.getPreset(id)));
  }
  assert.equal(E.PRESETS.length, 3); assert.equal(Object.keys(E.NORMALS).length, 12);
  assert.throws(() => E.getPreset('live'), RangeError);
});

test('selected sunrise, transit and sunset times are exact 2026 HKO data rows, not approximations', () => {
  for (const [id, expected] of [
    ['november',['06:43','12:10','17:38']],
    ['june',['05:40','12:25','19:10']],
    ['january',['07:05','12:33','18:00']]
  ]) {
    const scene = E.sample(id);
    assert.deepEqual([scene.sunrise, scene.transit, scene.sunset], expected);
    assert.equal(scene.events.kind, 'hko-table'); assert.equal(scene.events.source, E.SOURCES.solar2026);
    const approximation = E.approximateSolarEvents(scene.date);
    for (const field of ['sunriseMinute','transitMinute','sunsetMinute']) {
      near(approximation[field], scene.events[field], 3);
    }
  }
  assert.equal(E.sample('november', 1440 + 18 * 60).events.kind, 'approximation',
    'a later date must not mislabel a computed time as a downloaded HKO row');
  const nextDay = E.sample('november', 0, '2026-11-27');
  assert.equal(nextDay.date, '2026-11-27'); assert.equal(nextDay.timeLabel, '00:00');
  assert.equal(nextDay.events.kind, 'approximation');
  assert.deepEqual(nextDay, E.sample('november', 1440), 'a persisted cab date and a minute overflow produce the same scene');
});

test('the shipped HKO source CSV independently agrees with the three runtime table rows', () => {
  const text = fs.readFileSync(path.join(__dirname, '../data/hko-sun-2026.csv'), 'utf8');
  const rows = new Map(text.trim().split(/\r?\n/).map(line => {
    const cells = line.split(','); return [cells[0],cells.slice(1)];
  }));
  for (const preset of E.PRESETS) {
    const scene = E.sample(preset.id);
    assert.deepEqual(rows.get(scene.date),[scene.sunrise,scene.transit,scene.sunset]);
  }
  assert.ok(rows.size >= 365);
});

test('the HKT civil calendar is UTC+8 across midnight, year changes and leap days', () => {
  const time = E.localCalendar('2026-11-26', 17 * 60 + 18);
  assert.equal(new Date(time.utcTimestamp).toISOString(), '2026-11-26T09:18:00.000Z');
  assert.equal(time.utcOffsetMinutes, 480); assert.equal(time.weekday, 4);
  assert.equal(E.localCalendar('2026-11-26', -1).date, '2026-11-25');
  assert.equal(E.localCalendar('2026-12-31', 1440).date, '2027-01-01');
  assert.equal(E.localCalendar('2028-02-28', 1440).date, '2028-02-29');
  assert.equal(E.localCalendar('2028-02-29', 1440).date, '2028-03-01');
  assert.equal(E.localCalendar('2028-12-31', 0).dayOfYear, 366);
  assert.equal(E.localCalendar('2026-12-31', 0).dayOfYear, 365);
  assert.equal(E.localCalendar('2026-03-09', 0).utcTimestamp - E.localCalendar('2026-03-08', 0).utcTimestamp, 86400000,
    'US daylight-saving dates cannot change the Hong Kong clock');
  assert.equal(E.timeLabel(-1), '23:59'); assert.equal(E.timeLabel(1440), '00:00');
  assert.equal(E.timeLabel(60.5), '01:00');
  for (const date of ['2026-02-30','2026-13-01','26/11/2026','2026-1-01',null]) assert.throws(() => E.localCalendar(date), RangeError);
  for (const minute of [Infinity,NaN,1e30]) assert.throws(() => E.localCalendar('2026-11-26', minute), RangeError);
});

test('Hong Kong sun direction rises in the east, sets in the west and changes its noon path with season', () => {
  const november = E.sample('november');
  const rise = E.solarPosition(november.date, november.events.sunriseMinute);
  const set = E.solarPosition(november.date, november.events.sunsetMinute);
  assert.ok(rise.sun[0] > 0 && set.sun[0] < 0);
  assert.ok(rise.azimuthDegrees > 90 && rise.azimuthDegrees < 120);
  assert.ok(set.azimuthDegrees > 240 && set.azimuthDegrees < 270);
  near(rise.altitudeDegrees, -0.833, 0.5); near(set.altitudeDegrees, -0.833, 0.5);
  const summer = E.solarPosition('2026-06-21', 12 * 60 + 25);
  const winter = E.solarPosition('2026-01-15', 12 * 60 + 33);
  assert.ok(summer.altitudeDegrees > 88 && summer.altitudeDegrees < 90);
  assert.ok(winter.altitudeDegrees > 45 && winter.altitudeDegrees < 48);
  assert.ok(summer.sun[2] < 0 && winter.sun[2] > 0,
    'the near-solstice sun can be slightly north of Hong Kong at noon; winter noon is south');
});

test('render lighting remains finite, normalized and continuous through midnight in all three seasons', () => {
  for (const preset of E.PRESETS) {
    for (let minute = 0; minute < 1440; minute += 15) {
      const scene = E.sample(preset.id, minute);
      near(Math.hypot(...scene.sun), 1);
      assert.deepEqual(scene.cabSun, [scene.daylight, scene.twilight, scene.sun[0], scene.sun[1]]);
      for (const value of [...scene.sun, scene.altitudeDegrees, scene.azimuthDegrees, scene.daylight, scene.twilight]) assert.ok(Number.isFinite(value));
      assert.ok(scene.daylight >= 0 && scene.daylight <= 1 && scene.twilight >= 0 && scene.twilight <= 1);
    }
    assert.equal(E.sample(preset.id, 0).daylight, 0);
    assert.equal(E.sample(preset.id, 12 * 60).daylight, 1);
    const before = E.sample(preset.id, 1439.99), after = E.sample(preset.id, 1440.01);
    before.sun.forEach((value, i) => near(value, after.sun[i], 0.0002));
  }
});

test('the same small module works as a plain browser script without fetch or dependencies', () => {
  const browser = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/hk-environment.js'), 'utf8'), browser);
  assert.ok(browser.Nightline.hkEnvironment);
  const scene = browser.Nightline.hkEnvironment.sample('november');
  assert.deepEqual(JSON.parse(JSON.stringify(scene)), E.sample('november'));
  assert.equal(scene.timeLabel, '17:18'); assert.equal(scene.timezone, 'HKT');
  assert.equal(scene.weekday, '星期四');
});
