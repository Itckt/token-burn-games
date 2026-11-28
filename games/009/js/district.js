(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./math.js") : root.FoundryMath,
    node ? require("./track.js") : root.FoundryTrack,
    node ? require("./district-data.js") : root.FoundryDistrictData);
  if (node) module.exports = api;
  else root.FoundryDistrict = api;
})(globalThis, function (M, T, DATA) {
  "use strict";
  // HK1980 Grid is already in metres. One uniform scale is used for east,
  // north, base levels AND roof levels; no latitude/longitude-as-metres shortcut.
  const ROUTES = [
    {id: "apliu", name: "鴨寮尋寶線", speed: 10, windowMetres: 14, bullseyeMetres: 4,
      description: "由鴨寮街沿真實街口轉入北河街，再去基隆街街市一帶。",
      streets: ["鴨寮街", "北河街", "基隆街"],
      stops: [
        {junction: 1, zh: "桂林街口", en: "Kweilin Street"},
        {landmark: "apliu-flea-market", zh: "鴨寮街排檔", en: "Apliu Street Market"},
        {junction: 3, zh: "汝州街口", en: "Yu Chau Street"},
        {landmark: "pei-ho-market", zh: "北河街街市", en: "Pei Ho Street Market"}
      ],
      segments: [[1810264457, true], [1810264538, true], [1810264573, false],
        [1810264629, false], [1810264630, false]]},
    {id: "fukwa", name: "福華電腦線", speed: 10, windowMetres: 8, bullseyeMetres: 2.5,
      description: "由欽州街經長沙灣道街口，轉入黃金電腦商場旁嘅福華街，再到北河街。",
      streets: ["欽州街", "福華街", "北河街"],
      stops: [
        {junction: 1, zh: "長沙灣道口", en: "Cheung Sha Wan Road"},
        {landmark: "golden-computers", zh: "黃金／高登商場", en: "Golden Computer Arcade area"},
        {junction: 3, zh: "桂林街口", en: "Kweilin Street"},
        {junction: 4, zh: "北河街口", en: "Pei Ho Street"}
      ],
      segments: [[1810264376, false], [1810264319, false], [1810264351, true],
        [1810264431, true], [1810264430, true]]}
  ];
  const COLLECTION = {
    id: "night-collection", name: "深水埗夜更收件", collection: true, speed: 4,
    streets: ["福華街", "欽州街", "汝州街", "桂林街", "鴨寮街", "北河街", "基隆街"],
    segments: [[1810264351,false], [1810264319,true], [1810264376,true], [1810264399,true],
      [1810264427,true], [1810264516,false], [1810264515,false], [1810264538,true],
      [1810264573,false], [1810264629,false], [1810264630,false]],
    stops: [
      {landmark:"golden-computers", zh:"黃金／高登商場", en:"Golden Computer Arcade area", address:"福華街 146–152 號"},
      {junction:5, zh:"汝州街口", en:"Yu Chau Street", address:"欽州街 × 汝州街"},
      {building:1108226717, zh:"深水埗站", en:"Sham Shui Po Station", address:"桂林街近鴨寮街"},
      {landmark:"pei-ho-market", zh:"北河街街市", en:"Pei Ho Street Market", address:"基隆街 333 號"}
    ]
  };
  const LOCATION = {latitude: 22.3299409676, longitude: 114.1623404025, timezone: 8};
  // The two ALS address records carry WGS84 positions rounded to five decimals.
  // Use local east/north metres at the surveyed Apliu–Pei Ho junction.
  const radians = Math.PI / 180, lat0 = LOCATION.latitude * radians;
  const flattening = 1 / 298.257223563, e2 = flattening * (2 - flattening);
  const curvature = 1 - e2 * Math.sin(lat0) ** 2;
  const eastPerDegree = radians * 6378137 * Math.cos(lat0) / Math.sqrt(curvature);
  const northPerDegree = radians * 6378137 * (1 - e2) / curvature ** 1.5;
  function localMetres(longitude, latitude) {
    if (!Number.isFinite(longitude) || Math.abs(longitude)>180 || !Number.isFinite(latitude) || Math.abs(latitude)>90) {
      throw new RangeError("Expected WGS84 longitude and latitude in degrees");
    }
    return [(longitude - LOCATION.longitude) * eastPerDegree, (latitude - LOCATION.latitude) * northPerDegree];
  }
  const ELEVATION = 2.2; // Original, fictional raised marble installation, in game units.
  const ROUND_RADIUS = 3.35;
  const finitePoint = p => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite);
  function toWorld(xy, level, data = DATA) {
    if (level === undefined) level = data.groundDatum;
    if (!finitePoint(xy) || !Number.isFinite(level)) throw new TypeError("Invalid survey coordinate");
    return [(xy[0] - data.origin[0]) / data.metresPerUnit,
      (level - data.groundDatum) / data.metresPerUnit, -(xy[1] - data.origin[1]) / data.metresPerUnit];
  }
  function toSurvey(p, data = DATA) {
    if (!finitePoint(p) || p.length !== 3) throw new TypeError("Invalid game coordinate");
    return [data.origin[0] + p[0]*data.metresPerUnit, data.origin[1] - p[2]*data.metresPerUnit,
      data.groundDatum + p[1]*data.metresPerUnit];
  }
  function inside(xy, ring) {
    let result = false;
    for (let i=0, j=ring.length-1; i<ring.length; j=i++) {
      const a=ring[i], b=ring[j];
      if ((a[1]>xy[1]) !== (b[1]>xy[1]) && xy[0] < (b[0]-a[0])*(xy[1]-a[1])/(b[1]-a[1])+a[0]) result=!result;
    }
    return result;
  }
  // Signed-area centroid in a local frame to avoid subtracting large grid products.
  function footprintCentre(ring) {
    const [x0,y0]=ring[0];
    let area2=0, east=0, north=0;
    for (let i=0; i<ring.length; i++) {
      const a=ring[i], b=ring[(i+1)%ring.length];
      const x=a[0]-x0, y=a[1]-y0, u=b[0]-x0, v=b[1]-y0, cross=x*v-u*y;
      area2+=cross; east+=(x+u)*cross; north+=(y+v)*cross;
    }
    if (Math.abs(area2)<1e-8) throw new RangeError("Empty station footprint");
    return [x0+east/(3*area2), y0+north/(3*area2)];
  }
  function scene(data = DATA) {
    if (data.crs !== "EPSG:2326" || !(data.metresPerUnit>0)) throw new TypeError("Expected metre-based HK1980 data");
    const roads = data.roads.map(r => ({...r, points:r.points.map(p=>toWorld(p, data.groundDatum, data)),
      width:r.widthMetres/data.metresPerUnit}));
    const buildings = data.buildings.map(b => ({...b,
      rings:b.rings.map(r=>r.map(p=>toWorld(p, b.baseHeight, data))),
      height:(b.topHeight-b.baseHeight)/data.metresPerUnit,
      base:(b.baseHeight-data.groundDatum)/data.metresPerUnit,
      ...(b.roofTriangles ? {roofTriangles:b.roofTriangles.map(t=>t.map(p=>toWorld(p,b.topHeight,data)))} : {})}));
    const landmarks = data.landmarks.map(p => {
      // The map location is unchanged. Elevate the informational pin above the
      // footprint below it, instead of suggesting the point is an exact doorway.
      let top=data.groundDatum;
      for (const b of data.buildings) if (inside(p.xy,b.rings[0]) && !b.rings.slice(1).some(r=>inside(p.xy,r))) top=Math.max(top,b.topHeight);
      return {...p,p:toWorld(p.xy,top+1,data)};
    });
    const stationStop=COLLECTION.stops.find(stop=>stop.building);
    const station=data.buildings.find(b=>b.id===stationStop.building);
    if (station) {
      const xy=footprintCentre(station.rings[0]);
      landmarks.push({id:"sham-shui-po-station",kind:"mtr",name:stationStop.en,zh:station.zh,
        building:station.id,xy,p:toWorld(xy,station.topHeight+1,data)});
    }
    const min=toWorld([data.bounds[0][0],data.bounds[1][1]],data.groundDatum,data);
    const max=toWorld([data.bounds[1][0],data.bounds[0][1]],data.groundDatum,data);
    max[1]=Math.max(1,...buildings.map(b=>b.base+b.height));
    const names=new Map();
    const middle=M.mul(M.add(min,max),0.5);
    for (const r of roads) {
      if (!r.name || r.points.length<2) continue;
      const p=M.lerp(r.points[0],r.points.at(-1),0.5); p[1]=0.35;
      const score=Math.hypot(p[0]-middle[0],p[2]-middle[2]);
      if (!names.has(r.name) || score<names.get(r.name).score) names.set(r.name,{name:r.name,zh:r.zh,p,score});
    }
    return {id:data.id,name:data.name,metresPerUnit:data.metresPerUnit,groundDatum:data.groundDatum,
      origin:data.origin.slice(),bounds:{min,max},roads,buildings,landmarks,
      labelPoints:[...names.values()].sort((a,b)=>a.score-b.score).slice(0,8),
      sourceCounts:{roads:roads.length,buildings:buildings.length},sources:data.sources};
  }
  function routeLine(definition, data = DATA) {
    const points=[], sourceIds=[], junctions=[];
    for (const [id,reverse] of definition.segments) {
      const road=data.roads.find(r=>String(r.id)===String(id));
      if (!road) throw new RangeError("Missing source centreline " + id);
      const path=road.points.map(p=>p.slice());
      if (reverse) path.reverse();
      if (points.length && Math.hypot(points.at(-1)[0]-path[0][0],points.at(-1)[1]-path[0][1])>0.05) {
        throw new RangeError("Disconnected source roads: " + id);
      }
      points.push(...(points.length ? path.slice(1) : path));
      if (!junctions.length) junctions.push(path[0]);
      junctions.push(path.at(-1));
      sourceIds.push(id);
    }
    let distanceMetres=0;
    for (let i=1;i<points.length;i++) distanceMetres+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    return {points,sourceIds,distanceMetres,junctions};
  }
  function roundedPath(points, radius=ROUND_RADIUS, height=ELEVATION) {
    if (points.length<2 || !Number.isFinite(radius) || radius<=0) throw new RangeError("Invalid route path");
    const result=[];
    function add(p,t,bank=0) {
      p=[p[0],height,p[2]];
      const old=result.at(-1);
      if (old && M.length(M.sub(old.p,p))<1e-8) return;
      const right=M.cross(t,[0,1,0]), n=M.add(M.mul([0,1,0],Math.cos(bank)),M.mul(right,Math.sin(bank)));
      result.push({p,t,n,b:M.cross(t,n),s:old ? old.s+M.length(M.sub(p,old.p)) : 0});
    }
    function line(a,b) {
      const d=M.sub(b,a), length=M.length(d), t=M.unit(d);
      if (length<1e-8) return;
      const count=Math.max(1,Math.ceil(length/0.19));
      for (let j=0;j<=count;j++) add(M.lerp(a,b,j/count),t);
    }
    let cursor=points[0];
    for (let i=1;i<points.length-1;i++) {
      const before=points[i-1], at=points[i], after=points[i+1];
      const u=M.unit(M.sub(at,before)), v=M.unit(M.sub(after,at));
      const angle=Math.acos(M.clamp(M.dot(u,v),-1,1));
      if (angle<0.015) { line(cursor,at); cursor=at; continue; }
      if (angle>Math.PI-0.1) throw new RangeError("Route cannot reverse at a junction");
      const sign=Math.sign(u[0]*v[2]-u[2]*v[0]);
      const lead=Math.min(radius*Math.tan(angle/2),M.length(M.sub(at,before))*0.30,M.length(M.sub(after,at))*0.30);
      const actual=lead/Math.tan(angle/2), start=M.madd(at,u,-lead), end=M.madd(at,v,lead);
      const center=M.madd(start,[-u[2],0,u[0]],sign*actual), radial=M.sub(start,center);
      line(cursor,start);
      const count=Math.max(6,Math.ceil(actual*angle/0.15));
      for (let j=1;j<=count;j++) {
        const q=j/count, a=angle*sign*q, cos=Math.cos(a), sin=Math.sin(a);
        const p=M.add(center,[radial[0]*cos-radial[2]*sin,0,radial[0]*sin+radial[2]*cos]);
        const t=[u[0]*cos-u[2]*sin,0,u[0]*sin+u[2]*cos];
        add(p,t,sign*0.20*Math.sin(Math.PI*q)**2);
      }
      cursor=end;
    }
    line(cursor,points.at(-1));
    return result;
  }
  // The solver keeps its dense contact strip. A flat straight run needs only its
  // endpoints for drawing and measuring distance, including on the minimap.
  function renderPath(samples) {
    const same = (a,b) => Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2]) < 1e-9;
    return samples.filter((frame,i) => {
      if (i === 0 || i === samples.length-1) return true;
      const a=samples[i-1], b=samples[i+1];
      return !(same(a.t,frame.t) && same(b.t,frame.t) && same(a.n,frame.n) && same(b.n,frame.n));
    });
  }
  function distanceOnPath(path, p) {
    let nearest = Infinity, along = 0;
    for (let i=1; i<path.length; i++) {
      const a=path[i-1], b=path[i], dx=b.p[0]-a.p[0], dz=b.p[2]-a.p[2];
      const x=p[0]-a.p[0], z=p[2]-a.p[2], length2=dx*dx+dz*dz;
      if (!length2) continue;
      const t=M.clamp((x*dx+z*dz)/length2,0,1);
      const error=(x-t*dx)**2+(z-t*dz)**2;
      if (error<nearest) { nearest=error; along=a.s+t*(b.s-a.s); }
    }
    return along;
  }
  function courseFromPath(samples) {
    const total=samples.at(-1).s, whole={samples,length:total};
    if (total<8) throw new RangeError("Route is too short");
    const cuts=[0,2.5];
    for (let s=10.5;s<total-2.65;s+=8) cuts.push(s);
    if (cuts.at(-1)<total-2.65-1e-6) cuts.push(total-2.65);
    cuts.push(total);
    const sections=[];
    for (let i=1;i<cuts.length;i++) {
      const start=cuts[i-1], end=cuts[i];
      const values=[T.atDistance(whole,start),...samples.filter(f=>f.s>start+1e-8 && f.s<end-1e-8),T.atDistance(whole,end)]
        .map(f=>({...f,p:f.p.slice(),t:f.t.slice(),n:f.n.slice(),b:f.b.slice(),s:f.s-start}));
      const first=values[0], last=values.at(-1), turn=first.t[0]*last.t[2]-first.t[2]*last.t[0];
      const type=i===1 ? "launch" : i===cuts.length-1 ? "finish" : Math.abs(turn)>0.03 ? (turn>0 ? "right" : "left") : "straight";
      sections.push({type,samples:values,decks:[values],renderDecks:[renderPath(values)],length:end-start,startDistance:start,
        end:{p:last.p.slice(),yaw:Math.atan2(last.t[2],last.t[0])}});
    }
    const launch=T.atDistance(sections[0],1.86), finish=T.atDistance(sections.at(-1),1.22);
    const halfway=(1.86+sections.at(-1).startDistance+1.22)/2;
    const splitSection=sections[T.sectionIndexAt(sections,halfway)];
    const split=splitSection.split=T.atDistance(splitSection,halfway-splitSection.startDistance);
    const landmarks=[T.point(launch,0,1.62),T.point(finish,0,2.4),
      ...[-1,1].map(side=>T.point(split,0,1.15,side*1.12))];
    const points=[...landmarks];
    for (const f of samples) for (const side of [-1,1]) points.push(T.point(f,0,0.65,side*1.12));
    const bounds=M.bounds(points); bounds.min[1]=0;
    return {sections,launch,finish,split,length:total,peak:ELEVATION,bounds,landmarks,district:true,path:renderPath(samples)};
  }
  function route(id, data = DATA) {
    const definition=id===COLLECTION.id ? COLLECTION : ROUTES.find(r=>r.id===id);
    if (!definition) throw new RangeError("Unknown district route");
    const source=routeLine(definition,data);
    const points=source.points.map(p=>{const v=toWorld(p,data.groundDatum,data);v[1]=0;return v;});
    const course=courseFromPath(roundedPath(points));
    if (definition.collection) {
      course.collection=true;
      for (const section of course.sections) section.collection=true;
    }
    const checkpoints=definition.stops.map((stop,index) => {
      let anchor;
      if (stop.landmark) {
        const location=data.landmarks.find(item=>item.id===stop.landmark);
        if (location.lonLat) {
          const [east,north]=localMetres(...location.lonLat);
          anchor=[east/data.metresPerUnit,0,-north/data.metresPerUnit];
        } else anchor=toWorld(location.xy,data.groundDatum,data);
      } else if (stop.building) {
        const building=data.buildings.find(b=>b.id===stop.building);
        anchor=toWorld(footprintCentre(building.rings[0]),data.groundDatum,data);
      } else anchor=toWorld(source.junctions[stop.junction],data.groundDatum,data);
      const s=distanceOnPath(course.path,anchor), section=course.sections[T.sectionIndexAt(course.sections,s)];
      const frame=T.atDistance(section,s-section.startDistance);
      const gate={...stop,index,frame,metres:s*data.metresPerUnit};
      if (definition.collection) {
        gate.anchor=anchor;
        gate.side=M.dot(M.sub(anchor,frame.p),frame.b)>=0 ? 1 : -1;
        gate.platform=[];
        for (let offset=-8; offset<=8; offset+=2) {
          const along=s+offset/data.metresPerUnit, part=course.sections[T.sectionIndexAt(course.sections,along)];
          gate.platform.push({offset,frame:T.atDistance(part,along-part.startDistance)});
        }
        (section.collectionBays ||= []).push(gate);
      } else (section.postGates ||= []).push(gate);
      course.landmarks.push(T.point(frame,0,2.55));
      return gate;
    });
    return {...definition,sourceIds:source.sourceIds,distanceMetres:source.distanceMetres,
      playableMetres:course.length*data.metresPerUnit,metresPerUnit:data.metresPerUnit,sourcePoints:source.points,checkpoints,course};
  }
  function overviewPoints(district) {
    const {min,max}=district.bounds,points=[];
    for (const x of [min[0],max[0]]) for (const z of [min[2],max[2]]) for (const y of [0,max[1]]) points.push([x,y,z]);
    return points;
  }
  return {DATA,ROUTES,COLLECTION,LOCATION,ELEVATION,ROUND_RADIUS,toWorld,toSurvey,localMetres,distanceOnPath,inside,scene,routeLine,roundedPath,courseFromPath,route,overviewPoints};
});
