'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const P = require('../js/place');
const A = require('../js/arena');
const M = require('../js/math');
const {Builder, STRIDE} = require('../js/mesh');
const source = require('../data/osm-hkbu-selected.json');

function near(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);
}
function nearPoint(actual, expected, tolerance) {
  assert.equal(actual.length, expected.length);
  actual.forEach((value, index) => near(value, expected[index], tolerance));
}
const record = id => source.features.find(feature => feature.id === id);

test('WGS84 projection preserves east, north and the declared metric scale', () => {
  assert.deepEqual(P.ORIGIN, [114.18145, 22.33915]);
  nearPoint(P.project(...P.ORIGIN), [0, 0]);
  assert.equal(P.METERS_PER_UNIT, 20);
  assert.equal(P.GROUND_Y, -7);
  assert.ok(P.project(P.ORIGIN[0] + .001, P.ORIGIN[1])[0] > 0);
  assert.ok(P.project(P.ORIGIN[0], P.ORIGIN[1] + .001)[1] < 0);
  for (const coordinates of [[114.1792889,22.3415577],[114.1821938,22.3385971],[114.1842,22.3363]]) {
    nearPoint(P.unproject(...P.project(...coordinates)), coordinates, 1e-12);
  }
  near(P.distanceMeters([0,0],[3,4]), 100);
  near(P.distanceMeters({x:0,z:0},{x:3,z:4}), 100);
  near((P.bounds.maxX-P.bounds.minX)*20, 607.493427161, 1e-5);
  near((P.bounds.maxZ-P.bounds.minZ)*20, 634.521097521, 1e-5);
});

test('mapped buildings retain source vertices, IDs, versions and timestamps', () => {
  for (const building of P.BUILDINGS) {
    const original = record(building.source.id);
    assert.ok(original, building.id);
    assert.deepEqual(building.outline, P.cleanOutline(original.coordinates.map(p=>P.project(...p))));
    assert.equal(building.source.version, original.version);
    assert.equal(building.source.timestamp, original.timestamp);
    assert.equal(building.source.url, 'https://www.openstreetmap.org/way/'+original.id);
    assert.match(building.heightSource, /Illustrative|unverified/);
    assert.ok(building.height > 0 && Number.isFinite(building.height));
  }
  assert.ok(P.BUILDINGS.length >= 100);
  assert.ok(P.BUILDINGS.some(b=>b.source.id===448704025 && b.district==='context'));
  const tower = P.BUILDINGS.find(b=>b.source.id===236995986);
  near(tower.height*20, 8*3.4);
  assert.equal(tower.ref, 'SWT');
});

test('official current campus labels override outdated or mistaken map tags', () => {
  const wys = P.BUILDINGS.find(b=>b.source.id===294536429);
  assert.equal(wys.en, 'Dr Wu Yee Sun Building');
  assert.equal(wys.ref, 'WYS');
  assert.equal(P.BUILDINGS.find(b=>b.source.id===493843925).en, 'Oen Hall Building (East Wing)');
  assert.equal(P.BUILDINGS.find(b=>b.source.id===293754623).ref, 'WHS');
  for (const landmark of P.LANDMARKS) {
    assert.ok(landmark.sourceIds.length && landmark.sourceURL.startsWith('https://www.openstreetmap.org/'));
    assert.ok(Number.isFinite(landmark.x) && Number.isFinite(landmark.z) && Number.isFinite(landmark.y));
  }
  const hall=P.LANDMARKS.find(p=>p.id==='academic-community-hall');
  const shaw=P.LANDMARKS.find(p=>p.id==='shaw-tower');
  const sports=P.LANDMARKS.find(p=>p.id==='joint-sports-centre');
  assert.ok(hall.x < shaw.x && hall.z < shaw.z, 'old campus is northwest of Shaw');
  assert.ok(sports.x > shaw.x && sports.z > shaw.z, 'sports ground is southeast of Shaw Tower');
});

test('roads are clipped at the declared boundary without rotating the source alignments', () => {
  for (const road of [...P.ROADS,...P.PATHS,...P.BRIDGES]) {
    assert.ok(road.points.length >= 2);
    assert.ok(road.width > 0 && Number.isFinite(road.lengthMeters));
    for (const [x,z] of road.points) {
      assert.ok(x >= P.bounds.minX-1e-8 && x <= P.bounds.maxX+1e-8, road.id);
      assert.ok(z >= P.bounds.minZ-1e-8 && z <= P.bounds.maxZ+1e-8, road.id);
    }
  }
  const bridge=P.BRIDGES.find(b=>b.source.id===152360107);
  assert.deepEqual(bridge.points, record(152360107).coordinates.map(p=>P.project(...p)));
  assert.match(bridge.heightSource, /Illustrative/);
  const junction=P.LANDMARKS.find(p=>p.id==='renfrew-junction');
  nearPoint([junction.x,junction.z], P.project(114.1818336,22.3391454));
});

