(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hk-environment.js'),require('./harbour-data.js'),require('./harbour-places.js'));
  else root.Atlas.Reality = factory(root.Atlas.hkEnvironment,root.Atlas.harbourData,root.Atlas.harbourPlaces);
})(globalThis, function (environment, data, places) {
  'use strict';
  return class Reality {
    constructor(doc,world,state,actions) {
      this.doc=doc;this.world=world;this.state=state;this.actions=actions;
      this.el=id=>doc.getElementById(id);
      this.enabled=world.id==='harbour';
      this.el('reality-bar').hidden=!this.enabled;
      this.el('reality-open').hidden=!this.enabled;
      this.el('source-credit').hidden=!this.enabled;
      this.el('scene-harbour').setAttribute('aria-pressed',String(this.enabled));
      this.el('scene-campus').setAttribute('aria-pressed',String(!this.enabled));
      for (const [id,scene] of [['scene-harbour','harbour'],['welcome-harbour','harbour'],['scene-campus','campus']]) {
        this.el(id).addEventListener('click',()=>{
          actions.stop();
          doc.defaultView.location.href='index.html?scene='+scene;
        });
      }
      this.el('reality-open').addEventListener('click',()=>actions.open(this.el('reality-dialog')));
      this.el('source-credit').addEventListener('click',()=>actions.open(this.el('reality-dialog')));
      if(!this.enabled) return;
      doc.body.classList.add('harbour-scene');
      doc.title='尖沙咀實景 · 九龍慢遊';
      this.el('header-place-name').textContent='尖沙咀 · Tsim Sha Tsui';
      this.el('map-label').textContent='尖沙咀海濱';
      this.el('campus').setAttribute('aria-label','尖沙咀海濱三維步行場景；WASD 行路，箭嘴或滑鼠轉頭。');
      this.el('welcome-kicker').textContent='TSIM SHA TSUI · 實景散步';
      this.el('welcome-eyebrow').textContent='沿住海旁，行到日落。';
      this.el('welcome-title').textContent='七個地標，一段維港日常。';
      this.el('welcome-description').textContent='由天星碼頭出發，行過紅磚鐘樓、文化中心同白色太空館，再到星光大道望對岸。真實地點，用你自己嘅步速認識。';
      this.el('welcome-harbour').hidden=true;
      this.el('welcome-stamp-label').textContent='海濱印記';
      this.el('activity-kicker').textContent='尖沙咀海濱 / HARBOUR WALK';
      this.el('activity-intro').textContent='沿住按官方場地圖重建嘅海濱做原創小任務。交收點同印章台係遊戲設置，唔係真實店舖。';
      for (const mode of ['delivery','trail']) {
        const task=world.challengeConfig.catalogue.find(c=>c.id===mode);
        this.el(mode+'-title').textContent=task.title;
        this.el(mode+'-description').textContent=task.description+(mode==='delivery'?' 目標六分鐘；慢行留住奶茶，快步爭取時間。':'');
      }
      this.date='2026-11-26';this.minutes=990;
      this.el('hk-date').value=this.date;this.el('hk-time').value=String(this.minutes);
      this.el('hk-date').addEventListener('change',()=>this.apply(this.el('hk-date').value,this.minutes));
      this.el('hk-time').addEventListener('input',()=>this.apply(this.date,Number(this.el('hk-time').value)));
      this.el('hk-now').addEventListener('click',()=>{
        const now=environment.fromTimestamp(Date.now());
        this.apply(now.date,now.minutes);
      });
      for (const preset of environment.PRESETS) {
        const button=doc.createElement('button');button.type='button';button.className='secondary';
        button.textContent=preset.label || preset.name || preset.id;
        button.addEventListener('click',()=>this.apply(preset.date,preset.minutes,preset.condition));
        this.el('hk-presets').append(button);
      }
      this.sources();this.apply(this.date,this.minutes);
    }
    apply(date,minutes,condition=this.state.weather.shower?'shower':'clear') {
      let sample;
      try { sample=environment.sample({date,minutes,condition}); }
      catch {
        this.el('hk-date').value=this.date;this.el('hk-time').value=String(this.minutes);
        this.actions.notify('請揀 1900 至 2100 年之間嘅有效日期。');return false;
      }
      this.date=sample.date;this.minutes=sample.minutes;this.sample=sample;
      this.state.hkTime=sample;this.state.solar=sample.solar;
      this.state.night=sample.solar.nightMix>=.5;
      this.state.weather.shower=condition==='shower';
      this.el('hk-date').value=this.date;this.el('hk-time').value=String(this.minutes);
      this.el('hk-time-value').textContent=sample.timeLabel+' HKT';
      this.el('hk-daylight').textContent='日出 '+sample.daylight.sunriseLabel+' · 日中 '+sample.daylight.noonLabel+' · 日落 '+sample.daylight.sunsetLabel+'（估算）';
      this.el('hk-solar').textContent='太陽方位 '+Math.round(sample.solar.azimuthDeg)+'° · 高度 '+sample.solar.elevationDeg.toFixed(1)+'°';
      const c=sample.climate;
      this.el('climate-month').textContent=sample.month+' 月 · 1991–2020 氣候平均';
      this.el('climate-temp').textContent=c.meanTempC.toFixed(1)+' °C';
      this.el('climate-rain').textContent=c.rainfallMm.toFixed(1)+' mm';
      this.el('climate-humidity').textContent=c.relativeHumidityPct+'%';
      this.el('climate-days').textContent=c.rainDays.toFixed(2)+' 日';
      this.el('climate-range').textContent='日最高平均 '+c.meanMaxTempC.toFixed(1)+' °C · 日最低平均 '+c.meanMinTempC.toFixed(1)+' °C · 平均雲量 '+c.cloudPct+'%';
      this.el('reality-time').textContent=sample.timeLabel+' HKT';
      this.el('reality-season').textContent=sample.month+'月均溫 '+c.meanTempC.toFixed(1)+'°C · '+sample.conditionLabel;
      this.doc.body.classList.toggle('night',this.state.night);
      this.el('day').setAttribute('aria-pressed',String(!this.state.night));
      this.el('night').setAttribute('aria-pressed',String(this.state.night));
      this.el('weather').setAttribute('aria-pressed',String(this.state.weather.shower));
      this.actions.invalidate();return true;
    }
    setNight(value) {return this.apply(this.date,value?1200:900);}
    weatherChanged() {if(this.enabled) this.apply(this.date,this.minutes);}
    update() {
      if(!this.enabled) return;
      const geo=data.unproject(this.state.x,this.state.z);
      this.el('reality-position').textContent='約 '+geo.latitude.toFixed(5)+'°N '+geo.longitude.toFixed(5)+'°E';
    }
    sources() {
      const citations=[
        {title:'© OpenStreetMap contributors · ODbL',url:'https://www.openstreetmap.org/copyright'},
        {title:'GeoNames · 星光大道西段參考點 · CC BY 4.0',url:'https://www.geonames.org/about.html'},
        {title:'康文署 · 文化中心場地圖（2022-12）',url:data.sitePlan},
        ...Object.values(places.sources).filter(s=>s!==places.sources.site && s!==places.sources.promenade),
        {title:'路政署 · H2206D 街名牌規格',url:'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2206d.pdf'},
        ...environment.SOURCES.map(s=>({title:s.title || s.name,url:s.url}))
      ];
      for (const source of citations) {
        const a=this.doc.createElement('a');a.textContent=source.title;
        a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';
        this.el('reality-sources').append(a);
      }
    }
  };
});
