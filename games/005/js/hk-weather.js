(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CupWeather = factory();
})(globalThis, function () {
  'use strict';

  const retrieved = '2026-11-26';
  const hkoSources = Object.freeze([
    Object.freeze({
      id:'climate-normals', title:'Monthly Meteorological Normals for Hong Kong (1991–2020)',
      url:'https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm',
      retrieved, type:'climatological-normals', tables:Object.freeze([2,4,5]),
      note:'Monthly rainfall total, Observatory mean temperature and mean relative humidity; not a current weather observation.'
    }),
    Object.freeze({
      id:'sun-november', title:'Hong Kong Observatory Almanac 2026 — November',
      url:'https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf',
      retrieved, type:'astronomical-table', page:1, date:'2026-11-26',
      note:'26 November: sunrise 06:43, sun transit 12:10, sunset 17:38, Hong Kong Time.'
    }),
    Object.freeze({
      id:'sun-june', title:'Hong Kong Observatory Almanac 2026 — June',
      url:'https://www.hko.gov.hk/en/gts/astron2026/files/2026cal06.pdf',
      retrieved, type:'astronomical-table', page:1, date:'2026-06-21',
      note:'21 June: sunrise 05:40, sun transit 12:25, sunset 19:10, Hong Kong Time.'
    }),
    Object.freeze({
      id:'sun-reference', title:'HKO Interactive Sun Path Diagram',
      url:'https://www.weather.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm',
      retrieved, type:'astronomical-reference',
      note:'HKO reference location: latitude 22.3020°, longitude 114.1743°, at mean sea level. The street lighting estimate uses this latitude, not a live sun-path service.'
    })
  ]);

  // temp / RH are monthly means, not observations at the selected clock time.
  // monthlyRain is a monthly total in mm; it must not become an hourly rate.
  // Solar times below are minute-of-day values in HKT (UTC+8).
  const climates = Object.freeze({
    autumn:Object.freeze({
      key:'autumn', label:'十一月・晚秋', month:11, temp:22.2, RH:72, monthlyRain:39.3,
      date:'2026-11-26', sunrise:403, transit:730, sunset:1058
    }),
    summer:Object.freeze({
      key:'summer', label:'六月・盛夏', month:6, temp:28.3, RH:82, monthlyRain:491.5,
      date:'2026-06-21', sunrise:340, transit:745, sunset:1150
    })
  });

  const streetSignSpec = Object.freeze({
    drawing:'H 2206D', revision:'2022-11', unit:'mm',
    heightMM:324, widthMinMM:750, widthMaxMM:2000, widthStepMM:50,
    cornerRadiusMM:25, thicknessMM:3,
    background:'#ffffff', foreground:'#000000', border:'#000000',
    capitalHeightMM:70, lowercaseHeightMM:50, numberHeightMM:50, chineseHeightMM:98,
    englishFont:'Transport Medium',
    chineseFont:'Avector Chinese True Type Fonts (Hong Kong) — BlackBold',
    source:Object.freeze({
      title:'Highways Department — Street Name Plate with Building Numbers',
      url:'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2206d.pdf',
      retrieved, page:1
    }),
    note:'Use these proportions and black-on-white styling for a procedural sign. System-font substitutions are illustrative; no font files are bundled.'
  });

  const minMinutes = 6*60, maxMinutes = 23*60, defaultMinutes = 19*60+30;
  const twilightMinutes = 30;
  const clamp = (value, low, high) => Math.max(low,Math.min(high,value));
  function smooth(start, end, value) {
    const t = clamp((value-start)/(end-start),0,1);
    return t*t*(3-2*t);
  }

  // Formatting is deliberately independent of Date and the host's timezone.
  // A finite number wraps through 24 hours; malformed values use 19:30 HKT.
  function formatTime(minutes = defaultMinutes) {
    const valid = Number.isFinite(minutes) ? minutes : defaultMinutes;
    const wrapped = ((Math.round(valid)%1440)+1440)%1440;
    return String(Math.floor(wrapped/60)).padStart(2,'0')+':'+String(wrapped%60).padStart(2,'0');
  }

  function state(climateKey = 'autumn', minutes = defaultMinutes, rainOn = false) {
    const key = typeof climateKey === 'string' && Object.prototype.hasOwnProperty.call(climates,climateKey) ? climateKey : 'autumn';
    const climate = climates[key];
    const time = clamp(Number.isFinite(minutes) ? minutes : defaultMinutes,minMinutes,maxMinutes);
    const {sunrise, sunset} = climate;
    const dawn = smooth(sunrise-twilightMinutes,sunrise+twilightMinutes,time);
    const dusk = 1-smooth(sunset-twilightMinutes,sunset+twilightMinutes,time);
    const daylight = clamp(dawn*dusk,0,1);
    // A warm low-light interval before sunset / after sunrise, fading through
    // the illustrative twilight ramp. These are art controls, not solar angles.
    const nearHorizon = Math.max(
      1-smooth(0,90,Math.abs(time-sunrise)),
      1-smooth(0,90,Math.abs(time-sunset))
    );
    const warmth = clamp(nearHorizon*daylight,0,1);
    const solarStatus = time <= sunrise-twilightMinutes || time >= sunset+twilightMinutes ? 'night' :
      time < sunrise || time > sunset ? 'twilight' : 'day';
    return Object.freeze({
      climateKey:key, climate, date:climate.date, minutes:time,
      timeHKT:formatTime(time), timezone:'UTC+8',
      temp:climate.temp, RH:climate.RH, monthlyRain:climate.monthlyRain,
      daylight, warmth, rain:rainOn === true ? 0.8 : 0, solarStatus,
      rainLabel:'雨景示意（可切換）',
      climateLabel:'1991–2020 氣候平均值',
      note:'固定日期及離線場景，唔係即時天氣；光照同雨景係示意。', live:false
    });
  }

  const rad = Math.PI/180, latitude = 22.3020*rad;
  const sinLat = Math.sin(latitude), cosLat = Math.cos(latitude);
  // Unit vector TOWARDS the sun, in the diorama's (x, up, z) axes. The
  // canonical plan has east at +x and north at -z. Retain signed altitude:
  // the renderer, not the astronomy, decides how to light a night street.
  function streetSun(lighting = state(), northAxis = [0,-1]) {
    const {sunrise, transit, sunset} = lighting.climate;
    // Infer one declination for this fixed day from its length. At rise/set
    // the solar centre is approximately -0.833° on a level sea horizon.
    // sin(alt) = A sin(dec) + B cos(dec) = hypot(A,B) sin(dec+atan2(B,A)).
    const halfDayAngle = (sunset-sunrise)*rad/8;
    const b = cosLat*Math.cos(halfDayAngle);
    const dec = Math.asin(Math.sin(-0.833*rad)/Math.hypot(sinLat,b))-Math.atan2(b,sinLat);
    const hourAngle = (lighting.minutes-transit)*rad/4; // 15 degrees per solar hour
    const meridian = Math.cos(dec)*Math.cos(hourAngle);
    const east = -Math.cos(dec)*Math.sin(hourAngle);
    const north = cosLat*Math.sin(dec)-sinLat*meridian;
    const up = sinLat*Math.sin(dec)+cosLat*meridian;
    const length = Math.hypot(northAxis[0],northAxis[1]);
    if (!Number.isFinite(length) || !length) throw new RangeError('Street north needs a finite x/z direction');
    const nx = northAxis[0]/length, nz = northAxis[1]/length;
    return Object.freeze([nx*north-nz*east, up, nz*north+nx*east]);
  }

  return {climates,hkoSources,streetSignSpec,minMinutes,maxMinutes,defaultMinutes,formatTime,state,streetSun};
});