test('underground MTR passages and indoor stairs stay in raw provenance but never become visible paths', () => {
  const removed=source.features.filter(feature=>['road','path','bridge'].includes(feature.kind) &&
    (feature.tags.tunnel==='yes' || Number.parseFloat(feature.tags.layer)<0 || feature.tags.indoor==='yes'));
  assert.ok(removed.length >= 5);
  assert.ok(removed.some(feature=>feature.id===1462492669));
  const visible=[...P.ROADS,...P.PATHS,...P.BRIDGES];
  for (const feature of removed) assert.ok(!visible.some(item=>item.source.id===feature.id), String(feature.id));
  assert.ok(P.PATHS.some(item=>item.highway==='steps'), 'outdoor stair alignments remain');
});

test('crossings and athletics track come from explicit source tags and real polygon rings', () => {
  for (const crossing of P.CROSSINGS) {
    const original=record(crossing.source.id);
    assert.equal(original.tags.highway, 'crossing');
    nearPoint([crossing.x,crossing.z], P.project(...original.coordinates));
    if (original.tags.crossing==='unmarked' || original.tags['crossing:markings']==='no') assert.equal(crossing.marked,false);
  }
  const track=P.AREAS.find(a=>a.source.id===176184919), infield=P.AREAS.find(a=>a.source.id===176184921);
  assert.equal(track.kind,'track');
  assert.equal(infield.kind,'infield');
  assert.equal(track.outline.length,26);
  assert.equal(infield.outline.length,40);
  assert.ok(Math.abs(P.area(track.outline)) > Math.abs(P.area(infield.outline)));
  const pitch=P.AREAS.find(a=>a.source.id===176184944);
  const edges=pitch.outline.map((p,i)=>P.distanceMeters(p,pitch.outline[(i+1)%4]));
  near(Math.min(...edges),63.79710635,.0001);
  near(Math.max(...edges),100.52150019,.0001);
});

test('ear clipping fills every real concave footprint with the same area and no outside triangles', () => {
  const concave=[[0,0],[4,0],[4,1],[1,1],[1,4],[0,4]];
  for (const input of [concave,[...concave].reverse(),[...concave,concave[0]],
    ...P.BUILDINGS.map(b=>b.outline),...P.AREAS.map(a=>a.outline)]) {
    const before=JSON.stringify(input),{outline,triangles}=P.triangulate(input);
    assert.equal(JSON.stringify(input),before,'triangulation must not mutate frozen source geometry');
    assert.equal(triangles.length,outline.length-2);
    let total=0;
    for (const triangle of triangles) {
      const points=triangle.map(index=>outline[index]);
      assert.ok(P.area(points)<0, 'roof winding is upward in the Y-up frame');
      total+=Math.abs(P.area(points));
      assert.ok(P.contains([points.reduce((n,p)=>n+p[0],0)/3,points.reduce((n,p)=>n+p[1],0)/3],outline));
    }
    near(total,Math.abs(P.area(outline)),1e-8);
  }
  assert.throws(()=>P.triangulate([[0,0],[1,1],[2,2]]),/Degenerate/);
  assert.throws(()=>P.triangulate([[0],[1,1],[2,0]]),/Invalid/);
});

test('a notched extruded building has outward face normals and the correct enclosed volume', () => {
  const outline=[[0,0],[4,0],[4,1],[1,1],[1,4],[0,4]];
  const data=A.extrudeFootprint(new Builder(),outline,2,5,'#ffffff').finish();
  let volume=0;
  for(let offset=0;offset<data.length;offset+=STRIDE*3) {
    const point=index=>Array.from(data.slice(offset+index*STRIDE,offset+index*STRIDE+3));
    const [a,b,c]=[point(0),point(1),point(2)],cross=M.cross(M.sub(b,a),M.sub(c,a));
    assert.ok(Math.hypot(...cross)>0);
    nearPoint(Array.from(data.slice(offset+3,offset+6)),M.normalize(cross),1e-6);
    volume+=M.dot(a,M.cross(b,c))/6;
  }
  near(volume,7*3);
});

