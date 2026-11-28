(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else (root.FieldAtlas ||= {}).hkSun = factory();
})(globalThis, function () {
  "use strict";

  const DEGREE = Math.PI / 180, SUNRISE_ELEVATION = -0.833;
  function freeze(value) {
    for (const item of Object.values(value)) if (item && typeof item === "object") freeze(item);
    return Object.freeze(value);
  }
  const DEFAULT_SITE = freeze({ id: "eastdam", latitude: 22.3636534891, longitude: 114.3742170793,
    date: "2026-11-26", utcOffset: 8 });
  // Offline reference values checked on the date below. These are climate
  // normals and published astronomy, not a live forecast or East Dam readings.
  const REFERENCE = freeze({
    capturedDate: "2026-11-26", sceneDate: "2026-11-26", timezone: "HKT", utcOffset: 8,
    climatePeriod: "1991–2020", climateStation: "Hong Kong Observatory",
    dailyNormals: { month: 11, day: 26, meanC: 20.9, maxC: 23.1, minC: 19.0,
      relativeHumidityPct: 73, cloudPct: 59, rainMm: 1.6, pressureHpa: 1018.1,
      aggregation: "30-year average of the five-day period centred on 26 November" },
    monthlyNormals: { month: 11, meanC: 22.2, maxC: 24.5, minC: 20.3,
      relativeHumidityPct: 72, cloudPct: 58, rainMm: 39.3, rainDaysAtLeast01mm: 5.70 },
    astronomyReference: { date: "2026-11-26", station: "Hong Kong Observatory headquarters",
      latitude: 22 + 18 / 60 + 7.3 / 3600, longitude: 114 + 10 / 60 + 27.6 / 3600,
      utcOffset: 8, sunrise: "06:43", noon: "12:10", sunset: "17:38",
      sunriseMinutes: 403, noonMinutes: 730, sunsetMinutes: 1058,
      horizon: "Upper solar limb at an unobstructed mean-sea-level horizon under normal atmospheric conditions" },
    sourceURLs: {
      time: "https://www.hko.gov.hk/en/gts/time/item_list.htm",
      dailyNormals: "https://www.hko.gov.hk/en/cis/normal/1991_2020/dnormal11.htm",
      monthlyNormals: "https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm",
      astronomy: "https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf",
      astronomyDefinition: "https://www.hko.gov.hk/en/gts/astron2026/files/HKO_almanac_2026.pdf",
      solarFormula: "https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF"
    }
  });
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const wrap = (value, period) => ((value % period) + period) % period;

  function settings(site = DEFAULT_SITE) {
    const latitude = site?.latitude ?? DEFAULT_SITE.latitude;
    const longitude = site?.longitude ?? DEFAULT_SITE.longitude;
    const utcOffset = site?.utcOffset ?? DEFAULT_SITE.utcOffset;
    const date = site?.date ?? DEFAULT_SITE.date;
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
        !Number.isFinite(utcOffset) || Math.abs(utcOffset) > 14 || typeof date !== "string") {
      throw new RangeError("Invalid solar site or UTC offset");
    }
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!parts) throw new RangeError("Solar date must be YYYY-MM-DD");
    const year = Number(parts[1]), month = Number(parts[2]), day = Number(parts[3]);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const months = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (year < 1 || month < 1 || month > 12 || day < 1 || day > months[month - 1]) {
      throw new RangeError("Invalid Gregorian solar date");
    }
    const dayOfYear = day + months.slice(0, month - 1).reduce((sum, length) => sum + length, 0);
    return { latitude, longitude, utcOffset, dayOfYear, days: leap ? 366 : 365 };
  }
  // NOAA's general solar-position approximation. Local clock hours and the
  // explicit UTC offset are used; the host computer's timezone is irrelevant.
  function terms(hour, { dayOfYear, days }) {
    const gamma = 2 * Math.PI / days * (dayOfYear - 1 + (hour - 12) / 24);
    const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
      - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
    const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
      - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
      - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
    return { equation, declination };
  }
  function vector(hour, site) {
    const { equation, declination } = terms(hour, site), latitude = site.latitude * DEGREE;
    const solarMinutes = hour * 60 + equation + 4 * site.longitude - 60 * site.utcOffset;
    const angle = (solarMinutes / 4 - 180) * DEGREE;
    const east = -Math.cos(declination) * Math.sin(angle);
    const north = Math.cos(latitude) * Math.sin(declination) - Math.sin(latitude) * Math.cos(declination) * Math.cos(angle);
    const up = Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(angle);
    const length = Math.hypot(east, up, north);
    return [east / length, up / length, -north / length];
  }
  function direction(hour, site = DEFAULT_SITE) {
    if (!Number.isFinite(hour)) throw new RangeError("Solar hour must be finite");
    return vector(wrap(hour, 24), settings(site));
  }
  function position(hour, site = DEFAULT_SITE) {
    const sun = direction(hour, site);
    return { direction: sun, elevation: Math.asin(clamp(sun[1], -1, 1)) / DEGREE,
      azimuth: wrap(Math.atan2(sun[0], -sun[2]) / DEGREE, 360) };
  }
  function solarEvents(site = DEFAULT_SITE) {
    const data = settings(site), latitude = data.latitude * DEGREE;
    let noon = 720 - 4 * data.longitude + 60 * data.utcOffset;
    for (let i = 0; i < 6; i++) noon = 720 - 4 * data.longitude - terms(noon / 60, data).equation + 60 * data.utcOffset;
    function event(morning) {
      let minute = noon + (morning ? -360 : 360);
      for (let i = 0; i < 8; i++) {
        const { equation, declination } = terms(minute / 60, data);
        const crossing = (Math.sin(SUNRISE_ELEVATION * DEGREE) - Math.sin(latitude) * Math.sin(declination))
          / (Math.cos(latitude) * Math.cos(declination));
        if (crossing < -1 || crossing > 1) return null;
        const hourAngle = Math.acos(clamp(crossing, -1, 1)) / DEGREE;
        minute = 720 - 4 * data.longitude - equation + 60 * data.utcOffset + (morning ? -4 : 4) * hourAngle;
      }
      return wrap(minute, 1440);
    }
    const sunriseMinutes = event(true), sunsetMinutes = event(false), noonMinutes = wrap(noon, 1440);
    const daylightMinutes = sunriseMinutes === null || sunsetMinutes === null
      ? (vector(noonMinutes / 60, data)[1] > Math.sin(SUNRISE_ELEVATION * DEGREE) ? 1440 : 0)
      : wrap(sunsetMinutes - sunriseMinutes, 1440);
    return { sunriseMinutes, noonMinutes, sunsetMinutes, daylightMinutes };
  }
  return { DEFAULT_SITE, REFERENCE, SUNRISE_ELEVATION, direction, position, solarEvents };
});
