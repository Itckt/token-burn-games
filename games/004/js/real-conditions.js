(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HarbourRealConditions = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // This is an offline, dated scenario. Nothing here requests live weather.
  const date = '2026-11-26', utcOffset = 8;
  const sunriseMinute = 403, sunsetMinute = 1058;
  // HKO's late-November civil-twilight duration is approximately 24 minutes.
  // These two model times are derived, not an exact daily twilight ephemeris.
  const modelDawnMinute = sunriseMinute - 24, modelTwilightMinute = sunsetMinute + 24;
  const radians = degrees => degrees * Math.PI / 180;
  const degrees = angle => angle * 180 / Math.PI;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const ease = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };
  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }
  function boundedMinute(value) {
    // A day is not periodic: 24:00 has a different tide from 00:00.
    if (typeof value !== 'number' || Number.isNaN(value)) return 0;
    return clamp(value, 0, 1440);
  }
  function clockLabel(value) {
    const minute = Math.floor(boundedMinute(value));
    return String(Math.floor(minute / 60)).padStart(2, '0') + ':' +
      String(minute % 60).padStart(2, '0') + ' HKT';
  }

  const sources = freeze([
    {id: 'solar', title: '香港天文台《2026 年天文年曆》11 月 26 日',
      url: 'https://www.hko.gov.hk/en/gts/astron2026/files/HKO_almanac_2026.pdf',
      use: '日出 06:43、太陽中天 12:10、日落 17:38（香港時間）'},
    {id: 'solar-location', title: '香港天文台天文資料計算位置',
      url: 'https://www.hko.gov.hk/en/gts/astronomy/astro_portal.html',
      use: '平均海平面，北緯 22°18′7.3″、東經 114°10′27.6″'},
    {id: 'twilight', title: '香港天文台：曙暮光',
      url: 'https://www.hko.gov.hk/en/gts/astron2011/twilight.htm',
      use: '11 月下旬民用曙暮光約 24 分鐘；06:19／18:02 係情景近似值'},
    {id: 'tide-hourly', title: '香港天文台：2026 年鰂魚涌每小時預報潮位',
      url: 'https://www.hko.gov.hk/tide/QUBtextPH2026.htm',
      use: '11 月 26 日 01–24 時；00 時用 11 月 25 日 24 時嘅 2.17 米'},
    {id: 'tide-turns', title: '香港天文台：2026 年鰂魚涌漲退潮時間及高度',
      url: 'https://www.hko.gov.hk/tide/eQUBtext2026.html',
      use: '11 月 26 日四個高潮／低潮；採用 2026-02-24 版本'},
    {id: 'tide-datum', title: '香港天文台：潮汐資料註釋',
      url: 'https://www.hko.gov.hk/en/tide/enotes.htm',
      use: '香港時間 UTC+8；米，高於海圖基準面；天文潮汐預測，唔係實測'},
    {id: 'climate', title: '香港天文台：1991–2020 香港每月氣象正常值',
      url: 'https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm',
      use: '11 月氣候參考及 7 月對照；唔係 2026-11-26 嘅天氣觀測或預報'}
  ]);

  const tideDatum = freeze({
    unit: 'm CD', name: '海圖基準面（Chart Datum）',
    chartDatumBelowHongKongPrincipalDatumMetres: 0.146,
    station: 'Quarry Bay', stationLabel: '鰂魚涌',
    prediction: true,
    note: '潮位係天文台按平均氣象條件計算嘅預報；實際水位可以受天氣影響。'
  });
  // Index 0 is the previous day's 24:00, not the first column of Nov 26.
  const hourlyTides = freeze([2.17,
    1.66, 1.13, 0.67, 0.41, 0.40, 0.56, 0.81, 1.04,
    1.26, 1.52, 1.65, 1.66, 1.56, 1.44, 1.42, 1.51,
    1.80, 2.18, 2.53, 2.74, 2.78, 2.81, 2.74, 2.51
  ]);
  const tideExtrema = freeze([
    {minute: 268, metres: 0.38, kind: 'low', label: '低潮'},
    {minute: 695, metres: 1.67, kind: 'high', label: '高潮'},
    {minute: 888, metres: 1.42, kind: 'low', label: '低潮'},
    {minute: 1322, metres: 2.81, kind: 'high', label: '高潮'}
  ]);
  const tideNodes = freeze(hourlyTides.map((metres, hour) => ({minute: hour * 60, metres}))
    .concat(tideExtrema.map(({minute, metres}) => ({minute, metres})))
    .sort((a, b) => a.minute - b.minute));

  // Shape-preserving cubic Hermite interpolation. Local turning points have
  // zero slope; hourly rounding plateaus stay flat rather than overshooting.
  const intervals = [], slopes = [], tangents = [];
  for (let i = 0; i < tideNodes.length - 1; i++) {
    intervals.push(tideNodes[i + 1].minute - tideNodes[i].minute);
    slopes.push((tideNodes[i + 1].metres - tideNodes[i].metres) / intervals[i]);
  }
  function endTangent(h0, h1, d0, d1) {
    const value = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    if (Math.sign(value) !== Math.sign(d0)) return 0;
    return Math.sign(d0) !== Math.sign(d1) && Math.abs(value) > 3 * Math.abs(d0) ? 3 * d0 : value;
  }
  tangents[0] = endTangent(intervals[0], intervals[1], slopes[0], slopes[1]);
  for (let i = 1; i < tideNodes.length - 1; i++) {
    const before = slopes[i - 1], after = slopes[i];
    if (before === 0 || after === 0 || Math.sign(before) !== Math.sign(after)) tangents[i] = 0;
    else {
      const first = 2 * intervals[i] + intervals[i - 1], second = intervals[i] + 2 * intervals[i - 1];
      tangents[i] = (first + second) / (first / before + second / after);
    }
  }
  const last = slopes.length - 1;
  tangents[tideNodes.length - 1] = endTangent(intervals[last], intervals[last - 1], slopes[last], slopes[last - 1]);
  function tideAt(value) {
    const minute = boundedMinute(value);
    if (minute === 1440) return hourlyTides[24];
    let i = 0;
    while (tideNodes[i + 1].minute <= minute) i++;
    const a = tideNodes[i], b = tideNodes[i + 1], span = b.minute - a.minute;
    const t = (minute - a.minute) / span, square = t * t, cube = square * t;
    const height = (2 * cube - 3 * square + 1) * a.metres + (cube - 2 * square + t) * span * tangents[i] +
      (-2 * cube + 3 * square) * b.metres + (cube - square) * span * tangents[i + 1];
    return clamp(height, Math.min(a.metres, b.metres), Math.max(a.metres, b.metres));
  }

  const climate = freeze({
    period: '1991–2020', station: 'Hong Kong Observatory', label: '香港天文台氣候正常值',
    november: {month: 11, meanTemperatureC: 22.2, meanDailyMaximumC: 24.5, meanDailyMinimumC: 20.3,
      relativeHumidityPercent: 72, cloudAmountPercent: 58, monthlyRainfallMm: 39.3,
      wetDaysAtLeastPointOneMm: 5.70, prevailingWindFromDegrees: 90, meanWindKph: 9.9},
    july: {month: 7, meanTemperatureC: 28.9, meanDailyMaximumC: 31.6, meanDailyMinimumC: 26.9,
      relativeHumidityPercent: 81, cloudAmountPercent: 72, monthlyRainfallMm: 385.8,
      wetDaysAtLeastPointOneMm: 18.43, prevailingWindFromDegrees: 260, meanWindKph: 9.9},
    note: '月平均氣候只用嚟定情景氣氛；唔代表指定日期嘅實際天氣。'
  });
  // Only the seasonal wind/temperature/humidity/cloud references are climate
  // normals. Visibility, rain strength and the two alternatives are art/model
  // parameters, not additional HKO observations or forecasts for this date.
  const weatherProfiles = freeze({
    seasonal: {id: 'seasonal', label: '十一月港風', referenceLabel: '十一月氣候參考／情景',
      haze: 0.18, rain: 0, windKph: 9.9, windFromDegrees: 90, cloudAmountPercent: 58,
      relativeHumidityPercent: 72, visibilityKm: 10, fogLabel: '薄霾 · 能見度模型約 10 公里',
      note: '取十一月較乾爽嘅氣氛；能見度同畫面霧霾係美術模型。'},
    clear: {id: 'clear', label: '清朗港灣', referenceLabel: '清朗情景／非當日觀測',
      haze: 0.035, rain: 0, windKph: 7.5, windFromDegrees: 90, cloudAmountPercent: 20,
      relativeHumidityPercent: 64, visibilityKm: 18, fogLabel: '清朗 · 能見度模型約 18 公里',
      note: '清朗天氣對照情景；數值係遊戲參數。'},
    drizzle: {id: 'drizzle', label: '港口微雨', referenceLabel: '微雨情景／非當日觀測',
      haze: 0.38, rain: 0.2, windKph: 12, windFromDegrees: 90, cloudAmountPercent: 86,
      relativeHumidityPercent: 84, visibilityKm: 6, fogLabel: '微雨薄霾 · 能見度模型約 6 公里',
      note: '微雨天氣對照情景；雨量強度同能見度係美術模型。'}
  });

  // The latitude and solar transit come from HKO. Declination is an approximate
  // model constant for this date, not a quoted HKO ephemeris value. Keeping all
  // constants public lets the GLSL implementation share this same solar model.
  const solar = freeze({
    latitudeDegrees: 22 + 18 / 60 + 7.3 / 3600,
    longitudeDegrees: 114 + 10 / 60 + 27.6 / 3600,
    latitudeRadians: radians(22 + 18 / 60 + 7.3 / 3600),
    declinationDegrees: -21.1, declinationRadians: radians(-21.1),
    transitMinute: 730, minutesPerRadian: 720 / Math.PI,
    sunriseMinute, sunsetMinute, modelDawnMinute, modelTwilightMinute,
    twilightApproximate: true, positionApproximate: true, northDirection: '-Z',
    note: '太陽方向用簡化赤緯／時角模型；曙暮光係約數，唔係精密星曆。'
  });
  function sunAt(value) {
    const minute = boundedMinute(value), latitude = solar.latitudeRadians, declination = solar.declinationRadians;
    const hourAngle = (minute - solar.transitMinute) / solar.minutesPerRadian;
    const elevation = Math.asin(clamp(Math.sin(latitude) * Math.sin(declination) +
      Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle), -1, 1));
    const azimuth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(latitude) -
      Math.tan(declination) * Math.cos(latitude)) + Math.PI;
    const horizontal = Math.cos(elevation);
    return {azimuth, elevation, azimuthDegrees: degrees(azimuth), elevationDegrees: degrees(elevation),
      direction: [Math.sin(azimuth) * horizontal, Math.sin(elevation), -Math.cos(azimuth) * horizontal],
      approximate: true};
  }
  function lightAt(value) {
    const minute = boundedMinute(value);
    const dawn = ease((minute - modelDawnMinute) / (sunriseMinute - modelDawnMinute)) *
      (1 - ease((minute - sunriseMinute) / 60));
    const dusk = ease((minute - (sunsetMinute - 60)) / 60) *
      (1 - ease((minute - sunsetMinute) / (modelTwilightMinute - sunsetMinute)));
    const daylight = ease((minute - modelDawnMinute) / (sunriseMinute + 60 - modelDawnMinute)) *
      (1 - ease((minute - (sunsetMinute - 60)) / (modelTwilightMinute - (sunsetMinute - 60))));
    return {daylight, twilight: [dusk, dawn]};
  }
  function sample(value, weatherId = 'seasonal') {
    const minute = boundedMinute(value);
    const profile = Object.hasOwn(weatherProfiles, weatherId) ? weatherProfiles[weatherId] : weatherProfiles.seasonal;
    const light = lightAt(minute), tideMetres = tideAt(minute), sun = sunAt(minute);
    const delta = tideAt(minute + 0.25) - tideAt(minute - 0.25);
    const tideTrend = Math.abs(delta) < 0.00002 ? '接近平潮' : delta > 0 ? '潮水上漲' : '潮水回落';
    return {date, utcOffset, minute, clockLabel: clockLabel(minute),
      weatherId: profile.id, weatherLabel: profile.label, weatherReferenceLabel: profile.referenceLabel,
      weather: [profile.haze, profile.rain, clamp(profile.windKph / climate.november.meanWindKph - 1, -0.66, 1)],
      twilight: light.twilight, daylight: light.daylight,
      tideMetres, tideWorld: tideMetres * 0.1, tideTrend,
      tideLabel: '鰂魚涌預報 ' + tideMetres.toFixed(2) + ' m CD',
      nextTide: tideExtrema.find(turn => turn.minute > minute) || null,
      sun, windKph: profile.windKph, windFromDegrees: profile.windFromDegrees,
      windLabel: '東風 ' + profile.windKph.toFixed(1) + ' km/h（' +
        (profile.id === 'seasonal' ? '十一月月平均參考' : '情景值') + '）',
      visibilityKm: profile.visibilityKm, fogLabel: profile.fogLabel,
      cloudAmountPercent: profile.cloudAmountPercent, relativeHumidityPercent: profile.relativeHumidityPercent,
      temperatureC: climate.november.meanTemperatureC,
      temperatureLabel: '十一月月平均 ' + climate.november.meanTemperatureC.toFixed(1) + '°C（氣候參考）',
      note: profile.note, live: false};
  }

  return {date, utcOffset, utcOffsetMinutes: utcOffset * 60, sunriseMinute, sunsetMinute,
    modelDawnMinute, modelTwilightMinute, solar, sources, tideDatum, hourlyTides, tideExtrema, tideNodes,
    climate, weatherProfiles, boundedMinute, clockLabel, tideAt, sunAt, lightAt, sample};
});
