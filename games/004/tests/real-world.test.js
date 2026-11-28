'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const G=require('../js/mesh.js');
const M=require('../js/math.js');
const City=require('../js/city.js');
const Data=require('../js/real-data.js');
const World=require('../js/real-world.js');
const {checkChunk}=require('./support/mesh.js');

const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<=e,`${a} differs from ${b}`);
function vertices(chunks) {
  return chunks.flatMap(c=>Array.from({length:c.vertices.length/G.STRIDE},(_,i)=>Array.from(c.vertices.subarray(i*G.STRIDE,(i+1)*G.STRIDE))));
}
function area(points) {
  return Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-p[1]*q[0];},0))/2;
}
function inside(point,ring) {
  let result=false;
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[i],b=ring[j];
    if ((a[1]>point[1])!==(b[1]>point[1]) && point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0]) result=!result;
  }
  return result;
}
function onLand(p) { return Data.land.some(polygon=>inside(p,polygon.points)); }
function distanceToSegment(p,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);
}
let cachedWorld;
function world() { return cachedWorld || (cachedWorld=World.buildWorld()); }

test('the real scene batches valid WebGL 1 triangles without the fictional tram, cableway or time ball',()=>{
  const chunks=world();
  assert.ok(chunks.length>0&&chunks.length<=3);
  for (const chunk of chunks) checkChunk(chunk);
  const triangles=chunks.reduce((sum,c)=>sum+c.indices.length/3,0);
  assert.ok(triangles<50000,'geographic details should stay in a modest static mesh budget');
  const tiles=new Set(vertices(chunks).map(v=>v[8]));
  for (const t of [-3,-4,-5,-6,-8,-9]) assert.equal(tiles.has(t),false,`legacy special material ${t}`);
  assert.ok(tiles.has(-7),'the real Tsim Sha Tsui clock still has live clock faces');
});

test('land triangulation preserves real concave coast area, including pier inlets',()=>{
  for (const polygon of Data.land) {
    const triangles=World.triangulate(polygon.points);
    near(triangles.reduce((sum,t)=>sum+area(t),0),area(polygon.points),1e-7);
    for (const tri of triangles) {
      const center=[tri.reduce((s,p)=>s+p[0],0)/3,tri.reduce((s,p)=>s+p[1],0)/3];
      assert.ok(inside(center,polygon.points),polygon.id+' triangle must not cut across an inlet');
      assert.ok(area(tri)>1e-9);
    }
  }
  // A concave U is a small regression fixture for the same failure that would
  // otherwise bridge water between the real ferry-pier fingers.
  const bay=[[0,0],[4,0],[4,4],[3,4],[3,1],[1,1],[1,4],[0,4],[0,0]];
  const triangles=World.triangulate(bay);
  near(triangles.reduce((sum,t)=>sum+area(t),0),10);
  assert.equal(triangles.some(t=>inside([2,2],t)),false);
  const top=vertices(world()).filter(v=>Math.abs(v[1]-World.landTop)<1e-6&&v[4]>.9999);
  for (const ll of [[114.161215,22.287448],[114.168438,22.293918]]) {
    const [x,z]=Data.project(...ll);
    assert.ok(top.some(v=>Math.hypot(v[0]-x,v[2]-z)<2e-5),'rendered land retains the sourced pier vertex');
  }
});

test('road bends share their edges and pavement never lies underneath the asphalt ribbon',()=>{
  const points=[[0,0],[4,0],[4,4]],ribbon=World.roadRibbon(points,1.3);
  assert.equal(ribbon.length,3);
  for (let i=0;i<ribbon.length;i++) {
    assert.deepEqual(ribbon[i].center,points[i],'keep every original centre-line coordinate');
    near((ribbon[i].left[0]+ribbon[i].right[0])/2,points[i][0]);
    near((ribbon[i].left[1]+ribbon[i].right[1])/2,points[i][1]);
  }
  near(ribbon[1].left[0],3.35);near(ribbon[1].left[1],.65);
  near(ribbon[1].right[0],4.65);near(ribbon[1].right[1],-.65);
  const loop=World.roadRibbon([[0,0],[4,0],[4,4],[0,4],[0,0]],1.3);
  assert.deepEqual(loop[0],loop.at(-1),'closed roundabouts also share the final join');
  const acute=World.roadRibbon([[0,0],[1,0],[0,.01]],1.3);
  assert.ok(acute.every(s=>Math.hypot(s.left[0]-s.center[0],s.left[1]-s.center[1])<=1.3+1e-8),'sharp joins must not grow long spikes');

  const data={land:[{id:'test',points:[[-10,-10],[10,-10],[10,10],[-10,10],[-10,-10]]}],coasts:[],
    roads:[{name:'Test road',type:'Main Road',points}],landmarks:[]};
  let pavements=0,asphalt=0;
  for (const chunk of World.buildWorld(data)) {
    checkChunk(chunk);
    for (let i=0;i<chunk.indices.length;i+=3) {
      const tri=Array.from(chunk.indices.subarray(i,i+3),n=>Array.from(chunk.vertices.subarray(n*12,n*12+12)));
      if (!tri.every(v=>Math.abs(v[1]-World.landTop-.024)<1e-6)) continue;
      const color=tri[0].slice(9,12),centroid=[0,2].map(k=>tri.reduce((s,p)=>s+p[k],0)/3);
      if (Math.abs(color[0]-.43)<1e-6) {
        pavements++;
        const [x,z]=centroid;
        assert.equal((x>0&&x<4&&Math.abs(z)<.65)||(z>0&&z<4&&Math.abs(x-4)<.65),false,
          'sidewalk side bands cannot create the former near-coplanar asphalt underlay');
      } else if (Math.abs(color[0]-.115)<1e-6) asphalt++;
    }
  }
  assert.equal(pavements,8);assert.equal(asphalt,4);
});

