/* Offline Hong Kong climate context and approximate solar geometry.
 * Classic script + CommonJS; no downloads, clock polling or third-party code.
 */
(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else (root.Atlas=root.Atlas || {}).hkEnvironment=api;
})(globalThis,function () {
  'use strict';
  const DEG=Math.PI/180, TAU=Math.PI*2;
  const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
  const wrap=(value,period)=>(value%period+period)%period;
  const pad=value=>String(value).padStart(2,'0');
  const freezeRows=rows=>Object.freeze(rows.map(row=>Object.freeze(row)));
  const RETRIEVED='2026-11-26';
  const SOURCES=freezeRows([
    {id:'climate',title:'香港天文台：1991–2020 每月氣象平均值',
      url:'https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm',retrieved:RETRIEVED,
      use:'Tables 2, 4, 5 and 6: rainfall, rain days, temperature, relative humidity and cloud amount.'},
    {id:'location',title:'香港天文台：氣象站資料',
      url:'https://www.weather.gov.hk/en/cis/stn.htm',retrieved:RETRIEVED,
      use:'Star Ferry (Kowloon) wind station: 22°17′35″N, 114°10′07″E; coordinate reference for the waterfront.'},
    {id:'time',title:'香港天文台：本地時間',
      url:'https://www.hko.gov.hk/en/gts/time/basicterms-localtime.htm',retrieved:RETRIEVED,
      use:'Hong Kong Standard Time is UTC + 8 hours.'},
    {id:'solar',title:'NOAA：General Solar Position Calculations',
      url:'https://gml.noaa.gov/grad/solcalc/solareqns.PDF',retrieved:RETRIEVED,
      use:'Fractional-year approximation for equation of time, declination and solar position; 90.833° sunrise/sunset zenith.'},
    {id:'almanac',title:'香港天文台：2026 年曆',
      url:'https://www.hko.gov.hk/en/gts/astron2026/almanac2026_index.htm',retrieved:RETRIEVED,
      use:'Independent published sunrise, transit and sunset samples used to verify the approximation.'}
  ]);
  const DEFINITIONS=Object.freeze({
    period:'1991–2020',climateStation:'Hong Kong Observatory headquarters',
    rainDayThresholdMm:.1,
    temperature:'Monthly mean temperature and monthly means of daily minimum/maximum temperature, in °C.',
    rainfall:'Mean monthly rainfall total, in mm; not rainfall for the selected date.',
    rainDays:'Mean number of days per month with at least 0.1 mm of rain; not a forecast probability.',
    relativeHumidity:'Monthly mean relative humidity, in percent.',
    cloud:'Monthly mean cloud amount, in percent; the selected clear/shower scene is a separate artistic preset.',
    solar:'Approximate geometric Sun centre; east/up/south unit vector. Buildings, terrain and variable atmospheric refraction are not modelled.',
    sunrise:'Calculated for a flat horizon using a 90.833° zenith, including the standard approximate refraction/solar-disc allowance.',
    nightMix:'Rendering blend only: smooth from daylight at +6° elevation to night at −6°. It is not a measured brightness.',
    offline:'離線情境；氣候平均值唔係即時天氣，太陽位置係按所選日期時間計算嘅近似值。'
  });
  const LOCATION=Object.freeze({
    name:'尖沙咀天星碼頭海旁',reference:'HKO Star Ferry (Kowloon) wind station',
    latitude:22+17/60+35/3600,longitude:114+10/60+7/3600,
    utcOffsetMinutes:480,timeZone:'Asia/Hong_Kong',timeZoneLabel:'HKT · UTC+8'
  });
  // Rows are Jan–Dec. The annual values are the published annual normals;
  // rounded monthly totals need not add to exactly the same last decimal.
  // month, mean °C, mean daily max °C, mean daily min °C, rain mm,
  // rain days >=0.1 mm, mean relative humidity %, mean cloud amount %.
  const NORMALS=freezeRows([
    [1,16.5,18.7,14.6,33.2,5.70,74,62],
    [2,17.1,19.4,15.3,38.9,7.97,79,72],
    [3,19.5,21.9,17.6,75.3,10.50,82,77],
    [4,23.0,25.6,21.1,153.0,11.37,83,77],
    [5,26.3,28.8,24.5,290.6,15.37,83,76],
    [6,28.3,30.7,26.5,491.5,19.33,82,77],
    [7,28.9,31.6,26.9,385.8,18.43,81,72],
    [8,28.7,31.3,26.7,453.2,17.50,81,70],
    [9,27.9,30.5,26.1,321.4,14.90,78,66],
    [10,25.7,28.1,23.9,120.3,7.83,73,58],
    [11,22.2,24.5,20.3,39.3,5.70,72,58],
    [12,18.2,20.4,16.2,28.8,5.30,70,57]
  ].map(([month,meanTempC,meanMaxTempC,meanMinTempC,rainfallMm,rainDays,relativeHumidityPct,cloudPct])=>({
    month,meanTempC,meanMaxTempC,meanMinTempC,rainfallMm,rainDays,relativeHumidityPct,cloudPct
  })));
  const ANNUAL=Object.freeze({meanTempC:23.5,meanMaxTempC:26.0,meanMinTempC:21.6,
    rainfallMm:2431.2,rainDays:139.90,relativeHumidityPct:78,cloudPct:68});
  const DEFAULT=Object.freeze({date:'2026-11-26',minutes:16*60+30,condition:'clear'});
  const PRESETS=freezeRows([
    {id:'summer-shower',label:'夏日驟雨',date:'2026-06-21',minutes:15*60,condition:'shower',
      note:'六月氣候基準配陣雨場景；唔代表當日實際落雨。'},
    {id:'winter-clear',label:'冬日晴空',date:'2026-12-21',minutes:15*60,condition:'clear',
      note:'十二月氣候基準配晴天場景；唔代表當日實際天氣。'},
    {id:'harbour-sunset',label:'維港暮色',date:'2026-11-26',minutes:17*60+15,condition:'clear',
      note:'以所選日期嘅太陽方向，睇維港入夜前嘅光線。'}
  ]);

  function isLeapYear(year) {return year%4===0 && (year%100!==0 || year%400===0);}
  function monthDays(year,month) {
    return [31,isLeapYear(year)?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
  }
  function civil(input) {
    let year,month,day;
    if (typeof input==='string' || typeof input?.date==='string') {
      const text=typeof input==='string' ? input : input.date;
      const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
      if (!match) throw new RangeError('Use a YYYY-MM-DD date');
      [year,month,day]=match.slice(1).map(Number);
    } else ({year,month,day}=input || {});
    if (!Number.isInteger(year) || year<1900 || year>2100 || !Number.isInteger(month) || month<1 || month>12 ||
        !Number.isInteger(day) || day<1 || day>monthDays(year,month)) throw new RangeError('Invalid date (supported years: 1900–2100)');
    let dayOfYear=day;
    for(let m=1;m<month;m++) dayOfYear+=monthDays(year,m);
    return {year,month,day,dayOfYear,date:year+'-'+pad(month)+'-'+pad(day)};
  }
  function validMinutes(minutes) {
    if (!Number.isFinite(minutes) || minutes<0 || minutes>=1440) throw new RangeError('Time must be minutes within one Hong Kong day');
    return minutes;
  }
  function formatTime(minutes) {
    validMinutes(minutes);
    const rounded=Math.round(minutes)%1440;
    return pad(Math.floor(rounded/60))+':'+pad(rounded%60);
  }
  function climate(month) {
    if (!Number.isInteger(month) || month<1 || month>12) throw new RangeError('Month must be 1–12');
    return NORMALS[month-1];
  }
  function location(value) {
    const {latitude,longitude,utcOffsetMinutes}=value;
    if (![latitude,longitude,utcOffsetMinutes].every(Number.isFinite) || Math.abs(latitude)>90 ||
        Math.abs(longitude)>180 || Math.abs(utcOffsetMinutes)>840) throw new RangeError('Invalid location or UTC offset');
    return value;
  }
  function terms(date,minutes) {
    // NOAA's compact approximation, with the stated leap-year denominator.
    const g=TAU/(isLeapYear(date.year)?366:365)*(date.dayOfYear-1+(minutes/60-12)/24);
    const equationOfTimeMinutes=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)
      -.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
    const declination=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)
      +.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
    return {equationOfTimeMinutes,declination};
  }
  function solar(input,at=LOCATION) {
    const date=civil(input), minutes=validMinutes(input.minutes);
    const {latitude,longitude,utcOffsetMinutes}=location(at);
    const {equationOfTimeMinutes,declination}=terms(date,minutes);
    const trueSolarMinutes=wrap(minutes+equationOfTimeMinutes+4*longitude-utcOffsetMinutes,1440);
    const hourAngle=(trueSolarMinutes/4-180)*DEG, lat=latitude*DEG;
    // Direct horizontal components preserve the azimuth quadrant, including the
    // Sun passing slightly north of the zenith in Hong Kong around midsummer.
    const east=-Math.cos(declination)*Math.sin(hourAngle);
    const up=Math.sin(lat)*Math.sin(declination)+Math.cos(lat)*Math.cos(declination)*Math.cos(hourAngle);
    const north=Math.cos(lat)*Math.sin(declination)-Math.sin(lat)*Math.cos(declination)*Math.cos(hourAngle);
    const length=Math.hypot(east,up,north),direction=[east/length,up/length,-north/length];
    const elevationDeg=Math.asin(clamp(direction[1],-1,1))/DEG;
    const azimuthDeg=wrap(Math.atan2(east,north)/DEG,360);
    const blend=clamp((elevationDeg+6)/12,0,1),daylightFactor=blend*blend*(3-2*blend);
    const phase=elevationDeg>=0?'day':elevationDeg>=-6?'twilight':'night';
    return {azimuthDeg,elevationDeg,zenithDeg:90-elevationDeg,direction,
      equationOfTimeMinutes,declinationDeg:declination/DEG,hourAngleDeg:hourAngle/DEG,
      phase,phaseLabel:phase==='day'?'日間':phase==='night'?'夜色':hourAngle<0?'晨光':'暮色',
      daylightFactor,nightMix:1-daylightFactor};
  }
  function daylight(input,at=LOCATION) {
    const date=civil(input),{latitude,longitude,utcOffsetMinutes}=location(at),lat=latitude*DEG;
    let noonMinutes=720;
    for(let i=0;i<3;i++) noonMinutes=720-4*longitude-terms(date,noonMinutes).equationOfTimeMinutes+utcOffsetMinutes;
    const event=sign=>{
      let minutes=noonMinutes;
      for(let i=0;i<3;i++) {
        const {equationOfTimeMinutes,declination}=terms(date,minutes);
        const cosine=(Math.cos(90.833*DEG)-Math.sin(lat)*Math.sin(declination))/(Math.cos(lat)*Math.cos(declination));
        if(cosine>1) return {minutes:null,polarDay:false};
        if(cosine< -1) return {minutes:null,polarDay:true};
        const hourAngle=Math.acos(clamp(cosine,-1,1))/DEG;
        minutes=720-4*(longitude+sign*hourAngle)-equationOfTimeMinutes+utcOffsetMinutes;
      }
      return {minutes,polarDay:false};
    };
    const rise=event(1),set=event(-1),sunriseMinutes=rise.minutes,sunsetMinutes=set.minutes;
    const daylightMinutes=sunriseMinutes===null || sunsetMinutes===null ? (rise.polarDay?1440:0) : sunsetMinutes-sunriseMinutes;
    return {sunriseMinutes,noonMinutes,sunsetMinutes,daylightMinutes,
      sunriseLabel:sunriseMinutes===null?'—':formatTime(wrap(sunriseMinutes,1440)),
      noonLabel:formatTime(wrap(noonMinutes,1440)),sunsetLabel:sunsetMinutes===null?'—':formatTime(wrap(sunsetMinutes,1440))};
  }
  function fromTimestamp(milliseconds) {
    if (!Number.isFinite(milliseconds)) throw new RangeError('Invalid UTC timestamp');
    const clock=new Date(milliseconds+LOCATION.utcOffsetMinutes*60000);
    const date=civil({year:clock.getUTCFullYear(),month:clock.getUTCMonth()+1,day:clock.getUTCDate()});
    // Use UTC accessors after a fixed +8-hour shift: the computer's own time
    // zone and DST never alter the selected Hong Kong calendar date or hour.
    return {date:date.date,year:date.year,month:date.month,day:date.day,
      minutes:clock.getUTCHours()*60+clock.getUTCMinutes(),utcOffsetMinutes:480};
  }
  function sample({date=DEFAULT.date,minutes=DEFAULT.minutes,condition=DEFAULT.condition}={}) {
    const day=civil(date);validMinutes(minutes);
    if (!['clear','shower'].includes(condition)) throw new RangeError('Choose clear or shower');
    return {date:day.date,year:day.year,month:day.month,day:day.day,minutes,
      timeLabel:formatTime(minutes),timeZoneLabel:LOCATION.timeZoneLabel,utcOffsetMinutes:480,
      condition,conditionLabel:condition==='shower'?'陣雨情境':'晴天情境',isLive:false,
      location:LOCATION,climate:climate(day.month),climatePeriod:DEFINITIONS.period,
      solar:solar({...day,minutes}),daylight:daylight(day),notice:DEFINITIONS.offline};
  }
  return {SOURCES,DEFINITIONS,LOCATION,NORMALS,ANNUAL,DEFAULT,PRESETS,
    isLeapYear,climate,solar,daylight,fromTimestamp,sample,formatTime};
});
