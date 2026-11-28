/* A local, north-up neighbourhood map and a deliberately chosen HKT clock.
   All geometry/data are bundled; source links open only when the guest asks. */
(function () {
  'use strict';
  const local=typeof module==='object' && module.exports;
  const map=local ? require('./neighbourhood.js') : PocketPlaces.neighbourhood;
  const climate=local ? require('./hk-climate.js') : PocketPlaces.hkClimate;
  const SIZE=640, PAD=40, SPAN=SIZE-2*PAD;
  function mapPoint(coordinate) {
    const [x,y]=map.project(coordinate), b=map.bounds;
    return [PAD+(x-b.minX)/b.width*SPAN,PAD+(y-b.minY)/b.height*SPAN];
  }
  function hitTest(x,y) {
    if (![x,y].every(Number.isFinite)) return null;
    let closest=null, distance=20;
    for (const place of map.places) {
      const [px,py]=mapPoint(place.coordinate), gap=Math.hypot(px-x,py-y);
      if (gap<distance) { closest=place.id; distance=gap; }
    }
    return closest;
  }
  function paintMap(canvas,selected='temple') {
    canvas.width=canvas.height=SIZE;
    const c=canvas.getContext('2d');
    if (!c) return;
    const ink='#285847', paper='#faf3df';
    c.fillStyle=paper; c.fillRect(0,0,SIZE,SIZE);
    c.save(); c.beginPath(); c.rect(PAD,PAD,SPAN,SPAN); c.clip();
    c.fillStyle='#eae5cf'; c.fillRect(PAD,PAD,SPAN,SPAN);
    c.strokeStyle='#d8d7bc'; c.lineWidth=1;
    for (let i=0;i<=6;i++) {
      const pos=PAD+i*SPAN/6;
      c.beginPath(); c.moveTo(PAD,pos); c.lineTo(SIZE-PAD,pos); c.stroke();
      c.beginPath(); c.moveTo(pos,PAD); c.lineTo(pos,SIZE-PAD); c.stroke();
    }
    function line(coordinates,closed=false) {
      c.beginPath();
      coordinates.forEach((coordinate,i)=>{ const [x,y]=mapPoint(coordinate); if (i) c.lineTo(x,y); else c.moveTo(x,y); });
      if (closed) c.closePath();
    }
    for (const feature of map.features) {
      line(feature.coordinates,true);
      c.fillStyle=feature.id==='garden-area' ? '#afc79f' : '#bd8064';
      c.strokeStyle=feature.id==='garden-area' ? '#6e9165' : '#915840';
      c.lineWidth=2; c.fill(); c.stroke();
    }
    // Widths are readable symbols, never a claim about measured carriageways.
    // Each OSM way stays separate: the two Temple Street ends do not cross the garden.
    c.lineCap='round'; c.lineJoin='round';
    for (const width of [13,9]) {
      c.strokeStyle=width===13 ? '#c1b89c' : '#fffbed'; c.lineWidth=width;
      for (const street of map.streets) for (const path of street.paths) { line(path); c.stroke(); }
    }
    const labels=[
      ['上海街 Shanghai St.',-94,77,1.40],['彌敦道 Nathan Rd.',86,-75,1.46],
      ['廟街 Temple St.',-51,-105,1.40],['廟街 Temple St.',20,103,1.40],
      ['眾坊街 Public Square St.',-97,-41,-.18],['街市街 Market St.',-28,57,-.15]
    ];
    c.fillStyle=ink; c.font='600 16px "Microsoft JhengHei", sans-serif'; c.textAlign='center';
    for (const [name,east,south,angle] of labels) {
      c.save(); c.translate(PAD+(east+150)/300*SPAN,PAD+(south+150)/300*SPAN);
      c.rotate(angle); c.fillText(name,0,0); c.restore();
    }
    const chosen=map.places.find(place=>place.id===selected) || map.places[0];
    if (chosen.id!=='temple') {
      c.strokeStyle='#a94f37'; c.lineWidth=2; c.setLineDash([5,5]);
      line([map.origin,chosen.coordinate]); c.stroke(); c.setLineDash([]);
    }
    for (const [i,place] of map.places.entries()) {
      const [x,y]=mapPoint(place.coordinate), active=place.id===chosen.id;
      c.beginPath(); c.arc(x,y,active ? 14 : 11,0,Math.PI*2);
      c.fillStyle=active ? '#a54731' : ink; c.fill();
      c.strokeStyle=paper; c.lineWidth=2; c.stroke();
      c.fillStyle=paper; c.font='bold 14px sans-serif'; c.textAlign='center'; c.fillText(String(i+1),x,y+5);
    }
    c.restore();
    c.strokeStyle='#9da98c'; c.lineWidth=1; c.strokeRect(PAD,PAD,SPAN,SPAN);
    // The scale bar uses exactly the same metre projection as the geometry.
    const scale=50/map.bounds.width*SPAN;
    c.fillStyle=paper; c.fillRect(55,550,scale+42,40);
    c.strokeStyle=ink; c.lineWidth=3;
    c.beginPath(); c.moveTo(70,559); c.lineTo(70,570); c.lineTo(70+scale,570); c.lineTo(70+scale,559); c.stroke();
    c.fillStyle=ink; c.textAlign='center'; c.font='bold 14px monospace'; c.fillText('50 m',70+scale/2,586);
    c.fillStyle=paper; c.fillRect(549,51,39,68);
    c.fillStyle=ink; c.font='bold 18px monospace'; c.fillText('N',568,72);
    c.beginPath(); c.moveTo(568,80); c.lineTo(560,103); c.lineTo(568,98); c.lineTo(576,103); c.closePath(); c.fill();
    c.textAlign='left'; c.font='600 14px sans-serif'; c.fillText('榕樹頭 · 北向上 · 300 × 300 米',40,25);
    c.font='13px sans-serif'; c.fillText(map.source.attribution,40,624);
    canvas.setAttribute('aria-label','油麻地榕樹頭比例地圖，北向上，闊高各 300 米。'+chosen.chinese+'已選。亦可用下面六個地點按鈕選擇。');
  }
  function mount(onChange) {
    const $=id=>document.getElementById(id), canvas=$('district-map');
    let state=climate.create(), rainy=false, selected='temple';
    const placeButtons=[], date=$('world-date'), slider=$('world-time');
    for (const preset of climate.presets) {
      const option=document.createElement('option'); option.value=preset.id;
      option.textContent=preset.label+' · '+preset.date; date.append(option);
    }
    function selectPlace(id) {
      const place=map.places.find(p=>p.id===id);
      if (!place) return;
      selected=id; paintMap(canvas,id);
      $('place-name').textContent=place.chinese;
      $('place-description').textContent=place.description;
      const distance=Math.round(map.distance(map.origin,place.coordinate));
      $('place-distance').textContent=id==='temple' ? '參考原點 · 天后廟 OSM 地標' : '距天后廟約 '+distance+' 米直線距離 · 非步行路線';
      $('place-coordinate').textContent=place.coordinate[1].toFixed(6)+'° N / '+place.coordinate[0].toFixed(6)+'° E';
      placeButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(map.places[i].id===id)));
    }
    for (const [i,place] of map.places.entries()) {
      const button=document.createElement('button'); button.type='button';
      button.textContent=(i+1)+' '+place.chinese; button.setAttribute('aria-pressed','false');
      button.addEventListener('click',()=>selectPlace(place.id)); placeButtons.push(button); $('district-places').append(button);
    }
    canvas.addEventListener('click',event=>{
      const rect=canvas.getBoundingClientRect();
      if (rect.width<=0 || rect.height<=0) return;
      const id=hitTest((event.clientX-rect.left)/rect.width*SIZE,(event.clientY-rect.top)/rect.height*SIZE);
      if (id) selectPlace(id);
    });
    const toggle=$('district-toggle'), drawer=$('district-drawer');
    toggle.addEventListener('click',()=>{
      drawer.hidden=!drawer.hidden; toggle.setAttribute('aria-expanded',String(!drawer.hidden));
      toggle.textContent=drawer.hidden ? '睇真實街圖 ↗' : '收起街圖 ↑';
    });
    // Explicit source links are user navigation, not runtime data dependencies.
    $('osm-credit').setAttribute('href',map.source.copyrightUrl);
    $('osm-credit').textContent=map.source.attribution;
    function update(notify=true) {
      const info=climate.summary(state), normal=info.climate, solar=info.solar;
      date.value=state.preset; slider.value=String(state.minutes);
      slider.setAttribute('aria-valuetext',info.time+' 香港時間');
      $('world-time-value').textContent=info.time;
      $('shop-time').textContent=info.time+' HKT';
      $('world-daylight').textContent='日出 '+info.sunriseText+' · 日落 '+info.sunsetText+' · 香港天文台 2026';
      $('world-normal').textContent=normal.name+'平均 '+normal.meanTemperature.toFixed(1)+'°C · 濕度 '+normal.meanHumidity+'% · 月總雨量 '+normal.monthlyRainfall.toFixed(1)+' mm';
      $('world-sky').textContent=(solar.altitude>=0 ? '太陽高度約 '+Math.round(solar.altitude)+'°' : solar.night<1 ? '暮光／曙光' : '太陽已在地平線下')+' · '+(rainy ? '陣雨情景' : '晴天情景');
      $('world-rain').setAttribute('aria-pressed',String(rainy));
      $('world-rain').textContent=rainy ? '雨窗：開' : '雨窗：關';
      const modelSun=[-solar.directionENU[0],solar.directionENU[2],solar.directionENU[1]];
      // Scene convention: the café window looks east (-X), north is +Z.
      if (notify) onChange({state:{...state},info,rain:Number(rainy),night:solar.night,sun:modelSun});
    }
    date.addEventListener('change',()=>{ state=climate.setPreset(state,date.value); update(); });
    slider.addEventListener('input',()=>{ state=climate.setMinutes(state,Number(slider.value)); update(); });
    $('world-rain').addEventListener('click',()=>{ rainy=!rainy; update(); });
    for (const [id,minute] of [['world-morning',540],['world-afternoon',930],['world-six',1080]]) {
      $(id).addEventListener('click',()=>{ state=climate.setMinutes(state,minute); update(); });
    }
    $('world-sunset').addEventListener('click',()=>{ state=climate.setMinutes(state,climate.summary(state).preset.sunset); update(); });
    function weather(mode) {
      if (!['afternoon','shower','evening'].includes(mode)) return;
      rainy=mode==='shower';
      state=climate.setMinutes(state,mode==='evening' ? climate.summary(state).preset.sunset+45 : 930);
      update();
    }
    selectPlace(selected); update(false);
    return {weather,refresh:()=>update(),snapshot:()=>({state:{...state},info:climate.summary(state),rain:Number(rainy)})};
  }
  const api={SIZE,PAD,SPAN,mapPoint,hitTest,paintMap,mount};
  if (local) module.exports=api; else PocketPlaces.placeContext=api;
})();
