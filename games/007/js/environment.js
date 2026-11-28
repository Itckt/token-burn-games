"use strict";

// Fixed climate reference data and an offline Hong Kong clock. These monthly
// normals are not observations, a forecast, or a probability of rain. Lighting
// uses the supplied HKO 2026 solar events; its colour blends are art direction,
// not calculated twilight, street-level visibility, or measured illumination.
var TwistEnvironment = (function () {
  const NORMAL_PERIOD = "1991–2020";
  const CLIMATE_LABEL = "天文台 1991–2020 氣候平均值";
  const CLOCK_LABEL = "香港時間（按裝置時鐘）";
  const LIGHTING_NOTE = "日出日落採用天文台 2026 資料；晨昏色彩同過渡時長屬美術模擬，唔代表實測光度。";
  const UTC_OFFSET_MINUTES = 480;
  const SOURCE_URL = "https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm";
  const TIME_SOURCE_URL = "https://www.hko.gov.hk/en/gts/time/DetermineUTC.htm";
  const SOLAR_SOURCE_URL = "https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=SRS&year=2026&rformat=csv";
  const SOLAR_LABEL = "天文台 2026 日出／日中天／日落（香港時間）";
  // HKO open data, 2026: twelve months, one [rise, transit, set] triple per
  // day, flattened into minutes after HKT midnight. No runtime requests.
  const SOLAR2026 = Object.freeze([
    Object.freeze([ // 1月
      423, 747, 1071, 423, 747, 1071, 423, 748, 1072, 424, 748, 1073, 424, 749, 1073,
      424, 749, 1074, 424, 749, 1075, 424, 750, 1075, 425, 750, 1076, 425, 751, 1077,
      425, 751, 1077, 425, 751, 1078, 425, 752, 1079, 425, 752, 1079, 425, 753, 1080,
      425, 753, 1081, 425, 753, 1082, 425, 754, 1082, 425, 754, 1083, 425, 754, 1084,
      425, 755, 1084, 425, 755, 1085, 425, 755, 1086, 424, 755, 1086, 424, 756, 1087,
      424, 756, 1088, 424, 756, 1088, 423, 756, 1089, 423, 756, 1090, 423, 757, 1090,
      422, 757, 1091
    ]),
    Object.freeze([ // 2月
      422, 757, 1092, 422, 757, 1092, 421, 757, 1093, 421, 757, 1094, 420, 757, 1094,
      420, 757, 1095, 420, 757, 1095, 419, 757, 1096, 419, 757, 1097, 418, 757, 1097,
      417, 757, 1098, 417, 757, 1098, 416, 757, 1099, 416, 757, 1099, 415, 757, 1100,
      414, 757, 1101, 414, 757, 1101, 413, 757, 1102, 412, 757, 1102, 412, 757, 1103,
      411, 757, 1103, 410, 757, 1104, 409, 757, 1104, 409, 757, 1105, 408, 756, 1105,
      407, 756, 1106, 406, 756, 1106, 406, 756, 1106
    ]),
    Object.freeze([ // 3月
      405, 756, 1107, 404, 755, 1107, 403, 755, 1108, 402, 755, 1108, 401, 755, 1109,
      401, 755, 1109, 400, 754, 1109, 399, 754, 1110, 398, 754, 1110, 397, 754, 1111,
      396, 753, 1111, 395, 753, 1111, 394, 753, 1112, 393, 753, 1112, 392, 752, 1112,
      392, 752, 1113, 391, 752, 1113, 390, 751, 1114, 389, 751, 1114, 388, 751, 1114,
      387, 751, 1115, 386, 750, 1115, 385, 750, 1115, 384, 750, 1116, 383, 749, 1116,
      382, 749, 1116, 381, 749, 1117, 380, 748, 1117, 379, 748, 1117, 378, 748, 1118,
      377, 748, 1118
    ]),
    Object.freeze([ // 4月
      376, 747, 1118, 375, 747, 1119, 375, 747, 1119, 374, 746, 1119, 373, 746, 1120,
      372, 746, 1120, 371, 745, 1120, 370, 745, 1121, 369, 745, 1121, 368, 745, 1122,
      367, 744, 1122, 366, 744, 1122, 366, 744, 1123, 365, 744, 1123, 364, 743, 1123,
      363, 743, 1124, 362, 743, 1124, 361, 743, 1124, 360, 742, 1125, 360, 742, 1125,
      359, 742, 1126, 358, 742, 1126, 357, 742, 1126, 357, 741, 1127, 356, 741, 1127,
      355, 741, 1128, 354, 741, 1128, 354, 741, 1128, 353, 741, 1129, 352, 741, 1129
    ]),
    Object.freeze([ // 5月
      352, 740, 1130, 351, 740, 1130, 350, 740, 1130, 350, 740, 1131, 349, 740, 1131,
      348, 740, 1132, 348, 740, 1132, 347, 740, 1133, 347, 740, 1133, 346, 740, 1134,
      346, 740, 1134, 345, 740, 1134, 345, 740, 1135, 344, 740, 1135, 344, 740, 1136,
      343, 740, 1136, 343, 740, 1137, 343, 740, 1137, 342, 740, 1138, 342, 740, 1138,
      341, 740, 1139, 341, 740, 1139, 341, 740, 1139, 341, 740, 1140, 340, 740, 1140,
      340, 740, 1141, 340, 740, 1141, 340, 741, 1142, 339, 741, 1142, 339, 741, 1143,
      339, 741, 1143
    ]),
    Object.freeze([ // 6月
      339, 741, 1143, 339, 741, 1144, 339, 741, 1144, 339, 742, 1145, 339, 742, 1145,
      339, 742, 1145, 339, 742, 1146, 339, 742, 1146, 339, 743, 1147, 339, 743, 1147,
      339, 743, 1147, 339, 743, 1148, 339, 743, 1148, 339, 744, 1148, 339, 744, 1148,
      339, 744, 1149, 339, 744, 1149, 339, 744, 1149, 340, 745, 1150, 340, 745, 1150,
      340, 745, 1150, 340, 745, 1150, 341, 745, 1150, 341, 746, 1151, 341, 746, 1151,
      341, 746, 1151, 342, 746, 1151, 342, 747, 1151, 342, 747, 1151, 342, 747, 1151
    ]),
    Object.freeze([ // 7月
      343, 747, 1151, 343, 747, 1151, 343, 748, 1151, 344, 748, 1151, 344, 748, 1151,
      345, 748, 1151, 345, 748, 1151, 345, 748, 1151, 346, 749, 1151, 346, 749, 1151,
      346, 749, 1151, 347, 749, 1151, 347, 749, 1151, 348, 749, 1151, 348, 749, 1150,
      348, 749, 1150, 349, 749, 1150, 349, 750, 1150, 350, 750, 1149, 350, 750, 1149,
      351, 750, 1149, 351, 750, 1148, 351, 750, 1148, 352, 750, 1148, 352, 750, 1147,
      353, 750, 1147, 353, 750, 1146, 353, 750, 1146, 354, 750, 1146, 354, 750, 1145,
      355, 750, 1145
    ]),
    Object.freeze([ // 8月
      355, 750, 1144, 356, 750, 1143, 356, 750, 1143, 356, 749, 1142, 357, 749, 1142,
      357, 749, 1141, 358, 749, 1140, 358, 749, 1140, 358, 749, 1139, 359, 749, 1139,
      359, 749, 1138, 359, 748, 1137, 360, 748, 1136, 360, 748, 1136, 361, 748, 1135,
      361, 748, 1134, 361, 747, 1133, 362, 747, 1133, 362, 747, 1132, 362, 747, 1131,
      363, 747, 1130, 363, 746, 1129, 363, 746, 1129, 364, 746, 1128, 364, 746, 1127,
      364, 745, 1126, 365, 745, 1125, 365, 745, 1124, 365, 744, 1123, 365, 744, 1122,
      366, 744, 1121
    ]),
    Object.freeze([ // 9月
      366, 743, 1120, 366, 743, 1120, 367, 743, 1119, 367, 742, 1118, 367, 742, 1117,
      367, 742, 1116, 368, 741, 1115, 368, 741, 1114, 368, 741, 1113, 369, 740, 1112,
      369, 740, 1111, 369, 740, 1110, 369, 739, 1109, 370, 739, 1108, 370, 739, 1107,
      370, 738, 1106, 371, 738, 1105, 371, 738, 1104, 371, 737, 1103, 371, 737, 1102,
      372, 737, 1101, 372, 736, 1100, 372, 736, 1099, 373, 735, 1098, 373, 735, 1097,
      373, 735, 1096, 373, 734, 1095, 374, 734, 1094, 374, 734, 1093, 374, 733, 1092
    ]),
    Object.freeze([ // 10月
      375, 733, 1091, 375, 733, 1090, 375, 732, 1089, 376, 732, 1088, 376, 732, 1087,
      376, 732, 1086, 377, 731, 1086, 377, 731, 1085, 377, 731, 1084, 378, 730, 1083,
      378, 730, 1082, 378, 730, 1081, 379, 730, 1080, 379, 729, 1079, 379, 729, 1079,
      380, 729, 1078, 380, 729, 1077, 381, 729, 1076, 381, 728, 1075, 382, 728, 1074,
      382, 728, 1074, 382, 728, 1073, 383, 728, 1072, 383, 728, 1072, 384, 727, 1071,
      384, 727, 1070, 385, 727, 1069, 385, 727, 1069, 386, 727, 1068, 386, 727, 1067,
      387, 727, 1067
    ]),
    Object.freeze([ // 11月
      387, 727, 1066, 388, 727, 1066, 388, 727, 1065, 389, 727, 1065, 389, 727, 1064,
      390, 727, 1064, 391, 727, 1063, 391, 727, 1063, 392, 727, 1062, 392, 727, 1062,
      393, 727, 1061, 394, 727, 1061, 394, 728, 1061, 395, 728, 1060, 395, 728, 1060,
      396, 728, 1060, 397, 728, 1060, 397, 728, 1059, 398, 729, 1059, 399, 729, 1059,
      399, 729, 1059, 400, 729, 1059, 401, 730, 1059, 401, 730, 1058, 402, 730, 1058,
      403, 730, 1058, 403, 731, 1058, 404, 731, 1058, 405, 731, 1058, 405, 732, 1058
    ]),
    Object.freeze([ // 12月
      406, 732, 1058, 407, 733, 1058, 407, 733, 1059, 408, 733, 1059, 409, 734, 1059,
      409, 734, 1059, 410, 735, 1059, 410, 735, 1060, 411, 735, 1060, 412, 736, 1060,
      412, 736, 1060, 413, 737, 1061, 414, 737, 1061, 414, 738, 1061, 415, 738, 1062,
      415, 739, 1062, 416, 739, 1063, 416, 740, 1063, 417, 740, 1063, 418, 741, 1064,
      418, 741, 1064, 419, 742, 1065, 419, 742, 1065, 420, 743, 1066, 420, 743, 1066,
      420, 744, 1067, 421, 744, 1068, 421, 745, 1068, 422, 745, 1069, 422, 746, 1069,
      422, 746, 1070
    ])
  ]);
  const names = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
  // Observatory station: Table 4 mean temperature; Table 5 mean RH;
  // Table 2 total rainfall; Table 6 mean cloud amount. Sunshine in that same
  // Table 6 is measured at King's Park and is deliberately not mixed in here.
  const temperature = [16.5, 17.1, 19.5, 23.0, 26.3, 28.3, 28.9, 28.7, 27.9, 25.7, 22.2, 18.2];
  const humidity = [74, 79, 82, 83, 83, 82, 81, 81, 78, 73, 72, 70];
  const rainfall = [33.2, 38.9, 75.3, 153.0, 290.6, 491.5, 385.8, 453.2, 321.4, 120.3, 39.3, 28.8];
  const cloud = [62, 72, 77, 77, 76, 77, 72, 70, 66, 58, 58, 57];
  const MONTHS = Object.freeze(names.map((name, index) => Object.freeze({
    month: index + 1, name, temperatureC: temperature[index],
    relativeHumidityPercent: humidity[index], rainfallMm: rainfall[index], cloudPercent: cloud[index]
  })));

  function inRange(value, min, max, name) {
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new RangeError("Invalid " + name + ".");
    }
    return value;
  }

  function getClimate(month) {
    return MONTHS[inRange(month, 1, 12, "month") - 1];
  }

  function daysInMonth(month, year = 2026) {
    inRange(month, 1, 12, "month");
    inRange(year, 1, 9999, "year");
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }

  function getSolar(month, day, year = 2026) {
    inRange(day, 1, daysInMonth(month, year), "day");
    // A valid date in a different year must not quietly reuse 2026 predictions.
    if (year !== 2026) return null;
    const values = SOLAR2026[month - 1], index = (day - 1) * 3;
    return Object.freeze({ year, month, day, rise: values[index], transit: values[index + 1], set: values[index + 2] });
  }

  function hongKongParts(date = new Date()) {
    // Calling the intrinsic also accepts a real Date from another realm, while
    // rejecting strings and objects with a misleading getTime method.
    let epoch;
    try { epoch = Date.prototype.getTime.call(date); }
    catch { throw new TypeError("Hong Kong time needs a Date."); }
    if (!Number.isFinite(epoch)) throw new RangeError("Invalid date.");
    const local = new Date(epoch + UTC_OFFSET_MINUTES * 60000);
    if (!Number.isFinite(local.getTime())) throw new RangeError("Date is outside the supported range.");
    return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1,
      day: local.getUTCDate(), weekday: local.getUTCDay(), hour: local.getUTCHours(),
      minute: local.getUTCMinutes(), second: local.getUTCSeconds(), utcOffsetMinutes: UTC_OFFSET_MINUTES };
  }

  function formatTime(parts, includeSeconds = false) {
    if (!parts || typeof parts !== "object") throw new TypeError("Time parts are required.");
    if (typeof includeSeconds !== "boolean") throw new TypeError("Invalid time format.");
    const hour = inRange(parts.hour, 0, 23, "hour"), minute = inRange(parts.minute, 0, 59, "minute");
    const pad = value => String(value).padStart(2, "0");
    const base = pad(hour) + ":" + pad(minute);
    return includeSeconds ? base + ":" + pad(inRange(parts.second, 0, 59, "second")) : base;
  }

  function sceneLight(hour, minute = 0, solar = null) {
    const time = inRange(hour, 0, 23, "hour") * 60 + inRange(minute, 0, 59, "minute");
    const smooth = t => t * t * (3 - 2 * t);
    let dawnStart = 360, dawnEnd = 480, duskStart = 1020, duskEnd = 1140;
    if (solar !== null) {
      if (typeof solar !== "object") throw new TypeError("Invalid solar events.");
      for (const name of ["rise", "transit", "set"]) inRange(solar[name], 0, 1439, name);
      if (solar.rise >= solar.transit || solar.transit >= solar.set) throw new RangeError("Solar events must be in chronological order.");
      // Half an hour on either side is a design choice, not an HKO twilight
      // prediction. The isDaylight flag below uses the exact published events.
      dawnStart = solar.rise - 30; dawnEnd = solar.rise + 30;
      duskStart = solar.set - 30; duskEnd = solar.set + 30;
    }
    let phase = "night", label = "夜景", daylight = 0;
    if (time >= dawnStart && time < dawnEnd) {
      phase = "dawn"; label = "晨光"; daylight = smooth((time - dawnStart) / (dawnEnd - dawnStart));
    } else if (time >= dawnEnd && time < duskStart) {
      phase = "day"; label = "日光"; daylight = 1;
    } else if (time >= duskStart && time < duskEnd) {
      phase = "dusk"; label = "黃昏"; daylight = 1 - smooth((time - duskStart) / (duskEnd - duskStart));
    }
    return { phase, label, daylight, glow: 1 - daylight, warmth: 4 * daylight * (1 - daylight),
      solarAvailable: solar !== null, isDaylight: solar ? time >= solar.rise && time < solar.set : null };
  }

  // Approximate geometric Sun direction at the Observatory reference point.
  // HKO supplies the date's meridian transit. The Fourier approximation for
  // solar declination uses day of year (Spencer, 1971).
  function sunDirection(minutes, solar) {
    if (!solar) return null;
    const ordinal = (Date.UTC(solar.year, solar.month - 1, solar.day) - Date.UTC(solar.year, 0, 1)) / 86400000;
    const g = 2 * Math.PI * ordinal / 365;
    const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
      - 0.006758 * Math.cos(2*g) + 0.000907 * Math.sin(2*g) - 0.002697 * Math.cos(3*g) + 0.00148 * Math.sin(3*g);
    const lat = 22.302027777777777 * Math.PI / 180;
    const hour = (minutes - solar.transit) * Math.PI / 720;
    const across = Math.cos(dec) * Math.cos(hour), tilt = Math.sin(dec);
    const east = -Math.cos(dec) * Math.sin(hour);
    const up = Math.sin(lat) * tilt + Math.cos(lat) * across;
    const north = Math.cos(lat) * tilt - Math.sin(lat) * across;
    return [east, up, -north]; // Both WebGL scenes use negative z for north.
  }

  return Object.freeze({ MONTHS, NORMAL_PERIOD, CLIMATE_LABEL, CLOCK_LABEL, LIGHTING_NOTE,
    UTC_OFFSET_MINUTES, SOURCE_URL, TIME_SOURCE_URL, SOLAR_SOURCE_URL, SOLAR_LABEL, SOLAR2026,
    getClimate, daysInMonth, getSolar, hongKongParts, formatTime, sceneLight, sunDirection });
})();

if (typeof module !== "undefined" && module.exports) module.exports = TwistEnvironment;
