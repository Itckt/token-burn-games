'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const D=require('../minibus/district.js'), W=require('../minibus/world.js');
const {MAT,STRIDE}=require('../src/mesh.js'), {firstHit}=require('./support/sightline.js');
const root=path.resolve(__dirname,'..'), context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'data/osm-kowloon-tong.js'),'utf8'),context);
const raw=JSON.parse(JSON.stringify(context.window.OSM_KOWLOON_TONG));
const district=D.create(raw), world=W.create(district), {route}=district;

test('the district uses the supplied metre grid and round-trips its station datum and route coordinates',()=>{
  const anchor=raw.rail.find(r=>r.kind==='station').pts[0];
  assert.deepEqual(district.geo.local(anchor),[0,0]);
  const zero=district.geo.project(raw.origin.lat,raw.origin.lon);
  assert.deepEqual(zero,[-anchor[0],-anchor[1]]);
  const {lat,lon}=district.geo.geographic(route.points[0].p);
  assert.ok(Math.abs(lat-22.3369)<.0002 && Math.abs(lon-114.1764)<.0002);
  assert.ok(D.distance(district.geo.project(lat,lon),route.points[0].p)<1e-7);
  const north=district.geo.project(lat+.001,lon), east=district.geo.project(lat,lon+.001);
  assert.ok(Math.abs(north[1]-route.points[0].p[1]+111.195)<.002);
  assert.ok(east[0]-route.points[0].p[0]>102 && east[0]-route.points[0].p[0]<104);
});

test('simplified streets keep source endpoints, bends and lane widths, with no collapsed lines drawn',()=>{
  assert.equal(raw.roads.length,1221);
  const lines=raw.roads.filter(r=>r.pts.some(p=>D.distance(p,r.pts[0])>.02));
  assert.equal(district.roads.length,lines.length);
  let count=0;
  lines.forEach((source,i)=>{
    const road=district.roads[i];
    assert.deepEqual(road.pts[0],district.geo.local(source.pts[0]));
    assert.deepEqual(road.pts.at(-1),district.geo.local(source.pts.at(-1)));
    assert.ok(road.pts.length>=2 && road.width>0);
    count+=road.pts.length;
  });
  assert.ok(count<lines.reduce((n,r)=>n+r.pts.length,0));
  const three=district.roads.find(r=>r.lanes==='3');
  assert.ok(Math.abs(three.width-9.9)<1e-6);
  assert.ok(district.rail.some(r=>r.name==='港鐵東鐵綫' && r.pts.length>1));
});

test('four ordered bays follow connected mapped roads at full scale, with room to retry each approach',()=>{
  const streets=[...new Set(route.points.map(item=>item.road.name_en))];
  assert.deepEqual(streets,['Kent Road','Cornwall Street','Waterloo Road','Junction Road','Broadcast Drive']);
  assert.deepEqual(route.stops.map(s=>s.en),['Somerset Road','Cornwall St Playground','Shaw Tower','Broadcasting House']);
  assert.ok(route.stops[3].at>1550 && route.stops[3].at<1600);
  let previous=0;
  for (const stop of route.stops) {
    const p=D.sample(route,stop.at);
    assert.equal(p.road.name_en,stop.street);
    assert.ok(stop.at-previous>80 && route.length-stop.at>12);
    assert.ok(D.distance([p.x,p.z],stop.anchor)<75);
    previous=stop.at;
  }
  for (let i=1;i<route.points.length;i++) {
    const a=route.points[i-1],b=route.points[i];
    assert.ok(b.at>a.at);assert.ok(Math.abs(b.at-a.at-D.distance(a.p,b.p))<1e-8);
  }
  // Compare the playable left lane against independent raw OSM segments.
  for (let at=0;at<route.length;at+=5) {
    const p=D.sample(route,at), pos=[p.x,p.z];
    const lines=raw.roads.filter(r=>r.name_en===p.road.name_en);
    let closest=Infinity;
    for (const r of lines) for (let i=1;i<r.pts.length;i++) {
      const a=district.geo.local(r.pts[i-1]), b=district.geo.local(r.pts[i]);
      closest=Math.min(closest,D.distance(pos,D.between(a,b,D.fraction(pos,a,b))));
    }
    assert.ok(closest<=p.road.width/2+2.5,p.road.name_en+' at '+at+' m');
  }
});

