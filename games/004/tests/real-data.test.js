'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const Data = require('../js/real-data.js');

function near(a,b,tolerance=1e-8) { assert.ok(Math.abs(a-b)<tolerance, `${a} differs from ${b}`); }
function inPolygon(point, ring) {
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[i], b=ring[j];
    if((a[1]>point[1])!==(b[1]>point[1]) &&
      point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
  }
  return inside;
}
function onLand(point) { return Data.land.some(p=>inPolygon(point,p.points)); }
function area(ring) { return ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length];return s+p[0]*q[1]-q[0]*p[1];},0)/2; }

test('real map projection preserves metric scale, geographic orientation and inverse coordinates', () => {
  assert.equal(Data.scale,0.1);
  assert.equal(Data.metresPerUnit,10);
  const [x,z]=Data.project(114.1665,22.289);
  near(x,0);near(z,0);
  // Independently computed WGS84 degree lengths around latitude 22.289 degrees.
  const east=Data.project(114.1665+1000/103051.614,22.289);
  const north=Data.project(114.1665,22.289+1000/110734.193);
  near(east[0],100,0.02);near(east[1],0);
  near(north[1],-100,0.02);near(north[0],0);
  for(const coord of [[114.15,22.278],[114.18,22.3],[114.168635,22.293762]]) {
    const original=Data.inverse(...Data.project(...coord));
    near(original[0],coord[0],1e-12);near(original[1],coord[1],1e-12);
  }
  assert.throws(()=>Data.project(NaN,22.29),/finite/);
  assert.throws(()=>Data.inverse(2,Infinity),/finite/);
});

test('named road geometry retains identifiable government source coordinates and source ids', () => {
  const required=['Connaught Road Central','Man Yiu Street','Man Kwong Street','Pedder Street',
    'Lung Wo Road','Salisbury Road','Canton Road','Nathan Road','Chatham Road South'];
  for(const name of required) assert.ok(Data.roads.some(r=>r.name===name), name);
  const nathan=Data.roads.find(r=>r.sourceId===1810269353);
  const connaught=Data.roads.find(r=>r.sourceId===1810271140);
  assert.deepEqual(nathan.lonLat[0],[114.172148,22.297676]);
  assert.deepEqual(nathan.lonLat.at(-1),[114.172112,22.298149]);
  assert.deepEqual(connaught.lonLat[0],[114.157125,22.284112]);
  assert.deepEqual(connaught.lonLat.at(-1),[114.158381,22.282818]);
  assert.equal(nathan.zh,'彌敦道');
  assert.equal(new Set(Data.roads.map(r=>r.id)).size,Data.roads.length);
  for(const road of Data.roads) for(let i=0;i<road.points.length;i++) {
    const ll=Data.inverse(...road.points[i]);
    near(ll[0],road.lonLat[i][0]);near(ll[1],road.lonLat[i][1]);
  }
});

test('map feature bounds and closed land polygons keep Hong Kong Island, Kowloon and harbour distinct', () => {
  for(const list of [Data.roads,Data.coasts,Data.land]) for(const feature of list) {
    assert.ok(feature.points.length>=2,feature.id);
    for(const [x,z] of feature.points) {
      assert.ok(Number.isFinite(x)&&Number.isFinite(z),feature.id);
      assert.ok(x>=Data.bounds.minX-1e-7&&x<=Data.bounds.maxX+1e-7,feature.id);
      assert.ok(z>=Data.bounds.minZ-1e-7&&z<=Data.bounds.maxZ+1e-7,feature.id);
    }
  }
  for(const polygon of Data.land) {
    assert.deepEqual(polygon.points[0],polygon.points.at(-1),polygon.id);
    assert.ok(area(polygon.points)>0,polygon.id+' must have consistent positive x/z winding');
  }
  assert.equal(onLand(Data.project(114.1595,22.2845)),true,'Central belongs to the south shore');
  assert.equal(onLand(Data.project(114.172,22.296)),true,'Tsim Sha Tsui belongs to the north shore');
  assert.equal(onLand(Data.project(114.1665,22.289)),false,'the harbour must remain water');
  const south=Data.coasts.find(c=>c.id==='south'),north=Data.coasts.find(c=>c.id==='north');
  assert.ok(south.sourceIds.includes(648547)&&north.sourceIds.includes(646247));
  assert.ok(south.lonLat.some(p=>p[0]===114.161215&&p[1]===22.287448),'preserve Central pier coastline vertex');
  assert.ok(north.lonLat.some(p=>p[0]===114.168438&&p[1]===22.293918),'preserve Tsim Sha Tsui pier coastline vertex');
  assert.notDeepEqual(south.points[0],south.points.at(-1),'coastline must not include an artificial land closure');
});

