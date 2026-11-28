'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../js/hk-scene.js');
const G = require('../js/hk-geography.js');
const E = require('../js/hk-environment.js');
const { RecordingGL } = require('./support/recording-gl.js');
const near = (a,b,tolerance=1e-6) => assert.ok(Math.abs(a-b)<=tolerance, `${a} vs ${b}`);
const areaOfTriangles = triangles => triangles.reduce((sum,t) => sum+Math.abs(S.ringArea(t)),0);
let scene;
function actualScene() { return scene ||= S.buildScene(G); }

test('concave roofs and courtyard holes retain polygon area in either winding order', () => {
  const concave = [[0,0],[8,0],[8,3],[3,3],[3,8],[0,8],[0,0]];
  const hole = [[1,1],[2,1],[2,2],[1,2]];
  for (const ring of [concave,concave.slice().reverse()]) {
    near(areaOfTriangles(S.triangulate(ring)),39);
    const triangles = S.triangulate(ring,[hole]);
    near(areaOfTriangles(triangles),38);
    for (const tri of triangles) {
      const p = [tri.reduce((sum,q)=>sum+q[0],0)/3,tri.reduce((sum,q)=>sum+q[1],0)/3];
      assert.equal(S.pointInRing(p,hole),false,'roof may not fill an inner courtyard');
    }
  }
  near(areaOfTriangles(S.triangulate([[0,0],[12,0],[12,8],[0,8]], [hole,[[7,3],[9,3],[9,5],[7,5]]])),91);
  assert.deepEqual(S.triangulate([[0,0],[1,0],[2,0]]),[]);
});

test('the complete extracted city produces finite WebGL 1 batches without a 16-bit index overflow', () => {
  const s=actualScene();
  assert.equal(s.stats.buildings,G.data.buildings.length);
  assert.equal(s.stats.roads,G.data.roads.length);
  assert.equal(s.stats.parks,G.data.parks.length);
  assert.ok(s.stats.measuredHeights>2000 && s.stats.estimatedHeights>0);
  assert.equal(s.stats.measuredHeights+s.stats.estimatedHeights,s.stats.buildings);
  assert.ok(s.stats.trees<=400);
  assert.ok(s.stats.drawCalls<40,'batching must not turn each of 2,451 buildings into a draw call');
  for (const batch of s.batches) {
    assert.ok(batch.vertices instanceof Float32Array);
    assert.ok(batch.indices instanceof Uint16Array);
    assert.ok(batch.vertices.length/17<=S.BATCH_LIMIT);
    assert.equal(batch.vertices.length%17,0);
    assert.equal(batch.indices.length%3,0);
    assert.ok(batch.vertices.every(Number.isFinite));
    for (const index of batch.indices) assert.ok(index<batch.vertices.length/17);
  }
});

test('surveyed WYS base, top and footprint stay unchanged while missing heights are identified as estimates', () => {
  const s=actualScene(), b=s.buildings.find(item=>item.id==='landsd-building-293980');
  const original=G.data.buildings.find(item=>item.id===b.id);
  near(b.modelBase,30.3); near(b.modelTop,94); near(b.modelTop-b.modelBase,63.7);
  assert.equal(b.measured,true);
  for (const point of b.ring) {
    assert.ok(original.ring.some(p=>{
      const q=G.project(p); return Math.hypot(q[0]-point[0],-q[1]-point[1])<1e-5;
    }),'model vertices come from the supplied government footprint');
  }
  const unknown=s.buildings.find(item=>item.height===null);
  assert.equal(unknown.measured,false);
  assert.ok(unknown.modelTop>unknown.modelBase);
  assert.ok(s.modelNotes.some(note=>G.data.terrain ? /supplied LandsD DTM/.test(note) : /not a surveyed terrain model/.test(note)));
  const northPOI=s.pois.find(p=>p.id==='hkbu-shaw-building');
  assert.ok(northPOI.position[2]<0,'north projects to negative scene Z');
});

