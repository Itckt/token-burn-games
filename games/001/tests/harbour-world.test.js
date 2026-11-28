'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const harbour=require('../src/harbour-world.js');
const data=require('../src/harbour-data.js');
const {STRIDE,MAT}=require('../src/mesh.js');
const collision=require('../src/collision.js');
const M=require('../src/math.js');
const {firstHit}=require('./support/sightline.js');
const world=harbour.create();

test('the georeferenced harbour mesh has finite valid triangles within the original render budget',()=>{
  const v=world.vertices;
  assert.equal(v.length%(STRIDE*3),0);
  assert.ok(v.length/(STRIDE*3)<100000);
  assert.ok(world.colliders.length<600);
  assert.ok(world.casterStart>0 && world.casterStart<v.length/STRIDE);
  let alignment=1;
  for(let i=0;i<v.length;i+=STRIDE*3) {
    const a=v.subarray(i,i+3),b=v.subarray(i+STRIDE,i+STRIDE+3),c=v.subarray(i+2*STRIDE,i+2*STRIDE+3);
    const normal=M.cross(M.sub(b,a),M.sub(c,a)),area=Math.hypot(...normal);
    assert.ok(area>1e-9,'triangle collapsed after Float32 upload at '+i);
    alignment=Math.min(alignment,M.dot(normal,v.subarray(i+3,i+6))/area);
    for(let j=0;j<STRIDE*3;j++)assert.ok(Number.isFinite(v[i+j]));
    for(let j=0;j<3;j++)assert.ok(Math.abs(Math.hypot(...v.subarray(i+j*STRIDE+3,i+j*STRIDE+6))-1)<1e-5);
  }
  assert.ok(alignment>.999,'normals must follow the uploaded geometric surface');
});

test('the Clock Tower actually reaches 44m plus its 7m lightning rod and has four outward clock faces',()=>{
  let highest=-Infinity;
  for(let i=0;i<world.vertices.length;i+=STRIDE) {
    const [x,y,z]=world.vertices.subarray(i,i+3);
    if(Math.abs(x)<6 && Math.abs(z)<6)highest=Math.max(highest,y);
  }
  assert.equal(highest,51);
  assert.equal(world.clockFaces.length,4);
  for(const face of world.clockFaces) {
    assert.equal(face.up[1],1);
    assert.equal(M.dot(face.right,face.normal),0);
    assert.equal(Math.hypot(...face.normal),1);
    assert.ok(face.center[0]*face.normal[0]+face.center[2]*face.normal[2]>4.5);
    assert.ok(face.radius>1 && face.radius<2.1);
  }
  assert.equal(world.landmarkGeometry.clock.bodyHeight,data.footprints.clock.height);
});

test('the four Avenue of Stars arbours have the published 4m overall height including their supports',()=>{
  const arbours=world.landmarkGeometry.avenue.arbours;
  assert.equal(arbours.length,4);
  for(const arbour of arbours) {
    let low=Infinity,high=-Infinity;
    for(let vertex=arbour.vertexStart;vertex<arbour.vertexEnd;vertex++) {
      const y=world.vertices[vertex*STRIDE+1];
      low=Math.min(low,y);high=Math.max(high,y);
    }
    assert.equal(low,0);
    assert.equal(high,4);
    const shelter=world.shelters.find(s=>s.x===arbour.x && s.z===arbour.z);
    assert.ok(shelter.height>3.2 && shelter.height<3.3);
  }
});

test('the visible waterfront blocks stepping onto water while every observation anchor remains usable',()=>{
  for(let i=1;i<data.coastline.length;i++) {
    const a=data.coastline[i-1],b=data.coastline[i],x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
    assert.equal(collision.canStand(x,z+2,world),false);
    assert.equal(collision.canWalk(x,z-3,x,z+2,world),false);
  }
  for(const place of world.places) {
    assert.ok(collision.canStand(...place.view.slice(0,2),world),place.id+' lookout');
    assert.ok(collision.canStand(...place.stamp.at,world),place.id+' observation mark');
  }
});

test('Kowloon continues as solid ground north of the playable area instead of an island surrounded by sea',()=>{
  for(const [x,z] of [[0,-199.99],[0,-200.01],[0,-201],[-3000,-500],[0,-500],[3000,-500],
    [-3000,-2400],[0,-2400],[3000,-2400]]) {
    const hit=firstHit(world,[x,1,z],[x,-3,z]);
    assert.ok(Math.abs(hit.t-.25)<1e-6,'ground at sea-side pavement level for '+x+','+z);
    assert.notEqual(hit.material,MAT.water,'north must not expose harbour water');
  }
});