test('the four measured silhouettes respect the common 1 unit = 10 m scale',()=>{
  const expected={clock:51,wheel:60,ifc2:420,boc:367.4};
  for (const [id,metres] of Object.entries(expected)) {
    const chunks=World.buildLandmark(id);
    for (const chunk of chunks) checkChunk(chunk);
    const points=vertices(chunks),maxY=Math.max(...points.map(v=>v[1]));
    near(maxY-World.landTop,metres*.1,.00005);
    near(Math.min(...points.map(v=>v[1])),World.landTop);
    assert.equal(World.landmarkDimensions[id].heightMetres,metres);
  }
  assert.match(World.landmarkDimensions.ifc2.heightAccuracy,/architect.*conventions differ/);
  assert.match(World.landmarkDimensions.ifc2.source,/pcparch/);
  assert.equal(World.landmarkDimensions.boc.bodyHeightMetres,315);
  for (const id of ['culturalCentre','spaceMuseum']) {
    for (const chunk of World.buildLandmark(id)) checkChunk(chunk);
    assert.match(World.landmarkDimensions[id].heightAccuracy,/approximate/);
  }
  assert.match(World.landmarkDimensions.spaceMuseum.form,/23 m.*inner projection screen.*approximate exterior dome/);
});

test('Tsim Sha Tsui has four readable clock dials and a lightning rod, never a time ball',()=>{
  const points=vertices(World.buildLandmark('clock')),dials=points.filter(v=>v[8]===-7);
  assert.equal(dials.length,4*32);
  assert.equal(new Set(dials.map(v=>v.slice(3,6).map(n=>Math.round(n)).join(','))).size,4);
  for (const d of dials) near(Math.hypot(d[6],d[7]),1);
  for (let side=0;side<4;side++) {
    const face=dials.slice(side*32,(side+1)*32),ys=face.map(v=>v[1]);
    near(Math.max(...ys)-Math.min(...ys),World.clockDialRadius*2);
  }
  const rod=points.filter(v=>Math.abs(v[9]-.48)<1e-6&&Math.abs(v[10]-.53)<1e-6&&Math.abs(v[11]-.52)<1e-6);
  near(Math.min(...rod.map(v=>v[1]))-World.landTop,4.4);
  near(Math.max(...rod.map(v=>v[1]))-World.landTop,5.1);
  assert.ok(points.every(v=>v[8]!==-8));
  assert.match(World.landmarkDimensions.clock.form,/not the Signal Hill time-ball tower/);
});

test('the 60 m observation wheel contains forty-two separate level gondola bodies',()=>{
  const points=vertices(World.buildLandmark('wheel'));
  const glass=points.filter(v=>Math.abs(v[9]-.12)<1e-6&&Math.abs(v[10]-.23)<1e-6&&Math.abs(v[11]-.28)<1e-6);
  assert.equal(glass.length,42*24,'six box faces for each actual gondola');
  const centers=[];
  for (let i=0;i<42;i++) {
    const box=glass.slice(i*24,(i+1)*24);
    const center=[0,1,2].map(k=>(Math.min(...box.map(v=>v[k]))+Math.max(...box.map(v=>v[k])))/2);
    centers.push(center);
    near(Math.hypot(center[0],center[1]-World.landTop+.18-3.1),2.75);
    near(Math.max(...box.map(v=>v[1]))-Math.min(...box.map(v=>v[1])),.2);
  }
  assert.equal(new Set(centers.map(p=>p.map(n=>n.toFixed(5)).join(','))).size,42);
  assert.equal(World.landmarkDimensions.wheel.cabins,42);
});