test('roads and sports surfaces follow the same terrain triangles without ground piercing their interiors', () => {
  const s=actualScene();
  let checked=0;
  for (const batch of s.batches.filter(b=>b.kind==='ground')) {
    const {vertices:v,indices:ix}=batch;
    for (let i=0;i<ix.length;i+=3) {
      const at=[ix[i]*17,ix[i+1]*17,ix[i+2]*17], kind=v[at[0]+12];
      if (![S.SURFACE.GRASS,S.SURFACE.TRACK,S.SURFACE.ROAD,S.SURFACE.PATH].includes(kind)) continue;
      const center=[0,1,2].map(axis=>at.reduce((sum,j)=>sum+v[j+axis],0)/3);
      const gap=center[1]-s.terrain.at(center[0],center[2]);
      assert.ok(gap>0.3,`ground pierced a surface triangle: ${gap} m, material ${kind}`);
      checked++;
    }
  }
  assert.ok(checked>10000);
  const track=s.parks.find(p=>p.id==='osm-way-962019582');
  const heights=track.ring.map(p=>s.terrain.at(...p));
  if (!G.data.terrain) assert.ok(Math.max(...heights)-Math.min(...heights)<0.01,'the fallback may not invent a hill through a playing surface');
});

test('orbit, focus, pan, zoom and north projection preserve metre-scale geography and bounded cameras', () => {
  const s=actualScene(), c=S.createCamera(s);
  assert.deepEqual(c.target,s.center);
  S.orbit(c,0,100); near(c.tilt,1.48);
  S.orbit(c,Math.PI*30,-100); near(c.tilt,0.22);
  S.zoom(c,1e-9); assert.equal(c.distance,c.minDistance);
  S.zoom(c,1e9); assert.equal(c.distance,c.maxDistance);
  S.pan(c,1e9,-1e9); assert.equal(c.target[0],s.bounds[2]+80); assert.equal(c.target[2],s.bounds[1]-80);
  assert.equal(S.focus(c,s,'missing'),false);
  assert.equal(S.focus(c,s,'hkbu-wys'),true);
  assert.deepEqual(c.target,s.pois.find(p=>p.id==='hkbu-wys').focusPosition);
  S.reset(c,s); c.yaw=0;
  const middle=S.projectPoint(c,c.target,1200,800);
  near(middle.x,600,0.001); near(middle.y,400,0.001); assert.equal(middle.visible,true);
  let north=S.projectPoint(c,[c.target[0],c.target[1],c.target[2]-100],1200,800);
  near(north.x,middle.x,0.001); assert.ok(north.y<middle.y);
  c.yaw=Math.PI/2;
  north=S.projectPoint(c,[c.target[0],c.target[1],c.target[2]-100],1200,800);
  assert.ok(north.x>600,'with the camera east of the target, north is screen-right');
  const before=JSON.stringify(c); S.orbit(c,NaN,Infinity); S.zoom(c,-1); S.pan(c,NaN,Infinity);
  assert.equal(JSON.stringify(c),before);
});

test('the aerial walk follows the original OSM nodes and stays explicitly a map annotation', () => {
  const s=actualScene(), c=S.createCamera(s), route=G.data.walkRoute;
  assert.equal(s.walkRoute.annotation,true);
  assert.deepEqual(s.walkRoute.coordinates,route.points);
  const start=S.follow(c,s,0), end=S.follow(c,s,route.lengthMetres);
  assert.deepEqual(start.position,route.points[0]);
  assert.deepEqual(end.position,route.points.at(-1));
  const [east,north]=G.project(end.position);
  near(c.target[0],east); near(c.target[2],-north);
  assert.ok(c.distance>=250 && c.tilt>=1,'aerial tour must not imply a traversable street-level corridor through buildings');
  assert.ok(s.batches.some(b=>b.kind==='annotation'));
  assert.match(S.VERTEX,/gl_Position\.z = -0\.98 \* gl_Position\.w/);
});

