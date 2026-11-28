/* Hong Kong reference data, bundled for offline play.
   Climate normals are 30-year statistics, NOT current weather.
   The clock below is the player's chosen café time, NOT the device clock.
   HKO almanac times and NOAA approximate solar positions remain distinct. */
(function () {
  'use strict';
  const sources=Object.freeze([
    Object.freeze({id:'hko-normals',title:'香港天文台：香港每月氣象正常值（1991–2020）',
      url:'https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm',
      detail:'表 2：月總雨量與 ≥0.1 mm 雨日；表 4：平均氣溫；表 5：平均相對濕度；表 6：平均雲量。'}),
    Object.freeze({id:'hko-almanac-2026',title:'香港天文台年曆 2026',
      url:'https://www.hko.gov.hk/en/gts/astron2026/almanac2026_index.htm',
      detail:'預設日期的日出、日落為年曆所列香港時間，並非本程式近似公式的輸出。'}),
    Object.freeze({id:'hko-time',title:'香港天文台：時間服務的基本知識',
      url:'https://www.hko.gov.hk/en/gts/time/item_list.htm',
      detail:'香港標準時間 HKT = UTC + 8 小時。'}),
    Object.freeze({id:'hko-sun-reference',title:'香港天文台：互動太陽路徑圖',
      url:'https://www.hko.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm',
      detail:'預設參考點為香港天文台，北緯 22.3020°、東經 114.1743°、海平面；不是虛構茶餐廳的實測位置。'}),
    Object.freeze({id:'noaa-solar',title:'NOAA：General Solar Position Calculations',
      url:'https://gml.noaa.gov/grad/solcalc/solareqns.PDF',
      detail:'以年內日數、均時差、赤緯及時角近似太陽位置；方位由真北順時針計。未模擬建物、山勢或大氣折射。'}),
    Object.freeze({id:'noaa-twilight',title:'NOAA：Solar Calculation Glossary',
      url:'https://gml.noaa.gov/grad/solcalc/glossary.html',
      detail:'民用曙暮光的太陽高度界線為 −6°；本作在 0° 至 −6° 之間的夜色混合為視覺設計。'})
  ]);
  const monthNames=['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];
  // Columns: temperature °C, humidity %, monthly rainfall mm,
  // mean days with >= 0.1 mm rain, mean cloud amount %.
  const normalRows=[
    [16.5,74,33.2,5.70,62], [17.1,79,38.9,7.97,72],
    [19.5,82,75.3,10.50,77], [23.0,83,153.0,11.37,77],
    [26.3,83,290.6,15.37,76], [28.3,82,491.5,19.33,77],
    [28.9,81,385.8,18.43,72], [28.7,81,453.2,17.50,70],
    [27.9,78,321.4,14.90,66], [25.7,73,120.3,7.83,58],
    [22.2,72,39.3,5.70,58], [18.2,70,28.8,5.30,57]
  ];
  const months=Object.freeze(normalRows.map((row,i)=>Object.freeze({
    month:i+1,name:monthNames[i],meanTemperature:row[0],meanHumidity:row[1],
    monthlyRainfall:row[2],rainDays:row[3],cloud:row[4],period:'1991–2020',
    station:'香港天文台',sourceId:'hko-normals',
    label:'1991–2020 氣候正常值（非即時天氣）'
  })));
  // These minute values are transcribed from the official 2026 almanac.
  // Do not replace them with the approximate calculation below.
  const presets=Object.freeze([
    Object.freeze({id:'winter',label:'冬至 · 十二月',date:'2026-12-22',sunrise:6*60+59,sunset:17*60+45,
      sourceId:'hko-almanac-2026',url:'https://www.hko.gov.hk/en/gts/astron2026/files/2026cal12.pdf'}),
    Object.freeze({id:'summer',label:'夏至 · 六月',date:'2026-06-21',sunrise:5*60+40,sunset:19*60+10,
      sourceId:'hko-almanac-2026',url:'https://www.hko.gov.hk/en/gts/astron2026/files/2026cal06.pdf'}),
    Object.freeze({id:'autumn',label:'秋日 · 十一月',date:'2026-11-26',sunrise:6*60+43,sunset:17*60+38,
      sourceId:'hko-almanac-2026',url:'https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf'})
  ]);
  const timeZone=Object.freeze({name:'香港時間',abbreviation:'HKT',utcOffsetHours:8,sourceId:'hko-time'});
  const referencePoint=Object.freeze({latitude:22.3020,longitude:114.1743,
    name:'香港天文台參考點（海平面）',sourceId:'hko-sun-reference'});
  const defaultPreset='autumn', defaultMinutes=15*60+30;
  const radians=degrees=>degrees*Math.PI/180;
  const degrees=angle=>angle*180/Math.PI;
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const findPreset=id=>presets.find(preset=>preset.id===id);
  function boundedMinute(value) {
    return typeof value==='number' && Number.isFinite(value) ? clamp(Math.round(value),0,1439) : null;
  }
  function create(presetId=defaultPreset,minutes=defaultMinutes) {
    const preset=findPreset(presetId) || findPreset(defaultPreset);
    return {preset:preset.id,date:preset.date,minutes:boundedMinute(minutes) ?? defaultMinutes};
  }
  function setPreset(state,id) {
    const preset=findPreset(id);
    return !preset || state.preset===id ? state : {...state,preset:id,date:preset.date};
  }
  function setMinutes(state,value) {
    const minutes=boundedMinute(value);
    return minutes===null || minutes===state.minutes ? state : {...state,minutes};
  }
  function setTime(state,text) {
    if (typeof text!=='string' || !/^\d{1,2}:\d{2}$/.test(text)) return state;
    const [hour,minute]=text.split(':').map(Number);
    return hour>23 || minute>59 ? state : setMinutes(state,hour*60+minute);
  }
  function displayHHMM(minutes) {
    if (typeof minutes!=='number' || !Number.isFinite(minutes) || minutes<0 || minutes>=1440) return '--:--';
    const total=Math.floor(minutes);
    return String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
  }
  function wallClockAngles(minutes) {
    if (typeof minutes!=='number' || !Number.isFinite(minutes) || minutes<0 || minutes>=1440) return null;
    return {hour:(minutes/2)%360,minute:(minutes%60)*6};
  }
  function calendarDate(text) {
    if (typeof text!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    const [year,month,day]=text.split('-').map(Number);
    if (year<1 || month<1 || month>12 || day<1 || day>31) return null;
    const date=new Date(Date.UTC(year,month-1,day));
    if (year<100) date.setUTCFullYear(year);
    if (date.getUTCFullYear()!==year || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day) return null;
    const start=new Date(date.getTime()); start.setUTCMonth(0,1);
    return {year,month,day,dayOfYear:1+Math.round((date-start)/86400000),
      yearDays:year%4===0 && (year%100!==0 || year%400===0) ? 366 : 365};
  }
  function solarPosition(dateText,minutes) {
    const date=calendarDate(dateText);
    if (!date || typeof minutes!=='number' || !Number.isFinite(minutes) || minutes<0 || minutes>=1440) return null;
    const hour=minutes/60;
    // NOAA's equations use longitude positive EAST and timezone hours EAST of UTC.
    const gamma=2*Math.PI/date.yearDays*(date.dayOfYear-1+(hour-12)/24);
    const equationOfTime=229.18*(.000075+.001868*Math.cos(gamma)-.032077*Math.sin(gamma)
      -.014615*Math.cos(2*gamma)-.040849*Math.sin(2*gamma));
    const declination=.006918-.399912*Math.cos(gamma)+.070257*Math.sin(gamma)
      -.006758*Math.cos(2*gamma)+.000907*Math.sin(2*gamma)
      -.002697*Math.cos(3*gamma)+.00148*Math.sin(3*gamma);
    const trueSolarMinutes=minutes+equationOfTime+4*referencePoint.longitude-60*timeZone.utcOffsetHours;
    const hourAngle=radians(trueSolarMinutes/4-180), latitude=radians(referencePoint.latitude);
    // Horizontal east/north/up components avoid the acos azimuth ambiguity.
    const east=-Math.cos(declination)*Math.sin(hourAngle);
    const north=Math.cos(latitude)*Math.sin(declination)-Math.sin(latitude)*Math.cos(declination)*Math.cos(hourAngle);
    const up=Math.sin(latitude)*Math.sin(declination)+Math.cos(latitude)*Math.cos(declination)*Math.cos(hourAngle);
    const altitude=degrees(Math.asin(clamp(up,-1,1)));
    const azimuth=(degrees(Math.atan2(east,north))+360)%360;
    const twilight=clamp(-altitude/6,0,1), night=twilight*twilight*(3-2*twilight);
    return {altitude,azimuth,directionENU:[east,north,up],night,daylight:1-night,
      approximate:true,sourceId:'noaa-solar'};
  }
  function summary(state) {
    const preset=findPreset(state.preset) || findPreset(defaultPreset);
    const date=calendarDate(preset.date);
    return {preset,date:preset.date,time:displayHHMM(state.minutes),
      climate:months[date.month-1],solar:solarPosition(preset.date,state.minutes),
      clock:wallClockAngles(state.minutes),sunriseText:displayHHMM(preset.sunrise),
      sunsetText:displayHHMM(preset.sunset),dayLengthMinutes:preset.sunset-preset.sunrise,
      timeLabel:'遊戲時間 · HKT UTC+8',solarLabel:'NOAA 近似太陽位置',
      almanacLabel:'香港天文台年曆 2026 · 海平面參考'};
  }
  const api={sources,months,presets,timeZone,referencePoint,defaultPreset,defaultMinutes,
    create,setPreset,setMinutes,setTime,displayHHMM,wallClockAngles,solarPosition,summary};
  if (typeof module==='object' && module.exports) module.exports=api;
  else PocketPlaces.hkClimate=api;
})();