test('ferry retains the official terminal positions and its illustrative approach stays over water', () => {
  assert.deepEqual(Data.ferry.centralLonLat,[114.161145,22.286943]);
  assert.deepEqual(Data.ferry.tstLonLat,[114.168635,22.293762]);
  const distance=Math.hypot(Data.ferry.central[0]-Data.ferry.tst[0],Data.ferry.central[1]-Data.ferry.tst[1])*10;
  assert.ok(distance>1050&&distance<1110,'verified piers should be about 1.08 km apart');
  assert.ok(Data.ferry.central[1]>0&&Data.ferry.tst[1]<0,'piers must be on opposite sides of the harbour');
  assert.equal(Data.ferry.centralStopId,101339);assert.equal(Data.ferry.tstStopId,101119);
  assert.match(Data.ferry.routeAccuracy,/Illustrative.*not a GPS\/AIS/);
  for(let j=1;j<Data.ferry.route.length;j++) for(let n=0;n<=100;n++) {
    const a=Data.ferry.route[j-1],b=Data.ferry.route[j],t=n/100;
    assert.equal(onLand([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]),false,`vessel approach ${j}:${n} crosses land`);
  }
  for(const [p,berth] of [[Data.ferry.central,Data.ferry.route[0]],[Data.ferry.tst,Data.ferry.route.at(-1)]]) {
    assert.ok(Math.hypot(p[0]-berth[0],p[1]-berth[1])*10<100,'berth should stay near its actual terminal');
  }
});

test('landmark anchors occupy the correct banks and keep surveyed scale separate from approximate models', () => {
  const expected={ifc2:'south',boc:'south',wheel:'south',clock:'north',culturalCentre:'north',spaceMuseum:'north'};
  assert.equal(Data.landmarks.length,6);
  for(const landmark of Data.landmarks) {
    assert.ok(inPolygon([landmark.x,landmark.z],Data.land.find(p=>p.id===expected[landmark.id]).points),landmark.id);
    assert.match(landmark.source,/https:\/\/www\.wikidata\.org\/wiki\/Q\d+/);
    assert.match(landmark.positionAccuracy,/approximate.*not a surveyed footprint/);
    assert.equal(landmark.license,'CC0');
  }
  const get=id=>Data.landmarks.find(l=>l.id===id);
  near(get('wheel').lat,22.2853);near(get('clock').lon,114.16955);
  assert.equal(get('boc').bodyHeightMetres,315);near(get('boc').height,36.74);
  assert.equal(get('clock').bodyHeightMetres,44);near(get('clock').height,5.1);
  assert.equal(get('ifc2').heightMetres,420);assert.equal(get('wheel').heightMetres,60);
  assert.equal(get('spaceMuseum').heightMetres,undefined,'the 23 m inner screen is not an exterior building height');
  assert.match(get('spaceMuseum').dimensionAccuracy,/approximation/);
});

test('the embedded dataset works as an offline classic script and retains reusable source provenance', () => {
  const sandbox={fetch(){assert.fail('geography must not fetch at runtime');}};
  vm.runInNewContext(readFileSync(require.resolve('../js/real-data.js'),'utf8'),sandbox);
  assert.equal(sandbox.HarbourRealData.roads.length,Data.roads.length);
  assert.equal(sandbox.HarbourRealData.landmarks.length,6);
  assert.match(Data.attribution,/地政總署.*運輸署.*CSDI.*Wikidata/);
  for(const source of Object.values(Data.sources)) {
    assert.match(source.url,/^https:\/\//);assert.match(source.license,/^https:\/\//);
    assert.equal(source.retrieved,'2026-11-26');assert.ok(source.basis.length>20);
  }
  assert.match(Data.sources.coast.basis,/1:50000/);
  assert.match(Data.sources.coast.basis,/close along clip rectangle/);
});
