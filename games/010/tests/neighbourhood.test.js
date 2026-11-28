'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const map=require('../js/neighbourhood');
const sourceFile=path.resolve(__dirname,'../data/yau-ma-tei-osm.json');
const moduleFile=path.resolve(__dirname,'../js/neighbourhood.js');

function inside(point,polygon) {
  const [x,y]=point;
  let within=false;
  for (let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const [xi,yi]=polygon[i], [xj,yj]=polygon[j];
    if ((yi>y)!==(yj>y) && x<(xj-xi)*(y-yi)/(yj-yi)+xi) within=!within;
  }
  return within;
}

test('the offline browser module and readable OSM excerpt contain the same cited geometry',()=>{
  const raw=JSON.parse(fs.readFileSync(sourceFile,'utf8'));
  assert.deepEqual(map.data,raw);
  const browser=vm.createContext({PocketPlaces:{}});
  const source=fs.readFileSync(moduleFile,'utf8');
  new vm.Script(source,{filename:'js/neighbourhood.js'}).runInContext(browser);
  assert.equal(JSON.stringify(browser.PocketPlaces.neighbourhood.data),JSON.stringify(raw));
  assert.doesNotMatch(source,/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|importScripts)\s*\(/);
  assert.equal(typeof browser.PocketPlaces.neighbourhood.project,'function');
});

test('the excerpt identifies attribution, licence, retrieval date and actual source revisions separately',()=>{
  assert.equal(map.source.attribution,'© OpenStreetMap contributors');
  assert.equal(map.source.copyrightUrl,'https://www.openstreetmap.org/copyright');
  assert.equal(map.source.licenseUrl,'https://opendatacommons.org/licenses/odbl/1-0/');
  assert.equal(map.source.retrieved,'2026-11-26');
  assert.match(map.source.retrievalUrl,/^https:\/\/api\.openstreetmap\.org\/api\/0\.6\/map\?bbox=/);
  assert.match(map.source.officialPlanUrl,/www\.amo\.gov\.hk.*plan_126\.pdf$/);
  for (const feature of [...map.data.ways,...map.data.nodes]) {
    assert.ok(Number.isInteger(feature.id) && feature.id>0);
    assert.ok(Number.isInteger(feature.version) && feature.version>0);
    assert.ok(Number.isFinite(Date.parse(feature.timestamp)));
    assert.ok(Date.parse(feature.timestamp)<Date.parse('2026-11-27T00:00:00Z'));
    assert.equal(feature.sourceUrl,'https://www.openstreetmap.org/'+feature.sourceId);
  }
  const temple=map.data.nodes.find(node=>node.id===5507224221);
  assert.equal(temple.timestamp,'2020-03-07T07:05:59Z');
  assert.deepEqual(temple.coordinate,[114.1706942,22.3099136]);
  assert.notEqual(temple.timestamp.slice(0,10),map.source.retrieved);
});

test('all five streets retain source node geometry and Temple Street stays split around the garden',()=>{
  assert.deepEqual(map.streets.map(street=>street.chinese),['廟街','上海街','眾坊街','街市街','彌敦道']);
  const records=new Map(map.data.ways.map(way=>[way.id,way]));
  for (const street of map.streets) {
    assert.equal(street.paths.length,street.wayIds.length);
    street.paths.forEach((line,i)=>{
      const original=records.get(street.wayIds[i]);
      assert.ok(original,'a rendered path must have a cited OSM way');
      assert.equal(original.name,street.name);
      assert.deepEqual(line,original.coordinates);
      assert.equal(original.nodeIds.length,line.length);
      assert.ok(line.length>=2);
    });
  }
  const templeStreet=map.streets.find(street=>street.id==='temple-street');
  assert.deepEqual(templeStreet.wayIds,[101166569,149555160]);
  assert.ok(templeStreet.paths[0].every(([,latitude])=>latitude>=22.3101776));
  assert.ok(templeStreet.paths[1].every(([,latitude])=>latitude<=22.3096132));
  assert.ok(map.distance(templeStreet.paths[0][0],templeStreet.paths[1].at(-1))>60);
});

