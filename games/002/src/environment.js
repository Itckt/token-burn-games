(() => {
  "use strict";

  // Fixed, offline scene references. Climate normals are not observations or a
  // forecast for the selected date; light colours are art direction, not a
  // measurement of irradiance. Only solar direction is astronomically derived.
  function freeze(value) {
    if (value && typeof value === "object") {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }
  const SOURCES = freeze([
    {id:"hko-normals", title:"HKO monthly meteorological normals, 1991–2020",
      url:"https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm"},
    {id:"hko-sun-reference", title:"HKO interactive sun path: reference location",
      url:"https://www.hko.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm"},
    {id:"hko-time", title:"HKO sun transit: Hong Kong Time is UTC+8",
      url:"https://www.hko.gov.hk/en/gts/astronomy/Sun_Transit.htm"},
    {id:"hko-almanac", title:"HKO November 2026 almanac",
      url:"https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf"},
    {id:"usno-solar", title:"USNO: Computing Approximate Solar Coordinates",
      url:"https://aa.usno.navy.mil/faq/sun_approx"},
    {id:"noaa-solar", title:"NOAA: General Solar Position Calculations",
      url:"https://gml.noaa.gov/grad/solcalc/solareqns.PDF"}
  ]);
  const HKO_REFERENCE = freeze({latitude:22.3020,longitude:114.1743});
  // The caller can supply the source-derived scene anchor and quay bearing from
  // site-data.js. This fallback is a fixed reference near the Western PCWA.
  const DEFAULT_LOCATION = freeze({latitude:22.287231368700,longitude:114.131433819869,axisBearing:226.094981845});
  const DEFAULT_ID = "nov-noon";
  const NOVEMBER_NORMALS = freeze({
    kind:"climatological-normal", period:"1991–2020", month:11,
    station:"Hong Kong Observatory", stationZh:"香港天文台",
    temperatureC:22.2, relativeHumidityPct:72, monthlyRainfallMm:39.3,
    cloudCoverPct:58, windFromDegrees:90, windSpeedKmh:9.9,
    note:"十一月氣候平均，並非所選日期的實測天氣或預報。",
    source:SOURCES[0].url
  });
  const PRESETS = freeze({
    "nov-noon":{
      id:"nov-noon",label:"午飯鐘 · 12:00",date:"2026-11-26",localTime:"12:00",
      dateUTC:"2026-11-26T04:00:00.000Z",utcOffsetHours:8,
      style:{
        sunColor:[0.57,0.50,0.38],ambientGround:[0.38,0.45,0.48],ambientSky:[0.66,0.73,0.77],
        skyColor:[0.31,0.48,0.54],hazeColor:[0.37,0.53,0.55],hazeStrength:0.22,
        waterDeep:[0.105,0.229,0.262],waterShallow:[0.205,0.370,0.392],waterFoam:[0.17,0.23,0.21]
      }
    },
    "nov-golden":{
      id:"nov-golden",label:"收工前 · 16:30",date:"2026-11-26",localTime:"16:30",
      dateUTC:"2026-11-26T08:30:00.000Z",utcOffsetHours:8,
      style:{
        sunColor:[0.83,0.49,0.25],ambientGround:[0.33,0.35,0.42],ambientSky:[0.57,0.55,0.60],
        skyColor:[0.55,0.43,0.37],hazeColor:[0.65,0.46,0.36],hazeStrength:0.27,
        waterDeep:[0.085,0.175,0.224],waterShallow:[0.29,0.34,0.37],waterFoam:[0.24,0.22,0.18]
      }
    }
  });
  const RAD = Math.PI/180, DAY_MS = 86400000;
  const wrap = (value,period) => ((value%period)+period)%period;
  const validLatitude = value => Number.isFinite(value) && Math.abs(value)<=90;
  const validLongitude = value => Number.isFinite(value) && Math.abs(value)<=180;

  function utcMilliseconds(value) {
    let ms;
    if (value instanceof Date) ms=value.getTime();
    else if (typeof value === "number") ms=value;
    else if (typeof value === "string") {
      // Never allow the host's local timezone to interpret an unzoned string.
      const parts=value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/i);
      if (parts) {
        const [,year,month,day,hour,minute,second="0"] = parts;
        const calendar=new Date(Date.UTC(+year,+month-1,+day));
        if (calendar.getUTCFullYear()===+year && calendar.getUTCMonth()===+month-1 && calendar.getUTCDate()===+day &&
            +hour<24 && +minute<60 && +second<60) ms=Date.parse(value);
      }
    }
    const year=new Date(ms).getUTCFullYear();
    if (!Number.isFinite(ms) || year<1800 || year>2200) {
      throw new RangeError("Solar time needs an explicit UTC/offset instant in 1800–2200.");
    }
    return ms;
  }

  // USNO apparent solar coordinates, then NOAA's local hour-angle conversion.
  // The result is the geometric centre of the Sun: no atmospheric refraction,
  // terrain horizon or building occlusion is included. Azimuth is clockwise
  // from true north; direction is geographic [East, Up, South].
  function solarPosition(dateUTC,latitude=DEFAULT_LOCATION.latitude,longitude=DEFAULT_LOCATION.longitude) {
    if (!validLatitude(latitude) || !validLongitude(longitude)) throw new RangeError("Invalid solar latitude or longitude.");
    const ms=utcMilliseconds(dateUTC), date=new Date(ms);
    const D=ms/DAY_MS+2440587.5-2451545.0;
    const g=wrap(357.529+0.98560028*D,360)*RAD;
    const q=wrap(280.459+0.98564736*D,360);
    const L=(q+1.915*Math.sin(g)+0.020*Math.sin(2*g))*RAD;
    const obliquity=(23.439-0.00000036*D)*RAD;
    const rightAscension=wrap(Math.atan2(Math.cos(obliquity)*Math.sin(L),Math.cos(L))/RAD,360);
    const declination=Math.asin(Math.sin(obliquity)*Math.sin(L));
    const equationOfTimeMinutes=(wrap(q-rightAscension+180,360)-180)*4;
    const utcMinutes=date.getUTCHours()*60+date.getUTCMinutes()+date.getUTCSeconds()/60+date.getUTCMilliseconds()/60000;
    const solarTimeMinutes=wrap(utcMinutes+equationOfTimeMinutes+4*longitude,1440);
    const hourAngle=(solarTimeMinutes/4-180)*RAD, lat=latitude*RAD;
    const sineElevation=Math.sin(lat)*Math.sin(declination)+Math.cos(lat)*Math.cos(declination)*Math.cos(hourAngle);
    const elevation=Math.asin(Math.max(-1,Math.min(1,sineElevation)));
    const azimuth=wrap(Math.atan2(Math.sin(hourAngle),Math.cos(hourAngle)*Math.sin(lat)-Math.tan(declination)*Math.cos(lat))/RAD+180,360);
    return freeze({
      instantUTC:date.toISOString(),latitude,longitude,
      elevation:elevation/RAD,azimuth,declination:declination/RAD,rightAscension,
      equationOfTimeMinutes,solarTimeMinutes,hourAngle:hourAngle/RAD,
      direction:[Math.cos(elevation)*Math.sin(azimuth*RAD),Math.sin(elevation),-Math.cos(elevation)*Math.cos(azimuth*RAD)],
      refractionApplied:false
    });
  }

  // axisBearing is the clockwise true bearing of arena +X. At 90 degrees,
  // +X is East and +Z is South; at 225 degrees +X is SW and +Z is NW.
  function toArena(direction,axisBearing=90) {
    if (!Array.isArray(direction) || direction.length!==3 || !direction.every(Number.isFinite) || !Number.isFinite(axisBearing)) {
      throw new RangeError("An arena direction needs three finite coordinates and a finite bearing.");
    }
    const angle=wrap(axisBearing,360)*RAD, [east,up,south]=direction;
    return freeze([east*Math.sin(angle)-south*Math.cos(angle),up,east*Math.cos(angle)+south*Math.sin(angle)]);
  }
  function windVector(fromDegrees) {
    if (!Number.isFinite(fromDegrees)) throw new RangeError("Wind direction must be finite.");
    const angle=wrap(fromDegrees,360)*RAD;
    // Meteorological direction describes where wind comes FROM, not its flow.
    return freeze([-Math.sin(angle),0,Math.cos(angle)]);
  }
  function getPreset(id=DEFAULT_ID,options={}) {
    const base=typeof id === "string" && Object.hasOwn(PRESETS,id) ? PRESETS[id] : PRESETS[DEFAULT_ID];
    if (!options || typeof options !== "object") options={};
    const location={
      latitude:validLatitude(options.latitude) ? options.latitude : DEFAULT_LOCATION.latitude,
      longitude:validLongitude(options.longitude) ? options.longitude : DEFAULT_LOCATION.longitude,
      axisBearing:Number.isFinite(options.axisBearing) ? wrap(options.axisBearing,360) : DEFAULT_LOCATION.axisBearing
    };
    const solar=solarPosition(base.dateUTC,location.latitude,location.longitude);
    return freeze({
      id:base.id,label:base.label,date:base.date,localTime:base.localTime,dateUTC:base.dateUTC,
      timeZone:"Asia/Hong_Kong",utcOffsetHours:base.utcOffsetHours,
      location,climate:NOVEMBER_NORMALS,solar,
      render:{...base.style,
        sunDirection:toArena(solar.direction,location.axisBearing),
        windDirection:toArena(windVector(NOVEMBER_NORMALS.windFromDegrees),location.axisBearing),
        windSpeedMps:NOVEMBER_NORMALS.windSpeedKmh/3.6,
        // A normalized animation rate, not a physical prediction of sea waves.
        waveSpeed:NOVEMBER_NORMALS.windSpeedKmh/9.9
      }
    });
  }
  function describe(presetOrId=DEFAULT_ID,options) {
    const preset=presetOrId && typeof presetOrId === "object"
      ? getPreset(presetOrId.id,presetOrId.location) : getPreset(presetOrId,options);
    const c=preset.climate;
    return preset.date+" "+preset.localTime+" HKT（UTC+8） · 太陽高度約 "+preset.solar.elevation.toFixed(1)+
      "°，方位 "+preset.solar.azimuth.toFixed(1)+"°。十一月氣候平均："+c.temperatureC+"°C、濕度 "+
      c.relativeHumidityPct+"%、月雨量 "+c.monthlyRainfallMm+" mm、東風 "+c.windSpeedKmh+
      " km/h。氣候資料為香港天文台 "+c.period+" 平均，並非即時天氣；光色及海浪屬美術演繹。";
  }
  const api={SOURCES,HKO_REFERENCE,DEFAULT_LOCATION,DEFAULT_ID,NOVEMBER_NORMALS,PRESETS,
    solarPosition,toArena,windVector,getPreset,describe};
  if (typeof module === "object" && module.exports) module.exports=api;
  else (globalThis.Slipwake ||= {}).environment=api;
})();