test('every contextual building footprint remains on land and clear of sourced streets and landmarks',()=>{
  const buildings=World.backgroundBuildings();
  assert.ok(buildings.length>100&&buildings.length<500);
  assert.deepEqual(World.backgroundBuildings(),buildings,'context remains deterministic');
  for (const b of buildings) {
    for (const u of [-.5,0,.5]) for (const v of [-.5,0,.5]) assert.ok(onLand([b.x+b.width*u,b.z+b.depth*v]),'no floating buildings');
    const minimumRadius=Math.min(b.width,b.depth)/2;
    for (const road of Data.roads) for (let i=1;i<road.points.length;i++) {
      assert.ok(distanceToSegment([b.x,b.z],road.points[i-1],road.points[i])>=minimumRadius+World.roadWidth(road)/2+.5-1e-6,'building must clear the street corridor');
    }
    for (const landmark of Data.landmarks) {
      const d=World.landmarkDimensions[landmark.id];
      assert.ok(Math.abs(b.x-landmark.x)>=(b.width+d.widthMetres*.1)/2+1.5 ||
        Math.abs(b.z-landmark.z)>=(b.depth+d.depthMetres*.1)/2+1.5,'keep the landmark footprint readable');
    }
  }
  for (const roof of World.terminalLayouts()) {
    const c=Math.cos(roof.yaw),s=Math.sin(roof.yaw);
    for (const x of [-roof.width/2,0,roof.width/2]) for (const z of [-roof.depth/2,0,roof.depth/2]) {
      assert.ok(onLand([roof.x+x*c-z*s,roof.z+x*s+z*c]),'terminal supports must sit on the sourced pier');
    }
  }
});

test('small projecting signs reuse original bilingual artwork beside real named streets',()=>{
  const signs=World.neonSigns();
  assert.equal(signs.length,7);
  assert.equal(new Set(signs.map(s=>s.buildingIndex)).size,7);
  assert.deepEqual(new Set(signs.map(s=>s.road)),new Set(['Nathan Road','Canton Road','Des Voeux Road Central']));
  for (const sign of signs) {
    assert.equal(sign.text,City.signDesigns[sign.design].han);
    assert.match(sign.accuracy,/Original fictional.*not.*actual business/);
    assert.ok(sign.y>=.5&&sign.y+sign.height<=2,'signs should be mounted between five and twenty metres');
    assert.ok(sign.width<.4&&sign.height<1.1&&sign.roadDistance<7);
    assert.ok(onLand([sign.x,sign.z]));
  }
  const atlasVertices=vertices(world()).filter(v=>v[8]>=16);
  assert.equal(atlasVertices.length,7*8,'both sides of seven projecting plates are actually in the mesh');
  for (const v of atlasVertices) {
    assert.ok(v[6]>=0&&v[6]<=1&&v[7]>=0&&v[7]<=1,'atlas coordinates must not receive the metric facade multiplier');
  }
});

test('metric facade UVs, geographic camera focus and the original ferry mesh use one consistent scale',()=>{
  const facade=vertices(World.buildLandmark('ifc2')).filter(v=>v[8]===14);
  const a=facade[0],b=facade[1],c=facade[3];
  near((b[6]-a[6])/Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),10);
  near((c[7]-a[7])/Math.hypot(c[0]-a[0],c[1]-a[1],c[2]-a[2]),10);
  for (const landmark of Data.landmarks) {
    const f=World.featureFocus(Data,landmark.id);
    near(f.target[0],landmark.x);near(f.target[2],landmark.z);
    for (const p of vertices(World.buildLandmark(landmark.id,landmark))) {
      assert.ok(Math.hypot(...p.slice(0,3).map((n,i)=>n-f.target[i]))<=f.radius+.02,'camera bound encloses the whole model');
    }
  }
  assert.equal(World.featureFocus('unknown'),null);
  const chunks=World.buildFerry();assert.equal(chunks.length,1);checkChunk(chunks[0]);
  const points=vertices(chunks),span=k=>Math.max(...points.map(p=>p[k]))-Math.min(...points.map(p=>p[k]));
  near(span(0),3.5);assert.ok(span(2)>.79&&span(2)<.82);
  near(Math.max(...points.map(p=>p[1])),.8);assert.ok(points.filter(p=>p[1]>=0).length>points.length*.85);
  assert.match(World.ferryDimensions.accuracy,/approximate.*not a surveyed/);
});

test('real geometry loads through offline classic scripts and preserves explicit provenance',()=>{
  const sandbox={HarbourMesh:G,HarbourMath:M,HarbourRealData:Data,HarbourCity:City,
    fetch(){assert.fail('real geometry must never make a network request');}};
  vm.runInNewContext(readFileSync(require.resolve('../js/real-world.js'),'utf8'),sandbox);
  assert.equal(typeof sandbox.HarbourRealWorld.buildWorld,'function');
  assert.equal(sandbox.HarbourRealWorld.scale,.1);
  assert.equal(sandbox.HarbourRealWorld.buildFerry().length,1);
  for (const d of Object.values(World.landmarkDimensions)) assert.match(d.source,/^https:\/\//);
  assert.match(World.metadata.backgroundAccuracy,/not individual real buildings/);
  assert.match(World.metadata.elevationAccuracy,/not surveyed/);
  assert.match(World.metadata.roadAccuracy,/Government centre-line geometry.*illustrative/);
  const b=World.bounds();
  for (const k of ['minX','maxX','minZ','maxZ']) near(b[k],Data.bounds[k]);
});