function fixture() {
  return { data:{origin:[0,0],bounds:[0,0,100,100],buildings:[
    {id:'building',ring:[[10,10],[30,10],[30,30],[10,30],[10,10]],baseHeight:20,topHeight:50,type:'Tower'}
  ],roads:[{id:'street',points:[[0,50],[100,50]],name:'Test Road',kind:'residential'}],parks:[],
  pois:[{id:'poi',name:'Test building',position:[20,20],featureId:'building',type:'building'}]},project:p=>p.slice() };
}

test('numeric DTM sample centres and mPD heights take priority without flattening or offsetting their values', () => {
  const g=fixture(), cols=8, rows=8;
  g.data.terrain={kind:'landsd-dtm',origin:[-20,120],step:[20,20],cols,rows,
    heights:Array.from({length:cols*rows},(_,i)=>23+Math.floor(i/cols)*0.21+(i%cols)*0.13),
    originalResolutionMetres:5,sampleSpacingMetres:20,source:{url:'https://example.invalid/fixture'}};
  const s=S.buildScene(g);
  assert.equal(s.terrain.kind,'landsd-dtm');
  assert.deepEqual(s.terrain.bounds,[-20,-120,120,20]);
  assert.equal(s.terrain.cols,cols-1); assert.equal(s.terrain.rows,rows-1);
  for (let j=0;j<rows;j++) for (let i=0;i<cols;i++) {
    near(s.terrain.at(-20+20*i,-120+20*j),g.data.terrain.heights[j*cols+i],3e-6);
  }
  near(s.buildings[0].modelBase,20); near(s.buildings[0].modelTop,50);
  g.data.terrain.heights[3]=null;
  assert.throws(()=>S.buildScene(g),/finite sample-centre coordinates/);
});

test('the map renderer uses capped resolution, blended annotations and releases every buffer', () => {
  const gl=new RecordingGL(), canvas={clientWidth:1800,clientHeight:1200,width:1,height:1,getContext:()=>gl};
  const map=S.createRenderer(canvas,fixture()), camera=S.createCamera(map.scene);
  map.render(camera,E.sample('june'));
  assert.ok(canvas.width*canvas.height<=1800000+3000);
  assert.equal(gl.draws.length,map.scene.batches.length-1,'no selected landmark means no beacon draw');
  assert.ok(gl.draws.every(draw=>draw.depthWrite && !draw.glass));
  assert.equal(map.setSelected('poi'),true); map.render(camera,E.sample('june'));
  assert.equal(gl.draws.at(-1).glass,true); assert.equal(gl.draws.at(-1).depthWrite,false);
  assert.equal(gl.depthWrite,true,'the render pass restores depth writing');
  assert.ok(Math.abs(gl.uniforms.uTime)<4*Math.PI,'late HKT times stay inside a mediump fragment range');
  const expected=100/Math.tan(S.FOV/2)/2/camera.distance*canvas.clientHeight;
  near(map.scale(camera,100),expected,0.001);
  assert.equal(map.project(camera,'unknown').visible,false);
  assert.equal(map.project(camera,'poi').visible,true);
  assert.equal(map.setSelected(null),false);
  const uploads=gl.uploads; map.render(camera,E.sample('january')); assert.equal(gl.uploads,uploads,'orbit and weather reuse GPU buffers');
  map.dispose(); assert.equal(gl.buffers.size,0); map.dispose();
});

test('shader failure is surfaced and partial shader resources are released', () => {
  const gl=new RecordingGL(); gl.options.badShader=gl.FRAGMENT_SHADER;
  assert.throws(()=>S.createRenderer({getContext:()=>gl},fixture()),/compiler failure/);
  assert.ok(gl.shaders.every(shader=>shader.deleted));
  assert.throws(()=>S.createRenderer({getContext:()=>null},fixture()),/WebGL is unavailable/);
});