test('every collapsed outline gets an estimated street-facing solid and every supplied height survives',()=>{
  assert.equal(raw.buildings.length,769);
  assert.equal(district.blocks.length,raw.buildings.length);
  assert.equal(raw.buildings.filter(b=>b.h>0).length,404);
  district.blocks.forEach((b,i)=>{
    assert.equal(new Set(raw.buildings[i].pts.map(p=>p.join(','))).size,1);
    assert.equal(b.estimated,true);assert.ok(W.ringArea(b.ring)>10);
    assert.ok(Number.isFinite(b.h) && b.h>0);
    if (raw.buildings[i].h) assert.equal(b.h,raw.buildings[i].h);
  });
  const tower=district.blocks.find(b=>b.source.name_en==='Tak Yin House');
  assert.equal(tower.h,128);
  const hit=firstHit(world,[tower.x,145,tower.z],[tower.x,0,tower.z]);
  assert.ok(Math.abs(145*(1-hit.t)-128)<.001,'the tagged roof exists in the mesh');
  assert.ok(world.signs.some(s=>s.words.includes('Broadcasting House')));
  assert.ok(world.signs.some(s=>s.style==='street' && s.words.includes('窩打老道|Waterloo Road')));
});

test('a usable concave source footprint retains its corners, height and open notch',()=>{
  const pts=[[400,400],[410,400],[410,403],[403,403],[403,410],[400,410],[400,400]];
  const d=D.create({...raw,buildings:[...raw.buildings,{pts,h:17}]});
  const scene=W.create(d), b=d.blocks.at(-1);
  assert.equal(b.estimated,false); assert.deepEqual(b.ring,pts.slice(0,-1).map(d.geo.local));
  for (const [point,expected] of [[[402,407],17],[[407,407],0]]) {
    const [x,z]=d.geo.local(point),hit=firstHit(scene,[x,24,z],[x,0,z]);
    assert.ok(Math.abs(24*(1-hit.t)-expected)<1e-5);
  }
});

test('the prepared district fits its triangle budget and the bus and chase camera clear the street geometry',()=>{
  const triangles=world.vertices.length/(STRIDE*3);
  assert.ok(triangles>10000 && triangles<50000);
  assert.ok(world.models.reduce((n,v)=>n+v.length/(STRIDE*3),0)<1500);
  assert.ok(world.vertices.every(Number.isFinite));
  assert.ok(world.vertices.some((v,i)=>i%STRIDE===9 && v===MAT.brick));
  const start=D.sample(route,0), c=Math.cos(start.yaw), s=Math.sin(start.yaw);
  const intro=[start.x-6.3*c+7.8*s,3.6,start.z-6.3*s-7.8*c];
  assert.equal(firstHit(world,intro,[start.x,1.7,start.z],1).material,null);
  for (let at=0;at<=route.stops.at(-1).at;at+=5) {
    const p=D.sample(route,at), b=D.sample(route,at-9), a=D.sample(route,at-2.3), f=D.sample(route,at+2.3);
    const yaw=Math.atan2(f.x-a.x,a.z-f.z), c=Math.cos(yaw), s=Math.sin(yaw), extra=Math.max(0,9-at);
    const eye=[b.x-extra*s+.38*c,4.6,b.z+extra*c+.38*s];
    assert.equal(firstHit(world,eye,[p.x,1.6,p.z],1).material,null,'camera at '+at+' m');
    assert.equal(firstHit(world,[p.x-1.07*c,1.3,p.z-1.07*s],[p.x+1.07*c,1.3,p.z+1.07*s],1).material,null,'bus at '+at+' m');
  }
});
