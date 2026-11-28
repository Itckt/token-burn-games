(function () {
  'use strict';

  // Offline, dated references. Climate normals describe a 30-year average;
  // neither the selected rain scenario nor these figures are a live forecast.
  // Values and official URLs checked on 2026-11-26.
  const SOURCES = Object.freeze({
    normals: 'https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm',
    solar2026: 'https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=SRS&year=2026&rformat=csv',
    solarDataset: 'https://data.gov.hk/en-data/dataset/hk-hko-rss-times-of-sunrise-suntransit-sunset/resource/65e96ebd-956c-492e-9152-080422764487',
    location: 'https://www.hko.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm',
    time: 'https://www.hko.gov.hk/en/gts/time/basicterms-localtime.htm',
    solarFormula: 'https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF'
  });
  // HKO's published sea-level reference for its interactive sun-path diagram.
  const LOCATION = Object.freeze({ latitude: 22.3020, longitude: 114.1743 });
  const UTC_OFFSET_MINUTES = 480, MINUTES_PER_DAY = 1440, MS_PER_DAY = 86400000;
  const RAD = Math.PI / 180;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const mod = (value, period) => ((value % period) + period) % period;
  const smooth = (low, high, value) => {
    const t = clamp((value - low) / (high - low), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // HKO 1991–2020 monthly normals, Tables 2, 4, 5 and 6:
  // mean temperature (°C), relative humidity (%), total monthly rain (mm),
  // and mean cloud amount (%). These are all Observatory measurements.
  const normalRows = [
    [16.5,74,33.2,62], [17.1,79,38.9,72], [19.5,82,75.3,77],
    [23.0,83,153.0,77], [26.3,83,290.6,76], [28.3,82,491.5,77],
    [28.9,81,385.8,72], [28.7,81,453.2,70], [27.9,78,321.4,66],
    [25.7,73,120.3,58], [22.2,72,39.3,58], [18.2,70,28.8,57]
  ];
  const NORMALS = Object.freeze(Object.fromEntries(normalRows.map((row, i) => [i + 1,
    Object.freeze({ month: i + 1, period: '1991–2020', station: '香港天文台',
      meanTemperatureC: row[0], relativeHumidityPercent: row[1], monthlyRainfallMM: row[2],
      cloudPercent: row[3], source: SOURCES.normals })
  ])));

  const PRESETS = Object.freeze([
    { id: 'november', title: '十一月・乾爽黃昏', date: '2026-11-26', startMinute: 17 * 60 + 18, rain: false,
      description: '由日落前二十分鐘開始，睇九龍慢慢着燈。' },
    { id: 'june', title: '六月・濕熱雨季', date: '2026-06-21', startMinute: 18 * 60 + 40, rain: true,
      description: '夏日日落較遲，喺雨景中望樓群同濕地反光。' },
    { id: 'january', title: '一月・冬日清晨', date: '2026-01-15', startMinute: 6 * 60 + 50, rain: false,
      description: '由日出前十五分鐘開始，等冬日晨光照入九龍。' }
  ].map(preset => Object.freeze(preset)));

  // Exact selected rows from HKO's 2026 SRS CSV: YYYY-MM-DD, RISE, TRAN., SET.
  // They use HKT and are rounded to a minute by the source. Actual visibility
  // still depends on hills, buildings, cloud and atmospheric refraction.
  const HKO_SOLAR = Object.freeze({
    '2026-11-26': Object.freeze({ sunriseMinute: 403, transitMinute: 730, sunsetMinute: 1058 }),
    '2026-06-21': Object.freeze({ sunriseMinute: 340, transitMinute: 745, sunsetMinute: 1150 }),
    '2026-01-15': Object.freeze({ sunriseMinute: 425, transitMinute: 753, sunsetMinute: 1080 })
  });

  function getPreset(id = 'november') {
    const preset = PRESETS.find(item => item.id === id);
    if (!preset) throw new RangeError('Unknown Hong Kong environment preset');
    return preset;
  }
  function dateNumber(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RangeError('Use a YYYY-MM-DD date');
    const [year, month, day] = date.split('-').map(Number);
    if (year < 1901 || year > 2099) throw new RangeError('Supported dates are 1901–2099');
    const timestamp = Date.UTC(year, month - 1, day), check = new Date(timestamp);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
      throw new RangeError('Invalid calendar date');
    }
    return timestamp;
  }

  // Input minutes are civil HKT minutes relative to the supplied date. Negative
  // minutes and midnight overflow change the date, never the user's device zone.
  function localCalendar(date, localMinute = 0) {
    if (!Number.isFinite(localMinute)) throw new RangeError('Local minutes must be finite');
    const dayShift = Math.floor(localMinute / MINUTES_PER_DAY);
    const timestamp = dateNumber(date) + dayShift * MS_PER_DAY;
    const d = new Date(timestamp), year = d.getUTCFullYear();
    if (!Number.isFinite(timestamp) || year < 1901 || year > 2099 || !Number.isFinite(year)) {
      throw new RangeError('Calendar overflow');
    }
    const minute = mod(localMinute, MINUTES_PER_DAY);
    const dayOfYear = Math.round((timestamp - Date.UTC(year, 0, 1)) / MS_PER_DAY) + 1;
    const daysInYear = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / MS_PER_DAY;
    return { date: d.toISOString().slice(0, 10), year, month: d.getUTCMonth() + 1, day: d.getUTCDate(),
      weekday: d.getUTCDay(), localMinute: minute, dayOfYear, daysInYear,
      utcTimestamp: timestamp + (minute - UTC_OFFSET_MINUTES) * 60000, utcOffsetMinutes: UTC_OFFSET_MINUTES };
  }
  function timeLabel(minute) {
    if (!Number.isFinite(minute)) throw new RangeError('Clock minutes must be finite');
    const whole = Math.floor(mod(minute, MINUTES_PER_DAY) + 1e-8) % MINUTES_PER_DAY;
    return String(Math.floor(whole / 60)).padStart(2, '0') + ':' + String(whole % 60).padStart(2, '0');
  }

  // NOAA's published fractional-year approximation, rather than a fixed 06–18
  // sine wave. Geometric solar elevation is appropriate for the scene's light
  // direction; the separately tabulated HKO rise/set remains the displayed fact.
  function solarTerms(calendar) {
    const g = 2 * Math.PI / calendar.daysInYear *
      (calendar.dayOfYear - 1 + (calendar.localMinute / 60 - 12) / 24);
    const equationMinutes = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const declination = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) -
      0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) -
      0.002697 * Math.cos(3 * g) + 0.001480 * Math.sin(3 * g);
    return { equationMinutes, declination };
  }
  function solarAt(calendar) {
    const { equationMinutes, declination } = solarTerms(calendar);
    const hourAngle = (mod(calendar.localMinute + equationMinutes + 4 * LOCATION.longitude - UTC_OFFSET_MINUTES,
      MINUTES_PER_DAY) / 4 - 180) * RAD;
    const latitude = LOCATION.latitude * RAD;
    const east = -Math.cos(declination) * Math.sin(hourAngle);
    const north = Math.cos(latitude) * Math.sin(declination) -
      Math.sin(latitude) * Math.cos(declination) * Math.cos(hourAngle);
    const up = Math.sin(latitude) * Math.sin(declination) +
      Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);
    const altitudeDegrees = Math.asin(clamp(up, -1, 1)) / RAD;
    const azimuthDegrees = mod(Math.atan2(east, north) / RAD, 360);
    // Scene coordinates are east +X, up +Y, north -Z. The coefficients below
    // are art direction in [0,1], not a claim about measured illuminance.
    return { altitudeDegrees, azimuthDegrees, sun: [east, up, -north],
      daylight: smooth(-6, 10, altitudeDegrees),
      twilight: smooth(-12, -2, altitudeDegrees) * (1 - smooth(0, 10, altitudeDegrees)),
      source: SOURCES.solarFormula };
  }
  function solarPosition(date, localMinute) { return solarAt(localCalendar(date, localMinute)); }

  function approximateSolarEvents(date) {
    const calendar = localCalendar(date, 12 * 60);
    const { equationMinutes, declination } = solarTerms(calendar);
    const latitude = LOCATION.latitude * RAD;
    // NOAA's 90.833° sunrise zenith includes an approximate solar radius and
    // refraction correction; this is not used to fabricate exact HKO entries.
    const hourAngle = Math.acos(clamp((Math.cos(90.833 * RAD) - Math.sin(latitude) * Math.sin(declination)) /
      (Math.cos(latitude) * Math.cos(declination)), -1, 1)) / RAD;
    const transitMinute = 720 - 4 * LOCATION.longitude - equationMinutes + UTC_OFFSET_MINUTES;
    return { date: calendar.date, sunriseMinute: transitMinute - 4 * hourAngle, transitMinute,
      sunsetMinute: transitMinute + 4 * hourAngle, kind: 'approximation', source: SOURCES.solarFormula };
  }
  function solarEvents(date) {
    dateNumber(date);
    return HKO_SOLAR[date] ? { date, ...HKO_SOLAR[date], kind: 'hko-table', source: SOURCES.solar2026 } :
      approximateSolarEvents(date);
  }

  function sample(presetId = 'november', localMinute, dateOverride) {
    const preset = getPreset(presetId);
    const calendar = localCalendar(dateOverride ?? preset.date, localMinute ?? preset.startMinute);
    const normal = NORMALS[calendar.month], solar = solarAt(calendar), events = solarEvents(calendar.date);
    return { presetId: preset.id, title: preset.title, date: calendar.date, localMinute: calendar.localMinute,
      timeLabel: timeLabel(calendar.localMinute), time: calendar.localMinute * 60,
      utcTimestamp: calendar.utcTimestamp, timezone: 'HKT', utcOffsetMinutes: UTC_OFFSET_MINUTES,
      weekday: ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][calendar.weekday],
      sun: solar.sun, altitudeDegrees: solar.altitudeDegrees, azimuthDegrees: solar.azimuthDegrees,
      cabSun: [solar.daylight, solar.twilight, solar.sun[0], solar.sun[1]],
      daylight: solar.daylight, twilight: solar.twilight, cloud: normal.cloudPercent / 100,
      rain: Number(preset.rain), normal, events,
      sunrise: timeLabel(Math.round(events.sunriseMinute)), transit: timeLabel(Math.round(events.transitMinute)),
      sunset: timeLabel(Math.round(events.sunsetMinute)),
      note: '離線情景；溫度、濕度、雨量及雲量係1991–2020月平均，唔係當日實況。' };
  }

  const api = { SOURCES, LOCATION, UTC_OFFSET_MINUTES, NORMALS, PRESETS, getPreset, localCalendar,
    timeLabel, solarPosition, approximateSolarEvents, solarEvents, sample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (globalThis.Nightline ||= {}).hkEnvironment = api;
})();