test('district camera frames the full source region with north up at mobile and wide sizes', () => {
  for (const [width,height] of [[320,260],[900,480],[1920,540]]) for (const view of [0,.5,1]) {
    const camera=A.districtCamera(width,height,view);
    assert.ok(camera.eye && camera.target && camera.inverse);
    nearPoint(Array.from(M.multiply(camera.vp,camera.inverse)),Array.from(M.identity()),1e-4);
    for (const building of P.BUILDINGS) for (const [x,z] of building.outline) for (const y of [P.GROUND_Y,P.GROUND_Y+building.height+.027]) {
      const clip=M.transformPoint(camera.vp,[x,y,z]);
      assert.ok(clip.every(value=>Math.abs(value)<1), `clipped ${building.id} at ${width}/${height}/${view}`);
    }
    const origin=M.transformPoint(camera.vp,[0,P.GROUND_Y,0]);
    const north=M.transformPoint(camera.vp,[0,P.GROUND_Y,-1]);
    const east=M.transformPoint(camera.vp,[1,P.GROUND_Y,0]);
    assert.ok(north[1]>origin[1] && east[0]>origin[0]);
    nearPoint(M.groundPoint(camera.inverse,origin[0],origin[1],P.GROUND_Y),[0,P.GROUND_Y,0],3e-5);
  }
});

test('district mesh is finite, reproducible, source-positioned and within the original 70k budget', () => {
  const city=A.city(842),same=A.city(842),alternate=A.city(17),board=A.board();
  assert.equal(city.length%(STRIDE*3),0);
  assert.ok(city.every(Number.isFinite));
  assert.deepEqual(city,same);
  assert.notDeepEqual(city,alternate);
  assert.equal(city.length,alternate.length);
  // Cosmetic seeds can change window tints, never the real district geometry.
  for(let i=0;i<city.length;i+=STRIDE)for(let offset=0;offset<6;offset++)assert.equal(city[i+offset],alternate[i+offset]);
  assert.ok((city.length+board.length)/(STRIDE*3)<70000);
  const vertices=new Set();
  for(let i=0;i<city.length;i+=STRIDE)vertices.add([city[i],city[i+1],city[i+2]].map(n=>n.toFixed(4)).join('/'));
  for(const building of P.BUILDINGS) {
    const [x,z]=building.outline[0],roof=P.GROUND_Y+building.height;
    assert.ok(vertices.has([x,roof,z].map(n=>Math.fround(n).toFixed(4)).join('/')), 'missing real roof '+building.id);
  }
});

test('offline extract is self-contained, carries verifiable hashes and ODbL provenance', () => {
  const directory=path.join(__dirname,'../data'),provenance=JSON.parse(fs.readFileSync(path.join(directory,'provenance.json'),'utf8'));
  const xml=fs.readFileSync(path.join(directory,'osm-hkbu-selected.osm'),'utf8');
  const nodeIds=new Set([...xml.matchAll(/<node id="(\d+)"/g)].map(match=>match[1]));
  for(const match of xml.matchAll(/<nd ref="(\d+)"/g))assert.ok(nodeIds.has(match[1]),'missing source node '+match[1]);
  assert.ok(/<relation id="2352074"/.test(xml), 'source athletics relation is included');
  assert.ok(/copyright="OpenStreetMap(?: and)? contributors"/.test(xml), 'OSM attribution is retained');
  assert.ok(!/\b(?:user|uid|changeset)="/.test(xml), 'irrelevant contributor account metadata is omitted');
  for(const file of provenance.files) {
    const data=fs.readFileSync(path.join(directory,file.name));
    assert.equal(crypto.createHash('sha256').update(data).digest('hex'),file.sha256,file.name);
  }
  const code=fs.readFileSync(path.join(__dirname,'../js/place.js'),'utf8');
  const embedded=code.match(/\/\/ BEGIN EMBEDDED OSM DATA\s+const DATA = ([\s\S]+?);\s+\/\/ END EMBEDDED OSM DATA/);
  assert.ok(embedded, 'readable offline data block has explicit update markers');
  assert.deepEqual(JSON.parse(embedded[1]),source.features, 'classic-script data stays synchronized with the raw JSON snapshot');
  assert.equal(source.license,'ODbL 1.0');
  assert.equal(P.licenseURL,source.licenseURL);
  assert.ok(P.sources.some(item=>item.url.includes('td.gov.hk')));
  assert.ok(P.sources.some(item=>item.url.includes('fpf.ccidahk.gov.hk')));
  assert.ok(fs.readdirSync(directory).every(name=>!(/\.(?:pdf|jpg|png|webp)$/i.test(name))));
});
