(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FoundryAtmosphere = api;
})(globalThis, function () {
  "use strict";

  // Climate: HKO 1991–2020 normals, NOT observations or a current forecast.
  // https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm (tables 2, 4, 5, 6).
  // Sun: NOAA's fractional-year approximation, not its higher-precision Meeus calculator.
  // https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF
  // Coordinate basis: https://www.hko.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm
  // The default observer is HKO at mean sea level; world X=east, Y=up, Z=south.
  const REFERENCE = Object.freeze({latitude: 22.3020, longitude: 114.1743, timezone: 8});
  const SOURCES = Object.freeze({
    climate: "https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm",
    observer: "https://www.hko.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm",
    solar: "https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF",
    almanac: "https://www.weather.gov.hk/en/gts/astron2026/files/2026cal11.pdf"
  });
  // HKO's published 26 November 2026 reference, all in Hong Kong Time (UTC+8).
  // Sunrise/set refer to the upper solar limb at an unobstructed sea-level horizon.
  const ALMANAC = Object.freeze({year: 2026, month: 11, day: 26, sunrise: "06:43", transit: "12:10", sunset: "17:38"});
  const CLIMATE = Object.freeze({
    5: Object.freeze({month: 5, period: "1991–2020", meanC: 26.3, maxC: 28.8, minC: 24.5,
      rhPercent: 83, rh1400Percent: 76, cloudPercent: 76, monthlyRainMm: 290.6, sunshineHours: 138.8}),
    7: Object.freeze({month: 7, period: "1991–2020", meanC: 28.9, maxC: 31.6, minC: 26.9,
      rhPercent: 81, rh1400Percent: 74, cloudPercent: 72, monthlyRainMm: 385.8, sunshineHours: 197.3}),
    11: Object.freeze({month: 11, period: "1991–2020", meanC: 22.2, maxC: 24.5, minC: 20.3,
      rhPercent: 72, rh1400Percent: 65, cloudPercent: 58, monthlyRainMm: 39.3, sunshineHours: 172.3})
  });

  // These are authored art-direction values, not meteorological measurements.
  // In particular, monthlyRainMm is NEVER converted to a particle rate or wetness.
  function look(ambient, direct, fogDensity, sky, fog, rain, wetness) {
    return Object.freeze({ambient, direct, fogDensity, sky: Object.freeze(sky),
      fog: Object.freeze(fog), rain, wetness});
  }
  const dry = look(0.54, 0.96, 0.0025, [0.67, 0.81, 0.88], [0.78, 0.85, 0.86], 0, 0.04);
  const rain = look(0.62, 0.30, 0.007, [0.52, 0.60, 0.65], [0.61, 0.68, 0.71], 0.65, 0.82);
  const PRESETS = Object.freeze([
    Object.freeze({id: "nov-afternoon", label: "十一月・秋日下午", year: 2026, month: 11, day: 26, hour: 14, climateMonth: 11, appearance: dry}),
    Object.freeze({id: "nov-dusk", label: "十一月・日落前", year: 2026, month: 11, day: 26, hour: 17.1, climateMonth: 11, appearance: dry}),
    Object.freeze({id: "july-rain", label: "七月・雨中街道", year: 2026, month: 7, day: 15, hour: 14, climateMonth: 7, appearance: rain}),
    Object.freeze({id: "night", label: "十一月・街燈夜色", year: 2026, month: 11, day: 26, hour: 20, climateMonth: 11, appearance: dry})
  ]);
  const RAD = Math.PI / 180, DEG = 180 / Math.PI;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
  function smooth(low, high, value) {
    const t = clamp((value - low) / (high - low), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function unit(vector) {
    const length = Math.hypot(...vector);
    return vector.map(value => value / length);
  }
  function number(value, name, low, high, integer = false) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < low || value > high || (integer && !Number.isInteger(value))) {
      throw new RangeError(name + " must be " + (integer ? "an integer " : "a finite number ") + "between " + low + " and " + high + ".");
    }
    return value;
  }
  function sunPosition(input) {
    if (!input || typeof input !== "object") throw new TypeError("A date and local hour are required.");
    const year = number(input.year, "year", 1, 9999, true);
    const month = number(input.month, "month", 1, 12, true);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const day = number(input.day, "day", 1, days[month - 1], true);
    const hour = number(input.hour, "hour", 0, 24);
    if (hour === 24) throw new RangeError("hour must be less than 24; use the next date for midnight.");
    const latitude = number(input.latitude === undefined ? REFERENCE.latitude : input.latitude, "latitude", -90, 90);
    const longitude = number(input.longitude === undefined ? REFERENCE.longitude : input.longitude, "longitude", -180, 180);
    const timezone = number(input.timezone === undefined ? REFERENCE.timezone : input.timezone, "timezone", -14, 14);
    const dayOfYear = days.slice(0, month - 1).reduce((sum, count) => sum + count, day);
    const gamma = 2 * Math.PI / (leap ? 366 : 365) * (dayOfYear - 1 + (hour - 12) / 24);
    const equationTime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
      - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
    const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
      - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
      - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
    const solarMinutes = ((hour * 60 + equationTime + 4 * longitude - 60 * timezone) % 1440 + 1440) % 1440;
    const hourAngle = (solarMinutes / 4 - 180) * RAD, latitudeRadians = latitude * RAD;
    const east = -Math.cos(declination) * Math.sin(hourAngle);
    const north = Math.cos(latitudeRadians) * Math.sin(declination)
      - Math.sin(latitudeRadians) * Math.cos(declination) * Math.cos(hourAngle);
    const up = Math.sin(latitudeRadians) * Math.sin(declination)
      + Math.cos(latitudeRadians) * Math.cos(declination) * Math.cos(hourAngle);
    return {
      altitude: Math.asin(clamp(up, -1, 1)) * DEG,
      azimuth: ((Math.atan2(east, north) * DEG) % 360 + 360) % 360,
      light: unit([east, up, -north]),
      dayOfYear, equationTime, declination: declination * DEG, solarMinutes,
      latitude, longitude, timezone
    };
  }
  function environment(presetId, hour, location) {
    const preset = PRESETS.find(item => item.id === presetId);
    if (!preset) throw new RangeError("Unknown atmosphere preset: " + presetId);
    if (location !== undefined && (!location || typeof location !== "object")) throw new TypeError("location must contain latitude and longitude.");
    const time = hour === undefined ? preset.hour : hour;
    const sun = sunPosition({year: preset.year, month: preset.month, day: preset.day, hour: time,
      latitude: location?.latitude, longitude: location?.longitude, timezone: location?.timezone});
    const appearance = preset.appearance;
    const daylight = smooth(-6, 8, sun.altitude);
    const solarStrength = smooth(-0.833, 12, sun.altitude);
    const warmth = (1 - smooth(0, 18, sun.altitude)) * smooth(-6, 0, sun.altitude);
    const warmSky = mix(appearance.sky, [0.84, 0.61, 0.46], warmth * (1 - appearance.rain) * 0.70);
    const warmFog = mix(appearance.fog, [0.82, 0.65, 0.53], warmth * (1 - appearance.rain) * 0.45);
    const solarColor = mix([1, 0.96, 0.87], [1, 0.58, 0.30], warmth * (1 - appearance.rain * 0.6));
    // The night fill is an authored, moon-like light for readable play. It is NOT
    // a calculated lunar position. The actual below-horizon sun stays in .sun.
    const solarLight = sun.altitude > 0;
    return {
      id: preset.id, label: preset.label, year: preset.year, month: preset.month, day: preset.day, hour: time,
      climate: CLIMATE[preset.climateMonth], sun,
      light: solarLight ? sun.light.slice() : unit([-0.38, 0.72, 0.58]),
      lightSource: solarLight ? "sun" : "night-fill",
      ambient: 0.28 + (appearance.ambient - 0.28) * daylight,
      direct: 0.14 + (appearance.direct - 0.14) * solarStrength,
      shadow: daylight * (1 - appearance.rain * 0.75),
      fog: {color: mix([0.12, 0.18, 0.25], warmFog, daylight), density: appearance.fogDensity * (1.2 - 0.2 * daylight)},
      sky: mix([0.055, 0.09, 0.16], warmSky, daylight),
      sunColor: mix([0.64, 0.75, 1], solarColor, daylight),
      rain: appearance.rain, wetness: appearance.wetness, night: sun.altitude < -6
    };
  }
  return {REFERENCE, SOURCES, ALMANAC, CLIMATE, PRESETS, sunPosition, environment};
});
