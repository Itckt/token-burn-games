'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const G=require('../js/hk-geography.js');
const data=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'../data',name),'utf8'));
const source=data('hk-roads-source.geojson');
const features=new Map(source.features.map(feature=>[feature.id,feature]));
const metadata=data('hk-geography-sources.json');
const close=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<=tolerance,a+' vs '+b);

function pointSegmentDistance(coord,a,b) {
  const p=G.project(coord),u=G.project(a),v=G.project(b);
  const dx=v[0]-u[0],dy=v[1]-u[1];
  const t=dx || dy ? Math.max(0,Math.min(1,((p[0]-u[0])*dx+(p[1]-u[1])*dy)/(dx*dx+dy*dy))) : 0;
  return Math.hypot(p[0]-u[0]-t*dx,p[1]-u[1]-t*dy);
}
function toSegments(points) {return points.slice(1).map((point,i)=>[points[i],point]);}
function nearest(coord,segments) {
  let result=Infinity;
  for(const [a,b] of segments) result=Math.min(result,pointSegmentDistance(coord,a,b));
  return result;
}
function haversine(a,b) {
  const rad=Math.PI/180,lat1=a[1]*rad,lat2=b[1]*rad;
  const h=Math.sin((lat2-lat1)/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin((b[0]-a[0])*rad/2)**2;
  return 2*6371008.8*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
}

test('five contiguous tour legs end on real district junctions and keep along-road lengths distinct from straight-line distance',()=>{
  assert.deepEqual(G.stops.map(stop=>stop.id),['kowloon-tong','prince-edward','mong-kok','sham-shui-po','tsuen-wan']);
  assert.equal(G.routes.length,5);
  let previous=G.start.coord,total=0;
  G.routes.forEach((route,i)=>{
    assert.deepEqual(route.points[0],previous);
    assert.deepEqual(route.points.at(-1),G.stops[i].coord);
    assert.equal(route.toId,G.stops[i].id);
    assert.ok(route.points.length>2);
    const independent=toSegments(route.points).reduce((sum,[a,b])=>sum+haversine(a,b),0);
    assert.ok(Math.abs(route.lengthM-independent)/independent<0.004);
    assert.ok(route.lengthM>=haversine(route.points[0],route.points.at(-1))*0.996);
    assert.equal(route.cumulativeM.length,route.points.length);
    route.cumulativeM.forEach((value,j)=>assert.ok(j===0 ? value===0 : value>route.cumulativeM[j-1]));
    close(route.cumulativeM.at(-1),route.lengthM);
    total+=route.lengthM;previous=route.points.at(-1);
  });
  assert.ok(total>14000 && total<15000);
  assert.ok(G.routes[4].lengthM>1.3*haversine(G.stops[3].coord,G.stops[4].coord));
  assert.match(G.source.purpose,/唔係.*導航/);
});

test('every tour edge is actually traced on the retained official source geometry, including shared endpoint snapping',()=>{
  for(const route of G.routes) {
    const sourceSegments=route.sourceIds.flatMap(id=>{
      assert.ok(features.has(id),'Missing source road '+id);
      return toSegments(features.get(id).geometry.coordinates);
    });
    for(const [a,b] of toSegments(route.points)) {
      for(const fraction of [0,0.25,0.5,0.75,1]) {
        const sample=[a[0]+fraction*(b[0]-a[0]),a[1]+fraction*(b[1]-a[1])];
        assert.ok(nearest(sample,sourceSegments)<=0.11,'Off-centreline shortcut in '+route.id);
      }
    }
  }
});

test('context street simplification preserves original names, ends and the documented 1.5 metre tolerance',()=>{
  assert.ok(G.roads.length>100);
  for(const road of G.roads) {
    const feature=features.get(road.id);
    assert.ok(feature);
    assert.equal(road.nameEN,feature.properties.ENGLISHSTREETNAME || '');
    assert.equal(road.nameZH,feature.properties.CHINESESTREETNAME || '');
    assert.ok(G.distance(road.points[0],feature.geometry.coordinates[0])<0.02);
    assert.ok(G.distance(road.points.at(-1),feature.geometry.coordinates.at(-1))<0.02);
    const simplified=toSegments(road.points);
    for(const original of feature.geometry.coordinates) {
      assert.ok(nearest(original,simplified)<=1.52,'Road '+road.id+' exceeds simplification tolerance');
    }
  }
  for(const name of ['WATERLOO ROAD','RENFREW ROAD','FLOWER MARKET ROAD','TONG MI ROAD','BERWICK STREET','KWU UK LANE']) {
    assert.ok(G.roads.some(road=>road.nameEN===name),name);
  }
});

test('projection uses longitude/latitude in their correct order and maps geographic north above south',()=>{
  close(G.project(G.origin)[0],0);close(G.project(G.origin)[1],0);
  const east=[G.origin[0]+0.01,G.origin[1]],north=[G.origin[0],G.origin[1]+0.01];
  assert.ok(G.project(east)[0]>1000 && G.project(east)[0]<1040);
  close(G.project(east)[1],0);
  assert.ok(G.project(north)[1]>1100 && G.project(north)[1]<1120);
  close(G.project(north)[0],0);
  for(const stop of G.stops) {
    const recovered=G.unproject(G.project(stop.coord));
    close(recovered[0],stop.coord[0],1e-12);close(recovered[1],stop.coord[1],1e-12);
  }
  const box=G.bounds([G.origin,east,north]),fit=G.fitBounds(box,640,420,30);
  assert.ok(fit.map(north)[1]<fit.map(G.origin)[1]);
  assert.ok(fit.map(east)[0]>fit.map(G.origin)[0]);
  for(const coord of [G.origin,east,north]) {
    const [x,y]=fit.map(coord);assert.ok(x>=29.999 && x<=610.001 && y>=29.999 && y<=390.001);
  }
  assert.throws(()=>G.project([22.35,114.15]),TypeError);
  assert.throws(()=>G.project([NaN,22.35]),TypeError);
  assert.throws(()=>G.fitBounds(box,40,40,30),RangeError);
  const singleton=G.fitBounds(G.bounds([G.origin]),100,100,10);
  assert.deepEqual(singleton.map(G.origin),[50,50]);
});

test('constant-distance route samples advance monotonically without leaving the selected road segments',()=>{
  G.routes.forEach((route,index)=>{
    assert.deepEqual(G.sampleRoute(index,0).coord,route.points[0]);
    assert.deepEqual(G.sampleRoute(index,1).coord,route.points.at(-1));
    let previous=G.sampleRoute(index,0);
    for(let step=1;step<=100;step++) {
      const sample=G.sampleRoute(index,step/100);
      assert.ok(sample.distanceM>previous.distanceM);
      close(sample.distanceM+sample.remainingM,route.lengthM,1e-6);
      assert.ok(sample.heading>=0 && sample.heading<360);
      assert.ok(G.distance(sample.coord,previous.coord)<=sample.distanceM-previous.distanceM+1e-6);
      assert.ok(pointSegmentDistance(sample.coord,route.points[sample.segmentIndex],route.points[sample.segmentIndex+1])<1e-6);
      previous=sample;
    }
    assert.deepEqual(G.sampleRoute(index,-1).coord,route.points[0]);
    assert.deepEqual(G.sampleRoute(index,2).coord,route.points.at(-1));
  });
  assert.throws(()=>G.sampleRoute(-1,0),RangeError);
  assert.throws(()=>G.sampleRoute(5,0),RangeError);
});

test('heritage outlines retain official identities and distinguish site boundaries from actual entrance or walking routes',()=>{
  const raw=data('hk-landmarks-source.geojson').features;
  assert.deepEqual(G.polygons.map(p=>p.id),['lui-seng-chun','mei-ho-house','sam-tung-uk']);
  for(const polygon of G.polygons) {
    const feature=raw.find(f=>f.properties.OBJECTID===polygon.sourceId && f.sourceDataset===polygon.sourceDataset);
    assert.ok(feature);
    assert.equal(feature.properties.FILE_REF,polygon.fileRef);
    assert.deepEqual(polygon.outline[0],polygon.outline.at(-1));
    const simplified=toSegments(polygon.outline);
    for(const point of feature.geometry.coordinates[0]) assert.ok(nearest(point,simplified)<=0.52);
    assert.match(polygon.linkLabel,/唔係已核實步行路徑/);
    assert.match(polygon.positionMeaning,/not an entrance/);
  }
  assert.match(G.polygons.find(p=>p.id==='sam-tung-uk').outlineMeaning,/唔代表單一建築屋頂/);
  assert.match(G.polygons.find(p=>p.id==='mei-ho-house').outlineMeaning,/H形/);
});

test('the offline snapshot keeps exact source files, ownership acknowledgement and immutable browser data without network APIs',()=>{
  for(const [name,expected] of Object.entries(metadata.sha256)) {
    const bytes=fs.readFileSync(path.join(__dirname,'../data',name));
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),expected);
  }
  assert.equal(metadata.roadDatasetRevision,'2026-11-10');
  assert.equal(metadata.roadFeatureCount,G.roads.length);
  assert.match(G.source.attribution,/香港特別行政區政府/);
  assert.match(G.source.attribution,/知識產權/);
  assert.ok(Object.isFrozen(G.routes) && Object.isFrozen(G.roads) && Object.isFrozen(G.routes[0].points[0]));
  const code=fs.readFileSync(path.join(__dirname,'../js/hk-geography.js'),'utf8'),context=vm.createContext({});
  vm.runInContext(code,context);
  assert.equal(context.CupGeography.routes.length,5);
  assert.equal(context.CupGeography.roads.length,G.roads.length);
  assert.doesNotMatch(code,/\b(?:fetch|XMLHttpRequest|importScripts)\s*\(/);
});
