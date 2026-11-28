(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hk-geography.js'),require('./hk-weather.js'));
  else root.CupWorld = factory(root.CupGeography,root.CupWeather);
})(globalThis,function (G,W) {
  'use strict';
  const width=760,height=320,padding=32;
  const totalM=G.routes.reduce((sum,route)=>sum+route.lengthM,0);
  const descriptions=[
    '聯合道 × 窩打老道，近浸大善衡校園。校園建築同樹蔭為原創示意，定位用官方道路交界。',
    '區內地標花墟道：地圖保留街道真實位置；條子簷篷、花盆同店面係原創街景。花墟距主線終點直線約 398 m。',
    '區內地標雷生春：1931 年落成、四層唐樓，三角街角同外廊。平面參考官方古蹟地界，樓身為縮尺示意；距主線終點直線約 755 m。',
    '區內地標美荷樓：1954 年落成、六層 H 形樓宇。平面參考官方已評級建築範圍，樓高、窗同色彩為示意；距主線終點直線約 373 m。',
    '區內地標三棟屋村：1786 年建村，以中軸廳堂、院落及兩旁房舍重畫。地圖色塊係古蹟地界，唔係屋頂；距主線終點直線約 453 m。'
  ];
  const clampIndex=value=>Number.isInteger(value) ? Math.max(0,Math.min(G.stops.length-1,value)) : 0;
  const distanceLabel=metres=>metres>=1000 ? (metres/1000).toFixed(2)+' km' : Math.round(metres)+' m';
  const inside=(point,inset=0)=>point[0]>=inset && point[0]<=width-inset && point[1]>=inset && point[1]<=height-inset;
  const path=(points,fit)=>points.map((p,i)=>{const [x,y]=fit.map(p);return (i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2);}).join(' ');
  const roadBoxes=G.roads.map(road=>G.bounds(road.points));
  const intersects=(a,b)=>a.minX<=b.maxX && a.maxX>=b.minX && a.minY<=b.maxY && a.maxY>=b.minY;
  function localBounds(index) {
    const stop=G.stops[index],landmarks=G.landmarks.filter(l=>stop.landmarkIds.includes(l.id));
    const b=G.bounds([stop.coord,...landmarks.flatMap(l=>[l.coord,...l.outline])]);
    const w=Math.max(1250,b.width+460),h=Math.max(620,b.height+360);
    return {minX:b.center[0]-w/2,maxX:b.center[0]+w/2,minY:b.center[1]-h/2,maxY:b.center[1]+h/2};
  }
  // One isotropic metre-to-pixel scale for both axes. All SVG views are north up.
  function layout(index=0,view='local') {
    index=clampIndex(index); view=view==='overview' ? view : 'local';
    const box=view==='overview' ? G.overviewBounds : localBounds(index);
    const fit=G.fitBounds(box,width,height,padding);
    const visibleBox={minX:-fit.offsetX/fit.scale,maxX:(width-fit.offsetX)/fit.scale,
      minY:(fit.offsetY-height)/fit.scale,maxY:fit.offsetY/fit.scale};
    const route=G.routes[index],major=new Set(G.routes.flatMap(r=>r.streetNamesEN));
    const roads=G.roads.filter((road,i)=>intersects(roadBoxes[i],visibleBox)).map(road=>({
      ...road,path:path(road.points,fit),major:major.has(road.nameEN)
    }));
    const landmarks=G.landmarks.map(l=>({...l,position:fit.map(l.coord),path:l.outline.length ? path(l.outline,fit)+' Z' : ''}))
      .filter(l=>inside(l.position,14));
    const stops=G.stops.map((stop,i)=>({...stop,index:i,position:fit.map(stop.coord)})).filter(stop=>inside(stop.position,14));
    const routePaths=G.routes.map((r,i)=>({index:i,active:i===index,path:path(r.points,fit)}));
    // Reserve labels for destinations first; suppress colliding road names.
    const occupied=[],labels=[];
    function label(text,point,kind,options={}) {
      // Reserve the larger phone label size even on desktop. Shrinking the SVG
      // must not make its CSS-enlarged labels collide with their neighbours.
      const w=Math.min(224,text.length*(kind==='road'?13:26)+12),h=kind==='road'?18:31;
      const sides=options.sides || [[14,-17],[14,32],[-w-14,-17],[-w-14,32],[14,68],[-w-14,-53],[14,-85],[-w-14,68]];
      for(const [dx,dy] of sides) {
        const x=point[0]+dx,y=point[1]+dy,rect={x:x-4,y:y-h+3,w:w+8,h:h+5};
        if(rect.x<12 || rect.y<10 || rect.x+rect.w>width-55 || rect.y+rect.h>height-40) continue;
        if(occupied.some(r=>rect.x<r.x+r.w && rect.x+rect.w>r.x && rect.y<r.y+r.h && rect.y+rect.h>r.y)) continue;
        occupied.push(rect);labels.push({text,x,y,kind,rect,point});return true;
      }
      return false;
    }
    // Keep north arrow and scale key unobstructed.
    occupied.push({x:width-57,y:7,w:48,h:68},{x:12,y:height-48,w:230,h:43});
    for(const stop of stops) label(stop.name,stop.position,'stop');
    if(view==='local') for(const landmark of landmarks) {
      const short=landmark.id==='campus' ? '善衡校園附近' : landmark.name;
      label(short,landmark.position,'landmark');
    }
    const names=new Set(),sorted=roads.slice().sort((a,b)=>Number(b.major)-Number(a.major));
    for(const road of sorted) {
      if(!road.nameZH || names.has(road.nameZH) || names.size>=7) continue;
      const mid=fit.map(road.points[Math.floor(road.points.length/2)]);
      if(!inside(mid,30) || Math.hypot(...fit.map(road.points[0]).map((v,k)=>v-fit.map(road.points.at(-1))[k]))<20) continue;
      if(label(road.nameZH.replace(/　/g,''),mid,'road')) names.add(road.nameZH);
    }
    const maxScale=140/fit.scale,steps=[10,20,50,100,200,500,1000,2000,5000];
    const scaleM=steps.filter(n=>n<=maxScale).at(-1) || 10;
    return {index,view,box,fit,roads,routePaths,landmarks,stops,labels,
      scale:{metres:scaleM,pixels:scaleM*fit.scale,label:distanceLabel(scaleM)},route};
  }
  function mount({changed=()=>{}}={}) {
    const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
    const map=$('street-map'),stage=$('stage');
    const svg=(tag,attrs={},text)=>{
      const el=document.createElementNS(NS,tag);
      for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
      if(text!==undefined) el.textContent=text;
      return el;
    };
    let climate='autumn',minutes=W.defaultMinutes,rain=false,weather=W.state(climate,minutes,rain);
    let selected=0,follow=true,view='local',viewChosen=false,active=false;
    let game={kind:'orders',districtIndex:0,progress:1,playing:false},mapKey='',mapLayout=null,marker=null,markerLabel=null;
    const stopButtons=G.stops.map((stop,index)=>{
      const button=document.createElement('button');button.type='button';button.dataset.stop=String(index);
      button.textContent=(index+1)+' '+stop.name;button.setAttribute('aria-pressed',String(index===selected));
      button.setAttribute('aria-label','預覽'+stop.name+'街區');
      button.addEventListener('click',()=>{selected=index;follow=false;view='local';viewChosen=false;update();changed();});
      $('world-stops').append(button);return button;
    });
    function updateWeather() {
      weather=W.state(climate,minutes,rain);minutes=weather.minutes;climate=weather.climateKey;
      $('world-climate').value=climate;$('world-time').value=String(minutes);
      $('world-time-value').textContent=weather.timeHKT+' HKT';
      $('world-time').setAttribute('aria-valuetext',weather.timeHKT+' 香港時間');
      $('world-temperature').textContent=weather.temp.toFixed(1)+'°C';
      $('world-humidity').textContent='相對濕度 '+weather.RH+'%';
      $('world-rainfall').textContent='月平均總雨量 '+weather.monthlyRain.toFixed(1)+' mm';
      $('world-solar').textContent=weather.date+' · 日出 '+W.formatTime(weather.climate.sunrise)+' / 日落 '+W.formatTime(weather.climate.sunset)+'（HKT）';
      $('world-rain').textContent='雨景示意：'+(rain?'開':'關');
      $('world-rain').setAttribute('aria-pressed',String(rain));
      for(const [id,time] of [['world-noon',weather.climate.transit],['world-sunset',weather.climate.sunset],['world-night',W.defaultMinutes]]) {
        $(id).setAttribute('aria-pressed',String(minutes===time));
      }
      updateStage();
    }
    function updateStage() {
      $('street-stage-caption').hidden=!active;
      $('street-stage-name').textContent=G.stops[selected].name+' · '+weather.timeHKT+' HKT';
      $('street-stage-detail').textContent='街區建築縮尺示意 · 杯麵放大觀察'+(rain?' · 雨景示意':'');
      $('street-rain').hidden=!active || !rain;
      stage.setAttribute('data-street',active?'true':'false');
      stage.setAttribute('data-daylight',weather.daylight<0.25 ? 'night' : weather.daylight<0.8 ? 'twilight' : 'day');
    }
    function drawMap() {
      const key=selected+':'+view;
      if(mapKey===key) return;
      mapKey=key;mapLayout=layout(selected,view);
      map.replaceChildren();
      const desc=svg('desc',{},'北向朝上。灰線係地政總署真實道路中心線；綠線係所選遊戲路段，紅點沿中心線移動。色塊係官方古蹟或已評級建築範圍，唔代表同一種屋頂。');
      map.append(desc);
      const roads=svg('g',{class:'map-roads','aria-hidden':'true'});
      for(const road of mapLayout.roads) roads.append(svg('path',{d:road.path,class:road.major?'map-road major':'map-road'}));
      map.append(roads);
      const regions=svg('g',{class:'map-landmark-regions','aria-hidden':'true'});
      for(const landmark of mapLayout.landmarks) if(landmark.path) {
        const p=svg('path',{d:landmark.path,class:landmark.id==='mei-ho-house'?'map-building':'map-boundary'});
        p.append(svg('title',{},landmark.name+'：'+landmark.outlineMeaning));regions.append(p);
      }
      map.append(regions);
      const routes=svg('g',{class:'map-routes','aria-hidden':'true'});
      for(const route of mapLayout.routePaths.filter(r=>!r.active)) routes.append(svg('path',{d:route.path,class:'map-route'}));
      routes.append(svg('path',{d:mapLayout.routePaths[selected].path,class:'map-route active'}));map.append(routes);
      const points=svg('g',{class:'map-points','aria-hidden':'true'});
      for(const stop of mapLayout.stops) {
        const [x,y]=stop.position;
        points.append(svg('circle',{cx:x,cy:y,r:11,class:stop.index===selected?'map-stop active':'map-stop'}),
          svg('text',{x,y:y+4,'text-anchor':'middle',class:'map-stop-number'},String(stop.index+1)));
      }
      if(view==='local') for(const landmark of mapLayout.landmarks) {
        if(landmark.id==='campus') continue;
        const [x,y]=landmark.position;points.append(svg('path',{d:'M'+x+' '+(y-6)+' l6 6 -6 6 -6 -6 Z',class:'map-landmark-pin'}));
      }
      map.append(points);
      const labels=svg('g',{'aria-hidden':'true'});
      for(const l of mapLayout.labels) {
        if(l.kind!=='road') labels.append(svg('path',{d:'M'+l.point[0]+' '+l.point[1]+' L'+
          (l.x>l.point[0]?l.x-3:l.x+l.rect.w-10)+' '+(l.y-7),class:'map-label-leader'}));
        labels.append(svg('text',{x:l.x,y:l.y,class:'map-label '+l.kind},l.text));
      }
      map.append(labels);
      const keyGroup=svg('g',{class:'map-key','aria-hidden':'true'}),s=mapLayout.scale;
      keyGroup.append(svg('path',{d:'M706 53 V20 M699 29 L706 18 L713 29',class:'map-north'}),
        svg('text',{x:706,y:75,'text-anchor':'middle'},'北 N'),
        svg('path',{d:'M24 279 v8 h'+s.pixels+' v-8',class:'map-scale'}),
        svg('text',{x:24,y:307},s.label+' · 中心線比例'));
      map.append(keyGroup);
      marker=svg('g',{class:'map-courier','aria-hidden':'true'});
      marker.append(svg('circle',{r:12,class:'map-courier-halo'}),svg('circle',{r:6.5,class:'map-courier-dot'}));
      map.append(marker);
      markerLabel=svg('title');marker.append(markerLabel);
      map.setAttribute('data-map-view',view);
      map.setAttribute('data-metres-per-pixel',(1/mapLayout.fit.scale).toFixed(6));
      map.setAttribute('data-district',G.stops[selected].id);
    }
    function updateMarker() {
      if(!mapLayout || !marker) return;
      const matching=follow && game.kind==='route',index=matching ? clampIndex(game.districtIndex) : selected;
      const position=G.sampleRoute(index,matching ? game.progress : 1),pixel=mapLayout.fit.map(position.coord);
      const visible=inside(pixel,10);
      marker.setAttribute('visibility',matching && visible?'visible':'hidden');
      marker.setAttribute('transform','translate('+pixel[0].toFixed(2)+' '+pixel[1].toFixed(2)+')');
      marker.setAttribute('data-progress',position.progress.toFixed(6));
      markerLabel.textContent='本段已行 '+distanceLabel(position.distanceM)+'；剩餘 '+distanceLabel(position.remainingM)+'，壓縮遊戲時間';
      // Do not announce every animation frame to assistive technology.
      map.setAttribute('aria-label',G.stops[selected].name+'街區，北向朝上；本段中心線長度 '+distanceLabel(G.routes[selected].lengthM)+
        '；比例尺 '+mapLayout.scale.label+'。'+(matching ? '紅點係遊戲位置；3 秒為壓縮時間。' : '深綠色數字係所選街區路線終點。'));
      const label=matching ? G.stops[selected].name+' · '+(visible?'遊戲位置沿道路中線移動':'遊戲位置喺街口畫面外，可切換全程') :
        (follow?'跟隨訂單 · ':'街區預覽 · ')+G.stops[selected].anchor;
      if($('atlas-location').textContent!==label) $('atlas-location').textContent=label;
    }
    function update() {
      const stop=G.stops[selected],route=G.routes[selected];
      $('world-follow').setAttribute('aria-pressed',String(follow));
      $('world-follow').textContent=follow?'跟隨中':'跟隨遊戲進度';
      $('atlas-local').setAttribute('aria-pressed',String(view==='local'));
      $('atlas-overview').setAttribute('aria-pressed',String(view==='overview'));
      stopButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
      $('world-distance').textContent='約 '+distanceLabel(route.lengthM);
      $('world-total').textContent='約 '+distanceLabel(totalM);
      $('world-coordinate').textContent=route.points[0][1].toFixed(5)+'°N / '+route.points[0][0].toFixed(5)+'°E';
      $('world-roads').textContent='本段街道：'+route.streetNames.join(' → ');
      $('world-landmark').textContent=descriptions[selected];
      $('world-data-credit').textContent=G.source.attribution;
      const last=route.streetNames.length-1;
      $('street-sign-zh').textContent=route.streetNames[last];
      $('street-sign-en').textContent=route.streetNamesEN[last].toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
      $('street-name-sign').setAttribute('aria-label',route.streetNames[last]+' '+route.streetNamesEN[last]+'，白底黑字，按路政署比例繪製');
      updateStage();drawMap();updateMarker();
    }
    const changeWeather=()=>{updateWeather();changed();};
    $('world-climate').addEventListener('change',()=>{climate=$('world-climate').value;changeWeather();});
    $('world-time').addEventListener('input',()=>{minutes=Number($('world-time').value);changeWeather();});
    $('world-noon').addEventListener('click',()=>{minutes=weather.climate.transit;changeWeather();});
    $('world-sunset').addEventListener('click',()=>{minutes=weather.climate.sunset;changeWeather();});
    $('world-night').addEventListener('click',()=>{minutes=W.defaultMinutes;changeWeather();});
    $('world-rain').addEventListener('click',()=>{rain=!rain;changeWeather();});
    for(const mode of ['local','overview']) $('atlas-'+mode).addEventListener('click',()=>{
      view=mode;viewChosen=true;update();
    });
    $('world-follow').addEventListener('click',()=>{
      follow=true;selected=clampIndex(game.districtIndex);
      if(!viewChosen) view=game.kind==='route'?'overview':'local';
      update();changed();
    });
    updateWeather();update();
    return {
      sync(next,visible) {
        const prior=selected,wasActive=active,priorKind=game.kind;
        game=next;active=!!visible;
        if(follow) selected=clampIndex(game.districtIndex);
        if(follow && !viewChosen && game.kind!==priorKind) view=game.kind==='route'?'overview':'local';
        if(prior!==selected || mapKey!==selected+':'+view) update();
        else {if(wasActive!==active) updateStage();updateMarker();}
      },
      get street() {return {districtIndex:selected,daylight:weather.daylight,warmth:weather.warmth,rain:weather.rain};},
      get state() {return {selected,follow,view,weather};}
    };
  }
  return {width,height,totalM,descriptions,distanceLabel,localBounds,layout,mount};
});
