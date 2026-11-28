(() => {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const Site = node ? require("./site-data.js") : Slipwake.siteData;
  const Env = node ? require("./environment.js") : Slipwake.environment;
  const R = 6371008.8, RAD = Math.PI / 180;
  const placeOptions = [
    ["yard","對戰位置"], ["shing","城西道"], ["fung","豐物道"], ["sai","西祥街北"],
    ["market","副食品市場"], ["tram","電車廠"], ["pool","游泳池"], ["island","青洲"]
  ];

  // North-up map in local metres, with one common scale on both axes. Latitude
  // degrees and longitude degrees are never treated as equally long distances.
  function mapProjection(bounds, width, height, padding=32) {
    if (!Array.isArray(bounds) || bounds.length!==4 || !bounds.every(Number.isFinite) ||
        bounds[2]<=bounds[0] || bounds[3]<=bounds[1] || bounds[0]<-180 || bounds[2]>180 ||
        bounds[1]<-90 || bounds[3]>90 || !Number.isFinite(padding) || padding<0 || !Number.isFinite(width) ||
        !Number.isFinite(height) || width<=2*padding || height<=2*padding) {
      throw new RangeError("Map needs finite ordered bounds and a usable viewport.");
    }
    const longitude=(bounds[0]+bounds[2])/2, latitude=(bounds[1]+bounds[3])/2;
    const eastPerDegree=R*RAD*Math.cos(latitude*RAD), northPerDegree=R*RAD;
    const scale=Math.min((width-padding*2)/((bounds[2]-bounds[0])*eastPerDegree),
      (height-padding*2)/((bounds[3]-bounds[1])*northPerDegree));
    const point=(lon,lat)=>({x:width/2+(lon-longitude)*eastPerDegree*scale,
      y:height/2-(lat-latitude)*northPerDegree*scale});
    return {point,scale,width,height,longitude,latitude};
  }
  function distanceFromOrigin(coordinates) {
    const p=Site.localMetres(coordinates);
    return Math.hypot(p.x,p.z);
  }
  function selectedFeature(id) {
    if (id==="yard") return {id:"authored-crop",nameZh:"原創對戰位置",name:"Slipwake playing area",
      labelPosition:Site.origin,kind:"yard"};
    const roadNames={shing:"Shing Sai Road",fung:"Fung Mat Road",sai:"Sai Cheung Street North"};
    if (roadNames[id]) {
      const name=roadNames[id];
      const label=Site.roadLabels.find(r=>r.name===name || (id==="sai" && /Sai Cheung/i.test(r.name)));
      if (label) return {id:label.sourceId,name:label.name,nameZh:label.nameZh,labelPosition:label.coordinates,kind:"road"};
    }
    const kinds={market:"market-site",tram:"tram-depot",pool:"pool-site",island:"island"};
    return Site.landmarks.find(f=>f.kind===kinds[id]) || selectedFeature("yard");
  }
  function strokePath(ctx,coordinates,projection,fill,stroke,width=2,closed=false) {
    if (!coordinates.length) return;
    ctx.beginPath();
    coordinates.forEach(([lon,lat],i)=>{
      const p=projection.point(lon,lat);
      if (!i) ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
    });
    if (closed) ctx.closePath();
    if (fill) { ctx.fillStyle=fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(); }
  }
  function arrow(ctx,x,y,dx,dy,color,width=2) {
    const n=Math.hypot(dx,dy);
    if (!n) return;
    const ux=dx/n, uy=dy/n;
    ctx.strokeStyle=color;ctx.lineWidth=width;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);
    ctx.lineTo(x+dx-ux*9-uy*5,y+dy-uy*9+ux*5);
    ctx.moveTo(x+dx,y+dy);ctx.lineTo(x+dx-ux*9+uy*5,y+dy-uy*9-ux*5);ctx.stroke();
  }
  function paintMap(canvas,preset,selection="yard") {
    const ctx=canvas.getContext("2d");
    if (!ctx) return null;
    const wide=selection==="island", width=1040, height=500;
    canvas.width=width;canvas.height=height;
    const map=mapProjection(wide ? Site.overviewBounds : Site.siteBounds,width,height,52);
    ctx.fillStyle="#132e39";ctx.fillRect(0,0,width,height);
    // The chart deliberately shows vectors over a plain harbour-colour sheet:
    // no inferred land mask or borrowed map tiles claim a surveyed boundary.
    ctx.strokeStyle="#24424a";ctx.lineWidth=1;
    const grid=wide ? 500 : 100, spacing=grid*map.scale;
    for (let x=width/2%spacing;x<width;x+=spacing) {
      ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();
    }
    for (let y=height/2%spacing;y<height;y+=spacing) {
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();
    }
    for (const f of Site.landRings) strokePath(ctx,f.coordinates,map,"#515952",null,1,true);
    strokePath(ctx,Site.boundary.coordinates,map,null,"#d4b16c",2,true);
    for (const f of Site.water) strokePath(ctx,f.coordinates,map,"#1d4652",f.kind==="basin"?"#427782":null,1,true);
    for (const f of Site.landmarks) {
      if (f.geometryType!=="Polygon") continue;
      const island=f.kind==="island", fill=island?"#466e59":f.kind.startsWith("pool")?"#3b747b":"#717769";
      strokePath(ctx,f.coordinates,map,fill,island?"#9ab98a":"#aab6a0",1,true);
    }
    for (const f of Site.roads) {
      const bridge=f.tags.bridge==="yes", roadWidth=bridge?5:3;
      strokePath(ctx,f.coordinates,map,null,bridge?"#c69d65":"#b7bca8",roadWidth);
    }
    for (const f of Site.coastline) strokePath(ctx,f.coordinates,map,null,"#93c8c0",2);
    const w=Site.stage.widthMetres/2, d=Site.stage.depthMetres/2;
    const crop=[[-w,-d],[-w,d],[w,d],[w,-d],[-w,-d]].map(p=>Site.geographic(...p));
    strokePath(ctx,crop,map,"#edbd5d","#fff0be",2,true);
    const origin=map.point(...Site.origin);
    if (!wide) arrow(ctx,origin.x,origin.y,preset.solar.direction[0]*64,preset.solar.direction[2]*64,"#ffd98b",3);

    // Labels are intentionally offset from their source positions, with leaders,
    // so roads remain legible and the labels cannot be mistaken for boundaries.
    const labels=[];
    const addLabel=(coordinates,text,color="#dce2ce",strong=false)=>{
      const p=map.point(...coordinates);
      if (p.x<10 || p.x>width-10 || p.y<10 || p.y>height-10) return;
      const labelWidth=text.length*13+18, h=23;
      let x=Math.max(8,Math.min(width-labelWidth-8,p.x+9)),y=Math.max(22,Math.min(height-45,p.y-12));
      for (let attempt=0;attempt<8 && labels.some(q=>x<q.x+q.w && x+labelWidth>q.x && y-h<q.y && y>q.y-h);attempt++) {
        y=Math.min(height-40,y+27);
      }
      labels.push({x,y,w:labelWidth});
      ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(x,y-7);ctx.stroke();
      ctx.fillStyle="#102832ed";ctx.fillRect(x-4,y-h+3,labelWidth,h);
      ctx.font=(strong?"bold ":"")+"15px sans-serif";ctx.fillStyle=color;ctx.fillText(text,x+3,y-3);
    };
    if (!wide) {
      for (const f of Site.roadLabels) addLabel(f.coordinates,f.nameZh);
      for (const kind of ["market-site","tram-depot","pool-site","port-office"]) {
        const f=Site.landmarks.find(f=>f.kind===kind);
        if (f) addLabel(f.labelPosition,f.nameZh,"#a8d6b8");
      }
      addLabel(Site.origin,"對戰位置 · 54.8 × 32.6 m","#ffd98b",true);
    } else {
      addLabel(Site.origin,"西環貨場","#ffd98b",true);
      for (const f of Site.landmarks.filter(f=>["island","lighthouse","peak"].includes(f.kind))) {
        const extra=f.tags.ele ? " · "+f.tags.ele+" m" : f.tags.height ? " · 塔高 "+f.tags.height+" m" : "";
        addLabel(f.labelPosition,f.nameZh+extra,"#c4dfbd",true);
      }
    }
    const selected=selectedFeature(selection), focus=map.point(...selected.labelPosition);
    ctx.beginPath();ctx.arc(focus.x,focus.y,9,0,Math.PI*2);ctx.strokeStyle="#fff0bc";ctx.lineWidth=3;ctx.stroke();
    ctx.fillStyle="#d3e5e0";ctx.font="bold 17px sans-serif";
    ctx.fillText("維多利亞港  /  VICTORIA HARBOUR",wide?width/2-55:125,55);
    arrow(ctx,width-35,70,0,-36,"#d3e5e0",2);ctx.fillText("N",width-41,23);
    const bar=wide?500:100, px=bar*map.scale;
    ctx.strokeStyle="#e9dcc1";ctx.lineWidth=3;ctx.beginPath();
    ctx.moveTo(25,height-28);ctx.lineTo(25+px,height-28);ctx.stroke();
    ctx.font="14px monospace";ctx.fillStyle="#e9dcc1";ctx.fillText(bar+" m",25,height-38);
    ctx.font="12px sans-serif";ctx.fillStyle="#b7c8be";
    ctx.fillText(Site.meta.attribution+" · ODbL 1.0",width-325,height-16);
    return {projection:map,selection:selected,wide,scaleMetres:bar};
  }

  class SiteGuide {
    constructor() {
      const byId=id=>document.getElementById(id);
      this.ui=Object.fromEntries(["scene-time","scene-climate","scene-noon","scene-golden","scene-overview",
        "scene-overview-note","north-arrow","field-compass","scene-plaques"].map(id=>[id,byId(id)]));
      this.preset=Env.getPreset();this.selection="yard";this.plaques=[];this.zoomed=false;
      const north=Env.toArena([0,0,-1],Site.axisBearing), angle=Math.atan2(north[0],-north[2])/RAD;
      this.ui["north-arrow"].style.transform="rotate("+angle+"deg)";
      this.ui["field-compass"].title="真北；場地右方朝 "+Site.axisBearing.toFixed(1)+"°（西南），海在西北側。";
      this.update(this.preset);
    }
    update(preset) {
      this.preset=preset;
      this.ui["scene-time"].textContent=preset.localTime+" HKT";
      this.ui["scene-climate"].textContent="11 月平均 "+preset.climate.temperatureC+"°C · 東風 "+preset.climate.windSpeedKmh+" km/h";
      for (const [key,id] of [["scene-noon","nov-noon"],["scene-golden","nov-golden"]]) {
        this.ui[key].setAttribute("aria-pressed",String(preset.id===id));
      }
      if (this.map && this.detail) this.refresh();
    }
    overview(on) {
      this.ui["scene-overview"].setAttribute("aria-pressed",String(on));
      this.ui["scene-overview"].textContent=on?"返回近鏡 ↙":"望闊啲 ↗";
      this.ui["scene-overview-note"].hidden=!on;
    }
    attach(renderer) {
      const create=Slipwake.hud.element;
      this.ui["scene-plaques"].replaceChildren();
      this.plaques=(renderer.realScene?.labels || Slipwake.art.realScene?.labels || []).map(label=>{
        const plate=create("div","street-plate");
        plate.append(create("span","",label.en || ""),create("strong","",label.text || label.nameZh || ""));
        this.ui["scene-plaques"].append(plate);
        return {label,plate};
      });
    }
    place(renderer) {
      for (const {label,plate} of this.plaques) {
        const p=renderer.locate(label.x,label.y,label.z);
        plate.hidden=p.x<55 || p.x>renderer.width-55 || p.y<35 || p.y>renderer.height-42;
        plate.style.transform="translate("+p.x.toFixed(1)+"px,"+p.y.toFixed(1)+"px) translate(-50%,-100%)";
      }
    }
    refresh() {
      const feature=selectedFeature(this.selection), p=feature.labelPosition;
      const painted=paintMap(this.map,this.preset,this.selection);
      this.mapFrame.classList.toggle("zoomed",this.zoomed);
      this.zoomButton.setAttribute("aria-pressed",String(this.zoomed));
      this.zoomButton.textContent=this.zoomed?"縮返全圖 ↙":"放大地圖 ↗";
      this.mapHint.textContent=this.zoomed?"可左右／上下捲動 · 北向上":"北向上 · 真實米制比例";
      if (this.zoomed && painted) {
        const focus=painted.projection.point(...feature.labelPosition), scale=this.map.clientWidth/this.map.width;
        this.mapFrame.scrollLeft=Math.max(0,focus.x*scale-this.mapFrame.clientWidth/2);
        this.mapFrame.scrollTop=Math.max(0,focus.y*scale-this.mapFrame.clientHeight/2);
      }
      const distance=distanceFromOrigin(p), measured=distance>=1000?(distance/1000).toFixed(2)+" km":Math.round(distance)+" m";
      const descriptions={
        yard:"金色矩形係原創對戰切片，唔係現實存在嘅競技場。保留上一版掩體同遊戲尺寸；地理背景用 2 米／單位。",
        shing:"城西道喺碼頭陸側；米白線係實際道路中心線，啡金線係天橋。道路寬度用示意畫法。",
        fung:"豐物道接近東北面入口。海事處 2021 泊位圖亦標示呢條路、出入口同辦事處。",
        sai:"西祥街北由西南面接入城西道。街道折線保留 OSM 節點，唔係手畫直角街網。",
        market:"西區副食品批發市場喺碼頭東北面。外輪廓來自 OSM；未有高度資料嘅建築只用示意高度。",
        tram:"屈地街電車廠位於碼頭東南面。地圖保留實際用地輪廓，唔會將電車廠搬到海堤旁邊。",
        pool:"堅尼地城游泳池喺城西道陸側。地圖跟真實建築／用地形狀，3D 屋頂屬原創簡化模型。",
        island:"青洲位於貨場西面約兩公里；地圖用兩段真實海岸線組合島形。89 m 係 OSM 山頂海拔標記，17.5 m 係燈塔高度標記，兩者唔係同一量度。"
      };
      this.detail.replaceChildren(Slipwake.hud.element("h3","",feature.nameZh),
        Slipwake.hud.element("p","",descriptions[this.selection] || descriptions.yard),
        Slipwake.hud.element("small","",p[1].toFixed(6)+"°N, "+p[0].toFixed(6)+"°E · 距場地中心約 "+measured+
          (feature.kind==="yard"?" · 設計定位":" · "+feature.id)));
      for (const {id,button} of this.placeButtons) button.setAttribute("aria-pressed",String(id===this.selection));
      this.sun.textContent="太陽位置估算：高度 "+this.preset.solar.elevation.toFixed(1)+"° · 方位 "+this.preset.solar.azimuth.toFixed(1)+"°（真北起順時針）。金箭咀指向太陽；水紋按東風向西流動。";
      for (const {id,button} of this.lightButtons) button.setAttribute("aria-pressed",String(id===this.preset.id));
    }
    show(menus,changePreset,close,closeLabel="返回球場") {
      const e=Slipwake.hud.element, section=e("section","site-guide"), heading=e("div","site-heading");
      const closeButton=e("button","site-close",closeLabel+" ×");
      closeButton.type="button";closeButton.addEventListener("click",close);
      heading.append(closeButton);
      heading.append(e("span","site-date","實景資料快照 · "+Site.meta.retrievedDate),
        e("p","","西區公眾貨物裝卸區 · 真實街道、岸線及地標，配原創碼頭對戰。"));
      this.map=e("canvas","site-map");
      this.map.setAttribute("aria-label","西環真實座標地圖，北向上，附比例尺。可用下方地點按鈕選擇內容。");
      this.mapFrame=e("div","site-map-frame");this.mapFrame.setAttribute("tabindex","0");
      this.mapFrame.setAttribute("aria-label","地圖；放大後可以捲動，鍵盤可用方向鍵。");this.mapFrame.append(this.map);
      const mapTools=e("div","site-map-tools");
      this.mapHint=e("span","","北向上 · 真實米制比例");
      this.zoomButton=e("button","site-map-zoom","放大地圖 ↗");this.zoomButton.type="button";
      this.zoomButton.addEventListener("click",()=>{this.zoomed=!this.zoomed;this.refresh();});
      mapTools.append(this.mapHint,this.zoomButton);
      const choices=e("div","site-choices");choices.setAttribute("role","group");choices.setAttribute("aria-label","揀地點");
      this.placeButtons=placeOptions.map(([id,text])=>{
        const button=e("button","",text);button.type="button";
        button.addEventListener("click",()=>{this.selection=id;this.refresh();});choices.append(button);return {id,button};
      });
      this.detail=e("div","site-detail");this.detail.setAttribute("aria-live","polite");
      const light=e("section","site-light"), picker=e("div","site-light-picker");
      light.append(e("h3","","2026-11-26 · 香港時間 UTC+8"));
      this.lightButtons=Object.values(Env.PRESETS).map(p=>{
        const button=e("button","",p.label);button.type="button";
        button.addEventListener("click",()=>changePreset(p.id));picker.append(button);return {id:p.id,button};
      });
      this.sun=e("p","site-sun");
      light.append(picker,this.sun,e("p","site-climate-note","天文台 1991–2020 十一月平均：22.2°C · 濕度 72% · 雲量 58% · 月總雨量 39.3 mm · 東風 9.9 km/h。固定氣候設定，並非當日實測或預報；月雨量唔代表而家落緊雨。"));
      const note=e("p","site-scale-note","地圖保持東西／南北同一米制比例。3D 背景以 2 米／單位縮尺；人物、機械、掩體及色調屬遊戲演繹。場地舊有 East／West／North 係遊戲區域名，方向請睇真北箭咀。"),
        sources=e("a","site-source-link","睇完整參考資料、資料日期同使用說明 ↗");
      sources.setAttribute("href","SOURCES.html");sources.setAttribute("target","_blank");sources.setAttribute("rel","noopener");
      section.append(heading,mapTools,this.mapFrame,choices,this.detail,light,note,sources,e("p","site-credit",Site.meta.attribution+" · ODbL 1.0"));
      menus.modal("西環實景手冊",[section],[[closeLabel,close]]);
      this.refresh();
    }
  }
  const api={mapProjection,distanceFromOrigin,selectedFeature,paintMap,SiteGuide};
  if (node) module.exports=api;
  else (globalThis.Slipwake ||= {}).siteGuide=api;
})();
