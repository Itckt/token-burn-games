(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.Rift = root.Rift || {}).environment = api;
})(globalThis, function () {
  'use strict';

  // Offline reference data, not a weather feed. The selected dates provide the
  // light direction; seasonal averages do not describe weather on those dates.
  const SOURCES = [
    {id:'hko-normals', name:'香港天文台：1991–2020 氣候常值',
      url:'https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm',
      accessedAt:'2026-11-26', dataPeriod:'1991–2020',
      notes:'氣溫、相對濕度、雲量及風速係天文台總部月平均；雨量係平均每月總量；風向係盛行來向。唔係浸大即時或逐小時觀測。'},
    {id:'hko-november', name:'香港天文台：2026 年十一月天文年曆',
      url:'https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf',
      accessedAt:'2026-11-26', dataPeriod:'2026-11-26',
      notes:'26 日：日出 06:43、太陽上中天 12:10、日落 17:38，全部係香港時間。'},
    {id:'hko-july', name:'香港天文台：2026 年七月天文年曆',
      url:'https://www.hko.gov.hk/en/gts/astron2026/files/2026cal07.pdf',
      accessedAt:'2026-11-26', dataPeriod:'2026-07-15',
      notes:'15 日：日出 05:48、太陽上中天 12:29、日落 19:10，全部係香港時間。'},
    {id:'noaa-solar', name:'NOAA：近似太陽位置公式',
      url:'https://gml.noaa.gov/grad/solcalc/solareqns.PDF',
      accessedAt:'2026-11-26',
      notes:'離線估算照明方向；冇模擬地形遮擋、大氣折射或精密曆算。顯示嘅日出日落直接引用天文台年曆。'},
    {id:'hko-wind', name:'香港天文台：風的成因',
      url:'https://my.weather.gov.hk/en/education/weather/wind-and-pressure/00111-the-origin-of-wind.html',
      accessedAt:'2026-11-26',
      notes:'風向係風嘅來向；雨線向相反方向飄。樓宇同地形會改變校園局部風況。'}
  ];
  const WEATHER_BASIS = '香港天文台 1991–2020 氣候常值；場景時間及天氣效果屬示意，唔係當日實測。';
  const LOCATION = {latitude:22.33915, longitude:114.18145, timeZoneHours:8};
  const NOVEMBER = {temperatureMeanC:22.2, rhMeanPct:72, cloudMeanPct:58,
    monthlyRainMm:39.3, windKmh:9.9, windFromDeg:90};
  const JULY = {temperatureMeanC:28.9, rhMeanPct:81, cloudMeanPct:72,
    monthlyRainMm:385.8, windKmh:9.9, windFromDeg:260};
  const NOVEMBER_DAYLIGHT = {sunrise:'06:43', transit:'12:10', sunset:'17:38', timeZone:'HKT'};
  const JULY_DAYLIGHT = {sunrise:'05:48', transit:'12:29', sunset:'19:10', timeZone:'HKT'};
  const DEFAULT_ID = 'november-evening';
  const PRESETS = [
    {id:'november-afternoon', label:'十一月下晝', date:'2026-11-26', minutes:15*60+30,
      month:11, weather:NOVEMBER, daylight:NOVEMBER_DAYLIGHT, basis:WEATHER_BASIS,
      sourceIds:['hko-normals','hko-november','noaa-solar','hko-wind']},
    {id:DEFAULT_ID, label:'十一月入夜', date:'2026-11-26', minutes:18*60+30,
      month:11, weather:NOVEMBER, daylight:NOVEMBER_DAYLIGHT, basis:WEATHER_BASIS,
      sourceIds:['hko-normals','hko-november','noaa-solar','hko-wind']},
    {id:'july-rain', label:'七月驟雨', date:'2026-07-15', minutes:15*60,
      month:7, weather:JULY, daylight:JULY_DAYLIGHT, basis:WEATHER_BASIS,
      sourceIds:['hko-normals','hko-july','noaa-solar','hko-wind']}
  ];
  function freeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }
  freeze(SOURCES);freeze(PRESETS);freeze(LOCATION);
  const getPreset = id => PRESETS.find(p => p.id === id) || PRESETS.find(p => p.id === DEFAULT_ID);
  const clock = minutes => String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
  function describe(id) {
    const p=getPreset(id), w=p.weather;
    return p.date+' '+clock(p.minutes)+' 香港時間 · '+p.month+' 月平均 '+w.temperatureMeanC+'°C／濕度 '+w.rhMeanPct+'%（1991–2020）· 天氣效果屬示意';
  }
  const RAD=Math.PI/180, clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  function solarPosition(date, minutes, latitude=LOCATION.latitude, longitude=LOCATION.longitude) {
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match || !Number.isFinite(minutes) || minutes<0 || minutes>=1440 ||
        !Number.isFinite(latitude) || Math.abs(latitude)>90 ||
        !Number.isFinite(longitude) || Math.abs(longitude)>180) throw new RangeError('Invalid solar date, HKT time or location');
    const [,yearText,monthText,dayText]=match, year=Number(yearText), month=Number(monthText), day=Number(dayText);
    const value=new Date(Date.UTC(year,month-1,day));
    if (year<100 || value.getUTCFullYear()!==year || value.getUTCMonth()!==month-1 || value.getUTCDate()!==day) {
      throw new RangeError('Invalid solar calendar date');
    }
    const leap=year%4===0 && (year%100!==0 || year%400===0), days=leap?366:365;
    const ordinal=(value.getTime()-Date.UTC(year,0,1))/86400000+1;
    // NOAA fractional-year approximation. All civil time is explicit HKT, so
    // host timezone and daylight-saving settings cannot alter the scene.
    const gamma=2*Math.PI/days*(ordinal-1+(minutes/60-12)/24);
    const eq=229.18*(.000075+.001868*Math.cos(gamma)-.032077*Math.sin(gamma)-.014615*Math.cos(2*gamma)-.040849*Math.sin(2*gamma));
    const decl=.006918-.399912*Math.cos(gamma)+.070257*Math.sin(gamma)-.006758*Math.cos(2*gamma)+.000907*Math.sin(2*gamma)-.002697*Math.cos(3*gamma)+.00148*Math.sin(3*gamma);
    const hourAngle=(minutes+eq+4*longitude-60*LOCATION.timeZoneHours)/4-180;
    const lat=latitude*RAD, hour=hourAngle*RAD;
    const east=-Math.cos(decl)*Math.sin(hour);
    const up=Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(hour);
    const north=Math.cos(lat)*Math.sin(decl)-Math.sin(lat)*Math.cos(decl)*Math.cos(hour);
    const elevation=Math.asin(clamp(up,-1,1))/RAD;
    const azimuth=(Math.atan2(east,north)/RAD+360)%360;
    return {elevation, azimuth, direction:[east,up,-north], equationOfTimeMinutes:eq};
  }
  function windVector(fromDegrees) {
    if (!Number.isFinite(fromDegrees)) throw new RangeError('Invalid wind direction');
    // Meteorological direction is FROM; world +x is east and +z is south.
    return [-Math.sin(fromDegrees*RAD),0,Math.cos(fromDegrees*RAD)];
  }
  // These colours, exposure and rain coefficients are art direction, not weather
  // measurements. In particular, monthly millimetres are NOT a rainfall rate.
  function visual(id) {
    const p=getPreset(id), sun=solarPosition(p.date,p.minutes), rainy=p.id==='july-rain';
    const daylight=clamp((sun.elevation+6)/12,0,1), night=1-daylight;
    const rain=rainy?.64:0, wind=windVector(p.weather.windFromDeg);
    return {
      id:p.id, sun:sun.direction, sunElevation:sun.elevation, sunAzimuth:sun.azimuth, daylight,
      ambient:rainy?[.59,.65,.68]:daylight?[.67,.70,.73]:[.35,.40,.46],
      sunColor:rainy?[.10,.105,.11]:daylight?[.46,.40,.31]:[0,0,0],
      skyTop:rainy?[.32,.40,.45]:daylight?[.33,.59,.74]:[.045,.085,.14],
      skyBottom:rainy?[.65,.70,.70]:daylight?[.80,.85,.83]:[.22,.27,.31],
      fog:rainy?[.61,.67,.68]:daylight?[.73,.79,.79]:[.15,.20,.24],
      rainTint:[.72,.84,.87], cloud:rainy?.82:.32, haze:rainy?.50:.12+night*.08,
      wetness:rainy?.72:0, emissive:.18+night*.92, districtBloom:.04+night*.10,
      rain, wind, rainFlow:wind.map(v=>v*(p.weather.windKmh/3.6)/14)
    };
  }
  return {PRESETS,SOURCES,WEATHER_BASIS,LOCATION,DEFAULT_ID,getPreset,describe,solarPosition,windVector,visual};
});