test('clickable junctions use actual shared way nodes and the garden marker is an explicitly derived centroid',()=>{
  assert.equal(map.places.length,6);
  assert.equal(new Set(map.places.map(place=>place.id)).size,6);
  for (const place of map.places.filter(place=>place.id!=='garden')) {
    const node=map.data.nodes.find(record=>record.sourceId===place.sourceId);
    assert.ok(node); assert.deepEqual(place.coordinate,node.coordinate);
    if (place.id.startsWith('public-') || place.id==='market-temple') {
      const roads=map.data.ways.filter(way=>way.nodeIds.includes(node.id));
      assert.ok(new Set(roads.map(way=>way.name)).size>=2,'junction belongs to two named streets');
    }
  }
  const marketNathan=map.places.find(place=>place.id==='market-nathan');
  assert.equal(marketNathan.sourceId,'node/6550976193');
  assert.deepEqual(marketNathan.coordinate,[114.1710694,22.3096727]);
  assert.match(marketNathan.description,/西側行人道/);
  const garden=map.places.find(place=>place.id==='garden');
  const boundary=map.features.find(feature=>feature.id==='garden-area');
  assert.equal(garden.sourceId,boundary.osmId);
  assert.match(garden.locationKind,/computed.*centroid.*not an OSM node/);
  assert.equal(inside(garden.coordinate,boundary.coordinates),true);
  for (const feature of map.features) {
    assert.equal(feature.type,'Polygon');
    assert.deepEqual(feature.coordinates[0],feature.coordinates.at(-1));
    const record=map.data.ways.find(way=>way.sourceId===feature.osmId);
    assert.deepEqual(feature.coordinates,record.coordinates);
  }
});

test('the 300-metre frame is north-up, puts the garden west of the temple and contains all six markers',()=>{
  assert.equal(map.bounds.maxX-map.bounds.minX,300);
  assert.equal(map.bounds.maxY-map.bounds.minY,300);
  const origin=map.project(map.origin);
  assert.equal(Math.abs(origin[0])+Math.abs(origin[1]),0);
  assert.ok(map.project([map.origin[0]+.0001,map.origin[1]])[0]>0);
  assert.ok(map.project([map.origin[0],map.origin[1]+.0001])[1]<0);
  assert.ok(map.project(map.places.find(place=>place.id==='garden').coordinate)[0]<0);
  for (const place of map.places) {
    const [x,y]=map.project(place.coordinate);
    assert.ok(x>=map.bounds.minX && x<=map.bounds.maxX);
    assert.ok(y>=map.bounds.minY && y<=map.bounds.maxY);
  }
  const publicSquare=map.project(map.places.find(place=>place.id==='public-temple').coordinate);
  const market=map.project(map.places.find(place=>place.id==='market-temple').coordinate);
  assert.ok(publicSquare[1]<0 && market[1]>0,'Public Square is north and Market Street south of the temple');
});

test('distances are approximate direct metres, are symmetric and handle very short and antipodal pairs',()=>{
  const temple=map.places.find(place=>place.id==='temple').coordinate;
  const garden=map.places.find(place=>place.id==='garden').coordinate;
  const before=temple.slice();
  assert.equal(map.distance(temple,temple),0);
  assert.equal(map.distance(temple,garden),map.distance(garden,temple));
  assert.ok(map.distance(temple,garden)>35 && map.distance(temple,garden)<50);
  assert.ok(Math.abs(map.distance([0,0],[0,1])-111194.93)<.1);
  assert.ok(Math.abs(map.distance([0,0],[180,0])-20015086.8)<.1);
  assert.ok(map.distance(temple,[temple[0]+1e-9,temple[1]])>0);
  assert.deepEqual(temple,before);
});

test('invalid geographic inputs are rejected rather than rendering misleading coordinates',()=>{
  for (const value of [null,{},[],[114],[114,22,3],[NaN,22],[114,Infinity],[181,22],[114,91],['114',22]]) {
    assert.throws(()=>map.project(value),RangeError);
    assert.throws(()=>map.distance(value,map.origin),RangeError);
    assert.throws(()=>map.distance(map.origin,value),RangeError);
  }
});
